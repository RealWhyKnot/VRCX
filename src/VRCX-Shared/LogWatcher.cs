using System.Buffers;
using System.Collections.Concurrent;
using System.Globalization;
using System.Text;
using System.Text.Json;
using System.Text.RegularExpressions;
using NLog;

#if !LINUX
using CefSharp;
using CefSharp.WinForms;
using VRCX.Cef;
#endif

namespace VRCX;

#if LINUX
public
#else
internal
#endif
sealed partial class LogWatcher
{
    public static readonly LogWatcher Instance = new();
    private static readonly Logger Logger = LogManager.GetCurrentClassLogger();
    private Dictionary<string, LogContext> _logContextMap = [];
    private DirectoryInfo? _logDirectoryInfo;
    private List<string?[]> _logList = [];
    private readonly Lock _logListLock = new();
    private bool _firstRun = true;
    private volatile bool _resetLog;
    private volatile bool _threadActive;
    private volatile Thread? _thread;
    private DateTime _tillDate;
    private string _cachedTimestampPrefix = string.Empty;
    private DateTime _cachedTimestampUtc;
    private string _cachedTimestampIso = string.Empty;
    public bool VrcClosedGracefully { get; set; }
    private readonly ConcurrentQueue<string> _logQueue = new();
    private static readonly Regex CleanId = MyRegex();
    private static readonly Regex CleanLocation = MyRegex1();
    private static readonly SearchValues<string> FallbackLogMarkers = SearchValues.Create(
    [
        "nowplaying {",
        "] Attempting to load String from URL '",
        "] Attempting to load image from URL '",
        "] Master is not sending any events! Moving to a new instance.",
        "Attempted to play an untrusted URL",
        "Maximum number (384) of shader global keywords exceeded",
    ],
    StringComparison.Ordinal);

    public void Init()
    {
        AppApi appApi = Program.AppApiInstance ?? throw new InvalidOperationException("Application API is not initialized.");
        string logPath = appApi.GetVRChatAppDataLocation();
        _logDirectoryInfo = new DirectoryInfo(logPath);
        _logContextMap = [];
        _logList = [];
        _thread = new Thread(ThreadLoop)
        {
            IsBackground = true,
        };
        _thread.Start();
    }

    public void Exit()
    {
        _threadActive = false;
        Thread? thread = _thread;
        _thread = null;
        if (thread is not null)
        {
            thread.Interrupt();
            thread.Join();
        }
    }

    public void Reset()
    {
        _resetLog = true;
        _thread?.Interrupt();
    }

    public void SetDateTill(string date)
    {
        _tillDate = DateTime.Parse(date, CultureInfo.InvariantCulture, DateTimeStyles.None).ToUniversalTime();
        _threadActive = true;
        Logger.Info(CultureInfo.InvariantCulture, "SetDateTill: {0}", _tillDate.ToLocalTime());
    }

    private void ThreadLoop()
    {
        while (_thread != null)
        {
            if (_threadActive)
            {
                Update();
            }

            try
            {
                Thread.Sleep(1000);
            }
            catch (ThreadInterruptedException)
            {
                continue;
            }
        }
    }

    private void Update()
    {
        if (_logDirectoryInfo is not DirectoryInfo directory)
        {
            return;
        }
        if (_resetLog)
        {
            ResetLogState();
        }

        var deletedNameSet = new HashSet<string>(_logContextMap.Keys, StringComparer.Ordinal);
        directory.Refresh();

        if ((directory.LinkTarget == null && directory.Exists) || Directory.Exists(directory.LinkTarget))
        {
            FileInfo[] fileInfos = directory.GetFiles("output_log_*.txt", SearchOption.TopDirectoryOnly);

            Array.Sort(fileInfos, (a, b) => a.CreationTimeUtc.CompareTo(b.CreationTimeUtc));

            foreach (FileInfo fileInfo in fileInfos)
            {
                UpdateLogFile(fileInfo, deletedNameSet);
            }
        }

        foreach (string name in deletedNameSet)
        {
            _logContextMap.Remove(name);
        }

        _firstRun = false;
    }

    private void ResetLogState()
    {
        _firstRun = true;
        _resetLog = false;
        _logContextMap.Clear();
        lock (_logListLock)
        {
            _logList.Clear();
        }
    }

