// Rink viewport, vertical ice sheet, frost trails, granite stones, dual sweepers, stopwatch & caliper.
import { BACK_LINE_X, HACK, HACK_CAM_X as KCX, HOG_LINE_X, HOUSE, HOUSE_CAM_X as HCX, NEAR_HOG_LINE_X as NHX, SHEET, STONE_RADIUS as SR, iceInfo as ii, teamInfo as ti } from "./config.js";
import { iceCellAt, speedOf } from "./physics.js";
import { isHumanControlled } from "./match.js";
import { HOUSE_RINGS, K, bf, ci, clp, crystal, font, lgrad, ln, rgrad, rr, txt } from "./ui.js";

export const CAMERA_SCALE = 0.88, OVERVIEW_SCALE = 0.19, SHEET_CY = 386;
export const SHEET_SCREEN = { x: 268, y: 64, w: 744, h: 644, width: 744, height: 644 };
export const SCROLL_TRACK = { x: 984, y: 86, w: 14, h: 600 };
export const EDGE_CHIPS = { top: { id: "chipHouse", x: 278, y: 76, w: 123, h: 26 }, bottom: { id: "chipHack", x: 278, y: 670, w: 123, h: 26 } };

export function paintVerticalIce(c, ice, wear = 0) {
  const W = SHEET.height, H = SHEET.width, uOf = (wy) => wy - SHEET.y, vOf = (wx) => SHEET.x + H - wx, cu = uOf(HOUSE.y), hv = vOf(HOUSE.x);
  c.fillStyle = lgrad(c, 0, 0, 0, H, 0, "#FBFEFF", 0.5, ice.tint, 1, ice.bot); c.fillRect(0, 0, W, H);
  if (wear > 0.12) {
    c.fillStyle = lgrad(c, cu - 115, 0, cu + 115, 0, 0, "rgba(186,224,245,0)", 0.5, `rgba(125,184,218,${(wear * 0.16).toFixed(3)})`, 1, "rgba(186,224,245,0)");
    c.fillRect(cu - 115, hv, 230, vOf(HACK.x) - hv);
  }
  const glz = ice.id === "glaze", pa = glz ? 0.55 : ice.id === "swing" ? 1.35 : 1;
  c.fillStyle = wA(glz ? 0.72 : 0.5);
  for (let k = 0; k < (glz ? 8 : 5); k++) { const y0 = 150 + k * (glz ? 420 : 680); c.beginPath(); c.moveTo(0, y0); c.lineTo(W, y0 - 160); c.lineTo(W, y0 - 75); c.lineTo(0, y0 + 85); c.closePath(); c.fill(); }
  for (let i = 0; i < 1350; i++) ci(c, (i * 104729) % W, H - (i * 7919) % H, 0.75 + ((i * 31) % 9) / 8, `rgba(56,128,172,${((0.04 + ((i * 17) % 9) / 110) * pa).toFixed(3)})`);
  const fT = vOf(HOUSE.x - HOUSE.radii[0]), fB = vOf(HOG_LINE_X);
  c.fillStyle = "rgba(56,189,248,0.11)"; c.fillRect(0, fT, W, fB - fT);
  c.save(); c.translate(16, (fT + fB) / 2); c.rotate(-1.5708); txt(c, "FREE GUARD ZONE", 0, 0, 700, 12, dA(0.54), "center"); c.restore();
  for (let wx = NHX + 240; wx < HOG_LINE_X - 80; wx += 240) {
    const v = vOf(wx), m = `${Math.round((HOUSE.x - wx) / 72)}m`;
    ln(c, 0, v, 12, v, dA(0.24), 1.4); ln(c, W - 12, v, W, v, dA(0.24), 1.4);
    txt(c, m, 16, v + 4, 700, 11, dA(0.54)); txt(c, m, W - 16, v + 4, 700, 11, dA(0.54), "right");
  }
  ln(c, cu, 0, cu, H, bA(0.32), 2); HOUSE.radii.forEach((rad, i) => ci(c, cu, hv, rad, HOUSE_RINGS[i], K.bdrS, 1.6));
  ci(c, cu, hv, 5.5, K.teal); ln(c, 0, hv, W, hv, K.c45, 2.4);
  c.fillStyle = bA(0.52); c.fillRect(0, vOf(NHX) - 2.2, W, 4.4);
  c.fillStyle = K.pri; c.fillRect(0, fB - 3, W, 6); c.fillRect(0, vOf(BACK_LINE_X) - 2, W, 4);
  const hV = vOf(HACK.x - 18), lc = "rgba(8,47,73,0.72)";
  bf(c, cu - 38, hV - 6.5, 28, 13, 4, K.muted); bf(c, cu + 10, hV - 6.5, 28, 13, 4, K.muted);
  [["NEAR HOG", vOf(NHX) - 9], ["HOG LINE", fB - 9], ["BACK", vOf(BACK_LINE_X) - 8]].forEach(([t, y]) => txt(c, t, W - 12, y, 700, 12.5, lc, "right"));
  txt(c, "HOUSE", 12, hv - HOUSE.radii[0] - 9, 700, 12.5, lc); txt(c, "HACK", 12, vOf(HACK.x) + 24, 700, 12.5, lc);
}

