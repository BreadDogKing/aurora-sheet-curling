// Aurora Sheet — Match state machine, instant shot replay, kick timing, physics loop & career persistence.
import { CAMPAIGN_STAGES as STG, DEFAULT_ENDS, HACK, HACK_CAM_X as KCX, HOUSE, HOUSE_CAM_X as HCX, ICE_FRICTION, NEAR_HOG_LINE_X as NHX, POWER_MAX as PMAX, POWER_MIN as PMIN, RIVALS, UPGRADES, iceInfo as ii, playerMods, rollIceType, teamInfo as ti, teamSkills } from "./config.js";
import { anyMoving, capturePreShotState, createIceGrid, distanceToButton, enforceFreeGuardZone, enforceHogLine, inHouse, makeStone, needsCaliperMeasure, pebbleWearOf, scoreEnd, seedInitialIce, speedOf, stampIceDisc, stepStones } from "./physics.js";
import { chooseAiPreSkill, createPlanner, endSummary, shouldAiMidSkill, shouldAiPowerPlay, shouldAiSweep } from "./ai.js";
import { computeMatchCoins, firstThrower, isHumanControlled as isHum, settleEnd, setupMixedDoublesStones as mkDbl, stonesPerEnd, turnForThrown, turnLabel } from "./match.js";
import { PUZZLES, buildPuzzleState } from "./puzzles.js";
import { clp } from "./ui.js";
import { nextCameraX, render } from "./render.js";
import { buildScene } from "./scenes.js";
import { applause, chime, clack, ensureAudio, heartbeat, setRumble } from "./audio.js";
import { bindInputController } from "./input.js";

function resetEnd() {
  stopReplay();
  const ice = ii(S), md = S.mode, stg = md === "campaign" ? STG[S.campaignStage] : null, iceGrid = createIceGrid(), frostTracks = [], stones = [], veins = (ice.veins || 0) + (stg?.extraVeins || 0);
  if (veins > 0) seedInitialIce(iceGrid, frostTracks, veins);
  let pp = 0;
  if (md === "doubles") { pp = shouldAiPowerPlay(S); if (pp) S.powerPlayUsed[1] = true; stones.push(...mkDbl(S.hammer, pp)); }
  else for (const [t, dx, y] of stg?.preset || []) { const st = makeStone(t, HOUSE.x + dx, y); st.angle = ((HOUSE.x + dx) * 7 + y * 13) % 6.28; stones.push(st); }
  aiP = recBuf = null; calDone = false; hbT = 0.7;
  Object.assign(S, { stones, iceGrid, frostTracks, iceVersion: S.iceVersion + 1, powerPlaySide: pp, thrown: 0, turn: md === "practice" ? 0 : firstThrower(S.hammer), phase: "aim", armedSkill: null, banner: null, countingStone: null, kick: null, caliper: null, faultToast: null, particles: [], aiCall: null, slowMo: 0, lastReplay: null, lastTelemetry: "", camera: (stg?.preset || md === "doubles") ? camAt(HCX, KCX, "return", 0.9) : camAt(KCX) });
  if (md !== "practice") S.lastGhost = null;
  clearSweep(); updCount();
  const rN = ti(S, 1).name, wr = Math.round(pebbleWearOf(S) * 100), tag = S.end === 1 ? ` · Ice: ${ice.name}` : wr >= 20 ? ` · ${ice.short} (Wear ${wr}%)` : ` · ${ice.short} ICE`, eT = `${S.end}/${S.totalEnds}`;
  S.message = md === "practice" ? `Practice ∞${tag}. R-click: Skip Broom · G: Ghost` : md === "doubles" ? `Mixed Doubles End ${eT}${pp ? ` · ${rN} POWER PLAY!` : tag}` : md === "2p" ? `End ${eT}${tag}. ${turnLabel(md, S.turn, S)} up.` : md === "campaign" ? `${stg.name} (End ${eT})${tag}` : `End ${eT} vs ${rN}${tag}${S.turn ? ` — ${rN} leads.` : "."}`;
  if (!humTurn()) aiT = 1.15;
}

