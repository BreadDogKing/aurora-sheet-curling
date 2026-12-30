// All drawing: aurora-lit ice, the house, stones, brush trails and scoreboard.
import { BACK_LINE_X, ENDS_IN_MATCH, HACK, HOG_LINE_X, HOUSE, POWER_MAX, POWER_MIN, SHEET, STONE_RADIUS, TEAMS, VIEW, weightLabel } from "./config.js";
import { distanceToButton, scoreEnd, simulateShot, speedOf } from "./physics.js";
import { isHumanControlled, modeLabel } from "./match.js";

const pebbles = Array.from({ length: 900 }, (_, i) => ({
  x: SHEET.x + ((i * 7919) % SHEET.width),
  y: SHEET.y + ((i * 104729) % SHEET.height),
  r: 0.8 + ((i * 31) % 10) / 7,
  a: 0.05 + ((i * 17) % 10) / 90,
}));

// Clickable controls in the side panel; main.js hit-tests the same boxes.
export const PANEL_X = 1096;
export const BUTTONS = [
  { id: "help", x: PANEL_X + 128, y: 128, w: 28, h: 28 },
  { id: "turn", x: PANEL_X + 14, y: 400, w: 140, h: 28 },
  { id: "mode", x: PANEL_X + 14, y: 432, w: 140, h: 28 },
  { id: "difficulty", x: PANEL_X + 14, y: 464, w: 140, h: 28 },
  { id: "mute", x: PANEL_X + 14, y: 496, w: 66, h: 28 },
  { id: "restart", x: PANEL_X + 88, y: 496, w: 66, h: 28 },
  { id: "sweep", x: PANEL_X + 14, y: 528, w: 140, h: 30 },
];

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawBackdrop(ctx, time) {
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
      const y = 26 + band * 22 + Math.sin(x / 190 + time / 2600 + band * 1.7) * 17
        + Math.sin(x / 57 - time / 1700) * 5;
      if (x === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.strokeStyle = ["rgba(46,255,190,0.20)", "rgba(80,200,255,0.16)", "rgba(190,120,255,0.12)"][band];
    ctx.lineWidth = 22 - band * 4;
    ctx.lineCap = "round";
    ctx.stroke();
  }
  ctx.fillStyle = "rgba(255,255,255,0.75)";
  for (let i = 0; i < 70; i++) {
    const x = (i * 173) % VIEW.width;
    const y = (i * 89) % 104;
    ctx.globalAlpha = 0.25 + ((i * 13) % 10) / 18;
    ctx.fillRect(x, y, 1.6, 1.6);
  }
  ctx.globalAlpha = 1;
}

// The sheet itself never changes: paint it once to an offscreen canvas.
let sheetCache = null;
function drawSheet(ctx) {
  if (typeof document !== "undefined") {
    if (!sheetCache) {
      sheetCache = document.createElement("canvas");
      sheetCache.width = VIEW.width;
      sheetCache.height = VIEW.height;
      paintSheet(sheetCache.getContext("2d"));
    }
    ctx.drawImage(sheetCache, 0, 0);
    return;
  }
  paintSheet(ctx);
}

