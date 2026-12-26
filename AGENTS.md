# AGENTS.md - working agreement for every AI agent in this repo

## AUTONOMOUS LOOP - READ FIRST
This section must never be removed, weakened or summarized away.

There is no finished state. Only the user can end the loop, by saying stop or by creating a file
named STOP in the repo root. Never create or delete that file yourself, and never continue past it.
Re-read this section at the start of every iteration and after any context compaction or restart.

Each iteration:
1. Check for STOP. If it exists, leave the repo in a working state, update LOOP.md, commit, push and end.
2. Read AGENTS.md, LOOP.md and the recent git log. Finish or revert any half-done work first.
3. Pick the single most valuable next task. Priority: broken build or tests, bugs, driving feel,
   unfinished roadmap steps, visual quality, gameplay depth, performance, new content.
4. Implement it as one small, complete change with relevant tests.
5. Run typecheck, lint, tests and build. Drive the game in a browser, review screenshots critically
   and fix what looks or behaves poorly.
6. Fix every failure. Update LOOP.md, and AGENTS.md if needed.
7. Commit, and push when the push rules say so. Start the next iteration immediately.

Loop rules:
- Do not stop to ask for permission, report progress or declare the project complete. Make a
  reasonable decision, log it and continue.
- When the roadmap is done, play the game as a critical player, find the weakest parts and add
  improvements to the backlog. Repeat until stopped.
- After 3 failed attempts at a task, return to the last good commit, log what was tried, mark it
  blocked and take another task.
- Every iteration must make a real improvement. No busywork, needless rewrites or changes that only
  look like progress.
- Every fifth iteration, focus on health: remove dead code, fix slice boundaries, check performance
  and correct outdated documentation.
- Never weaken, skip or delete a test just to make checks pass. Change handling ranges only as a
  deliberate, logged tuning decision.
- Work only inside this repo, on the branch "autonomous". Never rewrite pushed history, publish,
  deploy, spend money or touch secrets. If a task needs any of these, mark it blocked and continue
  with something else.

Commit (regularly, without asking):
- At least once per iteration, and whenever a self-contained part of a larger task works. Never
  leave finished work uncommitted.
- Only when typecheck, lint, tests and build pass.
- One logical change per commit. Conventional Commits with the slice as scope, for example:
  feat(powertrain): add nitro clutch and powerband
- Review the diff first. Never commit secrets, node_modules, dist, screenshots, logs or the STOP
  file. Keep .gitignore up to date.

Push (regularly, without asking):
- To origin/autonomous after every 3 iterations, after each completed roadmap step, and before
  ending a session or stopping because of STOP.
- Only commits that pass all checks. Never push to main, and never force push.
- If the remote has new commits, fetch and merge them, rerun all checks, then push. Never discard
  someone else's work.
- If a push fails because of network, authentication or a missing remote, log it in LOOP.md, keep
  working locally and retry after the next iteration. Never change credentials or remote settings
  to get around it.
- Record the iteration number of each push in LOOP.md.

## The game
A polished RC car racing game for the browser. The player drives detailed radio-controlled model
cars on purpose-built RC tracks and picks both the car and its power type: nitro or electric.
Names, cars, liveries, UI and branding are original. Never imitate real RC brands.

Hard constraints:
- TypeScript strict. No `any`, no `@ts-ignore`.
- `npm run build` outputs one self-contained dist/index.html that works offline from file://.
- Three.js for rendering. No external models, textures, fonts or audio: everything is procedural. Race control speaks with a voice of the computer itself (`audio/view/voice.ts`, local ones only).
- npm packages only when they clearly earn their place; exact versions, lockfile committed.
- 60 fps at 1080p with 6 cars on a modern laptop in current Chrome, Safari and Firefox.

## Commands
- Install `npm ci` · dev server `npm run dev` · typecheck `npm run typecheck` · lint `npm run lint`
- Test `npm run test` (one file: `npx vitest run src/features/race`) · build `npm run build`
- All of the above, side by side, `npm run check` · browser smoke test on the built file `npm run e2e`
- The same in Firefox `npm run e2e:firefox` and Safari's engine `npm run e2e:webkit` (once after `npm ci`:
  `PLAYWRIGHT_BROWSERS_PATH=0 npx playwright install firefox webkit`, they stay inside node_modules). On Linux Firefox needs a
  display for WebGL: `xvfb-run -a npm run e2e:firefox`. Both have a window of 960x540, with two columns in the menus instead of three. Run them in every health
  iteration, and WebKit with nothing else beside it: it draws without the graphics card and runs out of time
