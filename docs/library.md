# The learning library

## Follow one idea through two courses

1. Open the first slide. The Middle stop serves homes 2–5. Before choosing West, try to list the homes it would add.
2. Press **Shift+K**. The first card asks for the additional coverage. Answer before revealing the solution. West reaches three homes, but only home 1 is new.
3. In **Library**, choose **Add search workshop**. In **Connections**, compare *marginal gain* with *incremental value*. A second search that finds four papers may add only two new ones. Inspect both definitions and decide whether the same operation is being taught.
4. Save your decision with a reason. An approved match groups the concepts for lookup. The search question still has its own review history. Explaining an overlap on a bus route is separate evidence from finding an overlap in a set of papers.
5. Explore the prerequisites for calculating marginal gain. One route calls for listing the new items. Another requires both computing a union and subtracting a baseline. The learner can choose a route and practice the missing skill.

## What the library stores

Magpie represents a graph with ordinary records in [SQLite](../library/schema.sql) or the browser's IndexedDB. Both use the same [validation and transition code](../src/flashcards/model.mjs). The SQLite companion runs on loopback, accepts versioned commands and checks the revision before writing a transaction.

| Record | Meaning |
| --- | --- |
| Course | A collection with an ID and revision |
| Concept | A meaning with a definition, domain and aliases in one or more languages |
| Goal | A specific performance and its grading rubric |
| Card | A question, worked answer, optional hint, family, goal and source location |
| Event | One learner's rating, confidence, hint use, time and scheduler version |
| Decision | A relationship between concepts with the reviewer’s reason, or a later undo |
| Edge | A required, helpful or related link between goals |
| Edge log | The history of additions and removals |

[Matching](../src/flashcards/graph.mjs) proposes pairs for inspection using terms and aliases. You decide whether their meanings match, differ, overlap or have a broader or narrower scope. A matching label alone never merges histories. Undo rebuilds the remaining groups. Links between goals carry evidence. Required skills on one route must all be present, and different routes are alternatives. Validation catches impossible prerequisite cycles.

## When a card returns

[Adaptive v1](../src/flashcards/schedule.mjs) replays attempts separately per card and learner. A miss or a hint calls for another attempt after ten minutes. At the default 90% target, an initial independent **Hard**, **Good** or **Easy** rating starts at one, three or seven days. Later intervals account for the elapsed time and the learner’s ratings. A higher target shortens the interval. These estimates are heuristics. Treat a predicted recall percentage as a planning aid.

Due reviews come first. The daily new-card limit applies across courses, and a closely related prompt can wait until the next day to avoid giving away an answer. You can change the daily limit, study profile and recall target in Settings.

## Moving and protecting data

- The **Library** tab identifies the active store. If the browser blocks storage, export before closing a session-only copy. File URLs, local servers and different browser profiles may have separate data.
- Backups contain all study profiles, prompts, quotations, decisions and review events. A profile is a local name on a trusted computer. Keep exports private. The current import limit is 15 MiB.
- Preview the record counts before confirming an import. Identical IDs are deduplicated. Conflicting definitions or histories need review. An explicit local archive choice wins over an imported one.
- To author another package, start from [the five-question search workshop](../library/search-workshop.json). Give changed material a new ID. A course import supplies practice content. The five interactive slides are compiled separately.