function paintSheet(ctx) {
  // Rink boards: outer frame, lit top rail, shaded near side.
  const bx = SHEET.x - 14, by = SHEET.y - 14;
  const bw = SHEET.width + 28, bh = SHEET.height + 28;
  const board = ctx.createLinearGradient(bx, by, bx, by + bh);
  board.addColorStop(0, "#2c5d84");
  board.addColorStop(0.5, "#173d5c");
  board.addColorStop(1, "#0d2a42");
  roundRect(ctx, bx, by, bw, bh, 34);
  ctx.fillStyle = board;
  ctx.fill();
  ctx.strokeStyle = "rgba(160,220,250,0.55)";
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.strokeStyle = "rgba(255,255,255,0.35)";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(bx + 30, by + 3);
  ctx.lineTo(bx + bw - 30, by + 3);
  ctx.stroke();
  ctx.strokeStyle = "rgba(0,0,0,0.45)";
  ctx.beginPath();
  ctx.moveTo(bx + 30, by + bh - 3);
  ctx.lineTo(bx + bw - 30, by + bh - 3);
  ctx.stroke();
  ctx.save();
  ctx.shadowColor = "rgba(0,0,0,0.55)";
  ctx.shadowBlur = 34;
  ctx.shadowOffsetY = 10;
  const ice = ctx.createLinearGradient(SHEET.x, SHEET.y, SHEET.x, SHEET.y + SHEET.height);
  ice.addColorStop(0, "#eaf6fb");
  ice.addColorStop(0.5, "#d7ecf5");
  ice.addColorStop(1, "#c3dfef");
  roundRect(ctx, SHEET.x, SHEET.y, SHEET.width, SHEET.height, 26);
  ctx.fillStyle = ice;
  ctx.fill();
  ctx.restore();
  ctx.save();
  roundRect(ctx, SHEET.x, SHEET.y, SHEET.width, SHEET.height, 26);
  ctx.clip();
  for (const p of pebbles) {
    ctx.fillStyle = `rgba(90,140,175,${p.a})`;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
    ctx.fill();
  }
  const sheen = ctx.createLinearGradient(SHEET.x, SHEET.y, SHEET.x + SHEET.width, SHEET.y + SHEET.height);
  sheen.addColorStop(0, "rgba(46,255,190,0.10)");
  sheen.addColorStop(0.45, "rgba(255,255,255,0)");
  sheen.addColorStop(1, "rgba(80,200,255,0.10)");
  ctx.fillStyle = sheen;
  ctx.fillRect(SHEET.x, SHEET.y, SHEET.width, SHEET.height);
  // Polished-ice reflection: two soft diagonal gloss bands and the aurora
  // mirrored faintly along the far side.
  for (const [off, alpha] of [[180, 0.10], [560, 0.07]]) {
    const gloss = ctx.createLinearGradient(SHEET.x + off, SHEET.y, SHEET.x + off + 220, SHEET.y + SHEET.height);
    gloss.addColorStop(0, "rgba(255,255,255,0)");
    gloss.addColorStop(0.5, `rgba(255,255,255,${alpha})`);
    gloss.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = gloss;
    ctx.fillRect(SHEET.x, SHEET.y, SHEET.width, SHEET.height);
  }
  ctx.strokeStyle = "rgba(46,255,190,0.10)";
  ctx.lineWidth = 16;
  ctx.lineCap = "round";
  ctx.beginPath();
  for (let x = SHEET.x; x <= SHEET.x + SHEET.width; x += 24) {
    const y = SHEET.y + 44 + Math.sin(x / 170) * 13;
    if (x === SHEET.x) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  }
  ctx.stroke();
  // Free guard zone tint between hog line and house.
  ctx.fillStyle = "rgba(255,209,102,0.10)";
  ctx.fillRect(HOG_LINE_X, SHEET.y, HOUSE.x - HOUSE.radii[0] - HOG_LINE_X, SHEET.height);
  ctx.fillStyle = "rgba(120,90,20,0.55)";
  ctx.font = "700 11px 'Segoe UI', sans-serif";
  ctx.fillText("FREE GUARD ZONE", HOG_LINE_X + 10, SHEET.y + SHEET.height - 12);
  // Centre line.
  ctx.strokeStyle = "rgba(70,130,175,0.35)";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(SHEET.x, HOUSE.y);
  ctx.lineTo(SHEET.x + SHEET.width, HOUSE.y);
  ctx.stroke();
  // House rings: blue, white, red, button.
  const ringColors = ["#2b6cb0", "#f7fafc", "#d64541", "#f7fafc"];
  HOUSE.radii.forEach((radius, i) => {
    ctx.beginPath();
    ctx.arc(HOUSE.x, HOUSE.y, radius, 0, Math.PI * 2);
    ctx.fillStyle = ringColors[i];
    ctx.fill();
    ctx.strokeStyle = "rgba(30,70,110,0.35)";
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(HOUSE.x, HOUSE.y + 2, radius - 1, Math.PI * 0.15, Math.PI * 0.85);
    ctx.strokeStyle = "rgba(20,50,85,0.20)";
    ctx.lineWidth = 3;
    ctx.stroke();
  });
  ctx.beginPath();
  ctx.arc(HOUSE.x, HOUSE.y, 5, 0, Math.PI * 2);
  ctx.fillStyle = "#2b6cb0";
  ctx.fill();
  // Hog line, tee line, back line and hacks — all inside the sheet.
  ctx.fillStyle = "rgba(214,69,65,0.80)";
  ctx.fillRect(HOG_LINE_X - 3, SHEET.y, 6, SHEET.height);
  ctx.fillRect(BACK_LINE_X - 2, SHEET.y, 4, SHEET.height);
  ctx.strokeStyle = "rgba(43,108,176,0.55)";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(HOUSE.x, SHEET.y);
  ctx.lineTo(HOUSE.x, SHEET.y + SHEET.height);
  ctx.stroke();
  ctx.fillStyle = "#334155";
  roundRect(ctx, HACK.x - 26, HACK.y - 34, 12, 24, 4); ctx.fill();
  roundRect(ctx, HACK.x - 26, HACK.y + 10, 12, 24, 4); ctx.fill();
  ctx.fillStyle = "rgba(51,65,85,0.70)";
  ctx.font = "600 13px 'Segoe UI', sans-serif";
  ctx.fillText("HOG LINE", HOG_LINE_X - 36, SHEET.y + 22);
  ctx.fillText("HOUSE", HOUSE.x - 28, SHEET.y + 22);
  ctx.fillText("BACK", BACK_LINE_X - 16, SHEET.y + 22);
  ctx.restore();
  roundRect(ctx, SHEET.x, SHEET.y, SHEET.width, SHEET.height, 26);
  ctx.strokeStyle = "rgba(180,225,250,0.8)";
  ctx.lineWidth = 3;
  ctx.stroke();
}

