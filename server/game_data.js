'use strict';

const fs = require('fs');
const path = require('path');

const DATA_DIR = path.join(__dirname, 'data');
const ASSET_DIR = path.join(__dirname, 'public', 'godot', 'a');
const MAPS_DIR = path.join(ASSET_DIR, 'm');
const CLIENT_MAP4 = path.join(__dirname, '..', 'client_godot', 'assets', 'map4', 'map.json');

// Matches client_godot/battle/map_data.gd
const GRID_SIZE = 24;
const LOS_RANGE = {
  1: 840, 7: 840, 9: 840, 10: 840, 12: 840, 14: 840, 17: 840, 18: 840, 21: 840,
  34: 840, 35: 840, 36: 840, 37: 840, 50: 840, 70: 840, 169: 840, 170: 840,
  1201: 840, 1202: 840, 30: 720, 40: 600,
};
const EXTRA_WALLS = {
  1: [
    { x: 744, y: 864, w: 48, h: 24 },
    { x: 720, y: 888, w: 72, h: 72 },
    { x: 1680, y: 336, w: 96, h: 72 },
  ],
};

function loadJson(filename, fallback) {
  const full = path.join(DATA_DIR, filename);
  if (!fs.existsSync(full)) return fallback;
  return JSON.parse(fs.readFileSync(full, 'utf8'));
}

const tanksDb = loadJson('tanks.json', { tanks: {}, skinItems: {}, skinSkillOverrides: {}, skinQualityAttrs: {}, externals: {} });
const skillsDb = loadJson('skills.json', { skills: {}, effects: {}, bullets: {}, props: {}, commanderSkills: [] });
const buffsDb = loadJson('buffs.json', { buffs: {} });
const mapsDb = loadJson('maps.json', { maps: {} });
const npcsDb = loadJson('npcs.json', { npcs: {}, aiNpcs: {} });
const itemsDb = loadJson('items.json', { items: {}, presents: {}, haloItems: [], avatars: {}, decorates: {} });
const shopDb = loadJson('shop.json', { goods: [], boxes: {} });
const miscDb = loadJson('misc.json', {
  sprays: [], honors: [], quests: [], achievements: [],
  talents: { talents: [], groups: [], logic: {} },
  crystals: { items: {}, slots: [], attrNames: {}, attrGroups: {}, convert: [], recommend: {}, pieceItemId: 8000024 },
  battleExp: {}, charLevels: [], militaryRanks: [], pvpSections: [], faces: [],
});
const battleWorldDb = loadJson('battle_world.json', {
  sceneItems: {}, airdropPickups: [], portals: {}, soloPve: {}, cities: [],
  mapDrops: {}, mapOutputItems: {}, cosmicMaps: [], pveScripts: {}, pveHardToNormal: {}, mapHazards: {},
  secondDrops: {}, pveBalance: {}, worldBossMap: {},
});
const systemsDb = loadJson('systems.json', {
  itemConverts: [], skinChips: {}, mysticalShop: [], tankRentList: [],
  signIn: {}, newSignIn: [], eventsConfig: {}, limitAwards: [], territory: null, roulette: [], fairConfig: {},
  stages: [], dailyBattleSettle: [], vip: [], boosters: {}, boosterLevels: [],
  helperConfig: {}, guildLevels: [], guildSkills: [],
  guildBoss: [], tankSoul: {}, rareTanks: [], fund: [], yCards: [], yCardLevels: [],
  chatFilters: [], systemTips: {}, masterConditions: [], socialAwards: [], activities: [],
});
const SYSTEM_TIP_XML_PATH = path.join(DATA_DIR, 'SystemTip_table.xml');
let systemTipXmlCache = null;
const tankKitsDb = loadJson('tank_kits.json', { kits: {} });

// Guard against orphan stub tanks (e.g., ghost stub 10000116 with all-zero skills & no bullet)
function isValidTankRecord(t) {
  if (!t || Number(t.id) <= 0 || Number(t.id) === 10000116) return false;
  if (!Number(t.bulletSkillId) && (!Array.isArray(t.skills) || t.skills.every((s) => Number(s) === 0))) return false;
  return true;
}

// Backfill Tank 10000123 (Lôi Đình) II/III skins (items 2912311/2912312 -> externals 10924/10925)
// which exist in items.json, garagex.skins, garage.looks, and a/index.json externals but had itemId=0 in tanks.json.
const BACKFILL_SKIN_ITEMS = {
  2912311: [10000123, 10924, 2],
  2912312: [10000123, 10925, 3],
};
if (!tanksDb.skinItems || typeof tanksDb.skinItems !== 'object') tanksDb.skinItems = {};
for (const [sidStr, tuple] of Object.entries(BACKFILL_SKIN_ITEMS)) {
  if (!tanksDb.skinItems[sidStr]) {
    tanksDb.skinItems[sidStr] = tuple.slice();
  }
  const tRec = tanksDb.tanks && tanksDb.tanks[String(tuple[0])];
  if (tRec && Array.isArray(tRec.skins)) {
    const sRec = tRec.skins.find((s) => Number(s && s.externalId) === Number(tuple[1]));
    if (sRec && !Number(sRec.itemId)) {
      sRec.itemId = Number(sidStr);
    }
  }
}

// Pre-build fast O(1) indexes
const allTanksList = Object.values(tanksDb.tanks)
  .filter(isValidTankRecord)
  .sort((a, b) => (b.sort - a.sort) || (a.id - b.id));
const allMapsList = Object.values(mapsDb.maps).sort((a, b) => a.id - b.id);
const shopById = new Map();
const shopByTab = new Map();       // `${gt}:${st}` -> ShopGood[]
const shopByTabAll = new Map();    // `${gt}` -> ShopGood[]
const shopByTemplate = new Map();  // templateOid -> ShopGood[]
const shopByTank = new Map();      // tankId -> ShopGood[]

for (const g of shopDb.goods) {
  shopById.set(Number(g.goodsId), g);
  const tabKey = `${g.firstLabel}:${g.secondLabel}`;
  if (!shopByTab.has(tabKey)) shopByTab.set(tabKey, []);
  shopByTab.get(tabKey).push(g);

  const gtKey = String(g.firstLabel);
  if (!shopByTabAll.has(gtKey)) shopByTabAll.set(gtKey, []);
  shopByTabAll.get(gtKey).push(g);

  const tid = Number(g.templateOid);
  if (!shopByTemplate.has(tid)) shopByTemplate.set(tid, []);
  shopByTemplate.get(tid).push(g);

  if (Number(g.tankId) > 0) {
    const tk = Number(g.tankId);
    if (!shopByTank.has(tk)) shopByTank.set(tk, []);
    shopByTank.get(tk).push(g);
  }
}

const commanderSkillById = new Map();
for (const cs of skillsDb.commanderSkills) {
  commanderSkillById.set(Number(cs.comSkillId), cs);
}

const achievementById = new Map();
for (const a of miscDb.achievements) {
  achievementById.set(Number(a.id), a);
}

const honorById = new Map();
for (const h of miscDb.honors) {
  honorById.set(Number(h.id), h);
}

const sprayById = new Map();
for (const s of miscDb.sprays) {
  sprayById.set(Number(s.id), s);
}

const questById = new Map();
for (const q of miscDb.quests) {
  questById.set(Number(q.id), q);
}

// Phase 2 O(1) indexes
const allSceneItemsList = Object.values(battleWorldDb.sceneItems);
const allPortalsList = Object.values(battleWorldDb.portals);
const allSoloPveList = Object.values(battleWorldDb.soloPve);
const cityById = new Map();
for (const c of battleWorldDb.cities) cityById.set(Number(c.id), c);

const itemConvertById = new Map();
const itemConvertsByType = new Map();
for (const ic of systemsDb.itemConverts) {
  itemConvertById.set(Number(ic.id), ic);
  const t = Number(ic.type) || 0;
  if (!itemConvertsByType.has(t)) itemConvertsByType.set(t, []);
  itemConvertsByType.get(t).push(ic);
}
const allSkinChipsList = Object.values(systemsDb.skinChips);
const mysticalByTank = new Map();
for (const m of systemsDb.mysticalShop) mysticalByTank.set(Number(m.tankId), m);

const stageById = new Map();
for (const st of systemsDb.stages) stageById.set(Number(st.id), st);

const vipByLevel = new Map();
for (const v of systemsDb.vip) vipByLevel.set(Number(v.level), v);

const allBoostersList = Object.values(systemsDb.boosters);

const guildLevelByLv = new Map();
for (const gl of systemsDb.guildLevels) guildLevelByLv.set(Number(gl.level), gl);

const guildSkillsById = new Map();
const guildSkillByKey = new Map();
for (const gs of systemsDb.guildSkills) {
  const sid = Number(gs.guildSkillId);
  if (!guildSkillsById.has(sid)) guildSkillsById.set(sid, []);
  guildSkillsById.get(sid).push(gs);
  guildSkillByKey.set(`${sid}:${Number(gs.level)}`, gs);
}

// Phase 3 O(1) indexes
const allTankKitsList = Object.values(tankKitsDb.kits);
const cosmicByMapId = new Map();
const cosmicByFloor = new Map();
for (const cm of battleWorldDb.cosmicMaps || []) {
  // Official Cosmic Secret Realm timer: 600s on boss floors (5, 10, 15, 20, 25, 30), 300s on normal floors (battle_state.gd:569)
  const floorNum = Number(cm.floor) || 0;
  cm.durationSec = floorNum > 0 && floorNum % 5 === 0 ? 600 : (Number(cm.durationSec) || 300);
  cosmicByMapId.set(Number(cm.mapId), cm);
  cosmicByFloor.set(floorNum, cm);
}
const guildBossById = new Map();
for (const gb of systemsDb.guildBoss || []) guildBossById.set(Number(gb.bossId), gb);
const socialAwardById = new Map();
for (const sa of systemsDb.socialAwards || []) socialAwardById.set(Number(sa.awardId), sa);
const activityById = new Map();
for (const act of systemsDb.activities || []) activityById.set(Number(act.id), act);

const mapLayoutCache = new Map();

function keyOf(id) {
  return String(Number(id));
}

// ============================================================================
// Tanks & Progression
// ============================================================================

function getTank(tpltId) {
  const t = tanksDb.tanks[keyOf(tpltId)];
  return isValidTankRecord(t) ? t : null;
}

function getAllTanks() {
  return allTanksList;
}

function getTankExternal(tpltId, level = 1) {
  const t = getTank(tpltId);
  if (!t) return 123;
  const lvRow = t.levels && (t.levels[String(level)] || t.levels['1']);
  return (lvRow && lvRow.externalId) || t.defaultExternal || 123;
}

function getTankStats(tpltId, level = 1, strengthenLevel = 0) {
  const t = getTank(tpltId);
  const lv = Math.max(1, Number(level) || 1);
  const stth = Math.max(0, Number(strengthenLevel) || 0);
  if (!t) {
    return {
      tankId: Number(tpltId) || 0,
      level: lv,
      strengthenLevel: stth,
      externalId: 123,
      hp: 2200,
      maxHp: 2200,
      mp: 0,
      maxMp: 0,
      mpRecover: 0,
      mpRecInterv: 0,
      attack: 220,
      egAttack: 120,
      effectiveAttack: 220,
      armor: 150,
      egArmor: 150,
      centesis: 30,
      egCentesis: 18,
      fireIntervalMs: 800,
      fireRange: 480,
      speed: 170,
      isEnergy: false,
      salePrice: 100,
    };
  }
  const levels = t.levels || {};
  let effLv = lv;
  let row = levels[String(effLv)];
  if (!row) {
    const definedLvs = Object.keys(levels).map(Number).filter((n) => Number.isFinite(n) && n > 0).sort((a, b) => a - b);
    if (definedLvs.length > 0) {
      effLv = lv > definedLvs[definedLvs.length - 1] ? definedLvs[definedLvs.length - 1] : definedLvs[0];
      row = levels[String(effLv)];
    }
    if (!row) row = levels['1'] || Object.values(levels)[0];
  }
  const lv1 = levels['1'] || row;
  const stthTable = (t.strengthen && t.strengthen[String(effLv)]) || {};
  let stthBonus = { hp: 0, atk: 0 };
  if (stth > 0) {
    if (stthTable[String(stth)]) {
      stthBonus = stthTable[String(stth)];
    } else {
      const stKeys = Object.keys(stthTable).map(Number).filter((n) => Number.isFinite(n) && n > 0).sort((a, b) => a - b);
      if (stKeys.length > 0 && stth > stKeys[stKeys.length - 1]) {
        stthBonus = stthTable[String(stKeys[stKeys.length - 1])] || stthBonus;
      }
    }
  }

  const isEnergy = Number(t.type) !== 1;
  const baseHp = Number(row.hp) || 2200;
  const hp = baseHp + (Number(stthBonus.hp) || 0);
  const baseAtk = Number(row.attack) || 200;
  const baseEgAtk = Number(row.egAttack) || 100;
  const atkBonus = Number(stthBonus.atk) || 0;
  // Official TankInstanceTool / combat_data.py: nAttackValue adds to BOTH iAttack and iEgAtk
  const attack = baseAtk + atkBonus;
  const egAttack = baseEgAtk + atkBonus;
  const effectiveAttack = isEnergy ? egAttack : attack;
  // Preserve authentic 0 MP on cooldown-only tanks (and negative mpRecover e.g. tank 10000062)
  const mp = row.mp != null ? Number(row.mp) : 0;
  const mpRecover = row.mpRecover != null ? Number(row.mpRecover) : 0;
  const mpRecInterv = row.mpRecInterv != null ? Number(row.mpRecInterv) : 0;

  return {
    tankId: t.id,
    level: lv,
    strengthenLevel: stth,
    externalId: Number(row.externalId) || t.defaultExternal || 123,
    hp,
    maxHp: hp,
    mp,
    maxMp: mp,
    mpRecover,
    mpRecInterv,
    attack,
    egAttack,
    effectiveAttack,
    armor: Number(row.armor) || 150,
    egArmor: Number(row.egArmor) || 150,
    centesis: Number(row.centesis) || 30,
    egCentesis: Number(row.egCentesis) || 18,
    fireIntervalMs: Number(row.fireIntervalMs) || 800,
    fireRange: Number(lv1.fireRange || row.fireRange) || 480,
    speed: Number(row.speed) || 170,
    isEnergy,
    salePrice: Number(row.salePrice) || 100,
  };
}

function getTankSkills(tpltId, externalId = 0) {
  const t = getTank(tpltId);
  if (!t) {
    return {
      tankId: Number(tpltId) || 0,
      externalId: Number(externalId) || 0,
      normal: 363100,
      e: 363201,
      space: 363301,
      passive: 363101,
      r: 363401,
      all: [363100, 363201, 363301, 363101, 363401],
      bySlot: { 0: 363100, 1: 363201, 2: 363301, 3: 363101, 10: 363401 },
    };
  }
  const base = Array.isArray(t.skills) ? t.skills.slice(0, 4) : [0, 0, 0, 0];
  while (base.length < 4) base.push(0);

  const ext = Number(externalId) || 0;
  let normal = Number(t.bulletSkillId) || 363100;
  if (ext > 0) {
    const ov = tanksDb.skinSkillOverrides && tanksDb.skinSkillOverrides[String(ext)];
    if (Array.isArray(ov)) {
      for (let i = 0; i < Math.min(4, ov.length); i++) {
        if (Number(ov[i]) > 0) base[i] = Number(ov[i]);
      }
    }
    const nbOv = tanksDb.skinNormalBullets && Number(tanksDb.skinNormalBullets[String(ext)]);
    if (nbOv > 0 && skillsDb.skills && skillsDb.skills[String(nbOv)]) {
      normal = nbOv;
    }
  }

  // Strict slot mapping: base[0] -> E (1), base[1] -> Space (2), base[2] -> Passive (3, skip 0 & virtual 370101), base[3] -> R (10, skip 0)
  const e = Number(base[0]) || 0;
  const space = Number(base[1]) || 0;
  const rawPassive = Number(base[2]) || 0;
  const passive = rawPassive > 0 && rawPassive !== 370101 ? rawPassive : 0;
  const r = Number(base[3]) || 0;
  const all = [normal, e, space, passive, r].filter((id) => id > 0);
  const bySlot = { 0: normal, 1: e, 2: space, 3: passive, 10: r };

  return {
    tankId: t.id,
    externalId: ext || t.defaultExternal || 0,
    normal,
    e,
    space,
    passive,
    r,
    all,
    bySlot,
  };
}

function getTankSkins(tpltId) {
  const t = getTank(tpltId);
  return t && Array.isArray(t.skins) ? t.skins : [];
}

function getSkinNormalBullet(externalId) {
  const ext = Number(externalId) || 0;
  if (ext <= 0 || !tanksDb.skinNormalBullets) return 0;
  return Number(tanksDb.skinNormalBullets[String(ext)]) || 0;
}

function getTankUpgradeCost(tpltId, level = 1) {
  const t = getTank(tpltId);
  if (!t || !t.levels) return [];
  const row = t.levels[String(level)];
  if (!row || !Array.isArray(row.upCost)) return [];
  return row.upCost.map(([itemId, count]) => ({ itemId, count }));
}

function getTankStrengthenCost(tpltId, level = 1, nextStthLevel = 1) {
  const t = getTank(tpltId);
  if (!t || !t.strengthen) return null;
  const lvTable = t.strengthen[String(level)];
  if (!lvTable) return null;
  const row = lvTable[String(nextStthLevel)];
  if (!row) return null;
  const prev = lvTable[String(nextStthLevel - 1)] || { hp: 0, atk: 0 };
  return {
    hpGain: (Number(row.hp) || 0) - (Number(prev.hp) || 0),
    atkGain: (Number(row.atk) || 0) - (Number(prev.atk) || 0),
    totalHpBonus: Number(row.hp) || 0,
    totalAtkBonus: Number(row.atk) || 0,
    cost: (row.cost || []).map(([itemId, count]) => ({ itemId, count })),
  };
}

function getTankSkinByItem(itemId) {
  const arr = tanksDb.skinItems[keyOf(itemId)];
  if (!arr || arr.length < 2) return null;
  const tankId = Number(arr[0]);
  const externalId = Number(arr[1]);
  const quality = Number(arr[2]) || 4;
  const item = getItem(itemId);
  return {
    itemId: Number(itemId),
    tankId,
    externalId,
    quality,
    name: item ? item.name : `Skin ${externalId}`,
  };
}

// ============================================================================
// Skills, Effects, Bullets, Buffs, Props
// ============================================================================

function getSkill(skillId) {
  return skillsDb.skills[keyOf(skillId)] || null;
}

function getEffect(effectId) {
  return skillsDb.effects[keyOf(effectId)] || null;
}

function getEffectChain(effectId, maxHops = 8) {
  const out = [];
  const seen = new Set();
  let cur = Number(effectId) || 0;
  while (cur > 0 && !seen.has(cur) && out.length < maxHops) {
    seen.add(cur);
    const eff = getEffect(cur);
    if (!eff) break;
    out.push(eff);
    cur = Number(eff.nextId) || 0;
  }
  return out;
}

