# LOOP.md - loop memory between sessions

Iteration: 98 · Status: baseline playable, independent review approved · Last push: iteration 96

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
89. The clumsy keyboard driver only ever drove the Skitter. In the other five cars the garden cost 2 to 5 marshal calls a race, the salt pan 1.5 to 5:
    ramps stood right behind a bend, so cars took off sideways. They stand further down a straighter run now and are lower in the garden: 1.9
    and 0.5 calls (garden laps are 2 s quicker). Every car is tested on every track, with the ramp of the real keys. A limit on lock at speed was tried and brought nothing. `scripts/drive.mjs` is new.
90. Health. **The tests of iterations 85 to 89 partly ran on old code**: since the bundling of 84 Vitest kept each bundle in a cache that only looked at
    the test file itself. The cache is off and everything ran afresh. All that had slipped through came from 89: the lap boards of the garden and salt pan, the
    garden's battery forecast, and newcomers on their roofs at Lanternfield, now that they steer with the real keys. Its rollers and jumps are lower (1.6 to
    0.6 calls), boards and forecast are measured again, balance stays within 5.3%. No leak over 12 races, no dead code but one type.
91. New: races and practice "after rain" on the five outdoor tracks. `Weather` sits in the surfaces slice as a second grip table: slicks float, clay wants
    blocks, asphalt wants pins, wet sand is quicker than dry. Laps are 4 to 12% longer, nitro and electric within 1%. The ground darkens and shines, puddles
    stand off the line, tyres throw water and hiss, the sky is pale. Rivals change tyres and the setup screen names the set. Trials stay dry.
92. The nitro Needle spun in the same hairpin every lap at Lanternfield (15% behind its electric twin) and skipped over the washboard in the hall.
    Tuning: 30 mm of travel instead of 24, springs 340 instead of 420, more damping. It is quicker with both motors, no longer falls, and nitro is
    within 2.5% on every track. `every-car.test.ts` holds all six cars to 5%. Tried and dropped: roller speeds by travel, learning from flights in the AI (all slower).
93. Rain was only in quick races, where nobody has to plan for it. The finale of the Five Grounds Season (Lanternfield at night) and the clay round of the
    Lantern Endurance are run after rain now, printed on the calendar with the tyres for it. One press fits the quickest set from the setup screen
    or the next round, or buys and fits it (`menu/ui/tyres.ts`); it took a trip to the garage and back before.
94. New: two drivers at one machine. "Second driver" on the setup screen splits the window, side by side or one above the other in a tall one, with a board, camera,
    racing line, sound side and gamepad rumble for each. Player 1 has W A S D, player 2 the arrows and right Shift, or a gamepad; two pads are one each. The
    friend drives the same car in other colours with the right tyres, against 0 to 4 club members. `EntryConfig.driver` knows 'guest', `Stage` has a second
    `View`; half the pixels each, so two pictures cost only a tenth of the frame rate. Quick races only: championship and trials stay the player's own.
95. Health. Processor time is 17% of a frame in a six car race, with two pictures as well (190 and 391 draw calls); no leak over 12 mixed races and nothing dead.
    `scripts/soak.mjs` keeps that check in the repo. Fixed on the way: with one gamepad and two drivers, the first was still told to press Y.
96. Rivals braked at the lip of every double and then floored it: the crest rule for rollers also held them back at jumps, below the speed the gap needs. In easy
    nitro fields that cost 7 to 9% on Foxhole, now 2 to 4%. Who lost the car on the brakes learns to brake earlier now instead of harder, the plan no longer
    speeds up in mid-air, and running wide at the mouth of the pit lane is no reason to drive through it. Lap boards measured again. Lifting as soon
    as the wheel is at its stop was tried: up to 0.9% slower, not kept. Next: the electric Skitter in hard fields is slower than in medium ones in the hall.
97. Off the track cars drove through the garden fence and the hall's walls, and the chase camera looked at planks from behind: the physics had its own rectangle, 6 m
    out. The track owns one now (`Track.venue`, `venue.ts`), drawn and driven against alike, and `camera/walls.ts` keeps the lens on the car's side, higher
    and looking down the closer it stands. Before that, three attempts at the drivers' learning (a limit for S-bends, caution that wears off, smaller or
    bigger steps; 13 variants over all cars and tracks) came out within 0.2% on average: reverted, they are on a plateau.
98. The hedges were a dark box with a few tufts on it. `Canopy.clipped` covers them in leaves, front and top, and in the garden a car stops at the hedge now, in the hall
    at the seats, instead of at the wall behind them (`farEnd` in `venue.ts`). Next: tyre stacks, bales and crates beside the track are air to a car.

## Milestones
- Iteration 5: BASELINE COMPLETE. 6 cars in nitro and electric, 5 tracks, 4 modes, 434+ tests, 3 end-to-end tests,
  60 fps at 1080p with 6 cars in Chrome on an M5 Pro. The loop continues.
