use crate::{wide, Result};
use serde::Serialize;
use std::{
    collections::HashSet,
    mem::{size_of, zeroed},
    ptr::null_mut,
    sync::{mpsc, Mutex},
    thread,
};
use windows_sys::Win32::{
    Foundation::*,
    Graphics::Gdi::*,
    System::{Diagnostics::ToolHelp::*, Threading::*},
    UI::WindowsAndMessaging::*,
};

#[derive(Serialize, Clone, Debug)]
pub struct Player {
    pub(crate) pid: u32,
    pub(crate) window: usize,
    minimized: bool,
}
#[derive(Default, Serialize)]
pub struct Snapshot {
    pub(crate) players: Vec<Player>,
    pub(crate) background: Vec<u32>,
    active: bool,
}
struct Scan {
    ids: HashSet<u32>,
    players: Vec<Player>,
}
unsafe extern "system" fn visit(w: HWND, data: LPARAM) -> i32 {
    let scan = &mut *(data as *mut Scan);
    let mut pid = 0;
    GetWindowThreadProcessId(w, &mut pid);
    if scan.ids.contains(&pid) && IsWindowVisible(w) != 0 && GetWindow(w, GW_OWNER).is_null() {
        let mut class = [0u16; 64];
        let n = GetClassNameW(w, class.as_mut_ptr(), 64);
        if class[..n as usize]
            .iter()
            .copied()
            .eq("WINDOWSCLIENT".encode_utf16())
        {
            scan.players.push(Player {
                pid,
                window: w as usize,
                minimized: IsIconic(w) != 0,
            });
        }
    }
    1
}
pub(crate) fn scan() -> Result<Snapshot> {
    let mut s = Scan {
        ids: HashSet::new(),
        players: vec![],
    };
    unsafe {
        let h = CreateToolhelp32Snapshot(TH32CS_SNAPPROCESS, 0);
        if h == INVALID_HANDLE_VALUE {
            return Err("Windows couldn't enumerate processes.".into());
        }
        let mut p: PROCESSENTRY32W = zeroed();
        p.dwSize = size_of::<PROCESSENTRY32W>() as u32;
        if Process32FirstW(h, &mut p) == 0 {
            CloseHandle(h);
            return Err("Windows couldn't read the process list.".into());
        }
        loop {
            let len = p
                .szExeFile
                .iter()
                .position(|c| *c == 0)
                .unwrap_or(p.szExeFile.len());
            if String::from_utf16_lossy(&p.szExeFile[..len])
                .eq_ignore_ascii_case("RobloxPlayerBeta.exe")
            {
                s.ids.insert(p.th32ProcessID);
            }
            if Process32NextW(h, &mut p) == 0 {
                break;
            }
        }
        CloseHandle(h);
        if EnumWindows(Some(visit), &mut s as *mut Scan as isize) == 0 {
            return Err("Window scan failed.".into());
        }
    }
    s.players.sort_by_key(|p| p.pid);
    for p in &s.players {
        s.ids.remove(&p.pid);
    }
    Ok(Snapshot {
        players: s.players,
        background: s.ids.into_iter().collect(),
        active: false,
    })
}
#[tauri::command]
pub fn snapshot(mode: tauri::State<Mode>) -> Result<Snapshot> {
    let mut snap = scan()?;
    snap.active = mode.0.lock().map_err(|_| "Mode unavailable")?.is_some();
    Ok(snap)
}
#[tauri::command]
pub fn control(pid: u32, window: usize, action: &str) -> Result<()> {
    let p = scan()?
        .players
        .into_iter()
        .find(|p| p.pid == pid && p.window == window)
        .ok_or("This window closed.")?;
    let h = p.window as HWND;
    unsafe {
        match action {
            "focus" => {
                if p.minimized {
                    ShowWindowAsync(h, SW_RESTORE);
                }
                if SetForegroundWindow(h) == 0 {
                    return Err("Windows blocked focus. Select the player in the taskbar.".into());
                }
            }
            "space" => {
                // Never redirect input to the foreground or embedded verification UI.
                let mut owner = 0;
                GetWindowThreadProcessId(h, &mut owner);
                if owner != pid || GetForegroundWindow() == h || !GetWindow(h, GW_CHILD).is_null() {
                    return Err("Player is active or has an embedded window.".into());
                }
                if PostMessageW(h, WM_KEYDOWN, 0x20, 0x00390001) == 0
                    || PostMessageW(h, WM_KEYUP, 0x20, 0xc0390001u32 as isize) == 0
                {
                    return Err("Could not post Space.".into());
                }
            }
            "close" => {
                // Ask only the selected player to exit normally. Never terminate a process.
                let mut owner = 0;
                GetWindowThreadProcessId(h, &mut owner);
                if owner != p.pid || PostMessageW(h, WM_CLOSE, 0, 0) == 0 {
                    return Err("Could not request a normal close. Check Sessions.".into());
                }
            }
            "minimize" => {
                ShowWindowAsync(h, SW_MINIMIZE);
            }
            "restore" => {
                ShowWindowAsync(h, SW_RESTORE);
            }
            _ => return Err("Invalid action".into()),
        }
    }
    Ok(())
}
fn cell(r: RECT, n: i32, i: i32, layout: &str) -> RECT {
    let cols = match layout {
        "side" => n,
        "stack" => 1,
        _ => (n as f64).sqrt().ceil() as i32,
    };
    let rows = (n + cols - 1) / cols;
    let (x, y) = (i % cols, i / cols);
    let width = (n - y * cols).min(cols);
    let col = |k| r.left + (r.right - r.left) * k / width;
    let row = |k| r.top + (r.bottom - r.top) * k / rows;
    RECT {
        left: col(x),
        right: col(x + 1),
        top: row(y),
        bottom: row(y + 1),
    }
}
#[tauri::command]
pub fn tile(window: tauri::WebviewWindow, layout: &str) -> Result<()> {
    let players = scan()?.players;
    if players.len() < 2 {
        return Err("Open at least two Roblox players first.".into());
    }
    let owner = window.hwnd().map_err(|_| "Dashboard unavailable")?.0 as HWND;
    unsafe {
        let mut info: MONITORINFO = zeroed();
        info.cbSize = size_of::<MONITORINFO>() as u32;
        if GetMonitorInfoW(
            MonitorFromWindow(owner, MONITOR_DEFAULTTONEAREST),
            &mut info,
        ) == 0
        {
            return Err("Display unavailable.".into());
        }
        for (i, p) in players.iter().enumerate() {
            let mut pid = 0;
            let h = p.window as HWND;
            GetWindowThreadProcessId(h, &mut pid);
            if pid != p.pid {
                return Err("A player closed during tiling.".into());
            }
            let r = cell(info.rcWork, players.len() as i32, i as i32, layout);
            if p.minimized || IsZoomed(h) != 0 {
                ShowWindowAsync(h, SW_RESTORE);
            }
            if SetWindowPos(
                h,
                null_mut(),
                r.left,
                r.top,
                r.right - r.left,
                r.bottom - r.top,
                SWP_NOACTIVATE | SWP_NOZORDER | SWP_ASYNCWINDOWPOS,
            ) == 0
            {
                return Err("Could not arrange every player. Try windowed mode.".into());
            }
        }
    }
    window
        .minimize()
        .map_err(|_| "Could not minimize the dashboard.".into())
}

