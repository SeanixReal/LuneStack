# Security policy

Security fixes target the latest release. Use [GitHub private vulnerability reporting](https://github.com/SeanixReal/LuneStack/security/advisories/new) to contact the maintainer. Avoid public issues for security reports.

Include the app version, Windows version, browser choice, expected behavior and minimal steps using a disposable test profile. Explain the impact without including live account details. Never send passwords, cookies, verification codes, private server URLs, browser storage, raw network recordings or memory dumps.

If you suspect session exposure, review signed-in devices and sign out of unfamiliar sessions on Roblox. **Forget** removes a local shortcut and does not revoke access. See [Accounts and privacy](docs/wiki/Accounts-and-privacy.md).

Release ZIPs contain an unsigned Windows executable. Verify the SHA-256 from the release before opening the app. The GNU build also includes a Microsoft-signed WebView2 loader.
