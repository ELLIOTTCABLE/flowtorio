# Project structure, testing, CI and release: final report

2026-12-24. Factorio 2.1.28, FactorioTest CLI 3.9.0 with its mod built from source (3.2.1), FMTK 2.0.10,
EmmyLua 0.25.1. Follows `turn01-2026-12-24-notes.md`. The choice of Lua or TypeScript is out of scope.

**Partly superseded** by the choice of TypeScript (see `typescript-vs-lua.md`), tried in a second throwaway repo:

- Sections 1 and 2: no links, no FMTK `extra`. TSTL compiles `shared/` into each mod's own folder.
- Section 3: no separate test mod. Tests compile into the mod they test, and FMTK's `ignore` leaves them out of the zip.
- Section 4: belt-visualizer is a reference, not an import.
- Section 5: TypeScript replaces EmmyLua and StyLua. And no submodule: this repo uses SHA-256 object IDs, and Git can't
  record a SHA-1 repo such as FactorioTest as a submodule of one. `[bootstrap.repos]` in `mise.toml` pins it instead.

FactorioTest's gaps, the CI rules and the platform notes still stand.

Markers: **[ran]** I executed it on macOS in a throwaway monorepo; **[read]** read in source or docs;
**~SUSPECT** / **-GUESS** inferred.

## 1. Layout

```
flowtorio/
├── mods/
│   ├── signs/                 shipped; info.json, control.lua, data.lua, changelog.txt, ...
│   │   └── shared -> ../../shared     generated link, gitignored
│   ├── visualizer/            shipped; the belt-visualizer fork, same shape
│   └── tests/                 never shipped; register.lua, suites/, fixtures
├── shared/                    layout and lane-value code; no game calls
├── tests/combos/              signs/ visualizer/ both-signs/ both-visualizer/, each with a factorio-test.json
├── scripts/                   link, test, package, test-package (Node)
├── .build/                    all generated output: game data dirs, typedefs, zips
├── package.json  mise.toml  stylua.toml  .emmyrc.json
└── .github/workflows/ci.yml
```

