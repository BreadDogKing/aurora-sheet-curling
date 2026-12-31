// Sub-Zero Arctic Frost renderer for Aurora Sheet:
// 4 Random Initial Ice Surfaces + 3 Local Ice States, 4 Playable Teams, 8-Stage Campaign & Upgrades.
import {
  BACK_LINE_X, CAMPAIGN_STAGES, DEFAULT_ENDS, HACK, HACK_CAM_X, HOG_LINE_X,
  HOUSE, HOUSE_CAM_X, NEAR_HOG_LINE_X, PLAYER_TEAMS, POWER_MAX, POWER_MIN,
  RIVALS, SHEET, STONE_RADIUS, UPGRADES, VIEW,
  iceInfo, playerMods, teamInfo, teamSkills, upgradeCost, weightLabel,
} from "./config.js";
import { iceCellAt, scoreEnd, simulateShot, speedOf } from "./physics.js";
import { isHumanControlled } from "./match.js";
import { PUZZLES } from "./puzzles.js";

const SS = { x: 268, y: 64, w: 744, h: 644, width: 744, height: 644 };
export const SHEET_SCREEN = SS;
export const SHEET_CY = 386;
export const PANEL_X = 12;
export const WEIGHT_SLIDER = { x: 28, y: 338, w: 212, h: 24 };
export const SCROLL_TRACK = { x: 984, y: 86, w: 14, h: 600 };
export const EDGE_CHIPS = {
  top: { id: "chipHouse", x: 278, y: 76, w: 123, h: 26 },
  bottom: { id: "chipHack", x: 278, y: 670, w: 123, h: 26 },
};
const INS = { x: 1040, y: 94, w: 212, h: 236, cx: 1146, houseY: 152, k: 0.34 };
export const INSET = INS;

export const LADDER_CARDS = RIVALS.map((_, i) => ({ id: `rival:${i}`, rivalIndex: i, x: 74 + i * 290, y: 148, w: 262, h: 302 }));
export const PUZZLE_CARDS = PUZZLES.map((_, i) => ({ id: `puzzle:${i}`, puzzleIndex: i, x: 130 + (i % 3) * 348, y: 178 + Math.floor(i / 3) * 184, w: 324, h: 164 }));
export const CAMPAIGN_CARDS = CAMPAIGN_STAGES.map((_, i) => ({ id: `stage:${i}`, stageIndex: i, x: 78 + (i % 4) * 286, y: 166 + Math.floor(i / 4) * 190, w: 268, h: 172 }));
export const TEAM_CARDS = PLAYER_TEAMS.map((_, i) => ({ id: `team:${i}`, teamIndex: i, x: 74 + (i % 2) * 280, y: 166 + Math.floor(i / 2) * 190, w: 266, h: 174 }));

const CAMERA_SCALE = 0.88, OVERVIEW_SCALE = 0.19;
export const OVERVIEW_CAM_X = SHEET.x + SHEET.width / 2;

const mkBtn = (id, x, y, w, h, label, extra = {}) => ({ id, x, y, w, h, label, ...extra });
export const BUTTONS = [
  mkBtn("help", 1126, 15, 34, 34, "?"),
  mkBtn("pause", 1168, 15, 86, 34, "MENU"),
  mkBtn("housePip", INS.x, INS.y, INS.w, INS.h, ""),
  mkBtn("spinLeft", 28, 440, 66, 34, "↺ A"),
  mkBtn("spinStraight", 101, 440, 66, 34, "↑ S"),
  mkBtn("spinRight", 174, 440, 66, 34, "D ↻"),
  mkBtn("view", 28, 506, 212, 36, "▲ Peek House (V)"),
  mkBtn("skill:0", 28, 596, 66, 58, "FREEZE", { skillOnly: true }),
  mkBtn("skill:1", 101, 596, 66, 58, "CURL+", { skillOnly: true }),
  mkBtn("skill:2", 174, 596, 66, 58, "HAMMER", { skillOnly: true }),
  mkBtn("clearIce", 1040, 504, 212, 28, "Resurface Random Ice (C)", { practiceOnly: true }),
  mkBtn("sweepL", 1040, 574, 66, 56, "◀ LEFT\nQ"),
  mkBtn("sweep", 1113, 574, 66, 56, "SWEEP\nSpace"),
  mkBtn("sweepR", 1186, 574, 66, 56, "RIGHT ▶\nE"),
];

export function nextCameraX(state, dt) {
  const cam = state?.camera || { x: HACK_CAM_X, mode: "manual" };
  if (cam.overview) return OVERVIEW_CAM_X;
  if (state.phase === "sliding" || cam.mode === "follow") {
    const target = state.running?.live ? Math.max(HACK_CAM_X, Math.min(HOUSE_CAM_X, state.running.x + 175)) : HOUSE_CAM_X;
    return cam.x + (target - cam.x) * (1 - Math.exp(-6.5 * dt));
  }
  if (cam.mode === "manual" || (cam.holdTimer || 0) > 0) return cam.x;
  const target = cam.mode === "settle" ? HOUSE_CAM_X : (cam.targetX ?? HACK_CAM_X);
  const next = cam.x + (target - cam.x) * (1 - Math.exp(-7.5 * dt));
  return Math.abs(target - next) < 0.8 ? target : next;
}

export function viewOf(state) {
  const camera = state?.camera || {};
  if (camera.overview) return { s: OVERVIEW_SCALE, camX: OVERVIEW_CAM_X, overview: true };
  let camX = camera.x;
  if (typeof camX !== "number" || !Number.isFinite(camX)) {
    camX = state?.phase === "sliding" && state.running ? state.running.x + 160
      : (state?.phase === "endBreak" || state?.phase === "matchOver") ? HOUSE_CAM_X : HACK_CAM_X;
  }
  return { s: CAMERA_SCALE, camX: Math.max(HACK_CAM_X - 40, Math.min(HOUSE_CAM_X + 40, camX)), overview: false };
}

export function worldToScreen(state, wx, wy) {
  const { s, camX } = viewOf(state);
  return { x: 640 + (wy - HOUSE.y) * s, y: SHEET_CY - (wx - camX) * s, s };
}
const w2s = worldToScreen;

export function screenToWorld(state, p) {
  const { s, camX } = viewOf(state);
  return { x: camX + (SHEET_CY - p.y) / s, y: HOUSE.y + (p.x - 640) / s, s };
}

export function screenAimAngle(state, p) {
  const w = screenToWorld(state, p);
  return Math.max(-0.12, Math.min(0.12, Math.atan2(w.y - HACK.y, Math.max(90, w.x - HACK.x))));
}

const FONT = "'Barlow', 'Source Sans 3', 'Segoe UI', system-ui, sans-serif";
const font = (weight, size) => `${weight} ${size}px ${FONT}`;
const HOUSE_RINGS = ["#3B9EDB", "#F8FEFF", "#67D4F0", "#FFFFFF"];
const K = {
  ink: "#082F49", body: "#0C4A6E", muted: "#155E75", faint: "#336B87",
  primary: "#0284C7", secondary: "#0369A1", aurora: "#0F766E",
  border: "rgba(3,105,161,0.26)", divider: "rgba(3,105,161,0.15)",
};

function rr(ctx, x, y, w, h, r) {
  const k = Math.min(r, w / 2, h / 2);
  ctx.beginPath(); ctx.moveTo(x + k, y);
  ctx.arcTo(x + w, y, x + w, y + h, k); ctx.arcTo(x + w, y + h, x, y + h, k);
  ctx.arcTo(x, y + h, x, y, k); ctx.arcTo(x, y, x + w, y, k); ctx.closePath();
}

function txt(ctx, str, x, y, weight, size, color, align = "left") {
  ctx.fillStyle = color; ctx.font = font(weight, size);
  if (align !== "left") ctx.textAlign = align;
  ctx.fillText(str, x, y);
  if (align !== "left") ctx.textAlign = "left";
}

function boxFill(ctx, x, y, w, h, r, fill, stroke = null, lw = 1.2) {
  rr(ctx, x, y, w, h, r);
  if (fill) { ctx.fillStyle = fill; ctx.fill(); }
  if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw; ctx.stroke(); }
}

function circle(ctx, x, y, r, fill, stroke = null, lw = 1.2) {
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2);
  if (fill) { ctx.fillStyle = fill; ctx.fill(); }
  if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw; ctx.stroke(); }
}

function line(ctx, x1, y1, x2, y2, stroke, lw = 1) {
  ctx.strokeStyle = stroke; ctx.lineWidth = lw;
  ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
}

const divider = (ctx, x, y, w) => line(ctx, x, y, x + w, y, K.divider, 1);

function glassCard(ctx, x, y, w, h, r = 14) {
  ctx.save();
  ctx.shadowColor = "rgba(12,74,110,0.15)"; ctx.shadowBlur = 18; ctx.shadowOffsetY = 5;
  const bg = ctx.createLinearGradient(x, y, x, y + h);
  bg.addColorStop(0, "rgba(246,252,255,0.92)"); bg.addColorStop(1, "rgba(224,243,253,0.89)");
  boxFill(ctx, x, y, w, h, r, bg);
  ctx.restore();
  ctx.save(); rr(ctx, x, y, w, h, r); ctx.clip();
  const frost = ctx.createLinearGradient(x, y, x + w, y + h * 0.7);
  frost.addColorStop(0, "rgba(255,255,255,0.76)"); frost.addColorStop(0.55, "rgba(255,255,255,0.12)"); frost.addColorStop(1, "rgba(125,211,252,0.18)");
  ctx.fillStyle = frost; ctx.fillRect(x, y, w, h);
  ctx.restore();
  boxFill(ctx, x + 1, y + 1, w - 2, h - 2, Math.max(1, r - 1), null, "rgba(255,255,255,0.88)", 1);
  boxFill(ctx, x, y, w, h, r, null, K.border, 1.25);
}

function drawCoin(ctx, cx, cy, r = 7.5) {
  const g = ctx.createRadialGradient(cx - r * 0.3, cy - r * 0.3, r * 0.1, cx, cy, r);
  g.addColorStop(0, "#FEF08A"); g.addColorStop(0.65, "#F59E0B"); g.addColorStop(1, "#D97706");
  circle(ctx, cx, cy, r, g, "#B45309", 1.2);
  txt(ctx, "C", cx, cy + r * 0.44, 800, r * 1.15, "#78350F", "center");
}

function coinPill(ctx, x, y, w, h, coins, prefix = "") {
  boxFill(ctx, x, y, w, h, h / 2, "rgba(254,243,199,0.92)", "rgba(217,119,6,0.52)", 1.3);
  drawCoin(ctx, x + 15, y + h / 2, 7.2);
  txt(ctx, `${prefix}${coins}`, x + 28, y + h / 2 + 4.5, 800, 12.2, "#92400E");
}

function wrapPx(ctx, text, maxWidth) {
  const words = String(text || "").split(/\s+/).filter(Boolean), lines = [];
  let ln = "";
  for (const word of words) {
    const t = ln ? `${ln} ${word}` : word;
    if (ctx.measureText(t).width > maxWidth && ln) { lines.push(ln); ln = word; } else ln = t;
  }
  if (ln) lines.push(ln);
  return lines;
}

function drawButton(ctx, box, label, active, opts = {}) {
  const primary = Boolean(opts.primary), sweep = Boolean(opts.sweep), disabled = Boolean(opts.disabled);
  const filled = !disabled && ((active && sweep) || active || primary);
  ctx.save();
  if (disabled) ctx.globalAlpha = 0.48;
  const g = ctx.createLinearGradient(box.x, box.y, box.x, box.y + box.h);
  if (active && sweep) { g.addColorStop(0, "#14B8A6"); g.addColorStop(1, "#0F766E"); }
  else if (filled) { g.addColorStop(0, opts.accent || "#0284C7"); g.addColorStop(1, opts.accentDark || "#0369A1"); }
  else { g.addColorStop(0, "rgba(255,255,255,0.90)"); g.addColorStop(1, "rgba(214,238,252,0.80)"); }
  const stroke = active && sweep ? "#0F766E" : filled ? (opts.accentDark || "#0369A1") : (opts.ring || "rgba(3,105,161,0.28)");
  boxFill(ctx, box.x, box.y, box.w, box.h, opts.radius ?? 9, g, stroke, filled || opts.ring ? 1.6 : 1.2);

  const col = filled ? "#FFFFFF" : K.ink, lines = String(label).split("\n");
  if (lines.length > 1) {
    txt(ctx, lines[0], box.x + box.w / 2, box.y + box.h / 2 - 3, 800, opts.fontSize ?? 11.2, col, "center");
    ctx.globalAlpha *= filled ? 0.92 : 0.78;
    txt(ctx, lines[1], box.x + box.w / 2, box.y + box.h / 2 + 13, 700, 10, col, "center");
  } else {
    txt(ctx, label, box.x + box.w / 2, box.y + box.h / 2 + (opts.fontSize ? opts.fontSize * 0.34 : 4.5), 700, opts.fontSize ?? 12.5, col, "center");
  }
  ctx.restore();
}

function drawHammerPill(ctx, x, y) {
  boxFill(ctx, x, y - 11, 76, 22, 11, "#DFF2FE", "rgba(2,132,199,0.45)", 1.2);
  ctx.save(); ctx.translate(x + 13, y - 1); ctx.rotate(-0.7);
  ctx.fillStyle = "#075985"; ctx.fillRect(-1.3, -1, 2.6, 8.5); ctx.fillRect(-4.5, -4.5, 9, 4);
  ctx.restore();
  txt(ctx, "HAMMER", x + 22, y + 3.5, 800, 10.2, "#075985");
}

