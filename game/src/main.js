// Aurora Sheet — Game loop, input controller, Kick Timing Meter, Skip Broom, Mixed Doubles & Caliper.
import { BACK_LINE_X, CAMPAIGN_STAGES as STAGES, DEFAULT_ENDS, HACK, HACK_CAM_X as KCX, HOG_LINE_X, HOUSE, HOUSE_CAM_X as HCX, ICE_FRICTION, NEAR_HOG_LINE_X as NHX, PLAYER_TEAMS as CLUBS, POWER_MAX as PMAX, POWER_MIN as PMIN, RIVALS, SHEET, UPGRADES, iceInfo as ii, playerMods, rollIceType, teamInfo as ti, teamSkills, upgradeCost } from "./config.js";
import { anyMoving, capturePreShotState, createIceGrid, distanceToButton, enforceFreeGuardZone, enforceHogLine, inHouse, makeStone, needsCaliperMeasure, pebbleWearOf, scoreEnd, seedInitialIce, speedOf, stampIceDisc, stepStones } from "./physics.js";
import { chooseAiPreSkill, createPlanner, endSummary, shouldAiMidSkill, shouldAiPowerPlay, shouldAiSweep } from "./ai.js";
import { computeMatchCoins, firstThrower, isHumanControlled as isHum, settleEnd, setupMixedDoublesStones as mkDbl, stonesPerEnd, turnForThrown, turnLabel } from "./match.js";
import { PUZZLES, buildPuzzleState } from "./puzzles.js";
import { computeSkipCall } from "./rink.js";
import { clp } from "./ui.js";
import { BUTTONS, EDGE_CHIPS, INSET, SCROLL_TRACK as ST, SHEET_CY, SHEET_SCREEN as SS, WEIGHT_SLIDER as WS, insetToWorld, nextCameraX, overlayButtons, render, screenAimAngle, screenToWorld, viewOf } from "./render.js";
import { buildScene } from "./scenes.js";
import { chime, clack, ensureAudio, heartbeat, isMuted, setRumble, toggleMute } from "./audio.js";

const canvas = document.getElementById("rink"), ctx = canvas.getContext("2d"), params = new URLSearchParams(location.search);
const on = (el, ev, fn, o) => el.addEventListener(ev, fn, o), camAt = (x, targetX = x, mode = "manual", holdTimer = 0) => ({ x, targetX, mode, holdTimer, overview: false });
const fit = () => { const d = Math.min(2, window.devicePixelRatio || 1); canvas.width = 1280 * d; canvas.height = 720 * d; canvas.dataset.dpr = d; };
fit(); on(window, "resize", fit);

const KEY = "aurora_sheet_progress_v2";
const RND = Math.random;
function loadProg() {
  try {
    const j = JSON.parse(localStorage.getItem(KEY) || localStorage.getItem("aurora_sheet_progress_v1") || "null");
    if (!j) return {};
    const upgrades = {};
    for (const u of UPGRADES) upgrades[u.id] = clp(+j.upgrades?.[u.id] || 0, 0, u.max);
    return {
      unlockedRivals: clp(+j.unlockedRivals || 1, 1, 4),
      puzzleStars: PUZZLES.map((_, i) => clp(+j.puzzleStars?.[i] || 0, 0, 3)),
      coins: Math.max(0, Math.floor(+(j.coins ?? 60) || 0)), teamIndex: clp(+j.teamIndex || 0, 0, CLUBS.length - 1),
      campaignCleared: clp(+j.campaignCleared || 0, 0, STAGES.length),
      aimAssist: ["normal", "pro", "assist"].includes(j.aimAssist) ? j.aimAssist : "normal",
      releaseMode: j.releaseMode === "meter" ? "meter" : "auto", upgrades,
    };
  } catch { return {}; }
}

const S = Object.assign({
  phase: "aim", screen: "menu", paused: false, menuFocus: 0, menuDrawer: null, showGameOverMenu: false, showPuzzleDrawer: false, showHelp: false,
  mode: "ai", ruleset: "skill", aimAssist: "normal", releaseMode: "auto", iceType: "pebble",
  teamIndex: 0, coins: 60, lastCoinGain: 0, upgrades: { sight: 0, carve: 0, brush: 0, spirit: 0 },
  campaignStage: 0, campaignCleared: 0, energy: [45, 45], armedSkill: null,
  powerPlayUsed: [false, false], powerPlaySide: 0, skipBroom: null, lastGhost: null, showGhost: true,
  kick: null, caliper: null, faultToast: null, totalEnds: DEFAULT_ENDS, rivalIndex: 0, unlockedRivals: 1,
  puzzleIndex: -1, puzzleStars: [0, 0, 0, 0, 0, 0], puzzleResult: null,
  stones: [], iceGrid: createIceGrid(), frostTracks: [], iceVersion: 1,
  thrown: 0, turn: 0, hammer: 1, end: 1, score: [0, 0], endScores: [],
  aim: { angle: -0.025, power: 986, spin: 1 }, running: null, sweeping: false, sweepSide: 0, aiCall: null,
  camera: camAt(KCX), message: "", banner: null, countingStone: null, extraEnd: false, particles: [], muted: false, slowMo: 0,
}, loadProg());
S.campaignStage = Math.min(STAGES.length - 1, S.campaignCleared);

let aiT = 0, aiP = null, brkT = 0, rstAt = 0, fgzSnap = null, hbT = 0.6, calDone = false, drag = null, noClick = false;
const saveProg = () => { try { localStorage.setItem(KEY, JSON.stringify({ unlockedRivals: S.unlockedRivals, puzzleStars: S.puzzleStars, coins: S.coins, teamIndex: S.teamIndex, campaignCleared: S.campaignCleared, aimAssist: S.aimAssist, releaseMode: S.releaseMode, upgrades: S.upgrades })); } catch {} };

