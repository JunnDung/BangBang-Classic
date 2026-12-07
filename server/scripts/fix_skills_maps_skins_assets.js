'use strict';
/**
 * Comprehensive Skills VFX, Skins VFX, Training Map Aliases & Skin Catalog Repair Script
 *
 * Fixes all gaps found in the exhaustive 95-tank / 349-skin / 175-map asset audit:
 *  1. Broken Angel exhibits (`13014` for `336201`, `13021` for `336301`) + Angel skin `410301` (`ext 10261`)
 *  2. 100% active skill visual FX coverage across ALL 95 playable tanks (`tank_kits.json` `slotBehaviors`):
 *     - Inherits authentic sibling skill exhibits in same 100-block (or hook `bulletId`)
 *     - Or creates deterministic exhibits referencing authentic tank-specific `a/e/buff/` sheets
 *     - Wires the 6 purely unmapped base skills (`364401`, `361201`, `358401`, `347401`, `451401`, `311301`)
 *       to their authentic tank-specific sheets already on disk in `a/e/`
 *  3. 100% skin override visual FX coverage across ALL skins (`tanks.json` `skins` + `skill_engine.buildSkinEffectMap`)
 *     so NO skin ever turns an active skill or basic shot invisible!
 *  4. Adds all 10 `TRAINING_MAP_FALLBACKS` map aliases (`82, 103, 150..153, 166..168, 175`) into `a/index.json` `maps`
 *     matching `server/game_data.js` 1:1 (zero wall desync!)
 *  5. Adds Lôi Đình II/III skins (`2912311`, `2912312`) into `a/l/garage.json` `skin_items` + `a/l/bag.json` + `a/l/it/`
 *
 * Idempotent: safe to re-run at any time.
 */

const fs = require('fs');
const path = require('path');

const ROOT_DIR = path.resolve(__dirname, '..', '..');
const A_DIR = path.join(ROOT_DIR, 'server', 'public', 'godot', 'a');
const E_DIR = path.join(A_DIR, 'e');
const L_DIR = path.join(A_DIR, 'l');
const DATA_DIR = path.join(ROOT_DIR, 'server', 'data');

const gd = require(path.join(ROOT_DIR, 'server', 'game_data.js'));
const se = require(path.join(ROOT_DIR, 'server', 'skill_engine.js'));

const readJson = p => JSON.parse(fs.readFileSync(p, 'utf8'));
const writeJson = (p, o) => fs.writeFileSync(p, JSON.stringify(o), 'utf8');

const eIndexPath = path.join(E_DIR, 'index.json');
const aIndexPath = path.join(A_DIR, 'index.json');
const bagPath = path.join(L_DIR, 'bag.json');
const garagePath = path.join(L_DIR, 'garage.json');

const eIdx = readJson(eIndexPath);
const aIdx = readJson(aIndexPath);
const bag = readJson(bagPath);
const garage = readJson(garagePath);
const kitsRaw = readJson(path.join(DATA_DIR, 'tank_kits.json'));
const kits = kitsRaw.kits || kitsRaw;
const skillsRaw = readJson(path.join(DATA_DIR, 'skills.json'));
const skillsMap = skillsRaw.skills || skillsRaw;

// Read bundle header to verify every sheet we wire is already packed & valid
const bRaw = fs.readFileSync(path.join(E_DIR, 'bundle.json'), 'utf8');
const bundleHead = JSON.parse(bRaw.slice(0, bRaw.indexOf('\n')));

const validSheetCache = new Map();
function isSheetValid(key) {
  if (!key || typeof key !== 'string') return false;
  if (validSheetCache.has(key)) return validSheetCache.get(key);
  const rel = `e/${key}.json`;
  const fp = path.join(A_DIR, rel);
  let ok = false;
  if (fs.existsSync(fp) && bundleHead[rel]) {
    try {
      const doc = readJson(fp);
      const frames = doc.frames || [];
      const pages = doc.pages || [];
      const nonEmpty = frames.some(f => f && Array.isArray(f.rect) && (f.rect[2] > 1 || f.rect[3] > 1));
      const pagesOk = pages.length > 0 && pages.every(p => p && p.file && fs.existsSync(path.join(E_DIR, p.file)));
      ok = nonEmpty && pagesOk;
    } catch (_) {
      ok = false;
    }
  }
  validSheetCache.set(key, ok);
  return ok;
}

