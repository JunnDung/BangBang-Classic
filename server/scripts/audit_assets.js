'use strict';

const fs = require('fs');
const path = require('path');

const ROOT_DIR = path.resolve(__dirname, '..', '..');
const PUBLIC_GODOT = path.join(ROOT_DIR, 'server', 'public', 'godot');
const A_DIR = path.join(PUBLIC_GODOT, 'a');
const AV_DIR = path.join(PUBLIC_GODOT, 'av');
const LIVE_JSON_PATH = path.join(PUBLIC_GODOT, 'lv', 'live.json');
const PACK_VER_PATH = path.join(ROOT_DIR, 'client_godot', 'assets', 'pack_ver.json');

function readJson(p) {
  return JSON.parse(fs.readFileSync(p, 'utf8'));
}

// Collect all versioned override relative paths under av/<ver>/...
const avFiles = new Map(); // rel -> fullPath
function walkAv(dir, verPrefix) {
  if (!fs.existsSync(dir)) return;
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, ent.name);
    if (ent.isDirectory()) {
      walkAv(full, verPrefix ? `${verPrefix}/${ent.name}` : ent.name);
    } else if (verPrefix) {
      const slash = verPrefix.indexOf('/');
      const rel = slash >= 0 ? `${verPrefix.slice(slash + 1)}/${ent.name}` : ent.name;
      if (!avFiles.has(rel)) avFiles.set(rel, full);
    }
  }
}
walkAv(AV_DIR, '');

const packVer = fs.existsSync(PACK_VER_PATH) ? readJson(PACK_VER_PATH) : { v: 0, buckets: {} };
const resolveCache = new Map();
const webpValidCache = new Map();

function resolveAssetPath(rel) {
  if (!rel) return null;
  const norm = rel.replace(/\\/g, '/').replace(/^\/+/, '');
  if (resolveCache.has(norm)) return resolveCache.get(norm);
  let found = null;
  const direct = path.join(A_DIR, norm);
  if (fs.existsSync(direct)) {
    found = direct;
  } else if (avFiles.has(norm)) {
    found = avFiles.get(norm);
  } else if (packVer.buckets) {
    for (const bucket of Object.keys(packVer.buckets)) {
      const p = path.join(AV_DIR, bucket, norm);
      if (fs.existsSync(p)) {
        found = p;
        break;
      }
    }
  }
  resolveCache.set(norm, found);
  return found;
}

function hasValidWebpHeader(fullPath) {
  if (webpValidCache.has(fullPath)) return webpValidCache.get(fullPath);
  let ok = false;
  try {
    const st = fs.statSync(fullPath);
    if (st.isFile() && st.size > 12) {
      const fd = fs.openSync(fullPath, 'r');
      const buf = Buffer.alloc(12);
      const n = fs.readSync(fd, buf, 0, 12, 0);
      fs.closeSync(fd);
      ok = n === 12
        && buf[0] === 0x52 && buf[1] === 0x49 && buf[2] === 0x46 && buf[3] === 0x46
        && buf[8] === 0x57 && buf[9] === 0x45 && buf[10] === 0x42 && buf[11] === 0x50;
    }
  } catch (_) {
    ok = false;
  }
  webpValidCache.set(fullPath, ok);
  return ok;
}

function hasAsset(rel) {
  const full = resolveAssetPath(rel);
  if (!full) return false;
  if (full.toLowerCase().endsWith('.webp')) {
    return hasValidWebpHeader(full);
  }
  return true;
}

const report = {
  checked: 0,
  present: 0,
  missing: [],
  corruptWebp: [],
  issues: [],
  byCategory: {},
};

function bumpCat(category, ok) {
  report.checked++;
  if (!report.byCategory[category]) {
    report.byCategory[category] = { checked: 0, present: 0, missing: 0 };
  }
  report.byCategory[category].checked++;
  if (ok) {
    report.present++;
    report.byCategory[category].present++;
  } else {
    report.byCategory[category].missing++;
  }
}

function checkRef(category, rel, context) {
  const full = resolveAssetPath(rel);
  if (!full) {
    bumpCat(category, false);
    report.missing.push({ category, rel, context });
    return false;
  }
  if (full.toLowerCase().endsWith('.webp') && !hasValidWebpHeader(full)) {
    bumpCat(category, false);
    report.corruptWebp.push({ category, rel, full, context });
    report.missing.push({ category, rel: `${rel} [INVALID WEBP HEADER]`, context });
    return false;
  }
  bumpCat(category, true);
  return true;
}

// 1. a/index.json -> tanks, externals (a/c/<id>.json + sheet .webp), maps (a/m/<id>/map.json)
const aIndex = readJson(path.join(A_DIR, 'index.json'));
const checkedComp = new Set();
for (const [extId, spec] of Object.entries(aIndex.externals || {})) {
  for (const part of ['body', 'turret']) {
    const cid = spec && spec[part];
    if (!cid || checkedComp.has(cid)) continue;
    checkedComp.add(cid);
    const jsonRel = `c/${cid}.json`;
    if (checkRef('tank_components', jsonRel, `external=${extId} ${part}`)) {
      const compPath = path.join(A_DIR, jsonRel);
      if (fs.existsSync(compPath)) {
        const comp = readJson(compPath);
        const sheets = Array.isArray(comp.pages) ? comp.pages
          : (Array.isArray(comp.sheets) ? comp.sheets : (comp.sheet ? [comp.sheet] : []));
        for (const sh of sheets) {
          const file = typeof sh === 'string' ? sh : (sh && (sh.file || sh.name));
          if (file) checkRef('tank_components', file.startsWith('c/') ? file : `c/${file}`, `comp=${cid}`);
        }
      }
    }
  }
}

// 2. a/m/*/map.json -> map.json + visual.images .webp files
for (const [mapId, relDir] of Object.entries(aIndex.maps || {})) {
  const mapRel = `${relDir}/map.json`;
  if (checkRef('maps', mapRel, `mapId=${mapId}`)) {
    const doc = readJson(path.join(A_DIR, mapRel));
    const imgs = doc && doc.visual && doc.visual.images;
    if (imgs && typeof imgs === 'object') {
      const seenImg = new Set();
      const vals = Array.isArray(imgs) ? imgs : Object.values(imgs);
      for (const item of vals) {
        const fname = typeof item === 'string' ? item : (item && (item.file || item.path || item.webp));
        if (!fname || seenImg.has(fname)) continue;
        seenImg.add(fname);
        const target = fname.includes('/') ? fname : `${relDir}/${fname}`;
        checkRef('map_visuals', target, `mapId=${mapId}`);
      }
    }
  }
}

// 3. a/e/index.json -> sprays, tank_born, tank_hurt, tank_speed, tank_faces, skill_names
const eIndex = readJson(path.join(A_DIR, 'e', 'index.json'));
const checkedFx = new Set();
function checkFxPath(cat, stem, ctx) {
  if (!stem || typeof stem !== 'string' || checkedFx.has(stem)) return;
  checkedFx.add(stem);
  const rel = stem.endsWith('.json') || stem.endsWith('.webp') ? `e/${stem}` : `e/${stem}.json`;
  checkRef(cat, rel, ctx);
}
for (const [sid, stem] of Object.entries(eIndex.sprays || {})) {
  if (stem) checkRef('fx_sprays', `l/sp/${stem}.webp`, `spray=${sid}`);
}
for (const [fid, arr] of Object.entries(eIndex.tank_faces || {})) {
  if (Array.isArray(arr) && arr[0]) checkFxPath('fx_faces', arr[0], `face=${fid}`);
}
for (const [skid, stem] of Object.entries(eIndex.skill_names || {})) {
  checkFxPath('fx_skill_names', stem, `skill=${skid}`);
}
for (const k of ['tank_born', 'tank_face', 'tank_hurt', 'tank_speed']) {
  if (eIndex[k]) checkFxPath('fx_core', eIndex[k], k);
}