const swIn = { space: false, q: false, e: false, ms: null };
const humTurn = () => isHum(S.mode, S.turn), humBrush = () => S.running && isHum(S.mode, S.running.team), skOn = () => S.ruleset === "skill" && S.mode !== "puzzle";
const setCam = (mode, tx = S.camera.x, hold = 0) => Object.assign(S.camera, { overview: false, mode, targetX: tx, holdTimer: hold });
const jumpCam = (tx) => setCam("return", clp(tx, KCX, HCX), 0), setDrawer = (d) => { S.menuDrawer = d; S.showPuzzleDrawer = d === "puzzles"; S.menuFocus = 0; };
const updCount = () => { S.countingStone = scoreEnd(S.stones).counting[0]?.stone || null; };
const gainEn = (t, a) => { if (skOn() && (t === 0 || t === 1)) S.energy[t] = clp((S.energy[t] || 0) + a, 0, 100); };
const syncSweep = () => { if (S.phase === "sliding" && humBrush()) { S.sweeping = Boolean(swIn.space || swIn.q || swIn.e || swIn.ms !== null); S.sweepSide = swIn.q ? -1 : swIn.e ? 1 : (swIn.ms ?? 0); } };
const clearSweep = () => { swIn.space = swIn.q = swIn.e = false; swIn.ms = null; S.sweeping = false; S.sweepSide = 0; };

function resetEnd() {
  const ice = ii(S), stg = S.mode === "campaign" ? STAGES[S.campaignStage] : null, iceGrid = createIceGrid(), frostTracks = [], stones = [];
  const veins = (ice.veins || 0) + (stg?.extraVeins || 0);
  if (veins > 0) seedInitialIce(iceGrid, frostTracks, veins);
  let pp = 0;
  if (S.mode === "doubles") { pp = shouldAiPowerPlay(S); if (pp) S.powerPlayUsed[1] = true; stones.push(...mkDbl(S.hammer, pp)); }
  else for (const [t, dx, y] of stg?.preset || []) { const st = makeStone(t, HOUSE.x + dx, y); st.angle = ((HOUSE.x + dx) * 7 + y * 13) % 6.28; stones.push(st); }
  aiP = null; calDone = false; hbT = 0.7;
  Object.assign(S, {
    stones, iceGrid, frostTracks, iceVersion: S.iceVersion + 1, powerPlaySide: pp, thrown: 0, turn: S.mode === "practice" ? 0 : firstThrower(S.hammer),
    phase: "aim", armedSkill: null, banner: null, countingStone: null, kick: null, caliper: null, faultToast: null, particles: [], aiCall: null, slowMo: 0,
    camera: (stg?.preset || S.mode === "doubles") ? camAt(HCX, KCX, "return", 0.9) : camAt(KCX),
  });
  if (S.mode !== "practice") S.lastGhost = null;
  clearSweep(); updCount();
  const rN = ti(S, 1).name, wr = Math.round(pebbleWearOf(S) * 100), tag = S.end === 1 ? ` · Ice: ${ice.name}` : wr >= 20 ? ` · ${ice.short} (Wear ${wr}%)` : ` · ${ice.short} ICE`, eT = `${S.end}/${S.totalEnds}`;
  S.message = S.mode === "practice" ? `Practice ∞${tag}. R-click: Skip Broom · G: Ghost`
    : S.mode === "doubles" ? `Mixed Doubles End ${eT}${pp ? ` · ${rN} POWER PLAY!` : tag}`
      : S.mode === "2p" ? `End ${eT}${tag}. ${turnLabel(S.mode, S.turn, S)} up.`
        : S.mode === "campaign" ? `${stg.name} (End ${eT})${tag}` : `End ${eT} vs ${rN}${tag}${S.turn ? ` — ${rN} leads.` : "."}`;
  if (!humTurn()) aiT = 1.15;
}

function togglePP() {
  if (S.mode !== "doubles" || S.thrown !== 0 || S.hammer !== 0 || S.powerPlayUsed[0] || S.phase !== "aim") return;
  S.powerPlaySide = S.powerPlaySide === 0 ? -1 : S.powerPlaySide === -1 ? 1 : 0;
  S.stones = mkDbl(S.hammer, S.powerPlaySide); updCount(); chime(true);
  S.message = S.powerPlaySide ? `⚡ Wing Power Play (${S.powerPlaySide < 0 ? "LEFT" : "RIGHT"}) deployed!` : "Standard centre Mixed Doubles setup.";
}

function loadPuzzle(index) {
  const idx = clp(index, 0, PUZZLES.length - 1), ps = buildPuzzleState(idx);
  if (idx !== S.puzzleIndex) S.lastGhost = null;
  calDone = true;
  Object.assign(S, {
    mode: "puzzle", iceType: "pebble", puzzleIndex: idx, puzzleResult: null, lastCoinGain: 0, armedSkill: null,
    rivalIndex: ps.rivalIndex, stones: ps.stones, iceGrid: ps.iceGrid, frostTracks: ps.frostTracks, iceVersion: S.iceVersion + 1, aim: ps.aim, score: ps.score, endScores: [],
    end: S.totalEnds, hammer: 0, thrown: 15, turn: 0, running: null, phase: "aim", kick: null, caliper: null, faultToast: null, paused: false, showGameOverMenu: false, banner: null, particles: [], slowMo: 0,
    camera: camAt(HCX, KCX, "return", 1.1), message: ps.puzzle.goal,
  });
  setDrawer(null); clearSweep(); updCount();
}

function resetMatch() {
  if (S.mode === "puzzle") return loadPuzzle(Math.max(0, S.puzzleIndex));
  const mods = playerMods(S), stg = S.mode === "campaign" ? STAGES[S.campaignStage] : null;
  if (stg) { S.rivalIndex = stg.rivalIndex; S.totalEnds = stg.ends; }
  rstAt = 0;
  Object.assign(S, {
    iceType: rollIceType(), score: [0, 0], endScores: [], energy: [mods.startEnergy, 45], armedSkill: null,
    powerPlayUsed: [false, false], powerPlaySide: 0, skipBroom: null, lastGhost: null, end: 1, hammer: stg ? (stg.hammer === 0 ? 0 : 1) : 1, extraEnd: false,
    running: null, paused: false, showGameOverMenu: false, puzzleResult: null, banner: null, lastCoinGain: 0,
  });
  resetEnd();
}

