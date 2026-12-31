// Title ladder, Campaign map, Clubhouse upgrades, Puzzle select, Pause & Game-Over overlays.
import { CAMPAIGN_STAGES as STG, DEFAULT_ENDS, PLAYER_TEAMS as CLUBS, RIVALS, UPGRADES, VIEW, iceInfo as ii, teamInfo as ti, upgradeCost } from "./config.js";
import { PUZZLES } from "./puzzles.js";
import { drawStoneAt } from "./rink.js";
import { HOUSE_RINGS, K, avatar, bf, ci, coinPill, drawBackdrop, drawButton as btn, drawStar, drawWrapped, glassCard, ln, mkBtn, txt } from "./ui.js";

export const LADDER_CARDS = RIVALS.map((_, i) => ({ id: `rival:${i}`, rivalIndex: i, x: 74 + i * 290, y: 148, w: 262, h: 302 }));
export const PUZZLE_CARDS = PUZZLES.map((_, i) => ({ id: `puzzle:${i}`, puzzleIndex: i, x: 130 + (i % 3) * 348, y: 178 + Math.floor(i / 3) * 184, w: 324, h: 164 }));
export const CAMPAIGN_CARDS = STG.map((_, i) => ({ id: `stage:${i}`, stageIndex: i, x: 78 + (i % 4) * 286, y: 166 + Math.floor(i / 4) * 190, w: 268, h: 172 }));
export const TEAM_CARDS = CLUBS.map((_, i) => ({ id: `team:${i}`, teamIndex: i, x: 74 + (i % 2) * 280, y: 166 + Math.floor(i / 2) * 190, w: 266, h: 174 }));

