# LOOP.md - loop memory between sessions

Iteration: 3 · Status: core built, slices being filled in parallel · Last push: none yet

## Backlog (in priority order)
1. Roadmap 1: tooling, thin slice: one attractive track section, one detailed buggy, fun to drive
2. Roadmap 2: nitro and electric powertrains with distinct handling, sound and looks
3. Roadmap 3: complete first track, surfaces, cameras (chase, low, drivers' stand), checkpoints, laps
4. Roadmap 4: 5 AI opponents, race flow, HUD, pit stops
5. Roadmap 5: six cars, garage (3D view, stats, power switch, test drive), setup options
6. Roadmap 6: five tracks, time trial with ghost, championship
7. Roadmap 7: progression, save/load with export/import, replay, touch, remapping, tutorial
8. Roadmap 8: visual polish, audio polish, balance, performance (60 fps at 1080p with 6 cars)
Tests owed: driving ranges per car and power, AI finishes every track, balance, laps, shortcuts,
wrong way, pit stops, save round-trip, Playwright smoke on dist/index.html.

## Blocked
None.

## Key decisions
- Custom vehicle physics instead of Rapier (reasons in AGENTS.md).
- True model scale in metres; 240 Hz fixed step.
- Started with /implement-parallel-native: core built first, then slices built in parallel by
  delegated workers and integrated, then an independent review.
- User request: make racing real. Researched ROAR and EFRA rules into docs/RC-RACING.md; race rules, tracks,
  AI and UI follow it, deviations are listed there as house rules.

## Last 10 iterations
1. Step 0: AGENTS.md, LOOP.md, tooling and boundary lint rules.
2. Core: kernel, surfaces, powertrains, vehicle physics, car data, track builder, race rules, stage, cameras.
3. Real race rules: timed races, staggered qualifying, start tone, jump starts, marshals, class racing; slice contracts.
