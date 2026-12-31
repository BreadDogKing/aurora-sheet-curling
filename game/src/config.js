// Rink geometry, 4 Random Ice Surfaces, 4 Playable Teams & Sweeper Skills, 8-Stage Campaign & Upgrades.
export const VIEW = { width: 1280, height: 720 };
export const SHEET = { x: 60, y: 118, width: 3300, height: 520 };
export const HOUSE = { x: 3160, y: 378, radii: [136, 98, 58, 24] };
export const HACK = { x: 200, y: 378 };
export const NEAR_HOG_LINE_X = 760, HOG_LINE_X = 2620, BACK_LINE_X = 3296;
export const HACK_CAM_X = 430, HOUSE_CAM_X = 2964;
export const STONE_RADIUS = 17, STONES_PER_END = 8, DEFAULT_ENDS = 8, ENDS_IN_MATCH = 8;
export const ICE_FRICTION = 164, CURL_ACCEL = 16.5, SWEEP_CURL_MULT = 0.44, SWEEP_FRICTION_CUT = 0.89, SWEEP_SIDE_ACCEL = 4.2, RESTITUTION = 0.92;
export const FROST_CELL = 10, FROST_COLS = Math.ceil(SHEET.width / FROST_CELL), FROST_ROWS = Math.ceil(SHEET.height / FROST_CELL);
export const FROST_FRICTION_MULT = 0.81, FROST_CURL_MULT = 0.38, POWER_MIN = 780, POWER_MAX = 1280;

const mkIce = (id, name, short, frictionMult, curlMult, tint, bot, desc, veins = 0) => ({ id, name, short, frictionMult, curlMult, tint, bot, desc, veins });
export const ICE_TYPES = [
  mkIce("pebble", "ARENA PEBBLE", "PEBBLE", 1, 1, "#EEF9FE", "#DFF2FC", "Balanced drag & standard curl"),
  mkIce("glaze", "MIRROR GLAZE", "GLAZE", 0.89, 0.88, "#E6F7FF", "#CDECFD", "Fast glassy ice (-11% drag, carries deep)"),
  mkIce("swing", "HEAVY SWING", "SWING", 1.03, 1.36, "#EFF8FD", "#D7EEFB", "Deep frost bite (+36% curl arc)"),
  mkIce("drift", "POLAR DRIFT", "DRIFT", 0.97, 1.12, "#EBF6FE", "#D2E9FA", "Pre-etched polar frost veins on sheet", 2),
];
export const iceInfo = (s) => ICE_TYPES.find((t) => t.id === (s?.iceType || "pebble")) || ICE_TYPES[0];
export const rollIceType = (rng = Math.random) => ICE_TYPES[Math.floor(rng() * ICE_TYPES.length) % ICE_TYPES.length].id;

const mkSkill = (id, key, label, cost, phase, desc, sig = false) => ({ id, key, label, cost, phase, desc, sig });
export const SKILLS = [
  mkSkill("freeze", "1", "FREEZE", 35, "sliding", "Flash-brake sliding stone (3.6x drag)"),
  mkSkill("curl", "2", "CURL+", 40, "both", "+14% line sight + high-torque curl hook"),
  mkSkill("heavy", "3", "HAMMER", 50, "both", "1.95x heavy granite mass + wide frost"),
];

const mkClub = (id, name, short, title, passiveDesc, color, dark, light, glow, hair, sweeperSlot, sweeperSkill, extra) =>
  ({ id, name, short, skip: "YOU", title, passiveDesc, color, dark, light, glow, hair, sweeperSlot, sweeperSkill, ...extra });

