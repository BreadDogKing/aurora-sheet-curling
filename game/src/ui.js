// Arctic Frost glassmorphism UI primitives, gradients, typography & top-down curler avatars.
import { VIEW } from "./config.js";

export const FONT = "'Barlow','Source Sans 3',system-ui,sans-serif";
export const font = (w, s) => `${w} ${s}px ${FONT}`;
export const clp = (v, a, b) => Math.max(a, Math.min(b, v));
export const HOUSE_RINGS = ["#3B9EDB", "#F8FEFF", "#67D4F0", "#FFFFFF"];
export const K = {
  ink: "#082F49", body: "#0C4A6E", muted: "#155E75", faint: "#336B87",
  pri: "#0284C7", sec: "#0369A1", aur: "#0F766E", teal: "#0D9488", cyan: "#06B6D4",
  bdr: "rgba(3,105,161,0.26)", bdrS: "rgba(3,105,161,0.34)", div: "rgba(3,105,161,0.15)",
  track: "rgba(3,105,161,0.14)", soft: "rgba(2,132,199,0.12)", card: "rgba(246,252,255,0.94)",
  c45: "rgba(2,132,199,0.45)", c24: "rgba(2,132,199,0.24)", ov: "rgba(182,216,238,0.72)",
};
export const mkBtn = (id, x, y, w, h, label, extra = {}) => ({ id, x, y, w, h, label, ...extra });

export function lgrad(c, x0, y0, x1, y1, ...st) { const g = c.createLinearGradient(x0, y0, x1, y1); for (let i = 0; i < st.length; i += 2) g.addColorStop(st[i], st[i + 1]); return g; }
export function rgrad(c, x0, y0, r0, x1, y1, r1, ...st) { const g = c.createRadialGradient(x0, y0, r0, x1, y1, r1); for (let i = 0; i < st.length; i += 2) g.addColorStop(st[i], st[i + 1]); return g; }
export function rr(c, x, y, w, h, r) { const k = Math.min(r, w / 2, h / 2); c.beginPath(); c.moveTo(x + k, y); c.arcTo(x + w, y, x + w, y + h, k); c.arcTo(x + w, y + h, x, y + h, k); c.arcTo(x, y + h, x, y, k); c.arcTo(x, y, x + w, y, k); c.closePath(); }
export function txt(c, s, x, y, w, sz, col, al = "left") { c.fillStyle = col; c.font = font(w, sz); if (al !== "left") c.textAlign = al; c.fillText(s, x, y); if (al !== "left") c.textAlign = "left"; }
export function boxFill(c, x, y, w, h, r, fill, st = null, lw = 1.2) { rr(c, x, y, w, h, r); if (fill) { c.fillStyle = fill; c.fill(); } if (st) { c.strokeStyle = st; c.lineWidth = lw; c.stroke(); } }
export function circle(c, x, y, r, fill, st = null, lw = 1.2) { c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); if (fill) { c.fillStyle = fill; c.fill(); } if (st) { c.strokeStyle = st; c.lineWidth = lw; c.stroke(); } }
export function line(c, x1, y1, x2, y2, st, lw = 1) { c.strokeStyle = st; c.lineWidth = lw; c.beginPath(); c.moveTo(x1, y1); c.lineTo(x2, y2); c.stroke(); }
export const bf = boxFill, ci = circle, ln = line;
export const divider = (c, x, y, w) => ln(c, x, y, x + w, y, K.div, 1);

export function glassCard(c, x, y, w, h, r = 14) {
  c.save(); c.shadowColor = "rgba(12,74,110,0.15)"; c.shadowBlur = 18; c.shadowOffsetY = 5;
  bf(c, x, y, w, h, r, lgrad(c, x, y, x, y + h, 0, "rgba(246,252,255,0.92)", 1, "rgba(224,243,253,0.89)")); c.restore();
  c.save(); rr(c, x, y, w, h, r); c.clip();
  c.fillStyle = lgrad(c, x, y, x + w, y + h * 0.7, 0, "rgba(255,255,255,0.76)", 0.55, "rgba(255,255,255,0.12)", 1, "rgba(125,211,252,0.18)");
  c.fillRect(x, y, w, h); c.restore();
  bf(c, x + 1, y + 1, w - 2, h - 2, Math.max(1, r - 1), null, "rgba(255,255,255,0.88)", 1);
  bf(c, x, y, w, h, r, null, K.bdr, 1.25);
}

