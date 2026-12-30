# Building and testing

Use a Windows x64 machine with PowerShell 7, Node.js 24, npm, WebView2 and stable Rust. For MSVC install Visual Studio C++ Build Tools and the Windows SDK. The GNU toolchain needs MinGW-w64 GCC and windres. The build fetches dependencies on first use. A global Tauri CLI is unnecessary.

```powershell
npm ci
.\build.ps1
.\test.ps1 -Screens
.\test.ps1 -Smoke
```

Build first so Tauri can embed `dist`. Find the portable executable and ZIP under `release`. The GNU build checks the Microsoft loader signature before packaging it. Use `Get-FileHash .\release\LuneStack-Windows-x64.zip` to calculate SHA-256.

The unit tests use temporary records and isolated lock names. The detection test counts existing player windows. **Screens** requires Edge, renders the compiled frontend using synthetic profiles and regenerates the screenshots in docs. **Smoke** opens a packaged dashboard, checks controls and samples process network endpoints before closing the test dashboard. It does not sign in or launch games. Network sampling cannot prove absence of traffic.

[Wiki home](Home.md)
