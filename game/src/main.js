// Aurora Sheet: a complete curling match — against the EMBER skip, or
// two-player hotseat on one mouse. Mouse aim, wheel weight, click to
// deliver; hold SPACE (or the SWEEP button) to brush the stone farther
// and straighter — release and it curls.
import { HACK, HOUSE, POWER_MAX, POWER_MIN, STONES_PER_END, TEAMS } from "./config.js";
import { anyMoving, enforceHogLine, makeStone, restoreGuards, scoreEnd, snapshotGuards, speedOf, stepStones } from "./physics.js";
import { createPlanner, endSummary } from "./ai.js";
import { firstThrower, isHumanControlled, settleEnd, turnForThrown, turnLabel } from "./match.js";
import { AIM_CAM_X, BUTTONS, nextCameraX, overlayButtons, render, screenAimAngle } from "./render.js";
import { buildScene } from "./scenes.js";
import { chime, clack, ensureAudio, isMuted, setRumble, toggleMute } from "./audio.js";

const canvas = document.getElementById("rink");
const ctx = canvas.getContext("2d");
const params = new URLSearchParams(location.search);

// Crisp on retina: backing store scales, logical coordinates stay 1280×720.
function fitCanvas() {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = 1280 * dpr;
  canvas.height = 720 * dpr;
  canvas.dataset.dpr = dpr;
}
fitCanvas();
window.addEventListener("resize", fitCanvas);

const state = {
  phase: "aim",           // aim | sliding | endBreak | matchOver
  screen: "menu",         // "menu" title screen on load | "game" playing
  paused: false,          // pause menu over the frozen game (Esc/P/button)
  menuFocus: 0,           // keyboard/hover focus within overlayButtons()
  showGameOverMenu: false, // rematch/quit menu after a real match ends
  showEndMenu: false,      // continue/quit buttons on the end-break banner
  mode: "ai",             // "ai" vs EMBER skip | "2p" local hotseat
  showHelp: false,        // how-to overlay; menu item or ? opens it
  stones: [],
  thrown: 0,
  turn: 0,
  hammer: 1,
  end: 1,
  score: [0, 0],
  endScores: [],
  aim: { angle: -0.05, power: 360, spin: 1 },
  running: null,
  sweeping: false,
  sweepSide: 0,           // -1 brush left of path · 0 centre · 1 brush right
  camera: { x: AIM_CAM_X, overview: false }, // world-x focus; V toggles overview
  deliverT: 99,           // seconds since release (deliverer slide-out)
  message: "Your stone. Aim for the button, or call a guard.",
  banner: null,
  countingStone: null,
  aiTimer: 0,
  aiPlanner: null,        // frame-chunked EMBER search, while it "thinks"
  difficulty: 1, // 0 Rookie · 1 Club · 2 Pro (AI error + aim-guide length)
  breakTimer: 0,
  extraEnd: false,
  particles: [],
  confirmRestartUntil: 0,
  muted: false,
  guardSnapshot: null,
};

const humanTurn = () => isHumanControlled(state.mode, state.turn);
const humanBrush = () => state.running && isHumanControlled(state.mode, state.running.team);

function resetEnd() {
  state.stones = [];
  state.thrown = 0;
  state.turn = firstThrower(state.hammer);
  state.phase = "aim";
  state.banner = null;
  state.countingStone = null;
  state.particles = [];
  state.aiPlanner = null;
  if (state.mode === "2p") {
    state.message = `End ${state.end}. ${turnLabel(state.mode, state.turn)} throws first; `
      + `${TEAMS[state.hammer].name} holds the hammer.`;
  } else {
    state.message = state.turn === 0
      ? `End ${state.end}. You throw first; ${TEAMS[state.hammer].name} holds the hammer.`
      : `End ${state.end}. You hold the hammer — last stone is yours.`;
  }
  if (!humanTurn()) state.aiTimer = 1.25;
}

function resetMatch() {
  state.score = [0, 0];
  state.endScores = [];
  state.end = 1;
  state.hammer = 1;
  state.extraEnd = false;
  state.confirmRestartUntil = 0;
  state.sweeping = false;
  state.sweepSide = 0;
  state.running = null;
  state.paused = false;
  state.showGameOverMenu = false;
  state.showEndMenu = false;
  state.banner = null;
  state.camera = { x: AIM_CAM_X, overview: false };
  resetEnd();
}

