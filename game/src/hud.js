// Broadcast HUD: top scoreboard, left tactical controls, house radar inset, ice gauge & field guide.
import { BACK_LINE_X, CAMPAIGN_STAGES as STG, DEFAULT_ENDS, HACK_CAM_X as KCX, HOG_LINE_X, HOUSE, HOUSE_CAM_X as HCX, POWER_MAX as PMAX, POWER_MIN as PMIN, RIVALS, SHEET, STONE_RADIUS as SR, VIEW, iceInfo as ii, playerMods, teamInfo as ti, teamSkills, weightLabel } from "./config.js";
import { iceCellAt } from "./physics.js";
import { isHumanControlled as isHum } from "./match.js";
import { PUZZLES } from "./puzzles.js";
import { HOUSE_RINGS, K, avatar, badge, bf, ci, clp, coinPill, divider, drawButton as btn, drawHammerPill, drawStar, drawWrapped, font, glassCard, lgrad, ln, mkBtn, rr, txt } from "./ui.js";

export const PANEL_X = 12, WEIGHT_SLIDER = { x: 28, y: 338, w: 212, h: 24 }, INSET = { x: 1040, y: 94, w: 212, h: 236, cx: 1146, houseY: 152, k: 0.34 };
export const BUTTONS = [
  ["replay", 936, 18, 86, 28, "↺ REPLAY", { replayOnly: true }], ["help", 1126, 15, 34, 34, "?"], ["pause", 1168, 15, 86, 34, "MENU"], ["housePip", 1040, 94, 212, 236, ""],
  ["spinLeft", 28, 440, 66, 34, "↺ A"], ["spinStraight", 101, 440, 66, 34, "↑ S"], ["spinRight", 174, 440, 66, 34, "D ↻"],
  ["view", 28, 506, 136, 36, "▲ House (V)"], ["kickToggle", 170, 506, 70, 36, "KICK\nAUTO"],
  ["skill:0", 28, 596, 66, 58, "FREEZE", { skillOnly: true }], ["skill:1", 101, 596, 66, 58, "CURL+", { skillOnly: true }], ["skill:2", 174, 596, 66, 58, "HAMMER", { skillOnly: true }],
  ["clearIce", 1040, 504, 212, 28, "Resurface Random Ice (C)", { practiceOnly: true }], ["powerPlay", 1040, 508, 212, 26, "⚡ POWER PLAY WING (B)", { doublesOnly: true }],
  ["sweepL", 1040, 574, 66, 56, "◀ LEFT\nQ"], ["sweep", 1113, 574, 66, 56, "SWEEP\nSpace"], ["sweepR", 1186, 574, 66, 56, "RIGHT ▶\nE"],
].map(([id, x, y, w, h, l, ex]) => mkBtn(id, x, y, w, h, l, ex));

