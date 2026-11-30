import { readFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { z } from 'zod'
import { lazyZodSchema } from '../../shared/schema/lazy-zod-schema'

// Names reach `ssh`/`launchctl`/`systemctl` as arguments: no leading dash, no shell characters.
const SAFE_NAME = /^[A-Za-z0-9_][A-Za-z0-9_.@:-]*$/

const configSchema = lazyZodSchema(() =>
  z.object({
    machines: z
      .array(
        z.object({
          id: z.string().regex(/^[\w-]+$/),
          label: z.string().min(1),
          /** ssh alias from ~/.ssh/config; enables the checks that run over SSH. */
          ssh: z.string().regex(SAFE_NAME).optional(),
          /** Other names a terminal's `ssh` may use for this machine (IP, hostname). */
          aliases: z.array(z.string().min(1)).default([]),
          /** URL answering JSON with the loaded model's `id` (or `model`). */
          modelServer: z.url().optional(),
          proxmox: z.boolean().default(false),
          launchd: z
            .array(z.object({ label: z.string().min(1), service: z.string().regex(SAFE_NAME) }))
            .default([]),
          systemd: z
            .array(z.object({ label: z.string().min(1), unit: z.string().regex(SAFE_NAME) }))
            .default([]),
          http: z.array(z.object({ label: z.string().min(1), url: z.url() })).default([])
        })
      )
      .default([])
  })
)

export type ProcessMapMachineConfig = z.infer<typeof configSchema>['machines'][number]

export type ProcessMapConfigRead =
  | { status: 'ok'; machines: ProcessMapMachineConfig[] }
  | { status: 'missing' }
  | { status: 'invalid'; error: string }

export function processMapConfigPath(): string {
  return join(homedir(), '.orca', 'process-map.json')
}

/** The user's machine list; a missing file means no machine checks, never an error. */
export async function readProcessMapConfig(
  path = processMapConfigPath()
): Promise<ProcessMapConfigRead> {
  let text: string
  try {
    text = await readFile(path, 'utf8')
  } catch {
    return { status: 'missing' }
  }
  try {
    const parsed = configSchema.safeParse(JSON.parse(text))
    return parsed.success
      ? { status: 'ok', machines: parsed.data.machines }
      : { status: 'invalid', error: parsed.error.issues[0]?.message ?? 'invalid config' }
  } catch (error) {
    return { status: 'invalid', error: error instanceof Error ? error.message : String(error) }
  }
}