function drawStar(ctx, cx, cy, outerR, filled) {
  ctx.save(); ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const r = i % 2 === 0 ? outerR : outerR * 0.44, a = -Math.PI / 2 + (i * Math.PI) / 5;
    const px = cx + Math.cos(a) * r, py = cy + Math.sin(a) * r;
    if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fillStyle = filled ? "#F59E0B" : "rgba(3,105,161,0.14)"; ctx.fill();
  ctx.strokeStyle = filled ? "#B45309" : "rgba(3,105,161,0.32)"; ctx.lineWidth = 1.1; ctx.stroke();
  ctx.restore();
}

function drawPadlock(ctx, cx, cy, s = 1) {
  ctx.save(); ctx.translate(cx, cy); ctx.scale(s, s);
  ctx.strokeStyle = "#475569"; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(0, -3, 4.5, Math.PI, 0); ctx.stroke();
  boxFill(ctx, -6.5, -3, 13, 10, 2.5, "#64748B");
  ctx.restore();
}

function avatar(ctx, cx, cy, r, p, locked = false) {
  const c = p.color || "#0D9488", dark = p.dark || "#0F766E", light = p.light || "#CCFBF1", hair = p.hair || "#0F172A";
  ctx.save();
  const bg = ctx.createRadialGradient(cx - r * 0.25, cy - r * 0.3, r * 0.1, cx, cy, r);
  bg.addColorStop(0, "#FFFFFF"); bg.addColorStop(1, locked ? "#CBD5E1" : light);
  circle(ctx, cx, cy, r, bg); ctx.clip();

  ctx.save(); ctx.translate(cx, cy);
  if (locked) ctx.globalAlpha = 0.42;
  ctx.lineCap = "round"; line(ctx, -r * 0.62, r * 0.22, r * 0.58, -r * 0.48, "#1E293B", Math.max(1.8, r * 0.10));
  ctx.save(); ctx.translate(r * 0.52, -r * 0.45); ctx.rotate(-0.54);
  boxFill(ctx, -r * 0.28, -r * 0.10, r * 0.56, r * 0.20, r * 0.07, c, dark, 1);
  ctx.restore();

  ctx.fillStyle = c; ctx.strokeStyle = dark; ctx.lineWidth = Math.max(1.2, r * 0.06);
  ctx.beginPath(); ctx.ellipse(0, r * 0.22, r * 0.62, r * 0.36, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  line(ctx, -r * 0.48, r * 0.18, -r * 0.26, r * 0.14, "rgba(255,255,255,0.85)", Math.max(1.2, r * 0.07));
  line(ctx, r * 0.26, r * 0.14, r * 0.48, r * 0.18, "rgba(255,255,255,0.85)", Math.max(1.2, r * 0.07));
  circle(ctx, -r * 0.28, r * 0.02, r * 0.12, dark);
  circle(ctx, r * 0.22, -r * 0.26, r * 0.12, dark);
  circle(ctx, 0, r * 0.10, r * 0.27, "#FDE68A");
  ctx.fillStyle = hair; ctx.beginPath(); ctx.arc(0, r * 0.14, r * 0.26, -0.15, Math.PI + 0.15); ctx.fill();
  ctx.strokeStyle = c; ctx.lineWidth = Math.max(1.5, r * 0.09);
  ctx.beginPath(); ctx.arc(0, r * 0.12, r * 0.24, Math.PI * 1.15, Math.PI * 1.85); ctx.stroke();

  if (p.crown) {
    ctx.fillStyle = "#F59E0B"; ctx.strokeStyle = "#92400E"; ctx.lineWidth = 1;
    ctx.beginPath();
    for (const [qx, qy] of [[-0.20, -0.18], [-0.24, -0.42], [-0.08, -0.28], [0, -0.48], [0.08, -0.28], [0.24, -0.42], [0.20, -0.18]]) {
      ctx.lineTo(r * qx, r * qy);
    }
    ctx.closePath(); ctx.fill(); ctx.stroke();
  }
  ctx.restore(); ctx.restore();
  circle(ctx, cx, cy, r, null, locked ? "#94A3B8" : c, r > 22 ? 2.4 : 1.8);
  if (locked && r > 20) drawPadlock(ctx, cx, cy + 2, 1.2);
}

function crystal(ctx, cx, cy, r, alpha) {
  ctx.save(); ctx.translate(cx, cy); ctx.globalAlpha = alpha;
  ctx.strokeStyle = "#FFFFFF"; ctx.lineWidth = 1.15; ctx.lineCap = "round";
  for (let k = 0; k < 3; k++) {
    const b = r * 0.56, t = r * 0.28;
    ctx.beginPath(); ctx.moveTo(0, -r); ctx.lineTo(0, r);
    ctx.moveTo(-t, -b - t * 0.55); ctx.lineTo(0, -b); ctx.lineTo(t, -b - t * 0.55);
    ctx.moveTo(-t, b + t * 0.55); ctx.lineTo(0, b); ctx.lineTo(t, b + t * 0.55);
    ctx.stroke(); ctx.rotate(Math.PI / 3);
  }
  ctx.restore();
}

function drawBackdrop(ctx, now) {
  const sky = ctx.createLinearGradient(0, 0, 0, VIEW.height);
  sky.addColorStop(0, "#B8DDF2"); sky.addColorStop(0.5, "#DCF0FA"); sky.addColorStop(1, "#C5E2F3");
  ctx.fillStyle = sky; ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  for (let band = 0; band < 3; band++) {
    ctx.beginPath();
    for (let x = 0; x <= VIEW.width; x += 20) {
      const y = 26 + band * 34 + Math.sin(x / 230 + now / 3600 + band * 1.7) * 14;
      if (x === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.strokeStyle = ["rgba(255,255,255,0.52)", "rgba(14,165,233,0.16)", "rgba(20,184,166,0.13)"][band];
    ctx.lineWidth = 24 - band * 5; ctx.lineCap = "round"; ctx.stroke();
  }
  ctx.fillStyle = "#FFFFFF";
  for (let i = 0; i < 42; i++) {
    ctx.globalAlpha = 0.35 + ((i * 7) % 10) / 22;
    ctx.fillRect((i * 197 + 31) % VIEW.width, (i * 83 + 11) % 160, 2, 2);
  }
  ctx.globalAlpha = 1;
  for (const [cx, cy, r, a] of [[96, 110, 14, 0.34], [310, 92, 10, 0.30], [968, 96, 11, 0.30], [1188, 118, 15, 0.34]]) crystal(ctx, cx, cy, r, a);
}

const pebbles = Array.from({ length: 1350 }, (_, i) => ({
  x: SHEET.x + ((i * 7919) % SHEET.width), y: SHEET.y + ((i * 104729) % SHEET.height),
  r: 0.75 + ((i * 31) % 9) / 8, a: 0.04 + ((i * 17) % 9) / 110,
}));

let iceCache = null, iceCacheKey = "";
function ensureIceCache(dpr, ice) {
  if (typeof document === "undefined") return null;
  const scale = Math.min(1.76, Math.max(1, dpr * CAMERA_SCALE)), key = `${scale.toFixed(2)}:${ice.id}`;
  if (iceCache && iceCacheKey === key) return iceCache;
  iceCacheKey = key; iceCache = document.createElement("canvas");
  iceCache.width = Math.round(SHEET.height * scale); iceCache.height = Math.round(SHEET.width * scale);
  const c = iceCache.getContext("2d"); c.scale(scale, scale); paintVerticalIce(c, ice);
  return iceCache;
}

function paintVerticalIce(c, ice) {
  const W = SHEET.height, H = SHEET.width, uOf = (wy) => wy - SHEET.y, vOf = (wx) => SHEET.x + SHEET.width - wx;
  const grad = c.createLinearGradient(0, 0, 0, H);
  grad.addColorStop(0, "#FBFEFF"); grad.addColorStop(0.5, ice.tint); grad.addColorStop(1, ice.bot);
  c.fillStyle = grad; c.fillRect(0, 0, W, H);

  c.fillStyle = ice.id === "glaze" ? "rgba(255,255,255,0.72)" : "rgba(255,255,255,0.50)";
  for (let k = 0; k < (ice.id === "glaze" ? 8 : 5); k++) {
    const y0 = 150 + k * (ice.id === "glaze" ? 420 : 680);
    c.beginPath(); c.moveTo(0, y0); c.lineTo(W, y0 - 160); c.lineTo(W, y0 - 75); c.lineTo(0, y0 + 85); c.closePath(); c.fill();
  }
  const pebAlpha = ice.id === "glaze" ? 0.55 : ice.id === "swing" ? 1.35 : 1;
  for (const p of pebbles) circle(c, uOf(p.y), vOf(p.x), p.r, `rgba(56,128,172,${(p.a * pebAlpha).toFixed(3)})`);

  const fgzTop = vOf(HOUSE.x - HOUSE.radii[0]), fgzBottom = vOf(HOG_LINE_X);
  c.fillStyle = "rgba(56,189,248,0.11)"; c.fillRect(0, fgzTop, W, fgzBottom - fgzTop);
  c.save(); c.translate(16, (fgzTop + fgzBottom) / 2); c.rotate(-Math.PI / 2);
  txt(c, "FREE GUARD ZONE", 0, 0, 700, 12, "rgba(12,74,110,0.56)", "center");
  c.restore();

  for (let wx = NEAR_HOG_LINE_X + 240; wx < HOG_LINE_X - 80; wx += 240) {
    const v = vOf(wx), m = `${Math.round((HOUSE.x - wx) / 72)}m`;
    line(c, 0, v, 12, v, "rgba(12,74,110,0.24)", 1.4); line(c, W - 12, v, W, v, "rgba(12,74,110,0.24)", 1.4);
    txt(c, m, 16, v + 4, 700, 11, "rgba(12,74,110,0.52)");
    txt(c, m, W - 16, v + 4, 700, 11, "rgba(12,74,110,0.52)", "right");
  }

  const cu = uOf(HOUSE.y), hv = vOf(HOUSE.x);
  line(c, cu, 0, cu, H, "rgba(2,132,199,0.32)", 2);
  HOUSE.radii.forEach((radius, i) => circle(c, cu, hv, radius, HOUSE_RINGS[i], "rgba(3,105,161,0.34)", 1.6));
  circle(c, cu, hv, 5.5, "#0D9488");
  line(c, 0, hv, W, hv, "rgba(2,132,199,0.48)", 2.4);
  c.fillStyle = "rgba(2,132,199,0.52)"; c.fillRect(0, vOf(NEAR_HOG_LINE_X) - 2.2, W, 4.4);
  c.fillStyle = "#0284C7"; c.fillRect(0, vOf(HOG_LINE_X) - 3, W, 6); c.fillRect(0, vOf(BACK_LINE_X) - 2, W, 4);

  const hackV = vOf(HACK.x - 18);
  boxFill(c, cu - 38, hackV - 6.5, 28, 13, 4, "#155E75");
  boxFill(c, cu + 10, hackV - 6.5, 28, 13, 4, "#155E75");

  const lblCol = "rgba(8,47,73,0.72)";
  txt(c, "NEAR HOG", W - 12, vOf(NEAR_HOG_LINE_X) - 9, 700, 12.5, lblCol, "right");
  txt(c, "HOG LINE", W - 12, vOf(HOG_LINE_X) - 9, 700, 12.5, lblCol, "right");
  txt(c, "BACK", W - 12, vOf(BACK_LINE_X) - 8, 700, 12.5, lblCol, "right");
  txt(c, "HOUSE", 12, hv - HOUSE.radii[0] - 9, 700, 12.5, lblCol);
  txt(c, "HACK", 12, vOf(HACK.x) + 24, 700, 12.5, lblCol);
}

function drawRinkViewport(ctx, state, view, dpr) {
  const { s, camX } = view, ice = iceInfo(state);
  const iceLeft = 640 - (SHEET.height / 2) * s, iceRight = 640 + (SHEET.height / 2) * s;
  const iceTop = SHEET_CY - (SHEET.x + SHEET.width - camX) * s, iceBottom = SHEET_CY - (SHEET.x - camX) * s;

  ctx.save(); rr(ctx, SS.x, SS.y, SS.w, SS.h, 16); ctx.clip();
  const surround = ctx.createLinearGradient(SS.x, 0, SS.x + SS.w, 0);
  surround.addColorStop(0, "#AECFE5"); surround.addColorStop(0.5, "#CBE5F5"); surround.addColorStop(1, "#AECFE5");
  ctx.fillStyle = surround; ctx.fillRect(SS.x, SS.y, SS.w, SS.h);

  for (let sy = SS.y + 24; sy < SS.y + SS.h; sy += 64) line(ctx, SS.x, sy, SS.x + SS.w, sy - 18, "rgba(255,255,255,0.32)", 1.2);
  if (!view.overview) for (const [cx, cy, r] of [[334, 152, 12], [312, 408, 9], [344, 594, 11], [944, 214, 11], [954, 482, 12]]) crystal(ctx, cx, cy, r, 0.34);

  ctx.save();
  ctx.shadowColor = "rgba(12,74,110,0.22)"; ctx.shadowBlur = 22; ctx.fillStyle = ice.tint;
  const visTop = Math.max(SS.y - 30, iceTop), visBot = Math.min(SS.y + SS.h + 30, iceBottom);
  ctx.fillRect(iceLeft, visTop, iceRight - iceLeft, Math.max(0, visBot - visTop));
  ctx.restore();

  const cached = ensureIceCache(dpr, ice);
  if (cached) ctx.drawImage(cached, iceLeft, iceTop, iceRight - iceLeft, iceBottom - iceTop);
  else { ctx.save(); ctx.translate(iceLeft, iceTop); ctx.scale(s, s); paintVerticalIce(ctx, ice); ctx.restore(); }

  if ((state.slowMo || 0) > 0.05) {
    const hq = w2s(state, HOUSE.x, HOUSE.y);
    ctx.save(); ctx.globalAlpha = Math.min(0.45, state.slowMo * 0.55);
    circle(ctx, hq.x, hq.y, (HOUSE.radii[0] + 10) * s, null, "#06B6D4", 4);
    ctx.restore();
  }

  const railTop = Math.max(iceTop, SS.y), railBot = Math.min(iceBottom, SS.y + SS.h);
  line(ctx, iceLeft, railTop, iceLeft, railBot, "rgba(2,132,199,0.45)", 3.6);
  line(ctx, iceRight, railTop, iceRight, railBot, "rgba(2,132,199,0.45)", 3.6);
  line(ctx, iceLeft + 1, railTop, iceLeft + 1, railBot, "#FFFFFF", 1.8);
  line(ctx, iceRight - 1, railTop, iceRight - 1, railBot, "#FFFFFF", 1.8);

  if (!view.overview) {
    for (const [y0, flip] of [[SS.y, 1], [SS.y + SS.h, -1]]) {
      const fade = ctx.createLinearGradient(0, y0, 0, y0 + flip * 24);
      fade.addColorStop(0, "rgba(190,222,242,0.48)"); fade.addColorStop(1, "rgba(190,222,242,0)");
      ctx.fillStyle = fade; ctx.fillRect(SS.x, Math.min(y0, y0 + flip * 24), SS.w, 24);
    }
  }
  ctx.restore();
  boxFill(ctx, SS.x, SS.y, SS.w, SS.h, 16, null, "rgba(3,105,161,0.32)", 1.5);
}

function drawFrostTracks(ctx, state) {
  const tracks = state.frostTracks || [];
  if (!tracks.length) return;
  const minY = SS.y - 30, maxY = SS.y + SS.h + 30;
  for (const tr of tracks) {
    const pts = tr.pts;
    if (!pts || pts.length < 2) continue;
    const team = teamInfo(state, tr.team ?? 0);
    const glowColor = tr.natural ? "rgba(14,165,233,0.08)" : `${team.color}15`;
    const midColor = tr.natural ? "rgba(2,132,199,0.16)" : `${team.color}29`;

    let run = [], runScrubbed = false;
    const flush = () => {
      if (run.length < 2) { run = []; return; }
      const s = run[0].s;
      ctx.save(); ctx.lineCap = "round"; ctx.lineJoin = "round";
      ctx.beginPath(); run.forEach((q, idx) => (idx === 0 ? ctx.moveTo(q.x, q.y) : ctx.lineTo(q.x, q.y)));
      if (runScrubbed) {
        ctx.setLineDash([4, 7]); ctx.strokeStyle = "rgba(2,132,199,0.09)"; ctx.lineWidth = 10 * s; ctx.stroke();
      } else {
        ctx.strokeStyle = glowColor; ctx.lineWidth = 13 * s; ctx.stroke();
        ctx.strokeStyle = midColor; ctx.lineWidth = 4.5 * s; ctx.stroke();
        ctx.strokeStyle = "rgba(255,255,255,0.44)"; ctx.lineWidth = 1.3 * s; ctx.stroke();
        ctx.strokeStyle = tr.natural ? "#0284C7" : team.color;
        ctx.globalAlpha = 0.17; ctx.lineWidth = 1.15;
        for (let k = 5; k < run.length; k += 8) {
          const a = run[k - 1], b = run[k];
          ctx.save(); ctx.translate(b.x, b.y); ctx.rotate(Math.atan2(b.y - a.y, b.x - a.x));
          ctx.beginPath(); ctx.moveTo(-3.5 * s, -3 * s); ctx.lineTo(1.2 * s, 0); ctx.lineTo(-3.5 * s, 3 * s); ctx.stroke();
          ctx.restore();
        }
      }
      ctx.restore();
      run = [run[run.length - 1]];
    };
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i], q = w2s(state, p.x, p.y), scrubbed = (state.iceGrid ? iceCellAt(state.iceGrid, p.x, p.y) : 1) < 0;
      if (run.length && scrubbed !== runScrubbed) flush();
      runScrubbed = scrubbed;
      if (q.y >= minY - 90 && q.y <= maxY + 90) run.push(q);
      else if (run.length >= 2) { flush(); run = []; }
    }
    flush();
  }
}

function drawActiveTrail(ctx, state, stone, alpha) {
  if (!stone.trail || stone.trail.length < 2 || alpha <= 0.02) return;
  ctx.save(); ctx.globalAlpha = alpha; ctx.lineCap = "round";
  for (let i = 1; i < stone.trail.length; i++) {
    const a = w2s(state, stone.trail[i - 1].x, stone.trail[i - 1].y), b = w2s(state, stone.trail[i].x, stone.trail[i].y);
    if (Math.min(a.y, b.y) > SS.y + SS.h + 20 || Math.max(a.y, b.y) < SS.y - 20) continue;
    ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y);
    if (stone.trail[i].swept) {
      ctx.strokeStyle = "rgba(6,182,212,0.18)"; ctx.lineWidth = 17 * b.s; ctx.stroke();
      ctx.strokeStyle = "rgba(255,255,255,0.62)"; ctx.lineWidth = 5.5 * b.s; ctx.stroke();
    } else {
      ctx.strokeStyle = "rgba(20,184,166,0.14)"; ctx.lineWidth = 9 * b.s; ctx.stroke();
      ctx.strokeStyle = "rgba(255,255,255,0.44)"; ctx.lineWidth = 1.5 * b.s; ctx.stroke();
    }
  }
  for (let i = 3; i < stone.trail.length; i += 5) {
    const p = stone.trail[i];
    if (!p.swept) continue;
    const q = w2s(state, p.x, p.y);
    if (q.y < SS.y - 16 || q.y > SS.y + SS.h + 16) continue;
    const d = 6.5 * q.s;
    line(ctx, q.x - d, q.y - d * 0.7, q.x + d, q.y + d * 0.7, "rgba(2,132,199,0.28)", 1.2);
    line(ctx, q.x + d, q.y - d * 0.7, q.x - d, q.y + d * 0.7, "rgba(2,132,199,0.28)", 1.2);
  }
  ctx.restore();
}

