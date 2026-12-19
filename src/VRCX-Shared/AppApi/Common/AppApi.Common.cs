using System.ComponentModel;
using System.Diagnostics;
using System.Globalization;
using System.Security.Cryptography;
using System.Text;
using Newtonsoft.Json;
using NLog;
using VRCX.IPC;

namespace VRCX;

#if LINUX
public
#else
internal
#endif
partial class AppApi
{
    private static readonly Logger Logger = LogManager.GetCurrentClassLogger();

    public virtual void Init()
    {
    }

    protected static readonly JsonSerializerSettings JsonSerializerSettings = new()
    {
        Error = delegate (object? _, Newtonsoft.Json.Serialization.ErrorEventArgs args)
        {
            args.ErrorContext.Handled = true;
        },
    };

    public virtual int GetColourFromUserID(string userId)
    {
        int maxBytes = Encoding.UTF8.GetMaxByteCount(userId.Length);
        Span<byte> hash = stackalloc byte[16];
        if (maxBytes <= 256)
        {
            Span<byte> utf8 = stackalloc byte[maxBytes];
            int written = Encoding.UTF8.GetBytes(userId, utf8);
            _ = CryptographicOperations.HashData(HashAlgorithmName.MD5, utf8[..written], hash);
        }
        else
        {
            _ = CryptographicOperations.HashData(HashAlgorithmName.MD5, Encoding.UTF8.GetBytes(userId), hash);
        }

        return (hash[3] << 8) | hash[4];
    }

    public virtual void OpenLink(string url)
    {
        if (string.IsNullOrWhiteSpace(url))
        {
            return;
        }

        if (!Uri.TryCreate(url, UriKind.Absolute, out Uri? uri))
        {
            return;
        }

        if (!string.Equals(uri.Scheme, Uri.UriSchemeHttp, StringComparison.Ordinal) &&
            !string.Equals(uri.Scheme, Uri.UriSchemeHttps, StringComparison.Ordinal))
        {
            return;
        }

        try
        {
            var psi = new ProcessStartInfo
            {
                FileName = uri.AbsoluteUri,
                UseShellExecute = true,
            };
            Process.Start(psi);
        }
        catch (Exception ex) when (ex is Win32Exception or InvalidOperationException)
        {
            Logger.Error(CultureInfo.InvariantCulture, "Failed to open link: {url}", url);
        }
    }

    public virtual void OpenDiscordProfile(string discordId)
    {
        if (!long.TryParse(discordId, CultureInfo.InvariantCulture, out _))
        {
            throw new FormatException("Invalid user ID");
        }

        string uri = $"discord://-/users/{discordId}";
        Process.Start(new ProcessStartInfo(uri)
        {
            UseShellExecute = true,
        });
    }

    public virtual void OpenSteamStorePage(int appId)
    {
        Process.Start(new ProcessStartInfo($"steam://openurl/https://store.steampowered.com/app/{appId}/")
        {
            UseShellExecute = true,
        });
    }

    public virtual string? GetLaunchCommand()
    {
        string? command = StartupArgs.LaunchArguments.LaunchCommand;
        StartupArgs.LaunchArguments.LaunchCommand = string.Empty;
        return command;
    }

    public virtual void IPCAnnounceStart()
    {
        IPCServer.Send(new IPCPacket
        {
            Type = "VRCXLaunch",
            MsgType = "VRCXLaunch",
        });
    }

    public virtual void SendIpc(string type, string data)
    {
        IPCServer.Send(new IPCPacket
        {
            Type = "VrcxMessage",
            MsgType = type,
            Data = data,
        });
    }

    public virtual string CustomCss()
    {
        string filePath = Path.Join(Program.AppDataDirectory, "custom.css");
        return File.Exists(filePath) ? File.ReadAllText(filePath) : string.Empty;
    }

    public virtual string CustomScript()
    {
        string filePath = Path.Join(Program.AppDataDirectory, "custom.js");
        return File.Exists(filePath) ? File.ReadAllText(filePath) : string.Empty;
    }

    public virtual string CurrentCulture()
    {
        string culture = CultureInfo.CurrentCulture.ToString();
        if (string.IsNullOrEmpty(culture))
        {
            culture = "en-US";
        }

        return culture;
    }

    public virtual string CurrentLanguage() => CultureInfo.InstalledUICulture.Name;

    public virtual string? GetVersion() => Program.Version;

    public virtual bool VrcClosedGracefully() => LogWatcher.Instance.VrcClosedGracefully;

    public virtual string GetVRChatLaunchArguments() => string.Empty;

