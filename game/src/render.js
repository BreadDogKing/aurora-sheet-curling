// All drawing: aurora-lit ice, the house, stones, brush trails and scoreboard.
import { BACK_LINE_X, ENDS_IN_MATCH, HACK, HOG_LINE_X, HOUSE, SHEET, STONE_RADIUS, TEAMS, VIEW, WEIGHT_LABELS } from "./config.js";
import { distanceToButton, simulateShot, speedOf } from "./physics.js";

const pebbles = Array.from({ length: 900 }, (_, i) => ({
  x: SHEET.x + ((i * 7919) % SHEET.width),
  y: SHEET.y + ((i * 104729) % SHEET.height),
  r: 0.8 + ((i * 31) % 10) / 7,
  a: 0.05 + ((i * 17) % 10) / 90,
}));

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

function drawSheet(ctx) {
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
  // Centre line and side lines.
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
  });
  ctx.beginPath();
  ctx.arc(HOUSE.x, HOUSE.y, 5, 0, Math.PI * 2);
  ctx.fillStyle = "#2b6cb0";
  ctx.fill();
  // Hog line, tee line, back line and hacks.
  ctx.fillStyle = "rgba(214,69,65,0.75)";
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
  ctx.fillStyle = "rgba(51,65,85,0.65)";
  ctx.font = "600 13px 'Segoe UI', sans-serif";
  ctx.fillText("HOG LINE", HOG_LINE_X - 34, SHEET.y + 22);
  ctx.fillText("HOUSE", HOUSE.x - 28, SHEET.y + 22);
  ctx.restore();
  roundRect(ctx, SHEET.x, SHEET.y, SHEET.width, SHEET.height, 26);
  ctx.strokeStyle = "rgba(180,225,250,0.8)";
  ctx.lineWidth = 3;
  ctx.stroke();
}

function drawTrail(ctx, stone) {
  if (stone.trail.length < 2) return;
  for (let i = 1; i < stone.trail.length; i++) {
    const a = stone.trail[i - 1];
    const b = stone.trail[i];
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.strokeStyle = b.swept ? "rgba(25,194,166,0.55)" : "rgba(90,140,175,0.30)";
    ctx.lineWidth = b.swept ? 13 : 7;
    ctx.lineCap = "round";
    ctx.stroke();
  }
  // Brush head marks where sweeping polished the ice.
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
}

export function drawStone(ctx, stone, highlighted) {
  const team = TEAMS[stone.team];
  ctx.save();
  ctx.translate(stone.x, stone.y);
  ctx.fillStyle = "rgba(20,50,80,0.28)";
  ctx.beginPath();
  ctx.ellipse(3, 6, STONE_RADIUS + 2, STONE_RADIUS - 3, 0, 0, Math.PI * 2);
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
  // Coloured handle, turned by the stone's spin.
  const turn = (stone.x + stone.y) / 90 + stone.spin * 0.7;
  ctx.rotate(turn);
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
    ctx.arc(stone.x, stone.y, STONE_RADIUS + 7 + Math.sin(performance.now() / 180) * 2, 0, Math.PI * 2);
    ctx.strokeStyle = "rgba(255,209,102,0.95)";
    ctx.lineWidth = 3;
    ctx.stroke();
  }
}

function drawAimGuide(ctx, state) {
  const { aim } = state;
  const sim = simulateShot(state.stones, aim.angle, aim.power, aim.spin);
  ctx.save();
  ctx.setLineDash([2, 11]);
  ctx.lineCap = "round";
  ctx.beginPath();
  const shown = sim.path.slice(0, Math.max(4, Math.floor(sim.path.length * [1, 0.72, 0.45][state.difficulty ?? 1])));
  shown.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
  ctx.strokeStyle = "rgba(11,110,93,0.75)";
  ctx.lineWidth = 4;
  ctx.stroke();
  ctx.setLineDash([]);
  if ((state.difficulty ?? 1) === 0) {
  ctx.beginPath();
  ctx.arc(sim.end.x, sim.end.y, STONE_RADIUS, 0, Math.PI * 2);
  ctx.strokeStyle = sim.live ? "rgba(11,110,93,0.8)" : "rgba(214,69,65,0.85)";
  ctx.lineWidth = 2.5;
  ctx.stroke();
  }
  ctx.restore();
}

