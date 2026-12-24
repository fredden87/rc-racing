# LOOP.md - loop memory between sessions

Iteration: 35 · Status: baseline playable, independent review approved · Last push: iteration 35

## Backlog (in priority order)
1. Critical play as an experienced player: hard opponents in a class race, a whole championship
2. Lanternfield asks a beginner for 2 to 3 marshal calls in 150 s, the most of all tracks: find where and why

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
- Default assists stop wheelspin properly (a full-throttle Skitter used to spin by itself). Off is still the raw car.
- A timed race closes 40 s after the winner for everybody, as in the EFRA rules. Lap races wait for the player.

## Last 10 iterations
26. The timing board showed cars closer than the one ahead of them (gaps from different gates). Gaps now run on between gates and
    always follow the order. All 14 jumps land a car on the track at 6 to 12 m/s when it leaves the lip straight, so cars that
    fly off were crooked: fair, and now a test for every new track.
27. Nitro never pitted: a tank lasted 10 to 13 minutes instead of the documented 8, while the setup screen promised two stops.
    Nitro burns 15% more (0.0076, tuning) and the forecast is fitted to measured consumption per track, power and pace. In
    ten-minute races of six nearly every car now stops once, a few gamble on none, nobody runs dry and both powers win.
    Lantern Endurance mains last 9 to 10 minutes, so that the stop its text speaks of is real.
28. The mechanic of a box gets up when its car stops and leans over the wall with a fuel gun or a fresh pack, also in the replay,
    and pulls back when the service is done. No marshal takes a car away from the crew any more.
29. All menus on a phone, upright and on its side (390x844, 844x390, 667x375). On its side the main menu hid Settings and a running
    series hid its start button: the menu now runs two abreast and the series has a fixed bar like the setup screen. Giving up a
    series asks in that bar. Upright the map no longer touches the clock. A browser test guards the small screen.
30. Health: 14 exports nobody imported are private and an event nobody heard is gone; no unused styles. 60 fps at 1080p with six cars,
    main thread 12% busy, no memory growth over full races on all tracks and a whole cup, all checks pass in Safari's engine.
31. Juno Park and Teo Marsh won 56 of 60 races and Priya Dass none: fixed skills, and always the same grid. Every regular now has a
    home track (shown on the setup screen) and a form of the day, and without a heat lots decide who comes and who stands where.
    All five win; all five won at least one of ten club cups. The average strength of the field is as before.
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

## Milestones
- Iteration 5: BASELINE COMPLETE. 6 cars in nitro and electric, 5 tracks, 4 modes, 434+ tests, 3 end-to-end tests,
  60 fps at 1080p with 6 cars in Chrome on an M5 Pro. The loop continues.