    private void UpdateLogFile(FileInfo fileInfo, HashSet<string> deletedNameSet)
    {
        if (!fileInfo.Exists)
        {
            return;
        }

        if (DateTime.Compare(fileInfo.LastWriteTimeUtc, _tillDate) < 0)
        {
            return;
        }

        if (_logContextMap.TryGetValue(fileInfo.Name, out LogContext? logContext))
        {
            deletedNameSet.Remove(fileInfo.Name);
        }
        else
        {
            logContext = new LogContext();
            _logContextMap.Add(fileInfo.Name, logContext);
        }

        if (fileInfo.Length < logContext.Position)
        {
            logContext.Position = 0;
            logContext.Length = 0;
        }

        if (logContext.Length == fileInfo.Length)
        {
            return;
        }

        logContext.Length = fileInfo.Length;
        ParseLog(fileInfo, logContext);
    }

    private void ParseLog(FileInfo fileInfo, LogContext logContext)
    {
        string? line = string.Empty;
        byte[] readBuffer = ArrayPool<byte>.Shared.Rent(65536);
        var lineBuffer = new ArrayBufferWriter<byte>(512);
        try
        {
            using var stream = new FileStream(fileInfo.FullName, FileMode.Open, FileAccess.Read, FileShare.ReadWrite, 65536, FileOptions.SequentialScan);
            long position = logContext.Position;
            if (position > stream.Length)
            {
                position = 0;
            }

            stream.Position = position;
            int bytesRead;
            while ((bytesRead = stream.Read(readBuffer, 0, readBuffer.Length)) > 0)
            {
                ProcessLogChunk(fileInfo, logContext, readBuffer.AsSpan(0, bytesRead), lineBuffer, ref position, ref line);
            }
        }
        catch (Exception ex) when (ex is IOException or UnauthorizedAccessException or FormatException or ArgumentException or InvalidOperationException or JsonException or IndexOutOfRangeException or RegexMatchTimeoutException)
        {
            Logger.Warn(ex, "Failed to parse log file: {0} {1} {2}", fileInfo.FullName, line, ex.Message);
        }
        finally
        {
            ArrayPool<byte>.Shared.Return(readBuffer);
        }
    }

    private void ProcessLogChunk(
        FileInfo fileInfo,
        LogContext logContext,
        ReadOnlySpan<byte> chunk,
        ArrayBufferWriter<byte> lineBuffer,
        ref long position,
        ref string? line)
    {
        int cursor = 0;
        while (cursor < chunk.Length)
        {
            int newlineOffset = chunk[cursor..].IndexOf((byte)'\n');
            if (newlineOffset < 0)
            {
                lineBuffer.Write(chunk[cursor..]);
                return;
            }

            ReadOnlySpan<byte> segment = chunk.Slice(cursor, newlineOffset);
            int consumed = newlineOffset + 1;
            long lineStart = position;
            int totalLineBytes;
            ReadOnlySpan<byte> fullLineBytes;
            if (lineBuffer.WrittenCount > 0)
            {
                lineBuffer.Write(segment);
                fullLineBytes = lineBuffer.WrittenSpan;
                totalLineBytes = lineBuffer.WrittenCount + 1;
            }
            else
            {
                fullLineBytes = segment;
                totalLineBytes = consumed;
            }

            position += totalLineBytes;
            if (fullLineBytes.Length > 0 && fullLineBytes[^1] == (byte)'\r')
            {
                fullLineBytes = fullLineBytes[..^1];
            }

            if (lineStart == 0 && fullLineBytes.Length >= 3 && fullLineBytes[0] == 0xEF && fullLineBytes[1] == 0xBB && fullLineBytes[2] == 0xBF)
            {
                fullLineBytes = fullLineBytes[3..];
            }

            line = fullLineBytes.Length == 0 ? string.Empty : Encoding.UTF8.GetString(fullLineBytes);
            lineBuffer.ResetWrittenCount();
            logContext.Position = position;
            ParseLogLine(fileInfo, logContext, line);
            cursor += consumed;
        }
    }

    private void ParseLogLine(FileInfo fileInfo, LogContext logContext, string line)
    {
        if (line.Length == 0 ||
            ParseLogUdonException(fileInfo, line) ||
            line.Length <= 36 ||
            line[31] != '-' ||
            !HasTimestampPrefix(line) ||
            !IsLogLineInRange(line))
        {
            return;
        }

        const int Offset = 34;
        if (line[Offset] == '[')
        {
            ParseBracketedLogLine(fileInfo, logContext, line, Offset);
        }
        else
        {
            ParseUnbracketedLogLine(fileInfo, logContext, line, Offset);
        }
    }

