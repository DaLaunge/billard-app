# Veroeffentlicht die signierte Android-APK als GitHub-Release (fuer Obtainium und den Direkt-Download).
#
# Voraussetzungen: `bubblewrap build` ist in android/ gelaufen (erzeugt app-release-signed.apk),
# die GitHub-CLI `gh` ist angemeldet.
#
# Aufruf (im Projektordner):
#   powershell -ExecutionPolicy Bypass -File scripts/releaseApk.ps1
#   powershell -ExecutionPolicy Bypass -File scripts/releaseApk.ps1 -Notes "Neues Symbol"
#
# Der Tag heisst android-v<appVersionCode> und kommt aus android/twa-manifest.json - vor jeder neuen
# APK dort appVersionCode erhoehen. Die Datei heisst IMMER break-and-rank.apk, damit der feste Link
#   https://github.com/DaLaunge/billard-app/releases/latest/download/break-and-rank.apk
# stets auf die neueste APK zeigt (die Download-Seite public/android.html benutzt ihn).

param([string]$Notes = "")

$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $PSScriptRoot
$twa = Get-Content (Join-Path $root "android/twa-manifest.json") -Raw | ConvertFrom-Json
$code = $twa.appVersionCode
$name = $twa.appVersionName
$tag = "android-v$code"
$src = Join-Path $root "android/app-release-signed.apk"
if (-not (Test-Path $src)) { throw "android/app-release-signed.apk fehlt - zuerst in android/ 'bubblewrap build' ausfuehren." }

# Schon veroeffentlicht? Dann wurde appVersionCode vergessen.
gh release view $tag -R DaLaunge/billard-app *> $null
if ($LASTEXITCODE -eq 0) { throw "Release $tag gibt es schon - appVersionCode in android/twa-manifest.json erhoehen und neu bauen." }

$tmp = Join-Path ([IO.Path]::GetTempPath()) "break-and-rank.apk"
Copy-Item $src $tmp -Force

$body = "Android-App Break & Rank (Huelle $name, Build $code).`n`n" +
  "Installieren: APK herunterladen und oeffnen, oder in Obtainium dieses Repo hinzufuegen - dann kommen Updates automatisch.`n" +
  "Die App-Inhalte aktualisieren sich wie die Web-App von selbst; eine neue APK gibt es nur, wenn sich die Huelle aendert."
if ($Notes) { $body += "`n`nNeu: $Notes" }

gh release create $tag $tmp -R DaLaunge/billard-app --title "Android $name (Build $code)" --notes $body --latest
Remove-Item $tmp
Write-Host "Veroeffentlicht: https://github.com/DaLaunge/billard-app/releases/tag/$tag"
