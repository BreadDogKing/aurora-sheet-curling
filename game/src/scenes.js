// Deterministic showcase scenes (?scene=cover|aim|ladder|final)
import { DEFAULT_ENDS, HACK, HOUSE, HOUSE_CAM_X } from "./config.js";
import { bakeFrostTrack, createIceGrid, makeStone, scoreEnd, simulateShot, stampIceDisc } from "./physics.js";

function curvePts(x0, y0, cx, cy, x1, y1, steps = 48) {
  const pts = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps, u = 1 - t;
    pts.push({ x: u * u * x0 + 2 * u * t * cx + t * t * x1, y: u * u * y0 + 2 * u * t * cy + t * t * y1 });
  }
  return pts;
}

function baseState() {
  return {
    phase: "aim", screen: "game", paused: false, menuFocus: 0, menuDrawer: null,
    showGameOverMenu: false, showPuzzleDrawer: false, showHelp: false,
    mode: "ai", ruleset: "skill", aimAssist: "normal", iceType: "pebble", teamIndex: 0,
    coins: 185, lastCoinGain: 0, campaignStage: 3, campaignCleared: 3,
    upgrades: { sight: 1, carve: 2, brush: 1, spirit: 1 },
    energy: [74, 62], armedSkill: null,
    totalEnds: DEFAULT_ENDS, rivalIndex: 3, unlockedRivals: 4,
    puzzleIndex: 0, puzzleStars: [3, 3, 2, 3, 2, 0], puzzleResult: null,
    stones: [], iceGrid: createIceGrid(), frostTracks: [],
    thrown: 0, turn: 0, hammer: 0, end: 6, score: [5, 4],
    endScores: [{ team: 0, points: 2 }, { team: 1, points: 1 }, { team: 0, points: 1 }, { team: 1, points: 2 }, { team: 0, points: 2 }],
    aim: { angle: -0.023, power: 944, spin: 1 },
    running: null, sweeping: false, sweepSide: 0, aiCall: null,
    camera: { x: HOUSE_CAM_X, targetX: HOUSE_CAM_X, mode: "manual", holdTimer: 0, overview: false },
    message: "", banner: null, countingStone: null, aiTimer: 0, breakTimer: 0,
    extraEnd: false, particles: [], confirmRestartUntil: 0, muted: false, slowMo: 0,
  };
}

function placed(list) {
  return list.map(([team, dx, y]) => {
    const x = HOUSE.x + dx, stone = makeStone(team, x, y);
    stone.angle = (x * 7 + y * 13) % 6.28;
    return stone;
  });
}

function addTracks(state, specs) {
  for (const [team, x0, y0, cx, cy, x1, y1] of specs) {
    const pts = curvePts(x0, y0, cx, cy, x1, y1);
    state.frostTracks.push({ team, pts });
    bakeFrostTrack(state.iceGrid, pts, team, 14);
  }
}

function finish(state) {
  const result = scoreEnd(state.stones);
  state.countingStone = result.counting.length ? result.counting[0].stone : null;
  return state;
}