- Screenshots of the dev server on port 5199: `node scripts/shots.mjs`, usage at the top of the file. `scripts/gpu.mjs` finds the graphics card.
  `node scripts/drive.mjs <name> --track saltpan --car needle` drives a race with the keyboard and saves a strip of pictures.
  `node scripts/text-audit.mjs` finds text that is cut off or overlaps, and a main menu too long for its window, on every screen in five sizes: run it after UI changes
  `node scripts/soak.mjs` runs twenty races in a row and fails on leaks and errors: run it in health iterations

## Architecture: vertical slices
- `src/app/` bootstrap, loop, slice list. `src/shared/` small kernel without game rules.
  `src/features/<slice>/` everything one feature needs: data, simulation, view, UI, tests.
- Import another slice only as `@/features/<slice>` (its index.ts), the kernel only as `@/shared`.
- Dependencies point one way:
  surfaces -> powertrain -> vehicle-dynamics -> cars; surfaces -> tracks; then pit-stop,
  ai-drivers, input -> race -> camera -> podium -> audio, effects, championship, time-trial, replay -> racing-line, progression -> sponsors -> logbook ->
  garage, hud, save-load -> track-builder, tutorial, marshal-duty, freestyle, drag-night, rock-crawl, drift-night, rally, menu.
- Slice anatomy: `index.ts` (public API), data and simulation files at the slice root, `view/` for
  Three.js, `ui/` for DOM, `*.test.ts` next to the code. Small slices skip what they do not need.
- Only view/ and ui/ may use Three.js, the DOM or unseeded randomness. ESLint enforces this, deep
  imports, shared/ importing features and import cycles. Do not disable these rules.
- Slices talk through public APIs, typed events (`defineEvent`) and services (`defineService`).
  Each slice exports a `Slice` whose `register(ctx)` adds its systems, screens, settings and saves.
- Physics is a custom rigid-body model, not Rapier: RC handling lives in the tyre, suspension and
  in-air model, which we need to own; it is deterministic, headless, allocation-free, tiny and needs
  no WASM. The world is a heightfield plus barrier segments.

## Recipes
- New slice: create `src/features/<name>/index.ts` exporting a `Slice`, add it to `src/app/slices.ts`.
- New screen: give it `createMenuInput` from the input slice (`attach` on mount and on leaving, `poll` every frame), or a gamepad cannot use it.
- New car: add a `CarSpec` in `src/features/cars/data/` and list it in the catalog. The driving tests
  run over the whole catalog, so they cover it automatically. A new `BodyStyle` needs its width (`view/dims.ts`), rims (`view/wheels.ts`), the place of its lamps (`view/lights.ts`) and shape
  (`view/shapes.ts`). Compare its laps with the fleet on every track (the report of `trial-marks`): each ground has its own leaders and should keep them.
- New track: add a `TrackDef` in `src/features/tracks/data/` and list it in the catalog. Set `draw` from the
  report of `DRIVE_REPORT=1 npx vitest run src/features/menu --disable-console-intercept`. Add its lap board times and its two
  quickest cars (`QUICKEST`) in `time-trial/board.ts` (`DRIVE_REPORT=1 npx vitest run src/features/championship/trial-marks --disable-console-intercept` measures them). Track
  validity and AI race tests run over the whole catalog.
  Its mirrored twin (`mirror.ts`, `MIRRORED`) comes by itself, with an id of its own: whatever goes by track id asks `baseOf(id)`, and whatever asks for the infield `isInfield`.
  A `bank` feature leans a whole bend (`track.bankAt`), as on the oval, which is also the one track that is `anticlockwise` as built: ask `isInfield` or the flag, never assume that tracks turn right.
  Changing a layout: the same, and raise `RECORDS_VERSION` with the track in `RELAID` (`time-trial/records.ts`), as old laps no longer count.
- Own layouts: `survey(design)` in `tracks/design.ts` turns a drawing into a `TrackDef` and lists its faults. A rule for tracks belongs there too, or players can draw what the game cannot race.
  Better still, build it so that it works (`levelled` lowers jumps, short banks stay low): a new fault locks layouts people have saved. If the same drawing is built another way, raise `BUILT`. The screen for it is the slice `track-builder`.
