using System.Diagnostics;
using System.Globalization;
using System.Runtime.InteropServices;
using CefSharp;
using CefSharp.Enums;
using CefSharp.OffScreen;
using CefSharp.Structs;
using NLog;
using Silk.NET.Core.Native;
using Silk.NET.Direct3D11;
using VRCX.Cef;
using Range = CefSharp.Structs.Range;

namespace VRCX.Overlay.Cef;

internal sealed class OffScreenBrowser : ChromiumWebBrowser, IRenderHandler
{
    private static readonly Logger Logger = LogManager.GetCurrentClassLogger();

    private static readonly long AcceleratedPaintWaitTicks = Stopwatch.Frequency / 20;
    private readonly Lock _renderLock = new();
    private bool _renderDisposed;
    private ComPtr<ID3D11Device1> _device1;
    private ComPtr<ID3D11DeviceContext> _deviceContext;
    private ComPtr<ID3D11Query> _query;
    private ComPtr<ID3D11Texture2D> _renderTarget;

    private readonly WindowInfo _windowInfo = new();
    private readonly BrowserSettings _browserSettings;
    private readonly bool _isLegacy;
    private readonly ReaderWriterLockSlim _paintBufferLock = new();
    private GCHandle _paintBuffer;
    private int _width;
    private int _height;
    private readonly Lock _consoleMessageLock = new();
    private string? _lastConsoleMessage;
    private int _repeatedConsoleMessageCount;

    public OffScreenBrowser(string address, int width, int height, bool isLegacy)
        : base(address, automaticallyCreateBrowser: false)
    {
        _isLegacy = isLegacy;
        _windowInfo.SetAsWindowless(IntPtr.Zero);
        _windowInfo.WindowlessRenderingEnabled = true;
        _windowInfo.SharedTextureEnabled = !_isLegacy;
        _windowInfo.Width = width;
        _windowInfo.Height = height;

        _browserSettings = new BrowserSettings()
        {
            DefaultEncoding = "UTF-8",
            WindowlessFrameRate = !_isLegacy ? 60 : 24,
        };

        RenderProcessMessageHandler = PlatformRenderProcessMessageHandler.Instance;
        ConsoleMessage += LogConsoleMessage;
        CreateBrowser(_windowInfo, _browserSettings);

        Size = new System.Drawing.Size(width, height);
        RenderHandler = this;

        JavascriptObjectRepository.NameConverter = null;
        JavascriptObjectRepository.Register("AppApiVr", AppApiVr.Instance);
    }

    private void LogConsoleMessage(object? sender, ConsoleMessageEventArgs consoleMessage)
    {
        string text = $"{consoleMessage.Message} ({consoleMessage.Source}:{consoleMessage.Line})";
        int repeatedCount;
        lock (_consoleMessageLock)
        {
            if (string.Equals(text, _lastConsoleMessage, StringComparison.Ordinal))
            {
                _repeatedConsoleMessageCount++;
                return;
            }

            repeatedCount = _repeatedConsoleMessageCount;
            _lastConsoleMessage = text;
            _repeatedConsoleMessageCount = 0;
        }

        if (repeatedCount > 0)
        {
            Logger.Debug(CultureInfo.InvariantCulture, "Previous overlay console message repeated {0} more times", repeatedCount);
        }

        LogLevel level = consoleMessage.Level switch
        {
            LogSeverity.Fatal or LogSeverity.Error => LogLevel.Error,
            LogSeverity.Warning => LogLevel.Warn,
            LogSeverity.Default or LogSeverity.Verbose or LogSeverity.Info or LogSeverity.Disable => LogLevel.Debug,
            _ => LogLevel.Debug,
        };
        Logger.Log(level, CultureInfo.InvariantCulture, "Overlay console: {0}", text);
    }

    public void UpdateRender(ComPtr<ID3D11Device> device, ComPtr<ID3D11DeviceContext> deviceContext, ComPtr<ID3D11Texture2D> renderTarget)
    {
        lock (_renderLock)
        {
            if (_renderDisposed)
            {
                return;
            }

            _device1.Dispose();
            _device1 = device.QueryInterface<ID3D11Device1>();
            _deviceContext = deviceContext;
            _renderTarget = renderTarget;

            _query.Dispose();
            _query = default;
            var queryDescription = new QueryDesc
            {
                Query = Query.Event,
                MiscFlags = 0,
            };
            _ = device.CreateQuery(in queryDescription, ref _query);
        }
    }


