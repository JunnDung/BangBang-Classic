'use strict';

/**
 * Authoritative PVE Stage, Script, Gate, Hostage, Switch, Hazard, Timed-Bomb,
 * Escort, Patrol, & Cosmic Secret Realm Engine for Bang Bang.
 *
 * Implements the official Bang Bang map script protocol across tag 2 (static NPC
 * deathScripts), tag 8 (trigger zones), tag 9 (npcCreateRules + patrol graph),
 * tag 10 (wave scripts), and tag 11 (timed bombs, mines, airstrikes):
 *   type 1  : Show/activate static NPC marker (paramA = nInstanceId)
 *   type 2  : Remove/hide static NPC marker (paramA = nInstanceId)
 *   type 3  : Disable trigger zone (paramA = zone.nId)
 *   type 4  : Open/remove static gate/door/obstacle/marker (paramA = nInstanceId)
 *   type 5  : Stop spawn point (paramA = createPointId) & retire its immortal hazards
 *   type 6  : Play scene dialog / talk (paramA = talkId -> 1580 NotifySceneTalk)
 *   type 7  : Activate manual/triggered spawn rules at createPointId (paramA)
 *   type 11 : Show objective dialog/tip (paramA = dialogId -> 1580 NotifySceneTalk)
 */

const skillEngine = require('./skill_engine');

const AI_NPC_MASK = (5 << 26) >>> 0;

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

function safeInt16(v) {
  const n = Math.round(Number(v) || 0);
  return Math.max(-32768, Math.min(32767, n));
}

/**
 * Map Hard-mode AI NPC template IDs back to their canonical Normal template IDs
 * so all template classification sets apply identically to both Normal & Hard PVE.
 */
function canonicalTplId(tplId) {
  const t = Number(tplId) || 0;
  if (t >= 3210000 && t <= 3269999) return t - 100000;
  if (t >= 4600 && t <= 4699) return t - 2000;
  if (t >= 3200 && t <= 4499) return t - 3000;
  return t;
}

// Non-spawnable server-side story/trigger markers (never spawn as enemies!)
const MARKER_TPLS = new Set([
  0, 255, 416, 440, 578, 1416, 1440, 2613, 3110113,
  5100, 5101, 5102, 5103, 5104, 7000, 7002, 7009, 7010,
  2310117, 3260217, 3260218,
]);

// Rescue hostages (friendly camp=1, damageImmune, rescued on proximity or extraction!)
const HOSTAGE_TPLS = new Set([265, 266, 353, 409, 522, 527, 717, 1353, 1409]);

// Friendly allied helper NPCs (camp=1, fight enemy PVE mobs!)
const HELPER_TPLS = new Set([261, 263, 264, 577, 1432, 3160203]);

// Friendly escort vehicles (advance with player to destination)
const ESCORT_TPLS = new Set([3140212]);

// AI-NPC laser doors removed by proximity switches
const AI_DOOR_TPLS = new Set([414, 415, 1414]);

// Immortal fixed directional laser / emitter traps
const LASER_DIRS = {
  342: [0, -360],
  517: [0, -360],
  518: [0, 360],
  519: [-360, 0],
  520: [360, 0],
  524: [0, 360],
  525: [-360, 0],
  526: [360, 0],
  612: [-360, 0],
  613: [360, 0],
  719: [-360, 0],
  720: [360, 0],
  721: [0, -300],
  1350: [-360, 0],
  1351: [360, 0],
  2612: [300, 0],
  2673: [0, -360],
  3110112: [0, 300],
  3130210: [-360, 0],
  3130211: [360, 0],
  3150209: [-360, 0],
  3150210: [360, 0],
  3160113: [0, -360],
  3160115: [-360, 0],
  3160116: [360, 0],
};

// Immortal patrolling saw / racer hazards (contact damage, never block completion)
const SAW_TPLS = new Set([567, 601, 718, 2676, 3130108, 3160112]);

// Flying & naval enemies (can traverse over water/pits/obstacles)
const FLYING_TPLS = new Set([
  227, 260, 311, 312, 313, 413, 436, 626, 633, 716, 729, 1121, 1331, 1436, 2609, 2610, 2635,
  3150103, 3150109, 3150203, 3150310, 3160104, 3160111, 3160202,
]);

// Stationary combat turrets (don't walk)
const STATIONARY_TPLS = new Set([224, 410, 411, 419, 420, 605, 610, 632]);

// Suicide bomber templates / skills
const SUICIDE_TPLS = new Set([502, 552, 1354, 2310105]);
const SUICIDE_SKILLS = new Set([1000034, 1000062]);

// Script-controlled static gate/door/blocker templates (protected from accidental gunfire when targeted by type=4)
const PVE_SCRIPT_GATE_TPLS = new Set([
  4001, 4002, 4006, 4313, 4315, 5005, 5014, 5015, 5016, 5017,
]);

// Canonical staged wave order for multi-stage PVE maps (applies to Hard aliases via baseMapId too)
const STAGED_WAVES = {
  203: [1, 2, 3],
  204: [1, 2, 3, 5, 6, 7, 8],
  205: [1, 3, 4, 5],
  206: [1, 2, 3, 4, 5],
  401: [1, 2, 3, 4, 5],
  402: [1, 2, 3, 4, 5],
  403: [1, 2, 3, 4],
  404: [1, 2, 3, 4, 5, 6],
  405: [1, 2, 3, 4, 5],
  406: [1, 2, 3, 4],
  501: [1, 2, 3, 4, 5, 6],
  502: [1, 2, 3, 4, 5, 6, 7],
  503: [1, 2, 3, 4, 5, 6],
  506: [1, 2, 3],
  601: [1, 2, 3, 4, 5],
  602: [1, 2],
  603: [1, 2, 3, 4, 5],
  701: [1, 2, 3, 4, 5],
  702: [1, 2, 3, 4],
  703: [1, 2],
  13101: [1, 2, 3, 4, 5, 6, 7, 8, 9],
  14101: [1, 2, 3, 4, 5, 6, 7, 8, 9],
  23101: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10],
  24101: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10],
  33101: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10],
  34101: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10],
};

// Boss / Target kill goals (canonical mapId -> { canonicalTplId: requiredKills })
const BOSS_GOALS = {
  201: { 1120: 1 },
  211: { 614: 1 },
  212: { 625: 1 },
  213: { 633: 2 },
  401: { 413: 1 },
  403: { 422: 1 },
  405: { 1437: 2 },
  406: { 1430: 1 },
  301: { 322: 4 },
  302: { 346: 4 },
  303: { 347: 1, 359: 1 },
  304: { 1331: 1 },
  306: { 1332: 1 },
  503: { 515: 1 },
  506: { 566: 1 },
  602: { 710: 1 },
  603: { 715: 1 },
  702: { 2641: 1 },
  30101: { 3110108: 1 },
  30102: { 3110211: 1 },
  30103: { 3110312: 1 },
  31201: { 3120106: 1 },
  31202: { 3120209: 1 },
  31203: { 3120309: 1 },
  31302: { 3130209: 1 },
  31303: { 3130313: 1 },
  31401: { 3140111: 1 },
  31402: { 3140209: 1 },
  31403: { 3140314: 1 },
  31501: { 3150109: 1 },
  31502: { 3150208: 1 },
  31503: { 3150314: 1 },
  31601: { 3160111: 1 },
  31602: { 3160211: 1 },
};

// Proximity door switches (canonicalMapId -> { switchPointId: doorPointId })
const AI_DOOR_SWITCHES = {
  402: { 67: 3 },
  403: { 63: 2, 62: 3, 61: 4, 68: 65 },
};

// Approved narrow bridge crossings where map geometry has a 24px terrain gap
const CROSSINGS = {
  501: [[588, 1548], [540, 1500]],
  502: [[1116, 900], [1092, 828]],
  603: [[1188, 2916], [996, 2892]],
  30101: [[1140, 276], [1260, 228]],
  31302: [[348, 324], [468, 324]],
};

// Escort vehicle arrival targets
const ESCORT_ENDS = {
  '31402:901': [1898, 1395],
  '31402:902': [1088, 505],
};

// Final zone trigger for chapter 2 dungeon maps (activates wave 1 boss encounter)
const FINAL_STAGE_ZONES = {
  211: 6,
  212: 1,
  213: 3,
};

// Unactivated dead-code rules in original maps (never referenced by any surviving script)
const SKIP_DEAD_RULES = new Set([
  '502:33',
  '503:15',
  '601:53',
  '703:105',
]);

// Timed-bomb brick puzzle groups (canonicalMapId -> [{ propId, pos, bricks }])
const BOMB_PUZZLES = {
  211: [{ source: 4, pos: [708, 1356], bricks: [349, 350, 352, 353] }],
  212: [
    { source: 3, pos: [1020, 1044], bricks: [308, 309, 310, 311] },
    { source: 4, pos: [852, 2268], bricks: [324, 325, 326, 327] },
  ],
  301: [
    { source: 1, pos: [564, 660], bricks: [158, 159, 160, 161, 162, 163] },
    { source: 2, pos: [372, 2076], bricks: [110, 111, 112, 113, 166, 167] },
  ],
  302: [
    { source: 1, pos: [972, 3516], bricks: [20, 21] },
    { source: 18, pos: [804, 1980], bricks: [117, 118, 119, 120, 121, 122, 131, 132] },
    { source: 19, pos: [804, 1692], bricks: [144, 145, 146, 147, 148, 149, 150, 151, 152, 153, 154, 155, 156, 157, 158, 159, 160, 161, 162] },
    { source: 20, pos: [804, 1332], bricks: [177, 178, 179, 180, 181, 182, 183, 184, 185, 186, 187, 188, 189, 198, 199, 209], radius: 144 },
    { source: 64, pos: [852, 684], bricks: [351, 352, 353, 354] },
  ],
  303: [{ source: 5, pos: [420, 1764], bricks: [87, 88, 89, 90] }],
  304: [
    { source: 23, pos: [468, 2076], bricks: [139, 140, 141, 142, 143] },
    { source: 24, pos: [828, 1260], bricks: [150, 151] },
  ],
  305: [{ source: 15, pos: [852, 1740], bricks: [14, 15, 16, 17] }],
  306: [
    { source: 21, pos: [852, 3132], bricks: [109, 110, 113, 114] },
    { source: 22, pos: [516, 2196], bricks: [46, 47] },
  ],
  703: [
    { source: 1, pos: [1788, 1932], bricks: [100, 101, 102, 103, 104, 105] },
    { source: 2, pos: [1788, 2364], bricks: [93, 94, 95, 96, 97, 98] },
  ],
};

function getLaserDir(tplId, tplData) {
  const c = canonicalTplId(tplId);
  if (LASER_DIRS[c]) return LASER_DIRS[c];
  const ai = String((tplData && tplData.stats && tplData.stats.aiScript) || '');
  if (ai === 'fire_west') return [-360, 0];
  if (ai === 'fire_east') return [360, 0];
  if (ai === 'fire_north') return [0, -360];
  if (ai === 'fire_south') return [0, 360];
  return null;
}

