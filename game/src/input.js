// Mouse, wheel, keyboard, UI action dispatch & direct on-ice mouse sweeping controller.
import { BACK_LINE_X, CAMPAIGN_STAGES as STG, HACK, HACK_CAM_X as KCX, HOG_LINE_X, HOUSE, HOUSE_CAM_X as HCX, PLAYER_TEAMS as CLUBS, POWER_MAX as PMAX, POWER_MIN as PMIN, SHEET, iceInfo as ii, rollIceType, upgradeCost } from "./config.js";
import { isHumanControlled as isHum } from "./match.js";
import { PUZZLES } from "./puzzles.js";
import { chime, ensureAudio, isMuted, setRumble, toggleMute } from "./audio.js";
import { computeSkipCall } from "./rink.js";
import { clp } from "./ui.js";
import { BUTTONS, EDGE_CHIPS, INSET, SCROLL_TRACK as ST, SHEET_CY, SHEET_SCREEN as SS, WEIGHT_SLIDER as WS, insetToWorld, overlayButtons, screenAimAngle, screenToWorld, viewOf, worldToScreen } from "./render.js";

export function updateIceMouseSweep(S, p, swIn) {
  if (!swIn.ice || S.phase !== "sliding" || !S.running?.live) return;
  const dx = p.x - worldToScreen(S, S.running.x, S.running.y).x;
  swIn.ms = dx < -22 ? -1 : dx > 22 ? 1 : 0;
}

export function hitTestHudButton(S, p) {
  const pp = S.mode === "doubles" && !S.thrown && !S.hammer && !S.powerPlayUsed[0];
  const rep = Boolean(S.lastReplay && (S.replayActive || (S.phase !== "sliding" && S.phase !== "kick")));
  const sk = S.ruleset === "skill" && S.mode !== "puzzle";
  return BUTTONS.find((b) => (!b.replayOnly || rep) && (!b.practiceOnly || S.mode === "practice") && (!b.doublesOnly || pp) && (!b.skillOnly || sk) && inBox(p, b));
}

