// Camera projection, aim sight ratio model & master frame compositor across rink, HUD and menus.
import { HACK, HACK_CAM_X as KCX, HOUSE, HOUSE_CAM_X as HCX, NEAR_HOG_LINE_X as NHX, SHEET, STONE_RADIUS as SR, iceInfo, playerMods, teamInfo } from "./config.js";
import { pebbleWearOf, scoreEnd, simulateShot } from "./physics.js";
import { isHumanControlled } from "./match.js";
import { badge, clp, drawBackdrop, rr } from "./ui.js";
import { CAMERA_SCALE, OVERVIEW_SCALE, SHEET_CY, SHEET_SCREEN, drawActiveTrail, drawAimGuide, drawCaliperMeasure, drawDualSweepers, drawFaultToast, drawFrostTracks, drawGhostReplay, drawParticles, drawReleaseTimingMeter, drawRinkViewport, drawShotStopwatch, drawSkipBroomTarget, drawStoneAt, drawScrollTrackAndChips, drawTopLaneMarkers } from "./rink.js";
import { INSET, drawBanner, drawHelp, drawLeftPanel, drawRightPanel, drawTopBar } from "./hud.js";
import { drawGameOverMenu, drawPauseMenu, drawTitleMenu } from "./menus.js";

export { EDGE_CHIPS, SCROLL_TRACK, SHEET_CY, SHEET_SCREEN } from "./rink.js";
export { BUTTONS, INSET, PANEL_X, WEIGHT_SLIDER } from "./hud.js";
export { CAMPAIGN_CARDS, LADDER_CARDS, PUZZLE_CARDS, TEAM_CARDS, overlayButtons } from "./menus.js";
export const OVERVIEW_CAM_X = SHEET.x + SHEET.width / 2;

export function nextCameraX(s, dt) {
  const cam = s?.camera || { x: KCX, mode: "manual" }, k = (r) => 1 - Math.exp(-r * dt);
  if (cam.overview) return OVERVIEW_CAM_X;
  if (s.phase === "measure") return cam.x + (HCX - cam.x) * k(8);
  if (s.phase === "kick" && s.kick) return cam.x + (clp(s.kick.x + 190, KCX, HCX) - cam.x) * k(7);
  if (s.phase === "sliding" || cam.mode === "follow") return cam.x + ((s.running?.live ? clp(s.running.x + 175, KCX, HCX) : HCX) - cam.x) * k(6.5);
  if (cam.mode === "manual" || (cam.holdTimer || 0) > 0) return cam.x;
  const tx = cam.mode === "settle" ? HCX : (cam.targetX ?? KCX), nx = cam.x + (tx - cam.x) * k(7.5);
  return Math.abs(tx - nx) < 0.8 ? tx : nx;
}

export function viewOf(s) {
  const cam = s?.camera || {};
  if (cam.overview) return { s: OVERVIEW_SCALE, camX: OVERVIEW_CAM_X, overview: true };
  let cx = cam.x;
  if (typeof cx !== "number" || !Number.isFinite(cx)) cx = s?.phase === "sliding" && s.running ? s.running.x + 160 : ["endBreak", "matchOver", "measure"].includes(s?.phase) ? HCX : KCX;
  return { s: CAMERA_SCALE, camX: clp(cx, KCX - 40, HCX + 40), overview: false };
}

export const worldToScreen = (st, wx, wy) => { const { s, camX } = viewOf(st); return { x: 640 + (wy - HOUSE.y) * s, y: SHEET_CY - (wx - camX) * s, s }; };
export const screenToWorld = (st, p) => { const { s, camX } = viewOf(st); return { x: camX + (SHEET_CY - p.y) / s, y: HOUSE.y + (p.x - 640) / s, s }; };
export const screenAimAngle = (st, p) => { const w = screenToWorld(st, p); return clp(Math.atan2(w.y - HACK.y, Math.max(90, w.x - HACK.x)), -0.12, 0.12); };
export const insetToWorld = (p) => ({ x: HOUSE.x + (INSET.houseY - p.y) / INSET.k, y: HOUSE.y + (p.x - INSET.cx) / INSET.k });

export function topLaneMarkers(st) {
  const v = viewOf(st);
  if (v.overview) return [];
  const hw = (SHEET.height / 2) * v.s, shot = scoreEnd(st.stones || []).counting[0]?.stone || null, px = [];
  return (st.stones || []).filter((s) => s?.live).slice().sort((a, b) => b.x - a.x).map((stone) => {
    const q = worldToScreen(st, stone.x, stone.y), x = clp(q.x, 648 - hw, 632 + hw), tier = Math.min(2, px.filter((u) => Math.abs(u - x) < 5.5).length);
    px.push(x);
    return { stone, team: stone.team, x, tier, offscreenTop: q.y < SHEET_SCREEN.y + 6, isRunning: stone === st.running && st.phase === "sliding", isShot: stone === shot };
  });
}

export const drawStone = (c, st, hi, t = 0, v = null, s = null) => drawStoneAt(c, v ? v.x : st.x, v ? v.y : st.y, v ? SR * v.s : SR, teamInfo(s, st.team), st.angle, hi, t);

