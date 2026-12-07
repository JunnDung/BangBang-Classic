'use strict';

const fs = require('fs');
const path = require('path');

const ASSET_DIR = path.join(__dirname, 'public', 'godot', 'a');

// Fallback asset indexes (used if game_data.js has missing entries or isn't loaded yet)
let _fxIndex = null;
let _infoIndex = null;
let _knownSkillIds = null;
let _stillBuffSet = null;
let _validAiNpcIds = null;

function getValidAiNpcIds() {
  if (_validAiNpcIds !== null) return _validAiNpcIds;
  const out = new Set();
  try {
    const raw = JSON.parse(fs.readFileSync(path.join(ASSET_DIR, 'l', 'ainpc.json'), 'utf8'));
    const tbl = (raw && raw.t) || {};
    for (const [k, v] of Object.entries(tbl)) {
      if (Array.isArray(v) && v.length >= 5) {
        const nid = Number(k);
        if (Number.isFinite(nid) && nid > 0) out.add(nid);
      }
    }
  } catch (_) {}
  _validAiNpcIds = out;
  return _validAiNpcIds;
}

const ICONIC_SUMMON_AINPC_MAP = {
  10000055: 20003, // Kakashi wood clone
  10000086: 20010, // Dương Tiễn Roaring Sky Dog
  10000088: 20017, // Hồ Lô summon
  10000113: 389401, // Time Goddess temporal entity
};

function resolveRenderableSummonNpcId(templateId, skillId = 0, tankId = 0, isTrap = false) {
  const valid = getValidAiNpcIds();
  const tid = Number(templateId || 0);
  if (tid > 0 && (valid.size === 0 || valid.has(tid))) return tid;
  const sid = Number(skillId || 0);
  if (sid > 0 && valid.has(sid)) return sid;
  const iconic = ICONIC_SUMMON_AINPC_MAP[Number(tankId || 0)];
  if (!isTrap && iconic && (valid.size === 0 || valid.has(iconic))) return iconic;
  return 1601;
}

// Client asset_pack.gd ICON_ALIAS table (maps select offline_empty_skill swap IDs to real icons)
const SWAP_ICON_ALIAS = {
  472306: 'skill_heiliuyatu',
  675201: 'skill_heibaoe',
  675301: 'skill_heibaok',
  675401: 'skill_heibaor',
  368410: 'skill_zuozhu02',
  368320: 'skill_zuozhu04',
  608410: 'skill_zuozhu_himitsu_r_v1',
  608320: 'skill_zuozhu_himitsu_space_v1',
};

function hasValidHudSkillIcon(skillId) {
  const cid = Number(skillId || 0);
  if (cid <= 0) return false;
  if (cid === 511210 || cid === 1020099) return true;
  const info = getInfoIndex();
  const row = info.skills && info.skills[String(cid)];
  if (!Array.isArray(row) || row.length === 0) return false;
  let stem = String(row[0] || '');
  if (SWAP_ICON_ALIAS[cid] && stem === 'offline_empty_skill') stem = SWAP_ICON_ALIAS[cid];
  return Boolean(stem && stem !== 'offline_empty_skill');
}

function resolveValidSwapSkillId(gameData, candidateId, fallbackId) {
  const cid = Number(candidateId || 0);
  const fid = Number(fallbackId || 0);
  if (cid <= 0) return fid;
  if (cid === 511210 || cid === 1020099) return cid;
  const known = getKnownSkillIds();
  if (!known.has(cid)) return fid > 0 ? fid : cid;
  if (!hasValidHudSkillIcon(cid)) {
    return fid > 0 ? fid : cid;
  }
  if (gameData && typeof gameData.getSkill === 'function') {
    const sk = gameData.getSkill(cid);
    if (sk && (!sk.icon || sk.icon === 'offline_empty_skill.png') && !SWAP_ICON_ALIAS[cid]) {
      return fid > 0 ? fid : cid;
    }
  }
  return cid;
}

// Verified authentic VFX map for scripted/kin-only skills whose XML chains delegate visuals to *_actions.py
const SCRIPTED_SKILL_VFX = {
  302901: { extraSkillFx: [302911], debuffs: [302912], durationMs: 2500 }, // Gundam R
  308501: { sceneItems: [308521, 308522], debuffs: [308512], durationMs: 2500 }, // Hulk E
  332401: { selfBuffs: [332413], debuffs: [332414], targetBuffs: [332401], durationMs: 3000 }, // Dracula R (blood link 332401)
  347401: { selfBuffs: [347302], targetBuffs: [347401], durationMs: 3000 }, // Baymax R (heal link 347401)
  350201: { extraSkillFx: [350211], debuffs: [350215], durationMs: 2500 }, // Kaneki E
  359201: { selfBuffs: [359201], durationMs: 3500 }, // Athena E (Aegis shield)
  359301: { selfBuffs: [359301], durationMs: 3500 }, // Athena Space (Immortal halo)
  361201: { extraSkillFx: [361501], debuffs: [361111], durationMs: 2500 }, // Dương Tiễn E (Roaring Sky Dog)
  451401: { sceneItems: [451201], debuffs: [451204, 451302], durationMs: 3500 }, // Joker R
  358401: { sceneItems: [358901], extraSkillFx: [358921], selfBuffs: [358921], durationMs: 3000 }, // Gia Cát Lượng R
  362301: { selfBuffs: [362303, 362305], extraSkillFx: [362201], durationMs: 4000 }, // Gilgamesh Space
  387201: { sceneItems: [387332], debuffs: [387210], durationMs: 2000 }, // Lạc Long Quân E
  387301: { sceneItems: [387332, 387321], extraSkillFx: [387331], selfBuffs: [387316], durationMs: 3000 }, // Lạc Long Quân Space
  381301: { sceneItems: [381301, 381302], selfBuffs: [381303], durationMs: 3500 }, // Elsa Space
  388301: { sceneItems: [388311], durationMs: 3500 }, // Chu Du Space
  391401: { extraSkillFx: [391301], visualBulletSkill: 391411, debuffs: [391412] }, // Daredevil R
  968401: { extraSkillFx: [968301], visualBulletSkill: 968201 }, // Razor R
  394201: { selfBuffs: [394311], extraSkillFx: [394301], durationMs: 1200 }, // Lôi Đình E
  394401: { extraSkillFx: [394301], visualBulletSkill: 394100 }, // Lôi Đình R
};

// Authentic Town Portal / Recall skill IDs (408/409/410 = Về thành, strictly separated from XML et===16 tank phase/jump effects!)
const RECALL_SKILL_IDS = new Set([408, 409, 410, 12]);

function hasCustomBulletExhibit(skillId) {
  const fx = getFxIndex();
  const entry = fx.skills && fx.skills[String(Number(skillId || 0))];
  return Boolean(entry && Number(entry.b || 0) > 1);
}

function hasRenderableSkillVecExhibit(skillId) {
  const fx = getFxIndex();
  const entry = fx.skills && fx.skills[String(Number(skillId || 0))];
  if (!entry) return false;
  const exhibits = fx.exhibits || {};
  for (const field of ['s', 'a']) {
    const ex = exhibits[String(Number(entry[field] || 0))];
    if (ex && (ex.u || ex.x)) return true;
  }
  return false;
}

function getSkillVecReadyFlag(skillId) {
  const fx = getFxIndex();
  const entry = fx.skills && fx.skills[String(Number(skillId || 0))];
  if (entry && Number(entry.c || 0) > 0 && !Number(entry.s || 0) && !Number(entry.a || 0)) {
    return 1;
  }
  return 0;
}

function pickTankShieldBuffId(gameData, sb, meta, fallback = 323301) {
  const cfgBid = Number((sb && sb.shield && sb.shield.buffId) || (sb && sb.transform && sb.transform.shieldBuffId) || 0);
  if (cfgBid > 0 && cfgBid !== 510201 && cfgBid !== 30101) return cfgBid;
  if (meta && Array.isArray(meta.buffIds)) {
    for (const bid of meta.buffIds) {
      const n = Number(bid);
      if (n <= 0 || n === 510201 || n === 30101) continue;
      const bm = resolveBuffMeta(gameData, n);
      if (bm.category === 'shield') return n;
    }
  }
  return fallback;
}

function getFxIndex() {
  if (_fxIndex !== null) return _fxIndex;
  try {
    _fxIndex = JSON.parse(fs.readFileSync(path.join(ASSET_DIR, 'e', 'index.json'), 'utf8'));
  } catch (_) {
    _fxIndex = {};
  }
  return _fxIndex;
}

function getInfoIndex() {
  if (_infoIndex !== null) return _infoIndex;
  try {
    _infoIndex = JSON.parse(fs.readFileSync(path.join(ASSET_DIR, 'i', 'index.json'), 'utf8'));
  } catch (_) {
    _infoIndex = {};
  }
  return _infoIndex;
}

function getKnownSkillIds() {
  if (_knownSkillIds !== null) return _knownSkillIds;
  const fx = getFxIndex();
  const out = new Set();
  if (Array.isArray(fx.skill_ids)) {
    for (const v of fx.skill_ids) out.add(Number(v));
  } else if (fx.skill_ids && typeof fx.skill_ids === 'object') {
    for (const k of Object.keys(fx.skill_ids)) out.add(Number(k));
  }
  if (fx.skills && typeof fx.skills === 'object') {
    for (const k of Object.keys(fx.skills)) out.add(Number(k));
  }
  _knownSkillIds = out;
  return _knownSkillIds;
}

const ONE_WAY_NO_COLLIDE_SET = new Set([402, 403, 406]);
const TANK_TRANSFORM_OUTLOOK_BUFFS = {
  10000035: 309201, // Pegasus -> ext 1307
  10000038: 312113, // Ghost Rider -> ext 19381
  10000051: 326321, // Sơn Tinh -> ext 1245
  10000057: 332202, // Dracula -> ext 2003
  10000061: 336101, // Thiên Thần -> ext 432
  10000108: 383304, // Shadowblade -> ext 1307
  10000109: 384206, // Thạch Thần -> ext 1310
};

let _skinEffectMapCache = null;

/**
 * Build client-verified presentation-only skin FX translation map:
 * externalId -> { tankId, skill: { baseId -> skinId }, buff: { baseId -> skinId }, item: { baseId -> skinId } }.
 * All target IDs are verified against a/e/index.json fx.skills, fx.buffs, fx.link_buffs & fx.items.
 */
function buildSkinEffectMap(gameData) {
  if (_skinEffectMapCache !== null) return _skinEffectMapCache;
  const map = new Map();
  try {
    const fx = getFxIndex();
    const preloadTanks = (fx.preload && fx.preload.tanks) || {};
    const preloadSkins = (fx.preload && fx.preload.skins) || {};
    const preloadExternals = (fx.preload && fx.preload.externals) || {};
    const preloadSkillBuffs = (fx.preload && fx.preload.skill_buffs) || {};
    const fxSkills = fx.skills || {};
    const fxBuffs = fx.buffs || {};
    const fxLinkBuffs = fx.link_buffs || {};
    const fxItems = fx.items || {};
    const knownIds = getKnownSkillIds();

    // Index all 6-digit fx.buffs, fx.link_buffs, fx.items & fx.skills by 3-digit kin prefix
    const buffsByPrefix = new Map();
    for (const k of Object.keys(fxBuffs)) {
      const n = Number(k);
      if (n >= 100000 && n <= 999999) {
        const p = Math.floor(n / 1000);
        if (!buffsByPrefix.has(p)) buffsByPrefix.set(p, []);
        buffsByPrefix.get(p).push(n);
      }
    }
    for (const k of Object.keys(fxLinkBuffs)) {
      const n = Number(k);
      if (n >= 100000 && n <= 999999) {
        const p = Math.floor(n / 1000);
        if (!buffsByPrefix.has(p)) buffsByPrefix.set(p, []);
        if (!buffsByPrefix.get(p).includes(n)) buffsByPrefix.get(p).push(n);
      }
    }
    const itemsByPrefix = new Map();
    for (const k of Object.keys(fxItems)) {
      const n = Number(k);
      if (n >= 100000 && n <= 999999) {
        const p = Math.floor(n / 1000);
        if (!itemsByPrefix.has(p)) itemsByPrefix.set(p, []);
        itemsByPrefix.get(p).push(n);
      }
    }
    const skillsByPrefix = new Map();
    for (const n of knownIds) {
      if (n >= 100000 && n <= 999999) {
        const p = Math.floor(n / 1000);
        if (!skillsByPrefix.has(p)) skillsByPrefix.set(p, []);
        skillsByPrefix.get(p).push(n);
      }
    }

    const applyPrefixKinMapping = (spec, basePrefix, skinPrefix) => {
      if (!basePrefix || !skinPrefix || basePrefix === skinPrefix) return;
      // 1. Buffs & link_buffs sharing suffix
      for (const bb of buffsByPrefix.get(basePrefix) || []) {
        if (spec.buff[bb]) continue;
        const cand = skinPrefix * 1000 + (bb % 1000);
        if (fxBuffs[String(cand)] || fxLinkBuffs[String(cand)]) {
          spec.buff[bb] = cand;
        }
      }
      // 2. SceneItems sharing suffix (e.g. Phoenix 334241->627241/628241/934241, 334306->627306/628306/934306)
      for (const bi of itemsByPrefix.get(basePrefix) || []) {
        if (spec.item[bi]) continue;
        const cand = skinPrefix * 1000 + (bi % 1000);
        if (fxItems[String(cand)]) {
          spec.item[bi] = cand;
        }
      }
      // 3. Sub-skills & recast skills sharing suffix (e.g. Phoenix 334023->627023/628023/934023)
      for (const bs of skillsByPrefix.get(basePrefix) || []) {
        if (spec.skill[bs]) continue;
        const cand = skinPrefix * 1000 + (bs % 1000);
        if (fxSkills[String(cand)] || knownIds.has(cand)) {
          // Never downgrade a valid HUD skill icon to an offline_empty_skill skin ID
          if (hasValidHudSkillIcon(bs) && !hasValidHudSkillIcon(cand)) continue;
          spec.skill[bs] = cand;
        }
      }
    };

    const extToTank = new Map();
    const tankBaseExt = new Map();
    if (gameData && typeof gameData.getAllTanks === 'function' && typeof gameData.getTankSkins === 'function') {
      for (const t of gameData.getAllTanks()) {
        const tid = Number(t.id);
        const baseExt = Number(t.defaultExternal || t.defaultExternalId || 0);
        if (baseExt > 0) tankBaseExt.set(tid, baseExt);
        const baseSk = typeof gameData.getTankSkills === 'function' ? gameData.getTankSkills(tid, 0) : null;
        const skins = gameData.getTankSkins(tid) || [];
        for (const s of skins) {
          const ext = Number(s && s.externalId);
          if (ext > 0) {
            extToTank.set(ext, tid);
            if (baseSk && baseSk.bySlot && typeof gameData.getTankSkills === 'function') {
              const skinSk = gameData.getTankSkills(tid, ext);
              if (skinSk && skinSk.bySlot) {
                const spec = { tankId: tid, skill: {}, buff: {}, item: {} };
                const prefixPairs = new Set();
                for (const slotKey of Object.keys(baseSk.bySlot)) {
                  const bSid = Number(baseSk.bySlot[slotKey] || 0);
                  const sSid = Number(skinSk.bySlot[slotKey] || 0);
                  if (bSid > 0 && sSid > 0 && bSid !== sSid && (fxSkills[String(sSid)] || knownIds.has(sSid))) {
                    spec.skill[bSid] = sSid;
                    if (bSid >= 100000 && bSid <= 999999 && sSid >= 100000 && sSid <= 999999 && (bSid % 1000) === (sSid % 1000)) {
                      prefixPairs.add(`${Math.floor(bSid / 1000)}:${Math.floor(sSid / 1000)}`);
                    }
                    const bBuffs = preloadSkillBuffs[String(bSid)] || [];
                    const sBuffs = preloadSkillBuffs[String(sSid)] || [];
                    for (let j = 0; j < Math.min(bBuffs.length, sBuffs.length); j++) {
                      const bb = Number(bBuffs[j] || 0);
                      const sb = Number(sBuffs[j] || 0);
                      if (bb > 0 && sb > 0 && bb !== sb && (fxBuffs[String(sb)] || fxLinkBuffs[String(sb)])) {
                        spec.buff[bb] = sb;
                      }
                    }
                  }
                }
                for (const pair of prefixPairs) {
                  const [bp, sp] = pair.split(':').map(Number);
                  applyPrefixKinMapping(spec, bp, sp);
                }
                if (
                  Object.keys(spec.skill).length > 0 ||
                  Object.keys(spec.buff).length > 0 ||
                  Object.keys(spec.item).length > 0
                ) {
                  map.set(ext, spec);
                }
              }
            }
          }
        }
      }
    }

    for (const [extStr, skinArr] of Object.entries(preloadSkins)) {
      const ext = Number(extStr);
      const tid = extToTank.get(ext);
      if (!tid || !Array.isArray(skinArr)) continue;
      const baseArr = preloadTanks[String(tid)];
      if (!Array.isArray(baseArr)) continue;
      const spec = map.get(ext) || { tankId: tid, skill: {}, buff: {}, item: {} };
      const prefixPairs = new Set();
      for (let i = 0; i < Math.min(baseArr.length, skinArr.length); i++) {
        const bSid = Number(baseArr[i] || 0);
        const sSid = Number(skinArr[i] || 0);
        if (bSid > 0 && sSid > 0 && bSid !== sSid && (fxSkills[String(sSid)] || knownIds.has(sSid))) {
          if (!spec.skill[bSid]) spec.skill[bSid] = sSid;
          if (bSid >= 100000 && bSid <= 999999 && sSid >= 100000 && sSid <= 999999 && (bSid % 1000) === (sSid % 1000)) {
            prefixPairs.add(`${Math.floor(bSid / 1000)}:${Math.floor(sSid / 1000)}`);
          }
          const bBuffs = preloadSkillBuffs[String(bSid)] || [];
          const sBuffs = preloadSkillBuffs[String(sSid)] || [];
          for (let j = 0; j < Math.min(bBuffs.length, sBuffs.length); j++) {
            const bb = Number(bBuffs[j] || 0);
            const sb = Number(sBuffs[j] || 0);
            if (bb > 0 && sb > 0 && bb !== sb && (fxBuffs[String(sb)] || fxLinkBuffs[String(sb)]) && !spec.buff[bb]) {
              spec.buff[bb] = sb;
            }
          }
        }
      }
      for (const pair of prefixPairs) {
        const [bp, sp] = pair.split(':').map(Number);
        applyPrefixKinMapping(spec, bp, sp);
      }
      if (
        Object.keys(spec.skill).length > 0 ||
        Object.keys(spec.buff).length > 0 ||
        Object.keys(spec.item).length > 0
      ) {
        map.set(ext, spec);
      }
    }

    // Supplement with preload.externals[ext] vs preload.externals[baseExt] suffix-matched buffs/items/sub-skills
    for (const [extStr, extPre] of Object.entries(preloadExternals)) {
      const ext = Number(extStr);
      const tid = extToTank.get(ext);
      const baseExt = tid ? tankBaseExt.get(tid) : 0;
      if (!tid || !baseExt || ext === baseExt || !extPre) continue;
      const basePre = preloadExternals[String(baseExt)];
      if (!basePre) continue;
      const spec = map.get(ext) || { tankId: tid, skill: {}, buff: {}, item: {} };
      const matchBySuffix = (baseList, skinList, targetObj, validateFn) => {
        if (!Array.isArray(baseList) || !Array.isArray(skinList)) return;
        const skinBySuf = new Map();
        for (const sid of skinList) {
          const n = Number(sid || 0);
          if (n >= 100000 && n <= 999999 && validateFn(n)) skinBySuf.set(n % 1000, n);
        }
        for (const bid of baseList) {
          const b = Number(bid || 0);
          if (b >= 100000 && b <= 999999 && !targetObj[b]) {
            const cand = skinBySuf.get(b % 1000);
            if (cand && cand !== b) targetObj[b] = cand;
          }
        }
      };
      matchBySuffix(basePre.b, extPre.b, spec.buff, (n) => Boolean(fxBuffs[String(n)] || fxLinkBuffs[String(n)]));
      matchBySuffix(basePre.i, extPre.i, spec.item, (n) => Boolean(fxItems[String(n)]));
      matchBySuffix(basePre.s, extPre.s, spec.skill, (n) => Boolean(fxSkills[String(n)] || knownIds.has(n)));
      if (
        Object.keys(spec.skill).length > 0 ||
        Object.keys(spec.buff).length > 0 ||
        Object.keys(spec.item).length > 0
      ) {
        map.set(ext, spec);
      }
    }
  } catch (_) {}
  _skinEffectMapCache = map;
  return map;
}

function translateSkinId(skinMap, externalId, kind, rawId) {
  const id = Number(rawId || 0);
  if (!skinMap || !externalId || !id) return id;
  const spec = skinMap.get(Number(externalId));
  if (!spec || !spec[kind]) return id;
  const mapped = spec[kind][id];
  return mapped > 0 ? mapped : id;
}

function getStillBuffSet() {
  if (_stillBuffSet !== null) return _stillBuffSet;
  const info = getInfoIndex();
  _stillBuffSet = new Set(Array.isArray(info.still) ? info.still.map((v) => Number(v)) : []);
  return _stillBuffSet;
}

// Client-recognized stealth, radar, disappear, link, trace, hook constants (matching battle_state.gd)
const BUFF_STEALTH_SET = new Set([
  4301, 30105, 305202, 307132, 322201, 322303, 330131, 345403, 358902, 368403, 376111, 384208,
  390201, 390304, 393311, 401202, 443201, 443303, 444201, 444303, 451403, 452403, 458201, 458303,
  470131, 476202, 490902, 510501, 510502, 510503, 510504, 510505, 510506, 510507, 510508, 510509,
  608403, 651403, 676111, 10001002, 10300072,
]);

const BUFF_RADAR_SET = new Set([
  482, 4302, 40109, 103901, 200002, 200004, 307232, 309206, 311422, 321102, 322202, 325613,
  357141, 363308, 364308, 379411, 402206, 443202, 444202, 458202, 487141, 488141, 601308, 605308,
  621102, 663308, 679411, 979411, 10300063, 10300101, 10301023, 10302004,
]);

const BUFF_DISAPPEAR_SET = new Set([
  310302, 326304, 329304, 330143, 339336, 344104, 349302, 354404, 356302, 357402, 367303, 371306,
  371401, 375302, 375306, 384311, 384333, 404351, 439336, 450104, 459304, 462304, 463302, 464302,
  470143, 471104, 472336, 481404, 482404, 485302, 486302, 487402, 488402, 607303, 611302, 612306,
  612401, 971306, 971401, 613304, 675302, 675306, 9375306,
]);

// Phase 6 client-recognized status sets (battle_state.gd:65, 3114-3128; synced with gameData.getBattleStatusConstants())
const BUFF_REVERSAL_SET = new Set([
  319311, 380126, 619131, 619302, 680126, 10001381, 10200561, 10200891,
]);

const NO_COLLIDE_SET = new Set([
  392302, 402, 403, 406, 104401, 511111, 309207, 309210, 309215, 402207, 402210, 402215, 321202,
  321205, 321303, 621202, 621205, 621303, 322304, 443304, 444304, 458304, 469210, 332210, 339204,
  339206, 341201, 341202, 341203, 442201, 442202, 442203, 344206, 450206, 471206, 348204, 460204,
  461204, 648204, 354126, 481126, 482126, 356303, 485303, 486303, 357208, 487208, 488208, 371123,
  371124, 612123, 612124, 372102, 372103, 614102, 614103, 374413, 674413, 375101, 375102, 675101,
  675102, 380214, 380215, 380302, 680214, 680215, 680302, 382304, 407321, 439204, 439206, 472204,
  472206, 390104, 391214, 330135, 330310, 470135, 470310,
]);

const TORNADO_LIFT_ID = 10400191;
const TORNADO_GUARD_SET = new Set([10400196]);
const ENERGY_PILLARS_SET = new Set([1703, 1704]);

let _statusSynced = false;
function syncStatusConstants(gameData) {
  if (_statusSynced || !gameData || typeof gameData.getBattleStatusConstants !== 'function') return;
  _statusSynced = true;
  try {
    const c = gameData.getBattleStatusConstants();
    if (!c) return;
    for (const id of c.BUFF_STEALTH || []) BUFF_STEALTH_SET.add(Number(id));
    for (const id of c.BUFF_RADAR || []) BUFF_RADAR_SET.add(Number(id));
    for (const id of c.BUFF_DISAPPEAR || []) BUFF_DISAPPEAR_SET.add(Number(id));
    for (const id of c.BUFF_REVERSAL || []) BUFF_REVERSAL_SET.add(Number(id));
    for (const id of c.NO_COLLIDE || []) NO_COLLIDE_SET.add(Number(id));
    for (const id of c.TORNADO_GUARD || []) TORNADO_GUARD_SET.add(Number(id));
    for (const id of c.ENERGY_PILLARS || []) ENERGY_PILLARS_SET.add(Number(id));
  } catch (_) {}
}

const LINK_BULLETS = new Set([352501, 474501, 475501, 391211, 991211, 328401]);
const TRACE_BULLETS = new Set([300, 301]);
const BOUNCE_SKILLS = new Set([386100]); // Tsubasa native ricochet
const HOOK_BUFF = 50357;

const SELF_SELECT_TYPES = new Set([0, 2, 4, 5, 6, 7, 8, 9, 12, 13]);
const DEFAULT_SKILLS = [363100, 363201, 363301, 363101, 363401];

let nextBuffInstId = 1000;
let nextBulletSeq = 1;

function clamp(v, lo, hi) {
  const n = Number(v);
  if (!Number.isFinite(n)) return lo;
  return Math.max(lo, Math.min(hi, n));
}

function safeNum(v, fallback = 0) {
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
}

function safeInt16(v) {
  return clamp(Math.round(safeNum(v, 0)), -32768, 32767);
}

// Built-in iconic Bang Bang tank kit overrides (same schema as server/data/tank_kits.json #36;
// automatically merged with gameData.getTankKit(tpltId) when loaded)
const ICONIC_TANK_KITS = {
  10000001: { // Iron Man
    archetype: 'burst_mage',
    slotBehaviors: {
      1: { dash: { enabled: true, isBlink: false, distance: 320, speed: 1100, wallCross: false, knockback: false }, shield: { enabled: true, amountRatio: 0.16, durationMs: 4000, teamAoe: false } },
      2: { beam: { enabled: true, durationMs: 1800, tickMs: 360, range: 640, width: 96 }, transform: { enabled: true, buffId: 30106, durationMs: 6000 } },
    },
  },
  10000002: { // Groot
    archetype: 'support_tank',
    slotBehaviors: {
      1: { heal: { enabled: true, hpRatio: 0.16, flatHp: 120, teamAoe: true, radius: 240 } },
      10: { summon: { enabled: true, npcId: 1601, propId: 0, count: 1, maxActive: 2, durationMs: 10000, role: 'turret' } },
    },
  },
  10000003: { // Panda
    archetype: 'bruiser',
    slotBehaviors: {
      1: { dash: { enabled: true, isBlink: false, distance: 300, speed: 1050, wallCross: false, knockback: true } },
      10: { shield: { enabled: true, amountRatio: 0.22, durationMs: 4500, teamAoe: false }, heal: { enabled: true, hpRatio: 0.12, flatHp: 80, teamAoe: false, radius: 0 } },
    },
  },
  10000008: { // Spider Man
    archetype: 'skirmisher',
    slotBehaviors: {
      1: { hook: { enabled: true, bulletId: 352501, pullBuffId: HOOK_BUFF, pullSpeed: 950 }, recastSwap: { enabled: true, swapSkillId: 303201, windowMs: 4000, style: 'dash_pull' } },
      10: { dash: { enabled: true, isBlink: false, distance: 340, speed: 1150, wallCross: false, knockback: false } },
    },
  },
  10000019: { // Gundam
    archetype: 'marksman_dash',
    slotBehaviors: {
      1: { dash: { enabled: true, isBlink: false, distance: 320, speed: 1150, wallCross: false, knockback: false } },
      2: { beam: { enabled: true, durationMs: 1800, tickMs: 360, range: 680, width: 92 } },
    },
  },
  10000029: { // Chopper
    archetype: 'healer_transform',
    slotBehaviors: {
      1: { heal: { enabled: true, hpRatio: 0.2, flatHp: 150, teamAoe: true, radius: 260 }, shield: { enabled: true, amountRatio: 0.14, durationMs: 4000, teamAoe: true } },
      2: { transform: { enabled: true, buffId: 30106, durationMs: 7000 } },
    },
  },
  10000031: { // Captain
    archetype: 'vanguard',
    slotBehaviors: {
      1: { shield: { enabled: true, amountRatio: 0.24, durationMs: 5000, teamAoe: true }, windwall: { enabled: true, width: 200, durationMs: 3500 } },
      2: { beam: { enabled: true, durationMs: 1600, tickMs: 400, range: 580, width: 96 } },
    },
  },
  10000039: { // Thor
    archetype: 'lightning_mage',
    slotBehaviors: {
      1: { chainLightning: { enabled: true, maxChains: 3, jumpRange: 260, decay: 0.8 } },
      2: { chainLightning: { enabled: true, maxChains: 4, jumpRange: 280, decay: 0.82 } },
    },
  },
  10000033: { // Pea Shooter
    archetype: 'summoner_turret',
    slotBehaviors: {
      1: { summon: { enabled: true, npcId: 1601, propId: 0, count: 1, maxActive: 3, durationMs: 12000, role: 'turret' } },
      10: { summon: { enabled: true, npcId: 0, propId: 307401, count: 1, maxActive: 3, durationMs: 14000, role: 'trap' } },
    },
  },
  10000034: { // Hulk
    archetype: 'juggernaut',
    slotBehaviors: {
      1: { dash: { enabled: true, isBlink: false, distance: 300, speed: 1000, wallCross: false, knockback: true } },
      2: { transform: { enabled: true, buffId: 30106, durationMs: 7500 }, shield: { enabled: true, amountRatio: 0.22, durationMs: 6000, teamAoe: false } },
    },
  },
  10000036: { // Ngộ Không
    archetype: 'assassin_clone',
    passive: { stealthAmbushBonus: 1.38 },
    slotBehaviors: {
      1: { stealth: { enabled: true, buffId: 30105, durationMs: 3500, ambushBonus: 1.38, breakOnAttack: true }, multiClone: { enabled: true, count: 2, maxActive: 3, durationMs: 8000 } },
      2: { dash: { enabled: true, isBlink: true, distance: 340, speed: 1200, wallCross: true, knockback: true } },
    },
  },
  10000044: { // Naruto
    archetype: 'bruiser_clone',
    slotBehaviors: {
      1: { multiClone: { enabled: true, count: 2, maxActive: 3, durationMs: 9000 } },
      2: { transform: { enabled: true, buffId: 30106, durationMs: 7000 }, recastSwap: { enabled: true, swapSkillId: 318301, windowMs: 4500, style: 'dash_stab' } },
    },
  },
  10000047: { // Pikachu
    archetype: 'burst_mage',
    passive: { lifestealRate: 0.15, nthShot: 3 },
    slotBehaviors: {
      1: { chainLightning: { enabled: true, maxChains: 3, jumpRange: 250, decay: 0.8 } },
      2: { beam: { enabled: true, durationMs: 1600, tickMs: 350, range: 620, width: 96 }, chainLightning: { enabled: true, maxChains: 3, jumpRange: 260, decay: 0.8 } },
    },
  },
  10000048: { // Sát thủ (Assassin)
    archetype: 'assassin',
    passive: { stealthAmbushBonus: 1.45, cdrOnHitMs: 400 },
    slotBehaviors: {
      1: { stealth: { enabled: true, buffId: 322201, durationMs: 4000, ambushBonus: 1.45, breakOnAttack: true } },
      2: { execute: { enabled: true, threshold: 0.3, maxBonus: 1.1 } },
    },
  },
  10000050: { // Thợ Săn Thời Gian
    archetype: 'time_assassin',
    slotBehaviors: {
      1: { rewind: { enabled: true, swapSkillId: 325201, windowMs: 4500, healRatio: 0.55 } },
    },
  },
  10000052: { // Xe Bí Ngô
    archetype: 'trap_mage',
    slotBehaviors: {
      1: { summon: { enabled: true, npcId: 0, propId: 327201, count: 1, maxActive: 3, durationMs: 15000, role: 'trap' } },
      10: { dash: { enabled: true, isBlink: true, distance: 320, speed: 1200, wallCross: true, knockback: false } },
    },
  },
  10000055: { // Kakashi
    archetype: 'assassin_clone',
    passive: { stealthAmbushBonus: 1.38 },
    slotBehaviors: {
      1: { dash: { enabled: true, isBlink: true, distance: 320, speed: 1200, wallCross: true, knockback: false }, stealth: { enabled: true, buffId: 330131, durationMs: 3000, ambushBonus: 1.38, breakOnAttack: true } },
      2: { recastSwap: { enabled: true, swapSkillId: 330301, windowMs: 4500, style: 'dash_stab' }, chainLightning: { enabled: true, maxChains: 3, jumpRange: 240, decay: 0.78 } },
    },
  },
  10000056: { // Quan Công
    archetype: 'execute_bruiser',
    slotBehaviors: {
      2: { execute: { enabled: true, threshold: 0.35, maxBonus: 1.25 } },
    },
  },
  10000057: { // Dracula
    archetype: 'vampire_hook',
    passive: { lifestealRate: 0.2 },
    slotBehaviors: {
      1: { hook: { enabled: true, bulletId: 352501, pullBuffId: HOOK_BUFF, pullSpeed: 900 } },
    },
  },
  10000064: { // Ichigo
    archetype: 'execute_skirmisher',
    slotBehaviors: {
      2: { execute: { enabled: true, threshold: 0.35, maxBonus: 1.2 } },
    },
  },
  10000078: { // Mikasa
    archetype: 'hook_skirmisher',
    slotBehaviors: {
      1: { hook: { enabled: true, bulletId: 352501, pullBuffId: HOOK_BUFF, pullSpeed: 1000 }, dash: { enabled: true, isBlink: false, distance: 320, speed: 1200, wallCross: false, knockback: false } },
      10: { shield: { enabled: true, amountRatio: 0.18, durationMs: 4000, teamAoe: false } },
    },
  },
  10000083: { // Dr. Strange
    archetype: 'vortex_mage',
    slotBehaviors: {
      1: { windwall: { enabled: true, width: 220, durationMs: 3500 } },
      2: { vortex: { enabled: true, radius: 190, durationMs: 2600, tickMs: 450, pullStrength: 100 } },
    },
  },
  10000095: { // Kurumi
    archetype: 'clone_mage',
    slotBehaviors: {
      1: { multiClone: { enabled: true, count: 2, maxActive: 3, durationMs: 9000 }, rewind: { enabled: true, swapSkillId: 370201, windowMs: 4500, healRatio: 0.5 } },
      10: { stealth: { enabled: true, buffId: 30105, durationMs: 3000, ambushBonus: 1.35, breakOnAttack: true } },
    },
  },
  10000097: { // Magneto
    archetype: 'gravity_mage',
    slotBehaviors: {
      1: { windwall: { enabled: true, width: 210, durationMs: 3200 } },
      2: { vortex: { enabled: true, radius: 200, durationMs: 2800, tickMs: 450, pullStrength: 110 } },
    },
  },
  10000101: { // Sniper
    archetype: 'sniper',
    passive: { stealthAmbushBonus: 1.4, nthShot: 4 },
    slotBehaviors: {
      1: { stealth: { enabled: true, buffId: 376111, durationMs: 3500, ambushBonus: 1.4, breakOnAttack: true } },
      10: { summon: { enabled: true, npcId: 0, propId: 376401, count: 1, maxActive: 3, durationMs: 16000, role: 'trap' } },
      2: { volley: { count: 1, shots: 1, intervalMs: 0, spreadDeg: 0, homing: false, pierce: true, bounce: false }, execute: { enabled: true, threshold: 0.3, maxBonus: 1.15 } },
    },
  },
  10000102: { // Saitama
    archetype: 'brawler',
    passive: { nthShot: 3 },
    slotBehaviors: {
      1: { dash: { enabled: true, isBlink: false, distance: 360, speed: 1300, wallCross: false, knockback: true } },
      2: { dash: { enabled: true, isBlink: false, distance: 420, speed: 1400, wallCross: false, knockback: true }, execute: { enabled: true, threshold: 0.35, maxBonus: 1.3 } },
    },
  },
  10000113: { // Nữ Thần Thời Gian
    archetype: 'time_mage',
    slotBehaviors: {
      1: { rewind: { enabled: true, swapSkillId: 389201, windowMs: 4500, healRatio: 0.55 } },
      2: { vortex: { enabled: true, radius: 185, durationMs: 2500, tickMs: 450, pullStrength: 95 } },
    },
  },
  10000115: { // Daredevil
    archetype: 'hook_assassin',
    passive: { lifestealRate: 0.15 },
    slotBehaviors: {
      1: { hook: { enabled: true, bulletId: 391211, pullBuffId: HOOK_BUFF, pullSpeed: 980 } },
    },
  },
};

