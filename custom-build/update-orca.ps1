# Moves the custom branch onto the newest official Orca release, builds it, and stages it.
# Orca keeps running; install the staged build with install-orca.ps1 (C:\AI\install-orca.ps1).
# The "Orca custom update" scheduled task runs it with -CheckOnly, which only announces new releases.
# State: C:\AI\orca\custom-build-status.json
param(
  [switch]$Force,     # rebuild and restage even when nothing changed
  [switch]$Quiet,     # no console summary (scheduled runs); a toast still reports the result
  [switch]$CheckOnly  # toast once per new release whose Windows installer is out; changes nothing else
)
$ErrorActionPreference = 'Stop'
$repo = Split-Path -Parent $PSScriptRoot
$root = 'C:\AI\orca'
$staged = "$root\staged"
$statusFile = "$root\custom-build-status.json"
$branch = 'custom'

function Read-Status { if (Test-Path $statusFile) { Get-Content $statusFile -Raw | ConvertFrom-Json } else { $null } }
function Write-Status($fields) {
  $merged = [ordered]@{}
  $old = Read-Status
  if ($old) { $old.PSObject.Properties | ForEach-Object { $merged[$_.Name] = $_.Value } }
  $fields.GetEnumerator() | ForEach-Object { $merged[$_.Key] = $_.Value }
  $merged['updatedAt'] = (Get-Date).ToString('o')
  [pscustomobject]$merged | ConvertTo-Json | Set-Content -Encoding utf8 $statusFile
}
function Notify($title, $text) {
  if (-not $Quiet) { Write-Host "$title - $text" }
  try {
    [void][Windows.UI.Notifications.ToastNotificationManager, Windows.UI.Notifications, ContentType = WindowsRuntime]
    $xml = [Windows.UI.Notifications.ToastNotificationManager]::GetTemplateContent([Windows.UI.Notifications.ToastTemplateType]::ToastText02)
    $lines = $xml.GetElementsByTagName('text')
    [void]$lines.Item(0).AppendChild($xml.CreateTextNode($title))
    [void]$lines.Item(1).AppendChild($xml.CreateTextNode($text))
    $app = '{1AC14E77-02E7-4E5D-B744-2EB1AE5198B7}\WindowsPowerShell\v1.0\powershell.exe'
    [Windows.UI.Notifications.ToastNotificationManager]::CreateToastNotifier($app).Show([Windows.UI.Notifications.ToastNotification]::new($xml))
  } catch {}
}
# Native tools report through exit codes; under 'Stop', Windows PowerShell 5.1 would treat their
# stderr chatter as fatal whenever output is redirected (the scheduled task logs it).
# (Not named `Git`: PowerShell names are case-insensitive, so `git` inside it would call itself.)
function Invoke-Git {
  $ErrorActionPreference = 'Continue'
  $errFile = [IO.Path]::GetTempFileName()
  try {
    $out = git.exe -C $repo @args 2> $errFile
    if ($LASTEXITCODE -ne 0) { throw "git $args failed: $((Get-Content $errFile -Raw))".Trim() }
    $out
  } finally { Remove-Item -Force $errFile -ErrorAction SilentlyContinue }
}
function Test-Git {
  $ErrorActionPreference = 'Continue'
  git.exe -C $repo @args *> $null
  $LASTEXITCODE -eq 0
}
function Get-InstalledOfficialVersion {
  $s = Read-Status
  if ($s -and $s.installedVersion) { return $s.installedVersion }
  $reg = Get-ItemProperty 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall\*' -ErrorAction SilentlyContinue |
    Where-Object DisplayName -eq 'Orca' | Select-Object -First 1
  return $reg.DisplayVersion
}
# The official app.asar that install-orca.ps1 packs from, if it matches this version.
function Test-OfficialBase($version) {
  $marker = "$root\app\resources\app.asar.official.version"
  (Test-Path "$root\app\resources\app.asar.official") -and (Test-Path $marker) -and
    ("$(Get-Content $marker -Raw)".Trim() -eq $version)
}

if ($CheckOnly) {
  # ls-remote instead of fetch: no ref locks, so it can't collide with work in the checkout.
  $latest = Invoke-Git ls-remote --tags --refs upstream 'v*' | ForEach-Object { ($_ -split 'refs/tags/')[1] } |
    Where-Object { $_ -match '^v\d+\.\d+\.\d+$' } | Sort-Object { [version]$_.TrimStart('v') } -Descending | Select-Object -First 1
  if (-not $latest) { throw 'no release tags found upstream' }
  $base = Invoke-Git describe --tags --abbrev=0 --match 'v*' --exclude '*-*' $branch
  $version = $latest.TrimStart('v')
  $status = Read-Status
  if ([version]$version -le [version]$base.TrimStart('v')) {
    if (-not $Quiet) { Write-Host "No new release: custom is on $base." }
    exit 0
  }
  try {
    Invoke-WebRequest -UseBasicParsing -Method Head "https://github.com/stablyai/orca/releases/download/$latest/orca-windows-setup.exe" | Out-Null
  } catch {
    if (-not $Quiet) { Write-Host "$latest is tagged but its Windows installer isn't published yet." }
    exit 0
  }
  if ($status -and $status.notifiedVersion -eq $version) {
    if (-not $Quiet) { Write-Host "Orca $version is available (already notified)." }
    exit 0
  }
  Write-Status @{ availableVersion = $version; notifiedVersion = $version }
  Notify "Orca $version is out" "You're on $($base.TrimStart('v')). When your features are pushed, run C:\AI\update-orca.ps1"
  exit 0
}

