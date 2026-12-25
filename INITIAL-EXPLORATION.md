# Belt signs and flow visualizer: product design

Status: design, plus one throwaway API spike. No product code exists.
Target: Factorio 2.1 (checked against the locally installed 2.1.28).
"Signs mod" and "visualizer" are working names.

How to read the confidence markers:

- **[tested]** observed in the spike (section 11).
- **[docs]** checked against the local `runtime-api.json` / `prototype-api.json` for 2.1.28.
- **[code]** read in belt-visualizer 2.1.4 source.
- **[belief]** from memory of how the game behaves; not checked.
- **[open]** not yet decided or not yet tested (collected in section 14).

Sections 1 to 10 are the design. Section 11 is what was tested. Section 13 holds the paths not taken.

## Scope of the first release

The first release is the original plan: two mods, signs and a visualizer.

- **One kind of sign: the description** (3.6). It carries the most common meaning of a label, "these are on this lane". It is slightly more certain than the same information read from base-game labels, because it is deliberate, per lane, and correct under rotation.
- **The visualizer** shows what may be present on each lane and where that came from, drawn from signs, base-game labels, fixed filters on inserters and splitters, and the recipes of machines that feed a belt.
- **Numbers** are stored and shown as the author wrote them. Nothing is computed from them.

Everything else in this document is design room, reserved so that the first release's data model and conventions do not rule it out: the other sign types, assert and its badges, ratings and bounds, bottlenecks, checks where signs meet, wired signs, the solver, fluids, and the area report. Section 15 marks where the first release ends.

---

## 1. Purpose

Labelling belts is for recall and sharing: saying what a blueprint's lanes carry, what it expects as input and what it promises as output. Deciding and documenting that "API" is part of blueprint work, and is the primary reason the product exists. Predicting what an unlabelled layout carries is the secondary one.

Today labels are constant combinators or display panels. The product addresses four problems with them:

1. **Lane labels are directional.** A combinator shows two items as "first left, second right" in screen space. Rotate the blueprint 180° and it is wrong; on horizontal belts it means nothing.
2. **Nothing at a glance for multi-item belts.** A display panel gives multi-line text with inline icons on hover, and one icon plus one line in alt mode. One icon cannot describe a lane carrying several items, let alone two lanes. Signs match the display panel on text and exceed it on the at-a-glance set.
3. **Physical cost.** A label occupies a tile, so it costs underground belts and complicates tight layouts.
4. **Mod-dependent blueprints don't get shared.** A blueprint must keep working for players without the mods. It does: the machinery imports intact. Labels made with signs do not reach those players, so an author who needs the labels themselves to reach everyone uses base-game labels, which the visualizer also reads.

### Non-goals

- Modelling inserter throughput, timing or backpressure.
- Measuring actual item flow.
- Writing computed contents into blueprints at capture. Blueprints are often deliberately generic; the author places the labels.
- Always-on or hover-triggered flow calculation.
- Reproducing circuit-network semantics. The product borrows the combinator's GUI and data shape; its calculations are its own.

---

## 2. Product shape: two mods, one repo

