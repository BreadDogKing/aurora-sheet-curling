// Comprehensive headless TDD suite:
// - 3300 px vertical sheet, ~6 s virgin button draw, 3-way spin, directional sweep
// - Frost-Trail Ice: unswept stones lay fast/low-curl frost tracks; later stones
//   carry farther & straighter on frost; sweeping scrubs frost back to clean pebble
// - 4 Rival Skips (Finn, Rosa, Kenji, Vera) distinct tactics & error scales
// - 8-End official match (+ 4-End quick option), Practice, & 6 solvable Endgame Puzzles
// - 4 redesigned screenshot scenes (cover, aim, ladder, final) & HUD layout invariants
import assert from "node:assert";
import {
  BACK_LINE_X, CAMPAIGN_STAGES, DEFAULT_ENDS, HACK, HACK_CAM_X, HOG_LINE_X, HOUSE, HOUSE_CAM_X,
  ICE_TYPES, NEAR_HOG_LINE_X, PLAYER_TEAMS, POWER_MAX, POWER_MIN, RIVALS, SHEET, SKILLS,
  UPGRADES, iceInfo, playerMods, rollIceType, teamInfo, teamSkills, upgradeCost, weightLabel,
} from "../game/src/config.js";
import {
  anyMoving, bakeFrostTrack, capturePreShotState, createIceGrid, enforceFreeGuardZone, enforceHogLine, iceCellAt,
  inFreeGuardZone, makeStone, needsCaliperMeasure, pebbleWearOf, restoreGuards, sampleUnderfoot, scoreEnd,
  seedInitialIce, simulateShot, snapshotGuards, stepStones,
} from "../game/src/physics.js";
import { chooseAiPreSkill, chooseCall, createPlanner, planDelivery, shouldAiMidSkill, shouldAiPowerPlay, shouldAiSweep } from "../game/src/ai.js";
import { computeMatchCoins, firstThrower, isHumanControlled, settleEnd, setupMixedDoublesStones, stonesPerEnd, turnForThrown } from "../game/src/match.js";
import { PUZZLES, buildPuzzleState } from "../game/src/puzzles.js";
import { computeSkipCall } from "../game/src/rink.js";
import {
  BUTTONS, EDGE_CHIPS, LADDER_CARDS, SHEET_SCREEN, aimShownRatio, insetToWorld, nextCameraX,
  overlayButtons, topLaneMarkers, worldToScreen,
} from "../game/src/render.js";
import { buildScene } from "../game/src/scenes.js";
import { hitTestHudButton, updateIceMouseSweep } from "../game/src/input.js";

// 1. Long-sheet geometry & 8-end default.
assert.equal(DEFAULT_ENDS, 8, "8-end official match is default");
assert.ok(SHEET.width >= 3200);
assert.ok(HOUSE.x - HACK.x >= 2800);
assert.ok(NEAR_HOG_LINE_X > HACK.x && NEAR_HOG_LINE_X < HOG_LINE_X);
assert.equal(BACK_LINE_X, HOUSE.x + HOUSE.radii[0]);
assert.ok(SHEET_SCREEN.w >= 720);

// 2. HUD deduplication & Tournament Ladder menu contract.
const hudIds = new Set(BUTTONS.map((b) => b.id));
for (const essential of ["pause", "spinLeft", "spinStraight", "spinRight", "view", "sweepL", "sweep", "sweepR"]) {
  assert.equal(hudIds.has(essential), true, `HUD keeps ${essential}`);
}
assert.equal(LADDER_CARDS.length, 4, "Tournament Ladder lines up all 4 Rival Skips horizontally");
for (let i = 1; i < LADDER_CARDS.length; i++) {
  assert.ok(LADDER_CARDS[i].x > LADDER_CARDS[i - 1].x + LADDER_CARDS[i - 1].w - 1,
    "4 Rival Skip cards sit in a clean non-overlapping horizontal row");
}
const menuBtns = new Set(overlayButtons({ screen: "menu", mode: "ai", ruleset: "skill", rivalIndex: 0, unlockedRivals: 2, totalEnds: 8 }).map((b) => b.id));
for (const req of ["start", "ruleset", "aimAssist", "ends", "puzzles", "practice", "hotseat"]) {
  assert.equal(menuBtns.has(req), true, `Tournament menu exposes ${req}`);
}

// 3. Camera & Top-of-lane lateral stone triangles.
{
  const manualAim = { phase: "aim", camera: { x: 1650, mode: "manual", overview: false }, running: null };
  assert.equal(nextCameraX(manualAim, 1), 1650);
  const hackAim = {
    phase: "aim",
    camera: { x: HACK_CAM_X, mode: "manual", overview: false },
    stones: [makeStone(1, HOUSE.x, HOUSE.y), makeStone(0, 2820, HOUSE.y)],
  };
  const markers = topLaneMarkers(hackAim);
  assert.equal(markers.length, 2);
  assert.equal(markers[0].tier, 0);
  assert.equal(markers[1].tier, 1);
  assert.ok(EDGE_CHIPS.top.x + EDGE_CHIPS.top.w < 640 - (SHEET.height / 2) * 0.88);
}

