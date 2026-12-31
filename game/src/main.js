// Aurora Sheet — Random Initial Ice + 3 Local Ice States, 4 Teams, 8-Stage Campaign & Coin Upgrades.
import {
  CAMPAIGN_STAGES, DEFAULT_ENDS, HACK, HACK_CAM_X, HOUSE, HOUSE_CAM_X,
  PLAYER_TEAMS, POWER_MAX, POWER_MIN, RIVALS, STONES_PER_END, UPGRADES,
  iceInfo, playerMods, rollIceType, teamInfo, teamSkills, upgradeCost,
} from "./config.js";
import {
  anyMoving, createIceGrid, distanceToButton, enforceHogLine, inHouse, makeStone,
  restoreGuards, scoreEnd, seedInitialIce, snapshotGuards, speedOf, stampIceDisc, stepStones,
} from "./physics.js";
import { chooseAiPreSkill, createPlanner, endSummary, shouldAiMidSkill, shouldAiSweep } from "./ai.js";
import { computeMatchCoins, firstThrower, isHumanControlled, settleEnd, turnForThrown, turnLabel } from "./match.js";
import { PUZZLES, buildPuzzleState } from "./puzzles.js";
import {
  BUTTONS, EDGE_CHIPS, SCROLL_TRACK, SHEET_CY, SHEET_SCREEN, WEIGHT_SLIDER,
  nextCameraX, overlayButtons, render, screenAimAngle, viewOf,
} from "./render.js";
import { buildScene } from "./scenes.js";
import { chime, clack, ensureAudio, heartbeat, isMuted, setRumble, toggleMute } from "./audio.js";

const canvas = document.getElementById("rink"), ctx = canvas.getContext("2d");
const params = new URLSearchParams(location.search);
const camAt = (x, targetX = x, mode = "manual", holdTimer = 0) => ({ x, targetX, mode, holdTimer, overview: false });

function fitCanvas() {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = 1280 * dpr; canvas.height = 720 * dpr; canvas.dataset.dpr = dpr;
}
fitCanvas();
window.addEventListener("resize", fitCanvas);

const KEY = "aurora_sheet_progress_v2";
function loadProgress() {
  const def = { unlockedRivals: 1, puzzleStars: [0, 0, 0, 0, 0, 0], coins: 60, teamIndex: 0, campaignCleared: 0, aimAssist: "normal", upgrades: { sight: 0, carve: 0, brush: 0, spirit: 0 } };
  try {
    const j = JSON.parse(localStorage.getItem(KEY) || localStorage.getItem("aurora_sheet_progress_v1") || "null");
    if (!j) return def;
    const up = {};
    for (const u of UPGRADES) up[u.id] = Math.max(0, Math.min(u.max, Number(j.upgrades?.[u.id]) || 0));
    const aa = ["normal", "pro", "assist"].includes(j.aimAssist) ? j.aimAssist : "normal";
    return {
      unlockedRivals: Math.max(1, Math.min(4, Number(j.unlockedRivals) || 1)),
      puzzleStars: Array.from({ length: PUZZLES.length }, (_, i) => Math.max(0, Math.min(3, Number(j.puzzleStars?.[i]) || 0))),
      coins: Math.max(0, Math.floor(Number(j.coins ?? 60) || 0)),
      teamIndex: Math.max(0, Math.min(PLAYER_TEAMS.length - 1, Number(j.teamIndex) || 0)),
      campaignCleared: Math.max(0, Math.min(CAMPAIGN_STAGES.length, Number(j.campaignCleared) || 0)),
      aimAssist: aa, upgrades: up,
    };
  } catch { return def; }
}

const initProg = loadProgress();
const S = {
  phase: "aim", screen: "menu", paused: false, menuFocus: 0, menuDrawer: null,
  showGameOverMenu: false, showPuzzleDrawer: false, showHelp: false,
  mode: "ai", ruleset: "skill", aimAssist: initProg.aimAssist, iceType: "pebble",
  teamIndex: initProg.teamIndex, coins: initProg.coins, lastCoinGain: 0,
  upgrades: initProg.upgrades, campaignStage: Math.min(CAMPAIGN_STAGES.length - 1, initProg.campaignCleared),
  campaignCleared: initProg.campaignCleared, energy: [45, 45], armedSkill: null,
  totalEnds: DEFAULT_ENDS, rivalIndex: 0, unlockedRivals: initProg.unlockedRivals,
  puzzleIndex: 0, puzzleStars: initProg.puzzleStars, puzzleResult: null,
  stones: [], iceGrid: createIceGrid(), frostTracks: [], iceVersion: 1,
  thrown: 0, turn: 0, hammer: 1, end: 1, score: [0, 0], endScores: [],
  aim: { angle: -0.025, power: 986, spin: 1 }, running: null,
  sweeping: false, sweepSide: 0, aiCall: null, aiTimer: 0, aiPlanner: null,
  camera: camAt(HACK_CAM_X), message: "", banner: null, countingStone: null,
  breakTimer: 0, extraEnd: false, particles: [], confirmRestartUntil: 0,
  muted: false, guardSnapshot: null, slowMo: 0, heartbeatTimer: 0.6,
};

function saveProgress() {
  try {
    localStorage.setItem(KEY, JSON.stringify({
      unlockedRivals: S.unlockedRivals, puzzleStars: S.puzzleStars, coins: S.coins,
      teamIndex: S.teamIndex, campaignCleared: S.campaignCleared, aimAssist: S.aimAssist, upgrades: S.upgrades,
    }));
  } catch {}
}

const swIn = { space: false, q: false, e: false, mouseSide: null };
const humanTurn = () => isHumanControlled(S.mode, S.turn);
const humanBrush = () => S.running && isHumanControlled(S.mode, S.running.team);
const clampCam = (x) => Math.max(HACK_CAM_X, Math.min(HOUSE_CAM_X, x));
const skillEnabled = () => S.ruleset === "skill" && S.mode !== "puzzle";

