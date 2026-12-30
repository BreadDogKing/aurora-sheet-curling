// Aurora Sheet: rink geometry, teams and tuning in one place.
export const VIEW = { width: 1280, height: 720 };
// Sheet right edge x=1080; house back edge (1255+136=1391) is the back line,
// leaving a visible buffer of ice behind the house, as on a real sheet.
export const SHEET = { x: 60, y: 118, width: 1420, height: 520 };
export const HOUSE = { x: 1255, y: 378, radii: [136, 98, 58, 24] };
export const HACK = { x: 150, y: 378 };
export const HOG_LINE_X = 920;   // far hog line, in front of the house
export const BACK_LINE_X = 1391; // tangent to the 12-foot ring's back edge
export const STONE_RADIUS = 17;
export const STONES_PER_END = 8;
export const ENDS_IN_MATCH = 4;
export const ICE_FRICTION = 58;          // px/s^2, pebbled ice
export const CURL_ACCEL = 20;            // lateral px/s^2 from rotation
// Real sweeping melts the pebble: the stone runs farther and holds a
// straighter line (less curl). Stop sweeping and it bites and bends.
export const SWEEP_CURL_MULT = 0.35;
export const SWEEP_FRICTION_CUT = 0.72;
// Directional sweeping: brushing one side of the path melts that side more,
// so the stone drifts gently toward the brushed side (small vs curl).
export const SWEEP_SIDE_ACCEL = 7; // lateral px/s^2 toward swept side
export const RESTITUTION = 0.92;         // stone-on-stone bounce
export const POWER_MIN = 200;            // stops short of the hog line
export const POWER_MAX = 520;            // peel weight, through the house
export const TEAMS = [
  // Icy frost teams: AURORA aurora-teal vs EMBER icy violet-blue (no red).
  { id: "aurora", name: "AURORA", color: "#059669", dark: "#065F46", light: "#99F6E4" },
  { id: "ember", name: "EMBER", color: "#7C3AED", dark: "#4C1D95", light: "#DDD6FE" },
];
// Weight names by release power, calibrated against simulateShot on empty ice:
// guard ~325 stops in front, button ~360, take-out ~410, peel 450+.
export function weightLabel(power) {
  if (power < 335) return "Guard";
  if (power < 352) return "Draw";
  if (power < 368) return "Button";
  if (power < 395) return "Hit & roll";
  if (power < 435) return "Take-out";
  return "Peel";
}
export const WEIGHT_LABELS = ["Guard", "Draw", "Button", "Hit & roll", "Take-out", "Peel"];
