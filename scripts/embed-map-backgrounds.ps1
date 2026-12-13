$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Drawing

$projectRoot = Split-Path -Parent $PSScriptRoot
$mapsPath = Join-Path $projectRoot 'phonebox/assests/maps'
$htmlPath = Join-Path $projectRoot 'phonebox/centro-de-comando-cs2.html'
if (-not (Test-Path -LiteralPath $mapsPath)) { throw "Pasta de mapas não encontrada: $mapsPath" }

$images = [ordered]@{}
Get-ChildItem -LiteralPath $mapsPath -File | Where-Object { $_.Extension -match '^\.(png|jpe?g)$' } | Sort-Object Name | ForEach-Object {
    $source = [System.Drawing.Image]::FromFile($_.FullName)
    $bitmap = $null
    $stream = $null
    try {
        $width = [Math]::Min(640, $source.Width)
        $height = [int][Math]::Round($source.Height * ($width / $source.Width))
        $bitmap = New-Object System.Drawing.Bitmap($width, $height)
        $graphics = [System.Drawing.Graphics]::FromImage($bitmap)
        try {
            $graphics.CompositingQuality = [System.Drawing.Drawing2D.CompositingQuality]::HighQuality
            $graphics.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
            $graphics.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::HighQuality
            $graphics.DrawImage($source, 0, 0, $width, $height)
        } finally { $graphics.Dispose() }

        $jpeg = [System.Drawing.Imaging.ImageCodecInfo]::GetImageEncoders() | Where-Object MimeType -eq 'image/jpeg' | Select-Object -First 1
        $parameters = New-Object System.Drawing.Imaging.EncoderParameters(1)
        $parameters.Param[0] = New-Object System.Drawing.Imaging.EncoderParameter([System.Drawing.Imaging.Encoder]::Quality, [long]68)
        $stream = New-Object System.IO.MemoryStream
        $bitmap.Save($stream, $jpeg, $parameters)
        $images[$_.BaseName.ToLowerInvariant()] = 'data:image/jpeg;base64,' + [Convert]::ToBase64String($stream.ToArray())
        $parameters.Dispose()
    } finally {
        if ($stream) { $stream.Dispose() }
        if ($bitmap) { $bitmap.Dispose() }
        $source.Dispose()
    }
}