// A named mutex belongs to the creating thread. Release on that same thread.
struct Owned(HANDLE);
impl Owned {
    fn create(name: &str) -> Result<Self> {
        unsafe {
            SetLastError(0);
            let h = CreateMutexW(null_mut(), 1, wide(name).as_ptr());
            if h.is_null() {
                return Err("Windows couldn't reserve the name.".into());
            }
            if GetLastError() == ERROR_ALREADY_EXISTS {
                CloseHandle(h);
                return Err("Name already reserved.".into());
            }
            Ok(Self(h))
        }
    }
}
impl Drop for Owned {
    fn drop(&mut self) {
        unsafe {
            ReleaseMutex(self.0);
            CloseHandle(self.0);
        }
    }
}
struct Owner(mpsc::Sender<()>, thread::JoinHandle<()>);
impl Owner {
    fn acquire(prefix: String) -> Result<Self> {
        let (ready, rx) = mpsc::sync_channel(1);
        let (tx, exit) = mpsc::channel();
        let worker = thread::spawn(move || {
            let Ok(_a) = Owned::create(&format!("{prefix}ROBLOX_singletonMutex")) else {
                return;
            };
            let Ok(_b) = Owned::create(&format!("{prefix}ROBLOX_singletonEvent")) else {
                return;
            };
            if ready.send(()).is_ok() {
                let _ = exit.recv();
            }
        });
        rx.recv().map_err(|_| {
            "Windows couldn't reserve both locks. Close Roblox and other multi-instance tools."
        })?;
        Ok(Self(tx, worker))
    }
    fn stop(self) {
        let _ = self.0.send(());
        let _ = self.1.join();
    }
}
#[derive(Default)]
pub struct Mode(Mutex<Option<Owner>>);
impl Mode {
    pub fn active(&self) -> bool {
        self.0.lock().is_ok_and(|v| v.is_some())
    }
    pub fn stop(&self) {
        if let Ok(mut g) = self.0.lock() {
            if let Some(owner) = g.take() {
                owner.stop()
            }
        }
    }
}
#[tauri::command]
pub fn set_mode(mode: tauri::State<Mode>, enabled: bool) -> Result<()> {
    if !enabled {
        mode.stop();
        return Ok(());
    }
    let mut g = mode.0.lock().map_err(|_| "Mode unavailable")?;
    if g.is_none() {
        let s = scan()?;
        if !s.players.is_empty() {
            return Err("Close Roblox before starting this mode.".into());
        }
        *g=Some(Owner::acquire(String::new()).map_err(|e|match s.background.first(){Some(id)=>format!("Roblox is still running in the background (PID {id}). Wait for it to exit, then retry."),None=>e})?);
    }
    Ok(())
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn isolated_locks() {
        let prefix = format!("test_{}_", uuid::Uuid::new_v4());
        let b = Owned::create(&format!("{prefix}ROBLOX_singletonEvent")).unwrap();
        assert!(Owner::acquire(prefix.clone()).is_err());
        drop(b);
        for _ in 0..100 {
            let a = Owner::acquire(prefix.clone()).unwrap();
            assert!(Owner::acquire(prefix.clone()).is_err());
            a.stop();
        }
    }
    #[test]
    fn detect_only() {
        println!("Detected {} windows", scan().unwrap().players.len());
    }
    #[test]
    fn layouts() {
        let area = RECT {
            left: -1920,
            right: 0,
            top: 0,
            bottom: 1040,
        };
        for l in ["grid", "side", "stack"] {
            for n in 1..=128 {
                let mut sum = 0;
                for i in 0..n {
                    let r = cell(area, n, i, l);
                    assert!(r.left >= -1920 && r.right <= 0 && r.top >= 0 && r.bottom <= 1040);
                    sum += (r.right - r.left) * (r.bottom - r.top);
                    for j in 0..i {
                        let q = cell(area, n, j, l);
                        assert!(
                            q.left >= r.right
                                || q.right <= r.left
                                || q.top >= r.bottom
                                || q.bottom <= r.top
                        );
                    }
                }
                assert_eq!(sum, 1920 * 1040);
            }
        }
    }
}