function castSkill(slotIdx) {
  const sk = skOn() && teamSkills(S)[slotIdx];
  if (!sk) return;
  if (S.phase === "aim" && humTurn()) {
    if (sk.phase === "sliding") { S.message = `✦ ${sk.label} (${sk.key}) triggers mid-slide!`; return; }
    const t = S.mode === "2p" ? S.turn : 0;
    if (S.armedSkill === sk.id) { S.armedSkill = null; gainEn(t, sk.cost); S.message = `${sk.label} unarmed — ${sk.cost} EN refunded.`; return; }
    if (S.armedSkill) { const p = teamSkills(S).find((s) => s.id === S.armedSkill); if (p) gainEn(t, p.cost); S.armedSkill = null; }
    if ((S.energy[t] || 0) < sk.cost) { S.message = `Need ${sk.cost} EN for ${sk.label}!`; return; }
    S.energy[t] -= sk.cost; S.armedSkill = sk.id; chime(true); S.message = `✦ Armed ${sk.label}: ${sk.desc}`; return;
  }
  if (S.phase === "sliding" && humBrush() && S.running?.live) {
    const r = S.running, t = S.mode === "2p" ? r.team : 0;
    if (r.usedMidSkill || (S.energy[t] || 0) < sk.cost) { S.message = r.usedMidSkill ? "Already cast a mid-slide skill!" : `Need ${sk.cost} EN for ${sk.label}!`; return; }
    S.energy[t] -= sk.cost; r.usedMidSkill = true; r.activeSkill = sk.id;
    r.skillTimer = { freeze: 0.68, deadpin: 0.72, turbo: 0.92, curl: 0.95, eagle: 1.05, heavy: 4, quake: 4.5 }[sk.id] || 0.8;
    if (sk.id === "heavy") r.mass = Math.max(r.mass, 1.95);
    if (sk.id === "quake") { r.mass = Math.max(r.mass, 2.25); r.quakeShock = true; }
    S.message = `✦ ${sk.label} — ${sk.desc}`; boom(r, 0.75); chime(true);
  }
}

const startKick = (angle) => { S.phase = "kick"; S.kick = { angle, prog: 0, x: HACK.x }; setCam("follow"); S.message = "Kicking out — release in GREEN sweet spot before Near Hog!"; ensureAudio(); };
function hogFault() {
  if (S.mode === "doubles" && S.thrown === 0 && S.hammer === 0 && S.powerPlaySide) S.powerPlayUsed[0] = true;
  S.armedSkill = S.kick = null;
  const g = Object.assign(makeStone(S.turn, NHX + 12, HACK.y), { live: false, hogFault: true });
  S.stones.push(g); S.running = g; S.faultToast = { text: "⚠ NEAR HOG-LINE VIOLATION — RELEASED PAST HOG LINE!", timer: 2.6 };
  chime(false); finishDelivery(true);
}
function releaseKick() {
  if (S.phase !== "kick" || !S.kick) return;
  const { angle, prog, x } = S.kick; S.kick = null;
  if (prog > 0.91) return hogFault();
  const sw = prog >= 0.64 && prog <= 0.84, err = sw ? 0 : prog < 0.64 ? 0.64 - prog : (prog - 0.84) * 1.4;
  deliver(angle, clp(S.aim.power * (sw ? 1 : prog < 0.64 ? 1 - err * 0.11 : 1 + err * 0.08), PMIN, PMAX), S.aim.spin, null, null, { perfect: sw, wobbleScale: sw ? 0 : 1 + err * 2.1, startX: x });
}

function deliver(angle, power, spin, aiCall = null, aiSkill = null, ko = null) {
  if (S.mode === "doubles" && S.thrown === 0 && S.hammer === 0 && S.powerPlaySide) S.powerPlayUsed[0] = true;
  fgzSnap = capturePreShotState(S.stones, S.iceGrid, S.turn, S.mode, S.thrown);
  const ws = ko ? ko.wobbleScale : 1;
  if (humTurn() && S.mode !== "puzzle" && S.aimAssist !== "assist" && ws > 0) {
    const wob = () => RND() + RND() - 1, wm = (S.aimAssist === "pro" ? 1.55 : 1) * (S.turn === 0 ? playerMods(S).wobbleMult : 1) * ws;
    angle += wob() * 0.0022 * wm; power = clp(power * (1 + wob() * 0.011 * wm), PMIN, PMAX);
  }
  const sx = ko?.startX ?? HACK.x, spd = sx > HACK.x ? Math.sqrt(Math.max(160000, power * power - 2 * ICE_FRICTION * ii(S).frictionMult * (sx - HACK.x))) : power;
  const st = Object.assign(makeStone(S.turn, sx, HACK.y + Math.tan(angle) * (sx - HACK.x)), { vx: Math.cos(angle) * spd, vy: Math.sin(angle) * spd, spin, angle: spin * 0.7 });
  if (S.turn === 0 && S.mode !== "puzzle") { const m = playerMods(S); Object.assign(st, { mass: m.baseMass, curlBoost: m.baseCurl, carveMult: m.carveMult, sweepFriction: m.sweepFriction, scrubRadius: m.scrubRadius }); }
  const ch = humTurn() ? S.armedSkill : aiSkill; S.armedSkill = null;
  if (skOn() && ch) {
    st.activeSkill = ch;
    if (ch === "curl" || ch === "eagle") { st.curlBoost *= ch === "eagle" ? 1.72 : 1.55; st.skillTimer = 7; }
    if (ch === "heavy" || ch === "quake") { st.mass = Math.max(st.mass, ch === "quake" ? 2.25 : 1.95); st.quakeShock = ch === "quake"; st.skillTimer = 8; }
    boom(st, 0.6);
  }
  if (ko?.perfect) { gainEn(S.mode === "2p" ? S.turn : 0, 12); boom(st, 0.55); chime(true); }
  S.stones.push(st); S.running = st; clearSweep(); aiP = null;
  Object.assign(S, { phase: "sliding", aiCall, slowMo: 0 }); setCam("follow");
  const t = ti(S, S.turn);
  S.message = ko?.perfect ? `✦ PERFECT HOG-LINE RELEASE! ${t.name} away — Space sweeps, Q/E steers!`
    : !humBrush() && aiSkill ? `✦ ${t.name} unleashes ${RIVALS[S.rivalIndex ?? 0].skillName.toUpperCase()}!`
      : humBrush() ? `${t.name} away — Space sweeps, Q/E steers${skOn() ? ", 1/2/3 skill" : ""}!` : `${t.name} calls: ${aiCall?.label ?? "Delivery"}.`;
  ensureAudio();
}

