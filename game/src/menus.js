// Title ladder, Campaign map, Clubhouse upgrades, Puzzle select, Pause & Game-Over overlays.
import { CAMPAIGN_STAGES as STG, DEFAULT_ENDS, PLAYER_TEAMS as CLUBS, RIVALS, UPGRADES, VIEW, iceInfo as ii, teamInfo as ti, upgradeCost } from "./config.js";
import { PUZZLES } from "./puzzles.js";
import { drawStoneAt } from "./rink.js";
import { HOUSE_RINGS, K, avatar, bf, ci, coinPill, drawBackdrop, drawButton as btn, drawStar, drawWrapped, glassCard, ln, mkBtn, txt } from "./ui.js";

export const LADDER_CARDS = RIVALS.map((_, i) => ({ id: `rival:${i}`, rivalIndex: i, x: 74 + i * 290, y: 148, w: 262, h: 302 }));
export const PUZZLE_CARDS = PUZZLES.map((_, i) => ({ id: `puzzle:${i}`, puzzleIndex: i, x: 130 + (i % 3) * 348, y: 178 + Math.floor(i / 3) * 184, w: 324, h: 164 }));
export const CAMPAIGN_CARDS = STG.map((_, i) => ({ id: `stage:${i}`, stageIndex: i, x: 78 + (i % 4) * 286, y: 166 + Math.floor(i / 4) * 190, w: 268, h: 172 }));
export const TEAM_CARDS = CLUBS.map((_, i) => ({ id: `team:${i}`, teamIndex: i, x: 74 + (i % 2) * 280, y: 166 + Math.floor(i / 2) * 190, w: 266, h: 174 }));

const activeDr = (s) => s.menuDrawer || (s.showPuzzleDrawer ? "puzzles" : null);
const cta = (c, b, y, h, fill, l, col) => { bf(c, b.x + 14, y, b.w - 28, h, 8, fill); txt(c, l, b.x + b.w / 2, y + h * 0.66, 800, 11, col, "center"); };