// 4. a/s/index.json -> audio files
const sIndex = readJson(path.join(A_DIR, 's', 'index.json'));
const checkedSound = new Set();
function checkSound(folder, stem, ctx) {
  if (!stem || typeof stem !== 'string') return;
  const rel = `s/${folder}/${stem}.mp3`;
  if (checkedSound.has(rel)) return;
  checkedSound.add(rel);
  checkRef(`audio_${folder}`, rel, ctx);
}
for (const [id, name] of Object.entries(sIndex.sk || {})) checkSound('f', name, `sk=${id}`);
for (const [id, arr] of Object.entries(sIndex.b || {})) {
  if (Array.isArray(arr)) {
    if (arr[0]) checkSound('f', arr[0], `b=${id}[0]`);
    if (arr[1]) checkSound('x', arr[1], `b=${id}[1]`);
  }
}
for (const [id, arr] of Object.entries(sIndex.n || {})) {
  if (Array.isArray(arr)) {
    for (const nm of arr) if (nm) checkSound('n', nm, `n=${id}`);
  }
}
for (const [id, name] of Object.entries(sIndex.bf || {})) checkSound('f', name, `bf=${id}`);
for (const [id, name] of Object.entries(sIndex.d || {})) checkSound('d', name, `d=${id}`);
for (const [id, name] of Object.entries(sIndex.h || {})) checkSound('d', name, `h=${id}`);
for (const name of sIndex.k || []) checkSound('k', name, 'kill');
for (const name of sIndex.m || []) checkSound('m', name, 'bgm');
for (const name of sIndex.u || []) checkSound('u', name, 'ui');
for (const [id, arr] of Object.entries(sIndex.c || {})) {
  if (Array.isArray(arr)) {
    for (const nm of arr) if (nm) checkSound('f', nm, `c=${id}`);
  }
}

// 4.5 a/i/index.json -> skill & buff icons
const iIndex = readJson(path.join(A_DIR, 'i', 'index.json'));
const checkedSkillIcon = new Set();
for (const [sid, row] of Object.entries(iIndex.skills || {})) {
  const stem = Array.isArray(row) ? row[0] : '';
  if (!stem || checkedSkillIcon.has(stem)) continue;
  checkedSkillIcon.add(stem);
  const rel = hasAsset(`i/s/${stem}.webp`) ? `i/s/${stem}.webp`
    : (hasAsset(`i/s4/${stem}.webp`) ? `i/s4/${stem}.webp` : `i/${stem}.webp`);
  checkRef('skill_icons', rel, `skill=${sid}`);
}
const checkedBuffIcon = new Set();
for (const [bid, row] of Object.entries(iIndex.buffs || {})) {
  const stem = Array.isArray(row) ? row[0] : '';
  if (!stem || checkedBuffIcon.has(stem)) continue;
  checkedBuffIcon.add(stem);
  const rel = hasAsset(`i/b/${stem}.webp`) ? `i/b/${stem}.webp` : `i/${stem}.webp`;
  checkRef('buff_icons', rel, `buff=${bid}`);
}

// 4.6 a/l/index.json -> character avatars (l/av/) AND avatar heads (l/h/)
const lIndex = readJson(path.join(A_DIR, 'l', 'index.json'));
const checkedAv = new Set();
const checkedHead = new Set();
for (const [avId, stem] of Object.entries(lIndex.avatars || {})) {
  if (!stem) continue;
  if (!checkedAv.has(stem)) {
    checkedAv.add(stem);
    checkRef('avatars', `l/av/${stem}.webp`, `avatar=${avId}`);
  }
  if (!checkedHead.has(stem)) {
    checkedHead.add(stem);
    checkRef('avatar_heads', `l/h/${stem}.webp`, `avatar=${avId}`);
  }
}
for (const extraHead of ['boy021', 'boy044', 'girl003']) {
  if (!checkedHead.has(extraHead)) {
    checkedHead.add(extraHead);
    checkRef('avatar_heads', `l/h/${extraHead}.webp`, `explicit=${extraHead}`);
  }
}

// 4.7 a/l/garage.json -> ALL tank/skin faces MUST exist as valid RIFF/WEBP in a/l/t/<face>.webp!
const gd = require('../game_data');
const garageJson = readJson(path.join(A_DIR, 'l', 'garage.json'));
const bagJson = readJson(path.join(A_DIR, 'l', 'bag.json'));
const bagxJson = readJson(path.join(A_DIR, 'l', 'bagx.json'));

const checkedFaces = new Set();
for (const [extId, face] of Object.entries(garageJson.faces || {})) {
  if (!face || checkedFaces.has(face)) continue;
  checkedFaces.add(face);
  checkRef('garage_faces', `l/t/${face}.webp`, `ext=${extId}`);
}

// 4.8 a/l/bagx.json -> ALL profile decorations (l/or/)
const checkedOrnate = new Set();
for (const [oid, stem] of Object.entries(bagxJson.ornate || {})) {
  if (!stem || checkedOrnate.has(stem)) continue;
  checkedOrnate.add(stem);
  checkRef('decorations', `l/or/${stem}.webp`, `ornate=${oid}`);
}
if (!checkedOrnate.has('springFestival_2016')) {
  checkRef('decorations', 'l/or/springFestival_2016.webp', 'explicit=springFestival_2016');
}

// 4.9 Phase 8: ALL 126/126 Honor badges (l/hn/), ALL 11/11 Garage big portraits (l/tb/), and 100% of l/bag.json item icons (l/it/)
const checkedHonors = new Set();
for (const [hid, row] of Object.entries(bagJson.honors || {})) {
  const key = Array.isArray(row) && row.length >= 3 ? String(row[2] || '').trim() : '';
  if (!key || checkedHonors.has(key)) continue;
  checkedHonors.add(key);
  checkRef('honors_hn', `l/hn/${key}.webp`, `honor=${hid}`);
}

const bigKeys = Array.isArray(garageJson.big) ? garageJson.big : Object.keys(garageJson.big || {});
for (const bkey of new Set(bigKeys.filter(Boolean))) {
  checkRef('garage_big', `l/tb/${bkey}.webp`, `big=${bkey}`);
}

const checkedBagIt = new Set();
for (const [tid, row] of Object.entries(bagJson.items || {})) {
  if (!Array.isArray(row) || row.length < 3) continue;
  const ic = String(row[2] || '').trim();
  const cont = Number(row[5] || 0);
  if (!ic || cont === 4 || checkedBagIt.has(ic)) continue;
  checkedBagIt.add(ic);
  checkRef('bag_item_icons', `l/it/${ic}.webp`, `item=${tid}`);
}
for (const [tid, row] of Object.entries(bagJson.more || {})) {
  if (!Array.isArray(row) || row.length < 2) continue;
  const ic = String(row[1] || '').trim();
  if (!ic || checkedBagIt.has(ic)) continue;
  checkedBagIt.add(ic);
  checkRef('bag_item_icons', `l/it/${ic}.webp`, `more=${tid}`);
}

// 5. server/data/*.json -> tanks, shop goods (STRICT direct .webp check — NO e/face excuse!)
for (const tk of gd.getAllTanks()) {
  const extSpec = aIndex.externals[String(tk.defaultExternal)];
  bumpCat('tank_externals', Boolean(extSpec));
  if (!extSpec) {
    report.missing.push({ category: 'tank_externals', rel: `external:${tk.defaultExternal}`, context: `tank=${tk.id}` });
  }
}

