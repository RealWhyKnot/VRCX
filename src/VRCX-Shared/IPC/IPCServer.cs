using System.Collections.Concurrent;
using System.Globalization;
using System.IO.Pipes;
using NLog;

namespace VRCX.IPC;

internal sealed class IPCServer
{
    private static readonly Logger Logger = LogManager.GetCurrentClassLogger();
    public static readonly ConcurrentDictionary<IPCClient, byte> Clients = new();
    private static readonly ConcurrentDictionary<IPCClient, byte> PendingListeners = new();

    public static void Init() => new IPCServer().CreateIPCServer();

    public static void Send(IPCPacket ipcPacket)
    {
        foreach (KeyValuePair<IPCClient, byte> client in Clients)
        {
            client.Key?.Send(ipcPacket);
        }
    }

    public static string GetIpcName()
    {
        int hash = 0;
        foreach (char c in Environment.UserName)
        {
            hash += c;
        }
        return $"vrcx-ipc-{hash}";
    }

    public void CreateIPCServer()
    {
        IPCClient? ipcClient = null;
        try
        {
            var pipeStream = new NamedPipeServerStream(GetIpcName(), PipeDirection.InOut, NamedPipeServerStream.MaxAllowedServerInstances, PipeTransmissionMode.Byte, PipeOptions.Asynchronous);
            ipcClient = new IPCClient(pipeStream);
            _ = PendingListeners.TryAdd(ipcClient, 0);
            ipcClient.BeginAccept(DoAccept);
        }
        catch (Exception ex) when (ex is IOException or UnauthorizedAccessException or ObjectDisposedException or InvalidOperationException)
        {
            if (ipcClient is not null)
            {
                _ = PendingListeners.TryRemove(ipcClient, out _);
                ipcClient.Dispose();
            }

            Logger.Warn(ex, CultureInfo.InvariantCulture, "Failed to create IPC server listener");
        }
    }

    private void DoAccept(IAsyncResult asyncResult)
    {
        if (asyncResult.AsyncState is not IPCClient ipcClient)
        {
            return;
        }

        _ = PendingListeners.TryRemove(ipcClient, out _);

        try
        {
            ipcClient.EndAccept(asyncResult);
        }
        catch (Exception ex) when (ex is IOException or ObjectDisposedException or InvalidOperationException or ArgumentException)
        {
            Logger.Debug(ex, CultureInfo.InvariantCulture, "IPC client disconnected before accept completed");
            ipcClient.Disconnect();
            CreateIPCServer();
            return;
        }

        _ = Clients.TryAdd(ipcClient, 0);
        ipcClient.BeginRead();
        CreateIPCServer();
    }
}
