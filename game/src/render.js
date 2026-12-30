// All drawing for the vertical remake: house at the TOP of the screen, hack
// at the bottom, camera following the stone up the sheet.
//
// World coordinates are UNCHANGED from the physics (see config.js):
//   world x = along the sheet (hack 150, hog 560, house 895, back 1031)
//   world y = across the sheet (118..638, centre 378)
// The render transform rotates that into a vertical screen sheet:
//   screenX = 640 + (wy - 378) * s
//   screenY = 384 - (wx - camX) * s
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
export const SHEET_SCREEN = { x: 360, y: 64, w: 560, h: 640, width: 560, height: 640 };
export const PANEL_X = 16; // left panel x (kept for older importers)

const CAMERA_SCALE = 0.82;
const OVERVIEW_SCALE = 0.60;
const OVERVIEW_CAM_X = 570;

// Clickable controls in the left/right panels; main.js hit-tests the same
// boxes. Nothing overlaps the centre sheet (x 360..920). Sweep controls are
// the three big buttons at the bottom of the right panel. `label` is the
// static caption; the draw code substitutes live text (turn/mode/…) where
// the state changes it.
export const BUTTONS = [
  { id: "turn", x: 32, y: 524, w: 252, h: 32, label: "Turn: in-turn ↻" },
  { id: "mode", x: 32, y: 562, w: 122, h: 32, label: "Mode: vs AI" },
  { id: "difficulty", x: 162, y: 562, w: 122, h: 32, label: "Level: Club" },
  { id: "view", x: 32, y: 600, w: 122, h: 32, label: "View: Camera" },
  { id: "help", x: 162, y: 600, w: 122, h: 32, label: "? Help" },
  { id: "mute", x: 32, y: 638, w: 122, h: 32, label: "Mute" },
  { id: "restart", x: 162, y: 638, w: 122, h: 32, label: "Restart" },
  { id: "sweepL", x: 956, y: 548, w: 92, h: 64, label: "◀ SWEEP\nLEFT (Q)" },
  { id: "sweep", x: 1056, y: 548, w: 92, h: 64, label: "SWEEP\nHold SPACE" },
  { id: "sweepR", x: 1156, y: 548, w: 92, h: 64, label: "SWEEP ▶\nRIGHT (E)" },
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
    else if (state && (state.phase === "endBreak" || state.phase === "matchOver")) camX = 820;
    else camX = 522;
  }
  return { s: CAMERA_SCALE, camX: Math.max(100, Math.min(1050, camX)), overview: false };
}

export function worldToScreen(state, wx, wy) {
  const { s, camX } = viewOf(state);
  return { x: 640 + (wy - HOUSE.y) * s, y: 384 - (wx - camX) * s, s };
}

export function screenToWorld(state, p) {
  const { s, camX } = viewOf(state);
  return { x: camX + (384 - p.y) / s, y: HOUSE.y + (p.x - 640) / s, s };
}

// Mouse aim: pointer (screen) -> world aim angle from the hack, clamped to
// the same ±0.16 rad cone the old horizontal aim used.
export function screenAimAngle(state, p) {
  const w = screenToWorld(state, p);
  const angle = Math.atan2(w.y - HACK.y, Math.max(60, w.x - HACK.x));
  return Math.max(-0.16, Math.min(0.16, angle));
}

// --- Small drawing helpers ------------------------------------------------

const FONT = "'Segoe UI', sans-serif";
function font(weight, size) { return `${weight} ${size}px ${FONT}`; }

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

