# LOOP.md - loop memory between sessions

Iteration: 82 · Status: baseline playable, independent review approved · Last push: iteration 80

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
  so handling ranges and balance stay as they are. Rivals always run the kit setup.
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
73. Bug: the garage and the lessons did not know the gamepad, so a player without a keyboard at hand could enter the garage and never leave.
    The menus' key and pad navigation lives in the input slice now and every screen uses it; an end-to-end test plays with a pad alone.
74. Measured three-minute races on all tracks: easy and medium fields strung out, the lead hardly ever changed and no rival ever needed a
    marshal. Drivers in a field have lapses now (`lapse` in the tuning): straight on at a turn-in for up to a second, some tenths to 5 s lost, up to
    four marshal calls a race. Pace over a race moves by under 2%; balance and lap boards are as they were, as a driver alone takes care.
75. Health: 60 fps on three tracks, longest frame 16.8 ms, no leak, no errors in the soak, no dead code. Saving a replay picture works in Safari's
    engine and two fingers zoom. The near leg of the timing gantry stood right before the drivers' stand: it hangs from one mast across the track.
76. Rivals crash since iteration 74, and nobody told the player. Race control names the car and the marshal who is on the way, the running
    order says "Off", and a car standing still round the next corner is called out about two seconds before it is reached.
77. User request: some love for the minimap. It is larger and drawn like a plan, at true width with edging and jumps. Rivals carry their place, the
    player is an arrow that points where the car points, the lap done so far is drawn in, a car waiting for a marshal blinks, and the
    pit lane lights up when it is time to stop. The menu's plan shows the jumps too.
    Unexplained: test races now and then got a jump start with nobody driving. The car does not roll on any track; two browsers had it at the
    same moment, so probably a real gamepad on this computer.
78. The new minimap showed that four of six tracks are the same snake. Cordage Quay is laid out anew: a sweeper flat out, a chicane, two hairpins back
    to back and a loop. Nitro won long races there by 7.6% at first; the chicane and 20 laps instead of 21 bring that to 5.3%. New lap board times;
    saved laps of the old layout are dropped. Tents and spectators no longer stand in any infield.
79. Lanternfield is laid out anew as well: two long clay runs slanting across the field, the tabletop on one, the double on the other. Newcomers
    first flew off five times a race: a lapse in a hairpin went up the high banking and over the low curb. With 0.2 m of banking it is one at most.
    Nitro and electric are within 2% there (4.4% before). The clubhouse stands outside the track, no longer in the view from the stand.
80. Health, and the last of the three look-alikes: the garden goes once round the lawn over two ramps and home on the paved path between the
    beds. Its lead for electric went from 4.4% to nothing. 60 fps on the new layouts too, longest frame 16.8 ms; no errors in the soak (races, a whole championship), no leak, no dead code.
81. The championship page was the plainest in the game: text on the left, nothing on the right. Every round shows the plan of its track now, before
    and during a series, with the next one marked. The page opens at once and the plans follow one by one (`planSoon`), instead of 0.46 s later.
82. Quick races led nowhere but to credits. The club hands out twelve badges now, once each, for how a race was driven: from the back of the grid, by
    less than half a second, with a stop, six even laps, untouched for five minutes and so on (`progression/badges.ts`). 2450 credits in all,
    about a car. They stand on the Records page and lead to a race. Stand view on the new layouts checked: 2 of 72 moments blocked.

## Milestones
- Iteration 5: BASELINE COMPLETE. 6 cars in nitro and electric, 5 tracks, 4 modes, 434+ tests, 3 end-to-end tests,
  60 fps at 1080p with 6 cars in Chrome on an M5 Pro. The loop continues.