// 4. Virgin-ice weight calibration, 3-way spin & directional sweeping.
function runSlide(angle, power, spin, sweep = false, side = 0, iceGrid = null) {
  const s = makeStone(0, HACK.x, HACK.y);
  s.vx = Math.cos(angle) * power;
  s.vy = Math.sin(angle) * power;
  s.spin = spin;
  const arr = [s];
  let t = 0;
  while (t < 18 && anyMoving(arr)) {
    stepStones(arr, 1 / 60, sweep, s, side, iceGrid);
    t += 1 / 60;
  }
  return s;
}
const virginGuard = runSlide(0, 930, 0);
const virginButton = runSlide(0, 986, 0);
assert.ok(virginGuard.x > HOG_LINE_X && virginGuard.x < HOUSE.x - HOUSE.radii[0]);
assert.ok(Math.abs(virginButton.x - HOUSE.x) < 25);
assert.equal(weightLabel(930), "Guard");
assert.equal(weightLabel(986), "Button");

const leftCurl = runSlide(0, 980, -1);
const straight = runSlide(0, 980, 0);
const rightCurl = runSlide(0, 980, 1);
assert.ok(leftCurl.y < HACK.y - 50);
assert.equal(straight.y, HACK.y);
assert.ok(rightCurl.y > HACK.y + 50);

// 5. FROST-TRAIL ICE MECHANIC:
//    (a) Unswept stone deposits frost along its track.
//    (b) Next stone riding that frost track slides farther & curls less!
//    (c) Sweeping over that frost track scrubs it back to clean pebbled ice (-1)!
{
  const ice = createIceGrid();
  const paver = runSlide(0, 950, 0, false, 0, ice);
  assert.ok(iceCellAt(ice, 1600, HACK.y) > 0, "unswept stone leaves persistent frost cells");
  assert.equal(sampleUnderfoot(ice, 1600, HACK.y).state, "frost");

  // Compare virgin vs frost-riding stone with right curl (spin = 1):
  const iceStraight = createIceGrid();
  bakeFrostTrack(iceStraight, [{ x: HACK.x + 30, y: HACK.y }, { x: HOUSE.x, y: HACK.y + 20 }], 1, 22);
  const onVirgin = simulateShot([], 0, 935, 1, false, 0, null);
  const onFrost = simulateShot([], 0, 935, 1, false, 0, iceStraight);
  assert.ok(onFrost.end.x > onVirgin.end.x + 220,
    `frost trail carries stone much farther: ${onVirgin.end.x.toFixed(0)} -> ${onFrost.end.x.toFixed(0)}`);
  assert.ok(Math.abs(onFrost.end.y - HACK.y) < Math.abs(onVirgin.end.y - HACK.y) - 18,
    `frost trail holds straighter line (less curl): dy ${onVirgin.end.y - HACK.y} -> ${onFrost.end.y - HACK.y}`);
  assert.ok(onFrost.frostRatio > 0.3, `simulateShot reports frostRatio=${onFrost.frostRatio}`);
  assert.ok(iceCellAt(iceStraight, 1500, HACK.y + 8) > 0, "simulateShot never mutates caller iceGrid");

  // Sweeping down the frost track scrubs frost cells to -1 (swept clean):
  const scrubber = runSlide(0, 960, 0, true, 0, ice);
  assert.ok(scrubber.scrubbedCells > 20, `broom scrubbed ${scrubber.scrubbedCells} frost cells`);
  assert.equal(iceCellAt(ice, 1600, HACK.y), -1, "scrubbed cells become -1 (swept clean)");
  assert.equal(sampleUnderfoot(ice, 1600, HACK.y).state, "swept");

  // A 3rd stone riding the scrubbed track no longer gets frost boost:
  const afterScrub = runSlide(0, 950, 0, false, 0, ice);
  assert.ok(Math.abs(afterScrub.x - paver.x) < 25,
    `scrubbed frost restores virgin pebble distance: ${afterScrub.x.toFixed(1)} vs ${paver.x.toFixed(1)}`);
}

