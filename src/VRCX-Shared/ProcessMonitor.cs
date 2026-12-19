using System.Diagnostics;
using System.Globalization;
using System.Timers;
using NLog;
using Timer = System.Timers.Timer;

namespace VRCX;

internal sealed class ProcessMonitor : IDisposable
{
    private const string VrchatProcessName = "VRChat";
    private const int PollIdle = 0;
    private const int PollActive = 1;
    private const int PollStopped = 2;
    private readonly Lock _stateLock = new();
    private readonly Dictionary<string, MonitoredProcess> _monitoredProcesses = new(StringComparer.OrdinalIgnoreCase);
    private readonly Dictionary<int, MonitoredProcess> _vrchatProcesses = [];
    private readonly Timer _monitorProcessTimer;
    private volatile bool _isVrchatRunning;
    private int _pollState;
    private static readonly Logger Logger = LogManager.GetCurrentClassLogger();

    static ProcessMonitor()
    {
        Instance = new ProcessMonitor();
        if (Program.AppApiInstance is { } appApi)
        {
            Instance.ProcessStateChanged += (_, e) => appApi.OnProcessStateChanged(e.MonitoredProcess);
        }
    }

    public ProcessMonitor()
    {
        _monitorProcessTimer = new Timer
        {
            Interval = 1000,
        };
        _monitorProcessTimer.Elapsed += MonitorProcessTimer_Elapsed;
    }

    public static ProcessMonitor Instance { get; private set; }

    public event EventHandler<MonitoredProcessEventArgs>? ProcessStarted;

    public event EventHandler<MonitoredProcessEventArgs>? ProcessExited;

    private event EventHandler<MonitoredProcessEventArgs>? ProcessStateChanged;

    public void Init()
    {
        AddProcess("vrserver");
        _monitorProcessTimer.Start();
    }

    public void Exit()
    {
        _monitorProcessTimer.Stop();
        if (Interlocked.Exchange(ref _pollState, PollStopped) == PollIdle)
        {
            ClearMonitoredProcesses();
        }
    }

    private void ClearMonitoredProcesses()
    {
        lock (_stateLock)
        {
            foreach (MonitoredProcess process in _monitoredProcesses.Values)
            {
                process.ProcessExited();
            }

            foreach (MonitoredProcess process in _vrchatProcesses.Values)
            {
                process.ProcessExited();
            }

            _vrchatProcesses.Clear();
            _isVrchatRunning = false;
        }
    }

    private void MonitorProcessTimer_Elapsed(object? sender, ElapsedEventArgs e)
    {
        if (Interlocked.CompareExchange(ref _pollState, PollActive, PollIdle) != PollIdle)
        {
            return;
        }

        try
        {
            if (_monitorProcessTimer.Enabled)
            {
                PollAllProcesses();
            }
        }
        finally
        {
            if (Interlocked.CompareExchange(ref _pollState, PollIdle, PollActive) == PollStopped)
            {
                ClearMonitoredProcesses();
            }
        }
    }

    private void PollAllProcesses()
    {
        var startedEvents = new List<(MonitoredProcess Process, bool NotifySubscribers)>();
        var exitedEvents = new List<(MonitoredProcess Process, bool NotifySubscribers)>();
        var processesNeedingUpdate = new List<MonitoredProcess>();
        var targetNames = new HashSet<string>(StringComparer.OrdinalIgnoreCase) { VrchatProcessName };

        lock (_stateLock)
        {
            foreach (KeyValuePair<string, MonitoredProcess> keyValuePair in _monitoredProcesses)
            {
                MonitoredProcess monitoredProcess = keyValuePair.Value;
                if (monitoredProcess.IsRunning)
                {
                    if (monitoredProcess.Process == null || HasProcessExitedSafe(monitoredProcess.Process))
                    {
                        monitoredProcess.ProcessExited();
                        exitedEvents.Add((monitoredProcess, true));
                    }
                }
                else
                {
                    processesNeedingUpdate.Add(monitoredProcess);
                    _ = targetNames.Add(monitoredProcess.ProcessName);
                }
            }
        }

        Dictionary<string, List<int>> matchingIds = SnapshotMatchingProcessIds(targetNames);

        lock (_stateLock)
        {
            UpdateMonitoredProcessesLocked(processesNeedingUpdate, matchingIds, startedEvents);
            UpdateVrchatProcessesLocked(matchingIds, startedEvents, exitedEvents);
        }

        foreach ((MonitoredProcess process, bool notifySubscribers) in exitedEvents)
        {
            DispatchProcessExited(process, notifySubscribers);
        }

        foreach ((MonitoredProcess process, bool notifySubscribers) in startedEvents)
        {
            DispatchProcessStarted(process, notifySubscribers);
        }
    }