if ($images.Count -eq 0) { throw "Nenhuma imagem PNG/JPG encontrada em $mapsPath" }
$json = ConvertTo-Json -InputObject $images -Compress -Depth 3
$html = [System.IO.File]::ReadAllText($htmlPath)
$lines = [System.Text.RegularExpressions.Regex]::Split($html, "`r?`n")
$index = -1
for ($i = 0; $i -lt $lines.Length; $i++) {
    if ($lines[$i] -match '^  const mapBackgrounds = .*; /\* MAP_BACKGROUND_DATA \*/$') { $index = $i; break }
}
if ($index -lt 0) { throw 'Linha reservada das imagens não encontrada no HTML.' }
$lines[$index] = "  const mapBackgrounds = $json; /* MAP_BACKGROUND_DATA */"
$equipmentPath = Join-Path $projectRoot 'phonebox/assests/equipment'
if (-not (Test-Path -LiteralPath $equipmentPath)) { throw "Pasta de ícones não encontrada: $equipmentPath" }
$weaponNames = @(
    'ak47','aug','awp','bayonet','bizon','c4','cz75a','deagle','decoy','elite','famas','fiveseven','flashbang',
    'g3sg1','galilar','glock','hegrenade','hkp2000','incgrenade','knife','knife_bowie','knife_butterfly','knife_canis',
    'knife_cord','knife_css','knife_falchion','knife_flip','knife_gut','knife_gypsy_jackknife','knife_karambit',
    'knife_kukri','knife_m9_bayonet','knife_outdoor','knife_push','knife_skeleton','knife_stiletto','knife_survival_bowie',
    'knife_t','knife_tactical','knife_twinblade','knife_ursus','knife_widowmaker','knifegg','m249','m4a1','m4a1_silencer',
    'm4a1_silencer_off','mac10','mag7','molotov','mp5sd','mp7','mp9','negev','nova','p2000','p250','p90','revolver',
    'sawedoff','scar20','sg556','smokegrenade','ssg08','taser','tec9','ump45','usp_silencer','usp_silencer_off','xm1014'
)
$equipmentIcons = [ordered]@{}
foreach ($weaponName in $weaponNames) {
    $iconPath = Join-Path $equipmentPath "$weaponName.svg"
    if (Test-Path -LiteralPath $iconPath) {
        $equipmentIcons[$weaponName] = 'data:image/svg+xml;base64,' + [Convert]::ToBase64String([System.IO.File]::ReadAllBytes($iconPath))
    }
}
$uiIconSources = [ordered]@{
    ct_logo = Join-Path $projectRoot 'phonebox/assests/images/icons/ui/ct_logo_1c.svg'
    t_logo = Join-Path $projectRoot 'phonebox/assests/images/icons/ui/t_logo_1c.svg'
    health = Join-Path $projectRoot 'phonebox/assests/images/icons/ui/health.svg'
    armor = Join-Path $projectRoot 'phonebox/assests/images/icons/equipment/armor.svg'
    headshot = Join-Path $projectRoot 'phonebox/assests/images/hud/teamcounter/killtype_headshot.svg'
}
foreach ($iconName in $uiIconSources.Keys) {
    $iconPath = $uiIconSources[$iconName]
    if (Test-Path -LiteralPath $iconPath) {
        $equipmentIcons[$iconName] = 'data:image/svg+xml;base64,' + [Convert]::ToBase64String([System.IO.File]::ReadAllBytes($iconPath))
    }
}
if ($equipmentIcons.Count -eq 0) { throw "Nenhum ícone de arma encontrado em $equipmentPath" }
$equipmentJson = ConvertTo-Json -InputObject $equipmentIcons -Compress -Depth 3
$iconIndex = -1
for ($i = 0; $i -lt $lines.Length; $i++) {
    if ($lines[$i] -match '^  const equipmentIcons = .*; /\* EQUIPMENT_ICON_DATA \*/$') { $iconIndex = $i; break }
}
if ($iconIndex -lt 0) { throw 'Linha reservada para os ícones de equipamento não encontrada no HTML.' }
$lines[$iconIndex] = "  const equipmentIcons = $equipmentJson; /* EQUIPMENT_ICON_DATA */"
$skinNamesPath = Join-Path $projectRoot 'phonebox/assests/skin_names.json'
if (-not (Test-Path -LiteralPath $skinNamesPath)) { throw "Mapa de nomes de skins não encontrado: $skinNamesPath" }
$skinNames = Get-Content -LiteralPath $skinNamesPath -Raw | ConvertFrom-Json
$skinNamesJson = ConvertTo-Json -InputObject $skinNames -Compress -Depth 3
$skinIndex = -1
for ($i = 0; $i -lt $lines.Length; $i++) {
    if ($lines[$i] -match '^  const skinNames = .*; /\* SKIN_NAME_DATA \*/$') { $skinIndex = $i; break }
}
if ($skinIndex -lt 0) { throw 'Linha reservada para os nomes de skins não encontrada no HTML.' }
$lines[$skinIndex] = "  const skinNames = $skinNamesJson; /* SKIN_NAME_DATA */"
[System.IO.File]::WriteAllText($htmlPath, [string]::Join("`r`n", $lines), [System.Text.UTF8Encoding]::new($false))
$skinNameCount = @($skinNames.PSObject.Properties).Count
Write-Output "Imagens incorporadas ao HTML: $($images.Count) mapas e $($equipmentIcons.Count) ícones; $skinNameCount nomes de skins adicionados."