// 6. 4 Rival Skips: distinct error scales & tactical personalities.
assert.equal(RIVALS.length, 4);
assert.deepEqual(RIVALS.map((r) => r.name), ["FINN", "ROSA", "KENJI", "VERA"]);
assert.ok(RIVALS[0].errorScale > RIVALS[1].errorScale
  && RIVALS[1].errorScale > RIVALS[2].errorScale
  && RIVALS[2].errorScale > RIVALS[3].errorScale, "errorScale tightens up the ladder");
{
  const boardWithEnemyInOuterHouse = {
    stones: [makeStone(0, HOUSE.x - 105, HOUSE.y + 20)],
    thrown: 2,
    hammer: 1,
  };
  assert.equal(chooseCall(boardWithEnemyInOuterHouse, 0).kind, "guard", "Finn (Rookie) just places guards");
  assert.equal(chooseCall(boardWithEnemyInOuterHouse, 1).kind, "takeout", "Rosa (Aggressor) attacks immediately");
  assert.equal(chooseCall(boardWithEnemyInOuterHouse, 2).kind, "guard", "Kenji (Guard Master) builds his FGZ wall");
  const veraStealBoard = { stones: [], thrown: 0, hammer: 0 };
  assert.equal(chooseCall(veraStealBoard, 3).kind, "guard", "Vera without hammer sets a centre steal guard");

  const goodGuard = makeStone(1, 1500, 378);
  goodGuard.vx = 665;
  assert.equal(shouldAiSweep(goodGuard, { kind: "guard", targetX: 2820 }, 3), false);
}

// 7. 8-End & 4-End match settlement + Extra End.
{
  const end4of8 = settleEnd({ stones: [makeStone(0, HOUSE.x, 378)], score: [2, 1], hammer: 0, end: 4, totalEnds: 8 });
  assert.equal(end4of8.over, false, "8-end match continues past end 4");
  const end8Win = settleEnd({ stones: [makeStone(0, HOUSE.x, 378)], score: [5, 5], hammer: 0, end: 8, totalEnds: 8 });
  assert.equal(end8Win.over, true);
  assert.equal(end8Win.winner, 0);
  const end8Tie = settleEnd({ stones: [makeStone(1, HOUSE.x, 378)], score: [6, 5], hammer: 1, end: 8, totalEnds: 8 });
  assert.equal(end8Tie.extraEnd, true);
  assert.equal(end8Tie.over, false);
}
assert.equal(isHumanControlled("practice", 1), true);
assert.equal(isHumanControlled("puzzle", 0), true);
for (const hammer of [0, 1]) {
  assert.equal(turnForThrown(0, hammer), firstThrower(hammer));
  assert.equal(turnForThrown(15, hammer), hammer);
}

// 8. All 6 Endgame Puzzles build cleanly and have verified >= 2-star winning solutions!
assert.equal(PUZZLES.length, 6, "6 Endgame Puzzles");
{
  // Test each puzzle with its hinted/swept solution neighborhood to prove solvability:
  const puzzleSweeps = [false, true, false, false, false, false];
  for (let i = 0; i < PUZZLES.length; i++) {
    const ps = buildPuzzleState(i);
    let bestStars = 0;
    for (const dp of [0, -14, 14, -28, 28]) {
      for (const da of [0, -0.004, 0.004, -0.008, 0.008]) {
        const sim = simulateShot(
          ps.stones, ps.aim.angle + da, ps.aim.power + dp, ps.aim.spin,
          puzzleSweeps[i], 0, ps.iceGrid,
        );
        const res = ps.puzzle.rate(sim.stones);
        bestStars = Math.max(bestStars, res.stars);
      }
    }
    assert.ok(bestStars >= 2, `Puzzle ${i + 1} (${ps.puzzle.name}) must be genuinely solvable (got ${bestStars} stars)`);
  }
}

// 9. 4 Redesigned Screenshot Scenes: cover, aim, ladder, final.
{
  const ladder = buildScene("ladder");
  assert.equal(ladder.screen, "menu", "3-ladder scene renders Tournament Ladder menu");

  for (const name of ["cover", "aim", "final"]) {
    const s = buildScene(name);
    assert.equal(s.screen, "game");
    assert.equal(s.totalEnds, 8);
    assert.ok(s.frostTracks.length >= 4, `${name} showcases multiple glowing frost trails`);
    const sums = [0, 0];
    for (const r of s.endScores) if (r.team >= 0) sums[r.team] += r.points;
    assert.deepEqual(s.score, sums, `${name} scorecard sums exactly to score`);
  }

  const aimS = buildScene("aim");
  const aimSim = simulateShot(aimS.stones, aimS.aim.angle, aimS.aim.power, aimS.aim.spin, false, 0, aimS.iceGrid);
  assert.ok(aimSim.frostRatio >= 0.15, `aim scene rides frost trail around guard (frostRatio=${aimSim.frostRatio.toFixed(2)})`);
  assert.ok(scoreEnd(aimSim.stones).team === 0, "aim scene predicted frost-boosted shot scores for AURORA");

  const finalS = buildScene("final");
  assert.equal(finalS.stones.length, 16, "final scene has full 16-stone house");
  assert.equal(finalS.endScores.length, 8, "final scene has complete 8-end scorecard");
}

