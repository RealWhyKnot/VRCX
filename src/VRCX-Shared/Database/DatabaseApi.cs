using System.Text.RegularExpressions;

namespace VRCX.Database;

#if LINUX
public
#else
internal
#endif
sealed partial class DatabaseApi
{
    private string _userPrefix = string.Empty;

    public static DatabaseApi Instance { get; } = new DatabaseApi();

    private SQLiteDatabase Store => field ??= SQLiteDatabase.Instance;

    public void SetUser(string userId) => Store.ExecuteExclusive(() => SetUserPrefix(userId));

    private void SetUserPrefix(string userId) => _userPrefix = AccountPrefix(userId);

    private static string AccountPrefix(string userId)
    {
        ArgumentNullException.ThrowIfNull(userId);
        string prefix = userId.Replace("-", string.Empty, StringComparison.Ordinal).Replace("_", string.Empty, StringComparison.Ordinal);
        return !UserPrefixPattern().IsMatch(prefix)
            ? throw new ArgumentException("The user id contains characters that cannot be used in a table name.", nameof(userId))
            : char.IsAsciiDigit(prefix[0]) ? $"_{prefix}" : prefix;
    }

    private string UserTable(string suffix) => _userPrefix.Length == 0 ? throw new InvalidOperationException("No user has been set for the database.") : $"{_userPrefix}_{suffix}";

    private string Rows(string sql, params ReadOnlySpan<(string Name, object? Value)> args) => Store.ExecuteJson(sql, args);

    private string WriteRowsJson(string sql, params ReadOnlySpan<(string Name, object? Value)> args) => Store.ExecuteWriteJson(sql, args);

    private int Run(string sql, params ReadOnlySpan<(string Name, object? Value)> args) => Store.ExecuteNonQuery(sql, args);

    private long Insert(string sql, params ReadOnlySpan<(string Name, object? Value)> args) => Store.ExecuteInsert(sql, args);

    [GeneratedRegex("^[A-Za-z0-9]+$", RegexOptions.CultureInvariant, matchTimeoutMilliseconds: 1000)]
    private static partial Regex UserPrefixPattern();
}