export function buildScene(name) {
  if (name === "club" || name === "campaign") {
    return Object.assign(baseState(), { screen: "menu", menuDrawer: name });
  }
  if (name === "ladder" || name === "menu") {
    return Object.assign(baseState(), {
      screen: "menu", rivalIndex: 2, unlockedRivals: 3, totalEnds: 8, stones: [], endScores: [], score: [0, 0],
    });
  }

  if (name === "aim") {
    const state = Object.assign(baseState(), {
      aimAssist: "assist", iceType: "pebble", upgrades: { sight: 2, carve: 0, brush: 0, spirit: 0 },
      rivalIndex: 2, end: 5, score: [3, 3], hammer: 0, thrown: 7, turn: 0, phase: "aim",
      endScores: [{ team: 0, points: 2 }, { team: 1, points: 1 }, { team: 0, points: 1 }, { team: 1, points: 2 }],
      stones: placed([[1, -245, 386], [1, -285, 456], [1, 20, 400], [0, -48, 436], [1, 64, 318], [0, -195, 472], [0, 82, 412]]),
      aim: { angle: -0.0215, power: 917, spin: 1 },
      camera: { x: HOUSE_CAM_X, targetX: HOUSE_CAM_X, mode: "manual", holdTimer: 0, overview: false },
      message: "Frost-Trail Boost: borrow Kenji's left frost groove to curl around the guard!",
    });
    const highway = simulateShot([], -0.044, 988, 1).path.map((p) => ({ x: p.x, y: p.y }));
    state.frostTracks.push({ team: 1, pts: highway });
    bakeFrostTrack(state.iceGrid, highway, 1, 16);
    addTracks(state, [
      [0, HACK.x + 36, 392, 2720, 515, HOUSE.x - 48, 436],
      [1, HACK.x + 36, 364, 2740, 238, HOUSE.x + 20, 400],
      [0, HACK.x + 36, 398, 2780, 488, HOUSE.x + 64, 318],
      [1, HACK.x + 36, 370, 2660, 292, HOUSE.x - 285, 456],
    ]);
    return finish(state);
  }

  if (name === "final" || name === "end") {
    const state = Object.assign(baseState(), {
      iceType: "swing", rivalIndex: 3, end: 8, score: [7, 6], hammer: 1, thrown: 16, phase: "matchOver",
      endScores: [
        { team: 0, points: 2 }, { team: 1, points: 1 }, { team: 1, points: 2 }, { team: 0, points: 1 },
        { team: 1, points: 1 }, { team: 0, points: 2 }, { team: 1, points: 2 }, { team: 0, points: 2 },
      ],
      stones: placed([
        [0, -4, 372], [0, 18, 398], [1, -32, 404], [1, 44, 348],
        [0, -52, 338], [1, 62, 416], [0, -78, 432], [1, -96, 314],
        [0, -206, 384], [1, -182, 318], [0, -284, 442], [1, -258, 298],
        [0, -162, 470], [1, -324, 398], [0, -356, 332], [1, 108, 462],
      ]),
      banner: {
        title: "CHAMPIONSHIP WON — AURORA 7 : 6 VERA",
        sub: "End 8 hammer draw scores 2 · +286 COINS EARNED!",
        hint: "Tournament Crown Unlocked — click or press R for rematch",
      },
      message: "Grand Final won! Last-stone draw rode the frost trail for 2.",
      camera: { x: HOUSE_CAM_X, targetX: HOUSE_CAM_X, mode: "settle", holdTimer: 0, overview: false },
    });
    addTracks(state, [
      [0, HACK.x + 36, 362, 2760, 236, HOUSE.x - 4, 372],
      [1, HACK.x + 36, 394, 2780, 520, HOUSE.x - 32, 404],
      [0, HACK.x + 36, 398, 2710, 496, HOUSE.x - 52, 338],
      [1, HACK.x + 36, 358, 2740, 254, HOUSE.x + 62, 416],
      [0, HACK.x + 36, 370, 2680, 286, HOUSE.x + 18, 398],
      [1, HACK.x + 36, 386, 2750, 474, HOUSE.x + 44, 348],
    ]);
    return finish(state);
  }

  const state = Object.assign(baseState(), {
    iceType: "glaze", teamIndex: 1, rivalIndex: 3, end: 6, score: [5, 4], hammer: 0,
    endScores: [{ team: 0, points: 2 }, { team: 1, points: 1 }, { team: 0, points: 3 }, { team: 1, points: 1 }, { team: 1, points: 2 }],
    stones: placed([[0, -18, 396], [1, 28, 398], [0, -48, 416], [1, 66, 332], [0, -76, 322], [1, -242, 388], [0, 44, 450], [1, -186, 302], [1, -276, 452]]),
  });
  addTracks(state, [
    [1, HACK.x + 36, 360, 2760, 232, HOUSE.x + 28, 398],
    [0, HACK.x + 36, 396, 2780, 522, HOUSE.x - 76, 322],
    [1, HACK.x + 36, 392, 2720, 492, HOUSE.x + 66, 332],
    [0, HACK.x + 36, 364, 2750, 258, HOUSE.x - 18, 396],
    [1, HACK.x + 36, 372, 2660, 304, HOUSE.x - 276, 452],
    [0, HACK.x + 36, 388, 2700, 476, HOUSE.x + 44, 450],
  ]);

  const runner = Object.assign(makeStone(0, HOUSE.x - 210, 348), {
    vx: 385, vy: 16, spin: 1, angle: 2.2, underfoot: "swept", scrubbedCells: 28,
  });
  runner.trail = Array.from({ length: 88 }, (_, i) => {
    const frac = i / 87;
    return {
      x: HACK.x + 24 + frac * (runner.x - HACK.x - 24),
      y: HACK.y - frac * 34 + Math.sin(frac * Math.PI) * 8,
      swept: frac > 0.56, side: frac > 0.56 ? 1 : 0, frost: frac <= 0.56,
    };
  });
  bakeFrostTrack(state.iceGrid, runner.trail.slice(0, 50), 0, 13.5);
  for (let k = 50; k < runner.trail.length; k++) stampIceDisc(state.iceGrid, runner.trail[k].x, runner.trail[k].y, 21, -1, true);
  stampIceDisc(state.iceGrid, runner.x + 24, runner.y + 8, 22, -1, true);

  state.particles = [
    { x: runner.x + 34, y: runner.y - 4, vx: -40, vy: -22, life: 0.88, shard: true, rot: 0.4 },
    { x: runner.x + 28, y: runner.y + 18, vx: -35, vy: 28, life: 0.82, shard: true, rot: 1.3 },
    { x: runner.x + 40, y: runner.y + 8, vx: -50, vy: 12, life: 0.92, shard: true, rot: 2.1 },
    { x: runner.x + 22, y: runner.y - 12, vx: -30, vy: -18, life: 0.74, shard: true, rot: 0.9 },
  ];
  state.stones.push(runner);
  Object.assign(state, {
    thrown: 9, running: runner, phase: "sliding", sweeping: true, sweepSide: 1, slowMo: 0.4,
    camera: { x: HOUSE_CAM_X, targetX: HOUSE_CAM_X, mode: "follow", holdTimer: 0, overview: false },
    message: "Mirror Glaze sheet · Glacier sweeper scrubs Vera's frost track clean!",
  });
  return finish(state);
}
