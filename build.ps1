$ErrorActionPreference="Stop"
Push-Location $PSScriptRoot
try {
    if (!(Test-Path "node_modules/.bin/vite.cmd")) {
        npm ci --no-audit --no-fund
        if ($LASTEXITCODE) {throw "Frontend dependency installation failed."}
    }
    npm run build
    if ($LASTEXITCODE) {throw "React build failed."}
    $hostTriple = (rustc -vV | Select-String '^host: ').Line.Substring(6)
    if ($hostTriple -notin @("x86_64-pc-windows-msvc","x86_64-pc-windows-gnu")) {throw "Use a Windows x64 Rust toolchain."}
    $env:CARGO_TARGET_DIR = Join-Path $PSScriptRoot 'src-tauri/target'
    cargo build --release --locked --manifest-path src-tauri/Cargo.toml
    if ($LASTEXITCODE) {throw "Tauri build failed."}
    $out=Join-Path $PSScriptRoot "release"
    New-Item -ItemType Directory -Force $out | Out-Null
    $items=@("OfflineMulti.exe","README.md","THIRD-PARTY.md")
    if ($hostTriple.EndsWith("gnu")) {
        $loader=Get-ChildItem src-tauri/target/release/build -Recurse -Filter WebView2Loader.dll | Where-Object { $_.Directory.Name -eq "x64" } | Sort-Object LastWriteTime -Descending | Select-Object -First 1
        if (!$loader -or (Get-AuthenticodeSignature -LiteralPath $loader.FullName).Status -ne "Valid") {throw "Missing or unverified Microsoft WebView2 loader."}
        Copy-Item -LiteralPath $loader.FullName -Destination $out
        $items+="WebView2Loader.dll"
    }
    Copy-Item src-tauri/target/release/offline-multi.exe "$out/OfflineMulti.exe"
    Copy-Item README.md,THIRD-PARTY.md -Destination $out
    Copy-Item -LiteralPath docs -Destination $out -Recurse -Force
    $items+="docs"
    $files=$items | ForEach-Object { Join-Path $out $_ }
    Compress-Archive -LiteralPath $files -DestinationPath "$out/OfflineMulti-Windows-x64.zip" -Force
    Get-FileHash "$out/OfflineMulti-Windows-x64.zip"
} finally { Pop-Location }
