#define UNICODE
#define WIN32_LEAN_AND_MEAN
#include <windows.h>

#ifdef TEST_LOCKS
#define PREFIX L"OfflineMulti_Test_"
#else
#define PREFIX L""
#endif

static HANDLE first, second;

static void stop(void) {
    if (second) { ReleaseMutex(second); CloseHandle(second); second = NULL; }
    if (first) { ReleaseMutex(first); CloseHandle(first); first = NULL; }
}

static HANDLE reserve(LPCWSTR name) {
    SetLastError(0);
    HANDLE h = CreateMutexW(NULL, TRUE, name);
    if (h && GetLastError() == ERROR_ALREADY_EXISTS) {
        CloseHandle(h);
        return NULL;
    }
    return h;
}

static BOOL start(void) {
    first = reserve(PREFIX L"ROBLOX_singletonMutex");
    // A mutex here reserves the name without creating a signaled event.
    if (first) second = reserve(PREFIX L"ROBLOX_singletonEvent");
    if (second) return TRUE;
    stop();
    return FALSE;
}

#include "dashboard.h"
static INT_PTR CALLBACK dialog(HWND w, UINT msg, WPARAM wp, LPARAM lp) {
    (void)lp;
    if (msg == WM_INITDIALOG) {
        refresh(w);
        SetTimer(w,1,3000,NULL);
        return TRUE;
    }
    if (msg==WM_TIMER && !IsIconic(w)) { refresh(w); return TRUE; }
    if (msg==WM_COMMAND && LOWORD(wp)==113) { tile(w); return TRUE; }
    if (msg==WM_COMMAND && (LOWORD(wp)==112 || (LOWORD(wp)==110 && HIWORD(wp)==LBN_DBLCLK))) {
        int i=selected(w);
        if (i>=0 && valid(clients.items[i])) {
            HWND target=clients.items[i].window;
            if (IsIconic(target)) ShowWindowAsync(target,SW_RESTORE);
            SetForegroundWindow(target);
        } else refresh(w);
        return TRUE;
    }
    if (msg == WM_CLOSE || (msg == WM_COMMAND && LOWORD(wp) == IDCANCEL)) {
        if (first && MessageBoxW(w,L"Stopping may close extra game windows. Stop and exit?",
            L"Offline Multi",MB_YESNO | MB_DEFBUTTON2 | MB_ICONWARNING) != IDYES) return TRUE;
        stop();
        EndDialog(w,0);
        return TRUE;
    }
    if (msg != WM_COMMAND || LOWORD(wp) != 114) return FALSE;
    if (first) {
        if (MessageBoxW(w,L"Stopping may close extra game windows. Continue?",
            L"Offline Multi",MB_YESNO | MB_DEFBUTTON2 | MB_ICONWARNING) != IDYES) return TRUE;
        stop();
        SetDlgItemTextW(w,101,L"Stopped. Close all Roblox windows before starting.");
        SetDlgItemTextW(w,114,L"Start");
    } else if (start()) {
        SetDlgItemTextW(w,101,L"Active. Keep this window open. Launch games yourself from the official Roblox website.");
        SetDlgItemTextW(w,114,L"Stop");
    } else {
        SetDlgItemTextW(w,101,L"Could not reserve both locks. Close Roblox and any other multi-instance tools, then try again.");
    }
    return TRUE;
}

void entry(void) {
    SetProcessDPIAware();
    INT_PTR result = DialogBoxParamW(GetModuleHandleW(NULL),MAKEINTRESOURCEW(100),NULL,dialog,0);
    stop();
    ExitProcess(result == -1 ? 1 : 0);
}
