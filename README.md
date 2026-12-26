<h1 align="center">TENTHS</h1>

<p align="center"><b>1/10 scale radio-controlled car racing, in the browser.</b></p>

<p align="center">
  <img alt="TypeScript strict" src="https://img.shields.io/badge/TypeScript-strict-3178c6?logo=typescript&logoColor=white">
  <img alt="Three.js 0.187" src="https://img.shields.io/badge/Three.js-0.187-15181d?logo=threedotjs&logoColor=white">
  <img alt="Tested in Chrome, Firefox and WebKit" src="https://img.shields.io/badge/tested%20in-Chrome%20%C2%B7%20Firefox%20%C2%B7%20WebKit-2f8f5b">
  <img alt="Runs offline" src="https://img.shields.io/badge/runs-offline-f26a1b">
</p>

<p align="center">
  <a href="#features">Features</a> ·
  <a href="#cars">Cars</a> ·
  <a href="#tracks">Tracks</a> ·
  <a href="#quick-start">Quick start</a> ·
  <a href="#controls">Controls</a> ·
  <a href="#under-the-hood">Under the hood</a> ·
  <a href="#development">Development</a>
</p>

![Buggies streaming off the straight under the floodlights of Lanternfield](docs/images/hero.jpg)

Tenths is a racing game about the real hobby: small, light, very quick cars on purpose-built tracks, with marshals, pit
stops and drivers on a stand. Pick a car, choose **nitro** or **electric**, and race five rivals on clay, carpet, grass,
gravel, asphalt, turf or snow.

The whole game builds to **one HTML file** that runs offline. There are no downloaded models, textures, fonts or
sounds: everything you see and hear is generated in code.

## Features

- **Two kinds of power.** Nitro has lag, a powerband and a higher top speed. Electric has instant torque and less weight.
  Automated balance tests check that neither wins everywhere.
- **Racing by the book.** Timed mains plus the last lap, staggered qualifying, jump-start penalties, fuel and battery stops,
  and a marshal who runs out to put your car back. Based on the ROAR and EFRA rulebooks; every deviation is
  [written down](docs/RC-RACING.md).
- **Five regulars you get to know.** One closes the door, one dives in late, one never makes a mistake. The club ranking says who, and how often you have beaten them.
- **Ways to race.** One main, a heat first, C to A mains, a handicap, last one out, where the last car goes every lap, or teams of two, with a club driver or a friend as your mate.
- **Nine championships**, two of them for trucks or road cars only, from short club nights to endurance races and a triple A-main final.
- **Every track both ways.** All eleven can be raced as built or mirrored, with laps kept apart.
- **Breakages**, if you like. A hard knock bends an arm, for your rivals too, and the crew has to straighten it.
- **Changing weather.** Wet and drying tracks, showers in mid-race, and snowfall in the winter wood.
- **Split screen** for two players on one computer.
- **More than racing.** Time trials against a ghost, freestyle flips, drag nights off a start tree, drift nights before the judges and side by side with five drivers of the club or a friend, rock crawling between numbered gates, rallies with spoken pace notes, marshal duty, guided driving lessons and a new club night
  every day.
- **Your own tracks.** Draw a layout on the drawing board and race it straight away.
- **Log book.** Every car remembers its laps, kilometres, mains and wins.
- **Sponsors.** Seven firms with wishes of their own pay for good races and put their stickers on your car. The better you do in the club, the more of them want you.
- **Garage.** Paint, tyres, chassis and engine tuning, paid for with prize money.
- **Replays** with broadcast cameras, a photo mode that saves in 4K, and a podium for the first three.

| | |
|:---:|:---:|
| ![Racing on clay at dusk with the timing board on screen](docs/images/gameplay.jpg) | ![A wet race with puddles at Lanternfield](docs/images/rain.jpg) |
| **Late sun on the clay** | **Standing water at Lanternfield** |
| ![A car on the pit table in the garage](docs/images/garage.jpg) | ![The track editor](docs/images/drawing-board.jpg) |
| **The garage** | **The drawing board** |
| ![The main menu](docs/images/menu.jpg) | ![The first three on the podium](docs/images/podium.jpg) |
| **Main menu** | **The podium** |
| ![A rally stage with pace notes below the clock](docs/images/rally.jpg) | ![The crawler with its nose down between two boulders](docs/images/rockcrawl.jpg) |
| **A rally stage, by the notes** | **Rock crawling** |

![The drift car sideways on the roof at night, with a trail of smoke behind it](docs/images/drift.jpg)
<p align="center"><b>Drift night, before the judges</b></p>

## Cars

Eight classes, each in nitro and electric.

![Six of the cars on the pit table](docs/images/cars.jpg)
![The Whippet on the pit table](docs/images/whippet.jpg)
![The Switchback with its light kit on](docs/images/switchback.jpg)

| Car | Class | Character |
|---|---|---|
| **Skitter** | 2WD buggy | Light, rear-driven and always a little sideways. The car you start with. |
| **Quadrel** | 4WD buggy | All four tyres pulling. Point it, squeeze, and it goes there. |
| **Haulaway** | Short course truck | A door-to-door brawler with soft manners, happiest in a crowd. |
| **Brackish** | Truggy | Long, wide and unbothered by ground that throws buggies around. |
| **Needle GT** | Touring car | Millimetres off the ground. Fastest where it is smooth, nervous about dirt. |
| **Thunderbox** | Monster truck | Balloon tyres, too much power and a high centre of gravity. |
| **Whippet** | Formula car | All wings and rear tyres. Glued down in fast bends, touchy out of slow ones. |
| **Switchback** | Rally car | Short, upright and eager to turn. Seldom the quickest, at home on every ground. |

