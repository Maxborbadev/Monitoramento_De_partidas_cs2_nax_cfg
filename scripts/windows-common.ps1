function Get-NaxProjectPort {
    param([string]$ProjectRoot)
    $port = 3000
    $envFile = Join-Path $ProjectRoot '.env'
    if (Test-Path -LiteralPath $envFile) {
        $line = Get-Content -LiteralPath $envFile | Where-Object { $_ -match '^PORT=' } | Select-Object -First 1
        if ($line -and $line -match '^PORT=(\d+)$') { $port = [int]$Matches[1] }
    }
    return $port
}

function Get-NaxPhoneBoxUrl {
    param([string]$ProjectRoot)
    $url = 'http://127.0.0.1:8765'
    $envFile = Join-Path $ProjectRoot '.env'
    if (Test-Path -LiteralPath $envFile) {
        $line = Get-Content -LiteralPath $envFile | Where-Object { $_ -match '^PHONEBOX_URL=' } | Select-Object -First 1
        if ($line -and $line -match '^PHONEBOX_URL=(.+)$') { $url = $Matches[1].Trim() }
    }
    return $url
}

function Test-NaxTcpPort {
    param([int]$Port)
    $client = [System.Net.Sockets.TcpClient]::new()
    try {
        $pending = $client.BeginConnect('127.0.0.1', $Port, $null, $null)
        if (-not $pending.AsyncWaitHandle.WaitOne(500)) { return $false }
        $client.EndConnect($pending)
        return $true
    } catch {
        return $false
    } finally {
        $client.Dispose()
    }
}

function Find-NaxCs2ConfigFolder {
    $gameProcess = Get-Process -Name cs2 -ErrorAction SilentlyContinue | Select-Object -First 1
    if ($gameProcess -and $gameProcess.Path) {
        $gameFolder = Split-Path -Parent (Split-Path -Parent (Split-Path -Parent $gameProcess.Path))
        $configFolder = Join-Path $gameFolder 'csgo\cfg'
        if (Test-Path -LiteralPath $configFolder) { return $configFolder }
    }

    $libraries = [System.Collections.Generic.List[string]]::new()
    foreach ($registryPath in @('HKCU:\Software\Valve\Steam', 'HKLM:\Software\WOW6432Node\Valve\Steam')) {
        if (Test-Path -LiteralPath $registryPath) {
            $settings = Get-ItemProperty -LiteralPath $registryPath
            foreach ($property in @('SteamPath', 'InstallPath')) {
                if ($settings.$property -and -not $libraries.Contains($settings.$property)) { $libraries.Add($settings.$property) }
            }
        }
    }

    foreach ($steamRoot in @($libraries.ToArray())) {
        $vdfPath = Join-Path $steamRoot 'steamapps\libraryfolders.vdf'
        if (Test-Path -LiteralPath $vdfPath) {
            $vdf = Get-Content -LiteralPath $vdfPath -Raw
            foreach ($match in [regex]::Matches($vdf, '"path"\s+"([^"]+)"')) {
                $libraryPath = $match.Groups[1].Value.Replace('\\', '\')
                if (-not $libraries.Contains($libraryPath)) { $libraries.Add($libraryPath) }
            }
        }
    }

    foreach ($library in $libraries) {
        $candidate = Join-Path $library 'steamapps\common\Counter-Strike Global Offensive\game\csgo\cfg'
        if (Test-Path -LiteralPath $candidate) { return $candidate }
    }
    return $null
}

function Show-NaxMessage {
    param([string]$Message, [string]$Title = 'CENTRO DE COMANDO NAX-CS2', [string]$Icon = 'Information')
    Add-Type -AssemblyName System.Windows.Forms
    $messageIcon = [System.Windows.Forms.MessageBoxIcon]$Icon
    [void][System.Windows.Forms.MessageBox]::Show($Message, $Title, [System.Windows.Forms.MessageBoxButtons]::OK, $messageIcon)
}
