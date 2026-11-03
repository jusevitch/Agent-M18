# Native Windows label worker. Plain stdin JSON only; no markup or evaluated label text.
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Drawing
[Console]::InputEncoding = New-Object System.Text.UTF8Encoding($false, $true)
[Console]::OutputEncoding = New-Object System.Text.UTF8Encoding($false)
$raw = [Console]::In.ReadToEnd()
if ([Text.Encoding]::UTF8.GetByteCount($raw) -gt 150000) { throw 'Input limit' }
$labels = @(ConvertFrom-Json -InputObject $raw)
if ($labels.Count -gt 15) { throw 'Batch limit' }
$font = New-Object Drawing.Font('Segoe UI', 10, [Drawing.FontStyle]::Bold, [Drawing.GraphicsUnit]::Pixel)
$format = [Drawing.StringFormat]::GenericTypographic.Clone()
$format.FormatFlags = $format.FormatFlags -bor [Drawing.StringFormatFlags]::MeasureTrailingSpaces -bor [Drawing.StringFormatFlags]::NoWrap
$format.Trimming = [Drawing.StringTrimming]::None
$utf8 = New-Object Text.UTF8Encoding($false, $true)
$results = @()
foreach ($label in $labels) {
  $bitmap = $null; $graphics = $null; $stream = $null
  try {
    if ($label -isnot [string] -or $label -match '[\x00-\x08\x0b\x0c\x0e-\x1f]') { throw 'invalid-label' }
    try { $bytes = $utf8.GetByteCount($label) } catch { throw 'invalid-label' }
    if ($bytes -gt 8192) { throw 'label-too-long' }
    $text = $label -replace '[\r\n\t]', ' '
    $bitmap = New-Object Drawing.Bitmap(1, 1)
    $graphics = [Drawing.Graphics]::FromImage($bitmap)
    $graphics.TextRenderingHint = [Drawing.Text.TextRenderingHint]::AntiAlias
    $size = $graphics.MeasureString($text, $font, [Drawing.PointF]::Empty, $format)
    # A 2px inset retains glyph overhang; the same typographic format draws the strip.
    $width = [Math]::Max(1, [Math]::Ceiling($size.Width) + 4)
    $height = [Math]::Max(1, [Math]::Ceiling($size.Height) + 2)
    if ($width -gt 32768 -or $height -gt 32) { throw 'label-raster-limit' }
    $scale = [Math]::Min(1, 15 / $height)
    $finalWidth = [int][Math]::Ceiling($width * $scale)
    $finalHeight = [int][Math]::Ceiling($height * $scale)
    $graphics.Dispose(); $bitmap.Dispose()
    $bitmap = New-Object Drawing.Bitmap($finalWidth, $finalHeight, [Drawing.Imaging.PixelFormat]::Format32bppArgb)
    $graphics = [Drawing.Graphics]::FromImage($bitmap)
    $graphics.Clear([Drawing.Color]::Transparent)
    $graphics.TextRenderingHint = [Drawing.Text.TextRenderingHint]::AntiAlias
    $graphics.ScaleTransform($scale, $scale)
    $graphics.DrawString($text, $font, [Drawing.Brushes]::White, [Drawing.PointF]::new(2, 1), $format)
    $stream = New-Object IO.MemoryStream
    $bitmap.Save($stream, [Drawing.Imaging.ImageFormat]::Png)
    if ($stream.Length -gt 16384) { throw 'label-raster-limit' }
    $results += @{label=$label; width=$finalWidth; height=$finalHeight; png=[Convert]::ToBase64String($stream.ToArray())}
  } catch {
    $reason = $_.Exception.Message
    if ($reason -notin @('invalid-label','label-too-long','label-raster-limit')) { throw }
    $results += @{label=$label; error=$reason}
  } finally {
    if ($graphics) { $graphics.Dispose() }; if ($bitmap) { $bitmap.Dispose() }; if ($stream) { $stream.Dispose() }
  }
}
$font.Dispose(); $format.Dispose()
[Console]::Out.Write((ConvertTo-Json -InputObject @($results) -Depth 4 -Compress))