const CJK_RE = /[\u4e00-\u9fff]/;
for (const g of gd.getAllShopGoods()) {
  const tid = String(g.templateOid);
  let ref = `goods:${g.goodsId}`;
  let ok = false;
  if (g.goodsType === 2) {
    const ext = aIndex.tanks[tid];
    const face = garageJson.faces[String(ext)];
    ref = `l/t/${face}.webp`;
    ok = Boolean(face && hasAsset(ref));
  } else if (g.goodsType === 6) {
    const sk = garageJson.skin_items[tid];
    const face = sk && garageJson.faces[String(sk[1])];
    const row = bagJson.items[tid];
    const more = bagJson.more[tid];
    const ikey = (row && row[2]) || (more && more[1]) || '';
    ref = face ? `l/t/${face}.webp` : `l/it/${ikey}.webp`;
    ok = Boolean((face && hasAsset(`l/t/${face}.webp`)) || (ikey && hasAsset(`l/it/${ikey}.webp`)));
  } else if (g.goodsType === 8) {
    const orn = bagxJson.ornate && bagxJson.ornate[tid];
    const row = bagJson.items[tid];
    const ikey = (row && row[2]) || '';
    ref = `l/or/${orn || ikey}.webp`;
    ok = Boolean((orn && hasAsset(`l/or/${orn}.webp`)) || (ikey && (hasAsset(`l/or/${ikey}.webp`) || hasAsset(`l/it/${ikey}.webp`))));
  } else {
    const row = bagJson.items[tid];
    const more = bagJson.more[tid];
    if (row && row[2]) {
      ref = Number(row[5]) === 4 ? `l/av/${row[2]}.webp` : `l/it/${row[2]}.webp`;
      ok = hasAsset(ref);
    } else if (more && more[1]) {
      ref = `l/it/${more[1]}.webp`;
      ok = hasAsset(ref);
    }
  }
  bumpCat('shop_art', ok);
  if (!ok) {
    report.missing.push({ category: 'shop_art', rel: ref, context: `goods=${g.goodsId} tid=${tid} gt=${g.goodsType}` });
  }

  // Shop Vietnamese localization check (0 CJK chars allowed in name or desc!)
  const hasCjk = CJK_RE.test(String(g.name || '')) || CJK_RE.test(String(g.desc || ''));
  bumpCat('shop_desc_vi', !hasCjk);
  if (hasCjk) {
    report.missing.push({
      category: 'shop_desc_vi',
      rel: `CJK in goods=${g.goodsId}`,
      context: `tid=${tid} gt=${g.goodsType} name=${g.name}`,
    });
  }
}

// 6. Verify lv/live.json hygiene
if (fs.existsSync(LIVE_JSON_PATH)) {
  const live = readJson(LIVE_JSON_PATH);
  const revOk = typeof live.rev === 'string' && /^[0-9a-fA-F]{12}$/.test(live.rev);
  const filesEmpty = Array.isArray(live.files) && live.files.length === 0;
  const sumsEmpty = live.sums && typeof live.sums === 'object' && Object.keys(live.sums).length === 0;
  const animEmpty = live.anim && typeof live.anim === 'object' && Object.keys(live.anim).length === 0;
  let nullCount = 0;
  let emptyIconCount = 0;
  for (const sec of ['items', 'more', 'presents', 'limits', 'avatars', 'ornate', 'fx', 'lornate', 'hornate']) {
    for (const val of Object.values(live[sec] || {})) {
      if (val === null) nullCount++;
    }
  }
  for (const row of Object.values(live.items || {})) {
    if (Array.isArray(row) && row.length >= 3 && row[2] === '') emptyIconCount++;
  }
  const liveOk = live.v === 1 && revOk && filesEmpty && sumsEmpty && animEmpty && nullCount === 0 && emptyIconCount === 0;
  bumpCat('live_json', liveOk);
  if (!liveOk) {
    report.missing.push({
      category: 'live_json',
      rel: 'lv/live.json',
      context: `revOk=${revOk} files=${(live.files || []).length} sums=${Object.keys(live.sums || {}).length} anim=${Object.keys(live.anim || {}).length} nulls=${nullCount} emptyIcons=${emptyIconCount}`,
    });
  }
}

// 7. Phase 2 Strict Checks: Map BG dims (no 154x70 stubs), Cosmic aliases, GDA Boss/CR/Ornate, 36/36 Minimaps, Full FX pages, MP3 headers
function getWebpDims(fullPath) {
  try {
    const fd = fs.openSync(fullPath, 'r');
    const buf = Buffer.alloc(64);
    const n = fs.readSync(fd, buf, 0, 64, 0);
    fs.closeSync(fd);
    if (n < 16 || buf.toString('ascii', 0, 4) !== 'RIFF' || buf.toString('ascii', 8, 12) !== 'WEBP') return null;
    const chunk = buf.toString('ascii', 12, 16);
    if (chunk === 'VP8X' && n >= 30) {
      return [1 + (buf[24] | (buf[25] << 8) | (buf[26] << 16)), 1 + (buf[27] | (buf[28] << 8) | (buf[29] << 16))];
    }
    if (chunk === 'VP8 ' && n >= 30 && buf[23] === 0x9d && buf[24] === 0x01 && buf[25] === 0x2a) {
      return [buf.readUInt16LE(26) & 0x3fff, buf.readUInt16LE(28) & 0x3fff];
    }
    if (chunk === 'VP8L' && n >= 25 && buf[20] === 0x2f) {
      const bits = buf.readUInt32LE(21);
      return [(bits & 0x3fff) + 1, ((bits >> 14) & 0x3fff) + 1];
    }
    return [0, 0];
  } catch (_) {
    return null;
  }
}

function isValidMp3File(fullPath) {
  try {
    const st = fs.statSync(fullPath);
    if (st.size < 128) return false;
    const fd = fs.openSync(fullPath, 'r');
    const buf = Buffer.alloc(16);
    fs.readSync(fd, buf, 0, 16, 0);
    fs.closeSync(fd);
    return buf.toString('ascii', 0, 3) === 'ID3' || (buf[0] === 0xff && (buf[1] & 0xe0) === 0xe0);
  } catch (_) {
    return false;
  }
}

// 7.1 Map background dimensions (no 154x70 stub, metadata matches actual WebP dims)
const checkedMapBg = new Set();
for (const [mid, relDir] of Object.entries(aIndex.maps || {})) {
  if (checkedMapBg.has(relDir)) continue;
  checkedMapBg.add(relDir);
  const mjPath = path.join(A_DIR, relDir, 'map.json');
  if (!fs.existsSync(mjPath)) continue;
  const doc = readJson(mjPath);
  const bg = doc.visual && doc.visual.images && doc.visual.images.background;
  if (!bg || !bg.file) continue;
  const full = resolveAssetPath(`${relDir}/${bg.file}`);
  const dims = full ? getWebpDims(full) : null;
  const ok = Boolean(dims && dims[0] >= 512 && dims[1] >= 256 && Array.isArray(bg.size) && bg.size[0] === dims[0] && bg.size[1] === dims[1]);
  bumpCat('map_bg_dims', ok);
  if (!ok) {
    report.missing.push({ category: 'map_bg_dims', rel: `${relDir}/${bg.file}`, context: `mapId=${mid} actual=${dims} meta=${JSON.stringify(bg.size)}` });
  }
}

