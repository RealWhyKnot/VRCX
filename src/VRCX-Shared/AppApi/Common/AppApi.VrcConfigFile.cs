using Newtonsoft.Json;
using Newtonsoft.Json.Linq;

namespace VRCX;

#if LINUX
public
#else
internal
#endif
partial class AppApi
{
    public string ReadConfigFile()
    {
        string path = GetVRChatAppDataLocation();
        string configFile = Path.Join(path, "config.json");
        if (!Directory.Exists(path) || !File.Exists(configFile))
        {
            return string.Empty;
        }

        string json = File.ReadAllText(configFile);
        return json;
    }

    public string ReadConfigFileSafe()
    {
        try
        {
            string configFile = ReadConfigFile();
            if (string.IsNullOrEmpty(configFile))
            {
                return string.Empty;
            }

            dynamic? jObject = JsonConvert.DeserializeObject<dynamic>(configFile, JsonSerializerSettings);
            if (jObject == null)
            {
                return string.Empty;
            }

            return JsonConvert.SerializeObject(jObject, Formatting.Indented);
        }
        catch (Exception ex) when (ex is IOException or UnauthorizedAccessException or JsonException)
        {
            Logger.Warn(ex, System.Globalization.CultureInfo.InvariantCulture, "Failed to parse VRC config.json file");
            return string.Empty;
        }
    }

    public void WriteConfigFile(string json)
    {
        ArgumentException.ThrowIfNullOrWhiteSpace(json);
        _ = JToken.Parse(json);

        string path = GetVRChatAppDataLocation();
        Directory.CreateDirectory(path);
        string configFile = Path.Join(path, "config.json");
        string tempFile = Path.Join(path, $"config.{Guid.NewGuid():N}.tmp");
        try
        {
            File.WriteAllText(tempFile, json);
            File.Move(tempFile, configFile, overwrite: true);
        }
        finally
        {
            if (File.Exists(tempFile))
            {
                try
                {
                    File.Delete(tempFile);
                }
                catch (Exception ex) when (ex is IOException or UnauthorizedAccessException)
                {
                    Logger.Debug(ex, System.Globalization.CultureInfo.InvariantCulture, "Failed to remove temporary config file: {0}", tempFile);
                }
            }
        }
    }
}