export function drawRinkViewport(c, st, view, dpr, w2s, wear = 0) {
  const { s, camX } = view, ice = ii(st), hw = (SHEET.height / 2) * s, iL = 640 - hw, iR = 640 + hw;
  const iT = SHEET_CY - (SHEET.x + SHEET.width - camX) * s, iB = SHEET_CY - (SHEET.x - camX) * s;
  c.save(); rr(c, SS.x, SS.y, SS.w, SS.h, 16); c.clip();
  c.fillStyle = lgrad(c, SS.x, 0, SS.x + SS.w, 0, 0, "#AECFE5", 0.5, "#CBE5F5", 1, "#AECFE5"); c.fillRect(SS.x, SS.y, SS.w, SS.h);
  for (let sy = SS.y + 24; sy < SS.y + SS.h; sy += 64) ln(c, SS.x, sy, SS.x + SS.w, sy - 18, wA(0.32), 1.2);
  if (!view.overview) for (const [cx, cy, r] of [[334, 152, 12], [312, 408, 9], [344, 594, 11], [944, 214, 11], [954, 482, 12]]) crystal(c, cx, cy, r, 0.34);
  c.save(); c.shadowColor = dA(0.22); c.shadowBlur = 22; c.fillStyle = ice.tint;
  const vT = Math.max(SS.y - 30, iT); c.fillRect(iL, vT, iR - iL, Math.max(0, Math.min(SS.y + SS.h + 30, iB) - vT)); c.restore();
  const cached = ensureIceCache(dpr, ice, Math.round(wear * 4));
  if (cached) c.drawImage(cached, iL, iT, iR - iL, iB - iT);
  else { c.save(); c.translate(iL, iT); c.scale(s, s); paintVerticalIce(c, ice, wear); c.restore(); }
  if ((st.slowMo || 0) > 0.05) { const hq = w2s(st, HOUSE.x, HOUSE.y); c.save(); c.globalAlpha = Math.min(0.45, st.slowMo * 0.55); ci(c, hq.x, hq.y, (HOUSE.radii[0] + 10) * s, null, K.cyan, 4); c.restore(); }
  const rT = Math.max(iT, SS.y), rB = Math.min(iB, SS.y + SS.h);
  for (const x of [iL, iR]) ln(c, x, rT, x, rB, K.c45, 3.6);
  ln(c, iL + 1, rT, iL + 1, rB, "#FFF", 1.8); ln(c, iR - 1, rT, iR - 1, rB, "#FFF", 1.8);
  if (!view.overview) for (const [y0, fl] of [[SS.y, 1], [SS.y + SS.h, -1]]) {
    c.fillStyle = lgrad(c, 0, y0, 0, y0 + fl * 24, 0, "rgba(190,222,242,0.48)", 1, "rgba(190,222,242,0)");
    c.fillRect(SS.x, Math.min(y0, y0 + fl * 24), SS.w, 24);
  }
  c.restore(); bf(c, SS.x, SS.y, SS.w, SS.h, 16, null, K.bdrS, 1.5);
}

