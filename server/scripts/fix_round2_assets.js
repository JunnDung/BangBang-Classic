'use strict';
/**
 * Round 2 Asset Repair & UI Polish Script for BangBang Classic
 * Fixes all 6 items from the Round 2 Tank-Skin & UI Asset audit:
 *  1. a/l/bxh/s1.webp (Bronze rank badge, 171x180) from Offline section_bronze PNG
 *  2. 20 missing a/l/map/s<id>.webp (26/26 SMALLS, 168x100) & 26 missing a/l/map/m<id>.webp (27/27 MAP_STRIPS, 154x70)
 *  3. Deduplicate 5 duplicate (tankId, extId) rows in a/l/garage.json looks
 *  4. Populate a/l/bag.json more + a/l/it/ icons for all 29 shop skins + 11 skin_items lacking bag icons
 *  5. Fix a/c/4313.json pages[0].size ([998, 576]) & clamp OOB rect, then rebuild a/e/bundle.json cleanly
 *  6. Prune nonexistent seasonal hall themes from a/l/index.json halls (keep only halls present on disk)
 */

const fs = require('fs');
const path = require('path');
const os = require('os');
const { execFileSync } = require('child_process');

const ROOT_DIR = path.resolve(__dirname, '..', '..');
const A_DIR = path.join(ROOT_DIR, 'server', 'public', 'godot', 'a');
const DATA_DIR = path.join(ROOT_DIR, 'server', 'data');
const OFF_DIR = process.env.BANGBANG_OFFLINE_DIR || '';
const OFF_REZ = path.join(OFF_DIR, 'www', 'rez');
const GODOT_EXE = process.env.GODOT_EXE || 'Godot_v4.7.2-stable_win64.exe';

const readJson = p => JSON.parse(fs.readFileSync(p, 'utf8'));
const writeJson = (p, o) => fs.writeFileSync(p, JSON.stringify(o), 'utf8');
const ensureDir = d => fs.mkdirSync(d, { recursive: true });
const copyFile = (s, d) => { ensureDir(path.dirname(d)); fs.copyFileSync(s, d); };

function walkFiles(dir, base = dir, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, e.name);
    if (e.isDirectory()) walkFiles(full, base, out);
    else out.push(path.relative(base, full).replace(/\\/g, '/'));
  }
  return out;
}

// Parse Offline fileList_unpacked.xml
const flXml = fs.readFileSync(path.join(OFF_DIR, 'data', 'fileList_unpacked.xml'), 'utf8');
const fl = new Map();
for (const m of flXml.matchAll(/<key>([^<]+)<\/key>\s*<value>([^<]+)<\/value>/g)) {
  const full = path.join(OFF_REZ, m[2].replace(/\\/g, '/'));
  if (fs.existsSync(full)) {
    fl.set(m[1].replace(/\\/g, '/').toLowerCase(), { full, size: fs.statSync(full).size });
  }
}

const stats = {
  bxhS1Converted: 0,
  mapSmallConverted: 0,
  mapStripConverted: 0,
  garageLooksDeduped: 0,
  skinBagEntriesAdded: 0,
  skinBagIconsCopied: 0,
  comp4313OobClamped: 0,
  bundleEntriesRebuilt: 0,
  hallsPruned: 0,
};

const convertJobs = [];

// ---------------------------------------------------------------------------
// 1. Bronze rank badge a/l/bxh/s1.webp (171x180)
// ---------------------------------------------------------------------------
const s1Dst = path.join(A_DIR, 'l', 'bxh', 's1.webp');
const bronzeSrc = path.join(OFF_DIR, 'www', 'html5', 'assets_m86', 'room', 'section_bronze_f624a23eba7d.png');
if (!fs.existsSync(s1Dst) && fs.existsSync(bronzeSrc)) {
  convertJobs.push({ src: bronzeSrc, dst: s1Dst, trim_alpha: true, fit: [171, 180] });
  stats.bxhS1Converted++;
}

// ---------------------------------------------------------------------------
// 2. 20 missing a/l/map/s<id>.webp (26/26 SMALLS, 168x100) & 26 missing a/l/map/m<id>.webp (27/27 MAP_STRIPS, 154x70)
// ---------------------------------------------------------------------------
const SMALLS = [0, 1, 4, 7, 9, 10, 12, 14, 17, 18, 19, 20, 21, 30, 34, 35, 36, 37, 40, 50, 70, 130, 169, 170, 333, 334];
const MAP_STRIPS = [1, 4, 7, 9, 10, 12, 14, 17, 18, 19, 20, 21, 30, 34, 35, 36, 37, 40, 50, 70, 130, 169, 170, 333, 334, 1201, 1202];