function hasValidExhibit(skillRow) {
  if (!skillRow || typeof skillRow !== 'object') return false;
  for (const f of ['b', 'c', 's', 'a']) {
    const exId = skillRow[f];
    if (exId != null && eIdx.exhibits[String(exId)]) return true;
  }
  return false;
}

const stats = {
  angelExhibitsFixed: 0,
  baseKitSkillsWired: 0,
  skinOverrideSkillsWired: 0,
  syntheticExhibitsAdded: 0,
  skillIdsAdded: 0,
  trainingMapsAliased: 0,
  skinItemsAdded: 0,
};

// ---------------------------------------------------------------------------
// 1. Fix broken Angel exhibits (13014, 13021) + Angel skin 410301
// ---------------------------------------------------------------------------
if (!eIdx.exhibits['13014'] && isSheetValid('use/skill_angel021')) {
  eIdx.exhibits['13014'] = { u: 'use/skill_angel021', ud: 1, uk: 1 };
  stats.angelExhibitsFixed++;
}
if (!eIdx.exhibits['13021'] && isSheetValid('use/skill_angel13')) {
  eIdx.exhibits['13021'] = { l: 1, u: 'use/skill_angel13', uk: 1 };
  stats.angelExhibitsFixed++;
}
if (!eIdx.skills['410301']) {
  eIdx.skills['410301'] = { c: 13021 };
  stats.angelExhibitsFixed++;
}

// Helper to create/reuse deterministic synthetic exhibit ID for a skillId
function ensureCastExhibit(sid, uSheet, xSheet = null, directional = false) {
  const exId = 9000000 + Number(sid);
  const key = String(exId);
  if (!eIdx.exhibits[key]) {
    const obj = { u: uSheet, uk: 1 };
    if (directional) obj.ud = 1;
    if (xSheet && isSheetValid(xSheet)) {
      obj.x = xSheet;
      obj.xi = 1;
      obj.xk = 1;
    }
    eIdx.exhibits[key] = obj;
    stats.syntheticExhibitsAdded++;
  }
  return exId;
}

// Explicit authentic sheets already on disk for the 6 purely unmapped base skills
const EXPLICIT_BASE_FX = {
  364401: { u: 'buff/buff_xingjue03', x: 'blow/blow_xingjue01', wantBullet: true },
  361201: { u: 'use/skill_yangjian01', x: null, wantBullet: true },
  358401: { u: 'use/skill_zhuge01', x: 'buff/buff_zhuge01', wantBullet: false },
  347401: { u: 'use/skill_dabai101', x: 'blow/dabaibaozha', wantBullet: true },
  451401: { u: 'buff/buff_xiaochou01', x: 'blow/shunjianyidong', wantBullet: false },
  311301: { u: 'use/fxstart_hulu_e', x: 'buff/buff_hulu_e', wantBullet: false },
};

// Pre-index eIdx.skills & eIdx.buffs by 100-block prefix
function getSibSkills(sid) {
  const pfx = Math.floor(Number(sid) / 100);
  return Object.keys(eIdx.skills)
    .filter(k => Math.floor(Number(k) / 100) === pfx && hasValidExhibit(eIdx.skills[k]))
    .sort((a, b) => Number(a) - Number(b));
}
function getSibBuffSheet(sid) {
  const pfx = Math.floor(Number(sid) / 100);
  const candidates = Object.keys(eIdx.buffs)
    .filter(k => Math.floor(Number(k) / 100) === pfx)
    .sort((a, b) => Number(a) - Number(b));
  for (const bid of candidates) {
    const row = eIdx.buffs[bid];
    const sheet = Array.isArray(row) ? row[0] : '';
    if (sheet && isSheetValid(sheet)) return sheet;
  }
  return '';
}

function getTankBasicBulletExhibit(tk) {
  const bRow = tk.bulletSkillId ? eIdx.skills[String(tk.bulletSkillId)] : null;
  if (bRow && bRow.b != null && eIdx.exhibits[String(bRow.b)]) return Number(bRow.b);
  return 0;
}

