// 4 Rival Skip AI Personalities (Finn, Rosa, Kenji, Vera), Pebble Wear, Mixed Doubles & Skills.
import { HOG_LINE_X, HOUSE, ICE_FRICTION, POWER_MAX, RIVALS, iceInfo, teamInfo } from "./config.js";
import { distanceToButton as dBtn, inFreeGuardZone as inFgz, inHouse, pebbleWearOf, scoreEnd, simulateShot, speedOf } from "./physics.js";

const bestOf = (st, t) => { const m = st.filter((s) => s.live && s.team === t); return m.length ? m.reduce((a, b) => (dBtn(a) < dBtn(b) ? a : b)) : null; };
const range = (lo, hi, st) => { const o = []; for (let v = lo; v <= hi + 1e-9; v += st) o.push(v); return o; };

export function shouldAiPowerPlay(s) {
  if (s.mode !== "doubles" || s.hammer !== 1 || s.powerPlayUsed?.[1]) return 0;
  return (s.end || 1) >= Math.max(2, (s.totalEnds || 4) - 1) && (s.score?.[1] || 0) <= (s.score?.[0] || 0) ? ((s.end || 1) % 2 ? 1 : -1) : 0;
}

export function chooseCall(state, rivalIndex = state.rivalIndex ?? 1) {
  const { stones, thrown = 0 } = state, pB = bestOf(stones, 0), aB = bestOf(stones, 1);
  const dbl = state.mode === "doubles", fgzCap = dbl ? 3 : 5, left = (dbl ? 10 : 16) - thrown, noKO = dbl && thrown < 3;
  const aiG = stones.filter((s) => s.live && s.team === 1 && inFgz(s)), pH = stones.filter((s) => s.team === 0 && inHouse(s)).sort((a, b) => dBtn(a) - dBtn(b));
  const pC = pB && inHouse(pB) && (!aB || dBtn(pB) < dBtn(aB)), side = stones.length % 2 === 0 ? -1 : 1;

  if (rivalIndex === 0) return left > 4 && aiG.length < 3 ? { kind: "guard", target: { x: HOUSE.x - 320, y: HOUSE.y + (aiG.length - 1) * 52 }, label: "Guard" } : { kind: "draw", target: { x: HOUSE.x - 24, y: HOUSE.y + side * 42 }, label: "Front draw" };
  if (rivalIndex === 1) {
    if (pH.length && !noKO) return { kind: "takeout", target: pH[0], label: "Power take-out", heavy: true };
    const exp = thrown >= fgzCap && stones.find((s) => s.live && s.team === 0 && inFgz(s));
    return exp && left >= 4 ? { kind: "takeout", target: exp, label: "Peel guard", heavy: true } : { kind: "draw", target: { x: HOUSE.x + 8, y: HOUSE.y + side * 16 }, label: "Power draw" };
  }
  if (rivalIndex === 2) {
    if (aiG.length < 3 && left >= 6) return { kind: "guard", target: { x: HOUSE.x - 350 + aiG.length * 38, y: HOUSE.y + [0, -54, 54][aiG.length % 3] }, label: aiG.length ? "Wing guard" : "Centre fortress" };
    if (pC && dBtn(pB) < HOUSE.radii[2] && left <= 4 && !noKO) return { kind: "takeout", target: pB, label: "Counter take-out" };
    const g = aiG[0];
    return { kind: "draw", target: { x: HOUSE.x - 6, y: g ? g.y + (g.y >= HOUSE.y ? -8 : 8) : HOUSE.y + side * 18 }, label: "Come-around draw" };
  }
  if (state.hammer !== 1) {
    if (thrown <= fgzCap && aiG.length < 2) return { kind: "guard", target: { x: HOUSE.x - 335, y: HOUSE.y + (!aiG.length ? 0 : pB ? (pB.y > HOUSE.y ? 44 : -44) : 40) }, label: "Steal guard" };
    if (aB && inHouse(aB) && !pC && left <= 5 && aiG.length < 2) return { kind: "guard", target: { x: HOUSE.x - 315, y: aB.y }, label: "Block port" };
  }
  if (pC && (left <= 6 || dBtn(pB) < HOUSE.radii[2]) && !noKO) return { kind: "takeout", target: pB, label: "Take-out" };
  if (aB && inHouse(aB) && dBtn(aB) < HOUSE.radii[2] && !pC && left <= 4) return { kind: "guard", target: { x: HOUSE.x - 320, y: aB.y }, label: "Protect shot" };
  const frz = pB && inHouse(pB) && dBtn(pB) < 42;
  return { kind: "draw", target: frz ? { x: pB.x - 32, y: pB.y } : { x: HOUSE.x + 2, y: HOUSE.y + side * 14 }, label: frz ? "Freeze draw" : "Button draw" };
}

function posVal(stones, idx) {
  const res = scoreEnd(stones), a = bestOf(stones, 1), p = bestOf(stones, 0), gb = idx === 2 ? 85 : 45;
  let v = res.team === 1 ? res.points * 1050 : res.team === 0 ? -res.points * 1050 : 0;
  if (a) v -= Math.min(dBtn(a), 500) * 0.95;
  if (p) v += Math.min(dBtn(p), 500) * (idx === 1 ? 0.85 : 0.55);
  for (const s of stones) if (s.live && inFgz(s)) v += s.team === 1 ? gb : -30;
  return v;
}

