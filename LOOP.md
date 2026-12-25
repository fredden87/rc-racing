# LOOP.md - loop memory between sessions

Iteration: 200 · Status: baseline playable, independent review approved · Last push: iteration 199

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
- Easy rivals are not slowed down on carpet and asphalt (tried in iteration 199: a limit of 0.64 g in bends). It helps a newcomer at the Quay by one place, but tears a gap between the easy and the medium field at Boxwood.
- So is medium (iteration 59): `spread` 0.22, hard has none. The last of each field laps about like the first of the one below; its best
  driver is as quick as before.
- Default assists stop wheelspin properly (a full-throttle Skitter used to spin by itself). Off is still the raw car.
- Handling (iteration 195, tuning, user request): grip 1.2 times on every surface, brake torque 1.8 times, anti-lock from the default assists up. 1.3 times the grip was worse:
  the car darts, a thumb is late, and jumps are taken askew (twice the marshal calls on tracks with jumps). Judged over 3 x 8 unseen beginners per track, as 4 are mostly noise.
  Rivals use a smaller share of the grip and brakes, so their laps stayed; heavy electrics pull harder, so motor heat went from 0.023 to 0.020, a lean engine's extra heat from 22 to 32%.
- Of the 185 kB per frame, three and the drawing take about 105. The 80 left in physics and AI (iteration 45) are numbers boxed by the engine, not objects of ours. Longest frame 16.8 ms:
  not worth rewriting the physics for.
- A timed race closes 40 s after the winner for everybody, as in the EFRA rules. Lap races wait for the player.

## Last 10 iterations
191. Past the flag the car has always driven itself home, and the driver had nothing to do but look at its back until everybody was in, up to a whole lap. Now the cameras of the race behind the menu take over: four seconds of the own car, then the closest fight among those who still race, with place and name where the speedometer was, on behind the result sheet. A director shared with the menu (menu/ui/broadcaster.ts) leaves the on-board view when that car needs a marshal. Split screens and people who want less motion stay behind their cars. Checked through podium, results, replay, race again and garage.
192. Whoever is home first no longer has to wait for the others, which took up to 40 s: two seconds after the flag a button offers 'On to the result' (Enter, A or a click), and the rest of the race runs by at six times the speed, exactly as it would have gone. On a split screen once both are home. The soak presses it too, and measures that the race really hurries.
193. Counting what rivals do in whole races found one that never got home: a slip with the finger off the throttle lasted for 1.4 m of road, so a car that came to rest in the middle of one had a third of its throttle for ever, and a marshal who put it back only made the way longer. One race in Larch Hollow lost a Haulaway to that from the second lap on, fifteen calls for a marshal. A slip now ends when the car stops or is handled. Swept 360 races on all tracks, dry and wet: 128 calls for a marshal, no car three times. Balance unchanged.
194. The calendar lacked a real finals venue. Kettledrum Arena is the ninth track: some 155 m of clay built in a city arena, with a big double in front of the main stand, a rhythm lane and full stands on all four sides. At night the house lights are down and spotlights shine through the dust. The Masters now end there. The beginner tests threw out the first layout: jumps right after a bend sent swaying cars over the pipe, 3 to 9 calls a race; hairpins drawn with two points instead of one, wider exits, a smooth lane into the next bend and later, flatter take-offs brought that to about 1, as at Foxhole. A fade that strayed below 0 inside pow gave NaN pixels and a black picture. Far rows are light figures and the crowd casts no shadow: 2.0M triangles a frame, as at Touchline. indoors(venue) now says what has a roof, and club nights rain a little more often, as two tracks of nine stay dry.
195. User request: the game was far too hard. All-wheel brakes locked and swung four-wheel-drive cars 70 to 90 degrees round in a bend, and full lock pushed the front tyres to twice their best slip. Now: 20% more grip on every surface, brakes 80% stronger with anti-lock, the wheel gives the front tyres no more than they can use, firmer yaw damping, and in the air the nose follows the course. From 10 m/s cars stop in 3.2 to 5.2 m (was 3.8 to 6.7). Rivals keep their old pace, so all of it is the driver's. A simulated keyboard beginner laps 24% more in the same time with as many calls for a marshal.
196. Why did a beginner still need a marshal so often? A probe over 216 races showed one cause for nearly all calls: a jump left askew, over the pipe in the air, where nobody can steer. Now the steering help lines the car up on the run-up and between rollers (race/run-up.ts, only as much as it takes, nothing with the assists off or for rivals), and the stability help catches a car that a roller tips over its nose under braking. Calls per race for a keyboard beginner in the Skitter went from 0.81 to 0.06, in the Thunderbox from 1.62 to 0.22, with 5% more laps. The limits of the beginner tests are tighter to match. First version wrote the help into the driver's own input, where it stuck: the session test caught it.
197. The Thunderbox drove over the garden hose as if it was not there: its belly clears 5.5 cm, the hose is 4.5. An edge now stops whatever is taller than about half a wheel's radius, however high the belly rides. In the garden its calls for a marshal went from 2.0 a race to none, over all tracks from 0.22 to 0.06, and it laps half a lap more there. The other cars ride low enough that nothing changes for them.
198. The last place where beginners still ended on their roof was the end of Foxhole's rollers: the help that levels a car in the air let go as soon as one wheel touched, so a car bouncing from crest to crest tilted further with each. It now works on down to two wheels, from a tilt steeper than any berm. Calls per race in the Skitter over all tracks: 0.05 to 0.02, on Foxhole nitro 0.50 to 0.17. The settings say what the two assists do now.
199. Health. Everything that keeps a car on its wheels in the air and on two of them moved from vehicle.ts (670 lines) to vehicle-dynamics/balance.ts, with races on all nine tracks ending bit for bit where they did. Twenty races in a row leak nothing (84 MB), no dead code. Also put the simulated beginner into full fields: third to fifth among easy rivals on seven tracks, last at Boxwood and the Quay, always last in a medium field. Slowing easy rivals in bends there was tried and taken back (see decisions).
200. Probed what iterations 196 to 198 had not: rain, snow and the other four cars are fine, layouts of one's own were not. The board put a full jump at the end of a 14 m straight, from where cars flew into the bend, and banked bends of 4 m as high as long ones, whose end is then a ramp. Such jumps are now built lower (the board says so) and short banks stay low; no layout is refused that was fine before. Over 64 random layouts calls for a marshal went from 0.32 to 0.14 a race, the worst from 4.5 to 2. Laps on own layouts start afresh (`BUILT`).

## Milestones
- Iteration 5: BASELINE COMPLETE. 6 cars in nitro and electric, 5 tracks, 4 modes, 434+ tests, 3 end-to-end tests,
  60 fps at 1080p with 6 cars in Chrome on an M5 Pro. The loop continues.
