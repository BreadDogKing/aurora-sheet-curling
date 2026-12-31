// 6 Handcrafted Endgame Puzzles: one final hammer stone decides the match (1..3 Stars).
import { HACK, HOUSE } from "./config.js";
import { bakeFrostTrack, createIceGrid, distanceToButton, makeStone, scoreEnd } from "./physics.js";

function curveTrack(team, x0, y0, cx, cy, x1, y1, steps = 42) {
  const pts = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps, u = 1 - t;
    pts.push({ x: u * u * x0 + 2 * u * t * cx + t * t * x1, y: u * u * y0 + 2 * u * t * cy + t * t * y1 });
  }
  return { team, pts };
}

export const PUZZLES = [
  {
    id: 1, name: "1 · Frost Highway",
    goal: "Ride the left frost trail around Finn's guard to out-draw shot rock.",
    starHints: ["★ Win the end", "★★ Within 4-ft ring", "★★★ Pin the button"],
    rivalIndex: 0, score: [4, 4], aim: { angle: -0.023, power: 944, spin: 1 },
    stones: [[1, -260, 376], [1, 14, 396], [0, -68, 434]],
    tracks: [curveTrack(1, HACK.x + 40, 378, 1900, 322, HOUSE.x - 10, 374)],
    rate(stones) {
      const res = scoreEnd(stones);
      if (res.team !== 0) return { stars: 0, summary: "Short or wide — ride the left frost lane!" };
      const d = res.counting[0].dist;
      return { stars: d <= 24 ? 3 : d <= 58 ? 2 : 1, summary: `Scored ${res.points} (${(d / 95).toFixed(2)} m from pin)!` };
    },
  },
  {
    id: 2, name: "2 · Scrub the Trap",
    goal: "Rosa's fast frost chute blows draws out the back — SWEEP to scrub it and score 2!",
    starHints: ["★ Score 1", "★★ Score 2", "★★★ Score 2 & pin button"],
    rivalIndex: 1, score: [5, 6], aim: { angle: -0.018, power: 966, spin: 1 },
    stones: [[0, -34, 410], [1, 56, 344], [1, -230, 326]],
    tracks: [curveTrack(1, HACK.x + 40, 378, 1850, 355, HOUSE.x + 125, 378)],
    rate(stones) {
      const res = scoreEnd(stones);
      if (res.team !== 0) return { stars: 0, summary: "Flew too deep or missed — sweep to erase the fast frost!" };
      const d = res.counting[0].dist;
      return { stars: res.points >= 2 && d <= 28 ? 3 : res.points >= 2 ? 2 : 1, summary: `Scrubbed clean! Scored ${res.points}.` };
    },
  },
  {
    id: 3, name: "3 · Double Clear",
    goal: "Rosa sits two angled counters in the 4-foot. Hit the inside shoulder to clear both!",
    starHints: ["★ Score 1", "★★ Clear both red stones", "★★★ Score 2+"],
    rivalIndex: 1, score: [6, 6], aim: { angle: -0.002, power: 1095, spin: 0 },
    stones: [[1, -18, 372], [1, 13, 387], [0, 62, 324]],
    tracks: [curveTrack(0, HACK.x + 40, 378, 1800, 370, HOUSE.x - 18, 366)],
    rate(stones) {
      const res = scoreEnd(stones);
      const redIn = stones.filter((s) => s.live && s.team === 1 && distanceToButton(s) <= HOUSE.radii[0] + 17).length;
      if (res.team !== 0) return { stars: 0, summary: "Rival still holds shot rock — strike the inside shoulder!" };
      return { stars: res.points >= 2 ? 3 : redIn === 0 ? 2 : 1, summary: `Double clear! Scored ${res.points}.` };
    },
  },
  {
    id: 4, name: "4 · Fortress Port",
    goal: "Thread Kenji's 3-guard wall through the narrow right port to steal shot.",
    starHints: ["★ Score 1", "★★ Within 42 px", "★★★ Within 22 px"],
    rivalIndex: 2, score: [3, 3], aim: { angle: 0.030, power: 948, spin: -1 },
    stones: [[1, -310, 372], [1, -270, 316], [1, -245, 468], [1, 20, 360], [1, -44, 344]],
    tracks: [curveTrack(0, HACK.x + 40, 378, 1950, 426, HOUSE.x - 190, 412)],
    rate(stones) {
      const res = scoreEnd(stones);
      if (res.team !== 0) return { stars: 0, summary: "Clipped the guard wall or came up outside shot rock!" };
      const d = res.counting[0].dist;
      return { stars: d <= 22 ? 3 : d <= 42 ? 2 : 1, summary: `Threaded the needle — ${res.points} scored!` };
    },
  },
  {
    id: 5, name: "5 · Straight Runback",
    goal: "Button is walled off — use Straight Spin (S) to raise your centre stone onto the pin!",
    starHints: ["★ Score 1", "★★ Within 40 px", "★★★ Score 2"],
    rivalIndex: 2, score: [5, 5], aim: { angle: 0.003, power: 1082, spin: 0 },
    stones: [[0, -168, 378], [1, -230, 336], [1, -230, 420], [1, 26, 354], [0, -48, 418]],
    tracks: [curveTrack(0, HACK.x + 40, 378, 1600, 378, HOUSE.x - 175, 378)],
    rate(stones) {
      const res = scoreEnd(stones);
      if (res.team !== 0) return { stars: 0, summary: "Missed the nose raise — select Straight Spin (S)!" };
      const d = res.counting[0].dist;
      return { stars: res.points >= 2 ? 3 : d <= 40 ? 2 : 1, summary: `Textbook runback! Scored ${res.points}.` };
    },
  },
  {
    id: 6, name: "6 · Vera's Crown",
    goal: "Down 5:7 in End 8! Ride the frost trail to tap Vera's shot stone and score THREE!",
    starHints: ["★ Score 2 (force tie)", "★★ Score 3 (win!)", "★★★ Score 3 & pin ≤ 26 px"],
    rivalIndex: 3, score: [5, 7], aim: { angle: 0.029, power: 992, spin: -1 },
    stones: [[1, 18, 378], [0, -32, 348], [0, -36, 410], [1, 86, 430], [1, -275, 374], [0, -225, 316]],
    tracks: [curveTrack(1, HACK.x + 40, 378, 1920, 326, HOUSE.x + 8, 376)],
    rate(stones) {
      const res = scoreEnd(stones);
      if (res.team !== 0 || res.points < 2) return { stars: 0, summary: `Scored ${res.team === 0 ? res.points : 0} — need 2 to tie or 3 to win!` };
      const d = res.counting[0].dist;
      return {
        stars: res.points >= 3 && d <= 26 ? 3 : res.points >= 3 ? 2 : 1,
        summary: res.points >= 3 ? "CHAMPIONSHIP THREE! Victory 8 : 7!" : "Scored 2 to tie 7 : 7 — tap Vera's stone deeper for 3 stars!",
      };
    },
  },
];

export function buildPuzzleState(index) {
  const p = PUZZLES[Math.max(0, Math.min(PUZZLES.length - 1, index))];
  const iceGrid = createIceGrid();
  const frostTracks = (p.tracks || []).map((tr) => ({ team: tr.team, pts: tr.pts.map((q) => ({ ...q })) }));
  for (const tr of frostTracks) bakeFrostTrack(iceGrid, tr.pts, tr.team, 14);
  const stones = p.stones.map(([team, dx, y]) => {
    const st = makeStone(team, HOUSE.x + dx, y);
    st.angle = ((HOUSE.x + dx) * 7 + y * 13) % 6.28;
    return st;
  });
  return { puzzle: p, stones, iceGrid, frostTracks, aim: { ...p.aim }, rivalIndex: p.rivalIndex, score: [...p.score] };
}
