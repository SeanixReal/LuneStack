using System;
using System.Collections.Generic;
using System.Collections.ObjectModel;
using System.ComponentModel;
using System.Globalization;
using System.Reflection;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Input;
using System.Windows.Interop;
using System.Windows.Markup;
using System.Windows.Threading;

[assembly: AssemblyTitle("Offline Multi")]
[assembly: AssemblyProduct("Offline Multi")]
[assembly: AssemblyVersion("0.3.0.0")]
[assembly: AssemblyFileVersion("0.3.0.0")]

internal sealed class Session : INotifyPropertyChanged {
    static readonly string[,] Colors = {
        {"#302766","#B48AFF","#6753B7","#373052","#C6B5FF"},
        {"#0F4159","#62DCC2","#248587","#193C42","#7DE7D4"},
        {"#572A55","#F29984","#AB536D","#492B3E","#FFA9B7"},
        {"#203F85","#78C8FE","#466AB4","#223553","#95CEFF"}
    };
    internal Desktop.Client Client;
    internal string Alias="";
    internal int Number;
    int Palette { get { return (Number-1)%Colors.GetLength(0); } }
    public int Flip { get { return Palette%2==0 ? 1 : -1; } }
    public Thickness Moon { get { return new Thickness(0,Palette==2?8:14,new int[]{72,158,133,179}[Palette],0); } }
    public string Peaks { get {
        switch(Palette) {
            case 1: return "M0 18Q60 3 118 36T235 34T345 26T440 18V65H0Z";
            case 2: return "M0 12H50L63 28H85L89 12H104L111 24L120 24L128 5H150L154 26L180 37H252L262 20H285L292 39H350L369 15H410L417 30H440V65H0Z";
            case 3: return "M0 14L82 33 130 4 171 33 206 38 231 31 278 1 336 35 370 27 440 33V65H0Z";
            default:return "M0 8L63 28 108 22 186 45 236 25 266 28 296 16 331 34 358 25 415 6 440 13 440 65 0 65Z";
        }
    } }
    public string Hills { get {
        if (Palette==1) return "M0 29Q63 8 120 36T240 40T362 31T440 28V65H0Z";
        if (Palette==2) return "M0 23L60 44H100L113 29H138L154 41L224 47H360L367 32H392L401 16H440V65H0Z";
        return "M0 25L48 37 84 31 154 55 203 51 253 36 326 46 375 33 397 35 440 22 440 65 0 65Z";
    } }
    public string Ground { get {
        if(Palette==1) return "M0 43Q40 24 120 46T270 47T440 43V65H0Z";
        if(Palette==3) return "M0 39L116 52 127 42 150 56 272 62 321 45 346 47 394 26 440 32V65H0Z";
        return "M0 34L89 53 145 52 208 64 291 46 317 50 362 39 383 43 440 33 440 65 0 65Z";
    } }
    public string Sky { get { return Colors[Palette,0]; } }
    public string Glow { get { return Colors[Palette,1]; } }
    public string Ridge { get { return Colors[Palette,2]; } }
    public string Tint { get { return Colors[Palette,3]; } }
    public string Ink { get { return Colors[Palette,4]; } }
    public string Dot { get { return Client.Minimized ? "#FFC97C" : "#5FE1B2"; } }
    public string Status { get { return Client.Minimized ? "Minimized" : "Open"; } }
    public string MinLabel { get { return Client.Minimized ? "Restore" : "Minimize"; } }
    public string MinIcon { get { return Client.Minimized ? "M0 4H11V15H0Z M4 2V0H15V11H13" : "M0 0H14"; } }
    public string Detail { get { return "Roblox   /   PID " + Client.Pid; } }
    public string Name { get { return Alias.Length==0 ? "Session " + Number.ToString("00") : Alias; } }
    public string Initials {
        get {
            if (Alias.Length==0) return Number.ToString("00");
            var words=Alias.Split(new char[]{' '},StringSplitOptions.RemoveEmptyEntries);
            return (StringInfo.GetNextTextElement(words[0]) +
                (words.Length>1 ? StringInfo.GetNextTextElement(words[words.Length-1]) : "")).ToUpperInvariant();
        }
    }
    public event PropertyChangedEventHandler PropertyChanged;
    internal void Notify() { if (PropertyChanged!=null) PropertyChanged(this,new PropertyChangedEventArgs("")); }
}