export function shouldAiSweep(stone, aiCall, idx = 1, iceMult = 1) {
  if (!stone?.live || stone.hitLiveStone || !aiCall || idx === 0 || speedOf(stone) <= 90) return false;
  const stopX = stone.x + (stone.vx * stone.vx) / (2 * ICE_FRICTION * iceMult), tx = aiCall.targetX ?? HOUSE.x;
  return aiCall.kind === "guard" ? stone.x < HOG_LINE_X - 40 && stopX < HOG_LINE_X + 40
    : aiCall.kind === "draw" && ((idx === 3 && stone.frostLoad > 0.45 && stopX > tx + 65) || (stone.x < tx - 200 && stopX < tx - 55));
}

function* searchCandidates(state, call, baseV, idx) {
  let best = null;
  const prot = [], dblFgz = state.mode === "doubles" && (state.thrown ?? 0) < 3;
  if (dblFgz || (state.thrown ?? 0) < 5) state.stones.filter((s) => s.live).forEach((s, i) => { if (dblFgz || (s.team === 0 && inFgz(s))) prot.push(i); });
  const simIce = idx >= 2 ? (state.iceGrid || null) : null, opts = { iceOpts: { ...iceInfo(state), wear: idx >= 2 ? pebbleWearOf(state) : 0 } };
  for (const pass of [{ angles: range(-5.6, 5.6, 1.4), powers: range(call.heavy ? 1040 : 840, POWER_MAX, 44), spins: [-1, 0, 1] }, null]) {
    const g = pass ?? { angles: range(best.angleDeg - 1.4, best.angleDeg + 1.4, 0.35), powers: range(Math.max(820, best.power - 44), Math.min(POWER_MAX, best.power + 44), 11), spins: [best.spin] };
    for (const spin of g.spins) for (const angleDeg of g.angles) for (const power of g.powers) {
      const angle = angleDeg * Math.PI / 180, sim = simulateShot(state.stones, angle, power, spin, false, 0, simIce, opts);
      const pen = (prot.some((i) => !sim.stones[i]?.live) ? 2600 : 0) + (sim.live && !sim.stones[sim.stones.length - 1]?.hitLiveStone && sim.end.x + 17 < HOG_LINE_X ? 1400 : 0);
      const dv = posVal(sim.stones, idx) - baseV;
      const cost = call.kind === "takeout"
        ? (!sim.stones.some((s) => s.team === 0 && Math.hypot(s.x - call.target.x, s.y - call.target.y) < 30 && s.live) ? 0 : 920) - dv + (sim.live || call.heavy ? 0 : 180) + pen
        : Math.hypot(sim.end.x - call.target.x, sim.end.y - call.target.y) + (sim.live ? 0 : 700) - Math.max(0, dv) * 0.25 + pen;
      if (!best || cost < best.cost) best = { angle, angleDeg, power, spin, cost };
      yield best;
    }
  }
  return best;
}

export function createPlanner(state, random, errorScale = null) {
  const idx = state.rivalIndex ?? 1, scale = typeof errorScale === "number" ? errorScale : (RIVALS[idx] || RIVALS[1]).errorScale;
  const call = chooseCall(state, idx), search = searchCandidates(state, call, posVal(state.stones, idx), idx);
  const pl = {
    done: false, evaluated: 0, plan: null, label: call.label, kind: call.kind, targetX: call.target.x,
    step(ms = 4) {
      if (pl.done) return pl;
      const end = Date.now() + ms; let r;
      do { r = search.next(); if (!r.done) pl.evaluated++; } while (!r.done && Date.now() < end);
      if (r.done) {
        const b = r.value, wob = () => (random() + random() + random() - 1.5) / 1.5;
        pl.plan = { label: call.label, kind: call.kind, targetX: call.target.x, angle: b.angle + wob() * 0.0045 * scale, power: Math.max(790, Math.min(POWER_MAX, b.power * (1 + wob() * 0.018 * scale))), spin: b.spin };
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
  if ((s.ruleset ?? "skill") !== "skill" || !plan || ((s.energy && s.energy[1]) ?? 0) < rv.skillCost) return null;
  return idx === 1 && plan.kind === "takeout" ? "heavy" : idx === 3 && plan.kind === "draw" && s.thrown >= (s.mode === "doubles" ? 4 : 8) ? "curl" : null;
}
export function shouldAiMidSkill(s) {
  const r = s.running, idx = s.rivalIndex ?? 0, rv = RIVALS[idx] || RIVALS[0];
  if ((s.ruleset ?? "skill") !== "skill" || !r?.live || r.team !== 1 || r.activeSkill || r.usedMidSkill || ((s.energy && s.energy[1]) ?? 0) < rv.skillCost) return null;
  const spd = speedOf(r);
  return idx === 0 && r.x > HOG_LINE_X + 60 && spd > 210 && r.x + (r.vx * r.vx) / (2 * ICE_FRICTION) > HOUSE.x + 75 ? "freeze"
    : idx === 2 && r.x > HOG_LINE_X + 70 && r.x < HOUSE.x - 180 && spd > 120 ? "barrier" : null;
}
