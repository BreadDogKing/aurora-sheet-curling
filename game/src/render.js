// Camera projection, aim sight ratio model & master frame compositor across rink, HUD and menus.
import { HACK, HACK_CAM_X as KCX, HOUSE, HOUSE_CAM_X as HCX, NEAR_HOG_LINE_X as NHX, SHEET, STONE_RADIUS as SR, iceInfo, playerMods, teamInfo } from "./config.js";
import { pebbleWearOf, scoreEnd, simulateShot } from "./physics.js";
import { isHumanControlled } from "./match.js";
import { badge, clp, drawBackdrop, rr } from "./ui.js";
import {
  CAMERA_SCALE, EDGE_CHIPS, OVERVIEW_SCALE, SCROLL_TRACK, SHEET_CY, SHEET_SCREEN,
  drawActiveTrail, drawAimGuide, drawCaliperMeasure, drawDualSweepers, drawFaultToast,
  drawFrostTracks, drawGhostReplay, drawParticles, drawReleaseTimingMeter, drawRinkViewport,
  drawSkipBroomTarget, drawStoneAt, drawScrollTrackAndChips, drawTopLaneMarkers,
} from "./rink.js";
import { BUTTONS, INSET, PANEL_X, WEIGHT_SLIDER, drawBanner, drawHelp, drawLeftPanel, drawRightPanel, drawTopBar } from "./hud.js";
import { CAMPAIGN_CARDS, LADDER_CARDS, PUZZLE_CARDS, TEAM_CARDS, drawGameOverMenu, drawPauseMenu, drawTitleMenu, overlayButtons } from "./menus.js";

export { BUTTONS, CAMPAIGN_CARDS, EDGE_CHIPS, INSET, LADDER_CARDS, PANEL_X, PUZZLE_CARDS, SCROLL_TRACK, SHEET_CY, SHEET_SCREEN, TEAM_CARDS, WEIGHT_SLIDER, overlayButtons };
export const OVERVIEW_CAM_X = SHEET.x + SHEET.width / 2;

export function nextCameraX(s, dt) {
  const cam = s?.camera || { x: KCX, mode: "manual" };
  if (cam.overview) return OVERVIEW_CAM_X;
  if (s.phase === "measure") return cam.x + (HCX - cam.x) * (1 - Math.exp(-8 * dt));
  if (s.phase === "kick" && s.kick) return cam.x + (clp(s.kick.x + 190, KCX, HCX) - cam.x) * (1 - Math.exp(-7 * dt));
  if (s.phase === "sliding" || cam.mode === "follow") {
    const tx = s.running?.live ? clp(s.running.x + 175, KCX, HCX) : HCX;
    return cam.x + (tx - cam.x) * (1 - Math.exp(-6.5 * dt));
  }
  if (cam.mode === "manual" || (cam.holdTimer || 0) > 0) return cam.x;
  const tx = cam.mode === "settle" ? HCX : (cam.targetX ?? KCX), nx = cam.x + (tx - cam.x) * (1 - Math.exp(-7.5 * dt));
  return Math.abs(tx - nx) < 0.8 ? tx : nx;
}

export function viewOf(s) {
  const cam = s?.camera || {};
  if (cam.overview) return { s: OVERVIEW_SCALE, camX: OVERVIEW_CAM_X, overview: true };
  let cx = cam.x;
  if (typeof cx !== "number" || !Number.isFinite(cx)) {
    cx = s?.phase === "sliding" && s.running ? s.running.x + 160 : ["endBreak", "matchOver", "measure"].includes(s?.phase) ? HCX : KCX;
  }
  return { s: CAMERA_SCALE, camX: clp(cx, KCX - 40, HCX + 40), overview: false };
}

export const worldToScreen = (st, wx, wy) => { const { s, camX } = viewOf(st); return { x: 640 + (wy - HOUSE.y) * s, y: SHEET_CY - (wx - camX) * s, s }; };
export const screenToWorld = (st, p) => { const { s, camX } = viewOf(st); return { x: camX + (SHEET_CY - p.y) / s, y: HOUSE.y + (p.x - 640) / s, s }; };
export const screenAimAngle = (st, p) => { const w = screenToWorld(st, p); return clp(Math.atan2(w.y - HACK.y, Math.max(90, w.x - HACK.x)), -0.12, 0.12); };
export const insetToWorld = (p) => ({ x: HOUSE.x + (INSET.houseY - p.y) / INSET.k, y: HOUSE.y + (p.x - INSET.cx) / INSET.k });

export function topLaneMarkers(state) {
  const v = viewOf(state);
  if (v.overview) return [];
  const hw = (SHEET.height / 2) * v.s, minX = 640 - hw + 8, maxX = 640 + hw - 8, shot = scoreEnd(state.stones || []).counting[0]?.stone || null, px = [];
  return (state.stones || []).filter((s) => s?.live).slice().sort((a, b) => b.x - a.x).map((stone) => {
    const q = worldToScreen(state, stone.x, stone.y), x = clp(q.x, minX, maxX), tier = Math.min(2, px.filter((u) => Math.abs(u - x) < 5.5).length);
    px.push(x);
    return { stone, team: stone.team, x, tier, offscreenTop: q.y < SHEET_SCREEN.y + 6, isRunning: stone === state.running && state.phase === "sliding", isShot: stone === shot };
  });
}

export const drawStone = (ctx, st, hi, t = 0, v = null, s = null) =>
  drawStoneAt(ctx, v ? v.x : st.x, v ? v.y : st.y, v ? SR * v.s : SR, teamInfo(s, st.team), st.angle, hi, t);

