using Microsoft.Win32;
using System;
using System.Collections.Generic;
using System.ComponentModel;
using System.Diagnostics;
using System.Globalization;
using System.IO;
using System.Linq;
using System.Windows;
using System.Windows.Controls;

internal sealed class Account {
    internal Guid Id;
    public string Label { get; internal set; }
    public bool Picked { get; set; }
    public bool Favorite { get; set; }
    public string Group { get; set; }
    public string Star { get { return Favorite ? "★" : "☆"; } }
    public string Initial { get { return StringInfo.GetNextTextElement(Label).ToUpperInvariant(); } }
}

internal sealed partial class Dashboard {
    const string BrowserNote="Sign in on roblox.com in Edge. Each label uses separate browser storage on this PC. Check the displayed account before playing.";
#if TEST
    internal LabelStore store;
#else
    readonly LabelStore store=new LabelStore(Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),"OfflineMulti"));
#endif
    List<Account> saved=new List<Account>();
    void PageEnabled(bool enabled) {
        Find<Grid>("Body").IsEnabled=Find<Grid>("AccountsPage").IsEnabled=Find<Border>("Footer").IsEnabled=
            Btn("SessionTab").IsEnabled=Btn("AccountTab").IsEnabled=enabled;
    }
    void SetupAccounts() {
        View.SizeChanged+=delegate { Find<StackPanel>("Badge").Visibility=View.ActualWidth<704 ? Visibility.Collapsed : Visibility.Visible; };
        Btn("AccountTab").Click+=delegate { SwitchPage(true); };
        Btn("SessionTab").Click+=delegate { SwitchPage(false); };
        Btn("AddAccount").Click+=delegate { EditAccount(null); };
        Find<TextBox>("Search").TextChanged+=delegate { FilterAccounts(); };
        Find<ItemsControl>("Accounts").AddHandler(Button.ClickEvent,new RoutedEventHandler(AccountClick));
    }
    void SwitchPage(bool accounts) {
        Find<Grid>("Body").Visibility=accounts?Visibility.Collapsed:Visibility.Visible;
        Find<Grid>("AccountsPage").Visibility=accounts?Visibility.Visible:Visibility.Collapsed;
        Btn("AccountTab").Style=(Style)View.FindResource(accounts?(object)typeof(Button):"Plain");
        Btn("SessionTab").Style=(Style)View.FindResource(accounts?(object)"Plain":typeof(Button));
        if(accounts) AccountWork(delegate { ReloadAccounts(); });
    }
    void ReloadAccounts() {
        var ids=new HashSet<Guid>(saved.Where(a=>a.Picked).Select(a=>a.Id));
        saved=store.Load();
        foreach(var a in saved) a.Picked=ids.Contains(a.Id);
        Text("AccountHint").Text=BrowserNote;
        FilterAccounts();
    }
    void FilterAccounts() {
        string term=Find<TextBox>("Search").Text.Trim();
        Text("Placeholder").Visibility=term.Length==0 ? Visibility.Visible : Visibility.Collapsed;
        var shown=saved.Where(x=>x.Label.IndexOf(term,StringComparison.OrdinalIgnoreCase)>=0 || x.Group.IndexOf(term,StringComparison.OrdinalIgnoreCase)>=0).ToList();
        Find<ItemsControl>("Accounts").ItemsSource=shown;
        Text("AccountCount").Text=saved.Count+" saved label"+(saved.Count==1?"":"s")+"   ·   Microsoft Edge";
        Text("AccountEmpty").Text=shown.Count>0 ? "" : (saved.Count==0 ? "Add a label, then select Open to sign in." : "No matching labels.");
        CountPicked();
    }
    void AccountWork(Action task) {
        try { task(); }
        catch(InvalidOperationException ex) { Text("AccountHint").Text=ex.Message; }
        catch(IOException) { Text("AccountHint").Text="Could not read or save the label. Reopen Accounts to refresh."; }
        catch(UnauthorizedAccessException) { Text("AccountHint").Text="Windows denied access to local settings."; }
        catch(System.Security.SecurityException) { Text("AccountHint").Text="Windows blocked the browser policy check."; }
        catch(Win32Exception) { Text("AccountHint").Text="Windows could not start Microsoft Edge."; }
    }
    internal void EditAccount(Account account) {
        Ask(account==null?"Add account":"Rename account",
            "Choose a label, never a password or cookie. This label stays on this PC. Select Open afterward to sign in with Edge.",
            account==null?"Add":"Save",delegate {
                AccountWork(delegate {
                    store.Save(account,field.Text);
                    Find<TextBox>("Search").Clear();
                    ReloadAccounts();
                });
            },account==null?"":account.Label);
    }
    internal void ForgetAccount(Account a) {
        Ask("Forget this label?","Sign out in Edge first. Removing this shortcut leaves the browser data on this PC. Recreating the label will start fresh.","Forget",
            delegate { AccountWork(delegate { store.Forget(a); ReloadAccounts(); }); },null);
    }
    void AccountClick(object sender,RoutedEventArgs e) {
        var b=e.OriginalSource as System.Windows.Controls.Primitives.ButtonBase;
        var a=b==null ? null : b.DataContext as Account;
        if(a==null) return;
        switch((string)b.Tag) {
            case "Pick": a.Picked=((CheckBox)b).IsChecked==true; CountPicked(); break;
            case "Star": AccountWork(delegate { a.Favorite=!a.Favorite; store.Save(a,a.Label); ReloadAccounts(); }); break;
            case "Group":
                Ask("Account group","Enter a group name or clear it to ungroup. Search by group to select several accounts.","Save",delegate {
                    AccountWork(delegate { a.Group=field.Text.Trim(); store.Save(a,a.Label); ReloadAccounts(); });
                },a.Group);
                break;
            case "Edit": EditAccount(a); break;
            case "Forget": ForgetAccount(a); break;
            case "Open": OpenPages(new List<Account>{a}); break;
        }
    }
}

