// Match structure shared by both modes: "ai" (you skip AURORA against the
// EMBER skip) and "2p" (local hotseat — two humans share the mouse, AURORA
// is Player 1 and EMBER is Player 2). Pure functions, so tests can drive a
// whole match's hammer/score/extra-end logic without a DOM.
import { ENDS_IN_MATCH, TEAMS } from "./config.js";
import { scoreEnd } from "./physics.js";

// In 2P every stone is human-thrown and human-swept; against the AI only
// AURORA (team 0) is.
export function isHumanControlled(mode, team) {
  return mode === "2p" || team === 0;
}

// The team without the hammer throws first in an end.
export function firstThrower(hammer) {
  return hammer === 0 ? 1 : 0;
}

// Whose stone is next after `thrown` deliveries, alternating from the
// first thrower — so the hammer team always throws the last stone.
export function turnForThrown(thrown, hammer) {
  const first = firstThrower(hammer);
  return thrown % 2 === 0 ? first : 1 - first;
}

// Settle a finished end: add the points, pass the hammer to the team that
// did not score (a blank end keeps it), and say whether the match is over
// or level enough to need an extra end.
export function settleEnd({ stones, score, hammer, end }) {
  const result = scoreEnd(stones);
  const nextScore = [...score];
  let nextHammer = hammer;
  if (result.team >= 0) {
    nextScore[result.team] += result.points;
    nextHammer = 1 - result.team;
  }
  const tied = nextScore[0] === nextScore[1];
  const over = end >= ENDS_IN_MATCH && !tied;
  return {
    result,
    score: nextScore,
    hammer: nextHammer,
    over,
    extraEnd: end >= ENDS_IN_MATCH && tied,
    winner: over ? (nextScore[0] > nextScore[1] ? 0 : 1) : -1,
  };
}

// How to address the side to play, per mode.
export function turnLabel(mode, team) {
  if (mode === "2p") return `${TEAMS[team].name} (Player ${team + 1})`;
  return team === 0 ? "You" : TEAMS[team].name;
}

export function modeLabel(mode) {
  return mode === "2p" ? "2P hotseat" : "vs AI";
}
