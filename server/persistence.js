'use strict';

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const DEFAULT_ACCOUNTS_PATH = path.join(__dirname, 'data', 'accounts.json');
const ASSET_DIR = path.join(__dirname, 'public', 'godot', 'a');

const STARTER_TANK_IDS = [
  10000001, // Iron Man
  10000003, // Panda (Po)
  10000019, // Gundam (Phi Duc)
  10000002, // Groot
  10000008, // Spider Man
  10000029,
  10000031,
  10000035,
  10000044,
  10000051,
  10000055,
  10000061,
];

// Canonical supported custom Tank Halo item template IDs (bag container 9, type 55).
// Default Lv6+ ring (7003002 -> buff 15001) is represented on the wire as m_haloId = 0.
const DEFAULT_MASTER_HALO_ID = 7003002;
const SUPPORTED_HALO_IDS = [
  5500002, // Vòng Sáng Xanh Lam (15002)
  5500003, // Vòng Sáng Xanh Lá (15003)
  5500004, // Vòng Sáng Vô Địch (15004)
  5500005, // Vòng Sáng Tím (15005)
  5500006, // Vòng Sáng Đỏ (15006)
  5500007, // Vòng Sáng Vàng (15007)
  5500008, // Vòng Ánh Sáng (15008)
];
const SUPPORTED_HALO_SET = new Set(SUPPORTED_HALO_IDS);

// ELO section thresholds matching server/public/godot/a/l/bxh.json
const ELO_SECTIONS = [
  [1, 1000],
  [2, 1050],
  [3, 1100],
  [4, 1150],
  [5, 1200],
  [6, 1250],
  [7, 1300],
  [8, 1350],
  [9, 1400],
  [10, 1450],
  [11, 1500],
  [12, 1550],
  [13, 1600],
  [14, 1650],
  [15, 1700],
  [16, 1750],
  [17, 1800],
  [18, 2200],
];

// Default PVE cities matching client_godot/ui/pve_hall_atlas.gd
const DEFAULT_PVE_CITIES = [
  { id: 10100, mapId: 201, heroMapId: 0, preId: 0 },
  { id: 10200, mapId: 204, heroMapId: 0, preId: 10100 },
  { id: 10300, mapId: 205, heroMapId: 0, preId: 10200 },
  { id: 10400, mapId: 203, heroMapId: 0, preId: 10300 },
  { id: 10500, mapId: 206, heroMapId: 0, preId: 10400 },
  { id: 20100, mapId: 211, heroMapId: 5211, preId: 10500 },
  { id: 20200, mapId: 212, heroMapId: 5212, preId: 20100 },
  { id: 20300, mapId: 213, heroMapId: 5213, preId: 20200 },
  { id: 20400, mapId: 401, heroMapId: 5401, preId: 20300 },
  { id: 20500, mapId: 402, heroMapId: 5402, preId: 20400 },
  { id: 20600, mapId: 403, heroMapId: 5403, preId: 20500 },
  { id: 30100, mapId: 404, heroMapId: 5404, preId: 20600 },
  { id: 30200, mapId: 405, heroMapId: 5405, preId: 30100 },
  { id: 30300, mapId: 406, heroMapId: 5406, preId: 30200 },
  { id: 30400, mapId: 301, heroMapId: 5301, preId: 30300 },
  { id: 30500, mapId: 302, heroMapId: 5302, preId: 30400 },
  { id: 30600, mapId: 303, heroMapId: 5303, preId: 30500 },
  { id: 30701, mapId: 13101, heroMapId: 14101, preId: 0 },
  { id: 40100, mapId: 701, heroMapId: 5701, preId: 30600 },
  { id: 40200, mapId: 702, heroMapId: 5702, preId: 40100 },
  { id: 40300, mapId: 703, heroMapId: 5703, preId: 40200 },
  { id: 40400, mapId: 304, heroMapId: 5304, preId: 40300 },
  { id: 40500, mapId: 305, heroMapId: 5305, preId: 40400 },
  { id: 40600, mapId: 306, heroMapId: 5306, preId: 40500 },
  { id: 40701, mapId: 23101, heroMapId: 24101, preId: 0 },
  { id: 50100, mapId: 501, heroMapId: 5501, preId: 40600 },
  { id: 50200, mapId: 502, heroMapId: 5502, preId: 50100 },
  { id: 50300, mapId: 503, heroMapId: 5503, preId: 50200 },
  { id: 50400, mapId: 504, heroMapId: 5504, preId: 50300 },
  { id: 50500, mapId: 505, heroMapId: 5505, preId: 50400 },
  { id: 50600, mapId: 506, heroMapId: 5506, preId: 50500 },
  { id: 50701, mapId: 33101, heroMapId: 34101, preId: 0 },
  { id: 60100, mapId: 601, heroMapId: 5601, preId: 50600 },
  { id: 60200, mapId: 602, heroMapId: 5602, preId: 60100 },
  { id: 60300, mapId: 603, heroMapId: 5603, preId: 60200 },
  { id: 60400, mapId: 30101, heroMapId: 31101, preId: 60300 },
  { id: 60500, mapId: 30102, heroMapId: 31102, preId: 60400 },
  { id: 60600, mapId: 30103, heroMapId: 31103, preId: 60500 },
  { id: 70100, mapId: 31201, heroMapId: 32201, preId: 60600 },
  { id: 70200, mapId: 31202, heroMapId: 32202, preId: 70100 },
  { id: 70300, mapId: 31203, heroMapId: 32203, preId: 70200 },
  { id: 70400, mapId: 31301, heroMapId: 32301, preId: 70300 },
  { id: 70500, mapId: 31302, heroMapId: 32302, preId: 70400 },
  { id: 70600, mapId: 31303, heroMapId: 32303, preId: 70500 },
  { id: 80100, mapId: 31401, heroMapId: 32401, preId: 70600 },
  { id: 80200, mapId: 31402, heroMapId: 32402, preId: 80100 },
  { id: 80300, mapId: 31403, heroMapId: 32403, preId: 80200 },
  { id: 80400, mapId: 31501, heroMapId: 32501, preId: 80300 },
  { id: 80500, mapId: 31502, heroMapId: 32502, preId: 80400 },
  { id: 80600, mapId: 31503, heroMapId: 32503, preId: 80500 },
  { id: 90100, mapId: 31601, heroMapId: 32601, preId: 80600 },
  { id: 90200, mapId: 31602, heroMapId: 32602, preId: 90100 },
];

// Classic NPC challengers so Challenge Arena always has populated rivals (real Lv.5 garage exteriors)
const CHALLENGE_NPCS = [
  { rank: 1, oid: 90001, uuid: 'npc-arena-1', name: 'Thần Tank IronMan', avatar: 2801001, item: 4440004, level: 25, up_level: 8, grade: 8, tank_level: 10, tank_id: 10000001, external: 123, seq_win: 12, win: 88, lose: 9, atk: 12500 },
  { rank: 2, oid: 90002, uuid: 'npc-arena-2', name: 'Gundam Hủy Diệt', avatar: 2801002, item: 4440004, level: 22, up_level: 7, grade: 7, tank_level: 9, tank_id: 10000019, external: 105, seq_win: 9, win: 74, lose: 15, atk: 10500 },
  { rank: 3, oid: 90003, uuid: 'npc-arena-3', name: 'Độc Cô Cầu Bại', avatar: 2801001, item: 4440004, level: 20, up_level: 6, grade: 6, tank_level: 8, tank_id: 10000051, external: 365, seq_win: 6, win: 61, lose: 18, atk: 8800 },
  { rank: 4, oid: 90004, uuid: 'npc-arena-4', name: 'Panda Thần Chưởng', avatar: 2801002, item: 4440004, level: 18, up_level: 5, grade: 5, tank_level: 7, tank_id: 10000003, external: 115, seq_win: 4, win: 52, lose: 20, atk: 7200 },
  { rank: 5, oid: 90005, uuid: 'npc-arena-5', name: 'Người Nhện Bóng Đêm', avatar: 2801001, item: 4440004, level: 15, up_level: 4, grade: 4, tank_level: 6, tank_id: 10000008, external: 145, seq_win: 3, win: 40, lose: 22, atk: 5800 },
  { rank: 6, oid: 90006, uuid: 'npc-arena-6', name: 'Chiến Thần Groot', avatar: 2801002, item: 4440004, level: 12, up_level: 3, grade: 3, tank_level: 5, tank_id: 10000002, external: 485, seq_win: 2, win: 30, lose: 20, atk: 4500 },
  { rank: 7, oid: 90007, uuid: 'npc-arena-7', name: 'Xạ Thủ Huyền Thoại', avatar: 2801001, item: 4440004, level: 10, up_level: 2, grade: 2, tank_level: 5, tank_id: 10000061, external: 436, seq_win: 1, win: 22, lose: 18, atk: 3400 },
  { rank: 8, oid: 90008, uuid: 'npc-arena-8', name: 'Tân Binh Đấu Trường', avatar: 2801002, item: 4440004, level: 6, up_level: 1, grade: 1, tank_level: 4, tank_id: 10000029, external: 135, seq_win: 0, win: 10, lose: 12, atk: 2100 },
];

const LOVE_RINGS = [
  { tier: 1, name: 'Nhẫn Bạc', currency: 'silver', curName: 'Bạc', price: 50000 },
  { tier: 2, name: 'Nhẫn Vàng', currency: 'cash', curName: 'Xu Khóa', price: 2000 },
  { tier: 3, name: 'Nhẫn Kim Cương', currency: 'cashgold', curName: 'Xu', price: 500 },
];

const GUILD_SKILL_SLOTS = [4, 5, 6, 7, 8];
const WORLD_BOSS_MAX_HP = 10000000;
const WORLD_BOSS_DURATION_MS = 1800000;
const WORLD_BOSS_INTERMISSION_MS = 60000;
const TUTORIAL_MAP_IDS = new Set([82, 101, 102, 103, 150, 151, 152, 153, 166, 167, 168, 175]);
const BONFIRE_STAGE_THRESHOLDS = [2400, 7200, 12000, 16800];
const RANDOM_QUEST_STARTERS = { 34001: 3, 35001: 3, 37001: 2, 39001: 3, 40001: 1 };
const DAILY_QUEST_FALLBACKS = [
  [1001, 20],
  [1002, 1],
  [1003, 1],
  [1004, 1],
  [1007, 3],
  [1008, 1],
];
const MASTER_GRADUATION_GIFTS = {
  // tier 0: <4500 amity, tier 1: <7000 amity, tier 2: >=7000 amity
  prentice: [2006103, 2006104, 2006105],
  master: [2006100, 2006101, 2006102],
};

const EXPEDITION_HOURS = [24, 24, 72];
const EXPEDITION_REWARDS = {
  1: [8000005, 1000, 3000],
  2: [8000005, 1000, 3000],
  3: [8000005, 1000, 3000],
  4: [2004603, 1, 3],
  5: [2004603, 1, 3],
  6: [2004604, 1, 3],
  7: [4050013, 4, 8],
  8: [4050013, 4, 8],
  9: [2004602, 1, 2],
};

const DEFAULT_GUILD_BOSSES = [
  {
    id: 1,
    tier: 1,
    map: 40101,
    name: 'Boss Quân Đoàn I - Hắc Thiết Giáp',
    desc: 'Quái vật hộ vệ tầng 1 của Quân Đoàn',
    maxHp: 300000,
    needA: [1, 1],
    needB: [0, 0],
    base: 990031101,
    rand: 990031102,
    attack: 800,
    avatar: 'gb_boss_01',
  },
  {
    id: 2,
    tier: 2,
    map: 40102,
    name: 'Boss Quân Đoàn II - Hỏa Ngục Long',
    desc: 'Quái vật hộ vệ tầng 2 của Quân Đoàn',
    maxHp: 600000,
    needA: [3, 2],
    needB: [0, 0],
    base: 990031103,
    rand: 990031104,
    attack: 1200,
    avatar: 'gb_boss_02',
  },
  {
    id: 3,
    tier: 3,
    map: 40103,
    name: 'Boss Quân Đoàn III - Hủy Diệt Vương',
    desc: 'Thủ lĩnh tối thượng của Quân Đoàn',
    maxHp: 1200000,
    needA: [5, 3],
    needB: [0, 0],
    base: 990031105,
    rand: 990031106,
    attack: 1800,
    avatar: 'gb_boss_03',
  },
];

// Matches client_godot/ui/master_task_atlas.gd CONDS & AWARDS
const MASTER_PRENTICE_CONDS = [
  { id: 1, need: 5, amity: 150, masterAward: 100, prenticeAward: 101 },
  { id: 2, need: 20, amity: 30, masterAward: 200, prenticeAward: 201 },
  { id: 3, need: 3, amity: 100, masterAward: 300, prenticeAward: 301 },
  { id: 4, need: 10, amity: 20, masterAward: 400, prenticeAward: 401 },
  { id: 5, need: 150, amity: 100, masterAward: 500, prenticeAward: 501 },
  { id: 6, need: 8, amity: 500, masterAward: 0, prenticeAward: 0 },
  { id: 7, need: 10, amity: 400, masterAward: 0, prenticeAward: 0 },
  { id: 8, need: 12, amity: 300, masterAward: 0, prenticeAward: 0 },
  { id: 9, need: 14, amity: 200, masterAward: 0, prenticeAward: 0 },
  { id: 10, need: 16, amity: 100, masterAward: 0, prenticeAward: 0 },
  { id: 11, need: 1, amity: 500, masterAward: 0, prenticeAward: 0 },
  { id: 12, need: 1, amity: 200, masterAward: 0, prenticeAward: 0 },
  { id: 13, need: 200, amity: 1000, masterAward: 0, prenticeAward: 0 },
  { id: 14, need: 1, amity: 1000, masterAward: 0, prenticeAward: 0 },
  { id: 15, need: 1, amity: 500, masterAward: 0, prenticeAward: 0 },
];

const MASTER_PRENTICE_AWARDS = {
  100: { silver: 200, exp: 1000, thew: 5, items: [[4020004, 1], [3700003, 2]] },
  101: { silver: 40, exp: 2500, thew: 0, items: [[4020002, 5], [3700003, 2]] },
  200: { silver: 200, exp: 1000, thew: 5, items: [[4020004, 1], [3700003, 2]] },
  201: { silver: 40, exp: 2500, thew: 0, items: [[4020002, 5], [3700003, 2]] },
  300: { silver: 250, exp: 1250, thew: 5, items: [[3000051, 20], [3000001, 10]] },
  301: { silver: 50, exp: 3125, thew: 0, items: [[3000051, 20], [3000001, 10]] },
  400: { silver: 250, exp: 1250, thew: 5, items: [[3000051, 10], [3000001, 5]] },
  401: { silver: 50, exp: 3125, thew: 0, items: [[3000051, 10], [3000001, 5]] },
  500: { silver: 300, exp: 1500, thew: 0, items: [[4020004, 1], [3000051, 10], [3000001, 10]] },
  501: { silver: 60, exp: 3750, thew: 0, items: [[4020002, 10], [3000051, 20], [3000001, 20]] },
};

function nowSec() {
  return Math.floor(Date.now() / 1000);
}

