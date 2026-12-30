// The EMBER skip: reads the house, picks a call, and delivers with human error.
import { HOUSE, POWER_MAX, POWER_MIN, } from "./config.js";
import { distanceToButton, inFreeGuardZone, inHouse, scoreEnd, simulateShot } from "./physics.js";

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
// The skip thinks about the hammer: without it, guard early and steal;
// with it, keep the house open and score with the last stone.
export function chooseCall(state) {
  const { stones, thrown } = state;
  const aiTeam = 1;
  const playerBest = bestStoneOf(stones, 0);
  const aiBest = bestStoneOf(stones, aiTeam);
  const aiHasHammer = state.hammer === aiTeam;
  const stonesLeft = 16 - thrown;
  // Any player stone counting in the full house (12-foot ring included)
  // that beats ours is a take-out candidate — unless the free guard zone
  // still protects the only target, or it is early and we can out-draw it.
  const playerCounting = playerBest && inHouse(playerBest)
    && (!aiBest || distanceToButton(playerBest) < distanceToButton(aiBest));
  if (playerCounting && stonesLeft <= 6) {
    return { kind: "takeout", target: playerBest, label: "Take-out" };
  }
  if (playerCounting && distanceToButton(playerBest) < HOUSE.radii[2]) {
    return { kind: "takeout", target: playerBest, label: "Take-out" };
  }
  // Lying shot stone late: protect it with a guard in front.
  if (aiBest && inHouse(aiBest) && distanceToButton(aiBest) < HOUSE.radii[2]
      && (!playerBest || distanceToButton(aiBest) < distanceToButton(playerBest))
      && stonesLeft <= 4) {
    return { kind: "guard", target: { x: HOUSE.x - 215, y: HOUSE.y + (aiBest.y > HOUSE.y ? -40 : 40) }, label: "Guard" };
  }
  // No hammer: centre guard early, then draw behind it to steal.
  if (!aiHasHammer && thrown <= 4 && !stones.some((s) => s.live && s.team === aiTeam && inFreeGuardZone(s))) {
    return { kind: "guard", target: { x: HOUSE.x - 225, y: HOUSE.y }, label: "Centre guard" };
  }
  // Draw to the button, shading to the open side of the house.
  const side = stones.length % 2 === 0 ? -1 : 1;
  return { kind: "draw", target: { x: HOUSE.x + 6, y: HOUSE.y + side * 22 }, label: "Draw" };
}

// Value of a simulated position for EMBER: net counting stones dominate,
// then shot-stone distance, then guards that shelter our counting stones.
function positionValue(stones) {
  const result = scoreEnd(stones);
  let value = 0;
  if (result.team === 1) value += result.points * 1000;
  if (result.team === 0) value -= result.points * 1000;
  const aiBest = bestStoneOf(stones, 1);
  const playerBest = bestStoneOf(stones, 0);
  if (aiBest) value -= Math.min(distanceToButton(aiBest), 400) * 0.9;
  if (playerBest) value += Math.min(distanceToButton(playerBest), 400) * 0.55;
  for (const s of stones) {
    if (!s.live) continue;
    if (s.team === 1 && inFreeGuardZone(s)) value += 45;
    if (s.team === 0 && inFreeGuardZone(s)) value -= 30;
  }
  return value;
}

// Search angle/power/spin by simulation, then add a skip's imperfect release.
//
// The search is a generator that yields after every simulated candidate, so
// the caller can chunk it across animation frames (createPlanner) instead of
// stalling the main thread in one ~0.2s block while the skip "thinks".
// Chunked and synchronous runs evaluate the identical candidate order, so
// they return the identical plan for the same random source.
function* searchCandidates(state, call, baseValue) {
  let best = null;
  // Coarse-to-fine: a full grid froze the tab for ~1.6s; two passes (coarse
  // sweep, then refine around the winner) land the same quality far cheaper.
  const passes = [
    { angles: range(-7, 7, 1.75), powers: range(POWER_MIN + 40, POWER_MAX, 22), spins: [-1, 1] },
    null, // filled from the coarse winner below
  ];
  for (const pass of passes) {
    const grid = pass ?? {
      angles: range(best.angleDeg - 1.75, best.angleDeg + 1.75, 0.44),
      powers: range(best.power - 22, best.power + 22, 5.5),
      spins: [best.spin],
    };
    for (const spin of grid.spins) {
      for (const angleDeg of grid.angles) {
        for (const power of grid.powers) {
          const angle = angleDeg * Math.PI / 180;
          const sim = simulateShot(state.stones, angle, power, spin);
          let cost;
          if (call.kind === "takeout") {
            // Judge the whole resulting position, not just whether the
            // target moved: knocking them onto the button is a failure.
            const targetGone = !sim.stones.some((s) => s.team === 0
              && Math.hypot(s.x - call.target.x, s.y - call.target.y) < 30 && s.live);
            cost = (targetGone ? 0 : 900) - (positionValue(sim.stones) - baseValue)
              + (sim.live ? 0 : 200);
          } else {
            cost = Math.hypot(sim.end.x - call.target.x, sim.end.y - call.target.y)
              + (sim.live ? 0 : 700)
              - Math.max(0, positionValue(sim.stones) - baseValue) * 0.25;
          }
          if (!best || cost < best.cost) best = { angle, angleDeg, power, spin, cost };
          yield best;
        }
      }
    }
  }
  return best;
}

// A frame-chunkable planner: step(budgetMs) advances the search for at most
// roughly that long (always at least one candidate, so it cannot livelock),
// step(Infinity) finishes it. `evaluated` counts candidates tried so far.
export function createPlanner(state, random, errorScale = 1) {
  const call = chooseCall(state);
  const search = searchCandidates(state, call, positionValue(state.stones));
  const planner = {
    done: false,
    evaluated: 0,
    plan: null,
    label: call.label,
    step(budgetMs = 4) {
      if (planner.done) return planner;
      const deadline = Date.now() + budgetMs;
      let result;
      do {
        result = search.next();
        if (!result.done) planner.evaluated += 1;
      } while (!result.done && Date.now() < deadline);
      if (result.done) {
        const best = result.value;
        const wobble = () => (random() + random() + random() - 1.5) / 1.5;
        planner.plan = {
          label: call.label,
          angle: best.angle + wobble() * 0.009 * errorScale,
          power: best.power * (1 + wobble() * 0.03 * errorScale),
          spin: best.spin,
        };
        planner.done = true;
      }
      return planner;
    },
  };
  return planner;
}

// Synchronous convenience wrapper (tests, tooling): same plan, one call.
export function planDelivery(state, random, errorScale = 1) {
  return createPlanner(state, random, errorScale).step(Infinity).plan;
}

export function endSummary(stones) {
  const result = scoreEnd(stones);
  if (result.team === -1) return "Blank end — no score, hammer stays.";
  const name = result.team === 0 ? "AURORA" : "EMBER";
  return `${name} scores ${result.points}.`;
}