// 10. FGZ & hog-line rules remain intact.
assert.equal(inFreeGuardZone(makeStone(1, 2840, 385)), true);
assert.equal(inFreeGuardZone(makeStone(1, HOUSE.x + 40, 560)), false);
assert.equal(enforceHogLine(makeStone(0, HOG_LINE_X - 40, 378)), true);
{
  const g = makeStone(1, 2840, 385);
  const sh = makeStone(0, 2950, 378);
  const snap = snapshotGuards([g, sh], 0);
  g.live = false;
  assert.equal(restoreGuards(snap, sh), true);
  assert.equal(g.live, true);
  assert.equal(sh.live, false);
}

// 11. Skill Mode vs Classic Mode: 3 Player Tactical Skills & 4 Rival Signature Skills.
assert.equal(SKILLS.length, 3, "3 universal tactical skills: freeze, curl, heavy");
{
  // (a) Flash Freeze brakes a fast sliding stone significantly shorter:
  const normal = runSlide(0, 990, 0);
  const frozen = makeStone(0, HACK.x, HACK.y);
  frozen.vx = 990; frozen.vy = 0; frozen.spin = 0;
  for (let t = 0; t < 12 && anyMoving([frozen]); t += 1 / 60) {
    if (Math.abs(t - 2.0) < 0.01) { frozen.activeSkill = "freeze"; frozen.skillTimer = 0.68; }
    stepStones([frozen], 1 / 60, false, frozen, 0, null);
  }
  assert.ok(frozen.x < normal.x - 450, `Flash Freeze brakes stone hard: ${normal.x.toFixed(0)} -> ${frozen.x.toFixed(0)}`);

  // (b) Curl+ overdrive hooks significantly wider than normal spin:
  const baseCurl = simulateShot([], 0, 980, 1, false, 0, null);
  const superCurl = simulateShot([], 0, 980, 1, false, 0, null, { curlBoost: 1.55 });
  assert.ok(superCurl.end.y > baseCurl.end.y + 35, `Curl+ hooks sharper: dy ${baseCurl.end.y} -> ${superCurl.end.y}`);

  // (c) Heavy Hammer (mass 1.95) retains forward carry through collision:
  const t1 = makeStone(1, 2900, 378), s1 = makeStone(0, 2850, 378);
  s1.vx = 700;
  stepStones([t1, s1], 0.25, false, s1);
  const t2 = makeStone(1, 2900, 378), s2 = makeStone(0, 2850, 378);
  s2.vx = 700; s2.mass = 1.95;
  stepStones([t2, s2], 0.25, false, s2);
  assert.ok(t2.x > t1.x + 15 && s2.x > s1.x + 20, "Heavy Hammer drives target harder and follows through");

  // (d) Rival Signature Skills activate in Skill Mode and stay disabled in Classic Mode:
  assert.equal(chooseAiPreSkill({ ruleset: "skill", rivalIndex: 1, energy: [50, 60] }, { kind: "takeout" }), "heavy");
  assert.equal(chooseAiPreSkill({ ruleset: "classic", rivalIndex: 1, energy: [50, 60] }, { kind: "takeout" }), null);
  const kenjiRunner = makeStone(1, HOG_LINE_X + 120, 378);
  kenjiRunner.vx = 350;
  assert.equal(shouldAiMidSkill({ ruleset: "skill", rivalIndex: 2, energy: [50, 60], running: kenjiRunner }), "barrier");
  assert.equal(shouldAiMidSkill({ ruleset: "classic", rivalIndex: 2, energy: [50, 60], running: kenjiRunner }), null);
}