export function overlayButtons(s) {
  const tot = s.totalEnds || DEFAULT_ENDS, rv = RIVALS[s.rivalIndex ?? 0] || RIVALS[0], myT = CLUBS[s.teamIndex ?? 0] || CLUBS[0];
  const unl = Math.max(1, s.unlockedRivals ?? 1), cl = Math.max(0, s.campaignCleared ?? 0), stars = (s.puzzleStars || []).reduce((a, b) => a + (b || 0), 0);
  const rS = (s.ruleset ?? "skill") === "skill" ? "✦ SKILL" : "CLASSIC", aS = (s.aimAssist || "normal").toUpperCase(), kS = (s.releaseMode || "auto").toUpperCase(), dr = activeDr(s);

  if (s.screen === "menu") {
    if (dr === "puzzles") return [...PUZZLE_CARDS.map((c, i) => ({ ...c, label: PUZZLES[i].name, primary: i === (s.puzzleIndex ?? 0) })), mkBtn("closeDrawer", 440, 566, 400, 46, "◀ BACK TO MENU")];
    if (dr === "campaign") return [...CAMPAIGN_CARDS.filter((_, i) => i <= cl).map((c) => ({ ...c, label: STG[c.stageIndex].name, isCard: true })), mkBtn("closeDrawer", 260, 564, 360, 46, "◀ BACK TO MENU"), mkBtn("club", 660, 564, 360, 46, `★ TEAM & UPGRADES (${s.coins ?? 0} C)`, { primary: true })];
    if (dr === "club") {
      const ups = UPGRADES.map((u, i) => { const cost = upgradeCost(u.id, s.upgrades?.[u.id] || 0), ok = cost !== null && (s.coins ?? 0) >= cost; return mkBtn(`upgrade:${u.id}`, 1034, 184 + i * 94, 156, 42, cost === null ? "MAXED ✓" : `UPGRADE · ${cost} C`, { primary: ok, disabled: !ok }); });
      return [...TEAM_CARDS.map((c) => ({ ...c, label: CLUBS[c.teamIndex].name, isCard: true })), ...ups, mkBtn("closeDrawer", 260, 566, 360, 46, "◀ BACK TO MENU"), mkBtn("campaign", 660, 566, 360, 46, `▶ CAMPAIGN (STAGE ${Math.min(8, cl + 1)}/8)`, { primary: true })];
    }
    return [
      ...LADDER_CARDS.filter((_, i) => i < unl).map((c) => ({ ...c, label: RIVALS[c.rivalIndex].name, isCard: true })),
      ...[
        ["campaign", 74, 476, 260, 50, `▶ CAMPAIGN (${Math.min(8, cl + 1)}/8)`, true], ["club", 344, 476, 240, 50, `★ CLUB & UPGRADES (${myT.short})`],
        ["start", 594, 476, 212, 50, `▶ VS ${rv.name} (${tot}E)`], ["doubles", 816, 476, 178, 50, "⚡ MIXED DOUBLES"], ["ruleset", 1004, 476, 202, 50, `MODE: ${rS} ◀ ▶`],
        ["aimAssist", 74, 540, 176, 42, `AIM: ${aS} ◀ ▶`], ["releaseMode", 258, 540, 166, 42, `KICK: ${kS} ◀ ▶`], ["ends", 432, 540, 128, 42, `ENDS: ${tot} ◀ ▶`],
        ["puzzles", 568, 540, 176, 42, `★ PUZZLES (${stars}/18★)`], ["practice", 752, 540, 126, 42, "∞ PRACTICE"], ["hotseat", 886, 540, 122, 42, "2P HOTSEAT"],
        ["mute", 1016, 540, 102, 42, s.muted ? "SND: OFF" : "SND: ON"], ["help", 1126, 540, 80, 42, "? GUIDE"],
      ].map(([id, x, y, w, h, l, p]) => mkBtn(id, x, y, w, h, l, p ? { primary: true } : {})),
    ];
  }
  const col = (items, cx, y0, w, h = 40, g = 7) => items.map(([id, l, p], i) => mkBtn(id, cx - w / 2, y0 + i * (h + g), w, h, l, { primary: Boolean(p) }));
  if (s.paused) return col([
    ["resume", "RESUME", true], ["clubFromGame", `★ TEAM & UPGRADES (${s.coins ?? 0} COINS)`], ["campaignFromGame", `▶ CAMPAIGN (${Math.min(8, cl + 1)}/8)`],
    ["aimAssist", `AIM GUIDE: ${aS}   ◀ ▶`], ["releaseMode", `RELEASE TIMING: ${kS}   ◀ ▶`], ["ruleset", `RULESET: ${rS} MODE   ◀ ▶`],
    ["ends", `MATCH ENDS: ${tot} ENDS   ◀ ▶`], ["puzzlesFromGame", "★ ENDGAME PUZZLES (6)"], ["mute", s.muted ? "SOUND: OFF" : "SOUND: ON"],
    ["restart", s.mode === "puzzle" ? "RETRY PUZZLE" : "RESTART (NEW RANDOM ICE)"], ["quit", "MAIN MENU"],
  ], 640, 152, 404, 33, 5);

  if (s.showGameOverMenu && s.phase === "matchOver") {
    const up = ["clubFromGame", `★ UPGRADE PLAYERS (${s.coins ?? 0} COINS)`];
    if (s.mode === "puzzle") {
      const nxt = (s.puzzleIndex ?? 0) < PUZZLES.length - 1;
      return col([...(nxt ? [["nextPuzzle", "NEXT PUZZLE ▶", true]] : []), ["restart", "RETRY FOR ★★★", !nxt], up, ["quit", "MAIN MENU"]], 640, 396, 370, 42, 9);
    }
    if (s.mode === "campaign") {
      const won = s.score[0] > s.score[1], nxt = won && (s.campaignStage ?? 0) < STG.length - 1;
      return col([...(nxt ? [["nextStage", `NEXT STAGE (${(s.campaignStage ?? 0) + 2}/8) ▶`, true]] : []), [up[0], up[1], !nxt && won], ["rematch", won ? "REPLAY STAGE" : "RETRY STAGE", !won], ["campaignFromGame", "CAMPAIGN MAP"]], 640, 396, 380, 42, 9);
    }
    const nxt = (s.mode === "ai" || s.mode === "doubles") && s.score[0] > s.score[1] && (s.rivalIndex ?? 0) < 3;
    return col([...(nxt ? [["nextRival", `CHALLENGE ${RIVALS[(s.rivalIndex ?? 0) + 1].name} ▶`, true]] : []), up, ["rematch", "PLAY AGAIN (NEW RANDOM ICE)", !nxt], ["quit", "MAIN MENU"]], 640, 396, 380, 42, 9);
  }
  return [];
}

