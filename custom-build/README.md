# Custom Orca build

This fork (`BakrAbushaar/orca`) runs as a custom build of Orca on this PC: the official
installer's app with this repo's `out/` packed into `app.asar`.

## Branches

| Branch   | What it is                                                                                                        |
| -------- | ----------------------------------------------------------------------------------------------------------------- |
| `custom` | **The build.** The newest official release tag plus one commit per custom feature. Rebased onto each new release. |
| `main`   | Mirror of `upstream/main` (stablyai/orca). No custom commits.                                                     |

Backups of older states are tags under `backup/` (`git tag -l "backup/*"`).

Custom features, one commit each on `custom`:

1. `feat(mobile)`: take a photo from the attach menus
2. `feat(mobile)`: Chat tab that talks to a local model with no computer paired
3. `feat(native-chat)`: session menu (environment, context usage, connectors)
4. `feat(stats)`: Local team usage pane for the Hermes bots
5. `feat(right-sidebar)`: Session tab that follows the focused chat
6. `build(custom)`: in-app updater off, these scripts
7. `feat(right-sidebar)`: live agents, status and usage in the Session tab
8. `feat(native-chat)`: live tail names the running tool and keeps the clock in view
9. `feat(native-chat)`: shell code blocks draw as a compact command row; its Run button runs the command in a new terminal
10. `feat(right-sidebar)`: Connectors for Hermes chats (profile MCP servers, SSH hosts, what the
    chat used)
11. `feat(native-chat)`: Run opens the shell the code block is written for (PowerShell, cmd)
12. `feat(right-sidebar)`: local team bot runs show in the Session tab's Agents list
13. `feat(right-sidebar)`: process flow in the Session tab (with two `style` commits for its look)
14. `feat(right-sidebar)`: terminals, SSH sessions and machine checks in the Session tab
    (machines come from `~/.orca/process-map.json`)
15. `feat(right-sidebar)`: Flows card folds, and its Screen agent switch runs LocalAI's
    `screen_agent.py` in a terminal (Off stops it)

Bug fixes on `custom`:

- `fix(right-sidebar)`: machine checks no longer crash Orca at startup (unread HTTP bodies
  tripped undici's `assert(!this.paused)`); Session tab refreshes no longer pile up; ssh grouped
  flags such as `-vp 2222` are parsed correctly
- `build(custom)`: `build.ps1` sets `ORCA_PNPM_GLOBAL_VIRTUAL_STORE=0` so `node_modules` stays
  project-local; pnpm's shared AppData store left Bun without its Windows binary and the build
  failed with "Bun 1.4.4 from devDependencies is missing". If that error comes back, delete
  `node_modules` and run the update again
- `build(custom)`: `pack.mjs` skips unpacked files the official install lacks when they are under
  `out/` or Mac-only (official 1.4.283 lists about 3,300 it never installs)
- Run `install-orca.ps1` from a normal PowerShell window. From inside the Claude app, the official
  installer's registry and AppData writes land in the app's sandbox, and the installer also
  closes the script that launched it; if that happens, let the installer finish, then run the
  script again

The root [README.md](../README.md) has a plain-language list of all of these under
**Custom features and bug fixes**. Add new features and fixes there too.

See them with `git log --oneline $(git describe --tags --abbrev=0 --match "v*" --exclude "*-*")..custom`.

## Updating

Orca's own updater is off in this build: it would install the official release over these
features. Instead:

0. The _Orca custom update_ scheduled task runs `update-orca.ps1 -CheckOnly` at 09:00 and 17:00.
   It changes nothing; it shows a toast, once per version, when a newer release's Windows
   installer is out. You start the update yourself.
1. **`C:\AI\update-orca.ps1`**. Fetches upstream tags, rebases `custom` onto the newest release (tagging a backup first),
   builds `out/`, downloads and signature-checks the official installer when the version changed,
   and stages it all in `C:\AI\orca\staged`. Orca keeps running. A toast says when it's ready.
2. **`C:\AI\install-orca.ps1`**, from a normal PowerShell window (it closes Orca). Runs the
   official installer silently if needed, packs the custom `app.asar` from the official one, keeps
   the previous `app.asar` as `app.asar.prev`, and starts Orca. If a step fails after Orca is
   closed, it starts Orca again on whatever `app.asar` is in place. Older one-off backups
   (`app.asar.bak-*`, `app.asar.prev-*`) are moved to `C:\AI\orca\backups`.

State lives in `C:\AI\orca\custom-build-status.json` (`building` / `staged` / `installed` /
`conflict` / `failed`). In Orca, _Check for updates_ shows it.

If a release conflicts with a feature, the update stops with state `conflict` and leaves
`custom` untouched. Rebase by hand (or ask Claude), then run the update again.

To go back to stock Orca: run the official installer, or set `ORCA_ALLOW_OFFICIAL_UPDATES=1`
and update from inside Orca.

## Building by hand

```powershell
.\custom-build\build.ps1            # deps + out/
.\custom-build\build.ps1 -SkipInstall
```

pnpm runs from `C:\AI\cache\pnpm\12.18.0` with the store in `C:\AI\cache\pnpm-store`, because
corepack's shim and pnpm's default store break inside the Claude app's sandboxed shell.
