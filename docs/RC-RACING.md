# How real RC racing works, and what Tenths does with it

Reference for anyone changing tracks, race rules, AI, HUD, audio or props. "Real" lines come from the
rulebooks listed at the end. "Game" lines are binding for this project. Deliberate deviations are
marked **House rule** with the reason. Things we could not source are marked *convention*.

## Race day
- Real: practice, qualifying heats, then finals ("mains"). The top 10 go to the A final, the next
  to the B final, and so on [E3 9.4.9]. Electric A finals run three legs, best two count; 1 point for a win,
  2 for second, lowest total wins [E3 10.3-10.5].
- Real: races are timed, not lap-counted: 5 minutes plus the lap you are on, that last lap taking at most
  40 s, for 1/10 off-road heats and finals [E3 9.4.1]. Nitro 1/8 sub-finals run 15 to 20 minutes, the final
  45 to 60 [E2 2.5]. Results are laps first, then time.
- Game: the default race is timed, "time plus last lap". A lap-count race is also offered (required by
  PROMPT.md; club fun races do it). A race day can be a qualifying heat followed by a main; the heat sets the grid.
  Or it is a meeting: C main, B main, A main. *Convention* ("bump-ups", common at club and national meetings): the first two of a lower main start again
  at the back of the next one. **House rule:** the player always begins in the C main; newcomers race there, club members in the B and the regulars in the A main.
  House rule: without a heat the grid is drawn by lot and the player starts last.
- *Convention:* clubs run handicap races on fun days, slowest car first. **House rule:** the gaps come from each rival's best of three laps alone and the
  player's latest race on that track, over the distance to be raced. Nobody waits longer than three quarters of a lap, as the others wait on the grid.
- *Convention:* a knockout, or last man standing, is a fun day format. **House rules:** lap 1 is safe; from lap 2 on the last car over the line is out, so a race has as many laps as cars.
  A marshal lifts it into its pit box. Everybody is held until the tone, as ten seconds would mean nothing here.
- *Convention:* club championships score teams next to drivers. **House rules** for the team race: three teams of two in the same colours, paired so that their places on the grid add up to the same, and 10, 8, 6, 5, 4 and 3 points for
  the places of both cars. Level on points the team with the best car is ahead. A driver lets a quicker mate by.

## Starts
- Real, qualifying: staggered. Cars are called off the line one by one, 1 to 3 s apart, and each has its
  own clock, so you race the clock and not the car ahead [R 8.9.4, E3 9.2.2].
- Real, mains: all cars on a marked two-row grid, a spoken countdown and a tone [E3 1.1.11, 1.4; R 8.9.1-3].
  Row spacing 0.9 to 1.4 m (ROAR) or 2 to 3 m (EFRA). Best qualifier in front.
- Real: moving before the tone costs 10 s [E3 9.2.4].
- Game: same. The start is a tone, not a set of traffic lights. Jump start: 10 s added to the result. The board says so during the count.
  **House rule:** in an easy field race control holds every car until the tone, so a newcomer cannot jump the start.
  House rule: in a timed race those 10 s also come off the time left to race. Results go by laps first, so the
  head start could otherwise win a whole lap. The lap begun early counts, but never as a fastest lap or record.
- *Convention:* the first three of a main go on a podium with their cars. **House rule:** the game shows it right after the race and only when
  somebody at the controls is on it; heats and practice have none.
  After the last race of a series the first three overall stand there instead, if the player is one of them.

## Breakages

- *Convention:* suspension arms are the part that breaks most, from a pipe or a post taken with the corner of the car. Marshals put cars back on the track; repairs are for the pits.
- Game: an option for races, championships and rallies. A knock of more than 5 m/s against a barrier or another car bends the arm nearest to it, and a blow in the middle goes into the bumper. The wheel then points
  outwards and scrubs, and at the rear it holds less: 2 to 5% a lap for an arm bent as far as it goes. The crew straightens every arm at a stop, 2.2 s each. Rivals weigh the stop against the laps left.
