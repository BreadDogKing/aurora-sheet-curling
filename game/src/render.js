// All drawing for the vertical remake: house at the TOP of the screen, hack
// at the bottom, camera following the stone up the sheet.
//
// World coordinates are UNCHANGED from the physics (see config.js):
//   world x = along the sheet (hack 150, hog 560, house 895, back 1031)
//   world y = across the sheet (118..638, centre 378)
// The render transform rotates that into a vertical screen sheet:
//   screenX = 640 + (wy - 378) * s
//   screenY = SHEET_CY - (wx - camX) * s
// so world +x points UP-screen and world +y points screen-RIGHT. A stone
// with spin > 0 curls toward +wy, i.e. it bends right on screen.
// Camera mode s = 0.82 with camX = state.camera.x; overview s = 0.60 with
// camX = 570, which fits the whole sheet length in the centre column.
// Zero external assets; deterministic given (state, now) — `now` only sets
// animation phase (aurora drift, brush oscillation, jog bob).
import { BACK_LINE_X, ENDS_IN_MATCH, HACK, HOG_LINE_X, HOUSE, POWER_MAX, POWER_MIN, SHEET, STONE_RADIUS, TEAMS, VIEW, weightLabel } from "./config.js";
import { scoreEnd, simulateShot, speedOf } from "./physics.js";
import { isHumanControlled, modeLabel } from "./match.js";

// Centre column the sheet is drawn in (1280x720 logical layout).
export const SHEET_SCREEN = { x: 356, y: 94, w: 568, h: 620, width: 568, height: 620 };
export const SHEET_CY = 404; // vertical centre of the sheet column
export const PANEL_X = 16; // left panel x (kept for older importers)

const CAMERA_SCALE = 0.82;
const OVERVIEW_SCALE = 0.43;
export const OVERVIEW_CAM_X = 770;
export const AIM_CAM_X = 430;   // fixed aim frame: hack + curl path, never drifts
export const HOUSE_CAM_X = 1160;

// Camera contract (user feedback): the camera NEVER moves on its own.
// Aim/idle frames are pinned to AIM_CAM_X; it only follows while a stone
// is actually sliding, and freezes where it is when the stone stops.
export function nextCameraX(state, dt) {
  const cam = state.camera || { x: AIM_CAM_X };
  if (cam.overview) return OVERVIEW_CAM_X;
  if (state.phase === "sliding" && state.running) {
    const target = Math.max(430, Math.min(1215, state.running.x + 110));
    return cam.x + (target - cam.x) * Math.min(1, dt * 3.2);
  }
  if (state.phase === "aim") return AIM_CAM_X;
  return cam.x; // endBreak / matchOver: hold the house frame, no drift
}

// Clickable controls in the left/right panels; main.js hit-tests the same
// boxes. Nothing overlaps the centre sheet (x 360..920). Sweep controls are
// the three big buttons at the bottom of the right panel. `label` is the
// static caption; the draw code substitutes live text (turn/mode/…) where
// the state changes it.
export const BUTTONS = [
  { id: "pause", x: 1176, y: 16, w: 80, h: 54, label: "PAUSE" },
  { id: "turn", x: 26, y: 496, w: 306, h: 44, label: "Turn: in-turn" },
  { id: "mode", x: 26, y: 548, w: 149, h: 44, label: "Mode: vs AI" },
  { id: "difficulty", x: 183, y: 548, w: 149, h: 44, label: "Level: Club" },
  { id: "view", x: 26, y: 600, w: 149, h: 44, label: "View: Camera" },
  { id: "help", x: 183, y: 600, w: 149, h: 44, label: "? Help" },
  { id: "mute", x: 26, y: 652, w: 149, h: 44, label: "Mute" },
  { id: "restart", x: 183, y: 652, w: 149, h: 44, label: "Restart" },
  { id: "sweepL", x: 948, y: 588, w: 96, h: 72, label: "SWEEP" },
  { id: "sweep", x: 1052, y: 588, w: 96, h: 72, label: "SWEEP" },
  { id: "sweepR", x: 1156, y: 588, w: 96, h: 72, label: "SWEEP" },
];

// --- View transform -------------------------------------------------------

function viewOf(state) {
  const camera = (state && state.camera) || {};
  if (camera.overview) return { s: OVERVIEW_SCALE, camX: OVERVIEW_CAM_X, overview: true };
  let camX = camera.x;
  if (typeof camX !== "number" || !Number.isFinite(camX)) {
    // No camera preset (older scenes): frame the action sensibly. Aim frames
    // hack..house together; a break frames the house.
    if (state && state.phase === "sliding" && state.running) camX = state.running.x;
    else if (state && (state.phase === "endBreak" || state.phase === "matchOver")) camX = HOUSE_CAM_X;
    else camX = AIM_CAM_X;
  }
  return { s: CAMERA_SCALE, camX: Math.max(100, Math.min(1410, camX)), overview: false };
}

export function worldToScreen(state, wx, wy) {
  const { s, camX } = viewOf(state);
  return { x: 640 + (wy - HOUSE.y) * s, y: SHEET_CY - (wx - camX) * s, s };
}

export function screenToWorld(state, p) {
  const { s, camX } = viewOf(state);
  return { x: camX + (SHEET_CY - p.y) / s, y: HOUSE.y + (p.x - 640) / s, s };
}

// Mouse aim: pointer (screen) -> world aim angle from the hack, clamped to
// the same ±0.16 rad cone the old horizontal aim used.
export function screenAimAngle(state, p) {
  const w = screenToWorld(state, p);
  const angle = Math.atan2(w.y - HACK.y, Math.max(60, w.x - HACK.x));
  return Math.max(-0.16, Math.min(0.16, angle));
}

// --- Small drawing helpers ------------------------------------------------

// Design system — ICY FROST recolor of the bold broadcast layout (UI/UX
// Pro Max library evidence, persisted in design-system/aurora-sheet/
// MASTER.md + tokens.css): primary ice cyan #0891B2, secondary #22D3EE,
// aurora teal accent #059669/#2DD4BF, deep glacial navy #04121F/#082F49,
// frost white #ECFEFF, border #A5F3FC; glassmorphism frosted panels
// (rgba white 0.10-0.30 over glacial navy, subtle light border, ice-crystal
// corners, snow specks, cold glow); Bebas Neue headings + Barlow Condensed/
// Barlow; 44pt touch targets, 8px spacing. Teams: AURORA teal vs EMBER
// icy violet-blue. House rings are icy blue/frost (no red ring) so the
// teal and violet stones stay readable against them.
// No external requests: local font stacks only, condensed fallbacks first.
const FONT = "'Barlow', 'Source Sans 3', 'Segoe UI', system-ui, sans-serif";
const DISPLAY = "'Bebas Neue', 'Barlow Condensed', 'Arial Narrow', 'Segoe UI', sans-serif";
function font(weight, size) { return `${weight} ${size}px ${FONT}`; }
function display(size) { return `700 ${size}px ${DISPLAY}`; }
// Shrink display type to fit its block: condensed stacks (Bebas/Arial
// Narrow) fit at full size; wide fallbacks scale down instead of spilling.
function fitDisplay(ctx, text, maxW, size) {
  let sz = size;
  ctx.font = display(sz);
  const w = ctx.measureText(text).width;
  if (w > maxW) { sz = Math.max(11, Math.floor(size * maxW / w)); ctx.font = display(sz); }
  return sz;
}
const TOKENS = {
  ink: "#ECFEFF", muted: "#CFFAFE", faint: "#A5F3FC",
  bg: "#04121F", bg2: "#082F49",
  primary: "#0891B2", secondary: "#22D3EE",
  aurora: "#2DD4BF", auroraDeep: "#059669", frost: "#ECFEFF",
  violet: "#7C3AED",
  glassTop: "rgba(236,254,255,0.26)", glassBottom: "rgba(236,254,255,0.10)",
  glassBaseTop: "rgba(8,47,73,0.74)", glassBaseBottom: "rgba(4,18,31,0.80)",
  border: "rgba(165,243,252,0.55)", radius: 12, space: 8,
};

// Broadcast parallelogram (skewed block) — the signature shape of the HUD.
function skewRect(ctx, x, y, w, h, skew = 12) {
  ctx.beginPath();
  ctx.moveTo(x + skew, y);
  ctx.lineTo(x + w, y);
  ctx.lineTo(x + w - skew, y + h);
  ctx.lineTo(x, y + h);
  ctx.closePath();
}


function roundRect(ctx, x, y, w, h, r) {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

// Ice crystal: a main diagonal stem with angled side branches, drawn
// inward from a corner (flipX/flipY = direction into the panel).
function drawFrostCrystal(ctx, x, y, size, flipX, flipY, alpha = 0.5) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(flipX, flipY);
  ctx.strokeStyle = `rgba(207,250,254,${alpha})`;
  ctx.lineCap = "round";
  const branch = (x0, y0, len, ang, w) => {
    ctx.lineWidth = w;
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.lineTo(x0 + Math.cos(ang) * len, y0 + Math.sin(ang) * len);
    ctx.stroke();
  };
  branch(0, 0, size, Math.PI / 4, 1.8);
  for (const t of [0.3, 0.52, 0.74]) {
    const bx = Math.cos(Math.PI / 4) * size * t;
    const by = Math.sin(Math.PI / 4) * size * t;
    const len = size * 0.34 * (1 - t * 0.55);
    branch(bx, by, len, Math.PI / 4 - 0.85, 1.2);
    branch(bx, by, len, Math.PI / 4 + 0.85, 1.2);
  }
  ctx.restore();
}

// Snow specks: deterministic pseudo-random field inside a rect.
function drawSnowSpecks(ctx, x, y, w, h, count, seed, alpha = 0.5) {
  for (let i = 0; i < count; i++) {
    const px = x + ((i * 7919 + seed * 104729) % Math.max(1, Math.floor(w)));
    const py = y + ((i * 104729 + seed * 7919) % Math.max(1, Math.floor(h)));
    ctx.fillStyle = `rgba(236,254,255,${alpha * (0.35 + ((i * 13) % 10) / 14)})`;
    ctx.beginPath();
    ctx.arc(px, py, 0.8 + ((i * 7) % 10) / 6, 0, Math.PI * 2);
    ctx.fill();
  }
}

function panel(ctx, x, y, w, h, rule = TOKENS.primary) {
  // Frosted glass: deep glacial base, rgba-white frost layer (0.26 -> 0.10),
  // diagonal sheen, ice crystals in two corners, cold cyan glow, light
  // border, and the bold top rule kept from the broadcast layout
  // (ice cyan over aurora teal).
  ctx.save();
  ctx.shadowColor = "rgba(34,211,238,0.35)";
  ctx.shadowBlur = 22;
  ctx.shadowOffsetY = 6;
  roundRect(ctx, x, y, w, h, TOKENS.radius);
  const base = ctx.createLinearGradient(x, y, x, y + h);
  base.addColorStop(0, TOKENS.glassBaseTop);
  base.addColorStop(1, TOKENS.glassBaseBottom);
  ctx.fillStyle = base;
  ctx.fill();
  ctx.restore();
  ctx.save();
  roundRect(ctx, x, y, w, h, TOKENS.radius);
  ctx.clip();
  const frost = ctx.createLinearGradient(x, y, x + w, y + h);
  frost.addColorStop(0, TOKENS.glassTop);
  frost.addColorStop(0.5, "rgba(236,254,255,0.14)");
  frost.addColorStop(1, TOKENS.glassBottom);
  ctx.fillStyle = frost;
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = rule;
  ctx.fillRect(x, y, w, 7);
  ctx.fillStyle = TOKENS.aurora;
  ctx.fillRect(x, y + 7, w, 3);
  const sheen = ctx.createLinearGradient(x, y, x + w * 0.7, y + h);
  sheen.addColorStop(0, "rgba(236,254,255,0.16)");
  sheen.addColorStop(0.45, "rgba(236,254,255,0)");
  ctx.fillStyle = sheen;
  ctx.fillRect(x, y + 10, w, h - 10);
  drawFrostCrystal(ctx, x + 3, y + 13, 44, 1, 1, 0.42);
  drawFrostCrystal(ctx, x + w - 3, y + h - 3, 52, -1, -1, 0.38);
  drawFrostCrystal(ctx, x + w - 3, y + 13, 30, -1, 1, 0.26);
  ctx.restore();
  roundRect(ctx, x, y, w, h, TOKENS.radius);
  ctx.strokeStyle = TOKENS.border;
  ctx.lineWidth = 1.6;
  ctx.stroke();
}

