# Step 3: voice + the program's own signal (ducked under the voice) + picture parts -> one MP4.
param([string]$Work, [string]$Out)
$ErrorActionPreference = 'Stop'
$inv = [Globalization.CultureInfo]::InvariantCulture
$z = [IO.File]::ReadAllText("$Work\zaman.json", [Text.Encoding]::UTF8) | ConvertFrom-Json
$ids = $z.T.PSObject.Properties | Sort-Object { [double]$_.Value }
$in = @(); $f = ''; $mix = ''; $i = 0
foreach ($p in $ids) {
  $in += '-i', "$Work\ses\$($p.Name).wav"
  $f += "[$i]adelay=$([int]([double]$p.Value * 1000)):all=1[v$i];"; $mix += "[v$i]"; $i++
}
$in += '-f', 's16le', '-ar', '48000', '-ac', '1', '-i', "$Work\A.pcm", '-f', 's16le', '-ar', '48000', '-ac', '1', '-i', "$Work\B.pcm"
$a = (-[double]$z.ses.A).ToString($inv); $b = [int]([double]$z.ses.B * 1000); $end = ([double]$z.son).ToString($inv); $n = $ids.Count
$f += "${mix}amix=inputs=${n}:normalize=0,apad=whole_dur=$end,asplit[voice][key];"
$f += "[$i]atrim=start=$a,asetpts=PTS-STARTPTS,afade=t=in:d=0.6[sa];[$($i + 1)]adelay=${b}:all=1[sb];"
$f += "[sa][sb]amix=inputs=2:normalize=0,volume=-13dB,lowpass=f=3200,apad=whole_dur=$end[sig];"
$f += "[sig][key]sidechaincompress=threshold=0.02:ratio=5:attack=40:release=500[bed];"
$f += "[voice][bed]amix=inputs=2:normalize=0,atrim=end=$end,loudnorm=I=-16:TP=-1.5:LRA=11,aresample=48000,pan=stereo|c0=c0|c1=c0[out]"
ffmpeg -y -loglevel error @in -filter_complex $f -map '[out]' -c:a pcm_s16le "$Work\ses.wav"
if ($LASTEXITCODE) { throw 'audio mix failed' }
$parts = Get-ChildItem $Work -Filter 'parca*.mp4' | Sort-Object Name | ForEach-Object { "file '$($_.FullName -replace '\\','/')'" }
[IO.File]::WriteAllLines("$Work\liste.txt", $parts)
ffmpeg -y -loglevel error -f concat -safe 0 -i "$Work\liste.txt" -i "$Work\ses.wav" -map 0:v -map 1:a -c:v copy -c:a aac -b:a 192k -movflags +faststart -metadata title="TATEKS" $Out
if ($LASTEXITCODE) { throw 'mux failed' }
