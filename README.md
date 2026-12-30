# Offline Multi

A portable Windows x64 dashboard for Roblox Player. Download **OfflineMulti.exe** from [Releases](https://github.com/SeanixReal/OfflineMulti/releases) and run it as a regular user. The executable is unsigned. It uses the Windows .NET Framework 4.8 desktop runtime and needs no installer, browser engine or local server.

![Dark dashboard with four sample windows](docs/dashboard.png)

The preview uses fictional sessions. The app starts with the windows it detects on your desktop.

## Manage sessions

- Each open player gets a card with a local number, process ID, status, and controls. The list refreshes every two seconds while the dashboard is visible. Open means a player window exists. It says nothing about authentication or game connectivity.
- Select the pencil to set a nickname of up to 32 characters. Press Enter to save or Escape to cancel. Save an empty field to restore the original session number.
- Nicknames stay in memory for the lifetime of the detected window and dashboard. Closing either clears the association. Minimizing, restoring and reordering preserve it. No account lookup or stored nickname database is involved.
- **Focus** brings a window forward. **Minimize** and **Restore** change its window state. **Tile all** arranges at least two windows on the dashboard monitor and minimizes the dashboard. Windowed mode works best. Windows can restrict focus changes and games may enforce minimum sizes.
- The layout adapts from one to four columns. [Narrow layout](docs/small.png) · [Nickname editor](docs/nickname.png) · [Empty dashboard](docs/empty.png)

## Optional multi-instance mode

This mode starts off. Window management works independently. Roblox [warns against software that changes how Roblox works](https://en.help.roblox.com/hc/en-us/articles/24275616578708-Anti-cheat-Messages). Account enforcement is possible. Leave the feature off if that risk is unacceptable.

Close Roblox before selecting **Start**. Confirm the warning and keep the dashboard open. Launch games yourself from the official Roblox website. Active means two Windows object names are reserved. A second game session is not guaranteed. Close extra clients before stopping. The helper never terminates a player or closes another process's handles.

## Privacy and architecture

The WPF interface, vector artwork and icon are built into the executable. The app runs with ordinary user permissions. It has no separate OS sandbox.

| Component | What it does |
| --- | --- |
| app/Main.xaml | Defines the dashboard, cards, controls and overlays. Loaded from the embedded resource. |
| app/Dashboard.cs | Keeps temporary labels keyed by window handle and process ID. Controls refresh, resizing and confirmations. |
| app/Desktop.cs | Uses Windows process names and IDs, window classes and window state. Filters for RobloxPlayerBeta.exe and WINDOWSCLIENT. Uses Win32 calls to arrange windows on request. |
| Reservations in app/Desktop.cs | Holds two optional session-local mutexes named ROBLOX_singletonMutex and ROBLOX_singletonEvent. The second reserves the event name with a different object type. Releases both on stop or exit. |

No sign-in forms, cookie access, game memory reads, title scraping, account files, analytics, HTTP requests, updater, external artwork, game launching or app settings files. The dashboard never asks for a password. Use nicknames only.

## Build and test

On Windows x64 with PowerShell and .NET Framework 4.8, run these commands in the repository directory.

```powershell
.\test.ps1
.\build.ps1
```

The build uses the Windows Framework C# compiler and WPF assemblies. No package restore is required. The tests regenerate preview PNGs from sample data, which can look slightly different with other fonts or display scaling. Test mutex names are isolated. The test suite reads the live player count without controlling any game windows.

### v0.2.0 validation

The desktop window and routed nickname editor were tested with synthetic sessions. The checks cover saving, resetting, cancellation, a closed window during editing, layout geometry for 1 to 128 windows, conflicts and 100 lock cleanup cycles. One live Roblox window was detected. A release smoke test found the app responsive and no TCP or UDP endpoints at the time of inspection. **Two simultaneous live games and actual player positioning remain unverified.**

The original C/Win32 version is archived at [v0.1.0](https://github.com/SeanixReal/OfflineMulti/tree/v0.1.0).
