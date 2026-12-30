param([switch]$Screens, [switch]$Smoke)
$ErrorActionPreference="Stop"
Push-Location $PSScriptRoot
try {
    npm test
    if ($LASTEXITCODE) {throw "Frontend tests failed"}
    cargo test --manifest-path src-tauri/Cargo.toml --locked --release -- --nocapture
    if ($LASTEXITCODE) {throw "Rust tests failed"}
    if ($Screens) {
        npm run screens
        if ($LASTEXITCODE) {throw "Dashboard preview tests failed"}
    }
    if ($Smoke) { .\tests\smoke.ps1 -File .\release\OfflineMulti.exe }
} finally { Pop-Location }
