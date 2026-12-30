// Screenshot scenes (?scene=cover|aim|end|final): truthful match positions.
// Every number on screen must agree: scorecard sums to the score, the hammer
// follows who scored last, remaining-stone pips match alternating delivery.
import { makeStone, scoreEnd } from "./physics.js";

function baseState() {
  return {
    phase: "aim", stones: [], thrown: 0, turn: 0, hammer: 1, end: 1,
    score: [0, 0], endScores: [], aim: { angle: 0, power: 360, spin: 1 },
    running: null, sweeping: false, sweepSide: 0, deliverT: 99,
    camera: { x: 430, overview: false }, message: "", banner: null,
    countingStone: null, aiTimer: 0, difficulty: 1, breakTimer: 0,
    extraEnd: false, particles: [], confirmRestartUntil: 0,
    mode: "ai", showHelp: false, muted: false,
    screen: "game", paused: false, menuFocus: 0,
    showGameOverMenu: false, showEndMenu: false,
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
    [0, 1232, 402], [1, 1288, 402], [0, 1212, 412], [1, 1325, 330],
    [0, 1180, 320], [1, 1065, 385], [0, 1300, 448], [1, 1130, 300],
    [1, 1060, 452],
  ]); // AURORA 4, EMBER 5 — alternating delivery, EMBER first
  state.thrown = 9;
  state.turn = 0;
  return state;
}

export function buildScene(name) {
  if (name === "aim") {
    const state = endThreePosition();
    state.phase = "aim";
    // In-turn draw that curls around the EMBER guard at (1065,385) to the button.
    state.aim = { angle: -0.09, power: 360, spin: 1 };
    state.message = "End 3, hammer yours. Curl around the guard to lie two.";
    state.camera = { x: 430, overview: false }; // deliverer + curl path in frame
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
      [0, 1250, 370], [0, 1272, 398], [1, 1222, 402], [1, 1300, 350],
      [0, 1205, 340], [1, 1315, 415], [0, 1180, 430], [1, 1160, 315],
      [0, 1065, 385], [1, 1095, 320], [0, 1020, 440], [1, 1040, 300],
      [0, 1120, 470], [1, 980, 400], [0, 950, 330], [1, 1365, 465],
    ]); // all 16 thrown, 8 a side; AURORA lies two
    state.thrown = 16;
    state.phase = "endBreak";
    state.banner = {
      title: "END 3 — AURORA scores 2.",
      sub: "AURORA 4 : 1 EMBER · hammer to EMBER",
      hint: "One end to play — click or Space to continue",
    };
    state.message = "End 3 settled. Hammer passes to EMBER.";
    state.camera = { x: 770, overview: true }; // full-sheet overview proof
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
      [1, 1258, 374], [1, 1278, 400], [0, 1228, 398], [0, 1305, 345],
      [1, 1200, 335], [0, 1320, 420], [1, 1175, 435], [0, 1155, 310],
      [1, 1080, 395], [0, 1105, 315], [1, 1010, 450], [0, 1035, 295],
      [1, 1130, 475], [0, 975, 405], [1, 945, 335], [0, 1360, 460],
    ]); // all 16 thrown; EMBER took 2 in the last end, not enough
    state.thrown = 16;
    state.phase = "matchOver";
    state.banner = {
      title: "AURORA WINS THE SHEET",
      sub: "Final score — AURORA 4 : 3 EMBER",
      hint: "Press R or click to play another match",
    };
    state.message = "Match complete. EMBER's last draw came up one short.";
    state.camera = { x: 1160, overview: false };
    return finish(state);
  }
  // cover: AURORA's 10th stone of the end running, brush down, holding the
  // line straighter toward the house.
  const state = endThreePosition();
  const runner = makeStone(0, 1105, 352);
  runner.vx = 212;
  runner.vy = -16;
  runner.spin = 1;
  runner.angle = 2.4;
  runner.trail = Array.from({ length: 56 }, (_, i) => ({
    x: 168 + i * 17,
    y: 378 - i * 0.52 - Math.sin(i / 8) * 3,
    swept: i > 30,
  }));
  state.stones.push(runner); // AURORA 5 thrown incl. runner, EMBER 5
  state.running = runner;
  state.phase = "sliding";
  state.sweeping = true;
  state.sweepSide = 1;
  state.deliverT = 3;
  state.camera = { x: 1180, overview: false }; // stone, sweepers, house in frame
  state.message = "Sweeping! Brushing holds the line straighter and carries it farther.";
  return finish(state);
}