- **House rule:** no car breaks for good. An arm bends, the race goes on, and on the next grid the car is whole.

## Marshals, not magic resets
- Real: drivers of another heat stand at numbered posts spread evenly round the track, in vests, and
  turn cars over [E3 1.1.8, 5.5; R 8.6]. A car goes back where it left the track, without getting in the way;
  running cars have right of way [R 8.6.3-4]. They never repair cars [R 8.6.2].
- Game: "reset" is a marshal. It takes as long as the nearest marshal needs to get there, and the car is set
  down where it last had valid progress. Say "marshal" in the UI. Marshals are visible at `track.marshals`.
  Rivals need them too: club racers look away at a turn-in now and then and run straight on, newcomers about every third lap, regulars
  every fifth, finalists hardly ever. That costs from a few tenths to five seconds. Alone on the track they take care (*convention*).
  Marshals also come unasked, as real ones do: to a car at rest on its roof after 0.5 s, to one over the edging after 1.5 s.
  **Marshal duty** is a mode: whoever has raced turns cars over in the next heat, a beginners' heat of 2:30. The player runs to a car, carries it
  to where it left the track and steps in when nobody comes; standing in the way of a running car costs points [R 8.6.4]. *House rule:* after ten
  seconds the nearest post takes over. Beginners steer the wrong way when the car comes towards them, and shout for help when they hit something.
  Race control calls out every car that is off, and warns a driver who comes up to one that stands still.

## Freestyle
- **Freestyle** is no part of race meetings: clubs run it as a show, with jumps far beyond what a race track may have, and it has its own yard behind the clay park. A run
  takes 90 s and is scored on turns, air, landings and variety. Cars turn over at 1.4 revolutions a second and find their wheels when the trigger is let go: easier than life.
- **House rule:** two friends jump at the same time and are judged against each other only. A jump that comes down beside the track pays nothing, however well it was turned.

## Drag night
- Real: two cars side by side from a standstill, on RC strips mostly over 132 ft, a tenth of a quarter mile, or 66 ft [D1, D2]. A tree of amber lights counts down, .5 s apart
  ("sportsman") or all at once .4 s before the green ("pro"); whoever leaves before the green gets a red light and has lost, and so has whoever crosses into the other lane [D3].
  The clock of a car starts when it rolls out of the beam, so reaction and elapsed time are two numbers; the first at the line wins. In handicap classes the slower car leaves first.
- Game: 132 ft on the quay with a .5 tree, eight drivers in three rounds, a time slip after every pass with reaction, first 6 feet, time and speed.
- **House rule:** drivers do not dial in a time: the head start is the difference of what both cars can do at best, so any two cars can meet and there is no breakout.
  Lanes are 1.25 m wide (no rule found). Restarting a pass is not allowed; two friends drive single passes off the book.

## Rock crawl
- Real: crawlers go one at a time through numbered gates over rocks, slowly, and the lowest score wins. World RC Crawler Association [C1]: reversing 1 point, a gate marker 10,
  a rollover 5, touching or repositioning the car 10; a marker once touched is dead. The rules in the style of W.E. Rock [C2] use the same numbers, but every gate stays live until it is touched.
- Game: three courses with 8 or 10 gates, a crawler lent by the club, and those points. A judge's card lists every one of them, beside the best of the club.
- **House rules:** five minutes for a go and 10 points for every gate not reached (no source found for a limit); a marshal puts the car back at the last gate, not where it got stuck, and so does one that drove over
  the edging, for the 10 points of a boundary marker. No driving assists.

## Drift night
- Real, from full-size drifting, as no rulebook for RC drifting was found: one car at a time is judged out of 100 for its line, its angle and its style [T1]. The line is marked by inner clipping points and outer
  clipping zones; judges want the zones filled and the points reached with a good angle. Drift Masters gives style 20 points, half of them for fluidity [T2]. Formula Drift lets everybody go twice, and the best run counts [T3].
