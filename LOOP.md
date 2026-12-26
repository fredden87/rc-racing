# LOOP.md - loop memory between sessions

Iteration: 260 · Status: baseline playable, independent review approved · Last push: iteration 260

## Backlog (in priority order)
(empty: play as a critical driver and find the weakest part)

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
- Breakages (iteration 258): off by default, so that a first race stays kind. A bent arm costs 2 to 5% a lap with every driver we can simulate; at the front by scrubbing, not by grip, or it would be a help on keys.
- Road cars (iteration 209, tuning): 6% less grip than the other cars on anything coarser than asphalt (`ROAD_CAR_LOSS`). Each ground now has its own leaders: Needle and Whippet on asphalt and carpet, Quadrel on clay and turf, Thunderbox and Brackish in the loose and the snow.
- Gentler keys do not help beginners (tried in iteration 208): less throttle with the wheel turned costs 4 to 10% a lap, a slower ramp 3%, with no fewer calls worth the name.
- A timed race closes 40 s after the winner for everybody, as in the EFRA rules. Lap races wait for the player.

## Last 10 iterations
251. The cars bear a close look now, which the photo mode asks for. Springs are round coils in a cup and shocks stand on a lug of the arm. On cars with a full body nothing comes through the paint any more: coils on the Brackish, shock towers on the Brackish and the Needle. The Needle hides its bumpers inside the shell, as a real touring car does, where they used to flicker in the grille; the tailgate of the Thunderbox no longer folds over itself, and its lettering is whole. A test measures the towers of every car against its bodywork.
252. Credits had nothing to aim for but the next car, and the firms on the banners were only names. Seven of them now offer deals: three good mains out of five, or two, and each firm has its own idea of a good one (the podium with electric or nitro power, no marshal, the fastest lap, places gained, racing after dark, ahead of a rival it names). One deal at a time; a renewal wants a harder field and pays more, and some firms only talk to drivers higher on the club ranking. Their stickers are on your car, and the regulars have sponsors too. Page Up and Down and the right stick now scroll menus, so what cannot be pressed can be read with a gamepad.
253. Team races. Until now everybody at the track was against you, a friend beside you too. The new format puts three teams of two on the grid, each in the same colours and paired so that no team starts ahead: you with a club driver or your friend, the others for firms from the banners. Places bring points for the team, the timing board shows how yours stands, and a mate lets you by when you are quicker. It is a club night too, where the purse goes by the place of the team.
254. The club drivers have habits. They differed in speed only, so there was no reason to remember who you were racing. One closes the door, one dives in late, one hardly ever makes a mistake, one makes many between quick laps, one is first away from the line, and it goes with the name from race to race. The club ranking says who does what. Measured over 20 races of equals on two tracks in all three fields: nobody averages better than 2.9 or worse than 3.2 of five. The text audit now also finds pages wider than their window, and found three: the ranking, the lap board and the calendar of your own series.
255. Health. All three browsers pass and twenty races in a row leak nothing (107 MB at most); no frame of a race takes longer than 45 ms. The soak now has team races in it. Firefox, with its smaller window, showed that a new test counted on one press of Page Down being enough: it now presses as often as it takes. The picture of the main menu in the README is up to date.
256. A new car, the Switchback: a rally car, the eighth in the garage. Short and upright with four driven wheels, a roof wing, four spotlights on a bar across the nose and a flap behind every wheel. It is among the middle of the fleet on every ground and quickest on none (measured on all ten tracks), so each ground keeps its leaders; its price of 2400 lies between the buggies and the specialists. It was a hair quicker than the Quadrel on clay at first and lost 1% of its grip for that.
257. Every car has a log book: laps, distance, mains, wins, podiums and marshal calls, in one line on the pit table and as a table for all cars in the records. New slice `logbook`; cars lent for an evening have no page. Distances follow the unit of speed, kilometres or miles. Three more badges give the new things of the last rounds an aim: a team race won, a works deal met, and a marathon of 42.2 km driven.
258. Cars can break now, for whoever wants it. A knock of more than 5 m/s with a corner of the car bends the arm there: the wheel points outwards and scrubs, at the rear it holds less, and the driver loses 2 to 5% a lap until the crew has straightened it at a stop. Rivals break too, and come in when the laps left are worth it. A choice on the setup screen (setting `race.breakages`, off by default) that also goes for championships and rallies; without it not a number changes. Found on the way: less front grip alone made a driver on keys 3% quicker, as the car sways less, so a bent front arm keeps its grip and scrubs instead. Careful driving bends hardly anything in two and a half minutes.
259. A bent arm shows and sounds: its wheel leans out at the top, in replays too, a dry crack says when it goes, and the crew can be heard putting it right. And nobody stands in the lens any more: a marshal at a post could fill half the picture with a trouser leg when the chase camera swung past. Whoever comes within a metre of the camera now thins out dot by dot (`dissolve.ts`), which also replaces the hard on and off of running marshals.
260. Health. Chrome, Firefox and WebKit pass, twenty races in a row leak nothing (109 MB at most), and no frame of a race is late. The soak now races every other time with breakages. Every file and name in AGENTS.md was checked against the code. A flag for rivals that nobody read went out with iteration 258.

## Milestones
- Iteration 5: BASELINE COMPLETE. 6 cars in nitro and electric, 5 tracks, 4 modes, 434+ tests, 3 end-to-end tests,
  60 fps at 1080p with 6 cars in Chrome on an M5 Pro. The loop continues.