export function coinPill(c, x, y, w, h, coins, pfx = "") {
  bf(c, x, y, w, h, h / 2, "rgba(254,243,199,0.92)", "rgba(217,119,6,0.52)", 1.3);
  const cx = x + 15, cy = y + h / 2;
  ci(c, cx, cy, 7.2, rgrad(c, cx - 2, cy - 2, 1, cx, cy, 7.2, 0, "#FEF08A", 0.65, "#F59E0B", 1, "#D97706"), "#B45309", 1.2);
  txt(c, "C", cx, cy + 3.2, 800, 8.3, "#78350F", "center");
  txt(c, `${pfx}${coins}`, x + 28, cy + 4.5, 800, 12.2, "#92400E");
}

export function wrapPx(c, text, maxW) {
  const out = []; let s = "";
  for (const w of String(text || "").split(/\s+/).filter(Boolean)) {
    const t = s ? `${s} ${w}` : w;
    if (c.measureText(t).width > maxW && s) { out.push(s); s = w; } else s = t;
  }
  if (s) out.push(s);
  return out;
}
export function drawWrapped(c, text, x, y, maxW, n, dy, sz, col, w = 500) {
  c.font = font(w, sz);
  wrapPx(c, text, maxW).slice(0, n).forEach((s, i) => txt(c, s, x, y + i * dy, w, sz, col));
}

export function drawButton(c, b, label, active, o = {}) {
  const dis = Boolean(o.disabled), fill = !dis && (active || Boolean(o.primary)), sw = Boolean(o.sweep);
  c.save(); if (dis) c.globalAlpha = 0.48;
  const g = active && sw ? lgrad(c, b.x, b.y, b.x, b.y + b.h, 0, "#14B8A6", 1, K.aur)
    : fill ? lgrad(c, b.x, b.y, b.x, b.y + b.h, 0, o.accent || K.pri, 1, o.accentDark || K.sec)
      : lgrad(c, b.x, b.y, b.x, b.y + b.h, 0, "rgba(255,255,255,0.90)", 1, "rgba(214,238,252,0.80)");
  bf(c, b.x, b.y, b.w, b.h, o.radius ?? 9, g, active && sw ? K.aur : fill ? (o.accentDark || K.sec) : (o.ring || K.bdr), fill || o.ring ? 1.6 : 1.2);
  const col = fill ? "#FFFFFF" : K.ink, lns = String(label).split("\n"), fs = o.fontSize ?? 12.5, cx = b.x + b.w / 2, cy = b.y + b.h / 2;
  if (lns.length > 1) {
    txt(c, lns[0], cx, cy - 3, 800, o.fontSize ?? 11.2, col, "center");
    c.globalAlpha *= fill ? 0.92 : 0.78;
    txt(c, lns[1], cx, cy + 13, 700, 10, col, "center");
  } else txt(c, label, cx, cy + (o.fontSize ? fs * 0.34 : 4.5), 700, fs, col, "center");
  c.restore();
}

export function drawHammerPill(c, x, y) {
  bf(c, x, y - 11, 76, 22, 11, "#DFF2FE", K.c45, 1.2);
  c.save(); c.translate(x + 13, y - 1); c.rotate(-0.7);
  c.fillStyle = "#075985"; c.fillRect(-1.3, -1, 2.6, 8.5); c.fillRect(-4.5, -4.5, 9, 4); c.restore();
  txt(c, "HAMMER", x + 22, y + 3.5, 800, 10.2, "#075985");
}

export function drawStar(c, cx, cy, R, filled) {
  c.save(); c.beginPath();
  for (let i = 0; i < 10; i++) {
    const r = i % 2 ? R * 0.44 : R, a = -Math.PI / 2 + (i * Math.PI) / 5;
    c[i ? "lineTo" : "moveTo"](cx + Math.cos(a) * r, cy + Math.sin(a) * r);
  }
  c.closePath(); c.fillStyle = filled ? "#F59E0B" : K.track; c.fill();
  c.strokeStyle = filled ? "#B45309" : K.bdrS; c.lineWidth = 1.1; c.stroke(); c.restore();
}

export const badge = (c, x, y, n, r = 9.5) => { ci(c, x, y, r, "#FFFFFF", K.pri, 1.6); txt(c, String(n), x, y + r * 0.4, 800, r + 2, K.ink, "center"); };

