# LuneStack architecture

```mermaid
flowchart LR
  R[React + TypeScript] -->|Tauri IPC| T[Rust commands]
  T --> D[Windows APIs]
  T --> L[Labels and saved places]
  T -->|User requests profile| E{Saved browser choice}
  E --> B[Isolated WebView2 window]
  E --> X[Separate Edge window]
  B --> W[Roblox website]
  X --> W
  W -->|Browser prompt or Play| P[Roblox Player]
  B -->|Confirmed launch| C[Play on saved game page]
  C --> A{Profile, origin and page match?}
  A -->|One allowed player link| P
  A -->|Otherwise| W
  D -->|New player observed| R
  D -->|Window controls and confirmed close requests| P
  V[WebView2 runtime] -->|Renders bundled assets| R
  V -. Microsoft diagnostics possible .-> M[Microsoft services]
```

## Trust boundaries

- The queue opens the regular game page. For built-in profiles, Windows UI Automation looks for one visible, enabled button in the website’s Play container. The app checks the profile, place and pending request again before invoking the button. No script is added to the website or the game. Generic `roblox:` navigation is blocked to avoid reusing a different desktop session.

- [Automatic opening](../src-tauri/src/auto_open.rs) applies to confirmed built-in launches only. Rust checks the requesting WebView2 profile, HTTPS origin, exact saved launch page and player link before handing it to the Windows protocol handler. A one-use request expires after 90 seconds and clears on cancellation or completion. The link may contain a temporary ticket. It stays in the native callback and is never logged, stored or passed to React. The dashboard saves the on/off choice locally. Edge and system policies are unchanged.

- The React UI has a narrow window permission list. It has no filesystem, generic shell, HTTP or updater plugin. The main webview is limited to the local Tauri host. The production bundle needs no HTTP listener.
- Rust validates record IDs, labels, groups and numeric place IDs. It derives paths from the local data root. Rewrites use a temporary file and Windows replace semantics. No implicit data conversion occurs. The dashboard stores no account tokens.
- The Windows adapter filters by RobloxPlayerBeta.exe, window class WINDOWSCLIENT and process ID. It does not read player titles or memory. Actions recheck the window owner before dispatch. Temporary names depend on the process and window pair.
- Multi-instance mode holds two optional session-local mutexes. A dedicated owner thread acquires ROBLOX_singletonMutex and reserves the name ROBLOX_singletonEvent with a second mutex. Partial acquisition unwinds on that thread. Stopping signals the worker and waits for cleanup. Closing while active requires confirmation.
- Each label has a random ID and a browser preference on line four. Older records default to Edge. The Edge path and per-label data folders come from Rust. Browser windows receive only fixed Roblox links constructed from validated inputs.
- Built-in windows use separate WebView2 data directories. Their top-level navigation allows HTTPS on roblox.com and www.roblox.com plus Roblox protocol handoffs. New windows are denied. Remote views have no dashboard capabilities and the host rejects their app command invocations. Closing one does not stop multi-instance mode.
- The [launch queue](wiki/Launching-games.md) takes a snapshot of the confirmed labels and place ID. Four observations of the same new process and window pair attach an in-memory record of the requesting profile. Repeated launches for that profile are blocked while the observed pair survives. **Recover** reuses a selected list of profile IDs. It can only close linked players after confirmation. The queue checks for changed windows before opening the next profile. It never drives native Reconnect.
- Background launch uses a non-activating WebView2 window behind the desktop apps. Cleanup requires the original request and window handle, a successful protocol handoff, a stable player window, an unchanged game URL and a browser that is not in the foreground. Revealing a delayed window removes it from automatic cleanup. The NVIDIA shortcut uses a fixed app identifier and does not change driver settings.
- [Session alerts](../src-tauri/src/monitor.rs) incrementally read complete log lines. A join report followed by a network snapshot establishes the baseline. Later connected user IDs are compared against that first user, even across disconnects. Verification requests and explicit game network disconnects produce separate warnings. A later completed join clears those warnings. The monitor maps the last join thread to a live process and checks the log creation time. Alerts can open the recovery form but cannot close a window or submit the form.
- Anti-AFK pauses during launches. The dashboard filters recently joined players against session alerts. Background mode posts Space directly to background windows. Optional Focus mode rechecks the player PID and window, requests foreground access and verifies focus before sending Space through Windows SendInput. A mutex prevents overlapping focus cycles. The app checks key and mouse button state without storing keystrokes. See [Focus mode](wiki/Troubleshooting.md#anti-afk).
- [Join detection](../src-tauri/src/joins.rs) checks recent player logs between launches. The log creation time must fall within the first two minutes of the live process. The join thread must belong to that process. A game join report must precede a network join snapshot. Rust compares the place and user IDs in memory and returns only a status. React requires two successive positive checks. Missing or ambiguous evidence falls back to manual review.
- **Close all** checks the confirmed set of player windows against a new scan. It includes unlinked and minimized players. Rust rechecks the PID and window handle before every WM_CLOSE. After four seconds the dashboard retries surviving pairs once and reports any that remain open. Background cleanup requires separate confirmation. The host lists only RobloxPlayerBeta.exe processes without visible top-level windows. Before requesting termination it holds an open handle, rechecks process identity and creation time, and skips players that gained a visible window.
- Network restrictions on the local dashboard do not apply to the online profiles or replace a firewall. WebView2 may contact Microsoft. LuneStack does not change Windows policies or firewall settings.

## Validation scope

| Area | Validation |
|---|---|
| Storage | Read v0.3-style CRLF and BOM fixtures. Preserved the account folder across rename. Tested duplicate rejection, invalid inputs and a large place ID. |
| Session controls | Detected one existing player. Verified nickname lifecycle and conflict rollback using isolated mutexes, including 100 cleanup cycles. |
| Layouts | Checked bounds, coverage and non-overlap for 1 to 128 windows with a negative monitor origin, across three layouts. |
| React | Tested game URL validation, filtering, selection, queue timing and failure handling. Rendered mock sessions in desktop and narrow views. |
| Windows | Started the packaged application and checked its native accessibility tree for rendered controls. Sampled the host and WebView2 processes. Observed outbound HTTPS from WebView2. |
| Live observation | The read-only detector matched five live players. Queue transitions were tested with simulated game joins. |

The main entry points are [the Rust host](../src-tauri/src/main.rs), [window management](../src-tauri/src/desktop.rs), [storage and launch logic](../src-tauri/src/library.rs), [the UI](../src/main.tsx) and [the TypeScript state logic](../src/model.ts).

## Live events

The [Logs tab](wiki/Logs.md) polls live_events every two seconds while visible and unpaused. Its reader uses a separate in-memory cursor cache from Session alerts. The host matches player logs by creation time and Windows thread ownership. It keeps up to 100 event summaries per file and returns the newest 100 across matched players. Each entry contains a validated timestamp, a fixed event kind, a PID and a window handle. React adds the local session label. Leaving the tab requests cache cleanup.

## Network recovery

The dashboard keeps the launch profile and game in memory for each manually launched player. Two matching alerts trigger a fresh check of the window and log. Only a known network-loss reason qualifies. Rust retains the previous user ID in memory to compare the replacement player and returns a status to the dashboard. A replacement does not inherit the retry. See [Auto-reconnect](wiki/Troubleshooting.md#auto-reconnect).