function drawBtns(c, s, btns) {
  if (!btns.length) return;
  const f = ((s.menuFocus || 0) % btns.length + btns.length) % btns.length;
  btns.forEach((b, i) => {
    if (b.isCard) return;
    btn(c, b, b.label, i === f, { primary: b.primary, disabled: b.disabled, fontSize: 12.2, radius: 10 });
    if (i === f) bf(c, b.x - 3, b.y - 3, b.w + 6, b.h + 6, 12, null, K.c45, 1.8);
  });
}

function drawPuzzles(c, s, btns) {
  glassCard(c, 84, 96, 1112, 540, 20);
  txt(c, "ENDGAME PUZZLES — ONE STONE DECIDES IT (+25 COINS / STAR)", 640, 142, 800, 25, K.ink, "center");
  const f = ((s.menuFocus || 0) % btns.length + btns.length) % btns.length;
  PUZZLE_CARDS.forEach((b, i) => {
    const puz = PUZZLES[i], st = (s.puzzleStars || [])[i] || 0, sel = i === f, rv = RIVALS[puz.rivalIndex];
    glassCard(c, b.x, b.y, b.w, b.h, 14); if (sel) bf(c, b.x, b.y, b.w, b.h, 14, null, K.pri, 2.4);
    txt(c, puz.name, b.x + 16, b.y + 30, 800, 16, K.ink);
    for (let k = 0; k < 3; k++) drawStar(c, b.x + b.w - 54 + k * 18, b.y + 24, 7.5, k < st);
    drawWrapped(c, puz.goal, b.x + 16, b.y + 56, b.w - 32, 2, 18, 12.2, K.body);
    txt(c, `vs ${rv.name} · ${puz.starHints[2]}`, b.x + 16, b.y + 114, 700, 11.2, rv.color);
    cta(c, b, b.y + 126, 26, sel ? K.pri : K.soft, "PLAY PUZZLE ▶", sel ? "#FFFFFF" : K.sec);
  });
  drawBtns(c, s, btns);
}

function drawCampaign(c, s, btns) {
  glassCard(c, 54, 92, 1172, 544, 20);
  const myT = CLUBS[s.teamIndex ?? 0] || CLUBS[0], cl = Math.max(0, s.campaignCleared ?? 0);
  txt(c, "CAMPAIGN CAREER — 8 STAGES · RANDOM ICE & BOSS BOUNTIES", 78, 136, 800, 23, K.ink); coinPill(c, 1084, 112, 118, 32, s.coins ?? 0);
  CAMPAIGN_CARDS.forEach((b, i) => {
    const st = STG[i], rv = RIVALS[st.rivalIndex], lk = i > cl, dn = i < cl, nx = i === cl;
    glassCard(c, b.x, b.y, b.w, b.h, 14); if (nx) bf(c, b.x, b.y, b.w, b.h, 14, null, myT.color, 2.5);
    txt(c, st.name, b.x + 14, b.y + 26, 800, 14.5, lk ? "#64748B" : K.ink); coinPill(c, b.x + b.w - 82, b.y + 10, 70, 22, st.bounty, "+");
    avatar(c, b.x + 34, b.y + 68, 20, rv, lk);
    txt(c, `vs ${rv.name} · ${st.ends} ENDS`, b.x + 64, b.y + 63, 800, 12.5, lk ? "#64748B" : rv.color);
    txt(c, st.hammer === 0 ? "Hammer: YOU" : `Hammer: ${rv.name}`, b.x + 64, b.y + 81, 600, 11, K.muted);
    drawWrapped(c, st.desc, b.x + 14, b.y + 108, b.w - 28, 2, 15, 11.2, K.body);
    cta(c, b, b.y + 136, 26, nx ? myT.color : dn ? "rgba(13,148,136,0.16)" : "rgba(148,163,184,0.18)", lk ? "LOCKED" : dn ? "CLEARED ✓ · REPLAY" : "▶ LAUNCH STAGE", nx ? "#FFFFFF" : dn ? K.aur : "#64748B");
  });
  drawBtns(c, s, btns);
}