function normFeatureFlag(val) {
  if (!val) return null;
  if (val === true) return { enabled: true };
  if (typeof val === 'object' && val.enabled !== false) return { enabled: true, ...val };
  return null;
}

function resolveMergedFlag(dataVal, builtinVal) {
  if (dataVal && typeof dataVal === 'object' && dataVal.enabled === false) return null;
  return normFeatureFlag(dataVal) || normFeatureFlag(builtinVal);
}

function getResolvedTankKit(gameData, tankId) {
  const id = Number(tankId) || 0;
  const builtin = ICONIC_TANK_KITS[id] || {};
  let fromData = null;
  if (gameData && typeof gameData.getTankKit === 'function') {
    try {
      fromData = gameData.getTankKit(id);
    } catch (_) {
      fromData = null;
    }
  }
  const hasDataSlots = Boolean(
    fromData && fromData.slotBehaviors && Object.keys(fromData.slotBehaviors).length > 0
  );
  // Trust tank_kits.json (extracted from all 91 *_actions.py) as authoritative when present;
  // supplement Phase 5 advanced mechanics (windwall/vortex/chainLightning/rewind/multiClone/execute)
  // cleanly from builtin if not yet populated in tank_kits.json.
  const mergedSlots = {};
  const dataSlots = hasDataSlots ? fromData.slotBehaviors : {};
  const builtinSlots = builtin.slotBehaviors || {};
  const allSlotKeys = new Set([...Object.keys(dataSlots), ...Object.keys(builtinSlots)]);
  for (const key of allSlotKeys) {
    const s = (dataSlots[key] && typeof dataSlots[key] === 'object') ? dataSlots[key] : {};
    const bs = (builtinSlots[key] && typeof builtinSlots[key] === 'object') ? builtinSlots[key] : {};
    mergedSlots[String(key)] = {
      ...bs,
      ...s,
      recastSwap: resolveMergedFlag(s.recastSwap, bs.recastSwap),
      hook: resolveMergedFlag(s.hook, bs.hook),
      stealth: resolveMergedFlag(s.stealth, bs.stealth),
      summon: resolveMergedFlag(s.summon, bs.summon),
      dash: resolveMergedFlag(s.dash, bs.dash),
      beam: resolveMergedFlag(s.beam, bs.beam),
      shield: resolveMergedFlag(s.shield, bs.shield),
      heal: resolveMergedFlag(s.heal, bs.heal),
      transform: resolveMergedFlag(s.transform, bs.transform),
      volley: s.volley || bs.volley || null,
      windwall: resolveMergedFlag(s.windwall, bs.windwall),
      vortex: resolveMergedFlag(s.vortex, bs.vortex),
      chainLightning: resolveMergedFlag(s.chainLightning, bs.chainLightning),
      rewind: resolveMergedFlag(s.rewind, bs.rewind),
      multiClone: normFeatureFlag(s.multiClone) || normFeatureFlag(bs.multiClone),
      execute: normFeatureFlag(s.execute) || normFeatureFlag(bs.execute),
      reversal: normFeatureFlag(s.reversal) || normFeatureFlag(bs.reversal),
      disappear: normFeatureFlag(s.disappear) || normFeatureFlag(bs.disappear),
      noCollide: normFeatureFlag(s.noCollide) || normFeatureFlag(bs.noCollide),
      tornadoLift: normFeatureFlag(s.tornadoLift) || normFeatureFlag(bs.tornadoLift),
      energyPillar: normFeatureFlag(s.energyPillar) || normFeatureFlag(bs.energyPillar),
      killReset: Boolean(s.killReset || bs.killReset),
    };
  }
  const passive = {
    ...(builtin.passive || {}),
    ...((fromData && fromData.passive) || {}),
  };
  return {
    tankId: id,
    archetype: (fromData && fromData.archetype) || builtin.archetype || 'standard',
    tags: fromData && Array.isArray(fromData.tags) ? fromData.tags : [],
    killResetSlot: Number((fromData && fromData.killResetSlot) || builtin.killResetSlot || 0),
    passive,
    slotBehaviors: mergedSlots,
  };
}

function msToU64Words(ms) {
  const n = Math.max(0, Math.floor(ms));
  return {
    lowpart: (n % 4294967296) >>> 0,
    hipart: Math.floor(n / 4294967296) >>> 0,
  };
}

function distPointToSegmentSq(px, py, ax, ay, bx, by) {
  const abx = bx - ax;
  const aby = by - ay;
  const lenSq = abx * abx + aby * aby;
  if (lenSq <= 0.0001) {
    const dx = px - ax;
    const dy = py - ay;
    return dx * dx + dy * dy;
  }
  const t = clamp(((px - ax) * abx + (py - ay) * aby) / lenSq, 0, 1);
  const cx = ax + abx * t;
  const cy = ay + aby * t;
  const dx = px - cx;
  const dy = py - cy;
  return dx * dx + dy * dy;
}

function segmentIntersectionT(ax, ay, bx, by, cx, cy, dx, dy) {
  const rx = bx - ax;
  const ry = by - ay;
  const sx = dx - cx;
  const sy = dy - cy;
  const denom = rx * sy - ry * sx;
  if (Math.abs(denom) > 1e-6) {
    const qpx = cx - ax;
    const qpy = cy - ay;
    const t = (qpx * sy - qpy * sx) / denom;
    const u = (qpx * ry - qpy * rx) / denom;
    if (t >= 0 && t <= 1 && u >= -0.04 && u <= 1.04) {
      return clamp(t, 0, 1);
    }
  }
  // Catch bullets starting/ending squarely inside thin 10px barrier thickness
  if (distPointToSegmentSq(ax, ay, cx, cy, dx, dy) <= 10 * 10) return 0;
  if (distPointToSegmentSq(bx, by, cx, cy, dx, dy) <= 10 * 10) return 1;
  return null;
}

function segmentsIntersect(ax, ay, bx, by, cx, cy, dx, dy) {
  return segmentIntersectionT(ax, ay, bx, by, cx, cy, dx, dy) !== null;
}

/**
 * Phase 5: Spawn a directional projectile-blocking Windwall barrier.
 */
function spawnWindwall(battle, caster, dirX, dirY, dist, cfg = {}) {
  if (!battle || !caster) return null;
  if (!Array.isArray(battle.windwalls)) battle.windwalls = [];
  const d = clamp(safeNum(cfg.distance !== undefined ? cfg.distance : dist, 120), 64, 240);
  const cx = clamp(caster.x + dirX * d, 36, battle.map.width - 36);
  const cy = clamp(caster.y + dirY * d, 36, battle.map.height - 36);
  const halfW = clamp(safeNum(cfg.width, 200) * 0.5, 64, 180);
  const perpX = -dirY;
  const perpY = dirX;
  const now = Date.now();
  const dur = clamp(safeNum(cfg.durationMs, 3500), 1500, 6500);
  const ww = {
    casterId: caster.id,
    camp: caster.camp,
    blockEnemyOnly: cfg.blockEnemyOnly !== false,
    cx,
    cy,
    ax: cx - perpX * halfW,
    ay: cy - perpY * halfW,
    bx: cx + perpX * halfW,
    by: cy + perpY * halfW,
    expireAt: now + dur,
  };
  battle.windwalls.push(ww);
  return ww;
}

/**
 * Phase 5: Compute execute-threshold bonus damage scaling with target's missing HP %.
 * Supports both tank_kits.json (#71: missingHpScale, thresholdRatio, bonusMult) & builtin fields.
 */
function computeExecuteBonusDamage(baseDamage, target, cfg) {
  if (!cfg || !target || !target.maxHp || target.maxHp <= 0) return baseDamage;
  const hpRatio = clamp(Math.max(0, target.hp) / target.maxHp, 0, 1);
  const missingRatio = 1 - hpRatio;
  const scale = clamp(safeNum(cfg.missingHpScale !== undefined ? cfg.missingHpScale : cfg.maxBonus, 1.15), 0.35, 2.5);
  const threshold = clamp(safeNum(cfg.thresholdRatio !== undefined ? cfg.thresholdRatio : cfg.threshold, 0.3), 0.15, 0.5);
  let mult = 1 + missingRatio * scale;
  if (hpRatio <= threshold) {
    const threshMult = clamp(safeNum(cfg.bonusMult, 1.3), 1.1, 2.0);
    mult = Math.max(mult * threshMult, mult + 0.25);
  }
  return Math.max(baseDamage, Math.round(baseDamage * mult));
}

/**
 * Phase 5: Chain Lightning bouncing from primary target up to N nearby enemies within bounceRadius.
 * Supports both tank_kits.json (#71: maxBounces, bounceRadius, decayRatio, damageRatio) & builtin fields.
 */
function applyChainLightning(battle, caster, primaryTarget, baseDamage, cfg, skillId, harmType, frame) {
  if (!battle || !caster || !primaryTarget || !cfg) return 0;
  const maxChains = clamp(
    Math.round(safeNum(cfg.maxBounces || cfg.maxChains || cfg.bounces || cfg.maxTargets, 3)),
    1,
    5
  );
  const jumpRange = clamp(safeNum(cfg.bounceRadius || cfg.jumpRange || cfg.range, 240), 140, 380);
  const decay = clamp(safeNum(cfg.decayRatio || cfg.decay, 0.78), 0.45, 0.95);
  const initRatio = cfg.damageRatio !== undefined ? clamp(safeNum(cfg.damageRatio, decay), 0.35, 1.2) : decay;
  const visited = new Set([primaryTarget.id]);
  let cur = primaryTarget;
  let curDmg = Math.max(25, Math.round(baseDamage * initRatio));
  let bounces = 0;

  for (let i = 0; i < maxChains; i++) {
    const candidates = findTargetsInArea(battle, caster, cur.x, cur.y, jumpRange, false).filter(
      (v) => !v.dead && !visited.has(v.id) && !v.isStaticNpc
    );
    if (candidates.length === 0) break;
    candidates.sort((a, b) => Math.hypot(a.x - cur.x, a.y - cur.y) - Math.hypot(b.x - cur.x, b.y - cur.y));
    const next = candidates[0];
    visited.add(next.id);
    bounces++;

    if (frame && Array.isArray(frame.skillVec)) {
      frame.skillVec.push({
        m_nCasterId: caster.id,
        m_nTargetId: next.id,
        m_nSkillId: Number(skillId) || 1,
        m_StartX: safeInt16(cur.x),
        m_StartY: safeInt16(cur.y),
        m_x: safeInt16(next.x),
        m_y: safeInt16(next.y),
        m_isReady: 0,
        m_nCount: 1,
      });
    }

    battle.applyDamage(caster, next, curDmg, {
      skillId,
      harmType: harmType || 2,
      canCrit: false,
      frame,
    });
    cur = next;
    curDmg = Math.max(20, Math.round(curDmg * decay));
  }
  return bounces;
}

/**
 * Determine whether a tank authentically uses an MP/Energy bar (matching client_godot/battle/mp_use.gd & #56).
 */
function tankUsesMpBar(gameData, tankId, rawStats) {
  if (rawStats && rawStats.usesMp !== undefined) return Boolean(rawStats.usesMp);
  // Authoritative XML iMp from server/data/tanks.json (#58: 0 for all 67 cooldown-only tanks, >0 for all 26 MP/rage tanks)
  if (rawStats && rawStats.maxMp !== undefined) return Number(rawStats.maxMp) > 0;
  return false;
}

/**
 * Compute authoritative base stats for a tank from server/game_data.js
 * (using Phase 4 computeTankBattleStats when available for Crystals, Talents, Skins, Guild Skills & Helper)
 * plus battle-level scaling & authentic MP bar rules.
 */
function computeBaseStats(gameData, tankId, tankLevel = 5, stthLevel = 0, battleLevel = 1, progression = null, tankInst = null) {
  let raw = null;
  if (gameData && typeof gameData.computeTankBattleStats === 'function') {
    try {
      const inst = tankInst && typeof tankInst === 'object'
        ? { m_tpltId: tankId, m_level: tankLevel, m_stthLevel: stthLevel, ...tankInst }
        : { m_tpltId: tankId, m_level: tankLevel, m_stthLevel: stthLevel };
      raw = gameData.computeTankBattleStats(inst, progression || {});
      if (raw && progression && typeof progression === 'object') {
        progression.stats = raw;
      }
    } catch (_) {
      raw = null;
    }
  }
  if (!raw && gameData && typeof gameData.getTankStats === 'function') {
    try {
      raw = gameData.getTankStats(tankId, tankLevel, stthLevel);
    } catch (_) {
      raw = null;
    }
  }

  let levelHpMult = 1 + Math.max(0, battleLevel - 1) * 0.07;
  let levelAtkMult = 1 + Math.max(0, battleLevel - 1) * 0.07;
  let battleLvCdr = Math.min(0.5, Math.max(0, battleLevel - 1) * 0.01);

  if (gameData && typeof gameData.getBattleExpTable === 'function') {
    try {
      const table = gameData.getBattleExpTable(1);
      const row = Array.isArray(table)
        ? table.find((r) => Number(r.level || r.nLevel) === battleLevel)
        : table && table[String(battleLevel)];
      if (row) {
        if (Number.isFinite(Number(row.maxHpAddRate))) levelHpMult = 1 + Number(row.maxHpAddRate);
        if (Number.isFinite(Number(row.atkAddRate))) levelAtkMult = 1 + Number(row.atkAddRate);
        const cdrRaw = row.coolTimeReduceRate !== undefined ? row.coolTimeReduceRate : row.skillCoolTimeReduceRate;
        if (Number.isFinite(Number(cdrRaw))) {
          battleLvCdr = clamp(Number(cdrRaw), 0, 0.5);
        }
      }
    } catch (_) {}
  }

  const baseMaxHp = Math.max(600, Math.round((raw && (raw.maxHp || raw.hp)) || 1800));
  const usesMp = tankUsesMpBar(gameData, tankId, raw);
  const baseMaxMp = usesMp ? Math.max(100, Math.round((raw && (raw.maxMp || raw.mp)) || 100)) : 0;
  const baseAtk = Math.max(60, Math.round((raw && raw.attack) || 180));
  const baseEgAtk = Math.max(40, Math.round((raw && raw.egAttack) || 120));
  const baseArmor = Math.max(0, Math.round((raw && raw.armor) || 90));
  const baseEgArmor = Math.max(0, Math.round((raw && raw.egArmor) || 80));
  const baseCentesis = Math.max(0, Math.round((raw && raw.centesis) || 15));
  const baseEgCentesis = Math.max(0, Math.round((raw && raw.egCentesis) || 15));
  const baseSpeed = clamp(Math.round((raw && raw.speed) || 180), 120, 340);
  const baseFireMs = clamp(Math.round((raw && raw.fireIntervalMs) || 550), 200, 1400);
  const baseFireRange = clamp(Math.round((raw && raw.fireRange) || 480), 260, 760);
  const isEnergy = Boolean(raw && raw.isEnergy);

  let mpRecoverPerSec = 0;
  if (usesMp) {
    const mpRecInterv = Math.max(250, Number((raw && raw.mpRecInterv) || 1000));
    const mpRecAmt = raw && raw.mpRecover !== undefined ? Number(raw.mpRecover) : 10;
    if (mpRecAmt < 0) {
      mpRecoverPerSec = clamp(Math.round((mpRecAmt * 1000) / mpRecInterv), -25, -1);
    } else if (mpRecAmt > 0) {
      mpRecoverPerSec = clamp(Math.round((mpRecAmt * 1000) / mpRecInterv), 2, 40);
    } else {
      mpRecoverPerSec = 0;
    }
  }

  const rpgCdr = clamp(Math.abs(safeNum(raw && raw.cdr, 0)), 0, 0.4);
  const skillCdRate = clamp(battleLvCdr + rpgCdr, 0, 0.5);
  const critRate = clamp(safeNum(raw && raw.critRate, 0.05), 0, 0.85);
  const critDamage = clamp(safeNum(raw && raw.critDamage, 2.0), 1.5, 3.0);
  const damageAmp = clamp(safeNum(raw && raw.damageAmp, 1.0), 0.5, 2.0);
  const damageTakenMod = clamp(safeNum(raw && raw.damageTakenMod, 1.0), 0.4, 1.5);
  const lifesteal = clamp(safeNum(raw && raw.lifesteal, 0), 0, 0.45);
  const hpRegen5s = Math.max(0, safeNum(raw && raw.hpRegen5s, 0));
  const respawnReduction = clamp(safeNum(raw && raw.respawnReduction, 0), 0, 0.5);
  const guildSkillCdr = clamp(safeNum(raw && raw.guildSkillCdr, 0), 0, 0.4);
  const skillDmgTakenMod = clamp(safeNum(raw && raw.skillDmgTakenMod, 1.0), 0.5, 1.5);
  const bulletSpeedPct = clamp(safeNum(raw && raw.bulletSpeedPct, 0), -0.3, 0.5);
  const effectDurationMod = clamp(safeNum(raw && raw.effectDurationMod, 0), -0.5, 0.5);

  return {
    maxHp: Math.round(baseMaxHp * levelHpMult),
    maxMp: baseMaxMp,
    usesMp,
    attack: Math.round(baseAtk * levelAtkMult),
    egAttack: Math.round(baseEgAtk * levelAtkMult),
    armor: baseArmor,
    egArmor: baseEgArmor,
    centesis: baseCentesis,
    egCentesis: baseEgCentesis,
    speed: baseSpeed,
    fireRate: baseFireMs,
    fireRange: baseFireRange,
    isEnergy,
    critRate,
    critDamage,
    damageAmp,
    damageTakenMod,
    lifesteal,
    skillCdRate,
    respawnReduction,
    guildSkillCdr,
    skillDmgTakenMod,
    bulletSpeedPct,
    effectDurationMod,
    hpRecover: Math.max(6, Math.round(baseMaxHp * 0.005) + Math.round(hpRegen5s / 5)),
    mpRecover: mpRecoverPerSec,
    combatPower: Math.round(safeNum(raw && raw.combatPower, 0)),
    breakdown: (raw && raw.breakdown) || null,
  };
}

/**
 * Resolve real tank skill slots:
 *   0 = Normal attack
 *   1 = E skill
 *   2 = Space Ultimate
 *   3 = Passive
 *  10 = R skill
 *   4 = Commander / Guild Active skill (Key Q — always populated for humans!)
 */
function getTankSkillSlots(gameData, tankId, externalId = 0, commanderSkillId = 0, includeDefaultQ = true, commandSkillLevel = 1) {
  const slots = {};
  let loadedFromGameData = false;
  const fillFromSk = (sk) => {
    if (!sk) return;
    if (sk.bySlot && typeof sk.bySlot === 'object' && Object.keys(sk.bySlot).length > 0) {
      loadedFromGameData = true;
      for (const [k, v] of Object.entries(sk.bySlot)) {
        const slotNum = Number(k);
        const sid = Number(v);
        if (slotNum === 3 && sid === 370101) continue; // Kurumi virtual passive ID does not exist in skills/FX
        if (Number.isFinite(slotNum) && sid > 0 && !slots[slotNum]) {
          slots[slotNum] = sid;
        }
      }
      return;
    }
    if (Array.isArray(sk.all) && sk.all.length > 0) {
      loadedFromGameData = true;
      const mapped = [
        [0, Number(sk.normal || sk.all[0] || 0)],
        [1, Number(sk.e || sk.all[1] || 0)],
        [2, Number(sk.space || sk.all[2] || 0)],
        [3, Number(sk.passive || sk.all[3] || 0)],
        [10, Number(sk.r || sk.all[4] || 0)],
      ];
      for (const [slotNum, sid] of mapped) {
        if (slotNum === 3 && sid === 370101) continue;
        if (sid > 0 && !slots[slotNum]) slots[slotNum] = sid;
      }
    }
  };

  if (gameData && typeof gameData.getTankSkills === 'function') {
    try {
      fillFromSk(gameData.getTankSkills(tankId, externalId));
      // If a skin externalId only partially overrides core slots (or omits them as 0), merge base tank skills
      if (Number(externalId) > 0 && (!slots[0] || !slots[1] || !slots[2] || !slots[3] || !slots[10])) {
        fillFromSk(gameData.getTankSkills(tankId, 0));
      }
    } catch (_) {}
  }

  // Guarantee core attack/E/Space slots (0, 1, 2); only backfill passive (3) & R (10) if gameData had no record!
  if (!slots[0] || !slots[1] || !slots[2] || (!loadedFromGameData && (!slots[3] || !slots[10]))) {
    const fx = getFxIndex();
    const list =
      (fx.preload && fx.preload.tanks && fx.preload.tanks[String(tankId)]) || DEFAULT_SKILLS;
    if (!slots[0]) slots[0] = Number(list[0] || DEFAULT_SKILLS[0]);
    if (!slots[1]) slots[1] = Number(list[1] || DEFAULT_SKILLS[1]);
    if (!slots[2]) slots[2] = Number(list[2] || DEFAULT_SKILLS[2]);
    if (!loadedFromGameData && !slots[3]) slots[3] = Number(list[3] || DEFAULT_SKILLS[3]);
    if (!loadedFromGameData && !slots[10]) slots[10] = Number(list[4] || DEFAULT_SKILLS[4]);
  }

  // Support explicit level (1..9) AND packed (groupId << 4) | level via #58 getCommanderSkill(id, level)
  let rawCmd = Number(commanderSkillId) || 0;
  const cmdLv = clamp(Math.round(safeNum(commandSkillLevel, 1)), 1, 9);
  let resolvedCmdSkill = 0;
  if (rawCmd > 0 && gameData && typeof gameData.getCommanderSkill === 'function') {
    try {
      const found = gameData.getCommanderSkill(rawCmd, cmdLv);
      if (found && found.skillId > 0) resolvedCmdSkill = Number(found.skillId);
    } catch (_) {}
  }
  if (!resolvedCmdSkill && rawCmd > 10000 && rawCmd < 100000) {
    rawCmd = rawCmd >> 4;
  }
  if (!resolvedCmdSkill && rawCmd > 0 && gameData && typeof gameData.getCommanderSkills === 'function') {
    try {
      const list = gameData.getCommanderSkills();
      if (Array.isArray(list)) {
        const found = list.find(
          (c) =>
            Number(c.id || c.comSkillId || c.nComSkillId) === rawCmd ||
            Number(c.skillId || c.nSkillTpltId) === rawCmd
        );
        if (found) resolvedCmdSkill = Number(found.skillId || found.nSkillTpltId || 0);
      }
    } catch (_) {}
  }
  if (!resolvedCmdSkill && rawCmd >= 510101 && rawCmd <= 519999) {
    resolvedCmdSkill = rawCmd;
  }
  if (!resolvedCmdSkill && includeDefaultQ) {
    if (gameData && typeof gameData.getDefaultCommanderSkill === 'function') {
      try {
        const def = gameData.getDefaultCommanderSkill();
        if (def && def.skillId > 0) resolvedCmdSkill = Number(def.skillId);
      } catch (_) {}
    }
    if (!resolvedCmdSkill) resolvedCmdSkill = 510101; // Mưa Sương default usable Q skill
  }
  if (resolvedCmdSkill > 0) {
    slots[4] = resolvedCmdSkill;
  }

  return slots;
}

// Fast metadata caches (invalidated automatically if gameData instance changes)
let _metaCacheGameData = null;
const _skillMetaCache = new Map();
const _buffMetaCache = new Map();

function _ensureMetaCache(gameData) {
  if (_metaCacheGameData !== gameData) {
    _metaCacheGameData = gameData;
    _skillMetaCache.clear();
    _buffMetaCache.clear();
  }
}

/**
 * Resolve normalized skill metadata from game_data.js (including Phase 2 enriched effectSummary)
 * with full backward-compatible fallback to EffectTemplate chains & i/index.json.
 */
function resolveSkillMeta(gameData, skillId, slot = 1) {
  _ensureMetaCache(gameData);
  const cacheKey = `${Number(skillId) || 0}:${Number(slot) || 0}`;
  const cached = _skillMetaCache.get(cacheKey);
  if (cached) {
    return {
      ...cached,
      buffIds: cached.buffIds.slice(),
      selfBuffIds: cached.selfBuffIds.slice(),
      dashBuffIds: cached.dashBuffIds.slice(),
      sceneItemIds: cached.sceneItemIds.slice(),
    };
  }
  let sk = null;
  if (gameData && typeof gameData.getSkill === 'function') {
    try {
      sk = gameData.getSkill(skillId);
    } catch (_) {}
  }

  const info = getInfoIndex();
  const hudRow = info.skills && info.skills[String(skillId)];
  const castRow = info.cast && info.cast[String(skillId)];

  const isCmdSlot = slot === 4 || slot === 13;
  const cmdInfo =
    isCmdSlot && gameData && typeof gameData.getCommanderSkill === 'function'
      ? gameData.getCommanderSkill(skillId)
      : null;

  const coolTimeMs =
    slot === 0
      ? 0
      : Math.max(
          500,
          Math.min(
            isCmdSlot ? 120000 : 60000,
            Number(
              (cmdInfo && cmdInfo.coolTimeMs) ||
                (sk && sk.coolTimeMs) ||
                (Array.isArray(hudRow) && hudRow[1]) ||
                (isCmdSlot ? 60000 : slot === 2 ? 16000 : 7000)
            )
          )
        );
  const rawMpCost = Number((sk && sk.mpCost) || (Array.isArray(hudRow) && hudRow[3]) || 0);
  const mpCost = isCmdSlot ? 0 : Math.max(0, slot === 0 ? (sk && sk.mpCost > 0 ? Number(sk.mpCost) : 0) : rawMpCost);
  const rawStackCount = Number((sk && sk.stackCount) || (Array.isArray(hudRow) && hudRow[4]) || 0);
  const stackCount = !isCmdSlot && slot !== 0 && rawStackCount > 1 ? clamp(Math.round(rawStackCount), 2, 10) : 1;
  const rawStackCd = Number((sk && sk.stackCoolTimeMs) || (Array.isArray(hudRow) && hudRow[2]) || 0);
  const stackCoolTimeMs = stackCount > 1 ? clamp(rawStackCd > 0 ? rawStackCd : 1000, 300, Math.max(1000, coolTimeMs)) : 0;
  const selectType = Number(
    sk && sk.selectType !== undefined
      ? sk.selectType
      : Array.isArray(castRow)
      ? castRow[0]
      : 1
  );
  const selectLimit = Number(
    sk && sk.selectLimit !== undefined
      ? sk.selectLimit
      : Array.isArray(castRow)
      ? castRow[1]
      : 3
  );
  const selectRange = Number(
    sk && sk.selectRange !== undefined
      ? sk.selectRange
      : Array.isArray(castRow)
      ? castRow[2]
      : 0
  );
  const range = Math.max(
    120,
    Number(
      (sk && (sk.range || sk.flyRange)) ||
        (Array.isArray(castRow) && castRow[3]) ||
        (slot === 0 ? 480 : 560)
    )
  );
  const flyRange = Math.max(120, Number((sk && sk.flyRange) || range));
  const lifeTimeMs = Number((sk && sk.lifeTimeMs) || 0);
  const rangeType = Number((sk && sk.rangeType) || (Array.isArray(castRow) && castRow[7]) || 0);
  const rangeParam = Number((sk && sk.rangeParam) || (Array.isArray(castRow) && castRow[8]) || 0);
  const summary = (sk && sk.effectSummary) || {};
  const bulletId = Number(summary.projectileBulletId || (sk && sk.bulletId) || 0);
  const effectId = Number((sk && sk.effectId) || 0);
  const count = Math.max(1, Number(summary.shotCount || (sk && sk.count) || 1));
  const volley = Math.max(1, Number(summary.volleyCount || (sk && sk.volley) || 1));
  const intervalMs = Math.max(0, Number(summary.volleyIntervalMs || (sk && sk.intervalMs) || 0));
  const useInStun = Boolean((sk && sk.useInStun) || (cmdInfo && (cmdInfo.useInStun || cmdInfo.qEffect === 'cleanse')));

  // Walk effect chain if available
  let effectChain = [];
  if (effectId > 0 && gameData && typeof gameData.getEffectChain === 'function') {
    try {
      const chain = gameData.getEffectChain(effectId);
      if (Array.isArray(chain)) effectChain = chain;
    } catch (_) {}
  } else if (effectId > 0 && gameData && typeof gameData.getEffect === 'function') {
    try {
      const first = gameData.getEffect(effectId);
      if (first) effectChain = [first];
    } catch (_) {}
  }

  let harmType = Number(summary.harmType) || 1;
  let damageScale = Number(summary.damageScale) || 0;
  let flatDamage = Number(summary.flatDamage) || 0;
  let healScale = Number(summary.healScale) || 0;
  let flatHeal = Number(summary.flatHeal) || 0;
  let aoeRadius = Number(summary.groundZoneRadius || summary.aoeRadius) || selectRange || 0;
  let isDash = Boolean(summary.isDash);
  let isBlink = Boolean(summary.isBlink);
  let dashDistance = Number(summary.dashDistance) || 0;
  let dashSpeed = Number(summary.dashSpeed) || 950;
  let isKnockback = Boolean(summary.isKnockback);
  let isPull = Boolean(summary.isPull);
  let isLink = Boolean(summary.isLink || LINK_BULLETS.has(Number(skillId)));
  let isHoming = Boolean(summary.isHoming || TRACE_BULLETS.has(Number(skillId)) || selectType === 3);
  let isPierce = Boolean(summary.isPierce);
  let isBounce = Boolean(BOUNCE_SKILLS.has(Number(skillId)));
  let isChannel = Boolean(summary.isChannel);
  const fxIndexForMeta = getFxIndex();
  const fxItemsForMeta = fxIndexForMeta.items || {};
  const validAiNpcForMeta = getValidAiNpcIds();
  const rawSummaryPropId = Number(summary.summonPropId || 0);
  const summaryPropIsPureSceneItem =
    rawSummaryPropId > 0 && Boolean(fxItemsForMeta[String(rawSummaryPropId)]) && !validAiNpcForMeta.has(rawSummaryPropId);
  let summonNpcId = Number(summary.summonNpcId || 0);
  let summonPropId = summaryPropIsPureSceneItem ? 0 : rawSummaryPropId;
  const sceneItemIds = summaryPropIsPureSceneItem ? [rawSummaryPropId] : [];
  let isSummon = Boolean(
    summonNpcId > 0 || summonPropId > 0 || (summary.isSummon && !summaryPropIsPureSceneItem)
  );
  let summonDurationMs = Number(summary.summonDurationMs || 10000);
  let isProjectile = Boolean(summary.isProjectile || bulletId > 0 || slot === 0 || isLink || isBounce);
  let isSelfBuff = Boolean(summary.isSelfBuff);
  let isCleanse = Boolean(summary.isCleanse);
  let isRecall = RECALL_SKILL_IDS.has(Number(skillId));
  let lifesteal = summary.isLifesteal ? 0.25 : 0;
  let buildingAmend = 100;
  let groundZoneDurationMs = Number(summary.groundZoneDurationMs || 0);
  let groundZoneTickMs = Number(summary.groundZoneTickMs || 0);
  const buffIds = new Set(Array.isArray(summary.buffIds) ? summary.buffIds.map(Number) : []);
  const selfBuffIds = new Set();
  const dashBuffIds = new Set();

  for (const eff of effectChain) {
    const et = Number(eff.effectType || eff.iEffect || 0);
    if (eff.harmType) harmType = Number(eff.harmType);
    if (eff.buildingAmend !== undefined && Number(eff.buildingAmend) >= 0) {
      buildingAmend = Math.min(buildingAmend, Number(eff.buildingAmend));
    }
    if (eff.range1 && Number(eff.range1) > aoeRadius && Number(eff.range1) <= 600) {
      aoeRadius = Number(eff.range1);
    }
    if (et === 1 || et === 2 || et === 3 || et === 4 || et === 6 || et === 19) {
      const addVal = Number(eff.addVal || eff.fAddVal || 0);
      const val = Number(eff.val || eff.fEffectVal || 0);
      if (addVal > 0) damageScale = Math.max(damageScale, addVal);
      if (val > 5 && val < 50000) flatDamage = Math.max(flatDamage, val);
      if (et === 19) lifesteal = Math.max(lifesteal, 0.25);
    } else if (et === 11) {
      const addValB = Number(eff.addValB || eff.fAddValB || 0);
      const val = Number(eff.val || eff.fEffectVal || 0);
      if (addValB > 0) healScale = Math.max(healScale, addValB);
      if (val > 0 && val < 50000) flatHeal = Math.max(flatHeal, val);
    } else if (et === 12) {
      const bid = Number(eff.val || eff.fEffectVal || 0);
      if (bid > 0) buffIds.add(bid);
    } else if (et === 76) {
      // Authentic XML Self-Buff effect (used by 61+ active tank skills incl. Phoenix Space 334304!)
      const bid = Number(eff.val || eff.fEffectVal || 0);
      if (bid > 0) {
        buffIds.add(bid);
        selfBuffIds.add(bid);
      }
    } else if (et === 77) {
      // Authentic XML Dash + Trail/Wings Buff effect (used by 26+ dash skills incl. Phoenix E 334210!)
      isDash = true;
      const spd = Number(eff.val || 0);
      const distVal = Number(eff.valB || 0);
      const dashBid = Number(eff.valE || 0);
      if (spd > 300) dashSpeed = Math.max(dashSpeed, spd);
      if (distVal > 40) dashDistance = Math.max(dashDistance, distVal);
      if (dashBid > 0) {
        buffIds.add(dashBid);
        dashBuffIds.add(dashBid);
      }
    } else if (et === 13) {
      isCleanse = true;
    } else if (et === 16) {
      // XML et===16 on tank skills is phase/untargetable jump, NOT Town Portal recall!
      if (RECALL_SKILL_IDS.has(Number(skillId))) {
        isRecall = true;
      }
    } else if (et === 18) {
      isDash = true;
      if (Number(eff.val) > 40) dashDistance = Math.max(dashDistance, Number(eff.val));
    } else if (et === 20) {
      isDash = true;
      isBlink = true;
    } else if (et === 21) {
      isKnockback = true;
    } else if (et === 29) {
      isPull = true;
    } else if (et === 51 || et === 53 || et === 55) {
      isSummon = true;
      const nid = Number(eff.val || 0);
      if (nid > 0 && !summonNpcId) summonNpcId = nid;
    } else if (et === 52) {
      const pid = Number(eff.val || 0);
      if (pid > 0) {
        const prop = gameData && typeof gameData.getProp === 'function' ? gameData.getProp(pid) : null;
        if (fxItemsForMeta[String(pid)] && !validAiNpcForMeta.has(pid)) {
          if (!sceneItemIds.includes(pid)) sceneItemIds.push(pid);
          if (prop && prop.lifeTimeMs > 0) {
            groundZoneDurationMs = Math.max(groundZoneDurationMs, clamp(prop.lifeTimeMs, 1500, 15000));
            summonDurationMs = Math.max(summonDurationMs, clamp(prop.lifeTimeMs, 2000, 20000));
          }
          if (prop && prop.selectRange > aoeRadius) aoeRadius = prop.selectRange;
        } else if (!summonPropId && prop && (prop.type === 2 || prop.type === 3 || prop.selectRange > 0)) {
          isSummon = true;
          summonPropId = pid;
          if (prop.lifeTimeMs > 0) summonDurationMs = clamp(prop.lifeTimeMs, 2000, 20000);
          if (prop.selectRange > aoeRadius) aoeRadius = prop.selectRange;
        }
      }
    }
  }

  // Prevent generic cannon bullet 1 on active skills without custom bullet exhibit or XML bulletId
  if (slot !== 0 && isProjectile && !bulletId && !isLink && !isBounce && !hasCustomBulletExhibit(skillId)) {
    isProjectile = false;
  }

  // Dương Tiễn E (361201): Roaring Sky Dog summon + non-zero damage fallback
  if (Number(skillId) === 361201) {
    isSummon = true;
    if (!summonNpcId) summonNpcId = resolveRenderableSummonNpcId(20010, 361201, 10000086, false);
    if (damageScale <= 0 && flatDamage <= 0) damageScale = 1.35;
  }

  // Reasonable playable defaults when XML delegates to custom math scripts (incl. et=77 dashes!)
  if (slot === 0) {
    if (damageScale <= 0) damageScale = 1.0;
  } else if (
    damageScale <= 0 &&
    flatDamage <= 0 &&
    healScale <= 0 &&
    flatHeal <= 0 &&
    !isRecall &&
    ((isDash && !isSelfBuff) || (!isCleanse && !isSummon && buffIds.size === 0 && selfBuffIds.size === 0))
  ) {
    damageScale = slot === 2 ? 2.2 : slot === 10 ? 1.65 : isDash ? 1.38 : 1.5;
  }

  if (damageScale > 5.0) damageScale = 5.0;
  if (flatDamage > 2000) flatDamage = 2000;

  let bulletSpeed = slot === 0 ? 780 : 880;
  if (bulletId > 0 && gameData && typeof gameData.getBullet === 'function') {
    try {
      const b = gameData.getBullet(bulletId);
      if (b && Number(b.speed) > 100) bulletSpeed = Number(b.speed);
    } catch (_) {}
  }
  if (lifeTimeMs >= 150 && lifeTimeMs <= 3000 && flyRange >= 120) {
    bulletSpeed = clamp(Math.round((flyRange * 1000) / lifeTimeMs), 360, 1400);
  }

  if (
    SELF_SELECT_TYPES.has(selectType) &&
    !isDash &&
    !isProjectile &&
    !isSummon &&
    damageScale <= 0 &&
    flatDamage <= 0
  ) {
    isSelfBuff = true;
  }

  const baseMeta = {
    id: Number(skillId),
    name: (sk && sk.name) || `Kỹ năng ${skillId}`,
    slot,
    coolTimeMs,
    stackCount,
    stackCoolTimeMs,
    mpCost,
    selectType,
    selectLimit,
    selectRange,
    range,
    flyRange,
    rangeType,
    rangeParam,
    bulletId,
    bulletSpeed,
    count: clamp(count, 1, 7),
    volley: clamp(volley, 1, 5),
    intervalMs,
    useInStun,
    harmType,
    damageScale,
    flatDamage,
    healScale,
    flatHeal,
    aoeRadius: clamp(aoeRadius, 0, 360),
    isDash,
    isBlink,
    dashDistance: dashDistance > 0 ? clamp(dashDistance, 80, 560) : Math.min(range, 460),
    dashSpeed: clamp(dashSpeed, 450, 1800),
    isKnockback,
    isPull,
    isLink,
    isHoming,
    isPierce,
    isBounce,
    isChannel,
    isSummon,
    summonNpcId,
    summonPropId,
    summonDurationMs: clamp(summonDurationMs || 10000, 2500, 25000),
    groundZoneDurationMs,
    groundZoneTickMs,
    isProjectile,
    isSelfBuff,
    isCleanse,
    isRecall,
    lifesteal,
    buildingAmend,
    buffIds: Array.from(buffIds),
    selfBuffIds: Array.from(selfBuffIds),
    dashBuffIds: Array.from(dashBuffIds),
    sceneItemIds,
    effectChain,
  };
  _skillMetaCache.set(cacheKey, baseMeta);
  return {
    ...baseMeta,
    buffIds: baseMeta.buffIds.slice(),
    selfBuffIds: baseMeta.selfBuffIds.slice(),
    dashBuffIds: baseMeta.dashBuffIds.slice(),
    sceneItemIds: baseMeta.sceneItemIds.slice(),
  };
}