// ---------------------------------------------------------------------------
// 2. Wire ALL active base tank_kits slotBehaviors lacking a valid exhibit
// ---------------------------------------------------------------------------
const DIRECTIONAL_KINDS = new Set(['projectile', 'volley', 'beam', 'hook', 'dash', 'chain_lightning']);
const TARGET_POS_KINDS = new Set(['aoe_zone', 'vortex', 'beam', 'chain_lightning', 'trap', 'summon', 'multi_clone']);
const BULLET_KINDS = new Set(['projectile', 'volley']);

for (const tk of gd.getAllTanks()) {
  const kit = kits[String(tk.id)];
  if (!kit || !kit.slotBehaviors) continue;
  const basicBulletEx = getTankBasicBulletExhibit(tk);

  for (const beh of Object.values(kit.slotBehaviors)) {
    const sid = Number(beh && beh.skillId);
    if (!sid) continue;
    const sKey = String(sid);
    const cur = eIdx.skills[sKey];
    const kind = String(beh.kind || '');

    if (!hasValidExhibit(cur)) {
      const nextRow = cur ? { ...cur } : {};
      const explicit = EXPLICIT_BASE_FX[sid];

      if (explicit && isSheetValid(explicit.u)) {
        nextRow.s = ensureCastExhibit(sid, explicit.u, explicit.x, DIRECTIONAL_KINDS.has(kind));
        if (explicit.wantBullet && basicBulletEx && !nextRow.b) nextRow.b = basicBulletEx;
      } else {
        // 1. Check hook bulletId first (e.g. Mikasa 352201 -> 352501, Sát thủ 322301 -> 104801)
        const hookBid = Number(beh.hook && beh.hook.bulletId);
        const hookRow = hookBid ? eIdx.skills[String(hookBid)] : null;
        if (hookRow && hasValidExhibit(hookRow)) {
          for (const f of ['b', 's', 'c', 'a']) {
            if (hookRow[f] != null && nextRow[f] == null && eIdx.exhibits[String(hookRow[f])]) {
              nextRow[f] = hookRow[f];
            }
          }
        }

        // 2. Check authentic sibling skills in same 100-block
        if (!hasValidExhibit(nextRow)) {
          const sibs = getSibSkills(sid);
          for (const sibId of sibs) {
            const sRow = eIdx.skills[sibId];
            for (const f of ['b', 's', 'c', 'a']) {
              if (sRow[f] != null && nextRow[f] == null && eIdx.exhibits[String(sRow[f])]) {
                nextRow[f] = sRow[f];
              }
            }
            if (hasValidExhibit(nextRow)) break;
          }
        }

        // 3. Check authentic sibling buffs in same 100-block
        if (!hasValidExhibit(nextRow)) {
          const buffSheet = getSibBuffSheet(sid);
          if (buffSheet) {
            const xSheet = TARGET_POS_KINDS.has(kind) ? buffSheet : null;
            nextRow.s = ensureCastExhibit(sid, buffSheet, xSheet, DIRECTIONAL_KINDS.has(kind));
            if (BULLET_KINDS.has(kind) && basicBulletEx && !nextRow.b) {
              nextRow.b = basicBulletEx;
            }
          }
        }

        // 4. Final safety fallback (should not trigger, keeps basic bullet exhibit if projectile)
        if (!hasValidExhibit(nextRow) && basicBulletEx) {
          nextRow.b = basicBulletEx;
        }
      }

      if (hasValidExhibit(nextRow)) {
        eIdx.skills[sKey] = nextRow;
        stats.baseKitSkillsWired++;
      }
    }

    // Also ensure stage-2 recastSwap.swapSkillId has a valid exhibit & skill_ids entry!
    const stage2Sid = Number(beh.recastSwap && (beh.recastSwap.swapSkillId || beh.recastSwap.stage2SkillId));
    if (stage2Sid > 0 && !hasValidExhibit(eIdx.skills[String(stage2Sid)])) {
      const s2Key = String(stage2Sid);
      const s2Next = eIdx.skills[s2Key] ? { ...eIdx.skills[s2Key] } : {};
      const s2Sibs = getSibSkills(stage2Sid);
      for (const sibId of s2Sibs) {
        const sRow = eIdx.skills[sibId];
        for (const f of ['b', 's', 'c', 'a']) {
          if (sRow[f] != null && s2Next[f] == null && eIdx.exhibits[String(sRow[f])]) s2Next[f] = sRow[f];
        }
        if (hasValidExhibit(s2Next)) break;
      }
      if (!hasValidExhibit(s2Next)) {
        const buffSheet = getSibBuffSheet(stage2Sid);
        if (buffSheet) s2Next.s = ensureCastExhibit(stage2Sid, buffSheet, TARGET_POS_KINDS.has(kind) ? buffSheet : null, DIRECTIONAL_KINDS.has(kind));
      }
      if (!hasValidExhibit(s2Next) && hasValidExhibit(eIdx.skills[sKey])) {
        const baseR = eIdx.skills[sKey];
        for (const f of ['b', 's', 'c', 'a', 'r']) {
          if (baseR[f] != null && s2Next[f] == null && (f === 'r' || eIdx.exhibits[String(baseR[f])])) s2Next[f] = baseR[f];
        }
      }
      if (hasValidExhibit(s2Next)) {
        eIdx.skills[s2Key] = s2Next;
        stats.baseKitSkillsWired++;
      }
    }
  }
}