function syncSweep() {
  if (S.phase !== "sliding" || !humanBrush()) return;
  S.sweeping = Boolean(swIn.space || swIn.q || swIn.e || swIn.mouseSide !== null);
  S.sweepSide = swIn.q ? -1 : swIn.e ? 1 : (swIn.mouseSide ?? 0);
}
function clearSweep() { swIn.space = swIn.q = swIn.e = false; swIn.mouseSide = null; S.sweeping = false; S.sweepSide = 0; }
function gainEnergy(t, amt) { if (skillEnabled() && (t === 0 || t === 1)) S.energy[t] = Math.max(0, Math.min(100, (S.energy[t] || 0) + amt)); }
const jumpCam = (tx) => Object.assign(S.camera, { overview: false, targetX: clampCam(tx), mode: "return", holdTimer: 0 });
const setDrawer = (d) => { S.menuDrawer = d; S.showPuzzleDrawer = d === "puzzles"; S.menuFocus = 0; };
const updateCounting = () => { S.countingStone = scoreEnd(S.stones).counting[0]?.stone || null; };

function resetEnd() {
  const ice = iceInfo(S), stg = S.mode === "campaign" ? CAMPAIGN_STAGES[S.campaignStage] : null;
  const iceGrid = createIceGrid(), frostTracks = [], stones = [];
  const veins = (ice.veins || 0) + (stg?.extraVeins || 0);
  if (veins > 0) seedInitialIce(iceGrid, frostTracks, veins);
  for (const [t, dx, y] of stg?.preset || []) {
    const st = makeStone(t, HOUSE.x + dx, y); st.angle = ((HOUSE.x + dx) * 7 + y * 13) % 6.28; stones.push(st);
  }
  Object.assign(S, {
    stones, iceGrid, frostTracks, iceVersion: S.iceVersion + 1,
    thrown: 0, turn: S.mode === "practice" ? 0 : firstThrower(S.hammer),
    phase: "aim", armedSkill: null, banner: null, countingStone: null,
    particles: [], aiPlanner: null, aiCall: null, slowMo: 0, heartbeatTimer: 0.7,
    camera: stg?.preset ? camAt(HOUSE_CAM_X, HACK_CAM_X, "return", 0.9) : camAt(HACK_CAM_X),
  });
  clearSweep(); updateCounting();
  const rName = teamInfo(S, 1).name, iceTag = S.end === 1 ? ` · Ice: ${ice.name} (${ice.desc})` : ` · ${ice.short} ICE`;
  S.message = S.mode === "practice" ? `Practice ∞${iceTag}. Lay frost trails or sweep clean!`
    : S.mode === "2p" ? `End ${S.end}/${S.totalEnds}${iceTag}. ${turnLabel(S.mode, S.turn, S)} up.`
      : S.mode === "campaign" ? `${stg.name} (End ${S.end}/${S.totalEnds})${iceTag}`
        : S.turn === 0 ? `End ${S.end}/${S.totalEnds} vs ${rName}${iceTag}.` : `End ${S.end}/${S.totalEnds}${iceTag} — ${rName} throws first.`;
  if (!humanTurn()) S.aiTimer = 1.15;
}

function loadPuzzle(index) {
  const idx = Math.max(0, Math.min(PUZZLES.length - 1, index)), ps = buildPuzzleState(idx);
  Object.assign(S, {
    mode: "puzzle", iceType: "pebble", puzzleIndex: idx, puzzleResult: null, lastCoinGain: 0, armedSkill: null,
    rivalIndex: ps.rivalIndex, stones: ps.stones, iceGrid: ps.iceGrid, frostTracks: ps.frostTracks,
    iceVersion: S.iceVersion + 1, aim: ps.aim, score: ps.score, endScores: [],
    end: S.totalEnds, hammer: 0, thrown: 15, turn: 0, running: null, phase: "aim",
    paused: false, showGameOverMenu: false, banner: null, particles: [], slowMo: 0,
    camera: camAt(HOUSE_CAM_X, HACK_CAM_X, "return", 1.1), message: ps.puzzle.goal,
  });
  setDrawer(null); clearSweep(); updateCounting();
}

function resetMatch() {
  if (S.mode === "puzzle") return loadPuzzle(S.puzzleIndex);
  const mods = playerMods(S), stg = S.mode === "campaign" ? CAMPAIGN_STAGES[S.campaignStage] : null;
  if (stg) { S.rivalIndex = stg.rivalIndex; S.totalEnds = stg.ends; }
  Object.assign(S, {
    iceType: rollIceType(), score: [0, 0], endScores: [], energy: [mods.startEnergy, 45], armedSkill: null,
    end: 1, hammer: stg ? (stg.hammer === 0 ? 0 : 1) : 1, extraEnd: false, confirmRestartUntil: 0,
    running: null, paused: false, showGameOverMenu: false, puzzleResult: null, banner: null, lastCoinGain: 0,
  });
  resetEnd();
}