export function overlayButtons(s) {
  const tot = s.totalEnds || DEFAULT_ENDS, ri = s.rivalIndex ?? 0, rv = RIVALS[ri] || RIVALS[0], myT = myClub(s), cn = s.coins ?? 0;
  const unl = Math.max(1, s.unlockedRivals ?? 1), cl = Math.max(0, s.campaignCleared ?? 0), stars = (s.puzzleStars || []).reduce((a, b) => a + (b || 0), 0);
  const rS = s.ruleset !== "classic" ? "✦ SKILL" : "CLASSIC", aS = (s.aimAssist || "normal").toUpperCase(), kS = (s.releaseMode || "auto").toUpperCase(), dr = activeDr(s);

  if (s.screen === "menu") {
    const bk = (x, y = 566, w = 360) => mkBtn("closeDrawer", x, y, w, 46, "◀ BACK TO MENU");
    if (dr === "puzzles") return [...PUZZLE_CARDS.map((c, i) => ({ ...c, label: PUZZLES[i].name, primary: i === (s.puzzleIndex ?? 0) })), bk(440, 566, 400)];
    if (dr === "campaign") return [...CAMPAIGN_CARDS.filter((_, i) => i <= cl).map((c) => ({ ...c, label: STG[c.stageIndex].name, isCard: true })), bk(260, 564), mkBtn("club", 660, 564, 360, 46, `★ CLUB & UPGRADES (${cn} C)`, { primary: true })];
    if (dr === "club") return [...TEAM_CARDS.map((c) => ({ ...c, label: CLUBS[c.teamIndex].name, isCard: true })), ...UPGRADES.map((u, i) => { const c = upgradeCost(u.id, s.upgrades?.[u.id] || 0), ok = c !== null && cn >= c; return mkBtn(`upgrade:${u.id}`, 1034, 184 + i * 94, 156, 42, c === null ? "MAXED ✓" : `UPGRADE · ${c} C`, { primary: ok, disabled: !ok }); }), bk(260), mkBtn("campaign", 660, 566, 360, 46, `▶ CAMPAIGN (${Math.min(8, cl + 1)}/8)`, { primary: true })];
    return [
      ...LADDER_CARDS.filter((_, i) => i < unl).map((c) => ({ ...c, label: RIVALS[c.rivalIndex].name, isCard: true })),
      ...[
        ["campaign", 74, 476, 260, 50, `▶ CAMPAIGN (${Math.min(8, cl + 1)}/8)`, 1], ["club", 344, 476, 240, 50, `★ CLUB & UPGRADES (${myT.short})`],
        ["start", 594, 476, 212, 50, `▶ VS ${rv.name} (${tot}E)`], ["doubles", 816, 476, 178, 50, "⚡ MIXED DOUBLES"], ["ruleset", 1004, 476, 202, 50, `MODE: ${rS} ◀ ▶`],
        ["aimAssist", 74, 540, 176, 42, `AIM: ${aS} ◀ ▶`], ["releaseMode", 258, 540, 166, 42, `KICK: ${kS} ◀ ▶`], ["ends", 432, 540, 128, 42, `ENDS: ${tot} ◀ ▶`],
        ["puzzles", 568, 540, 176, 42, `★ PUZZLES (${stars}/18★)`], ["practice", 752, 540, 126, 42, "∞ PRACTICE"], ["hotseat", 886, 540, 122, 42, "2P HOTSEAT"],
        ["mute", 1016, 540, 102, 42, s.muted ? "SND: OFF" : "SND: ON"], ["help", 1126, 540, 80, 42, "? GUIDE"],
      ].map(([id, x, y, w, h, l, p]) => mkBtn(id, x, y, w, h, l, p ? { primary: true } : {})),
    ];
  }
  const col = (items, w, h = 42, g = 9, y0 = 396) => items.map(([id, l, p], i) => mkBtn(id, 640 - w / 2, y0 + i * (h + g), w, h, l, { primary: Boolean(p) }));
  if (s.paused) return col([
    ["resume", "RESUME", 1], ["clubFromGame", `★ CLUB & UPGRADES (${cn} C)`], ["campaignFromGame", `▶ CAMPAIGN (${Math.min(8, cl + 1)}/8)`],
    ["aimAssist", `AIM: ${aS} ◀ ▶`], ["releaseMode", `RELEASE: ${kS} ◀ ▶`], ["ruleset", `MODE: ${rS} ◀ ▶`],
    ["ends", `ENDS: ${tot} ◀ ▶`], ["puzzlesFromGame", "★ PUZZLES (6)"], ["mute", s.muted ? "SOUND: OFF" : "SOUND: ON"],
    ["restart", s.mode === "puzzle" ? "RETRY PUZZLE" : "RESTART MATCH"], ["quit", "MAIN MENU"],
  ], 404, 33, 5, 152);

  if (s.showGameOverMenu && s.phase === "matchOver") {
    const up = ["clubFromGame", `★ UPGRADE PLAYERS (${cn} COINS)`], cs = s.campaignStage ?? 0;
    if (s.mode === "puzzle") { const nx = (s.puzzleIndex ?? 0) < PUZZLES.length - 1; return col([...(nx ? [["nextPuzzle", "NEXT PUZZLE ▶", 1]] : []), ["restart", "RETRY FOR ★★★", !nx], up, ["quit", "MAIN MENU"]], 370); }
    if (s.mode === "campaign") { const won = s.score[0] > s.score[1], nx = won && cs < STG.length - 1; return col([...(nx ? [["nextStage", `NEXT STAGE (${cs + 2}/8) ▶`, 1]] : []), [up[0], up[1], !nx && won], ["rematch", won ? "REPLAY STAGE" : "RETRY STAGE", !won], ["campaignFromGame", "CAMPAIGN MAP"]], 380); }
    const nx = (s.mode === "ai" || s.mode === "doubles") && s.score[0] > s.score[1] && ri < 3;
    return col([...(nx ? [["nextRival", `CHALLENGE ${RIVALS[ri + 1].name} ▶`, 1]] : []), up, ["rematch", "PLAY AGAIN (NEW RANDOM ICE)", !nx], ["quit", "MAIN MENU"]], 380);
  }
  return [];
}

