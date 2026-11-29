# Installs the build that update-orca.ps1 staged. Closes Orca (and every agent running in it),
# so run it from a normal PowerShell window, not from a chat inside Orca.
# 1. If needed (new Orca version, or no official base yet): runs the signed official installer
#    silently into C:\AI\orca\app and keeps its app.asar as app.asar.official.
# 2. Packs the custom app.asar from app.asar.official + the staged out/.
# 3. Keeps the current app.asar as app.asar.prev, puts the new one in place, starts Orca.
# Undo: close Orca, then in C:\AI\orca\app\resources rename app.asar.prev (and .prev.unpacked) back.
param([switch]$NoStart)
$ErrorActionPreference = 'Stop'
$repo = Split-Path -Parent $PSScriptRoot
$root = 'C:\AI\orca'
$app = "$root\app"
$res = "$app\resources"
$staged = "$root\staged"
$statusFile = "$root\custom-build-status.json"
$backups = "$root\backups"

if (-not (Test-Path $statusFile)) { throw "no status file at $statusFile; run C:\AI\update-orca.ps1 first" }
$status = Get-Content $statusFile -Raw | ConvertFrom-Json
if ($status.state -ne 'staged') { throw "nothing staged (state: $($status.state)). Run C:\AI\update-orca.ps1 first." }
if (-not (Test-Path "$staged\out\main")) { throw "staged build missing at $staged\out" }

function Stop-Orca {
  # By name, then by path: reading .Path can throw for other users' processes.
  foreach ($p in Get-Process -ErrorAction SilentlyContinue) {
    try { if ($p.Path -like "$app\*") { Stop-Process -Id $p.Id -Force -ErrorAction Stop } } catch {}
  }
  Start-Sleep -Seconds 3
}
function Remove-Pair($path) {
  foreach ($suffix in '', '.unpacked') { if (Test-Path "$path$suffix") { Remove-Item -Recurse -Force "$path$suffix" } }
}
function Move-Pair($from, $to) {
  if (-not (Test-Path $from)) { throw "missing $from" }
  Remove-Pair $to
  foreach ($suffix in '', '.unpacked') { if (Test-Path "$from$suffix") { Move-Item "$from$suffix" "$to$suffix" } }
}

Write-Host "Installing Orca $($status.version) custom ($($status.commit))"
Write-Host '== closing Orca'
Stop-Orca

try {
  if ($status.needsOfficialInstall) {
    $installer = $status.installer
    $sig = Get-AuthenticodeSignature $installer
    if ($sig.Status -ne 'Valid' -or $sig.SignerCertificate.Subject -notmatch 'SignPath Foundation') {
      throw "refusing to run $installer : signature $($sig.Status)"
    }
    # Keep the current (custom) app.asar: the installer replaces it.
    if (Test-Path "$res\app.asar") {
      Remove-Pair "$res\app.asar.prev"
      foreach ($suffix in '', '.unpacked') { if (Test-Path "$res\app.asar$suffix") { Copy-Item -Recurse "$res\app.asar$suffix" "$res\app.asar.prev$suffix" } }
    }
    Write-Host "== official Orca $($status.version) installer (silent)"
    Start-Process $installer -ArgumentList '/S', '/currentuser', "/D=$app" -Wait
    Stop-Orca
    $reg = Get-ItemProperty 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall\*' -ErrorAction SilentlyContinue |
      Where-Object DisplayName -eq 'Orca' | Select-Object -First 1
    if ($reg.DisplayVersion -ne $status.version) { throw "official install reports $($reg.DisplayVersion), expected $($status.version)" }
    if (-not (Test-Path "$res\app.asar")) { throw "the installer left no app.asar in $res" }
    # The freshly installed app.asar is the official one: keep it as the base for custom packs.
    Remove-Pair "$res\app.asar.official"
    foreach ($suffix in '', '.unpacked') { if (Test-Path "$res\app.asar$suffix") { Copy-Item -Recurse "$res\app.asar$suffix" "$res\app.asar.official$suffix" } }
    if (Test-Path "$res\app.asar.official") { Set-Content -Encoding ascii "$res\app.asar.official.version" $status.version }
  }

  $marker = "$res\app.asar.official.version"
  $officialVersion = if (Test-Path $marker) { "$(Get-Content $marker -Raw)".Trim() } else { '' }
  if (-not (Test-Path "$res\app.asar.official") -or $officialVersion -ne $status.version) {
    throw "no official $($status.version) app.asar to pack from; run C:\AI\update-orca.ps1 -Force"
  }

  Write-Host '== packing'
  & {
    # node's stderr must not count as a PowerShell error; its exit code decides.
    $ErrorActionPreference = 'Continue'
    node "$PSScriptRoot\pack.mjs" $repo "$staged\out" "$res\app.asar.official" "$staged\pack" 2>&1 | ForEach-Object { "$_" }
  }
  if ($LASTEXITCODE -ne 0) { throw 'pack failed' }

  Write-Host '== swapping app.asar'
  if (-not $status.needsOfficialInstall) { Move-Pair "$res\app.asar" "$res\app.asar.prev" }
  Move-Pair "$staged\pack\app.asar" "$res\app.asar"
} catch {
  Write-Warning "Install failed: $_"
  Write-Warning 'Orca is left on the app.asar that is in place now; app.asar.prev holds the previous one.'
  if (-not $NoStart) { Start-Process "$app\Orca.exe" }
  throw
}

# One-off backups from before these scripts: archived, not deleted.
$old = Get-ChildItem $res -Filter 'app.asar.*' | Where-Object { $_.Name -match '^app\.asar\.(bak-|prev-)' }
if ($old) {
  New-Item -ItemType Directory -Force $backups | Out-Null
  $old | ForEach-Object { Move-Item $_.FullName (Join-Path $backups $_.Name) -Force }
  Write-Host "archived $(@($old).Count) old backups to $backups"
}

$status.state = 'installed'
$status | Add-Member -Force installedVersion $status.version
$status | Add-Member -Force installedAt (Get-Date).ToString('o')
$status.needsOfficialInstall = $false
$status.installer = $null
$status | ConvertTo-Json | Set-Content -Encoding utf8 $statusFile
Get-ChildItem $staged -Filter 'orca-windows-setup-*.exe' -ErrorAction SilentlyContinue | Remove-Item -Force
Write-Host "Installed Orca $($status.version) custom ($($status.commit))."
if (-not $NoStart) { Start-Process "$app\Orca.exe" }