export function drawTopBar(c, s) {
  glassCard(c, 12, 8, 1256, 48, 13);
  const t0 = ti(s, 0), t1 = ti(s, 1), ice = ii(s), tot = s.totalEnds || DEFAULT_ENDS, md = s.mode, mw = (sz, tx) => { c.font = font(800, sz); return c.measureText(tx).width; };
  txt(c, "AURORA", 26, 39, 800, 20, K.ink); const aw = mw(20, "AURORA"); txt(c, "SHEET", 32 + aw, 39, 800, 20, K.sec);
  const ex = Math.round(44 + aw + mw(20, "SHEET")), sk = s.ruleset !== "classic" && md !== "puzzle", es = `${Math.min(s.end, tot)}/${tot}`;
  const base = md === "practice" ? "PRACTICE ∞" : md === "puzzle" ? `PUZZLE ${(s.puzzleIndex ?? 0) + 1}/6` : md === "doubles" ? `DOUBLES · END ${es}` : md === "campaign" ? `STG ${(s.campaignStage ?? 0) + 1}/8 · END ${es}` : s.extraEnd ? "EXTRA END" : `END ${es}`;
  const pill = `${base} · ❄ ${ice.short}${sk ? " · ✦" : ""}`, pw = Math.max(102, Math.round(mw(11, pill)) + 20);
  bf(c, ex, 18, pw, 28, 14, sk ? "rgba(13,148,136,0.14)" : K.soft, sk ? "rgba(13,148,136,0.42)" : K.bdrS, 1.1);
  txt(c, pill, ex + pw / 2, 36, 800, 11, sk ? K.aur : "#075985", "center");

  const n0 = mw(15.5, t0.name), n1 = mw(15.5, t1.name), s0 = mw(25, String(s.score[0])), s1 = mw(25, String(s.score[1])), h0 = md !== "practice" && !s.hammer, h1 = md !== "practice" && s.hammer === 1, my = 32;
  let x = 660 - ((h0 ? 82 : 0) + 90 + n0 + n1 + s0 + s1 + (h1 ? 82 : 0)) / 2;
  if (h0) { drawHammerPill(c, x, my); x += 82; }
  avatar(c, x + 9, my, 10, t0); x += 24; txt(c, t0.name, x, my + 5.5, 800, 15.5, K.ink); x += n0 + 12;
  txt(c, String(s.score[0]), x, my + 9, 800, 25, K.ink); x += s0; txt(c, ":", x + 11, my + 6.5, 700, 19, K.muted, "center"); x += 22;
  txt(c, String(s.score[1]), x, my + 9, 800, 25, K.ink); x += s1 + 12; txt(c, t1.name, x, my + 5.5, 800, 15.5, K.ink); x += n1 + 4;
  avatar(c, x + 11, my, 10, t1); x += 24; if (h1) drawHammerPill(c, x, my);
  if (s.lastReplay && (s.replayActive || (s.phase !== "sliding" && s.phase !== "kick"))) btn(c, btnOf("replay"), s.replayActive ? "■ LIVE" : "↺ REPLAY", Boolean(s.replayActive), { fs: 10.5, accent: K.teal, accentDark: K.aur });
  coinPill(c, 1030, 18, 86, 28, s.coins ?? 0);
  btn(c, btnOf("help"), "?", Boolean(s.showHelp), { fs: 14 }); btn(c, btnOf("pause"), "☰ MENU", Boolean(s.paused), { fs: 12 });
}