export function drawTitleMenu(c, s, now) {
  drawBackdrop(c, now);
  c.save(); c.globalAlpha = 0.3; [190, 138, 82, 34].forEach((r, i) => ci(c, 640, 82, r, HOUSE_RINGS[i])); c.restore();
  const btns = overlayButtons(s), dr = activeDr(s);
  if (dr === "puzzles") return drawPuzzles(c, s, btns);
  if (dr === "campaign") return drawCampaign(c, s, btns);
  if (dr === "club") return drawClub(c, s, btns, now);

  const myT = myClub(s), unl = Math.max(1, s.unlockedRivals ?? 1), selIdx = s.rivalIndex ?? 0;
  bf(c, 74, 24, 172, 32, 16, K.card, myT.color, 1.5); avatar(c, 92, 40, 11, myT); txt(c, `TEAM: ${myT.name}`, 110, 44.5, 800, 12, myT.dark);
  coinPill(c, 1076, 24, 130, 32, `${s.coins ?? 0} COINS`);
  ctxt(c, 54, 800, 39, K.ink, "AURORA SHEET"); bf(c, 198, 68, 884, 29, 14.5, K.card, K.bdrS, 1.2);
  ctxt(c, 87, 800, 12, K.sec, "RANDOM ICE & WEAR  ·  FROST TRAILS  ·  MIXED DOUBLES  ·  4 CLUBS & 8-STAGE CAMPAIGN");
  ctxt(c, 122, 600, 12, K.body, "5-Rock Free Guard Zone · Dual Sweepers · Skip's Broom · Hog-Line Meter · Stopwatch & Caliper");

  for (let i = 0; i < 3; i++) {
    const a = LADDER_CARDS[i], b = LADDER_CARDS[i + 1], open = i + 1 < unl, cy = a.y + a.h / 2;
    c.save(); if (!open) c.setLineDash([4, 4]);
    ln(c, a.x + a.w + 2, cy, b.x - 6, cy, open ? K.pri : "rgba(51,107,135,0.38)", 3); c.setLineDash([]);
    c.fillStyle = open ? K.pri : "rgba(51,107,135,0.48)"; c.beginPath(); c.moveTo(b.x - 2, cy); c.lineTo(b.x - 11, cy - 6); c.lineTo(b.x - 11, cy + 6); c.closePath(); c.fill(); c.restore();
  }
  const rungs = ["QUALIFIER", "QUARTER", "SEMIFINAL", "FINAL"], stats = [["Guard Rate", 0.9, 0.3], ["Take-outs", 0.94, 0.62], ["Guard Wall", 0.95, 0.8], ["Frost IQ", 0.98, 0.96]];

  LADDER_CARDS.forEach((b, i) => {
    const { x, y, w, h } = b, rv = RIVALS[i], lk = i >= unl, cl = i < unl - 1, sel = i === selIdx && !lk, cx = x + w / 2, stC = lk ? GRY : cl ? K.teal : rv.color;
    glassCard(c, x, y, w, h, 16);
    if (sel) { c.save(); c.shadowColor = `${rv.color}55`; c.shadowBlur = 16; bf(c, x, y, w, h, 16, null, rv.color, 2.8); c.restore(); }
    txt(c, `RUNG ${i + 1} · ${rungs[i]}`, x + 16, y + 24, 800, 10.5, K.faint);
    bf(c, x + w - 86, y + 11, 72, 20, 10, lk ? "rgba(100,116,139,0.14)" : `${stC}1E`);
    txt(c, lk ? "LOCKED" : cl ? "CLEARED ✓" : "UNLOCKED", x + w - 50, y + 24.5, 800, 10, stC, "center");
    avatar(c, cx, y + 84, 36, rv, lk); drawStoneAt(c, cx + 34, y + 110, 11.5, lk ? { color: "#94A3B8", dark: GRY } : rv, 0.9, false, now);
    txt(c, rv.name, cx, y + 150, 800, 23, lk ? "#475569" : K.ink, "center");
    txt(c, rv.title.toUpperCase(), cx, y + 170, 800, 12.5, lk ? GRY : rv.color, "center"); txt(c, rv.tagline, cx, y + 193, 500, 11.8, K.body, "center");
    const [sN, v1, v2] = stats[i];
    [[sN, v1, y + 212], ["Precision", v2, y + 236]].forEach(([lbl, val, by]) => { txt(c, lbl, x + 18, by + 8, 700, 10, K.faint); bf(c, x + 92, by, w - 110, 8, 4, K.track); bf(c, x + 92, by, (w - 110) * val, 8, 4, lk ? "#94A3B8" : rv.color); });
    cta(c, b, y + 260, 28, sel ? rv.color : lk ? LKB : K.soft, sel ? "★ SELECTED CHALLENGER" : lk ? `BEAT ${RIVALS[i - 1].name} TO UNLOCK` : "CLICK TO SELECT", sel ? "#FFF" : lk ? GRY : K.ink);
  });
  drawBtns(c, s, btns); avatar(c, 90, 624, 13, myT);
  txt(c, `${myT.name} · Sweeper [${myT.sweeperSkill.key}] ${myT.sweeperSkill.label} · ${myT.passiveDesc}`, 112, 628, 700, 11.8, K.body);
  txt(c, "Random ice · R-click sets Skip Broom · Tab replays shot", 1206, 628, 500, 11.5, K.faint, "right");
}

export function drawPauseMenu(c, s) {
  c.fillStyle = K.ov; c.fillRect(0, 0, VIEW.width, VIEW.height); glassCard(c, 390, 78, 500, 582, 18);
  ctxt(c, 118, 800, 24, K.ink, "GAME MENU & CLUBHOUSE");
  ctxt(c, 140, 700, 12.5, K.aur, `${ti(s, 0).name} ${s.score[0]} : ${s.score[1]} ${ti(s, 1).name}  ·  ${ii(s).name}`);
  drawBtns(c, s, overlayButtons(s));
}

