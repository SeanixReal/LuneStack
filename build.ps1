param([switch]$TestLocks)
$ErrorActionPreference = 'Stop'
Push-Location $PSScriptRoot
try {
    $flags = @()
    $out = 'OfflineMulti.exe'
    if ($TestLocks) { $flags += '-DTEST_LOCKS'; $out = 'TestLocks.exe' }
    windres ui.rc -O coff -o ui.o
    if ($LASTEXITCODE) { throw 'Resource compilation failed' }
    gcc @flags -Wall -Wextra -Werror -Os -nostdlib -mwindows -s '-Wl,--entry,entry,--nxcompat,--dynamicbase,--high-entropy-va,--no-insert-timestamp' main.c ui.o -luser32 -lkernel32 -o $out
    if ($LASTEXITCODE) { throw 'Compilation failed' }
    Remove-Item -LiteralPath ui.o
    Get-FileHash $out
} finally { Pop-Location }
