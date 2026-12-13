$ErrorActionPreference = 'Stop'
$projectRoot = Split-Path -Parent $PSScriptRoot
. (Join-Path $PSScriptRoot 'windows-common.ps1')

try {
    $nodeCommand = Get-Command node -ErrorAction Stop
    $nodeVersion = [version](& $nodeCommand.Source -p 'process.versions.node')
    if ($nodeVersion -lt [version]'20.6.0') { throw "Instale Node.js 20.6 ou superior. Versão encontrada: $nodeVersion" }
    if (-not (Test-Path -LiteralPath (Join-Path $projectRoot '.env'))) { throw 'Execute Instalar-NAX-CS2.cmd uma vez antes de iniciar.' }
    if (-not (Test-Path -LiteralPath (Join-Path $projectRoot 'config\gamestate_integration_nax.cfg'))) { throw 'Execute Instalar-NAX-CS2.cmd uma vez antes de iniciar.' }

    $port = Get-NaxProjectPort -ProjectRoot $projectRoot
    $healthUrl = "http://127.0.0.1:$port/health"
    $bridgeAlreadyRunning = $false
    try {
        $health = Invoke-RestMethod -Uri $healthUrl -TimeoutSec 2
        if ($health.status -eq 'ok' -and $health.service -eq 'Centro de Comando NAX-CS2') { $bridgeAlreadyRunning = $true }
    } catch { }

    $phoneBoxUrl = Get-NaxPhoneBoxUrl -ProjectRoot $projectRoot
    $phoneBoxPort = ([uri]$phoneBoxUrl).Port
    if (-not (Test-NaxTcpPort -Port $phoneBoxPort)) {
        $phoneBoxAgent = Join-Path $env:LOCALAPPDATA 'PhoneBox\app\PhoneBoxAgent.exe'
        if ((Test-Path -LiteralPath $phoneBoxAgent) -and -not (Get-Process -Name PhoneBoxAgent -ErrorAction SilentlyContinue)) {
            Start-Process -FilePath $phoneBoxAgent -WindowStyle Hidden | Out-Null
            for ($attempt = 0; $attempt -lt 20 -and -not (Test-NaxTcpPort -Port $phoneBoxPort); $attempt++) { Start-Sleep -Milliseconds 500 }
        }
    }

    if ($bridgeAlreadyRunning) { return }

    $logs = Join-Path $projectRoot 'logs'
    New-Item -ItemType Directory -Path $logs -Force | Out-Null
    $outLog = Join-Path $logs 'nax-output.log'
    $errorLog = Join-Path $logs 'nax-error.log'
    $server = Start-Process -FilePath $nodeCommand.Source -ArgumentList @('--env-file=.env', 'bridge/server.js') `
        -WorkingDirectory $projectRoot -WindowStyle Hidden -RedirectStandardOutput $outLog `
        -RedirectStandardError $errorLog -PassThru

    $healthy = $false
    for ($attempt = 0; $attempt -lt 20; $attempt++) {
        Start-Sleep -Milliseconds 500
        try {
            $health = Invoke-RestMethod -Uri $healthUrl -TimeoutSec 2
            if ($health.status -eq 'ok' -and $health.service -eq 'Centro de Comando NAX-CS2') { $healthy = $true; break }
        } catch { }
    }
    if (-not $healthy) {
        if (-not $server.HasExited) { Stop-Process -Id $server.Id -Force -ErrorAction SilentlyContinue }
        throw "O bridge não iniciou. Veja logs\nax-error.log. A porta $port pode estar ocupada."
    }

    if (-not (Test-NaxTcpPort -Port $phoneBoxPort)) {
        Show-NaxMessage "O bridge iniciou, mas o PhoneBox não respondeu em $phoneBoxUrl. Abra o PhoneBox Agent no computador e confira a conexão do celular." -Icon Warning
    }
} catch {
    Show-NaxMessage $_.Exception.Message -Icon Error
}