function panel(ctx, x, y, w, h) {
  roundRect(ctx, x, y, w, h, 18);
  ctx.fillStyle = "rgba(6,24,43,0.88)";
  ctx.fill();
  ctx.strokeStyle = "rgba(120,210,240,0.35)";
  ctx.lineWidth = 1.5;
  ctx.stroke();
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

function drawButton(ctx, box, label, active) {
  roundRect(ctx, box.x, box.y, box.w, box.h, 10);
  ctx.fillStyle = active ? "rgba(25,194,166,0.38)" : "rgba(30,70,105,0.55)";
  ctx.fill();
  ctx.strokeStyle = active ? "#19c2a6" : "rgba(120,210,240,0.45)";
  ctx.lineWidth = active ? 2 : 1.4;
  ctx.stroke();
  ctx.fillStyle = "#e8f7ff";
  ctx.textAlign = "center";
  const lines = String(label).split("\n");
  if (lines.length > 1) {
    ctx.font = font(800, 15);
    ctx.fillText(lines[0], box.x + box.w / 2, box.y + box.h / 2 - 2);
    ctx.font = font(700, 12);
    ctx.fillStyle = "#bfe9ff";
    ctx.fillText(lines[1], box.x + box.w / 2, box.y + box.h / 2 + 16);
  } else {
    ctx.font = font(700, 13);
    ctx.fillText(label, box.x + box.w / 2, box.y + box.h / 2 + 4.5);
  }
  ctx.textAlign = "left";
}

// Gold hammer badge: readable even in a thumbnail.
function drawHammerBadge(ctx, x, y) {
  roundRect(ctx, x, y - 12, 88, 24, 12);
  ctx.fillStyle = "#ffd166";
  ctx.fill();
  ctx.fillStyle = "#5c4300";
  ctx.font = font(800, 11);
  ctx.fillText("HAMMER", x + 23, y + 4);
  ctx.save();
  ctx.translate(x + 12, y - 3);
  ctx.rotate(-0.7);
  ctx.fillStyle = "#5c4300";
  ctx.fillRect(-1.5, 0, 3, 10);
  ctx.fillRect(-5, -4, 10, 5);
  ctx.restore();
  return 88;
}

// --- Backdrop -------------------------------------------------------------

function drawBackdrop(ctx, now) {
  const sky = ctx.createLinearGradient(0, 0, 0, VIEW.height);
  sky.addColorStop(0, "#06182b");
  sky.addColorStop(0.55, "#0a2438");
  sky.addColorStop(1, "#07131f");
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  // Aurora ribbons drifting over the rink.
  for (let band = 0; band < 3; band++) {
    ctx.beginPath();
    for (let x = 0; x <= VIEW.width; x += 16) {
      const y = 20 + band * 18 + Math.sin(x / 190 + now / 2600 + band * 1.7) * 13
        + Math.sin(x / 57 - now / 1700) * 4;
      if (x === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.strokeStyle = ["rgba(46,255,190,0.18)", "rgba(80,200,255,0.14)", "rgba(190,120,255,0.10)"][band];
    ctx.lineWidth = 18 - band * 4;
    ctx.lineCap = "round";
    ctx.stroke();
  }
  ctx.fillStyle = "rgba(255,255,255,0.75)";
  for (let i = 0; i < 70; i++) {
    const x = (i * 173) % VIEW.width;
    const y = (i * 89) % 90;
    ctx.globalAlpha = 0.2 + ((i * 13) % 10) / 20;
    ctx.fillRect(x, y, 1.6, 1.6);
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
  const iceTop = 384 - (SHEET.x + SHEET.width - camX) * s;
  const iceBottom = 384 - (SHEET.x - camX) * s;
  const W = (wx, wy) => ({ x: 640 + (wy - HOUSE.y) * s, y: 384 - (wx - camX) * s });

  // Boards / stands filling the centre column around the ice strip.
  ctx.save();
  roundRect(ctx, SHEET_SCREEN.x, SHEET_SCREEN.y, SHEET_SCREEN.w, SHEET_SCREEN.h, 22);
  ctx.clip();
  const board = ctx.createLinearGradient(SHEET_SCREEN.x, 0, SHEET_SCREEN.x + SHEET_SCREEN.w, 0);
  board.addColorStop(0, "#123650");
  board.addColorStop(0.5, "#1d4c6e");
  board.addColorStop(1, "#123650");
  ctx.fillStyle = board;
  ctx.fillRect(SHEET_SCREEN.x, SHEET_SCREEN.y, SHEET_SCREEN.w, SHEET_SCREEN.h);
  // Crowd speckle in the side stands (deterministic).
  for (let i = 0; i < 260; i++) {
    const side = i % 2;
    const x = side ? 866 + ((i * 37) % 44) : 370 + ((i * 41) % 44);
    const y = 76 + ((i * 67) % 616);
    ctx.fillStyle = ["rgba(185,255,242,0.5)", "rgba(255,217,210,0.5)", "rgba(255,209,102,0.45)", "rgba(190,225,250,0.5)"][i % 4];
    ctx.beginPath();
    ctx.arc(x, y, 2.1, 0, Math.PI * 2);
    ctx.fill();
  }
  // Vertical ad boards along both rails.
  for (const [x, team, word] of [[420, TEAMS[0], "AURORA"], [846, TEAMS[1], "EMBER"]]) {
    ctx.fillStyle = "rgba(5,20,36,0.55)";
    ctx.fillRect(x, SHEET_SCREEN.y, 14, SHEET_SCREEN.h);
    ctx.save();
    ctx.translate(x + 10, 384);
    ctx.rotate(-Math.PI / 2);
    ctx.fillStyle = team.color;
    ctx.font = font(800, 13);
    ctx.textAlign = "center";
    ctx.fillText(`${word}  ·  ${word}  ·  ${word}`, 0, 0);
    ctx.restore();
  }
  ctx.textAlign = "left";

  // Ice strip.
  ctx.save();
  ctx.shadowColor = "rgba(0,0,0,0.55)";
  ctx.shadowBlur = 26;
  const ice = ctx.createLinearGradient(0, iceTop, 0, iceBottom);
  ice.addColorStop(0, "#eef8fc");
  ice.addColorStop(0.5, "#d9eef7");
  ice.addColorStop(1, "#c6e1f0");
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
  sheen.addColorStop(0, "rgba(46,255,190,0.10)");
  sheen.addColorStop(0.45, "rgba(255,255,255,0)");
  sheen.addColorStop(1, "rgba(80,200,255,0.10)");
  ctx.fillStyle = sheen;
  ctx.fillRect(iceLeft, iceTop, iceRight - iceLeft, iceBottom - iceTop);

  // Free guard zone: hog line to the front of the house.
  const fgzTop = W(HOUSE.x - HOUSE.radii[0], HOUSE.y).y;
  const fgzBottom = W(HOG_LINE_X, HOUSE.y).y;
  ctx.fillStyle = "rgba(255,209,102,0.13)";
  ctx.fillRect(iceLeft, fgzTop, iceRight - iceLeft, fgzBottom - fgzTop);
  ctx.save();
  ctx.translate(iceLeft + 16, (fgzTop + fgzBottom) / 2);
  ctx.rotate(-Math.PI / 2);
  ctx.fillStyle = "rgba(120,90,20,0.6)";
  ctx.font = font(700, 11);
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

  // House rings: blue, white, red, button.
  const ringColors = ["#2b6cb0", "#f7fafc", "#d64541", "#f7fafc"];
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
  ctx.fillStyle = "#2b6cb0";
  ctx.fill();

  // Hog line and back line.
  ctx.fillStyle = "rgba(214,69,65,0.85)";
  ctx.fillRect(iceLeft, W(HOG_LINE_X, HOUSE.y).y - 3, iceRight - iceLeft, 6);
  ctx.fillRect(iceLeft, W(BACK_LINE_X, HOUSE.y).y - 2, iceRight - iceLeft, 4);

  // Hacks (footholds either side of centre, behind the delivery point).
  ctx.fillStyle = "#334155";
  for (const wy of [HACK.y - 34, HACK.y + 12]) {
    const q = W(HACK.x - 16, wy);
    roundRect(ctx, q.x, q.y - 6, 22 * s + 6, 12, 4);
    ctx.fill();
  }

  // Line labels, kept inside the ice.
  ctx.fillStyle = "rgba(51,65,85,0.75)";
  ctx.font = font(700, 11);
  ctx.textAlign = "right";
  ctx.fillText("HOG LINE", iceRight - 8, W(HOG_LINE_X, HOUSE.y).y - 8);
  ctx.fillText("BACK", iceRight - 8, W(BACK_LINE_X, HOUSE.y).y - 8);
  ctx.textAlign = "left";
  ctx.fillText("HOUSE", iceLeft + 8, houseC.y - HOUSE.radii[0] * s - 8);
  ctx.fillText("HACK", iceLeft + 8, W(HACK.x, HOUSE.y).y + 22);
  ctx.restore(); // ice clip

  // Ice edge rails.
  ctx.strokeStyle = "rgba(180,225,250,0.85)";
  ctx.lineWidth = 3;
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
      fade.addColorStop(0, "rgba(6,24,43,0.45)");
      fade.addColorStop(1, "rgba(6,24,43,0)");
      ctx.fillStyle = fade;
      ctx.fillRect(SHEET_SCREEN.x, Math.min(y0, y0 + flip * 44), SHEET_SCREEN.w, 44);
    }
  }
  ctx.restore(); // sheet-screen clip
  roundRect(ctx, SHEET_SCREEN.x, SHEET_SCREEN.y, SHEET_SCREEN.w, SHEET_SCREEN.h, 22);
  ctx.strokeStyle = "rgba(120,210,240,0.4)";
  ctx.lineWidth = 1.5;
  ctx.stroke();
}

// Direction chips when an end of the sheet is off-camera.
function drawEdgeChips(ctx, state, view) {
  if (view.overview) return;
  const houseY = 384 - (HOUSE.x - view.camX) * view.s;
  const hackY = 384 - (HACK.x - view.camX) * view.s;
  ctx.font = font(800, 12);
  ctx.textAlign = "center";
  const chip = (label, y) => {
    const w = ctx.measureText(label).width + 24;
    roundRect(ctx, 640 - w / 2, y - 12, w, 24, 12);
    ctx.fillStyle = "rgba(5,20,36,0.82)";
    ctx.fill();
    ctx.strokeStyle = "rgba(120,210,240,0.6)";
    ctx.lineWidth = 1.2;
    ctx.stroke();
    ctx.fillStyle = "#e8f7ff";
    ctx.fillText(label, 640, y + 4);
  };
  if (houseY < SHEET_SCREEN.y + 20) chip("▲ HOUSE", SHEET_SCREEN.y + 22);
  if (hackY > SHEET_SCREEN.y + SHEET_SCREEN.h - 20) chip("▼ HACK", SHEET_SCREEN.y + SHEET_SCREEN.h - 22);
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
  ctx.strokeStyle = "rgba(255,255,255,0.75)";
  ctx.lineWidth = Math.max(1.4, r * 0.13);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.92, Math.PI * 0.1, Math.PI * 0.9);
  ctx.strokeStyle = "rgba(35,55,80,0.45)";
  ctx.stroke();
  ctx.save();
  ctx.rotate(-0.6);
  ctx.fillStyle = "rgba(255,255,255,0.55)";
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
    ctx.strokeStyle = "rgba(255,209,102,0.95)";
    ctx.lineWidth = 3;
    ctx.stroke();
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
    ctx.strokeStyle = stone.trail[i].swept ? "rgba(25,194,166,0.65)" : "rgba(90,140,175,0.30)";
    ctx.lineWidth = (stone.trail[i].swept ? 15 : 6) * b.s;
    ctx.stroke();
  }
  ctx.strokeStyle = "rgba(255,255,255,0.65)";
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
      ctx.strokeStyle = "rgba(255,255,255,0.8)";
      ctx.lineWidth = 2;
      ctx.stroke();
    } else {
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(q.x, q.y, 2.6, 2.6);
    }
    ctx.restore();
  }
}

