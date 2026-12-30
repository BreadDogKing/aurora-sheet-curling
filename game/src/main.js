// Aurora Sheet: a complete curling match against the EMBER skip.
// Deliver with mouse and keyboard, sweep to bend the line, out-score the house.
import { ENDS_IN_MATCH, HACK, STONES_PER_END, TEAMS } from "./config.js";
import { anyMoving, distanceToButton, enforceHogLine, makeStone, scoreEnd, speedOf, stepStones } from "./physics.js";
import { endSummary, planDelivery } from "./ai.js";
import { render } from "./render.js";
import { chime, clack, ensureAudio, isMuted, setRumble, toggleMute } from "./audio.js";

const canvas = document.getElementById("rink");
const ctx = canvas.getContext("2d");
const params = new URLSearchParams(location.search);

const state = {
  phase: "aim",           // aim | sliding | endBreak | matchOver
  stones: [],
  thrown: 0,
  turn: 0,
  hammer: 1,
  end: 1,
  score: [0, 0],
  endScores: [],
  aim: { angle: 0, power: 300, spin: 1 },
  running: null,
  sweeping: false,
  message: "Your stone. Aim for the button, or call a guard.",
  banner: null,
  countingStone: null,
  aiTimer: 0,
  difficulty: 1, // 0 Rookie · 1 Club · 2 Pro (AI error + aim-guide length)
  breakTimer: 0,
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
  state.message = state.turn === 0
    ? `End ${state.end}. You throw first; EMBER holds the hammer.`
    : `End ${state.end}. You hold the hammer — last stone is yours.`;
  if (state.turn === 1) state.aiTimer = 1.1;
}

function resetMatch() {
  state.score = [0, 0];
  state.endScores = [];
  state.end = 1;
  state.hammer = 1;
  resetEnd();
}

function deliver(angle, power, spin) {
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

function finishDelivery() {
  const removed = enforceHogLine(state.running);
  if (removed) state.message = "Short of the hog line — stone removed.";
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
  } else if (!removed) {
    state.message = state.thrown >= 14 ? "Last stone — make it count." : "Your stone. Draw, guard, or take out?";
  }
}

function updateCounting() {
  const live = state.stones.filter((s) => s.live);
  state.countingStone = live.length
    ? live.reduce((a, b) => (distanceToButton(a) < distanceToButton(b) ? a : b))
    : null;
  if (state.countingStone && distanceToButton(state.countingStone) > 165) state.countingStone = null;
}

function finishEnd() {
  const result = scoreEnd(state.stones);
  if (result.team >= 0) {
    state.score[result.team] += result.points;
    state.hammer = 1 - result.team;
  }
  state.endScores.push(result);
  chime(result.team === 0);
  if (state.end >= ENDS_IN_MATCH) {
    state.phase = "matchOver";
    const won = state.score[0] > state.score[1];
    const tied = state.score[0] === state.score[1];
    state.banner = {
      title: tied ? "PEELED EVEN" : won ? "AURORA WINS THE SHEET" : "EMBER TAKES THE SHEET",
      sub: `Final score — AURORA ${state.score[0]} : ${state.score[1]} EMBER`,
      hint: "Press R or click to play another match",
    };
    state.message = "Match complete.";
    return;
  }
  state.phase = "endBreak";
  state.breakTimer = 3.4;
  state.banner = {
    title: `END ${state.end} — ${endSummary(state.stones)}`,
    sub: `AURORA ${state.score[0]} : ${state.score[1]} EMBER · hammer to ${TEAMS[state.hammer].name}`,
    hint: "Next end starting…",
  };
  state.end += 1;
}