    private static bool HasTimestampPrefix(string line) =>
        line.Length >= 19 &&
        line[4] == '.' &&
        line[7] == '.' &&
        line[10] == ' ' &&
        line[13] == ':' &&
        line[16] == ':' &&
        char.IsAsciiDigit(line[0]) &&
        char.IsAsciiDigit(line[1]) &&
        char.IsAsciiDigit(line[2]) &&
        char.IsAsciiDigit(line[3]) &&
        char.IsAsciiDigit(line[5]) &&
        char.IsAsciiDigit(line[6]) &&
        char.IsAsciiDigit(line[8]) &&
        char.IsAsciiDigit(line[9]) &&
        char.IsAsciiDigit(line[11]) &&
        char.IsAsciiDigit(line[12]) &&
        char.IsAsciiDigit(line[14]) &&
        char.IsAsciiDigit(line[15]) &&
        char.IsAsciiDigit(line[17]) &&
        char.IsAsciiDigit(line[18]);

    private bool IsLogLineInRange(string line)
    {
        ReadOnlySpan<char> prefix = line.AsSpan(0, 19);
        DateTime lineDate;
        if (prefix.SequenceEqual(_cachedTimestampPrefix))
        {
            lineDate = _cachedTimestampUtc;
        }
        else
        {
            if (!DateTime.TryParseExact(
                    prefix,
                    "yyyy.MM.dd HH:mm:ss",
                    CultureInfo.InvariantCulture,
                    DateTimeStyles.None,
                    out DateTime parsed
                ))
            {
                Logger.Warn(CultureInfo.InvariantCulture, "Failed to parse log date: {0}", line);
                return false;
            }

            lineDate = parsed.ToUniversalTime();
            _cachedTimestampPrefix = line[..19];
            _cachedTimestampUtc = lineDate;
            _cachedTimestampIso = lineDate.ToString("yyyy'-'MM'-'dd'T'HH':'mm':'ss'.'fff'Z'", CultureInfo.InvariantCulture);
        }

        if (DateTime.Compare(lineDate, _tillDate) <= 0)
        {
            return false;
        }

        if (DateTime.UtcNow.AddMinutes(61) < lineDate)
        {
            Logger.Warn(CultureInfo.InvariantCulture, "Invalid log time, too new: {0}", line);
            return false;
        }

        return true;
    }

    private void ParseBracketedLogLine(FileInfo fileInfo, LogContext logContext, string line, int offset)
    {
        ReadOnlySpan<char> rest = line.AsSpan(offset);
        int closeBracket = rest.IndexOf(']');
        if (closeBracket <= 1)
        {
            _ = ParseFallbackLogLine(fileInfo, logContext, line, offset);
            return;
        }

        ReadOnlySpan<char> tag = rest[1..closeBracket];
        bool matched = tag switch
        {
            "Behaviour" => ParseBehaviourLogLine(fileInfo, logContext, line, offset),
            "API" => ParseLogNotification(fileInfo, line, offset) || ParseLogAPIRequest(fileInfo, line, offset),
            "Video Playback" => ParseLogVideoChange(fileInfo, line, offset) || ParseLogAVProVideoChange(fileInfo, line, offset) || ParseLogVideoError(fileInfo, logContext, line, offset),
            "AVProVideo" => ParseLogVideoError(fileInfo, logContext, line, offset),
            "USharpVideo" => ParseLogUsharpVideoPlay(fileInfo, line, offset) || ParseLogUsharpVideoSync(fileInfo, line, offset),
            "VRC Camera" => ParseLogScreenshot(fileInfo, line),
            "VRCX" => ParseLogWorldVRCX(fileInfo, line, offset),
            "VRCX-World" => ParseLogWorldDataVRCX(line, offset),
            "Always" => ParseLogOnAudioConfigurationChanged(fileInfo, logContext, line),
            "Network Processing" => ParseLogAvatarPedestalChange(fileInfo, line, offset),
            "ModerationManager" => ParseInstanceResetWarning(fileInfo, line) || ParseVoteKickInitiation(fileInfo, line) || ParseVoteKickSuccess(fileInfo, line),
            "StickersManager" => ParseStickerSpawn(fileInfo, line),
            _ => false,
        };
        if (!matched)
        {
            _ = ParseFallbackLogLine(fileInfo, logContext, line, offset);
        }
    }

    private bool ParseBehaviourLogLine(FileInfo fileInfo, LogContext logContext, string line, int offset) =>
        ParseLogOnPlayerJoinedOrLeft(fileInfo, line) ||
        ParseLogLocation(fileInfo, logContext, line) ||
        ParseLogLocationDestination(fileInfo, logContext, line) ||
        ParseLogPortalSpawn(fileInfo, line) ||
        ParseLogAvatarChange(fileInfo, line, offset) ||
        ParseVoteKick(fileInfo, line, offset) ||
        ParseFailedToJoin(fileInfo, line, offset);