function deliver(angle, power, spin) {
  // Free guard zone: snapshot opponent guards before the first five stones.
  state.guardSnapshot = state.thrown < 5
    ? snapshotGuards(state.stones, state.turn)
    : null;
  const stone = makeStone(state.turn, HACK.x, HACK.y);
  stone.vx = Math.cos(angle) * power;
  stone.vy = Math.sin(angle) * power;
  stone.spin = spin;
  state.stones.push(stone);
  state.running = stone;
  state.deliverT = 0;
  state.sweepSide = 0;
  state.phase = "sliding";
  state.aiPlanner = null;
  state.message = humanBrush()
    ? `${TEAMS[state.turn].name} away — hold SPACE to sweep it farther!`
    : "EMBER delivers…";
  ensureAudio();
}

function finishDelivery() {
  const fgz = restoreGuards(state.guardSnapshot, state.running);
  if (fgz) state.message = "Free guard zone! Guard restored, stone removed.";
  const removed = !fgz && enforceHogLine(state.running);
  if (removed) state.message = "Short of the hog line — stone removed.";
  if (state.running) state.running.trailFade = 1;
  state.running = null;
  state.sweeping = false;
  state.sweepSide = 0;
  setRumble(0, false);
  state.thrown += 1;
  updateCounting();
  if (state.thrown >= STONES_PER_END * 2) return finishEnd();
  state.turn = turnForThrown(state.thrown, state.hammer);
  state.phase = "aim";
  if (!humanTurn()) {
    state.aiTimer = 1.25;
    state.aiPlanner = null; // created on the next frame, then chunked
    state.message = "EMBER skip is reading the house…";
  } else if (!removed && !fgz) {
    const last = state.thrown >= 14;
    state.message = state.mode === "2p"
      ? `${turnLabel(state.mode, state.turn)} to play.${last ? " Last stone — make it count." : ""}`
      : last ? "Last stone — make it count." : "Your stone. Draw, guard, or take out?";
  }
}

function updateCounting() {
  const result = scoreEnd(state.stones);
  state.countingStone = result.counting.length ? result.counting[0].stone : null;
}

function finishEnd() {
  const settled = settleEnd(state);
  state.score = settled.score;
  state.hammer = settled.hammer;
  state.endScores.push(settled.result);
  chime(state.mode === "2p" ? settled.result.team >= 0 : settled.result.team === 0);
  if (settled.over) {
    state.phase = "matchOver";
    state.banner = {
      title: state.mode === "2p"
        ? `${TEAMS[settled.winner].name} WINS THE SHEET`
        : settled.winner === 0 ? "AURORA WINS THE SHEET" : "EMBER TAKES THE SHEET",
      sub: `Final score — AURORA ${state.score[0]} : ${state.score[1]} EMBER`,
      hint: "Press R or click to play another match",
    };
    state.message = "Match complete.";
    state.showGameOverMenu = true;
    state.menuFocus = 0;
    return;
  }
  // Level after four ends: extra end decides it, hammer rules unchanged.
  state.extraEnd = settled.extraEnd;
  state.phase = "endBreak";
  state.showEndMenu = true;
  state.menuFocus = 0;
  state.breakTimer = 3.4;
  state.banner = {
    title: state.extraEnd ? "LEVEL — EXTRA END" : `END ${state.end} — ${endSummary(state.stones)}`,
    sub: `AURORA ${state.score[0]} : ${state.score[1]} EMBER · hammer to ${TEAMS[state.hammer].name}`,
    hint: "Click or Space for the next end",
  };
  // state.end advances when the break ends, so scoreboard, scorecard and
  // banner all name the end that just finished.
}

function spawnImpact(x, y, strength) {
  state.particles.push({ x, y, life: 1, ring: true });
  for (let i = 0; i < Math.round(6 + strength * 10); i++) {
    const a = Math.random() * Math.PI * 2;
    const v = 30 + Math.random() * 90 * strength;
    state.particles.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 0.7 + Math.random() * 0.4 });
  }
}