function update(dt) {
  if (state.phase === "sliding") {
    const before = state.stones.map((s) => s.clack || 0);
    stepStones(state.stones, dt, state.sweeping, state.running);
    state.stones.forEach((s, i) => {
      if (s.clack && !before[i]) clack(0.9);
      s.clack = 0;
    });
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
    if (state.breakTimer <= 0) resetEnd();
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

canvas.addEventListener("mousemove", (event) => {
  if (state.phase !== "aim" || state.turn !== 0) return;
  const p = canvasPoint(event);
  const angle = Math.atan2(p.y - HACK.y, Math.max(60, p.x - HACK.x));
  state.aim.angle = Math.max(-0.16, Math.min(0.16, angle));
});
canvas.addEventListener("wheel", (event) => {
  event.preventDefault();
  state.aim.power = Math.max(205, Math.min(430, state.aim.power - Math.sign(event.deltaY) * 7));
}, { passive: false });
canvas.addEventListener("click", () => {
  ensureAudio();
  if (state.phase === "matchOver") return resetMatch();
  if (state.phase === "aim" && state.turn === 0) deliver(state.aim.angle, state.aim.power, state.aim.spin);
});
window.addEventListener("keydown", (event) => {
  if (event.repeat && event.code !== "ArrowUp" && event.code !== "ArrowDown") return;
  ensureAudio();
  if (event.code === "KeyR") resetMatch();
  if (event.code === "KeyM") { toggleMute(); state.message = isMuted() ? "Sound off (M to unmute)." : "Sound on."; }
  if (event.code === "Digit1") state.difficulty = 0;
  if (event.code === "Digit2") state.difficulty = 1;
  if (event.code === "Digit3") state.difficulty = 2;
  if (event.code === "KeyA") state.aim.spin = -1;
  if (event.code === "KeyD") state.aim.spin = 1;
  if (event.code === "ArrowUp") state.aim.power = Math.min(430, state.aim.power + 6);
  if (event.code === "ArrowDown") state.aim.power = Math.max(205, state.aim.power - 6);
  if (event.code === "ArrowLeft") state.aim.angle = Math.max(-0.16, state.aim.angle - 0.004);
  if (event.code === "ArrowRight") state.aim.angle = Math.min(0.16, state.aim.angle + 0.004);
  if (event.code === "Space") {
    event.preventDefault();
    if (state.phase === "sliding" && state.running && state.running.team === 0) state.sweeping = true;
    else if (state.phase === "aim" && state.turn === 0) deliver(state.aim.angle, state.aim.power, state.aim.spin);
    else if (state.phase === "matchOver") resetMatch();
  }
});
window.addEventListener("keyup", (event) => {
  if (event.code === "Space") state.sweeping = false;
});

let lastTap = 0;
canvas.addEventListener("touchstart", (event) => {
  ensureAudio();
  const now = performance.now();
  if (state.phase === "sliding" && state.running && state.running.team === 0) state.sweeping = true;
  else if (state.phase === "matchOver") resetMatch();
  else if (state.phase === "aim" && state.turn === 0 && now - lastTap < 350) {
    deliver(state.aim.angle, state.aim.power, state.aim.spin);
  }
  lastTap = now;
  event.preventDefault();
}, { passive: false });
canvas.addEventListener("touchmove", (event) => {
  if (state.phase !== "aim" || state.turn !== 0) return;
  const p = canvasPoint(event.touches[0]);
  state.aim.angle = Math.max(-0.16, Math.min(0.16, Math.atan2(p.y - HACK.y, Math.max(60, p.x - HACK.x))));
  state.aim.power = Math.max(205, Math.min(430, 205 + (p.x - HACK.x) / 3.4));
  event.preventDefault();
}, { passive: false });
canvas.addEventListener("touchend", () => { state.sweeping = false; });

// Screenshot scenes: ?scene=cover|aim|end renders a real mid-match position.
function stageScene(name) {
  resetMatch();
  state.end = 3;
  state.score = [4, 3];
  state.hammer = 0;
  state.endScores = [{team:0,points:2},{team:1,points:3}];
  const placed = [
    [0, 918, 356], [1, 958, 402], [0, 884, 420], [1, 1004, 330],
    [0, 742, 338], [1, 852, 300], [0, 936, 448],
  ];
  state.stones = placed.map(([team, x, y]) => makeStone(team, x, y));
  state.thrown = placed.length;
  state.turn = 0;
  const runner = makeStone(0, 560, 352);
  runner.trail = Array.from({ length: 60 }, (_, i) => ({
    x: 170 + i * 6.6,
    y: 378 - i * 0.45 - Math.sin(i / 9) * 4,
    swept: i > 34,
  }));
  if (name !== "aim") { state.stones.push(runner); state.running = runner; }
  state.aim = { angle: -0.045, power: 305, spin: 1 };
  state.phase = name === "aim" ? "aim" : "sliding";
  state.sweeping = name !== "aim";
  state.message = name === "aim"
    ? "End 3, hammer yours. Draw to the button to lie two."
    : "Sweeping hard — the stone curls toward the house!";
  if (name === "final") {
    state.phase = "matchOver";
    state.end = 4;
    state.score = [6, 5];
    state.endScores = [{team:0,points:2},{team:1,points:3},{team:0,points:2},{team:0,points:2}];
    state.banner = { title: "AURORA WINS THE SHEET", sub: "Final score — AURORA 6 : 5 EMBER", hint: "Press R or click to play another match" };
    state.message = "Match complete. The last draw held the button.";
    state.sweeping = false;
  }
  if (name === "end") {
    state.message = "End 3 settled. Hammer passes to EMBER.";
    state.phase = "endBreak";
    state.banner = {
      title: "END 3 — AURORA scores 2.",
      sub: "AURORA 6 : 3 EMBER · hammer to EMBER",
      hint: "One end to play",
    };
    state.score = [6, 3];
  }
  updateCounting();
}

if (params.get("scene")) stageScene(params.get("scene"));
else resetMatch();

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.033, (now - last) / 1000);
  last = now;
  if (!params.get("scene")) update(dt);
  render(ctx, state, now);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
