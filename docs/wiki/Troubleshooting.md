# Troubleshooting

## Auto-reconnect

1. In **Games**, enable **Automatically open Roblox**. Start multi-instance mode.
2. In **Sessions**, enable **Session alerts**, then **Auto-reconnect**. Both reset when you exit.
3. Launch a saved game from a built-in profile in this dashboard.

If Roblox shows a lost server connection on two consecutive checks ten seconds apart, LuneStack checks the log again, closes that window and reopens the original profile and game. It compares the new player’s user ID and place locally. This can put you in a different server. If the profile login changed, detection happens after launch. Check Roblox if the app reports a mismatch.

Each manual launch gets one automatic retry. The app waits while a queue or dialog is open. It skips manual links, Edge, verification prompts, duplicate-account errors and windows it cannot match. A player that already closed needs a manual launch. To cancel a pending retry before the second check, switch off Auto-reconnect.

## Session alerts

Turn on **Sessions → Session alerts** to check open players every ten seconds. This setting starts off each time you open LuneStack.

- **Disconnected** appears when the player log reports a lost game connection. If Roblox reconnects successfully, the warning clears. Otherwise choose **Recover** for that profile. This opens the usual confirmation without pressing Roblox’s Reconnect button.
- **Verification requested** means Roblox asked for a check after a previous game join. Check the username. A CAPTCHA alone does not prove an account change.
- **Account changed** means the same player joined as a different user than it did on its first recorded game connection. The alert clears if it rejoins as the original user.

![Recovery for an account change](../account-change.png)

Choose **Recover** on the alert. If you see **Link profile**, use the pencil to associate the window with its original profile first. Check the signed-in username and game, then confirm which window to close. Only the selected profiles relaunch. If the wrong account is already playing elsewhere, leave that session alone.

Alerts rely on readable local logs and a live Windows thread. A missing alert cannot guarantee the right user is signed in. New processes start their own history.

## Several windows show the same account after verification

Roblox Home can show the same username in several windows even when the browser profiles are separate. Avoid **Reconnect** or launching from those Home windows. In **Sessions → Recover**, choose the affected profiles and game. Confirm only the affected windows. If a window is unlinked or linked incorrectly, close it yourself first. Leave healthy games running. The queue waits for each game join before starting the next account.

Verification is manual. An idle reminder cannot restore a browser profile or change the account used by Roblox Home.

## Same account launched elsewhere (error 276)

If several clients return as the same user, pressing **Reconnect** in each one can displace a working session. Roblox controls that button. Browser profiles are separate, but LuneStack cannot verify or change which account the native player uses when it reconnects.

1. Cancel any pending queue. In **Sessions → Recover**, select only the affected profiles and pick the game. Leave working profiles unchecked.
2. Use the focus icon to identify a linked window before confirming its closure. For unlinked windows, close the affected player yourself. To check a browser login, select a single profile and use **Check profile**.
3. Choose **Relaunch**. Complete any Roblox challenge yourself. If the queue stalls, use **Check manually** and verify the in-game username. Cancel if it is wrong.
4. If the wrong user returns again, stop launching. Check the Roblox login in each profile, including whether the same user is signed in twice. If you don't recognize a session, review [Roblox session management](https://en.help.roblox.com/hc/en-us/articles/14482664311060-Session-Management).

![Recover several sessions with one saved game](../recover.png)

If several security screens display the same username, don't assume they're signed into different accounts. LuneStack can’t change a native Roblox reconnect or verify the user behind a security prompt.

The **via** label records which local profile requested a launch. It does not confirm the signed-in account. LuneStack blocks a second queued launch for that label while the associated window remains open. Manually opened players, windows already running when the dashboard started, and multiple labels signed into the same Roblox account cannot be matched reliably.

## A window says Unlinked

Roblox can replace a window after a reconnect. An old process ID cannot identify its replacement. Use **Focus** to check the player. Once you're sure, click the pencil on that card and choose **Recovery profile**. This is a temporary link for relaunching, and it does not change the Roblox login. Choose **Unlinked** to clear it. If the wrong window already has the profile, unlink that window first.

## Cannot reserve both locks

A closed game window can leave a background Roblox process holding the locks. Choose **Start multi-instance mode** and confirm **Start**. If a background player blocks startup, the dialog retries every three seconds. Choose **Cancel** to stop waiting. If Roblox stays stuck, cancel the wait and select **Sessions → Close all**. Check the process IDs before confirming. This ends the listed background players even if they are still starting or shutting down. Then start multi-instance mode again.

Finish your game and exit Roblox normally. Closing a window can leave a process running briefly. Wait for it to finish and close other helpers before retrying. If you want to keep playing, leave multi-instance mode off.

## The launch queue stopped

Check the browser for a sign-in or Open Roblox prompt. Review Sessions before retrying. Use **Pages only** and press Play if direct launching fails. A new process alone cannot confirm a successful join.

## Verification or signup won’t load

Use the pencil to change the browser to Microsoft Edge. Sign in again there. A managed device may override profile folders. Avoid using multiple accounts if the same login appears under two labels.

## Blank dashboard or missing DLL

Extract the full ZIP to a new folder and check the [WebView2 Runtime](https://developer.microsoft.com/microsoft-edge/webview2/). Never download individual DLLs from third-party mirrors.

## Anti-AFK

Under **Sessions**, turn on **Anti-AFK**. Choose how to send Space.

- **Background** sends a message every 10 minutes to eligible background games without changing focus.
- **Focus mode** runs immediately and every 15 minutes. It briefly activates each eligible game, waits 50 ms, holds Space for 100 ms and waits another 50 ms before requesting your previous window back. Expect about a second of switching for five games. Minimized games are skipped in this mode.

![Focus mode in Sessions](../focus-mode.png)

Both modes pause during launch queues and skip players with child windows or no recent confirmed join. Turning off Anti-AFK also resets Focus mode. Both switches reset when you exit.

Windows may refuse to change focus. If you switch away during a press, the app releases Space and stops the cycle. Space can trigger a game action or type into an open chat. Disable Focus mode when interruptions would matter.

**Last check** counts input sent to Windows. It cannot confirm Roblox accepted it or prevent verification prompts. Check the rules of your experience before enabling automation.

[Wiki home](Home.md)