// 7.2 Cosmic Secret Realm 7001..7030 + Guild Boss 40101..40103 map aliases
for (let cid = 7001; cid <= 7030; cid++) {
  const ok = Boolean(aIndex.maps && aIndex.maps[String(cid)]);
  bumpCat('cosmic_maps', ok);
  if (!ok) report.missing.push({ category: 'cosmic_maps', rel: `map:${cid}`, context: 'missing in a/index.json maps' });
}
for (const gbid of ['40101', '40102', '40103']) {
  const ok = Boolean(aIndex.maps && aIndex.maps[gbid]);
  bumpCat('cosmic_maps', ok);
  if (!ok) report.missing.push({ category: 'cosmic_maps', rel: `map:${gbid}`, context: 'missing guild boss map alias' });
}

// 7.3 Battle Loading PVE Boss portraits (a/l/gda/boss/), Clan Rank emblems (a/l/gda/cr/), Loading Ornates (a/l/gda/or/)
const pveloadJson = readJson(path.join(A_DIR, 'l', 'gda', 'pveload.json'));
const checkedBoss = new Set();
for (const [mid, arr] of Object.entries(pveloadJson.maps || {})) {
  const stem = Array.isArray(arr) ? arr[0] : '';
  if (!stem || checkedBoss.has(stem)) continue;
  checkedBoss.add(stem);
  checkRef('gda_boss', `l/gda/boss/${stem}.webp`, `pveMap=${mid}`);
}
const loadingJson = readJson(path.join(A_DIR, 'l', 'gda', 'loading.json'));
const clanCount = Number(loadingJson.clan || 50);
for (let r = 1; r <= clanCount; r++) {
  checkRef('gda_clan_rank', `l/gda/cr/rank_${r}.webp`, `rank=${r}`);
}
for (const [oid, stem] of Object.entries(loadingJson.ornate || {})) {
  checkRef('gda_loading_ornate', `l/gda/or/${stem}.webp`, `ornate=${oid}`);
}

// 7.4 Battle Loading 36/36 Minimap Previews (battle_loading.gd PREVIEWS)
const LOADING_PREVIEWS = [1, 4, 7, 9, 10, 12, 14, 17, 18, 19, 20, 21, 30, 34, 35, 36, 37, 40, 50, 70, 101, 102, 103, 104, 130, 152, 166, 167, 169, 170, 175, 177, 333, 334, 1201, 1202];
for (const mid of LOADING_PREVIEWS) {
  checkRef('map_loading_mini', `l/map/mini${mid}.webp`, `previewMap=${mid}`);
}

// 7.5 Full e/index.json effect sheets & pages + e/bundle.json sync
const bundlePath = path.join(A_DIR, 'e', 'bundle.json');
let bundleHead = {};
if (fs.existsSync(bundlePath)) {
  const rawB = fs.readFileSync(bundlePath);
  const nl = rawB.indexOf(10);
  if (nl > 0) bundleHead = JSON.parse(rawB.slice(0, nl).toString('utf8'));
}
const allFxStems = new Set();
const addFx = (s) => { if (s && typeof s === 'string') allFxStems.add(s); };
for (const ex of Object.values(eIndex.exhibits || {})) {
  if (!ex || typeof ex !== 'object') continue;
  for (const f of ['b', 'x', 'u', 'lb', 'lh']) addFx(ex[f]);
  if (Array.isArray(ex.t)) ex.t.forEach(addFx);
}
for (const row of Object.values(eIndex.buffs || {})) if (Array.isArray(row)) addFx(row[0]);
for (const row of Object.values(eIndex.link_buffs || {})) if (row && typeof row === 'object') for (const f of ['b', 'lb', 'lh']) addFx(row[f]);
for (const row of Object.values(eIndex.items || {})) if (row && typeof row === 'object') for (const f of ['o', 'e', 'n', 'x']) addFx(row[f]);
for (const arr of Object.values(eIndex.bodies || {})) if (Array.isArray(arr)) arr.forEach(addFx);
for (const k of ['npc_destroy', 'npc_left']) {
  for (const v of Object.values(eIndex[k] || {})) Array.isArray(v) ? v.forEach(addFx) : addFx(v);
}
for (const v of Object.values(eIndex.npc_open || {})) addFx(v);
for (const v of Object.values(eIndex.npc_rt || {})) if (v && v.n) addFx(v.n);
for (const arr of Object.values(eIndex.pets || {})) if (Array.isArray(arr)) arr.forEach(addFx);
for (const v of Object.values(eIndex.pet_stars || {})) addFx(v);
for (const v of Object.values(eIndex.pet_star_fronts || {})) addFx(v);
if (eIndex.famulus) {
  for (const arr of Object.values(eIndex.famulus.items || {})) if (Array.isArray(arr)) arr.forEach(addFx);
  for (const v of Object.values(eIndex.famulus.stars || {})) addFx(v);
  for (const arr of Object.values(eIndex.famulus.wings || {})) if (Array.isArray(arr)) arr.forEach(addFx);
}
for (const arr of Object.values(eIndex.halo_ui || {})) if (Array.isArray(arr)) arr.forEach(addFx);
for (const k of Object.keys(eIndex.ainpc_appear || {})) addFx(k);
for (const k of ['tank_born', 'tank_face', 'tank_hurt', 'tank_speed', 'bullet_gone', 'base_blow']) addFx(eIndex[k]);

for (const stem of allFxStems) {
  const jRel = `e/${stem}.json`;
  const inBundle = Boolean(bundleHead[jRel]);
  const jFull = resolveAssetPath(jRel);
  if (!inBundle || !jFull) {
    bumpCat('fx_all_sheets', false);
    report.missing.push({ category: 'fx_all_sheets', rel: jRel, context: `inBundle=${inBundle} onDisk=${Boolean(jFull)}` });
    continue;
  }
  bumpCat('fx_all_sheets', true);
  const doc = readJson(jFull);
  for (const pg of doc.pages || []) {
    if (pg && pg.file) checkRef('fx_all_pages', `e/${pg.file}`, `fx=${stem}`);
  }
}

// 7.6 Audio MP3 header validation & required UI/BGM files (incl. s/u/levelup.mp3)
for (const reqSnd of ['s/u/levelup.mp3', 's/u/click.mp3', 's/u/begin.mp3', 's/u/win.mp3', 's/u/lose.mp3', 's/u/relive.mp3', 's/u/spray.mp3', 's/m/login_bgm.mp3', 's/m/gameroom.mp3', 's/m/fight_bg.mp3', 's/m/fight_boss.mp3']) {
  const full = resolveAssetPath(reqSnd);
  const ok = Boolean(full && isValidMp3File(full));
  bumpCat('audio_required', ok);
  if (!ok) report.missing.push({ category: 'audio_required', rel: reqSnd, context: 'missing or invalid MP3' });
}
for (const sub of ['d', 'f', 'k', 'm', 'n', 'u', 'x']) {
  const dir = path.join(A_DIR, 's', sub);
  if (!fs.existsSync(dir)) continue;
  for (const f of fs.readdirSync(dir)) {
    if (!f.endsWith('.mp3')) continue;
    const ok = isValidMp3File(path.join(dir, f));
    bumpCat('audio_mp3_headers', ok);
    if (!ok) report.missing.push({ category: 'audio_mp3_headers', rel: `s/${sub}/${f}`, context: 'invalid MP3 header' });
  }
}