/**
 * Pick a bullet template ID that the Godot client's asset_pack knows how to render.
 */
function pickRenderableBulletTemplate(skillId, fallbackSkillId) {
  const known = getKnownSkillIds();
  if (known.size === 0) return Number(skillId) || Number(fallbackSkillId) || 1;
  if (known.has(Number(skillId))) return Number(skillId);
  if (fallbackSkillId && known.has(Number(fallbackSkillId))) return Number(fallbackSkillId);
  return 1;
}

/**
 * Resolve buff template metadata.
 */
function resolveBuffMeta(gameData, buffId) {
  _ensureMetaCache(gameData);
  const id = Number(buffId);
  const cached = _buffMetaCache.get(id);
  if (cached) return cached;
  syncStatusConstants(gameData);
  let b = null;
  if (gameData && typeof gameData.getBuff === 'function') {
    try {
      b = gameData.getBuff(buffId);
    } catch (_) {}
  }
  const stillSet = getStillBuffSet();
  const effectType = Number((b && b.effectType) || 0);
  const typeParam = Number((b && b.typeParam) || 0);
  const valType = Number((b && b.valType) || 2);
  let valA = Number((b && b.valA) || 0);
  const valB = Number((b && b.valB) || 0);
  const fixParam = Number((b && b.fixParam) || 0);
  const useNum = Number((b && b.useNum) || 0);
  const rawBan = b && b.banBits !== undefined ? Number(b.banBits) : -1;
  const banBits = rawBan >= 0 ? rawBan : (effectType === 66 && valB > 0 ? Number(valB) : -1);
  let persistTimeMs = Number((b && b.persistTimeMs) || 3500);
  if (id === 352201) persistTimeMs = 401;
  else if (persistTimeMs === 0) persistTimeMs = 3500;
  const maxStack = Math.max(1, Number((b && b.stackCount) || 1));
  let category = (b && b.category) || 'other';
  const rawAspect = b && b.aspect !== undefined ? Number(b.aspect) : 0;

  const isCosmeticHalo = id >= 15001 && id <= 15008;

  if (BUFF_STEALTH_SET.has(id)) category = 'stealth';
  else if (BUFF_RADAR_SET.has(id) || effectType === 32) category = 'radar';
  else if (BUFF_DISAPPEAR_SET.has(id)) category = 'disappear';
  else if (BUFF_REVERSAL_SET.has(id)) category = 'reversal';
  else if (id === TORNADO_LIFT_ID) category = 'tornado_lift';
  else if (TORNADO_GUARD_SET.has(id)) category = 'tornado_guard';
  else if (isCosmeticHalo) { category = 'other'; }
  else if (id === 10300062 || id === 10301022) category = 'hazard_mark';
  else if (id === 10) { category = 'hot'; if (!valA) valA = 0.04; }
  else if (id === 10400193) { category = 'slow'; if (!valA) valA = -0.3; }
  else if (id === 10301004) category = 'stun';
  else if (effectType === 36) category = 'root';
  else if (stillSet.has(id) || effectType === 30) category = 'stun';
  else if (effectType === 35 || effectType === 66) category = 'silence';
  else if (effectType === 21) category = useNum > 0 ? 'shield' : 'invuln';
  else if (effectType === 22 || effectType === 28) category = 'shield';
  else if (effectType === 23) category = 'pierce_shield';
  else if (effectType === 60) category = rawAspect < 0 ? 'dot' : 'periodic_skill';
  else if (effectType === 27) {
    if ((id >= 510601 && id <= 510609) || valA < 0 || fixParam < 0) {
      category = 'dot';
    } else if (valA > 0 || fixParam > 0) {
      category = 'hot';
    } else if (rawAspect < 0) {
      category = 'dot';
    } else {
      category = 'other';
    }
  } else if (effectType === 29) category = category === 'hot' ? 'hot' : (valA < 0 ? 'dmg_vuln' : 'dmg_reduce');
  else if (effectType === 38) category = category === 'reveal' ? 'radar' : 'periodic_skill';
  else if (effectType === 33) category = 'speed';
  else if (effectType === 46) category = 'invuln';
  else if (effectType === 54) category = 'cc_immune';
  else if (effectType === 82) category = 'mp_regen';
  else if (NO_COLLIDE_SET.has(id)) category = 'no_collide';
  else if (effectType === 201 && typeParam === 11) {
    category = valA < 0 ? 'slow' : 'speed';
  }

  let aspect = rawAspect;
  if (effectType === 201 && valType === 3 && (typeParam === 1 || typeParam === 2) && valA === 0 && fixParam < 0) {
    valA = fixParam;
    aspect = -1;
  }
  if (isCosmeticHalo) {
    aspect = 1;
  } else if (['dot', 'reversal', 'tornado_lift', 'hazard_mark', 'dmg_vuln'].includes(category)) {
    aspect = -1;
  } else if (['slow', 'stun', 'root', 'silence'].includes(category) && rawAspect <= 0) {
    aspect = -1;
  } else if (
    aspect === 0 &&
    ['speed', 'shield', 'pierce_shield', 'stealth', 'hot', 'invuln', 'unstoppable', 'cc_immune', 'radar', 'reveal', 'dmg_reduce', 'mp_regen', 'no_collide', 'tornado_guard'].includes(category)
  ) {
    aspect = 1;
  }

  const out = {
    id,
    name: (b && b.name) || `Hiệu ứng ${id}`,
    aspect,
    effectType,
    typeParam,
    valType,
    valA,
    valB,
    fixParam,
    useNum,
    banBits,
    persistTimeMs: isCosmeticHalo ? -1 : persistTimeMs,
    maxStack,
    deadExist: Boolean((b && b.deadExist) || isCosmeticHalo),
    isCosmeticHalo,
    category,
  };
  _buffMetaCache.set(id, out);
  return out;
}

/**
 * Recompute effective speed, fireRate, attack, armor, CC flags on an actor from baseStats + buffs.
 */
function recomputeEffectiveStats(actor) {
  const base = actor.baseStats || {
    maxHp: actor.maxHp || 1500,
    maxMp: actor.maxMp || 100,
    attack: actor.attack !== undefined ? actor.attack : (actor.effectiveAttack || 160),
    egAttack: actor.egAttack !== undefined ? actor.egAttack : (actor.effectiveEgAttack || 120),
    armor: actor.armor !== undefined ? actor.armor : (actor.effectiveArmor !== undefined ? actor.effectiveArmor : 80),
    egArmor: actor.egArmor !== undefined ? actor.egArmor : (actor.effectiveEgArmor !== undefined ? actor.effectiveEgArmor : 80),
    centesis: actor.centesis || 15,
    egCentesis: actor.egCentesis || 15,
    speed: actor.baseSpeed !== undefined ? actor.baseSpeed : (actor.speed !== undefined ? actor.speed : 180),
    fireRate: actor.fireRate || 550,
    fireRange: actor.fireRange || 480,
    critRate: 0.05,
    skillCdRate: 0,
    hpRecover: 8,
    mpRecover: 10,
  };

  let speedBonusPct = 0;
  let maxSlowPct = 0;
  let speedFlatPos = 0;
  let speedFlatNeg = 0;
  let speedWeakenMult = 1.0;
  let maxHpMult = 1.0;
  let maxHpFlat = 0;
  let atkMult = 1.0;
  let atkWeakenMult = 1.0;
  let atkFlat = actor.wbEnergyBonus || 0;
  let egAtkMult = 1.0;
  let egAtkWeakenMult = 1.0;
  let egAtkFlat = actor.wbEnergyBonus || 0;
  let armorMult = 1.0;
  let armorWeakenMult = 1.0;
  let armorFlat = 0;
  let egArmorMult = 1.0;
  let egArmorWeakenMult = 1.0;
  let egArmorFlat = 0;
  let penFlat = 0;
  let egPenFlat = 0;
  let pctPen = 0;
  let fireRateBonus = 0;
  let fireRateWeakenMult = 1.0;
  let cdrAdd = 0;
  let critAdd = 0;
  let dmgReduction = 0;
  let vulnAdd = 0;
  let outgoingDmgMod = 1.0;
  let incomingDmgMod = 1.0;
  let healReceivedMod = 1.0;
  let ccDurationMod = 1.0;
  let lifestealBonus = 0;
  let stunned = false;
  let rooted = false;
  let silenced = false;
  let banBits = 0;
  let stealthed = false;
  let disappeared = false;
  let reversed = false;
  let noCollide = false;
  let oneWay = false;
  let tornadoGuard = false;
  let lifted = false;
  let invulnerable = Boolean(actor.godMode);
  let unstoppable = Boolean(actor.godMode);
  let hasRadar = false;
  let slowImmune = false;

  if (actor.buffs instanceof Map) {
    for (const inst of actor.buffs.values()) {
      const m = inst.meta;
      if (m && m.isCosmeticHalo) continue;
      const bid = Number(inst.buffId || (m && m.id) || 0);
      if (ONE_WAY_NO_COLLIDE_SET.has(bid)) oneWay = true;
      else if (NO_COLLIDE_SET.has(bid)) noCollide = true;
      if (BUFF_REVERSAL_SET.has(bid)) reversed = true;
      if (TORNADO_GUARD_SET.has(bid)) tornadoGuard = true;
      if (bid === TORNADO_LIFT_ID) { lifted = true; stunned = true; }
      const stacks = inst.stackCount || 1;
      const vA = m.valA || 0;
      const isWeakenMul = m.valType === 4;
      const mulFactor = isWeakenMul ? clamp(1 + vA * stacks, 0.1, 3.0) : 1.0;
      const pct = m.valType === 2 ? vA * stacks : 0;
      const flat = m.valType === 1 ? vA * stacks : 0;

      // Authoritative BangBang rule (battle_runtime.py:709-736):
      // effectType === 201 ALWAYS routes strictly by typeParam (never shadowed by category!).
      if (m.effectType === 201 && m.typeParam > 0) {
        switch (m.typeParam) {
          case 1:
            if (isWeakenMul) { atkWeakenMult *= mulFactor; egAtkWeakenMult *= mulFactor; }
            else { atkMult += pct; egAtkMult += pct; atkFlat += flat; egAtkFlat += flat; }
            break;
          case 2:
            if (isWeakenMul) { armorWeakenMult *= mulFactor; egArmorWeakenMult *= mulFactor; }
            else { armorMult += pct; egArmorMult += pct; armorFlat += flat; egArmorFlat += flat; }
            break;
          case 3:
            penFlat += flat; egPenFlat += flat;
            break;
          case 4:
            if (isWeakenMul) atkWeakenMult *= mulFactor;
            else { atkMult += pct; atkFlat += flat; }
            break;
          case 5:
            if (isWeakenMul) egAtkWeakenMult *= mulFactor;
            else { egAtkMult += pct; egAtkFlat += flat; }
            break;
          case 6:
            if (isWeakenMul) armorWeakenMult *= mulFactor;
            else { armorMult += pct; armorFlat += flat; }
            break;
          case 7:
            if (isWeakenMul) egArmorWeakenMult *= mulFactor;
            else { egArmorMult += pct; egArmorFlat += flat; }
            break;
          case 8:
            penFlat += flat;
            break;
          case 9:
            egPenFlat += flat;
            break;
          case 10:
            if (isWeakenMul) fireRateWeakenMult *= mulFactor;
            else fireRateBonus += pct;
            break;
          case 11:
            if (isWeakenMul) {
              if (vA < 0) speedWeakenMult *= mulFactor;
              else speedBonusPct += vA * stacks;
            } else if (pct < 0) {
              maxSlowPct = Math.max(maxSlowPct, Math.min(0.75, Math.abs(pct)));
            } else if (pct > 0) {
              speedBonusPct += pct;
            } else if (flat < 0) {
              speedFlatNeg = Math.min(speedFlatNeg, flat);
            } else if (flat > 0) {
              speedFlatPos += flat;
            }
            break;
          case 12:
            maxHpMult += pct; maxHpFlat += flat;
            break;
          case 16:
            cdrAdd += Math.abs(pct);
            break;
          case 17:
            if (vA !== 0) outgoingDmgMod *= isWeakenMul ? mulFactor : clamp(1 + pct, 0.25, 2.0);
            break;
          case 18:
            if (vA !== 0) outgoingDmgMod *= clamp(1 + (isWeakenMul ? vA * stacks : pct), 0.5, 2.0);
            break;
          case 19:
            if (vA < 0) dmgReduction += Math.abs(isWeakenMul ? vA * stacks : pct);
            else if (vA > 0) vulnAdd += isWeakenMul ? vA * stacks : pct;
            break;
          case 20:
            dmgReduction += isWeakenMul ? -(vA * stacks) : -pct;
            break;
          case 21:
            healReceivedMod += isWeakenMul ? vA * stacks : pct;
            break;
          case 23:
            if (vA < 0) speedWeakenMult *= clamp(1 + Math.max(-0.5, vA * stacks), 0.35, 1.0);
            else if (pct > 0) healReceivedMod -= pct;
            break;
          case 24:
            ccDurationMod += isWeakenMul ? vA * stacks : pct;
            break;
          case 27:
            critAdd += pct || (isWeakenMul ? vA * stacks : 0.25);
            break;
          case 29:
            lifestealBonus += isWeakenMul ? vA * stacks : pct;
            break;
          case 34:
            pctPen += isWeakenMul ? vA * stacks : pct;
            break;
          case 37:
            if (vA < 0) fireRateWeakenMult *= clamp(1 + Math.max(-0.5, vA * stacks), 0.35, 1.0);
            break;
          default:
            break;
        }
        continue;
      }

      // Authentic et=1 (outgoing damage mod) & et=2 (incoming damage mark) buffs
      if (m.effectType === 1 && vA !== 0) {
        outgoingDmgMod *= clamp(1 + vA * stacks, 0.25, 2.0);
        continue;
      }
      if (m.effectType === 2 && vA !== 0) {
        incomingDmgMod *= clamp(1 + vA * stacks, 0.4, 2.0);
        continue;
      }

      switch (m.category) {
        case 'speed':
          if (Math.abs(pct) > 0) speedBonusPct += Math.abs(pct);
          else if (flat > 0) speedFlatPos += flat;
          else if (m.effectType !== 33) speedBonusPct += 0.3;
          if (m.effectType === 33) slowImmune = true;
          break;
        case 'slow':
          if (isWeakenMul && vA < 0) speedWeakenMult *= mulFactor;
          else if (Math.abs(pct) > 0) maxSlowPct = Math.max(maxSlowPct, Math.min(0.75, Math.abs(pct)));
          else if (flat < 0) speedFlatNeg = Math.min(speedFlatNeg, flat);
          else maxSlowPct = Math.max(maxSlowPct, 0.35);
          break;
        case 'stun':
          stunned = true;
          break;
        case 'root':
          rooted = true;
          break;
        case 'silence':
          if (m.effectType === 66) {
            if (m.banBits > 0) banBits |= m.banBits;
            else if (m.banBits < 0) silenced = true;
          } else {
            silenced = true;
          }
          break;
        case 'stealth':
          stealthed = true;
          break;
        case 'disappear':
          disappeared = true;
          break;
        case 'reversal':
          reversed = true;
          break;
        case 'tornado_lift':
          lifted = true;
          stunned = true;
          break;
        case 'tornado_guard':
          tornadoGuard = true;
          break;
        case 'no_collide':
          noCollide = true;
          break;
        case 'radar':
        case 'reveal':
          hasRadar = true;
          break;
        case 'invuln':
          invulnerable = true;
          break;
        case 'unstoppable':
        case 'cc_immune':
          unstoppable = true;
          slowImmune = true;
          break;
        case 'dmg_vuln':
          vulnAdd += clamp(Math.abs(vA) * stacks || 0.15, 0, 1.0);
          break;
        case 'dmg_reduce':
          if (vA < 0) {
            vulnAdd += clamp(Math.abs(vA) * stacks, 0, 1.0);
          } else {
            dmgReduction = Math.max(dmgReduction, clamp(vA || 0.35, 0, 0.75));
          }
          break;
        case 'atk':
          if (isWeakenMul) {
            atkWeakenMult *= mulFactor;
            egAtkWeakenMult *= mulFactor;
          } else if (pct !== 0 || flat !== 0) {
            atkMult += pct;
            egAtkMult += pct;
            atkFlat += flat;
            egAtkFlat += flat;
          } else if (m.aspect >= 0) {
            atkMult += 0.2;
            egAtkMult += 0.2;
          }
          break;
        case 'armor':
          if (isWeakenMul) {
            armorWeakenMult *= mulFactor;
            egArmorWeakenMult *= mulFactor;
          } else if (pct !== 0 || flat !== 0) {
            armorMult += pct;
            egArmorMult += pct;
            armorFlat += flat;
            egArmorFlat += flat;
          } else if (m.aspect >= 0) {
            armorMult += 0.2;
            egArmorMult += 0.2;
          }
          break;
        default:
          break;
      }
    }
  }

  // Post-loop immunity resolution (order-independent!)
  if (unstoppable) {
    stunned = false;
    rooted = false;
    silenced = false;
    reversed = false;
    lifted = false;
    banBits = 0;
  }
  const effectiveSlowPct = slowImmune || unstoppable ? 0 : maxSlowPct;
  const effectiveSpeedFlat = speedFlatPos + (slowImmune || unstoppable ? 0 : speedFlatNeg);
  const effectiveSpeedWeaken = slowImmune || unstoppable ? 1.0 : speedWeakenMult;
  const speedMult = Math.max(0.25, (1.0 + speedBonusPct - effectiveSlowPct) * effectiveSpeedWeaken);
  const fireRateFactor = clamp((1.0 + fireRateBonus) * fireRateWeakenMult, 0.25, 3.0);

  const prevSpeed = actor.speed;
  const prevFireRate = actor.fireRate;
  const prevMaxHp = actor.maxHp;

  actor.maxHp = Math.max(200, Math.round(base.maxHp * clamp(maxHpMult, 0.5, 2.5) + maxHpFlat));
  actor.maxMp = base.maxMp;
  actor.speed = stunned || rooted ? 0 : clamp(Math.round(base.speed * clamp(speedMult, 0.25, 2.2) + effectiveSpeedFlat), 60, 420);
  actor.fireRate = clamp(Math.round(base.fireRate / fireRateFactor), 180, 2200);
  actor.effectiveAttack = Math.max(20, Math.round((base.attack * clamp(atkMult, 0.3, 3.0) + atkFlat) * atkWeakenMult));
  actor.effectiveEgAttack = Math.max(20, Math.round((base.egAttack * clamp(egAtkMult, 0.3, 3.0) + egAtkFlat) * egAtkWeakenMult));
  actor.effectiveArmor = Math.max(0, Math.round((base.armor * clamp(armorMult, 0.2, 3.0) + armorFlat) * armorWeakenMult));
  actor.effectiveEgArmor = Math.max(0, Math.round((base.egArmor * clamp(egArmorMult, 0.2, 3.0) + egArmorFlat) * egArmorWeakenMult));
  actor.centesis = Math.max(0, Math.round(base.centesis + penFlat));
  actor.egCentesis = Math.max(0, Math.round(base.egCentesis + egPenFlat));
  actor.pctPen = clamp(pctPen, 0, 0.75);
  actor.fireRange = base.fireRange;
  actor.critRate = clamp(base.critRate + critAdd, 0, 0.95);
  actor.critDamage = clamp(safeNum(base.critDamage, 2.0), 1.5, 3.0);
  actor.damageAmp = clamp(safeNum(base.damageAmp, 1.0), 0.5, 2.0);
  actor.outgoingDmgMod = clamp(outgoingDmgMod, 0.25, 2.0);
  actor.damageTakenMod = clamp(safeNum(base.damageTakenMod, 1.0) * incomingDmgMod * (1 + vulnAdd), 0.4, 2.2);
  actor.skillDmgTakenMod = clamp(safeNum(base.skillDmgTakenMod, 1.0), 0.5, 1.5);
  actor.healReceivedMod = clamp(healReceivedMod, 0, 2.0);
  actor.ccDurationMod = clamp(ccDurationMod - Math.abs(safeNum(base.effectDurationMod, 0)), 0.25, 1.5);
  actor.respawnReduction = clamp(safeNum(base.respawnReduction, 0), 0, 0.5);
  actor.guildSkillCdr = clamp(safeNum(base.guildSkillCdr, 0), 0, 0.4);
  actor.bulletSpeedPct = clamp(safeNum(base.bulletSpeedPct, 0), -0.3, 0.5);
  actor.baseLifesteal = clamp(safeNum(base.lifesteal, 0) + lifestealBonus, 0, 0.55);
  actor.dmgReduction = clamp(dmgReduction, -0.5, 0.8);
  actor.skillCdRate = clamp((base.skillCdRate || 0) + cdrAdd, 0, 0.5);
  actor.stunned = stunned;
  actor.rooted = rooted;
  actor.silenced = silenced;
  actor.banBits = banBits;
  actor.stealthed = stealthed;
  actor.disappeared = disappeared;
  actor.reversed = reversed;
  actor.noCollide = noCollide;
  actor.oneWay = oneWay;
  actor.tornadoGuard = tornadoGuard;
  actor.lifted = lifted;
  actor.invulnerable = invulnerable;
  actor.unstoppable = unstoppable;
  actor.hasRadar = hasRadar;

  return {
    speedChanged: actor.speed !== prevSpeed,
    fireRateChanged: actor.fireRate !== prevFireRate,
    maxHpChanged: actor.maxHp !== prevMaxHp,
  };
}

/**
 * Cancel any active channeled skill on actor and emit 1583 NotifySkillStop.
 */
function cancelChannel(battle, actor) {
  if (!actor || !actor.activeChannel) return false;
  const ch = actor.activeChannel;
  actor.activeChannel = null;
  if (Array.isArray(battle.activeZones)) {
    for (let i = battle.activeZones.length - 1; i >= 0; i--) {
      if (battle.activeZones[i].casterId === actor.id && battle.activeZones[i].skillId === ch.skillId) {
        battle.activeZones.splice(i, 1);
      }
    }
  }
  if (Array.isArray(battle.pendingShots)) {
    for (let i = battle.pendingShots.length - 1; i >= 0; i--) {
      if (battle.pendingShots[i].casterId === actor.id) {
        battle.pendingShots.splice(i, 1);
      }
    }
  }
  battle.broadcast('TankMessage.NotifySkillStop', {
    m_nCasterId: actor.id,
    m_nSkillId: ch.skillId,
  });
  return true;
}

/**
 * Swap a skill slot temporarily to a stage-2 recast skill via 1579 NotifyChangeSlotSkill.
 */
function triggerSlotSwap(battle, caster, slot, origSkillId, recastSkillId, windowMs = 4500, cdMs = 8000, extra = {}) {
  if (!caster || !recastSkillId || slot === 0) return false;
  if (!(caster.slotSwaps instanceof Map)) caster.slotSwaps = new Map();
  const now = Date.now();
  const lockMs = clamp(safeNum(extra.recastLockMs, 200), 150, 5000);
  caster.slotSwaps.set(slot, {
    slot,
    origSkillId: Number(origSkillId),
    recastSkillId: Number(recastSkillId),
    expireAt: now + (extra.kind === 'wb_beam' ? clamp(windowMs, 5000, 180000) : clamp(windowMs, 1500, 10000)),
    cdMs: Math.max(0, cdMs),
    kind: extra.kind || 'recast',
    markX: extra.markX !== undefined ? extra.markX : caster.x,
    markY: extra.markY !== undefined ? extra.markY : caster.y,
    markHp: extra.markHp !== undefined ? extra.markHp : caster.hp,
    healRatio: extra.healRatio !== undefined ? extra.healRatio : 0.5,
  });
  // Anti-double-tap guard or explicit recast lockout (e.g. Kim Cang 1000ms lock before cancel_stasis)
  if (!caster.cooldowns) caster.cooldowns = {};
  caster.cooldowns[slot] = now + lockMs;

  if (!caster.isBot) {
    battle.sendTo(caster.id, 'TankMessage.NotifyChangeSlotSkill', {
      m_itemData: {
        nPropsId: Number(recastSkillId),
        bSlotno: slot,
        iCount: -1,
        nEndTime: lockMs > 250 ? msToU64Words(now + lockMs) : { lowpart: 0, hipart: 0 },
        nCountCoolTime: { lowpart: 0, hipart: 0 },
      },
    });
  }
  return true;
}

/**
 * Restore a swapped skill slot back to its original skill (1579 + 1572 cooldown).
 */
function restoreSlotSwap(battle, caster, slot, applyCd = true) {
  if (!caster || !(caster.slotSwaps instanceof Map)) return false;
  const sw = caster.slotSwaps.get(slot);
  if (!sw) return false;
  caster.slotSwaps.delete(slot);

  if (sw.kind === 'cancel_stasis') {
    for (const bid of [511201, 511202, 511203, 511204, 1]) {
      removeBuffByTemplate(battle, caster, bid);
    }
  }

  const now = Date.now();
  const endAt = applyCd ? now + sw.cdMs : 0;
  if (!caster.cooldowns) caster.cooldowns = {};
  if (applyCd) caster.cooldowns[slot] = endAt;

  const chWire = getSlotChargeWire(caster, slot, now);
  const propData = {
    nPropsId: sw.origSkillId,
    bSlotno: slot,
    iCount: chWire.iCount,
    nEndTime: endAt > now ? msToU64Words(endAt) : { lowpart: 0, hipart: 0 },
    nCountCoolTime: chWire.nCountCoolTime,
  };
  if (!caster.isBot) {
    battle.sendTo(caster.id, 'TankMessage.NotifyChangeSlotSkill', { m_itemData: propData });
    if (applyCd) {
      battle.sendTo(caster.id, 'TankMessage.SyncSkillCooltime', {
        m_nPropData: propData,
        m_nOwnerId: caster.id,
      });
    }
  }
  // Broadcast ally Space Ult CD (slot === 2) to teammates & spectators for both humans and bots!
  if (applyCd && slot === 2) {
    battle.broadcast(
      'TankMessage.SyncSkillCooltime',
      { m_nPropData: propData, m_nOwnerId: caster.id },
      (h) => h.accountOid !== caster.id && (h.isObserver || h.camp === caster.camp)
    );
  }
  return true;
}

/**
 * Initialize multi-charge skill tracking (iCount / nCountCoolTime) for a tank's slots.
 */
function initTankSkillCharges(gameData, tank) {
  if (!tank) return;
  if (!(tank.slotCharges instanceof Map)) tank.slotCharges = new Map();
  tank.slotCharges.clear();
  for (const slot of [1, 2, 10]) {
    const sid = tank.skills && Number(tank.skills[slot] || 0);
    if (!sid) continue;
    const meta = resolveSkillMeta(gameData, sid, slot);
    if (meta.stackCount > 1) {
      tank.slotCharges.set(slot, {
        skillId: sid,
        charges: meta.stackCount,
        maxCharges: meta.stackCount,
        rechargeMs: Math.max(600, meta.coolTimeMs),
        stackCoolTimeMs: Math.max(300, meta.stackCoolTimeMs || 1000),
        nextRechargeAt: 0,
      });
    }
  }
}

/**
 * Build authentic wire charge fields { iCount, nCountCoolTime } for _buildSkillVec / 1572 / 1579.
 */
function getSlotChargeWire(tank, slot, now = Date.now()) {
  if (tank && tank.slotCharges instanceof Map && tank.slotCharges.has(slot)) {
    const sc = tank.slotCharges.get(slot);
    return {
      iCount: Math.max(0, Math.round(sc.charges)),
      nCountCoolTime:
        sc.charges < sc.maxCharges && sc.nextRechargeAt > now
          ? msToU64Words(sc.nextRechargeAt)
          : { lowpart: 0, hipart: 0 },
    };
  }
  return { iCount: -1, nCountCoolTime: { lowpart: 0, hipart: 0 } };
}

/**
 * Restore all multi-charge skills to full charges (e.g. Death round reset).
 */
function resetSkillCharges(tank) {
  if (!tank || !(tank.slotCharges instanceof Map)) return;
  for (const sc of tank.slotCharges.values()) {
    sc.charges = sc.maxCharges;
    sc.nextRechargeAt = 0;
  }
}

/**
 * Tick multi-charge skill recharges and sync 1572 SyncSkillCooltime when charges replenish.
 */
