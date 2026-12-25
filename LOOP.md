# LOOP.md - loop memory between sessions

Iteration: 223 · Status: baseline playable, independent review approved · Last push: iteration 222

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
214. A tenth track, the first new one in a long while: Level Nine, the roof of a car park nine floors above a city, for dusk, night and noon. Smooth asphalt, as the road cars had only the Quay and the hall: a long straight, an S, a chicane along the parapet and a last bend that closes. Slab joints and parking bays underfoot, lamps and a stairhead on the deck, blocks and towers all round with people still at work behind some of the windows. The first layout had two long straights, on which nitro won long races by just over 7%; the chicane brought that to 6.8%, and a wider way through it keeps a lap in the rain within 15% of a dry one, as at the Quay. It is the finale of the Low Flyers Cup.
215. Health. All three browsers pass, twenty races in a row leak nothing (83 MB), newcomers get round Level Nine without a marshal. Counting what is drawn at each track showed the two with full stands at two to three times the triangles of the rest: everybody in them was drawn twice, seated and on their feet, on all sides at once. The crowd is now sorted by side and those on their feet are only drawn while somebody cheers: 40% fewer triangles at Kettledrum and Touchline. The three slowest test files (up to 87 s) are dealt out over more files, with the same tests.
216. In the low sun over Level Nine the asphalt looked like cobbles: level discs all of one kind, touching each other, and 2 cm across where the ground shows its second, larger copy. It is now fine grit of every shape with the tar showing between it and rarely a larger stone, much flatter, on every asphalt track. New pictures of Level Nine and the Quay in the README, from the trackside like the others.
217. A race takes minutes; the game had nothing for thirty seconds. Drag night: a strip of 132 ft on the quay, a start tree, two lanes and a ladder of eight drivers in three rounds, against newcomers, club members or regulars. The slower car gets the head start it needs, worked out by simulating its best pass, so nitro meets electric and a buggy a road car, and the thumb decides. Every pass ends in a slip that says whether it was won at the light or on the way; the other pairs are really driven. Also as a duel for two friends, with replay, sounds, two badges and records. A decent thumb gets two rounds far among newcomers and one among members. The main menu had grown past the bottom of a 720p window and long before that at 960x540: it now fits everywhere but the lowest phone.
218. At Lanternfield the clay met the asphalt in a clean, torn edge, as if nobody had ever driven across it. Wheels now drag loose soil onto hard ground: a film along the border and the tracks of single cars that thin out over five metres, in the direction of travel only. The same with snow on the frozen bend at Larch Hollow and on own layouts that mix grounds; rain washes most of it off. It is worked out while a track loads and costs nothing on tracks of one kind of ground.
219. Everything here was about being quick. Rock crawl is about being slow: three boulder courses beyond the salt pan, a crawler lent by the club (locked axles, soft tyres, walking pace) and a judge. Through numbered gates in order without touching a post; reversing, rolling over, a helping hand and leaving the course cost what crawling clubs charge. The rocks are strewn from a seed and the gates set on a way through that the car can really take: a pilot who reads the rocks gets round all three without a point, one who drives straight on pays 20, 40 and 72. With a card of the club's best, prize money, two badges, records and replay.
220. Health. All three browsers pass, twenty races in a row leak nothing (98 MB) with a go on the boulders among them, which draw 730 thousand triangles at the usual frame rate. Letting somebody type their way round the rocks found the real trouble: a key asks for the whole trigger, and at that pace a keyboard driver took 74, 460 and 770 points on the three courses. Keys, buttons and glass now walk the crawler and only squeeze on while it is stuck (`race/walk.ts`): 13, 60 and 50 points. Triggers are left alone.
221. Everybody who stood by the track stood at attention, all the marshals were one and the same person, and their shoulders sat on top of the arms like puffed sleeves. People who wait now have their weight on one leg and their hands on their hips, folded, behind the back or in a pocket, and they look where they like. Three different marshals share the posts of a track, in vests with bands up the front, over the back and round the waist.
222. Nothing tied the ten grounds together in one sitting, and nobody ever told a driver what waits behind the next bend. Rallies: three to five stages alone against the clock on different grounds, by day and night, dry and wet, times added up, tyres changed in between. A friend reads the pace notes, as cards below the clock and in the computer's own voice, taken from the fast line of the track itself. Five others really drive every stage, out of sight, a little in every picture, so the gap to them shows halfway round. With prize money, two badges and a best for each. The main menu had no room left: Settings moved up beside the name.
223. A car could slide along a wall or lie on its roof ten times a race and still come home with a shell fresh from the shop. Hard knocks now scrape it where it was hit: pale hairlines and haze that grow with every knock, on the nose after a wall, on roof and wing after a roll, for everybody in the field. Bottoming out leaves nothing, as that scrapes the chassis plate. New pictures of the menu, a rally and the boulders in the README.

## Milestones
- Iteration 5: BASELINE COMPLETE. 6 cars in nitro and electric, 5 tracks, 4 modes, 434+ tests, 3 end-to-end tests,
  60 fps at 1080p with 6 cars in Chrome on an M5 Pro. The loop continues.
