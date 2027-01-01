<p align="center"><img src="src/lunestack.svg" width="72" alt=""></p>
<h1 align="center">LuneStack</h1>
<p align="center">Launch Roblox on multiple accounts and arrange your windows side by side.</p>
<p align="center">
  <a href="https://github.com/SeanixReal/LuneStack/releases/latest/download/LuneStack-Windows-x64.zip"><strong>Download for Windows x64</strong></a> ·
  <a href="docs/wiki/Home.md">Wiki</a> ·
  <a href="CONTRIBUTING.md">Contribute</a>
</p>

![LuneStack showing four Roblox sessions](docs/dashboard.png)

## Getting started

Extract the ZIP and run **LuneStack.exe**. Keep the DLL next to it.

1. Before opening Roblox, start **Multi-instance mode**.
2. Add your accounts and sign in to Roblox once per profile.
3. Save a game link, pick your accounts and click **Launch selected**.
4. Complete any Roblox verification. LuneStack checks local player logs and opens the next account once the game connects. [Switch to manual checks](docs/wiki/Launching-games.md#checking-game-joins) if needed.

Use [Performance](docs/wiki/Performance.md) to close new launch browsers automatically and set up a background frame cap through NVIDIA Control Panel.

Built-in profiles can [open Roblox automatically](docs/wiki/Launching-games.md#automatically-open-roblox). You can turn this off in **Games**.

Open [Logs](docs/wiki/Logs.md) to see recent activity for each player. Enable [Auto-reconnect](docs/wiki/Troubleshooting.md#auto-reconnect) for one retry after a network drop. Turn on [Session alerts](docs/wiki/Troubleshooting.md#session-alerts) to catch disconnects and account changes and recover the affected profile.

If Roblox is still running after its windows close, use [Sessions → Close all](docs/wiki/Troubleshooting.md#cannot-reserve-both-locks) to review background players.

In **Sessions**, [Anti-AFK](docs/wiki/Troubleshooting.md#anti-afk) can send Space in the background or briefly focus each game. Both switches start off.

Use **Sessions** to rename, focus, tile or close all your windows. If you get error 276, leave the disconnected game and use [Recover](docs/wiki/Troubleshooting.md) to relaunch with the right profile.

| Accounts | Games |
| --- | --- |
| ![Choosing accounts](docs/accounts.png) | ![Saved games](docs/games.png) |

LuneStack is an independent project. Use multi-instance mode at your own risk.

[Build from source](docs/wiki/Building-and-testing.md) · [Privacy](docs/wiki/Accounts-and-privacy.md) · [Security](SECURITY.md) · [MIT license](LICENSE)