// Snow spray off the brush while sweeping, whoever is holding it.
function spawnSweepSpray(dt) {
  const r = state.running;
  if (!r || !state.sweeping || speedOf(r) <= 20) return;
  const speed = speedOf(r);
  const dx = r.vx / speed;
  const dy = r.vy / speed;
  const count = Math.max(1, Math.round(dt * 90));
  for (let i = 0; i < count; i++) {
    const lat = (Math.random() - 0.5) * 52;
    state.particles.push({
      x: r.x + dx * 34 - dy * lat,
      y: r.y + dy * 34 + dx * lat,
      vx: -dx * (40 + Math.random() * 70) - dy * (Math.random() - 0.5) * 60,
      vy: -dy * (40 + Math.random() * 70) + dx * (Math.random() - 0.5) * 60,
      life: 0.35 + Math.random() * 0.3,
    });
  }
  if (state.particles.length > 320) state.particles.splice(0, state.particles.length - 320);
}

function updateCamera(dt) {
  // Pinned unless a stone is sliding (see nextCameraX contract): aiming
  // never pans, and the frame freezes on the house when the stone stops.
  state.camera.x = nextCameraX(state, dt);
}

function update(dt) {
  state.deliverT += dt;
  updateCamera(dt);
  for (const stone of state.stones) {
    if (stone.trailFade > 0 && stone !== state.running) {
      stone.trailFade = Math.max(0, stone.trailFade - dt * 0.25);
    }
  }
  state.particles = state.particles.filter((p) => (p.life -= dt * 1.6) > 0);
  for (const p of state.particles) {
    if (!p.ring) { p.x += p.vx * dt; p.y += p.vy * dt; }
  }
  if (state.phase === "sliding") {
    // EMBER brushes when its stone looks like stopping short of the house.
    if (state.mode === "ai" && state.running && state.running.team === 1) {
      const r = state.running;
      const stoppingX = r.x + (r.vx * r.vx) / (2 * 58);
      state.sweepSide = 0;
      state.sweeping = !r.hitLiveStone && r.x < HOUSE.x - 160
        && stoppingX < HOUSE.x - 110 && speedOf(r) > 60;
    }
    spawnSweepSpray(dt);
    stepStones(state.stones, dt, state.sweeping, state.running, state.sweepSide);
    let loudest = 0;
    for (const s of state.stones) {
      if (s.clack) {
        loudest = Math.max(loudest, s.clack);
        spawnImpact(s.x, s.y, s.clack);
        s.clack = 0;
      }
    }
    if (loudest) clack(loudest);
    setRumble(state.running ? speedOf(state.running) / 900 : 0, state.sweeping);
    updateCounting();
    if (!anyMoving(state.stones)) finishDelivery();
  } else if (state.phase === "aim" && !humanTurn()) {
    // The skip "thinks" for a beat while its search runs in small slices
    // across frames — the tab never stalls on one long planning block.
    if (!state.aiPlanner) {
      state.aiPlanner = createPlanner(state, Math.random, [1.9, 1, 0.45][state.difficulty]);
    }
    state.aiPlanner.step(6);
    state.aiTimer -= dt;
    if (state.aiTimer <= 0 && state.aiPlanner.done) {
      const plan = state.aiPlanner.plan;
      state.message = `EMBER calls: ${plan.label}.`;
      deliver(plan.angle, plan.power, plan.spin);
    }
  } else if (state.phase === "endBreak") {
    state.breakTimer -= dt;
    if (state.breakTimer <= 0) advanceEnd();
  }
}

function advanceEnd() {
  state.showEndMenu = false;
  state.end += 1;
  resetEnd();
}

