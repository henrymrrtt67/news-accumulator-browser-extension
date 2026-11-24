# Zips src/ into dist/ for upload to the Chrome Web Store (and Edge Add-ons). Run via `npm run package`,
# which builds and tests first.
$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $PSScriptRoot

# Don't ship placeholder text: refuse while any TODO is left in the extension's pages.
$todos = Get-ChildItem (Join-Path $root "src") -Recurse -Include *.html, *.js | Select-String -Pattern "TODO" -CaseSensitive
if ($todos) {
    Write-Host "Not packaging: there are TODOs left in the extension (e.g. the mission text on the welcome page):" -ForegroundColor Yellow
    $todos | ForEach-Object { Write-Host "  $($_.Path | Split-Path -Leaf):$($_.LineNumber)  $($_.Line.Trim())" }
    exit 1
}

$manifest = Get-Content (Join-Path $root "src\manifest.json") -Raw | ConvertFrom-Json
$dist = Join-Path $root "dist"
New-Item -ItemType Directory -Force $dist | Out-Null
$zip = Join-Path $dist "who-owns-this-$($manifest.version).zip"
if (Test-Path $zip) { Remove-Item -Force $zip }
# The store wants manifest.json at the top of the zip, so zip the folder's contents, not the folder.
Compress-Archive -Path (Join-Path $root "src\*") -DestinationPath $zip
Write-Host "Store package: $zip ($([math]::Round((Get-Item $zip).Length / 1KB)) KB)"
