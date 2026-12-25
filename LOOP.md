# LOOP.md - loop memory between sessions

Iteration: 166 · Status: baseline playable, independent review approved · Last push: iteration 166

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
157. Larch Hollow was the one outdoor track without weather. "Snowfall" is its shower: after a third of the race 20,000 flakes thicken in the air (`snowfall.ts`, worked out on the graphics card), fresh snow whitens the ground, buries the polished line and the paint of the grid, and shows every tyre track. Snow keeps 92% of its grip on blocks and 86% on pins. No umbrellas, no patter, more powder off the wheels, calls and notes of its own (`snows(track)`). In the club calendar and the dusk final of the Frost Cup. Seen in the browser.
158. Full screen, with a switch under Graphics and the F key anywhere (unless the player gave F another job, or is typing). Escape still pauses in browsers that let the game keep it; in the others leaving full screen by Escape pauses the race, while leaving with F drives on. The e2e test found a fault in quick changes back and forth. It passes in Chrome and WebKit; Firefox under Xvfb never answers a request for full screen, not even on an empty page, so it is skipped there and runs on a Mac.
159. The minimap kept up to a quarter of its box empty, for a dash far below the track that stood for the drivers' stand and that nothing explained. It shows the lap and the pit lane alone now (`lapBox`): the box is a tenth lower and covers less of the road, the lap in it is larger. The plans in the menus keep the stand. Looked at on three tracks.
160. Health. The soak never raced in the new snowfall: it only offered Larch Hollow weather that does not exist there. It asks the track now (`weathersOf`). Twenty races: heap level at 74 to 81 MB, nothing leaks. Snowfall costs no frame time (35 ms dry and snowing, laptop at high), and nitro is 0.6 to 3.0% behind electric in it over three cars and six seeds, against 0.4 to 2.2% without snow. No dead exports, npm audit 0, text audit clean.
161. Quality started at Medium, so whoever never opened the settings on a fast MacBook never saw the game at its best. "Auto" is the new default (`camera/tier.ts`): it takes the median time between frames of every session, the race behind the menu included, and goes a step up or down between two races, never during one. What proved too much is not tried again until Auto is chosen anew; Medium is only given up below 22 pictures a second. Saves from before keep the quality they had. Tried in the browser: up to High in a small window, back to Medium when slowed down to 31 a second.
162. Eight patterns existed, but each was tied to one livery: own colours went on, the pattern stayed. The paint tab has masks now (`garage/masks.ts`): a player who owns a livery can use its mask on every car, in any colours, and a plain body needs none. A mask not owned can be held up to the car, with a note which livery brings it. That gives liveries of other cars a use too. Saves from before load as they were.
163. The plans of the tracks had a dash and a dotted line that nothing explained. Large plans say DRIVERS and PITS now, as the drawing board does, and the small ones in the calendar and the series use their room for the lap alone. Before that, the whole way from the menu through a race in the snow to the result sheet, the series and the club night was looked at in the browser: no errors.
164. At night a car driving towards a floodlight went nearly black. The ground is lit by pools of its own, but the surroundings that light the cars had black soil below: nothing came back up from a bright track. Under floodlights and in the hall at night the ground throws its light up now (`LIT_GROUND` in `sky.ts`), so flanks, tail and the dark side of the boards can be read; surfaces that face up look as before. Compared before and after at the same moments of a race, dry and wet.
165. Health. The garage screen had grown to 581 lines; liveries, colours, masks and number live in `garage/ui/paint.ts` now. That showed a fault from 162: a mask held up to the car stayed on it when changing tabs. It is put down like a livery now. The paint tab was gone through in the browser: hold up, change tabs, buy, mask, back to the livery. Soak clean, no dead exports, npm audit 0.
166. **Marshal duty**, a mode of its own: whoever has raced stands at a post in the next heat. Six beginners race for two and a half minutes; the player runs to a car that is off, carries it back to where it left the track and steps in when nobody comes. Points by how long the car stood, minus five for standing in the way or setting a car down in front of another; after ten seconds the nearest post does it. Beginners (`novice`) freeze or steer the wrong way about every 110 m and shout for help when they hit something: 11 to 31 calls a shift on every track, never more than 37 s without one. Keys, stick, or hold mouse or finger where to go. New slice `marshal-duty`; the race gives it `lift`, `carry` and `setDown`. Played with a script that only sees the screen on five tracks, wide, upright and on its side.

## Milestones
- Iteration 5: BASELINE COMPLETE. 6 cars in nitro and electric, 5 tracks, 4 modes, 434+ tests, 3 end-to-end tests,
  60 fps at 1080p with 6 cars in Chrome on an M5 Pro. The loop continues.