function tickSkillCharges(battle, now) {
  for (const t of battle.tanks.values()) {
    if (!(t.slotCharges instanceof Map) || t.slotCharges.size === 0) continue;
    for (const [slot, sc] of t.slotCharges.entries()) {
      if (sc.charges >= sc.maxCharges || !sc.nextRechargeAt || now < sc.nextRechargeAt) continue;
      let changed = false;
      while (sc.charges < sc.maxCharges && sc.nextRechargeAt > 0 && now >= sc.nextRechargeAt) {
        sc.charges += 1;
        changed = true;
        if (sc.charges < sc.maxCharges) {
          sc.nextRechargeAt += Math.max(500, sc.rechargeMs);
        } else {
          sc.nextRechargeAt = 0;
        }
      }
      if (changed) {
        if (!t.cooldowns) t.cooldowns = {};
        if (sc.charges >= 1 && (t.cooldowns[slot] || 0) > now) {
          // Clear empty-charge wait once at least 1 charge is ready
          const maxInterLock = now + Math.max(300, sc.stackCoolTimeMs || 1000);
          if (t.cooldowns[slot] > maxInterLock) t.cooldowns[slot] = now;
        }
        const propData = {
          nPropsId: Number((t.skills && t.skills[slot]) || sc.skillId),
          bSlotno: slot,
          iCount: sc.charges,
          nEndTime: (t.cooldowns[slot] || 0) > now ? msToU64Words(t.cooldowns[slot]) : { lowpart: 0, hipart: 0 },
          nCountCoolTime:
            sc.charges < sc.maxCharges && sc.nextRechargeAt > now
              ? msToU64Words(sc.nextRechargeAt)
              : { lowpart: 0, hipart: 0 },
        };
        if (!t.isBot) {
          battle.sendTo(t.id, 'TankMessage.SyncSkillCooltime', {
            m_nPropData: propData,
            m_nOwnerId: t.id,
          });
        }
        if (slot === 2) {
          battle.broadcast(
            'TankMessage.SyncSkillCooltime',
            { m_nPropData: propData, m_nOwnerId: t.id },
            (h) => h.accountOid !== t.id && (h.isObserver || h.camp === t.camp)
          );
        }
      }
    }
  }
}

/**
 * Expire any timed-out multi-stage slot swaps.
 */
function tickSlotSwaps(battle, now) {
  for (const t of battle.tanks.values()) {
    if (!(t.slotSwaps instanceof Map) || t.slotSwaps.size === 0) continue;
    for (const [slot, sw] of Array.from(t.slotSwaps.entries())) {
      if (now >= sw.expireAt) {
        restoreSlotSwap(battle, t, slot, true);
      }
    }
  }
}

function clearAllSlotSwaps(battle, actor) {
  if (!actor || !(actor.slotSwaps instanceof Map)) return;
  for (const slot of Array.from(actor.slotSwaps.keys())) {
    restoreSlotSwap(battle, actor, slot, false);
  }
}

function clearActorCombatState(battle, actor) {
  if (!actor) return;
  cancelChannel(battle, actor);
  clearAllSlotSwaps(battle, actor);
}

function hasBuffTemplate(actor, buffId) {
  if (!actor || !(actor.buffs instanceof Map)) return false;
  const tid = Number(buffId);
  for (const inst of actor.buffs.values()) {
    if (inst.buffId === tid) return true;
  }
  return false;
}

function recomputeTotalShield(actor) {
  if (!actor || !(actor.buffs instanceof Map)) return 0;
  let total = 0;
  for (const inst of actor.buffs.values()) {
    if (inst.shieldRemaining > 0) total += inst.shieldRemaining;
  }
  return Math.max(0, Math.round(total));
}

function emitShieldSync(battle, target, frame = null) {
  const val = Math.max(0, Math.round(target.shield || 0));
  if (frame && Array.isArray(frame.shieldVec)) {
    frame.shieldVec.push({ m_objId: target.id, m_shield: val });
  } else {
    battle.broadcast('SceneMessage.SyncSceneData', {
      m_shieldVec: [{ m_objId: target.id, m_shield: val }],
    });
  }
}

/**
 * Drain damage from per-buff shield instances in earliest-expiry order (combat_math.py:217-235).
 * Automatically removes depleted shield buffs so expired buffs never erase newer shields.
 */
function absorbShieldDamage(battle, target, rawLoss, frame = null) {
  let remainingLoss = Math.max(0, Number(rawLoss) || 0);
  if (!target || remainingLoss <= 0 || !(target.buffs instanceof Map)) {
    return { absorbed: 0, remainingLoss };
  }
  const activeShields = [];
  for (const inst of target.buffs.values()) {
    if (inst.shieldRemaining > 0) activeShields.push(inst);
  }
  if (activeShields.length === 0) {
    if ((target.shield || 0) > 0) {
      target.shield = 0;
      emitShieldSync(battle, target, frame);
    }
    return { absorbed: 0, remainingLoss };
  }
  activeShields.sort((a, b) => {
    const ea = a.expireAt > 0 ? a.expireAt : Infinity;
    const eb = b.expireAt > 0 ? b.expireAt : Infinity;
    return ea - eb || a.instId - b.instId;
  });

  let absorbed = 0;
  const brokenIds = [];
  for (const inst of activeShields) {
    if (remainingLoss <= 0) break;
    const take = Math.min(inst.shieldRemaining, remainingLoss);
    inst.shieldRemaining -= take;
    remainingLoss -= take;
    absorbed += take;
    if (inst.shieldRemaining <= 0) {
      inst.shieldRemaining = 0;
      brokenIds.push(inst.instId);
    }
  }

  for (const bid of brokenIds) {
    removeBuff(battle, target, bid, frame, true);
  }
  target.shield = recomputeTotalShield(target);
  if (absorbed > 0 || brokenIds.length > 0) {
    emitShieldSync(battle, target, frame);
  }
  return { absorbed, remainingLoss };
}

/**
 * Apply or refresh a shield buff with an explicit authoritative shield HP amount.
 * Never double-counts and always expires cleanly when the buff ends or breaks.
 */
function applyShieldBuff(battle, target, buffId, amount, casterId = 0, durationMs = 5000, frame = null) {
  const shAmt = Math.max(0, Math.round(safeNum(amount, 0)));
  if (!target || target.dead || shAmt <= 0) return null;
  return applyBuff(battle, target, buffId, casterId, durationMs, { shieldAmount: shAmt, frame });
}

// Phase 13 T2-1: Explicit toggle / form-switch stance buffs allowed to persist indefinitely
// (alongside explicit overrideDurationMs < 0 slot-3 passives and cosmetic halos 15001..15008).
const PERMANENT_STANCE_BUFF_SET = new Set([
  // Pea Shooter (10000037) Gatling stance
  307302, 307303, 307304, 307305, 307306,
  // Thiên Thần (10000061) Fallen Angel form
  336101, 336102, 336103, 336104, 336105, 336106,
  // Gia Cát Lượng (10000084) Thunder stance
  358402, 358403, 358404,
  // Hades (10000093) Reaper form
  367401, 367402, 367403, 367404,
  // Sniper (10000102) Shadow Snipe stance
  376301, 376306,
]);

function applyBuff(battle, target, buffId, casterId = 0, overrideDurationMs = 0, opts = null) {
  const allowDead = Boolean(opts && opts.allowDead);
  const silent = Boolean(opts && opts.silent);
  if (!target || (target.dead && !allowDead) || !buffId) return null;
  if (!(target.buffs instanceof Map)) target.buffs = new Map();

  const meta = resolveBuffMeta(battle.gameData, buffId);
  const isSelfCast = Number(casterId) === Number(target.id);

  // Authentic Map 70 Escort (escort_mode.py:49): BombCart rejects allied tank buffs (only its own escort buffs allowed)
  if (target.isBombCart && Number(casterId) > 0 && !isSelfCast) {
    const casterActor = battle.getActor(casterId);
    if (casterActor && casterActor.camp === target.camp) {
      return null;
    }
  }

  const isCcCategory = ['stun', 'root', 'silence', 'slow', 'reversal', 'tornado_lift'].includes(meta.category);
  const isDebuffCategory = isCcCategory || ['dot', 'dmg_vuln', 'hazard_mark'].includes(meta.category);
  let isEnemyCast = false;
  if (!isSelfCast) {
    if (Number(casterId) === 0) {
      isEnemyCast = true;
    } else {
      const casterActor = battle.getActor(casterId);
      isEnemyCast = !casterActor || casterActor.camp !== target.camp || battle.mode === 'happy';
    }
  }
  const isHostile = !meta.isCosmeticHalo && (meta.aspect < 0 || (isEnemyCast && isDebuffCategory));
  const isCcDebuff = !meta.isCosmeticHalo && isCcCategory && (meta.aspect < 0 || isEnemyCast);

  // Self-applied status buffs (e.g. World Boss weakened 10200961, Gatling stance 307301) bypass enemy CC immunity!
  if (!meta.isCosmeticHalo && !isSelfCast && (target.unstoppable || target.ccImmune) && isCcDebuff) {
    return null;
  }

  const now = Date.now();
  const isInfinite =
    overrideDurationMs < 0 ||
    meta.isCosmeticHalo ||
    (overrideDurationMs === 0 && meta.persistTimeMs < 0 && PERMANENT_STANCE_BUFF_SET.has(meta.id));
  let durationMs;
  if (isInfinite) {
    durationMs = 2147483000;
  } else if (overrideDurationMs > 0) {
    durationMs = overrideDurationMs;
  } else if (meta.persistTimeMs < 0) {
    // Phase 13 T2-1: Cap transient XML persistTimeMs=-1 active buffs (dash/channel/debuff/HoT)
    // so active skills can never grant permanent invuln/untargetable/HoT or inflict permanent silence/CC.
    if (meta.effectType === 46) {
      durationMs = 1200;
    } else if (
      meta.aspect < 0 ||
      meta.effectType === 66 ||
      ['silence', 'stun', 'root', 'slow', 'dot', 'reversal', 'tornado_lift', 'dmg_vuln'].includes(meta.category)
    ) {
      durationMs = 2800;
    } else if (
      meta.effectType === 21 ||
      meta.effectType === 86 ||
      meta.effectType === 54 ||
      meta.effectType === 55 ||
      ['invuln', 'disappear', 'cc_immune', 'unstoppable'].includes(meta.category)
    ) {
      durationMs = 3000;
    } else {
      durationMs = 5000;
    }
  } else {
    durationMs = clamp(meta.persistTimeMs, 100, 120000);
  }
  // Apply CC tenacity (et=201 tp=24, e.g. Hulk 308603 / Captain R 323402 -50%) on enemy CC debuffs
  if (!isInfinite && !isSelfCast && isCcDebuff && target.ccDurationMod !== undefined && target.ccDurationMod < 1.0) {
    durationMs = Math.max(250, Math.round(durationMs * clamp(target.ccDurationMod, 0.25, 1.0)));
  }

  const hasExplicitShield = Boolean(opts && opts.shieldAmount !== undefined);
  let computedShield = 0;
  if (hasExplicitShield) {
    computedShield = Math.max(0, Math.round(safeNum(opts.shieldAmount, 0)));
  } else if (meta.category === 'shield' && meta.id !== 30101 && meta.id !== 258) {
    if (meta.useNum > 10 && meta.useNum < 50000) {
      computedShield = Math.round(meta.useNum);
    } else if (meta.valType === 1 && meta.valA > 10 && meta.valA < 20000) {
      computedShield = Math.round(meta.valA);
    } else if (meta.valType === 2 && meta.valA > 0 && meta.valA <= 2) {
      computedShield = Math.round((target.maxHp || 1500) * meta.valA);
    } else {
      computedShield = Math.round((target.maxHp || 1500) * 0.22);
    }
  }

  let existing = null;
  for (const inst of target.buffs.values()) {
    if (inst.buffId === meta.id && (inst.casterId === casterId || meta.maxStack === 1)) {
      existing = inst;
      break;
    }
  }

  if (existing) {
    existing.stackCount = Math.min(meta.maxStack, existing.stackCount + 1);
    existing.expireAt = isInfinite ? 0 : now + durationMs;
    existing.durationMs = durationMs;
    if (isHostile) existing.isHostile = true;
    if (computedShield > 0) {
      existing.shieldAmount = computedShield;
      existing.shieldRemaining = computedShield;
      target.shield = recomputeTotalShield(target);
      emitShieldSync(battle, target, opts && opts.frame);
    }
    if (!silent) {
      battle.broadcast('BuffMessage.UpdateBuffTime', {
        m_nBuffInstId: existing.instId,
        m_nExistTime: durationMs,
        m_nStackCount: existing.stackCount,
      });
    }
    if (!meta.isCosmeticHalo) {
      const chg = recomputeEffectiveStats(target);
      battle.syncActorAttrChanges(target, chg);
    }
    return existing;
  }

  const instId = nextBuffInstId++;
  const inst = {
    instId,
    buffId: meta.id,
    casterId: Number(casterId) || 0,
    stackCount: 1,
    createdAt: now,
    expireAt: isInfinite ? 0 : now + durationMs,
    durationMs,
    nextTickAt: now + 500,
    shieldAmount: computedShield,
    shieldRemaining: computedShield,
    isHostile,
    meta,
  };

  target.buffs.set(instId, inst);

  if (!silent) {
    battle.broadcast('BuffMessage.NotifyAddBuff', {
      m_nObjId: target.id,
      m_nBuffInfo: {
        m_nBuffTpltId: inst.buffId,
        m_nBuffInstId: inst.instId,
        m_nStackCount: inst.stackCount,
        m_nCasterId: inst.casterId,
      },
      m_nExistTime: durationMs,
    });
  }

  if (computedShield > 0) {
    target.shield = recomputeTotalShield(target);
    emitShieldSync(battle, target, opts && opts.frame);
  }

  if (!meta.isCosmeticHalo) {
    const chg = recomputeEffectiveStats(target);
    battle.syncActorAttrChanges(target, chg);

    if (target.isTank && target.stunned) {
      cancelChannel(battle, target);
    }
    if (target.isTank && (target.stunned || target.rooted)) {
      battle.broadcast('MovementMessage.NotifyStopMove', {
        m_sceneId: battle.sceneId,
        m_oid: target.id,
        m_x: safeInt16(target.x),
        m_y: safeInt16(target.y),
      });
    }
  }

  return inst;
}

function removeBuff(battle, target, instId, frame = null, skipShieldSync = false) {
  if (!target || !(target.buffs instanceof Map)) return false;
  const inst = target.buffs.get(instId);
  if (!inst) return false;
  const hadShield = (inst.shieldRemaining || 0) > 0;
  target.buffs.delete(instId);

  if (inst.buffId === 30101 && !inst.shieldAmount) {
    target.mapShieldHits = 0;
  }
  if (inst.buffId === 30102) {
    removeBuffByTemplate(battle, target, 30108, frame);
    removeBuffByTemplate(battle, target, 30109, frame);
  }

  if (hadShield) {
    target.shield = recomputeTotalShield(target);
    if (!skipShieldSync) {
      emitShieldSync(battle, target, frame);
    }
  }

  battle.broadcast('BuffMessage.NotifyRemoveBuff', {
    m_nObjId: target.id,
    m_nBuffInstId: instId,
  });

  const chg = recomputeEffectiveStats(target);
  battle.syncActorAttrChanges(target, chg);
  return true;
}

function removeBuffByTemplate(battle, target, buffId, frame = null) {
  if (!target || !(target.buffs instanceof Map)) return false;
  let removed = false;
  for (const [instId, inst] of Array.from(target.buffs.entries())) {
    if (inst.buffId === Number(buffId)) {
      if (removeBuff(battle, target, instId, frame)) removed = true;
    }
  }
  return removed;
}

function clearBuffs(battle, target, negativeOnly = false, onDeath = false) {
  if (!target || !(target.buffs instanceof Map)) return;
  for (const [instId, inst] of Array.from(target.buffs.entries())) {
    if (inst.meta && inst.meta.isCosmeticHalo) continue;
    if (onDeath && inst.meta && inst.meta.deadExist) continue;
    if (negativeOnly && (!inst.meta || (inst.meta.aspect >= 0 && !inst.isHostile))) continue;
    removeBuff(battle, target, instId);
  }
}

function serializeBuffVec(target) {
  if (!target || !(target.buffs instanceof Map)) return [];
  const out = [];
  for (const inst of target.buffs.values()) {
    out.push({
      m_nBuffTpltId: inst.buffId,
      m_nBuffInstId: inst.instId,
      m_nStackCount: inst.stackCount,
      m_nCasterId: inst.casterId,
    });
  }
  return out;
}

/**
 * Apply respawn invulnerability (official Buff 1: Bảo Hộ 2s).
 */
function applyRespawnShield(battle, tank, durationMs = 2000) {
  if (!tank || tank.dead) return null;
  return applyBuff(battle, tank, 1, tank.id, durationMs);
}

/**
 * Activate slot 3 passive skills on spawn (e.g. permanent stat aura buffs).
 */
function applyTankPassives(battle, tank) {
  if (!tank || !tank.skills || !tank.skills[3]) return;
  const passiveId = tank.skills[3];
  const meta = resolveSkillMeta(battle.gameData, passiveId, 3);
  tank.passiveMeta = meta;
  tank.passiveLastProcAt = 0;

  // Apply permanent positive passive buffs if present
  for (const bid of meta.buffIds) {
    const bMeta = resolveBuffMeta(battle.gameData, bid);
    if (bMeta.aspect > 0 && bMeta.persistTimeMs < 0 && !['invuln', 'stealth', 'disappear'].includes(bMeta.category)) {
      applyBuff(battle, tank, bid, tank.id, -1);
    }
  }
}

/**
 * Trigger passive on-hit effects (slot 3 + tank_kits.json passive triggers) on basic attack hits.
 */
function onBasicAttackHit(battle, attacker, target, dealt, frame) {
  if (!attacker || !attacker.isTank || !target || target.dead) return;
  const now = Date.now();
  const kit = getResolvedTankKit(battle.gameData, attacker.tankId);
  const kp = (kit && kit.passive) || {};

  // Authentic passive lifesteal (from RPG progression, tank_kits.json, or slot 3 meta)
  const pm = attacker.passiveMeta;
  const lifeRate = Math.max(
    Number(attacker.baseLifesteal || 0),
    Number(kp.lifestealRate || 0),
    Number((pm && pm.lifesteal) || 0)
  );
  if (lifeRate > 0 && dealt > 0) {
    battle.applyHeal(attacker, attacker, Math.max(8, Math.round(dealt * clamp(lifeRate, 0, 0.5))), frame);
  }

  // Authentic zero/negative mpRecover tank basic-attack resource generation
  if (attacker.maxMp > 0) {
    const tid = Number(attacker.tankId || 0);
    let mpGain = 0;
    if (tid === 10000111 || tid === 10000062) {
      mpGain = 5; // Tsubasa (+5 MP) & Optimus Prime (+5 Rage)
    } else if (tid === 10000108 || tid === 10000081 || tid === 10000066) {
      mpGain = 10; // Shadowblade, Kiếm Thần, Edwina
    } else if (
      tid !== 10000113 &&
      tid !== 10000104 &&
      attacker.baseStats &&
      Number(attacker.baseStats.mpRecover || 0) === 0
    ) {
      mpGain = 8;
    }
    if (mpGain > 0 && attacker.mp < attacker.maxMp) {
      attacker.mp = Math.min(attacker.maxMp, attacker.mp + mpGain);
      if (frame && Array.isArray(frame.mpVec)) {
        frame.mpVec.push({ m_objId: attacker.id, m_objMp: Math.round(attacker.mp) });
      }
    }
  }

  // Authentic passive CDR-on-hit (reduces active cooldowns on slots 1/2/10)
  const cdrMs = Number(kp.cdrOnHitMs || 0);
  if (cdrMs > 0 && attacker.cooldowns) {
    for (const s of [1, 2, 10]) {
      if (attacker.cooldowns[s] && attacker.cooldowns[s] > now + 200) {
        attacker.cooldowns[s] = Math.max(now, attacker.cooldowns[s] - clamp(cdrMs, 100, 2000));
        if (!attacker.isBot && attacker.skills && attacker.skills[s]) {
          const chWire = getSlotChargeWire(attacker, s, now);
          battle.sendTo(attacker.id, 'TankMessage.SyncSkillCooltime', {
            m_nPropData: {
              nPropsId: attacker.skills[s],
              bSlotno: s,
              iCount: chWire.iCount,
              nEndTime: attacker.cooldowns[s] > now ? msToU64Words(attacker.cooldowns[s]) : { lowpart: 0, hipart: 0 },
              nCountCoolTime: chWire.nCountCoolTime,
            },
            m_nOwnerId: attacker.id,
          });
        }
      }
    }
  }

  if (!pm) return;
  const cd = Math.max(3000, pm.coolTimeMs || 5000);
  if (now - (attacker.passiveLastProcAt || 0) < cd) return;

  for (const bid of pm.buffIds) {
    const bMeta = resolveBuffMeta(battle.gameData, bid);
    if (bMeta.aspect < 0 && !['stun', 'disappear'].includes(bMeta.category)) {
      applyBuff(battle, target, bid, attacker.id, Math.min(2500, bMeta.persistTimeMs || 2000));
      attacker.passiveLastProcAt = now;
      break;
    }
  }
}

/**
 * Trigger defensive passive (slot 3 shield/speed proc) and Optimus Rage gain on taking damage.
 */
function onTakeDamage(battle, target, frame) {
  if (!target || !target.isTank || target.dead) return;
  const now = Date.now();
  target._lastDamagedAt = now;

  // Optimus Prime (10000062): gain +5 Rage when taking damage
  if (Number(target.tankId) === 10000062 && target.maxMp > 0 && target.mp < target.maxMp) {
    target.mp = Math.min(target.maxMp, target.mp + 5);
    if (frame && Array.isArray(frame.mpVec)) {
      frame.mpVec.push({ m_objId: target.id, m_objMp: Math.round(target.mp) });
    }
  }

  if (!target.passiveMeta || target.hp > target.maxHp * 0.35) return;
  const pm = target.passiveMeta;
  const cd = Math.max(12000, pm.coolTimeMs || 18000);
  if (now - (target.passiveDefProcAt || 0) < cd) return;

  for (const bid of pm.buffIds) {
    const bMeta = resolveBuffMeta(battle.gameData, bid);
    if (bMeta.aspect > 0 && ['shield', 'speed', 'dmg_reduce', 'hot'].includes(bMeta.category)) {
      applyBuff(battle, target, bid, target.id, Math.min(4000, bMeta.persistTimeMs || 3000));
      target.passiveDefProcAt = now;
      break;
    }
  }
}

/**
 * Tick special zero/negative mpRecover tank resources (TimeGoddess/Falcon 1s reload, Optimus decay, steady regen).
 */
function tickTankResources(battle, now, frame) {
  for (const t of battle.tanks.values()) {
    if (t.dead || !t.maxMp || t.maxMp <= 0) continue;
    const tid = Number(t.tankId || 0);

    // 1. TimeGoddess (10000113, 20 MP/shot) & Falcon (10000104, 10 MP/shot): 1s full auto-reload
    if (tid === 10000113 || tid === 10000104) {
      const shotCost = tid === 10000113 ? 20 : 10;
      if (t._reloadEndAt > 0 && now >= t._reloadEndAt) {
        t._reloadEndAt = 0;
        t.mp = t.maxMp;
        frame.mpVec.push({ m_objId: t.id, m_objMp: Math.round(t.mp) });
      } else if (!t._reloadEndAt && t.mp < shotCost) {
        t._reloadEndAt = now + 1000;
      } else if (tid === 10000113 && !t._reloadEndAt && t.mp < t.maxMp && now - (t.lastAggroAt || 0) >= 3000) {
        if (!t._lastResTickAt || now - t._lastResTickAt >= 500) {
          t._lastResTickAt = now;
          t.mp = Math.min(t.maxMp, t.mp + 10);
          frame.mpVec.push({ m_objId: t.id, m_objMp: Math.round(t.mp) });
        }
      }
      continue;
    }

    // 2. Optimus Prime (10000062): out-of-combat -5 Rage/s decay after 3s idle
    if (tid === 10000062 || (t.baseStats && Number(t.baseStats.mpRecover || 0) < 0)) {
      const lastCombat = Math.max(t.lastAggroAt || 0, t._lastDamagedAt || 0);
      if (t.mp > 0 && now - lastCombat >= 3000 && (!t._lastResTickAt || now - t._lastResTickAt >= 1000)) {
        t._lastResTickAt = now;
        const decay = Math.max(1, Math.abs(Number((t.baseStats && t.baseStats.mpRecover) || 5)));
        t.mp = Math.max(0, t.mp - decay);
        frame.mpVec.push({ m_objId: t.id, m_objMp: Math.round(t.mp) });
      }
      continue;
    }

    // 3. Shadowblade (10000108), Kiếm Thần (10000081), Edwina (10000066), & other 0-mpRecover MP tanks
    if (tid !== 10000111 && t.baseStats && Number(t.baseStats.mpRecover || 0) === 0) {
      if (t.mp < t.maxMp && (!t._lastResTickAt || now - t._lastResTickAt >= 1000)) {
        t._lastResTickAt = now;
        t.mp = Math.min(t.maxMp, t.mp + 8);
        frame.mpVec.push({ m_objId: t.id, m_objMp: Math.round(t.mp) });
      }
    }
  }
}

/**
 * Authentic signature pre-death survival triggers (Phoenix egg rebirth, Kakashi wood sub, Deadpool/Kirito save).
 * Returns true if lethal blow was prevented and tank remains alive.
 */
function onPreDeath(battle, target, attacker, frame) {
  if (!battle || !target || !target.isTank || target.dead) return false;
  const now = Date.now();
  const tid = Number(target.tankId || 0);
  if (target._preDeathCdAt && now < target._preDeathCdAt) return false;

  // Phoenix (10000059): Egg Rebirth (60s CD) — survive at 50% HP, stasis/shield egg + fire nova!
  if (tid === 10000059) {
    target._preDeathCdAt = now + 60000;
    clearBuffs(battle, target, true, false);
    target.hp = Math.max(1, Math.round(target.maxHp * 0.5));
    applyShieldBuff(battle, target, 334304, Math.round(target.maxHp * 0.35), target.id, 2600, frame);
    applyBuff(battle, target, 334305, target.id, 2500);
    applyBuff(battle, target, 334332, target.id, 2000);
    if (frame && Array.isArray(frame.hpVec)) {
      frame.hpVec.push({ m_objId: target.id, m_objHp: Math.round(target.hp) });
    }
    for (const v of findTargetsInArea(battle, target, target.x, target.y, 180, false)) {
      battle.applyDamage(target, v, Math.round((target.effectiveEgAttack || 180) * 1.2), {
        skillId: 334031,
        harmType: 2,
        canCrit: false,
        frame,
      });
    }
    return true;
  }

  // Kakashi (10000055): Wood Substitution (45s CD) — survive at 25% HP, decoy summon 20003, blink + stealth!
  if (tid === 10000055) {
    target._preDeathCdAt = now + 45000;
    const oldX = target.x;
    const oldY = target.y;
    const awayX = attacker ? target.x + (target.x - attacker.x) : target.spawnX;
    const awayY = attacker ? target.y + (target.y - attacker.y) : target.spawnY;
    const land = findBlinkLanding(battle, oldX, oldY, awayX, awayY, 220, target.id);
    clearBuffs(battle, target, true, false);
    target.hp = Math.max(1, Math.round(target.maxHp * 0.25));
    target.x = land.x;
    target.y = land.y;
    target.motion = null;
    battle.broadcast('MovementMessage.NotifyTownPortal', {
      m_sceneId: battle.sceneId,
      m_oid: target.id,
      m_x: safeInt16(land.x),
      m_y: safeInt16(land.y),
    });
    if (typeof battle.spawnSummon === 'function') {
      battle.spawnSummon(target, {
        skillId: 330201,
        templateId: 20003,
        x: oldX,
        y: oldY,
        durationMs: 6000,
        damage: Math.round((target.effectiveAttack || 160) * 0.5),
        harmType: 1,
        isTrap: false,
        maxActive: 2,
      });
    }
    applyBuff(battle, target, 330131, target.id, 2000);
    if (frame && Array.isArray(frame.hpVec)) {
      frame.hpVec.push({ m_objId: target.id, m_objHp: Math.round(target.hp) });
    }
    return true;
  }

  // Deadpool (10000070): Healing Factor lethal save (50s CD) — survive at 30% HP + 1.5s invuln
  if (tid === 10000070) {
    target._preDeathCdAt = now + 50000;
    clearBuffs(battle, target, true, false);
    target.hp = Math.max(1, Math.round(target.maxHp * 0.3));
    applyBuff(battle, target, 344305, target.id, 1500);
    if (frame && Array.isArray(frame.hpVec)) {
      frame.hpVec.push({ m_objId: target.id, m_objHp: Math.round(target.hp) });
    }
    return true;
  }

  // Kirito (10000096): Unyielding Starburst save (50s CD) — survive at 20% HP + 1s invuln + shield
  if (tid === 10000096) {
    target._preDeathCdAt = now + 50000;
    clearBuffs(battle, target, true, false);
    target.hp = Math.max(1, Math.round(target.maxHp * 0.2));
    applyBuff(battle, target, 371305, target.id, 1000);
    applyShieldBuff(battle, target, 323301, Math.round(target.maxHp * 0.2), target.id, 2500, frame);
    if (frame && Array.isArray(frame.hpVec)) {
      frame.hpVec.push({ m_objId: target.id, m_objHp: Math.round(target.hp) });
    }
    return true;
  }

  return false;
}

/**
 * Signature projectile interception hooks (Groot 416313 skill-to-heal absorb; Zoro/Tsubasa projectile reflect).
 * Returns 'absorbed', 'reflected', or null.
 */
function onProjectileIntercept(battle, bullet, target, frame) {
  if (!battle || !bullet || !target || target.dead) return null;

  // Groot Nature's Blessing (416313): convert incoming enemy skill projectile into heal!
  if (!bullet.isBasic && hasBuffTemplate(target, 416313)) {
    const healAmt = Math.max(120, Math.round((bullet.damage || 180) * 0.65));
    battle.applyHeal(target, target, healAmt, frame);
    return 'absorbed';
  }

  // Zoro (10000075, buff 350201) / Tsubasa (10000111, buff 386413): reflect non-reflected enemy projectile back!
  if (
    !bullet.reflected &&
    target.isTank &&
    ((Number(target.tankId) === 10000075 && hasBuffTemplate(target, 350201)) ||
      (Number(target.tankId) === 10000111 && hasBuffTemplate(target, 386413)))
  ) {
    const origShooter = battle.getActor(bullet.shooter);
    const backX = origShooter ? origShooter.x : target.x - (bullet.destX - bullet.x);
    const backY = origShooter ? origShooter.y : target.y - (bullet.destY - bullet.y);
    const dx = backX - target.x;
    const dy = backY - target.y;
    const d = Math.hypot(dx, dy) || 1;
    bullet.shooter = target.id;
    bullet.camp = target.camp;
    bullet.reflected = true;
    bullet.hitIds.clear();
    bullet.x = target.x;
    bullet.y = target.y;
    bullet.destX = Math.round(clamp(target.x + (dx / d) * 480, 24, battle.map.width - 24));
    bullet.destY = Math.round(clamp(target.y + (dy / d) * 480, 24, battle.map.height - 24));
    battle.broadcast('TankMessage.UpdateBulletOrbit', {
      m_bullteId: bullet.id,
      m_startX: safeInt16(bullet.x),
      m_startY: safeInt16(bullet.y),
      m_destX: safeInt16(bullet.destX),
      m_destY: safeInt16(bullet.destY),
    });
    return 'reflected';
  }

  return null;
}

/**
 * Phase 6: Reset killResetSlot (slot 1 dash) cooldown to 0 + emit 1572 SyncSkillCooltime on kill or assist!
 */
function onTankKillOrAssist(battle, actor) {
  if (!battle || !actor || !actor.isTank || actor.dead) return false;
  const kit = getResolvedTankKit(battle.gameData, actor.tankId);
  const resetSlot = Number((kit && kit.killResetSlot) || 0);
  if (resetSlot <= 0 || !actor.skills || !actor.skills[resetSlot]) return false;

  if (!actor.cooldowns) actor.cooldowns = {};
  actor.cooldowns[resetSlot] = 0;
  if (actor.slotCharges instanceof Map && actor.slotCharges.has(resetSlot)) {
    const sc = actor.slotCharges.get(resetSlot);
    sc.charges = Math.min(sc.maxCharges, sc.charges + 1);
    if (sc.charges >= sc.maxCharges) sc.nextRechargeAt = 0;
  }

  if (!actor.isBot) {
    const chWire = getSlotChargeWire(actor, resetSlot);
    battle.sendTo(actor.id, 'TankMessage.SyncSkillCooltime', {
      m_nPropData: {
        nPropsId: Number(actor.skills[resetSlot]),
        bSlotno: resetSlot,
        iCount: chWire.iCount,
        nEndTime: { lowpart: 0, hipart: 0 },
        nCountCoolTime: chWire.nCountCoolTime,
      },
      m_nOwnerId: actor.id,
    });
  }
  return true;
}

function tickBuffs(battle, now, frame) {
  const allActors = [...battle.tanks.values(), ...battle.aiNpcs.values(), ...battle.staticNpcs.values()];
  for (const actor of allActors) {
    if (!(actor.buffs instanceof Map) || actor.buffs.size === 0) continue;
    for (const [instId, inst] of Array.from(actor.buffs.entries())) {
      if (inst.expireAt > 0 && now >= inst.expireAt) {
        removeBuff(battle, actor, instId, frame);
        continue;
      }
      if (actor.dead) continue;
      if (now >= inst.nextTickAt) {
        inst.nextTickAt = now + 500;
        const m = inst.meta;
        if (m.category === 'dot') {
          // Only tick buffs with real damage semantics (explicit 510601..510609 / 10200921, et:60, or non-zero valA)
          if ((inst.buffId >= 510601 && inst.buffId <= 510609) || inst.buffId === 10200921) {
            const caster = battle.getActor(inst.casterId);
            const pctPerHalfSec = 0.015; // 3% maxHP/s true damage (guild_combat.py:162, world_boss_mode.py:398)
            const tickDmg = Math.max(20, Math.round((actor.maxHp || 1500) * pctPerHalfSec));
            battle.applyDamage(caster, actor, tickDmg, {
              skillId: inst.buffId,
              harmType: 4,
              canCrit: false,
              frame,
            });
          } else if (m.effectType === 60 || m.valA !== 0 || m.fixParam < 0) {
            const caster = battle.getActor(inst.casterId);
            const absFix = Math.abs(m.fixParam || 0);
            const tickDmg = Math.max(
              20,
              Math.round(
                m.valType === 2 && Math.abs(m.valA) > 0 && Math.abs(m.valA) < 1
                  ? actor.maxHp * Math.abs(m.valA) * 0.5
                  : m.fixParam < 0 && absFix <= 0.25
                  ? actor.maxHp * absFix * 0.5
                  : m.fixParam < 0
                  ? Math.min(actor.maxHp * 0.12, (caster ? caster.effectiveEgAttack * 0.35 : 45) * Math.min(2.0, absFix))
                  : (caster ? caster.effectiveEgAttack * 0.3 : 45) * inst.stackCount
              )
            );
            battle.applyDamage(caster, actor, tickDmg, {
              skillId: inst.buffId,
              harmType: 2,
              canCrit: false,
              frame,
            });
          }
        } else if (m.category === 'hot') {
          if (inst.buffId === 10 || m.valA > 0 || m.fixParam > 0) {
            const caster = battle.getActor(inst.casterId) || actor;
            const healAmt = Math.max(
              25,
              Math.round(
                inst.buffId === 10
                  ? actor.maxHp * 0.02 // Repair Station: exact 4% maxHP/s (2% per 500ms tick x 5s = 20% maxHP)
                  : m.fixParam > 0 && m.fixParam <= 0.25
                  ? actor.maxHp * m.fixParam * 0.5
                  : m.fixParam > 0.25
                  ? Math.min(actor.maxHp * 0.12, (caster ? (caster.effectiveEgAttack || caster.effectiveAttack || 160) : 160) * m.fixParam * 0.25)
                  : m.valType === 2 && m.valA > 0 && m.valA < 1
                  ? actor.maxHp * m.valA * 0.5
                  : m.valType === 1 && m.valA > 0
                  ? Math.min(actor.maxHp * 0.15, m.valA * 0.5)
                  : actor.maxHp * 0.02
              )
            );
            battle.applyHeal(caster, actor, healAmt, frame);
          }
        } else if (m.category === 'mp_regen' && actor.isTank) {
          const mpAdd = Math.max(5, Math.round((m.valA || 15) * 0.5));
          if (actor.mp < actor.maxMp) {
            actor.mp = Math.min(actor.maxMp, actor.mp + mpAdd);
            frame.mpVec.push({ m_objId: actor.id, m_objMp: Math.round(actor.mp) });
          }
        }
      }
    }
  }
}

