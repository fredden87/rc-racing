Build a polished RC car racing game for the browser. The player drives detailed
radio-controlled model cars on purpose-built RC tracks, and chooses both the car
and its power type: nitro or electric. Use original names, cars, liveries, UI
and branding. Do not imitate real RC brands.

You work in a continuous autonomous loop that runs until the user says stop. See
"Autonomous loop" below.

## Hard constraints
- TypeScript in strict mode. No `any`, no `@ts-ignore`.
- Vite with vite-plugin-singlefile. `npm run build` must output one
  self-contained dist/index.html with all JS, CSS, shaders and WASM inlined. It
  must work offline when opened directly from disk.
- Three.js for rendering. For physics, use a custom vehicle model or
  Rapier (the -compat package, which embeds its WASM). Choose early and record
  why. Other npm libraries are allowed when they clearly earn their place. Pin
  exact versions and commit the lockfile.
- No external models, textures or audio files. Generate all geometry, textures
  and sound procedurally.
- 60 fps at 1080p with 6 cars on track, on a modern laptop in current Chrome,
  Safari and Firefox.

## Step 0: AGENTS.md and LOOP.md
Create both files before writing game code.

AGENTS.md, in the repo root, is the working agreement for every AI agent in this
project. Keep it under 200 lines, specific and free of generic advice. Include,
in this order:
- "AUTONOMOUS LOOP - READ FIRST": the full iteration cycle, loop rules, and
  commit and push rules from this prompt. This section must never be removed,
  weakened or summarized away.
- What the game is, plus the hard constraints above
- Exact commands: install, dev, typecheck, lint, test, build
- Architecture rules, slice anatomy and dependency rules
- Short recipes for adding a new slice, a new car and a new track
- Visual direction, driving feel targets and quality bar
- Simulation rules: fixed timestep, seeded randomness, units and scale, no
  rendering in domain code
- Testing expectations and the definition of done for a change
- Known pitfalls, added as they are discovered

Follow it yourself, and update it in the same change whenever a decision or
command changes. Never let it describe something that is not true of the code.

LOOP.md is the loop's memory between sessions. Keep it under 150 lines with:
current iteration, status, prioritized backlog, blocked tasks, key decisions,
last push and the last 10 iterations. Git history holds the rest. Seed the
backlog with the roadmap and all requirements in this prompt.

## Architecture: vertical slices
Organize by feature, not by technical layer. Each slice owns everything it needs:
state, simulation logic, data definitions, rendering, UI and tests.

```
src/
  app/        bootstrap, game loop, slice registration
  shared/     small kernel: event bus, clock, seeded RNG, math, core types,
              physics world, rendering primitives, UI primitives
  features/
    vehicle-dynamics/  powertrain/  cars/  garage/  tracks/  surfaces/
    race/  ai-drivers/  camera/  input/  hud/  effects/  audio/  pit-stop/
    progression/  time-trial/  save-load/  tutorial/
```

Rules:
- A slice exposes a public API through its index.ts. No deep imports into
  another slice.
- Slices communicate through public APIs, typed events or registration. No
  circular dependencies.
- shared/ never imports from features/, and contains no game rules. Move code
  there only when at least two slices really need it.
- Simulation logic must run without DOM or Three.js, so it can be tested headless.
- Each slice registers its own systems, UI and save data. Adding a slice should
  not require edits in other slices.
- Enforce the boundaries with lint rules, not just documentation.
- Create a slice when its feature is built. No empty scaffolding, and no
  internal layers a small slice does not need.

## Driving feel
Driving is the heart of the game and must be fun before anything else is added.
- The cars must feel like small, light, very quick RC models, not full-size cars
  scaled down: sharp steering, fierce acceleration, visible suspension travel,
  bouncing over bumps, and big jumps.
- Simulate per-wheel suspension, tire grip with slip, weight transfer,
  drivetrain (2WD or 4WD) and different grip on clay, loose dirt, grass,
  carpet and asphalt.
- In the air, throttle raises the nose and braking lowers it, as on real RC cars.
- Easy to pick up, rewarding to master. Offer steering and stability assists
  that can be turned off.
- Cars can roll over. Provide a quick reset to the track with a small time cost.
- Collisions must be stable: no tunneling, jitter or cars launched into the air.

## Nitro and electric
Every car is available in both versions. The choice must change how the car
drives, sounds and looks, and how a race is planned.

Nitro:
- Small two-stroke engine with idle, a rising powerband, slight throttle lag, a
  centrifugal clutch and a two-speed gearbox