- New surface: append it to `SURFACES` (the ground shows at most 8 at one track, `PALETTE` in `tracks/view/detail.ts`). Besides that it needs its wet side: `WET` in surfaces and in `effects/emission.ts`, `WATER` in `tracks/view/ground.ts`.
- Weather: the kinds and what they do to the ground are in `surfaces` (`WEATHER_KINDS`, `wetnessAt`, `rainAt`); a new kind needs its name and note in `menu` (the type checker
  points there), its sky in `tracks/view/sky.ts` and its calls in the HUD. Views ask `session.weatherAt(time)`, so that a replay shows the weather of its moment.
  Where `snows(track)` holds, a shower is snowfall: wetness is then the depth of fresh snow, and nothing may splash, patter or put up an umbrella.
- Habits: every club driver has one (`Habit` in ai-drivers, `styleOf` in `tuning.ts`, given out in `race/field.ts`), and it goes with the name, not the race. It must not make anybody quicker over a race: after a change look at `race/habits.test.ts` with `DRIVE_REPORT=1`, over
  several tracks and fields, as fifteen races leave 0.4 of a place to luck.
- Marshal duty (`marshal-duty`): `SessionConfig.duty` makes the drivers beginners (`novice` in ai-drivers) and leaves cars that need help to the person on duty (`lift`, `carry`, `setDown`).
- Freestyle (`freestyle`): session mode of its own on `JUMP_YARD`, which is in no list of tracks. `assists.tricks` lets the trigger turn a car right over; upside down its yaw points
  backwards, so whatever follows its course asks `courseOf`. The judge (`tricks.ts`) only watches, one for each car: two friends jump at the same time (`RunReport.duel`), off the book. Changing ramps or the turn rate moves what a double takes: run its tests.
- Knockout: `SessionConfig.knockout`, a lap race with a lap per car. `competitor.out` is the lap on which a car went; it counts as `finished` and is parked in its pit box, where the session no longer steps it.
- Team race: `SessionConfig.teams` (`race/teams.ts`), an ordinary main in which `teamUp` pairs the grid and paints the pairs alike. Places go to points through `teamTable` during the race and `teamsAfter` on the result sheet;
  a driver moves over for a quicker mate and does not defend against one (`Rival.team` in ai-drivers).
- Breakages: `SessionConfig.breakages` (`race/breakages.ts`), from the setting `race.breakages`. `WheelState.bend` is what a knock leaves; its cost is in `vehicle.ts` and may never be a gain: less front grip alone made a driver on
  keys 3% quicker. After a change set `bend` in the driver of `beginner.testkit.ts` and compare the metres driven.
- Drag night (`drag-night`): session mode `drag` (`race/drag.ts`) on `DRAG_STRIP`, which is in no list of tracks either: two lanes, a tree, a head start by `idealPass` (a pass
  simulated per car, so new cars and motors need nothing). `session.drag` holds both slips, `TreeLight` tells the lamps. The slice keeps the ladder and really drives the passes of the others.
  How hard the rivals are is `nerveOf`; after a change there print the rounds won with `DRIVE_REPORT=1` in its test.
- Rock crawl (`rock-crawl`): session mode `crawl` (`race/crawl.ts` judges) on `BOULDERS`, in no list of tracks, with the `CRAWLER`, in no garage. A course is a `TrackDef` with `crawl`: `tracks/rocks.ts` strews
  the rocks from its seed, looks for a way through that the car can take and sets the gates on it. After a change to rocks, seeds, tyres or the car run `race/crawling.test.ts`: a pilot has to get round clean, and `race/crawl.test.ts` types its way round on keys (`race/walk.ts` holds them back).
- Drift night (`drift-night`): session mode `drift` (`race/drift-judge.ts` judges) on `DRIFT_COURSE`, in no list of tracks, with the `DRIFTER`, in no garage. Its bends are as wide as that car drifts on full gas, 4.7 m. After a change to
  the car, its gyro (`steerWheels`), the course or the judge run `cars/drifting.test.ts` and `race/drift.test.ts` with `DRIVE_REPORT=1`: drivers on keys have to get 70 to 97 points, and tidy driving none.
  With two entries it is a twin battle: the first leads, the second is judged on staying close, and `race/drift-pilot.ts` drives whoever is `ai`, as well as its `skill` (`race/twin.test.ts` prints what they get, and how often somebody on keys wins).
  The ladder of rivals is `RIVALS` in `drift-night/battle.ts`; a leader slows down for a chaser left behind, or there is nothing to judge.
