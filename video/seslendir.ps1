# Speaks metin.json with the Turkish male voice installed in Windows, one WAV per line in ses\.
# A line whose WAV or MP3 is already in ses\ is kept, so another voice can be dropped in.
$ErrorActionPreference = 'Stop'
$here = $PSScriptRoot
$dir = Join-Path $here 'ses'
[void](New-Item -ItemType Directory -Force $dir)
Add-Type -AssemblyName System.Runtime.WindowsRuntime
[void][Windows.Media.SpeechSynthesis.SpeechSynthesizer, Windows.Media.SpeechSynthesis, ContentType = WindowsRuntime]
$asTask = [System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object {
  $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation`1' } | Select-Object -First 1
$tts = New-Object Windows.Media.SpeechSynthesis.SpeechSynthesizer
$voice = [Windows.Media.SpeechSynthesis.SpeechSynthesizer]::AllVoices | Where-Object { $_.Language -eq 'tr-TR' -and $_.Gender -eq 'Male' } | Select-Object -First 1
if (-not $voice) { throw 'Turkish male voice is not installed' }
$tts.Voice = $voice
$lines = [IO.File]::ReadAllText((Join-Path $here 'metin.json'), [Text.Encoding]::UTF8) | ConvertFrom-Json
foreach ($l in $lines) {
  if (Get-ChildItem $dir -Filter "$($l.id).*") { continue }
  $text = [Security.SecurityElement]::Escape($l.soyle)
  $ssml = "<speak version='1.0' xmlns='http://www.w3.org/2001/10/synthesis' xml:lang='tr-TR'><prosody rate='0.94'>$text</prosody></speak>"
  $task = $asTask.MakeGenericMethod([Windows.Media.SpeechSynthesis.SpeechSynthesisStream]).Invoke($null, @($tts.SynthesizeSsmlToStreamAsync($ssml)))
  $task.Wait()
  $in = [System.IO.WindowsRuntimeStreamExtensions]::AsStreamForRead($task.Result)
  $out = [IO.File]::Create((Join-Path $dir "$($l.id).wav"))
  $in.CopyTo($out); $out.Close(); $in.Close()
}
