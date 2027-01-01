# Accounts and privacy

**Add account** creates a local shortcut. Enter a nickname and optional group. Choose **Sign in on Roblox**, **Sign up on Roblox** or **Save only**. For an existing label, use its pencil button. Roblox handles the forms, verification and any consent. The signup option opens its landing page, so sign out first if you see Home.

| Browser | What to expect |
| --- | --- |
| Built-in window | A dedicated WebView2 window for this label. Opening it again reuses that window. New labels default to this option. |
| Microsoft Edge | A separate Edge data directory per label. Earlier versions used this option. Choose it if verification or launching fails in the built-in window. |

Switching browsers does not transfer sessions. Check the account on Roblox after signing in. Labels are private nicknames and do not prove which user is signed in. Groups and favorites help filter the list.

On managed PCs, [WebView2 policy](https://learn.microsoft.com/microsoft-edge/webview2/reference/win32/webview2-idl) can override separate folders. LuneStack refuses built-in profiles if a UserDataFolder policy key exists, its status is unreadable or a user-data environment override is present. This conservative check can affect policies for other apps. Use Edge if available or ask the device administrator.

To check a nickname, choose a game, click **Launch** on that profile and use **Check profile** in the dialog. This opens Roblox home in the same browser profile without starting a game. Check the @username there before confirming.

## Local join checks

Between launches, LuneStack reads up to the last 1 MiB of recent Roblox player logs to check the game and compare user IDs across open players. These checks run locally. LuneStack saves no log contents or Roblox user IDs. Uncheck **Launch next after Roblox logs a game join** in the launch dialog to skip this for the batch.

**Session alerts** is optional. It reads local player logs for the lifetime of each open player, up to 16 MiB per file per poll. It compares the first and latest connected user IDs in memory. Turning alerts off clears the monitor cache. The dashboard receives a window reference and alert type only.

Optional [Anti-AFK](Troubleshooting.md#anti-afk) reads up to 16 MiB from the end of each matching player log to identify joined games. Background mode checks every ten minutes. Focus mode checks when enabled and every fifteen minutes. It checks for held keys and mouse buttons locally and keeps no input history.

## What stays on disk

The app preserves the existing `%LOCALAPPDATA%\OfflineMulti` folder. Labels and games are plain text. **Edge** and **Profiles** contain sensitive browser data, including session cookies. Never share those folders. Other programs running as the same Windows user may have access. Separate profiles help keep sign-ins apart and do not isolate untrusted software.

**Forget** removes only the shortcut. Sign out on Roblox in every browser you used for this label first. If you already forgot a label, use Roblox's [session management](https://en.help.roblox.com/hc/en-us/articles/14482664311060-Session-Management) to review and sign out of other sessions.

LuneStack has no analytics service. Microsoft WebView2 may send diagnostics, even for local content. Roblox pages and the game use the network. The dashboard never requests a password, cookie or verification code.

[Wiki home](Home.md)

The [Logs tab](Logs.md) shows local labels and event summaries. Keep raw Roblox logs private.