function resetMatch() {
  stopReplay();
  if (S.mode === "puzzle") return loadPuzzle(Math.max(0, S.puzzleIndex));
  const stg = S.mode === "campaign" ? STG[S.campaignStage] : null;
  if (stg) { S.rivalIndex = stg.rivalIndex; S.totalEnds = stg.ends; }
  Object.assign(S, { iceType: rollIceType(), score: [0, 0], endScores: [], energy: [playerMods(S).startEnergy, 45], armedSkill: null, powerPlayUsed: [false, false], powerPlaySide: 0, skipBroom: null, lastGhost: null, lastReplay: null, lastTelemetry: "", end: 1, hammer: stg && !stg.hammer ? 0 : 1, extraEnd: false, running: null, paused: false, showGameOverMenu: false, puzzleResult: null, banner: null, lastCoinGain: 0 });
  resetEnd();
}

function deliver(angle, power, spin, aiCall = null, aiSkill = null, ko = null) {
  stopReplay();
  if (S.mode === "doubles" && !S.thrown && !S.hammer && S.powerPlaySide) S.powerPlayUsed[0] = true;
  fgzSnap = capturePreShotState(S.stones, S.iceGrid, S.turn, S.mode, S.thrown);
  const ws = ko ? ko.wobbleScale : 1;
  if (humTurn() && S.mode !== "puzzle" && S.aimAssist !== "assist" && ws > 0) {
    const wob = () => R() + R() - 1, wm = (S.aimAssist === "pro" ? 1.55 : 1) * (!S.turn ? playerMods(S).wobbleMult : 1) * ws;
    angle += wob() * 0.0022 * wm; power = clp(power * (1 + wob() * 0.011 * wm), PMIN, PMAX);
  }
  const sx = ko?.startX ?? HACK.x, spd = sx > HACK.x ? Math.sqrt(Math.max(160000, power * power - 2 * ICE_FRICTION * ii(S).frictionMult * (sx - HACK.x))) : power;
  const st = Object.assign(makeStone(S.turn, sx, HACK.y + Math.tan(angle) * (sx - HACK.x)), { vx: Math.cos(angle) * spd, vy: Math.sin(angle) * spd, spin, angle: spin * 0.7 });
  if (!S.turn && S.mode !== "puzzle") { const m = playerMods(S); Object.assign(st, { mass: m.baseMass, curlBoost: m.baseCurl, carveMult: m.carveMult, sweepFriction: m.sweepFriction, scrubRadius: m.scrubRadius }); }
  const ch = humTurn() ? S.armedSkill : aiSkill; S.armedSkill = null;
  if (skOn() && ch) {
    st.activeSkill = ch;
    if (ch === "curl" || ch === "eagle") { st.curlBoost *= ch === "eagle" ? 1.72 : 1.55; st.skillTimer = 7; }
    if (ch === "heavy" || ch === "quake") { st.mass = Math.max(st.mass, ch === "quake" ? 2.25 : 1.95); st.quakeShock = ch === "quake"; st.skillTimer = 8; }
    boom(st, 0.6);
  }
  if (ko?.perfect) { gainEn(S.mode === "2p" ? S.turn : 0, 12); boom(st, 0.55); chime(true); }
  S.stones.push(st); S.running = st; clearSweep(); aiP = null; recBuf = { team: S.turn, power, frames: [] }; recAcc = 1;
  Object.assign(S, { phase: "sliding", aiCall, slowMo: 0 }); setCam("follow");
  const t = ti(S, S.turn);
  S.message = ko?.perfect ? `✦ PERFECT RELEASE! ${t.name} away — hold ice or Space!` : !humBrush() && aiSkill ? `✦ ${t.name} unleashes ${RIVALS[S.rivalIndex ?? 0].skillName.toUpperCase()}!` : humBrush() ? `${t.name} away — Space or hold ice sweeps, Q/E steers!` : `${t.name} calls: ${aiCall?.label ?? "Delivery"}.`;
  ensureAudio();
}