// 12. 4 Random Initial Ice Surfaces + 3 Real-Time Local Underfoot States preserved on top!
assert.equal(ICE_TYPES.length, 4, "4 random initial ice types");
{
  const seen = new Set([0, 0.26, 0.52, 0.78].map((v) => rollIceType(() => v)));
  assert.equal(seen.size, 4, "rollIceType samples all 4 initial ice surfaces");

  const pebbleSim = simulateShot([], 0, 960, 1, false, 0, null, { iceOpts: iceInfo({ iceType: "pebble" }) });
  const glazeSim = simulateShot([], 0, 960, 1, false, 0, null, { iceOpts: iceInfo({ iceType: "glaze" }) });
  const swingSim = simulateShot([], 0, 960, 1, false, 0, null, { iceOpts: iceInfo({ iceType: "swing" }) });
  assert.ok(glazeSim.end.x > pebbleSim.end.x + 200, "Mirror Glaze initial ice carries significantly farther");
  assert.ok(swingSim.end.y > pebbleSim.end.y + 18, "Heavy Swing initial ice curls significantly wider");

  // Polar Drift pre-etches natural frost veins AND still supports 3 local states (pebble / frost / swept):
  const driftGrid = createIceGrid(), driftTracks = [];
  seedInitialIce(driftGrid, driftTracks, 2, () => 0.4);
  assert.equal(driftTracks.length, 2, "Polar Drift seeds 2 natural frost veins");
  const midPt = driftTracks[0].pts[20];
  assert.equal(sampleUnderfoot(driftGrid, midPt.x, midPt.y).state, "frost", "seeded vein reads as local frost");
  assert.equal(sampleUnderfoot(driftGrid, HACK.x + 10, SHEET.y + 20).state, "pebble", "off-vein reads as local pebble");
  // Sweeping over Mirror Glaze frost vein scrubs it to local swept (-1):
  const glazeGrid = createIceGrid();
  bakeFrostTrack(glazeGrid, [{ x: HACK.x + 30, y: HACK.y }, { x: HOUSE.x, y: HACK.y }], 1, 20);
  const s = makeStone(0, HACK.x, HACK.y);
  s.vx = 960;
  for (let t = 0; t < 8 && anyMoving([s]); t += 1 / 60) stepStones([s], 1 / 60, true, s, 0, glazeGrid, iceInfo({ iceType: "glaze" }));
  assert.equal(sampleUnderfoot(glazeGrid, 1500, HACK.y).state, "swept", "broom scrubs frost to swept state on Glaze ice");
}