// --- Menu flow -------------------------------------------------------------
// Title menu on load; pause (Esc/P/button); game-over rematch/quit;
// end-break continue/quit. Screenshot scenes bypass all of it (screen
// forced to "game", menu flags cleared) so judging shots stay gameplay.
function startGame(mode) {
  state.mode = mode;
  state.screen = "game";
  state.showHelp = false;
  resetMatch();
  state.message = mode === "2p"
    ? "2P hotseat: P1 AURORA, P2 EMBER. Pass the mouse each stone."
    : "Vs AI: you skip AURORA against the EMBER skip. Your stone first.";
  if (!humanTurn()) state.message = "You hold the hammer — EMBER throws first.";
}
function quitToMenu() {
  state.screen = "menu";
  state.paused = false;
  state.showHelp = false;
  state.menuFocus = 0;
  resetMatch(); // fresh match staged behind the menu; screen stays "menu"
  state.screen = "menu";
}
function activateOverlay(id) {
  ensureAudio();
  if (id === "play-ai") startGame("ai");
  else if (id === "play-2p") startGame("2p");
  else if (id === "difficulty") {
    state.difficulty = (state.difficulty + 1) % 3;
  } else if (id === "help") state.showHelp = true;
  else if (id === "mute") { toggleMute(); state.muted = isMuted(); }
  else if (id === "resume") state.paused = false;
  else if (id === "restart") { state.screen = "game"; resetMatch(); }
  else if (id === "rematch") { state.screen = "game"; resetMatch(); }
  else if (id === "continue") advanceEnd();
  else if (id === "quit") quitToMenu();
}
function overlayAt(p) {
  const buttons = overlayButtons(state);
  const idx = buttons.findIndex((b) => p.x >= b.x && p.x <= b.x + b.w && p.y >= b.y && p.y <= b.y + b.h);
  return idx >= 0 ? { box: buttons[idx], idx } : null;
}
const overlayOpen = () => overlayButtons(state).length > 0;

function requestRestart() {
  const now = performance.now();
  if (state.confirmRestartUntil > now || state.phase === "matchOver") {
    resetMatch();
  } else {
    state.confirmRestartUntil = now + 3000;
    state.message = "Restart the match? Press R / Restart again to confirm.";
  }
}

function toggleMode() {
  state.mode = state.mode === "ai" ? "2p" : "ai";
  resetMatch();
  state.message = state.mode === "2p"
    ? "2P hotseat: P1 AURORA, P2 EMBER. Pass the mouse each stone."
    : "Vs AI: you skip AURORA against the EMBER skip.";
}

// --- Input: mouse aims, wheel sets weight, A/D turn, click delivers,
// SPACE (or holding the SWEEP button / sheet) sweeps.
function canvasPoint(event) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: (event.clientX - rect.left) / rect.width * 1280,
    y: (event.clientY - rect.top) / rect.height * 720,
  };
}

function buttonAt(p) {
  return BUTTONS.find((b) => p.x >= b.x && p.x <= b.x + b.w && p.y >= b.y && p.y <= b.y + b.h);
}

function pressButton(id) {
  ensureAudio();
  if (id === "pause") {
    if (state.screen === "game" && !state.showGameOverMenu) {
      state.paused = true;
      state.menuFocus = 0;
      state.sweeping = false;
    }
    return;
  }
  if (id === "help") state.showHelp = !state.showHelp;
  if (id === "view") {
    state.camera.overview = !state.camera.overview;
    state.message = state.camera.overview ? "Overview: whole sheet." : "Camera follows the stone.";
  }
  if (id === "turn") state.aim.spin = -state.aim.spin;
  if (id === "mode") toggleMode();
  if (id === "difficulty") {
    if (state.mode === "2p") {
      state.message = "Difficulty applies against the AI — 2P is all human.";
    } else {
      state.difficulty = (state.difficulty + 1) % 3;
      state.message = `Level: ${["Rookie", "Club", "Pro"][state.difficulty]}.`;
    }
  }
  if (id === "mute") {
    toggleMute();
    state.muted = isMuted();
    state.message = state.muted ? "Sound off." : "Sound on.";
  }
  if (id === "restart") requestRestart();
}

