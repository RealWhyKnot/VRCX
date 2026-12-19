using System.Globalization;
using CefSharp;
using CefSharp.WinForms;
using Microsoft.Win32;
using NLog;
using Timer = System.Windows.Forms.Timer;

namespace VRCX.Cef;

internal sealed partial class MainForm : WinformBase
{
    public static MainForm? Instance;
    public static NativeWindow? MainNativeWindow;
    private static readonly Logger Logger = LogManager.GetCurrentClassLogger();
    public readonly ChromiumWebBrowser Browser;
    private readonly CefCustomRequestHandler _requestHandler;
    private readonly Icon? _appIcon;
    private readonly Icon? _appIconNoty;
    private readonly Timer _saveTimer;
    private int _lastLocationX;
    private int _lastLocationY;
    private int _lastSizeWidth;
    private int _lastSizeHeight;
    private FormWindowState _lastWindowStateToRestore = FormWindowState.Normal;
    private readonly bool _startsInTray;
    private bool _isShowRequested;
    private bool _isUserCloseRequested;
    private const int WmSysCommand = 0x0112;
    private const int ScClose = 0xF060;
    private const int SysCommandMask = 0xFFF0;

    public MainForm()
    {
        Instance = this;
        InitializeComponent();
        MainNativeWindow = NativeWindow.FromHandle(Handle);

        _saveTimer = new Timer
        {
            Interval = 5000,
        };
        _saveTimer.Tick += SaveTimer_Tick;
        try
        {
            string path = Path.GetDirectoryName(Environment.ProcessPath) ?? string.Empty;
            _appIcon = new Icon(Path.Combine(path, "VRCX.ico"));
            _appIconNoty = new Icon(Path.Combine(path, "VRCX_notify.ico"));
            Icon = _appIcon;
            TrayIcon.Icon = _appIcon;
        }
        catch (Exception ex) when (ex is ArgumentException or IOException)
        {
            Logger.Error(CultureInfo.InvariantCulture, ex);
        }

        string startUrl = Program.LaunchDebug ? "http://localhost:9000/index.html" : "file://vrcx/index.html";
        _requestHandler = new CefCustomRequestHandler(startUrl, TimeProvider.System);
        Browser = CreateBrowser(startUrl, _requestHandler);
        SubscribeBrowserEvents();
        SystemEvents.DisplaySettingsChanged += SystemEvents_DisplaySettingsChanged;

        JavascriptBindings.ApplyAppJavascriptBindings(Browser.JavascriptObjectRepository);
        Controls.Add(Browser);

        _startsInTray = StartupArgs.LaunchArguments.IsStartup &&
            ReadStoredFlag("VRCX_StartAsMinimizedState") &&
            ReadStoredFlag("VRCX_CloseToTray");
        if (_startsInTray)
        {
            ReadStoredBounds();
            FormWindowState storedState = ReadStoredWindowState();
            if (Enum.IsDefined(storedState))
            {
                _lastWindowStateToRestore = storedState;
            }

            _ = Browser.Handle;
        }
    }

    private bool IsHeldInTray => _startsInTray && !_isShowRequested;

    protected override void SetVisibleCore(bool value)
    {
        if (value && IsHeldInTray)
        {
            return;
        }

        base.SetVisibleCore(value);
    }

    protected override void WndProc(ref Message m)
    {
        if (m.Msg != WmSysCommand || ((int)m.WParam & SysCommandMask) != ScClose)
        {
            base.WndProc(ref m);
            return;
        }

        _isUserCloseRequested = true;
        try
        {
            base.WndProc(ref m);
        }
        finally
        {
            _isUserCloseRequested = false;
        }
    }

    private static ChromiumWebBrowser CreateBrowser(string startUrl, CefCustomRequestHandler requestHandler)
    {
        return new ChromiumWebBrowser(startUrl)
        {
            DragHandler = new CefCustomDragHandler(),
            MenuHandler = new CefCustomMenuHandler(),
            DownloadHandler = new CefCustomDownloadHandler(),
            RequestHandler = requestHandler,
            BrowserSettings =
            {
                DefaultEncoding = "UTF-8",
            },
            RenderProcessMessageHandler = PlatformRenderProcessMessageHandler.Instance,
            Dock = DockStyle.Fill,
        };
    }

