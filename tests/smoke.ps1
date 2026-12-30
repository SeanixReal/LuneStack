param([string]$File=".\LuneStack.exe",[int]$Samples=15)
$ErrorActionPreference='Stop'
Add-Type -AssemblyName UIAutomationClient
Add-Type -AssemblyName UIAutomationTypes
$p=Start-Process -FilePath (Resolve-Path $File) -WindowStyle Hidden -PassThru
try {
    $seen=@()
    $ids=@($p.Id)
    for ($i=0;$i -lt $Samples;$i++) {
        Start-Sleep -Milliseconds 850
        $p.Refresh()
        if ($p.HasExited) { throw "The application exited early." }
        $web=Get-CimInstance Win32_Process -Filter "Name='msedgewebview2.exe'" | Select-Object ProcessId,ParentProcessId
        foreach ($level in 1..3) { $ids+=@($web | Where-Object {$_.ParentProcessId -in $ids -and $_.ProcessId -notin $ids} | Select-Object -ExpandProperty ProcessId) }
        $seen+=@(Get-NetTCPConnection | Where-Object {$_.OwningProcess -in $ids -and $_.State -notin @('Bound','Listen') -and $_.RemoteAddress -notin @('::1','127.0.0.1')})
        $seen+=@(Get-NetUDPEndpoint | Where-Object {$_.OwningProcess -in $ids -and $_.LocalAddress -notin @('::1','127.0.0.1')})
    }
    if (!$p.Responding -or $p.MainWindowHandle -eq [IntPtr]::Zero) { throw 'No responsive dashboard window' }
    # WebView2 may only start exposing descendants after the first UIA query.
    $ready=$false
    for ($attempt=0; $attempt -lt 30; $attempt++) {
        $p.Refresh()
        if ($p.HasExited) { throw 'Dashboard exited while checking controls.' }
        $root=[Windows.Automation.AutomationElement]::FromHandle($p.MainWindowHandle)
        $nodes=$root.FindAll([Windows.Automation.TreeScope]::Descendants,[Windows.Automation.Condition]::TrueCondition)
        $names=$nodes | ForEach-Object {$_.Current.Name}
        if ('Retry' -in $names) { throw 'Dashboard reported a local IPC error.' }
        if ('Tile all' -in $names -and 'Close all' -in $names -and 'Start' -in $names -and 'Recover' -in $names) {
            $ready=$true
            break
        }
        Start-Sleep -Milliseconds 400
    }
    if (!$ready) {throw 'Dashboard controls did not appear in the accessibility tree.'}
    "Dashboard ready. Checked $($ids.Count) process IDs over $Samples samples. Non-loopback TCP or UDP observations: $($seen.Count)"
    $seen | Group-Object OwningProcess,RemoteAddress,RemotePort | Select-Object Name,Count
} finally {
    if (!$p.HasExited) { [void]$p.CloseMainWindow(); [void]$p.WaitForExit(2500) }
}