/**
 * Compute mitigated damage with official armor/penetration formula (K=300 or PvE iK),
 * true damage bypass, damage reduction, crit (2.0x), BUFF_DISAPPEAR immunity, and godMode.
 */
function calculateDamage(attacker, target, rawDamage, options = {}) {
  const { harmType = 1, canCrit = false, isBuilding = false, buildingAmend = 100 } = options;
  if (!target || target.dead || target.invulnerable || target.disappeared || target.godMode) {
    return { damage: 0, isCrit: false };
  }

  let dmg = Math.max(1, Number(rawDamage) || 1);
  const K = target.armorK && target.armorK > 0 ? Number(target.armorK) : 300;

  const pctPen = clamp(Number((attacker && attacker.pctPen) || 0), 0, 0.75);
  if (harmType === 1) {
    const rawArmor = target.effectiveArmor !== undefined ? target.effectiveArmor : (target.armor || 0);
    const pen = (attacker && attacker.centesis) || 0;
    const effArmor = rawArmor >= 0 ? Math.max(0, rawArmor * (1 - pctPen) - pen) : rawArmor;
    dmg *= effArmor >= 0 ? K / (K + effArmor) : 2 - K / (K - effArmor);
  } else if (harmType === 2) {
    const rawArmor = target.effectiveEgArmor !== undefined ? target.effectiveEgArmor : (target.egArmor || 0);
    const pen = (attacker && attacker.egCentesis) || 0;
    const effArmor = rawArmor >= 0 ? Math.max(0, rawArmor * (1 - pctPen) - pen) : rawArmor;
    dmg *= effArmor >= 0 ? K / (K + effArmor) : 2 - K / (K - effArmor);
  }

  if (harmType !== 4 && attacker && attacker.damageAmp && attacker.damageAmp !== 1.0) {
    dmg *= clamp(attacker.damageAmp, 0.5, 2.0);
  }
  if (harmType !== 4 && attacker && attacker.outgoingDmgMod && attacker.outgoingDmgMod !== 1.0) {
    dmg *= clamp(attacker.outgoingDmgMod, 0.25, 2.0);
  }
  if (harmType !== 4 && target.damageTakenMod && target.damageTakenMod !== 1.0) {
    dmg *= clamp(target.damageTakenMod, 0.4, 2.2);
  }
  if (harmType !== 4 && !options.isBasic && target.skillDmgTakenMod && target.skillDmgTakenMod !== 1.0) {
    dmg *= clamp(target.skillDmgTakenMod, 0.5, 1.5);
  }
  if (harmType !== 4 && target.dmgReduction) {
    dmg *= clamp(1 - target.dmgReduction, 0.2, 1.5);
  }
  // Authentic Map 70 Escort: escorted Bomb Cart receives 90% damage reduction (battle_runtime.py:1184)
  if (harmType !== 4 && target.isBombCart && target.herderIds && target.herderIds.size > 0) {
    dmg *= 0.1;
  }

  if (isBuilding) {
    const amend = buildingAmend === 0 ? 0.5 : clamp(buildingAmend / 100, 0.25, 1.5);
    dmg *= amend;
  }

  let isCrit = false;
  if (harmType !== 4 && canCrit && !isBuilding && attacker) {
    const critChance = attacker.critRate !== undefined ? attacker.critRate : 0.05;
    if (Math.random() < critChance) {
      isCrit = true;
      dmg *= clamp(attacker.critDamage || 2.0, 1.5, 3.0);
    }
  }

  if (attacker && attacker.godMode) {
    dmg *= 5.0;
    isCrit = true;
  }

  return { damage: Math.max(1, Math.round(dmg)), isCrit };
}

/**
 * Find farthest walkable coordinate along ray (sx, sy) -> (dx, dy) for dashes/knockbacks/pulls.
 */
function traceWalkableDash(battle, sx, sy, dx, dy, maxDist, actorId = 0) {
  const vx = dx - sx;
  const vy = dy - sy;
  const dist = Math.hypot(vx, vy);
  if (dist < 1) return { x: Math.round(sx), y: Math.round(sy) };
  const clamped = Math.min(dist, maxDist);
  const steps = Math.max(1, Math.ceil(clamped / 18));
  let bestX = sx;
  let bestY = sy;
  for (let i = 1; i <= steps; i++) {
    const t = (clamped * i) / (steps * dist);
    const px = sx + vx * t;
    const py = sy + vy * t;
    if (battle.canTankStand(px, py, bestX, bestY, actorId)) {
      bestX = px;
      bestY = py;
    } else {
      break;
    }
  }
  return { x: Math.round(bestX), y: Math.round(bestY) };
}

/**
 * Find walkable blink landing spot (can blink over walls if destination is walkable!).
 */
function findBlinkLanding(battle, sx, sy, dx, dy, maxDist, actorId = 0) {
  const vx = dx - sx;
  const vy = dy - sy;
  const dist = Math.hypot(vx, vy);
  if (dist < 1) return { x: Math.round(sx), y: Math.round(sy) };
  const clamped = Math.min(dist, maxDist);
  const tx = clamp(sx + (vx / dist) * clamped, 48, battle.map.width - 48);
  const ty = clamp(sy + (vy / dist) * clamped, 48, battle.map.height - 48);
  if (battle.canTankStand(tx, ty, NaN, NaN, actorId)) return { x: Math.round(tx), y: Math.round(ty) };
  // Step backward from desired destination to find closest clear spot past the wall
  const steps = Math.max(1, Math.ceil(clamped / 24));
  for (let i = steps - 1; i >= 1; i--) {
    const px = sx + (tx - sx) * (i / steps);
    const py = sy + (ty - sy) * (i / steps);
    if (battle.canTankStand(px, py, NaN, NaN, actorId)) return { x: Math.round(px), y: Math.round(py) };
  }
  return { x: Math.round(sx), y: Math.round(sy) };
}

/**
 * Emit ground dash (m_moveType: 3) or ground knockback/pull slide (m_moveType: 1) via SyncSceneData.m_moveVec
 * (matching battle_state.gd:2509-2548, avoiding 1.8x mid-air NotifyObjThrow ballooning!).
 * Also sets timed actor.motion + actor.throwEndAt for authoritative mid-motion interpolation.
 */
function emitDisplacement(battle, actor, sx, sy, destX, destY, speed = 950, moveType = 3, frame = null, isLeap = false) {
  const dist = Math.hypot(destX - sx, destY - sy);
  const effSpeed = clamp(Math.round(safeNum(speed, 950)), 320, 2000);
  const durationMs = clamp(Math.round((dist / Math.max(320, effSpeed)) * 1000), 100, 520);
  const now = Date.now();

  actor.x = Math.round(destX);
  actor.y = Math.round(destY);
  actor.motion = dist > 1 ? { sx: Math.round(sx), sy: Math.round(sy), ex: actor.x, ey: actor.y, startAt: now, endAt: now + durationMs } : null;
  actor.throwEndAt = now + durationMs;

  if (isLeap) {
    battle.broadcast('SceneMessage.NotifyObjThrow', {
      m_nObj: actor.id,
      m_iStartX: safeInt16(sx),
      m_iStartY: safeInt16(sy),
      m_iDestX: safeInt16(actor.x),
      m_iDestY: safeInt16(actor.y),
      m_nTime: durationMs,
      m_bType: 1,
    });
  } else {
    const moveEntry = {
      m_objId: actor.id,
      m_x: safeInt16(actor.x),
      m_y: safeInt16(actor.y),
      m_speed: safeInt16(effSpeed),
      m_direction: clamp(Number(actor.dir !== undefined ? actor.dir : 3), 0, 8),
      m_moveType: moveType,
    };
    if (frame && Array.isArray(frame.moveVec)) {
      frame.moveVec.push(moveEntry);
    } else {
      battle.broadcast('SceneMessage.SyncSceneData', { m_moveVec: [moveEntry] });
    }
  }
  return durationMs;
}

/**
 * Push target away (knockback) or pull target toward source via ground slide (m_moveType: 1).
 */
function applyKnockbackOrPull(battle, source, target, mode = 'knockback', distance = 150, frame = null) {
  if (!source || !target || target.dead || target.isStaticNpc) return false;
  if (target.unstoppable || target.ccImmune || target.invulnerable) return false;

  const curPos = battle.getTankPosAt ? battle.getTankPosAt(target, Date.now()) : { x: target.x, y: target.y };
  const sx = Math.round(curPos.x);
  const sy = Math.round(curPos.y);
  let destX = sx;
  let destY = sy;

  if (mode === 'pull') {
    const vx = source.x - sx;
    const vy = source.y - sy;
    const dist = Math.hypot(vx, vy);
    if (dist <= 76) return false;
    const pullDist = Math.min(distance, Math.max(0, dist - 72));
    const land = traceWalkableDash(battle, sx, sy, sx + (vx / dist) * pullDist, sy + (vy / dist) * pullDist, pullDist, target.id);
    destX = land.x;
    destY = land.y;
  } else {
    const vx = sx - source.x;
    const vy = sy - source.y;
    const dist = Math.hypot(vx, vy) || 1;
    const land = traceWalkableDash(battle, sx, sy, sx + (vx / dist) * distance, sy + (vy / dist) * distance, distance, target.id);
    destX = land.x;
    destY = land.y;
  }

  const moved = Math.hypot(destX - sx, destY - sy);
  if (moved < 12) return false;

  if (target.isTank) cancelChannel(battle, target);
  emitDisplacement(battle, target, sx, sy, destX, destY, 850, 1, frame, mode === 'throw');
  return true;
}

/**
 * Collect valid targets inside a circle.
 */
function findTargetsInArea(battle, caster, cx, cy, radius, includeAllies = false) {
  const out = [];
  const tankReachSq = (radius + 36) * (radius + 36);
  const npcReachSq = (radius + 40) * (radius + 40);
  const isFfa = battle.mode === 'happy';

  for (const t of battle.tanks.values()) {
    if (t.dead || t.disappeared) continue;
    const isAlly = !isFfa && t.camp === caster.camp;
    if (includeAllies ? !isAlly : isAlly || t.id === caster.id) continue;
    const dSq = (t.x - cx) * (t.x - cx) + (t.y - cy) * (t.y - cy);
    if (dSq <= tankReachSq) out.push(t);
  }

  if (!includeAllies) {
    for (const npc of battle.aiNpcs.values()) {
      if (npc.dead || npc.isTrap || npc.isHostage || npc.isAiDoor || npc.isPveHazard || npc.damageImmune) continue;
      if (isFfa ? npc.ownerId === caster.id : npc.camp === caster.camp) continue;
      const dSq = (npc.x - cx) * (npc.x - cx) + (npc.y - cy) * (npc.y - cy);
      if (dSq <= npcReachSq) out.push(npc);
    }
    for (const npc of battle.staticNpcs.values()) {
      if (npc.dead || !npc.isDestructible || npc.isPveGate || npc.damageImmune) continue;
      if (npc.camp !== 0 && npc.camp === caster.camp) continue;
      const halfW = (npc.width || 72) * 0.5;
      const halfH = (npc.height || 72) * 0.5;
      const clx = Math.max(npc.x - halfW, Math.min(cx, npc.x + halfW));
      const cly = Math.max(npc.y - halfH, Math.min(cy, npc.y + halfH));
      const dSq = (cx - clx) * (cx - clx) + (cy - cly) * (cy - cly);
      if (dSq <= radius * radius) out.push(npc);
    }
  }
  return out;
}

/**
 * Find enemy targets along a beam / line segment.
 */
function findTargetsInLine(battle, caster, ax, ay, bx, by, halfWidth = 48) {
  const out = [];
  const isFfa = battle.mode === 'happy';
  for (const t of battle.tanks.values()) {
    if (t.dead || t.disappeared || t.id === caster.id) continue;
    if (!isFfa && t.camp === caster.camp) continue;
    if (distPointToSegmentSq(t.x, t.y, ax, ay, bx, by) <= (halfWidth + 36) * (halfWidth + 36)) {
      out.push(t);
    }
  }
  for (const npc of battle.aiNpcs.values()) {
    if (npc.dead || npc.isTrap || npc.isHostage || npc.isAiDoor || npc.isPveHazard || npc.damageImmune) continue;
    if (isFfa ? npc.ownerId === caster.id : npc.camp === caster.camp) continue;
    if (distPointToSegmentSq(npc.x, npc.y, ax, ay, bx, by) <= (halfWidth + 40) * (halfWidth + 40)) {
      out.push(npc);
    }
  }
  for (const npc of battle.staticNpcs.values()) {
    if (npc.dead || !npc.isDestructible || npc.isPveGate || npc.damageImmune) continue;
    if (npc.camp !== 0 && npc.camp === caster.camp) continue;
    const hw = (npc.width || 72) * 0.5 + halfWidth;
    const hh = (npc.height || 72) * 0.5 + halfWidth;
    if (segmentIntersectsAABB(ax, ay, bx, by, npc.x - hw, npc.y - hh, npc.x + hw, npc.y + hh) !== null) {
      out.push(npc);
    }
  }
  return out;
}

/**
 * Exact Liang-Barsky / slab ray-segment vs AABB intersection.
 * Returns parametric entry t in [0, 1] or null if disjoint.
 */
function segmentIntersectsAABB(x1, y1, x2, y2, minX, minY, maxX, maxY) {
  let tmin = 0;
  let tmax = 1;
  const dx = x2 - x1;
  const dy = y2 - y1;
  if (Math.abs(dx) < 1e-8) {
    if (x1 < minX || x1 > maxX) return null;
  } else {
    const invD = 1 / dx;
    let t1 = (minX - x1) * invD;
    let t2 = (maxX - x1) * invD;
    if (t1 > t2) { const tmp = t1; t1 = t2; t2 = tmp; }
    if (t1 > tmin) tmin = t1;
    if (t2 < tmax) tmax = t2;
    if (tmin > tmax) return null;
  }
  if (Math.abs(dy) < 1e-8) {
    if (y1 < minY || y1 > maxY) return null;
  } else {
    const invD = 1 / dy;
    let t1 = (minY - y1) * invD;
    let t2 = (maxY - y1) * invD;
    if (t1 > t2) { const tmp = t1; t1 = t2; t2 = tmp; }
    if (t1 > tmin) tmin = t1;
    if (t2 < tmax) tmax = t2;
    if (tmin > tmax) return null;
  }
  return tmin;
}

function computeSkillRawDamage(caster, meta) {
  const atkStat =
    meta.harmType === 2
      ? caster.effectiveEgAttack || caster.effectiveAttack || 140
      : caster.effectiveAttack || 160;
  const scale = meta.damageScale > 0 ? meta.damageScale : meta.slot === 0 ? 1.0 : meta.slot === 2 ? 2.2 : 1.5;
  return Math.max(25, Math.round(atkStat * scale + (meta.flatDamage || 0)));
}

/**
 * Spawn a fan / spread of projectiles for multi-shot or map-ammo-enhanced fire.
 */
function fireProjectileSpread(battle, caster, cfg, fanCount, spreadRad, frame) {
  const baseAngle = Math.atan2(cfg.destY - cfg.y, cfg.destX - cfg.x);
  const projRange = Math.max(120, Math.hypot(cfg.destX - cfg.x, cfg.destY - cfg.y));
  for (let i = 0; i < fanCount; i++) {
    const off = fanCount === 1 ? 0 : (i - (fanCount - 1) / 2) * spreadRad;
    const ang = baseAngle + off;
    const bx = Math.round(clamp(cfg.x + Math.cos(ang) * projRange, 24, battle.map.width - 24));
    const by = Math.round(clamp(cfg.y + Math.sin(ang) * projRange, 24, battle.map.height - 24));
    spawnBullet(
      battle,
      {
        ...cfg,
        destX: fanCount === 1 ? cfg.destX : bx,
        destY: fanCount === 1 ? cfg.destY : by,
      },
      frame
    );
  }
}

/**
 * Execute all 15 authentic Commander / Guild Active Q Skills (Slots 4 / 13, #54 & #56).
 */
function executeCommanderSkill(battle, caster, slot, skillId, meta, qInfo, req, now, cdMs, localFrame) {
  const qEffect = (qInfo && qInfo.qEffect) || inferCommanderEffect(skillId, meta);
  const qLv = clamp((Number(skillId) % 10) || 1, 1, 9);
  const rawDestX = safeNum(req.m_destX, caster.x + 200);
  const rawDestY = safeNum(req.m_destY, caster.y);
  const targetId = Math.max(0, Math.round(safeNum(req.m_targetId, 0)));
  const dx = rawDestX - caster.x;
  const dy = rawDestY - caster.y;
  const dist = Math.hypot(dx, dy);
  const dirX = dist > 0.5 ? dx / dist : 1;
  const dirY = dist > 0.5 ? dy / dist : 0;
  const destX = Math.round(clamp(caster.x + dirX * Math.min(dist, 420), 24, battle.map.width - 24));
  const destY = Math.round(clamp(caster.y + dirY * Math.min(dist, 420), 24, battle.map.height - 24));

  const pickEnemyTarget = (maxR = 480, allowStatic = true) => {
    const isFfa = battle.mode === 'happy';
    if (targetId > 0) {
      const explicit = battle.getActor(targetId);
      if (
        explicit &&
        !explicit.dead &&
        !explicit.disappeared &&
        explicit.id !== caster.id &&
        (isFfa || explicit.camp !== caster.camp) &&
        (allowStatic || !explicit.isStaticNpc) &&
        Math.hypot(explicit.x - caster.x, explicit.y - caster.y) <= maxR + 60
      ) {
        return explicit;
      }
    }
    const candidates = findTargetsInArea(battle, caster, caster.x, caster.y, maxR, false).filter(
      (c) => allowStatic || !c.isStaticNpc
    );
    if (candidates.length === 0) return null;
    candidates.sort(
      (a, b) => Math.hypot(a.x - caster.x, a.y - caster.y) - Math.hypot(b.x - caster.x, b.y - caster.y)
    );
    return candidates[0];
  };

  // Pre-validate target & root guards BEFORE burning cooldown or emitting skillVec!
  if (qEffect === 'blink' && caster.rooted) {
    return false;
  }
  let prePickedEnemy = null;
  if (qEffect === 'dot_true' || qEffect === 'weaken') {
    prePickedEnemy = pickEnemyTarget(480, false);
    if (!prePickedEnemy) return false;
  } else if (qEffect === 'smite') {
    prePickedEnemy = pickEnemyTarget(480, false); // Tanks & AI NPCs only — never static buildings/towers!
    if (!prePickedEnemy) return false;
  }

  // Emit visual skill cast
  localFrame.skillVec.push({
    m_nCasterId: caster.id,
    m_nTargetId: prePickedEnemy ? prePickedEnemy.id : targetId,
    m_nSkillId: skillId,
    m_StartX: safeInt16(caster.x),
    m_StartY: safeInt16(caster.y),
    m_x: safeInt16(destX),
    m_y: safeInt16(destY),
    m_isReady: 0,
    m_nCount: 1,
  });

  // Sync cooldown (1572) — invuln (Kim Cang) sets recast swap 511210 with 1000ms lock first
  if (qEffect === 'invuln') {
    triggerSlotSwap(battle, caster, slot, skillId, 511210, 3000, cdMs, {
      kind: 'cancel_stasis',
      recastLockMs: 1000,
    });
  } else {
    caster.cooldowns[slot] = now + cdMs;
    if (!caster.isBot) {
      battle.sendTo(caster.id, 'TankMessage.SyncSkillCooltime', {
        m_nPropData: {
          nPropsId: skillId,
          bSlotno: slot,
          iCount: -1,
          nEndTime: msToU64Words(now + cdMs),
          nCountCoolTime: { lowpart: 0, hipart: 0 },
        },
        m_nOwnerId: caster.id,
      });
    }
  }

  switch (qEffect) {
    case 'heal_haste': {
      // 1100 / 510101 Mưa Sương: Heal 15% maxHP + +30% speed (510110) to self & nearby allies (192px)
      const allies = [caster, ...findTargetsInArea(battle, caster, caster.x, caster.y, 192, true)];
      const seen = new Set();
      for (const a of allies) {
        if (!a || a.dead || seen.has(a.id)) continue;
        seen.add(a.id);
        battle.applyHeal(caster, a, Math.max(120, Math.round((a.maxHp || 1500) * 0.15)), localFrame);
        applyBuff(battle, a, 510110, caster.id, 2500);
      }
      break;
    }
    case 'shield': {
      // 1500 / 510201..510209 Khiên Thép: Shield 10% maxHP + 440..792 (Lv1..9) via single per-buff shield
      const flatShield = 440 + (qLv - 1) * 44;
      const shAmt = Math.round((caster.maxHp || 1800) * 0.1 + flatShield);
      applyShieldBuff(battle, caster, 510201, shAmt, caster.id, 10000, localFrame);
      break;
    }
    case 'triple_burst': {
      // 1800 / 510301 Liên Xạ: 6s duration-based triple-burst normal shots (guild_combat.py:155, 239)
      applyBuff(battle, caster, 510301, caster.id, 6000);
      break;
    }
    case 'triple_spread': {
      // 1900 / 510401 Tán Xạ: 6s duration-based triple-fan scatter shots (guild_combat.py:155, 239)
      applyBuff(battle, caster, 510401, caster.id, 6000);
      break;
    }
    case 'dot_true': {
      // 2000 / 510601..510609 Chảy Máu / Mất Máu: 5s level-scaled true DoT (3% maxHP/s) + wound anti-heal 510610
      applyBuff(battle, prePickedEnemy, 510600 + qLv, caster.id, 5000);
      applyBuff(battle, prePickedEnemy, 510610, caster.id, 5000);
      break;
    }
    case 'cleanse': {
      // 2300 / 510701 Thanh Tẩy: usable while stunned! Clear debuffs + 3s CC-immune + 50% DR
      clearBuffs(battle, caster, true, false);
      applyBuff(battle, caster, 510711, caster.id, 3000);
      applyBuff(battle, caster, 510720, caster.id, 3000);
      break;
    }
    case 'weaken': {
      // 2400 / 510801..510809 Suy Yếu: level-scaled 5 debuffs (-fireRate, -atk, -egAtk, -speed, +15% dmg taken 51084x)
      applyBuff(battle, prePickedEnemy, 510800 + qLv, caster.id, 3000);
      applyBuff(battle, prePickedEnemy, 510810 + qLv, caster.id, 3000);
      applyBuff(battle, prePickedEnemy, 510820 + qLv, caster.id, 3000);
      applyBuff(battle, prePickedEnemy, 510830 + qLv, caster.id, 3000);
      applyBuff(battle, prePickedEnemy, 510840 + qLv, caster.id, 3000);
      break;
    }
    case 'amp': {
      // 2600 / 510901 Bất Bại / Cường Hóa: +30% atk/dmg boost for 6s
      applyBuff(battle, caster, 510901, caster.id, 6000);
      applyBuff(battle, caster, 510911, caster.id, 6000);
      break;
    }
    case 'knockback_haste': {
      // 2700 / 511101 Bão Táp: self haste (511101) + ghost (511111) + pure 240px AoE knockback + 3s slow (511113)
      applyBuff(battle, caster, 511101, caster.id, 4000);
      applyBuff(battle, caster, 511111, caster.id, 2000);
      for (const v of findTargetsInArea(battle, caster, caster.x, caster.y, 240, false)) {
        if (!v.dead) {
          applyKnockbackOrPull(battle, caster, v, 'knockback', 240, localFrame);
          applyBuff(battle, v, 511113, caster.id, 3000);
        }
      }
      break;
    }
    case 'invuln': {
      // 2750 / 511201 Kim Cang Bất Hoại: authentic stasis + invuln + slot swap + 1s recast lock (511201..511204)
      applyBuff(battle, caster, 511201, caster.id, 3000);
      applyBuff(battle, caster, 511202, caster.id, 3000);
      applyBuff(battle, caster, 511203, caster.id, 3000);
      applyBuff(battle, caster, 511204, caster.id, 1000);
      break;
    }
    case 'stealth': {
      // 2900 / 510501..510509 Ẩn Thân: authentic 12s level-scaled stealth + ambush bonus
      caster._stealthAmbushBonus = 1.35;
      applyBuff(battle, caster, 510500 + qLv, caster.id, 12000);
      break;
    }
    case 'blink': {
      // 3000 / 511001 Đột Kích: 288px wall-crossing Flash/Blink via 1606
      const land = findBlinkLanding(battle, caster.x, caster.y, destX, destY, 288, caster.id);
      caster.x = land.x;
      caster.y = land.y;
      caster.motion = null;
      battle.broadcast('MovementMessage.NotifyTownPortal', {
        m_sceneId: battle.sceneId,
        m_oid: caster.id,
        m_x: safeInt16(land.x),
        m_y: safeInt16(land.y),
      });
      break;
    }
    case 'cdr_e': {
      // 3300 / 511301 Tăng Tốc Nạp: -10s cooldown on slot 1 (E) ONLY + sync 1572 (no R touch, no Pickup-414 30102!)
      const s = 1;
      let changed = false;
      if (caster.cooldowns && caster.cooldowns[s] > now) {
        caster.cooldowns[s] = Math.max(now, caster.cooldowns[s] - 10000);
        changed = true;
      }
      if (caster.slotCharges instanceof Map && caster.slotCharges.has(s)) {
        const sc = caster.slotCharges.get(s);
        if (sc.charges < sc.maxCharges && sc.nextRechargeAt > now) {
          sc.nextRechargeAt = Math.max(now, sc.nextRechargeAt - 10000);
          if (sc.nextRechargeAt <= now) {
            sc.charges = Math.min(sc.maxCharges, sc.charges + 1);
            sc.nextRechargeAt = sc.charges < sc.maxCharges ? now + sc.rechargeMs : 0;
          }
          changed = true;
        }
      }
      if (changed && !caster.isBot && caster.skills && caster.skills[s]) {
        const chWire = getSlotChargeWire(caster, s, now);
        battle.sendTo(caster.id, 'TankMessage.SyncSkillCooltime', {
          m_nPropData: {
            nPropsId: caster.skills[s],
            bSlotno: s,
            iCount: chWire.iCount,
            nEndTime: caster.cooldowns[s] > now ? msToU64Words(caster.cooldowns[s]) : { lowpart: 0, hipart: 0 },
            nCountCoolTime: chWire.nCountCoolTime,
          },
          m_nOwnerId: caster.id,
        });
      }
      break;
    }
    case 'execute': {
      // 3100 / 511401 Trảm Sát: 20% missing HP true AoE around caster/dest
      for (const v of findTargetsInArea(battle, caster, caster.x, caster.y, 240, false)) {
        const missing = Math.max(0, (v.maxHp || 1500) - (v.hp || 0));
        const dmg = Math.max(180, Math.round(missing * 0.2));
        battle.applyDamage(caster, v, dmg, { skillId, harmType: 4, canCrit: false, frame: localFrame });
      }
      break;
    }
    case 'smite': {
      // 3200 / 511501 Trừng Trị: 2000 true dmg to AI NPC, or 5% maxHP true dmg + VFX 511501 + -50% slow 511511 on enemy tank!
      const dmg = prePickedEnemy.isTank
        ? Math.max(100, Math.round((prePickedEnemy.maxHp || 1800) * 0.05))
        : 2000;
      battle.applyDamage(caster, prePickedEnemy, dmg, { skillId, harmType: 4, canCrit: false, frame: localFrame });
      if (!prePickedEnemy.dead) {
        applyBuff(battle, prePickedEnemy, 511501, caster.id, 500);
        if (prePickedEnemy.isTank) {
          applyBuff(battle, prePickedEnemy, 511511, caster.id, 2000);
        }
      }
      break;
    }
    default: {
      // Fallback: heal + speed buff
      battle.applyHeal(caster, caster, Math.max(150, Math.round((caster.maxHp || 1800) * 0.15)), localFrame);
      applyBuff(battle, caster, 510110, caster.id, 2500);
      break;
    }
  }
  return true;
}

function inferCommanderEffect(skillId, meta) {
  const id = Number(skillId);
  const map = {
    510101: 'heal_haste', 510201: 'shield', 510301: 'triple_burst', 510401: 'triple_spread',
    510501: 'stealth', 510601: 'dot_true', 510701: 'cleanse', 510801: 'weaken',
    510901: 'amp', 511001: 'blink', 511101: 'knockback_haste', 511201: 'invuln',
    511301: 'cdr_e', 511401: 'execute', 511501: 'smite',
  };
  if (map[id]) return map[id];
  // Level variants 510101..511509 share the same prefix (Math.floor(id / 10) * 10 + 1)
  const baseId = Math.floor(id / 10) * 10 + 1;
  if (map[baseId]) return map[baseId];
  if (meta && meta.isBlink) return 'blink';
  if (meta && meta.isCleanse) return 'cleanse';
  return 'heal_haste';
}

/**
 * Execute a skill request (slot 0 normal fire, 1 E, 2 Space, 10 R, 4/13 Commander/Guild Q).
 */
