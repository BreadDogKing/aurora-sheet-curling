// Aurora Sheet: rink geometry, teams and tuning in one place.
export const VIEW = { width: 1280, height: 720 };
export const SHEET = { x: 70, y: 118, width: 1010, height: 520 };
export const HOUSE = { x: 930, y: 378, radii: [148, 106, 64, 26] };
export const HACK = { x: 150, y: 378 };
export const HOG_LINE_X = 330;
export const BACK_LINE_X = 1086;
export const STONE_RADIUS = 17;
export const STONES_PER_END = 8;
export const ENDS_IN_MATCH = 4;
export const ICE_FRICTION = 58;          // px/s^2, pebbled ice
export const CURL_ACCEL = 10;           // lateral px/s^2 from rotation
export const SWEEP_CURL_BOOST = 2.6;     // sweeping bends the line harder
export const SWEEP_FRICTION_CUT = 0.55;  // and lets the stone run longer
export const RESTITUTION = 0.92;         // stone-on-stone bounce
export const TEAMS = [
  { id: "aurora", name: "AURORA", color: "#19c2a6", dark: "#0b6e5d", light: "#b9fff2" },
  { id: "ember", name: "EMBER", color: "#f2604c", dark: "#93301f", light: "#ffd9d2" },
];
export const WEIGHT_LABELS = ["Guard", "Draw", "Button", "Hit & roll", "Take-out", "Peel"];
