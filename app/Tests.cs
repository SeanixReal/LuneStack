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
        for(int n=1;n<=128;n++) {
            var area=new Desktop.Rect{Left=-1920,Bottom=1040};
            int total=0;
            for(int i=0;i<n;i++) {
                var r=Desktop.Cell(area,n,i);
                Check(r.Left>=-1920 && r.Right<=0 && r.Top>=0 && r.Bottom<=1040,"bounds");
                total+=(r.Right-r.Left)*(r.Bottom-r.Top);
                for(int j=0;j<i;j++) {
                    var p=Desktop.Cell(area,n,j);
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
        Console.WriteLine("PASS: nickname lifecycle, cards, mode controls, isolated locks, layout geometry.");
    }
}
