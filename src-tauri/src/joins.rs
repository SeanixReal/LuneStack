use crate::desktop::scan;
use std::{
    collections::HashMap,
    fs::{self, File},
    io::{Read, Seek, SeekFrom},
    os::windows::fs::MetadataExt,
    path::Path,
};
use windows_sys::Win32::{Foundation::*, System::Threading::*};

#[derive(Clone, Copy, Debug, PartialEq)]
struct Join {
    thread: u32,
    place: u64,
    user: u64,
}

fn parse(bytes: &[u8]) -> Option<Join> {
    let mut history = History::default();
    history.consume(bytes)?;
    history.pending.filter(|_| history.ready)
}
#[derive(Default)]
pub(crate) struct History {
    pending: Option<Join>,
    ready: bool,
    first: Option<u64>,
    last: Option<Join>,
    challenge: bool,
    disconnected: bool,
    network_loss: bool,
    in_game: bool,
    pub(crate) events: std::collections::VecDeque<(String, u32, &'static str)>,
}
impl History {
    fn record(&mut self, header: &str, thread: u32, kind: &'static str) {
        let Some(t) = header.split_once(',').map(|v| v.0) else {
            return;
        };
        let mask = b"0000-00-00T00:00:00.000Z";
        if t.len() != mask.len()
            || !t.bytes().zip(mask).all(|(a, &b)| {
                if b == b'0' {
                    a.is_ascii_digit()
                } else {
                    a == b
                }
            })
        {
            return;
        }
        if self.events.len() >= 100 {
            self.events.pop_front();
        }
        self.events.push_back((t.to_owned(), thread, kind));
    }
    pub(crate) fn observed(&self) -> Option<(u32, u64, u64, bool, bool)> {
        let last = self.last?;
        Some((
            last.thread,
            last.user,
            last.place,
            self.network_loss && self.alert().is_some_and(|a| a.1 == "disconnected"),
            self.ready && self.alert().is_none(),
        ))
    }
    pub(crate) fn alert(&self) -> Option<(u32, &'static str)> {
        let last = self.last?;
        if self.first? != last.user {
            Some((last.thread, "changed"))
        } else if self.challenge {
            Some((last.thread, "verification"))
        } else if self.disconnected {
            Some((last.thread, "disconnected"))
        } else {
            None
        }
    }
    pub(crate) fn consume(&mut self, bytes: &[u8]) -> Option<()> {
        let mut pending = self.pending;
        let mut ready = self.ready;
        for raw in bytes.split_inclusive(|&b| b == b'\n') {
            if !raw.ends_with(b"\n") {
                return None;
            }
            let Ok(line) = std::str::from_utf8(raw) else {
                continue;
            };
            let Some((header, msg)) = line.split_once(" [FLog::").or_else(|| {
                line.split_once(" [DFLog::").filter(|(_, msg)| {
                    msg.contains("403") && msg.to_ascii_lowercase().contains("challenge")
                })
            }) else {
                continue;
            };
            let mut fields = header.split(',');
            if !fields.next()?.ends_with('Z') {
                continue;
            }
            let thread = fields.nth(1)?;
            if let Some(report) = msg.strip_prefix("GameJoinLoadTime] Report game_join_loadtime: ")
            {
                let number = |key: &str| {
                    report
                        .split(',')
                        .find_map(|v| v.trim().strip_prefix(key))?
                        .trim()
                        .parse::<u64>()
                        .ok()
                        .filter(|v| *v != 0)
                };
                self.in_game = false;
                self.network_loss = false;
                pending = Some(Join {
                    thread: u32::from_str_radix(thread, 16).ok()?,
                    place: number("placeid:")?,
                    user: number("userid:")?,
                });
                ready = false;
            } else if msg.starts_with("Network] Join snapshot timer: ") {
                ready = pending.is_some()
                    && msg
                        .split_once(": ")?
                        .1
                        .trim()
                        .parse::<f64>()
                        .is_ok_and(|n| n.is_finite() && n >= 0.);
                if let Some(join) = pending.filter(|_| ready) {
                    let kind = if self.first.is_some_and(|id| id != join.user) {
                        "changed"
                    } else if self.first.is_some() {
                        "rejoined"
                    } else {
                        "joined"
                    };
                    self.record(header, join.thread, kind);
                    self.first.get_or_insert(join.user);
                    self.last = Some(join);
                    self.challenge = false;
                    self.in_game = true;
                    self.disconnected = false;
                    self.network_loss = false;
                }
            } else if msg.starts_with("Network] Client has been disconnected with reason:")
                || msg.starts_with("Network] Lost connection with reason :")
            {
                if !self.disconnected {
                    if let Some(j) = self.last {
                        self.record(header, j.thread, "disconnected");
                    }
                }
                let loss = msg
                    .trim_end()
                    .ends_with("reason: Lost connection to the game server, please reconnect")
                    || msg
                        .trim_end()
                        .ends_with("reason : Lost connection to the game server, please reconnect");
                self.network_loss = loss
                    && (if self.disconnected {
                        self.network_loss
                    } else {
                        self.in_game
                    });
                self.disconnected = true;
                pending = None;
                ready = false;
            } else if msg.starts_with("SingleSurfaceApp] returnToLuaApp")
                || msg.starts_with("SingleSurfaceApp] leaveUGCGame")
                || msg.starts_with("SingleSurfaceApp] launchUGCGame")
                || msg.starts_with("Output] ! Joining game ")
                || msg.to_ascii_lowercase().contains("disconnect")
                || msg.to_ascii_lowercase().contains("challenge")
                    && (msg.contains("403") || msg.contains("required"))
            {
                if msg.starts_with("SingleSurfaceApp]")
                    || msg.starts_with("Output] ! Joining game ")
                    || msg.to_ascii_lowercase().contains("challenge")
                {
                    self.in_game = false;
                    self.network_loss = false;
                }
                if msg.to_ascii_lowercase().contains("challenge")
                    && (msg.contains("403") || msg.contains("required"))
                {
                    if !self.challenge {
                        if let Some(t) = self
                            .last
                            .map(|j| j.thread)
                            .or_else(|| u32::from_str_radix(thread, 16).ok())
                        {
                            self.record(header, t, "verification");
                        }
                    }
                    self.challenge = true;
                }
                pending = None;
                ready = false;
            }
        }
        self.pending = pending;
        self.ready = ready;
        Some(())
    }
}

pub(crate) fn started(pid: u32) -> Option<u64> {
    unsafe {
        let h = OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, 0, pid);
        if h.is_null() {
            return None;
        }
        let [mut start, mut end, mut kernel, mut user] = std::mem::zeroed::<[FILETIME; 4]>();
        let ok = GetProcessTimes(h, &mut start, &mut end, &mut kernel, &mut user);
        CloseHandle(h);
        (ok != 0).then_some((start.dwHighDateTime as u64) << 32 | start.dwLowDateTime as u64)
    }
}
pub(crate) fn owner(thread: u32) -> Option<u32> {
    unsafe {
        let h = OpenThread(THREAD_QUERY_LIMITED_INFORMATION, 0, thread);
        if h.is_null() {
            return None;
        }
        let pid = GetProcessIdOfThread(h);
        CloseHandle(h);
        (pid != 0).then_some(pid)
    }
}

