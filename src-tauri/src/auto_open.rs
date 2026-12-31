use std::{
    ptr::{null, null_mut},
    sync::{Arc, Mutex},
    time::{Duration, Instant},
};
use tauri::Manager;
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
    ready: bool,
    sent: bool,
}

// The queue dispatches one profile at a time. A permission is for one
// handoff from its saved game page, never for all links from a browser.
#[derive(Default, Clone)]
pub struct Pending(Arc<Mutex<Option<Request>>>);

#[tauri::command]
pub fn end_auto_open(pending: tauri::State<Pending>, id: u32) {
    pending.clear(Some(id));
}

// Called from the dashboard's existing unpaused player poll. No credentials,
// page HTML or launch URLs cross the IPC boundary.
#[tauri::command]
pub async fn try_profile_play(
    app: tauri::AppHandle,
    pending: tauri::State<'_, Pending>,
    id: u32,
) -> crate::Result<()> {
    let Some((profile, place)) = pending.begin_click(id) else {
        return Ok(());
    };
    let Some(window) = app.get_webview_window(&profile) else {
        return Err("Profile closed. Check Sessions before retrying.".into());
    };
    let state = pending.inner().clone();
    let clicked = tauri::async_runtime::spawn_blocking(move || {
        let expected = format!("https://www.roblox.com/games/{place}");
        let Ok(hwnd) = window.hwnd() else {
            return false;
        };
        invoke_play(hwnd, || {
            window
                .url()
                .is_ok_and(|url| game_page(&expected, url.as_str()))
                && state.0.lock().is_ok_and(|p| {
                    p.as_ref()
                        .is_some_and(|r| r.id == id && r.ready && Instant::now() < r.until)
                })
        })
        .unwrap_or(false)
    })
    .await
    .map_err(|_| "Could not check Play.")?;
    if !clicked {
        pending.retry(id);
    }
    Ok(())
}

// Invoke only the website's single, visible Play control. Never send
// coordinates, input or scripts into Roblox Player or the browser.
fn invoke_play(
    hwnd: windows::Win32::Foundation::HWND,
    authorized: impl FnOnce() -> bool,
) -> windows_core::Result<bool> {
    use windows::Win32::{
        System::{Com::*, Variant::VARIANT},
        UI::Accessibility::*,
    };
    struct Apartment;
    impl Drop for Apartment {
        fn drop(&mut self) {
            unsafe {
                CoUninitialize();
            }
        }
    }
    unsafe {
        CoInitializeEx(None, COINIT_MULTITHREADED).ok()?;
        let _apartment = Apartment;
        let ui: IUIAutomation = CoCreateInstance(&CUIAutomation, None, CLSCTX_INPROC_SERVER)?;
        let root = ui.ElementFromHandle(hwnd)?;
        let group = ui.CreatePropertyCondition(
            UIA_AutomationIdPropertyId,
            &VARIANT::from("game-details-play-button-container"),
        )?;
        let groups = root.FindAll(TreeScope_Descendants, &group)?;
        if groups.Length()? != 1 {
            return Ok(false);
        }
        let buttons = ui.CreatePropertyCondition(
            UIA_ControlTypePropertyId,
            &VARIANT::from(UIA_ButtonControlTypeId.0),
        )?;
        let list = groups
            .GetElement(0)?
            .FindAll(TreeScope_Descendants, &buttons)?;
        if list.Length()? != 1 {
            return Ok(false);
        }
        let play = list.GetElement(0)?;
        if !play.CurrentIsEnabled()?.as_bool()
            || play.CurrentIsOffscreen()?.as_bool()
            || !matches!(play.CurrentName()?.to_string().as_str(), "" | "Play")
        {
            return Ok(false);
        }
        let action: IUIAutomationInvokePattern = play.GetCurrentPatternAs(UIA_InvokePatternId)?;
        if !authorized() {
            return Ok(false);
        }
        // Never retry an ambiguous dispatch, even if the control vanished.
        let _ = action.Invoke();
        Ok(true)
    }
}

