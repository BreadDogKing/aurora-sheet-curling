// Headless checks: scoring, hog line, weight tuning, AI planning time.
import assert from "node:assert";
import { makeStone, scoreEnd, enforceHogLine, simulateShot } from "../game/src/physics.js";
import { planDelivery } from "../game/src/ai.js";

assert.equal(scoreEnd([makeStone(0,930,378),makeStone(0,950,378),makeStone(1,990,378)]).points, 2);
assert.equal(scoreEnd([makeStone(1,400,378)]).team, -1); // outside house: blank
assert.equal(enforceHogLine(makeStone(0,300,378)), true);
assert.equal(enforceHogLine(makeStone(0,340,378)), false);
// Weight window: guard < front house < button < through, all reachable.
const guard = simulateShot([], 0, 230, 1).end.x;
const button = simulateShot([], 0, 305, 1).end.x;
assert.ok(guard > 500 && guard < 700, `guard ${guard}`);
assert.ok(Math.abs(button - 930) < 60, `button ${button}`);
assert.equal(simulateShot([], 0, 380, 1).live, false); // peel weight exits
const stones = Array.from({length:14},(_,i)=>makeStone(i%2,850+i*12,320+i*7));
const t = Date.now();
planDelivery({stones, thrown:14}, Math.random);
assert.ok(Date.now() - t < 900, "AI planning must not stall the tab");
console.log("all sim checks passed");
