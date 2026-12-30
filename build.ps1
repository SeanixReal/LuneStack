param([switch]$Test,[string]$OutFile)
$ErrorActionPreference = 'Stop'
Push-Location $PSScriptRoot
try {
    $framework = "$env:WINDIR\Microsoft.NET\Framework64\v4.0.30319"
    $compiler = Join-Path $framework csc.exe
    $refs = 'WindowsBase','PresentationCore','PresentationFramework' | ForEach-Object { "/reference:$framework\WPF\$_.dll" }
    $options = @('/target:winexe')
    if ($Test) { $options = @('/target:exe','/define:TEST','app\Tests.cs'); $OutFile='Tests.exe' }
    elseif (!$OutFile) { $OutFile='OfflineMulti.exe' }
    $icon = Join-Path $PSScriptRoot "OfflineMulti.ico"
    & .\app\Icon.ps1 -Destination $icon
    & $compiler /nologo "/win32icon:$icon" /platform:x64 /optimize+ /warnaserror+ /reference:System.Xaml.dll @refs "/out:$OutFile" /resource:app\Main.xaml,Main.xaml @options app\Desktop.cs app\Dashboard.cs app\Accounts.cs app\Launcher.cs
    if ($LASTEXITCODE) { throw 'Compilation failed' }
    Get-FileHash $OutFile
} finally { if ($icon) { Remove-Item -LiteralPath $icon -ErrorAction SilentlyContinue }; Pop-Location }