    public void RenderToTexture(ComPtr<ID3D11DeviceContext> deviceContext, ComPtr<ID3D11Texture2D> texture)
    {

        unsafe
        {
            if ((IntPtr)texture.Handle == IntPtr.Zero)
            {
                return;
            }
        }

        _paintBufferLock.EnterReadLock();
        try
        {
            if (_width <= 0 ||
                _height <= 0)
            {
                return;
            }

            MappedSubresource mappedSubresource = default;
            deviceContext.Map(texture, 0, Map.WriteDiscard, 0, ref mappedSubresource);
            unsafe
            {
                if ((IntPtr)mappedSubresource.PData != IntPtr.Zero)
                {
                    nint sourcePtr = _paintBuffer.AddrOfPinnedObject();
                    nint destinationPtr = (IntPtr)mappedSubresource.PData;
                    int pitch = _width * 4;
                    uint rowPitch = mappedSubresource.RowPitch;
                    if (pitch == rowPitch)
                    {
                        WinApi.RtlCopyMemory(
                            destinationPtr,
                            sourcePtr,
                            (uint)(_width * _height * 4)
                        );
                    }
                    else
                    {
                        for (int y = _height; y > 0; --y)
                        {
                            WinApi.RtlCopyMemory(
                                destinationPtr,
                                sourcePtr,
                                (uint)pitch
                            );
                            sourcePtr += pitch;
                            destinationPtr += (IntPtr)rowPitch;
                        }
                    }
                }

                deviceContext.Unmap(texture, 0);
            }
        }
        finally
        {
            _paintBufferLock.ExitReadLock();
        }
    }

    public new void Dispose()
    {
        RenderHandler = null;
        lock (_renderLock)
        {
            _renderDisposed = true;
            _query.Dispose();
            _query = default;
            _device1.Dispose();
            _device1 = default;
            _deviceContext = default;
            _renderTarget = default;
        }

        base.Dispose();
        _windowInfo.Dispose();
        _browserSettings.Dispose();

        _paintBufferLock.EnterWriteLock();
        try
        {
            if (_paintBuffer.IsAllocated)
            {
                _paintBuffer.Free();
            }
        }
        finally
        {
            _paintBufferLock.ExitWriteLock();
        }
        _paintBufferLock.Dispose();
    }

    ScreenInfo? IRenderHandler.GetScreenInfo()
    {
        return new ScreenInfo
        {
            DeviceScaleFactor = 1.0F,
        };
    }

    bool IRenderHandler.GetScreenPoint(int viewX, int viewY, out int screenX, out int screenY)
    {
        screenX = viewX;
        screenY = viewY;
        return false;
    }

    Rect IRenderHandler.GetViewRect() => new(0, 0, Size.Width, Size.Height);


    public void OnAcceleratedPaint(PaintElementType type, Rect dirtyRect, AcceleratedPaintInfo paintInfo)
    {
        if (_isLegacy)
        {
            return;
        }

        if (type != PaintElementType.View)
        {
            return;
        }

        lock (_renderLock)
        {
            if (_renderDisposed)
            {
                return;
            }

            unsafe
            {
                if ((IntPtr)_device1.Handle == IntPtr.Zero ||
                    (IntPtr)_deviceContext.Handle == IntPtr.Zero ||
                    (IntPtr)_query.Handle == IntPtr.Zero ||
                    (IntPtr)_renderTarget.Handle == IntPtr.Zero)
                {
                    return;
                }

                using ComPtr<ID3D11Texture2D> cefTexture =
                    _device1.OpenSharedResource1<ID3D11Texture2D>(paintInfo.SharedTextureHandle.ToPointer());
                if ((IntPtr)cefTexture.Handle == IntPtr.Zero)
                {
                    return;
                }

                _deviceContext.CopyResource(_renderTarget, cefTexture);
                _deviceContext.End(_query);
                _deviceContext.Flush();

                long deadline = Stopwatch.GetTimestamp() + AcceleratedPaintWaitTicks;
                while (_deviceContext.GetData(_query, IntPtr.Zero.ToPointer(), 0, 0) == 1)
                {
                    if (Stopwatch.GetTimestamp() >= deadline)
                    {
                        break;
                    }

                    Thread.Yield();
                }
            }
        }
    }

    void IRenderHandler.OnCursorChange(IntPtr cursor, CursorType type, CursorInfo customCursorInfo)
    {
    }

    void IRenderHandler.OnImeCompositionRangeChanged(Range selectedRange, Rect[] characterBounds)
    {
    }


    public void OnPaint(PaintElementType type, Rect dirtyRect, IntPtr buffer, int width, int height)
    {
        if (!_isLegacy)
        {
            return;
        }

        if (type != PaintElementType.View)
        {
            return;
        }

        _paintBufferLock.EnterWriteLock();
        try
        {
            if (_width != width ||
                _height != height)
            {
                _width = width;
                _height = height;
                if (_paintBuffer.IsAllocated)
                {
                    _paintBuffer.Free();
                }
                _paintBuffer = GCHandle.Alloc(
                    new byte[_width * _height * 4],
                    GCHandleType.Pinned
                );
            }

            WinApi.RtlCopyMemory(
                _paintBuffer.AddrOfPinnedObject(),
                buffer,
                (uint)(width * height * 4)
            );
        }
        finally
        {
            _paintBufferLock.ExitWriteLock();
        }
    }

    void IRenderHandler.OnPopupShow(bool show)
    {
    }

    void IRenderHandler.OnPopupSize(Rect rect)
    {
    }

    void IRenderHandler.OnVirtualKeyboardRequested(IBrowser browser, TextInputMode inputMode)
    {
    }

    public bool StartDragging(IDragData dragData, DragOperationsMask mask, int x, int y) => false;

    void IRenderHandler.UpdateDragCursor(DragOperationsMask operation)
    {
    }
}