try {
  if ((Invoke-Git rev-parse --abbrev-ref HEAD) -ne $branch) { throw "the checkout at $repo is not on '$branch'" }
  if (Invoke-Git status --porcelain --untracked-files=no) { throw "uncommitted changes in $repo; commit or stash them first" }

  Invoke-Git fetch upstream --tags --quiet | Out-Null
  $latest = Invoke-Git tag --list 'v*' --sort=-v:refname | Where-Object { $_ -match '^v\d+\.\d+\.\d+$' } | Select-Object -First 1
  if (-not $latest) { throw 'no release tags found after fetching upstream' }
  $base = Invoke-Git describe --tags --abbrev=0 --match 'v*' --exclude '*-*' $branch
  $version = $latest.TrimStart('v')

  if ($base -ne $latest) {
    $backup = "backup/$(Get-Date -Format yyyyMMdd-HHmm)/$branch-on-$base"
    Invoke-Git tag $backup $branch | Out-Null
    if (-not (Test-Git rebase --onto $latest $base $branch)) {
      $where = if (Test-Git rebase --abort) { "branch left on $base" } else { "the repo may be mid-rebase; run git rebase --abort in $repo" }
      Write-Status @{ state = 'conflict'; version = $version; message = "custom features don't apply cleanly to $latest; $where (backup tag $backup)" }
      Notify 'Orca custom update needs help' "Your features conflict with Orca $latest. Ask Claude to rebase the custom branch."
      exit 1
    }
  }

  $commit = Invoke-Git rev-parse --short HEAD
  $status = Read-Status
  $installerMissing = $status -and $status.state -eq 'staged' -and $status.installer -and -not (Test-Path $status.installer)
  if (-not $Force -and -not $installerMissing -and $status -and $status.commit -eq $commit -and $status.state -in @('staged', 'installed')) {
    if (-not $Quiet) { Write-Host "Up to date: Orca $version custom ($commit), $($status.state)." }
    exit 0
  }

  Write-Status @{ state = 'building'; version = $version; baseTag = $latest; commit = $commit }
  $stamp = "$repo\out\.custom-build-commit"
  $built = (Test-Path $stamp) -and ("$(Get-Content $stamp -Raw)".Trim() -eq (Invoke-Git rev-parse HEAD))
  if ($Force -or -not $built) { & "$PSScriptRoot\build.ps1" }

  New-Item -ItemType Directory -Force $staged | Out-Null
  robocopy "$repo\out" "$staged\out" /MIR /NFL /NDL /NJH /NJS /NP | Out-Null
  if ($LASTEXITCODE -ge 8) { throw "copying out/ to $staged failed (robocopy $LASTEXITCODE)" }

  # The installer also provides the official app.asar to pack from, so it is needed whenever that
  # base is missing or from another version, not only when the installed version changed.
  $needsOfficial = ((Get-InstalledOfficialVersion) -ne $version) -or -not (Test-OfficialBase $version)
  $installer = "$staged\orca-windows-setup-$version.exe"
  if ($needsOfficial -and -not (Test-Path $installer)) {
    Get-ChildItem $staged -Filter 'orca-windows-setup-*.exe' | Remove-Item -Force
    Invoke-WebRequest -UseBasicParsing "https://github.com/stablyai/orca/releases/download/$latest/orca-windows-setup.exe" -OutFile $installer
  }
  if ($needsOfficial) {
    $sig = Get-AuthenticodeSignature $installer
    if ($sig.Status -ne 'Valid' -or $sig.SignerCertificate.Subject -notmatch 'SignPath Foundation') {
      Remove-Item -Force $installer
      throw "the downloaded installer is not validly signed by SignPath Foundation ($($sig.Status))"
    }
  }

  Write-Status @{ state = 'staged'; version = $version; baseTag = $latest; commit = $commit; needsOfficialInstall = $needsOfficial; installer = $(if ($needsOfficial) { $installer } else { $null }); message = $null }
  Notify "Orca $version custom build is ready" 'Close Orca, then run C:\AI\install-orca.ps1'
  exit 0  # robocopy's 1 ("files copied") must not read as a failed scheduled run
} catch {
  Write-Status @{ state = 'failed'; message = "$_" }
  Notify 'Orca custom update failed' "$_"
  throw
}
