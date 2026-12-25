human-managed. do not edit, but suggestions in chat acceptable.

## Style
- 3-space indentation; idiomatic-but-modern in style/flavour where appropriate.
- lean towards heavy Mise usage, standardize on `mise.toml` where possible. exceptions are definitely allowable, e.g. devDependencies that include typings.
- cheat off of my `excmd` and `ocaml-string-convert` for style/taste. `Dorc` is also a more recent reference, but it's extremely heavy on the LLM-assistance, so grain-of-salt.

## Engineering
- lean heavily on typings: strictness, static-verification, and expressive/self-documenting thru types is appreciated.
- TDD up to a point. need not reach 100% branch-coverage, but in spirit, full TDD: decide on concrete goals, *then* write failing tests, *then* build to pass the test.
- correctness-infrastructure should aim higher than 'game mod' standards, but lower than 'battlefield-bound corporate product.' Use it where it serves us but minimize ceremony.
- lock & pin dependencies where appropriate.

### TypeScript, Lua, & Factorio
- be wary of TSTL/Lua quirks. you're not writing normal TypeScript.
- FactorioTest is mildly in-scope; we're (afaict) the only user other than the author, so it may be chafe-y. don't work around, bubble up to the human for possible report, but it's low-priority and shouldn't derail progress.