export function drawLeftPanel(c, s, sim = null) {
  glassCard(c, 12, 64, 244, 644);
  const x = 28, w = 212, ph = s.phase, md = s.mode ?? "ai", rn = s.running, aT = ti(s, ph === "sliding" && rn ? rn.team : s.turn), myT = ti(s, 0), hum = isHum(md, s.turn), pi = s.puzzleIndex ?? 0;
  const tTxt = ph === "sliding" && rn ? `${aT.name} sliding…` : ph === "kick" ? `${aT.name} kicking out…` : ph === "measure" ? "Official measure…"
    : md === "puzzle" ? PUZZLES[pi].name : md === "practice" ? `Practice · Shot #${s.thrown + 1}` : ph === "aim" ? (md === "2p" ? `${aT.name} · P${s.turn + 1}` : hum ? `${myT.name} · Your stone` : `${aT.name} calling…`) : ph === "matchOver" ? "Match complete" : "End settled";
  avatar(c, x + 12, 92, 12, aT); txt(c, tTxt, x + 30, 97, 800, 13.5, K.ink);
  drawWrapped(c, s.message, x, 121, w, 3, 17.5, 12, K.body); divider(c, x, 184, w);

  if (md === "puzzle") {
    const puz = PUZZLES[pi], earn = (s.puzzleStars || [])[pi] || 0;
    txt(c, "STAR TARGETS", x, 204, 700, 11, K.faint);
    for (let k = 0; k < 3; k++) drawStar(c, x + w - 36 + k * 16, 200, 6.5, k < earn);
    puz.starHints.forEach((h, i) => txt(c, h, x, 224 + i * 17, 600, 11.5, i < earn ? K.aur : K.body));
  } else if (md === "practice") {
    txt(c, `SANDBOX · ${ii(s).name}`, x, 204, 700, 10.5, K.faint);
    txt(c, `Frost trails: ${(s.frostTracks || []).length} · Ghost (G): ${s.showGhost === false ? "OFF" : "ON"}`, x, 228, 600, 11.5, K.body);
    txt(c, "R-click/T: Skip Broom · Tab: Replay", x, 250, 600, 11.5, K.muted);
  } else {
    const tot = s.totalEnds || DEFAULT_ENDS, ex = Boolean(s.extraEnd || s.endScores.length > tot), cols = ex ? tot + 1 : tot, cmp = cols > 5, c0 = cmp ? 74 : 102, dx = (232 - c0) / cols;
    txt(c, "ENDS", x, 206, 700, 10.5, K.faint);
    for (let e = 0; e < cols; e++) txt(c, e < tot ? String(e + 1) : "E", c0 + e * dx, 206, 700, cmp ? 10.5 : 11.5, (e + 1 === s.end || (ex && e === tot && s.extraEnd)) && ph !== "matchOver" ? K.sec : K.faint, "center");
    txt(c, "T", 232, 206, 700, 10.5, K.faint, "center");
    [0, 1].forEach((i) => {
      const tm = ti(s, i), ry = 232 + i * 24;
      ci(c, x + 4.5, ry - 4, 4, tm.color); txt(c, cmp ? tm.short : tm.name, x + 13, ry, 800, cmp ? 11 : 11.5, K.ink);
      for (let e = 0; e < cols; e++) { const r = s.endScores[e], cl = r ? (r.team === i ? String(r.points) : r.team === -1 ? "0" : "·") : "—"; txt(c, cl, c0 + e * dx, ry, r?.team === i ? 800 : 600, cmp ? 11.5 : 12.5, r?.team === i ? K.ink : K.faint, "center"); }
      txt(c, String(s.score[i]), 232, ry, 800, 13, K.aur, "center");
    });
  }
  divider(c, x, 276, w);

  const dPow = ph === "sliding" && s.aiCall?.power ? s.aiCall.power : s.aim.power, dSpin = ph === "sliding" && rn ? rn.spin : s.aim.spin;
  const wt = clp(Math.round((dPow - PMIN) / (PMAX - PMIN) * 100), 0, 100), bY = WS.y + 5, wLbl = sim && sim.frostRatio >= 0.25 && dPow < 948 ? "Frost Draw" : weightLabel(dPow);
  txt(c, "WEIGHT", x, 304, 700, 11, K.faint); txt(c, `${wLbl} · ${wt}%`, x + w, 304, 800, 13.5, K.aur, "right");
  bf(c, WS.x, bY, WS.w, 12, 6, K.track, K.bdr, 1); bf(c, WS.x, bY, Math.max(10, WS.w * wt / 100), 12, 6, wt > 75 ? "#6366F1" : wt > 38 ? K.pri : K.teal);
  ci(c, WS.x + clp(WS.w * wt / 100, 7, WS.w - 7), bY + 6, 8.5, "#FFF", K.pri, 2.2);
  txt(c, "Guard ~30% · Button ~41% · R-click: Broom", x, 378, 600, 10.2, K.faint); divider(c, x, 398, w);

  txt(c, "SPIN", x, 424, 700, 11, K.faint); txt(c, !dSpin ? "straight ↑" : dSpin > 0 ? "bends right →" : "← bends left", x + w, 424, 600, 11.5, K.muted, "right");
  for (const [id, m] of [["spinLeft", dSpin < 0], ["spinStraight", !dSpin], ["spinRight", dSpin > 0]]) btn(c, btnOf(id), btnOf(id).label, ph === "aim" && m, { fs: 12 });
  divider(c, x, 490, w);

  const atH = !s.camera?.overview && (s.camera?.x ?? KCX) > (KCX + HCX) / 2, km = (s.releaseMode || "auto") === "meter";
  btn(c, btnOf("view"), s.camera?.overview ? "Overview (⇧V)" : atH ? "▼ Hack (V)" : "▲ House (V)", Boolean(s.camera?.overview), { fs: 11.5 });
  btn(c, btnOf("kickToggle"), `KICK (K)\n${km ? "METER" : "AUTO"}`, km, { fs: 10, accent: K.teal, accentDark: K.aur });

  if (s.ruleset !== "classic" && md !== "puzzle") {
    divider(c, x, 552, w);
    const eT = md === "2p" ? (ph === "sliding" && rn ? rn.team : s.turn) : 0, en = Math.round(s.energy?.[eT] ?? 45), rEn = Math.round(s.energy?.[1] ?? 45);
    txt(c, `✦ ${myT.name} ENERGY`, x, 570, 800, 10.5, myT.dark); txt(c, `${en} / 100`, x + w, 570, 800, 11.5, en >= 30 ? myT.color : K.faint, "right");
    bf(c, x, 577, w, 9, 4.5, K.track, K.bdr, 1); if (en > 0) bf(c, x, 577, Math.max(8, w * Math.min(100, en) / 100), 9, 4.5, en >= 45 ? myT.color : K.pri);
    teamSkills(s).forEach((sk, idx) => {
      const box = btnOf(`skill:${idx}`), arm = ph === "aim" && s.armedSkill === sk.id, live = ph === "sliding" && rn?.activeSkill === sk.id;
      const ok = arm || (!(sk.phase === "sliding" && ph !== "sliding") && en >= sk.cost && (ph === "aim" ? hum : Boolean(rn && isHum(md, rn.team))));
      btn(c, box, `${sk.sig ? "★" : ""}${sk.label}\n${sk.key} · ${sk.cost} EN`, arm || live, { disabled: !ok && !live, accent: sk.sig ? myT.color : (idx === 2 ? "#D97706" : K.pri), accentDark: sk.sig ? myT.dark : (idx === 2 ? "#B45309" : K.sec), ring: sk.sig ? myT.color : null, fs: 10.6 });
    });
    const sub = s.armedSkill ? `Armed: ${s.armedSkill.toUpperCase()} (tap refunds)` : md !== "2p" && md !== "practice" ? `${ti(s, 1).short} ${rEn}% · ${RIVALS[s.rivalIndex ?? 0].skillName}` : myT.passiveDesc;
    txt(c, sub, x, 676, 600, 10.2, s.armedSkill ? myT.dark : K.faint);
  } else {
    divider(c, x, 554, w);
    txt(c, `${myT.name} PASSIVE`, x, 574, 800, 10.5, myT.dark); txt(c, myT.passiveDesc, x, 594, 600, 11, K.body);
    txt(c, "Hold ice / Space + Q/E · sweep & scrub", x, 622, 500, 11, K.faint); txt(c, "Right-click / T · place Skip's broom", x, 644, 500, 11, K.faint);
  }
}

