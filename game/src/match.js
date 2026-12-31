// Match settlement, Mixed Doubles positioning & Power Play, and coin bounty calculation.
import { CAMPAIGN_STAGES, DEFAULT_ENDS, HOUSE, STONES_PER_END, playerMods, teamInfo } from "./config.js";
import { makeStone, scoreEnd } from "./physics.js";

export const stonesPerEnd = (m) => (m === "doubles" ? 5 : STONES_PER_END);
export const isHumanControlled = (m, t) => m === "2p" || m === "practice" || m === "puzzle" || t === 0;
export const firstThrower = (h) => (h === 0 ? 1 : 0);
export const turnForThrown = (th, h) => (th % 2 === 0 ? firstThrower(h) : 1 - firstThrower(h));

export function setupMixedDoublesStones(hammer, ppSide = 0) {
  const s = ppSide || 0, g = makeStone(1 - hammer, s ? HOUSE.x - 255 : HOUSE.x - 275, HOUSE.y + s * 86);
  const h = makeStone(hammer, s ? HOUSE.x + 18 : HOUSE.x + 28, HOUSE.y + s * 92);
  g.angle = 0.8; h.angle = 2.1; return [g, h];
}

export function settleEnd({ stones, score, hammer, end, totalEnds = DEFAULT_ENDS }) {
  const result = scoreEnd(stones), next = [...score];
  let nh = hammer;
  if (result.team >= 0) { next[result.team] += result.points; nh = 1 - result.team; }
  const tied = next[0] === next[1], over = end >= totalEnds && !tied;
  return { result, score: next, hammer: nh, over, extraEnd: end >= totalEnds && tied, winner: over ? (next[0] > next[1] ? 0 : 1) : -1 };
}

export function computeMatchCoins(s, won, fc = false) {
  const mult = playerMods(s).coinMult || 1, mg = Math.max(0, (s.score?.[0] || 0) - (s.score?.[1] || 0));
  if (s.mode === "campaign") {
    const st = CAMPAIGN_STAGES[s.campaignStage ?? 0] || CAMPAIGN_STAGES[0];
    return Math.round((won ? st.bounty + mg * 18 + (fc ? 35 : 0) : 25 + (s.score?.[0] || 0) * 8) * mult);
  }
  if (s.mode === "ai" || s.mode === "doubles") {
    return Math.round((won ? (s.mode === "doubles" ? 48 : 55) + (s.rivalIndex || 0) * 18 + mg * 12 : 16 + (s.score?.[0] || 0) * 6) * mult);
  }
  return 0;
}

export const turnLabel = (m, t, s = null) => m === "2p" ? `${teamInfo(s, t).name} (Player ${t + 1})` : m === "practice" ? "Practice" : m === "puzzle" ? "Final Hammer" : t === 0 ? "You" : teamInfo(s, t).name;
export const modeLabel = (m) => ({ campaign: "Campaign", doubles: "Mixed Doubles", "2p": "2P Hotseat", practice: "Practice ∞", puzzle: "Endgame Puzzle" }[m] || "Tournament");
