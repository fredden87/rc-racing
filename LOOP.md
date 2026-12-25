# LOOP.md - loop memory between sessions

Iteration: 118 · Status: baseline playable, independent review approved · Last push: iteration 117

## Backlog (in priority order)
1. Track builder: [done, 117] designs, checker, generator; [done, 118] the drawing board, slice `track-builder`; [119] own tracks in quick race, practice and
   time trial (without club marks; laps on a changed layout must not count, `menu/ui/plan.ts` keeps plans by id), send and open as a file. Then: let the player
   drag the start line to another straight (`TrackDesign.start`), as now it jumps when two straights are about as long.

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
109. Tuning decision: heat matters now. Motors never came near their limits, so the temperature on the HUD meant nothing. Heat builds three times slower and higher: the kit stays under the warning in any race, a greedy tune passes it after some four minutes. With it two new sliders, free: motor timing (electric) and main needle (nitro, rich ones smoke more). The setup screen says what suits the race length; `championship/tune.test.ts` keeps the bet honest (0.05 s a lap won early, 0.04 to 0.2 s lost after eight minutes). 820 tests, Chrome 9/9.
110. Health. The soak test failed on a growing heap: every session kept the numbers its scenery was put together from, and the crowd of iteration 108 made that worse. Builders now let go of them: 10 to 50% less memory, flat over 12 races. No unused exports. Touchline Park draws as fast as Foxhole (1.7M triangles, 155 calls). 820 tests, Chrome 9/9.
111. Challenge a friend: your best trial lap leaves the game as a small file and a friend's file becomes the ghost, a line on the lap board and a word when you beat
    it (`time-trial/challenge.ts`). A file that is no lap, damaged, from a newer version or from a track laid out since says so in plain words.
    The voice of race control is first looked up when a race loads: Firefox on a Linux without speech put a bar over the menu, and clicks missed.
112. A series ends with a ceremony of its own: when the player is among the first three overall, those stand on the podium (`PodiumService.celebrate`), the winner
    with the big cup, paper cannons go off three times (`podium/view/confetti.ts`, one mesh moved in the shader) and race control names the champion. At night
    and in the hall a lamp is turned on the podium, which stood in the dark there. 823 tests, Chrome 9/9.
113. People instead of dummies, now that the podium shows them from close by: bodies, legs and arms are smooth skins over rings (`Builder.loft`) that bend at the
    joints, heads have the proportions of a head, hands have thumbs, and by their look people differ in build, shorts, sleeves and hair (`tracks/view/people.ts`).
    Same frame time and loading time. 823 tests, Chrome 9/9.
114. Free practice with a friend: the second driver joins there as in a quick race, on half the screen in a car of their own. The board of a practice goes by best
    laps instead of places on the road, without calls for places. The lap board of the time trial stays for one. 825 tests, all three browsers 9/9.
115. Health. The HUD board had grown past 520 lines: order, gauge and text helpers have files of their own now. The soak test covers the ceremony of a series and
    measures memory in the garage: it cried wolf over the race behind the menu, which takes 25 MB more when it happens to be at Touchline Park. Nothing grows
    over 26 races. No unused locals or code. 825 tests, Chrome 9/9.
116. Club ranking: every main moves points between the player and the five regulars, more for beating a stronger driver or a harder field, and the regulars drift
    back to what they are worth (`progression/ranking.ts`). The result sheet says whom you pass or how far the next one is, Records shows the table with how
    often you beat each, the menu your place. A newcomer starts last and needs a dozen medium wins to lead. 830 tests, Chrome 9/9, text audit clean.
117. Track builder, step 1, without a screen yet: `tracks/design.ts` turns a drawing (points, obstacles, whose ground) into a complete track. Start, pits, stand,
    banks and lap counts are worked out, always clockwise and turned like the club's grounds. `survey` says in plain words what is wrong and where, `drawLayout`
    draws random layouts without faults in under 100 ms. A field of five races them on all seven grounds (`own-layouts.test.ts`). The centre line moved to
    `tracks/line.ts`. 849 tests, all three browsers 9/9.
118. The drawing board, a slice of its own (`track-builder`), on the main menu: drag points, pull the track to bend it, seven grounds, four obstacles, undo, and
    everything that keeps a layout from being raced marked on the drawing in plain words. Sliders do the same for keys and gamepad. Up to twelve layouts,
    kept as they are changed. Test drive, and back to the board from the pause menu. 856 tests, Chrome 10/10, text audit clean with the new screen.

## Milestones
- Iteration 5: BASELINE COMPLETE. 6 cars in nitro and electric, 5 tracks, 4 modes, 434+ tests, 3 end-to-end tests,
  60 fps at 1080p with 6 cars in Chrome on an M5 Pro. The loop continues.
