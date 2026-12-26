# LOOP.md - loop memory between sessions

Iteration: 237 · Status: baseline playable, independent review approved · Last push: iteration 237

## Backlog (in priority order)
1. Twin battles at the drift night. Done: session with two cars, chaser's judge, pilots (`race/drift.ts`, `drift-pilot.ts`), rules in the docs. To do: a ladder of three battles in `drift-night`, each of two runs with the places swapped, with its screen, display, card, prize and badge; then a battle against a friend on split screen.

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
  so handling ranges and balance stay as they are. Rivals keep kit springs, but tune motor and tyres (`tunedFor`, `bestTire`).
- Classes (iteration 34): `ruggedness`, the garage's rough ground score, decides the grip left in ruts (`ruggedGrip`, 0.22 per
  point); up to clay all are equal. The Thunderbox costs 2800 instead of 4200, as it is slow on smooth tracks.
- Easy fields are a ladder (iteration 41): `spread` 0.34 takes up to a third of the speed off by standing on the day.
- Easy rivals are not slowed down on carpet and asphalt (tried in iteration 199: a limit of 0.64 g in bends). It helps a newcomer at the Quay by one place, but tears a gap between the easy and the medium field at Boxwood. What works is slowing the back of the field only (iteration 206, `astray` 0.5; at 1 the last is more than 1.5 times as slow as the first).
- So is medium (iteration 59): `spread` 0.22, hard has none. The last of each field laps about like the first of the one below; its best
  driver is as quick as before.
- Default assists stop wheelspin properly (a full-throttle Skitter used to spin by itself). Off is still the raw car.
- Handling (iteration 195, tuning, user request): grip 1.2 times on every surface, brake torque 1.8 times, anti-lock from the default assists up. 1.3 times the grip was worse:
  the car darts, a thumb is late, and jumps are taken askew (twice the marshal calls on tracks with jumps). Judged over 3 x 8 unseen beginners per track, as 4 are mostly noise.
  Rivals use a smaller share of the grip and brakes, so their laps stayed; heavy electrics pull harder, so motor heat went from 0.023 to 0.020, a lean engine's extra heat from 22 to 32%.
- Of the 185 kB per frame, three and the drawing take about 105. The 80 left in physics and AI (iteration 45) are numbers boxed by the engine, not objects of ours. Longest frame 16.8 ms:
  not worth rewriting the physics for.
- Road cars (iteration 209, tuning): 6% less grip than the other cars on anything coarser than asphalt (`ROAD_CAR_LOSS`). Each ground now has its own leaders: Needle and Whippet on asphalt and carpet, Quadrel on clay and turf, Thunderbox and Brackish in the loose and the snow.
- Gentler keys do not help beginners (tried in iteration 208): less throttle with the wheel turned costs 4 to 10% a lap, a slower ramp 3%, with no fewer calls worth the name.
- A timed race closes 40 s after the winner for everybody, as in the EFRA rules. Lap races wait for the player.

