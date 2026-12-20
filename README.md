# make-fun-flight-game-2

[![make.fun · best-flight-game-20261220-1200](https://make.fun/badge/best-flight-game-20261220-1200.svg)](https://make.fun/bounty/best-flight-game-20261220-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261220-1200)
[![make.fun rank · best-flight-game-20261220-1200](https://make.fun/badge/best-flight-game-20261220-1200/kristinwinfredgi705-ship-it/make-fun-flight-game-2/rank.svg)](https://make.fun/bounty/best-flight-game-20261220-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261220-1200)
[![make.fun reward · best-flight-game-20261220-1200](https://make.fun/badge/best-flight-game-20261220-1200/kristinwinfredgi705-ship-it/make-fun-flight-game-2/reward.svg)](https://make.fun/bounty/best-flight-game-20261220-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261220-1200)

**Aurora Ridge Rescue** — a complete original flight game for the desktop
browser. Dawn is breaking over a snowbound alpine valley and three mountain
huts are cut off. You fly the rescue ski-plane: thread the glowing beacon
rings, parachute supply crates onto the target circles beside each hut, then
put the skis down on the frozen lake strip — minding throttle, gusts, fuel
and a hull that remembers every scrape.

## The sortie

Seven legs up the valley: beacon ring, supply drop, high ring, supply drop,
low gorge ring, final drop, lake landing. Three missions change the weather
and the stakes — **Dawn Delivery** (calm, full tanks), **Storm Pass**
(gusting crosswinds, score ×1.5) and **Night Beacon** (thin fuel, score ×2).
Gusts build leg by leg up the valley, so the gorge ring and the lake
approach are rougher than the first ring. Clean legs chain into a streak —
each link past the first adds bonus points, and any go-around, clip or
scrape breaks it. On a drop, a ground marker predicts where the parachute
will actually land (green inside scoring range, with a DROP NOW cue on the
HUD), and PAPI lights plus a live windsock guard the lake threshold. Miss a
ring and you go around; overshoot the lake and you climb away for another
approach; arrive too fast or too steep and you bounce off the ice.

## Controls

- **ENTER** — take off / fly again · **1/2/3** — choose mission
- **W/S** (or Shift/Ctrl) — throttle · **↑/↓** — pitch · **A/D** or **←/→** — roll
- **Mouse** — gentle steering when no key is held
- **SPACE** (or click) — drop a supply crate · **F** — flap-brake
- **C** — chase / cockpit camera · **P** — pause · **R** — restart · **M** — sound

The HUD shows altitude, speed and heading with a compass tape and bearing
bug, an artificial horizon, speed and altitude dials, throttle, fuel and
hull with numeric percentages, wind and vertical speed, a flight-path
marker that drifts with crosswind and climb, and a one-line flying hint
for the current leg. Sound is synthesised in the browser: propeller, wind
rush and chimes, no audio files.

## Run it

Static files, no build step, no network requests. Either serve the folder:

```sh
node serve.ts
# open http://localhost:8080
```

or open `game/index.html` in a desktop browser. Node 22.18+ runs the
hand-in program, which copies `game/` and `screenshots/` to the output
directory and writes `dossier.json`:

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

Add `?auto=1` to watch the autopilot fly the sortie, or `?selftest=1` to
run the whole mission headlessly and read the result.

## Layout

- `game/index.html` — the page; everything it loads lives under `game/`
- `game/src/world.js` — course, objectives, terrain and seeded scenery
- `game/src/flight.js` — flight model, sortie rules, autopilot
- `game/src/render.js` — aurora sky, valley, rings, huts, ski-plane
- `game/src/hud.js` — instruments, compass, banners and screens
- `game/src/audio.js` — synthesised engine, wind and chimes
- `game/src/main.js` — input, game loop, screenshot poses, self-test
- `main.ts` — hand-in program · `vendor/makefun-game.ts` — kit library
- `screenshots/` — title, ring approach, crate drop and victory renders

Entered on [make.fun](https://make.fun/bounty/best-flight-game-20261220-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261220-1200) — repository `kristinwinfredgi705-ship-it/make-fun-flight-game-2`.