    public IDictionary<string, int> GetColourBulk(object[] userIds)
    {
        var output = new Dictionary<string, int>(userIds.Length, StringComparer.Ordinal);
        foreach (string userId in userIds.Cast<string>())
        {
            output[userId] = GetColourFromUserID(userId);
        }

        return output;
    }

    public virtual void SetAppLauncherSettings(bool enabled, bool killOnExit, bool runProcessOnce)
    {
        AutoAppLaunchManager.Instance.Enabled = enabled;
        AutoAppLaunchManager.Instance.KillChildrenOnExit = killOnExit;
        AutoAppLaunchManager.Instance.RunProcessOnce = runProcessOnce;
    }

    private const long MaxScreenshotFileSize = 10_000_000;
    private const long MaxAudioFileSize = 50_000_000;

    private static readonly byte[] PngSignature = [0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A];
    private static readonly byte[] WebmSignature = [0x1A, 0x45, 0xDF, 0xA3];

    private static readonly Dictionary<string, Func<byte[], bool>> AudioSignatures =
        new(StringComparer.OrdinalIgnoreCase)
        {
            { ".mp3", IsMp3 },
            { ".wav", b => HasBytes(b, 0, "RIFF"u8) && HasBytes(b, 8, "WAVE"u8) },
            { ".ogg", IsOgg },
            { ".oga", IsOgg },
            { ".opus", IsOgg },
            { ".flac", b => HasBytes(b, 0, "fLaC"u8) },
            { ".m4a", IsMp4 },
            { ".mp4", IsMp4 },
            { ".aac", b => IsAdts(b) || IsMp4(b) },
            { ".webm", IsWebm },
            { ".weba", IsWebm },
        };

    private static bool HasBytes(byte[] bytes, int offset, ReadOnlySpan<byte> expected) =>
        bytes.Length >= offset + expected.Length &&
        bytes.AsSpan(offset, expected.Length).SequenceEqual(expected);

    private static bool IsAdts(byte[] b) => b.Length >= 2 && b[0] == 0xFF && (b[1] & 0xF6) == 0xF0;
    private static bool IsMp3(byte[] b) => HasBytes(b, 0, "ID3"u8) || (b.Length >= 2 && b[0] == 0xFF && (b[1] & 0xE0) == 0xE0);
    private static bool IsOgg(byte[] b) => HasBytes(b, 0, "OggS"u8);
    private static bool IsMp4(byte[] b) => HasBytes(b, 4, "ftyp"u8);
    private static bool IsWebm(byte[] b) => HasBytes(b, 0, WebmSignature);

    protected static bool IsNetworkPath(string path)
    {
        if (string.IsNullOrEmpty(path))
        {
            return false;
        }

        if (path.StartsWith(@"\\", StringComparison.Ordinal) || path.StartsWith("//", StringComparison.Ordinal))
        {
            return true;
        }

        try
        {
            path = Path.GetFullPath(path);
        }
        catch (Exception ex) when (ex is ArgumentException or NotSupportedException or PathTooLongException or System.Security.SecurityException)
        {
            return true;
        }

        return path.StartsWith(@"\\", StringComparison.Ordinal) || path.StartsWith("//", StringComparison.Ordinal);
    }

    private static byte[]? ReadValidatedFile(string path, long maxSize, Func<string, Func<byte[], bool>?> getValidator)
    {
        if (string.IsNullOrEmpty(path) || IsNetworkPath(path))
        {
            return null;
        }

        string fullPath = Path.GetFullPath(path);
        Func<byte[], bool>? validator = getValidator(Path.GetExtension(fullPath));
        if (validator is null)
        {
            return null;
        }

        var fileInfo = new FileInfo(fullPath);
        if (!fileInfo.Exists || fileInfo.Length > maxSize)
        {
            return null;
        }

        byte[] bytes = File.ReadAllBytes(fullPath);
        return validator(bytes) ? bytes : null;
    }

    public virtual string? GetScreenshotBase64(string path)
    {
        byte[]? bytes = ReadValidatedFile(path, MaxScreenshotFileSize, static ext =>
            ext.Equals(".png", StringComparison.OrdinalIgnoreCase) ? static b => HasBytes(b, 0, PngSignature) : null);

        return bytes is null ? null : Convert.ToBase64String(bytes);
    }

    public virtual string? GetAudioBase64(string path)
    {
        byte[]? bytes = ReadValidatedFile(path, MaxAudioFileSize, static ext =>
            AudioSignatures.GetValueOrDefault(ext));

        return bytes is null ? null : Convert.ToBase64String(bytes);
    }

    public virtual Task<bool> TryOpenInstanceInVrcAsync(string launchLink, CancellationToken cancellationToken = default) => VRCIPC.SendAsync(launchLink, cancellationToken);

    internal void OpenLink(Uri url) => OpenLink(url.AbsoluteUri);
}
