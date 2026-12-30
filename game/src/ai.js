// The EMBER skip: reads the house, picks a call, and delivers with human error.
import { HOUSE } from "./config.js";
import { distanceToButton, scoreEnd, simulateShot } from "./physics.js";

function bestStoneOf(stones, team) {
  const mine = stones.filter((s) => s.live && s.team === team);
  if (!mine.length) return null;
  return mine.reduce((a, b) => (distanceToButton(a) < distanceToButton(b) ? a : b));
}

function range(lo, hi, step) {
  const out = [];
  for (let v = lo; v <= hi + 1e-9; v += step) out.push(v);
  return out;
}

// Choose between draw, guard and take-out from the state of the end.
export function chooseCall(state) {
  const { stones, thrown } = state;
  const aiTeam = 1;
  const playerBest = bestStoneOf(stones, 0);
  const aiBest = bestStoneOf(stones, aiTeam);
  const lastStone = thrown === 15;
  const playerCounting = playerBest && distanceToButton(playerBest) < HOUSE.radii[1];
  if (playerCounting && (!aiBest || distanceToButton(playerBest) < distanceToButton(aiBest))) {
    return { kind: "takeout", target: playerBest, label: "Take-out" };
  }
  if (lastStone && aiBest && distanceToButton(aiBest) < HOUSE.radii[2]) {
    return { kind: "guard", target: { x: HOUSE.x - 210, y: HOUSE.y + (aiBest.y > HOUSE.y ? -46 : 46) }, label: "Guard" };
  }
  const side = stones.length % 2 === 0 ? -1 : 1;
  return { kind: "draw", target: { x: HOUSE.x + 14, y: HOUSE.y + side * 34 }, label: "Draw" };
}

// Search angle/power/spin by simulation, then add a skip's imperfect release.
export function planDelivery(state, random, errorScale = 1) {
  const call = chooseCall(state);
  let best = null;
  // Coarse-to-fine search: a full grid froze the tab for ~1.6s; two passes
  // (coarse sweep, then refine around the winner) land in ~0.2s.
  const passes = [
    { angles: range(-7, 7, 1.4), powers: range(205, 430, 18) },
    null, // filled from the coarse winner below
  ];
  for (const pass of passes) {
    const grid = pass ?? {
      angles: range(best.angleDeg - 1.4, best.angleDeg + 1.4, 0.35),
      powers: range(best.power - 18, best.power + 18, 4.5),
    };
    for (const spin of pass ? [-1, 1] : [best.spin]) {
      for (const angleDeg of grid.angles) {
        for (const power of grid.powers) {
        const angle = angleDeg * Math.PI / 180;
        const sim = simulateShot(state.stones, angle, power, spin);
        let cost;
        if (call.kind === "takeout") {
          const targetGone = !sim.stones.some((s) => s.team === 0
            && Math.hypot(s.x - call.target.x, s.y - call.target.y) < 30 && s.live);
          const shooterNear = Math.hypot(sim.end.x - HOUSE.x, sim.end.y - HOUSE.y);
          cost = (targetGone ? 0 : 900) + shooterNear * 0.7 + (sim.live ? 0 : 260);
        } else {
          cost = Math.hypot(sim.end.x - call.target.x, sim.end.y - call.target.y)
            + (sim.live ? 0 : 700);
        }
          if (!best || cost < best.cost) best = { angle, angleDeg, power, spin, cost };
        }
      }
    }
  }
  const wobble = () => (random() + random() + random() - 1.5) / 1.5;
  return {
    label: call.label,
    angle: best.angle + wobble() * 0.009 * errorScale,
    power: best.power * (1 + wobble() * 0.03 * errorScale),
    spin: best.spin,
  };
}

export function endSummary(stones) {
  const result = scoreEnd(stones);
  if (result.team === -1) return "Blank end — no score, hammer stays.";
  const name = result.team === 0 ? "AURORA" : "EMBER";
  return `${name} scores ${result.points}.`;
}
