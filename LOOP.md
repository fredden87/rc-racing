# LOOP.md - loop memory between sessions

Iteration: 210 · Status: baseline playable, independent review approved · Last push: iteration 210

## Backlog (in priority order)
1. Race screen: name the quickest cars for the track, now that every ground has its own, and let a player with several cars switch there instead of
   in the garage. The holders of the track records (`time-trial/board.ts`) are within one percent of the quickest.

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
- Easy rivals are not slowed down on carpet and asphalt (tried in iteration 199: a limit of 0.64 g in bends). It helps a newcomer at the Quay by one place, but tears a gap between the easy and the medium field at Boxwood. What works is slowing the back of the field only (iteration 206, `astray` 0.5; at 1 the last is more than 1.5 times as slow as the first).
- So is medium (iteration 59): `spread` 0.22, hard has none. The last of each field laps about like the first of the one below; its best
  driver is as quick as before.
- Default assists stop wheelspin properly (a full-throttle Skitter used to spin by itself). Off is still the raw car.
- Handling (iteration 195, tuning, user request): grip 1.2 times on every surface, brake torque 1.8 times, anti-lock from the default assists up. 1.3 times the grip was worse:
  the car darts, a thumb is late, and jumps are taken askew (twice the marshal calls on tracks with jumps). Judged over 3 x 8 unseen beginners per track, as 4 are mostly noise.
  Rivals use a smaller share of the grip and brakes, so their laps stayed; heavy electrics pull harder, so motor heat went from 0.023 to 0.020, a lean engine's extra heat from 22 to 32%.
- Of the 185 kB per frame, three and the drawing take about 105. The 80 left in physics and AI (iteration 45) are numbers boxed by the engine, not objects of ours. Longest frame 16.8 ms:
  not worth rewriting the physics for.
- Road cars (iteration 209, tuning): 6% less grip than the other cars on anything coarser than asphalt (`ROAD_CAR_LOSS`). Each ground now has its own leaders: Needle and Whippet on asphalt and carpet, Quadrel on clay and turf, Thunderbox and Brackish in the loose and the snow.
- Gentler keys do not help beginners (tried in iteration 208): less throttle with the wheel turned costs 4 to 10% a lap, a slower ramp 3%, with no fewer calls worth the name.
- A timed race closes 40 s after the winner for everybody, as in the EFRA rules. Lap races wait for the player.

## Last 10 iterations
201. On the quick race screen the difficulty lay below the edge of a 720p window, under the weather and the format. Now it comes first, then length, format and opponents, then daylight and weather; a browser test keeps it in sight. Tried and left alone: more lead for the run-up help (0.6, 0.9 and 1.2 s, dry and wet) makes no difference beyond noise.
202. Can anybody race with the assists off? Measured: a keyboard driver laps once in two minutes, a careful one on a gamepad two thirds of the usual laps with one call for a marshal, mostly from jumps. The car itself is sound: brakes hold well up to some 60% of the pedal, only a stamped one in a bend swings the tail round, and corners are clean. So it stays raw, but the race screen now says what each level does instead of one line for all three. (A first probe claimed any braking spun the car: it had measured cars that were already reversing.)
203. Whoever scrolled down to the class or the assists on the race screen of a small laptop lost the track list and the plan, and two thirds of the screen went empty. Both now stay in sight from a window height of 620 px up (was 760), and below 700 px the plan is a little smaller, so that the best laps fit under it on every track.
204. After the easy first cup came four medium series, and in a medium field a newcomer is always last (measured in 199). The Grass Roots League is now the second step: an easy field, longer mains and one in the wet, for a prize between its neighbours. From there series only get harder and better paid. A random player also clicked some 900 times through all screens, resizing and pausing as it went: no error and no dead end.
205. Health. Firefox and Safari's engine, not run since iteration 195, both failed one test: the ones added in 201 and 203 promised a 720p layout in their window of 960 x 540, which has two columns. They now ask for it only where there is room for three. Everything else passes in both. Twenty races in a row leak nothing (82 MB), no dead code, a steady 30 fps on this laptop as before.
206. Put the simulated newcomer into full easy fields again, now also one who half follows the line on the ground: first in the garden and in the snow, but always last at Boxwood, the second evening of the very first cup. Not for lack of speed: every rival, the first-timer too, cut its chain of hairpins almost straight. Now the further back a rival stands in an easy field, the less of the line they find (`astray`); the quickest is as quick as before, so the step to medium stays. The last lap 5 to 9% slower, and a newcomer gains up to half a place on most tracks. Beginners on marshal duty keep their old ways. The first cup goes to Saltpan Pit instead of Boxwood, which remains the hardest place to start at.
207. The balance between nitro and electric had only ever been measured with the AI, which feathers the trigger. The simulated keyboard driver lapped 6% slower in nitro, behind in 33 of 36 pairings: after every lift the engine fell to idle and the clutch let go, so for a tenth of a second nothing happened. The stability help now keeps the revs just under the clutch's bite while the car rolls (`assists.revs`, people only, not on the brakes, not with the help off). The gap is 2.6%, which fits an engine that wins on distance. Tried and dropped: the same for rivals (half a percent quicker, breaks the balance at the Quay) and a drag brake for nitro (slower).
208. A seventh car, the first new one since the start: the Whippet, a formula car with open wheels, a wing at each end, a helmet in the cockpit and drive to the rear only, for 4200 credits. Over a lap it is level with the Needle at the Quay and Lanternfield (nitro a tenth quicker, electric a tenth slower) and the slowest of all in the garden and the gravel. Like the Needle it enters on asphalt and carpet only (`isRoadCar` in cars). The nitro record at the Quay is held with it now; no times on the boards had to move.
209. Measuring the Whippet showed that the Needle was the quickest car on six tracks of nine, clay parks and the football ground among them, so whoever had bought it needed no other. Low floors now cost road cars grip on everything coarser than asphalt (see decisions), and a test holds that road cars lead on asphalt and carpet and nowhere else. The record at Touchline moved by a tenth, as the quickest car there had been the Needle. The Whippet in nitro turned out to drop its nose into the gap of the double at Larch Hollow, and to stay there, whenever it came out of the bend before it too slowly: its hull sits higher now and the front holds better, with less downforce to keep it level with the Needle.
210. Health. All three browsers pass, twenty races in a row leak nothing (84 MB), frames a steady 33 ms on this laptop, and the Whippet draws with fewer triangles than the buggies. The cars that hold the track records dated from before the road cars lost their grip on clay: five changed hands, and a test now keeps every holder within one percent of the quickest car.

## Milestones
- Iteration 5: BASELINE COMPLETE. 6 cars in nitro and electric, 5 tracks, 4 modes, 434+ tests, 3 end-to-end tests,
  60 fps at 1080p with 6 cars in Chrome on an M5 Pro. The loop continues.