function finishDelivery(hf = false) {
  const r = S.running, md = S.mode, pi = S.puzzleIndex, fgz = !hf && enforceFreeGuardZone(fgzSnap, S.iceGrid, r); fgzSnap = null;
  if (fgz) { const ft = md === "doubles" ? "⚠ MIXED DOUBLES 3-ROCK RULE — STONES RESTORED!" : "⚠ 5-ROCK FREE GUARD VIOLATION — STONES RESTORED!"; S.faultToast = { text: ft, timer: 2.6 }; S.message = ft; chime(false); }
  const rem = !hf && !fgz && r && enforceHogLine(r);
  if (rem) { S.faultToast = { text: "⚠ SHORT OF FAR HOG LINE — STONE REMOVED", timer: 2.1 }; S.message = "Short of the hog line — stone removed."; }
  if (hf) S.message = "Near hog-line violation — stone removed!";
  if (r && !hf && !fgz && !rem) {
    if (r.hogSplit > 0) S.lastTelemetry = `⏱ Hog ${r.hogSplit.toFixed(2)}s`;
    if (inHouse(r)) gainEn(r.team, (distanceToButton(r) <= 58 ? 26 : 16) * (!r.team ? playerMods(S).chargeMult : 1));
  }
  if (recBuf?.frames.length > 8 && !hf && !fgz) S.lastReplay = recBuf;
  recBuf = null;
  if (r?.trail?.length >= 3 && !fgz && !hf) {
    if ((md === "practice" || md === "puzzle") && isHum(md, r.team)) S.lastGhost = { team: r.team, pts: r.trail.map((p) => ({ x: p.x, y: p.y, swept: p.swept })), end: r.live ? { x: r.x, y: r.y } : null, angle: r.angle };
    if (r.trail.some((p) => !p.swept)) S.frostTracks.push({ team: r.team, pts: r.trail.map((p) => ({ x: p.x, y: p.y })) });
    r.trailFade = 1;
  }
  if (r) { r.activeSkill = null; r.skillTimer = 0; }
  Object.assign(S, { iceVersion: S.iceVersion + 1, running: null, aiCall: null, slowMo: 0, thrown: S.thrown + 1 });
  clearSweep(); setRumble(0, false); updCount();

  if (md === "puzzle") {
    const res = PUZZLES[pi].rate(S.stones), prev = S.puzzleStars[pi] || 0, earn = res.stars > prev ? (res.stars - prev) * 25 : 0;
    if (earn) { S.puzzleStars[pi] = res.stars; S.coins += earn; saveProg(); }
    Object.assign(S, { lastCoinGain: earn, puzzleResult: res, phase: "matchOver", showGameOverMenu: true, menuFocus: 0, message: res.summary });
    setCam("settle", HCX); chime(res.stars > 0); if (res.stars >= 2) applause(res.stars === 3 ? 1.2 : 0.85); return;
  }
  if (md === "practice") { S.turn = S.thrown % 2; S.phase = "aim"; setCam("return", KCX, 0.6); if (!rem && !hf) S.message = `Practice #${S.thrown + 1} (${ii(S).name}). Tab replays · C resurfaces.`; return; }
  const tot = stonesPerEnd(md) * 2;
  if (S.thrown >= tot) return finishEnd();
  S.turn = turnForThrown(S.thrown, S.hammer); S.phase = "aim"; setCam("return", KCX, 0.65);
  if (!humTurn()) { aiT = 1.25; aiP = null; S.message = `${ti(S, 1).name} skip reading ${ii(S).short} ice…`; }
  else if (!rem && !fgz && !hf) S.message = S.thrown >= tot - 1 ? "Final hammer stone — heartbeat time!" : "Your stone. Ride frost or sweep clean (Tab: replay).";
}