## Last 10 iterations
219. Everything here was about being quick. Rock crawl is about being slow: three boulder courses beyond the salt pan, a crawler lent by the club (locked axles, soft tyres, walking pace) and a judge. Through numbered gates in order without touching a post; reversing, rolling over, a helping hand and leaving the course cost what crawling clubs charge. The rocks are strewn from a seed and the gates set on a way through that the car can really take: a pilot who reads the rocks gets round all three without a point, one who drives straight on pays 20, 40 and 72. With a card of the club's best, prize money, two badges, records and replay.
220. Health. All three browsers pass, twenty races in a row leak nothing (98 MB) with a go on the boulders among them, which draw 730 thousand triangles at the usual frame rate. Letting somebody type their way round the rocks found the real trouble: a key asks for the whole trigger, and at that pace a keyboard driver took 74, 460 and 770 points on the three courses. Keys, buttons and glass now walk the crawler and only squeeze on while it is stuck (`race/walk.ts`): 13, 60 and 50 points. Triggers are left alone.
221. Everybody who stood by the track stood at attention, all the marshals were one and the same person, and their shoulders sat on top of the arms like puffed sleeves. People who wait now have their weight on one leg and their hands on their hips, folded, behind the back or in a pocket, and they look where they like. Three different marshals share the posts of a track, in vests with bands up the front, over the back and round the waist.
222. Nothing tied the ten grounds together in one sitting, and nobody ever told a driver what waits behind the next bend. Rallies: three to five stages alone against the clock on different grounds, by day and night, dry and wet, times added up, tyres changed in between. A friend reads the pace notes, as cards below the clock and in the computer's own voice, taken from the fast line of the track itself. Five others really drive every stage, out of sight, a little in every picture, so the gap to them shows halfway round. With prize money, two badges and a best for each. The main menu had no room left: Settings moved up beside the name.
228. Every car turned about 5% worse to the right than to the left at full lock, and all tracks run clockwise: to the right the outer wheel got the lock that belongs to the inner one. A test now holds that both ways are mirror images. The linkage is milder as well (0.1 instead of 0.22): the full amount to the right had beginners on their roofs at Boxwood. Lap boards, quickest cars and balance stayed where they were. Beginners in the first car need 17 marshal calls in 480 races, 4 before, nearly all at one spot of Foxhole.
229. Beginners at Foxhole went over their noses: they flew across the rollers, landed on the face of the last one and rolled on forwards at 9 rad/s, because the stability help caught a dive only while a front wheel was on the ground. It now does so in the air too, once the nose is 0.2 (sine) below the flight path; without the help nothing changes. Over 480 first races marshal calls fall from 18 to 6 and time on the roof from 36 s to none; the six other cars go from 7 calls to 5 in as many. Tried 0.35 as well: 9 calls. Lap boards move by hundredths, balance by 0.2 points at most. The new test fails without the change.
230. Health. All three browsers pass, and twenty races in a row leak nothing (98 MB from the eighth on). Frame times on the four tracks with the most trees are what they were before the new ones. The README still showed the old lollipop trees and a blurred title picture: ten new pictures. Three exports that nobody used are private again.
231. Drift night, the car. Sidestep hangs its tail out as far as the wheel asks (40 degrees at full lock) and keeps it there; the gas sets the speed, 2.9 m/s at half and 4.9 at full. A gyro points the front wheels where their axle is going. What had it spin on every change of sides was the steering fault of 228 and too little damping. It also finds its drift from a standstill and after a knock that turns it round, wheel held over: below walking pace it asks for less angle, and past 60 degrees the gas goes. A firmer gyro held the angle as well, but the front wheels twitched from lock to lock.
232. Drift night, the judges. A course of linked arcs on the roof, four clipping points for the nose and three zones for the tail, three laps of which the best counts. Drivers on keys with quick, usual and slow hands get 76 to 85 out of 100 and never need a marshal; whoever drives round tidily gets 0. The bends are as wide as the car drifts on full gas, 4.7 m: the lock says how far it stands across, the gas how wide it runs.
233. Drift night can be played. From the menu to three laps before the judges, at dusk or by night: numbered posts for the nose and striped zones for the tail, the next one in orange and what is behind you in the colour of what it earned, a board with the angle, the marks and the best lap, a tone for a good mark, and a card that says where the next points are. With the club's five best, prize money, two badges, a best in the records and a replay. The plan of the course shows its marks. The menu had grown too long for most windows: it is a little tighter there, and on a phone on its side its entries now stand three abreast with more room for a thumb.
234. The drift car was a touring car in other colours. It now has a body of its own: a two-door saloon with a long flat bonnet, an upright cab, wide arches over brass wheels, a square nose with lamps and a grille, and a wing on tall struts. Its rear tyres smoke in a drift, and the smoke hangs over the bend for a second or two. The model tests now cover the cars the club lends as well.
235. Health. All three browsers pass, twenty races in a row leak nothing (109 MB at most, now with drift runs among them), and the drift course draws at the usual frame rate. The menu that had grown too long went unnoticed for a day, so the text audit now also fails when the main menu has to scroll. Two public exports that nobody used are gone, and the README shows a drift.
236. Rivals ran into the back of people. They judged only where a car was, not where it was going: whoever moved across, off the start above all, was hit at full pace. They now see two ways cross, lift for the one with the nose in front, come up behind a slow car no faster than they can brake, and pass with more air between. With a beginner in mid-field (160 races of 90 s, all tracks) hits from behind went from 2.2 to 1.4 a race on easy and from 1.2 to 1.0 on medium, at 1.9 instead of 2.8 m/s. Among themselves they touch a quarter to 40% less, at the same pace, and swap places a little less often (hard: 13 instead of 17 in two minutes).
237. Twin battles, the engine. Two cars go round the drift course together: the first is judged as before, the second on staying close. The club's drivers can now really drift, from a beginner's 47 points to the best at 87, and chase a car at a metre with a knock now and then. What taught them was driving like people on keys, all the gas or none and a look every twentieth of a second: a smooth finger never got the tail out.

## Milestones
- Iteration 5: BASELINE COMPLETE. 6 cars in nitro and electric, 5 tracks, 4 modes, 434+ tests, 3 end-to-end tests,
  60 fps at 1080p with 6 cars in Chrome on an M5 Pro. The loop continues.