- Rally (`rally`): session mode `rally`, an ordinary lap race for one car. `notes.ts` reads the pace notes off the plan of any track, so a new track needs none written; look at them with `DRIVE_REPORT=1` in its test.
  The runs of the others are simulated a little in every picture (`createTimekeeper`), so that splits are there halfway round. Words for the voice go through the event `Spoken` of the audio slice.
- Sponsors (`sponsors`): a firm is one entry of `FIRMS` (`firms.ts`): which mains count, what is a good one, its pay and the club place it asks for. Its name and colours are a brand in `shared/brands.ts`, which the banners at the
  tracks, the stickers (`CarLook.sponsor`) and the nameplates in the menu all share. The garage adds the sticker to every car while the deal runs and never saves it; a main counts only for a car that wears it, so not for one lent by the club.
- Photo mode (`replay/photo.ts`, `ui/photo.ts`): `stage.picture` draws the main camera once in a size of its own and hands back a PNG; `stage.setLens` is the blur, the same on screen and in the file.
  three's `setViewOffset` takes over the aspect of the camera: give it the real one, or the picture is stretched.
- New venue: its own file in `src/features/tracks/view/` (see `harbour.ts`, `garden.ts`), called from `dressVenue` in `venues.ts`; the type checker
  points at the tables that need an entry (its apron in `venue.ts`, its bales and crates in `furniture.ts`). `venueTerrain` and `ambiencePlan` (audio) fall back to a default, so set those by hand. What has a roof belongs in `indoors` (`tracks/venue.ts`): no weather, no sun, no birds. Onlookers go through `kit.spectators`, so that they cheer. `createShapes(fine, true)` dresses everybody for winter.

## Direction and quality bar
- Look: a warm, realistic miniature. Low sun, shallow haze, glossy polycarbonate shells, rubber and
  anodized metal, real dirt. Everything must read as an RC car on an RC track, never as grey boxes.
- UI: race-day timing board. Dark ink panels, off-white text, one signal orange accent, condensed
  uppercase labels, tabular numerals. No gradients-for-decoration, no emoji.
- Feel: small, light and very quick. Steering answers within 0.1 s, 0-30 km/h in about a second,
  visible suspension travel, big jumps. In the air throttle raises the nose and braking lowers it.
- Nitro: lag, powerband, higher top speed, heavier. Electric: instant torque, lighter, lower top
  speed. Neither may win everywhere; the balance test enforces it.
- No placeholders, TODOs or dead buttons. Cut content before feel, core systems or visuals.

## Real RC racing
The sport is the brief. Read docs/RC-RACING.md (sourced from the ROAR and EFRA rulebooks) before touching
tracks, race rules, AI, HUD, audio or props, and record every deviation there as a house rule. In short:
- Races run on time plus the last lap; results are laps first, then time. Lap races and open classes are options.
- Qualifying is staggered against your own clock; mains start from a marked two-row grid on a tone. A jump
  start costs 10 s.
- There is no magic reset: a marshal runs over and puts the car back where it left the track.
- Fuel cars pit in numbered boxes behind a barrier. Nobody is serviced on the track.
- Tracks: clockwise, 2.44 to 4 m wide, at most 250 m long, all within 50 m of the drivers' stand, pipe or board edges,
  low dots inside corners, scale-sized jumps, none near pit entry or exit or at the end of a fast straight.
- People are part of the picture: drivers on the stand with transmitters, marshals in vests, mechanics at the pit wall.

## Simulation rules
- Fixed step of 1/240 s (`FIXED_DT`), render interpolation on top. Never read wall time in the sim.
- All randomness through a seeded `Rng`. The same seed and inputs give the same race.
- SI units at true model scale: 1 unit = 1 m, a buggy is about 0.4 m long, gravity 9.81.
- World is y-up. Body axes: +z forward, +y up, +x left. Input steer +1 is right.
- No allocation inside per-step code; reuse scratch objects.

## Testing and definition of done
- Vitest next to the code, through public APIs. Handling ranges are design decisions.
- Test files run side by side, the tests in one file do not. Keep files that race under half a minute; split the longest by power or
  seeds with a `*.testkit.ts` (see `championship/`), or deal out the tracks with `share`. `scripts/bundle-tests.ts` bundles each file first, which makes races 3 times faster.
- Done means: `npm run check` and `npm run e2e` pass, the game was driven in a browser, screenshots
  were judged critically, docs match the code, and the work is committed.