    private void UpdateMonitoredProcessesLocked(
        List<MonitoredProcess> processesNeedingUpdate,
        Dictionary<string, List<int>> matchingIds,
        List<(MonitoredProcess Process, bool NotifySubscribers)> startedEvents)
    {
        foreach (MonitoredProcess monitoredProcess in processesNeedingUpdate)
        {
            if (!_monitoredProcesses.TryGetValue(monitoredProcess.ProcessName, out MonitoredProcess? current) ||
                !ReferenceEquals(current, monitoredProcess) ||
                monitoredProcess.IsRunning)
            {
                continue;
            }

            if (!matchingIds.TryGetValue(monitoredProcess.ProcessName, out List<int>? candidateIds))
            {
                continue;
            }

            foreach (int processId in candidateIds)
            {
                Process? process = TryOpenRunningProcess(processId);
                if (process == null)
                {
                    continue;
                }

                monitoredProcess.ProcessStarted(process);
                startedEvents.Add((monitoredProcess, true));
                break;
            }
        }
    }

    private void UpdateVrchatProcessesLocked(
        Dictionary<string, List<int>> matchingIds,
        List<(MonitoredProcess Process, bool NotifySubscribers)> startedEvents,
        List<(MonitoredProcess Process, bool NotifySubscribers)> exitedEvents)
    {
        HashSet<int> activeVrchatIds = matchingIds.TryGetValue(VrchatProcessName, out List<int>? vrchatIds)
            ? [.. vrchatIds]
            : [];

        foreach ((int processId, MonitoredProcess monitoredProcess) in _vrchatProcesses.ToArray())
        {
            if (activeVrchatIds.Contains(processId) && monitoredProcess.Process != null && !HasProcessExitedSafe(monitoredProcess.Process))
            {
                continue;
            }

            _ = _vrchatProcesses.Remove(processId);
            monitoredProcess.ProcessExited();
            _isVrchatRunning = _vrchatProcesses.Count > 0;
            exitedEvents.Add((monitoredProcess, !_isVrchatRunning));
        }

        foreach (int processId in activeVrchatIds)
        {
            if (_vrchatProcesses.ContainsKey(processId))
            {
                continue;
            }

            Process? process = TryOpenRunningProcess(processId);
            if (process == null)
            {
                continue;
            }

            var monitoredProcess = new MonitoredProcess(process);
            if (!monitoredProcess.IsRunning)
            {
                monitoredProcess.ProcessExited();
                continue;
            }

            bool didGameStart = _vrchatProcesses.Count == 0;
            _vrchatProcesses.Add(processId, monitoredProcess);
            _isVrchatRunning = true;
            startedEvents.Add((monitoredProcess, didGameStart));
        }
    }

    private static Dictionary<string, List<int>> SnapshotMatchingProcessIds(HashSet<string> targetNames)
    {
        if (OperatingSystem.IsWindows())
        {
            return WinApi.FindProcessIdsByNames(targetNames);
        }

        var matches = new Dictionary<string, List<int>>(StringComparer.OrdinalIgnoreCase);
        Process[] processes = Process.GetProcesses();
        foreach (Process process in processes)
        {
            try
            {
                string name = process.ProcessName;
                if (targetNames.Contains(name))
                {
                    if (!matches.TryGetValue(name, out List<int>? ids))
                    {
                        ids = [];
                        matches[name] = ids;
                    }

                    ids.Add(process.Id);
                }
            }
            catch (Exception ex) when (ex is InvalidOperationException or System.ComponentModel.Win32Exception)
            {
                Logger.Debug(ex, CultureInfo.InvariantCulture, "Skipped transient process during snapshot");
            }
            finally
            {
                process.Dispose();
            }
        }

        return matches;
    }