// 7.7 Skill 370101 & bag sprays sync
const sk370 = iIndex.skills && iIndex.skills['370101'];
const sk370Ok = Boolean(Array.isArray(sk370) && sk370[0] && hasAsset(`i/s/${sk370[0]}.webp`));
bumpCat('skill_370101', sk370Ok);
if (!sk370Ok) report.missing.push({ category: 'skill_370101', rel: 'i/index.json#370101', context: 'missing passive skill icon' });
for (const [sid, row] of Object.entries(bagJson.sprays || {})) {
  const stem = Array.isArray(row) ? row[2] : '';
  if (stem) checkRef('bag_sprays', `l/sp/${stem}.webp`, `bagSpray=${sid}`);
}

// 7.8 Round 2 Strict UI & Skin Checks: l/bxh/s1..s6+stage, l/map/s* (26) & m* (27), garage.looks dedup, skin bag icons, c/*.json OOB rects, halls
for (const bxhImg of ['s1', 's2', 's3', 's4', 's5', 's6', 'stage']) {
  checkRef('bxh_medals', `l/bxh/${bxhImg}.webp`, `bxh=${bxhImg}`);
}
const ROOM_SMALLS = [0, 1, 4, 7, 9, 10, 12, 14, 17, 18, 19, 20, 21, 30, 34, 35, 36, 37, 40, 50, 70, 130, 169, 170, 333, 334];
for (const mid of ROOM_SMALLS) {
  checkRef('map_room_small', `l/map/s${mid}.webp`, `smallMap=${mid}`);
}
const SELECT_STRIPS = [1, 4, 7, 9, 10, 12, 14, 17, 18, 19, 20, 21, 30, 34, 35, 36, 37, 40, 50, 70, 130, 169, 170, 333, 334, 1201, 1202];
for (const mid of SELECT_STRIPS) {
  checkRef('map_select_strip', `l/map/m${mid}.webp`, `stripMap=${mid}`);
}
for (const [tid, arr] of Object.entries(garageJson.looks || {})) {
  if (!Array.isArray(arr)) continue;
  const seen = new Set();
  for (const row of arr) {
    const ext = String(Array.isArray(row) ? row[0] : row);
    const ok = !seen.has(ext);
    seen.add(ext);
    bumpCat('garage_looks_dedup', ok);
    if (!ok) report.missing.push({ category: 'garage_looks_dedup', rel: `tank:${tid}:ext:${ext}`, context: 'duplicate extId in garage.looks' });
  }
}
for (const [itemId, arr] of Object.entries(garageJson.skin_items || {})) {
  const bagRow = bagJson.items && bagJson.items[itemId];
  const moreRow = bagJson.more && bagJson.more[itemId];
  const ikey = (bagRow && bagRow[2]) || (moreRow && moreRow[1]) || '';
  const ok = Boolean(ikey && hasAsset(`l/it/${ikey}.webp`));
  bumpCat('skin_bag_icons', ok);
  if (!ok) report.missing.push({ category: 'skin_bag_icons', rel: `l/it/${ikey || '?'}.webp`, context: `skinItem=${itemId} ext=${arr && arr[1]}` });
}
for (const f of fs.readdirSync(path.join(A_DIR, 'c'))) {
  if (!f.endsWith('.json')) continue;
  const doc = readJson(path.join(A_DIR, 'c', f));
  const pages = doc.pages || [];
  const pageDims = pages.map(pg => pg && pg.file ? getWebpDims(path.join(A_DIR, 'c', pg.file)) : null);
  let oob = 0;
  for (const fr of doc.frames || []) {
    const pgIdx = fr.page ?? 0;
    const dims = pageDims[pgIdx];
    const r = fr.rect;
    if (dims && Array.isArray(r) && r.length === 4) {
      if (r[0] + r[2] > dims[0] || r[1] + r[3] > dims[1]) oob++;
    }
  }
  const ok = oob === 0;
  bumpCat('comp_atlas_bounds', ok);
  if (!ok) report.missing.push({ category: 'comp_atlas_bounds', rel: `c/${f}`, context: `oobRects=${oob}` });
}
for (const hall of Object.keys(lIndex.halls || {})) {
  checkRef('lobby_halls', `l/hall/${hall}/bg.webp`, `hall=${hall}`);
}

// 7.9 Convert / Đổi UI Integrity Check: EVERY material & output across all itemConverts recipes
const systemsJsonPath = path.join(ROOT_DIR, 'server', 'data', 'systems.json');
if (fs.existsSync(systemsJsonPath)) {
  const systemsJson = readJson(systemsJsonPath);
  const convertItemIds = new Set();
  for (const rec of systemsJson.itemConverts || []) {
    if (rec && rec.newItemId) convertItemIds.add(String(rec.newItemId));
    for (const mat of (rec && rec.materials) || []) {
      if (mat && mat.itemId) convertItemIds.add(String(mat.itemId));
    }
  }
  for (const cid of [...convertItemIds].sort((a, b) => Number(a) - Number(b))) {
    const row = bagJson.items && bagJson.items[cid];
    const hasRow = Array.isArray(row) && row.length >= 10;
    const name = hasRow ? String(row[0] || '').trim() : '';
    const desc = hasRow ? String(row[1] || '').trim() : '';
    const icon = hasRow ? String(row[2] || '').trim() : '';
    const contType = hasRow ? Number(row[5] || 0) : 0;
    const metaOk = hasRow
      && name.length > 0
      && !/^Vật phẩm \d+$/i.test(name)
      && !CJK_RE.test(name)
      && desc.length > 0
      && !CJK_RE.test(desc);
    bumpCat('convert_items_meta', metaOk);
    if (!metaOk) {
      report.missing.push({
        category: 'convert_items_meta',
        rel: `bag.json#items.${cid}`,
        context: !hasRow ? 'missing 10-elem bag.items row' : (!name ? 'empty name' : (!desc ? 'empty desc' : `bad/cjk text: ${name}`)),
      });
    }
    const iconRel = contType === 4 && hasAsset(`l/av/${icon}.webp`) ? `l/av/${icon}.webp` : `l/it/${icon}.webp`;
    if (icon) {
      checkRef('convert_items_icons', iconRel, `convertItem=${cid}`);
    } else {
      bumpCat('convert_items_icons', false);
      report.missing.push({ category: 'convert_items_icons', rel: `l/it/?.webp`, context: `convertItem=${cid} empty iconStem` });
    }
  }
}

