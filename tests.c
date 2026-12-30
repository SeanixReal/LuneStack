#define TEST_LOCKS
#include "main.c"
#include <assert.h>
#include <stdio.h>
int main(void) {
    LPCWSTR a = PREFIX L"ROBLOX_singletonMutex", b = PREFIX L"ROBLOX_singletonEvent";
    HANDLE existing = CreateEventW(NULL,TRUE,FALSE,b);
    assert(existing && !start() && !first && !second);
    assert(!OpenMutexW(SYNCHRONIZE,FALSE,a));
    CloseHandle(existing);
    existing = CreateMutexW(NULL,FALSE,a);
    assert(existing && !start() && !first && !second);
    CloseHandle(existing);
    for (int n=0;n<100;n++) {
        assert(start());
        assert(!reserve(a));
        assert(!CreateEventW(NULL,TRUE,FALSE,b) && GetLastError()==ERROR_INVALID_HANDLE);
        stop();
        assert(!OpenMutexW(SYNCHRONIZE,FALSE,a) && !OpenMutexW(SYNCHRONIZE,FALSE,b));
    }
    for (int n=1;n<=128;n++) {
        RECT area={-1920,0,0,1040};
        long total=0;
        for (int i=0;i<n;i++) {
            RECT r=cell(area,n,i);
            assert(r.left>=area.left && r.right<=area.right && r.top>=0 && r.bottom<=1040);
            total+=(r.right-r.left)*(r.bottom-r.top);
            for(int j=0;j<i;j++) {
                RECT overlap,prev=cell(area,n,j);
                assert(!IntersectRect(&overlap,&r,&prev));
            }
        }
        assert(total==1920*1040);
    }
    HWND w=CreateDialogParamW(GetModuleHandleW(NULL),MAKEINTRESOURCEW(100),NULL,dialog,0);
    assert(w && !first && !second);
    assert(SendDlgItemMessageW(w,110,LB_GETCOUNT,0,0)==clients.count);
    printf("Detected %d Roblox window(s). No game windows moved.\n",clients.count);
    assert(IsWindowEnabled(GetDlgItem(w,113))==(clients.count>1));
    SendMessageW(w,WM_COMMAND,114,0);
    assert(first && second);
    stop();
    DestroyWindow(w);
    puts("PASS: dashboard and layout sizes 1 to 128");
    puts("PASS: conflicts, rollback, reservation and 100 cleanup cycles");
}
