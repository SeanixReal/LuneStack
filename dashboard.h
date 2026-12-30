#include <tlhelp32.h>

typedef struct { HWND window; DWORD pid; } Client;
typedef struct { Client items[128]; int count; } Clients;
static Clients clients;

static BOOL isPlayer(DWORD pid) {
    HANDLE snapshot = CreateToolhelp32Snapshot(TH32CS_SNAPPROCESS,0);
    if (snapshot == INVALID_HANDLE_VALUE) return FALSE;
    PROCESSENTRY32W p = { .dwSize = sizeof(p) };
    BOOL found = FALSE;
    for (BOOL more=Process32FirstW(snapshot,&p); more; more=Process32NextW(snapshot,&p)) {
        if (p.th32ProcessID == pid) {
            found = !lstrcmpiW(p.szExeFile,L"RobloxPlayerBeta.exe");
            break;
        }
    }
    CloseHandle(snapshot);
    return found;
}

static BOOL CALLBACK collect(HWND w, LPARAM data) {
    Clients *out = (Clients *)data;
    WCHAR cls[64];
    DWORD pid = 0;
    if (!IsWindowVisible(w) || GetWindow(w,GW_OWNER) ||
        !GetClassNameW(w,cls,64) || lstrcmpW(cls,L"WINDOWSCLIENT")) return TRUE;
    GetWindowThreadProcessId(w,&pid);
    if (!pid || !isPlayer(pid)) return TRUE;
    int i=out->count;
    if (i>=128) return FALSE;
    while (i && out->items[i-1].pid>pid) {
        out->items[i]=out->items[i-1];
        --i;
    }
    out->items[i]=(Client){w,pid};
    out->count++;
    return TRUE;
}

static int selected(HWND w) {
    int i=(int)SendDlgItemMessageW(w,110,LB_GETCURSEL,0,0);
    return i>=0 && i<clients.count ? i : -1;
}

static void refresh(HWND w) {
    int old=selected(w);
    HWND previous=old<0 ? NULL : clients.items[old].window;
    clients.count=0;
    EnumWindows(collect,(LPARAM)&clients);
    SendDlgItemMessageW(w,110,LB_RESETCONTENT,0,0);
    int sel=0;
    WCHAR text[96];
    for (int i=0;i<clients.count;i++) {
        if (clients.items[i].window==previous) sel=i;
        wsprintfW(text,L"  Roblox  %02d        PID  %lu        %s",i+1,clients.items[i].pid,
            IsIconic(clients.items[i].window) ? L"Minimized" : L"Open");
        SendDlgItemMessageW(w,110,LB_ADDSTRING,0,(LPARAM)text);
    }
    if (clients.count) SendDlgItemMessageW(w,110,LB_SETCURSEL,sel,0);
    wsprintfW(text,L"Roblox windows  (%d)",clients.count);
    SetDlgItemTextW(w,111,text);
    EnableWindow(GetDlgItem(w,112),clients.count>0);
    EnableWindow(GetDlgItem(w,113),clients.count>1);
}

static BOOL valid(Client c) {
    DWORD pid=0;
    GetWindowThreadProcessId(c.window,&pid);
    return pid==c.pid && isPlayer(pid);
}

static RECT cell(RECT r,int count,int i) {
    int cols=1;
    while (cols*cols<count) cols++;
    int rows=(count+cols-1)/cols, row=i/cols, col=i%cols;
    int n=min(cols,count-row*cols);
    int width=r.right-r.left, height=r.bottom-r.top;
    return (RECT){r.left+width*col/n,r.top+height*row/rows,
                  r.left+width*(col+1)/n,r.top+height*(row+1)/rows};
}

static void tile(HWND w) {
    refresh(w);
    MONITORINFO m={.cbSize=sizeof(m)};
    if (clients.count<2 || !GetMonitorInfoW(MonitorFromWindow(w,MONITOR_DEFAULTTONEAREST),&m)) return;
    for (int i=0;i<clients.count;i++) {
        Client c=clients.items[i];
        if (!valid(c)) continue;
        RECT r=cell(m.rcWork,clients.count,i);
        if (IsIconic(c.window)||IsZoomed(c.window)) ShowWindowAsync(c.window,SW_RESTORE);
        SetWindowPos(c.window,NULL,r.left,r.top,r.right-r.left,r.bottom-r.top,
                     SWP_NOACTIVATE|SWP_NOZORDER|SWP_ASYNCWINDOWPOS);
    }
    ShowWindow(w,SW_MINIMIZE);
}