function finishEnd() {
  const cal = !calDone && needsCaliperMeasure(S.stones);
  if (cal) { S.phase = "measure"; S.caliper = { ...cal, timer: 1.35, duration: 1.35, ticked: false }; setCam("settle", HCX); S.message = "Too close to call — Official Measure!"; clack(0.4); return; }
  const st = settleEnd(S), t0 = ti(S, 0), t1 = ti(S, 1), md = S.mode, ri = S.rivalIndex, cs = S.campaignStage, good = md === "2p" ? st.result.team >= 0 : !st.result.team;
  S.score = st.score; S.hammer = st.hammer; S.endScores.push(st.result); setCam("settle", HCX);
  chime(good); if ((good && st.result.points >= 2) || (st.over && !st.winner)) applause(st.over ? 1.25 : 0.9);

  if (st.over) {
    S.phase = "matchOver";
    const won = !st.winner; let fc = false, note = "";
    if (md === "campaign" && won) {
      if (cs >= S.campaignCleared) { fc = true; S.campaignCleared = Math.min(STG.length, cs + 1); }
      S.unlockedRivals = Math.max(S.unlockedRivals, Math.min(4, ri + 2));
      note = cs === 7 ? " · Campaign Champion!" : ` · Stage ${cs + 1} Cleared!`;
    } else if ((md === "ai" || md === "doubles") && won) {
      if (ri + 2 > S.unlockedRivals && ri < 3) { S.unlockedRivals = Math.min(4, ri + 2); note = ` · Unlocked ${RIVALS[ri + 1].name}!`; }
      else if (ri === 3) { S.unlockedRivals = 4; note = md === "doubles" ? " · Doubles Crown!" : " · Tournament Champion!"; }
    }
    const earn = computeMatchCoins(S, won, fc), cStr = earn > 0 ? ` · +${earn} COINS` : "";
    S.lastCoinGain = earn; S.coins += earn; saveProg();
    S.banner = { title: md === "2p" ? `${ti(S, st.winner).name} WINS` : won ? `${t0.name} DEFEATS ${t1.name}` : `${t1.name} TAKES THE MATCH`, sub: `${t0.name} ${S.score[0]} : ${S.score[1]} ${t1.name}${cStr}${note}`, hint: "Click or press Space to continue" };
    S.message = `${won ? `Victory over ${t1.name}!` : `${t1.name} prevailed`}${cStr}${note}`;
    S.showGameOverMenu = true; S.menuFocus = 0; return;
  }
  brkT = 3.4; Object.assign(S, { extraEnd: st.extraEnd, phase: "endBreak" });
  S.banner = { title: S.extraEnd ? "TIED — EXTRA END!" : `END ${S.end} — ${endSummary(S.stones, S)}`, sub: `${t0.name} ${S.score[0]} : ${S.score[1]} ${t1.name} · hammer to ${ti(S, S.hammer).name}`, hint: `Next end: ${ii(S).short} · Wear ${Math.round(Math.min(1, S.end / 7) * 100)}% — click or Space` };
}

function toggleReplay() {
  if (S.replayActive) return stopReplay();
  if (!S.lastReplay?.frames.length || S.phase === "sliding" || S.phase === "kick") return;
  S.replayActive = true; repCur = 0; applyReplayFrame(0);
}
function stopReplay() { S.replayActive = false; S.replayView = null; }
function applyReplayFrame(idx) {
  const rep = S.lastReplay, f = rep.frames[Math.min(rep.frames.length - 1, idx)];
  const stones = f.st.map(([team, x, y, vx, vy, angle, live, sk, stT, hs, sc]) => Object.assign(makeStone(team, x, y), { vx, vy, angle, live, activeSkill: sk, skillTimer: sk ? 1 : 0, slideTime: stT, hogSplit: hs, scrubbedCells: sc }));
  const run = stones[stones.length - 1];
  if (run) run.trail = rep.frames.slice(0, idx + 1).map((k) => { const u = k.st[k.st.length - 1]; return { x: u[1], y: u[2], swept: k.sw }; });
  S.replayView = { ...S, replayActive: true, phase: "sliding", turn: rep.team, aim: { ...S.aim, power: rep.power }, stones, running: run, sweeping: f.sw, sweepSide: f.sd, camera: camAt(f.cx, f.cx, "follow"), banner: null, showGameOverMenu: false, particles: [], faultToast: null };
}

