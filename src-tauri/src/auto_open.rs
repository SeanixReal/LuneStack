use std::{
    ptr::{null, null_mut},
    sync::{Arc, Mutex},
    time::{Duration, Instant},
};
use webview2_com::{
    take_pwstr, CoTaskMemPWSTR, LaunchingExternalUriSchemeEventHandler,
    Microsoft::Web::WebView2::Win32::ICoreWebView2_18,
};
use windows_core::{Interface, PWSTR};
use windows_sys::Win32::UI::{Shell::ShellExecuteW, WindowsAndMessaging::SW_SHOWNORMAL};

struct Request {
    id: u32,
    profile: String,
    page: String,
    until: Instant,
}

// The queue dispatches one profile at a time. A permission is for one
// handoff from its saved game page, never for all links from a browser.
#[derive(Default, Clone)]
pub struct Pending(Arc<Mutex<Option<Request>>>);

#[tauri::command]
pub fn end_auto_open(pending: tauri::State<Pending>, id: u32) {
    pending.clear(Some(id));
}

impl Pending {
    pub fn arm(&self, id: u32, profile: String, page: String) {
        if let Ok(mut pending) = self.0.lock() {
            *pending = Some(Request {
                id,
                profile,
                page,
                until: Instant::now() + Duration::from_secs(90),
            });
        }
    }

    pub fn clear(&self, id: Option<u32>) {
        if let Ok(mut pending) = self.0.lock() {
            if id.is_none() || pending.as_ref().map(|p| p.id) == id {
                *pending = None;
            }
        }
    }

    fn consume(&self, profile: &str, page: &str, origin: &str, uri: &str, now: Instant) -> bool {
        let Ok(mut pending) = self.0.lock() else {
            return false;
        };
        let Some(req) = pending.as_ref() else {
            return false;
        };
        if req.profile != profile
            || req.page != page
            || now >= req.until
            || !matches!(origin, "https://www.roblox.com" | "https://www.roblox.com/")
            || !player_link(page, uri)
        {
            return false;
        }
        *pending = None;
        true
    }

    pub fn install(&self, window: &tauri::WebviewWindow) {
        let profile = window.label().to_owned();
        let pending = self.clone();
        // Older runtimes retain WebView2's normal confirmation behavior.
        let _ = window.with_webview(move |view| unsafe {
            let Ok(core) = view
                .controller()
                .CoreWebView2()
                .and_then(|v| v.cast::<ICoreWebView2_18>())
            else {
                return;
            };
            let handler =
                LaunchingExternalUriSchemeEventHandler::create(Box::new(move |sender, args| {
                    let (Some(sender), Some(args)) = (sender, args) else {
                        return Ok(());
                    };
                    if !pending.0.lock().is_ok_and(|slot| {
                        slot.as_ref().is_some_and(|request| {
                            request.profile == profile && Instant::now() < request.until
                        })
                    }) {
                        return Ok(());
                    }
                    let mut cancelled = false.into();
                    args.Cancel(&mut cancelled)?;
                    if cancelled.as_bool() {
                        return Ok(());
                    }
                    let mut raw = PWSTR::null();
                    args.InitiatingOrigin(&mut raw)?;
                    let origin = take_pwstr(raw);
                    sender.Source(&mut raw)?;
                    let page = take_pwstr(raw);
                    args.Uri(&mut raw)?;
                    // The URI can contain a temporary ticket. Keep it in this
                    // callback only. Never log, persist or send it over IPC.
                    let uri = CoTaskMemPWSTR::from(raw);
                    if pending.consume(&profile, &page, &origin, &uri.to_string(), Instant::now()) {
                        args.SetCancel(true)?;
                        let result = ShellExecuteW(
                            null_mut(),
                            windows_sys::w!("open"),
                            raw.0,
                            null(),
                            null(),
                            SW_SHOWNORMAL,
                        );
                        if result as isize <= 32 {
                            args.SetCancel(false)?;
                        }
                    }
                    Ok(())
                }));
            let mut token = 0;
            let _ = core.add_LaunchingExternalUriScheme(&handler, &mut token);
        });
    }
}

fn player_link(page: &str, uri: &str) -> bool {
    let Some(place) = page.strip_prefix("https://www.roblox.com/games/start?placeId=") else {
        return false;
    };
    if place.is_empty()
        || !place.bytes().all(|b| b.is_ascii_digit())
        || !uri
            .bytes()
            .all(|b| b.is_ascii_graphic() && !matches!(b, b'"' | b'\\'))
    {
        return false;
    }
    uri.strip_prefix("roblox-player:1+launchmode:play+")
        .is_some_and(|payload| !payload.is_empty())
        || uri == format!("roblox://experiences/start?placeId={place}")
        || uri == format!("roblox://placeId={place}")
}

#[cfg(test)]
mod tests {
    use super::*;
    const PAGE: &str = "https://www.roblox.com/games/start?placeId=42";
    const ORIGIN: &str = "https://www.roblox.com";
    const LINK: &str = "roblox-player:1+launchmode:play+gameinfo:fixture";

    #[test]
    fn bound_to_one_request_and_origin() {
        let p = Pending::default();
        let now = Instant::now();
        assert!(!p.consume("a", PAGE, ORIGIN, LINK, now));
        p.arm(2, "a".into(), PAGE.into());
        p.clear(Some(1)); // late cleanup of the previous launch
        for origin in [
            "",
            "http://www.roblox.com",
            "https://www.roblox.com.evil.test",
            "https://www.roblox.com@evil.test",
        ] {
            assert!(!p.consume("a", PAGE, origin, LINK, now));
        }
        assert!(!p.consume("b", PAGE, ORIGIN, LINK, now));
        assert!(!p.consume("a", &format!("{PAGE}0"), ORIGIN, LINK, now));
        assert!(p.consume("a", PAGE, ORIGIN, LINK, now));
        assert!(!p.consume("a", PAGE, ORIGIN, LINK, now));
    }

    #[test]
    fn expired_or_canceled_launch_never_opens() {
        let p = Pending::default();
        p.arm(1, "a".into(), PAGE.into());
        assert!(!p.consume(
            "a",
            PAGE,
            ORIGIN,
            LINK,
            Instant::now() + Duration::from_secs(91)
        ));
        p.clear(Some(1));
        assert!(!p.consume("a", PAGE, ORIGIN, LINK, Instant::now()));
    }

    #[test]
    fn only_player_launches() {
        assert!(player_link(PAGE, "roblox://experiences/start?placeId=42"));
        for link in [
            "roblox://placeId=420",
            "roblox-player:1+launchmode:edit+test",
            "file://test",
            "roblox://settings",
            "roblox-player:1+launchmode:play+",
            &format!("{LINK}\""),
            &format!("{LINK} --flag"),
        ] {
            assert!(!player_link(PAGE, link));
        }
    }
}