export function topLaneMarkers(state) {
  const view = viewOf(state);
  if (view.overview) return [];
  const halfW = (SHEET.height / 2) * view.s, minX = 640 - halfW + 8, maxX = 640 + halfW - 8;
  const shotStone = scoreEnd(state.stones || []).counting[0]?.stone || null;
  const live = (state.stones || []).filter((st) => st && st.live).slice().sort((a, b) => b.x - a.x);
  const placedX = [];
  return live.map((stone) => {
    const q = w2s(state, stone.x, stone.y), x = Math.max(minX, Math.min(maxX, q.x));
    const nearby = placedX.filter((px) => Math.abs(px - x) < 5.5).length;
    placedX.push(x);
    return {
      stone, team: stone.team, x, tier: Math.min(2, nearby),
      offscreenTop: q.y < SS.y + 6, isRunning: stone === state.running && state.phase === "sliding", isShot: stone === shotStone,
    };
  });
}

function drawTopLaneMarkers(ctx, state, view) {
  const markers = topLaneMarkers(state);
  if (!markers.length && !(state.phase === "aim" && isHumanControlled(state.mode ?? "ai", state.turn))) return;
  const halfW = (SHEET.height / 2) * view.s, iceLeft = 640 - halfW, iceRight = 640 + halfW, topY = SS.y;
  ctx.save(); rr(ctx, SS.x, SS.y, SS.w, SS.h, 16); ctx.clip();
  const strip = ctx.createLinearGradient(0, topY, 0, topY + 24);
  strip.addColorStop(0, "rgba(226,244,253,0.88)"); strip.addColorStop(1, "rgba(226,244,253,0)");
  ctx.fillStyle = strip; ctx.fillRect(iceLeft, topY, iceRight - iceLeft, 24);
  line(ctx, iceLeft, topY + 2.5, iceRight, topY + 2.5, "rgba(2,132,199,0.24)", 1);
  line(ctx, 640, topY + 1, 640, topY + 7, "rgba(2,132,199,0.24)", 1);

  for (const m of markers) {
    const tipY = topY + 3.5 + m.tier * 5.5, hw = m.isRunning || m.isShot ? 7.2 : 6.2, th = m.isRunning || m.isShot ? 10.2 : 8.8;
    const team = teamInfo(state, m.team), baseA = m.offscreenTop || m.isRunning ? 0.98 : 0.84;
    ctx.save(); ctx.globalAlpha = baseA;
    if (m.tier === 0) {
      ctx.globalAlpha = baseA * 0.42;
      line(ctx, m.x, tipY + th, m.x, tipY + th + 4.5, team.color, 1.4);
      ctx.globalAlpha = baseA;
    }
    ctx.beginPath(); ctx.moveTo(m.x, tipY); ctx.lineTo(m.x - hw, tipY + th); ctx.lineTo(m.x + hw, tipY + th); ctx.closePath();
    ctx.fillStyle = team.color; ctx.fill();
    ctx.lineJoin = "round"; ctx.strokeStyle = m.isRunning ? "#082F49" : "#FFFFFF"; ctx.lineWidth = m.isRunning ? 1.8 : 1.5; ctx.stroke();
    if (m.isShot) circle(ctx, m.x, tipY + th * 0.64, 1.8, "#FFFFFF");
    ctx.restore();
  }
  ctx.restore();
}

function drawScrollTrackAndChips(ctx, state, view) {
  const { x, y, w, h } = SCROLL_TRACK, yOfWorld = (wx) => y + h - ((wx - SHEET.x) / SHEET.width) * h;
  boxFill(ctx, x, y, w, h, 7, "rgba(244,251,255,0.86)", "rgba(3,105,161,0.30)", 1);
  circle(ctx, x + w / 2, yOfWorld(HOUSE.x), 4, "#0284C7");
  ctx.fillStyle = "rgba(2,132,199,0.75)"; ctx.fillRect(x + 2, yOfWorld(HOG_LINE_X) - 1, w - 4, 2);
  ctx.fillStyle = "rgba(12,74,110,0.45)"; ctx.fillRect(x + 3, yOfWorld(HACK.x) - 1, w - 6, 2);

  for (const s of state.stones) if (s.live) circle(ctx, x + w / 2, Math.max(y + 4, Math.min(y + h - 4, yOfWorld(s.x))), 2.4, teamInfo(state, s.team).color);

  const spanWorld = view.overview ? SHEET.width : (SS.h / view.s);
  const thumbH = Math.max(26, Math.min(h, (spanWorld / SHEET.width) * h));
  const frac = view.overview ? 0.5 : Math.max(0, Math.min(1, (view.camX - HACK_CAM_X) / (HOUSE_CAM_X - HACK_CAM_X)));
  boxFill(ctx, x + 2, y + (1 - frac) * (h - thumbH), w - 4, thumbH, 5, "rgba(14,165,233,0.28)", "#0284C7", 1.2);

  if (view.overview || state.banner) return;
  const drawChip = (box, label) => {
    boxFill(ctx, box.x, box.y, box.w, box.h, 13, "rgba(245,252,255,0.94)", "rgba(2,132,199,0.45)", 1.2);
    txt(ctx, label, box.x + box.w / 2, box.y + 17, 700, 11.5, K.ink, "center");
  };
  if (SHEET_CY - (HOUSE.x - view.camX) * view.s < SS.y + 16) drawChip(EDGE_CHIPS.top, "▲ House (V)");
  if (SHEET_CY - (HACK.x - view.camX) * view.s > SS.y + SS.h - 16) drawChip(EDGE_CHIPS.bottom, state.phase === "aim" ? "▼ Hack (V)" : "▼ Hack");
}

function drawStoneAt(ctx, sx, sy, r, team, angle, highlighted, now, skillEffect = null) {
  ctx.save(); ctx.translate(sx, sy);
  ctx.fillStyle = "rgba(8,30,52,0.30)";
  ctx.beginPath(); ctx.ellipse(r * 0.2, r * 0.36, r * 1.1, r * 0.84, 0, 0, Math.PI * 2); ctx.fill();

  const granite = ctx.createRadialGradient(-r * 0.35, -r * 0.4, r * 0.15, 0, 0, r * 1.1);
  granite.addColorStop(0, "#FFFFFF"); granite.addColorStop(0.55, "#C2D6E6"); granite.addColorStop(1, "#718CA4");
  circle(ctx, 0, 0, r, granite, "rgba(15,52,82,0.56)", 1.4);
  circle(ctx, 0, 0, r * 0.74, null, "rgba(51,88,118,0.58)", Math.max(1.3, r * 0.13));
  ctx.beginPath(); ctx.arc(0, 0, r * 0.91, Math.PI * 1.05, Math.PI * 1.95);
  ctx.strokeStyle = "rgba(255,255,255,0.88)"; ctx.lineWidth = Math.max(1.3, r * 0.12); ctx.stroke();

  ctx.rotate((angle || 0) - Math.PI / 2);
  ctx.strokeStyle = team.color; ctx.lineWidth = Math.max(2.6, r * 0.3); ctx.lineCap = "round";
  ctx.beginPath(); ctx.moveTo(-r * 0.52, r * 0.35); ctx.quadraticCurveTo(-r * 0.52, -r * 0.47, r * 0.12, -r * 0.47); ctx.lineTo(r * 0.58, -r * 0.47); ctx.stroke();
  circle(ctx, -r * 0.52, r * 0.4, r * 0.2, team.dark);
  circle(ctx, r * 0.58, -r * 0.47, r * 0.2, team.dark);
  circle(ctx, 0, 0, r * 0.23, team.color);
  ctx.restore();

  if (skillEffect) {
    ctx.save();
    const col = skillEffect === "freeze" || skillEffect === "deadpin" ? "#38BDF8"
      : skillEffect === "heavy" || skillEffect === "quake" ? "#F59E0B" : skillEffect === "turbo" ? "#0284C7" : "#14B8A6";
    if (skillEffect === "curl" || skillEffect === "eagle") ctx.setLineDash([6, 4]);
    circle(ctx, sx, sy, r + 4.5 + Math.sin(now / 110) * 1.8, null, col, 2.6);
    ctx.restore();
  }
  if (highlighted) {
    ctx.save(); ctx.shadowColor = "rgba(13,148,136,0.55)"; ctx.shadowBlur = 10;
    circle(ctx, sx, sy, r + 5.5 + Math.sin(now / 180) * 1.5, null, "#0D9488", 3);
    ctx.restore();
  }
}