function triggerSkillSlot(slotIdx) {
  if (!skillEnabled()) return;
  const sk = teamSkills(S)[slotIdx];
  if (!sk) return;

  if (S.phase === "aim" && humanTurn()) {
    if (sk.phase === "sliding") { S.message = `✦ ${sk.label} (${sk.key}) triggers mid-slide while moving!`; return; }
    const tIdx = S.mode === "2p" ? S.turn : 0;
    if (S.armedSkill === sk.id) { S.armedSkill = null; gainEnergy(tIdx, sk.cost); S.message = `${sk.label} unarmed — ${sk.cost} EN refunded.`; return; }
    if (S.armedSkill) { const prev = teamSkills(S).find((s) => s.id === S.armedSkill); if (prev) gainEnergy(tIdx, prev.cost); S.armedSkill = null; }
    if ((S.energy[tIdx] || 0) < sk.cost) { S.message = `Need ${sk.cost} EN for ${sk.label}!`; return; }
    S.energy[tIdx] -= sk.cost; S.armedSkill = sk.id; chime(true);
    S.message = `✦ Armed ${sk.label}: ${sk.desc}!`;
    return;
  }

  if (S.phase === "sliding" && humanBrush() && S.running?.live) {
    const r = S.running, tIdx = S.mode === "2p" ? r.team : 0;
    if (r.usedMidSkill) { S.message = "Already cast a mid-slide skill on this stone!"; return; }
    if ((S.energy[tIdx] || 0) < sk.cost) { S.message = `Need ${sk.cost} EN for ${sk.label}!`; return; }
    S.energy[tIdx] -= sk.cost; r.usedMidSkill = true; r.activeSkill = sk.id;
    const fx = {
      freeze: [0.68, "✦ FLASH FREEZE — rapid ice-bite brake!"],
      deadpin: [0.72, "✦ DEAD-PIN — sweeper reverse bite locks stone!"],
      turbo: [0.92, "✦ TURBO JET — sweeper thermal boost & wide steer!"],
      curl: [0.95, "✦ OVERDRIVE CURL — sharp hook engaged!"],
      eagle: [1.05, "✦ EAGLE HOOK — precision sweeper curl engaged!"],
      heavy: [4.0, "✦ HEAVY HAMMER — 1.95x granite mass engaged!"],
      quake: [4.5, "✦ QUAKE SLAM — 2.25x mass & frost-shatter shockwave!"],
    }[sk.id] || [0.8, `✦ ${sk.label} engaged!`];
    r.skillTimer = fx[0];
    if (sk.id === "heavy") r.mass = Math.max(r.mass, 1.95);
    if (sk.id === "quake") { r.mass = Math.max(r.mass, 2.25); r.quakeShock = true; }
    S.message = fx[1];
    spawnImpact({ x: r.x, y: r.y, nx: 1, ny: 0 }, 0.75); chime(true);
  }
}

function deliver(angle, power, spin, aiCall = null, aiSkill = null) {
  const enforceFgz = S.mode !== "practice" && S.mode !== "puzzle" && S.thrown < 5;
  S.guardSnapshot = enforceFgz ? snapshotGuards(S.stones, S.turn) : null;
  if (humanTurn() && S.mode !== "puzzle" && S.aimAssist !== "assist") {
    const wob = () => Math.random() + Math.random() - 1;
    const wm = (S.aimAssist === "pro" ? 1.55 : 1) * (S.turn === 0 ? playerMods(S).wobbleMult : 1);
    angle += wob() * 0.0022 * wm;
    power = Math.max(POWER_MIN, Math.min(POWER_MAX, power * (1 + wob() * 0.011 * wm)));
  }
  const stone = Object.assign(makeStone(S.turn, HACK.x, HACK.y), { vx: Math.cos(angle) * power, vy: Math.sin(angle) * power, spin, angle: spin * 0.7 });
  if (S.turn === 0 && S.mode !== "puzzle") {
    const m = playerMods(S);
    Object.assign(stone, { mass: m.baseMass, curlBoost: m.baseCurl, carveMult: m.carveMult, sweepFriction: m.sweepFriction, scrubRadius: m.scrubRadius });
  }
  const chosen = humanTurn() ? S.armedSkill : aiSkill;
  S.armedSkill = null;
  if (skillEnabled() && chosen) {
    stone.activeSkill = chosen;
    if (chosen === "curl") { stone.curlBoost *= 1.55; stone.skillTimer = 7; }
    if (chosen === "eagle") { stone.curlBoost *= 1.72; stone.skillTimer = 7; }
    if (chosen === "heavy") { stone.mass = Math.max(stone.mass, 1.95); stone.skillTimer = 8; }
    if (chosen === "quake") { stone.mass = Math.max(stone.mass, 2.25); stone.quakeShock = true; stone.skillTimer = 8; }
    spawnImpact({ x: HACK.x, y: HACK.y, nx: 1, ny: 0 }, 0.6);
  }
  S.stones.push(stone); S.running = stone; clearSweep();
  Object.assign(S, { phase: "sliding", aiPlanner: null, aiCall, slowMo: 0 });
  Object.assign(S.camera, { overview: false, mode: "follow", holdTimer: 0 });

  const t = teamInfo(S, S.turn);
  S.message = !humanBrush() && aiSkill ? `✦ ${t.name} unleashes ${RIVALS[S.rivalIndex ?? 0].skillName.toUpperCase()} (${aiCall?.label ?? "Shot"})!`
    : humanBrush() ? `${t.name} away — Space sweeps, Q/E steers${skillEnabled() ? ", 1/2/3 casts skill" : ""}!` : `${t.name} calls: ${aiCall?.label ?? "Delivery"}.`;
  ensureAudio();
}

