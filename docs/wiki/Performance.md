# Performance

![Performance settings](../performance.png)

## Background launch

Turn on **Automatically open Roblox** in Games, then **Background launch** in Performance. Both settings stay on this PC.

LuneStack opens the signed-in profile behind your other windows. Once Windows accepts the handoff and a new Roblox player stays open, LuneStack closes the launch browser. The saved sign-in stays in its profile. The queue checks the game join separately.

If the handoff takes more than 15 seconds, the browser comes forward for sign-in or manual Play. Close it yourself when done. Existing browser windows, Edge and pages opened through **Pages only** stay open.

## Background FPS on NVIDIA

Select **Open NVIDIA Control Panel**, then **Manage 3D settings → Program Settings**. Add or select **RobloxPlayerBeta.exe**. Set **Background Application Max Frame Rate** to **20 FPS** and click **Apply**. Choose **Off** to undo it.

[NVIDIA documents a range of 20 to 200 FPS](https://www.nvidia.com/content/Control-Panel-Help/vLatest/en-us/mergedProjects/nv3d/Manage_3D_Settings_%28Reference%29.htm). The driver applies the setting to background players using that program profile. LuneStack only opens the control panel. It does not change the driver profile, inject code or edit Roblox files.

[Wiki home](Home.md)