export function drawStone(ctx, stone, highlighted, time = 0, view = null, state = null) {
  const team = teamInfo(state, stone.team);
  drawStoneAt(ctx, view ? view.x : stone.x, view ? view.y : stone.y, view ? STONE_RADIUS * view.s : STONE_RADIUS, team, stone.angle, highlighted, time);
}

function drawTopDownBroom(ctx, state, now) {
  if (state.phase !== "sliding" || !state.running?.live) return;
  const stone = state.running, speed = speedOf(stone);
  if (speed <= 22) return;
  let alpha = Math.min(1, (speed - 22) / 45);
  if (stone.x > HOUSE.x - 95) alpha *= Math.max(0, (HOUSE.x - 15 - stone.x) / 80);
  if (alpha <= 0.03) return;

  const q = w2s(state, stone.x, stone.y);
  const svx = stone.vy / speed, svy = -(stone.vx / speed), px = -svy, py = svx;
  const turbo = stone.activeSkill === "turbo" && stone.skillTimer > 0;
  const sweeping = Boolean(state.sweeping || turbo), side = state.sweepSide || 0;
  const osc = sweeping ? Math.sin(now / (turbo ? 26 : 42)) * 15 * q.s : 0;
  const sideShift = sweeping ? side * 15 * q.s : 34 * q.s, lead = (sweeping ? 33 : 25) * q.s;
  const headX = q.x + svx * lead + px * (sideShift + osc), headY = q.y + svy * lead + py * (sideShift + osc);
  const team = teamInfo(state, stone.team);

  ctx.save(); ctx.globalAlpha = alpha * (sweeping ? 1 : 0.42);
  ctx.translate(headX, headY); ctx.rotate(Math.atan2(py, px) + (sweeping ? Math.sin(now / 42) * 0.12 : 0.35));

  if (sweeping) {
    const halo = ctx.createRadialGradient(0, 0, 2, 0, 0, 28 * q.s);
    halo.addColorStop(0, turbo ? "rgba(56,189,248,0.52)" : "rgba(45,212,191,0.38)"); halo.addColorStop(1, "rgba(45,212,191,0)");
    circle(ctx, 0, 0, 28 * q.s, halo);
  }
  ctx.fillStyle = "rgba(8,30,52,0.28)";
  ctx.beginPath(); ctx.ellipse(3, 5, 22 * q.s, 7 * q.s, 0, 0, Math.PI * 2); ctx.fill();

  ctx.lineCap = "round";
  line(ctx, 0, 0, 44 * q.s, 34 * q.s, "#1E293B", Math.max(3.5, 5.2 * q.s));
  line(ctx, 27 * q.s, 20.8 * q.s, 37 * q.s, 28.6 * q.s, team.color, Math.max(4, 6 * q.s));

  const hw = 40 * q.s, hh = 12.5 * q.s;
  boxFill(ctx, -hw / 2, -hh / 2, hw, hh, 5 * q.s, sweeping ? team.color : "#94A3B8", "rgba(8,28,48,0.78)", 1.5);
  for (let u = -hw * 0.34; u <= hw * 0.34; u += hw * 0.17) line(ctx, u - 2 * q.s, -hh * 0.28, u + 2 * q.s, hh * 0.28, "rgba(236,254,255,0.88)", 1.7);
  ctx.restore();

  if (sweeping) {
    ctx.save(); ctx.globalAlpha = alpha; ctx.font = font(800, 11.5);
    const label = turbo ? "✦ TURBO SWEEP JET" : (stone.scrubbedCells || 0) > 6 ? "✦ SCRUBBING FROST CLEAN"
      : side < 0 ? "SWEEPING ◀ LEFT" : side > 0 ? "SWEEPING RIGHT ▶" : "SWEEPING";
    const w = ctx.measureText(label).width + 20;
    const lx = Math.max(SS.x + 8, Math.min(q.x - w / 2, SCROLL_TRACK.x - w - 8)), ly = Math.max(SS.y + 8, headY - 42 * q.s);
    boxFill(ctx, lx, ly, w, 22, 11, "rgba(246,252,255,0.95)", team.color, 1.5);
    txt(ctx, label, lx + w / 2, ly + 15, 800, 11.5, K.ink, "center");
    ctx.restore();
  }
}

function drawParticles(ctx, state) {
  for (const p of state.particles || []) {
    const q = w2s(state, p.x, p.y);
    ctx.save(); ctx.globalAlpha = Math.max(0, Math.min(1, p.life));
    if (p.ring) circle(ctx, q.x, q.y, ((1 - p.life) * (p.maxR || 46) + 8) * q.s, null, "rgba(2,132,199,0.72)", 2.2);
    else if (p.shard) {
      ctx.translate(q.x, q.y); ctx.rotate(p.rot || 0);
      const sz = (p.size || 5.2) * q.s;
      ctx.beginPath(); ctx.moveTo(0, -sz); ctx.lineTo(sz * 0.65, sz * 0.35); ctx.lineTo(-sz * 0.55, sz * 0.75); ctx.closePath();
      ctx.fillStyle = "#FFFFFF"; ctx.fill(); ctx.strokeStyle = "#0284C7"; ctx.lineWidth = 1.1; ctx.stroke();
    } else { ctx.fillStyle = "#38BDF8"; ctx.fillRect(q.x, q.y, 3, 3); }
    ctx.restore();
  }
}

function badge(ctx, x, y, n, r = 9.5) {
  circle(ctx, x, y, r, "#FFFFFF", "#0284C7", 1.6);
  txt(ctx, String(n), x, y + r * 0.4, 800, r + 2, "#082F49", "center");
}

let aimCache = { key: "", sim: null };
function getAimSim(state) {
  const { aim, armedSkill } = state, ice = iceInfo(state), mods = playerMods(state);
  const stonesKey = state.stones.map((s) => `${s.team}:${Math.round(s.x)},${Math.round(s.y)},${s.live ? 1 : 0}`).join(";");
  const key = `${state.end}|${state.thrown}|${state.iceVersion || 0}|${ice.id}|${state.teamIndex || 0}|${mods.baseCurl}|${mods.baseMass}|${armedSkill || ""}|${stonesKey}|${aim.angle.toFixed(4)}|${aim.power}|${aim.spin}`;
  if (aimCache.key !== key) {
    const isP0 = state.turn === 0 && state.mode !== "puzzle";
    let curlBoost = isP0 ? mods.baseCurl : 1, mass = isP0 ? mods.baseMass : 1;
    if (armedSkill === "curl") curlBoost *= 1.55;
    if (armedSkill === "eagle") curlBoost *= 1.72;
    if (armedSkill === "heavy") mass = Math.max(mass, 1.95);
    if (armedSkill === "quake") mass = Math.max(mass, 2.25);
    aimCache = { key, sim: simulateShot(state.stones, aim.angle, aim.power, aim.spin, false, 0, state.iceGrid || null, { iceOpts: ice, curlBoost, mass, quakeShock: armedSkill === "quake" }) };
  }
  return aimCache.sim;
}

function aimShownRatio(state) {
  if (state.armedSkill === "curl" || state.armedSkill === "eagle" || state.mode === "practice" || state.mode === "puzzle") return 1.0;
  const base = [0.96, 0.88, 0.80, 0.68][state.rivalIndex ?? 1] ?? 0.84;
  return Math.min(1.0, base + (state.turn === 0 ? playerMods(state).sightBonus : 0));
}

function drawAimGuide(ctx, state, sim) {
  const team = teamInfo(state, state.turn);
  const ratio = sim.frostRatio >= 0.12 ? Math.max(0.95, aimShownRatio(state)) : aimShownRatio(state);
  const shown = sim.path.slice(0, Math.max(4, Math.floor(sim.path.length * ratio)));

  ctx.save(); ctx.lineCap = "round";
  for (let i = 1; i < shown.length; i++) {
    const a = w2s(state, shown[i - 1].x, shown[i - 1].y), b = w2s(state, shown[i].x, shown[i].y);
    if (Math.min(a.y, b.y) > SS.y + SS.h + 24 || Math.max(a.y, b.y) < SS.y - 24) continue;
    const onFrost = Boolean(shown[i].frost);
    ctx.setLineDash(onFrost ? [7, 6] : [3, 8]);
    ctx.globalAlpha = onFrost ? 0.95 : 0.80;
    line(ctx, a.x, a.y, b.x, b.y, onFrost ? "#0284C7" : team.dark, onFrost ? 4.4 : 3.2);
  }
  ctx.setLineDash([]); ctx.globalAlpha = 1;

  if (ratio >= 0.84) {
    const end = w2s(state, sim.end.x, sim.end.y);
    if (end.y >= SS.y - 24 && end.y <= SS.y + SS.h + 24) {
      circle(ctx, end.x, end.y, STONE_RADIUS * end.s, sim.frostRatio >= 0.12 ? "rgba(6,182,212,0.22)" : "rgba(13,148,136,0.16)", sim.live ? team.dark : "#E11D48", 2.4);
    }
  }

  if (sim.frostRatio >= 0.12) {
    const visFrost = shown.filter((p) => p.frost).map((p) => w2s(state, p.x, p.y)).filter((q) => q.y >= SS.y + 70 && q.y <= SS.y + SS.h - 70);
    const bp = visFrost.length ? visFrost[Math.floor(visFrost.length * 0.45)] : null;
    if (bp) {
      circle(ctx, bp.x, bp.y, 6.5, "#06B6D4", "#FFFFFF", 2);
      const bw = 232, bh = 44, placeLeft = bp.x < 645;
      const bx = placeLeft ? Math.max(SS.x + 12, bp.x - bw - 22) : Math.min(SCROLL_TRACK.x - bw - 12, bp.x + 22);
      const by = Math.max(SS.y + 36, Math.min(SS.y + SS.h - bh - 16, bp.y - bh / 2));
      line(ctx, bp.x, bp.y, placeLeft ? bx + bw : bx, by + bh / 2, "#0284C7", 1.8);
      boxFill(ctx, bx, by, bw, bh, 11, "rgba(245,252,255,0.96)", "#0284C7", 1.8);
      txt(ctx, "❄ FROST-TRAIL BOOST", bx + 12, by + 18, 800, 12, "#0369A1");
      txt(ctx, "-19% drag · holds fast line past guard", bx + 12, by + 34, 600, 11, K.body);
    }
  }
  ctx.restore();
}

function drawTopBar(ctx, state) {
  glassCard(ctx, 12, 8, 1256, 48, 13);
  const t0 = teamInfo(state, 0), t1 = teamInfo(state, 1), ice = iceInfo(state), totalEnds = state.totalEnds || DEFAULT_ENDS;
  txt(ctx, "AURORA", 26, 39, 800, 20, K.ink);
  const aw = ctx.measureText("AURORA").width;
  txt(ctx, "SHEET", 32 + aw, 39, 800, 20, K.secondary);
  const endX = Math.round(32 + aw + ctx.measureText("SHEET").width + 12);

  const isSkill = (state.ruleset ?? "skill") === "skill" && state.mode !== "puzzle";
  const baseEnd = state.mode === "practice" ? "PRACTICE ∞"
    : state.mode === "puzzle" ? `PUZZLE ${(state.puzzleIndex ?? 0) + 1}/${PUZZLES.length}`
      : state.mode === "campaign" ? `STG ${(state.campaignStage ?? 0) + 1}/8 · END ${Math.min(state.end, totalEnds)}/${totalEnds}`
        : state.extraEnd ? "EXTRA END" : `END ${Math.min(state.end, totalEnds)}/${totalEnds}`;
  const pillText = `${baseEnd} · ❄ ${ice.short}${isSkill ? " · ✦" : ""}`;
  ctx.font = font(800, 11);
  const pillW = Math.max(102, Math.round(ctx.measureText(pillText).width) + 20);
  boxFill(ctx, endX, 18, pillW, 28, 14, isSkill ? "rgba(13,148,136,0.14)" : "rgba(2,132,199,0.12)", isSkill ? "rgba(13,148,136,0.42)" : "rgba(2,132,199,0.34)", 1.1);
  txt(ctx, pillText, endX + pillW / 2, 36, 800, 11, isSkill ? "#0F766E" : "#075985", "center");

  const nameW = (t) => { ctx.font = font(800, 15.5); return ctx.measureText(t.name).width; };
  const scoreW = (i) => { ctx.font = font(800, 25); return ctx.measureText(String(state.score[i])).width; };
  const showH = state.mode !== "practice", hW = 82, midY = 32;
  const total = (showH && state.hammer === 0 ? hW : 0) + 22 + nameW(t0) + 12 + scoreW(0) + 22 + scoreW(1) + 12 + nameW(t1) + 22 + (showH && state.hammer === 1 ? hW : 0);
  let x = 660 - total / 2;

  if (showH && state.hammer === 0) { drawHammerPill(ctx, x, midY); x += hW; }
  avatar(ctx, x + 9, midY, 10, t0, false); x += 24;
  txt(ctx, t0.name, x, midY + 5.5, 800, 15.5, K.ink); x += nameW(t0) + 12;
  txt(ctx, String(state.score[0]), x, midY + 9, 800, 25, K.ink); x += scoreW(0);
  txt(ctx, ":", x + 11, midY + 6.5, 700, 19, K.muted, "center"); x += 22;
  txt(ctx, String(state.score[1]), x, midY + 9, 800, 25, K.ink); x += scoreW(1) + 12;
  txt(ctx, t1.name, x, midY + 5.5, 800, 15.5, K.ink); x += nameW(t1) + 4;
  avatar(ctx, x + 11, midY, 10, t1, false); x += 24;
  if (showH && state.hammer === 1) drawHammerPill(ctx, x, midY);

  coinPill(ctx, 1030, 18, 86, 28, state.coins ?? 0);
  drawButton(ctx, BUTTONS.find((b) => b.id === "help"), "?", Boolean(state.showHelp), { fontSize: 14 });
  drawButton(ctx, BUTTONS.find((b) => b.id === "pause"), "☰ MENU", Boolean(state.paused), { fontSize: 12 });
}