function classifyTemplate(tplId, tplData, ruleCamp) {
  const c = canonicalTplId(tplId);
  const st = (tplData && tplData.stats) || {};
  const isMarker = MARKER_TPLS.has(c);
  const isHostage = HOSTAGE_TPLS.has(c);
  const isAiDoor = AI_DOOR_TPLS.has(c);
  const laserDir = getLaserDir(tplId, tplData);
  const isLaser = Boolean(laserDir);
  const isSaw = SAW_TPLS.has(c);
  const isEscort = ESCORT_TPLS.has(c);
  const isHelper = HELPER_TPLS.has(c) || (Number(ruleCamp) === 1 && !isHostage && !isMarker);
  const isFlying = FLYING_TPLS.has(c);
  const isStationary = STATIONARY_TPLS.has(c) || isLaser || isAiDoor || (isHostage && c !== 266 && c !== 527);
  const isSuicideBomber = SUICIDE_TPLS.has(c) || SUICIDE_SKILLS.has(Number(st.skillId || 0));
  const isPveHazard = isLaser || isSaw;
  // Any unknown template with hp <= 1 that isn't a known combat mob is non-objective
  const lowHpDecor = Number(st.hp || 0) > 0 && Number(st.hp) <= 1 && !isHostage && !isHelper && !isEscort;
  const isNonObjective = isMarker || isHostage || isAiDoor || isPveHazard || isHelper || isEscort || lowHpDecor;
  return {
    canonical: c,
    isMarker,
    isHostage,
    isAiDoor,
    isLaser,
    laserDir,
    isSaw,
    isPveHazard,
    isEscort,
    isHelper,
    isFlying,
    isStationary,
    isSuicideBomber,
    isNonObjective,
    damageImmune: isHostage || isAiDoor || isPveHazard || lowHpDecor,
  };
}

/**
 * Collect all static NPC instanceIds removed by type===4 scripts on this map.
 */
function collectScriptGateInstances(map) {
  const ids = new Set();
  const addFrom = (scripts) => {
    if (!Array.isArray(scripts)) return;
    for (const sc of scripts) {
      if (Number(sc && sc.type) === 4 && Number(sc.paramA) > 0) {
        ids.add(Number(sc.paramA));
      }
    }
  };
  for (const z of map.zones || []) addFrom(z.scripts);
  for (const w of map.waves || []) addFrom(w.scripts);
  for (const n of map.staticNpcs || []) addFrom(n.deathScripts);
  return ids;
}

/**
 * Compute walkable cells BFS-reachable from Camp 1 spawn (used for Cosmic floor
 * safe wave placement so Cosmic arenas NEVER spawn enemies behind walls).
 */
function computeReachableCells(battle) {
  const sp = (battle.map.spawnPoints && battle.map.spawnPoints.camp1 && battle.map.spawnPoints.camp1[0]) || {
    x: Math.round(battle.map.width / 2),
    y: Math.round(battle.map.height / 2),
  };
  const cols = battle._gridCols;
  const rows = battle._gridRows;
  const visited = new Uint8Array(cols * rows);
  const start = battle._findClearSpawnNear(sp.x, sp.y, 0);
  const sc = clamp(Math.floor(start.x / 24), 1, cols - 2);
  const sr = clamp(Math.floor(start.y / 24), 1, rows - 2);
  const q = [sr * cols + sc];
  visited[sr * cols + sc] = 1;
  const reachable = [];
  let head = 0;
  const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  while (head < q.length) {
    const key = q[head++];
    const r = Math.floor(key / cols);
    const c = key % cols;
    const wx = c * 24 + 12;
    const wy = r * 24 + 12;
    if ((r & 1) === 0 && (c & 1) === 0) reachable.push({ x: wx, y: wy });
    for (let i = 0; i < 4; i++) {
      const nc = c + dirs[i][0];
      const nr = r + dirs[i][1];
      if (nc < 2 || nr < 2 || nc >= cols - 2 || nr >= rows - 2) continue;
      const nKey = nr * cols + nc;
      if (visited[nKey]) continue;
      if (!battle.canTankStandStatic(nc * 24 + 12, nr * 24 + 12)) continue;
      visited[nKey] = 1;
      q.push(nKey);
    }
  }
  return reachable;
}

/**
 * Resolve an enemy spawn position that is NEVER trapped inside a live 5019
 * factory or solid wall pocket, while staying inside the same chamber.
 */
function findSafePveSpawn(battle, rawX, rawY, idx, isFlying = false) {
  const x = Math.round(clamp(Number(rawX) || battle.map.width * 0.5, 48, battle.map.width - 48));
  const y = Math.round(clamp(Number(rawY) || battle.map.height * 0.5, 48, battle.map.height - 48));
  if (isFlying) return { x, y };

  const offsets = [
    [0, 0], [48, 0], [-48, 0], [0, 48], [0, -48],
    [48, 48], [-48, 48], [48, -48], [-48, -48],
    [72, 0], [-72, 0], [0, 72], [0, -72],
    [96, 0], [-96, 0], [0, 96], [0, -96],
    [72, 72], [-72, 72], [72, -72], [-72, -72],
    [120, 0], [-120, 0], [0, 120], [0, -120],
  ];
  const startOffset = idx % 5;
  for (let pass = 0; pass < 2; pass++) {
    for (let k = 0; k < offsets.length; k++) {
      const [ox, oy] = offsets[(k + startOffset) % offsets.length];
      const cx = Math.round(clamp(x + ox, 48, battle.map.width - 48));
      const cy = Math.round(clamp(y + oy, 48, battle.map.height - 48));
      if (!battle.canTankStandStatic(cx, cy)) continue;
      // Verify at least one cardinal 24px step is legal (not stuck in a 1-cell wall pocket!)
      const hasExit =
        battle.canTankStandStatic(cx + 24, cy) ||
        battle.canTankStandStatic(cx - 24, cy) ||
        battle.canTankStandStatic(cx, cy + 24) ||
        battle.canTankStandStatic(cx, cy - 24);
      if (!hasExit) continue;
      if (pass === 0 && (ox !== 0 || oy !== 0) && typeof battle.hasWallBetween === 'function') {
        if (battle.hasWallBetween(x, y, cx, cy)) continue;
      }
      return { x: cx, y: cy };
    }
  }
  return battle._findClearSpawnNear(x, y, idx);
}

/**
 * Build patrol graph lookup for tag-9 findPathLogic + paths.
 */
function buildPatrolGraph(map) {
  const edges = new Map(); // "a:b" -> points[]
  for (const p of map.paths || []) {
    const pts = Array.isArray(p.points) ? p.points : [];
    const a = Number(p.beginId || p.beginPointId || (p.ends && p.ends[0]) || 0);
    const b = Number(p.endId || p.endPointId || (p.ends && p.ends[1]) || 0);
    if (a > 0 && b > 0 && pts.length > 0) {
      const norm = pts.map((pt) => (Array.isArray(pt) ? [Number(pt[0]), Number(pt[1])] : [Number(pt.x || 0), Number(pt.y || 0)]));
      edges.set(`${a}:${b}`, norm);
      edges.set(`${b}:${a}`, norm.slice().reverse());
    }
  }
  const logics = new Map(); // logicId -> Map(pointId -> nextPointIds[])
  for (const lg of map.findPathLogic || []) {
    const lid = Number(lg.logicId || lg.id || 0);
    const adj = new Map();
    for (const rel of lg.pointRelations || lg.points || []) {
      const pid = Number(rel.pointId || rel.id || 0);
      const next = Array.isArray(rel.nextPointIds || rel.next)
        ? (rel.nextPointIds || rel.next).map(Number).filter((x) => x > 0)
        : [];
      if (pid > 0) adj.set(pid, next);
    }
    if (lid > 0) logics.set(lid, adj);
  }
  return { edges, logics };
}

function getNextPatrolWaypoint(battle, npc) {
  const st = battle.pveState;
  if (!st || !st.patrolGraph) return null;
  if (!Array.isArray(npc.routeQueue)) npc.routeQueue = [];

  // Advance through queued edge points
  while (npc.routeQueue.length > 0) {
    const wp = npc.routeQueue[0];
    if (Math.hypot(wp[0] - npc.x, wp[1] - npc.y) <= 28) {
      npc.routeQueue.shift();
    } else {
      return wp;
    }
  }

  const adj = st.patrolGraph.logics.get(Number(npc.patrolLogicId || 1));
  const curPt = Number(npc.routePoint || 0);
  if (!adj || !curPt) return null;
  const nextList = adj.get(curPt);
  if (!nextList || nextList.length === 0) return null;

  const choices = nextList.filter((id) => id !== npc.routePrev);
  const pool = choices.length > 0 ? choices : nextList;
  const nextPt = pool[Math.floor(Math.random() * pool.length)];
  const edgePts = st.patrolGraph.edges.get(`${curPt}:${nextPt}`);
  npc.routePrev = curPt;
  npc.routePoint = nextPt;
  if (!edgePts || edgePts.length === 0) return null;

  for (const pt of edgePts) {
    if (npc.isFlying || battle.canTankStandStatic(pt[0], pt[1])) {
      npc.routeQueue.push(pt);
    }
  }
  return npc.routeQueue.length > 0 ? npc.routeQueue[0] : null;
}

/**
 * Initialize PVE state on BattleSession construction.
 */