canvas.addEventListener("mousemove", (event) => {
  if (state.showHelp) return;
  if (overlayOpen()) {
    const hit = overlayAt(canvasPoint(event));
    if (hit) state.menuFocus = hit.idx;
    return;
  }
  if (state.phase !== "aim" || !humanTurn()) return;
  const p = canvasPoint(event);
  state.aim.angle = Math.max(-0.16, Math.min(0.16, screenAimAngle(state, p)));
});
canvas.addEventListener("wheel", (event) => {
  event.preventDefault();
  if (state.showHelp || overlayOpen()) return;
  state.aim.power = Math.max(POWER_MIN, Math.min(POWER_MAX, state.aim.power - Math.sign(event.deltaY) * 7));
}, { passive: false });
canvas.addEventListener("mousedown", (event) => {
  if (state.showHelp || overlayOpen()) return;
  const box = buttonAt(canvasPoint(event));
  // Hold the SWEEP button — or anywhere on the sheet — to brush.
  if (state.phase === "sliding" && humanBrush()
      && (!box || ["sweep", "sweepL", "sweepR"].includes(box.id))) {
    state.sweeping = true;
    state.sweepSide = box?.id === "sweepL" ? -1 : box?.id === "sweepR" ? 1 : 0;
    ensureAudio();
  }
});
window.addEventListener("mouseup", () => {
  if (humanBrush()) { state.sweeping = false; state.sweepSide = 0; }
});
canvas.addEventListener("click", (event) => {
  ensureAudio();
  if (state.showHelp) {
    // Any click dismisses the how-to (the ? button reopens it); the click
    // must not also deliver a stone.
    state.showHelp = false;
    return;
  }
  if (overlayOpen()) {
    const hit = overlayAt(canvasPoint(event));
    if (hit) { state.menuFocus = hit.idx; activateOverlay(hit.box.id); }
    else if (state.phase === "endBreak" && state.showEndMenu && !state.paused) advanceEnd();
    return;
  }
  const box = buttonAt(canvasPoint(event));
  if (box) {
    if (!["sweep", "sweepL", "sweepR"].includes(box.id)) pressButton(box.id);
    return;
  }
  if (state.phase === "matchOver") return resetMatch();
  if (state.phase === "endBreak") return advanceEnd();
  if (state.phase === "aim" && humanTurn()) deliver(state.aim.angle, state.aim.power, state.aim.spin);
});
window.addEventListener("keydown", (event) => {
  if (event.repeat && !event.code.startsWith("Arrow")) return;
  ensureAudio();
  if (event.code === "Escape" && state.showHelp) { state.showHelp = false; return; }
  if (event.code === "KeyH" || event.key === "?") { state.showHelp = !state.showHelp; return; }
  if (state.showHelp) {
    if (event.code === "Space" || event.code === "Enter") {
      event.preventDefault();
      state.showHelp = false;
    }
    return;
  }
  if (overlayOpen()) {
    const buttons = overlayButtons(state);
    const focus = ((state.menuFocus || 0) % buttons.length + buttons.length) % buttons.length;
    if (event.code === "ArrowDown" || event.code === "ArrowRight" && buttons[focus].id !== "difficulty") {
      state.menuFocus = (focus + 1) % buttons.length;
    } else if (event.code === "ArrowUp" || event.code === "ArrowLeft" && buttons[focus].id !== "difficulty") {
      state.menuFocus = (focus - 1 + buttons.length) % buttons.length;
    } else if ((event.code === "ArrowLeft" || event.code === "ArrowRight")
        && buttons[focus].id === "difficulty") {
      state.difficulty = (state.difficulty + (event.code === "ArrowRight" ? 1 : 2)) % 3;
    } else if (event.code === "Enter" || event.code === "Space") {
      event.preventDefault();
      activateOverlay(buttons[focus].id);
    } else if (event.code === "Escape" || event.code === "KeyP") {
      if (state.paused) state.paused = false;
    }
    return;
  }
  if (event.code === "Escape" || event.code === "KeyP") { pressButton("pause"); return; }
  if (event.code === "KeyR") requestRestart();
  if (event.code === "KeyM") pressButton("mute");
  if (event.code === "KeyV") pressButton("view");
  if ((event.code === "KeyQ" || event.code === "KeyE")
      && state.phase === "sliding" && humanBrush()) {
    state.sweeping = true;
    state.sweepSide = event.code === "KeyQ" ? -1 : 1;
  }
  if (event.code === "Digit1") state.difficulty = 0;
  if (event.code === "Digit2") state.difficulty = 1;
  if (event.code === "Digit3") state.difficulty = 2;
  if (event.code === "KeyA") state.aim.spin = -1;
  if (event.code === "KeyD") state.aim.spin = 1;
  if (event.code === "ArrowUp") state.aim.power = Math.min(POWER_MAX, state.aim.power + 6);
  if (event.code === "ArrowDown") state.aim.power = Math.max(POWER_MIN, state.aim.power - 6);
  if (event.code === "ArrowLeft") state.aim.angle = Math.max(-0.16, state.aim.angle - 0.004);
  if (event.code === "ArrowRight") state.aim.angle = Math.min(0.16, state.aim.angle + 0.004);
  if (event.code === "Space") {
    event.preventDefault();
    if (state.phase === "sliding" && humanBrush()) state.sweeping = true;
    else if (state.phase === "aim" && humanTurn()) deliver(state.aim.angle, state.aim.power, state.aim.spin);
    else if (state.phase === "endBreak") advanceEnd();
    else if (state.phase === "matchOver") resetMatch();
  }
});
window.addEventListener("keyup", (event) => {
  if (!humanBrush()) return;
  if (event.code === "Space") state.sweeping = false;
  if (event.code === "KeyQ" && state.sweepSide === -1) { state.sweeping = false; state.sweepSide = 0; }
  if (event.code === "KeyE" && state.sweepSide === 1) { state.sweeping = false; state.sweepSide = 0; }
});
window.addEventListener("blur", () => {
  state.sweeping = false;
  state.sweepSide = 0;
  setRumble(0, false);
});
document.addEventListener("visibilitychange", () => {
  if (document.hidden) {
    state.sweeping = false;
    setRumble(0, false);
  }
});