## Tracks

| | | |
|:---:|:---:|:---:|
| ![Foxhole Clay Park](docs/images/foxhole.jpg) | ![Boxwood Hall](docs/images/boxwood.jpg) | ![Hollyhock Garden](docs/images/backyard.jpg) |
| **Foxhole Clay Park**<br>Watered clay | **Boxwood Hall**<br>Indoor carpet | **Hollyhock Garden**<br>Lawn and slabs |
| ![Saltpan Pit](docs/images/saltpan.jpg) | ![Lanternfield](docs/images/lanternfield.jpg) | ![Cordage Quay](docs/images/quayside.jpg) |
| **Saltpan Pit**<br>Gravel and sand | **Lanternfield**<br>Asphalt and clay | **Cordage Quay**<br>Flat asphalt |
| ![Touchline Park](docs/images/touchline.jpg) | ![Larch Hollow](docs/images/larchhollow.jpg) | ![Kettledrum Arena](docs/images/kettledrum.jpg) |
| **Touchline Park**<br>Artificial turf | **Larch Hollow**<br>Snow and ice | **Kettledrum Arena**<br>Indoor clay |
| ![Level Nine](docs/images/levelnine.jpg) | ![Ferris Bowl](docs/images/ferrisbowl.jpg) | |
| **Level Nine**<br>Asphalt on a roof | **Ferris Bowl**<br>Banked dirt oval | |

## Quick start

You need [Node.js](https://nodejs.org) 22.12 or newer.

```bash
git clone https://github.com/fredden87/rc-racing.git
cd rc-racing
npm ci
npm run dev
```

To get the finished game as a single file:

```bash
npm run build
```

Then open `dist/index.html` in Chrome, Firefox or Safari. It needs no server and no connection. Progress is
saved in the browser and can be exported from the settings. Give your name there too, and it goes on
timing boards, result sheets, the podium and the laps you send to friends.

## Controls

| Action | Keyboard | Gamepad |
|---|---|---|
| Throttle | <kbd>W</kbd> / <kbd>↑</kbd> | Right trigger |
| Brake and reverse | <kbd>S</kbd> / <kbd>↓</kbd> | Left trigger |
| Steer | <kbd>A</kbd> <kbd>D</kbd> / <kbd>←</kbd> <kbd>→</kbd> | Left stick or d-pad |
| Call a marshal | <kbd>R</kbd> | Y |
| Change camera | <kbd>C</kbd> | X |
| Look back | <kbd>B</kbd> | B |
| Pause | <kbd>Esc</kbd> / <kbd>P</kbd> | Start |
| Full screen | <kbd>F</kbd> | |
| Scroll a long menu | <kbd>Page Up</kbd> <kbd>Page Down</kbd> | Right stick |

Keys can be changed in the settings, and touch screens get controls of their own. In the air, throttle raises the nose
and braking lowers it.

**Two players:** player one drives with <kbd>W</kbd> <kbd>A</kbd> <kbd>S</kbd> <kbd>D</kbd>. Player two uses the arrow
keys, with right <kbd>Shift</kbd> to call a marshal, or a gamepad. With two gamepads you get one each.

## Under the hood

- **Custom physics.** A rigid-body model with its own tyres, suspension and in-air control, stepped 240 times a second at true
  model scale. The same seed and inputs always give the same race.
- **Rendering.** [Three.js](https://threejs.org) with ambient occlusion, bloom, depth of field and motion blur. Quality adjusts itself to the
  computer.
- **Procedural everything.** Geometry, textures, liveries, engine sounds and crowds are generated at run time. Race control
  speaks with a voice of the computer itself.
- **Vertical slices.** Each feature keeps its data, simulation, view, UI and tests together, and ESLint enforces the
  boundaries.

```text
src/
  app/        bootstrap, game loop, list of slices
  shared/     small kernel without game rules
  features/   one folder per feature: race, tracks, cars, ai-drivers, hud, garage, ...
docs/         the real sport, and where the game differs
scripts/      checks, screenshots and test drives
tests/        end-to-end tests of the built file
```

## Development

| Command | What it does |
|---|---|
| `npm run dev` | Development server with live reload |
| `npm run check` | Typecheck, lint, tests and bundle, side by side |
| `npm run test` | Unit tests and simulated races |
| `npm run build` | Typecheck, then build `dist/index.html` |
| `npm run e2e` | End-to-end tests in Chrome |
| `npm run e2e:firefox`, `npm run e2e:webkit` | The same in Firefox and WebKit |

The Firefox and WebKit tests need their browsers installed once:

```bash
PLAYWRIGHT_BROWSERS_PATH=0 npx playwright install firefox webkit
```

More to read:

- [AGENTS.md](AGENTS.md): architecture, recipes for new cars and tracks, and known pitfalls
- [docs/RC-RACING.md](docs/RC-RACING.md): the rules of the real sport and the game's house rules
- [LOOP.md](LOOP.md): development log and design decisions

---

<sub>All cars, liveries, sponsors and venues are fictional.</sub>