// 7.10 Tank Halo Complete Integrity Check: ALL 8 halos (7003002 + 5500002..5500008)
const CANONICAL_HALO_IDS = [
  ['7003002', 15001],
  ['5500002', 15002],
  ['5500003', 15003],
  ['5500004', 15004],
  ['5500005', 15005],
  ['5500006', 15006],
  ['5500007', 15007],
  ['5500008', 15008],
];
const bundlePathHalo = path.join(A_DIR, 'e', 'bundle.json');
let bundleHeaderHalo = {};
if (fs.existsSync(bundlePathHalo)) {
  const bRaw = fs.readFileSync(bundlePathHalo, 'utf8');
  const nl = bRaw.indexOf('\n');
  if (nl > 0) bundleHeaderHalo = JSON.parse(bRaw.slice(0, nl));
}
function checkHaloEffectSheet(cat, sheetKey, ctx) {
  const relJson = `e/${sheetKey}.json`;
  const jsonPath = path.join(A_DIR, relJson);
  const inBundle = Boolean(bundleHeaderHalo[relJson]);
  if (!fs.existsSync(jsonPath) || !inBundle) {
    bumpCat(cat, false);
    report.missing.push({ category: cat, rel: relJson, context: `${ctx} ${!fs.existsSync(jsonPath) ? 'missing json' : 'missing from bundle.json'}` });
    return;
  }
  const doc = readJson(jsonPath);
  const frames = doc.frames || [];
  const pages = doc.pages || [];
  const pageDims = pages.map(pg => pg && pg.file ? getWebpDims(path.join(A_DIR, 'e', pg.file)) : null);
  let oob = 0;
  for (const fr of frames) {
    const dims = pageDims[fr.page ?? 0];
    const r = fr.rect;
    if (!dims || !Array.isArray(r) || r.length !== 4 || r[0] + r[2] > dims[0] || r[1] + r[3] > dims[1]) oob++;
  }
  const ok = frames.length > 0 && pages.length > 0 && pageDims.every(Boolean) && oob === 0;
  bumpCat(cat, ok);
  if (!ok) {
    report.missing.push({ category: cat, rel: relJson, context: `${ctx} frames=${frames.length} oob=${oob}` });
  }
  for (const pg of pages) {
    if (pg && pg.file) checkRef(cat, `e/${pg.file}`, ctx);
  }
}
for (const [hid, expectedBuff] of CANONICAL_HALO_IDS) {
  const mappedBuff = Number(lIndex.halos && lIndex.halos[hid]);
  const mapOk = mappedBuff === expectedBuff;
  bumpCat('halo_lobby_map', mapOk);
  if (!mapOk) report.missing.push({ category: 'halo_lobby_map', rel: `l/index.json#halos.${hid}`, context: `expected ${expectedBuff}, got ${mappedBuff}` });

  const bRow = eIndex.buffs && eIndex.buffs[String(expectedBuff)];
  const bSheet = Array.isArray(bRow) ? bRow[0] : '';
  if (bSheet) checkHaloEffectSheet('halo_battle_fx', bSheet, `halo=${hid} buff=${expectedBuff}`);
  else {
    bumpCat('halo_battle_fx', false);
    report.missing.push({ category: 'halo_battle_fx', rel: `e/index.json#buffs.${expectedBuff}`, context: `halo=${hid} missing buff` });
  }

  const uiRow = eIndex.halo_ui && eIndex.halo_ui[hid];
  if (Array.isArray(uiRow) && uiRow.length >= 2 && uiRow[0] && uiRow[1]) {
    checkHaloEffectSheet('halo_ui_fx', uiRow[0], `halo=${hid} bottom`);
    checkHaloEffectSheet('halo_ui_fx', uiRow[1], `halo=${hid} surface`);
  } else {
    bumpCat('halo_ui_fx', false);
    report.missing.push({ category: 'halo_ui_fx', rel: `e/index.json#halo_ui.${hid}`, context: 'missing bottom/surface pair' });
  }

  const bagRow = bagJson.items && bagJson.items[hid];
  const moreRow = bagJson.more && bagJson.more[hid];
  const garRow = garageJson.halo_items && garageJson.halo_items[hid];
  const metaOk = Array.isArray(bagRow) && bagRow.length >= 10
    && String(bagRow[0] || '').trim().length > 0 && !CJK_RE.test(String(bagRow[0]))
    && String(bagRow[1] || '').trim().length > 0 && !CJK_RE.test(String(bagRow[1]))
    && Number(bagRow[4]) === 55 && Number(bagRow[5]) === 9
    && Array.isArray(moreRow) && moreRow.length >= 4 && Boolean(moreRow[1])
    && Array.isArray(garRow) && garRow.length >= 2 && Boolean(garRow[0]) && Boolean(garRow[1]);
  bumpCat('halo_bag_meta', metaOk);
  if (!metaOk) report.missing.push({ category: 'halo_bag_meta', rel: `bag.json#items.${hid}`, context: 'incomplete halo metadata' });
  const iconStem = Array.isArray(bagRow) ? String(bagRow[2] || '').trim() : '';
  if (iconStem) checkRef('halo_bag_icons', `l/it/${iconStem}.webp`, `halo=${hid}`);
  else {
    bumpCat('halo_bag_icons', false);
    report.missing.push({ category: 'halo_bag_icons', rel: `l/it/?.webp`, context: `halo=${hid} empty icon` });
  }
}

// 7.11 Exhaustive All-95-Tank Active Skill FX, Skin Override FX, Exhibit Refs, Training Maps & Playable Externals
{
  const indexJson = readJson(path.join(A_DIR, 'index.json'));
  const eSkillIdSet711 = new Set((eIndex.skill_ids || []).map(Number));
  const eSkillsAll = eIndex.skills || {};
  const eExhibitsAll = eIndex.exhibits || {};
  const kitsRawAudit = readJson(path.join(ROOT_DIR, 'server', 'data', 'tank_kits.json'));
  const kitsAudit = kitsRawAudit.kits || kitsRawAudit;
  const skillsMetaAudit = (readJson(path.join(ROOT_DIR, 'server', 'data', 'skills.json')).skills) || {};
  const hasValidExRow = (row) => Boolean(row && ['b', 'c', 's', 'a'].some(f => row[f] != null && eExhibitsAll[String(row[f])]));

  // A. Every exhibit reference in eIndex.skills must exist in eIndex.exhibits
  for (const [sid, row] of Object.entries(eSkillsAll)) {
    for (const f of ['b', 'c', 's', 'a']) {
      if (row[f] == null) continue;
      const ok = Boolean(eExhibitsAll[String(row[f])]);
      bumpCat('skill_exhibit_refs', ok);
      if (!ok) report.missing.push({ category: 'skill_exhibit_refs', rel: `e/index.json#exhibits.${row[f]}`, context: `skill=${sid}.${f}` });
    }
  }

  // B. Every active kit slot behavior across all 95 playable tanks must have a valid visual exhibit
  for (const tk of gd.getAllTanks()) {
    const kit = kitsAudit[String(tk.id)];
    for (const beh of Object.values((kit && kit.slotBehaviors) || {})) {
      const sid = Number(beh && beh.skillId);
      if (sid) {
        const ok = hasValidExRow(eSkillsAll[String(sid)]);
        bumpCat('active_kit_skill_fx', ok);
        if (!ok) report.missing.push({ category: 'active_kit_skill_fx', rel: `e/index.json#skills.${sid}`, context: `tank=${tk.id} kind=${beh.kind}` });
      }
      const s2 = Number(beh && beh.recastSwap && (beh.recastSwap.swapSkillId || beh.recastSwap.stage2SkillId));
      if (s2) {
        const ok2 = hasValidExRow(eSkillsAll[String(s2)]) && eSkillIdSet711.has(s2);
        bumpCat('active_kit_skill_fx', ok2);
        if (!ok2) report.missing.push({ category: 'active_kit_skill_fx', rel: `e/index.json#skills.${s2}`, context: `tank=${tk.id} stage2 recast` });
      }
    }
    // C. Every active skin override & skin bullet must have a valid visual exhibit
    const baseSkills = tk.skills || [];
    for (const sk of tk.skins || []) {
      if (sk.normalBulletSkillId) {
        const ok = hasValidExRow(eSkillsAll[String(sk.normalBulletSkillId)]);
        bumpCat('skin_skill_fx', ok);
        if (!ok) report.missing.push({ category: 'skin_skill_fx', rel: `e/index.json#skills.${sk.normalBulletSkillId}`, context: `tank=${tk.id} ext=${sk.externalId} bullet` });
      }
      const ov = sk.skillOverrides || [];
      for (let i = 0; i < ov.length; i++) {
        const skinSid = Number(ov[i] || 0);
        const baseSid = Number(baseSkills[i] || 0);
        if (!skinSid) continue;
        const bMeta = skillsMetaAudit[String(baseSid)] || {};
        const sMeta = skillsMetaAudit[String(skinSid)] || {};
        if (i === 2 && (bMeta.type === 3 || sMeta.type === 3) && !hasValidExRow(eSkillsAll[String(baseSid)])) continue;
        const ok = hasValidExRow(eSkillsAll[String(skinSid)]);
        bumpCat('skin_skill_fx', ok);
        if (!ok) report.missing.push({ category: 'skin_skill_fx', rel: `e/index.json#skills.${skinSid}`, context: `tank=${tk.id} ext=${sk.externalId} slot=${i}` });
      }
    }
  }

  // D. All 10 training map aliases in a/index.json maps
  for (const mid of ['82', '103', '150', '151', '152', '153', '166', '167', '168', '175']) {
    const dir = indexJson.maps && indexJson.maps[mid];
    const ok = Boolean(dir && fs.existsSync(path.join(A_DIR, dir, 'map.json')));
    bumpCat('training_map_aliases', ok);
    if (!ok) report.missing.push({ category: 'training_map_aliases', rel: `index.json#maps.${mid}`, context: `target=${dir}` });
  }

  // E. All playable tank & skin externals exist in a/index.json externals with valid non-empty c/*.json in bundle.json
  const playableExts = new Set();
  for (const tk of gd.getAllTanks()) {
    const tRow = indexJson.tanks && indexJson.tanks[String(tk.id)];
    if (tRow) (Array.isArray(tRow) ? tRow : Object.values(tRow)).forEach(x => { if (Number(x) > 0) playableExts.add(String(x)); });
    for (const sk of tk.skins || []) if (sk.externalId) playableExts.add(String(sk.externalId));
  }
  for (const arr of Object.values(garageJson.looks || {})) {
    for (const r of arr || []) { const e = Array.isArray(r) ? r[0] : r; if (Number(e) > 0) playableExts.add(String(e)); }
  }
  for (const row of Object.values(garageJson.skin_items || {})) {
    if (Array.isArray(row) && Number(row[1]) > 0) playableExts.add(String(row[1]));
  }
  for (const eid of playableExts) {
    const er = indexJson.externals && indexJson.externals[eid];
    let ok = Boolean(er);
    if (ok) {
      for (const k of ['body', 'turret', 'barrel', 'cannon', 'engine', 'wheel']) {
        const cid = er[k];
        if (!cid) continue;
        const rel = `c/${cid}.json`;
        if (!bundleHeaderHalo[rel] || !fs.existsSync(path.join(A_DIR, rel))) { ok = false; break; }
        const cdoc = readJson(path.join(A_DIR, rel));
        const hasNonEmpty = (cdoc.frames || []).some(f => f && Array.isArray(f.rect) && (f.rect[2] > 1 || f.rect[3] > 1));
        if (!hasNonEmpty) { ok = false; break; }
      }
    }
    bumpCat('playable_external_sprites', ok);
    if (!ok) report.missing.push({ category: 'playable_external_sprites', rel: `index.json#externals.${eid}`, context: 'missing or empty component sprite' });
  }
}