export function drawRightPanel(c, s, res, sim, rat, wear = 0) {
  glassCard(c, 1024, 64, 244, 644);
  const x = 1040, w = 212, md = s.mode;
  drawHouseInset(c, s, res, sim, rat); divider(c, x, 370, w); drawIceGauge(c, s, sim, wear); divider(c, x, 440, w);
  if (md === "practice") {
    txt(c, "PRACTICE (∞ STONES)", x, 460, 700, 10.5, K.faint); txt(c, "Random ice, broom, ghost & replay", x, 484, 600, 11, K.body);
    btn(c, btnOf("clearIce"), btnOf("clearIce").label, false, { fs: 11 });
  } else if (md === "puzzle") {
    txt(c, "ENDGAME PUZZLE", x, 460, 700, 10.5, K.faint); txt(c, "1 Hammer Stone · +25 C / ★", x, 486, 800, 12.5, K.ink);
    txt(c, "R: retry w/ Ghost · Tab: Replay", x, 512, 600, 11.2, K.muted);
  } else {
    const per = md === "doubles" ? 5 : 8, fgzR = Math.max(0, (per === 5 ? 3 : 5) - (s.thrown || 0));
    txt(c, per === 5 ? "MIXED DOUBLES (5)" : "STONES LEFT", x, 458, 700, 10.2, K.faint);
    if (fgzR > 0) txt(c, `FGZ ${fgzR} left`, x + w, 458, 700, 10, K.sec, "right");
    [0, 1].forEach((i) => {
      const tm = ti(s, i), ry = 478 + i * 21, used = s.stones.filter((st) => st.team === i).length;
      const pre = per === 5 ? 1 : md === "campaign" ? (STG[s.campaignStage]?.preset || []).filter((p) => p[0] === i).length : 0, rem = Math.max(0, per - Math.max(0, used - pre));
      txt(c, tm.short, x, ry + 4, 800, 11, tm.color);
      for (let k = 0; k < per; k++) { const cx = x + 42 + k * (per === 5 ? 24 : 18.5), has = k < rem; ci(c, cx, ry, 5.8, has ? tm.color : K.track, has ? null : K.bdr, 1); if (has) ci(c, cx, ry, 2.2, tm.light); }
      txt(c, `×${rem}`, x + w, ry + 4, 700, 11.2, K.muted, "right");
    });
    if (per === 5 && !s.thrown && !s.hammer && !s.powerPlayUsed?.[0]) {
      const pb = btnOf("powerPlay");
      btn(c, pb, s.powerPlaySide ? `⚡ WING PP (${s.powerPlaySide > 0 ? "R" : "L"})` : pb.label, Boolean(s.powerPlaySide), { fs: 10.5, accent: "#D97706", accentDark: "#B45309" });
    }
  }
  divider(c, x, 540, w);
  const side = s.sweepSide || 0, sw = Boolean(s.sweeping) && s.phase === "sliding";
  txt(c, sw ? "SWEEPING & SCRUBBING FROST" : "SWEEP PAD · HOLD ICE OR SPACE", x, 562, 700, 10.2, sw ? K.aur : K.faint);
  for (const [id, ok] of [["sweepL", side < 0], ["sweep", !side], ["sweepR", side > 0]]) btn(c, btnOf(id), btnOf(id).label, sw && ok, { sweep: true });
  txt(c, "Hold Space or Ice: carry & erase frost", INS.cx, 654, 500, 11, K.faint, "center");
  txt(c, `Q/E or Mouse L/R carves (${Math.round(playerMods(s).carveMult * 100)}%)`, INS.cx, 674, 500, 11, K.faint, "center");
}

