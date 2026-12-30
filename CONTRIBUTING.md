# Contributing to LuneStack

Bug reports, documentation fixes and focused code changes are welcome. Before opening a feature PR, describe the problem and how a Windows user would reproduce it. Use [private reporting](SECURITY.md) for security issues.

## Local setup

Follow [Building and testing](docs/wiki/Building-and-testing.md) for the Windows toolchain. Fork the repository, create a branch from `main` and keep each change small enough to review. Run these checks from the repository root.

```powershell
npm ci
.\build.ps1
.\test.ps1 -Screens
cargo fmt --manifest-path src-tauri/Cargo.toml --check
```

Run the optional smoke test after changing native controls. It launches a real dashboard. Review regenerated screenshots and include only intentional changes. Use fictional data. Never submit account folders, credentials, browser logs, private game links or screenshots of signed-in sessions.

## Pull requests

- Describe the user-visible change, how you tested it and what remains unverified. Keep tests with the behavior they cover.
- Update the [wiki](docs/wiki/Home.md) and relevant diagrams. For UI changes, include a desktop and compact preview.
- Preserve existing labels and profile folders. Keep sign-in on Roblox and the dashboard free of account secrets. Check the [trust boundaries](docs/ARCHITECTURE.md) before adding native commands.
- All changes to `main` go through pull requests. The repository owner handles merges.

By contributing you agree to license your contribution under the [MIT license](LICENSE). Include attribution and license terms for any added third-party material.
