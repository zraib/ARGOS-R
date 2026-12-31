# ============================================================================
# IRIS — poser le raccourci « IRIS » qui ouvre la plateforme en plein écran
#
#   .\iris-kiosque.ps1                                   http://localhost
#   .\iris-kiosque.ps1 -Adresse https://192.168.1.20      l'adresse de la station
#   .\iris-kiosque.ps1 -Adresse ... -Demarrage            s'ouvre aussi avec la session Windows
#   .\iris-kiosque.ps1 -Adresse ... -Verrouille           kiosque strict : F11 n'en sort pas (Alt+F4)
#
# Edge est présent sur tout poste Windows ; Chrome est pris s'il est installé.
# Le navigateur tourne dans son propre profil : il s'ouvre en plein écran même
# si un autre est déjà ouvert, et garde la langue et le thème du poste.
# ============================================================================
param(
  [ValidatePattern("^https?://")][string]$Adresse = "http://localhost",
  [switch]$Demarrage,
  [switch]$Verrouille
)
$ErrorActionPreference = "Stop"

$candidats = @(
  "$env:ProgramFiles\Google\Chrome\Application\chrome.exe",
  "${env:ProgramFiles(x86)}\Google\Chrome\Application\chrome.exe",
  "${env:ProgramFiles(x86)}\Microsoft\Edge\Application\msedge.exe",
  "$env:ProgramFiles\Microsoft\Edge\Application\msedge.exe"
)
$navigateur = $candidats | Where-Object { $_ -and (Test-Path $_) } | Select-Object -First 1
if (-not $navigateur) { throw "Ni Chrome ni Edge n'ont été trouvés sur ce poste." }

$profil = Join-Path $env:LOCALAPPDATA "IRIS\kiosque"
$options = "--user-data-dir=`"$profil`" --no-first-run --no-default-browser-check --autoplay-policy=no-user-gesture-required"
if ($Verrouille) {
  $options += " --kiosk $Adresse"
  if ($navigateur -like "*msedge.exe") { $options += " --edge-kiosk-type=fullscreen" }
} else {
  $options += " --start-fullscreen --app=$Adresse"
}

# L'icône est copiée à côté du profil : le raccourci survit au dossier d'installation.
New-Item -ItemType Directory -Force -Path (Split-Path $profil) | Out-Null
$icone = Join-Path (Split-Path $profil) "iris.ico"
Copy-Item (Join-Path $PSScriptRoot "iris.ico") $icone -Force

$dossiers = @([Environment]::GetFolderPath("Desktop"))
if ($Demarrage) { $dossiers += [Environment]::GetFolderPath("Startup") }
$shell = New-Object -ComObject WScript.Shell
foreach ($dossier in $dossiers) {
  $raccourci = $shell.CreateShortcut((Join-Path $dossier "IRIS.lnk"))
  $raccourci.TargetPath = $navigateur
  $raccourci.Arguments = $options
  $raccourci.IconLocation = $icone
  $raccourci.Description = "IRIS en plein écran"
  $raccourci.Save()
  Write-Host "Raccourci posé : $dossier\IRIS.lnk"
}