- `mods/` with one folder per mod matches Cybersyn 2 [read].
- The checkout is synced between machines, `.git` included, and occasional conflicts are acceptable (author's decision).
  So no new Syncthing ignores: `scripts/link` must instead be safe to re-run and repair a missing, stale or
  wrong-platform link, and every test and package command runs it first. `.build` and `node_modules` are already ignored
  there [read].

## 2. Sharing code between two standalone mods

Link `shared/` into each mod for development. At packaging time, leave the link out and pull the real files in with
FMTK's own options:

```json
"package": {
   "ignore": ["shared", "shared/**"],
   "extra": [{ "root": "../..", "glob": "shared/**" }]
}
```

- [ran] Both zips contain `shared/layout.lua`, and both pass the test suite as zips.
- [ran] **Without `extra`, FMTK exits 0 and packages `shared` as a broken entry.** Hence rule 4.1 below.
- Node's `fs.symlinkSync(target, link, "junction")` makes a junction on Windows and a symlink elsewhere. FactorioTest and
  Cybersyn 2 both do this [read].
- Rejected: a third library mod (players would have to install it); a git submodule (Cybersyn 2 does this, but only pays
  off across repos); copying on every edit (stale copies).

## 3. Tests

### Where they run

Each shipped `control.lua` ends with:

```lua
if script.active_mods["factorio-test"] and script.active_mods["flowtorio-tests"] then
   require("__flowtorio-tests__/register")("signs")
end
```

`register.lua` calls `require("__factorio-test__/init")({ "__flowtorio-tests__/suites/signs" }, ...)`.

[ran] The suites live in an unshipped mod, yet execute in the shipped mod's own Lua state: same `script.mod_name`, same
`storage`, same module instances. The cost is three inert lines in the released mod.

### Combinations

FactorioTest tests one mod per run, so "both installed" needs two runs. [ran] All four combinations passed, about 1.1 s
each, and can run in parallel **if each has its own config directory** (see 6.3).

### Kinds of test

| Kind | What |
|---|---|
| Pure | Layout and lane values, on Factorio's Lua, with hand-computed expectations |
| Oracle | A slow, obvious lane-flow checker compared with the real one on generated belts |
| World | Signs, ghosts, blueprints, rotation, events |
| Reload | `after_reload_mods`, for anything kept in `storage` |
| Package | The whole suite against the built zips |
| By hand | Rendering, hover, flip feel, undo; use `--graphics --step` |

The oracle test is my proposal; the nearest precedent is factorio-ballet's separate design validator [read].

### What failure looks like [ran]

| Case | Exit |
|---|---|
| Failed assertion | 1 |
| Async test that never finishes | 1, at its tick timeout |
| Infinite loop | 1, about 12 s with an 8 s output limit |
| **Filter matches no tests** | **0** |

## 4. Build and release

1. **Test the zip, then upload that same zip.** Never rebuild between the two.
2. Use `fmtk package` and `fmtk upload` separately. **Don't use `fmtk publish`:** it commits, tags, bumps and pushes
   unless told otherwise [read]. Its tag name defaults to the bare version; it can include the mod name, but the
   setting belongs to FMTK's own configuration.
3. Version the mods independently; tag as `signs-v0.1.0` and `visualizer-v0.1.0`.
4. You run the release locally. `fmtk upload` reads `FACTORIO_UPLOAD_API_KEY` [read], so `op run` can supply it, as your
   VariantHotkeys script does with its own variable. No publishing key in CI.

### Importing belt-visualizer

Import 2.1.4 unmodified as its own commit, reformat in a second commit, then change behaviour. Upstream's recent history is
release-sized commits, so preserving it buys little. The portal says MIT but the repo has no LICENSE file [read]: add the
MIT text with _CodeGreen's name.

## 5. Checks and CI

- **EmmyLua**, with Factorio typedefs generated from the game's bundled docs:
  `fmtk luals-addon --docs runtime-api.json --protos prototype-api.json`. [ran] Works offline.
- [ran] On unmodified belt-visualizer: 1 error, 50 warnings, 6 hints, in 0.2 s. Gate on errors for the fork at first
  and on warnings for new code.
- **StyLua**, which supports your 3-space indent.
- Pin Node, StyLua and EmmyLua with mise. StyLua is in mise's registry; I found no EmmyLua entry, so it needs mise's
  GitHub backend (~SUSPECT it works; not tried).

| Job | Runner | Does |
|---|---|---|
| check | Linux | EmmyLua, StyLua |
| test | Linux, pinned Factorio | Four combinations from source, then from zips |
| newest | Linux, scheduled | The same, on the current stable and experimental releases |
| windows | Windows | Link, package, inspect the zip contents |

- Windows CI cannot run the game: the free headless build is Linux-only [read: RedMew docs].
- CI tests what CI builds: no mod-portal downloads and no Factorio credentials (author's decision, for security and
  reproducibility). Pull requests from forks then work too.
- FactorioTest comes in as a git submodule at a pinned commit, with its CLI and its mod both built from that commit. This
  also stops the two drifting apart, and lets us point at our own fork while a fix is waiting upstream. [ran] A source
  build works on macOS and is what every result here used. Its cost is FactorioTest's TypeScript toolchain in CI.
- Pin the Factorio headless version and verify the archive's SHA-256. The scheduled job is what notices new releases, so
  one can't break an unrelated commit. Stable and experimental are both 2.1.28 today; run once when they match.
- A future third-party mod dependency would need the same treatment: built or vendored, not downloaded.
- Until there is a third-party mod dependency, run with `--no-frozen-lockfile` (see 6.2).

## 6. FactorioTest: gaps worth contributing

1. [ran] A filter that matches nothing exits 0. Factory Planner and Cybersyn 2 both treat this as failure.
2. [ran] Locally linked mods are written to the lock file, so bumping a sibling mod's version fails CI until it is
   regenerated. `--no-frozen-lockfile` avoids it.
3. [ran] Parallel runs sharing a config directory can corrupt the lock file.
4. [read] Only the mod under test can be given as a path. Sibling mods must be linked by hand, which is most of what
   `scripts/link` would do.
5. [read] No API can apply an undo (issue #5, open). This blocks automating your "undo after a deconstruction planner"
   check. The maintainer prefers asking Wube for an API; a forum request exists.

Items 1 to 3 look small. Open an issue before any pull request: the project is essentially one maintainer.

## 7. Platforms

| | Tests | Graphical runs |
|---|---|---|
| macOS | [ran] | Supported [read] |
| Windows, native Node | Supported [read] | Supported [read] |
| WSL shell, Windows Node and game | ~SUSPECT works; see below | ~SUSPECT works |
| WSL, Linux Node and headless game | ~SUSPECT works like CI | No |

### Launching from a WSL shell

The author's habitual setup on Windows is a WSL zsh prompt beside native VS Code and native Factorio. It must stay
possible.

- Linux Node can't drive `factorio.exe` through FactorioTest: it passes its own paths straight to the game [read], and
  those would be Linux paths.
- So cross over one step earlier. Under WSL, our scripts re-run themselves with Windows `node.exe`; from there it is an
  ordinary native Windows run, with Windows paths, junctions and `node_modules`. No `wslpath` translation of individual
  arguments, unlike compaktcircuit's `run-tests.sh`.
- This needs the checkout on a Windows drive, which native VS Code and Factorio want anyway, and Node installed on
  Windows. One checkout then serves both shells.
- Constraints to keep: our scripts are Node, not shell; they take no absolute paths from the calling shell; and
  dependencies are installed by Windows Node.
- Environment variables don't cross by default; any we rely on must be listed in `WSLENV`.

## 8. Not verified

Windows, WSL, graphical mode, the CI workflow, and the released `factorio-test` 3.2.0 (I used a source build of 3.2.1).

## 9. Sources

Grades: A is primary and directly on point; B is primary with a caveat.

| Grade | Source | Read | Why not higher or lower |
|---|---|---|---|
| A | [FactorioTest](https://github.com/GlassBricks/FactorioTest) | Docs; CLI mod-handling code; issue 5 | Official, and run here |
| A | [FMTK](https://github.com/justarandomgeek/vscode-factoriomod-debug) | `doc/package.md`; package, upload, most of publish | Official, and run here |
| A | Factorio 2.1.28 `--help`, changelog, `runtime-api.json` | Relevant parts | First party |
| A | [Factory Planner](https://github.com/ClaudeMetz/FactoryPlanner) `tests/` | Runner, README, samples | Mature and actively tested |
| B | [Cybersyn 2](https://github.com/project-cybersyn/cybersyn2) | Runner, AGENTS.md, layout | Its in-engine suite is a week old |
| B | [RedMew](https://github.com/Refactorio/RedMew) | TESTS.md, CI, runner | Recent work is mostly AI-attributed |
| B | [Clusterio](https://github.com/clusterio/clusterio) | CI only | Not a mod |
| B | [PlanetsLib](https://github.com/danielmartin0/PlanetsLib) | Part of its CI workflow | Different test framework |

[KaidenP/factorio-mods](https://github.com/KaidenP/factorio-mods) was discarded: two weeks old, and its claim that mods
cannot `require` each other's code is false [ran].
