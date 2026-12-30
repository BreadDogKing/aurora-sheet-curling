// Aurora Sheet: a complete curling match against the EMBER skip.
// Mouse aim, wheel weight, click to deliver; brush to carry farther and
// hold the line straighter — release and the stone curls.
import { ENDS_IN_MATCH, HACK, HOUSE, POWER_MAX, POWER_MIN, STONES_PER_END, TEAMS } from "./config.js";
import { anyMoving, distanceToButton, enforceHogLine, inFreeGuardZone, makeStone, scoreEnd, speedOf, stepStones } from "./physics.js";
import { endSummary, planDelivery } from "./ai.js";
import { BUTTONS, render } from "./render.js";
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
  stones: [],
  thrown: 0,
  turn: 0,
  hammer: 1,
  end: 1,
  score: [0, 0],
  endScores: [],
  aim: { angle: -0.05, power: 296, spin: 1 },
  running: null,
  sweeping: false,
  message: "Your stone. Aim for the button, or call a guard.",
  banner: null,
  countingStone: null,
  aiTimer: 0,
  difficulty: 1, // 0 Rookie · 1 Club · 2 Pro (AI error + aim-guide length)
  breakTimer: 0,
  extraEnd: false,
  particles: [],
  confirmRestartUntil: 0,
  muted: false,
  guardSnapshot: null,
};

function firstThrower() {
  return state.hammer === 0 ? 1 : 0;
}

function resetEnd() {
  state.stones = [];
  state.thrown = 0;
  state.turn = firstThrower();
  state.phase = "aim";
  state.banner = null;
  state.countingStone = null;
  state.particles = [];
  state.message = state.turn === 0
    ? `End ${state.end}. You throw first; ${TEAMS[state.hammer].name} holds the hammer.`
    : `End ${state.end}. You hold the hammer — last stone is yours.`;
  if (state.turn === 1) state.aiTimer = 1.1;
}

function resetMatch() {
  state.score = [0, 0];
  state.endScores = [];
  state.end = 1;
  state.hammer = 1;
  state.extraEnd = false;
  state.confirmRestartUntil = 0;
  resetEnd();
}

function deliver(angle, power, spin) {
  // Free guard zone: snapshot opponent guards before the first five stones.
  state.guardSnapshot = state.thrown < 5
    ? state.stones.filter((s) => s.team !== state.turn && inFreeGuardZone(s))
      .map((s) => ({ stone: s, x: s.x, y: s.y, angle: s.angle }))
    : null;
  const stone = makeStone(state.turn, HACK.x, HACK.y);
  stone.vx = Math.cos(angle) * power;
  stone.vy = Math.sin(angle) * power;
  stone.spin = spin;
  state.stones.push(stone);
  state.running = stone;
  state.phase = "sliding";
  state.message = state.turn === 0 ? "Stone away — hold SPACE to sweep!" : "EMBER delivers…";
  ensureAudio();
}

function applyFreeGuardZone() {
  if (!state.guardSnapshot) return false;
  const violated = state.guardSnapshot.some(({ stone }) => !stone.live);
  if (!violated) return false;
  for (const { stone, x, y, angle } of state.guardSnapshot) {
    stone.x = x;
    stone.y = y;
    stone.angle = angle;
    stone.vx = 0;
    stone.vy = 0;
    stone.live = true;
  }
  if (state.running) state.running.live = false;
  state.message = "Free guard zone! Guard restored, stone removed.";
  return true;
}

function finishDelivery() {
  const fgz = applyFreeGuardZone();
  const removed = !fgz && enforceHogLine(state.running);
  if (removed) state.message = "Short of the hog line — stone removed.";
  if (state.running) state.running.trailFade = 1;
  state.running = null;
  state.sweeping = false;
  setRumble(0, false);
  state.thrown += 1;
  updateCounting();
  if (state.thrown >= STONES_PER_END * 2) return finishEnd();
  state.turn = state.thrown % 2 === 0 ? firstThrower() : 1 - firstThrower();
  state.phase = "aim";
  if (state.turn === 1) {
    state.aiTimer = 1.15;
    state.message = "EMBER skip is reading the house…";
  } else if (!removed && !fgz) {
    state.message = state.thrown >= 14 ? "Last stone — make it count." : "Your stone. Draw, guard, or take out?";
  }
}

function updateCounting() {
  const result = scoreEnd(state.stones);
  state.countingStone = result.counting.length ? result.counting[0].stone : null;
}

function finishEnd() {
  const result = scoreEnd(state.stones);
  if (result.team >= 0) {
    state.score[result.team] += result.points;
    state.hammer = 1 - result.team;
  }
  state.endScores.push(result);
  chime(result.team === 0);
  const tied = state.score[0] === state.score[1];
  if (state.end >= ENDS_IN_MATCH && !tied) {
    state.phase = "matchOver";
    const won = state.score[0] > state.score[1];
    state.banner = {
      title: won ? "AURORA WINS THE SHEET" : "EMBER TAKES THE SHEET",
      sub: `Final score — AURORA ${state.score[0]} : ${state.score[1]} EMBER`,
      hint: "Press R or click to play another match",
    };
    state.message = "Match complete.";
    return;
  }
  // Level after four ends: extra end decides it, hammer rules unchanged.
  state.extraEnd = state.end >= ENDS_IN_MATCH && tied;
  state.phase = "endBreak";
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

function update(dt) {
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
    if (state.running && state.running.team === 1) {
      const r = state.running;
      const stoppingX = r.x + (r.vx * r.vx) / (2 * 58);
      state.sweeping = !r.hitLiveStone && r.x < HOUSE.x - 160
        && stoppingX < HOUSE.x - 110 && speedOf(r) > 60;
    }
    stepStones(state.stones, dt, state.sweeping, state.running);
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
  } else if (state.phase === "aim" && state.turn === 1) {
    state.aiTimer -= dt;
    if (state.aiTimer <= 0) {
      const plan = planDelivery(state, Math.random, [1.9, 1, 0.45][state.difficulty]);
      state.message = `EMBER calls: ${plan.label}.`;
      deliver(plan.angle, plan.power, plan.spin);
    }
  } else if (state.phase === "endBreak") {
    state.breakTimer -= dt;
    if (state.breakTimer <= 0) advanceEnd();
  }
}

