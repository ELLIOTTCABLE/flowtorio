// not an `import`: that would crash for players without `factorio-test`
declare function require(
   path: '__factorio-test__/init',
): typeof import('__factorio-test__/init')

export function registerTests(luaModules: string[]) {
   if ('factorio-test' in script.active_mods)
      require('__factorio-test__/init')(luaModules)
}
