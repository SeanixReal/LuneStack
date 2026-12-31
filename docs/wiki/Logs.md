# Logs

Open **Logs** to see the latest 100 events across open Roblox players. Choose a session to narrow the list. **Pause log** freezes the feed while you read it. **Resume log** catches up. The tab checks for updates every two seconds while open, even with Session alerts off.

![Sample session events](../logs.png)

If you see **Account changed** after a rejoin, Roblox reported a different user ID in that player. The session name is your local nickname or launch label. Check the account in Roblox before continuing. Use [Recover](Troubleshooting.md#session-alerts) from Sessions to restart with the intended profile.

The feed can miss events if a log is incomplete, changes format or cannot be matched to a player. Closing a player removes its events from the live view.

## Privacy

LuneStack reads local player logs in %LOCALAPPDATA%\Roblox\logs. It compares account IDs in memory. Only event types, times and Windows process and window identifiers reach the Logs tab. LuneStack saves no copy of the feed and uploads nothing.

Keep raw logs private. Hide personal nicknames before sharing screenshots.