export function drawFrostTracks(c, st, w2s) {
  for (const tr of st.frostTracks || []) if (tr.pts?.length >= 2) {
    const tm = ti(st, tr.team ?? 0), glow = tr.natural ? "rgba(14,165,233,0.08)" : `${tm.color}15`, mid = tr.natural ? bA(0.16) : `${tm.color}29`;
    let run = [], scrub = false;
    const flush = () => {
      if (run.length < 2) { run = []; return; }
      const s = run[0].s;
      c.save(); c.lineCap = c.lineJoin = "round"; c.beginPath(); run.forEach((q, i) => c[i ? "lineTo" : "moveTo"](q.x, q.y));
      if (scrub) { c.setLineDash([4, 7]); c.strokeStyle = bA(0.09); c.lineWidth = 10 * s; c.stroke(); }
      else for (const [col, lw] of [[glow, 13 * s], [mid, 4.5 * s], [wA(0.44), 1.3 * s]]) { c.strokeStyle = col; c.lineWidth = lw; c.stroke(); }
      c.restore(); run = [run[run.length - 1]];
    };
    for (const p of tr.pts) {
      const q = w2s(st, p.x, p.y), sc = (st.iceGrid ? iceCellAt(st.iceGrid, p.x, p.y) : 1) < 0;
      if (run.length && sc !== scrub) flush();
      scrub = sc;
      if (inV(q.y, 120)) run.push(q); else if (run.length >= 2) { flush(); run = []; }
    }
    flush();
  }
}

export function drawActiveTrail(c, st, sn, alpha, w2s) {
  if (!sn.trail || sn.trail.length < 2 || alpha <= 0.02) return;
  c.save(); c.globalAlpha = alpha; c.lineCap = "round";
  for (let i = 1; i < sn.trail.length; i++) {
    const a = w2s(st, sn.trail[i - 1].x, sn.trail[i - 1].y), b = w2s(st, sn.trail[i].x, sn.trail[i].y);
    if (!inV(a.y, 20) && !inV(b.y, 20)) continue;
    const sw = sn.trail[i].swept;
    ln(c, a.x, a.y, b.x, b.y, sw ? "rgba(6,182,212,0.24)" : "rgba(20,184,166,0.14)", (sw ? 18 : 9) * b.s);
    ln(c, a.x, a.y, b.x, b.y, wA(sw ? 0.7 : 0.44), (sw ? 5.8 : 1.5) * b.s);
  }
  c.restore();
}

export function drawStoneAt(c, sx, sy, r, tm, angle, hi, now, sk = null, led = 0) {
  c.save(); c.translate(sx, sy);
  c.fillStyle = "rgba(8,30,52,0.3)"; c.beginPath(); c.ellipse(r * 0.2, r * 0.36, r * 1.1, r * 0.84, 0, 0, 6.283); c.fill();
  ci(c, 0, 0, r, rgrad(c, -r * 0.35, -r * 0.4, r * 0.15, 0, 0, r * 1.1, 0, "#FFF", 0.55, "#C2D6E6", 1, "#718CA4"), "rgba(15,52,82,0.56)", 1.4);
  ci(c, 0, 0, r * 0.74, null, "rgba(51,88,118,0.58)", Math.max(1.3, r * 0.13));
  c.beginPath(); c.arc(0, 0, r * 0.91, 3.3, 6.12); c.strokeStyle = wA(0.88); c.lineWidth = Math.max(1.3, r * 0.12); c.stroke();
  c.rotate((angle || 0) - 1.5708); c.strokeStyle = tm.color; c.lineWidth = Math.max(2.6, r * 0.3); c.lineCap = "round";
  c.beginPath(); c.moveTo(-r * 0.52, r * 0.35); c.quadraticCurveTo(-r * 0.52, -r * 0.47, r * 0.12, -r * 0.47); c.lineTo(r * 0.58, -r * 0.47); c.stroke();
  ci(c, -r * 0.52, r * 0.4, r * 0.2, tm.dark); ci(c, r * 0.58, -r * 0.47, r * 0.2, tm.dark);
  ci(c, 0, 0, r * 0.23, led > 0 ? "#22C55E" : led < 0 ? "#EF4444" : tm.color);
  c.restore();
  if (sk) {
    c.save();
    const col = sk === "freeze" || sk === "deadpin" ? "#38BDF8" : sk === "heavy" || sk === "quake" ? "#F59E0B" : sk === "turbo" ? K.pri : "#14B8A6";
    if (sk === "curl" || sk === "eagle") c.setLineDash([6, 4]);
    ci(c, sx, sy, r + 4.5 + Math.sin(now / 110) * 1.8, null, col, 2.6); c.restore();
  }
  if (hi) { c.save(); c.shadowColor = "rgba(13,148,136,0.55)"; c.shadowBlur = 10; ci(c, sx, sy, r + 5.5 + Math.sin(now / 180) * 1.5, null, K.teal, 3); c.restore(); }
}