// 13. 4 Playable Teams, Sweeper Signature Skills, 8-Stage Campaign & Coin Player Upgrades.
assert.equal(PLAYER_TEAMS.length, 4, "4 playable teams");
assert.equal(CAMPAIGN_STAGES.length, 8, "8 campaign career stages");
assert.equal(UPGRADES.length, 4, "4 upgradeable player stats");
{
  // Each team customizes its Sweeper Signature Skill while keeping a 3-button bar:
  const sigIds = [0, 1, 2, 3].map((teamIndex) => teamSkills({ teamIndex }).find((sk) => sk.sig)?.id);
  assert.deepEqual(sigIds, ["eagle", "turbo", "quake", "deadpin"]);
  assert.equal(teamInfo({ teamIndex: 2, mode: "campaign" }, 0).name, "VALKYRIE");

  // Glacier's TURBO sweeper skill propels & carves laterally mid-slide without manual Space:
  const base = makeStone(0, HACK.x, HACK.y); base.vx = 930;
  const turbo = makeStone(0, HACK.x, HACK.y); turbo.vx = 930;
  for (let t = 0; t < 12 && (anyMoving([base]) || anyMoving([turbo])); t += 1 / 60) {
    if (Math.abs(t - 1.5) < 0.01) { turbo.activeSkill = "turbo"; turbo.skillTimer = 0.92; }
    stepStones([base], 1 / 60, false, base, 1, null);
    stepStones([turbo], 1 / 60, false, turbo, 1, null);
  }
  assert.ok(turbo.x > base.x + 150 && turbo.y > base.y + 10, "Glacier TURBO boosts carry and lateral steer");

  // Fjord's DEADPIN sweeper skill stops harder than standard FREEZE:
  const frz = makeStone(0, HACK.x, HACK.y); frz.vx = 990;
  const pin = makeStone(0, HACK.x, HACK.y); pin.vx = 990;
  for (let t = 0; t < 12 && (anyMoving([frz]) || anyMoving([pin])); t += 1 / 60) {
    if (Math.abs(t - 2.0) < 0.01) { frz.activeSkill = "freeze"; frz.skillTimer = 0.68; pin.activeSkill = "deadpin"; pin.skillTimer = 0.72; }
    stepStones([frz], 1 / 60, false, frz, 0, null);
    stepStones([pin], 1 / 60, false, pin, 0, null);
  }
  assert.ok(pin.x < frz.x - 100, "Fjord DEADPIN brakes even faster than standard FREEZE");

  // Upgrading Sweep Carve & Brush Glide meaningfully increases lateral Q/E steer and sweep carry:
  const lv0 = playerMods({ teamIndex: 0, upgrades: { sight: 0, carve: 0, brush: 0, spirit: 0 } });
  const lv5 = playerMods({ teamIndex: 0, upgrades: { sight: 5, carve: 5, brush: 5, spirit: 5 } });
  assert.ok(lv5.sightBonus > lv0.sightBonus + 0.3, "Line Sight upgrade extends trajectory preview");
  assert.ok(lv5.carveMult > lv0.carveMult * 2.0, "Sweep Carve upgrade more than doubles lateral steer");
  const s0 = simulateShot([], 0, 820, 0, true, 1, null, { carveMult: lv0.carveMult, sweepFriction: lv0.sweepFriction });
  const s5 = simulateShot([], 0, 820, 0, true, 1, null, { carveMult: lv5.carveMult, sweepFriction: lv5.sweepFriction });
  assert.ok(s5.end.y > s0.end.y + 35 && s5.end.x > s0.end.x + 180, "Upgraded Sweep Carve & Brush Glide physically steer wider & glide farther");

  // Campaign coin bounty calculation & menu drawers:
  const cWin = computeMatchCoins({ mode: "campaign", campaignStage: 0, score: [3, 1], upgrades: { spirit: 2 } }, true, true);
  assert.ok(cWin >= 130, `Campaign first-clear win awards generous coins (${cWin})`);
  assert.equal(upgradeCost("carve", 0), 40);
  assert.equal(upgradeCost("carve", 5), null);
  const campDrawer = overlayButtons({ screen: "menu", menuDrawer: "campaign", campaignCleared: 2 });
  assert.equal(campDrawer.filter((b) => b.id.startsWith("stage:")).length, 3, "Campaign drawer unlocks stages 0..campaignCleared");
  const clubDrawer = overlayButtons({ screen: "menu", menuDrawer: "club", coins: 100, upgrades: { sight: 0 } });
  assert.equal(clubDrawer.filter((b) => b.id.startsWith("team:")).length, 4, "Clubhouse exposes all 4 playable teams");
  assert.equal(clubDrawer.filter((b) => b.id.startsWith("upgrade:")).length, 4, "Clubhouse exposes all 4 player upgrades");

  // 14. 3-tier Aim Assist (PRO / NORMAL / ASSIST) & restrained early-game sight bonuses:
  const baseNorm = aimShownRatio({ aimAssist: "normal", teamIndex: 1, turn: 0, upgrades: { sight: 0 } });
  const aurNorm = aimShownRatio({ aimAssist: "normal", teamIndex: 0, turn: 0, upgrades: { sight: 0 } });
  const aurEagleLv0 = aimShownRatio({ aimAssist: "normal", teamIndex: 0, turn: 0, armedSkill: "eagle", upgrades: { sight: 0 } });
  const curlLv0 = aimShownRatio({ aimAssist: "normal", teamIndex: 1, turn: 0, armedSkill: "curl", upgrades: { sight: 0 } });
  const proMax = aimShownRatio({ aimAssist: "pro", teamIndex: 0, turn: 0, armedSkill: "eagle", upgrades: { sight: 5 } });
  const assistBase = aimShownRatio({ aimAssist: "assist", teamIndex: 0, turn: 0, armedSkill: "eagle", upgrades: { sight: 0 } });
  assert.ok(baseNorm <= 0.36 && aurNorm <= 0.42, `Default NORMAL sight starts modest (${baseNorm}, ${aurNorm}) — no landing spoiler`);
  assert.ok(curlLv0 < 0.55 && aurEagleLv0 < 0.66, `Lv0 CURL+ (${curlLv0}) & EAGLE+ (${aurEagleLv0}) don't jump straight to full house`);
  assert.ok(proMax < 0.92, `PRO mode (${proMax}) never reveals the exact stopping ring`);
  assert.ok(assistBase >= 0.92, `ASSIST mode (${assistBase}) unlocks full landing preview when desired`);
}