function finishDelivery() {
  const r = S.running, fgz = restoreGuards(S.guardSnapshot, r);
  if (fgz) S.message = "Free guard zone! Guard restored, stone removed.";
  const removed = !fgz && r && enforceHogLine(r);
  if (removed) S.message = "Short of the hog line — stone removed.";
  if (r && !fgz && !removed && inHouse(r)) gainEnergy(r.team, (distanceToButton(r) <= 58 ? 26 : 16) * (r.team === 0 ? playerMods(S).chargeMult : 1));
  if (r?.trail?.length >= 3 && !fgz) {
    if (r.trail.some((pt) => !pt.swept)) S.frostTracks.push({ team: r.team, pts: r.trail.map((pt) => ({ x: pt.x, y: pt.y })) });
    r.trailFade = 1;
  }
  if (r) { r.activeSkill = null; r.skillTimer = 0; }
  Object.assign(S, { iceVersion: S.iceVersion + 1, running: null, aiCall: null, slowMo: 0, thrown: S.thrown + 1 });
  clearSweep(); setRumble(0, false); updateCounting();

  if (S.mode === "puzzle") {
    const res = PUZZLES[S.puzzleIndex].rate(S.stones), prev = S.puzzleStars[S.puzzleIndex] || 0;
    let earned = 0;
    if (res.stars > prev) { earned = (res.stars - prev) * 25; S.puzzleStars[S.puzzleIndex] = res.stars; S.coins += earned; saveProgress(); }
    Object.assign(S, { lastCoinGain: earned, puzzleResult: res, phase: "matchOver", showGameOverMenu: true, menuFocus: 0, message: res.summary });
    Object.assign(S.camera, { targetX: HOUSE_CAM_X, mode: "settle" });
    chime(res.stars > 0); return;
  }
  if (S.mode === "practice") {
    S.turn = S.thrown % 2; S.phase = "aim";
    Object.assign(S.camera, { holdTimer: 0.6, targetX: HACK_CAM_X, mode: "return" });
    if (!removed) S.message = `Practice #${S.thrown + 1} (${iceInfo(S).name}). Press C to resurface.`;
    return;
  }
  if (S.thrown >= STONES_PER_END * 2) return finishEnd();
  S.turn = turnForThrown(S.thrown, S.hammer); S.phase = "aim";
  Object.assign(S.camera, { holdTimer: 0.65, targetX: HACK_CAM_X, mode: "return" });
  if (!humanTurn()) { S.aiTimer = 1.25; S.aiPlanner = null; S.message = `${teamInfo(S, 1).name} skip is reading ${iceInfo(S).short} ice…`; }
  else if (!removed && !fgz) S.message = S.thrown >= 15 ? "Final hammer stone — heartbeat time!" : "Your stone. Ride frost or sweep clean.";
}

function finishEnd() {
  const settled = settleEnd(S);
  S.score = settled.score; S.hammer = settled.hammer; S.endScores.push(settled.result);
  Object.assign(S.camera, { overview: false, targetX: HOUSE_CAM_X, mode: "settle" });
  const t0 = teamInfo(S, 0), t1 = teamInfo(S, 1);
  chime(S.mode === "2p" ? settled.result.team >= 0 : settled.result.team === 0);

  if (settled.over) {
    S.phase = "matchOver";
    const won = settled.winner === 0;
    let firstClear = false, note = "";
    if (S.mode === "campaign" && won) {
      if (S.campaignStage >= S.campaignCleared) { firstClear = true; S.campaignCleared = Math.min(CAMPAIGN_STAGES.length, S.campaignStage + 1); }
      if (S.rivalIndex + 2 > S.unlockedRivals) S.unlockedRivals = Math.min(4, S.rivalIndex + 2);
      note = S.campaignStage === 7 ? " · Campaign Champion!" : ` · Stage ${S.campaignStage + 1} Cleared!`;
    } else if (S.mode === "ai" && won) {
      if (S.rivalIndex + 2 > S.unlockedRivals && S.rivalIndex < 3) { S.unlockedRivals = Math.min(4, S.rivalIndex + 2); note = ` · Unlocked ${RIVALS[S.rivalIndex + 1].name}!`; }
      else if (S.rivalIndex === 3) { S.unlockedRivals = 4; note = " · Tournament Champion!"; }
    }
    const earned = computeMatchCoins(S, won, firstClear);
    S.lastCoinGain = earned; S.coins += earned; saveProgress();
    const coinStr = earned > 0 ? ` · +${earned} COINS` : "";
    S.banner = {
      title: S.mode === "2p" ? `${teamInfo(S, settled.winner).name} WINS THE SHEET` : won ? `${t0.name} DEFEATS ${t1.name}` : `${t1.name} TAKES THE MATCH`,
      sub: `${t0.name} ${S.score[0]} : ${S.score[1]} ${t1.name}${coinStr}${note}`,
      hint: "Click or press Space to continue",
    };
    S.message = won ? `Victory over ${t1.name}!${coinStr}${note}` : `${t1.name} prevailed${coinStr}.`;
    S.showGameOverMenu = true; S.menuFocus = 0; return;
  }
  Object.assign(S, { extraEnd: settled.extraEnd, phase: "endBreak", breakTimer: 3.4 });
  S.banner = {
    title: S.extraEnd ? "TIED — EXTRA END!" : `END ${S.end} — ${endSummary(S.stones, S)}`,
    sub: `${t0.name} ${S.score[0]} : ${S.score[1]} ${t1.name} · hammer to ${teamInfo(S, S.hammer).name}`,
    hint: `Ice (${iceInfo(S).short}) resurfaces for next end — click or Space`,
  };
}

function spawnImpact(contact, str) {
  const { x, y, nx = 1, ny = 0 } = contact;
  S.particles.push({ x, y, life: 1, ring: true, maxR: 34 + str * 28 });
  if (str > 0.35) S.particles.push({ x, y, life: 0.78, ring: true, maxR: 22 + str * 18 });
  for (let i = 0, n = Math.round(8 + str * 14); i < n; i++) {
    const a = Math.atan2(ny, nx) + (Math.PI / 2) * (i % 2 ? -1 : 1) * (0.4 + Math.random() * 0.9) + (Math.random() - 0.5) * 0.7;
    const v = 45 + Math.random() * 140 * str;
    S.particles.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 0.72 + Math.random() * 0.45, shard: i % 3 !== 2, size: 3.4 + Math.random() * 3.6 * str, rot: Math.random() * 6.28, vrot: (Math.random() - 0.5) * 14 });
  }
}