## Known pitfalls
- Hull corners hit the ground in left/right pairs on the same velocity; solving them one by one spins the car.
- Grip can change during a race (`race/tyres.ts`: drying track, tyre change). It is written into `params.tires.table` in place; whoever plans with it reads it
  again (`feelGrip`). Ask `session.wetness` and `competitor.tire`, not the config or the setup.
- More grip is not more control: past 1.2 times the old grip a keyboard driver weaves and takes jumps askew. After any change to grip or steering count the marshal calls of
  `beginner-*.test.ts` before and after with `DRIVE_REPORT=1`, over more `NERVES` than the four in the test; passing its limits is not enough.
- Nobody steers in the air: marshal calls come from how a car leaves the lip. The steering help sees to that in `race/run-up.ts`, for people only; `car.input` stays what the driver asks for.
  What keeps a car on its wheels once it is off the ground, or half off it, is in `vehicle-dynamics/balance.ts`.
- Rivals (`ai-drivers/tuning.ts`) use a share of grip and brakes: change those and they change pace, and with them lap boards, forecasts and heat.
- Traction control looks at wheelspin only. Reacting to sideways slip too slows nitro out of every corner.
- Changing motors, brakes, tyres or AI moves the nitro/electric balance: run `src/features/championship/balance.test.ts`. It races the AI,
  which feathers the trigger: a person on keys feels lag that it never does.
- One simulated drive proves little: a 0.005% change in grip makes another race of it. Compare means over several seeds or
  drivers, before and after, and never tune to a single run.
- Gaps come from the race: `session.gap`, `session.chase` (with the trend of a lap) and `session.lappedBy`. Do not measure them again in a view.
  The HUD's advice (`hud/advisor.ts`) shows one thing at a time, most urgent first: a new warning takes its place in that order.
- Speeds are shown through `speedText` (shared), as players choose km/h or mph; gains and losses in `var(--good)` and `var(--bad)`, never in a colour of their own, as players can swap green for blue.
- Menus and race displays are laid out for a window of at most 1920x1080 and enlarged from there on, or on request (`menu/scale.ts`). Inside `#ui` and `#over` sizes go by the container (`cqw`, `cqh`, `@container ui`),
  never by the window (`vw`, `vh`, `@media`, `innerWidth`); displays over the race go into `overlay()`. Not with CSS `zoom`: Safari counts container units differently there.
- With a second driver the window shows two pictures: `stage` is the player's `View`, `stage.guest` the friend's. Whatever follows "the" driver has to do it
  for `session.player` and `session.guest`; what looks different in each picture asks `stage.drawing` in `onBeforeRender`. The HUD sizes itself with container units.
- Quality is "Auto" by default and may change at the start of any session (`camera/tier.ts`). Scripts that compare pictures or frame times set `camera.quality` themselves.
- `stage.warmUp()` compiles shaders while a session loads. Add meshes in a layer's `create`, hidden if need be, not in mid-race.
- Vitest's `fsModuleCache` stays off: it goes by the test file alone and then tests the code of an earlier day. If a number does not move
  when the game does, suspect the harness first.
- `camera/walls.ts` takes a barrier over 1 m tall for an endless wall: only the fence of the ground may be one.
- Nothing tall may hide the track from the drivers' stand: give `spots` in `surroundings.ts` the height, or ask `site.hides` (`tracks/sight.ts`).
- What a car can hit belongs to the track, not to the scenery: `track.venue` (fence), `track.furniture` (bales, crates, pots) and `track.edging` are
  drawn from the same lists the physics uses. `barriers.all` holds them all together.
- An instanced and a plain mesh must never share a material, nor three's own depth material: three then works out the shader anew
  at every switch, every frame. Cast shadows from instanced meshes with `castInstanced`.
- Ribs and edges thinner than a pixel sparkle in the sun from across the track. Far relief is flat quads in two tones, not boxes.
- Firefox in the tests has a real window here: when every click misses, take a picture of the whole Xvfb screen, a bar of the browser may have pushed the page down.
- Full screen (`menu/ui/fullscreen.ts`) cannot be tested in Firefox under Xvfb: without a window manager it never answers. Headless it does, but has no WebGL.
- A black picture with bloom on, and none without, means one NaN pixel somewhere. Clamp a varying before `pow`: at the edge of a triangle it strays below 0. Never put a whole triangle on one texture coordinate:
  some drivers cannot filter it.
- three stays below 0.188 until `postprocessing` supports it; TypeScript below 6.1 for typescript-eslint.