- Game: a course with four clipping points for the nose and three zones for the tail, in a drift car lent by the club. Three laps in a row, and the best one counts: 50 points for the line, 30 for the angle, 20 for the style.
- **House rules:** how the points are split between line and angle. All of a clipping point goes to a nose within 35 cm of it, all of a zone to a tail within 65 cm of the edge, and only while the car drifts. Style loses 4 points for a drift that
  dies in the middle of a bend and 5 for a knock against the edge. A spin, or a hand on the car, spoils the lap (no source found for what a spin costs). The car has a gyro, as real ones do, and no other driving assists.
  Its tyres smoke in a drift. Hard plastic ones hardly do (*convention*): it is there for the show.
- Real, twin battles: two cars go round together, twice, and swap places for the second run, so that each leads once and chases once. The leader is judged on its own drift, the chaser on staying close behind
  for as long as it can; the chaser has to be behind the leader before the marks begin [T4]. The judges compare what both got in front and behind [T1].
- Game: the same with two laps a run. The leader's laps are judged as above. **House rules:** for the chaser closeness takes the place of the line, all of it within 0.95 m from the middle of one car to the other and nothing from 4.5 m
  on or in front of the leader. A knock costs the chaser 5 points of style and the leader none. Once the leader has spoiled a lap nobody has to stay with it. All laps count, the mean of them. The club's drivers slow down for a chaser who has fallen more than 2 m behind.

## Rally
- Real: RC rallies borrow the format of full size ones. Cars drive stages one at a time against the clock on closed roads or tracks, and the lowest sum of the stage times wins
  (*convention*, no rulebook found that covers them all).
- Game: three rallies of 3 to 5 stages, each two or three laps alone on a track that is in the calendar anyway, against five others in the same kind of car who drive the same stage out of sight.
  Tyres and setup may be changed between stages. A jump start costs 10 s, as in a main.
- **House rule:** a friend with the plan reads pace notes, which RC drivers on a stand have no need of. Bends are graded by the radius of the fast line, 1 the slowest and 6 flat out, plus hairpins, as in
  the numbered systems of full size rallying (*convention*).

## Penalties
- Real: cutting a marked corner 10 s, short-coursing one lap, nothing if the car goes back to where it left
  [R 8.15.6]. Driving against the race direction one lap [R 8.15.9]. Unsafe re-entry 10 s [R 8.15.7]. Deliberate
  bumping or blocking can mean disqualification [R 8.14.4.7].
- Game: missed gates stop your progress until you return or a marshal carries you back, so a cut never pays
  and needs no penalty. AI drivers never ram on purpose and let faster cars that lap them by (*convention*).
  Race control tells the player too when a car is about to lap them, on the board and by voice. Holding it up costs nothing but manners.

## Pit stops
- Real: a pit lane is required for fuel racing [R 5.2.1]; short electric heats are run on one pack. It is separated from the track by a barrier, with a second
  barrier to the work area, and its entry and exit are shaped to prevent speed [R 5.2.1, E2 3.5.1]. Work is done
  behind the wall, never in the lane [R 5.2.2]. Mechanics stand below their driver's number on the stand [E2 3.5.1].
  1/8 tanks hold 125 cc [E2 5.2]; drivers report 7 to 10 minutes per tank, stop with a margin, and lose about 5 to
  6 s [F]. Jumps stay away from pit entry and exit [R 5.3.5].
- Game: numbered boxes beside the straight, lane speed limiter, fuel by the second. The throttle ends a fuel stop early, so late in
  a race a splash is enough; the AI drivers take what they need to the flag and no more. A pack is always swapped whole.
  **House rule:** driven hard on clay a tank lasts about 8 minutes, as in reality, but an electric pack only about 6 to 7.
  A 10-minute race therefore needs one stop from nearly everybody, and in 7 to 8 minutes nitro can save the stop electric
  has to make. Lawn and sand take less, and so do gentle hands: the setup screen says what to expect, a test keeps it true.
  **House rule:** electric cars swap packs in long races (PROMPT.md); real electric heats fit on one pack.

