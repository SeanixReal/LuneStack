$ErrorActionPreference = 'Stop'
Push-Location $PSScriptRoot
try {
    windres ui.rc -O coff -o test-ui.o
    if ($LASTEXITCODE) { throw 'Resources failed' }
    gcc -Wall -Werror tests.c test-ui.o -o tests.exe
    if ($LASTEXITCODE) { throw 'Build failed' }
    .\tests.exe
    if ($LASTEXITCODE) { throw 'Tests failed' }
} finally {
    Remove-Item -LiteralPath tests.exe,test-ui.o -ErrorAction SilentlyContinue
    Pop-Location
}
