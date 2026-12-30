# Offline Multi architecture

```mermaid
flowchart LR
  R[React + TypeScript] -->|Tauri IPC| T[Rust commands]
  T --> D[Windows APIs]
  T --> L[Labels and saved places]
  T -->|Explicit Open only| E[Separate Edge window]
  E --> W[Roblox website]
  W -->|User selects Play| P[Roblox Player]
  D -->|Window controls| P
  V[WebView2 runtime] -->|Renders bundled assets| R
  V -. Microsoft diagnostics possible .-> M[Microsoft services]
```

## Trust boundaries

- The React UI has a narrow window permission list. It has no filesystem, generic shell, HTTP or updater plugin. The main webview is limited to the local Tauri host. The production bundle needs no HTTP listener.
- Rust validates record IDs, labels, groups and numeric place IDs. It derives paths from the local data root. Rewrites use a temporary file and Windows replace semantics. No implicit data conversion occurs. The dashboard stores no account tokens.
- The Windows adapter filters by RobloxPlayerBeta.exe, window class WINDOWSCLIENT and process ID. It does not read player titles or memory. Actions recheck the window owner before dispatch. Temporary names depend on the process and window pair.
- Multi-instance mode holds two optional session-local mutexes. A dedicated owner thread acquires ROBLOX_singletonMutex and reserves the name ROBLOX_singletonEvent with a second mutex. Partial acquisition unwinds on that thread. Stopping signals the worker and waits for cleanup. Closing while active requires confirmation.
- The user initiates Edge launches. The launch queue fixes a snapshot of selected labels and the game at confirmation. Cancellation leaves opened pages alone. The launcher uses a fixed Edge executable path, a separate user-data directory per label and a fixed Roblox host. No shell command interpolation or login capture.
- Browser arguments apply only to the embedded WebView2 view. They are not a firewall. No system-wide policies, diagnostics preferences or firewall rules were changed.

## Migration checks

| Area | Validation |
|---|---|
| Storage | Read v0.3-style CRLF and BOM fixtures. Preserved the account folder across rename. Tested duplicate rejection, invalid inputs and a large place ID. |
| Session controls | Detected one existing player. Verified nickname lifecycle and conflict rollback using isolated mutexes, including 100 cleanup cycles. |
| Layouts | Checked bounds, coverage and non-overlap for 1 to 128 windows with a negative monitor origin, across three layouts. |
| React | Tested game URL validation, filtering, selection, queue timing and failure handling. Rendered mock sessions in desktop and narrow views. |
| Windows | Started the packaged application and checked its native accessibility tree for rendered controls. Sampled the host and WebView2 processes. Observed outbound HTTPS from WebView2. |
| Still unverified | Real multi-account authentication, two live Roblox games and repositioning real game windows. No user credentials were used. |

The main entry points are [the Rust host](../src-tauri/src/main.rs), [window management](../src-tauri/src/desktop.rs), [storage and launch logic](../src-tauri/src/library.rs), [the UI](../src/main.tsx) and [the TypeScript state logic](../src/model.ts).
