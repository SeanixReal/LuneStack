using System;
using System.Collections.Generic;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;

internal sealed class Reservations : IDisposable {
    Mutex first, second;
    internal bool Active { get { return second != null; } }
#if TEST
    const string Prefix = "OfflineMulti_Test_";
#else
    const string Prefix = "";
#endif
    static Mutex Reserve(string name) {
        bool created;
        var handle = new Mutex(true, Prefix + name, out created);
        if (created) return handle;
        handle.Dispose();
        return null;
    }
    internal bool Start() {
        if (Active) return true;
        try {
            first = Reserve("ROBLOX_singletonMutex");
            if (first != null) second = Reserve("ROBLOX_singletonEvent");
        } catch (WaitHandleCannotBeOpenedException) {
        } catch (UnauthorizedAccessException) {
        } finally {
            if (!Active) Dispose();
        }
        return Active;
    }
    public void Dispose() {
        if (second != null) { second.ReleaseMutex(); second.Dispose(); second = null; }
        if (first != null) { first.ReleaseMutex(); first.Dispose(); first = null; }
    }
}

internal static class Desktop {
    [StructLayout(LayoutKind.Sequential, CharSet=CharSet.Unicode)]
    struct Entry {
        public uint Size, Usage, Id;
        public UIntPtr Heap;
        public uint Module, Threads, Parent;
        public int Priority;
        public uint Flags;
        [MarshalAs(UnmanagedType.ByValTStr,SizeConst=260)] public string File;
    }
    [StructLayout(LayoutKind.Sequential)]
    internal struct Rect {
        internal int Left, Top, Right, Bottom;
    }
    [StructLayout(LayoutKind.Sequential)]
    struct MonitorInfo {
        public int Size;
        public Rect Monitor, Work;
        public uint Flags;
    }
    internal struct Client {
        internal IntPtr Window;
        internal uint Pid;
        internal bool Minimized;
    }
    delegate bool Visitor(IntPtr h, IntPtr data);
    [DllImport("kernel32.dll")] static extern IntPtr CreateToolhelp32Snapshot(uint flags, uint id);
    [DllImport("kernel32.dll", CharSet=CharSet.Unicode)] static extern bool Process32First(IntPtr snapshot, ref Entry entry);
    [DllImport("kernel32.dll", CharSet=CharSet.Unicode)] static extern bool Process32Next(IntPtr snapshot, ref Entry entry);
    [DllImport("kernel32.dll")] static extern bool CloseHandle(IntPtr handle);
    [DllImport("user32.dll")] static extern bool EnumWindows(Visitor callback, IntPtr data);
    [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr h);
    [DllImport("user32.dll")] static extern IntPtr GetWindow(IntPtr h, uint kind);
    [DllImport("user32.dll", CharSet=CharSet.Unicode)] static extern int GetClassName(IntPtr h, StringBuilder name, int length);
    [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr h, out uint id);
    [DllImport("user32.dll")] static extern bool IsIconic(IntPtr h);
    [DllImport("user32.dll")] static extern bool IsZoomed(IntPtr h);
    [DllImport("user32.dll")] static extern bool ShowWindowAsync(IntPtr h, int mode);
    [DllImport("user32.dll")] static extern bool SetForegroundWindow(IntPtr h);
    [DllImport("user32.dll")] static extern IntPtr MonitorFromWindow(IntPtr h, uint flags);
    [DllImport("user32.dll")] static extern bool GetMonitorInfo(IntPtr monitor, ref MonitorInfo info);
    [DllImport("user32.dll")] static extern bool SetWindowPos(IntPtr h, IntPtr after, int x, int y, int width, int height, uint flags);

    static HashSet<uint> Players() {
        var ids = new HashSet<uint>();
        IntPtr snapshot = CreateToolhelp32Snapshot(2,0);
        if (snapshot == new IntPtr(-1)) return null;
        try {
            Entry entry = new Entry { Size=(uint)Marshal.SizeOf(typeof(Entry)) };
            if (!Process32First(snapshot,ref entry)) return null;
            do {
                if (String.Equals(entry.File,"RobloxPlayerBeta.exe",StringComparison.OrdinalIgnoreCase)) ids.Add(entry.Id);
            } while (Process32Next(snapshot,ref entry));
        } finally { CloseHandle(snapshot); }
        return ids;
    }
    internal static uint BackgroundPlayer() {
        var ids=Players();
        if (ids!=null) foreach (var id in ids) return id;
        return 0;
    }
    internal static List<Client> Scan() {
        var ids = Players();
        if (ids == null) return null;
        var result = new List<Client>();
        var cls = new StringBuilder(64);
        if (!EnumWindows(delegate(IntPtr h, IntPtr data) {
            uint pid;
            GetWindowThreadProcessId(h,out pid);
            if (ids.Contains(pid) && IsWindowVisible(h) && GetWindow(h,4)==IntPtr.Zero &&
                GetClassName(h,cls,64)>0 && cls.ToString()=="WINDOWSCLIENT")
                result.Add(new Client { Window=h, Pid=pid, Minimized=IsIconic(h) });
            return true;
        },IntPtr.Zero)) return null;
        result.Sort((a,b)=>a.Pid.CompareTo(b.Pid));
        return result;
    }
    internal static bool Operate(Client c, bool focus) {
        var current=Scan();
        if (current==null || !current.Exists(x=>x.Pid==c.Pid && x.Window==c.Window)) return false;
        if (IsIconic(c.Window)) ShowWindowAsync(c.Window,9);
        else if (!focus) return ShowWindowAsync(c.Window,6);
        return !focus || SetForegroundWindow(c.Window);
    }
    internal static Rect Cell(Rect r,int count,int i,int layout=0) {
        int cols=1;
        while (cols*cols<count) cols++;
        if(layout==1) cols=count; else if(layout==2) cols=1;
        int rows=(count+cols-1)/cols, row=i/cols, col=i%cols;
        int n=Math.Min(cols,count-row*cols), width=r.Right-r.Left, height=r.Bottom-r.Top;
        return new Rect { Left=r.Left+width*col/n, Top=r.Top+height*row/rows,
            Right=r.Left+width*(col+1)/n, Bottom=r.Top+height*(row+1)/rows };
    }
    internal static bool Tile(IntPtr owner,int layout) {
        var clients=Scan();
        MonitorInfo info=new MonitorInfo { Size=Marshal.SizeOf(typeof(MonitorInfo)) };
        if (clients==null || clients.Count<2 || !GetMonitorInfo(MonitorFromWindow(owner,2),ref info)) return false;
        bool ok=true;
        for(int i=0;i<clients.Count;i++) {
            IntPtr h=clients[i].Window;
            uint id;
            GetWindowThreadProcessId(h,out id);
            if(id!=clients[i].Pid) { ok=false; continue; }
            Rect r=Cell(info.Work,clients.Count,i,layout);
            if (IsIconic(h)||IsZoomed(h)) ShowWindowAsync(h,9);
            ok &= SetWindowPos(h,IntPtr.Zero,r.Left,r.Top,r.Right-r.Left,r.Bottom-r.Top,0x4014);
        }
        return ok;
    }
}