function castSkill(battle, caster, req, frame = null) {
  if (!battle.started || battle.ended || !caster || caster.dead || !req) return false;
  let slot = Math.round(safeNum(req.m_soltNo !== undefined ? req.m_soltNo : req.slot, 0));
  if (slot < 0 || slot > 20) return false;

  // Map Guild/Commander Q slot 13 <-> 4 transparently
  if (slot === 13 && !(caster.skills && caster.skills[13]) && caster.skills && caster.skills[4]) {
    slot = 4;
  }

  const activeSwap = caster.slotSwaps instanceof Map ? caster.slotSwaps.get(slot) : null;
  // Authentic World Boss 8-Energy Super Beam replacement on slot 1 (1020099)
  if (
    slot === 1 &&
    activeSwap &&
    activeSwap.kind === 'wb_beam' &&
    typeof battle.castWorldBossSuperBeam === 'function'
  ) {
    if (caster.stunned || caster.silenced || caster.disappeared) return false;
    const localFrame = frame || battle._newFrame();
    const ok = battle.castWorldBossSuperBeam(caster, req, localFrame);
    if (ok && !frame) battle.flushFrame(localFrame);
    return ok;
  }

  const skillId = activeSwap
    ? activeSwap.recastSkillId
    : (caster.skills && caster.skills[slot]) || (caster.skills && caster.skills[0]);
  if (!skillId) return false;

  const meta = resolveSkillMeta(battle.gameData, skillId, slot);
  const tankKit = getResolvedTankKit(battle.gameData, caster.tankId);

  // Handle active Recall channel: ignore duplicate B press, cancel recall on any other skill cast
  if (caster.activeChannel && caster.activeChannel.kind === 'recall') {
    if (meta.isRecall) return false;
    cancelChannel(battle, caster);
  }

  // Block casts during Death round-end intermission freeze!
  if (battle.roundTransitioning) return false;

  const isCancelStasis = Boolean(activeSwap && activeSwap.kind === 'cancel_stasis');
  // Disappeared (untargetable/stasis) casters cannot attack or cast skills except cancel_stasis / rewind
  if (caster.disappeared && !(activeSwap && (activeSwap.kind === 'cancel_stasis' || activeSwap.kind === 'rewind'))) {
    return false;
  }
  // CC & banBits checks (0:1, 1:2, 2:4, 10:8, 4/13:16)
  if (caster.stunned && !meta.useInStun && !isCancelStasis) return false;
  if (slot !== 0 && caster.silenced && !meta.useInStun && !isCancelStasis) return false;
  if (caster.banBits) {
    const slotBit = { 0: 1, 1: 2, 2: 4, 10: 8, 4: 16, 13: 16 }[slot] || 0;
    if (slotBit && (caster.banBits & slotBit) !== 0 && !meta.useInStun) return false;
  }

  const now = Date.now();
  const readyAt = (caster.cooldowns && caster.cooldowns[slot]) || 0;
  if (now < readyAt - 80) return false;

  // Multi-charge slot gate: require at least 1 charge when not in stage-2 recast
  const chargeSlot =
    !activeSwap && slot !== 0 && caster.slotCharges instanceof Map ? caster.slotCharges.get(slot) : null;
  if (chargeSlot && chargeSlot.charges <= 0) {
    return false;
  }

  if (!activeSwap && !caster.godMode && caster.maxMp > 0 && meta.mpCost > 0 && caster.mp < meta.mpCost) {
    // Ammo-reload tanks (TimeGoddess 10000113 / Falcon 10000104) start 1s auto-reload when out of ammo
    const cTid = Number(caster.tankId || 0);
    if ((cTid === 10000113 || cTid === 10000104) && !caster._reloadEndAt) {
      caster._reloadEndAt = now + 1000;
    }
    return false;
  }

  // Cooldown computation
  let cdMs;
  if (slot === 0) {
    cdMs = caster.godMode ? 160 : Math.max(200, caster.fireRate || 500);
  } else {
    const isQSlot = slot === 4 || slot === 13;
    const effCdr = clamp((caster.skillCdRate || 0) + (isQSlot ? (caster.guildSkillCdr || 0) : 0), 0, 0.65);
    cdMs = caster.godMode
      ? 500
      : Math.max(600, Math.round(meta.coolTimeMs * (1 - effCdr)));
  }
  if (!caster.cooldowns) caster.cooldowns = {};

  const localFrame = frame || battle._newFrame();

  // Check if this is a Stage-2 Recast on a swapped slot (1579)!
  if (activeSwap) {
    if (activeSwap.kind === 'cancel_stasis') {
      for (const bid of [511201, 511202, 511203, 511204, 1]) {
        removeBuffByTemplate(battle, caster, bid, localFrame);
      }
      restoreSlotSwap(battle, caster, slot, true);
      if (!frame) battle.flushFrame(localFrame);
      return true;
    }

    // Break stealth & respawn shield on offensive Stage-2 recast + apply ambush bonus!
    const wasStealthed2 = Boolean(caster.stealthed);
    const ambush2 = wasStealthed2
      ? clamp(Number(caster._stealthAmbushBonus || (tankKit && tankKit.passive && tankKit.passive.stealthAmbushBonus) || 1.35), 1.2, 2.0)
      : 1.0;
    if (wasStealthed2) {
      caster._stealthAmbushBonus = 0;
      for (const [instId, inst] of Array.from(caster.buffs.entries())) {
        if (inst.meta && inst.meta.category === 'stealth') {
          removeBuff(battle, caster, instId, localFrame);
        }
      }
    }
    removeBuffByTemplate(battle, caster, 1, localFrame);

    const sb2 = (tankKit && tankKit.slotBehaviors && tankKit.slotBehaviors[String(slot)]) || {};
    const execCfg2 = sb2.execute && sb2.execute.enabled ? sb2.execute : null;
    const chainCfg2 = sb2.chainLightning && sb2.chainLightning.enabled ? sb2.chainLightning : null;

    const rawDestX2 = safeNum(req.m_destX, caster.x + 200);
    const rawDestY2 = safeNum(req.m_destY, caster.y);
    const dx2 = rawDestX2 - caster.x;
    const dy2 = rawDestY2 - caster.y;
    const dist2 = Math.hypot(dx2, dy2);
    const dirX2 = dist2 > 0.5 ? dx2 / dist2 : 1;
    const dirY2 = dist2 > 0.5 ? dy2 / dist2 : 0;
    const destX2 = Math.round(clamp(caster.x + dirX2 * Math.min(dist2, 420), 24, battle.map.width - 24));
    const destY2 = Math.round(clamp(caster.y + dirY2 * Math.min(dist2, 420), 24, battle.map.height - 24));

    localFrame.skillVec.push({
      m_nCasterId: caster.id,
      m_nTargetId: Math.round(safeNum(req.m_targetId, 0)),
      m_nSkillId: activeSwap.recastSkillId,
      m_StartX: safeInt16(caster.x),
      m_StartY: safeInt16(caster.y),
      m_x: safeInt16(destX2),
      m_y: safeInt16(destY2),
      m_isReady: getSkillVecReadyFlag(activeSwap.recastSkillId),
      m_nCount: 1,
    });

    // Apply any authentic et=76 self-buffs or et=52 SceneItems declared on the Stage-2 recast skill
    if (Array.isArray(meta.selfBuffIds) && meta.selfBuffIds.length > 0) {
      for (const sbid of meta.selfBuffIds) {
        const bm = resolveBuffMeta(battle.gameData, sbid);
        applyBuff(battle, caster, sbid, caster.id, clamp(bm.persistTimeMs > 0 ? bm.persistTimeMs : 2500, 800, 8000));
      }
    }
    if (Array.isArray(meta.sceneItemIds) && meta.sceneItemIds.length > 0 && typeof battle.spawnSceneItem === 'function') {
      const sDur2 = clamp(meta.groundZoneDurationMs || 3000, 1500, 10000);
      for (const pid of meta.sceneItemIds) {
        battle.spawnSceneItem(pid, destX2, destY2, {
          camp: caster.camp,
          ownerId: caster.id,
          isZoneMarker: true,
          expireAt: now + sDur2,
        });
      }
    }

    const recastDmg = Math.round(computeSkillRawDamage(caster, meta) * 1.15 * ambush2);
    const applyRecastHit = (v, dmgBase) => {
      const finalDmg = execCfg2 ? computeExecuteBonusDamage(dmgBase, v, execCfg2) : dmgBase;
      const dealt = battle.applyDamage(caster, v, finalDmg, {
        skillId: activeSwap.recastSkillId,
        harmType: meta.harmType,
        canCrit: false,
        frame: localFrame,
      });
      if (chainCfg2 && dealt > 0) {
        applyChainLightning(battle, caster, v, finalDmg, chainCfg2, activeSwap.recastSkillId, meta.harmType, localFrame);
      }
      if (!v.dead) {
        for (const bid of meta.buffIds) {
          const bMeta = resolveBuffMeta(battle.gameData, bid);
          if (bMeta.aspect < 0) applyBuff(battle, v, bid, caster.id);
        }
      }
    };

    const rKind = String(activeSwap.kind || 'recast').toLowerCase();
    if (rKind === 'rewind') {
      // Phase 5 Time Rewind: snap back to saved snapshot (markX, markY) via 1606 & restore lost HP!
      const land = findBlinkLanding(battle, caster.x, caster.y, activeSwap.markX, activeSwap.markY, 1200, caster.id);
      caster.x = land.x;
      caster.y = land.y;
      caster.motion = null;
      battle.broadcast('MovementMessage.NotifyTownPortal', {
        m_sceneId: battle.sceneId,
        m_oid: caster.id,
        m_x: safeInt16(land.x),
        m_y: safeInt16(land.y),
      });
      clearBuffs(battle, caster, true, false);
      const lostHp = Math.max(0, (activeSwap.markHp || caster.hp) - caster.hp);
      const restoreAmt = Math.max(Math.round(caster.maxHp * 0.08), Math.round(lostHp * (activeSwap.healRatio || 0.5)));
      battle.applyHeal(caster, caster, restoreAmt, localFrame);
      for (const v of findTargetsInArea(battle, caster, land.x, land.y, 130, false)) {
        applyRecastHit(v, Math.round(recastDmg * 0.75));
      }
    } else if (rKind === 'recall_mark' || rKind === 'recall' || rKind === 'blink_back') {
      const land = findBlinkLanding(battle, caster.x, caster.y, activeSwap.markX, activeSwap.markY, 960, caster.id);
      caster.x = land.x;
      caster.y = land.y;
      caster.motion = null;
      battle.broadcast('MovementMessage.NotifyTownPortal', {
        m_sceneId: battle.sceneId,
        m_oid: caster.id,
        m_x: safeInt16(land.x),
        m_y: safeInt16(land.y),
      });
      for (const v of findTargetsInArea(battle, caster, land.x, land.y, 130, false)) {
        applyRecastHit(v, Math.round(recastDmg * 0.75));
      }
    } else if (rKind === 'phoenix_dash2' || Number(activeSwap.recastSkillId) === 334023) {
      // Authentic Phoenix Stage-2 Dash (334023): wings buff 334210 + 3 burning fire trails 334241 + energy dash damage!
      const cur2 = battle.getTankPosAt ? battle.getTankPosAt(caster, now) : { x: caster.x, y: caster.y };
      const sx = Math.round(cur2.x);
      const sy = Math.round(cur2.y);
      const land = traceWalkableDash(battle, sx, sy, destX2, destY2, 432, caster.id);
      const dDur = emitDisplacement(battle, caster, sx, sy, land.x, land.y, 650, 3, localFrame);
      applyBuff(battle, caster, 334210, caster.id, Math.max(600, dDur + 250));
      const egAtk = caster.effectiveEgAttack || caster.effectiveAttack || 180;
      const dashDmg = Math.max(40, Math.round(egAtk * 1.38 * ambush2));
      const trailDmg = Math.max(25, Math.round(egAtk * 0.91));
      if (typeof battle.spawnSceneItem === 'function') {
        for (const frac of [0.25, 0.55, 0.85]) {
          const tx = Math.round(sx + (land.x - sx) * frac);
          const ty = Math.round(sy + (land.y - sy) * frac);
          battle.spawnSceneItem(334241, tx, ty, {
            camp: caster.camp,
            ownerId: caster.id,
            isZoneMarker: true,
            expireAt: now + 3000,
          });
          battle.activeZones.push({
            casterId: caster.id,
            camp: caster.camp,
            skillId: 334023,
            isLine: false,
            isHealZone: false,
            isChannel: false,
            startX: tx,
            startY: ty,
            x: tx,
            y: ty,
            radius: 78,
            damage: trailDmg,
            healAmt: 0,
            harmType: 2,
            buildingAmend: 100,
            lifesteal: 0,
            buffIds: [334251, 334111],
            remainingTicks: 3,
            intervalMs: 900,
            nextTickAt: now + 900,
          });
        }
      }
      const hitSet2 = new Set([
        ...findTargetsInLine(battle, caster, sx, sy, land.x, land.y, 56),
        ...findTargetsInArea(battle, caster, land.x, land.y, 110, false),
      ]);
      for (const v of hitSet2) {
        battle.applyDamage(caster, v, dashDmg, {
          skillId: 334023,
          harmType: 2,
          canCrit: false,
          frame: localFrame,
        });
        if (!v.dead) applyBuff(battle, v, 334111, caster.id, 2000);
      }
    } else if (rKind === 'pull' || rKind === 'dash_pull') {
      const cur2 = battle.getTankPosAt ? battle.getTankPosAt(caster, now) : { x: caster.x, y: caster.y };
      const sx = Math.round(cur2.x);
      const sy = Math.round(cur2.y);
      const land = traceWalkableDash(battle, sx, sy, destX2, destY2, 340, caster.id);
      emitDisplacement(battle, caster, sx, sy, land.x, land.y, 1150, 3, localFrame);
      for (const v of findTargetsInArea(battle, caster, land.x, land.y, 160, false)) {
        applyRecastHit(v, recastDmg);
        if (!v.dead) applyKnockbackOrPull(battle, caster, v, 'pull', 180, localFrame);
      }
    } else {
      // Follow-up dash / stab burst
      const cur2 = battle.getTankPosAt ? battle.getTankPosAt(caster, now) : { x: caster.x, y: caster.y };
      const sx = Math.round(cur2.x);
      const sy = Math.round(cur2.y);
      const land = traceWalkableDash(battle, sx, sy, destX2, destY2, 340, caster.id);
      emitDisplacement(battle, caster, sx, sy, land.x, land.y, 1150, 3, localFrame);
      for (const v of findTargetsInArea(battle, caster, land.x, land.y, 140, false)) {
        applyRecastHit(v, recastDmg);
      }
    }

    restoreSlotSwap(battle, caster, slot, true);
    if (!frame) battle.flushFrame(localFrame);
    return true;
  }

  // Commander / Guild Active Q Skill (Slot 4 or 13 — all 15 authentic Q groups!)
  if (slot === 4 || slot === 13) {
    const qInfo =
      battle.gameData && typeof battle.gameData.getCommanderSkill === 'function'
        ? battle.gameData.getCommanderSkill(skillId)
        : null;
    const ok = executeCommanderSkill(battle, caster, slot, skillId, meta, qInfo, req, now, cdMs, localFrame);
    if (ok && !frame) battle.flushFrame(localFrame);
    return ok;
  }

  // Authentic Recall / Về thành (B key, Slot 12 -> skill 408/410, FX via 409: fxstart_huicheng01 -> 6s -> teleport + fxstart_huicheng02)
  if (meta.isRecall) {
    const curPos = battle.getTankPosAt ? battle.getTankPosAt(caster, now) : { x: caster.x, y: caster.y };
    caster.x = Math.round(curPos.x);
    caster.y = Math.round(curPos.y);
    caster.motion = null;
    caster.dir = 8;
    battle.broadcast('MovementMessage.NotifyStopMove', {
      m_sceneId: battle.sceneId,
      m_oid: caster.id,
      m_x: safeInt16(caster.x),
      m_y: safeInt16(caster.y),
    });
    const recallMs = clamp(Number(meta.readyTimeMs || 6000), 1500, 8000);
    const cdEnd = now + Math.max(1000, cdMs);
    caster.cooldowns[slot] = cdEnd;
    if (!caster.isBot) {
      battle.sendTo(caster.id, 'TankMessage.SyncSkillCooltime', {
        m_nPropData: {
          nPropsId: skillId,
          bSlotno: slot,
          iCount: -1,
          nEndTime: msToU64Words(cdEnd),
          nCountCoolTime: { lowpart: 0, hipart: 0 },
        },
        m_nOwnerId: caster.id,
      });
    }
    caster.activeChannel = {
      skillId: 409,
      sourceSkillId: skillId,
      kind: 'recall',
      startAt: now,
      endAt: now + recallMs,
      x: caster.x,
      y: caster.y,
    };
    localFrame.skillVec.push({
      m_nCasterId: caster.id,
      m_nTargetId: caster.id,
      m_nSkillId: 409,
      m_StartX: safeInt16(caster.x),
      m_StartY: safeInt16(caster.y),
      m_x: safeInt16(caster.x),
      m_y: safeInt16(caster.y),
      m_isReady: 1,
      m_nCount: 1,
    });
    if (!frame) battle.flushFrame(localFrame);
    return true;
  }

  // Extract authentic per-tank slot behavior from tank_kits.json (#36/#66) / ICONIC_TANK_KITS
  const sb = (tankKit && tankKit.slotBehaviors && tankKit.slotBehaviors[String(slot)]) || {};
  const rewindCfg = sb.rewind && sb.rewind.enabled ? sb.rewind : null;
  const swapSpec =
    slot !== 0 && rewindCfg
      ? {
          recastSkillId: resolveValidSwapSkillId(
            battle.gameData,
            Number(rewindCfg.swapSkillId || (sb.recastSwap && sb.recastSwap.swapSkillId) || skillId),
            skillId
          ),
          windowMs: clamp(Number(rewindCfg.windowMs || 4500), 1500, 10000),
          kind: 'rewind',
          healRatio: clamp(
            safeNum(rewindCfg.healLostHpRatio !== undefined ? rewindCfg.healLostHpRatio : rewindCfg.healRatio, 0.55),
            0.25,
            0.85
          ),
        }
      : slot !== 0 && sb.recastSwap && sb.recastSwap.enabled && Number(sb.recastSwap.swapSkillId) > 0
      ? {
          recastSkillId: resolveValidSwapSkillId(battle.gameData, Number(sb.recastSwap.swapSkillId), skillId),
          windowMs: clamp(Number(sb.recastSwap.windowMs || 4500), 1500, 10000),
          kind: sb.recastSwap.style || 'recast',
        }
      : null;

  let effectiveEndAt = now + cdMs;
  if (chargeSlot) {
    chargeSlot.charges = Math.max(0, chargeSlot.charges - 1);
    chargeSlot.rechargeMs = cdMs;
    if (!chargeSlot.nextRechargeAt || chargeSlot.nextRechargeAt <= now) {
      chargeSlot.nextRechargeAt = now + cdMs;
    }
    const interLockMs =
      chargeSlot.charges > 0
        ? Math.max(300, Math.min(cdMs, chargeSlot.stackCoolTimeMs || meta.stackCoolTimeMs || 1000))
        : Math.max(300, chargeSlot.nextRechargeAt - now);
    effectiveEndAt = now + interLockMs;
  }
  caster.cooldowns[slot] = effectiveEndAt;

  // Deduct MP (only for MP-using tanks!) & run authentic per-tank cast resource hooks
  const casterTid = Number(caster.tankId || 0);
  if (!caster.godMode && caster.maxMp > 0 && meta.mpCost > 0) {
    caster.mp = Math.max(0, caster.mp - meta.mpCost);
    localFrame.mpVec.push({ m_objId: caster.id, m_objMp: Math.round(caster.mp) });
    if ((casterTid === 10000113 || casterTid === 10000104) && caster.mp < meta.mpCost && !caster._reloadEndAt) {
      caster._reloadEndAt = now + 1000;
    }
  }
  if (caster.maxMp > 0 && slot !== 0) {
    if (casterTid === 10000104 && (slot === 1 || slot === 10)) {
      // Falcon dash/R instant magazine reload
      caster._reloadEndAt = 0;
      caster.mp = caster.maxMp;
      localFrame.mpVec.push({ m_objId: caster.id, m_objMp: Math.round(caster.mp) });
    } else if (casterTid === 10000111 && (slot === 2 || slot === 10)) {
      // Tsubasa: +25 MP on Space, +50 MP on R
      caster.mp = Math.min(caster.maxMp, caster.mp + (slot === 10 ? 50 : 25));
      localFrame.mpVec.push({ m_objId: caster.id, m_objMp: Math.round(caster.mp) });
    } else if (casterTid === 10000062 && (slot === 1 || slot === 2 || slot === 10)) {
      // Optimus Prime: +25 Rage on active skill cast
      caster.mp = Math.min(caster.maxMp, caster.mp + 25);
      localFrame.mpVec.push({ m_objId: caster.id, m_objMp: Math.round(caster.mp) });
    }
  }

  // Detect whether this cast itself grants stealth so we don't immediately strip it
  const grantsStealth = Boolean(
    (sb.stealth && sb.stealth.enabled) ||
      meta.buffIds.some((bid) => resolveBuffMeta(battle.gameData, bid).category === 'stealth')
  );

  // Stealth Ambush detection BEFORE breaking stealth!
  const wasStealthed = Boolean(caster.stealthed);
  const kitAmbush = Number(
    caster._stealthAmbushBonus ||
      (tankKit && tankKit.passive && tankKit.passive.stealthAmbushBonus) ||
      1.35
  );
  const ambushMult = !meta.isSelfBuff && !grantsStealth && wasStealthed ? clamp(kitAmbush, 1.2, 2.0) : 1.0;

  if (!meta.isSelfBuff && !grantsStealth) {
    if (wasStealthed) {
      caster._stealthAmbushBonus = 0;
      for (const [instId, inst] of Array.from(caster.buffs.entries())) {
        if (inst.meta && inst.meta.category === 'stealth') {
          removeBuff(battle, caster, instId, localFrame);
        }
      }
    }
    removeBuffByTemplate(battle, caster, 1, localFrame);
  }

  // Sync cooldown or trigger Stage-1 slot swap (1579)
  if (swapSpec) {
    triggerSlotSwap(battle, caster, slot, skillId, swapSpec.recastSkillId, swapSpec.windowMs, cdMs, {
      kind: swapSpec.kind,
      markX: caster.x,
      markY: caster.y,
      markHp: caster.hp,
      healRatio: swapSpec.healRatio || 0.55,
    });
  } else if (slot !== 0) {
    const chWire = getSlotChargeWire(caster, slot, now);
    const cdPayload = {
      m_nPropData: {
        nPropsId: skillId,
        bSlotno: slot,
        iCount: chWire.iCount,
        nEndTime: msToU64Words(effectiveEndAt),
        nCountCoolTime: chWire.nCountCoolTime,
      },
      m_nOwnerId: caster.id,
    };
    if (!caster.isBot) {
      battle.sendTo(caster.id, 'TankMessage.SyncSkillCooltime', cdPayload);
    }
    // Phase 6: Broadcast Space Ult CD (slot === 2) to teammates & spectators for BOTH humans AND bots!
    if (slot === 2) {
      battle.broadcast(
        'TankMessage.SyncSkillCooltime',
        cdPayload,
        (h) => h.accountOid !== caster.id && (h.isObserver || h.camp === caster.camp)
      );
    }
  }

  // Apply TankKit slotBehaviors enrichments (#36 schema: hook, stealth, summon, dash, beam, shield, heal, transform, volley)
  let kitPullBuffId = HOOK_BUFF;
  let kitHookBulletId = 0;
  let kitSummonCount = 1;
  let kitSummonMaxActive = 3;
  let kitSummonRole = '';
  let kitBeamWidth = 0;
  let kitBeamForced = false;
  let kitSpreadRad = 0;

  if (sb.hook && sb.hook.enabled) {
    meta.isPull = true;
    meta.isLink = true;
    meta.isProjectile = true;
    if (Number(sb.hook.bulletId) > 0) kitHookBulletId = Number(sb.hook.bulletId);
    if (Number(sb.hook.pullBuffId) > 0) kitPullBuffId = Number(sb.hook.pullBuffId);
    if (Number(sb.hook.pullSpeed) > 300) meta.bulletSpeed = clamp(Number(sb.hook.pullSpeed), 480, 1300);
  }
  if (sb.stealth && sb.stealth.enabled) {
    const stealthBid = Number(sb.stealth.buffId) || 30105;
    const stealthDur = clamp(Number(sb.stealth.durationMs || 4000), 1500, 12000);
    caster._stealthAmbushBonus = clamp(Number(sb.stealth.ambushBonus || kitAmbush || 1.35), 1.2, 2.0);
    applyBuff(battle, caster, stealthBid, caster.id, stealthDur);
  }
  if (sb.transform && sb.transform.enabled) {
    const tDur = clamp(Number(sb.transform.durationMs || 7000), 2500, 15000);
    const fx = getFxIndex();
    const outlooks = (fx.buff_rules && fx.buff_rules.outlook) || {};
    const cfgBid = Number(sb.transform.buffId || 0);
    const tBuff =
      (cfgBid > 0 && outlooks[String(cfgBid)] ? cfgBid : 0) ||
      TANK_TRANSFORM_OUTLOOK_BUFFS[Number(caster.tankId)] ||
      cfgBid ||
      30106;
    battle.applyHeal(caster, caster, Math.round(caster.maxHp * 0.16), localFrame);
    const tShieldBid = pickTankShieldBuffId(battle.gameData, sb, meta, 323301);
    applyShieldBuff(battle, caster, tShieldBid, Math.round(caster.maxHp * 0.18), caster.id, tDur, localFrame);
    applyBuff(battle, caster, tBuff, caster.id, tDur);
  }
  if (sb.shield && sb.shield.enabled) {
    const ratio = clamp(Number(sb.shield.amountRatio || 0.18), 0.05, 0.45);
    const sDur = clamp(Number(sb.shield.durationMs || 4500), 1500, 12000);
    const sShieldBid = pickTankShieldBuffId(battle.gameData, sb, meta, 323301);
    const recipients = sb.shield.teamAoe
      ? [caster, ...findTargetsInArea(battle, caster, caster.x, caster.y, 260, true)]
      : [caster];
    const seen = new Set();
    for (const r of recipients) {
      if (!r || r.dead || seen.has(r.id)) continue;
      seen.add(r.id);
      applyShieldBuff(battle, r, sShieldBid, Math.round((r.maxHp || 1500) * ratio), caster.id, sDur, localFrame);
    }
  }
  if (sb.heal && sb.heal.enabled) {
    const hRatio = clamp(Number(sb.heal.hpRatio || 0), 0, 0.5);
    const hFlat = Math.max(0, Number(sb.heal.flatHp || 0));
    const hRadius = clamp(Number(sb.heal.radius || 240), 120, 420);
    const recipients = sb.heal.teamAoe
      ? [caster, ...findTargetsInArea(battle, caster, caster.x, caster.y, hRadius, true)]
      : [caster];
    const seen = new Set();
    for (const r of recipients) {
      if (!r || r.dead || seen.has(r.id)) continue;
      seen.add(r.id);
      const amt = Math.round((r.maxHp || 1500) * hRatio + hFlat);
      if (amt > 0) battle.applyHeal(caster, r, amt, localFrame);
    }
  }
  if (sb.summon && sb.summon.enabled) {
    const kitNpc = Number(sb.summon.npcId || 0);
    const kitProp = Number(sb.summon.propId || 0);
    const fxItemsNow = (getFxIndex().items) || {};
    const validNpcNow = getValidAiNpcIds();
    const kitPropIsPureItem = kitProp > 0 && Boolean(fxItemsNow[String(kitProp)]) && !validNpcNow.has(kitProp);
    if (kitPropIsPureItem) {
      if (!Array.isArray(meta.sceneItemIds)) meta.sceneItemIds = [];
      if (!meta.sceneItemIds.includes(kitProp)) meta.sceneItemIds.push(kitProp);
      if (Number(sb.summon.durationMs) > 1000) {
        meta.groundZoneDurationMs = Math.max(meta.groundZoneDurationMs || 0, clamp(Number(sb.summon.durationMs), 2000, 15000));
      }
    }
    if (kitNpc > 0 || (kitProp > 0 && !kitPropIsPureItem)) {
      meta.isSummon = true;
      if (kitNpc > 0 && !meta.summonNpcId) meta.summonNpcId = kitNpc;
      if (kitProp > 0 && !kitPropIsPureItem && !meta.summonPropId) meta.summonPropId = kitProp;
      if (Number(sb.summon.durationMs) > 1000) meta.summonDurationMs = clamp(Number(sb.summon.durationMs), 2500, 25000);
      kitSummonCount = clamp(Number(sb.summon.count || 1), 1, 3);
      kitSummonMaxActive = clamp(Number(sb.summon.maxActive || 3), 1, 5);
      kitSummonRole = String(sb.summon.role || '').toLowerCase();
    }
  }
  if (sb.multiClone && sb.multiClone.enabled) {
    meta.isSummon = true;
    if (Number(sb.multiClone.npcId) > 0 && !meta.summonNpcId) meta.summonNpcId = Number(sb.multiClone.npcId);
    if (!meta.summonNpcId) meta.summonNpcId = 1601;
    kitSummonCount = clamp(Math.max(kitSummonCount, Number(sb.multiClone.count || 2)), 2, 3);
    kitSummonMaxActive = clamp(Math.max(kitSummonMaxActive, Number(sb.multiClone.maxActive || 3)), 2, 4);
    if (Number(sb.multiClone.durationMs) > 1000) meta.summonDurationMs = clamp(Number(sb.multiClone.durationMs), 3000, 20000);
    kitSummonRole = String(sb.multiClone.role || 'clone').toLowerCase();
  }
  const windwallCfg = sb.windwall && sb.windwall.enabled ? sb.windwall : null;
  const vortexCfg = sb.vortex && sb.vortex.enabled ? sb.vortex : null;
  const chainLightningCfg = sb.chainLightning && sb.chainLightning.enabled ? sb.chainLightning : null;
  const executeCfg = sb.execute && sb.execute.enabled ? sb.execute : null;
  const reversalCfg = sb.reversal && sb.reversal.enabled ? sb.reversal : null;
  const disappearCfg = sb.disappear && sb.disappear.enabled ? sb.disappear : null;
  const noCollideCfg = sb.noCollide && sb.noCollide.enabled ? sb.noCollide : null;
  const tornadoLiftCfg = sb.tornadoLift && sb.tornadoLift.enabled ? sb.tornadoLift : null;
  const energyPillarCfg = sb.energyPillar && sb.energyPillar.enabled ? sb.energyPillar : null;

  // Phase 6: Apply self-status kit buffs (BUFF_DISAPPEAR untargetability & NO_COLLIDE ghosting)
  if (disappearCfg) {
    const dBid = Number(disappearCfg.buffId) || 310302;
    const dDur = clamp(safeNum(disappearCfg.durationMs, 900), 400, 3500);
    applyBuff(battle, caster, dBid, caster.id, dDur);
  }
  if (noCollideCfg) {
    const ncBid = Number(noCollideCfg.buffId) || 309207;
    const ncDur = clamp(safeNum(noCollideCfg.durationMs, 3000), 800, 8000);
    applyBuff(battle, caster, ncBid, caster.id, ncDur);
  }
  if (reversalCfg) {
    const revBid = Number(reversalCfg.buffId) || 319311;
    if (!meta.buffIds.includes(revBid)) meta.buffIds.push(revBid);
  }
  if (sb.dash && sb.dash.enabled && !meta.isPull) {
    meta.isDash = true;
    meta.isBlink = meta.isBlink || Boolean(sb.dash.isBlink || sb.dash.wallCross);
    if (Number(sb.dash.distance) > 60) meta.dashDistance = clamp(Number(sb.dash.distance), 80, 560);
    if (Number(sb.dash.speed) > 300) meta.dashSpeed = clamp(Number(sb.dash.speed), 450, 1800);
    if (sb.dash.knockback) meta.isKnockback = true;
  }
  if (sb.beam && sb.beam.enabled && !meta.isDash && !meta.isSummon && !meta.isPull) {
    kitBeamForced = true;
    meta.isProjectile = false;
    kitBeamWidth = clamp(Number(sb.beam.width || 96) * 0.5, 44, 140);
    if (Number(sb.beam.range) > 150) meta.range = Math.max(meta.range, clamp(Number(sb.beam.range), 240, 820));
    if (Number(sb.beam.durationMs) >= 600) {
      meta.groundZoneDurationMs = Math.max(meta.groundZoneDurationMs, clamp(Number(sb.beam.durationMs), 800, 4000));
    }
    if (Number(sb.beam.tickMs) >= 150) {
      meta.groundZoneTickMs = clamp(Number(sb.beam.tickMs), 200, 750);
    }
  }
  if (sb.volley) {
    if (Number(sb.volley.count) > 1) meta.count = clamp(Number(sb.volley.count), 1, 5);
    if (Number(sb.volley.shots) > 1) meta.volley = clamp(Number(sb.volley.shots), 1, 4);
    if (Number(sb.volley.intervalMs) > 0) meta.intervalMs = clamp(Number(sb.volley.intervalMs), 100, 600);
    if (Number(sb.volley.spreadDeg) > 0) kitSpreadRad = (clamp(Number(sb.volley.spreadDeg), 4, 45) * Math.PI) / 180;
    if (sb.volley.homing) meta.isHoming = true;
    if (sb.volley.pierce) meta.isPierce = true;
    if (sb.volley.bounce) meta.isBounce = true;
  }
  if (tankKit && tankKit.passive && Number(tankKit.passive.lifestealRate) > 0) {
    meta.lifesteal = Math.max(meta.lifesteal, clamp(Number(tankKit.passive.lifestealRate), 0, 0.4));
  }

  // Authoritative mid-step interpolated origin (or validated 510 auto-bullet startX/Y)
  const interpPos = battle.getTankPosAt ? battle.getTankPosAt(caster, now) : { x: caster.x, y: caster.y };
  const originX =
    req._startX !== undefined && Number.isFinite(Number(req._startX)) ? Number(req._startX) : Math.round(interpPos.x);
  const originY =
    req._startY !== undefined && Number.isFinite(Number(req._startY)) ? Number(req._startY) : Math.round(interpPos.y);

  const dirVecs = [
    [-0.7071, -0.7071], [0, -1], [0.7071, -0.7071], [1, 0],
    [0.7071, 0.7071], [0, 1], [-0.7071, 0.7071], [-1, 0], [1, 0],
  ];
  const faceVec = dirVecs[clamp(Math.round(safeNum(caster.dir, 3)), 0, 8)] || [1, 0];

  let rawDestX = safeNum(req.m_destX, originX + faceVec[0] * 200);
  let rawDestY = safeNum(req.m_destY, originY + faceVec[1] * 200);
  // Client skill_cast.gd:285 sends (0, 0) for non-aimed self-cast skills — treat as caster origin, never top-left corner!
  if (rawDestX === 0 && rawDestY === 0 && (meta.isSelfBuff || SELF_SELECT_TYPES.has(meta.selectType))) {
    rawDestX = originX;
    rawDestY = originY;
  }
  const targetId = Math.max(0, Math.round(safeNum(req.m_targetId, 0)));
  const dx = rawDestX - originX;
  const dy = rawDestY - originY;
  const dist = Math.hypot(dx, dy);
  const maxRange = slot === 0 ? caster.fireRange || meta.flyRange || 480 : meta.range || 560;
  const clampedDist = dist > 0.5 ? Math.min(dist, maxRange) : 0;
  const dirX = dist > 0.5 ? dx / dist : faceVec[0];
  const dirY = dist > 0.5 ? dy / dist : faceVec[1];
  const destX = Math.round(clamp(originX + dirX * clampedDist, 24, battle.map.width - 24));
  const destY = Math.round(clamp(originY + dirY * clampedDist, 24, battle.map.height - 24));

  let nthMult = 1.0;
  if (slot === 0 && tankKit && tankKit.passive && Number(tankKit.passive.nthShot) >= 2) {
    caster.basicShotCount = (caster.basicShotCount || 0) + 1;
    if (caster.basicShotCount % Number(tankKit.passive.nthShot) === 0) {
      nthMult = 1.35;
    }
  }
  const rawDamage = Math.round(computeSkillRawDamage(caster, meta) * ambushMult * nthMult);

  // =========================================================================
  // Case 1: Normal Attack (slot 0) — supports sb.volley, bounce, Q-buffs (510301/510401) & map ammo (105/106)!
  // =========================================================================
  if (slot === 0) {
    const fireRange = caster.fireRange || meta.flyRange || 480;
    const shotDestX = Math.round(clamp(originX + dirX * fireRange, 24, battle.map.width - 24));
    const shotDestY = Math.round(clamp(originY + dirY * fireRange, 24, battle.map.height - 24));
    const tpl = pickRenderableBulletTemplate(skillId, caster.skills[0]);
    const speed = clamp(meta.bulletSpeed || 780, 520, 1200);
    const basicDebuffs = meta.buffIds.filter((bid) => resolveBuffMeta(battle.gameData, bid).aspect < 0);

    const baseCfg = {
      shooter: caster.id,
      camp: caster.camp,
      template: tpl,
      skillId,
      isBasic: true,
      x: originX,
      y: originY,
      destX: shotDestX,
      destY: shotDestY,
      targetId: meta.isHoming ? targetId : 0,
      homing: meta.isHoming && targetId > 0,
      speed,
      damage: rawDamage,
      harmType: caster.baseStats && caster.baseStats.isEnergy ? 2 : meta.harmType || 1,
      radius: 50,
      aoeRadius: 0,
      canCrit: true,
      buildingAmend: 100,
      pierce: meta.isPierce,
      bouncesLeft: meta.isBounce ? 2 : 0,
      buffIds: basicDebuffs,
    };

    const hasGuildSpread = hasBuffTemplate(caster, 510401);
    const hasGuildBurst = hasBuffTemplate(caster, 510301);
    const nativeFan = meta.intervalMs > 0 ? 1 : clamp(Math.max(meta.count, meta.volley), 1, 5);
    const nativeBurst = meta.intervalMs > 0 ? clamp(Math.max(meta.count, meta.volley), 1, 4) : 1;

    if (hasGuildSpread || hasGuildBurst) {
      if (hasGuildSpread) {
        fireProjectileSpread(battle, caster, { ...baseCfg, damage: Math.round(rawDamage * 0.78) }, 3, 0.26, localFrame);
      } else {
        spawnBullet(battle, baseCfg, localFrame);
        for (let k = 1; k <= 2; k++) {
          battle.pendingShots.push({
            casterId: caster.id,
            fireAt: now + k * 100,
            cfg: { ...baseCfg, damage: Math.round(rawDamage * 0.72) },
          });
        }
      }
    } else if (caster.mapAmmo && caster.mapAmmo.remaining > 0) {
      const ammoType = caster.mapAmmo.template;
      caster.mapAmmo.remaining -= 1;
      if (ammoType === 105) {
        fireProjectileSpread(battle, caster, { ...baseCfg, damage: Math.round(rawDamage * 0.78) }, 3, 0.26, localFrame);
      } else {
        spawnBullet(battle, baseCfg, localFrame);
        for (let k = 1; k <= 2; k++) {
          battle.pendingShots.push({
            casterId: caster.id,
            fireAt: now + k * 100,
            cfg: { ...baseCfg, damage: Math.round(rawDamage * 0.72) },
          });
        }
      }
      if (caster.mapAmmo.remaining <= 0) {
        const buffToRemove = ammoType === 105 ? 203 : 204;
        caster.mapAmmo = null;
        removeBuffByTemplate(battle, caster, buffToRemove, localFrame);
      }
    } else if (nativeFan > 1 || nativeBurst > 1) {
      const perDmg = Math.round(rawDamage / Math.sqrt(nativeFan * nativeBurst));
      fireProjectileSpread(battle, caster, { ...baseCfg, damage: perDmg }, nativeFan, kitSpreadRad || 0.16, localFrame);
      if (nativeBurst > 1) {
        const iv = clamp(meta.intervalMs || 150, 90, 400);
        for (let k = 1; k < nativeBurst; k++) {
          battle.pendingShots.push({
            casterId: caster.id,
            fireAt: now + k * iv,
            cfg: { ...baseCfg, damage: perDmg },
          });
        }
      }
    } else {
      spawnBullet(battle, baseCfg, localFrame);
    }

    if (!frame) battle.flushFrame(localFrame);
    return true;
  }

  // Emit NotifyUseSkill visual effect for all active skills (slot != 0)
  // For charge-only skills (fx.skills[sid] has `c` without `s`/`a`), emit m_isReady: 1 so client renders its exhibit!
  localFrame.skillVec.push({
    m_nCasterId: caster.id,
    m_nTargetId: targetId,
    m_nSkillId: skillId,
    m_StartX: safeInt16(caster.x),
    m_StartY: safeInt16(caster.y),
    m_x: safeInt16(destX),
    m_y: safeInt16(destY),
    m_isReady: getSkillVecReadyFlag(skillId),
    m_nCount: 1,
  });

  // Helper: apply authentic XML et=76 self-buffs & et=77 dash-buffs cleanly across ALL active branches
  const applySkillSelfVisualBuffs = (dashDurMs = 0) => {
    const applied = new Set();
    if (Array.isArray(meta.selfBuffIds)) {
      for (const bid of meta.selfBuffIds) {
        if (applied.has(bid)) continue;
        applied.add(bid);
        const bm = resolveBuffMeta(battle.gameData, bid);
        if (bm.aspect < 0 && ['slow', 'stun', 'root', 'silence', 'dot', 'dmg_vuln', 'reversal'].includes(bm.category)) {
          continue;
        }
        const dur = bm.persistTimeMs > 0 ? clamp(bm.persistTimeMs, 100, 12000) : 3000;
        if (bm.category === 'shield') {
          const shAmt = Math.max(150, Math.round((caster.maxHp || 1800) * 0.25));
          applyShieldBuff(battle, caster, bid, shAmt, caster.id, dur, localFrame);
        } else {
          applyBuff(battle, caster, bid, caster.id, dur);
        }
      }
    }
    if (Array.isArray(meta.dashBuffIds)) {
      for (const bid of meta.dashBuffIds) {
        if (applied.has(bid)) continue;
        applied.add(bid);
        const bm = resolveBuffMeta(battle.gameData, bid);
        const dur = dashDurMs > 0
          ? clamp(dashDurMs + 250, 500, 3000)
          : bm.persistTimeMs > 0
          ? clamp(bm.persistTimeMs, 600, 3000)
          : 900;
        applyBuff(battle, caster, bid, caster.id, dur);
      }
    }
  };

  // Helper: spawn authentic XML et=52 fx.items ground zones/trails/eggs/traps as SceneItems (4 << 26)
  const spawnSkillSceneItems = (atX, atY, durOverrideMs = 0) => {
    if (!Array.isArray(meta.sceneItemIds) || meta.sceneItemIds.length === 0) return;
    if (typeof battle.spawnSceneItem !== 'function') return;
    const isSelfOrigin = SELF_SELECT_TYPES.has(meta.selectType) || (atX === originX && atY === originY);
    const sx = isSelfOrigin ? originX : atX;
    const sy = isSelfOrigin ? originY : atY;
    const durMs = clamp(durOverrideMs || meta.groundZoneDurationMs || meta.summonDurationMs || 3500, 1500, 15000);
    for (const pid of meta.sceneItemIds) {
      battle.spawnSceneItem(pid, sx, sy, {
        camp: caster.camp,
        ownerId: caster.id,
        isZoneMarker: true,
        expireAt: now + durMs,
      });
    }
  };

  // Helper: when a non-projectile branch runs for a skill whose fx.skills[sid] has a custom bullet `b`
  // (and lacks a renderable `s`/`a` exhibit), emit a visual-only companion projectile so its authentic art renders!
  const emitCustomBulletVisualIfNeeded = (fromX, fromY, toX, toY) => {
    if (!hasCustomBulletExhibit(skillId) || hasRenderableSkillVecExhibit(skillId)) {
      return;
    }
    const visRange = Math.max(220, Math.min(meta.flyRange || maxRange || 480, 680));
    const vdx = toX - fromX;
    const vdy = toY - fromY;
    const vd = Math.hypot(vdx, vdy);
    const vx = vd > 1 ? vdx / vd : dirX;
    const vy = vd > 1 ? vdy / vd : dirY;
    const endX = Math.round(clamp(fromX + vx * visRange, 24, battle.map.width - 24));
    const endY = Math.round(clamp(fromY + vy * visRange, 24, battle.map.height - 24));
    spawnBullet(
      battle,
      {
        shooter: caster.id,
        camp: caster.camp,
        template: skillId,
        skillId,
        x: fromX,
        y: fromY,
        destX: endX,
        destY: endY,
        speed: clamp(meta.bulletSpeed || 860, 480, 1300),
        damage: 1,
        harmType: meta.harmType,
        radius: 44,
        aoeRadius: 0,
        pierce: true,
        throughWalls: true,
        visualOnly: true,
      },
      localFrame
    );
  };

  // Helper: emit verified authentic VFX for the 12 scripted/kin-only skills
  const scriptedVfx = SCRIPTED_SKILL_VFX[Number(skillId)] || null;
  const applyScriptedSkillVfx = (atX, atY) => {
    if (!scriptedVfx) return;
    const dur = clamp(scriptedVfx.durationMs || 3000, 1000, 10000);
    if (Array.isArray(scriptedVfx.sceneItems) && typeof battle.spawnSceneItem === 'function') {
      const selfPlace = SELF_SELECT_TYPES.has(meta.selectType);
      const px = selfPlace ? originX : atX;
      const py = selfPlace ? originY : atY;
      for (const pid of scriptedVfx.sceneItems) {
        battle.spawnSceneItem(pid, px, py, {
          camp: caster.camp,
          ownerId: caster.id,
          isZoneMarker: true,
          expireAt: now + dur,
        });
      }
    }
    if (Array.isArray(scriptedVfx.selfBuffs)) {
      for (const bid of scriptedVfx.selfBuffs) {
        applyBuff(battle, caster, bid, caster.id, dur);
      }
    }
    if (Array.isArray(scriptedVfx.targetBuffs)) {
      const tActor = (targetId > 0 && battle.getActor(targetId)) || caster;
      if (tActor && !tActor.dead) {
        for (const bid of scriptedVfx.targetBuffs) {
          applyBuff(battle, tActor, bid, caster.id, dur);
        }
      }
    }
    if (Array.isArray(scriptedVfx.extraSkillFx)) {
      for (const xSid of scriptedVfx.extraSkillFx) {
        localFrame.skillVec.push({
          m_nCasterId: caster.id,
          m_nTargetId: targetId,
          m_nSkillId: xSid,
          m_StartX: safeInt16(originX),
          m_StartY: safeInt16(originY),
          m_x: safeInt16(atX),
          m_y: safeInt16(atY),
          m_isReady: getSkillVecReadyFlag(xSid),
          m_nCount: 1,
        });
      }
    }
    if (scriptedVfx.visualBulletSkill && hasCustomBulletExhibit(scriptedVfx.visualBulletSkill)) {
      const bRange = Math.max(260, meta.flyRange || maxRange || 520);
      const bx = Math.round(clamp(originX + dirX * bRange, 24, battle.map.width - 24));
      const by = Math.round(clamp(originY + dirY * bRange, 24, battle.map.height - 24));
      spawnBullet(
        battle,
        {
          shooter: caster.id,
          camp: caster.camp,
          template: scriptedVfx.visualBulletSkill,
          skillId: scriptedVfx.visualBulletSkill,
          x: originX,
          y: originY,
          destX: bx,
          destY: by,
          speed: 920,
          damage: 1,
          harmType: meta.harmType,
          radius: 48,
          aoeRadius: 0,
          pierce: true,
          throughWalls: true,
          visualOnly: true,
        },
        localFrame
      );
    }
    if (Array.isArray(scriptedVfx.debuffs)) {
      for (const dbid of scriptedVfx.debuffs) {
        if (!meta.buffIds.includes(dbid)) meta.buffIds.push(dbid);
      }
    }
  };

  // =========================================================================
  // Signature Phoenix (10000059) E (334021) & SPACE (334031) Authentic VFX & Mechanics
  // =========================================================================
  if (Number(skillId) === 334021) {
    const startX = Math.round(originX);
    const startY = Math.round(originY);
    const land = traceWalkableDash(battle, startX, startY, destX, destY, 432, caster.id);
    const dashDur = emitDisplacement(battle, caster, startX, startY, land.x, land.y, 650, 3, localFrame);
    // Fiery Phoenix wings dash buff (334210 -> skin-translated to 627210/628210/934210!)
    applyBuff(battle, caster, 334210, caster.id, Math.max(600, dashDur + 250));
    const egAtk = caster.effectiveEgAttack || caster.effectiveAttack || 180;
    const dashDmg = Math.max(45, Math.round(egAtk * 1.38 * ambushMult));
    const trailDmg = Math.max(25, Math.round(egAtk * 0.91));
    if (typeof battle.spawnSceneItem === 'function') {
      for (const frac of [0.25, 0.55, 0.85]) {
        const tx = Math.round(startX + (land.x - startX) * frac);
        const ty = Math.round(startY + (land.y - startY) * frac);
        battle.spawnSceneItem(334241, tx, ty, {
          camp: caster.camp,
          ownerId: caster.id,
          isZoneMarker: true,
          expireAt: now + 3000,
        });
        battle.activeZones.push({
          casterId: caster.id,
          camp: caster.camp,
          skillId: 334021,
          isLine: false,
          isHealZone: false,
          isChannel: false,
          startX: tx,
          startY: ty,
          x: tx,
          y: ty,
          radius: 78,
          damage: trailDmg,
          healAmt: 0,
          harmType: 2,
          buildingAmend: 100,
          lifesteal: 0,
          buffIds: [334251, 334111],
          remainingTicks: 3,
          intervalMs: 900,
          nextTickAt: now + 900,
        });
      }
    }
    const hitSet = new Set([
      ...findTargetsInLine(battle, caster, startX, startY, land.x, land.y, 56),
      ...findTargetsInArea(battle, caster, land.x, land.y, 110, false),
    ]);
    for (const v of hitSet) {
      battle.applyDamage(caster, v, dashDmg, {
        skillId: 334021,
        harmType: 2,
        canCrit: false,
        frame: localFrame,
      });
      if (!v.dead) applyBuff(battle, v, 334111, caster.id, 2000);
    }
    if (!frame) battle.flushFrame(localFrame);
    return true;
  }

  if (Number(skillId) === 334031) {
    // Authentic Phoenix SPACE Niết Bàn Trùng Sinh (phoenix_actions.py:225-236):
    // Burning Egg SceneItem 334306 (r: 264) + fire-shield 334304 + aura 334303/334305/334307 + 5 AoE burn pulses -> rebirth 334333!
    const eggX = Math.round(originX);
    const eggY = Math.round(originY);
    const eggDur = 2500;
    if (typeof battle.spawnSceneItem === 'function') {
      battle.spawnSceneItem(334306, eggX, eggY, {
        camp: caster.camp,
        ownerId: caster.id,
        isZoneMarker: true,
        expireAt: now + eggDur,
      });
    }
    applyShieldBuff(battle, caster, 334304, Math.max(250, Math.round((caster.maxHp || 1800) * 0.5)), caster.id, eggDur, localFrame);
    applyBuff(battle, caster, 334303, caster.id, eggDur);
    applyBuff(battle, caster, 334305, caster.id, eggDur);
    applyBuff(battle, caster, 334307, caster.id, eggDur);
    const egAtk = caster.effectiveEgAttack || caster.effectiveAttack || 180;
    const pulseDmg = Math.max(35, Math.round(egAtk * 0.88));
    for (const v of findTargetsInArea(battle, caster, eggX, eggY, 264, false)) {
      battle.applyDamage(caster, v, pulseDmg, {
        skillId: 334031,
        harmType: 2,
        canCrit: false,
        frame: localFrame,
      });
      if (!v.dead) {
        applyBuff(battle, v, 334111, caster.id, 2000);
        applyBuff(battle, v, 334312, caster.id, 1500);
      }
    }
    battle.activeZones.push({
      casterId: caster.id,
      camp: caster.camp,
      skillId: 334031,
      isLine: false,
      isHealZone: false,
      isChannel: false,
      onComplete: 'phoenix_rebirth',
      startX: eggX,
      startY: eggY,
      x: eggX,
      y: eggY,
      radius: 264,
      damage: pulseDmg,
      healAmt: 0,
      harmType: 2,
      buildingAmend: 100,
      lifesteal: 0,
      buffIds: [334111, 334312],
      remainingTicks: 4,
      intervalMs: 500,
      nextTickAt: now + 500,
    });
    if (!frame) battle.flushFrame(localFrame);
    return true;
  }

  // Apply scripted VFX for the 12 kin-only skills (safe to run alongside standard branch damage/movement)
  applyScriptedSkillVfx(destX, destY);

  // Phase 5: Directional Windwall / Projectile Barrier (blocks incoming enemy bullets!)
  if (windwallCfg) {
    spawnWindwall(battle, caster, dirX, dirY, clampedDist > 48 ? clampedDist : 112, windwallCfg);
  }

  // Phase 6: Tank Energy Pillar Spawn (1703/1704 temporary movement barrier for enemy tanks without NO_COLLIDE)
  if (energyPillarCfg && typeof battle.spawnEnergyPillar === 'function') {
    battle.spawnEnergyPillar(caster, destX, destY, energyPillarCfg);
  }

  // Phase 6: Tank Tornado Lift AoE (TORNADO_LIFT 10400191 knockup/stun unless protected by TORNADO_GUARD)
  if (tornadoLiftCfg) {
    const liftR = clamp(safeNum(tornadoLiftCfg.radius, 180), 96, 280);
    const liftDur = clamp(safeNum(tornadoLiftCfg.durationMs, 1500), 800, 3000);
    const liftBid = Number(tornadoLiftCfg.buffId) || TORNADO_LIFT_ID;
    for (const v of findTargetsInArea(battle, caster, destX, destY, liftR, false)) {
      if (v.dead || v.isStaticNpc || v.tornadoGuard || v.unstoppable || v.ccImmune) continue;
      applyBuff(battle, v, liftBid, caster.id, liftDur);
    }
  }

    // Helper: execute dash displacement cleanly via ground rush (m_moveType: 3) or blink (1606)
  const performDashDisplacement = () => {
    const startX = Math.round(originX);
    const startY = Math.round(originY);
    const land = meta.isBlink
      ? findBlinkLanding(battle, startX, startY, destX, destY, meta.dashDistance, caster.id)
      : traceWalkableDash(battle, startX, startY, destX, destY, meta.dashDistance, caster.id);
    const dashDist = Math.hypot(land.x - startX, land.y - startY);
    let durMs = 0;

    if (meta.isBlink && dashDist > 24) {
      caster.x = land.x;
      caster.y = land.y;
      caster.motion = null;
      caster.throwEndAt = now + 90;
      durMs = 150;
      battle.broadcast('MovementMessage.NotifyTownPortal', {
        m_sceneId: battle.sceneId,
        m_oid: caster.id,
        m_x: safeInt16(land.x),
        m_y: safeInt16(land.y),
      });
    } else if (dashDist > 2) {
      const isLeap = Boolean(sb.dash && sb.dash.isLeap);
      durMs = emitDisplacement(battle, caster, startX, startY, land.x, land.y, Math.max(450, meta.dashSpeed), 3, localFrame, isLeap);
    }
    return { startX, startY, land, durMs };
  };

  // Phase 5: Gravity Vortex / Black Hole (periodic inward pull + AoE damage + slow!)
  if (vortexCfg) {
    // Compose dash+vortex skills (Panda R, Naruto Ult, Hades Ult, Aquaman E) instead of dropping dash!
    let vDashDur = 0;
    if (meta.isDash || meta.isBlink) {
      const dRes = performDashDisplacement();
      vDashDur = dRes.durMs || 450;
    }
    applySkillSelfVisualBuffs(vDashDur);
    spawnSkillSceneItems(destX, destY, clamp(safeNum(vortexCfg.durationMs, 2600), 1200, 5000));
    emitCustomBulletVisualIfNeeded(originX, originY, destX, destY);
    for (const bid of meta.buffIds) {
      const bMeta = resolveBuffMeta(battle.gameData, bid);
      if (bMeta.aspect > 0) applyBuff(battle, caster, bid, caster.id);
    }
    const vRadius = clamp(safeNum(vortexCfg.radius, 185), 110, 280);
    const vPull = clamp(safeNum(vortexCfg.pullStrength, 96), 48, 180);
    const vTickMs = clamp(safeNum(vortexCfg.tickMs, 450), 250, 700);
    const vDur = clamp(safeNum(vortexCfg.durationMs, 2600), 1200, 5000);
    const vTicks = clamp(Math.round(vDur / vTickMs), 2, 8);
    const vDmgRatio = clamp(safeNum(vortexCfg.damageRatio, 0.42), 0.2, 0.85);
    const vPulseDmg = Math.max(45, Math.round(rawDamage * vDmgRatio));
    const vSlowBuff = Number(vortexCfg.slowBuffId) && Number(vortexCfg.slowBuffId) !== 511111 ? Number(vortexCfg.slowBuffId) : 511113;
    const vCenter = { x: destX, y: destY };

    for (const v of findTargetsInArea(battle, caster, destX, destY, vRadius, false)) {
      const dmg = executeCfg ? computeExecuteBonusDamage(vPulseDmg, v, executeCfg) : vPulseDmg;
      battle.applyDamage(caster, v, dmg, {
        skillId,
        harmType: meta.harmType || 2,
        canCrit: false,
        frame: localFrame,
      });
      if (!v.dead) {
        applyKnockbackOrPull(battle, vCenter, v, 'pull', vPull);
        applyBuff(battle, v, vSlowBuff, caster.id, 1500);
      }
    }
    battle.activeZones.push({
      casterId: caster.id,
      camp: caster.camp,
      skillId,
      isLine: false,
      isHealZone: false,
      isChannel: false,
      isVortex: true,
      pullStrength: vPull,
      slowBuffId: vSlowBuff,
      executeCfg,
      startX: caster.x,
      startY: caster.y,
      x: destX,
      y: destY,
      radius: vRadius,
      damage: vPulseDmg,
      healAmt: 0,
      harmType: meta.harmType || 2,
      buildingAmend: meta.buildingAmend,
      lifesteal: meta.lifesteal,
      buffIds: meta.buffIds,
      remainingTicks: Math.max(1, vTicks - 1),
      intervalMs: vTickMs,
      nextTickAt: now + vTickMs,
    });
    if (!frame) battle.flushFrame(localFrame);
    return true;
  }

  // =========================================================================
  // Case 2: Town Portal / Recall skill
  // =========================================================================
  if (meta.isRecall) {
    caster.x = caster.spawnX;
    caster.y = caster.spawnY;
    battle.broadcast('MovementMessage.NotifyTownPortal', {
      m_sceneId: battle.sceneId,
      m_oid: caster.id,
      m_x: safeInt16(caster.x),
      m_y: safeInt16(caster.y),
    });
    if (!frame) battle.flushFrame(localFrame);
    return true;
  }

  // =========================================================================
  // Case 3: Summoned AI NPC / Turret / Trap / Mine (5 << 26 + m_ownerId)
  // =========================================================================
  if (meta.isSummon && typeof battle.spawnSummon === 'function') {
    // Compose dash+summon skills (Sniper E, Dr. Strange E) so dash is never silently dropped!
    let sDashDur = 0;
    if (meta.isDash || meta.isBlink) {
      const dRes = performDashDisplacement();
      sDashDur = dRes.durMs || 450;
    }
    applySkillSelfVisualBuffs(sDashDur);
    spawnSkillSceneItems(destX, destY, meta.summonDurationMs);
    emitCustomBulletVisualIfNeeded(originX, originY, destX, destY);
    const isTrap = Boolean(
      kitSummonRole === 'trap' || kitSummonRole === 'mine' || (meta.summonPropId > 0 && !meta.summonNpcId)
    );
    const summonTemplateId = resolveRenderableSummonNpcId(
      meta.summonNpcId || meta.summonPropId,
      skillId,
      caster.tankId,
      isTrap
    );
    const trapDebuffs = isTrap
      ? meta.buffIds.filter((bid) => resolveBuffMeta(battle.gameData, bid).aspect < 0)
      : meta.buffIds;
    for (let si = 0; si < kitSummonCount; si++) {
      const offX = si === 0 ? 0 : (si % 2 === 1 ? 48 : -48);
      const offY = si === 0 ? 0 : 32;
      battle.spawnSummon(caster, {
        skillId,
        templateId: summonTemplateId,
        role: kitSummonRole,
        x: destX + offX,
        y: destY + offY,
        durationMs: meta.summonDurationMs,
        damage: rawDamage,
        harmType: meta.harmType,
        aoeRadius: Math.max(96, meta.aoeRadius || 120),
        buffIds: trapDebuffs,
        isTrap,
        maxActive: kitSummonMaxActive,
      });
    }
    // Also apply positive self buffs if tied to summon cast
    for (const bid of meta.buffIds) {
      const bMeta = resolveBuffMeta(battle.gameData, bid);
      if (bMeta.aspect > 0) applyBuff(battle, caster, bid, caster.id);
    }
    // Compose hook+summon skills (e.g. Spider Man Ult 303301): continue to Case 7 so hook fires!
    if (!(meta.isPull && meta.isProjectile)) {
      if (!frame) battle.flushFrame(localFrame);
      return true;
    }
  }

  // =========================================================================
  // Case 4: Self-Buff / Heal / Shield / Cleanse / Stealth / Radar
  // =========================================================================
  if (
    !meta.isDash &&
    !meta.isBlink &&
    !kitBeamForced &&
    !(meta.isPull && meta.isProjectile) &&
    (meta.isSelfBuff ||
      meta.isCleanse ||
      ((meta.healScale > 0 || meta.flatHeal > 0) && ((meta.selectLimit & 1) || SELF_SELECT_TYPES.has(meta.selectType))))
  ) {
    const targetObj = (targetId > 0 && battle.getActor(targetId)) || caster;
    const healTarget = targetObj.camp === caster.camp ? targetObj : caster;

    applySkillSelfVisualBuffs(0);
    spawnSkillSceneItems(destX, destY);
    emitCustomBulletVisualIfNeeded(originX, originY, destX, destY);

    if (meta.isCleanse) {
      clearBuffs(battle, healTarget, true);
    }
    if (meta.healScale > 0 || meta.flatHeal > 0) {
      const healAmt = Math.max(
        100,
        Math.round((healTarget.maxHp || 1500) * (meta.healScale || 0) + (meta.flatHeal || 0))
      );
      battle.applyHeal(caster, healTarget, healAmt, localFrame);
    }
    for (const bid of meta.buffIds) {
      const bMeta = resolveBuffMeta(battle.gameData, bid);
      if (bMeta.aspect >= 0) {
        applyBuff(battle, healTarget, bid, caster.id);
      }
    }
    if (meta.damageScale > 0 || meta.flatDamage > 0) {
      const novaRadius = meta.aoeRadius > 40 ? meta.aoeRadius : 180;
      const victims = findTargetsInArea(battle, caster, caster.x, caster.y, novaRadius, false);
      let chainFired = false;
      for (const v of victims) {
        const novaDmg = executeCfg ? computeExecuteBonusDamage(rawDamage, v, executeCfg) : rawDamage;
        const dealt = battle.applyDamage(caster, v, novaDmg, {
          skillId,
          harmType: meta.harmType,
          canCrit: false,
          buildingAmend: meta.buildingAmend,
          frame: localFrame,
        });
        if (chainLightningCfg && !chainFired && dealt > 0) {
          chainFired = true;
          applyChainLightning(battle, caster, v, novaDmg, chainLightningCfg, skillId, meta.harmType, localFrame);
        }
        if (meta.isKnockback) applyKnockbackOrPull(battle, caster, v, 'knockback', 144);
        for (const bid of meta.buffIds) {
          const bMeta = resolveBuffMeta(battle.gameData, bid);
          if (bMeta.aspect < 0) applyBuff(battle, v, bid, caster.id);
        }
      }
    }

    if (!frame) battle.flushFrame(localFrame);
    return true;
  }

  // =========================================================================
  // Case 5: Dash / Blink / Leap Throw (m_moveType: 3 ground rush / 1606 Blink / 1578 Leap)
  // =========================================================================
  if (meta.isDash || meta.isBlink) {
    const { startX, startY, land, durMs } = performDashDisplacement();

    applySkillSelfVisualBuffs(durMs || 450);
    spawnSkillSceneItems(land.x, land.y);
    emitCustomBulletVisualIfNeeded(startX, startY, land.x, land.y);

    for (const bid of meta.buffIds) {
      const bMeta = resolveBuffMeta(battle.gameData, bid);
      if (bMeta.aspect >= 0) applyBuff(battle, caster, bid, caster.id);
    }

    if (meta.damageScale > 0 || meta.flatDamage > 0) {
      const impactRadius = clamp(meta.aoeRadius || 120, 96, 160);
      const rawHits = new Set([
        ...findTargetsInLine(battle, caster, startX, startY, land.x, land.y, 44),
        ...findTargetsInArea(battle, caster, land.x, land.y, impactRadius, false),
      ]);
      const hitSet = new Set();
      for (const v of rawHits) {
        // Ground dashes (non-blink) stop at solid walls and must NOT damage enemies behind the wall
        if (!meta.isBlink && typeof battle.hasWallBetween === 'function' && battle.hasWallBetween(land.x, land.y, v.x, v.y)) {
          continue;
        }
        hitSet.add(v);
      }
      for (const v of hitSet) {
        const dashDmg = executeCfg ? computeExecuteBonusDamage(rawDamage, v, executeCfg) : rawDamage;
        battle.applyDamage(caster, v, dashDmg, {
          skillId,
          harmType: meta.harmType,
          canCrit: false,
          buildingAmend: meta.buildingAmend,
          frame: localFrame,
        });
        if (chainLightningCfg) {
          applyChainLightning(battle, caster, v, dashDmg, chainLightningCfg, skillId, meta.harmType, localFrame);
        }
        if (meta.isKnockback) applyKnockbackOrPull(battle, caster, v, 'knockback', 144);
        for (const bid of meta.buffIds) {
          const bMeta = resolveBuffMeta(battle.gameData, bid);
          if (bMeta.aspect < 0) applyBuff(battle, v, bid, caster.id);
        }
      }
    }

    if (!frame) battle.flushFrame(localFrame);
    return true;
  }

  // =========================================================================
  // Case 6: Selected Target / Homing Skill (selectType === 3)
  // =========================================================================
  if (meta.selectType === 3 && targetId > 0) {
    const targetObj = battle.getActor(targetId);
    if (targetObj && !targetObj.dead) {
      applySkillSelfVisualBuffs(0);
      spawnSkillSceneItems(Math.round(targetObj.x), Math.round(targetObj.y));
      const isAlly = battle.mode !== 'happy' && targetObj.camp === caster.camp;
      if (isAlly) {
        if (meta.healScale > 0 || meta.flatHeal > 0) {
          const healAmt = Math.max(
            120,
            Math.round((targetObj.maxHp || 1500) * (meta.healScale || 0) + (meta.flatHeal || 0))
          );
          battle.applyHeal(caster, targetObj, healAmt, localFrame);
        }
        for (const bid of meta.buffIds) {
          const bMeta = resolveBuffMeta(battle.gameData, bid);
          if (bMeta.aspect >= 0) applyBuff(battle, targetObj, bid, caster.id);
        }
      } else if (hasCustomBulletExhibit(skillId) || LINK_BULLETS.has(Number(skillId))) {
        const tpl = pickRenderableBulletTemplate(skillId, caster.skills[0]);
        spawnBullet(battle, {
          shooter: caster.id,
          camp: caster.camp,
          template: tpl,
          skillId,
          x: caster.x,
          y: caster.y,
          destX: Math.round(targetObj.x),
          destY: Math.round(targetObj.y),
          targetId: targetObj.id,
          homing: true,
          speed: clamp(meta.bulletSpeed || 860, 560, 1250),
          damage: rawDamage,
          harmType: meta.harmType,
          radius: 50,
          aoeRadius: meta.aoeRadius,
          canCrit: false,
          buildingAmend: meta.buildingAmend,
          lifesteal: meta.lifesteal,
          isPull: meta.isPull,
          isKnockback: meta.isKnockback,
          buffIds: meta.buffIds,
          chainLightning: chainLightningCfg,
          executeCfg,
        }, localFrame);
      } else {
        // Direct target impact without firing generic cannon bullet 1 (relies on authentic s/a/c/buff/SceneItem VFX!)
        const hitDmg = executeCfg ? computeExecuteBonusDamage(rawDamage, targetObj, executeCfg) : rawDamage;
        const dealt = battle.applyDamage(caster, targetObj, hitDmg, {
          skillId,
          harmType: meta.harmType,
          canCrit: false,
          buildingAmend: meta.buildingAmend,
          frame: localFrame,
        });
        if (chainLightningCfg && dealt > 0) {
          applyChainLightning(battle, caster, targetObj, hitDmg, chainLightningCfg, skillId, meta.harmType, localFrame);
        }
        if (meta.lifesteal > 0 && dealt > 0) {
          battle.applyHeal(caster, caster, Math.round(dealt * meta.lifesteal), localFrame);
        }
        if (!targetObj.dead) {
          if (meta.isKnockback) applyKnockbackOrPull(battle, caster, targetObj, 'knockback', 144, localFrame);
          else if (meta.isPull) applyKnockbackOrPull(battle, caster, targetObj, 'pull', 144, localFrame);
          for (const bid of meta.buffIds) {
            const bMeta = resolveBuffMeta(battle.gameData, bid);
            if (bMeta.aspect < 0) applyBuff(battle, targetObj, bid, caster.id);
          }
        }
      }
      if (!frame) battle.flushFrame(localFrame);
      return true;
    }
  }

  // =========================================================================
  // Case 7: Skill Projectile (Spread, Volley, Pierce, Bounce, Homing, Link/Hook)
  // =========================================================================
  if (
    meta.isProjectile &&
    (hasCustomBulletExhibit(kitHookBulletId || skillId) ||
      LINK_BULLETS.has(Number(kitHookBulletId || skillId)) ||
      meta.isBounce)
  ) {
    applySkillSelfVisualBuffs(0);
    spawnSkillSceneItems(destX, destY);
    const tpl = pickRenderableBulletTemplate(kitHookBulletId || skillId, caster.skills[0]);
    const projRange = Math.max(240, meta.flyRange || maxRange);
    const pDestX = Math.round(clamp(caster.x + dirX * projRange, 24, battle.map.width - 24));
    const pDestY = Math.round(clamp(caster.y + dirY * projRange, 24, battle.map.height - 24));

    const fanCount = meta.intervalMs > 0 ? 1 : clamp(Math.max(meta.count, meta.volley), 1, 5);
    const burstCount = meta.intervalMs > 0 ? clamp(Math.max(meta.count, meta.volley), 1, 4) : 1;
    const perShotDmg =
      fanCount > 1 || burstCount > 1 ? Math.round(rawDamage * (1 / Math.sqrt(fanCount * burstCount))) : rawDamage;

    const projCfg = {
      shooter: caster.id,
      camp: caster.camp,
      template: tpl,
      skillId,
      x: caster.x,
      y: caster.y,
      destX: pDestX,
      destY: pDestY,
      targetId: meta.isHoming ? targetId : 0,
      homing: meta.isHoming && targetId > 0,
      pierce: meta.isPierce,
      bouncesLeft: meta.isBounce ? 2 : 0,
      isLink: meta.isLink,
      isPull: meta.isPull || meta.isLink,
      pullBuffId: kitPullBuffId,
      isKnockback: meta.isKnockback,
      speed: clamp(meta.bulletSpeed || 880, 480, 1300),
      damage: perShotDmg,
      harmType: meta.harmType,
      radius: 52,
      aoeRadius: meta.aoeRadius > 0 ? Math.min(meta.aoeRadius, 180) : slot === 2 ? 110 : 72,
      canCrit: false,
      buildingAmend: meta.buildingAmend,
      lifesteal: meta.lifesteal,
      buffIds: meta.buffIds,
      chainLightning: chainLightningCfg,
      executeCfg,
    };

    fireProjectileSpread(battle, caster, projCfg, fanCount, fanCount > 1 ? (kitSpreadRad || 0.16) : 0, localFrame);

    if (burstCount > 1) {
      const iv = clamp(meta.intervalMs || 220, 120, 600);
      caster.activeChannel = { skillId, endAt: now + iv * (burstCount - 1) };
      for (let bIdx = 1; bIdx < burstCount; bIdx++) {
        battle.pendingShots.push({
          casterId: caster.id,
          skillId,
          fireAt: now + iv * bIdx,
          cfg: { ...projCfg },
          isFinal: bIdx === burstCount - 1,
        });
      }
    }

    for (const bid of meta.buffIds) {
      const bMeta = resolveBuffMeta(battle.gameData, bid);
      if (bMeta.aspect > 0) applyBuff(battle, caster, bid, caster.id);
    }

    if (!frame) battle.flushFrame(localFrame);
    return true;
  }

  // =========================================================================
  // Case 8: Ground AoE / Beam / Multi-Tick Barrage / Healing Zone
  // =========================================================================
  applySkillSelfVisualBuffs(0);
  spawnSkillSceneItems(destX, destY);
  emitCustomBulletVisualIfNeeded(originX, originY, destX, destY);
  for (const bid of meta.buffIds) {
    const bMeta = resolveBuffMeta(battle.gameData, bid);
    if (bMeta.aspect > 0) applyBuff(battle, caster, bid, caster.id);
  }

  const isLineSkill = kitBeamForced || meta.rangeType === 1 || meta.rangeType === 3 || meta.rangeType === 5;
  const lineHalfWidth = Math.max(44, kitBeamWidth || (meta.rangeParam || 64) * 0.65);
  const aoeRadius = Math.max(96, meta.aoeRadius || (slot === 2 ? 156 : 128));
  const isHealZone = (meta.healScale > 0 || meta.flatHeal > 0) && meta.damageScale <= 0;

  const hits = isLineSkill
    ? findTargetsInLine(battle, caster, caster.x, caster.y, destX, destY, lineHalfWidth)
    : findTargetsInArea(battle, caster, destX, destY, aoeRadius, isHealZone);

  const tickInterval = clamp(meta.groundZoneTickMs || meta.intervalMs || 450, 250, 750);
  const isMultiTick =
    meta.isChannel || meta.groundZoneDurationMs >= 800 || meta.intervalMs >= 200 || (slot === 2 && isLineSkill);
  const totalTicks = isMultiTick
    ? clamp(
        meta.groundZoneDurationMs > 0 ? Math.round(meta.groundZoneDurationMs / tickInterval) : slot === 2 ? 4 : 3,
        2,
        8
      )
    : 1;
  const pulseDmg = isMultiTick ? Math.round(rawDamage * 0.45) : rawDamage;

  for (const v of hits) {
    if (isHealZone) {
      const healAmt = Math.max(
        60,
        Math.round(((v.maxHp || 1500) * (meta.healScale || 0.08) + (meta.flatHeal || 0)) / totalTicks)
      );
      battle.applyHeal(caster, v, healAmt, localFrame);
    } else {
      const dmg = executeCfg ? computeExecuteBonusDamage(pulseDmg, v, executeCfg) : pulseDmg;
      const dealt = battle.applyDamage(caster, v, dmg, {
        skillId,
        harmType: meta.harmType,
        canCrit: false,
        buildingAmend: meta.buildingAmend,
        frame: localFrame,
      });
      if (chainLightningCfg && dealt > 0) {
        applyChainLightning(battle, caster, v, dmg, chainLightningCfg, skillId, meta.harmType, localFrame);
      }
      if (meta.lifesteal > 0 && dealt > 0) {
        battle.applyHeal(caster, caster, Math.round(dealt * meta.lifesteal), localFrame);
      }
      if (meta.isKnockback) applyKnockbackOrPull(battle, { x: destX, y: destY }, v, 'knockback', 144);
      else if (meta.isPull) applyKnockbackOrPull(battle, { x: destX, y: destY }, v, 'pull', 144);
    }
    for (const bid of meta.buffIds) {
      const bMeta = resolveBuffMeta(battle.gameData, bid);
      if (isHealZone ? bMeta.aspect >= 0 : bMeta.aspect < 0) {
        applyBuff(battle, v, bid, caster.id);
      }
    }
  }

  if (isMultiTick && totalTicks > 1) {
    if (meta.isChannel || isLineSkill) {
      caster.activeChannel = { skillId, endAt: now + tickInterval * (totalTicks - 1) };
    }
    battle.activeZones.push({
      casterId: caster.id,
      camp: caster.camp,
      skillId,
      isLine: isLineSkill,
      isHealZone,
      isChannel: Boolean(meta.isChannel || isLineSkill),
      executeCfg,
      chainLightningCfg,
      isKnockback: Boolean(meta.isKnockback),
      isPull: Boolean(meta.isPull),
      dirX,
      dirY,
      beamLen: Math.max(120, Math.hypot(destX - caster.x, destY - caster.y) || maxRange),
      startX: caster.x,
      startY: caster.y,
      x: destX,
      y: destY,
      radius: isLineSkill ? lineHalfWidth : aoeRadius,
      damage: pulseDmg,
      healAmt: isHealZone ? Math.max(60, Math.round(((caster.maxHp || 1500) * (meta.healScale || 0.08) + (meta.flatHeal || 0)) / totalTicks)) : 0,
      harmType: meta.harmType,
      buildingAmend: meta.buildingAmend,
      lifesteal: meta.lifesteal,
      buffIds: meta.buffIds,
      remainingTicks: totalTicks - 1,
      intervalMs: tickInterval,
      nextTickAt: now + tickInterval,
    });
  }

  if (!frame) battle.flushFrame(localFrame);
  return true;
}