export function drawBanner(c, s) {
  if (!s.banner || (s.showGameOverMenu && s.phase === "matchOver")) return;
  glassCard(c, 380, 576, 520, 114, 16); bf(c, 380, 576, 520, 114, 16, null, K.c45, 1.8);
  txt(c, s.banner.title.toUpperCase(), 640, 614, 800, 22, K.ink, "center");
  txt(c, s.banner.sub, 640, 644, 700, 14.5, K.aur, "center"); txt(c, s.banner.hint, 640, 670, 500, 12.5, K.muted, "center");
}

export function drawHelp(c, s) {
  if (!s.showHelp) return;
  c.fillStyle = K.ov; c.fillRect(0, 0, VIEW.width, VIEW.height);
  const x = 112, y = 46, w = 1056, h = 628;
  glassCard(c, x, y, w, h, 18);
  txt(c, "AURORA SHEET — FIELD GUIDE", x + 32, y + 42, 800, 23, K.ink);
  txt(c, "Random Ice & Wear · Frost Trails · Mixed Doubles · Skip Broom · Stopwatch & Replay", x + 32, y + 66, 700, 12.2, K.aur);
  divider(c, x + 32, y + 82, w - 64);
  txt(c, "MECHANICS & MODES", x + 32, y + 108, 800, 12, K.sec); txt(c, "CONTROLS & WCF RULES", x + 548, y + 108, 800, 12, K.sec);
  ln(c, x + 528, y + 96, x + 528, y + h - 52, K.div, 1);
  [
    ["1 · Random Ice & Wear", "Rolls Pebble, Glaze, Swing or Drift; centre slows over ends while wings stay fast."],
    ["2 · Frost Trails & 3 States", "Unswept stones lay fast Frost (-19% drag). Ride tracks or sweep ahead to scrub!"],
    ["3 · Mixed Doubles & Wing PP", "5-stone Olympic mode: preset stones, 3-rock rule & Wing Power Play (B)."],
    ["4 · 4 Clubs & Dual Sweepers", "Aurora (Eagle+), Glacier (Turbo), Valkyrie (Quake) & Fjord (Deadpin)."],
    ["5 · Campaign, Replay & Ghost", "Earn Coins in 8 Stages & 6 Puzzles; Tab replays shot; G toggles Ghost."],
    ["Aim, Broom & Hit Tangent", "Mouse aims · R-click/T sets Skip Broom · Hit weight shows knock/roll tangents."],
    ["Kick & Hog Stopwatch", "KICK (K): AUTO or METER bar · Live Hog-to-Hog split stopwatch & m/s readout."],
    ["Mouse / Key Sweep & Carve", "Hold Space (+Q/E) OR hold Left-Click on ice mid-slide (drag L/R to carve!)."],
    ["5-Rock FGZ & Caliper", "First 5 stones cannot clear rival FGZ guards (restored). Tight ends measure."],
    ["Skill vs Classic & View", "Keys 1/2/3 cast skills in Skill Mode; Classic is pure curling. Wheel / V pans."],
  ].forEach(([k, v], i) => { const cx = x + (i < 5 ? 32 : 548), ry = y + 138 + (i % 5) * 88; txt(c, k, cx, ry, 800, 13.5, K.ink); drawWrapped(c, v, cx, ry + 19, 474, 2, 16.5, 12, K.body); });
  divider(c, x + 32, y + h - 44, w - 64);
  txt(c, "Click anywhere or press Esc / H to return — good curling!", x + w / 2, y + h - 18, 700, 13.2, K.aur, "center");
}

