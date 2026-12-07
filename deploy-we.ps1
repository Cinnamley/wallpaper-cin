param(
  [switch]$Open = $false,
  [int]$Monitor = 0
)

$ErrorActionPreference = 'Stop'
$src = $PSScriptRoot
$weRoot = 'C:\Program Files (x86)\Steam\steamapps\common\wallpaper_engine'
$dest = Join-Path $weRoot 'projects\myprojects\kinetic_lyrics_cin'

New-Item -ItemType Directory -Force -Path $dest | Out-Null

# Sync files in-place so Wallpaper Engine auto-reloads cleanly without wiping the folder first
$keepNames = @()
Get-ChildItem -Path $src -Force | Where-Object {
  $_.Name -notin @('deploy-we.ps1', '.git', '.gitignore')
} | ForEach-Object {
  $keepNames += $_.Name
  Copy-Item -Path $_.FullName -Destination $dest -Recurse -Force
}

# Remove stale top-level items in $dest that were removed from $src
Get-ChildItem -Path $dest -Force | Where-Object { $_.Name -notin $keepNames } | Remove-Item -Recurse -Force

$pjPath = Join-Path $dest 'project.json'
$pj = Get-Content (Join-Path $src 'project.json') -Raw -Encoding UTF8 | ConvertFrom-Json
$pj.title = 'Kinetic Lyrics (Cin Test)'
$pj.PSObject.Properties.Remove('workshopid')
$pj.PSObject.Properties.Remove('workshopurl')
$json = $pj | ConvertTo-Json -Depth 10
$existingPj = if (Test-Path $pjPath) { [System.IO.File]::ReadAllText($pjPath, [System.Text.Encoding]::UTF8) } else { '' }
if ($existingPj -ne $json) {
  [System.IO.File]::WriteAllText($pjPath, $json, (New-Object System.Text.UTF8Encoding($false)))
}

Write-Output "Synced in-place to $dest (Wallpaper Engine left untouched to auto-reload)"

if ($Open) {
  $weExe = Join-Path $weRoot 'wallpaper64.exe'
  if (Test-Path $weExe) {
    & $weExe -control openWallpaper -file $pjPath -monitor $Monitor
    Write-Output "Requested Wallpaper Engine to load $pjPath on monitor $Monitor"
  }
}