function finishDelivery(hf = false) {
  const r = S.running, fgz = !hf && enforceFreeGuardZone(fgzSnap, S.iceGrid, r); fgzSnap = null;
  if (fgz) {
    const ft = S.mode === "doubles" ? "⚠ MIXED DOUBLES 3-ROCK RULE — STONES RESTORED!" : "⚠ 5-ROCK FREE GUARD VIOLATION — STONES RESTORED!";
    S.faultToast = { text: ft, timer: 2.6 }; S.message = ft; chime(false);
  }
  const rem = !hf && !fgz && r && enforceHogLine(r);
  if (rem) { S.faultToast = { text: "⚠ SHORT OF FAR HOG LINE — STONE REMOVED", timer: 2.1 }; S.message = "Short of the hog line — stone removed."; }
  if (hf) S.message = "Near hog-line violation — stone removed!";
  if (r && !hf && !fgz && !rem && inHouse(r)) gainEn(r.team, (distanceToButton(r) <= 58 ? 26 : 16) * (r.team === 0 ? playerMods(S).chargeMult : 1));
  if (r?.trail?.length >= 3 && !fgz && !hf) {
    if ((S.mode === "practice" || S.mode === "puzzle") && isHum(S.mode, r.team)) {
      S.lastGhost = { team: r.team, pts: r.trail.map((p) => ({ x: p.x, y: p.y, swept: p.swept })), end: r.live ? { x: r.x, y: r.y } : null, angle: r.angle };
    }
    if (r.trail.some((p) => !p.swept)) S.frostTracks.push({ team: r.team, pts: r.trail.map((p) => ({ x: p.x, y: p.y })) });
    r.trailFade = 1;
  }
  if (r) { r.activeSkill = null; r.skillTimer = 0; }
  Object.assign(S, { iceVersion: S.iceVersion + 1, running: null, aiCall: null, slowMo: 0, thrown: S.thrown + 1 });
  clearSweep(); setRumble(0, false); updCount();

  if (S.mode === "puzzle") {
    const res = PUZZLES[S.puzzleIndex].rate(S.stones), prev = S.puzzleStars[S.puzzleIndex] || 0, earn = res.stars > prev ? (res.stars - prev) * 25 : 0;
    if (earn) { S.puzzleStars[S.puzzleIndex] = res.stars; S.coins += earn; saveProg(); }
    Object.assign(S, { lastCoinGain: earn, puzzleResult: res, phase: "matchOver", showGameOverMenu: true, menuFocus: 0, message: res.summary });
    setCam("settle", HCX); chime(res.stars > 0); return;
  }
  if (S.mode === "practice") {
    S.turn = S.thrown % 2; S.phase = "aim"; setCam("return", KCX, 0.6);
    if (!rem && !hf) S.message = `Practice #${S.thrown + 1} (${ii(S).name}). Ghost updated — C resurfaces.`;
    return;
  }
  const tot = stonesPerEnd(S.mode) * 2;
  if (S.thrown >= tot) return finishEnd();
  S.turn = turnForThrown(S.thrown, S.hammer); S.phase = "aim"; setCam("return", KCX, 0.65);
  if (!humTurn()) { aiT = 1.25; aiP = null; S.message = `${ti(S, 1).name} skip reading ${ii(S).short} ice…`; }
  else if (!rem && !fgz && !hf) S.message = S.thrown >= tot - 1 ? "Final hammer stone — heartbeat time!" : "Your stone. Ride frost or sweep clean.";
}

function finishEnd() {
  const cal = !calDone && needsCaliperMeasure(S.stones);
  if (cal) { S.phase = "measure"; S.caliper = { ...cal, timer: 1.35, duration: 1.35, ticked: false }; setCam("settle", HCX); S.message = "Too close to call — Official Micrometer Measure!"; clack(0.4); return; }
  const st = settleEnd(S), t0 = ti(S, 0), t1 = ti(S, 1);
  S.score = st.score; S.hammer = st.hammer; S.endScores.push(st.result); setCam("settle", HCX);
  chime(S.mode === "2p" ? st.result.team >= 0 : st.result.team === 0);

  if (st.over) {
    S.phase = "matchOver";
    const won = st.winner === 0; let fc = false, note = "";
    if (S.mode === "campaign" && won) {
      if (S.campaignStage >= S.campaignCleared) { fc = true; S.campaignCleared = Math.min(STAGES.length, S.campaignStage + 1); }
      S.unlockedRivals = Math.max(S.unlockedRivals, Math.min(4, S.rivalIndex + 2));
      note = S.campaignStage === 7 ? " · Campaign Champion!" : ` · Stage ${S.campaignStage + 1} Cleared!`;
    } else if ((S.mode === "ai" || S.mode === "doubles") && won) {
      if (S.rivalIndex + 2 > S.unlockedRivals && S.rivalIndex < 3) { S.unlockedRivals = Math.min(4, S.rivalIndex + 2); note = ` · Unlocked ${RIVALS[S.rivalIndex + 1].name}!`; }
      else if (S.rivalIndex === 3) { S.unlockedRivals = 4; note = S.mode === "doubles" ? " · Doubles Crown!" : " · Tournament Champion!"; }
    }
    const earn = computeMatchCoins(S, won, fc), cs = earn > 0 ? ` · +${earn} COINS` : "";
    S.lastCoinGain = earn; S.coins += earn; saveProg();
    S.banner = { title: S.mode === "2p" ? `${ti(S, st.winner).name} WINS THE SHEET` : won ? `${t0.name} DEFEATS ${t1.name}` : `${t1.name} TAKES THE MATCH`, sub: `${t0.name} ${S.score[0]} : ${S.score[1]} ${t1.name}${cs}${note}`, hint: "Click or press Space to continue" };
    S.message = won ? `Victory over ${t1.name}!${cs}${note}` : `${t1.name} prevailed${cs}.`;
    S.showGameOverMenu = true; S.menuFocus = 0; return;
  }
  brkT = 3.4; Object.assign(S, { extraEnd: st.extraEnd, phase: "endBreak" });
  S.banner = { title: S.extraEnd ? "TIED — EXTRA END!" : `END ${S.end} — ${endSummary(S.stones, S)}`, sub: `${t0.name} ${S.score[0]} : ${S.score[1]} ${t1.name} · hammer to ${ti(S, S.hammer).name}`, hint: `Next end: ${ii(S).short} · Centre pebble wear ${Math.round(Math.min(1, S.end / 7) * 100)}% — click or Space` };
}

