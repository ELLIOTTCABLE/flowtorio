import {spawnSync} from 'node:child_process'
import {readdirSync, rmSync} from 'node:fs'
import {basename, dirname, join, sep} from 'node:path'

const root = dirname(import.meta.dirname)
const tstl = join(root, 'node_modules/typescript-to-lua/dist/tstl.js')

const stages = readdirSync(join(root, 'src'), {encoding: 'utf8', recursive: true})
   .filter(path => basename(path) === 'tsconfig.json')
   .map(path => dirname(path))
const mods = new Set(stages.map(stage => stage.split(sep, 1).join()))

// TSTL leaves output behind when its source is deleted, and `require()` would still find it
for (const mod of mods)
   for (const output of [mod, 'shared'])
      rmSync(join(root, 'mods', mod, output), {force: true, recursive: true})

for (const stage of stages) {
   const {status, stdout} = spawnSync(
      process.execPath,
      [tstl, '-p', join('src', stage)],
      {
         cwd: root,
         encoding: 'utf8',
         stdio: ['ignore', 'pipe', 'inherit'],
      },
   )
   process.stdout.write(stdout)

   // TSTL exits 0 on its own warnings, e.g. for treating `0` as falsy, which it isn't in Lua
   if (status !== 0 || stdout.includes('warning TSTL')) {
      console.error(`FAIL: ${stage} did not build cleanly`)
      process.exit(1)
   }
}