## Tracks
- Lane width: 1/10 off-road at least 2.44 m (8 ft) in ROAR, 3 m in EFRA; 1/8 and monster trucks 3 m (ROAR) to 4 m (EFRA).
  Carpet 2.44 m; 3 m from the start line to the first turn [R 5.3.2; E3 1.2.3, 1.3.1; E2 3].
- Length: at most 250 m for 1/10 off-road [E3 1.3.4]; 1/8 at least 300 m and 36 s a lap [E2 3]. The farthest corner is
  at most 50 m from the drivers' stand [E3 1.1.6].
- Clockwise is recommended [R 5.3.4]. The grid stands on the longest straight, with room to settle before turn 1 [R 8.9.2].
- Edges, 1/10 off-road: 3.5-inch (9 cm) boards outside, 3-inch (7.6 cm) pipe inside; on-road uses wood [R 5.1.5]. Neighbouring lanes are separated so
  nobody crosses into oncoming traffic [R 5.1.11].
- Inside corners: low tapered dots about 15 cm inside the marking, at most 5 cm high, that cars can ride over [R 5.1.12].
  Nothing that launches cars at the end of a fast straight [R 5.1.13].
- Jumps suit the scale of the car and never throw cars at marshals or spectators [E2 3.2]. Clay may be kept damp [R 5.3.4];
  crews repair it between rounds, not during a race [E2 3.4]. At least half of a 1/8 track is natural soil, artificial
  strips are at most 20 m [E2 3.1]. Indoor carpet is needle felt with taped joints [E3 1.2.1].
- Drivers stand together on a raised stand with a railing, about 0.75 m each [R 5.2.4], and steer from there.
  That is why the "Drivers' stand" camera exists: it is the real view of the sport.
  **House rule:** an arrow marks your car in that view. Real drivers know their own paint; on a screen six cars that size look alike.
- Timing: a loop under the track at the start line reads a transponder in each car [M]. White or yellow start line, 5 cm wide,
  *Convention:* timing printouts also have a lap chart, the place of every car at the end of every lap. The game draws it for every main.
  with marked grid boxes [E3 1.1.13].
- Real (*convention*): the printed or online sheet lists every lap of every driver with the average and a consistency figure.
  Game: the result sheet does the same. Consistency is 100% less the spread of the laps; the first lap and laps with a stop or a marshal
  do not count.
- **House rule:** on layouts of their own players may put a jump at the end of a straight; the club then builds it lower, so that a car comes down before the bend.
- Game: `tracks` tests enforce width, length, stand distance and grid position. All layouts run clockwise seen from above
  unless a venue has a reason not to.
- Real: dirt oval is a class of its own in the ROAR book [R 2.11], which prescribes a direction for road courses only and recommends one off road [R 5.3.3, 5.3.4].
  Ovals are run to the left (*convention*). Game: Ferris Bowl is a banked dirt oval and runs anticlockwise as built. *House rule:* every class may race there, and it can be mirrored like any other track.
- **House rule:** every track can also be raced mirrored, and then runs anticlockwise. The club does so on some of its nights. Clubs do turn their layouts round to freshen them up (*convention*).
- **House rule:** besides the start loop the game has hidden gates round the lap. One passed beside the track counts only
  when the car rejoins within 4 m; otherwise a marshal brings it back. Real race control watches for cutting by eye.
- A car still out on its last lap when the race closes is classified with the laps it has completed, behind those that took the flag
  on the same number. The clock on screen counts down to that moment once the winner is home.
- **House rule:** newcomers see dashes of the racing line on the ground, orange where they are too fast for what follows. No real
  track has them; they show in easy races and free practice only, and the setting turns them on everywhere or off.
- Cordage Quay is an on-road circuit: flat asphalt without jumps, as 1/10 touring and formula cars race. **House rule:** off-road classes may enter
  there too, on slicks.
