using System;
using System.IO;
using System.Collections.Generic;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Media;
using System.Windows.Media.Imaging;
using System.Threading;

static class Tests {
    static void Check(bool yes,string label) { if(!yes) throw new Exception(label); }
    static void Layout(Dashboard d,int width,int height,string name) {
        var root=d.Find<Grid>("Frame");
        root.Measure(new Size(width,height));
        root.Arrange(new Rect(0,0,width,height));
        root.UpdateLayout();
        var view=new RenderTargetBitmap(width,height,96,96,PixelFormats.Pbgra32);
        view.Render(root);
        var encoder=new PngBitmapEncoder();
        encoder.Frames.Add(BitmapFrame.Create(view));
        using(var output=File.Create("docs/"+name+".png")) encoder.Save(output);
    }
    static void Click(Dashboard d,string name) {
        var b=d.Find<Button>(name);
        b.RaiseEvent(new RoutedEventArgs(Button.ClickEvent,b));
    }
    [STAThread] static int Main() {
        try { Run(); return 0; }
        catch(Exception e) { Console.Error.WriteLine(e); return 1; }
    }
    static Button Pencil(DependencyObject parent) {
        var button=parent as Button;
        if(button!=null && (string)button.Tag=="Rename") return button;
        for(int i=0;i<VisualTreeHelper.GetChildrenCount(parent);i++) {
            var found=Pencil(VisualTreeHelper.GetChild(parent,i));
            if(found!=null) return found;
        }
        return null;
    }
    static void Run() {
        new Application();
        var d=new Dashboard();
        var list=new List<Desktop.Client>();
        d.Update(list);
        Layout(d,980,720,"empty");
        string[] names={"Main","Blue Moon","Skyline","Spare"};
        for(int i=0;i<4;i++) {
            list.Add(new Desktop.Client { Pid=(uint)(12480+i*1524), Window=new IntPtr(i+1), Minimized=i==1 });
            d.Update(list);
            d.Rename(d.Rows[i]);
            d.Find<TextBox>("Nickname").Text=" "+names[i]+" ";
            Click(d,"Confirm");
            Check(d.Rows[i].Name==names[i],"save");
        }
        Layout(d,980,720,"dashboard");
        var temp=Path.Combine(Path.GetTempPath(),"OfflineMultiTests-"+Guid.NewGuid().ToString("N"));
        d.store=new LabelStore(temp);
        Click(d,"AccountTab");
        foreach (var label in new[]{"Main","Blue Moon","Skyline","Spare"}) {
            Click(d,"AddAccount");
            d.Find<TextBox>("Nickname").Text=label;
            Click(d,"Confirm");
        }
        var records=d.store.Load();
        Check(records.Count==4,"saved accounts");
        var first=records[0];
        first.Favorite=true;
        first.Group="Team A";
        records[1].Group="Team A";
        d.store.Save(first,first.Label);
        d.store.Save(records[1],records[1].Label);
        Click(d,"AccountTab");
        d.Find<TextBox>("Search").Text="Team A";
        Click(d,"SelectShown");
        d.Find<TextBox>("Search").Text="";
        Check((string)d.Find<Button>("LaunchSelected").Content=="Open selected (2)","group selection");
        Check(Dashboard.PlaceId("https://www.roblox.com/games/12345/Title?secret=unused")==12345 &&
            Dashboard.PlaceId("https://roblox.com.example.org/games/123")==0 && Dashboard.PlaceId("0")==0 &&
            Dashboard.PlaceId("123 -switch")==0,"safe game targets");
        d.SaveGame(12345,"Example game");
        Check(d.store.LaunchInfo(first,12345).Arguments.EndsWith("https://www.roblox.com/games/12345"),"game URL");
        Layout(d,980,720,"accounts");
        Click(d,"LaunchSelected"); Click(d,"Confirm");
        Check((string)d.Find<Button>("LaunchSelected").Content=="Cancel (1)","batch dispatch");
        Click(d,"LaunchSelected"); Click(d,"ClearPicks");
        Check(!d.Find<Button>("LaunchSelected").IsEnabled,"cancel and clear");
        d.SaveGame(12345,null);
        File.Delete(d.store.GameFile);
        string path=d.store.BrowserFolder(first);
        Check(path!=d.store.BrowserFolder(records[1]),"separate data folders");
        var start=d.store.LaunchInfo(first);
        Check(!start.UseShellExecute && start.Arguments.Contains(path) && !start.Arguments.Contains(first.Label) &&
            start.Arguments.EndsWith("https://www.roblox.com/home"),"fixed Edge destination");
        d.Find<TextBox>("Search").Text="MOON";
        Check(d.Find<ItemsControl>("Accounts").Items.Count==1,"label search");
        d.EditAccount(first);
        d.Find<TextBox>("Nickname").Text="Alternate";
        d.Accept();
        Check(d.store.BrowserFolder(new LabelStore(temp).Load()[0])==path,"rename preserves browser folder");
        d.EditAccount(null);
        d.Find<TextBox>("Nickname").Text="ALTERNATE";
        d.Accept();
        Check(d.store.Load().Count==4,"duplicates rejected");
        foreach(var entry in d.store.Load()) { d.ForgetAccount(entry); d.Accept(); }
        Check(d.store.Load().Count==0,"forget labels");
        Directory.Delete(Path.Combine(temp,"Labels"));
        Directory.Delete(temp);
        Click(d,"SessionTab");
        d.Rename(d.Rows[1]);
        Layout(d,980,720,"nickname");
        d.Find<TextBox>("Nickname").Text="changed";
        Click(d,"Cancel");
        Check(d.Rows[1].Name==names[1],"cancel");
        var saved=list[0];
        list.Reverse(); d.Update(list);
        Check(d.Rows[0].Name==names[0],"preserve on reorder");
        d.Rename(d.Rows[0]); d.Find<TextBox>("Nickname").Text="   "; d.Accept();
        Check(d.Rows[0].Name=="Session 01","reset");
        d.Rename(d.Rows[1]);
        list.RemoveAt(2);
        d.Update(list);
        d.Find<TextBox>("Nickname").Text="stale"; d.Accept();
        Check(d.Rows.Count==3 && d.Rows[1].Name=="Skyline","close during edit");
        list.Remove(saved);
        saved.Window=new IntPtr(78); list.Add(saved);
        d.Update(list);
        Check(d.Rows[2].Alias=="","new window");
        Layout(d,610,475,"small");
        d.Update(new List<Desktop.Client>());
        d.ShowConflict(12345);
        Check(d.Find<TextBlock>("Hint").Text.Contains("12345"),"background player feedback");
        Click(d,"Mode"); Click(d,"Confirm");
        Check(d.Find<TextBlock>("State").Text=="Active","mode start");
        Click(d,"Mode"); Click(d,"Confirm");
        Check(d.Find<TextBlock>("State").Text=="Off","mode stop");
        using(var locks=new Reservations()) {
            using(var conflict=new EventWaitHandle(false,EventResetMode.ManualReset,"OfflineMulti_Test_ROBLOX_singletonEvent"))
                Check(!locks.Start(),"event conflict");
            using(var conflict=new Mutex(false,"OfflineMulti_Test_ROBLOX_singletonMutex"))
                Check(!locks.Start(),"mutex conflict");
            for (int i=0;i<100;i++) { Check(locks.Start(),"start"); locks.Dispose(); }
        }
        for(int layout=0;layout<3;layout++) for(int n=1;n<=128;n++) {
            var area=new Desktop.Rect{Left=-1920,Bottom=1040};
            int total=0;
            for(int i=0;i<n;i++) {
                var r=Desktop.Cell(area,n,i,layout);
                Check(r.Left>=-1920 && r.Right<=0 && r.Top>=0 && r.Bottom<=1040,"bounds");
                total+=(r.Right-r.Left)*(r.Bottom-r.Top);
                for(int j=0;j<i;j++) {
                    var p=Desktop.Cell(area,n,j,layout);
                    Check(p.Left>=r.Right||r.Left>=p.Right||p.Top>=r.Bottom||r.Top>=p.Bottom,"overlap");
                }
            }
            Check(total==1920*1040,"coverage");
        }
        // Exercise WPF window chrome and the real card event route off-screen.
        var live=new Dashboard();
        live.View.ShowActivated=false;
        live.View.ShowInTaskbar=false;
        live.View.WindowStartupLocation=WindowStartupLocation.Manual;
        live.View.Left=SystemParameters.VirtualScreenLeft-1400;
        live.View.Top=SystemParameters.VirtualScreenTop-1400;
        live.Update(list);
        live.View.Show();
        live.View.UpdateLayout();
        Check(new System.Windows.Interop.WindowInteropHelper(live.View).Handle!=IntPtr.Zero,"window creation");
        var pencil=Pencil(live.View);
        Check(pencil!=null,"card pencil");
        pencil.RaiseEvent(new RoutedEventArgs(Button.ClickEvent,pencil));
        Check(live.Find<Grid>("Overlay").Visibility==Visibility.Visible,"card editor");
        live.Find<TextBox>("Nickname").Text="Sample";
        Click(live,"Confirm");
        Check(live.Rows[0].Name=="Sample","routed rename");
        live.View.Close();
        var current=Desktop.Scan();
        Check(current!=null,"scan");
        Console.WriteLine("Detected {0} local Roblox windows without controlling them.",current.Count);
        Console.WriteLine("PASS: saved labels, groups, games, queue, nicknames, cards, mode controls, isolated locks, three layouts.");
    }
}
