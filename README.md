# Lagoon Courier — Archipelago Run ✈️

[![make.fun](https://make.fun/badge/best-flight-game-20261219-1200.svg)](https://make.fun/bounty/best-flight-game-20261219-1200)
[![rank](https://make.fun/badge/best-flight-game-20261219-1200/kywi95/makefun-flight-game-entry/rank.svg)](https://make.fun/bounty/best-flight-game-20261219-1200)
[![reward](https://make.fun/badge/best-flight-game-20261219-1200/kywi95/makefun-flight-game-entry/reward.svg)](https://make.fun/bounty/best-flight-game-20261219-1200)

Entry for the make.fun bounty [Make the best flight game](https://make.fun/bounty/best-flight-game-20261219-1200).

Fly the **Kestrel K-2 "Parcel Bird"** over a hand-projected island
archipelago: chase view over beaches, palms, harbours and a lighthouse,
instruments lit, target rings ahead, and altitude / speed / heading always
on the HUD. Three missions with different goals:

1. **Lagoon Ring Run** — thread 8 courier rings; dead-centre passes pay double.
2. **Parcel Delivery** — scoop the mail sack low over Tern Harbour, drop it
   at Mango Jetty, then land at Pandan Strip.
3. **Dusk Landing** — start high over Kite Rock with half a tank and put her
   down gently at Sago Airfield.

Throttle and turn discipline matter: stall speed rises in a bank, flaps buy
lift at the cost of drag, gear must be down to land, fuel burns faster at
full throttle, and hard arrivals bend the hull. Touch-and-go at a friendly
strip to refuel and patch up.

## How to fly

- **W / S** throttle · **↑ / ↓** stick (nose down / up) · **← / →** bank to
  turn · **A / D** rudder · **hold mouse** and move to steer
- **Space** air brake · **F** flaps · **G** landing gear · **C** chase/cockpit
  camera · **P** pause · **M** mute · **R** restart
- Fully offline: no network requests, no libraries, all art and sound are
  generated in code (canvas 2D pseudo-3D + WebAudio synth).

## Run it

```sh
node serve.ts          # then open http://localhost:8080
```

Screenshot scenes (real game state, deterministic per seed):
`?shot=cover|rings|landing|title&seed=7`.

## Handing in

`main.ts` (Node 22, standard library only) copies `game/` and
`screenshots/` to `/output` and writes `dossier.json` with the vendored
make.fun library:

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

Source layout — one clear job per file: `world.js` (archipelago heightfield,
runways, scenery), `aircraft.js` (plane state), `physics.js` (flight model,
stall, ground contact), `missions.js` (objectives and scoring),
`render.js` (3D projection and drawing), `hud.js` (instruments),
`screens.js` (title/pause/results), `input.js`, `audio.js`, `shots.js`,
`config.js`, `main.js` (loop and state machine).