export function aimShownRatio(s) {
  const m = s?.aimAssist || "normal", base = m === "pro" ? 0.18 : m === "assist" ? 0.78 : 0.34;
  const bon = !(s?.turn ?? 0) ? playerMods(s).sightBonus : 0, sk = s?.armedSkill === "eagle" ? 0.22 : s?.armedSkill === "curl" ? 0.14 : 0;
  return Math.min(m === "pro" ? 0.68 : 1, base + bon + sk + (s?.mode === "puzzle" && m !== "pro" ? 0.22 : 0));
}

export function render(ctx, raw, now) {
  const s = raw.replayActive && raw.replayView ? raw.replayView : raw, t = typeof now === "number" ? now : (s.now || 0);
  raw.now = s.now = t;
  if (s.screen === "menu") { drawTitleMenu(ctx, s, t); drawHelp(ctx, s); return; }
  const dpr = typeof window !== "undefined" ? Math.min(2, window.devicePixelRatio || 1) : 1, view = viewOf(s), res = scoreEnd(s.stones), wear = pebbleWearOf(s), rat = aimShownRatio(s);
  const sim = s.phase === "aim" && isHumanControlled(s.mode ?? "ai", s.turn) ? getAimSim(s, wear) : null, SS = SHEET_SCREEN, w2s = worldToScreen, inY = (y) => y >= SS.y - 36 && y <= SS.y + SS.h + 36;

  drawBackdrop(ctx, t); drawRinkViewport(ctx, s, view, dpr, w2s, wear);
  ctx.save(); rr(ctx, SS.x, SS.y, SS.w, SS.h, 16); ctx.clip();
  drawFrostTracks(ctx, s, w2s); drawGhostReplay(ctx, s, w2s);
  for (const st of s.stones) if (st === s.running || st.trailFade > 0) drawActiveTrail(ctx, s, st, st === s.running ? 1 : st.trailFade * 0.45, w2s);
  if (sim) drawAimGuide(ctx, s, sim, rat, w2s);
  for (const st of s.stones) if (st.live) {
    const q = w2s(s, st.x, st.y);
    if (inY(q.y)) drawStoneAt(ctx, q.x, q.y, SR * q.s, teamInfo(s, st.team), st.angle, st === s.countingStone, t, st.activeSkill, st === s.running && st.x >= NHX ? (st.hogFault ? -1 : 1) : 0);
  }
  if (s.phase === "aim" || s.phase === "kick") {
    const q = w2s(s, s.phase === "kick" && s.kick ? s.kick.x : HACK.x, HACK.y);
    if (inY(q.y)) drawStoneAt(ctx, q.x, q.y, SR * q.s, teamInfo(s, s.turn), s.aim.spin * 0.7, false, t, s.armedSkill, s.phase === "kick" && s.kick?.prog > 0.91 ? -1 : s.phase === "kick" && s.kick?.prog >= 0.64 ? 1 : 0);
  }
  drawSkipBroomTarget(ctx, s, w2s); drawDualSweepers(ctx, s, t, w2s); drawShotStopwatch(ctx, s, w2s);
  drawReleaseTimingMeter(ctx, s, w2s); drawCaliperMeasure(ctx, s, t, w2s); drawParticles(ctx, s, w2s);
  res.counting.forEach((e, i) => { const q = w2s(s, e.stone.x, e.stone.y); if (inY(q.y)) badge(ctx, q.x + SR * q.s * 0.85, q.y - SR * q.s * 0.85, i + 1, 9.5); });
  drawFaultToast(ctx, s); ctx.restore();

  drawTopLaneMarkers(ctx, s, view, topLaneMarkers(s), w2s); drawScrollTrackAndChips(ctx, s, view);
  drawTopBar(ctx, s); drawLeftPanel(ctx, s, sim); drawRightPanel(ctx, s, res, sim, rat, wear); drawBanner(ctx, s);
  if (s.showGameOverMenu && s.phase === "matchOver") drawGameOverMenu(ctx, s);
  if (s.paused) drawPauseMenu(ctx, s);
  drawHelp(ctx, s);
}

let aimC = { key: "", sim: null };
function getAimSim(s, wear) {
  const { aim, armedSkill: sk } = s, ice = { ...iceInfo(s), wear }, m = playerMods(s);
  const key = `${s.end}|${s.thrown}|${s.iceVersion || 0}|${ice.id}|${wear.toFixed(2)}|${s.teamIndex || 0}|${m.baseCurl}|${m.baseMass}|${sk || ""}|${s.stones.map((x) => `${x.team}:${Math.round(x.x)},${Math.round(x.y)},${x.live ? 1 : 0}`).join(";")}|${aim.angle.toFixed(4)}|${aim.power}|${aim.spin}`;
  if (aimC.key !== key) {
    const p0 = !s.turn && s.mode !== "puzzle";
    aimC = { key, sim: simulateShot(s.stones, aim.angle, aim.power, aim.spin, false, 0, s.iceGrid || null, { iceOpts: ice, curlBoost: (p0 ? m.baseCurl : 1) * (sk === "curl" ? 1.55 : sk === "eagle" ? 1.72 : 1), mass: Math.max(p0 ? m.baseMass : 1, sk === "quake" ? 2.25 : sk === "heavy" ? 1.95 : 1), quakeShock: sk === "quake" }) };
  }
  return aimC.sim;
}