export function drawDualSweepers(c, st, now, w2s) {
  if (st.phase !== "sliding" || !st.running?.live) return;
  const r = st.running, spd = speedOf(r);
  if (spd <= 22) return;
  const a = clp((spd - 22) / 45, 0, 1) * (r.x > HOUSE.x - 95 ? clp((HOUSE.x - 15 - r.x) / 80, 0, 1) : 1);
  if (a <= 0.03) return;
  const q = w2s(st, r.x, r.y), s = q.s, svx = r.vy / spd, svy = -(r.vx / spd), px = -svy, py = svx;
  const at = (f, l) => [q.x + (svx * f + px * l) * s, q.y + (svy * f + py * l) * s];
  const tb = r.activeSkill === "turbo" && r.skillTimer > 0, sw = Boolean(st.sweeping || tb), side = st.sweepSide || 0, tm = ti(st, r.team), fwd = Math.atan2(svy, svx);
  if (sw) {
    const [hx, hy] = at(30, side * 12);
    c.save(); c.globalAlpha = a; ci(c, hx, hy, 28 * s, rgrad(c, hx, hy, 2, hx, hy, 28 * s, 0, tb ? "rgba(56,189,248,0.52)" : "rgba(45,212,191,0.38)", 1, "rgba(45,212,191,0)")); c.restore();
  }
  [[-1, 31], [1, 22]].forEach(([fl, lb], idx) => {
    const act = sw && (!side || side === fl), frq = tb ? 24 : 38, ph = idx * Math.PI, sk = act ? Math.sin(now / frq + ph) * (side === fl && side ? 18 : 13) : 0;
    const [bx, by] = at(lb + (act ? 3 : -2), fl * (act ? 6 : 24) + sk), [cx, cy] = at(lb - 13, fl * 34);
    c.save(); c.globalAlpha = a * (act ? 1 : 0.58);
    ln(c, cx, cy, bx, by, "#1E293B", Math.max(2.4, 3.6 * s));
    c.save(); c.translate(bx, by); c.rotate(fwd + 1.5708 + (act ? Math.sin(now / frq + ph) * 0.14 : fl * 0.25));
    bf(c, -12 * s, -4.2 * s, 24 * s, 8.5 * s, 3.5 * s, act ? tm.color : "#94A3B8", "rgba(8,28,48,0.78)", 1.3);
    ln(c, -6.5 * s, 0, 6.5 * s, 0, wA(0.9), 1.4); c.restore();
    c.translate(cx, cy); c.rotate(fwd + 1.5708 - fl * 0.22);
    c.fillStyle = "rgba(8,30,52,0.24)"; c.beginPath(); c.ellipse(1.5, 3, 12 * s, 8 * s, 0, 0, 6.283); c.fill();
    c.fillStyle = tm.color; c.strokeStyle = tm.dark; c.lineWidth = Math.max(1.1, 1.4 * s);
    c.beginPath(); c.ellipse(0, 0, 11.5 * s, 7.2 * s, 0, 0, 6.283); c.fill(); c.stroke();
    for (const u of [-1, 1]) ln(c, u * 4.5 * s, 0, u * 9 * s, 0, wA(0.88), Math.max(1.1, 1.5 * s));
    ci(c, 0, -s, 5.2 * s, "#FDE68A", tm.dark, 0.9);
    c.fillStyle = tm.hair || "#0F172A"; c.beginPath(); c.arc(0, -0.5 * s, 5 * s, 0, Math.PI); c.fill(); c.restore();
  });
  if (sw) {
    const crv = side < 0 ? " · CARVE ◀" : side > 0 ? " · CARVE ▶" : "";
    const lbl = tb ? `✦ TURBO SWEEP JET${crv}` : (r.scrubbedCells || 0) > 6 ? `✦ SCRUBBING FROST${crv}` : side < 0 ? "SWEEPING ◀ LEFT" : side > 0 ? "SWEEPING RIGHT ▶" : "SWEEPING";
    c.save(); c.globalAlpha = a; pill(c, q.x, Math.max(SS.y + 8, q.y + (svy * 34 - 42) * s), 22, lbl, 11.2, K.card, tm.color, K.ink, 1.5); c.restore();
  }
}