    private void ParseUnbracketedLogLine(FileInfo fileInfo, LogContext logContext, string line, int offset)
    {
        _ = ParseLogSDK2VideoPlay(fileInfo, line, offset) ||
            ParseApplicationQuit(fileInfo, line, offset) ||
            ParseOpenVRInit(fileInfo, line, offset) ||
            ParseDesktopMode(fileInfo, line, offset) ||
            ParseOscFailedToStart(fileInfo, line, offset) ||
            ParseFallbackLogLine(fileInfo, logContext, line, offset);
    }

    private bool ParseFallbackLogLine(FileInfo fileInfo, LogContext logContext, string line, int offset) =>
        line.AsSpan(offset).ContainsAny(FallbackLogMarkers) &&
        (ParseLogNowPlaying(fileInfo, line, offset) ||
            ParseLogStringDownload(fileInfo, line) ||
            ParseLogImageDownload(fileInfo, line) ||
            ParseLogJoinBlocked(fileInfo, line) ||
            ParseUntrustedUrl(fileInfo, logContext, line, offset) ||
            ParseLogShaderKeywordsLimit(fileInfo, logContext, line));

    private void AppendLog(string?[] item)
    {
        lock (_logListLock)
        {
            if (!_firstRun)
            {
                string logLine = JsonSerializer.Serialize(item);
#if LINUX
                _logQueue.Enqueue(logLine);
#else
                ChromiumWebBrowser? browser = MainForm.Instance?.Browser;
                if (browser is { IsDisposed: false, CanExecuteJavascriptInMainFrame: true })
                {
                    browser.ExecuteScriptAsync("window?.$bridge?.addGameLogEvent", logLine);
                }
#endif
            }

            _logList.Add(item);
        }
    }

    public IReadOnlyList<string> GetLogLines()
    {
        var logLines = new List<string>();
        while (_logQueue.TryDequeue(out string? logLine))
        {
            logLines.Add(logLine);
        }

        return logLines;
    }

    private string ConvertLogTimeToISO8601(string line)
    {
        if (line.Length >= 19 && line.AsSpan(0, 19).SequenceEqual(_cachedTimestampPrefix) && _cachedTimestampIso.Length > 0)
        {
            return _cachedTimestampIso;
        }

        if (line.Length >= 19 && DateTime.TryParseExact(
                line.AsSpan(0, 19),
                "yyyy.MM.dd HH:mm:ss",
                CultureInfo.InvariantCulture,
                DateTimeStyles.None,
                out DateTime dt
            ))
        {
            dt = dt.ToUniversalTime();
        }
        else
        {
            dt = DateTime.UtcNow;
        }

        return dt.ToString("yyyy'-'MM'-'dd'T'HH':'mm':'ss'.'fff'Z'", CultureInfo.InvariantCulture);
    }

    public string?[][] Get()
    {
        Update();

        if (!_resetLog &&
            _logList.Count > 0)
        {
            lock (_logListLock)
            {
                string?[][] items;

                if (_logList.Count > 1000)
                {
                    items = new string?[1000][];
                    _logList.CopyTo(0, items, 0, 1000);
                    _logList.RemoveRange(0, 1000);
                }
                else
                {
                    items = [.. _logList];
                    _logList.Clear();
                }

                return items;
            }
        }

        return [];
    }

    private static (string DisplayName, string UserId) ParseUserInfo(string userInfo)
    {
        string userDisplayName;
        string userId;

        int pos = userInfo.LastIndexOf(" (", StringComparison.Ordinal);
        if (pos >= 0)
        {
            userDisplayName = userInfo[..pos];
            userId = userInfo[(pos + 2)..userInfo.LastIndexOf(')')];
            userId = CleanId.Replace(userId, string.Empty);
        }
        else
        {
            userDisplayName = userInfo;
            userId = string.Empty;
        }

        return (userDisplayName, userId);
    }

    private sealed class LogContext
    {
        public bool AudioDeviceChanged;
        public string? LastAudioDevice;
        public readonly HashSet<string> VideoPlaybackErrors = new(50, StringComparer.Ordinal);
        public long Length;
        public string? LocationDestination;
        public long Position;
        public string? RecentWorldName;
        public bool ShaderKeywordsLimitReached;
    }

    [GeneratedRegex("[^a-zA-Z0-9_\\-~:()]", RegexOptions.ExplicitCapture, 1000)]
    private static partial Regex MyRegex();
    [GeneratedRegex("[/]", RegexOptions.ExplicitCapture, 1000)]
    private static partial Regex MyRegex1();
}