/**
 * Raycast a shot segment against static terrain walls & indestructible obstacles
 * so normal shots clamp m_destX/Y cleanly at the wall face on spawn (preventing client _dn1_defer warp).
 */
function raycastStaticWall(battle, x1, y1, x2, y2) {
  if (!battle || typeof battle.isBulletBlocked !== 'function') {
    return { x: Math.round(x2), y: Math.round(y2), hit: false };
  }
  const dx = x2 - x1;
  const dy = y2 - y1;
  const dist = Math.hypot(dx, dy);
  if (!Number.isFinite(dist) || dist < 1) {
    return { x: Math.round(x2), y: Math.round(y2), hit: false };
  }
  const steps = clamp(Math.ceil(dist / 8), 1, 160);
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    const sx = x1 + dx * t;
    const sy = y1 + dy * t;
    if (battle.isBulletBlocked(sx, sy)) {
      return { x: Math.round(sx), y: Math.round(sy), hit: true };
    }
  }
  return { x: Math.round(x2), y: Math.round(y2), hit: false };
}

/**
 * Spawn an authoritative projectile and record it in SyncSceneData m_fireVec.
 */
function spawnBullet(battle, cfg, frame) {
  const bid = nextBulletSeq++;
  const bx = clamp(safeNum(cfg.x, 100), 12, battle.map.width - 12);
  const by = clamp(safeNum(cfg.y, 100), 12, battle.map.height - 12);
  let bDestX = clamp(safeNum(cfg.destX, bx + 200), 12, battle.map.width - 12);
  let bDestY = clamp(safeNum(cfg.destY, by), 12, battle.map.height - 12);
  // Clamp visual & travel endpoint at solid walls for ALL non-throughWalls, non-bouncing bullets (including homing!)
  // so client bullets also stop cleanly on wall faces instead of flying visually through solid walls!
  if (!cfg.throughWalls && !(Number(cfg.bouncesLeft) > 0)) {
    const wallHit = raycastStaticWall(battle, bx, by, bDestX, bDestY);
    if (wallHit.hit) {
      bDestX = clamp(wallHit.x, 12, battle.map.width - 12);
      bDestY = clamp(wallHit.y, 12, battle.map.height - 12);
    }
  }
  const shooterObj = battle && typeof battle.getActor === 'function' ? battle.getActor(cfg.shooter) : null;
  const bSpdMult = shooterObj && shooterObj.bulletSpeedPct ? clamp(1 + shooterObj.bulletSpeedPct, 0.7, 1.5) : 1.0;
  const bullet = {
    id: bid,
    shooter: cfg.shooter,
    camp: cfg.camp,
    template: Number(cfg.template) || 1,
    skillId: Number(cfg.skillId || cfg.template) || 1,
    isBasic: Boolean(cfg.isBasic),
    x: bx,
    y: by,
    destX: bDestX,
    destY: bDestY,
    speed: clamp(Math.round(safeNum(cfg.speed, 760) * bSpdMult), 220, 1500),
    damage: Math.max(1, Math.round(safeNum(cfg.damage, 100))),
    harmType: Number(cfg.harmType) || 1,
    radius: clamp(safeNum(cfg.radius, 50), 16, 120),
    aoeRadius: clamp(safeNum(cfg.aoeRadius, 0), 0, 360),
    canCrit: Boolean(cfg.canCrit),
    buildingAmend: cfg.buildingAmend !== undefined ? safeNum(cfg.buildingAmend, 100) : 100,
    lifesteal: clamp(safeNum(cfg.lifesteal, 0), 0, 1),
    buffIds: Array.isArray(cfg.buffIds) ? cfg.buffIds : [],
    homing: Boolean(cfg.homing),
    targetId: Number(cfg.targetId) || 0,
    pierce: Boolean(cfg.pierce),
    throughWalls: Boolean(cfg.throughWalls),
    visualOnly: Boolean(cfg.visualOnly),
    hitIds: new Set(),
    bouncesLeft: Number(cfg.bouncesLeft || 0),
    isLink: Boolean(cfg.isLink),
    isPull: Boolean(cfg.isPull),
    pullBuffId: Number(cfg.pullBuffId) || HOOK_BUFF,
    isKnockback: Boolean(cfg.isKnockback),
    chainLightning: cfg.chainLightning || null,
    executeCfg: cfg.executeCfg || null,
    lastOrbitX: bDestX,
    lastOrbitY: bDestY,
    createdAt: Date.now(),
  };

  battle.bullets.set(bid, bullet);
  frame.fireVec.push({
    m_bullteId: bid,
    m_objId: bullet.shooter,
    m_startX: safeInt16(bullet.x),
    m_startY: safeInt16(bullet.y),
    m_destX: safeInt16(bullet.destX),
    m_destY: safeInt16(bullet.destY),
    m_iSpeed: safeInt16(bullet.speed),
    m_nTemplate: bullet.template,
  });
  return bullet;
}