export function drawShotStopwatch(c, st, w2s) {
  if (st.replayActive) pill(c, 640, SS.y + 10, 24, "🎥 INSTANT REPLAY — TAB / CLICK TO EXIT", 11.5, "rgba(8,47,73,0.9)", K.cyan, "#F0F9FF", 1.5);
  const r = st.running;
  if (st.phase !== "sliding" || !r?.live) return;
  const spd = speedOf(r), q = w2s(st, r.x, r.y);
  if (spd > 14 && inV(q.y, -28)) pill(c, q.x + 84, clp(q.y + 16, SS.y + 24, SS.y + SS.h - 26), 19, `⏱ ${r.hogSplit > 0 ? `HOG ${r.hogSplit.toFixed(2)}s` : `${(r.slideTime || 0).toFixed(2)}s`} · ${(spd / 270).toFixed(2)} m/s`, 10, K.card, K.bdrS, K.body, 1.1);
}

export function drawGhostReplay(c, st, w2s) {
  const g = st.lastGhost;
  if (!g || st.showGhost === false || (st.mode !== "practice" && st.mode !== "puzzle")) return;
  c.save();
  if (g.pts?.length >= 2) {
    c.setLineDash([5, 6]); c.lineCap = "round";
    for (let i = 1; i < g.pts.length; i++) {
      const a = w2s(st, g.pts[i - 1].x, g.pts[i - 1].y), b = w2s(st, g.pts[i].x, g.pts[i].y);
      if (inV(a.y) || inV(b.y)) ln(c, a.x, a.y, b.x, b.y, g.pts[i].swept ? "rgba(6,182,212,0.34)" : "rgba(100,116,139,0.28)", 2.2);
    }
    c.setLineDash([]);
  }
  if (g.end) {
    const e = w2s(st, g.end.x, g.end.y);
    if (inV(e.y, 30)) { c.globalAlpha = 0.34; drawStoneAt(c, e.x, e.y, SR * e.s, ti(st, g.team ?? 0), g.angle || 0, false, 0); c.globalAlpha = 0.82; txt(c, "GHOST", e.x, e.y - SR * e.s - 5, 800, 9.5, K.faint, "center"); }
  }
  c.restore();
}

export function computeSkipCall(st) {
  const b = st.skipBroom;
  if (!b) return null;
  const spin = st.aim?.spin ?? 1, curlPx = !spin ? 0 : spin * 54 * (ii(st).curlMult || 1);
  const pct = clp(Math.round(28 + ((b.x - HOG_LINE_X) / (HOUSE.x - HOG_LINE_X)) * 13), 5, 98);
  const dir = Math.abs(curlPx) < 4 ? "centre line" : `${(Math.abs(curlPx) / 95).toFixed(2)}m ${curlPx > 0 ? "LEFT" : "RIGHT"}`;
  return { aimY: b.y - curlPx, pct, text: `SKIP: ~${pct}% wt · take ${dir}` };
}

export function drawSkipBroomTarget(c, st, w2s) {
  const b = st.skipBroom;
  if (!b || (st.phase !== "aim" && st.phase !== "kick")) return;
  const call = computeSkipCall(st), q = w2s(st, b.x, b.y), aq = w2s(st, b.x, call.aimY);
  if (!inV(q.y, 40)) return;
  c.save();
  if (Math.abs(aq.x - q.x) > 4) { c.setLineDash([3, 4]); ln(c, aq.x, aq.y, q.x, q.y, "rgba(217,119,6,0.65)", 1.6); ci(c, aq.x, aq.y, 4.5, "#F59E0B", "#FFF", 1.4); c.setLineDash([]); }
  const r = 13 * q.s;
  ci(c, q.x, q.y, r, "rgba(251,191,36,0.18)", "#D97706", 2);
  ln(c, q.x - r - 4, q.y, q.x + r + 4, q.y, "#D97706", 1.6); ln(c, q.x, q.y - r - 4, q.x, q.y + r + 4, "#D97706", 1.6);
  pill(c, q.x, Math.max(SS.y + 26, q.y - r - 26), 20, call.text, 10.5, "rgba(254,243,199,0.95)", "#D97706", "#92400E", 1.3);
  c.restore();
}

