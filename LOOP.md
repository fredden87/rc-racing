# LOOP.md - loop memory between sessions

Iteration: 112 · Status: baseline playable, independent review approved · Last push: iteration 111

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
103. A race ended flat: 2.5 s of waiting, then a table. Every track has a podium now (`furniture.ts`, the free spot nearest the finish), and when a driver at the
    controls has earned a place on it the first three stand there with their cars, the winner lifting the cup, for 8 s or until a key. New slice `podium`
    with its own screen between race and result sheet. `camera/walls.ts` takes tall barriers for endless lines, so nothing but the fence may be taller than 1 m.
104. Race control has a voice: laps with place and time, best and fastest laps, a minute, thirty and ten seconds to go, last lap, marshals, jump starts, the winner
    and the podium. `audio/caller.ts` decides the words (one sentence per frame, the last lap cuts in), `view/voice.ts` speaks them with an English voice
    installed on the computer, never one from the network; without any it stays silent. A slider under Audio. This laptop has no voices, so it was
    checked with a stand-in that logs what is said: how it sounds next to the engines still has to be heard on the MacBook.
105. Health. 12 races in a row leak nothing, now with a win and the podium in every other one (`scripts/soak.mjs`), alone and with a second driver. The ceremony
    builds its people in 33 ms at the camera cut and compiles nothing. No unused locals.
106. Club night: one event per date, the same for everybody (`menu/club-night.ts`: tracks and formats go round without repeats, the club lends a car on the right
    tyres). It pays a purse once a night on top of the normal credits, a better result pays the difference, and the menu shows tonight's place. A strip of the
    five nights to come under it. No streaks to lose. Saved in its own section, so older saves load as they are.
107. A seventh track: Touchline Park, blue second-hand hockey turf over an old football ground, with a new surface (artificial turf: nearly carpet's grip, pins lead wet or dry) and a venue of its own: main stand with supporters, goals, chalk, dugouts, pylons, mown stripes. The ground now loads only the surfaces a track uses (at most 8), so new surfaces cost the others nothing. The beginner tests caught the first layout: a double straight into a tight banked hairpin; corners widened, banks eased, calls for a marshal down by a third. A sixth series, Grass Roots League. 814 tests, Chrome 9/9.
108. The crowd lives: `CrowdRoused` (race) says how strongly, from the start tone, a pass, a long flight (also in a replay), the finish and the podium; onlookers spring up and wave, each at a moment of their own, in every venue (`tracks/view/spectators.ts`, one mesh, moved in the shader), and the sound follows the same event, louder with a full stand, with a murmur in between. The mix still has to be heard on the MacBook. 817 tests, Chrome, Firefox and WebKit 9/9.
109. Tuning decision: heat matters now. Motors never came near their limits, so the temperature on the HUD meant nothing. Heat builds three times slower and higher: the kit stays under the warning in any race, a greedy tune passes it after some four minutes. With it two new sliders, free: motor timing (electric) and main needle (nitro, rich ones smoke more). The setup screen says what suits the race length; `championship/tune.test.ts` keeps the bet honest (0.05 s a lap won early, 0.04 to 0.2 s lost after eight minutes). 820 tests, Chrome 9/9.
110. Health. The soak test failed on a growing heap: every session kept the numbers its scenery was put together from, and the crowd of iteration 108 made that worse. Builders now let go of them: 10 to 50% less memory, flat over 12 races. No unused exports. Touchline Park draws as fast as Foxhole (1.7M triangles, 155 calls). 820 tests, Chrome 9/9.
111. Challenge a friend: your best trial lap leaves the game as a small file and a friend's file becomes the ghost, a line on the lap board and a word when you beat
    it (`time-trial/challenge.ts`). A file that is no lap, damaged, from a newer version or from a track laid out since says so in plain words.
    The voice of race control is first looked up when a race loads: Firefox on a Linux without speech put a bar over the menu, and clicks missed.
112. A series ends with a ceremony of its own: when the player is among the first three overall, those stand on the podium (`PodiumService.celebrate`), the winner
    with the big cup, paper cannons go off three times (`podium/view/confetti.ts`, one mesh moved in the shader) and race control names the champion. At night
    and in the hall a lamp is turned on the podium, which stood in the dark there. 823 tests, Chrome 9/9.

## Milestones
- Iteration 5: BASELINE COMPLETE. 6 cars in nitro and electric, 5 tracks, 4 modes, 434+ tests, 3 end-to-end tests,
  60 fps at 1080p with 6 cars in Chrome on an M5 Pro. The loop continues.
