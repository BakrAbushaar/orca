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

// extractAll also reads the files kept in <asar>.unpacked.
asar.extractAll(officialAsar, src)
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