function advanceEnd() {
  state.end += 1;
  resetEnd();
}

function requestRestart() {
  const now = performance.now();
  if (state.confirmRestartUntil > now || state.phase === "matchOver") {
    resetMatch();
  } else {
    state.confirmRestartUntil = now + 3000;
    state.message = "Restart the match? Press R / Restart again to confirm.";
  }
}

// --- Input: mouse aims, wheel sets weight, A/D turn, click delivers, SPACE sweeps.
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
  if (id === "turn") state.aim.spin = -state.aim.spin;
  if (id === "difficulty") {
    state.difficulty = (state.difficulty + 1) % 3;
    state.message = `Level: ${["Rookie", "Club", "Pro"][state.difficulty]}.`;
  }
  if (id === "mute") {
    toggleMute();
    state.muted = isMuted();
    state.message = state.muted ? "Sound off." : "Sound on.";
  }
  if (id === "restart") requestRestart();
}

canvas.addEventListener("mousemove", (event) => {
  if (state.phase !== "aim" || state.turn !== 0) return;
  const p = canvasPoint(event);
  const angle = Math.atan2(p.y - HACK.y, Math.max(60, p.x - HACK.x));
  state.aim.angle = Math.max(-0.16, Math.min(0.16, angle));
});
canvas.addEventListener("wheel", (event) => {
  event.preventDefault();
  state.aim.power = Math.max(POWER_MIN, Math.min(POWER_MAX, state.aim.power - Math.sign(event.deltaY) * 7));
}, { passive: false });
canvas.addEventListener("mousedown", (event) => {
  const box = buttonAt(canvasPoint(event));
  if (box && box.id === "sweep" && state.phase === "sliding"
      && state.running && state.running.team === 0) {
    state.sweeping = true;
    ensureAudio();
  }
});
window.addEventListener("mouseup", () => {
  if (state.running && state.running.team === 0) state.sweeping = false;
});
canvas.addEventListener("click", (event) => {
  ensureAudio();
  const box = buttonAt(canvasPoint(event));
  if (box) {
    if (box.id !== "sweep") pressButton(box.id);
    return;
  }
  if (state.phase === "matchOver") return resetMatch();
  if (state.phase === "endBreak") return advanceEnd();
  if (state.phase === "aim" && state.turn === 0) deliver(state.aim.angle, state.aim.power, state.aim.spin);
});
window.addEventListener("keydown", (event) => {
  if (event.repeat && !event.code.startsWith("Arrow")) return;
  ensureAudio();
  if (event.code === "KeyR") requestRestart();
  if (event.code === "KeyM") pressButton("mute");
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
    if (state.phase === "sliding" && state.running && state.running.team === 0) state.sweeping = true;
    else if (state.phase === "aim" && state.turn === 0) deliver(state.aim.angle, state.aim.power, state.aim.spin);
    else if (state.phase === "endBreak") advanceEnd();
    else if (state.phase === "matchOver") resetMatch();
  }
});
window.addEventListener("keyup", (event) => {
  if (event.code === "Space") state.sweeping = false;
});
window.addEventListener("blur", () => {
  state.sweeping = false;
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
  const p = canvasPoint(event.touches[0]);
  const box = buttonAt(p);
  const now = performance.now();
  if (box && box.id === "sweep" && state.phase === "sliding"
      && state.running && state.running.team === 0) state.sweeping = true;
  else if (box) pressButton(box.id);
  else if (state.phase === "sliding" && state.running && state.running.team === 0) state.sweeping = true;
  else if (state.phase === "matchOver") resetMatch();
  else if (state.phase === "endBreak") advanceEnd();
  else if (state.phase === "aim" && state.turn === 0 && now - lastTap < 350) {
    deliver(state.aim.angle, state.aim.power, state.aim.spin);
  }
  lastTap = now;
  event.preventDefault();
}, { passive: false });
canvas.addEventListener("touchmove", (event) => {
  if (state.phase !== "aim" || state.turn !== 0 || !event.touches.length) return;
  const p = canvasPoint(event.touches[0]);
  state.aim.angle = Math.max(-0.16, Math.min(0.16, Math.atan2(p.y - HACK.y, Math.max(60, p.x - HACK.x))));
  state.aim.power = Math.max(POWER_MIN, Math.min(POWER_MAX, POWER_MIN + (p.x - HACK.x) / 2.6));
  event.preventDefault();
}, { passive: false });
canvas.addEventListener("touchend", () => { state.sweeping = false; });

if (params.get("scene")) Object.assign(state, buildScene(params.get("scene")));
else resetMatch();

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.033, (now - last) / 1000);
  last = now;
  if (!params.get("scene")) update(dt);
  const dpr = Number(canvas.dataset.dpr || 1);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  render(ctx, state, now);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