function getBullet(bulletId) {
  return skillsDb.bullets[keyOf(bulletId)] || null;
}

function getBuff(buffId) {
  return buffsDb.buffs[keyOf(buffId)] || null;
}

function getProp(propId) {
  return skillsDb.props[keyOf(propId)] || null;
}

// Enriched Commander & Guild Active Skills (Key Q — Slot 4 / 13)
const COMMANDER_Q_EFFECT_MAP = {
  510101: 'heal_haste',     // Mưa Sương (15% maxHP AoE heal + 30% speed)
  510201: 'shield',         // Khiên Thép (Shield 10s)
  510301: 'triple_burst',   // Liên Xạ (3-burst normal fire 6s)
  510401: 'triple_spread',  // Tán Xạ (3-spread normal fire 6s)
  510501: 'stealth',        // Ẩn Thân (Stealth up to 12s)
  510601: 'dot_true',       // Mất Máu (3% maxHP/s true DoT 5s — Ignite)
  510701: 'cleanse',        // Tịnh Hóa (Cleanse debuffs, usable in stun)
  510801: 'weaken',         // Suy Nhược (-50% speed/atk/fireRate 3s)
  510901: 'amp',            // Cường Hóa (+30% damage & heal 6s)
  511001: 'blink',          // Đột Kích (Flash / Blink teleport)
  511101: 'knockback_haste',// Bão Táp (Knockback + slow + haste)
  511201: 'invuln',         // Kim Cang Bất Hoại (Invulnerable statue)
  511301: 'cdr_e',          // Tăng Tốc Nạp (-10s E cooldown)
  511401: 'execute',        // Trảm Sát (20% missing HP true dmg AoE)
  511501: 'smite',          // Trừng Trị (True damage + 50% slow)
};

const enrichedCommanderSkills = [];
const commanderSkillBySkillId = new Map();
const commanderSkillByGroupLv = new Map();

function buildEnrichedCommanderSkill(comSkillId, skillId, unlockLv, level = 1) {
  const sk = skillsDb.skills[String(skillId)] || null;
  const baseSkillId = Math.floor(Number(skillId) / 100) * 100 + 1;
  const qEffect = COMMANDER_Q_EFFECT_MAP[skillId] || COMMANDER_Q_EFFECT_MAP[baseSkillId] || 'heal_haste';
  return {
    comSkillId: Number(comSkillId),
    skillId: Number(skillId),
    level: Number(level) || 1,
    unlockLv: Number(unlockLv) || 1,
    name: (sk && sk.name) || `Commander Skill ${comSkillId}`,
    desc: (sk && sk.desc) || '',
    icon: (sk && sk.icon) || '',
    coolTimeMs: (sk && sk.coolTimeMs) || 60000,
    range: (sk && sk.range) || 400,
    selectType: sk ? sk.selectType : 0,
    selectRange: (sk && sk.selectRange) || 240,
    useInStun: sk ? sk.useInStun : (qEffect === 'cleanse' ? 1 : 0),
    qEffect,
    effectSummary: (sk && sk.effectSummary) || null,
    skill: sk,
  };
}

for (const cs of skillsDb.commanderSkills) {
  const enriched = buildEnrichedCommanderSkill(cs.comSkillId, cs.skillId, cs.unlockLv, 1);
  enrichedCommanderSkills.push(enriched);
  commanderSkillById.set(enriched.comSkillId, enriched);
  commanderSkillBySkillId.set(enriched.skillId, enriched);
  commanderSkillByGroupLv.set(`${enriched.comSkillId}:1`, enriched);
}
// Also include Guild active skills (Lv 1..9, including 511401 Trảm Sát & 511501 Trừng Trị)
for (const gs of systemsDb.guildSkills || []) {
  const pvpId = Number(gs.pvpSkillId);
  const gid = Number(gs.guildSkillId);
  const lv = Math.max(1, Number(gs.level) || 1);
  if (pvpId >= 510000 && pvpId < 520000) {
    const baseSkillId = Math.floor(pvpId / 100) * 100 + 1;
    let entry = commanderSkillBySkillId.get(pvpId);
    if (!entry) {
      const baseEnriched = commanderSkillBySkillId.get(baseSkillId) ||
        buildEnrichedCommanderSkill(gid, baseSkillId, gs.charLevelMin, 1);
      entry = {
        ...buildEnrichedCommanderSkill(gid, pvpId, gs.charLevelMin, lv),
        qEffect: COMMANDER_Q_EFFECT_MAP[baseSkillId] || baseEnriched.qEffect,
      };
      commanderSkillBySkillId.set(pvpId, entry);
    }
    commanderSkillByGroupLv.set(`${gid}:${lv}`, entry);
    if (lv === 1 && pvpId === baseSkillId && !enrichedCommanderSkills.some((x) => x.skillId === pvpId)) {
      enrichedCommanderSkills.push(entry);
    }
    if (!commanderSkillById.has(gid)) {
      commanderSkillById.set(gid, entry);
    }
  }
}

function getCommanderSkills() {
  return enrichedCommanderSkills;
}

function getAllCommanderSkills() {
  return enrichedCommanderSkills;
}

function getCommanderSkill(idOrSkillId, level = 0) {
  const n = Number(idOrSkillId) || 0;
  if (n <= 0) return null;
  // Support packed (groupId << 4) | level encoding from m_nCommandSkill (guild_combat.py:74-76)
  if (n >= 16000 && n < 100000) {
    const packedGroup = n >> 4;
    const packedLv = Math.max(1, Math.min(9, (n & 0x0f) || Number(level) || 1));
    return (
      commanderSkillByGroupLv.get(`${packedGroup}:${packedLv}`) ||
      commanderSkillById.get(packedGroup) ||
      null
    );
  }
  const lv = Number(level) || 0;
  if (lv > 0) {
    const clampedLv = Math.max(1, Math.min(9, lv));
    const byGroupLv = commanderSkillByGroupLv.get(`${n}:${clampedLv}`);
    if (byGroupLv) return byGroupLv;
    if (n >= 510000 && n < 520000) {
      const targetSkillId = Math.floor(n / 100) * 100 + clampedLv;
      const bySkLv = commanderSkillBySkillId.get(targetSkillId);
      if (bySkLv) return bySkLv;
    }
  }
  return commanderSkillById.get(n) || commanderSkillBySkillId.get(n) || null;
}

function getDefaultCommanderSkill() {
  return commanderSkillById.get(1100) || enrichedCommanderSkills[0] || null;
}

// ============================================================================
// Phase 4: Unified RPG Stat Calculator & Bag Chest/Box/Card Roller
// ============================================================================

function getSkinQualityAttrs(tpltId) {
  return (tanksDb.skinQualityAttrs && tanksDb.skinQualityAttrs[keyOf(tpltId)]) || [];
}

function getCrystalAttr(groupId) {
  return (miscDb.crystals && miscDb.crystals.attrGroups && miscDb.crystals.attrGroups[keyOf(groupId)]) || [];
}

function applyRpgAttr(acc, attrType, valType, rawVal) {
  const v = Number(rawVal);
  if (!Number.isFinite(v) || v === 0) return;
  const isPct = Number(valType) === 2;
  const target = isPct ? acc.pct : acc.flat;
  switch (Number(attrType)) {
    case 1: target.attack += v; target.egAttack += v; break;
    case 2: target.armor += v; target.egArmor += v; break;
    case 3: target.centesis += v; target.egCentesis += v; break;
    case 4: target.attack += v; break;
    case 5: target.egAttack += v; break;
    case 6: target.armor += v; break;
    case 7: target.egArmor += v; break;
    case 8: target.centesis += v; break;
    case 9: target.egCentesis += v; break;
    case 10: target.fireRate += v; break;
    case 11: target.speed += v; break;
    case 12: target.hp += v; break;
    case 13: acc.respawnReduction += Math.abs(v); break;
    case 14:
    case 16: acc.cdr += Math.abs(v); break;
    case 15: acc.guildSkillCdr += Math.abs(v); break;
    case 17:
    case 18: acc.damageAmp += v; break;
    case 19: acc.damageTakenMod += v; break;
    case 20: acc.skillDmgTakenMod += v; break;
    case 22: target.fireRange += v; break;
    case 23: acc.bulletSpeedPct += v; break;
    case 24: acc.effectDurationMod += Math.abs(v); break;
    case 25: target.mp += v; break;
    case 26: acc.hpRegen5s += v; break;
    case 27: acc.critRate += v; break;
    case 28:
    case 29: acc.lifesteal += v; break;
    default: break;
  }
}

function makeAttrBucket() {
  return {
    flat: { hp: 0, mp: 0, attack: 0, egAttack: 0, armor: 0, egArmor: 0, centesis: 0, egCentesis: 0, speed: 0, fireRate: 0, fireRange: 0 },
    pct: { hp: 0, mp: 0, attack: 0, egAttack: 0, armor: 0, egArmor: 0, centesis: 0, egCentesis: 0, speed: 0, fireRate: 0, fireRange: 0 },
    cdr: 0,
    respawnReduction: 0,
    guildSkillCdr: 0,
    critRate: 0,
    damageAmp: 0,
    damageTakenMod: 0,
    skillDmgTakenMod: 0,
    bulletSpeedPct: 0,
    effectDurationMod: 0,
    lifesteal: 0,
    hpRegen5s: 0,
  };
}

function mergeAttrBucket(dst, src) {
  for (const k of Object.keys(dst.flat)) dst.flat[k] += src.flat[k];
  for (const k of Object.keys(dst.pct)) dst.pct[k] += src.pct[k];
  dst.cdr += src.cdr;
  dst.respawnReduction += src.respawnReduction;
  dst.guildSkillCdr += src.guildSkillCdr;
  dst.critRate += src.critRate;
  dst.damageAmp += src.damageAmp;
  dst.damageTakenMod += src.damageTakenMod;
  dst.skillDmgTakenMod += src.skillDmgTakenMod;
  dst.bulletSpeedPct += src.bulletSpeedPct;
  dst.effectDurationMod += src.effectDurationMod;
  dst.lifesteal += src.lifesteal;
  dst.hpRegen5s += src.hpRegen5s;
}

// Passive Guild Skill base curves (500101..508101)
const PASSIVE_GUILD_SKILL_ATTRS = {
  1200: { attrType: 12, valType: 1, perLv: 25 },     // Tăng Sinh Lực (+HP)
  1300: { attrType: 6, valType: 1, perLv: 4 },       // Giáp Dày (+PhysArmor)
  1400: { attrType: 7, valType: 1, perLv: 4 },       // Khiên Năng Lượng (+EgArmor)
  1600: { attrType: 4, valType: 1, perLv: 4 },       // Tăng Công Vật Lý (+PhysAtk)
  1700: { attrType: 5, valType: 1, perLv: 4 },       // Tăng Công Năng Lượng (+EgAtk)
  2100: { attrType: 8, valType: 1, perLv: 2 },       // Xuyên Giáp (+PhysPen)
  2200: { attrType: 9, valType: 1, perLv: 2 },       // Xuyên Khiên (+EgPen)
  2500: { attrType: 10, valType: 2, perLv: 0.015 },  // Bắn Nhanh (+FireRate%)
  2800: { attrType: 11, valType: 2, perLv: 0.012 },  // Di Chuyển Nhanh (+Speed%)
};

// Exact Helper / Pet attribute & score calculation (matches boosters.py:181-203)
function computeHelperStats(helper) {
  if (!helper || Number(helper.templateId || helper.id) <= 0) {
    return { active: false, hp: 0, attack: 0, armor: 0, penetration: 0, score: 0 };
  }
  const tplId = Number(helper.templateId || helper.id);
  let hTpl = getBoosterTemplate(tplId);
  if (!hTpl) {
    const it = getItem(tplId);
    if (it && it.reuseA > 0) hTpl = getBoosterTemplate(it.reuseA);
  }
  if (!hTpl) {
    return { active: false, hp: 0, attack: 0, armor: 0, penetration: 0, score: 0 };
  }
  const hLv = Math.max(0, Number(helper.level != null ? helper.level : 1));
  const hUpRaw = Math.max(0, Number(helper.upLevel || 0));
  const hRankRaw = Math.max(0, Number(helper.rank || 0));
  const upCost = Math.max(0, Number(helper.upCost || 0));
  const rankCost = Math.max(0, Number(helper.rankCost || 0));

  const helperCosts = (systemsDb.helperConfig && systemsDb.helperConfig.cost) || {};
  const calcProgress = (kind, lv, consumed) => {
    if (consumed <= 0) return lv;
    const tbl = helperCosts[String(kind)];
    const nextRow = tbl && tbl[String(lv + 1)];
    const maxNeed = Array.isArray(nextRow) && nextRow.length >= 4 ? Number(nextRow[3]) : 0;
    if (maxNeed > 0) {
      return lv + Math.floor((consumed / maxNeed) * 100) / 100;
    }
    return lv;
  };
  const up = calcProgress(1, hUpRaw, upCost);
  const rank = calcProgress(2, hRankRaw, rankCost);
  const levelFactor = 1 + hLv * 0.05;

  const calcStat = (baseVal, attrCode) => {
    const base = Number(baseVal || 0) * levelFactor;
    let extra = 0;
    if (attrCode === Number(hTpl.typeA)) {
      extra = (base * (up * Number(hTpl.addA || 0) + Number(hTpl.valueA || 0))) / 10000000;
    } else if (attrCode === Number(hTpl.typeB)) {
      extra = (base * (up * Number(hTpl.addB || 0) + Number(hTpl.valueB || 0))) / 10000000;
    }
    return Math.floor(base + extra + base * ((rank * rank) / 120 + rank / 12));
  };

  const hp = calcStat(hTpl.hp, 4);
  const attack = calcStat(hTpl.attack, 1);
  const armor = calcStat(hTpl.armor, 3);
  const penetration = calcStat(hTpl.centesis, 2);
  const score = Math.floor(
    1000 *
      levelFactor *
      (1 + (Number(hTpl.aptitude || 1) * 4) / 50) *
      (1.025 + (rank * rank) / 120 + rank / 12 + 0.0125 * up)
  );
  return { active: true, hp, attack, armor, penetration, score };
}