function drawClub(c, s, btns, now) {
  glassCard(c, 54, 92, 1172, 544, 20);
  txt(c, "TEAM CLUBHOUSE & PLAYER ABILITY UPGRADES", 74, 134, 800, 24, K.ink);
  txt(c, "Select your Curling Club (Passive + Sweeper Skill) & spend Campaign Coins on permanent upgrades", 74, 154, 600, 12, K.muted);
  coinPill(c, 1068, 110, 132, 34, `${s.coins ?? 0} COINS`);
  TEAM_CARDS.forEach((b, i) => {
    const t = CLUBS[i], sel = i === (s.teamIndex ?? 0), sk = t.sweeperSkill;
    glassCard(c, b.x, b.y, b.w, b.h, 14); if (sel) bf(c, b.x, b.y, b.w, b.h, 14, null, t.color, 2.6);
    avatar(c, b.x + 36, b.y + 42, 22, t); drawStoneAt(c, b.x + 56, b.y + 56, 8.5, t, 0.9, false, now);
    txt(c, t.name, b.x + 74, b.y + 36, 800, 18, K.ink); txt(c, t.title.toUpperCase(), b.x + 74, b.y + 54, 800, 10.5, t.color);
    txt(c, `Passive: ${t.passiveDesc}`, b.x + 14, b.y + 84, 700, 10.5, K.body);
    bf(c, b.x + 12, b.y + 94, b.w - 24, 38, 8, `${t.color}16`, `${t.color}44`, 1);
    txt(c, `★ Sweeper [${sk.key}] ${sk.label} (${sk.cost} EN)`, b.x + 20, b.y + 110, 800, 11, t.dark);
    txt(c, sk.desc, b.x + 20, b.y + 125, 500, 10.2, K.body);
    cta(c, b, b.y + 140, 24, sel ? t.color : K.soft, sel ? "★ ACTIVE TEAM" : "SELECT TEAM", sel ? "#FFFFFF" : K.ink);
  });
  UPGRADES.forEach((u, i) => {
    const ux = 640, uy = 166 + i * 94, lvl = s.upgrades?.[u.id] || 0;
    glassCard(c, ux, uy, 564, 82, 13);
    txt(c, `${u.name} · ${u.cn}`, ux + 18, uy + 27, 800, 15, K.ink);
    txt(c, `Lv ${lvl} / ${u.max}`, ux + 356, uy + 27, 800, 12.5, lvl > 0 ? K.aur : K.faint, "right");
    txt(c, u.desc, ux + 18, uy + 47, 500, 11.5, K.body);
    for (let p = 0; p < u.max; p++) bf(c, ux + 18 + p * 68, uy + 58, 60, 10, 5, p < lvl ? K.teal : K.track);
  });
  drawBtns(c, s, btns);
}

