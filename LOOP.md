# LOOP.md - loop memory between sessions

Iteration: 49 · Status: baseline playable, independent review approved · Last push: iteration 47

## Backlog (in priority order)
1. Health iteration (50): perf, soak, dead code, documentation
2. Watch full replays with the new camera placement on every track; poles and spectators can still stand in the way
3. Play whole races as a newcomer, not only pictures: what confuses or bores between start and result sheet?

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
- The 80 kB per frame left in physics and AI (iteration 45) are numbers boxed by the engine, not objects of ours. Longest frame 16.8 ms:
  not worth rewriting the physics for.
- A timed race closes 40 s after the winner for everybody, as in the EFRA rules. Lap races wait for the player.

## Last 10 iterations
40. Health: 60 fps, no dead code. Shaders were worked out again several times in every frame, because plain and instanced meshes shared
    materials and three's depth material. Each kind has its own now: garbage per frame on Lanternfield down from about 250 to 209 kB,
    shadows as before. Times of day are listed in the order of the day.
41. Raced the easy field with the clumsy keyboard driver of the beginner test: last in 40 of 40 races, mostly 25 to 60% behind, as all five
    newcomers lapped within 4% of each other. Now they are spread out: the best as quick as before, the weakest a third slower round
    a lap. The clumsy driver is still last (it never learns), but near the next car on clay and asphalt; whoever improves gains places. Form still decides who is who, so a club cup is no procession either.
42. Let the clumsy driver loose with every device. The stick is best everywhere; a thumb on glass called the marshal 0.9 times in 100 s, with
    the stick's response curve and ramped pedals 0.1, and it gets 12% further. D-pad and pad buttons ramp like keys now, an idle or
    phantom gamepad no longer changes how keys feel, and lesson and HUD name the buttons of the device used last.
43. Gamepad rumble: landings and knocks on the heavy motor, rough ground and sliding tyres faintly on the light one, only while the pad is
    in use, with a slider under Controls. Tested with a stand-in pad; nobody has felt it on a real one yet.
44. A time trial had nothing to chase after the first good lap. Every track now has a lap board per power: newcomers, club regulars and
    the local's track record, each paying once (100, 250, 600). The kit car cannot beat the record in AI hands, a better one can.
    A test laps every board with the AI, so tuning cannot make the times a lie.
45. Health: 60 fps, longest frame 16.8 ms, 12% busy, no memory growth, no errors in a soak of all tracks and a cup. The slowest test file
    is split and shares `race.testkit.ts`: the suite takes 27 s instead of 50, with the same 540 tests.
46. The ghost in a time trial is now the next mark on the lap board (or your best, or none). The AI drives that lap while the track loads,
    out of sight and in about 0.1 s, so nothing is stored; it is stretched by up to 3% to take exactly the time on the board.
47. The race behind the menu was specks from one fixed spot. It is shown like a broadcast now, with the cameras of the replay: a car on the
    grid, then jumps and the closest fight, clear of the menu panel. With reduced motion it stays one calm view from the stand. Cameras, in
    replays too, now look for a spot that sees the car past hills, edging and marshals, and cut when it is hidden (0 to 6% of the time).
48. Beating a mark in a time trial dropped a frame or two while the next ghost's car was built. All ghost cars a session can need are built
    while it loads now and get a new lap to drive instead: every frame around the line is 17 ms.
49. Looked at races on all five tracks. The gravel of the Saltpan Pit was paved with polygons as wide as a tyre; it is sandy fines with rounded
    grit and a few stones now, and the tyre marks show on it. Looks only, grip and bumps are untouched.

## Milestones
- Iteration 5: BASELINE COMPLETE. 6 cars in nitro and electric, 5 tracks, 4 modes, 434+ tests, 3 end-to-end tests,
  60 fps at 1080p with 6 cars in Chrome on an M5 Pro. The loop continues.
