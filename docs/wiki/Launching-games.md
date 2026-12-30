# Launching games

1. In **Games**, save a public Roblox game URL or a numeric place ID. Invite parameters are discarded.
2. Use **Choose accounts** and tick the labels you want, then **Launch selected**. **Launch all** includes every saved label, even those hidden by filters.
3. For one profile, select its destination in **Accounts** and use the row’s **Launch** button. [Recover a disconnected window](Troubleshooting.md) from **Sessions**.
4. Check the names and destination before confirming. Using an account already in a game can interrupt it. Handle Roblox and Windows prompts yourself.

The queue uses [Roblox’s web launch link](https://create.roblox.com/docs/production/promotion/deeplinks). It waits for one new player process to keep a visible window across four polls before continuing. This cannot verify the account or game. Avoid starting other players during a batch.

If a previous player disappears, several appear together or no new window appears within 90 seconds, the queue stops. Cancelling skips pending requests and leaves already opened windows alone. If the link stops working, select the game and use **Pages only**, then press Play yourself.

[Wiki home](Home.md)
