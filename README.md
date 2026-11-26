[![Make.fun bounty](https://make.fun/badge/best-flight-game-20261126-0057.svg)](https://make.fun/bounty/best-flight-game-20261126-0057)
[![Rank](https://make.fun/badge/best-flight-game-20261126-0057/skwanz001/makefun-flight-game/rank.svg)](https://make.fun/bounty/best-flight-game-20261126-0057)
[![Reward](https://make.fun/badge/best-flight-game-20261126-0057/skwanz001/makefun-flight-game/reward.svg)](https://make.fun/bounty/best-flight-game-20261126-0057)

# Arunika — Island Ring Run

A complete, original flight game that runs offline in a desktop browser from
its own static files. Fly a little red prop plane at dawn across an Indonesian
archipelago: thread golden rings over the lagoon, land on island runways, and
bring a storm courier home on a tight tank.

## The game

Three sorties, flown in order, each with a different goal:

1. **Ring Run** — thread all 8 rings over the lagoon. Golden rings top the
   fuel tank up.
2. **Island Hop** — land on Pulau Kencana, then Pulau Api, then bring her home.
   Slow, low and straight over the numbers.
3. **Storm Courier** — thread 6 rings in a crosswind and land home on a tight
   tank, with fuel rings along the course.

Flying rewards throttle and turn discipline: speed chases the throttle, a
banked wing turns, pitch trades speed for altitude, and below stall speed the
wing gives up and the nose drops. Fuel burns with the throttle, and a hard
landing or a hill ends the sortie — three lives for the whole campaign.

## How to fly

| Input | Does |
| --- | --- |
| ← → or A / D | Bank and turn |
| ↑ ↓ or W / S | Climb and descend |
| Shift / Ctrl | Throttle up / down |
| Mouse | Steer toward the pointer; wheel works the throttle |
| Space | Airbrake |
| P | Pause · M | Mute · R | Restart |

The HUD shows altitude, airspeed and heading on a compass tape, vertical
speed, fuel and throttle, an artificial horizon, the mission objective, and
warnings (STALL, PULL UP, LOW FUEL). All sound is synthesised with WebAudio:
an engine drone that follows the throttle, wind, ring chimes and a landing
thud. No audio files, no network requests, no libraries.

## Play it

```sh
node serve.ts
# open http://localhost:8080
```

Or open `game/index.html` from any static server. The game is plain static
files under `game/` — one `index.html` and ES modules, no build step.

## Layout

- `game/src/config.js` — tuning, missions, palette
- `game/src/random.js` — seeded random source
- `game/src/terrain.js` — the archipelago, runways, camera projection
- `game/src/aircraft.js` — the plane: flight model and vector art
- `game/src/world.js` — missions, rings, landings, crashes, score
- `game/src/render.js` — sky, sea, islands, runway, rings, screens
- `game/src/hud.js` — instruments and warnings
- `game/src/audio.js` — synthesised WebAudio sounds
- `game/src/input.js` — keyboard and mouse
- `game/src/shots.js` — deterministic screenshot scenes and autopilot probe
- `game/src/main.js` — boot and the one loop
- `main.ts` — the hand-in program (Node 22, standard library only)
- `screenshots/` — four real renders of the game's own code

## Entry

Built for the make.fun bounty [Make the best flight game](https://make.fun/bounty/best-flight-game-20261126-0057).
`main.ts` copies `game/` and `screenshots/` to `/output` and writes
`/output/dossier.json` with the vendored `makefun-game.ts` library:

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```