function drawTrail(ctx, stone, alpha) {
  if (stone.trail.length < 2 || alpha <= 0.02) return;
  ctx.save();
  ctx.globalAlpha = alpha;
  for (let i = 1; i < stone.trail.length; i++) {
    const a = stone.trail[i - 1];
    const b = stone.trail[i];
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.strokeStyle = b.swept ? "rgba(25,194,166,0.70)" : "rgba(90,140,175,0.30)";
    ctx.lineWidth = b.swept ? 17 : 7;
    ctx.lineCap = "round";
    ctx.stroke();
  }
  ctx.strokeStyle = "rgba(255,255,255,0.65)";
  ctx.lineWidth = 2;
  for (let i = 4; i < stone.trail.length; i += 5) {
    const p = stone.trail[i];
    if (!p.swept) continue;
    ctx.beginPath();
    ctx.moveTo(p.x - 9, p.y - 7);
    ctx.lineTo(p.x + 9, p.y + 7);
    ctx.moveTo(p.x + 9, p.y - 7);
    ctx.lineTo(p.x - 9, p.y + 7);
    ctx.stroke();
  }
  ctx.restore();
}

export function drawStone(ctx, stone, highlighted, time = 0) {
  const team = TEAMS[stone.team];
  ctx.save();
  ctx.translate(stone.x, stone.y);
  ctx.fillStyle = "rgba(15,42,70,0.34)";
  ctx.beginPath();
  ctx.ellipse(4, 7, STONE_RADIUS + 3, STONE_RADIUS - 3, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "rgba(15,42,70,0.18)";
  ctx.beginPath();
  ctx.ellipse(7, 10, STONE_RADIUS + 6, STONE_RADIUS - 1, 0, 0, Math.PI * 2);
  ctx.fill();
  const granite = ctx.createRadialGradient(-6, -7, 3, 0, 0, STONE_RADIUS + 2);
  granite.addColorStop(0, "#f1f5f9");
  granite.addColorStop(0.55, "#aebfd0");
  granite.addColorStop(1, "#64798f");
  ctx.beginPath();
  ctx.arc(0, 0, STONE_RADIUS, 0, Math.PI * 2);
  ctx.fillStyle = granite;
  ctx.fill();
  ctx.strokeStyle = "rgba(30,50,75,0.55)";
  ctx.lineWidth = 1.6;
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, 0, STONE_RADIUS - 4.5, 0, Math.PI * 2);
  ctx.strokeStyle = "rgba(70,95,120,0.65)";
  ctx.lineWidth = 2.4;
  ctx.stroke();
  // Bevel: lit upper rim, shaded lower rim, one specular glint.
  ctx.beginPath();
  ctx.arc(0, 0, STONE_RADIUS - 1.6, Math.PI * 1.05, Math.PI * 1.95);
  ctx.strokeStyle = "rgba(255,255,255,0.75)";
  ctx.lineWidth = 2.2;
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, 0, STONE_RADIUS - 1.6, Math.PI * 0.1, Math.PI * 0.9);
  ctx.strokeStyle = "rgba(35,55,80,0.45)";
  ctx.stroke();
  ctx.save();
  ctx.rotate(-0.6);
  ctx.fillStyle = "rgba(255,255,255,0.55)";
  ctx.beginPath();
  ctx.ellipse(-7, -10, 5.5, 2.6, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  // Coloured gooseneck handle, turned by the stone's integrated angle.
  ctx.rotate(stone.angle || 0);
  ctx.strokeStyle = team.color;
  ctx.lineWidth = 5;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(-9, 6);
  ctx.quadraticCurveTo(-9, -8, 2, -8);
  ctx.lineTo(10, -8);
  ctx.stroke();
  ctx.fillStyle = team.dark;
  ctx.beginPath();
  ctx.arc(-9, 7, 3.4, 0, Math.PI * 2);
  ctx.arc(10, -8, 3.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(0, 0, 4, 0, Math.PI * 2);
  ctx.fillStyle = team.color;
  ctx.fill();
  ctx.restore();
  if (highlighted) {
    ctx.beginPath();
    ctx.arc(stone.x, stone.y, STONE_RADIUS + 7 + Math.sin(time / 180) * 2, 0, Math.PI * 2);
    ctx.strokeStyle = "rgba(255,209,102,0.95)";
    ctx.lineWidth = 3;
    ctx.stroke();
  }
}

let aimCache = { key: "", sim: null };
function drawAimGuide(ctx, state) {
  const { aim } = state;
  const key = `${state.stones.length}|${aim.angle.toFixed(4)}|${aim.power}|${aim.spin}`;
  if (aimCache.key !== key) {
    aimCache = { key, sim: simulateShot(state.stones, aim.angle, aim.power, aim.spin) };
  }
  const sim = aimCache.sim;
  const ink = TEAMS[state.turn].dark;
  ctx.save();
  ctx.setLineDash([2, 11]);
  ctx.lineCap = "round";
  ctx.beginPath();
  const shown = sim.path.slice(0, Math.max(4, Math.floor(sim.path.length * [1, 0.72, 0.45][state.difficulty ?? 1])));
  shown.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
  ctx.strokeStyle = ink;
  ctx.globalAlpha = 0.85;
  ctx.lineWidth = 4;
  ctx.stroke();
  ctx.globalAlpha = 1;
  ctx.setLineDash([]);
  if ((state.difficulty ?? 1) === 0) {
    ctx.beginPath();
    ctx.arc(sim.end.x, sim.end.y, STONE_RADIUS, 0, Math.PI * 2);
    ctx.strokeStyle = sim.live ? ink : "rgba(214,69,65,0.85)";
    ctx.lineWidth = 2.5;
    ctx.stroke();
  }
  // Name the curve: the dotted line is the predicted curl path, and the
  // arrow shows which way rotation will bend the stone.
  const mid = shown[Math.floor(shown.length * 0.45)] || shown[shown.length - 1];
  if (mid) {
    const label = aim.spin > 0 ? "curl path — stone bends \u2193" : "curl path — stone bends \u2191";
    ctx.font = "700 13px 'Segoe UI', sans-serif";
    const w = ctx.measureText(label).width + 22;
    const lx = Math.max(SHEET.x + 8, Math.min(mid.x - w / 2, SHEET.x + SHEET.width - w - 8));
    const ly = mid.y + (aim.spin > 0 ? -44 : 22);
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

// Gold hammer badge: readable even in a thumbnail.
function drawHammerBadge(ctx, x, y) {
  roundRect(ctx, x, y - 13, 94, 26, 13);
  ctx.fillStyle = "#ffd166";
  ctx.fill();
  ctx.fillStyle = "#5c4300";
  ctx.font = "800 12px 'Segoe UI', sans-serif";
  ctx.fillText("HAMMER", x + 24, y + 4);
  // Little hammer glyph left of the word.
  ctx.save();
  ctx.translate(x + 13, y - 4);
  ctx.rotate(-0.7);
  ctx.fillStyle = "#5c4300";
  ctx.fillRect(-1.5, 0, 3, 11);
  ctx.fillRect(-5, -4, 10, 5);
  ctx.restore();
}

function drawScoreboard(ctx, state) {
  const x = 60;
  const y = 34;
  roundRect(ctx, x, y, 1020, 64, 16);
  ctx.fillStyle = "rgba(6,24,43,0.85)";
  ctx.fill();
  ctx.strokeStyle = "rgba(120,210,240,0.35)";
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.fillStyle = "#e8f7ff";
  ctx.font = "800 25px 'Segoe UI', sans-serif";
  ctx.fillText("AURORA SHEET", x + 22, y + 41);
  TEAMS.forEach((team, i) => {
    const bx = x + 305 + i * 272;
    ctx.fillStyle = team.color;
    ctx.beginPath();
    ctx.arc(bx, y + 32, 11, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#e8f7ff";
    ctx.font = "700 19px 'Segoe UI', sans-serif";
    ctx.fillText(team.name, bx + 20, y + 39);
    ctx.font = "800 30px 'Segoe UI', sans-serif";
    ctx.fillText(String(state.score[i]), bx + 118, y + 42);
    if (state.hammer === i) drawHammerBadge(ctx, bx + 146, y + 32);
  });
  ctx.fillStyle = "#bfe9ff";
  ctx.font = "700 19px 'Segoe UI', sans-serif";
  const endLabel = state.extraEnd ? "EXTRA END" : `END ${Math.min(state.end, ENDS_IN_MATCH)} / ${ENDS_IN_MATCH}`;
  ctx.fillText(endLabel, x + 880, y + 39);
  // Stones remaining, as pips under the sheet.
  TEAMS.forEach((team, i) => {
    const thrownByTeam = state.stones.filter((s) => s.team === i).length;
    const remaining = 8 - Math.min(8, thrownByTeam);
    for (let s = 0; s < 8; s++) {
      ctx.beginPath();
      ctx.arc(150 + s * 30, 668 + i * 30, 9, 0, Math.PI * 2);
      ctx.fillStyle = s < remaining ? team.color : "rgba(120,150,175,0.28)";
      ctx.fill();
    }
    ctx.fillStyle = "#cfeeff";
    ctx.font = "600 14px 'Segoe UI', sans-serif";
    ctx.fillText(team.name, 60, 673 + i * 30);
  });
}

function wrapText(text, width) {
  const words = String(text).split(/\s+/);
  const lines = [];
  let line = "";
  for (const word of words) {
    if ((line + " " + word).trim().length > width && line) {
      lines.push(line);
      line = word;
    } else line = (line + " " + word).trim();
  }
  if (line) lines.push(line);
  return lines;
}

function drawButton(ctx, box, label, active) {
  roundRect(ctx, box.x, box.y, box.w, box.h, 9);
  ctx.fillStyle = active ? "rgba(25,194,166,0.35)" : "rgba(30,70,105,0.55)";
  ctx.fill();
  ctx.strokeStyle = active ? "#19c2a6" : "rgba(120,210,240,0.45)";
  ctx.lineWidth = 1.4;
  ctx.stroke();
  ctx.fillStyle = "#e8f7ff";
  ctx.font = "700 13px 'Segoe UI', sans-serif";
  ctx.textAlign = "center";
  ctx.fillText(label, box.x + box.w / 2, box.y + box.h / 2 + 4.5);
  ctx.textAlign = "left";
}

function drawSidePanel(ctx, state) {
  const x = PANEL_X;
  const y = 118;
  roundRect(ctx, x, y, 168, 520, 18);
  ctx.fillStyle = "rgba(6,24,43,0.85)";
  ctx.fill();
  ctx.strokeStyle = "rgba(120,210,240,0.35)";
  ctx.stroke();
  ctx.fillStyle = "#e8f7ff";
  ctx.font = "800 17px 'Segoe UI', sans-serif";
  ctx.fillText("CALL", x + 16, y + 32);
  ctx.fillStyle = "#9fd8ef";
  ctx.font = "700 12px 'Segoe UI', sans-serif";
  ctx.fillText((state.mode ?? "ai") === "2p" ? "2P hotseat" : "vs AI", x + 64, y + 32);
  ctx.fillStyle = "#e8f7ff";
  ctx.font = "600 14px 'Segoe UI', sans-serif";
  wrapText(state.message, 19).slice(0, 5).forEach((line, i) => {
    ctx.fillText(line, x + 16, y + 58 + i * 20);
  });
  if (state.phase === "aim" && isHumanControlled(state.mode ?? "ai", state.turn)) {
    const weight = Math.round((state.aim.power - POWER_MIN) / (POWER_MAX - POWER_MIN) * 100);
    ctx.fillStyle = TEAMS[state.turn].color;
    ctx.font = "800 13px 'Segoe UI', sans-serif";
    ctx.fillText((state.mode ?? "ai") === "2p"
      ? `${TEAMS[state.turn].name} · Player ${state.turn + 1}`
      : "You to play", x + 16, y + 142);
    ctx.fillStyle = "#9fd8ef";
    ctx.font = "700 12px 'Segoe UI', sans-serif";
    ctx.fillText("WEIGHT", x + 16, y + 160);
    roundRect(ctx, x + 16, y + 168, 136, 14, 7);
    ctx.fillStyle = "rgba(120,170,200,0.3)";
    ctx.fill();
    roundRect(ctx, x + 16, y + 168, Math.max(8, 136 * weight / 100), 14, 7);
    ctx.fillStyle = weight > 78 ? "#f2604c" : weight > 48 ? "#ffd166" : "#19c2a6";
    ctx.fill();
    ctx.fillStyle = "#e8f7ff";
    ctx.font = "700 15px 'Segoe UI', sans-serif";
    ctx.fillText(`${weightLabel(state.aim.power)} · ${weight}%`, x + 16, y + 204);
    ctx.fillStyle = "#9fd8ef";
    ctx.font = "600 11px 'Segoe UI', sans-serif";
    ["Mouse aim · wheel weight", "Dotted line = curl path", "A/D spin · click deliver",
     "Hold SPACE / SWEEP: farther", "& straighter · ? = help"].forEach((line, i) => {
      ctx.fillText(line, x + 16, y + 222 + i * 14);
    });
  }
  if (state.phase === "sliding") {
    ctx.fillStyle = state.sweeping ? "#19c2a6" : "#9fd8ef";
    ctx.font = "800 17px 'Segoe UI', sans-serif";
    const humanBrush = state.running
      && isHumanControlled(state.mode ?? "ai", state.running.team);
    ctx.fillText(state.sweeping ? "SWEEPING!" : humanBrush ? "Hold SPACE!" : "EMBER brushes…", x + 16, y + 210);
    ctx.font = "600 13px 'Segoe UI', sans-serif";
    ctx.fillStyle = "#cfeeff";
    ctx.fillText("brush: farther,", x + 16, y + 234);
    ctx.fillText("straighter line.", x + 16, y + 254);
    ctx.fillText("Release: it curls.", x + 16, y + 274);
  }
  // Club scoreboard: one column per end, totals at the right.
  const sy = 572;
  ctx.fillStyle = "#9fd8ef";
  ctx.font = "700 12px 'Segoe UI', sans-serif";
  ctx.fillText("SCORECARD", x + 16, sy);
  const colW = 24;
  const gx = x + 16;
  ctx.font = "700 12px 'Segoe UI', sans-serif";
  for (let e = 0; e < ENDS_IN_MATCH; e++) {
    ctx.fillStyle = e + 1 === Math.min(state.end, ENDS_IN_MATCH) && state.phase !== "matchOver" ? "#ffd166" : "#7fb6cf";
    ctx.fillText(String(e + 1), gx + 34 + e * colW, sy + 18);
  }
  ctx.fillStyle = "#7fb6cf";
  ctx.fillText("T", gx + 34 + ENDS_IN_MATCH * colW, sy + 18);
  TEAMS.forEach((team, i) => {
    const ry = sy + 36 + i * 19;
    ctx.fillStyle = team.color;
    ctx.beginPath();
    ctx.arc(gx + 6, ry - 4, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#cfeeff";
    ctx.font = "600 13px 'Segoe UI', sans-serif";
    for (let e = 0; e < ENDS_IN_MATCH; e++) {
      const r = state.endScores[e];
      const cell = r ? (r.team === i ? String(r.points) : r.team === -1 ? "0" : "·") : "—";
      ctx.fillText(cell, gx + 34 + e * colW, ry);
    }
    ctx.font = "800 14px 'Segoe UI', sans-serif";
    ctx.fillStyle = "#e8f7ff";
    ctx.fillText(String(state.score[i]), gx + 34 + ENDS_IN_MATCH * colW, ry);
  });
  // Clickable controls.
  const labels = {
    help: "?",
    turn: state.aim.spin > 0 ? "Turn: in-turn ↻" : "Turn: out-turn ↺",
    mode: `Mode: ${modeLabel(state.mode ?? "ai")}`,
    difficulty: (state.mode ?? "ai") === "2p"
      ? "Level: — (2P)"
      : `Level: ${["Rookie", "Club", "Pro"][state.difficulty ?? 1]}`,
    mute: state.muted ? "Unmute" : "Mute",
    restart: state.confirmRestartUntil > (state.now ?? 0) ? "Sure?" : "Restart",
    sweep: state.sweeping ? "SWEEPING!" : "Hold: SWEEP",
  };
  for (const box of BUTTONS) {
    drawButton(ctx, box, labels[box.id], (box.id === "sweep" && state.sweeping) || (box.id === "help" && state.showHelp));
  }
}

function drawBanner(ctx, state) {
  if (!state.banner) return;
  // Parked over the delivery end so the house stays visible.
  ctx.save();
  roundRect(ctx, 150, 292, 560, 152, 22);
  ctx.fillStyle = "rgba(5,20,36,0.90)";
  ctx.fill();
  ctx.strokeStyle = "rgba(255,209,102,0.65)";
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.textAlign = "center";
  ctx.fillStyle = "#ffd166";
  ctx.font = "800 32px 'Segoe UI', sans-serif";
  ctx.fillText(state.banner.title, 430, 348);
  ctx.fillStyle = "#e8f7ff";
  ctx.font = "600 18px 'Segoe UI', sans-serif";
  ctx.fillText(state.banner.sub, 430, 386);
  ctx.font = "600 14px 'Segoe UI', sans-serif";
  ctx.fillStyle = "#9fd8ef";
  ctx.fillText(state.banner.hint, 430, 416);
  ctx.restore();
}

// House inset: magnified button area for judging shot stone.
function drawHouseInset(ctx, state) {
  const cx = 168;
  const cy = 222;
  const r = 66;
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fillStyle = "rgba(234,246,251,0.96)";
  ctx.fill();
  ctx.clip();
  const scale = r / (HOUSE.radii[0] + 26);
  const ringColors = ["#2b6cb0", "#f7fafc", "#d64541", "#f7fafc"];
  HOUSE.radii.forEach((radius, i) => {
    ctx.beginPath();
    ctx.arc(cx, cy, radius * scale, 0, Math.PI * 2);
    ctx.fillStyle = ringColors[i];
    ctx.fill();
  });
  for (const stone of state.stones) {
    if (!stone.live || distanceToButton(stone) > HOUSE.radii[0] + 30) continue;
    ctx.beginPath();
    ctx.arc(cx + (stone.x - HOUSE.x) * scale, cy + (stone.y - HOUSE.y) * scale,
      STONE_RADIUS * scale, 0, Math.PI * 2);
    ctx.fillStyle = TEAMS[stone.team].color;
    ctx.fill();
    ctx.strokeStyle = "rgba(20,40,60,0.6)";
    ctx.stroke();
  }
  ctx.restore();
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.strokeStyle = "rgba(120,210,240,0.8)";
  ctx.lineWidth = 2.5;
  ctx.stroke();
  ctx.fillStyle = "rgba(51,65,85,0.85)";
  ctx.font = "700 11px 'Segoe UI', sans-serif";
  ctx.textAlign = "center";
  ctx.fillText("HOUSE ×2", cx, cy + r + 16);
  ctx.textAlign = "left";
}


// The brush, working in front of the running stone. While sweeping it
// oscillates hard across the line and throws ice spray; parked to the side
// (faded) when nobody is brushing, so the difference is unmistakable.
// Spray is a pure function of `time` — screenshot renders stay deterministic.
function drawBrush(ctx, state, time) {
  const stone = state.running;
  if (!stone || speedOf(stone) <= 20) return;
  const speed = speedOf(stone);
  const dx = stone.vx / speed;
  const dy = stone.vy / speed;
  const sweeping = state.sweeping;
  const sway = sweeping ? Math.sin(time / 48) * 19 : 0;
  const side = sweeping ? 0 : 40;
  const cx = stone.x + dx * 42 - dy * (sway + side);
  const cy = stone.y + dy * 42 + dx * (sway + side);
  const team = TEAMS[stone.team];
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(Math.atan2(dy, dx));
  ctx.globalAlpha = sweeping ? 1 : 0.5;
  // Cast shadow of head and handle.
  ctx.fillStyle = "rgba(15,42,70,0.30)";
  ctx.beginPath();
  ctx.ellipse(5, 8, 15, 30, 0, 0, Math.PI * 2);
  ctx.fill();
  // Handle angling back over the stone, grip at the far end.
  ctx.strokeStyle = "#8a5a33";
  ctx.lineWidth = 7;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(-64, -58);
  ctx.stroke();
  ctx.strokeStyle = "#5d3c20";
  ctx.lineWidth = 9;
  ctx.beginPath();
  ctx.moveTo(-52, -47);
  ctx.lineTo(-64, -58);
  ctx.stroke();
  // Brush head: team pad across the line, bristle stripes on its face.
  roundRect(ctx, -10, -28, 20, 56, 6);
  ctx.fillStyle = sweeping ? team.color : "#c9a86a";
  ctx.fill();
  ctx.strokeStyle = "rgba(20,40,60,0.65)";
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.strokeStyle = "rgba(255,255,255,0.75)";
  ctx.lineWidth = 2.4;
  for (let y = -21; y <= 21; y += 7) {
    ctx.beginPath();
    ctx.moveTo(-6, y);
    ctx.lineTo(6, y);
    ctx.stroke();
  }
  if (sweeping) {
    // Ice spray kicked up behind and beside the head.
    for (let i = 0; i < 38; i++) {
      const back = 12 + ((i * 29 + Math.floor(time / 13) * 11) % 64);
      const lat = Math.sin(i * 2.39 + Math.floor(time / 40)) * 38;
      const r = 1.8 + ((i * 17) % 10) / 4;
      ctx.globalAlpha = Math.max(0.18, 0.95 - back / 85);
      ctx.fillStyle = "rgba(70,130,175,0.55)";
      ctx.beginPath();
      ctx.arc(-back + 1.6, lat + 2, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#ffffff";
      ctx.beginPath();
      ctx.arc(-back, lat, r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 0.8;
    ctx.strokeStyle = "rgba(90,150,195,0.8)";
    ctx.lineWidth = 2.4;
    for (let i = 0; i < 6; i++) {
      const lat = -26 + i * 10.5;
      const back = 16 + ((i * 23 + Math.floor(time / 16) * 9) % 34);
      ctx.beginPath();
      ctx.moveTo(-back, lat);
      ctx.lineTo(-back - 13, lat + (i % 2 ? 3 : -3));
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    // Oscillation chevrons at both ends of the stroke.
    ctx.fillStyle = team.dark;
    for (const dir of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(0, dir * 48);
      ctx.lineTo(-10, dir * 36);
      ctx.lineTo(10, dir * 36);
      ctx.closePath();
      ctx.fill();
    }
  }
  ctx.restore();
  if (sweeping) {
    // Name it on the ice, so a still frame reads as sweeping too.
    ctx.save();
    ctx.font = "800 13px 'Segoe UI', sans-serif";
    const label = "SWEEPING!";
    const w = ctx.measureText(label).width + 22;
    const lx = Math.max(SHEET.x + 6, Math.min(cx - w / 2, SHEET.x + SHEET.width - w - 6));
    const ly = Math.max(SHEET.y + 6, cy - 78);
    roundRect(ctx, lx, ly, w, 24, 12);
    ctx.fillStyle = "rgba(5,20,36,0.85)";
    ctx.fill();
    ctx.strokeStyle = team.color;
    ctx.lineWidth = 1.6;
    ctx.stroke();
    ctx.fillStyle = "#ffffff";
    ctx.textAlign = "center";
    ctx.fillText(label, lx + w / 2, ly + 16);
    ctx.restore();
  }
}

function drawParticles(ctx, state) {
  for (const p of state.particles || []) {
    ctx.save();
    ctx.globalAlpha = Math.max(0, p.life);
    if (p.ring) {
      ctx.beginPath();
      ctx.arc(p.x, p.y, (1 - p.life) * 46 + 8, 0, Math.PI * 2);
      ctx.strokeStyle = "rgba(255,255,255,0.8)";
      ctx.lineWidth = 2;
      ctx.stroke();
    } else {
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(p.x, p.y, 2.6, 2.6);
    }
    ctx.restore();
  }
}


// How-to overlay: shown on the first screen and via the ? button / H key.
// Screenshot scenes keep it closed, so the sheet stays clean there.
function drawHelp(ctx, state) {
  if (!state.showHelp) return;
  ctx.save();
  ctx.fillStyle = "rgba(3,12,22,0.62)";
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  const x = 238, y = 104, w = 724, h = 512;
  roundRect(ctx, x, y, w, h, 22);
  const panel = ctx.createLinearGradient(x, y, x, y + h);
  panel.addColorStop(0, "rgba(10,38,60,0.97)");
  panel.addColorStop(1, "rgba(5,20,36,0.97)");
  ctx.fillStyle = panel;
  ctx.fill();
  ctx.strokeStyle = "rgba(120,210,240,0.65)";
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = "#ffd166";
  ctx.font = "800 29px 'Segoe UI', sans-serif";
  ctx.fillText("How to play — Aurora Sheet", x + 34, y + 52);
  ctx.fillStyle = "#9fd8ef";
  ctx.font = "600 15px 'Segoe UI', sans-serif";
  ctx.fillText("4 ends · 8 stones each · closest to the button scores", x + 34, y + 80);
  const rows = [
    ["Aim", "mouse sets the line · wheel or \u2191\u2193 sets the weight"],
    ["Curl path", "the dotted line predicts the bend — A / D flips the spin"],
    ["Deliver", "click or Space (touch: drag to aim, double-tap)"],
    ["Sweep!", "HOLD Space or the Hold: SWEEP button while it slides"],
    ["", "brushing carries the stone farther and holds it straighter;"],
    ["", "release the brush and it bites and curls. Timing is the skill."],
    ["Scoring", "only the closest side scores, one per stone beating theirs"],
    ["Rules", "hammer throws last · short of the hog line is removed ·"],
    ["", "early guards are protected (free guard zone) · tie = extra end"],
    ["Mode", "Mode button: vs the EMBER AI, or 2P hotseat (Player 2 = EMBER,"],
    ["", "same controls — pass the mouse each stone)"],
    ["Keys", "1/2/3 difficulty (vs AI) · M mute · R restart (twice) · ? help"],
  ];
  rows.forEach(([key, text], i) => {
    const ry = y + 122 + i * 29;
    if (key) {
      ctx.fillStyle = "#19c2a6";
      ctx.font = "800 16px 'Segoe UI', sans-serif";
      ctx.fillText(key, x + 34, ry);
    }
    ctx.fillStyle = "#e8f7ff";
    ctx.font = "600 16px 'Segoe UI', sans-serif";
    ctx.fillText(text, x + 150, ry);
  });
  ctx.fillStyle = "#ffd166";
  ctx.font = "700 15px 'Segoe UI', sans-serif";
  ctx.textAlign = "center";
  ctx.fillText("Click anywhere or press Esc to close — good curling!", x + w / 2, y + h - 26);
  ctx.restore();
}

export function render(ctx, state, time) {
  state.now = time;
  drawBackdrop(ctx, time);
  drawSheet(ctx);
  // Only the running stone's trail at full strength; the last stone's fades.
  for (const stone of state.stones) {
    if (stone === state.running) drawTrail(ctx, stone, 1);
    else if (stone.trailFade > 0) drawTrail(ctx, stone, stone.trailFade * 0.5);
  }
  if (state.phase === "aim" && isHumanControlled(state.mode ?? "ai", state.turn)) drawAimGuide(ctx, state);
  const result = scoreEnd(state.stones);
  for (const stone of state.stones) {
    if (stone.live) drawStone(ctx, stone, stone === state.countingStone, time);
  }
  // Number badges on every counting stone.
  result.counting.forEach((entry, i) => {
    const s = entry.stone;
    ctx.beginPath();
    ctx.arc(s.x + 14, s.y - 14, 9, 0, Math.PI * 2);
    ctx.fillStyle = "#ffd166";
    ctx.fill();
    ctx.fillStyle = "#5c4300";
    ctx.font = "800 11px 'Segoe UI', sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(String(i + 1), s.x + 14, s.y - 10);
    ctx.textAlign = "left";
  });
  if (state.phase === "aim") {
    // Waiting stone at the hack, plain — the gold ring means shot stone only.
    drawStone(ctx, { team: state.turn, x: HACK.x, y: HACK.y, spin: state.aim.spin, angle: state.aim.spin * 0.7 }, false, time);
  }
  if (state.phase === "sliding") drawBrush(ctx, state, time);
  drawParticles(ctx, state);
  drawHouseInset(ctx, state);
  drawScoreboard(ctx, state);
  drawSidePanel(ctx, state);
  drawBanner(ctx, state);
  if (result.team >= 0) {
    const shot = result.counting[0];
    const metres = (shot.dist / 95).toFixed(2);
    ctx.fillStyle = "rgba(5,20,36,0.78)";
    roundRect(ctx, 500, 652, 480, 34, 17);
    ctx.fill();
    ctx.fillStyle = "#ffd166";
    ctx.font = "700 15px 'Segoe UI', sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(
      `${TEAMS[result.team].name} lying ${result.points} · shot stone ${metres} m from button`,
      740, 674);
    ctx.textAlign = "left";
  }
  drawHelp(ctx, state);
}