export function drawGameOverMenu(c, s) {
  c.fillStyle = K.ov; c.fillRect(0, 0, VIEW.width, VIEW.height); glassCard(c, 360, 124, 560, 480, 18);
  const t0 = ti(s, 0), t1 = ti(s, 1), gain = s.lastCoinGain || 0, cn = s.coins ?? 0;
  if (s.mode === "puzzle") {
    const puz = PUZZLES[s.puzzleIndex ?? 0], res = s.puzzleResult || { stars: 0, summary: "" };
    ctxt(c, 168, 800, 13, K.aur, `ENDGAME PUZZLE — ${puz.name.toUpperCase()}`);
    ctxt(c, 212, 800, 30, K.ink, res.stars > 0 ? "PUZZLE CLEARED!" : "TRY ANOTHER LINE");
    for (let k = 0; k < 3; k++) drawStar(c, 588 + k * 52, 258, 19, k < res.stars);
    ctxt(c, 312, 600, 14, K.body, res.summary);
  } else {
    ctxt(c, 168, 800, 13, K.aur, s.mode === "campaign" ? `CAMPAIGN STAGE ${(s.campaignStage ?? 0) + 1} / 8` : s.mode === "doubles" ? "MIXED DOUBLES FINAL" : "FINAL SCORE");
    ctxt(c, 214, 800, 27, K.ink, s.banner ? s.banner.title.toUpperCase() : `${ti(s, s.score[0] >= s.score[1] ? 0 : 1).name} WINS`);
    ctxt(c, 268, 800, 27, K.ink, `${t0.name}  ${s.score[0]}  :  ${s.score[1]}  ${t1.name}`);
    ctxt(c, 308, 600, 13, K.body, s.message || "");
  }
  coinPill(c, 485, 334, 310, 34, gain > 0 ? `+${gain} COINS  (WALLET: ${cn} C)` : `WALLET: ${cn} COINS`);
  drawBtns(c, s, overlayButtons(s));
}

const GRY = "#64748B", LKB = "rgba(148,163,184,0.18)", ctxt = (c, y, w, sz, col, tx) => txt(c, tx, 640, y, w, sz, col, "center");
const myClub = (s) => CLUBS[s.teamIndex ?? 0] || CLUBS[0], foc = (s, b) => ((s.menuFocus || 0) % b.length + b.length) % b.length;
function activeDr(s) { return s.menuDrawer || (s.showPuzzleDrawer ? "puzzles" : null); }
function cta(c, b, y, h, fill, l, col) { bf(c, b.x + 14, y, b.w - 28, h, 8, fill); txt(c, l, b.x + b.w / 2, y + h * 0.66, 800, 11, col, "center"); }
function card(c, b, ring, lw = 2.5) { glassCard(c, b.x, b.y, b.w, b.h, 14); if (ring) bf(c, b.x, b.y, b.w, b.h, 14, null, ring, lw); }

function drawBtns(c, s, btns) {
  if (!btns.length) return;
  const f = foc(s, btns);
  btns.forEach((b, i) => { if (!b.isCard) { btn(c, b, b.label, i === f, { primary: b.primary, disabled: b.disabled, fs: 12.2, radius: 10 }); if (i === f) bf(c, b.x - 3, b.y - 3, b.w + 6, b.h + 6, 12, null, K.c45, 1.8); } });
}

function drawPuzzles(c, s, btns) {
  glassCard(c, 84, 96, 1112, 540, 20); ctxt(c, 142, 800, 25, K.ink, "ENDGAME PUZZLES — ONE STONE DECIDES IT (+25 C / ★)");
  const f = foc(s, btns);
  PUZZLE_CARDS.forEach((b, i) => {
    const { x, y, w } = b, puz = PUZZLES[i], st = (s.puzzleStars || [])[i] || 0, sel = i === f, rv = RIVALS[puz.rivalIndex];
    card(c, b, sel ? K.pri : null); txt(c, puz.name, x + 16, y + 30, 800, 16, K.ink);
    for (let k = 0; k < 3; k++) drawStar(c, x + w - 54 + k * 18, y + 24, 7.5, k < st);
    drawWrapped(c, puz.goal, x + 16, y + 56, w - 32, 2, 18, 12.2, K.body);
    txt(c, `vs ${rv.name} · ${puz.starHints[2]}`, x + 16, y + 114, 700, 11.2, rv.color);
    cta(c, b, y + 126, 26, sel ? K.pri : K.soft, "PLAY PUZZLE ▶", sel ? "#FFF" : K.sec);
  });
  drawBtns(c, s, btns);
}

