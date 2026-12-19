using System.Collections.Concurrent;
using System.Globalization;
using System.Net;
using NLog;

namespace VRCX;

internal static class ImageCache
{
    private const int CleanupCheckInterval = 64;
    private static readonly Logger Logger = LogManager.GetCurrentClassLogger();
    private static readonly string CacheLocation = Path.Join(Program.AppDataDirectory, "ImageCache");
    private static readonly HttpClient Client = CreateClient();
    private static int WritesSinceCleanup;
    private static int CleanupRunning;
    private static readonly ConcurrentDictionary<string, byte> ImageHosts = new(
        [
            new KeyValuePair<string, byte>("api.vrchat.cloud", 0),
            new KeyValuePair<string, byte>("files.vrchat.cloud", 0),
            new KeyValuePair<string, byte>("d348imysud55la.cloudfront.net", 0),
            new KeyValuePair<string, byte>("assets.vrchat.com", 0),
        ],
        StringComparer.OrdinalIgnoreCase);

    private static HttpClient CreateClient()
    {
        HttpClientHandler? handler = null;
        HttpClient? client = null;
        try
        {
            handler = new HttpClientHandler { CheckCertificateRevocationList = true };
            if (WebApi.ProxySet)
            {
                handler.Proxy = WebApi.Proxy;
            }
            client = new HttpClient(handler, disposeHandler: true)
            {
                Timeout = TimeSpan.FromSeconds(30),
            };
            handler = null;
            client.DefaultRequestHeaders.Add("User-Agent", Program.Version);
            HttpClient result = client;
            client = null;
            return result;
        }
        finally
        {
            client?.Dispose();
            handler?.Dispose();
        }
    }

    public static void PopulateImageHosts(List<string> hosts)
    {
        ArgumentNullException.ThrowIfNull(hosts);
        foreach (string host in hosts)
        {
            if (!Uri.TryCreate(host, UriKind.Absolute, out Uri? uri) || string.IsNullOrEmpty(uri.Host))
            {
                continue;
            }
            _ = ImageHosts.TryAdd(uri.Host, 0);
        }
    }

    private static HttpRequestMessage CreateRequest(string url)
    {
        if (!Uri.TryCreate(url, UriKind.Absolute, out Uri? uri) || !ImageHosts.ContainsKey(uri.Host))
        {
            throw new ArgumentException("Invalid image host.", nameof(url));
        }
        var request = new HttpRequestMessage(HttpMethod.Get, uri);
        if (string.Equals(uri.Host, "api.vrchat.cloud", StringComparison.Ordinal))
        {
            CookieContainer cookies = WebApi.Instance.CookieContainer;
            string cookieHeader = cookies.GetCookieHeader(new Uri("https://api.vrchat.cloud"));
            if (!string.IsNullOrEmpty(cookieHeader))
            {
                request.Headers.Add("Cookie", cookieHeader);
            }
        }
        return request;
    }

    public static async Task<string> GetImageAsync(string url, string fileId, string version, CancellationToken cancellationToken = default)
    {
        string directoryLocation = Path.Join(CacheLocation, fileId);
        string fileLocation = Path.Join(directoryLocation, $"{version}.png");
        if (File.Exists(fileLocation) && new FileInfo(fileLocation).Length > 0)
        {
            Directory.SetLastWriteTimeUtc(directoryLocation, DateTime.UtcNow);
            return fileLocation;
        }
        Directory.CreateDirectory(directoryLocation);
        try
        {
            await SaveImageToFileAsync(url, fileLocation, cancellationToken).ConfigureAwait(false);
            RemoveStaleVersions(directoryLocation, Path.GetFileName(fileLocation));
        }
        catch (Exception exception) when (exception is HttpRequestException or IOException or UnauthorizedAccessException or ArgumentException)
        {
            Logger.Error(exception, CultureInfo.InvariantCulture, "Failed to fetch image");
            return string.Empty;
        }
        catch (OperationCanceledException exception) when (!cancellationToken.IsCancellationRequested)
        {
            Logger.Error(exception, CultureInfo.InvariantCulture, "Image request timed out");
            return string.Empty;
        }

        if (Interlocked.Increment(ref WritesSinceCleanup) >= CleanupCheckInterval)
        {
            _ = Interlocked.Exchange(ref WritesSinceCleanup, 0);
            TryCleanImageCache();
        }

        return fileLocation;
    }

    public static async Task SaveImageToFileAsync(string url, string path, CancellationToken cancellationToken = default)
    {
        string tempPath = $"{path}.{Guid.NewGuid():N}.tmp";
        try
        {
            using HttpRequestMessage request = CreateRequest(url);
            using HttpResponseMessage response = await Client.SendAsync(request, HttpCompletionOption.ResponseHeadersRead, cancellationToken).ConfigureAwait(false);
            response.EnsureSuccessStatusCode();
            Stream stream = await response.Content.ReadAsStreamAsync(cancellationToken).ConfigureAwait(false);
            await using (stream.ConfigureAwait(false))
            {
                var fileStream = new FileStream(tempPath, FileMode.CreateNew, FileAccess.Write, FileShare.None, 81920, useAsync: true);
                await using (fileStream.ConfigureAwait(false))
                {
                    await stream.CopyToAsync(fileStream, cancellationToken).ConfigureAwait(false);
                }
            }

            File.Move(tempPath, path, overwrite: true);
        }
        catch
        {
            try
            {
                File.Delete(tempPath);
            }
            catch (Exception exception) when (exception is IOException or UnauthorizedAccessException)
            {
                Logger.Debug(exception, "Failed to delete temporary cache file {0}", tempPath);
            }

            throw;
        }
    }

    private static void RemoveStaleVersions(string directoryLocation, string keepFileName)
    {
        try
        {
            foreach (string existing in Directory.EnumerateFiles(directoryLocation, "*.png"))
            {
                if (!string.Equals(Path.GetFileName(existing), keepFileName, StringComparison.OrdinalIgnoreCase))
                {
                    File.Delete(existing);
                }
            }
        }
        catch (Exception exception) when (exception is IOException or UnauthorizedAccessException)
        {
            Logger.Debug(exception, "Failed to prune stale cached image versions in {0}", directoryLocation);
        }
    }

    private static void TryCleanImageCache()
    {
        if (Interlocked.CompareExchange(ref CleanupRunning, 1, 0) != 0)
        {
            return;
        }

        try
        {
            var directory = new DirectoryInfo(CacheLocation);
            DirectoryInfo[] folders = directory.GetDirectories();
            if (folders.Length <= 1100)
            {
                return;
            }

            foreach (DirectoryInfo folder in folders.OrderByDescending(folder => folder.LastWriteTimeUtc).Skip(1000))
            {
                try
                {
                    folder.Delete(recursive: true);
                }
                catch (Exception exception) when (exception is IOException or UnauthorizedAccessException)
                {
                    Logger.Debug(exception, "Failed to delete old cache folder {0}", folder.FullName);
                }
            }
        }
        finally
        {
            _ = Interlocked.Exchange(ref CleanupRunning, 0);
        }
    }
}