function init(battle) {
  const map = battle.map;
  const canonId = Number(map.baseMapId || map.id);
  const isCosmic = battle.cosmicFloor > 0;

  // Build normalized tag-9 createRules with stable index
  const rules = (Array.isArray(map.createRules) ? map.createRules : []).map((r, idx) => ({
    index: idx,
    waveIndex: Number(r.waveIndex || 0),
    createPointId: Number(r.createPointId || 0),
    camp: Number(r.camp || 0),
    beginSecond: Number(r.beginSecond || 0),
    intervalSecond: Math.max(1, Number(r.intervalSecond || 1)),
    reliveCount: Number(r.reliveCount || 0),
    findPathLogicId: Number(r.findPathLogicId || 1),
    posX: Math.round(Number(r.posX || map.width * 0.5)),
    posY: Math.round(Number(r.posY || map.height * 0.5)),
    npcIds: Array.isArray(r.npcIds) ? r.npcIds.map(Number).filter((id) => id > 0) : [],
  }));

  // Build tag-8 zones directly from authoritative map.zones (with exact scripts!)
  const zones = (Array.isArray(map.zones) ? map.zones : []).map((z, idx) => {
    let x1 = Number(z.x1 !== undefined ? z.x1 : z.beginX || 0);
    let y1 = Number(z.y1 !== undefined ? z.y1 : z.beginY || 0);
    let x2 = Number(z.x2 !== undefined ? z.x2 : x1 + Number(z.width || 0));
    let y2 = Number(z.y2 !== undefined ? z.y2 : y1 + Number(z.height || 0));
    const zid = z.id !== undefined ? Number(z.id) : z.nId !== undefined ? Number(z.nId) : idx;
    // Map 30101/31101 authored switches sit slightly on/behind their closed gates
    if (canonId === 30101 && zid === 1) {
      x1 -= 24;
      x2 += 24;
    } else if (canonId === 30101 && zid === 6) {
      x2 += 144;
    }
    return {
      index: idx,
      id: zid,
      x1,
      y1,
      x2,
      y2,
      centerX: Math.round((x1 + x2) / 2),
      centerY: Math.round((y1 + y2) / 2),
      scripts: Array.isArray(z.scripts) ? z.scripts : [],
    };
  });

  // Build tag-10 wave scripts indexed by waveIndex
  const waveScripts = new Map();
  for (const w of Array.isArray(map.waves) ? map.waves : []) {
    const wi = Number(w.waveIndex || 0);
    if (!waveScripts.has(wi)) waveScripts.set(wi, []);
    if (Array.isArray(w.scripts)) waveScripts.get(wi).push(...w.scripts);
  }

  // Determine mode: Cosmic gauntlet vs Map 201 special ambush vs Staged-wave vs Dungeon exploration
  const positiveWaves = Array.from(
    new Set(
      rules
        .filter((r) => r.waveIndex > 0 && r.camp !== 1 && r.npcIds.some((id) => !MARKER_TPLS.has(canonicalTplId(id))))
        .map((r) => r.waveIndex)
    )
  ).sort((a, b) => a - b);

  let stages = [];
  let isStaged = false;
  if (!isCosmic) {
    if (canonId === 201) {
      stages = [1, 2]; // ambush -> boss wave
      isStaged = true;
    } else if (STAGED_WAVES[canonId]) {
      stages = STAGED_WAVES[canonId].slice();
      isStaged = true;
    } else if (positiveWaves.length >= 2 && !FINAL_STAGE_ZONES[canonId]) {
      stages = positiveWaves;
      isStaged = true;
    }
  }

  const bossGoals = !isCosmic && BOSS_GOALS[canonId] ? { ...BOSS_GOALS[canonId] } : null;

  // Build tag-11 props (timed bombs 800/810, mines 700/710, airstrikes 600/610)
  const rawProps = Array.isArray(map.props) ? map.props : [];
  const hazards = [];
  if (!isCosmic) {
    for (const p of rawProps) {
      const rawPid = Number(p.propId || 0);
      const normPid = rawPid === 810 ? 800 : rawPid === 710 ? 700 : rawPid === 610 ? 600 : rawPid;
      if (normPid !== 600 && normPid !== 700 && normPid !== 800) continue;
      hazards.push({
        source: Number(p.nId || 0),
        template: normPid,
        camp: Number(p.iCamp || 0),
        x: Math.round(Number(p.iCenterX || 0)),
        y: Math.round(Number(p.iCenterY || 0)),
        active: false,
        done: false,
        endAt: 0,
        visualId: 0,
      });
    }
  }

  battle.pveState = {
    canonId,
    isCosmic,
    isStaged,
    stages,
    stageIdx: -1,
    stage: 0,
    started: false,
    rules,
    zones,
    waveScripts,
    patrolGraph: buildPatrolGraph(map),
    activeRules: new Set(),
    stoppedRules: new Set(),
    ruleKills: new Map(),
    pendingSpawns: [],
    zoneDoneIdx: new Set(),
    zoneDoneId: new Set(),
    disabledZones: new Set(),
    openAiDoors: new Set(),
    rescuedRules: new Set(),
    rescuedCount: 0,
    claimedGuns: new Set(),
    escortDone: new Set(),
    deferredBossRules: new Set(),
    bossGoals,
    bossKills: {},
    bridgeTriggered: false,
    alliesCalled: false,
    laserDisabled: false,
    crossingLatched: false,
    hazards,
    ambush201Done: false,
    boss201Done: false,
    totalWavesDisplay: isCosmic ? 3 : isStaged ? stages.length : 1,
  };

  // Populate battle.pveWaves for Cosmic Secret Realm OR fallback synthetic maps with 0 rules
  battle.pveWaves = [];
  if (isCosmic || rules.length === 0) {
    _buildCosmicOrFallbackWaves(battle, rules);
  }
}

function _buildCosmicOrFallbackWaves(battle, rules) {
  const script = battle.pveScript;
  const primaryBossId = Number((script && script.primaryBossId) || 0);
  const allSpawns = [];
  let bossTpl = primaryBossId > 0 ? primaryBossId : battle.cosmicFloor > 0 ? 30031 : 30011;

  for (const r of rules) {
    if (r.camp === 1) continue;
    const combatIds = [];
    for (const id of r.npcIds) {
      const tpl = battle.gameData && battle.gameData.getAiNpcTemplate ? battle.gameData.getAiNpcTemplate(id) : null;
      const cls = classifyTemplate(id, tpl, r.camp);
      if (cls.isNonObjective) continue;
      combatIds.push(id);
      const c = cls.canonical;
      if (BOSS_GOALS[battle.pveState.canonId] && BOSS_GOALS[battle.pveState.canonId][c]) {
        bossTpl = id;
      }
    }
    if (combatIds.length > 0) {
      allSpawns.push({ npcIds: combatIds, x: r.posX, y: r.posY, camp: 2 });
    }
  }

  const refSpawn = (battle.map.spawnPoints && battle.map.spawnPoints.camp1 && battle.map.spawnPoints.camp1[0]) || {
    x: Math.round(battle.map.width * 0.25),
    y: Math.round(battle.map.height * 0.5),
  };

  if (allSpawns.length === 0) {
    const cx = Math.round(battle.map.width * 0.65);
    const cy = Math.round(battle.map.height * 0.5);
    battle.pveWaves = [
      { waveNo: 1, talkIds: [], spawns: [{ npcIds: [224, 224, 224], x: cx, y: cy, camp: 2 }] },
      { waveNo: 2, talkIds: [], spawns: [{ npcIds: [224, 231, 221, 224], x: cx, y: cy, camp: 2 }] },
      { waveNo: 3, talkIds: [], spawns: [{ npcIds: [221, 231], x: cx, y: cy, camp: 2 }, { npcIds: [bossTpl], x: cx, y: cy, camp: 2, isBoss: true }] },
    ];
    return;
  }

  allSpawns.sort((a, b) => Math.hypot(a.x - refSpawn.x, a.y - refSpawn.y) - Math.hypot(b.x - refSpawn.x, b.y - refSpawn.y));
  const w1 = [], w2 = [], w3 = [];
  const cap = 7;
  let c1 = 0, c2 = 0, c3 = 0;
  for (const sp of allSpawns) {
    if (c1 < cap) {
      const ids = sp.npcIds.slice(0, cap - c1);
      w1.push({ ...sp, npcIds: ids });
      c1 += ids.length;
    } else if (c2 < cap + 1) {
      const ids = sp.npcIds.slice(0, cap + 1 - c2);
      w2.push({ ...sp, npcIds: ids });
      c2 += ids.length;
    } else if (c3 < cap) {
      const ids = sp.npcIds.slice(0, cap - c3);
      w3.push({ ...sp, npcIds: ids });
      c3 += ids.length;
    }
  }
  if (w2.length === 0 && w1.length > 0) w2.push({ ...w1[0] });
  w3.push({ npcIds: [bossTpl], x: (w3[0] || w2[0] || w1[0]).x, y: (w3[0] || w2[0] || w1[0]).y, camp: 2, isBoss: true });

  battle.pveWaves = [
    { waveNo: 1, talkIds: [], spawns: w1 },
    { waveNo: 2, talkIds: [], spawns: w2 },
    { waveNo: 3, talkIds: [], spawns: w3 },
  ];
}

/**
 * Called once when battle.start() fires for mode === 'kill_ai'.
 */
function onBattleStart(battle, now) {
  const st = battle.pveState;
  if (!st) return;

  // On Cosmic Secret Realm, open all PVE script gates immediately & clamp spawns to reachable arena!
  if (st.isCosmic) {
    const delIds = [];
    for (const npc of battle.staticNpcs.values()) {
      if (!npc.dead && (npc.isPveGate || PVE_SCRIPT_GATE_TPLS.has(npc.templateId))) {
        npc.dead = true;
        npc.hp = 0;
        delIds.push(npc.id);
      }
    }
    if (delIds.length > 0) {
      battle.broadcast('SceneMessage.SyncSceneData', { m_delVec: delIds });
    }
    // Snap any Cosmic wave spawn points to BFS-reachable walkable tiles from player spawn
    const reachable = computeReachableCells(battle);
    if (reachable.length > 0) {
      for (const w of battle.pveWaves) {
        for (const sp of w.spawns) {
          let best = reachable[0];
          let bestD = Infinity;
          for (const cell of reachable) {
            const d = (cell.x - sp.x) ** 2 + (cell.y - sp.y) ** 2;
            if (d < bestD) { bestD = d; best = cell; }
          }
          sp.x = best.x;
          sp.y = best.y;
        }
      }
    }
    battle.nextWaveAt = now + 1200;
    return;
  }

  // Fallback synthetic maps with 0 tag-9 rules
  if (st.rules.length === 0) {
    battle.nextWaveAt = now + 1200;
    return;
  }

  // Map 502 / 5502: remove invisible story blocker inst=177 blocking the entrance
  if (st.canonId === 502) {
    battle._removeStaticNpcByInstance(177, null);
  }

  // Spawn visual timed bombs (propId 800/810) as SceneItems on the map
  for (const hz of st.hazards) {
    if (hz.template === 800) {
      const item = battle.spawnSceneItem(800, hz.x, hz.y, { isPveBomb: true, expireAt: 0 });
      if (item) hz.visualId = item.id;
    }
  }

  // Emit intro talk if available
  const introTalk = battle.pveScript && battle.pveScript.talks && battle.pveScript.talks.intro && battle.pveScript.talks.intro[0];
  if (introTalk > 0) {
    battle.broadcast('NpcMessage.NotifySceneTalk', { m_nSceneId: battle.sceneId, m_nTalkId: Number(introTalk) });
  }

  // Start initial stage / rules immediately
  st.started = true;
  if (st.canonId === 201) {
    // Map 201: wait for ambush zone or crate 27 destruction (stage 1)
    st.stage = 1;
    st.stageIdx = 0;
    battle.currentWaveIdx = 1;
    battle.broadcast('SceneMessage.NotifyAINpcWave', { m_iWave: 1, m_iWaveMax: 2 });
    return;
  }

  if (st.isStaged) {
    _enterStage(battle, 0, now, null);
    // Also activate waveIndex===0 ambient rules (hostages, traps, helpers) with beginSecond >= 0!
    for (const r of st.rules) {
      if (r.waveIndex === 0 && r.beginSecond >= 0) {
        _scheduleRule(battle, r, now, { delayMs: Math.min(2000, r.beginSecond * 1000) });
      }
    }
  } else {
    // Dungeon / exploration maps (211..213, 301..306, 504, 505, 30101..31602)
    st.stage = FINAL_STAGE_ZONES[st.canonId] ? 0 : 1;
    battle.currentWaveIdx = 1;
    battle.broadcast('SceneMessage.NotifyAINpcWave', { m_iWave: 1, m_iWaveMax: 1 });
    for (const r of st.rules) {
      if (r.beginSecond < 0) continue;
      if (FINAL_STAGE_ZONES[st.canonId] && r.waveIndex > 0) continue;
      _scheduleRule(battle, r, now, { delayMs: Math.min(2000, r.beginSecond * 1000) });
    }
    const w0Scripts = st.waveScripts.get(0);
    if (w0Scripts && w0Scripts.length > 0) executeMapScripts(battle, w0Scripts, now, null);
    if (st.stage === 1) {
      const w1Scripts = st.waveScripts.get(1);
      if (w1Scripts && w1Scripts.length > 0) executeMapScripts(battle, w1Scripts, now, null);
    }
  }
}