function computeTankBattleStats(tankInst, progression = {}) {
  const tpltId = Number((tankInst && (tankInst.m_tpltId || tankInst.tankId || tankInst.id)) || tankInst || 10000001);
  const level = Math.max(1, Number((tankInst && (tankInst.m_level || tankInst.level)) || 1));
  const stthLevel = Math.max(0, Number((tankInst && (tankInst.m_stthLevel ?? tankInst.strengthenLevel ?? tankInst.stthLevel)) || 0));
  const prog = progression || {};
  const isPve = prog.isPve === true;
  const excludeHelperInBattle = prog.isPve === false;

  const baseLv = getTankStats(tpltId, level, 0);
  const withStth = getTankStats(tpltId, level, stthLevel);
  const externalId = Number(prog.wornExternalId || (tankInst && (tankInst.m_externalId || tankInst.externalId)) || withStth.externalId || 123);

  const total = makeAttrBucket();
  const skinB = makeAttrBucket();
  const crystalB = makeAttrBucket();
  const talentB = makeAttrBucket();
  const guildB = makeAttrBucket();
  const helperB = makeAttrBucket();

  // 1. Owned Skin Collection Milestones (exact combat_math.py:402-442 + SkinQualityAttrTemplate)
  const ownedSkins = Array.isArray(prog.ownedSkins) ? prog.ownedSkins : [];
  const ownedSkinNumSet = new Set(ownedSkins.map((x) => Number(x) || 0).filter((n) => n > 0));
  const tankObj = getTank(tpltId);
  const tankSkinSet = new Set();
  const ownedQualities = new Set();
  if (tankObj && Array.isArray(tankObj.skins)) {
    for (const sk of tankObj.skins) {
      const matched =
        (sk.externalId && ownedSkinNumSet.has(Number(sk.externalId))) ||
        (sk.itemId && ownedSkinNumSet.has(Number(sk.itemId)));
      if (matched) {
        tankSkinSet.add(sk.externalId || sk.itemId);
        const q = Number(sk.quality) || 0;
        if (q >= 2 && q <= 5) ownedQualities.add(q);
      }
    }
  }
  // Also match skin item IDs from tanksDb.skinItems directly (in case a skin item wasn't in looks)
  for (const oid of ownedSkinNumSet) {
    const arr = tanksDb.skinItems && tanksDb.skinItems[String(oid)];
    if (Array.isArray(arr) && Number(arr[0]) === tpltId) {
      tankSkinSet.add(Number(arr[1]) || oid);
      const q = Number(arr[2]) || 0;
      if (q >= 2 && q <= 5) ownedQualities.add(q);
    }
  }
  const activeSkinTypes = new Set();
  for (const q of ownedQualities) activeSkinTypes.add(q - 1);
  if (ownedQualities.size >= 1) activeSkinTypes.add(11);
  if (ownedQualities.size >= 2) activeSkinTypes.add(12);
  if (ownedQualities.size >= 3 && ownedQualities.has(5)) activeSkinTypes.add(13);
  if (ownedQualities.size === 4) activeSkinTypes.add(14);

  const skinQualRows = getSkinQualityAttrs(tpltId);
  const skinBornBuffIds = [];
  if (activeSkinTypes.size > 0 && skinQualRows.length > 0) {
    for (const row of skinQualRows) {
      if (!Array.isArray(row) || row.length < 4) continue;
      const activeType = Number(row[0]);
      if (!activeSkinTypes.has(activeType)) continue;
      const skinAttrType = Number(row[1]);
      const attrType = Number(row[2]);
      const valType = row.length >= 5 ? Number(row[3]) : (skinAttrType === 1 ? 2 : 0);
      const val = row.length >= 5 ? Number(row[4]) : Number(row[3]);
      if (skinAttrType === 1) {
        applyRpgAttr(skinB, attrType, valType || 2, val);
      } else if (skinAttrType === 2 && val > 0) {
        const bid = Math.round(val);
        if (!skinBornBuffIds.includes(bid)) skinBornBuffIds.push(bid);
      }
    }
  }
  mergeAttrBucket(total, skinB);

  // 2. 30-slot Crystal Scheme
  const crystalIds = Array.isArray(prog.crystals) ? prog.crystals : [];
  const crystalItemsMeta = (miscDb.crystals && miscDb.crystals.items) || {};
  for (const cid of crystalIds) {
    const idNum = Number(cid) || 0;
    if (idNum <= 0) continue;
    const cMeta = crystalItemsMeta[String(idNum)];
    let appliedAny = false;
    if (Array.isArray(cMeta) && Array.isArray(cMeta[6]) && cMeta[6].length > 0) {
      for (const tup of cMeta[6]) {
        if (Array.isArray(tup) && tup.length >= 3) {
          applyRpgAttr(crystalB, tup[0], tup[1], tup[2]);
          appliedAny = true;
        }
      }
    }
    if (!appliedAny) {
      const it = getItem(idNum);
      if (it && it.reuseC > 0) {
        for (const a of getCrystalAttr(it.reuseC)) {
          applyRpgAttr(crystalB, a.attrType, a.valType, a.val);
          appliedAny = true;
        }
      }
    }
    // Fallback for core crystals (e.g. 5610004) whose stats live in level/type
    if (!appliedAny && Array.isArray(cMeta) && cMeta.length >= 2) {
      const cType = Number(cMeta[0]) || 1;
      const cLv = Math.max(1, Number(cMeta[1]) || 1);
      if (cType === 1) applyRpgAttr(crystalB, 12, 1, cLv * 18);
      else if (cType === 2) applyRpgAttr(crystalB, 1, 1, cLv * 3);
      else if (cType === 3) applyRpgAttr(crystalB, 2, 1, cLv * 3);
      else applyRpgAttr(crystalB, 3, 1, cLv * 2);
    }
  }
  mergeAttrBucket(total, crystalB);

  // 3. Active Talent Tree (TalentLogicTemplate — PVP / Event / Garage only, gated off in PVE per talent_atlas.gd:188)
  const talentTree = (prog.talentPage && Array.isArray(prog.talentPage.talentTree))
    ? prog.talentPage.talentTree
    : (Array.isArray(prog.talents) ? prog.talents : []);
  const talentLogic = (miscDb.talents && miscDb.talents.logic) || {};
  const talentActiveNodes = [];
  if (!isPve) {
    for (const node of talentTree) {
      const tid = Number((node && (node.nTalentId ?? node.talentId ?? node.id)) ?? 0);
      const tlv = Number((node && (node.nLevel ?? node.nTalentLevel ?? node.level ?? node.lv)) ?? 0);
      if (tid <= 0 || tlv <= 0) continue;
      const lvTable = talentLogic[String(tid)];
      const entries = lvTable && (lvTable[String(tlv)] || lvTable['1']);
      if (Array.isArray(entries)) {
        for (const e of entries) {
          const tType = Number(e.talType) || 0;
          if (tType === 1) {
            // Gate passive stat math strictly to talType === 1 so talType === 2/3 buff-ID nodes never corrupt stats
            if (e.attrType > 0 && e.val !== 0) {
              applyRpgAttr(talentB, e.attrType, e.valType, e.val);
            }
          } else if (tType === 3 && Number(e.valType) === 2 && Math.abs(Number(e.val) || 0) < 1) {
            // Double-Edged Sword ("Kiếm Hai Lưỡi"): attrType 1 = +dmg dealt, attrType 2 = +dmg taken
            const v = Number(e.val) || 0;
            if (Number(e.attrType) === 1) talentB.damageAmp += v;
            else if (Number(e.attrType) === 2) talentB.damageTakenMod += v;
          } else if (tType === 2 || tType === 3) {
            const rawVal = Number(e.val) || 0;
            talentActiveNodes.push({
              id: tid,
              level: tlv,
              talType: tType,
              attrType: Number(e.attrType) || 0,
              val: rawVal,
              valType: Number(e.valType) || 0,
              buffId: rawVal >= 100000 ? Math.round(rawVal) : 0,
            });
          }
        }
      }
    }
    mergeAttrBucket(total, talentB);
  }

  // 4. Passive Guild Skills (exact GuildSkillTemplate + BuffTemplate, guild_combat.py:22-58)
  const guildSkills = Array.isArray(prog.guildSkills) ? prog.guildSkills : [];
  let activeGuildCount = 0;
  const passiveGuildBuffIds = [];
  for (const gs of guildSkills) {
    if (!gs) continue;
    // Ignore unequipped (slot === 0) and active Q slots (slot 1 / 4) when slot metadata is supplied
    if (gs.slot !== undefined && gs.slot !== null) {
      const sNum = Number(gs.slot);
      if (sNum < 5 || sNum > 8) continue;
    }
    const gid = Number(gs.skillId || gs.guildSkillId || gs.id || 0);
    const glv = Math.max(0, Number(gs.level || gs.lv || 0));
    if (gid <= 0 || glv <= 0) continue;
    const gsRow = getGuildSkill(gid, glv);
    if (gsRow) {
      const buffId = isPve ? Number(gsRow.pveSkillId || gsRow.pvpSkillId) : Number(gsRow.pvpSkillId);
      // Skip active Q skills (51xxxx)
      if (buffId >= 510000 && buffId < 520000) continue;
      if (buffId > 0 && !passiveGuildBuffIds.includes(buffId)) {
        passiveGuildBuffIds.push(buffId);
      }
      const bf = getBuff(buffId);
      if (bf && bf.typeParam > 0) {
        const attr = Number(bf.typeParam);
        const valA = Number(bf.valA || 0);
        const fixP = Number(bf.fixParam || 0);
        const vType = Number(bf.valType || 1);
        if (attr === 10) {
          applyRpgAttr(guildB, 10, 2, valA);
        } else if ((attr === 8 || attr === 9) && fixP > 0) {
          applyRpgAttr(guildB, attr, 2, fixP);
          applyRpgAttr(guildB, attr, vType, valA);
        } else {
          applyRpgAttr(guildB, attr, vType, valA);
        }
        activeGuildCount++;
        continue;
      }
    }
    const rule = PASSIVE_GUILD_SKILL_ATTRS[gid];
    if (rule) {
      applyRpgAttr(guildB, rule.attrType, rule.valType, rule.perLv * glv * (isPve ? 2 : 1));
      activeGuildCount++;
    }
  }
  mergeAttrBucket(total, guildB);

  // 5. Equipped Helper / Pet (exact boosters.py:181-203 & 309-352 PVE gating)
  const helper = prog.helper;
  const helperCalc = computeHelperStats(helper);
  if (helperCalc.active) {
    helperB.flat.hp += helperCalc.hp;
    helperB.flat.attack += helperCalc.attack;
    helperB.flat.egAttack += helperCalc.attack;
    helperB.flat.armor += helperCalc.armor;
    helperB.flat.egArmor += helperCalc.armor;
    helperB.flat.centesis += helperCalc.penetration;
    helperB.flat.egCentesis += helperCalc.penetration;
    if (!excludeHelperInBattle) {
      mergeAttrBucket(total, helperB);
    }
  }

  // Combine base + strengthen + all progression buckets cleanly
  const hp = Math.max(100, Math.round((withStth.hp + total.flat.hp) * (1 + total.pct.hp)));
  const mp = Math.max(0, Math.round((withStth.mp + total.flat.mp) * (1 + total.pct.mp)));
  const attack = Math.max(10, Math.round((withStth.attack + total.flat.attack) * (1 + total.pct.attack)));
  const egAttack = Math.max(10, Math.round((withStth.egAttack + total.flat.egAttack) * (1 + total.pct.egAttack)));
  const effectiveAttack = withStth.isEnergy ? egAttack : attack;
  const armor = Math.max(0, Math.round((withStth.armor + total.flat.armor) * (1 + total.pct.armor)));
  const egArmor = Math.max(0, Math.round((withStth.egArmor + total.flat.egArmor) * (1 + total.pct.egArmor)));
  // Official Guild Skill Pen formula: base * (1 + fixP) + flat (do not multiply flat valA by fixP)
  const centesis = Math.max(0, Math.round(withStth.centesis * (1 + total.pct.centesis) + total.flat.centesis));
  const egCentesis = Math.max(0, Math.round(withStth.egCentesis * (1 + total.pct.egCentesis) + total.flat.egCentesis));
  const speed = Math.max(80, Math.min(360, Math.round((withStth.speed + total.flat.speed) * (1 + total.pct.speed))));
  const fireRateMult = Math.max(0.25, Math.min(3.0, 1 + total.pct.fireRate + total.flat.fireRate / 100));
  const fireIntervalMs = Math.max(200, Math.round(withStth.fireIntervalMs / fireRateMult));
  const fireRange = Math.max(200, Math.round((withStth.fireRange + total.flat.fireRange) * (1 + total.pct.fireRange)));
  const critRate = Math.max(0, Math.min(0.85, Number((0.05 + total.critRate).toFixed(4))));
  const critDamage = 2.0;
  const cdr = Math.max(0, Math.min(0.50, Number(total.cdr.toFixed(4))));
  const respawnReduction = Math.max(0, Math.min(0.50, Number(total.respawnReduction.toFixed(4))));
  const guildSkillCdr = Math.max(0, Math.min(0.50, Number(total.guildSkillCdr.toFixed(4))));
  const damageAmp = Number((1 + total.damageAmp).toFixed(4));
  const damageTakenMod = Math.max(0.5, Number((1 + total.damageTakenMod).toFixed(4)));
  const skillDmgTakenMod = Math.max(0.5, Number((1 - Math.abs(total.skillDmgTakenMod)).toFixed(4)));
  const bulletSpeedPct = Math.max(0, Math.min(1.0, Number(total.bulletSpeedPct.toFixed(4))));
  const effectDurationMod = Math.max(0, Math.min(0.50, Number(total.effectDurationMod.toFixed(4))));
  const lifesteal = Math.max(0, Math.min(0.5, Number(total.lifesteal.toFixed(4))));
  const hpRegen5s = Math.max(0, Math.round(total.hpRegen5s));

  const combatPower = Math.round(
    hp * 0.22 +
    effectiveAttack * 3.8 +
    (armor + egArmor) * 1.6 +
    (centesis + egCentesis) * 2.5 +
    speed * 1.2 +
    (1000 / Math.max(200, fireIntervalMs)) * 180 +
    critRate * 800 +
    cdr * 600
  );

  return {
    tankId: withStth.tankId,
    level,
    strengthenLevel: stthLevel,
    externalId,
    hp,
    maxHp: hp,
    mp,
    maxMp: mp,
    mpRecover: withStth.mpRecover,
    mpRecInterv: withStth.mpRecInterv,
    attack,
    egAttack,
    effectiveAttack,
    armor,
    egArmor,
    centesis,
    egCentesis,
    critRate,
    critDamage,
    cdr,
    respawnReduction,
    guildSkillCdr,
    speed,
    fireIntervalMs,
    fireRange,
    isEnergy: withStth.isEnergy,
    damageAmp,
    damageTakenMod,
    skillDmgTakenMod,
    bulletSpeedPct,
    effectDurationMod,
    lifesteal,
    hpRegen5s,
    salePrice: withStth.salePrice,
    combatPower,
    breakdown: {
      base: { hp: baseLv.hp, attack: baseLv.attack, egAttack: baseLv.egAttack, armor: baseLv.armor, egArmor: baseLv.egArmor },
      strengthen: { hp: withStth.hp - baseLv.hp, attack: withStth.attack - baseLv.attack, egAttack: withStth.egAttack - baseLv.egAttack },
      skins: { count: tankSkinSet.size, qualities: Array.from(ownedQualities).sort((a, b) => a - b), activeTypes: Array.from(activeSkinTypes).sort((a, b) => a - b), bornBuffIds: skinBornBuffIds, flat: skinB.flat, pct: skinB.pct },
      crystals: { count: crystalIds.filter((c) => Number(c) > 0).length, flat: crystalB.flat, pct: crystalB.pct, cdr: crystalB.cdr, critRate: crystalB.critRate },
      talents: {
        count: talentTree.length,
        flat: talentB.flat,
        pct: talentB.pct,
        damageAmp: talentB.damageAmp,
        respawnReduction: talentB.respawnReduction,
        guildSkillCdr: talentB.guildSkillCdr,
        skillDmgTakenMod: talentB.skillDmgTakenMod,
        bulletSpeedPct: talentB.bulletSpeedPct,
        effectDurationMod: talentB.effectDurationMod,
        activeNodes: talentActiveNodes,
      },
      guildSkills: { count: activeGuildCount, isPve, passiveBuffIds: passiveGuildBuffIds, flat: guildB.flat, pct: guildB.pct },
      helper: { active: helperCalc.active, appliedToBattle: helperCalc.active && !excludeHelperInBattle, score: helperCalc.score, flat: helperB.flat },
    },
  };
}

// Phase 10: Authoritative random tank egg & egg-chest pools (checked BEFORE present_box / generic fallback!)
// Guarantees 100% 1 random reward from the item's exact promised pool (never grants all 3 at once, never falls into 65% miss).
const RANDOM_TANK_EGG_POOLS = Object.freeze({
  // Direct 1-tank random eggs & chests
  2003104: { kind: 'tank', pool: [10000031, 10000034, 10000008] }, // First-Charge: Captain, Hulk, Spider Man
  2003102: { kind: 'tank', pool: [10000029, 10000033] }, // Chopper, Pea Shooter
  990030101: { kind: 'tank', pool: [10000072, 10000035, 10000003] }, // Lv1 Random Egg: Apocalypse, Pegasus, Panda
  990030102: { kind: 'tank', pool: [10000029, 10000030, 10000032, 10000036] }, // Lv2 Random Egg: Chopper, Dark Knight, Teddy Bear, Ngộ Không
  8000111: { kind: 'tank', pool: [10000078, 10000066, 10000073, 10000034] }, // Mikasa, Edwina Knight, Baymax, Hulk
  2001512: { kind: 'tank', pool: [10000065, 10000078, 10000054, 10000068, 10000042] }, // Tiên Cá, Mikasa, Ông Già Noel, Razor, Songoku
  2001521: { kind: 'tank', pool: [10000051, 10000082, 10000077, 10000002] }, // Sơn Tinh, Na Tra, Zoro, Groot
  2002402: { kind: 'tank', pool: [10000003, 10000008, 10000019, 10000030, 10000031, 10000033, 10000034, 10000035, 10000037, 10000038] },
  2002403: { kind: 'tank', pool: [10000039, 10000040, 10000041, 10000044, 10000047, 10000048, 10000049, 10000050, 10000055, 10000057] },
  2002404: { kind: 'tank', pool: [10000059, 10000062, 10000064, 10000065, 10000066, 10000069, 10000070, 10000071] },
  2002406: { kind: 'tank', pool: [10000060, 10000061, 10000078, 10000056, 10000085, 10000075] },
  2003042: { kind: 'tank', pool: [10000019, 10000008, 10000031, 10000037, 10000033, 10000030, 10000032, 10000034, 10000036, 10000038, 10000040, 10000039, 10000041, 10000042, 10000044, 10000045] },
  2003043: { kind: 'tank', pool: [10000034, 10000033, 10000030, 10000036, 10000037, 10000038, 10000039, 10000040, 10000041, 10000042, 10000008, 10000043, 10000044, 10000045, 10000046] },
  2003100: { kind: 'tank', pool: [10000050, 10000048, 10000045, 10000046, 10000047, 10000049, 10000053, 10000052, 10000054] },
  2013172: { kind: 'tank', pool: [10000040, 10000041, 10000047] },
  // Phase 12: High-value Event / Accum / Growth Fund / Bonfire Tank Chests
  2003108: { kind: 'tank', pool: [10000038, 10000039, 10000040, 10000041, 10000042, 10000044, 10000045, 10000046, 10000047, 10000048, 10000049, 10000050, 10000053, 10000055] }, // Gói tank Ngẫu Nhiên Tháng Tư (Accum 1502/1503)
  2003152: { kind: 'tank', pool: [10000055, 10000059, 10000062, 10000064, 10000065, 10000069, 10000070, 10000071, 10000074] }, // Thùng Super Tank (Accum 1504/1505)
  2009025: { kind: 'tank', pool: [10000075, 10000067, 10000063, 10000079, 10000077, 10000081] }, // Tổng Rương tank Top-Up Cấp 1 (Accum 1506: Lữ Bố, Triệu Vân, Thạch Sanh, Hải Yêu, Zoro, Kiếm Thần)
  2009026: { kind: 'tank', pool: [10000084, 10000086, 10000087, 10000088, 10000089, 10000090] }, // Tổng Rương tank Top-Up Cấp 2 (Accum 1507: Gia Cát Lượng, Cửu Vĩ Hồ, Dương Tiễn, Gilgamesh, Star Lord, Natsu)
  2003163: { kind: 'tank', pool: [10000038, 10000039, 10000040, 10000041, 10000042] }, // Gói tăng trưởng (Growth Fund: Evil Spirit, Thor, Steel Claw, Elf Prince, Songoku)
  2020002: { kind: 'tank', pool: [10000084, 10000089, 10000088, 10000087, 10000082, 10000086, 10000085, 10000081, 10000080] }, // Special egg 2017 (Bonfire top reward: Gia Cát Lượng, Star-Lord, Gilgamesh, Dương Tiễn, Na Tra, Cửu Vĩ Hồ, Athena, Kiếm Thần, Doraemon)
  // Egg-container chests: roll 1 random single-tank egg item from exact described pool
  2003101: { kind: 'item', pool: [2003053, 2003037, 2003048, 2003051, 2003049, 2003052, 2003050, 2003047, 2003046, 2003045, 2003044] },
  2003103: { kind: 'item', pool: [2003053, 2003058, 2003037, 2003048, 2003051, 2003049] },
  2003105: { kind: 'item', pool: [2003055, 2003056, 2003057, 2003060, 2003062, 2003063, 2003064, 2003061] },
  2003106: { kind: 'item', pool: [2003048, 2003049, 2003051, 2003053, 2003058, 2003059, 2003061] },
  2009337: { kind: 'item', pool: [2003053, 2003067, 2003082, 2003504, 2003521, 2003518, 2003084, 2003506] },
  2009340: { kind: 'item', pool: [2003090, 2003083, 2003088, 2003099, 2003528, 2003526, 2003529] },
  2009343: { kind: 'item', pool: [2003072, 2003079, 2003048, 2003085, 2003503, 2003506] },
  2009346: { kind: 'item', pool: [2003037, 2003086, 2003095, 2003097, 2003522, 2003530] },
  2020017: { kind: 'item', pool: [2003089, 2003085, 2003057, 2003055, 2003050] },
  2020018: { kind: 'item', pool: [2003082, 2003086, 2003046, 2003062, 2003052] },
  2020019: { kind: 'item', pool: [2003090, 2003083, 2003056, 2003060] },
});

function getRandomTankEggPool(itemId) {
  return RANDOM_TANK_EGG_POOLS[Number(itemId) || 0] || null;
}

// Dedicated-UI utility items that must never be consumed directly as generic boxes
const NON_CONSUMABLE_BAG_ITEM_IDS = new Set([
  2100001, 2100002, 2100007, // Horns (Loa)
  2600001, // Spray Can (Bình Sơn)
  2600002, 2600003, 2600006, 2600007, // Rename & Guild cards
  2600004, // Mystery Ball (used via Fair Wheel UI)
  4050003, 4050004, 8400027, // Tank Convert shards (routed to ĐỔI UI)
  8000002, 8000005, 8000006, 8000009, // Guild donate / PVP coin / Sweep ticket / Skin research card
]);

