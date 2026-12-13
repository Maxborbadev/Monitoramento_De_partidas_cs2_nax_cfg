$ErrorActionPreference = 'Stop'

$projectRoot = Split-Path -Parent $PSScriptRoot
$envPath = Join-Path $projectRoot '.env'
$exampleEnvPath = Join-Path $projectRoot '.env.example'
$configPath = Join-Path $projectRoot 'config/gamestate_integration_nax.cfg'
$configExamplePath = Join-Path $projectRoot 'config/gamestate_integration_nax.cfg.example'

if (-not (Test-Path -LiteralPath $envPath)) {
    Copy-Item -LiteralPath $exampleEnvPath -Destination $envPath
}

$envLines = @(Get-Content -LiteralPath $envPath)
$tokenLineIndex = -1
for ($index = 0; $index -lt $envLines.Count; $index++) {
    if ($envLines[$index] -match '^NAX_GSI_TOKEN=') {
        $tokenLineIndex = $index
        break
    }
}

$token = if ($tokenLineIndex -ge 0) { $envLines[$tokenLineIndex] -replace '^NAX_GSI_TOKEN=', '' } else { '' }
if ($token -notmatch '^[a-fA-F0-9]{64}$') {
    $random = [Security.Cryptography.RandomNumberGenerator]::Create()
    $bytes = New-Object byte[] 32
    $random.GetBytes($bytes)
    $random.Dispose()
    $token = [BitConverter]::ToString($bytes).Replace('-', '').ToLowerInvariant()

    if ($tokenLineIndex -ge 0) {
        $envLines[$tokenLineIndex] = "NAX_GSI_TOKEN=$token"
    } else {
        $envLines += "NAX_GSI_TOKEN=$token"
    }
    Set-Content -LiteralPath $envPath -Value $envLines -Encoding ascii
}

$config = Get-Content -LiteralPath $configExamplePath -Raw
$config = $config.Replace('REPLACE_WITH_NAX_GSI_TOKEN', $token)
Set-Content -LiteralPath $configPath -Value $config -Encoding ascii

Write-Output 'GSI token synchronized in .env and the game configuration.'
Write-Output "Configuration generated: $configPath"
Write-Output 'Copy this file to the Counter-Strike 2 installation game\csgo\cfg folder.'
