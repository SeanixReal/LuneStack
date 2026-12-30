# Launching games

1. In **Games**, save a public Roblox game URL or a numeric place ID. Invite parameters are discarded.
2. Use **Choose accounts** and tick the labels you want, then **Launch selected**. **Launch all** includes every saved label, even those hidden by filters.
3. For one profile, select its destination in **Accounts** and use the row’s **Launch** button. [Recover one or more sessions](Troubleshooting.md) from **Sessions**.
4. Check the names and destination before confirming. Using an account already in a game can interrupt it. Handle Roblox and Windows prompts yourself.

The queue uses [Roblox’s web launch link](https://create.roblox.com/docs/production/promotion/deeplinks). It waits for one new player process to keep a visible window across four polls before continuing. This cannot verify the account or game. Avoid starting other players during a batch.

## Automatically open Roblox

The switch in **Games** starts on. When you confirm a launch, each built-in profile can open Roblox Player once from the saved game’s launch page. Turn it off to use the browser’s usual permission prompt. LuneStack remembers this setting on your PC.

Edge and **Pages only** keep their own prompts. If the link changes or takes more than 90 seconds, you may still see **Open Roblox**. Sign-in and verification stay manual.

## Recover a group

Under **Sessions → Recover**, tick the affected profiles and choose the game. The optional close confirmation applies only to the listed window IDs. LuneStack requests a normal close and waits for those windows to disappear. If a player stays open or an unrelated window changes, review Sessions before retrying.

**Wait for my OK between launches** pauses after each new window except the last. Leave it off to run the batch automatically.

## Press-and-hold checks

Choose **Pause** on the queue while you complete Roblox’s own verification. The dashboard suspends its 90-second wait and holds the next profile. Already sent requests may still open. Choose **Resume** once you finish, or **Cancel queue** if the prompt keeps looping. Resuming waits for the existing launch, without sending another request. If no player appears, check the signed-in user before retrying. LuneStack never reads or solves challenges.

![Launch queue paused for manual verification](../verification.png)

If a previous player disappears, several appear together or no new window appears within 90 seconds, the queue stops. Cancelling skips pending requests and leaves already opened windows alone. If the link stops working, select the game and use **Pages only**, then press Play yourself.

[Wiki home](Home.md)