function openItemBox(itemId, pickIndex = 0) {
  const id = Number(itemId) || 0;
  const item = getItem(id);
  const out = {
    ok: false,
    kind: 'unknown',
    itemId: id,
    itemName: item ? item.name : `Item ${id}`,
    cash: 0,
    golden: 0,
    silver: 0,
    exp: 0,
    vipPoints: 0,
    vipHours: 0,
    superVipHours: 0,
    merit: 0,
    guildFund: 0,
    items: [],
    tanks: [],
    skins: [],
    sprays: [],
    honors: [],
    buffs: [],
    choices: [],
  };
  if (!item || NON_CONSUMABLE_BAG_ITEM_IDS.has(id)) return out;

  const pushItem = (iid, cnt) => {
    const n = Number(iid) || 0;
    const c = Math.max(1, Number(cnt) || 1);
    if (n <= 0) return;
    // Check if currency virtual item (8000005=Vàng/Bạc, etc.)
    const existing = out.items.find((x) => x.itemId === n);
    if (existing) existing.count += c;
    else out.items.push({ itemId: n, count: c });
  };
  const pushCurrency = (coinType, amt) => {
    const n = Math.max(0, Number(amt) || 0);
    if (n <= 0) return;
    if (coinType === 1 || coinType === 'cash') out.cash += n;
    else if (coinType === 3 || coinType === 'silver' || coinType === 'gift') out.silver += n;
    else out.golden += n;
  };
  const applyRewardList = (list) => {
    for (const r of list) {
      const k = r.kind;
      if (k === 'currency' || k === 2) {
        pushCurrency(r.id, r.quantity || r.count);
      } else if (k === 'tank' || k === 3) {
        const tid = Number(r.id) || 0;
        if (tid > 0) out.tanks.push({ tankId: tid, level: 1, trialMinutes: 0 });
      } else {
        pushItem(r.id, r.quantity || r.count);
      }
    }
  };

  // 0.5 Phase 11: Curated Fair Wheel (Vòng Quay Bí Ẩn / VIP) type=27 chests (checked BEFORE shop_box / generic fallback)
  if (id === 3000153) {
    // Đá gồ ghề lấp lánh (Normal slot 9): Solar / Lunar Crystals x2-5
    out.ok = true;
    out.kind = 'fair_chest';
    const crystalId = Math.random() < 0.5 ? 3000148 : 3000147;
    pushItem(crystalId, 2 + Math.floor(Math.random() * 4));
    return out;
  }
  if (id === 2005022) {
    // Trứng vàng bí ẩn (VIP slot 17): High-tier Helper materials x2 + 15% rare Helper
    out.ok = true;
    out.kind = 'fair_chest';
    const matPool = [3700005, 3800005, 4400005];
    pushItem(matPool[Math.floor(Math.random() * matPool.length)], 2);
    if (Math.random() < 0.15) {
      const rareHelpers = [4440006, 4440003, 4440005];
      pushItem(rareHelpers[Math.floor(Math.random() * rareHelpers.length)], 1);
    }
    return out;
  }
  if (id === 2004155) {
    // Thần may mắn Yuanbao (VIP slot 22): 88,888 ~ 888,888 Bạc (golden) + 25% bonus 200 ~ 888 Xu Khóa (silver)
    out.ok = true;
    out.kind = 'fair_chest';
    out.golden += 88888 + Math.floor(Math.random() * (888888 - 88888 + 1));
    if (Math.random() < 0.25) {
      out.silver += 200 + Math.floor(Math.random() * (888 - 200 + 1));
    }
    return out;
  }
  if (id === 2003004) {
    // Trứng Phục sinh truyện tranh (VIP slot 25): generous tank upgrade mats + 3x Thạch Anh Mặt Trời
    out.ok = true;
    out.kind = 'fair_chest';
    pushItem(Math.random() < 0.5 ? 3000004 : 3000006, 5 + Math.floor(Math.random() * 6));
    pushItem(Math.random() < 0.5 ? 3000053 : 3000055, 5 + Math.floor(Math.random() * 6));
    pushItem(3000148, 3);
    return out;
  }

  // 0.6 Phase 12: Curated Expedition / Guild Boss Chests (2004602-2004604) & Golden Dog Helper Egg (2009023)
  if (id === 2004603) {
    // Rương Viễn Chinh Đồng
    out.ok = true;
    out.kind = 'expedition_chest';
    out.golden += 15000 + Math.floor(Math.random() * 15001);
    out.silver += 50 + Math.floor(Math.random() * 51);
    pushItem(Math.random() < 0.5 ? 3000001 : 3000051, 10 + Math.floor(Math.random() * 11));
    pushItem(3000148, 2 + Math.floor(Math.random() * 3));
    return out;
  }
  if (id === 2004604) {
    // Rương Viễn Chinh Bạc
    out.ok = true;
    out.kind = 'expedition_chest';
    out.golden += 35000 + Math.floor(Math.random() * 25001);
    out.silver += 120 + Math.floor(Math.random() * 131);
    pushItem(Math.random() < 0.5 ? 3000004 : 3000053, 8 + Math.floor(Math.random() * 8));
    pushItem(3000148, 4 + Math.floor(Math.random() * 4));
    pushItem(3000151, 5 + Math.floor(Math.random() * 6));
    pushItem(2600004, 1 + Math.floor(Math.random() * 2));
    return out;
  }
  if (id === 2004602) {
    // Rương Viễn Chinh Vàng (Expedition Gold & Guild Boss top reward)
    out.ok = true;
    out.kind = 'expedition_chest';
    out.golden += 80000 + Math.floor(Math.random() * 70001);
    out.silver += 300 + Math.floor(Math.random() * 301);
    pushItem(Math.random() < 0.5 ? 3000006 : 3000055, 10 + Math.floor(Math.random() * 11));
    pushItem(3000148, 8 + Math.floor(Math.random() * 5));
    pushItem(3000151, 15 + Math.floor(Math.random() * 16));
    pushItem(2600004, 3 + Math.floor(Math.random() * 3));
    if (Math.random() < 0.15) {
      const rareTanks = [10000059, 10000064, 10000075, 10000084, 10000086, 10000088];
      out.tanks.push({ tankId: rareTanks[Math.floor(Math.random() * rareTanks.length)], level: 1, trialMinutes: 0 });
    }
    return out;
  }
  if (id === 2009023) {
    // Trứng trợ thủ Golden Dog (Vòng Quay MM slot 175): high-tier helper mats + 25% Golden Dog (4441012) / rare Helper
    out.ok = true;
    out.kind = 'helper_egg';
    const matPool = [3700005, 3800005, 4400005];
    pushItem(matPool[Math.floor(Math.random() * matPool.length)], 2);
    pushItem(3700003, 3);
    const r = Math.random();
    if (r < 0.15) {
      pushItem(4441012, 1); // Cẩu Thúc (Golden Dog)
    } else if (r < 0.25) {
      const otherHelpers = [4440006, 4441011, 4440003];
      pushItem(otherHelpers[Math.floor(Math.random() * otherHelpers.length)], 1);
    }
    return out;
  }

  // 0.7 Curated Festival Packs (Dragon Boat Pack 2600058)
  if (id === 2600058) {
    // Gói lễ hội thuyền rồng: Bạc + Xu Khóa + nguyên liệu nâng cấp + cơ hội Phiếu Skin / Bóng Thần Bí / Mảnh Tank Hiếm / Tank
    out.ok = true;
    out.kind = 'festival_pack';
    out.golden += 3000 + Math.floor(Math.random() * 5001);
    out.silver += 30 + Math.floor(Math.random() * 51);
    const matPool = [3000004, 3000005, 3000053, 3000054, 3000147, 3000148];
    pushItem(matPool[Math.floor(Math.random() * matPool.length)], 2 + Math.floor(Math.random() * 4));
    if (Math.random() < 0.25) {
      if (Math.random() < 0.65) {
        pushItem(3000151, 1 + Math.floor(Math.random() * 3)); // Phiếu đổi Skin Tank
      } else {
        pushItem(2600004, 1); // Bóng Thần Bí
      }
    }
    if (Math.random() < 0.08) {
      if (Math.random() < 0.70) {
        pushItem(4050004, 2); // Mảnh Tank Hiếm
      } else {
        const festivalTanks = [10000059, 10000064, 10000075, 10000084, 10000086, 10000088];
        out.tanks.push({ tankId: festivalTanks[Math.floor(Math.random() * festivalTanks.length)], level: 1, trialMinutes: 0 });
      }
    }
    return out;
  }

  // 1. Official shop.json box (25 curated boxes/eggs with main/material/fixed rewards)
  const shopBox = getShopBox(id);
  if (shopBox) {
    out.ok = true;
    out.kind = 'shop_box';
    if (shopBox.mode === 'fixed' && Array.isArray(shopBox.fixed_rewards)) {
      applyRewardList(shopBox.fixed_rewards);
    } else {
      const mainPct = Number(shopBox.main_percent) || 15;
      const roll = Math.random() * 100;
      const pool = (roll < mainPct && Array.isArray(shopBox.main_rewards) && shopBox.main_rewards.length > 0)
        ? shopBox.main_rewards
        : (Array.isArray(shopBox.material_rewards) && shopBox.material_rewards.length > 0 ? shopBox.material_rewards : shopBox.main_rewards || []);
      if (pool.length > 0) {
        const picked = pool[Math.floor(Math.random() * pool.length)];
        applyRewardList([picked]);
      }
    }
    return out;
  }

  // 2. Choice box (ItemTemplate type === 73, sel_award_use msg 170)
  if (item.type === 73) {
    const choices = [item.reuseA, item.reuseB, item.reuseC, item.reuseD, item.reuseE].filter((x) => Number(x) > 0);
    out.choices = choices;
    if (choices.length > 0) {
      const idx = Math.max(0, Math.min(choices.length - 1, Number(pickIndex) || 0));
      const chosen = choices[idx];
      out.ok = true;
      out.kind = 'choice_box';
      if (getTank(chosen)) out.tanks.push({ tankId: chosen, level: 1, trialMinutes: 0 });
      else pushItem(chosen, 1);
      return out;
    }
  }

  // 2.5 Authoritative Random Tank Eggs & Egg-Container Chests (BEFORE present_box / generic fallback!)
  const randomEggSpec = RANDOM_TANK_EGG_POOLS[id];
  if (randomEggSpec && Array.isArray(randomEggSpec.pool) && randomEggSpec.pool.length > 0) {
    const picked = randomEggSpec.pool[Math.floor(Math.random() * randomEggSpec.pool.length)];
    out.ok = true;
    out.kind = randomEggSpec.kind === 'tank' ? 'random_tank_egg' : 'random_egg_chest';
    if (randomEggSpec.kind === 'tank') {
      out.tanks.push({ tankId: picked, level: 1, trialMinutes: 0 });
    } else {
      pushItem(picked, 1);
    }
    return out;
  }

  // 3. Fixed Gift Box from ItemPresentTemplate / bag.json presents
  const presents = getItemPresents(id);
  if (presents.length > 0) {
    out.ok = true;
    out.kind = 'present_box';
    applyRewardList(presents);
    return out;
  }

  // 4. Random drop box / Egg gacha (types 27, 69) via SecondDropTemplate + smart authentic fallback
  if (item.type === 27 || item.type === 69) {
    if (item.reuseA > 0) {
      const dropped = rollDrop(item.reuseA);
      if (dropped.length > 0) {
        out.ok = true;
        out.kind = 'random_box';
        for (const d of dropped) {
          if (getTank(d.itemId)) out.tanks.push({ tankId: d.itemId, level: 1, trialMinutes: 0 });
          else pushItem(d.itemId, d.count);
        }
        return out;
      }
    }
    if (item.type === 69 && item.reuseD > 0) {
      out.ok = true;
      out.kind = 'egg_box';
      if (Math.random() < 0.15 && getTank(item.reuseD)) {
        out.tanks.push({ tankId: item.reuseD, level: 1, trialMinutes: 0 });
      } else if (item.reuseB > 0) {
        pushItem(item.reuseB, Math.max(1, item.reuseC || 5));
      } else {
        out.golden += 5000;
      }
      return out;
    }
    // Smart fallback for server-only FirstDrop (16xxxxxx / 17xxxxxx) random chests & tank eggs
    out.ok = true;
    out.kind = 'random_box';
    const low = String(item.name || '').toLowerCase();
    // Phase 10: Resolve exact single-tank egg via item.reuseD FIRST before name-matching
    // (fixes e.g. 2003019 "Trứng gấu dễ thương" -> Teddy 10000032, 2003035 "Trứng Raccoon" -> Spider Man 10000008)
    let matchedTank = Number(item.reuseD) > 0 ? getTank(item.reuseD) : null;
    if (!matchedTank && (low.includes('tank') || low.includes('trứng') || low.includes('xe'))) {
      for (const tk of allTanksList) {
        if (tk.name && tk.name.length >= 3 && low.includes(tk.name.toLowerCase())) {
          matchedTank = tk;
          break;
        }
      }
    }
    if (matchedTank) {
      if (Math.random() < 0.25) {
        out.tanks.push({ tankId: matchedTank.id, level: 1, trialMinutes: 0 });
      } else {
        if (matchedTank.chipId > 0) pushItem(matchedTank.chipId, 10);
        pushItem(3000148, 3);
        out.golden += 5000;
      }
    } else if (low.includes('tank') || low.includes('xe')) {
      if (Math.random() < 0.35 && allTanksList.length > 0) {
        const pick = allTanksList[Math.floor(Math.random() * allTanksList.length)];
        out.tanks.push({ tankId: pick.id, level: 1, trialMinutes: 0 });
      } else {
        pushItem(3000148, 5);
        pushItem(3000147, 5);
        out.golden += 8000;
      }
    } else if (low.includes('skin')) {
      pushItem(3000151, 5); // Phiếu đổi Skin Tank
      out.golden += 5000;
    } else {
      const matPool = [3000001, 3000051, 3000147, 3000148, 3700002, 8000024];
      const pickMat = matPool[id % matPool.length];
      pushItem(pickMat, 5);
      out.golden += 3000;
      out.silver += 50;
    }
    return out;
  }

  // 5. Typed cards, vouchers, skins, tanks, VIP, EXP, sprays
  switch (item.type) {
    case 46: // Permanent Tank Card
      if (item.reuseA > 0) {
        out.ok = true;
        out.kind = 'tank_card';
        out.tanks.push({ tankId: item.reuseA, level: Math.max(1, item.reuseC || 1), trialMinutes: 0 });
      }
      break;
    case 53:
    case 81: // Tank Trial Card
      if (item.reuseA > 0) {
        out.ok = true;
        out.kind = 'tank_trial';
        out.tanks.push({ tankId: item.reuseA, level: Math.max(1, item.reuseC || 5), trialMinutes: Math.max(60, item.reuseB || 60) });
      }
      break;
    case 29: // Permanent Skin Item
      if (item.reuseA > 0 && item.reuseB > 0) {
        out.ok = true;
        out.kind = 'skin_item';
        out.skins.push({ tankId: item.reuseA, externalId: item.reuseB, itemId: id });
      }
      break;
    case 63: { // Skin Unlock/Trial Card
      const sk = getTankSkinByItem(item.reuseA);
      if (sk) {
        out.ok = true;
        out.kind = 'skin_card';
        out.skins.push({ tankId: sk.tankId, externalId: sk.externalId, itemId: sk.itemId });
      } else if (item.reuseA > 0) {
        out.ok = true;
        out.kind = 'skin_card';
        pushItem(item.reuseA, 1);
      }
      break;
    }
    case 51: // Bound Coin / Xu Khóa voucher
      out.ok = true;
      out.kind = 'coin_voucher';
      if (item.reuseA > 0) out.cash += item.reuseA;
      if (item.reuseB > 0) out.silver += item.reuseB;
      if (item.reuseA <= 0 && item.reuseB <= 0) out.silver += 100;
      break;
    case 20: { // Currency or unlabeled gift box (e.g. "10 xu khóa", "5888 xu khóa")
      const m = String(item.name || '').match(/(\d+)/);
      const amt = m ? Math.max(10, Number(m[1])) : 500;
      const low = String(item.name || '').toLowerCase();
      out.ok = true;
      out.kind = 'gift_voucher';
      if (low.includes('khóa') || low.includes('khoa')) out.silver += amt;
      else if (low.includes('xu')) out.cash += amt;
      else out.golden += amt;
      break;
    }
    case 25: // EXP card
      out.ok = true;
      out.kind = 'exp_card';
      out.exp += Math.max(50, item.reuseA || 100);
      break;
    case 22: // VIP / SuperVIP card
      out.ok = true;
      out.kind = 'vip_card';
      out.vipHours = Math.max(24, item.reuseA || 168);
      out.superVipHours = Math.max(0, item.reuseC || 0);
      break;
    case 54: // VIP Points card
      out.ok = true;
      out.kind = 'vip_points';
      out.vipPoints += Math.max(100, item.reuseA || 100);
      break;
    case 23: // Double Gold/EXP/Token boost card
      out.ok = true;
      out.kind = 'boost_card';
      out.buffs.push({ type: item.reuseB || 1, count: Math.max(1, item.reuseA || 10) });
      break;
    case 32: // Avatar unlock card
    case 52: // Decor unlock card
      if (item.reuseA > 0) {
        out.ok = true;
        out.kind = item.type === 32 ? 'avatar_card' : 'decor_card';
        pushItem(item.reuseA, 1);
      }
      break;
    case 44: // Team Contribution Card (e.g. 2700003 Thẻ Team Mạ Vàng: reuseA=guildFund, reuseB=merit)
      out.ok = true;
      out.kind = 'guild_card';
      out.merit += Math.max(1, Number(item.reuseB || item.reuseA || 1000));
      out.guildFund += Math.max(1, Number(item.reuseA || item.reuseB || 1000));
      break;
    case 80: // Guild merit card
      out.ok = true;
      out.kind = 'guild_merit';
      out.merit += Math.max(10, item.reuseA || 10);
      break;
    case 26: { // Festival / Event packs, currency cards, exchange vouchers in VP bag (contType === 2)
      if (Number(item.contType) !== 2) break;
      if (item.reuseA > 1000) {
        const dropped = rollDrop(item.reuseA);
        if (dropped.length > 0) {
          out.ok = true;
          out.kind = 'event_drop';
          for (const d of dropped) {
            if (getTank(d.itemId)) out.tanks.push({ tankId: d.itemId, level: 1, trialMinutes: 0 });
            else pushItem(d.itemId, d.count);
          }
          break;
        }
      }
      const lowName = String(item.name || '').toLowerCase();
      const lowDesc = String(item.desc || '').toLowerCase();
      const curMatch = lowName.match(/^(\d+)\s*(xu\s*kh[oó]a|xu|b[aạ]c|v[aà]ng)\b/i);
      if (curMatch) {
        const amt = Math.max(1, Number(curMatch[1]) || 10);
        const unit = curMatch[2].toLowerCase();
        out.ok = true;
        out.kind = 'currency_card';
        if (unit.includes('khóa') || unit.includes('khoa')) out.silver += amt;
        else if (unit.includes('xu')) out.cash += amt;
        else out.golden += amt;
        break;
      }
      out.ok = true;
      out.kind = 'event_pack';
      out.golden += 2000 + Math.floor(Math.random() * 3001);
      out.silver += 25 + Math.floor(Math.random() * 51);
      if (lowName.includes('skin') || lowDesc.includes('skin')) {
        pushItem(3000151, 1 + Math.floor(Math.random() * 2));
      } else if (lowDesc.includes('xu khóa') || lowDesc.includes('xu khoa')) {
        out.silver += 50 + Math.floor(Math.random() * 101);
      } else if (lowName.includes('tank') || lowDesc.includes('tank')) {
        pushItem(3000148, 2 + Math.floor(Math.random() * 3));
        if (Math.random() < 0.15) pushItem(4050003, 2);
      } else {
        const matPool = [3000004, 3000053, 3000147, 3000148, 3700002];
        pushItem(matPool[Math.floor(Math.random() * matPool.length)], 2 + Math.floor(Math.random() * 3));
        if (Math.random() < 0.15) pushItem(3000151, 1);
      }
      break;
    }
    case 75: { // Event lottery tickets / festival lucky bags (2600004 Mystery Ball already excluded above)
      out.ok = true;
      out.kind = 'lottery_ticket';
      out.golden += 3000 + Math.floor(Math.random() * 5001);
      out.silver += 50 + Math.floor(Math.random() * 71);
      const matPool = [3000147, 3000148, 3000005, 3000055];
      pushItem(matPool[Math.floor(Math.random() * matPool.length)], 2 + Math.floor(Math.random() * 4));
      if (Math.random() < 0.20) pushItem(3000151, 2);
      if (Math.random() < 0.10) pushItem(2600004, 1);
      break;
    }
    case 67: { // Spin dice / anniversary lottery tickets (2600054, 2600059)
      out.ok = true;
      out.kind = 'spin_ticket';
      out.golden += 4000 + Math.floor(Math.random() * 6001);
      out.silver += 60 + Math.floor(Math.random() * 91);
      pushItem(3000148, 2 + Math.floor(Math.random() * 3));
      if (Math.random() < 0.20) pushItem(3000151, 2);
      break;
    }
    case 43: { // Non-cosmic challenge/secret keys (2600038 Phoenix Stone, Pegasus statues, secret keys)
      const isCosmic =
        (Number(item.reuseA) >= 7001 && Number(item.reuseA) <= 7030) ||
        (id >= 2620001 && id <= 2620030);
      if (isCosmic) break;
      out.ok = true;
      out.kind = 'challenge_key_chest';
      out.golden += 10000 + Math.floor(Math.random() * 15001);
      out.silver += 80 + Math.floor(Math.random() * 101);
      pushItem(3000148, 3 + Math.floor(Math.random() * 3));
      pushItem(Math.random() < 0.5 ? 3000006 : 3000055, 4 + Math.floor(Math.random() * 3));
      if (Math.random() < 0.25) pushItem(3000151, 2);
      break;
    }
    case 48: // Totem seal (2600039)
      out.ok = true;
      out.kind = 'totem_chest';
      out.golden += 10000 + Math.floor(Math.random() * 10001);
      out.silver += 80 + Math.floor(Math.random() * 71);
      pushItem(3000148, 3 + Math.floor(Math.random() * 3));
      pushItem(3000005, 5);
      break;
    case 49: // Event social gifts (4900001 Rose, 4900002 Book)
      out.ok = true;
      out.kind = 'social_gift';
      out.golden += 2000;
      out.silver += 50;
      out.exp += 200;
      pushItem(3000148, 2);
      break;
    case 50: // Bound coin jackpot (5000001)
      out.ok = true;
      out.kind = 'silver_jackpot';
      out.silver += Math.max(500, (Number(item.reuseA) || 100) * 10);
      out.golden += 10000;
      break;
    case 42: // Monthly bound coin card (2600008)
      out.ok = true;
      out.kind = 'monthly_silver_card';
      out.silver += Math.max(300, (Number(item.reuseA) || 30) * (Number(item.reuseB) || 30));
      out.vipPoints += 100;
      break;
    case 35: // Monthly / activation cards (2004001, 2004002)
      out.ok = true;
      out.kind = 'activation_card';
      out.silver += 500;
      out.golden += 10000;
      out.vipPoints += 100;
      break;
    case 34: { // Fireworks / Flaunt items (e.g. 2600116)
      out.ok = true;
      out.kind = 'flaunt_item';
      if (item.reuseA > 0) {
        const dropped = rollDrop(item.reuseA);
        if (dropped.length > 0) {
          for (const d of dropped) {
            if (getTank(d.itemId)) out.tanks.push({ tankId: d.itemId, level: 1, trialMinutes: 0 });
            else pushItem(d.itemId, d.count);
          }
          break;
        }
      }
      out.golden += 2000;
      out.silver += 30;
      out.exp += 100;
      break;
    }
    case 45:
    case 61: // Honor / Title unlock cards (reuseA = honorId)
      out.ok = true;
      out.kind = 'honor_card';
      if (Number(item.reuseA) > 0) out.honors.push(Number(item.reuseA));
      out.golden += 3000;
      out.silver += 50;
      break;
    case 30: // Gift pack fallback when no presents row
    case 57:
    case 74:
      out.ok = true;
      out.kind = 'event_gift';
      out.golden += 5000;
      out.silver += 150;
      pushItem(3000148, 3);
      break;
    default: {
      // Check spray item by name or reuseA
      const low = String(item.name || '').toLowerCase();
      if (low.includes('phun') || low.includes('spray')) {
        const sid = Math.max(1, Math.min(10, item.reuseA || 1));
        out.ok = true;
        out.kind = 'spray_card';
        out.sprays.push(sid);
      }
      break;
    }
  }
  return out;
}

