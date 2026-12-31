use crate::{wide, Result};
use serde::Serialize;
use std::{
    env,
    ffi::OsStr,
    fs,
    os::windows::ffi::OsStrExt,
    path::{Path, PathBuf},
    process::Command,
    ptr::null_mut,
    sync::Mutex,
};
use tauri::Manager;
use uuid::Uuid;
use windows_sys::Win32::{Foundation::*, Storage::FileSystem::*, System::Registry::*};
#[derive(Debug, Clone, Serialize)]
pub struct Account {
    id: String,
    label: String,
    group: String,
    favorite: bool,
    embedded: bool,
}
#[derive(Clone, Serialize)]
pub struct Game {
    id: String,
    name: String,
}
#[derive(Serialize)]
pub struct Library {
    accounts: Vec<Account>,
    games: Vec<Game>,
}
pub struct Store {
    root: PathBuf,
    gate: Mutex<()>,
}
fn io(e: std::io::Error) -> String {
    format!("Local storage error: {e}")
}
fn good(s: &str) -> bool {
    !s.trim().is_empty() && s.encode_utf16().count() <= 32 && !s.chars().any(char::is_control)
}
fn valid_id(s: &str) -> bool {
    s.len() == 32 && s.bytes().all(|b| b.is_ascii_hexdigit())
}
fn place(s: &str) -> bool {
    s.bytes().all(|b| b.is_ascii_digit()) && s.parse::<i64>().is_ok_and(|id| id > 0)
}
fn encoded(path: &OsStr) -> Vec<u16> {
    path.encode_wide().chain(Some(0)).collect()
}
fn write(path: &Path, data: &str) -> Result<()> {
    fs::create_dir_all(path.parent().unwrap()).map_err(io)?;
    let temp = path.with_extension(format!("{}.tmp", Uuid::new_v4()));
    fs::write(&temp, data).map_err(io)?;
    if unsafe {
        MoveFileExW(
            encoded(temp.as_os_str()).as_ptr(),
            encoded(path.as_os_str()).as_ptr(),
            MOVEFILE_REPLACE_EXISTING | MOVEFILE_WRITE_THROUGH,
        )
    } == 0
    {
        let err = io(std::io::Error::last_os_error());
        let _ = fs::remove_file(temp);
        return Err(err);
    }
    Ok(())
}
impl Store {
    pub fn new(root: PathBuf) -> Self {
        Self {
            root,
            gate: Mutex::new(()),
        }
    }
    fn label(&self, id: &str) -> PathBuf {
        self.root.join("Labels").join(format!("{id}.txt"))
    }
    fn games(&self) -> PathBuf {
        self.root.join("games.txt")
    }
    fn load(&self) -> Result<Library> {
        let mut accounts = vec![];
        let mut games = vec![];
        let dir = self.root.join("Labels");
        if dir.try_exists().map_err(io)? {
            for item in fs::read_dir(dir).map_err(io)? {
                let entry = item.map_err(io)?;
                let path = entry.path();
                let Some(id) = path.file_stem().and_then(OsStr::to_str) else {
                    continue;
                };
                if !valid_id(id)
                    || path.extension() != Some(OsStr::new("txt"))
                    || !entry.file_type().map_err(io)?.is_file()
                {
                    continue;
                }
                let data = fs::read_to_string(path.as_path()).map_err(io)?;
                let mut lines = data.trim_start_matches('\u{feff}').lines();
                let label = lines.next().unwrap_or_default().trim();
                let group = lines.next().unwrap_or_default().trim();
                if !good(label) || (!group.is_empty() && !good(group)) {
                    return Err("An existing label is invalid. No changes saved.".into());
                }
                accounts.push(Account {
                    id: id.into(),
                    label: label.into(),
                    group: group.into(),
                    favorite: lines.next() == Some("1"),
                    embedded: lines.next() == Some("webview"),
                });
            }
        }
        accounts.sort_by_key(|a| (!a.favorite, a.label.to_lowercase()));
        if self.games().try_exists().map_err(io)? {
            let data = fs::read_to_string(self.games()).map_err(io)?;
            for line in data
                .trim_start_matches('\u{feff}')
                .lines()
                .filter(|l| !l.is_empty())
            {
                let Some((id, name)) = line.split_once('\t') else {
                    return Err("Check the existing games.txt file.".into());
                };
                if !place(id) || !good(name) {
                    return Err("Invalid saved game. No changes saved.".into());
                }
                games.push(Game {
                    id: id.into(),
                    name: name.into(),
                });
            }
        }
        games.sort_by_key(|g| g.name.to_lowercase());
        Ok(Library { accounts, games })
    }
    fn save(
        &self,
        id: Option<String>,
        label: &str,
        group: &str,
        favorite: bool,
        embedded: bool,
    ) -> Result<Library> {
        let (label, group) = (label.trim(), group.trim());
        if !good(label) || (!group.is_empty() && !good(group)) {
            return Err("Labels and groups can have up to 32 characters.".into());
        }
        let list = self.load()?;
        if list
            .accounts
            .iter()
            .any(|a| a.label.to_lowercase() == label.to_lowercase() && Some(&a.id) != id.as_ref())
        {
            return Err("This label already exists.".into());
        }
        let id = match id {
            Some(v) if list.accounts.iter().any(|a| a.id == v) => v,
            Some(_) => return Err("Unknown account label.".into()),
            None => Uuid::new_v4().simple().to_string(),
        };
        write(
            &self.label(&id),
            &format!(
                "{label}\r\n{group}\r\n{}\r\n{}\r\n",
                favorite as u8,
                if embedded { "webview" } else { "edge" }
            ),
        )?;
        self.load()
    }
    fn game(&self, id: &str, name: Option<String>) -> Result<Library> {
        if !place(id) {
            return Err("Enter a positive Roblox place ID.".into());
        }
        let mut list = self.load()?.games;
        list.retain(|g| g.id != id);
        if let Some(name) = name {
            if !good(name.trim()) {
                return Err("Choose a game name up to 32 characters.".into());
            }
            list.push(Game {
                id: id.into(),
                name: name.trim().into(),
            });
        }
        let data = list
            .iter()
            .map(|g| format!("{}\t{}\r\n", g.id, g.name))
            .collect::<String>();
        write(&self.games(), &data)?;
        self.load()
    }
    fn launch_args(
        &self,
        id: &str,
        game: Option<String>,
        play: bool,
        entry: Option<&str>,
    ) -> Result<(PathBuf, String, Option<String>)> {
        let lib = self.load()?;
        let account = lib
            .accounts
            .iter()
            .find(|a| a.id == id)
            .ok_or("Account label no longer exists.")?;
        let url = match entry {
            Some("login") if !play && game.is_none() => "https://www.roblox.com/login".to_string(),
            Some("signup") if !play && game.is_none() => "https://www.roblox.com/".to_string(),
            Some(_) => return Err("Invalid account action.".into()),
            None => match game {
                None if !play => "https://www.roblox.com/home".to_string(),
                // /games/start can reuse the desktop app's current account.
                // Let the signed-in game page issue its own Play request instead.
                Some(g) if lib.games.iter().any(|x| x.id == g) => {
                    format!("https://www.roblox.com/games/{g}")
                }
                _ => return Err("Choose a saved destination.".into()),
            },
        };
        let profile = account.embedded.then(|| account.label.clone());
        Ok((
            self.root
                .join(if account.embedded { "Profiles" } else { "Edge" })
                .join(id),
            url,
            profile,
        ))
    }
}
#[tauri::command]
pub fn library(store: tauri::State<Store>) -> Result<Library> {
    store.load()
}
#[tauri::command]
pub fn save_account(
    store: tauri::State<Store>,
    id: Option<String>,
    label: String,
    group: String,
    favorite: bool,
    embedded: bool,
) -> Result<Library> {
    let _guard = store.gate.lock().map_err(|_| "Storage unavailable")?;
    store.save(id, &label, &group, favorite, embedded)
}
#[tauri::command]
pub fn forget(store: tauri::State<Store>, id: String) -> Result<Library> {
    let _guard = store.gate.lock().map_err(|_| "Storage unavailable")?;
    if !valid_id(&id) {
        return Err("Invalid label ID.".into());
    }
    fs::remove_file(store.label(&id)).map_err(io)?;
    store.load()
}
#[tauri::command]
pub fn save_game(store: tauri::State<Store>, id: String, name: Option<String>) -> Result<Library> {
    let _guard = store.gate.lock().map_err(|_| "Storage unavailable")?;
    store.game(&id, name)
}
// WebView2 can override per-window data directories before profile creation.
// Check for the policy key without reading policy values or browser data.
fn ensure_profile_storage(overridden: bool, query: impl Fn(HKEY) -> u32) -> Result<()> {
    if overridden
        || [HKEY_LOCAL_MACHINE, HKEY_CURRENT_USER]
            .into_iter()
            .any(|key| !matches!(query(key), ERROR_FILE_NOT_FOUND | ERROR_PATH_NOT_FOUND))
    {
        return Err(
            "Cannot verify separate WebView2 folders. Check the UserDataFolder policy or use Edge."
                .into(),
        );
    }
    Ok(())
}
fn check_webview_storage() -> Result<()> {
    let path = wide(r"SOFTWARE\Policies\Microsoft\Edge\WebView2\UserDataFolder");
    ensure_profile_storage(env::var_os("WEBVIEW2_USER_DATA_FOLDER").is_some(), |key| {
        let mut opened = null_mut();
        let status = unsafe { RegOpenKeyExW(key, path.as_ptr(), 0, KEY_QUERY_VALUE, &mut opened) };
        if status == ERROR_SUCCESS {
            unsafe {
                RegCloseKey(opened);
            }
        }
        status
    })
}
fn check_policy() -> Result<()> {
    for key in [HKEY_LOCAL_MACHINE, HKEY_CURRENT_USER] {
        let status = unsafe {
            RegGetValueW(
                key,
                wide(r"SOFTWARE\Policies\Microsoft\Edge").as_ptr(),
                wide("UserDataDir").as_ptr(),
                RRF_RT_ANY,
                null_mut(),
                null_mut(),
                null_mut(),
            )
        };
        if status != ERROR_FILE_NOT_FOUND && status != ERROR_PATH_NOT_FOUND {
            return Err(
                "Cannot verify separate Edge storage. Check the Edge UserDataDir policy.".into(),
            );
        }
    }
    Ok(())
}
pub fn allowed_navigation(url: &tauri::Url) -> bool {
    (url.scheme() == "https"
        && matches!(url.host_str(), Some("www.roblox.com" | "roblox.com"))
        && url.port().is_none()
        && url.username().is_empty()
        && url.password().is_none())
        || url.scheme() == "roblox-player"
}

