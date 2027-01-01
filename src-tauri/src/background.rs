use crate::{desktop::scan, joins::started, Result};
use serde::{Deserialize, Serialize};
use std::collections::HashSet;
use windows_sys::Win32::{Foundation::*, System::Threading::*, UI::WindowsAndMessaging::*};

#[derive(Serialize, Deserialize, Clone, Debug, PartialEq, Eq)]
pub struct Target {
    pid: u32,
    created: String,
}

// Include owned dialogs and splash screens, even if they aren't dashboard cards.
unsafe extern "system" fn visible(w: HWND, data: LPARAM) -> i32 {
    let mut pid = 0;
    GetWindowThreadProcessId(w, &mut pid);
    if IsWindowVisible(w) != 0 {
        (*(data as *mut HashSet<u32>)).insert(pid);
    }
    1
}
fn visible_ids() -> Result<HashSet<u32>> {
    let mut ids = HashSet::new();
    if unsafe { EnumWindows(Some(visible), &mut ids as *mut _ as isize) } == 0 {
        return Err("Cannot verify player windows.".into());
    }
    Ok(ids)
}
#[tauri::command]
pub fn background_targets() -> Result<Vec<Target>> {
    let ids = scan()?.background;
    let visible = visible_ids()?;
    Ok(ids
        .into_iter()
        .filter(|p| !visible.contains(p))
        .filter_map(|pid| {
            Some(Target {
                pid,
                created: started(pid)?.to_string(),
            })
        })
        .collect())
}
fn matches(t: &Target, live: &[Target], visible: &HashSet<u32>) -> bool {
    !visible.contains(&t.pid) && live.contains(t)
}
fn end(t: &Target) -> Result<()> {
    unsafe {
        let h = OpenProcess(
            PROCESS_QUERY_LIMITED_INFORMATION | PROCESS_TERMINATE,
            0,
            t.pid,
        );
        if h.is_null() {
            return Err("Windows denied access or the process exited.".into());
        }
        // Holding the process handle through the final scan prevents PID reuse.
        let result = (|| {
            let live = background_targets()?;
            if !matches(t, &live, &visible_ids()?) {
                return Err("Player changed. Review Sessions.".into());
            }
            if TerminateProcess(h, 1) == 0 {
                return Err("Windows could not end the background player.".into());
            }
            Ok(())
        })();
        CloseHandle(h);
        result
    }
}
#[tauri::command]
pub async fn end_background(targets: Vec<Target>) -> Result<usize> {
    tauri::async_runtime::spawn_blocking(move || targets.iter().filter(|t| end(t).is_ok()).count())
        .await
        .map_err(|_| "Background cleanup interrupted.".into())
}
#[test]
fn skip_new_changed_and_visible_players() {
    let original = Target {
        pid: 42,
        created: "123".into(),
    };
    let live = vec![original.clone()];
    assert!(matches(&original, &live, &HashSet::new()));
    assert!(!matches(&original, &[], &HashSet::new()));
    assert!(!matches(&original, &live, &HashSet::from([42])));
    assert!(!matches(
        &Target {
            pid: 42,
            created: "124".into()
        },
        &live,
        &HashSet::new()
    ));
    assert!(!matches(
        &Target {
            pid: 43,
            created: "123".into()
        },
        &live,
        &HashSet::new()
    ));
}
