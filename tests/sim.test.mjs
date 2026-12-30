// Headless checks: scoring, hog line, sweep physics, spin, geometry, scenes, AI.
import assert from "node:assert";
import { BACK_LINE_X, HOG_LINE_X, HOUSE, SHEET, weightLabel } from "../game/src/config.js";
import { makeStone, scoreEnd, enforceHogLine, inFreeGuardZone, simulateShot, stepStones } from "../game/src/physics.js";
import { chooseCall, planDelivery } from "../game/src/ai.js";
import { buildScene } from "../game/src/scenes.js";

// Scoring around the button at (895, 378).
assert.equal(scoreEnd([makeStone(0,895,378),makeStone(0,915,378),makeStone(1,955,378)]).points, 2);
assert.equal(scoreEnd([makeStone(1,400,378)]).team, -1); // outside house: blank

// Geometry: back line inside the sheet, hog line reachable as a violation.
assert.ok(BACK_LINE_X < SHEET.x + SHEET.width, "back line must be visible on the sheet");
assert.equal(BACK_LINE_X, HOUSE.x + HOUSE.radii[0]);
assert.equal(enforceHogLine(makeStone(0,HOG_LINE_X-40,378)), true);
assert.equal(enforceHogLine(makeStone(0,HOG_LINE_X+40,378)), false);
const hitStone = makeStone(0, HOG_LINE_X - 40, 378);
hitStone.hitLiveStone = true;
assert.equal(enforceHogLine(hitStone), false, "struck a live stone: hog rule exempt");
assert.ok(simulateShot([], 0, 165, 1).end.x < HOG_LINE_X, "minimum weight can hog");

// Weight window on empty ice, aimed to compensate curl.
const guard = simulateShot([], -0.09, 240, 1).end;
const button = simulateShot([], -0.09, 296, 1).end;
assert.ok(guard.x > HOG_LINE_X && guard.x < HOUSE.x - HOUSE.radii[0], `guard ${guard.x}`);
assert.ok(Math.hypot(button.x - HOUSE.x, button.y - HOUSE.y) < 25, `button ${button.x},${button.y}`);
assert.equal(simulateShot([], 0, 390, 1).live, false); // peel weight exits
assert.equal(weightLabel(240), "Guard");
assert.equal(weightLabel(296), "Button");
assert.equal(weightLabel(400), "Peel");

// Sweeping: farther and straighter (real curling), never more curl.
const unswept = simulateShot([], 0, 270, 1, false).end;
const swept = simulateShot([], 0, 270, 1, true).end;
assert.ok(swept.x > unswept.x + 60, `sweep carries farther ${unswept.x} -> ${swept.x}`);
assert.ok(Math.abs(swept.y - 378) < Math.abs(unswept.y - 378),
  `sweep straightens dy ${unswept.y - 378} -> ${swept.y - 378}`);

// Collision spin: shooter keeps rotation, target gains some (order-free).
const target = makeStone(1, 800, 378);
const shooter = makeStone(0, 760, 378);
shooter.vx = 300; shooter.spin = 1;
for (let t = 0; t < 2; t += 1 / 60) stepStones([target, shooter], 1 / 60, false, shooter);
assert.ok(shooter.spin > 0.3, `shooter spin survives: ${shooter.spin}`);
assert.ok(Math.abs(target.spin) > 0.01, `target gains spin: ${target.spin}`);
assert.ok(target.x > 800, "target was driven forward");

// Fixed timestep: 30 Hz simulation and 120 Hz live steps land together.
function runAt(hz) {
  const stone = makeStone(0, 150, 378);
  stone.vx = Math.cos(-0.09) * 296; stone.vy = Math.sin(-0.09) * 296; stone.spin = 1;
  for (let t = 0; t < 12; t += 1 / hz) stepStones([stone], 1 / hz, false, stone);
  return stone;
}
const slow = runAt(30), fast = runAt(120);
assert.ok(Math.hypot(slow.x - fast.x, slow.y - fast.y) < 1.5, "dt-independent line");

// Free guard zone membership.
assert.equal(inFreeGuardZone(makeStone(1, 705, 385)), true);
assert.equal(inFreeGuardZone(makeStone(1, 895, 378)), false); // in house
assert.equal(inFreeGuardZone(makeStone(1, 400, 378)), false); // short of hog

// AI sees a counting stone in the outer ring and calls the take-out late.
const outer = { stones: [makeStone(0, HOUSE.x - 125, 378)], thrown: 12, hammer: 1 };
assert.equal(chooseCall(outer).kind, "takeout");

// Screenshot scenes: arithmetic, hammer and stone counts all agree.
for (const name of ["cover", "aim", "end", "final"]) {
  const s = buildScene(name);
  const sums = [0, 0];
  for (const r of s.endScores) if (r.team >= 0) sums[r.team] += r.points;
  assert.deepEqual(s.score, sums, `${name} scorecard sums to score`);
  const counts = [0, 1].map((t) => s.stones.filter((st) => st.team === t).length);
  assert.ok(Math.abs(counts[0] - counts[1]) <= 1, `${name} alternating counts ${counts}`);
  const last = s.endScores[s.endScores.length - 1];
  if (name !== "cover" && name !== "aim" && last.team >= 0) {
    assert.equal(s.hammer, 1 - last.team, `${name} hammer follows last scorer`);
  }
}
const cover = buildScene("cover");
assert.ok(cover.running && Math.hypot(cover.running.vx, cover.running.vy) > 20,
  "cover runner has real speed so the brush renders");
assert.equal(scoreEnd(buildScene("end").stones).points, 2);
assert.equal(scoreEnd(buildScene("end").stones).team, 0);
assert.equal(scoreEnd(buildScene("final").stones).team, 1);

// AI planning stays responsive in a crowded house.
const stones = Array.from({length:14},(_,i)=>makeStone(i%2,820+i*12,320+i*7));
const t = Date.now();
planDelivery({stones, thrown:14, hammer:1}, Math.random);
assert.ok(Date.now() - t < 900, "AI planning must not stall the tab");
console.log("all sim checks passed");
