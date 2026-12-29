# Step 2: renders the whole picture in parallel parts.
param([string]$Work, [int]$Parts = 4)
$ErrorActionPreference = 'Stop'
$here = $PSScriptRoot; $html = Join-Path (Split-Path $here) 'TATEKS.html'
$n = ([IO.File]::ReadAllText("$Work\zaman.json", [Text.Encoding]::UTF8) | ConvertFrom-Json).kare
Get-ChildItem $Work -Filter 'parca*.mp4' | Remove-Item -Confirm:$false
$run = for ($i = 0; $i -lt $Parts; $i++) {
  $a = [math]::Floor($n * $i / $Parts); $b = [math]::Floor($n * ($i + 1) / $Parts)
  Start-Process "$Work\Cekim.exe" "video `"$html`" `"$here\sahne.js`" `"$Work\satirlar.json`" `"$Work`" $(47240 + $i) $a $b `"$Work\parca$i.mp4`"" -PassThru -WindowStyle Hidden -RedirectStandardOutput "$Work\p$i.txt"
}
$run | Wait-Process
for ($i = 0; $i -lt $Parts; $i++) { Get-Content "$Work\p$i.txt" | Where-Object { $_ -match 'HATA' }; if (-not (Test-Path "$Work\parca$i.mp4")) { throw "part $i missing" } }