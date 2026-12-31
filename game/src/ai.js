// 4 Rival Skip AI Personalities (Finn, Rosa, Kenji, Vera), Pebble Wear, Mixed Doubles & Skills.
import { HOG_LINE_X, HOUSE, ICE_FRICTION, POWER_MAX as PMAX, RIVALS, iceInfo, teamInfo } from "./config.js";
import { distanceToButton as dBtn, inFreeGuardZone as inFgz, inHouse, pebbleWearOf, scoreEnd, simulateShot, speedOf } from "./physics.js";

export function shouldAiPowerPlay(s) {
  if (s.mode !== "doubles" || s.hammer !== 1 || s.powerPlayUsed?.[1]) return 0;
  return (s.end || 1) >= Math.max(2, (s.totalEnds || 4) - 1) && (s.score?.[1] || 0) <= (s.score?.[0] || 0) ? ((s.end || 1) % 2 ? 1 : -1) : 0;
}

export function chooseCall(st, ri = st.rivalIndex ?? 1) {
  const { stones, thrown = 0 } = st, pB = bestOf(stones, 0), aB = bestOf(stones, 1), dbl = st.mode === "doubles", cap = dbl ? 3 : 5, left = (dbl ? 10 : 16) - thrown, noKO = dbl && thrown < 3;
  const aiG = stones.filter((s) => s.live && s.team === 1 && inFgz(s)), pH = stones.filter((s) => !s.team && inHouse(s)).sort((a, b) => dBtn(a) - dBtn(b));
  const pC = pB && inHouse(pB) && (!aB || dBtn(pB) < dBtn(aB)), side = stones.length % 2 ? 1 : -1, call = (kind, x, y, label, heavy = false) => ({ kind, target: { x, y }, label, heavy });

  if (!ri) return left > 4 && aiG.length < 3 ? call("guard", HOUSE.x - 320, HOUSE.y + (aiG.length - 1) * 52, "Guard") : call("draw", HOUSE.x - 24, HOUSE.y + side * 42, "Front draw");
  if (ri === 1) {
    if (pH.length && !noKO) return call("takeout", pH[0].x, pH[0].y, "Power take-out", true);
    const exp = thrown >= cap && stones.find((s) => s.live && !s.team && inFgz(s));
    return exp && left >= 4 ? call("takeout", exp.x, exp.y, "Peel guard", true) : call("draw", HOUSE.x + 8, HOUSE.y + side * 16, "Power draw");
  }
  if (ri === 2) {
    if (aiG.length < 3 && left >= 6) return call("guard", HOUSE.x - 350 + aiG.length * 38, HOUSE.y + [0, -54, 54][aiG.length % 3], aiG.length ? "Wing guard" : "Centre fortress");
    if (pC && dBtn(pB) < HOUSE.radii[2] && left <= 4 && !noKO) return call("takeout", pB.x, pB.y, "Counter take-out");
    const g = aiG[0]; return call("draw", HOUSE.x - 6, g ? g.y + (g.y >= HOUSE.y ? -8 : 8) : HOUSE.y + side * 18, "Come-around draw");
  }
  if (st.hammer !== 1) {
    if (thrown <= cap && aiG.length < 2) return call("guard", HOUSE.x - 335, HOUSE.y + (!aiG.length ? 0 : pB ? (pB.y > HOUSE.y ? 44 : -44) : 40), "Steal guard");
    if (aB && inHouse(aB) && !pC && left <= 5 && aiG.length < 2) return call("guard", HOUSE.x - 315, aB.y, "Block port");
  }
  if (pC && (left <= 6 || dBtn(pB) < HOUSE.radii[2]) && !noKO) return call("takeout", pB.x, pB.y, "Take-out");
  if (aB && inHouse(aB) && dBtn(aB) < HOUSE.radii[2] && !pC && left <= 4) return call("guard", HOUSE.x - 320, aB.y, "Protect shot");
  return pB && inHouse(pB) && dBtn(pB) < 42 ? call("draw", pB.x - 32, pB.y, "Freeze draw") : call("draw", HOUSE.x + 2, HOUSE.y + side * 14, "Button draw");
}

export function shouldAiSweep(stone, aiCall, idx = 1, iceMult = 1) {
  if (!stone?.live || stone.hitLiveStone || !aiCall || !idx || speedOf(stone) <= 90) return false;
  const stopX = stone.x + (stone.vx * stone.vx) / (2 * ICE_FRICTION * iceMult), tx = aiCall.targetX ?? HOUSE.x;
  return aiCall.kind === "guard" ? stone.x < HOG_LINE_X - 40 && stopX < HOG_LINE_X + 40
    : aiCall.kind === "draw" && ((idx === 3 && stone.frostLoad > 0.45 && stopX > tx + 65) || (stone.x < tx - 200 && stopX < tx - 55));
}