function drawLeftPanel(ctx, state) {
  glassCard(ctx, 12, 64, 244, 644);
  const x = 28, innerW = 212;
  const activeIdx = state.phase === "sliding" && state.running ? state.running.team : state.turn;
  const activeT = teamInfo(state, activeIdx), myTeam = teamInfo(state, 0), human = isHumanControlled(state.mode ?? "ai", state.turn);

  const turnText = state.phase === "sliding" && state.running ? `${activeT.name} sliding…`
    : state.mode === "puzzle" ? PUZZLES[state.puzzleIndex ?? 0].name
      : state.mode === "practice" ? `Practice · Shot #${state.thrown + 1}`
        : state.phase === "aim" ? (state.mode === "2p" ? `${activeT.name} · P${state.turn + 1}` : human ? `${myTeam.name} · Your stone` : `${activeT.name} calling…`)
          : state.phase === "matchOver" ? "Match complete" : "End settled";

  avatar(ctx, x + 12, 92, 12, activeT, false);
  txt(ctx, turnText, x + 30, 97, 800, 13.5, K.ink);
  ctx.font = font(500, 12);
  wrapPx(ctx, state.message, innerW).slice(0, 3).forEach((ln, i) => txt(ctx, ln, x, 121 + i * 17.5, 500, 12, K.body));
  divider(ctx, x, 184, innerW);

  if (state.mode === "puzzle") {
    const puz = PUZZLES[state.puzzleIndex ?? 0], earned = (state.puzzleStars || [])[state.puzzleIndex ?? 0] || 0;
    txt(ctx, "STAR TARGETS", x, 204, 700, 11, K.faint);
    for (let s = 0; s < 3; s++) drawStar(ctx, x + innerW - 36 + s * 16, 200, 6.5, s < earned);
    puz.starHints.forEach((h, i) => txt(ctx, h, x, 224 + i * 17, 600, 11.5, i < earned ? K.aurora : K.body));
  } else if (state.mode === "practice") {
    txt(ctx, `SANDBOX · ${iceInfo(state).name}`, x, 204, 700, 10.5, K.faint);
    txt(ctx, `Frost trails on sheet: ${(state.frostTracks || []).length}`, x, 228, 600, 12, K.body);
    txt(ctx, `Live stones in play: ${state.stones.filter((s) => s.live).length}`, x, 250, 600, 12, K.body);
  } else {
    const totalEnds = state.totalEnds || DEFAULT_ENDS, showExtra = Boolean(state.extraEnd || state.endScores.length > totalEnds);
    const cols = showExtra ? totalEnds + 1 : totalEnds, compact = cols > 5, startColX = compact ? 74 : 102, totalColX = 232, stepX = (totalColX - startColX) / cols;
    txt(ctx, "ENDS", x, 206, 700, 10.5, K.faint);
    for (let e = 0; e < cols; e++) {
      const on = (e + 1 === state.end || (showExtra && e === totalEnds && state.extraEnd)) && state.phase !== "matchOver";
      txt(ctx, e < totalEnds ? String(e + 1) : "E", startColX + e * stepX, 206, 700, compact ? 10.5 : 11.5, on ? K.secondary : K.faint, "center");
    }
    txt(ctx, "T", totalColX, 206, 700, 10.5, K.faint, "center");
    [0, 1].forEach((i) => {
      const team = teamInfo(state, i), ry = 232 + i * 24;
      circle(ctx, x + 4.5, ry - 4, 4, team.color);
      txt(ctx, compact ? team.short : team.name, x + 13, ry, 800, compact ? 11 : 11.5, K.ink);
      for (let e = 0; e < cols; e++) {
        const r = state.endScores[e], cell = r ? (r.team === i ? String(r.points) : r.team === -1 ? "0" : "·") : "—";
        txt(ctx, cell, startColX + e * stepX, ry, r && r.team === i ? 800 : 600, compact ? 11.5 : 12.5, r && r.team === i ? K.ink : K.faint, "center");
      }
      txt(ctx, String(state.score[i]), totalColX, ry, 800, 13, K.aurora, "center");
    });
  }
  divider(ctx, x, 276, innerW);

  const displayPower = state.phase === "sliding" && state.aiCall?.power ? state.aiCall.power : state.aim.power;
  const displaySpin = state.phase === "sliding" && state.running ? state.running.spin : state.aim.spin;
  const weight = Math.max(0, Math.min(100, Math.round((displayPower - POWER_MIN) / (POWER_MAX - POWER_MIN) * 100)));

  txt(ctx, "WEIGHT", x, 304, 700, 11, K.faint);
  txt(ctx, `${weightLabel(displayPower)} · ${weight}%`, x + innerW, 304, 800, 13.5, K.aurora, "right");
  const barY = WEIGHT_SLIDER.y + 5;
  boxFill(ctx, WEIGHT_SLIDER.x, barY, WEIGHT_SLIDER.w, 12, 6, "rgba(3,105,161,0.14)", "rgba(3,105,161,0.22)", 1);
  boxFill(ctx, WEIGHT_SLIDER.x, barY, Math.max(10, WEIGHT_SLIDER.w * weight / 100), 12, 6, weight > 75 ? "#6366F1" : weight > 38 ? "#0284C7" : "#0D9488");
  circle(ctx, WEIGHT_SLIDER.x + Math.max(7, Math.min(WEIGHT_SLIDER.w - 7, WEIGHT_SLIDER.w * weight / 100)), barY + 6, 8.5, "#FFFFFF", "#0284C7", 2.2);
  txt(ctx, "Guard ~30% · Button ~41%  (drag or ↑/↓)", x, 378, 600, 10.5, K.faint);
  divider(ctx, x, 398, innerW);

  txt(ctx, "SPIN", x, 424, 700, 11, K.faint);
  txt(ctx, displaySpin === 0 ? "straight ↑" : displaySpin > 0 ? "bends right →" : "← bends left", x + innerW, 424, 600, 11.5, K.muted, "right");
  for (const [id, match] of [["spinLeft", displaySpin < 0], ["spinStraight", displaySpin === 0], ["spinRight", displaySpin > 0]]) {
    const box = BUTTONS.find((b) => b.id === id);
    drawButton(ctx, box, box.label, state.phase === "aim" && match, { fontSize: 12 });
  }
  divider(ctx, x, 490, innerW);

  const atHouse = !state.camera?.overview && (state.camera?.x ?? HACK_CAM_X) > (HACK_CAM_X + HOUSE_CAM_X) / 2;
  drawButton(ctx, BUTTONS.find((b) => b.id === "view"), state.camera?.overview ? "View: Overview (Shift+V)" : atHouse ? "▼ Back to Hack (V)" : "▲ Peek House (V)", Boolean(state.camera?.overview));

  if ((state.ruleset ?? "skill") === "skill" && state.mode !== "puzzle") {
    divider(ctx, x, 552, innerW);
    const activeTeam = state.mode === "2p" ? (state.phase === "sliding" && state.running ? state.running.team : state.turn) : 0;
    const en = Math.round((state.energy && state.energy[activeTeam]) ?? 45), rivalEn = Math.round((state.energy && state.energy[1]) ?? 45);
    txt(ctx, `✦ ${myTeam.name} ENERGY`, x, 570, 800, 10.5, myTeam.dark);
    txt(ctx, `${en} / 100`, x + innerW, 570, 800, 11.5, en >= 30 ? myTeam.color : K.faint, "right");
    boxFill(ctx, x, 577, innerW, 9, 4.5, "rgba(3,105,161,0.14)", "rgba(3,105,161,0.22)", 1);
    if (en > 0) boxFill(ctx, x, 577, Math.max(8, innerW * Math.min(100, en) / 100), 9, 4.5, en >= 45 ? myTeam.color : "#0284C7");

    teamSkills(state).forEach((sk, idx) => {
      const box = BUTTONS.find((b) => b.id === `skill:${idx}`);
      const isArmed = state.phase === "aim" && state.armedSkill === sk.id, isLive = state.phase === "sliding" && state.running?.activeSkill === sk.id;
      const wrongPhase = sk.phase === "sliding" && state.phase !== "sliding";
      const canUse = isArmed || (!wrongPhase && en >= sk.cost && (state.phase === "aim" ? human : Boolean(state.running && isHumanControlled(state.mode, state.running.team))));
      drawButton(ctx, box, `${sk.sig ? "★" : ""}${sk.label}\n${sk.key} · ${sk.cost} EN`, isArmed || isLive, {
        disabled: !canUse && !isLive,
        accent: sk.sig ? myTeam.color : (idx === 2 ? "#D97706" : "#0284C7"),
        accentDark: sk.sig ? myTeam.dark : (idx === 2 ? "#B45309" : "#0369A1"),
        ring: sk.sig ? myTeam.color : null, fontSize: 10.6,
      });
    });
    const sub = state.armedSkill ? `Armed: ${state.armedSkill.toUpperCase()} (tap again to refund)`
      : (state.mode === "ai" || state.mode === "campaign") ? `${teamInfo(state, 1).short} ${rivalEn}% · ${RIVALS[state.rivalIndex ?? 0].skillName}` : myTeam.passiveDesc;
    txt(ctx, sub, x, 676, 600, 10.2, state.armedSkill ? myTeam.dark : K.faint);
  } else {
    divider(ctx, x, 554, innerW);
    txt(ctx, `${myTeam.name} PASSIVE`, x, 574, 800, 10.5, myTeam.dark);
    txt(ctx, myTeam.passiveDesc, x, 594, 600, 11, K.body);
    txt(ctx, "Hold Space + Q/E · sweep & scrub frost", x, 622, 500, 11, K.faint);
    txt(ctx, "Wheel / drag ice · inspect full sheet", x, 644, 500, 11, K.faint);
  }
}

const insetPoint = (wx, wy) => ({ x: INS.cx + (wy - HOUSE.y) * INS.k, y: INS.houseY - (wx - HOUSE.x) * INS.k });