function spawnSweepSpray(dt) {
  const r = S.running;
  if (!r || (!S.sweeping && r.activeSkill !== "turbo") || speedOf(r) <= 22) return;
  const spd = speedOf(r), dx = r.vx / spd, dy = r.vy / spd;
  for (let i = 0; i < Math.max(1, Math.round(dt * 90)); i++) {
    const lat = (Math.random() - 0.5) * 44 + (S.sweepSide || 0) * 15;
    S.particles.push({
      x: r.x + dx * 32 - dy * lat, y: r.y + dy * 32 + dx * lat,
      vx: -dx * (42 + Math.random() * 72) - dy * (Math.random() - 0.5) * 58,
      vy: -dy * (42 + Math.random() * 72) + dx * (Math.random() - 0.5) * 58,
      life: 0.34 + Math.random() * 0.30, shard: Math.random() < 0.25, size: 2.8, rot: Math.random() * 6.28, vrot: 6,
    });
  }
  if (S.particles.length > 340) S.particles.splice(0, S.particles.length - 340);
}

function update(dt) {
  if (!S.camera.overview && S.camera.mode !== "manual") {
    if (S.phase !== "sliding" && S.camera.mode !== "follow" && S.camera.holdTimer > 0) S.camera.holdTimer -= dt;
    else {
      const target = S.camera.mode === "settle" ? HOUSE_CAM_X : (S.camera.targetX ?? HACK_CAM_X);
      S.camera.x = nextCameraX(S, dt);
      if (S.phase !== "sliding" && S.camera.mode === "return" && S.camera.x === target) S.camera.mode = "manual";
    }
  }
  for (const s of S.stones) if (s.trailFade > 0 && s !== S.running) s.trailFade = Math.max(0, s.trailFade - dt * 0.28);
  S.particles = S.particles.filter((p) => (p.life -= dt * 1.55) > 0);
  for (const p of S.particles) if (!p.ring) { p.x += p.vx * dt; p.y += p.vy * dt; if (p.vrot) p.rot = (p.rot || 0) + p.vrot * dt; }

  const clutch = S.mode === "puzzle" || ((S.mode === "ai" || S.mode === "campaign" || S.mode === "2p") && S.thrown === 15);
  if (clutch && (S.phase === "aim" || S.phase === "sliding") && (S.heartbeatTimer -= dt) <= 0) {
    const near = S.running && S.running.x > HOUSE.x - 420;
    heartbeat(near ? 1.2 : 0.85); S.heartbeatTimer = near ? 0.74 : 1.05;
  }

  if (S.phase === "sliding") {
    const r = S.running, ice = iceInfo(S), mods = playerMods(S);
    if ((S.mode === "ai" || S.mode === "campaign") && r?.team === 1) {
      S.sweepSide = 0; S.sweeping = shouldAiSweep(r, S.aiCall, S.rivalIndex, ice.frictionMult);
      const mid = shouldAiMidSkill(S);
      if (mid) {
        const rival = RIVALS[S.rivalIndex ?? 0];
        S.energy[1] = Math.max(0, S.energy[1] - rival.skillCost); r.usedMidSkill = true;
        if (mid === "freeze") { r.activeSkill = "freeze"; r.skillTimer = 0.68; }
        else {
          r.activeSkill = "freeze"; r.skillTimer = 0.18;
          for (let y = 260; y <= 496; y += 22) stampIceDisc(S.iceGrid, r.x + 36, y, 24, -1, true);
          S.iceVersion += 1;
        }
        spawnImpact({ x: r.x, y: r.y, nx: 1, ny: 0 }, 0.75); chime(false);
        S.message = `✦ ${rival.name} triggers ${rival.skillName.toUpperCase()}!`;
      }
    }
    const spd = r?.live ? speedOf(r) : 0;
    S.slowMo += (((r?.live && r.x > HOUSE.x - HOUSE.radii[0] - 90 && spd > 16 && spd < 340) ? 1 : 0) - S.slowMo) * Math.min(1, dt * 7);
    const simDt = dt * (1 - 0.28 * S.slowMo);

    if (r?.live) {
      if (S.sweeping) gainEnergy(r.team, simDt * 15 * (r.team === 0 ? mods.chargeMult : 1));
      if (r.frostLoad > 0.35) gainEnergy(r.team, simDt * 8 * (r.team === 0 ? mods.frostChargeMult : 1));
    }
    spawnSweepSpray(simDt);
    const prevScrub = r?.scrubbedCells || 0;
    stepStones(S.stones, simDt, S.sweeping, S.running, S.sweepSide, S.iceGrid, ice);
    if (r && (r.scrubbedCells || 0) > prevScrub) S.iceVersion += 1;

    let loudest = 0;
    for (const s of S.stones) if (s.clack) {
      loudest = Math.max(loudest, s.clack);
      if (r) gainEnergy(r.team, s.clack * 9 * (r.team === 0 ? mods.hitChargeMult : 1));
      if (r?.quakeShock) S.iceVersion += 1;
      spawnImpact(s.impactAt || s, s.clack); s.clack = 0; s.impactAt = null;
    }
    if (loudest) clack(loudest);
    setRumble(S.running ? speedOf(S.running) / 1450 : 0, S.sweeping);
    updateCounting();
    if (!anyMoving(S.stones)) finishDelivery();
  } else if (S.phase === "aim" && !humanTurn()) {
    if (!S.aiPlanner) S.aiPlanner = createPlanner(S, Math.random);
    S.aiPlanner.step(6); S.aiTimer -= dt;
    if (S.aiTimer <= 0 && S.aiPlanner.done) {
      const p = S.aiPlanner.plan, aiSkill = chooseAiPreSkill(S, p);
      if (aiSkill) S.energy[1] = Math.max(0, S.energy[1] - RIVALS[S.rivalIndex ?? 0].skillCost);
      deliver(p.angle, p.power, p.spin, { kind: p.kind, targetX: p.targetX, label: p.label, power: p.power }, aiSkill);
    }
  } else if (S.phase === "endBreak" && (S.breakTimer -= dt) <= 0) advanceEnd();
}

