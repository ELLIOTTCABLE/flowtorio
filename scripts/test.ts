import {spawnSync} from 'node:child_process'
import {readdirSync, readFileSync, rmSync} from 'node:fs'
import {dirname, join, sep} from 'node:path'

const root = dirname(import.meta.dirname)
const filters = process.argv.slice(2)
const resultsFile = join(root, '.build/factorio/test-results.json')

function fail(message: string): never {
   console.error(`FAIL: ${message}`)
   process.exit(1)
}

function assertEveryTestIsRegistered(mod: string) {
   const main = readFileSync(join(root, 'src', mod, 'control/main.ts'), 'utf8')

   for (const path of readdirSync(join(root, 'src', mod), {
      encoding: 'utf8',
      recursive: true,
   })) {
      if (!path.endsWith('.test.ts')) continue

      const luaPath = path.replace(/\.test\.ts$/, '_test')
      const luaModule = [mod, ...luaPath.split(sep)].join('.')
      if (!main.includes(`'${luaModule}'`))
         fail(`${luaModule} is not registered in src/${mod}/control/main.ts`)
   }
}

function countPassed(): number {
   const results: unknown = JSON.parse(readFileSync(resultsFile, 'utf8'))
   if (
      typeof results === 'object' &&
      results !== null &&
      'summary' in results &&
      typeof results.summary === 'object' &&
      results.summary !== null &&
      'passed' in results.summary &&
      typeof results.summary.passed === 'number'
   )
      return results.summary.passed

   return fail(`${resultsFile} has no count of passed tests`)
}

const mods = readdirSync(join(root, 'mods'), {withFileTypes: true})
   .filter(entry => entry.isDirectory())
   .map(entry => entry.name)

let passed = 0
for (const mod of mods) {
   assertEveryTestIsRegistered(mod)

   rmSync(resultsFile, {force: true})
   const cli = join(root, 'node_modules/factorio-test-cli/cli.js')
   const {status} = spawnSync(
      process.execPath,
      [cli, 'run', '--mod-path', join('mods', mod), ...filters],
      {cwd: root, stdio: 'inherit'},
   )
   if (status !== 0) fail(`${mod}'s tests`)
   passed += countPassed()
}

// not implied by the exit status: FactorioTest exits 0 if a filter matches nothing
if (passed === 0) fail('no tests ran')
