# Zips src/ into dist/ for upload to the Chrome Web Store (and Edge Add-ons). Run via `npm run package`,
# which builds and tests first.
$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $PSScriptRoot


$manifest = Get-Content (Join-Path $root "src\manifest.json") -Raw | ConvertFrom-Json
$dist = Join-Path $root "dist"
New-Item -ItemType Directory -Force $dist | Out-Null
$zip = Join-Path $dist "who-owns-this-$($manifest.version).zip"
if (Test-Path $zip) { Remove-Item -Force $zip }
# The store wants manifest.json at the top of the zip, so zip the folder's contents, not the folder.
Compress-Archive -Path (Join-Path $root "src\*") -DestinationPath $zip
Write-Host "Chrome/Edge package: $zip ($([math]::Round((Get-Item $zip).Length / 1KB)) KB)"

# Firefox: the build's copy in dist\firefox, which has Firefox's manifest.
$firefoxZip = Join-Path $dist "who-owns-this-firefox-$($manifest.version).zip"
if (Test-Path $firefoxZip) { Remove-Item -Force $firefoxZip }
Compress-Archive -Path (Join-Path $dist "firefox\*") -DestinationPath $firefoxZip
Write-Host "Firefox package: $firefoxZip ($([math]::Round((Get-Item $firefoxZip).Length / 1KB)) KB)"