// Section header: skewed ice-cyan parallelogram, frost condensed caps.
function sectionLabel(ctx, text, x, y, fill = TOKENS.primary) {
  ctx.font = display(21);
  const w = ctx.measureText(text).width + 34;
  skewRect(ctx, x, y, w, 30, 10);
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.fillStyle = TOKENS.aurora;
  ctx.fillRect(x + 10, y + 26, w - 20, 3);
  ctx.fillStyle = "#ECFEFF";
  ctx.fillText(text, x + 17, y + 22);
  return w;
}


function wrapPx(ctx, text, maxWidth) {
  const words = String(text || "").split(/\s+/).filter(Boolean);
  const lines = [];
  let line = "";
  for (const word of words) {
    const trial = line ? `${line} ${word}` : word;
    if (ctx.measureText(trial).width > maxWidth && line) {
      lines.push(line);
      line = word;
    } else line = trial;
  }
  if (line) lines.push(line);
  return lines;
}

function drawButton(ctx, box, label, active, opts = {}) {
  // Chunky frost-glass button: cold offset shadow, thick bottom edge, bold
  // condensed caps. Active = ice-cyan fill (aurora teal for sweep), frost
  // text, pressed-in look; idle = translucent frost over glacial navy.
  const sweep = !!opts.sweep;
  ctx.save();
  if (active) ctx.translate(0, 2); // pressed
  roundRect(ctx, box.x, box.y + 4, box.w, box.h, 8);
  ctx.fillStyle = "rgba(2,20,32,0.55)";
  ctx.fill();
  roundRect(ctx, box.x, box.y, box.w, box.h, 8);
  const g = ctx.createLinearGradient(box.x, box.y, box.x, box.y + box.h);
  if (active && sweep) { g.addColorStop(0, TOKENS.aurora); g.addColorStop(1, TOKENS.auroraDeep); }
  else if (active || sweep) { g.addColorStop(0, TOKENS.secondary); g.addColorStop(1, TOKENS.primary); }
  else { g.addColorStop(0, "rgba(236,254,255,0.20)"); g.addColorStop(1, "rgba(236,254,255,0.10)"); }
  if (active) { ctx.shadowColor = sweep ? "rgba(45,212,191,0.65)" : "rgba(34,211,238,0.65)"; ctx.shadowBlur = 16; }
  ctx.fillStyle = g;
  ctx.fill();
  ctx.shadowBlur = 0;
  if (!active && !sweep) { // glacial base under the frost so text stays readable
    ctx.save();
    roundRect(ctx, box.x, box.y, box.w, box.h, 8);
    ctx.clip();
    ctx.fillStyle = "rgba(8,47,73,0.45)";
    ctx.fillRect(box.x, box.y + box.h * 0.45, box.w, box.h * 0.55);
    ctx.restore();
  }
  ctx.strokeStyle = active ? TOKENS.frost : sweep ? "rgba(165,243,252,0.85)" : "rgba(165,243,252,0.45)";
  ctx.lineWidth = active ? 3 : 1.8;
  ctx.stroke();
  ctx.fillStyle = active && sweep ? TOKENS.frost : TOKENS.aurora;
  ctx.fillRect(box.x + 8, box.y + box.h - 6, box.w - 16, 4);
  if (active) { // pressed inner shadow line
    ctx.fillStyle = "rgba(4,18,31,0.28)";
    ctx.fillRect(box.x + 4, box.y + 3, box.w - 8, 5);
  }
  ctx.fillStyle = active && sweep ? "#082F49" : TOKENS.frost;
  ctx.textAlign = "center";
  const lines = String(label).split("\n");
  if (lines.length > 1) {
    fitDisplay(ctx, lines[0], box.w - 14, sweep ? 27 : 22);
    ctx.fillText(lines[0], box.x + box.w / 2, box.y + box.h / 2 - 1);
    ctx.font = font(800, 13);
    ctx.globalAlpha = 0.92;
    ctx.fillText(lines[1], box.x + box.w / 2, box.y + box.h / 2 + 19);
    ctx.globalAlpha = 1;
  } else {
    fitDisplay(ctx, label, box.w - 14, box.w < 100 ? 20 : 21);
    ctx.fillText(label, box.x + box.w / 2, box.y + box.h / 2 + 7);
  }
  ctx.textAlign = "left";
  ctx.restore();
}

// Frost hammer badge: big enough to read in a thumbnail.
function drawHammerBadge(ctx, x, y, w = 118, h = 30) {
  skewRect(ctx, x, y, w, h, 8);
  ctx.fillStyle = TOKENS.frost;
  ctx.fill();
  ctx.strokeStyle = "#ECFEFF";
  ctx.lineWidth = 1.6;
  ctx.stroke();
  ctx.save();
  ctx.translate(x + 18, y + h / 2);
  ctx.rotate(-0.7);
  ctx.fillStyle = "#082F49";
  ctx.fillRect(-2, -2, 4, 13);
  ctx.fillRect(-7, -8, 14, 7);
  ctx.restore();
  ctx.fillStyle = "#082F49";
  ctx.font = display(19);
  ctx.fillText("HAMMER", x + 32, y + h / 2 + 7);
  return w;
}


// --- Backdrop -------------------------------------------------------------

