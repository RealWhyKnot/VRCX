using System.ComponentModel;
using System.Diagnostics;

namespace VRCX;

#if LINUX
public
#else
internal
#endif
partial class AppApi
{
    private readonly Lock _inventoryManagerGate = new();
    private long? _inventoryManagerOpened;

    private static FileInfo? FindInventoryManager()
    {
        string? root = Environment.GetEnvironmentVariable("LOCALAPPDATA");
        if (!OperatingSystem.IsWindows() || string.IsNullOrWhiteSpace(root) || !Path.IsPathFullyQualified(root)
            || Path.GetPathRoot(root)?.Length != 3 || !char.IsAsciiLetter(root[0])
            || root.Split('\\', '/').Contains("..", StringComparer.Ordinal))
        {
            return null;
        }

        try
        {
            var file = new FileInfo(Path.Combine(root, "Programs", "VRCInventoryManager", "VRCInventoryManager.exe"));
            if (!file.Exists || file.Attributes.HasFlag(FileAttributes.ReparsePoint))
            {
                return null;
            }
            for (DirectoryInfo? directory = file.Directory; directory is not null; directory = directory.Parent)
            {
                if (!directory.Exists || directory.Attributes.HasFlag(FileAttributes.ReparsePoint))
                {
                    return null;
                }
            }
            return file;
        }
        catch (Exception ex) when (ex is IOException or UnauthorizedAccessException or ArgumentException or NotSupportedException)
        {
            return null;
        }
    }

    public virtual bool IsInventoryManagerInstalled() => FindInventoryManager() is not null;

    public virtual bool OpenInventoryManager()
    {
        lock (_inventoryManagerGate)
        {
            FileInfo? app = FindInventoryManager();
            if (app?.DirectoryName is not { } directory)
            {
                return false;
            }
            if (_inventoryManagerOpened is long last && Environment.TickCount64 - last < 1000)
            {
                return true;
            }
            try
            {
                using var process = Process.Start(new ProcessStartInfo(app.FullName)
                {
                    WorkingDirectory = directory,
                    UseShellExecute = false,
                    CreateNoWindow = true,
                    ArgumentList = { "--client", "vrcx" },
                });
                if (process is null)
                {
                    return false;
                }
                _inventoryManagerOpened = Environment.TickCount64;
                return true;
            }
            catch (Exception ex) when (ex is Win32Exception or InvalidOperationException or IOException or UnauthorizedAccessException)
            {
                return false;
            }
        }
    }
}