const TANKS_305 = new Set([1321, 1322, 1323, 1324]);
const TURRETS_405 = new Set([1408, 1421, 1437]);

function _isObjectiveRuleTpl(battle, rule, tplId) {
  const st = battle.pveState;
  if (!st) return false;
  const c = canonicalTplId(tplId);
  if (SKIP_DEAD_RULES.has(`${st.canonId}:${rule.createPointId}`)) return false;
  if (st.canonId === 601 && rule.createPointId === 53) return false;
  if (st.canonId === 602 && rule.createPointId === 171 && c !== 710) return false;
  if (st.canonId === 305) return rule.reliveCount === 0 && TANKS_305.has(c);
  if (rule.camp === 1 || rule.reliveCount < 0) return false;
  if (rule.camp !== 0 && !(st.canonId === 405 && TURRETS_405.has(c))) return false;
  const tpl = battle.gameData && battle.gameData.getAiNpcTemplate ? battle.gameData.getAiNpcTemplate(tplId) : null;
  const cls = classifyTemplate(tplId, tpl, rule.camp);
  return !cls.isNonObjective;
}

function _scheduleRule(battle, rule, now, opts = {}) {
  const st = battle.pveState;
  if (!st || !rule) return;
  if (SKIP_DEAD_RULES.has(`${st.canonId}:${rule.createPointId}`)) return;
  if (st.activeRules.has(rule.index) || st.stoppedRules.has(rule.index)) return;

  // Map 31402/32402: defer Boss until both Xe Bộc Phá escorts finish!
  if (st.canonId === 31402 && st.escortDone.size < 2) {
    if (rule.npcIds.some((id) => canonicalTplId(id) === 3140209)) {
      st.deferredBossRules.add(rule.index);
      return;
    }
  }

  st.activeRules.add(rule.index);
  const baseDelayMs =
    opts.delayMs !== undefined
      ? Math.max(0, opts.delayMs)
      : Math.min(2500, Math.max(0, rule.beginSecond) * 1000);
  const intervalMs = Math.min(2000, Math.max(400, rule.intervalSecond * 1000));

  rule.npcIds.forEach((tplId, n) => {
    const c = canonicalTplId(tplId);
    if (MARKER_TPLS.has(c)) return;
    const tpl = battle.gameData && battle.gameData.getAiNpcTemplate ? battle.gameData.getAiNpcTemplate(tplId) : null;
    const cls = classifyTemplate(tplId, tpl, rule.camp);
    const loop = Boolean(opts.loop || (!cls.isNonObjective && rule.reliveCount < 0));
    const remaining = cls.isNonObjective ? 0 : Math.max(0, rule.reliveCount);
    st.pendingSpawns.push({
      ruleIndex: rule.index,
      tplId,
      remaining,
      loop,
      spawnAt: now + baseDelayMs + n * intervalMs,
    });
  });
}

function _stopSpawnPoint(battle, pointId, frame) {
  const st = battle.pveState;
  if (!st) return;
  const pid = Number(pointId);
  const matchedRules = new Set();
  for (const r of st.rules) {
    if (r.createPointId === pid) {
      matchedRules.add(r.index);
      st.stoppedRules.add(r.index);
      st.activeRules.delete(r.index);
    }
  }
  if (matchedRules.size > 0) {
    st.pendingSpawns = st.pendingSpawns.filter((ev) => !matchedRules.has(ev.ruleIndex));
  }
  // Retire any immortal laser/hazard emitters belonging to this stopped point!
  for (const npc of Array.from(battle.aiNpcs.values())) {
    if (!npc.dead && npc.isPveHazard && Number(npc.createPointId) === pid) {
      npc.dead = true;
      npc.hp = 0;
      battle.aiNpcs.delete(npc.id);
      if (frame && Array.isArray(frame.delVec)) frame.delVec.push(npc.id);
      else battle.broadcast('SceneMessage.SyncSceneData', { m_delVec: [npc.id] });
    }
  }
}

/**
 * Execute Bang Bang map scripts (from tag-8 zones, tag-10 waves, or tag-2 deathScripts).
 */
function executeMapScripts(battle, scripts, now, frame) {
  if (!Array.isArray(scripts) || scripts.length === 0) return;
  const st = battle.pveState;

  for (const sc of scripts) {
    const type = Number(sc && sc.type) || 0;
    const pa = Number(sc && sc.paramA) || 0;
    if (type <= 0) continue;

    if (type === 2 || type === 4) {
      // Remove static NPC marker (2) or OPEN/REMOVE static gate/door/obstacle (4)
      if (pa > 0) {
        battle._removeStaticNpcByInstance(pa, frame);
      }
    } else if (type === 3) {
      // Disable alternate trigger zone
      if (st && pa > 0) st.disabledZones.add(pa);
    } else if (type === 5) {
      // Stop spawn point & retire its immortal hazards
      if (st && pa > 0) _stopSpawnPoint(battle, pa, frame);
    } else if (type === 6 || type === 11) {
      // Emit scene dialog / objective talk
      if (pa > 0) {
        battle.broadcast('NpcMessage.NotifySceneTalk', {
          m_nSceneId: battle.sceneId,
          m_nTalkId: pa,
        });
      }
    } else if (type === 7 && st && !st.isCosmic) {
      // Activate manual/triggered rules at createPointId === pa (beginSecond < 0)
      if (pa <= 0) continue;
      for (const r of st.rules) {
        if (r.createPointId !== pa || r.beginSecond >= 0) continue;
        // Map 405 allied guns (1432) are claimed via proximity after clearing enemy guns
        if (st.canonId === 405 && r.camp === 1 && r.npcIds.some((id) => canonicalTplId(id) === 1432)) continue;
        // On staged maps, a manual rule belonging to a future wave waits until that wave starts!
        if (st.isStaged && r.waveIndex > 0 && r.waveIndex !== st.stage) continue;
        // Map 204/203 wave 0 manual rules loop while active
        const isCh1Loop = (st.canonId === 204 || st.canonId === 203 || st.canonId === 205 || st.canonId === 206) && r.waveIndex === 0;
        _scheduleRule(battle, r, now, { delayMs: 250, loop: isCh1Loop && r.reliveCount < 0 });
      }
    }
  }
}

function _enterStage(battle, stageIdx, now, frame) {
  const st = battle.pveState;
  if (!st || stageIdx < 0 || stageIdx >= st.stages.length) return;
  const oldWave = st.stage;
  const wave = st.stages[stageIdx];
  st.stageIdx = stageIdx;
  st.stage = wave;
  battle.currentWaveIdx = stageIdx + 1;

  // Stop infinite looping spawners from the previous stage!
  if (oldWave > 0) {
    for (const r of st.rules) {
      if (r.waveIndex === oldWave && r.reliveCount < 0) {
        _stopSpawnPoint(battle, r.createPointId, frame);
      }
    }
    // Also stop any remaining looping spawns from earlier stages
    for (const ev of st.pendingSpawns) {
      if (ev.loop) st.activeRules.delete(ev.ruleIndex);
    }
    st.pendingSpawns = st.pendingSpawns.filter((ev) => !ev.loop);
  }

  battle.broadcast('SceneMessage.NotifyAINpcWave', {
    m_iWave: stageIdx + 1,
    m_iWaveMax: st.stages.length,
  });

  // Schedule all beginSecond >= 0 rules for this stage
  for (const r of st.rules) {
    if (r.waveIndex !== wave || r.beginSecond < 0) continue;
    // Map 205 Wave 4 waits for bridge trigger Zone 1
    if (st.canonId === 205 && wave === 4 && !st.bridgeTriggered) continue;
    _scheduleRule(battle, r, now, { delayMs: Math.min(2000, r.beginSecond * 1000) });
  }

  // Execute tag-10 wave scripts (OPENS GATES like Map 204 Wave 6 -> Gate 74, Wave 8 -> Gate 138!)
  const wScripts = st.waveScripts.get(wave);
  if (wScripts && wScripts.length > 0) {
    executeMapScripts(battle, wScripts, now, frame);
  }

  // Map 203 Wave 3: activate flanking ambush points 27, 30
  if (st.canonId === 203 && wave === 3) {
    for (const r of st.rules) {
      if (r.createPointId === 27 || r.createPointId === 30) {
        _scheduleRule(battle, r, now, { delayMs: 500 });
      }
    }
  }

  // Re-evaluate already-entered zones so future-stage manual rules (type=7) activate cleanly!
  for (const zi of st.zoneDoneIdx) {
    const z = st.zones[zi];
    if (!z || st.disabledZones.has(z.id)) continue;
    const t7Only = z.scripts.filter((s) => Number(s && s.type) === 7);
    if (t7Only.length > 0) executeMapScripts(battle, t7Only, now, frame);
  }
}

function _trigger201Ambush(battle, now, frame) {
  const st = battle.pveState;
  if (!st || st.ambush201Done) return;
  st.ambush201Done = true;
  const r27 = st.rules.find((r) => r.createPointId === 27);
  if (r27) {
    _spawnSinglePveNpc(battle, r27, r27.npcIds[0] || 1109, 0, false, now, frame);
  } else {
    _spawnSinglePveNpc(
      battle,
      { index: 0, createPointId: 27, camp: 0, findPathLogicId: 1, posX: 684, posY: 1620, intervalSecond: 1, reliveCount: 0, npcIds: [1109] },
      1109,
      0,
      false,
      now,
      frame
    );
  }
}