export function bindInputController(canvas, S, swIn, A) {
  let drag = null, noClick = false, rstAt = 0;
  const on = (el, ev, fn, o) => el.addEventListener(ev, fn, o);
  const pt = (e) => { const r = canvas.getBoundingClientRect(); return { x: (e.clientX - r.left) / r.width * 1280, y: (e.clientY - r.top) / r.height * 720 }; };
  const inAim = (p) => p.x >= SS.x && p.x <= ST.x - 4 && p.y >= SS.y && p.y <= SS.y + SS.h;
  const ovB = () => overlayButtons(S), ovOn = () => ovB().length > 0;
  const ovAt = (p) => { const b = ovB(), i = b.findIndex((x) => inBox(p, x)); return i >= 0 ? { box: b[i], idx: i } : null; };
  const humTurn = () => isHum(S.mode, S.turn), humBrush = () => Boolean(S.running && isHum(S.mode, S.running.team));
  const setCam = (m, tx = S.camera.x, h = 0) => Object.assign(S.camera, { overview: false, mode: m, targetX: tx, holdTimer: h });
  const jumpCam = (tx) => setCam("return", clp(tx, KCX, HCX), 0), setDr = (d) => { S.menuDrawer = d; S.showPuzzleDrawer = d === "puzzles"; S.menuFocus = 0; };
  const setWt = (p) => { S.aim.power = Math.round(PMIN + clp((p.x - WS.x) / WS.w, 0, 1) * (PMAX - PMIN)); };
  const setScr = (p) => { setCam("manual"); S.camera.x = clp(KCX + (1 - clp((p.y - ST.y) / ST.h, 0, 1)) * (HCX - KCX), KCX, HCX); };
  const chip = (p) => { const v = viewOf(S); return v.overview || S.banner ? null : SHEET_CY - (HOUSE.x - v.camX) * v.s < SS.y + 16 && inBox(p, EDGE_CHIPS.top) ? "chipHouse" : SHEET_CY - (HACK.x - v.camX) * v.s > SS.y + SS.h - 16 && inBox(p, EDGE_CHIPS.bottom) ? "chipHack" : null; };
  const launch = (m) => { S.mode = m; S.screen = "game"; S.paused = S.showHelp = false; setDr(null); A.resetMatch(); };
  const startTour = (i = S.rivalIndex, m = "ai") => { S.rivalIndex = clp(i, 0, S.unlockedRivals - 1); if (m === "doubles") S.totalEnds = 4; launch(m); };
  const startCamp = (i = S.campaignStage) => { if (i <= S.campaignCleared) { S.campaignStage = clp(i, 0, STG.length - 1); launch("campaign"); } };
  const quit = (d = null) => { A.stopReplay(); S.paused = S.showGameOverMenu = S.showHelp = false; S.screen = "menu"; setDr(d); setRumble(0, false); };
  const clrPrac = () => { if (S.mode === "practice") { S.iceType = rollIceType(); S.lastGhost = S.lastReplay = null; A.resetEnd(); S.message = `Resurfaced · ${ii(S).name}!`; } };
  const reqRst = () => { if (S.mode === "puzzle" || S.mode === "practice" || S.phase === "matchOver") return A.resetMatch(); const now = performance.now(); if (rstAt > now) A.resetMatch(); else { rstAt = now + 3000; S.message = "Press R again to restart."; } };
  const msgBroom = () => { S.message = S.skipBroom ? computeSkipCall(S).text : "Skip's broom cleared."; };
  const setSpin = (sp) => { S.aim.spin = sp; if (S.phase === "aim" && humTurn()) S.message = S.skipBroom ? computeSkipCall(S).text : `Spin: ${!sp ? "Straight ↑" : sp > 0 ? "In-turn ↻" : "Out-turn ↺"}.`; };
  const hJump = () => { const atH = S.camera.x > (KCX + HCX) / 2; jumpCam(atH ? KCX : HCX); S.message = atH ? "Hack view." : "House view (R-click/T: Skip Broom)."; };
  const setBroom = (wx, wy) => {
    const x = clp(wx, HOG_LINE_X - 180, BACK_LINE_X - 16), y = clp(wy, SHEET.y + 24, SHEET.y + SHEET.height - 24);
    S.skipBroom = S.skipBroom && Math.hypot(S.skipBroom.x - x, S.skipBroom.y - y) < 24 ? null : { x, y }; msgBroom();
  };
  const cycBroom = () => {
    const sh = S.countingStone, sp = [sh ? { x: sh.x - 28, y: sh.y } : { x: HOUSE.x, y: HOUSE.y }, { x: HOUSE.x - 8, y: HOUSE.y - 46 }, { x: HOUSE.x - 8, y: HOUSE.y + 46 }, { x: HOUSE.x - 275, y: HOUSE.y }, null];
    const cur = !S.skipBroom ? -1 : sp.findIndex((q) => q && Math.hypot(q.x - S.skipBroom.x, q.y - S.skipBroom.y) < 18);
    S.skipBroom = sp[(cur + 1) % sp.length]; msgBroom();
  };
  const mute = () => { toggleMute(); S.muted = isMuted(); }, goPlay = () => { S.screen = "game"; A.resetMatch(); };
  const stepSet = (id, dir = 1) => {
    if (id === "ruleset") { S.ruleset = S.ruleset === "skill" ? "classic" : "skill"; S.armedSkill = null; return true; }
    if (id === "releaseMode") { S.releaseMode = S.releaseMode === "meter" ? "auto" : "meter"; if (S.phase === "kick") { S.phase = "aim"; S.kick = null; } A.saveProg(); return true; }
    if (id === "aimAssist") { const o = ["normal", "pro", "assist"]; S.aimAssist = o[(o.indexOf(S.aimAssist || "normal") + dir + 3) % 3]; A.saveProg(); return true; }
    if (id === "ends") { S.totalEnds = S.totalEnds === 8 ? 4 : 8; if (S.screen === "game" && ["ai", "2p", "doubles"].includes(S.mode)) { const kp = S.paused; A.resetMatch(); S.paused = kp; } return true; }
    return false;
  };
  const actOv = (id) => {
    ensureAudio();
    const [pfx, arg] = id.split(":"), n = +arg;
    if (pfx === "rival") { if (n < S.unlockedRivals) { if (S.rivalIndex === n) startTour(n, "ai"); else S.rivalIndex = n; } return; }
    if (pfx === "team") { S.teamIndex = clp(n, 0, CLUBS.length - 1); A.saveProg(); return chime(true); }
    if (pfx === "upgrade") { const lv = S.upgrades[arg] || 0, c = upgradeCost(arg, lv); if (c === null || S.coins < c) return chime(false); S.coins -= c; S.upgrades[arg] = lv + 1; A.saveProg(); return chime(true); }
    if (pfx === "stage") return startCamp(n);
    if (pfx === "puzzle") { S.screen = "game"; return A.loadPuzzle(n); }
    if (["ruleset", "ends", "aimAssist", "releaseMode"].includes(id)) return stepSet(id, 1);
    if (id.endsWith("FromGame")) return quit(id.replace("FromGame", ""));
    if (["campaign", "club", "puzzles"].includes(id)) return setDr(id);
    ({
      start: () => startTour(S.rivalIndex, "ai"), doubles: () => startTour(S.rivalIndex, "doubles"), closeDrawer: () => setDr(null),
      nextStage: () => startCamp(Math.min(STG.length - 1, S.campaignStage + 1)), nextRival: () => startTour(Math.min(3, S.rivalIndex + 1), S.mode === "doubles" ? "doubles" : "ai"), nextPuzzle: () => A.loadPuzzle(Math.min(PUZZLES.length - 1, S.puzzleIndex + 1)),
      practice: () => launch("practice"), hotseat: () => launch("2p"), mute, help: () => { S.showHelp = true; }, resume: () => { S.paused = false; }, restart: goPlay, rematch: goPlay, quit: () => quit(null),
    })[id]?.();
  };
  const pressBtn = (id) => {
    ensureAudio();
    if (id.startsWith("skill:")) return A.castSkill(+id.split(":")[1]);
    if (id === "pause" && S.screen === "game" && !S.showGameOverMenu) { A.stopReplay(); S.paused = !S.paused; S.menuFocus = 0; A.clearSweep(); return; }
    ({
      replay: A.toggleReplay, help: () => { S.showHelp = !S.showHelp; }, view: hJump, housePip: hJump, powerPlay: A.togglePP, mute,
      kickToggle: () => { stepSet("releaseMode", 1); S.message = `Release Timing: ${S.releaseMode.toUpperCase()}.`; },
      chipHouse: () => jumpCam(HCX), chipHack: () => jumpCam(KCX), spinLeft: () => setSpin(-1), spinStraight: () => setSpin(0), spinRight: () => setSpin(1), clearIce: clrPrac,
    })[id]?.();
  };

  on(canvas, "contextmenu", (e) => {
    e.preventDefault();
    if (S.replayActive) return A.stopReplay();
    if (S.screen === "game" && !S.showHelp && !ovOn()) { const p = pt(e), w = inBox(p, INSET) ? insetToWorld(p) : inAim(p) ? screenToWorld(S, p) : null; if (w) setBroom(w.x, w.y); }
  });
  on(canvas, "mousedown", (e) => {
    if (e.button !== 0 || S.showHelp || ovOn()) return;
    const p = pt(e), ph = S.phase;
    if (S.replayActive) { A.stopReplay(); noClick = true; return; }
    if (ph === "kick") { A.releaseKick(); noClick = true; return; }
    if (inBox(p, WS)) { drag = { k: "w" }; setWt(p); noClick = true; return; }
    if (inBox(p, ST)) { drag = { k: "s" }; setScr(p); noClick = true; return; }
    if (chip(p)) return;
    const box = hitTestHudButton(S, p);
    if (box?.id.startsWith("skill:")) return;
    if (ph === "sliding" && humBrush() && (!box || box.id.startsWith("sweep"))) {
      if (!box && inAim(p)) { swIn.ice = true; updateIceMouseSweep(S, p, swIn); noClick = true; } else swIn.ms = box?.id === "sweepL" ? -1 : box?.id === "sweepR" ? 1 : 0;
      A.syncSweep(); ensureAudio(); return;
    }
    if (!box && inAim(p) && ph !== "sliding") drag = { k: "p", sx: p.x, sy: p.y, cx: viewOf(S).camX, mv: false };
  });
  on(window, "mousemove", (e) => {
    const p = pt(e), cs = canvas.style, ph = S.phase;
    if (S.showHelp) { cs.cursor = "pointer"; return; }
    if (ovOn()) { const h = ovAt(p); if (h) S.menuFocus = h.idx; cs.cursor = h ? "pointer" : "default"; return; }
    if (swIn.ice && ph === "sliding" && humBrush()) { updateIceMouseSweep(S, p, swIn); A.syncSweep(); cs.cursor = "ew-resize"; return; }
    if (drag) {
      if (drag.k === "w") return setWt(p);
      if (drag.k === "s") return setScr(p);
      if (!drag.mv && Math.hypot(p.x - drag.sx, p.y - drag.sy) > 6) { drag.mv = true; noClick = true; }
      if (drag.mv) { cs.cursor = "grabbing"; setCam("manual"); S.camera.x = clp(drag.cx + (p.y - drag.sy) / viewOf(S).s, KCX, HCX); return; }
    }
    cs.cursor = (inBox(p, WS) || inBox(p, ST) || chip(p) || hitTestHudButton(S, p)) ? "pointer" : inAim(p) ? (ph === "sliding" && humBrush() ? "ew-resize" : "crosshair") : "default";
    if (ph === "aim" && humTurn() && inAim(p)) S.aim.angle = screenAimAngle(S, p);
  });
  on(window, "mouseup", () => { drag = null; if (swIn.ms !== null || swIn.ice) { swIn.ice = false; swIn.ms = null; A.syncSweep(); } });
  on(canvas, "wheel", (e) => {
    e.preventDefault();
    if (S.showHelp || ovOn() || S.replayActive) return;
    if (!e.shiftKey && pt(e).x >= SS.x && pt(e).x <= SS.x + SS.w) { if (S.phase !== "sliding" && S.phase !== "kick") { setCam("manual"); S.camera.x = clp(S.camera.x - (Math.abs(e.deltaY) < 40 ? e.deltaY * 1.9 : Math.sign(e.deltaY) * 115), KCX, HCX); } return; }
    S.aim.power = clp(S.aim.power - Math.sign(e.deltaY) * 12, PMIN, PMAX);
  }, { passive: false });
  on(canvas, "click", (e) => {
    ensureAudio();
    if (S.showHelp) { S.showHelp = false; noClick = false; return; }
    if (noClick) { noClick = false; return; }
    const p = pt(e), ph = S.phase;
    if (ovOn()) { const h = ovAt(p); if (h) { S.menuFocus = h.idx; actOv(h.box.id); } return; }
    if (S.replayActive) return A.stopReplay();
    if (ph === "measure") return A.skipMeasure();
    if (inBox(p, WS) || inBox(p, ST)) return;
    const ch = chip(p); if (ch) return pressBtn(ch);
    const box = hitTestHudButton(S, p); if (box) { if (!box.id.startsWith("sweep")) pressBtn(box.id); return; }
    if (!inAim(p)) return;
    if (ph === "matchOver") return A.resetMatch();
    if (ph === "endBreak") return A.advanceEnd();
    if (ph === "aim" && humTurn()) { S.aim.angle = screenAimAngle(S, p); A.throwAt(S.aim.angle); }
  });
  on(window, "keydown", (e) => {
    const cd = e.code, ph = S.phase, aim = S.aim;
    if (e.repeat && !cd.startsWith("Arrow") && cd !== "PageUp" && cd !== "PageDown") return;
    ensureAudio();
    if (cd === "Tab" && S.screen === "game" && !S.showHelp && !ovOn()) { e.preventDefault(); return A.toggleReplay(); }
    if (S.replayActive) { if (["Escape", "Space", "Enter"].includes(cd)) { e.preventDefault(); A.stopReplay(); } return; }
    if (cd === "Escape" && S.showHelp) { S.showHelp = false; return; }
    if (cd === "KeyH" || e.key === "?") { S.showHelp = !S.showHelp; return; }
    if (S.showHelp) { if (cd === "Space" || cd === "Enter") { e.preventDefault(); S.showHelp = false; } return; }
    if (ovOn()) {
      const b = ovB(), f = ((S.menuFocus || 0) % b.length + b.length) % b.length, fid = b[f].id, cyc = /ends|ruleset|aimAssist|releaseMode/.test(fid);
      if (cd === "Escape") { if (S.menuDrawer || S.showPuzzleDrawer) setDr(null); else if (S.paused) S.paused = false; return; }
      if (cd === "ArrowDown" || (cd === "ArrowRight" && !cyc)) S.menuFocus = (f + 1) % b.length;
      else if (cd === "ArrowUp" || (cd === "ArrowLeft" && !cyc)) S.menuFocus = (f - 1 + b.length) % b.length;
      else if ((cd === "ArrowLeft" || cd === "ArrowRight") && cyc) stepSet(fid, cd === "ArrowLeft" ? -1 : 1);
      else if (cd === "Enter" || cd === "Space") { e.preventDefault(); actOv(fid); }
      return;
    }
    if (cd === "Space") {
      e.preventDefault();
      if (ph === "kick") A.releaseKick(); else if (ph === "measure") A.skipMeasure();
      else if (ph === "sliding" && humBrush()) { swIn.space = true; A.syncSweep(); }
      else if (ph === "aim" && humTurn()) A.throwAt(aim.angle);
      else if (ph === "endBreak") A.advanceEnd(); else if (ph === "matchOver") A.resetMatch();
      return;
    }
    ({
      Escape: () => pressBtn("pause"), KeyP: () => pressBtn("pause"), Digit1: () => A.castSkill(0), Digit2: () => A.castSkill(1), Digit3: () => A.castSkill(2),
      KeyR: reqRst, KeyC: clrPrac, KeyK: () => pressBtn("kickToggle"), KeyT: cycBroom, KeyB: A.togglePP,
      KeyG: () => { S.showGhost = !S.showGhost; S.message = `Ghost replay: ${S.showGhost ? "ON" : "OFF"}.`; },
      KeyM: mute, KeyV: () => { if (e.shiftKey) S.camera.overview = !S.camera.overview; else hJump(); },
      PageUp: () => jumpCam(S.camera.x + 380), PageDown: () => jumpCam(S.camera.x - 380), Home: () => jumpCam(HCX), End: () => jumpCam(KCX),
      KeyQ: () => { if (ph === "sliding" && humBrush()) { swIn.q = true; A.syncSweep(); } }, KeyE: () => { if (ph === "sliding" && humBrush()) { swIn.e = true; A.syncSweep(); } },
      KeyA: () => setSpin(-1), KeyS: () => setSpin(0), KeyD: () => setSpin(1),
      ArrowUp: () => { aim.power = Math.min(PMAX, aim.power + 10); }, ArrowDown: () => { aim.power = Math.max(PMIN, aim.power - 10); },
      ArrowLeft: () => { aim.angle = clp(aim.angle - 0.002, -0.12, 0.12); }, ArrowRight: () => { aim.angle = clp(aim.angle + 0.002, -0.12, 0.12); },
    })[cd]?.();
  });
  on(window, "keyup", (e) => { if (e.code === "Space") swIn.space = false; if (e.code === "KeyQ") swIn.q = false; if (e.code === "KeyE") swIn.e = false; A.syncSweep(); });
  on(window, "blur", () => { drag = null; A.clearSweep(); setRumble(0, false); });
}
function inBox(p, b) { return p.x >= b.x && p.x <= b.x + b.w && p.y >= b.y && p.y <= b.y + b.h; }
