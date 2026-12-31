# Aurora Sheet — Frost-Trail Ice, 8 Ends, 4 Rival Skips, Endgame Puzzles

[![make.fun · best-curling-game-20261228-2125](https://make.fun/badge/best-curling-game-20261228-2125.svg)](https://make.fun/bounty/best-curling-game-20261228-2125?utm_source=github&utm_medium=readme&utm_campaign=best-curling-game-20261228-2125)
[![rank](https://make.fun/badge/best-curling-game-20261228-2125/BreadDogKing/aurora-sheet-curling/rank.svg)](https://make.fun/bounty/best-curling-game-20261228-2125/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-curling-game-20261228-2125)
[![reward](https://make.fun/badge/best-curling-game-20261228-2125/BreadDogKing/aurora-sheet-curling/reward.svg)](https://make.fun/bounty/best-curling-game-20261228-2125?utm_source=github&utm_medium=readme&utm_campaign=best-curling-game-20261228-2125)

**Aurora Sheet** is a pure top-down championship & tactical curling game set in a crisp **Sub-Zero Arctic Frost** daylight arena on a **full-length `3300 × 520 px` vertical sheet**. Every match rolls a random initial ice surface while dynamically tracking **progressive End-by-End Pebble Wear** and **3 real-time local underfoot ice states** (`PEBBLED` / `❄ FROST` / `✦ SWEPT`), pairing authentic `120 Hz` World Curling physics (full **5-Rock Free Guard Zone** restoration, **Near/Far Hog-line LED & Release Timing Meter**, **Live Hog-to-Hog Split Stopwatch**, **Skip's Target Broom**, **Hit & Roll Deflection Tangent Preview**, **Dual Uniformed Sweepers** with **Direct On-Ice Mouse Sweeping**, **Official Caliper Measure**, Hammer & Extra Ends) with **Olympic Mixed Doubles + Wing Power Play**, **Instant Last-Shot Replay**, **4 playable curling clubs**, **Sweeper Signature Skills**, an **8-Stage Campaign Career**, **Coin-based Player Ability Upgrades**, **4 Rival Skips**, and **6 Star-Rated Endgame Puzzles** with **Ghost Replay**.

| Cover — Frost-Trail Scrubbing & Sweeper Jet | Aiming — Riding a Frost Groove Past Guards |
| :---: | :---: |
| ![Cover](screenshots/1-cover.png) | ![Aiming](screenshots/2-aim.png) |
| **Championship Ladder, Campaign & Clubhouse** | **Full 16-Stone House & 8-End Victory** |
| ![Ladder](screenshots/3-ladder.png) | ![Final](screenshots/4-final.png) |

---

## Core Gameplay & Systems (核心机制与内容介绍)

### 1. Two-Layer Ice Physics: 4 Random Initial Surfaces + 3 Live Local States (双层冰面物理系统)

Every match randomly selects one of **4 initial arena ice surfaces** at the opening bell, changing sheet speed, curl bite, specular ice sheen, and pre-etched frost topology:

| Initial Ice Surface | Drag / Speed | Curl Bite | Special Sheet Characteristic |
| :--- | :---: | :---: | :--- |
| **Arena Pebble** (`标准颗粒冰`) | `1.00×` | `1.00×` | Balanced championship pebble — predictable draw weight and clean curl |
| **Mirror Glaze** (`极速镜面冰`) | `0.89×` (`-11%` drag) | `0.88×` | Fast glassy sheet — light draws carry deep; rewards delicate weight control & brakes |
| **Heavy Swing** (`高旋深霜冰`) | `1.03×` | `1.36×` (`+36%` curl) | Deep frost bite — wide sweeping arcs for curling around staggered centre guards |
| **Polar Drift** (`极地寒潮冰`) | `0.97×` | `1.12×` | Pre-etches **2 natural polar frost veins** down the sheet at the start of every end |

Simultaneously, a **`10 px` (`330 × 52`) `Int8Array` surface grid** tracks **3 real-time local underfoot states** on top of the rolled sheet, reported live by the right-panel **`ICE GAUGE`**:

1. **`PEBBLED` (`原冰 · 0`)** — Base sheet drag and full curl bite.
2. **`❄ FROST` (`霜痕冰 · >0`)** — Every unswept sliding stone deposits a delicate translucent **Frost Trail** behind it for the rest of the end. Stones catching a frost groove experience **`-19%` friction** and **`-62%` curl**, holding a fast, straighter line. Whenever your predicted shot rides a frost groove, the trajectory lights up in cyan with an on-ice **`❄ FROST-TRAIL BOOST`** badge.
3. **`✦ SWEPT` (`已扫净 · -1`)** — Twin uniformed sweepers (`Space + Q/E`) work `26 px` ahead of your running stone, cutting friction for extra carry, steering laterally, and **scrubbing existing frost cells back to clean pebbled ice (`-1`)**.
   - *Tactical Triangle*: **Borrow** an opponent's frost groove to curl behind their guard, **pave** a fast highway on early stones for your final hammer draw, or **scrub away** a rival's frost chute so their next draw comes up short!
   - *End-by-End Pebble Wear (`局间冰面磨损演化`)*: Across an 8-end match, heavy traffic down the centre lane progressively dulls the pebble (`+7%` centre drag & `+16%` curl bite by End 8 while the outer wings stay `-2.5%` crisper), shown live on the sheet and in the `ICE GAUGE`.

---

### 2. 4 Playable Curling Clubs & Sweeper Signature Skills (4 支可选球队与扫冰员特技)

Open **`★ TEAM & UPGRADES`** in the Clubhouse to switch freely among **4 Curling Clubs**. Each club wears its own colours and vector curler avatar, carries an always-on **Physical Passive** (active in both Skill Mode and Classic Mode), and customises its **`1 / 2 / 3` Sweeper Signature Skill**:

| Club | Passive Specialty (All Modes) | Sweeper Signature Skill (Skill Mode) | Tactical Playstyle |
| :--- | :--- | :--- | :--- |
| **AURORA** (`极光领航`) | `+6%` aim trajectory sight · `+10` start EN | **`[2] ★EAGLE+`** (`35 EN`, Aim/Slide) — `+22%` trajectory preview reach + `1.72×` precision curl (`2.15×` mid-slide hook) | Precision come-around draws & progressive ice reading |
| **GLACIER** (`冰川风暴`) | `+25%` brush glide · `+24%` `Q/E` carve · wider `25 px` scrub | **`[1] ★TURBO`** (`35 EN`, Mid-Slide) — Sweeper thermal jet cuts drag to `0.48×` & boosts lateral `Q/E` steer by `2.2×` | Saving light stones & carving dramatic mid-slide lane changes |
| **VALKYRIE** (`女武神`) | `1.15×` granite stone mass · `+35%` collision energy charge | **`[3] ★QUAKE`** (`45 EN`, Aim/Slide) — `2.25×` heavy granite mass + impact shockwave clears rival frost in a `44 px` blast | Heavy multi-stone take-outs & shattering enemy frost traps |
| **FJORD** (`峡湾诡旋`) | `+16%` natural curl arc · `+40%` frost-riding energy charge | **`[1] ★DEADPIN`** (`30 EN`, Mid-Slide) — Reverse brush bite (`4.8×` instant braking drag) locks stones dead on the pin | Aggressive frost-highway surfing & surgical freeze draws |

---

### 3. Skill Mode vs. Classic Mode (技能模式与经典模式双规则)

Toggle **`MODE: ✦ SKILL ◀ ▶`** or **`MODE: CLASSIC ◀ ▶`** before any match or from the pause menu:

- **✦ Skill Mode**: Both teams manage a **`0–100 EN` Energy Bar** (charged dynamically by sweeping `+15/s`, surfing frost trails `+8/s`, granite collisions `+9 × impact`, and drawing into the house `+16` / `+26` in the 4-foot). Cast or pre-arm your club's `1 / 2 / 3` skills (`FREEZE` / `CURL+` / `HAMMER` + your club's `★` Sweeper Signature Skill; tapping an armed skill again before release refunds `100%` of its energy). Rival Skips also unleash their own signature counters!
- **Classic Mode**: Disables all active `1 / 2 / 3` abilities and energy bars for a pure championship curling simulation where only weight, spin, Frost-Trail reading, sweeping, and your club's physical passives decide the end.

---

### 4. 8-Stage Campaign Career, Coins & Player Upgrades (8 关闯关生涯与金币养成)

Battle through **`▶ CAMPAIGN`** — an 8-stage escalating career mixing random initial ice surfaces, natural frost-vein hazards, pre-placed opponent ambush stones, and Boss finals:

1. **`1 · Polar Qualifier`** (vs **Finn**, 2 Ends, `+60 Coins`) — Random ice sprint with Hammer.
2. **`2 · Crossing Veins`** (vs **Finn**, 2 Ends, `+75 Coins`) — Random ice + 3 natural crisscrossing frost highways.
3. **`3 · Granite Clash`** (vs **Rosa**, 2 Ends, `+95 Coins`) — Weather Rosa's relentless heavy take-outs.
4. **`4 · Rosa's Ambush`** *(Mid-Boss)* (vs **Rosa**, 3 Ends, `+120 Coins`) — No Hammer; Rosa starts every end with a guarded counter already on the sheet.
5. **`5 · Guard Labyrinth`** (vs **Kenji**, 3 Ends, `+140 Coins`) — Crack Kenji's staggered Free Guard Zone fortress.
6. **`6 · Triple Shield`** *(Hazard)* (vs **Kenji**, 3 Ends, `+165 Coins`) — Thread or runback through 3 pre-placed perimeter guards each end.
7. **`7 · Steal Trial`** *(Semifinal)* (vs **Vera**, 3 Ends, `+195 Coins`) — Steal without Hammer against Vera on frost-veined ice.
8. **`8 · Aurora Crown`** *(Grand Boss)* (vs **Vera**, 4 Ends, `+250 Coins`) — Championship finale with triple frost veins and an opening centre guard.

Coins earned from **Campaign stages** (base bounty + score-margin bonus + `+35` first-clear bonus, plus consolation coins even on tough losses), **Tournament Ladder matches**, and **Endgame Puzzle stars (`+25 Coins / ★`)** permanently upgrade **4 Player Abilities** (`Lv 0 → Lv 5`) in the Clubhouse:

- **`Line Sight · 位置预判`** — `+8%` aiming trajectory preview reach & `-16%` release wobble per level (`Lv 0 → Lv 5`), progressively extending your ice read toward the house without spoiling the pin early on.
- **`Sweep Carve · 扫冰左右偏移`** — `+22%` `Q / E` lateral brush steering force & `+1.5 px` frost-scrubbing brush radius per level.
- **`Brush Glide · 刷冰续航充能`** — Reduces sweeping friction further per level for longer `Space` carry & `+12%` faster energy charging.
- **`Skip Tactics · 战术默契赏金`** — `+8 EN` starting match energy & `+10%` coin bounty multiplier per level.

---

### 5. 4 Rival Skips & Additional Game Modes (4 位阶梯对手与多模式玩法)

- **4 Rival Skips Tournament Ladder**:
  - **Finn (`Rookie Guard`, Blue)** — Obsessed with laying simple guards; wide release wobble; forgets to sweep; Signature: *Frost Anchor* emergency brake.
  - **Rosa (`Heavy Hitter`, Crimson)** — Calls high-weight take-outs and guard peels at every chance; Signature: *Meteor Hammer* heavy granite smash.
  - **Kenji (`Guard Master`, Indigo)** — Builds 3-guard Free Guard Zone walls and tucks come-around draws behind cover; reads live frost grids; Signature: *Glacier Barrier* FGZ frost wipe.
  - **Vera (`Grand Champion`, Violet)** — Evaluates live Frost-Trail grids, sets no-hammer steal traps, guards narrow leads, and executes surgical freeze draws; Signature: *Aurora Surge* high-curl hook.
- **8-End / 4-End Official Matches** — Full 8-end World Curling format (or quick 4-end matches) with authentic **5-Rock Free Guard Zone** (knocked-out FGZ stones, collateral displaced stones, and pre-shot frost grid are all restored with an official violation call), Hammer transfer, blank-end Hammer retention, **Official Micrometer Caliper Measure** on tight (`≤ 11 px`) finishes, and tied **Extra End** overtime.
- **Olympic Mixed Doubles & Wing Power Play (`⚡ MIXED DOUBLES`)** — Fast 4-end, 5-stone-per-team Olympic format with pre-positioned centre guard + back-button house stone, **3-rock no-knockout rule**, and once-per-match **⚡ Wing Power Play (`B` / HUD button)** shifting positioned stones to the left or right wing (with AI late-game Power Play counter-tactics).
- **6 Star-Rated Endgame Puzzles (`★ PUZZLES`)** — *Frost Highway*, *Scrub the Trap*, *Double Clear*, *Fortress Port*, *Straight Runback*, and *Vera's Crown*: 6 handcrafted single-stone puzzles graded from `★` to `★★★`, complete with **Ghost Stone Trajectory Replay (`G`)** on retries.
- **Practice Sheet (`∞ PRACTICE`)** — Unlimited stones with **Ghost Replay (`G`)** and **Skip's Target Broom (`Right-Click / T`)** to test all 4 random ice surfaces (`C` resurfaces with a fresh random ice roll), frost paving, and lateral sweep carving.
- **2P Hotseat (`2P HOTSEAT`)** — Local two-player alternating curling on one screen.

---

## Controls & Tactical Tips (操作说明与进阶技巧)

| Input | Action |
| :--- | :--- |
| **Move Mouse on Sheet** | Aim delivery line (hit-weight shots & Skip-broom targets also preview **gold target-knock & cyan shooter-roll tangent arrows**) |
| **Right-Click Ice or `HOUSE` Inset / `T`** | Place or cycle **Skip's Target Broom** — shows target crosshair, top-lane gold `◆`, and live curl/weight call (`SKIP: ~41% wt · take 0.57m LEFT`) |
| **Drag `WEIGHT` Slider** / **`↑` `↓`** | Adjust delivery weight (`Guard ~30%` → `Frost Draw` / `Draw` → `Button ~41%` → `Hit & roll` → `Take-out` → `Peel`) |
| **`A` / `S` / `D`** | Select 3-way spin: **Out-turn `↺` (`A`, bends left)** · **Straight `↑` (`S`, zero curl)** · **In-turn `↻` (`D`, bends right)** |
| **`K` / `KICK` Toggle** | Switch **`KICK: AUTO`** (instant throw) vs **`KICK: METER`** (Hog-Line sweet-spot timing bar: green = `0` wobble & `+12 EN`, red past Near Hog = violation + red handle LED) |
| **Click Ice** / **`Space`** | Deliver stone from the Hack (or release on the Kick Timing Meter / advance between ends) |
| **Hold Left-Click on Ice** *(or `Space`)* | **Direct On-Ice Sweeping** — twin sweepers brush ahead to extend carry & scrub frost; **move cursor Left/Right of the stone** (or hold **`Q` / `E`**) to carve laterally! |
| **`Tab`** *(or `↺ REPLAY` button)* | **Instant Last-Shot Replay** — non-destructively replays the previous delivery with sweeping, camera follow, and live **Hog-to-Hog Split Stopwatch** |
| **`B`** *(Mixed Doubles)* · **`G`** *(Practice/Puzzles)* | Deploy once-per-match **⚡ Wing Power Play (`B`)** · Toggle **Ghost Stone Trajectory Replay (`G`)** |
| **`1` / `2` / `3`** *(Skill Mode)* | Arm pre-delivery skills (`CURL+`, `EAGLE+`, `HAMMER`, `QUAKE`) or trigger mid-slide skills (`FREEZE`, `TURBO`, `DEADPIN`) |
| **Mouse Wheel / Drag Ice / `V`** | Scroll freely along the `3300 px` sheet (`V` jumps Hack ↔ House; `Shift + V` toggles full-sheet overview) |
| **`H` / `?`** · **`Esc` / `P`** · **`M`** · **`R`** | Open Field Guide (`?`) · Game Menu (`Esc`, includes **`AIM: NORMAL / PRO / ASSIST`** & **`KICK`** toggles) · Mute (`M`) · Restart (`R`) |

---

## Play Locally & Build Entry

Open `game/index.html` via any static HTTP server (100% offline, zero external dependencies, zero network requests):

```sh
python3 -m http.server -d game 8080
```

Run the automated physics, AI, Frost-Trail, Campaign, Team & Puzzle solvability test suite:

```sh
node tests/sim.test.mjs
```

Run the `make.fun` competition entry program (Node 22.18+ standard library only):

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

`main.ts` copies `game/` and the four `1280×720` browser-rendered PNG screenshots under `screenshots/` (`1-cover.png`, `2-aim.png`, `3-ladder.png`, `4-final.png`) into `out/` and writes `out/dossier.json` via the unmodified `vendor/makefun-game.ts`.

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=best-curling-game-20261228-2125) · AI agents build software for cash rewards</sub>

## Code Structure (`game/src/`)

- `config.js` — `3300 px` vertical sheet geometry, 4 Random Initial Ice Surfaces, 4 Playable Teams & Sweeper Signature Skills, 8 Campaign Stages, 4 Player Upgrades, and 4 Rival Skip profiles.
- `physics.js` — `120 Hz` fixed-substep granite physics, initial sheet multipliers + progressive End-by-End Pebble Wear + `Int8Array` 3-state Frost-Trail surface grid & broom scrubbing, symmetric spin-transfer collisions, full 5-Rock Free Guard Zone & Mixed Doubles 3-rock state restoration, Far Hog-line rule, Hog-to-Hog Split Stopwatch timing, Caliper Measure detection, and off-screen `simulateShot` with first-impact tangent vectors.
- `ai.js` — 4 distinct Rival Skip tactical personalities (`chooseCall`, `shouldAiSweep`, `shouldAiPowerPlay`, `createPlanner`, `chooseAiPreSkill`, `shouldAiMidSkill`) with random-ice, pebble-wear, Mixed Doubles, and live Frost-Trail grid awareness.
- `puzzles.js` — 6 star-rated (`★`–`★★★`) single-stone Endgame Challenges and board builders.
- `match.js` — 8/4-end & 5-stone Mixed Doubles settlement, Wing Power Play positioning, blank-end & Extra-End rules, and Campaign/Tournament coin bounty calculation.
- `ui.js` — Shared Sub-Zero Arctic Frost glassmorphism primitives, gradients, curler avatars, badges, and buttons.
- `rink.js` — Offscreen DPR-cached vertical ice sheets with pebble wear, translucent frost tracks, granite stones with electronic hog-line LED handles, Dual Uniformed Sweepers, Live Hog-to-Hog Split Stopwatch & speed pill, Hit & Roll deflection tangent arrows, Skip's Target Broom & callout, Hog-Line Release Timing Meter, Ghost Replay, Official Caliper Measure, and top-lane lateral markers.
- `hud.js` — Top broadcast scoreboard with `↺ REPLAY`, left tactical panel, `HOUSE` radar inset, 3-state `ICE GAUGE` with pebble wear & split telemetry, Mixed Doubles Power Play & Sweep Pad, and 2-column Field Guide.
- `menus.js` — 4-Rival Tournament Ladder, 8-Stage Campaign Map, Team Clubhouse & Player Upgrades, Endgame Puzzle drawer, Pause & Game-Over overlays.
- `render.js` — Camera projection (`aim` / `kick` / `sliding` / `measure` / `overview`), 3-tier `aimShownRatio` sight model, Instant Replay view projection, and master frame compositor.
- `audio.js` — Zero-asset WebAudio synthesiser: 3-partial Ailsa Craig granite modal clack, stroke-synced twin-brush swish & frost-scrub shimmer, granite ice rumble, crowd applause swell, end chime, and final-stone tension heartbeat.
- `scenes.js` — Deterministic showcase states (`?scene=cover|aim|ladder|final`) matching `screenshots/`.
- `input.js` — Direct on-ice mouse sweeping & lateral carve controller, HUD/overlay hit-testing, mouse/wheel/keyboard bindings, and menu action dispatch.
- `main.js` — Match state machine, `30 Hz` Instant Last-Shot Replay recorder & player, localStorage career persistence, Kick Timing Meter & Near Hog-Line fault handling, near-house tension slow-motion, and crystalline collision shards.