export function drawReleaseTimingMeter(c, st, w2s) {
  if (st.phase !== "kick" || !st.kick) return;
  const k = st.kick, q = w2s(st, k.x, HACK.y), w = 228, bx = clp(q.x - w / 2, SS.x + 16, ST.x - w - 16), by = Math.max(SS.y + 40, q.y - 78);
  bf(c, bx, by, w, 44, 11, K.card, K.pri, 1.8); txt(c, "HOG-LINE RELEASE — CLICK / SPACE!", bx + w / 2, by + 15, 800, 10.5, K.ink, "center");
  const tx = bx + 14, tw = w - 28, ty = by + 23;
  bf(c, tx, ty, tw, 11, 5.5, "#E2E8F0", K.bdr, 1); bf(c, tx + tw * 0.64, ty, tw * 0.2, 11, 3, "#10B981"); bf(c, tx + tw * 0.91, ty, tw * 0.09, 11, 3, "#EF4444");
  ci(c, tx + clp(k.prog, 0, 1) * tw, ty + 5.5, 7, "#FFF", k.prog >= 0.64 && k.prog <= 0.84 ? "#059669" : k.prog >= 0.91 ? "#DC2626" : K.pri, 2.4);
}

export function drawCaliperMeasure(c, st, _now, w2s) {
  const cal = st.caliper;
  if (!cal || st.phase !== "measure") return;
  const hq = w2s(st, HOUSE.x, HOUSE.y), prog = clp(1 - cal.timer / cal.duration, 0, 1), t = prog < 0.5 ? cal.a : cal.b, tq = w2s(st, t.x, t.y);
  const ang = Math.atan2(tq.y - hq.y, tq.x - hq.x) + Math.sin(prog * 6.283) * 0.06, dPx = Math.hypot(tq.x - hq.x, tq.y - hq.y);
  c.save(); ci(c, hq.x, hq.y, dPx, null, "rgba(217,119,6,0.55)", 1.8);
  c.save(); c.translate(hq.x, hq.y); c.rotate(ang);
  ln(c, 0, 0, dPx + 10 * hq.s, 0, "#475569", 4); ln(c, 0, 0, dPx + 10 * hq.s, 0, "#E2E8F0", 1.8);
  bf(c, dPx - 4, -7, 8, 14, 2, "#F59E0B", "#92400E", 1.2); ci(c, 0, 0, 6.5, "#F59E0B", "#78350F", 1.6); c.restore();
  if (prog > 0.35) { const wt = ti(st, cal.winnerTeam); pill(c, 640, SS.y + 38, 28, `📐 OFFICIAL MEASURE: Δ ${cal.diffCm} cm — ${wt.name} SHOT!`, 12.5, "rgba(254,243,199,0.97)", wt.color, K.ink, 2); }
  c.restore();
}

export function drawFaultToast(c, st) {
  const ft = st.faultToast;
  if (!ft || ft.timer <= 0) return;
  c.save(); c.globalAlpha = Math.min(1, ft.timer * 1.4);
  pill(c, 640, SS.y + 40, 30, ft.text, 12.5, "rgba(254,226,226,0.96)", "#DC2626", "#991B1B", 1.8);
  c.restore();
}

export function drawAimGuide(c, st, sim, ratio, w2s) {
  const tm = ti(st, st.turn), shown = sim.path.slice(0, Math.max(4, Math.floor(sim.path.length * ratio)));
  c.save(); c.lineCap = "round";
  for (let i = 1; i < shown.length; i++) {
    const a = w2s(st, shown[i - 1].x, shown[i - 1].y), b = w2s(st, shown[i].x, shown[i].y);
    if (!inV(a.y) && !inV(b.y)) continue;
    const onF = Boolean(shown[i].frost), fd = ratio < 0.92 && shown.length - i < 6 ? (shown.length - i) / 6 : 1;
    c.setLineDash(onF ? [7, 6] : [3, 8]); c.globalAlpha = (onF ? 0.95 : 0.82) * fd;
    ln(c, a.x, a.y, b.x, b.y, onF ? K.pri : tm.dark, onF ? 4.4 : 3.2);
  }
  c.setLineDash([]); c.globalAlpha = 1;
  if (ratio >= 0.92) {
    const e = w2s(st, sim.end.x, sim.end.y);
    if (inV(e.y)) ci(c, e.x, e.y, SR * e.s, sim.frostRatio >= 0.12 ? "rgba(6,182,212,0.22)" : "rgba(13,148,136,0.16)", sim.live ? tm.dark : "#E11D48", 2.4);
  }
  const fh = sim.firstHit;
  if (fh && (ratio >= 0.52 || (st.aim?.power || 0) >= 1000 || (st.skipBroom && Math.hypot(st.skipBroom.x - fh.tx, st.skipBroom.y - fh.ty) < 75))) {
    const hq = w2s(st, fh.x, fh.y), tq = w2s(st, fh.tx, fh.ty);
    if (inV(hq.y, -18)) { ci(c, hq.x, hq.y, 6, "rgba(251,191,36,0.28)", "#D97706", 2); stubArr(c, tq.x, tq.y, fh.tvy, -fh.tvx, 28, "#D97706"); stubArr(c, hq.x, hq.y, fh.svy, -fh.svx, 22, K.pri); }
  }
  if (sim.frostRatio >= 0.12) {
    const vf = shown.filter((p) => p.frost).map((p) => w2s(st, p.x, p.y)).filter((q) => inV(q.y, -70)), bp = vf.length ? vf[Math.floor(vf.length * 0.45)] : null;
    if (bp) {
      ci(c, bp.x, bp.y, 6.5, K.cyan, "#FFF", 2);
      const bw = 232, bh = 44, lf = bp.x < 645, bx = lf ? Math.max(SS.x + 12, bp.x - bw - 22) : Math.min(ST.x - bw - 12, bp.x + 22), by = clp(bp.y - bh / 2, SS.y + 36, SS.y + SS.h - bh - 16);
      ln(c, bp.x, bp.y, lf ? bx + bw : bx, by + bh / 2, K.pri, 1.8); bf(c, bx, by, bw, bh, 11, K.card, K.pri, 1.8);
      txt(c, "❄ FROST-TRAIL BOOST", bx + 12, by + 18, 800, 12, K.sec); txt(c, "-19% drag · holds fast line past guard", bx + 12, by + 34, 600, 11, K.body);
    }
  }
  c.restore();
}