export function createPlanner(st, random, errorScale = null) {
  const idx = st.rivalIndex ?? 1, scale = errorScale ?? (RIVALS[idx] || RIVALS[1]).errorScale;
  const call = chooseCall(st, idx), search = searchCandidates(st, call, posVal(st.stones, idx), idx);
  const pl = {
    done: false, evaluated: 0, plan: null, label: call.label, kind: call.kind, targetX: call.target.x,
    step(ms = 4) {
      if (pl.done) return pl;
      const end = Date.now() + ms; let r;
      do { r = search.next(); if (!r.done) pl.evaluated++; } while (!r.done && Date.now() < end);
      if (r.done) {
        const b = r.value, wob = () => (random() + random() + random() - 1.5) / 1.5;
        pl.plan = { label: call.label, kind: call.kind, targetX: call.target.x, angle: b.angle + wob() * 0.0045 * scale, power: Math.max(790, Math.min(PMAX, b.power * (1 + wob() * 0.018 * scale))), spin: b.spin };
        pl.done = true;
      }
      return pl;
    },
  };
  return pl;
}

export const planDelivery = (s, r, e = null) => createPlanner(s, r, e).step(Infinity).plan;
export const endSummary = (st, s = null) => { const r = scoreEnd(st); return r.team === -1 ? "Blank end — no score, hammer stays." : `${teamInfo(s, r.team).name} scores ${r.points}.`; };

export function chooseAiPreSkill(s, plan) {
  const idx = s.rivalIndex ?? 0, rv = RIVALS[idx] || RIVALS[0];
  if (s.ruleset === "classic" || !plan || (s.energy?.[1] ?? 0) < rv.skillCost) return null;
  return idx === 1 && plan.kind === "takeout" ? "heavy" : idx === 3 && plan.kind === "draw" && s.thrown >= (s.mode === "doubles" ? 4 : 8) ? "curl" : null;
}

export function shouldAiMidSkill(s) {
  const r = s.running, idx = s.rivalIndex ?? 0, rv = RIVALS[idx] || RIVALS[0];
  if (s.ruleset === "classic" || !r?.live || r.team !== 1 || r.activeSkill || r.usedMidSkill || (s.energy?.[1] ?? 0) < rv.skillCost) return null;
  const spd = speedOf(r);
  return !idx && r.x > HOG_LINE_X + 60 && spd > 210 && r.x + (r.vx * r.vx) / (2 * ICE_FRICTION) > HOUSE.x + 75 ? "freeze"
    : idx === 2 && r.x > HOG_LINE_X + 70 && r.x < HOUSE.x - 180 && spd > 120 ? "barrier" : null;
}

function bestOf(st, t) { const m = st.filter((s) => s.live && s.team === t); return m.length ? m.reduce((a, b) => (dBtn(a) < dBtn(b) ? a : b)) : null; }
function rng(lo, hi, st) { const o = []; for (let v = lo; v <= hi + 1e-9; v += st) o.push(v); return o; }

function posVal(stones, idx) {
  const res = scoreEnd(stones), a = bestOf(stones, 1), p = bestOf(stones, 0);
  let v = res.team === 1 ? res.points * 1050 : !res.team ? -res.points * 1050 : 0;
  if (a) v -= Math.min(dBtn(a), 500) * 0.95;
  if (p) v += Math.min(dBtn(p), 500) * (idx === 1 ? 0.85 : 0.55);
  for (const s of stones) if (s.live && inFgz(s)) v += s.team === 1 ? (idx === 2 ? 85 : 45) : -30;
  return v;
}

function* searchCandidates(st, call, baseV, idx) {
  let best = null;
  const prot = [], dblFgz = st.mode === "doubles" && (st.thrown ?? 0) < 3;
  if (dblFgz || (st.thrown ?? 0) < 5) st.stones.filter((s) => s.live).forEach((s, i) => { if (dblFgz || (!s.team && inFgz(s))) prot.push(i); });
  const simIce = idx >= 2 ? (st.iceGrid || null) : null, opts = { iceOpts: { ...iceInfo(st), wear: idx >= 2 ? pebbleWearOf(st) : 0 } };
  for (const pass of [{ a: rng(-5.6, 5.6, 1.4), p: rng(call.heavy ? 1040 : 840, PMAX, 44), s: [-1, 0, 1] }, null]) {
    const g = pass ?? { a: rng(best.ad - 1.4, best.ad + 1.4, 0.35), p: rng(Math.max(820, best.power - 44), Math.min(PMAX, best.power + 44), 11), s: [best.spin] };
    for (const spin of g.s) for (const ad of g.a) for (const power of g.p) {
      const angle = ad * 0.017453, sim = simulateShot(st.stones, angle, power, spin, false, 0, simIce, opts);
      const pen = (prot.some((i) => !sim.stones[i]?.live) ? 2600 : 0) + (sim.live && !sim.stones[sim.stones.length - 1]?.hitLiveStone && sim.end.x + 17 < HOG_LINE_X ? 1400 : 0), dv = posVal(sim.stones, idx) - baseV;
      const cost = call.kind === "takeout"
        ? (!sim.stones.some((s) => !s.team && Math.hypot(s.x - call.target.x, s.y - call.target.y) < 30 && s.live) ? 0 : 920) - dv + (sim.live || call.heavy ? 0 : 180) + pen
        : Math.hypot(sim.end.x - call.target.x, sim.end.y - call.target.y) + (sim.live ? 0 : 700) - Math.max(0, dv) * 0.25 + pen;
      if (!best || cost < best.cost) best = { angle, ad, power, spin, cost };
      yield best;
    }
  }
  return best;
}
