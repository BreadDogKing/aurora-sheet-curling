// Screenshot scenes (?scene=cover|aim|end|final): truthful match positions.
// Every number on screen must agree: scorecard sums to the score, the hammer
// follows who scored last, remaining-stone pips match alternating delivery.
import { makeStone, scoreEnd } from "./physics.js";

function baseState() {
  return {
    phase: "aim", stones: [], thrown: 0, turn: 0, hammer: 1, end: 1,
    score: [0, 0], endScores: [], aim: { angle: 0, power: 296, spin: 1 },
    running: null, sweeping: false, sweepSide: 0, deliverT: 99,
    camera: { x: 640, overview: false }, message: "", banner: null,
    countingStone: null, aiTimer: 0, difficulty: 1, breakTimer: 0,
    extraEnd: false, particles: [], confirmRestartUntil: 0,
    mode: "ai", showHelp: false, muted: false,
  };
}

function placed(list) {
  return list.map(([team, x, y]) => {
    const stone = makeStone(team, x, y);
    stone.angle = (x * 7 + y * 13) % 6.28;
    return stone;
  });
}

function finish(state) {
  const result = scoreEnd(state.stones);
  state.countingStone = result.counting.length ? result.counting[0].stone : null;
  return state;
}

// End 3 in progress. Ends 1-2: AURORA +2, EMBER +1, so 2:1 and the hammer
// is AURORA's (EMBER scored last). EMBER threw first: after 9 stones EMBER
// has thrown 5, AURORA 4, and it is AURORA to play.
function endThreePosition() {
  const state = baseState();
  state.end = 3;
  state.score = [2, 1];
  state.hammer = 0;
  state.endScores = [{ team: 0, points: 2 }, { team: 1, points: 1 }];
  state.stones = placed([
    [0, 872, 402], [1, 928, 402], [0, 852, 412], [1, 965, 330],
    [0, 820, 320], [1, 705, 385], [0, 940, 448], [1, 770, 300],
    [1, 700, 452],
  ]); // AURORA 4, EMBER 5 — alternating delivery, EMBER first
  state.thrown = 9;
  state.turn = 0;
  return state;
}

export function buildScene(name) {
  if (name === "aim") {
    const state = endThreePosition();
    state.phase = "aim";
    // In-turn draw that curls around the EMBER guard at (705,385) to the button.
    state.aim = { angle: -0.09, power: 296, spin: 1 };
    state.message = "End 3, hammer yours. Curl around the guard to lie two.";
    state.camera = { x: 500, overview: false }; // deliverer + curl path in frame
    return finish(state);
  }
  if (name === "end") {
    const state = baseState();
    state.end = 3;
    state.score = [4, 1];
    state.hammer = 1; // AURORA scored 2, so the hammer passes to EMBER
    state.endScores = [
      { team: 0, points: 2 }, { team: 1, points: 1 }, { team: 0, points: 2 },
    ];
    state.stones = placed([
      [0, 890, 370], [0, 912, 398], [1, 862, 402], [1, 940, 350],
      [0, 845, 340], [1, 955, 415], [0, 820, 430], [1, 800, 315],
      [0, 705, 385], [1, 735, 320], [0, 660, 440], [1, 680, 300],
      [0, 760, 470], [1, 620, 400], [0, 590, 330], [1, 1005, 465],
    ]); // all 16 thrown, 8 a side; AURORA lies two
    state.thrown = 16;
    state.phase = "endBreak";
    state.banner = {
      title: "END 3 — AURORA scores 2.",
      sub: "AURORA 4 : 1 EMBER · hammer to EMBER",
      hint: "One end to play — click or Space to continue",
    };
    state.message = "End 3 settled. Hammer passes to EMBER.";
    state.camera = { x: 570, overview: true }; // full-sheet overview proof
    return finish(state);
  }
  if (name === "final") {
    const state = baseState();
    state.end = 4;
    state.score = [4, 3];
    state.hammer = 0; // EMBER scored the last end
    state.endScores = [
      { team: 0, points: 2 }, { team: 1, points: 1 },
      { team: 0, points: 2 }, { team: 1, points: 2 },
    ]; // sums to AURORA 4 : 3 EMBER
    state.stones = placed([
      [1, 898, 374], [1, 918, 400], [0, 868, 398], [0, 945, 345],
      [1, 840, 335], [0, 960, 420], [1, 815, 435], [0, 795, 310],
      [1, 720, 395], [0, 745, 315], [1, 650, 450], [0, 675, 295],
      [1, 770, 475], [0, 615, 405], [1, 585, 335], [0, 1000, 460],
    ]); // all 16 thrown; EMBER took 2 in the last end, not enough
    state.thrown = 16;
    state.phase = "matchOver";
    state.banner = {
      title: "AURORA WINS THE SHEET",
      sub: "Final score — AURORA 4 : 3 EMBER",
      hint: "Press R or click to play another match",
    };
    state.message = "Match complete. EMBER's last draw came up one short.";
    state.camera = { x: 800, overview: false };
    return finish(state);
  }
  // cover: AURORA's 10th stone of the end running, brush down, holding the
  // line straighter toward the house.
  const state = endThreePosition();
  const runner = makeStone(0, 745, 352);
  runner.vx = 212;
  runner.vy = -16;
  runner.spin = 1;
  runner.angle = 2.4;
  runner.trail = Array.from({ length: 56 }, (_, i) => ({
    x: 168 + i * 10.4,
    y: 378 - i * 0.52 - Math.sin(i / 8) * 3,
    swept: i > 30,
  }));
  state.stones.push(runner); // AURORA 5 thrown incl. runner, EMBER 5
  state.running = runner;
  state.phase = "sliding";
  state.sweeping = true;
  state.sweepSide = 1;
  state.deliverT = 3;
  state.camera = { x: 820, overview: false }; // stone, sweepers, house in frame
  state.message = "Sweeping! Brushing holds the line straighter and carries it farther.";
  return finish(state);
}
