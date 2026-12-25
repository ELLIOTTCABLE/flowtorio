import {$, fs, glob, usePowerShell} from 'zx'

if (process.platform === 'win32') usePowerShell()

// TSTL never deletes stale output, which `require()` would still find
for (const mod of await glob('*', {cwd: 'mods', onlyDirectories: true})) {
   await fs.remove(`mods/${mod}/${mod}`)
   await fs.remove(`mods/${mod}/shared`)
}

for (const project of await glob('src/**/tsconfig.json')) {
   const {stdout} = await $({verbose: true})`tstl -p ${project}`

   // TSTL exits 0 on its own warnings, e.g. for relying on `0` being falsy
   if (stdout.includes('warning TSTL')) throw new Error(`${project} built with warnings`)
}