export function drawTitleMenu(c, s, now) {
  drawBackdrop(c, now);
  c.save(); c.globalAlpha = 0.3; [190, 138, 82, 34].forEach((r, i) => ci(c, 640, 82, r, HOUSE_RINGS[i])); c.restore();
  const btns = overlayButtons(s), dr = activeDr(s);
  if (dr === "puzzles") return drawPuzzles(c, s, btns);
  if (dr === "campaign") return drawCampaign(c, s, btns);
  if (dr === "club") return drawClub(c, s, btns, now);

  const myT = CLUBS[s.teamIndex ?? 0] || CLUBS[0], unl = Math.max(1, s.unlockedRivals ?? 1), selIdx = s.rivalIndex ?? 0;
  bf(c, 74, 24, 172, 32, 16, K.card, myT.color, 1.5);
  avatar(c, 92, 40, 11, myT); txt(c, `TEAM: ${myT.name}`, 110, 44.5, 800, 12, myT.dark); coinPill(c, 1076, 24, 130, 32, `${s.coins ?? 0} COINS`);
  txt(c, "AURORA SHEET", 640, 54, 800, 39, K.ink, "center");
  bf(c, 198, 68, 884, 29, 14.5, K.card, K.bdrS, 1.2);
  txt(c, "RANDOM ICE & WEAR  ·  FROST TRAILS  ·  MIXED DOUBLES  ·  4 CLUBS & 8-STAGE CAMPAIGN", 640, 87, 800, 12, K.sec, "center");
  txt(c, "5-Rock Free Guard Zone · Dual Sweepers · Skip's Target Broom · Hog-Line Release Meter & Caliper Measure", 640, 122, 600, 12, K.body, "center");

  for (let i = 0; i < 3; i++) {
    const a = LADDER_CARDS[i], b = LADDER_CARDS[i + 1], open = i + 1 < unl, cy = a.y + a.h / 2;
    c.save(); if (!open) c.setLineDash([4, 4]);
    ln(c, a.x + a.w + 2, cy, b.x - 6, cy, open ? K.pri : "rgba(51,107,135,0.38)", 3); c.setLineDash([]);
    c.fillStyle = open ? K.pri : "rgba(51,107,135,0.48)";
    c.beginPath(); c.moveTo(b.x - 2, cy); c.lineTo(b.x - 11, cy - 6); c.lineTo(b.x - 11, cy + 6); c.closePath(); c.fill(); c.restore();
  }
  const rungs = ["RUNG 1 · QUALIFIER", "RUNG 2 · QUARTER", "RUNG 3 · SEMIFINAL", "RUNG 4 · GRAND FINAL"];
  const stats = [["Guard Rate", 0.9, 0.3], ["Take-outs", 0.94, 0.62], ["Guard Wall", 0.95, 0.8], ["Frost IQ", 0.98, 0.96]];

  LADDER_CARDS.forEach((b, i) => {
    const rv = RIVALS[i], lk = i >= unl, cl = i < unl - 1, sel = i === selIdx && !lk;
    glassCard(c, b.x, b.y, b.w, b.h, 16);
    if (sel) { c.save(); c.shadowColor = `${rv.color}55`; c.shadowBlur = 16; bf(c, b.x, b.y, b.w, b.h, 16, null, rv.color, 2.8); c.restore(); }
    txt(c, rungs[i], b.x + 16, b.y + 24, 800, 10.5, K.faint);
    const stT = lk ? "LOCKED" : cl ? "CLEARED ✓" : "UNLOCKED", stC = lk ? "#64748B" : cl ? K.teal : rv.color;
    bf(c, b.x + b.w - 86, b.y + 11, 72, 20, 10, lk ? "rgba(100,116,139,0.14)" : `${stC}1E`);
    txt(c, stT, b.x + b.w - 50, b.y + 24.5, 800, 10, stC, "center");
    avatar(c, b.x + b.w / 2, b.y + 84, 36, rv, lk);
    drawStoneAt(c, b.x + b.w / 2 + 34, b.y + 110, 11.5, lk ? { color: "#94A3B8", dark: "#64748B" } : rv, 0.9, false, now);
    txt(c, rv.name, b.x + b.w / 2, b.y + 150, 800, 23, lk ? "#475569" : K.ink, "center");
    txt(c, rv.title.toUpperCase(), b.x + b.w / 2, b.y + 170, 800, 12.5, lk ? "#64748B" : rv.color, "center");
    txt(c, rv.tagline, b.x + b.w / 2, b.y + 193, 500, 11.8, K.body, "center");
    const [sN, v1, v2] = stats[i];
    [[sN, v1, b.y + 212], ["Precision", v2, b.y + 236]].forEach(([lbl, val, by]) => {
      txt(c, lbl, b.x + 18, by + 8, 700, 10, K.faint);
      bf(c, b.x + 92, by, b.w - 110, 8, 4, K.track); bf(c, b.x + 92, by, (b.w - 110) * val, 8, 4, lk ? "#94A3B8" : rv.color);
    });
    cta(c, b, b.y + 260, 28, sel ? rv.color : lk ? "rgba(148,163,184,0.18)" : K.soft, sel ? "★ SELECTED CHALLENGER" : lk ? `DEFEAT ${RIVALS[i - 1].name} TO UNLOCK` : "CLICK TO SELECT", sel ? "#FFFFFF" : lk ? "#64748B" : K.ink);
  });
  drawBtns(c, s, btns);
  avatar(c, 90, 624, 13, myT);
  txt(c, `${myT.name} · Sweeper [${myT.sweeperSkill.key}] ${myT.sweeperSkill.label} · ${myT.passiveDesc}`, 112, 628, 700, 11.8, K.body);
  txt(c, "Random ice every match · Right-click places Skip Broom · Arrow keys + Enter", 1206, 628, 500, 11.5, K.faint, "right");
}