function update(dt) {
  if (S.replayActive && S.lastReplay) { repCur += dt * 36; if (repCur >= S.lastReplay.frames.length) stopReplay(); else applyReplayFrame(Math.floor(repCur)); return; }
  if (S.faultToast && (S.faultToast.timer -= dt) <= 0) S.faultToast = null;
  const ph = S.phase, cm = S.camera, md = S.mode;
  if (!cm.overview && cm.mode !== "manual") {
    if (ph !== "sliding" && ph !== "kick" && cm.mode !== "follow" && cm.holdTimer > 0) cm.holdTimer -= dt;
    else { cm.x = nextCameraX(S, dt); if (ph !== "sliding" && ph !== "kick" && cm.mode === "return" && cm.x === (cm.targetX ?? KCX)) cm.mode = "manual"; }
  }
  for (const s of S.stones) if (s.trailFade > 0 && s !== S.running) s.trailFade = Math.max(0, s.trailFade - dt * 0.28);
  S.particles = S.particles.filter((p) => (p.life -= dt * 1.55) > 0);
  for (const p of S.particles) if (!p.ring) { p.x += p.vx * dt; p.y += p.vy * dt; if (p.vrot) p.rot = (p.rot || 0) + p.vrot * dt; }

  if ((md === "puzzle" || (md !== "practice" && S.thrown === stonesPerEnd(md) * 2 - 1)) && /aim|kick|sliding/.test(ph) && (hbT -= dt) <= 0) {
    const near = S.running && S.running.x > HOUSE.x - 420; heartbeat(near ? 1.2 : 0.85); hbT = near ? 0.74 : 1.05;
  }
  if (ph === "kick" && S.kick) { S.kick.prog += dt * 0.78; S.kick.x = HACK.x + S.kick.prog * (NHX + 38 - HACK.x); if (S.kick.prog >= 1) hogFault(); return; }
  if (ph === "measure" && S.caliper) {
    S.caliper.timer -= dt;
    if (!S.caliper.ticked && S.caliper.timer < S.caliper.duration * 0.5) { S.caliper.ticked = true; clack(0.32); }
    if (S.caliper.timer <= 0) { calDone = true; S.caliper = null; finishEnd(); }
    return;
  }
  if (ph === "sliding") {
    const r = S.running, ice = { ...ii(S), wear: pebbleWearOf(S) }, mods = playerMods(S);
    if (md !== "2p" && md !== "practice" && r?.team === 1) {
      S.sweepSide = 0; S.sweeping = shouldAiSweep(r, S.aiCall, S.rivalIndex, ice.frictionMult);
      const mid = shouldAiMidSkill(S);
      if (mid) {
        const rv = RIVALS[S.rivalIndex ?? 0];
        S.energy[1] = Math.max(0, S.energy[1] - rv.skillCost); r.usedMidSkill = true; r.activeSkill = "freeze"; r.skillTimer = mid === "freeze" ? 0.68 : 0.18;
        if (mid !== "freeze") { for (let y = 260; y <= 496; y += 22) stampIceDisc(S.iceGrid, r.x + 36, y, 24, -1, true); S.iceVersion += 1; }
        boom(r, 0.75); chime(false); S.message = `✦ ${rv.name} triggers ${rv.skillName.toUpperCase()}!`;
      }
    }
    const spd = r?.live ? speedOf(r) : 0;
    S.slowMo += (((r?.live && r.x > HOUSE.x - HOUSE.radii[0] - 90 && spd > 16 && spd < 340) ? 1 : 0) - S.slowMo) * Math.min(1, dt * 7);
    const simDt = dt * (1 - 0.28 * S.slowMo);
    if (r?.live) {
      if (S.sweeping) gainEn(r.team, simDt * 15 * (!r.team ? mods.chargeMult : 1));
      if (r.frostLoad > 0.35) gainEn(r.team, simDt * 8 * (!r.team ? mods.frostChargeMult : 1));
    }
    spray(simDt);
    const prevSc = r?.scrubbedCells || 0;
    stepStones(S.stones, simDt, S.sweeping, S.running, S.sweepSide, S.iceGrid, ice);
    const scNow = Boolean(r && (r.scrubbedCells || 0) > prevSc);
    if (scNow) S.iceVersion += 1;
    if (recBuf && (recAcc += dt * 30) >= 1) {
      recAcc = 0;
      if (recBuf.frames.length < 320) recBuf.frames.push({ sw: S.sweeping, sd: S.sweepSide, cx: cm.x, st: S.stones.map((x) => [x.team, +x.x.toFixed(1), +x.y.toFixed(1), Math.round(x.vx), Math.round(x.vy), +x.angle.toFixed(2), x.live, x.activeSkill, +(x.slideTime || 0).toFixed(2), x.hogSplit || 0, x.scrubbedCells || 0]) });
    }
    let loud = 0;
    for (const s of S.stones) if (s.clack) {
      loud = Math.max(loud, s.clack); if (r) gainEn(r.team, s.clack * 9 * (!r.team ? mods.hitChargeMult : 1));
      if (r?.quakeShock) S.iceVersion += 1;
      boom(s.impactAt || s, s.clack); s.clack = 0; s.impactAt = null;
    }
    if (loud) clack(loud);
    const tb = Boolean(r?.activeSkill === "turbo" && r.skillTimer > 0);
    setRumble(r ? speedOf(r) / 1450 : 0, S.sweeping || tb, tb, scNow); updCount();
    if (!anyMoving(S.stones)) finishDelivery();
  } else if (ph === "aim" && !humTurn()) {
    if (!aiP) aiP = createPlanner(S, R);
    aiP.step(6); aiT -= dt;
    if (aiT <= 0 && aiP.done) {
      const p = aiP.plan, sk = chooseAiPreSkill(S, p);
      if (sk) S.energy[1] = Math.max(0, S.energy[1] - RIVALS[S.rivalIndex ?? 0].skillCost);
      deliver(p.angle, p.power, p.spin, { kind: p.kind, targetX: p.targetX, label: p.label, power: p.power }, sk);
    }
  } else if (ph === "endBreak" && (brkT -= dt) <= 0) { S.end += 1; resetEnd(); }
}

