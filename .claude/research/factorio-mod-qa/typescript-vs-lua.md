# TypeScript or Lua for the mods

2026-12-24. **Decided: TypeScript, through TSTL.** The author chose this against the recommendation below, because:

1. Expressive types are a design tool, not only a correctness one: they make code document its own intent.
2. TSTL is alive enough that somebody is likely to solve TypeScript 7 support, if not today.
3. Not evolving belt-visualizer's code is an advantage. Our needs differ enough that it serves better as a reference, and
   building from scratch lets us use current best practice.

The rest of this file is the evidence and the recommendation as they stood before that decision.

Compared: TypeScript through TypeScriptToLua (TSTL) 1.37.6 with typed-factorio 4.9.0, against plain Lua with EmmyLua
annotations checked by `emmylua_check` 0.25.1. Markers: **[ran]** measured here; **[read]** from the repos, npm or
GitHub; **~SUSPECT** inferred.

## Is it alive?

| Project | Commits 2025 / 2026 | Last | People |
|---|---|---|---|
| TSTL | 36 / 64 | 2026-12-20 | Several contributors; Perryvw releases |
| typed-factorio | 83 / 37 | 2026-12-23 | One maintainer, also FactorioTest's |
| emmylua-analyzer-rust | 2,044 / 1,006 | 2026-12-23 | One lead, several contributors |

- typed-factorio had 2.1.28 support in its repo on the game's release day; the newest npm release is 4.9.0
  (2026-11-17).
- npm downloads rose about fivefold in a year for both TSTL and typed-factorio. Automated installs could explain that.

## Is it popular for Factorio?

No. [read] GitHub code search found 47 public repos using the Factorio typings; 13 had commits since July, and several of
those are tools or the typings themselves. The largest real mod, Staged Blueprint Planning, is by typed-factorio's author
and had 9 commits in that time. [ran] None of the author's 66 installed mods shows signs of TSTL output. Every other
established mod surveyed in `turn01-2026-12-24-notes.md` is plain Lua.

## The structural risk: TypeScript 7

- [read] TSTL requires exactly `typescript` 6.0.2. TypeScript 7 (July 2026) is a Go rewrite that removed the JavaScript
  compiler API TSTL is built on. The last 6.0 release was in April.
- [read] I found no upstream issue or pull request about it. That is absence of evidence: they may discuss it elsewhere.
- [read] It looks solvable. A private fork ported TSTL to 7.1.2 on 2026-12-21, reporting identical output on all 1,412
  snapshots, but with much slower tests and none run on Windows or Linux.
- A pinned 6.0.2 keeps working. The cost is drifting from editors, linters and typings that move on.

## Runtime cost [ran]

One lane-propagation kernel, 400 nodes, 3,861 merges, inside Factorio 2.1.28; 12 rounds, two runs, noisy.

| Version | Fastest | Typical |
|---|---|---|
| Hand-written Lua | 8.7 ms | 9-14 ms |
| Lean TypeScript (`LuaMap`, `LuaSet`, `$range`) | 8.7 ms | 9-14 ms |
| Idiomatic TypeScript (`Map`, `Set`, classes, spread) | 78 ms | 90-100 ms |

Lean TypeScript compiles to nearly the same Lua. Idiomatic TypeScript is roughly nine times slower, because JavaScript
collections are emulated. The compile took about a second.

## Strictness [ran]

The same 15 planted mistakes in both languages.

| | Caught | Missed |
|---|---|---|
| TypeScript, strict | 15 | - |
| EmmyLua | 13 | Assigning nil to a non-nil field; writing to a readonly field (no such annotation) |

EmmyLua caught misspelled API and event fields, possible nils, a missing union case, a number passed as a newtype, wrong
enum values and missing required arguments. Small hand-made sample: it says nothing about heavier generics.

## Recommendation

Annotated Lua, with `emmylua_check` as a gate.

- **What failure costs.** If EmmyLua dies we lose a checker. If TSTL dies we lose our source language.
- **The visualizer is a Lua fork.** TypeScript means translating it before changing it.
- **Contributors** to Factorio mods overwhelmingly write Lua.

The cost is weaker types exactly where the project is most algorithmic. If that matters more, TypeScript is viable on
these terms: lean style only, with JavaScript collections banned by lint; `typescript` pinned; and generated Lua kept
readable enough to take over by hand.

Mixing them (TypeScript for `shared/`, Lua elsewhere) looks worst: TSTL's output carries no annotations, so types would be
lost at the boundary we most want checked (~SUSPECT; not tried).

Would change the recommendation: TSTL shipping TypeScript 7 support.