// 8. Phase 8 + Phase 9: Zero user-visible CJK & 100% Tank/Skin skill_ids coverage in a/e/index.json
const eSkillIdSetP9 = new Set((eIndex.skill_ids || []).map((x) => Number(x)));
for (const tk of gd.getAllTanks()) {
  const isStub = tk.skills.every((s) => !s) && !tk.bulletSkillId;
  bumpCat('playable_tanks_non_stub', !isStub);
  if (isStub) report.missing.push({ category: 'playable_tanks_non_stub', rel: `tank:${tk.id}`, context: 'empty stub tank' });
  for (const sid of [tk.bulletSkillId, ...(tk.skills || [])]) {
    if (!sid) continue;
    const ok = eSkillIdSetP9.has(Number(sid));
    bumpCat('tank_skin_skill_ids', ok);
    if (!ok) report.missing.push({ category: 'tank_skin_skill_ids', rel: `skill_id:${sid}`, context: `tank=${tk.id}` });
  }
  for (const sk of tk.skins || []) {
    for (const sid of [sk.normalBulletSkillId || 0, ...(sk.skillOverrides || [])]) {
      if (!sid) continue;
      const ok = eSkillIdSetP9.has(Number(sid));
      bumpCat('tank_skin_skill_ids', ok);
      if (!ok) report.missing.push({ category: 'tank_skin_skill_ids', rel: `skill_id:${sid}`, context: `tank=${tk.id} ext=${sk.externalId}` });
    }
  }
}

// Phase 10: Verify 0 <1KB placeholder WebPs in a/l/it/ (e.g. lvjurencard.webp) and 100% bag.presents gtype=1 icons
const itDirP10 = path.join(A_DIR, 'l', 'it');
for (const fname of fs.readdirSync(itDirP10)) {
  if (!fname.endsWith('.webp')) continue;
  const full = path.join(itDirP10, fname);
  const ok = hasValidWebpHeader(full) && fs.statSync(full).size >= 1000;
  bumpCat('item_icons_non_stub', ok);
  if (!ok) report.missing.push({ category: 'item_icons_non_stub', rel: `l/it/${fname}`, context: `size=${fs.statSync(full).size}B` });
}
const checkedPresItems = new Set();
for (const [pid, rows] of Object.entries(bagJson.presents || {})) {
  for (const r of rows || []) {
    if (!Array.isArray(r) || r.length < 2 || Number(r[0]) !== 1) continue;
    const iid = String(r[1]);
    if (checkedPresItems.has(iid)) continue;
    checkedPresItems.add(iid);
    const bi = bagJson.items[iid];
    const bm = bagJson.more[iid];
    const ic = (bi && bi[2]) || (bm && bm[1]) || '';
    const cont = bi ? Number(bi[5] || 0) : (bm ? Number(bm[3] || 0) : 2);
    const rel = cont === 4
      ? (hasAsset(`l/av/${ic}.webp`) ? `l/av/${ic}.webp` : `l/it/${ic}.webp`)
      : (cont === 7
        ? (hasAsset(`l/it/${ic}.webp`) ? `l/it/${ic}.webp` : `l/or/${ic}.webp`)
        : `l/it/${ic}.webp`);
    const ok = Boolean(ic && hasAsset(rel));
    bumpCat('present_reward_icons', ok);
    if (!ok) report.missing.push({ category: 'present_reward_icons', rel: `item:${iid} (${rel})`, context: `present=${pid}` });
  }
}

// Phase 12: Verify 0 blank/missing icons across a/l/quest.json["items"]
const questJsonP12 = readJson(path.join(A_DIR, 'l', 'quest.json'));
for (const [qid, qrow] of Object.entries(questJsonP12.items || {})) {
  const ic = Array.isArray(qrow) ? String(qrow[1] || '').trim() : '';
  const ok = Boolean(ic && (hasAsset(`l/it/${ic}.webp`) || hasAsset(`l/av/${ic}.webp`)));
  bumpCat('quest_items_icons', ok);
  if (!ok) report.missing.push({ category: 'quest_items_icons', rel: `l/it/${ic || '?'}.webp`, context: `questItem=${qid}` });
}