#[tauri::command]
pub async fn open_account(
    app: tauri::AppHandle,
    store: tauri::State<'_, Store>,
    entry: Option<String>,
    id: String,
    game: Option<String>,
    play: Option<bool>,
    auto_open_id: Option<u32>,
    background: Option<bool>,
) -> Result<()> {
    let (folder, url, profile) =
        store.launch_args(&id, game, play.unwrap_or(false), entry.as_deref())?;
    let pending = app.state::<crate::auto_open::Pending>();
    pending.clear(None);
    if let Some(name) = profile {
        check_webview_storage()?;
        let url = tauri::Url::parse(&url).map_err(|_| "Invalid Roblox URL.")?;
        let label = format!("profile-{id}");
        let title = format!("{name} · www.roblox.com");
        let mut quiet = None;
        let window = if let Some(window) = app.get_webview_window(&label) {
            window
                .set_title(&title)
                .map_err(|_| "Cannot update profile.")?;
            let _ = window.unminimize();
            let _ = window.show();
            let _ = window.set_focus();
            window
        } else {
            fs::create_dir_all(&folder).map_err(io)?;
            // Register the WebView2 handler before the first game page can launch.
            let blank = tauri::Url::parse("about:blank").unwrap();
            let launches = pending.inner().clone();
            let behind = background == Some(true) && play == Some(true) && auto_open_id.is_some();
            let window =
                tauri::WebviewWindowBuilder::new(&app, &label, tauri::WebviewUrl::External(blank))
                    .on_page_load(move |window, event| {
                        if matches!(event.event(), tauri::webview::PageLoadEvent::Finished) {
                            launches.loaded(window.label(), event.url().as_str());
                        }
                    })
                    .visible(!behind)
                    .focused(!behind)
                    .title(title)
                    .inner_size(1020., 740.)
                    .data_directory(folder)
                    .disable_drag_drop_handler()
                    .devtools(false)
                    .on_new_window(|_, _| tauri::webview::NewWindowResponse::Deny)
                    .build()
                    .map_err(|_| "Cannot open the built-in window. Try Edge in Edit account.")?;
            pending.install(&window);
            if behind {
                use windows_sys::Win32::UI::WindowsAndMessaging::*;
                if let Ok(h) = window.hwnd() {
                    if unsafe {
                        SetWindowPos(
                            h.0,
                            HWND_BOTTOM,
                            0,
                            0,
                            0,
                            0,
                            SWP_SHOWWINDOW | SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE,
                        )
                    } != 0
                    {
                        quiet = Some(h.0 as usize);
                    }
                }
                if quiet.is_none() {
                    let _ = window.show();
                }
            }
            window
        };
        if let (Some(true), Some(request)) = (play, auto_open_id) {
            pending.arm(request, label, url.to_string());
            if let Some(hwnd) = quiet {
                pending.background(request, hwnd)
            }
        }
        window.navigate(url).map_err(|_| {
            pending.clear(auto_open_id);
            "Cannot open Roblox."
        })?;
        return Ok(());
    }
    check_policy()?;
    let exe = ["ProgramFiles(x86)", "ProgramFiles"]
        .iter()
        .filter_map(env::var_os)
        .map(|p| PathBuf::from(p).join(r"Microsoft\Edge\Application\msedge.exe"))
        .find(|p| p.is_file())
        .ok_or("Microsoft Edge was not found in Program Files.")?;
    let mut arg = std::ffi::OsString::from("--user-data-dir=");
    arg.push(folder);
    Command::new(exe)
        .arg(arg)
        .args([
            "--no-first-run",
            "--no-default-browser-check",
            "--new-window",
            &url,
        ])
        .spawn()
        .map_err(|_| "Unable to launch Microsoft Edge.")?;
    Ok(())
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn profile_overrides_fail_closed() {
        assert!(ensure_profile_storage(false, |_| ERROR_FILE_NOT_FOUND).is_ok());
        assert!(ensure_profile_storage(true, |_| ERROR_PATH_NOT_FOUND).is_err());
        assert!(ensure_profile_storage(false, |_| ERROR_ACCESS_DENIED).is_err());
        for target in [HKEY_LOCAL_MACHINE, HKEY_CURRENT_USER] {
            assert!(ensure_profile_storage(false, |key| if key == target {
                ERROR_SUCCESS
            } else {
                ERROR_FILE_NOT_FOUND
            })
            .is_err());
        }
    }
    #[test]
    fn profile_navigation() {
        assert!(allowed_navigation(
            &tauri::Url::parse("https://www.roblox.com/login").unwrap()
        ));
        for bad in [
            "roblox://experiences/start?placeId=42",
            "roblox://placeId=42",
            "http://www.roblox.com",
            "https://roblox.com.example.org",
            "https://bob@roblox.com",
            "https://www.roblox.com:8080",
            "http://tauri.localhost",
            "file:///C:/",
        ] {
            assert!(!allowed_navigation(&tauri::Url::parse(bad).unwrap()));
        }
    }
    #[test]
    fn old_library() {
        let root = env::temp_dir().join(Uuid::new_v4().to_string());
        let store = Store::new(root.clone());
        let id = "1234567890abcdef1234567890abcdef";
        write(&store.label(id), "Main\r\nTeam A\r\n1\r\n").unwrap();
        write(&store.games(), "\u{feff}92345678901234567\tExample\r\n").unwrap();
        let list = store.load().unwrap();
        assert!(list.accounts[0].favorite);
        assert_eq!(list.accounts[0].group, "Team A");
        let (dir, url, profile) = store
            .launch_args(id, Some(list.games[0].id.clone()), false, None)
            .unwrap();
        assert_eq!(url, "https://www.roblox.com/games/92345678901234567");
        assert!(profile.is_none());
        assert_eq!(dir, root.join("Edge").join(id));
        store
            .save(Some(id.into()), "New", "Group", false, false)
            .unwrap();
        assert_eq!(store.launch_args(id, None, false, None).unwrap().0, dir);
        assert_eq!(
            store
                .launch_args(id, Some("92345678901234567".into()), true, None)
                .unwrap()
                .1,
            "https://www.roblox.com/games/92345678901234567"
        );
        assert!(store.launch_args(id, None, true, None).is_err());
        assert!(store.save(None, "NEW", "", false, false).is_err());
        assert!(store.launch_args("../", None, false, None).is_err());
        assert!(store.game("123 --flag", Some("oops".into())).is_err());
        assert!(store
            .launch_args(id, Some("25".into()), true, None)
            .is_err());
        store.game("92345678901234567", None).unwrap();
        assert!(store.load().unwrap().games.is_empty());
        assert!(!dir.exists());
        store
            .save(Some(id.into()), "New", "Group", false, true)
            .unwrap();
        let (folder, login, name) = store.launch_args(id, None, false, Some("login")).unwrap();
        assert_eq!(folder, root.join("Profiles").join(id));
        assert_eq!(name.as_deref(), Some("New"));
        assert_eq!(login, "https://www.roblox.com/login");
        assert_eq!(
            store
                .launch_args(id, None, false, Some("signup"))
                .unwrap()
                .1,
            "https://www.roblox.com/"
        );
        assert!(store
            .launch_args(id, None, false, Some("https://example.org"))
            .is_err());
        fs::remove_file(store.label(id)).unwrap();
        fs::remove_file(store.games()).unwrap();
        fs::remove_dir(root.join("Labels")).unwrap();
        fs::remove_dir(root).unwrap();
    }
}