const advanceEnd = () => { S.end += 1; resetEnd(); };
function clearPracticeSheet() {
  if (S.mode !== "practice") return;
  S.iceType = rollIceType(); resetEnd();
  S.message = `Sheet resurfaced · New random ice: ${iceInfo(S).name}!`;
}
function startTournament(idx = S.rivalIndex) {
  S.mode = "ai"; S.rivalIndex = Math.max(0, Math.min(S.unlockedRivals - 1, idx));
  S.screen = "game"; S.showHelp = false; setDrawer(null); resetMatch();
}
function startCampaign(idx = S.campaignStage) {
  if (idx > S.campaignCleared) return;
  S.mode = "campaign"; S.campaignStage = Math.max(0, Math.min(CAMPAIGN_STAGES.length - 1, idx));
  S.screen = "game"; S.showHelp = false; setDrawer(null); resetMatch();
}
function buyUpgrade(id) {
  const lvl = S.upgrades[id] || 0, cost = upgradeCost(id, lvl);
  if (cost === null || S.coins < cost) return chime(false);
  S.coins -= cost; S.upgrades[id] = lvl + 1; saveProgress(); chime(true);
}
const quitToMenu = (d = null) => { S.paused = S.showGameOverMenu = S.showHelp = false; S.screen = "menu"; setDrawer(d); setRumble(0, false); };

function stepMenuSetting(id, dir = 1) {
  if (id === "ruleset") { S.ruleset = S.ruleset === "skill" ? "classic" : "skill"; S.armedSkill = null; return true; }
  if (id === "aimAssist") {
    const order = ["normal", "pro", "assist"];
    S.aimAssist = order[(order.indexOf(S.aimAssist || "normal") + dir + 3) % 3];
    saveProgress(); return true;
  }
  if (id === "ends") {
    S.totalEnds = S.totalEnds === 8 ? 4 : 8;
    if (S.screen === "game" && (S.mode === "ai" || S.mode === "2p")) { const kp = S.paused; resetMatch(); S.paused = kp; }
    return true;
  }
  return false;
}

function activateOverlay(id) {
  ensureAudio();
  const [prefix, arg] = id.split(":");
  if (prefix === "rival") { const i = Number(arg); if (i < S.unlockedRivals) { if (S.rivalIndex === i) startTournament(i); else S.rivalIndex = i; } return; }
  if (prefix === "team") { S.teamIndex = Math.max(0, Math.min(PLAYER_TEAMS.length - 1, Number(arg))); saveProgress(); chime(true); return; }
  if (prefix === "upgrade") return buyUpgrade(arg);
  if (prefix === "stage") return startCampaign(Number(arg));
  if (prefix === "puzzle") { S.screen = "game"; return loadPuzzle(Number(arg)); }

  const actions = {
    start: () => startTournament(S.rivalIndex),
    campaign: () => setDrawer("campaign"), club: () => setDrawer("club"), puzzles: () => setDrawer("puzzles"),
    closeDrawer: () => setDrawer(null), closePuzzles: () => setDrawer(null),
    campaignFromGame: () => quitToMenu("campaign"), clubFromGame: () => quitToMenu("club"), puzzlesFromGame: () => quitToMenu("puzzles"),
    nextStage: () => startCampaign(Math.min(CAMPAIGN_STAGES.length - 1, S.campaignStage + 1)),
    nextRival: () => startTournament(Math.min(3, S.rivalIndex + 1)),
    nextPuzzle: () => loadPuzzle(Math.min(PUZZLES.length - 1, S.puzzleIndex + 1)),
    practice: () => { S.mode = "practice"; S.screen = "game"; S.paused = false; setDrawer(null); resetMatch(); },
    hotseat: () => { S.mode = "2p"; S.screen = "game"; S.paused = false; setDrawer(null); resetMatch(); },
    mute: () => { toggleMute(); S.muted = isMuted(); },
    help: () => { S.showHelp = true; }, resume: () => { S.paused = false; },
    restart: () => { S.screen = "game"; resetMatch(); }, rematch: () => { S.screen = "game"; resetMatch(); },
    quit: () => quitToMenu(null),
  };
  if (id === "ruleset" || id === "ends" || id === "aimAssist") stepMenuSetting(id, 1);
  else actions[id]?.();
}

const inBox = (p, b) => p.x >= b.x && p.x <= b.x + b.w && p.y >= b.y && p.y <= b.y + b.h;
const overlayAt = (p) => { const b = overlayButtons(S), idx = b.findIndex((x) => inBox(p, x)); return idx >= 0 ? { box: b[idx], idx } : null; };
const overlayOpen = () => overlayButtons(S).length > 0;
const canvasPoint = (e) => { const r = canvas.getBoundingClientRect(); return { x: (e.clientX - r.left) / r.width * 1280, y: (e.clientY - r.top) / r.height * 720 }; };
const inAimZone = (p) => p.x >= SHEET_SCREEN.x && p.x <= SCROLL_TRACK.x - 4 && p.y >= SHEET_SCREEN.y && p.y <= SHEET_SCREEN.y + SHEET_SCREEN.h;