function _spawnSinglePveNpc(battle, rule, tplId, remaining, loop, now, frame) {
  const st = battle.pveState;
  const tpl = battle.gameData && battle.gameData.getAiNpcTemplate ? battle.gameData.getAiNpcTemplate(tplId) : null;
  const tst = (tpl && tpl.stats) || {};
  const cls = classifyTemplate(tplId, tpl, rule.camp);
  if (cls.isMarker) return null;

  // Co-op multi-player scaling + Hard difficulty scale
  let camp1Humans = 0;
  for (const h of battle.humans.values()) {
    if (h.camp === 1 && !h.escaped) camp1Humans++;
  }
  const extraHumans = Math.max(0, camp1Humans - 1);
  const coopCfg = (battle.pveScript && battle.pveScript.coopScaling) || { hpPerExtraHuman: 0.45, dmgPerExtraHuman: 0.15 };
  const coopHpMult = 1 + extraHumans * Number(coopCfg.hpPerExtraHuman || 0.45);
  const coopDmgMult = 1 + extraHumans * Number(coopCfg.dmgPerExtraHuman || 0.15);
  const hardScale = Number((battle.pveScript && battle.pveScript.difficultyScale) || battle.map.difficultyScale || 1.0);

  const primaryBoss = Number((battle.pveScript && battle.pveScript.primaryBossId) || 0);
  const isBossGoal = Boolean(st && st.bossGoals && st.bossGoals[cls.canonical]);
  const isDefenseFinalBoss = cls.canonical === 1310110 || cls.canonical === 2310113;
  const isBossNpc = Boolean(
    !cls.isNonObjective &&
      (isBossGoal ||
        isDefenseFinalBoss ||
        (primaryBoss > 0 && Number(tplId) === primaryBoss))
  );

  const camp = cls.isHostage || cls.isHelper || cls.isEscort || rule.camp === 1 ? 1 : 2;
  const pt = findSafePveSpawn(battle, rule.posX, rule.posY, battle.nextAiNpcSeq, cls.isFlying || cls.isLaser || cls.isAiDoor);

  let maxHp = 1;
  if (!cls.damageImmune) {
    let baseHp = Number(tst.hp || (isBossNpc ? 3200 : 450));
    // Defense map Scavenger (1310104) has 30,000 raw 4-player HP in table; cap solo base HP reasonably while preserving co-op scaling!
    if ((st && (st.canonId === 13101 || st.canonId === 14101)) && !isBossNpc && baseHp > 4000) {
      baseHp = 3200;
    }
    maxHp = Math.max(
      isBossNpc ? 1800 : 200,
      Math.round(baseHp * hardScale * coopHpMult)
    );
  }
  const scaledAtk = Math.max(
    isBossNpc ? 85 : 30,
    Math.round(Number(tst.attack || (isBossNpc ? 115 : 50)) * hardScale * coopDmgMult)
  );

  // Boss 3160211/3260211 has skillId=0 in XML -> use valid boss attack skill so it fights back!
  let skillId = Number(tst.skillId || 0);
  if (!skillId && !cls.isNonObjective) skillId = isBossNpc ? 1020050 : 1;
  if (cls.isHelper && cls.canonical === 261) skillId = 304100;
  else if (cls.isHelper && cls.canonical === 263) skillId = 363100;
  else if (cls.isHelper && cls.canonical === 264) skillId = 301100;

  const buffIds = Array.isArray(tst.buffIds) ? tst.buffIds.map(Number).filter((b) => b > 0) : [];
  // Ensure 3160211/3260211 (Tà Nhãn Dị Thể) ALWAYS carries appearance buff 15101!
  if (cls.canonical === 3160211 && !buffIds.includes(15101)) buffIds.push(15101);

  const objId = (AI_NPC_MASK | battle.nextAiNpcSeq++) >>> 0;
  const bossPhasesTpl =
    battle.pveScript && Array.isArray(battle.pveScript.bossPhases) && battle.pveScript.bossPhases.length > 0
      ? battle.pveScript.bossPhases
      : [
          { hpRatio: 0.5, kind: 'enrage_adds', atkMult: 1.25, speedMult: 1.15, summonCount: 2 },
          { hpRatio: 0.25, kind: 'barrage_frenzy', atkMult: 1.45, barrageCount: 6, aoeRadius: 220 },
        ];

  const npc = {
    id: objId,
    templateId: Number(tplId),
    canonicalTemplateId: cls.canonical,
    name: (tpl && tpl.name) || (isBossNpc ? 'BOSS' : `Quái #${tplId}`),
    camp,
    isAiNpc: true,
    isBoss: isBossNpc,
    ccImmune: isBossNpc || cls.damageImmune,
    damageImmune: cls.damageImmune,
    isHostage: cls.isHostage,
    isAiDoor: cls.isAiDoor,
    isLaser: cls.isLaser,
    laserDir: cls.laserDir,
    isSaw: cls.isSaw,
    isPveHazard: cls.isPveHazard,
    isPveAlly: camp === 1 && (cls.isHelper || cls.isEscort),
    isPveEscort: cls.isEscort,
    isFlying: cls.isFlying,
    isSuicideBomber: cls.isSuicideBomber,
    isScatter: buffIds.includes(30107),
    isNonObjective: cls.isNonObjective || loop,
    pveRuleIndex: rule.index,
    createPointId: rule.createPointId,
    pveLoop: loop,
    pveRemaining: remaining,
    patrolLogicId: rule.findPathLogicId || 1,
    routePoint: rule.createPointId,
    routePrev: 0,
    routeQueue: [],
    x: pt.x,
    y: pt.y,
    dir: 7,
    hp: maxHp,
    maxHp,
    shield: 0,
    mapShieldHits: buffIds.includes(30101) ? 3 : 0,
    attack: scaledAtk,
    effectiveAttack: scaledAtk,
    effectiveArmor: Math.min(isBossNpc ? 360 : 220, Number(tst.armor || (isBossNpc ? 45 : 25))),
    effectiveEgArmor: Math.min(isBossNpc ? 360 : 220, Number(tst.egArmor || (isBossNpc ? 45 : 25))),
    armorK: Math.max(300, Number(tst.k || 300)),
    speed: cls.isStationary ? 0 : clamp(Number(tst.speed || (isBossNpc ? 96 : 110)), 50, 210),
    width: Number(tst.width || (isBossNpc ? 108 : 72)),
    height: Number(tst.height || (isBossNpc ? 108 : 72)),
    fireIntervalMs: Math.max(900, Number(tst.fireIntervalMs || (cls.isLaser ? 4200 : 1800))),
    fireRange: clamp(Number(tst.fireRange || (isBossNpc ? 520 : 440)), 180, 680),
    alertRange: clamp(Number(tst.alertRange || (isBossNpc ? 840 : 600)), 480, 960),
    skillId,
    score: Number((tpl && tpl.score) || (isBossNpc ? 500 : 80)),
    expReward: Number((tpl && tpl.singleBattleExp) || (isBossNpc ? 300 : 85)),
    campExpReward: Number((tpl && tpl.campBattleExp) || 0),
    bossPhases: isBossNpc ? bossPhasesTpl.map((ph) => ({ ...ph, triggered: false })) : [],
    dead: false,
    ownerId: 0,
    buffs: new Map(),
    aggroedUntil: 0,
    nextMoveAt: now + 350,
    nextFireAt: now + (cls.isLaser ? 2500 : 1100),
    nextBossSkillAt: now + 4500,
  };

  if (!npc.isNonObjective && camp !== 1) {
    battle.pveExpectedDamage += maxHp;
  }

  battle.aiNpcs.set(objId, npc);
  battle.broadcast('SceneMessage.NotifyAddObject', {
    m_nSceneId: battle.sceneId,
    m_objVec: battle._toObjInfo(npc),
  });

  // Apply innate spawn buffs (15101 Boss appearance, 30101 3-hit shield, 10001091 plague aura)
  for (const bid of buffIds) {
    if (bid === 30107) continue; // handled via npc.isScatter
    skillEngine.applyBuff(battle, npc, bid, npc.id, -1);
  }

  if (cls.canonical === 577) {
    st.alliesCalled = true;
  }

  if (isBossNpc) {
    const bossTalk = battle.pveScript && battle.pveScript.talks && battle.pveScript.talks.boss && battle.pveScript.talks.boss[0];
    if (bossTalk > 0) {
      battle.broadcast('NpcMessage.NotifySceneTalk', { m_nSceneId: battle.sceneId, m_nTalkId: Number(bossTalk) });
    }
  }

  return npc;
}

function _winBattle(battle) {
  if (battle.ended) return;
  const winTalk = battle.pveScript && battle.pveScript.talks && battle.pveScript.talks.victory && battle.pveScript.talks.victory[0];
  if (winTalk > 0) {
    battle.broadcast('NpcMessage.NotifySceneTalk', { m_nSceneId: battle.sceneId, m_nTalkId: Number(winTalk) });
  }
  battle.broadcastBulletin('Hoàn thành nhiệm vụ Phụ Bản! Chiến thắng!', '#66ff99', 1);
  battle.finishBattle(1, 1);
}

/**
 * Called from battle_engine._handleDeath Case B when any static NPC is destroyed.
 */
function onStaticNpcDestroyed(battle, target, now, frame) {
  if (!target || battle.ended) return;

  // Execute authentic tag-2 deathScripts on ALL maps (PVE + PVP Maya/Escort/etc.)!
  if (Array.isArray(target.deathScripts) && target.deathScripts.length > 0) {
    if (battle.mode === 'kill_ai') {
      executeMapScripts(battle, target.deathScripts, now, frame);
    } else {
      // Safe subset for PVP maps (type 4 gate opens & type 6 talks)
      const safeScripts = target.deathScripts.filter((s) => Number(s && s.type) === 4 || Number(s && s.type) === 6);
      if (safeScripts.length > 0) executeMapScripts(battle, safeScripts, now, frame);
    }
  }

  const st = battle.pveState;
  if (!st || battle.mode !== 'kill_ai' || st.isCosmic) return;

  // Map 201: destroying crate inst=27 triggers ambush if not yet triggered
  if (st.canonId === 201 && Number(target.instanceId) === 27 && !st.ambush201Done) {
    _trigger201Ambush(battle, now, frame);
  }
}

/**
 * Called from battle_engine._handleDeath Case C when a PVE AI NPC dies.
 */
