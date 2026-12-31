# Launching games

1. In **Games**, save a public Roblox game URL or a numeric place ID. Invite parameters are discarded.
2. Use **Choose accounts** and tick the labels you want, then **Launch selected**. **Launch all** includes every saved label, even those hidden by filters.
3. For one profile, select its destination in **Accounts** and use the row’s **Launch** button. [Recover one or more sessions](Troubleshooting.md) from **Sessions**.
4. Check the names and destination before confirming. Using an account already in a game can interrupt it. Handle Roblox and Windows prompts yourself.

## Checking game joins

**Launch next after Roblox logs a game join** starts checked for each batch. LuneStack waits for the requested game to connect before launching the next profile. A new window, Roblox Home or a CAPTCHA alone won’t advance the queue. Complete verification yourself. If you land on Home, check the username before starting the saved game.

![Waiting for a game join](../joining.png)

If the game is running but the queue is waiting, choose **Check manually**. After about two minutes of checks, LuneStack also offers manual confirmation. Verify the username in-game before clicking **In game · Launch next**. Cancel if the account is wrong. Uncheck the option before launch to skip log checks for the whole batch.

The check runs between launches. It stops the queue if it detects a duplicate user on the new player or a different place. It cannot match nicknames to Roblox usernames or detect later account switches.

## Automatically open Roblox

The switch in **Games** starts on. When you confirm a launch, LuneStack presses the website’s Play button once in each built-in profile. With the switch off or in Edge, press Play yourself. LuneStack remembers this setting on your PC.

If the button is unavailable or has changed, use **Pages only** and press Play yourself. Edge keeps its own prompts. Sign-in and verification stay manual.

## Recover a group

Under **Sessions → Recover**, tick the affected profiles and choose the game. The optional close confirmation applies only to the listed window IDs. LuneStack requests a normal close and waits for those windows to disappear. If a player stays open or an unrelated window changes, review Sessions before retrying.

Recovery uses the same join checks as a normal launch.

## Press-and-hold checks

Choose **Pause** on the queue while you complete Roblox’s own verification. The dashboard suspends its 90-second wait and holds the next profile. Already sent requests may still open. Choose **Resume** once you finish, or **Cancel queue** if the prompt keeps looping. Resuming waits for the existing launch, without sending another request. If no player appears, check the signed-in user before retrying. LuneStack never reads or solves challenges.

![Launch queue paused for manual verification](../verification.png)

If a previous player disappears, several appear together or no new window appears within 90 seconds, the queue stops. Cancelling skips pending requests and leaves already opened windows alone. If the link stops working, select the game and use **Pages only**, then press Play yourself.

[Wiki home](Home.md)