function boom({ x, y, nx = 1, ny = 0 }, str) {
  S.particles.push({ x, y, life: 1, ring: true, maxR: 34 + str * 28 });
  if (str > 0.35) S.particles.push({ x, y, life: 0.78, ring: true, maxR: 22 + str * 18 });
  for (let i = 0, n = Math.round(8 + str * 14); i < n; i++) {
    const a = Math.atan2(ny, nx) + 1.57 * (i % 2 ? -1 : 1) * (0.4 + RND() * 0.9) + (RND() - 0.5) * 0.7, v = 45 + RND() * 140 * str;
    S.particles.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 0.72 + RND() * 0.45, shard: i % 3 !== 2, size: 3.4 + RND() * 3.6 * str, rot: RND() * 6.28, vrot: (RND() - 0.5) * 14 });
  }
}
function spray(dt) {
  const r = S.running;
  if (!r || (!S.sweeping && r.activeSkill !== "turbo") || speedOf(r) <= 22) return;
  const spd = speedOf(r), dx = r.vx / spd, dy = r.vy / spd;
  for (let i = 0; i < Math.max(1, Math.round(dt * 90)); i++) {
    const lat = (RND() - 0.5) * 44 + (S.sweepSide || 0) * 15, f = 42 + RND() * 72, s = (RND() - 0.5) * 58;
    S.particles.push({ x: r.x + dx * 32 - dy * lat, y: r.y + dy * 32 + dx * lat, vx: -dx * f - dy * s, vy: -dy * f + dx * s, life: 0.34 + RND() * 0.3, shard: RND() < 0.25, size: 2.8, rot: RND() * 6.28, vrot: 6 });
  }
  if (S.particles.length > 340) S.particles.splice(0, S.particles.length - 340);
}

function update(dt) {
  if (S.faultToast && (S.faultToast.timer -= dt) <= 0) S.faultToast = null;
  if (!S.camera.overview && S.camera.mode !== "manual") {
    if (S.phase !== "sliding" && S.phase !== "kick" && S.camera.mode !== "follow" && S.camera.holdTimer > 0) S.camera.holdTimer -= dt;
    else {
      const tx = S.camera.mode === "settle" ? HCX : (S.camera.targetX ?? KCX);
      S.camera.x = nextCameraX(S, dt);
      if (S.phase !== "sliding" && S.phase !== "kick" && S.camera.mode === "return" && S.camera.x === tx) S.camera.mode = "manual";
    }
  }
  for (const s of S.stones) if (s.trailFade > 0 && s !== S.running) s.trailFade = Math.max(0, s.trailFade - dt * 0.28);
  S.particles = S.particles.filter((p) => (p.life -= dt * 1.55) > 0);
  for (const p of S.particles) if (!p.ring) { p.x += p.vx * dt; p.y += p.vy * dt; if (p.vrot) p.rot = (p.rot || 0) + p.vrot * dt; }

  const clutch = S.mode === "puzzle" || (["ai", "campaign", "2p", "doubles"].includes(S.mode) && S.thrown === stonesPerEnd(S.mode) * 2 - 1);
  if (clutch && ["aim", "kick", "sliding"].includes(S.phase) && (hbT -= dt) <= 0) { const near = S.running && S.running.x > HOUSE.x - 420; heartbeat(near ? 1.2 : 0.85); hbT = near ? 0.74 : 1.05; }
  if (S.phase === "kick" && S.kick) { S.kick.prog += dt * 0.78; S.kick.x = HACK.x + S.kick.prog * (NHX + 38 - HACK.x); if (S.kick.prog >= 1) hogFault(); return; }
  if (S.phase === "measure" && S.caliper) {
    S.caliper.timer -= dt;
    if (!S.caliper.ticked && S.caliper.timer < S.caliper.duration * 0.5) { S.caliper.ticked = true; clack(0.32); }
    if (S.caliper.timer <= 0) { calDone = true; S.caliper = null; finishEnd(); }
    return;
  }
  if (S.phase === "sliding") {
    const r = S.running, ice = { ...ii(S), wear: pebbleWearOf(S) }, mods = playerMods(S);
    if (["ai", "campaign", "doubles"].includes(S.mode) && r?.team === 1) {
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
      if (S.sweeping) gainEn(r.team, simDt * 15 * (r.team === 0 ? mods.chargeMult : 1));
      if (r.frostLoad > 0.35) gainEn(r.team, simDt * 8 * (r.team === 0 ? mods.frostChargeMult : 1));
    }
    spray(simDt);
    const prevSc = r?.scrubbedCells || 0;
    stepStones(S.stones, simDt, S.sweeping, S.running, S.sweepSide, S.iceGrid, ice);
    if (r && (r.scrubbedCells || 0) > prevSc) S.iceVersion += 1;
    let loud = 0;
    for (const s of S.stones) if (s.clack) {
      loud = Math.max(loud, s.clack); if (r) gainEn(r.team, s.clack * 9 * (r.team === 0 ? mods.hitChargeMult : 1));
      if (r?.quakeShock) S.iceVersion += 1;
      boom(s.impactAt || s, s.clack); s.clack = 0; s.impactAt = null;
    }
    if (loud) clack(loud);
    setRumble(S.running ? speedOf(S.running) / 1450 : 0, S.sweeping); updCount();
    if (!anyMoving(S.stones)) finishDelivery();
  } else if (S.phase === "aim" && !humTurn()) {
    if (!aiP) aiP = createPlanner(S, Math.random);
    aiP.step(6); aiT -= dt;
    if (aiT <= 0 && aiP.done) {
      const p = aiP.plan, sk = chooseAiPreSkill(S, p);
      if (sk) S.energy[1] = Math.max(0, S.energy[1] - RIVALS[S.rivalIndex ?? 0].skillCost);
      deliver(p.angle, p.power, p.spin, { kind: p.kind, targetX: p.targetX, label: p.label, power: p.power }, sk);
    }
  } else if (S.phase === "endBreak" && (brkT -= dt) <= 0) advanceEnd();
}