fn read_join(path: &Path, limit: u64) -> Option<Join> {
    let mut f = File::open(path).ok()?;
    let offset = f.metadata().ok()?.len().saturating_sub(limit);
    f.seek(SeekFrom::Start(offset)).ok()?;
    let mut buf = Vec::new();
    f.take(limit + 1).read_to_end(&mut buf).ok()?;
    if buf.len() as u64 > limit {
        return None;
    }
    parse(&buf)
}

fn check(pid: u32, window: usize, place: u64) -> Option<&'static str> {
    let players = scan().ok()?.players;
    if !players.iter().any(|p| p.pid == pid && p.window == window) {
        return None;
    }
    let matches = matches_for(&players, 1024 * 1024)?;
    classify(&matches, players.len(), pid, place)
}
fn matches_for(players: &[crate::desktop::Player], limit: u64) -> Option<HashMap<u32, Join>> {
    let starts = players
        .iter()
        .map(|p| Some((p.pid, started(p.pid)?)))
        .collect::<Option<HashMap<_, _>>>()?;
    let root = std::path::PathBuf::from(std::env::var_os("LOCALAPPDATA")?)
        .join("Roblox")
        .join("logs");
    let mut matches = HashMap::new();
    for entry in fs::read_dir(root).ok()? {
        let entry = entry.ok()?;
        let name = entry.file_name();
        let name = name.to_string_lossy();
        if !name.contains("_Player_") || name.contains("CrashHandler") || !name.ends_with(".log") {
            continue;
        }
        let meta = entry.metadata().ok()?;
        if !meta.is_file() || meta.file_attributes() & 0x400 != 0 {
            continue;
        }
        let created = meta.creation_time();
        // Only consider logs created during a live player's startup.
        let fresh = |start: u64| created >= start && created - start <= 120 * 10_000_000;
        if !starts.values().any(|&start| fresh(start)) {
            continue;
        }
        let Some(join) = read_join(&entry.path(), limit) else {
            continue;
        };
        let Some(id) = owner(join.thread) else {
            continue;
        };
        if starts.get(&id).is_some_and(|&start| fresh(start)) && matches.insert(id, join).is_some()
        {
            return None;
        }
    }
    Some(matches)
}