// ============================================================================
// Maps & Layouts
// ============================================================================

function getMap(mapId) {
  const id = Number(mapId);
  if (cosmicByMapId.has(id)) {
    const cm = cosmicByMapId.get(id);
    const base = mapsDb.maps[keyOf(cm.baseMapId)];
    return {
      ...(base || {}),
      id,
      baseMapId: cm.baseMapId,
      cosmicFloor: cm.floor,
      name: cm.name,
      mapType: 2,
      modeType: 0,
      modeKey: 'cosmic',
      durationSec: cm.durationSec,
      difficultyScale: cm.difficultyScale,
      hasMapJson: Boolean(base && base.hasMapJson),
    };
  }
  if (GUILD_BOSS_MAP_ALIASES[id]) {
    const baseId = GUILD_BOSS_MAP_ALIASES[id];
    const base = mapsDb.maps[keyOf(baseId)];
    return {
      ...(base || {}),
      id,
      baseMapId: baseId,
      name: `Boss Quân Đoàn #${id - 40100}`,
      mapType: 14,
      modeType: 0,
      modeKey: 'guild_boss',
      hasMapJson: Boolean(base && base.hasMapJson !== false),
    };
  }
  return mapsDb.maps[keyOf(mapId)] || null;
}

function getPlayableMapFallback(mapId) {
  const id = Number(mapId) || 0;
  if (GUILD_BOSS_MAP_ALIASES[id]) return GUILD_BOSS_MAP_ALIASES[id];
  if (TRAINING_MAP_FALLBACKS[id]) return TRAINING_MAP_FALLBACKS[id];
  const m = getMap(id);
  if (m && Number(m.baseMapId) > 0 && Number(m.baseMapId) !== id) return Number(m.baseMapId);
  return 0;
}

function getAllMaps(filter) {
  if (!filter) return allMapsList;
  return allMapsList.filter((m) => {
    if (filter.playableOnly && !m.hasMapJson) return false;
    if (filter.mapType != null && m.mapType !== Number(filter.mapType)) return false;
    if (filter.modeKey && m.modeKey !== filter.modeKey) return false;
    return true;
  });
}

function buildBlocksFromGrid(blockedGrid, wallGrid, cols, rows) {
  // Merge horizontal runs of blocked 24x24 cells into compact AABB blocks (for maps like 1 & 12 whose chunk tag 1 is empty)
  const blocks = [];
  for (let r = 0; r < rows; r++) {
    let c = 0;
    while (c < cols) {
      const idx = r * cols + c;
      if (!blockedGrid.has(idx)) {
        c++;
        continue;
      }
      const btype = wallGrid.has(idx) ? -1 : -2;
      const startC = c;
      while (c < cols) {
        const nextIdx = r * cols + c;
        if (!blockedGrid.has(nextIdx)) break;
        const nextType = wallGrid.has(nextIdx) ? -1 : -2;
        if (nextType !== btype) break;
        c++;
      }
      const x1 = startC * GRID_SIZE;
      const y1 = r * GRID_SIZE;
      const width = (c - startC) * GRID_SIZE;
      const height = GRID_SIZE;
      blocks.push({
        x1,
        y1,
        x2: x1 + width,
        y2: y1 + height,
        centerX: x1 + width / 2,
        centerY: y1 + height / 2,
        width,
        height,
        blockType: btype,
      });
    }
  }
  return blocks;
}

// Guild Boss map aliases matching client a/index.json (40101..40103 -> m/40002, 1440x1008)
const GUILD_BOSS_MAP_ALIASES = {
  40101: 40002,
  40102: 40002,
  40103: 40002,
};

// Playable classic map fallbacks for the 10 unbacked training maps (matching training_atlas.gd modes/themes)
const TRAINING_MAP_FALLBACKS = {
  82: 80,   // Luyện Vui Vẻ -> Nông trại vui vẻ (fun)
  103: 10,  // Luyện Cứ Điểm -> Trung Tâm Chuyển Hàng (occupy)
  150: 101, // Luyện Nhiệt Huyết [căn cứ diễn tập] -> Luyện Nhiệt Huyết (kill)
  151: 18,  // Luyện Nhiệt Huyết [Di Chỉ Khảo Cổ] -> Hoang Dã Đại Địa (kill)
  152: 4,   // Băng Thiên Tuyết Địa -> Băng Thiên Tuyết Địa (kill)
  153: 1,   // Luyện Nhiệt Huyết [Di ngôn Maya] -> Maya Tiên Tri (kill)
  166: 12,  // Luyện Nhiệt Huyết [Tranh đoạt mỏ khoáng] -> Tranh đoạt mỏ khoáng (base)
  167: 14,  // Luyện Nhiệt Huyết [Di Chỉ Maya] -> Di chỉ Maya (base)
  168: 169, // Luyện Căn Cứ [DOTA Địa Cực] -> Địa cực DOTA (base)
  175: 7,   // Luyện Cứ Điểm [Di Chỉ Khảo Cổ] -> Việt Dã 1-flag Rally (occupy)
};

// Client a/index.json map aliases (ensures 100% physics/wall/dimension parity for aliased maps like 100, 130 Fireball, 176, 190, 2002, 8000..8005, 40000)
const CLIENT_MAP_INDEX_ALIASES = (() => {
  const out = {};
  try {
    const idxPath = path.join(ASSET_DIR, 'index.json');
    if (fs.existsSync(idxPath)) {
      const idx = JSON.parse(fs.readFileSync(idxPath, 'utf8'));
      const maps = (idx && idx.maps) || {};
      for (const [k, v] of Object.entries(maps)) {
        const idNum = Number(k);
        const m = typeof v === 'string' && v.match(/^m\/(\d+)$/);
        const targetId = m ? Number(m[1]) : 0;
        if (idNum > 0 && targetId > 0 && targetId !== idNum) {
          out[idNum] = targetId;
        }
      }
    }
  } catch (_) {}
  return out;
})();

// Official Territory War castle structures for Map 1202 (3456x3456 4-corner fortress, verified walkable coords)
const TERRITORY_1202_STRUCTURES = [
  { instanceId: 1202001, templateId: 1306, camp: 1, x: 384, y: 336 },   // Camp 1 Main Castle Base (TL)
  { instanceId: 1202002, templateId: 1307, camp: 2, x: 3072, y: 336 },  // Camp 2 Main Castle Base (TR)
  { instanceId: 1202003, templateId: 1310, camp: 1, x: 960, y: 960 },   // Camp 1 Inner Cole Tower (NW)
  { instanceId: 1202004, templateId: 1308, camp: 1, x: 1392, y: 1392 }, // Camp 1 Outer Tower (NW Gate)
  { instanceId: 1202005, templateId: 1310, camp: 1, x: 2496, y: 2496 }, // Camp 1 Inner Cole Tower (SE)
  { instanceId: 1202006, templateId: 1308, camp: 1, x: 2064, y: 2064 }, // Camp 1 Outer Tower (SE Gate)
  { instanceId: 1202007, templateId: 1311, camp: 2, x: 2496, y: 960 },  // Camp 2 Inner Cole Tower (NE)
  { instanceId: 1202008, templateId: 1309, camp: 2, x: 2064, y: 1392 }, // Camp 2 Outer Tower (NE Gate)
  { instanceId: 1202009, templateId: 1311, camp: 2, x: 960, y: 2496 },  // Camp 2 Inner Cole Tower (SW)
  { instanceId: 1202010, templateId: 1309, camp: 2, x: 1392, y: 2064 }, // Camp 2 Outer Tower (SW Gate)
];