function drawCountingBadge(ctx, x, y, n, r = 9) {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fillStyle = "#ffd166";
  ctx.fill();
  ctx.strokeStyle = "rgba(92,67,0,0.6)";
  ctx.lineWidth = 1.2;
  ctx.stroke();
  ctx.fillStyle = "#5c4300";
  ctx.font = font(800, r + 2);
  ctx.textAlign = "center";
  ctx.fillText(String(n), x, y + r * 0.42);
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
    ctx.strokeStyle = sim.live ? ink : "rgba(214,69,65,0.85)";
    ctx.lineWidth = 2.5;
    ctx.stroke();
  }
  // Name the curve on the ice; the fuller label lives in the left panel.
  // spin > 0 curls toward +wy = screen right.
  const mid = shown[Math.floor(shown.length * 0.45)] || shown[shown.length - 1];
  if (mid) {
    const q = worldToScreen(state, mid.x, mid.y);
    const label = aim.spin > 0 ? "curl path — bends right →" : "← bends left — curl path";
    ctx.font = font(700, 12);
    const w = ctx.measureText(label).width + 20;
    const lx = Math.max(SHEET_SCREEN.x + 8, Math.min(q.x + (aim.spin > 0 ? -w - 18 : 18),
      SHEET_SCREEN.x + SHEET_SCREEN.w - w - 8));
    const ly = Math.max(SHEET_SCREEN.y + 8, Math.min(q.y - 12, SHEET_SCREEN.y + SHEET_SCREEN.h - 32));
    roundRect(ctx, lx, ly, w, 24, 12);
    ctx.fillStyle = "rgba(5,20,36,0.82)";
    ctx.fill();
    ctx.strokeStyle = TEAMS[state.turn].color;
    ctx.lineWidth = 1.4;
    ctx.stroke();
    ctx.fillStyle = "#e8f7ff";
    ctx.textAlign = "center";
    ctx.fillText(label, lx + w / 2, ly + 16);
    ctx.textAlign = "left";
  }
  ctx.restore();
}

// --- Characters -------------------------------------------------------------
// Cute little vector people, ~34px tall, team colours, drawn in screen space
// (upright, facing up-sheet toward the house). They stand beside the line of
// play so the stone and house stay readable in stills.

