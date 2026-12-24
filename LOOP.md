# LOOP.md - loop memory between sessions

Iteration: 41 · Status: baseline playable, independent review approved · Last push: iteration 41

## Backlog (in priority order)
1. Critical play on a gamepad and on touch: does the newcomer get as far there as with keys? Boxwood and the salt pan are the hardest for one.
2. Physics and AI allocate about 80 kB per frame in boxed numbers (`screenshots/alloc.mjs`); no hitches seen so far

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
- Easy fields are a ladder (iteration 41): `spread` 0.34 takes up to a third of the speed off by standing on the day. Medium and hard have none.
- Default assists stop wheelspin properly (a full-throttle Skitter used to spin by itself). Off is still the raw car.
- A timed race closes 40 s after the winner for everybody, as in the EFRA rules. Lap races wait for the player.

## Last 10 iterations
32. Measured every tyre and setup slider on every track. The slick set was the best nowhere, and rivals ran it where pins were
    up to 6% quicker. Each set now has its track, and the setup screen and the cup's round list name the quickest one.
    Hard rivals drifted off on rollers where the line bends, as a skimming car cannot steer: they slow down for those now.
    Marshal calls in 50 hard races of six went from 22 to 8, laps are up to 1% slower.
33. Springs and ride height had no trade-off: low was always a little better and stiffness did nothing. Carpet now wants stiff and
    low, loose ground soft and high, clay about the kit. In laps driven to the limit the right chassis brings 1.5 to 2.7% in the
    hall and on the salt pan, the wrong one costs 3 to 5%. The garage shows the grip per ground, the setup screen what suits.
34. Raced the whole fleet on every track. The touring car was the quickest on gravel and the dearest car slow everywhere. Now
    the truggy leads on the salt pan and the short course truck in the garden, the Needle only where it is smooth.
35. Health: 60 fps at 1080p with six cars as before, no unused code. The beginner test hung on a hair, and sixteen drives a side showed why:
    Foxhole, the first track, needed a marshal four times in 150 s. Lower rollers (0.10 m, were 0.13) and a wider lane round
    the tabletop's landing (3.9 m) bring that to 1.5. The test now takes four drives and limits their mean too.
36. Lanternfield bent under the cars while they flew over its tabletop, so everybody left on the same side. Straight there now, 4 m
    wide where jumps land, with a softer ramp: a beginner's marshal calls go from 2.7 to 1.7 in 150 s (64 drives).
37. A better driver starting last stayed third or worse behind slower cars. Drivers now push for the seconds a pass takes (`push`
    per difficulty), never into jumps or rollers, and line up for every jump over a straight, not only doubles. Mean place in
    medium fields 2.1 instead of 3.6; marshal calls in 50 hard races 7. Lining up over a jump in a bend is a disaster: tried, 122 calls.
38. Dusk laid an orange filter over everything. Only the sun is warm now, haze and shade take the blue of the evening sky, so grass,
    clay and edging keep their own colours on all tracks.
39. Played the medium season, the endurance series and the Triple A from start to finish. A jump start paid off: three seconds' lead
    could win a whole lap, for 10 s nobody ranks by, and set a fastest lap no car can drive. The 10 s now also come off the time
    left, and a jumped lap is never a fastest lap. Result sheets give lapped cars their time and gaps instead of "+1 lap" for all.
40. Health: 60 fps, no dead code. Shaders were worked out again several times in every frame, because plain and instanced meshes shared
    materials and three's depth material. Each kind has its own now: garbage per frame on Lanternfield down from about 250 to 209 kB,
    shadows as before. Times of day are listed in the order of the day.
41. Raced the easy field with the clumsy keyboard driver of the beginner test: last in 40 of 40 races, mostly 25 to 60% behind, as all five
    newcomers lapped within 4% of each other. Now they are spread out: the best as quick as before, the weakest a third slower round
    a lap. The clumsy driver is still last (it never learns), but near the next car on clay and asphalt; whoever improves gains places. Form still decides who is who, so a club cup is no procession either.

## Milestones
- Iteration 5: BASELINE COMPLETE. 6 cars in nitro and electric, 5 tracks, 4 modes, 434+ tests, 3 end-to-end tests,
  60 fps at 1080p with 6 cars in Chrome on an M5 Pro. The loop continues.