export const PLAYER_TEAMS = [
  mkClub("aurora", "AURORA", "AUR", "Balanced Navigators", "+6% aim sight · +10 start EN", "#0D9488", "#0F766E", "#CCFBF1", "#2DD4BF", "#082F49", 1,
    mkSkill("eagle", "2", "EAGLE+", 35, "both", "+22% line sight + 1.72x precision curl", true), { sightBonus: 0.06, energyBonus: 10 }),
  mkClub("glacier", "GLACIER", "GLA", "Storm Sweepers", "+25% brush glide · +24% Q/E carve", "#0284C7", "#0369A1", "#E0F2FE", "#38BDF8", "#F8FAFC", 0,
    mkSkill("turbo", "1", "TURBO", 35, "sliding", "Sweeper jet: 0.48x drag & 2.2x lateral steer", true), { carveMult: 1.24, scrubRadius: 25, sweepDelta: 0.03 }),
  mkClub("valkyrie", "VALKYRIE", "VAL", "Granite Breakers", "1.15x stone mass · +35% hit charge", "#D97706", "#B45309", "#FEF3C7", "#FBBF24", "#78350F", 2,
    mkSkill("quake", "3", "QUAKE", 45, "both", "2.25x mass + shockwave clears rival frost", true), { baseMass: 1.15, hitChargeMult: 1.35 }),
  mkClub("fjord", "FJORD", "FJO", "Curl & Pin Masters", "+16% curl · +40% frost charge", "#059669", "#047857", "#D1FAE5", "#34D399", "#1E293B", 0,
    mkSkill("deadpin", "1", "DEADPIN", 30, "sliding", "Sweeper reverse bite: 4.8x instant button lock", true), { baseCurl: 1.16, frostChargeMult: 1.4 }),
];
export const TEAMS = [PLAYER_TEAMS[0], { id: "ember", name: "EMBER", short: "EMB", skip: "P2", color: "#6366F1", dark: "#4338CA", light: "#E0E7FF", glow: "#818CF8", hair: "#1E1B4B" }];
export const teamSkills = (s) => { const t = PLAYER_TEAMS[s?.teamIndex ?? 0] || PLAYER_TEAMS[0]; return SKILLS.map((sk, i) => (i === t.sweeperSlot ? t.sweeperSkill : sk)); };

const C5 = [40, 75, 115, 160, 210], mkUp = (id, name, cn, costs, desc) => ({ id, name, cn, max: 5, costs, desc });
export const UPGRADES = [
  mkUp("sight", "Line Sight", "位置预判", C5, "+8% preview reach & steadier release / lv"),
  mkUp("carve", "Sweep Carve", "扫冰左右偏移", C5, "+22% Q/E lateral steer & wider frost scrub"),
  mkUp("brush", "Brush Glide", "刷冰续航充能", C5, "Longer Space sweep carry & +12% charge"),
  mkUp("spirit", "Skip Tactics", "战术默契赏金", [45, 80, 120, 170, 220], "+8 starting EN & +10% match coin bounty"),
];
export const upgradeCost = (id, lv) => { const u = UPGRADES.find((x) => x.id === id); return !u || lv >= u.max ? null : u.costs[lv]; };

export function playerMods(s) {
  const t = PLAYER_TEAMS[s?.teamIndex ?? 0] || PLAYER_TEAMS[0], u = s?.upgrades || {};
  const si = u.sight || 0, ca = u.carve || 0, br = u.brush || 0, sp = u.spirit || 0;
  return {
    sightBonus: (t.sightBonus || 0) + si * 0.08, wobbleMult: Math.max(0.2, 1 - si * 0.16),
    carveMult: (t.carveMult || 1) * (1 + ca * 0.22), scrubRadius: (t.scrubRadius || 21) + ca * 1.5,
    sweepFriction: Math.max(0.7, SWEEP_FRICTION_CUT - (t.sweepDelta || 0) - br * 0.025),
    baseMass: t.baseMass || 1, baseCurl: t.baseCurl || 1, startEnergy: Math.min(100, 45 + (t.energyBonus || 0) + sp * 8),
    chargeMult: 1 + br * 0.12, frostChargeMult: (t.frostChargeMult || 1) * (1 + br * 0.1),
    hitChargeMult: (t.hitChargeMult || 1) * (1 + br * 0.1), coinMult: 1 + sp * 0.1,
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

const mkStage = (id, name, rivalIndex, ends, bounty, hammer, desc, extraVeins = 0, preset = null) => ({ id, name, rivalIndex, ends, bounty, hammer, desc, extraVeins, preset });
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

export const teamInfo = (s, i) => i === 0 ? (PLAYER_TEAMS[s?.teamIndex ?? 0] || PLAYER_TEAMS[0])
  : ["ai", "campaign", "puzzle", "doubles"].includes(s?.mode ?? "ai") ? (RIVALS[s?.rivalIndex ?? 0] || RIVALS[0]) : TEAMS[1];
export const WEIGHT_LABELS = ["Guard", "Draw", "Button", "Hit & roll", "Take-out", "Peel"];
export const weightLabel = (p) => p < 948 ? "Guard" : p < 974 ? "Draw" : p < 1005 ? "Button" : p < 1075 ? "Hit & roll" : p < 1185 ? "Take-out" : "Peel";