<!-- superseded: the visualizer is `flowtorio`, written from scratch in TypeScript; belt-visualizer is a reference, not a fork base (so §10's "for the fork" is only a cheat-sheet). The signs mod is `lil-signs`, and is pluggable: `flowtorio` reads flow-data from any in-world entity through a generic interface, and only the sign-rendering code is specific to our signs. -->

| | Signs mod | Visualizer |
|---|---|---|
| What it is | Placeable, collisionless sign entities, one per kind of claim | A fork of belt-visualizer (MIT) |
| Adds prototypes | Sign entities and items, one marker virtual signal | Ideally none beyond the fork's hotkey |
| Works alone | Yes: signs render themselves | Yes: reads base-game labels and inferred sources |
| When both installed | Data and placement only; its rendering stands down | Renders all signs always; computes and draws flow on hotkey |

Both live in one monorepo. Sign layout and drawing code is written once and copied into both mods at build time, because each must work standalone. The signs mod checks `script.active_mods` at load and stops rendering when the visualizer is present.

| Reader has | Sees |
|---|---|
| Neither mod | Base-game combinators and panels as today. Signs are absent. The blueprint functions normally. |
| Signs only | Signs, rendered correctly per lane and direction. No flow. |
| Visualizer only | Flow derived from base-game labels, filters and recipes. A predictive tool. |
| Both | Authoring, flow, asserts with badges, autofill, feasibility checks. |

---

## 3. Signs mod

### 3.1 Entity

A clone of the constant-combinator prototype type with an empty collision mask. It can be created on a belt tile without affecting the belt; a vanilla combinator cannot **[tested]**.

The combinator type supplies, with no custom GUI:

- signals with integer counts, in multiple sections;
- a per-section `active` flag and a per-section `multiplier` (fractional values allowed, editable in the GUI) **[tested]**;
- a free-text description with inline icons, editable in the GUI;
- the vanilla editing GUI, settings copy/paste, blueprinting and undo.

Blueprints carry all of it (sections, multiplier, active flag, description) and it survives ghost revive **[tested]**.

Writing no GUI code that the base game already provides is a design constraint.

**By default a sign is pure annotation.** It cannot be wired, is placed instantly, and cannot be damaged, so removing it can never change how a blueprint behaves.

**Wired signs are a later option, off by default.** With it on, a sign becomes a proper built entity with the same trade-offs as a constant combinator (a recipe, construction, damage) and can feed a circuit network while still describing its lane. Example: the signs declaring a blueprint's inputs and outputs double as the thresholds for that build's alarm logic, with one source of truth. A blueprint that depends on wired signs no longer works unchanged without the mod; that is the author's choice.


The sign needs its own, mostly transparent graphics; the stock combinator sprite covers the belt **[tested]**.

### 3.2 Placement

- **Free:** ghosts are script-revived on creation and signs are script-removed when marked for deconstruction. No item delivery, no bots. Scripted removal is registered with the player's undo stack (`LuaEntity.destroy` takes `player` and `undo_index` **[docs]**) so that undo restores the sign **[open]**.
- **Anywhere:** a sign's meaning comes from what is under it.
  - **Belt tile:** labels one lane, chosen by the sign's facing (3.3).
  - **Inserter:** declares what that inserter handles, for cargo a whitelist cannot express.
- **Native tooling:** being a real entity, it works with copy/paste, deconstruction planners and bulk removal.
- **Duplicates:** a player can place two signs with the same facing on one tile **[tested]**. The mod rejects or merges the second.

### 3.3 Lane selection by facing

A sign faces perpendicular to the belt, toward the lane it labels. Two signs on one tile label both lanes.

- Two signs with different facings coexist on a tile **[tested]**.
- Blueprint rotation turns sign facing with the belt **[tested]**.
- A script-driven horizontal flip mirrors facing (west becomes east) **[tested]**. Blueprint-cursor flip is expected to match **[open]**.
- Re-pasting a blueprint over existing signs creates no duplicates **[tested]**.

**A sign follows the entity under it; the player never rotates a sign directly.**

- **Rotate key on a sign:** the mod undoes the sign's rotation and applies the rotation to the entity underneath. The sign then follows that entity.
- **Rotating the belt underneath:** its signs turn with it, each staying on its lane.
- **Flip:** the two signs on a tile flip as a pair, swapping sides. What the flip key does when hovering a sign is to be seen in-game; cutting, flipping and pasting the belt section with its signs always works.
- **Placement and paste edge cases:** a sign that ends up naming no lane is turned to a sane facing by a handler at place time or blueprint time. The details are tuning.
- **Over other entities (inserters):** the sign's facing carries no meaning. Rotation falls through to the entity and the sign follows. Flipping an inserter can change which lane it drops onto, and so which lane its addition applies to.

### 3.4 Selection box

Each sign's selection box is offset toward its facing side, with selection priority above the belt. The box rotates with the entity, so each lane's sign is selectable on its own side **[tested]**.

Size: half the tile wide (the facing side) and two-thirds of the tile long, centred. That leaves the first and last sixth of the tile for selecting the belt. The offset approach is tested; these exact dimensions are not **[open]**.

### 3.5 Sections

Every active section of a sign or combinator is a statement (6.2). Deactivated sections are ignored, as the game itself ignores them. Sections are never merged: the same signal in two sections stays two entries.

A hint meant only for human readers goes in the description text (3.7), not in a section.

Section names cannot serve as markers. A section's only name is its logistic group, and group contents are shared force-wide **[tested]**. Multiplier and active state are per section and not shared **[tested]**.

### 3.6 Sign types: what a sign says

A blueprint's interface is a contract: "if you feed this build these inputs, it gives these outputs." One number per signal cannot say which side of that contract a figure is on, or what happens when it is not met. So the kind of claim is carried by the type of sign. Each type is its own entity and reuses the combinator GUI unchanged.

| Type | Claim |
|---|---|
| **Description** | These are on this lane. The default sign, and the meaning given to every base-game label. Says nothing about what else is there, and adds nothing. |
| **Input, required** | The build needs this much to run as rated. |
| **Input, optional** | The build takes up to this much if it is offered. |
| **Output, primary** | The product the build is designed around. It is the one output meant to back up and stop the build when it is not consumed. |
| **Output, must drain** | A by-product that breaks the contract if it backs up. Whoever is downstream must take all of it. |
| **Output, optional** | Dependably available up to this much, but the build has its own use or disposal for it, so backing up is harmless. |
| **Output, by chance** | May or may not appear (quality by-products). Nothing downstream can rely on it. |

A build has one primary output. With modules, inserter timing and belt merges in play, two outputs cannot both be consumed in perfect balance elsewhere; the author chooses which one the build is designed to supply steadily, and every other output is a by-product of one of the other kinds.

**A number on a sign is a rating:** the figure the build runs at when its contract is met. It is a ceiling always, and the actual value when every required input is supplied and nothing that must drain is blocked (7.1).

**Ranges are not entered directly.** A range or a ceiling is expressed by combining statements, and fully specifying one belt may take more than one sign. There is no custom GUI for it.

**Describing twice changes nothing.** Two descriptions on one run that disagree are a contradiction.

**A sign on an inserter says what that inserter adds,** optionally with a number (5.3).

**The type cannot be relied on to read at a glance.** A sign is half a tile and must leave room for its icons. Type is conveyed on hover and in the visualizer's graph, with whatever distinction the graphics can manage.

**Assert.** The signs mod ships one virtual signal as a marker. A sign whose sections include it is a closed description: the lane holds exactly what this sign lists, and nothing else.

- It is how an author states that an item is gone by this point.
- The visualizer gives each assert a derived badge (6.7): **verified** when the analysis proves it, **assumed** when the author is stating something the analysis cannot see, **cannot prove** when the analysis finds a route for something the assert excludes.
- It bounds the upstream walk (6.9).

Assert is sign-only. Assertions are needed inside the guts of a build, which is exactly where base-game combinators do not fit.

### 3.7 Text

The sign uses the combinator's description field (`LuaEntity.combinator_description`) to behave like a display panel:

- **Hover:** the full description, multi-line with inline icons, drawn in-world.
- **Alt mode, no hover:** at least its first line.
- **After the author's text on hover:** the full contents of the lane, section by section, with bounds and sources (6.4). This can be far longer than the few icons per lane that fit in the no-hover view.

Signs have no "show on chart". They are build-local annotations; anything that must be map-visible has room for a real display panel.

`draw_text` renders inline icons with `use_rich_text` but ignores newlines, so each line is its own render object with our own line spacing **[tested]**.

### 3.8 Rendering

All sign visuals are script-rendered; the engine's own alt-mode icons are hidden by setting the prototype's icon scale near zero **[tested]**. Engine icons cannot do the job: two signs on a tile draw at the same spot, and the icon shift does not rotate with the entity **[tested]**.

The sign draws:

- along its placement direction, on its own lane;
- as many icons as the set needs, within layout limits;
- over adjacent cells where necessary.

Mechanics **[docs]**: `rendering.draw_sprite` / `draw_text` with an entity target and offset, `only_in_alt_mode`, per-player visibility. Render objects are destroyed with their target entity.

Change detection:

- `on_entity_logistic_slot_changed` fires for slot edits made in the GUI **[tested]**.
- `on_gui_closed` covers section toggles, multiplier and description edits, which have no event of their own **[docs]**.
- `on_entity_settings_pasted` covers settings paste between entities.
- `on_blueprint_settings_pasted` covers a blueprint stamped over an existing sign, which can change its settings and facing **[docs]**.

### 3.9 Without the mod

An entity whose prototype is missing is dropped when a blueprint is imported; the rest of the blueprint imports **[tested]**. So a blueprint with signs still works for a player without the signs mod, minus the signs.

---

## 4. Visualizer

### 4.1 Interaction

- **Hotkey on a belt segment** requests the graph from that root. It renders in the world and stays.
- **Hotkey on bare ground** clears it. Hotkey on another segment replaces it.
- There is no hover or always-on flow mode.
- **Sign rendering is always on** when the signs mod is present. It needs no flow calculation.

### 4.2 What a request computes and shows

From the root: the value of every lane across the connected graph (section 6), with assert badges and any contradictions found.

Results are drawn as **signposts**: at signs, just after each point where a lane's contents change, and periodically on long runs. A signpost shows a few icons per lane with an overflow count.

The primary interface is drawn in the world: signposts, arrows and hover text. The side panel's rows (`LuaEntity.set_tooltip_field`, which appear in the detailed entity panel as first-class entries **[tested]**) belong to signs, as a secondary place for detail about that sign. They are not written onto belts.

### 4.3 Signs as placement hints

The visualizer places virtual signposts for everything it shows. A physical sign is a priority location for one of them. While a graph is displayed, the best place to draw a sign's contents may move (for example one tile away from dense routing); it returns when the graph is cleared.

### 4.4 Dense regions

Where routing is too dense to place signposts on the belts, signposts go beside the region with arrows to what they describe.

### 4.5 Line colour by belt tier

Each segment's lines take that belt's own colour, so tier changes along a route are visible. This shows the segment's maximum speed class only; it is unrelated to rates.

Belt colour is not available from prototypes: all four vanilla tiers report the same map colour **[tested]**. Colour comes from the compatibility table (section 9) with a speed-based fallback.

### 4.6 Autofill on sign placement

Placing an empty sign on a lane while a displayed graph covers that lane fills the sign with the lane's computed contents, for the author to edit. Because a sign describes and does not add, the filled sign changes nothing downstream. Placing a sign with no graph displayed, or pasting a sign that has contents, leaves it alone. Placing a sign into an active visualization is the request to populate it.

### 4.7 Stretch: area report

Compute the full graph touching every belt segment, inserter and label inside a selected rectangle, instead of from one root. It may be slower because it is rare. It depends on the dense-region layout (4.4). Integration with Rate Calculator or similar mods is a possibility **[open]**.

---

## 5. Label sources

These are the sources of statements. Only an assert and the exact engine mechanics in 6.5 narrow what a lane may hold.

### 5.1 Signs

Per lane, by facing. Semantics as in 3.5 and 3.6. A sign is read whatever its circuit connections or on/off state (3.1).

### 5.2 Base-game combinators and display panels

Read only when they have **no circuit connections** (`LuaWireConnector.connection_count`; an unwired combinator reports zero **[tested]**). This is a defensive heuristic: an unwired combinator is assumed to exist for labelling, a wired one is assumed to be circuit logic. A descriptor that must also take part in a circuit network goes on a wired sign (3.1). Unbuilt ghosts are read too.

All signals in a combinator are treated alike, whatever their type; existing blueprints are unpredictable. A base-game label is read as a description (3.6): these are here, others may be. Any number on it is a rating with no role, so it documents the lane and is checked only against that lane's capacity.

| Placement | Reading |
|---|---|
| **Inline** over an underground span (combinator or panel) | Everything it lists goes to **both** lanes. The community two-item idiom only made sense in the author's original orientation and cannot be recovered after rotation. |
| **Adjacent pair**: one label directly on each side of a belt | Per-lane: the left label is the left lane, the right label the right lane. Correct under rotation and flip by geometry. An empty lane is marked with a placeholder icon. |
| Adjacent but **ambiguous** | Not consumed. A belt needs exactly one label on each side, and a label shared between two belts voids both. `A ‖ B` is a pair. `‖ A ‖ B` is fine: only the second belt has a full pair. `A ‖ B ‖ C` contributes nothing; the human fixes the blueprint. |

The adjacent-pair form realistically fits only at the head of a blueprint, in a "remove after placing" block describing its inputs and outputs.

### 5.3 Inserters

- An inserter dropping onto a belt adds its cargo to one lane. The lane comes from `LuaEntity.get_item_insert_specification(position, mirrored)`, which returns the transport line an item dropped at a map position lands on **[docs]**.
- **Whitelist filter:** adds the filtered items.
- **Unfiltered, taking from a machine with a recipe:** adds that recipe's products. This is the source that works on an existing factory with no labelling at all.
- **Anything else unfiltered:** the cargo is not known, so the lane it feeds becomes open (6.4). Detecting such an inserter is required even where inferring its cargo is not attempted.
- **The base-game way to say "this is added here"** is a filtered inserter beside the line, with or without anything to pick up from. It is cheap, unambiguous, and readable by players with neither mod.
- **Circuit-set filter:** the cargo could be anything on the source side. If the source side is unknown, the lane it feeds becomes open (6.4).
- **Blacklist filters, and source-side inference from an input belt or a chest (stretch, kept separate from the core):** cargo is the source-side set restricted by the filter.
- **A sign on the inserter** replaces inference for that inserter and can give the addition a number.
- **An inserter between two belts is an ordinary carrier** in the graph, with the same walk rules as any other element.
- **An inserter pulling from a belt removes nothing** from that belt. Timing can always miss an item.

Inserters are found by area search around visited belts. The cost is negligible **[tested]**.

### 5.4 Splitter filters

A fixed filter partitions what passes; a circuit-controlled one does not (6.5).

### 5.5 Further sources (stretch)

Mining drills outputting to belts and filtered loaders. Until one of these is modelled, it sets the open flag on the lane it feeds, like any other inflow the model cannot account for.

---

## 6. Model

### 6.1 Principle

**There is no "build" in the model.** Only two things can be analysed: a graph, walked from a single root entity, and a region, a dragged rectangle. A player can check an entire blueprint, or a network that includes it, but not a semantic unit, because semantic units do not have clean boundaries in every situation. Where this document says "build", it means whatever the author had in mind when writing the signs; every check is over the graph or region that was analysed.

The model keeps three things apart: what authors said (statements), the network they said it about (carriers), and what follows (lane values).

Analysis runs forward. Anything not 100% reliable may widen what a lane could hold but never narrows it. Narrowing happens only where the game guarantees it or an author asserts it.

The analysis is a checker of statements, not a predictor of flow. Like a type checker, it can show that a set of statements cannot all be true; it cannot show that a build works.

### 6.2 Statements

One statement per stated section of a sign or combinator, plus one per inference (an inserter filter, later a recipe). A statement keeps everything its source held:

- **Identity:** source entity and section index. Order is meaningful only among sections of the same source.
- **Attachment:** the lane, inserter or pipe it speaks about.
- **Kind:** the sign type (3.6): description, closed description (assert), one of the input or output claims; or *adds* (an inserter, with or without a sign on it).
- **Entries:** each signal with its integer and its original slot position.
- **Carried-through fields:** multiplier, unit state (7.2), logistic group, and whether it was declared by an author or inferred.

### 6.3 Carriers

The network is a graph of carriers:

- **Nodes:** an unbranched lane run, a splitter line, an underground span, an inserter. Each has a physical capacity.
- **Edges:** pass, merge, split, filter, lane exchange.

Fluids fit the same shape with no lanes and one commodity per pipe segment, and are intended to be supported.

### 6.4 Lane value

A lane's value is nested:

1. **Lane:** a set of sections keyed by origin (the statement they came from), plus an **open** flag meaning unknown sections may also be here. Any inflow the model cannot account for sets the flag. The flag can carry a restriction left by a filter: "unknown, but only what this filter admits".
2. **Section:** a set of signals, each *may* or *must* be present, plus the section's multiplier, unit state, group, and declared-or-inferred mark.
3. **Signal:** a lower bound and an upper bound on its rate. Each is either known, with its reason (declared, rated, derived, or physical), or unknown.
4. **Lane-wide:** one range for the total belt space used by everything on the lane, the unknown part included.

Sections stay separate all the way through. That keeps apart things that only look alike: the same item from two origins, in two unit states, declared versus inferred, or budgeted under two group names. It is also what lets a stream that splits and re-merges be recognised as one origin.

An open lane has an unknown upper bound on every per-signal total until an assert or the lane's capacity caps it.

A contradiction is a first-class result: it records the statements involved and the shortfall, and is never rounded away to zero or to "unknown".

**The section and the lane value are different things.** The section is the author's, lives in the game, and is never modified by the analysis. The lane value is what the analysis overlays on it at each place. A section may say 3,600/h of iron plates; further along, after a yellow belt, the overlay says at most 900/h of that section's iron can be here.

Sections are read live, at the moment the graph is requested. A section in a logistic group is shared and synced by the game across every sign that uses the group, per force and per save. That is intended: it is the reason to carry sections as the game has them. A dense display can also collapse a lane's contents to a group name when they match one.

### 6.5 Rules

| Element | Effect on the lane value |
|---|---|
| Straight or curved belt, underground, linked belt | Unchanged. Any item that can spoil also makes its spoil result possible, and loses its own lower bound. |
| Side-load onto a belt, or any merge | Union of the sections; open if either side is open. Lane-wide ranges add. The same origin arriving on both sides adds its bounds. |
| Side-load into an underground entrance | Only one source lane enters. |
| Splitter, plain or priority | Each output receives every section. Each output's upper bounds are the input's. A lower bound survives only as far as the other output cannot take it: the input's minimum less the other output's capacity. |
| Splitter with a fixed filter | Each side keeps every section, restricted to the signals that side's filter admits. An open lane stays open on each side, restricted the same way. The filter is matched in full, including quality. |
| Splitter with a circuit-controlled filter | As a plain splitter. It cannot create items, so anything absent at the input stays absent at both outputs; only the partition is lost. |
| Slower or narrower carrier | See 6.6. |
| Inserter adding to a lane | Adds its section (5.3). An inserter with a circuit-set filter and an unknown source side sets the open flag. |
| Inserter pulling from a lane | No effect on what may be present. Lower bounds on the lane drop to zero from that point. |
| Circuit-enabled belt | No change to what may be present; lower bounds drop to zero. |
| Description | 6.7. |
| Assert | 6.7. |

Splits matter as much as merges. Moving subsets of items through chains of splitters and lane tricks is standard practice and is the main thing the model has to get right.

### 6.6 Bottlenecks

A carrier's capacity is applied where the carrier is, as an action on the value passing through. Nothing about the bottleneck is carried onward.

- **Total within capacity:** if the lane-wide upper bound is at or below the capacity, nothing changes.
- **Total may exceed capacity:**
  - the lane-wide range is capped at the capacity;
  - each signal's upper bound is capped at the capacity (any one section might be the one that gets through);
  - each signal's lower bound falls to whatever capacity is left after every other signal on the lane takes its maximum, and to zero on an open lane;
  - a signal whose lower bound reaches zero goes from *must* to *may*.
- **Total must exceed capacity:** if the lane-wide lower bound is above the capacity and the run has no other exit, the statements upstream cannot all be true. A contradiction is recorded at the bottleneck.

Which section is held back at a saturated bottleneck depends on arrival order and upstream merge priority, which the model does not predict. That uncertainty lands on the lower bounds; the lane-wide range holds what is still known about the total.

Bounds after a split and re-merge are true but can be loose: two branches that each might have received the whole of a limited stream add up to twice it. Tightening that needs the splitter's conservation rule to be remembered, which is the solver's job (7.6).

### 6.7 Descriptions and asserts

A description is a claim about a lane's total for each signal it lists, not an origin of its own. It enters the lane value as its own named section holding that total. Sections flowing in from upstream explain parts of it; whatever they do not explain stays attributed to the description. So a lone label at the head of a blueprint is the source of knowledge downstream, and a second label further along adds nothing.

Two descriptions on one run are intersected. If they cannot both hold, that is a contradiction.

An assert is a closed description. It clears the open flag and bounds every signal it does not list at zero. Its badge:

- **Verified:** the lane arriving is not open, and holds nothing the assert excludes. A badge that rests on an assumed assert further upstream says so.
- **Assumed:** the arriving lane is open, or was truncated by the walk; the assert is taken on the author's word.
- **Cannot prove:** the analysis finds a route for something the assert excludes. It shows the route. This is the expected result where the author relies on inserters draining a lane.

### 6.8 Along a run

A description covers its whole unbranched run, in both directions: one sign labels a long belt. It does not extend backward through a merge or splitter.

### 6.9 Graph source and extent

**One graph, for built entities and ghosts alike.** Placing a large blueprint and building only part of it at a time is standard practice, so the analysis must work across ghost belts in the middle of a network. The graph is built from belt neighbours and geometric lane rules, as belt-visualizer does (section 10), which treats ghosts and built entities the same way.

**Extent [open]:** a description does not end the upstream walk; origins and unknown inflows further up still matter. Only an assert ends it. Lanes downstream of the root can also be fed by branches that are not upstream of the root. Either the walk expands to cover them, bounded by the work budget, or such inflows set the open flag and are drawn as unexplored inputs.

---

## 7. Numbers

### 7.1 What a number means

A number on a signal is a **rating**: the figure the build runs at when its contract is met.

- **Always:** it is an upper bound. The build never takes more than a rated input or gives more than a rated output.
- **When the contract is met:** it is also the lower bound. The contract is met when every required input is supplied at its rating, no must-drain output is blocked, and the primary output is being taken.

So a rating fills the upper bound outright, and fills the lower bound with the reason "rated", which holds only while the build's contract does. The sign type (3.6) says which side of the contract the figure is on. An optional input or output, and an output by chance, give a ceiling only.

Whether the build really delivers its outputs from its inputs is the author's claim. The analysis takes it as stated and checks what follows from it.

Every bound in a lane value records why it holds: declared, rated, derived by the rules in 6.5 and 6.6, or physical (a carrier's capacity). A displayed figure is always shown with which of these it is.

### 7.2 Units

Numbers are read as **per hour**, always. Integers per hour give the most precision. A display setting may show /h, /min or /s; reading never changes. A sign's hover text always shows what each number was read as, in the player's display unit, so that a figure entered in the wrong unit looks wrong.

Each section has a unit state:

- **Known (per hour):** every section from a sign. The mod's description and UI text say so, so authors enter per-hour counts. Rates inferred in real units are also known.
- **Unknown:** sections from base-game combinators. Many real builds are annotated in /min or /s and there is no way to tell.

Sections of different unit state are never combined into one figure. A per-player setting ("treat unlabelled numbers as per hour") lets unknown sections be read as known.

- A design labelled entirely with signs gets unit labels and capacity checks with no configuration.
- What may be present, and where it came from, does not depend on units and is correct for unknown sections too.
- Capacity checks use known sections only, unless the player opts in.

### 7.3 Count of 1

A count of 1 means "no number given": the signal is present with unknown bounds. It is the default when a signal is picked in-game. At per-hour resolution this costs very little: 2/h is the smallest expressible rate.

### 7.4 Stacking

Stack height is derived, not declared. A section's multiplier is a plain multiplier, as everywhere else in the game: a signal's value is count × multiplier, in items per hour, which is also what a wired sign would emit.

Belt stacking must not make a blueprint depend on researched technology, so the blueprint says nothing about it. The analysis runs in a concrete save and knows the lane's capacity in belt positions (from belt speed) and the force's current maximum stack height (`LuaForce.belt_stack_size_bonus` **[docs]**). A stated rate needs between a quarter of itself and all of itself in belt positions, depending on stack height. Comparing that with the lane gives:

- **Fits unstacked.**
- **Fits at stack height k or more, which this force has:** reported as "needs stacks of k".
- **Fits only at a height not yet researched:** infeasible in this save, with the height needed.
- **Does not fit at the maximum height:** infeasible anywhere.

What can stack on a given lane depends on what feeds it; tightening the range from the feeding inserters is a later inference.

A possible later addition: a shipped "stack height" signal that an author can put in a section to declare the height outright.

### 7.5 What the analysis delivers

Dependable, because each is either a route that exists or a refutation of statements:

- **Contamination routes:** "copper, stated here, can reach this lane, by this route." True as stated, with no timing involved.
- **Contract checking within a build:** with descriptions at a blueprint's inputs and asserts at its outputs, a verified assert is a proof that nothing undeclared comes out, whatever the timing.
- **Contract checking where signs meet:** where an output sign and an input sign speak about the same run.
  - What is offered falls short of what is required: a shortfall, with the amount.
  - A must-drain output feeds something that takes less: a proven contract failure.
  - Within the graph or region analysed, an unmet required input is reported, and output ratings in that same extent are shown as "not established".
- **Sizing:** a rated flow that does not fit a belt between its provider and its consumer.
- **Infeasible statements:** a stated rate above its lane's capacity; two descriptions on a run that disagree; a rated minimum that cannot pass a bottleneck.
- **Documentation carried along the belt:** what is stated and what may be present, at every point, with its sources.

For these checks, offers add where lanes merge and requirements add backward where a lane splits, since a splitter's input must supply both branches.

Not delivered: actual or expected rates; whether a build really meets its own contract; anything that depends on what inserters remove.

### 7.6 Later: a solver

Capacity and splitter conservation are linear constraints, so statements plus carriers form a flow-feasibility problem. A solver over the same statements and carriers, offered as an option, would tighten bounds after re-merges, propagate limits backward along runs, and check stated demand against supply across fan-outs. The forward rules above need nothing from it.

---

## 8. Rendering and layout

| Situation | Renderer | Triggers |
|---|---|---|
| Signs mod alone | Signs mod | Sign built, changed, rotated, removed |
| Visualizer alone | Visualizer | Hotkey graph |
| Both | Visualizer: signs always, flow on hotkey | As above; sign contents may move while a graph is shown |

**Layout is expected to be the hard part of the product**, ahead of flow calculation and performance. With several items and quantities per lane, multi-line author text, and whole networks on screen, the output is dense and sits in-world over a mess of belts. The job is to place annotations of potentially large size as close as possible to the segment they describe, without covering what matters, falling back to offset placement with arrows.

Constraints:

- The render API offers sprites, text, lines and shapes. It has no layout, no occlusion query and no way to measure rendered text (none found in the docs). Icon sizes are known; text extents must be estimated **[open]**.
- Free space has to be derived from entity queries into an occupancy grid.
- Sizes are in world tiles; text can scale with zoom. Rendering can be per player, so layouts may differ between players.
- Nothing can be drawn inside the blueprint preview window. Labels appear once a blueprint is placed, at least as ghosts.
- Tooltip rows set with `set_tooltip_field` belong to the entity and are seen by every player; they have no per-player form **[docs]**. Script rendering does.
- General label placement is a hard optimisation problem. A greedy pass over candidate positions with leader lines is the practical approach.

Build layout as a pure function from (lane values, occupancy grid, sign hints) to (placed boxes, leader lines), with no game calls inside. That is the code shared between the two mods, and in that form it can be tested outside Factorio with fixtures and snapshots.

---

## 9. Mod and overhaul compatibility

Support for modded belts and overhauls is a requirement. A compatibility table is needed for belt colours at minimum, and for any item-movement behaviour that is not a simple belt speed.

Known cases the lane rules must cover:

- Splitter prototypes with `exchange_input_lines` / `exchange_output_lines`, which swap lanes between the two sides **[docs]**.
- Lane splitters, loaders and linked belts.

Owed **[open]**: a survey of popular mods for non-simple movement and flow behaviours, to be supported as generically as possible.

---

## 10. Belt-visualizer as the fork base [code]

Version 2.1.4, by _CodeGreen, MIT. About 1,100 lines of Lua.

- **Structure:** `control.lua` (hotkeys, per-player state, per-tick work loop), `scripts/highlight.lua` (per-entity-type traversal and drawing), `scripts/rendering.lua`, `scripts/constants.lua` (lane offsets per direction), `scripts/utils.lua`.
- **Algorithm:** per-player breadth-first walk from the selected belt in both directions, over a queue of (entity, lanes, direction). State is a visited flag per entity, lane and direction, with a side level for splitters. Work per tick is capped by a setting. Edits near a highlighted line trigger a delayed refresh.
- **Lane rules in `highlight.lua`:** straight and curved preserve lanes; side-load collapses to one lane; side-load into an underground passes one lane; splitters preserve lanes across sides; filter splitters route by side for the single item held in the cursor; loaders with container passthrough; linked belts; lane splitters. Ghosts are supported.
- **`walk_belt`:** follows an unbranched run until a splitter or multi-input belt, which is the behaviour in 6.8.
- **No remote interface.** Functions are local and drawing is interleaved with traversal.

For the fork:

- **Keep:** the hotkey and clear interaction, per-tick budgeting, refresh on edit, ghost handling, the lane rules.
- **Change:** visited flags become lane values (6.4); filter handling becomes per item; traversal is separated from drawing so values are computed before signposts are placed; inserters and label entities join the graph. The hotkey must also find the belt under a selected sign.
- **Remove:** the hover toggle.

---

## 11. What was tested

A throwaway mod (`bs-spike`) was run headless, then once in a graphical session with screenshots and an event log. Factorio 2.1.28.

**Sign entity**

- A collisionless constant-combinator clone can be created on a belt tile; a vanilla combinator cannot. The belt is unaffected.
- Two signs with different facings coexist on one tile.
- An identical duplicate (same tile, same facing) can be created by script and by hand.
- Pasting a blueprint of belt plus two signs over the originals creates nothing.
- Blueprint rotation turns sign facing with the belt.
- `LuaEntity.flip{horizontal=true}` turns a west-facing sign east; a vertical flip leaves it west. `allows_flipping` is true.
- Blueprints carry sections, per-section multiplier, per-section active flag and the description (as `player_description`). All survive ghost revive.
- The section multiplier is editable in the combinator GUI and accepts fractions.
- Editing a slot in the GUI fires `on_entity_logistic_slot_changed`. Nothing else fired between opening and closing the GUI.

**Selection**

- Small centred box, priority above the belt: the sign is selectable at the centre and the belt elsewhere, but only the top sign of two can ever be selected.
- Full box, priority below the belt: the sign cannot be selected.
- Half-tile box offset toward the facing side, priority above the belt: each lane's sign is selectable on its own side; with two such signs the belt is unselectable.
- Selection priority: transport belt 45, constant combinator 50.

**Alt-mode icons**

- Two signs on one tile draw their icons at the same spot.
- `icon_draw_specification.shift` does not rotate with the entity.
- An icon scale of 0.01 hides the engine icon effectively.
- The stock combinator sprite covers the belt.
- A base-game combinator shows only its active sections' signals in alt mode.

**Sections and groups**

- Group contents are shared: writing a slot in one combinator's group section changed another's.
- Multiplier and active state are not shared through the group.
- An unwired combinator reports zero wire connections.

**Blueprint import**

- An entity whose prototype does not exist is dropped on import; the rest imports.
- Entity `tags` on a belt survive import and re-export untouched.

**Engine lane graph**

- Splitter: input lines 1 to 4 each feed two of output lines 5 to 8, lane-preserving, to both sides.
- Filter splitter: graph identical to a plain splitter.
- Side-load onto a belt: both source lanes feed the single near lane.
- Side-load into an underground entrance: one source lane connects; the other has no output.
- Underground hop: entrance lines 3 and 4 connect to the exit's lines 1 and 2.
- Curves and a closed loop are reported correctly.

**Rendering and tooltips**

- `set_tooltip_field` works on belts; the rows appear in the detailed entity panel as first-class entries.
- `draw_text` renders inline icons with `use_rich_text`. A newline does not break the line, with or without rich text.

**Other**

- Belt prototypes: `map_color` and `color` are nil; `friendly_map_color` is identical for all four tiers.
- 2,000 area searches for inserters (7×7 tiles, 7 hits each) took about 6.5 ms in total.
- Display panels support direction.

**Inconclusive**

- Blueprint-cursor flip. The flipped paste logged `flip_horizontal = true`, but the test pair was symmetric (one west sign, one east sign), so the result looks the same whether or not facings mirrored.

---

## 12. API facts checked against the 2.1.28 docs

- `LuaRendering.draw_sprite` / `draw_text`: `target` (entity + offset, or cursor / build-cursor), `orientation`, `only_in_alt_mode`, `players`, `forces`, `render_layer`, `render_mode` (`game`, `chart`, `build-cursor`), `use_rich_text`, `scale_with_zoom`, `time_to_live`.
- `LuaEntity.set_tooltip_field` / `get_tooltip_fields` / `clear_tooltip_field(s)`: runtime rows (id, name, value, order); no player or force scope.
- `LuaTransportLine`: `input_lines`, `output_lines`, `owner`, `index`, `line_equals`, `get_contents`, `get_detailed_contents`.
- `defines.transport_line`: left/right, underground, split and secondary-split lines.
- `LuaLogisticSection`: `active`, `filters`, `group`, `multiplier`, `index`.
- `LuaEntity`: `combinator_description`, `drop_position`, `drop_target`, `inserter_filter_mode`, `use_filters`, `get_filter`, `pickup_from_left_lane` / `pickup_from_right_lane`, `splitter_filter`, `splitter_output_priority`, `belt_neighbours`, `underground_belt_neighbour`, `get_recipe`, `get_wire_connectors`, `flip`, `get_item_insert_specification`, `destroy` (`player`, `undo_index`).
- `LuaWireConnector.connection_count` (includes ghost wires).
- Events: `on_built_entity` (with `tags`), `on_blueprint_settings_pasted` (`tags` for non-ghost entities), `on_pre_build` (`flip_horizontal`, `flip_vertical`), `on_player_setup_blueprint` (`mapping`), `on_selected_entity_changed`, `on_entity_settings_pasted`, `on_entity_logistic_slot_changed`, `on_gui_closed`.
- `LuaEntity.tags` exists only on ghosts.

---

## 13. Paths not taken

- **Invisible tags on the belt entity instead of a sign entity.** Tags survive import without any mod, but the approach needs a custom authoring UI, fragile blueprint-capture plumbing and manual flip handling, and gives no copy/paste or planner support. It remains available as an add-on: also writing each sign's data as tags on the belt beneath it would let labels survive passing through a vanilla player.
- **A marker on the elevated-rail layer.** There is no general upper layer; an empty collision mask already lets an entity share a belt tile.
- **Runtime dependency on unmodified belt-visualizer.** It has no interface to call.
- **Section names as markers** ("VISUAL", "ONLY"). Names are logistic groups with shared contents.
- **The engine's transport-line graph as the graph source.** Ghosts have no transport lines, and two competing graph implementations are not worth having. One spike confirmed it on short built layouts (section 11); it is not depended on.
- **Declaring stack height through the section multiplier.** It gives the multiplier a meaning it has nowhere else in the game, and an expected or minimum height cannot support a bound.
- **Graph results written into belts' side-panel rows.** Those rows are shared by all players; they are kept for signs.
- **A dedicated key binding for flipping signs.** Not worth the complexity unless play shows a need.
- **A reserved base-game signal as the assert marker.** It would be unusable as a display icon.
- **Per-lane data from inline base-game combinators.** Not recoverable after rotation.
- **Engine-drawn alt-mode icons for signs.** They overlap and do not rotate.
- **Signs with "show on chart".** Signs are build-local.
- **Even 50/50 splitter rates.** A point estimate that is wrong whenever an output backs up.
- **Activation state as a switch between "displayed" and "stated" sections.** With sign types, the kind of claim is carried by the sign, and a human hint belongs in the description text. Deactivated sections are simply ignored.
- **Reading one number as an upper bound, or as a lower bound.** An author's figure is a rating under a contract; it is neither alone.
- **Inferring input and output roles from position along the belt.** A must-drain output places its requirement on the downstream party, so role has to be stated.
- **Entering ranges directly.** It would need a custom GUI. Ranges come from combining statements.
- **Relying on sign graphics to show the type.** Half a tile cannot carry it.
- **Signs as additive sources.** Two labels on one run, or one blueprint's output sign meeting the next one's input sign, doubled the figure. A sign describes; inserters add.
- **A lane value that sums its sections into one figure per signal.** It merges things that must stay apart: origins, unit states, declared versus inferred.
- **Per-signal bounds without a lane-wide range.** "Each at most 5, together at most 7.5" cannot be held per signal.
- **Assert as a lint that the arriving set matches.** It fires by construction wherever an author relies on inserters draining a lane. An assert carries a badge instead.
- **Reading a sum with an unknown part as "at least X".** An upper bound plus an unknown is still not a lower bound.
- **Treating "unknown" and "lane capacity" as one state.** Capacity is a true bound; unknown is missing knowledge. Each bound records its reason.
- **Treating a circuit-controlled splitter as unknown.** It is a router and cannot create items; it behaves as a plain splitter.
- **Displaying forward-computed rates as predictions.** Numbers are bounds checked for feasibility.
- **Text conventions for units on base-game combinators** (such as `/hr` in the description). Text is not attached to individual signals, and "1/s 60/min 3600/hr" contains `/hr` while the number is in minutes.
- **Writing computed contents into blueprints at capture.** Conflicts with generic blueprints.
- **Persistent, global, or hover-triggered flow calculation.**
- **Demand propagation and exact re-merge bounds in the first version.** Both belong to the optional solver (7.6).

---

## 14. Open items

Decisions:

- Upstream walk extent and the treatment of unexplored inflows (6.9).
- What a negative count means (7.1).
- The exact set of sign types, and whether assert becomes one of them instead of a marker signal (3.6).
- Whether an output by chance can also be one that must drain (3.6).
- How a range or ceiling on one belt is composed from several signs in practice (3.6).
- Between builds: how blame is assigned when several providers feed one requirement (7.5).
- How display panels are read: which of icon, inline icons and text count as stated (5.2).
- Which placeholder icon marks an empty lane in an adjacent pair (5.2).
- How a sign on an inserter interacts with that inserter's own filter (5.3).
- Signpost placement heuristics, and how far a sign's rendering may move from its entity (4.3, section 8).
- Autofill: one flattened section, or one section per origin (4.6).
- Reject or merge a duplicate sign (3.2).

Still to test or survey:

- Blueprint-cursor flip, with a single sign, and what the flip key does when hovering a sign.
- How signs, base-game combinators and display panels each appear in blueprint previews and in the held blueprint.
- What the API exposes about an inserter's stacking, and whether stack height on a lane can be inferred from what feeds it.
- The final selection-box dimensions, including rotate, pipette and mining over a tile with two signs.
- Undo after a deconstruction planner removes signs.
- Importing, through the GUI, a blueprint whose signs contain the mod's marker signal, without the mod.
- Whether the combinator description already appears in the game's own hover panel.
- Whether tooltip fields persist in a save after the mod is removed.
- How well text extents can be estimated for layout.
- The mod and overhaul compatibility survey (section 9).

---

## 15. Order of work

**First release**

1. Signs mod, standalone: the description sign; graphics, free placement, per-lane facing and selection box, duplicate handling, script rendering, text.
2. Layout as a pure, separately tested function.
3. Fork belt-visualizer: remove hover mode, separate traversal from drawing, keep its one graph for built entities and ghosts.
   <!-- superseded: no fork. Build `flowtorio`'s traversal from scratch, separate from drawing, with one graph for built entities and ghosts. -->
4. Statements, carriers and lane values: what may be present, its origins, and the open flag, through plain and filter splitters and side-loads.
5. Base-game label reading: inline, adjacent pairs, ambiguity rejection.
6. Visualizer takes over sign rendering; signposts; side-panel report with sources.
7. Sources: fixed inserter filters, and recipe products through unfiltered inserters; open-lane detection for everything else; autofill on placement.
8. Line colour by belt tier; compatibility table.

**Reserved for later**

9. Assert and its badges; contamination routes.
10. Numbers: units, ratings, bounds with reasons, bottlenecks, infeasible-statement checks.
11. The other sign types; checks where output and input signs meet: offered against required, must-drain, sizing.
12. Blacklist and source-side inference; further sources; wired signs; area report with arrows; fluids; the optional solver.

---

## 16. Notes kept from the design review

The design was reviewed twice by a panel of three (one neutral reading, two adversarial). Findings that were accepted are already in the sections above. This section keeps what would otherwise be lost.

### Reviewer objections the author rejected

Each of these was raised by reviewers and declined by the author (human decision). A reason is given only where the author stated one.

- **Per hour is nobody's unit.** Raised by every reviewer in both rounds: players state rates per second or per minute, and a figure entered in the wrong unit is off by 3,600. Kept. The author's stated reasons: integers per hour give the most precision, and the "1 means no number" rule is harmless at that resolution. The hover text showing the interpreted rate (7.2) is the mitigation.
- **Virtual and fluid signals are not belt cargo and should not flow.** Declined. The author does not want to limit the categories artificially; meanings may be emergent. The display may be tuned for non-item signals.
- **Named logistic groups change a sign's meaning on import and when edited elsewhere.** Declined as a hazard: the author regards live, shared, per-save sections as the reason to carry sections at all (6.4).
- **Wired signs break "works without the mod".** The author is unconcerned, and made wiring an off-by-default option (3.1).
- **Graph detail should go in a per-player hover readout, not a layout engine.** Declined: the primary interface is to be drawn in the world. Side-panel rows belong to signs.
- **A dedicated key binding is needed for flipping signs.** Probably declined; the author would sooner drop the behaviour than add complexity for it.
- **A hand-placed sign can face along the belt and name no lane.** Probably declined as a concern; a place-time handler is the fallback.
- **The adjacent-pair reading of base-game labels serves a convention nobody uses.** It is the author's own convention.
- **The two-mod split, and the visualizer taking over sign rendering, are unnecessary plumbing.** Declined: the design stays as two mods (section 2), with the visualizer rendering signs when both are installed. No reason recorded.

### Reviewer claims not verified

From search excerpts or secondhand sources. Check before relying on any of them.

- Showing constant-combinator contents in alt mode may be off by default in the game's interface settings; at most four icons are drawn, and since 2.0.10 not in definition order.
- On blueprint paste, an existing logistic group of the same name takes precedence over the blueprint's contents.
- A blueprint import was reported to fail outright on an unknown item name (2.0.29). The spike only imported an unknown entity with nothing inside it.
- Building or dragging a belt over an existing belt may arrive as mined-then-built, not as a rotation.
- `import_stack` returning -1 means "succeeded with errors"; the local docs give no description for the return value.
- Prior art: an on-belt sign mod ("Tectra Belt Sign", a display panel over a belt, no lanes or flow) appeared in December 2026; an August 2026 forum thread asked for panels over belts; one offline tool computes per-lane reachability from blueprint strings. No in-game mod was found that predicts lane contents.

### Limits of the evidence

- Nothing script-drawn has been prototyped. Every spike screenshot showed the stock combinator sprite.
- Two items marked [tested] rest on the author's observation in-game, not on the spike log: tooltip rows appearing in the side panel, and the section multiplier being editable in the GUI.
- Not spiked at all: the rotate key on a sign, a belt rotating under a sign, undo, and signs on inserters, splitters or undergrounds.

### How the author labels by hand today

One of the author's blueprints (a robot-frame build) was decoded as a reference for real practice:

- Sixteen display panels, all unwired; no combinators. One icon each, with text such as "0.8 Robot frame" or "Steel (unc)".
- A summary panel listing every port as In or Out, with figures in lanes and per minute: "In: 2.0L green circuit (900/m)", "Out: 0.5-0.8L robot frame (225-276/m)", "Out: <30/m logistics bot", "In: <0.15L red circuit (69/m)", "In: <0.01P molten iron".
- So the author's own speech already uses point figures, ranges and ceilings, states the role of each port, covers a fluid, and labels quality variants as separate items.
- Behaviour that no number captures is written as prose: an uncommon-quality by-product is consumed on site when possible, "otherwise exports, otherwise falls back".

### Running a review panel again

- Codex will not start inside the command sandbox; each relay had to re-run that one command outside it, keeping Codex's own read-only mode.
- A subagent started from a long conversation is not a clean reader: the harness copied the author's recent messages into one reviewer's context.

---

## 17. References

- API docs: `~/Library/Application Support/Steam/steamapps/common/Factorio/factorio.app/Contents/doc-html/` (`runtime-api.json`, `prototype-api.json`).
- belt-visualizer: `~/Library/Application Support/factorio/mods/belt-visualizer_2.1.4.zip`.
- The spike mod, its log and its screenshots have been removed; section 11 is the record of what they showed. The spike was a throwaway mod that built a test area, ran scripted checks and wrote a log. It was first run headless, with no display: `factorio --create <save>` then `factorio --benchmark <save> --benchmark-ticks 30`, using a private `--config` (its own write directory) and `--mod-directory`, with the checks triggered on an early tick when no player is present. That method needs no game launch by a person and is worth reusing.
- [bplib](https://github.com/project-cybersyn/bplib): blueprint tag handling, relevant only to the tags add-on.
