// Packs a custom app.asar: the official app.asar of the same Orca version (its package.json,
// node_modules and resources) with this fork's out/ swapped in, unpacking the same files
// electron-builder unpacks.
// Usage: node pack.mjs <repo> <out dir> <official app.asar> <stage dir>
import { createRequire } from 'node:module'
import fs from 'node:fs'
import path from 'node:path'

const [repo, outDir, officialAsar, stage] = process.argv.slice(2)
if (!stage) {
  throw new Error('usage: node pack.mjs <repo> <out dir> <official app.asar> <stage dir>')
}
const require = createRequire(path.join(repo, 'package.json'))
const asar = require('@electron/asar')
const config = require(path.join(repo, 'config', 'electron-builder.config.cjs'))
const unpackList = config.asarUnpack ?? config.default?.asarUnpack
if (!Array.isArray(unpackList) || unpackList.length === 0) {
  throw new Error('asarUnpack list not found in config/electron-builder.config.cjs')
}

const src = path.join(stage, 'src')
const outAsar = path.join(stage, 'app.asar')
fs.rmSync(stage, { recursive: true, force: true })
fs.mkdirSync(stage, { recursive: true })

// Like asar.extractAll, which also reads the files kept in <asar>.unpacked, except that an
// unpacked file missing on disk is skipped when it is under out/ (replaced below) or Mac-only.
// Official 1.4.283 lists about 3,300 such files under out/ that its installer never writes.
const replaceable = (rel) =>
  rel === 'out' || rel.startsWith('out/') || /(^|\/)[^/]*-mac\.(png|icns)$/.test(rel)
let skipped = 0
for (const entry of asar.listPackage(officialAsar, { isPack: false })) {
  // asar paths use the platform separator; `rel` (forward slashes) is only for matching.
  const native = entry.replace(/^[\\/]+/, '')
  const rel = native.split(path.sep).join('/')
  const dest = path.join(src, native)
  const stat = asar.statFile(officialAsar, native, false)
  if (stat.files) {
    fs.mkdirSync(dest, { recursive: true })
    continue
  }
  fs.mkdirSync(path.dirname(dest), { recursive: true })
  if (stat.link) {
    fs.symlinkSync(path.relative(path.dirname(native), stat.link), dest)
    continue
  }
  if (stat.unpacked) {
    const onDisk = path.join(`${officialAsar}.unpacked`, native)
    if (!fs.existsSync(onDisk)) {
      if (replaceable(rel)) {
        skipped += 1
        continue
      }
      throw new Error(`unpacked file missing from the official install: ${onDisk}`)
    }
    fs.copyFileSync(onDisk, dest)
    continue
  }
  fs.writeFileSync(dest, asar.extractFile(officialAsar, native))
}
if (skipped > 0) {
  console.log(`skipped ${skipped} unpacked files the official install lacks (out/ or Mac-only)`)
}
fs.rmSync(path.join(src, 'out'), { recursive: true, force: true })
// Same exclusions as electron-builder's `files` list for out/.
const skipDirs = /^(orcad|orcad-.*|\.orcad-.*|runtimes|node-runtime-cache|web|electron-dev|relay)$/
fs.cpSync(outDir, path.join(src, 'out'), {
  recursive: true,
  filter: (p) => {
    const rel = path.relative(outDir, p).split(path.sep)
    if (rel.length === 1 && rel[0] && skipDirs.test(rel[0])) {
      return false
    }
    if (rel[0] === 'renderer' && rel[1] === '.vite') {
      return false
    }
    return !/\.map$|\.test\.js$/.test(p)
  }
})

// asar matches `unpack` against absolute paths, so anchor each pattern with **/.
await asar.createPackageWithOptions(src, outAsar, { unpack: `**/{${unpackList.join(',')}}` })
fs.rmSync(src, { recursive: true, force: true })
console.log(`packed ${asar.listPackage(outAsar).length} entries -> ${outAsar}`)
