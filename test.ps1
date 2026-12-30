$ErrorActionPreference = 'Stop'
Push-Location $PSScriptRoot
try {
    .\build.ps1 -Test
    .\Tests.exe
    if ($LASTEXITCODE) { throw 'Tests failed' }
} finally {
    Remove-Item -LiteralPath Tests.exe -ErrorAction SilentlyContinue
    Pop-Location
}
