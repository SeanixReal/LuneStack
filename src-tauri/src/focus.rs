use crate::{desktop::scan, Result};
use std::{mem::size_of, sync::Mutex, thread::sleep, time::Duration};
use windows_sys::Win32::{
    Foundation::HWND,
    UI::{Input::KeyboardAndMouse::*, WindowsAndMessaging::*},
};

static CYCLE: Mutex<()> = Mutex::new(());

fn last_input() -> Option<u32> {
    let mut info = LASTINPUTINFO {
        cbSize: size_of::<LASTINPUTINFO>() as u32,
        dwTime: 0,
    };
    (unsafe { GetLastInputInfo(&mut info) } != 0).then_some(info.dwTime)
}
fn eligible(h: HWND, pid: u32) -> bool {
    let mut owner = 0;
    unsafe {
        GetWindowThreadProcessId(h, &mut owner);
        owner == pid
            && IsIconic(h) == 0
            && IsWindowEnabled(h) != 0
            && GetWindow(h, GW_CHILD).is_null()
    }
}
fn busy() -> bool {
    (1..=254).any(|vk| unsafe { GetAsyncKeyState(vk) < 0 })
}
fn space(up: bool) -> bool {
    let input = INPUT {
        r#type: INPUT_KEYBOARD,
        Anonymous: INPUT_0 {
            ki: KEYBDINPUT {
                wVk: VK_SPACE,
                wScan: 0x39,
                dwFlags: if up { KEYEVENTF_KEYUP } else { 0 },
                time: 0,
                dwExtraInfo: 0,
            },
        },
    };
    unsafe { SendInput(1, &input, size_of::<INPUT>() as i32) == 1 }
}
trait Input {
    fn foreground(&self) -> HWND;
    fn activate(&self, h: HWND) -> bool;
    fn ready(&self, h: HWND, pid: u32) -> bool;
    fn stamp(&self) -> Option<u32>;
    fn busy(&self) -> bool;
    fn space(&self, up: bool) -> bool;
    fn wait(&self, ms: u64);
}
struct Windows;
impl Input for Windows {
    fn foreground(&self) -> HWND {
        unsafe { GetForegroundWindow() }
    }
    fn activate(&self, h: HWND) -> bool {
        unsafe { SetForegroundWindow(h) != 0 }
    }
    fn ready(&self, h: HWND, pid: u32) -> bool {
        eligible(h, pid)
    }
    fn stamp(&self) -> Option<u32> {
        last_input()
    }
    fn busy(&self) -> bool {
        busy()
    }
    fn space(&self, up: bool) -> bool {
        space(up)
    }
    fn wait(&self, ms: u64) {
        sleep(Duration::from_millis(ms))
    }
}
fn run(players: Vec<(u32, usize)>) -> Result<(usize, String)> {
    let _guard = CYCLE.try_lock().map_err(|_| "Focus mode is busy.")?;
    let live = scan()?.players;
    cycle(
        &Windows,
        live.into_iter()
            .map(|p| (p.pid, p.window))
            .filter(|p| players.contains(p)),
    )
}
fn cycle(
    input: &impl Input,
    players: impl IntoIterator<Item = (u32, usize)>,
) -> Result<(usize, String)> {
    let prev = input.foreground();
    if prev.is_null() || input.busy() {
        return Ok((0, "Keyboard or mouse busy".into()));
    }
    let mut sent = 0;
    let mut reason = "";
    let mut stamp = input.stamp().ok_or("Cannot check keyboard activity.")?;
    for (pid, window) in players {
        let h = window as HWND;
        if !input.ready(h, pid) {
            continue;
        }
        if input.foreground() != prev || input.busy() || input.stamp() != Some(stamp) {
            reason = "Activity detected";
            break;
        }
        if h != prev && !input.activate(h) {
            reason = "Windows blocked focus";
            continue;
        }
        input.wait(50);
        // Only press Space while the intended game is still foreground.
        let ok = input.ready(h, pid)
            && !input.busy()
            && input.stamp() == Some(stamp)
            && input.foreground() == h;
        if ok && input.space(false) {
            input.wait(100);
            // Always release a key we pressed, even after a focus change.
            if !input.space(true) && !input.space(true) {
                reason = "Space release failed";
            } else {
                sent += 1
            }
            stamp = input.stamp().unwrap_or(stamp);
            input.wait(50);
        } else {
            reason = "Input skipped";
        }
        if input.foreground() != h {
            reason = "Focus changed";
            break;
        }
        if h != prev && (!input.activate(prev) || input.foreground() != prev) {
            reason = "Could not restore focus";
            break;
        }
        if !ok || reason == "Space release failed" {
            break;
        }
    }
    Ok((sent, reason.into()))
}
#[tauri::command]
pub async fn focus_space(players: Vec<(u32, usize)>) -> Result<(usize, String)> {
    tauri::async_runtime::spawn_blocking(move || run(players))
        .await
        .map_err(|_| "Focus mode interrupted")?
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::cell::{Cell, RefCell};
    struct Fake {
        current: Cell<usize>,
        deny: bool,
        switch_at: u64,
        events: RefCell<Vec<usize>>,
    }
    impl Input for Fake {
        fn foreground(&self) -> HWND {
            self.current.get() as HWND
        }
        fn activate(&self, h: HWND) -> bool {
            if self.deny {
                return false;
            }
            self.events.borrow_mut().push(h as usize);
            self.current.set(h as usize);
            true
        }
        fn ready(&self, _: HWND, _: u32) -> bool {
            true
        }
        fn stamp(&self) -> Option<u32> {
            Some(1)
        }
        fn busy(&self) -> bool {
            false
        }
        fn space(&self, up: bool) -> bool {
            self.events.borrow_mut().push(if up { 11 } else { 10 });
            true
        }
        fn wait(&self, ms: u64) {
            self.events.borrow_mut().push(ms as usize);
            if ms == self.switch_at {
                self.current.set(4)
            }
        }
    }
    fn simulate(deny: bool, switch_at: u64) -> (usize, usize, Vec<usize>) {
        let fake = Fake {
            current: Cell::new(1),
            deny,
            switch_at,
            events: RefCell::default(),
        };
        let (sent, _) = cycle(&fake, [(22, 2), (33, 3)]).unwrap();
        (sent, fake.current.get(), fake.events.into_inner())
    }
    #[test]
    fn restores_between_players() {
        assert_eq!(
            simulate(false, 0),
            (
                2,
                1,
                vec![2, 50, 10, 100, 11, 50, 1, 3, 50, 10, 100, 11, 50, 1]
            )
        );
    }
    #[test]
    fn blocked_or_stolen_focus_sends_no_space() {
        assert_eq!(simulate(true, 0), (0, 1, vec![]));
        assert_eq!(simulate(false, 50), (0, 4, vec![2, 50]));
    }
    #[test]
    fn release_after_switch_without_taking_focus_back() {
        assert_eq!(simulate(false, 100), (1, 4, vec![2, 50, 10, 100, 11, 50]));
    }
}
