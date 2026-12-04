# Draws extension/icons/{16,32,48,128}.png: a gauge ring on a violet tile.
# Windows PowerShell 5.1:  powershell -File scripts/make-icons.ps1
Add-Type -AssemblyName System.Drawing
$out = Join-Path $PSScriptRoot '..\extension\icons'
New-Item -ItemType Directory -Force $out | Out-Null

foreach ($size in 16, 32, 48, 128) {
  $bmp = New-Object System.Drawing.Bitmap $size, $size
  $g = [System.Drawing.Graphics]::FromImage($bmp)
  $g.SmoothingMode = 'AntiAlias'
  $g.Clear([System.Drawing.Color]::Transparent)

  $r = [single]($size * 0.22)
  $path = New-Object System.Drawing.Drawing2D.GraphicsPath
  $w = [single]($size - 1)
  $path.AddArc(0, 0, $r * 2, $r * 2, 180, 90)
  $path.AddArc($w - $r * 2, 0, $r * 2, $r * 2, 270, 90)
  $path.AddArc($w - $r * 2, $w - $r * 2, $r * 2, $r * 2, 0, 90)
  $path.AddArc(0, $w - $r * 2, $r * 2, $r * 2, 90, 90)
  $path.CloseFigure()
  $rect = New-Object System.Drawing.RectangleF 0, 0, $size, $size
  $bg = New-Object System.Drawing.Drawing2D.LinearGradientBrush $rect, ([System.Drawing.Color]::FromArgb(255, 91, 33, 182)), ([System.Drawing.Color]::FromArgb(255, 219, 39, 119)), 45
  $g.FillPath($bg, $path)

  $stroke = [single]([Math]::Max(2, $size * 0.13))
  $pad = [single]($size * 0.2 + $stroke / 2)
  $d = [single]($size - 2 * $pad)
  $track = New-Object System.Drawing.Pen ([System.Drawing.Color]::FromArgb(90, 255, 255, 255)), $stroke
  $track.StartCap = 'Round'; $track.EndCap = 'Round'
  $g.DrawArc($track, $pad, $pad, $d, $d, 135, 270)
  $fill = New-Object System.Drawing.Pen ([System.Drawing.Color]::White), $stroke
  $fill.StartCap = 'Round'; $fill.EndCap = 'Round'
  $g.DrawArc($fill, $pad, $pad, $d, $d, 135, 170)

  if ($size -ge 32) {
    $dot = [single]($size * 0.12)
    $g.FillEllipse([System.Drawing.Brushes]::White, ($size - $dot) / 2, ($size - $dot) / 2 + $size * 0.08, $dot, $dot)
  }
  $g.Dispose()
  $bmp.Save((Join-Path $out "$size.png"), [System.Drawing.Imaging.ImageFormat]::Png)
  $bmp.Dispose()
  "wrote $size.png"
}