function pickMapSource(id, preferKinds) {
  for (const kind of preferKinds) {
    const hit = fl.get(`zh_cn/map/stage${id}_${kind}.jpg`) || fl.get(`zh_cn/map/stage${id}_${kind}.png`);
    if (hit && hit.size !== 14567) return hit.full;
  }
  const pFile = path.join(A_DIR, 'l', 'map', `p${id}.webp`);
  if (fs.existsSync(pFile)) return pFile;
  const miniFile = path.join(A_DIR, 'l', 'map', `mini${id}.webp`);
  if (fs.existsSync(miniFile)) return miniFile;
  return path.join(A_DIR, 'l', 'map', 's4.webp');
}

for (const id of SMALLS) {
  const dst = path.join(A_DIR, 'l', 'map', `s${id}.webp`);
  if (fs.existsSync(dst)) continue;
  const src = pickMapSource(id, ['gui_s_t', 'small', 'gui_t', 'mini']);
  convertJobs.push({ src, dst, cover: [168, 100] });
  stats.mapSmallConverted++;
}

for (const id of MAP_STRIPS) {
  const dst = path.join(A_DIR, 'l', 'map', `m${id}.webp`);
  if (fs.existsSync(dst)) continue;
  const src = pickMapSource(id, ['gui_m_t', 'gui_t', 'gui_s_t', 'small']);
  convertJobs.push({ src, dst, cover: [154, 70] });
  stats.mapStripConverted++;
}

// ---------------------------------------------------------------------------
// 3. Deduplicate 5 duplicate (tankId, extId) rows in a/l/garage.json looks
// ---------------------------------------------------------------------------
const garagePath = path.join(A_DIR, 'l', 'garage.json');
const garage = readJson(garagePath);
const shopData = readJson(path.join(DATA_DIR, 'shop.json'));
const shopGoods = Array.isArray(shopData) ? shopData : Object.values(shopData.goods || shopData);

// Preferred canonical Vietnamese names for the 5 duplicated externals
const CANONICAL_LOOK_NAME = {
  '10000003:10111': 'Panda Siêu Quậy',
  '10000019:10102': 'Thiên Sứ Hắc Ám',
  '10000035:10171': 'Thiên Long',
  '10000036:10201': 'Thạch Hầu',
  '10000044:10241': 'Ninja Bóng Đêm',
};

for (const [tid, arr] of Object.entries(garage.looks || {})) {
  if (!Array.isArray(arr)) continue;
  const seen = new Map();
  const deduped = [];
  for (const row of arr) {
    const ext = String(Array.isArray(row) ? row[0] : row);
    const key = `${tid}:${ext}`;
    if (!seen.has(ext)) {
      const cloned = Array.isArray(row) ? [...row] : row;
      if (Array.isArray(cloned) && CANONICAL_LOOK_NAME[key]) {
        cloned[2] = CANONICAL_LOOK_NAME[key];
      }
      seen.set(ext, deduped.length);
      deduped.push(cloned);
    } else {
      stats.garageLooksDeduped++;
    }
  }
  garage.looks[tid] = deduped;
}
writeJson(garagePath, garage);

// ---------------------------------------------------------------------------
// 4. Populate a/l/bag.json more + a/l/it/ icons for all 29 shop skins + 11 skin_items
// ---------------------------------------------------------------------------
const bagPath = path.join(A_DIR, 'l', 'bag.json');
const bag = readJson(bagPath);
const shopNameByTid = new Map();
for (const g of shopGoods) {
  if (g.templateOid && g.name) shopNameByTid.set(String(g.templateOid), String(g.name));
}
// Also index look names by (tid, extId)
const lookNameByKey = new Map();
for (const [tid, arr] of Object.entries(garage.looks || {})) {
  for (const row of arr || []) {
    if (Array.isArray(row) && row.length >= 3) lookNameByKey.set(`${tid}:${row[0]}`, String(row[2]));
  }
}

