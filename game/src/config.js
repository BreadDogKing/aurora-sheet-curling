// Aurora Sheet: 3300 px sheet, 4 Random Initial Ice Types + 3 Local Ice States,
// 4 Playable Teams with Sweeper Skills, 8-Stage Campaign & Coin Upgrades.
export const VIEW = { width: 1280, height: 720 };
export const SHEET = { x: 60, y: 118, width: 3300, height: 520 };
export const HOUSE = { x: 3160, y: 378, radii: [136, 98, 58, 24] };
export const HACK = { x: 200, y: 378 };
export const NEAR_HOG_LINE_X = 760;
export const HOG_LINE_X = 2620;
export const BACK_LINE_X = 3296;
export const HACK_CAM_X = 430;
export const HOUSE_CAM_X = 2964;

export const STONE_RADIUS = 17;
export const STONES_PER_END = 8;
export const DEFAULT_ENDS = 8;
export const ENDS_IN_MATCH = 8;

export const ICE_FRICTION = 164;
export const CURL_ACCEL = 16.5;
export const SWEEP_CURL_MULT = 0.44;
export const SWEEP_FRICTION_CUT = 0.89;
export const SWEEP_SIDE_ACCEL = 4.2;
export const RESTITUTION = 0.92;

export const FROST_CELL = 10;
export const FROST_COLS = Math.ceil(SHEET.width / FROST_CELL);
export const FROST_ROWS = Math.ceil(SHEET.height / FROST_CELL);
export const FROST_FRICTION_MULT = 0.81;
export const FROST_CURL_MULT = 0.38;
export const POWER_MIN = 780;
export const POWER_MAX = 1280;

const mkIce = (id, name, short, frictionMult, curlMult, tint, bot, desc, veins = 0) =>
  ({ id, name, short, frictionMult, curlMult, tint, bot, desc, veins });

export const ICE_TYPES = [
  mkIce("pebble", "ARENA PEBBLE", "PEBBLE", 1.00, 1.00, "#EEF9FE", "#DFF2FC", "Balanced drag & standard curl"),
  mkIce("glaze", "MIRROR GLAZE", "GLAZE", 0.89, 0.88, "#E6F7FF", "#CDECFD", "Fast glassy ice (-11% drag, carries deep)"),
  mkIce("swing", "HEAVY SWING", "SWING", 1.03, 1.36, "#EFF8FD", "#D7EEFB", "Deep frost bite (+36% curl arc)"),
  mkIce("drift", "POLAR DRIFT", "DRIFT", 0.97, 1.12, "#EBF6FE", "#D2E9FA", "Pre-etched polar frost veins on sheet", 2),
];

export const iceInfo = (state) => ICE_TYPES.find((t) => t.id === (state?.iceType || "pebble")) || ICE_TYPES[0];
export const rollIceType = (rng = Math.random) => ICE_TYPES[Math.floor(rng() * ICE_TYPES.length) % ICE_TYPES.length].id;

const mkSkill = (id, key, label, cost, phase, desc, sig = false) => ({ id, key, label, cost, phase, desc, sig });

export const SKILLS = [
  mkSkill("freeze", "1", "FREEZE", 35, "sliding", "Flash-brake sliding stone (3.6x drag)"),
  mkSkill("curl", "2", "CURL+", 40, "both", "+14% line sight + high-torque curl hook"),
  mkSkill("heavy", "3", "HAMMER", 50, "both", "1.95x heavy granite mass + wide frost"),
];

