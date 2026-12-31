use crate::{
    desktop::scan,
    joins::{owner, started, History},
};
use std::{
    collections::HashMap,
    fs::{self, File},
    io::{Read, Seek, SeekFrom},
    os::windows::fs::MetadataExt,
    path::PathBuf,
    sync::Mutex,
};

#[derive(Default)]
struct Cursor {
    offset: u64,
    created: u64,
    history: History,
}
impl Cursor {
    fn update(&mut self, file: File, created: u64) -> Option<()> {
        let size = file.metadata().ok()?.len();
        if created != self.created || size < self.offset {
            *self = Self {
                created,
                ..Default::default()
            };
        }
        let mut f = file;
        f.seek(SeekFrom::Start(self.offset)).ok()?;
        // Bound each poll. Never report a stale result while catching up.
        let mut buf = vec![0u8; 256 * 1024];
        for _ in 0..64 {
            if self.offset == size {
                return Some(());
            }
            let count = (size - self.offset).min(buf.len() as u64) as usize;
            f.read_exact(&mut buf[..count]).ok()?;
            let end = buf[..count].iter().rposition(|b| *b == b'\n')? + 1;
            self.history.consume(&buf[..end])?;
            self.offset += end as u64;
            if self.offset < size {
                f.seek(SeekFrom::Start(self.offset)).ok()?;
            }
        }
        (self.offset == size).then_some(())
    }
}

#[derive(Default)]
pub struct Watch(Mutex<HashMap<PathBuf, Cursor>>);

#[derive(serde::Serialize)]
pub struct Alert {
    pid: u32,
    window: usize,
    reason: &'static str,
}

#[derive(Default)]
pub struct LogWatch(Watch);
#[derive(serde::Serialize)]
pub struct LogEvent {
    time: String,
    pid: u32,
    window: usize,
    kind: &'static str,
}
fn inspect(watch: &Watch) -> Option<Vec<Alert>> {
    poll(watch, None)
}
fn poll(watch: &Watch, mut events: Option<&mut Vec<LogEvent>>) -> Option<Vec<Alert>> {
    let players = scan().ok()?.players;
    let starts: HashMap<_, _> = players
        .iter()
        .filter_map(|p| Some((p.pid, started(p.pid)?)))
        .collect();
    let mut cache = watch.0.lock().ok()?;
    let mut alerts = Vec::new();
    let mut keep = std::collections::HashSet::new();
    let logs = PathBuf::from(std::env::var_os("LOCALAPPDATA")?)
        .join("Roblox")
        .join("logs");
    for entry in fs::read_dir(logs).ok()?.flatten() {
        let name = entry.file_name();
        let name = name.to_string_lossy();
        if !name.contains("_Player_") || name.contains("CrashHandler") || !name.ends_with(".log") {
            continue;
        }
        let Ok(meta) = entry.metadata() else { continue };
        let created = meta.creation_time();
        let fresh = |start: u64| created >= start && created - start <= 120 * 10_000_000;
        if !meta.is_file()
            || meta.file_attributes() & 0x400 != 0
            || !starts.values().any(|&s| fresh(s))
        {
            continue;
        }
        let path = entry.path();
        let Ok(file) = File::open(&path) else {
            continue;
        };
        keep.insert(path.clone());
        let cursor = cache.entry(path).or_default();
        if cursor.update(file, created).is_none() {
            continue;
        }
        if let Some(out) = events.as_deref_mut() {
            let Some(pid) = cursor.history.events.iter().rev().find_map(|(_, t, _)| {
                owner(*t).filter(|id| starts.get(id).is_some_and(|&s| fresh(s)))
            }) else {
                continue;
            };
            if let Some(p) = players.iter().find(|p| p.pid == pid) {
                out.extend(
                    cursor
                        .history
                        .events
                        .iter()
                        .map(|(time, _, kind)| LogEvent {
                            time: time.clone(),
                            pid,
                            window: p.window,
                            kind,
                        }),
                );
            }
            continue;
        }
        let Some((thread, reason)) = cursor.history.alert() else {
            continue;
        };
        let Some(pid) = owner(thread) else { continue };
        if !starts.get(&pid).is_some_and(|&s| fresh(s)) {
            continue;
        }
        if let Some(p) = players.iter().find(|p| p.pid == pid) {
            alerts.push(Alert {
                pid,
                window: p.window,
                reason,
            });
        }
    }
    cache.retain(|path, _| keep.contains(path));
    Some(alerts)
}

#[tauri::command]
pub async fn session_alerts(app: tauri::AppHandle, enabled: bool) -> Vec<Alert> {
    use tauri::Manager;
    let state = app.state::<std::sync::Arc<Watch>>().inner().clone();
    tauri::async_runtime::spawn_blocking(move || {
        if !enabled {
            if let Ok(mut cache) = state.0.lock() {
                cache.clear();
            }
            return Vec::new();
        }
        inspect(&state).unwrap_or_default()
    })
    .await
    .unwrap_or_default()
}

#[tauri::command]
pub async fn live_events(app: tauri::AppHandle, enabled: bool) -> crate::Result<Vec<LogEvent>> {
    use tauri::Manager;
    let state = app.state::<std::sync::Arc<LogWatch>>().inner().clone();
    tauri::async_runtime::spawn_blocking(move || {
        let mut events = Vec::new();
        if enabled {
            poll(&state.0, Some(&mut events)).ok_or("Roblox logs unavailable")?;
            events.sort_by(|a, b| b.time.cmp(&a.time));
            events.truncate(100);
        } else if let Ok(mut cache) = state.0 .0.lock() {
            cache.clear();
        }
        Ok(events)
    })
    .await
    .map_err(|_| "Log reader stopped")?
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    #[ignore = "read-only local player inspection"]
    fn live_alerts() {
        let state = Watch::default();
        for _ in 0..6 {
            inspect(&state).unwrap();
        }
        let mut events = Vec::new();
        poll(&state, Some(&mut events)).unwrap();
        println!("{} local events", events.len());
        for alert in inspect(&state).unwrap() {
            println!("PID {} {}", alert.pid, alert.reason)
        }
    }
}