const R = Math.random, KEY = "aurora_sheet_progress_v2", canvas = document.getElementById("rink"), ctx = canvas.getContext("2d"), params = new URLSearchParams(location.search);
const fit = () => { const d = Math.min(2, window.devicePixelRatio || 1); canvas.width = 1280 * d; canvas.height = 720 * d; canvas.dataset.dpr = d; };
fit(); window.addEventListener("resize", fit);

function camAt(x, targetX = x, mode = "manual", holdTimer = 0) { return { x, targetX, mode, holdTimer, overview: false }; }
function loadProg() {
  try {
    const j = JSON.parse(localStorage.getItem(KEY) || "null");
    if (!j) return {};
    const upgrades = {}; for (const u of UPGRADES) upgrades[u.id] = clp(+j.upgrades?.[u.id] || 0, 0, u.max);
    return { unlockedRivals: clp(+j.unlockedRivals || 1, 1, 4), puzzleStars: PUZZLES.map((_, i) => clp(+j.puzzleStars?.[i] || 0, 0, 3)), coins: Math.max(0, +(j.coins ?? 60) | 0), teamIndex: clp(+j.teamIndex || 0, 0, 3), campaignCleared: clp(+j.campaignCleared || 0, 0, 8), aimAssist: ["normal", "pro", "assist"].includes(j.aimAssist) ? j.aimAssist : "normal", releaseMode: j.releaseMode === "meter" ? "meter" : "auto", upgrades };
  } catch { return {}; }
}
const S = Object.assign({ phase: "aim", screen: "menu", menuFocus: 0, mode: "ai", ruleset: "skill", aimAssist: "normal", releaseMode: "auto", iceType: "pebble", teamIndex: 0, coins: 60, upgrades: { sight: 0, carve: 0, brush: 0, spirit: 0 }, campaignStage: 0, campaignCleared: 0, energy: [45, 45], powerPlayUsed: [false, false], showGhost: true, totalEnds: DEFAULT_ENDS, rivalIndex: 0, unlockedRivals: 1, puzzleIndex: -1, puzzleStars: [0, 0, 0, 0, 0, 0], stones: [], iceGrid: createIceGrid(), frostTracks: [], iceVersion: 1, thrown: 0, turn: 0, hammer: 1, end: 1, score: [0, 0], endScores: [], aim: { angle: -0.025, power: 986, spin: 1 }, camera: camAt(KCX), message: "", particles: [], muted: false, slowMo: 0 }, loadProg());
S.campaignStage = Math.min(STG.length - 1, S.campaignCleared);
let aiT = 0, aiP = null, brkT = 0, fgzSnap = null, hbT = 0.6, calDone = false, recBuf = null, recAcc = 0, repCur = 0;
const swIn = { space: false, q: false, e: false, ms: null, ice: false };
const saveProg = () => { try { const o = {}; for (const k of ["unlockedRivals", "puzzleStars", "coins", "teamIndex", "campaignCleared", "aimAssist", "releaseMode", "upgrades"]) o[k] = S[k]; localStorage.setItem(KEY, JSON.stringify(o)); } catch {} };
const humTurn = () => isHum(S.mode, S.turn), humBrush = () => Boolean(S.running && isHum(S.mode, S.running.team)), skOn = () => S.ruleset === "skill" && S.mode !== "puzzle";
const setCam = (m, tx = S.camera.x, h = 0) => Object.assign(S.camera, { overview: false, mode: m, targetX: tx, holdTimer: h }), updCount = () => { S.countingStone = scoreEnd(S.stones).counting[0]?.stone || null; };
const gainEn = (t, a) => { if (skOn() && (t === 0 || t === 1)) S.energy[t] = clp((S.energy[t] || 0) + a, 0, 100); };
const syncSweep = () => { if (S.phase === "sliding" && humBrush()) { S.sweeping = Boolean(swIn.space || swIn.q || swIn.e || swIn.ms !== null || swIn.ice); S.sweepSide = swIn.q ? -1 : swIn.e ? 1 : (swIn.ms ?? 0); } };
const clearSweep = () => { swIn.space = swIn.q = swIn.e = swIn.ice = false; swIn.ms = null; S.sweeping = false; S.sweepSide = 0; };

