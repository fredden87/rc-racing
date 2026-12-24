# LOOP.md - loop memory between sessions

Iteration: 13 · Status: baseline playable, independent review approved · Last push: iteration 11

## Backlog (in priority order)
1. Balance margin in 2-minute races is thin: nitro wins only Foxhole, by 0.3%. Less lag (0.052 s) and 7% more torque were
   tried in iteration 9 and did not widen it, so the tuning stays: electric for sprints, nitro for distance and speed
2. Critical play of all six cars in both power types: garage, race, LOD switch, dirt, lettering
3. Three-leg series and time-trial ghost played through in the browser (Harvest Club Cup is done, start to finish)
4. Running marshals are not part of the replay
5. Heat shimmer over hot asphalt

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
- Default assists stop wheelspin properly (a full-throttle Skitter used to spin by itself). Off is still the raw car.
- A timed race closes 40 s after the winner for everybody, as in the EFRA rules. Lap races wait for the player.

## Last 10 iterations
4. All remaining slices in, integrated: car models, garage, five tracks, AI, championship, trial, tutorial, audio, effects,
   replay, menus, HUD, saves. Fixed nose landings that spun the car, AI flips, wall scraping and power slides. Balance test.
5. First full browser review: dial, stars, trees, gravel and night light fixed. Playwright smoke test on the built file.
6. Twelve review findings fixed: saves shared between tabs, early starts, gates beside the track, races nobody finishes,
   DNF order, imports in mid-race, key ramps per physics step, key swaps, replay on phones, engine start on the grid,
   adjustable drag brake, leaking effect passes.
7. Review approved (Opus, round 2). Soak in Chrome: a race on every track and a whole cup, no errors, steady memory.
   Marshals put a car back where it left, penalty note readable on phones, replay buttons have sound.
8. AI: doubles are cleared squarely or crawled through, hard drivers take rollers 10% slower. Marshal calls in the
   Foxhole field test fell from 4 to 0, at the price of about 0.7 s a lap for hard drivers there. Squaring up for every
   jump was tried and dropped: it broke the garden for nitro.
9. Balance: tried less nitro lag and more torque for a wider margin, neither helped, kept the tuning.
10. Trees with small leaves, lit round with a sunny and a shaded side; faces, sunglasses and beards for the people.
11. Marshals react, run to a car that needs help, kneel to set it down and jog back to their post.
12. Safari's engine checked: 60 fps at 1080p with six cars, smoke tests pass there (`npm run e2e:webkit`). Leaves instead of
    solid balls inside trees and on the horizon.
13. Sound recorded from running races and judged by spectrogram and level per bus, not by ear. Tyres and gravel were 16 dB
    under a nitro engine and are now 10 dB under it (4 dB under an electric motor). The electric whine no longer jumps a
    fifth when the driver lifts, and has the roughness of a real rotor.

## Milestones
- Iteration 5: BASELINE COMPLETE. 6 cars in nitro and electric, 5 tracks, 4 modes, 434+ tests, 3 end-to-end tests,
  60 fps at 1080p with 6 cars in Chrome on an M5 Pro. The loop continues.