function drawPerson(ctx, x, y, teamIdx, opts = {}) {
  const team = TEAMS[teamIdx] || TEAMS[0];
  const now = opts.now || 0;
  const pose = opts.pose || "stand";
  const alpha = opts.alpha ?? 1;
  if (alpha <= 0.02) return;
  const bob = pose === "jog" || pose === "sweep" ? Math.abs(Math.sin(now / 130 + (opts.phase || 0))) * 2.4 : 0;
  const crouch = pose === "crouch" ? 7 : pose === "slide" ? 5 : 0;
  const hipY = y - 12 + crouch - bob;
  const shoulderY = hipY - 9;
  const headY = shoulderY - 7;
  const step = pose === "jog" || pose === "sweep" ? Math.sin(now / 130 + (opts.phase || 0)) * 5 : 0;

  ctx.save();
  ctx.globalAlpha = alpha;
  // Shadow.
  ctx.fillStyle = "rgba(15,42,70,0.30)";
  ctx.beginPath();
  ctx.ellipse(x + 2, y + 2, 11, 4, 0, 0, Math.PI * 2);
  ctx.fill();
  // Legs + boots.
  ctx.strokeStyle = "#22364d";
  ctx.lineWidth = 4.6;
  ctx.lineCap = "round";
  const feet = pose === "crouch"
    ? [[x - 8, y], [x + 9, y - 2]]
    : pose === "slide"
      ? [[x - 4, y + 1], [x + 11, y - 4]]
      : [[x - 5 + step, y], [x + 5 - step, y]];
  for (const [fx, fy] of feet) {
    ctx.beginPath();
    ctx.moveTo(x + (fx - x) * 0.35, hipY);
    ctx.lineTo(fx, fy - 2);
    ctx.stroke();
    ctx.fillStyle = "#16283c";
    ctx.beginPath();
    ctx.ellipse(fx + 1, fy - 1, 4.4, 2.4, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  // Jacket body.
  const lean = pose === "crouch" || pose === "slide" ? 3 : 0;
  roundRect(ctx, x - 8 + lean * 0.4, shoulderY - 2, 16, hipY - shoulderY + 6, 6);
  ctx.fillStyle = team.color;
  ctx.fill();
  ctx.strokeStyle = team.dark;
  ctx.lineWidth = 1.4;
  ctx.stroke();
  // Scarf.
  ctx.fillStyle = team.light;
  roundRect(ctx, x - 6 + lean * 0.4, shoulderY - 3, 12, 4.4, 2.2);
  ctx.fill();
  // Arms: opts.armTo is an absolute hand target for the near arm (pointing,
  // holding the stone); the far arm swings or rests.
  const shoulders = [[x - 7 + lean * 0.4, shoulderY + 2], [x + 7 + lean * 0.4, shoulderY + 2]];
  const hands = opts.hands || [
    [x - 12, hipY + 2 + (pose === "jog" ? -step * 0.7 : 0)],
    opts.armTo || [x + 12, hipY + 2 + (pose === "jog" ? step * 0.7 : 0)],
  ];
  ctx.strokeStyle = team.dark;
  ctx.lineWidth = 4.2;
  shoulders.forEach(([sx, sy], i) => {
    const [hx, hy] = hands[i];
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.quadraticCurveTo((sx + hx) / 2, (sy + hy) / 2 + 3, hx, hy);
    ctx.stroke();
    ctx.fillStyle = "#22364d";
    ctx.beginPath();
    ctx.arc(hx, hy, 3.1, 0, Math.PI * 2);
    ctx.fill();
  });
  // Head + hat.
  ctx.beginPath();
  ctx.arc(x + lean * 0.5, headY, 7, 0, Math.PI * 2);
  ctx.fillStyle = "#ffd9b3";
  ctx.fill();
  ctx.strokeStyle = "rgba(120,80,50,0.5)";
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(x + lean * 0.5, headY - 1.6, 7, Math.PI * 1.02, Math.PI * 1.98);
  ctx.fillStyle = team.dark;
  ctx.fill();
  roundRect(ctx, x - 8 + lean * 0.5, headY - 3.4, 16, 3.4, 1.7);
  ctx.fill();
  // Eyes (looking up-sheet, so just two dots high on the face).
  ctx.fillStyle = "#22364d";
  ctx.beginPath();
  ctx.arc(x - 2.4 + lean * 0.5, headY + 0.6, 1.05, 0, Math.PI * 2);
  ctx.arc(x + 2.4 + lean * 0.5, headY + 0.6, 1.05, 0, Math.PI * 2);
  ctx.fill();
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
  ctx.strokeStyle = "#8a5a33";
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
  ctx.fillStyle = sweeping ? team.color : "#c9a86a";
  ctx.fill();
  ctx.strokeStyle = "rgba(20,40,60,0.65)";
  ctx.lineWidth = 1.6;
  ctx.stroke();
  ctx.strokeStyle = "rgba(255,255,255,0.75)";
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
    ctx.fillStyle = "rgba(255,255,255,0.9)";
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
    ctx.strokeStyle = "#8a5a33";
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
          ctx.font = font(800, 13);
          const label = side < 0 ? "SWEEPING LEFT!" : side > 0 ? "SWEEPING RIGHT!" : "SWEEPING!";
          const w = ctx.measureText(label).width + 22;
          const lx = Math.max(SHEET_SCREEN.x + 8, Math.min(stoneQ.x - w / 2, SHEET_SCREEN.x + SHEET_SCREEN.w - w - 8));
          const ly = Math.max(SHEET_SCREEN.y + 8, stoneQ.y - 92);
          roundRect(ctx, lx, ly, w, 24, 12);
          ctx.fillStyle = "rgba(5,20,36,0.85)";
          ctx.fill();
          ctx.strokeStyle = TEAMS[stone.team].color;
          ctx.lineWidth = 1.6;
          ctx.stroke();
          ctx.fillStyle = "#ffffff";
          ctx.textAlign = "center";
          ctx.fillText(label, lx + w / 2, ly + 16);
          ctx.restore();
          ctx.textAlign = "left";
        }
      }
    }
  }
}

// --- Top bar ---------------------------------------------------------------