for (const [itemId, arr] of Object.entries(garage.skin_items || {})) {
  if (!Array.isArray(arr) || arr.length < 2) continue;
  const [tankId, extId, quality] = arr;
  const face = garage.faces[String(extId)];
  if (!face) continue;
  const facePath = path.join(A_DIR, 'l', 't', `${face}.webp`);
  if (!fs.existsSync(facePath)) continue;

  const bagRow = bag.items[itemId];
  const moreRow = bag.more[itemId];
  const existingKey = (bagRow && bagRow[2]) || (moreRow && moreRow[1]) || '';
  const hasExistingIcon = existingKey && fs.existsSync(path.join(A_DIR, 'l', 'it', `${existingKey}.webp`));

  if (!hasExistingIcon) {
    const iconDst = path.join(A_DIR, 'l', 'it', `${face}.webp`);
    if (!fs.existsSync(iconDst)) {
      copyFile(facePath, iconDst);
      stats.skinBagIconsCopied++;
    }
    const label = shopNameByTid.get(itemId) || lookNameByKey.get(`${tankId}:${extId}`) || (bagRow && bagRow[0]) || (moreRow && moreRow[0]) || `Skin ${extId}`;
    const q = Number(quality) || 4;
    if (bagRow && Array.isArray(bagRow)) {
      bagRow[2] = face;
    }
    if (!moreRow) {
      bag.more[itemId] = [label, face, q, 6];
    } else if (Array.isArray(moreRow)) {
      moreRow[1] = face;
    }
    stats.skinBagEntriesAdded++;
  }
}
writeJson(bagPath, bag);

// ---------------------------------------------------------------------------
// 5. Fix a/c/4313.json pages[0].size ([998, 576]) & clamp OOB rect + rebuild a/e/bundle.json
// ---------------------------------------------------------------------------
const c4313Path = path.join(A_DIR, 'c', '4313.json');
const c4313 = readJson(c4313Path);
let c4313Changed = false;
if (c4313.pages && c4313.pages[0]) {
  const sz = c4313.pages[0].size;
  if (!Array.isArray(sz) || sz[0] !== 998 || sz[1] !== 576) {
    c4313.pages[0].size = [998, 576];
    c4313Changed = true;
  }
}
for (const f of c4313.frames || []) {
  if (Array.isArray(f.rect) && f.rect.length === 4) {
    if (f.rect[0] + f.rect[2] > 998) {
      f.rect[2] = Math.max(1, 998 - f.rect[0]);
      stats.comp4313OobClamped++;
      c4313Changed = true;
    }
    if (f.rect[1] + f.rect[3] > 576) {
      f.rect[3] = Math.max(1, 576 - f.rect[1]);
      stats.comp4313OobClamped++;
      c4313Changed = true;
    }
  }
}
if (c4313Changed) {
  writeJson(c4313Path, c4313);
}

// Rebuild a/e/bundle.json from all a/c/*.json + a/e/**/*.json (excluding e/index.json & e/bundle.json)
const bundleKeys = [
  ...walkFiles(path.join(A_DIR, 'c')).filter(f => f.endsWith('.json')).map(f => `c/${f}`),
  ...walkFiles(path.join(A_DIR, 'e')).filter(f => f.endsWith('.json') && f !== 'index.json' && f !== 'bundle.json').map(f => `e/${f}`),
].sort();

const headObj = {};
const chunks = [];
let offset = 0;
for (const rel of bundleKeys) {
  const buf = fs.readFileSync(path.join(A_DIR, rel));
  headObj[rel] = [offset, buf.length];
  chunks.push(buf);
  offset += buf.length;
}
const headBuf = Buffer.from(JSON.stringify(headObj) + '\n', 'utf8');
fs.writeFileSync(path.join(A_DIR, 'e', 'bundle.json'), Buffer.concat([headBuf, ...chunks]));
stats.bundleEntriesRebuilt = bundleKeys.length;

// ---------------------------------------------------------------------------
// 6. Prune nonexistent seasonal hall themes from a/l/index.json halls
// ---------------------------------------------------------------------------
const lIndexPath = path.join(A_DIR, 'l', 'index.json');
const lIndex = readJson(lIndexPath);
for (const theme of Object.keys(lIndex.halls || {})) {
  const bgPath = path.join(A_DIR, 'l', 'hall', theme, 'bg.webp');
  if (!fs.existsSync(bgPath)) {
    delete lIndex.halls[theme];
    stats.hallsPruned++;
  }
}
writeJson(lIndexPath, lIndex);

// ---------------------------------------------------------------------------
// 7. Execute Godot 4.7.2 headless WebP conversion batch
// ---------------------------------------------------------------------------
console.log(`Running Godot 4.7.2 headless WebP converter (${convertJobs.length} jobs)...`);
if (convertJobs.length > 0) {
  const manifestPath = path.join(os.tmpdir(), `bb_r2_webp_${Date.now()}.json`);
  fs.writeFileSync(manifestPath, JSON.stringify(convertJobs), 'utf8');
  try {
    const out = execFileSync(GODOT_EXE, [
      '--headless',
      '--script', path.join(__dirname, 'convert_to_webp.gd'),
      '--', manifestPath,
    ], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
    console.log(out.trim());
  } finally {
    try { fs.unlinkSync(manifestPath); } catch (_) {}
  }
}

console.log('\n=== Round 2 Asset Fix Summary ===');
console.table(stats);