/**
 * Process delayed volley shots queued in battle.pendingShots.
 */
function tickPendingShots(battle, now, frame) {
  if (!Array.isArray(battle.pendingShots) || battle.pendingShots.length === 0) return;
  for (let i = battle.pendingShots.length - 1; i >= 0; i--) {
    const shot = battle.pendingShots[i];
    if (now < shot.fireAt) continue;
    battle.pendingShots.splice(i, 1);

    const caster = battle.getActor(shot.casterId);
    if (!caster || caster.dead || caster.stunned) continue;

    // Update origin to caster's current interpolated position, keeping aim direction
    const cPos = battle.getTankPosAt ? battle.getTankPosAt(caster, now) : caster;
    const cx = Math.round(cPos.x);
    const cy = Math.round(cPos.y);
    const oldDx = shot.cfg.destX - shot.cfg.x;
    const oldDy = shot.cfg.destY - shot.cfg.y;
    const len = Math.hypot(oldDx, oldDy) || 480;
    const nx = Math.round(clamp(cx + (oldDx / len) * len, 24, battle.map.width - 24));
    const ny = Math.round(clamp(cy + (oldDy / len) * len, 24, battle.map.height - 24));
    spawnBullet(battle, { ...shot.cfg, x: cx, y: cy, destX: nx, destY: ny }, frame);

    if (shot.isFinal && caster.activeChannel && caster.activeChannel.skillId === shot.skillId) {
      caster.activeChannel = null;
      battle.broadcast('TankMessage.NotifySkillStop', {
        m_nCasterId: caster.id,
        m_nSkillId: shot.skillId,
      });
    }
  }
}

/**
 * Advance all active projectiles: homing orbit updates (1562), wall bounce (1562),
 * piercing pass-through, link/pull/knockback, and entity collisions.
 */
function tickBullets(battle, now, dt, frame) {
  const isFfa = battle.mode === 'happy';

  // Expire finished Windwalls
  if (Array.isArray(battle.windwalls) && battle.windwalls.length > 0) {
    for (let wi = battle.windwalls.length - 1; wi >= 0; wi--) {
      if (now >= battle.windwalls[wi].expireAt) battle.windwalls.splice(wi, 1);
    }
  }

  for (const [bid, b] of Array.from(battle.bullets.entries())) {
    if (now - b.createdAt > 5000) {
      frame.overVec.push(bid);
      battle.bullets.delete(bid);
      continue;
    }

    // Homing update with 1562 UpdateBulletOrbit sync (and solid-wall lock break if target hides behind a wall!)
    if (b.homing && b.targetId > 0) {
      const target = battle.getActor(b.targetId);
      if (target && !target.dead && !target.disappeared) {
        const tPos = target.isTank && typeof battle.getTankPosAt === 'function' ? battle.getTankPosAt(target, now) : target;
        if (!b.throughWalls && typeof battle.hasWallBetween === 'function' && battle.hasWallBetween(b.x, b.y, tPos.x, tPos.y)) {
          const wallHit = raycastStaticWall(battle, b.x, b.y, tPos.x, tPos.y);
          b.destX = clamp(wallHit.x, 12, battle.map.width - 12);
          b.destY = clamp(wallHit.y, 12, battle.map.height - 12);
          b.homing = false;
          b.lastOrbitX = b.destX;
          b.lastOrbitY = b.destY;
          battle.broadcast('TankMessage.UpdateBulletOrbit', {
            m_bullteId: bid,
            m_startX: safeInt16(b.x),
            m_startY: safeInt16(b.y),
            m_destX: safeInt16(b.destX),
            m_destY: safeInt16(b.destY),
          });
        } else {
          b.destX = Math.round(tPos.x);
          b.destY = Math.round(tPos.y);
          if (Math.hypot(b.destX - b.lastOrbitX, b.destY - b.lastOrbitY) >= 28) {
            b.lastOrbitX = b.destX;
            b.lastOrbitY = b.destY;
            battle.broadcast('TankMessage.UpdateBulletOrbit', {
              m_bullteId: bid,
              m_startX: safeInt16(b.x),
              m_startY: safeInt16(b.y),
              m_destX: safeInt16(b.destX),
              m_destY: safeInt16(b.destY),
            });
          }
        }
      } else {
        b.homing = false;
      }
    }

    const prevX = b.x;
    const prevY = b.y;
    const dx = b.destX - prevX;
    const dy = b.destY - prevY;
    const rem = Math.hypot(dx, dy);
    const travel = b.speed * dt;
    const arrived = rem <= travel;

    if (arrived) {
      b.x = b.destX;
      b.y = b.destY;
    } else {
      b.x = prevX + (dx / rem) * travel;
      b.y = prevY + (dy / rem) * travel;
    }

    // 1. Stepped 8px anti-tunneling raycast wall collision (with optional wall-bounce via 1562!)
    let hitWall = false;
    let wallT = Infinity;
    let preWallX = prevX;
    let preWallY = prevY;
    const stepDist = Math.hypot(b.x - prevX, b.y - prevY);
    if (!b.throughWalls) {
      const sampleCount = clamp(Math.ceil(stepDist / 8), 1, 64);
      for (let i = 1; i <= sampleCount; i++) {
        const t = i / sampleCount;
        const sx = prevX + (b.x - prevX) * t;
        const sy = prevY + (b.y - prevY) * t;
        if (battle.isBulletBlocked(sx, sy)) {
          if (b.bouncesLeft > 0 && rem > 48) {
            b.bouncesLeft -= 1;
            const blockX = battle.isBulletBlocked(sx + Math.sign(dx) * 12, prevY);
            const blockY = battle.isBulletBlocked(prevX, sy + Math.sign(dy) * 12);
            const rdx = blockX ? -dx : dx;
            const rdy = blockY || !blockX ? -dy : dy;
            const rLen = Math.hypot(rdx, rdy) || 1;
            const leftDist = Math.max(160, rem - stepDist * t);
            b.x = prevX;
            b.y = prevY;
            b.destX = Math.round(clamp(b.x + (rdx / rLen) * leftDist, 24, battle.map.width - 24));
            b.destY = Math.round(clamp(b.y + (rdy / rLen) * leftDist, 24, battle.map.height - 24));
            battle.broadcast('TankMessage.UpdateBulletOrbit', {
              m_bullteId: bid,
              m_startX: safeInt16(b.x),
              m_startY: safeInt16(b.y),
              m_destX: safeInt16(b.destX),
              m_destY: safeInt16(b.destY),
            });
          } else {
            const ptPrev = (i - 1) / sampleCount;
            preWallX = prevX + (b.x - prevX) * ptPrev;
            preWallY = prevY + (b.y - prevY) * ptPrev;
            b.x = sx;
            b.y = sy;
            hitWall = true;
            wallT = t;
          }
          break;
        }
      }
    }

    // 1b. Compute earliest parametric Windwall intersection fraction (compared against entity hits below!)
    let windwallT = Infinity;
    if (Array.isArray(battle.windwalls) && battle.windwalls.length > 0) {
      for (const ww of battle.windwalls) {
        if (ww.casterId === b.shooter) continue;
        if (!isFfa && ww.camp === b.camp) continue;
        const tHit = segmentIntersectionT(prevX, prevY, b.x, b.y, ww.ax, ww.ay, ww.bx, ww.by);
        if (tHit !== null && tHit < windwallT) {
          windwallT = tHit;
        }
      }
    }

    // 2. Check entity hits along segment (FRONT-MOST along flight path wins; respects parametric windwallT!)
    const segDx = b.x - prevX;
    const segDy = b.y - prevY;
    const segLenSq = segDx * segDx + segDy * segDy;
    const paramAlong = (tx, ty) =>
      segLenSq > 0.0001 ? clamp(((tx - prevX) * segDx + (ty - prevY) * segDy) / segLenSq, 0, 1) : 0;

    const hitsThisStep = [];
    let bestTarget = null;
    let bestT = Infinity;

    for (const t of battle.tanks.values()) {
      if (t.dead || t.disappeared || t.id === b.shooter || b.hitIds.has(t.id)) continue;
      if (!isFfa && b.camp !== 0 && t.camp === b.camp) continue;
      const tp = battle.getTankPosAt ? battle.getTankPosAt(t, now) : t;
      const dSq = distPointToSegmentSq(tp.x, tp.y, prevX, prevY, b.x, b.y);
      if (dSq <= b.radius * b.radius) {
        if (!b.throughWalls && typeof battle.hasWallBetween === 'function' && battle.hasWallBetween(prevX, prevY, tp.x, tp.y)) {
          continue;
        }
        const hitT = paramAlong(tp.x, tp.y);
        if (hitT > windwallT) continue;
        if (b.pierce) hitsThisStep.push(t);
        else if (hitT < bestT) { bestT = hitT; bestTarget = t; }
      }
    }

    for (const npc of battle.aiNpcs.values()) {
      if (npc.dead || npc.id === b.shooter || npc.isTrap || npc.isHostage || npc.isAiDoor || npc.isPveHazard || npc.damageImmune || b.hitIds.has(npc.id)) continue;
      if (isFfa ? npc.ownerId === b.shooter : (b.camp !== 0 && npc.camp === b.camp)) continue;
      const hitR = Math.max(b.radius, 52, (npc.width || 72) * 0.52);
      const dSq = distPointToSegmentSq(npc.x, npc.y, prevX, prevY, b.x, b.y);
      if (dSq <= hitR * hitR) {
        if (!b.throughWalls && typeof battle.hasWallBetween === 'function' && battle.hasWallBetween(prevX, prevY, npc.x, npc.y)) {
          continue;
        }
        const hitT = paramAlong(npc.x, npc.y);
        if (hitT > windwallT) continue;
        if (b.pierce) hitsThisStep.push(npc);
        else if (hitT < bestT) { bestT = hitT; bestTarget = npc; }
      }
    }

    for (const npc of battle.staticNpcs.values()) {
      if (npc.dead || npc.id === b.shooter || npc.isMarker || !npc.isObstacle || b.hitIds.has(npc.id)) continue;
      if (b.throughWalls) continue;
      if (!npc.isDestructible && !npc.isBase && !npc.isTower && !npc.isPveGate) continue;
      if (npc.camp !== 0 && b.camp !== 0 && npc.camp === b.camp && !npc.isPveGate) continue;
      const halfW = Number(npc.width || 0) * 0.5;
      const halfH = Number(npc.height || 0) * 0.5;
      if (halfW <= 0 || halfH <= 0) continue;
      // Never collide with cover strictly behind the shooter when firing away from it
      const projDot = (npc.x - prevX) * segDx + (npc.y - prevY) * segDy;
      if (projDot < 0 && (Math.abs(npc.x - prevX) > halfW + 4 || Math.abs(npc.y - prevY) > halfH + 4)) continue;
      const hitT = segmentIntersectsAABB(
        prevX,
        prevY,
        b.x,
        b.y,
        npc.x - halfW - 6,
        npc.y - halfH - 6,
        npc.x + halfW + 6,
        npc.y + halfH + 6
      );
      if (hitT !== null) {
        if (hitT > windwallT) continue;
        if (b.pierce && !npc.isPveGate) hitsThisStep.push(npc);
        else if (hitT < bestT) { bestT = hitT; bestTarget = npc; }
      }
    }

    if (!b.pierce && bestTarget) hitsThisStep.push(bestTarget);

    // If Windwall intercepted before any entity hit (or after piercing earlier targets), destroy bullet cleanly
    if (windwallT <= 1 && hitsThisStep.length === 0) {
      frame.overVec.push(bid);
      battle.bullets.delete(bid);
      continue;
    }

    const shooter = battle.getActor(b.shooter);

    // Visual-only companion projectiles (custom `b` art on non-projectile branches) render full flight + explosion
    // without double-dealing damage or debuffs already applied by the skill branch!
    if (b.visualOnly) {
      if (arrived || hitWall || (!b.pierce && hitsThisStep.length > 0)) {
        frame.blowUpVec.push(bid);
        battle.bullets.delete(bid);
      }
      continue;
    }

    // Apply pierce hits (honoring executeCfg, chainLightning, pull/knockback, & intercept!) without destroying bullet unless wall/windwall/arrived
    if (b.pierce && hitsThisStep.length > 0 && !hitWall && !arrived) {
      let chainDone = false;
      let reflected = false;
      for (const target of hitsThisStep) {
        const intercept = onProjectileIntercept(battle, b, target, frame);
        if (intercept === 'absorbed') {
          b.hitIds.add(target.id);
          continue;
        }
        if (intercept === 'reflected') {
          reflected = true;
          break;
        }
        b.hitIds.add(target.id);
        const decay = Math.max(0.55, 1 - (b.hitIds.size - 1) * 0.12);
        const scaledDmg = Math.round(b.damage * decay);
        const hitDmg = b.executeCfg ? computeExecuteBonusDamage(scaledDmg, target, b.executeCfg) : scaledDmg;
        const dealt = battle.applyDamage(shooter, target, hitDmg, {
          skillId: b.skillId,
          harmType: b.harmType,
          canCrit: b.canCrit,
          isBasic: b.isBasic,
          buildingAmend: b.buildingAmend,
          frame,
        });
        if (b.chainLightning && !chainDone && dealt > 0 && shooter) {
          chainDone = true;
          applyChainLightning(battle, shooter, target, hitDmg, b.chainLightning, b.skillId, b.harmType, frame);
        }
        if (b.isBasic && dealt > 0) onBasicAttackHit(battle, shooter, target, dealt, frame);
        if (b.lifesteal > 0 && dealt > 0 && shooter && !shooter.dead) {
          battle.applyHeal(shooter, shooter, Math.round(dealt * b.lifesteal), frame);
        }
        if (!target.dead) {
          if (b.isPull && shooter) {
            applyKnockbackOrPull(battle, shooter, target, 'pull', 340);
            if (b.isLink) applyBuff(battle, target, b.pullBuffId || HOOK_BUFF, b.shooter, 800);
          } else if (b.isKnockback && shooter) {
            applyKnockbackOrPull(battle, shooter, target, 'knockback', 150);
          }
          if (b.buffIds.length > 0) {
            for (const buffId of b.buffIds) {
              const bMeta = resolveBuffMeta(battle.gameData, buffId);
              if (bMeta.aspect < 0) applyBuff(battle, target, buffId, b.shooter);
            }
          }
        }
      }
      if (!reflected && windwallT <= 1) {
        frame.overVec.push(bid);
        battle.bullets.delete(bid);
      }
      continue;
    }

    if (hitsThisStep.length > 0 || hitWall || arrived) {
      // Check direct-hit projectile intercept (Groot 416313 absorb or Zoro/Tsubasa reflect) BEFORE exploding!
      if (!b.pierce && hitsThisStep.length === 1) {
        const intercept = onProjectileIntercept(battle, b, hitsThisStep[0], frame);
        if (intercept === 'reflected') {
          continue;
        }
        if (intercept === 'absorbed') {
          frame.overVec.push(bid);
          battle.bullets.delete(bid);
          continue;
        }
      }
      if (arrived && hitsThisStep.length === 0 && !hitWall && b.aoeRadius <= 0) {
        frame.overVec.push(bid);
      } else {
        // Compute exact impact coordinates along the step so client detonates at obstacle/target face
        // instead of warping past walls/crates/towers/bases via battle_state.gd _dn1_defer!
        let impactX = b.x;
        let impactY = b.y;
        if (!b.pierce && bestTarget && bestT >= 0 && bestT <= 1) {
          impactX = prevX + segDx * bestT;
          impactY = prevY + segDy * bestT;
        }
        const earlyDist = Math.hypot(b.destX - impactX, b.destY - impactY);
        if (!b.isLink && earlyDist > 8) {
          battle.broadcast('TankMessage.UpdateBulletOrbit', {
            m_bullteId: bid,
            m_startX: safeInt16(impactX),
            m_startY: safeInt16(impactY),
            m_destX: safeInt16(impactX),
            m_destY: safeInt16(impactY),
          });
          frame.delVec.push(bid);
        }
        frame.blowUpVec.push(bid);
      }
      battle.bullets.delete(bid);

      const targetsToDamage = new Set(hitsThisStep);
      if (b.aoeRadius > 0 && (hitsThisStep.length > 0 || arrived || hitWall)) {
        const fakeCaster = shooter || { id: b.shooter, camp: b.camp };
        const expX = hitWall ? preWallX : b.x;
        const expY = hitWall ? preWallY : b.y;
        for (const v of findTargetsInArea(battle, fakeCaster, expX, expY, b.aoeRadius, false)) {
          if (b.hitIds.has(v.id)) continue;
          // Non-throughWalls bullet explosions must NEVER splash through solid walls!
          if (!b.throughWalls && typeof battle.hasWallBetween === 'function' && battle.hasWallBetween(expX, expY, v.x, v.y)) {
            continue;
          }
          targetsToDamage.add(v);
        }
      }

      let chainDone = false;
      for (const target of targetsToDamage) {
        const hitDmg = b.executeCfg ? computeExecuteBonusDamage(b.damage, target, b.executeCfg) : b.damage;
        const dealt = battle.applyDamage(shooter, target, hitDmg, {
          skillId: b.skillId,
          harmType: b.harmType,
          canCrit: b.canCrit,
          isBasic: b.isBasic,
          buildingAmend: b.buildingAmend,
          frame,
        });
        if (b.chainLightning && !chainDone && dealt > 0 && shooter) {
          chainDone = true;
          applyChainLightning(battle, shooter, target, hitDmg, b.chainLightning, b.skillId, b.harmType, frame);
        }
        if (b.isBasic && dealt > 0) onBasicAttackHit(battle, shooter, target, dealt, frame);
        if (b.lifesteal > 0 && dealt > 0 && shooter && !shooter.dead) {
          battle.applyHeal(shooter, shooter, Math.round(dealt * b.lifesteal), frame);
        }
        if (!target.dead) {
          if (b.isPull && shooter) {
            applyKnockbackOrPull(battle, shooter, target, 'pull', 340);
            if (b.isLink) applyBuff(battle, target, b.pullBuffId || HOOK_BUFF, b.shooter, 800);
          } else if (b.isKnockback && shooter) {
            applyKnockbackOrPull(battle, shooter, target, 'knockback', 150);
          }
          if (b.buffIds.length > 0) {
            for (const buffId of b.buffIds) {
              const bMeta = resolveBuffMeta(battle.gameData, buffId);
              if (bMeta.aspect < 0) applyBuff(battle, target, buffId, b.shooter);
            }
          }
        }
      }
    }
  }
}

/**
 * Tick lingering AoE bombardment/beam/healing zones & emit 1583 NotifySkillStop on completion.
 */
function tickZones(battle, now, frame) {
  for (let i = battle.activeZones.length - 1; i >= 0; i--) {
    const z = battle.activeZones[i];
    if (now < z.nextTickAt) continue;

    const caster = battle.getActor(z.casterId);
    if (!caster || caster.dead || (z.isChannel && caster.stunned)) {
      if (caster && z.isChannel) cancelChannel(battle, caster);
      battle.activeZones.splice(i, 1);
      continue;
    }

    // Dynamically track caster position for channeled beams!
    if (z.isLine && z.isChannel) {
      const cPos = battle.getTankPosAt ? battle.getTankPosAt(caster, now) : caster;
      const sx = Math.round(cPos.x);
      const sy = Math.round(cPos.y);
      const dx = z.dirX !== undefined ? z.dirX : (z.x - z.startX) / (Math.hypot(z.x - z.startX, z.y - z.startY) || 1);
      const dy = z.dirY !== undefined ? z.dirY : (z.y - z.startY) / (Math.hypot(z.x - z.startX, z.y - z.startY) || 1);
      const bLen = z.beamLen || Math.hypot(z.x - z.startX, z.y - z.startY) || 480;
      z.startX = sx;
      z.startY = sy;
      z.x = Math.round(clamp(sx + dx * bLen, 24, battle.map.width - 24));
      z.y = Math.round(clamp(sy + dy * bLen, 24, battle.map.height - 24));
    }

    const targets = z.isLine
      ? findTargetsInLine(battle, caster, z.startX, z.startY, z.x, z.y, z.radius)
      : findTargetsInArea(battle, caster, z.x, z.y, z.radius, Boolean(z.isHealZone));

    let chainFiredThisTick = false;
    for (const v of targets) {
      if (z.isHealZone) {
        battle.applyHeal(caster, v, z.healAmt || 80, frame);
      } else {
        const zDmg = z.executeCfg ? computeExecuteBonusDamage(z.damage, v, z.executeCfg) : z.damage;
        const dealt = battle.applyDamage(caster, v, zDmg, {
          skillId: z.skillId,
          harmType: z.harmType,
          canCrit: false,
          buildingAmend: z.buildingAmend,
          frame,
        });
        if (z.chainLightningCfg && !chainFiredThisTick && dealt > 0) {
          chainFiredThisTick = true;
          applyChainLightning(battle, caster, v, zDmg, z.chainLightningCfg, z.skillId, z.harmType, frame);
        }
        if (z.lifesteal > 0 && dealt > 0) {
          battle.applyHeal(caster, caster, Math.round(dealt * z.lifesteal), frame);
        }
        if (z.isVortex && !v.dead) {
          applyKnockbackOrPull(battle, { x: z.x, y: z.y }, v, 'pull', z.pullStrength || 96, frame);
          if (z.slowBuffId) applyBuff(battle, v, z.slowBuffId, caster.id, 1200);
        } else if (!v.dead && z.isKnockback) {
          applyKnockbackOrPull(battle, { x: z.x, y: z.y }, v, 'knockback', 120, frame);
        } else if (!v.dead && z.isPull) {
          applyKnockbackOrPull(battle, { x: z.x, y: z.y }, v, 'pull', 120, frame);
        }
      }
      for (const bid of z.buffIds) {
        const bMeta = resolveBuffMeta(battle.gameData, bid);
        if (z.isHealZone ? bMeta.aspect >= 0 : bMeta.aspect < 0) {
          applyBuff(battle, v, bid, caster.id);
        }
      }
    }

    z.remainingTicks -= 1;
    if (z.remainingTicks <= 0) {
      battle.activeZones.splice(i, 1);
      if (z.onComplete === 'phoenix_rebirth' && caster && !caster.dead) {
        // Authentic Phoenix SPACE Egg completion: clear stasis/egg buffs (phoenix_actions.py:74-75),
        // heal + rebirth fire wings nova 334333 + reset E/R CDs!
        for (const eggBid of [334301, 334303, 334304, 334305, 334307]) {
          removeBuffByTemplate(battle, caster, eggBid, frame);
        }
        battle.applyHeal(caster, caster, Math.max(250, Math.round((caster.maxHp || 1800) * 0.5)), frame);
        applyBuff(battle, caster, 334333, caster.id, 2000);
        if (caster.cooldowns) {
          for (const rs of [1, 10]) {
            caster.cooldowns[rs] = 0;
            if (!caster.isBot && caster.skills && caster.skills[rs]) {
              battle.sendTo(caster.id, 'TankMessage.SyncSkillCooltime', {
                m_nPropData: {
                  nPropsId: Number(caster.skills[rs]),
                  bSlotno: rs,
                  iCount: -1,
                  nEndTime: { lowpart: 0, hipart: 0 },
                  nCountCoolTime: { lowpart: 0, hipart: 0 },
                },
                m_nOwnerId: caster.id,
              });
            }
          }
        }
        for (const v of findTargetsInArea(battle, caster, z.x, z.y, 264, false)) {
          if (!v.dead) applyBuff(battle, v, 334332, caster.id, 1500);
        }
      }
      if (z.isChannel && caster.activeChannel && caster.activeChannel.skillId === z.skillId) {
        caster.activeChannel = null;
        battle.broadcast('TankMessage.NotifySkillStop', {
          m_nCasterId: caster.id,
          m_nSkillId: z.skillId,
        });
      }
    } else {
      z.nextTickAt = now + z.intervalMs;
    }
  }
}

function tickChannels(battle, now, frame) {
  if (!battle || !battle.tanks) return;
  for (const t of battle.tanks.values()) {
    const ch = t && t.activeChannel;
    if (!ch || ch.kind !== 'recall') continue;
    if (t.dead || t.stunned || t.silenced) {
      cancelChannel(battle, t);
      continue;
    }
    if (now >= ch.endAt) {
      t.activeChannel = null;
      const pt =
        typeof battle._findClearSpawnNear === 'function'
          ? battle._findClearSpawnNear(t.spawnX, t.spawnY, 0, t.id)
          : { x: t.spawnX, y: t.spawnY };
      t.x = Math.round(pt.x);
      t.y = Math.round(pt.y);
      t.motion = null;
      t.dir = t.camp === 1 ? 3 : 7;
      battle.broadcast('MovementMessage.NotifyTownPortal', {
        m_sceneId: battle.sceneId,
        m_oid: t.id,
        m_x: safeInt16(t.x),
        m_y: safeInt16(t.y),
      });
      frame.skillVec.push({
        m_nCasterId: t.id,
        m_nTargetId: t.id,
        m_nSkillId: 409,
        m_StartX: safeInt16(t.x),
        m_StartY: safeInt16(t.y),
        m_x: safeInt16(t.x),
        m_y: safeInt16(t.y),
        m_isReady: 0,
        m_nCount: 1,
      });
    }
  }
}

module.exports = {
  BUFF_STEALTH_SET,
  BUFF_RADAR_SET,
  BUFF_DISAPPEAR_SET,
  BUFF_REVERSAL_SET,
  NO_COLLIDE_SET,
  ONE_WAY_NO_COLLIDE_SET,
  TORNADO_LIFT_ID,
  TORNADO_GUARD_SET,
  ENERGY_PILLARS_SET,
  syncStatusConstants,
  buildSkinEffectMap,
  translateSkinId,
  emitDisplacement,
  LINK_BULLETS,
  TRACE_BULLETS,
  HOOK_BUFF,
  ICONIC_TANK_KITS,
  safeNum,
  msToU64Words,
  getResolvedTankKit,
  computeBaseStats,
  getTankSkillSlots,
  resolveSkillMeta,
  resolveBuffMeta,
  resolveRenderableSummonNpcId,
  resolveValidSwapSkillId,
  hasValidHudSkillIcon,
  hasCustomBulletExhibit,
  getSkillVecReadyFlag,
  SCRIPTED_SKILL_VFX,
  pickRenderableBulletTemplate,
  initTankSkillCharges,
  getSlotChargeWire,
  tickSkillCharges,
  resetSkillCharges,
  tickTankResources,
  onPreDeath,
  onProjectileIntercept,
  recomputeEffectiveStats,
  hasBuffTemplate,
  recomputeTotalShield,
  applyShieldBuff,
  absorbShieldDamage,
  applyBuff,
  removeBuff,
  removeBuffByTemplate,
  clearBuffs,
  serializeBuffVec,
  segmentIntersectionT,
  raycastStaticWall,
  applyRespawnShield,
  applyTankPassives,
  onBasicAttackHit,
  onTakeDamage,
  onTankKillOrAssist,
  cancelChannel,
  triggerSlotSwap,
  restoreSlotSwap,
  tickSlotSwaps,
  clearAllSlotSwaps,
  clearActorCombatState,
  tickBuffs,
  calculateDamage,
  traceWalkableDash,
  findBlinkLanding,
  applyKnockbackOrPull,
  spawnWindwall,
  computeExecuteBonusDamage,
  applyChainLightning,
  castSkill,
  spawnBullet,
  tickPendingShots,
  tickBullets,
  tickZones,
  tickChannels,
};
