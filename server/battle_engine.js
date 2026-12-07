'use strict';

const fs = require('fs');
const path = require('path');
const skillEngine = require('./skill_engine');
const botAi = require('./bot_ai');
const pveEngine = require('./pve_engine');

const ROOT_DIR = path.resolve(__dirname, '..');
const CLIENT_DIR = path.join(ROOT_DIR, 'client_godot');
const ASSET_DIR = path.join(__dirname, 'public', 'godot', 'a');

// Bitmasks matching client_godot/battle/battle_state.gd
const STATIC_NPC_MASK = 234881024; // (3 << 26) | (1 << 25), id >> 26 === 3
const SCENE_ITEM_MASK = (4 << 26) >>> 0; // 268435456, id >> 26 === 4
const AI_NPC_MASK = (5 << 26) >>> 0; // 335544320, id >> 26 === 5

const STEPS = botAi.STEPS;
const EXTRA_WALLS_MAP1 = [
  { x: 744, y: 864, w: 48, h: 24 },
  { x: 720, y: 888, w: 72, h: 72 },
  { x: 1680, y: 336, w: 96, h: 72 },
];
const EXTRA_WALLS = {
  1: EXTRA_WALLS_MAP1,
  153: EXTRA_WALLS_MAP1,
};

// Official Bang Bang ground pickup templates (matching map_objects.py)
const PICKUP_POOL = [412, 413, 414, 417, 418, 105, 106];
const ESCORT_SPEEDS = [0, 50, 60, 70, 75, 80];
const WORLD_BOSS_ENERGY_FLAT = [0, 400, 600, 800, 1000, 1500, 2000, 2500];
const DEFAULT_WB_SPAWNS = [
  { point: 1, position: [636, 300] },
  { point: 33, position: [1092, 132] },
  { point: 37, position: [156, 252] },
];

// Official Cosmic Secret Realm (Bí Cảnh Vũ Trụ) floor -> underlying mapId (battle_state.gd:515)
const COSMIC_BASE = 7000;
const COSMIC_MAPS = {
  1: 504, 2: 505, 3: 403, 4: 702, 5: 30103, 6: 404, 7: 211, 8: 703, 9: 504, 10: 31203,
  11: 302, 12: 702, 13: 31201, 14: 212, 15: 31303, 16: 301, 17: 301, 18: 31501, 19: 211, 20: 31503,
  21: 502, 22: 701, 23: 31401, 24: 212, 25: 30103, 26: 602, 27: 601, 28: 31201, 29: 502, 30: 31302,
};

// Official Boss AI NPC template IDs recognized by client_godot/battle/pve_boss_table.gd + Guild Boss 10001
const PVE_BOSS_TEMPLATES = new Set([
  226, 346, 347, 348, 349, 359, 413, 422, 515, 566, 614, 625, 633, 710, 715, 1120, 1125, 1220,
  1331, 1332, 1422, 1430, 1437, 2549, 2610, 2641, 2683, 2684, 2685, 2686, 3226, 3346, 3347, 3348,
  3349, 3359, 3413, 3422, 3515, 3566, 3614, 3625, 3633, 3709, 3710, 3715, 3732, 4120, 4331, 4332,
  4422, 4430, 4437, 4610, 4641, 4683, 4684, 4685, 4686, 5000, 5001, 5002, 6003, 6004, 6005, 10001,
  30011, 30021, 30031, 30041, 30051, 30061, 1202101, 1202102, 1202103, 1202104, 1202105, 1310106,
  1310110, 1410106, 1410110, 2310111, 2310112, 2310113, 2310114, 2310115, 2310116, 2410111, 2410112,
  2410113, 2410114, 2410115, 2410116, 3110108, 3110211, 3110312, 3120106, 3120209, 3120309, 3130111,
  3130209, 3130313, 3140111, 3140209, 3140314, 3150109, 3150314, 3160111, 3160211, 3210211, 3210312,
  3220106, 3220209, 3220309, 3230111, 3230209, 3230313, 3240111, 3240209, 3240314, 3250109, 3250314,
  3260111, 3260211, 3310117, 3310118, 3310119, 3410117, 3410118, 3410119,
]);

// Official wave title banner talk IDs from client_godot/assets/i18n/dialogs.json (type 8, 4s auto-expire)
const PVE_WAVE_TALK_IDS = [3251, 3252, 3253, 3254];

// Default per-level Battle EXP requirements (level 1..19 -> next level, matching BattleExpTemplate_table.xml)
const DEFAULT_BATTLE_EXP_REQ = [
  0, 100, 115, 155, 215, 295, 385, 395, 425, 450,
  475, 500, 520, 560, 570, 590, 625, 640, 655, 670,
];

const BOT_TANK_POOL = [10000003, 10000019, 10000001, 10000002, 10000008, 10000029, 10000031, 10000035];
const BOT_NAMES = [
  'Bot Gấu Trúc',
  'Bot Phi Dực',
  'Bot Iron Man',
  'Bot Sát Thủ',
  'Bot Lôi Thần',
  'Bot Phượng Hoàng',
  'Bot Độc Lang',
  'Bot Chiến Binh',
];

let globalSceneIdSeq = 5001;
let globalBotOidSeq = 21001;

// Lazy loaders for optional game_data.js and fallback static JSONs
let _cachedGameData = undefined;
let _assetIndex = null;
let _clientMapsMeta = null;
const _fallbackMapCache = new Map();

function loadDefaultGameData() {
  if (_cachedGameData !== undefined) return _cachedGameData;
  try {
    _cachedGameData = require('./game_data');
  } catch (_) {
    _cachedGameData = null;
  }
  return _cachedGameData;
}

function getAssetIndex() {
  if (_assetIndex !== null) return _assetIndex;
  try {
    _assetIndex = JSON.parse(fs.readFileSync(path.join(ASSET_DIR, 'index.json'), 'utf8'));
  } catch (_) {
    _assetIndex = { maps: {}, tanks: {} };
  }
  return _assetIndex;
}

function getClientMapMeta(mapId) {
  if (_clientMapsMeta === null) {
    try {
      _clientMapsMeta = JSON.parse(
        fs.readFileSync(path.join(CLIENT_DIR, 'assets', 'i18n', 'maps.json'), 'utf8')
      );
    } catch (_) {
      _clientMapsMeta = {};
    }
  }
  return _clientMapsMeta[String(mapId)] || {};
}

function getTankExternalFallback(gameData, tankId) {
  if (gameData && typeof gameData.getTank === 'function') {
    try {
      const t = gameData.getTank(tankId);
      if (t && t.defaultExternal) return Number(t.defaultExternal);
    } catch (_) {}
  }
  const idx = getAssetIndex();
  return Number((idx.tanks && idx.tanks[String(tankId)]) || 123);
}

function nowSec() {
  return Math.floor(Date.now() / 1000);
}

function safeNum(v, fallback = 0) {
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
}

function clamp(v, lo, hi) {
  const n = Number(v);
  if (!Number.isFinite(n)) return lo;
  return Math.max(lo, Math.min(hi, n));
}

// Exact client VIP point thresholds matching server/public/godot/a/l/index.json & flash_screen.gd:302
const VIP_POINT_THRESHOLDS = [
  10, 250, 500, 2000, 7000, 15000, 40000, 70000, 100000, 150000, 200000, 300000,
];

function computeVipLevelFromPoints(points) {
  const pts = Math.max(0, Number(points) || 0);
  let level = 0;
  for (const req of VIP_POINT_THRESHOLDS) {
    if (pts >= req) level += 1;
    else break;
  }
  return level;
}

function resolveAccountVipLevel(account, isBot) {
  if (account) {
    if (account.vipPoints !== undefined && account.vipPoints !== null) {
      return computeVipLevelFromPoints(account.vipPoints);
    }
    if (account.vipLevel !== undefined && account.vipLevel !== null) {
      return clamp(Math.round(Number(account.vipLevel)), 0, 12);
    }
  }
  return isBot ? 2 : 0;
}

function resolveAccountMilitaryStar(account, isBot) {
  if (account) {
    if (account.militaryStar !== undefined && account.militaryStar !== null) {
      return Math.max(0, Math.round(Number(account.militaryStar)));
    }
    if (Array.isArray(account.tanks) && account.tanks.length > 0) {
      let total = 0;
      for (const t of account.tanks) {
        if (t && Number(t.m_contType || 0) === 0) {
          total += Math.max(1, Number(t.m_level) || 1);
        }
      }
      if (total > 0) return total;
    }
  }
  return isBot ? 2 : 5;
}

function safeInt16(v) {
  return clamp(Math.round(safeNum(v, 0)), -32768, 32767);
}

const SUPPORTED_HALO_MIN = 5500002;
const SUPPORTED_HALO_MAX = 5500008;
const DEFAULT_HALO_ITEM_ID = 7003002;

function normalizeHaloId(rawHaloId) {
  const n = Math.round(safeNum(rawHaloId, 0));
  if (!n || n <= 0 || n === DEFAULT_HALO_ITEM_ID) return 0;
  if (n >= SUPPORTED_HALO_MIN && n <= SUPPORTED_HALO_MAX) return n;
  return 0;
}

const _clientNpcTemplatesCache = new Map();

function resolveClientAssetMapId(mapId) {
  const idx = getAssetIndex();
  const rel = idx.maps && idx.maps[String(mapId)];
  if (typeof rel === 'string' && rel) {
    const m = rel.match(/(\d+)$/);
    if (m) return Number(m[1]);
  }
  return 0;
}

function getClientMapNpcTemplates(mapId) {
  const key = Number(mapId) || 0;
  if (!key) return null;
  if (_clientNpcTemplatesCache.has(key)) return _clientNpcTemplatesCache.get(key);
  let out = null;
  try {
    const idx = getAssetIndex();
    const rel = idx.maps && idx.maps[String(key)];
    const candidates = [];
    if (typeof rel === 'string' && rel) candidates.push(path.join(ASSET_DIR, rel, 'map.json'));
    candidates.push(path.join(ASSET_DIR, 'm', String(key), 'map.json'));
    for (const fp of candidates) {
      if (fs.existsSync(fp)) {
        const doc = JSON.parse(fs.readFileSync(fp, 'utf8'));
        const tpls = doc && doc.visual && doc.visual.npc_templates;
        if (tpls && typeof tpls === 'object') {
          out = tpls;
          break;
        }
      }
    }
  } catch (_) {}
  _clientNpcTemplatesCache.set(key, out);
  return out;
}

/**
 * Normalize map layout from server/game_data.js or directly from map.json fallback.
 */
function resolveMapLayout(gameData, rawMapId) {
  const mapId = Math.round(safeNum(rawMapId, 4)) || 4;
  const cosmicFloor = mapId > COSMIC_BASE && mapId <= COSMIC_BASE + 30 ? mapId - COSMIC_BASE : 0;
  let pveScript = null;
  if (gameData && typeof gameData.getPveMapScript === 'function') {
    try {
      pveScript = gameData.getPveMapScript(mapId);
    } catch (_) {}
  }
  const mapMetaLookup = gameData && typeof gameData.getMap === 'function' ? gameData.getMap(mapId) : null;
  const clientAssetMapId = resolveClientAssetMapId(mapId);
  const baseMapId =
    cosmicFloor > 0
      ? COSMIC_MAPS[cosmicFloor] || 504
      : pveScript && pveScript.isHard && pveScript.canonicalMapId > 0
      ? Number(pveScript.canonicalMapId)
      : mapMetaLookup && Number(mapMetaLookup.baseMapId) > 0
      ? Number(mapMetaLookup.baseMapId)
      : clientAssetMapId > 0
      ? clientAssetMapId
      : mapId;

  // Prefer the exact map geometry that the Godot client loads (e.g. Hard PVE 5211/5401-5403 own map.json,
  // Guild Boss 40101-40103 -> m/40002, training aliases -> m/<id>) before falling back to baseMapId!
  const layoutCandidates =
    cosmicFloor > 0
      ? [baseMapId]
      : Array.from(new Set([clientAssetMapId || mapId, mapId, baseMapId].filter((id) => id > 0)));

  if (gameData && typeof gameData.getMapLayout === 'function') {
    try {
      let layout = null;
      let resolvedLayoutMapId = baseMapId;
      for (const cid of layoutCandidates) {
        const cand = gameData.getMapLayout(cid);
        if (cand && cand.width > 0 && cand.height > 0) {
          // Guard against gameData returning default 1800x1368 fallback when client maps to a distinct arena (e.g. 40101 -> 40002)
          if (cid === mapId && clientAssetMapId > 0 && clientAssetMapId !== mapId && !fs.existsSync(path.join(ASSET_DIR, 'm', String(mapId), 'map.json'))) {
            continue;
          }
          layout = cand;
          resolvedLayoutMapId = cid;
          break;
        }
      }
      if (layout && layout.width > 0 && layout.height > 0) {
        const extra = { resolvedLayoutMapId };
        if (baseMapId !== mapId) extra.baseMapId = baseMapId;
        if (cosmicFloor > 0) {
          Object.assign(extra, {
            cosmicFloor,
            baseMapId,
            modeKey: 'cosmic',
            duration: cosmicFloor % 5 === 0 ? 600 : 300,
          });
        }
        if (pveScript && pveScript.isHard) {
          Object.assign(extra, {
            baseMapId,
            isHard: true,
            difficultyScale: Number(pveScript.difficultyScale || 1.45),
            mapType: 2,
          });
        }
        return normalizeMapLayout({ ...layout, ...extra }, mapId, gameData);
      }
    } catch (_) {}
  }

  if (_fallbackMapCache.has(mapId)) return _fallbackMapCache.get(mapId);

  let doc = null;
  const idx = getAssetIndex();
  const relFolder = idx.maps && idx.maps[String(baseMapId)];
  const candidates = [];
  if (relFolder) candidates.push(path.join(ASSET_DIR, relFolder, 'map.json'));
  candidates.push(path.join(ASSET_DIR, 'm', String(baseMapId), 'map.json'));
  candidates.push(path.join(CLIENT_DIR, 'assets', 'map4', 'map.json'));

  for (const fp of candidates) {
    if (fs.existsSync(fp)) {
      try {
        doc = JSON.parse(fs.readFileSync(fp, 'utf8'));
        break;
      } catch (_) {}
    }
  }

  const header = (doc && doc.header) || {};
  const visual = (doc && doc.visual) || {};
  const templates = visual.npc_templates || {};
  const width = Number(header.mapWidth) || 1800;
  const height = Number(header.mapHeight) || 1368;
  const cols = Math.floor(width / 24);
  const rows = Math.floor(height / 24);

  const blockedGrid = new Set();
  const wallGrid = new Set();
  const bushByGrid = new Map();
  const blocks = [];
  const flags = [];
  const staticNpcs = [];
  const camp1 = [];
  const camp2 = [];
  const respawn1 = [];
  const respawn2 = [];
  const airDropPoints = [];
  const portals = [];
  const zones = [];
  let createRules = [];
  let waves = [];
  let props = [];
  let paths = [];
  let findPathLogic = [];

  if (doc && Array.isArray(doc.chunks)) {
    for (const c of doc.chunks) {
      const data = c.data || {};
      if (c.tag === 1 && Array.isArray(data.blocks)) {
        for (const b of data.blocks) {
          blocks.push({
            centerX: b.centerX,
            centerY: b.centerY,
            width: b.width,
            height: b.height,
            x1: b.centerX - b.width / 2,
            y1: b.centerY - b.height / 2,
            x2: b.centerX + b.width / 2,
            y2: b.centerY + b.height / 2,
            blockType: b.blockType || 0,
          });
        }
      }
      if (c.tag === 2 && Array.isArray(data.npcs)) {
        for (const n of data.npcs) {
          const tpl = templates[String(n.templetId)] || {};
          const npcType = Number(tpl.iType || 1);
          const hp = Number(tpl.iHp !== undefined ? tpl.iHp : -1);
          staticNpcs.push({
            instanceId: Number(n.nInstanceId),
            templateId: Number(n.templetId),
            camp: Number(n.iCamp || 0),
            x: Math.round(Number(n.iCenterX)),
            y: Math.round(Number(n.iCenterY)),
            propId: Number(n.nPropId || tpl.nPropsId || 0),
            hp,
            maxHp: hp,
            attack: Number(tpl.iAttack || 120),
            width: Number(tpl.iWidth || 72),
            height: Number(tpl.iHeight || 72),
            npcType,
            intervalMs: Number(tpl.nInterval || 1200),
            alertRange: Number(tpl.iAlertRange || 460),
            antiStealthRange: Number(tpl.iAntiStealthRange || 0),
            isBase: npcType === 3,
            isTower: npcType === 4,
            isDestructible: hp > 0 && ![51, 52, 53].includes(npcType),
            isMarker: [51, 52, 53].includes(npcType),
            deathScripts: Array.isArray(n.deathScripts) ? n.deathScripts : [],
          });
        }
      }
      if (c.tag === 3 && Array.isArray(data.points)) {
        for (const pt of data.points) {
          const item = { x: Math.round(pt.iCenterX), y: Math.round(pt.iCenterY) };
          if (pt.iCamp === 1) camp1.push(item);
          else if (pt.iCamp === 2) camp2.push(item);
        }
      }
      if (c.tag === 4 && Array.isArray(data.points)) {
        for (const pt of data.points) {
          const item = { x: Math.round(pt.iCenterX), y: Math.round(pt.iCenterY), index: Number(pt.iIndex || 0) };
          if (pt.iCamp === 1) respawn1.push(item);
          else if (pt.iCamp === 2) respawn2.push(item);
        }
      }
      if (c.tag === 5 && Array.isArray(data.points)) {
        for (const pt of data.points) {
          airDropPoints.push({
            x: Math.round(Number(pt.iCenterX) || 0),
            y: Math.round(Number(pt.iCenterY) || 0),
            camp: Number(pt.iCamp) || 0,
          });
        }
      }
      if (c.tag === 6 && Array.isArray(data.grids)) {
        for (const g of data.grids) {
          const id = Number(g.instanceId);
          const gi = Number(g.gridIndex);
          if (id === -1 || id === -2) {
            blockedGrid.add(gi);
            if (id === -1) wallGrid.add(gi);
          } else if (id <= -3 && id >= -256) {
            bushByGrid.set(gi, id);
          }
        }
      }
      if (c.tag === 7 && Array.isArray(data.flags)) {
        for (const f of data.flags) {
          flags.push({
            index: Number(f.iIndex || 0),
            camp: Number(f.iCamp || 0),
            x: Math.round(Number(f.iCenterX)),
            y: Math.round(Number(f.iCenterY)),
            radius: 144,
            controlSecond: Number(f.iControlSecond || 4),
            awardPoint: Number(f.iControlAwardPoint || 25),
            lock: Number(f.iIsLock || 0),
          });
        }
      }
      if (c.tag === 8 && Array.isArray(data.zones)) {
        for (let zi = 0; zi < data.zones.length; zi++) {
          const z = data.zones[zi];
          const bx = Number(z.beginX !== undefined ? z.beginX : z.x1 !== undefined ? z.x1 : (z.iCenterX || 0) - (z.iWidth || 120) / 2);
          const by = Number(z.beginY !== undefined ? z.beginY : z.y1 !== undefined ? z.y1 : (z.iCenterY || 0) - (z.iHeight || 120) / 2);
          const zw = Number(z.width !== undefined ? z.width : z.iWidth || 120);
          const zh = Number(z.height !== undefined ? z.height : z.iHeight || 120);
          const scripts = Array.isArray(z.scripts) ? z.scripts : [];
          zones.push({
            ...z,
            id: z.nId != null ? Number(z.nId) : z.id != null ? Number(z.id) : zi,
            x1: bx,
            y1: by,
            x2: bx + zw,
            y2: by + zh,
            centerX: Math.round(bx + zw / 2),
            centerY: Math.round(by + zh / 2),
            scripts,
          });
        }
      }
      if (c.tag === 9) {
        if (Array.isArray(data.npcCreateRules)) createRules = data.npcCreateRules;
        if (Array.isArray(data.paths)) paths = data.paths;
        if (Array.isArray(data.findPathLogic)) findPathLogic = data.findPathLogic;
      }
      if (c.tag === 10 && Array.isArray(data.waves)) {
        waves = data.waves;
      }
      if (c.tag === 11 && Array.isArray(data.props)) {
        props = data.props;
      }
      if (c.tag === 13 && Array.isArray(data.portals)) {
        for (const p of data.portals) portals.push(p);
      }
    }
  }

  for (const ew of EXTRA_WALLS[baseMapId] || []) {
    for (let y = ew.y; y < ew.y + ew.h; y += 24) {
      for (let x = ew.x; x < ew.x + ew.w; x += 24) {
        const gi = Math.floor(y / 24) * cols + Math.floor(x / 24);
        blockedGrid.add(gi);
        wallGrid.add(gi);
      }
    }
  }

  const clientInfo = getClientMapMeta(baseMapId);
  const layout = normalizeMapLayout(
    {
      id: mapId,
      baseMapId,
      cosmicFloor,
      width,
      height,
      gridSize: 24,
      cols,
      rows,
      gameMode: Number(header.gameMode || 0),
      modeType: Number(clientInfo.modeType || 0),
      mapType: cosmicFloor > 0 ? 11 : Number(clientInfo.type || 1),
      modeKey: cosmicFloor > 0 ? 'cosmic' : '',
      rounds: Number(clientInfo.rounds || 0),
      duration: cosmicFloor > 0 ? (cosmicFloor % 5 === 0 ? 600 : 300) : Number(header.gameSecond || 240),
      killTarget: Number(header.killNum || 0),
      winTarget: Number(clientInfo.win || header.killNum || 0),
      losRange: Number(visual.los_range || 840),
      blocks,
      blockedGrid,
      wallGrid,
      bushByGrid,
      flags,
      staticNpcs,
      spawnPoints: {
        camp1: camp1.length ? camp1 : respawn1,
        camp2: camp2.length ? camp2 : respawn2,
      },
      respawnPoints: {
        camp1: respawn1.length ? respawn1 : camp1,
        camp2: respawn2.length ? respawn2 : camp2,
      },
      airDropPoints,
      portals,
      zones,
      createRules,
      waves,
      props,
      paths,
      findPathLogic,
    },
    mapId,
    gameData
  );
  _fallbackMapCache.set(mapId, layout);
  return layout;
}

function normalizeMapLayout(raw, mapId, gameData) {
  const clientInfo = getClientMapMeta(mapId);
  const mapMeta = gameData && typeof gameData.getMap === 'function' ? gameData.getMap(mapId) : null;

  const width = Number(raw.width) || 1800;
  const height = Number(raw.height) || 1368;
  const cols = Number(raw.cols) || Math.floor(width / 24);
  const rows = Number(raw.rows) || Math.floor(height / 24);

  const blockedGrid =
    raw.blockedGrid instanceof Set
      ? new Set(raw.blockedGrid)
      : new Set(Array.isArray(raw.blockedGrid) ? raw.blockedGrid : []);
  const wallGrid =
    raw.wallGrid instanceof Set
      ? new Set(raw.wallGrid)
      : new Set(Array.isArray(raw.wallGrid) ? raw.wallGrid : []);
  const bushByGrid =
    raw.bushByGrid instanceof Map
      ? new Map(raw.bushByGrid)
      : new Map();
  if (bushByGrid.size === 0 && Array.isArray(raw.bushes)) {
    for (const b of raw.bushes) {
      if (b && b.gridIndex !== undefined) bushByGrid.set(Number(b.gridIndex), Number(b.bushId || -3));
    }
  }

  const blocks = Array.isArray(raw.blocks) ? raw.blocks : [];
  if (blockedGrid.size === 0 && blocks.length > 0) {
    for (const b of blocks) {
      const x1 = b.x1 !== undefined ? b.x1 : b.centerX - b.width / 2;
      const y1 = b.y1 !== undefined ? b.y1 : b.centerY - b.height / 2;
      const x2 = b.x2 !== undefined ? b.x2 : b.centerX + b.width / 2;
      const y2 = b.y2 !== undefined ? b.y2 : b.centerY + b.height / 2;
      for (let y = Math.max(0, Math.floor(y1 / 24) * 24); y < Math.min(height, y2); y += 24) {
        for (let x = Math.max(0, Math.floor(x1 / 24) * 24); x < Math.min(width, x2); x += 24) {
          const gi = Math.floor(y / 24) * cols + Math.floor(x / 24);
          blockedGrid.add(gi);
          wallGrid.add(gi);
        }
      }
    }
  }

  const sp = raw.spawnPoints || {};
  const rp = raw.respawnPoints || {};
  const camp1Spawns =
    Array.isArray(sp.camp1) && sp.camp1.length
      ? sp.camp1
      : Array.isArray(rp.camp1) && rp.camp1.length
      ? rp.camp1
      : [{ x: 240, y: Math.round(height / 2) }];
  const camp2Spawns =
    Array.isArray(sp.camp2) && sp.camp2.length
      ? sp.camp2
      : Array.isArray(rp.camp2) && rp.camp2.length
      ? rp.camp2
      : [{ x: width - 240, y: Math.round(height / 2) }];

  const camp1Respawns = Array.isArray(rp.camp1) && rp.camp1.length ? rp.camp1 : camp1Spawns;
  const camp2Respawns = Array.isArray(rp.camp2) && rp.camp2.length ? rp.camp2 : camp2Spawns;

  const staticNpcs = Array.isArray(raw.staticNpcs) ? raw.staticNpcs : [];
  const flags = Array.isArray(raw.flags) ? raw.flags : [];

  const cosmicFloor = Number(raw.cosmicFloor) || (mapId > COSMIC_BASE && mapId <= COSMIC_BASE + 30 ? mapId - COSMIC_BASE : 0);
  const baseMapId = Number(raw.baseMapId) || (cosmicFloor > 0 ? COSMIC_MAPS[cosmicFloor] || 504 : mapId);
  const resolvedLayoutMapId = Number(raw.resolvedLayoutMapId) || resolveClientAssetMapId(mapId) || baseMapId;

  // Enforce EXTRA_WALLS parity (Map 1 & Map 153) matching client_godot/battle/map_data.gd:20
  const extraWallRects = EXTRA_WALLS[mapId] || EXTRA_WALLS[resolvedLayoutMapId] || EXTRA_WALLS[baseMapId] || [];
  for (const ew of extraWallRects) {
    for (let y = ew.y; y < ew.y + ew.h; y += 24) {
      for (let x = ew.x; x < ew.x + ew.w; x += 24) {
        const gi = Math.floor(y / 24) * cols + Math.floor(x / 24);
        blockedGrid.add(gi);
        wallGrid.add(gi);
      }
    }
  }
  const modeType = Number(raw.modeType || (mapMeta && mapMeta.modeType) || clientInfo.modeType || 0);
  const gameMode = Number(raw.gameMode || 0);
  const mapType = Number(raw.mapType || (mapMeta && mapMeta.mapType) || clientInfo.type || 1);
  const modeKey = cosmicFloor > 0 ? 'cosmic' : (mapMeta && mapMeta.modeKey) || raw.modeKey || '';
  const rounds = Number(raw.rounds || (mapMeta && mapMeta.rounds) || clientInfo.rounds || (modeType === 4 ? 2 : 0));

  const baseCamps = new Set();
  for (const n of staticNpcs) {
    if ((n.isBase || Number(n.npcType) === 3) && (Number(n.camp) === 1 || Number(n.camp) === 2)) {
      baseCamps.add(Number(n.camp));
    }
  }

  let clientMode = 'alive';
  if (cosmicFloor > 0 || modeKey === 'cosmic') clientMode = 'kill_ai';
  else if (mapId === 40002 || modeKey === 'world_boss') clientMode = 'world_boss';
  else if (mapId === 70 || modeKey === 'escort') clientMode = 'escort';
  else if (mapType === 7 || mapId === 80 || mapId === 81 || modeKey === 'fun') clientMode = 'happy';
  else if (modeType === 2) clientMode = 'occupy';
  else if (modeType === 3 || modeType === 7 || modeType === 10) clientMode = 'alive';
  else if (modeType === 4) clientMode = 'death';
  else if (gameMode === 4) clientMode = 'alive';
  else if (gameMode === 3 || mapType === 2 || mapType === 11 || mapType === 16) clientMode = 'kill_ai';
  else if (flags.length > 0) clientMode = 'occupy';
  else if (baseCamps.size >= 2) clientMode = 'home';
  else clientMode = 'alive';

  const rawDur = Number(raw.duration || (mapMeta && mapMeta.durationSec) || 0);
  const duration = cosmicFloor > 0
    ? (cosmicFloor % 5 === 0 ? 600 : 300)
    : clientMode === 'world_boss'
    ? clamp(rawDur > 0 && rawDur <= 600 ? rawDur : 300, 60, 600)
    : clientMode === 'kill_ai'
    ? Math.max(900, rawDur || 900)
    : clientMode === 'occupy' && mapId === 37
    ? 600
    : Math.max(
        60,
        rawDur || (clientMode === 'home' || clientMode === 'escort' ? 900 : 240)
      );

  let winTarget = Number(raw.winTarget || (mapMeta && mapMeta.winParam) || clientInfo.win || raw.killTarget || 0);
  if (clientMode === 'alive' && winTarget <= 0) winTarget = 25;
  if (clientMode === 'occupy' && winTarget <= 0) winTarget = 1000;

  return {
    id: mapId,
    baseMapId,
    resolvedLayoutMapId,
    cosmicFloor,
    name: cosmicFloor > 0 ? `Bí Cảnh Vũ Trụ No.${cosmicFloor}` : ((mapMeta && mapMeta.name) || clientInfo.name || `Bản đồ ${mapId}`),
    width,
    height,
    gridSize: 24,
    cols,
    rows,
    gameMode,
    modeType,
    mapType,
    modeKey,
    clientMode,
    rounds: rounds > 0 ? rounds : 2,
    duration,
    killTarget: winTarget,
    winTarget,
    lifeCount: Number(raw.lifeCount || (mapMeta && mapMeta.lifeCount) || -1),
    losRange: Number(raw.losRange || (mapMeta && mapMeta.visualRange) || 840) || 840,
    blocks,
    blockedGrid,
    wallGrid,
    bushByGrid,
    flags,
    staticNpcs,
    spawnPoints: { camp1: camp1Spawns, camp2: camp2Spawns },
    respawnPoints: { camp1: camp1Respawns, camp2: camp2Respawns },
    airDropPoints: Array.isArray(raw.airDropPoints) ? raw.airDropPoints : [],
    portals: Array.isArray(raw.portals) ? raw.portals : [],
    zones: Array.isArray(raw.zones) ? raw.zones : [],
    createRules: Array.isArray(raw.npcCreateRules) ? raw.npcCreateRules : Array.isArray(raw.createRules) ? raw.createRules : [],
    npcCreateRules: Array.isArray(raw.npcCreateRules) ? raw.npcCreateRules : Array.isArray(raw.createRules) ? raw.createRules : [],
    waves: Array.isArray(raw.waves) ? raw.waves : [],
    props: Array.isArray(raw.props) ? raw.props : [],
    paths: Array.isArray(raw.paths) ? raw.paths : [],
    findPathLogic: Array.isArray(raw.findPathLogic) ? raw.findPathLogic : [],
    isHard: Boolean(raw.isHard),
    difficultyScale: Number(raw.difficultyScale || 1),
  };
}

// ============================================================================
// BattleSession — Authoritative 20Hz Multiplayer Battle Simulation
// ============================================================================
const HAPPY_BLOCK_SET_80 = new Set([2404, 2405, 2406, 2407, 2408, 2409]);
const HAPPY_BLOCK_SET_81 = new Set([2421, 2422, 2424]);

class BattleSession {
  constructor(options = {}) {
    this.sceneId = Number(options.sceneId) || globalSceneIdSeq++;
    this.roomId = Number(options.roomId) || 0;
    this.mapId = Number(options.mapId) || 4;
    this.roomType = Number(options.roomType) || 1;
    this.name = String(options.name || `Trận #${this.sceneId}`);
    this.config = options.config || {};
    this.maxPlayers = Number(options.maxPlayers || this.config.maxPlayers) || 10;
    this.gameData = options.gameData || loadDefaultGameData();
    skillEngine.syncStatusConstants(this.gameData);
    this.territorySlot = Number(options.territorySlot || this.config.territorySlot || 0);
    this._emptyFired = false;
    this.battleExpThresholds = this._buildBattleExpThresholds();

    this.onBattleEnd = typeof options.onBattleEnd === 'function' ? options.onBattleEnd : null;
    this.onPlayerExit = typeof options.onPlayerExit === 'function' ? options.onPlayerExit : null;
    this.onEmpty = typeof options.onEmpty === 'function' ? options.onEmpty : null;
    this.onBuyLife = typeof options.onBuyLife === 'function' ? options.onBuyLife : null;
    this.hostOid = Number(
      options.hostOid ||
        (Array.isArray(options.players) && options.players[0] && options.players[0].accountOid) ||
        0
    );
    this.onWorldBossDamage = typeof options.onWorldBossDamage === 'function' ? options.onWorldBossDamage : null;
    this.worldBossOpts = options.worldBoss || null;
    this.onGuildBossDamage = typeof options.onGuildBossDamage === 'function' ? options.onGuildBossDamage : null;
    this.guildBossOpts = options.guildBoss || null;

    this.map = resolveMapLayout(this.gameData, this.mapId);
    // Per-battle isolated grid copies + O(1) TypedArray bitmaps so dynamic destruction never mutates shared map cache!
    this.blockedGrid = new Set(this.map.blockedGrid);
    this.wallGrid = new Set(this.map.wallGrid);
    this._gridCols = this.map.cols;
    this._gridRows = this.map.rows;
    this._gridLen = Math.max(0, this._gridCols * this._gridRows);
    this.blockedBitmap = new Uint8Array(this._gridLen);
    this.wallBitmap = new Uint8Array(this._gridLen);
    this.bushArray = new Int16Array(this._gridLen);
    for (const gi of this.blockedGrid) {
      if (gi >= 0 && gi < this._gridLen) this.blockedBitmap[gi] = 1;
    }
    for (const gi of this.wallGrid) {
      if (gi >= 0 && gi < this._gridLen) this.wallBitmap[gi] = 1;
    }
    this._hasBushes = Boolean(this.map.bushByGrid && this.map.bushByGrid.size > 0);
    if (this._hasBushes) {
      for (const [gi, bid] of this.map.bushByGrid.entries()) {
        if (gi >= 0 && gi < this._gridLen) this.bushArray[gi] = bid;
      }
    }
    this._indestructibleObstacles = [];
    this._solidStaticNpcs = [];
    this._towers = [];
    this.cosmicFloor =
      Number(this.map.cosmicFloor) ||
      (this.mapId > COSMIC_BASE && this.mapId <= COSMIC_BASE + 30 ? this.mapId - COSMIC_BASE : 0);
    this.mode = this.config.modeOverride || this.map.clientMode;

    if (this.roomType === 14 || this.guildBossOpts) {
      this.mode = 'guild_boss';
    } else if (this.cosmicFloor > 0) {
      this.mode = 'kill_ai';
    } else if (this.roomType === 100) {
      this.mode = 'happy';
    } else if ([3, 4, 8, 50, 51, 52, 53].includes(this.roomType) && this.mode === 'alive' && this.map.mapType !== 1) {
      this.mode = 'kill_ai';
    }

    this.started = false;
    this.ended = false;
    this.createdAtMs = Date.now();
    this.startTimeMs = 0;
    this.startedAtSec = 0;
    this.endedAtSec = 0;
    this.timer = null;
    this.loadGraceTimer = null;
    this.roundTimer = null;
    this.emptyGraceTimer = null;

    this.tickMs = clamp(Number(this.config.tickMs) || 50, 20, 100); // 20Hz default
    this.loadGraceMs = this.config.loadGraceMs !== undefined ? Number(this.config.loadGraceMs) : 12000;
    this.reconnectGraceMs =
      this.config.reconnectGraceMs !== undefined ? Number(this.config.reconnectGraceMs) : 90000;
    this.disconnectAiTakeoverMs =
      this.config.disconnectAiTakeoverMs !== undefined ? Number(this.config.disconnectAiTakeoverMs) : 15000;
    this.respawnMs = Number(this.config.respawnMs) || 5000;
    this.pveBuyLifeGraceMs =
      this.config.pveBuyLifeGraceMs !== undefined ? Number(this.config.pveBuyLifeGraceMs) : 12000;
    this.durationSec = Number(this.config.durationSec) || this.map.duration;
    this.killTarget = Number(this.config.killTarget) || this.map.winTarget || (this.mode === 'occupy' ? 1000 : 25);
    this.maxRounds = Number(this.config.maxRounds) || this.map.rounds || 2;
    this.botMode = this.config.botMode || 'normal';

    // Connected human clients & observers
    this.humans = new Map();
    this.observers = new Map();

    // Entities
    this.tanks = new Map();
    this.skinFxMap = skillEngine.buildSkinEffectMap(this.gameData);
    this.staticNpcs = new Map();
    this.aiNpcs = new Map();
    this.sceneItems = new Map(); // objId (4 << 26) -> SceneItem pickup / visual zone
    this.bullets = new Map();
    this.activeZones = [];
    this.windwalls = [];
    this.pendingShots = [];
    this.pendingAirdrops = [];

    // Mode states
    this.redKills = 0;
    this.blueKills = 0;
    this.firstBloodDone = false;
    this.overtime = false;
    this.overtimeSec = 0;

    // Occupy state
    this.flags = [];
    this.aScore = 0;
    this.bScore = 0;
    this._lastOccupySyncAt = 0;
    this._lastOccupyScoreAt = 0;

    // Death Rounds & Shrink Zone state (Maps 30 & 40)
    this.aWins = 0;
    this.bWins = 0;
    this.roundIndex = 1;
    this.roundStartedAtMs = 0;
    this.roundTransitioning = false;
    this.roundFreezeUntil = 0;
    this.deathRoundDurationMs = Number(this.config.deathRoundDurationMs) || 150000;
    this.deathRadiationSteps = new Map();
    this.shrinkCenter = this.mapId === 40 ? { x: 1092, y: 840 } : { x: 1092, y: 852 };
    this.shrinkRadius = 250;
    this.collapseAtMs = Number(this.config.collapseAtMs) || 60000;
    this.shrinkWarned = false;
    this.shrinkActive = false;
    this._lastShrinkTickAt = 0;
    this.baseRobotNextWaveAt = 0;
    this.worldBossBeams = [];

    // PVE wave & Phase 6 scripted encounter state
    this.nextAiNpcSeq = 1;
    this.nextSceneItemSeq = 1;
    this.pveScript =
      this.mode === 'kill_ai' && this.gameData && typeof this.gameData.getPveMapScript === 'function'
        ? this.gameData.getPveMapScript(this.map.baseMapId || this.mapId)
        : null;
    this.pveWaves = [];
    this.pveZones = [];
    this.currentWaveIdx = 0;
    this.nextWaveAt = 0;
    this.pveDefeatDeadline = 0;
    this.pveExpectedDamage = 0;

    // Phase 6 Special Map Hazards state (Maps 1, 17, 18, 20, 21, 35, 36, 40, 170)
    this.mapHazards =
      this.gameData && typeof this.gameData.getMapHazards === 'function'
        ? this.gameData.getMapHazards(this.map.baseMapId || this.mapId)
        : null;
    this.hazardState = {
      pendingTotemRespawns: [],
      pendingTornadoes: [],
      activeTornadoes: [],
      mascots: [],
      mapEscorts: [],
      energyPillars: [],
      electricTowers: [],
      vents: null,
      radiationActive: false,
      lastRadiationTickAt: 0,
      lastQuicksandTickAt: 0,
    };

    // Escort Mode (Map 70) state
    this.bombCarts = [];

    // World Boss Mode (Map 40002) & Guild Boss Mode (roomType=14) state
    this.worldBoss = null;
    this.guildBoss = null;

    // Map Portals (tag 13) & Airdrops (tag 5)
    this.portals = new Map();
    this._nextAirdropAt = 0;
    this._nextHappyCardAt = 0;

    // Happy FFA state
    this.happyScores = new Map();
    this.happyLeaderId = 0;

    // Surrender vote state per camp
    this.surrenderVotes = new Map();

    // Periodic timers inside tick
    this._lastRegenAt = 0;
    this._lastPassiveExpAt = 0;
    this._lastStatSyncAt = 0;
    this._tickErrorLogged = false;

    // Initialize world interactables, modes, and players
    this._initStaticNpcs();
    this._initFlags();
    this._initPortals();
    this._initMapHazards();
    if (this.mode === 'kill_ai') {
      this._initPveWaves();
    } else if (this.mode === 'escort') {
      this._initEscortCarts();
    } else if (this.mode === 'world_boss') {
      this._initWorldBoss();
    } else if (this.mode === 'guild_boss') {
      this._initGuildBoss();
    }

    this._initPlayers(options.players || []);
    for (const ob of options.observers || []) {
      if (ob && ob.accountOid && ob.session) {
        this.observers.set(Number(ob.accountOid), {
          accountOid: Number(ob.accountOid),
          session: ob.session,
          name: ob.name || 'Khán giả',
          loaded: false,
        });
      }
    }

    if (this.loadGraceMs > 0) {
      this.loadGraceTimer = setTimeout(() => {
        this.loadGraceTimer = null;
        if (!this.started && !this.ended && this._connectedHumanCount() > 0) {
          this.start();
        }
      }, this.loadGraceMs);
      if (this.loadGraceTimer && typeof this.loadGraceTimer.unref === 'function') {
        this.loadGraceTimer.unref();
      }
    }
  }

  // ==========================================================================
  // Initialization helpers
  // ==========================================================================
  _buildBattleExpThresholds() {
    if (this.gameData && typeof this.gameData.getBattleExpTable === 'function') {
      try {
        const rows = this.gameData.getBattleExpTable(1);
        if (Array.isArray(rows) && rows.length >= 10) {
          const sorted = rows.slice().sort((a, b) => Number(a.level) - Number(b.level));
          const reqs = [0];
          for (const r of sorted) {
            const inc = Math.max(0, Number(r.exp) || 0);
            if (inc > 0) reqs.push(inc);
          }
          if (reqs.length >= 10) return reqs;
        }
      } catch (_) {}
    }
    return DEFAULT_BATTLE_EXP_REQ;
  }

  _initStaticNpcs() {
    // Load authoritative client map.json visual.npc_templates so server static NPC footprints (iWidth/iHeight/iType)
    // match client_godot/battle/map_data.gd:187-194 100% (fixes invisible 72x72 floor props & 24px tower desyncs!)
    const cliNpcTemplates = getClientMapNpcTemplates(this.map.resolvedLayoutMapId || this.map.baseMapId || this.map.id);
    const scriptGateIds = pveEngine.collectScriptGateInstances(this.map);
    const isOrdinarySceneryTpl = (tid) =>
      (tid >= 2000 && tid <= 2041) || (tid >= 3004 && tid <= 3009) || tid === 5030 || tid === 5031 || tid === 9003;

    for (const entry of this.map.staticNpcs) {
      const objId = (STATIC_NPC_MASK | (Number(entry.instanceId) & 0x01ffffff)) >>> 0;
      const tplIdNum = Number(entry.templateId);
      const tplData =
        this.gameData && typeof this.gameData.getNpcTemplate === 'function'
          ? this.gameData.getNpcTemplate(tplIdNum)
          : null;
      const cliTpl = cliNpcTemplates && cliNpcTemplates[String(tplIdNum)];

      const npcType = Number(
        (cliTpl && cliTpl.iType !== undefined ? cliTpl.iType : undefined) ??
          (entry.npcType !== undefined ? entry.npcType : undefined) ??
          (tplData && tplData.type !== undefined ? tplData.type : 1)
      );
      const isBase = Boolean(entry.isBase || (tplData && tplData.isBase) || npcType === 3);
      const isTower = Boolean(entry.isTower || (tplData && tplData.isTower) || npcType === 4);
      const isMarker = Boolean(entry.isMarker || (tplData && tplData.isMarker) || [51, 52, 53].includes(npcType));

      let hp = Number(entry.hp !== undefined ? entry.hp : tplData ? tplData.hp : -1);
      if (isBase && hp <= 0) hp = 12000;
      if (isTower && hp <= 0) hp = 4500;
      const wPx = cliTpl
        ? Number(cliTpl.iWidth || 0)
        : entry.width !== undefined && entry.width !== null
        ? Number(entry.width)
        : tplData && tplData.width !== undefined && tplData.width !== null
        ? Number(tplData.width)
        : 0;
      const hPx = cliTpl
        ? Number(cliTpl.iHeight || 0)
        : entry.height !== undefined && entry.height !== null
        ? Number(entry.height)
        : tplData && tplData.height !== undefined && tplData.height !== null
        ? Number(tplData.height)
        : 0;
      const isInvisibleTrigger = tplIdNum === 4317;
      const isZeroSizeFloor = wPx <= 0 || hPx <= 0;
      const isIndestructibleScenery = !isBase && !isTower && hp >= 10000;
      const isPveGate = Boolean(
        this.mode === 'kill_ai' &&
          !this.cosmicFloor &&
          scriptGateIds.has(Number(entry.instanceId)) &&
          pveEngine.PVE_SCRIPT_GATE_TPLS.has(tplIdNum) &&
          !isMarker &&
          !isInvisibleTrigger &&
          !isZeroSizeFloor
      );
      const isDestructible = hp > 0 && !isMarker && !isPveGate && !isInvisibleTrigger && !isZeroSizeFloor && !isIndestructibleScenery;
      const npcName = (tplData && tplData.name) || (isBase ? 'Căn Cứ' : isTower ? 'Pháo Đài' : `NPC ${tplIdNum}`);
      const isExplosive = Boolean(
        entry.isExplosive ||
          (tplData && tplData.isExplosive) ||
          npcType === 5 ||
          /thùng.*nổ|thuốc nổ|thùng dầu|nhiên liệu\(nổ\)|bom/i.test(npcName)
      );
      const isHealStation = Boolean(entry.isHealStation || (tplData && tplData.isHealStation) || npcType === 6);
      // Official 4-hit rule applies strictly to ordinary destructible scenery (map_objects.py:15),
      // never to PVE script gates, factories (5019), explosive barrels, or bases/towers!
      const isOrdinaryObstacle = Boolean(
        npcType === 1 &&
          isDestructible &&
          !isExplosive &&
          !isBase &&
          !isTower &&
          isOrdinarySceneryTpl(tplIdNum)
      );
      const isObstacle = Boolean(!isMarker && !isInvisibleTrigger && !isZeroSizeFloor);
      const atkVal = Math.max(80, Number(entry.attack || (tplData && tplData.attack) || 160));
      const deathDamage = isExplosive
        ? Math.max(220, Number(entry.deathDamage || (tplData && tplData.deathDamage) || atkVal * 3))
        : 0;
      const deathRadius = isExplosive
        ? clamp(Number(entry.deathRadius || (tplData && tplData.deathRadius) || 144), 96, 280)
        : 0;
      const healRadius = isHealStation
        ? clamp(Number(entry.healRadius || (tplData && tplData.healRadius) || 144), 84, 260)
        : 0;
      const cx = Math.round(Number(entry.x));
      const cy = Math.round(Number(entry.y));
      const gridCells = [];
      if (wPx > 0 && hPx > 0 && !isMarker) {
        const c1 = Math.max(0, Math.floor((cx - wPx / 2) / 24));
        const c2 = Math.min(this.map.cols - 1, Math.floor((cx + wPx / 2 - 1) / 24));
        const r1 = Math.max(0, Math.floor((cy - hPx / 2) / 24));
        const r2 = Math.min(this.map.rows - 1, Math.floor((cy + hPx / 2 - 1) / 24));
        for (let r = r1; r <= r2; r++) {
          for (let c = c1; c <= c2; c++) {
            gridCells.push(r * this.map.cols + c);
          }
        }
      }

      const staticNpcObj = {
        id: objId,
        instanceId: Number(entry.instanceId),
        templateId: Number(entry.templateId),
        name: npcName,
        camp: Number(entry.camp || 0),
        x: cx,
        y: cy,
        hp,
        maxHp: hp,
        shield: 0,
        attack: atkVal,
        effectiveAttack: atkVal,
        effectiveArmor: Number((tplData && tplData.bdArmor) || 50),
        effectiveEgArmor: Number((tplData && tplData.bdArmor) || 50),
        width: wPx,
        height: hPx,
        halfW: wPx * 0.5,
        halfH: hPx * 0.5,
        tankHalfW: (72 + wPx) * 0.5,
        tankHalfH: (72 + hPx) * 0.5,
        npcType,
        intervalMs: Number(entry.intervalMs || (tplData && tplData.intervalMs) || 1200),
        alertRange: Number(entry.alertRange || (tplData && tplData.alertRange) || 460),
        antiStealthRange: Number(entry.antiStealthRange || (tplData && tplData.antiStealthRange) || 0),
        propId: Number(entry.propId || (tplData && tplData.propsId) || 1),
        score: Number((tplData && tplData.score) || (isBase ? 500 : isTower ? 200 : 20)),
        expReward: Number((tplData && tplData.singleBattleExp) || (isTower ? 180 : 40)),
        campExpReward: Number((tplData && tplData.campBattleExp) || (isTower ? 120 : 0)),
        armorK: 300,
        isBase,
        isTower,
        isRepairBox: isHealStation,
        isHealStation,
        healRadius,
        isExplosive,
        isObstacle,
        isOrdinaryObstacle,
        deathDamage,
        deathRadius,
        gridCells,
        isDestructible,
        isPveGate,
        damageImmune: isPveGate || isInvisibleTrigger || isZeroSizeFloor || isIndestructibleScenery,
        deathScripts: Array.isArray(entry.deathScripts) ? entry.deathScripts : [],
        isMarker,
        isStaticNpc: true,
        dead: false,
        aimTargetId: 0,
        nextFireAt: 0,
        buffs: new Map(),
      };
      this.staticNpcs.set(objId, staticNpcObj);
      if (isObstacle) {
        this._solidStaticNpcs.push(staticNpcObj);
        if (!isDestructible && !isBase && !isTower) {
          this._indestructibleObstacles.push(staticNpcObj);
        }
      }
      if (isTower && staticNpcObj.camp !== 0) {
        this._towers.push(staticNpcObj);
      }
    }
  }

  _initFlags() {
    this.flags = this.map.flags.map((f, idx) => ({
      index: f.index !== undefined ? Number(f.index) : idx,
      camp: Number(f.camp || 0),
      x: Math.round(Number(f.x)),
      y: Math.round(Number(f.y)),
      radius: Math.max(60, Math.min(96, Number(f.radius || 60))),
      controlSecond: Math.max(2, Number(f.controlSecond || 4)),
      awardPoint: Math.max(5, Number(f.awardPoint || 25)),
      lock: Number(f.lock || 0),
      occupy: 0,
      capturingCamp: 0,
      captureStartedAt: 0,
      scoreDueAt: 0,
      scoreTime: 0,
      lastWire: '',
    }));
  }

  _initPortals() {
    const rawPortals =
      Array.isArray(this.map.portals) && this.map.portals.length > 0
        ? this.map.portals
        : this.mapHazards && Array.isArray(this.mapHazards.portals)
        ? this.mapHazards.portals
        : [];
    for (const p of rawPortals) {
      const idx = Number(p.nIndex !== undefined ? p.nIndex : p.index);
      const tplId = Number(p.nTpltId || p.templateId || 1);
      const tpl =
        this.gameData && typeof this.gameData.getPortalTemplate === 'function'
          ? this.gameData.getPortalTemplate(tplId)
          : null;
      const destRaw = Array.isArray(p.destIndices) ? p.destIndices : Array.isArray(p.destinations) ? p.destinations : [];
      const dests = destRaw.map(Number).filter((d) => Number.isFinite(d) && d > 0);
      const initState = p.nFirstState !== undefined ? Number(p.nFirstState) : p.initialState !== undefined ? Number(p.initialState) : 1;
      const cdMs =
        p.cooldownMs !== undefined
          ? Math.max(1000, Number(p.cooldownMs))
          : Math.max(1000, Number(p.nTransferCd || 3) * 1000);
      this.portals.set(idx, {
        index: idx,
        templateId: tplId,
        x: Math.round(Number(p.iCenterX !== undefined ? p.iCenterX : p.x || 0)),
        y: Math.round(Number(p.iCenterY !== undefined ? p.iCenterY : p.y || 0)),
        radius: Math.max(48, Number(p.radius || (tpl && tpl.alertRange) || 56)),
        destIndices: dests,
        oneWay: Boolean((this.mapHazards && this.mapHazards.oneWay) || dests.length === 0),
        state: dests.length > 0 ? (initState || 1) : 0,
        cooldownMs: cdMs,
        readyAt: 0,
      });
    }
  }

  _initMapHazards() {
    const hz = this.mapHazards;
    if (!hz) return;
    if (hz.type === 'quicksand' && Array.isArray(hz.tornadoes)) {
      this.hazardState.pendingTornadoes = hz.tornadoes.map((t, i) => ({
        ...t,
        seq: i,
        spawned: false,
      }));
    }
    if (hz.type === 'death_city' && hz.vents) {
      this.hazardState.vents = {
        cfg: hz.vents,
        phase: 'idle',
        nextAt: 0,
        lastTickAt: 0,
        x: Math.round(this.map.width * 0.5),
        y: Math.round(this.map.height * 0.5),
        markerId: 0,
      };
      if (hz.radiation && Array.isArray(hz.radiation.safeCenter)) {
        this.shrinkCenter = { x: Number(hz.radiation.safeCenter[0]), y: Number(hz.radiation.safeCenter[1]) };
        this.shrinkRadius = this.mapId === 40 ? 250 : Number(hz.radiation.safeRadius || 250);
      }
    }
  }

  _initEscortCarts() {
    // Build full waypoint chains from Map 70 tag 9 paths + findPathLogic
    const pathByPair = new Map();
    for (const seg of this.map.paths || []) {
      const pts = (seg.points || []).map((pt) => ({ x: Math.round(pt.x), y: Math.round(pt.y) }));
      if (pts.length > 0) {
        pathByPair.set(`${seg.beginId}->${seg.endId}`, pts);
      }
    }

    const buildRoute = (pairs, fallbackPts) => {
      const raw = [];
      for (const [a, b] of pairs) {
        const seg = pathByPair.get(`${a}->${b}`);
        if (seg) {
          for (const pt of seg) {
            if (raw.length === 0 || raw[raw.length - 1].x !== pt.x || raw[raw.length - 1].y !== pt.y) {
              raw.push(pt);
            }
          }
        }
      }
      const list = raw.length >= 2 ? raw : fallbackPts;
      // Simplify collinear points into clean straight waypoints (matches escort_mode.py)
      if (list.length <= 2) return list;
      const simplified = [list[0]];
      for (let i = 1; i < list.length - 1; i++) {
        const prev = simplified[simplified.length - 1];
        const cur = list[i];
        const next = list[i + 1];
        if ((cur.x - prev.x) * (next.y - cur.y) !== (cur.y - prev.y) * (next.x - cur.x)) {
          simplified.push(cur);
        }
      }
      simplified.push(list[list.length - 1]);
      return simplified;
    };

    const routeCamp1 = buildRoute(
      [[1, 2], [12, 3], [3, 4], [4, 5]],
      [
        { x: 396, y: 1620 },
        { x: 1764, y: 1620 },
        { x: 1812, y: 1524 },
        { x: 1812, y: 708 },
        { x: 828, y: 708 },
        { x: 828, y: 948 },
      ]
    );
    const routeCamp2 = buildRoute(
      [[6, 7], [11, 8], [8, 9], [9, 10]],
      [
        { x: 1836, y: 324 },
        { x: 468, y: 324 },
        { x: 420, y: 420 },
        { x: 420, y: 1236 },
        { x: 1404, y: 1236 },
        { x: 1404, y: 996 },
      ]
    );

    const makeCart = (camp, route) => {
      const objId = (AI_NPC_MASK | this.nextAiNpcSeq++) >>> 0;
      let totalLength = 0;
      for (let i = 1; i < route.length; i++) {
        totalLength += Math.hypot(route[i].x - route[i - 1].x, route[i].y - route[i - 1].y);
      }
      const cart = {
        id: objId,
        templateId: 1601,
        name: camp === 1 ? 'Xe Bom Đỏ' : 'Xe Bom Xanh',
        camp,
        isAiNpc: true,
        isBombCart: true,
        ccImmune: true,
        x: route[0].x,
        y: route[0].y,
        spawnX: route[0].x,
        spawnY: route[0].y,
        dir: camp === 1 ? 3 : 7,
        hp: 7500,
        maxHp: 7500,
        shield: 0,
        attack: 0,
        effectiveAttack: 0,
        effectiveArmor: 113,
        effectiveEgArmor: 113,
        armorK: 300,
        speed: 0,
        width: 72,
        height: 72,
        dead: false,
        respawnAt: 0,
        ownerId: 0,
        buffs: new Map(),
        route,
        routeIndex: 1,
        totalLength: Math.max(1, totalLength),
        cartSpeed: 0,
        movingToIndex: -1,
        herderIds: new Set(),
        herderBuffId: 0,
        cartBuffIds: new Set(),
      };
      this.aiNpcs.set(objId, cart);
      this.bombCarts.push(cart);
    };

    makeCart(1, routeCamp1);
    makeCart(2, routeCamp2);
  }

  _initWorldBoss() {
    const wbMap =
      this.gameData && typeof this.gameData.getWorldBossMap === 'function'
        ? this.gameData.getWorldBossMap()
        : null;
    const spawns = (wbMap && Array.isArray(wbMap.world_boss_spawns) && wbMap.world_boss_spawns) || DEFAULT_WB_SPAWNS;
    const maxHp = Math.max(10000, Number((this.worldBossOpts && this.worldBossOpts.maxHp) || 500000));
    const initHp = clamp(
      Number(this.worldBossOpts && this.worldBossOpts.hp !== undefined ? this.worldBossOpts.hp : maxHp),
      1,
      maxHp
    );

    if (this.worldBossOpts && Number(this.worldBossOpts.remainingMs) > 0) {
      const remSec = Math.max(15, Math.ceil(Number(this.worldBossOpts.remainingMs) / 1000));
      this.durationSec = Math.min(this.durationSec || 300, remSec);
    }

    this.worldBoss = {
      actId: Number((this.worldBossOpts && this.worldBossOpts.actId) || 8),
      bossId: 0,
      maxHp,
      hp: initHp,
      totalDamage: 0,
      unsyncedDamage: 0,
      lastHitOid: 0,
      lastSyncAt: 0,
      spawns,
      pendingMinions: [],
      rankVec: Array.isArray(this.worldBossOpts && this.worldBossOpts.rankVec)
        ? this.worldBossOpts.rankVec.slice()
        : [],
      hazards: [],
    };
  }

  _initGuildBoss() {
    const opts = this.guildBossOpts || {};
    const maxHp = Math.max(5000, Math.round(safeNum(opts.maxHp, 300000)));
    const initHp = clamp(
      Math.round(opts.hp !== undefined ? safeNum(opts.hp, maxHp) : maxHp),
      1,
      maxHp
    );
    this.guildBoss = {
      bossId: Math.round(safeNum(opts.bossId, 1)),
      templateId: Math.round(safeNum(opts.templateId, 10001)) || 10001, // pve_boss_hp.gd GB_TEMPLATE = 10001
      name: String(opts.name || 'BOSS Quân Đoàn'),
      maxHp,
      hp: initHp,
      attack: Math.max(80, Math.round(safeNum(opts.attack, 220))),
      bossObjId: 0,
      totalDamage: 0,
      unsyncedDamage: 0,
      lastSyncAt: 0,
    };
  }

  _recomputeHappyLeader() {
    if (this.mode !== 'happy') return 0;
    let bestId = 0;
    let bestScore = 0;
    for (const [id, sc] of this.happyScores.entries()) {
      if (sc > bestScore) {
        bestScore = sc;
        bestId = id;
      }
    }
    this.happyLeaderId = bestId;
    return bestId;
  }

  _isBossTemplate(tplId) {
    return PVE_BOSS_TEMPLATES.has(Number(tplId));
  }

  getPvePatrolWaypoint(npc) {
    return pveEngine.getNextPatrolWaypoint(this, npc);
  }

  _initPveWaves() {
    pveEngine.init(this);
  }

  _getWalkableFfaSpawns(actorId = 0) {
    const raw = [
      ...(this.map.spawnPoints.camp1 || []),
      ...(this.map.spawnPoints.camp2 || []),
      ...(this.map.airDropPoints || []),
    ];
    const walkable = [];
    for (let i = 0; i < raw.length; i++) {
      const pt = raw[i];
      if (!pt) continue;
      const clear = this._findClearSpawnNear(pt.x, pt.y, i, actorId);
      if (
        this.canTankStand(clear.x, clear.y, NaN, NaN, actorId) &&
        walkable.every((w) => Math.hypot(w.x - clear.x, w.y - clear.y) >= 72)
      ) {
        walkable.push(clear);
      }
    }
    if (walkable.length > 0) return walkable;
    return this.map.spawnPoints.camp1 || [{ x: Math.round(this.map.width / 2), y: Math.round(this.map.height / 2) }];
  }

  _initPlayers(playerConfigs) {
    const campCounters = { 1: 0, 2: 0 };
    const ffaSpawns = this.mode === 'happy' ? this._getWalkableFfaSpawns() : [];
    let ffaCounter = 0;

    for (const p of playerConfigs) {
      const accountOid = Number(p.accountOid);
      if (!accountOid) continue;
      const camp =
        this.mode === 'kill_ai' || this.mode === 'world_boss' || this.mode === 'guild_boss' || this.mode === 'happy'
          ? 1
          : Number(p.camp) === 2
          ? 2
          : 1;
      const isBot = Boolean(p.isBot || !p.session);
      const tankInst = p.tank || p.tankInst || {};
      const progression = p.progression || null;
      const tankId = Number(tankInst.m_tpltId || p.tankId || 10000001);
      const tankLevel = Number(tankInst.m_level || p.tankLevel || 5);
      const stthLevel = Number(tankInst.m_stthLevel || p.stthLevel || 0);
      const externalId = Number(
        (progression && progression.wornExternalId) ||
          tankInst.m_externalId ||
          p.externalId ||
          getTankExternalFallback(this.gameData, tankId)
      );
      const comSkillId = Number(
        (progression && (progression.commandSkillId || progression.commandSkillGroup)) ||
          p.commandSkillId ||
          tankInst.m_comSkillId ||
          p.comSkillId ||
          0
      );
      const comSkillLevel = Number((progression && progression.commandSkillLevel) || 1);
      const isPveBattle = this.mode === 'kill_ai' || this.mode === 'world_boss' || this.mode === 'guild_boss';
      const battleProg = progression ? { ...progression, isPve: isPveBattle } : null;

      let basePt;
      let idx;
      if (this.mode === 'happy' && ffaSpawns.length > 0) {
        idx = ffaCounter++;
        basePt = ffaSpawns[idx % ffaSpawns.length];
      } else {
        const spawnList = camp === 1 ? this.map.spawnPoints.camp1 : this.map.spawnPoints.camp2;
        idx = campCounters[camp]++;
        basePt =
          spawnList[idx % spawnList.length] || {
            x: camp === 1 ? 240 : this.map.width - 240,
            y: Math.round(this.map.height / 2),
          };
      }
      let spawnPt = this._findClearSpawnNear(basePt.x, basePt.y, idx, accountOid);
      if (this.mode === 'happy') {
        const collidesExisting = (pt) => {
          for (const other of this.tanks.values()) {
            if (!other.dead && Math.hypot(other.x - pt.x, other.y - pt.y) < 48) return true;
          }
          return false;
        };
        if (collidesExisting(spawnPt)) {
          for (let k = 0; k < ffaSpawns.length; k++) {
            const alt = this._findClearSpawnNear(
              ffaSpawns[(idx + k) % ffaSpawns.length].x,
              ffaSpawns[(idx + k) % ffaSpawns.length].y,
              idx + k,
              accountOid
            );
            if (this.canTankStand(alt.x, alt.y) && !collidesExisting(alt)) {
              spawnPt = alt;
              break;
            }
          }
        }
      }

      const startBattleLevel = Number(this.config.startBattleLevel) || 1;
      const baseStats = skillEngine.computeBaseStats(
        this.gameData,
        tankId,
        tankLevel,
        stthLevel,
        startBattleLevel,
        battleProg,
        tankInst
      );
      // Phase 6: Equip Slot 4 Commander/Guild Q skill on BOTH human players AND AI bots!
      const botQPool = [510101, 510201, 510701, 511001];
      const effectiveComSkill = comSkillId || (isBot ? botQPool[Math.abs(accountOid) % botQPool.length] : 0);
      // Keep server combat strictly on canonical base tank skills (skin_effects.py);
      // _presentForWire translates outgoing wire skill/bullet/buff IDs per tank.externalId!
      const skills = skillEngine.getTankSkillSlots(
        this.gameData,
        tankId,
        0,
        effectiveComSkill,
        true,
        comSkillLevel
      );
      if (this.mode === 'home') {
        skills[12] = 408; // Authentic Recall / Về thành (B key, slot 12) on Base-mode maps
      }
      const hasHelper = Boolean(progression && progression.helper && Number(progression.helper.templateId) > 0);

      const lifeCount = this.mode === 'kill_ai' ? (this.map.lifeCount > 0 ? this.map.lifeCount : 3) : 99;
      const name = String(p.name || (p.account && p.account.name) || (isBot ? `Bot ${accountOid}` : `Player ${accountOid}`));
      const charUuid = String(p.charUuid || (p.account && p.account.charUuid) || (isBot ? `bot-${accountOid}` : `char-${accountOid}`));
      const sprayId = Number((p.account && p.account.sprayId) || p.sprayId || 1);
      const oldElo = Number(
        (p.account && p.account.stats && p.account.stats.elo) ||
        (p.account && p.account.elo) ||
        p.elo ||
        (isBot ? 1200 : 1500)
      );
      const computedSection =
        this.gameData && typeof this.gameData.getPvpSectionForElo === 'function'
          ? Number((this.gameData.getPvpSectionForElo(oldElo) || {}).sectionId || 0)
          : 0;
      const eloSectionId = Number(
        (p.account && p.account.stats && p.account.stats.eloSectionId) ||
        (p.brief && p.brief.charData && p.brief.charData.eloSectionId) ||
        computedSection ||
        (isBot ? 5 : 11)
      );

      const rawHaloId =
        tankInst && tankInst.m_haloId !== undefined && tankInst.m_haloId !== null
          ? tankInst.m_haloId
          : p.brief && p.brief.otherData && p.brief.otherData.haloId !== undefined && p.brief.otherData.haloId !== null
          ? p.brief.otherData.haloId
          : p.haloId !== undefined && p.haloId !== null
          ? p.haloId
          : 0;
      const resolvedHaloId = normalizeHaloId(rawHaloId);
      const resolvedSkinFrameType = Number(
        (tankInst && tankInst.m_skinFrameType) || (p.brief && p.brief.otherData && p.brief.otherData.skinFrameType) || 0
      );
      const brief =
        p.brief ||
        this._buildBrief(
          accountOid,
          charUuid,
          name,
          camp,
          isBot,
          tankId,
          tankLevel,
          externalId,
          tankInst,
          p.account,
          sprayId,
          oldElo,
          eloSectionId,
          battleProg
        );
      if (brief) {
        brief.bCamp = camp;
      }
      if (brief && brief.otherData) {
        brief.otherData.tankId = tankId;
        brief.otherData.tankLevel = tankLevel;
        brief.otherData.tankExternal = externalId;
        brief.otherData.haloId = resolvedHaloId;
        brief.otherData.skinFrameType = resolvedSkinFrameType;
        if (battleProg && battleProg.encodedCommandSkill > 0 && !brief.otherData.commandSkill) {
          brief.otherData.commandSkill = Number(battleProg.encodedCommandSkill);
        }
      }

      const tank = {
        id: accountOid,
        accountOid,
        charUuid,
        name,
        camp,
        isBot,
        isTank: true,
        gmLevel: Number((p.account && p.account.gmLevel) || p.gmLevel || 0),
        botDifficulty: p.botDifficulty || this.botMode || 'normal',
        tankId,
        tankLevel,
        stthLevel,
        externalId,
        haloId: resolvedHaloId,
        skinFrameType: resolvedSkinFrameType,
        motion: null,
        throwEndAt: 0,
        oneWay: false,
        sprayId,
        oldElo,
        eloSectionId,
        x: spawnPt.x,
        y: spawnPt.y,
        spawnX: spawnPt.x,
        spawnY: spawnPt.y,
        dir: camp === 1 ? 3 : 7,
        progression: battleProg,
        tankInst,
        hasHelper,
        baseStats,
        usesMp: Boolean(baseStats.usesMp),
        hp: baseStats.maxHp,
        maxHp: baseStats.maxHp,
        mp: baseStats.mpRecover < 0 ? 0 : baseStats.maxMp,
        maxMp: baseStats.maxMp,
        shield: 0,
        speed: baseStats.speed,
        fireRate: baseStats.fireRate,
        fireRange: baseStats.fireRange,
        effectiveAttack: baseStats.attack,
        effectiveEgAttack: baseStats.egAttack,
        effectiveArmor: baseStats.armor,
        effectiveEgArmor: baseStats.egArmor,
        centesis: baseStats.centesis,
        egCentesis: baseStats.egCentesis,
        critRate: baseStats.critRate,
        critDamage: baseStats.critDamage || 2.0,
        damageAmp: baseStats.damageAmp || 1.0,
        outgoingDmgMod: 1.0,
        damageTakenMod: baseStats.damageTakenMod || 1.0,
        healReceivedMod: 1.0,
        ccDurationMod: 1.0,
        baseLifesteal: baseStats.lifesteal || 0,
        combatPower: baseStats.combatPower || 0,
        dmgReduction: 0,
        skillCdRate: baseStats.skillCdRate,
        skills,
        cooldowns: {},
        slotSwaps: new Map(),
        slotCharges: new Map(),
        buffs: new Map(),
        basicShotCount: 0,
        stunned: false,
        rooted: false,
        silenced: false,
        banBits: 0,
        stealthed: false,
        disappeared: false,
        invulnerable: false,
        unstoppable: false,
        hasRadar: false,
        godMode: false,
        dead: false,
        respawnAt: 0,
        lifeCount,
        freeRevivesUsed: 0,
        battleLevel: startBattleLevel,
        battleExp: 0,
        kills: 0,
        deaths: 0,
        assists: 0,
        streak: 0,
        multiKill: 0,
        lastKillAt: 0,
        harm: 0,
        buildingHarm: 0,
        worldBossHarm: 0,
        wbHarmSynced: 0,
        guildBossHarm: 0,
        gbHarmSynced: 0,
        wbEnergy: 0,
        wbEnergyBonus: 0,
        damageTaken: 0,
        heal: 0,
        score: 0,
        destroyedNpcs: 0,
        lastSprayAt: 0,
        lastAggroAt: 0,
        repairReadyAt: 0,
        portalExitId: 0,
        mapAmmo: null,
        activeChannel: null,
        passiveMeta: null,
        passiveLastProcAt: 0,
        passiveDefProcAt: 0,
        escaped: false,
        recentDamagers: new Map(),
        brief,
      };

      skillEngine.initTankSkillCharges(this.gameData, tank);
      skillEngine.recomputeEffectiveStats(tank);
      this.tanks.set(accountOid, tank);

      if (this.mode === 'happy') {
        this.happyScores.set(accountOid, 0);
      }

      if (!isBot && p.session) {
        this.humans.set(accountOid, {
          accountOid,
          session: p.session,
          camp,
          loaded: false,
          connected: true,
          escaped: false,
          voluntaryExit: false,
          disconnectedAt: 0,
        });
      }
    }
  }

  _buildBrief(oid, uuid, name, camp, isBot, tankId, tankLevel, externalId, tankInst, account, sprayId, elo, eloSectionIdOverride = 0, progression = null) {
    const computedSection =
      this.gameData && typeof this.gameData.getPvpSectionForElo === 'function'
        ? Number((this.gameData.getPvpSectionForElo(elo) || {}).sectionId || 0)
        : 0;
    const eloSectionId = Number(
      eloSectionIdOverride ||
      (account && account.stats && account.stats.eloSectionId) ||
      computedSection ||
      (isBot ? 5 : 11)
    );
    const preEloSectionId = Number(
      (account && account.stats && account.stats.preEloSectionId) ||
      (account && account.preEloSectionId) ||
      eloSectionId
    );
    const vipLevel = resolveAccountVipLevel(account, isBot);
    const militaryStar = resolveAccountMilitaryStar(account, isBot);
    const helper = progression && progression.helper && Number(progression.helper.templateId) > 0 ? progression.helper : null;
    const helperAtk = helper
      ? Math.max(
          0,
          Math.round(
            Number(
              helper.atk ||
                helper.attack ||
                (progression &&
                  progression.stats &&
                  progression.stats.breakdown &&
                  progression.stats.breakdown.helper &&
                  progression.stats.breakdown.helper.attack) ||
                0
            )
          )
        )
      : 0;
    const encodedCmdSkill = Number(
      (progression && progression.encodedCommandSkill) || (tankInst && tankInst.m_comSkillId) || 0
    );

    return {
      charData: {
        nAcctId: oid,
        szCharUuid: uuid,
        szName: name,
        bLevel: Number((account && account.level) || (isBot ? 20 : 30)),
        bSex: Number((account && account.sex) || 1),
        nVipLevel: vipLevel,
        eloSectionId,
        preEloSectionId,
        nAvatar: Number((account && account.avatarId) || (isBot ? 2 : 1)),
        nDecorateId: Number((account && account.decorateId) || 0),
        nGraduate: 0,
        iElo: elo,
        nHonorId: Number((account && account.honorId) || 0),
        nBoosterAttack: helperAtk,
        nMilitaryStar: militaryStar,
        nTeamPlace: 0,
        szTeamName: (account && (account.teamName || account.guildName)) || (isBot ? 'AI Bot' : 'BangBang'),
      },
      otherData: {
        tankId,
        tankLevel,
        tryTank: 0,
        btItemId: helper ? Number(helper.templateId || 0) : 0,
        btRank: helper ? Number(helper.rank || 0) : 0,
        btLevel: helper ? Number(helper.level || 0) : 0,
        btUpLevel: helper ? Number(helper.upLevel || 0) : 0,
        btUpCost: 0,
        btRankCost: 0,
        honorId: Number((account && account.honorId) || 0),
        tankExternal: externalId,
        haloId: normalizeHaloId((tankInst && tankInst.m_haloId) || 0),
        skinFrameType: Number((tankInst && tankInst.m_skinFrameType) || 0),
        btAtk: helperAtk,
        tankPartScore: isBot ? 50 : 100,
        commandSkill: encodedCmdSkill,
        sprayId,
      },
      regionUid: 299001,
      nIp: 0x7f000001,
      bCamp: camp,
      buffVec: [],
    };
  }

  _findClearSpawnNear(bx, by, seed = 0, actorId = 0) {
    const baseX = Math.round(clamp(safeNum(bx, this.map.width * 0.5), 48, this.map.width - 48));
    const baseY = Math.round(clamp(safeNum(by, this.map.height * 0.5), 48, this.map.height - 48));
    if (this.canTankStand(baseX, baseY, NaN, NaN, actorId)) return { x: baseX, y: baseY };

    const offsets = [
      [0, 72],
      [0, -72],
      [72, 0],
      [-72, 0],
      [72, 72],
      [-72, 72],
      [72, -72],
      [-72, -72],
      [0, 144],
      [0, -144],
      [144, 0],
      [-144, 0],
    ];
    for (let i = 0; i < offsets.length; i++) {
      const o = offsets[(i + Math.abs(seed)) % offsets.length];
      const cx = Math.round(clamp(baseX + o[0], 48, this.map.width - 48));
      const cy = Math.round(clamp(baseY + o[1], 48, this.map.height - 48));
      if (this.canTankStand(cx, cy, NaN, NaN, actorId)) return { x: cx, y: cy };
    }

    // Expanding tile-aligned spiral search (24px..600px) so spawns near thick walls/bases NEVER trap a tank
    const snap = (v, lim) => clamp(Math.floor(v / 24) * 24 + 12, 48, lim - 48);
    const angleShift = ((Math.abs(seed) % 16) * Math.PI) / 8;
    for (let r = 24; r <= 600; r += 24) {
      const steps = r <= 120 ? 12 : 16;
      for (let k = 0; k < steps; k++) {
        const a = angleShift + (k * Math.PI * 2) / steps;
        const cx = snap(baseX + Math.cos(a) * r, this.map.width);
        const cy = snap(baseY + Math.sin(a) * r, this.map.height);
        if (this.canTankStand(cx, cy, NaN, NaN, actorId)) return { x: cx, y: cy };
      }
    }

    // Map-wide interior fallback (closest walkable cell to requested point)
    let best = null;
    let bestDistSq = Infinity;
    for (let y = 60; y <= this.map.height - 60; y += 48) {
      for (let x = 60; x <= this.map.width - 60; x += 48) {
        if (!this.canTankStand(x, y, NaN, NaN, actorId)) continue;
        const dSq = (x - baseX) ** 2 + (y - baseY) ** 2;
        if (dSq < bestDistSq) {
          bestDistSq = dSq;
          best = { x, y };
        }
      }
    }
    return best || { x: baseX, y: baseY };
  }

  // ==========================================================================
  // Public Room-Manager Contract Methods
  // ==========================================================================
  getRosterBriefs() {
    return Array.from(this.tanks.values()).map((t) => t.brief);
  }

  getStartGamePacket(enterType = 0) {
    return {
      m_nSceneId: this.sceneId,
      m_nMapId: this.mapId,
      m_type: this.roomType,
      m_charData: this.getRosterBriefs(),
      m_backData: [],
      m_bEnterType: enterType,
    };
  }

  getSnapshot() {
    let humanCount = 0;
    for (const h of this.humans.values()) {
      if (h.connected && !h.escaped) humanCount++;
    }
    return {
      sceneId: this.sceneId,
      roomId: this.roomId,
      mapId: this.mapId,
      roomType: this.roomType,
      mode: this.mode,
      name: this.name,
      started: this.started,
      ended: this.ended,
      startTimeMs: this.startTimeMs,
      playerCount: humanCount || this.tanks.size,
      maxPlayers: this.maxPlayers,
      observerCount: this.observers.size,
    };
  }

  _isSessionOpen(session) {
    return Boolean(session && !(session.ws && session.ws.closed) && !session.closed);
  }

  _getActorExternalForSkin(actorId) {
    const id = Number(actorId || 0);
    if (!id) return 0;
    const t = this.tanks.get(id);
    if (t && t.externalId) return Number(t.externalId);
    const npc = this.aiNpcs.get(id);
    if (npc && npc.ownerId) {
      const owner = this.tanks.get(Number(npc.ownerId));
      if (owner && owner.externalId) return Number(owner.externalId);
    }
    return 0;
  }

  /**
   * Presentation-only wire ID translation for equipped tank skins (matching BangBang_Offline skin_effects.py).
   * Server combat logic remains strictly on canonical base IDs; only outgoing wire packets are translated.
   */
  _presentForWire(nameOrId, obj, viewerOid = 0) {
    if (!obj || typeof obj !== 'object' || !this.skinFxMap || this.skinFxMap.size === 0) return obj;
    const tr = (actorId, kind, rawId) => {
      if (kind === 'buff' && Number(rawId) >= 15001 && Number(rawId) <= 15008) return rawId;
      const ext = this._getActorExternalForSkin(actorId);
      return ext ? skillEngine.translateSkinId(this.skinFxMap, ext, kind, rawId) : rawId;
    };
    const trBuffVec = (vec) => {
      if (!Array.isArray(vec) || vec.length === 0) return vec;
      let changed = false;
      const out = vec.map((b) => {
        if (!b) return b;
        const mapped = tr(b.m_nCasterId, 'buff', b.m_nBuffTpltId);
        if (mapped !== b.m_nBuffTpltId) {
          changed = true;
          return { ...b, m_nBuffTpltId: mapped };
        }
        return b;
      });
      return changed ? out : vec;
    };

    if (nameOrId === 'SceneMessage.SyncSceneData' || nameOrId === 1564) {
      let changed = false;
      let fireVec = obj.m_fireVec;
      if (Array.isArray(fireVec) && fireVec.length > 0) {
        let fChg = false;
        const nextF = fireVec.map((f) => {
          if (!f) return f;
          const mapped = tr(f.m_objId, 'skill', f.m_nTemplate);
          if (mapped !== f.m_nTemplate) {
            fChg = true;
            return { ...f, m_nTemplate: mapped };
          }
          return f;
        });
        if (fChg) { fireVec = nextF; changed = true; }
      }
      let skillVec = obj.m_skillVec;
      if (Array.isArray(skillVec) && skillVec.length > 0) {
        let sChg = false;
        const nextS = skillVec.map((s) => {
          if (!s) return s;
          const mapped = tr(s.m_nCasterId, 'skill', s.m_nSkillId);
          if (mapped !== s.m_nSkillId) {
            sChg = true;
            return { ...s, m_nSkillId: mapped };
          }
          return s;
        });
        if (sChg) { skillVec = nextS; changed = true; }
      }
      return changed ? { ...obj, m_fireVec: fireVec, m_skillVec: skillVec } : obj;
    }
    if (nameOrId === 'BuffMessage.NotifyAddBuff' || nameOrId === 1558) {
      const bi = obj.m_nBuffInfo;
      if (bi) {
        const mapped = tr(bi.m_nCasterId, 'buff', bi.m_nBuffTpltId);
        if (mapped !== bi.m_nBuffTpltId) {
          return { ...obj, m_nBuffInfo: { ...bi, m_nBuffTpltId: mapped } };
        }
      }
      return obj;
    }
    if (nameOrId === 'TankMessage.SyncSkillCooltime' || nameOrId === 1572) {
      const pd = obj.m_nPropData;
      if (pd) {
        const mapped = tr(obj.m_nOwnerId, 'skill', pd.nPropsId);
        if (mapped !== pd.nPropsId) {
          return { ...obj, m_nPropData: { ...pd, nPropsId: mapped } };
        }
      }
      return obj;
    }
    if (nameOrId === 'TankMessage.NotifyChangeSlotSkill' || nameOrId === 1579) {
      const it = obj.m_itemData;
      if (it && viewerOid) {
        const mapped = tr(viewerOid, 'skill', it.nPropsId);
        if (mapped !== it.nPropsId) {
          return { ...obj, m_itemData: { ...it, nPropsId: mapped } };
        }
      }
      return obj;
    }
    if (nameOrId === 'TankMessage.NotifySelfData' || nameOrId === 1550) {
      const oid = (obj.m_selfData && obj.m_selfData.m_objId) || viewerOid;
      let changed = false;
      let skillVec = obj.m_skillVec;
      if (Array.isArray(skillVec) && skillVec.length > 0) {
        let sChg = false;
        const nextS = skillVec.map((s) => {
          if (!s) return s;
          const mapped = tr(oid, 'skill', s.nPropsId);
          if (mapped !== s.nPropsId) {
            sChg = true;
            return { ...s, nPropsId: mapped };
          }
          return s;
        });
        if (sChg) { skillVec = nextS; changed = true; }
      }
      let selfData = obj.m_selfData;
      if (selfData && Array.isArray(selfData.m_buffVec)) {
        const nb = trBuffVec(selfData.m_buffVec);
        if (nb !== selfData.m_buffVec) { selfData = { ...selfData, m_buffVec: nb }; changed = true; }
      }
      return changed ? { ...obj, m_selfData: selfData, m_skillVec: skillVec } : obj;
    }
    if (nameOrId === 'TankMessage.NotifyAddTank' || nameOrId === 1552) {
      const sd = obj.m_selfData;
      if (sd && Array.isArray(sd.m_buffVec)) {
        const nb = trBuffVec(sd.m_buffVec);
        if (nb !== sd.m_buffVec) return { ...obj, m_selfData: { ...sd, m_buffVec: nb } };
      }
      return obj;
    }
    if (nameOrId === 'TankMessage.NotifyOtherList' || nameOrId === 1551) {
      if (Array.isArray(obj.m_otherList) && obj.m_otherList.length > 0) {
        let changed = false;
        const nextL = obj.m_otherList.map((t) => {
          if (!t || !Array.isArray(t.m_buffVec)) return t;
          const nb = trBuffVec(t.m_buffVec);
          if (nb !== t.m_buffVec) { changed = true; return { ...t, m_buffVec: nb }; }
          return t;
        });
        if (changed) return { ...obj, m_otherList: nextL };
      }
      return obj;
    }
    if (nameOrId === 'SceneMessage.NotifyAddObject' || nameOrId === 1556) {
      const ov = obj.m_objVec;
      if (ov && !Array.isArray(ov)) {
        let nextOv = ov;
        let ovChg = false;
        if (Array.isArray(ov.m_buffVec)) {
          const nb = trBuffVec(ov.m_buffVec);
          if (nb !== ov.m_buffVec) {
            nextOv = { ...nextOv, m_buffVec: nb };
            ovChg = true;
          }
        }
        if (((Number(ov.m_objId) >>> 26) === 4) && Number(ov.m_ownerId) > 0 && Number(ov.m_tplId) > 0) {
          const mappedTpl = tr(ov.m_ownerId, 'item', ov.m_tplId);
          if (mappedTpl !== ov.m_tplId) {
            nextOv = { ...nextOv, m_tplId: mappedTpl };
            ovChg = true;
          }
        }
        if (ovChg) return { ...obj, m_objVec: nextOv };
      }
      return obj;
    }
    if (nameOrId === 'SceneMessage.NotifySceneObject' || nameOrId === 1557) {
      if (Array.isArray(obj.m_objVec) && obj.m_objVec.length > 0) {
        let changed = false;
        const nextVec = obj.m_objVec.map((ov) => {
          if (!ov) return ov;
          let nextOv = ov;
          let ovChg = false;
          if (Array.isArray(ov.m_buffVec)) {
            const nb = trBuffVec(ov.m_buffVec);
            if (nb !== ov.m_buffVec) {
              nextOv = { ...nextOv, m_buffVec: nb };
              ovChg = true;
            }
          }
          if (((Number(ov.m_objId) >>> 26) === 4) && Number(ov.m_ownerId) > 0 && Number(ov.m_tplId) > 0) {
            const mappedTpl = tr(ov.m_ownerId, 'item', ov.m_tplId);
            if (mappedTpl !== ov.m_tplId) {
              nextOv = { ...nextOv, m_tplId: mappedTpl };
              ovChg = true;
            }
          }
          if (ovChg) changed = true;
          return nextOv;
        });
        if (changed) return { ...obj, m_objVec: nextVec };
      }
      return obj;
    }
    return obj;
  }

  sendTo(accountOid, nameOrId, obj = {}) {
    const payload = this._presentForWire(nameOrId, obj, accountOid);
    const h = this.humans.get(accountOid);
    if (h && h.connected && this._isSessionOpen(h.session)) {
      try {
        h.session.send(nameOrId, payload);
      } catch (_) {}
      return;
    }
    const ob = this.observers.get(accountOid);
    if (ob && this._isSessionOpen(ob.session)) {
      try {
        ob.session.send(nameOrId, payload);
      } catch (_) {}
    }
  }

  sendRawTo(accountOid, typeId, bodyBuf) {
    const h = this.humans.get(accountOid);
    const target = (h && h.connected ? h.session : null) || (this.observers.get(accountOid) || {}).session;
    if (!this._isSessionOpen(target)) return;
    if (typeof target.sendRaw === 'function') {
      try {
        target.sendRaw(typeId, bodyBuf);
      } catch (_) {}
    }
  }

  sendBulletinTo(accountOid, text, color = '#ffd700', pos = 1) {
    const h = this.humans.get(accountOid);
    const target = (h && h.connected ? h.session : null) || (this.observers.get(accountOid) || {}).session;
    if (!this._isSessionOpen(target)) return;
    if (typeof target.sendBulletin === 'function') {
      target.sendBulletin(text, color, pos);
    } else {
      target.send('ChatMessage.SystemBulletinNotify', {
        m_nPos: pos,
        m_szColor: color,
        m_szContent: text,
        m_strPlatform: '',
        m_nPlayItemId: 0,
      });
    }
  }

  broadcast(nameOrId, obj = {}, filterFn = null) {
    const payload = this._presentForWire(nameOrId, obj, 0);
    for (const h of this.humans.values()) {
      if (!h.connected || !this._isSessionOpen(h.session)) continue;
      if (filterFn && !filterFn(h)) continue;
      try {
        h.session.send(nameOrId, payload);
      } catch (_) {}
    }
    for (const ob of this.observers.values()) {
      if (!this._isSessionOpen(ob.session)) continue;
      if (filterFn && !filterFn({ accountOid: ob.accountOid, camp: 0, isObserver: true })) continue;
      try {
        ob.session.send(nameOrId, payload);
      } catch (_) {}
    }
  }

  broadcastBulletin(text, color = '#ffd700', pos = 1, filterFn = null) {
    this.broadcast(
      'ChatMessage.SystemBulletinNotify',
      {
        m_nPos: pos,
        m_szColor: color,
        m_szContent: text,
        m_strPlatform: '',
        m_nPlayItemId: 0,
      },
      filterFn
    );
  }

  broadcastLoadedBots() {
    for (const t of this.tanks.values()) {
      if (t.isBot) {
        this.broadcast('RoomMessage.NotifyLoadedRate', {
          m_nTankId: t.id,
          m_nDelay: 8,
          m_nLoaded: 100,
        });
      }
    }
  }

  addObserver(accountOid, session, name = 'Khán giả') {
    if (this.ended || !session) return false;
    const oid = Number(accountOid);
    const ob = { accountOid: oid, session, name, loaded: false };
    this.observers.set(oid, ob);
    if (this._isSessionOpen(session)) {
      session.send('RoomMessage.NotifyStartGame', this.getStartGamePacket(2));
      for (const t of this.tanks.values()) {
        const peer = this.humans.get(t.id);
        if (t.isBot || (peer && peer.loaded)) {
          session.send('RoomMessage.NotifyLoadedRate', {
            m_nTankId: t.id,
            m_nDelay: 8,
            m_nLoaded: 100,
          });
        }
      }
    }
    return true;
  }

  removeObserver(accountOid) {
    this.observers.delete(Number(accountOid));
  }

  // Mid-battle Reconnect / Rejoin API (Contract #35 / #37)
  canReattach(accountOid) {
    if (this.ended) return false;
    const h = this.humans.get(Number(accountOid));
    return Boolean(h && !h.voluntaryExit);
  }

  reattachPlayer(accountOid, newSession) {
    if (!this.canReattach(accountOid) || !newSession || !this._isSessionOpen(newSession)) return false;
    const oid = Number(accountOid);
    const h = this.humans.get(oid);
    if (this.emptyGraceTimer) {
      clearTimeout(this.emptyGraceTimer);
      this.emptyGraceTimer = null;
    }
    if (h.reattachTimer) {
      clearTimeout(h.reattachTimer);
      h.reattachTimer = null;
    }
    h.session = newSession;
    h.connected = true;
    h.escaped = false;
    h.loaded = false;
    h.disconnectedAt = 0;

    const tank = this.tanks.get(oid);
    if (tank) {
      tank.escaped = false;
      tank.isBot = false;
      this.broadcastBulletin(`${tank.name} đã kết nối lại trận đấu!`, '#66ff99', 1);
    }

    // Send 1705 with m_bEnterType = 1 (reconnect) + proficiency + 1709 (100%) for already-loaded peers & bots
    try {
      newSession.send('RoomMessage.NotifyStartGame', this.getStartGamePacket(1));
      const profVec = Array.from(this.tanks.values()).map((t) => ({
        m_charId: t.accountOid,
        m_proficiencyVal: Number((t.tankInst && t.tankInst.m_proficiencyVal) || 0),
      }));
      newSession.send('SceneMessage.NotifyBattleTankProficiencyValMessage', { infoVec: profVec });
      for (const t of this.tanks.values()) {
        if (t.id === oid) continue;
        const peer = this.humans.get(t.id);
        if (t.isBot || (peer && peer.loaded)) {
          newSession.send('RoomMessage.NotifyLoadedRate', {
            m_nTankId: t.id,
            m_nDelay: 8,
            m_nLoaded: 100,
          });
        }
      }
    } catch (_) {
      return false;
    }
    // Safety 6s fallback if reconnecting client drops/misses 605 SyncLoadAndDelay(100)
    h.reattachTimer = setTimeout(() => {
      h.reattachTimer = null;
      if (!this.ended && this.started && h.connected && !h.loaded) {
        h.loaded = true;
        this._sendInitialStateToPlayer(oid);
      }
    }, 6000);
    if (h.reattachTimer && typeof h.reattachTimer.unref === 'function') {
      h.reattachTimer.unref();
    }
    return true;
  }

  _connectedHumanCount() {
    let n = 0;
    for (const h of this.humans.values()) {
      if (h.connected && !h.escaped && this._isSessionOpen(h.session)) n++;
    }
    return n;
  }

  // ==========================================================================
  // Loading & Battle Start
  // ==========================================================================
  handleLoadProgress(accountOid, val = {}) {
    const oid = Number(accountOid);
    if (!Number.isFinite(oid) || oid <= 0) return;
    const v = val && typeof val === 'object' ? val : {};
    const loaded = clamp(Math.round(safeNum(v.m_nLoaded, 0)), 0, 100);
    const delay = clamp(Math.round(safeNum(v.m_nDelay, 0)), 0, 9999);

    const ob = this.observers.get(oid);
    if (ob) {
      if (loaded >= 100 && !ob.loaded) {
        ob.loaded = true;
        if (this.started) {
          this._sendSnapshotToObserver(ob);
        }
      }
      return;
    }

    const h = this.humans.get(oid);
    if (!h) return;

    this.broadcast('RoomMessage.NotifyLoadedRate', {
      m_nTankId: oid,
      m_nDelay: delay,
      m_nLoaded: loaded,
    });

    if (loaded >= 100) {
      if (h.reattachTimer) {
        clearTimeout(h.reattachTimer);
        h.reattachTimer = null;
      }
      h.loaded = true;
      if (this.started) {
        this._sendInitialStateToPlayer(oid);
        return;
      }

      let allLoaded = true;
      for (const other of this.humans.values()) {
        if (other.connected && !other.escaped && !other.loaded) {
          allLoaded = false;
          break;
        }
      }
      if (allLoaded) {
        this.start();
      }
    }
  }

  _toTankInfo(t) {
    return {
      m_objId: t.id,
      m_acctOid: t.accountOid,
      m_x: safeInt16(t.x),
      m_y: safeInt16(t.y),
      m_hp: Math.round(t.hp),
      m_maxHp: Math.round(t.maxHp),
      m_iStar: 5,
      m_iCamp: t.camp,
      m_name: t.name,
      m_buffVec: skillEngine.serializeBuffVec(t),
      m_lifeCount: t.lifeCount,
      m_curBattleExp: clamp(Math.round(t.battleExp), 0, 65535),
      m_battleLevel: clamp(t.battleLevel, 1, 20),
      m_tankLevel: clamp(t.tankLevel, 1, 20),
      m_mp: Math.round(t.mp),
      m_maxMp: Math.round(t.maxMp),
      m_shield: Math.round(t.shield || 0),
    };
  }

  _toObjInfo(npc) {
    return {
      m_objId: npc.id,
      m_tplId: npc.templateId,
      m_x: safeInt16(npc.x),
      m_y: safeInt16(npc.y),
      m_hp: Math.round(npc.hp),
      m_bCamp: npc.camp,
      m_maxHp: Math.round(npc.maxHp),
      m_ownerId: npc.ownerId || 0,
      m_shield: Math.round(npc.shield || 0),
      m_buffVec: skillEngine.serializeBuffVec(npc),
    };
  }

  _buildSkillVec(tank) {
    const now = Date.now();
    return Object.entries(tank.skills || {}).map(([slotStr, propId]) => {
      const slot = Number(slotStr);
      const sw = tank.slotSwaps instanceof Map ? tank.slotSwaps.get(slot) : null;
      const endAt = (tank.cooldowns && tank.cooldowns[slot]) || 0;
      const chWire = sw
        ? { iCount: -1, nCountCoolTime: { lowpart: 0, hipart: 0 } }
        : skillEngine.getSlotChargeWire(tank, slot, now);
      return {
        nPropsId: sw ? sw.recastSkillId : Number(propId),
        bSlotno: slot,
        iCount: chWire.iCount,
        nEndTime: !sw && endAt > now ? skillEngine.msToU64Words(endAt) : { lowpart: 0, hipart: 0 },
        nCountCoolTime: chWire.nCountCoolTime,
      };
    });
  }

  _buildDetailAttr(t) {
    return {
      m_curHp: Math.round(t.hp),
      m_curMp: Math.round(t.mp),
      m_maxHp: Math.round(t.maxHp),
      m_maxMp: Math.round(t.maxMp),
      m_physicAtk: Math.round(t.effectiveAttack),
      m_magicAtk: Math.round(t.effectiveEgAttack),
      m_physicArmor: Math.round(t.effectiveArmor),
      m_magicArmor: Math.round(t.effectiveEgArmor),
      m_physicPenetration: Math.round(t.centesis),
      m_magicPenetration: Math.round(t.egCentesis),
      m_fireRate: Math.round(t.fireRate),
      m_fireRange: Math.round(t.fireRange),
      m_speed: Math.round(t.speed),
      m_commonCritRate: t.critRate !== undefined ? Number(t.critRate) : 0.05,
      m_skillCdRate: Number(t.skillCdRate || 0),
      m_hpRecover: Math.round((t.baseStats && t.baseStats.hpRecover) || 8),
      m_mpRecover: Math.round(t.maxMp > 0 && t.baseStats ? Number(t.baseStats.mpRecover || 0) : 0),
    };
  }

  _collectSceneObjects() {
    const sceneObjs = [];
    for (const npc of this.staticNpcs.values()) {
      if (!npc.dead) sceneObjs.push(this._toObjInfo(npc));
    }
    for (const npc of this.aiNpcs.values()) {
      if (!npc.dead) sceneObjs.push(this._toObjInfo(npc));
    }
    for (const item of this.sceneItems.values()) {
      sceneObjs.push(this._toObjInfo(item));
    }
    return sceneObjs;
  }

  _sendInitialStateToPlayer(oid) {
    const me = this.tanks.get(oid);
    if (!me) return;
    const others = Array.from(this.tanks.values()).filter((t) => t.id !== oid);

    this.sendTo(oid, 'TankMessage.NotifySelfData', {
      m_selfData: this._toTankInfo(me),
      m_fireRate: safeInt16(me.fireRate),
      m_speed: safeInt16(me.speed),
      m_skillVec: this._buildSkillVec(me),
      m_itemVec: [],
      m_nKillCount: clamp(me.kills, 0, 255),
      m_nDeadCount: clamp(me.deaths, 0, 255),
      m_nAssistCount: clamp(me.assists, 0, 255),
    });

    this.sendTo(oid, 'TankMessage.NotifyOtherList', {
      m_otherList: others.map((t) => this._toTankInfo(t)),
    });

    const sceneObjs = this._collectSceneObjects();
    if (sceneObjs.length > 0) {
      this.sendTo(oid, 'SceneMessage.NotifySceneObject', { m_objVec: sceneObjs });
    }

    if (this.portals.size > 0) {
      this.sendTo(oid, 'SceneMessage.SyncPortalData', this._portalPayload());
    }

    this.sendTo(oid, 'SceneMessage.NotifySelfTankDetailAttr', this._buildDetailAttr(me));

    // Re-sync active slot swaps (1579) & active skill cooldowns (1572) for reconnecting players
    const now = Date.now();
    if (me.slotSwaps instanceof Map && me.slotSwaps.size > 0) {
      for (const sw of me.slotSwaps.values()) {
        this.sendTo(oid, 'TankMessage.NotifyChangeSlotSkill', {
          m_itemData: {
            nPropsId: sw.recastSkillId,
            bSlotno: sw.slot,
            iCount: -1,
            nEndTime: { lowpart: 0, hipart: 0 },
            nCountCoolTime: { lowpart: 0, hipart: 0 },
          },
        });
      }
    }
    for (const [slotStr, sid] of Object.entries(me.skills || {})) {
      const slot = Number(slotStr);
      if (slot === 0 || !sid || (me.slotSwaps && me.slotSwaps.has(slot))) continue;
      const endAt = (me.cooldowns && me.cooldowns[slot]) || 0;
      const chWire = skillEngine.getSlotChargeWire(me, slot, now);
      const hasRecharge = chWire.iCount >= 0 && (chWire.nCountCoolTime.lowpart > 0 || chWire.nCountCoolTime.hipart > 0);
      if (endAt > now || hasRecharge) {
        this.sendTo(oid, 'TankMessage.SyncSkillCooltime', {
          m_nPropData: {
            nPropsId: Number(sid),
            bSlotno: slot,
            iCount: chWire.iCount,
            nEndTime: endAt > now ? skillEngine.msToU64Words(endAt) : { lowpart: 0, hipart: 0 },
            nCountCoolTime: chWire.nCountCoolTime,
          },
          m_nOwnerId: oid,
        });
      }
    }
    // Phase 6: Also sync active Space Ult CDs (slot === 2) of all allied teammates (humans + bots) on reconnect!
    for (const ally of this.tanks.values()) {
      if (ally.id === oid || ally.camp !== me.camp) continue;
      const ultEnd = (ally.cooldowns && ally.cooldowns[2]) || 0;
      if (ultEnd > now && ally.skills && ally.skills[2]) {
        this.sendTo(oid, 'TankMessage.SyncSkillCooltime', {
          m_nPropData: {
            nPropsId: Number(ally.skills[2]),
            bSlotno: 2,
            iCount: -1,
            nEndTime: skillEngine.msToU64Words(ultEnd),
            nCountCoolTime: { lowpart: 0, hipart: 0 },
          },
          m_nOwnerId: ally.id,
        });
      }
    }

    this._sendModeStateTo(oid);
    this.sendTo(oid, 'SceneMessage.NotifySceneStat', { m_statVec: this._buildStatVec() });

    this.sendTo(oid, 'SceneMessage.NotifyBattleEnter', {
      m_nStartTime: Math.floor(this.startTimeMs / 1000),
      m_bOverTime: this.overtime ? 1 : 0,
    });

    if (me.dead && me.respawnAt > now) {
      this.sendTo(oid, 'TankMessage.NotifyTankRelive', {
        m_acctOid: oid,
        m_iReliveTime: Math.max(500, me.respawnAt - now),
      });
    }
  }

  _sendSnapshotToObserver(ob) {
    const oid = ob.accountOid;
    const now = Date.now();
    const allTanks = Array.from(this.tanks.values());
    this.sendTo(oid, 'TankMessage.NotifyOtherList', {
      m_otherList: allTanks.map((t) => this._toTankInfo(t)),
    });
    const sceneObjs = this._collectSceneObjects();
    if (sceneObjs.length > 0) {
      this.sendTo(oid, 'SceneMessage.NotifySceneObject', { m_objVec: sceneObjs });
    }
    if (this.portals.size > 0) {
      this.sendTo(oid, 'SceneMessage.SyncPortalData', this._portalPayload());
    }
    this._sendModeStateTo(oid);
    this.sendTo(oid, 'SceneMessage.NotifyBattleEnter', {
      m_nStartTime: Math.floor(this.startTimeMs / 1000),
      m_bOverTime: this.overtime ? 1 : 0,
    });
    if (this.overtime && this.overtimeSec > 0) {
      const rem = Math.max(1, Math.ceil(this.durationSec + this.overtimeSec - (now - this.startTimeMs) / 1000));
      this.sendTo(oid, 'SceneMessage.NotifyOverTimeStart', { m_overTime: rem });
    }
    this.sendTo(oid, 'SceneMessage.NotifySceneStat', { m_statVec: this._buildStatVec() });
    // Phase 6: Sync active Space Ult CDs (slot === 2) of all tanks to late-joining spectators!
    for (const t of allTanks) {
      const ultEnd = (t.cooldowns && t.cooldowns[2]) || 0;
      if (ultEnd > now && t.skills && t.skills[2]) {
        this.sendTo(oid, 'TankMessage.SyncSkillCooltime', {
          m_nPropData: {
            nPropsId: Number(t.skills[2]),
            bSlotno: 2,
            iCount: -1,
            nEndTime: skillEngine.msToU64Words(ultEnd),
            nCountCoolTime: { lowpart: 0, hipart: 0 },
          },
          m_nOwnerId: t.id,
        });
      }
    }
  }

  _portalPayload() {
    return {
      m_portalVec: Array.from(this.portals.values())
        .sort((a, b) => a.index - b.index)
        .map((p) => ({ iIndex: p.index, iState: p.state })),
    };
  }

  _sendModeStateTo(oid) {
    if (this.mode === 'occupy') {
      this.sendTo(oid, 'SceneMessage.SyncOccupyData', {
        m_occupyVec: this.flags.map((f) => ({
          iIndex: f.index,
          iCampId: f.camp,
          iLock: f.lock,
          iOccupy: Math.round(f.occupy),
          scoreTime: f.scoreTime || 0,
        })),
      });
      this.sendTo(oid, 'SceneMessage.NotifyCampOccupyScore', {
        m_nRedOccupyScore: this.aScore,
        m_nBlueOccupyScore: this.bScore,
      });
    } else if (this.mode === 'death') {
      this.sendTo(oid, 'SceneMessage.NotifyCampWinRoundMessage', {
        m_nRedWinRound: this.aWins,
        m_nBlueWinRound: this.bWins,
      });
      this.sendTo(oid, 'SceneMessage.NotifyDeadModeAliveCntMessage', this._aliveCountPayload());
    } else if (this.mode === 'kill_ai') {
      const maxW = (this.pveState && this.pveState.totalWavesDisplay) || this.pveWaves.length || 1;
      this.sendTo(oid, 'SceneMessage.NotifyAINpcWave', {
        m_iWave: Math.max(1, this.currentWaveIdx),
        m_iWaveMax: Math.max(1, maxW),
      });
    } else if (this.mode === 'happy') {
      this.sendTo(oid, 'SceneMessage.UpdateSceneScoreInfo', {
        m_values: Array.from(this.happyScores.entries()).map(([id, val]) => ({ m_obj: id, m_value: val })),
      });
    } else if (this.mode === 'world_boss' && this.worldBoss) {
      this.sendTo(oid, 'ActivityMessage.ActivitySyncBossData', this._worldBossSyncPayload());
    } else {
      this.sendTo(oid, 'SceneMessage.NotifyCampKillNum', {
        m_nRedKill: this.redKills,
        m_nBlueKill: this.blueKills,
      });
    }
  }

  start() {
    if (this.started || this.ended) return;
    if (this.loadGraceTimer) {
      clearTimeout(this.loadGraceTimer);
      this.loadGraceTimer = null;
    }

    this.started = true;
    this.startTimeMs = Date.now();
    this.roundStartedAtMs = this.startTimeMs;
    this.startedAtSec = Math.floor(this.startTimeMs / 1000);
    this._lastRegenAt = this.startTimeMs;
    this._lastPassiveExpAt = this.startTimeMs;
    this._lastOccupyScoreAt = this.startTimeMs;
    for (const f of this.flags) {
      f.scoreDueAt = f.camp > 0 ? this.startTimeMs + 3000 : 0;
    }
    this._lastStatSyncAt = this.startTimeMs;
    this._nextAirdropAt = this.map.airDropPoints.length > 0 ? this.startTimeMs + 20000 : 0;
    this._nextHappyCardAt = this.mode === 'happy' ? this.startTimeMs + 8000 : 0;

    // Seed permanent Halo / Level-6 Ring (15001) into m_buffVec BEFORE initial 1550/1551 snapshot (authentic battle_entry.py:27-31)
    for (const t of this.tanks.values()) {
      this._applyLevelRingAndHalo(t, { silent: true });
    }

    for (const h of this.humans.values()) {
      if (h.connected && !h.escaped) {
        this._sendInitialStateToPlayer(h.accountOid);
      }
    }
    for (const ob of this.observers.values()) {
      if (ob.loaded) this._sendSnapshotToObserver(ob);
    }

    // Activate tank passives (slot 3), skin/guild/talent spawn buffs, Halo/Level Ring (15001), and brief opening spawn protection
    for (const t of this.tanks.values()) {
      skillEngine.applyTankPassives(this, t);
      this._applySpawnProgressionBuffs(t);
      this._applyLevelRingAndHalo(t);
      skillEngine.applyRespawnShield(this, t, 2000);
    }

    this.broadcastStats();
    this.broadcastKillScore();

    if (this.mode === 'kill_ai') {
      pveEngine.onBattleStart(this, this.startTimeMs);
    } else if (this.mode === 'world_boss' && this.worldBoss) {
      this._spawnWorldBossEntities(this.startTimeMs);
    } else if (this.mode === 'guild_boss' && this.guildBoss) {
      this._spawnGuildBoss(this.startTimeMs);
    }

    // Phase 6: Spawn special map hazards (Maps 17, 18, 20, 21, 36, 40, 170)
    this._spawnInitialMapHazards(this.startTimeMs);

    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
    this.timer = setInterval(() => this.tick(), this.tickMs);
    if (this.timer && typeof this.timer.unref === 'function') {
      this.timer.unref();
    }
  }

  stop() {
    if (this.loadGraceTimer) {
      clearTimeout(this.loadGraceTimer);
      this.loadGraceTimer = null;
    }
    if (this.roundTimer) {
      clearTimeout(this.roundTimer);
      this.roundTimer = null;
    }
    if (this.emptyGraceTimer) {
      clearTimeout(this.emptyGraceTimer);
      this.emptyGraceTimer = null;
    }
    for (const h of this.humans.values()) {
      if (h.reattachTimer) {
        clearTimeout(h.reattachTimer);
        h.reattachTimer = null;
      }
    }
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
    this.ended = true;
    for (const t of this.tanks.values()) {
      t.activeChannel = null;
      if (t.slotSwaps instanceof Map) t.slotSwaps.clear();
    }
    this.bullets.clear();
    this.activeZones = [];
    this.windwalls = [];
    this.pendingShots = [];
    this.pendingAirdrops = [];
    this.surrenderVotes.clear();
  }

  // ==========================================================================
  // Spatial / Collision Helpers
  // ==========================================================================
  getActor(id) {
    const nid = Number(id);
    if (!Number.isFinite(nid)) return null;
    return this.tanks.get(nid) || this.aiNpcs.get(nid) || this.staticNpcs.get(nid) || null;
  }

  getBushId(x, y) {
    if (!this._hasBushes || !Number.isFinite(x) || !Number.isFinite(y) || x < 0 || y < 0) return 0;
    const c = (x / 24) | 0;
    const r = (y / 24) | 0;
    if (c >= this._gridCols || r >= this._gridRows) return 0;
    return this.bushArray[r * this._gridCols + c];
  }

  isBulletBlocked(x, y) {
    if (!Number.isFinite(x) || !Number.isFinite(y)) return true;
    const maxW = this.map.width - 12;
    const maxH = this.map.height - 12;
    if (x < 12 || y < 12 || x > maxW || y > maxH) return true;
    const gi = ((y / 24) | 0) * this._gridCols + ((x / 24) | 0);
    if (gi >= 0 && gi < this._gridLen && this.wallBitmap[gi] !== 0) return true;
    // Alive INDESTRUCTIBLE obstacle NPCs block bullets (destructible crates are hit & broken in tickBullets!)
    const obs = this._indestructibleObstacles;
    for (let i = 0, len = obs.length; i < len; i++) {
      const npc = obs[i];
      if (npc.dead) continue;
      if (Math.abs(npc.x - x) <= npc.halfW && Math.abs(npc.y - y) <= npc.halfH) {
        return true;
      }
    }
    return false;
  }

  isObstacleAt(x, y) {
    if (this.isBulletBlocked(x, y)) return true;
    const solids = this._solidStaticNpcs;
    for (let i = 0, len = solids.length; i < len; i++) {
      const npc = solids[i];
      if (npc.dead) continue;
      if (Math.abs(npc.x - x) <= npc.halfW && Math.abs(npc.y - y) <= npc.halfH) {
        return true;
      }
    }
    return false;
  }

  isLineOfFireBlocked(x1, y1, x2, y2) {
    if (!Number.isFinite(x1) || !Number.isFinite(y1) || !Number.isFinite(x2) || !Number.isFinite(y2)) return true;
    const dist = Math.hypot(x2 - x1, y2 - y1);
    const steps = clamp(Math.ceil(dist / 12), 1, 128);
    for (let i = 1; i < steps; i++) {
      const t = i / steps;
      if (this.isObstacleAt(x1 + (x2 - x1) * t, y1 + (y2 - y1) * t)) return true;
    }
    return false;
  }

  /**
   * Solid wall occlusion check between two points (solid -1 wall tiles & indestructible static obstacles only;
   * water/pits -2 and destructible crates do NOT occlude).
   */
  hasWallBetween(x1, y1, x2, y2) {
    if (!Number.isFinite(x1) || !Number.isFinite(y1) || !Number.isFinite(x2) || !Number.isFinite(y2)) return true;
    const dx = x2 - x1;
    const dy = y2 - y1;
    const distSq = dx * dx + dy * dy;
    if (distSq < 1) return false;
    const dist = Math.sqrt(distSq);
    const steps = clamp(Math.ceil(dist / 8), 1, 256);
    const maxW = this.map.width - 12;
    const maxH = this.map.height - 12;
    const cols = this._gridCols;
    const gridLen = this._gridLen;
    const wallBmp = this.wallBitmap;
    const obs = this._indestructibleObstacles;
    let candObs = null;
    if (obs.length > 0) {
      const minX = x1 < x2 ? x1 : x2;
      const maxX = x1 > x2 ? x1 : x2;
      const minY = y1 < y2 ? y1 : y2;
      const maxY = y1 > y2 ? y1 : y2;
      for (let i = 0, len = obs.length; i < len; i++) {
        const o = obs[i];
        if (o.dead) continue;
        if (o.x + o.halfW >= minX && o.x - o.halfW <= maxX && o.y + o.halfH >= minY && o.y - o.halfH <= maxY) {
          if (!candObs) candObs = [o];
          else candObs.push(o);
        }
      }
    }
    const invSteps = 1 / steps;
    const stepX = dx * invSteps;
    const stepY = dy * invSteps;
    let px = x1;
    let py = y1;
    for (let i = 1; i < steps; i++) {
      px += stepX;
      py += stepY;
      if (px < 12 || py < 12 || px > maxW || py > maxH) return true;
      const gi = ((py / 24) | 0) * cols + ((px / 24) | 0);
      if (gi >= 0 && gi < gridLen && wallBmp[gi] !== 0) return true;
      if (candObs) {
        for (let j = 0, clen = candObs.length; j < clen; j++) {
          const o = candObs[j];
          if (Math.abs(o.x - px) <= o.halfW + 6 && Math.abs(o.y - py) <= o.halfH + 6) return true;
        }
      }
    }
    return false;
  }

  _applyLevelRingAndHalo(tank, opts = null) {
    if (!tank || !tank.isTank) return;
    if (tank.dead && !(opts && opts.allowDead)) return;
    const haloId = normalizeHaloId(tank.haloId);
    if (haloId > 0 || (tank.tankLevel || 0) >= 6) {
      if (skillEngine.hasBuffTemplate(tank, 15001)) return;
      skillEngine.applyBuff(this, tank, 15001, tank.id, -1, opts);
    }
  }

  _applySpawnProgressionBuffs(tank) {
    if (!tank || !tank.isTank || tank.dead) return;
    const bd =
      (tank.baseStats && tank.baseStats.breakdown) ||
      (tank.progression && tank.progression.stats && tank.progression.stats.breakdown);
    if (!bd || typeof bd !== 'object') return;
    // Note: passiveGuildBuffIds (effectType 201) are ALREADY folded into tank.baseStats by game_data.computeTankBattleStats,
    // so only apply non-stat trigger/born buffs (skin bornBuffIds & valid talent spawn buffs) to avoid double-counting!
    const rawIds = [];
    if (bd.skins && Array.isArray(bd.skins.bornBuffIds)) rawIds.push(...bd.skins.bornBuffIds);
    if (bd.talents && Array.isArray(bd.talents.activeNodes)) {
      for (const node of bd.talents.activeNodes) {
        const bid = Number((node && (node.buffId || node.spawnBuffId)) || 0);
        if (bid > 0) rawIds.push(bid);
      }
    }
    const seen = new Set();
    for (const rawId of rawIds) {
      const bid = Number(rawId || 0);
      if (bid <= 0 || seen.has(bid)) continue;
      seen.add(bid);
      const rawBuff = this.gameData && typeof this.gameData.getBuff === 'function' ? this.gameData.getBuff(bid) : null;
      if (!rawBuff || Number(rawBuff.effectType) === 201) continue;
      const bMeta = skillEngine.resolveBuffMeta(this.gameData, bid);
      if (bMeta.aspect >= 0 && !['invuln', 'stealth', 'disappear', 'stun', 'root', 'silence'].includes(bMeta.category)) {
        skillEngine.applyBuff(this, tank, bid, tank.id, -1);
      }
    }
  }

  getTankPosAt(actor, now = Date.now()) {
    if (!actor) return { x: 0, y: 0 };
    const m = actor.motion;
    if (m && m.endAt > m.startAt && now < m.endAt) {
      const frac = clamp((now - m.startAt) / (m.endAt - m.startAt), 0, 1);
      return {
        x: m.sx + (m.ex - m.sx) * frac,
        y: m.sy + (m.ey - m.sy) * frac,
      };
    }
    return actor;
  }

  /**
   * Fast static-geometry walkability check for A* distant nodes (bounds + blockedBitmap + solid static NPCs).
   */
  canTankStandStatic(cx, cy) {
    if (cx < 36 || cy < 36 || cx > this.map.width - 36 || cy > this.map.height - 36) return false;
    const cols = this._gridCols;
    const rows = this._gridRows;
    const blk = this.blockedBitmap;
    const r0 = Math.floor((cy - 36) / 24);
    const r1 = Math.floor((cy + 35.999) / 24);
    const c0 = Math.floor((cx - 36) / 24);
    const c1 = Math.floor((cx + 35.999) / 24);
    for (let r = r0; r <= r1; r++) {
      if (r < 0 || r >= rows) continue;
      const rowOff = r * cols;
      for (let c = c0; c <= c1; c++) {
        if (c >= 0 && c < cols && blk[rowOff + c] !== 0) return false;
      }
    }
    const solids = this._solidStaticNpcs;
    for (let i = 0, len = solids.length; i < len; i++) {
      const npc = solids[i];
      if (!npc.dead && Math.abs(npc.x - cx) < npc.tankHalfW && Math.abs(npc.y - cy) < npc.tankHalfH) {
        return false;
      }
    }
    return true;
  }

  canTankStand(cx, cy, fromX = NaN, fromY = NaN, movingTankId = 0) {
    if (!Number.isFinite(cx) || !Number.isFinite(cy)) return false;
    if (cx < 36 || cy < 36 || cx > this.map.width - 36 || cy > this.map.height - 36) return false;
    const cols = this._gridCols;
    const rows = this._gridRows;
    const blk = this.blockedBitmap;
    const hasFrom = !Number.isNaN(fromX) && !Number.isNaN(fromY);
    // Exact 72x72 AABB tile coverage [floor((c-36)/24)..floor((c+35.999)/24)] matching client_godot/battle/map_data.gd (#96)
    const r0 = Math.floor((cy - 36) / 24);
    const r1 = Math.floor((cy + 35.999) / 24);
    const c0 = Math.floor((cx - 36) / 24);
    const c1 = Math.floor((cx + 35.999) / 24);
    let blockedCount = 0;
    for (let r = r0; r <= r1; r++) {
      if (r < 0 || r >= rows) continue;
      const rowOff = r * cols;
      for (let c = c0; c <= c1; c++) {
        if (c >= 0 && c < cols && blk[rowOff + c] !== 0) blockedCount++;
      }
    }
    if (blockedCount > 0) {
      // Exact client map_data.gd:145-166 wall-escape corner sliding: next <= prev && dot(center - from, from - hits/prev) > 0
      if (hasFrom) {
        const pr0 = Math.floor((fromY - 36) / 24);
        const pr1 = Math.floor((fromY + 35.999) / 24);
        const pc0 = Math.floor((fromX - 36) / 24);
        const pc1 = Math.floor((fromX + 35.999) / 24);
        let prevBlocked = 0;
        let hitsX = 0;
        let hitsY = 0;
        for (let r = pr0; r <= pr1; r++) {
          if (r < 0 || r >= rows) continue;
          const rowOff = r * cols;
          for (let c = pc0; c <= pc1; c++) {
            if (c >= 0 && c < cols && blk[rowOff + c] !== 0) {
              prevBlocked++;
              hitsX += c * 24 + 12;
              hitsY += r * 24 + 12;
            }
          }
        }
        if (prevBlocked === 0 || blockedCount > prevBlocked) return false;
        const dot = (cx - fromX) * (fromX - hitsX / prevBlocked) + (cy - fromY) * (fromY - hitsY / prevBlocked);
        if (!(dot > 0)) return false;
      } else {
        return false;
      }
    }

    // Alive static NPC footprints (prefiltered solid array)
    const solids = this._solidStaticNpcs;
    for (let i = 0, len = solids.length; i < len; i++) {
      const npc = solids[i];
      if (npc.dead) continue;
      const hw = npc.tankHalfW;
      const hh = npc.tankHalfH;
      if (Math.abs(npc.x - cx) < hw && Math.abs(npc.y - cy) < hh) {
        if (hasFrom) {
          const prevInside = Math.abs(npc.x - fromX) < hw && Math.abs(npc.y - fromY) < hh;
          const dxP = npc.x - fromX;
          const dyP = npc.y - fromY;
          const dxN = npc.x - cx;
          const dyN = npc.y - cy;
          if (!(prevInside && dxN * dxN + dyN * dyN > dxP * dxP + dyP * dyP)) return false;
        } else {
          return false;
        }
      }
    }

    const mover = movingTankId > 0 ? this.tanks.get(movingTankId) : null;
    const checkMoverDynamic = Boolean(mover && !mover.noCollide);
    const moverPhasesEntities = checkMoverDynamic && Boolean(mover.oneWay);

    // Single pass over aiNpcs for Runtime Walls + Energy Pillars + Tornado Guard + Happy Blocks + Ghost!
    if (this.aiNpcs.size > 0) {
      const happyBlockSet =
        this.mapId === 80 ? HAPPY_BLOCK_SET_80 : this.mapId === 81 ? HAPPY_BLOCK_SET_81 : null;
      for (const npc of this.aiNpcs.values()) {
        if (npc.dead) continue;
        const tpl = Number(npc.templateId || 0);
        // Runtime Walls (353201/477201/478201 -> 72x72, 9930301 -> 96x96)
        if (tpl === 9930301 || tpl === 353201 || tpl === 477201 || tpl === 478201) {
          const half = tpl === 9930301 ? 84 : 72;
          if (Math.abs(npc.x - cx) < half && Math.abs(npc.y - cy) < half) {
            if (hasFrom) {
              const prevInside = Math.abs(npc.x - fromX) < half && Math.abs(npc.y - fromY) < half;
              const dxP = npc.x - fromX, dyP = npc.y - fromY;
              const dxN = npc.x - cx, dyN = npc.y - cy;
              if (!(prevInside && dxN * dxN + dyN * dyN > dxP * dxP + dyP * dyP)) return false;
            } else {
              return false;
            }
          }
          continue;
        }
        if (!checkMoverDynamic) continue;
        if (npc.isEnergyPillar || tpl === 1703 || tpl === 1704) {
          if (npc.camp !== 0 && npc.camp === mover.camp) continue;
          const reach = Number(npc.pillarReach || 60);
          const dxN = cx - npc.x, dyN = cy - npc.y;
          const nextDistSq = dxN * dxN + dyN * dyN;
          if (nextDistSq < reach * reach) {
            if (hasFrom) {
              const dxP = fromX - npc.x, dyP = fromY - npc.y;
              const prevDistSq = dxP * dxP + dyP * dyP;
              if (!(prevDistSq < reach * reach && nextDistSq >= prevDistSq)) return false;
            } else {
              return false;
            }
          }
        } else if (mover.tornadoGuard && (npc.isTornado || tpl === 3260216)) {
          const reach = Number(npc.tornadoClientReach || 132);
          const dxN = cx - npc.x, dyN = cy - npc.y;
          const nextDistSq = dxN * dxN + dyN * dyN;
          if (nextDistSq < reach * reach) {
            if (hasFrom) {
              const dxP = fromX - npc.x, dyP = fromY - npc.y;
              const prevDistSq = dxP * dxP + dyP * dyP;
              if (!(prevDistSq < reach * reach && nextDistSq >= prevDistSq)) return false;
            } else {
              return false;
            }
          }
        } else if (!moverPhasesEntities && happyBlockSet && happyBlockSet.has(tpl)) {
          if (Math.abs(npc.x - cx) < 61 && Math.abs(npc.y - cy) < 61) {
            if (hasFrom) {
              const prevIn = Math.abs(npc.x - fromX) < 61 && Math.abs(npc.y - fromY) < 61;
              const dxP = npc.x - fromX, dyP = npc.y - fromY;
              const dxN = npc.x - cx, dyN = npc.y - cy;
              if (!(prevIn && dxN * dxN + dyN * dyN >= dxP * dxP + dyP * dyP)) return false;
            } else {
              return false;
            }
          }
        } else if (
          !moverPhasesEntities &&
          tpl === 20001 &&
          npc.ownerId > 0 &&
          npc.ownerId !== movingTankId &&
          (this.mode === 'happy' || npc.camp !== mover.camp)
        ) {
          if (Math.abs(npc.x - cx) < 61 && Math.abs(npc.y - cy) < 61) {
            if (hasFrom) {
              const prevIn = Math.abs(npc.x - fromX) < 61 && Math.abs(npc.y - fromY) < 61;
              const dxP = npc.x - fromX, dyP = npc.y - fromY;
              const dxN = npc.x - cx, dyN = npc.y - cy;
              if (!(prevIn && dxN * dxN + dyN * dyN >= dxP * dxP + dyP * dyP)) return false;
            } else {
              return false;
            }
          }
        }
      }
    }

    // Enemy Tank-vs-Tank 68x68 AABB collision aligned with client self_move_rule.gd:132 (72x72 EDGE)
    if (checkMoverDynamic && !moverPhasesEntities) {
      const now = Date.now();
      const TANK_BLOCK_EDGE = 68;
      for (const other of this.tanks.values()) {
        if (other.id === movingTankId || other.dead || other.disappeared || other.noCollide) continue;
        if (other.throwEndAt && now < other.throwEndAt) continue;
        if (this.mode !== 'happy' && other.camp === mover.camp) continue;
        const m = other.motion;
        let ox = other.x;
        let oy = other.y;
        if (m && m.endAt > m.startAt && now < m.endAt) {
          const frac = clamp((now - m.startAt) / (m.endAt - m.startAt), 0, 1);
          ox = m.sx + (m.ex - m.sx) * frac;
          oy = m.sy + (m.ey - m.sy) * frac;
        }
        const dxNext = ox - cx;
        const dyNext = oy - cy;
        if (Math.abs(dxNext) < TANK_BLOCK_EDGE && Math.abs(dyNext) < TANK_BLOCK_EDGE) {
          if (hasFrom) {
            const dxPrev = ox - fromX;
            const dyPrev = oy - fromY;
            const prevInside = Math.abs(dxPrev) < TANK_BLOCK_EDGE && Math.abs(dyPrev) < TANK_BLOCK_EDGE;
            if (prevInside && dxNext * dxNext + dyNext * dyNext >= dxPrev * dxPrev + dyPrev * dyPrev) continue;
          }
          return false;
        }
      }
    }

    return true;
  }

  // ==========================================================================
  // Unified Packet Dispatcher
  // ==========================================================================
  handlePacket(accountOid, pkt) {
    if (!pkt) return false;
    const oid = Number(accountOid);
    const type = Number(pkt.type || 0);
    const shortName = pkt.shortName || '';
    const value = pkt.value || {};
    const body = pkt.body || null;

    if (type === 605 || shortName === 'RoomMessage.SyncLoadAndDelay') {
      this.handleLoadProgress(oid, value);
      return true;
    }
    if (type === 450 || shortName === 'ChatMessage.ChatMessage') {
      return this.handleChat(oid, value);
    }
    if (type === 501 || shortName === 'MovementMessage.RequestMoveForward') {
      this.handleMove(oid, value);
      return true;
    }
    if (type === 503 || shortName === 'TankMessage.RequestUseSkill') {
      this.handleUseSkill(oid, value);
      return true;
    }
    if (type === 505 || shortName === 'SceneMessage.RequestSceneStat') {
      this.sendTo(oid, 'SceneMessage.NotifySceneStat', { m_statVec: this._buildStatVec() });
      return true;
    }
    if (type === 506 || shortName === 'SceneMessage.RequestBuyLife') {
      this.handleBuyLife(oid, value);
      return true;
    }
    if (type === 507 || shortName === 'TankMessage.RequestOpSpray') {
      this.handleSpray(oid, value, body);
      return true;
    }
    if (type === 510 || shortName === 'SkillMessage.RequestAutoBullet') {
      this.handleAutoBullet(oid, value);
      return true;
    }
    if (type === 511 || shortName === 'TankMessage.RequestSignalInfo') {
      this.handleSignal(oid, value, body);
      return true;
    }
    if (type === 512) {
      this.handleSurrenderRequest(oid);
      return true;
    }
    if (type === 513) {
      let agree = true;
      if (body && body.length >= 1) {
        agree = body.readUInt8(0) === 2;
      } else if (value && value.agree !== undefined) {
        agree = Boolean(value.agree);
      } else if (value && value.m_vote !== undefined) {
        agree = Number(value.m_vote) === 2;
      }
      this.handleSurrenderVote(oid, agree);
      return true;
    }
    if (type === 514 || shortName === 'SkillMessage.RequestCacheSkillDestPos') {
      this.handleCacheSkillDestPos(oid, value);
      return true;
    }
    if (
      type === 509 ||
      type === 613 ||
      shortName === 'SceneMessage.RequestExitBattle' ||
      shortName === 'RoomMessage.RequestExitBattleEnd'
    ) {
      const exitType = Number(value.m_type || 0);
      this.handlePlayerExit(oid, exitType);
      return true;
    }

    return false;
  }

  // ==========================================================================
  // Player Action Handlers
  // ==========================================================================
  handleMove(accountOid, req) {
    if (!this.started || this.ended || this.roundTransitioning || (this.roundFreezeUntil > 0 && Date.now() < this.roundFreezeUntil) || !req || typeof req !== 'object') return;
    const tank = this.tanks.get(Number(accountOid));
    if (!tank || tank.dead) return;

    const now = Date.now();
    // Reject 501 walking steps while tank is mid-dash/knockback/throw (avoid fighting authoritative displacement)
    if (tank.throwEndAt && now < tank.throwEndAt) return;

    const dir = Math.round(safeNum(req.m_direction, -1));
    const reqStartX = safeNum(req.m_start_x, NaN);
    const reqStartY = safeNum(req.m_start_y, NaN);
    const curPos = this.getTankPosAt(tank, now);

    // Client sends dir === 8 on key release: sync clean stop & broadcast 1554 NotifyStopMove to other_viewers only!
    if (dir === 8) {
      if (
        Number.isFinite(reqStartX) &&
        Number.isFinite(reqStartY) &&
        Math.hypot(reqStartX - curPos.x, reqStartY - curPos.y) <= 96 &&
        this.canTankStand(reqStartX, reqStartY, curPos.x, curPos.y, tank.id)
      ) {
        tank.x = Math.round(reqStartX);
        tank.y = Math.round(reqStartY);
      } else {
        tank.x = Math.round(curPos.x);
        tank.y = Math.round(curPos.y);
      }
      tank.motion = null;
      tank.dir = 8;
      this.broadcast(
        'MovementMessage.NotifyStopMove',
        {
          m_sceneId: this.sceneId,
          m_oid: tank.id,
          m_x: safeInt16(tank.x),
          m_y: safeInt16(tank.y),
        },
        (h) => h.accountOid !== tank.id
      );
      return;
    }

    if (tank.stunned || tank.rooted || tank.speed <= 0) {
      tank.x = Math.round(curPos.x);
      tank.y = Math.round(curPos.y);
      tank.motion = null;
      this.sendTo(tank.id, 'MovementMessage.NotifyStopMove', {
        m_sceneId: this.sceneId,
        m_oid: tank.id,
        m_x: safeInt16(tank.x),
        m_y: safeInt16(tank.y),
      });
      return;
    }

    if (dir < 0 || dir > 7) return;

    if (tank.activeChannel && tank.activeChannel.kind === 'recall') {
      skillEngine.cancelChannel(this, tank);
    }

    let startX = Math.round(curPos.x);
    let startY = Math.round(curPos.y);
    if (Number.isFinite(reqStartX) && Number.isFinite(reqStartY)) {
      if (
        Math.hypot(reqStartX - curPos.x, reqStartY - curPos.y) <= 96 &&
        this.canTankStand(reqStartX, reqStartY, curPos.x, curPos.y, tank.id)
      ) {
        startX = Math.round(reqStartX);
        startY = Math.round(reqStartY);
      }
    }

    const step = STEPS[dir];
    const nx = startX + step[0];
    const ny = startY + step[1];

    if (!this.canTankStand(nx, ny, startX, startY, tank.id)) {
      // Authentic battle_runtime.py:1723: send m_moveType:5, m_speed:0 snap at validated startX/startY ONLY to mover!
      tank.x = startX;
      tank.y = startY;
      tank.motion = null;
      this.sendTo(tank.id, 'SceneMessage.SyncSceneData', {
        m_moveVec: [
          {
            m_objId: tank.id,
            m_x: safeInt16(startX),
            m_y: safeInt16(startY),
            m_speed: 0,
            m_direction: 8,
            m_moveType: 5,
          },
        ],
      });
      return;
    }

    const stepDist = Math.hypot(nx - startX, ny - startY);
    const durationMs = Math.max(1, Math.round((stepDist * 1000) / Math.max(60, tank.speed)));
    tank.motion = { sx: startX, sy: startY, ex: Math.round(nx), ey: Math.round(ny), startAt: now, endAt: now + durationMs };
    tank.x = Math.round(nx);
    tank.y = Math.round(ny);
    tank.dir = dir;

    // Broadcast step m_moveType: 0 ONLY to other_viewers (mover already predicted step locally; battle_runtime.py:1716)
    this.broadcast(
      'SceneMessage.SyncSceneData',
      {
        m_moveVec: [
          {
            m_objId: tank.id,
            m_x: safeInt16(startX),
            m_y: safeInt16(startY),
            m_speed: safeInt16(tank.speed),
            m_direction: dir,
            m_moveType: 0,
          },
        ],
      },
      (h) => h.accountOid !== tank.id
    );
  }

  handleUseSkill(accountOid, req) {
    if (!this.started || this.ended || this.roundTransitioning || (this.roundFreezeUntil > 0 && Date.now() < this.roundFreezeUntil) || !req || typeof req !== 'object') return;
    const tank = this.tanks.get(Number(accountOid));
    if (!tank || tank.dead) return;
    skillEngine.castSkill(this, tank, req);
  }

  executeSkill(caster, req, frame = null) {
    return skillEngine.castSkill(this, caster, req, frame);
  }

  handleAutoBullet(accountOid, req) {
    if (!this.started || this.ended || !req || typeof req !== 'object') return;
    const tank = this.tanks.get(Number(accountOid));
    if (!tank || tank.dead) return;
    const now = Date.now();
    const curPos = this.getTankPosAt(tank, now);
    let sx = Math.round(curPos.x);
    let sy = Math.round(curPos.y);
    const reqStartX = safeNum(req.m_startX, NaN);
    const reqStartY = safeNum(req.m_startY, NaN);
    if (
      Number.isFinite(reqStartX) &&
      Number.isFinite(reqStartY) &&
      Math.hypot(reqStartX - curPos.x, reqStartY - curPos.y) <= 64 &&
      this.canTankStand(reqStartX, reqStartY, curPos.x, curPos.y, tank.id)
    ) {
      sx = Math.round(reqStartX);
      sy = Math.round(reqStartY);
    }
    const face = STEPS[clamp(tank.dir !== undefined ? tank.dir : 3, 0, 7)] || [24, 0];
    skillEngine.castSkill(this, tank, {
      m_soltNo: 0,
      _startX: sx,
      _startY: sy,
      m_destX: safeNum(req.m_destX, sx + face[0] * 10),
      m_destY: safeNum(req.m_destY, sy + face[1] * 10),
      m_targetId: 0,
    });
  }

  handleCacheSkillDestPos(accountOid, req) {
    if (!this.started || this.ended || !req || typeof req !== 'object') return;
    const oid = Number(accountOid);
    const tank = this.tanks.get(oid);
    if (!tank || tank.dead) return;
    const dx = clamp(safeNum(req.m_destX, tank.x), 0, this.map.width);
    const dy = clamp(safeNum(req.m_destY, tank.y), 0, this.map.height);
    this.broadcast(
      'SkillMessage.NotifySkillDestPos',
      {
        m_objId: oid,
        m_destX: safeInt16(dx),
        m_destY: safeInt16(dy),
      },
      (h) => h.accountOid !== oid
    );
  }

  handleSpray(accountOid, val, body) {
    if (!this.started || this.ended) return;
    const tank = this.tanks.get(Number(accountOid));
    if (!tank || tank.dead) return;
    const now = Date.now();
    if (now - tank.lastSprayAt < 4000) return;
    tank.lastSprayAt = now;

    let x = val && val.m_x !== undefined ? safeNum(val.m_x, tank.x) : tank.x;
    let y = val && val.m_y !== undefined ? safeNum(val.m_y, tank.y) : tank.y;
    if (body && body.length >= 8 && (!val || val.m_x === undefined)) {
      x = body.readInt16LE(4);
      y = body.readInt16LE(6);
    }

    this.broadcast('TankMessage.NotifySpray', {
      m_sprayId: tank.sprayId || 1,
      m_x: safeInt16(clamp(x, 0, this.map.width)),
      m_y: safeInt16(clamp(y, 0, this.map.height)),
    });
  }

  handleSignal(accountOid, val, body) {
    if (!this.started || this.ended) return;
    const tank = this.tanks.get(Number(accountOid));
    if (!tank) return;

    let x = val && val.m_iDestX !== undefined ? safeNum(val.m_iDestX, tank.x) : tank.x;
    let y = val && val.m_iDestY !== undefined ? safeNum(val.m_iDestY, tank.y) : tank.y;
    let sigType = val && val.m_iSignalType !== undefined ? safeNum(val.m_iSignalType, 1) : 1;
    if (body && body.length >= 9 && (!val || val.m_iSignalType === undefined)) {
      x = body.readInt16LE(4);
      y = body.readInt16LE(6);
      sigType = body.readUInt8(8);
    }

    this.broadcast(
      'TankMessage.NotifySignalInfo',
      {
        m_objectId: tank.id,
        m_iDestX: safeInt16(clamp(x, 0, this.map.width)),
        m_iDestY: safeInt16(clamp(y, 0, this.map.height)),
        m_iSignalType: clamp(Math.round(sigType), 1, 10),
      },
      (h) => h.isObserver || h.camp === tank.camp
    );
  }

  handleBuyLife(accountOid, val = {}) {
    if (!this.started || this.ended || (this.mode !== 'kill_ai' && this.mode !== 'world_boss' && this.mode !== 'guild_boss')) return false;
    const tank = this.tanks.get(Number(accountOid));
    if (!tank) return false;
    const payType = Number((val && (val.m_type !== undefined ? val.m_type : val.m_payType)) || 0);
    const freeUsed = Number(tank.freeRevivesUsed || 0);
    if (this.onBuyLife) {
      let res = null;
      try {
        res = this.onBuyLife(tank.accountOid, payType, {
          freeUsed,
          freeRemaining: Math.max(0, 1 - freeUsed),
          mapId: this.mapId,
          mode: this.mode,
        });
      } catch (_) {
        res = { ok: false };
      }
      if (!res || res.ok === false) {
        this.sendBulletinTo(
          tank.id,
          (res && res.reason) || 'Không đủ tài nguyên hoặc đã hết lượt hồi sinh miễn phí!',
          '#ff6666',
          1
        );
        return false;
      }
    } else if (payType === 0 && freeUsed >= 1) {
      this.sendBulletinTo(tank.id, 'Bạn đã dùng hết lượt hồi sinh miễn phí trong trận này!', '#ffaa44', 1);
      return false;
    }

    if (payType === 0) {
      tank.freeRevivesUsed = freeUsed + 1;
    }
    if (this.mode === 'kill_ai') {
      tank.lifeCount += 1;
      this.pveDefeatDeadline = 0;
      this.broadcast('TankMessage.UpdateTankAttr', {
        m_acctOid: tank.id,
        m_updateType: 5,
        m_iUpdateVal: tank.lifeCount,
      });
    }
    if (tank.dead) {
      tank.respawnAt = Date.now() + 250;
      this.broadcast('TankMessage.NotifyTankRelive', {
        m_acctOid: tank.id,
        m_iReliveTime: 250,
      });
    }
    return true;
  }

  // ==========================================================================
  // Summons (Turrets, Traps/Mines, Minions — 5 << 26 + m_ownerId)
  // ==========================================================================
  spawnSummon(caster, cfg) {
    if (!caster || this.ended) return null;
    // Cap active summons per player (configurable per tank kit, default 3)
    const maxActive = clamp(Math.round(safeNum(cfg.maxActive, 3)), 1, 5);
    const owned = [];
    for (const npc of this.aiNpcs.values()) {
      if (npc.isSummon && npc.ownerId === caster.id && !npc.dead) owned.push(npc);
    }
    while (owned.length >= maxActive) {
      const oldest = owned.sort((a, b) => a.createdAt - b.createdAt).shift();
      oldest.dead = true;
      this.aiNpcs.delete(oldest.id);
      this.broadcast('SceneMessage.SyncSceneData', { m_delVec: [oldest.id] });
    }

    const objId = (AI_NPC_MASK | this.nextAiNpcSeq++) >>> 0;
    const isTrap = Boolean(cfg.isTrap);
    const resolvedTplId = skillEngine.resolveRenderableSummonNpcId(
      cfg.templateId,
      cfg.skillId,
      caster.tankId,
      isTrap
    );
    const tpl =
      this.gameData && typeof this.gameData.getAiNpcTemplate === 'function'
        ? this.gameData.getAiNpcTemplate(resolvedTplId) || this.gameData.getAiNpcTemplate(cfg.templateId)
        : null;
    const st = (tpl && tpl.stats) || {};
    const pt = this._findClearSpawnNear(safeNum(cfg.x, caster.x), safeNum(cfg.y, caster.y), this.nextAiNpcSeq);
    const now = Date.now();
    const lvScale = 1 + Math.max(0, (caster.battleLevel || 1) - 1) * 0.05;
    const maxHp = Math.max(250, Math.round(Number(st.hp || caster.maxHp * 0.35) * lvScale));
    const role = String(cfg.role || '').toLowerCase();
    const isStationary = isTrap || Boolean(st.isBuilding) || role === 'turret';

    const summon = {
      id: objId,
      templateId: resolvedTplId,
      name: (tpl && tpl.name) || (isTrap ? 'Bẫy' : isStationary ? 'Trụ Triệu Hồi' : 'Phân Thân Triệu Hồi'),
      camp: caster.camp,
      ownerId: caster.id,
      isAiNpc: true,
      isSummon: true,
      isTrap,
      triggerRadius: Math.max(68, Math.min(144, cfg.aoeRadius || 84)),
      aoeRadius: Math.max(96, cfg.aoeRadius || 120),
      onHitBuffs: Array.isArray(cfg.buffIds) ? cfg.buffIds : [],
      x: pt.x,
      y: pt.y,
      dir: caster.dir >= 0 && caster.dir <= 7 ? caster.dir : 3,
      hp: maxHp,
      maxHp,
      shield: 0,
      attack: Math.max(45, Math.round(cfg.damage || caster.effectiveAttack * 0.65)),
      effectiveAttack: Math.max(45, Math.round(cfg.damage || caster.effectiveAttack * 0.65)),
      effectiveArmor: Number(st.armor || 40),
      effectiveEgArmor: Number(st.egArmor || 40),
      armorK: Number(st.k || 300),
      speed: isStationary ? 0 : clamp(Number(st.speed || 140), 80, 200),
      width: Number(st.width || 60),
      height: Number(st.height || 60),
      fireIntervalMs: Math.max(700, Number(st.fireIntervalMs || 1100)),
      fireRange: clamp(Number(st.fireRange || 420), 220, 560),
      skillId: Number(cfg.skillId || st.skillId || caster.skills[0] || 1),
      harmType: Number(cfg.harmType || 1),
      dead: false,
      buffs: new Map(),
      createdAt: now,
      expireAt: now + clamp(Number(cfg.durationMs || 10000), 2500, 25000),
      nextMoveAt: now + 300,
      nextFireAt: now + 600,
    };

    this.aiNpcs.set(objId, summon);
    this.broadcast('SceneMessage.NotifyAddObject', {
      m_nSceneId: this.sceneId,
      m_objVec: this._toObjInfo(summon),
    });
    return summon;
  }

  /**
   * Phase 6: Spawn a temporary Energy Pillar (1703/1704) blocking enemy tanks without NO_COLLIDE.
   */
  spawnEnergyPillar(caster, x, y, cfg = {}) {
    if (!caster || this.ended) return null;
    const objId = (AI_NPC_MASK | this.nextAiNpcSeq++) >>> 0;
    const now = Date.now();
    const tplId =
      caster.camp === 2
        ? Number(cfg.enemyTemplateId || cfg.templateId || 1704)
        : Number(cfg.templateId || 1703);
    const pillar = {
      id: objId,
      templateId: tplId,
      name: 'Trụ Năng Lượng',
      camp: caster.camp,
      ownerId: caster.id,
      isAiNpc: true,
      isSummon: true,
      isEnergyPillar: true,
      pillarReach: clamp(safeNum(cfg.reach, 60), 40, 120),
      x: Math.round(clamp(safeNum(x, caster.x), 48, this.map.width - 48)),
      y: Math.round(clamp(safeNum(y, caster.y), 48, this.map.height - 48)),
      dir: 3,
      hp: 1200,
      maxHp: 1200,
      shield: 0,
      attack: 0,
      effectiveAttack: 0,
      effectiveArmor: 60,
      effectiveEgArmor: 60,
      armorK: 300,
      speed: 0,
      width: 48,
      height: 48,
      dead: false,
      buffs: new Map(),
      createdAt: now,
      expireAt: now + clamp(safeNum(cfg.durationMs, 5000), 1500, 15000),
    };
    this.aiNpcs.set(objId, pillar);
    this.broadcast('SceneMessage.NotifyAddObject', {
      m_nSceneId: this.sceneId,
      m_objVec: this._toObjInfo(pillar),
    });
    return pillar;
  }

  // ==========================================================================
  // SceneItem Pickups (4 << 26) & Airdrops (1563)
  // ==========================================================================
  spawnSceneItem(templateId, x, y, extra = {}) {
    const ownerId = Number(extra.ownerId || 0);
    const camp = Number(extra.camp || 0);
    // Cap concurrent skill zone markers per owner so rapid recasts never bloat sceneItems
    if (extra.isZoneMarker && ownerId > 0) {
      const ownedMarkers = [];
      for (const it of this.sceneItems.values()) {
        if (it.isZoneMarker && it.ownerId === ownerId) ownedMarkers.push(it);
      }
      if (ownedMarkers.length >= 16) {
        ownedMarkers.sort((a, b) => a.createdAt - b.createdAt);
        const drop = ownedMarkers[0];
        this.sceneItems.delete(drop.id);
        this.broadcast('SceneMessage.SyncSceneData', { m_delVec: [drop.id] });
      }
    }
    const objId = (SCENE_ITEM_MASK | this.nextSceneItemSeq++) >>> 0;
    const now = Date.now();
    const item = {
      id: objId,
      templateId: Number(templateId),
      camp,
      x: Math.round(clamp(x, 48, this.map.width - 48)),
      y: Math.round(clamp(y, 48, this.map.height - 48)),
      hp: 1,
      maxHp: 1,
      shield: 0,
      ownerId,
      buffs: new Map(),
      createdAt: now,
      expireAt: extra.expireAt !== undefined ? extra.expireAt : now + 45000,
      isZoneMarker: Boolean(extra.isZoneMarker),
      isHappyCard: Boolean(extra.isHappyCard),
      isWorldBossOrb: Boolean(extra.isWorldBossOrb),
    };
    this.sceneItems.set(objId, item);
    this.broadcast('SceneMessage.NotifyAddObject', {
      m_nSceneId: this.sceneId,
      m_objVec: this._toObjInfo(item),
    });
    return item;
  }

  _triggerAirdrop(now) {
    if (this.map.airDropPoints.length === 0) return;
    const pt = this.map.airDropPoints[Math.floor(Math.random() * this.map.airDropPoints.length)];
    let pool = PICKUP_POOL;
    if (this.gameData && typeof this.gameData.getAirdropPickups === 'function') {
      try {
        const list = this.gameData.getAirdropPickups();
        if (Array.isArray(list) && list.length > 0) {
          const valid = list.map((x) => Number(x.id || x)).filter((id) => PICKUP_POOL.includes(id) || id === 30110);
          if (valid.length > 0) pool = valid;
        }
      } catch (_) {}
    }
    const candidates = this.mode === 'home' ? [...pool, 30110] : pool;
    const tplId = candidates[Math.floor(Math.random() * candidates.length)];

    this.broadcast('SceneMessage.NotifyAirDropProp', {
      m_nSceneId: this.sceneId,
      m_propId: tplId,
      m_x: safeInt16(pt.x),
      m_y: safeInt16(pt.y),
      m_bCamp: 0,
    });
    this.pendingAirdrops.push({
      spawnAt: now + 1000, // matches AIRDROP_ITEM_AT = 1.0s in battle_fx.gd
      templateId: tplId,
      x: pt.x,
      y: pt.y,
    });
  }

  _tickAirdropsAndItems(now, frame) {
    // Periodic airdrops every 35s
    if (this._nextAirdropAt > 0 && now >= this._nextAirdropAt && this.mode !== 'world_boss') {
      this._nextAirdropAt = now + 35000;
      this._triggerAirdrop(now);
    }

    // Periodic Happy Mode score cards
    if (this.mode === 'happy' && this._nextHappyCardAt > 0 && now >= this._nextHappyCardAt) {
      this._nextHappyCardAt = now + 10000;
      const rx = 180 + Math.floor(Math.random() * Math.max(100, this.map.width - 360));
      const ry = 180 + Math.floor(Math.random() * Math.max(100, this.map.height - 360));
      const pt = this._findClearSpawnNear(rx, ry, this.nextSceneItemSeq);
      this.spawnSceneItem(30110, pt.x, pt.y, { isHappyCard: true, expireAt: now + 30000 });
    }

    // Spawn landed airdrops
    for (let i = this.pendingAirdrops.length - 1; i >= 0; i--) {
      const ad = this.pendingAirdrops[i];
      if (now >= ad.spawnAt) {
        this.pendingAirdrops.splice(i, 1);
        this.spawnSceneItem(ad.templateId, ad.x, ad.y);
      }
    }

    // Phase 6 Repair / Heal Stations (iType === 6: 1007/1008/3003 — map_objects.py:181-188)
    // Touching injured tank gets 4% maxHP/s x 5s (buff 10) + 15s CD (buff 11) + box CD visual (buff 40001)
    for (const box of this.staticNpcs.values()) {
      if (box.dead || !box.isRepairBox) continue;
      if (now < (box.cooldownReadyAt || 0)) continue;
      for (const t of this.tanks.values()) {
        if (t.dead || t.disappeared || t.hp >= t.maxHp || now < (t.repairReadyAt || 0)) continue;
        if (box.camp !== 0 && box.camp !== t.camp) continue;
        if (Math.hypot(t.x - box.x, t.y - box.y) <= (box.healRadius || 144)) {
          t.repairReadyAt = now + 15000;
          box.cooldownReadyAt = now + 15000;
          skillEngine.applyBuff(this, t, 10, box.id, 5000);
          skillEngine.applyBuff(this, t, 11, box.id, 15000);
          skillEngine.applyBuff(this, box, 40001, box.id, 15000);
          break;
        }
      }
    }

    // SceneItem expiration & pickup consumption
    for (const [itemId, item] of Array.from(this.sceneItems.entries())) {
      if (item.expireAt > 0 && now >= item.expireAt) {
        this.sceneItems.delete(itemId);
        frame.delVec.push(itemId);
        continue;
      }
      if (item.isZoneMarker) continue;

      for (const tank of this.tanks.values()) {
        if (tank.dead || tank.disappeared) continue;
        if (Math.hypot(tank.x - item.x, tank.y - item.y) > 56) continue;

        let consumed = false;
        if (item.isWorldBossOrb || item.templateId === 483) {
          if (tank.wbEnergy < 8) {
            for (let eb = 483; eb <= 489; eb++) {
              skillEngine.removeBuffByTemplate(this, tank, eb, frame);
            }
            tank.wbEnergy += 1;
            const flatBonus = WORLD_BOSS_ENERGY_FLAT[Math.min(7, tank.wbEnergy)] || 2500;
            const pctBonus = Math.round(((tank.baseStats && tank.baseStats.attack) || 180) * 0.05);
            tank.wbEnergyBonus = flatBonus + pctBonus;
            tank.wbEnergyExpireAt = now + 120000;
            skillEngine.applyBuff(this, tank, 482 + tank.wbEnergy, tank.id, 120000);
            skillEngine.recomputeEffectiveStats(tank);
            // Authentic World Boss 8-Energy Super Beam slot-1 swap (world_boss_mode.py:136-171)!
            if (tank.wbEnergy === 8 && tank.skills && tank.skills[1]) {
              skillEngine.triggerSlotSwap(this, tank, 1, tank.skills[1], 1020099, 120000, 0, { kind: 'wb_beam' });
            }
            consumed = true;
          }
        } else if (item.isHappyCard) {
          const prev = this.happyScores.get(tank.id) || 0;
          const next = prev + 1000;
          this.happyScores.set(tank.id, next);
          this._recomputeHappyLeader();
          this.broadcast('SceneMessage.UpdateObjScoreInfo', {
            m_reaon: 12, // Official Happy score-card pickup reason code (happy_hud.gd)
            m_values: { m_obj: tank.id, m_value: next },
            m_target: itemId,
          });
          consumed = true;
        } else if (item.templateId === 30110) {
          if (this.mode === 'home' && tank.battleLevel < 20) {
            this._grantBattleExp(tank, 150, item.x, item.y, false);
            consumed = true;
          }
        } else if (item.templateId === 412) {
          if (tank.hp < tank.maxHp) {
            this.applyHeal(tank, tank, Math.round(tank.maxHp * 0.18), frame);
            consumed = true;
          }
        } else if (item.templateId === 413) {
          // Authentic Pickup 413: 3-hit basic-attack block (map_objects.py:328-329, battle_runtime.py:1355-1358)
          tank.mapShieldHits = 3;
          skillEngine.applyBuff(this, tank, 30101, tank.id, -1);
          consumed = true;
        } else if (item.templateId === 414) {
          // Authentic Pickup 414: armor/shield-piercing + atk buffs 30102 + 30108 + 30109 (map_objects.py:331)
          skillEngine.applyBuff(this, tank, 30102, tank.id, 15000);
          skillEngine.applyBuff(this, tank, 30108, tank.id, 15000);
          skillEngine.applyBuff(this, tank, 30109, tank.id, 15000);
          consumed = true;
        } else if (item.templateId === 417) {
          skillEngine.applyBuff(this, tank, 30105, tank.id, 10000);
          consumed = true;
        } else if (item.templateId === 418) {
          skillEngine.applyBuff(this, tank, 30106, tank.id, 20000);
          consumed = true;
        } else if (item.templateId === 105 || item.templateId === 106) {
          skillEngine.removeBuffByTemplate(this, tank, 203, frame);
          skillEngine.removeBuffByTemplate(this, tank, 204, frame);
          tank.mapAmmo = { template: item.templateId, remaining: 15 };
          skillEngine.applyBuff(this, tank, item.templateId === 105 ? 203 : 204, tank.id, -1);
          consumed = true;
        } else {
          // Generic pickup fallback: small heal + speed
          this.applyHeal(tank, tank, Math.round(tank.maxHp * 0.12), frame);
          consumed = true;
        }

        if (consumed) {
          this.sceneItems.delete(itemId);
          frame.delVec.push(itemId);
          break;
        }
      }
    }
  }

  // ==========================================================================
  // Map Portals (chunk tag 13 -> 1589 SyncPortalData + 1606 NotifyTownPortal)
  // ==========================================================================
  _tickPortals(now) {
    if (this.portals.size === 0) return;
    let changed = false;

    for (const tank of this.tanks.values()) {
      if (tank.portalExitId) {
        const exitP = this.portals.get(tank.portalExitId);
        if (!exitP || Math.hypot(tank.x - exitP.x, tank.y - exitP.y) > exitP.radius + 16) {
          tank.portalExitId = 0;
        }
      }
    }

    for (const p of this.portals.values()) {
      if (!p.destIndices.length) continue;
      if (p.state === 2 && now >= p.readyAt) {
        p.state = 1;
        changed = true;
      }
      if (p.state !== 1) continue;

      const destPortal = this.portals.get(p.destIndices[0]);
      if (!destPortal) continue;

      for (const tank of this.tanks.values()) {
        if (tank.dead || tank.stunned || tank.disappeared || tank.portalExitId === p.index) continue;
        if (Math.hypot(tank.x - p.x, tank.y - p.y) > p.radius) continue;

        const land = this._findClearSpawnNear(destPortal.x, destPortal.y, tank.id);
        tank.x = land.x;
        tank.y = land.y;
        tank.portalExitId = destPortal.index;

        this.broadcast('MovementMessage.NotifyTownPortal', {
          m_sceneId: this.sceneId,
          m_oid: tank.id,
          m_x: safeInt16(land.x),
          m_y: safeInt16(land.y),
        });

        p.state = 2;
        p.readyAt = now + p.cooldownMs;
        changed = true;
        break;
      }
    }

    if (changed) {
      this.broadcast('SceneMessage.SyncPortalData', this._portalPayload());
    }
  }

  // ==========================================================================
  // Surrender Vote (512 / 513 -> 1597 / 1598 / 1599)
  // ==========================================================================
  handleSurrenderRequest(accountOid) {
    if (!this.started || this.ended) return;
    if (this.mode === 'happy' || this.mode === 'world_boss' || this.mode === 'guild_boss') {
      this.sendBulletinTo(Number(accountOid), 'Chế độ này không hỗ trợ đầu hàng.', '#ffaa44', 1);
      return;
    }
    const tank = this.tanks.get(Number(accountOid));
    if (!tank) return;
    const camp = tank.camp;
    const now = Date.now();
    const curSec = Math.floor(now / 1000);

    const existing = this.surrenderVotes.get(camp);
    if (existing && (existing.active || now < existing.nextAllowedAt)) {
      this.sendTo(tank.id, 'SceneMessage.NotifySurrenderVotationCoolTime', {
        m_nTime: Math.ceil(existing.nextAllowedAt / 1000),
      });
      return;
    }

    const campHumans = [];
    for (const h of this.humans.values()) {
      if (h.connected && !h.escaped && h.camp === camp) campHumans.push(h.accountOid);
    }
    const validCount = Math.max(1, campHumans.length);

    if (validCount <= 1) {
      this.broadcast(
        'SceneMessage.NotifyShowSurrenderVotation',
        {
          m_validCount: 1,
          m_nShowEndTime: curSec + 1,
          m_nNextTime: curSec + 120,
          m_nSponsor: tank.id,
        },
        (h) => !h.isObserver && h.camp === camp
      );
      this.broadcast(
        'SceneMessage.UpdateVotationInfo',
        { m_validCount: 1, m_vecVoteInfo: [2] },
        (h) => !h.isObserver && h.camp === camp
      );
      this.broadcastBulletin(`${tank.name} đã đầu hàng!`, '#ffaa44', 1);
      this.finishBattle(camp === 1 ? 2 : 1, 3);
      return;
    }

    const vote = {
      active: true,
      camp,
      sponsor: tank.id,
      validCount,
      votes: new Map([[tank.id, 2]]),
      endAtMs: now + 25000,
      nextAllowedAt: now + 120000,
    };
    this.surrenderVotes.set(camp, vote);

    this.broadcast(
      'SceneMessage.NotifyShowSurrenderVotation',
      {
        m_validCount: validCount,
        m_nShowEndTime: curSec + 25,
        m_nNextTime: curSec + 120,
        m_nSponsor: tank.id,
      },
      (h) => !h.isObserver && h.camp === camp
    );
    this.broadcast(
      'SceneMessage.UpdateVotationInfo',
      {
        m_validCount: validCount,
        m_vecVoteInfo: [2],
      },
      (h) => !h.isObserver && h.camp === camp
    );
  }

  handleSurrenderVote(accountOid, agree) {
    if (!this.started || this.ended) return;
    const tank = this.tanks.get(Number(accountOid));
    if (!tank) return;
    const vote = this.surrenderVotes.get(tank.camp);
    if (!vote || !vote.active) return;
    if (vote.votes.has(tank.id)) return;

    vote.votes.set(tank.id, agree ? 2 : 1);
    const vec = Array.from(vote.votes.values());

    this.broadcast(
      'SceneMessage.UpdateVotationInfo',
      {
        m_validCount: vote.validCount,
        m_vecVoteInfo: vec,
      },
      (h) => !h.isObserver && h.camp === tank.camp
    );

    const agreeCount = vec.filter((v) => v === 2).length;
    const denyCount = vec.filter((v) => v === 1).length;
    const needed = vote.validCount <= 2 ? vote.validCount : Math.ceil(vote.validCount * 0.6);

    if (agreeCount >= needed) {
      vote.active = false;
      this.broadcastBulletin(`Phe ${tank.camp === 1 ? 'Đỏ' : 'Xanh'} đã đồng ý đầu hàng!`, '#ffaa44', 1);
      this.finishBattle(tank.camp === 1 ? 2 : 1, 3);
    } else if (denyCount > vote.validCount - needed || vec.length >= vote.validCount) {
      vote.active = false;
      this.broadcast(
        'SceneMessage.NotifySurrenderVotationCoolTime',
        { m_nTime: Math.ceil(vote.nextAllowedAt / 1000) },
        (h) => !h.isObserver && h.camp === tank.camp
      );
      this.broadcastBulletin('Biểu quyết đầu hàng không được thông qua.', '#ffd700', 1, (h) => h.camp === tank.camp);
    }
  }

  _reconcileSurrenderVote(camp) {
    const vote = this.surrenderVotes.get(camp);
    if (!vote || !vote.active || this.ended) return;
    const activeOids = new Set();
    for (const h of this.humans.values()) {
      if (h.connected && !h.escaped && h.camp === camp) activeOids.add(h.accountOid);
    }
    for (const voterId of Array.from(vote.votes.keys())) {
      if (!activeOids.has(voterId)) vote.votes.delete(voterId);
    }
    vote.validCount = activeOids.size;
    if (vote.validCount <= 0) {
      vote.active = false;
      return;
    }
    const vec = Array.from(vote.votes.values());
    this.broadcast(
      'SceneMessage.UpdateVotationInfo',
      { m_validCount: vote.validCount, m_vecVoteInfo: vec },
      (h) => !h.isObserver && h.camp === camp
    );
    const agreeCount = vec.filter((v) => v === 2).length;
    const denyCount = vec.filter((v) => v === 1).length;
    const needed = vote.validCount <= 2 ? vote.validCount : Math.ceil(vote.validCount * 0.6);
    if (agreeCount >= needed) {
      vote.active = false;
      this.broadcastBulletin(`Phe ${camp === 1 ? 'Đỏ' : 'Xanh'} đã đồng ý đầu hàng!`, '#ffaa44', 1);
      this.finishBattle(camp === 1 ? 2 : 1, 3);
    } else if (denyCount > vote.validCount - needed || vec.length >= vote.validCount) {
      vote.active = false;
      this.broadcast(
        'SceneMessage.NotifySurrenderVotationCoolTime',
        { m_nTime: Math.ceil(vote.nextAllowedAt / 1000) },
        (h) => !h.isObserver && h.camp === camp
      );
      this.broadcastBulletin('Biểu quyết đầu hàng không được thông qua.', '#ffd700', 1, (h) => h.camp === camp);
    }
  }

  // ==========================================================================
  // In-Battle Chat & Commands (450)
  // ==========================================================================
  handleChat(accountOid, val) {
    const c = (val && val.m_contents) || {};
    const channel = Number(c.channel || 32);

    if (channel === 1) return false;

    const rawText = String(c.content || '').trim().slice(0, 512);
    if (!rawText) return true;

    const oid = Number(accountOid);
    const senderTank = this.tanks.get(oid);

    if (rawText.startsWith('/')) {
      if (this._handleSlashCommand(oid, senderTank, rawText)) {
        return true;
      }
    }

    if (channel !== 32 && channel !== 64) {
      return false;
    }

    const text =
      !rawText.startsWith('/') && this.gameData && typeof this.gameData.filterChatText === 'function'
        ? this.gameData.filterChatText(rawText)
        : rawText;

    const nowMs = Date.now();
    const senderHuman = this.humans.get(oid);
    const senderOb = this.observers.get(oid);
    const senderAcc =
      (senderHuman && senderHuman.session && senderHuman.session.account) ||
      (senderOb && senderOb.session && senderOb.session.account) ||
      null;
    const senderName =
      (senderTank && senderTank.name) ||
      (senderOb && senderOb.name) ||
      String(c.sender || 'Người chơi');
    const senderUuid = (senderTank && senderTank.charUuid) || (senderAcc && senderAcc.charUuid) || String(c.senderUuid || '');
    const senderGmLv = Math.max(0, Number((senderTank && senderTank.gmLevel) || (senderAcc && senderAcc.gmLevel) || 0));

    const out = {
      m_contents: {
        channel,
        senderVipLvl:
          c.senderVipLvl != null
            ? Number(c.senderVipLvl)
            : senderTank && senderTank.brief && senderTank.brief.charData && senderTank.brief.charData.nVipLevel != null
            ? Number(senderTank.brief.charData.nVipLevel)
            : 0,
        senderGmLv,
        receiverVipLvl: 0,
        senderOid: oid,
        senderUuid,
        sender: senderName,
        senderGid: oid,
        receiverOid: 0,
        receiverUuid: '',
        receiver: '',
        content: text,
        paramVec: String(c.paramVec || ''),
      },
      m_recvClientTime: skillEngine.msToU64Words(nowMs),
      m_recvChatTime: skillEngine.msToU64Words(nowMs),
    };

    const isBlockedBy = (h) => {
      if (!h || Number(h.accountOid) === oid) return false;
      const rAcc = h.session && h.session.account;
      if (!rAcc || !Array.isArray(rAcc.blacks) || rAcc.blacks.length === 0) return false;
      return (
        (senderUuid && rAcc.blacks.includes(senderUuid)) ||
        rAcc.blacks.includes(String(oid)) ||
        rAcc.blacks.includes(oid)
      );
    };

    if (channel === 64 && senderTank) {
      this.broadcast('ChatMessage.ChatMessage', out, (h) => !isBlockedBy(h) && (h.isObserver || h.camp === senderTank.camp));
    } else {
      this.broadcast('ChatMessage.ChatMessage', out, (h) => !isBlockedBy(h));
    }
    return true;
  }

  _handleSlashCommand(oid, sender, rawText) {
    const parts = rawText.split(/\s+/);
    const cmd = parts[0].toLowerCase();
    const adminCmds = new Set(['/heal', '/god', '/killbot', '/bots', '/addbot', '/end']);
    if (!adminCmds.has(cmd)) return false;

    const isGm = Boolean(sender && sender.gmLevel > 0);
    const isCustomHost = [1, 3, 4, 100].includes(this.roomType) && Number(oid) === Number(this.hostOid);
    if (!isGm && !isCustomHost) {
      this.sendBulletinTo(oid, 'Lệnh này chỉ dành cho GM hoặc Chủ Phòng ở phòng Tự Do/Tập Luyện.', '#ffaa44', 1);
      return true;
    }

    if (cmd === '/heal') {
      if (!sender || sender.dead) return true;
      skillEngine.clearBuffs(this, sender, true);
      const frame = this._newFrame();
      this.applyHeal(sender, sender, sender.maxHp - sender.hp, frame);
      sender.mp = sender.maxMp;
      frame.mpVec.push({ m_objId: sender.id, m_objMp: Math.round(sender.mp) });
      this.flushFrame(frame);
      this.sendBulletinTo(oid, 'Đã hồi đầy máu và năng lượng!', '#66ff99', 1);
      return true;
    }

    if (cmd === '/god') {
      if (!sender) return true;
      sender.godMode = !sender.godMode;
      skillEngine.recomputeEffectiveStats(sender);
      this.sendBulletinTo(
        oid,
        sender.godMode ? 'Đã bật chế độ Bất Tử (/god ON)!' : 'Đã tắt chế độ Bất Tử (/god OFF).',
        '#ffdd44',
        1
      );
      return true;
    }

    if (cmd === '/killbot') {
      const frame = this._newFrame();
      let killed = false;
      const myCamp = sender ? sender.camp : 1;
      for (const t of this.tanks.values()) {
        if (t.isBot && !t.dead && t.camp !== myCamp) {
          this.applyDamage(sender, t, t.hp + t.shield + 9999, {
            skillId: (sender && sender.skills && sender.skills[2]) || 1,
            harmType: 4,
            canCrit: true,
            frame,
          });
          killed = true;
          break;
        }
      }
      if (!killed) {
        for (const npc of this.aiNpcs.values()) {
          if (!npc.dead && npc.camp !== myCamp) {
            this.applyDamage(sender, npc, npc.hp + npc.shield + 9999, {
              skillId: (sender && sender.skills && sender.skills[2]) || 1,
              harmType: 4,
              canCrit: true,
              frame,
            });
            killed = true;
            break;
          }
        }
      }
      this.flushFrame(frame);
      if (!killed) this.sendBulletinTo(oid, 'Không còn bot địch đang sống.', '#ffaa44', 1);
      return true;
    }

    if (cmd === '/bots') {
      const arg = (parts[1] || '').toLowerCase();
      if (['on', 'normal', 'easy', 'hard', 'passive', 'off'].includes(arg)) {
        this.botMode = arg === 'on' ? 'normal' : arg;
      } else {
        this.botMode = this.botMode === 'passive' ? 'normal' : 'passive';
      }
      this.broadcastBulletin(`Chế độ AI Bot: ${this.botMode.toUpperCase()}`, '#66ddff', 1);
      return true;
    }

    if (cmd === '/addbot') {
      const campArg = Number(parts[1]);
      const camp = campArg === 1 || campArg === 2 ? campArg : sender ? 3 - sender.camp : 2;
      const tankIdArg = Number(parts[2]);
      const bot = this.spawnBotMidBattle(camp, tankIdArg > 0 ? tankIdArg : 0);
      if (bot) {
        this.broadcastBulletin(`Đã thêm ${bot.name} vào phe ${camp === 1 ? 'Đỏ' : 'Xanh'}!`, '#66ddff', 1);
      }
      return true;
    }

    if (cmd === '/end') {
      const winArg = Number(parts[1]);
      const winCamp = winArg === 1 || winArg === 2 ? winArg : sender ? sender.camp : 1;
      this.finishBattle(winCamp, 1);
      return true;
    }

    return false;
  }

  spawnBotMidBattle(camp = 2, tankIdOverride = 0, haloIdOverride = 0) {
    if (this.ended) return null;
    const botOid = globalBotOidSeq++;
    const poolIdx = botOid % BOT_TANK_POOL.length;
    const tankId = tankIdOverride || BOT_TANK_POOL[poolIdx];
    const name = `${BOT_NAMES[poolIdx]} #${botOid % 100}`;
    const externalId = getTankExternalFallback(this.gameData, tankId);
    const resolvedHaloId = normalizeHaloId(haloIdOverride);

    const spawns =
      this.mode === 'happy'
        ? this._getWalkableFfaSpawns(botOid)
        : camp === 1
        ? this.map.spawnPoints.camp1
        : this.map.spawnPoints.camp2;
    const basePt = spawns[this.tanks.size % Math.max(1, spawns.length)] || { x: camp === 1 ? 240 : this.map.width - 240, y: Math.round(this.map.height / 2) };
    const pt = this._findClearSpawnNear(basePt.x, basePt.y, botOid, botOid);
    const baseStats = skillEngine.computeBaseStats(this.gameData, tankId, 5, 0, 1);
    const botQPool = [510101, 510201, 510701, 511001];
    const skills = skillEngine.getTankSkillSlots(
      this.gameData,
      tankId,
      0,
      botQPool[botOid % botQPool.length],
      true,
      1
    );
    if (this.mode === 'home') {
      skills[12] = 408;
    }

    const botBrief = this._buildBrief(botOid, `bot-${botOid}`, name, camp, true, tankId, 5, externalId, null, null, 1, 1200, 5);
    if (botBrief && botBrief.otherData) {
      botBrief.otherData.haloId = resolvedHaloId;
    }

    const bot = {
      id: botOid,
      accountOid: botOid,
      charUuid: `bot-${botOid}`,
      name,
      camp,
      isBot: true,
      isTank: true,
      gmLevel: 0,
      botDifficulty: this.botMode === 'off' || this.botMode === 'passive' ? 'normal' : this.botMode,
      tankId,
      tankLevel: 5,
      stthLevel: 0,
      externalId,
      haloId: resolvedHaloId,
      skinFrameType: 0,
      motion: null,
      throwEndAt: 0,
      oneWay: false,
      sprayId: 1,
      oldElo: 1200,
      eloSectionId: 5,
      x: pt.x,
      y: pt.y,
      spawnX: pt.x,
      spawnY: pt.y,
      dir: camp === 1 ? 3 : 7,
      baseStats,
      usesMp: Boolean(baseStats.usesMp),
      hp: baseStats.maxHp,
      maxHp: baseStats.maxHp,
      mp: baseStats.mpRecover < 0 ? 0 : baseStats.maxMp,
      maxMp: baseStats.maxMp,
      shield: 0,
      speed: baseStats.speed,
      fireRate: baseStats.fireRate,
      fireRange: baseStats.fireRange,
      effectiveAttack: baseStats.attack,
      effectiveEgAttack: baseStats.egAttack,
      effectiveArmor: baseStats.armor,
      effectiveEgArmor: baseStats.egArmor,
      centesis: baseStats.centesis,
      egCentesis: baseStats.egCentesis,
      critRate: baseStats.critRate,
      critDamage: baseStats.critDamage || 2.0,
      damageAmp: baseStats.damageAmp || 1.0,
      outgoingDmgMod: 1.0,
      damageTakenMod: baseStats.damageTakenMod || 1.0,
      healReceivedMod: 1.0,
      ccDurationMod: 1.0,
      baseLifesteal: baseStats.lifesteal || 0,
      dmgReduction: 0,
      skillCdRate: baseStats.skillCdRate || 0,
      skills,
      cooldowns: {},
      slotSwaps: new Map(),
      slotCharges: new Map(),
      buffs: new Map(),
      basicShotCount: 0,
      stunned: false,
      rooted: false,
      silenced: false,
      banBits: 0,
      stealthed: false,
      disappeared: false,
      invulnerable: false,
      unstoppable: false,
      hasRadar: false,
      godMode: false,
      dead: false,
      respawnAt: 0,
      lifeCount: 99,
      freeRevivesUsed: 0,
      battleLevel: 1,
      battleExp: 0,
      kills: 0,
      deaths: 0,
      assists: 0,
      streak: 0,
      multiKill: 0,
      lastKillAt: 0,
      harm: 0,
      buildingHarm: 0,
      worldBossHarm: 0,
      wbHarmSynced: 0,
      guildBossHarm: 0,
      gbHarmSynced: 0,
      wbEnergy: 0,
      wbEnergyBonus: 0,
      damageTaken: 0,
      heal: 0,
      score: 0,
      destroyedNpcs: 0,
      lastSprayAt: 0,
      lastAggroAt: 0,
      repairReadyAt: 0,
      portalExitId: 0,
      mapAmmo: null,
      activeChannel: null,
      passiveMeta: null,
      passiveLastProcAt: 0,
      passiveDefProcAt: 0,
      escaped: false,
      recentDamagers: new Map(),
      brief: botBrief,
    };

    skillEngine.initTankSkillCharges(this.gameData, bot);
    skillEngine.recomputeEffectiveStats(bot);
    this._applyLevelRingAndHalo(bot, { silent: true });
    this.tanks.set(botOid, bot);
    if (this.mode === 'happy') this.happyScores.set(botOid, 0);

    this.broadcast('TankMessage.NotifyAddTank', { m_selfData: this._toTankInfo(bot) });
    skillEngine.applyTankPassives(this, bot);
    this.broadcastStats();
    return bot;
  }

  // ==========================================================================
  // Disconnect / Early Exit Handling
  // ==========================================================================
  handlePlayerExit(accountOid, exitType = 0) {
    const oid = Number(accountOid);
    const isObserver = this.observers.has(oid);

    this.sendTo(oid, 'SceneMessage.NotifyExitBattle', {
      m_nErrId: 0,
      m_nSceneId: this.sceneId,
      m_nCharId: oid,
      m_exitType: Number(exitType) || 0,
      m_isLook: isObserver ? 1 : 0,
    });

    if (isObserver) {
      this.observers.delete(oid);
      if (this.onPlayerExit) this.onPlayerExit(oid, exitType);
      return;
    }

    const h = this.humans.get(oid);
    if (h) {
      if (h.reattachTimer) {
        clearTimeout(h.reattachTimer);
        h.reattachTimer = null;
      }
      h.connected = false;
      h.voluntaryExit = true;
      if (!this.ended) {
        h.escaped = true;
        const tank = this.tanks.get(oid);
        if (tank) {
          tank.escaped = true;
          tank.isBot = true;
          this.broadcastBulletin(`${tank.name} đã rời trận.`, '#ffaa66', 1);
        }
        this._reconcileSurrenderVote(h.camp);
      }
    }

    if (this.onPlayerExit) {
      try {
        this.onPlayerExit(oid, exitType);
      } catch (_) {}
    }

    this._checkEmpty();
  }

  handlePlayerDisconnect(accountOid) {
    const oid = Number(accountOid);
    if (this.observers.has(oid)) {
      this.observers.delete(oid);
      return;
    }
    const h = this.humans.get(oid);
    if (!h) return;
    if (h.reattachTimer) {
      clearTimeout(h.reattachTimer);
      h.reattachTimer = null;
    }
    h.connected = false;
    h.session = null;
    h.disconnectedAt = Date.now();

    if (!this.ended) {
      const tank = this.tanks.get(oid);
      if (tank) {
        if (this.disconnectAiTakeoverMs === 0) {
          tank.isBot = true;
        }
        // Keep tank in battle without marking voluntaryExit so player can reattach via reattachPlayer()
        this.broadcastBulletin(`${tank.name} đã mất kết nối (có thể kết nối lại).`, '#ffaa66', 1);
      }
      this._reconcileSurrenderVote(h.camp);
      if (!this.started && !this.ended && this._connectedHumanCount() > 0) {
        let allLoaded = true;
        for (const other of this.humans.values()) {
          if (other.connected && !other.escaped && !other.loaded) {
            allLoaded = false;
            break;
          }
        }
        if (allLoaded) this.start();
      }
    }

    this._checkEmpty();
  }

  _ejectObserversOnEmpty() {
    for (const [obOid, ob] of Array.from(this.observers.entries())) {
      if (ob && ob.session) {
        if (this._isSessionOpen(ob.session)) {
          try {
            ob.session.send('SceneMessage.NotifyExitBattle', {
              m_nErrId: 0,
              m_nSceneId: this.sceneId,
              m_nCharId: obOid,
              m_exitType: 0,
              m_isLook: 1,
            });
          } catch (_) {}
        }
        if (ob.session.battle === this) {
          ob.session.battle = null;
        }
      }
    }
    this.observers.clear();
  }

  _checkEmpty() {
    if (this._connectedHumanCount() > 0) return;
    let hasReattachable = false;
    if (this.started && !this.ended && this.reconnectGraceMs > 0) {
      for (const other of this.humans.values()) {
        if (!other.voluntaryExit) {
          hasReattachable = true;
          break;
        }
      }
    }
    if (hasReattachable) {
      if (!this.emptyGraceTimer) {
        this.emptyGraceTimer = setTimeout(() => {
          this.emptyGraceTimer = null;
          if (!this.ended && this._connectedHumanCount() === 0) {
            this._ejectObserversOnEmpty();
            this.stop();
            if (this.onEmpty && !this._emptyFired) {
              this._emptyFired = true;
              try {
                this.onEmpty(this.sceneId);
              } catch (_) {}
            }
          }
        }, this.reconnectGraceMs);
        if (this.emptyGraceTimer.unref) this.emptyGraceTimer.unref();
      }
    } else {
      this._ejectObserversOnEmpty();
      this.stop();
      if (this.onEmpty && !this._emptyFired) {
        this._emptyFired = true;
        try {
          this.onEmpty(this.sceneId);
        } catch (_) {}
      }
    }
  }

  // ==========================================================================
  // Combat: Damage, Heal, EXP, Leveling, Kills, NPCs
  // ==========================================================================
  _newFrame() {
    return {
      moveVec: [],
      fireVec: [],
      skillVec: [],
      hpVec: [],
      deadVec: [],
      mpVec: [],
      blowUpVec: [],
      delVec: [],
      overVec: [],
      shieldVec: [],
      hpChgVec: [],
    };
  }

  flushFrame(frame) {
    if (
      frame.moveVec.length ||
      frame.fireVec.length ||
      frame.skillVec.length ||
      frame.hpVec.length ||
      frame.deadVec.length ||
      frame.mpVec.length ||
      frame.blowUpVec.length ||
      frame.delVec.length ||
      frame.overVec.length ||
      frame.shieldVec.length
    ) {
      this.broadcast('SceneMessage.SyncSceneData', {
        m_moveVec: frame.moveVec,
        m_fireVec: frame.fireVec,
        m_skillVec: frame.skillVec,
        m_hpVec: frame.hpVec,
        m_deadVec: frame.deadVec,
        m_mpVec: frame.mpVec,
        m_blowUpVec: frame.blowUpVec,
        m_delVec: frame.delVec,
        m_overVec: frame.overVec,
        m_shieldVec: frame.shieldVec,
      });
    }
    if (frame.hpChgVec.length) {
      this.broadcast('SceneMessage.SyncHpChange', {
        m_hpChgInfoVec: frame.hpChgVec,
      });
    }
  }

  syncActorAttrChanges(actor, chg) {
    if (!actor || !actor.isTank || !chg) return;
    if (chg.speedChanged) {
      this.broadcast('TankMessage.UpdateTankAttr', {
        m_acctOid: actor.id,
        m_updateType: 1,
        m_iUpdateVal: Math.round(actor.speed),
      });
    }
    if (chg.fireRateChanged) {
      this.broadcast('TankMessage.UpdateTankAttr', {
        m_acctOid: actor.id,
        m_updateType: 4,
        m_iUpdateVal: Math.round(actor.fireRate),
      });
    }
    if (chg.maxHpChanged) {
      this.broadcast('TankMessage.UpdateTankAttr', {
        m_acctOid: actor.id,
        m_updateType: 3,
        m_iUpdateVal: Math.round(actor.maxHp),
      });
    }
  }

  _isBaseProtected(baseNpc) {
    if (!baseNpc || !baseNpc.isBase || baseNpc.camp === 0) return false;
    const campTowers = [];
    for (const other of this.staticNpcs.values()) {
      if (other.isTower && other.camp === baseNpc.camp) campTowers.push(other);
    }
    if (campTowers.length === 0) return false;

    // Maps 12/14/50/169 have outer towers + inner high-tier guardian tower(s) (9600/24000 vs 3600/7200 HP):
    // breaking the inner guardian tower unlocks the Base without requiring every far-lane outer tower!
    let maxHp = 0;
    let minHp = Infinity;
    for (const tw of campTowers) {
      const mh = Number(tw.maxHp || 0);
      if (mh > maxHp) maxHp = mh;
      if (mh < minHp) minHp = mh;
    }
    if (maxHp > minHp && minHp > 0) {
      const guardianThreshold = maxHp * 0.9;
      return campTowers.some((tw) => !tw.dead && Number(tw.maxHp || 0) >= guardianThreshold);
    }

    // Symmetrical multi-lane maps (e.g. Map 333 with 3 equal 9000-HP lane towers): breaking ANY 1 lane opens the Base!
    if (campTowers.length >= 2) {
      return campTowers.every((tw) => !tw.dead);
    }
    return !campTowers[0].dead;
  }

  applyHeal(caster, target, rawHeal, frame = null) {
    if (!target || target.dead || rawHeal <= 0) return 0;
    if (target.isWorldBossMain || target.isBombCart) return 0;
    // Authentic Mất Máu (510610) 100% healing block (battle_runtime.py:1070)
    if (skillEngine.hasBuffTemplate(target, 510610)) return 0;
    const healMod = clamp(target.healReceivedMod !== undefined ? Number(target.healReceivedMod) : 1.0, 0, 2.0);
    if (healMod <= 0) return 0;
    const before = target.hp;
    const heal = Math.min(Math.round(rawHeal * healMod), Math.max(0, target.maxHp - before));
    if (heal <= 0) return 0;

    target.hp = before + heal;
    if (caster && caster.isTank) caster.heal += heal;

    const f = frame || this._newFrame();
    f.hpVec.push({ m_objId: target.id, m_objHp: Math.round(target.hp) });
    f.hpChgVec.push({
      m_objId: target.id,
      m_objHp: heal,
      m_nFury: 0,
      m_casterId: caster ? caster.id : target.id,
    });
    if (!frame) this.flushFrame(f);
    return heal;
  }

  applyDamage(attacker, target, rawDamage, options = {}) {
    if (!target || target.dead || target.disappeared || this.ended) return 0;
    if (target.damageImmune || target.isHostage || target.isPveGate || target.isAiDoor || target.isPveHazard) {
      return 0;
    }

    // Attribute summon damage to its owner tank
    const creditAttacker =
      attacker && attacker.isSummon && attacker.ownerId ? this.getActor(attacker.ownerId) || attacker : attacker;

    // Authentic Map 70 Escort: 4103/4104 goal bases are immune to non-cart damage (escort_mode.py)!
    if (this.mode === 'escort' && target.isBase && !options.fromBombCart) {
      return 0;
    }

    if (target.isBase && this._isBaseProtected(target)) {
      if (creditAttacker && creditAttacker.isTank && !creditAttacker.isBot) {
        const now = Date.now();
        if (!creditAttacker._lastBaseWarnAt || now - creditAttacker._lastBaseWarnAt > 3000) {
          creditAttacker._lastBaseWarnAt = now;
          this.sendBulletinTo(creditAttacker.id, 'Hãy phá hủy Bệ Pháo địch trước khi tấn công Căn Cứ!', '#ffcc44', 1);
        }
      }
      return 0;
    }

    const isBuilding = Boolean(target.isStaticNpc);
    let { damage, isCrit } = skillEngine.calculateDamage(creditAttacker, target, rawDamage, {
      harmType: options.harmType || 1,
      canCrit: Boolean(options.canCrit),
      isBuilding,
      buildingAmend: options.buildingAmend !== undefined ? options.buildingAmend : 100,
    });
    if (damage <= 0) return 0;

    // Authentic 4-hit ordinary destructible obstacles (map_objects.py:110-113)
    if (target.isOrdinaryObstacle && target.maxHp > 0) {
      damage = Math.max(1, Math.ceil(target.maxHp / 4));
    }

    const f = options.frame || this._newFrame();
    const now = Date.now();

    // Authentic Pickup 413 (30101): blocks up to 3 basic attacks unless attacker has Pickup 414 (30102)
    if (
      options.isBasic &&
      target.mapShieldHits > 0 &&
      skillEngine.hasBuffTemplate(target, 30101) &&
      !(creditAttacker && skillEngine.hasBuffTemplate(creditAttacker, 30102))
    ) {
      target.mapShieldHits -= 1;
      if (target.mapShieldHits <= 0) {
        skillEngine.removeBuffByTemplate(this, target, 30101, f);
      }
      if (!options.frame) this.flushFrame(f);
      return 0;
    }

    if (creditAttacker && creditAttacker.isTank) {
      creditAttacker.lastAggroAt = now;
    }

    const { remainingLoss: hpLoss } = skillEngine.absorbShieldDamage(this, target, damage, f);

    const hpBefore = target.hp;
    if (hpLoss > 0) {
      target.hp = Math.max(0, target.hp - hpLoss);
    }
    const actualHpLoss = Math.max(0, Math.round(hpBefore - target.hp));

    if (creditAttacker && creditAttacker.isTank) {
      // Credit actual HP loss (no overkill inflation, matching pk_rules.py:51-58 & combat_math.py:262)
      creditAttacker.harm += actualHpLoss;
      if (isBuilding) creditAttacker.buildingHarm = (creditAttacker.buildingHarm || 0) + actualHpLoss;
      if (target.isWorldBossMain && this.worldBoss) {
        creditAttacker.worldBossHarm = (creditAttacker.worldBossHarm || 0) + actualHpLoss;
        this.worldBoss.hp = Math.round(target.hp);
        this.worldBoss.totalDamage += actualHpLoss;
        this.worldBoss.unsyncedDamage += actualHpLoss;
        if (target.hp <= 0 && !creditAttacker.isBot) {
          this.worldBoss.lastHitOid = creditAttacker.accountOid || creditAttacker.id;
        }
      }
      if (target.isGuildBoss && this.guildBoss) {
        creditAttacker.guildBossHarm = (creditAttacker.guildBossHarm || 0) + actualHpLoss;
        this.guildBoss.hp = Math.round(target.hp);
        this.guildBoss.totalDamage += actualHpLoss;
        this.guildBoss.unsyncedDamage += actualHpLoss;
      }
    }
    if (target.isTank) {
      target.damageTaken += actualHpLoss;
      if (damage > 0 && target.activeChannel && target.activeChannel.kind === 'recall') {
        skillEngine.cancelChannel(this, target);
      }
      if (creditAttacker && creditAttacker.isTank && creditAttacker.id !== target.id && actualHpLoss > 0) {
        target.recentDamagers.set(creditAttacker.id, now);
      }
    } else if (target.isAiNpc && actualHpLoss > 0) {
      // Damaged PVE enemies immediately aggro onto attackers even outside normal notice range!
      target.aggroedUntil = now + 10000;
    }

    f.hpVec.push({ m_objId: target.id, m_objHp: Math.round(target.hp) });
    f.hpChgVec.push({
      m_objId: target.id,
      m_objHp: -damage,
      m_nFury: isCrit ? 1 : 0,
      m_casterId: creditAttacker ? creditAttacker.id : 0,
    });

    if (target.hp <= 0) {
      this._handleDeath(creditAttacker, target, options.skillId || 1, f);
    } else if (target.isTank) {
      skillEngine.onTakeDamage(this, target, f);
    } else if (target.isBoss && this.mode === 'kill_ai') {
      this._checkPveBossPhases(target, f);
    }

    if (!options.frame) this.flushFrame(f);
    return actualHpLoss;
  }

  _sendBuyLifePrompt(oid) {
    // Raw S2C 1576: i32 free, i32 coin, i32 cash (12 bytes) per game_client.gd:1242-1267 (#24)
    const tank = this.tanks.get(Number(oid));
    const freeLeft = tank && Number(tank.freeRevivesUsed || 0) >= 1 ? 0 : 1;
    const buf = Buffer.alloc(12);
    buf.writeInt32LE(freeLeft, 0); // 1 free revive max per match
    buf.writeInt32LE(200, 4);      // 200 silver
    buf.writeInt32LE(10, 8);       // 10 cash
    this.sendRawTo(oid, 1576, buf);
  }

  _handleDeath(attacker, target, skillId, frame) {
    if (target.dead) return;
    if (target.isTank && skillEngine.onPreDeath(this, target, attacker, frame)) {
      return;
    }
    target.dead = true;
    target.hp = 0;
    const now = Date.now();

    // ------------------------------------------------------------------------
    // Case A: Tank killed
    // ------------------------------------------------------------------------
    if (target.isTank) {
      skillEngine.clearActorCombatState(this, target);
      skillEngine.clearBuffs(this, target, false, true);
      target.mapAmmo = null;
      target.mapShieldHits = 0;
      target.shield = 0;
      target.wbEnergy = 0;
      target.wbEnergyBonus = 0;
      target.wbEnergyExpireAt = 0;
      target.deaths += 1;
      const deadStreak = target.streak;
      target.streak = 0;
      const wasHappyLeader = this.mode === 'happy' && this.happyLeaderId > 0 && target.id === this.happyLeaderId;

      // Authentic 5s assist window (pk_rules.py:10, 113)
      const assists = [];
      for (const [aid, ts] of target.recentDamagers.entries()) {
        if (now - ts <= 5000 && (!attacker || aid !== attacker.id)) {
          const helper = this.tanks.get(aid);
          if (helper && (!attacker || helper.camp === attacker.camp || this.mode === 'happy')) {
            assists.push(aid);
            helper.assists += 1;
            helper.score += 50;
            this._grantBattleExp(helper, 45, target.x, target.y, false);
            skillEngine.onTankKillOrAssist(this, helper);
          }
        }
      }
      target.recentDamagers.clear();

      let killerStreak = 0;
      let contKill = 0;
      let isFB = 0;

      if (attacker && attacker.isTank && attacker.id !== target.id) {
        attacker.kills += 1;
        attacker.streak += 1;
        skillEngine.onTankKillOrAssist(this, attacker);
        killerStreak = attacker.streak;
        // Official 8s multi-kill window (#10 / #20)
        if (now - attacker.lastKillAt <= 8000) {
          attacker.multiKill += 1;
        } else {
          attacker.multiKill = 1;
        }
        attacker.lastKillAt = now;
        contKill = attacker.multiKill;

        if (!this.firstBloodDone) {
          this.firstBloodDone = true;
          isFB = 1;
        }

        attacker.score += 100 + (isFB ? 50 : 0);
        this._grantBattleExp(attacker, 100 + (isFB ? 40 : 0), target.x, target.y, true);

        if (attacker.camp === 1) this.redKills += 1;
        else if (attacker.camp === 2) this.blueKills += 1;

        if (this.mode === 'happy') {
          const prev = this.happyScores.get(attacker.id) || 0;
          const bonus = wasHappyLeader ? 2000 : 1000;
          const next = prev + bonus;
          this.happyScores.set(attacker.id, next);
          this.broadcast('SceneMessage.UpdateObjScoreInfo', {
            m_reaon: wasHappyLeader ? 11 : 4, // 11 = dethrone leader (+2000), 4 = normal kill (+1000)
            m_values: { m_obj: attacker.id, m_value: next },
            m_target: target.id,
          });
          if (wasHappyLeader && assists.length > 0) {
            for (const aid of assists) {
              const aprev = this.happyScores.get(aid) || 0;
              const anext = aprev + 1000;
              this.happyScores.set(aid, anext);
              this.broadcast('SceneMessage.UpdateObjScoreInfo', {
                m_reaon: 13, // 13 = assist on leader (+1000)
                m_values: { m_obj: aid, m_value: anext },
                m_target: target.id,
              });
            }
          }
          this._recomputeHappyLeader();
        }
      }

      this.broadcast('SceneMessage.NotifyKillInfo', {
        m_killInfo: {
          m_killerObjId: attacker ? attacker.id : 0,
          m_deadObjId: target.id,
          m_skillId: Number(skillId) || (attacker && attacker.skills && attacker.skills[0]) || 1,
          m_dead_x: safeInt16(target.x),
          m_dead_y: safeInt16(target.y),
          m_contKillCount: clamp(contKill, 0, 10),
          m_killerKillCount: clamp(killerStreak, 0, 20),
          m_deadKillCount: clamp(deadStreak, 0, 20),
          m_isFirstBlood: isFB,
          m_assistTankId: assists,
        },
      });

      this.broadcastKillScore();
      this.broadcastStats();

      if (this.mode === 'death') {
        target.respawnAt = 0;
        this._checkDeathRoundEnd();
      } else if (this.mode === 'kill_ai') {
        target.lifeCount = Math.max(0, target.lifeCount - 1);
        this.broadcast('TankMessage.UpdateTankAttr', {
          m_acctOid: target.id,
          m_updateType: 5,
          m_iUpdateVal: target.lifeCount,
        });
        if (target.lifeCount > 0) {
          target.respawnAt = now + this.respawnMs;
          this.broadcast('TankMessage.NotifyTankRelive', {
            m_acctOid: target.id,
            m_iReliveTime: this.respawnMs,
          });
          if (!target.isBot) {
            this._sendBuyLifePrompt(target.id);
          }
        } else {
          target.respawnAt = 0;
          if (!target.isBot) {
            if (this.pveBuyLifeGraceMs > 0) {
              this.broadcast('TankMessage.NotifyTankRelive', {
                m_acctOid: target.id,
                m_iReliveTime: this.pveBuyLifeGraceMs,
              });
            }
            this._sendBuyLifePrompt(target.id);
          }
          this._checkPveDefeat(now);
        }
      } else {
        const rawDelayMs =
          this.mode === 'home' || this.mode === 'escort'
            ? Math.min(30000, 5000 * (1 + Math.floor(Math.max(0, now - (this.startTimeMs || now)) / 120000)))
            : this.respawnMs;
        const delayMs = Math.max(1500, Math.round(rawDelayMs * (1 - clamp(target.respawnReduction || 0, 0, 0.5))));
        target.respawnAt = now + delayMs;
        this.broadcast('TankMessage.NotifyTankRelive', {
          m_acctOid: target.id,
          m_iReliveTime: delayMs,
        });
        if (!target.isBot && (this.mode === 'world_boss' || this.mode === 'guild_boss')) {
          this._sendBuyLifePrompt(target.id);
        }

        if (this.mode === 'alive' && (this.redKills >= this.killTarget || this.blueKills >= this.killTarget)) {
          this.finishBattle(this.redKills >= this.blueKills ? 1 : 2, 1);
        }
      }
      return;
    }

    // ------------------------------------------------------------------------
    // Case B: Static NPC destroyed (Base / Tower / Crate / Wall / Explosive Barrel / Repair Box)
    // ------------------------------------------------------------------------
    if (target.isStaticNpc) {
      // Static NPC collision is checked live via _solidStaticNpcs (skipping dead), so NEVER mutate
      // permanent tag-6 terrain blockedBitmap/wallBitmap when destroying crates/gates!
      frame.delVec.push(target.id);
      pveEngine.onStaticNpcDestroyed(this, target, now, frame);

      if (attacker && attacker.isTank) {
        attacker.destroyedNpcs += 1;
        attacker.score += target.score || 40;
        this._grantBattleExp(attacker, target.expReward || 60, target.x, target.y, true);
        if (target.campExpReward > 0) {
          for (const mate of this.tanks.values()) {
            if (!mate.dead && mate.camp === attacker.camp && mate.id !== attacker.id) {
              this._grantBattleExp(mate, target.campExpReward, target.x, target.y, false);
            }
          }
        }
        if (target.npcType === 6 || target.isHealStation) {
          this.applyHeal(attacker, attacker, Math.round(attacker.maxHp * 0.25), frame);
        }
      }

      // Phase 5 Explosive Barrel / Hazard AoE Detonation (supports chain explosions across adjacent crates/barrels!)
      if (target.isExplosive) {
        const blastR = Math.max(120, target.deathRadius || 168);
        const blastDmg = Math.max(220, target.deathDamage || 320);
        frame.skillVec.push({
          m_nCasterId: attacker ? attacker.id : target.id,
          m_nTargetId: 0,
          m_nSkillId: 1020095,
          m_StartX: safeInt16(target.x),
          m_StartY: safeInt16(target.y),
          m_x: safeInt16(target.x),
          m_y: safeInt16(target.y),
          m_isReady: 1,
          m_nCount: 1,
        });
        // Damage nearby alive tanks
        for (const t of this.tanks.values()) {
          if (t.dead || t.disappeared) continue;
          if (Math.hypot(t.x - target.x, t.y - target.y) <= blastR + 36) {
            this.applyDamage(attacker, t, blastDmg, {
              skillId: target.templateId || 1110,
              harmType: 2,
              canCrit: false,
              frame,
            });
          }
        }
        // Damage nearby alive AI NPCs
        for (const ai of Array.from(this.aiNpcs.values())) {
          if (ai.dead || ai.isTrap) continue;
          if (Math.hypot(ai.x - target.x, ai.y - target.y) <= blastR + 36) {
            this.applyDamage(attacker, ai, blastDmg, {
              skillId: target.templateId || 1110,
              harmType: 2,
              canCrit: false,
              frame,
            });
          }
        }
        // Chain detonation into adjacent destructible crates / barrels (safe: target.dead is already true!)
        for (const other of Array.from(this.staticNpcs.values())) {
          if (other.dead || other.id === target.id || !other.isDestructible || other.isBase || other.isTower) continue;
          if (Math.hypot(other.x - target.x, other.y - target.y) <= blastR + 48) {
            this.applyDamage(attacker, other, blastDmg, {
              skillId: target.templateId || 1110,
              harmType: 2,
              canCrit: false,
              frame,
            });
          }
        }
      }

      // Phase 6 Map 18 Totems: schedule static totem (1171/1172) respawn after 30s!
      if (
        this.mapHazards &&
        this.mapHazards.type === 'totems' &&
        Array.isArray(this.mapHazards.staticTotemTemplates) &&
        this.mapHazards.staticTotemTemplates.includes(target.templateId)
      ) {
        this.hazardState.pendingTotemRespawns.push({
          npc: target,
          respawnAt: now + Math.max(5000, Number(this.mapHazards.respawnMs || 30000)),
        });
      }

      // Phase 6 Map 1 Maya: gateLinks barrier unlock & Spider Nest swarm (2104)!
      if (this.mapHazards && this.mapHazards.type === 'maya' && Array.isArray(this.mapHazards.gateLinks)) {
        const link = this.mapHazards.gateLinks.find((g) => Number(g.instance) === Number(target.instanceId));
        if (link) {
          for (const remInst of link.removes || []) {
            this._removeStaticNpcByInstance(remInst, frame);
          }
          if (Number(link.spiderNestPoint) > 0 && Array.isArray(this.mapHazards.spiderNests)) {
            const nest = this.mapHazards.spiderNests.find((s) => Number(s.point) === Number(link.spiderNestPoint));
            if (nest) {
              this._spawnMayaSpiders(nest, attacker ? attacker.camp : 0);
            }
          }
        }
      }

      // Ordinary destructible crates have 30% drop chance for ground pickup SceneItem (4 << 26)
      if (!target.isBase && !target.isTower && target.npcType === 1 && Math.random() < 0.3) {
        const dropTpl = PICKUP_POOL[Math.floor(Math.random() * PICKUP_POOL.length)];
        this.spawnSceneItem(dropTpl, target.x, target.y);
      }

      if ([3, 4, 6].includes(target.npcType)) {
        this.broadcast('SceneMessage.NotifyKillInfo', {
          m_killInfo: {
            m_killerObjId: attacker ? attacker.id : 0,
            m_deadObjId: target.id,
            m_skillId: Number(skillId) || 1,
            m_dead_x: safeInt16(target.x),
            m_dead_y: safeInt16(target.y),
            m_contKillCount: 0,
            m_killerKillCount: 0,
            m_deadKillCount: 0,
            m_isFirstBlood: 0,
            m_assistTankId: [],
          },
        });
      }

      if (target.isTower) {
        this.broadcastBulletin(
          `Pháo Đài phe ${target.camp === 1 ? 'Đỏ' : 'Xanh'} đã bị phá hủy!`,
          '#ffaa44',
          1
        );
      }

      this.broadcastStats();

      if (target.isBase && (target.camp === 1 || target.camp === 2)) {
        this.finishBattle(3 - target.camp, 1);
      }
      return;
    }

    // ------------------------------------------------------------------------
    // Case C: AI NPC killed (BombCart, World Boss, Summon, or PVE wave enemy)
    // ------------------------------------------------------------------------
    if (target.isAiNpc) {
      // Escort BombCart destroyed -> clear escort buffs, hide, respawn at start in 10s (battle_runtime.py:1132)
      if (target.isBombCart) {
        this._clearCartBuffs(target, frame);
        frame.delVec.push(target.id);
        target.cartSpeed = 0;
        target.movingToIndex = -1;
        target.routeIndex = 1;
        target.x = target.spawnX;
        target.y = target.spawnY;
        target.respawnAt = now + 10000;
        this.broadcastBulletin(`${target.name} đã bị phá hủy! Sẽ hồi sinh sau 10 giây.`, '#ffaa44', 1);
        return;
      }

      // World Boss Main defeated -> sync final damage & victory!
      if (target.isWorldBossMain) {
        frame.deadVec.push({ m_AINpcId: target.id, m_x: safeInt16(target.x), m_y: safeInt16(target.y) });
        frame.delVec.push(target.id);
        this.aiNpcs.delete(target.id);
        this._syncWorldBossProgress(true);
        this.broadcastBulletin('BOSS Thế Giới đã bị tiêu diệt! Chiến thắng!', '#66ff99', 1);
        this.finishBattle(1, 1);
        return;
      }

      // Guild Boss defeated -> sync final damage & victory!
      if (target.isGuildBoss) {
        frame.deadVec.push({ m_AINpcId: target.id, m_x: safeInt16(target.x), m_y: safeInt16(target.y) });
        frame.delVec.push(target.id);
        this.aiNpcs.delete(target.id);
        this._syncGuildBossProgress(true);
        this.broadcastBulletin(`${target.name} đã bị hạ gục! Chiến thắng Quân Đoàn!`, '#66ff99', 1);
        this.finishBattle(1, 1);
        return;
      }

      // World Boss Minion -> drop Energy Orb (4 << 26, tpl 483) & schedule respawn
      if (target.isWorldBossMinion && this.worldBoss) {
        frame.deadVec.push({ m_AINpcId: target.id, m_x: safeInt16(target.x), m_y: safeInt16(target.y) });
        frame.delVec.push(target.id);
        this.aiNpcs.delete(target.id);
        this.spawnSceneItem(483, target.x, target.y, { isWorldBossOrb: true, expireAt: now + 15000 });
        if (!target.summoned) {
          this.worldBoss.pendingMinions.push({ point: target.wbPoint, spawnAt: now + 10000 });
        }
        return;
      }

      // Phase 6: Map 1 Maya Spider Bomb death detonation!
      if (target.isSpiderBomb) {
        this._detonateSpiderBomb(target, frame);
      }

      // Phase 6: Map 20/36 Cow/Minecart Escort destroyed -> schedule respawn at start
      if (target.isMapEscort) {
        target.respawnAt = now + Math.max(1500, Number(target.escortRespawnMs || 3000));
        frame.delVec.push(target.id);
        return;
      }

      // Phase 6: Map 18 AI Totem (2107/2108) or Map 1 Chieftain (2102) -> score + 30s respawn!
      if (target.isAiTotem || target.isChieftain) {
        target.respawnAt = now + Math.max(5000, Number(target.totemRespawnMs || 30000));
        frame.delVec.push(target.id);
        if (target.camp === 1 || target.camp === 2) {
          const scoreCamp = 3 - target.camp;
          const pts = target.isChieftain ? Number((this.mapHazards && this.mapHazards.questRewardScore) || 3) : 1;
          if (scoreCamp === 1) this.redKills += pts;
          else if (scoreCamp === 2) this.blueKills += pts;
          this.broadcastKillScore();
          if (this.mode === 'alive' && (this.redKills >= this.killTarget || this.blueKills >= this.killTarget)) {
            this.finishBattle(this.redKills >= this.blueKills ? 1 : 2, 1);
          }
        }
        return;
      }

      // Base Mode lane Robot killed -> grant battle EXP + delete without inflating tank kills
      if (target.isBaseRobot) {
        frame.deadVec.push({ m_AINpcId: target.id, m_x: safeInt16(target.x), m_y: safeInt16(target.y) });
        frame.delVec.push(target.id);
        this.aiNpcs.delete(target.id);
        if (attacker && attacker.isTank) {
          attacker.destroyedNpcs += 1;
          attacker.score += 60;
          this._grantBattleExp(attacker, 70, target.x, target.y, true);
        }
        return;
      }

      // Player Summon killed
      if (target.isSummon) {
        frame.delVec.push(target.id);
        this.aiNpcs.delete(target.id);
        return;
      }

      // PVE Wave / Ambush AI NPC killed
      frame.deadVec.push({
        m_AINpcId: target.id,
        m_x: safeInt16(target.x),
        m_y: safeInt16(target.y),
      });
      frame.delVec.push(target.id);
      this.aiNpcs.delete(target.id);

      if (attacker && attacker.isTank) {
        if (this.mode === 'kill_ai' && target.camp !== 1) attacker.kills += 1;
        attacker.destroyedNpcs += 1;
        attacker.score += target.score || 80;
        this._grantBattleExp(attacker, target.expReward || 85, target.x, target.y, true);
        if (target.campExpReward > 0) {
          for (const mate of this.tanks.values()) {
            if (!mate.dead && mate.camp === attacker.camp && mate.id !== attacker.id) {
              this._grantBattleExp(mate, target.campExpReward, target.x, target.y, false);
            }
          }
        }
      }

      this.broadcast('SceneMessage.NotifyKillInfo', {
        m_killInfo: {
          m_killerObjId: attacker ? attacker.id : 0,
          m_deadObjId: target.id,
          m_skillId: Number(skillId) || 1,
          m_dead_x: safeInt16(target.x),
          m_dead_y: safeInt16(target.y),
          m_contKillCount: 0,
          m_killerKillCount: 0,
          m_deadKillCount: 0,
          m_isFirstBlood: 0,
          m_assistTankId: [],
        },
      });
      this.broadcastStats();

      // Delegate scripted PVE maps to pveEngine; Cosmic / 0-rule fallback maps use 3-wave progression!
      if (pveEngine.onAiNpcDeath(this, target, attacker, now, frame)) {
        return;
      }

      // Check if current Cosmic / fallback PVE wave is cleared
      const remainingEnemies = Array.from(this.aiNpcs.values()).filter(
        (n) => !n.dead && !n.isSummon && !n.isTornado && !n.isEnergyPillar && !n.isNonObjective && n.camp !== 1
      );
      if (this.mode === 'kill_ai' && remainingEnemies.length === 0) {
        if (this.currentWaveIdx >= this.pveWaves.length) {
          const winTalk =
            this.pveScript && this.pveScript.talks && this.pveScript.talks.victory && this.pveScript.talks.victory[0];
          if (winTalk > 0) {
            this.broadcast('NpcMessage.NotifySceneTalk', {
              m_nSceneId: this.sceneId,
              m_nTalkId: Number(winTalk),
            });
          }
          this.broadcastBulletin('Đã tiêu diệt toàn bộ kẻ địch! Chiến thắng Phụ Bản!', '#66ff99', 1);
          this.finishBattle(1, 1);
        } else {
          this.nextWaveAt = now + 2200;
          this.broadcastBulletin(
            `Hoàn thành đợt ${this.currentWaveIdx}/${this.pveWaves.length}! Chuẩn bị đợt tiếp theo...`,
            '#ffd700',
            1
          );
        }
      }
    }
  }

  _grantBattleExp(tank, amount, posX, posY, killHit = false) {
    // Authentic BangBang rule (battle_levels.py:21-22): Battle EXP & Levels apply in Base Mode only!
    if (this.mode !== 'home') return;
    if (!tank || !tank.isTank || amount <= 0 || tank.battleLevel >= 20) return;

    const expReqs = this.battleExpThresholds || DEFAULT_BATTLE_EXP_REQ;
    let exp = Math.max(0, Math.round(tank.battleExp || 0)) + Math.round(amount);
    const oldLevel = tank.battleLevel;

    while (tank.battleLevel < 20) {
      const req = expReqs[tank.battleLevel] || 450;
      if (exp >= req) {
        exp -= req;
        tank.battleLevel += 1;
        // Native client consumes level first (1595), then current per-level EXP remainder (1585)!
        this.broadcast('TankMessage.NotifyTankBattleLevel', {
          m_objectId: tank.id,
          m_Level: tank.battleLevel,
        });
        if (!tank.isBot) {
          this.sendTo(tank.id, 'TankMessage.NotifyBattleExp', {
            m_curExp: 0,
            m_posX: safeInt16(posX),
            m_posY: safeInt16(posY),
            m_killHit: killHit ? 1 : 0,
          });
        }
      } else {
        break;
      }
    }
    tank.battleExp = tank.battleLevel < 20 ? clamp(exp, 0, 65535) : 0;

    if (tank.battleLevel !== oldLevel) {
      const oldMaxHp = Math.max(1, tank.maxHp);
      tank.baseStats = skillEngine.computeBaseStats(
        this.gameData,
        tank.tankId,
        tank.tankLevel,
        tank.stthLevel,
        tank.battleLevel,
        tank.progression || null,
        tank.tankInst || null
      );
      const chg = skillEngine.recomputeEffectiveStats(tank);
      if (!tank.dead && tank.maxHp > oldMaxHp) {
        tank.hp = Math.min(tank.maxHp, Math.round(tank.hp * (tank.maxHp / oldMaxHp)));
        this.broadcast('SceneMessage.SyncSceneData', {
          m_hpVec: [{ m_objId: tank.id, m_objHp: Math.round(tank.hp) }],
        });
      }
      this.syncActorAttrChanges(tank, chg);
      if (!tank.isBot) {
        this.sendTo(tank.id, 'SceneMessage.NotifySelfTankDetailAttr', this._buildDetailAttr(tank));
      }
    }

    if (!tank.isBot) {
      this.sendTo(tank.id, 'TankMessage.NotifyBattleExp', {
        m_curExp: tank.battleExp,
        m_posX: safeInt16(posX),
        m_posY: safeInt16(posY),
        m_killHit: killHit ? 1 : 0,
      });
    }
  }

  fireNpcBullet(npc, target, frame, opts = {}) {
    const tPos = target && target.isTank && typeof this.getTankPosAt === 'function'
      ? this.getTankPosAt(target, Date.now())
      : target;
    const dx = tPos.x - npc.x;
    const dy = tPos.y - npc.y;
    const dist = Math.hypot(dx, dy) || 1;
    const rawTpl = opts.skillIdOverride || npc.skillId || npc.propId || 1;
    const tpl = skillEngine.pickRenderableBulletTemplate(rawTpl, 1);
    const isHoming = Boolean(skillEngine.TRACE_BULLETS.has(tpl) || (npc.isTower && tpl === 301));
    const range = Math.max(dist + 40, npc.fireRange || npc.alertRange || 460);
    const destX = isHoming
      ? Math.round(clamp(tPos.x, 24, this.map.width - 24))
      : Math.round(clamp(npc.x + (dx / dist) * range, 24, this.map.width - 24));
    const destY = isHoming
      ? Math.round(clamp(tPos.y, 24, this.map.height - 24))
      : Math.round(clamp(npc.y + (dy / dist) * range, 24, this.map.height - 24));
    const structMult = npc.isBaseRobot && (target.isTower || target.isBase) ? 1.5 : 1.0;
    const dmg =
      opts.damageOverride !== undefined
        ? Math.max(1, Math.round(opts.damageOverride))
        : Math.max(1, Math.round((npc.attack || 90) * (opts.damageMult || 1.0) * structMult));

    const angles = npc.isScatter && !isHoming ? [-0.22, 0, 0.22] : [0];
    const baseAngle = Math.atan2(dy, dx);
    for (const angOff of angles) {
      const a = baseAngle + angOff;
      const sx = isHoming
        ? destX
        : Math.round(clamp(npc.x + Math.cos(a) * range, 24, this.map.width - 24));
      const sy = isHoming
        ? destY
        : Math.round(clamp(npc.y + Math.sin(a) * range, 24, this.map.height - 24));
      skillEngine.spawnBullet(
        this,
        {
          shooter: npc.id,
          camp: npc.camp,
          template: tpl,
          skillId: rawTpl,
          isBasic: Boolean(npc.isTower || npc.isBaseRobot || npc.isWorldBossMain || (npc.isAiNpc && !npc.isBoss && !npc.isLaser)),
          x: npc.x,
          y: npc.y,
          destX: sx,
          destY: sy,
          targetId: skillEngine.TRACE_BULLETS.has(tpl) || npc.isTower ? target.id : 0,
          homing: isHoming,
          throughWalls: Boolean(opts.throughWalls),
          speed: npc.isTower ? 680 : npc.isBaseRobot ? 320 : 540,
          damage: dmg,
          harmType: opts.harmType || npc.harmType || 1,
          radius: 42,
          aoeRadius: npc.isBaseRobot ? 72 : 0,
          canCrit: false,
          buffIds: Array.isArray(opts.buffIds) ? opts.buffIds : [],
        },
        frame
      );
    }
  }

  // ==========================================================================
  // Mode Subsystems: Occupy, Escort (Map 70), World Boss (40002), Death Rounds, PVE
  // ==========================================================================
  _tickOccupy(now) {
    if (this.mode !== 'occupy' || this.flags.length === 0) return;

    let progressDirty = false;

    for (const flag of this.flags) {
      if (flag.lock) continue;

      // Authentic occupy_rules.py:17-20: exclude dead, disappeared, and stealthed tanks!
      let c1 = 0;
      let c2 = 0;
      for (const t of this.tanks.values()) {
        if (t.dead || t.disappeared || t.stealthed) continue;
        if (Math.hypot(t.x - flag.x, t.y - flag.y) <= flag.radius) {
          if (t.camp === 1) c1++;
          else if (t.camp === 2) c2++;
        }
      }

      // Authentic majority capture (occupy_rules.py:45-51) + signed-seconds wire format (battle_view.gd:2292-2297)
      const leading = c1 > c2 ? 1 : c2 > c1 ? 2 : 0;
      const captureMs = Math.max(2000, (flag.controlSecond || 4) * 1000);
      if (!leading || leading === flag.camp) {
        flag.capturingCamp = 0;
        flag.captureStartedAt = 0;
        flag.occupy = 0;
      } else if (leading !== flag.capturingCamp) {
        flag.capturingCamp = leading;
        flag.captureStartedAt = now;
        flag.occupy = 0;
      } else if (now - flag.captureStartedAt >= captureMs) {
        flag.camp = leading;
        flag.capturingCamp = 0;
        flag.captureStartedAt = 0;
        flag.occupy = 0;
        flag.scoreDueAt = now + 3000;
      } else {
        const secs = Math.min(flag.controlSecond || 4, Math.floor((now - flag.captureStartedAt) / 1000));
        flag.occupy = secs > 0 ? (leading === 1 ? -secs : secs) : 0;
      }

      const wireKey = `${flag.camp}:${flag.lock}:${flag.occupy}`;
      if (wireKey !== flag.lastWire) {
        flag.lastWire = wireKey;
        progressDirty = true;
      }
    }

    if (progressDirty) {
      this._lastOccupySyncAt = now;
      this.broadcast('SceneMessage.SyncOccupyData', {
        m_occupyVec: this.flags.map((f) => ({
          iIndex: f.index,
          iCampId: f.camp,
          iLock: f.lock,
          iOccupy: Math.round(f.occupy),
          scoreTime: f.scoreTime || 0,
        })),
      });
    }

    // Authentic per-flag 3000ms score interval (occupy_rules.py:7) — emit 1732 incrementally (battle_state.gd:2433)
    const owned1 = this.flags.filter((f) => f.camp === 1).length;
    const owned2 = this.flags.filter((f) => f.camp === 2).length;
    const total = this.flags.length;
    const mult1 = total >= 2 && owned1 === total ? 2 : 1;
    const mult2 = total >= 2 && owned2 === total ? 2 : 1;

    let scored = false;
    for (const f of this.flags) {
      if (f.camp !== 1 && f.camp !== 2) continue;
      if (!f.scoreDueAt) {
        f.scoreDueAt = now + 3000;
        continue;
      }
      if (now < f.scoreDueAt) continue;
      f.scoreDueAt += 3000;
      if (f.scoreDueAt <= now) f.scoreDueAt = now + 3000;

      if (f.camp === 1) {
        const pts = Math.min(f.awardPoint * mult1, Math.max(0, this.killTarget - this.aScore));
        if (pts > 0) {
          this.aScore += pts;
          this.broadcast('SceneMessage.NotifyCampOccupyAddScore', {
            m_occupyIndex: f.index,
            m_occupyCamp: 1,
            m_occupyScore: pts,
          });
          scored = true;
        }
      } else if (f.camp === 2) {
        const pts = Math.min(f.awardPoint * mult2, Math.max(0, this.killTarget - this.bScore));
        if (pts > 0) {
          this.bScore += pts;
          this.broadcast('SceneMessage.NotifyCampOccupyAddScore', {
            m_occupyIndex: f.index,
            m_occupyCamp: 2,
            m_occupyScore: pts,
          });
          scored = true;
        }
      }
    }

    if (scored) {
      this._lastOccupyScoreAt = now;
      if (this.aScore >= this.killTarget || this.bScore >= this.killTarget) {
        this.finishBattle(this.aScore >= this.bScore ? 1 : 2, 1);
      } else if (this.overtime && this.aScore !== this.bScore) {
        // Phase 6: Sudden-death Overtime in Occupy mode — first scorer breaks tie immediately!
        this.finishBattle(this.aScore > this.bScore ? 1 : 2, 1);
      }
    }
  }

  _clearCartBuffs(cart, frame) {
    if (cart.herderBuffId) {
      for (const hid of cart.herderIds) {
        const t = this.tanks.get(hid);
        if (t) skillEngine.removeBuffByTemplate(this, t, cart.herderBuffId, frame);
      }
    }
    for (const bid of cart.cartBuffIds) {
      skillEngine.removeBuffByTemplate(this, cart, bid, frame);
    }
    cart.herderIds.clear();
    cart.herderBuffId = 0;
    cart.cartBuffIds.clear();
  }

  _cartProgress(cart) {
    if (!cart || cart.dead) return 0;
    if (cart.routeIndex >= cart.route.length) return 1;
    let travelled = 0;
    for (let i = 1; i < cart.routeIndex; i++) {
      travelled += Math.hypot(cart.route[i].x - cart.route[i - 1].x, cart.route[i].y - cart.route[i - 1].y);
    }
    const segStart = cart.route[cart.routeIndex - 1];
    travelled += Math.hypot(cart.x - segStart.x, cart.y - segStart.y);
    return clamp(travelled / cart.totalLength, 0, 1);
  }

  _tickEscort(now, dt, frame) {
    if (this.mode !== 'escort' || this.bombCarts.length === 0) return;

    for (const cart of this.bombCarts) {
      if (cart.dead) {
        if (cart.respawnAt > 0 && now >= cart.respawnAt) {
          cart.dead = false;
          cart.respawnAt = 0;
          cart.hp = cart.maxHp;
          cart.x = cart.spawnX;
          cart.y = cart.spawnY;
          cart.routeIndex = 1;
          cart.cartSpeed = 0;
          cart.movingToIndex = -1;
          this.broadcast('SceneMessage.NotifyAddObject', {
            m_nSceneId: this.sceneId,
            m_objVec: this._toObjInfo(cart),
          });
        }
        continue;
      }

      if (cart.routeIndex >= cart.route.length) {
        this.finishBattle(cart.camp, 1);
        return;
      }

      const friends = [];
      let enemies = 0;
      for (const t of this.tanks.values()) {
        if (t.dead || t.disappeared || t.stealthed) continue;
        if (Math.hypot(t.x - cart.x, t.y - cart.y) <= 200) {
          if (t.camp === cart.camp) friends.push(t);
          else enemies++;
        }
      }

      const count = Math.min(5, friends.length);
      const contested = enemies > 0 && enemies >= friends.length;
      const desiredSpeed = friends.length > enemies ? ESCORT_SPEEDS[count] : 0;

      // Sync authentic escort buffs (7000011..7000051 on escorts; 7000012..7000056 on cart)
      const desiredHerderBuff = count > 0 ? 7000000 + count * 10 + 1 : 0;
      const friendIdSet = new Set(friends.map((f) => f.id));
      for (const prevId of Array.from(cart.herderIds)) {
        if (!friendIdSet.has(prevId) || desiredHerderBuff !== cart.herderBuffId) {
          const t = this.tanks.get(prevId);
          if (t && cart.herderBuffId) skillEngine.removeBuffByTemplate(this, t, cart.herderBuffId, frame);
          cart.herderIds.delete(prevId);
        }
      }
      if (desiredHerderBuff > 0) {
        for (const f of friends) {
          if (!cart.herderIds.has(f.id)) {
            skillEngine.applyBuff(this, f, desiredHerderBuff, cart.id, -1);
            cart.herderIds.add(f.id);
          }
        }
      }
      cart.herderBuffId = desiredHerderBuff;

      const desiredCartBuffs = new Set();
      if (count > 0) desiredCartBuffs.add(7000000 + count * 10 + 3);
      if (count > 0 && !contested) {
        desiredCartBuffs.add(7000000 + count * 10 + 2);
        desiredCartBuffs.add(7000000 + count * 10 + 4);
      } else {
        desiredCartBuffs.add(contested ? 7000056 : 7000055);
      }
      for (const bid of Array.from(cart.cartBuffIds)) {
        if (!desiredCartBuffs.has(bid)) {
          skillEngine.removeBuffByTemplate(this, cart, bid, frame);
          cart.cartBuffIds.delete(bid);
        }
      }
      for (const bid of desiredCartBuffs) {
        if (!cart.cartBuffIds.has(bid)) {
          skillEngine.applyBuff(this, cart, bid, cart.id, -1);
          cart.cartBuffIds.add(bid);
        }
      }

      if (desiredSpeed !== cart.cartSpeed) {
        cart.cartSpeed = desiredSpeed;
        cart.movingToIndex = -1;
        if (desiredSpeed === 0) {
          this.broadcast('MovementMessage.NotifyStopMove', {
            m_sceneId: this.sceneId,
            m_oid: cart.id,
            m_x: safeInt16(cart.x),
            m_y: safeInt16(cart.y),
          });
        }
      }

      if (desiredSpeed > 0) {
        const dest = cart.route[cart.routeIndex];
        if (cart.movingToIndex !== cart.routeIndex) {
          cart.movingToIndex = cart.routeIndex;
          frame.moveVec.push({
            m_objId: cart.id,
            m_x: safeInt16(dest.x),
            m_y: safeInt16(dest.y),
            m_speed: safeInt16(desiredSpeed),
            m_direction: botAi.vectorToDir(dest.x - cart.x, dest.y - cart.y),
            m_moveType: 3, // linear waypoint tween matching escort_mode.py & battle_state.gd:2518!
          });
        }
        const dx = dest.x - cart.x;
        const dy = dest.y - cart.y;
        const dist = Math.hypot(dx, dy);
        const step = desiredSpeed * dt;
        if (dist <= step) {
          cart.x = dest.x;
          cart.y = dest.y;
          cart.routeIndex += 1;
          cart.movingToIndex = -1;
          if (cart.routeIndex >= cart.route.length) {
            // Visually detonate the enemy goal base (4103/4104) on cart arrival!
            for (const base of this.staticNpcs.values()) {
              if (base.isBase && !base.dead && base.camp !== cart.camp) {
                base.dead = true;
                base.hp = 0;
                frame.delVec.push(base.id);
                this.broadcast('SceneMessage.NotifyKillInfo', {
                  m_killInfo: {
                    m_killerObjId: cart.id,
                    m_deadObjId: base.id,
                    m_skillId: 1020095,
                    m_dead_x: safeInt16(base.x),
                    m_dead_y: safeInt16(base.y),
                    m_contKillCount: 0,
                    m_killerKillCount: 0,
                    m_deadKillCount: 0,
                    m_isFirstBlood: 0,
                    m_assistTankId: [],
                  },
                });
              }
            }
            this.flushFrame(frame);
            this.broadcastBulletin(`${cart.name} đã đến đích! Phe ${cart.camp === 1 ? 'Đỏ' : 'Xanh'} chiến thắng!`, '#66ff99', 1);
            this.finishBattle(cart.camp, 1);
            return;
          }
        } else {
          cart.x += (dx / dist) * step;
          cart.y += (dy / dist) * step;
        }
      }
    }

    // Phase 6: Sudden-death Overtime in Escort mode — first cart to pull meaningfully ahead wins!
    if (this.overtime && !this.ended && this.bombCarts.length >= 2) {
      const c1 = this.bombCarts.find((c) => c.camp === 1);
      const c2 = this.bombCarts.find((c) => c.camp === 2);
      const p1 = this._cartProgress(c1);
      const p2 = this._cartProgress(c2);
      if (Math.abs(p1 - p2) >= 0.02) {
        this.finishBattle(p1 > p2 ? 1 : 2, 1);
      }
    }
  }

  _spawnWorldBossEntities(now) {
    if (!this.worldBoss) return;
    const spawnPoint = (ptId, summoned = false) => {
      const def =
        this.worldBoss.spawns.find((s) => Number(s.point) === ptId) ||
        DEFAULT_WB_SPAWNS.find((s) => s.point === ptId) ||
        { point: ptId, position: [636, 300] };
      const isMain = ptId === 1;
      const objId = (AI_NPC_MASK | this.nextAiNpcSeq++) >>> 0;
      const tplId = isMain ? 10001 : 20004;
      const hp = isMain ? this.worldBoss.hp : 1800;
      const maxHp = isMain ? this.worldBoss.maxHp : 1800;
      const npc = {
        id: objId,
        templateId: tplId,
        name: isMain ? 'BOSS Thế Giới' : 'Cận Vệ BOSS',
        camp: 2,
        isAiNpc: true,
        isWorldBoss: true,
        isWorldBossMain: isMain,
        isWorldBossMinion: !isMain,
        isBoss: isMain,
        wbPoint: ptId,
        summoned,
        ccImmune: isMain,
        x: Math.round(def.position[0]),
        y: Math.round(def.position[1]),
        dir: 5,
        hp,
        maxHp,
        shield: 0,
        attack: isMain ? 240 : 120,
        effectiveAttack: isMain ? 240 : 120,
        effectiveArmor: isMain ? 100 : 60,
        effectiveEgArmor: isMain ? 100 : 60,
        armorK: 300,
        speed: isMain ? 85 : 130,
        width: isMain ? 120 : 72,
        height: isMain ? 120 : 72,
        fireIntervalMs: isMain ? 2000 : 1500,
        fireRange: isMain ? 760 : 280,
        skillId: isMain ? 1020092 : 1020098,
        dead: false,
        ownerId: 0,
        buffs: new Map(),
        wbPhase: 0,
        wbCycleAt: now + 8000,
        wbWeakUntil: 0,
        expireAt: summoned ? now + 30000 : 0,
        nextMoveAt: now + 600,
        nextFireAt: now + 1500,
      };
      if (isMain) this.worldBoss.bossId = objId;
      this.aiNpcs.set(objId, npc);
      this.broadcast('SceneMessage.NotifyAddObject', {
        m_nSceneId: this.sceneId,
        m_objVec: this._toObjInfo(npc),
      });
      return npc;
    };

    spawnPoint(1, false);
    this.worldBoss.pendingMinions.push({ point: 33, spawnAt: now + 4000 });
    this.worldBoss.pendingMinions.push({ point: 37, spawnAt: now + 4000 });
    this._syncWorldBossProgress(false);
  }

  _worldBossSyncPayload() {
    const wb = this.worldBoss;
    const localRows = Array.from(this.tanks.values())
      .filter((t) => t.worldBossHarm > 0)
      .map((t) => ({ m_charUuid: t.charUuid, m_strName: t.name, m_iHarm: Math.round(t.worldBossHarm) }));
    const rankVec = wb.rankVec && wb.rankVec.length > 0 ? wb.rankVec : localRows.sort((a, b) => b.m_iHarm - a.m_iHarm).slice(0, 10);
    return {
      m_nActId: wb.actId,
      m_iBossHp: Math.max(0, Math.round(wb.hp)),
      m_iBossMaxHp: Math.max(1, Math.round(wb.maxHp)),
      m_rankVec: rankVec,
    };
  }

  _syncWorldBossProgress(bossDead = false) {
    if (!this.worldBoss) return;
    const wb = this.worldBoss;
    const delta = wb.unsyncedDamage;
    wb.unsyncedDamage = 0;
    wb.lastSyncAt = Date.now();

    const playerDeltas = [];
    for (const t of this.tanks.values()) {
      if (t.isBot) continue;
      const curHarm = Math.round(t.worldBossHarm || 0);
      const prevSynced = Math.round(t.wbHarmSynced || 0);
      const pDelta = Math.max(0, curHarm - prevSynced);
      if (pDelta > 0 || (bossDead && curHarm > 0)) {
        t.wbHarmSynced = curHarm;
        playerDeltas.push({
          accountOid: t.accountOid,
          charUuid: t.charUuid,
          name: t.name,
          harm: curHarm,
          deltaDamage: pDelta,
        });
      }
    }

    let remoteDefeated = false;
    if (this.onWorldBossDamage) {
      try {
        const res = this.onWorldBossDamage({
          sceneId: this.sceneId,
          mapId: this.mapId,
          bossHp: Math.max(0, Math.round(wb.hp)),
          bossMaxHp: Math.round(wb.maxHp),
          bossDead: Boolean(bossDead),
          deltaDamage: Math.round(delta),
          lastHitOid: wb.lastHitOid || 0,
          players: playerDeltas,
        });
        if (res && typeof res === 'object') {
          if (Number.isFinite(Number(res.hp))) {
            wb.hp = Math.max(0, Number(res.hp));
            const boss = this.aiNpcs.get(wb.bossId);
            if (boss && !boss.dead) {
              boss.hp = Math.min(boss.maxHp, wb.hp);
              if (wb.hp <= 0 && !bossDead) {
                boss.dead = true;
                boss.hp = 0;
                this.aiNpcs.delete(boss.id);
                this.broadcast('SceneMessage.SyncSceneData', { m_delVec: [boss.id] });
                remoteDefeated = true;
              }
            }
          }
          if (Number.isFinite(Number(res.maxHp))) wb.maxHp = Math.max(1, Number(res.maxHp));
          if (Array.isArray(res.rankVec)) wb.rankVec = res.rankVec;
        }
      } catch (_) {}
    }

    this.broadcast('ActivityMessage.ActivitySyncBossData', this._worldBossSyncPayload());
    if (remoteDefeated && !this.ended) {
      wb._remoteDefeated = true;
      this.broadcastBulletin('BOSS Thế Giới đã bị tiêu diệt! Chiến thắng!', '#66ff99', 1);
      this.finishBattle(1, 1);
    }
  }

  // Authentic World Boss 8-Energy Super Beam 1020099 (world_boss_mode.py:174-218)
  castWorldBossSuperBeam(caster, req, frame) {
    if (!caster || caster.dead || caster.wbEnergy < 8) return false;
    const now = Date.now();
    const rawDestX = safeNum(req.m_destX, caster.x + 300);
    const rawDestY = safeNum(req.m_destY, caster.y);
    const dx = rawDestX - caster.x;
    const dy = rawDestY - caster.y;
    const dist = Math.hypot(dx, dy) || 1;
    const endX = Math.round(clamp(caster.x + (dx / dist) * 1000, 24, this.map.width - 24));
    const endY = Math.round(clamp(caster.y + (dy / dist) * 1000, 24, this.map.height - 24));

    skillEngine.cancelChannel(this, caster);
    skillEngine.applyBuff(this, caster, 10200994, caster.id, 3530);
    this.broadcast('MovementMessage.NotifyStopMove', {
      m_sceneId: this.sceneId,
      m_oid: caster.id,
      m_x: safeInt16(caster.x),
      m_y: safeInt16(caster.y),
    });
    frame.skillVec.push({
      m_nCasterId: caster.id,
      m_nTargetId: 0,
      m_nSkillId: 1020099,
      m_StartX: safeInt16(caster.x),
      m_StartY: safeInt16(caster.y),
      m_x: safeInt16(endX),
      m_y: safeInt16(endY),
      m_isReady: 1,
      m_nCount: 1,
    });
    this.worldBossBeams.push({
      casterId: caster.id,
      startX: caster.x,
      startY: caster.y,
      endX,
      endY,
      ticksRemaining: 30,
      nextTickAt: now + 200,
      endAt: now + 3530,
    });
    return true;
  }

  _clearWorldBossEnergy(tank, frame) {
    if (!tank) return;
    tank.wbEnergy = 0;
    tank.wbEnergyBonus = 0;
    tank.wbEnergyExpireAt = 0;
    for (let eb = 483; eb <= 490; eb++) {
      skillEngine.removeBuffByTemplate(this, tank, eb, frame);
    }
    skillEngine.removeBuffByTemplate(this, tank, 10200994, frame);
    if (tank.slotSwaps instanceof Map && tank.slotSwaps.get(1)?.kind === 'wb_beam') {
      skillEngine.restoreSlotSwap(this, tank, 1, false);
    }
    skillEngine.recomputeEffectiveStats(tank);
  }

  _inStrip(px, py, ax, ay, bx, by, halfWidth) {
    const abx = bx - ax;
    const aby = by - ay;
    const lenSq = abx * abx + aby * aby;
    if (lenSq < 1) return Math.hypot(px - ax, py - ay) <= halfWidth;
    const t = ((px - ax) * abx + (py - ay) * aby) / lenSq;
    if (t < -0.05 || t > 1.05) return false;
    const cx = ax + abx * clamp(t, 0, 1);
    const cy = ay + aby * clamp(t, 0, 1);
    return Math.hypot(px - cx, py - cy) <= halfWidth;
  }

  _tickWorldBossBeams(now, frame) {
    // Expire timed-out World Boss energy stacks
    if (this.mode === 'world_boss') {
      for (const t of this.tanks.values()) {
        if (t.wbEnergy > 0 && t.wbEnergyExpireAt > 0 && now >= t.wbEnergyExpireAt) {
          const activeBeam = this.worldBossBeams.some((b) => b.casterId === t.id);
          if (!activeBeam) this._clearWorldBossEnergy(t, frame);
        }
      }
    }
    if (!Array.isArray(this.worldBossBeams) || this.worldBossBeams.length === 0) return;
    for (let i = this.worldBossBeams.length - 1; i >= 0; i--) {
      const bm = this.worldBossBeams[i];
      const caster = this.tanks.get(bm.casterId);
      if (!caster || caster.dead || now >= bm.endAt || bm.ticksRemaining <= 0) {
        this.worldBossBeams.splice(i, 1);
        if (caster) this._clearWorldBossEnergy(caster, frame);
        continue;
      }
      if (now < bm.nextTickAt) continue;
      bm.nextTickAt = now + 111;
      bm.ticksRemaining -= 1;
      frame.skillVec.push({
        m_nCasterId: caster.id,
        m_nTargetId: 0,
        m_nSkillId: 1020099,
        m_StartX: safeInt16(bm.startX),
        m_StartY: safeInt16(bm.startY),
        m_x: safeInt16(bm.endX),
        m_y: safeInt16(bm.endY),
        m_isReady: 0,
        m_nCount: 1,
      });
      for (const npc of Array.from(this.aiNpcs.values())) {
        if (npc.dead || npc.camp === caster.camp) continue;
        if (this._inStrip(npc.x, npc.y, bm.startX, bm.startY, bm.endX, bm.endY, 108)) {
          this.applyDamage(caster, npc, 10000, { skillId: 1020099, harmType: 4, canCrit: false, frame });
        }
      }
    }
  }

  _tickWorldBoss(now, frame) {
    if (this.mode !== 'world_boss' || !this.worldBoss) return;
    this._tickWorldBossBeams(now, frame);
    const wb = this.worldBoss;

    // Periodic live damage sync (every 1s when damage dealt)
    if (wb.unsyncedDamage > 0 && now - wb.lastSyncAt >= 1000) {
      this._syncWorldBossProgress(false);
    }

    // Spawn scheduled minions
    for (let i = wb.pendingMinions.length - 1; i >= 0; i--) {
      const m = wb.pendingMinions[i];
      if (now >= m.spawnAt) {
        wb.pendingMinions.splice(i, 1);
        const def = wb.spawns.find((s) => Number(s.point) === m.point) || DEFAULT_WB_SPAWNS[1];
        const objId = (AI_NPC_MASK | this.nextAiNpcSeq++) >>> 0;
        const npc = {
          id: objId,
          templateId: 20004,
          name: 'Cận Vệ BOSS',
          camp: 2,
          isAiNpc: true,
          isWorldBoss: true,
          isWorldBossMinion: true,
          wbPoint: m.point,
          summoned: Boolean(m.summoned),
          x: Math.round(def.position[0]),
          y: Math.round(def.position[1]),
          dir: 5,
          hp: 1800,
          maxHp: 1800,
          shield: 0,
          attack: 120,
          effectiveAttack: 120,
          effectiveArmor: 60,
          effectiveEgArmor: 60,
          armorK: 300,
          speed: 130,
          width: 72,
          height: 72,
          fireIntervalMs: 1500,
          fireRange: 260,
          skillId: 1020098,
          dead: false,
          ownerId: 0,
          buffs: new Map(),
          expireAt: m.summoned ? now + 30000 : 0,
          nextMoveAt: now + 400,
          nextFireAt: now + 1000,
        };
        this.aiNpcs.set(objId, npc);
        this.broadcast('SceneMessage.NotifyAddObject', {
          m_nSceneId: this.sceneId,
          m_objVec: this._toObjInfo(npc),
        });
      }
    }

    // Process boss AoE quake / strip laser / hole hazards
    for (let i = wb.hazards.length - 1; i >= 0; i--) {
      const hz = wb.hazards[i];
      if (now < hz.fireAt) continue;
      wb.hazards.splice(i, 1);
      const boss = this.aiNpcs.get(wb.bossId);
      if (!boss || boss.dead) continue;
      for (const t of this.tanks.values()) {
        if (t.dead || t.disappeared) continue;
        const hit = hz.isStrip
          ? this._inStrip(t.x, t.y, hz.startX, hz.startY, hz.endX, hz.endY, (hz.stripHalfW || 48) + 36)
          : Math.hypot(t.x - hz.x, t.y - hz.y) <= hz.radius + 36;
        if (hit) {
          this.applyDamage(boss, t, Math.round(t.maxHp * hz.hpPct), {
            skillId: hz.skillId,
            harmType: 4,
            frame,
          });
          if (hz.buffId && !t.dead) skillEngine.applyBuff(this, t, hz.buffId, boss.id, 3000);
        }
      }
    }

    // Tick Main Boss & Minions
    for (const npc of Array.from(this.aiNpcs.values())) {
      if (!npc.isWorldBoss || npc.dead) continue;
      if (npc.expireAt && now >= npc.expireAt) {
        npc.dead = true;
        frame.delVec.push(npc.id);
        this.aiNpcs.delete(npc.id);
        continue;
      }

      // Find nearest alive player
      let target = null;
      let bestDist = Infinity;
      for (const t of this.tanks.values()) {
        if (t.dead || t.disappeared) continue;
        const d = Math.hypot(t.x - npc.x, t.y - npc.y);
        if (d < bestDist) {
          bestDist = d;
          target = t;
        }
      }
      if (!target) continue;

      if (npc.isWorldBossMain) {
        // 5-phase Boss Special Attack Cycle every 8s (world_boss_mode.py:358-440)
        if (now >= npc.wbCycleAt) {
          const phase = npc.wbPhase;
          npc.wbPhase = (phase + 1) % 5;
          npc.wbCycleAt = now + 8000;
          if (phase === 4) {
            npc.wbWeakUntil = now + 5000;
            skillEngine.applyBuff(this, npc, 10200961, npc.id, 5000);
            skillEngine.applyBuff(this, npc, 10200962, npc.id, 5000);
            skillEngine.applyBuff(this, npc, 10200963, npc.id, 5000);
            this.broadcastBulletin('BOSS Thế Giới suy yếu trong 5 giây — giáp giảm về 0!', '#66ff99', 1);
          } else if (phase === 0) {
            // 5 craters: 1 on target + 4 spread across walkable arena (world_boss_mode.py:372-380)
            const pts = [{ x: Math.round(target.x), y: Math.round(target.y) }];
            for (let q = 0; q < 4; q++) {
              const rx = 144 + Math.floor(Math.random() * Math.max(120, this.map.width - 288));
              const ry = 144 + Math.floor(Math.random() * Math.max(120, this.map.height - 288));
              pts.push(this._findClearSpawnNear(rx, ry, q));
            }
            for (const p of pts) {
              this.spawnSceneItem(10200931, p.x, p.y, { isZoneMarker: true, expireAt: now + 700 });
              wb.hazards.push({ x: p.x, y: p.y, radius: 144, hpPct: 0.1, skillId: 1020093, buffId: 10200936, fireAt: now + 600 });
            }
          } else if (phase === 1) {
            // 524x96 strip laser dealing 40% maxHP true damage after 1000ms telegraph
            const ldx = target.x - npc.x;
            const ldy = target.y - npc.y;
            const ldist = Math.hypot(ldx, ldy) || 1;
            const endX = Math.round(clamp(npc.x + (ldx / ldist) * 524, 24, this.map.width - 24));
            const endY = Math.round(clamp(npc.y + (ldy / ldist) * 524, 24, this.map.height - 24));
            frame.skillVec.push({
              m_nCasterId: npc.id, m_nTargetId: target.id, m_nSkillId: 1020095,
              m_StartX: safeInt16(npc.x), m_StartY: safeInt16(npc.y),
              m_x: safeInt16(endX), m_y: safeInt16(endY), m_isReady: 1, m_nCount: 1,
            });
            wb.hazards.push({
              isStrip: true, startX: npc.x, startY: npc.y, endX, endY, stripHalfW: 48,
              hpPct: 0.4, skillId: 1020095, buffId: 0, fireAt: now + 1000,
            });
          } else if (phase === 2) {
            frame.skillVec.push({
              m_nCasterId: npc.id, m_nTargetId: 0, m_nSkillId: 1020094,
              m_StartX: safeInt16(npc.x), m_StartY: safeInt16(npc.y),
              m_x: safeInt16(npc.x), m_y: safeInt16(npc.y), m_isReady: 1, m_nCount: 1,
            });
            wb.pendingMinions.push({ point: 33, spawnAt: now + 1000, summoned: true });
            wb.pendingMinions.push({ point: 37, spawnAt: now + 1000, summoned: true });
          } else if (phase === 3) {
            this.spawnSceneItem(10200971, target.x, target.y, { isZoneMarker: true, expireAt: now + 3500 });
            for (let k = 1; k <= 3; k++) {
              wb.hazards.push({ x: target.x, y: target.y, radius: 180, hpPct: 0.175, skillId: 1020097, buffId: 10200973, fireAt: now + k * 900 });
            }
          }
        }

        const weakened = now < (npc.wbWeakUntil || 0);
        npc.effectiveArmor = weakened ? 0 : 100;
        npc.effectiveEgArmor = weakened ? 0 : 100;

        const wbWallBlocked = this.hasWallBetween(npc.x, npc.y, target.x, target.y);

        // World Boss gentle patrol movement when not weakened
        if (!weakened && now >= (npc.nextMoveAt || 0) && (bestDist > 260 || wbWallBlocked)) {
          const dir = botAi.findNextStepDirection(this, npc.x, npc.y, target.x, target.y, 60);
          if (dir >= 0) {
            const sx = npc.x; const sy = npc.y;
            npc.x = Math.round(npc.x + STEPS[dir][0]);
            npc.y = Math.round(npc.y + STEPS[dir][1]);
            npc.nextMoveAt = now + 300;
            frame.moveVec.push({
              m_objId: npc.id, m_x: safeInt16(sx), m_y: safeInt16(sy),
              m_speed: safeInt16(npc.speed), m_direction: dir, m_moveType: 0,
            });
          } else {
            npc.nextMoveAt = now + 500;
          }
        }

        // Authentic World Boss basic shot: 5% maxHP true damage + 5s burn 10200921 (world_boss_mode.py:340, 352)
        if (!weakened && !wbWallBlocked && now >= npc.nextFireAt && bestDist <= npc.fireRange) {
          npc.nextFireAt = now + npc.fireIntervalMs;
          this.fireNpcBullet(npc, target, frame, {
            damageOverride: Math.max(80, Math.round((target.maxHp || 1800) * 0.05)),
            harmType: 4,
            buffIds: [10200921],
          });
        }
      } else {
        const minWallBlocked = this.hasWallBetween(npc.x, npc.y, target.x, target.y);
        // World Boss Minion walks toward player & attacks
        if ((bestDist > 110 || minWallBlocked) && now >= npc.nextMoveAt) {
          const dir = botAi.findNextStepDirection(this, npc.x, npc.y, target.x, target.y, 80);
          if (dir >= 0) {
            const sx = npc.x; const sy = npc.y;
            npc.x = Math.round(npc.x + STEPS[dir][0]);
            npc.y = Math.round(npc.y + STEPS[dir][1]);
            npc.nextMoveAt = now + 220;
            frame.moveVec.push({
              m_objId: npc.id, m_x: safeInt16(sx), m_y: safeInt16(sy),
              m_speed: safeInt16(npc.speed), m_direction: dir, m_moveType: 0,
            });
          } else {
            npc.nextMoveAt = now + 400;
          }
        }
        if (!minWallBlocked && bestDist <= npc.fireRange && now >= npc.nextFireAt) {
          npc.nextFireAt = now + npc.fireIntervalMs;
          this.fireNpcBullet(npc, target, frame);
        }
      }
    }
  }

  // ==========================================================================
  // Guild Boss Subsystem (roomType = 14, templateId = 10001 -> pve_boss_hp.gd)
  // ==========================================================================
  _spawnGuildBoss(now) {
    if (!this.guildBoss) return;
    const gb = this.guildBoss;
    const objId = (AI_NPC_MASK | this.nextAiNpcSeq++) >>> 0;
    const pt = this._findClearSpawnNear(Math.round(this.map.width * 0.5), Math.round(this.map.height * 0.28), 1);
    const boss = {
      id: objId,
      templateId: gb.templateId || 10001,
      name: gb.name,
      camp: 2,
      isAiNpc: true,
      isGuildBoss: true,
      isBoss: true,
      ccImmune: true,
      x: pt.x,
      y: pt.y,
      dir: 5,
      hp: gb.hp,
      maxHp: gb.maxHp,
      shield: 0,
      attack: gb.attack,
      effectiveAttack: gb.attack,
      effectiveArmor: 80,
      effectiveEgArmor: 80,
      armorK: 300,
      speed: 92,
      width: 120,
      height: 120,
      fireIntervalMs: 1800,
      fireRange: 640,
      skillId: 1020092,
      dead: false,
      ownerId: 0,
      buffs: new Map(),
      nextMoveAt: now + 600,
      nextFireAt: now + 1500,
      nextSpecialAt: now + 6500,
    };
    gb.bossObjId = objId;
    this.aiNpcs.set(objId, boss);
    this.broadcast('SceneMessage.NotifyAddObject', {
      m_nSceneId: this.sceneId,
      m_objVec: this._toObjInfo(boss),
    });
  }

  _syncGuildBossProgress(bossDead = false) {
    if (!this.guildBoss) return;
    const gb = this.guildBoss;
    const delta = gb.unsyncedDamage;
    gb.unsyncedDamage = 0;
    gb.lastSyncAt = Date.now();

    const playerDeltas = [];
    for (const t of this.tanks.values()) {
      if (t.isBot) continue;
      const curHarm = Math.round(t.guildBossHarm || 0);
      const prevSynced = Math.round(t.gbHarmSynced || 0);
      const pDelta = Math.max(0, curHarm - prevSynced);
      if (pDelta > 0 || (bossDead && curHarm > 0)) {
        t.gbHarmSynced = curHarm;
        playerDeltas.push({
          accountOid: t.accountOid,
          charUuid: t.charUuid,
          name: t.name,
          harm: curHarm,
          deltaDamage: pDelta,
        });
      }
    }

    let remoteDefeated = false;
    if (this.onGuildBossDamage) {
      try {
        const res = this.onGuildBossDamage({
          sceneId: this.sceneId,
          mapId: this.mapId,
          bossId: gb.bossId,
          bossHp: Math.max(0, Math.round(gb.hp)),
          bossMaxHp: Math.round(gb.maxHp),
          bossDead: Boolean(bossDead),
          deltaDamage: Math.round(delta),
          players: playerDeltas,
        });
        if (res && typeof res === 'object') {
          if (Number.isFinite(Number(res.hp))) {
            gb.hp = Math.max(0, Number(res.hp));
            const boss = this.aiNpcs.get(gb.bossObjId);
            if (boss && !boss.dead) {
              boss.hp = Math.min(boss.maxHp, gb.hp);
              if (gb.hp <= 0 && !bossDead) {
                boss.dead = true;
                boss.hp = 0;
                this.aiNpcs.delete(boss.id);
                this.broadcast('SceneMessage.SyncSceneData', { m_delVec: [boss.id] });
                remoteDefeated = true;
              }
            }
          }
          if (Number.isFinite(Number(res.maxHp))) gb.maxHp = Math.max(1, Number(res.maxHp));
        }
      } catch (_) {}
    }
    if (remoteDefeated && !this.ended) {
      gb._remoteDefeated = true;
      this.broadcastBulletin(`${gb.name} đã bị hạ gục! Chiến thắng Quân Đoàn!`, '#66ff99', 1);
      this.finishBattle(1, 1);
    }
  }

  _tickGuildBoss(now, frame) {
    if (this.mode !== 'guild_boss' || !this.guildBoss) return;
    const gb = this.guildBoss;
    if (gb.unsyncedDamage > 0 && now - gb.lastSyncAt >= 1000) {
      this._syncGuildBossProgress(false);
    }
    const boss = this.aiNpcs.get(gb.bossObjId);
    if (!boss || boss.dead) return;

    let target = null;
    let bestDist = Infinity;
    for (const t of this.tanks.values()) {
      if (t.dead || t.disappeared) continue;
      const d = Math.hypot(t.x - boss.x, t.y - boss.y);
      if (d < bestDist) {
        bestDist = d;
        target = t;
      }
    }
    if (!target) return;

    const gbWallBlocked = this.hasWallBetween(boss.x, boss.y, target.x, target.y);

    if ((bestDist > 260 || gbWallBlocked) && now >= boss.nextMoveAt) {
      const dir = botAi.findNextStepDirection(this, boss.x, boss.y, target.x, target.y, 100);
      if (dir >= 0) {
        const sx = boss.x;
        const sy = boss.y;
        boss.x = Math.round(boss.x + STEPS[dir][0]);
        boss.y = Math.round(boss.y + STEPS[dir][1]);
        boss.nextMoveAt = now + 260;
        frame.moveVec.push({
          m_objId: boss.id,
          m_x: safeInt16(sx),
          m_y: safeInt16(sy),
          m_speed: safeInt16(boss.speed),
          m_direction: dir,
          m_moveType: 0,
        });
      } else {
        boss.nextMoveAt = now + 450;
      }
    }

    // Resolve pending telegraphed Guild Boss AoE slam after 900ms windup!
    if (boss.pendingSlam && now >= boss.pendingSlam.fireAt) {
      const sl = boss.pendingSlam;
      boss.pendingSlam = null;
      for (const t of this.tanks.values()) {
        if (t.dead || t.disappeared) continue;
        if (Math.hypot(t.x - sl.x, t.y - sl.y) <= sl.radius) {
          this.applyDamage(boss, t, sl.damage, {
            skillId: sl.skillId,
            harmType: 2,
            frame,
          });
        }
      }
    }

    if (!boss.pendingSlam && !gbWallBlocked && now >= boss.nextSpecialAt) {
      boss.nextSpecialAt = now + 7000;
      const slamX = Math.round(target.x);
      const slamY = Math.round(target.y);
      frame.skillVec.push({
        m_nCasterId: boss.id,
        m_nTargetId: target.id,
        m_nSkillId: 1020095,
        m_StartX: safeInt16(boss.x),
        m_StartY: safeInt16(boss.y),
        m_x: safeInt16(slamX),
        m_y: safeInt16(slamY),
        m_isReady: 1,
        m_nCount: 1,
      });
      boss.pendingSlam = {
        x: slamX,
        y: slamY,
        radius: 160,
        damage: Math.round(boss.attack * 1.45),
        skillId: 1020095,
        fireAt: now + 900,
      };
    } else if (!gbWallBlocked && bestDist <= boss.fireRange && now >= boss.nextFireAt) {
      boss.nextFireAt = now + boss.fireIntervalMs;
      this.fireNpcBullet(boss, target, frame);
    }
  }

  _tickDeathShrinkZone(now, frame) {
    if (this.mode !== 'death' || this.roundTransitioning || this.ended) return;
    const elapsed = now - (this.roundStartedAtMs || this.startTimeMs);
    // Authentic 150s per-round Death timer (death_mode.py:26, 52-58)
    if (elapsed >= this.deathRoundDurationMs) {
      this._checkDeathRoundEnd(true);
      return;
    }

    const collapseAt = this.collapseAtMs;
    const isDeathCity = this.mapId === 40 || (this.mapHazards && this.mapHazards.type === 'death_city');

    if (!this.shrinkWarned && elapsed >= Math.max(0, collapseAt - 5000)) {
      this.shrinkWarned = true;
      this.spawnSceneItem(9000030, this.shrinkCenter.x, this.shrinkCenter.y, {
        isZoneMarker: true,
        expireAt: 0,
      });
      this.broadcastBulletin(
        isDeathCity
          ? 'Phóng xạ lan rộng sau 5 giây! Về vùng bảo vệ giữa bản đồ!'
          : 'Vùng nguy hiểm sắp thu hẹp sau 5 giây! Hãy di chuyển vào vùng giữa bản đồ!',
        '#ffaa44',
        1
      );
    }

    if (elapsed < collapseAt) return;

    if (!this.shrinkActive) {
      this.shrinkActive = true;
      this._lastShrinkTickAt = now;
      this.broadcastBulletin(
        isDeathCity
          ? 'Ngoài vùng bảo vệ: mất 5-10% HP tối đa mỗi giây! Trong vùng làm lộ tàng hình.'
          : 'Vùng bảo vệ đang thu hẹp: ngoài vòng giữa mất 4% HP mỗi giây!',
        '#ff5555',
        1
      );
    }

    const tickInterval = isDeathCity ? 1000 : 500;
    if (now - this._lastShrinkTickAt >= tickInterval) {
      this._lastShrinkTickAt = now;
      const safeBuff = isDeathCity ? 10301021 : 10300061;
      const radarBuff = isDeathCity ? 10301023 : 10300063;
      const hazardBuff = isDeathCity ? 10301022 : 10300062;
      for (const t of this.tanks.values()) {
        if (t.dead || t.disappeared) continue;
        const safe = Math.hypot(t.x - this.shrinkCenter.x, t.y - this.shrinkCenter.y) <= this.shrinkRadius;
        if (safe) {
          this.deathRadiationSteps.set(t.id, 0);
          skillEngine.removeBuffByTemplate(this, t, hazardBuff, frame);
          skillEngine.applyBuff(this, t, safeBuff, t.id, 1500);
          skillEngine.applyBuff(this, t, radarBuff, t.id, 1500);
        } else {
          skillEngine.removeBuffByTemplate(this, t, safeBuff, frame);
          skillEngine.removeBuffByTemplate(this, t, radarBuff, frame);
          skillEngine.applyBuff(this, t, hazardBuff, t.id, 1500);
          let pct = 0.02;
          if (isDeathCity) {
            const step = this.deathRadiationSteps.get(t.id) || 0;
            pct = Math.min(10, 5 + step) / 100;
            this.deathRadiationSteps.set(t.id, Math.min(5, step + 1));
          }
          this.applyDamage(null, t, Math.max(10, Math.round(t.maxHp * pct)), {
            skillId: 9000030,
            harmType: 4,
            canCrit: false,
            frame,
          });
        }
      }
    }
  }

  _aliveCountPayload() {
    let red = 0;
    let blue = 0;
    for (const t of this.tanks.values()) {
      if (!t.dead) {
        if (t.camp === 1) red++;
        else if (t.camp === 2) blue++;
      }
    }
    return { m_nRedAliveCnt: red, m_nBlueAliveCnt: blue };
  }

  _checkDeathRoundEnd(forceTimeOver = false) {
    if (this.mode !== 'death' || this.roundTransitioning || this.ended) return;
    const alive = this._aliveCountPayload();
    this.broadcast('SceneMessage.NotifyDeadModeAliveCntMessage', alive);

    if (!forceTimeOver && alive.m_nRedAliveCnt > 0 && alive.m_nBlueAliveCnt > 0) return;

    this.roundTransitioning = true;
    // Authentic Death round-end intermission freeze: halt all alive tanks & lock actions during transition!
    for (const t of this.tanks.values()) {
      if (t.dead) continue;
      t.motion = null;
      skillEngine.cancelChannel(this, t);
      this.broadcast('MovementMessage.NotifyStopMove', {
        m_sceneId: this.sceneId,
        m_oid: t.id,
        m_x: safeInt16(t.x),
        m_y: safeInt16(t.y),
      });
      for (const lockBid of [50353, 336302, 4083]) {
        skillEngine.applyBuff(this, t, lockBid, t.id, 3200);
      }
    }
    // Authentic tiebreaker: alive count -> sum of (hp/maxHp) -> 0 (Draw replay, death_mode.py:54-58)
    let hpRatio1 = 0;
    let hpRatio2 = 0;
    for (const t of this.tanks.values()) {
      if (t.dead || t.maxHp <= 0) continue;
      if (t.camp === 1) hpRatio1 += t.hp / t.maxHp;
      else if (t.camp === 2) hpRatio2 += t.hp / t.maxHp;
    }
    let winCamp = 0;
    if (alive.m_nRedAliveCnt !== alive.m_nBlueAliveCnt) {
      winCamp = alive.m_nRedAliveCnt > alive.m_nBlueAliveCnt ? 1 : 2;
    } else if (Math.abs(hpRatio1 - hpRatio2) > 1e-6) {
      winCamp = hpRatio1 > hpRatio2 ? 1 : 2;
    }

    if (winCamp === 1) this.aWins += 1;
    else if (winCamp === 2) this.bWins += 1;

    if (winCamp > 0) {
      // IMPORTANT: 1735 increments client trophy counter by itself (do NOT send 1733 right after!)
      this.broadcast('SceneMessage.NotifyCampAddWinRoundMessage', { m_winCamp: winCamp });
    } else {
      this.broadcastBulletin('Hòa vòng — không cộng cúp. Vòng này sẽ đấu lại sau 3 giây!', '#ffd700', 1);
    }

    if (this.roundTimer) {
      clearTimeout(this.roundTimer);
      this.roundTimer = null;
    }
    if (this.aWins >= this.maxRounds || this.bWins >= this.maxRounds) {
      this.roundTimer = setTimeout(() => {
        this.roundTimer = null;
        if (!this.ended) this.finishBattle(winCamp || 1, 1);
      }, 2200);
      if (this.roundTimer && typeof this.roundTimer.unref === 'function') this.roundTimer.unref();
    } else {
      this.roundTimer = setTimeout(() => {
        this.roundTimer = null;
        if (!this.ended) this._startNextDeathRound();
      }, 3200);
      if (this.roundTimer && typeof this.roundTimer.unref === 'function') this.roundTimer.unref();
    }
  }

  _startNextDeathRound() {
    this.roundTransitioning = false;
    this.roundIndex = this.aWins + this.bWins + 1;
    this.roundStartedAtMs = Date.now();
    // Lock actions during the authentic client Trận N + 3-2-1-BẮT ĐẦU countdown (4.7s)
    this.roundFreezeUntil = this.roundStartedAtMs + 4700;
    this.shrinkWarned = false;
    this.shrinkActive = false;
    this.deathRadiationSteps.clear();
    // Flush active bullets, shrink zone markers, items, AND lingering summons/aiNpcs from previous round!
    const bulletIds = Array.from(this.bullets.keys());
    this.bullets.clear();
    this.activeZones = [];
    this.windwalls = [];
    this.pendingShots = [];

    const delIds = [...Array.from(this.sceneItems.keys()), ...Array.from(this.aiNpcs.keys())];
    this.sceneItems.clear();
    this.aiNpcs.clear();
    if (delIds.length > 0 || bulletIds.length > 0) {
      this.broadcast('SceneMessage.SyncSceneData', {
        ...(delIds.length > 0 ? { m_delVec: delIds } : {}),
        ...(bulletIds.length > 0 ? { m_overVec: bulletIds } : {}),
      });
    }

    // Restore destroyed static map crates/barrels & collision grids cleanly for the new round!
    this.blockedGrid = new Set(this.map.blockedGrid);
    this.wallGrid = new Set(this.map.wallGrid);
    const restoredObjs = [];
    for (const npc of this.staticNpcs.values()) {
      if (npc.dead) {
        npc.dead = false;
        npc.hp = npc.maxHp;
        npc.shield = 0;
        npc.buffs.clear();
        restoredObjs.push(this._toObjInfo(npc));
      }
    }
    if (restoredObjs.length > 0) {
      this.broadcast('SceneMessage.NotifySceneObject', { m_objVec: restoredObjs });
    }

    for (const t of this.tanks.values()) {
      skillEngine.clearActorCombatState(this, t);
      skillEngine.clearBuffs(this, t, false, false);
      skillEngine.resetSkillCharges(t);
      t.dead = false;
      t.respawnAt = 0;
      t.hp = t.maxHp;
      t.mp = t.baseStats && t.baseStats.mpRecover < 0 ? 0 : t.maxMp;
      t.shield = 0;
      t.mapShieldHits = 0;
      t.mapAmmo = null;
      t.cooldowns = {};
      t.x = t.spawnX;
      t.y = t.spawnY;
      t.motion = null;
      t.throwEndAt = 0;
      this._applyLevelRingAndHalo(t, { silent: true });
      this.broadcast('TankMessage.NotifyAddTank', { m_selfData: this._toTankInfo(t) });
      skillEngine.applyTankPassives(this, t);
      this._applySpawnProgressionBuffs(t);
      skillEngine.applyRespawnShield(this, t, 6700);
      for (const lockBid of [50353, 336302, 4083]) {
        skillEngine.applyBuff(this, t, lockBid, t.id, 4700);
      }
      // Reset HUD cooldown bars cleanly for Round 2/3 via 1572 SyncSkillCooltime (zero nEndTime + full charges)!
      if (!t.isBot && t.skills) {
        for (const [slotStr, sid] of Object.entries(t.skills)) {
          const slot = Number(slotStr);
          if (slot === 0 || !sid) continue;
          const chWire = skillEngine.getSlotChargeWire(t, slot);
          this.sendTo(t.id, 'TankMessage.SyncSkillCooltime', {
            m_nPropData: {
              nPropsId: Number(sid),
              bSlotno: slot,
              iCount: chWire.iCount,
              nEndTime: { lowpart: 0, hipart: 0 },
              nCountCoolTime: { lowpart: 0, hipart: 0 },
            },
            m_nOwnerId: t.id,
          });
        }
      }
    }

    this.broadcast('SceneMessage.NotifyNewRoundStartMessage', {
      m_startTime: nowSec(),
      m_roundIndex: this.roundIndex,
      m_sceneId: this.sceneId,
    });
    this.broadcast('SceneMessage.NotifyDeadModeAliveCntMessage', this._aliveCountPayload());
  }

  _tickPveWaves(now) {
    if (this.mode !== 'kill_ai' || this.nextWaveAt <= 0 || now < this.nextWaveAt) return;
    this.nextWaveAt = 0;

    const wave = this.pveWaves[this.currentWaveIdx];
    if (!wave) return;
    this.currentWaveIdx += 1;

    this.broadcast('SceneMessage.NotifyAINpcWave', {
      m_iWave: this.currentWaveIdx,
      m_iWaveMax: this.pveWaves.length,
    });

    // Emit authentic wave banner dialog (1580 NpcMessage.NotifySceneTalk, 4s auto-expire)
    const scriptTalks = Array.isArray(wave.talkIds) && wave.talkIds.length > 0 ? wave.talkIds : [];
    const waveTalkId = scriptTalks[0] || PVE_WAVE_TALK_IDS[this.currentWaveIdx - 1];
    if (waveTalkId) {
      this.broadcast('NpcMessage.NotifySceneTalk', {
        m_nSceneId: this.sceneId,
        m_nTalkId: Number(waveTalkId),
      });
    }

    // Phase 6: Co-op multi-player scaling + Hard difficulty scale!
    let camp1Humans = 0;
    for (const h of this.humans.values()) {
      if (h.camp === 1 && !h.escaped) camp1Humans++;
    }
    const extraHumans = Math.max(0, camp1Humans - 1);
    const coopCfg = (this.pveScript && this.pveScript.coopScaling) || { hpPerExtraHuman: 0.45, dmgPerExtraHuman: 0.15 };
    const coopHpMult = 1 + extraHumans * Number(coopCfg.hpPerExtraHuman || 0.45);
    const coopDmgMult = 1 + extraHumans * Number(coopCfg.dmgPerExtraHuman || 0.15);
    const hardScale = Number((this.pveScript && this.pveScript.difficultyScale) || this.map.difficultyScale || 1.0);
    const bossPhasesTpl =
      this.pveScript && Array.isArray(this.pveScript.bossPhases) && this.pveScript.bossPhases.length > 0
        ? this.pveScript.bossPhases
        : [
            { hpRatio: 0.5, kind: 'enrage_adds', atkMult: 1.25, speedMult: 1.15, summonCount: 2 },
            { hpRatio: 0.25, kind: 'barrage_frenzy', atkMult: 1.45, barrageCount: 6, aoeRadius: 220 },
          ];
    const patrolPaths = (this.pveScript && Array.isArray(this.pveScript.patrolPaths) ? this.pveScript.patrolPaths : []);
    let spawnedBoss = false;

    for (const group of wave.spawns) {
      group.npcIds.forEach((tplId, idx) => {
        const objId = (AI_NPC_MASK | this.nextAiNpcSeq++) >>> 0;
        const tpl =
          this.gameData && typeof this.gameData.getAiNpcTemplate === 'function'
            ? this.gameData.getAiNpcTemplate(tplId)
            : null;
        const st = (tpl && tpl.stats) || {};
        const pt = this._findClearSpawnNear(group.x, group.y, idx);
        const primaryBoss = Number((this.pveScript && this.pveScript.primaryBossId) || 0);
        const isBossNpc = Boolean(
          PVE_BOSS_TEMPLATES.has(Number(tplId)) ||
            (primaryBoss > 0 && Number(tplId) === primaryBoss) ||
            (group.isBoss && group.npcIds.length === 1)
        );
        if (isBossNpc) spawnedBoss = true;

        const cosmicScale = this.cosmicFloor > 0 ? 1 + (this.cosmicFloor - 1) * 0.08 : 1.0;
        const maxHp = Math.max(
          isBossNpc ? 2200 : 250,
          Math.round(
            Number(st.hp || (isBossNpc ? 3500 : 550)) *
              (1 + (this.currentWaveIdx - 1) * 0.15) *
              cosmicScale *
              hardScale *
              coopHpMult
          )
        );
        const scaledAtk = Math.max(
          isBossNpc ? 90 : 35,
          Math.round(Number(st.attack || (isBossNpc ? 120 : 55)) * cosmicScale * hardScale * coopDmgMult)
        );

        // Attach nearest tag-9 patrol path (if within 360px of spawn) so idle PVE enemies patrol authentically!
        let patrolRoute = null;
        if (patrolPaths.length > 0) {
          let bestPath = null;
          let bestD = 360;
          for (const pp of patrolPaths) {
            if (!Array.isArray(pp.points) || pp.points.length < 2) continue;
            const d = Math.hypot(pp.points[0][0] - pt.x, pp.points[0][1] - pt.y);
            if (d < bestD) { bestD = d; bestPath = pp.points; }
          }
          if (bestPath) patrolRoute = bestPath;
        }

        const npc = {
          id: objId,
          templateId: Number(tplId),
          name: (tpl && tpl.name) || (isBossNpc ? 'BOSS' : `Quái #${tplId}`),
          camp: group.camp || 2,
          isAiNpc: true,
          isBoss: isBossNpc,
          ccImmune: isBossNpc,
          x: pt.x,
          y: pt.y,
          dir: 7,
          hp: maxHp,
          maxHp,
          shield: 0,
          attack: scaledAtk,
          effectiveAttack: scaledAtk,
          effectiveArmor: Math.min(isBossNpc ? 360 : 220, Number(st.armor || (isBossNpc ? 45 : 25))),
          effectiveEgArmor: Math.min(isBossNpc ? 360 : 220, Number(st.egArmor || (isBossNpc ? 45 : 25))),
          armorK: Math.max(300, Number(st.k || 300)),
          speed: clamp(Number(st.speed || (isBossNpc ? 96 : 120)), 60, 210),
          width: Number(st.width || (isBossNpc ? 108 : 72)),
          height: Number(st.height || (isBossNpc ? 108 : 72)),
          fireIntervalMs: Math.max(900, Number(st.fireIntervalMs || 1800)),
          fireRange: clamp(Number(st.fireRange || (isBossNpc ? 520 : 440)), 220, 680),
          skillId: Number(st.skillId || 1),
          score: Number((tpl && tpl.score) || (isBossNpc ? 500 : 80)),
          expReward: Number((tpl && tpl.singleBattleExp) || (isBossNpc ? 300 : 85)),
          campExpReward: Number((tpl && tpl.campBattleExp) || 0),
          patrolRoute,
          patrolIdx: 0,
          patrolDir: 1,
          bossPhases: isBossNpc ? bossPhasesTpl.map((ph) => ({ ...ph, triggered: false })) : [],
          dead: false,
          ownerId: 0,
          buffs: new Map(),
          nextMoveAt: now + 500 + idx * 150,
          nextFireAt: now + 1200 + idx * 200,
          nextBossSkillAt: now + 4500,
        };

        if (npc.camp !== 1) {
          this.pveExpectedDamage += maxHp;
        }
        this.aiNpcs.set(objId, npc);
        this.broadcast('SceneMessage.NotifyAddObject', {
          m_nSceneId: this.sceneId,
          m_objVec: this._toObjInfo(npc),
        });
      });
    }

    if (spawnedBoss) {
      const bossTalk = this.pveScript && this.pveScript.talks && this.pveScript.talks.boss && this.pveScript.talks.boss[0];
      if (bossTalk > 0 && bossTalk !== waveTalkId) {
        this.broadcast('NpcMessage.NotifySceneTalk', {
          m_nSceneId: this.sceneId,
          m_nTalkId: Number(bossTalk),
        });
      }
    }

    // Safety net: if a wave spawned zero enemies, advance immediately so PVE can never soft-lock
    const aliveEnemies = Array.from(this.aiNpcs.values()).filter((n) => !n.dead && !n.isSummon && n.camp !== 1);
    if (aliveEnemies.length === 0) {
      if (this.currentWaveIdx >= this.pveWaves.length) {
        this.finishBattle(1, 1);
      } else {
        this.nextWaveAt = now + 500;
      }
    }
  }

  _removeStaticNpcByInstance(instId, frame) {
    const targetInst = Number(instId);
    for (const npc of this.staticNpcs.values()) {
      if (!npc.dead && Number(npc.instanceId) === targetInst) {
        npc.dead = true;
        npc.hp = 0;
        // Static NPCs are checked live via _solidStaticNpcs (skipping dead), so permanent tag-6
        // terrain walls in blockedBitmap/wallBitmap stay intact!
        if (frame && Array.isArray(frame.delVec)) frame.delVec.push(npc.id);
        else this.broadcast('SceneMessage.SyncSceneData', { m_delVec: [npc.id] });
      }
    }
  }

  // Phase 6+: Authoritative PVE Zones, Stages, Gates, Hostages, Switches, Bombs & Mechanisms
  _tickPveZones(now, frame) {
    if (this.mode !== 'kill_ai') return;
    pveEngine.tick(this, now, frame);
  }

  // Phase 6: Multi-Phase PVE Boss AI (50% enrage + adds, 25% radial barrage frenzy + 1580 talk!)
  _checkPveBossPhases(boss, frame) {
    if (!boss || boss.dead || !Array.isArray(boss.bossPhases) || boss.maxHp <= 0) return;
    const ratio = boss.hp / boss.maxHp;
    const now = Date.now();
    for (const ph of boss.bossPhases) {
      if (ph.triggered || ratio > Number(ph.hpRatio || 0.5)) continue;
      ph.triggered = true;
      const atkMult = clamp(safeNum(ph.atkMult, 1.25), 1.0, 2.0);
      const spdMult = clamp(safeNum(ph.speedMult, 1.15), 1.0, 1.8);
      boss.attack = Math.round(boss.attack * atkMult);
      boss.effectiveAttack = boss.attack;
      boss.speed = clamp(Math.round(boss.speed * spdMult), 60, 220);
      skillEngine.applyBuff(this, boss, 30106, boss.id, 10000);

      const bossTalk = this.pveScript && this.pveScript.talks && this.pveScript.talks.boss && this.pveScript.talks.boss[0];
      if (bossTalk > 0) {
        this.broadcast('NpcMessage.NotifySceneTalk', { m_nSceneId: this.sceneId, m_nTalkId: Number(bossTalk) });
      }

      if (ph.kind === 'enrage_adds') {
        const addCount = clamp(Number(ph.summonCount || 2), 1, 3);
        for (let i = 0; i < addCount; i++) {
          const objId = (AI_NPC_MASK | this.nextAiNpcSeq++) >>> 0;
          const pt = this._findClearSpawnNear(boss.x + (i === 0 ? -96 : 96), boss.y + 48, i);
          const addHp = Math.max(300, Math.round(boss.maxHp * 0.14));
          const add = {
            id: objId,
            templateId: 1102,
            name: 'Cận Vệ BOSS',
            camp: 2,
            isAiNpc: true,
            isBoss: false,
            x: pt.x,
            y: pt.y,
            dir: 7,
            hp: addHp,
            maxHp: addHp,
            shield: 0,
            attack: Math.max(40, Math.round(boss.attack * 0.55)),
            effectiveAttack: Math.max(40, Math.round(boss.attack * 0.55)),
            effectiveArmor: 25,
            effectiveEgArmor: 25,
            armorK: 300,
            speed: 130,
            width: 72,
            height: 72,
            fireIntervalMs: 1600,
            fireRange: 420,
            skillId: 1,
            score: 60,
            expReward: 60,
            campExpReward: 0,
            dead: false,
            ownerId: 0,
            buffs: new Map(),
            nextMoveAt: now + 300,
            nextFireAt: now + 900,
          };
          this.aiNpcs.set(objId, add);
          this.broadcast('SceneMessage.NotifyAddObject', {
            m_nSceneId: this.sceneId,
            m_objVec: this._toObjInfo(add),
          });
        }
      } else {
        // barrage_frenzy: radial projectile volley + AoE shockwave
        const shots = clamp(Number(ph.barrageCount || 6), 4, 8);
        const rad = clamp(Number(ph.aoeRadius || 220), 140, 300);
        for (let i = 0; i < shots; i++) {
          const ang = (Math.PI * 2 * i) / shots;
          const dx = Math.round(clamp(boss.x + Math.cos(ang) * 440, 24, this.map.width - 24));
          const dy = Math.round(clamp(boss.y + Math.sin(ang) * 440, 24, this.map.height - 24));
          skillEngine.spawnBullet(
            this,
            {
              shooter: boss.id,
              camp: boss.camp,
              template: 1,
              skillId: 1020095,
              x: boss.x,
              y: boss.y,
              destX: dx,
              destY: dy,
              speed: 560,
              damage: Math.round(boss.attack * 0.9),
              harmType: 2,
              radius: 44,
              aoeRadius: 64,
            },
            frame
          );
        }
        for (const t of this.tanks.values()) {
          if (t.dead || t.camp === boss.camp || t.disappeared) continue;
          if (Math.hypot(t.x - boss.x, t.y - boss.y) <= rad) {
            this.applyDamage(boss, t, Math.round(boss.attack * 1.15), { skillId: 1020095, harmType: 2, frame });
          }
        }
      }
    }
  }

  // Phase 6: Special Map Hazards (Maps 1, 17, 18, 20, 21, 35, 36, 40, 170)
  _spawnMayaSpiders(nest, camp = 0) {
    const now = Date.now();
    const count = clamp(Number(nest.count || 2), 1, 4);
    for (let i = 0; i < count; i++) {
      const objId = (AI_NPC_MASK | this.nextAiNpcSeq++) >>> 0;
      const pt = this._findClearSpawnNear(nest.x + (i === 0 ? -36 : 36), nest.y, i);
      const hp = Math.max(100, Number(nest.hp || 139));
      const spider = {
        id: objId,
        templateId: Number(nest.templateId || 2104),
        name: 'Nhện Bom Maya',
        camp: camp === 1 ? 1 : camp === 2 ? 2 : 0,
        isAiNpc: true,
        isSpiderBomb: true,
        detonateDamage: Number(nest.detonateDamage || 500),
        detonateRadius: Number(nest.detonateRadius || 144),
        x: pt.x,
        y: pt.y,
        dir: 3,
        hp,
        maxHp: hp,
        shield: 0,
        attack: Number(nest.detonateDamage || 500),
        effectiveAttack: Number(nest.detonateDamage || 500),
        effectiveArmor: 0,
        effectiveEgArmor: 0,
        armorK: 300,
        speed: clamp(Number(nest.speed || 140), 80, 200),
        width: 48,
        height: 48,
        fireIntervalMs: 1200,
        fireRange: 100,
        dead: false,
        ownerId: 0,
        buffs: new Map(),
        nextMoveAt: now + 200,
        nextFireAt: now + 1000,
      };
      this.aiNpcs.set(objId, spider);
      this.broadcast('SceneMessage.NotifyAddObject', {
        m_nSceneId: this.sceneId,
        m_objVec: this._toObjInfo(spider),
      });
    }
  }

  _detonateSpiderBomb(spider, frame) {
    if (!spider || spider._detonated) return;
    spider._detonated = true;
    const rad = Math.max(96, Number(spider.detonateRadius || 144));
    const dmg = Math.max(150, Number(spider.detonateDamage || 500));
    frame.skillVec.push({
      m_nCasterId: spider.id,
      m_nTargetId: 0,
      m_nSkillId: 1020095,
      m_StartX: safeInt16(spider.x),
      m_StartY: safeInt16(spider.y),
      m_x: safeInt16(spider.x),
      m_y: safeInt16(spider.y),
      m_isReady: 1,
      m_nCount: 1,
    });
    for (const t of this.tanks.values()) {
      if (t.dead || t.disappeared) continue;
      if (spider.camp !== 0 && t.camp === spider.camp) continue;
      if (Math.hypot(t.x - spider.x, t.y - spider.y) <= rad + 36) {
        this.applyDamage(spider, t, dmg, { skillId: 2104, harmType: 2, frame });
      }
    }
  }

  _spawnInitialMapHazards(now) {
    const hz = this.mapHazards;
    if (!hz) return;

    // Map 1 Maya: spawn Chieftains (2102)
    if (hz.type === 'maya' && Array.isArray(hz.chieftains)) {
      for (const ch of hz.chieftains) {
        const objId = (AI_NPC_MASK | this.nextAiNpcSeq++) >>> 0;
        const tpl =
          this.gameData && typeof this.gameData.getAiNpcTemplate === 'function'
            ? this.gameData.getAiNpcTemplate(ch.templateId || 2102)
            : null;
        const st = (tpl && tpl.stats) || {};
        const hp = Math.max(2000, Number(st.hp || 3500));
        const chief = {
          id: objId,
          templateId: Number(ch.templateId || 2102),
          name: (tpl && tpl.name) || 'Tù Trưởng Maya',
          camp: Number(ch.camp || 1),
          isAiNpc: true,
          isChieftain: true,
          totemRespawnMs: 30000,
          x: Math.round(Number(ch.x)),
          y: Math.round(Number(ch.y)),
          spawnX: Math.round(Number(ch.x)),
          spawnY: Math.round(Number(ch.y)),
          dir: 3,
          hp,
          maxHp: hp,
          shield: 0,
          attack: Math.max(80, Number(st.attack || 140)),
          effectiveAttack: Math.max(80, Number(st.attack || 140)),
          effectiveArmor: Number(st.armor || 60),
          effectiveEgArmor: Number(st.egArmor || 60),
          armorK: 300,
          speed: clamp(Number(st.speed || 90), 60, 140),
          width: 72,
          height: 72,
          fireIntervalMs: 1400,
          fireRange: 420,
          skillId: Number(st.skillId || 1),
          dead: false,
          respawnAt: 0,
          ownerId: 0,
          buffs: new Map(),
          nextMoveAt: now + 600,
          nextFireAt: now + 1200,
        };
        this.aiNpcs.set(objId, chief);
        this.hazardState.pendingTotemRespawns.push({ npc: chief, respawnAt: 0, isDynamic: true });
        this.broadcast('SceneMessage.NotifyAddObject', {
          m_nSceneId: this.sceneId,
          m_objVec: this._toObjInfo(chief),
        });
      }
    }

    // Map 18 Totems: spawn AI NPC Totems (2107/2108, totem_objectives.py:63-66)
    if (hz.type === 'totems' && Array.isArray(hz.totems)) {
      for (const tt of hz.totems) {
        const objId = (AI_NPC_MASK | this.nextAiNpcSeq++) >>> 0;
        const tpl =
          this.gameData && typeof this.gameData.getAiNpcTemplate === 'function'
            ? this.gameData.getAiNpcTemplate(tt.templateId)
            : null;
        const st = (tpl && tpl.stats) || {};
        const hp = Math.max(2500, Number(st.hp || 4000));
        const totem = {
          id: objId,
          templateId: Number(tt.templateId || (tt.camp === 1 ? 2107 : 2108)),
          name: tt.camp === 1 ? 'Cột Vật Tổ Đỏ' : 'Cột Vật Tổ Xanh',
          camp: Number(tt.camp || 1),
          isAiNpc: true,
          isAiTotem: true,
          ccImmune: true,
          totemRespawnMs: Number(tt.respawnMs || hz.respawnMs || 30000),
          x: Math.round(Number(tt.x)),
          y: Math.round(Number(tt.y)),
          spawnX: Math.round(Number(tt.x)),
          spawnY: Math.round(Number(tt.y)),
          dir: 3,
          hp,
          maxHp: hp,
          shield: 0,
          attack: 0,
          effectiveAttack: 0,
          effectiveArmor: Number(st.armor || 80),
          effectiveEgArmor: Number(st.egArmor || 80),
          armorK: 300,
          speed: 0,
          width: 72,
          height: 72,
          dead: false,
          respawnAt: 0,
          ownerId: 0,
          buffs: new Map(),
        };
        this.aiNpcs.set(objId, totem);
        this.broadcast('SceneMessage.NotifyAddObject', {
          m_nSceneId: this.sceneId,
          m_objVec: this._toObjInfo(totem),
        });
      }
    }

    // Map 21 Lightning: Energy Pillars (1703/1704) + Electric Towers (1701/1702)
    if (hz.type === 'lightning') {
      for (const ep of hz.energyPillars || []) {
        const objId = (AI_NPC_MASK | this.nextAiNpcSeq++) >>> 0;
        const pillar = {
          id: objId,
          templateId: Number(ep.templateId || (ep.camp === 1 ? 1703 : 1704)),
          name: 'Trụ Năng Lượng',
          camp: Number(ep.camp || 0),
          isAiNpc: true,
          isEnergyPillar: true,
          pillarReach: Number(ep.reach || hz.energyPillarReach || 60),
          buffRadius: Number(ep.buffRadius || 300),
          cooldownMs: Number(ep.cooldownMs || 30000),
          allyBuffIds: Array.isArray(ep.allyBuffIds) ? ep.allyBuffIds : [10001321, 10001322],
          nextPulseAt: now + 4000,
          x: Math.round(Number(ep.x)),
          y: Math.round(Number(ep.y)),
          dir: 3,
          hp: 99999,
          maxHp: 99999,
          shield: 0,
          attack: 0,
          effectiveAttack: 0,
          effectiveArmor: 999,
          effectiveEgArmor: 999,
          armorK: 300,
          speed: 0,
          width: 48,
          height: 48,
          dead: false,
          ownerId: 0,
          buffs: new Map(),
        };
        this.aiNpcs.set(objId, pillar);
        this.hazardState.energyPillars.push(pillar);
        this.broadcast('SceneMessage.NotifyAddObject', {
          m_nSceneId: this.sceneId,
          m_objVec: this._toObjInfo(pillar),
        });
      }
      for (const et of hz.electricTowers || []) {
        this.hazardState.electricTowers.push({
          ...et,
          nextZapAt: now + Number(et.cooldownMs || 5000),
        });
      }
    }

    // Map 17 Fastfood: KFC Mascots (2401 / 2402) patrolling & AoE-healing allies
    if (hz.type === 'fastfood') {
      for (const mc of hz.mascots || []) {
        const objId = (AI_NPC_MASK | this.nextAiNpcSeq++) >>> 0;
        const mascot = {
          id: objId,
          templateId: Number(mc.templateId || 2401),
          name: mc.camp === 1 ? 'Gà KFC Đỏ' : 'Gà KFC Xanh',
          camp: Number(mc.camp || 1),
          isAiNpc: true,
          isMascot: true,
          x: Math.round(Number(mc.x)),
          y: Math.round(Number(mc.y)),
          spawnX: Math.round(Number(mc.x)),
          spawnY: Math.round(Number(mc.y)),
          dir: 3,
          hp: Number(mc.hp || 5000),
          maxHp: Number(mc.hp || 5000),
          shield: 0,
          attack: 0,
          effectiveAttack: 0,
          effectiveArmor: 80,
          effectiveEgArmor: 80,
          armorK: 300,
          speed: Number(mc.speed || 60),
          width: 72,
          height: 72,
          healIntervalMs: Number(mc.healIntervalMs || 10000),
          healRadius: Number(mc.healRadius || 216),
          healFlat: Number(mc.healFlat || 300),
          healRatio: Number(mc.healRatio || 0.05),
          healSkillId: Number(mc.healSkillId || 1000058),
          route: Array.isArray(mc.route) ? mc.route : [],
          routeIdx: 0,
          nextHealAt: now + 3000,
          dead: false,
          ownerId: 0,
          buffs: new Map(),
        };
        this.aiNpcs.set(objId, mascot);
        this.hazardState.mascots.push(mascot);
        this.broadcast('SceneMessage.NotifyAddObject', {
          m_nSceneId: this.sceneId,
          m_objVec: this._toObjInfo(mascot),
        });
        if (mc.colorBuffId) skillEngine.applyBuff(this, mascot, Number(mc.colorBuffId), objId, -1);
      }
    }

    // Map 20 / 36: Cows (2301) & Minecarts (2303/2305) escort objective routes
    if (hz.type === 'escort' && Array.isArray(hz.escorts)) {
      for (const ec of hz.escorts) {
        const objId = (AI_NPC_MASK | this.nextAiNpcSeq++) >>> 0;
        const route = Array.isArray(ec.route) && ec.route.length >= 2
          ? ec.route.map((p) => ({ x: Math.round(p[0]), y: Math.round(p[1]) }))
          : [{ x: Math.round(ec.x), y: Math.round(ec.y) }];
        const escort = {
          id: objId,
          templateId: Number(ec.templateId || 2301),
          name: ec.name || 'Xe Hộ Tống',
          camp: Number(ec.camp || 1),
          isAiNpc: true,
          isMapEscort: true,
          ccImmune: true,
          x: route[0].x,
          y: route[0].y,
          spawnX: route[0].x,
          spawnY: route[0].y,
          dir: 3,
          hp: 4500,
          maxHp: 4500,
          shield: 0,
          attack: 0,
          effectiveAttack: 0,
          effectiveArmor: 90,
          effectiveEgArmor: 90,
          armorK: 300,
          speed: 0,
          width: 72,
          height: 72,
          route,
          routeIdx: 1,
          herdRadius: Number(hz.herdRadius || 240),
          baseSpeed: Number(hz.baseSpeed || 100),
          extraHerderSpeed: Number(hz.extraHerderSpeed || 12),
          herderBuffId: Number(hz.herderBuffId || 50313),
          movingBuffId: Number(hz.movingBuffId || 50315),
          escortRespawnMs: Number(hz.respawnMs || 3000),
          scoreOnArrival: Number(hz.scoreOnArrival || 1),
          dead: false,
          respawnAt: 0,
          ownerId: 0,
          buffs: new Map(),
        };
        this.aiNpcs.set(objId, escort);
        this.hazardState.mapEscorts.push(escort);
        this.broadcast('SceneMessage.NotifyAddObject', {
          m_nSceneId: this.sceneId,
          m_objVec: this._toObjInfo(escort),
        });
      }
    }

    // Map 40 Death City: init multi-vent schedule & apply baseBuffs (108001/108002/108003)
    if (hz.type === 'death_city' && this.hazardState.vents) {
      this.hazardState.vents.nextAt = now + Number(hz.vents.firstDueMs || 30000);
      this.hazardState.vents.activeVents = [];
      if (Array.isArray(hz.baseBuffs)) {
        for (const t of this.tanks.values()) {
          if (t.dead) continue;
          for (const bid of hz.baseBuffs) {
            skillEngine.applyBuff(this, t, Number(bid), t.id, -1);
          }
        }
      }
    }

    // Map 170 Quicksand: spawn any t=0 tornadoes immediately
    if (hz.type === 'quicksand') {
      this._spawnDueTornadoes(now);
    }
  }

  _spawnDueTornadoes(now) {
    const hz = this.mapHazards;
    if (!hz || hz.type !== 'quicksand') return;
    const elapsed = Math.max(0, now - (this.startTimeMs || now));
    for (const pt of this.hazardState.pendingTornadoes) {
      if (pt.spawned || elapsed < Number(pt.spawnMs || 0)) continue;
      pt.spawned = true;
      const objId = (AI_NPC_MASK | this.nextAiNpcSeq++) >>> 0;
      const route = Array.isArray(pt.route) && pt.route.length >= 2
        ? pt.route.map((p) => ({ x: Math.round(p[0]), y: Math.round(p[1]) }))
        : [{ x: Math.round(pt.x), y: Math.round(pt.y) }];
      const tornado = {
        id: objId,
        templateId: Number(pt.templateId || hz.tornadoTemplateId || 3260216),
        name: 'Lốc Xoáy',
        camp: 0,
        isAiNpc: true,
        isTornado: true,
        ccImmune: true,
        invulnerable: true,
        x: route[0].x,
        y: route[0].y,
        dir: 3,
        hp: 99999,
        maxHp: 99999,
        shield: 0,
        attack: 60,
        effectiveAttack: 60,
        effectiveArmor: 999,
        effectiveEgArmor: 999,
        armorK: 300,
        speed: Number(hz.tornadoSpeed || 100),
        tornadoReach: Number(hz.tornadoReach || 120),
        tornadoClientReach: Number(hz.tornadoClientReach || 132),
        liftBuffId: Number(hz.liftBuffId || 10400191),
        route,
        routeIdx: 1,
        nextLiftByTank: new Map(),
        dead: false,
        ownerId: 0,
        buffs: new Map(),
      };
      this.aiNpcs.set(objId, tornado);
      this.hazardState.activeTornadoes.push(tornado);
      this.broadcast('SceneMessage.NotifyAddObject', {
        m_nSceneId: this.sceneId,
        m_objVec: this._toObjInfo(tornado),
      });
      if (hz.selfBuffId) skillEngine.applyBuff(this, tornado, Number(hz.selfBuffId), objId, -1);
    }
  }

  _tickMapHazards(now, dt, frame) {
    const hz = this.mapHazards;
    if (!hz) return;

    // 1. Map 18 Totems & Map 1 Chieftains: 30s respawn of destroyed static/AI totems & chieftains
    if (this.hazardState.pendingTotemRespawns.length > 0) {
      for (let i = this.hazardState.pendingTotemRespawns.length - 1; i >= 0; i--) {
        const entry = this.hazardState.pendingTotemRespawns[i];
        if (entry.isDynamic) continue;
        if (now >= entry.respawnAt) {
          this.hazardState.pendingTotemRespawns.splice(i, 1);
          const npc = entry.npc;
          npc.dead = false;
          npc.hp = npc.maxHp;
          npc.shield = 0;
          this.broadcast('SceneMessage.NotifyAddObject', {
            m_nSceneId: this.sceneId,
            m_objVec: this._toObjInfo(npc),
          });
        }
      }
    }
    for (const npc of this.aiNpcs.values()) {
      if ((npc.isAiTotem || npc.isChieftain) && npc.dead && npc.respawnAt > 0 && now >= npc.respawnAt) {
        npc.dead = false;
        npc.respawnAt = 0;
        npc.hp = npc.maxHp;
        npc.shield = 0;
        npc.x = npc.spawnX;
        npc.y = npc.spawnY;
        this.broadcast('SceneMessage.NotifyAddObject', {
          m_nSceneId: this.sceneId,
          m_objVec: this._toObjInfo(npc),
        });
      }
    }

    // 2. Map 170 Quicksand slow zones + Roaming Tornadoes (3260216 -> TORNADO_LIFT 10400191)
    if (hz.type === 'quicksand') {
      this._spawnDueTornadoes(now);
      if (now - this.hazardState.lastQuicksandTickAt >= 500) {
        this.hazardState.lastQuicksandTickAt = now;
        const slowBid = Number(hz.slowBuffId || 10400193);
        for (const t of this.tanks.values()) {
          if (t.dead || t.disappeared || t.unstoppable) continue;
          for (const qz of hz.quicksandSlowZones || []) {
            if (t.x >= qz.x1 && t.x <= qz.x2 && t.y >= qz.y1 && t.y <= qz.y2) {
              skillEngine.applyBuff(this, t, slowBid, 0, 1200);
              break;
            }
          }
        }
      }
      for (const tor of this.hazardState.activeTornadoes) {
        if (tor.dead || tor.route.length < 2) continue;
        const dest = tor.route[tor.routeIdx % tor.route.length];
        const dx = dest.x - tor.x;
        const dy = dest.y - tor.y;
        const dist = Math.hypot(dx, dy);
        const step = tor.speed * dt;
        // Emit smooth waypoint tween (m_moveType: 3) only when leg changes, not every 50ms!
        if (tor.movingToIdx !== tor.routeIdx) {
          tor.movingToIdx = tor.routeIdx;
          const dir = botAi.vectorToDir(dx, dy);
          if (dir >= 0) {
            tor.dir = dir;
            frame.moveVec.push({
              m_objId: tor.id,
              m_x: safeInt16(dest.x),
              m_y: safeInt16(dest.y),
              m_speed: safeInt16(tor.speed),
              m_direction: dir,
              m_moveType: 3,
            });
          }
        }
        if (dist <= step) {
          tor.x = dest.x;
          tor.y = dest.y;
          tor.routeIdx = (tor.routeIdx + 1) % tor.route.length;
          tor.movingToIdx = -1;
        } else {
          tor.x += (dx / dist) * step;
          tor.y += (dy / dist) * step;
        }
        // Lift & knockup tanks inside reach unless protected by TORNADO_GUARD (10400196)
        for (const t of this.tanks.values()) {
          if (t.dead || t.disappeared || t.tornadoGuard || t.unstoppable) continue;
          if (Math.hypot(t.x - tor.x, t.y - tor.y) <= tor.tornadoReach) {
            const nextLift = tor.nextLiftByTank.get(t.id) || 0;
            if (now >= nextLift) {
              tor.nextLiftByTank.set(t.id, now + 3000);
              skillEngine.applyBuff(this, t, tor.liftBuffId, tor.id, 1600);
              this.applyDamage(tor, t, 85, { skillId: tor.templateId, harmType: 2, frame });
            }
          }
        }
      }
    }

    // 3. Map 21 Lightning: Energy Pillar ally aura + Electric Tower chain zap
    if (hz.type === 'lightning') {
      for (const p of this.hazardState.energyPillars) {
        if (p.dead || now < p.nextPulseAt) continue;
        p.nextPulseAt = now + p.cooldownMs;
        for (const t of this.tanks.values()) {
          if (t.dead || t.camp !== p.camp) continue;
          if (Math.hypot(t.x - p.x, t.y - p.y) <= p.buffRadius) {
            for (const bid of p.allyBuffIds) skillEngine.applyBuff(this, t, bid, p.id, 6000);
          }
        }
      }
      for (const et of this.hazardState.electricTowers) {
        if (now < et.nextZapAt) continue;
        const range = Number(et.range || 450);
        let primary = null;
        let bestD = range;
        for (const t of this.tanks.values()) {
          if (t.dead || t.disappeared || t.camp === et.camp) continue;
          const d = Math.hypot(t.x - et.x, t.y - et.y);
          if (d <= bestD) { bestD = d; primary = t; }
        }
        if (primary) {
          et.nextZapAt = now + Number(et.cooldownMs || 5000);
          const dmg = Number(et.damage || 150);
          frame.skillVec.push({
            m_nCasterId: 0,
            m_nTargetId: primary.id,
            m_nSkillId: Number(et.skillId || 1000114),
            m_StartX: safeInt16(et.x),
            m_StartY: safeInt16(et.y),
            m_x: safeInt16(primary.x),
            m_y: safeInt16(primary.y),
            m_isReady: 0,
            m_nCount: 1,
          });
          this.applyDamage({ id: 0, camp: et.camp }, primary, dmg, { skillId: et.skillId || 1000114, harmType: 2, frame });
          if (et.markBuffId) skillEngine.applyBuff(this, primary, Number(et.markBuffId), 0, 3000);
          skillEngine.applyChainLightning(
            this,
            { id: 0, camp: et.camp },
            primary,
            dmg,
            { maxBounces: Number(et.maxTargets || 5) - 1, bounceRadius: Number(et.chainRadius || 360), decayRatio: 0.85 },
            Number(et.chainSkillId || 1001114),
            2,
            frame
          );
        }
      }
    }

    // 4. Map 17 Fastfood: Mascots patrol near their lane & AoE heal allies every 10s
    if (hz.type === 'fastfood') {
      for (const mc of this.hazardState.mascots) {
        if (mc.dead) continue;
        // Build valid patrol loop around spawn when mapHazards route is degenerate placeholder [[60,84],[84,84]]
        if (!mc._patrolPts) {
          const validRoute =
            Array.isArray(mc.route) &&
            mc.route.length >= 2 &&
            Math.hypot(mc.route[0][0] - mc.spawnX, mc.route[0][1] - mc.spawnY) < 400;
          mc._patrolPts = validRoute
            ? mc.route.map((p) => ({ x: Math.round(p[0]), y: Math.round(p[1]) }))
            : [
                { x: mc.spawnX, y: mc.spawnY },
                this._findClearSpawnNear(mc.spawnX, mc.spawnY + 192, 1),
                this._findClearSpawnNear(mc.spawnX + (mc.camp === 1 ? 168 : -168), mc.spawnY + 96, 2),
              ];
          mc._patrolIdx = 1;
          mc._movingToIdx = -1;
        }
        if (mc._patrolPts.length >= 2 && mc.speed > 0) {
          const dest = mc._patrolPts[mc._patrolIdx % mc._patrolPts.length];
          const dx = dest.x - mc.x;
          const dy = dest.y - mc.y;
          const dist = Math.hypot(dx, dy);
          const step = mc.speed * dt;
          if (mc._movingToIdx !== mc._patrolIdx) {
            mc._movingToIdx = mc._patrolIdx;
            const dir = botAi.vectorToDir(dx, dy);
            if (dir >= 0) {
              frame.moveVec.push({
                m_objId: mc.id,
                m_x: safeInt16(dest.x),
                m_y: safeInt16(dest.y),
                m_speed: safeInt16(mc.speed),
                m_direction: dir,
                m_moveType: 3,
              });
            }
          }
          if (dist <= step) {
            mc.x = dest.x;
            mc.y = dest.y;
            mc._patrolIdx = (mc._patrolIdx + 1) % mc._patrolPts.length;
            mc._movingToIdx = -1;
          } else {
            mc.x += (dx / dist) * step;
            mc.y += (dy / dist) * step;
          }
        }
        if (now < mc.nextHealAt) continue;
        mc.nextHealAt = now + mc.healIntervalMs;
        let healedAny = false;
        for (const t of this.tanks.values()) {
          if (t.dead || t.camp !== mc.camp || t.hp >= t.maxHp) continue;
          if (Math.hypot(t.x - mc.x, t.y - mc.y) <= mc.healRadius) {
            const amt = Math.round(mc.healFlat + t.maxHp * mc.healRatio);
            this.applyHeal(mc, t, amt, frame);
            healedAny = true;
          }
        }
        if (healedAny) {
          frame.skillVec.push({
            m_nCasterId: mc.id,
            m_nTargetId: 0,
            m_nSkillId: mc.healSkillId,
            m_StartX: safeInt16(mc.x),
            m_StartY: safeInt16(mc.y),
            m_x: safeInt16(mc.x),
            m_y: safeInt16(mc.y),
            m_isReady: 0,
            m_nCount: 1,
          });
        }
      }
    }

    // 5. Map 20 / 36: Cow / Minecart Escort routes (m_moveType:3 tweens + buffs 50313/50315 + clean portal reset)
    if (hz.type === 'escort') {
      for (const ec of this.hazardState.mapEscorts) {
        if (ec.dead) {
          if (ec.respawnAt > 0 && now >= ec.respawnAt) {
            ec.dead = false;
            ec.respawnAt = 0;
            ec.hp = ec.maxHp;
            ec.x = ec.spawnX;
            ec.y = ec.spawnY;
            ec.routeIdx = 1;
            ec.movingToIdx = -1;
            ec.lastSpd = 0;
            this.broadcast('SceneMessage.NotifyAddObject', {
              m_nSceneId: this.sceneId,
              m_objVec: this._toObjInfo(ec),
            });
          }
          continue;
        }
        if (!ec._herderSet) ec._herderSet = new Set();
        const nearbyFriends = [];
        let enemies = 0;
        for (const t of this.tanks.values()) {
          if (t.dead || t.disappeared || t.stealthed) continue;
          if (Math.hypot(t.x - ec.x, t.y - ec.y) <= ec.herdRadius) {
            if (t.camp === ec.camp) nearbyFriends.push(t);
            else enemies++;
          }
        }
        const curIds = new Set(nearbyFriends.map((t) => t.id));
        for (const prevId of Array.from(ec._herderSet)) {
          if (!curIds.has(prevId)) {
            const pt = this.tanks.get(prevId);
            if (pt && ec.herderBuffId) skillEngine.removeBuffByTemplate(this, pt, ec.herderBuffId, frame);
            ec._herderSet.delete(prevId);
          }
        }
        for (const ft of nearbyFriends) {
          if (!ec._herderSet.has(ft.id)) {
            if (ec.herderBuffId) skillEngine.applyBuff(this, ft, ec.herderBuffId, ec.id, -1);
            ec._herderSet.add(ft.id);
          }
        }

        const moving = nearbyFriends.length > enemies && ec.routeIdx < ec.route.length;
        const spd = moving ? ec.baseSpeed + Math.max(0, nearbyFriends.length - 1) * ec.extraHerderSpeed : 0;
        if (moving && ec.movingBuffId && !skillEngine.hasBuffTemplate(ec, ec.movingBuffId)) {
          skillEngine.applyBuff(this, ec, ec.movingBuffId, ec.id, -1);
        } else if (!moving && ec.movingBuffId && skillEngine.hasBuffTemplate(ec, ec.movingBuffId)) {
          skillEngine.removeBuffByTemplate(this, ec, ec.movingBuffId, frame);
        }

        if (spd !== (ec.lastSpd || 0)) {
          ec.lastSpd = spd;
          ec.movingToIdx = -1;
          if (spd === 0) {
            this.broadcast('MovementMessage.NotifyStopMove', {
              m_sceneId: this.sceneId,
              m_oid: ec.id,
              m_x: safeInt16(ec.x),
              m_y: safeInt16(ec.y),
            });
          }
        }

        if (moving) {
          const dest = ec.route[ec.routeIdx];
          const dx = dest.x - ec.x;
          const dy = dest.y - ec.y;
          const dist = Math.hypot(dx, dy);
          const step = spd * dt;
          if (ec.movingToIdx !== ec.routeIdx) {
            ec.movingToIdx = ec.routeIdx;
            const dir = botAi.vectorToDir(dx, dy);
            if (dir >= 0) {
              frame.moveVec.push({
                m_objId: ec.id,
                m_x: safeInt16(dest.x),
                m_y: safeInt16(dest.y),
                m_speed: safeInt16(spd),
                m_direction: dir,
                m_moveType: 3,
              });
            }
          }
          if (dist <= step) {
            ec.x = dest.x;
            ec.y = dest.y;
            ec.routeIdx++;
            ec.movingToIdx = -1;
          } else {
            ec.x += (dx / dist) * step;
            ec.y += (dy / dist) * step;
          }
          if (ec.routeIdx >= ec.route.length) {
            if (ec.camp === 1) this.redKills += ec.scoreOnArrival;
            else if (ec.camp === 2) this.blueKills += ec.scoreOnArrival;
            this.broadcastKillScore();
            ec.x = ec.spawnX;
            ec.y = ec.spawnY;
            ec.routeIdx = 1;
            ec.movingToIdx = -1;
            ec.lastSpd = 0;
            this.broadcast('MovementMessage.NotifyTownPortal', {
              m_sceneId: this.sceneId,
              m_oid: ec.id,
              m_x: safeInt16(ec.x),
              m_y: safeInt16(ec.y),
            });
            if (this.mode === 'alive' && (this.redKills >= this.killTarget || this.blueKills >= this.killTarget)) {
              this.finishBattle(this.redKills >= this.blueKills ? 1 : 2, 1);
              return;
            }
          }
        }
      }
    }

    // 6. Map 40 Death City: 2 Random Walkable Steam Vents per 20s cycle + Area Buffs (death_city.py:43-78)
    if (hz.type === 'death_city' && this.hazardState.vents) {
      const v = this.hazardState.vents;
      const cfg = v.cfg;
      if (!Array.isArray(v.activeVents)) v.activeVents = [];
      if (now >= v.nextAt) {
        v.nextAt = now + Number(cfg.intervalMs || 20000);
        const chosen = [];
        for (let vi = 0; vi < 2; vi++) {
          let pt = null;
          for (let tries = 0; tries < 24; tries++) {
            const rx = 144 + Math.floor(Math.random() * Math.max(120, this.map.width - 288));
            const ry = 144 + Math.floor(Math.random() * Math.max(120, this.map.height - 288));
            if (this.canTankStand(rx, ry) && chosen.every((c) => Math.hypot(rx - c.x, ry - c.y) >= 240)) {
              pt = { x: rx, y: ry };
              break;
            }
          }
          if (!pt) pt = this._findClearSpawnNear(Math.round(this.map.width * (vi === 0 ? 0.4 : 0.6)), Math.round(this.map.height * 0.5), vi);
          chosen.push(pt);
          const warnEnd = now + Number(cfg.warnMs || 2000);
          const ventEnd = warnEnd + Number(cfg.durationMs || 5000);
          this.spawnSceneItem(Number(cfg.warnTemplate || 10301001), pt.x, pt.y, {
            isZoneMarker: true,
            expireAt: warnEnd,
          });
          v.activeVents.push({
            x: pt.x,
            y: pt.y,
            burstAt: warnEnd,
            endAt: ventEnd,
            lastTickAt: warnEnd,
            active: false,
          });
        }
      }
      const rad = Number(cfg.radius || 120);
      for (let vi = v.activeVents.length - 1; vi >= 0; vi--) {
        const vent = v.activeVents[vi];
        if (now >= vent.endAt) {
          v.activeVents.splice(vi, 1);
          continue;
        }
        if (now < vent.burstAt) continue;
        if (!vent.active) {
          vent.active = true;
          vent.lastTickAt = now;
          this.spawnSceneItem(Number(cfg.activeTemplate || 10301002), vent.x, vent.y, {
            isZoneMarker: true,
            expireAt: vent.endAt,
          });
          for (const t of this.tanks.values()) {
            if (t.dead || t.disappeared) continue;
            if (Math.hypot(t.x - vent.x, t.y - vent.y) <= rad) {
              this.applyDamage(null, t, Number(cfg.burstDamage || 50), { skillId: cfg.activeTemplate, harmType: 4, frame });
              if (cfg.stunBuffId && !t.dead && !t.ccImmune && !t.unstoppable) {
                skillEngine.applyBuff(this, t, Number(cfg.stunBuffId), 0, 1000);
              }
            }
          }
        } else if (now - vent.lastTickAt >= Number(cfg.tickMs || 500)) {
          vent.lastTickAt = now;
          for (const t of this.tanks.values()) {
            if (t.dead || t.disappeared) continue;
            if (Math.hypot(t.x - vent.x, t.y - vent.y) <= rad) {
              this.applyDamage(null, t, Number(cfg.tickDamage || 25), { skillId: cfg.activeTemplate, harmType: 4, frame });
            }
          }
        }
      }
      // Vent area indicator buffs 10301006 / 10301007
      for (const t of this.tanks.values()) {
        if (t.dead || t.disappeared) continue;
        const inHot = v.activeVents.some((vt) => vt.active && Math.hypot(t.x - vt.x, t.y - vt.y) <= rad);
        for (const ab of [10301006, 10301007]) {
          if (inHot) skillEngine.applyBuff(this, t, ab, t.id, 600);
          else if (skillEngine.hasBuffTemplate(t, ab)) skillEngine.removeBuffByTemplate(this, t, ab, frame);
        }
      }
    }
  }

  _checkPveDefeat(now = Date.now()) {
    if (this.mode !== 'kill_ai' || this.ended) return;
    let hasHuman = false;
    for (const t of this.tanks.values()) {
      if (t.camp === 1) {
        if (!t.isBot) hasHuman = true;
        if (!t.dead || t.lifeCount > 0) {
          this.pveDefeatDeadline = 0;
          return;
        }
      }
    }
    if (hasHuman && this.pveBuyLifeGraceMs > 0) {
      if (!this.pveDefeatDeadline) {
        this.pveDefeatDeadline = now + this.pveBuyLifeGraceMs;
        return;
      }
      if (now < this.pveDefeatDeadline) return;
    }
    this.broadcastBulletin('Tất cả chiến xa đã bị hạ! Thất bại Phụ Bản!', '#ff5555', 1);
    this.finishBattle(2, 1);
  }

  // Authentic Base Mode periodic BaseRobot lane waves (base_mode.py:11-85)
  _tickBaseRobots(now) {
    if (this.mode !== 'home') return;
    if (!this.baseRobotNextWaveAt) {
      this.baseRobotNextWaveAt = (this.startTimeMs || now) + 30000;
      return;
    }
    if (now < this.baseRobotNextWaveAt) return;
    this.baseRobotNextWaveAt = now + 45000;

    for (const camp of [1, 2]) {
      // Cap 2 alive lane robots per camp so performance stays crisp
      let aliveRobots = 0;
      for (const ai of this.aiNpcs.values()) {
        if (!ai.dead && ai.isBaseRobot && ai.camp === camp) aliveRobots++;
      }
      if (aliveRobots >= 2) continue;
      const spawns = camp === 1 ? this.map.spawnPoints.camp1 : this.map.spawnPoints.camp2;
      const basePt = (spawns && spawns[0]) || { x: camp === 1 ? 260 : this.map.width - 260, y: Math.round(this.map.height / 2) };
      const pt = this._findClearSpawnNear(basePt.x, basePt.y, camp + aliveRobots);
      const objId = (AI_NPC_MASK | this.nextAiNpcSeq++) >>> 0;
      const robot = {
        id: objId,
        templateId: camp === 1 ? 2100 : 2101,
        name: 'Robot Siêu Cấp',
        camp,
        isAiNpc: true,
        isBaseRobot: true,
        x: pt.x,
        y: pt.y,
        dir: camp === 1 ? 3 : 7,
        hp: 2598,
        maxHp: 2598,
        shield: 0,
        attack: 731,
        effectiveAttack: 731,
        effectiveArmor: 191,
        effectiveEgArmor: 191,
        armorK: 300,
        speed: 90,
        width: 72,
        height: 72,
        fireIntervalMs: 2400,
        fireRange: 560,
        skillId: 1000165,
        harmType: 1,
        dead: false,
        ownerId: 0,
        buffs: new Map(),
        nextMoveAt: now + 400,
        nextFireAt: now + 1200,
      };
      this.aiNpcs.set(objId, robot);
      this.broadcast('SceneMessage.NotifyAddObject', {
        m_nSceneId: this.sceneId,
        m_objVec: this._toObjInfo(robot),
      });
    }
  }

  // ==========================================================================
  // Main 20Hz Simulation Loop
  // ==========================================================================
  tick() {
    if (!this.started || this.ended) return;
    try {
      this._tickCore();
    } catch (err) {
      if (!this._tickErrorLogged) {
        this._tickErrorLogged = true;
        console.error(`[BattleSession ${this.sceneId}] tick() error:`, err && err.stack ? err.stack : err);
      }
    }
  }

  _tickCore() {
    if (!this.started || this.ended) return;
    const now = Date.now();
    const dt = this.tickMs / 1000;
    const frame = this._newFrame();

    // 1. Respawns (non-death modes — Happy FFA picks strictly from verified walkable ffaRespawns!)
    const ffaRespawns = this.mode === 'happy' ? this._getWalkableFfaSpawns() : null;
    for (const t of this.tanks.values()) {
      if (t.dead && t.respawnAt > 0 && now >= t.respawnAt) {
        t.dead = false;
        t.respawnAt = 0;
        t.hp = t.maxHp;
        t.mp = t.baseStats && t.baseStats.mpRecover < 0 ? 0 : t.maxMp;
        t.shield = 0;
        t.mapShieldHits = 0;
        let clear;
        if (ffaRespawns && ffaRespawns.length > 0) {
          const startIdx = (t.id + t.deaths) % ffaRespawns.length;
          for (let attempt = 0; attempt < ffaRespawns.length; attempt++) {
            const rp = ffaRespawns[(startIdx + attempt) % ffaRespawns.length];
            const cand = this._findClearSpawnNear(rp.x, rp.y, t.deaths + attempt, t.id);
            if (this.canTankStand(cand.x, cand.y, NaN, NaN, t.id)) {
              clear = cand;
              break;
            }
          }
          if (!clear) clear = ffaRespawns[startIdx];
        } else {
          const pveCp = this.mode === 'kill_ai' && t.camp === 1 ? pveEngine.pickPveRespawnPoint(this) : null;
          const rpList = t.camp === 1 ? this.map.respawnPoints.camp1 : this.map.respawnPoints.camp2;
          const rp = pveCp || rpList[t.id % rpList.length] || { x: t.spawnX, y: t.spawnY };
          clear = this._findClearSpawnNear(rp.x, rp.y, t.deaths, t.id);
        }
        t.x = clear.x;
        t.y = clear.y;
        t.motion = null;
        t.throwEndAt = 0;
        this._applyLevelRingAndHalo(t, { silent: true });
        this.broadcast('TankMessage.NotifyAddTank', { m_selfData: this._toTankInfo(t) });
        skillEngine.applyTankPassives(this, t);
        this._applySpawnProgressionBuffs(t);
        skillEngine.applyRespawnShield(this, t, 2000);
      }
    }

    // Check PVE buy-life defeat deadline
    if (this.mode === 'kill_ai' && this.pveDefeatDeadline > 0 && now >= this.pveDefeatDeadline) {
      this._checkPveDefeat(now);
      if (this.ended) return;
    }

    // 2. Passive HP/MP regen (once per second; Base mode has stronger spawn fountain regen, no-MP tanks stay at 0!)
    if (now - this._lastRegenAt >= 1000) {
      this._lastRegenAt = now;
      const fountainR = this.mode === 'home' ? 210 : 180;
      const fountainPct = this.mode === 'home' ? 0.1 : 0.08;
      for (const t of this.tanks.values()) {
        if (t.dead) continue;
        const nearSpawn = Math.hypot(t.x - t.spawnX, t.y - t.spawnY) <= fountainR;
        const hpRegen = ((t.baseStats && t.baseStats.hpRecover) || 8) + (nearSpawn ? Math.round(t.maxHp * fountainPct) : 0);
        if (t.hp < t.maxHp && hpRegen > 0) {
          t.hp = Math.min(t.maxHp, t.hp + hpRegen);
          frame.hpVec.push({ m_objId: t.id, m_objHp: Math.round(t.hp) });
        }
        const mpRegen = t.maxMp > 0 && t.baseStats ? Number(t.baseStats.mpRecover || 0) : 0;
        if (t.maxMp > 0 && t.mp < t.maxMp && mpRegen > 0) {
          t.mp = Math.min(t.maxMp, t.mp + mpRegen);
          frame.mpVec.push({ m_objId: t.id, m_objMp: Math.round(t.mp) });
        }
      }
    }

    // 3. Base Mode periodic robot waves (battle EXP comes from kills/structures/robots/pickups in Base Mode)
    this._tickBaseRobots(now);

    // 4. Buff ticks, slot-swap expiry (1579), multi-charge recharge, special tank resources, pending volleys, & zones
    skillEngine.tickBuffs(this, now, frame);
    skillEngine.tickSlotSwaps(this, now);
    skillEngine.tickSkillCharges(this, now);
    skillEngine.tickTankResources(this, now, frame);
    skillEngine.tickPendingShots(this, now, frame);
    skillEngine.tickZones(this, now, frame);
    skillEngine.tickChannels(this, now, frame);

    // 4b. Disconnected human AI takeover after disconnect grace (still reconnectable within reconnectGraceMs)
    if (this.disconnectAiTakeoverMs >= 0) {
      for (const h of this.humans.values()) {
        if (!h.connected && !h.voluntaryExit && h.disconnectedAt > 0 && now - h.disconnectedAt >= this.disconnectAiTakeoverMs) {
          const tank = this.tanks.get(h.accountOid);
          if (tank && !tank.isBot) {
            tank.isBot = true;
            this.broadcastBulletin(`${tank.name} mất kết nối — AI tạm thời điều khiển thay.`, '#ffd700', 1);
          }
        }
      }
    }

    // 5. Bot AI, Summons/PVE AI NPCs, and Base Towers (paused during Death round intermission/countdown freeze)
    if (!this.roundTransitioning && !(this.roundFreezeUntil > 0 && now < this.roundFreezeUntil)) {
      botAi.tickTankBots(this, now, frame);
      botAi.tickAiNpcs(this, now, frame);
      botAi.tickTowers(this, now, frame);
    }

    // 6. Bullet physics & collision
    skillEngine.tickBullets(this, now, dt, frame);

    // 7. Map Interactables (Portals, Airdrops, SceneItems, Repair Boxes)
    this._tickPortals(now);
    this._tickAirdropsAndItems(now, frame);

    // 8. Mode ticks (Occupy, Escort, World Boss, Guild Boss, Death Shrink Zone, PVE Waves & Zones, Map Hazards)
    this._tickOccupy(now);
    this._tickEscort(now, dt, frame);
    this._tickWorldBoss(now, frame);
    this._tickGuildBoss(now, frame);
    this._tickDeathShrinkZone(now, frame);
    this._tickPveWaves(now);
    this._tickPveZones(now, frame);
    this._tickMapHazards(now, dt, frame);

    // 9. Surrender vote timeout
    for (const [camp, vote] of this.surrenderVotes.entries()) {
      if (vote.active && now >= vote.endAtMs) {
        vote.active = false;
        this.broadcast(
          'SceneMessage.NotifySurrenderVotationCoolTime',
          { m_nTime: Math.ceil(vote.nextAllowedAt / 1000) },
          (h) => !h.isObserver && h.camp === camp
        );
      }
    }

    // 10. Flush batched SyncSceneData + SyncHpChange
    this.flushFrame(frame);

    // 11. Periodic scoreboard sync (every 3s)
    if (now - this._lastStatSyncAt >= 3000) {
      this._lastStatSyncAt = now;
      this.broadcastStats();
    }

    // 12. Match timer expiry check
    if (!this.ended && this.durationSec > 0) {
      const elapsedSec = (now - this.startTimeMs) / 1000;
      const limitSec = this.durationSec + this.overtimeSec;
      if (elapsedSec >= limitSec) {
        this._handleTimeOver();
      }
    }
  }

  _handleTimeOver() {
    if (this.ended) return;
    if (this.mode === 'alive') {
      if (this.redKills === this.blueKills && !this.overtime) {
        this.overtime = true;
        this.overtimeSec = 30;
        this.broadcast('SceneMessage.NotifyOverTimeStart', { m_overTime: 30 });
        return;
      }
      if (this.redKills === this.blueKills) {
        this.finishBattle(0, 4);
      } else {
        this.finishBattle(this.redKills > this.blueKills ? 1 : 2, 1);
      }
    } else if (this.mode === 'occupy') {
      if (this.aScore === this.bScore && !this.overtime) {
        this.overtime = true;
        this.overtimeSec = 30;
        this.broadcast('SceneMessage.NotifyOverTimeStart', { m_overTime: 30 });
        return;
      }
      if (this.aScore === this.bScore) this.finishBattle(0, 4);
      else this.finishBattle(this.aScore > this.bScore ? 1 : 2, 1);
    } else if (this.mode === 'escort') {
      const c1 = this.bombCarts.find((c) => c.camp === 1);
      const c2 = this.bombCarts.find((c) => c.camp === 2);
      const p1 = this._cartProgress(c1);
      const p2 = this._cartProgress(c2);
      if (Math.abs(p1 - p2) < 0.001 && !this.overtime) {
        this.overtime = true;
        this.overtimeSec = 30;
        this.broadcast('SceneMessage.NotifyOverTimeStart', { m_overTime: 30 });
        return;
      }
      if (Math.abs(p1 - p2) < 0.001) this.finishBattle(0, 4);
      else this.finishBattle(p1 > p2 ? 1 : 2, 1);
    } else if (this.mode === 'home') {
      let hp1 = 0;
      let hp2 = 0;
      for (const npc of this.staticNpcs.values()) {
        if (npc.isBase && !npc.dead) {
          if (npc.camp === 1) hp1 += npc.hp;
          else if (npc.camp === 2) hp2 += npc.hp;
        }
      }
      if (hp1 === hp2) this.finishBattle(0, 4);
      else this.finishBattle(hp1 > hp2 ? 1 : 2, 1);
    } else if (this.mode === 'death') {
      if (this.aWins === this.bWins) this.finishBattle(0, 4);
      else this.finishBattle(this.aWins > this.bWins ? 1 : 2, 1);
    } else if (this.mode === 'world_boss') {
      this._syncWorldBossProgress(false);
      this.finishBattle(1, 1);
    } else if (this.mode === 'guild_boss') {
      this._syncGuildBossProgress(false);
      this.finishBattle(1, 1);
    } else if (this.mode === 'kill_ai') {
      this.finishBattle(2, 1);
    } else if (this.mode === 'happy') {
      let bestCamp = 1;
      let bestScore = -1;
      for (const t of this.tanks.values()) {
        const sc = this.happyScores.get(t.id) || 0;
        if (sc > bestScore) {
          bestScore = sc;
          bestCamp = t.camp;
        }
      }
      this.finishBattle(bestCamp, 1);
    } else {
      this.finishBattle(1, 1);
    }
  }

  // ==========================================================================
  // Scoreboard & Battle End Settlement
  // ==========================================================================
  _buildStatVec() {
    return Array.from(this.tanks.values()).map((t) => ({
      m_acctOid: t.accountOid,
      m_iStatData: [
        t.deaths,
        t.kills,
        this.mode === 'happy'
          ? Math.round(this.happyScores.get(t.id) || 0)
          : Math.round(t.score + t.kills * 100 + t.assists * 50 + Math.floor(t.harm / 15)) * 1000,
        t.assists,
        0,
        0,
        Math.round(t.harm),
        Math.round(t.buildingHarm || 0),
      ],
      m_battlelevel: clamp(t.battleLevel, 1, 20),
    }));
  }

  broadcastStats() {
    this.broadcast('SceneMessage.NotifySceneStat', { m_statVec: this._buildStatVec() });
  }

  broadcastKillScore() {
    if (this.mode === 'alive' || this.mode === 'home' || this.mode === 'escort') {
      this.broadcast('SceneMessage.NotifyCampKillNum', {
        m_nRedKill: this.redKills,
        m_nBlueKill: this.blueKills,
      });
    }
  }

  finishBattle(winCamp = 1, winType = 1) {
    if (this.ended) return;
    this.winCamp = winCamp;
    this.winType = winType;
    if (this.mode === 'world_boss' && this.worldBoss && !this.worldBoss._remoteDefeated) {
      this._syncWorldBossProgress(this.worldBoss.hp <= 0);
    }
    if (this.mode === 'guild_boss' && this.guildBoss && !this.guildBoss._remoteDefeated) {
      this._syncGuildBossProgress(this.guildBoss.hp <= 0);
    }
    // Mark any human who is still disconnected at battle end as escaped for settlement
    for (const h of this.humans.values()) {
      if (!h.connected) {
        const tk = this.tanks.get(h.accountOid);
        if (tk) tk.escaped = true;
      }
    }
    this.stop();

    this.endedAtSec = nowSec();
    const durationSec = Math.max(1, Math.floor((Date.now() - (this.startTimeMs || this.createdAtMs)) / 1000));
    const allTanks = Array.from(this.tanks.values());

    const pickTop = (list, scoreFn) => {
      let best = null;
      let bestVal = 0;
      for (const t of list) {
        const v = scoreFn(t);
        if (v > bestVal) {
          bestVal = v;
          best = t;
        }
      }
      return best ? best.accountOid : 0;
    };

    let topKiller = pickTop(allTanks, (t) => t.kills);
    const topAssister = pickTop(allTanks, (t) => t.assists);
    const topKda = pickTop(allTanks, (t) => (t.kills + t.assists) / Math.max(1, t.deaths));
    const topDestroyer = pickTop(allTanks, (t) => t.destroyedNpcs * 1000 + (t.buildingHarm || 0) + t.harm);
    const victoryMvp = pickTop(
      allTanks.filter((t) => t.camp === winCamp),
      (t) => t.kills * 120 + t.assists * 60 + t.harm * 0.05 + 1
    );
    const defeatMvp = pickTop(
      allTanks.filter((t) => t.camp !== winCamp),
      (t) => t.kills * 120 + t.assists * 60 + t.harm * 0.05 + 1
    );

    const tankVec = [];
    const escapeVec = [];
    const summaryPlayers = [];
    const happyRankById = new Map();
    if (this.mode === 'happy') {
      const sortedHappy = allTanks
        .slice()
        .sort(
          (a, b) =>
            (this.happyScores.get(b.id) || 0) - (this.happyScores.get(a.id) || 0) ||
            b.kills - a.kills ||
            b.harm - a.harm
        );
      sortedHappy.forEach((t, idx) => happyRankById.set(t.id, idx + 1));
      if (sortedHappy.length > 0) {
        topKiller = sortedHappy[0].accountOid;
      }
    }
    let bestPveTotalGrade = 0;
    const isRanked = this.roomType === 9;
    const camp1PveCount = Math.max(1, allTanks.filter((x) => x.camp === 1).length);

    for (const t of allTanks) {
      const isWin =
        this.mode === 'happy'
          ? happyRankById.get(t.id) === 1
          : winType !== 4 && winCamp !== 0 && t.camp === winCamp;
      const totalScore = Math.round(t.score + t.kills * 100 + t.assists * 50 + Math.floor(t.harm / 15));
      const expGain = Math.round((isWin ? 480 : 240) + t.kills * 35 + t.assists * 15);
      const goldGain = Math.round((isWin ? 900 : 450) + t.kills * 60 + t.assists * 25);
      const tankExpGain = Math.round((isWin ? 320 : 160) + t.kills * 25);
      const eloDelta = !isRanked || winType === 4 ? 0 : isWin ? 25 : -15;
      const newElo = isRanked ? Math.max(800, t.oldElo + eloDelta) : t.oldElo;
      const newSectionId =
        isRanked && this.gameData && typeof this.gameData.getPvpSectionForElo === 'function'
          ? Number((this.gameData.getPvpSectionForElo(newElo) || {}).sectionId || t.eloSectionId || 11)
          : t.eloSectionId || 11;

      let honorsMask = 0;
      if (t.accountOid === topKiller) honorsMask |= 1;
      if (t.accountOid === topAssister) honorsMask |= 2;
      if (t.accountOid === topKda) honorsMask |= 4;
      if (t.accountOid === topDestroyer) honorsMask |= 8;

      // Authentic PVE evaluation grading (pve_result_atlas.gd SCORE=[3,7]: 0=loss, 3=C..7=SSS; co-op scaled per player!)
      let pveHarmGrade = 0;
      let pveDeadGrade = 0;
      let pveTimeGrade = 0;
      let pveTotalGrade = 0;
      let pveBoosterGrade = 0;
      if (isWin) {
        const soloCfg =
          this.gameData && typeof this.gameData.getSoloPve === 'function'
            ? this.gameData.getSoloPve(this.map.baseMapId || this.mapId)
            : null;
        const rawExpectedHarm = Math.max(1500, this.pveExpectedDamage || 1950);
        const expectedHarm = Math.max(1000, Math.round(rawExpectedHarm / camp1PveCount));
        const harmPct = (t.harm * 100) / expectedHarm;
        pveHarmGrade = harmPct >= 95 ? 7 : harmPct >= 75 ? 6 : harmPct >= 55 ? 5 : harmPct >= 35 ? 4 : 3;

        const d1 = soloCfg && soloCfg.dead1 > 0 ? soloCfg.dead1 : 1;
        const d2 = soloCfg && soloCfg.dead2 > 0 ? soloCfg.dead2 : 2;
        pveDeadGrade = t.deaths === 0 ? 7 : t.deaths <= d1 ? 5 : t.deaths <= d2 ? 4 : 3;

        const t1 = soloCfg && soloCfg.time1 > 0 ? soloCfg.time1 : 180;
        const t2 = soloCfg && soloCfg.time2 > 0 ? soloCfg.time2 : 300;
        pveTimeGrade =
          durationSec <= t1 ? 7 : durationSec <= t2 ? 6 : durationSec <= 480 ? 5 : durationSec <= 720 ? 4 : 3;

        pveTotalGrade = clamp(Math.floor((pveHarmGrade + pveDeadGrade + pveTimeGrade) / 3), 3, 7);
        pveBoosterGrade = t.hasHelper ? 7 : 5;
      }

      // Roll real PVE map drops (check exact mapId first for Hard Mode drops, then fallback to baseMapId!)
      const rolledDrops = [];
      const itemVec = [];
      if (
        isWin &&
        !t.isBot &&
        (this.mode === 'kill_ai' || this.mode === 'guild_boss') &&
        this.gameData &&
        typeof this.gameData.getMapDrops === 'function' &&
        typeof this.gameData.rollDrop === 'function'
      ) {
        try {
          let dropList = this.gameData.getMapDrops(this.mapId);
          if ((!Array.isArray(dropList) || dropList.length === 0) && this.map.baseMapId && this.map.baseMapId !== this.mapId) {
            dropList = this.gameData.getMapDrops(this.map.baseMapId);
          }
          if (Array.isArray(dropList) && dropList.length > 0) {
            const seenDropIds = new Set();
            for (const entry of dropList.slice(0, 4)) {
              const dropId = Number((entry && (entry.dropId || entry.id)) || entry) || 0;
              if (dropId <= 0) continue;
              let items = this.gameData.rollDrop(dropId) || [];
              if (items.length === 0 && typeof this.gameData.getItem === 'function' && this.gameData.getItem(dropId)) {
                items = [{ itemId: dropId, count: 1, bind: 1 }];
              }
              for (const it of items) {
                const tid = Number(it && (it.itemId || it.id) || 0);
                const cnt = Math.max(1, Number(it && it.count || 1));
                if (tid > 0 && !seenDropIds.has(tid)) {
                  seenDropIds.add(tid);
                  rolledDrops.push({ itemId: tid, count: cnt });
                  itemVec.push({
                    nTemplateId: tid,
                    iCount: cnt,
                    bBind: it.bind ? 1 : 0,
                    iLifeTime: 0,
                  });
                }
              }
            }
          }
        } catch (_) {}
      }

      // Full 21-int m_iStatData matching pk_rules.py, score_board.gd, pve_result.gd, & happy_result.gd (all divide statData[2] by 1000!)
      const statScore = this.mode === 'happy' ? Math.round(this.happyScores.get(t.id) || 0) : totalScore * 1000;
      const statData21 = [
        t.deaths,                       // 0: deaths
        t.kills,                        // 1: kills
        statScore,                      // 2: score (Happy FFA uses raw happyScore; happy_result.gd divides by 1000!)
        t.assists,                      // 3: assists
        0,                              // 4
        0,                              // 5
        Math.round(t.harm),             // 6: harm
        Math.round(t.buildingHarm || 0),// 7: structure/building harm
        0,                              // 8
        0,                              // 9
        expGain,                        // 10: expGain
        goldGain,                       // 11: goldGain
        0,                              // 12
        Math.round(t.damageTaken),      // 13: damageTaken
        Math.round(t.heal),             // 14: heal
        0, 0, 0, 0, 0, 0,               // 15..20
      ];

      const settleInfo = {
        m_charOid: t.accountOid,
        m_tankTpltId: t.tankId,
        m_iStatData: statData21,
        m_iTeamMerit: isWin ? 15 : 5,
        m_iOldElo: safeInt16(t.oldElo),
        m_iNewElo: safeInt16(newElo),
        m_iTankGains: isWin ? 25 : 10,
        m_iNewTankGains: 100 + (isWin ? 25 : 10),
        m_bAward: 1,
        m_isWin: isWin ? 1 : 0,
        m_iRobotType: t.isBot ? 1 : 0,
        m_eloSectionId: newSectionId,
        m_battleLevel: clamp(t.battleLevel, 1, 20),
        m_roomCount: allTanks.length,
        m_camp: t.camp,
        m_expVec: [{ m_type: 0, m_value: expGain }],
        m_coinVec: [{ m_type: 0, m_value: goldGain }],
        m_tankExpVec: [{ m_type: 0, m_value: tankExpGain }],
        m_itemVec: itemVec,
        m_evalPve: {
          m_iTotalEval: pveTotalGrade,
          m_iHarmEval: pveHarmGrade,
          m_iDeadEval: pveDeadGrade,
          m_iTimeEval: pveTimeGrade,
          m_iBoosterEval: pveBoosterGrade,
        },
      };

      if (t.escaped) escapeVec.push(settleInfo);
      else tankVec.push(settleInfo);
      if (!t.isBot && pveTotalGrade > bestPveTotalGrade) bestPveTotalGrade = pveTotalGrade;

      summaryPlayers.push({
        accountOid: t.accountOid,
        name: t.name,
        charUuid: t.charUuid,
        isBot: t.isBot && !this.humans.has(t.accountOid),
        camp: t.camp,
        isWin,
        tankId: t.tankId,
        kills: t.kills,
        deaths: t.deaths,
        assists: t.assists,
        harm: Math.round(t.harm),
        buildingHarm: Math.round(t.buildingHarm || 0),
        worldBossHarm: Math.round(t.worldBossHarm || 0),
        guildBossHarm: Math.round(t.guildBossHarm || 0),
        damageTaken: Math.round(t.damageTaken),
        heal: Math.round(t.heal),
        score: totalScore,
        happyScore: this.mode === 'happy' ? this.happyScores.get(t.id) || 0 : 0,
        rank: this.mode === 'happy' ? happyRankById.get(t.id) || 1 : 0,
        pveTotalGrade,
        honors: honorsMask,
        escaped: Boolean(t.escaped),
        expGain,
        goldGain,
        tankExpGain,
        eloDelta,
        drops: rolledDrops,
      });
    }

    this.broadcast('SceneMessage.NotifyBattleEnd', {
      m_nSceneId: this.sceneId,
      m_nMapId: this.mapId,
      m_battleTime: durationSec,
      m_roomType: this.roomType,
      m_winCamp: winCamp,
      m_winType: winType,
      m_rebLifeCount: 10,
      m_buleLifeCount: 10,
      m_tankVec: tankVec,
      m_escapeVec: escapeVec,
      m_svrExpRate: 1.0,
      m_tokengoldRate: 1.0,
      m_bpvpActOpen: 0,
      m_nItemDropRate: 100,
      m_nKiller: topKiller,
      m_nAssister: topAssister,
      m_nKDA: topKda,
      m_nDestroyer: topDestroyer,
      m_nVictoryMvp: victoryMvp,
      m_nDefeatMvp: defeatMvp,
      m_sceneUuid: `scene-${this.sceneId}`,
    });

    if (this.onBattleEnd) {
      try {
        const summary = {
          sceneId: this.sceneId,
          roomId: this.roomId,
          mapId: this.mapId,
          roomType: this.roomType,
          mode: this.mode,
          winCamp,
          winType,
          durationSec,
          startedAt: this.startedAtSec || nowSec() - durationSec,
          endedAt: this.endedAtSec,
          pveTotalGrade: bestPveTotalGrade,
          players: summaryPlayers,
        };
        if (this.mode === 'world_boss' && this.worldBoss) {
          summary.worldBoss = {
            bossHp: Math.max(0, Math.round(this.worldBoss.hp)),
            bossMaxHp: Math.round(this.worldBoss.maxHp),
            bossDead: this.worldBoss.hp <= 0,
            totalDamage: Math.round(this.worldBoss.totalDamage),
            lastHitOid: this.worldBoss.lastHitOid || 0,
          };
        }
        if (this.mode === 'guild_boss' && this.guildBoss) {
          summary.guildBoss = {
            bossId: this.guildBoss.bossId,
            bossHp: Math.max(0, Math.round(this.guildBoss.hp)),
            bossMaxHp: Math.round(this.guildBoss.maxHp),
            bossDead: this.guildBoss.hp <= 0,
            totalDamage: Math.round(this.guildBoss.totalDamage),
          };
        }
        if (this.cosmicFloor > 0) {
          summary.cosmicFloor = this.cosmicFloor;
        }
        if (this.territorySlot > 0) {
          summary.territorySlot = this.territorySlot;
        }
        this.onBattleEnd(summary);
      } catch (err) {
        console.error('[BATTLE] onBattleEnd callback error:', err);
      }
    }
  }
}

module.exports = {
  BattleSession,
  STATIC_NPC_MASK,
  SCENE_ITEM_MASK,
  AI_NPC_MASK,
  resolveMapLayout,
  VIP_POINT_THRESHOLDS,
  computeVipLevelFromPoints,
  resolveAccountVipLevel,
  resolveAccountMilitaryStar,
};