function drawTopBar(ctx, state) {
  panel(ctx, 16, 8, 1248, 48);
  ctx.fillStyle = "#e8f7ff";
  ctx.font = font(800, 23);
  ctx.fillText("AURORA SHEET", 34, 40);
  // End pill.
  const endLabel = state.extraEnd ? "EXTRA END" : `END ${Math.min(state.end, ENDS_IN_MATCH)} / ${ENDS_IN_MATCH}`;
  roundRect(ctx, 262, 18, 118, 28, 14);
  ctx.fillStyle = "rgba(30,70,105,0.7)";
  ctx.fill();
  ctx.strokeStyle = "rgba(120,210,240,0.5)";
  ctx.lineWidth = 1.2;
  ctx.stroke();
  ctx.fillStyle = "#ffd166";
  ctx.font = font(800, 15);
  ctx.textAlign = "center";
  ctx.fillText(endLabel, 321, 38);
  ctx.textAlign = "left";

  // Score group, centred on 640, hammer badge on the hammer team's side.
  const nameW = (i) => { ctx.font = font(700, 18); return ctx.measureText(TEAMS[i].name).width; };
  const scoreW = (i) => { ctx.font = font(800, 28); return ctx.measureText(String(state.score[i])).width; };
  const badgeW = 96;
  const total = (state.hammer === 0 ? badgeW : 0) + 18 + nameW(0) + 12 + scoreW(0)
    + 26 + scoreW(1) + 12 + nameW(1) + 18 + (state.hammer === 1 ? badgeW : 0);
  let x = 640 - total / 2;
  const midY = 32;
  if (state.hammer === 0) { drawHammerBadge(ctx, x, midY); x += badgeW; }
  ctx.fillStyle = TEAMS[0].color;
  ctx.beginPath(); ctx.arc(x + 7, midY, 8, 0, Math.PI * 2); ctx.fill();
  x += 18;
  ctx.fillStyle = "#e8f7ff";
  ctx.font = font(700, 18);
  ctx.fillText(TEAMS[0].name, x, midY + 6);
  x += nameW(0) + 12;
  ctx.font = font(800, 28);
  ctx.fillText(String(state.score[0]), x, midY + 9);
  x += scoreW(0);
  ctx.fillStyle = "#9fd8ef";
  ctx.font = font(800, 22);
  ctx.textAlign = "center";
  ctx.fillText(":", x + 13, midY + 7);
  ctx.textAlign = "left";
  x += 26;
  ctx.fillStyle = "#e8f7ff";
  ctx.font = font(800, 28);
  ctx.fillText(String(state.score[1]), x, midY + 9);
  x += scoreW(1) + 12;
  ctx.font = font(700, 18);
  ctx.fillText(TEAMS[1].name, x, midY + 6);
  x += nameW(1) + 4;
  ctx.fillStyle = TEAMS[1].color;
  ctx.beginPath(); ctx.arc(x + 7, midY, 8, 0, Math.PI * 2); ctx.fill();
  x += 18;
  if (state.hammer === 1) drawHammerBadge(ctx, x, midY);

  // Mode / difficulty, right-aligned.
  const mode = state.mode ?? "ai";
  const modeText = mode === "2p"
    ? "2P hotseat"
    : `vs AI · ${["Rookie", "Club", "Pro"][state.difficulty ?? 1]}`;
  ctx.fillStyle = "#bfe9ff";
  ctx.font = font(700, 15);
  ctx.textAlign = "right";
  ctx.fillText(modeText, 1246, 38);
  ctx.textAlign = "left";
}

// --- Left panel --------------------------------------------------------------

