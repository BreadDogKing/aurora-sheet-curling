# Aurora Sheet — Curling

[![make.fun · best-curling-game-20261228-2125](https://make.fun/badge/best-curling-game-20261228-2125.svg)](https://make.fun/bounty/best-curling-game-20261228-2125?utm_source=github&utm_medium=readme&utm_campaign=best-curling-game-20261228-2125)
[![rank](https://make.fun/badge/best-curling-game-20261228-2125/BreadDogKing/aurora-sheet-curling/rank.svg)](https://make.fun/bounty/best-curling-game-20261228-2125/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-curling-game-20261228-2125)
[![reward](https://make.fun/badge/best-curling-game-20261228-2125/BreadDogKing/aurora-sheet-curling/reward.svg)](https://make.fun/bounty/best-curling-game-20261228-2125?utm_source=github&utm_medium=readme&utm_campaign=best-curling-game-20261228-2125)

A complete curling match in an **icy frost arena** — deep glacial navy,
frosted-glass panels, aurora ribbons and snow — on a **vertical sheet**
(house at the top, hack below): skip AURORA against the EMBER AI, or play
two-player hotseat on one mouse — 4 ends, 8 stones each. Little curlers
deliver, sweep and skip; the **camera stays pinned while you aim** and only follows the stone once it is sliding, up the long sheet, while
a house inset and the scoreboard stay on screen (V toggles full-sheet
overview).
Stones slide, curl and collide; sweeping carries the stone farther and
holds the line straighter, as on real ice. Hammer, hog line, free guard
zone, extra end and real curling scoring included.

## Play

Open `game/index.html` in a desktop browser (no network needed), or serve the
folder: `python3 -m http.server -d game 8080`.

A bold frost-glass **title menu** opens first: Play vs AI, 2P hotseat,
difficulty (Rookie/Club/Pro), How to play, and sound on/off — navigate with
↑↓ + Enter, mouse, or touch. **Esc / P** (or the PAUSE button) pauses
mid-match (resume / restart / quit to menu); the final whistle brings a
rematch / quit-to-menu screen. **?** or **H** reopens the how-to panel.

- Mouse: aim line · Wheel / ↑ ↓: weight · A / D: in-turn / out-turn spin
- The dotted line is the **curl path** — it predicts which way the stone bends
- Click or Space: deliver
- **Hold Space, the SWEEP button, or the sheet** (mouse or touch) while
  the stone slides: two sweepers run alongside, brushes oscillating in
  front of the stone throwing ice spray. Brushing carries it farther and
  holds it straighter — release and it bites and curls. **Q / E** (or the
  SWEEP LEFT / RIGHT buttons) brush one side of the path: directional
  sweeping drifts the stone gently toward the brushed side. When and where
  you brush is the skill.
- **V** or View button: camera follows the stone / full-sheet overview
- **Mode** button: vs AI, or **2P hotseat** — Player 1 is AURORA,
  Player 2 is EMBER, same controls, pass the mouse each stone
- R: restart (press twice to confirm) · 1/2/3: difficulty vs AI · M: mute
- On-screen buttons for help, turn, mode, level, mute, restart and sweeping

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
  (coarse-to-fine, chunked across animation frames during its thinking
  pause so the tab never stalls), then releases with human error. It
  sweeps its own stones when they look like stopping short.
- **Difficulty (keys 1/2/3)** — Rookie / Club / Pro scale the skip's release
  error and how much of the predicted line the aim guide shows.
- **Touch** — drag to aim and set weight, double-tap to deliver, hold to
  sweep. **M** mutes the synthesised rumble, brush and granite sounds.
- **Scorecard** — end-by-end results and the shot stone's distance from the
  button stay on screen all match.

## Code

`game/src/` splits cleanly: `config.js` (rink geometry and tuning),
`physics.js` (sliding, curl, collisions, scoring, free-guard-zone),
`match.js` (hammer/score/extra-end rules shared by vs-AI and 2P),
`ai.js` (the skip, frame-chunked planner), `render.js` (long vertical sheet, pinned-aim/follow-slide camera, top-down curlers
— deliverer, two sweepers, skip — icy frost glassmorphism (aurora ribbons, snow, ice crystals),
scorebug scoreboard, always-visible house inset, help overlay), `audio.js`
(WebAudio synthesis, no assets), `scenes.js` (truthful screenshot
positions), `main.js` (match state and input). No dependencies, no network.
Headless checks: `node tests/sim.test.mjs`.
