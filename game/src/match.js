// Match settlement & coin bounty calculation across Campaign, Tournament, 2P, Practice & Puzzles.
import { CAMPAIGN_STAGES, DEFAULT_ENDS, playerMods, teamInfo } from "./config.js";
import { scoreEnd } from "./physics.js";

export const isHumanControlled = (mode, team) =>
  mode === "2p" || mode === "practice" || mode === "puzzle" || team === 0;

export const firstThrower = (hammer) => (hammer === 0 ? 1 : 0);
export const turnForThrown = (thrown, hammer) => (thrown % 2 === 0 ? firstThrower(hammer) : 1 - firstThrower(hammer));

export function settleEnd({ stones, score, hammer, end, totalEnds = DEFAULT_ENDS }) {
  const result = scoreEnd(stones), nextScore = [...score];
  let nextHammer = hammer;
  if (result.team >= 0) {
    nextScore[result.team] += result.points;
    nextHammer = 1 - result.team;
  }
  const tied = nextScore[0] === nextScore[1], over = end >= totalEnds && !tied;
  return {
    result, score: nextScore, hammer: nextHammer, over,
    extraEnd: end >= totalEnds && tied,
    winner: over ? (nextScore[0] > nextScore[1] ? 0 : 1) : -1,
  };
}

export function computeMatchCoins(state, won, firstClear = false) {
  const mult = playerMods(state).coinMult || 1;
  const margin = Math.max(0, (state.score?.[0] || 0) - (state.score?.[1] || 0));
  if (state.mode === "campaign") {
    const st = CAMPAIGN_STAGES[state.campaignStage ?? 0] || CAMPAIGN_STAGES[0];
    const raw = won ? st.bounty + margin * 18 + (firstClear ? 35 : 0) : 25 + (state.score?.[0] || 0) * 8;
    return Math.round(raw * mult);
  }
  if (state.mode === "ai") {
    const raw = won ? (55 + (state.rivalIndex || 0) * 20 + margin * 12) : 18 + (state.score?.[0] || 0) * 6;
    return Math.round(raw * mult);
  }
  return 0;
}

export function turnLabel(mode, team, state = null) {
  if (mode === "2p") return `${teamInfo(state, team).name} (Player ${team + 1})`;
  if (mode === "practice") return "Practice";
  if (mode === "puzzle") return "Final Hammer";
  return team === 0 ? "You" : teamInfo(state, team).name;
}

export function modeLabel(mode) {
  if (mode === "campaign") return "Campaign";
  if (mode === "2p") return "2P Hotseat";
  if (mode === "practice") return "Practice ∞";
  if (mode === "puzzle") return "Endgame Puzzle";
  return "Tournament";
}