export function drawParticles(c, st, w2s) {
  for (const p of st.particles || []) {
    const q = w2s(st, p.x, p.y);
    c.save(); c.globalAlpha = clp(p.life, 0, 1);
    if (p.ring) ci(c, q.x, q.y, ((1 - p.life) * (p.maxR || 46) + 8) * q.s, null, bA(0.72), 2.2);
    else if (p.shard) {
      c.translate(q.x, q.y); c.rotate(p.rot || 0); const sz = (p.size || 5.2) * q.s;
      c.beginPath(); c.moveTo(0, -sz); c.lineTo(sz * 0.65, sz * 0.35); c.lineTo(-sz * 0.55, sz * 0.75); c.closePath();
      c.fillStyle = "#FFF"; c.fill(); c.strokeStyle = K.pri; c.lineWidth = 1.1; c.stroke();
    } else { c.fillStyle = "#38BDF8"; c.fillRect(q.x, q.y, 3, 3); }
    c.restore();
  }
}

export function drawTopLaneMarkers(c, st, view, mks, w2s) {
  const hasSkip = Boolean(st.skipBroom && st.phase === "aim");
  if (!mks.length && !hasSkip && !(st.phase === "aim" && isHumanControlled(st.mode ?? "ai", st.turn))) return;
  const hw0 = (SHEET.height / 2) * view.s, iL = 640 - hw0, iR = 640 + hw0, tY = SS.y;
  c.save(); rr(c, SS.x, SS.y, SS.w, SS.h, 16); c.clip();
  c.fillStyle = lgrad(c, 0, tY, 0, tY + 24, 0, "rgba(226,244,253,0.88)", 1, "rgba(226,244,253,0)"); c.fillRect(iL, tY, iR - iL, 24);
  ln(c, iL, tY + 2.5, iR, tY + 2.5, K.c24, 1); ln(c, 640, tY + 1, 640, tY + 7, K.c24, 1);
  if (hasSkip) {
    const call = computeSkipCall(st), bq = w2s(st, st.skipBroom.x, call ? call.aimY : st.skipBroom.y);
    c.save(); c.translate(clp(bq.x, iL + 8, iR - 8), tY + 10); c.rotate(0.7854); bf(c, -5, -5, 10, 10, 1.5, "#F59E0B", "#FFF", 1.5); c.restore();
  }
  for (const m of mks) {
    const y = tY + 3.5 + m.tier * 5.5, big = m.isRunning || m.isShot, hw = big ? 7.2 : 6.2, th = big ? 10.2 : 8.8, tm = ti(st, m.team), ba = m.offscreenTop || m.isRunning ? 0.98 : 0.84;
    c.save(); c.globalAlpha = ba * (!m.tier ? 0.42 : 1);
    if (!m.tier) ln(c, m.x, y + th, m.x, y + th + 4.5, tm.color, 1.4);
    c.globalAlpha = ba; c.beginPath(); c.moveTo(m.x, y); c.lineTo(m.x - hw, y + th); c.lineTo(m.x + hw, y + th); c.closePath();
    c.fillStyle = tm.color; c.fill(); c.lineJoin = "round"; c.strokeStyle = m.isRunning ? K.ink : "#FFF"; c.lineWidth = m.isRunning ? 1.8 : 1.5; c.stroke();
    if (m.isShot) ci(c, m.x, y + th * 0.64, 1.8, "#FFF");
    c.restore();
  }
  c.restore();
}