const advanceEnd = () => { S.end += 1; resetEnd(); };
const clearPractice = () => { if (S.mode === "practice") { S.iceType = rollIceType(); S.lastGhost = null; resetEnd(); S.message = `Sheet resurfaced · New random ice: ${ii(S).name}!`; } };
const launch = (mode) => { S.mode = mode; S.screen = "game"; S.paused = S.showHelp = false; setDrawer(null); resetMatch(); };
const startTour = (idx = S.rivalIndex, mode = "ai") => { S.rivalIndex = clp(idx, 0, S.unlockedRivals - 1); if (mode === "doubles") S.totalEnds = 4; launch(mode); };
const startCamp = (idx = S.campaignStage) => { if (idx <= S.campaignCleared) { S.campaignStage = clp(idx, 0, STAGES.length - 1); launch("campaign"); } };
const quitToMenu = (d = null) => { S.paused = S.showGameOverMenu = S.showHelp = false; S.screen = "menu"; setDrawer(d); setRumble(0, false); };

function buyUpgrade(id) {
  const lvl = S.upgrades[id] || 0, cost = upgradeCost(id, lvl);
  if (cost === null || S.coins < cost) return chime(false);
  S.coins -= cost; S.upgrades[id] = lvl + 1; saveProg(); chime(true);
}
function stepSet(id, dir = 1) {
  if (id === "ruleset") { S.ruleset = S.ruleset === "skill" ? "classic" : "skill"; S.armedSkill = null; return true; }
  if (id === "releaseMode") { S.releaseMode = S.releaseMode === "meter" ? "auto" : "meter"; if (S.phase === "kick") { S.phase = "aim"; S.kick = null; } saveProg(); return true; }
  if (id === "aimAssist") { const o = ["normal", "pro", "assist"]; S.aimAssist = o[(o.indexOf(S.aimAssist || "normal") + dir + 3) % 3]; saveProg(); return true; }
  if (id === "ends") { S.totalEnds = S.totalEnds === 8 ? 4 : 8; if (S.screen === "game" && ["ai", "2p", "doubles"].includes(S.mode)) { const kp = S.paused; resetMatch(); S.paused = kp; } return true; }
  return false;
}
function activateOverlay(id) {
  ensureAudio();
  const [pfx, arg] = id.split(":"), n = +arg;
  if (pfx === "rival") { if (n < S.unlockedRivals) { if (S.rivalIndex === n) startTour(n, "ai"); else S.rivalIndex = n; } return; }
  if (pfx === "team") { S.teamIndex = clp(n, 0, CLUBS.length - 1); saveProg(); chime(true); return; }
  if (pfx === "upgrade") return buyUpgrade(arg);
  if (pfx === "stage") return startCamp(n);
  if (pfx === "puzzle") { S.screen = "game"; return loadPuzzle(n); }
  if (["ruleset", "ends", "aimAssist", "releaseMode"].includes(id)) return stepSet(id, 1);
  if (id.endsWith("FromGame")) return quitToMenu(id.replace("FromGame", ""));
  ({
    start: () => startTour(S.rivalIndex, "ai"), doubles: () => startTour(S.rivalIndex, "doubles"),
    campaign: () => setDrawer("campaign"), club: () => setDrawer("club"), puzzles: () => setDrawer("puzzles"), closeDrawer: () => setDrawer(null), closePuzzles: () => setDrawer(null),
    nextStage: () => startCamp(Math.min(STAGES.length - 1, S.campaignStage + 1)),
    nextRival: () => startTour(Math.min(3, S.rivalIndex + 1), S.mode === "doubles" ? "doubles" : "ai"),
    nextPuzzle: () => loadPuzzle(Math.min(PUZZLES.length - 1, S.puzzleIndex + 1)),
    practice: () => launch("practice"), hotseat: () => launch("2p"), mute: () => { toggleMute(); S.muted = isMuted(); },
    help: () => { S.showHelp = true; }, resume: () => { S.paused = false; }, restart: () => { S.screen = "game"; resetMatch(); }, rematch: () => { S.screen = "game"; resetMatch(); }, quit: () => quitToMenu(null),
  })[id]?.();
}

const inBox = (p, b) => p.x >= b.x && p.x <= b.x + b.w && p.y >= b.y && p.y <= b.y + b.h;
const ovAt = (p) => { const b = overlayButtons(S), i = b.findIndex((x) => inBox(p, x)); return i >= 0 ? { box: b[i], idx: i } : null; };
const ovOpen = () => overlayButtons(S).length > 0;
const ptOf = (e) => { const r = canvas.getBoundingClientRect(); return { x: (e.clientX - r.left) / r.width * 1280, y: (e.clientY - r.top) / r.height * 720 }; };
const inAim = (p) => p.x >= SS.x && p.x <= ST.x - 4 && p.y >= SS.y && p.y <= SS.y + SS.h;

