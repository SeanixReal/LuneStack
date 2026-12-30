# Offline Multi

A portable Windows x64 dashboard for Roblox Player. Download **OfflineMulti.exe** from [Releases](https://github.com/SeanixReal/OfflineMulti/releases) and run it as a regular user. The executable is unsigned. It uses the Windows .NET Framework 4.8 desktop runtime and needs no installer or local server. The optional Accounts launcher requires Microsoft Edge.

![Dark dashboard with four sample windows](docs/dashboard.png)

The preview uses fictional sessions. The app starts with the windows it detects on your desktop.

## Accounts and saved games

![Accounts with two sample labels selected](docs/accounts.png)

1. Select **Accounts → Add account**. Enter a short label such as Main. Never put credentials or session cookies into a label.
2. Select **Open**. Sign in on the official Roblox website in the Edge window. Repeat for each label. Edge creates a separate local browser data directory for each one automatically. Each directory takes disk space. There is no manual Chrome setup.
3. Use the star to pin favorites and **Group** to assign a group. Search matches labels and groups. **Select visible** adds filtered results to the current selection. **Clear** clears all selections, including hidden ones.
4. Choose **Roblox home → Save game**. Enter a numeric place ID or public Roblox game URL, then a name. Saving an existing place ID updates its name. Query strings and private server codes are discarded. The menu also removes the selected game.
5. Select **Open selected** and confirm the destination and number of windows. The queue requests an Edge window every 1.5 seconds. Cancel stops pending requests. Verify each signed-in account and click Play on the site. Opening pages does not start the player automatically.

Labels identify browser storage, not verified Roblox identities. Edge may require another login. The dashboard cannot tell which account is active or whether a session has expired. Avoid signing your personal Microsoft account into these windows if you want to keep browsing data separate. A managed [Edge UserDataDir policy](https://learn.microsoft.com/en-us/deployedge/microsoft-edge-policies/userdatadir) can override folder selection. The launcher refuses to open profiles when it detects that setting.

### Local data

Under %LOCALAPPDATA%\OfflineMulti, Labels contains the label, group and favorite flag in plain text. Each filename is a random ID. games.txt contains saved game names and numeric place IDs. Edge manages its own data under Edge\<ID>, including web sessions. Do not share or upload this folder. Anyone with access to the same Windows login may be able to use signed-in sessions.

**Rename** keeps the same ID. **Forget** removes the label only. Sign out on Roblox in that Edge window before forgetting. Forget does not clear browser data, revoke logins or delete browser folders. Adding the same label again creates a fresh ID.

## Manage sessions

- Each open player gets a card with a local number, process ID, status, and controls. The list refreshes every two seconds while the dashboard is visible. Open means a player window exists. It says nothing about authentication or game connectivity.
- Select the pencil and **Use account label** to copy a saved label, or set a nickname of up to 32 characters. Press Enter to save or Escape to cancel. Save an empty field to restore the original session number.
- Nicknames stay in memory for the lifetime of the detected window and dashboard. Closing either clears the association. Minimizing, restoring and reordering preserve it. No account lookup or stored nickname database is involved.
- **Focus** brings a window forward. **Minimize** and **Restore** change its window state. Choose **Grid**, **Side by side**, or **Stacked**. **Tile all** arranges at least two windows on the dashboard monitor and minimizes the dashboard. Windowed mode works best. Windows can restrict focus changes and games may enforce minimum sizes.
- The layout adapts from one to four columns. [Narrow layout](docs/small.png) · [Nickname editor](docs/nickname.png) · [Empty dashboard](docs/empty.png)

## Optional multi-instance mode

This mode starts off. Window management works independently. Roblox [warns against software that changes how Roblox works](https://en.help.roblox.com/hc/en-us/articles/24275616578708-Anti-cheat-Messages). Account enforcement is possible. Leave the feature off if that risk is unacceptable.

Close Roblox before selecting **Start**. Confirm the warning and keep the dashboard open. Launch games yourself from the official Roblox website. Active means two Windows object names are reserved. A second game session is not guaranteed. Close extra clients before stopping. If a player stays open without a visible window, a failed start shows a background process ID. Wait until the process exits and click Start again. The helper never terminates a player or closes another process's handles.

## Privacy and architecture

The WPF interface, vector artwork and icon are built into the executable. The app runs with ordinary user permissions. It has no separate OS sandbox.

| Component | What it does |
| --- | --- |
| app/Main.xaml | Defines the dashboard, cards, controls and overlays. Loaded from the embedded resource. |
| app/Dashboard.cs | Keeps temporary labels keyed by window handle and process ID. Controls refresh, resizing and confirmations. |
| app/Accounts.cs | Manages local labels and builds a fixed Edge launch request without reading browser data. |
| app/Launcher.cs | Validates game IDs, queues page opens and provides layout and label choices. |
| app/Desktop.cs | Uses Windows process names and IDs, window classes and window state. Filters for RobloxPlayerBeta.exe and WINDOWSCLIENT. Uses Win32 calls to arrange windows on request. |
| Reservations in app/Desktop.cs | Holds two optional session-local mutexes named ROBLOX_singletonMutex and ROBLOX_singletonEvent. The second reserves the event name with a different object type. Releases both on stop or exit. |

Offline Multi has no login forms, cookie handling, game memory reads, title scraping, analytics, HTTP client or updater. Edge connects to websites and stores its browser data independently. Sign in only on roblox.com.

## Build and test

On Windows x64 with PowerShell and .NET Framework 4.8, run these commands in the repository directory.

```powershell
.\test.ps1
.\build.ps1
```

The build uses the Windows Framework C# compiler and WPF assemblies. No package restore is required. The tests regenerate preview PNGs from sample data, which can look slightly different with other fonts or display scaling. Test mutex names are isolated. The test suite reads the live player count without controlling any game windows.

### v0.3.0 validation

The desktop window and routed nickname editor were tested with synthetic sessions. The checks cover saving, resetting, cancellation, a closed window during editing, layout geometry for 1 to 128 windows, conflicts and 100 lock cleanup cycles. Additional tests cover temporary account storage, group selection, separate browser paths, rename and removal, destination validation, simulated batch dispatch and cancellation, all three layout patterns and background-player diagnostics. Tests suppress browser launches. **Persistent sign-ins, two simultaneous live games and actual player positioning remain unverified.**

The original C/Win32 version is archived at [v0.1.0](https://github.com/SeanixReal/OfflineMulti/tree/v0.1.0).