function togglePP() {
  if (S.mode !== "doubles" || S.thrown || S.hammer || S.powerPlayUsed[0] || S.phase !== "aim") return;
  S.powerPlaySide = !S.powerPlaySide ? -1 : S.powerPlaySide < 0 ? 1 : 0;
  S.stones = mkDbl(S.hammer, S.powerPlaySide); updCount(); chime(true);
  S.message = S.powerPlaySide ? `⚡ Wing Power Play (${S.powerPlaySide < 0 ? "LEFT" : "RIGHT"})!` : "Standard Mixed Doubles setup.";
}
function loadPuzzle(index) {
  stopReplay();
  const idx = clp(index, 0, PUZZLES.length - 1), ps = buildPuzzleState(idx);
  if (idx !== S.puzzleIndex) S.lastGhost = null;
  calDone = true;
  Object.assign(S, { mode: "puzzle", iceType: "pebble", puzzleIndex: idx, puzzleResult: null, lastCoinGain: 0, armedSkill: null, lastReplay: null, rivalIndex: ps.rivalIndex, stones: ps.stones, iceGrid: ps.iceGrid, frostTracks: ps.frostTracks, iceVersion: S.iceVersion + 1, aim: ps.aim, score: ps.score, endScores: [], end: S.totalEnds, hammer: 0, thrown: 15, turn: 0, running: null, phase: "aim", kick: null, caliper: null, faultToast: null, paused: false, showGameOverMenu: false, banner: null, particles: [], slowMo: 0, menuDrawer: null, showPuzzleDrawer: false, camera: camAt(HCX, KCX, "return", 1.1), message: ps.puzzle.goal });
  clearSweep(); updCount();
}
function castSkill(slotIdx) {
  const sk = skOn() && teamSkills(S)[slotIdx];
  if (!sk) return;
  if (S.phase === "aim" && humTurn()) {
    if (sk.phase === "sliding") { S.message = `✦ ${sk.label} (${sk.key}) triggers mid-slide!`; return; }
    const t = S.mode === "2p" ? S.turn : 0;
    if (S.armedSkill === sk.id) { S.armedSkill = null; gainEn(t, sk.cost); S.message = `${sk.label} refunded (+${sk.cost} EN).`; return; }
    if (S.armedSkill) { const p = teamSkills(S).find((s) => s.id === S.armedSkill); if (p) gainEn(t, p.cost); S.armedSkill = null; }
    if ((S.energy[t] || 0) < sk.cost) { S.message = `Need ${sk.cost} EN for ${sk.label}!`; return; }
    S.energy[t] -= sk.cost; S.armedSkill = sk.id; chime(true); S.message = `✦ Armed ${sk.label}: ${sk.desc}`; return;
  }
  const r = S.running;
  if (S.phase === "sliding" && humBrush() && r?.live) {
    const t = S.mode === "2p" ? r.team : 0;
    if (r.usedMidSkill || (S.energy[t] || 0) < sk.cost) { S.message = r.usedMidSkill ? "Skill already cast!" : `Need ${sk.cost} EN!`; return; }
    S.energy[t] -= sk.cost; r.usedMidSkill = true; r.activeSkill = sk.id;
    r.skillTimer = { freeze: 0.68, deadpin: 0.72, turbo: 0.92, curl: 0.95, eagle: 1.05, heavy: 4, quake: 4.5 }[sk.id] || 0.8;
    if (sk.id === "heavy" || sk.id === "quake") { r.mass = Math.max(r.mass, sk.id === "quake" ? 2.25 : 1.95); r.quakeShock = sk.id === "quake"; }
    S.message = `✦ ${sk.label} — ${sk.desc}`; boom(r, 0.75); chime(true);
  }
}