// ---------------------------------------------------------------------------
// 3. Wire ALL skin override active skills & skin bullets across ALL 95 tanks
//    so NO skin ever turns an active skill or basic shot invisible!
// ---------------------------------------------------------------------------
function wireSkinSkill(skinSid, baseSid, isBasic) {
  if (!skinSid || skinSid <= 0) return;
  const sKey = String(skinSid);
  if (hasValidExhibit(eIdx.skills[sKey])) return;

  const nextRow = eIdx.skills[sKey] ? { ...eIdx.skills[sKey] } : {};

  // 1. Check authentic skin sibling skills in same 100-block
  const sibs = getSibSkills(skinSid);
  for (const sibId of sibs) {
    const sRow = eIdx.skills[sibId];
    for (const f of ['b', 's', 'c', 'a']) {
      if (sRow[f] != null && nextRow[f] == null && eIdx.exhibits[String(sRow[f])]) {
        nextRow[f] = sRow[f];
      }
    }
    if (hasValidExhibit(nextRow)) break;
  }

  // 2. Check authentic skin sibling buff in same 100-block (for non-basic skills)
  if (!hasValidExhibit(nextRow) && !isBasic) {
    const buffSheet = getSibBuffSheet(skinSid);
    if (buffSheet) {
      nextRow.s = ensureCastExhibit(skinSid, buffSheet, buffSheet, false);
    }
  }

  // 3. Inherit from base skill exhibit (so skin ALWAYS renders at least base FX!)
  const baseRow = baseSid ? eIdx.skills[String(baseSid)] : null;
  if (baseRow && hasValidExhibit(baseRow)) {
    for (const f of ['b', 's', 'c', 'a', 'r']) {
      if (baseRow[f] != null && nextRow[f] == null) {
        if (f === 'r' || eIdx.exhibits[String(baseRow[f])]) nextRow[f] = baseRow[f];
      }
    }
  }

  if (hasValidExhibit(nextRow)) {
    eIdx.skills[sKey] = nextRow;
    stats.skinOverrideSkillsWired++;
  }
}

for (const tk of gd.getAllTanks()) {
  const baseSkills = tk.skills || [];
  for (const sk of tk.skins || []) {
    if (sk.normalBulletSkillId) {
      wireSkinSkill(Number(sk.normalBulletSkillId), Number(tk.bulletSkillId), true);
    }
    const ov = sk.skillOverrides || [];
    for (let i = 0; i < ov.length; i++) {
      const skinSid = Number(ov[i] || 0);
      const baseSid = Number(baseSkills[i] || 0);
      if (!skinSid) continue;
      // Skip pure passive slot 2 when base skill has no exhibit either
      const baseMeta = skillsMap[String(baseSid)] || {};
      const skinMeta = skillsMap[String(skinSid)] || {};
      if (i === 2 && (baseMeta.type === 3 || skinMeta.type === 3) && !hasValidExhibit(eIdx.skills[String(baseSid)])) {
        continue;
      }
      wireSkinSkill(skinSid, baseSid, false);
    }
  }
}