function drawHouseInset(ctx, st, result, aimSim) {
  txt(ctx, "HOUSE", INS.x, 84, 800, 13.5, K.ink);
  txt(ctx, "click to jump (V)", INS.x + INS.w, 84, 600, 10.5, K.faint, "right");

  ctx.save(); rr(ctx, INS.x, INS.y, INS.w, INS.h, 11); ctx.clip();
  const iceG = ctx.createLinearGradient(0, INS.y, 0, INS.y + INS.h);
  iceG.addColorStop(0, "#FBFEFF"); iceG.addColorStop(1, iceInfo(st).bot);
  ctx.fillStyle = iceG; ctx.fillRect(INS.x, INS.y, INS.w, INS.h);

  const half = (SHEET.height / 2) * INS.k;
  const fgzTop = insetPoint(HOUSE.x - HOUSE.radii[0], HOUSE.y).y, hogY = insetPoint(HOG_LINE_X, HOUSE.y).y, backY = insetPoint(BACK_LINE_X, HOUSE.y).y;
  ctx.fillStyle = "rgba(56,189,248,0.13)"; ctx.fillRect(INS.cx - half, fgzTop, half * 2, hogY - fgzTop);
  line(ctx, INS.cx - half, INS.y, INS.cx - half, INS.y + INS.h, "rgba(2,132,199,0.38)", 1.5);
  line(ctx, INS.cx + half, INS.y, INS.cx + half, INS.y + INS.h, "rgba(2,132,199,0.38)", 1.5);
  line(ctx, INS.cx, INS.y, INS.cx, INS.y + INS.h, "rgba(2,132,199,0.22)", 1.1);

  HOUSE.radii.forEach((radius, i) => circle(ctx, INS.cx, INS.houseY, radius * INS.k, HOUSE_RINGS[i], "rgba(3,105,161,0.34)", 1.1));
  circle(ctx, INS.cx, INS.houseY, 2.4, "#0D9488");
  line(ctx, INS.cx - half, INS.houseY, INS.cx + half, INS.houseY, "rgba(2,132,199,0.45)", 1.3);
  ctx.fillStyle = "#0284C7";
  ctx.fillRect(INS.cx - half, hogY - 1.5, half * 2, 3);
  ctx.fillRect(INS.cx - half, backY - 1.2, half * 2, 2.4);

  for (const tr of st.frostTracks || []) {
    if (!tr.pts || tr.pts.length < 2) continue;
    ctx.strokeStyle = tr.team === 0 ? "rgba(13,148,136,0.16)" : "rgba(99,102,241,0.15)";
    ctx.lineWidth = 1.6; ctx.beginPath();
    let on = false;
    for (const p of tr.pts) {
      if (st.iceGrid && iceCellAt(st.iceGrid, p.x, p.y) < 0) { on = false; continue; }
      const q = insetPoint(p.x, p.y);
      if (q.y > INS.y + INS.h + 12) continue;
      if (!on) { ctx.moveTo(q.x, q.y); on = true; } else ctx.lineTo(q.x, q.y);
    }
    ctx.stroke();
  }

  if (aimSim && st.phase === "aim" && isHumanControlled(st.mode ?? "ai", st.turn)) {
    const shown = aimSim.path.slice(0, Math.max(4, Math.floor(aimSim.path.length * aimShownRatio(st))));
    ctx.save(); ctx.setLineDash([2, 4]);
    ctx.strokeStyle = aimSim.frostRatio >= 0.12 ? "#0284C7" : teamInfo(st, st.turn).dark;
    ctx.lineWidth = 2; ctx.beginPath();
    let on = false;
    for (const p of shown) {
      const q = insetPoint(p.x, p.y);
      if (q.y > INS.y + INS.h + 14) continue;
      if (!on) { ctx.moveTo(q.x, q.y); on = true; } else ctx.lineTo(q.x, q.y);
    }
    if (on) ctx.stroke();
    ctx.setLineDash([]);
    const endQ = insetPoint(aimSim.end.x, aimSim.end.y);
    if (endQ.y <= INS.y + INS.h + 8) circle(ctx, endQ.x, endQ.y, Math.max(4.6, STONE_RADIUS * INS.k), "rgba(6,182,212,0.22)", aimSim.live ? teamInfo(st, st.turn).dark : "#E11D48", 1.6);
    ctx.restore();
  }

  const cMap = new Map(result.counting.map((e, i) => [e.stone, i]));
  for (const stone of st.stones) {
    if (!stone.live) continue;
    const team = teamInfo(st, stone.team), q = insetPoint(stone.x, stone.y), r = Math.max(4.8, STONE_RADIUS * INS.k);
    if (q.y > INS.y + INS.h - 5) {
      const ex = Math.max(INS.x + 10, Math.min(q.x, INS.x + INS.w - 10));
      ctx.beginPath(); ctx.moveTo(ex, INS.y + INS.h - 3); ctx.lineTo(ex - 5.5, INS.y + INS.h - 12); ctx.lineTo(ex + 5.5, INS.y + INS.h - 12);
      ctx.closePath(); ctx.fillStyle = team.color; ctx.fill();
      continue;
    }
    circle(ctx, q.x, q.y, r, team.color, stone === st.running ? "#0D9488" : "rgba(8,47,73,0.72)", stone === st.running ? 2 : 1.1);
    circle(ctx, q.x, q.y, r * 0.4, team.light);
    if (cMap.has(stone)) badge(ctx, q.x + r * 0.85, q.y - r * 0.85, cMap.get(stone) + 1, 6.8);
  }
  ctx.restore();

  boxFill(ctx, INS.x, INS.y, INS.w, INS.h, 11, null, "rgba(3,105,161,0.34)", 1.4);
  const pillY = INS.y + INS.h + 7, leadTeam = result.team >= 0 ? teamInfo(st, result.team) : null;
  boxFill(ctx, INS.x, pillY, INS.w, 24, 12, "rgba(255,255,255,0.84)", leadTeam ? leadTeam.color : K.border, 1.3);
  txt(ctx, leadTeam ? `${leadTeam.name} lying ${result.points} · ${(result.counting[0].dist / 95).toFixed(2)} m` : "House empty",
    INS.cx, pillY + 16, 700, 11.5, leadTeam ? K.ink : K.faint, "center");
}

function drawIceGauge(ctx, state, aimSim) {
  const x = 1040, innerW = 212, ice = iceInfo(state);
  let active = "pebble", detail = ice.id === "glaze" ? "-11% drag · fast" : ice.id === "swing" ? "+36% curl arc" : ice.id === "drift" ? "Polar frost veins" : "Standard drag";
  if (state.phase === "sliding" && state.running) {
    const turbo = state.running.activeSkill === "turbo" && state.running.skillTimer > 0;
    active = state.sweeping || turbo ? "swept" : (state.running.underfoot || "pebble");
    if (active === "frost") detail = "-19% drag · straighter";
    else if (active === "swept") detail = (state.running.scrubbedCells || 0) > 4 ? "Frost scrubbed → pebble" : "Brushed · low drag";
  } else if (aimSim && aimSim.frostRatio >= 0.12) {
    active = "frost"; detail = `Aim rides frost ${Math.round(aimSim.frostRatio * 100)}%`;
  }
  txt(ctx, `ICE · ${ice.short}`, x, 388, 800, 10.5, K.secondary);
  txt(ctx, detail, x + innerW, 388, 700, 10.2, active === "frost" ? "#0284C7" : active === "swept" ? "#0D9488" : K.muted, "right");

  [["pebble", "PEBBLED", "#336B87"], ["frost", "❄ FROST", "#0284C7"], ["swept", "✦ SWEPT", "#0D9488"]].forEach(([key, label, col], idx) => {
    const sx = x + idx * 72.5, on = active === key;
    boxFill(ctx, sx, 398, 67, 30, 8, on ? col : "rgba(255,255,255,0.78)", on ? col : "rgba(3,105,161,0.24)", on ? 1.6 : 1.1);
    txt(ctx, label, sx + 33.5, 417, 800, 10.5, on ? "#FFFFFF" : K.faint, "center");
  });
}

function drawRightPanel(ctx, state, result, aimSim) {
  glassCard(ctx, 1024, 64, 244, 644);
  const x = 1040, innerW = 212;
  drawHouseInset(ctx, state, result, aimSim);
  divider(ctx, x, 370, innerW);
  drawIceGauge(ctx, state, aimSim);
  divider(ctx, x, 440, innerW);

  if (state.mode === "practice") {
    txt(ctx, "PRACTICE SHEET (∞ STONES)", x, 460, 700, 10.5, K.faint);
    txt(ctx, "Test random ice, frost & sweeper carve", x, 484, 600, 11.2, K.body);
    const clearBox = BUTTONS.find((b) => b.id === "clearIce");
    drawButton(ctx, clearBox, clearBox.label, false, { fontSize: 11 });
  } else if (state.mode === "puzzle") {
    txt(ctx, "ENDGAME CHALLENGE", x, 460, 700, 10.5, K.faint);
    txt(ctx, "1 Hammer Stone · +25 C / Star", x, 486, 800, 12.5, K.ink);
    txt(ctx, "Press R anytime to retry puzzle", x, 512, 600, 11.5, K.muted);
  } else {
    txt(ctx, "STONES LEFT", x, 460, 700, 10.5, K.faint);
    [0, 1].forEach((i) => {
      const team = teamInfo(state, i), ry = 484 + i * 24;
      const used = state.stones.filter((s) => s.team === i).length;
      const pre = state.mode === "campaign" ? (CAMPAIGN_STAGES[state.campaignStage]?.preset || []).filter((p) => p[0] === i).length : 0;
      const remaining = Math.max(0, 8 - Math.max(0, used - pre));
      txt(ctx, team.short, x, ry + 4, 800, 11, team.color);
      for (let sIdx = 0; sIdx < 8; sIdx++) {
        const cx = x + 42 + sIdx * 18.5, has = sIdx < remaining;
        circle(ctx, cx, ry, 6, has ? team.color : "rgba(3,105,161,0.12)", has ? null : "rgba(3,105,161,0.22)", 1);
        if (has) circle(ctx, cx, ry, 2.3, team.light);
      }
      txt(ctx, `×${remaining}`, x + innerW, ry + 4, 700, 11.5, K.muted, "right");
    });
  }
  divider(ctx, x, 540, innerW);

  const side = state.sweepSide || 0, sweeping = Boolean(state.sweeping) && state.phase === "sliding";
  txt(ctx, sweeping ? "SWEEPING & SCRUBBING FROST" : "SWEEP PAD · SCRUBS FROST", x, 562, 700, 10.5, sweeping ? K.aurora : K.faint);
  for (const box of BUTTONS) {
    if (box.id !== "sweep" && box.id !== "sweepL" && box.id !== "sweepR") continue;
    const active = sweeping && ((box.id === "sweep" && side === 0) || (box.id === "sweepL" && side < 0) || (box.id === "sweepR" && side > 0));
    drawButton(ctx, box, box.label, active, { sweep: true });
  }
  txt(ctx, "Hold Space: carry farther & erase frost", INSET.cx, 654, 500, 11, K.faint, "center");
  txt(ctx, `Q / E lateral carve (${Math.round(playerMods(state).carveMult * 100)}% power)`, INSET.cx, 674, 500, 11, K.faint, "center");
}

function drawBanner(ctx, state) {
  if (!state.banner || (state.showGameOverMenu && state.phase === "matchOver")) return;
  glassCard(ctx, 380, 576, 520, 114, 16);
  boxFill(ctx, 380, 576, 520, 114, 16, null, "rgba(2,132,199,0.55)", 1.8);
  txt(ctx, state.banner.title.toUpperCase(), 640, 614, 800, 22, K.ink, "center");
  txt(ctx, state.banner.sub, 640, 644, 700, 14.5, K.aurora, "center");
  txt(ctx, state.banner.hint, 640, 670, 500, 12.5, K.muted, "center");
}

function drawHelp(ctx, state) {
  if (!state.showHelp) return;
  ctx.fillStyle = "rgba(182,216,238,0.76)"; ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  const x = 120, y = 52, w = 1040, h = 616;
  glassCard(ctx, x, y, w, h, 18);
  txt(ctx, "AURORA SHEET — FIELD GUIDE & TACTICAL HANDBOOK", x + 32, y + 44, 800, 23, K.ink);
  txt(ctx, "4 Random Initial Ice Surfaces + 3 Live Underfoot States · 4 Teams & Sweeper Skills · 8-Stage Campaign & Upgrades", x + 32, y + 68, 700, 12.2, K.aurora);
  divider(ctx, x + 32, y + 84, w - 64);
  txt(ctx, "CORE MECHANICS & PROGRESSION", x + 32, y + 112, 800, 12, K.secondary);
  txt(ctx, "CONTROLS & OFFICIAL CURLING RULES", x + 544, y + 112, 800, 12, K.secondary);
  line(ctx, x + 520, y + 100, x + 520, y + h - 54, K.divider, 1);

  const items = [
    ["1 · Random Sheet Ice", "Every match rolls Pebble (balanced), Glaze (-11% drag), Swing (+36% curl) or Drift (frost veins)."],
    ["2 · 3 Live Local States", "ICE GAUGE reads underfoot ice: Pebbled (normal), Frost (-19% drag, straighter), Swept (clean)."],
    ["3 · Frost-Trail Tactics", "Unswept stones leave Frost Trails; ride rival tracks around guards or sweep ahead to erase them!"],
    ["4 · 4 Clubs & Sweepers", "Aurora (Eagle+), Glacier (Turbo), Valkyrie (Quake) & Fjord (Deadpin) bring passives + skills."],
    ["5 · Campaign & Upgrades", "Win Coins across 8 Stages & 6 Puzzles to upgrade Line Sight, Sweep Carve, Brush Glide & Tactics."],
    ["Aim & Weight", "Move mouse on sheet to aim · drag WEIGHT slider or ↑/↓ (Guard ~30%, Button ~41%, Peel 90%+)."],
    ["3-Way Spin", "A = Out-turn ↺ (curls left) · S = Straight ↑ (zero curl, ideal for raises) · D = In-turn ↻ (right)."],
    ["Sweep & Carve", "Click or Space delivers · hold Space mid-slide to extend carry & scrub frost · Q / E steers left/right."],
    ["Skill vs Classic", "Skill Mode charges 0–100 EN via sweeping, frost & hits (keys 1/2/3). Classic Mode is pure physics."],
    ["Camera & Rules", "Wheel/drag ice or press V (Shift+V overview). 5-rock Free Guard Zone, Hog Line & Hammer apply."],
  ];
  items.forEach(([k, v], idx) => {
    const cx = x + (idx < 5 ? 32 : 544), ry = y + 142 + (idx % 5) * 86;
    txt(ctx, k, cx, ry, 800, 13.5, K.ink);
    ctx.font = font(500, 12.2);
    wrapPx(ctx, v, 464).slice(0, 2).forEach((ln, li) => txt(ctx, ln, cx, ry + 20 + li * 17, 500, 12.2, K.body));
  });
  divider(ctx, x + 32, y + h - 46, w - 64);
  txt(ctx, "Click anywhere or press Esc / H to return to the sheet — good curling!", x + w / 2, y + h - 20, 700, 13.2, K.aurora, "center");
}

const activeDrawer = (state) => state.menuDrawer || (state.showPuzzleDrawer ? "puzzles" : null);