internal sealed class LabelStore {
    readonly string root;
    internal LabelStore(string folder) { root=folder; }
    string Folder { get { return Path.Combine(root,"Labels"); } }
    string Record(Guid id) { return Path.Combine(Folder,id.ToString("N")+".txt"); }
    internal List<Account> Load() {
        var result=new List<Account>();
        if(!Directory.Exists(Folder)) return result;
        foreach(var file in Directory.GetFiles(Folder,"*.txt")) {
            Guid id;
            if(!Guid.TryParseExact(Path.GetFileNameWithoutExtension(file),"N",out id)) continue;
            var info=new FileInfo(file);
            if(info.Length>256 || (info.Attributes & FileAttributes.ReparsePoint)!=0) continue;
            var lines=File.ReadAllLines(file);
            if (lines.Length==0) continue;
            string name=lines[0].Trim();
            var group=lines.Length>1?lines[1].Trim():"";
            if(name.Length>0 && name.Length<=32 && !name.Any(Char.IsControl))
                result.Add(new Account { Id=id,Label=name,Group=group,Favorite=lines.Length>2 && lines[2]=="1" });
        }
        return result.OrderByDescending(a=>a.Favorite).ThenBy(a=>a.Label,StringComparer.OrdinalIgnoreCase).ToList();
    }
    internal void Save(Account original, string input) {
        string name=input.Trim();
        if(name.Length==0 || name.Length>32 || name.Any(Char.IsControl))
            throw new InvalidOperationException("Enter a short account label.");
        if(Load().Any(x=>(original==null || x.Id!=original.Id) && String.Equals(x.Label,name,StringComparison.OrdinalIgnoreCase)))
            throw new InvalidOperationException("That label already exists. Choose a different one.");
        Directory.CreateDirectory(Folder);
        var path=Record(original==null ? Guid.NewGuid() : original.Id);
        var temp=path+"."+Guid.NewGuid().ToString("N")+".tmp";
        try {
            string group=original==null?"":original.Group ?? "";
            if(group.Length>32 || group.Any(Char.IsControl)) throw new InvalidOperationException("Choose a short group name.");
            File.WriteAllLines(temp,new[]{name,group,original!=null && original.Favorite?"1":"0"});
            if(original==null) File.Move(temp,path);
            else File.Replace(temp,path,null);
        } finally { if(File.Exists(temp)) File.Delete(temp); }
    }
    internal void Forget(Account account) { File.Delete(Record(account.Id)); }
    internal string BrowserFolder(Account a) {
        return Path.Combine(root,"Edge",a.Id.ToString("N"));
    }
    internal string GameFile { get { return Path.Combine(root,"games.txt"); } }
    internal ProcessStartInfo LaunchInfo(Account a, long place=0) {
        string edge=new[]{Environment.SpecialFolder.ProgramFilesX86,Environment.SpecialFolder.ProgramFiles}
            .Select(p=>Path.Combine(Environment.GetFolderPath(p),"Microsoft","Edge","Application","msedge.exe"))
            .FirstOrDefault(File.Exists);
        if(edge==null) throw new InvalidOperationException("Microsoft Edge was not found in Program Files.");
        const string policy=@"\SOFTWARE\Policies\Microsoft\Edge";
        foreach(string hive in new[]{"HKEY_LOCAL_MACHINE","HKEY_CURRENT_USER"})
            if(Registry.GetValue(hive+policy,"UserDataDir",null)!=null)
                throw new InvalidOperationException("Edge uses a managed data folder. Separate sign-ins cannot be guaranteed.");
        return new ProcessStartInfo {
            FileName=edge, UseShellExecute=false,
            Arguments="--user-data-dir=\""+BrowserFolder(a)+"\" --no-first-run --no-default-browser-check --new-window https://www.roblox.com/"+(place>0?"games/"+place.ToString(CultureInfo.InvariantCulture):"home")
        };
    }
}