export const PLAYER_TEAMS = [
  {
    id: "aurora", name: "AURORA", short: "AUR", skip: "YOU", title: "Balanced Navigators",
    passiveDesc: "+6% aim sight · +10 start EN",
    color: "#0D9488", dark: "#0F766E", light: "#CCFBF1", glow: "#2DD4BF", hair: "#082F49",
    sightBonus: 0.06, energyBonus: 10, sweeperSlot: 1,
    sweeperSkill: mkSkill("eagle", "2", "EAGLE+", 35, "both", "+22% line sight + 1.72x precision curl", true),
  },
  {
    id: "glacier", name: "GLACIER", short: "GLA", skip: "YOU", title: "Storm Sweepers",
    passiveDesc: "+25% brush glide · +24% Q/E carve",
    color: "#0284C7", dark: "#0369A1", light: "#E0F2FE", glow: "#38BDF8", hair: "#F8FAFC",
    carveMult: 1.24, scrubRadius: 25, sweepDelta: 0.03, sweeperSlot: 0,
    sweeperSkill: mkSkill("turbo", "1", "TURBO", 35, "sliding", "Sweeper jet: 0.48x drag & 2.2x lateral steer", true),
  },
  {
    id: "valkyrie", name: "VALKYRIE", short: "VAL", skip: "YOU", title: "Granite Breakers",
    passiveDesc: "1.15x stone mass · +35% hit charge",
    color: "#D97706", dark: "#B45309", light: "#FEF3C7", glow: "#FBBF24", hair: "#78350F",
    baseMass: 1.15, hitChargeMult: 1.35, sweeperSlot: 2,
    sweeperSkill: mkSkill("quake", "3", "QUAKE", 45, "both", "2.25x mass + shockwave clears rival frost", true),
  },
  {
    id: "fjord", name: "FJORD", short: "FJO", skip: "YOU", title: "Curl & Pin Masters",
    passiveDesc: "+16% curl · +40% frost charge",
    color: "#059669", dark: "#047857", light: "#D1FAE5", glow: "#34D399", hair: "#1E293B",
    baseCurl: 1.16, frostChargeMult: 1.4, sweeperSlot: 0,
    sweeperSkill: mkSkill("deadpin", "1", "DEADPIN", 30, "sliding", "Sweeper reverse bite: 4.8x instant button lock", true),
  },
];

export const TEAMS = [
  PLAYER_TEAMS[0],
  { id: "ember", name: "EMBER", short: "EMB", skip: "P2", color: "#6366F1", dark: "#4338CA", light: "#E0E7FF", glow: "#818CF8", hair: "#1E1B4B" },
];

export function teamSkills(state) {
  const team = PLAYER_TEAMS[state?.teamIndex ?? 0] || PLAYER_TEAMS[0];
  return SKILLS.map((sk, idx) => (idx === team.sweeperSlot ? team.sweeperSkill : sk));
}

const C5 = [40, 75, 115, 160, 210];
export const UPGRADES = [
  { id: "sight", name: "Line Sight", cn: "位置预判", max: 5, costs: C5, desc: "+8% preview reach & steadier release / lv" },
  { id: "carve", name: "Sweep Carve", cn: "扫冰左右偏移", max: 5, costs: C5, desc: "+22% Q/E lateral steer & wider frost scrub" },
  { id: "brush", name: "Brush Glide", cn: "刷冰续航充能", max: 5, costs: C5, desc: "Longer Space sweep carry & +12% charge" },
  { id: "spirit", name: "Skip Tactics", cn: "战术默契赏金", max: 5, costs: [45, 80, 120, 170, 220], desc: "+8 starting EN & +10% match coin bounty" },
];

export function upgradeCost(id, level) {
  const u = UPGRADES.find((x) => x.id === id);
  return !u || level >= u.max ? null : u.costs[level];
}

export function playerMods(state) {
  const t = PLAYER_TEAMS[state?.teamIndex ?? 0] || PLAYER_TEAMS[0], u = state?.upgrades || {};
  const sight = u.sight || 0, carve = u.carve || 0, brush = u.brush || 0, spirit = u.spirit || 0;
  return {
    sightBonus: (t.sightBonus || 0) + sight * 0.08,
    wobbleMult: Math.max(0.2, 1 - sight * 0.16),
    carveMult: (t.carveMult || 1) * (1 + carve * 0.22),
    scrubRadius: (t.scrubRadius || 21) + carve * 1.5,
    sweepFriction: Math.max(0.70, SWEEP_FRICTION_CUT - (t.sweepDelta || 0) - brush * 0.025),
    baseMass: t.baseMass || 1,
    baseCurl: t.baseCurl || 1,
    startEnergy: Math.min(100, 45 + (t.energyBonus || 0) + spirit * 8),
    chargeMult: 1 + brush * 0.12,
    frostChargeMult: (t.frostChargeMult || 1) * (1 + brush * 0.10),
    hitChargeMult: (t.hitChargeMult || 1) * (1 + brush * 0.10),
    coinMult: 1 + spirit * 0.10,
  };
}