function setBroom(wx, wy) {
  const x = clp(wx, HOG_LINE_X - 180, BACK_LINE_X - 16), y = clp(wy, SHEET.y + 24, SHEET.y + SHEET.height - 24);
  if (S.skipBroom && Math.hypot(S.skipBroom.x - x, S.skipBroom.y - y) < 24) { S.skipBroom = null; S.message = "Skip's target broom cleared."; return; }
  S.skipBroom = { x, y }; S.message = computeSkipCall(S)?.text || "Skip's broom placed.";
}
function cycleBroom() {
  const sh = S.countingStone, sp = [sh ? { x: sh.x - 28, y: sh.y } : { x: HOUSE.x, y: HOUSE.y }, { x: HOUSE.x - 8, y: HOUSE.y - 46 }, { x: HOUSE.x - 8, y: HOUSE.y + 46 }, { x: HOUSE.x - 275, y: HOUSE.y }, null];
  const cur = !S.skipBroom ? -1 : sp.findIndex((q) => q && Math.hypot(q.x - S.skipBroom.x, q.y - S.skipBroom.y) < 18);
  S.skipBroom = sp[(cur + 1) % sp.length]; S.message = S.skipBroom ? (computeSkipCall(S)?.text || "Skip's broom placed.") : "Skip's target broom cleared.";
}
function reqRestart() {
  if (S.mode === "puzzle" || S.mode === "practice" || S.phase === "matchOver") return resetMatch();
  const now = performance.now();
  if (rstAt > now) resetMatch(); else { rstAt = now + 3000; S.message = "Restart match? Press R again to confirm."; }
}
const setSpin = (spin) => { S.aim.spin = spin; if (S.phase === "aim" && humTurn()) S.message = S.skipBroom ? computeSkipCall(S).text : `Spin: ${!spin ? "Straight (↑)" : spin > 0 ? "In-turn ↻" : "Out-turn ↺"}.`; };
const houseJump = () => { const atH = S.camera.x > (KCX + HCX) / 2; jumpCam(atH ? KCX : HCX); S.message = atH ? "Camera at Hack." : "House view (R-click / T sets Skip's Broom)."; };
function chipAt(p) {
  const v = viewOf(S);
  if (v.overview || S.banner) return null;
  return SHEET_CY - (HOUSE.x - v.camX) * v.s < SS.y + 16 && inBox(p, EDGE_CHIPS.top) ? "chipHouse" : SHEET_CY - (HACK.x - v.camX) * v.s > SS.y + SS.h - 16 && inBox(p, EDGE_CHIPS.bottom) ? "chipHack" : null;
}
const canPP = () => S.mode === "doubles" && S.thrown === 0 && S.hammer === 0 && !S.powerPlayUsed[0];
const btnAt = (p) => BUTTONS.find((b) => (!b.practiceOnly || S.mode === "practice") && (!b.doublesOnly || canPP()) && (!b.skillOnly || skOn()) && inBox(p, b));
const setWt = (p) => { S.aim.power = Math.round(PMIN + clp((p.x - WS.x) / WS.w, 0, 1) * (PMAX - PMIN)); };
const setScr = (p) => { setCam("manual"); S.camera.x = clp(KCX + (1 - clp((p.y - ST.y) / ST.h, 0, 1)) * (HCX - KCX), KCX, HCX); };
const skipMeasure = () => { calDone = true; S.caliper = null; finishEnd(); };
const throwAt = (a) => (S.releaseMode === "meter" ? startKick(a) : deliver(a, S.aim.power, S.aim.spin));

function pressBtn(id) {
  ensureAudio();
  if (id.startsWith("skill:")) return castSkill(Number(id.split(":")[1]));
  if (id === "pause" && S.screen === "game" && !S.showGameOverMenu) { S.paused = !S.paused; S.menuFocus = 0; clearSweep(); return; }
  ({
    help: () => { S.showHelp = !S.showHelp; }, view: houseJump, housePip: houseJump, powerPlay: togglePP,
    kickToggle: () => { stepSet("releaseMode", 1); S.message = `Release Timing: ${S.releaseMode.toUpperCase()} (${S.releaseMode === "meter" ? "sweet-spot bar" : "instant"}).`; },
    chipHouse: () => jumpCam(HCX), chipHack: () => jumpCam(KCX), spinLeft: () => setSpin(-1), spinStraight: () => setSpin(0), spinRight: () => setSpin(1), clearIce: clearPractice,
  })[id]?.();
}