function getMapLayout(mapId) {
  const id = Number(mapId) || 4;
  if (mapLayoutCache.has(id)) return mapLayoutCache.get(id);

  // Cosmic Secret Realm (7001..7030): resolve underlying COSMIC_MAPS layout seamlessly
  if (cosmicByMapId.has(id)) {
    const cm = cosmicByMapId.get(id);
    const baseLayout = getMapLayout(cm.baseMapId);
    const cosmicDuration = Number(cm.floor) % 5 === 0 ? 600 : (Number(cm.durationSec) || 300);
    const cosmicLayout = {
      ...baseLayout,
      id,
      baseMapId: cm.baseMapId,
      cosmicFloor: cm.floor,
      difficultyScale: cm.difficultyScale,
      modeKey: 'cosmic',
      duration: cosmicDuration,
    };
    mapLayoutCache.set(id, cosmicLayout);
    return cosmicLayout;
  }

  const meta = getMap(id);
  let doc = null;
  const mapJsonPath = path.join(MAPS_DIR, String(id), 'map.json');
  if (fs.existsSync(mapJsonPath)) {
    try {
      doc = JSON.parse(fs.readFileSync(mapJsonPath, 'utf8'));
    } catch (_) {
      doc = null;
    }
  } else if (id === 4 && fs.existsSync(CLIENT_MAP4)) {
    try {
      doc = JSON.parse(fs.readFileSync(CLIENT_MAP4, 'utf8'));
    } catch (_) {
      doc = null;
    }
  }

  // Unbacked training maps, Guild Boss aliases, and a/index.json aliased maps: resolve real playable layout
  if (!doc) {
    const fallbackBaseId =
      GUILD_BOSS_MAP_ALIASES[id] ||
      (meta && Number(meta.baseMapId)) ||
      TRAINING_MAP_FALLBACKS[id] ||
      CLIENT_MAP_INDEX_ALIASES[id] ||
      0;
    if (fallbackBaseId > 0 && fallbackBaseId !== id) {
      const baseLayout = getMapLayout(fallbackBaseId);
      const aliasedLayout = {
        ...baseLayout,
        id,
        baseMapId: fallbackBaseId,
        modeKey: (meta && meta.modeKey) || baseLayout.modeKey,
        mapType: meta ? meta.mapType : baseLayout.mapType,
        modeType: meta ? meta.modeType : baseLayout.modeType,
        duration: (meta && Number(meta.durationSec) > 0) ? Number(meta.durationSec) : baseLayout.duration,
      };
      mapLayoutCache.set(id, aliasedLayout);
      return aliasedLayout;
    }
  }

  const header = (doc && doc.header) || {};
  const width = Number(header.mapWidth) || (meta && meta.width) || 1800;
  const height = Number(header.mapHeight) || (meta && meta.height) || 1368;
  const cols = Math.floor(width / GRID_SIZE);
  const rows = Math.floor(height / GRID_SIZE);

  const blocks = [];
  const blockedGrid = new Set();
  const wallGrid = new Set();
  const bushByGrid = new Map();
  const bushes = [];
  const flags = [];
  const staticNpcs = [];
  const spawnCamp1 = [];
  const spawnCamp2 = [];
  const respawnCamp1 = [];
  const respawnCamp2 = [];
  const airDropPoints = [];
  const portals = [];
  const zones = [];
  let paths = [];
  let findPathLogic = [];
  let createRules = [];
  let waves = [];
  let props = [];
  let keyPoints = [];
  let contestMode = 0;

  if (doc && Array.isArray(doc.chunks)) {
    for (const ch of doc.chunks) {
      const tag = Number(ch.tag);
      const data = ch.data || {};

      if (tag === 1 && Array.isArray(data.blocks)) {
        for (const b of data.blocks) {
          const w = Number(b.width) || 0;
          const h = Number(b.height) || 0;
          const cx = Number(b.centerX) || 0;
          const cy = Number(b.centerY) || 0;
          blocks.push({
            x1: cx - w / 2,
            y1: cy - h / 2,
            x2: cx + w / 2,
            y2: cy + h / 2,
            centerX: cx,
            centerY: cy,
            width: w,
            height: h,
            blockType: Number(b.blockType) || -1,
          });
        }
      } else if (tag === 2 && Array.isArray(data.npcs)) {
        for (const n of data.npcs) {
          const tplId = Number(n.templetId || n.templateId) || 0;
          const tpl = getNpcTemplate(tplId);
          const hp = tpl ? tpl.hp : 500;
          staticNpcs.push({
            instanceId: Number(n.nInstanceId) || 0,
            templateId: tplId,
            camp: Number(n.iCamp) || 0,
            x: Math.round(Number(n.iCenterX) || 0),
            y: Math.round(Number(n.iCenterY) || 0),
            propId: Number(n.nPropId) || 0,
            hp,
            maxHp: hp,
            attack: tpl ? tpl.attack : 0,
            width: tpl ? tpl.width : 72,
            height: tpl ? tpl.height : 72,
            npcType: tpl ? tpl.type : 1,
            isBase: tpl ? tpl.isBase : false,
            isTower: tpl ? tpl.isTower : false,
            isMarker: tpl ? tpl.isMarker : false,
            isDestructible: tpl ? tpl.isDestructible : false,
            isObstacle: tpl ? Boolean(tpl.isObstacle) : false,
            isOrdinaryObstacle: tpl ? Boolean(tpl.isOrdinaryObstacle) : false,
            isExplosive: tpl ? Boolean(tpl.isExplosive) : false,
            isHealStation: tpl ? Boolean(tpl.isHealStation) : false,
            deathDamage: tpl ? Number(tpl.deathDamage) || 0 : 0,
            deathRadius: tpl ? Number(tpl.deathRadius) || 0 : 0,
            healRadius: tpl ? Number(tpl.healRadius) || 0 : 0,
            alertRange: tpl ? tpl.alertRange : 0,
            antiStealthRange: tpl ? tpl.antiStealthRange : 0,
            deathScripts: Array.isArray(n.deathScripts) ? n.deathScripts : [],
          });
        }
      } else if (tag === 3 && Array.isArray(data.points)) {
        for (const pt of data.points) {
          const item = { x: Math.round(Number(pt.iCenterX) || 0), y: Math.round(Number(pt.iCenterY) || 0) };
          if (Number(pt.iCamp) === 1) spawnCamp1.push(item);
          else if (Number(pt.iCamp) === 2) spawnCamp2.push(item);
        }
      } else if (tag === 4 && Array.isArray(data.points)) {
        for (const pt of data.points) {
          const item = {
            x: Math.round(Number(pt.iCenterX) || 0),
            y: Math.round(Number(pt.iCenterY) || 0),
            index: Number(pt.iIndex) || 0,
          };
          if (Number(pt.iCamp) === 1) respawnCamp1.push(item);
          else if (Number(pt.iCamp) === 2) respawnCamp2.push(item);
        }
      } else if (tag === 5 && Array.isArray(data.points)) {
        for (const pt of data.points) {
          airDropPoints.push({
            x: Math.round(Number(pt.iCenterX) || 0),
            y: Math.round(Number(pt.iCenterY) || 0),
            camp: Number(pt.iCamp) || 0,
          });
        }
      } else if (tag === 6 && Array.isArray(data.grids)) {
        for (const g of data.grids) {
          const inst = Number(g.instanceId);
          const idx = Number(g.gridIndex);
          if (inst === -1 || inst === -2) {
            blockedGrid.add(idx);
            if (inst === -1) wallGrid.add(idx);
          } else if (inst <= -3 && inst >= -256) {
            bushByGrid.set(idx, inst);
            const gx = (idx % cols) * GRID_SIZE + 12;
            const gy = Math.floor(idx / cols) * GRID_SIZE + 12;
            bushes.push({ gridIndex: idx, bushId: inst, x: gx, y: gy });
          }
        }
      } else if (tag === 7) {
        contestMode = Number(data.contestMode) || 0;
        if (Array.isArray(data.flags)) {
          for (const fl of data.flags) {
            flags.push({
              index: Number(fl.iIndex) || flags.length,
              camp: Number(fl.iCamp) || 0,
              x: Math.round(Number(fl.iCenterX) || 0),
              y: Math.round(Number(fl.iCenterY) || 0),
              radius: Number(fl.iRadius || fl.iControlRadius) || 60,
              controlSecond: Number(fl.iControlSecond) || 3,
              awardPoint: Number(fl.iControlAwardPoint) || 10,
              raw: fl,
            });
          }
        }
      } else if (tag === 8 && Array.isArray(data.zones)) {
        for (let zi = 0; zi < data.zones.length; zi++) {
          const z = data.zones[zi];
          const bx = Number(z.beginX) || 0;
          const by = Number(z.beginY) || 0;
          const zw = Number(z.width) || 0;
          const zh = Number(z.height) || 0;
          const scripts = Array.isArray(z.scripts) ? z.scripts : [];
          const talkIds = [];
          const showNpcIds = [];
          const disableZoneIds = [];
          const stopPointIds = [];
          const triggerPointIds = [];
          const removeNpcIds = [];
          for (const sc of scripts) {
            const st = Number(sc && sc.type) || 0;
            const pa = Number(sc && sc.paramA) || 0;
            if (pa <= 0) continue;
            if (st === 1) showNpcIds.push(pa);
            else if (st === 2 || st === 4) removeNpcIds.push(pa);
            else if (st === 3) disableZoneIds.push(pa);
            else if (st === 5) stopPointIds.push(pa);
            else if (st === 6 || st === 11) talkIds.push(pa);
            else if (st === 7) triggerPointIds.push(pa);
          }
          zones.push({
            ...z,
            id: z.nId != null ? Number(z.nId) : zi,
            x1: bx,
            y1: by,
            x2: bx + zw,
            y2: by + zh,
            width: zw,
            height: zh,
            centerX: Math.round(bx + zw / 2),
            centerY: Math.round(by + zh / 2),
            scripts,
            talkIds,
            showNpcIds,
            disableZoneIds,
            stopPointIds,
            triggerPointIds,
            spawnRuleIds: triggerPointIds,
            removeNpcIds,
          });
        }
      } else if (tag === 9) {
        if (Array.isArray(data.paths)) paths = data.paths;
        if (Array.isArray(data.findPathLogic)) findPathLogic = data.findPathLogic;
        if (Array.isArray(data.npcCreateRules)) createRules = data.npcCreateRules;
      } else if (tag === 10 && Array.isArray(data.waves)) {
        waves = data.waves;
      } else if (tag === 11 && Array.isArray(data.props)) {
        props = data.props;
      } else if (tag === 13 && Array.isArray(data.portals)) {
        for (const p of data.portals) portals.push(p);
      } else if (tag === 14 && Array.isArray(data.keyPoints)) {
        keyPoints = data.keyPoints;
      }
    }
  }

  // Apply extra walls matching map_data.gd
  if (EXTRA_WALLS[id]) {
    for (const ew of EXTRA_WALLS[id]) {
      blocks.push({
        x1: ew.x,
        y1: ew.y,
        x2: ew.x + ew.w,
        y2: ew.y + ew.h,
        centerX: ew.x + ew.w / 2,
        centerY: ew.y + ew.h / 2,
        width: ew.w,
        height: ew.h,
        blockType: -1,
      });
      for (let y = ew.y; y < ew.y + ew.h; y += GRID_SIZE) {
        for (let x = ew.x; x < ew.x + ew.w; x += GRID_SIZE) {
          const idx = Math.floor(y / GRID_SIZE) * cols + Math.floor(x / GRID_SIZE);
          blockedGrid.add(idx);
          wallGrid.add(idx);
        }
      }
    }
  }

  // If chunk tag 1 had no blocks (e.g., Map 1, Map 12), synthesize AABB blocks from blockedGrid
  if (blocks.length === 0 && blockedGrid.size > 0) {
    const derivedBlocks = buildBlocksFromGrid(blockedGrid, wallGrid, cols, rows);
    for (const b of derivedBlocks) blocks.push(b);
  }
  // Vice-versa: if blockedGrid was empty but blocks existed, rasterize blocks into blockedGrid
  if (blockedGrid.size === 0 && blocks.length > 0) {
    for (const b of blocks) {
      const c1 = Math.max(0, Math.floor(b.x1 / GRID_SIZE));
      const c2 = Math.min(cols - 1, Math.floor((b.x2 - 1) / GRID_SIZE));
      const r1 = Math.max(0, Math.floor(b.y1 / GRID_SIZE));
      const r2 = Math.min(rows - 1, Math.floor((b.y2 - 1) / GRID_SIZE));
      for (let r = r1; r <= r2; r++) {
        for (let c = c1; c <= c2; c++) {
          const idx = r * cols + c;
          blockedGrid.add(idx);
          if (b.blockType === -1) wallGrid.add(idx);
        }
      }
    }
  }

  // Inject Territory War castle bases & defensive towers on Map 1202 (raw map.json ships with empty tag 2 & dur=7200)
  if (id === 1202 && staticNpcs.length === 0) {
    for (const s of TERRITORY_1202_STRUCTURES) {
      const tpl = getNpcTemplate(s.templateId);
      const hp = tpl ? tpl.hp : (s.templateId <= 1307 ? 14400 : 4500);
      staticNpcs.push({
        instanceId: s.instanceId,
        templateId: s.templateId,
        camp: s.camp,
        x: s.x,
        y: s.y,
        propId: 0,
        hp,
        maxHp: hp,
        attack: tpl ? tpl.attack : (s.templateId <= 1307 ? 125 : 440),
        width: tpl ? tpl.width : (s.templateId <= 1307 ? 144 : 24),
        height: tpl ? tpl.height : (s.templateId <= 1307 ? 96 : 24),
        npcType: tpl ? tpl.type : 1,
        isBase: tpl ? Boolean(tpl.isBase) : s.templateId <= 1307,
        isTower: tpl ? Boolean(tpl.isTower) : s.templateId > 1307,
        isMarker: false,
        isDestructible: true,
        isObstacle: false,
        isOrdinaryObstacle: false,
        isExplosive: false,
        isHealStation: false,
        deathDamage: 0,
        deathRadius: 0,
        healRadius: 0,
        alertRange: tpl ? tpl.alertRange : 360,
        antiStealthRange: tpl ? tpl.antiStealthRange : 240,
        deathScripts: [],
      });
    }
  }

  // Normalize spawn & respawn points with safe fallbacks
  const finalSpawn1 = spawnCamp1.length > 0 ? spawnCamp1 : (respawnCamp1.length > 0 ? respawnCamp1 : [{ x: 240, y: Math.round(height / 2) }]);
  const finalSpawn2 = spawnCamp2.length > 0 ? spawnCamp2 : (respawnCamp2.length > 0 ? respawnCamp2 : [{ x: Math.max(240, width - 240), y: Math.round(height / 2) }]);
  const finalRespawn1 = respawnCamp1.length > 0 ? respawnCamp1 : finalSpawn1;
  const finalRespawn2 = respawnCamp2.length > 0 ? respawnCamp2 : finalSpawn2;

  const gameMode = (id === 1202 && meta && meta.headerGameMode) ? Number(meta.headerGameMode) : (Number(header.gameMode) || (meta ? meta.headerGameMode : 4));
  const modeKey = meta ? meta.modeKey : (flags.length > 0 ? 'occupy' : (gameMode === 3 ? 'pve' : 'kill'));
  const duration = (id === 1202)
    ? ((meta && Number(meta.durationSec) > 0) ? Number(meta.durationSec) : 600)
    : (Number(header.gameSecond) || (meta && meta.durationSec) || 240);
  const winTarget = Number(doc && doc.win_target) || Number(header.killNum) || (meta && meta.winParam) || (modeKey === 'occupy' ? 1000 : 25);
  const killTarget = modeKey === 'kill' ? (winTarget || 25) : Number(header.killNum) || 0;
  const visualLos = doc && doc.visual && Number(doc.visual.los_range);
  const losRange = (visualLos > 0 ? visualLos : 0) || LOS_RANGE[id] || (meta && meta.visualRange) || 10000;

  function isWalkable(x, y) {
    if (x < 36 || y < 36 || x > width - 36 || y > height - 36) return false;
    if (blockedGrid.size > 0) {
      // Exact 3x3 24px cell check matching client_godot/battle/map_data.gd:171
      for (let dy = 0; dy < 3; dy++) {
        for (let dx = 0; dx < 3; dx++) {
          const r = Math.floor((y - 36 + dy * GRID_SIZE) / GRID_SIZE);
          const c = Math.floor((x - 36 + dx * GRID_SIZE) / GRID_SIZE);
          if (blockedGrid.has(r * cols + c)) return false;
        }
      }
      return true;
    }
    const half = 34;
    for (const b of blocks) {
      if (x + half > b.x1 && x - half < b.x2 && y + half > b.y1 && y - half < b.y2) return false;
    }
    return true;
  }

  function isBulletBlocked(x, y) {
    if (x < 0 || y < 0 || x >= width || y >= height) return true;
    if (wallGrid.size > 0) {
      const idx = Math.floor(y / GRID_SIZE) * cols + Math.floor(x / GRID_SIZE);
      return wallGrid.has(idx);
    }
    for (const b of blocks) {
      if (b.blockType === -2) continue; // Low obstacles/water let bullets pass
      if (x >= b.x1 && x <= b.x2 && y >= b.y1 && y <= b.y2) return true;
    }
    return false;
  }

  function getBushId(x, y) {
    if (bushByGrid.size === 0 || x < 0 || y < 0 || x >= width || y >= height) return 0;
    const idx = Math.floor(y / GRID_SIZE) * cols + Math.floor(x / GRID_SIZE);
    return bushByGrid.get(idx) || 0;
  }

  const layout = {
    id,
    width,
    height,
    gridSize: GRID_SIZE,
    cols,
    rows,
    gameMode,
    modeKey,
    mapType: meta ? meta.mapType : 1,
    modeType: meta ? meta.modeType : 3,
    contestMode,
    duration,
    killTarget,
    winTarget,
    lifeCount: meta ? meta.lifeCount : -1,
    losRange,
    blocks,
    blockedGrid,
    wallGrid,
    bushes,
    bushByGrid,
    flags,
    staticNpcs,
    spawnPoints: { camp1: finalSpawn1, camp2: finalSpawn2 },
    respawnPoints: { camp1: finalRespawn1, camp2: finalRespawn2 },
    airDropPoints,
    portals,
    zones,
    paths,
    findPathLogic,
    createRules,
    npcCreateRules: createRules,
    waves,
    props,
    keyPoints,
    isWalkable,
    isBulletBlocked,
    getBushId,
  };

  mapLayoutCache.set(id, layout);
  return layout;
}

// ============================================================================
// Items, Shop, NPCs, Cosmetics, Progression
// ============================================================================

function getItem(itemId) {
  return itemsDb.items[keyOf(itemId)] || null;
}

function getItemPresents(itemId) {
  return itemsDb.presents[keyOf(itemId)] || [];
}

function getHaloItems() {
  return itemsDb.haloItems;
}

function getShopGoods(gt, st = 1) {
  const gtNum = Number(gt) || 0;
  const stNum = Number(st);
  if (!gtNum) return shopDb.goods;
  if (stNum === 100) {
    // Bound coin filter (shop.gd BOUND_ST=100)
    const all = shopByTabAll.get(String(gtNum)) || [];
    return all.filter((g) => g.coinType === 3 || g.coinType2 === 3 || g.canUseGift === 1);
  }
  if (stNum === 4) {
    // SALE sub-tab filter (shop_atlas.gd SUB st=4)
    const all = shopByTabAll.get(String(gtNum)) || [];
    return all.filter((g) => Number(g.isAgio) === 1 || (Number(g.agioPrice1) > 0 && Number(g.agioPrice1) < Number(g.price1)));
  }
  if (!stNum || stNum <= 0) {
    return shopByTabAll.get(String(gtNum)) || [];
  }
  return shopByTab.get(`${gtNum}:${stNum}`) || shopByTabAll.get(String(gtNum)) || [];
}

function getAllShopGoods() {
  return shopDb.goods;
}

function getShopGoodById(goodsId) {
  return shopById.get(Number(goodsId)) || null;
}

function getShopGoodsByTemplate(templateOid) {
  return shopByTemplate.get(Number(templateOid)) || [];
}

function getShopGoodsForTank(tpltId) {
  return shopByTank.get(Number(tpltId)) || [];
}

function getShopBox(itemId) {
  return shopDb.boxes[keyOf(itemId)] || null;
}

function getNpcTemplate(tplId) {
  return npcsDb.npcs[keyOf(tplId)] || null;
}

function getAiNpcTemplate(tplId) {
  return npcsDb.aiNpcs[keyOf(tplId)] || null;
}

function getSprays() {
  return miscDb.sprays;
}

function getSpray(sprayId) {
  return sprayById.get(Number(sprayId)) || null;
}

function getHonors() {
  return miscDb.honors;
}

function getHonor(honorId) {
  return honorById.get(Number(honorId)) || null;
}

function getQuests() {
  return miscDb.quests;
}

function getQuest(questId) {
  return questById.get(Number(questId)) || null;
}

function getAchievements() {
  return miscDb.achievements;
}

function getAchievement(achId) {
  return achievementById.get(Number(achId)) || null;
}

function getTalentTemplates() {
  return miscDb.talents;
}

function getCrystals() {
  return miscDb.crystals;
}

function getBattleExpTable(mode = 1) {
  return miscDb.battleExp[String(Number(mode) || 1)] || miscDb.battleExp['1'] || [];
}

function getCharLevelTable() {
  return miscDb.charLevels;
}

// ============================================================================
// Phase 5: Progression, ELO Promotion, Tank Chip Convert & Welfare Helpers
// ============================================================================

const charLevelByLv = new Map();
for (const cl of miscDb.charLevels || []) {
  charLevelByLv.set(Number(cl.level), cl);
}

function getExpForCharLevel(lv) {
  const n = Math.max(0, Math.floor(Number(lv) || 0));
  const row = charLevelByLv.get(n);
  if (row) return Number(row.needExp);
  const maxRow = (miscDb.charLevels || [])[miscDb.charLevels.length - 1];
  if (maxRow && n >= Number(maxRow.level)) return -1;
  return 350;
}

function getCharLevelForExp(totalExp) {
  const expNum = Math.max(0, Math.floor(Number(totalExp) || 0));
  const rows = (miscDb.charLevels || []).filter((r) => Number(r.level) >= 1).sort((a, b) => a.level - b.level);
  if (rows.length === 0) {
    return { level: 1, expInLevel: expNum, nextNeedExp: 350, totalExp: expNum, isMax: false, thew: 20 };
  }
  let rem = expNum;
  let cur = rows[0];
  for (let i = 0; i < rows.length; i++) {
    cur = rows[i];
    const need = Number(cur.needExp);
    if (need < 0) {
      return { level: Number(cur.level), expInLevel: 0, nextNeedExp: -1, totalExp: expNum, isMax: true, thew: Number(cur.thew) || 100 };
    }
    if (rem < need) {
      return { level: Number(cur.level), expInLevel: rem, nextNeedExp: need, totalExp: expNum, isMax: false, thew: Number(cur.thew) || 20 };
    }
    rem -= need;
  }
  const last = rows[rows.length - 1];
  return { level: Number(last.level), expInLevel: 0, nextNeedExp: -1, totalExp: expNum, isMax: true, thew: Number(last.thew) || 100 };
}

const militaryRankById = new Map();
const militaryRanksByStars = [...(miscDb.militaryRanks || [])].sort((a, b) => Number(a.tankStar) - Number(b.tankStar));
for (const mr of miscDb.militaryRanks || []) {
  if (!militaryRankById.has(Number(mr.rankId))) {
    militaryRankById.set(Number(mr.rankId), mr);
  }
}

function getMilitaryRankForExp(milExp) {
  const expNum = Math.max(0, Math.floor(Number(milExp) || 0));
  const rows = (miscDb.charLevels || [])
    .filter((r) => Number(r.level) >= 1 && Number(r.needMilExp) !== 0)
    .sort((a, b) => Number(a.level) - Number(b.level));
  let rem = expNum;
  let milLevel = 1;
  let nextNeedMilExp = 74;
  let isMax = false;
  for (const r of rows) {
    milLevel = Number(r.level);
    const need = Number(r.needMilExp);
    if (need < 0) {
      nextNeedMilExp = -1;
      rem = 0;
      isMax = true;
      break;
    }
    if (rem < need) {
      nextNeedMilExp = need;
      break;
    }
    rem -= need;
  }
  const rankMeta = militaryRankById.get(milLevel) || militaryRankById.get(1) || { rankId: milLevel, name: `Rank ${milLevel}`, icon: 'Junxian01.png' };
  return {
    milLevel,
    rankId: Number(rankMeta.rankId) || milLevel,
    name: rankMeta.name || `Rank ${milLevel}`,
    icon: rankMeta.icon || 'Junxian01.png',
    expInRank: rem,
    nextNeedMilExp,
    isMax,
  };
}

