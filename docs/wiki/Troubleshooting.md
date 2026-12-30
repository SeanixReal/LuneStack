# Troubleshooting

## Same account launched elsewhere (error 276)

If several clients return as the same user, pressing **Reconnect** in each one can displace a working session. Roblox controls that button. Browser profiles are separate, but LuneStack cannot verify or change which account the native player uses when it reconnects.

1. Cancel any pending queue. Choose **Leave** in the disconnected players and close only those players. Keep working games and the dashboard open.
2. In **Sessions → Recover**, choose one saved profile and the game. Use **Check profile** if you need to check who is signed in.
3. Confirm the exact **@username** on Roblox. If needed, sign in to the intended account there. Complete any security checks yourself. Press **Relaunch** in LuneStack to request the game directly and check the in-game account before repeating for another profile.
4. If the wrong user returns again, stop launching. Check the Roblox login in each profile, including whether the same user is signed in twice. If you don't recognize a session, review [Roblox session management](https://en.help.roblox.com/hc/en-us/articles/14482664311060-Session-Management).

![Recover one session using a saved profile and game](../recover.png)

The **via** label records which local profile requested a launch. It does not confirm the signed-in account. LuneStack blocks a second queued launch for that label while the associated window remains open. Manually opened players, windows already running when the dashboard started, and multiple labels signed into the same Roblox account cannot be matched reliably.

## Cannot reserve both locks

Finish your game and exit Roblox normally. Closing a window can leave a process running briefly. Wait for it to finish and close other helpers before retrying. If you want to keep playing, leave multi-instance mode off.

## The launch queue stopped

Check the browser for a sign-in or Open Roblox prompt. Review Sessions before retrying. Use **Pages only** and press Play if direct launching fails. A new process alone cannot confirm a successful join.

## Verification or signup won’t load

Use the pencil to change the browser to Microsoft Edge. Sign in again there. A managed device may override profile folders. Avoid using multiple accounts if the same login appears under two labels.

## Blank dashboard or missing DLL

Extract the full ZIP to a new folder and check the [WebView2 Runtime](https://developer.microsoft.com/microsoft-edge/webview2/). Never download individual DLLs from third-party mirrors.

[Wiki home](Home.md)