function drawBackdrop(ctx, now) {
  // Deep glacial night: navy gradient, aurora ribbons (teal / ice cyan /
  // violet) drifting across the top, faint cold light beams, snow specks
  // and ice crystals in the corners.
  const sky = ctx.createLinearGradient(0, 0, 0, VIEW.height);
  sky.addColorStop(0, "#082F49");
  sky.addColorStop(0.55, "#04121F");
  sky.addColorStop(1, "#020B14");
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  // Aurora ribbons: translucent wavy bands, phase from `now`.
  const ribbon = (baseY, amp, thick, color, phase) => {
    ctx.beginPath();
    for (let x = -40; x <= VIEW.width + 40; x += 18) {
      const y = baseY + Math.sin(x / 260 + phase + now / 4200) * amp
        + Math.sin(x / 97 + phase * 2) * amp * 0.3;
      if (x === -40) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    for (let x = VIEW.width + 40; x >= -40; x -= 18) {
      const y = baseY + thick + Math.sin(x / 260 + phase + now / 4200) * amp
        + Math.sin(x / 97 + phase * 2) * amp * 0.3;
      ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.fillStyle = color;
    ctx.fill();
  };
  ribbon(26, 30, 74, "rgba(45,212,191,0.13)", 0.4);
  ribbon(66, 38, 58, "rgba(34,211,238,0.11)", 2.1);
  ribbon(8, 24, 44, "rgba(124,58,237,0.10)", 4.0);
  const beam = (x0, x1, color) => {
    ctx.beginPath();
    ctx.moveTo(x0, 0); ctx.lineTo(x0 + 90, 0);
    ctx.lineTo(x1 + 260, VIEW.height); ctx.lineTo(x1, VIEW.height);
    ctx.closePath();
    ctx.fillStyle = color;
    ctx.fill();
  };
  beam(-60, 240, "rgba(34,211,238,0.10)");
  beam(180, 520, "rgba(45,212,191,0.06)");
  beam(1010, 700, "rgba(34,211,238,0.08)");
  beam(1240, 940, "rgba(124,58,237,0.07)");
  // Snow specks in the side stands (deterministic, gentle twinkle).
  const snowColors = ["rgba(236,254,255,0.55)", "rgba(165,243,252,0.5)",
    "rgba(45,212,191,0.4)", "rgba(196,181,253,0.4)"];
  for (let row = 0; row < 26; row++) {
    for (let i = 0; i < 46; i++) {
      const side = i % 2;
      const x = side ? 952 + ((i * 53 + row * 29) % 316) : 14 + ((i * 47 + row * 31) % 316);
      const y = 104 + row * 23 + ((i * 7) % 9);
      ctx.globalAlpha = 0.55 + 0.45 * Math.sin(now / 900 + i * 1.7 + row);
      ctx.fillStyle = snowColors[(i + row) % 4];
      ctx.beginPath();
      ctx.arc(x, y, 2.2, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.globalAlpha = 1;
  drawSnowSpecks(ctx, 0, 0, VIEW.width, VIEW.height, 150, 7, 0.4);
  // Frost crystals creeping in from the corners.
  drawFrostCrystal(ctx, 2, 2, 92, 1, 1, 0.34);
  drawFrostCrystal(ctx, VIEW.width - 2, 2, 92, -1, 1, 0.34);
  drawFrostCrystal(ctx, 2, VIEW.height - 2, 76, 1, -1, 0.3);
  drawFrostCrystal(ctx, VIEW.width - 2, VIEW.height - 2, 76, -1, -1, 0.3);
  // Arena light glints along the top.
  ctx.fillStyle = "rgba(236,254,255,0.8)";
  for (let i = 0; i < 24; i++) {
    ctx.globalAlpha = 0.25 + ((i * 13) % 10) / 18;
    ctx.fillRect(30 + i * 52, 6 + (i % 3) * 4, 22, 2.4);
  }
  ctx.globalAlpha = 1;
}


// --- The vertical sheet ---------------------------------------------------

// Deterministic pebble field in world coordinates.
const pebbles = Array.from({ length: 900 }, (_, i) => ({
  x: SHEET.x + ((i * 7919) % SHEET.width),
  y: SHEET.y + ((i * 104729) % SHEET.height),
  r: 0.8 + ((i * 31) % 10) / 7,
  a: 0.05 + ((i * 17) % 10) / 90,
}));

function drawSheetBase(ctx, state, view) {
  const { s, camX } = view;
  const iceLeft = 640 - (SHEET.height / 2) * s;
  const iceRight = 640 + (SHEET.height / 2) * s;
  const iceTop = SHEET_CY - (SHEET.x + SHEET.width - camX) * s;
  const iceBottom = SHEET_CY - (SHEET.x - camX) * s;
  const W = (wx, wy) => ({ x: 640 + (wy - HOUSE.y) * s, y: SHEET_CY - (wx - camX) * s });

  // Boards / stands filling the centre column around the ice strip.
  ctx.save();
  roundRect(ctx, SHEET_SCREEN.x, SHEET_SCREEN.y, SHEET_SCREEN.w, SHEET_SCREEN.h, 14);
  ctx.clip();
  const board = ctx.createLinearGradient(SHEET_SCREEN.x, 0, SHEET_SCREEN.x + SHEET_SCREEN.w, 0);
  board.addColorStop(0, "#04121F");
  board.addColorStop(0.5, "#082F49");
  board.addColorStop(1, "#04121F");
  ctx.fillStyle = board;
  ctx.fillRect(SHEET_SCREEN.x, SHEET_SCREEN.y, SHEET_SCREEN.w, SHEET_SCREEN.h);
  // Crowd speckle in the side stands (deterministic).
  for (let i = 0; i < 260; i++) {
    const side = i % 2;
    const x = side ? 884 + ((i * 37) % 32) : 366 + ((i * 41) % 32);
    const y = 106 + ((i * 67) % 596);
    ctx.fillStyle = ["rgba(236,254,255,0.6)", "rgba(165,243,252,0.55)", "rgba(45,212,191,0.5)", "rgba(196,181,253,0.45)"][i % 4];
    ctx.beginPath();
    ctx.arc(x, y, 2.1, 0, Math.PI * 2);
    ctx.fill();
  }
  // Vertical ad boards along both rails.
  for (const [x, team, word] of [[404, TEAMS[0], "AURORA"], [860, TEAMS[1], "EMBER"]]) {
    ctx.fillStyle = team.color;
    ctx.fillRect(x, SHEET_SCREEN.y, 16, SHEET_SCREEN.h);
    ctx.save();
    ctx.translate(x + 10, SHEET_CY);
    ctx.rotate(-Math.PI / 2);
    ctx.fillStyle = "#ECFEFF";
    ctx.font = display(17);
    ctx.textAlign = "center";
    ctx.fillText(`${word}  ·  ${word}  ·  ${word}`, 0, 0);
    ctx.restore();
  }
  ctx.textAlign = "left";

  // Ice strip.
  ctx.save();
  ctx.shadowColor = "rgba(2,20,32,0.55)";
  ctx.shadowBlur = 26;
  const ice = ctx.createLinearGradient(0, iceTop, 0, iceBottom);
  ice.addColorStop(0, "#F4FEFF");
  ice.addColorStop(0.5, "#DFF6FB");
  ice.addColorStop(1, "#B9E4F2");
  ctx.fillStyle = ice;
  ctx.fillRect(iceLeft, iceTop, iceRight - iceLeft, iceBottom - iceTop);
  ctx.restore();

  ctx.save();
  ctx.beginPath();
  ctx.rect(iceLeft, iceTop, iceRight - iceLeft, iceBottom - iceTop);
  ctx.clip();
  for (const p of pebbles) {
    const q = W(p.x, p.y);
    if (q.y < SHEET_SCREEN.y - 4 || q.y > SHEET_SCREEN.y + SHEET_SCREEN.h + 4) continue;
    ctx.fillStyle = `rgba(90,140,175,${p.a})`;
    ctx.beginPath();
    ctx.arc(q.x, q.y, Math.max(0.6, p.r * s), 0, Math.PI * 2);
    ctx.fill();
  }
  // Aurora sheen mirrored on the ice.
  const sheen = ctx.createLinearGradient(iceLeft, iceTop, iceRight, iceBottom);
  sheen.addColorStop(0, "rgba(45,212,191,0.07)");
  sheen.addColorStop(0.45, "rgba(236,254,255,0)");
  sheen.addColorStop(1, "rgba(34,211,238,0.09)");
  ctx.fillStyle = sheen;
  ctx.fillRect(iceLeft, iceTop, iceRight - iceLeft, iceBottom - iceTop);

  // Free guard zone: hog line to the front of the house.
  const fgzTop = W(HOUSE.x - HOUSE.radii[0], HOUSE.y).y;
  const fgzBottom = W(HOG_LINE_X, HOUSE.y).y;
  ctx.fillStyle = "rgba(34,211,238,0.15)";
  ctx.fillRect(iceLeft, fgzTop, iceRight - iceLeft, fgzBottom - fgzTop);
  ctx.save();
  ctx.translate(iceLeft + 16, (fgzTop + fgzBottom) / 2);
  ctx.rotate(-Math.PI / 2);
  ctx.fillStyle = "rgba(8,47,73,0.8)";
  ctx.font = display(14);
  ctx.textAlign = "center";
  ctx.fillText("FREE GUARD ZONE", 0, 0);
  ctx.restore();
  ctx.textAlign = "left";

  // Centre line (vertical) and tee line (horizontal through the button).
  ctx.strokeStyle = "rgba(70,130,175,0.35)";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(640, iceTop);
  ctx.lineTo(640, iceBottom);
  ctx.stroke();
  const houseC = W(HOUSE.x, HOUSE.y);
  ctx.strokeStyle = "rgba(43,108,176,0.5)";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(iceLeft, houseC.y);
  ctx.lineTo(iceRight, houseC.y);
  ctx.stroke();

  // House rings: icy blue, frost, ice cyan, frost button (no red ring —
  // teal/violet stones read clearly against the blue/frost rings).
  const ringColors = ["#075985", "#ECFEFF", "#0891B2", "#ECFEFF"];
  HOUSE.radii.forEach((radius, i) => {
    ctx.beginPath();
    ctx.arc(houseC.x, houseC.y, radius * s, 0, Math.PI * 2);
    ctx.fillStyle = ringColors[i];
    ctx.fill();
    ctx.strokeStyle = "rgba(30,70,110,0.35)";
    ctx.lineWidth = 1.6;
    ctx.stroke();
  });
  ctx.beginPath();
  ctx.arc(houseC.x, houseC.y, Math.max(3, 5 * s), 0, Math.PI * 2);
  ctx.fillStyle = "#059669";
  ctx.fill();

  // Hog line and back line in deep ice cyan.
  ctx.fillStyle = "#0369A1";
  ctx.fillRect(iceLeft, W(HOG_LINE_X, HOUSE.y).y - 3, iceRight - iceLeft, 6);
  ctx.fillRect(iceLeft, W(BACK_LINE_X, HOUSE.y).y - 2, iceRight - iceLeft, 4);

  // Hacks (footholds either side of centre, behind the delivery point).
  ctx.fillStyle = "#155E75";
  for (const wy of [HACK.y - 34, HACK.y + 12]) {
    const q = W(HACK.x - 16, wy);
    roundRect(ctx, q.x, q.y - 6, 22 * s + 6, 12, 4);
    ctx.fill();
  }

  // Line labels, kept inside the ice.
  ctx.fillStyle = "rgba(8,47,73,0.85)";
  ctx.font = display(15);
  ctx.textAlign = "right";
  ctx.fillText("HOG LINE", iceRight - 8, W(HOG_LINE_X, HOUSE.y).y - 8);
  ctx.fillText("BACK", iceRight - 8, W(BACK_LINE_X, HOUSE.y).y - 8);
  ctx.textAlign = "left";
  ctx.fillText("HOUSE", iceLeft + 8, houseC.y - HOUSE.radii[0] * s - 8);
  ctx.fillText("HACK", iceLeft + 8, W(HACK.x, HOUSE.y).y + 22);
  ctx.restore(); // ice clip

  // Ice edge rails.
  ctx.strokeStyle = "#ECFEFF";
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(iceLeft, Math.max(iceTop, SHEET_SCREEN.y));
  ctx.lineTo(iceLeft, Math.min(iceBottom, SHEET_SCREEN.y + SHEET_SCREEN.h));
  ctx.moveTo(iceRight, Math.max(iceTop, SHEET_SCREEN.y));
  ctx.lineTo(iceRight, Math.min(iceBottom, SHEET_SCREEN.y + SHEET_SCREEN.h));
  ctx.stroke();

  // Scroll fade at the ends of the camera window (not in overview).
  if (!view.overview) {
    for (const [y0, flip] of [[SHEET_SCREEN.y, 1], [SHEET_SCREEN.y + SHEET_SCREEN.h, -1]]) {
      const fade = ctx.createLinearGradient(0, y0, 0, y0 + flip * 44);
      fade.addColorStop(0, "rgba(4,18,31,0.5)");
      fade.addColorStop(1, "rgba(4,18,31,0)");
      ctx.fillStyle = fade;
      ctx.fillRect(SHEET_SCREEN.x, Math.min(y0, y0 + flip * 44), SHEET_SCREEN.w, 44);
    }
  }
  ctx.restore(); // sheet-screen clip
  roundRect(ctx, SHEET_SCREEN.x, SHEET_SCREEN.y, SHEET_SCREEN.w, SHEET_SCREEN.h, 14);
  ctx.strokeStyle = "#ECFEFF";
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.save();
  ctx.shadowColor = "rgba(34,211,238,0.55)";
  ctx.shadowBlur = 18;
  roundRect(ctx, SHEET_SCREEN.x - 4, SHEET_SCREEN.y - 4, SHEET_SCREEN.w + 8, SHEET_SCREEN.h + 8, 16);
  ctx.strokeStyle = TOKENS.secondary;
  ctx.lineWidth = 2.4;
  ctx.stroke();
  ctx.restore();
}

// Direction chips when an end of the sheet is off-camera.
function drawEdgeChips(ctx, state, view) {
  if (view.overview) return;
  const houseY = SHEET_CY - (HOUSE.x - view.camX) * view.s;
  const hackY = SHEET_CY - (HACK.x - view.camX) * view.s;
  ctx.font = display(19);
  ctx.textAlign = "center";
  const chip = (label, y) => {
    const w = ctx.measureText(label).width + 36;
    skewRect(ctx, 640 - w / 2, y - 15, w, 30, 9);
    ctx.fillStyle = TOKENS.primary;
    ctx.fill();
    ctx.strokeStyle = "#ECFEFF";
    ctx.lineWidth = 1.8;
    ctx.stroke();
    ctx.fillStyle = "#ECFEFF";
    ctx.fillText(label, 640, y + 7);
  };
  if (houseY < SHEET_SCREEN.y + 20) chip("▲ HOUSE", SHEET_SCREEN.y + 26);
  if (hackY > SHEET_SCREEN.y + SHEET_SCREEN.h - 20) chip("▼ HACK", SHEET_SCREEN.y + SHEET_SCREEN.h - 26);
  ctx.textAlign = "left";
}

// --- Stones, trails, particles --------------------------------------------

function drawStoneAt(ctx, sx, sy, r, teamIdx, angle, highlighted, now) {
  const team = TEAMS[teamIdx] || TEAMS[0];
  ctx.save();
  ctx.translate(sx, sy);
  ctx.fillStyle = "rgba(15,42,70,0.32)";
  ctx.beginPath();
  ctx.ellipse(r * 0.22, r * 0.4, r * 1.12, r * 0.82, 0, 0, Math.PI * 2);
  ctx.fill();
  const granite = ctx.createRadialGradient(-r * 0.35, -r * 0.4, r * 0.15, 0, 0, r * 1.1);
  granite.addColorStop(0, "#f1f5f9");
  granite.addColorStop(0.55, "#aebfd0");
  granite.addColorStop(1, "#64798f");
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.fillStyle = granite;
  ctx.fill();
  ctx.strokeStyle = "rgba(30,50,75,0.55)";
  ctx.lineWidth = 1.4;
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.74, 0, Math.PI * 2);
  ctx.strokeStyle = "rgba(70,95,120,0.65)";
  ctx.lineWidth = Math.max(1.4, r * 0.14);
  ctx.stroke();
  // Bevel: lit upper rim, shaded lower rim, one specular glint.
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.92, Math.PI * 1.05, Math.PI * 1.95);
  ctx.strokeStyle = "rgba(236,254,255,0.75)";
  ctx.lineWidth = Math.max(1.4, r * 0.13);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.92, Math.PI * 0.1, Math.PI * 0.9);
  ctx.strokeStyle = "rgba(35,55,80,0.45)";
  ctx.stroke();
  ctx.save();
  ctx.rotate(-0.6);
  ctx.fillStyle = "rgba(236,254,255,0.55)";
  ctx.beginPath();
  ctx.ellipse(-r * 0.4, -r * 0.58, r * 0.32, r * 0.15, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  // Coloured gooseneck handle. World angle θ maps to screen θ - π/2
  // (world +x is up-screen), so the handle turns truthfully as it slides.
  ctx.rotate((angle || 0) - Math.PI / 2);
  ctx.strokeStyle = team.color;
  ctx.lineWidth = Math.max(2.6, r * 0.3);
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(-r * 0.52, r * 0.35);
  ctx.quadraticCurveTo(-r * 0.52, -r * 0.47, r * 0.12, -r * 0.47);
  ctx.lineTo(r * 0.58, -r * 0.47);
  ctx.stroke();
  ctx.fillStyle = team.dark;
  ctx.beginPath();
  ctx.arc(-r * 0.52, r * 0.4, r * 0.2, 0, Math.PI * 2);
  ctx.arc(r * 0.58, -r * 0.47, r * 0.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.23, 0, Math.PI * 2);
  ctx.fillStyle = team.color;
  ctx.fill();
  ctx.restore();
  if (highlighted) {
    ctx.beginPath();
    ctx.arc(sx, sy, r + 6 + Math.sin(now / 180) * 2, 0, Math.PI * 2);
    ctx.save();
    ctx.shadowColor = "rgba(45,212,191,0.8)";
    ctx.shadowBlur = 14;
    ctx.strokeStyle = TOKENS.aurora;
    ctx.lineWidth = 4;
    ctx.stroke();
    ctx.restore();
  }
}

// Back-compat export: draw a stone at its own x/y (screen) unless a view
// transform {x, y, s} is supplied.
export function drawStone(ctx, stone, highlighted, time = 0, view = null) {
  if (view) drawStoneAt(ctx, view.x, view.y, STONE_RADIUS * view.s, stone.team, stone.angle, highlighted, time);
  else drawStoneAt(ctx, stone.x, stone.y, STONE_RADIUS, stone.team, stone.angle, highlighted, time);
}

function drawTrail(ctx, state, stone, alpha) {
  if (!stone.trail || stone.trail.length < 2 || alpha <= 0.02) return;
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.lineCap = "round";
  for (let i = 1; i < stone.trail.length; i++) {
    const a = worldToScreen(state, stone.trail[i - 1].x, stone.trail[i - 1].y);
    const b = worldToScreen(state, stone.trail[i].x, stone.trail[i].y);
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    // Swept ice is polished brighter and wider than the plain track.
    ctx.strokeStyle = stone.trail[i].swept ? "rgba(45,212,191,0.55)" : "rgba(8,145,178,0.30)";
    ctx.lineWidth = (stone.trail[i].swept ? 17 : 6) * b.s;
    ctx.stroke();
  }
  ctx.strokeStyle = "rgba(236,254,255,0.65)";
  ctx.lineWidth = 1.8;
  for (let i = 4; i < stone.trail.length; i += 5) {
    const p = stone.trail[i];
    if (!p.swept) continue;
    const q = worldToScreen(state, p.x, p.y);
    const d = 8 * q.s;
    ctx.beginPath();
    ctx.moveTo(q.x - d, q.y - d * 0.8);
    ctx.lineTo(q.x + d, q.y + d * 0.8);
    ctx.moveTo(q.x + d, q.y - d * 0.8);
    ctx.lineTo(q.x - d, q.y + d * 0.8);
    ctx.stroke();
  }
  ctx.restore();
}

function drawParticles(ctx, state) {
  for (const p of state.particles || []) {
    const q = worldToScreen(state, p.x, p.y);
    ctx.save();
    ctx.globalAlpha = Math.max(0, Math.min(1, p.life));
    if (p.ring) {
      ctx.beginPath();
      ctx.arc(q.x, q.y, ((1 - p.life) * 46 + 8) * q.s, 0, Math.PI * 2);
      ctx.strokeStyle = "rgba(236,254,255,0.8)";
      ctx.lineWidth = 2;
      ctx.stroke();
    } else {
      ctx.fillStyle = "#ECFEFF";
      ctx.fillRect(q.x, q.y, 2.6, 2.6);
    }
    ctx.restore();
  }
}

function drawCountingBadge(ctx, x, y, n, r = 11) {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fillStyle = TOKENS.frost;
  ctx.fill();
  ctx.strokeStyle = "#082F49";
  ctx.lineWidth = 1.8;
  ctx.stroke();
  ctx.fillStyle = "#082F49";
  ctx.font = display(r + 6);
  ctx.textAlign = "center";
  ctx.fillText(String(n), x, y + r * 0.45);
  ctx.textAlign = "left";
}

// --- Aim guide --------------------------------------------------------------

let aimCache = { key: "", sim: null };
function drawAimGuide(ctx, state) {
  const { aim } = state;
  const stonesKey = state.stones.map((s) => `${s.team}:${Math.round(s.x)},${Math.round(s.y)},${s.live ? 1 : 0}`).join(";");
  const key = `${stonesKey}|${aim.angle.toFixed(4)}|${aim.power}|${aim.spin}`;
  if (aimCache.key !== key) {
    aimCache = { key, sim: simulateShot(state.stones, aim.angle, aim.power, aim.spin) };
  }
  const sim = aimCache.sim;
  const ink = TEAMS[state.turn].dark;
  const shown = sim.path.slice(0, Math.max(4, Math.floor(sim.path.length * [1, 0.72, 0.45][state.difficulty ?? 1])));
  ctx.save();
  ctx.setLineDash([2, 10]);
  ctx.lineCap = "round";
  ctx.beginPath();
  shown.forEach((p, i) => {
    const q = worldToScreen(state, p.x, p.y);
    if (i === 0) ctx.moveTo(q.x, q.y); else ctx.lineTo(q.x, q.y);
  });
  ctx.strokeStyle = ink;
  ctx.globalAlpha = 0.85;
  ctx.lineWidth = 4;
  ctx.stroke();
  ctx.globalAlpha = 1;
  ctx.setLineDash([]);
  if ((state.difficulty ?? 1) === 0) {
    const end = worldToScreen(state, sim.end.x, sim.end.y);
    ctx.beginPath();
    ctx.arc(end.x, end.y, STONE_RADIUS * end.s, 0, Math.PI * 2);
    ctx.strokeStyle = sim.live ? ink : "rgba(124,58,237,0.9)";
    ctx.lineWidth = 2.5;
    ctx.stroke();
  }
  // Name the curve on the ice; the fuller label lives in the left panel.
  // spin > 0 curls toward +wy = screen right.
  const mid = shown[Math.floor(shown.length * 0.45)] || shown[shown.length - 1];
  if (mid) {
    const q = worldToScreen(state, mid.x, mid.y);
    const label = aim.spin > 0 ? "CURL PATH — BENDS RIGHT →" : "← BENDS LEFT — CURL PATH";
    ctx.font = display(17);
    const w = ctx.measureText(label).width + 20;
    const lx = Math.max(SHEET_SCREEN.x + 8, Math.min(q.x + (aim.spin > 0 ? -w - 18 : 18),
      SHEET_SCREEN.x + SHEET_SCREEN.w - w - 8));
    const ly = Math.max(SHEET_SCREEN.y + 8, Math.min(q.y - 12, SHEET_SCREEN.y + SHEET_SCREEN.h - 36));
    skewRect(ctx, lx, ly, w, 28, 8);
    ctx.fillStyle = "rgba(8,47,73,0.92)";
    ctx.fill();
    ctx.strokeStyle = TOKENS.aurora;
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = "#ECFEFF";
    ctx.textAlign = "center";
    ctx.fillText(label, lx + w / 2, ly + 20);
    ctx.textAlign = "left";
  }
  ctx.restore();
}

// --- Characters -------------------------------------------------------------
// Cute little vector people, ~34px tall, team colours, drawn in screen space
// (upright, facing up-sheet toward the house). They stand beside the line of
// play so the stone and house stay readable in stills.

// Top-down curler (user feedback: no side-view stick figures). Read from
// above: hat + head at the front (up-sheet), broad team-jacket shoulders,
// arms reaching to their hands, hips and two slider boots trailing below.
// Poses stay readable in a still: crouch = stretched toward the stone,
// slide = one boot kicked back, sweep/jog = boots alternating, torso rock.
function drawPerson(ctx, x, y, teamIdx, opts = {}) {
  const team = TEAMS[teamIdx] || TEAMS[0];
  const now = opts.now || 0;
  const pose = opts.pose || "stand";
  const alpha = opts.alpha ?? 1;
  if (alpha <= 0.02) return;
  const moving = pose === "jog" || pose === "sweep";
  const step = moving ? Math.sin(now / 130 + (opts.phase || 0)) : 0;
  const rock = pose === "sweep" ? Math.sin(now / 46 + (opts.phase || 0)) * 0.10 : step * 0.05;
  const stretch = pose === "crouch" ? 7 : pose === "slide" ? 4 : 0;

  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(x, y);
  ctx.rotate(rock);
  // Soft contact shadow.
  ctx.fillStyle = "rgba(15,42,70,0.30)";
  ctx.beginPath();
  ctx.ellipse(2, 4, 15, 19, 0, 0, Math.PI * 2);
  ctx.fill();
  // Boots (below the hips, trailing down-screen): slider + gripper.
  const boots = pose === "slide"
    ? [[-6, 12], [8, 20]]
    : pose === "crouch"
      ? [[-9, 13], [9, 10]]
      : [[-6, 13 + step * 4], [6, 13 - step * 4]];
  for (const [bx, by] of boots) {
    ctx.strokeStyle = "#164E63"; // trouser leg, hip to boot
    ctx.lineWidth = 6;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(bx * 0.55, 4);
    ctx.lineTo(bx, by - 3);
    ctx.stroke();
    ctx.fillStyle = "#082F49";
    ctx.beginPath();
    ctx.ellipse(bx, by, 4.6, 7, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "rgba(236,254,255,0.35)"; // slider plate glint
    ctx.beginPath();
    ctx.ellipse(bx - 1, by - 2, 1.8, 3.4, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  // Jacket torso: broad shoulders tapering to hips, team colour block with
  // a darker side panel and a light chest stripe (block-layout kit design).
  const torso = ctx.createLinearGradient(-13, 0, 13, 0);
  torso.addColorStop(0, team.dark);
  torso.addColorStop(0.35, team.color);
  torso.addColorStop(0.65, team.color);
  torso.addColorStop(1, team.dark);
  ctx.beginPath();
  ctx.ellipse(0, -2 - stretch * 0.3, 13.5, 15 + stretch, 0, 0, Math.PI * 2);
  ctx.fillStyle = torso;
  ctx.fill();
  ctx.strokeStyle = team.dark;
  ctx.lineWidth = 1.6;
  ctx.stroke();
  ctx.save();
  ctx.beginPath();
  ctx.ellipse(0, -2 - stretch * 0.3, 13.5, 15 + stretch, 0, 0, Math.PI * 2);
  ctx.clip();
  ctx.fillStyle = team.light;
  ctx.fillRect(-13.5, -9 - stretch * 0.3, 27, 4.5); // chest stripe
  ctx.fillStyle = "rgba(236,254,255,0.20)";
  ctx.fillRect(-13.5, 3, 27, 3);
  ctx.restore();
  // Shoulder pads.
  for (const sx of [-11, 11]) {
    ctx.beginPath();
    ctx.arc(sx, -10 - stretch * 0.3, 6, 0, Math.PI * 2);
    ctx.fillStyle = team.color;
    ctx.fill();
    ctx.strokeStyle = team.dark;
    ctx.lineWidth = 1.3;
    ctx.stroke();
  }
  ctx.restore();

  // Arms in screen space so hands land exactly on opts targets (stone,
  // brush handle, pointing line). Sleeves are team-dark, gloves navy.
  const hands = opts.hands || [[x - 16, y + 4], [x + 16, y + 4]];
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.lineCap = "round";
  [[-11, -10], [11, -10]].forEach(([ox, oy], i) => {
    const sx = x + ox;
    const sy = y + oy - stretch * 0.3;
    const [hx, hy] = hands[i];
    ctx.strokeStyle = team.dark;
    ctx.lineWidth = 6.4;
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.quadraticCurveTo((sx + hx) / 2 + (i === 0 ? -3 : 3), (sy + hy) / 2, hx, hy);
    ctx.stroke();
    ctx.strokeStyle = team.color;
    ctx.lineWidth = 3.4;
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.quadraticCurveTo((sx + hx) / 2 + (i === 0 ? -3 : 3), (sy + hy) / 2, hx, hy);
    ctx.stroke();
    ctx.fillStyle = "#0C4A6E";
    ctx.beginPath();
    ctx.arc(hx, hy, 4, 0, Math.PI * 2);
    ctx.fill();
  });
  ctx.restore();

  // Head from above: skin ring, team cap with forward brim and button.
  ctx.save();
  ctx.globalAlpha = alpha;
  const headY = y - 15 - stretch;
  ctx.beginPath();
  ctx.arc(x, headY, 8.2, 0, Math.PI * 2);
  ctx.fillStyle = "#ffd9b3";
  ctx.fill();
  ctx.strokeStyle = "rgba(120,80,50,0.55)";
  ctx.lineWidth = 1.1;
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(x, headY - 0.8, 7.4, 0, Math.PI * 2);
  ctx.fillStyle = team.dark;
  ctx.fill();
  ctx.beginPath(); // cap brim pointing up-sheet
  ctx.ellipse(x, headY - 8.6, 6.4, 3.6, 0, 0, Math.PI * 2);
  ctx.fillStyle = team.color;
  ctx.fill();
  ctx.strokeStyle = team.dark;
  ctx.lineWidth = 1.1;
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(x, headY - 0.8, 2, 0, Math.PI * 2);
  ctx.fillStyle = team.light;
  ctx.fill();
  // Scarf ring between head and shoulders.
  ctx.beginPath();
  ctx.arc(x, headY + 6.5, 7.6, Math.PI * 0.15, Math.PI * 0.85);
  ctx.strokeStyle = team.light;
  ctx.lineWidth = 3.6;
  ctx.stroke();
  ctx.restore();
}

// One sweeper: brush head ahead of the stone, body behind the handle.
// side = -1 (screen left) / +1 (screen right) flank; shift moves both
// brushes toward the chosen sweep side.
function drawSweeper(ctx, stoneQ, teamIdx, side, shift, sweeping, now, alpha) {
  const osc = sweeping ? Math.sin(now / 46 + side * 0.9) * 13 : 0;
  const headX = stoneQ.x + side * 30 + shift + osc;
  const headY = stoneQ.y - (sweeping ? 40 : 30);
  const bodyX = stoneQ.x + side * 44 + shift * 0.6;
  const bodyY = stoneQ.y + 16;
  const team = TEAMS[teamIdx] || TEAMS[0];
  ctx.save();
  ctx.globalAlpha = alpha;
  // Handle from the sweeper's hands down to the brush head.
  ctx.strokeStyle = "#155E75";
  ctx.lineWidth = 4;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(bodyX, bodyY - 24);
  ctx.lineTo(headX, headY);
  ctx.stroke();
  // Brush head: team pad when working, plain tan when carried.
  ctx.save();
  ctx.translate(headX, headY);
  ctx.rotate(sweeping ? Math.sin(now / 46 + side * 0.9) * 0.16 : side * 0.5);
  ctx.fillStyle = "rgba(15,42,70,0.28)";
  ctx.beginPath();
  ctx.ellipse(3, 5, 16, 5, 0, 0, Math.PI * 2);
  ctx.fill();
  roundRect(ctx, -16, -5, 32, 10, 4);
  ctx.fillStyle = sweeping ? team.color : "#A5F3FC";
  ctx.fill();
  ctx.strokeStyle = "rgba(20,40,60,0.65)";
  ctx.lineWidth = 1.6;
  ctx.stroke();
  ctx.strokeStyle = "rgba(236,254,255,0.75)";
  ctx.lineWidth = 1.8;
  for (let bx = -11; bx <= 11; bx += 5.5) {
    ctx.beginPath();
    ctx.moveTo(bx, -3);
    ctx.lineTo(bx, 3);
    ctx.stroke();
  }
  ctx.restore();
  if (sweeping) {
    // Deterministic ice flecks kicked off the working head, so a still
    // frame reads as brushing even between particle spawns.
    ctx.fillStyle = "rgba(236,254,255,0.9)";
    for (let i = 0; i < 12; i++) {
      const back = 8 + ((i * 23 + Math.floor(now / 14) * 7) % 34);
      const lat = Math.sin(i * 2.39 + Math.floor(now / 42)) * 20;
      ctx.globalAlpha = alpha * Math.max(0.25, 0.95 - back / 48);
      ctx.beginPath();
      ctx.arc(headX + lat, headY + back * 0.55, 1.5 + (i % 3) * 0.6, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = alpha;
  }
  ctx.restore();
  drawPerson(ctx, bodyX, bodyY + 14, teamIdx, {
    now, alpha, pose: sweeping ? "sweep" : "jog", phase: side > 0 ? 1.6 : 0,
    hands: [[bodyX - 3, bodyY - 18], [bodyX + side * 4, bodyY - 26]],
  });
}

function drawCharacters(ctx, state, now) {
  const inSheet = (q) => q.x > SHEET_SCREEN.x - 30 && q.x < SHEET_SCREEN.x + SHEET_SCREEN.w + 30
    && q.y > SHEET_SCREEN.y - 40 && q.y < SHEET_SCREEN.y + SHEET_SCREEN.h + 40;

  // Skip beside the house (screen-left of the rings), signalling during a
  // slide, watching during the aim.
  const skipTeam = state.phase === "sliding" && state.running ? state.running.team
    : state.phase === "aim" ? state.turn : state.hammer;
  const skipQ = worldToScreen(state, HOUSE.x + 34, HOUSE.y - 212);
  if (inSheet(skipQ)) {
    const houseQ = worldToScreen(state, HOUSE.x, HOUSE.y);
    const pointing = state.phase === "sliding";
    const dx = houseQ.x - skipQ.x;
    const dy = houseQ.y - (skipQ.y - 24);
    const len = Math.hypot(dx, dy) || 1;
    // Broom held upright in the far hand.
    ctx.save();
    ctx.strokeStyle = "#155E75";
    ctx.lineWidth = 3.4;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(skipQ.x - 13, skipQ.y + 2);
    ctx.lineTo(skipQ.x - 15, skipQ.y - 34);
    ctx.stroke();
    roundRect(ctx, skipQ.x - 21, skipQ.y - 42, 12, 9, 3);
    ctx.fillStyle = TEAMS[skipTeam].color;
    ctx.fill();
    ctx.restore();
    drawPerson(ctx, skipQ.x, skipQ.y + 14, skipTeam, {
      now, pose: "stand",
      hands: [
        [skipQ.x - 13, skipQ.y - 12],
        pointing
          ? [skipQ.x + 7 + (dx / len) * 13, skipQ.y - 22 + (dy / len) * 13]
          : [skipQ.x + 12, skipQ.y - 4],
      ],
    });
  }

  if (state.phase === "aim") {
    // Deliverer crouched at the hack, hand on the waiting stone.
    const hackQ = worldToScreen(state, HACK.x, HACK.y);
    if (inSheet(hackQ)) {
      drawPerson(ctx, hackQ.x - 36, hackQ.y + 16, state.turn, {
        now, pose: "crouch",
        hands: [[hackQ.x - 48, hackQ.y + 8], [hackQ.x - 13, hackQ.y + 2]],
      });
    }
  }

  if (state.phase === "sliding" && state.running && state.running.live) {
    const stone = state.running;
    const stoneQ = worldToScreen(state, stone.x, stone.y);
    const speed = speedOf(stone);
    // Deliverer slides alongside for the first ~1.2s, then stops/fades.
    const deliverT = typeof state.deliverT === "number"
      ? state.deliverT
      : Math.max(0, (stone.x - HACK.x - 20) / 260);
    if (deliverT < 1.45 && inSheet(stoneQ)) {
      const alpha = deliverT < 1.05 ? 1 : Math.max(0, 1 - (deliverT - 1.05) / 0.4);
      drawPerson(ctx, stoneQ.x - 38, stoneQ.y + 30, stone.team, {
        now, pose: "slide", alpha,
        hands: [[stoneQ.x - 50, stoneQ.y + 18], [stoneQ.x - 24, stoneQ.y + 8]],
      });
    }
    // Two sweepers flanking ahead of the stone; they peel off as it slows
    // or reaches the house so they never cover the rings.
    if (speed > 24 && inSheet(stoneQ)) {
      let alpha = Math.min(1, (speed - 24) / 40);
      if (stone.x > HOUSE.x - 120) alpha *= Math.max(0, (HOUSE.x - 40 - stone.x) / 80);
      if (alpha > 0.03) {
        const side = state.sweepSide || 0;
        const shift = side * 24; // both brushes to the chosen side
        drawSweeper(ctx, stoneQ, stone.team, -1, shift, !!state.sweeping, now, alpha);
        drawSweeper(ctx, stoneQ, stone.team, 1, shift, !!state.sweeping, now, alpha);
        if (state.sweeping) {
          ctx.save();
          ctx.globalAlpha = alpha;
          ctx.font = display(24);
          const label = side < 0 ? "SWEEPING LEFT!" : side > 0 ? "SWEEPING RIGHT!" : "SWEEPING!";
          const w = ctx.measureText(label).width + 22;
          const lx = Math.max(SHEET_SCREEN.x + 8, Math.min(stoneQ.x - w / 2, SHEET_SCREEN.x + SHEET_SCREEN.w - w - 8));
          const ly = Math.max(SHEET_SCREEN.y + 8, stoneQ.y - 100);
          skewRect(ctx, lx, ly, w, 34, 10);
          ctx.fillStyle = TOKENS.primary;
          ctx.fill();
          ctx.strokeStyle = "#ECFEFF";
          ctx.lineWidth = 2.2;
          ctx.stroke();
          ctx.fillStyle = "#ECFEFF";
          ctx.textAlign = "center";
          ctx.fillText(label, lx + w / 2, ly + 25);
          ctx.restore();
          ctx.textAlign = "left";
        }
      }
    }
  }
}

// --- Top bar ---------------------------------------------------------------

function drawTopBar(ctx, state) {
  // Broadcast bar, frosted: deep glacial navy, ice-cyan diagonal slash
  // stripes, snow specks, huge condensed title, centre scorebug (big team
  // blocks + 62px scores), frost END block, frost hammer strip inside the
  // hammer team's block.
  const bar = ctx.createLinearGradient(0, 0, 0, 86);
  bar.addColorStop(0, "#082F49");
  bar.addColorStop(1, "#04121F");
  ctx.fillStyle = bar;
  ctx.fillRect(0, 0, VIEW.width, 86);
  ctx.save();
  ctx.beginPath(); ctx.rect(0, 0, VIEW.width, 86); ctx.clip();
  for (const bx of [-30, 1210, 1246]) { // diagonal slash stripes
    skewRect(ctx, bx, -6, 26, 98, 30);
    ctx.fillStyle = TOKENS.primary;
    ctx.fill();
  }
  skewRect(ctx, 356, -6, 14, 98, 30);
  ctx.fillStyle = "rgba(34,211,238,0.85)";
  ctx.fill();
  ctx.restore();
  drawSnowSpecks(ctx, 0, 0, VIEW.width, 82, 90, 3, 0.35);
  ctx.fillStyle = TOKENS.primary;
  ctx.fillRect(0, 82, VIEW.width, 4);
  ctx.fillStyle = TOKENS.aurora;
  ctx.fillRect(0, 86, VIEW.width, 2);

  // Title block.
  skewRect(ctx, 22, 12, 16, 56, 12);
  ctx.fillStyle = TOKENS.primary;
  ctx.fill();
  fitDisplay(ctx, "AURORA SHEET", 318, 54);
  ctx.fillStyle = "#ECFEFF";
  ctx.fillText("AURORA", 48, 54);
  const auroraW = ctx.measureText("AURORA").width;
  ctx.fillStyle = TOKENS.secondary;
  ctx.fillText("SHEET", 56 + auroraW, 54);
  ctx.fillStyle = TOKENS.aurora;
  ctx.font = font(800, 12.5);
  ctx.fillText("C U R L I N G   ·   4   E N D S", 50, 76);

  // Scorebug: [team][score][score][team] + frost END block, centred ~640.
  const bugY = 10, bugH = 64;
  let x = 392;
  const teamBlock = (i) => {
    const team = TEAMS[i];
    ctx.fillStyle = team.color;
    ctx.fillRect(x, bugY, 128, bugH);
    ctx.fillStyle = "rgba(236,254,255,0.16)";
    ctx.fillRect(x, bugY, 128, 8);
    ctx.fillStyle = "#ECFEFF";
    fitDisplay(ctx, team.name, 116, 33);
    ctx.textAlign = "center";
    ctx.fillText(team.name, x + 64, bugY + 36);
    if (state.hammer === i) { // prominent frost hammer strip
      ctx.fillStyle = TOKENS.frost;
      ctx.fillRect(x, bugY + bugH - 20, 128, 20);
      ctx.save();
      ctx.translate(x + 26, bugY + bugH - 10);
      ctx.rotate(-0.7);
      ctx.fillStyle = "#082F49";
      ctx.fillRect(-1.6, -1, 3.2, 10);
      ctx.fillRect(-5.5, -6.5, 11, 5.5);
      ctx.restore();
      ctx.fillStyle = "#082F49";
      ctx.font = display(17);
      ctx.fillText("HAMMER", x + 72, bugY + bugH - 5);
    } else {
      ctx.fillStyle = "rgba(2,20,32,0.28)";
      ctx.fillRect(x, bugY + bugH - 20, 128, 20);
    }
    ctx.textAlign = "left";
    x += 128;
  };
  const scoreBlock = (i) => {
    ctx.fillStyle = "#ECFEFF";
    ctx.fillRect(x, bugY, 62, bugH);
    ctx.fillStyle = "#082F49";
    ctx.font = display(62);
    ctx.textAlign = "center";
    ctx.fillText(String(state.score[i]), x + 31, bugY + 54);
    ctx.textAlign = "left";
    x += 62;
  };
  teamBlock(0); scoreBlock(0);
  ctx.fillStyle = TOKENS.primary;
  ctx.fillRect(x, bugY, 5, bugH);
  x += 5;
  scoreBlock(1); teamBlock(1);
  ctx.strokeStyle = "#ECFEFF";
  ctx.lineWidth = 2.4;
  ctx.strokeRect(392, bugY, x - 392, bugH);

  // END as a big frost block.
  x += 10;
  ctx.fillStyle = TOKENS.frost;
  ctx.fillRect(x, bugY, 96, bugH);
  ctx.strokeStyle = "#ECFEFF";
  ctx.strokeRect(x, bugY, 96, bugH);
  ctx.fillStyle = "#082F49";
  ctx.textAlign = "center";
  if (state.extraEnd) {
    ctx.font = display(24);
    ctx.fillText("EXTRA", x + 48, bugY + 30);
    ctx.font = display(34);
    ctx.fillText("END", x + 48, bugY + 60);
  } else {
    ctx.font = display(19);
    ctx.fillText("END", x + 48, bugY + 24);
    ctx.font = display(42);
    ctx.fillText(`${Math.min(state.end, ENDS_IN_MATCH)} / ${ENDS_IN_MATCH}`, x + 48, bugY + 60);
  }
  ctx.textAlign = "left";

  // Mode + pause button, right side.
  const mode = state.mode ?? "ai";
  ctx.textAlign = "right";
  ctx.fillStyle = "#ECFEFF";
  ctx.font = display(27);
  ctx.fillText(mode === "2p" ? "2P HOTSEAT" : "VS AI", 1162, 40);
  ctx.fillStyle = TOKENS.aurora;
  ctx.font = font(800, 13);
  ctx.fillText(mode === "2p" ? "PASS THE MOUSE" : `${["ROOKIE", "CLUB", "PRO"][state.difficulty ?? 1]} LEVEL`, 1162, 62);
  ctx.textAlign = "left";
  const pauseBox = BUTTONS.find((b) => b.id === "pause");
  drawButton(ctx, pauseBox, "❚❚ PAUSE", !!state.paused);
}

// --- Left panel --------------------------------------------------------------

function drawLeftPanel(ctx, state, now) {
  panel(ctx, 10, 94, 338, 620);
  const x = 26;
  const innerW = 306;
  // Call: 16px+ type (the same message also runs as the sheet lower-third).
  sectionLabel(ctx, "THE CALL", x, 108);
  ctx.fillStyle = TOKENS.aurora;
  ctx.font = display(18);
  ctx.textAlign = "right";
  ctx.fillText(modeLabel(state.mode ?? "ai").toUpperCase(), x + innerW, 130);
  ctx.textAlign = "left";
  ctx.fillStyle = "#ECFEFF";
  ctx.font = font(600, 16.5);
  wrapPx(ctx, state.message, innerW).slice(0, 3).forEach((line, i) => {
    ctx.fillText(line, x, 158 + i * 21);
  });

  // Scorecard: big condensed numbers, current end picked out in frost.
  sectionLabel(ctx, "SCORECARD", x, 218);
  const colC = [138, 178, 218, 258];
  const totalC = 304;
  ctx.textAlign = "center";
  for (let e = 0; e < ENDS_IN_MATCH; e++) {
    const current = e + 1 === Math.min(state.end, ENDS_IN_MATCH) && state.phase !== "matchOver";
    if (current) {
      ctx.fillStyle = TOKENS.frost;
      ctx.fillRect(colC[e] - 17, 252, 34, 26);
    }
    ctx.fillStyle = current ? "#082F49" : TOKENS.faint;
    ctx.font = display(20);
    ctx.fillText(String(e + 1), colC[e], 272);
  }
  ctx.fillStyle = TOKENS.aurora;
  fitDisplay(ctx, "TOTAL", 52, 20);
  ctx.fillText("TOTAL", totalC, 272);
  TEAMS.forEach((team, i) => {
    const ry = 284 + i * 38;
    ctx.fillStyle = team.color;
    ctx.fillRect(x, ry, 92, 32);
    ctx.fillStyle = "#ECFEFF";
    fitDisplay(ctx, team.name, 84, 22);
    ctx.textAlign = "center";
    ctx.fillText(team.name, x + 46, ry + 24);
    for (let e = 0; e < ENDS_IN_MATCH; e++) {
      const r = state.endScores[e];
      const cell = r ? (r.team === i ? String(r.points) : r.team === -1 ? "0" : "·") : "—";
      ctx.fillStyle = "#ECFEFF";
      ctx.font = display(26);
      ctx.fillText(cell, colC[e], ry + 25);
    }
    ctx.fillStyle = "rgba(236,254,255,0.14)";
    ctx.fillRect(totalC - 20, ry, 40, 32);
    ctx.fillStyle = TOKENS.aurora;
    ctx.font = display(28);
    ctx.fillText(String(state.score[i]), totalC, ry + 25);
  });
  ctx.textAlign = "left";

  // Who is playing: full-width team-colour turn banner.
  const human = isHumanControlled(state.mode ?? "ai", state.turn);
  const turnTeam = state.phase === "sliding" && state.running ? state.running.team : state.turn;
  const turnText = state.phase === "sliding" && state.running
    ? `${TEAMS[state.running.team].name} STONE RUNNING…`
    : state.phase === "aim"
      ? (state.mode ?? "ai") === "2p"
        ? `${TEAMS[state.turn].name} · PLAYER ${state.turn + 1} TO PLAY`
        : human ? "YOU TO PLAY" : "EMBER SKIP IS READING…"
      : state.phase === "matchOver" ? "MATCH COMPLETE" : "END SETTLED";
  skewRect(ctx, x, 360, innerW, 34, 12);
  ctx.fillStyle = TEAMS[turnTeam].color;
  ctx.fill();
  ctx.fillStyle = "#ECFEFF";
  fitDisplay(ctx, turnText, innerW - 24, 25);
  ctx.textAlign = "center";
  ctx.fillText(turnText, x + innerW / 2, 385);
  ctx.textAlign = "left";

  // Weight: chunky segmented broadcast meter + big percentage.
  const weight = Math.round((state.aim.power - POWER_MIN) / (POWER_MAX - POWER_MIN) * 100);
  sectionLabel(ctx, "WEIGHT", x, 404);
  ctx.fillStyle = TOKENS.aurora;
  ctx.font = display(44);
  ctx.textAlign = "right";
  ctx.fillText(`${weight}%`, x + innerW, 436);
  ctx.textAlign = "left";
  const segs = 20, segGap = 3, segW = (innerW - segGap * (segs - 1)) / segs;
  const lit = Math.round(weight / 100 * segs);
  for (let i = 0; i < segs; i++) {
    const sx = x + i * (segW + segGap);
    ctx.fillStyle = i < lit
      ? (i > 15 ? TOKENS.violet : i > 9 ? TOKENS.secondary : TOKENS.auroraDeep)
      : "rgba(236,254,255,0.16)";
    ctx.fillRect(sx, 444, segW, 24);
  }
  ctx.fillStyle = "#ECFEFF";
  ctx.font = display(26);
  ctx.fillText(weightLabel(state.aim.power).toUpperCase(), x, 488);
  ctx.fillStyle = TOKENS.faint;
  ctx.font = font(700, 12.5);
  ctx.textAlign = "right";
  ctx.fillText("wheel", x + innerW - 2, 488);
  ctx.textAlign = "left";
  // (buttons start at y=496; how-to lives in the menu + help overlay)

  const labels = {
    turn: state.aim.spin > 0 ? "TURN: IN ↻ BENDS →" : "TURN: OUT ↺ BENDS ←",
    mode: `MODE: ${modeLabel(state.mode ?? "ai").toUpperCase()}`,
    difficulty: (state.mode ?? "ai") === "2p" ? "LEVEL: — (2P)" : `LEVEL: ${["ROOKIE", "CLUB", "PRO"][state.difficulty ?? 1]}`,
    view: state.camera && state.camera.overview ? "VIEW: OVERVIEW" : "VIEW: CAMERA",
    help: "? HELP",
    mute: state.muted ? "UNMUTE" : "MUTE",
    restart: state.confirmRestartUntil > now ? "SURE?" : "RESTART",
  };
  for (const box of BUTTONS) {
    if (!(box.id in labels)) continue;
    const active = (box.id === "help" && state.showHelp)
      || (box.id === "view" && state.camera && state.camera.overview)
      || (box.id === "restart" && state.confirmRestartUntil > now)
      || (box.id === "mute" && state.muted);
    drawButton(ctx, box, labels[box.id], active);
  }
  ctx.fillStyle = TOKENS.faint;
  ctx.font = font(700, 12.5);
  ctx.textAlign = "center";
  ctx.fillText("Mouse aim · wheel weight · click delivers", x + innerW / 2, 708);
  ctx.textAlign = "left";
}

// --- Right panel: house inset, stones left, sweeping -----------------------

// Inset mapping: mini vertical sheet, hog line to back line. Scale 0.55
// shows the full sheet width and every stone from the hog line up.
const INSET = { x: 948, y: 126, w: 306, h: 272, cx: 1101, houseY: 210, k: 0.55 };
function insetPoint(wx, wy) {
  return { x: INSET.cx + (wy - HOUSE.y) * INSET.k, y: INSET.houseY - (wx - HOUSE.x) * INSET.k };
}

function drawHouseInset(ctx, state, result) {
  // Broadcast replay frame: thick frost/ice-cyan border, HOUSE CAM tag
  // with a cyan recording dot overlapping the top edge.
  ctx.save();
  roundRect(ctx, INSET.x, INSET.y, INSET.w, INSET.h, 8);
  ctx.clip();
  const ice = ctx.createLinearGradient(0, INSET.y, 0, INSET.y + INSET.h);
  ice.addColorStop(0, "#F4FEFF");
  ice.addColorStop(1, "#B9E4F2");
  ctx.fillStyle = ice;
  ctx.fillRect(INSET.x, INSET.y, INSET.w, INSET.h);
  const sheetHalf = (SHEET.height / 2) * INSET.k;
  ctx.strokeStyle = "rgba(8,47,73,0.55)";
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(INSET.cx - sheetHalf, INSET.y);
  ctx.lineTo(INSET.cx - sheetHalf, INSET.y + INSET.h);
  ctx.moveTo(INSET.cx + sheetHalf, INSET.y);
  ctx.lineTo(INSET.cx + sheetHalf, INSET.y + INSET.h);
  ctx.stroke();
  ctx.strokeStyle = "rgba(8,47,73,0.3)";
  ctx.beginPath();
  ctx.moveTo(INSET.cx, INSET.y);
  ctx.lineTo(INSET.cx, INSET.y + INSET.h);
  ctx.stroke();
  const fgzTop = insetPoint(HOUSE.x - HOUSE.radii[0], HOUSE.y).y;
  const hogY = insetPoint(HOG_LINE_X, HOUSE.y).y;
  ctx.fillStyle = "rgba(34,211,238,0.22)";
  ctx.fillRect(INSET.cx - sheetHalf, fgzTop, sheetHalf * 2, hogY - fgzTop);
  ctx.fillStyle = TOKENS.primary;
  ctx.fillRect(INSET.cx - sheetHalf, hogY - 2.5, sheetHalf * 2, 5);
  ctx.fillRect(INSET.cx - sheetHalf, insetPoint(BACK_LINE_X, HOUSE.y).y - 2, sheetHalf * 2, 4);
  ctx.fillStyle = "rgba(8,47,73,0.85)";
  ctx.font = display(15);
  ctx.fillText("HOG", INSET.cx - sheetHalf + 7, hogY - 8);
  ctx.fillText("FGZ", INSET.cx - sheetHalf + 7, (fgzTop + hogY) / 2 + 5);
  const ringColors = ["#075985", "#ECFEFF", "#0891B2", "#ECFEFF"];
  HOUSE.radii.forEach((radius, i) => {
    ctx.beginPath();
    ctx.arc(INSET.cx, INSET.houseY, radius * INSET.k, 0, Math.PI * 2);
    ctx.fillStyle = ringColors[i];
    ctx.fill();
    ctx.strokeStyle = "rgba(20,30,50,0.4)";
    ctx.lineWidth = 1.4;
    ctx.stroke();
  });
  ctx.beginPath();
  ctx.arc(INSET.cx, INSET.houseY, 3.4, 0, Math.PI * 2);
  ctx.fillStyle = TOKENS.auroraDeep;
  ctx.fill();
  ctx.strokeStyle = "rgba(30,64,175,0.5)";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(INSET.cx - sheetHalf, INSET.houseY);
  ctx.lineTo(INSET.cx + sheetHalf, INSET.houseY);
  ctx.stroke();

  // All live stones; stones below the inset get an edge marker so every
  // live stone is accounted for.
  const countingIndex = new Map(result.counting.map((entry, i) => [entry.stone, i]));
  for (const stone of state.stones) {
    if (!stone.live) continue;
    const q = insetPoint(stone.x, stone.y);
    const r = Math.max(5.5, STONE_RADIUS * INSET.k);
    if (q.y > INSET.y + INSET.h - 6) {
      const ex = Math.max(INSET.x + 12, Math.min(q.x, INSET.x + INSET.w - 12));
      ctx.beginPath();
      ctx.moveTo(ex, INSET.y + INSET.h - 4);
      ctx.lineTo(ex - 8, INSET.y + INSET.h - 18);
      ctx.lineTo(ex + 8, INSET.y + INSET.h - 18);
      ctx.closePath();
      ctx.fillStyle = TEAMS[stone.team].color;
      ctx.fill();
      ctx.strokeStyle = "rgba(8,47,73,0.7)";
      ctx.lineWidth = 1.4;
      ctx.stroke();
      continue;
    }
    ctx.beginPath();
    ctx.arc(q.x, q.y + 2, r, 0, Math.PI * 2);
    ctx.fillStyle = "rgba(15,25,40,0.28)";
    ctx.fill();
    ctx.beginPath();
    ctx.arc(q.x, q.y, r, 0, Math.PI * 2);
    ctx.fillStyle = TEAMS[stone.team].color;
    ctx.fill();
    ctx.strokeStyle = "rgba(8,47,73,0.75)";
    ctx.lineWidth = 1.6;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(q.x, q.y, r * 0.45, 0, Math.PI * 2);
    ctx.fillStyle = TEAMS[stone.team].light;
    ctx.fill();
    if (countingIndex.has(stone)) {
      drawCountingBadge(ctx, q.x + r * 0.85, q.y - r * 0.85, countingIndex.get(stone) + 1, 9);
    }
  }
  ctx.restore();
  // Thick broadcast frame + tag.
  roundRect(ctx, INSET.x - 3, INSET.y - 3, INSET.w + 6, INSET.h + 6, 10);
  ctx.strokeStyle = "#ECFEFF";
  ctx.lineWidth = 5;
  ctx.stroke();
  roundRect(ctx, INSET.x + 2, INSET.y + 2, INSET.w - 4, INSET.h - 4, 7);
  ctx.strokeStyle = TOKENS.primary;
  ctx.lineWidth = 3;
  ctx.stroke();
  skewRect(ctx, INSET.x - 2, INSET.y - 17, 188, 34, 10);
  ctx.fillStyle = "rgba(8,47,73,0.95)";
  ctx.fill();
  ctx.strokeStyle = "#ECFEFF";
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(INSET.x + 22, INSET.y, 7, 0, Math.PI * 2);
  ctx.fillStyle = TOKENS.secondary;
  ctx.fill();
  ctx.fillStyle = "#ECFEFF";
  fitDisplay(ctx, "HOUSE CAM", 138, 23);
  ctx.fillText("HOUSE CAM", INSET.x + 38, INSET.y + 8);
  ctx.fillStyle = TOKENS.faint;
  ctx.font = font(800, 12);
  ctx.textAlign = "right";
  ctx.fillText("hog ↓ · back ↑", INSET.x + INSET.w, INSET.y - 24);
  ctx.textAlign = "left";

  // Lying pill: big frost block when a side is counting.
  const pillY = INSET.y + INSET.h + 12;
  skewRect(ctx, INSET.x, pillY, INSET.w, 42, 12);
  ctx.fillStyle = result.team >= 0 ? TOKENS.frost : "rgba(236,254,255,0.14)";
  ctx.fill();
  ctx.strokeStyle = result.team >= 0 ? "#ECFEFF" : "rgba(236,254,255,0.35)";
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.textAlign = "center";
  if (result.team >= 0) {
    const metres = (result.counting[0].dist / 95).toFixed(2);
    ctx.fillStyle = "#082F49";
    const lyingText = `${TEAMS[result.team].name} LYING ${result.points} · ${metres} M`;
    fitDisplay(ctx, lyingText, INSET.w - 28, 27);
    ctx.fillText(lyingText, INSET.cx, pillY + 30);
  } else {
    ctx.fillStyle = TOKENS.muted;
    fitDisplay(ctx, "NO STONE IN THE HOUSE YET", INSET.w - 28, 23);
    ctx.fillText("NO STONE IN THE HOUSE YET", INSET.cx, pillY + 29);
  }
  ctx.textAlign = "left";
}

function drawRightPanel(ctx, state, result) {
  panel(ctx, 932, 94, 338, 620, TOKENS.auroraDeep);
  drawHouseInset(ctx, state, result);

  // Remaining stones, as chunky pips.
  sectionLabel(ctx, "STONES LEFT", INSET.x, 464);
  TEAMS.forEach((team, i) => {
    const thrownByTeam = state.stones.filter((s) => s.team === i).length;
    const remaining = 8 - Math.min(8, thrownByTeam);
    const ry = 516 + i * 30;
    ctx.fillStyle = team.color;
    ctx.fillRect(INSET.x, ry - 13, 74, 26);
    ctx.fillStyle = "#ECFEFF";
    fitDisplay(ctx, team.name, 66, 19);
    ctx.textAlign = "center";
    ctx.fillText(team.name, INSET.x + 37, ry + 7);
    ctx.textAlign = "left";
    for (let sIdx = 0; sIdx < 8; sIdx++) {
      ctx.beginPath();
      ctx.arc(1046 + sIdx * 25, ry, 10, 0, Math.PI * 2);
      ctx.fillStyle = sIdx < remaining ? team.color : "rgba(236,254,255,0.16)";
      ctx.fill();
      ctx.strokeStyle = "rgba(236,254,255,0.4)";
      ctx.lineWidth = 1.2;
      ctx.stroke();
      if (sIdx < remaining) {
        ctx.beginPath();
        ctx.arc(1046 + sIdx * 25, ry, 4, 0, Math.PI * 2);
        ctx.fillStyle = team.light;
        ctx.fill();
      }
    }
  });

  // Sweep side indicator above the extra-large ice-cyan sweep buttons.
  const side = state.sweepSide || 0;
  const sweeping = !!state.sweeping && state.phase === "sliding";
  const sideText = !sweeping ? "SWEEP SIDE" : side < 0 ? "SWEEPING ◀ LEFT" : side > 0 ? "SWEEPING RIGHT ▶" : "SWEEPING · CENTRE";
  ctx.fillStyle = sweeping ? TOKENS.aurora : "#ECFEFF";
  ctx.font = display(22);
  ctx.fillText(sideText, INSET.x, 616 - 34);
  [["L", -1], ["C", 0], ["R", 1]].forEach(([label, value], i) => {
    const sx = 1136 + i * 40;
    const on = sweeping && side === value;
    skewRect(ctx, sx, 556, 36, 26, 6);
    ctx.fillStyle = on ? TOKENS.frost : "rgba(236,254,255,0.14)";
    ctx.fill();
    ctx.strokeStyle = on ? "#ECFEFF" : "rgba(236,254,255,0.35)";
    ctx.lineWidth = 1.6;
    ctx.stroke();
    ctx.fillStyle = on ? "#082F49" : TOKENS.faint;
    ctx.font = display(19);
    ctx.textAlign = "center";
    ctx.fillText(label, sx + 18, 578);
    ctx.textAlign = "left";
  });

  const sweepLabels = {
    sweepL: "◀ SWEEP\nLEFT · Q",
    sweep: "SWEEP\nHOLD SPACE",
    sweepR: "SWEEP ▶\nRIGHT · E",
  };
  for (const box of BUTTONS) {
    if (!(box.id in sweepLabels)) continue;
    const active = sweeping && ((box.id === "sweep" && side === 0)
      || (box.id === "sweepL" && side < 0) || (box.id === "sweepR" && side > 0));
    drawButton(ctx, box, sweepLabels[box.id], active, { sweep: true });
  }
  ctx.fillStyle = TOKENS.faint;
  ctx.font = font(700, 12.5);
  ctx.textAlign = "center";
  ctx.fillText("Hold: farther + straighter · side drifts it", INSET.cx, 682);
  ctx.fillText(state.camera && state.camera.overview
    ? "Overview — whole sheet (V camera)"
    : "Camera pinned on aim (V overview)", INSET.cx, 702);
  ctx.textAlign = "left";
}

// Broadcast lower-third: the call as an ice-cyan-slashed frosted bar.
function drawLowerThird(ctx, state) {
  if (!state.message || state.banner) return;
  const x = SHEET_SCREEN.x + 10, w = SHEET_SCREEN.w - 20, h = 42;
  const y = SHEET_SCREEN.y + SHEET_SCREEN.h - h - 8;
  ctx.save();
  ctx.shadowColor = "rgba(2,20,32,0.55)";
  ctx.shadowBlur = 14;
  ctx.shadowOffsetY = 4;
  ctx.fillStyle = "rgba(8,47,73,0.92)";
  ctx.fillRect(x, y, w, h);
  ctx.restore();
  ctx.fillStyle = TOKENS.aurora;
  ctx.fillRect(x, y, w, 3);
  skewRect(ctx, x, y, 96, h, 14);
  ctx.fillStyle = TOKENS.primary;
  ctx.fill();
  ctx.fillStyle = "#ECFEFF";
  ctx.font = display(24);
  ctx.textAlign = "center";
  ctx.fillText("CALL", x + 48, y + 30);
  ctx.textAlign = "left";
  let text = String(state.message).toUpperCase();
  let size = 25;
  ctx.font = display(size);
  while (ctx.measureText(text).width > w - 122 && size > 16) {
    size -= 1;
    ctx.font = display(size);
  }
  while (ctx.measureText(text).width > w - 122 && text.length > 8) {
    text = text.slice(0, -2).trimEnd() + "…";
  }
  ctx.fillStyle = "#ECFEFF";
  ctx.fillText(text, x + 110, y + h / 2 + size * 0.36);
}

// --- Banner + help -----------------------------------------------------------

function drawBanner(ctx, state) {
  if (!state.banner) return;
  if (state.showGameOverMenu && state.phase === "matchOver") return; // menu instead
  // Broadcast result block over the lower sheet; house + inset stay visible.
  ctx.save();
  ctx.shadowColor = "rgba(2,20,32,0.6)";
  ctx.shadowBlur = 22;
  ctx.shadowOffsetY = 8;
  roundRect(ctx, 386, 430, 508, 156, 12);
  ctx.fillStyle = "rgba(8,47,73,0.94)";
  ctx.fill();
  ctx.restore();
  ctx.fillStyle = TOKENS.primary;
  ctx.fillRect(386, 430, 508, 8);
  ctx.fillStyle = TOKENS.aurora;
  ctx.fillRect(386, 438, 508, 3);
  roundRect(ctx, 386, 430, 508, 156, 12);
  ctx.strokeStyle = "#ECFEFF";
  ctx.lineWidth = 2.2;
  ctx.stroke();
  drawFrostCrystal(ctx, 390, 444, 40, 1, 1, 0.4);
  drawFrostCrystal(ctx, 890, 582, 44, -1, -1, 0.36);
  ctx.textAlign = "center";
  ctx.fillStyle = "#ECFEFF";
  fitDisplay(ctx, state.banner.title.toUpperCase(), 472, 48);
  ctx.fillText(state.banner.title.toUpperCase(), 640, 494);
  ctx.fillStyle = TOKENS.aurora;
  fitDisplay(ctx, state.banner.sub.toUpperCase(), 472, 29);
  ctx.fillText(state.banner.sub.toUpperCase(), 640, 538);
  ctx.font = font(700, 14.5);
  ctx.fillStyle = TOKENS.muted;
  ctx.fillText(state.banner.hint, 640, 568);
  ctx.restore();
  ctx.textAlign = "left";
}

function drawHelp(ctx, state) {
  if (!state.showHelp) return;
  ctx.save();
  ctx.fillStyle = "rgba(4,18,31,0.72)";
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  const x = 190, y = 62, w = 900, h = 596;
  panel(ctx, x, y, w, h);
  skewRect(ctx, x + 30, y + 26, 16, 52, 10);
  ctx.fillStyle = TOKENS.primary;
  ctx.fill();
  ctx.fillStyle = "#ECFEFF";
  ctx.font = display(52);
  ctx.fillText("HOW TO PLAY", x + 60, y + 68);
  ctx.fillStyle = TOKENS.aurora;
  ctx.font = font(800, 15);
  ctx.fillText("VERTICAL SHEET: HOUSE AT THE TOP, HACK AT THE BOTTOM · 4 ENDS · 8 STONES EACH", x + 62, y + 94);
  const rows = [
    ["AIM", "mouse sets the line up the sheet · wheel or ↑↓ sets the weight"],
    ["CURL PATH", "the dotted line predicts the bend — A / D flips the spin"],
    ["DELIVER", "click or Space (touch: drag to aim, double-tap)"],
    ["CAMERA", "pinned while you aim, follows the stone · V toggles overview"],
    ["SWEEP!", "HOLD Space or a SWEEP button while the stone slides"],
    ["SIDE SWEEP", "Q brushes the left side, E the right — it drifts that way"],
    ["", "brushing carries it farther and holds it straighter;"],
    ["", "release the brush and it bites and curls. Timing is the skill."],
    ["SCORING", "only the closest side scores, one per stone beating theirs"],
    ["RULES", "hammer throws last · short of the hog line is removed ·"],
    ["", "early guards are protected (free guard zone) · tie = extra end"],
    ["MENUS", "Esc / P pauses · arrows + Enter navigate · quit to menu anytime"],
    ["KEYS", "1/2/3 difficulty (vs AI) · M mute · R restart (twice) · ? help"],
  ];
  rows.forEach(([key, text], ri) => {
    const ry = y + 138 + ri * 32;
    if (key) {
      ctx.fillStyle = TOKENS.aurora;
      ctx.font = display(22);
      ctx.fillText(key, x + 36, ry);
    }
    ctx.fillStyle = "#ECFEFF";
    ctx.font = font(600, 16);
    ctx.fillText(text, x + 210, ry - 2);
  });
  ctx.fillStyle = TOKENS.aurora;
  ctx.font = display(24);
  ctx.textAlign = "center";
  ctx.fillText("CLICK ANYWHERE OR PRESS ESC TO CLOSE — GOOD CURLING!", x + w / 2, y + h - 26);
  ctx.restore();
  ctx.textAlign = "left";
}

// --- Menus -------------------------------------------------------------------
// One source of truth for overlay buttons: render draws them, main.js
// hit-tests the same boxes (mouse/touch) and drives keyboard focus.
// Scenes bypass all of this: staged states carry screen:"game" and no
// showGameOverMenu/showEndMenu flags, so screenshots stay clean gameplay.
export function overlayButtons(state) {
  const col = (items, cx, y0, w, h = 56, gap = 12) =>
    items.map(([id, label], i) => ({ id, label, x: cx - w / 2, y: y0 + i * (h + gap), w, h }));
  if (state.screen === "menu") {
    return col([
      ["play-ai", "PLAY VS AI"],
      ["play-2p", "2P HOTSEAT"],
      ["difficulty", `LEVEL: ${["ROOKIE", "CLUB", "PRO"][state.difficulty ?? 1]}   ◀ ▶`],
      ["help", "HOW TO PLAY"],
      ["mute", state.muted ? "SOUND: OFF" : "SOUND: ON"],
    ], 640, 356, 520, 54, 10);
  }
  if (state.paused) {
    return col([
      ["resume", "RESUME"],
      ["restart", "RESTART MATCH"],
      ["help", "HOW TO PLAY"],
      ["quit", "QUIT TO MENU"],
    ], 640, 300, 440, 56, 12);
  }
  if (state.showGameOverMenu && state.phase === "matchOver") {
    return col([
      ["rematch", "REMATCH"],
      ["quit", "QUIT TO MENU"],
    ], 640, 462, 440, 58, 12);
  }
  if (state.showEndMenu && state.phase === "endBreak") {
    return [
      { id: "continue", label: "CONTINUE ▶", x: 386, y: 600, w: 248, h: 52 },
      { id: "quit", label: "QUIT TO MENU", x: 646, y: 600, w: 248, h: 52 },
    ];
  }
  return [];
}

function drawMenuButtons(ctx, state, buttons) {
  const focus = ((state.menuFocus || 0) % buttons.length + buttons.length) % buttons.length;
  buttons.forEach((box, i) => {
    const focused = i === focus;
    if (focused) { // ice-cyan focus halo + arrow, visible at thumbnail size
      roundRect(ctx, box.x - 7, box.y - 7, box.w + 14, box.h + 14, 12);
      ctx.strokeStyle = TOKENS.secondary;
      ctx.lineWidth = 4;
      ctx.stroke();
      ctx.fillStyle = TOKENS.secondary;
      ctx.font = display(34);
      ctx.fillText("▶", box.x - 44, box.y + box.h / 2 + 12);
    }
    drawButton(ctx, box, "", focused);
    // Bigger menu type than HUD buttons.
    ctx.fillStyle = "#ECFEFF";
    fitDisplay(ctx, box.label, box.w - 36, 30);
    ctx.textAlign = "center";
    ctx.fillText(box.label, box.x + box.w / 2, box.y + box.h / 2 + 11);
    ctx.textAlign = "left";
  });
}

function drawTitleMenu(ctx, state, now) {
  drawBackdrop(ctx, now);
  // House rings looming behind the title, right side.
  const hx = 1072, hy = 196;
  const ringColors = ["rgba(7,89,133,0.9)", "rgba(236,254,255,0.92)",
    "rgba(8,145,178,0.92)", "rgba(236,254,255,0.95)"];
  [148, 108, 64, 27].forEach((r, i) => {
    ctx.beginPath();
    ctx.arc(hx, hy, r, 0, Math.PI * 2);
    ctx.fillStyle = ringColors[i];
    ctx.fill();
  });
  ctx.beginPath(); ctx.arc(hx, hy, 7, 0, Math.PI * 2);
  ctx.fillStyle = TOKENS.auroraDeep; ctx.fill();
  drawStoneAt(ctx, hx - 42, hy + 30, 21, 0, 0.8, true, now);
  drawStoneAt(ctx, hx + 58, hy - 44, 21, 1, 2.2, false, now);
  drawStoneAt(ctx, 196, 560, 24, 1, 1.4, false, now);
  drawStoneAt(ctx, 1088, 586, 24, 0, 2.8, false, now);

  // Giant broadcast title.
  ctx.textAlign = "center";
  const title = "AURORA SHEET";
  fitDisplay(ctx, title, 880, 118);
  const titleW = ctx.measureText(title).width;
  skewRect(ctx, 640 - titleW / 2 - 44, 66, 22, 104, 20);
  ctx.fillStyle = TOKENS.primary;
  ctx.fill();
  ctx.save();
  ctx.shadowColor = "rgba(34,211,238,0.55)";
  ctx.shadowBlur = 26;
  ctx.fillStyle = TOKENS.frost;
  ctx.fillText(title, 652, 162);
  ctx.restore();
  ctx.fillStyle = TOKENS.aurora;
  ctx.font = font(800, 17);
  ctx.fillText("C U R L I N G   ·   4   E N D S   ·   HAMMER TAKES THE LAST STONE", 640, 196);
  ctx.textAlign = "left";

  // Team strip: AURORA vs EMBER.
  const stripY = 222, stripH = 62;
  ctx.fillStyle = TEAMS[0].color;
  ctx.fillRect(380, stripY, 228, stripH);
  ctx.fillStyle = "#04121F";
  ctx.fillRect(608, stripY, 64, stripH);
  ctx.fillStyle = TEAMS[1].color;
  ctx.fillRect(672, stripY, 228, stripH);
  ctx.strokeStyle = "#ECFEFF";
  ctx.lineWidth = 2.4;
  ctx.strokeRect(380, stripY, 520, stripH);
  ctx.textAlign = "center";
  ctx.fillStyle = "#ECFEFF";
  fitDisplay(ctx, "AURORA", 200, 38);
  ctx.fillText("AURORA", 494, stripY + 43);
  ctx.fillText("EMBER", 786, stripY + 43);
  ctx.fillStyle = TOKENS.secondary;
  ctx.font = display(30);
  ctx.fillText("VS", 640, stripY + 42);
  ctx.fillStyle = TOKENS.muted;
  ctx.font = font(700, 14.5);
  ctx.fillText("Draw to the button, guard the house, sweep it home.", 640, 318);
  ctx.textAlign = "left";

  drawMenuButtons(ctx, state, overlayButtons(state));
  ctx.fillStyle = TOKENS.faint;
  ctx.font = font(700, 13.5);
  ctx.textAlign = "center";
  ctx.fillText("↑↓ select · Enter confirm · ◀▶ change level · mouse / touch works too", 640, 700);
  ctx.textAlign = "left";
}

function drawPauseMenu(ctx, state) {
  ctx.fillStyle = "rgba(4,18,31,0.68)";
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  panel(ctx, 390, 124, 500, 472);
  ctx.textAlign = "center";
  ctx.fillStyle = "#ECFEFF";
  ctx.font = display(72);
  ctx.fillText("PAUSED", 640, 222);
  ctx.fillStyle = TOKENS.aurora;
  ctx.font = font(800, 14);
  ctx.fillText(`AURORA ${state.score[0]} : ${state.score[1]} EMBER · END ${Math.min(state.end, ENDS_IN_MATCH)} / ${ENDS_IN_MATCH}`, 640, 252);
  ctx.textAlign = "left";
  drawMenuButtons(ctx, state, overlayButtons(state));
}

function drawGameOverMenu(ctx, state) {
  ctx.fillStyle = "rgba(4,18,31,0.62)";
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  panel(ctx, 340, 142, 600, 460);
  const winner = state.score[0] > state.score[1] ? 0 : 1;
  ctx.textAlign = "center";
  ctx.fillStyle = TOKENS.aurora;
  ctx.font = font(800, 15);
  ctx.fillText("FULL TIME", 640, 196);
  ctx.fillStyle = "#ECFEFF";
  ctx.font = display(68);
  const title = state.banner ? state.banner.title.toUpperCase() : `${TEAMS[winner].name} WINS`;
  wrapPx(ctx, title, 540).slice(0, 2).forEach((line, li) => {
    ctx.fillText(line, 640, 256 + li * 62);
  });
  // Final scorebug.
  const bugY = 344;
  ctx.fillStyle = TEAMS[0].color; ctx.fillRect(452, bugY, 118, 58);
  ctx.fillStyle = "#ECFEFF"; ctx.fillRect(570, bugY, 58, 58);
  ctx.fillStyle = TOKENS.primary; ctx.fillRect(628, bugY, 5, 58);
  ctx.fillStyle = "#ECFEFF"; ctx.fillRect(633, bugY, 58, 58);
  ctx.fillStyle = TEAMS[1].color; ctx.fillRect(691, bugY, 118, 58);
  ctx.strokeStyle = "#ECFEFF"; ctx.lineWidth = 2.2;
  ctx.strokeRect(452, bugY, 357, 58);
  ctx.fillStyle = "#ECFEFF";
  fitDisplay(ctx, "AURORA", 108, 30);
  ctx.fillText("AURORA", 511, bugY + 39);
  ctx.fillText("EMBER", 750, bugY + 39);
  ctx.fillStyle = "#082F49";
  ctx.font = display(54);
  ctx.fillText(String(state.score[0]), 599, bugY + 47);
  ctx.fillText(String(state.score[1]), 662, bugY + 47);
  ctx.fillStyle = TOKENS.muted;
  ctx.font = font(700, 14.5);
  ctx.fillText(state.message || "", 640, 434);
  ctx.textAlign = "left";
  drawMenuButtons(ctx, state, overlayButtons(state));
}

// --- Main render -------------------------------------------------------------

export function render(ctx, state, now) {
  const time = typeof now === "number" ? now : (state.now || 0);
  state.now = time;
  if (state.screen === "menu") {
    drawTitleMenu(ctx, state, time);
    drawHelp(ctx, state);
    return;
  }
  const view = viewOf(state);
  const result = scoreEnd(state.stones);

  drawBackdrop(ctx, time);
  drawSheetBase(ctx, state, view);

  // Everything on the ice is clipped to the centre sheet column.
  ctx.save();
  roundRect(ctx, SHEET_SCREEN.x, SHEET_SCREEN.y, SHEET_SCREEN.w, SHEET_SCREEN.h, 14);
  ctx.clip();
  for (const stone of state.stones) {
    if (stone === state.running) drawTrail(ctx, state, stone, 1);
    else if (stone.trailFade > 0) drawTrail(ctx, state, stone, stone.trailFade * 0.5);
  }
  if (state.phase === "aim" && isHumanControlled(state.mode ?? "ai", state.turn)) {
    drawAimGuide(ctx, state);
  }
  for (const stone of state.stones) {
    if (!stone.live) continue;
    const q = worldToScreen(state, stone.x, stone.y);
    drawStoneAt(ctx, q.x, q.y, STONE_RADIUS * q.s, stone.team, stone.angle,
      stone === state.countingStone, time);
  }
  if (state.phase === "aim") {
    // Waiting stone at the hack, plain — the aurora ring means shot stone only.
    const q = worldToScreen(state, HACK.x, HACK.y);
    drawStoneAt(ctx, q.x, q.y, STONE_RADIUS * q.s, state.turn,
      state.aim.spin * 0.7, false, time);
  }
  drawParticles(ctx, state);
  drawCharacters(ctx, state, time);
  // Number badges on every counting stone, above characters.
  result.counting.forEach((entry, i) => {
    const q = worldToScreen(state, entry.stone.x, entry.stone.y);
    const r = STONE_RADIUS * q.s;
    drawCountingBadge(ctx, q.x + r * 0.85, q.y - r * 0.85, i + 1, 11);
  });
  ctx.restore();

  drawEdgeChips(ctx, state, view);
  drawLowerThird(ctx, state);
  drawTopBar(ctx, state);
  drawLeftPanel(ctx, state, time);
  drawRightPanel(ctx, state, result);
  drawBanner(ctx, state);
  if (state.showEndMenu && state.phase === "endBreak" && !state.paused) {
    drawMenuButtons(ctx, state, overlayButtons(state));
  }
  if (state.showGameOverMenu && state.phase === "matchOver") drawGameOverMenu(ctx, state);
  if (state.paused) drawPauseMenu(ctx, state);
  drawHelp(ctx, state);
}
