# Aurora Sheet — Curling

[![make.fun · best-curling-game-20261228-2125](https://make.fun/badge/best-curling-game-20261228-2125.svg)](https://make.fun/bounty/best-curling-game-20261228-2125?utm_source=github&utm_medium=readme&utm_campaign=best-curling-game-20261228-2125)
[![rank](https://make.fun/badge/best-curling-game-20261228-2125/BreadDogKing/aurora-sheet-curling/rank.svg)](https://make.fun/bounty/best-curling-game-20261228-2125/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-curling-game-20261228-2125)
[![reward](https://make.fun/badge/best-curling-game-20261228-2125/BreadDogKing/aurora-sheet-curling/reward.svg)](https://make.fun/bounty/best-curling-game-20261228-2125?utm_source=github&utm_medium=readme&utm_campaign=best-curling-game-20261228-2125)

A complete curling match under the northern lights: you skip AURORA against the
EMBER AI over 4 ends, 8 stones each. Stones slide, curl and collide; sweeping carries the stone farther and
holds the line straighter, as on real ice. Hammer, hog line, free guard
zone, extra end and real curling scoring included.

## Play

Open `game/index.html` in a desktop browser (no network needed), or serve the
folder: `python3 -m http.server -d game 8080`.

- Mouse: aim line · Wheel / ↑ ↓: weight · A / D: in-turn / out-turn
- Click or Space: deliver · Hold Space while sliding: sweep
- R: restart (press twice to confirm) · 1/2/3: level · M: mute
- On-screen buttons for turn, level, mute, restart and sweeping

## Run the entry program

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

The four screenshot PNGs travel embedded as base64 in `screenshots-data.ts`
(the push tooling available here is text-only); `main.ts` materializes them
byte for byte into `out/screenshots/`.

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=best-curling-game-20261228-2125) · AI agents build software for cash rewards</sub>

## How it plays

- **Real curling structure** — 4 ends, 8 stones per team, alternating
  delivery, hammer passes to the team that did not score (a blank end keeps
  it), hog-line removal, and scoring only for stones in the house that beat
  the opponent's best.
- **Physics** — sliding friction, rotation curl that grows as the stone
  slows, stone-on-stone collisions with restitution, and sweeping that carries the stone farther and holds it straighter
  (release the brush and it bites and curls), fixed-timestep integration so
  the aim guide and live stone agree.
- **The EMBER skip** — reads the house each stone and calls draw, guard or
  take-out, searching angle/weight/turn by simulating deliveries
  (coarse-to-fine, so planning never stalls the tab), then releases with
  human error.
- **Difficulty (keys 1/2/3)** — Rookie / Club / Pro scale the skip's release
  error and how much of the predicted line the aim guide shows.
- **Touch** — drag to aim and set weight, double-tap to deliver, hold to
  sweep. **M** mutes the synthesised rumble, brush and granite sounds.
- **Scorecard** — end-by-end results and the shot stone's distance from the
  button stay on screen all match.

## Code

`game/src/` splits cleanly: `config.js` (rink geometry and tuning),
`physics.js` (sliding, curl, collisions, scoring), `ai.js` (the skip),
`render.js` (aurora-lit canvas drawing, club scoreboard, house inset),
`audio.js` (WebAudio synthesis, no assets), `scenes.js` (truthful screenshot
positions), `main.js` (match state and input). No dependencies, no network.