function drawCampaign(c, s, btns) {
  glassCard(c, 54, 92, 1172, 544, 20);
  const myT = myClub(s), cl = Math.max(0, s.campaignCleared ?? 0);
  txt(c, "CAMPAIGN CAREER — 8 STAGES & BOUNTIES", 78, 136, 800, 23, K.ink); coinPill(c, 1084, 112, 118, 32, s.coins ?? 0);
  CAMPAIGN_CARDS.forEach((b, i) => {
    const { x, y, w } = b, st = STG[i], rv = RIVALS[st.rivalIndex], lk = i > cl, dn = i < cl, nx = i === cl;
    card(c, b, nx ? myT.color : null); txt(c, st.name, x + 14, y + 26, 800, 14.5, lk ? GRY : K.ink); coinPill(c, x + w - 82, y + 10, 70, 22, st.bounty, "+");
    avatar(c, x + 34, y + 68, 20, rv, lk); txt(c, `vs ${rv.name} · ${st.ends}E`, x + 64, y + 63, 800, 12.5, lk ? GRY : rv.color);
    txt(c, `Hammer: ${!st.hammer ? "YOU" : rv.name}`, x + 64, y + 81, 600, 11, K.muted);
    drawWrapped(c, st.desc, x + 14, y + 108, w - 28, 2, 15, 11.2, K.body);
    cta(c, b, y + 136, 26, nx ? myT.color : dn ? "rgba(13,148,136,0.16)" : LKB, lk ? "LOCKED" : dn ? "CLEARED ✓" : "▶ LAUNCH", nx ? "#FFF" : dn ? K.aur : GRY);
  });
  drawBtns(c, s, btns);
}

function drawClub(c, s, btns, now) {
  glassCard(c, 54, 92, 1172, 544, 20);
  txt(c, "TEAM CLUBHOUSE & PLAYER UPGRADES", 74, 134, 800, 24, K.ink);
  txt(c, "Pick Curling Club (Passive + Sweeper Skill) & spend Coins on permanent upgrades", 74, 154, 600, 12, K.muted);
  coinPill(c, 1068, 110, 132, 34, `${s.coins ?? 0} COINS`);
  TEAM_CARDS.forEach((b, i) => {
    const { x, y, w } = b, t = CLUBS[i], sel = i === (s.teamIndex ?? 0), sk = t.sweeperSkill;
    card(c, b, sel ? t.color : null, 2.6); avatar(c, x + 36, y + 42, 22, t); drawStoneAt(c, x + 56, y + 56, 8.5, t, 0.9, false, now);
    txt(c, t.name, x + 74, y + 36, 800, 18, K.ink); txt(c, t.title.toUpperCase(), x + 74, y + 54, 800, 10.5, t.color);
    txt(c, `Passive: ${t.passiveDesc}`, x + 14, y + 84, 700, 10.5, K.body);
    bf(c, x + 12, y + 94, w - 24, 38, 8, `${t.color}16`, `${t.color}44`, 1);
    txt(c, `★ Sweeper [${sk.key}] ${sk.label} (${sk.cost} EN)`, x + 20, y + 110, 800, 11, t.dark); txt(c, sk.desc, x + 20, y + 125, 500, 10.2, K.body);
    cta(c, b, y + 140, 24, sel ? t.color : K.soft, sel ? "★ ACTIVE TEAM" : "SELECT TEAM", sel ? "#FFF" : K.ink);
  });
  UPGRADES.forEach((u, i) => {
    const ux = 640, uy = 166 + i * 94, lvl = s.upgrades?.[u.id] || 0;
    glassCard(c, ux, uy, 564, 82, 13); txt(c, `${u.name} · ${u.cn}`, ux + 18, uy + 27, 800, 15, K.ink);
    txt(c, `Lv ${lvl} / ${u.max}`, ux + 356, uy + 27, 800, 12.5, lvl > 0 ? K.aur : K.faint, "right"); txt(c, u.desc, ux + 18, uy + 47, 500, 11.5, K.body);
    for (let p = 0; p < u.max; p++) bf(c, ux + 18 + p * 68, uy + 58, 60, 10, 5, p < lvl ? K.teal : K.track);
  });
  drawBtns(c, s, btns);
}
