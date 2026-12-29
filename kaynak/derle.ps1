# Builds TATEKS.exe with the C# compiler that ships with Windows.
$ErrorActionPreference = 'Stop'
$here = $PSScriptRoot
$root = Split-Path $here
Add-Type -AssemblyName System.Drawing

function New-Face([int]$n) {
  $b = New-Object Drawing.Bitmap $n, $n
  $g = [Drawing.Graphics]::FromImage($b)
  $g.SmoothingMode = 'AntiAlias'
  $g.ScaleTransform($n / 64.0, $n / 64.0)
  $col = { param($h) New-Object Drawing.SolidBrush ([Drawing.ColorTranslator]::FromHtml($h)) }
  $round = { param($x, $y, $w, $h, $r)
    $p = New-Object Drawing.Drawing2D.GraphicsPath
    $p.AddArc($x, $y, $r, $r, 180, 90); $p.AddArc($x + $w - $r, $y, $r, $r, 270, 90)
    $p.AddArc($x + $w - $r, $y + $h - $r, $r, $r, 0, 90); $p.AddArc($x, $y + $h - $r, $r, $r, 90, 90)
    $p.CloseFigure(); , $p }
  $g.FillPath((& $col '#1c1816'), (& $round 1 5 62 54 14))
  $face = & $round 6 10 52 44 7
  $g.FillPath((& $col '#efe2bd'), $face)
  $g.SetClip($face)
  $ink = New-Object Drawing.Pen ([Drawing.ColorTranslator]::FromHtml('#1e1a15')), 3
  $red = New-Object Drawing.Pen ([Drawing.ColorTranslator]::FromHtml('#b4281e')), 5
  $g.DrawArc($ink, 8, 19, 48, 48, 222, 60)
  $g.DrawArc($red, 8, 19, 48, 48, 284, 34)
  $needle = New-Object Drawing.Pen ([Drawing.ColorTranslator]::FromHtml('#b4281e')), 3.4
  $g.DrawLine($needle, 32, 52, 43, 21)
  $g.FillEllipse((& $col '#1c1816'), 21, 44, 22, 22)
  $g.Dispose()
  $m = New-Object IO.MemoryStream
  $b.Save($m, [Drawing.Imaging.ImageFormat]::Png); $b.Dispose()
  , $m.ToArray()
}

$sizes = 16, 24, 32, 48, 64, 256
$png = foreach ($s in $sizes) { , (New-Face $s) }
$out = New-Object IO.MemoryStream
$w = New-Object IO.BinaryWriter $out
$w.Write([uint16]0); $w.Write([uint16]1); $w.Write([uint16]$sizes.Count)
$at = 6 + 16 * $sizes.Count
for ($i = 0; $i -lt $sizes.Count; $i++) {
  $d = [byte]($sizes[$i] % 256)
  $w.Write($d); $w.Write($d); $w.Write([uint16]0); $w.Write([uint16]1); $w.Write([uint16]32)
  $w.Write([uint32]$png[$i].Length); $w.Write([uint32]$at); $at += $png[$i].Length
}
foreach ($p in $png) { $w.Write([byte[]]$p) }
$ico = Join-Path $here 'simge.ico'
[IO.File]::WriteAllBytes($ico, $out.ToArray())

# Windows text recognition: metadata and facades that ship with Windows
$winrt = @('Foundation', 'Globalization', 'Graphics', 'Media', 'Storage' | ForEach-Object { "/r:$env:WINDIR\System32\WinMetadata\Windows.$_.winmd" })
$winrt += 'System.Runtime', 'System.Runtime.WindowsRuntime' | ForEach-Object {
  '/r:' + (Get-ChildItem "$env:WINDIR\Microsoft.NET\assembly\GAC_MSIL\$_" -Recurse -Filter "$_.dll" | Select-Object -First 1).FullName }

$exe = Join-Path $root 'TATEKS.exe'
& "$env:WINDIR\Microsoft.NET\Framework64\v4.0.30319\csc.exe" /nologo /target:winexe /optimize+ /codepage:65001 `
  "/out:$exe" "/win32icon:$ico" "/resource:$(Join-Path $root 'TATEKS.html'),sayfa.html" `
  /r:System.Windows.Forms.dll /r:System.Core.dll $winrt (Join-Path $here 'Baslatici.cs')
if ($LASTEXITCODE) { throw "csc $LASTEXITCODE" }
Get-Item $exe | Select-Object Name, Length
