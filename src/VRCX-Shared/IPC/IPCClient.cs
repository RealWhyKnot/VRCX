using System.Collections.Concurrent;
using System.Globalization;
using System.IO.Pipes;
using System.Text;
using Newtonsoft.Json;
using NLog;

#if !LINUX
using CefSharp;
using CefSharp.WinForms;
using VRCX.Cef;
#endif

namespace VRCX.IPC;

internal sealed class IPCClient : IDisposable
{
    private const int MaxPacketCharacters = 1024 * 1024;
    private static readonly Logger Logger = LogManager.GetCurrentClassLogger();
    private static readonly UTF8Encoding NoBomEncoding = new(encoderShouldEmitUTF8Identifier: false, throwOnInvalidBytes: false);
    private readonly NamedPipeServerStream _ipcServer;
    private readonly byte[] _recvBuffer = new byte[1024 * 8];
    private readonly char[] _charBuffer = new char[1024 * 8];
    private readonly Decoder _utf8Decoder = Encoding.UTF8.GetDecoder();
    private readonly ConcurrentQueue<byte[]> _sendQueue = new();
    private readonly Lock _sendLock = new();
    private readonly StringBuilder _packetBuilder = new();
    private readonly JsonSerializer _serializer = new();
    private bool _isWriting;
    private int _disposed;

    public IPCClient(NamedPipeServerStream ipcServer)
    {
        _serializer.Culture = CultureInfo.InvariantCulture;
        _serializer.Formatting = Formatting.None;

        _ipcServer = ipcServer;
    }

    public void BeginAccept(AsyncCallback callback) => _ipcServer.BeginWaitForConnection(callback, this);

    public void EndAccept(IAsyncResult asyncResult) => _ipcServer.EndWaitForConnection(asyncResult);

    public void BeginRead()
    {
        if (Volatile.Read(ref _disposed) != 0)
        {
            return;
        }

        try
        {
            _ = _ipcServer.BeginRead(_recvBuffer, 0, _recvBuffer.Length, OnRead, this);
        }
        catch (Exception ex) when (ex is IOException or ObjectDisposedException or InvalidOperationException)
        {
            Logger.Debug(ex, CultureInfo.InvariantCulture, "IPC pipe closed while starting read");
            Disconnect();
        }
    }

    public void Send(IPCPacket ipcPacket)
    {
        if (Volatile.Read(ref _disposed) != 0)
        {
            return;
        }

        byte[] payload;
        try
        {
            using var memoryStream = new MemoryStream(256);
            using (var streamWriter = new StreamWriter(memoryStream, NoBomEncoding, 1024, leaveOpen: true))
            using (var writer = new JsonTextWriter(streamWriter))
            {
                _serializer.Serialize(writer, ipcPacket);
                streamWriter.Write((char)0x00);
                streamWriter.Flush();
            }

            payload = memoryStream.ToArray();
        }
        catch (Exception ex) when (ex is IOException or ObjectDisposedException or InvalidOperationException or NotSupportedException or JsonException)
        {
            Logger.Warn(ex, CultureInfo.InvariantCulture, "Failed to serialize IPC packet");
            return;
        }

        _sendQueue.Enqueue(payload);
        PumpSendQueue();
    }

    private void PumpSendQueue()
    {
        byte[]? nextPayload;
        lock (_sendLock)
        {
            if (_isWriting || Volatile.Read(ref _disposed) != 0 || !_sendQueue.TryDequeue(out nextPayload))
            {
                return;
            }

            _isWriting = true;
        }

        try
        {
            _ = _ipcServer.BeginWrite(nextPayload, 0, nextPayload.Length, OnSend, this);
        }
        catch (Exception ex) when (ex is IOException or ObjectDisposedException or InvalidOperationException or NotSupportedException)
        {
            lock (_sendLock)
            {
                _isWriting = false;
            }

            Logger.Debug(ex, CultureInfo.InvariantCulture, "IPC pipe closed while starting write");
            Disconnect();
        }
    }

    private void OnRead(IAsyncResult asyncResult)
    {
        int bytesRead;
        try
        {
            bytesRead = _ipcServer.EndRead(asyncResult);
        }
        catch (Exception ex) when (ex is IOException or ObjectDisposedException or InvalidOperationException or ArgumentException)
        {
            Logger.Debug(ex, CultureInfo.InvariantCulture, "IPC pipe closed during read");
            Disconnect();
            return;
        }

        if (bytesRead <= 0)
        {
            Disconnect();
            return;
        }

        int charsDecoded = _utf8Decoder.GetChars(_recvBuffer, 0, bytesRead, _charBuffer, 0, flush: false);
        _packetBuilder.Append(_charBuffer, 0, charsDecoded);
        if (_packetBuilder.Length > MaxPacketCharacters)
        {
            Logger.Warn(CultureInfo.InvariantCulture, "Disconnecting IPC client after oversized packet buffer");
            Disconnect();
            return;
        }

        DispatchCompletePackets();
        BeginRead();
    }

    private void DispatchCompletePackets()
    {
        string buffered = _packetBuilder.ToString();
        int searchStart = 0;
        int nullIndex;
        while ((nullIndex = buffered.IndexOf((char)0x00, searchStart)) >= 0)
        {
            if (nullIndex > searchStart)
            {
                string packet = buffered[searchStart..nullIndex];
                DispatchPacket(packet);
            }

            searchStart = nullIndex + 1;
        }

        if (searchStart > 0)
        {
            _packetBuilder.Remove(0, searchStart);
        }
    }

    private static void DispatchPacket(string packet)
    {
#if !LINUX
        ChromiumWebBrowser? browser = MainForm.Instance?.Browser;
        if (browser is { IsDisposed: false, IsLoading: false, CanExecuteJavascriptInMainFrame: true })
        {
            browser.ExecuteScriptAsync("window?.$pinia?.vrcx.ipcEvent", packet);
        }
#else
        _ = packet;
#endif
    }

    private static void OnSend(IAsyncResult asyncResult)
    {
        if (asyncResult.AsyncState is not IPCClient client)
        {
            return;
        }

        try
        {
            client._ipcServer.EndWrite(asyncResult);
        }
        catch (Exception ex) when (ex is IOException or ObjectDisposedException or InvalidOperationException or ArgumentException)
        {
            lock (client._sendLock)
            {
                client._isWriting = false;
            }

            Logger.Debug(ex, CultureInfo.InvariantCulture, "IPC pipe closed during write");
            client.Disconnect();
            return;
        }

        lock (client._sendLock)
        {
            client._isWriting = false;
        }

        client.PumpSendQueue();
    }

    public void Disconnect() => Dispose();

    public void Dispose()
    {
        if (Interlocked.Exchange(ref _disposed, 1) != 0)
        {
            return;
        }

        _ = IPCServer.Clients.TryRemove(this, out _);
        while (_sendQueue.TryDequeue(out _))
        {
        }

        try
        {
            _ipcServer.Dispose();
        }
        catch (Exception ex) when (ex is IOException or ObjectDisposedException or InvalidOperationException)
        {
            Logger.Debug(ex, CultureInfo.InvariantCulture, "Ignored IPC pipe error during dispose");
        }
    }
}
