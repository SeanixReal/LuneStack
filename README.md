<p align="center">
  <img src="src/lunestack.svg" width="84" alt="">
</p>

<h1 align="center">LuneStack</h1>

<p align="center"><strong>One Windows dashboard for your Roblox sessions.</strong><br>
Give each window a name, launch a saved game across selected profiles and tile the players on your desktop.</p>

<p align="center">
  <a href="https://github.com/SeanixReal/LuneStack/releases/latest"><strong>Download for Windows x64</strong></a> &nbsp;·&nbsp;
  <a href="docs/wiki/Home.md">Wiki</a> &nbsp;·&nbsp;
  <a href="CONTRIBUTING.md">Contribute</a> &nbsp;·&nbsp;
  <a href="LICENSE">MIT license</a>
</p>

![Four session cards with custom nicknames, focus controls and a layout picker](docs/dashboard.png)

## Start here

1. Download **LuneStack-Windows-x64.zip** from [Releases](https://github.com/SeanixReal/LuneStack/releases). Extract it to a fresh folder. Keep the bundled DLL beside the unsigned executable. Run **LuneStack.exe** as a regular user. You need the [WebView2 Runtime](https://developer.microsoft.com/microsoft-edge/webview2/) and the official Roblox Player for Windows.
2. Already playing? Open **Sessions** to focus, minimize, restore or tile the windows. Nicknames last for the current session.
3. Open **Accounts** to create local labels. Use the built-in browser or Edge to sign in on Roblox. Group and star the labels you use most.
4. In **Games**, save a public place link. Choose **Launch all** or **Choose accounts → Launch selected**. Review the list before you confirm. Roblox or Windows may still ask you to approve a launch.

> [!WARNING]
> Multi-instance mode is optional. Start it before opening Roblox and keep the dashboard running. This is an independent project. Roblox can change or restrict compatibility, and account safety cannot be guaranteed. Read [Roblox’s guidance](https://en.help.roblox.com/hc/en-us/articles/24275616578708-Anti-cheat-Messages) and respect each experience’s rules.

**Disconnected with error 276?** Leave the affected player, then use **Sessions → Recover** to choose the original profile and game. Check the @username if you are unsure, then choose **Relaunch**. [See the recovery guide](docs/wiki/Troubleshooting.md).

## Inside the app

| Accounts | Games |
| --- | --- |
| [![Selecting two profiles and a saved destination](docs/accounts.png)](docs/accounts.png) | [![Saved places and launch controls](docs/games.png)](docs/games.png) |
| Filter by group or favorite. Review exactly who will launch. | Open a saved place for everyone or pick a subset. |

<details>
<summary>More screenshots and design notes</summary>

[Profile setup](docs/profile.png) · [Nicknames](docs/nickname.png) · [Compact layout](docs/small.png) · [First run](docs/empty.png) · [Brand moodboard](docs/BRANDING.md)

Screenshots show the compiled interface with fictional data. The landscape illustrations are decorative.

</details>

## Where your data goes

The Rust host and bundled React dashboard run locally. There is no LuneStack server, analytics service or automatic updater. **Sign in only on Roblox.** Browser profiles retain sensitive session data. LuneStack does not extract passwords or cookies. Microsoft WebView2 may send [diagnostics](https://learn.microsoft.com/microsoft-edge/webview2/concepts/data-privacy). Sign-in, game launches and gameplay require internet access.

Upgrading from Offline Multi? Existing labels, saved games and Edge profiles stay in place. Choosing the built-in window requires a fresh sign-in. See [Accounts and privacy](docs/wiki/Accounts-and-privacy.md) before forgetting a label or sharing logs.

## Build and contribute

On Windows with PowerShell 7, Node.js 24, Rust and the [Windows build tools](docs/wiki/Building-and-testing.md), run

```powershell
npm ci
.\build.ps1
.\test.ps1 -Screens
```

Explore the [architecture](docs/ARCHITECTURE.md), [troubleshooting guide](docs/wiki/Troubleshooting.md) or [contributing guide](CONTRIBUTING.md). Report vulnerabilities [privately](SECURITY.md).

Licensed under [MIT](LICENSE). See [third-party notices](THIRD-PARTY.md). LuneStack is independent of Roblox Corporation.