function drawScoreboard(ctx, state) {
  const x = 70;
  const y = 34;
  roundRect(ctx, x, y, 1010, 64, 16);
  ctx.fillStyle = "rgba(6,24,43,0.82)";
  ctx.fill();
  ctx.strokeStyle = "rgba(120,210,240,0.35)";
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.fillStyle = "#e8f7ff";
  ctx.font = "800 25px 'Segoe UI', sans-serif";
  ctx.fillText("AURORA SHEET", x + 22, y + 41);
  TEAMS.forEach((team, i) => {
    const bx = x + 330 + i * 250;
    ctx.fillStyle = team.color;
    ctx.beginPath();
    ctx.arc(bx, y + 32, 11, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#e8f7ff";
    ctx.font = "700 19px 'Segoe UI', sans-serif";
    ctx.fillText(team.name, bx + 20, y + 39);
    ctx.font = "800 30px 'Segoe UI', sans-serif";
    ctx.fillText(String(state.score[i]), bx + 128, y + 42);
    if (state.hammer === i) {
      ctx.font = "700 15px 'Segoe UI', sans-serif";
      ctx.fillStyle = "#ffd166";
      ctx.fillText("🔨", bx + 158, y + 39);
    }
  });
  ctx.fillStyle = "#bfe9ff";
  ctx.font = "700 19px 'Segoe UI', sans-serif";
  ctx.fillText(`END ${Math.min(state.end, ENDS_IN_MATCH)} / ${ENDS_IN_MATCH}`, x + 872, y + 39);
  // Stones remaining, as pips under the sheet.
  TEAMS.forEach((team, i) => {
    const thrownByTeam = state.stones.filter((s) => s.team === i).length
      + (state.phase === "aim" && state.turn === i ? 0 : 0);
    const remaining = 8 - Math.min(8, thrownByTeam);
    for (let s = 0; s < 8; s++) {
      ctx.beginPath();
      ctx.arc(150 + s * 30, 668 + i * 30, 9, 0, Math.PI * 2);
      ctx.fillStyle = s < remaining ? team.color : "rgba(120,150,175,0.28)";
      ctx.fill();
    }
    ctx.fillStyle = "#cfeeff";
    ctx.font = "600 14px 'Segoe UI', sans-serif";
    ctx.fillText(team.name, 70, 673 + i * 30);
  });
}

function drawSidePanel(ctx, state) {
  const x = 1104;
  const y = 118;
  roundRect(ctx, x, y, 150, 520, 18);
  ctx.fillStyle = "rgba(6,24,43,0.82)";
  ctx.fill();
  ctx.strokeStyle = "rgba(120,210,240,0.35)";
  ctx.stroke();
  ctx.fillStyle = "#e8f7ff";
  ctx.font = "800 17px 'Segoe UI', sans-serif";
  ctx.fillText("CALL", x + 18, y + 34);
  ctx.font = "600 14.5px 'Segoe UI', sans-serif";
  const lines = wrapText(state.message, 17);
  lines.slice(0, 7).forEach((line, i) => ctx.fillText(line, x + 18, y + 62 + i * 21));
  if (state.phase === "aim" && state.turn === 0) {
    const weight = Math.round((state.aim.power - 205) / 225 * 100);
    ctx.fillStyle = "#9fd8ef";
    ctx.font = "700 13px 'Segoe UI', sans-serif";
    ctx.fillText("WEIGHT", x + 18, y + 252);
    roundRect(ctx, x + 18, y + 262, 114, 14, 7);
    ctx.fillStyle = "rgba(120,170,200,0.3)";
    ctx.fill();
    roundRect(ctx, x + 18, y + 262, Math.max(8, 114 * weight / 100), 14, 7);
    ctx.fillStyle = weight > 78 ? "#f2604c" : weight > 48 ? "#ffd166" : "#19c2a6";
    ctx.fill();
    ctx.fillStyle = "#e8f7ff";
    ctx.font = "700 15px 'Segoe UI', sans-serif";
    const label = WEIGHT_LABELS[Math.min(WEIGHT_LABELS.length - 1, Math.floor(weight / 100 * WEIGHT_LABELS.length))];
    ctx.fillText(`${label} · ${weight}%`, x + 18, y + 300);
    ctx.font = "600 14px 'Segoe UI', sans-serif";
    ctx.fillText(state.aim.spin > 0 ? "Turn: in-turn ↻" : "Turn: out-turn ↺", x + 18, y + 330);
    ctx.fillStyle = "#9fd8ef";
    ctx.font = "600 12.5px 'Segoe UI', sans-serif";
    ["Mouse aim, wheel weight", "A/D turn, click deliver", "Hold Space to sweep"].forEach((line, i) => {
      ctx.fillText(line, x + 18, y + 346 + i * 16);
    });
  }
  if (state.phase === "sliding") {
    ctx.fillStyle = state.sweeping ? "#19c2a6" : "#9fd8ef";
    ctx.font = "800 16px 'Segoe UI', sans-serif";
    ctx.fillText(state.sweeping ? "SWEEPING!" : "Hold SPACE", x + 18, y + 270);
    ctx.font = "600 13px 'Segoe UI', sans-serif";
    ctx.fillStyle = "#cfeeff";
    ctx.fillText("to bend the line", x + 18, y + 294);
    ctx.fillText("and carry farther", x + 18, y + 314);
  }
  // End-by-end scorecard.
  ctx.fillStyle = "#9fd8ef";
  ctx.font = "700 13px 'Segoe UI', sans-serif";
  ctx.fillText("SCORECARD", x + 18, y + 404);
  ctx.font = "600 13px 'Segoe UI', sans-serif";
  for (let e = 0; e < ENDS_IN_MATCH; e++) {
    const r = state.endScores[e];
    ctx.fillStyle = e + 1 === Math.min(state.end, ENDS_IN_MATCH) && state.phase !== "matchOver" ? "#ffd166" : "#cfeeff";
    ctx.fillText(`End ${e + 1}`, x + 18, y + 424 + e * 17);
    ctx.fillText(r ? (r.team === -1 ? "blank" : `${TEAMS[r.team].name} +${r.points}`) : "—", x + 66, y + 424 + e * 17);
  }
  ctx.fillStyle = "#7fb6cf";
  ctx.font = "600 11.5px 'Segoe UI', sans-serif";
  ctx.fillText(`${["Rookie", "Club", "Pro"][state.difficulty ?? 1]} (1/2/3) · M mute`, x + 18, y + 492);
  ctx.fillText("R: restart match", x + 18, y + 510);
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

function drawBanner(ctx, state) {
  if (!state.banner) return;
  ctx.save();
  roundRect(ctx, 330, 300, 620, 150, 22);
  ctx.fillStyle = "rgba(5,20,36,0.88)";
  ctx.fill();
  ctx.strokeStyle = "rgba(255,209,102,0.65)";
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.textAlign = "center";
  ctx.fillStyle = "#ffd166";
  ctx.font = "800 34px 'Segoe UI', sans-serif";
  ctx.fillText(state.banner.title, 640, 356);
  ctx.fillStyle = "#e8f7ff";
  ctx.font = "600 19px 'Segoe UI', sans-serif";
  ctx.fillText(state.banner.sub, 640, 394);
  ctx.font = "600 15px 'Segoe UI', sans-serif";
  ctx.fillStyle = "#9fd8ef";
  ctx.fillText(state.banner.hint, 640, 424);
  ctx.restore();
}

export function render(ctx, state, time) {
  drawBackdrop(ctx, time);
  drawSheet(ctx);
  for (const stone of state.stones) drawTrail(ctx, stone);
  if (state.phase === "aim" && state.turn === 0) drawAimGuide(ctx, state);
  const counting = state.countingStone;
  for (const stone of state.stones) {
    if (stone.live) drawStone(ctx, stone, stone === counting);
  }
  if (state.phase === "aim") {
    drawStone(ctx, { team: state.turn, x: HACK.x, y: HACK.y, spin: state.aim.spin }, true);
  }
  if (state.phase === "sliding" && state.running && speedOf(state.running) > 20) {
    const brushX = state.running.x + 34;
    ctx.save();
    ctx.translate(brushX, state.running.y + (state.sweeping ? Math.sin(time / 45) * 13 : 0));
    ctx.rotate(0.5);
    ctx.fillStyle = "#8a5a33";
    roundRect(ctx, -3, -52, 6, 58, 3);
    ctx.fill();
    ctx.fillStyle = state.sweeping ? "#ffd166" : "#c9a86a";
    roundRect(ctx, -17, 2, 34, 13, 4);
    ctx.fill();
    ctx.restore();
  }
  drawScoreboard(ctx, state);
  drawSidePanel(ctx, state);
  drawBanner(ctx, state);
  if (state.countingStone) {
    ctx.fillStyle = "rgba(5,20,36,0.75)";
    roundRect(ctx, 560, 652, 360, 34, 17);
    ctx.fill();
    ctx.fillStyle = "#ffd166";
    ctx.font = "700 15px 'Segoe UI', sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(`Shot stone: ${TEAMS[state.countingStone.team].name} · ${Math.round(distanceToButton(state.countingStone))} from button`, 740, 674);
    ctx.textAlign = "left";
  }
}
