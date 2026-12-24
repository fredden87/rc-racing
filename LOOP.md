# LOOP.md - loop memory between sessions

Iteration: 28 · Status: baseline playable, independent review approved · Last push: iteration 26

## Backlog (in priority order)
1. Critical play as an experienced player: the garage, a new car, hard opponents
2. The lesson, the cup and the setup screen on a phone, held upright and on its side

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
- Default assists stop wheelspin properly (a full-throttle Skitter used to spin by itself). Off is still the raw car.
- A timed race closes 40 s after the winner for everybody, as in the EFRA rules. Lap races wait for the player.

## Last 10 iterations
19. Played as a beginner on keys, with a bot in `championship/beginner.test.ts` (ten 150 s runs) and real key events in the
    browser. Holding the throttle over a jump looped the car: about 120 s on the roof in ten 90 s runs, now under 1 s. A marshal could
    set a car down exactly on the gate it missed, which then never counted, for ever: it now gets a 0.8 m run-up.
    The bot shuffled along the pipe for 40 s because it never reversed; the bot was fixed, not the limits.
20. Health: unused exports, styles, slice boundaries and docs checked. Two audio helpers only tests used moved into the test, two
    unused names left the tracks API. 60 fps at 1080p with six cars on clay and at night, main thread about 12% busy. The last
    shader that compiles at the start of a race costs no frame (17 ms), so it is off the backlog.
21. New players start against the easy field (it laps 15 to 25% slower than medium). The setup screen says who the fields are, and the
    result sheet offers another one after a win or when the player is over 10% off the middle of the field.
22. The driving lesson played with real keys, about a minute from start to end. Its panel covered the player's car, and on phones
    the Marshal button it asks for: now a low strip under the car, on phones at the top. It ends on the way to a race.
23. The first cup played from the menu to the final standings. Keyboard drivers of five skills showed the easy field is in reach
    (the better ones lap in 22 to 30 s, the field in 18 to 28 s) but a jump over the pipe cost about 9 s of pushing against it
    from outside. Marshals now fetch such a car unasked, and driving along outside the edging no longer counts as on the track.
24. A car on its roof is turned over by a marshal without a call, as at a real race. Traced why
    beginners roll: five times in 100 minutes, the traced ones on Foxhole's rollers taken flat out. That is fair.
25. Marshals close up: they kneel beside the car instead of in it, reach down to it, run with their feet on the ground and wear
    shoes instead of boxes. Health: 60 fps at 1080p with six cars as before, main thread 12% busy, all checks pass in Safari's engine.
26. The timing board showed cars closer than the one ahead of them (gaps from different gates). Gaps now run on between gates and
    always follow the order. All 14 jumps land a car on the track at 6 to 12 m/s when it leaves the lip straight, so cars that
    fly off were crooked: fair, and now a test for every new track.
27. Nitro never pitted: a tank lasted 10 to 13 minutes instead of the documented 8, while the setup screen promised two stops.
    Nitro burns 15% more (0.0076, tuning) and the forecast is fitted to measured consumption per track, power and pace. In
    ten-minute races of six nearly every car now stops once, a few gamble on none, nobody runs dry and both powers win.
    Lantern Endurance mains last 9 to 10 minutes, so that the stop its text speaks of is real.
28. The mechanic of a box gets up when its car stops and leans over the wall with a fuel gun or a fresh pack, also in the replay,
    and pulls back when the service is done. No marshal takes a car away from the crew any more.

## Milestones
- Iteration 5: BASELINE COMPLETE. 6 cars in nitro and electric, 5 tracks, 4 modes, 434+ tests, 3 end-to-end tests,
  60 fps at 1080p with 6 cars in Chrome on an M5 Pro. The loop continues.