on(canvas, "contextmenu", (e) => { e.preventDefault(); if (S.screen === "game" && !S.showHelp && !ovOpen()) { const p = ptOf(e), w = inBox(p, INSET) ? insetToWorld(p) : inAim(p) ? screenToWorld(S, p) : null; if (w) setBroom(w.x, w.y); } });
on(canvas, "mousedown", (e) => {
  if (e.button !== 0 || S.showHelp || ovOpen()) return;
  const p = ptOf(e);
  if (S.phase === "kick") { releaseKick(); noClick = true; return; }
  if (inBox(p, WS)) { drag = { k: "w" }; setWt(p); noClick = true; return; }
  if (inBox(p, ST)) { drag = { k: "s" }; setScr(p); noClick = true; return; }
  if (chipAt(p)) return;
  const box = btnAt(p);
  if (box?.id.startsWith("skill:")) return;
  if (S.phase === "sliding" && humBrush() && (!box || ["sweep", "sweepL", "sweepR"].includes(box.id))) { swIn.ms = box?.id === "sweepL" ? -1 : box?.id === "sweepR" ? 1 : 0; syncSweep(); ensureAudio(); return; }
  if (!box && inAim(p) && S.phase !== "sliding") drag = { k: "p", sx: p.x, sy: p.y, cx: viewOf(S).camX, mv: false };
});
on(window, "mousemove", (e) => {
  const p = ptOf(e);
  if (S.showHelp) { canvas.style.cursor = "pointer"; return; }
  if (ovOpen()) { const h = ovAt(p); if (h) S.menuFocus = h.idx; canvas.style.cursor = h ? "pointer" : "default"; return; }
  if (drag) {
    if (drag.k === "w") return setWt(p);
    if (drag.k === "s") return setScr(p);
    if (!drag.mv && Math.hypot(p.x - drag.sx, p.y - drag.sy) > 6) { drag.mv = true; noClick = true; }
    if (drag.mv) { canvas.style.cursor = "grabbing"; setCam("manual"); S.camera.x = clp(drag.cx + (p.y - drag.sy) / viewOf(S).s, KCX, HCX); return; }
  }
  canvas.style.cursor = (inBox(p, WS) || inBox(p, ST) || chipAt(p) || btnAt(p)) ? "pointer" : inAim(p) ? "crosshair" : "default";
  if (S.phase === "aim" && humTurn() && inAim(p)) S.aim.angle = screenAimAngle(S, p);
});
on(window, "mouseup", () => { drag = null; if (swIn.ms !== null) { swIn.ms = null; syncSweep(); } });
on(canvas, "wheel", (e) => {
  e.preventDefault();
  if (S.showHelp || ovOpen()) return;
  const p = ptOf(e);
  if (!e.shiftKey && p.x >= SS.x && p.x <= SS.x + SS.w) {
    if (S.phase !== "sliding" && S.phase !== "kick") { setCam("manual"); S.camera.x = clp(S.camera.x - (Math.abs(e.deltaY) < 40 ? e.deltaY * 1.9 : Math.sign(e.deltaY) * 115), KCX, HCX); }
    return;
  }
  S.aim.power = clp(S.aim.power - Math.sign(e.deltaY) * 12, PMIN, PMAX);
}, { passive: false });
on(canvas, "click", (e) => {
  ensureAudio();
  if (S.showHelp) { S.showHelp = false; noClick = false; return; }
  if (noClick) { noClick = false; return; }
  const p = ptOf(e);
  if (ovOpen()) { const h = ovAt(p); if (h) { S.menuFocus = h.idx; activateOverlay(h.box.id); } return; }
  if (S.phase === "measure") return skipMeasure();
  if (inBox(p, WS) || inBox(p, ST)) return;
  const ch = chipAt(p); if (ch) return pressBtn(ch);
  const box = btnAt(p); if (box) { if (!["sweep", "sweepL", "sweepR"].includes(box.id)) pressBtn(box.id); return; }
  if (!inAim(p)) return;
  if (S.phase === "matchOver") return resetMatch();
  if (S.phase === "endBreak") return advanceEnd();
  if (S.phase === "aim" && humTurn()) { S.aim.angle = screenAimAngle(S, p); throwAt(S.aim.angle); }
});
on(window, "keydown", (e) => {
  if (e.repeat && !e.code.startsWith("Arrow") && e.code !== "PageUp" && e.code !== "PageDown") return;
  ensureAudio();
  if (e.code === "Escape" && S.showHelp) { S.showHelp = false; return; }
  if (e.code === "KeyH" || e.key === "?") { S.showHelp = !S.showHelp; return; }
  if (S.showHelp) { if (e.code === "Space" || e.code === "Enter") { e.preventDefault(); S.showHelp = false; } return; }
  if (ovOpen()) {
    const b = overlayButtons(S), f = ((S.menuFocus || 0) % b.length + b.length) % b.length, fid = b[f].id, cyc = ["ends", "ruleset", "aimAssist", "releaseMode"].includes(fid);
    if (e.code === "Escape") { if (S.menuDrawer || S.showPuzzleDrawer) setDrawer(null); else if (S.paused) S.paused = false; return; }
    if (e.code === "ArrowDown" || (e.code === "ArrowRight" && !cyc)) S.menuFocus = (f + 1) % b.length;
    else if (e.code === "ArrowUp" || (e.code === "ArrowLeft" && !cyc)) S.menuFocus = (f - 1 + b.length) % b.length;
    else if ((e.code === "ArrowLeft" || e.code === "ArrowRight") && cyc) stepSet(fid, e.code === "ArrowLeft" ? -1 : 1);
    else if (e.code === "Enter" || e.code === "Space") { e.preventDefault(); activateOverlay(fid); }
    return;
  }
  if (e.code === "Space") {
    e.preventDefault();
    if (S.phase === "kick") releaseKick(); else if (S.phase === "measure") skipMeasure();
    else if (S.phase === "sliding" && humBrush()) { swIn.space = true; syncSweep(); }
    else if (S.phase === "aim" && humTurn()) throwAt(S.aim.angle);
    else if (S.phase === "endBreak") advanceEnd(); else if (S.phase === "matchOver") resetMatch();
    return;
  }
  ({
    Escape: () => pressBtn("pause"), KeyP: () => pressBtn("pause"), Digit1: () => castSkill(0), Digit2: () => castSkill(1), Digit3: () => castSkill(2),
    KeyR: reqRestart, KeyC: clearPractice, KeyK: () => pressBtn("kickToggle"), KeyT: cycleBroom, KeyB: togglePP,
    KeyG: () => { S.showGhost = !S.showGhost; S.message = `Ghost replay: ${S.showGhost ? "ON" : "OFF"}.`; },
    KeyM: () => { toggleMute(); S.muted = isMuted(); }, KeyV: () => { if (e.shiftKey) S.camera.overview = !S.camera.overview; else houseJump(); },
    PageUp: () => jumpCam(S.camera.x + 380), PageDown: () => jumpCam(S.camera.x - 380), Home: () => jumpCam(HCX), End: () => jumpCam(KCX),
    KeyQ: () => { if (S.phase === "sliding" && humBrush()) { swIn.q = true; syncSweep(); } }, KeyE: () => { if (S.phase === "sliding" && humBrush()) { swIn.e = true; syncSweep(); } },
    KeyA: () => setSpin(-1), KeyS: () => setSpin(0), KeyD: () => setSpin(1),
    ArrowUp: () => { S.aim.power = Math.min(PMAX, S.aim.power + 10); }, ArrowDown: () => { S.aim.power = Math.max(PMIN, S.aim.power - 10); },
    ArrowLeft: () => { S.aim.angle = clp(S.aim.angle - 0.002, -0.12, 0.12); }, ArrowRight: () => { S.aim.angle = clp(S.aim.angle + 0.002, -0.12, 0.12); },
  })[e.code]?.();
});
on(window, "keyup", (e) => { if (e.code === "Space") swIn.space = false; if (e.code === "KeyQ") swIn.q = false; if (e.code === "KeyE") swIn.e = false; syncSweep(); });
on(window, "blur", () => { drag = null; clearSweep(); setRumble(0, false); });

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
