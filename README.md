# Offline Multi

A small Windows x64 dashboard for the desktop Roblox Player. Download OfflineMulti.exe from Releases. Run it as a regular user. No installer, account setup, administrator access or updater is required. The build is unsigned.

## Window management

Leave multi-instance mode off to use the dashboard alone. It refreshes every three seconds while visible. Select a row and choose **Focus selected**, or double-click it. **Tile all** arranges two or more windows on the dashboard monitor and minimizes the dashboard. Use windowed mode. Windows can restrict focus changes and games may enforce minimum sizes.

## Optional multi-instance mode

Roblox [warns against software that changes how Roblox works](https://en.help.roblox.com/hc/en-us/articles/24275616578708-Anti-cheat-Messages). There is no guarantee against enforcement. Leave this off if you cannot accept that risk.

Close all Roblox clients before choosing **Start**. Keep the helper open and launch games yourself through the official Roblox website. Active means both local names were reserved. It does not certify that Roblox will accept a second session. Close extra clients before stopping. If a lock is unavailable the helper backs out without closing other processes.

## Privacy and design

- The dashboard reads top-level window classes, process names and IDs, and window state. It filters for WINDOWSCLIENT and RobloxPlayerBeta.exe. Up to 128 windows are listed.
- It does not read titles, game memory, browser profiles, cookies, passwords or account files. It does not send network requests, launch subprocesses, write logs or store settings.
- Optional mode holds two named mutexes in this Windows session, ROBLOX_singletonMutex and ROBLOX_singletonEvent. The second reserves the event name using a different object type. It never edits the client or closes another process's handles.
- These are properties of the code. The program runs with ordinary user permissions without a separate OS sandbox.

## Build and validation

Use PowerShell with MinGW-w64 GCC and windres on PATH (tested with MSYS2 UCRT64). Run .\build.ps1 to compile and .\test.ps1 to test. Inspect imports with objdump -p OfflineMulti.exe. The test build uses separate lock names and a hidden dashboard. It checks conflicts, rollback, repeated cleanup and grid coverage without moving game windows.

Windows Player 0.751.0.7511608 matched the Roblox WindowsPlayer version endpoint when checked. The dashboard detected one live client. Two simultaneous live game sessions and actual multi-window positioning remain unverified. Future versions may change window classes or instance handling.
