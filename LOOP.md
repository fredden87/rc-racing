# LOOP.md - loop memory between sessions

Iteration: 175 · Status: baseline playable, independent review approved · Last push: iteration 175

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
166. **Marshal duty**, a mode of its own: whoever has raced stands at a post in the next heat. Six beginners race for two and a half minutes; the player runs to a car that is off, carries it back to where it left the track and steps in when nobody comes. Points by how long the car stood, minus five for standing in the way or setting a car down in front of another; after ten seconds the nearest post does it. Beginners (`novice`) freeze or steer the wrong way about every 110 m and shout for help when they hit something: 11 to 31 calls a shift on every track, never more than 37 s without one. Keys, stick, or hold mouse or finger where to go. New slice `marshal-duty`; the race gives it `lift`, `carry` and `setDown`. Played with a script that only sees the screen on five tracks, wide, upright and on its side.
167. The result sheet of a quick race offers "Marshal the next heat", as every club asks of its drivers: same track, light and weather. After two whole shifts in the browser: the display counted a car more than the report, as work after the flag still scored; the books close with the flag now. A car is judged by the time that is shown, the third mark is called "Slow", and the player no longer runs through the other marshals.
168. A marshal hears what the hands do: a click when a car is picked up, two tones for one put back, a buzz for a fault; race control calls the car that needs help. Two club badges for it: ten cars back in one heat without a fault, and a hundred cars in all. The sheet after a shift lists the credits like that of a race.
169. A replay showed the last set of tyres from the first second, also when the crew had changed them on the way. The set on the car is part of the recording now. Seen in the browser: pins at the start of the replay, slicks from the moment they went on.
170. Health. The soak now marshals after every fourth race, with a car in the player's hands when the heat is left: twenty rounds, nothing leaks (heap 73 to 80 MB, 135 geometries, 60 textures throughout). npm audit finds nothing, no dead exports.
171. On marshal duty the number of a car outside the picture only stuck to the edge. It has a point now that turns to the side where to run, also when the car is behind or right under the edge. Seen on a desktop and on a phone lying down.
172. **Freestyle**, a mode of its own: a minute and a half alone in the jump yard behind the clay park, with judges. In the air the trigger turns the car right over (throttle backwards, brake forwards) and letting go brings the wheels down. Two turns need full speed on nitro, a trick seen before pays less, a row of landings more, a crash nothing. Five club members to beat, in three classes that follow the player's best run. The camera and the map used to swing round when a car was upside down: they follow its flight now. 21 tests drive all six cars on both powers through the yard.
173. The judges have a voice: race control reads out every trick with its points, says when it was not landed, calls the clock and the score at the end. Three club badges for freestyle: both flips in one run, a double, and an evening won against the regulars; on the records page they lead to the yard. A full run driven with the keyboard: 2545 points, both ways up, 190 credits.
174. Judges sit at a table past each landing in the jump yard and hold up score cards from 0 to 10, and the crowd there is larger; the trick call moved up under the clock so that it no longer hides them (on small phones it still does). Playing it showed that a jump that came down beside the track got no answer at all: it is now called wide, pays nothing and ends the row. Race control says 'No points' for both kinds of miss.
175. Health. The soak now drives a freestyle run in the yard as well: twenty races, nothing leaks. No unused exports, no known holes in the packages, and the yard costs less per frame than a race track (17.5 against 20 ms here). Pictures at five sizes showed that the trick call from 174 lay over the calls for a marshal, and that the score covered the clock on upright phones: the call now stands beside the clock, the score ends where the clock begins, and a crash says in a few words what was lost.

## Milestones
- Iteration 5: BASELINE COMPLETE. 6 cars in nitro and electric, 5 tracks, 4 modes, 434+ tests, 3 end-to-end tests,
  60 fps at 1080p with 6 cars in Chrome on an M5 Pro. The loop continues.