- Higher top speed, more weight, and a balance that shifts as fuel is used
- Fuel tank that requires pit stops in longer races, and engine temperature that
  punishes long full-throttle abuse
- Loud, high-pitched engine sound, exhaust smoke, visible engine, tuned pipe and
  fuel tank, and a starting sequence

Electric:
- Instant torque, strong acceleration out of corners, and adjustable drag brake
- Lighter and quieter, with a lower top speed
- Battery charge with gradual voltage sag, motor temperature, and a battery swap
  in longer races
- Characteristic motor whine, tire and gear noise, visible motor, speed
  controller and battery pack

Balance them so each has tracks and race lengths where it is the better choice,
but neither is always best.

## Cars
At least 6 original cars with different handling and appearance:
- 2WD buggy, 4WD buggy, truggy, monster truck, short course truck, touring car
- Each has stats, a personality, several liveries, custom colors and a racing
  number.
- Garage with a rotating 3D view, stat comparison, a nitro/electric switch that
  visibly changes the model and stats, and a test-drive button.
- Simple setup options with a clear effect: tires, gearing, suspension stiffness
  and ride height.

## Tracks
At least 5 tracks, defined as data (spline, width, elevation, surfaces, props):
1. Outdoor clay track with jumps, berms and a rhythm section
2. Indoor carpet or asphalt track with tight technical corners
3. Backyard track through grass, garden paths and homemade ramps
4. Beach or gravel pit track with loose surfaces and large elevation changes
5. Floodlit night race
- Track-side details that show the small scale: drivers' stand, pit tables,
  tools, pipes as track edges, tents, flags, grass blades and spectators.
- Choose lap count, number of opponents, difficulty and time of day.

## Game modes
- Quick race, time trial with a ghost car, championship, and free practice.
- Race flow: grid, countdown, laps, live positions, pit stops, finish, results.
- Reliable checkpoints that detect shortcuts and wrong-way driving.
- 5 AI opponents that follow racing lines, brake for corners, handle jumps,
  overtake, make believable mistakes, recover when stuck and visit the pits. They
  use the same physics as the player, with no hidden speed boosts.
- Progression: earn credits, unlock cars, parts and liveries. A nitro and an
  electric version of a starter car are available immediately.

## Visual direction
Graphics are a top priority. Aim for a rich, realistic miniature look where
everything reads as a real RC car on a real RC track, not grey-box primitives.
- PBR materials, ACES tone mapping, soft shadows, environment lighting, ambient
  occlusion, subtle bloom, and antialiasing that works with post-processing.
- Detailed cars: glossy painted body shells, decals, treaded tires, wheels,
  working suspension arms and shocks, steering front wheels, wing and antenna
  that sways.
- Dust, dirt spray, tire marks, exhaust smoke, sparks and dirt building up on
  the body.
- Convincing procedural clay, dirt, grass, carpet and asphalt with visible wear
  along the racing line.
- Shallow depth of field and motion blur used sparingly, never so that it hurts
  playability. Players can turn both off.
- One cohesive art direction across world and UI.

## Camera, controls and UI
- Cameras: chase, close low chase, drivers' stand (fixed position, follows the
  car, as in real RC racing) and a cinematic replay after the race.
- Keyboard, gamepad with analog throttle and steering, and touch. Controls can
  be remapped.
- HUD: position, lap, lap times, speed, minimap, temperature, and fuel or battery
  depending on the car.
- Pause menu, separate volume controls, low/medium/high quality settings, and a
  short playable tutorial that lets the player feel the nitro/electric difference.

## Technical requirements
- Fixed physics timestep with render interpolation, so handling is the same at
  every frame rate.
- Define cars, powertrains, surfaces, tracks and championships as typed data, so
  new content needs no engine changes.
- Use instancing, shared materials, level of detail and proper disposal. Avoid
  allocations in the main loop.
- Synthesize engine sound from the actual RPM and load, with no clicks or
  audible loops. Start audio only after user interaction.
- Save progress, settings, setups and best ghosts to localStorage with a
  versioned, validated format and migrations, plus JSON export and import.
  Handle unavailable storage gracefully.

## Testing
- Vitest for simulation logic, placed next to the code in each slice. Test
  behavior through public APIs, not implementation details.
- Headless driving tests with fixed input: acceleration, top speed, braking
  distance, cornering and jump landing stay within defined ranges for every car
  in both nitro and electric versions.
- A headless test where AI drivers finish a race on every track with a fixed
  seed, without getting permanently stuck.