    private void SubscribeBrowserEvents()
    {
        Browser.IsBrowserInitializedChanged += (_, _) =>
        {
            if (Program.LaunchDebug && !Browser.IsDisposed)
            {
                Browser.ShowDevTools();
            }
        };
        Browser.AddressChanged += (_, addressChangedEventArgs) =>
        {
            Logger.Debug(CultureInfo.InvariantCulture, "Address changed: " + addressChangedEventArgs.Address);
        };
        Browser.LoadingStateChanged += (_, loadingFailedEventArgs) =>
        {
            if (loadingFailedEventArgs.IsLoading)
            {
                Logger.Debug(CultureInfo.InvariantCulture, "Loading page");
            }
            else
            {
                Logger.Debug(CultureInfo.InvariantCulture, "Loaded page: " + loadingFailedEventArgs.Browser.MainFrame.Url);
            }
        };
        Browser.ConsoleMessage += (_, consoleMessageEventArgs) =>
        {
            Logger.Debug(CultureInfo.InvariantCulture, consoleMessageEventArgs.Message + " (" + consoleMessageEventArgs.Source + ":" + consoleMessageEventArgs.Line + ")");
        };
        Browser.GotFocus += (_, _) =>
        {
            if (Browser is { IsDisposed: false, IsLoading: false, CanExecuteJavascriptInMainFrame: true })
            {
                Browser.ExecuteScriptAsync("window?.$pinia?.vrcx?.onBrowserFocus();");
            }
        };
        Activated += (_, _) => _requestHandler.ResumeIfReloadingStopped(Browser);
        Deactivate += (_, _) =>
        {
            if (Browser is { IsDisposed: false, IsLoading: false, CanExecuteJavascriptInMainFrame: true })
            {
                Browser.ExecuteScriptAsync("window?.$pinia?.vrcx?.onBrowserBlur();");
            }
        };
    }

    private void SystemEvents_DisplaySettingsChanged(object? sender, EventArgs args)
    {
        Logger.Info(CultureInfo.InvariantCulture, "Display settings changed ({0} screens)", Screen.AllScreens.Length);
        if (IsDisposed || !IsHandleCreated)
        {
            return;
        }

        try
        {
            _ = BeginInvoke(EnsureWindowOnVisibleScreen);
        }
        catch (Exception ex) when (ex is ObjectDisposedException or InvalidOperationException)
        {
            Logger.Debug(ex, CultureInfo.InvariantCulture, "Skipped display recovery for closing window");
        }
    }

    private void EnsureWindowOnVisibleScreen()
    {
        if (IsDisposed || !Visible || WindowState == FormWindowState.Minimized)
        {
            return;
        }

        Rectangle bounds = Bounds;
        bool intersectsAny = false;
        foreach (Screen screen in Screen.AllScreens)
        {
            var overlap = Rectangle.Intersect(screen.WorkingArea, bounds);
            if (overlap.Width >= 80 && overlap.Height >= 80)
            {
                intersectsAny = true;
                break;
            }
        }

        if (!intersectsAny && Screen.PrimaryScreen is { } primary)
        {
            Rectangle area = primary.WorkingArea;
            if (WindowState == FormWindowState.Maximized)
            {
                WindowState = FormWindowState.Normal;
                Location = area.Location;
                WindowState = FormWindowState.Maximized;
            }
            else
            {
                int width = Math.Min(Math.Max(Width, MinimumSize.Width), area.Width);
                int height = Math.Min(Math.Max(Height, MinimumSize.Height), area.Height);
                Bounds = new Rectangle(area.Left + Math.Max(0, (area.Width - width) / 2), area.Top + Math.Max(0, (area.Height - height) / 2), width, height);
            }

            Logger.Info(CultureInfo.InvariantCulture, "Moved window back onto primary display after display change");
        }

        if (!Browser.IsDisposed)
        {
            Browser.Invalidate();
        }
    }

    private void MainForm_Load(object sender, EventArgs e)
    {
        ReadStoredBounds();
        var location = new Point(_lastLocationX, _lastLocationY);
        var size = new Size(_lastSizeWidth, _lastSizeHeight);
        var screen = Screen.FromPoint(location);
        if (screen.Bounds.Contains(location.X, location.Y))
        {
            Location = location;
        }
        Size = new Size(1920, 1080);
        if (size.Width > 0 && size.Height > 0)
        {
            Size = size;
        }

        try
        {
            FormWindowState state = ReadStoredWindowState();
            WindowState = state;
            _lastWindowStateToRestore = state;

            if (!_startsInTray && StartupArgs.LaunchArguments.IsStartup && ReadStoredFlag("VRCX_StartAsMinimizedState"))
            {
                WindowState = FormWindowState.Minimized;
            }
        }
        catch (ArgumentException ex)
        {
            Logger.Error(CultureInfo.InvariantCulture, ex);
        }

        Browser.Invalidate();
    }

