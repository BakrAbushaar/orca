import type { BrowserWindow } from 'electron'
import { createReadStream } from 'node:fs'
import { readFile, readdir, stat, writeFile } from 'node:fs/promises'
import { homedir, tmpdir } from 'node:os'
import { join } from 'node:path'
import { createInterface } from 'node:readline'
import type { Store } from '../persistence/loading-store/store'
import type { Repo } from '../../shared/repository/repo-types'
import { normalizeRuntimePathForComparison } from '../../shared/file-access/cross-platform-path'
import { getAppEnvironment } from '../../shared/app-lifecycle/app-environment'
import { getClaudeProfileRouter } from '../claude-accounts/profiles/routing/claude-profile-installed-router'
import { addLocalRepoFromPath } from '../ipc/repos/local-repo-registration'
import { notifyReposChanged } from '../ipc/repos/repos-changed-notification'
import { invalidateAuthorizedRootsCache } from '../ipc/worktrees/removal/registered-worktree-roots-cache'

const SYNC_INTERVAL_MS = 5 * 60_000
const SEEN_FILE = 'claude-project-folder-sync.json'

type SyncTarget = {
  mainWindow: BrowserWindow
  store: Store
  enqueueMetadata: (repos: Repo[]) => void
}

let target: SyncTarget | null = null
let timer: ReturnType<typeof setInterval> | null = null
let running: Promise<void> | null = null

/**
 * Claude Code (CLI and the Claude desktop app) records each chat under ~/.claude/projects with its
 * working folder. Orca adds every folder it has not offered before as a project, so both apps list
 * the same places; a folder the user later removes from Orca is not added back.
 */
export function startClaudeProjectFolderSync(next: SyncTarget): void {
  target = next
  if (timer) {
    return
  }
  const run = (): void => {
    running ??= syncOnce().finally(() => {
      running = null
    })
  }
  setTimeout(run, 10_000)
  timer = setInterval(run, SYNC_INTERVAL_MS)
  timer.unref?.()
}

function claudeProjectStores(): string[] {
  const homes = [join(homedir(), '.claude'), ...(getClaudeProfileRouter()?.accountHomes() ?? [])]
  return [...new Set(homes.map((home) => join(home, 'projects')))]
}

/** Scratch and temp folders are throwaway places, not projects. */
function isThrowawayFolder(path: string): boolean {
  const key = normalizeRuntimePathForComparison(path)
  const under = (root: string): boolean => {
    const rootKey = normalizeRuntimePathForComparison(root)
    return key === rootKey || key.startsWith(`${rootKey}/`)
  }
  return (
    under(tmpdir()) ||
    under(join(homedir(), '.claude')) ||
    /\/claude-data\/|\/scratch-workspaces\/|\/packages\/claude_/i.test(key)
  )
}

async function firstCwd(transcript: string): Promise<string | null> {
  const lines = createInterface({ input: createReadStream(transcript, { encoding: 'utf8' }) })
  let read = 0
  try {
    for await (const line of lines) {
      if (++read > 50) {
        break
      }
      if (!line.includes('"cwd"')) {
        continue
      }
      try {
        const cwd = (JSON.parse(line) as { cwd?: unknown }).cwd
        if (typeof cwd === 'string' && cwd.trim()) {
          return cwd
        }
      } catch {
        // A line still being written is not JSON yet.
      }
    }
    return null
  } finally {
    lines.close()
  }
}

async function claudeChatFolders(): Promise<string[]> {
  const folders = new Map<string, string>()
  for (const store of claudeProjectStores()) {
    const projects = await readdir(store, { withFileTypes: true }).catch(() => [])
    for (const project of projects) {
      if (!project.isDirectory()) {
        continue
      }
      const dir = join(store, project.name)
      const files = (await readdir(dir).catch(() => [])).filter((name) => name.endsWith('.jsonl'))
      for (const file of files) {
        const cwd = await firstCwd(join(dir, file)).catch(() => null)
        if (cwd) {
          folders.set(normalizeRuntimePathForComparison(cwd), cwd)
          break
        }
      }
    }
  }
  return [...folders.values()]
}

function seenPath(): string {
  return join(getAppEnvironment().getPath('userData'), SEEN_FILE)
}

async function readSeen(): Promise<Set<string>> {
  try {
    const parsed = JSON.parse(await readFile(seenPath(), 'utf8')) as { seen?: unknown }
    return new Set(
      Array.isArray(parsed.seen) ? parsed.seen.filter((v) => typeof v === 'string') : []
    )
  } catch {
    return new Set()
  }
}

async function syncOnce(): Promise<void> {
  const current = target
  if (!current) {
    return
  }
  const seen = await readSeen()
  const added: Repo[] = []
  let changed = false
  for (const folder of await claudeChatFolders()) {
    const key = normalizeRuntimePathForComparison(folder)
    if (seen.has(key) || isThrowawayFolder(folder)) {
      continue
    }
    const isDirectory = await stat(folder).then(
      (info) => info.isDirectory(),
      () => false
    )
    if (!isDirectory) {
      continue
    }
    seen.add(key)
    changed = true
    const asGit = await addLocalRepoFromPath(current.store, folder, 'git')
    const result =
      'error' in asGit ? await addLocalRepoFromPath(current.store, folder, 'folder') : asGit
    if (!('error' in result) && !result.alreadyExisted) {
      added.push(result.repo)
    }
  }
  if (changed) {
    await writeFile(seenPath(), JSON.stringify({ seen: [...seen] }, null, 2)).catch(() => {})
  }
  if (added.length > 0) {
    invalidateAuthorizedRootsCache()
    notifyReposChanged(current.mainWindow)
    current.enqueueMetadata(added)
  }
}