function requestRestart() {
  if (S.mode === "puzzle" || S.mode === "practice" || S.phase === "matchOver") return resetMatch();
  const now = performance.now();
  if (S.confirmRestartUntil > now) resetMatch();
  else { S.confirmRestartUntil = now + 3000; S.message = "Restart match? Press R again to confirm."; }
}
function setSpin(spin) {
  S.aim.spin = spin;
  if (S.phase === "aim" && humanTurn()) S.message = `Spin: ${spin === 0 ? "Straight (↑ no curl)" : spin > 0 ? "In-turn ↻ (bends right)" : "Out-turn ↺ (bends left)"}.`;
}
function toggleHouseJump() {
  S.camera.overview = false;
  const atHouse = S.camera.x > (HACK_CAM_X + HOUSE_CAM_X) / 2;
  jumpCam(atHouse ? HACK_CAM_X : HOUSE_CAM_X);
  S.message = atHouse ? "Camera at Hack — ready to aim and deliver." : "Inspecting House & Frost Trails — press V to return.";
}
function activeChipAt(p) {
  const view = viewOf(S);
  if (view.overview || S.banner) return null;
  if (SHEET_CY - (HOUSE.x - view.camX) * view.s < SHEET_SCREEN.y + 16 && inBox(p, EDGE_CHIPS.top)) return "chipHouse";
  if (SHEET_CY - (HACK.x - view.camX) * view.s > SHEET_SCREEN.y + SHEET_SCREEN.h - 16 && inBox(p, EDGE_CHIPS.bottom)) return "chipHack";
  return null;
}
const buttonAt = (p) => BUTTONS.find((b) => (!b.practiceOnly || S.mode === "practice") && (!b.skillOnly || skillEnabled()) && inBox(p, b));
const setWeightFromPoint = (p) => { S.aim.power = Math.round(POWER_MIN + Math.max(0, Math.min(1, (p.x - WEIGHT_SLIDER.x) / WEIGHT_SLIDER.w)) * (POWER_MAX - POWER_MIN)); };
const setScrollFromPoint = (p) => { Object.assign(S.camera, { overview: false, mode: "manual", holdTimer: 0, x: clampCam(HACK_CAM_X + (1 - Math.max(0, Math.min(1, (p.y - SCROLL_TRACK.y) / SCROLL_TRACK.h))) * (HOUSE_CAM_X - HACK_CAM_X)) }); };

function pressButton(id) {
  ensureAudio();
  if (id.startsWith("skill:")) return triggerSkillSlot(Number(id.split(":")[1]));
  if (id === "pause" && S.screen === "game" && !S.showGameOverMenu) { S.paused = !S.paused; S.menuFocus = 0; clearSweep(); return; }
  const map = {
    help: () => { S.showHelp = !S.showHelp; }, view: toggleHouseJump, housePip: toggleHouseJump,
    chipHouse: () => jumpCam(HOUSE_CAM_X), chipHack: () => jumpCam(HACK_CAM_X),
    spinLeft: () => setSpin(-1), spinStraight: () => setSpin(0), spinRight: () => setSpin(1), clearIce: clearPracticeSheet,
  };
  map[id]?.();
}

let drag = null, suppressNextClick = false;

canvas.addEventListener("mousedown", (e) => {
  if (S.showHelp || overlayOpen()) return;
  const p = canvasPoint(e);
  if (inBox(p, WEIGHT_SLIDER)) { drag = { kind: "weight" }; setWeightFromPoint(p); suppressNextClick = true; return; }
  if (inBox(p, SCROLL_TRACK)) { drag = { kind: "scroll" }; setScrollFromPoint(p); suppressNextClick = true; return; }
  if (activeChipAt(p)) return;
  const box = buttonAt(p);
  if (box?.id.startsWith("skill:")) return;
  if (S.phase === "sliding" && humanBrush() && (!box || ["sweep", "sweepL", "sweepR"].includes(box.id))) {
    swIn.mouseSide = box?.id === "sweepL" ? -1 : box?.id === "sweepR" ? 1 : 0;
    syncSweep(); ensureAudio(); return;
  }
  if (!box && inAimZone(p) && S.phase !== "sliding") drag = { kind: "pan", startX: p.x, startY: p.y, startCamX: viewOf(S).camX, moved: false };
});

window.addEventListener("mousemove", (e) => {
  const p = canvasPoint(e);
  if (S.showHelp) { canvas.style.cursor = "pointer"; return; }
  if (overlayOpen()) { const hit = overlayAt(p); if (hit) S.menuFocus = hit.idx; canvas.style.cursor = hit ? "pointer" : "default"; return; }
  if (drag) {
    if (drag.kind === "weight") return setWeightFromPoint(p);
    if (drag.kind === "scroll") return setScrollFromPoint(p);
    if (!drag.moved && Math.hypot(p.x - drag.startX, p.y - drag.startY) > 6) { drag.moved = true; suppressNextClick = true; }
    if (drag.moved) {
      canvas.style.cursor = "grabbing";
      Object.assign(S.camera, { overview: false, mode: "manual", holdTimer: 0, x: clampCam(drag.startCamX + (p.y - drag.startY) / viewOf(S).s) });
      return;
    }
  }
  const hit = inBox(p, WEIGHT_SLIDER) || inBox(p, SCROLL_TRACK) || Boolean(activeChipAt(p)) || Boolean(buttonAt(p));
  canvas.style.cursor = hit ? "pointer" : inAimZone(p) ? "crosshair" : "default";
  if (S.phase === "aim" && humanTurn() && inAimZone(p)) S.aim.angle = screenAimAngle(S, p);
});

window.addEventListener("mouseup", () => { drag = null; if (swIn.mouseSide !== null) { swIn.mouseSide = null; syncSweep(); } });

canvas.addEventListener("wheel", (e) => {
  e.preventDefault();
  if (S.showHelp || overlayOpen()) return;
  const p = canvasPoint(e);
  if (!e.shiftKey && p.x >= SHEET_SCREEN.x && p.x <= SHEET_SCREEN.x + SHEET_SCREEN.w) {
    if (S.phase === "sliding") return;
    Object.assign(S.camera, { overview: false, mode: "manual", holdTimer: 0, x: clampCam(S.camera.x - (Math.abs(e.deltaY) < 40 ? e.deltaY * 1.9 : Math.sign(e.deltaY) * 115)) });
    return;
  }
  S.aim.power = Math.max(POWER_MIN, Math.min(POWER_MAX, S.aim.power - Math.sign(e.deltaY) * 12));
}, { passive: false });