export function avatar(c, cx, cy, r, p, locked = false) {
  const col = p.color || K.teal, dk = p.dark || K.aur, lt = p.light || "#CCFBF1", hr = p.hair || "#0F172A";
  c.save(); ci(c, cx, cy, r, rgrad(c, cx - r * 0.25, cy - r * 0.3, r * 0.1, cx, cy, r, 0, "#FFFFFF", 1, locked ? "#CBD5E1" : lt)); c.clip();
  c.save(); c.translate(cx, cy); if (locked) c.globalAlpha = 0.42;
  c.lineCap = "round"; ln(c, -r * 0.62, r * 0.22, r * 0.58, -r * 0.48, "#1E293B", Math.max(1.8, r * 0.1));
  c.save(); c.translate(r * 0.52, -r * 0.45); c.rotate(-0.54); bf(c, -r * 0.28, -r * 0.1, r * 0.56, r * 0.2, r * 0.07, col, dk, 1); c.restore();
  c.fillStyle = col; c.strokeStyle = dk; c.lineWidth = Math.max(1.2, r * 0.06);
  c.beginPath(); c.ellipse(0, r * 0.22, r * 0.62, r * 0.36, 0, 0, Math.PI * 2); c.fill(); c.stroke();
  for (const s of [-1, 1]) ln(c, s * r * 0.26, r * 0.14, s * r * 0.48, r * 0.18, "rgba(255,255,255,0.85)", Math.max(1.2, r * 0.07));
  ci(c, -r * 0.28, r * 0.02, r * 0.12, dk); ci(c, r * 0.22, -r * 0.26, r * 0.12, dk); ci(c, 0, r * 0.1, r * 0.27, "#FDE68A");
  c.fillStyle = hr; c.beginPath(); c.arc(0, r * 0.14, r * 0.26, -0.15, Math.PI + 0.15); c.fill();
  c.strokeStyle = col; c.lineWidth = Math.max(1.5, r * 0.09); c.beginPath(); c.arc(0, r * 0.12, r * 0.24, Math.PI * 1.15, Math.PI * 1.85); c.stroke();
  if (p.crown) {
    c.fillStyle = "#F59E0B"; c.strokeStyle = "#92400E"; c.lineWidth = 1; c.beginPath();
    for (const [qx, qy] of [[-0.2, -0.18], [-0.24, -0.42], [-0.08, -0.28], [0, -0.48], [0.08, -0.28], [0.24, -0.42], [0.2, -0.18]]) c.lineTo(r * qx, r * qy);
    c.closePath(); c.fill(); c.stroke();
  }
  c.restore(); c.restore();
  ci(c, cx, cy, r, null, locked ? "#94A3B8" : col, r > 22 ? 2.4 : 1.8);
  if (locked && r > 20) {
    c.save(); c.translate(cx, cy + 2); c.scale(1.2, 1.2);
    c.strokeStyle = "#475569"; c.lineWidth = 2; c.beginPath(); c.arc(0, -3, 4.5, Math.PI, 0); c.stroke();
    bf(c, -6.5, -3, 13, 10, 2.5, "#64748B"); c.restore();
  }
}

export function crystal(c, cx, cy, r, a) {
  c.save(); c.translate(cx, cy); c.globalAlpha = a; c.strokeStyle = "#FFFFFF"; c.lineWidth = 1.15; c.lineCap = "round";
  for (let k = 0; k < 3; k++) {
    const b = r * 0.56, t = r * 0.28;
    c.beginPath(); c.moveTo(0, -r); c.lineTo(0, r);
    c.moveTo(-t, -b - t * 0.55); c.lineTo(0, -b); c.lineTo(t, -b - t * 0.55);
    c.moveTo(-t, b + t * 0.55); c.lineTo(0, b); c.lineTo(t, b + t * 0.55);
    c.stroke(); c.rotate(Math.PI / 3);
  }
  c.restore();
}

export function drawBackdrop(c, now) {
  c.fillStyle = lgrad(c, 0, 0, 0, VIEW.height, 0, "#B8DDF2", 0.5, "#DCF0FA", 1, "#C5E2F3"); c.fillRect(0, 0, VIEW.width, VIEW.height);
  for (let b = 0; b < 3; b++) {
    c.beginPath();
    for (let x = 0; x <= VIEW.width; x += 20) c[x ? "lineTo" : "moveTo"](x, 26 + b * 34 + Math.sin(x / 230 + now / 3600 + b * 1.7) * 14);
    c.strokeStyle = ["rgba(255,255,255,0.52)", "rgba(14,165,233,0.16)", "rgba(20,184,166,0.13)"][b];
    c.lineWidth = 24 - b * 5; c.lineCap = "round"; c.stroke();
  }
  c.fillStyle = "#FFFFFF";
  for (let i = 0; i < 42; i++) { c.globalAlpha = 0.35 + ((i * 7) % 10) / 22; c.fillRect((i * 197 + 31) % VIEW.width, (i * 83 + 11) % 160, 2, 2); }
  c.globalAlpha = 1;
  for (const [cx, cy, r, a] of [[96, 110, 14, 0.34], [310, 92, 10, 0.3], [968, 96, 11, 0.3], [1188, 118, 15, 0.34]]) crystal(c, cx, cy, r, a);
}
