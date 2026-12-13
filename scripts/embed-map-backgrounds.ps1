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
[System.IO.File]::WriteAllText($htmlPath, [string]::Join("`r`n", $lines), [System.Text.UTF8Encoding]::new($false))
Write-Output "Imagens incorporadas ao HTML: $($images.Count) mapas."