function onAiNpcDeath(battle, target, attacker, now, frame) {
  const st = battle.pveState;
  if (!st || battle.mode !== 'kill_ai' || st.isCosmic || st.rules.length === 0) return false;

  const cTpl = target.canonicalTemplateId || canonicalTplId(target.templateId);
  const rIdx = target.pveRuleIndex;
  const rule = rIdx !== undefined && rIdx >= 0 ? st.rules[rIdx] : null;

  // Map 31402 escort bomb car respawns after 5s if destroyed
  if (cTpl === 3140212 && rule) {
    st.pendingSpawns.push({
      ruleIndex: rule.index,
      tplId: target.templateId,
      remaining: 0,
      loop: false,
      spawnAt: now + 5000,
    });
    return true;
  }

  // Suicide bomber death explosion (skill 1000062 / 1354 / 502 / 552)
  if (target.isSuicideBomber && !target._exploded) {
    target._exploded = true;
    _explodePveNpc(battle, target, frame);
  }

  if (rule) {
    st.ruleKills.set(rule.index, (st.ruleKills.get(rule.index) || 0) + 1);
    // Respawn helpers or active repeating/looping rules
    if (HELPER_TPLS.has(cTpl)) {
      if (cTpl !== 3160203) {
        st.pendingSpawns.push({
          ruleIndex: rule.index,
          tplId: target.templateId,
          remaining: 0,
          loop: false,
          spawnAt: now + 3500,
        });
      }
    } else if (st.activeRules.has(rule.index) && (target.pveLoop || (target.pveRemaining || 0) > 0)) {
      st.pendingSpawns.push({
        ruleIndex: rule.index,
        tplId: target.templateId,
        remaining: Math.max(0, (target.pveRemaining || 0) - 1),
        loop: Boolean(target.pveLoop),
        spawnAt: now + Math.max(1000, rule.intervalSecond * 1000),
      });
    }
  }

  // Map 201 special progression: ambush 1109 dead -> open gates 22,23,24 + spawn wave 2 + boss 1120!
  if (st.canonId === 201) {
    if (cTpl === 1120) {
      _winBattle(battle);
      return true;
    }
    if (Number(target.createPointId) === 27 && !st.boss201Done) {
      st.boss201Done = true;
      st.stage = 2;
      st.stageIdx = 1;
      battle.currentWaveIdx = 2;
      battle.broadcast('SceneMessage.NotifyAINpcWave', { m_iWave: 2, m_iWaveMax: 2 });
      for (const gid of [22, 23, 24]) battle._removeStaticNpcByInstance(gid, frame);
      for (const pt of [10, 12]) {
        const r = st.rules.find((x) => x.createPointId === pt);
        if (r) _scheduleRule(battle, r, now, { delayMs: 800 });
      }
      const rb = st.rules.find((x) => x.createPointId === 6 || x.npcIds.includes(1120));
      if (rb) _scheduleRule(battle, rb, now, { delayMs: 3000 });
    }
    return true;
  }

  // Map 203 / 206 mini-boss death stops wave-0 infinite reinforcements
  if ((st.canonId === 203 && cTpl === 233) || (st.canonId === 206 && cTpl === 226)) {
    for (const r of st.rules) {
      if (r.waveIndex === 0 && r.camp === 0) _stopSpawnPoint(battle, r.createPointId, frame);
    }
  }

  // Map 601 troopship (716) death stops its reinforcement drop point
  if (st.canonId === 601 && cTpl === 716 && rule) {
    const stopPt = rule.createPointId === 69 ? 56 : rule.createPointId === 65 ? 53 : 0;
    if (stopPt > 0) _stopSpawnPoint(battle, stopPt, frame);
  }

  // Boss Goal Victory Check
  if (st.bossGoals && st.bossGoals[cTpl] && !target.pveLoop) {
    st.bossKills[cTpl] = (st.bossKills[cTpl] || 0) + 1;
    const allBossesDead = Object.entries(st.bossGoals).every(
      ([k, req]) => (st.bossKills[Number(k)] || 0) >= Number(req)
    );
    if (allBossesDead) {
      if (st.canonId === 602) {
        const w3 = st.waveScripts.get(3);
        if (w3) executeMapScripts(battle, w3, now, frame);
        _winBattle(battle);
      } else if (st.canonId === 702) {
        // Stop further spawns; win once remaining room mobs clear (or immediately if none)
        st.pendingSpawns = [];
        st.activeRules.clear();
        const left = _countAliveObjectiveEnemies(battle);
        if (left === 0) _winBattle(battle);
      } else {
        _winBattle(battle);
      }
      return true;
    }
  }

  return true;
}

function _explodePveNpc(battle, npc, frame) {
  const rad = 144;
  const dmg = Math.max(120, Math.round((npc.attack || 80) * 1.8));
  if (frame && Array.isArray(frame.skillVec)) {
    frame.skillVec.push({
      m_nCasterId: npc.id,
      m_nTargetId: 0,
      m_nSkillId: 1020095,
      m_StartX: safeInt16(npc.x),
      m_StartY: safeInt16(npc.y),
      m_x: safeInt16(npc.x),
      m_y: safeInt16(npc.y),
      m_isReady: 1,
      m_nCount: 1,
    });
  }
  for (const t of battle.tanks.values()) {
    if (t.dead || t.disappeared || t.camp === npc.camp) continue;
    if (Math.hypot(t.x - npc.x, t.y - npc.y) <= rad) {
      battle.applyDamage(npc, t, dmg, { skillId: npc.skillId || 1000034, harmType: 2, frame });
    }
  }
}

function _countAliveObjectiveEnemies(battle) {
  let cnt = 0;
  for (const n of battle.aiNpcs.values()) {
    if (n.dead || n.isSummon || n.isTornado || n.isEnergyPillar) continue;
    if (n.camp === 1 || n.isNonObjective || n.isHostage || n.isPveHazard || n.isAiDoor) continue;
    cnt++;
  }
  return cnt;
}

function _hasPendingObjectiveSpawns(battle) {
  const st = battle.pveState;
  if (!st) return false;
  for (const ev of st.pendingSpawns) {
    const r = st.rules[ev.ruleIndex];
    if (r && _isObjectiveRuleTpl(battle, r, ev.tplId)) return true;
  }
  return false;
}

function _isRuleCompleted(battle, rule) {
  const st = battle.pveState;
  if (st.stoppedRules.has(rule.index)) return true;
  // Manual rule (beginSecond < 0) whose triggering zones were all disabled OR has zero live triggers on the map (e.g. unused points on Map 504)
  if (!st.activeRules.has(rule.index) && rule.beginSecond < 0) {
    const zoneRefs = st.zones.filter((z) => z.scripts.some((s) => Number(s.type) === 7 && Number(s.paramA) === rule.createPointId));
    if (zoneRefs.length > 0 && zoneRefs.every((z) => st.disabledZones.has(z.id))) return true;
    if (zoneRefs.length === 0) {
      let hasOtherTrigger = false;
      for (const scList of st.waveScripts.values()) {
        if (scList.some((s) => Number(s.type) === 7 && Number(s.paramA) === rule.createPointId)) {
          hasOtherTrigger = true;
          break;
        }
      }
      if (!hasOtherTrigger) {
        for (const s of battle.staticNpcs.values()) {
          if (Array.isArray(s.deathScripts) && s.deathScripts.some((sc) => Number(sc.type) === 7 && Number(sc.paramA) === rule.createPointId)) {
            hasOtherTrigger = true;
            break;
          }
        }
      }
      if (!hasOtherTrigger) return true;
    }
  }
  const objCount = rule.npcIds.reduce((s, id) => s + (_isObjectiveRuleTpl(battle, rule, id) ? 1 : 0), 0);
  if (objCount === 0) return true;
  const expected = objCount * (Math.max(0, rule.reliveCount) + 1);
  return (st.ruleKills.get(rule.index) || 0) >= expected;
}

function _removeAiActor(battle, actor, frame) {
  if (!actor || actor.dead) return;
  actor.dead = true;
  actor.hp = 0;
  battle.aiNpcs.delete(actor.id);
  if (frame && Array.isArray(frame.delVec)) frame.delVec.push(actor.id);
  else battle.broadcast('SceneMessage.SyncSceneData', { m_delVec: [actor.id] });
}

function _tickCrossings(battle, players, now = Date.now()) {
  const st = battle.pveState;
  const ends = CROSSINGS[st.canonId];
  if (!ends || players.length === 0) return;

  for (const p of players) {
    const d0 = Math.hypot(p.x - ends[0][0], p.y - ends[0][1]);
    const d1 = Math.hypot(p.x - ends[1][0], p.y - ends[1][1]);
    if (d0 > 32 && d1 > 32) {
      p._crossingLatched = false;
      continue;
    }
    if (p._crossingLatched && now - (p._crossingAt || 0) < 2500) continue;
    const dest = d0 <= 28 ? ends[1] : d1 <= 28 ? ends[0] : null;
    if (!dest) continue;
    p.x = dest[0];
    p.y = dest[1];
    p.motion = null;
    p._crossingLatched = true;
    p._crossingAt = now;
    battle.broadcast('MovementMessage.NotifyStopMove', {
      m_sceneId: battle.sceneId,
      m_oid: p.id,
      m_x: safeInt16(dest[0]),
      m_y: safeInt16(dest[1]),
    });
  }
}

function _tickPropsHazards(battle, players, now, frame) {
  const st = battle.pveState;
  if (!st.hazards || st.hazards.length === 0) return;
  const puzzles = BOMB_PUZZLES[st.canonId] || [];

  for (const hz of st.hazards) {
    if (hz.done) continue;
    const isMine = hz.template === 700;
    const isAirstrike = hz.template === 600;
    const isBomb = hz.template === 800;

    if (!hz.active) {
      const puzzle = isBomb ? puzzles.find((p) => p.source === hz.source) : null;
      const trigR = isBomb ? Number((puzzle && puzzle.radius) || 84) : 64;
      let triggered = false;
      for (const p of players) {
        if (Math.hypot(p.x - hz.x, p.y - hz.y) <= trigR) {
          triggered = true;
          break;
        }
      }
      if (!triggered) continue;
      hz.active = true;
      hz.endAt = now + (isMine ? 1200 : isAirstrike ? 2000 : 3500);
      if (hz.visualId) {
        battle.sceneItems.delete(hz.visualId);
        frame.delVec.push(hz.visualId);
        hz.visualId = 0;
      }
      const armedTpl = isMine ? 702 : isAirstrike ? 602 : 802;
      const armedItem = battle.spawnSceneItem(armedTpl, hz.x, hz.y, { isPveBomb: true, expireAt: hz.endAt + 500 });
      if (armedItem) hz.visualId = armedItem.id;
      if (isBomb) {
        battle.broadcastBulletin('Đã kích hoạt thuốc nổ! Hãy lùi ra xa!', '#ffcc44', 1);
      }
      continue;
    }

    if (now < hz.endAt) continue;
    hz.done = true;
    if (hz.visualId) {
      battle.sceneItems.delete(hz.visualId);
      frame.delVec.push(hz.visualId);
      hz.visualId = 0;
    }

    const blastR = isMine ? 120 : isAirstrike ? 192 : 216;
    frame.skillVec.push({
      m_nCasterId: 0,
      m_nTargetId: 0,
      m_nSkillId: 1020095,
      m_StartX: safeInt16(hz.x),
      m_StartY: safeInt16(hz.y),
      m_x: safeInt16(hz.x),
      m_y: safeInt16(hz.y),
      m_isReady: 1,
      m_nCount: 1,
    });

    // Timed Bomb: dismantle linked 2002 brick walls & execute their deathScripts!
    if (isBomb) {
      const puzzle = puzzles.find((p) => p.source === hz.source);
      const bricksToBreak = [];
      if (puzzle && Array.isArray(puzzle.bricks)) {
        for (const instId of puzzle.bricks) {
          for (const npc of battle.staticNpcs.values()) {
            if (!npc.dead && Number(npc.instanceId) === instId) bricksToBreak.push(npc);
          }
        }
      } else {
        for (const npc of battle.staticNpcs.values()) {
          if (!npc.dead && npc.templateId === 2002 && Math.hypot(npc.x - hz.x, npc.y - hz.y) <= blastR + 48) {
            bricksToBreak.push(npc);
          }
        }
      }
      for (const b of bricksToBreak) {
        battle._removeStaticNpcByInstance(b.instanceId, frame);
        onStaticNpcDestroyed(battle, b, now, frame);
      }
    }

    // Blast damage to tanks & enemies in radius
    for (const t of battle.tanks.values()) {
      if (t.dead || t.disappeared) continue;
      if (Math.hypot(t.x - hz.x, t.y - hz.y) <= blastR) {
        const dmg = Math.round(t.maxHp * (isMine ? 0.2 : isAirstrike ? 0.3 : 0.35));
        battle.applyDamage(null, t, Math.max(50, dmg), { skillId: hz.template, harmType: 4, canCrit: false, frame });
      }
    }
    for (const ai of Array.from(battle.aiNpcs.values())) {
      if (ai.dead || ai.damageImmune || ai.isHostage || ai.isPveHazard) continue;
      if (Math.hypot(ai.x - hz.x, ai.y - hz.y) <= blastR) {
        const dmg = isBomb ? 1000 : Math.round(ai.maxHp * 0.25);
        battle.applyDamage(null, ai, Math.max(80, dmg), { skillId: hz.template, harmType: 4, canCrit: false, frame });
      }
    }
  }
}

