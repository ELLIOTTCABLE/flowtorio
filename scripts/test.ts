import {$, argv, fs, glob, path, usePowerShell} from 'zx'

if (process.platform === 'win32') usePowerShell()

// without this, FactorioTest downloads its own mod with the player's saved login
await fs.ensureSymlink(
   path.resolve('.build/FactorioTest/mod'),
   path.resolve('.build/factorio/mods/factorio-test'),
   'junction',
)

let ranAny = false
for (const mod of await glob('*', {cwd: 'mods', onlyDirectories: true})) {
   const main = await fs.readFile(`src/${mod}/control/main.ts`, 'utf8')
   for (const test of await glob(`${mod}/**/*.test.ts`, {cwd: 'src'})) {
      const luaModule = test.replace(/\.test\.ts$/, '_test').replaceAll('/', '.')
      if (!main.includes(`'${luaModule}'`))
         throw new Error(`${luaModule} is not registered in src/${mod}/control/main.ts`)
   }

   const run = ['.build/FactorioTest/cli/cli.js', 'run', '--mod-path', `mods/${mod}`]
   const {stdout} = await $({verbose: true})`node ${run} ${argv._}`
   ranAny ||= /[1-9]\d* passed/.test(stdout)
}

// not implied by the exit status: FactorioTest exits 0 if a filter matches nothing
if (!ranAny) throw new Error('no tests ran')
