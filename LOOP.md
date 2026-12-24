# LOOP.md - loop memory between sessions

Iteration: 60 · Status: baseline playable, independent review approved · Last push: iteration 59

## Backlog (in priority order)
1. Lantern Endurance: ten minutes with one stop. Does the pit stop hold a decision (when, how much), and does the race have a story after half way?
2. The setup screen could say that the evening falls in a race at dusk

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
51. Watched 60 moments of a replay on every track. The marshal post camera could stare at a trouser leg or a number board for seconds: it looks
    past either side of the marshal now, and films from trackside when no post sees the car. Something is still in the way in 3% of the
    moments, briefly. A ray through the whole scene would find the rest but takes 8 ms, too much for a slower laptop.
52. Played a first race from the menu to the result sheet as a clumsy newcomer. After two honest laps it said "You did not finish", with no
    warning that the race would close. The clock now counts down to the close once the winner is home, the sheet says "You finished 6th",
    and a classified place is paid (33 credits instead of 12 here); bonuses still need the flag. The ranking itself was right.
53. A newcomer had no way to know where to drive or when to lift. New slice `racing-line`: dashes on the ground along the line the AI
    drives, orange where the car is too fast for its own grip and brakes. In easy races and free practice by default, never in replays,
    in the pits or in the lesson. One mesh, coloured by the graphics card, so it costs nothing per frame.
54. Measured the racing line with the clumsy driver, 6 runs per track and power. One who misjudges bends (7 for 5 in the speed guess, short
    sight) calls a marshal 0.7 times in two minutes instead of 1.8 when it lifts on orange, and gets 7% less far: the line keeps people
    on the track, it does not make them quick. One who judges bends well gains nothing. A tamer line or slower pace did no better.
    Whoever is outpaced in the easy field now gets a tip on the result sheet, with buttons to practise there alone and to the lesson.
55. In tight bends the chase cameras looked at the edging while the track turned out of the picture. The eyes turn into the bend now, up to
    24 degrees, with a slider (Look into bends, 70%). The track a second ahead is out of the picture 2% of the time instead of 15 on
    Foxhole and 22 instead of 42 in the hairpins of the hall. Health: dead code, speed and heap checked, nothing to fix.
56. A phone held upright showed the track a second ahead only half the time. Narrow pictures get a taller lens (up to 80 degrees) and a camera
    further back and higher: out of the picture 37% of the time on Foxhole, not 52. The hairpins of the hall stay hard there (71%); held
    sideways nothing changes.
57. Played the club cup from start to end. It is winnable and pays a good driver about 1600 credits against 2200 for the next car, but nothing
    said what the money is for. The result sheet names the car to save for, with what is missing and a bar.
58. The end of a series was a table with a line above it, and nothing remained of a win. It ends with a cup for the first three, the prize
    and the next series to try, and the list of series shows the best place in each. Older saves load and start without honours.
59. Measured the lap times of all fields on all tracks. The slowest medium driver was 13% quicker than the winner of the easy field, and all five
    lapped within 4%: who won the club cup came last in the season after it, with nobody to race. Medium is a ladder now. A season
    driven through by the AI in the player's car had 4 winners or pole sitters in five rounds and paid for the next car.
60. Health: 60 fps, longest frame 16.8 ms, heap 27 to 35 MB over many sessions, no dead code, a line about the fields added to the rules document.
    Played Lantern Endurance: the hard field is fair (within 5%; only the wrong tyres on the salt pan put the player out of it), but "long mains
    into the night" had a sun nailed to the sky. The evening falls with the race clock now: long shadows, first stars after 9 minutes.

## Milestones
- Iteration 5: BASELINE COMPLETE. 6 cars in nitro and electric, 5 tracks, 4 modes, 434+ tests, 3 end-to-end tests,
  60 fps at 1080p with 6 cars in Chrome on an M5 Pro. The loop continues.