- A balance test that compares nitro and electric lap times and total race times
  across tracks and race lengths, and fails if one type wins everywhere.
- Tests for lap counting, shortcuts, wrong-way driving and pit stops, plus a
  save/load round-trip.
- Playwright smoke test against the built dist/index.html: it loads, starts a
  race, renders and logs no console errors.

## Roadmap
Deliver one playable vertical slice at a time, in this order. Split each step
into as many iterations as it needs.
1. AGENTS.md, LOOP.md, tooling, and a thin end-to-end slice: one attractive
   track section and one detailed buggy that is fun to drive
2. Nitro and electric powertrains with distinct handling, sound and appearance
3. A complete first track, surfaces, cameras, checkpoints and lap timing
4. AI opponents and the full race flow with HUD and pit stops
5. All cars, the garage and setup options
6. All tracks, time trial with ghost, and championship
7. Progression, save/load, replay, touch controls and tutorial
8. Visual polish, audio polish, balance and performance

If something must be cut, cut the amount of content, never the driving feel,
core systems or visuals. No placeholders, TODOs or non-functional buttons.

## Autonomous loop: runs until the user says stop
There is no finished state. Only the user can end the loop, by saying stop or by
creating a file named STOP in the repo root. Never create or delete that file
yourself, and never continue past it.

Re-read the loop section of AGENTS.md at the start of every iteration and after
any context compaction or restart.

Each iteration:
1. Check for STOP. If it exists, leave the repo in a working state, update
   LOOP.md, commit, push and end.
2. Read AGENTS.md, LOOP.md and the recent git log. Finish or revert any
   half-done work first.
3. Pick the single most valuable next task. Priority: broken build or tests,
   bugs, driving feel, unfinished roadmap steps, visual quality, gameplay depth,
   performance, new content.
4. Implement it as one small, complete change with relevant tests.
5. Run typecheck, lint, tests and build. Drive the game in a browser, review
   screenshots critically and fix what looks or behaves poorly.
6. Fix every failure. Update LOOP.md, and AGENTS.md if needed.
7. Commit, and push when the push rules say so. Start the next iteration
   immediately.

Loop rules:
- Do not stop to ask for permission, report progress or declare the project
  complete. Make a reasonable decision, log it and continue.
- When the roadmap is done, play the game as a critical player, find the weakest
  parts and add improvements to the backlog. Repeat until stopped.
- After 3 failed attempts at a task, return to the last good commit, log what
  was tried, mark it blocked and take another task.
- Every iteration must make a real improvement. No busywork, needless rewrites
  or changes that only look like progress.
- Every fifth iteration, focus on health: remove dead code, fix slice
  boundaries, check performance and correct outdated documentation.
- Never weaken, skip or delete a test just to make checks pass. Change handling
  ranges only as a deliberate, logged tuning decision.
- Work only inside this repo, on the branch "autonomous". Never rewrite pushed
  history, publish, deploy, spend money or touch secrets. If a task needs any of
  these, mark it blocked and continue with something else.

## Commit and push
Commit and push regularly without asking.

Commit:
- Commit at least once per iteration, and whenever a self-contained part of a
  larger task works. Never leave finished work uncommitted.
- Commit only when typecheck, lint, tests and build pass.
- Keep each commit to one logical change. Use Conventional Commits with the slice
  as scope, for example: feat(powertrain): add nitro clutch and powerband
- Review the diff before committing. Never commit secrets, node_modules, dist,
  screenshots, logs or the STOP file. Keep .gitignore up to date.

Push:
- Push to origin/autonomous after every 3 iterations, after each completed
  roadmap step, and before ending a session or stopping because of STOP.
- Push only commits that pass all checks. Never push to main, and never force
  push.
- If the remote has new commits, fetch and merge them, rerun all checks, then
  push. Never discard someone else's work.
- If a push fails because of network, authentication or a missing remote, log it
  in LOOP.md, keep working locally and retry after the next iteration. Never
  change credentials or remote settings to get around it.
- Record the iteration number of each push in LOOP.md.

## Baseline milestone
Reaching this does not end the loop. Log it in LOOP.md and keep improving.
- All checks pass, and dist/index.html runs on its own with no console errors.
- The player can choose a car, choose nitro or electric, choose a track and
  complete a full race against AI opponents.
- Nitro and electric are clearly different to drive, hear and see.
- Every car is stable and fun to drive on every track.
- Saving and reloading restores progress, settings and ghosts.
- AGENTS.md matches the actual code and commands.

Start now with Step 0, then enter the loop.