- Level Nine is the roof of a car park: clubs without ground of their own do race on them on Sundays and evenings (*convention*). **House rule:** the bays stay
  painted, the slabs have joints, and the club brings painted curbs.
- Touchline Park is an artificial turf track, as many off-road clubs in Europe race on. **House rule:** its turf is blue and second-hand from a
  hockey pitch, with timber jumps, and grips nearly as well as carpet; mini pins lead on it, wet or dry. Touring and formula cars stay on asphalt and carpet.
- Larch Hollow is raced on rolled snow. Clubs do hold winter meetings on snow and ice (*convention*); the rulebooks above say nothing about
  them. **House rule:** the last long bend is flooded and frozen, spikes and chains are not allowed, blocks are the tyre, it never rains there but a shower can come down as snow,
  the start line and the grid are sprayed on in blue dye, and people wear gloves and scarves. It is the slipperiest ground of the game.
- Kettledrum Arena is a clay track built for a weekend inside a city arena, as the big indoor finals are (*convention*). It stays dry, the clay
  grips like Foxhole's. **House rule:** the finals of the Masters are run there with the house lights down and the track under spotlights.
- **House rule:** a timed race that nobody finishes is closed about 80 s after time runs out, with the laps as they stand.
- **House rule:** the garden is lined with garden hose, the asphalt tracks with painted curbs, and the salt pan with
  pipe on both sides, because that is what such places have. Heights stay within the rulebook's edging.

## Tyres and setup
- Game, **house rule** (general practice in the hobby, not taken from the rulebooks above): pins on clay and carpet, blocks in the
  loose and on snow, slicks where asphalt leads. Stiff and low on smooth ground, soft and high on rough. The kit setup is right on clay.
  Long travel and tall wheels keep their grip in ruts, so trucks lead there, the touring and the formula car on asphalt and carpet; on clay and turf the road cars' low floors cost them 6% grip and a 4WD buggy leads. The setup
  screen names tyre and chassis for each track; parts cost credits, which no real club does.
- Motor timing (electric) and the main needle (nitro) can be set. *Convention:* more timing or a leaner needle gives more power and more heat, a rich
  engine runs cool, smokes and drinks. **House rule:** it is a bet on the length of the race: a greedy tune pays for some four minutes. The kit never overheats.
- Real (*convention*): outdoor meetings go on after a shower once the track can be driven, on tyres to suit. Game: quick races, practice and some championship rounds
  can be run "after rain" on every outdoor track. They can also be run on a drying track: soaked at the tone, dry after 85% of the
  race, the driven line first: half a metre beside it there is less grip. **House rule:** "after rain" stays wet to the end; a "shower" falls after a third of the race and soaks the
  track, and nobody stops the race for it, although electric cars would often be called in; a heat has the weather with which its main starts;
  the crew fits other tyres at a stop by itself if they bring 3% more grip over the rest of the race (2.6 s more in the box, the club lends the set),
  and the lap board counts dry laps only.
- **House rule:** a light kit of white and red LEDs, as sold for RC cars (*convention*), can be bought once for all cars. It changes nothing but what one sees: only the cars of the people at the machine throw real light on the ground, from dusk on.

## Driving aids
- **House rule:** the driving assists brake without locking a wheel, damp spins and line a flying car up with its course. A real driver does part of that with a
  proportional trigger and years of practice; a keyboard is on or off. On the run-up to a jump and between rollers the steering help lines the car up with the landing, and the stability help catches a car that a
  bump tips onto its nose. Tyres grip about a fifth more than the ground would give. The assists can be turned off.

## Classes and sound of the event
- Real: 2WD buggy, 4WD buggy, trucks and touring cars race in separate classes [E3 6; R 1-2]. Formula cars with open wheels, a wing at each end and drive to the rear are a class at on-road meetings (*convention*). **House rule:** they come in nitro too.
- Game: opponents drive the player's class by default ("Class race"); "Open class" mixes them.
  Two series are closed: trucks of three kinds in one, touring and formula cars together in the other. **House rule:** a real club would give each its own main.
  **House rule:** nitro and electric race together, because that choice is the heart of the game.