fn game_page(expected: &str, actual: &str) -> bool {
    let Some(id) = expected.strip_prefix("https://www.roblox.com/games/") else {
        return false;
    };
    if id.is_empty() || !id.bytes().all(|b| b.is_ascii_digit()) {
        return false;
    }
    let Some(rest) = actual.strip_prefix(expected) else {
        return false;
    };
    rest.is_empty()
        || rest
            .strip_prefix('/')
            .is_some_and(|slug| !slug.contains(['/', '?', '#']))
}

impl Pending {
    pub fn arm(&self, id: u32, profile: String, page: String) {
        if let Ok(mut pending) = self.0.lock() {
            *pending = Some(Request {
                id,
                profile,
                page,
                until: Instant::now() + Duration::from_secs(90),
                ready: false,
                sent: false,
            });
        }
    }

    pub fn loaded(&self, profile: &str, page: &str) {
        if let Ok(mut slot) = self.0.lock() {
            if let Some(req) = slot.as_mut().filter(|r| r.profile == profile) {
                req.ready = game_page(&req.page, page);
            }
        }
    }

    fn begin_click(&self, id: u32) -> Option<(String, String)> {
        let mut slot = self.0.lock().ok()?;
        let req = slot.as_mut()?;
        if req.id != id || !req.ready || req.sent || Instant::now() >= req.until {
            return None;
        }
        req.sent = true;
        Some((req.profile.clone(), req.page.rsplit('/').next()?.to_owned()))
    }

    fn retry(&self, id: u32) {
        if let Ok(mut slot) = self.0.lock() {
            if let Some(req) = slot.as_mut().filter(|r| r.id == id) {
                req.sent = false;
            }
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
            || !game_page(&req.page, page)
            || now >= req.until
            || !matches!(origin, "https://www.roblox.com" | "https://www.roblox.com/")
            || !player_link(uri)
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

fn player_link(uri: &str) -> bool {
    if !uri
        .bytes()
        .all(|b| b.is_ascii_graphic() && !matches!(b, b'"' | b'\\'))
    {
        return false;
    }
    uri.strip_prefix("roblox-player:1+launchmode:play+gameinfo:")
        .is_some_and(|payload| !payload.is_empty())
}

#[cfg(test)]
mod tests {
    use super::*;
    const PAGE: &str = "https://www.roblox.com/games/42";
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
        assert!(player_link(LINK));
        for link in [
            "roblox://experiences/start?placeId=42",
            "roblox://placeId=42",
            "roblox://placeId=420",
            "roblox-player:1+launchmode:edit+test",
            "file://test",
            "roblox://settings",
            "roblox-player:1+launchmode:play+",
            &format!("{LINK}\""),
            &format!("{LINK} --flag"),
        ] {
            assert!(!player_link(link));
        }
    }

    #[test]
    fn one_click_only_on_confirmed_profile_and_place() {
        let p = Pending::default();
        p.arm(1, "a".into(), PAGE.into());
        p.loaded("b", PAGE);
        assert!(p.begin_click(1).is_none());
        for bad in [
            "/games/start?placeId=42",
            "/games/420",
            "/games/42/edit/more",
            "/games/42?redirect=1",
        ] {
            p.loaded("a", &format!("{ORIGIN}{bad}"));
            assert!(p.begin_click(1).is_none());
        }
        p.loaded("a", &format!("{PAGE}/Game-name"));
        assert!(p.begin_click(2).is_none());
        assert_eq!(p.begin_click(1), Some(("a".into(), "42".into())));
        p.loaded("a", PAGE);
        assert!(p.begin_click(1).is_none());
        p.retry(1);
        assert!(p.begin_click(1).is_some());
        p.clear(Some(1));
        p.retry(1);
        assert!(p.begin_click(1).is_none());
    }
}