const mkRival = (index, id, name, short, title, tagline, skillName, skillKind, skillCost, color, dark, light, glow, hair, errorScale, crown = false) =>
  ({ id, index, name, short, title, tagline, skillName, skillKind, skillCost, color, dark, light, glow, hair, errorScale, crown });

export const RIVALS = [
  mkRival(0, "finn", "FINN", "FIN", "Rookie Guard", "Guards only · wide release wobble", "Frost Anchor", "freeze", 35, "#2563EB", "#1D4ED8", "#DBEAFE", "#60A5FA", "#D97706", 2.15),
  mkRival(1, "rosa", "ROSA", "ROS", "Heavy Hitter", "Relentless take-outs & board peels", "Meteor Hammer", "heavy", 50, "#E11D48", "#9F1239", "#FFE4E6", "#FB7185", "#4C0519", 1.05),
  mkRival(2, "kenji", "KENJI", "KEN", "Guard Master", "Dense FGZ walls & tucked draws", "Glacier Barrier", "barrier", 40, "#4F46E5", "#3730A3", "#E0E7FF", "#818CF8", "#0F172A", 0.65),
  mkRival(3, "vera", "VERA", "VER", "Grand Champion", "Rides frost trails · deadly hammer & steals", "Aurora Surge", "curl", 45, "#7C3AED", "#5B21B6", "#EDE9FE", "#A78BFA", "#F8FAFC", 0.32, true),
];

const mkStage = (id, name, rivalIndex, ends, bounty, hammer, desc, extraVeins = 0, preset = null) =>
  ({ id, name, rivalIndex, ends, bounty, hammer, desc, extraVeins, preset });

export const CAMPAIGN_STAGES = [
  mkStage(1, "1 · Polar Qualifier", 0, 2, 60, 0, "Random ice · 2-end sprint vs Finn"),
  mkStage(2, "2 · Crossing Veins", 0, 2, 75, 0, "Random ice + 3 natural frost highways", 3),
  mkStage(3, "3 · Granite Clash", 1, 2, 95, 0, "Random ice · weather Rosa's take-outs"),
  mkStage(4, "4 · Rosa's Ambush", 1, 3, 120, 1, "Mid-Boss · Rosa starts with stone + guard", 0, [[1, -24, 396], [1, -265, 378]]),
  mkStage(5, "5 · Guard Labyrinth", 2, 3, 140, 0, "Random ice · crack Kenji's FGZ defense"),
  mkStage(6, "6 · Triple Shield", 2, 3, 165, 0, "Hazard · break through 3 pre-placed guards", 0, [[1, -310, 378], [1, -270, 320], [1, -270, 436]]),
  mkStage(7, "7 · Steal Trial", 3, 3, 195, 1, "Semifinal · no hammer vs Vera on frost veins", 2),
  mkStage(8, "8 · Aurora Crown", 3, 4, 250, 1, "Grand Boss · 4-end championship vs Vera", 3, [[1, -285, 378]]),
];

export function teamInfo(state, teamIdx) {
  if (teamIdx === 0) return PLAYER_TEAMS[state?.teamIndex ?? 0] || PLAYER_TEAMS[0];
  const mode = state?.mode ?? "ai";
  return mode === "ai" || mode === "campaign" || mode === "puzzle"
    ? (RIVALS[state?.rivalIndex ?? 0] || RIVALS[0]) : TEAMS[1];
}

export const WEIGHT_LABELS = ["Guard", "Draw", "Button", "Hit & roll", "Take-out", "Peel"];
export const weightLabel = (p) => p < 948 ? "Guard" : p < 974 ? "Draw" : p < 1005 ? "Button" : p < 1075 ? "Hit & roll" : p < 1185 ? "Take-out" : "Peel";
