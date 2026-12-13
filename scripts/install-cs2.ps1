$ErrorActionPreference = 'Stop'
$projectRoot = Split-Path -Parent $PSScriptRoot
. (Join-Path $PSScriptRoot 'windows-common.ps1')

try {
    $nodeCommand = Get-Command node -ErrorAction Stop
    $nodeVersion = [version](& $nodeCommand.Source -p 'process.versions.node')
    if ($nodeVersion -lt [version]'20.6.0') { throw "Node.js 20.6 ou superior é necessário. Versão encontrada: $nodeVersion" }

    & (Join-Path $PSScriptRoot 'setup-gsi.ps1') | Out-Null
    & $nodeCommand.Source (Join-Path $PSScriptRoot 'sync-phonebox-html.mjs')
    if ($LASTEXITCODE -ne 0) { throw 'Não foi possível sincronizar o painel no PhoneBox.' }
    $privateConfig = Join-Path $projectRoot 'config\gamestate_integration_nax.cfg'
    $gameConfigFolder = Find-NaxCs2ConfigFolder
    if ($gameConfigFolder) {
        Copy-Item -LiteralPath $privateConfig -Destination (Join-Path $gameConfigFolder 'gamestate_integration_nax.cfg') -Force
        Write-Output 'Configuração GSI instalada no CS2.'
    } else {
        Write-Warning 'Não encontrei a pasta do CS2. A configuração foi criada no projeto; siga a instalação manual no README.'
    }

    $startFile = Join-Path $projectRoot 'Iniciar-CS2.cmd'
    $desktop = [Environment]::GetFolderPath('Desktop')
    $shortcutPath = Join-Path $desktop 'Centro de Comando CS2.lnk'
    $oldShortcutPath = Join-Path $desktop 'Centro de Comando NAX-CS2.lnk'
    $shell = New-Object -ComObject WScript.Shell
    $shortcut = $shell.CreateShortcut($shortcutPath)
    $shortcut.TargetPath = $startFile
    $shortcut.WorkingDirectory = $projectRoot
    $shortcut.Description = 'Inicia o Centro de Comando CS2 em segundo plano.'
    $shortcut.IconLocation = "$env:SystemRoot\System32\shell32.dll,13"
    $shortcut.Save()
    if (Test-Path -LiteralPath $oldShortcutPath) { Remove-Item -LiteralPath $oldShortcutPath -Force }

    Write-Output "Atalho criado: $shortcutPath"
    Write-Output 'Instalação concluída. Abra o atalho da área de trabalho para iniciar o painel.'
    Write-Output 'O PhoneBox precisa estar instalado e conectado no PC e no celular.'
} catch {
    Write-Error $_
    exit 1
}