function todayKey() {
  // VN UTC+7 calendar day
  const d = new Date(Date.now() + 7 * 3600 * 1000);
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}`;
}

function vnDateParts() {
  const d = new Date(Date.now() + 7 * 3600 * 1000);
  return { year: d.getUTCFullYear(), month: d.getUTCMonth() + 1, day: d.getUTCDate() };
}

function vnMidnightSec(now = nowSec()) {
  const VN = 25200;
  return Math.floor((now + VN) / 86400) * 86400 - VN;
}

function randToken(bytes = 24) {
  return crypto.randomBytes(bytes).toString('base64url');
}

function hashPassword(password, salt) {
  const s = salt || crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(String(password || ''), s, 32).toString('hex');
  return { salt: s, hash };
}

function verifyPassword(password, salt, expectedHash) {
  if (!expectedHash || !salt) return false;
  try {
    const actual = crypto.scryptSync(String(password || ''), salt, 32);
    const expected = Buffer.from(expectedHash, 'hex');
    if (actual.length !== expected.length) return false;
    return crypto.timingSafeEqual(actual, expected);
  } catch (_) {
    return false;
  }
}

// VIP point thresholds matching server/public/godot/a/l/index.json ("vip")
const VIP_THRESHOLDS = [
  10, 250, 500, 2000, 7000, 15000, 40000, 70000, 100000, 150000, 200000, 300000,
];

function computeVipLevel(vipPoints) {
  const pts = Math.max(0, Number(vipPoints) || 0);
  let lv = 0;
  for (let i = 0; i < VIP_THRESHOLDS.length; i++) {
    if (pts >= VIP_THRESHOLDS[i]) lv = i + 1;
  }
  return lv;
}

function computeEloSection(elo) {
  const val = Number(elo) || 1000;
  let sec = 1;
  for (const [id, minElo] of ELO_SECTIONS) {
    if (val >= minElo) sec = id;
  }
  return sec;
}

function loadStaticCatalogs() {
  const readJson = (rel) => {
    try {
      const full = path.join(ASSET_DIR, rel);
      if (fs.existsSync(full)) return JSON.parse(fs.readFileSync(full, 'utf8'));
    } catch (_) {}
    return {};
  };
  return {
    assetIndex: readJson('index.json'),
    lobbyIndex: readJson('l/index.json'),
    garage: readJson('l/garage.json'),
    garagex: readJson('l/garagex.json'),
    bag: readJson('l/bag.json'),
    crystal: readJson('l/crystal.json'),
    quest: readJson('l/quest.json'),
  };
}

class PersistenceStore {
  constructor(options = {}) {
    this.filePath = options.filePath || process.env.ACCOUNTS_FILE || DEFAULT_ACCOUNTS_PATH;
    this.backupPath = this.filePath.replace(/\.json$/i, '') + '.backup.json';
    this.gameData = options.gameData || null;
    this.staticCatalogs = loadStaticCatalogs();

    this.nextAccountId = 10001;
    this.nextItemSeq = 1;
    this.nextGuildId = 101;
    this.nextTeamId = 1001;
    this.nextPmId = 1;
    this.nextLoveReqId = 1;
    this.nextWeddingId = 1;
    this.nextForumPostId = 1;
    this.nextForumCommentId = 1;
    this.nextForumNoticeId = 1;
    this.nextRedEnvelopeId = 1;

    this.accountsByUser = new Map(); // lower(username) -> account
    this.accountsById = new Map();   // accountOid -> account
    this.accountsByUuid = new Map(); // charUuid -> account

    // Global persistent state
    this.guilds = new Map(); // guildId -> guildObj
    this.guildBossFeed = []; // { boss, guild, time }
    this.sandboxAllTanks = false; // Host Control Panel sandbox toggle (new accounts start with all 96 tanks)
    this.worldBoss = this._createFreshWorldBoss(1);
    this.pveRecords = {}; // mapId -> { passTime, useSec, players: [{ oid, uuid, name }] }
    this.rouletteLogs = { '1': [], '3': [], '13': [] };
    this.bonfire = { totalCount: 1500, completedCount: 1, stageThresholds: BONFIRE_STAGE_THRESHOLDS.slice() };
    this.privateMessages = []; // { id, from, to, text, paramVec?, at, readByTo }
    this.love = {
      couples: [],
      invites: [],
      proposals: [],
      rings: {},
      blocks: {},
      weddings: [],
      blesses: {},
    };
    this.forum = {
      posts: [],
      comments: {},
      follows: {},
      notices: {},
      images: {}, // id -> { mime, b64, w, h }
    };
    this.redEnvelopes = {
      envelopes: [],
      grants: {},
      daily: {},
    };
    this.territories = {}; // slot ("1".."15") -> { slot, guildId, guildName, score, updatedAt }
    this.league = {
      enrolled: {},      // sessionId ("1") -> [teamId, ...]
      claimedAwards: {}, // charUuid -> [awardId, ...]
    };
    this.hallTheme = 'native';

    // Auth / Session tokens
    this.authTokens = new Map();     // authToken -> { accountId, expiresAt }
    this.resumeTokens = new Map();   // resumeToken -> { accountId, expiresAt }
    this.httpSessions = new Map();   // bb_session cookie -> { accountId, expiresAt }
    this.gateSessions = new Map();   // u32 sessionKey -> { accountId, expiresAt }

    this._saveTimer = null;
    this._dirty = false;
    this._saveSeq = 0;
    this._load();
  }

  setGameData(gameData) {
    this.gameData = gameData;
    let migrated = false;
    for (const acc of this.accountsById.values()) {
      if (this._migrateAccount(acc)) migrated = true;
    }
    if (migrated) this.scheduleSave();
  }

  computeVipLevel(vipPoints) {
    const pts = Math.max(0, Number(vipPoints) || 0);
    const vipTable = this.staticCatalogs && this.staticCatalogs.lobbyIndex && Array.isArray(this.staticCatalogs.lobbyIndex.vip)
      ? this.staticCatalogs.lobbyIndex.vip
      : null;
    if (vipTable && vipTable.length > 0) {
      let lv = 0;
      for (let i = 0; i < vipTable.length; i++) {
        const need = Number(Array.isArray(vipTable[i]) ? vipTable[i][0] : vipTable[i]) || 0;
        if (pts >= need) lv = i + 1;
      }
      return Math.min(12, lv);
    }
    return computeVipLevel(pts);
  }

  computeTankSkinFrameType(account, tankId) {
    const tid = Number(tankId) || 0;
    if (!account || tid <= 0) return 0;
    const bag6 = this.getBag(account, 6);
    if (!bag6 || bag6.length === 0) return 0;
    const held = new Set();
    for (const it of bag6) {
      if (it && Number(it.m_count || 0) > 0) {
        held.add(Number(it.m_templateId));
      }
    }
    if (held.size === 0) return 0;

    // Exact match to client_godot/ui/garage.gd:872-898 (skin_flags / skin_active)
    // and battle_hud.gd:1811-1813 (0=none, 1=Purple >=2 grades, 2=Orange >=3 grades incl. SSS grade=5)
    const skinsMap = (this.staticCatalogs && this.staticCatalogs.garagex && this.staticCatalogs.garagex.skins) || {};
    const rows = []
      .concat(Array.isArray(skinsMap[String(tid)]) ? skinsMap[String(tid)] : [])
      .concat(Array.isArray(skinsMap['0']) ? skinsMap['0'] : []);
    const flags = [0, 0, 0, 0]; // index 0..3 -> grades 2..5 (A, S, SS, SSS)
    const seenItems = new Set();
    for (const row of rows) {
      if (!Array.isArray(row) || row.length < 2) continue;
      const itemId = Number(row[0]) || 0;
      const gradeIdx = Number(row[1]) - 2;
      if (itemId > 0) seenItems.add(itemId);
      if (held.has(itemId) && gradeIdx >= 0 && gradeIdx < 4) {
        flags[gradeIdx] = 1;
      }
    }
    // Always union gameData.getTankSkins so newly added shop skins (e.g. Tứ Linh SSS) count even when garagex has partial rows
    if (this.gameData && typeof this.gameData.getTankSkins === 'function') {
      const gdSkins = this.gameData.getTankSkins(tid) || [];
      for (const s of gdSkins) {
        const itemId = Number(s.itemId || s.templateId || 0);
        if (!itemId || seenItems.has(itemId)) continue;
        seenItems.add(itemId);
        const gradeIdx = Number(s.quality || s.grade || 0) - 2;
        if (held.has(itemId) && gradeIdx >= 0 && gradeIdx < 4) {
          flags[gradeIdx] = 1;
        }
      }
    }
    const distinctCount = flags[0] + flags[1] + flags[2] + flags[3];
    if (distinctCount >= 3 && flags[3] === 1) return 2; // Orange (SSS + >=3 grades)
    if (distinctCount >= 2) return 1; // Purple (>=2 grades)
    return 0;
  }

  syncTankSkinFrameTypes(account, onlyTankId = 0) {
    const changed = [];
    if (!account || !Array.isArray(account.tanks)) return changed;
    const filterTid = Number(onlyTankId) || 0;
    for (const t of account.tanks) {
      if (!t) continue;
      if (filterTid > 0 && Number(t.m_tpltId) !== filterTid) continue;
      const nextFrame = this.computeTankSkinFrameType(account, t.m_tpltId);
      if (Number(t.m_skinFrameType || 0) !== nextFrame) {
        t.m_skinFrameType = nextFrame;
        changed.push(t);
      }
    }
    return changed;
  }

  _migrateAccount(acc) {
    if (!acc || typeof acc !== 'object') return false;
    let changed = false;

    // 1. Relocate misplaced bag items to their authoritative container (never drop items!)
    const bagKeys = ['2', '3', '4', '5', '6', '7', '9', '10'];
    const validKeySet = new Set(bagKeys);
    const toMove = [];
    for (const key of bagKeys) {
      const list = Array.isArray(acc.bags && acc.bags[key]) ? acc.bags[key] : [];
      const curCont = Number(key);
      for (let i = list.length - 1; i >= 0; i--) {
        const it = list[i];
        if (!it || !Number(it.m_templateId)) continue;
        const targetCont = this.resolveItemContainer(it.m_templateId, curCont);
        const targetKey = String(targetCont);
        if (targetCont !== curCont && validKeySet.has(targetKey)) {
          list.splice(i, 1);
          toMove.push({ item: it, targetCont, targetKey });
          changed = true;
        }
      }
    }
    for (const mv of toMove) {
      const destList = this.getBag(acc, mv.targetCont);
      const it = mv.item;
      const tid = Number(it.m_templateId);
      const life = Number(it.m_lifeTime || 0);
      const flag = Number(it.m_extFlag || 0);
      const canStack = [2, 3, 10].includes(mv.targetCont) && life === 0;
      const existing = canStack
        ? destList.find((x) => Number(x.m_templateId) === tid && Number(x.m_lifeTime || 0) === 0 && Number(x.m_extFlag || 0) === flag)
        : null;
      if (existing) {
        existing.m_count = Number(existing.m_count || 1) + Math.max(1, Number(it.m_count || 1));
      } else {
        const used = new Set(destList.map((x) => Number(x.m_slotNo)));
        let slotNo = 0;
        while (used.has(slotNo)) slotNo++;
        it.m_slotNo = slotNo;
        destList.push(it);
      }
    }

    // 2. Re-index colliding or invalid m_slotNo across every container
    for (const key of bagKeys) {
      const list = Array.isArray(acc.bags && acc.bags[key]) ? acc.bags[key] : [];
      const seenSlots = new Set();
      let hasCollision = false;
      for (const it of list) {
        const sn = Number(it && it.m_slotNo);
        if (!Number.isInteger(sn) || sn < 0 || seenSlots.has(sn)) {
          hasCollision = true;
          break;
        }
        seenSlots.add(sn);
      }
      if (hasCollision) {
        list.sort((a, b) => (Number(a.m_slotNo) || 0) - (Number(b.m_slotNo) || 0) || (Number(a.m_templateId) || 0) - (Number(b.m_templateId) || 0));
        list.forEach((it, idx) => {
          it.m_slotNo = idx;
        });
        changed = true;
      }
    }

    // 2b. Remove orphaned stub/ghost tank 10000116 if no longer in gameData
    if (Array.isArray(acc.tanks) && this.gameData && typeof this.gameData.getTank === 'function') {
      const beforeLen = acc.tanks.length;
      acc.tanks = acc.tanks.filter((t) => !(t && Number(t.m_tpltId) === 10000116 && !this.gameData.getTank(10000116)));
      if (acc.tanks.length !== beforeLen) {
        changed = true;
        if (acc.tankStats && Object.prototype.hasOwnProperty.call(acc.tankStats, '10000116')) {
          delete acc.tankStats['10000116'];
        }
        if (acc.tanks.length === 0) {
          acc.tanks.push(this._makeTankEntry(acc.accountId, 10000001, true));
        }
      }
    }

    // 3. Ensure at least one active tank (m_extFlag & 2)
    if (Array.isArray(acc.tanks) && acc.tanks.length > 0) {
      const hasActive = acc.tanks.some((t) => t && (Number(t.m_extFlag || 0) & 2) !== 0);
      if (!hasActive) {
        acc.tanks[0].m_extFlag = (Number(acc.tanks[0].m_extFlag || 0) | 2);
        changed = true;
      }
    }

    // 4. Recompute accurate m_skinFrameType (0/1/2) for every owned tank
    if (this.syncTankSkinFrameTypes(acc).length > 0) {
      changed = true;
    }

    // 5. Sanitize Tank Halo state (m_haloId) and deduplicate / grant supported halos in container 9
    if (Array.isArray(acc.tanks)) {
      for (const t of acc.tanks) {
        if (!t) continue;
        const rawHalo = Number(t.m_haloId || 0);
        const isPermTank = Number(t.m_contType || 0) === 0;
        const validHalo =
          isPermTank && rawHalo > 0 && rawHalo !== DEFAULT_MASTER_HALO_ID && SUPPORTED_HALO_SET.has(rawHalo)
            ? rawHalo
            : 0;
        if (t.m_haloId !== validHalo) {
          t.m_haloId = validHalo;
          changed = true;
        }
      }
    }

    const bag9 = this.getBag(acc, 9);
    const byTid9 = new Map();
    let dedup9 = false;
    for (const it of bag9) {
      if (!it) {
        dedup9 = true;
        continue;
      }
      const tid = Number(it.m_templateId || 0);
      if (tid <= 0) {
        dedup9 = true;
        continue;
      }
      if (Number(it.m_count || 0) < 1) {
        it.m_count = 1;
        changed = true;
      }
      const prev = byTid9.get(tid);
      if (!prev) {
        byTid9.set(tid, it);
      } else {
        dedup9 = true;
        const prevPerm = Number(prev.m_lifeTime || 0) === 0 && (Number(prev.m_extFlag || 0) & 4) === 0;
        const curPerm = Number(it.m_lifeTime || 0) === 0 && (Number(it.m_extFlag || 0) & 4) === 0;
        if (!prevPerm && (curPerm || Number(it.m_lifeTime || 0) > Number(prev.m_lifeTime || 0))) {
          byTid9.set(tid, it);
        }
      }
    }
    if (dedup9) {
      const cleaned9 = Array.from(byTid9.values());
      cleaned9.forEach((it, idx) => {
        it.m_slotNo = idx;
      });
      acc.bags['9'] = cleaned9;
      changed = true;
    }

    // One-time idempotent halo entitlement migration so existing accounts receive all 7 supported halos
    if (Number(acc.haloEntitlementVersion || 0) < 1) {
      const granted = this.grantSupportedHalos(acc, { schedule: false });
      acc.haloEntitlementVersion = 1;
      if (granted.addedHalos > 0 || granted.upgradedHalos > 0) changed = true;
      else changed = true;
    }

    return changed;
  }

  _createFreshWorldBoss(roundId = 1) {
    const now = Date.now();
    return {
      roundId,
      startMs: now,
      endMs: now + WORLD_BOSS_DURATION_MS,
      hp: WORLD_BOSS_MAX_HP,
      maxHp: WORLD_BOSS_MAX_HP,
      closedMs: null,
      nextMs: null,
      revision: 0,
      lastHitOid: 0,
      scores: {}, // oid -> { oid, uuid, name, damage, attained }
      rewardedOids: [],
    };
  }

  _getTankExternal(tankId, level = 5) {
    const tid = Number(tankId) || 10000001;
    if (this.gameData && typeof this.gameData.getTank === 'function') {
      const t = this.gameData.getTank(tid);
      if (t && Number(t.defaultExternal || t.externalId || t.defaultExternalId || t.m_externalId) > 0) {
        return Number(t.defaultExternal || t.externalId || t.defaultExternalId || t.m_externalId);
      }
    }
    const levels = this.staticCatalogs.garage.levels;
    if (levels && levels[String(tid)] && levels[String(tid)][String(level)]) {
      const row = levels[String(tid)][String(level)];
      if (Array.isArray(row) && Number(row[10]) > 0) return Number(row[10]);
    }
    const tanksMap = this.staticCatalogs.assetIndex.tanks || {};
    return Number(tanksMap[String(tid)] || 123);
  }

  _loadFromPath(targetPath) {
    if (!fs.existsSync(targetPath)) return false;
    const raw = fs.readFileSync(targetPath, 'utf8');
    if (!raw.trim()) return false;
    const doc = JSON.parse(raw);
    if (!doc || typeof doc !== 'object') return false;

    if (Number(doc.nextAccountId) > this.nextAccountId) this.nextAccountId = Number(doc.nextAccountId);
    if (Number(doc.nextItemSeq) > this.nextItemSeq) this.nextItemSeq = Number(doc.nextItemSeq);
    if (Number(doc.nextGuildId) > this.nextGuildId) this.nextGuildId = Number(doc.nextGuildId);
    if (Number(doc.nextTeamId) > this.nextTeamId) this.nextTeamId = Number(doc.nextTeamId);
    if (Number(doc.nextPmId) > this.nextPmId) this.nextPmId = Number(doc.nextPmId);
    if (Number(doc.nextLoveReqId) > this.nextLoveReqId) this.nextLoveReqId = Number(doc.nextLoveReqId);
    if (Number(doc.nextWeddingId) > this.nextWeddingId) this.nextWeddingId = Number(doc.nextWeddingId);
    if (Number(doc.nextForumPostId) > this.nextForumPostId) this.nextForumPostId = Number(doc.nextForumPostId);
    if (Number(doc.nextForumCommentId) > this.nextForumCommentId) this.nextForumCommentId = Number(doc.nextForumCommentId);
    if (Number(doc.nextForumNoticeId) > this.nextForumNoticeId) this.nextForumNoticeId = Number(doc.nextForumNoticeId);
    if (Number(doc.nextRedEnvelopeId) > this.nextRedEnvelopeId) this.nextRedEnvelopeId = Number(doc.nextRedEnvelopeId);

    const list = Array.isArray(doc.accounts) ? doc.accounts : [];
    let migratedAny = false;
    for (const acc of list) {
      if (!acc || !acc.username || !acc.accountId) continue;
      this._normalizeAccount(acc);
      if (this._migrateAccount(acc)) migratedAny = true;
      this._indexAccount(acc);
      if (acc.accountId >= this.nextAccountId) {
        this.nextAccountId = acc.accountId + 1;
      }
    }
    if (this._deduplicateChallengeRanks()) {
      migratedAny = true;
    }
    // Repair any legacy persisted challengeArena.ranks NPC external IDs to real Lv.5 garage exteriors
    if (doc.challengeArena && Array.isArray(doc.challengeArena.ranks)) {
      const npcByOid = new Map(CHALLENGE_NPCS.map((n) => [Number(n.oid), n]));
      for (const row of doc.challengeArena.ranks) {
        if (!row) continue;
        const canon = npcByOid.get(Number(row.oid));
        if (canon && Number(row.external) !== canon.external) {
          row.external = canon.external;
          row.tank_id = canon.tank_id;
          migratedAny = true;
        }
      }
    }
    if (migratedAny) {
      this._dirty = true;
    }
    const nowMs = Date.now();
    if (doc.resumeTokens && typeof doc.resumeTokens === 'object') {
      for (const [tok, info] of Object.entries(doc.resumeTokens)) {
        if (info && info.accountId && (!info.expiresAt || info.expiresAt > nowMs)) {
          this.resumeTokens.set(tok, info);
        }
      }
    }
    if (doc.httpSessions && typeof doc.httpSessions === 'object') {
      for (const [tok, info] of Object.entries(doc.httpSessions)) {
        if (info && info.accountId && (!info.expiresAt || info.expiresAt > nowMs)) {
          this.httpSessions.set(tok, info);
        }
      }
    }
    if (Array.isArray(doc.guilds)) {
      for (const g of doc.guilds) {
        if (g && g.id) {
          this._normalizeGuild(g);
          this.guilds.set(Number(g.id), g);
          if (Number(g.id) >= this.nextGuildId) this.nextGuildId = Number(g.id) + 1;
          for (const t of g.teams || []) {
            if (Number(t.id) >= this.nextTeamId) this.nextTeamId = Number(t.id) + 1;
          }
        }
      }
    }
    if (Array.isArray(doc.guildBossFeed)) {
      this.guildBossFeed = doc.guildBossFeed.slice(-20);
    }
    if (typeof doc.sandboxAllTanks === 'boolean') {
      this.sandboxAllTanks = doc.sandboxAllTanks;
    }
    if (doc.worldBoss && typeof doc.worldBoss === 'object') {
      this.worldBoss = Object.assign(this._createFreshWorldBoss(1), doc.worldBoss);
    }
    if (doc.pveRecords && typeof doc.pveRecords === 'object') {
      this.pveRecords = doc.pveRecords;
    }
    if (doc.rouletteLogs && typeof doc.rouletteLogs === 'object') {
      this.rouletteLogs = Object.assign({ '1': [], '3': [], '13': [] }, doc.rouletteLogs);
    }
    if (doc.bonfire && typeof doc.bonfire === 'object') {
      this.bonfire = Object.assign({ totalCount: 1500, completedCount: 1, stageThresholds: BONFIRE_STAGE_THRESHOLDS.slice() }, doc.bonfire);
      if (!Array.isArray(this.bonfire.stageThresholds) || this.bonfire.stageThresholds.length !== 4) {
        this.bonfire.stageThresholds = BONFIRE_STAGE_THRESHOLDS.slice();
      }
    }
    if (Array.isArray(doc.privateMessages)) {
      this.privateMessages = doc.privateMessages;
    }
    if (doc.love && typeof doc.love === 'object') {
      this.love = Object.assign(this.love, doc.love);
    }
    if (doc.forum && typeof doc.forum === 'object') {
      this.forum = Object.assign(this.forum, doc.forum);
    }
    if (doc.redEnvelopes && typeof doc.redEnvelopes === 'object') {
      this.redEnvelopes = Object.assign({ envelopes: [], grants: {}, daily: {} }, doc.redEnvelopes);
      if (!this.redEnvelopes.daily || typeof this.redEnvelopes.daily !== 'object') {
        this.redEnvelopes.daily = {};
      }
    }
    if (doc.territories && typeof doc.territories === 'object') {
      this.territories = Object.assign({}, doc.territories);
    }
    if (doc.league && typeof doc.league === 'object') {
      this.league = {
        enrolled: doc.league.enrolled && typeof doc.league.enrolled === 'object' ? doc.league.enrolled : {},
        claimedAwards: doc.league.claimedAwards && typeof doc.league.claimedAwards === 'object' ? doc.league.claimedAwards : {},
      };
    }
    if (typeof doc.hallTheme === 'string' && /^[a-z0-9_]{1,24}$/.test(doc.hallTheme)) {
      this.hallTheme = doc.hallTheme;
    }
    return true;
  }

  _load() {
    try {
      if (this._loadFromPath(this.filePath)) {
        if (this._dirty) this.scheduleSave();
        console.log(`[PERSIST] Loaded ${this.accountsById.size} account(s), ${this.guilds.size} guild(s) from ${this.filePath}`);
        return;
      }
    } catch (err) {
      console.error(`[PERSIST] Failed to load ${this.filePath}: ${err.message}`);
      try {
        if (fs.existsSync(this.filePath)) {
          fs.copyFileSync(this.filePath, `${this.filePath}.corrupt.${Date.now()}`);
        }
      } catch (_) {}
      // Attempt automatic recovery from rotating backup
      try {
        if (this.backupPath && this._loadFromPath(this.backupPath)) {
          if (this._dirty) this.scheduleSave();
          console.warn(`[PERSIST] Recovered ${this.accountsById.size} account(s) from rotating backup ${this.backupPath}`);
          return;
        }
      } catch (bErr) {
        console.error(`[PERSIST] Backup recovery failed: ${bErr.message}`);
      }
    }
  }

  _normalizeGuild(g) {
    g.id = Number(g.id);
    g.name = String(g.name || `Guild${g.id}`);
    g.level = Math.max(1, Number(g.level) || 1);
    g.coin = Math.max(0, Number(g.coin) || 0);
    g.leaderOid = Number(g.leaderOid || 0);
    g.viceOid = Number(g.viceOid || 0);
    g.created = Number(g.created || nowSec());
    g.settings = Number(g.settings || 0);
    g.minLevel = Math.max(1, Number(g.minLevel) || 1);
    g.minLadder = Math.max(0, Number(g.minLadder) || 0);
    g.notice = String(g.notice || '');
    g.recruit = String(g.recruit || '');
    g.channel = String(g.channel || '');
    g.research = g.research && typeof g.research === 'object' ? g.research : {};
    g.teams = Array.isArray(g.teams) ? g.teams : [];
    g.members = Array.isArray(g.members) ? g.members : [];
    g.applications = Array.isArray(g.applications) ? g.applications : [];
    g.invites = Array.isArray(g.invites) ? g.invites : [];
    this._ensureGuildBosses(g);
    return g;
  }

  _makeFreshGuildBossList() {
    const templates =
      this.gameData && typeof this.gameData.getGuildBossTemplates === 'function'
        ? this.gameData.getGuildBossTemplates()
        : null;
    const baseList = Array.isArray(templates) && templates.length >= 3 ? templates.slice(0, 3) : DEFAULT_GUILD_BOSSES;
    return baseList.map((tpl, idx) => {
      const def = DEFAULT_GUILD_BOSSES[idx] || DEFAULT_GUILD_BOSSES[0];
      const tier = Number(tpl.tier || idx + 1);
      const maxHp = Math.max(10000, Number(tpl.maxHp || tpl.hp || def.maxHp));
      return {
        id: Number(tpl.id || idx + 1),
        tier,
        map: Number(tpl.map || tpl.mapId || def.map || 40002),
        name: String(tpl.name || def.name),
        desc: String(tpl.desc || def.desc),
        maxHp,
        hp: maxHp,
        status: idx === 0 ? 1 : 0, // 0=LOCKED, 1=IDLE, 2=OPEN, 3=DEAD, 4=EXPIRED
        closeAt: 0,
        openAt: 0,
        deadTime: 0,
        summons: 3,
        needA: Array.isArray(tpl.needA) ? tpl.needA : def.needA,
        needB: Array.isArray(tpl.needB) ? tpl.needB : def.needB,
        base: Number(tpl.base || tpl.baseChest || def.base),
        rand: Number(tpl.rand || tpl.randChest || def.rand),
        attack: Number(tpl.attack || def.attack),
        avatar: String(tpl.avatar || def.avatar),
        roundId: '',
        lucky: '',
        rows: [],
      };
    });
  }

  _ensureGuildBosses(g) {
    const today = todayKey();
    if (!Array.isArray(g.bosses) || g.bosses.length === 0 || g.bossDay !== today) {
      g.bossDay = today;
      g.bosses = this._makeFreshGuildBossList();
    } else {
      for (let i = 0; i < g.bosses.length; i++) {
        const b = g.bosses[i];
        const def = DEFAULT_GUILD_BOSSES[i] || DEFAULT_GUILD_BOSSES[0];
        b.id = Number(b.id || def.id);
        b.tier = Number(b.tier || def.tier);
        const rawMap = Number(b.map || 0);
        b.map = rawMap > 0 && rawMap !== 40002 ? rawMap : def.map;
        b.name = String(b.name || def.name);
        b.desc = String(b.desc || def.desc);
        b.maxHp = Math.max(10000, Number(b.maxHp || def.maxHp));
        b.hp = Math.max(0, Math.min(b.maxHp, Number(b.hp != null ? b.hp : b.maxHp)));
        b.status = Number(b.status != null ? b.status : i === 0 ? 1 : 0);
        b.closeAt = Number(b.closeAt || 0);
        b.openAt = Number(b.openAt || 0);
        b.deadTime = Number(b.deadTime || 0);
        b.summons = Number(b.summons != null ? b.summons : 3);
        b.needA = Array.isArray(b.needA) ? b.needA : def.needA;
        b.needB = Array.isArray(b.needB) ? b.needB : def.needB;
        b.base = Number(b.base || def.base);
        b.rand = Number(b.rand || def.rand);
        b.attack = Number(b.attack || def.attack);
        b.avatar = String(b.avatar || def.avatar);
        b.roundId = String(b.roundId || '');
        b.lucky = String(b.lucky || '');
        b.rows = Array.isArray(b.rows) ? b.rows : [];
      }
    }
    return g;
  }

  _makeStarterQuests() {
    const now = nowSec();
    const out = {};
    const questCatalog = (this.staticCatalogs.quest && this.staticCatalogs.quest.quests) || {};
    const ids = Object.keys(questCatalog).map(Number).filter((n) => n > 0);
    const chosen = [];
    const needOverrides = {};

    // 1. Always seed Bonfire quests (7101, 7103, 7105, 7107) with LAN-scaled thresholds
    const bonfireIds = [7101, 7103, 7105, 7107];
    bonfireIds.forEach((qid, idx) => {
      chosen.push(qid);
      needOverrides[qid] = BONFIRE_STAGE_THRESHOLDS[idx] || 2400 * (idx + 1);
    });

    // 2. Always seed Random Daily quests (34001, 35001, 37001, 39001, 40001 matching rand_quest_atlas.gd)
    for (const [qidStr, needVal] of Object.entries(RANDOM_QUEST_STARTERS)) {
      const qid = Number(qidStr);
      if (!chosen.includes(qid)) chosen.push(qid);
      needOverrides[qid] = needVal;
    }

    // 3. Seed Daily (type=1), Main (type=3/41), Side (type=4), and Activity quests
    let type1Added = 0;
    let mainAdded = 0;
    let sideAdded = 0;
    let dailyAdded = 0;
    for (const qid of ids) {
      if (chosen.includes(qid)) continue;
      const row = questCatalog[String(qid)];
      if (!Array.isArray(row)) continue;
      const qType = Number(row[0] || 0);
      if (qType === 1 && type1Added < 6) {
        chosen.push(qid);
        type1Added++;
      } else if ((qType === 3 || qType === 41) && mainAdded < 6) {
        chosen.push(qid);
        mainAdded++;
      } else if (qType === 4 && sideAdded < 5) {
        chosen.push(qid);
        sideAdded++;
      } else if ([5, 10, 11, 12, 21, 22, 23, 24, 25, 42].includes(qType) && dailyAdded < 8) {
        chosen.push(qid);
        dailyAdded++;
      }
      if (type1Added >= 6 && mainAdded >= 6 && sideAdded >= 5 && dailyAdded >= 8) break;
    }

    // Guarantee type=1 daily quests from misc.json / fallbacks even if quest.json omits type=1 rows
    if (type1Added < 5) {
      const miscQuests = this._getMiscQuestsMap();
      for (const [qidStr, mq] of Object.entries(miscQuests)) {
        if (type1Added >= 6) break;
        const qid = Number(qidStr);
        if (!qid || chosen.includes(qid) || Number(mq.type) !== 1) continue;
        chosen.push(qid);
        needOverrides[qid] = Math.max(1, Number(mq.checkCount) || 1);
        type1Added++;
      }
      for (const [qid, needVal] of DAILY_QUEST_FALLBACKS) {
        if (type1Added >= 6) break;
        if (chosen.includes(qid)) continue;
        chosen.push(qid);
        needOverrides[qid] = needVal;
        type1Added++;
      }
    }

    if (chosen.length === 0) {
      chosen.push(10001, 10002, 10003, 20001, 20002);
    }
    for (const qid of chosen) {
      const row = questCatalog[String(qid)];
      const rawNeed = needOverrides[qid] != null ? needOverrides[qid] : (Array.isArray(row) ? Number(row[4]) : 1);
      const need = Math.max(1, Number(rawNeed) || 1);
      out[String(qid)] = {
        id: qid,
        state: 2,
        count: 0,
        need,
        acceptTime: now,
        beginTime: now,
        endTime: now + 86400 * 30,
        changeTime: now,
      };
    }
    return out;
  }

  _getMiscData() {
    if (!this._cachedMiscData) {
      try {
        const miscPath = path.join(__dirname, 'data', 'misc.json');
        if (fs.existsSync(miscPath)) {
          this._cachedMiscData = JSON.parse(fs.readFileSync(miscPath, 'utf8'));
        } else {
          this._cachedMiscData = {};
        }
      } catch (_) {
        this._cachedMiscData = {};
      }
    }
    return this._cachedMiscData;
  }

  _getMiscQuestsMap() {
    const misc = this._getMiscData();
    return (misc && misc.quests && typeof misc.quests === 'object') ? misc.quests : {};
  }

  _getAchievementDefinitions() {
    if (this.gameData && typeof this.gameData.getAchievements === 'function') {
      const list = this.gameData.getAchievements();
      if (Array.isArray(list) && list.length > 0) return list;
    }
    const misc = this._getMiscData();
    if (misc && misc.achievements && typeof misc.achievements === 'object') {
      return Object.values(misc.achievements);
    }
    return [];
  }

  _ensureAccountQuests(acc) {
    if (!acc || !acc.quests || typeof acc.quests !== 'object') return;
    const now = nowSec();
    const ensure = (qid, need) => {
      const key = String(qid);
      if (!acc.quests[key]) {
        acc.quests[key] = {
          id: Number(qid),
          state: 2,
          count: 0,
          need: Math.max(1, Number(need) || 1),
          acceptTime: now,
          beginTime: now,
          endTime: now + 86400 * 30,
          changeTime: now,
        };
      }
    };
    [7101, 7103, 7105, 7107].forEach((qid, idx) => {
      ensure(qid, BONFIRE_STAGE_THRESHOLDS[idx]);
      // Scale existing huge bonfire need to LAN threshold if still uncompleted
      const q = acc.quests[String(qid)];
      if (q && q.state !== 4 && Number(q.need || 0) > 100000) {
        q.need = BONFIRE_STAGE_THRESHOLDS[idx];
      }
    });
    for (const [qidStr, needVal] of Object.entries(RANDOM_QUEST_STARTERS)) {
      ensure(Number(qidStr), needVal);
    }
    // Ensure at least the core type=1 daily quests from quest.json exist
    const questCatalog = (this.staticCatalogs.quest && this.staticCatalogs.quest.quests) || {};
    let hasDaily = false;
    for (const k of Object.keys(acc.quests)) {
      const row = questCatalog[k];
      if (Array.isArray(row) && Number(row[0]) === 1) {
        hasDaily = true;
        break;
      }
    }
    if (!hasDaily) {
      for (const [qid, needVal] of DAILY_QUEST_FALLBACKS) {
        ensure(qid, needVal);
      }
    }
    this.syncMilestoneQuests(acc);
  }

  syncMilestoneQuests(account) {
    if (!account || !account.quests || typeof account.quests !== 'object') {
      return { changed: false, updated: [] };
    }
    const questCatalog = (this.staticCatalogs.quest && this.staticCatalogs.quest.quests) || {};
    const gd = this.gameData;
    const charLevel = Math.max(1, Number(account.level || 1));
    const tanks = Array.isArray(account.tanks) ? account.tanks : [];
    const permTanks = tanks.filter((t) => Number(t && t.m_contType) === 0);
    let maxTankLevel = 1;
    for (const t of tanks) {
      const lv = Number((t && t.m_level) || 1);
      if (lv > maxTankLevel) maxTankLevel = lv;
    }
    const helpers = this.getBag(account, 5);
    let maxHelperLevel = 0;
    let maxHelperUpLevel = 0;
    let maxHelperRank = 0;
    for (const h of helpers) {
      if (!h) continue;
      const lv = Number(h.m_level || 0);
      const up = Number(h.m_upLevel || 0);
      const rk = Number(h.m_rank || 0);
      if (lv > maxHelperLevel) maxHelperLevel = lv;
      if (up > maxHelperUpLevel) maxHelperUpLevel = up;
      if (rk > maxHelperRank) maxHelperRank = rk;
    }

    const updated = [];
    let changed = false;
    for (const [idStr, q] of Object.entries(account.quests)) {
      if (!q || Number(q.state) >= 3) continue;
      const qid = Number(idStr);
      if (!qid) continue;
      const qMeta = gd && typeof gd.getQuest === 'function' ? gd.getQuest(qid) : null;
      const row = questCatalog[idStr];
      // a/l/quest.json layout: [4]=checkCount, [12]=checkType, [13]=checkId
      const checkType =
        qMeta && Number(qMeta.checkType) > 0
          ? Number(qMeta.checkType)
          : Array.isArray(row) && Number(row[12]) > 0
          ? Number(row[12])
          : 0;
      const checkId =
        qMeta && Number(qMeta.checkId) > 0
          ? Number(qMeta.checkId)
          : Array.isArray(row) && Number(row[13]) > 0
          ? Number(row[13])
          : 0;
      const need = Math.max(
        1,
        qMeta && Number(qMeta.checkCount) > 0
          ? Number(qMeta.checkCount)
          : Array.isArray(row) && Number(row[4]) > 0
          ? Number(row[4])
          : Number(q.need || 1)
      );

      let metric = -1;
      if (checkType === 24) {
        // Character level milestones (4701 Lv.6, 3012 Lv.12, 3624..3629, 28016, etc.)
        metric = charLevel;
      } else if (checkType === 36 && qid !== 8041 && qid !== 8042) {
        // Tank level milestones (4502..4505 Lv.2..5, 28021 Lv.4, 28023 Lv.5)
        metric = maxTankLevel;
      } else if (checkType === 64) {
        // Helper level milestones (4103..4160 Helper Lv.3..60)
        metric = maxHelperLevel;
      } else if (checkType === 65) {
        // Helper strengthen milestones (4201..4250, 3300)
        metric = maxHelperUpLevel;
      } else if (checkType === 66) {
        // Helper star/rank milestones (4301..4310)
        metric = maxHelperRank;
      } else if (checkType === 19) {
        // Permanent tank collection milestones (4603..4618, 3708)
        metric = permTanks.length;
      } else if (checkType === 37 && checkId > 0) {
        // Specific tank ownership milestone (9006 Iron Man)
        metric = permTanks.some((t) => Number(t.m_tpltId) === checkId) ? 1 : 0;
      }
      if (metric < 0) continue;

      const clamped = Math.min(need, Math.max(0, metric));
      const prevCount = Number(q.count || 0);
      const prevState = Number(q.state || 2);
      const nextCount = Math.max(prevCount, clamped);
      const nextState = nextCount >= need ? 3 : prevState;
      if (nextCount !== prevCount || nextState !== prevState || Number(q.need || 0) !== need) {
        q.need = need;
        q.count = nextCount;
        q.state = nextState;
        changed = true;
        updated.push({ id: qid, q });
      }
    }
    return { changed, updated };
  }

  _makeStarterAchievements() {
    const now = nowSec();
    const out = {};
    const list = this._getAchievementDefinitions();
    if (list.length > 0) {
      for (const a of list) {
        const id = Number(a.id || a.nId || 0);
        if (!id) continue;
        out[String(id)] = { id, openTime: now, state: 2, count: 0 };
      }
    } else {
      for (const id of [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]) {
        out[String(id)] = { id, openTime: now, state: 2, count: 0 };
      }
    }
    return out;
  }

  _makeMysteriousStoreGoods() {
    // Curated 6-distinct-item pool (matches room_manager.js:_ensureMysteriousGoods — valid eggs + type 29 skin)
    const curated = [
      { id: 90101, itemId: 2600004, left: 10, price: 3000, coin: 2, orig: 6000 }, // Mystery Ball
      { id: 90102, itemId: 990030101, left: 5, price: 8000, coin: 2, orig: 16000 }, // Random Tank Egg Lv1
      { id: 90103, itemId: 990030102, left: 5, price: 120, coin: 3, orig: 240 }, // Random Tank Egg Lv2
      { id: 90104, itemId: 2003104, left: 3, price: 150, coin: 3, orig: 300 }, // Random Tank Egg
      { id: 90105, itemId: 8000009, left: 5, price: 50, coin: 1, orig: 100 }, // Skin Research Card
      { id: 90106, itemId: 2900105, left: 1, price: 300, coin: 1, orig: 600 }, // Ái Quốc Giả (valid type=29 skin)
    ];
    return curated.map((d) => ({
      m_nGoodId: d.id,
      m_nItemId: d.itemId,
      m_nLeftCount: d.left,
      m_nPrice: d.price,
      m_nCoinType: d.coin,
      m_nOriginPrice: d.orig,
    }));
  }

  _normalizeAccount(acc) {
    const id = Number(acc.accountId);
    const vn = vnDateParts();
    acc.accountId = id;
    acc.accountOid = Number(acc.accountOid || id);
    acc.charUuid = acc.charUuid || `char-${id}`;
    acc.name = String(acc.name || acc.username).slice(0, 15);
    acc.sex = Number(acc.sex || 1);
    acc.level = Number(acc.level || 30);
    acc.milLevel = Number(acc.milLevel || 15);
    acc.milExp = Number(acc.milExp || 1000);
    acc.militaryStar = Number(acc.militaryStar != null ? acc.militaryStar : 5);
    acc.graduateCount = Math.max(0, Number(acc.graduateCount || 0));
    acc.recentPlayers = Array.isArray(acc.recentPlayers) ? acc.recentPlayers.slice(0, 30) : [];
    acc.exp = Number(acc.exp || 0);
    acc.avatarId = Number(acc.avatarId || 2801001);
    acc.decorateId = Number(acc.decorateId || 0);
    acc.sprayId = Number(acc.sprayId || 1);
    acc.honorId = Number(acc.honorId || 10001);
    acc.honorsWorn = Array.isArray(acc.honorsWorn) ? acc.honorsWorn : [acc.honorId].filter(Boolean);
    acc.honors = Array.isArray(acc.honors) ? acc.honors : [{ nHonorId: 10001, nGainTime: nowSec() - 3600 }];
    acc.sprays = Array.isArray(acc.sprays) ? acc.sprays : [1, 2, 3, 4, 5];
    acc.settingFlag = Number(acc.settingFlag || 0);
    acc.optionJson =
      typeof acc.optionJson === 'string'
        ? acc.optionJson
        : JSON.stringify({ skillSlot: [1, 2, 3, 4, 10, 13], keyBoardSet: [] });
    acc.createTime = Number(acc.createTime || nowSec() - 86400);
    acc.lastLoginTime = Number(acc.lastLoginTime || nowSec());
    acc.onlineTime = Number(acc.onlineTime || 3600);
    acc.hasChar = acc.hasChar === false ? false : true;
    acc.gmLevel = Math.max(0, Number(acc.gmLevel || 0));
    acc.vipPoints = Number(acc.vipPoints != null ? acc.vipPoints : 50000);
    if (acc.vipEndTime == null) {
      acc.vipEndTime = acc.vipPoints > 0 ? nowSec() + 86400 * 30 : 0;
    } else {
      acc.vipEndTime = Math.max(0, Number(acc.vipEndTime) || 0);
    }
    if (acc.superVipEndTime == null) {
      acc.superVipEndTime = acc.vipPoints >= 40000 ? nowSec() + 86400 * 30 : 0;
    } else {
      acc.superVipEndTime = Math.max(0, Number(acc.superVipEndTime) || 0);
    }
    if (!acc.activeBuffs || typeof acc.activeBuffs !== 'object') {
      acc.activeBuffs = {};
    }
    acc.groceryAdd = Number(acc.groceryAdd || 0);
    acc.thew = Number(acc.thew != null ? acc.thew : 200);
    acc.thewBuy = Number(acc.thewBuy || 0);
    acc.thewVip = Number(acc.thewVip || 0);
    acc.iFizz = Number(acc.iFizz != null ? acc.iFizz : 40);
    acc.iWeekFizz = Number(acc.iWeekFizz != null ? acc.iWeekFizz : 200);
    acc.protectPwd = Object.assign({ hash: '', salt: '', delTicket: 0 }, acc.protectPwd || {});
    const todayMid = vnMidnightSec();
    const rawCb = acc.cashback && typeof acc.cashback === 'object' ? acc.cashback : {};
    // Monthly card timestamps matching events.gd:_card_until()/_card_days() (migrate small legacy counts)
    const cbTimes = Number(rawCb.times || 0);
    const cbPicked = Number(rawCb.picked || 0);
    acc.cashback = {
      times: cbTimes >= 1000000000 ? cbTimes : todayMid + 86400 * 30,
      picked: cbPicked >= 1000000000 ? cbPicked : todayMid - 86400,
    };
    acc.firstChargeCount = Number(acc.firstChargeCount || 0);
    acc.totalChargeCash = Number(acc.totalChargeCash || 0);
    if (!Array.isArray(acc.claimedCodes)) acc.claimedCodes = [];
    if (!Array.isArray(acc.claimedGifts)) acc.claimedGifts = [];
    acc.goldenPool = Object.assign(
      { amount: 5000, drawnToday: false, drawsLeft: 5, day: todayKey() },
      acc.goldenPool && typeof acc.goldenPool === 'object' ? acc.goldenPool : {}
    );
    if (acc.goldenPool.day !== todayKey()) {
      acc.goldenPool.day = todayKey();
      acc.goldenPool.drawnToday = false;
      acc.goldenPool.drawsLeft = 5;
      acc.goldenPool.amount = Math.max(5000, Number(acc.goldenPool.amount) || 5000);
    } else if (acc.goldenPool.drawsLeft == null || !Number.isFinite(Number(acc.goldenPool.drawsLeft))) {
      acc.goldenPool.drawsLeft = acc.goldenPool.drawnToday ? 0 : 5;
    } else {
      acc.goldenPool.drawsLeft = Math.max(0, Math.min(5, Math.floor(Number(acc.goldenPool.drawsLeft))));
    }

    acc.currency = Object.assign(
      {
        m_iCash: 999999,
        m_iGolden: 999999,
        m_iSilver: 999999,
        m_iHonor: 99999,
        m_icrystal: 99999,
        m_iPresentPoint: 9999,
      },
      acc.currency || {}
    );

    if (!Array.isArray(acc.tanks) || acc.tanks.length === 0) {
      acc.tanks = this._makeStarterTanks(id);
    }
    if (!acc.tankStats || typeof acc.tankStats !== 'object') {
      acc.tankStats = {};
    }
    if (!acc.bags || typeof acc.bags !== 'object') {
      acc.bags = this._makeStarterBags(id);
      if (Number(acc.haloEntitlementVersion || 0) < 1) {
        acc.haloEntitlementVersion = 1;
      }
    } else {
      for (const c of ['2', '3', '4', '5', '6', '7', '9', '10']) {
        if (!Array.isArray(acc.bags[c])) acc.bags[c] = [];
      }
      // Ensure starter helper exists if container 5 is empty
      if (acc.bags['5'].length === 0) {
        const helper = this._makeItemInstance(4440004, 1, 0, 0, 1);
        helper.m_level = 1;
        acc.bags['5'].push(helper);
      }
    }
    if (typeof acc.battleHelperUuid !== 'string') {
      acc.battleHelperUuid = acc.bags['5'][0] ? acc.bags['5'][0].m_itemUuid : '';
    }
    if (!Array.isArray(acc.mails)) acc.mails = this._makeStarterMails(id);
    if (!Array.isArray(acc.sentMails)) acc.sentMails = [];
    if (!Array.isArray(acc.friends)) acc.friends = [];
    if (!Array.isArray(acc.friendApplies)) acc.friendApplies = [];
    if (!Array.isArray(acc.blacks)) acc.blacks = [];
    if (!Array.isArray(acc.talentPages) || acc.talentPages.length === 0) {
      acc.talentPages = [
        {
          strUuid: `tal-${id}-1`,
          strPageName: 'Kỹ Thuật mặc định',
          talentTree: [],
          nCreateTime: acc.createTime,
        },
      ];
    } else {
      for (const page of acc.talentPages) {
        if (!page || typeof page !== 'object') continue;
        const tree = Array.isArray(page.talentTree) ? page.talentTree : [];
        page.talentTree = tree
          .map((node) => {
            if (!node || typeof node !== 'object') return null;
            const tid = Number(node.nTalentId || node.talentId || node.id || 0);
            const lv = Math.max(0, Math.min(5, Math.trunc(Number(node.nLevel ?? node.nTalentLevel ?? node.level ?? 0))));
            return tid > 0 && lv > 0 ? { nTalentId: tid, nLevel: lv, nTalentLevel: lv } : null;
          })
          .filter(Boolean);
      }
    }
    if (!acc.crystalSchemes || typeof acc.crystalSchemes !== 'object') {
      acc.crystalSchemes = {
        '1': new Array(30).fill(0),
        '2': new Array(30).fill(0),
        '3': new Array(30).fill(0),
      };
    }
    if (!acc.crystalNames || typeof acc.crystalNames !== 'object') {
      acc.crystalNames = { '1': 'Trang 1', '2': 'Trang 2', '3': 'Trang 3' };
    }
    acc.stats = Object.assign(
      {
        totalMatches: 0,
        wins: 0,
        losses: 0,
        escapes: 0,
        kills: 0,
        deaths: 0,
        assists: 0,
        killerKing: 0,
        assistKing: 0,
        kdaKing: 0,
        destroyer: 0,
        elo: 1500,
        eloSectionId: 11,
        charm: 100,
        romantic: 50,
        totalDamage: 0,
      },
      acc.stats || {}
    );
    acc.stats.eloSectionId = this._computeEloSection(acc.stats.elo);
    if (!Array.isArray(acc.matchHistory)) acc.matchHistory = [];
    if (!Array.isArray(acc.claimedAwards)) acc.claimedAwards = [];

    // Sign-in with automatic monthly rollover
    acc.signIn = Object.assign({ flag: 0, vipFlag: 0, count: 0, stage: 0, month: vn.month, year: vn.year }, acc.signIn || {});
    if (acc.signIn.month !== vn.month || acc.signIn.year !== vn.year) {
      acc.signIn = { flag: 0, vipFlag: 0, count: 0, stage: 0, month: vn.month, year: vn.year };
    }

    // Quests, Achievements, Stages
    if (!acc.quests || typeof acc.quests !== 'object' || Object.keys(acc.quests).length === 0) {
      acc.quests = this._makeStarterQuests();
      this.syncMilestoneQuests(acc);
    } else {
      this._ensureAccountQuests(acc);
    }
    if (!acc.achievements || typeof acc.achievements !== 'object' || Object.keys(acc.achievements).length === 0) {
      acc.achievements = this._makeStarterAchievements();
    }
    const initVipLv = this.computeVipLevel(acc.vipPoints);
    const defaultVipStageId = 1600 + Math.min(12, Math.max(0, initVipLv));
    acc.stages = Object.assign(
      {
        activeStageId: 700,
        reaped: [],
        cleared: {},
        dailyDrops: [0, 0, 0, 0, 0],
        rouletteCount: 0,
        rouletteStageId: 1000,
        accumStageId: 1500,
        vipLevelStageId: defaultVipStageId,
        newbieStageId: 1800,
        newbieLoginDays: 1,
        newbieLastDay: todayKey(),
        returnStageCleared: false,
        firstChargeReady: false,
        firstChargeCleared: false,
        day: todayKey(),
      },
      acc.stages || {}
    );
    if (acc.stages.day !== todayKey()) {
      acc.stages.dailyDrops = [0, 0, 0, 0, 0];
      acc.stages.day = todayKey();
      if (acc.pveCities && typeof acc.pveCities === 'object') {
        for (const st of Object.values(acc.pveCities)) {
          if (st && typeof st === 'object') {
            st.diffPass = 0;
            st.resetTime = 0;
          }
        }
      }
    }
    if (acc.stages.newbieLastDay !== todayKey()) {
      acc.stages.newbieLastDay = todayKey();
      acc.stages.newbieLoginDays = Math.min(30, (Number(acc.stages.newbieLoginDays) || 0) + 1);
    }

    // Reconcile Fair Roulette milestone stages (1000..1004 -> thresholds [20, 50, 80, 120, 180])
    // Repairs legacy accounts stamped with old [5, 15, 30, 50, 100] fallback thresholds (e.g. 129 spins -> 1004 unclaimed)
    {
      const fairThresholds = [20, 50, 80, 120, 180];
      const rCount = Math.max(0, Number(acc.stages.rouletteCount || 0));
      if (!Array.isArray(acc.stages.reaped)) acc.stages.reaped = [];
      if (!acc.stages.cleared || typeof acc.stages.cleared !== 'object') acc.stages.cleared = {};
      const invalidFair = new Set();
      for (let i = 0; i < fairThresholds.length; i++) {
        const stg = 1000 + i;
        if (fairThresholds[i] > rCount) {
          invalidFair.add(stg);
          if (Object.prototype.hasOwnProperty.call(acc.stages.cleared, String(stg))) {
            delete acc.stages.cleared[String(stg)];
          }
        }
      }
      if (invalidFair.size > 0) {
        acc.stages.reaped = acc.stages.reaped.filter((s) => !invalidFair.has(Number(s)));
      }
      let nextFairStage = 1004;
      for (let s = 1000; s <= 1004; s++) {
        if (!acc.stages.reaped.includes(s)) {
          nextFairStage = s;
          break;
        }
      }
      acc.stages.rouletteStageId = nextFairStage;
    }

    // Reputation (0..100, default 100) + weekly reward tracking
    acc.reputation = Math.max(0, Math.min(100, Number(acc.reputation != null ? acc.reputation : 100)));
    acc.reputationClaimedWeek = String(acc.reputationClaimedWeek || '');

    // Skin chips
    if (!acc.skinChips || typeof acc.skinChips !== 'object') {
      acc.skinChips = {};
    }

    // Mysterious Store (migrate duplicate-2600004 & legacy stub 2900103 goods to 6 valid curated items)
    const msGoods = acc.mysteriousStore && Array.isArray(acc.mysteriousStore.goods) ? acc.mysteriousStore.goods : [];
    const distinctMsItems = new Set(msGoods.map((g) => Number(g && g.m_nItemId || 0)).filter(Boolean));
    const hasLegacyMsStub = msGoods.some((g) => Number(g && g.m_nItemId || 0) === 2900103);
    if (!acc.mysteriousStore || typeof acc.mysteriousStore !== 'object' || msGoods.length < 6 || distinctMsItems.size < 4 || hasLegacyMsStub) {
      acc.mysteriousStore = {
        lastUpdate: nowSec(),
        refreshCount: (acc.mysteriousStore && Number(acc.mysteriousStore.refreshCount)) || 0,
        goods: this._makeMysteriousStoreGoods(),
      };
    }

    // PVE Cities progress
    if (!acc.pveCities || typeof acc.pveCities !== 'object') {
      acc.pveCities = {
        '10100': { clears: 1, bestGrade: 7, hardClears: 0, hardGrade: 0, diffPass: 0, resetTime: 0 },
      };
    }

    // Challenge Arena
    if (!acc.challenge || typeof acc.challenge !== 'object') {
      const uniqueRank = this._assignUniqueChallengeRank(CHALLENGE_NPCS.length + 1, id);
      acc.challenge = {
        count: 10,
        buy: 0,
        buyLimit: 10,
        seqWin: 0,
        win: 0,
        lose: 0,
        cool: 0,
        rank: uniqueRank,
        todaySeq: 0,
        yesterdayRank: uniqueRank,
        yesterdayClaimed: false,
        history: [],
        day: todayKey(),
      };
    } else {
      if (!Number.isInteger(Number(acc.challenge.rank)) || Number(acc.challenge.rank) <= 0) {
        acc.challenge.rank = this._assignUniqueChallengeRank(CHALLENGE_NPCS.length + 1, id);
      }
      if (acc.challenge.day !== todayKey()) {
        acc.challenge.count = 10;
        acc.challenge.buy = 0;
        acc.challenge.todaySeq = 0;
        acc.challenge.yesterdayRank = acc.challenge.rank || CHALLENGE_NPCS.length + 1;
        acc.challenge.yesterdayClaimed = false;
        acc.challenge.day = todayKey();
      }
    }

    // Daily Limits (1045) with automatic VN-midnight rollover
    if (!acc.limits || typeof acc.limits !== 'object') {
      acc.limits = {};
    }
    acc.limitsDay = String(acc.limitsDay || '');

    // Guild per-account state (bit 0 = slot 4 active Q skill unlocked by default)
    acc.guildAccount = Object.assign(
      {
        learned: {},
        slots: {},
        flags: 1,
        joinedDay: '',
        silverDonation: 0,
        cashDonation: 0,
        giftTime: 0,
        bossEntries: 0,
        bossEntriesMax: 5,
        bossCooldown: 0,
        bossAwards: [],
        day: todayKey(),
      },
      acc.guildAccount || {}
    );
    acc.guildAccount.flags = (Number(acc.guildAccount.flags) || 0) | 1;
    if (!Array.isArray(acc.guildAccount.bossAwards)) acc.guildAccount.bossAwards = [];
    if (acc.guildAccount.day !== todayKey()) {
      acc.guildAccount.day = todayKey();
      acc.guildAccount.silverDonation = 0;
      acc.guildAccount.cashDonation = 0;
      acc.guildAccount.bossEntries = 0;
      acc.guildAccount.bossCooldown = 0;
    }
    this.ensureDailyLimits(acc);

    // Master-Apprentice (Sư Đồ)
    acc.masterPrentice = Object.assign(
      {
        masterUuid: '',
        masterAmity: 0,
        masterCharge: 0,
        prentices: [],
        applies: [],
        quests: {},
      },
      acc.masterPrentice || {}
    );
    if (!Array.isArray(acc.masterPrentice.prentices)) acc.masterPrentice.prentices = [];
    if (!Array.isArray(acc.masterPrentice.applies)) acc.masterPrentice.applies = [];
    if (!acc.masterPrentice.quests || typeof acc.masterPrentice.quests !== 'object') {
      acc.masterPrentice.quests = {};
    }

    // Expedition (Viễn Chinh)
    acc.expedition = Object.assign(
      {
        times: [0, 0, 0],
        tanks: [0, 0, 0, 0, 0, 0, 0, 0, 0],
      },
      acc.expedition || {}
    );
    if (!Array.isArray(acc.expedition.times) || acc.expedition.times.length !== 3) {
      acc.expedition.times = [0, 0, 0];
    }
    if (!Array.isArray(acc.expedition.tanks) || acc.expedition.tanks.length !== 9) {
      acc.expedition.tanks = [0, 0, 0, 0, 0, 0, 0, 0, 0];
    }

    // Cosmic Secret Realm (Bí Cảnh Vũ Trụ 7001..7030)
    acc.cosmic = Object.assign(
      {
        maxFloor: 0,
        clears: {},
      },
      acc.cosmic || {}
    );
    if (!acc.cosmic.clears || typeof acc.cosmic.clears !== 'object') acc.cosmic.clears = {};

    return acc;
  }

  _indexAccount(acc) {
    this.accountsByUser.set(acc.username.toLowerCase(), acc);
    this.accountsById.set(acc.accountOid, acc);
    this.accountsByUuid.set(acc.charUuid, acc);
  }

  scheduleSave() {
    this._dirty = true;
    if (this._saveTimer) return;
    this._saveTimer = setTimeout(() => {
      this._saveTimer = null;
      this.flushSync();
    }, 250);
    if (typeof this._saveTimer.unref === 'function') {
      this._saveTimer.unref();
    }
  }

  exportBackupSnapshot() {
    const now = Date.now();
    const resumeObj = {};
    for (const [tok, info] of this.resumeTokens.entries()) {
      if (!info.expiresAt || info.expiresAt > now) {
        resumeObj[tok] = info;
      }
    }
    const httpObj = {};
    for (const [tok, info] of this.httpSessions.entries()) {
      if (!info.expiresAt || info.expiresAt > now) {
        httpObj[tok] = info;
      }
    }
    return {
      version: 2,
      savedAt: nowSec(),
      sandboxAllTanks: Boolean(this.sandboxAllTanks),
      nextAccountId: this.nextAccountId,
      nextItemSeq: this.nextItemSeq,
      nextGuildId: this.nextGuildId,
      nextTeamId: this.nextTeamId,
      nextPmId: this.nextPmId,
      nextLoveReqId: this.nextLoveReqId,
      nextWeddingId: this.nextWeddingId,
      nextForumPostId: this.nextForumPostId,
      nextForumCommentId: this.nextForumCommentId,
      nextForumNoticeId: this.nextForumNoticeId,
      nextRedEnvelopeId: this.nextRedEnvelopeId,
      accounts: Array.from(this.accountsById.values()),
      resumeTokens: resumeObj,
      httpSessions: httpObj,
      guilds: Array.from(this.guilds.values()),
      guildBossFeed: this.guildBossFeed.slice(-20),
      worldBoss: this.worldBoss,
      pveRecords: this.pveRecords,
      rouletteLogs: this.rouletteLogs,
      bonfire: this.bonfire,
      privateMessages: this.privateMessages.slice(-2000),
      love: this.love,
      forum: this.forum,
      redEnvelopes: this.redEnvelopes,
      territories: this.territories,
      league: this.league,
      hallTheme: this.hallTheme,
    };
  }

  _atomicRenameSync(src, dst) {
    let lastErr = null;
    const sleepBuf = typeof SharedArrayBuffer === 'function' ? new Int32Array(new SharedArrayBuffer(4)) : null;
    for (let attempt = 0; attempt < 6; attempt++) {
      try {
        fs.renameSync(src, dst);
        return;
      } catch (err) {
        lastErr = err;
        const code = err && err.code;
        if (code !== 'EPERM' && code !== 'EBUSY' && code !== 'EACCES') {
          throw err;
        }
        const waitMs = 10 * (attempt + 1);
        if (sleepBuf && typeof Atomics === 'object' && typeof Atomics.wait === 'function') {
          try {
            Atomics.wait(sleepBuf, 0, 0, waitMs);
            continue;
          } catch (_) {}
        }
        const until = Date.now() + waitMs;
        while (Date.now() < until) {}
      }
    }
    throw lastErr;
  }

  flushSync() {
    if (this._saveTimer) {
      clearTimeout(this._saveTimer);
      this._saveTimer = null;
    }
    if (!this._dirty && fs.existsSync(this.filePath)) return;
    const seq = ++this._saveSeq;
    const tmpPath = `${this.filePath}.tmp.${process.pid}.${seq}`;
    const backupTmp = this.backupPath ? `${this.backupPath}.tmp.${process.pid}.${seq}` : '';
    try {
      const dir = path.dirname(this.filePath);
      fs.mkdirSync(dir, { recursive: true });
      const payload = this.exportBackupSnapshot();
      const serialized = JSON.stringify(payload, null, 2);
      const fd = fs.openSync(tmpPath, 'w');
      try {
        fs.writeFileSync(fd, serialized, 'utf8');
        try {
          fs.fsyncSync(fd);
        } catch (_) {}
      } finally {
        fs.closeSync(fd);
      }
      // Rotate previous clean save to accounts.backup.json atomically before replacing main file
      if (this.backupPath && backupTmp && fs.existsSync(this.filePath)) {
        try {
          const prevBytes = fs.readFileSync(this.filePath);
          const bfd = fs.openSync(backupTmp, 'w');
          try {
            fs.writeFileSync(bfd, prevBytes);
            try {
              fs.fsyncSync(bfd);
            } catch (_) {}
          } finally {
            fs.closeSync(bfd);
          }
          this._atomicRenameSync(backupTmp, this.backupPath);
        } catch (_) {
          try {
            if (fs.existsSync(backupTmp)) fs.unlinkSync(backupTmp);
          } catch (__) {}
        }
      }
      this._atomicRenameSync(tmpPath, this.filePath);
      this._dirty = false;
    } catch (err) {
      try {
        if (fs.existsSync(tmpPath)) fs.unlinkSync(tmpPath);
      } catch (_) {}
      try {
        if (backupTmp && fs.existsSync(backupTmp)) fs.unlinkSync(backupTmp);
      } catch (_) {}
      console.error(`[PERSIST] Failed to save ${this.filePath}: ${err.message}`);
    }
  }

  _makeItemInstance(templateId, count = 1, slotNo = 0, lifeTime = 0, extFlag = 0) {
    const seq = this.nextItemSeq++;
    return {
      m_itemUuid: `item-${seq}-${templateId}`,
      m_templateId: Number(templateId),
      m_lifeTime: Number(lifeTime) || 0,
      m_extFlag: Number(extFlag) || 0,
      m_count: Math.max(1, Number(count) || 1),
      m_level: 1,
      m_upLevel: 0,
      m_exp: 0,
      m_rank: 0,
      m_upCost: 0,
      m_rankCost: 0,
      m_createTime: nowSec(),
      m_slotNo: Number(slotNo),
    };
  }

  getAllTankIds() {
    const ids = new Set();
    if (this.gameData && typeof this.gameData.getAllTanks === 'function') {
      for (const t of this.gameData.getAllTanks() || []) {
        const id = Number(t.id || t.tankId || t.m_tpltId || 0);
        if (id > 0) ids.add(id);
      }
    }
    if (ids.size === 0) {
      const assetTanks = (this.staticCatalogs.assetIndex && this.staticCatalogs.assetIndex.tanks) || {};
      for (const k of Object.keys(assetTanks)) {
        const id = Number(k);
        if (id > 0 && id !== 10000116) ids.add(id);
      }
      for (const id of STARTER_TANK_IDS) ids.add(id);
    }
    return Array.from(ids).sort((a, b) => a - b);
  }

  _makeTankEntry(accountId, tpltId, isActive = false) {
    const now = nowSec();
    return {
      m_tankUuid: `tank-${accountId}-${tpltId}`,
      m_tpltId: Number(tpltId),
      m_level: 5,
      m_nExp: 12000,
      m_extFlag: isActive ? 2 : 0, // 2 = active battle tank
      m_stthLevel: 5,
      m_externalId: this._getTankExternal(tpltId, 5),
      m_warCount: 0,
      m_weekWarCount: 0,
      m_contType: 0, // permanent
      m_cashHireCount: 0,
      m_coinHireCount: 0,
      m_existTime: 0,
      m_haloId: 0,
      m_skinFrameType: 0,
      m_ownTime: now - 86400,
      m_stthCount: 5,
      m_comSkillId: 0,
      m_crystalSchemeId: 1,
      m_talPageUuid: `tal-${accountId}-1`,
      m_proficiencyVal: 1200,
      m_battleGains: 100,
    };
  }

  _makeStarterTanks(accountId) {
    const list = this.sandboxAllTanks ? this.getAllTankIds() : STARTER_TANK_IDS;
    return list.map((tpltId, idx) => this._makeTankEntry(accountId, tpltId, idx === 0));
  }

  setSandboxAllTanks(enabled) {
    this.sandboxAllTanks = Boolean(enabled);
    this.scheduleSave();
    return this.sandboxAllTanks;
  }

  resetWorldBoss() {
    const nextRound = (this.worldBoss && Number(this.worldBoss.roundId) ? Number(this.worldBoss.roundId) : 1) + 1;
    this.worldBoss = this._createFreshWorldBoss(nextRound);
    this.scheduleSave();
    return this.worldBoss;
  }

  ensureTankOwned(account, tankId, makeActive = true) {
    const tid = Number(tankId) || 0;
    const allIds = this.getAllTankIds();
    if (!account || tid <= 0 || !allIds.includes(tid)) {
      return { ok: false, reason: 'UNKNOWN_TANK' };
    }
    let tank = account.tanks.find((t) => Number(t.m_tpltId) === tid);
    let created = false;
    if (!tank) {
      tank = this._makeTankEntry(account.accountId, tid, false);
      account.tanks.push(tank);
      created = true;
    } else if (Number(tank.m_contType) !== 0) {
      tank.m_contType = 0;
      tank.m_existTime = 0;
    }
    if (makeActive) {
      this.setActiveTank(account, tank.m_tankUuid);
    }
    this.scheduleSave();
    return { ok: true, tank, created };
  }

  unlockAllTanksAndGear(account) {
    if (!account) return { ok: false, addedTanks: 0, totalTanks: 0 };
    const allIds = this.getAllTankIds();
    const owned = new Set(account.tanks.map((t) => Number(t.m_tpltId)));
    let addedTanks = 0;
    for (const tid of allIds) {
      if (!owned.has(tid)) {
        account.tanks.push(this._makeTankEntry(account.accountId, tid, account.tanks.length === 0));
        owned.add(tid);
        addedTanks++;
      } else {
        const ex = account.tanks.find((t) => Number(t.m_tpltId) === tid);
        if (ex && Number(ex.m_contType) !== 0) {
          ex.m_contType = 0;
          ex.m_existTime = 0;
        }
      }
    }
    // Grant ALL permanent skins (bag 6 = CONT_SKIN; Shop goodsType=6 + garage.skin_items) if missing
    const bag6 = this.getBag(account, 6);
    const ownedSkins = new Set(bag6.map((it) => Number(it.m_templateId)));
    const skinCandidates = new Set();
    if (this.gameData && typeof this.gameData.getShopGoods === 'function') {
      for (const g of this.gameData.getShopGoods(7, 0) || []) {
        const sid = Number(g.templateOid || 0);
        if (sid > 0 && Number(g.goodsType) === 6) skinCandidates.add(sid);
      }
    }
    const garSkinItems = (this.staticCatalogs && this.staticCatalogs.garage && this.staticCatalogs.garage.skin_items) || {};
    for (const sidStr of Object.keys(garSkinItems)) {
      const sid = Number(sidStr);
      if (sid > 0) skinCandidates.add(sid);
    }
    const garxSkins = (this.staticCatalogs && this.staticCatalogs.garagex && this.staticCatalogs.garagex.skins) || {};
    for (const rows of Object.values(garxSkins)) {
      for (const row of Array.isArray(rows) ? rows : []) {
        const sid = Number(row && row[0]);
        if (sid > 0) skinCandidates.add(sid);
      }
    }
    if (this.gameData && typeof this.gameData.getTankSkins === 'function') {
      for (const tid of allIds) {
        for (const s of this.gameData.getTankSkins(tid) || []) {
          const sid = Number(s && (s.itemId || s.templateId));
          if (sid > 0) skinCandidates.add(sid);
        }
      }
    }
    let addedSkins = 0;
    for (const sid of skinCandidates) {
      if (!ownedSkins.has(sid) && this.resolveItemContainer(sid, 0) === 6) {
        this.addItem(account, 6, sid, 1);
        ownedSkins.add(sid);
        addedSkins++;
      }
    }
    // Grant high-tier crystals (bag 10) if sparse
    const crystalIds = Object.keys((this.staticCatalogs.crystal && this.staticCatalogs.crystal.items) || {}).slice(0, 12);
    const bag10 = this.getBag(account, 10);
    for (const cidStr of crystalIds) {
      const cid = Number(cidStr);
      if (cid > 0 && !bag10.some((it) => Number(it.m_templateId) === cid)) {
        this.addItem(account, 10, cid, 5);
      }
    }
    // Grant ALL supported permanent Tank Halos (bag 9 = CONT_HALO)
    const haloRes = this.grantSupportedHalos(account, { schedule: false });
    account.haloEntitlementVersion = Math.max(1, Number(account.haloEntitlementVersion || 0));
    this.syncTankSkinFrameTypes(account);
    this.scheduleSave();
    return {
      ok: true,
      addedTanks,
      totalTanks: account.tanks.length,
      addedSkins,
      totalSkins: ownedSkins.size,
      addedHalos: haloRes.addedHalos + haloRes.upgradedHalos,
      totalHalos: haloRes.totalHalos,
    };
  }

  grantSupportedHalos(account, { schedule = true } = {}) {
    if (!account) return { addedHalos: 0, upgradedHalos: 0, totalHalos: 0 };
    const bag9 = this.getBag(account, 9);
    let addedHalos = 0;
    let upgradedHalos = 0;
    for (const hid of SUPPORTED_HALO_IDS) {
      const existing = bag9.find((it) => Number(it && it.m_templateId) === hid);
      if (!existing) {
        this.addItem(account, 9, hid, 1, { lifeTime: 0, extFlag: 0 });
        addedHalos++;
      } else {
        const isPerm =
          Number(existing.m_lifeTime || 0) === 0 &&
          (Number(existing.m_extFlag || 0) & 4) === 0 &&
          Number(existing.m_count || 0) > 0;
        if (!isPerm) {
          existing.m_lifeTime = 0;
          existing.m_extFlag = (Number(existing.m_extFlag) || 0) & ~4;
          existing.m_count = Math.max(1, Number(existing.m_count) || 1);
          upgradedHalos++;
        }
      }
    }
    if (schedule && (addedHalos > 0 || upgradedHalos > 0)) {
      this.scheduleSave();
    }
    return { addedHalos, upgradedHalos, totalHalos: bag9.length };
  }

  buildPlayerProgression(account, tankInst = null) {
    if (!account) {
      return {
        crystals: [],
        talentPage: null,
        ownedSkins: [],
        wornExternalId: 0,
        guildSkills: [],
        helper: null,
        commandSkillId: 0,
      };
    }
    const tank = tankInst || this.getActiveTank(account);
    const schemeId = String((tank && tank.m_crystalSchemeId) || 1);
    const rawScheme = (account.crystalSchemes && account.crystalSchemes[schemeId]) || [];
    const crystals = Array.isArray(rawScheme) ? rawScheme.map((x) => Number(x) || 0) : [];

    const talUuid = tank && tank.m_talPageUuid ? String(tank.m_talPageUuid) : '';
    const pages = Array.isArray(account.talentPages) ? account.talentPages : [];
    const talentPage = pages.find((p) => p && p.strUuid === talUuid) || pages[0] || null;

    const ownedSkins = this.getBag(account, 6).map((it) => Number(it.m_templateId) || 0).filter((n) => n > 0);
    const wornExternalId = tank ? Number(tank.m_externalId || 0) : 0;

    const ga = account.guildAccount || {};
    const guildSkills = [];
    const slots = ga.slots && typeof ga.slots === 'object' ? ga.slots : {};
    // Only equipped passive slots 5..8 apply passive bonuses (wire slot 4 is active Q skill)
    for (const passiveSlot of [5, 6, 7, 8]) {
      const pair = slots[String(passiveSlot)];
      if (Array.isArray(pair) && Number(pair[0]) > 0) {
        guildSkills.push({
          slot: passiveSlot,
          skillId: Number(pair[0]),
          level: Math.max(1, Number(pair[1]) || 1),
        });
      }
    }

    const helperInst =
      typeof account.battleHelperUuid === 'string'
        ? this.getActiveHelper(account)
        : this.getActiveHelper(account) || this.getBag(account, 5)[0] || null;
    const helper = helperInst
      ? {
          templateId: Number(helperInst.m_templateId || 4440004),
          level: Math.max(1, Number(helperInst.m_level || 1)),
          upLevel: Math.max(0, Number(helperInst.m_upLevel || 0)),
          rank: Math.max(0, Number(helperInst.m_rank || 0)),
          upCost: Math.max(0, Number(helperInst.m_upCost || 0)),
          rankCost: Math.max(0, Number(helperInst.m_rankCost || 0)),
          score: this.computeHelperScore(helperInst),
        }
      : null;

    // Resolve Active Commander / Guild Q skill: wire slot 4 first, fallback slot 1, tank.m_comSkillId, default 1100 lv1
    let commandSkillGroup = 0;
    let commandSkillLevel = 1;
    let commandSkillId = 0;
    const activePair =
      (Array.isArray(slots['4']) && Number(slots['4'][0]) > 0 ? slots['4'] : null) ||
      (Array.isArray(slots['1']) && Number(slots['1'][0]) > 0 ? slots['1'] : null);
    if (activePair) {
      const rawId = Number(activePair[0]);
      commandSkillLevel = Math.max(1, Math.min(9, Number(activePair[1]) || 1));
      if (rawId >= 500000) {
        commandSkillId = rawId;
      } else {
        commandSkillGroup = rawId;
      }
    } else if (tank && Number(tank.m_comSkillId) > 0) {
      const raw = Number(tank.m_comSkillId);
      if (raw >= 500000) {
        commandSkillId = raw;
      } else if (raw >= 16000 && raw < 100000) {
        // Encoded as (groupId << 4) | level
        commandSkillGroup = raw >> 4;
        commandSkillLevel = Math.max(1, Math.min(9, raw & 0x0f));
      } else {
        commandSkillGroup = raw;
      }
    }

    if (this.gameData && typeof this.gameData.getCommanderSkill === 'function') {
      const resolved =
        (commandSkillGroup > 0 && this.gameData.getCommanderSkill(commandSkillGroup, commandSkillLevel)) ||
        (commandSkillId > 0 && this.gameData.getCommanderSkill(commandSkillId, commandSkillLevel)) ||
        (typeof this.gameData.getDefaultCommanderSkill === 'function' ? this.gameData.getDefaultCommanderSkill() : null);
      if (resolved) {
        commandSkillGroup = Number(resolved.comSkillId || commandSkillGroup || 1100);
        commandSkillId = Number(resolved.skillId || commandSkillId || 510101);
        if (Number(resolved.level) > 0) commandSkillLevel = Number(resolved.level);
      }
    }
    if (!commandSkillGroup) commandSkillGroup = 1100;
    if (!commandSkillId) commandSkillId = 510101;
    const encodedCommandSkill = (commandSkillGroup << 4) | (commandSkillLevel & 0x0f);

    return {
      crystals,
      talentPage,
      ownedSkins,
      wornExternalId,
      guildSkills,
      helper,
      commandSkillId,
      commandSkillGroup,
      commandSkillLevel,
      encodedCommandSkill,
    };
  }

  _makeStarterBags(accountId) {
    const bag2 = [
      this._makeItemInstance(2100001, 50, 0), // Small Horn
      this._makeItemInstance(2100002, 20, 1), // Big Horn
      this._makeItemInstance(2100007, 10, 2), // Global Horn
      this._makeItemInstance(2600004, 100, 3), // Mystery Ball
      this._makeItemInstance(2600001, 50, 4), // Spray Can
      this._makeItemInstance(8000006, 50, 5), // Sweep Tickets
      this._makeItemInstance(2600007, 2, 6),  // Create Guild Card
      this._makeItemInstance(2600006, 2, 7),  // Rename Guild Card
      this._makeItemInstance(2600003, 2, 8),  // Rename Team Card
      this._makeItemInstance(3205525, 50, 9), // Bonfire Wood (LAN-friendly starter supply)
      this._makeItemInstance(2620001, 5, 10), // Cosmic Key No.1 (7001)
      this._makeItemInstance(2620002, 5, 11), // Cosmic Key No.2 (7002)
      this._makeItemInstance(2620003, 3, 12), // Cosmic Key No.3 (7003)
      this._makeItemInstance(2620005, 2, 13), // Cosmic Key No.5 (7005)
    ];
    const bag3 = [
      this._makeItemInstance(4050011, 5000, 0),
      this._makeItemInstance(4050012, 2000, 1),
      this._makeItemInstance(4050013, 2000, 2),
      this._makeItemInstance(4050014, 2000, 3),
      this._makeItemInstance(4719602, 1000, 4),
      this._makeItemInstance(3700002, 50, 5), // Helper EXP Chips
      this._makeItemInstance(3800001, 50, 6), // Helper Strengthen Crystal Lv1
      this._makeItemInstance(3800002, 30, 7), // Helper Strengthen Crystal Lv2
      this._makeItemInstance(4400001, 30, 8), // Helper Rank Core Lv1
      this._makeItemInstance(4000001, 20, 9), // Helper Transfer Stone (apt > 20)
      this._makeItemInstance(3000005, 500, 10), // Tank Strengthen Alloy Lv5
      this._makeItemInstance(3000055, 500, 11), // Tank Strengthen Core Lv5
      this._makeItemInstance(3000006, 500, 12), // Tank Upgrade Alloy Lv6
      this._makeItemInstance(8000009, 25, 13), // Skin Research Cards (contType=3 in items.json & bag.json)
      this._makeItemInstance(4010000, 20, 14), // Helper Memory Chip (apt <= 20 Transfer)
    ];
    const bag4 = [
      this._makeItemInstance(2801001, 1, 0),
      this._makeItemInstance(2801002, 1, 1),
    ];
    const starterHelper = this._makeItemInstance(4440004, 1, 0, 0, 1);
    starterHelper.m_level = 5;
    const bag5 = [starterHelper];
    const bag6 = [
      this._makeItemInstance(2900101, 1, 0), // Iron Man skin
      this._makeItemInstance(2900102, 1, 1), // Iron Man skin 2
    ];
    const bag9 = SUPPORTED_HALO_IDS.map((hid, idx) => this._makeItemInstance(hid, 1, idx));
    const bag10 = [];
    const crystalItems = Object.keys(this.staticCatalogs.crystal.items || {}).slice(0, 6);
    crystalItems.forEach((cid, i) => {
      bag10.push(this._makeItemInstance(Number(cid), 3, i));
    });
    return {
      '2': bag2,
      '3': bag3,
      '4': bag4,
      '5': bag5,
      '6': bag6,
      '7': [],
      '9': bag9,
      '10': bag10,
    };
  }

  _makeStarterMails(accountId) {
    const now = nowSec();
    return [
      {
        uuid: `mail-${accountId}-welcome`,
        sender: 'Hệ Thống BangBang',
        title: 'Chào mừng đến Server BangBang Multiplayer!',
        text:
          'Chào mừng bạn tham gia BangBang Multiplayer LAN/Online!#ENTER#' +
          'Tài khoản đã được cấp sẵn 12 Tank cổ điển, Trợ thủ, 999.999 Xu/Bạc/Xu Khóa và vật phẩm.#ENTER#' +
          '• Vào Đấu Trường -> Tạo Phòng, Ghép Nhanh, Phụ Bản, Boss Thế Giới hoặc Quân Đoàn.#ENTER#' +
          '• Lệnh phòng chờ: /addbot [số], /clearbots, /bot <số>, /map <id>#ENTER#' +
          '• Lệnh trong trận: /heal, /killbot, /end, /god',
        arriveTime: now + 86400 * 30,
        createTime: now,
        state: 0,
        cash: 5000,
        items: [],
      },
    ];
  }

  createAccount(rawUsername, rawPassword = '', opts = {}) {
    const cleanUser = String(rawUsername || '').trim().slice(0, 32);
    if (!cleanUser) {
      return { ok: false, code: 'BAD_INPUT', error: 'Vui lòng nhập tên tài khoản.' };
    }
    const key = cleanUser.toLowerCase();
    if (this.accountsByUser.has(key)) {
      return { ok: false, code: 'USER_EXISTS', error: 'Tên tài khoản đã tồn tại.' };
    }

    const id = this.nextAccountId++;
    const displayName = String(opts.name || cleanUser).trim().slice(0, 15) || `Player${id}`;
    const pw = String(rawPassword || '');
    const pwObj = pw.length > 0 ? hashPassword(pw) : { salt: '', hash: '' };
    const now = nowSec();

    const account = this._normalizeAccount({
      username: cleanUser,
      name: displayName,
      passwordSalt: pwObj.salt,
      passwordHash: pwObj.hash,
      accountId: id,
      accountOid: id,
      charUuid: `char-${id}`,
      hasChar: opts.fromRegister ? false : opts.hasChar !== false,
      gmLevel: Number(opts.gmLevel || 0),
      sex: Number(opts.sex || 1),
      level: 30,
      milLevel: 15,
      milExp: 1000,
      militaryStar: 5,
      exp: 50000,
      avatarId: 2801001,
      decorateId: 0,
      sprayId: 1,
      honorId: 10001,
      honorsWorn: [10001],
      honors: [{ nHonorId: 10001, nGainTime: now }],
      sprays: [1, 2, 3, 4, 5],
      createTime: now,
      lastLoginTime: now,
    });

    this._indexAccount(account);
    this.scheduleSave();
    return { ok: true, account };
  }

  authenticate(rawUsername, rawPassword = '', { autoCreate = false } = {}) {
    const cleanUser = String(rawUsername || '').trim().slice(0, 32);
    if (!cleanUser) {
      return { ok: false, code: 'BAD_INPUT', error: 'Vui lòng nhập tên tài khoản.' };
    }
    const key = cleanUser.toLowerCase();
    const existing = this.accountsByUser.get(key);
    if (existing) {
      const pw = String(rawPassword || '');
      if (existing.passwordHash) {
        if (!verifyPassword(pw, existing.passwordSalt, existing.passwordHash)) {
          return { ok: false, code: 'BAD_PASSWORD', error: 'Sai mật khẩu, vui lòng kiểm tra lại.' };
        }
      } else if (pw.length > 0) {
        const pwObj = hashPassword(pw);
        existing.passwordSalt = pwObj.salt;
        existing.passwordHash = pwObj.hash;
      }
      existing.lastLoginTime = nowSec();
      this.scheduleSave();
      return { ok: true, account: existing, created: false };
    }

    if (!autoCreate) {
      return { ok: false, code: 'NOT_FOUND', error: 'Tài khoản chưa tồn tại.' };
    }
    const created = this.createAccount(cleanUser, rawPassword);
    if (!created.ok) return created;
    return { ok: true, account: created.account, created: true };
  }

  getOrCreateAccount(rawUsername) {
    const cleanUser = String(rawUsername || 'tester').trim().slice(0, 32) || 'tester';
    const existing = this.accountsByUser.get(cleanUser.toLowerCase());
    if (existing) return existing;
    return this.createAccount(cleanUser, '').account;
  }

  getAccountById(oid) {
    return this.accountsById.get(Number(oid)) || null;
  }

  getAccountByUsername(username) {
    if (!username) return null;
    return this.accountsByUser.get(String(username).trim().toLowerCase()) || null;
  }

  getAccountByUuid(uuid) {
    if (!uuid) return null;
    const direct = this.accountsByUuid.get(String(uuid));
    if (direct) return direct;
    const m = String(uuid).match(/(\d+)$/);
    if (m) return this.accountsById.get(Number(m[1])) || null;
    return null;
  }

  getAccountByName(name) {
    const needle = String(name || '').trim().toLowerCase();
    if (!needle) return null;
    for (const acc of this.accountsById.values()) {
      if (String(acc.name || '').trim().toLowerCase() === needle) return acc;
    }
    return this.accountsByUser.get(needle) || null;
  }

  getAllAccounts() {
    return Array.from(this.accountsById.values());
  }

  // ---- Daily limits & Challenge rank helpers ----
  ensureDailyLimits(account) {
    if (!account) return;
    if (!account.limits || typeof account.limits !== 'object') {
      account.limits = {};
    }
    const today = todayKey();
    if (!account.limitsDay) {
      account.limitsDay = (account.guildAccount && account.guildAccount.day) || today;
    }
    if (account.limitsDay !== today) {
      account.limitsDay = today;
      for (const k of Object.keys(account.limits)) {
        account.limits[k] = 0;
      }
      if (account.guildAccount && typeof account.guildAccount === 'object') {
        account.guildAccount.day = today;
        account.guildAccount.silverDonation = 0;
        account.guildAccount.cashDonation = 0;
        account.guildAccount.bossEntries = 0;
        account.guildAccount.bossCooldown = 0;
      }
    }
  }

  recordGuildDonation(account, kind, amount = 1, maxDaily = 0) {
    if (!account) return { ok: false, reason: 'NO_ACCOUNT', count: 0 };
    this.ensureDailyLimits(account);
    const qty = Math.max(1, Math.floor(Number(amount) || 1));
    const isCash = kind === 'cash' || Number(kind) === 1 || String(kind) === '220';
    const limitKey = isCash ? '220' : '12';
    const cur = Math.max(0, Number(account.limits[limitKey] || 0));
    const cap = Math.max(0, Number(maxDaily) || 0);
    if (cap > 0 && cur + qty > cap) {
      return { ok: false, reason: 'DAILY_LIMIT', count: cur, limit: cap };
    }
    account.limits[limitKey] = cur + qty;
    if (account.guildAccount && typeof account.guildAccount === 'object') {
      if (isCash) {
        account.guildAccount.cashDonation = (Number(account.guildAccount.cashDonation) || 0) + qty;
      } else {
        account.guildAccount.silverDonation = (Number(account.guildAccount.silverDonation) || 0) + qty;
      }
      account.guildAccount.day = todayKey();
    }
    this.scheduleSave();
    return { ok: true, count: account.limits[limitKey], limitKey };
  }

  _assignUniqueChallengeRank(preferredRank = 9, excludeOid = 0) {
    const used = new Set();
    const ex = Number(excludeOid) || 0;
    for (const other of this.accountsById.values()) {
      if (Number(other.accountOid) === ex) continue;
      const r = other && other.challenge && Number(other.challenge.rank);
      if (Number.isInteger(r) && r > 0) used.add(r);
    }
    const floorRank = CHALLENGE_NPCS.length + 1;
    let candidate = Math.max(floorRank, Number.isInteger(Number(preferredRank)) ? Number(preferredRank) : floorRank);
    while (used.has(candidate)) candidate++;
    return candidate;
  }

  _deduplicateChallengeRanks() {
    const ordered = Array.from(this.accountsById.values()).sort(
      (a, b) =>
        (Number((a.challenge && a.challenge.rank) || 999999) - Number((b.challenge && b.challenge.rank) || 999999)) ||
        (Number(a.accountOid) - Number(b.accountOid))
    );
    const used = new Set();
    const floorRank = CHALLENGE_NPCS.length + 1;
    let changed = false;
    for (const acc of ordered) {
      if (!acc.challenge || typeof acc.challenge !== 'object') continue;
      let rank = Number(acc.challenge.rank);
      if (!Number.isInteger(rank) || rank <= 0 || used.has(rank)) {
        let next = Math.max(floorRank, Number.isInteger(rank) && rank > 0 ? rank : floorRank);
        while (used.has(next)) next++;
        acc.challenge.rank = next;
        rank = next;
        changed = true;
      }
      used.add(rank);
    }
    return changed;
  }

  // ---- Token helpers ----
  _pruneExpiredTokens(now = Date.now()) {
    for (const map of [this.authTokens, this.resumeTokens, this.httpSessions, this.gateSessions]) {
      for (const [k, info] of map.entries()) {
        if (!info || (info.expiresAt && info.expiresAt < now)) {
          map.delete(k);
        }
      }
    }
  }

  _capAccountTokens(map, accountId, maxPerAccount = 8) {
    const mine = [];
    for (const [k, info] of map.entries()) {
      if (info && Number(info.accountId) === Number(accountId)) {
        mine.push([k, Number(info.expiresAt || 0)]);
      }
    }
    if (mine.length <= maxPerAccount) return;
    mine.sort((a, b) => a[1] - b[1]);
    const drop = mine.length - maxPerAccount;
    for (let i = 0; i < drop; i++) {
      map.delete(mine[i][0]);
    }
  }

  issueAuthTokens(account, options = {}) {
    const authToken = randToken(24);
    const resumeToken = randToken(36);
    const sessionCookie = randToken(24);
    const now = Date.now();
    if (options && options.revokeResumeToken) {
      this.resumeTokens.delete(String(options.revokeResumeToken));
    }
    if (options && options.revokeHttpSession) {
      this.httpSessions.delete(String(options.revokeHttpSession));
    }
    if (
      this.authTokens.size > 128 ||
      this.resumeTokens.size > 256 ||
      this.httpSessions.size > 256 ||
      this.gateSessions.size > 128
    ) {
      this._pruneExpiredTokens(now);
    }
    this.authTokens.set(authToken, { accountId: account.accountId, expiresAt: now + 3600 * 1000 });
    this.resumeTokens.set(resumeToken, { accountId: account.accountId, expiresAt: now + 30 * 86400 * 1000 });
    this.httpSessions.set(sessionCookie, { accountId: account.accountId, expiresAt: now + 7 * 86400 * 1000 });
    this._capAccountTokens(this.authTokens, account.accountId, 16);
    this._capAccountTokens(this.resumeTokens, account.accountId, 8);
    this._capAccountTokens(this.httpSessions, account.accountId, 8);
    this.scheduleSave();
    return { authToken, resumeToken, sessionCookie };
  }

  revokeResumeToken(token) {
    const key = String(token || '');
    if (!key) return false;
    const removed = this.resumeTokens.delete(key);
    if (removed) this.scheduleSave();
    return removed;
  }

  revokeHttpSession(cookieOrToken) {
    if (!cookieOrToken) return false;
    const raw = String(cookieOrToken);
    const m = raw.match(/(?:^|;\s*)bb_session=([^;]+)/);
    const key = m ? m[1] : raw.trim();
    if (!key) return false;
    const removed = this.httpSessions.delete(key);
    if (removed) this.scheduleSave();
    return removed;
  }

  revokeAccountSessions(accountId) {
    const id = Number(accountId);
    if (!id) return 0;
    let count = 0;
    for (const map of [this.authTokens, this.resumeTokens, this.httpSessions, this.gateSessions]) {
      for (const [k, info] of map.entries()) {
        if (info && Number(info.accountId) === id) {
          map.delete(k);
          count++;
        }
      }
    }
    if (count > 0) this.scheduleSave();
    return count;
  }

  resolveAuthToken(token, { consume = false } = {}) {
    const key = String(token || '');
    const info = this.authTokens.get(key);
    if (!info) return null;
    if (info.expiresAt && info.expiresAt < Date.now()) {
      this.authTokens.delete(key);
      return null;
    }
    if (consume) {
      this.authTokens.delete(key);
    }
    return this.getAccountById(info.accountId);
  }

  consumeAuthToken(token) {
    return this.resolveAuthToken(token, { consume: true });
  }

  resolveResumeToken(token, { consume = false } = {}) {
    const key = String(token || '');
    const info = this.resumeTokens.get(key);
    if (!info) return null;
    if (info.expiresAt && info.expiresAt < Date.now()) {
      this.resumeTokens.delete(key);
      this.scheduleSave();
      return null;
    }
    if (consume) {
      this.resumeTokens.delete(key);
      this.scheduleSave();
    }
    return this.getAccountById(info.accountId);
  }

  resolveHttpSession(cookieHeader) {
    if (!cookieHeader) return null;
    const m = String(cookieHeader).match(/(?:^|;\s*)bb_session=([^;]+)/);
    if (!m) return null;
    const key = m[1];
    const info = this.httpSessions.get(key);
    if (!info) return null;
    if (info.expiresAt && info.expiresAt < Date.now()) {
      this.httpSessions.delete(key);
      this.scheduleSave();
      return null;
    }
    return this.getAccountById(info.accountId);
  }

  issueGateSession(account) {
    const now = Date.now();
    if (this.gateSessions.size > 128) this._pruneExpiredTokens(now);
    let sessionKey = 0;
    for (let i = 0; i < 64; i++) {
      const candidate = crypto.randomBytes(4).readUInt32LE(0) || 1;
      if (!this.gateSessions.has(candidate)) {
        sessionKey = candidate;
        break;
      }
    }
    if (!sessionKey) {
      sessionKey = (Date.now() >>> 0) || 1;
      while (this.gateSessions.has(sessionKey)) {
        sessionKey = ((sessionKey + 1) >>> 0) || 1;
      }
    }
    this.gateSessions.set(sessionKey, { accountId: account.accountId, expiresAt: now + 3600 * 1000 });
    return sessionKey;
  }

  resolveGateSession(sessionKey, { consume = false } = {}) {
    const key = Number(sessionKey);
    if (!Number.isFinite(key) || key <= 0) return null;
    const info = this.gateSessions.get(key);
    if (!info) return null;
    if (info.expiresAt && info.expiresAt < Date.now()) {
      this.gateSessions.delete(key);
      return null;
    }
    if (consume) {
      this.gateSessions.delete(key);
    }
    return this.getAccountById(info.accountId);
  }

  consumeGateSession(sessionKey) {
    return this.resolveGateSession(sessionKey, { consume: true });
  }

  // ---- Tank / Item / Currency mutations ----
  getActiveTank(account) {
    if (!account || !Array.isArray(account.tanks) || account.tanks.length === 0) return null;
    return account.tanks.find((t) => (Number(t.m_extFlag) & 2) !== 0) || account.tanks[0];
  }

  setActiveTank(account, tankUuid) {
    const chosen = account.tanks.find((t) => t.m_tankUuid === tankUuid);
    if (!chosen) return null;
    for (const t of account.tanks) t.m_extFlag = 0;
    chosen.m_extFlag = 2;
    this.scheduleSave();
    return chosen;
  }

  addTank(account, tpltId, { contType = 0, level = 1, existTime = 0 } = {}) {
    const tid = Number(tpltId);
    if (!tid) return null;
    if (contType === 0) {
      const existing = account.tanks.find((t) => Number(t.m_tpltId) === tid && Number(t.m_contType) === 0);
      if (existing) return existing;
    }
    const now = nowSec();
    const inst = {
      m_tankUuid: `tank-${account.accountOid}-${tid}-${this.nextItemSeq++}`,
      m_tpltId: tid,
      m_level: Math.max(1, Number(level) || 1),
      m_nExp: 0,
      m_extFlag: 0,
      m_stthLevel: 0,
      m_externalId: this._getTankExternal(tid, level),
      m_warCount: 0,
      m_weekWarCount: 0,
      m_contType: Number(contType) || 0,
      m_cashHireCount: 0,
      m_coinHireCount: 0,
      m_existTime: Number(existTime) || 0,
      m_haloId: 0,
      m_skinFrameType: 0,
      m_ownTime: now,
      m_stthCount: 0,
      m_comSkillId: 0,
      m_crystalSchemeId: 1,
      m_talPageUuid: (account.talentPages[0] && account.talentPages[0].strUuid) || '',
      m_proficiencyVal: 0,
      m_battleGains: 0,
    };
    account.tanks.push(inst);
    if (Number(inst.m_contType) === 0) {
      this._advanceAchievements(account, { kind: 'tank', tankId: tid, tankLevel: inst.m_level });
    }
    this.scheduleSave();
    return inst;
  }

  getBag(account, contType) {
    const key = String(contType);
    if (!Array.isArray(account.bags[key])) account.bags[key] = [];
    return account.bags[key];
  }

  resolveItemContainer(templateId, fallback = 2) {
    const tid = Number(templateId);
    if (!tid) return fallback;
    if (this.gameData && typeof this.gameData.getItem === 'function') {
      const item = this.gameData.getItem(tid);
      if (item && Number(item.contType || item.nContType) > 0) {
        return Number(item.contType || item.nContType);
      }
    }
    const bagItems = (this.staticCatalogs.bag && this.staticCatalogs.bag.items) || {};
    const bagRow = bagItems[String(tid)];
    if (Array.isArray(bagRow) && bagRow.length > 5 && Number(bagRow[5]) > 0) {
      return Number(bagRow[5]);
    }
    const haloMap = this.staticCatalogs.garage.halo_items || {};
    const skinMap = this.staticCatalogs.garage.skin_items || {};
    const crystalMap = this.staticCatalogs.crystal.items || {};
    if (skinMap[String(tid)]) return 6;
    if (haloMap[String(tid)]) return 9;
    if (crystalMap[String(tid)]) return 10;
    if (SUPPORTED_HALO_SET.has(tid) || (tid >= 5500000 && tid <= 5599999) || tid === DEFAULT_MASTER_HALO_ID) return 9; // Tank Halo
    if (tid >= 2800000 && tid <= 2899999) return 4; // Fashion / Avatar
    if (tid >= 2900000 && tid <= 2900099) return 7; // Decor
    if (tid >= 4440000 && tid <= 4499999) return 5; // Helper
    if ((tid >= 3700000 && tid <= 4099999) || (tid >= 4400000 && tid <= 4439999)) return 3;
    return fallback;
  }

  addItem(account, contType, templateId, count = 1, { lifeTime = 0, extFlag = 0, stackable = true, level = 1 } = {}) {
    const list = this.getBag(account, contType);
    const tid = Number(templateId);
    const qty = Math.max(1, Number(count) || 1);

    const canStack = stackable && [2, 3, 10].includes(Number(contType)) && lifeTime === 0;
    if (canStack) {
      const existing = list.find((it) => Number(it.m_templateId) === tid && Number(it.m_lifeTime) === 0);
      if (existing) {
        existing.m_count = Number(existing.m_count || 1) + qty;
        this.scheduleSave();
        return existing;
      }
    }

    if ([4, 6, 7, 9].includes(Number(contType))) {
      const existing = list.find((it) => Number(it.m_templateId) === tid);
      if (existing) {
        const existingIsPerm = Number(existing.m_lifeTime || 0) === 0 && (Number(existing.m_extFlag || 0) & 4) === 0;
        existing.m_count = Math.max(1, Number(existing.m_count) || 1);
        if (lifeTime === 0 && (Number(extFlag) & 4) === 0) {
          // Permanent grant upgrades any timed/expired item to permanent
          existing.m_lifeTime = 0;
          existing.m_extFlag = (Number(existing.m_extFlag) || 0) & ~4;
        } else if (lifeTime > 0 && !existingIsPerm) {
          // Timed grant extends timed item (never downgrades a permanent copy)
          const base = Math.max(nowSec(), Number(existing.m_lifeTime) || nowSec());
          existing.m_lifeTime = base + lifeTime;
          existing.m_extFlag = (Number(existing.m_extFlag) || 0) | 4;
        }
        this.scheduleSave();
        return existing;
      }
    }

    const usedSlots = new Set(list.map((it) => Number(it.m_slotNo)));
    let slotNo = 0;
    while (usedSlots.has(slotNo)) slotNo++;

    const inst = this._makeItemInstance(tid, qty, slotNo, lifeTime, extFlag);
    inst.m_level = Math.max(1, Number(level) || 1);
    list.push(inst);
    list.sort((a, b) => Number(a.m_slotNo) - Number(b.m_slotNo));
    this.scheduleSave();
    return inst;
  }

  removeItemBySlot(account, contType, slotNo, count = 1) {
    const list = this.getBag(account, contType);
    const idx = list.findIndex((it) => Number(it.m_slotNo) === Number(slotNo));
    if (idx < 0) return { removed: false };
    const inst = list[idx];
    const qty = Math.max(1, Number(count) || 1);
    if (Number(inst.m_count) > qty) {
      inst.m_count = Number(inst.m_count) - qty;
      this.scheduleSave();
      return { removed: true, deleted: false, item: inst };
    }
    list.splice(idx, 1);
    this.scheduleSave();
    return { removed: true, deleted: true, item: inst };
  }

  _equippedCrystalCounts(account) {
    const used = new Map();
    const schemes = (account && account.crystalSchemes) || {};
    for (const sc of Object.values(schemes)) {
      const slots = (sc && sc.slots) || {};
      const perScheme = new Map();
      for (const cid of Object.values(slots)) {
        const id = Number(cid) || 0;
        if (id > 0) perScheme.set(id, (perScheme.get(id) || 0) + 1);
      }
      for (const [id, cnt] of perScheme.entries()) {
        if (cnt > (used.get(id) || 0)) used.set(id, cnt);
      }
    }
    return used;
  }

  countItem(account, templateId) {
    const tid = Number(templateId);
    let have = 0;
    for (const cont of [2, 3, 5, 10]) {
      for (const it of this.getBag(account, cont)) {
        if (Number(it.m_templateId) !== tid) continue;
        if (cont === 5 && it.m_itemUuid === account.battleHelperUuid) continue;
        have += Number(it.m_count || 1);
      }
    }
    if (have > 0) {
      const reserved = this._equippedCrystalCounts(account).get(tid) || 0;
      if (reserved > 0) {
        let bag10Qty = 0;
        for (const it of this.getBag(account, 10)) {
          if (Number(it.m_templateId) === tid) bag10Qty += Number(it.m_count || 1);
        }
        have -= Math.min(bag10Qty, reserved);
      }
    }
    return Math.max(0, have);
  }

  consumeMaterial(account, templateId, amount) {
    const tid = Number(templateId);
    let remaining = Math.max(0, Number(amount) || 0);
    if (remaining === 0) return { ok: true, updated: [], deleted: [] };
    if (this.countItem(account, tid) < remaining) return { ok: false };

    const reservedCrystal = this._equippedCrystalCounts(account).get(tid) || 0;
    let bag10Avail = 0;
    for (const it of this.getBag(account, 10)) {
      if (Number(it.m_templateId) === tid) bag10Avail += Number(it.m_count || 1);
    }
    let bag10Consumable = Math.max(0, bag10Avail - reservedCrystal);

    const updated = [];
    const deleted = [];
    for (const cont of [3, 2, 10, 5]) {
      if (remaining <= 0) break;
      const list = this.getBag(account, cont);
      for (let i = list.length - 1; i >= 0 && remaining > 0; i--) {
        const it = list[i];
        if (Number(it.m_templateId) !== tid) continue;
        if (cont === 5 && it.m_itemUuid === account.battleHelperUuid) continue;
        const cap = cont === 10 ? Math.min(remaining, bag10Consumable) : remaining;
        if (cap <= 0) break;
        const take = Math.min(Number(it.m_count || 1), cap);
        remaining -= take;
        if (cont === 10) bag10Consumable -= take;
        if (Number(it.m_count || 1) > take) {
          it.m_count = Number(it.m_count) - take;
          updated.push({ contType: cont, item: it });
        } else {
          list.splice(i, 1);
          deleted.push({ contType: cont, slotNo: it.m_slotNo, uuid: it.m_itemUuid });
        }
      }
    }
    this.scheduleSave();
    return { ok: true, updated, deleted };
  }

  coinKeyForType(coinType) {
    const ct = Number(coinType);
    if (ct === 1) return 'm_iCash';
    if (ct === 2) return 'm_iGolden'; // Bạc
    if (ct === 3) return 'm_iSilver'; // Xu Khóa
    if (ct === 4) return 'm_iHonor';
    if (ct === 5) return 'm_icrystal';
    if (ct === 7) return null; // Event/token currency must NEVER silently debit Cash
    return null;
  }

  spendCoins(account, coinVec) {
    const needed = {};
    for (const c of coinVec || []) {
      const key = this.coinKeyForType(c.m_coinType);
      if (!key) {
        return { ok: false, missing: 'token' };
      }
      const val = Math.max(0, Number(c.m_value) || 0);
      needed[key] = (needed[key] || 0) + val;
    }
    for (const [key, val] of Object.entries(needed)) {
      if ((Number(account.currency[key]) || 0) < val) {
        return { ok: false, missing: key };
      }
    }
    for (const [key, val] of Object.entries(needed)) {
      account.currency[key] = Math.max(0, (Number(account.currency[key]) || 0) - val);
    }
    this.scheduleSave();
    return { ok: true };
  }

  spendCoinsWithGift(account, totalAmount) {
    const total = Math.max(0, Math.trunc(Number(totalAmount) || 0));
    if (total === 0) return { ok: true, spentSilver: 0, spentCash: 0 };
    const haveSilver = Math.max(0, Number(account.currency.m_iSilver) || 0);
    const haveCash = Math.max(0, Number(account.currency.m_iCash) || 0);
    if (haveSilver + haveCash < total) {
      return { ok: false, missing: 'm_iCash' };
    }
    const spentSilver = Math.min(haveSilver, total);
    const spentCash = total - spentSilver;
    account.currency.m_iSilver = haveSilver - spentSilver;
    account.currency.m_iCash = haveCash - spentCash;
    this.scheduleSave();
    return { ok: true, spentSilver, spentCash };
  }

  _computeEloSection(elo) {
    const val = Math.max(0, Number(elo) || 1000);
    if (this.gameData && typeof this.gameData.getPvpSectionForElo === 'function') {
      try {
        const sec = this.gameData.getPvpSectionForElo(val);
        if (sec && Number(sec.sectionId || sec.id) > 0) {
          return Number(sec.sectionId || sec.id);
        }
      } catch (_) {}
    }
    return computeEloSection(val);
  }

  _needExpForNextLevel(level) {
    const lv = Math.max(1, Math.min(40, Number(level) || 1));
    if (this.gameData && typeof this.gameData.getExpForCharLevel === 'function') {
      try {
        const curNeed = Number(this.gameData.getExpForCharLevel(lv));
        if (curNeed > 0) return curNeed;
        if (curNeed < 0) return -1; // max level sentinel
      } catch (_) {}
    }
    const levelsTable = this.staticCatalogs.lobbyIndex.levels || {};
    const row = levelsTable[String(lv)];
    return Array.isArray(row) && Number(row[0]) > 0 ? Number(row[0]) : lv * 1500;
  }

  _onAccountLevelUp(account, prevLevel, newLevel) {
    if (!account || newLevel <= prevLevel) return { graduated: null };
    let graduated = null;
    const mp = account.masterPrentice;
    if (mp && mp.masterUuid) {
      const masterUuid = String(mp.masterUuid);
      const masterAcc = this.getAccountByUuid(masterUuid);
      // Update Master-Apprentice level milestones (condId 6..10 -> Lv 8, 10, 12, 14, 16)
      const levelCondIds = [6, 7, 8, 9, 10];
      let addedAmity = 0;
      const updateList = (qList, countAmity) => {
        if (!Array.isArray(qList)) return;
        for (const cid of levelCondIds) {
          const cond = MASTER_PRENTICE_CONDS.find((c) => c.id === cid);
          const q = qList.find((x) => Number(x.id) === cid);
          if (!cond || !q) continue;
          q.count = Math.min(cond.need, newLevel);
          if (q.state !== 4 && newLevel >= cond.need) {
            q.state = 4;
            if (countAmity) addedAmity += Number(cond.amity || 0);
          }
        }
      };
      updateList(mp.quests[masterUuid], true);
      if (masterAcc && masterAcc.masterPrentice) {
        updateList(masterAcc.masterPrentice.quests[account.charUuid], false);
      }
      if (addedAmity > 0) {
        mp.masterAmity = (Number(mp.masterAmity) || 0) + addedAmity;
        if (masterAcc && masterAcc.masterPrentice) {
          const entry = (masterAcc.masterPrentice.prentices || []).find((p) => p.uuid === account.charUuid);
          if (entry) entry.amity = (Number(entry.amity) || 0) + addedAmity;
        }
      }

      // Graduation (Xuất Sư) when apprentice reaches Lv 18
      if (prevLevel < 18 && newLevel >= 18) {
        const amity = Number(mp.masterAmity || 0);
        const tier = amity >= 7000 ? 2 : amity >= 4500 ? 1 : 0;
        const prenticeGiftId = MASTER_GRADUATION_GIFTS.prentice[tier];
        const masterGiftId = MASTER_GRADUATION_GIFTS.master[tier];
        const now = nowSec();
        if (!Array.isArray(account.mails)) account.mails = [];
        account.mails.unshift({
          uuid: `mail-grad-p-${account.accountOid}-${now}`,
          sender: 'Hệ Thống Sư Đồ',
          title: 'Chúc mừng Xuất Sư thành công!',
          text: `Chúc mừng bạn đã đạt cấp ${newLevel} và hoàn thành xuất sư (Độ thân mật: ${amity})! Nhận quà xuất sư trong đính kèm.`,
          arriveTime: now + 86400 * 30,
          createTime: now,
          state: 0,
          cash: 0,
          golden: 10000 * (tier + 1),
          items: [this._makeItemInstance(prenticeGiftId, 1)],
        });
        if (masterAcc) {
          masterAcc.graduateCount = Math.max(0, Number(masterAcc.graduateCount || 0)) + 1;
          if (!Array.isArray(masterAcc.mails)) masterAcc.mails = [];
          masterAcc.mails.unshift({
            uuid: `mail-grad-m-${masterAcc.accountOid}-${account.accountOid}-${now}`,
            sender: 'Hệ Thống Sư Đồ',
            title: `Đồ đệ ${account.name} đã Xuất Sư!`,
            text: `Đồ đệ ${account.name} đã đạt cấp ${newLevel} và xuất sư thành công (Độ thân mật: ${amity})! Phần thưởng Sư Phụ đã gửi kèm.`,
            arriveTime: now + 86400 * 30,
            createTime: now,
            state: 0,
            cash: 0,
            golden: 15000 * (tier + 1),
            items: [this._makeItemInstance(masterGiftId, 1)],
          });
        }
        this.deleteMasterPrentice(account, masterUuid);
        graduated = {
          masterUuid,
          masterOid: masterAcc ? masterAcc.accountOid : 0,
          tier,
          amity,
          prenticeGiftId,
          masterGiftId,
        };
      }
    }
    this._advanceAchievements(account, { kind: 'level', level: newLevel });
    const questSync = this.syncMilestoneQuests(account);
    return { graduated, updatedQuests: questSync.updated };
  }

  addBonfireContribution(woodCount = 1) {
    const qty = Math.max(1, Math.floor(Number(woodCount) || 1));
    const addVal = qty * 100;
    if (!this.bonfire || typeof this.bonfire !== 'object') {
      this.bonfire = { totalCount: 1500, completedCount: 1, stageThresholds: BONFIRE_STAGE_THRESHOLDS.slice() };
    }
    this.bonfire.totalCount = (Number(this.bonfire.totalCount) || 0) + addVal;
    const thresholds = Array.isArray(this.bonfire.stageThresholds) && this.bonfire.stageThresholds.length === 4
      ? this.bonfire.stageThresholds
      : BONFIRE_STAGE_THRESHOLDS;
    let stagesDone = 0;
    for (const th of thresholds) {
      if (this.bonfire.totalCount >= th) stagesDone += 1;
    }
    this.bonfire.completedCount = Math.max(Number(this.bonfire.completedCount) || 0, stagesDone);
    this.scheduleSave();
    return { addVal, totalCount: this.bonfire.totalCount, completedCount: this.bonfire.completedCount, thresholds };
  }

  addExp(account, addExp) {
    const gain = Math.max(0, Math.round(Number(addExp) || 0));
    if (gain <= 0) return { leveledUp: false, prevLevel: account.level, level: account.level, exp: account.exp, graduated: null };
    const prevLevel = Number(account.level) || 1;
    account.exp = (Number(account.exp) || 0) + gain;
    while (account.level < 40) {
      const req = this._needExpForNextLevel(account.level);
      if (req > 0 && account.exp >= req) {
        account.exp -= req;
        account.level += 1;
      } else {
        break;
      }
    }
    let graduated = null;
    let updatedQuests = [];
    if (account.level > prevLevel) {
      const lvRes = this._onAccountLevelUp(account, prevLevel, account.level);
      graduated = lvRes.graduated;
      updatedQuests = Array.isArray(lvRes.updatedQuests) ? lvRes.updatedQuests : [];
    }
    this.scheduleSave();
    return { leveledUp: account.level > prevLevel, prevLevel, level: account.level, exp: account.exp, graduated, updatedQuests };
  }

  addMilExp(account, delta) {
    const gain = Math.max(0, Math.round(Number(delta) || 0));
    if (!account || gain <= 0) {
      return {
        milLeveledUp: false,
        milLevel: account ? account.milLevel : 1,
        milExp: account ? account.milExp : 0,
        starChanged: false,
        militaryStar: account ? account.militaryStar : 0,
      };
    }
    const prevMilLv = Number(account.milLevel) || 1;
    const prevStar = Number(account.militaryStar) || 0;
    account.milExp = (Number(account.milExp) || 0) + gain;

    let nextMilLv = prevMilLv;
    let nextStar = prevStar;
    if (this.gameData && typeof this.gameData.getMilitaryRankForExp === 'function') {
      try {
        const r = this.gameData.getMilitaryRankForExp(account.milExp);
        if (r && typeof r === 'object') {
          const rankId = Number(r.rankId || r.nRankId || r.level || 0);
          const star = Number(r.star || r.nTankStar || 0);
          if (rankId > nextMilLv) nextMilLv = Math.min(40, rankId);
          if (star > nextStar) nextStar = star;
        } else if (Number(r) > nextMilLv) {
          nextMilLv = Math.min(40, Number(r));
        }
      } catch (_) {}
    }
    // Smooth fallback curve so milLevel and stars reliably progress
    const curveLv = Math.min(40, Math.max(1, 1 + Math.floor(account.milExp / 500)));
    if (curveLv > nextMilLv) nextMilLv = curveLv;
    const curveStar = Math.max(prevStar, Math.floor(nextMilLv / 2));
    if (curveStar > nextStar) nextStar = curveStar;

    account.milLevel = nextMilLv;
    account.militaryStar = nextStar;
    this.scheduleSave();
    return {
      milLeveledUp: nextMilLv > prevMilLv,
      prevMilLv,
      milLevel: account.milLevel,
      milExp: account.milExp,
      starChanged: nextStar !== prevStar,
      militaryStar: account.militaryStar,
    };
  }

  // ---- Helper / Pet Power Calculation ----
  getActiveHelper(account) {
    if (!account) return null;
    const bag = this.getBag(account, 5);
    if (!bag.length) return null;
    if (account.battleHelperUuid) {
      const match = bag.find((it) => it.m_itemUuid === account.battleHelperUuid);
      if (match) return match;
    }
    return null;
  }

  computeHelperScore(helperItem) {
    if (!helperItem) return 0;
    const lv = Math.max(1, Number(helperItem.m_level) || 1);
    const up = Math.max(0, Number(helperItem.m_upLevel) || 0);
    const rank = Math.max(0, Number(helperItem.m_rank) || 0);
    const apt = 15;
    const levelFactor = 1 + lv * 0.05;
    return Math.floor(1000 * levelFactor * (1 + (apt * 4) / 50) * (1.025 + (rank * rank) / 120 + rank / 12 + 0.0125 * up));
  }

  computeAccountPower(account) {
    if (!account) return 1000;
    const activeTank = this.getActiveTank(account);
    if (activeTank && this.gameData && typeof this.gameData.computeTankBattleStats === 'function') {
      try {
        const calc = this.gameData.computeTankBattleStats(activeTank, this.buildPlayerProgression(account, activeTank));
        if (calc && Number(calc.combatPower) > 0) {
          return Math.round(calc.combatPower);
        }
      } catch (_) {}
    }
    const helper = this.getActiveHelper(account) || this.getBag(account, 5)[0] || null;
    const helperScore = this.computeHelperScore(helper);
    const tankScore = activeTank ? activeTank.m_level * 200 + activeTank.m_stthLevel * 60 : 1000;
    return Math.max(500, helperScore + tankScore + (account.level || 1) * 50);
  }

  // ---- PVE Cities & Records ----
  getPveCityCatalog() {
    if (this.gameData && typeof this.gameData.getCities === 'function') {
      const rows = this.gameData.getCities();
      if (Array.isArray(rows) && rows.length > 0) return rows;
    }
    return DEFAULT_PVE_CITIES;
  }

  findCityByMapId(mapId) {
    const mid = Number(mapId);
    const catalog = this.getPveCityCatalog();
    for (const c of catalog) {
      if (Number(c.mapId) === mid) return { city: c, hard: false };
      if (Number(c.heroMapId) === mid && mid > 0) return { city: c, hard: true };
    }
    return null;
  }

  getPveCitiesSnapshot(account) {
    const catalog = this.getPveCityCatalog();
    const prog = (account && account.pveCities) || {};
    const out = [];
    for (const c of catalog) {
      const cid = Number(c.id);
      const st = prog[String(cid)] || { clears: 0, bestGrade: 0, hardClears: 0, hardGrade: 0, diffPass: 0, resetTime: 0 };
      const preId = Number(c.preId || 0);
      const preCleared = preId === 0 || (prog[String(preId)] && prog[String(preId)].clears > 0);
      // Unlock all Chapter 1-3 or preCleared so players can enjoy PVE freely
      const unlocked = preCleared || cid <= 10500 || st.clears > 0;
      const flags =
        (unlocked ? 15 : 7) |
        (st.clears > 0 ? 16 : 0) |
        (st.hardClears > 0 ? 32 : 0);
      out.push({
        m_cityId: cid,
        m_value: flags,
        m_bEvalEasy: st.bestGrade || 0,
        m_bEvalDiff: st.hardGrade || 0,
        m_nDiffPass: st.diffPass || 0,
        m_nResetTime: st.resetTime || 0,
      });
    }
    return out;
  }

  recordPveClear(account, mapId, won, grade = 7, durationSec = 45, teamPlayers = []) {
    if (!account) return null;
    const found = this.findCityByMapId(mapId);
    if (won && found) {
      const cid = String(found.city.id);
      if (!account.pveCities[cid]) {
        account.pveCities[cid] = { clears: 0, bestGrade: 0, hardClears: 0, hardGrade: 0, diffPass: 0, resetTime: 0 };
      }
      const st = account.pveCities[cid];
      if (found.hard) {
        st.hardClears += 1;
        st.hardGrade = Math.max(st.hardGrade || 0, Math.min(7, Math.max(3, grade)));
        st.diffPass += 1;
      } else {
        st.clears += 1;
        st.bestGrade = Math.max(st.bestGrade || 0, Math.min(7, Math.max(3, grade)));
      }
      // Update fastest server record for mapId
      const mk = String(mapId);
      const prev = this.pveRecords[mk];
      const use = Math.max(5, Math.round(Number(durationSec) || 45));
      if (!prev || use < prev.useSec) {
        const players = teamPlayers.length > 0
          ? teamPlayers.map((p) => ({ oid: p.accountOid, uuid: p.charUuid, name: p.name }))
          : [{ oid: account.accountOid, uuid: account.charUuid, name: account.name }];
        this.pveRecords[mk] = { passTime: nowSec(), useSec: use, players };
      }
      this.scheduleSave();
      return found.city.id;
    }
    return null;
  }

  getPveRecord(mapId) {
    return this.pveRecords[String(mapId)] || { passTime: 0, useSec: 0, players: [] };
  }

  // ---- World Boss Persistence ----
  advanceWorldBoss(nowMs = Date.now()) {
    const wb = this.worldBoss;
    if (wb.closedMs === null && (wb.hp <= 0 || nowMs >= wb.endMs)) {
      wb.closedMs = Math.min(nowMs, wb.endMs);
      wb.nextMs = wb.closedMs + WORLD_BOSS_INTERMISSION_MS;
      this.scheduleSave();
    }
    if (wb.closedMs !== null && nowMs >= wb.nextMs) {
      this.worldBoss = this._createFreshWorldBoss((wb.roundId || 1) + 1);
      this.scheduleSave();
    }
    return this.worldBoss;
  }

  getWorldBossRanking() {
    const wb = this.advanceWorldBoss();
    const list = Object.values(wb.scores || {});
    list.sort((a, b) => (b.damage - a.damage) || (a.attained - b.attained) || (a.oid - b.oid));
    return list;
  }

  recordWorldBossDamage(players = [], deltaDamage = 0) {
    const wb = this.advanceWorldBoss();
    if (wb.closedMs !== null) {
      return { wb, ranking: this.getWorldBossRanking(), justDefeated: false, lastHitOid: Number(wb.lastHitOid || 0) };
    }
    const playerList = Array.isArray(players) ? players : [];
    const totalHarmWeight = playerList.reduce((sum, p) => sum + Math.max(0, Number(p && p.harm) || 0), 0);
    const incomingDelta = Math.max(0, Math.round(Number(deltaDamage) || 0));
    let totalDelta = 0;
    let lastDamagerOid = 0;
    for (const p of playerList) {
      if (!p || !p.accountOid) continue;
      let added = 0;
      if (p.deltaDamage != null) {
        added = Math.max(0, Math.round(Number(p.deltaDamage) || 0));
      } else if (incomingDelta > 0) {
        if (playerList.length === 1) {
          added = incomingDelta;
        } else {
          const w = Math.max(0, Number(p.harm) || 0);
          added = totalHarmWeight > 0 ? Math.max(1, Math.round((incomingDelta * w) / totalHarmWeight)) : Math.round(incomingDelta / playerList.length);
        }
      } else {
        const dmg = Math.max(0, Math.round(Number(p.harm) || 0));
        const prev = wb.scores[String(p.accountOid)];
        const prevDmg = prev ? prev.damage : 0;
        added = p.cumulative === true ? Math.max(0, dmg - prevDmg) : dmg;
      }
      if (added <= 0) continue;
      const credit = Math.min(added, wb.hp);
      if (credit <= 0) continue;
      const key = String(p.accountOid);
      const prev = wb.scores[key];
      const prevDmg = prev ? prev.damage : 0;
      wb.hp = Math.max(0, wb.hp - credit);
      wb.revision += 1;
      totalDelta += credit;
      lastDamagerOid = Number(p.accountOid);
      wb.scores[key] = {
        oid: Number(p.accountOid),
        uuid: String(p.charUuid || `char-${p.accountOid}`),
        name: String(p.name || `Player${p.accountOid}`),
        damage: prevDmg + credit,
        attained: wb.revision,
      };
      if (wb.hp <= 0) {
        wb.lastHitOid = lastDamagerOid;
        break;
      }
    }
    if (totalDelta === 0 && incomingDelta > 0 && wb.hp > 0) {
      wb.hp = Math.max(0, wb.hp - incomingDelta);
      wb.revision += 1;
    }
    let justDefeated = false;
    if (wb.hp <= 0 && wb.closedMs === null) {
      if (!wb.lastHitOid && lastDamagerOid) wb.lastHitOid = lastDamagerOid;
      justDefeated = true;
      this.advanceWorldBoss();
    }
    this.scheduleSave();
    return {
      wb: this.worldBoss,
      ranking: this.getWorldBossRanking(),
      justDefeated,
      lastHitOid: Number((this.worldBoss && this.worldBoss.lastHitOid) || lastDamagerOid || 0),
    };
  }

  // ---- Guild / Clan Persistence ----
  getGuildById(gid) {
    return this.guilds.get(Number(gid)) || null;
  }

  getGuildByName(name) {
    const needle = String(name || '').trim().toLowerCase();
    if (!needle) return null;
    for (const g of this.guilds.values()) {
      if (g.name.toLowerCase() === needle) return g;
    }
    return null;
  }

  getTeamById(tid) {
    const id = Number(tid);
    for (const g of this.guilds.values()) {
      const t = g.teams.find((x) => Number(x.id) === id);
      if (t) return { guild: g, team: t };
    }
    return null;
  }

  getMemberGuild(oid) {
    const id = Number(oid);
    for (const g of this.guilds.values()) {
      const m = g.members.find((x) => Number(x.oid) === id);
      if (m) {
        const team = g.teams.find((t) => Number(t.id) === Number(m.teamId)) || g.teams[0] || null;
        return { guild: g, team, member: m };
      }
    }
    return null;
  }

  _guildMaxTeams(level) {
    if (this.gameData && typeof this.gameData.getGuildLevel === 'function') {
      const row = this.gameData.getGuildLevel(level);
      if (row && Number(row.teamCount || row.nTeamCount) > 0) return Number(row.teamCount || row.nTeamCount);
    }
    return Math.min(10, 2 + Math.max(1, Number(level) || 1));
  }

  _guildUpgradeCost(level) {
    if (this.gameData && typeof this.gameData.getGuildLevel === 'function') {
      const row = this.gameData.getGuildLevel(level);
      if (row && Number(row.nextCoin || row.iNextCoin) > 0) return Number(row.nextCoin || row.iNextCoin);
    }
    return Number(level) >= 10 ? 0 : Number(level) * 5000;
  }

  createGuild(account, guildName, teamName) {
    if (this.getMemberGuild(account.accountOid)) {
      return { ok: false, error: 'Bạn đã ở trong một Guild.' };
    }
    const gName = String(guildName || '').trim().slice(0, 12);
    const tName = String(teamName || '').trim().slice(0, 12);
    if (!gName || !tName) {
      return { ok: false, error: 'Tên Guild và tên Đội không được để trống.' };
    }
    if (this.getGuildByName(gName)) {
      return { ok: false, error: 'Tên Guild đã có người sử dụng.' };
    }
    for (const g of this.guilds.values()) {
      if (g.teams.some((t) => t.name.toLowerCase() === tName.toLowerCase())) {
        return { ok: false, error: 'Tên Đội đã có người sử dụng.' };
      }
    }

    const now = nowSec();
    const gid = this.nextGuildId++;
    const tid = this.nextTeamId++;
    const guild = this._normalizeGuild({
      id: gid,
      name: gName,
      level: 1,
      coin: 5000,
      leaderOid: account.accountOid,
      viceOid: 0,
      created: now,
      settings: 1, // auto-join enabled by default for easy LAN play
      minLevel: 1,
      minLadder: 0,
      notice: `Chào mừng đến Quân Đoàn ${gName}!`,
      recruit: `Tuyển thành viên Quân Đoàn ${gName}!`,
      channel: '',
      research: {},
      teams: [
        {
          id: tid,
          guildId: gid,
          name: tName,
          leaderOid: account.accountOid,
          created: now,
          level: 1,
          coin: 2000,
          glory: 0,
          merit: 2000,
          pveOpen: 1,
        },
      ],
      members: [
        {
          oid: account.accountOid,
          teamId: tid,
          joined: now,
          transferred: 0,
          merit: 2000,
          allMerit: 2000,
        },
      ],
      applications: [],
      invites: [],
    });
    this.guilds.set(gid, guild);
    this.scheduleSave();
    return { ok: true, guild, team: guild.teams[0] };
  }

  createGuildTeam(account, teamName) {
    const mg = this.getMemberGuild(account.accountOid);
    if (!mg) return { ok: false, error: 'Bạn chưa tham gia Guild.' };
    const { guild } = mg;
    if (guild.leaderOid !== account.accountOid && guild.viceOid !== account.accountOid) {
      return { ok: false, error: 'Chỉ chủ hội hoặc phó hội mới được tạo đội.' };
    }
    const clean = String(teamName || '').trim().slice(0, 12);
    if (!clean) return { ok: false, error: 'Tên đội không hợp lệ.' };
    for (const g of this.guilds.values()) {
      if ((g.teams || []).some((t) => String(t.name || '').toLowerCase() === clean.toLowerCase())) {
        return { ok: false, error: 'Tên Đội đã có người sử dụng.' };
      }
    }
    if (guild.teams.length >= this._guildMaxTeams(guild.level)) {
      return { ok: false, error: 'Guild đã đủ số đội tối đa cho cấp hiện tại.' };
    }
    if (Number(guild.coin || 0) < 10000) {
      return { ok: false, error: 'Quỹ Quân Đoàn cần ít nhất 10.000 để tạo Đội mới.' };
    }
    guild.coin -= 1000;
    const tid = this.nextTeamId++;
    const team = {
      id: tid,
      guildId: guild.id,
      name: clean,
      leaderOid: 0,
      created: nowSec(),
      level: 1,
      coin: 1000,
      glory: 0,
      merit: 0,
      pveOpen: 1,
    };
    guild.teams.push(team);
    this.scheduleSave();
    return { ok: true, guild, team };
  }

  joinGuild(account, gid, tid = 0, bypassChecks = false) {
    if (this.getMemberGuild(account.accountOid)) {
      return { ok: false, error: 'Nhân vật đã ở trong một Guild.' };
    }
    const guild = this.getGuildById(gid);
    if (!guild) return { ok: false, error: 'Guild không tồn tại.' };
    if (!bypassChecks && (guild.settings & 2)) {
      return { ok: false, error: 'Guild đang đóng tuyển thành viên.' };
    }
    if (!bypassChecks && account.level < guild.minLevel) {
      return { ok: false, error: `Cần đạt cấp ${guild.minLevel} để vào Guild.` };
    }
    if (!bypassChecks && Number(guild.minLadder || 0) > 0) {
      const mySection = Number(
        (account.stats && account.stats.eloSectionId) ||
          this._computeEloSection(account.stats && account.stats.elo)
      );
      if (mySection < Number(guild.minLadder)) {
        return { ok: false, error: `Cần đạt bậc Xếp Hạng ${guild.minLadder} trở lên để vào Guild.` };
      }
    }
    let team = tid ? guild.teams.find((t) => Number(t.id) === Number(tid)) : null;
    if (!team) {
      // Pick team with fewest members
      const sorted = [...guild.teams].sort((a, b) => {
        const ca = guild.members.filter((m) => m.teamId === a.id).length;
        const cb = guild.members.filter((m) => m.teamId === b.id).length;
        return ca - cb || a.id - b.id;
      });
      team = sorted[0];
    }
    if (!team) return { ok: false, error: 'Guild chưa có đội.' };
    if (guild.members.filter((m) => m.teamId === team.id).length >= 10) {
      return { ok: false, error: 'Đội đã đủ 10 thành viên.' };
    }
    const member = {
      oid: account.accountOid,
      teamId: team.id,
      joined: nowSec(),
      transferred: 0,
      merit: 500,
      allMerit: 500,
    };
    guild.members.push(member);
    if (!Number(team.leaderOid)) {
      team.leaderOid = account.accountOid;
    }
    // Clean applications and invites across all guilds
    for (const g of this.guilds.values()) {
      g.applications = g.applications.filter((a) => Number(a.oid) !== account.accountOid);
      g.invites = g.invites.filter((iv) => Number(iv.oid) !== account.accountOid);
    }
    account.guildAccount.joinedDay = todayKey();
    this.scheduleSave();
    return { ok: true, guild, team, member };
  }

  leaveOrKickGuildMember(actorAcc, targetOid, isKick = false) {
    const mg = this.getMemberGuild(targetOid);
    if (!mg) return { ok: false, error: 'Thành viên không ở trong Guild.' };
    const { guild, member } = mg;
    if (isKick) {
      const actorMg = this.getMemberGuild(actorAcc.accountOid);
      if (!actorMg || actorMg.guild.id !== guild.id) return { ok: false, error: 'Không cùng Guild.' };
      const allowed =
        actorAcc.accountOid === guild.leaderOid ||
        (actorAcc.accountOid === guild.viceOid && targetOid !== guild.leaderOid) ||
        (actorMg.team && actorMg.team.leaderOid === actorAcc.accountOid && actorMg.member.teamId === member.teamId && targetOid !== guild.leaderOid && targetOid !== guild.viceOid);
      if (!allowed || targetOid === actorAcc.accountOid) {
        return { ok: false, error: 'Bạn không có quyền đuổi thành viên này.' };
      }
    } else if (targetOid === guild.leaderOid && guild.members.length > 1) {
      return { ok: false, error: 'Hãy chuyển chức chủ hội trước khi rời Guild.' };
    }
    const remainingOids = guild.members.map((m) => m.oid);
    guild.members = guild.members.filter((m) => Number(m.oid) !== Number(targetOid));
    if (guild.viceOid === targetOid) guild.viceOid = 0;
    for (const t of guild.teams) {
      if (t.leaderOid === targetOid) t.leaderOid = 0;
    }
    let dissolved = false;
    if (guild.members.length === 0) {
      this.guilds.delete(guild.id);
      // Clean up territory ownership and league enrollments referencing the dissolved guild/teams
      if (this.territories && typeof this.territories === 'object') {
        for (const slotKey of Object.keys(this.territories)) {
          const entry = this.territories[slotKey];
          if (entry && Number(entry.guildId) === Number(guild.id)) {
            delete this.territories[slotKey];
          }
        }
      }
      if (this.league && this.league.enrolled && typeof this.league.enrolled === 'object') {
        const dissolvedTeamIds = new Set((guild.teams || []).map((t) => Number(t.id)));
        for (const sid of Object.keys(this.league.enrolled)) {
          const list = this.league.enrolled[sid];
          if (Array.isArray(list)) {
            this.league.enrolled[sid] = list.filter((tid) => !dissolvedTeamIds.has(Number(tid)));
          }
        }
      }
      dissolved = true;
    }
    this.scheduleSave();
    return { ok: true, guild, dissolved, affectedOids: remainingOids };
  }

  // ---- Guild HTTP Query Helpers (matching guild_protocol.py) ----
  buildGuildListRow(guild) {
    const leaderAcc = this.getAccountById(guild.leaderOid);
    const leader = leaderAcc || { name: 'Leader', level: 30, vipPoints: 50000 };
    const vip = this._getAccountVipTimes(leaderAcc);
    return {
      guild_id: guild.id,
      guild_name: guild.name,
      guild_leader: leader.name,
      guild_leader_level: leader.level,
      guild_leader_mil_level: leader.milLevel || 0,
      guild_leader_vippoint: leader.vipPoints || 0,
      guild_leader_vip: vip.vipTime,
      guild_leader_super_vip: vip.superVipTime,
      guild_number: guild.members.length,
      guild_maxnum: 10 * this._guildMaxTeams(guild.level),
      guild_level: guild.level,
      guild_coin: guild.coin,
      guild_active: guild.members.length * 100,
      guild_level_limit: guild.minLevel,
      guild_ladder_limit: guild.minLadder,
      guild_notice: guild.recruit || guild.notice,
      auto_join: Boolean(guild.settings & 1),
    };
  }

  getGuildRank(guildId) {
    const gid = Number(guildId) || 0;
    if (!gid) return 0;
    const sorted = Array.from(this.guilds.values()).sort((a, b) => (b.level - a.level) || (b.coin - a.coin) || (a.id - b.id));
    const idx = sorted.findIndex((g) => Number(g.id) === gid);
    return idx >= 0 ? idx + 1 : 0;
  }

  getTeamRank(teamId) {
    const tid = Number(teamId) || 0;
    if (!tid) return 0;
    const all = [];
    for (const g of this.guilds.values()) {
      for (const t of g.teams || []) all.push({ guild: g, team: t });
    }
    all.sort((a, b) => (b.team.level - a.team.level) || (b.team.merit - a.team.merit) || (a.team.id - b.team.id));
    const idx = all.findIndex((e) => Number(e.team.id) === tid);
    return idx >= 0 ? idx + 1 : 0;
  }

  getTeamPlaceSummary(teamId) {
    const found = this.getTeamById(teamId);
    if (!found) {
      return { rank: 0, place: 0, score: 0, wins: 0, loses: 0, glory: 0, merit: 0 };
    }
    const rank = this.getTeamRank(found.team.id);
    const t = found.team;
    const glory = Number(t.glory || 0);
    const merit = Number(t.merit || 0);
    return {
      rank,
      place: rank,
      team_id: t.id,
      team_name: t.name,
      score: glory + merit,
      wins: Number(t.wins || 0),
      loses: Number(t.loses || 0),
      glory,
      merit,
    };
  }

  buildGuildDetail(guild) {
    const leader = this.getAccountById(guild.leaderOid) || { name: '' };
    const guildRank = this.getGuildRank(guild.id);
    const allTeams = guild.teams.map((t) => {
      const tLeader = t.leaderOid ? this.getAccountById(t.leaderOid) : null;
      const vip = this._getAccountVipTimes(tLeader);
      return {
        nTeamId: t.id,
        szTeamName: t.name,
        szTeamLeader: tLeader ? tLeader.name : '',
        nTeamLeaderLevel: tLeader ? tLeader.level : 0,
        nTeamPlace: this.getTeamRank(t.id),
        nTeamNumMember: guild.members.filter((m) => m.teamId === t.id).length,
        nTeamLeaderViptime: vip.vipTime,
        nTeamLeaderSuperViptime: vip.superVipTime,
        nTeamLeaderVippoint: tLeader ? tLeader.vipPoints || 0 : 0,
      };
    });
    return {
      nGuildId: guild.id,
      szGuildName: guild.name,
      szGuildLeader: leader.name,
      nGuildNumMember: guild.members.length,
      nGuildLv: guild.level,
      nGuildRank: guildRank,
      allTeams,
    };
  }

  buildTeamRow(guild, team, rank = 0) {
    const leader = team.leaderOid ? this.getAccountById(team.leaderOid) : null;
    const vip = this._getAccountVipTimes(leader);
    return {
      rank,
      team_id: team.id,
      team_name: team.name,
      team_level: team.level,
      team_leader: leader ? leader.name : '',
      team_leader_level: leader ? leader.level : 0,
      team_leader_mil_level: leader ? leader.milLevel || 0 : 0,
      team_leader_vip: vip.vipTime,
      team_leader_super_vip: vip.superVipTime,
      team_leader_vippoint: leader ? leader.vipPoints || 0 : 0,
      team_glory: team.glory || 0,
      team_coin: team.coin || 0,
      team_merit: team.merit || 0,
      guild_name: guild.name,
      team_place: rank,
      team_honor: team.glory || 0,
      team_score: (team.glory || 0) + (team.merit || 0),
      team_wins: Number(team.wins || 0),
      team_loses: Number(team.loses || 0),
      team_leader_yl: 0,
      team_leader_iyy: 0,
      team_leader_ihy: 0,
      team_leader_bl: 0,
      team_leader_iyb: 0,
      team_leader_ihb: 0,
    };
  }

  findGuildsByKeyword(keyword) {
    const kw = String(keyword || '').trim().toLowerCase();
    const all = Array.from(this.guilds.values()).sort((a, b) => a.id - b.id);
    if (!kw) return all;
    return all.filter((g) => String(g.name || '').toLowerCase().includes(kw));
  }

  queryGuildJoinList(page = 0, limit = 10, charFilter = '', keyword = '') {
    let list = Array.from(this.guilds.values()).sort((a, b) => a.id - b.id);
    if (charFilter) {
      const acc = this.getAccountByUuid(charFilter) || this.getAccountByName(charFilter);
      if (acc) {
        const mySection = Number(
          (acc.stats && acc.stats.eloSectionId) ||
            this._computeEloSection(acc.stats && acc.stats.elo)
        );
        list = list.filter(
          (g) => !(g.settings & 2) && acc.level >= g.minLevel && (Number(g.minLadder || 0) <= 0 || mySection >= Number(g.minLadder))
        );
      }
    }
    const kw = String(keyword || '').trim().toLowerCase();
    if (kw) {
      list = list.filter((g) => String(g.name || '').toLowerCase().includes(kw));
    }
    const p = Math.max(0, Number(page) || 0);
    const lim = Math.max(1, Math.min(100, Number(limit) || 10));
    return {
      amount: list.length,
      datas: list.slice(p * lim, (p + 1) * lim).map((g) => this.buildGuildListRow(g)),
    };
  }

  queryGuildRankList(page = 1, limit = 10) {
    const sorted = Array.from(this.guilds.values()).sort((a, b) => (b.level - a.level) || (b.coin - a.coin) || (a.id - b.id));
    const p = Math.max(1, Number(page) || 1);
    const lim = Math.max(1, Math.min(100, Number(limit) || 10));
    const rows = sorted.map((g, i) => ({
      ...this.buildGuildListRow(g),
      rank: i + 1,
      guild_teamlevel: g.teams.reduce((sum, t) => sum + (t.level || 1), 0),
      guild_month_liveness: g.members.length * 500,
      guild_leader_yl: 0,
      guild_leader_iyy: 0,
      guild_leader_ihy: 0,
      guild_leader_bl: 0,
      guild_leader_iyb: 0,
      guild_leader_ihb: 0,
    }));
    return {
      amount: rows.length,
      datas: rows.slice((p - 1) * lim, p * lim),
    };
  }

  queryTeamRankList(page = 1, limit = 10) {
    const all = [];
    for (const g of this.guilds.values()) {
      for (const t of g.teams) all.push({ guild: g, team: t });
    }
    all.sort((a, b) => (b.team.level - a.team.level) || (b.team.merit - a.team.merit) || (a.team.id - b.team.id));
    const p = Math.max(1, Number(page) || 1);
    const lim = Math.max(1, Math.min(100, Number(limit) || 10));
    const rows = all.map((e, i) => this.buildTeamRow(e.guild, e.team, i + 1));
    return {
      amount: rows.length,
      datas: rows.slice((p - 1) * lim, p * lim),
    };
  }

  queryTeamMembers(tid) {
    const found = this.getTeamById(tid);
    if (!found) return [];
    const { guild, team } = found;
    return guild.members
      .filter((m) => Number(m.teamId) === Number(team.id))
      .map((m) => {
        const acc = this.getAccountById(m.oid);
        if (!acc) return null;
        let post = 0;
        if (guild.leaderOid === m.oid) post = 10;
        else if (guild.viceOid === m.oid) post = 9;
        else if (team.leaderOid === m.oid) post = 5;
        const vip = this._getAccountVipTimes(acc);
        return {
          char_uuid: acc.charUuid,
          char_name: acc.name,
          char_level: acc.level,
          char_oid: acc.accountOid,
          team_post: post,
          team_name: team.name,
          char_elo: (acc.stats && acc.stats.elo) || 1500,
          team_merit: m.merit || 0,
          char_viptime: vip.vipTime,
          char_superviptime: vip.superVipTime,
          char_vippoints: acc.vipPoints || 0,
          elo_section_id: (acc.stats && acc.stats.eloSectionId) || 11,
        };
      })
      .filter(Boolean);
  }

  // ---- Challenge Arena Helpers ----
  getChallengeEnemies(account) {
    const myRank = (account.challenge && account.challenge.rank) || 10;
    const pool = [];
    // Add real accounts first
    for (const acc of this.accountsById.values()) {
      if (acc.accountOid === account.accountOid) continue;
      const helper = this.getActiveHelper(acc) || this.getBag(acc, 5)[0] || {};
      const tank = this.getActiveTank(acc) || { m_tpltId: 10000001, m_level: 5, m_externalId: 123 };
      const ch = acc.challenge || {};
      pool.push({
        oid: acc.accountOid,
        uuid: acc.charUuid,
        name: acc.name,
        avatar: acc.avatarId,
        item: helper.m_templateId || 4440004,
        level: helper.m_level || 1,
        up_level: helper.m_upLevel || 0,
        grade: helper.m_rank || 0,
        up_cost: helper.m_upCost || 0,
        grade_cost: helper.m_rankCost || 0,
        tank_level: tank.m_level || 5,
        tank_id: tank.m_tpltId || 10000001,
        external: tank.m_externalId || 123,
        seq_win: ch.seqWin || 0,
        win: ch.win || 0,
        lose: ch.lose || 0,
        rank: ch.rank || 12,
        atk: this.computeAccountPower(acc),
      });
    }
    // Fill with NPCs
    for (const npc of CHALLENGE_NPCS) {
      if (!pool.some((e) => e.rank === npc.rank)) {
        pool.push({ ...npc, up_cost: 0, grade_cost: 0 });
      }
    }
    pool.sort((a, b) => a.rank - b.rank);
    // Pick up to 5 enemies near/above player's rank
    const above = pool.filter((e) => e.rank < myRank).slice(-4);
    const below = pool.filter((e) => e.rank > myRank).slice(0, Math.max(1, 5 - above.length));
    const chosen = [...above, ...below].slice(0, 5);
    return chosen.length ? chosen : pool.slice(0, 5);
  }

  // ---- Private Chat Persistence ----
  addPrivateMessage(fromOid, toOid, text, paramVec = '') {
    const msg = {
      id: this.nextPmId++,
      from: Number(fromOid),
      to: Number(toOid),
      text: String(text || '').slice(0, 500),
      at: nowSec(),
      readByTo: false,
    };
    const cleanParam = String(paramVec || '').trim().slice(0, 512);
    if (cleanParam) msg.paramVec = cleanParam;
    this.privateMessages.push(msg);
    if (this.privateMessages.length > 2000) {
      this.privateMessages = this.privateMessages.slice(-2000);
    }
    this.scheduleSave();
    return msg;
  }

  queryPrivateList(myOid) {
    const me = Number(myOid);
    const byPeer = new Map();
    for (const m of this.privateMessages) {
      if (m.from !== me && m.to !== me) continue;
      const peer = m.from === me ? m.to : m.from;
      const rec = byPeer.get(peer) || { peer, unread: 0, last: null };
      if (m.to === me && !m.readByTo) rec.unread++;
      if (!rec.last || m.id > rec.last.id) rec.last = m;
      byPeer.set(peer, rec);
    }
    const items = [];
    for (const rec of byPeer.values()) {
      const peerAcc = this.getAccountById(rec.peer);
      items.push({
        peer: rec.peer,
        name: peerAcc ? peerAcc.name : `Player${rec.peer}`,
        avatar: peerAcc ? peerAcc.avatarId : 2801001,
        level: peerAcc ? peerAcc.level : 1,
        unread: rec.unread,
        last: {
          id: rec.last.id,
          from: rec.last.from,
          text: rec.last.text,
          at: rec.last.at,
        },
      });
    }
    items.sort((a, b) => b.last.id - a.last.id);
    return items;
  }

  queryPrivateHistory(myOid, peerOid, beforeId = 0, limit = 50) {
    const me = Number(myOid);
    const peer = Number(peerOid);
    let rows = this.privateMessages.filter(
      (m) => ((m.from === me && m.to === peer) || (m.from === peer && m.to === me)) && (beforeId <= 0 || m.id < beforeId)
    );
    if (rows.length > limit) rows = rows.slice(-limit);
    return rows.map((m) => (m.paramVec ? { id: m.id, from: m.from, text: m.text, paramVec: m.paramVec, at: m.at } : { id: m.id, from: m.from, text: m.text, at: m.at }));
  }

  markPrivateRead(myOid, peerOid, uptoId) {
    const me = Number(myOid);
    const peer = Number(peerOid);
    let changed = false;
    for (const m of this.privateMessages) {
      if (m.from === peer && m.to === me && m.id <= uptoId && !m.readByTo) {
        m.readByTo = true;
        changed = true;
      }
    }
    if (changed) this.scheduleSave();
  }

  _computeRewardBonuses(acc, now = nowSec()) {
    let expMult = 1.0;
    let goldMult = 1.0;
    if (!acc) return { expMult, goldMult };

    // Active timed buffs (e.g. double EXP, double Silver/Golden, Material boost)
    const buffs = acc.activeBuffs && typeof acc.activeBuffs === 'object' ? acc.activeBuffs : {};
    let hasExpBuff = false;
    let hasGoldBuff = false;
    for (const [k, expAt] of Object.entries(buffs)) {
      if (Number(expAt || 0) <= now) continue;
      const lk = String(k || '').toLowerCase();
      if (lk.includes('exp') || lk === '1' || lk === 'double_exp') hasExpBuff = true;
      if (lk.includes('gold') || lk.includes('silver') || lk.includes('coin') || lk === '2' || lk === 'double_gold') hasGoldBuff = true;
      if (lk === 'all' || lk === 'vip_boost') {
        hasExpBuff = true;
        hasGoldBuff = true;
      }
    }
    if (hasExpBuff) expMult += 1.0;
    if (hasGoldBuff) goldMult += 1.0;

    // Equipped Avatar & Decor bonus (+10% each, or item-defined bonus if present in gameData)
    const resolveCosmeticPct = (tid, kind) => {
      const id = Number(tid || 0);
      if (id <= 0) return 0;
      if (this.gameData && typeof this.gameData.getItem === 'function') {
        const it = this.gameData.getItem(id);
        if (it) {
          const custom = Number(kind === 'exp' ? (it.expBonusPct || it.addExpPct) : (it.goldBonusPct || it.addGoldPct));
          if (Number.isFinite(custom) && custom > 0) return Math.min(0.5, custom / 100);
        }
      }
      return 0.10;
    };
    if (Number(acc.avatarId || 0) > 0) {
      expMult += resolveCosmeticPct(acc.avatarId, 'exp');
      goldMult += resolveCosmeticPct(acc.avatarId, 'gold');
    }
    if (Number(acc.decorateId || 0) > 0) {
      expMult += resolveCosmeticPct(acc.decorateId, 'exp');
      goldMult += resolveCosmeticPct(acc.decorateId, 'gold');
    }

    return {
      expMult: Math.min(3.5, Math.round(expMult * 100) / 100),
      goldMult: Math.min(3.5, Math.round(goldMult * 100) / 100),
    };
  }

  _advanceAchievements(acc, ctx = {}) {
    if (!acc) return { achievementsChanged: [], honorsAdded: [] };
    if (!acc.achievements || typeof acc.achievements !== 'object') acc.achievements = {};
    if (!Array.isArray(acc.honors)) acc.honors = [];
    const defs = this._getAchievementDefinitions();
    if (!defs.length) return { achievementsChanged: [], honorsAdded: [] };

    const now = nowSec();
    const s = acc.stats || {};
    const ownedPermTanks = this.countOwnedPermanentTanks(acc);
    const friendsCount = Array.isArray(acc.friends) ? acc.friends.length : 0;
    const rouletteCount = Number((acc.stages && acc.stages.rouletteCount) || 0);
    const totalCharge = Number(acc.totalChargeCash || 0);
    const matchKills = Math.max(0, Number(ctx.kills || 0));
    const maxStreak = Math.max(0, Number(ctx.maxStreak || 0));
    const singleMapId = Number(ctx.mapId || 0);
    const achievementsChanged = [];
    const honorsAdded = [];
    const ownedHonorIds = new Set(acc.honors.map((h) => Number((h && (h.nHonorId || h.honor_id || h.id)) || 0)));

    for (const def of defs) {
      const id = Number(def.id || def.nId || 0);
      if (!id) continue;
      const checkType = Number(def.checkType || 0);
      const checkId = Number(def.checkId || 0);
      const checkCount = Math.max(1, Number(def.checkCount || 1));
      const key = String(id);
      let cur = acc.achievements[key];
      if (cur && (cur.state === 3 || cur.state === 4)) continue;

      let progress = null;
      if (checkType === 5) {
        progress = Number(s.totalMatches || 0);
      } else if (checkType === 1) {
        progress = Number(s.wins || 0);
      } else if (checkType === 6) {
        progress = Number(s.losses || 0);
      } else if (checkType === 3) {
        if (ctx.kind === 'battle' && matchKills > 0) progress = matchKills;
      } else if (checkType === 7) {
        if (ctx.kind === 'battle' && maxStreak > 0) progress = maxStreak;
      } else if (checkType === 10) {
        if (ctx.kind === 'battle' && ctx.firstBlood) progress = 1;
      } else if (checkType === 17) {
        progress = totalCharge;
      } else if (checkType === 18) {
        progress = friendsCount;
      } else if (checkType === 19) {
        progress = ownedPermTanks;
      } else if (checkType === 36 && checkId > 0) {
        const t = (acc.tanks || []).find((x) => Number(x.m_tpltId) === checkId && Number(x.m_contType || 0) === 0);
        if (t) progress = Number(t.m_level || 1);
      } else if (checkType === 46 && checkId > 0) {
        if (ctx.kind === 'battle' && ctx.won && singleMapId === checkId) {
          progress = 1;
        }
      } else if (checkType === 105) {
        progress = rouletteCount;
      }

      if (progress === null) continue;
      const nextCount = Math.max(cur ? Number(cur.count || 0) : 0, Math.min(checkCount, Math.floor(progress)));
      const completed = nextCount >= checkCount;
      if (!cur) {
        cur = { id, openTime: now, state: completed ? 3 : 2, count: nextCount };
        acc.achievements[key] = cur;
        if (nextCount > 0 || completed) achievementsChanged.push(cur);
      } else if (nextCount > Number(cur.count || 0) || (completed && cur.state < 3)) {
        cur.count = nextCount;
        if (completed) cur.state = 3;
        achievementsChanged.push(cur);
      }

      const honorId = Number(def.honorId || 0);
      if (completed && honorId > 0 && !ownedHonorIds.has(honorId)) {
        const entry = { nHonorId: honorId, nGainTime: now };
        acc.honors.push(entry);
        ownedHonorIds.add(honorId);
        honorsAdded.push(entry);
      }
    }
    return { achievementsChanged, honorsAdded };
  }

  // ---- Battle result persistence ----
  recordBattleResult(summary) {
    if (!summary || !Array.isArray(summary.players)) return [];
    const now = summary.endedAt || nowSec();
    const matchKey = `m-${summary.sceneId || Date.now()}-${now}`;
    const roomType = Number(summary.roomType || 1);
    const mapIdNum = Number(summary.mapId || 4);
    const isTutorial = Boolean(summary.isTutorial) || (roomType === 4 && TUTORIAL_MAP_IDS.has(mapIdNum));
    const modeSlug =
      summary.modeName ||
      ([3, 4, 8].includes(roomType)
        ? 'pve'
        : roomType === 7 || roomType === 14
        ? 'boss'
        : roomType === 9
        ? 'ranked'
        : roomType === 5 || roomType === 12
        ? 'team'
        : roomType === 100
        ? 'happy'
        : 'normal');

    // Pre-compute Happy FFA placement (1..N) using happyScore (fallback score) & MVP accountOid per camp
    const happyRankByOid = new Map();
    if (modeSlug === 'happy') {
      const ranked = [...summary.players].sort(
        (a, b) =>
          (Number(b.happyScore != null ? b.happyScore : b.score || 0) - Number(a.happyScore != null ? a.happyScore : a.score || 0)) ||
          (Number(b.kills || 0) - Number(a.kills || 0)) ||
          (Number(a.deaths || 0) - Number(b.deaths || 0))
      );
      ranked.forEach((rp, idx) => happyRankByOid.set(Number(rp.accountOid), idx + 1));
    }
    const resolveWon = (rp) =>
      rp.isWin != null
        ? Boolean(rp.isWin)
        : rp.won != null
        ? Boolean(rp.won)
        : summary.winCamp != null && Number(summary.winCamp) > 0
        ? Number(rp.camp) === Number(summary.winCamp)
        : false;
    let mvpWinOid = 0;
    let mvpWinScore = -1;
    let mvpLoseOid = 0;
    let mvpLoseScore = -1;
    for (const rp of summary.players) {
      const rpWin = resolveWon(rp);
      const rpHarm = Number(rp.harm != null ? rp.harm : rp.damageDealt || 0);
      const rpScore = Number(rp.score != null ? rp.score : Number(rp.kills || 0) * 100 + Number(rp.assists || 0) * 40 + Math.floor(rpHarm / 10));
      if (rpWin && rpScore > mvpWinScore) {
        mvpWinScore = rpScore;
        mvpWinOid = Number(rp.accountOid);
      } else if (!rpWin && rpScore > mvpLoseScore) {
        mvpLoseScore = rpScore;
        mvpLoseOid = Number(rp.accountOid);
      }
    }

    const updates = [];
    for (const p of summary.players) {
      if (p.isBot) continue;
      const acc = this.getAccountById(p.accountOid);
      if (!acc) continue;

      const won = resolveWon(p);
      const kills = Number(p.kills || 0);
      const deaths = Number(p.deaths || 0);
      const assists = Number(p.assists || 0);
      const harm = Number(p.harm != null ? p.harm : p.damageDealt || 0);
      const taken = Number(p.damageTaken || 0);
      const heal = Number(p.heal != null ? p.heal : p.healingDone || 0);
      const score = Number(p.happyScore != null && modeSlug === 'happy' ? p.happyScore : (p.score || kills * 100 + assists * 40 + Math.floor(harm / 10)));
      const honorsMask = Number(p.honors || 0);
      const baseExpGain = Math.max(0, Number(p.expGain != null ? p.expGain : won ? 500 : 250));
      const baseGoldGain = Math.max(0, Number(p.goldGain != null ? p.goldGain : won ? 1000 : 500));
      const bonuses = this._computeRewardBonuses(acc, now);
      const expGain = Math.round(baseExpGain * bonuses.expMult);
      const goldGain = Math.round(baseGoldGain * bonuses.goldMult);
      const tankExpGain = Math.max(0, Number(p.tankExpGain != null ? p.tankExpGain : won ? 300 : 150));
      const isRanked = roomType === 9;
      const eloDelta = isRanked ? Number(p.eloDelta != null ? p.eloDelta : won ? 25 : -15) : 0;
      const milExpGain = Math.max(0, Number(p.milExpGain != null ? p.milExpGain : won ? 180 : 80));

      const prevEloSectionId = Number(acc.stats.eloSectionId) || this._computeEloSection(acc.stats.elo);
      acc.stats.totalMatches += 1;
      if (won) acc.stats.wins += 1;
      else acc.stats.losses += 1;
      if (p.escaped) acc.stats.escapes += 1;
      acc.stats.kills += kills;
      acc.stats.deaths += deaths;
      acc.stats.assists += assists;
      acc.stats.totalDamage += harm;
      if (honorsMask & 1) acc.stats.killerKing += 1;
      if (honorsMask & 2) acc.stats.assistKing += 1;
      if (honorsMask & 4) acc.stats.kdaKing += 1;
      if (honorsMask & 8) acc.stats.destroyer += 1;
      if (isRanked) {
        acc.stats.elo = Math.max(800, acc.stats.elo + eloDelta);
        acc.stats.eloSectionId = this._computeEloSection(acc.stats.elo);
      }
      const eloSectionChanged = isRanked && acc.stats.eloSectionId !== prevEloSectionId;

      // Track Guild/Team stats on Team/Territory matches
      const mg = this.getMemberGuild(acc.accountOid);
      if (mg && mg.team && (roomType === 5 || roomType === 12)) {
        mg.team.wins = (Number(mg.team.wins) || 0) + (won ? 1 : 0);
        mg.team.loses = (Number(mg.team.loses) || 0) + (won ? 0 : 1);
        mg.team.glory = (Number(mg.team.glory) || 0) + (won ? 50 : 15);
        mg.team.merit = (Number(mg.team.merit) || 0) + (won ? 100 : 30);
        mg.member.merit = (Number(mg.member.merit) || 0) + (won ? 40 : 15);
        mg.member.allMerit = (Number(mg.member.allMerit) || 0) + (won ? 40 : 15);
      }

      // Activity Fizz & Daily drop counter
      acc.iFizz = Math.min(500, (acc.iFizz || 0) + (won ? 20 : 10));
      acc.iWeekFizz = (acc.iWeekFizz || 0) + (won ? 20 : 10);
      if (acc.stages && Array.isArray(acc.stages.dailyDrops)) {
        const dropIdx = modeSlug === 'pve' ? 4 : modeSlug === 'ranked' ? 2 : 0;
        acc.stages.dailyDrops[dropIdx] = Math.min(3, (acc.stages.dailyDrops[dropIdx] || 0) + 1);
      }

      // Currency, EXP & Military Rank EXP
      acc.currency.m_iGolden = (Number(acc.currency.m_iGolden) || 0) + goldGain;
      const expRes = this.addExp(acc, expGain);
      const milRes = this.addMilExp(acc, milExpGain);

      // Authentic PVE evaluation grade (3..7 on win, 0 on loss; prefers battle_engine summary.pveTotalGrade)
      const pveGrade = modeSlug === 'pve'
        ? (won
            ? Math.max(3, Math.min(7, Number(p.pveTotalGrade || summary.pveTotalGrade || p.grade || summary.pveGrade || (deaths === 0 ? 7 : deaths <= 1 ? 6 : 5))))
            : 0)
        : 0;

      // Update PVE progression on PVE map victory
      let pveCityCleared = null;
      if ([3, 4, 8].includes(roomType) && won) {
        pveCityCleared = this.recordPveClear(
          acc,
          summary.mapId,
          true,
          pveGrade || 5,
          summary.durationSec || 60,
          summary.players.filter((x) => !x.isBot)
        );
      }

      // Update Cosmic Secret Realm progression (7001..7030)
      let cosmicClearedFloor = 0;
      const cosmicFloor = Number(summary.cosmicFloor || (mapIdNum >= 7001 && mapIdNum <= 7030 ? mapIdNum - 7000 : 0));
      if (cosmicFloor >= 1 && cosmicFloor <= 30 && won) {
        cosmicClearedFloor = cosmicFloor;
        acc.cosmic.maxFloor = Math.max(Number(acc.cosmic.maxFloor || 0), cosmicFloor);
        acc.cosmic.clears[String(cosmicFloor)] = (Number(acc.cosmic.clears[String(cosmicFloor)]) || 0) + 1;
        const nextKeyId = 2620000 + Math.min(30, cosmicFloor + 1);
        this.addItem(acc, 2, nextKeyId, 1);
        this.addItem(acc, 3, 3700006, 2);
        this.addItem(acc, 3, 4051001, 5);
      }

      // Clean finish restores +2 reputation (clamped 0..100)
      if (!p.escaped) {
        this.adjustReputation(acc, 2);
      }

      // Territory War (TERRITORY_ROOM = 12): transfer castle ownership on win + mark WAR_QUEST 1200 ready
      let territoryConquered = null;
      let warQuestUpdated = false;
      const territorySlot = Number(summary.territorySlot || 0);
      if ((roomType === 12 || territorySlot > 0) && territorySlot >= 1 && territorySlot <= 15) {
        if (!acc.quests || typeof acc.quests !== 'object') acc.quests = {};
        acc.quests['1200'] = {
          state: 3, // ready to claim on territory_map.gd:342
          count: 1,
          acceptTime: now,
          beginTime: now - 60,
          endTime: now + 86400 * 30,
          changeTime: 0,
        };
        warQuestUpdated = true;
        if (won && mg && mg.guild && !territoryConquered) {
          const updatedCastle = this.setTerritoryOwner(territorySlot, mg.guild, 100);
          if (updatedCastle) {
            territoryConquered = updatedCastle;
          }
        }
      }

      // Progress Master-Apprentice quests on match completion
      this._progressMPQuestsAfterBattle(acc, roomType, won);

      // Progress Achievements & auto-unlock linked Honors
      const achRes = this._advanceAchievements(acc, {
        kind: 'battle',
        won,
        kills,
        maxStreak: Number(p.maxStreak || 0),
        firstBlood: Boolean(p.firstBlood),
        roomType,
        mapId: mapIdNum,
      });

      // Update tank stats & proficiency (+20 win / +10 loss)
      const tankId = Number(p.tankId || 0);
      const tankInst = acc.tanks.find((t) => Number(t.m_tpltId) === tankId);
      if (tankInst) {
        tankInst.m_warCount = (Number(tankInst.m_warCount) || 0) + 1;
        tankInst.m_weekWarCount = (Number(tankInst.m_weekWarCount) || 0) + 1;
        tankInst.m_nExp = (Number(tankInst.m_nExp) || 0) + tankExpGain;
        tankInst.m_proficiencyVal = (Number(tankInst.m_proficiencyVal) || 0) + (won ? 20 : 10);
        tankInst.m_battleGains = (Number(tankInst.m_battleGains) || 0) + (won ? 20 : 10);
      }
      if (tankId > 0) {
        const ts = acc.tankStats[String(tankId)] || {
          matches: 0,
          wins: 0,
          kills: 0,
          assists: 0,
          fightScore: 1000,
        };
        ts.matches += 1;
        if (won) ts.wins += 1;
        ts.kills += kills;
        ts.assists += assists;
        ts.fightScore = Math.max(500, ts.fightScore + (won ? 35 : -10) + kills * 5);
        acc.tankStats[String(tankId)] = ts;
      }

      if (!isTutorial) {
        if (!Array.isArray(acc.recentPlayers)) acc.recentPlayers = [];
        for (const rp of summary.players) {
          if (!rp || rp.isBot) continue;
          const rpOid = Number(rp.accountOid || 0);
          if (!rpOid || rpOid === acc.accountOid) continue;
          const otherAcc = this.getAccountById(rpOid);
          const rpUuid = (otherAcc && otherAcc.charUuid) || String(rp.charUuid || `char-${rpOid}`);
          const rpName = (otherAcc && otherAcc.name) || String(rp.name || `Player ${rpOid}`);
          acc.recentPlayers = acc.recentPlayers.filter((x) => x && Number(x.oid) !== rpOid);
          acc.recentPlayers.unshift({
            oid: rpOid,
            uuid: rpUuid,
            name: rpName,
            at: now,
            mode: modeSlug,
            sameCamp: Number(rp.camp || 0) === Number(p.camp || 0),
          });
        }
        if (acc.recentPlayers.length > 30) {
          acc.recentPlayers = acc.recentPlayers.slice(0, 30);
        }

        const rosterRows = summary.players.map((rp) => {
          const rpOid = Number(rp.accountOid || 0);
          const rpRank = modeSlug === 'happy' ? (Number(rp.rank) || happyRankByOid.get(rpOid) || 0) : 0;
          const isMvp = rpOid > 0 && (rpOid === mvpWinOid || rpOid === mvpLoseOid);
          const rpKills = Number(rp.kills || 0);
          const rpDeaths = Number(rp.deaths || 0);
          const rpAssists = Number(rp.assists || 0);
          const rpHarm = Math.round(Number(rp.harm != null ? rp.harm : rp.damageDealt || 0));
          const rpScore = Number(
            rp.happyScore != null && modeSlug === 'happy'
              ? rp.happyScore
              : (rp.score || rpKills * 100 + rpAssists * 40 + Math.floor(rpHarm / 10))
          );
          return {
            accountOid: rpOid,
            name: rp.name || `Player ${rpOid}`,
            camp: Number(rp.camp || 1),
            tankId: Number(rp.tankId || 10000001),
            kills: rpKills,
            deaths: rpDeaths,
            assists: rpAssists,
            dmg: rpHarm,
            taken: Math.round(Number(rp.damageTaken || 0)),
            heal: Math.round(Number(rp.heal != null ? rp.heal : rp.healingDone || 0)),
            score: rpScore,
            honors: Number(rp.honors || 0),
            mvp: isMvp,
            me: rpOid === acc.accountOid,
            rank: rpRank,
          };
        });

        const myRank = modeSlug === 'happy' ? (Number(p.rank) || happyRankByOid.get(acc.accountOid) || 1) : 0;
        const myGrade = modeSlug === 'pve' ? pveGrade : modeSlug === 'happy' ? myRank : 0;

        const record = {
          key: `${matchKey}-${acc.accountOid}`,
          at: now,
          duration: Number(summary.durationSec || 60),
          mode: modeSlug,
          mapId: mapIdNum,
          tankId: tankId || (this.getActiveTank(acc) ? this.getActiveTank(acc).m_tpltId : 10000001),
          camp: Number(p.camp || 1),
          won,
          kills,
          deaths,
          assists,
          dmg: Math.round(harm),
          taken: Math.round(taken),
          heal: Math.round(heal),
          score,
          silver: goldGain,
          exp: expGain,
          honors: honorsMask,
          mvp: acc.accountOid === mvpWinOid || acc.accountOid === mvpLoseOid,
          rank: myRank,
          grade: myGrade,
          players: rosterRows,
        };
        acc.matchHistory.unshift(record);
        if (acc.matchHistory.length > 50) {
          acc.matchHistory = acc.matchHistory.slice(0, 50);
        }
      }

      updates.push({
        account: acc,
        won,
        kills,
        expGain,
        goldGain,
        leveledUp: expRes.leveledUp,
        graduated: expRes.graduated,
        updatedQuests: expRes.updatedQuests || [],
        milExpGain,
        milLeveledUp: milRes.milLeveledUp,
        milLevel: milRes.milLevel,
        starChanged: milRes.starChanged,
        militaryStar: milRes.militaryStar,
        prevEloSectionId,
        oldEloSectionId: prevEloSectionId,
        newEloSectionId: acc.stats.eloSectionId,
        eloSectionId: acc.stats.eloSectionId,
        eloSectionChanged,
        tankInst,
        eloDelta,
        pveCityCleared,
        cosmicClearedFloor,
        territoryConquered,
        warQuestUpdated,
        achievementsChanged: achRes.achievementsChanged,
        honorsAdded: achRes.honorsAdded,
      });
    }

    this.scheduleSave();
    return updates;
  }

  _getAccountVipTimes(account) {
    if (!account) return { vipLevel: 0, vipTime: 0, superVipTime: 0 };
    const pts = Math.max(0, Number(account.vipPoints) || 0);
    const vipLevel = this.computeVipLevel(pts);
    const rawVip = Math.max(0, Number(account.vipEndTime) || 0);
    const rawSuper = Math.max(0, Number(account.superVipEndTime) || 0);
    return {
      vipLevel,
      vipTime: pts > 0 ? rawVip : 0,
      superVipTime: pts > 0 ? rawSuper : 0,
    };
  }

  // ---- HTTP Response Builders matching client_godot/ui/*.gd ----
  buildObserveChar(account) {
    if (!account) return { state: 0, code: 1 };
    const s = account.stats;
    const repScore = Math.max(0, Math.min(100, Math.round(Number(account.reputation ?? 100))));
    const escPct = `${repScore}%`;
    const techBlock = {
      winmatchs: s.wins,
      escapeprecent: escPct,
      killerkingmatchs: s.killerKing,
      assistkingmatchs: s.assistKing,
      kda_count: s.kdaKing,
      destroyer_count: s.destroyer,
    };

    const charTank = account.tanks.map((t) => {
      const ts = account.tankStats[String(t.m_tpltId)] || {};
      let computedPower = 0;
      if (this.gameData && typeof this.gameData.computeTankBattleStats === 'function') {
        try {
          const calc = this.gameData.computeTankBattleStats(t, this.buildPlayerProgression(account, t));
          if (calc && Number(calc.combatPower) > 0) computedPower = Math.round(calc.combatPower);
        } catch (_) {}
      }
      return {
        tank_tplt_id: t.m_tpltId,
        level: t.m_level,
        winmatchs: ts.wins || 0,
        totalkill: ts.kills || 0,
        totalassist: ts.assists || 0,
        fightScore: computedPower || ts.fightScore || 1000 + t.m_level * 100 + t.m_stthLevel * 20,
        external_id: t.m_externalId,
        halo_id: t.m_haloId || 0,
        skin_frame_type: t.m_skinFrameType || 0,
        proficiency_val: t.m_proficiencyVal || 0,
      };
    });

    const mg = this.getMemberGuild(account.accountOid);
    const helper = this.getActiveHelper(account);
    const activeTank = this.getActiveTank(account);
    const vip = this._getAccountVipTimes(account);
    const coupleRow = (this.love && Array.isArray(this.love.couples)
      ? this.love.couples.find((c) => c.a === account.accountOid || c.b === account.accountOid)
      : null) || null;
    let couple = {};
    if (coupleRow) {
      const partnerId = coupleRow.a === account.accountOid ? coupleRow.b : coupleRow.a;
      const partnerAcc = this.getAccountById(partnerId);
      const days = Math.max(1, Math.floor((nowSec() - (coupleRow.since || nowSec())) / 86400) + 1);
      couple = {
        state: coupleRow.kind || 1,
        days,
        partnerId,
        partnerName: partnerAcc ? partnerAcc.name : `Player${partnerId}`,
        ringTier: coupleRow.ringTier || 0,
      };
    }

    return {
      state: 1,
      code: 0,
      char_uuid: account.charUuid,
      account_oid: account.accountOid,
      account_id: account.accountId,
      displayId: account.accountId,
      char_name: account.name,
      char_sex: Number(account.sex || 1),
      char_level: account.level,
      char_avatar: account.avatarId,
      char_decorate: account.decorateId,
      tank_id: activeTank ? activeTank.m_tpltId : 10000001,
      char_vippoint: account.vipPoints,
      vip_level: vip.vipLevel,
      char_vip_time: vip.vipTime,
      char_super_vip_time: vip.superVipTime,
      gm_level: Number(account.gmLevel || 0),
      gmLevel: Number(account.gmLevel || 0),
      char_charm: s.charm,
      char_romantic: s.romantic,
      couple,
      elo_section_id: s.eloSectionId,
      guild_id: mg ? mg.guild.id : 0,
      guild_name: mg ? mg.guild.name : '',
      guild_level: mg ? mg.guild.level : 0,
      team_id: mg && mg.team ? mg.team.id : 0,
      team_name: mg && mg.team ? mg.team.name : '',
      team_level: mg && mg.team ? mg.team.level : 0,
      char_honors: account.honors,
      equipped_honor_ids: account.honorsWorn,
      char_tech: {
        total: techBlock,
        pvp: techBlock,
        ladderpvp: techBlock,
        league: techBlock,
      },
      char_tank: charTank,
      booster: helper
        ? {
            booster_tid: Number(helper.m_templateId || 0),
            booster_l: Number(helper.m_level || 1),
            booster_ul: Number(helper.m_upLevel || 0),
            booster_r: Number(helper.m_rank || 0),
            booster_rcost: Number(helper.m_rankCost || 0),
            booster_ulcost: Number(helper.m_upCost || 0),
            item_id: Number(helper.m_templateId || 0),
            level: Number(helper.m_level || 1),
            up_level: Number(helper.m_upLevel || 0),
            rank: Number(helper.m_rank || 0),
            score: this.computeHelperScore(helper),
          }
        : {},
    };
  }

  _buildRankRow(acc, rank, point, tankInst = null) {
    const active = tankInst || this.getActiveTank(acc) || {};
    const helper = this.getActiveHelper(acc) || {};
    const vip = this._getAccountVipTimes(acc);
    const mg = this.getMemberGuild(acc.accountOid);
    const teamPlace = mg && mg.team ? this.getTeamRank(mg.team.id) : 0;
    const teamHonor = mg && mg.team ? Number(mg.team.glory || 0) : 0;
    return {
      char_rank: rank,
      char_oid: acc.accountOid,
      char_uuid: acc.charUuid,
      char_name: acc.name,
      char_level: acc.level,
      char_avatar: acc.avatarId,
      char_vippoint: acc.vipPoints,
      char_vip_time: vip.vipTime,
      char_super_vip_time: vip.superVipTime,
      char_maintank: active.m_tpltId || 10000001,
      char_maintank_l: active.m_level || 5,
      char_maintank_e: active.m_externalId || 123,
      halo_id: active.m_haloId || 0,
      char_honor: acc.honorId || 0,
      elo_section_id: acc.stats.eloSectionId || 11,
      char_point: point,
      tank_lv: active.m_level || 5,
      tank_hplv: active.m_stthLevel || 0,
      char_booster_id: helper.m_templateId || 0,
      char_booster_l: helper.m_level || 0,
      char_booster_r: helper.m_rank || 0,
      char_booster_ul: helper.m_upLevel || 0,
      team_place: teamPlace,
      team_honor: teamHonor,
    };
  }

  _computeTankPowerScore(acc, tankInst) {
    if (!tankInst) return 0;
    let calcPower = 0;
    if (this.gameData && typeof this.gameData.computeTankBattleStats === 'function') {
      try {
        const c = this.gameData.computeTankBattleStats(tankInst, this.buildPlayerProgression(acc, tankInst));
        if (c && Number(c.combatPower) > 0) calcPower = Math.round(c.combatPower);
      } catch (_) {}
    }
    const ts = (acc && acc.tankStats && acc.tankStats[String(tankInst.m_tpltId)]) || {};
    return calcPower || ts.fightScore || 1000 + Number(tankInst.m_level || 1) * 120 + Number(tankInst.m_stthLevel || 0) * 25;
  }

  _sortedRankEntries(rt, tid = 0) {
    const rankType = Number(rt) || 4;
    const tankId = Number(tid) || 0;
    const rows = [];
    for (const acc of this.accountsById.values()) {
      if (rankType === 10 && tankId > 0) {
        const tankInst = acc.tanks.find((t) => Number(t.m_tpltId) === tankId);
        if (!tankInst) continue;
        const score = this._computeTankPowerScore(acc, tankInst);
        rows.push({ acc, point: score, tankInst });
      } else if (rankType === 6) {
        const helper = this.getActiveHelper(acc) || this.getBag(acc, 5)[0] || null;
        rows.push({ acc, point: this.computeHelperScore(helper), tankInst: null });
      } else if (rankType === 7) {
        const charm = acc.stats && acc.stats.charm != null ? Number(acc.stats.charm) : 0;
        rows.push({ acc, point: Number.isFinite(charm) ? charm : 0, tankInst: null });
      } else if (rankType === 8) {
        const romantic = acc.stats && acc.stats.romantic != null ? Number(acc.stats.romantic) : 0;
        rows.push({ acc, point: Number.isFinite(romantic) ? romantic : 0, tankInst: null });
      } else if (rankType === 11) {
        const stars = acc.militaryStar != null ? Number(acc.militaryStar) : 0;
        rows.push({ acc, point: Number.isFinite(stars) ? stars : 0, tankInst: null });
      } else {
        const elo = acc.stats && acc.stats.elo != null ? Number(acc.stats.elo) : 1500;
        rows.push({ acc, point: Number.isFinite(elo) ? elo : 1500, tankInst: null });
      }
    }
    rows.sort((a, b) => b.point - a.point || b.acc.stats.wins - a.acc.stats.wins || a.acc.accountOid - b.acc.accountOid);
    return rows;
  }

  queryRank(rt, page = 0, limit = 10, tid = 0) {
    const entries = this._sortedRankEntries(rt, tid);
    const p = Math.max(0, Number(page) || 0);
    const lim = Math.max(1, Math.min(50, Number(limit) || 10));
    const slice = entries.slice(p * lim, p * lim + lim);
    return {
      amount: entries.length,
      rank: slice.map((e, i) => this._buildRankRow(e.acc, p * lim + i + 1, e.point, e.tankInst)),
    };
  }

  queryCharRank(rt, charAccountId, tid = 0) {
    const entries = this._sortedRankEntries(rt, tid);
    const targetId = Number(charAccountId);
    const idx = entries.findIndex((e) => e.acc.accountId === targetId || e.acc.accountOid === targetId);
    return { total_rank: idx >= 0 ? idx + 1 : -1 };
  }

  queryChallengeRank(page = 0, limit = 10) {
    if (this._deduplicateChallengeRanks()) {
      this.scheduleSave();
    }
    const entries = [];
    const occupiedRanks = new Set();
    for (const acc of this.accountsById.values()) {
      const rank = (acc.challenge && Number(acc.challenge.rank)) || 999;
      occupiedRanks.add(rank);
      const active = this.getActiveTank(acc) || {};
      const vip = this._getAccountVipTimes(acc);
      entries.push({
        rank,
        charOid: acc.accountOid,
        charUuid: acc.charUuid,
        charName: acc.name,
        charLevel: acc.level,
        charAvatar: acc.avatarId,
        charVippoint: acc.vipPoints,
        charViptime: vip.vipTime,
        charSuperViptime: vip.superVipTime,
        tankId: active.m_tpltId || 10000001,
        tankLevel: active.m_level || 5,
        tankExtId: active.m_externalId || 123,
        halo_id: active.m_haloId || 0,
        char_honor: acc.honorId || 0,
        charAtk: this.computeAccountPower(acc),
      });
    }
    for (const npc of CHALLENGE_NPCS) {
      if (occupiedRanks.has(npc.rank)) continue;
      entries.push({
        rank: npc.rank,
        charOid: npc.oid,
        charUuid: npc.uuid,
        charName: npc.name,
        charLevel: Math.max(1, npc.level || 20),
        charAvatar: npc.avatar || 2801001,
        charVippoint: 0,
        charViptime: 0,
        charSuperViptime: 0,
        tankId: npc.tank_id || 10000001,
        tankLevel: npc.tank_level || 5,
        tankExtId: npc.external || 123,
        halo_id: 0,
        char_honor: 0,
        charAtk: npc.atk || 5000,
      });
    }
    entries.sort((a, b) => a.rank - b.rank || b.charAtk - a.charAtk);
    const p = Math.max(0, Number(page) || 0);
    const lim = Math.max(1, Math.min(50, Number(limit) || 10));
    const datas = entries.slice(p * lim, p * lim + lim);
    return { amount: entries.length, datas };
  }

  queryTopPowerTanks() {
    const bestByTank = new Map();
    for (const acc of this.accountsById.values()) {
      const vip = this._getAccountVipTimes(acc);
      for (const t of acc.tanks) {
        const score = this._computeTankPowerScore(acc, t);
        const prev = bestByTank.get(t.m_tpltId);
        if (!prev || score > prev.score) {
          bestByTank.set(t.m_tpltId, {
            score,
            row: {
              char_maintank: t.m_tpltId,
              char_maintank_l: t.m_level,
              external_id: t.m_externalId,
              halo_id: t.m_haloId || 0,
              char_name: acc.name,
              char_uuid: acc.charUuid,
              char_oid: acc.accountOid,
              char_vippoints: acc.vipPoints,
              char_viptime: vip.vipTime,
              char_superviptime: vip.superVipTime,
              power: score,
            },
          });
        }
      }
    }
    return Array.from(bestByTank.values()).map((v) => v.row);
  }

  queryMysticBallRank(page = 0, limit = 50) {
    const p = Math.max(0, Number(page) || 0);
    const lim = Math.max(1, Math.min(100, Number(limit) || 50));
    const all = Array.from(this.accountsById.values())
      .map((a) => {
        const cnt = Number((a.stages && a.stages.rouletteCount) || 0);
        return {
          char_oid: a.accountOid,
          char_name: a.name,
          char_level: a.level,
          consume_count: cnt,
          count: cnt,
        };
      })
      .filter((a) => a.consume_count > 0)
      .sort((a, b) => b.consume_count - a.consume_count || a.char_oid - b.char_oid);
    const slice = all.slice(p * lim, p * lim + lim).map((row, idx) => ({ rank: p * lim + idx + 1, ...row }));
    return { amount: all.length, datas: slice };
  }

  queryTeamLastWeekRank(limit = 10) {
    const res = this.queryTeamRankList(1, limit);
    return {
      amount: res.amount,
      datas: res.datas.map((t, i) => ({
        rank: t.rank || i + 1,
        team_place: t.rank || i + 1,
        team_id: t.team_id,
        teamid: t.team_id,
        team_name: t.team_name,
        name: t.team_name,
        team_score: t.team_score,
        score: t.team_score,
        team_wins: t.team_wins,
        win: t.team_wins,
        team_loses: t.team_loses,
        lose: t.team_loses,
        team_glory: t.team_glory,
        glory: t.team_glory,
      })),
    };
  }

  _sortedGuildMatchList() {
    return Array.from(this.guilds.values())
      .map((g) => {
        const leader = this.getAccountById(g.leaderOid) || { name: 'Chủ Hội' };
        let totalPower = 0;
        let totalScore = Number(g.coin || 0);
        for (const m of g.members || []) {
          const mAcc = this.getAccountById(m.oid);
          if (mAcc) totalPower += this.computeAccountPower(mAcc);
          totalScore += Number(m.allMerit || 0);
        }
        return {
          guild: g,
          gid: g.id,
          gn: g.name,
          gl: leader.name,
          sc: totalScore,
          batk: totalPower,
          level: g.level,
        };
      })
      .sort((a, b) => b.sc - a.sc || b.batk - a.batk || a.gid - b.gid);
  }

  queryGuildMatchRankList(round = 2, page = 1, limit = 10) {
    const sorted = this._sortedGuildMatchList();
    const p = Math.max(1, Number(page) || 1);
    const lim = Math.max(1, Math.min(50, Number(limit) || 10));
    const slice = sorted.slice((p - 1) * lim, p * lim).map((e, i) => {
      const rank = (p - 1) * lim + i + 1;
      return {
        // Exact short keys expected by client_godot/ui/corps_rank.gd:251-252
        r: rank,
        gid: e.gid,
        gn: e.gn,
        gl: e.gl,
        sc: e.sc,
        batk: e.batk,
        // Readable aliases
        rank,
        guild_id: e.gid,
        guild_name: e.gn,
        guild_leader: e.gl,
        guild_level: e.level,
        score: e.sc,
        round: Number(round) || 2,
      };
    });
    return { amount: sorted.length, datas: slice };
  }

  queryGuildMatchRank(round = 2, gid = 0) {
    const sorted = this._sortedGuildMatchList();
    const idx = sorted.findIndex((e) => Number(e.gid) === Number(gid));
    const r = idx >= 0 ? idx + 1 : 0;
    const sc = idx >= 0 ? sorted[idx].sc : 0;
    return {
      r,
      gid: Number(gid) || 0,
      sc,
      rank: r,
      score: sc,
      round: Number(round) || 2,
    };
  }

  _sortedGuildMatchPlayers(gid) {
    const guild = this.getGuildById(gid);
    if (!guild) return [];
    return (guild.members || [])
      .map((m) => {
        const acc = this.getAccountById(m.oid);
        const atk = acc ? this.computeAccountPower(acc) : 1000;
        const sc = Number(m.allMerit || 0) + (acc && acc.stats ? Number(acc.stats.wins || 0) * 50 : 0);
        return {
          oid: m.oid,
          uuid: acc ? acc.charUuid : '',
          name: acc ? acc.name : `Player${m.oid}`,
          sc,
          btk: Math.max(10000, atk),
        };
      })
      .sort((a, b) => b.sc - a.sc || b.btk - a.btk || a.oid - b.oid);
  }

  queryGuildMatchPlayerRank(round = 2, gid = 0, page = 1, limit = 10) {
    const list = this._sortedGuildMatchPlayers(gid);
    const p = Math.max(1, Number(page) || 1);
    const lim = Math.max(1, Math.min(50, Number(limit) || 10));
    const slice = list.slice((p - 1) * lim, p * lim).map((e, i) => {
      const rank = (p - 1) * lim + i + 1;
      return {
        // Exact short keys expected by client_godot/ui/corps_rank.gd:247-249
        rk: rank,
        pn: e.name,
        sc: e.sc,
        btk: e.btk,
        // Readable aliases
        rank,
        char_uuid: e.uuid,
        char_name: e.name,
        score: e.sc,
        round: Number(round) || 2,
      };
    });
    return { amount: list.length, datas: slice };
  }

  queryGuildMatchCharRank(round = 2, gid = 0, charUuid = '') {
    let targetGid = Number(gid) || 0;
    if (!targetGid && charUuid) {
      const acc = this.getAccountByUuid(charUuid);
      const mg = acc ? this.getMemberGuild(acc.accountOid) : null;
      if (mg && mg.guild) targetGid = mg.guild.id;
    }
    const list = this._sortedGuildMatchPlayers(targetGid);
    const idx = list.findIndex((e) => e.uuid === String(charUuid || ''));
    const rk = idx >= 0 ? idx + 1 : 0;
    const sc = idx >= 0 ? list[idx].sc : 0;
    return {
      rk,
      sc,
      rank: rk,
      score: sc,
      round: Number(round) || 2,
    };
  }

  queryMatchHistory(account, mode = '', page = 1, perPage = 10) {
    if (!account) return { ok: true, items: [], total: 0, wins: 0, page: 1, pages: 1 };
    const filtered = mode
      ? account.matchHistory.filter((m) => m.mode === mode)
      : account.matchHistory;
    const total = filtered.length;
    const wins = filtered.filter((m) => m.won).length;
    const pages = Math.max(1, Math.ceil(total / perPage));
    const p = Math.max(1, Math.min(pages, Number(page) || 1));
    const items = filtered.slice((p - 1) * perPage, p * perPage);
    return { ok: true, items, total, wins, page: p, pages };
  }

  queryMatchDetail(account, key) {
    if (!account) return null;
    return account.matchHistory.find((m) => m.key === key) || null;
  }

  getRecentMatches(limit = 10) {
    const seen = new Set();
    const out = [];
    for (const acc of this.accountsById.values()) {
      for (const m of acc.matchHistory || []) {
        const baseKey = `${m.at}-${m.mapId}-${m.mode}`;
        if (seen.has(baseKey)) continue;
        seen.add(baseKey);
        out.push({
          key: m.key,
          at: m.at,
          mapId: m.mapId,
          mode: m.mode,
          duration: m.duration,
          playerName: acc.name,
          won: m.won,
          kills: m.kills,
          deaths: m.deaths,
          assists: m.assists,
          playerCount: Array.isArray(m.players) ? m.players.length : 1,
        });
      }
    }
    out.sort((a, b) => b.at - a.at);
    return out.slice(0, limit);
  }

  // ---- Guild Boss Persistence ----
  refreshGuildBosses(guild) {
    if (!guild) return [];
    this._ensureGuildBosses(guild);
    const now = nowSec();
    let changed = false;
    for (const b of guild.bosses) {
      if (b.status === 2 && b.closeAt > 0 && now >= b.closeAt) {
        b.status = 4; // EXPIRED
        changed = true;
      }
    }
    if (changed) this.scheduleSave();
    return guild.bosses;
  }

  isGuildBossTankOk(account, boss) {
    if (!account || !boss) return false;
    const permTanks = (account.tanks || []).filter((t) => Number(t.m_contType || 0) === 0);
    const checkNeed = (need) => {
      if (!Array.isArray(need) || need.length < 2) return true;
      const reqLv = Number(need[0] || 0);
      const reqCnt = Number(need[1] || 0);
      if (reqCnt <= 0) return true;
      const have = permTanks.filter((t) => Number(t.m_level || 1) >= reqLv).length;
      return have >= reqCnt;
    };
    return checkNeed(boss.needA) && checkNeed(boss.needB);
  }

  summonGuildBoss(guild, bossId) {
    if (!guild) return { ok: false, reason: 'NO_GUILD' };
    this.refreshGuildBosses(guild);
    const boss = guild.bosses.find((b) => Number(b.id) === Number(bossId));
    if (!boss) return { ok: false, reason: 'NOT_FOUND' };
    if (boss.status !== 1 && boss.status !== 4) {
      return { ok: false, reason: 'BAD_STATUS', boss };
    }
    if (boss.summons <= 0) {
      return { ok: false, reason: 'NO_SUMMONS', boss };
    }
    const now = nowSec();
    boss.status = 2; // OPEN
    boss.hp = boss.maxHp;
    boss.openAt = now;
    boss.closeAt = now + 1800;
    boss.deadTime = 0;
    boss.lucky = '';
    boss.rows = [];
    boss.summons = Math.max(0, boss.summons - 1);
    boss.roundId = `gb-${guild.id}-${boss.id}-${now}`;
    this.scheduleSave();
    return { ok: true, boss };
  }

  recordGuildBossDamage(guild, bossId, players = [], deltaDamage = 0) {
    if (!guild) return null;
    this.refreshGuildBosses(guild);
    const boss = guild.bosses.find((b) => Number(b.id) === Number(bossId));
    if (!boss) return null;

    const now = nowSec();
    const playerList = Array.isArray(players) ? players : [];
    const incomingDelta = Math.max(0, Math.floor(Number(deltaDamage) || 0));
    const totalHarmWeight = playerList.reduce((sum, p) => sum + Math.max(0, Number(p && (p.harm || p.damage)) || 0), 0);
    let sumPlayerDelta = 0;
    let lastDamagerOid = 0;
    let lastDamagerUuid = '';

    for (const p of playerList) {
      if (!p) continue;
      const uid = String(p.charUuid || (p.accountOid ? `char-${p.accountOid}` : ''));
      if (!uid) continue;
      const acc = this.getAccountByUuid(uid) || (p.accountOid ? this.getAccountById(p.accountOid) : null);
      const pOid = Number(p.accountOid || (acc ? acc.accountOid : 0));
      let row = boss.rows.find((r) => r.uid === uid);
      if (!row) {
        row = { uid, oid: pOid, name: String(p.name || (acc ? acc.name : uid)), dmg: 0, closeAt: boss.closeAt || now + 1800 };
        boss.rows.push(row);
      } else if (!row.oid && pOid) {
        row.oid = pOid;
      }

      let added = 0;
      if (p.deltaDamage != null) {
        added = Math.max(0, Math.floor(Number(p.deltaDamage) || 0));
      } else if (incomingDelta > 0) {
        if (playerList.length === 1) {
          added = incomingDelta;
        } else {
          const w = Math.max(0, Number(p.harm || p.damage || 0));
          added = totalHarmWeight > 0 ? Math.max(1, Math.floor((incomingDelta * w) / totalHarmWeight)) : Math.floor(incomingDelta / playerList.length);
        }
      } else {
        // Battle-end flush with deltaDamage === 0: only catch up if not yet credited
        const harm = Math.max(0, Math.floor(Number(p.harm || p.damage || 0)));
        if (harm > row.dmg) {
          added = harm - row.dmg;
        }
      }

      if (added > 0) {
        const credit = boss.status === 2 ? Math.min(added, Math.max(0, boss.hp - sumPlayerDelta)) : added;
        if (credit > 0) {
          row.dmg += credit;
          sumPlayerDelta += credit;
          lastDamagerOid = pOid;
          lastDamagerUuid = uid;
        }
      }
      row.name = String(p.name || row.name);
      row.closeAt = boss.closeAt || row.closeAt;
    }

    const effectiveDelta = Math.max(0, sumPlayerDelta || incomingDelta);
    const hpBefore = boss.hp;
    if (boss.status === 2 && effectiveDelta > 0) {
      boss.hp = Math.max(0, boss.hp - effectiveDelta);
    }
    boss.rows.sort((a, b) => b.dmg - a.dmg);

    let defeatedNow = false;
    const rewardedOids = [];
    if (boss.status === 2 && boss.hp <= 0) {
      defeatedNow = true;
      boss.hp = 0;
      boss.status = 3; // DEAD
      boss.deadTime = now;
      if (hpBefore > 0 && lastDamagerOid) {
        boss.lastHitOid = lastDamagerOid;
        boss.lastHitUuid = lastDamagerUuid;
      }
      const luckyRow = boss.rows.length > 0 ? boss.rows[Math.floor(Math.random() * boss.rows.length)] : null;
      boss.lucky = luckyRow ? luckyRow.name : '';

      // Unlock next tier if locked
      const nextBoss = guild.bosses.find((b) => b.tier === boss.tier + 1);
      if (nextBoss && nextBoss.status === 0) {
        nextBoss.status = 1; // IDLE
      }

      // Grant pending chest award to every participant who dealt damage
      const minDmg = Math.max(1, Math.floor(boss.maxHp * 0.001));
      for (const r of boss.rows) {
        if (r.dmg < minDmg) continue;
        const acc = this.getAccountByUuid(r.uid);
        if (!acc) continue;
        acc.guildAccount.bossAwards = (acc.guildAccount.bossAwards || []).filter((a) => Number(a.boss) !== Number(boss.id));
        acc.guildAccount.bossAwards.push({
          boss: boss.id,
          base: boss.base,
          rand: luckyRow && r.uid === luckyRow.uid ? boss.rand : 0,
          time: now,
        });
        rewardedOids.push(acc.accountOid);
      }

      this.guildBossFeed.push({ boss: boss.name, guild: guild.name, time: now });
      if (this.guildBossFeed.length > 20) {
        this.guildBossFeed = this.guildBossFeed.slice(-20);
      }
    }

    this.scheduleSave();
    return {
      boss,
      hp: boss.hp,
      maxHp: boss.maxHp,
      defeatedNow,
      rewardedOids,
      lastHitOid: Number(boss.lastHitOid || lastDamagerOid || 0),
    };
  }

  claimGuildBossAward(account, bossId) {
    if (!account) return { ok: false, reason: 'NO_ACCOUNT' };
    const awards = account.guildAccount.bossAwards || [];
    const idx = awards.findIndex((a) => Number(a.boss) === Number(bossId));
    if (idx < 0) return { ok: false, reason: 'NO_AWARD' };
    const [award] = awards.splice(idx, 1);

    const silverGain = 5000 * Math.max(1, Number(bossId));
    const honorGain = 500 * Math.max(1, Number(bossId));
    account.currency.m_iSilver = (Number(account.currency.m_iSilver) || 0) + silverGain;
    account.currency.m_iHonor = (Number(account.currency.m_iHonor) || 0) + honorGain;

    const grantedItems = [];
    // Add real reward boxes/materials into bag
    const chestMap = {
      990031101: 2004603,
      990031102: 2004604,
      990031103: 2004604,
      990031104: 2004602,
      990031105: 2004602,
      990031106: 2004602,
    };
    const baseItem = chestMap[award.base] || 2004603;
    grantedItems.push({ itemId: baseItem, count: 2, inst: this.addItem(account, 2, baseItem, 2) });
    if (award.rand > 0) {
      const randItem = chestMap[award.rand] || 2004602;
      grantedItems.push({ itemId: randItem, count: 1, inst: this.addItem(account, 2, randItem, 1) });
    }
    this.scheduleSave();
    return { ok: true, award, silverGain, honorGain, grantedItems };
  }

  // ---- Expedition (Viễn Chinh) Persistence ----
  countOwnedPermanentTanks(account) {
    if (!account || !Array.isArray(account.tanks)) return 0;
    const seen = new Set();
    for (const t of account.tanks) {
      if (Number(t.m_contType || 0) === 0 && Number(t.m_tpltId || 0) > 0) {
        seen.add(Number(t.m_tpltId));
      }
    }
    return seen.size;
  }

  startExpedition(account, group, tankIds = []) {
    const g = Number(group);
    if (!account || g < 1 || g > 3) return { ok: false, reason: 'BAD_GROUP' };
    const exp = account.expedition;
    if (Number(exp.times[g - 1] || 0) > 0) return { ok: false, reason: 'ALREADY_RUNNING' };

    const owned = this.countOwnedPermanentTanks(account);
    const ownedSet = new Set(
      (account.tanks || []).filter((t) => Number(t.m_contType || 0) === 0).map((t) => Number(t.m_tpltId))
    );
    const busySet = new Set(exp.tanks.filter((id) => Number(id) > 0));
    const chosen = [0, 0, 0];
    let any = false;
    for (let k = 0; k < 3; k++) {
      const cell = (g - 1) * 3 + k + 1;
      const tid = Number(tankIds[k] || 0);
      if (tid <= 0) continue;
      if (cell > 3 && owned < cell) continue;
      if (!ownedSet.has(tid) || busySet.has(tid) || chosen.includes(tid)) continue;
      chosen[k] = tid;
      busySet.add(tid);
      any = true;
    }
    if (!any) return { ok: false, reason: 'NO_VALID_TANKS' };

    exp.times[g - 1] = nowSec();
    for (let k = 0; k < 3; k++) {
      exp.tanks[(g - 1) * 3 + k] = chosen[k];
    }
    this.scheduleSave();
    return { ok: true, expedition: exp };
  }

  recallExpedition(account, group) {
    const g = Number(group);
    if (!account || g < 1 || g > 3) return { ok: false, reason: 'BAD_GROUP' };
    const exp = account.expedition;
    exp.times[g - 1] = 0;
    for (let k = 0; k < 3; k++) {
      exp.tanks[(g - 1) * 3 + k] = 0;
    }
    this.scheduleSave();
    return { ok: true, expedition: exp };
  }

  claimExpedition(account, group, forceReady = false) {
    const g = Number(group);
    if (!account || g < 1 || g > 3) return { ok: false, reason: 'BAD_GROUP' };
    const exp = account.expedition;
    const startAt = Number(exp.times[g - 1] || 0);
    if (startAt <= 0) return { ok: false, reason: 'NOT_RUNNING' };
    const needSec = (EXPEDITION_HOURS[g - 1] || 24) * 3600;
    if (!forceReady && nowSec() - startAt < needSec) {
      return { ok: false, reason: 'NOT_DONE', remaining: needSec - (nowSec() - startAt) };
    }

    const rewards = [];
    for (let k = 0; k < 3; k++) {
      const cell = (g - 1) * 3 + k + 1;
      const tid = Number(exp.tanks[cell - 1] || 0);
      if (tid <= 0) continue;
      const row = EXPEDITION_REWARDS[cell];
      if (!row) continue;
      const [itemId, lo, hi] = row;
      const count = lo + Math.floor(Math.random() * (hi - lo + 1));
      if (itemId === 8000005) {
        account.currency.m_iGolden = (Number(account.currency.m_iGolden) || 0) + count;
        rewards.push({ itemId, count, isCurrency: true });
      } else {
        const cont = itemId === 4050013 ? 3 : 2;
        const inst = this.addItem(account, cont, itemId, count);
        rewards.push({ itemId, count, cont, inst });
      }
    }

    exp.times[g - 1] = 0;
    for (let k = 0; k < 3; k++) {
      exp.tanks[(g - 1) * 3 + k] = 0;
    }
    this.scheduleSave();
    return { ok: true, rewards, expedition: exp };
  }

  // ---- Master-Apprentice (Sư Đồ) Persistence ----
  _makeDefaultMPQuests(prenticeAcc) {
    const lv = prenticeAcc ? Number(prenticeAcc.level || 1) : 1;
    const fizz = prenticeAcc ? Number(prenticeAcc.iWeekFizz || 0) : 0;
    return MASTER_PRENTICE_CONDS.map((c) => {
      let count = 0;
      let state = 2; // QST_GOING
      if (c.id === 5) {
        count = Math.min(c.need, fizz);
        if (count >= c.need) state = 3; // QST_COMPLETE
      } else if (c.id >= 6 && c.id <= 10) {
        count = Math.min(c.need, lv);
        if (lv >= c.need) state = 4; // level milestone auto-completed (no claim button)
      } else if (c.id === 13) {
        count = Math.min(c.need, fizz);
        if (count >= c.need) state = 4;
      }
      return { id: c.id, state, count };
    });
  }

  _progressMPQuestsAfterBattle(acc, roomType, won) {
    if (!acc || !acc.masterPrentice) return;
    const mp = acc.masterPrentice;
    const partnerUuids = [];
    if (mp.masterUuid) partnerUuids.push(mp.masterUuid);
    for (const p of mp.prentices || []) {
      if (p && p.uuid) partnerUuids.push(p.uuid);
    }
    if (partnerUuids.length === 0) return;

    const isPve = [3, 4, 8].includes(Number(roomType));
    for (const puuid of partnerUuids) {
      const partner = this.getAccountByUuid(puuid);
      const qList = mp.quests[puuid];
      if (Array.isArray(qList)) {
        for (const q of qList) {
          const cond = MASTER_PRENTICE_CONDS.find((c) => c.id === q.id);
          if (!cond || q.state === 4) continue;
          if (isPve && won && (q.id === 1 || q.id === 2)) {
            q.count = Math.min(cond.need, q.count + 1);
            if (q.count >= cond.need) q.state = 3;
          } else if (!isPve && (q.id === 3 || q.id === 4)) {
            q.count = Math.min(cond.need, q.count + 1);
            if (q.count >= cond.need) q.state = 3;
          } else if (q.id === 5) {
            q.count = Math.min(cond.need, acc.iWeekFizz || 0);
            if (q.count >= cond.need) q.state = 3;
          }
        }
      }
      if (partner && partner.masterPrentice && Array.isArray(partner.masterPrentice.quests[acc.charUuid])) {
        const pqList = partner.masterPrentice.quests[acc.charUuid];
        for (const q of pqList) {
          const cond = MASTER_PRENTICE_CONDS.find((c) => c.id === q.id);
          if (!cond || q.state === 4) continue;
          if (isPve && won && (q.id === 1 || q.id === 2)) {
            q.count = Math.min(cond.need, q.count + 1);
            if (q.count >= cond.need) q.state = 3;
          } else if (!isPve && (q.id === 3 || q.id === 4)) {
            q.count = Math.min(cond.need, q.count + 1);
            if (q.count >= cond.need) q.state = 3;
          }
        }
      }
    }
  }

  _isBlockedEitherWay(accA, accB) {
    if (!accA || !accB) return false;
    const hasBlock = (owner, target) => {
      const list = Array.isArray(owner.blacks) ? owner.blacks : [];
      const tUuid = String(target.charUuid || '');
      const tOid = Number(target.accountOid || 0);
      return list.some((entry) => {
        if (typeof entry === 'string') return entry === tUuid || entry === String(tOid);
        if (typeof entry === 'number') return entry === tOid;
        if (entry && typeof entry === 'object') {
          return (
            (tUuid && (entry.uuid === tUuid || entry.charUuid === tUuid)) ||
            (tOid && (Number(entry.oid) === tOid || Number(entry.accountOid) === tOid))
          );
        }
        return false;
      });
    };
    return hasBlock(accA, accB) || hasBlock(accB, accA);
  }

  applyMasterPrentice(fromAcc, targetAcc, applyType) {
    if (!fromAcc || !targetAcc || fromAcc.charUuid === targetAcc.charUuid) {
      return { ok: false, reason: 'INVALID_TARGET' };
    }
    if (this._isBlockedEitherWay(fromAcc, targetAcc)) {
      return { ok: false, reason: 'BLOCKED' };
    }
    const type = Number(applyType) === 0 ? 0 : 1; // 0=MAT_RECEIVE_PRENTICE, 1=MAT_ENGAGE_MASTER
    const masterAcc = type === 0 ? fromAcc : targetAcc;
    const prenticeAcc = type === 0 ? targetAcc : fromAcc;
    if (Number(masterAcc.level || 0) < 18) {
      return { ok: false, reason: 'MASTER_LEVEL_LOW' };
    }
    if (Number(prenticeAcc.level || 0) >= 18) {
      return { ok: false, reason: 'PRENTICE_LEVEL_HIGH' };
    }
    if (
      prenticeAcc.masterPrentice.masterUuid === masterAcc.charUuid ||
      masterAcc.masterPrentice.prentices.some((p) => p.uuid === prenticeAcc.charUuid)
    ) {
      return { ok: false, reason: 'ALREADY_RELATED' };
    }
    if (prenticeAcc.masterPrentice.masterUuid) {
      return { ok: false, reason: 'ALREADY_HAS_MASTER' };
    }
    if (masterAcc.masterPrentice.prentices.length >= 5) {
      return { ok: false, reason: 'PRENTICE_LIMIT' };
    }
    const tMp = targetAcc.masterPrentice;
    const existing = tMp.applies.find((a) => a.fromUuid === fromAcc.charUuid);
    if (existing) {
      existing.type = type;
      existing.at = nowSec();
    } else {
      tMp.applies.push({ fromUuid: fromAcc.charUuid, type, at: nowSec() });
      if (tMp.applies.length > 30) tMp.applies = tMp.applies.slice(-30);
    }
    this.scheduleSave();
    return { ok: true, applyType: type };
  }

  approveMasterPrentice(approverAcc, applicantAcc) {
    if (!approverAcc || !applicantAcc || approverAcc.charUuid === applicantAcc.charUuid) {
      return { ok: false, reason: 'INVALID_TARGET' };
    }
    const aMp = approverAcc.masterPrentice;
    const applyIdx = aMp.applies.findIndex((a) => a.fromUuid === applicantAcc.charUuid);
    if (applyIdx < 0) {
      return { ok: false, reason: 'NO_APPLY' };
    }
    const apply = aMp.applies[applyIdx];

    // applyType 1 (MAT_ENGAGE_MASTER): applicant wants approver to be master -> approver=master, applicant=prentice
    // applyType 0 (MAT_RECEIVE_PRENTICE): applicant wants to recruit approver as prentice -> applicant=master, approver=prentice
    const masterAcc = apply.type === 0 ? applicantAcc : approverAcc;
    const prenticeAcc = apply.type === 0 ? approverAcc : applicantAcc;

    if (this._isBlockedEitherWay(masterAcc, prenticeAcc)) {
      aMp.applies.splice(applyIdx, 1);
      this.scheduleSave();
      return { ok: false, reason: 'BLOCKED' };
    }
    if (Number(masterAcc.level || 0) < 18) {
      aMp.applies.splice(applyIdx, 1);
      this.scheduleSave();
      return { ok: false, reason: 'MASTER_LEVEL_LOW' };
    }
    if (Number(prenticeAcc.level || 0) >= 18) {
      aMp.applies.splice(applyIdx, 1);
      this.scheduleSave();
      return { ok: false, reason: 'PRENTICE_LEVEL_HIGH' };
    }
    if (masterAcc.masterPrentice.prentices.length >= 5) {
      return { ok: false, reason: 'PRENTICE_LIMIT' };
    }
    if (prenticeAcc.masterPrentice.masterUuid && prenticeAcc.masterPrentice.masterUuid !== masterAcc.charUuid) {
      aMp.applies.splice(applyIdx, 1);
      this.scheduleSave();
      return { ok: false, reason: 'ALREADY_HAS_MASTER' };
    }

    aMp.applies.splice(applyIdx, 1);
    if (applicantAcc.masterPrentice && Array.isArray(applicantAcc.masterPrentice.applies)) {
      applicantAcc.masterPrentice.applies = applicantAcc.masterPrentice.applies.filter(
        (a) => a.fromUuid !== approverAcc.charUuid
      );
    }

    if (!masterAcc.masterPrentice.prentices.some((p) => p.uuid === prenticeAcc.charUuid)) {
      masterAcc.masterPrentice.prentices.push({
        uuid: prenticeAcc.charUuid,
        amity: 100,
        charge: 0,
        joinedAt: nowSec(),
      });
    }
    prenticeAcc.masterPrentice.masterUuid = masterAcc.charUuid;
    prenticeAcc.masterPrentice.masterAmity = 100;
    prenticeAcc.masterPrentice.masterCharge = 0;

    // Seed synchronized quest lists for both sides
    const mQuests = this._makeDefaultMPQuests(prenticeAcc);
    const pQuests = this._makeDefaultMPQuests(prenticeAcc);
    masterAcc.masterPrentice.quests[prenticeAcc.charUuid] = mQuests;
    prenticeAcc.masterPrentice.quests[masterAcc.charUuid] = pQuests;

    this.scheduleSave();
    return { ok: true, masterAcc, prenticeAcc, mQuests, pQuests };
  }

  rejectMasterPrentice(approverAcc, applicantUuid) {
    if (!approverAcc) return { ok: false };
    const before = approverAcc.masterPrentice.applies.length;
    approverAcc.masterPrentice.applies = approverAcc.masterPrentice.applies.filter(
      (a) => a.fromUuid !== String(applicantUuid || '')
    );
    if (approverAcc.masterPrentice.applies.length !== before) this.scheduleSave();
    return { ok: true };
  }

  deleteMasterPrentice(acc, targetUuid) {
    if (!acc || !targetUuid) return { ok: false, reason: 'BAD_INPUT', other: null };
    const tUuid = String(targetUuid);
    const other = this.getAccountByUuid(tUuid);
    const isMyMaster = acc.masterPrentice.masterUuid === tUuid;
    const isMyPrentice = acc.masterPrentice.prentices.some((p) => p.uuid === tUuid);
    const otherIsMyPrentice = Boolean(other && other.masterPrentice.masterUuid === acc.charUuid);
    const otherIsMyMaster = Boolean(other && other.masterPrentice.prentices.some((p) => p.uuid === acc.charUuid));
    if (!isMyMaster && !isMyPrentice && !otherIsMyPrentice && !otherIsMyMaster) {
      return { ok: false, reason: 'NO_RELATION', other: null };
    }

    if (isMyMaster || otherIsMyMaster) {
      acc.masterPrentice.masterUuid = '';
      acc.masterPrentice.masterAmity = 0;
      acc.masterPrentice.masterCharge = 0;
      delete acc.masterPrentice.quests[tUuid];
      if (other) {
        other.masterPrentice.prentices = other.masterPrentice.prentices.filter((p) => p.uuid !== acc.charUuid);
        delete other.masterPrentice.quests[acc.charUuid];
      }
    }
    if (isMyPrentice || otherIsMyPrentice) {
      acc.masterPrentice.prentices = acc.masterPrentice.prentices.filter((p) => p.uuid !== tUuid);
      delete acc.masterPrentice.quests[tUuid];
      if (other && other.masterPrentice.masterUuid === acc.charUuid) {
        other.masterPrentice.masterUuid = '';
        other.masterPrentice.masterAmity = 0;
        other.masterPrentice.masterCharge = 0;
        delete other.masterPrentice.quests[acc.charUuid];
      }
    }
    this.scheduleSave();
    return { ok: true, other };
  }

  removeMasterPrentice(acc, targetUuid) {
    return this.deleteMasterPrentice(acc, targetUuid);
  }

  claimMasterPrenticeQuest(acc, partnerUuid, condId) {
    if (!acc || !partnerUuid) return { ok: false, reason: 'BAD_INPUT' };
    const puuid = String(partnerUuid);
    const qList = acc.masterPrentice.quests[puuid];
    if (!Array.isArray(qList)) return { ok: false, reason: 'NO_RELATION' };
    const q = qList.find((x) => Number(x.id) === Number(condId));
    if (!q) return { ok: false, reason: 'NO_QUEST' };
    if (q.state === 4) return { ok: false, reason: 'ALREADY_CLAIMED' };
    if (q.state !== 3) return { ok: false, reason: 'NOT_COMPLETED' };

    const cond = MASTER_PRENTICE_CONDS.find((c) => c.id === Number(condId));
    if (!cond) return { ok: false, reason: 'NO_COND' };
    const isStudent = acc.masterPrentice.masterUuid === puuid;
    const awardId = isStudent ? cond.prenticeAward : cond.masterAward;
    const award = awardId > 0 ? MASTER_PRENTICE_AWARDS[awardId] : null;
    if (!award) return { ok: false, reason: 'NO_AWARD' };

    q.state = 4; // QST_OVER
    q.count = Math.max(q.count, cond.need);

    // Increase amity on both sides
    const amityGain = cond.amity || 50;
    let updatedAmity = 0;
    if (isStudent) {
      acc.masterPrentice.masterAmity = (acc.masterPrentice.masterAmity || 0) + amityGain;
      updatedAmity = acc.masterPrentice.masterAmity;
      const masterAcc = this.getAccountByUuid(puuid);
      if (masterAcc) {
        const entry = masterAcc.masterPrentice.prentices.find((p) => p.uuid === acc.charUuid);
        if (entry) entry.amity = (entry.amity || 0) + amityGain;
      }
    } else {
      const entry = acc.masterPrentice.prentices.find((p) => p.uuid === puuid);
      if (entry) {
        entry.amity = (entry.amity || 0) + amityGain;
        updatedAmity = entry.amity;
      }
      const prenticeAcc = this.getAccountByUuid(puuid);
      if (prenticeAcc && prenticeAcc.masterPrentice.masterUuid === acc.charUuid) {
        prenticeAcc.masterPrentice.masterAmity = (prenticeAcc.masterPrentice.masterAmity || 0) + amityGain;
      }
    }

    acc.currency.m_iSilver = (Number(acc.currency.m_iSilver) || 0) + (award.silver || 0);
    if (award.exp > 0) this.addExp(acc, award.exp);
    if (award.thew > 0) acc.thew = Math.min(999, (acc.thew || 0) + award.thew);
    const grantedItems = [];
    for (const [itemId, count] of award.items || []) {
      const cont = itemId >= 3000000 && itemId < 5000000 ? 3 : 2;
      grantedItems.push({ itemId, count, cont, inst: this.addItem(acc, cont, itemId, count) });
    }
    this.scheduleSave();
    return { ok: true, quest: q, award, amity: updatedAmity, isStudent, grantedItems };
  }

  // ============================================================================
  // Phase 6: Territory War (15 Castles), League Persistence, Reputation & Theme
  // ============================================================================
  getTerritoryConfig() {
    if (this.gameData && typeof this.gameData.getTerritoryConfig === 'function') {
      const cfg = this.gameData.getTerritoryConfig();
      if (cfg && Array.isArray(cfg.castles) && cfg.castles.length === 15) return cfg;
    }
    const levels = [0, 6, 5, 5, 4, 4, 4, 4, 3, 2, 2, 3, 3, 2, 2, 3];
    const ups = [0, 0, 1, 1, 2, 3, 2, 3, 4, 4, 6, 6, 5, 5, 7, 7];
    const lvlNames = {
      1: 'Cứ Điểm Tiếp Viện',
      2: 'Thánh Sơn',
      3: 'Thánh Địa',
      4: 'Thánh Cảnh',
      5: 'Thánh Vực',
      6: 'Vĩnh Hằng',
    };
    const castles = [];
    for (let slot = 1; slot <= 15; slot++) {
      castles.push({
        slot,
        name: slot === 1 ? 'Thành Vĩnh Hằng' : `Thành Lãnh Thổ #${slot}`,
        level: levels[slot],
        levelName: lvlNames[levels[slot]] || 'Thánh Địa',
        up: ups[slot],
        requestMapId: 1201000 + slot,
        battleMapId: slot === 1 ? 1202 : slot <= 3 ? 14 : 12,
        rewardScore: levels[slot] * 100,
      });
    }
    return { roomType: 12, warQuestId: 1200, levelNames: lvlNames, castles };
  }

  getTerritoryList() {
    const cfg = this.getTerritoryConfig();
    return cfg.castles.map((c) => {
      const rec = this.territories[String(c.slot)] || null;
      return {
        slot: c.slot,
        name: c.name,
        level: c.level,
        levelName: c.levelName || (cfg.levelNames && cfg.levelNames[String(c.level)]) || '',
        up: c.up,
        battleMapId: c.battleMapId || 14,
        guildId: rec ? Number(rec.guildId || 0) : 0,
        guildName: rec ? String(rec.guildName || '') : '',
        score: rec ? Number(rec.score || 0) : 0,
        updatedAt: rec ? Number(rec.updatedAt || 0) : 0,
      };
    });
  }

  setTerritoryOwner(slot, guild, scoreDelta = 100) {
    const s = Math.trunc(Number(slot) || 0);
    if (s < 1 || s > 15 || !guild) return null;
    const cfg = this.getTerritoryConfig();
    const castle = cfg.castles.find((c) => Number(c.slot) === s);
    const prev = this.territories[String(s)] || { score: 0 };
    const nextRec = {
      slot: s,
      guildId: Number(guild.id),
      guildName: String(guild.name || `Guild #${guild.id}`),
      score: Math.max(0, Number(prev.score || 0) + Math.max(0, Number(scoreDelta) || 0)),
      updatedAt: nowSec(),
    };
    this.territories[String(s)] = nextRec;
    guild.coin = (Number(guild.coin) || 0) + 500;
    if (Array.isArray(guild.teams) && guild.teams[0]) {
      guild.teams[0].glory = (Number(guild.teams[0].glory) || 0) + 100;
    }
    this.scheduleSave();
    return {
      ...nextRec,
      castleName: castle ? castle.name : `Thành #${s}`,
      levelName: castle ? castle.levelName : '',
    };
  }

  buildTerritoryMapText(account = null) {
    const cfg = this.getTerritoryConfig();
    const mg = account ? this.getMemberGuild(account.accountOid) : null;
    const myGuildId = mg && mg.guild ? Number(mg.guild.id) : 0;
    const myGuildName = mg && mg.guild ? mg.guild.name : '';

    const ownedSlots = new Set();
    for (const c of cfg.castles) {
      const rec = this.territories[String(c.slot)];
      if (myGuildId > 0 && rec && Number(rec.guildId) === myGuildId) {
        ownedSlots.add(c.slot);
      }
    }
    const childrenByParent = new Map();
    for (const c of cfg.castles) {
      if (!childrenByParent.has(c.up)) childrenByParent.set(c.up, []);
      childrenByParent.get(c.up).push(c.slot);
    }

    const ownedCount = ownedSlots.size;
    const headHtml = myGuildId > 0
      ? `<b>Chiến Tranh Lãnh Thổ</b> · Quân Đoàn: <font color="#5cf2ff">${myGuildName}</font> (Chiếm: <font color="#ffe45c">${ownedCount}/15</font>)`
      : `<b>Chiến Tranh Lãnh Thổ</b> · Gia nhập Quân Đoàn để chiếm cứ điểm và chinh phục <font color="#ffe45c">Thành Vĩnh Hằng</font>!`;
    const legendHtml = `<font color="#4ade80">● Đang chiếm</font>  <font color="#facc15">● Có thể công chiếm</font>  <font color="#94a3b8">● Chưa mở</font>`;

    const lines = ['TMAP1', headHtml, legendHtml];
    for (const c of cfg.castles) {
      const rec = this.territories[String(c.slot)] || null;
      const isOwned = myGuildId > 0 && rec && Number(rec.guildId) === myGuildId;
      const children = childrenByParent.get(c.slot) || [];
      const isLeaf = children.length === 0; // slots 8..15
      const hasOwnedChild = children.some((ch) => ownedSlots.has(ch));
      const hasOwnedParent = c.up > 0 && ownedSlots.has(c.up);
      // Outer castles (8..15) are always attackable; inner castles unlock once guild owns an adjacent castle
      let state = 'L';
      if (isOwned) state = 'O';
      else if (isLeaf || hasOwnedChild || hasOwnedParent) state = 'A';

      const cityHtml = `<font color="#ffe45c"><b>${c.name}</b></font> ${c.levelName}`;
      const ownerHtml = rec && rec.guildName
        ? `Chủ thành: <font color="#5cf2ff">${rec.guildName}</font>`
        : `Chủ thành: <font color="#cbd5e1">Quân Thủ Thành NPC</font>`;
      const statusHtml =
        state === 'O'
          ? `<font color="#4ade80">Quân Đoàn đang chiếm giữ</font>`
          : state === 'A'
          ? `<font color="#facc15">Sẵn sàng công chiếm (Bấm để vào)</font>`
          : `<font color="#94a3b8">Chiếm thành tuyến ngoài để mở khóa</font>`;

      lines.push(`${c.slot}\t${state}\t${c.up}\t${cityHtml}\t${ownerHtml}\t${statusHtml}`);
    }
    return lines.join('\n') + '\n';
  }

  // ---- League Persistence & Queries ----
  isTeamEnrolledInLeague(sessionId, teamId) {
    const list = (this.league.enrolled && this.league.enrolled[String(sessionId || 1)]) || [];
    return list.includes(Number(teamId));
  }

  enrollTeamInLeague(sessionId, teamId) {
    const sid = String(Number(sessionId) || 1);
    const tid = Number(teamId) || 0;
    if (!tid) return { ok: false, already: false };
    if (!this.league.enrolled || typeof this.league.enrolled !== 'object') this.league.enrolled = {};
    if (!Array.isArray(this.league.enrolled[sid])) this.league.enrolled[sid] = [];
    if (this.league.enrolled[sid].includes(tid)) return { ok: true, already: true };
    this.league.enrolled[sid].push(tid);
    this.scheduleSave();
    return { ok: true, already: false };
  }

  queryLeagueTeams(page = 0, limit = 10, search = '') {
    const q = String(search || '').trim().toLowerCase();
    const realTeams = [];
    for (const g of this.guilds.values()) {
      for (const t of g.teams || []) {
        const wins = Math.max(0, Number(t.wins || 0));
        const loses = Math.max(0, Number(t.loses || 0));
        const totalGames = wins + loses;
        const winrate = totalGames > 0 ? Math.round((wins / totalGames) * 100) : 50;
        const enrolled = this.isTeamEnrolledInLeague(1, t.id);
        realTeams.push({
          nTeamId: Number(t.id),
          szTeamName: String(t.name || g.name),
          nTeamGlory: Math.max(100, Number(t.glory || 0) + Number(g.level || 1) * 100),
          nTeamScore: Math.max(1000, Number(t.merit || 0) + wins * 50 + (enrolled ? 200 : 0)),
          nTeamWintimes: wins,
          nTeamLosetimes: loses,
          nTeamWinrate: winrate,
          nQualifyTeam: 1,
        });
      }
    }
    const npcSeeds = [
      { nTeamId: 9001, szTeamName: 'Biệt Đội Thép', nTeamGlory: 2400, nTeamScore: 1850, nTeamWintimes: 12, nTeamLosetimes: 3, nTeamWinrate: 80, nQualifyTeam: 1 },
      { nTeamId: 9002, szTeamName: 'Hỏa Lực Rồng', nTeamGlory: 2100, nTeamScore: 1720, nTeamWintimes: 10, nTeamLosetimes: 4, nTeamWinrate: 71, nQualifyTeam: 1 },
      { nTeamId: 9003, szTeamName: 'Chiến Thần LAN', nTeamGlory: 1800, nTeamScore: 1610, nTeamWintimes: 8, nTeamLosetimes: 5, nTeamWinrate: 62, nQualifyTeam: 1 },
      { nTeamId: 9004, szTeamName: 'Đế Chế Tank', nTeamGlory: 1500, nTeamScore: 1490, nTeamWintimes: 6, nTeamLosetimes: 6, nTeamWinrate: 50, nQualifyTeam: 0 },
    ];
    let combined = realTeams.length >= 4 ? realTeams : realTeams.concat(npcSeeds.slice(0, 4 - realTeams.length));
    if (q) {
      combined = combined.filter((t) => t.szTeamName.toLowerCase().includes(q) || String(t.nTeamId) === q);
    }
    combined.sort((a, b) => b.nTeamScore - a.nTeamScore || b.nTeamGlory - a.nTeamGlory || a.nTeamId - b.nTeamId);
    const lim = Math.max(1, Math.min(50, Number(limit) || 10));
    const totalPages = Math.max(1, Math.ceil(combined.length / lim));
    const p = Math.max(0, Math.min(totalPages - 1, Number(page) || 0));
    const list = combined.slice(p * lim, (p + 1) * lim);
    return { p, total: totalPages, style: 'score', list };
  }

  getLeagueAwardsForPlayer(account) {
    if (!account) return [];
    const mg = this.getMemberGuild(account.accountOid);
    if (!mg || !mg.team || !this.isTeamEnrolledInLeague(1, mg.team.id)) {
      return [];
    }
    const claimed = (this.league.claimedAwards && this.league.claimedAwards[account.charUuid]) || [];
    const catalog = [
      {
        nAid: 1001,
        nRoundId: 1,
        szRoundName: 'Giải Đấu BangBang Mùa 1 · Quà Tham Gia',
        nExp: 2000,
        nGift: 500,
        nCoin: 25000,
        nTeamCoin: 500,
        nGlory: 200,
        nTank: 0,
        nItem1: 2600004, nItemcnt1: 5,
        nItem2: 3000151, nItemcnt2: 10,
        nItem3: 3000148, nItemcnt3: 5,
        nItem4: 0, nItemcnt4: 0,
        nItem5: 0, nItemcnt5: 0,
      },
      {
        nAid: 1002,
        nRoundId: 2,
        szRoundName: 'Giải Đấu BangBang Mùa 1 · Vòng Bảng',
        nExp: 5000,
        nGift: 1000,
        nCoin: 50000,
        nTeamCoin: 1000,
        nGlory: 500,
        nTank: 0,
        nItem1: 2600004, nItemcnt1: 10,
        nItem2: 3000151, nItemcnt2: 20,
        nItem3: 0, nItemcnt3: 0,
        nItem4: 0, nItemcnt4: 0,
        nItem5: 0, nItemcnt5: 0,
      },
    ];
    return catalog.map((a) => ({
      ...a,
      nDrawed: claimed.includes(a.nAid) ? 1 : 0,
    }));
  }

  claimLeagueAward(account, awardId) {
    if (!account) return { ok: false, reason: 'NO_ACCOUNT' };
    const aid = Number(awardId) || 0;
    if (aid <= 0) return { ok: false, reason: 'INVALID_AWARD_ID' };
    const all = this.getLeagueAwardsForPlayer(account);
    const row = all.find((a) => a.nAid === aid);
    if (!row) return { ok: false, reason: 'NONE_AVAILABLE' };
    if (row.nDrawed === 1) return { ok: false, reason: 'ALREADY_CLAIMED' };

    if (!this.league.claimedAwards || typeof this.league.claimedAwards !== 'object') this.league.claimedAwards = {};
    if (!Array.isArray(this.league.claimedAwards[account.charUuid])) this.league.claimedAwards[account.charUuid] = [];
    this.league.claimedAwards[account.charUuid].push(row.nAid);

    account.currency.m_iGolden += Number(row.nCoin || 0);
    account.currency.m_iSilver += Number(row.nGift || 0);
    if (row.nExp > 0) this.addExp(account, row.nExp);
    const grantedItems = [];
    for (let i = 1; i <= 5; i++) {
      const tid = Number(row[`nItem${i}`] || 0);
      const cnt = Number(row[`nItemcnt${i}`] || 0);
      if (tid > 0 && cnt > 0) {
        const cont = this.resolveItemContainer(tid, 2);
        grantedItems.push({ itemId: tid, count: cnt, cont, inst: this.addItem(account, cont, tid, cnt) });
      }
    }
    this.scheduleSave();
    return { ok: true, award: row, grantedItems };
  }

  // ---- Reputation (Điểm Uy Tín) Persistence ----
  getCurrentWeekKey() {
    const vnMs = Date.now() + 7 * 3600 * 1000;
    const d = new Date(vnMs);
    const yearStart = Date.UTC(d.getUTCFullYear(), 0, 1);
    const dayOfYear = Math.floor((Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()) - yearStart) / 86400000);
    const week = Math.floor((dayOfYear + 1) / 7) + 1;
    return `${d.getUTCFullYear()}-W${String(week).padStart(2, '0')}`;
  }

  adjustReputation(account, delta) {
    if (!account) return 100;
    const cur = Number(account.reputation != null ? account.reputation : 100);
    const next = Math.max(0, Math.min(100, Math.round(cur + Number(delta || 0))));
    if (next !== cur) {
      account.reputation = next;
      this.scheduleSave();
    }
    return next;
  }

  getReputationStatus(account) {
    const score = account ? Math.max(0, Math.min(100, Number(account.reputation != null ? account.reputation : 100))) : 100;
    const week = this.getCurrentWeekKey();
    const claimed = Boolean(account && account.reputationClaimedWeek === week);
    let status = 'locked';
    let tip = 'Đạt từ 90 Điểm Uy Tín trở lên để nhận thưởng hằng tuần.';
    if (claimed) {
      status = 'claimed';
      tip = 'Bạn đã nhận thưởng Uy Tín tuần này.';
    } else if (score >= 90) {
      status = 'claimable';
      tip = 'Bấm để nhận gói quà Uy Tín hằng tuần!';
    }
    return {
      score,
      max: 100,
      status,
      tip,
      notice: '',
      thresholds: [60, 90],
      rewards: [
        [2002064, 1],
        [2004003, 1],
        [2000162, 1],
        [2003175, 1],
      ],
      rules: [
        'Điểm Uy Tín dưới 60: không thể tham gia Đấu So Tài, Đấu Xếp Hạng, Đấu Đối Kháng.',
        'Điểm Uy Tín dưới 90: không thể tham gia Đấu Xếp Hạng.',
        'Đạt 90–100 Uy Tín: nhận thưởng tuần (+2/trận, -5 khi rời sớm).',
      ],
    };
  }

  claimReputationWeekly(account) {
    const st = this.getReputationStatus(account);
    if (!account) {
      return { ok: false, state: { ...st, notice: 'Vui lòng đăng nhập để nhận thưởng Uy Tín.' }, grantedItems: [] };
    }
    if (st.status === 'claimed') {
      return { ok: false, state: { ...st, notice: 'Bạn đã nhận thưởng Uy Tín tuần này rồi.' }, grantedItems: [] };
    }
    if (st.score < 90) {
      return { ok: false, state: { ...st, notice: 'Cần đạt tối thiểu 90 Điểm Uy Tín để nhận thưởng.' }, grantedItems: [] };
    }
    account.reputationClaimedWeek = this.getCurrentWeekKey();
    const grantedItems = [];
    for (const [itemId, count] of st.rewards) {
      const cont = this.resolveItemContainer(itemId, 2);
      const inst = this.addItem(account, cont, itemId, count);
      grantedItems.push({ itemId, count, cont, inst });
    }
    this.scheduleSave();
    const nextState = this.getReputationStatus(account);
    nextState.notice = 'Đã nhận thưởng Uy Tín tuần này vào Túi Đồ!';
    return { ok: true, state: nextState, grantedItems };
  }

  setHallTheme(theme) {
    const clean = String(theme || 'native').trim().toLowerCase();
    if (!/^[a-z0-9_]{1,24}$/.test(clean)) return this.hallTheme;
    this.hallTheme = clean;
    this.scheduleSave();
    return this.hallTheme;
  }
}

module.exports = {
  PersistenceStore,
  STARTER_TANK_IDS,
  DEFAULT_MASTER_HALO_ID,
  SUPPORTED_HALO_IDS,
  SUPPORTED_HALO_SET,
  DEFAULT_PVE_CITIES,
  CHALLENGE_NPCS,
  LOVE_RINGS,
  GUILD_SKILL_SLOTS,
  WORLD_BOSS_MAX_HP,
  EXPEDITION_HOURS,
  EXPEDITION_REWARDS,
  DEFAULT_GUILD_BOSSES,
  MASTER_PRENTICE_CONDS,
  MASTER_PRENTICE_AWARDS,
  VIP_THRESHOLDS,
  computeVipLevel,
  computeEloSection,
  hashPassword,
  verifyPassword,
  nowSec,
  todayKey,
  vnDateParts,
  vnMidnightSec,
  randToken,
};