    private void ReadStoredBounds()
    {
        _lastLocationX = ReadStoredInt("VRCX_LocationX");
        _lastLocationY = ReadStoredInt("VRCX_LocationY");
        _lastSizeWidth = ReadStoredInt("VRCX_SizeWidth");
        _lastSizeHeight = ReadStoredInt("VRCX_SizeHeight");
    }

    private FormWindowState ReadStoredWindowState()
    {
        FormWindowState state = WindowState;
        if (int.TryParse(VRCXStorage.Instance.Get("VRCX_WindowState"), CultureInfo.InvariantCulture, out int value))
        {
            state = (FormWindowState)value;
        }

        return state == FormWindowState.Minimized ? FormWindowState.Normal : state;
    }

    private static bool ReadStoredFlag(string key) =>
        string.Equals(VRCXStorage.Instance.Get(key), "true", StringComparison.Ordinal);

    private static int ReadStoredInt(string key) =>
        int.TryParse(VRCXStorage.Instance.Get(key), CultureInfo.InvariantCulture, out int value) ? value : 0;

    private void MainForm_Resize(object sender, EventArgs e)
    {
        if (IsHeldInTray)
        {
            return;
        }

        if (WindowState != FormWindowState.Minimized)
        {
            _lastWindowStateToRestore = WindowState;
        }

        if (WindowState != FormWindowState.Normal)
        {
            return;
        }

        _lastSizeWidth = Size.Width;
        _lastSizeHeight = Size.Height;

        _saveTimer?.Start();
    }

    private void SaveTimer_Tick(object? sender, EventArgs e)
    {
        SaveWindowState();
        _saveTimer?.Stop();
    }

    private void MainForm_Move(object sender, EventArgs e)
    {
        if (IsHeldInTray || WindowState != FormWindowState.Normal)
        {
            return;
        }
        _lastLocationX = Location.X;
        _lastLocationY = Location.Y;

        _saveTimer?.Start();
    }

    private void MainForm_FormClosing(object sender, FormClosingEventArgs e)
    {
        if (_isUserCloseRequested &&
            e.CloseReason == CloseReason.UserClosing &&
            string.Equals("true", VRCXStorage.Instance.Get("VRCX_CloseToTray"), StringComparison.Ordinal))
        {
            e.Cancel = true;
            Hide();
        }
    }

    private void SaveWindowState()
    {
        VRCXStorage.Instance.Set("VRCX_LocationX", _lastLocationX.ToString(CultureInfo.InvariantCulture));
        VRCXStorage.Instance.Set("VRCX_LocationY", _lastLocationY.ToString(CultureInfo.InvariantCulture));
        VRCXStorage.Instance.Set("VRCX_SizeWidth", _lastSizeWidth.ToString(CultureInfo.InvariantCulture));
        VRCXStorage.Instance.Set("VRCX_SizeHeight", _lastSizeHeight.ToString(CultureInfo.InvariantCulture));
        VRCXStorage.Instance.Set("VRCX_WindowState", ((int)_lastWindowStateToRestore).ToString(CultureInfo.InvariantCulture));
        VRCXStorage.Instance.Save();
    }

    private void MainForm_FormClosed(object sender, FormClosedEventArgs e)
    {
        Logger.Info(CultureInfo.InvariantCulture, "Main window closed: {0}", e.CloseReason);
        SaveWindowState();
    }

    private void TrayIcon_MouseClick(object sender, MouseEventArgs e)
    {
        if (e.Button == MouseButtons.Left)
        {
            Focus_Window();
        }
    }

    private void TrayMenu_Open_Click(object sender, EventArgs e) => Focus_Window();

    public void Focus_Window()
    {
        _isShowRequested = true;
        Show();
        if (WindowState == FormWindowState.Minimized)
        {
            WindowState = _lastWindowStateToRestore;
        }

        EnsureWindowOnVisibleScreen();
        Activate();
        _requestHandler.ResumeIfReloadingStopped(Browser);
    }

    private void TrayMenu_DevTools_Click(object sender, EventArgs e)
    {
        if (!Browser.IsDisposed)
        {
            Browser.ShowDevTools();
        }
    }

    private void TrayMenu_ForceCrash_Click(object sender, EventArgs e)
    {
        if (!Browser.IsDisposed)
        {
            Browser.LoadUrl("chrome://crash");
        }
    }

    private void TrayMenu_Quit_Click(object sender, EventArgs e) => Quit();

    public void Quit()
    {
        SaveWindowState();
        Application.Exit();
    }

    public void SetTrayIconNotification(bool notify) => TrayIcon.Icon = notify ? _appIconNoty : _appIcon;
}