    private static Process? TryOpenRunningProcess(int processId)
    {
        if (OperatingSystem.IsWindows() && WinApi.HasProcessExited(processId))
        {
            return null;
        }

        try
        {
            var process = Process.GetProcessById(processId);
            if (OperatingSystem.IsWindows() && WinApi.HasProcessExited(process.Id))
            {
                process.Dispose();
                return null;
            }

            return process;
        }
        catch (Exception ex) when (ex is ArgumentException or InvalidOperationException or System.ComponentModel.Win32Exception)
        {
            Logger.Debug(ex, CultureInfo.InvariantCulture, "Process {0} exited before handle could be opened", processId);
            return null;
        }
    }

    private static bool HasProcessExitedSafe(Process process)
    {
        if (OperatingSystem.IsWindows())
        {
            return WinApi.HasProcessExited(process.Id);
        }

        try
        {
            return process.HasExited;
        }
        catch (Exception ex) when (ex is InvalidOperationException or System.ComponentModel.Win32Exception)
        {
            Logger.Debug(ex, CultureInfo.InvariantCulture, "Treated unreadable process state as exited");
            return true;
        }
    }

    private void DispatchProcessStarted(MonitoredProcess monitoredProcess, bool notifySubscribers = true)
    {
        var args = new MonitoredProcessEventArgs(monitoredProcess);
        ProcessStateChanged?.Invoke(this, args);
        if (notifySubscribers)
        {
            ProcessStarted?.Invoke(this, args);
        }

        Logger.Info(CultureInfo.InvariantCulture, "Monitored process {0} (PID: {1}) started.", monitoredProcess.ProcessName, monitoredProcess.ProcessId);
    }

    private void DispatchProcessExited(MonitoredProcess monitoredProcess, bool notifySubscribers = true)
    {
        var args = new MonitoredProcessEventArgs(monitoredProcess);
        ProcessStateChanged?.Invoke(this, args);
        if (notifySubscribers)
        {
            ProcessExited?.Invoke(this, args);
        }

        Logger.Info(CultureInfo.InvariantCulture, "Monitored process {0} (PID: {1}) exited.", monitoredProcess.ProcessName, monitoredProcess.ProcessId);
    }

    public bool IsProcessRunning(string processName, bool ensureCheck = false)
    {
        if (string.Equals(processName, VrchatProcessName, StringComparison.OrdinalIgnoreCase))
        {
            return _isVrchatRunning || (ensureCheck && HasProcess(processName));
        }

        lock (_stateLock)
        {
            return _monitoredProcesses.TryGetValue(processName, out MonitoredProcess? process) &&
                (ensureCheck && process.Process == null ? HasProcess(processName) : process.IsRunning);
        }
    }

    private static bool HasProcess(string processName)
    {
        if (OperatingSystem.IsWindows())
        {
            var targets = new HashSet<string>(StringComparer.OrdinalIgnoreCase) { processName };
            Dictionary<string, List<int>> found = WinApi.FindProcessIdsByNames(targets);
            return found.TryGetValue(processName, out List<int>? ids) && ids.Count > 0;
        }

        Process[] processes = Process.GetProcessesByName(processName);
        foreach (Process process in processes)
        {
            process.Dispose();
        }

        return processes.Length > 0;
    }

    public void AddProcess(Process process)
    {
        string processName = process.ProcessName;
        lock (_stateLock)
        {
            if (_monitoredProcesses.ContainsKey(processName))
            {
                return;
            }

            _monitoredProcesses.Add(processName, new MonitoredProcess(process));
        }

        Logger.Debug(CultureInfo.InvariantCulture, "Added process {0} to process monitor.", processName);
    }

    public void AddProcess(string processName)
    {
        lock (_stateLock)
        {
            if (_monitoredProcesses.ContainsKey(processName))
            {
                return;
            }

            _monitoredProcesses.Add(processName, new MonitoredProcess(processName));
        }

        Logger.Debug(CultureInfo.InvariantCulture, "Added process {0} to process monitor.", processName);
    }

    public void RemoveProcess(string processName)
    {
        lock (_stateLock)
        {
            if (_monitoredProcesses.Remove(processName, out MonitoredProcess? removed))
            {
                removed.ProcessExited();
            }
        }

        Logger.Debug(CultureInfo.InvariantCulture, "Removed process {0} from process monitor.", processName);
    }

    void IDisposable.Dispose() => _monitorProcessTimer.Dispose();
}