// Phase 13: Verify ALL 49 PVE scripts' bosses (no invisible 5001) + 8 PVE Boss Turrets in a/l/ainpc.json['t'] with valid a/c/ sprites
const ainpcJsonP13 = readJson(path.join(A_DIR, 'l', 'ainpc.json')).t || {};
const pveBossChecks = new Set([347, 348, 349, 359, 2683, 2684, 2685, 2686]);
for (const ps of gd.getAllPveMapScripts()) {
  if (ps.primaryBossId) pveBossChecks.add(Number(ps.primaryBossId));
  for (const b of ps.bosses || []) if (b && b.templateId) pveBossChecks.add(Number(b.templateId));
}
for (const nid of [...pveBossChecks].sort((a, b) => a - b)) {
  const row = ainpcJsonP13[String(nid)];
  const extId = Array.isArray(row) && row.length >= 5 ? Number(row[0]) : 0;
  const extSpec = extId > 0 && aIndex.externals ? aIndex.externals[String(extId)] : null;
  const compId = extSpec ? (extSpec.body || extSpec.turret || 0) : 0;
  const ok = Boolean(extId > 0 && compId > 0 && hasAsset(`c/${compId}.json`) && ![5000, 5001, 5002].includes(nid));
  bumpCat('pve_bosses_in_ainpc', ok);
  if (!ok) report.missing.push({ category: 'pve_bosses_in_ainpc', rel: `ainpc:${nid} (ext=${extId}, comp=${compId})`, context: 'missing ainpc/external/sprite' });
}

// Phase 13 Track 1: Verify a/l/ch/ avatar mirror (100% of a/l/av/*.webp) & 0 empty icons in a/l/bag.json['items']
const avDirP13 = path.join(A_DIR, 'l', 'av');
for (const fname of fs.readdirSync(avDirP13)) {
  if (!fname.endsWith('.webp')) continue;
  checkRef('avatar_ch', `l/ch/${fname}`, `mirrorFrom=l/av/${fname}`);
}
for (const [bid, brow] of Object.entries(bagJson.items || {})) {
  if (!Array.isArray(brow) || brow.length < 6) continue;
  const ic = String(brow[2] || '').trim();
  const ok = Boolean(ic);
  bumpCat('bag_items_non_empty_icon', ok);
  if (!ok) report.missing.push({ category: 'bag_items_non_empty_icon', rel: `bag.json#items.${bid}`, context: 'empty icon string' });
}

// Bag JSON hygiene: 0 past legacy limits (<=2025), 0 raw gettext PO headers, 0 raw HTML entities, 0 garbled concatenations
{
  const pastLimits = Object.entries(bagJson.limits || {}).filter(([, v]) => typeof v === 'string' && /^20(1\d|2[0-5])-/.test(v.trim()));
  bumpCat('bag_json_clean', pastLimits.length === 0);
  if (pastLimits.length > 0) report.missing.push({ category: 'bag_json_clean', rel: `bag.json#limits (${pastLimits.length} expired)`, context: `${pastLimits[0][0]}=${pastLimits[0][1]}` });

  const BAD_BAG_TEXT_RE = /Project-Id-Version:|&amp;|ĐổiNâng|Cấpnguyên|TankSkin|v\.v\.vật|Mởcó thể/;
  let badTextCnt = 0;
  let badSample = '';
  for (const [bid, brow] of Object.entries(bagJson.items || {})) {
    if (!Array.isArray(brow)) continue;
    const joined = `${brow[0] || ''} | ${brow[1] || ''}`;
    if (BAD_BAG_TEXT_RE.test(joined)) {
      badTextCnt++;
      if (!badSample) badSample = `${bid}: ${joined.slice(0, 70)}`;
    }
  }
  bumpCat('bag_json_clean', badTextCnt === 0);
  if (badTextCnt > 0) report.missing.push({ category: 'bag_json_clean', rel: `bag.json#items (${badTextCnt} garbled)`, context: badSample });
}

const FULLWIDTH_CJK_RE = /[\u3000-\u303F\uFF00-\uFFEF]/;
function countCjkInObj(obj, skipKeys, sampleOut, pfx = '', checkFullwidth = false) {
  let n = 0;
  if (typeof obj === 'string') {
    if (CJK_RE.test(obj) || (checkFullwidth && FULLWIDTH_CJK_RE.test(obj))) {
      n++;
      if (sampleOut.length < 5) sampleOut.push(`${pfx}: ${obj.slice(0, 60)}`);
    }
  } else if (Array.isArray(obj)) {
    for (let i = 0; i < obj.length; i++) n += countCjkInObj(obj[i], skipKeys, sampleOut, `${pfx}[${i}]`, checkFullwidth);
  } else if (obj && typeof obj === 'object') {
    for (const [k, v] of Object.entries(obj)) {
      if (skipKeys.has(k)) continue;
      n += countCjkInObj(v, skipKeys, sampleOut, pfx ? `${pfx}.${k}` : k, checkFullwidth);
    }
  }
  return n;
}

// Strict Zero-CJK & Zero-Fullwidth audit across ALL client JSONs under a/l/, a/i/, a/e/index.json, a/index.json, and all a/m/*/map.json
const clientTextJsonTargets = [];
for (const sub of ['l', 'i']) {
  const dir = path.join(A_DIR, sub);
  if (!fs.existsSync(dir)) continue;
  for (const f of fs.readdirSync(dir).sort()) {
    if (f.endsWith('.json')) clientTextJsonTargets.push(['cjk_client_json', path.join(dir, f), new Set()]);
  }
}
clientTextJsonTargets.push(['cjk_client_json', path.join(A_DIR, 'e', 'index.json'), new Set()]);
clientTextJsonTargets.push(['cjk_client_json', path.join(A_DIR, 'index.json'), new Set()]);
const mapRootDir = path.join(A_DIR, 'm');
if (fs.existsSync(mapRootDir)) {
  for (const d of fs.readdirSync(mapRootDir).sort()) {
    const mp = path.join(mapRootDir, d, 'map.json');
    if (fs.existsSync(mp)) clientTextJsonTargets.push(['cjk_map_json', mp, new Set()]);
  }
}
for (const [cat, fpath, skip] of clientTextJsonTargets) {
  if (!fs.existsSync(fpath)) continue;
  const samples = [];
  const cnt = countCjkInObj(readJson(fpath), skip, samples, '', true);
  bumpCat(cat, cnt === 0);
  if (cnt > 0) {
    report.missing.push({ category: cat, rel: `${path.relative(A_DIR, fpath).replace(/\\/g, '/')} (${cnt} CJK/FW)`, context: samples[0] || '' });
  }
}

const cjkChecks = [
  ['cjk_server_data', path.join(ROOT_DIR, 'server', 'data', 'misc.json'), new Set(['nameZh'])],
  ['cjk_server_data', path.join(ROOT_DIR, 'server', 'data', 'systems.json'), new Set(['nameZh', 'chatFilters'])],
];
for (const [cat, fpath, skip] of cjkChecks) {
  if (!fs.existsSync(fpath)) continue;
  const samples = [];
  const cnt = countCjkInObj(readJson(fpath), skip, samples);
  bumpCat(cat, cnt === 0);
  if (cnt > 0) {
    report.missing.push({ category: cat, rel: `${path.basename(fpath)} (${cnt} CJK)`, context: samples[0] || '' });
  }
}

console.log('=== Bang Bang Asset Integrity Audit (Phase 8: Strict RIFF/WEBP + Honors/Items/Big + MP3 + FX + Zero-CJK) ===');
console.log(`Total checked: ${report.checked}, Present/Valid: ${report.present}, Missing/Invalid: ${report.missing.length}, Verified unique WebPs: ${webpValidCache.size}, Corrupt WebPs: ${report.corruptWebp.length}`);
console.table(report.byCategory);
if (report.missing.length > 0 || report.corruptWebp.length > 0) {
  console.log('Missing / Invalid entries:');
  for (const m of report.missing.slice(0, 50)) {
    console.log(`  [${m.category}] ${m.rel} (${m.context})`);
  }
  process.exitCode = 1;
} else {
  console.log('[audit_assets] 100% PASS — ZERO missing assets, ZERO corrupt WebPs, ZERO user-visible CJK!');
}
