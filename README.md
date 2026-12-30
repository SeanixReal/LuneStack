# Offline Multi 0.4.0

A Windows x64 dashboard for Roblox Player built with Rust, Tauri 2, React and TypeScript. The dashboard runs locally with packaged artwork and no developer server, app analytics, licensing service or updater. Microsoft WebView2 can make background connections.

## Install or upgrade

Download **OfflineMulti-Windows-x64.zip** from the [private releases page](https://github.com/SeanixReal/OfflineMulti/releases). Extract the whole archive to a new folder. Keep the bundled Microsoft WebView2Loader.dll beside OfflineMulti.exe. Run the unsigned executable as a regular user. The dashboard needs the Microsoft Edge WebView2 Runtime. Opening account pages also needs Microsoft Edge.

The [previous WPF version](https://github.com/SeanixReal/OfflineMulti/releases/tag/v0.3.0) remains available. Close one version before using the other. Existing labels, groups, favorites, place IDs and Edge folders are used in place. No import or conversion runs on startup. Window nicknames remain temporary.

![Session cards with sample data](docs/dashboard.png)

## Sessions

- Open, minimized and background player states are detected every two seconds. An open window does not establish sign-in or game connectivity. Use **Focus**, **Minimize** and **Restore** on each card.
- Select the pencil. Choose a saved label from the suggestions or enter a temporary nickname up to 32 characters. Clear the nickname to reset. Closing the window or dashboard clears the association. The dashboard never guesses account identities.
- With at least two players, choose **Grid**, **Side by side** or **Stacked** and press **Tile all**. The helper uses the dashboard monitor work area and minimizes itself. Windowed mode works best. Windows can limit focus changes and player minimum sizes may constrain tiling.
- Choose a color swatch under Appearance. Dusk Layers, Signal and Orbit are local themes. See the [brand boards](docs/BRANDING.md). All screenshots use fictional test data.

## Accounts

![Account list with two sample labels selected](docs/accounts.png)

1. Click **Add account**, then enter a label and optional group. Never paste a password, cookie or sign-in code.
2. Select **Open**. Sign in on the official Roblox site in the Edge window. Each label has a separate browser data directory, without manual Chrome setup. These use disk space. Edge may require a new login. A managed [Edge UserDataDir policy](https://learn.microsoft.com/en-us/deployedge/microsoft-edge-policies/userdatadir) can override the folder choice, so the launcher refuses to open profiles when it detects this policy.
3. Star favorites, use the pencil to edit a name or group, search both fields, or filter by group and favorites. Select the heading checkbox to select or deselect visible rows. Hidden selections remain selected. **Clear** clears all.
4. Choose Roblox home or a saved game from the bottom menu. **Open selected** confirms the full selection, then requests pages 1.5 seconds apart. Cancel stops pending requests. Verify each account and press Play yourself. The helper cannot tell who is signed in.
5. **Rename** keeps the browser ID. **Forget** removes only the shortcut. Sign out of Roblox in Edge first. Browser files and valid sessions can remain on disk. Recreating a label generates a fresh ID.

## Games

![Games in the Orbit theme](docs/games.png)

**Save game** accepts a positive numeric place ID or a public Roblox game URL. Only the name and numeric place ID are stored. Private server codes, link queries and fragments are discarded. Use the pencil to rename a game or the trash icon to remove it. **Choose accounts** sets the destination and takes you to Accounts. Illustrations are local decorations, not downloaded game previews.

## Optional multi-instance mode

Off by default. Roblox [warns against software that changes how Roblox works](https://en.help.roblox.com/hc/en-us/articles/24275616578708-Anti-cheat-Messages). Account enforcement is possible. Leave this feature off if you cannot accept that risk.

Close all players before choosing **Start**. A background player may still hold a Windows lock after its window closes. The dashboard shows the process ID while it remains. Wait for it to exit and retry. No player is force-closed. Active means both local names were reserved. It cannot guarantee a second session. Keep the dashboard open until extra clients are closed. Stopping or exiting may close extra windows.

## Local data and network scope

- The app reads and writes plain text under %LOCALAPPDATA%\OfflineMulti. Labels contains one random ID filename per account. Each record holds the label, group and favorite flag. games.txt stores tab-separated IDs and names. The theme is stored in WebView2 local storage.
- Edge manages Edge\<ID> beneath the same root. Offline Multi passes the folder path to Edge and does not read its contents. Anyone using the same Windows login may be able to use saved sessions. Never upload this folder.
- Only a built-in page can load in the dashboard. Its content security policy limits connections to local Tauri IPC. There are no remote fonts, game requests, app telemetry or developer backend. The Edge launcher accepts only known IDs and fixed Roblox destinations. The app has regular user permissions without a dedicated OS sandbox.
- The [WebView2 runtime](https://learn.microsoft.com/en-us/microsoft-edge/webview2/concepts/data-privacy) has its own diagnostics and SmartScreen services. Microsoft may receive information under its [privacy statement](https://privacy.microsoft.com/privacystatement). The embedded browser is configured to limit background networking. During testing the runtime still established HTTPS connections. Their contents were not inspected. This build is not air-gapped. User-launched Edge windows and Roblox use the internet independently.

## Build and test

Use PowerShell 7, Node 22.12+ or 24, npm and stable Windows x64 Rust. The release was tested with Rust GNU and MinGW-w64 gcc and windres. The build also supports an MSVC host with C++ build tools and Windows SDK. It needs no Tauri CLI. Dependency installation needs the internet.

```powershell
npm ci --no-audit --no-fund
.\build.ps1
.\test.ps1 -Screens -Smoke
```

The build writes the portable app and ZIP to release. Run build before tests so Tauri can embed dist. The test suite uses isolated lock names and temporary files. Screens requires Edge and regenerates screenshots through a mocked Tauri bridge. Smoke starts the real dashboard, checks basic controls and samples the process tree for network endpoints without interacting with players. Network sampling is observational.

See [architecture and validation](docs/ARCHITECTURE.md) and [third-party notices](THIRD-PARTY.md).
