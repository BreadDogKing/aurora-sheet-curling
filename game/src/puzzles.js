// 6 Handcrafted Endgame Puzzles: one final hammer stone decides the match (1..3 Stars).
import { HACK, HOUSE } from "./config.js";
import { bakeFrostTrack, createIceGrid, distanceToButton, makeStone, scoreEnd } from "./physics.js";

const trk = (team, y0, cx, cy, dx1, y1, n = 42) => ({
  team, pts: Array.from({ length: n + 1 }, (_, i) => {
    const t = i / n, u = 1 - t;
    return { x: u * u * (HACK.x + 40) + 2 * u * t * cx + t * t * (HOUSE.x + dx1), y: u * u * y0 + 2 * u * t * cy + t * t * y1 };
  }),
});
const mkP = (id, name, goal, starHints, rivalIndex, score, aim, stones, tracks, fn) => ({
  id, name, goal, starHints, rivalIndex, score, aim, stones, tracks,
  rate(st) { const r = scoreEnd(st); return fn(r, r.counting[0]?.dist ?? 999, st); },
});

export const PUZZLES = [
  mkP(1, "1 · Frost Highway", "Ride the left frost trail around Finn's guard to out-draw shot rock.",
    ["★ Win the end", "★★ Within 4-ft ring", "★★★ Pin the button"], 0, [4, 4], { angle: -0.023, power: 944, spin: 1 },
    [[1, -260, 376], [1, 14, 396], [0, -68, 434]], [trk(1, 378, 1900, 322, -10, 374)],
    (r, d) => r.team !== 0 ? { stars: 0, summary: "Short or wide — ride the left frost lane!" } : { stars: d <= 24 ? 3 : d <= 58 ? 2 : 1, summary: `Scored ${r.points} (${(d / 95).toFixed(2)} m from pin)!` }),
  mkP(2, "2 · Scrub the Trap", "Rosa's fast frost chute blows draws out the back — SWEEP to scrub it and score 2!",
    ["★ Score 1", "★★ Score 2", "★★★ Score 2 & pin button"], 1, [5, 6], { angle: -0.018, power: 966, spin: 1 },
    [[0, -34, 410], [1, 56, 344], [1, -230, 326]], [trk(1, 378, 1850, 355, 125, 378)],
    (r, d) => r.team !== 0 ? { stars: 0, summary: "Flew too deep — sweep to erase the fast frost!" } : { stars: r.points >= 2 && d <= 28 ? 3 : r.points >= 2 ? 2 : 1, summary: `Scrubbed clean! Scored ${r.points}.` }),
  mkP(3, "3 · Double Clear", "Rosa sits two angled counters in the 4-foot. Hit the inside shoulder to clear both!",
    ["★ Score 1", "★★ Clear both red stones", "★★★ Score 2+"], 1, [6, 6], { angle: -0.002, power: 1095, spin: 0 },
    [[1, -18, 372], [1, 13, 387], [0, 62, 324]], [trk(0, 378, 1800, 370, -18, 366)],
    (r, _d, st) => r.team !== 0 ? { stars: 0, summary: "Rival holds shot — strike the inside shoulder!" }
      : { stars: r.points >= 2 ? 3 : st.every((s) => !s.live || s.team !== 1 || distanceToButton(s) > HOUSE.radii[0] + 17) ? 2 : 1, summary: `Double clear! Scored ${r.points}.` }),
  mkP(4, "4 · Fortress Port", "Thread Kenji's 3-guard wall through the narrow right port to steal shot.",
    ["★ Score 1", "★★ Within 42 px", "★★★ Within 22 px"], 2, [3, 3], { angle: 0.03, power: 948, spin: -1 },
    [[1, -310, 372], [1, -270, 316], [1, -245, 468], [1, 20, 360], [1, -44, 344]], [trk(0, 378, 1950, 426, -190, 412)],
    (r, d) => r.team !== 0 ? { stars: 0, summary: "Clipped the guard wall or came up wide!" } : { stars: d <= 22 ? 3 : d <= 42 ? 2 : 1, summary: `Threaded the needle — ${r.points} scored!` }),
  mkP(5, "5 · Straight Runback", "Button is walled off — use Straight Spin (S) to raise your centre stone onto the pin!",
    ["★ Score 1", "★★ Within 40 px", "★★★ Score 2"], 2, [5, 5], { angle: 0.003, power: 1082, spin: 0 },
    [[0, -168, 378], [1, -230, 336], [1, -230, 420], [1, 26, 354], [0, -48, 418]], [trk(0, 378, 1600, 378, -175, 378)],
    (r, d) => r.team !== 0 ? { stars: 0, summary: "Missed the nose raise — select Straight Spin (S)!" } : { stars: r.points >= 2 ? 3 : d <= 40 ? 2 : 1, summary: `Textbook runback! Scored ${r.points}.` }),
  mkP(6, "6 · Vera's Crown", "Down 5:7 in End 8! Ride the frost trail to tap Vera's shot stone and score THREE!",
    ["★ Score 2 (tie)", "★★ Score 3 (win!)", "★★★ Score 3 & pin ≤ 26 px"], 3, [5, 7], { angle: 0.029, power: 992, spin: -1 },
    [[1, 18, 378], [0, -32, 348], [0, -36, 410], [1, 86, 430], [1, -275, 374], [0, -225, 316]], [trk(1, 378, 1920, 326, 8, 376)],
    (r, d) => r.team !== 0 || r.points < 2 ? { stars: 0, summary: `Scored ${r.team === 0 ? r.points : 0} — need 2 to tie or 3 to win!` }
      : { stars: r.points >= 3 && d <= 26 ? 3 : r.points >= 3 ? 2 : 1, summary: r.points >= 3 ? "CHAMPIONSHIP THREE! Victory 8 : 7!" : "Tied 7 : 7 — tap deeper for 3 stars!" }),
];

export function buildPuzzleState(index) {
  const p = PUZZLES[Math.max(0, Math.min(PUZZLES.length - 1, index))], iceGrid = createIceGrid();
  const frostTracks = (p.tracks || []).map((t) => ({ team: t.team, pts: t.pts.map((q) => ({ ...q })) }));
  for (const tr of frostTracks) bakeFrostTrack(iceGrid, tr.pts, tr.team, 14);
  const stones = p.stones.map(([t, dx, y]) => { const s = makeStone(t, HOUSE.x + dx, y); s.angle = ((HOUSE.x + dx) * 7 + y * 13) % 6.28; return s; });
  return { puzzle: p, stones, iceGrid, frostTracks, aim: { ...p.aim }, rivalIndex: p.rivalIndex, score: [...p.score] };
}