canvas.addEventListener("click", (e) => {
  ensureAudio();
  if (S.showHelp) { S.showHelp = false; suppressNextClick = false; return; }
  if (suppressNextClick) { suppressNextClick = false; return; }
  const p = canvasPoint(e);
  if (overlayOpen()) { const hit = overlayAt(p); if (hit) { S.menuFocus = hit.idx; activateOverlay(hit.box.id); } return; }
  if (inBox(p, WEIGHT_SLIDER) || inBox(p, SCROLL_TRACK)) return;
  const chip = activeChipAt(p);
  if (chip) return pressButton(chip);
  const box = buttonAt(p);
  if (box) { if (!["sweep", "sweepL", "sweepR"].includes(box.id)) pressButton(box.id); return; }
  if (!inAimZone(p)) return;
  if (S.phase === "matchOver") return resetMatch();
  if (S.phase === "endBreak") return advanceEnd();
  if (S.phase === "aim" && humanTurn()) { S.aim.angle = screenAimAngle(S, p); deliver(S.aim.angle, S.aim.power, S.aim.spin); }
});

window.addEventListener("keydown", (e) => {
  if (e.repeat && !e.code.startsWith("Arrow") && e.code !== "PageUp" && e.code !== "PageDown") return;
  ensureAudio();
  if (e.code === "Escape" && S.showHelp) { S.showHelp = false; return; }
  if (e.code === "KeyH" || e.key === "?") { S.showHelp = !S.showHelp; return; }
  if (S.showHelp) { if (e.code === "Space" || e.code === "Enter") { e.preventDefault(); S.showHelp = false; } return; }
  if (overlayOpen()) {
    const buttons = overlayButtons(S), focus = ((S.menuFocus || 0) % buttons.length + buttons.length) % buttons.length;
    const focusedId = buttons[focus].id, canCycle = focusedId === "ends" || focusedId === "ruleset" || focusedId === "aimAssist";
    if (e.code === "Escape") { if (S.menuDrawer || S.showPuzzleDrawer) setDrawer(null); else if (S.paused) S.paused = false; return; }
    if (e.code === "ArrowDown" || (e.code === "ArrowRight" && !canCycle)) S.menuFocus = (focus + 1) % buttons.length;
    else if (e.code === "ArrowUp" || (e.code === "ArrowLeft" && !canCycle)) S.menuFocus = (focus - 1 + buttons.length) % buttons.length;
    else if ((e.code === "ArrowLeft" || e.code === "ArrowRight") && canCycle) stepMenuSetting(focusedId, e.code === "ArrowLeft" ? -1 : 1);
    else if (e.code === "Enter" || e.code === "Space") { e.preventDefault(); activateOverlay(focusedId); }
    return;
  }
  const keyMap = {
    Escape: () => pressButton("pause"), KeyP: () => pressButton("pause"),
    Digit1: () => triggerSkillSlot(0), Digit2: () => triggerSkillSlot(1), Digit3: () => triggerSkillSlot(2),
    KeyR: requestRestart, KeyC: () => S.mode === "practice" && clearPracticeSheet(),
    KeyM: () => { toggleMute(); S.muted = isMuted(); },
    KeyV: () => { if (e.shiftKey) S.camera.overview = !S.camera.overview; else toggleHouseJump(); },
    PageUp: () => jumpCam(S.camera.x + 380), PageDown: () => jumpCam(S.camera.x - 380),
    Home: () => jumpCam(HOUSE_CAM_X), End: () => jumpCam(HACK_CAM_X),
    KeyQ: () => { if (S.phase === "sliding" && humanBrush()) { swIn.q = true; syncSweep(); } },
    KeyE: () => { if (S.phase === "sliding" && humanBrush()) { swIn.e = true; syncSweep(); } },
    KeyA: () => setSpin(-1), KeyS: () => setSpin(0), KeyD: () => setSpin(1),
    ArrowUp: () => { S.aim.power = Math.min(POWER_MAX, S.aim.power + 10); },
    ArrowDown: () => { S.aim.power = Math.max(POWER_MIN, S.aim.power - 10); },
    ArrowLeft: () => { S.aim.angle = Math.max(-0.12, S.aim.angle - 0.002); },
    ArrowRight: () => { S.aim.angle = Math.min(0.12, S.aim.angle + 0.002); },
  };
  if (e.code === "Space") {
    e.preventDefault();
    if (S.phase === "sliding" && humanBrush()) { swIn.space = true; syncSweep(); }
    else if (S.phase === "aim" && humanTurn()) deliver(S.aim.angle, S.aim.power, S.aim.spin);
    else if (S.phase === "endBreak") advanceEnd();
    else if (S.phase === "matchOver") resetMatch();
  } else keyMap[e.code]?.();
});

window.addEventListener("keyup", (e) => {
  if (e.code === "Space") swIn.space = false;
  if (e.code === "KeyQ") swIn.q = false;
  if (e.code === "KeyE") swIn.e = false;
  syncSweep();
});
window.addEventListener("blur", () => { drag = null; clearSweep(); setRumble(0, false); });

if (params.get("scene")) {
  const sc = buildScene(params.get("scene"));
  Object.assign(S, sc); S.screen = sc.screen || "game";
  S.paused = S.showHelp = S.showGameOverMenu = false;
} else { resetMatch(); S.screen = "menu"; S.menuFocus = 0; }

let last = performance.now();
function drawNow(now) {
  const dpr = Number(canvas.dataset.dpr || 1);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  render(ctx, S, now);
  if (!canvas.dataset.ready) canvas.dataset.ready = "1";
}
drawNow(last);

function frame(now) {
  const dt = Math.min(0.033, (now - last) / 1000); last = now;
  const frozen = S.screen === "menu" || S.paused || S.showGameOverMenu;
  if (!params.get("scene") && !S.showHelp && !frozen) update(dt);
  drawNow(now); requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
