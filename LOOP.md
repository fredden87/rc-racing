# LOOP.md - loop memory between sessions

Iteration: 157 · Status: baseline playable, independent review approved · Last push: iteration 157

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
148. A third state of the track, "Drying": soaked at the tone, dry after 85% of the race (`wetnessAt` in surfaces, `wetness` on the session). Grip comes back every second, rivals find their new limits in turn (`feelGrip`), puddles shrink with the driven line drying first, spray turns to dust and the clouds break up. At Lanternfield blocks lap 1.9 s quicker at the start and slicks 0.2 s at the end. Heats before a drying main are wet. Also in club nights and own series. Next idea: other tyres at a pit stop.
149. At a stop the crew looks at the ground: if another set brings 3% more grip over the rest of the race and 45 s are left, it goes on after the fuel or the pack, for 2.6 s (`freshTire` in race, `changeTyres` in pit-stop). Rivals do the same. The car shows the new tyres, the box says what is coming, and pulling away early cannot skip them. It also rescues whoever starts on the wrong set. Seen in the browser at Lanternfield, blocks to pins. 148 passed Firefox and WebKit.
150. Health. `session.ts` had grown to 527 lines; water, grip and tyre changes live in `race/tyres.ts` now, behaviour unchanged. Nitro against electric on a drying track: within 1.6% on all six outdoor tracks (3 min, 3 seeds). Soak: heap level at 72 to 78 MB, nothing leaks. Text audit clean, no dead exports, npm audit 0. AGENTS.md says where the grip of the moment is found.
151. The other way round: "Shower" starts dry, clouds close in, and after a third of the race it rains (`rainAt`, `session.rain`, `tracks/view/rainfall.ts`: 7500 streaks worked out on the graphics card). Puddles grow and show rings where drops land, crumbs and rubber wash away, birds fall silent under the rush of the rain, race control calls it, and the crew changes tyres. Also in club nights and own series. Checks use three quarters of the processor now: 76 s instead of 88. Looked at on the quay at dusk, in the clay park and at Lanternfield by night.
152. Two out of three onlookers on their feet bring an umbrella when a shower is forecast, hold it rolled up and open it when the rain reaches them, each at a moment of their own (`tracks/view/umbrellas.ts`, pose `shelter`). Looked at in the clay park and on the quay. The e2e race for two now has a shower coming, so all three browsers compile the rain; 151 passed Firefox and WebKit.
153. A replay had the weather and the evening light of the flag from its first second on. It goes by the race clock of what is shown now (`ago` on the replay and the scenery, `weatherAt` on the session): puddles, rain, umbrellas, spray, sky and sound go back with it, also when seeking. Watched in the browser: dry at 0:03, raining at 0:52, dry again after going back.
154. The nine minute main of the Lantern Endurance is run on a drying track, and rain comes in the finale of the Five Grounds Season. A heat has the weather with which its main starts (`beforeTheChange` in surfaces, `roundWeather` in championship), and rivals and the tyre advice of the current session go by that. Seen in the browser.
155. Health. The soak goes through all four kinds of weather, with the rain falling: heap level at 74 to 80 MB, nothing leaks. A frame at the quay costs the same dry, wet and in a shower (36 to 37 ms on the laptop at high). The kinds of weather stand in one list instead of four, and AGENTS.md says how to add one. No dead exports. 154 passed Firefox and WebKit.
156. **Grip on the driven line.** A drying track had one grip everywhere, while the picture and race control spoke of a dry line. Now the
water goes first where the cars drive: halfway a car on the line has about 10% more grip than one beside it, none once the track is dry.
Each car's table lies between its dry and its soaked one, by its distance to the racing line; drivers plan with the grip of the line.
Slicks pay off from a third of a drying race on. Over 48 races in four weathers: marshal calls, spread and nitro/electric places unchanged.
157. Larch Hollow was the one outdoor track without weather. "Snowfall" is its shower: after a third of the race 20,000 flakes thicken in the air (`snowfall.ts`, worked out on the graphics card), fresh snow whitens the ground, buries the polished line and the paint of the grid, and shows every tyre track. Snow keeps 92% of its grip on blocks and 86% on pins. No umbrellas, no patter, more powder off the wheels, calls and notes of its own (`snows(track)`). In the club calendar and the dusk final of the Frost Cup. Seen in the browser.

## Milestones
- Iteration 5: BASELINE COMPLETE. 6 cars in nitro and electric, 5 tracks, 4 modes, 434+ tests, 3 end-to-end tests,
  60 fps at 1080p with 6 cars in Chrome on an M5 Pro. The loop continues.
