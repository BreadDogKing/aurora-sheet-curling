// Deterministic showcase scenes (?scene=cover|aim|ladder|final)
import { DEFAULT_ENDS, HACK, HOUSE, HOUSE_CAM_X } from "./config.js";
import { bakeFrostTrack, createIceGrid, makeStone, scoreEnd, simulateShot, stampIceDisc } from "./physics.js";

const curvePts = (x0, y0, cx, cy, x1, y1, n = 48) => Array.from({ length: n + 1 }, (_, i) => {
  const t = i / n, u = 1 - t;
  return { x: u * u * x0 + 2 * u * t * cx + t * t * x1, y: u * u * y0 + 2 * u * t * cy + t * t * y1 };
});
const es = (arr) => arr.map(([team, points]) => ({ team, points }));
const cam = (mode = "manual") => ({ x: HOUSE_CAM_X, targetX: HOUSE_CAM_X, mode, holdTimer: 0, overview: false });
const placed = (list) => list.map(([t, dx, y]) => { const x = HOUSE.x + dx, s = makeStone(t, x, y); s.angle = (x * 7 + y * 13) % 6.28; return s; });
const finish = (s) => { s.countingStone = scoreEnd(s.stones).counting[0]?.stone || null; return s; };

function addTracks(s, specs) {
  for (const [team, y0, cx, cy, dx1, y1] of specs) {
    const pts = curvePts(HACK.x + 36, y0, cx, cy, HOUSE.x + dx1, y1);
    s.frostTracks.push({ team, pts }); bakeFrostTrack(s.iceGrid, pts, team, 14);
  }
}

function baseState() {
  return {
    phase: "aim", screen: "game", paused: false, menuFocus: 0, menuDrawer: null,
    showGameOverMenu: false, showPuzzleDrawer: false, showHelp: false,
    mode: "ai", ruleset: "skill", aimAssist: "normal", releaseMode: "auto", iceType: "pebble", teamIndex: 0,
    coins: 185, lastCoinGain: 0, campaignStage: 3, campaignCleared: 3,
    upgrades: { sight: 1, carve: 2, brush: 1, spirit: 1 }, energy: [74, 62], armedSkill: null,
    skipBroom: null, lastGhost: null, showGhost: true, powerPlayUsed: [false, false], powerPlaySide: 0,
    caliper: null, kick: null, faultToast: null, totalEnds: DEFAULT_ENDS, rivalIndex: 3, unlockedRivals: 4,
    puzzleIndex: 0, puzzleStars: [3, 3, 2, 3, 2, 0], puzzleResult: null,
    stones: [], iceGrid: createIceGrid(), frostTracks: [],
    thrown: 0, turn: 0, hammer: 0, end: 6, score: [5, 4], endScores: es([[0, 2], [1, 1], [0, 1], [1, 2], [0, 2]]),
    aim: { angle: -0.023, power: 944, spin: 1 }, running: null, sweeping: false, sweepSide: 0, aiCall: null,
    camera: cam(), message: "", banner: null, countingStone: null, extraEnd: false, particles: [], muted: false, slowMo: 0,
  };
}

