// Aurora Sheet: rink geometry, teams and tuning in one place.
export const VIEW = { width: 1280, height: 720 };
// Sheet right edge x=1080; house back edge (895+136=1031) is the back line,
// leaving a visible buffer of ice behind the house, as on a real sheet.
export const SHEET = { x: 60, y: 118, width: 1020, height: 520 };
export const HOUSE = { x: 895, y: 378, radii: [136, 98, 58, 24] };
export const HACK = { x: 150, y: 378 };
export const HOG_LINE_X = 560;   // far hog line, in front of the house
export const BACK_LINE_X = 1031; // tangent to the 12-foot ring's back edge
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
export const POWER_MIN = 165;            // stops short of the hog line
export const POWER_MAX = 430;            // peel weight, through the house
export const TEAMS = [
  { id: "aurora", name: "AURORA", color: "#19c2a6", dark: "#0b6e5d", light: "#b9fff2" },
  { id: "ember", name: "EMBER", color: "#f2604c", dark: "#93301f", light: "#ffd9d2" },
];
// Weight names by release power, calibrated against simulateShot on empty ice:
// guard ~240 stops in front, button ~295, take-out ~350, peel 390+.
export function weightLabel(power) {
  if (power < 255) return "Guard";
  if (power < 285) return "Draw";
  if (power < 312) return "Button";
  if (power < 340) return "Hit & roll";
  if (power < 378) return "Take-out";
  return "Peel";
}
export const WEIGHT_LABELS = ["Guard", "Draw", "Button", "Hit & roll", "Take-out", "Peel"];