export function drawScrollTrackAndChips(c, st, view) {
  const { x, y, w, h } = ST, yOf = (wx) => y + h - ((wx - SHEET.x) / SHEET.width) * h;
  bf(c, x, y, w, h, 7, "rgba(244,251,255,0.86)", K.bdrS, 1); ci(c, x + w / 2, yOf(HOUSE.x), 4, K.pri);
  c.fillStyle = bA(0.75); c.fillRect(x + 2, yOf(HOG_LINE_X) - 1, w - 4, 2);
  c.fillStyle = dA(0.45); c.fillRect(x + 3, yOf(HACK.x) - 1, w - 6, 2);
  for (const s of st.stones) if (s.live) ci(c, x + w / 2, clp(yOf(s.x), y + 4, y + h - 4), 2.4, ti(st, s.team).color);
  const th = clp(((view.overview ? SHEET.width : SS.h / view.s) / SHEET.width) * h, 26, h), fr = view.overview ? 0.5 : clp((view.camX - KCX) / (HCX - KCX), 0, 1);
  bf(c, x + 2, y + (1 - fr) * (h - th), w - 4, th, 5, "rgba(14,165,233,0.28)", K.pri, 1.2);
  if (view.overview || st.banner) return;
  const chip = (b, l) => { bf(c, b.x, b.y, b.w, b.h, 13, K.card, K.c45, 1.2); txt(c, l, b.x + b.w / 2, b.y + 17, 700, 11.5, K.ink, "center"); };
  if (SHEET_CY - (HOUSE.x - view.camX) * view.s < SS.y + 16) chip(EDGE_CHIPS.top, "▲ House (V)");
  if (SHEET_CY - (HACK.x - view.camX) * view.s > SS.y + SS.h - 16) chip(EDGE_CHIPS.bottom, st.phase === "aim" ? "▼ Hack (V)" : "▼ Hack");
}

const SS = SHEET_SCREEN, ST = SCROLL_TRACK, wA = (a) => `rgba(255,255,255,${a})`, bA = (a) => `rgba(2,132,199,${a})`, dA = (a) => `rgba(12,74,110,${a})`, inV = (y, m = 24) => y >= SS.y - m && y <= SS.y + SS.h + m;
let iceC = null, iceK = "";
function ensureIceCache(dpr, ice, wb = 0) {
  if (typeof document === "undefined") return null;
  const sc = clp(dpr * CAMERA_SCALE, 1, 1.76), k = `${sc.toFixed(2)}:${ice.id}:${wb}`;
  if (iceC && iceK === k) return iceC;
  iceK = k; iceC = document.createElement("canvas"); iceC.width = Math.round(SHEET.height * sc); iceC.height = Math.round(SHEET.width * sc);
  const c = iceC.getContext("2d"); c.scale(sc, sc); paintVerticalIce(c, ice, wb * 0.25); return iceC;
}
function pill(c, cx, y, h, lbl, sz, bg, bd, fg, lw = 1.6) {
  c.font = font(800, sz); const w = Math.min(680, c.measureText(lbl).width + 22), x = clp(cx - w / 2, SS.x + 8, ST.x - w - 8);
  bf(c, x, y, w, h, h / 2, bg, bd, lw); txt(c, lbl, x + w / 2, y + h * 0.68, 800, sz, fg, "center");
}
function stubArr(c, x, y, dx, dy, len, col) {
  const m = Math.hypot(dx, dy); if (m < 24) return;
  const ux = dx / m, uy = dy / m, ex = x + ux * len, ey = y + uy * len, a = Math.atan2(uy, ux);
  ln(c, x, y, ex, ey, col, 2.3); c.fillStyle = col; c.beginPath(); c.moveTo(ex, ey);
  c.lineTo(ex - Math.cos(a - 0.55) * 7, ey - Math.sin(a - 0.55) * 7); c.lineTo(ex - Math.cos(a + 0.55) * 7, ey - Math.sin(a + 0.55) * 7); c.closePath(); c.fill();
}