// 15. WCF 5-Rock Free Guard Zone full restoration, End-by-End Pebble Wear, Mixed Doubles + Power Play,
//     Skip's Broom target call, Kick Release Timing camera/buttons & Caliper Measure detection.
{
  // (a) Full 5-Rock FGZ restores knocked-out enemy guard, collateral displaced house stone, AND iceGrid:
  const ice = createIceGrid();
  ice[42] = 1;
  const enemyGuard = makeStone(1, HOUSE.x - 260, HOUSE.y);
  const collateral = makeStone(0, HOUSE.x - 10, HOUSE.y + 18);
  const snap = capturePreShotState([enemyGuard, collateral], ice, 0, "ai", 3);
  assert.ok(snap, "capturePreShotState captures FGZ snapshot during first 5 stones");
  enemyGuard.live = false;
  collateral.x += 95;
  ice[42] = -1;
  const offender = makeStone(0, HOUSE.x - 210, HOUSE.y);
  assert.equal(enforceFreeGuardZone(snap, ice, offender), true, "FGZ violation detected and enforced");
  assert.equal(enemyGuard.live, true, "Knocked-out guard restored");
  assert.equal(collateral.x, HOUSE.x - 10, "Collateral displaced stone restored to pre-shot coordinates");
  assert.equal(ice[42], 1, "Pre-shot iceGrid restored on FGZ violation");
  assert.equal(offender.live, false, "Offending shooter removed from play");
  assert.equal(capturePreShotState([enemyGuard], ice, 0, "ai", 5), null, "FGZ opens after 5 delivered stones");

  // (b) Mixed Doubles 5-stone format, 3-rock no-knockout protection & Wing Power Play:
  assert.equal(stonesPerEnd("doubles"), 5);
  assert.equal(stonesPerEnd("ai"), 8);
  const stdDbl = setupMixedDoublesStones(0, 0);
  const wingDbl = setupMixedDoublesStones(0, -1);
  assert.equal(stdDbl.length, 2);
  assert.equal(stdDbl[0].team, 1, "Non-hammer team gets the Mixed Doubles guard");
  assert.equal(stdDbl[1].team, 0, "Hammer team gets the Mixed Doubles house stone");
  assert.ok(wingDbl[0].y < HOUSE.y - 60 && wingDbl[1].y < HOUSE.y - 60, "Left Wing Power Play shifts both positioned stones to left wing");
  const dblHouse = makeStone(0, HOUSE.x + 20, HOUSE.y);
  const dblSnap = capturePreShotState([dblHouse], createIceGrid(), 1, "doubles", 2);
  dblHouse.live = false;
  const dblRunner = makeStone(1, HOUSE.x + 15, HOUSE.y);
  assert.equal(enforceFreeGuardZone(dblSnap, null, dblRunner), true, "Mixed Doubles protects ALL stones (even in-house) on first 3 rocks");
  assert.notEqual(shouldAiPowerPlay({ mode: "doubles", hammer: 1, end: 3, totalEnds: 4, score: [4, 2], powerPlayUsed: [false, false] }), 0, "Trailing AI triggers Wing Power Play in late ends");
  assert.equal(chooseCall({ mode: "doubles", stones: [makeStone(0, HOUSE.x, HOUSE.y)], thrown: 1, hammer: 1 }, 1).kind !== "takeout", true, "Rosa respects Mixed Doubles 3-rock no-knockout rule");

  // (c) Progressive End-by-End Pebble Wear slows center draws & increases curl bite by End 8:
  assert.equal(pebbleWearOf({ mode: "ai", end: 1 }), 0);
  assert.equal(pebbleWearOf({ mode: "ai", end: 8 }), 1);
  const freshSim = simulateShot([], -0.022, 982, 1, false, 0, null, { iceOpts: { ...iceInfo({ iceType: "pebble" }), wear: 0 } });
  const wornSim = simulateShot([], -0.022, 982, 1, false, 0, null, { iceOpts: { ...iceInfo({ iceType: "pebble" }), wear: 1 } });
  assert.ok(wornSim.end.x < freshSim.end.x - 45, `End 8 worn center pebble slows draw (${freshSim.end.x.toFixed(1)} -> ${wornSim.end.x.toFixed(1)})`);
  assert.ok(wornSim.end.y > freshSim.end.y + 4, `End 8 worn center pebble increases curl bite (${freshSim.end.y.toFixed(1)} -> ${wornSim.end.y.toFixed(1)})`);

  // (d) Skip's Broom Target verbal call, Inset coordinate projection, Caliper Measure & Kick camera/UI:
  const call = computeSkipCall({ skipBroom: { x: HOUSE.x, y: HOUSE.y }, aim: { spin: 1 }, iceType: "pebble" });
  assert.ok(call && call.aimY < HOUSE.y - 40 && call.text.includes("LEFT"), `Skip call computes left curl compensation: ${call?.text}`);
  const insBack = insetToWorld({ x: 1146, y: 152 });
  assert.ok(Math.abs(insBack.x - HOUSE.x) < 1 && Math.abs(insBack.y - HOUSE.y) < 1, "insetToWorld maps HOUSE inset pin back to world button");

  const tightA = makeStone(0, HOUSE.x + 28, HOUSE.y);
  const tightB = makeStone(1, HOUSE.x + 33, HOUSE.y);
  const cal = needsCaliperMeasure([tightA, tightB]);
  assert.ok(cal && cal.winnerTeam === 0 && cal.diffPx === 5, "needsCaliperMeasure triggers on <= 11 px tight finishes");
  assert.equal(needsCaliperMeasure([tightA, makeStone(1, HOUSE.x + 65, HOUSE.y)]), null, "Wide finishes skip caliper measure");

  const kickCam = nextCameraX({ phase: "kick", kick: { x: 520 }, camera: { x: HACK_CAM_X, mode: "follow", overview: false } }, 0.25);
  assert.ok(kickCam > HACK_CAM_X, "Camera tracks curler kicking out toward near hog line");
  const mIds = new Set(overlayButtons({ screen: "menu", unlockedRivals: 2 }).map((b) => b.id));
  assert.ok(mIds.has("doubles") && mIds.has("releaseMode"), "Title menu exposes Mixed Doubles and Kick Release Timing toggle");
  assert.ok(hudIds.has("kickToggle") && hudIds.has("powerPlay"), "HUD exposes Kick Timing toggle and Mixed Doubles Power Play button");
}