internal sealed partial class Dashboard {
    internal readonly Window View;
    internal readonly ObservableCollection<Session> Rows = new ObservableCollection<Session>();
    readonly DispatcherTimer timer = new DispatcherTimer();
    readonly Reservations locks = new Reservations();
    readonly ScrollViewer scroll;
    readonly ItemsControl cards;
    readonly TextBox field;
    Action confirm;
    int sequence;
    bool closing, blocked;
    internal T Find<T>(string id) where T:class { return (T)View.FindName(id); }
    Button Btn(string id) { return Find<Button>(id); }
    TextBlock Text(string id) { return Find<TextBlock>(id); }
    internal Dashboard() {
        using(var source=Assembly.GetExecutingAssembly().GetManifestResourceStream("Main.xaml"))
            View=(Window)XamlReader.Load(source);
        scroll=Find<ScrollViewer>("Scroller");
        cards=Find<ItemsControl>("Sessions");
        cards.ItemsSource=Rows;
        field=Find<TextBox>("Nickname");
        SetupAccounts(); SetupLauncher();
        scroll.ScrollChanged+=delegate { Resize(); };
        scroll.SizeChanged+=delegate { Resize(); };
        Btn("HideApp").Click+=delegate { View.WindowState=WindowState.Minimized; };
        Btn("MaxApp").Click+=delegate { View.WindowState=View.WindowState==WindowState.Maximized ? WindowState.Normal : WindowState.Maximized; };
        Btn("CloseApp").Click+=delegate { View.Close(); };
        View.StateChanged+=delegate {
            Find<Grid>("Frame").Margin=new Thickness(View.WindowState==WindowState.Maximized ? 8 : 0);
            if (View.WindowState!=WindowState.Minimized) Refresh();
        };
        Btn("Mode").Click+=delegate { Toggle(); };
        Btn("Tile").Click+=delegate {
            if (Desktop.Tile(new WindowInteropHelper(View).Handle,layout)) View.WindowState=WindowState.Minimized;
            else Text("Summary").Text="Could not tile all windows. Check that two players are open in windowed mode.";
        };
        cards.AddHandler(Button.ClickEvent,new RoutedEventHandler(CardClick));
        Btn("Cancel").Click+=delegate { field.Clear(); Dismiss(); };
        Btn("Confirm").Click+=delegate { Accept(); };
        View.PreviewKeyDown+=delegate(object sender,KeyEventArgs e) {
            if (confirm==null) return;
            if (e.Key==Key.Escape) { e.Handled=true; field.Clear(); Dismiss(); }
            else if (e.Key==Key.Enter && field.IsKeyboardFocused) { e.Handled=true; Accept(); }
        };
        View.Closing+=delegate(object sender,CancelEventArgs args) {
            if (closing || !locks.Active) return;
            args.Cancel=true;
            Ask("Stop and exit?","Stopping multi-instance mode may close extra Roblox windows.","Stop and exit",
                delegate { closing=true; View.Close(); },null);
        };
        View.Closed+=delegate { timer.Stop(); locks.Dispose(); };
        timer.Interval=TimeSpan.FromSeconds(2);
        timer.Tick+=delegate { if(View.WindowState!=WindowState.Minimized) Refresh(); };
    }
    void Resize() {
        double w=scroll.ViewportWidth;
        if(w<1) return;
        int columns=Math.Max(1,Math.Min(4,(int)(w/359)));
        double width=Math.Floor(w/columns);
        var old=cards.ItemContainerStyle;
        if (old!=null && (double)((Setter)old.Setters[0]).Value==width) return;
        var style=new Style(typeof(ContentPresenter));
        style.Setters.Add(new Setter(FrameworkElement.WidthProperty,width));
        cards.ItemContainerStyle=style;
    }
    internal void Update(List<Desktop.Client> windows) {
        if (windows==null) { Text("Summary").Text="Could not read the window list. Retrying…"; return; }
        for(int i=Rows.Count-1;i>=0;i--) {
            var saved=Rows[i].Client;
            if (!windows.Exists(c=>c.Pid==saved.Pid && c.Window==saved.Window)) Rows.RemoveAt(i);
        }
        if(Rows.Count==0) sequence=0;
        int minimized=0;
        foreach(var c in windows) {
            if(c.Minimized) minimized++;
            Session found=null;
            foreach(var s in Rows) if(s.Client.Pid==c.Pid && s.Client.Window==c.Window) { found=s; break; }
            if(found==null) Rows.Add(new Session { Client=c,Number=++sequence });
            else if(found.Client.Minimized!=c.Minimized) { found.Client=c; found.Notify(); }
        }
        Find<StackPanel>("Empty").Visibility=Rows.Count==0 ? Visibility.Visible : Visibility.Collapsed;
        Btn("Tile").IsEnabled=Rows.Count>1;
        Text("Summary").Text=Rows.Count+" Roblox window"+(Rows.Count==1?"":"s")+"   ·   "+minimized+" minimized";
    }
    internal void ShowConflict(uint pid) {
        blocked=pid!=0;
        Text("Hint").Text=blocked ?
            "Roblox is still running in the background (PID "+pid+"). Wait for it to exit, then retry." :
            "Windows could not reserve both locks. Check for another helper or an access restriction.";
    }
    void Refresh() {
        Update(Desktop.Scan());
        if (!blocked || locks.Active) return;
        if (Rows.Count!=0) {
            Text("Hint").Text="Close Roblox before starting this mode.";
            return;
        }
        uint pid=Desktop.BackgroundPlayer();
        if (pid!=0) ShowConflict(pid);
        else {
            blocked=false;
            Text("Hint").Text="The Roblox process exited. Click Start to try again.";
        }
    }
    void CardClick(object sender,RoutedEventArgs e) {
        var b=e.OriginalSource as Button;
        if(b==null) return;
        var s=b.DataContext as Session;
        if (s==null) return;
        if((string)b.Tag=="Rename") { Rename(s); return; }
        if(!Desktop.Operate(s.Client,(string)b.Tag=="Focus")) {
            Text("Summary").Text="Windows could not switch to this player.";
            return;
        }
        View.Dispatcher.BeginInvoke(new Action(Refresh),DispatcherPriority.ApplicationIdle);
    }
    internal void Rename(Session s) {
        Ask("Edit nickname","Only shown here until this window or Offline Multi closes. Leave blank to reset.","Save",
            delegate {
                if (!Rows.Contains(s)) return;
                s.Alias=field.Text.Replace("\r"," ").Replace("\n"," ").Replace("\t"," ").Trim();
                s.Notify();
            },s.Alias);
        Btn("UseLabel").Visibility=Visibility.Visible;
    }
    void Ask(string title,string message,string action,Action handler,string edit) {
        Btn("UseLabel").Visibility=Visibility.Collapsed;
        field.MaxLength=32;
        if(edit==null) field.Clear();
        confirm=handler;
        Text("Heading").Text=title;
        Text("Explanation").Text=message;
        Btn("Confirm").Content=action;
        Find<Border>("Field").Visibility=edit==null ? Visibility.Collapsed : Visibility.Visible;
        PageEnabled(false);
        Find<Grid>("Overlay").Visibility=Visibility.Visible;
        if(edit!=null) { field.Text=edit; field.Focus(); field.SelectAll(); }
        else Btn("Cancel").Focus();
    }
    void Dismiss() {
        confirm=null;
        Find<Grid>("Overlay").Visibility=Visibility.Collapsed;
        PageEnabled(true);
        if(Find<Grid>("AccountsPage").IsVisible) Btn("AddAccount").Focus(); else Btn("Mode").Focus();
    }
    internal void Accept() {
        var action=confirm;
        Dismiss();
        if(action!=null) action();
        field.Clear();

    }
    void Toggle() {
        if(locks.Active) {
            Ask("Stop multi-instance mode?","Extra Roblox windows may close when you stop.","Stop",delegate {
                locks.Dispose();
                Btn("Mode").Content="Start";
                Text("State").Text="Off";
                Text("Hint").Text="Close Roblox before starting. This mode may put your account at risk.";
            },null);
        } else if(Rows.Count!=0) {
            blocked=true;
            Text("Hint").Text="Roblox is already open. Close all Roblox windows before starting this mode.";
        } else {
            Ask("Start multi-instance mode?","Roblox may restrict this behavior. Account safety is not guaranteed. You can use the window controls with this mode off.","Start",delegate {
                if(!locks.Start()) { ShowConflict(Desktop.BackgroundPlayer()); return; }
                blocked=false;
                Btn("Mode").Content="Stop";
                Text("State").Text="Active";
                Text("Hint").Text="Keep this dashboard open. Launch games from the official Roblox website.";
            },null);
        }
    }
#if !TEST
    [STAThread] static void Main() {
        var app=new Application();
        var dashboard=new Dashboard();
        dashboard.Refresh();
        dashboard.timer.Start();
        app.Run(dashboard.View);
    }
#endif
}