function drawLeftPanel(ctx, state, now) {
  panel(ctx, 16, 64, 284, 640);
  const x = 32;
  const innerW = 252;
  // Call / message.
  ctx.fillStyle = "#e8f7ff";
  ctx.font = font(800, 16);
  ctx.fillText("CALL", x, 92);
  ctx.fillStyle = "#9fd8ef";
  ctx.font = font(700, 12);
  ctx.textAlign = "right";
  ctx.fillText(modeLabel(state.mode ?? "ai"), x + innerW, 92);
  ctx.textAlign = "left";
  ctx.fillStyle = "#e8f7ff";
  ctx.font = font(600, 13.5);
  wrapPx(ctx, state.message, innerW).slice(0, 4).forEach((line, i) => {
    ctx.fillText(line, x, 114 + i * 18);
  });

  // Club scoreboard: 1 | 2 | 3 | 4 | T.
  ctx.fillStyle = "#9fd8ef";
  ctx.font = font(700, 12);
  ctx.fillText("SCORECARD", x, 196);
  const colX = [104, 140, 176, 212, 248];
  ctx.textAlign = "center";
  for (let e = 0; e < ENDS_IN_MATCH; e++) {
    ctx.fillStyle = e + 1 === Math.min(state.end, ENDS_IN_MATCH) && state.phase !== "matchOver" ? "#ffd166" : "#7fb6cf";
    ctx.font = font(700, 12);
    ctx.fillText(String(e + 1), colX[e] + 18, 216);
  }
  ctx.fillStyle = "#7fb6cf";
  ctx.fillText("T", colX[4] + 18, 216);
  TEAMS.forEach((team, i) => {
    const ry = 240 + i * 24;
    ctx.fillStyle = team.color;
    ctx.beginPath(); ctx.arc(x + 6, ry - 4, 6, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#cfeeff";
    ctx.font = font(700, 11);
    ctx.textAlign = "left";
    ctx.fillText(team.name, x + 16, ry);
    ctx.textAlign = "center";
    for (let e = 0; e < ENDS_IN_MATCH; e++) {
      const r = state.endScores[e];
      const cell = r ? (r.team === i ? String(r.points) : r.team === -1 ? "0" : "·") : "—";
      ctx.fillStyle = "#cfeeff";
      ctx.font = font(600, 13);
      ctx.fillText(cell, colX[e] + 18, ry);
    }
    ctx.fillStyle = "#e8f7ff";
    ctx.font = font(800, 15);
    ctx.fillText(String(state.score[i]), colX[4] + 18, ry);
  });
  ctx.textAlign = "left";
  ctx.strokeStyle = "rgba(120,210,240,0.22)";
  ctx.lineWidth = 1;
  ctx.beginPath(); ctx.moveTo(x, 276); ctx.lineTo(x + innerW, 276); ctx.stroke();

  // Who is playing + weight meter.
  const human = isHumanControlled(state.mode ?? "ai", state.turn);
  const turnText = state.phase === "sliding" && state.running
    ? `${TEAMS[state.running.team].name} stone running…`
    : state.phase === "aim"
      ? (state.mode ?? "ai") === "2p"
        ? `${TEAMS[state.turn].name} · Player ${state.turn + 1} to play`
        : human ? "You to play" : "EMBER skip is reading…"
      : state.phase === "matchOver" ? "Match complete" : "End settled";
  ctx.fillStyle = TEAMS[state.phase === "sliding" && state.running ? state.running.team : state.turn].color;
  ctx.beginPath(); ctx.arc(x + 7, 298, 7, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "#e8f7ff";
  ctx.font = font(800, 14);
  ctx.fillText(turnText, x + 20, 303);

  const weight = Math.round((state.aim.power - POWER_MIN) / (POWER_MAX - POWER_MIN) * 100);
  ctx.fillStyle = "#9fd8ef";
  ctx.font = font(700, 11);
  ctx.fillText("WEIGHT", x, 328);
  roundRect(ctx, x, 336, innerW, 14, 7);
  ctx.fillStyle = "rgba(120,170,200,0.3)";
  ctx.fill();
  roundRect(ctx, x, 336, Math.max(10, innerW * weight / 100), 14, 7);
  ctx.fillStyle = weight > 78 ? "#f2604c" : weight > 48 ? "#ffd166" : "#19c2a6";
  ctx.fill();
  ctx.fillStyle = "#e8f7ff";
  ctx.font = font(700, 15);
  ctx.fillText(`${weightLabel(state.aim.power)} · ${weight}%`, x, 372);
  ctx.fillStyle = "#7fb6cf";
  ctx.font = font(600, 11);
  ctx.textAlign = "right";
  ctx.fillText("wheel / ↑↓", x + innerW, 372);
  ctx.textAlign = "left";

  // Curl-path label (spin > 0 bends screen-right).
  const spin = state.aim.spin;
  roundRect(ctx, x, 384, innerW, 28, 14);
  ctx.fillStyle = "rgba(5,20,36,0.7)";
  ctx.fill();
  ctx.strokeStyle = TEAMS[state.turn].color;
  ctx.lineWidth = 1.4;
  ctx.stroke();
  ctx.fillStyle = "#e8f7ff";
  ctx.font = font(700, 13);
  ctx.textAlign = "center";
  ctx.fillText(spin > 0 ? "curl path — stone bends right →" : "← stone bends left — curl path",
    x + innerW / 2, 402);
  ctx.textAlign = "left";

  // How-to, short lines.
  ctx.fillStyle = "#9fd8ef";
  ctx.font = font(700, 11);
  ctx.fillText("HOW TO PLAY", x, 434);
  ctx.fillStyle = "#cfeeff";
  ctx.font = font(600, 12.5);
  [
    "House at the top, hack below.",
    "Mouse aim · wheel weight · A/D spin",
    "Click / Space delivers the stone.",
    "Hold SPACE to sweep · Q/E sweep side",
    "V: camera follow / overview",
  ].forEach((line, i) => ctx.fillText(line, x, 452 + i * 15));

  // Buttons (left column).
  const labels = {
    turn: state.aim.spin > 0 ? "Turn: in-turn ↻ (bends →)" : "Turn: out-turn ↺ (bends ←)",
    mode: `Mode: ${modeLabel(state.mode ?? "ai")}`,
    difficulty: (state.mode ?? "ai") === "2p" ? "Level: — (2P)" : `Level: ${["Rookie", "Club", "Pro"][state.difficulty ?? 1]}`,
    view: state.camera && state.camera.overview ? "View: Overview" : "View: Camera",
    help: "? Help",
    mute: state.muted ? "Unmute" : "Mute",
    restart: state.confirmRestartUntil > now ? "Sure?" : "Restart",
  };
  for (const box of BUTTONS) {
    if (!(box.id in labels)) continue;
    const active = (box.id === "help" && state.showHelp)
      || (box.id === "view" && state.camera && state.camera.overview);
    drawButton(ctx, box, labels[box.id], active);
  }
}

// --- Right panel: house inset, stones left, sweeping -----------------------

// Inset mapping: mini vertical sheet, hog line to back line. Scale 0.55
// shows the full sheet width and every stone from the hog line up.
const INSET = { x: 956, y: 96, w: 292, h: 324, cx: 1102, houseY: 198, k: 0.55 };
function insetPoint(wx, wy) {
  return { x: INSET.cx + (wy - HOUSE.y) * INSET.k, y: INSET.houseY - (wx - HOUSE.x) * INSET.k };
}

function drawHouseInset(ctx, state, result) {
  ctx.fillStyle = "#e8f7ff";
  ctx.font = font(800, 16);
  ctx.fillText("HOUSE", INSET.x, 88);
  ctx.fillStyle = "#9fd8ef";
  ctx.font = font(700, 11);
  ctx.textAlign = "right";
  ctx.fillText("hog ↓ · back ↑", INSET.x + INSET.w, 88);
  ctx.textAlign = "left";

  ctx.save();
  roundRect(ctx, INSET.x, INSET.y, INSET.w, INSET.h, 14);
  ctx.clip();
  const ice = ctx.createLinearGradient(0, INSET.y, 0, INSET.y + INSET.h);
  ice.addColorStop(0, "#eef8fc");
  ice.addColorStop(1, "#cfe6f2");
  ctx.fillStyle = ice;
  ctx.fillRect(INSET.x, INSET.y, INSET.w, INSET.h);
  // Sheet strip edges + centre line.
  const sheetHalf = (SHEET.height / 2) * INSET.k;
  ctx.strokeStyle = "rgba(70,130,175,0.5)";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(INSET.cx - sheetHalf, INSET.y);
  ctx.lineTo(INSET.cx - sheetHalf, INSET.y + INSET.h);
  ctx.moveTo(INSET.cx + sheetHalf, INSET.y);
  ctx.lineTo(INSET.cx + sheetHalf, INSET.y + INSET.h);
  ctx.stroke();
  ctx.strokeStyle = "rgba(70,130,175,0.3)";
  ctx.beginPath();
  ctx.moveTo(INSET.cx, INSET.y);
  ctx.lineTo(INSET.cx, INSET.y + INSET.h);
  ctx.stroke();
  // FGZ shading + hog/back lines.
  const fgzTop = insetPoint(HOUSE.x - HOUSE.radii[0], HOUSE.y).y;
  const hogY = insetPoint(HOG_LINE_X, HOUSE.y).y;
  ctx.fillStyle = "rgba(255,209,102,0.16)";
  ctx.fillRect(INSET.cx - sheetHalf, fgzTop, sheetHalf * 2, hogY - fgzTop);
  ctx.fillStyle = "rgba(214,69,65,0.85)";
  ctx.fillRect(INSET.cx - sheetHalf, hogY - 2, sheetHalf * 2, 4);
  ctx.fillRect(INSET.cx - sheetHalf, insetPoint(BACK_LINE_X, HOUSE.y).y - 1.5, sheetHalf * 2, 3);
  ctx.fillStyle = "rgba(51,65,85,0.7)";
  ctx.font = font(700, 10);
  ctx.fillText("HOG", INSET.cx - sheetHalf + 6, hogY - 6);
  ctx.fillText("FGZ", INSET.cx - sheetHalf + 6, (fgzTop + hogY) / 2 + 3);
  // Rings.
  const ringColors = ["#2b6cb0", "#f7fafc", "#d64541", "#f7fafc"];
  HOUSE.radii.forEach((radius, i) => {
    ctx.beginPath();
    ctx.arc(INSET.cx, INSET.houseY, radius * INSET.k, 0, Math.PI * 2);
    ctx.fillStyle = ringColors[i];
    ctx.fill();
    ctx.strokeStyle = "rgba(30,70,110,0.35)";
    ctx.lineWidth = 1.2;
    ctx.stroke();
  });
  ctx.beginPath();
  ctx.arc(INSET.cx, INSET.houseY, 3, 0, Math.PI * 2);
  ctx.fillStyle = "#2b6cb0";
  ctx.fill();
  // Tee line.
  ctx.strokeStyle = "rgba(43,108,176,0.45)";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(INSET.cx - sheetHalf, INSET.houseY);
  ctx.lineTo(INSET.cx + sheetHalf, INSET.houseY);
  ctx.stroke();

  // All live stones as scaled dots; stones still below the inset (short of
  // the hog line, e.g. the runner early on) get an edge marker at the
  // bottom so every live stone is accounted for.
  const countingIndex = new Map(result.counting.map((entry, i) => [entry.stone, i]));
  for (const stone of state.stones) {
    if (!stone.live) continue;
    const q = insetPoint(stone.x, stone.y);
    const r = Math.max(5, STONE_RADIUS * INSET.k);
    if (q.y > INSET.y + INSET.h - 6) {
      const ex = Math.max(INSET.x + 12, Math.min(q.x, INSET.x + INSET.w - 12));
      ctx.beginPath();
      ctx.moveTo(ex, INSET.y + INSET.h - 4);
      ctx.lineTo(ex - 7, INSET.y + INSET.h - 16);
      ctx.lineTo(ex + 7, INSET.y + INSET.h - 16);
      ctx.closePath();
      ctx.fillStyle = TEAMS[stone.team].color;
      ctx.fill();
      ctx.strokeStyle = "rgba(20,40,60,0.6)";
      ctx.lineWidth = 1.2;
      ctx.stroke();
      continue;
    }
    ctx.beginPath();
    ctx.arc(q.x, q.y + 2, r, 0, Math.PI * 2);
    ctx.fillStyle = "rgba(15,42,70,0.25)";
    ctx.fill();
    ctx.beginPath();
    ctx.arc(q.x, q.y, r, 0, Math.PI * 2);
    ctx.fillStyle = TEAMS[stone.team].color;
    ctx.fill();
    ctx.strokeStyle = "rgba(20,40,60,0.65)";
    ctx.lineWidth = 1.4;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(q.x, q.y, r * 0.45, 0, Math.PI * 2);
    ctx.fillStyle = TEAMS[stone.team].light;
    ctx.fill();
    if (countingIndex.has(stone)) {
      drawCountingBadge(ctx, q.x + r * 0.85, q.y - r * 0.85, countingIndex.get(stone) + 1, 8);
    }
  }
  ctx.restore();
  roundRect(ctx, INSET.x, INSET.y, INSET.w, INSET.h, 14);
  ctx.strokeStyle = "rgba(120,210,240,0.55)";
  ctx.lineWidth = 1.6;
  ctx.stroke();

  // Lying line under the inset.
  const pillY = INSET.y + INSET.h + 8;
  roundRect(ctx, INSET.x, pillY, INSET.w, 28, 14);
  ctx.fillStyle = "rgba(5,20,36,0.78)";
  ctx.fill();
  ctx.strokeStyle = result.team >= 0 ? TEAMS[result.team].color : "rgba(120,210,240,0.35)";
  ctx.lineWidth = 1.3;
  ctx.stroke();
  ctx.fillStyle = result.team >= 0 ? "#ffd166" : "#9fd8ef";
  ctx.font = font(700, 14);
  ctx.textAlign = "center";
  if (result.team >= 0) {
    const metres = (result.counting[0].dist / 95).toFixed(2);
    ctx.fillText(`${TEAMS[result.team].name} lying ${result.points} · ${metres} m`, INSET.cx, pillY + 19);
  } else {
    ctx.fillText("No stone in the house yet", INSET.cx, pillY + 19);
  }
  ctx.textAlign = "left";
}

function drawRightPanel(ctx, state, result) {
  panel(ctx, 940, 64, 324, 640);
  drawHouseInset(ctx, state, result);

  // Remaining stones, as pips.
  ctx.fillStyle = "#9fd8ef";
  ctx.font = font(700, 11);
  ctx.fillText("STONES LEFT", INSET.x, 474);
  TEAMS.forEach((team, i) => {
    const thrownByTeam = state.stones.filter((s) => s.team === i).length;
    const remaining = 8 - Math.min(8, thrownByTeam);
    const ry = 492 + i * 22;
    ctx.fillStyle = team.color;
    ctx.font = font(700, 11);
    ctx.fillText(team.name, INSET.x, ry + 4);
    for (let sIdx = 0; sIdx < 8; sIdx++) {
      ctx.beginPath();
      ctx.arc(1032 + sIdx * 22, ry, 8, 0, Math.PI * 2);
      ctx.fillStyle = sIdx < remaining ? team.color : "rgba(120,150,175,0.28)";
      ctx.fill();
      if (sIdx < remaining) {
        ctx.beginPath();
        ctx.arc(1032 + sIdx * 22, ry, 3.2, 0, Math.PI * 2);
        ctx.fillStyle = team.light;
        ctx.fill();
      }
    }
    ctx.fillStyle = "#cfeeff";
    ctx.font = font(700, 12);
    ctx.fillText(`×${remaining}`, 1216, ry + 4);
  });

  // Sweep indicator: which side the brushes are working.
  const side = state.sweepSide || 0;
  const sweeping = !!state.sweeping && state.phase === "sliding";
  ctx.fillStyle = sweeping ? "#19c2a6" : "#9fd8ef";
  ctx.font = font(800, 12);
  const sideText = !sweeping ? "SWEEP SIDE —" : side < 0 ? "SWEEPING ◀ LEFT" : side > 0 ? "SWEEPING RIGHT ▶" : "SWEEPING · CENTRE";
  ctx.fillText(sideText, INSET.x, 540);
  // Segmented L/C/R indicator on the same row, above the big buttons.
  const segY = 536;
  [["L", -1], ["C", 0], ["R", 1]].forEach(([label, value], i) => {
    const sx = 1112 + i * 34;
    roundRect(ctx, sx, segY - 14, 30, 20, 6);
    const on = sweeping && side === value;
    ctx.fillStyle = on ? "rgba(25,194,166,0.45)" : "rgba(30,70,105,0.5)";
    ctx.fill();
    ctx.strokeStyle = on ? "#19c2a6" : "rgba(120,210,240,0.35)";
    ctx.lineWidth = 1.2;
    ctx.stroke();
    ctx.fillStyle = on ? "#ffffff" : "#7fb6cf";
    ctx.font = font(800, 12);
    ctx.textAlign = "center";
    ctx.fillText(label, sx + 15, segY);
    ctx.textAlign = "left";
  });

  // Big sweep buttons.
  for (const box of BUTTONS) {
    if (box.id !== "sweep" && box.id !== "sweepL" && box.id !== "sweepR") continue;
    const active = sweeping && ((box.id === "sweep" && side === 0)
      || (box.id === "sweepL" && side < 0) || (box.id === "sweepR" && side > 0));
    drawButton(ctx, box, box.label, active);
  }
  ctx.fillStyle = "#7fb6cf";
  ctx.font = font(600, 11.5);
  ctx.textAlign = "center";
  ctx.fillText("Hold to brush: farther + straighter.", INSET.cx, 634);
  ctx.fillText("Side sweep drifts the stone that way.", INSET.cx, 652);
  ctx.fillText(state.camera && state.camera.overview
    ? "Overview — whole sheet (V for camera)"
    : "Camera follows the stone (V overview)", INSET.cx, 678);
  ctx.textAlign = "left";
}

// --- Banner + help -----------------------------------------------------------

function drawBanner(ctx, state) {
  if (!state.banner) return;
  // Parked over the lower sheet so the house (top) and the house inset
  // (right panel) both stay visible.
  ctx.save();
  roundRect(ctx, 400, 468, 480, 150, 22);
  ctx.fillStyle = "rgba(5,20,36,0.92)";
  ctx.fill();
  ctx.strokeStyle = "rgba(255,209,102,0.65)";
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.textAlign = "center";
  ctx.fillStyle = "#ffd166";
  ctx.font = font(800, 27);
  wrapPx(ctx, state.banner.title, 440).slice(0, 2).forEach((line, i) => {
    ctx.fillText(line, 640, 516 + i * 30);
  });
  ctx.fillStyle = "#e8f7ff";
  ctx.font = font(600, 17);
  ctx.fillText(state.banner.sub, 640, 560);
  ctx.font = font(600, 14);
  ctx.fillStyle = "#9fd8ef";
  ctx.fillText(state.banner.hint, 640, 590);
  ctx.restore();
  ctx.textAlign = "left";
}

function drawHelp(ctx, state) {
  if (!state.showHelp) return;
  ctx.save();
  // Dim the sheet and left panel; the house inset stays readable.
  ctx.fillStyle = "rgba(3,12,22,0.62)";
  ctx.fillRect(0, 0, 932, VIEW.height);
  const x = 150, y = 84, w = 740, h = 552;
  roundRect(ctx, x, y, w, h, 22);
  const panelGrad = ctx.createLinearGradient(x, y, x, y + h);
  panelGrad.addColorStop(0, "rgba(10,38,60,0.97)");
  panelGrad.addColorStop(1, "rgba(5,20,36,0.97)");
  ctx.fillStyle = panelGrad;
  ctx.fill();
  ctx.strokeStyle = "rgba(120,210,240,0.65)";
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = "#ffd166";
  ctx.font = font(800, 28);
  ctx.fillText("How to play — Aurora Sheet", x + 34, y + 50);
  ctx.fillStyle = "#9fd8ef";
  ctx.font = font(600, 15);
  ctx.fillText("Vertical sheet: house at the top, hack at the bottom · 4 ends · 8 stones each", x + 34, y + 78);
  const rows = [
    ["Aim", "mouse sets the line up the sheet · wheel or ↑↓ sets the weight"],
    ["Curl path", "the dotted line predicts the bend — A / D flips the spin"],
    ["Deliver", "click or Space (touch: drag to aim, double-tap)"],
    ["Camera", "follows the stone as it slides · V toggles the overview"],
    ["Sweep!", "HOLD Space or a SWEEP button while the stone slides"],
    ["Side sweep", "Q brushes the left side, E the right — it drifts that way"],
    ["", "brushing carries it farther and holds it straighter;"],
    ["", "release the brush and it bites and curls. Timing is the skill."],
    ["Scoring", "only the closest side scores, one per stone beating theirs"],
    ["Rules", "hammer throws last · short of the hog line is removed ·"],
    ["", "early guards are protected (free guard zone) · tie = extra end"],
    ["Mode", "Mode button: vs the EMBER AI, or 2P hotseat (pass the mouse)"],
    ["Keys", "1/2/3 difficulty (vs AI) · M mute · R restart (twice) · ? help"],
  ];
  rows.forEach(([key, text], i) => {
    const ry = y + 118 + i * 30;
    if (key) {
      ctx.fillStyle = "#19c2a6";
      ctx.font = font(800, 15);
      ctx.fillText(key, x + 34, ry);
    }
    ctx.fillStyle = "#e8f7ff";
    ctx.font = font(600, 15);
    ctx.fillText(text, x + 158, ry);
  });
  ctx.fillStyle = "#ffd166";
  ctx.font = font(700, 15);
  ctx.textAlign = "center";
  ctx.fillText("Click anywhere or press Esc to close — good curling!", x + w / 2, y + h - 24);
  ctx.restore();
  ctx.textAlign = "left";
}

// --- Main render -------------------------------------------------------------

export function render(ctx, state, now) {
  const time = typeof now === "number" ? now : (state.now || 0);
  state.now = time;
  const view = viewOf(state);
  const result = scoreEnd(state.stones);

  drawBackdrop(ctx, time);
  drawSheetBase(ctx, state, view);

  // Everything on the ice is clipped to the centre sheet column.
  ctx.save();
  roundRect(ctx, SHEET_SCREEN.x, SHEET_SCREEN.y, SHEET_SCREEN.w, SHEET_SCREEN.h, 22);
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
    // Waiting stone at the hack, plain — the gold ring means shot stone only.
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
    drawCountingBadge(ctx, q.x + r * 0.85, q.y - r * 0.85, i + 1, 9);
  });
  ctx.restore();

  drawEdgeChips(ctx, state, view);
  drawTopBar(ctx, state);
  drawLeftPanel(ctx, state, time);
  drawRightPanel(ctx, state, result);
  drawBanner(ctx, state);
  drawHelp(ctx, state);
}