let lastTap = 0;
canvas.addEventListener("touchstart", (event) => {
  ensureAudio();
  if (!event.touches.length) return;
  if (state.showHelp) {
    state.showHelp = false;
    event.preventDefault();
    return;
  }
  const p = canvasPoint(event.touches[0]);
  if (overlayOpen()) {
    const hit = overlayAt(p);
    if (hit) { state.menuFocus = hit.idx; activateOverlay(hit.box.id); }
    event.preventDefault();
    return;
  }
  const box = buttonAt(p);
  const now = performance.now();
  if (box && ["sweep", "sweepL", "sweepR"].includes(box.id) && state.phase === "sliding" && humanBrush()) {
    state.sweeping = true;
    state.sweepSide = box.id === "sweepL" ? -1 : box.id === "sweepR" ? 1 : 0;
  }
  else if (box) pressButton(box.id);
  else if (state.phase === "sliding" && humanBrush()) state.sweeping = true;
  else if (state.phase === "matchOver") resetMatch();
  else if (state.phase === "endBreak") advanceEnd();
  else if (state.phase === "aim" && humanTurn() && now - lastTap < 350) {
    deliver(state.aim.angle, state.aim.power, state.aim.spin);
  }
  lastTap = now;
  event.preventDefault();
}, { passive: false });
canvas.addEventListener("touchmove", (event) => {
  if (state.showHelp || state.phase !== "aim" || !humanTurn() || !event.touches.length) return;
  const p = canvasPoint(event.touches[0]);
  state.aim.angle = Math.max(-0.16, Math.min(0.16, screenAimAngle(state, p)));
  state.aim.power = Math.max(POWER_MIN, Math.min(POWER_MAX, POWER_MIN + (640 - p.y) / 1.6));
  event.preventDefault();
}, { passive: false });
canvas.addEventListener("touchend", () => { if (humanBrush()) { state.sweeping = false; state.sweepSide = 0; } });

if (params.get("scene")) {
  Object.assign(state, buildScene(params.get("scene")));
  // Staged screenshots are clean gameplay: never menu/pause/game-over.
  state.screen = "game";
  state.paused = false;
  state.showHelp = false;
  state.showGameOverMenu = false;
  state.showEndMenu = false;
} else {
  resetMatch();
  state.screen = "menu"; // real users start at the title menu
  state.menuFocus = 0;
}

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.033, (now - last) / 1000);
  last = now;
  const menuFrozen = state.screen === "menu" || state.paused || state.showGameOverMenu
    || (state.phase === "endBreak" && state.showEndMenu);
  if (!params.get("scene") && !state.showHelp && !menuFrozen) update(dt);
  const dpr = Number(canvas.dataset.dpr || 1);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  render(ctx, state, now);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
