# Renders the extension's icons (assets/bullpen-icon.svg, The Bullpen mark) as PNGs into src/icons.
# Draws the SVG once at 512px with headless Chrome (or Edge), then scales it down to each size with
# high-quality resampling, which keeps the small sizes sharper than asking the browser for 16px directly.
# Windows PowerShell 5.1: powershell -NoProfile -ExecutionPolicy Bypass -File scripts/make-icons.ps1
Add-Type -AssemblyName System.Drawing
$root = Split-Path -Parent $PSScriptRoot
$svg = Join-Path $root "assets\bullpen-icon.svg"
$out = Join-Path $root "src\icons"
New-Item -ItemType Directory -Force $out | Out-Null

$browser = @(
    "$env:ProgramFiles\Google\Chrome\Application\chrome.exe",
    "${env:ProgramFiles(x86)}\Google\Chrome\Application\chrome.exe",
    "${env:ProgramFiles(x86)}\Microsoft\Edge\Application\msedge.exe",
    "$env:ProgramFiles\Microsoft\Edge\Application\msedge.exe"
) | Where-Object { Test-Path $_ } | Select-Object -First 1
if (-not $browser) { throw "Chrome or Edge is needed to render the SVG." }

$big = 512
$work = Join-Path ([IO.Path]::GetTempPath()) ("icons-" + [guid]::NewGuid())
New-Item -ItemType Directory $work | Out-Null
try {
    $html = Join-Path $work "icon.html"
    $svgText = Get-Content -Raw -Encoding UTF8 $svg
    Set-Content -Encoding UTF8 $html ("<!DOCTYPE html><style>html,body{margin:0;background:transparent}svg{display:block;width:${big}px;height:${big}px}</style>" + $svgText)
    $shot = Join-Path $work "icon.png"
    & $browser --headless=new --disable-gpu --hide-scrollbars --default-background-color=00000000 `
        "--user-data-dir=$work\profile" "--window-size=$big,$big" "--screenshot=$shot" ([Uri]$html).AbsoluteUri | Out-Null
    for ($i = 0; $i -lt 50 -and -not (Test-Path $shot); $i++) { Start-Sleep -Milliseconds 200 }
    if (-not (Test-Path $shot)) { throw "The browser didn't produce a screenshot." }

    $source = [System.Drawing.Image]::FromFile($shot)
    foreach ($size in 16, 32, 48, 128) {
        $bmp = New-Object System.Drawing.Bitmap $size, $size
        $g = [System.Drawing.Graphics]::FromImage($bmp)
        $g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
        $g.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality
        $g.CompositingQuality = [System.Drawing.Drawing2D.CompositingQuality]::HighQuality
        $g.Clear([System.Drawing.Color]::Transparent)
        $g.DrawImage($source, 0, 0, $size, $size)
        $g.Dispose()
        $bmp.Save((Join-Path $out "icon-$size.png"), [System.Drawing.Imaging.ImageFormat]::Png)
        $bmp.Dispose()
    }
    $source.Dispose()
} finally {
    Remove-Item -Recurse -Force $work -ErrorAction SilentlyContinue
}
Write-Host "Icons written to $out"