const WS = WEIGHT_SLIDER, INS = INSET, btnOf = (id) => BUTTONS.find((b) => b.id === id);
const insPt = (wx, wy) => ({ x: INS.cx + (wy - HOUSE.y) * INS.k, y: INS.houseY - (wx - HOUSE.x) * INS.k });

function drawHouseInset(c, st, res, sim, rat) {
  const { x: ix, y: iy, w: iw, h: ih, cx: icx, houseY: ihy, k: ik } = INS, ib = iy + ih;
  const path = (pts, col, lw, skip) => { c.strokeStyle = col; c.lineWidth = lw; c.beginPath(); let on = false; for (const p of pts) { if (skip?.(p)) { on = false; continue; } const q = insPt(p.x, p.y); if (q.y <= ib + 14) { c[on ? "lineTo" : "moveTo"](q.x, q.y); on = true; } } c.stroke(); };
  txt(c, "HOUSE", ix, 84, 800, 13.5, K.ink); txt(c, "click: jump · R-click: broom", ix + iw, 84, 600, 9.8, K.faint, "right");
  c.save(); rr(c, ix, iy, iw, ih, 11); c.clip();
  c.fillStyle = lgrad(c, 0, iy, 0, ib, 0, "#FBFEFF", 1, ii(st).bot); c.fillRect(ix, iy, iw, ih);
  const half = (SHEET.height / 2) * ik, fT = insPt(HOUSE.x - HOUSE.radii[0], HOUSE.y).y, hY = insPt(HOG_LINE_X, HOUSE.y).y, bY = insPt(BACK_LINE_X, HOUSE.y).y;
  c.fillStyle = "rgba(56,189,248,0.13)"; c.fillRect(icx - half, fT, half * 2, hY - fT);
  for (const dx of [-half, half]) ln(c, icx + dx, iy, icx + dx, ib, K.c45, 1.5);
  ln(c, icx, iy, icx, ib, K.c24, 1.1);
  HOUSE.radii.forEach((rad, i) => ci(c, icx, ihy, rad * ik, HOUSE_RINGS[i], K.bdrS, 1.1));
  ci(c, icx, ihy, 2.4, K.teal); ln(c, icx - half, ihy, icx + half, ihy, K.c45, 1.3);
  c.fillStyle = K.pri; c.fillRect(icx - half, hY - 1.5, half * 2, 3); c.fillRect(icx - half, bY - 1.2, half * 2, 2.4);

  for (const tr of st.frostTracks || []) if (tr.pts?.length >= 2) path(tr.pts, !tr.team ? "rgba(13,148,136,0.16)" : "rgba(99,102,241,0.15)", 1.6, (p) => st.iceGrid && iceCellAt(st.iceGrid, p.x, p.y) < 0);
  if (st.skipBroom && (st.phase === "aim" || st.phase === "kick")) {
    const bq = insPt(st.skipBroom.x, st.skipBroom.y);
    if (bq.y <= ib + 8) { ci(c, bq.x, bq.y, 5.2, "rgba(251,191,36,0.28)", "#D97706", 1.5); ln(c, bq.x - 7, bq.y, bq.x + 7, bq.y, "#D97706", 1.2); ln(c, bq.x, bq.y - 7, bq.x, bq.y + 7, "#D97706", 1.2); }
  }
  if (sim && st.phase === "aim" && isHum(st.mode ?? "ai", st.turn)) {
    c.save(); c.setLineDash([2, 4]);
    path(sim.path.slice(0, Math.max(4, Math.floor(sim.path.length * rat))), sim.frostRatio >= 0.12 ? K.pri : ti(st, st.turn).dark, 2);
    c.setLineDash([]);
    const eQ = insPt(sim.end.x, sim.end.y);
    if (rat >= 0.92 && eQ.y <= ib + 8) ci(c, eQ.x, eQ.y, Math.max(4.6, SR * ik), "rgba(6,182,212,0.22)", sim.live ? ti(st, st.turn).dark : "#E11D48", 1.6);
    c.restore();
  }
  const cMap = new Map(res.counting.map((e, i) => [e.stone, i]));
  for (const s of st.stones) if (s.live) {
    const tm = ti(st, s.team), q = insPt(s.x, s.y), r = Math.max(4.8, SR * ik);
    if (q.y > ib - 5) {
      const ex = clp(q.x, ix + 10, ix + iw - 10);
      c.beginPath(); c.moveTo(ex, ib - 3); c.lineTo(ex - 5.5, ib - 12); c.lineTo(ex + 5.5, ib - 12); c.closePath(); c.fillStyle = tm.color; c.fill();
    } else { ci(c, q.x, q.y, r, tm.color, s === st.running ? K.teal : "rgba(8,47,73,0.72)", s === st.running ? 2 : 1.1); ci(c, q.x, q.y, r * 0.4, tm.light); if (cMap.has(s)) badge(c, q.x + r * 0.85, q.y - r * 0.85, cMap.get(s) + 1, 6.8); }
  }
  c.restore(); bf(c, ix, iy, iw, ih, 11, null, K.bdrS, 1.4);
  const pY = ib + 7, lead = res.team >= 0 ? ti(st, res.team) : null;
  bf(c, ix, pY, iw, 24, 12, "rgba(255,255,255,0.84)", lead ? lead.color : K.bdr, 1.3);
  txt(c, lead ? `${lead.name} lying ${res.points} · ${(res.counting[0].dist / 95).toFixed(2)} m` : "House empty", icx, pY + 16, 700, 11.5, lead ? K.ink : K.faint, "center");
}