export function drawPauseMenu(c, s) {
  c.fillStyle = K.ov; c.fillRect(0, 0, VIEW.width, VIEW.height);
  glassCard(c, 390, 78, 500, 582, 18);
  txt(c, "GAME MENU & CLUBHOUSE", 640, 118, 800, 24, K.ink, "center");
  txt(c, `${ti(s, 0).name} ${s.score[0]} : ${s.score[1]} ${ti(s, 1).name}  ·  ${ii(s).name}`, 640, 140, 700, 12.5, K.aur, "center");
  drawBtns(c, s, overlayButtons(s));
}

export function drawGameOverMenu(c, s) {
  c.fillStyle = K.ov; c.fillRect(0, 0, VIEW.width, VIEW.height);
  glassCard(c, 360, 124, 560, 480, 18);
  const t0 = ti(s, 0), t1 = ti(s, 1), gain = s.lastCoinGain || 0;
  if (s.mode === "puzzle") {
    const puz = PUZZLES[s.puzzleIndex ?? 0], res = s.puzzleResult || { stars: 0, summary: "" };
    txt(c, `ENDGAME PUZZLE — ${puz.name.toUpperCase()}`, 640, 168, 800, 13, K.aur, "center");
    txt(c, res.stars > 0 ? "PUZZLE CLEARED!" : "TRY ANOTHER LINE", 640, 212, 800, 30, K.ink, "center");
    for (let k = 0; k < 3; k++) drawStar(c, 588 + k * 52, 258, 19, k < res.stars);
    txt(c, res.summary, 640, 312, 600, 14, K.body, "center");
  } else {
    txt(c, s.mode === "campaign" ? `CAMPAIGN STAGE ${(s.campaignStage ?? 0) + 1} / 8` : s.mode === "doubles" ? "MIXED DOUBLES FINAL" : "FINAL SCORE", 640, 168, 800, 13, K.aur, "center");
    txt(c, s.banner ? s.banner.title.toUpperCase() : `${ti(s, s.score[0] >= s.score[1] ? 0 : 1).name} WINS`, 640, 214, 800, 27, K.ink, "center");
    txt(c, `${t0.name}  ${s.score[0]}  :  ${s.score[1]}  ${t1.name}`, 640, 268, 800, 27, K.ink, "center");
    txt(c, s.message || "", 640, 308, 600, 13, K.body, "center");
  }
  coinPill(c, 485, 334, 310, 34, gain > 0 ? `+${gain} COINS  (WALLET: ${s.coins ?? 0} C)` : `WALLET: ${s.coins ?? 0} COINS`);
  drawBtns(c, s, overlayButtons(s));
}
