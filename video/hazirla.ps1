# Step 1: voice lines -> trimmed 48 kHz tracks, capture tool, timeline and the program's own sound.
param([string]$Work)
$ErrorActionPreference = 'Stop'
$here = $PSScriptRoot; $root = Split-Path $here
[void](New-Item -ItemType Directory -Force "$Work\ses")
& "$here\seslendir.ps1"
$lines = [IO.File]::ReadAllText("$here\metin.json", [Text.Encoding]::UTF8) | ConvertFrom-Json
$out = foreach ($l in $lines) {
  $in = (Get-ChildItem "$here\ses" -Filter "$($l.id).*" | Select-Object -First 1).FullName
  $o = "$Work\ses\$($l.id).wav"
  ffmpeg -y -loglevel error -i $in -af 'aresample=48000,silenceremove=start_periods=1:start_threshold=-50dB:start_silence=0.03,areverse,silenceremove=start_periods=1:start_threshold=-50dB:start_silence=0.12,areverse,highpass=f=70,equalizer=f=160:t=q:w=1:g=2,equalizer=f=3200:t=q:w=1.2:g=2,acompressor=threshold=-20dB:ratio=2.5:attack=8:release=120:makeup=1.5' -ac 1 -ar 48000 $o
  $d = [double]::Parse((ffprobe -v error -show_entries format=duration -of csv=p=0 $o), [Globalization.CultureInfo]::InvariantCulture)
  [pscustomobject]@{id = $l.id; yazi = $l.yazi; sn = [math]::Round($d, 3)}
}
[IO.File]::WriteAllText("$Work\satirlar.json", ($out | ConvertTo-Json -Compress), (New-Object Text.UTF8Encoding($false)))
& "$env:WINDIR\Microsoft.NET\Framework64\v4.0.30319\csc.exe" /nologo /optimize+ /codepage:65001 "/out:$Work\Cekim.exe" "$here\Cekim.cs"
& "$Work\Cekim.exe" bilgi "$root\TATEKS.html" "$here\sahne.js" "$Work\satirlar.json" $Work 47201
if ($LASTEXITCODE) { throw 'timeline failed' }
