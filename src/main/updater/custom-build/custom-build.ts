import { readFile } from 'node:fs/promises'
import { join } from 'node:path'

/**
 * A custom build of this fork (custom-build/README.md). Orca's own updater would replace it with
 * the official release and drop the custom features, so in-app updates stay off and
 * custom-build/update-orca.ps1 rebuilds the fork on each new release instead.
 * ORCA_ALLOW_OFFICIAL_UPDATES=1 at runtime turns the official updater back on.
 */
export function isCustomBuild(): boolean {
  // Undefined outside electron-vite's main build (tests), where the stock updater is under test.
  const built = typeof ORCA_CUSTOM_BUILD !== 'undefined' && ORCA_CUSTOM_BUILD
  return built && process.env.ORCA_ALLOW_OFFICIAL_UPDATES !== '1'
}

type StagedCustomBuild = { version?: string; state?: string }

/** What update-orca.ps1 last left for the installer (C:\AI\orca\custom-build-status.json), if anything. */
async function readStagedCustomBuild(): Promise<StagedCustomBuild | null> {
  try {
    const statusFile = join(process.resourcesPath, '..', '..', 'custom-build-status.json')
    // PowerShell's Set-Content -Encoding utf8 writes a BOM, which JSON.parse rejects.
    const parsed: unknown = JSON.parse((await readFile(statusFile, 'utf8')).replace(/^﻿/, ''))
    if (typeof parsed !== 'object' || parsed === null) {
      return null
    }
    return {
      ...('version' in parsed && typeof parsed.version === 'string'
        ? { version: parsed.version }
        : {}),
      ...('state' in parsed && typeof parsed.state === 'string' ? { state: parsed.state } : {})
    }
  } catch {
    return null
  }
}

/** The message a manual "Check for updates" shows on a custom build. */
export async function customBuildUpdateMessage(currentVersion: string): Promise<string> {
  const staged = await readStagedCustomBuild()
  if (staged?.state === 'staged' && staged.version && staged.version !== currentVersion) {
    return `Custom build ${staged.version} is ready. Close Orca and run C:\\AI\\install-orca.ps1 to install it.`
  }
  return 'Custom build: in-app updates are off so they cannot replace your features. C:\\AI\\update-orca.ps1 rebuilds them on the newest Orca release (it also runs daily).'
}