const startKick = (angle) => { stopReplay(); S.phase = "kick"; S.kick = { angle, prog: 0, x: HACK.x }; setCam("follow"); S.message = "Kicking out — release in GREEN sweet spot!"; ensureAudio(); };
function hogFault() {
  if (S.mode === "doubles" && !S.thrown && !S.hammer && S.powerPlaySide) S.powerPlayUsed[0] = true;
  S.armedSkill = S.kick = null;
  const g = Object.assign(makeStone(S.turn, NHX + 12, HACK.y), { live: false, hogFault: true });
  S.stones.push(g); S.running = g; S.faultToast = { text: "⚠ NEAR HOG-LINE VIOLATION — RELEASED PAST HOG!", timer: 2.6 };
  chime(false); finishDelivery(true);
}
function releaseKick() {
  if (S.phase !== "kick" || !S.kick) return;
  const { angle, prog, x } = S.kick; S.kick = null;
  if (prog > 0.91) return hogFault();
  const sw = prog >= 0.64 && prog <= 0.84, err = sw ? 0 : prog < 0.64 ? 0.64 - prog : (prog - 0.84) * 1.4;
  deliver(angle, clp(S.aim.power * (sw ? 1 : prog < 0.64 ? 1 - err * 0.11 : 1 + err * 0.08), PMIN, PMAX), S.aim.spin, null, null, { perfect: sw, wobbleScale: sw ? 0 : 1 + err * 2.1, startX: x });
}

function boom({ x, y, nx = 1, ny = 0 }, str) {
  const pts = S.particles;
  pts.push({ x, y, life: 1, ring: true, maxR: 34 + str * 28 }, ...(str > 0.35 ? [{ x, y, life: 0.78, ring: true, maxR: 22 + str * 18 }] : []));
  for (let i = 0, n = Math.round(8 + str * 14); i < n; i++) {
    const a = Math.atan2(ny, nx) + 1.57 * (i % 2 ? -1 : 1) * (0.4 + R() * 0.9) + (R() - 0.5) * 0.7, v = 45 + R() * 140 * str;
    pts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 0.72 + R() * 0.45, shard: i % 3 !== 2, size: 3.4 + R() * 3.6 * str, rot: R() * 6.28, vrot: (R() - 0.5) * 14 });
  }
}
function spray(dt) {
  const r = S.running, pts = S.particles;
  if (!r || (!S.sweeping && r.activeSkill !== "turbo") || speedOf(r) <= 22) return;
  const spd = speedOf(r), dx = r.vx / spd, dy = r.vy / spd;
  for (let i = 0; i < Math.max(1, Math.round(dt * 90)); i++) {
    const lat = (R() - 0.5) * 44 + (S.sweepSide || 0) * 15, f = 42 + R() * 72, s = (R() - 0.5) * 58;
    pts.push({ x: r.x + dx * 32 - dy * lat, y: r.y + dy * 32 + dx * lat, vx: -dx * f - dy * s, vy: -dy * f + dx * s, life: 0.34 + R() * 0.3, shard: R() < 0.25, size: 2.8, rot: R() * 6.28, vrot: 6 });
  }
  if (pts.length > 340) pts.splice(0, pts.length - 340);
}

bindInputController(canvas, S, swIn, {
  syncSweep, clearSweep, saveProg, loadPuzzle, resetEnd, resetMatch, releaseKick, castSkill, togglePP, toggleReplay, stopReplay,
  skipMeasure: () => { calDone = true; S.caliper = null; finishEnd(); },
  advanceEnd: () => { S.end += 1; resetEnd(); },
  throwAt: (a) => (S.releaseMode === "meter" ? startKick(a) : deliver(a, S.aim.power, S.aim.spin)),
});

if (params.get("scene")) { const sc = buildScene(params.get("scene")); Object.assign(S, sc); S.screen = sc.screen || "game"; S.paused = S.showHelp = S.showGameOverMenu = false; }
else { S.puzzleIndex = 0; resetMatch(); S.screen = "menu"; S.menuFocus = 0; }

let last = performance.now();
function drawNow(now) { const d = Number(canvas.dataset.dpr || 1); ctx.setTransform(d, 0, 0, d, 0, 0); render(ctx, S, now); if (!canvas.dataset.ready) canvas.dataset.ready = "1"; }
drawNow(last);
function frame(now) {
  const dt = Math.min(0.033, (now - last) / 1000); last = now;
  if (!params.get("scene") && !S.showHelp && S.screen !== "menu" && !S.paused && !S.showGameOverMenu) update(dt);
  drawNow(now); requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