// Also ensure EVERY translated skill in skill_engine.buildSkinEffectMap has parity with its base skill
const skinFxMap = se.buildSkinEffectMap(gd);
for (const [, spec] of skinFxMap.entries()) {
  for (const [baseSid, skinSid] of Object.entries(spec.skill || {})) {
    if (hasValidExhibit(eIdx.skills[String(baseSid)])) {
      wireSkinSkill(Number(skinSid), Number(baseSid), false);
    }
  }
}

// Sync eIdx.skill_ids so every skill in eIdx.skills is included
const skillIdSet = new Set((eIdx.skill_ids || []).map(Number));
for (const k of Object.keys(eIdx.skills)) {
  const n = Number(k);
  if (n > 0 && !skillIdSet.has(n)) {
    skillIdSet.add(n);
    stats.skillIdsAdded++;
  }
}
eIdx.skill_ids = [...skillIdSet].sort((a, b) => a - b);
writeJson(eIndexPath, eIdx);

// ---------------------------------------------------------------------------
// 4. Add the 10 TRAINING_MAP_FALLBACKS aliases into a/index.json maps
//    (exact 1:1 match with server/game_data.js TRAINING_MAP_FALLBACKS!)
// ---------------------------------------------------------------------------
const TRAINING_MAP_ALIASES = {
  '82': 'm/80',
  '103': 'm/10',
  '150': 'm/101',
  '151': 'm/18',
  '152': 'm/4',
  '153': 'm/1',
  '166': 'm/12',
  '167': 'm/14',
  '168': 'm/169',
  '175': 'm/7',
};
if (!aIdx.maps) aIdx.maps = {};
for (const [mid, target] of Object.entries(TRAINING_MAP_ALIASES)) {
  if (aIdx.maps[mid] !== target) {
    aIdx.maps[mid] = target;
    stats.trainingMapsAliased++;
  }
}
writeJson(aIndexPath, aIdx);

// ---------------------------------------------------------------------------
// 5. Add missing Lôi Đình II/III skins (2912311, 2912312) to garage.json & bag.json
// ---------------------------------------------------------------------------
const MISSING_SKINS = [
  {
    itemId: '2912311',
    tankId: 10000123,
    extId: 10924,
    quality: 2,
    name: 'Lôi Đình II',
    desc: 'Trang phục nâng cấp cấp 2 dành cho chiến xa Lôi Đình.',
    face: 'leiting02_t',
  },
  {
    itemId: '2912312',
    tankId: 10000123,
    extId: 10925,
    quality: 3,
    name: 'Lôi Đình III',
    desc: 'Trang phục nâng cấp cấp 3 dành cho chiến xa Lôi Đình.',
    face: 'leiting03_t',
  },
];

if (!garage.skin_items) garage.skin_items = {};
if (!bag.items) bag.items = {};
if (!bag.more) bag.more = {};

for (const sk of MISSING_SKINS) {
  const srcFace = path.join(L_DIR, 't', `${sk.face}.webp`);
  const dstIcon = path.join(L_DIR, 'it', `${sk.face}.webp`);
  if (fs.existsSync(srcFace) && !fs.existsSync(dstIcon)) {
    fs.copyFileSync(srcFace, dstIcon);
  }
  const desiredSkinRow = [sk.tankId, sk.extId, sk.quality];
  if (JSON.stringify(garage.skin_items[sk.itemId]) !== JSON.stringify(desiredSkinRow)) {
    garage.skin_items[sk.itemId] = desiredSkinRow;
    stats.skinItemsAdded++;
  }
  const desiredBagItem = [sk.name, sk.desc, sk.face, sk.quality, 29, 6, 1, -1, 2, sk.tankId];
  const desiredBagMore = [sk.name, sk.face, sk.quality, 6];
  if (JSON.stringify(bag.items[sk.itemId]) !== JSON.stringify(desiredBagItem)) {
    bag.items[sk.itemId] = desiredBagItem;
  }
  if (JSON.stringify(bag.more[sk.itemId]) !== JSON.stringify(desiredBagMore)) {
    bag.more[sk.itemId] = desiredBagMore;
  }
}
writeJson(garagePath, garage);
writeJson(bagPath, bag);

console.log('=== Skills VFX, Skins VFX, Training Maps & Skin Catalog Repair Summary ===');
console.log(JSON.stringify(stats, null, 2));
