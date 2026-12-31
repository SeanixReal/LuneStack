#![cfg_attr(not(test), windows_subsystem = "windows")]
mod auto_open;
mod desktop;
mod joins;
mod library;
mod monitor;
use desktop::{control, set_mode, snapshot, tile, Mode};
use library::{forget, library, open_account, save_account, save_game, Store};
use tauri::{Emitter, Manager};
type Result<T> = std::result::Result<T, String>;
fn wide(text: &str) -> Vec<u16> {
    text.encode_utf16().chain(Some(0)).collect()
}

fn main() {
    let root = std::path::PathBuf::from(
        std::env::var_os("LOCALAPPDATA").expect("Local application directory missing"),
    )
    .join("OfflineMulti");
    fn handlers() -> impl Fn(tauri::ipc::Invoke<tauri::Wry>) -> bool + Send + Sync + 'static {
        tauri::generate_handler![
            snapshot,
            joins::join_status,
            monitor::session_alerts,
            joins::playing_windows,
            set_mode,
            tile,
            control,
            library,
            save_account,
            save_game,
            forget,
            auto_open::end_auto_open,
            auto_open::try_profile_play,
            open_account
        ]
    }
    let dashboard = handlers();
    tauri::Builder::default()
        .plugin(
            tauri::plugin::Builder::<tauri::Wry>::new("local-pages")
                .on_navigation(|view, url| {
                    if view.label() != "main" {
                        return view.label().starts_with("profile-")
                            && library::allowed_navigation(url);
                    }
                    url.scheme() == "http"
                        && url.host_str() == Some("tauri.localhost")
                        && url.port().is_none()
                })
                .build(),
        )
        .manage(Mode::default())
        .manage(std::sync::Arc::new(monitor::Watch::default()))
        .manage(auto_open::Pending::default())
        .manage(Store::new(root))
        .invoke_handler(move |invoke| {
            if invoke.message.webview().label() != "main" {
                invoke
                    .resolver
                    .reject("Only the local dashboard may invoke commands.");
                return true;
            }
            dashboard(invoke)
        })
        .on_window_event(|window, event| {
            if window.label() != "main" {
                return;
            }
            match event {
                tauri::WindowEvent::CloseRequested { api, .. }
                    if window.state::<Mode>().active() =>
                {
                    api.prevent_close();
                    let _ = window.emit("confirm-exit", ());
                }
                tauri::WindowEvent::Destroyed => {
                    window.state::<Mode>().stop();
                    window.app_handle().exit(0);
                }
                _ => {}
            }
        })
        .run(tauri::generate_context!())
        .expect("LuneStack failed to start");
}
