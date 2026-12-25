# LOOP.md - loop memory between sessions

Iteration: 148 · Status: baseline playable, independent review approved · Last push: iteration 148

## Backlog (in priority order)
(empty: play critically and add what is weak)

## Blocked
(nothing)

## Key decisions
- User: the target machine is a MacBook, much faster than the Linux laptop used from iteration 84 on. Judge frame rates there only (60 fps on an
  M5 Pro). The laptop's Radeon 780M under WSL does about 30 fps on medium at 1080p: no reason to cut detail.
- Custom vehicle physics instead of Rapier (reasons in AGENTS.md).
- True model scale in metres; 240 Hz fixed step.
- Started with /implement-parallel-native: core built first, then slices built in parallel by
  delegated workers and integrated, then an independent review.
- User request: delegated workers run on Opus 5.6 medium, reviewers on Opus 5.6 high.
- User request: make racing real. Researched ROAR and EFRA rules into docs/RC-RACING.md; race rules, tracks,
  AI and UI follow it, deviations are listed there as house rules.
- Balance (iteration 4): electric has 10% less kV and current and 20% less capacity, nitro 20% more torque, less lag,
  a 15% stronger brake and burns 22% less. Nitro is quicker on Foxhole and Lanternfield and over long distances,
  electric in the garden and on the salt pan; the hall is even. All gaps stay under 7%.
- Balance (iteration 19, tuning of all six cars): nitro has 5% more torque, 0.052 s lag, a lighter crank and an 8% lighter unit.
  Two-minute races hang on the launch and the first lap; amps, kV, clutch and gearing hardly move them. Nitro against
  electric over a lap / short / long race: Foxhole -0.4/-0.3/-3.6%, hall -0.6/+0.5/-0.1%, garden +3.6/+3.9/+4.7%,
  salt pan +0.4/+0.8/+0.3%, Lanternfield -0.8/0.0/-4.3% (minus: nitro quicker). Sprints on Foxhole remain close.
- Balance after the new layouts (iterations 78 to 80, long race): Foxhole -3.5%, hall +1.5%, garden -0.2%, salt pan +0.5%, Lanternfield -1.9%,
  Cordage Quay -5.3%. Less one-sided than before; no change to cars or motors.
- Fuel (iteration 27): `burn` 0.0076 gives nitro 8 min on hard clay, 9 to 10 on medium. From 0.0078 on it starts to lose its
  long-race edge on Foxhole (3.5% there), because it has to stop as well.
- Tyres (iteration 32, tuning): slick 1.10 on asphalt (was 1.04) and 0.88 on clay (was 0.82), pin 0.84 on asphalt (was 0.86). Pins
  are quickest on clay and carpet, blocks in the loose, slicks on Lanternfield; the wrong set costs 1 to 8%, slicks in the
  loose far more. `bestTire(track)` reads it from the surfaces of the track.
- Setup (iteration 33): springs and ride height have an ideal per surface, by its bumps (`setupGrip`); the kit setup is neutral,
  so handling ranges and balance stay as they are. Rivals keep kit springs, but tune motor and tyres (`tunedFor`, `bestTire`).
- Classes (iteration 34): `ruggedness`, the garage's rough ground score, decides the grip left in ruts (`ruggedGrip`, 0.22 per
  point); up to clay all are equal. The Thunderbox costs 2800 instead of 4200, as it is slow on smooth tracks.
- Easy fields are a ladder (iteration 41): `spread` 0.34 takes up to a third of the speed off by standing on the day.
- So is medium (iteration 59): `spread` 0.22, hard has none. The last of each field laps about like the first of the one below; its best
  driver is as quick as before.
- Default assists stop wheelspin properly (a full-throttle Skitter used to spin by itself). Off is still the raw car.
- Of the 185 kB per frame, three and the drawing take about 105. The 80 left in physics and AI (iteration 45) are numbers boxed by the engine, not objects of ours. Longest frame 16.8 ms:
  not worth rewriting the physics for.
- A timed race closes 40 s after the winner for everybody, as in the EFRA rules. Lap races wait for the player.

