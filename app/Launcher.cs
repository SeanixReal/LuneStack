using System;
using System.IO;
using System.Linq;
using System.Collections.Generic;
using System.Diagnostics;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Controls.Primitives;
using System.Windows.Media;
using System.Windows.Threading;

internal sealed partial class Dashboard {
    int layout;
    long place;
    readonly Dictionary<long,string> games=new Dictionary<long,string>();
    readonly DispatcherTimer batch=new DispatcherTimer { Interval=TimeSpan.FromMilliseconds(1500) };
    readonly Queue<Account> pending=new Queue<Account>();
    long batchPlace;
    void Menu(string button, params KeyValuePair<string,Action>[] options) {
        var panel=new StackPanel();
        var popup=new Popup { PlacementTarget=Btn(button),Placement=PlacementMode.Bottom,StaysOpen=false,AllowsTransparency=true };
        foreach(var entry in options) {
            var option=entry;
            var b=new Button { Style=(Style)View.FindResource("Plain"),Content=option.Key,
                Foreground=Brushes.White,MinWidth=156,MaxWidth=380 };
            b.Click+=delegate { popup.IsOpen=false; option.Value(); };
            panel.Children.Add(b);
        }
        popup.Child=new Border { Padding=new Thickness(5),CornerRadius=new CornerRadius(10),
            Background=new SolidColorBrush(Color.FromRgb(38,39,53)), BorderThickness=new Thickness(1),
            BorderBrush=new SolidColorBrush(Color.FromRgb(68,69,85)),
            Child=new ScrollViewer { Content=panel,MaxHeight=288,VerticalScrollBarVisibility=ScrollBarVisibility.Auto } };
        popup.IsOpen=true;
    }
    static KeyValuePair<string,Action> Choice(string title,Action action) {
        return new KeyValuePair<string,Action>(title,action);
    }
    void SetupLauncher() {
        Btn("Layout").Click+=delegate {
            string[] styles={"Grid","Side by side","Stacked"};
            Menu("Layout",styles.Select((name,index)=>Choice(name,delegate {
                layout=index; Btn("Layout").Content=name+"  ▾";
            })).ToArray());
        };
        Btn("UseLabel").Click+=delegate {
            try {
                var labels=store.Load();
                if(labels.Count==0) { Text("Explanation").Text="Add labels in Accounts first, or type a nickname below."; return; }
                Menu("UseLabel",labels.Select(a=>Choice(a.Label,delegate { field.Text=a.Label; field.Focus(); })).ToArray());
            } catch(IOException) { Text("Explanation").Text="Cannot read saved labels."; }
              catch(UnauthorizedAccessException) { Text("Explanation").Text="Access to labels was denied."; }
        };
        Btn("GameChoice").Click+=delegate { AccountWork(ChooseGame); };
        Btn("SelectShown").Click+=delegate {
            foreach(Account a in Find<ItemsControl>("Accounts").Items) a.Picked=true;
            FilterAccounts();
        };
        Btn("ClearPicks").Click+=delegate { foreach(var a in saved) a.Picked=false; FilterAccounts(); };
        Btn("LaunchSelected").Click+=delegate {
            if(batch.IsEnabled) { pending.Clear(); batch.Stop(); CountPicked(); Text("AccountHint").Text="Remaining requests canceled."; return; }
            var group=saved.Where(a=>a.Picked).ToList();
            if (group.Count==0) return;
            string labels=String.Join(", ",group.Take(4).Select(a=>a.Label))+(group.Count>4?" …":"");
            Ask("Open "+group.Count+" Edge window"+(group.Count==1?"":"s")+"?",
                Target()+" for "+labels+". Verify each account in Edge, then press Play on Roblox. Each browser window uses additional memory.",
                "Open",delegate { OpenPages(group); },null);
        };
        batch.Tick+=delegate { NextPage(); };
        View.Closed+=delegate { batch.Stop(); pending.Clear(); };
    }
    void CountPicked() {
        int count=saved.Count(a=>a.Picked);
        Btn("LaunchSelected").IsEnabled=batch.IsEnabled || count!=0;
        Btn("LaunchSelected").Content=batch.IsEnabled?"Cancel ("+pending.Count+")":"Open selected ("+count+")";
    }
    void OpenPages(List<Account> group) {
        if(batch.IsEnabled || group.Count==0) return;
        batchPlace=place;
        foreach(var a in group) pending.Enqueue(a);
        batch.Start();
        NextPage();
    }
    void NextPage() {
        if(pending.Count>0) {
            Account a=pending.Dequeue();
            bool success=false;
            AccountWork(delegate {
#if !TEST
                using(var process=Process.Start(store.LaunchInfo(a,batchPlace))) {}
#else
                store.LaunchInfo(a,batchPlace);
#endif
                success=true;
                Text("AccountHint").Text="Opening "+a.Label+" in Edge. Check the account before playing.";
            });
            if(!success) pending.Clear();
        }
        if(pending.Count==0) batch.Stop();
        CountPicked();
    }
    internal static long PlaceId(string value) {
        string s=value.Trim();
        Uri url;
        if(Uri.TryCreate(s,UriKind.Absolute,out url)) {
            if(url.Scheme!="https" || (url.Host!="www.roblox.com" && url.Host!="roblox.com") ||
               url.UserInfo.Length>0 || !url.IsDefaultPort || url.Segments.Length<3 || url.Segments[1]!="games/") return 0;
            s=url.Segments[2].TrimEnd('/');
        }
        long id;
        return s.All(c=>c>='0' && c<='9') && long.TryParse(s,out id) && id>0 ? id : 0;
    }
    string Target() { return place==0 ? "Roblox home" : games[place]; }
    internal void SelectGame(long id) {
        place=id;
        Text("Destination").Text=Target()+"  ▾";
        Btn("GameChoice").ToolTip=place==0?"Choose or save a game":Target()+"  ·  "+id;
    }
    void LoadGames() {
        games.Clear();
        if(File.Exists(store.GameFile)) foreach(string line in File.ReadAllLines(store.GameFile)) {
            var parts=line.Split('\t');
            if(parts.Length!=2 || parts[1].Length==0 || parts[1].Length>32) continue;
            long id=PlaceId(parts[0]);
            if(id!=0) games[id]=parts[1];
        }
        SelectGame(games.ContainsKey(place)?place:0);
    }
    internal void SaveGame(long id,string name) {
        LoadGames();
        if(name==null) games.Remove(id);
        else {
            name=name.Trim();
            if(id<=0 || name.Length==0 || name.Any(Char.IsControl) || name.Length>32)
                throw new InvalidOperationException("Enter a short game name.");
            games[id]=name;
        }
        Directory.CreateDirectory(Path.GetDirectoryName(store.GameFile));
        string temp=store.GameFile+"."+Guid.NewGuid().ToString("N")+".tmp";
        try {
            File.WriteAllLines(temp,games.Select(p=>p.Key+"\t"+p.Value));
            if(File.Exists(store.GameFile)) File.Replace(temp,store.GameFile,null);
            else File.Move(temp,store.GameFile);
        } finally { if(File.Exists(temp)) File.Delete(temp); }
        SelectGame(name==null?0:id);
    }
    void ChooseGame() {
        LoadGames();
        var choices=new List<KeyValuePair<string,Action>>();
        choices.Add(Choice("Roblox home",delegate { SelectGame(0); }));
        choices.Add(Choice("+ Save game",delegate {
            Ask("Save game","Enter a numeric place ID or a public roblox.com/games link. Only the place ID is kept.","Next",delegate {
                long id=PlaceId(field.Text);
                if(id==0) { Text("AccountHint").Text="Use a positive place ID or an official Roblox game link."; return; }
                View.Dispatcher.BeginInvoke(new Action(delegate {
                    Ask("Name this game","A short name for your saved game.","Save",
                        delegate { AccountWork(delegate { SaveGame(id,field.Text); }); },games.ContainsKey(id)?games[id]:"");
                }));
            },"");
            field.MaxLength=512;
        }));
        if(place!=0) choices.Add(Choice("Remove selected game",delegate {
            Ask("Remove game?","Remove "+Target()+" from the saved list?","Remove",
                delegate { AccountWork(delegate { SaveGame(place,null); }); },null);
        }));
        choices.AddRange(games.OrderBy(p=>p.Value).Select(p=>Choice(p.Value+"  ·  "+p.Key,delegate { SelectGame(p.Key); })));
        Menu("GameChoice",choices.ToArray());
    }
}