function _tickMechanisms(battle, players, now, frame) {
  const st = battle.pveState;

  // 1. Hostage rescue, Fixed Lasers, Patrolling Saws, & Escort vehicles
  for (const actor of Array.from(battle.aiNpcs.values())) {
    if (actor.dead) continue;
    const c = actor.canonicalTemplateId || canonicalTplId(actor.templateId);

    // Hostages
    if (actor.isHostage) {
      if (c === 266) {
        // Map 206 moving hostage walks toward extraction spawn
        if (now >= (actor.nextMoveAt || 0)) {
          const sp1 = (battle.map.spawnPoints && battle.map.spawnPoints.camp1 && battle.map.spawnPoints.camp1[0]) || { x: 852, y: 1188 };
          const wp = getNextPatrolWaypoint(battle, actor) || [sp1.x, sp1.y];
          const dx = wp[0] - actor.x;
          const dy = wp[1] - actor.y;
          const dist = Math.hypot(dx, dy);
          if (dist > 20) {
            const stepX = Math.round(clamp(dx, -24, 24));
            const stepY = Math.round(clamp(dy, -24, 24));
            const nx = actor.x + stepX;
            const ny = actor.y + stepY;
            if (battle.canTankStandStatic(nx, ny)) {
              const sx = actor.x, sy = actor.y;
              actor.x = nx; actor.y = ny;
              actor.nextMoveAt = now + 260;
              frame.moveVec.push({ m_objId: actor.id, m_x: sx, m_y: sy, m_speed: 95, m_direction: 5, m_moveType: 0 });
            } else {
              actor.nextMoveAt = now + 350;
            }
          }
          if (Math.hypot(actor.x - sp1.x, actor.y - sp1.y) <= 130) {
            st.rescuedRules.add(actor.id);
            st.rescuedCount++;
            _removeAiActor(battle, actor, frame);
            battle.broadcastBulletin(`Đã hộ tống an toàn con tin (${st.rescuedCount})!`, '#66ff99', 1);
            continue;
          }
        }
      } else if (c !== 527) {
        // Stationary hostages (265, 353, 409, 522, 717, 1353, 1409): rescue on player proximity!
        for (const p of players) {
          if (Math.hypot(p.x - actor.x, p.y - actor.y) <= 96) {
            st.rescuedRules.add(actor.pveRuleIndex);
            st.rescuedCount++;
            _removeAiActor(battle, actor, frame);
            battle.broadcastBulletin('Đã giải cứu con tin thành công!', '#66ff99', 1);
            break;
          }
        }
      }
      continue;
    }

    // Fixed directional laser emitters
    if (actor.isLaser && Array.isArray(actor.laserDir)) {
      if (now >= (actor.nextFireAt || 0)) {
        actor.nextFireAt = now + Math.max(2000, actor.fireIntervalMs || 4200);
        const [ldx, ldy] = actor.laserDir;
        const destX = Math.round(clamp(actor.x + ldx, 24, battle.map.width - 24));
        const destY = Math.round(clamp(actor.y + ldy, 24, battle.map.height - 24));
        battle.fireNpcBullet(actor, { x: destX, y: destY, id: 0 }, frame, {
          damageOverride: Math.max(60, Math.round(actor.attack * 0.85)),
          harmType: 2,
        });
      }
      continue;
    }

    // Patrolling saws / racers (contact damage on touch)
    if (actor.isSaw) {
      if (now >= (actor.nextMoveAt || 0)) {
        const wp = getNextPatrolWaypoint(battle, actor);
        if (wp) {
          const dx = wp[0] - actor.x;
          const dy = wp[1] - actor.y;
          const len = Math.hypot(dx, dy) || 1;
          const nx = Math.round(actor.x + (dx / len) * 24);
          const ny = Math.round(actor.y + (dy / len) * 24);
          if (battle.canTankStandStatic(nx, ny)) {
            const sx = actor.x, sy = actor.y;
            actor.x = nx; actor.y = ny;
            frame.moveVec.push({ m_objId: actor.id, m_x: sx, m_y: sy, m_speed: actor.speed || 120, m_direction: 3, m_moveType: 0 });
          }
        }
        actor.nextMoveAt = now + 220;
      }
      if (now >= (actor.nextFireAt || 0)) {
        for (const p of players) {
          if (Math.hypot(p.x - actor.x, p.y - actor.y) <= 84) {
            actor.nextFireAt = now + 1000;
            battle.applyDamage(actor, p, Math.max(80, Math.round(actor.attack)), { skillId: actor.skillId || 1000038, harmType: 2, frame });
            break;
          }
        }
      }
      continue;
    }

    // Escort Bomb Car (Map 31402 / 32402)
    if (actor.isPveEscort) {
      const endKey = `${st.canonId}:${actor.createPointId}`;
      const endPt = ESCORT_ENDS[endKey];
      if (!endPt) continue;
      if (Math.hypot(actor.x - endPt[0], actor.y - endPt[1]) <= 72) {
        st.escortDone.add(actor.createPointId);
        _removeAiActor(battle, actor, frame);
        battle.broadcastBulletin(`Xe Bộc Phá đã tới điểm tập kết (${st.escortDone.size}/2)!`, '#66ff99', 1);
        continue;
      }
      const hasEscort = players.some((p) => Math.hypot(p.x - actor.x, p.y - actor.y) <= 260);
      if (hasEscort && now >= (actor.nextMoveAt || 0)) {
        const wp = getNextPatrolWaypoint(battle, actor) || endPt;
        const dx = wp[0] - actor.x;
        const dy = wp[1] - actor.y;
        const len = Math.hypot(dx, dy) || 1;
        const candidates = [
          [Math.round(actor.x + (dx / len) * 24), Math.round(actor.y + (dy / len) * 24)],
          [Math.round(actor.x + Math.sign(dx) * 24), actor.y],
          [actor.x, Math.round(actor.y + Math.sign(dy) * 24)],
          [wp[0], wp[1]],
        ];
        let moved = false;
        for (const [cx, cy] of candidates) {
          if ((cx !== actor.x || cy !== actor.y) && battle.canTankStandStatic(cx, cy)) {
            const sx = actor.x, sy = actor.y;
            actor.x = cx; actor.y = cy;
            frame.moveVec.push({ m_objId: actor.id, m_x: sx, m_y: sy, m_speed: 95, m_direction: 3, m_moveType: 0 });
            moved = true;
            break;
          }
        }
        // If blocked solely by a transient corner on an authored patrol point, follow the authored rail point!
        if (!moved && Math.hypot(wp[0] - actor.x, wp[1] - actor.y) <= 64) {
          const sx = actor.x, sy = actor.y;
          actor.x = Math.round(wp[0]); actor.y = Math.round(wp[1]);
          frame.moveVec.push({ m_objId: actor.id, m_x: sx, m_y: sy, m_speed: 95, m_direction: 3, m_moveType: 0 });
        }
        actor.nextMoveAt = now + 220;
      }
    }
  }

  if (players.length === 0) return;

  // 2. Map 402/403 AI-door switches (416 / 3416)
  const swMap = AI_DOOR_SWITCHES[st.canonId];
  if (swMap) {
    for (const [swPtStr, doorPt] of Object.entries(swMap)) {
      const swPt = Number(swPtStr);
      if (st.openAiDoors.has(doorPt)) continue;
      const rec = st.rules.find((r) => r.createPointId === swPt && r.npcIds.some((id) => canonicalTplId(id) === 416));
      if (!rec) continue;
      const rad = (st.canonId === 402 && swPt === 67) || (st.canonId === 403 && swPt === 68) ? 104 : 84;
      if (players.some((p) => Math.hypot(p.x - rec.posX, p.y - rec.posY) <= rad)) {
        st.openAiDoors.add(doorPt);
        for (const a of Array.from(battle.aiNpcs.values())) {
          if (!a.dead && a.isAiDoor && Number(a.createPointId) === doorPt) _removeAiActor(battle, a, frame);
        }
        st.pendingSpawns = st.pendingSpawns.filter((ev) => {
          const r = st.rules[ev.ruleIndex];
          return !(r && r.createPointId === doorPt && AI_DOOR_TPLS.has(canonicalTplId(ev.tplId)));
        });
        battle.broadcastBulletin('Đã kích hoạt cơ quan mở cửa laser!', '#66ff99', 1);
      }
    }
  }

  // 3. Map 406/5406 AI-door switch (1416 / 4416)
  if (st.canonId === 406 && !st.openAiDoors.has(48)) {
    const sw = st.rules.find((r) => r.npcIds.some((id) => canonicalTplId(id) === 1416));
    if (sw && players.some((p) => Math.hypot(p.x - sw.posX, p.y - sw.posY) <= 104)) {
      st.openAiDoors.add(48);
      for (const a of Array.from(battle.aiNpcs.values())) {
        if (!a.dead && a.isAiDoor) _removeAiActor(battle, a, frame);
      }
      st.pendingSpawns = st.pendingSpawns.filter((ev) => !AI_DOOR_TPLS.has(canonicalTplId(ev.tplId)));
      battle.broadcastBulletin('Đã tắt cửa chắn laser!', '#66ff99', 1);
    }
  }

  // 4. Map 405/5405 Allied gun claiming at Stage 2 (points 14 & 15)
  if (st.canonId === 405 && st.stage === 2) {
    for (const pt of [14, 15]) {
      if (st.claimedGuns.has(pt)) continue;
      const allyRec = st.rules.find((r) => r.createPointId === pt && r.npcIds.some((id) => canonicalTplId(id) === 1432));
      if (!allyRec) continue;
      const enemyRuleIdxs = new Set(
        st.rules.filter((r) => r.createPointId === pt && r.npcIds.some((id) => canonicalTplId(id) === 1427)).map((r) => r.index)
      );
      const enemyAlive =
        st.pendingSpawns.some((ev) => enemyRuleIdxs.has(ev.ruleIndex)) ||
        Array.from(battle.aiNpcs.values()).some((a) => !a.dead && enemyRuleIdxs.has(a.pveRuleIndex));
      if (enemyAlive) continue;
      if (players.some((p) => Math.hypot(p.x - allyRec.posX, p.y - allyRec.posY) <= 112)) {
        st.claimedGuns.add(pt);
        _scheduleRule(battle, allyRec, now, { delayMs: 100 });
        battle.broadcastBulletin(`Đã chiếm pháo đài phòng thủ (${st.claimedGuns.size}/2)!`, '#66ff99', 1);
      }
    }
  }

  // 5. Map 703/5703 Laser switch at (540, 2820)
  if (st.canonId === 703 && !st.laserDisabled) {
    if (players.some((p) => Math.hypot(p.x - 540, p.y - 2820) <= 104)) {
      st.laserDisabled = true;
      _stopSpawnPoint(battle, 145, frame);
      _stopSpawnPoint(battle, 146, frame);
      battle.broadcastBulletin('Đã vô hiệu hóa hệ thống bẫy Laser!', '#66ff99', 1);
    }
  }

  // 6. Map 30101/31101 Laser switch (3110113)
  if (st.canonId === 30101 && !st.laserDisabled) {
    const sw = st.rules.find((r) => r.npcIds.some((id) => canonicalTplId(id) === 3110113));
    if (sw && players.some((p) => Math.hypot(p.x - sw.posX, p.y - sw.posY) <= 104)) {
      st.laserDisabled = true;
      for (const a of Array.from(battle.aiNpcs.values())) {
        if (!a.dead && a.canonicalTemplateId === 3110112) _removeAiActor(battle, a, frame);
      }
    }
  }

  // 7. Map 31402/32402 unlock deferred Boss once both escorts arrive
  if (st.canonId === 31402 && st.escortDone.size >= 2 && st.deferredBossRules.size > 0) {
    const toRun = Array.from(st.deferredBossRules);
    st.deferredBossRules.clear();
    for (const idx of toRun) {
      _scheduleRule(battle, st.rules[idx], now, { delayMs: 500 });
    }
  }
}