function getMilitaryRankForStars(stars) {
  const s = Math.max(0, Math.floor(Number(stars) || 0));
  let cur = militaryRanksByStars[0] || { rankId: 1, name: 'Binh Nhì', icon: 'Junxian01.png', tankStar: 0, attrGroupId: 10001 };
  for (const r of militaryRanksByStars) {
    if (Number(r.tankStar) > s) break;
    cur = r;
  }
  return {
    stars: s,
    rankId: Number(cur.rankId) || 1,
    name: cur.name || 'Binh Nhì',
    icon: cur.icon || 'Junxian01.png',
    tankStar: Number(cur.tankStar) || 0,
    attrGroupId: Number(cur.attrGroupId) || 0,
  };
}

const PVP_SEASON_REWARDS = {
  1: { tierName: 'Đồng', golden: 15000, silver: 200, items: [{ itemId: 3000001, count: 20 }, { itemId: 3000051, count: 20 }] },
  2: { tierName: 'Bạc', golden: 30000, silver: 400, items: [{ itemId: 3000002, count: 25 }, { itemId: 3000052, count: 25 }] },
  3: { tierName: 'Vàng', golden: 50000, silver: 800, items: [{ itemId: 3000147, count: 10 }, { itemId: 3000151, count: 15 }] },
  4: { tierName: 'Bạch Kim', golden: 80000, silver: 1200, items: [{ itemId: 3000148, count: 10 }, { itemId: 3000151, count: 30 }] },
  5: { tierName: 'Kim Cương', golden: 120000, silver: 2000, items: [{ itemId: 3000148, count: 20 }, { itemId: 3000151, count: 50 }, { itemId: 2600004, count: 5 }] },
  6: { tierName: 'Chỉ Huy / Truyền Kỳ', golden: 200000, silver: 3500, items: [{ itemId: 3000148, count: 30 }, { itemId: 3000151, count: 80 }, { itemId: 2600004, count: 15 }] },
};

function getPvpSectionForElo(elo, mode = 1) {
  const score = Math.max(0, Math.floor(Number(elo) || 1000));
  const m = Number(mode) || 1;
  const rows = (miscDb.pvpSections || [])
    .filter((s) => Number(s.mode) === m)
    .sort((a, b) => Number(a.sectionId) - Number(b.sectionId));
  if (rows.length === 0) {
    return {
      mode: m,
      sectionId: 1,
      tier: 1,
      name: 'Đồng I',
      minElo: 1000,
      maxElo: 1049,
      winScore: 10,
      failScore: -10,
      frameId: 2900015,
      seasonRewards: PVP_SEASON_REWARDS[1],
    };
  }
  // Section 1..17 have thresholds 1000..1800 (+50 each); Section 18 (Truyền Kỳ) uses 2200+ (XML stores 99999 sentinel)
  let picked = rows[0];
  let pickedIdx = 0;
  for (let i = 0; i < rows.length; i++) {
    const r = rows[i];
    const threshold = Number(r.sectionId) >= 18 ? 2200 : Number(r.score) || 1000;
    if (score >= threshold) {
      picked = r;
      pickedIdx = i;
    }
  }
  const sid = Number(picked.sectionId) || 1;
  const minElo = sid >= 18 ? 2200 : Number(picked.score) || 1000;
  const nextRow = rows[pickedIdx + 1];
  const maxElo = nextRow ? ((Number(nextRow.sectionId) >= 18 ? 2200 : Number(nextRow.score)) - 1) : 32767;
  const tier = sid <= 3 ? 1 : (sid <= 6 ? 2 : (sid <= 9 ? 3 : (sid <= 12 ? 4 : (sid <= 16 ? 5 : 6))));
  return {
    mode: m,
    sectionId: sid,
    tier,
    name: picked.name || `Section ${sid}`,
    score: minElo,
    minElo,
    maxElo,
    minScore: Number(picked.minScore) || 1000,
    winScore: Number(picked.winScore) || 10,
    failScore: Number(picked.failScore) || -10,
    frameId: Number(picked.frameId) || 2900015,
    seasonRewards: PVP_SEASON_REWARDS[tier] || PVP_SEASON_REWARDS[1],
  };
}

// Build fast tank chip & tank convert indexes (matching ItemConvertTemplate nType=1 + tank_convert_ask_atlas CONVERT_OF + TankBase.nChipId)
const tankConvertByTankId = new Map();
const tankCardByTankId = new Map();
for (const it of Object.values(itemsDb.items || {})) {
  if (Number(it.type) === 46 && Number(it.reuseA) > 0 && !tankCardByTankId.has(Number(it.reuseA))) {
    tankCardByTankId.set(Number(it.reuseA), Number(it.id));
  }
}
for (const ic of systemsDb.itemConverts || []) {
  if (Number(ic.type) !== 1) continue;
  let tid = Number(ic.tankId) || 0;
  if (!tid && Number(ic.newItemId) > 0) {
    const outIt = getItem(ic.newItemId);
    if (outIt && (Number(outIt.type) === 46 || Number(outIt.type) === 53 || Number(outIt.type) === 81) && Number(outIt.reuseA) > 0) {
      tid = Number(outIt.reuseA);
    }
  }
  if (tid > 0) {
    // Prefer higher convertId (490000xx canonical over 201..212 duplicates, keeping both accessible via allRecipes)
    const prev = tankConvertByTankId.get(tid);
    if (!prev || Number(ic.id) > Number(prev.id)) {
      tankConvertByTankId.set(tid, ic);
    }
  }
}

function getChipForTank(tankId) {
  const tid = Number(tankId) || 0;
  const tank = getTank(tid);
  const ic = tankConvertByTankId.get(tid);
  let chipId = tank && Number(tank.chipId) > 0 ? Number(tank.chipId) : 0;
  if (!chipId && ic && Array.isArray(ic.materials) && ic.materials.length > 0) {
    chipId = Number(ic.materials[0].itemId) || 0;
  }
  if (!chipId) return null;
  const item = getItem(chipId);
  return {
    tankId: tid,
    tankName: tank ? tank.name : `Tank ${tid}`,
    chipId,
    chipName: item ? item.name : `Mảnh ${tank ? tank.name : tid}`,
    item: item || null,
  };
}

function getTankConvertRecipe(tankId) {
  const tid = Number(tankId) || 0;
  const tank = getTank(tid);
  if (!tank) return null;
  const ic = tankConvertByTankId.get(tid);
  if (ic) {
    const mat0 = (ic.materials && ic.materials[0]) || { itemId: tank.chipId || 0, count: 100 };
    const chipIt = mat0.itemId ? getItem(mat0.itemId) : null;
    return {
      convertId: Number(ic.id),
      type: Number(ic.type) || 1,
      tankId: tid,
      tankName: tank.name,
      chipId: Number(mat0.itemId) || Number(tank.chipId) || 0,
      chipName: chipIt ? chipIt.name : `Mảnh ${tank.name}`,
      chipCount: Number(mat0.count) || 100,
      materials: ic.materials || [{ itemId: Number(mat0.itemId) || 0, count: 100 }],
      coinType: Number(ic.coinType) || 2,
      price: Number(ic.price) || 0,
      newItemId: Number(ic.newItemId) || tankCardByTankId.get(tid) || 0,
      newItemCount: Number(ic.newItemCount) || 1,
      synthetic: false,
      recipe: ic,
    };
  }
  if (Number(tank.chipId) > 0) {
    const chipIt = getItem(tank.chipId);
    const cardId = tankCardByTankId.get(tid) || 0;
    return {
      convertId: 49000000 + (tid % 1000),
      type: 1,
      tankId: tid,
      tankName: tank.name,
      chipId: Number(tank.chipId),
      chipName: chipIt ? chipIt.name : `Mảnh ${tank.name}`,
      chipCount: 100,
      materials: [{ itemId: Number(tank.chipId), count: 100 }],
      coinType: 2,
      price: 100000,
      newItemId: cardId,
      newItemCount: 1,
      synthetic: true,
      recipe: null,
    };
  }
  return null;
}

const GIFT_CODES_CATALOG = [
  {
    code: 'BANGBANG2026',
    awardId: 900001,
    title: 'Quà Tân Thủ Bang Bang 2026',
    desc: 'Nhận 10,000 Xu, 50,000 Bạc, 2,000 Xu Khóa, 10 Cầu Thần Bí & gói nguyên liệu cường hóa.',
    cash: 10000,
    golden: 50000,
    silver: 2000,
    vipPoints: 500,
    vipHours: 0,
    unlockAllTanks: false,
    tanks: [],
    items: [
      { itemId: 2600004, count: 10 },
      { itemId: 3000151, count: 30 },
      { itemId: 3000148, count: 15 },
      { itemId: 3000052, count: 50 },
    ],
  },
  {
    code: 'VIPMAX',
    awardId: 900001,
    title: 'Quà Trải Nghiệm VIP Tối Đa',
    desc: 'Nhận 50,000 điểm VIP (VIP 12), 720 giờ VIP + Super VIP, 50,000 Xu và 100,000 Bạc.',
    cash: 50000,
    golden: 100000,
    silver: 10000,
    vipPoints: 50000,
    vipHours: 720,
    superVipHours: 720,
    unlockAllTanks: false,
    tanks: [],
    items: [
      { itemId: 2200003, count: 1 },
      { itemId: 2600004, count: 20 },
    ],
  },
  {
    code: 'TANKALL',
    awardId: 900001,
    title: 'Quà Mở Khóa Toàn Bộ 96 Tank',
    desc: 'Mở khóa ngay tất cả 96 Tank vĩnh viễn + 100 Phiếu đổi Skin Tank.',
    cash: 5000,
    golden: 100000,
    silver: 5000,
    vipPoints: 0,
    vipHours: 0,
    unlockAllTanks: true,
    tanks: [],
    items: [
      { itemId: 3000151, count: 100 },
      { itemId: 3000148, count: 30 },
    ],
  },
  {
    code: 'WELCOME',
    awardId: 900001,
    title: 'Quà Chào Mừng Chiến Binh',
    desc: 'Nhận 5,000 Xu, 30,000 Bạc, 1,500 Xu Khóa và 5 Cầu Thần Bí.',
    cash: 5000,
    golden: 30000,
    silver: 1500,
    vipPoints: 200,
    vipHours: 0,
    unlockAllTanks: false,
    tanks: [],
    items: [
      { itemId: 2600004, count: 5 },
      { itemId: 3000001, count: 50 },
      { itemId: 3000051, count: 50 },
    ],
  },
  {
    code: 'CRYSTAL99',
    awardId: 900001,
    title: 'Quà Bộ Tinh Thạch Cao Cấp',
    desc: 'Nhận 200 Mảnh Tinh Thạch & bộ Tinh Thạch cấp cao.',
    cash: 0,
    golden: 25000,
    silver: 1000,
    vipPoints: 0,
    vipHours: 0,
    unlockAllTanks: false,
    tanks: [],
    items: [
      { itemId: 8000024, count: 200 },
      { itemId: 5650309, count: 2 },
      { itemId: 5650208, count: 2 },
      { itemId: 5650311, count: 2 },
    ],
  },
  {
    code: 'SKINBOX',
    awardId: 900001,
    title: 'Quà Phiếu Skin & Trợ Thủ',
    desc: 'Nhận 60 Phiếu Đổi Skin Tank & 10 Trứng Trợ Thủ.',
    cash: 2000,
    golden: 20000,
    silver: 1000,
    vipPoints: 0,
    vipHours: 0,
    unlockAllTanks: false,
    tanks: [],
    items: [
      { itemId: 3000151, count: 60 },
      { itemId: 3700002, count: 30 },
      { itemId: 3800001, count: 30 },
    ],
  },
];

const giftCodeByUpper = new Map();
for (const gc of GIFT_CODES_CATALOG) {
  giftCodeByUpper.set(gc.code.toUpperCase(), gc);
}

function getGiftCodes() {
  return GIFT_CODES_CATALOG;
}

function getGiftCode(code) {
  if (!code || typeof code !== 'string') return null;
  return giftCodeByUpper.get(code.trim().toUpperCase()) || null;
}

function getLimitAwards() {
  return systemsDb.limitAwards || [];
}

function getFairAwards() {
  const fair = systemsDb.fairConfig || {};
  const stages = Array.isArray(fair.stages)
    ? fair.stages.map((s) => ({
        stageId: Number(s[0]) || 1000,
        needSpins: Number(s[1]) || 20,
        rewards: Array.isArray(s[2])
          ? s[2].map((r) => (Number(r[0]) === 0
              ? { kind: 'currency', coinType: Number(r[1]), count: Number(r[2]) }
              : { kind: 'item', itemId: Number(r[0]), count: Number(r[1]) }))
          : [],
      }))
    : [];
  const endTs = 1893456000; // 2030-01-01 UTC
  const awards = [
    {
      id: 900001,
      type: 2,
      title: 'Đổi Giftcode Bang Bang',
      desc: 'Nhập mã quà tặng (BANGBANG2026, VIPMAX, TANKALL, WELCOME, CRYSTAL99, SKINBOX) để nhận quà ngay!',
      end: endTs,
      isGiftCode: true,
      rewards: { cash: 0, golden: 0, silver: 0, items: [] },
    },
    {
      id: 900002,
      type: 1,
      title: 'Quà Chào Mừng Tân Thủ',
      desc: 'Nhận ngay 5,000 Xu, 50,000 Bạc, 1,000 Xu Khóa & 5 Cầu Thần Bí miễn phí!',
      end: endTs,
      isGiftCode: false,
      rewards: {
        cash: 5000,
        golden: 50000,
        silver: 1000,
        items: [
          { itemId: 2600004, count: 5 },
          { itemId: 3000151, count: 15 },
          { itemId: 3000148, count: 10 },
        ],
      },
    },
    {
      id: 900003,
      type: 1,
      title: 'Quà Phúc Lợi Chiến Trường',
      desc: 'Nhận 20 Đá Cường Hóa, 50 Mảnh Tinh Thạch & 20,000 Bạc mỗi mùa!',
      end: endTs,
      isGiftCode: false,
      rewards: {
        cash: 0,
        golden: 20000,
        silver: 500,
        items: [
          { itemId: 3000052, count: 20 },
          { itemId: 8000024, count: 50 },
          { itemId: 3700002, count: 20 },
        ],
      },
    },
  ];
  return {
    ballItemId: Number(fair.ball) || 2600004,
    codeAwardId: 900001,
    awards,
    stages,
    limitAwards: systemsDb.limitAwards || [],
  };
}

function getFirstChargeAward() {
  const ev = systemsDb.eventsConfig || {};
  const rawFirst = Array.isArray(ev.first) ? ev.first : [];
  const awardId = Number(rawFirst[0]) || 1400;
  const minCash = Number(rawFirst[1]) || 1;
  const items = Array.isArray(rawFirst[2])
    ? rawFirst[2].map((p) => ({ itemId: Number(p[0]), count: Math.max(1, Number(p[1]) || 1) }))
    : [
        { itemId: 2003104, count: 1 },
        { itemId: 4440006, count: 1 },
        { itemId: 2200002, count: 1 },
        { itemId: 2002050, count: 1 },
      ];
  const accumAwards = (Array.isArray(ev.accum) ? ev.accum : []).map((row) => ({
    awardId: Number(row[0]) || 1500,
    needCash: Number(row[1]) || 2000,
    items: Array.isArray(row[2])
      ? row[2].map((p) => ({ itemId: Number(p[0]), count: Math.max(1, Number(p[1]) || 1) }))
      : [],
  }));
  return {
    awardId,
    minCash,
    items,
    accumAwards,
  };
}

function getGrowthFundRewards() {
  const ev = systemsDb.eventsConfig || {};
  const g = ev.growth || {};
  const bonusItems = Array.isArray(g.bonus)
    ? g.bonus.map((p) => ({ itemId: Number(p[0]), count: Math.max(1, Number(p[1]) || 1) }))
    : [];
  return {
    itemId: Number(g.item) || 2003166,
    goodsId: Number(g.goods) || 6000523,
    price: Number(g.price) || 999,
    limitId: Number(g.limit) || 1018,
    quests: Array.isArray(g.quests) ? g.quests.map((q) => Number(q)) : [],
    growthBackQuests: Array.isArray(ev.growthBack) ? ev.growthBack.map((q) => Number(q)) : [],
    bonusItems,
    dailyRewards: systemsDb.fund || [],
  };
}

function getMonthlyCardConfig() {
  const ev = systemsDb.eventsConfig || {};
  const c = ev.card || {};
  const vipCards = (Array.isArray(ev.vipCards) ? ev.vipCards : [[2200002, 7], [2200003, 30]]).map((row) => ({
    itemId: Number(row[0]),
    days: Number(row[1]) || 7,
  }));
  return {
    cardId: Number(c.id) || 2600008,
    dailyCash: Number(c.cash) || 100,
    dailyItemId: Number(c.item) || 2600004,
    dailyItemCount: Number(c.count) || 1,
    durationDays: Number(c.days) || 30,
    vipCards,
    yCards: systemsDb.yCards || [],
    yCardLevels: systemsDb.yCardLevels || [],
  };
}

function getMilitaryRanks() {
  return miscDb.militaryRanks;
}

function getPvpSections() {
  return miscDb.pvpSections;
}

function getFaces() {
  return miscDb.faces;
}

// ============================================================================
// Phase 2: Battle World, PVE, World Boss, Systems, Events, Helpers, Guilds
// ============================================================================

function getSceneItem(id) {
  return battleWorldDb.sceneItems[keyOf(id)] || null;
}

function getAllSceneItems() {
  return allSceneItemsList;
}

function getAirdropPickups() {
  return battleWorldDb.airdropPickups;
}

function getPortalTemplate(id) {
  return battleWorldDb.portals[keyOf(id)] || null;
}

function getAllPortalTemplates() {
  return allPortalsList;
}

function getSoloPve(mapId) {
  return battleWorldDb.soloPve[keyOf(mapId)] || null;
}

function getAllSoloPve() {
  return allSoloPveList;
}

function getCities() {
  return battleWorldDb.cities;
}

function getCity(id) {
  return cityById.get(Number(id)) || null;
}

function getMapDrops(mapId) {
  return battleWorldDb.mapDrops[keyOf(mapId)] || [];
}

function getSecondDrop(dropId) {
  return battleWorldDb.secondDrops[keyOf(dropId)] || [];
}

function rollDrop(dropId) {
  const entries = getSecondDrop(dropId);
  if (!entries.length) return [];
  let totalWeight = 0;
  for (const e of entries) totalWeight += Math.max(1, Number(e.rate) || 1);
  let pick = Math.random() * totalWeight;
  for (const e of entries) {
    pick -= Math.max(1, Number(e.rate) || 1);
    if (pick <= 0) {
      const lo = Math.max(1, Number(e.minCount) || 1);
      const hi = Math.max(lo, Number(e.maxCount) || lo);
      const count = lo + Math.floor(Math.random() * (hi - lo + 1));
      return [{ itemId: e.itemId, count, bind: e.bind }];
    }
  }
  const last = entries[entries.length - 1];
  return [{ itemId: last.itemId, count: Math.max(1, Number(last.minCount) || 1), bind: last.bind }];
}

