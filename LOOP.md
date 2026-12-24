# LOOP.md - loop memory between sessions

Iteration: 68 · Status: baseline playable, independent review approved · Last push: iteration 68

## Backlog (in priority order)
(empty: play critically and add what is weak)

## Blocked
- Firefox: Playwright's Firefox 162 stops with "Could not find profile folder" on this macOS, with and without Playwright and
  with home, temp and profile folders inside the repo. Needs an installed Firefox.

## Key decisions
- Custom vehicle physics instead of Rapier (reasons in AGENTS.md).
- True model scale in metres; 240 Hz fixed step.
- Started with /implement-parallel-native: core built first, then slices built in parallel by
  delegated workers and integrated, then an independent review.
- User request: make racing real. Researched ROAR and EFRA rules into docs/RC-RACING.md; race rules, tracks,
  AI and UI follow it, deviations are listed there as house rules.
- Balance (iteration 4): electric has 10% less kV and current and 20% less capacity, nitro 20% more torque, less lag,
  a 15% stronger brake and burns 22% less. Nitro is quicker on Foxhole and Lanternfield and over long distances,
  electric in the garden and on the salt pan; the hall is even. All gaps stay under 7%.
- Balance (iteration 19, tuning of all six cars): nitro has 5% more torque, 0.052 s lag, a lighter crank and an 8% lighter unit.
  Two-minute races hang on the launch and the first lap; amps, kV, clutch and gearing hardly move them. Nitro against
  electric over a lap / short / long race: Foxhole -0.4/-0.3/-3.6%, hall -0.6/+0.5/-0.1%, garden +3.6/+3.9/+4.7%,
  salt pan +0.4/+0.8/+0.3%, Lanternfield -0.8/0.0/-4.3% (minus: nitro quicker). Sprints on Foxhole remain close.
- Fuel (iteration 27): `burn` 0.0076 gives nitro 8 min on hard clay, 9 to 10 on medium. From 0.0078 on it starts to lose its
  long-race edge on Foxhole (3.5% there), because it has to stop as well.
- Tyres (iteration 32, tuning): slick 1.10 on asphalt (was 1.04) and 0.88 on clay (was 0.82), pin 0.84 on asphalt (was 0.86). Pins
  are quickest on clay and carpet, blocks in the loose, slicks on Lanternfield; the wrong set costs 1 to 8%, slicks in the
  loose far more. `bestTire(track)` reads it from the surfaces of the track.
- Setup (iteration 33): springs and ride height have an ideal per surface, by its bumps (`setupGrip`); the kit setup is neutral,
  so handling ranges and balance stay as they are. Rivals always run the kit setup.
- Classes (iteration 34): `ruggedness`, the garage's rough ground score, decides the grip left in ruts (`ruggedGrip`, 0.22 per
  point); up to clay all are equal. The Thunderbox costs 2800 instead of 4200, as it is slow on smooth tracks.
- Easy fields are a ladder (iteration 41): `spread` 0.34 takes up to a third of the speed off by standing on the day.
- So is medium (iteration 59): `spread` 0.22, hard has none. The last of each field laps about like the first of the one below; its best
  driver is as quick as before.
- Default assists stop wheelspin properly (a full-throttle Skitter used to spin by itself). Off is still the raw car.
- The 80 kB per frame left in physics and AI (iteration 45) are numbers boxed by the engine, not objects of ours. Longest frame 16.8 ms:
  not worth rewriting the physics for.
- A timed race closes 40 s after the winner for everybody, as in the EFRA rules. Lap races wait for the player.

## Last 10 iterations
59. Measured the lap times of all fields on all tracks. The slowest medium driver was 13% quicker than the winner of the easy field, and all five
    lapped within 4%: who won the club cup came last in the season after it, with nobody to race. Medium is a ladder now. A season
    driven through by the AI in the player's car had 4 winners or pole sitters in five rounds and paid for the next car.
60. Health: 60 fps, longest frame 16.8 ms, heap 27 to 35 MB over many sessions, no dead code, a line about the fields added to the rules document.
    Played Lantern Endurance: the hard field is fair (within 5%; only the wrong tyres on the salt pan put the player out of it), but "long mains
    into the night" had a sun nailed to the sky. The evening falls with the race clock now: long shadows, first stars after 9 minutes.
61. A fuel stop always filled the tank to the brim, also with two laps to go. A fresh pull on the throttle ends it early now, the HUD tells how
    many laps the fuel is good for, and the AI drivers take what they need plus a margin. In nine-minute hard races nitro and electric
    finished 1 to 5 s apart on three tracks: a late 2 s splash against a 6.4 s pack swap. The balance over a lap and a race is unchanged.
62. In a long race the running order hid who was in the pits and who had yet to stop. It says "Pit" instead of the gap and counts the stops, so a
    lead can be read for what it is worth. The setup screen tells that the light goes in a race at dusk.
63. In a class race a rival could be painted exactly like the player, and nobody could be told apart. Each of the five regulars has colours of
    their own on every car now, shown on the running order and on the map as well.
64. Measured how rivals treat a driver who slows for no reason: a hard hit from behind at most once in two minutes, so nothing to fix. What was
    missing is a home for slicks and the touring car: Cordage Quay, a flat 159 m asphalt circuit in a container yard with a ship, cranes and a
    quay shed, and the Tarmac Trophy, a medium series on smooth ground. Nitro is 2.6% quicker there over a lap, 3.8% over a long race.
65. Health: 60 fps on the new track too, longest frame 16.8 ms, heap 28 to 38 MB over sessions, no errors in the soak, 10 of 300 replay moments
    blocked, no dead code. AGENTS.md got a recipe for venues and the pitfall that cost time on the quay.
66. The lap boards pay a player to come back, but showed one track and one power at a time, and the cups sat between the series. A Records page on
    the front page has all twelve boards with the marks beaten and the next one to go for, and a shelf of cups. A lap leads to its time trial.
    Checked the replay cameras on Cordage Quay as well: 3% of the moments blocked, as elsewhere.
67. Drove all six tracks again: nothing broken, so on to the replays. From the drivers' stand a car filled a tenth of half the picture, a speck on
    dark ground. That camera opens wide to show where on the track it is and closes in to twice the size, like a camera operator would.
68. Drove from the drivers' stand, the real view of the sport, and lost the car in every pack: six small cars that look alike, now and
    then behind a marshal. An arrow marks it there, through whatever stands in front, and far corners are zoomed in as closely as near ones.

## Milestones
- Iteration 5: BASELINE COMPLETE. 6 cars in nitro and electric, 5 tracks, 4 modes, 434+ tests, 3 end-to-end tests,
  60 fps at 1080p with 6 cars in Chrome on an M5 Pro. The loop continues.