// 16. Hit-and-Roll Collision Tangent Preview, Hog-to-Hog Split Stopwatch, Direct On-Ice Mouse Sweep,
//     Instant Replay HUD gating & Screenshot Weight/Line-Bend Calibration.
{
  // (a) simulateShot reports firstHit tangent vectors on collision and null on open draw:
  const openSim = simulateShot([], 0, 980, 1);
  assert.equal(openSim.firstHit, null, "Open draw has no firstHit tangent");
  const target = makeStone(1, HOUSE.x - 140, HOUSE.y + 16);
  const hitSim = simulateShot([target], 0, 1085, 0);
  assert.ok(hitSim.firstHit, "Hit shot records firstHit collision preview");
  assert.ok(hitSim.firstHit.tvx > 120 && hitSim.firstHit.tvy > 40, "Angled hit drives target forward and right");
  assert.ok(hitSim.firstHit.svx > 40 && hitSim.firstHit.svy < -20, "Angled hit rolls shooter to the opposite side");

  // (b) stepStones records realistic slideTime, nearHogAt, and hogSplit (~3.0-4.4 s):
  const timed = runSlide(0, 988, 1);
  assert.ok(timed.nearHogAt > 0.4 && timed.nearHogAt < 1.0, `Realistic back-to-near-hog time: ${timed.nearHogAt.toFixed(2)}s`);
  assert.ok(timed.hogSplit > 2.8 && timed.hogSplit < 4.5, `Realistic hog-to-hog split stopwatch: ${timed.hogSplit.toFixed(2)}s`);
  assert.ok(timed.slideTime > timed.hogSplit + 0.8, `Total slide time exceeds hog split: ${timed.slideTime.toFixed(2)}s`);

  // (c) Direct on-ice mouse sweeping carves Left (-1), Straight (0), and Right (+1):
  const runner = makeStone(0, HOUSE.x - 200, HOUSE.y);
  const stSlide = { phase: "sliding", running: runner, camera: { x: HOUSE_CAM_X, mode: "follow", overview: false } };
  const rq = worldToScreen(stSlide, runner.x, runner.y);
  const swIn = { space: false, q: false, e: false, ms: null, ice: true };
  updateIceMouseSweep(stSlide, { x: rq.x - 42, y: rq.y }, swIn);
  assert.equal(swIn.ms, -1, "Dragging cursor left of stone carves LEFT (-1)");
  updateIceMouseSweep(stSlide, { x: rq.x + 6, y: rq.y }, swIn);
  assert.equal(swIn.ms, 0, "Keeping cursor aligned over stone sweeps straight (0)");
  updateIceMouseSweep(stSlide, { x: rq.x + 42, y: rq.y }, swIn);
  assert.equal(swIn.ms, 1, "Dragging cursor right of stone carves RIGHT (+1)");

  // (d) Replay HUD button is gated on lastReplay and hidden mid-slide:
  const repBox = BUTTONS.find((b) => b.id === "replay");
  const repPt = { x: repBox.x + 10, y: repBox.y + 10 };
  assert.equal(hitTestHudButton({ phase: "aim", mode: "ai", ruleset: "skill", powerPlayUsed: [false, false], lastReplay: null }, repPt), undefined);
  assert.equal(hitTestHudButton({ phase: "sliding", mode: "ai", ruleset: "skill", powerPlayUsed: [false, false], lastReplay: { frames: [1] } }, repPt), undefined);
  assert.equal(hitTestHudButton({ phase: "aim", mode: "ai", ruleset: "skill", powerPlayUsed: [false, false], lastReplay: { frames: [1] } }, repPt)?.id, "replay");

  // (e) Showcase scenes match shot weight & visibly bend swept trail:
  const cov = buildScene("cover"), fin = buildScene("final");
  assert.equal(weightLabel(cov.aim.power), "Button", "Cover scene weight matches Button draw");
  assert.equal(weightLabel(fin.aim.power), "Button", "Final scene weight matches End 8 hammer draw");
  assert.ok(cov.running.hogSplit > 3.0, "Cover scene displays live Hog-to-Hog split stopwatch");
  const midTrail = cov.running.trail[45], endTrail = cov.running.trail[91];
  assert.ok(endTrail.y > midTrail.y + 12, "Cover scene swept trail visibly bends around the guard");
}

console.log("all sim checks passed");