function getPveBalanceConfig() {
  return battleWorldDb.pveBalance;
}

function getWorldBossMap() {
  return battleWorldDb.worldBossMap;
}

function getItemConvert(id) {
  return itemConvertById.get(Number(id)) || null;
}

function getItemConverts(type) {
  if (type == null) return systemsDb.itemConverts;
  return itemConvertsByType.get(Number(type)) || [];
}

function getTankSkinChip(itemId) {
  return systemsDb.skinChips[keyOf(itemId)] || null;
}

function getAllTankSkinChips() {
  return allSkinChipsList;
}

function getMysticalShop() {
  return systemsDb.mysticalShop;
}

function getMysticalShopByTank(tankId) {
  return mysticalByTank.get(Number(tankId)) || null;
}

function getTankRentList() {
  return systemsDb.tankRentList;
}

function getSignInRewards(month) {
  if (month == null) return systemsDb.signIn;
  return systemsDb.signIn[String(Number(month) || 1)] || systemsDb.signIn['1'] || [];
}

function getNewSignInRewards() {
  return systemsDb.newSignIn;
}

function getEventsConfig() {
  return systemsDb.eventsConfig;
}

function getRouletteRewards(type) {
  if (type == null) return systemsDb.roulette;
  const t = Number(type);
  return systemsDb.roulette.filter((r) => r.type === t);
}

function getFairConfig() {
  return systemsDb.fairConfig;
}

function getStages(type) {
  if (type == null) return systemsDb.stages;
  const t = Number(type);
  return systemsDb.stages.filter((s) => s.type === t);
}

function getStage(stageId) {
  return stageById.get(Number(stageId)) || null;
}

function getDailyBattleSettle(settleType) {
  if (settleType == null) return systemsDb.dailyBattleSettle;
  const t = Number(settleType);
  return systemsDb.dailyBattleSettle.filter((d) => d.settleType === t);
}

function getVipTemplates() {
  return systemsDb.vip;
}

function getVipLevel(vipLv) {
  return vipByLevel.get(Number(vipLv) || 0) || null;
}

function getBoosterTemplate(id) {
  return systemsDb.boosters[keyOf(id)] || null;
}

function getAllBoosterTemplates() {
  return allBoostersList;
}

function getBoosterLevels() {
  return systemsDb.boosterLevels;
}

function getHelperConfig() {
  return systemsDb.helperConfig;
}

function getGuildLevels() {
  return systemsDb.guildLevels;
}

function getGuildLevel(lv) {
  return guildLevelByLv.get(Number(lv) || 1) || null;
}

function getGuildSkills(guildSkillId) {
  if (guildSkillId == null) return systemsDb.guildSkills;
  return guildSkillsById.get(Number(guildSkillId)) || [];
}

function getGuildSkill(guildSkillId, level = 1) {
  return guildSkillByKey.get(`${Number(guildSkillId)}:${Number(level) || 1}`) || null;
}

// ============================================================================
// Phase 3: Tank Kits, Cosmic Maps & Final Official XML Tables
// ============================================================================

function getTankKit(tpltId) {
  return tankKitsDb.kits[keyOf(tpltId)] || null;
}

function getAllTankKits() {
  return allTankKitsList;
}

function getCosmicMaps() {
  return battleWorldDb.cosmicMaps || [];
}

function getCosmicMap(mapIdOrFloor) {
  const n = Number(mapIdOrFloor) || 0;
  return cosmicByMapId.get(n) || cosmicByFloor.get(n) || null;
}

function getMapOutputItems(mapId) {
  return (battleWorldDb.mapOutputItems && battleWorldDb.mapOutputItems[keyOf(mapId)]) || [];
}

function getGuildBossTemplates() {
  return systemsDb.guildBoss || [];
}

function getGuildBossTemplate(bossId) {
  return guildBossById.get(Number(bossId)) || null;
}

function getTankSoulConfig() {
  return systemsDb.tankSoul || {};
}

function getRareTanks() {
  return systemsDb.rareTanks || [];
}

function getFundRewards() {
  return systemsDb.fund || [];
}

function getYCards() {
  return systemsDb.yCards || [];
}

function getYCardLevels(cardId) {
  const all = systemsDb.yCardLevels || [];
  if (cardId == null) return all;
  const cid = Number(cardId);
  return all.filter((r) => r.id === cid);
}

function getChatFilters() {
  return systemsDb.chatFilters || [];
}

function filterChatText(text) {
  if (!text || typeof text !== 'string') return '';
  let out = text;
  const filters = systemsDb.chatFilters || [];
  for (const w of filters) {
    if (w && w.length >= 2 && out.includes(w)) {
      out = out.split(w).join('*'.repeat(w.length));
    }
  }
  return out;
}

function getSystemTip(id) {
  return (systemsDb.systemTips && systemsDb.systemTips[keyOf(id)]) || null;
}

function getAllSystemTips() {
  return systemsDb.systemTips || {};
}

// ============================================================================
// Phase 6: SystemTip XML, Territory War, PVE Chapters 1-9 Scripts,
//          Special Map Hazards & Authoritative Battle Status Constants
// ============================================================================

function xmlEscape(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function getSystemTipXml() {
  if (systemTipXmlCache !== null) return systemTipXmlCache;
  if (fs.existsSync(SYSTEM_TIP_XML_PATH)) {
    systemTipXmlCache = fs.readFileSync(SYSTEM_TIP_XML_PATH, 'utf8');
    return systemTipXmlCache;
  }
  const entries = Object.values(systemsDb.systemTips || {})
    .sort((a, b) => Number(a.id) - Number(b.id))
    .map(
      (t) =>
        `  <entry><iId>${Number(t.id)}</iId><iType>${Number(t.type) || 1}</iType><szContent>${xmlEscape(t.content)}</szContent></entry>`
    )
    .join('\n');
  systemTipXmlCache = `<?xml version="1.0" encoding="utf-8"?>\n<LocalDatas><LocalData><g_SystemTip>\n${entries}\n</g_SystemTip></LocalData></LocalDatas>\n`;
  return systemTipXmlCache;
}

function getTerritoryConfig() {
  if (systemsDb.territory && Array.isArray(systemsDb.territory.castles)) {
    return systemsDb.territory;
  }
  return {
    roomType: 12,
    warQuestId: 1200,
    corpsActType: 30,
    corpsActIds: [3001, 3002],
    ruleTipId: 165,
    levelNames: { '1': 'Cứ Điểm Tiếp Viện', '2': 'Thánh Sơn', '3': 'Thánh Địa', '4': 'Thánh Cảnh', '5': 'Thánh Vực', '6': 'Vĩnh Hằng' },
    castles: [],
  };
}

function getTerritoryCastle(slotOrMapId) {
  const n = Number(slotOrMapId) || 0;
  const slot = n >= 1201001 && n <= 1201015 ? n - 1201000 : n;
  const cfg = getTerritoryConfig();
  return (cfg.castles || []).find((c) => Number(c.slot) === slot) || null;
}

const pveScriptCache = new Map();

function getPveMapScript(mapId) {
  const reqId = Number(mapId) || 0;
  if (reqId <= 0) return null;
  if (pveScriptCache.has(reqId)) return pveScriptCache.get(reqId);
  const scripts = battleWorldDb.pveScripts || {};
  const hardMap = battleWorldDb.pveHardToNormal || {};
  if (scripts[String(reqId)]) {
    pveScriptCache.set(reqId, scripts[String(reqId)]);
    return scripts[String(reqId)];
  }
  const canonical = Number(hardMap[String(reqId)]) || 0;
  if (canonical > 0 && scripts[String(canonical)]) {
    const base = scripts[String(canonical)];
    const hardScript = {
      ...base,
      mapId: reqId,
      canonicalMapId: canonical,
      isHard: true,
      difficultyScale: 1.45,
      name: `${base.name} (Khó)`,
    };
    pveScriptCache.set(reqId, hardScript);
    return hardScript;
  }
  return null;
}

function getAllPveMapScripts() {
  return Object.values(battleWorldDb.pveScripts || {});
}

function getMapHazards(mapId) {
  const id = Number(mapId) || 0;
  if (id <= 0) return null;
  const hz = battleWorldDb.mapHazards && battleWorldDb.mapHazards[String(id)];
  if (hz) return hz;
  // Fallback for any other map with chunk tag 13 portals
  const lay = getMapLayout(id);
  if (lay && Array.isArray(lay.portals) && lay.portals.length > 0) {
    return {
      mapId: id,
      type: 'portals',
      oneWay: lay.portals.some((p) => Number(p.nTransferType) === 0),
      portals: lay.portals.map((p) => ({
        index: Number(p.nIndex) || 0,
        x: Number(p.iCenterX) || 0,
        y: Number(p.iCenterY) || 0,
        templateId: Number(p.nTpltId) || 3,
        initialState: Number(p.nFirstState) || 0,
        cooldownMs: (Number(p.nTransferCd) || 5) * 1000,
        radius: 72,
        destinations: Array.isArray(p.destIndices) ? p.destIndices.map(Number) : [],
      })),
    };
  }
  return null;
}

const BATTLE_STATUS_CONSTANTS = Object.freeze({
  BUFF_STEALTH: Object.freeze([
    4301, 30105, 305202, 307132, 322201, 322303, 330131, 345403, 358902, 368403,
    376111, 384208, 390201, 390304, 393311, 401202, 443201, 443303, 444201, 444303,
    451403, 452403, 458201, 458303, 470131, 476202, 490902, 510501, 510502, 510503,
    510504, 510505, 510506, 510507, 510508, 510509, 608403, 651403, 676111, 10001002, 10300072,
  ]),
  BUFF_DISAPPEAR: Object.freeze([
    310302, 326304, 329304, 330143, 339336, 344104, 349302, 354404, 356302, 357402,
    367303, 371306, 371401, 375302, 375306, 384311, 384333, 404351, 439336, 450104,
    459304, 462304, 463302, 464302, 470143, 471104, 472336, 481404, 482404, 485302,
    486302, 487402, 488402, 607303, 611302, 612306, 612401, 971306, 971401, 613304,
    675302, 675306, 9375306,
  ]),
  BUFF_REVERSAL: Object.freeze([319311, 380126, 619131, 619302, 680126, 10001381, 10200561, 10200891]),
  NO_COLLIDE: Object.freeze([
    392302, 402, 403, 406, 104401, 511111, 309207, 309210, 309215, 402207, 402210,
    402215, 321202, 321205, 321303, 621202, 621205, 621303, 322304, 443304, 444304,
    458304, 469210, 332210, 339204, 339206, 341201, 341202, 341203, 442201, 442202,
    442203, 344206, 450206, 471206, 348204, 460204, 461204, 648204, 354126, 481126,
    482126, 356303, 485303, 486303, 357208, 487208, 488208, 371123, 371124, 612123,
    612124, 372102, 372103, 614102, 614103, 374413, 674413, 375101, 375102, 675101,
    675102, 380214, 380215, 380302, 680214, 680215, 680302, 382304, 407321, 439204,
    439206, 472204, 472206, 390104, 391214, 330135, 330310, 470135, 470310,
  ]),
  BUFF_RADAR: Object.freeze([
    482, 4302, 40109, 103901, 200002, 200004, 307232, 309206, 311422, 321102, 322202,
    325613, 357141, 363308, 364308, 379411, 402206, 443202, 444202, 458202, 487141,
    488141, 601308, 605308, 621102, 663308, 679411, 979411, 10300063, 10300101, 10301023, 10302004,
  ]),
  ENERGY_PILLARS: Object.freeze([1703, 1704]),
  ENERGY_PILLAR_REACH: 60,
  TORNADO: 3260216,
  TORNADO_LIFT: 10400191,
  TORNADO_GUARD: 10400196,
  TORNADO_REACH: 132,
});

function getBattleStatusConstants() {
  return BATTLE_STATUS_CONSTANTS;
}

function getMasterConditions() {
  return systemsDb.masterConditions || [];
}

function getSocialAwards() {
  return systemsDb.socialAwards || [];
}

function getSocialAward(awardId) {
  return socialAwardById.get(Number(awardId)) || null;
}

function getActivities() {
  return systemsDb.activities || [];
}

function getActivity(actId) {
  return activityById.get(Number(actId)) || null;
}

function getStats() {
  return {
    tanks: allTanksList.length,
    tankKits: allTankKitsList.length,
    skills: Object.keys(skillsDb.skills).length,
    effects: Object.keys(skillsDb.effects).length,
    bullets: Object.keys(skillsDb.bullets).length,
    buffs: Object.keys(buffsDb.buffs).length,
    props: Object.keys(skillsDb.props).length,
    commanderSkills: enrichedCommanderSkills.length,
    maps: allMapsList.length,
    playableMaps: allMapsList.filter((m) => m.hasMapJson).length,
    cosmicMaps: (battleWorldDb.cosmicMaps || []).length,
    npcs: Object.keys(npcsDb.npcs).length,
    aiNpcs: Object.keys(npcsDb.aiNpcs).length,
    items: Object.keys(itemsDb.items).length,
    shopGoods: shopDb.goods.length,
    shopBoxes: Object.keys(shopDb.boxes).length,
    sprays: miscDb.sprays.length,
    honors: miscDb.honors.length,
    quests: miscDb.quests.length,
    achievements: miscDb.achievements.length,
    talents: miscDb.talents.talents.length,
    sceneItems: allSceneItemsList.length,
    portals: allPortalsList.length,
    soloPve: allSoloPveList.length,
    cities: battleWorldDb.cities.length,
    mapDrops: Object.keys(battleWorldDb.mapDrops).length,
    mapOutputItems: Object.keys(battleWorldDb.mapOutputItems || {}).length,
    secondDrops: Object.keys(battleWorldDb.secondDrops).length,
    itemConverts: systemsDb.itemConverts.length,
    skinChips: allSkinChipsList.length,
    mysticalShop: systemsDb.mysticalShop.length,
    tankRentList: systemsDb.tankRentList.length,
    roulette: systemsDb.roulette.length,
    stages: systemsDb.stages.length,
    dailyBattleSettle: systemsDb.dailyBattleSettle.length,
    vip: systemsDb.vip.length,
    boosters: allBoostersList.length,
    boosterLevels: systemsDb.boosterLevels.length,
    guildLevels: systemsDb.guildLevels.length,
    guildSkills: systemsDb.guildSkills.length,
    guildBoss: (systemsDb.guildBoss || []).length,
    rareTanks: (systemsDb.rareTanks || []).length,
    fund: (systemsDb.fund || []).length,
    yCards: (systemsDb.yCards || []).length,
    chatFilters: (systemsDb.chatFilters || []).length,
    systemTips: Object.keys(systemsDb.systemTips || {}).length,
    masterConditions: (systemsDb.masterConditions || []).length,
    socialAwards: (systemsDb.socialAwards || []).length,
    activities: (systemsDb.activities || []).length,
  };
}

module.exports = {
  // Tanks & progression
  getTank,
  getAllTanks,
  getTankExternal,
  getTankStats,
  getTankSkills,
  getTankSkins,
  getTankUpgradeCost,
  getTankStrengthenCost,
  getTankSkinByItem,
  getSkinQualityAttrs,
  getTankKit,
  getAllTankKits,
  computeHelperStats,
  computeTankBattleStats,
  // Skills, effects, bullets, buffs, props
  getSkill,
  getEffect,
  getEffectChain,
  getBullet,
  getBuff,
  getProp,
  getCommanderSkills,
  getAllCommanderSkills,
  getCommanderSkill,
  getDefaultCommanderSkill,
  // Maps & layouts
  getMap,
  getAllMaps,
  getMapLayout,
  getPlayableMapFallback,
  getCosmicMaps,
  getCosmicMap,
  getMapOutputItems,
  // Items, shop, NPCs
  getItem,
  getItemPresents,
  openItemBox,
  getHaloItems,
  getShopGoods,
  getAllShopGoods,
  getShopGoodById,
  getShopGoodsByTemplate,
  getShopGoodsForTank,
  getShopBox,
  getNpcTemplate,
  getAiNpcTemplate,
  // Cosmetics, quests, achievements, talents, progression
  getSprays,
  getSpray,
  getHonors,
  getHonor,
  getQuests,
  getQuest,
  getAchievements,
  getAchievement,
  getTalentTemplates,
  getCrystals,
  getCrystalAttr,
  getBattleExpTable,
  getCharLevelTable,
  getMilitaryRanks,
  getPvpSections,
  getFaces,
  // Phase 2: Battle world, PVE, World Boss
  getSceneItem,
  getAllSceneItems,
  getAirdropPickups,
  getPortalTemplate,
  getAllPortalTemplates,
  getSoloPve,
  getAllSoloPve,
  getCities,
  getCity,
  getMapDrops,
  getSecondDrop,
  rollDrop,
  getPveBalanceConfig,
  getWorldBossMap,
  // Phase 2: Systems, Events, Helpers, Guilds
  getItemConvert,
  getItemConverts,
  getTankSkinChip,
  getAllTankSkinChips,
  getMysticalShop,
  getMysticalShopByTank,
  getTankRentList,
  getSignInRewards,
  getNewSignInRewards,
  getEventsConfig,
  getRouletteRewards,
  getFairConfig,
  getStages,
  getStage,
  getDailyBattleSettle,
  getVipTemplates,
  getVipLevel,
  getBoosterTemplate,
  getAllBoosterTemplates,
  getBoosterLevels,
  getHelperConfig,
  getGuildLevels,
  getGuildLevel,
  getGuildSkills,
  getGuildSkill,
  // Phase 3: Final official tables
  getGuildBossTemplates,
  getGuildBossTemplate,
  getTankSoulConfig,
  getRareTanks,
  getFundRewards,
  getYCards,
  getYCardLevels,
  getChatFilters,
  filterChatText,
  getSystemTip,
  getAllSystemTips,
  getMasterConditions,
  getSocialAwards,
  getSocialAward,
  getActivities,
  getActivity,
  // Phase 5: Progression curves, Tank convert & Welfare helpers
  getExpForCharLevel,
  getCharLevelForExp,
  getMilitaryRankForExp,
  getMilitaryRankForStars,
  getPvpSectionForElo,
  getChipForTank,
  getTankConvertRecipe,
  getLimitAwards,
  getFairAwards,
  getGiftCodes,
  getGiftCode,
  getFirstChargeAward,
  getGrowthFundRewards,
  getMonthlyCardConfig,
  // Phase 6: SystemTip XML, Territory War, PVE Chapters 1-9 Scripts & Map Hazards
  getSystemTipXml,
  getTerritoryConfig,
  getTerritoryCastle,
  getPveMapScript,
  getAllPveMapScripts,
  getMapHazards,
  getBattleStatusConstants,
  getSkinNormalBullet,
  getRandomTankEggPool,
  getStats,
};