## Last 10 iterations
139. A winter ground, Larch Hollow: rolled snow (`snow`, `powder`, `ice` in surfaces), one long bend flooded and frozen, snowed-in spruces and bare larches, a log hut, snowmen, a fire basket, people in padded jackets, gloves and woolly hats (`createShapes(fine, true)`), blue dye for the start line, grid and racing line. New series, the Frost Cup. Snow first had no ruts, which made the touring car quickest; with `bumps` 5.5 mm three kinds of car lie within 0.15 s. The double was too long for a nitro on snow, which then crawled through it at 1.2 s a lap: gap cut to 0.85 m, nitro against electric over a long race went from 6.7% to 2.7%. `draw` 0.7.
140. Health. `venues.ts` held five grounds in 588 lines; each has its own file now, like the others (`hall`, `garden`, `beach`, `floodlit`, `clay-park`), pictures of all five unchanged. The soak test called eight tracks a leak: 32 races show the heap level at 75 to 80 MB once every ground has been seen, and one track over and over adds 0.2 MB of compiled code a race. It warms up over ten races now and then allows 6% instead of 15%. No dead exports, npm audit 0, Larch Hollow draws as fast as Foxhole.
141. It snows at Larch Hollow: 4200 flakes at dusk, a few in the morning, none at noon (`tracks/view/snowfall.ts`). They keep their place in the world and repeat round whichever camera looks, all in the vertex shader, so both pictures of a two-player race have them and the processor does nothing. Under two pixels a flake fades instead of sparkling.
142. The replay can follow any car (button, up and down, d-pad), with an edit of its own for that car (`only` in `replay/shots.ts`). Up to twelve passes, hits and big jumps are marked on the time bar, can be clicked, and "Next moment" (M, LB) goes from one to the next. Tried in the browser at 1280, 1024 and 600 px, where the time bar has a row to itself. After 141 Firefox showed a promise of the sound device breaking when a page is left; fixed. Paused here at the user's request; next: 143.
143. Tyres left no visible track on snow (5% darker, sand 20%). Snow and deep snow take grey-blue ruts now, and a test asks every loose ground to show where a tyre has rolled. Looked at at noon and dusk over two laps.
144. A new format, the handicap: the slowest car leaves on the tone, the quickest last, each held until its number is called (`race/handicap.ts`, `headStarts` in the session). Every rival is timed alone on an empty track (0.3 to 0.5 s of computing), the player by their latest race there (`menu/pace.ts`, saved). Over six medium races the field is spread over 185 instead of 695 m after two minutes, and four drivers lead instead of three. Timing them all at once did not work: quick cars got stuck behind slow ones. Both ends of the grid looked at in the browser.
145. Health. The text audit now opens the result sheet and a replay too, and says so when a screen does not come up; it takes 46 s. It showed the replay bar over a third of a phone held sideways: slimmer there now. The soak needs 98 s instead of 200, as its first ten races only have to fill the caches; heap level at 73 to 79 MB, nothing leaks. No dead exports, npm audit 0; three and TypeScript stay where they are (see pitfalls).
146. At Lanternfield lit windows floated in the dark: two out of three had no house behind them. 26 terraced houses stand round the allotments now, with pitched roofs, chimneys and two rows of windows, some of them lit (`house` in `tracks/view/floodlit.ts`). Looked at by night and at dusk.
147. Club nights have a fifth kind, the handicap night, with cars of every class. The leaderboard says how long each car on the grid still
has to wait, and the result sheet lists when each one started. Seen while testing: the countdown sent a tick at nought, so a beep
sounded under the tone and a "0" stood on the screen in a handicap. It counts 3, 2, 1 now, with a test.
148. A third state of the track, "Drying": soaked at the tone, dry after 85% of the race (`wetnessAt` in surfaces, `wetness` on the session). Grip comes back every second, rivals find their new limits in turn (`feelGrip`), puddles shrink with the driven line drying first, spray turns to dust and the clouds break up. At Lanternfield blocks lap 1.9 s quicker at the start and slicks 0.2 s at the end. Heats before a drying main are wet. Also in club nights and own series. Next idea: other tyres at a pit stop.

## Milestones
- Iteration 5: BASELINE COMPLETE. 6 cars in nitro and electric, 5 tracks, 4 modes, 434+ tests, 3 end-to-end tests,
  60 fps at 1080p with 6 cars in Chrome on an M5 Pro. The loop continues.