function drawIceGauge(c, s, sim, wear = 0) {
  const x = 1040, w = 212, ice = ii(s), rn = s.running, IM = { glaze: "-11% drag · fast", swing: "+36% curl arc", drift: "Polar frost veins" };
  let on = "pebble", det = s.lastTelemetry && s.phase === "aim" ? s.lastTelemetry : wear > 0.15 ? `Wear ${Math.round(wear * 100)}% · ctr slow` : IM[ice.id] || "Standard drag";
  if (s.phase === "sliding" && rn) {
    on = s.sweeping || (rn.activeSkill === "turbo" && rn.skillTimer > 0) ? "swept" : (rn.underfoot || "pebble");
    det = on === "frost" ? "-19% drag · straighter" : on === "swept" ? ((rn.scrubbedCells || 0) > 4 ? "Frost scrubbed → pebble" : "Brushed · low drag") : det;
  } else if (sim?.frostRatio >= 0.12) { on = "frost"; det = `Aim rides frost ${Math.round(sim.frostRatio * 100)}%`; }
  txt(c, `ICE · ${ice.short}`, x, 388, 800, 10.5, K.sec); txt(c, det, x + w, 388, 700, 10.2, on === "frost" ? K.pri : on === "swept" ? K.teal : K.muted, "right");
  [["pebble", "PEBBLED", K.faint], ["frost", "❄ FROST", K.pri], ["swept", "✦ SWEPT", K.teal]].forEach(([k, lbl, col], i) => {
    const sx = x + i * 72.5, act = on === k;
    bf(c, sx, 398, 67, 30, 8, act ? col : "rgba(255,255,255,0.78)", act ? col : K.bdr, act ? 1.6 : 1.1); txt(c, lbl, sx + 33.5, 417, 800, 10.5, act ? "#FFF" : K.faint, "center");
  });
}