export function buildScene(name) {
  if (name === "club" || name === "campaign") return Object.assign(baseState(), { screen: "menu", menuDrawer: name });
  if (name === "ladder" || name === "menu") return Object.assign(baseState(), { screen: "menu", rivalIndex: 2, unlockedRivals: 3, totalEnds: 8, stones: [], endScores: [], score: [0, 0] });

  if (name === "aim") {
    const s = Object.assign(baseState(), {
      aimAssist: "assist", iceType: "pebble", upgrades: { sight: 2, carve: 0, brush: 0, spirit: 0 },
      rivalIndex: 2, end: 5, score: [3, 3], hammer: 0, thrown: 7, turn: 0, skipBroom: { x: HOUSE.x - 34, y: 358 },
      endScores: es([[0, 2], [1, 1], [0, 1], [1, 2]]),
      stones: placed([[1, -245, 386], [1, -285, 456], [1, 20, 400], [0, -48, 436], [1, 64, 318], [0, -195, 472], [0, 82, 412]]),
      aim: { angle: -0.0215, power: 917, spin: 1 },
      message: "Frost-Trail Boost & Skip Broom: borrow Kenji's left frost groove around the guard!",
    });
    const hw = simulateShot([], -0.044, 988, 1).path.map((p) => ({ x: p.x, y: p.y }));
    s.frostTracks.push({ team: 1, pts: hw }); bakeFrostTrack(s.iceGrid, hw, 1, 16);
    addTracks(s, [[0, 392, 2720, 515, -48, 436], [1, 364, 2740, 238, 20, 400], [0, 398, 2780, 488, 64, 318], [1, 370, 2660, 292, -285, 456]]);
    return finish(s);
  }

  if (name === "final" || name === "end") {
    const s = Object.assign(baseState(), {
      iceType: "swing", rivalIndex: 3, end: 8, score: [7, 6], hammer: 1, thrown: 16, phase: "matchOver",
      endScores: es([[0, 2], [1, 1], [1, 2], [0, 1], [1, 1], [0, 2], [1, 2], [0, 2]]),
      stones: placed([
        [0, -4, 372], [0, 18, 398], [1, -32, 404], [1, 44, 348], [0, -52, 338], [1, 62, 416], [0, -78, 432], [1, -96, 314],
        [0, -206, 384], [1, -182, 318], [0, -284, 442], [1, -258, 298], [0, -162, 470], [1, -324, 398], [0, -356, 332], [1, 108, 462],
      ]),
      banner: { title: "CHAMPIONSHIP WON — AURORA 7 : 6 VERA", sub: "End 8 hammer draw scores 2 · +286 COINS EARNED!", hint: "Tournament Crown Unlocked — click or press R for rematch" },
      message: "Grand Final won! Last-stone draw rode the frost trail for 2.", camera: cam("settle"),
    });
    addTracks(s, [[0, 362, 2760, 236, -4, 372], [1, 394, 2780, 520, -32, 404], [0, 398, 2710, 496, -52, 338], [1, 358, 2740, 254, 62, 416], [0, 370, 2680, 286, 18, 398], [1, 386, 2750, 474, 44, 348]]);
    return finish(s);
  }

  const s = Object.assign(baseState(), {
    iceType: "glaze", teamIndex: 1, rivalIndex: 3, end: 6, score: [5, 4], hammer: 0,
    endScores: es([[0, 2], [1, 1], [0, 3], [1, 1], [1, 2]]),
    stones: placed([[0, -18, 396], [1, 28, 398], [0, -48, 416], [1, 66, 332], [0, -76, 322], [1, -242, 388], [0, 44, 450], [1, -186, 302], [1, -276, 452]]),
  });
  addTracks(s, [[1, 360, 2760, 232, 28, 398], [0, 396, 2780, 522, -76, 322], [1, 392, 2720, 492, 66, 332], [0, 364, 2750, 258, -18, 396], [1, 372, 2660, 304, -276, 452], [0, 388, 2700, 476, 44, 450]]);
  const r = Object.assign(makeStone(0, HOUSE.x - 210, 348), { vx: 385, vy: 16, spin: 1, angle: 2.2, underfoot: "swept", scrubbedCells: 28 });
  r.trail = Array.from({ length: 88 }, (_, i) => { const f = i / 87; return { x: HACK.x + 24 + f * (r.x - HACK.x - 24), y: HACK.y - f * 34 + Math.sin(f * Math.PI) * 8, swept: f > 0.56, side: f > 0.56 ? 1 : 0, frost: f <= 0.56 }; });
  bakeFrostTrack(s.iceGrid, r.trail.slice(0, 50), 0, 13.5);
  for (let k = 50; k < r.trail.length; k++) stampIceDisc(s.iceGrid, r.trail[k].x, r.trail[k].y, 21, -1, true);
  stampIceDisc(s.iceGrid, r.x + 24, r.y + 8, 22, -1, true);
  s.particles = [[34, -4, 0.88, 0.4], [28, 18, 0.82, 1.3], [40, 8, 0.92, 2.1], [22, -12, 0.74, 0.9]].map(([dx, dy, life, rot]) => ({ x: r.x + dx, y: r.y + dy, vx: -40, vy: dy, life, shard: true, rot }));
  s.stones.push(r);
  return finish(Object.assign(s, { thrown: 9, running: r, phase: "sliding", sweeping: true, sweepSide: 1, slowMo: 0.4, camera: cam("follow"), message: "Mirror Glaze · Twin Glacier sweepers scrub Vera's frost track clean!" }));
}
