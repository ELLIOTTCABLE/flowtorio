// An `import` would run unconditionally, and fail for every player without `factorio-test`
declare function require(
   path: '__factorio-test__/init',
): typeof import('__factorio-test__/init')

if ('factorio-test' in script.active_mods) {
   require('__factorio-test__/init')(['lil-signs.control.main_test'])
}
