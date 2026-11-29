# Builds this checkout's JavaScript (out/) for the custom Orca install.
# Safe to run while Orca is open; it does not touch C:\AI\orca\app.
# Works from a normal PowerShell window, a scheduled task, or the Claude app's sandboxed shell:
# pnpm runs from C:\AI\cache\pnpm (corepack's own shim is broken in the sandbox) with a fixed store.
param([switch]$SkipInstall)
$ErrorActionPreference = 'Stop'
$repo = Split-Path -Parent $PSScriptRoot
$pnpmDir = 'C:\AI\cache\pnpm\12.18.0'
$store = 'C:\AI\cache\pnpm-store'
$installFlags = @('--frozen-lockfile', '--ignore-scripts', "--store-dir=$store", '--config.enable-global-virtual-store=false')

# Native tools report through exit codes; their stderr chatter must not stop the script, which
# Windows PowerShell 5.1 does under 'Stop' whenever output is redirected (scheduled task, logs).
function Invoke-Pnpm {
  $ErrorActionPreference = 'Continue'
  node "$pnpmDir\bin\pnpm.mjs" @args 2>&1 | ForEach-Object { "$_" }
  if ($LASTEXITCODE -ne 0) { throw "pnpm $args failed ($LASTEXITCODE)" }
}
function Invoke-Step($name, [scriptblock]$body) {
  $ErrorActionPreference = 'Continue'
  Write-Host "== $name"
  & $body 2>&1 | ForEach-Object { "$_" }
  if ($LASTEXITCODE -ne 0) { throw "$name failed ($LASTEXITCODE)" }
}

$wanted = ((Get-Content "$repo\package.json" -Raw | ConvertFrom-Json).packageManager -split '[@+]')[1]
if ($wanted -ne '12.18.0') { throw "package.json wants pnpm $wanted; copy it to C:\AI\cache\pnpm\$wanted and update build.ps1" }

# Package scripts call plain `pnpm`; C:\AI\cache\pnpm\bin\pnpm.cmd runs the same copy. Nested runs
# must not re-verify deps: that reinstalls with scripts, which rebuilds native modules and fails.
$env:PATH = "C:\AI\cache\pnpm\bin;$env:PATH"
# config/pnpmfile.cjs turns pnpm's global virtual store on outside CI and overrides
# --config.enable-global-virtual-store=false. That store (in AppData) has no @oven/bun-windows-x64
# beside bun, so bun's postinstall fails and every `pnpm run` reports "Bun ... is missing".
# This is the pnpmfile's own opt-out: node_modules stays project-local.
$env:ORCA_PNPM_GLOBAL_VIRTUAL_STORE = '0'
$env:npm_config_verify_deps_before_run = 'false'
$env:pnpm_config_verify_deps_before_run = 'false'

Push-Location $repo
try {
  if (-not $SkipInstall) {
    Invoke-Step 'install' { Invoke-Pnpm install @installFlags }
    # bun's postinstall moves its binary out of @oven/bun-windows-x64, so a second run fails:
    # rebuild it only when the installed bun doesn't run.
    $bun = "$repo\node_modules\bun\bin\bun.exe"
    $bunWorks = (Test-Path $bun) -and $(try { & $bun --version *> $null; $LASTEXITCODE -eq 0 } catch { $false })
    if (-not $bunWorks) { Invoke-Step 'rebuild bun' { Invoke-Pnpm rebuild bun } }
    Invoke-Step 'workspace packages' { node config/scripts/workspace-package-build/build-workspace-packages.mjs }
    Invoke-Step 'mobile install' { Invoke-Pnpm -C mobile install @installFlags }
    Invoke-Step 'mobile postinstall' { Invoke-Pnpm -C mobile run postinstall }
  }
  # Bakes ORCA_CUSTOM_BUILD=true into the main process: the in-app updater stays off.
  $env:ORCA_CUSTOM_BUILD = '1'
  # pnpm reads options only before the script name.
  Invoke-Step 'build' { Invoke-Pnpm --config.verify-deps-before-run=false run build:release:javascript }
  # Lets update-orca.ps1 skip a rebuild when out/ already matches the commit.
  Set-Content -Encoding ascii "$repo\out\.custom-build-commit" (git -C $repo rev-parse HEAD)
  Write-Host "built: $repo\out"
} finally { Pop-Location }
