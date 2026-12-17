# Baut das eigene F-Droid-Verzeichnis (https://billard-app.vercel.app/fdroid/repo) aus der signierten APK
# und legt es nach public/fdroid/repo, von wo es mit dem naechsten Deploy ausgeliefert wird.
#
# Voraussetzungen (siehe ANDROID_ANLEITUNG.md, Abschnitt 10):
#   - fdroidserver installiert ("fdroid" im PATH, z. B. per WSL/Docker oder pip)
#   - fdroid/config.yml + fdroid/keystore.p12 per "fdroid init" erzeugt (beide git-ignoriert, SICHERN!)
#   - android/app-release-signed.apk aus "bubblewrap build"
#
# Aufruf (im Projektordner):
#   powershell -ExecutionPolicy Bypass -File scripts/fdroidRepo.ps1
#   powershell -ExecutionPolicy Bypass -File scripts/fdroidRepo.ps1 -Fdroid "wsl fdroid"
#
# Danach: Aenderungen unter public/fdroid und public/android.html committen, auf test und main bringen.

param([string]$Fdroid = "fdroid")

$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $PSScriptRoot
$work = Join-Path $root "fdroid"
$cfg = Join-Path $work "config.yml"
if (-not (Test-Path $cfg)) { throw "fdroid/config.yml fehlt - zuerst im Ordner fdroid/ 'fdroid init' ausfuehren (Anleitung Abschnitt 10)." }

$twa = Get-Content (Join-Path $root "android/twa-manifest.json") -Raw | ConvertFrom-Json
$pkg = $twa.packageId
$code = $twa.appVersionCode
$apk = Join-Path $root "android/app-release-signed.apk"
if (-not (Test-Path $apk)) { throw "android/app-release-signed.apk fehlt - zuerst in android/ 'bubblewrap build' ausfuehren." }

# 1. APK ins Arbeitsverzeichnis (nur die aktuelle Version, aeltere fliegen raus)
$repo = Join-Path $work "repo"
New-Item -ItemType Directory -Force (Join-Path $repo "icons") | Out-Null
Get-ChildItem $repo -Filter "$pkg*.apk" | Remove-Item
Copy-Item $apk (Join-Path $repo "${pkg}_$code.apk")
Copy-Item (Join-Path $root "public/icon-512.png") (Join-Path $repo "icons/icon.png") -Force
Copy-Item (Join-Path $root "public/icon-512.png") (Join-Path $work "icon.png") -Force

# 2. Index bauen und signieren
Push-Location $work
try {
  $parts = $Fdroid -split " "
  $exe = $parts[0]
  $pre = @($parts | Select-Object -Skip 1)
  & $exe @pre update --pretty
  if ($LASTEXITCODE -ne 0) { throw "'fdroid update' ist fehlgeschlagen." }
} finally { Pop-Location }

# 3. Nach public/fdroid/repo spiegeln
$pub = Join-Path $root "public/fdroid/repo"
if (Test-Path $pub) { Remove-Item $pub -Recurse -Force }
New-Item -ItemType Directory -Force $pub | Out-Null
Copy-Item (Join-Path $repo "*") $pub -Recurse -Force

# 4. Fingerabdruck des Verzeichnis-Schluessels in die Download-Seite schreiben
$text = Get-Content $cfg -Raw
function Get-Cfg($key) { if ($text -match "(?m)^\s*${key}:\s*['""]?([^'""\r\n]+)") { $Matches[1].Trim() } else { $null } }
$ks = Get-Cfg "keystore"; if (-not $ks) { $ks = "keystore.p12" }
if (-not [IO.Path]::IsPathRooted($ks)) { $ks = Join-Path $work $ks }
$alias = Get-Cfg "repo_keyalias"
$pass = Get-Cfg "keystorepass"
$keytool = (Get-Command keytool -ErrorAction SilentlyContinue).Source
if (-not $keytool) { $keytool = Get-ChildItem "$env:USERPROFILE\.bubblewrap\jdk" -Recurse -Filter keytool.exe -ErrorAction SilentlyContinue | Select-Object -First 1 -ExpandProperty FullName }
$fp = $null
if ($keytool -and $alias -and $pass) {
  $out = & $keytool -list -v -keystore $ks -storepass $pass -alias $alias 2>$null
  $line = $out | Where-Object { $_ -match "SHA256:\s*([0-9A-F:]+)" } | Select-Object -First 1
  if ($line -and $line -match "SHA256:\s*([0-9A-F:]+)") { $fp = ($Matches[1] -replace ":", "").ToLower() }
}
if ($fp) {
  $page = Join-Path $root "public/android.html"
  $html = Get-Content $page -Raw -Encoding UTF8
  $html = [regex]::Replace($html, "fingerprint=[0-9a-fA-F]*", "fingerprint=$fp")
  [IO.File]::WriteAllText($page, $html, (New-Object Text.UTF8Encoding $false))
  Write-Host "Fingerabdruck in public/android.html eingetragen: $fp"
} else {
  Write-Warning "Fingerabdruck nicht ermittelt (keytool/config.yml) - bitte von Hand in public/android.html eintragen (fingerprint=...)."
}

Write-Host "Fertig: public/fdroid/repo enthaelt $pkg Build $code. Jetzt committen und deployen."
