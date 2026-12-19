using System.Buffers;
using System.Data.SQLite;
using System.Diagnostics.CodeAnalysis;
using System.Globalization;
using System.Text;
using System.Text.Json;
using NLog;

namespace VRCX;

#if LINUX
public
#else
internal
#endif
sealed class SQLiteDatabase : IDisposable
{
    public static SQLiteDatabase Instance { get; private set; } = new SQLiteDatabase();
    private static readonly Logger Logger = LogManager.GetCurrentClassLogger();

    private readonly ReaderWriterLockSlim _connectionLock;
    private SQLiteConnection? _connection;

    public SQLiteDatabase()
    {
        _connectionLock = new ReaderWriterLockSlim(LockRecursionPolicy.SupportsRecursion);
    }

    internal string DataSource { get; private set; } = string.Empty;

    private SQLiteConnection Connection => _connection ?? throw new InvalidOperationException("The database connection is not open.");

    internal static SQLiteDatabase OpenReadOnly(string path) => new() { _connection = SQLiteConnectionFactory.OpenReadOnly(path) };

    public void Init()
    {
        Instance = this;
        string dataSource = Program.ConfigLocation ?? string.Empty;
        string jsonDataSource = VRCXStorage.Instance.Get("VRCX_DatabaseLocation");
        if (!string.IsNullOrEmpty(jsonDataSource))
        {
            dataSource = jsonDataSource;
        }

        DataSource = Database.DatabaseUpgrade.Prepare(dataSource);
        _connection = SQLiteConnectionFactory.Open(DataSource);
    }

    internal void BackupTo(string targetPath)
    {
        _connectionLock.EnterWriteLock();
        try
        {
            File.Delete(targetPath);
            using var copy = new SQLiteCommand("VACUUM INTO @target", Connection);
            _ = copy.Parameters.AddWithValue("@target", targetPath);
            _ = copy.ExecuteNonQuery();
        }
        finally
        {
            _connectionLock.ExitWriteLock();
        }
    }

    public void Exit()
    {
        _connectionLock.EnterWriteLock();
        try
        {
            if (_connection is not { } connection)
            {
                return;
            }

            try
            {
                using var checkpoint = new SQLiteCommand("PRAGMA wal_checkpoint(TRUNCATE)", connection);
                _ = checkpoint.ExecuteNonQuery();
            }
            catch (SQLiteException ex)
            {
                Logger.Debug(ex, CultureInfo.InvariantCulture, "Skipped WAL checkpoint on database exit");
            }

            connection.Close();
            connection.Dispose();
            _connection = null;
        }
        finally
        {
            _connectionLock.ExitWriteLock();
        }
    }

    internal string ExecuteJson(string sql, ReadOnlySpan<(string Name, object? Value)> args = default)
    {
        var buffer = new ArrayBufferWriter<byte>(4096);
        _connectionLock.EnterReadLock();
        try
        {
            using SQLiteCommand command = CreateCommand(sql, args);
            using SQLiteDataReader reader = command.ExecuteReader();
            using var writer = new Utf8JsonWriter(buffer);
            writer.WriteStartArray();
            while (reader.Read())
            {
                writer.WriteStartArray();
                for (int i = 0; i < reader.FieldCount; i++)
                {
                    WriteValue(writer, reader.GetValue(i));
                }

                writer.WriteEndArray();
            }

            writer.WriteEndArray();
        }
        finally
        {
            _connectionLock.ExitReadLock();
        }

        return Encoding.UTF8.GetString(buffer.WrittenSpan);
    }

    internal string ExecuteWriteJson(string sql, ReadOnlySpan<(string Name, object? Value)> args = default)
    {
        _connectionLock.EnterWriteLock();
        try
        {
            return ExecuteJson(sql, args);
        }
        finally
        {
            _connectionLock.ExitWriteLock();
        }
    }

    internal object[][] Execute(string sql, ReadOnlySpan<(string Name, object? Value)> args = default)
    {
        _connectionLock.EnterReadLock();
        try
        {
            using SQLiteCommand command = CreateCommand(sql, args);
            using SQLiteDataReader reader = command.ExecuteReader();
            var result = new List<object[]>();
            while (reader.Read())
            {
                object[] values = new object[reader.FieldCount];
                for (int i = 0; i < reader.FieldCount; i++)
                {
                    values[i] = reader.GetValue(i);
                }

                result.Add(values);
            }

            return [.. result];
        }
        finally
        {
            _connectionLock.ExitReadLock();
        }
    }

    internal int ExecuteNonQuery(string sql, ReadOnlySpan<(string Name, object? Value)> args = default)
    {
        _connectionLock.EnterWriteLock();
        try
        {
            using SQLiteCommand command = CreateCommand(sql, args);
            return command.ExecuteNonQuery();
        }
        finally
        {
            _connectionLock.ExitWriteLock();
        }
    }

    internal void ExecuteTransaction(IReadOnlyList<string> statements) => ExecuteTransaction(() =>
    {
        foreach (string sql in statements)
        {
            _ = ExecuteNonQuery(sql);
        }
    });

    internal void ExecuteTransaction(Action work) => ExecuteExclusive(() =>
    {
        using SQLiteTransaction transaction = Connection.BeginTransaction();
        work();
        transaction.Commit();
    });

    internal void ExecuteExclusive(Action work)
    {
        _connectionLock.EnterWriteLock();
        try
        {
            work();
        }
        finally
        {
            _connectionLock.ExitWriteLock();
        }
    }

    internal long ExecuteInsert(string sql, ReadOnlySpan<(string Name, object? Value)> args = default)
    {
        _connectionLock.EnterWriteLock();
        try
        {
            using SQLiteCommand command = CreateCommand(sql, args);
            return command.ExecuteNonQuery() > 0 ? Connection.LastInsertRowId : 0;
        }
        finally
        {
            _connectionLock.ExitWriteLock();
        }
    }

    [SuppressMessage("Security", "CA2100:Review SQL queries for security vulnerabilities", Justification = "Query text is built inside this assembly and every value is bound as a parameter.")]
    private SQLiteCommand CreateCommand(string sql, ReadOnlySpan<(string Name, object? Value)> args)
    {
        var command = new SQLiteCommand(sql, Connection);
        foreach ((string name, object? value) in args)
        {
            command.Parameters.Add(new SQLiteParameter(name, value));
        }

        return command;
    }

    private static void WriteValue(Utf8JsonWriter writer, object value)
    {
        switch (value)
        {
            case DBNull:
                writer.WriteNullValue();
                break;
            case string text:
                writer.WriteStringValue(text);
                break;
            case long number:
                writer.WriteNumberValue(number);
                break;
            case double number:
                writer.WriteNumberValue(number);
                break;
            case int number:
                writer.WriteNumberValue(number);
                break;
            case decimal number:
                writer.WriteNumberValue(number);
                break;
            case bool flag:
                writer.WriteBooleanValue(flag);
                break;
            case DateTime moment:
                writer.WriteStringValue(moment);
                break;
            case byte[] bytes:
                writer.WriteBase64StringValue(bytes);
                break;
            default:
                writer.WriteStringValue(Convert.ToString(value, CultureInfo.InvariantCulture));
                break;
        }
    }

#if LINUX
    public void Dispose()
#else
    void IDisposable.Dispose()
#endif
    {
        _connection?.Dispose();
        _connectionLock.Dispose();
    }
}
