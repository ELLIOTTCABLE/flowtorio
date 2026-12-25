# Shared brief: prior art for in-world annotation layout

Round 1. Three parallel fronts, one agent each. Your dispatch prompt names your front.
This is a gather-and-grade round. Later rounds narrow, using what you find.

## Read first

1. `~/.claude/skills/interactive-research/SKILL.md`, in full. It governs how you find, read, grade and register sources.
2. `INITIAL-EXPLORATION.md` at the repository root: sections 1, 3.6 to 3.8, 4, 6.4 and 8. The rest is optional.
   Where this brief and that document differ, this brief is newer.

## The product, briefly

`flowtorio` is a Factorio mod. The player asks about a conveyor belt; it draws, in the game world, what each belt
lane may carry and where that came from. `lil-signs` is a companion mod whose signs let authors state lane contents.

Two audiences:

- **Newcomers**, who want a prettier belt-flow highlighter that also knows which items inserters put on a belt.
  Showing flow is the primary job.
- **Blueprint designers**, who want the static analysis: provenance, asserts, contradictions, "unknown items may be here".

## The layout problem

Attach variable-size, partly elidable annotations to a network whose geometry is fixed, in the same dense space
the network occupies.

- **The network cannot move.** Methods whose main lever is moving nodes or rerouting edges are out of scope,
  except for how they label.
- **An anchor is an interval, not a point.** A run has one value along its length: a label may slide, repeat, or appear once.
- **Two lanes run in parallel in one tile**, with different contents. A label must identify belt, lane and direction.
- **On-belt is the normal case.** Most labels should be drawn on the belt, as part of the line (`-->:iron-plate:>--`).
  Trouble starts when the segment is too short or the contents too long. Then labels compact, spill beside the belt,
  or move away with an arrow to what they describe.
- **Labels must stay near what they describe.** Slight overflow past the viewport is acceptable. Making the player
  walk to read a label is not.
- **Views:** a player walking through the build with part of it on screen, and a designer working in the zoomable map view.
- **Stability matters.** Constant relayout would be nauseating. There are natural moments to redraw: entering map view,
  zooming out until the world becomes a block chart and back in, changing surface.
- **Platform:** Lua, a per-tick work budget, sprites, text and lines only. No text measurement, no occlusion query.
  Free space comes from entity queries into an occupancy grid.

## Working hypotheses (the humans' and conductor's guesses; try to break them)

- H1. Content selection and placement can be mildly two-phase: selection emits a small ranked list of variants per label
  (full, compact, icon plus count), and placement picks among them without calling back. Full two-way reflow is unnecessary.
- H2. In mature systems, much of the value comes before placement: what to show, where to restate it, how to degrade.
- H3. Failure ranking, worst first: misattributed label; silently omitted label; hidden flow structure (direction, junctions,
  side-loads); visibly truncated label; ugliness. The order of the middle items may depend on the audience.
- H4. Greedy placement with priorities and an escalation ladder (on-line, compact, adjacent, leader) is good enough.

## What to extract from each system

The high-level shape matters more than clever algorithms. For each system worth keeping, look for:

1. pipeline stages, and whether information flows backward between them;
2. hard constraints against soft ones;
3. degradation order when things do not fit;
4. how an omission is signalled to the reader, if at all;
5. stability across pan, zoom, time and edits;
6. how human placements or overrides enter;
7. evidence that it works: user studies, operational experience, documented regrets;
8. arguments that annotating in place was the wrong choice (hover, side panel, detached view).

"The source does not say" is a useful answer. Do not infer a design from a product's appearance.

## Mechanics

- **Role:** you are a subagent. Register everything as `graded-by: subagent`.
- **Research directory:** `.claude/research/annotation-layout`. Register with `new-source.sh`; it is safe to run in parallel.
  Check `sources.json` before registering, since another front may already hold the source.
- **Notes:** write to `frontN-notes.md` in that directory, in the SKILL.md notes format (Findings, then Citations with
  verbatim excerpts). Do not run `new-turn.sh`; the conductor owns the turn file.
- **Validation:** run `validate.sh` last. Fix errors in your own notes only; other fronts may be mid-write.
- **Search:** load tools with ToolSearch. Kagi is `mcp__kagi-ken-mcp__kagi_search_fetch`; Exa is
  `mcp__claude_ai_Exa__web_search_exa` and `mcp__claude_ai_Exa__web_fetch_exa`. Prefer Kagi; use Exa for descriptive queries.
  Use `gh` for GitHub. There is no `mcp-fetch` here: fetch full pages with `curl`.
- **PDFs:** `pdftotext` is not installed. This was tested and works:
  `gs -q -sDEVICE=txtwrite -o out.txt in.pdf` (ignore the Fontconfig cache errors). If figures matter, render those
  pages with `gs -q -sDEVICE=png16m -r100 -dFirstPage=N -dLastPage=N -o page.png in.pdf` and view them with Read.
- **Scratch files:** use `$TMPDIR`, not the repository.
- **Paywalls:** look for an open copy (author page, institutional repository, preprint). If a key source stays unreachable,
  do not grade it. List it in your report so the human can fetch it.
- **Limits:** do not install anything, commit, or edit files outside the research directory. Put no personal or project
  details in outside requests. Respect robots.txt and rate limits.
- Read each registered source in full. For a very large manual or codebase, register the relevant chapter or file where
  it has its own URL, and state in `grading-reasoning` exactly what you read.
- Prefer a dozen sources read properly to thirty skimmed. Stop when new sources repeat the old ones.

## Report back

At most about 900 words; the detail belongs in your notes file.

1. The model ID you are running as.
2. The three to six findings most likely to change our design, each with slugs and a certainty word
   (+SURE, ~SUSPECT, -GUESS, --WONDER).
3. What you found for and against H1 to H4. Say so plainly if you found nothing.
4. The two or three sources the conductor should read in full, and why.
5. Dead ends, unreachable sources, and leads for a later round.
6. Anything you did differently from this brief, stated as a deviation.