export function overlayButtons(state) {
  const totalEnds = state.totalEnds || DEFAULT_ENDS, rival = RIVALS[state.rivalIndex ?? 0] || RIVALS[0];
  const myTeam = PLAYER_TEAMS[state.teamIndex ?? 0] || PLAYER_TEAMS[0];
  const unlocked = Math.max(1, state.unlockedRivals ?? 1), cleared = Math.max(0, state.campaignCleared ?? 0);
  const totalStars = (state.puzzleStars || []).reduce((a, b) => a + (b || 0), 0);
  const ruleStr = (state.ruleset ?? "skill") === "skill" ? "✦ SKILL" : "CLASSIC";
  const drawer = activeDrawer(state);

  if (state.screen === "menu") {
    if (drawer === "puzzles") {
      return [
        ...PUZZLE_CARDS.map((c, i) => ({ ...c, label: PUZZLES[i].name, primary: i === (state.puzzleIndex ?? 0) })),
        mkBtn("closeDrawer", 440, 566, 400, 46, "◀ BACK TO MENU"),
      ];
    }
    if (drawer === "campaign") {
      return [
        ...CAMPAIGN_CARDS.filter((_, i) => i <= cleared).map((c) => ({ ...c, label: CAMPAIGN_STAGES[c.stageIndex].name, isCard: true })),
        mkBtn("closeDrawer", 260, 564, 360, 46, "◀ BACK TO MENU"),
        mkBtn("club", 660, 564, 360, 46, `★ TEAM & UPGRADES (${state.coins ?? 0} C)`, { primary: true }),
      ];
    }
    if (drawer === "club") {
      const upBtns = UPGRADES.map((u, i) => {
        const lvl = state.upgrades?.[u.id] || 0, cost = upgradeCost(u.id, lvl), ok = cost !== null && (state.coins ?? 0) >= cost;
        return mkBtn(`upgrade:${u.id}`, 1034, 184 + i * 94, 156, 42, cost === null ? "MAXED ✓" : `UPGRADE · ${cost} C`, { primary: ok, disabled: !ok });
      });
      return [
        ...TEAM_CARDS.map((c) => ({ ...c, label: PLAYER_TEAMS[c.teamIndex].name, isCard: true })),
        ...upBtns,
        mkBtn("closeDrawer", 260, 566, 360, 46, "◀ BACK TO MENU"),
        mkBtn("campaign", 660, 566, 360, 46, `▶ CAMPAIGN (STAGE ${Math.min(8, cleared + 1)}/8)`, { primary: true }),
      ];
    }
    return [
      ...LADDER_CARDS.filter((_, i) => i < unlocked).map((c) => ({ ...c, label: RIVALS[c.rivalIndex].name, isCard: true })),
      mkBtn("campaign", 74, 476, 296, 50, `▶ CAMPAIGN (STAGE ${Math.min(8, cleared + 1)}/8)`, { primary: true }),
      mkBtn("club", 382, 476, 296, 50, `★ TEAM & UPGRADES (${myTeam.short})`),
      mkBtn("start", 690, 476, 268, 50, `▶ VS ${rival.name} (${totalEnds}E)`),
      mkBtn("ruleset", 970, 476, 236, 50, `MODE: ${ruleStr} ◀ ▶`),
      mkBtn("ends", 74, 540, 174, 42, `ENDS: ${totalEnds} ◀ ▶`),
      mkBtn("puzzles", 260, 540, 214, 42, `★ PUZZLES (${totalStars}/18★)`),
      mkBtn("practice", 486, 540, 178, 42, "∞ PRACTICE"),
      mkBtn("hotseat", 676, 540, 184, 42, "2P HOTSEAT"),
      mkBtn("mute", 872, 540, 164, 42, state.muted ? "SOUND: OFF" : "SOUND: ON"),
      mkBtn("help", 1048, 540, 158, 42, "? HOW TO PLAY"),
    ];
  }

  const col = (items, cx, y0, w, h = 40, gap = 7) =>
    items.map(([id, label, primary], i) => mkBtn(id, cx - w / 2, y0 + i * (h + gap), w, h, label, { primary: Boolean(primary) }));

  if (state.paused) {
    return col([
      ["resume", "RESUME", true],
      ["clubFromGame", `★ TEAM & UPGRADES (${state.coins ?? 0} COINS)`],
      ["campaignFromGame", `▶ CAMPAIGN (${Math.min(8, cleared + 1)}/8)`],
      ["ruleset", `RULESET: ${ruleStr} MODE   ◀ ▶`],
      ["ends", `MATCH ENDS: ${totalEnds} ENDS   ◀ ▶`],
      ["puzzlesFromGame", "★ ENDGAME PUZZLES (6)"],
      ["mute", state.muted ? "SOUND: OFF" : "SOUND: ON"],
      ["restart", state.mode === "puzzle" ? "RETRY PUZZLE" : "RESTART (NEW RANDOM ICE)"],
      ["quit", "MAIN MENU"],
    ], 640, 168, 404, 38, 6);
  }

  if (state.showGameOverMenu && state.phase === "matchOver") {
    if (state.mode === "puzzle") {
      const hasNext = (state.puzzleIndex ?? 0) < PUZZLES.length - 1;
      return col([
        ...(hasNext ? [["nextPuzzle", "NEXT PUZZLE ▶", true]] : []),
        ["restart", "RETRY FOR ★★★", !hasNext],
        ["clubFromGame", `★ UPGRADE PLAYERS (${state.coins ?? 0} COINS)`],
        ["quit", "MAIN MENU"],
      ], 640, 396, 370, 42, 9);
    }
    if (state.mode === "campaign") {
      const won = state.score[0] > state.score[1], hasNext = won && (state.campaignStage ?? 0) < CAMPAIGN_STAGES.length - 1;
      return col([
        ...(hasNext ? [["nextStage", `NEXT STAGE (${(state.campaignStage ?? 0) + 2}/8) ▶`, true]] : []),
        ["clubFromGame", `★ UPGRADE PLAYERS (${state.coins ?? 0} COINS)`, !hasNext && won],
        ["rematch", won ? "REPLAY STAGE" : "RETRY STAGE", !won],
        ["campaignFromGame", "CAMPAIGN MAP"],
      ], 640, 396, 380, 42, 9);
    }
    const nextUnlocked = state.mode === "ai" && state.score[0] > state.score[1] && (state.rivalIndex ?? 0) < 3;
    return col([
      ...(nextUnlocked ? [["nextRival", `CHALLENGE ${RIVALS[(state.rivalIndex ?? 0) + 1].name} ▶`, true]] : []),
      ["clubFromGame", `★ UPGRADE PLAYERS (${state.coins ?? 0} COINS)`],
      ["rematch", "PLAY AGAIN (NEW RANDOM ICE)", !nextUnlocked],
      ["quit", "MAIN MENU"],
    ], 640, 396, 380, 42, 9);
  }
  return [];
}

function drawMenuButtons(ctx, state, buttons) {
  if (!buttons.length) return;
  const focus = ((state.menuFocus || 0) % buttons.length + buttons.length) % buttons.length;
  buttons.forEach((box, i) => {
    if (box.isCard) return;
    const focused = i === focus;
    drawButton(ctx, box, box.label, focused, { primary: box.primary, disabled: box.disabled, fontSize: 12.8, radius: 10 });
    if (focused) boxFill(ctx, box.x - 3, box.y - 3, box.w + 6, box.h + 6, 12, null, "rgba(2,132,199,0.68)", 1.8);
  });
}

function drawPuzzleDrawer(ctx, state, buttons) {
  glassCard(ctx, 84, 96, 1112, 540, 20);
  txt(ctx, "ENDGAME PUZZLES — ONE STONE DECIDES IT (+25 COINS / STAR)", 640, 142, 800, 25, K.ink, "center");
  const focus = ((state.menuFocus || 0) % buttons.length + buttons.length) % buttons.length;
  PUZZLE_CARDS.forEach((c, i) => {
    const puz = PUZZLES[i], stars = (state.puzzleStars || [])[i] || 0, sel = i === focus, rival = RIVALS[puz.rivalIndex];
    glassCard(ctx, c.x, c.y, c.w, c.h, 14);
    if (sel) boxFill(ctx, c.x, c.y, c.w, c.h, 14, null, "#0284C7", 2.4);
    txt(ctx, puz.name, c.x + 16, c.y + 30, 800, 16, K.ink);
    for (let s = 0; s < 3; s++) drawStar(ctx, c.x + c.w - 54 + s * 18, c.y + 24, 7.5, s < stars);
    ctx.font = font(500, 12.2);
    wrapPx(ctx, puz.goal, c.w - 32).slice(0, 2).forEach((ln, li) => txt(ctx, ln, c.x + 16, c.y + 56 + li * 18, 500, 12.2, K.body));
    txt(ctx, `vs ${rival.name} · ${puz.starHints[2]}`, c.x + 16, c.y + 114, 700, 11.2, rival.color);
    boxFill(ctx, c.x + 16, c.y + 126, c.w - 32, 26, 8, sel ? "#0284C7" : "rgba(2,132,199,0.12)");
    txt(ctx, "PLAY PUZZLE ▶", c.x + c.w / 2, c.y + 143, 800, 11.5, sel ? "#FFFFFF" : "#0369A1", "center");
  });
  drawMenuButtons(ctx, state, buttons);
}

function drawCampaignDrawer(ctx, state, buttons) {
  glassCard(ctx, 54, 92, 1172, 544, 20);
  const myTeam = PLAYER_TEAMS[state.teamIndex ?? 0] || PLAYER_TEAMS[0], cleared = Math.max(0, state.campaignCleared ?? 0);
  txt(ctx, "CAMPAIGN CAREER — 8 STAGES · RANDOM ICE & BOSS BOUNTIES", 78, 136, 800, 23, K.ink);
  coinPill(ctx, 1084, 112, 118, 32, state.coins ?? 0);

  CAMPAIGN_CARDS.forEach((c, i) => {
    const st = CAMPAIGN_STAGES[i], rival = RIVALS[st.rivalIndex];
    const isLocked = i > cleared, isDone = i < cleared, isNext = i === cleared;
    glassCard(ctx, c.x, c.y, c.w, c.h, 14);
    if (isNext) boxFill(ctx, c.x, c.y, c.w, c.h, 14, null, myTeam.color, 2.5);
    txt(ctx, st.name, c.x + 14, c.y + 26, 800, 14.5, isLocked ? "#64748B" : K.ink);
    coinPill(ctx, c.x + c.w - 82, c.y + 10, 70, 22, st.bounty, "+");

    avatar(ctx, c.x + 34, c.y + 68, 20, rival, isLocked);
    txt(ctx, `vs ${rival.name} · ${st.ends} ENDS`, c.x + 64, c.y + 63, 800, 12.5, isLocked ? "#64748B" : rival.color);
    txt(ctx, st.hammer === 0 ? "Hammer: YOU" : `Hammer: ${rival.name}`, c.x + 64, c.y + 81, 600, 11, K.muted);

    ctx.font = font(500, 11.2);
    wrapPx(ctx, st.desc, c.w - 28).slice(0, 2).forEach((ln, li) => txt(ctx, ln, c.x + 14, c.y + 108 + li * 15, 500, 11.2, K.body));
    boxFill(ctx, c.x + 14, c.y + 136, c.w - 28, 26, 8, isNext ? myTeam.color : isDone ? "rgba(13,148,136,0.16)" : "rgba(148,163,184,0.18)");
    txt(ctx, isLocked ? "LOCKED" : isDone ? "CLEARED ✓ · REPLAY" : "▶ LAUNCH STAGE",
      c.x + c.w / 2, c.y + 153, 800, 11, isNext ? "#FFFFFF" : isDone ? "#0F766E" : "#64748B", "center");
  });
  drawMenuButtons(ctx, state, buttons);
}

function drawClubDrawer(ctx, state, buttons, now) {
  glassCard(ctx, 54, 92, 1172, 544, 20);
  txt(ctx, "TEAM CLUBHOUSE & PLAYER ABILITY UPGRADES", 74, 134, 800, 24, K.ink);
  txt(ctx, "Select your Curling Club (Passive + Sweeper Skill) & spend Campaign Coins on permanent upgrades", 74, 154, 600, 12, K.muted);
  coinPill(ctx, 1068, 110, 132, 34, `${state.coins ?? 0} COINS`);

  TEAM_CARDS.forEach((c, i) => {
    const t = PLAYER_TEAMS[i], sel = i === (state.teamIndex ?? 0), sk = t.sweeperSkill;
    glassCard(ctx, c.x, c.y, c.w, c.h, 14);
    if (sel) boxFill(ctx, c.x, c.y, c.w, c.h, 14, null, t.color, 2.6);
    avatar(ctx, c.x + 36, c.y + 42, 22, t, false);
    drawStoneAt(ctx, c.x + 56, c.y + 56, 8.5, t, 0.9, false, now);
    txt(ctx, t.name, c.x + 74, c.y + 36, 800, 18, K.ink);
    txt(ctx, t.title.toUpperCase(), c.x + 74, c.y + 54, 800, 10.5, t.color);
    txt(ctx, `Passive: ${t.passiveDesc}`, c.x + 14, c.y + 84, 700, 10.5, K.body);
    boxFill(ctx, c.x + 12, c.y + 94, c.w - 24, 38, 8, `${t.color}16`, `${t.color}44`, 1);
    txt(ctx, `★ Sweeper [${sk.key}] ${sk.label} (${sk.cost} EN)`, c.x + 20, c.y + 110, 800, 11, t.dark);
    txt(ctx, sk.desc, c.x + 20, c.y + 125, 500, 10.2, K.body);
    boxFill(ctx, c.x + 14, c.y + 140, c.w - 28, 24, 7, sel ? t.color : "rgba(2,132,199,0.10)");
    txt(ctx, sel ? "★ ACTIVE TEAM" : "SELECT TEAM", c.x + c.w / 2, c.y + 156, 800, 10.8, sel ? "#FFFFFF" : K.ink, "center");
  });

  UPGRADES.forEach((u, i) => {
    const ux = 640, uy = 166 + i * 94, lvl = state.upgrades?.[u.id] || 0;
    glassCard(ctx, ux, uy, 564, 82, 13);
    txt(ctx, `${u.name} · ${u.cn}`, ux + 18, uy + 27, 800, 15, K.ink);
    txt(ctx, `Lv ${lvl} / ${u.max}`, ux + 356, uy + 27, 800, 12.5, lvl > 0 ? K.aurora : K.faint, "right");
    txt(ctx, u.desc, ux + 18, uy + 47, 500, 11.5, K.body);
    for (let p = 0; p < u.max; p++) boxFill(ctx, ux + 18 + p * 68, uy + 58, 60, 10, 5, p < lvl ? "#0D9488" : "rgba(3,105,161,0.14)");
  });
  drawMenuButtons(ctx, state, buttons);
}

