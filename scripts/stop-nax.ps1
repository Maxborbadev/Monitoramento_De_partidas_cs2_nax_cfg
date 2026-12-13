$ErrorActionPreference = 'Stop'
$projectRoot = Split-Path -Parent $PSScriptRoot
. (Join-Path $PSScriptRoot 'windows-common.ps1')
$port = Get-NaxProjectPort -ProjectRoot $projectRoot

foreach ($listener in (Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue | Select-Object -Unique OwningProcess)) {
    $process = Get-CimInstance Win32_Process -Filter "ProcessId = $($listener.OwningProcess)" -ErrorAction SilentlyContinue
    if ($process.Name -eq 'node.exe' -and $process.CommandLine -match 'bridge/server\.js') {
        Stop-Process -Id $process.ProcessId -ErrorAction SilentlyContinue
        Write-Output 'Bridge do Centro de Comando NAX-CS2 encerrado.'
        exit 0
    }
}
Write-Output 'O bridge do NAX-CS2 já está parado.'