fn classify(
    matches: &HashMap<u32, Join>,
    count: usize,
    pid: u32,
    place: u64,
) -> Option<&'static str> {
    let current = matches.get(&pid)?;
    if current.place != place {
        return Some("wrong");
    }
    if matches
        .iter()
        .any(|(&id, j)| id != pid && j.user == current.user)
    {
        return Some("duplicate");
    }
    if matches.len() != count {
        return None;
    }
    Some("joined")
}

#[tauri::command]
pub async fn join_status(pid: u32, window: usize, game: String) -> &'static str {
    tauri::async_runtime::spawn_blocking(move || check(pid, window, game.parse().ok()?))
        .await
        .ok()
        .flatten()
        .unwrap_or("waiting")
}

// Only return window references to the local dashboard. No log text or account IDs.
#[tauri::command]
pub async fn playing_windows() -> Vec<crate::desktop::Player> {
    tauri::async_runtime::spawn_blocking(|| {
        let players = scan().ok()?.players;
        let matches = matches_for(&players, 16 * 1024 * 1024)?;
        Some(
            players
                .into_iter()
                .filter(|p| matches.contains_key(&p.pid))
                .collect::<Vec<_>>(),
        )
    })
    .await
    .ok()
    .flatten()
    .unwrap_or_default()
}
#[cfg(test)]
mod tests {
    use super::*;
    const JOIN:&str="2026-01-01T00:00:00Z,0.2,1abc,6 [FLog::GameJoinLoadTime] Report game_join_loadtime: placeid:123, join_time:1, userid:456, \n";
    const READY: &str = "2026-01-01T00:00:01Z,1.2,ba,6 [FLog::Network] Join snapshot timer: 1.5\n";
    #[test]
    #[ignore = "read-only check against local Roblox players"]
    fn inspect_background_candidates() {
        let candidates = tauri::async_runtime::block_on(playing_windows());
        for player in candidates {
            println!("Joined player PID {}", player.pid);
        }
    }
    #[test]
    fn only_confirmed_network_loss_is_retryable() {
        let connect = format!("{JOIN}{READY}");
        let loss="2026-01-01T00:00:04Z,4,1,6 [FLog::Network] Disconnect from server\n2026-01-01T00:00:04Z,4,1,6 [FLog::Network] Lost connection with reason : Lost connection to the game server, please reconnect\n";
        for (after, expected) in [
            ("", true),
            (loss, true),
            (
                "2026-01-01T00:00:05Z,4,1,6 [FLog::SingleSurfaceApp] leaveUGCGame\n",
                false,
            ),
            (
                "2026-01-01T00:00:05Z,4,1,6 [FLog::Network] challenge required\n",
                false,
            ),
            (&connect[..], false),
        ] {
            let mut h = History::default();
            h.consume(format!("{connect}{loss}{after}").as_bytes())
                .unwrap();
            assert_eq!(h.observed().unwrap().3, expected);
        }
        let mut h = History::default();
        h.consume(
            format!(
                "{connect}{}",
                loss.replace(
                    "Lost connection to the game server, please reconnect",
                    "Same account launched"
                )
            )
            .as_bytes(),
        )
        .unwrap();
        assert!(!h.observed().unwrap().3);
    }
    #[test]
    fn disconnect_alert_clears_on_successful_rejoin() {
        let mut h = History::default();
        let connect = format!("{JOIN}{READY}");
        h.consume(connect.as_bytes()).unwrap();
        h.consume(b"2026-01-01T00:00:03Z,3,1,6 [DFLog::SignalRCoreError] disconnected\n")
            .unwrap();
        assert_eq!(h.alert(), None);
        h.consume(b"2026-01-01T00:00:04Z,4,1,6 [FLog::Network] Client has been disconnected with reason: Lost connection\n").unwrap();
        assert_eq!(h.alert(), Some((0x1abc, "disconnected")));
        assert!(!h.ready);
        h.consume(connect.as_bytes()).unwrap();
        assert_eq!(h.alert(), None);
    }
    #[test]
    fn log_events_keep_only_valid_timestamps_and_fixed_kinds() {
        let mut h = History::default();
        let game = format!("{JOIN}{READY}")
            .replace("00Z", "00.000Z")
            .replace("01Z", "01.000Z");
        h.consume(game.as_bytes()).unwrap();
        assert_eq!(
            h.events[0],
            ("2026-01-01T00:00:01.000Z".to_owned(), 0x1abc, "joined")
        );
        h.consume(game.replace("456", "789").as_bytes()).unwrap();
        assert_eq!(h.events[1].2, "changed");
        h.record("privateZ,1,1", 1, "verification");
        assert_eq!(h.events.len(), 2);
        for _ in 0..105 {
            h.consume(game.as_bytes()).unwrap();
        }
        assert_eq!(h.events.len(), 100);
        assert_eq!(h.events.back().unwrap().2, "rejoined");
    }
    #[test]
    fn account_switch_requires_a_completed_second_join() {
        let mut h = History::default();
        h.consume(format!("{JOIN}{READY}").as_bytes()).unwrap();
        assert_eq!(h.alert(), None);
        h.consume(b"2026-01-01T00:00:03Z,3,1,6 [DFLog::Http] 403 challenge required\n")
            .unwrap();
        assert_eq!(h.alert(), Some((0x1abc, "verification")));
        h.consume(JOIN.replace("456", "555").as_bytes()).unwrap();
        assert_eq!(h.alert(), Some((0x1abc, "verification")));
        h.consume(READY.as_bytes()).unwrap();
        assert_eq!(h.alert(), Some((0x1abc, "changed")));
        h.consume(format!("{JOIN}{READY}").as_bytes()).unwrap();
        assert_eq!(h.alert(), None);
    }
    #[test]
    fn require_distinct_players_and_the_requested_place() {
        let first = Join {
            thread: 10,
            place: 22,
            user: 44,
        };
        let mut joins = HashMap::from([(1, first)]);
        assert_eq!(classify(&joins, 2, 1, 22), None);
        assert_eq!(classify(&joins, 1, 1, 33), Some("wrong"));
        joins.insert(
            2,
            Join {
                thread: 11,
                ..first
            },
        );
        assert_eq!(classify(&joins, 2, 2, 22), Some("duplicate"));
        joins.get_mut(&2).unwrap().user = 55;
        assert_eq!(classify(&joins, 2, 2, 22), Some("joined"));
    }
    #[test]
    fn requires_ordered_join_and_snapshot() {
        assert_eq!(parse(JOIN.as_bytes()), None);
        assert_eq!(parse(format!("{READY}{JOIN}").as_bytes()), None);
        assert_eq!(
            parse(format!("{JOIN}{READY}").as_bytes()),
            Some(Join {
                thread: 0x1abc,
                place: 123,
                user: 456
            })
        );
        assert_eq!(parse(format!("{JOIN}{READY}{JOIN}").as_bytes()), None);
        assert_eq!(
            parse(
                format!("{JOIN}{READY}")
                    .replace("userid:456", "userid:0")
                    .as_bytes()
            ),
            None
        );
    }
    #[test]
    fn stale_join_is_invalid_after_exit() {
        for msg in [
            "Network] Disconnect reason: 276",
            "Http] 403 challenge required",
            "SingleSurfaceApp] returnToLuaApp",
            "SingleSurfaceApp] launchUGCGame",
        ] {
            assert_eq!(
                parse(format!("{JOIN}{READY}2026-01-01T00:00:02Z,2,1,6 [FLog::{msg}\n").as_bytes()),
                None
            );
        }
    }
    #[test]
    #[ignore = "requires live players and LUNESTACK_TEST_PLACE"]
    fn live_players() {
        let place = std::env::var("LUNESTACK_TEST_PLACE")
            .unwrap()
            .parse()
            .unwrap();
        let players = scan().unwrap().players;
        assert!(!players.is_empty());
        for p in players {
            assert_eq!(check(p.pid, p.window, place), Some("joined"))
        }
    }
}