function drawTitleMenu(ctx, state, now) {
  drawBackdrop(ctx, now);
  ctx.save(); ctx.globalAlpha = 0.30;
  [190, 138, 82, 34].forEach((r, i) => circle(ctx, 640, 82, r, HOUSE_RINGS[i]));
  ctx.restore();

  const buttons = overlayButtons(state), drawer = activeDrawer(state);
  if (drawer === "puzzles") return drawPuzzleDrawer(ctx, state, buttons);
  if (drawer === "campaign") return drawCampaignDrawer(ctx, state, buttons);
  if (drawer === "club") return drawClubDrawer(ctx, state, buttons, now);

  const myTeam = PLAYER_TEAMS[state.teamIndex ?? 0] || PLAYER_TEAMS[0];
  boxFill(ctx, 74, 24, 172, 32, 16, "rgba(246,252,255,0.90)", myTeam.color, 1.5);
  avatar(ctx, 92, 40, 11, myTeam, false);
  txt(ctx, `TEAM: ${myTeam.name}`, 110, 44.5, 800, 12, myTeam.dark);
  coinPill(ctx, 1076, 24, 130, 32, `${state.coins ?? 0} COINS`);

  txt(ctx, "AURORA SHEET", 640, 54, 800, 39, K.ink, "center");
  boxFill(ctx, 224, 68, 832, 29, 14.5, "rgba(245,252,255,0.88)", "rgba(2,132,199,0.35)", 1.2);
  txt(ctx, "RANDOM INITIAL ICE  ·  FROST TRAILS  ·  4 TEAMS & SWEEPER SKILLS  ·  8-STAGE CAMPAIGN", 640, 87, 800, 12.2, "#0369A1", "center");
  txt(ctx, "Every match rolls a random ice surface while tracking 3 live underfoot ice states · earn Coins in Campaign to upgrade your team",
    640, 122, 600, 12.2, K.body, "center");

  const unlocked = Math.max(1, state.unlockedRivals ?? 1), selectedIdx = state.rivalIndex ?? 0;
  for (let i = 0; i < 3; i++) {
    const a = LADDER_CARDS[i], b = LADDER_CARDS[i + 1], open = i + 1 < unlocked, cy = a.y + a.h / 2;
    ctx.save();
    if (!open) ctx.setLineDash([4, 4]);
    line(ctx, a.x + a.w + 2, cy, b.x - 6, cy, open ? "#0284C7" : "rgba(51,107,135,0.38)", 3);
    ctx.setLineDash([]);
    ctx.fillStyle = open ? "#0284C7" : "rgba(51,107,135,0.48)";
    ctx.beginPath(); ctx.moveTo(b.x - 2, cy); ctx.lineTo(b.x - 11, cy - 6); ctx.lineTo(b.x - 11, cy + 6); ctx.closePath(); ctx.fill();
    ctx.restore();
  }

  const stageNames = ["RUNG 1 · QUALIFIER", "RUNG 2 · QUARTER", "RUNG 3 · SEMIFINAL", "RUNG 4 · GRAND FINAL"];
  const stats = [["Guard Rate", 0.90, "Precision", 0.30], ["Take-outs", 0.94, "Precision", 0.62], ["Guard Wall", 0.95, "Precision", 0.80], ["Frost IQ", 0.98, "Precision", 0.96]];

  LADDER_CARDS.forEach((c, i) => {
    const rival = RIVALS[i], isLocked = i >= unlocked, isCleared = i < unlocked - 1, isSelected = i === selectedIdx && !isLocked;
    glassCard(ctx, c.x, c.y, c.w, c.h, 16);
    if (isSelected) {
      ctx.save(); ctx.shadowColor = `${rival.color}55`; ctx.shadowBlur = 16;
      boxFill(ctx, c.x, c.y, c.w, c.h, 16, null, rival.color, 2.8);
      ctx.restore();
    }
    txt(ctx, stageNames[i], c.x + 16, c.y + 24, 800, 10.5, K.faint);
    const statusText = isLocked ? "LOCKED" : isCleared ? "CLEARED ✓" : "UNLOCKED";
    const statusCol = isLocked ? "#64748B" : isCleared ? "#0D9488" : rival.color;
    boxFill(ctx, c.x + c.w - 86, c.y + 11, 72, 20, 10, isLocked ? "rgba(100,116,139,0.14)" : `${statusCol}1E`);
    txt(ctx, statusText, c.x + c.w - 50, c.y + 24.5, 800, 10, statusCol, "center");

    avatar(ctx, c.x + c.w / 2, c.y + 84, 36, rival, isLocked);
    drawStoneAt(ctx, c.x + c.w / 2 + 34, c.y + 110, 11.5, isLocked ? { color: "#94A3B8", dark: "#64748B" } : rival, 0.9, false, now);
    txt(ctx, rival.name, c.x + c.w / 2, c.y + 150, 800, 23, isLocked ? "#475569" : K.ink, "center");
    txt(ctx, rival.title.toUpperCase(), c.x + c.w / 2, c.y + 170, 800, 12.5, isLocked ? "#64748B" : rival.color, "center");
    txt(ctx, rival.tagline, c.x + c.w / 2, c.y + 193, 500, 11.8, K.body, "center");

    const [s1N, s1V, s2N, s2V] = stats[i];
    [[s1N, s1V, c.y + 212], [s2N, s2V, c.y + 236]].forEach(([lbl, val, by]) => {
      txt(ctx, lbl, c.x + 18, by + 8, 700, 10, K.faint);
      boxFill(ctx, c.x + 92, by, c.w - 110, 8, 4, "rgba(3,105,161,0.12)");
      boxFill(ctx, c.x + 92, by, (c.w - 110) * val, 8, 4, isLocked ? "#94A3B8" : rival.color);
    });
    boxFill(ctx, c.x + 16, c.y + 260, c.w - 32, 28, 9, isSelected ? rival.color : isLocked ? "rgba(148,163,184,0.18)" : "rgba(2,132,199,0.10)");
    txt(ctx, isSelected ? "★ SELECTED CHALLENGER" : isLocked ? `DEFEAT ${RIVALS[i - 1].name} TO UNLOCK` : "CLICK TO SELECT",
      c.x + c.w / 2, c.y + 278, 800, 11, isSelected ? "#FFFFFF" : isLocked ? "#64748B" : K.ink, "center");
  });

  drawMenuButtons(ctx, state, buttons);
  avatar(ctx, 90, 624, 13, myTeam, false);
  txt(ctx, `${myTeam.name} · Sweeper [${myTeam.sweeperSkill.key}] ${myTeam.sweeperSkill.label} · ${myTeam.passiveDesc}`, 112, 628, 700, 11.8, K.body);
  txt(ctx, "Random ice rolled every match · Arrow keys + Enter supported", 1206, 628, 500, 11.8, K.faint, "right");
}

function drawPauseMenu(ctx, state) {
  ctx.fillStyle = "rgba(182,216,238,0.70)"; ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  glassCard(ctx, 390, 88, 500, 560, 18);
  const t0 = teamInfo(state, 0), t1 = teamInfo(state, 1);
  txt(ctx, "GAME MENU & CLUBHOUSE", 640, 130, 800, 24, K.ink, "center");
  txt(ctx, `${t0.name} ${state.score[0]} : ${state.score[1]} ${t1.name}  ·  ${iceInfo(state).name}`, 640, 154, 700, 12.5, K.aurora, "center");
  drawMenuButtons(ctx, state, overlayButtons(state));
}

function drawGameOverMenu(ctx, state) {
  ctx.fillStyle = "rgba(182,216,238,0.68)"; ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  glassCard(ctx, 360, 124, 560, 480, 18);
  const t0 = teamInfo(state, 0), t1 = teamInfo(state, 1);
  if (state.mode === "puzzle") {
    const puz = PUZZLES[state.puzzleIndex ?? 0], res = state.puzzleResult || { stars: 0, summary: "" };
    txt(ctx, `ENDGAME PUZZLE — ${puz.name.toUpperCase()}`, 640, 168, 800, 13, K.aurora, "center");
    txt(ctx, res.stars > 0 ? "PUZZLE CLEARED!" : "TRY ANOTHER LINE", 640, 212, 800, 30, K.ink, "center");
    for (let s = 0; s < 3; s++) drawStar(ctx, 588 + s * 52, 258, 19, s < res.stars);
    txt(ctx, res.summary, 640, 312, 600, 14, K.body, "center");
  } else {
    const winner = state.score[0] >= state.score[1] ? 0 : 1;
    txt(ctx, state.mode === "campaign" ? `CAMPAIGN STAGE ${(state.campaignStage ?? 0) + 1} / 8` : "FINAL SCORE", 640, 168, 800, 13, K.aurora, "center");
    txt(ctx, state.banner ? state.banner.title.toUpperCase() : `${teamInfo(state, winner).name} WINS`, 640, 214, 800, 27, K.ink, "center");
    txt(ctx, `${t0.name}  ${state.score[0]}  :  ${state.score[1]}  ${t1.name}`, 640, 268, 800, 27, K.ink, "center");
    txt(ctx, state.message || "", 640, 308, 600, 13, K.body, "center");
  }
  const gain = state.lastCoinGain || 0;
  coinPill(ctx, 485, 334, 310, 34, gain > 0 ? `+${gain} COINS  (WALLET: ${state.coins ?? 0} C)` : `WALLET: ${state.coins ?? 0} COINS`);
  drawMenuButtons(ctx, state, overlayButtons(state));
}

export function render(ctx, state, now) {
  const time = typeof now === "number" ? now : (state.now || 0);
  state.now = time;
  if (state.screen === "menu") { drawTitleMenu(ctx, state, time); drawHelp(ctx, state); return; }

  const dpr = typeof window !== "undefined" ? Math.min(2, window.devicePixelRatio || 1) : 1;
  const view = viewOf(state), result = scoreEnd(state.stones);
  const aimSim = state.phase === "aim" && isHumanControlled(state.mode ?? "ai", state.turn) ? getAimSim(state) : null;

  drawBackdrop(ctx, time);
  drawRinkViewport(ctx, state, view, dpr);

  ctx.save(); rr(ctx, SS.x, SS.y, SS.w, SS.h, 16); ctx.clip();
  drawFrostTracks(ctx, state);
  for (const stone of state.stones) {
    if (stone === state.running) drawActiveTrail(ctx, state, stone, 1);
    else if (stone.trailFade > 0) drawActiveTrail(ctx, state, stone, stone.trailFade * 0.45);
  }
  if (aimSim) drawAimGuide(ctx, state, aimSim);
  for (const stone of state.stones) {
    if (!stone.live) continue;
    const q = w2s(state, stone.x, stone.y);
    if (q.y < SS.y - 36 || q.y > SS.y + SS.h + 36) continue;
    drawStoneAt(ctx, q.x, q.y, STONE_RADIUS * q.s, teamInfo(state, stone.team), stone.angle, stone === state.countingStone, time, stone.activeSkill);
  }
  if (state.phase === "aim") {
    const q = w2s(state, HACK.x, HACK.y);
    if (q.y >= SS.y - 36 && q.y <= SS.y + SS.h + 36) {
      drawStoneAt(ctx, q.x, q.y, STONE_RADIUS * q.s, teamInfo(state, state.turn), state.aim.spin * 0.7, false, time, state.armedSkill);
    }
  }
  drawTopDownBroom(ctx, state, time);
  drawParticles(ctx, state);
  result.counting.forEach((entry, i) => {
    const q = w2s(state, entry.stone.x, entry.stone.y);
    if (q.y >= SS.y - 24 && q.y <= SS.y + SS.h + 24) badge(ctx, q.x + STONE_RADIUS * q.s * 0.85, q.y - STONE_RADIUS * q.s * 0.85, i + 1, 9.5);
  });
  ctx.restore();

  drawTopLaneMarkers(ctx, state, view);
  drawScrollTrackAndChips(ctx, state, view);
  drawTopBar(ctx, state);
  drawLeftPanel(ctx, state);
  drawRightPanel(ctx, state, result, aimSim);
  drawBanner(ctx, state);
  if (state.showGameOverMenu && state.phase === "matchOver") drawGameOverMenu(ctx, state);
  if (state.paused) drawPauseMenu(ctx, state);
  drawHelp(ctx, state);
}