export function aimShownRatio(s) {
  const m = s?.aimAssist || "normal", base = m === "pro" ? 0.18 : m === "assist" ? 0.78 : 0.34;
  const bon = (s?.turn ?? 0) === 0 ? playerMods(s).sightBonus : 0, sk = s?.armedSkill === "eagle" ? 0.22 : s?.armedSkill === "curl" ? 0.14 : 0;
  return Math.min(m === "pro" ? 0.68 : 1, base + bon + sk + (s?.mode === "puzzle" && m !== "pro" ? 0.22 : 0));
}

let aimC = { key: "", sim: null };
function getAimSim(s, wear) {
  const { aim, armedSkill } = s, ice = { ...iceInfo(s), wear }, m = playerMods(s);
  const sk = s.stones.map((x) => `${x.team}:${Math.round(x.x)},${Math.round(x.y)},${x.live ? 1 : 0}`).join(";");
  const key = `${s.end}|${s.thrown}|${s.iceVersion || 0}|${ice.id}|${wear.toFixed(2)}|${s.teamIndex || 0}|${m.baseCurl}|${m.baseMass}|${armedSkill || ""}|${sk}|${aim.angle.toFixed(4)}|${aim.power}|${aim.spin}`;
  if (aimC.key !== key) {
    const p0 = s.turn === 0 && s.mode !== "puzzle";
    let curlBoost = (p0 ? m.baseCurl : 1) * (armedSkill === "curl" ? 1.55 : armedSkill === "eagle" ? 1.72 : 1);
    let mass = Math.max(p0 ? m.baseMass : 1, armedSkill === "quake" ? 2.25 : armedSkill === "heavy" ? 1.95 : 1);
    aimC = { key, sim: simulateShot(s.stones, aim.angle, aim.power, aim.spin, false, 0, s.iceGrid || null, { iceOpts: ice, curlBoost, mass, quakeShock: armedSkill === "quake" }) };
  }
  return aimC.sim;
}

export function render(ctx, s, now) {
  const t = typeof now === "number" ? now : (s.now || 0); s.now = t;
  if (s.screen === "menu") { drawTitleMenu(ctx, s, t); drawHelp(ctx, s); return; }
  const dpr = typeof window !== "undefined" ? Math.min(2, window.devicePixelRatio || 1) : 1;
  const view = viewOf(s), res = scoreEnd(s.stones), wear = pebbleWearOf(s), ratio = aimShownRatio(s);
  const aimSim = s.phase === "aim" && isHumanControlled(s.mode ?? "ai", s.turn) ? getAimSim(s, wear) : null, SS = SHEET_SCREEN, w2s = worldToScreen;

  drawBackdrop(ctx, t);
  drawRinkViewport(ctx, s, view, dpr, w2s, wear);
  ctx.save(); rr(ctx, SS.x, SS.y, SS.w, SS.h, 16); ctx.clip();
  drawFrostTracks(ctx, s, w2s);
  drawGhostReplay(ctx, s, w2s);
  for (const st of s.stones) if (st === s.running || st.trailFade > 0) drawActiveTrail(ctx, s, st, st === s.running ? 1 : st.trailFade * 0.45, w2s);
  if (aimSim) drawAimGuide(ctx, s, aimSim, ratio, w2s);
  for (const st of s.stones) if (st.live) {
    const q = w2s(s, st.x, st.y);
    if (q.y >= SS.y - 36 && q.y <= SS.y + SS.h + 36) {
      drawStoneAt(ctx, q.x, q.y, SR * q.s, teamInfo(s, st.team), st.angle, st === s.countingStone, t, st.activeSkill, st === s.running && st.x >= NHX ? (st.hogFault ? -1 : 1) : 0);
    }
  }
  if (s.phase === "aim" || s.phase === "kick") {
    const q = w2s(s, s.phase === "kick" && s.kick ? s.kick.x : HACK.x, HACK.y);
    if (q.y >= SS.y - 36 && q.y <= SS.y + SS.h + 36) {
      const led = s.phase === "kick" && s.kick?.prog > 0.91 ? -1 : s.phase === "kick" && s.kick?.prog >= 0.64 ? 1 : 0;
      drawStoneAt(ctx, q.x, q.y, SR * q.s, teamInfo(s, s.turn), s.aim.spin * 0.7, false, t, s.armedSkill, led);
    }
  }
  drawSkipBroomTarget(ctx, s, w2s);
  drawDualSweepers(ctx, s, t, w2s);
  drawReleaseTimingMeter(ctx, s, w2s);
  drawCaliperMeasure(ctx, s, t, w2s);
  drawParticles(ctx, s, w2s);
  res.counting.forEach((e, i) => { const q = w2s(s, e.stone.x, e.stone.y); if (q.y >= SS.y - 24 && q.y <= SS.y + SS.h + 24) badge(ctx, q.x + SR * q.s * 0.85, q.y - SR * q.s * 0.85, i + 1, 9.5); });
  drawFaultToast(ctx, s);
  ctx.restore();

  drawTopLaneMarkers(ctx, s, view, topLaneMarkers(s), w2s);
  drawScrollTrackAndChips(ctx, s, view);
  drawTopBar(ctx, s); drawLeftPanel(ctx, s); drawRightPanel(ctx, s, res, aimSim, ratio, wear); drawBanner(ctx, s);
  if (s.showGameOverMenu && s.phase === "matchOver") drawGameOverMenu(ctx, s);
  if (s.paused) drawPauseMenu(ctx, s);
  drawHelp(ctx, s);
}