- Game: an easy field is a club's newcomers, spread out from one who is nearly a regular to one on their first pack.
  The medium field is a ladder too, and its last driver laps about like the quickest newcomer. Hard is a final: all within a few percent.
- Real: race control calls the time and the order every 2 minutes, then finishers [E3 1.4].
- Game: race control messages: time calls, order, last lap, finishers. Radios off, no coaching voice: from the second lap on the timing computer also reads out the gap to a rival within reach, but never what to do about it. House rule: at a club that is on the screen only.
  The timing computer also says them out loud: laps and places of whoever is at the controls, the clock and the winner.
- LiPo at most 4.2 V per cell when full [E2: 16.80 V for four cells]. Two cells in the 1/10 classes.

## Sponsors
- *Convention:* firms support club racers with discounts, parts and stickers, and better drivers with more; whoever is supported races with the firm's stickers. No rulebook covers it.
- Game: the names on the banners round the tracks are firms to race for. **House rules:** they pay credits for good mains, one deal at a time over five of the kind they care about, and nothing is owed when it fails.
  Some only talk to drivers from a certain place on the club ranking. A car lent by the club wears the club's own stickers, so it does not count.

## Sources
- [R] ROAR rules, rev. 20.1: https://www.roarracing.com/downloads/2013_ROAR_Rule_Book.pdf (the file name is old)
- [E3] EFRA Handbook 2026, Appendix 3, 1/10 and 1/12 electric: https://www.efra.ws/wp-content/uploads/2026/06/EFRA%20Handbook%202026%20App3%20v4.pdf
- [E2] EFRA Handbook 2026, Appendix 2, 1/8 off-road: https://www.efra.ws/wp-content/uploads/2026/03/EFRA%20Handbook%202026%20Appendix%202.pdf
- [M] MYLAPS RC timing: https://mylaps.com/motorsports/timing/rc-drone-system/
- [F] Driver reports, not rules: https://www.rctech.net/forum/nitro-off-road/298297-10-minutes-engines-list.html,
  https://www.rcuniverse.com/forum/rc-1-8th-scale-buggies/3206011-re-fueling-print.html
- [D1] https://www.horizonhobby.com/blog-article-749754-rc-drag-racing · [D2] https://rctech.net/forum/drag-racing-forum/1122791-66ft-no-prep-rc-drag-racing.html
- [D3] Full size: https://en.wikipedia.org/wiki/Drag_racing and https://www.nhra.com/nhra101
- [C1] World RC Crawler Association, rules 2024-2025: https://docs.google.com/document/d/1w23pfh-5eU3EVw_xHwyT4FpYbqhNUs5LeJBRLAwtGak/mobilebasic
- [C2] Rules after W.E. Rock, 2024: https://rccrawler.com/forums/threads/we-rc-rock-rules-2024.633586
- [T1] FIA guideline for drifting events, 2018: https://www.fia.com/sites/default/files/guideline_for_drifting_event_-_wmsc051218_-_clean_0.pdf · [T2] Drift Masters, judging rules 2025: https://dm.gp/media/dfjhnerh/judging_rules_2025-2.pdf
  (both read as search results only) · [T3] https://www.performanceracing.com/magazine/industry-news/02-23-2026/formula-drift-changes-qualifying-format-2026-season
  · [T4] MB Drift rulebook 2023: https://cdn.shopify.com/s/files/1/0797/1900/6528/files/2023-MB-Drift-Judging-Rulebook-7.pdf and Drift Masters briefing 2025: https://dm.gp/media/ur4j3yec/briefing_dm25_spain.pdf (search results only)
- IFMAR's own PDFs could not be opened (certificate error on their server), so nothing here is quoted from them.
