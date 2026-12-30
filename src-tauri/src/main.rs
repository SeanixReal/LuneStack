#![cfg_attr(not(test), windows_subsystem = "windows")]
mod desktop;
mod library;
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
    tauri::Builder::default()
        .plugin(
            tauri::plugin::Builder::<tauri::Wry>::new("local-pages")
                .on_navigation(|_, url| {
                    url.scheme() == "http"
                        && url.host_str() == Some("tauri.localhost")
                        && url.port().is_none()
                })
                .build(),
        )
        .manage(Mode::default())
        .manage(Store::new(root))
        .invoke_handler(tauri::generate_handler![
            snapshot,
            set_mode,
            tile,
            control,
            library,
            save_account,
            save_game,
            forget,
            open_account
        ])
        .on_window_event(|window, event| match event {
            tauri::WindowEvent::CloseRequested { api, .. } if window.state::<Mode>().active() => {
                api.prevent_close();
                let _ = window.emit("confirm-exit", ());
            }
            tauri::WindowEvent::Destroyed => window.state::<Mode>().stop(),
            _ => {}
        })
        .run(tauri::generate_context!())
        .expect("Offline Multi failed to start");
}