/**
 * Main 20Hz PVE tick called inside BattleSession.tick().
 */
function tick(battle, now, frame) {
  const st = battle.pveState;
  if (!st || battle.mode !== 'kill_ai' || battle.ended) return;

  // Cosmic Secret Realm & 0-rule fallback maps use BattleSession's 3-wave loop
  if (st.isCosmic || st.rules.length === 0) return;

  if (!st.started) return;

  const players = [];
  for (const t of battle.tanks.values()) {
    if (!t.dead && t.camp === 1) players.push(t);
  }

  // 1. Narrow terrain crossings (Maps 501, 502, 603, 31302)
  _tickCrossings(battle, players, now);

  // 2. Tag-8 Trigger Zones (exact official script execution: type 2, 3, 4, 5, 6, 7, 11!)
  if (players.length > 0 && st.zones.length > 0) {
    for (const z of st.zones) {
      if (st.zoneDoneIdx.has(z.index) || st.disabledZones.has(z.id)) continue;
      let inside = false;
      for (const p of players) {
        const pos = battle.getTankPosAt ? battle.getTankPosAt(p, now) : p;
        if (pos.x >= z.x1 && pos.x <= z.x2 && pos.y >= z.y1 && pos.y <= z.y2) {
          inside = true;
          break;
        }
      }
      if (!inside) continue;

      st.zoneDoneIdx.add(z.index);
      st.zoneDoneId.add(z.id);

      // Map 201 ambush zone trigger
      if (st.canonId === 201 && !st.ambush201Done && z.scripts.some((s) => Number(s.type) === 7)) {
        _trigger201Ambush(battle, now, frame);
      }

      // Chapter 2 final boss zone trigger (211:6, 212:1, 213:3)
      if (FINAL_STAGE_ZONES[st.canonId] === z.id && st.stage === 0) {
        st.stage = 1;
        for (const r of st.rules) {
          if (r.waveIndex === 1 && r.beginSecond >= 0) {
            _scheduleRule(battle, r, now, { delayMs: Math.min(1500, r.beginSecond * 1000) });
          }
        }
        const w1s = st.waveScripts.get(1);
        if (w1s) executeMapScripts(battle, w1s, now, frame);
      }

      executeMapScripts(battle, z.scripts, now, frame);
    }

    // Map 205 bridge trigger Zone 1 at Stage 4
    if (st.canonId === 205 && st.stage === 4 && st.zoneDoneId.has(1) && !st.bridgeTriggered) {
      st.bridgeTriggered = true;
      let n = 0;
      for (const r of st.rules) {
        if (r.waveIndex === 4) {
          _scheduleRule(battle, r, now, { delayMs: 800 + n * 800 });
          n++;
        }
      }
    }
  }

  // 3. Flush due pending spawns
  if (st.pendingSpawns.length > 0) {
    const keep = [];
    for (const ev of st.pendingSpawns) {
      if (now >= ev.spawnAt) {
        const rule = st.rules[ev.ruleIndex];
        if (rule && !st.stoppedRules.has(rule.index)) {
          _spawnSinglePveNpc(battle, rule, ev.tplId, ev.remaining, ev.loop, now, frame);
        }
      } else {
        keep.push(ev);
      }
    }
    st.pendingSpawns = keep;
  }

  // 4. Timed Bombs / Mines / Airstrikes (tag 11 props)
  _tickPropsHazards(battle, players, now, frame);
  if (battle.ended) return;

  // 5. Interactive PVE Mechanisms (hostages, switches, lasers, saws, escorts)
  _tickMechanisms(battle, players, now, frame);
  if (battle.ended) return;

  // 6. Stage Advancement & Victory Conditions
  const aliveEnemies = _countAliveObjectiveEnemies(battle);
  const waitingSpawns = _hasPendingObjectiveSpawns(battle);

  if (st.canonId === 201) return; // Handled cleanly via boss 1120 death

  // Map 305: Destroy all 4 enemy factories (33..36) + clear factory tanks (1321..1324)
  if (st.canonId === 305) {
    const factoryInsts = new Set([33, 34, 35, 36]);
    let factoriesAlive = false;
    for (const npc of battle.staticNpcs.values()) {
      if (!npc.dead && factoryInsts.has(Number(npc.instanceId))) {
        factoriesAlive = true;
        break;
      }
    }
    let tanksAlive = false;
    for (const ai of battle.aiNpcs.values()) {
      if (!ai.dead && TANKS_305.has(ai.canonicalTemplateId || canonicalTplId(ai.templateId))) {
        tanksAlive = true;
        break;
      }
    }
    if (!factoriesAlive && !tanksAlive && !waitingSpawns) {
      _winBattle(battle);
    }
    return;
  }

  // Map 504: All finite enemies cleared + reach exit (x: 2030..2110, y: 380..440) or all clear
  if (st.canonId === 504) {
    const allClear = aliveEnemies === 0 && !waitingSpawns && st.rules.every((r) => _isRuleCompleted(battle, r));
    const atExit = players.some((p) => p.x >= 2000 && p.x <= 2140 && p.y >= 340 && p.y <= 480);
    if (allClear && (atExit || !st.alliesCalled)) {
      _winBattle(battle);
    }
    return;
  }

  // Map 505 / 31301: All finite objective rules cleared (+ factory 20187 dead on 505)
  if (st.canonId === 505 || st.canonId === 31301) {
    let factory505Alive = false;
    if (st.canonId === 505) {
      for (const npc of battle.staticNpcs.values()) {
        if (!npc.dead && Number(npc.instanceId) === 20187) { factory505Alive = true; break; }
      }
    }
    if (!factory505Alive && aliveEnemies === 0 && !waitingSpawns && st.rules.every((r) => _isRuleCompleted(battle, r))) {
      _winBattle(battle);
    }
    return;
  }

  // Staged-wave progression
  if (st.isStaged) {
    // Map 206 Stage 5: win when 3 hostages are rescued (or all enemies dead & hostages rescued)
    if (st.canonId === 206 && st.stage === 5) {
      if (st.rescuedCount >= 3) {
        _winBattle(battle);
      }
      return;
    }

    // Map 601 Stage 5: win when Queen Amidal (717) is rescued
    if (st.canonId === 601 && st.stage === 5) {
      if (st.rescuedCount >= 1) {
        _winBattle(battle);
      }
      return;
    }

    // Check current stage completion: ONLY check finite objective rules/enemies of THIS stage
    // so waveIndex===0 guards placed in later locked rooms never deadlock Stage 1 -> Stage 2!
    const stageRules = st.rules.filter((r) => r.waveIndex === st.stage);
    const stageRuleIdxs = new Set(stageRules.map((r) => r.index));
    let stageRulesDone = false;
    if (stageRules.length === 0) {
      stageRulesDone = aliveEnemies === 0 && !waitingSpawns;
    } else {
      let stageAlive = false;
      for (const n of battle.aiNpcs.values()) {
        if (n.dead || n.isSummon || n.camp === 1 || n.isNonObjective || n.isHostage || n.isPveHazard || n.isAiDoor) continue;
        if (stageRuleIdxs.has(n.pveRuleIndex)) {
          stageAlive = true;
          break;
        }
      }
      const stagePending = st.pendingSpawns.some(
        (ev) => stageRuleIdxs.has(ev.ruleIndex) && _isObjectiveRuleTpl(battle, st.rules[ev.ruleIndex], ev.tplId)
      );
      stageRulesDone = !stageAlive && !stagePending && stageRules.every((r) => _isRuleCompleted(battle, r));
    }

    if (!stageRulesDone) return;

    // Map-specific stage gates before advancing
    if (st.canonId === 204) {
      if (st.stage === 2 && !st.zoneDoneId.has(9)) return; // Wait for player to reach red arrow Zone 9!
      if (st.stage === 8) {
        // Win as soon as player enters Zone 1 (rescue area) or rescues Hostage 265!
        if (st.zoneDoneId.has(1) || st.rescuedCount >= 1) {
          _winBattle(battle);
        }
        return;
      }
    }
    if (st.canonId === 205 && st.stage === 4 && !st.bridgeTriggered) return;
    if (st.canonId === 405 && st.stage === 2 && st.claimedGuns.size < 2) return;

    const isLastStage = st.stageIdx >= st.stages.length - 1;
    if (!isLastStage) {
      _enterStage(battle, st.stageIdx + 1, now, frame);
    } else {
      // Final stage cleared!
      if (st.canonId === 502 && st.rescuedCount < 6) {
        // Check if any hostages still alive; if none remain, allow victory cleanly
        const hostagesLeft = Array.from(battle.aiNpcs.values()).some((a) => !a.dead && a.isHostage && a.canonicalTemplateId === 522);
        if (hostagesLeft) return;
      }
      if (!st.bossGoals || Object.entries(st.bossGoals).every(([k, req]) => (st.bossKills[Number(k)] || 0) >= Number(req))) {
        _winBattle(battle);
      }
    }
  }
}

/**
 * Pick best PVE respawn checkpoint (tag-4 respawnPoints ordered by iIndex <= stage).
 */
function pickPveRespawnPoint(battle) {
  const rpList = battle.map && battle.map.respawnPoints && battle.map.respawnPoints.camp1;
  if (!Array.isArray(rpList) || rpList.length === 0) return null;
  const stage = (battle.pveState && battle.pveState.stage) || 1;
  let best = rpList[0];
  let bestIdx = -1;
  for (const rp of rpList) {
    const idx = Number(rp.index || 0);
    if (idx <= stage && idx >= bestIdx) {
      bestIdx = idx;
      best = rp;
    }
  }
  return best;
}

module.exports = {
  PVE_SCRIPT_GATE_TPLS,
  canonicalTplId,
  classifyTemplate,
  collectScriptGateInstances,
  getNextPatrolWaypoint,
  executeMapScripts,
  init,
  onBattleStart,
  onStaticNpcDestroyed,
  onAiNpcDeath,
  tick,
  pickPveRespawnPoint,
};
