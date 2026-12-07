'use strict';
/**
 * Tank Halo Complete Asset & Metadata Repair Script for BangBang Classic
 *
 * Ensures ALL 8 canonical Tank Halos (default 7003002 + 7 custom 5500002..5500008)
 * have complete, authentic, crisp assets across BOTH Portrait/Garage AND Battle,
 * plus 64x64 Bag/Shop/Tooltip item icons and clean Vietnamese metadata (0 CJK):
 *
 *   1. Authentic 36-frame Purple portrait halo (5500005): imported & repacked from
 *      BangBang_Offline-main/www/html5/assets_m83/portrait/halo_5500005_* -> halob/halo_purple + halos/halo_purple
 *   2. Cyan-Blue 36-frame portrait halo (5500002): hue-shifted from halo_red -> halob/halo_blue + halos/halo_blue
 *   3. Emerald-Green 36-frame portrait + battle halo (5500003 / buff 15003):
 *      hue-shifted from halo_red -> halob/halo_green + halos/halo_green + buff/halo_halo_green
 *   4. Rainbow Prismatic 36-frame portrait halo (5500008): upgraded halob/light + halos/light
 *      to match buff/halo_light's rainbow prismatic ring
 *   5. All 8 crisp 64x64 WebP item icons in a/l/it/:
 *      tank_guanghuan, halo_blue, halo_green, halo_orange, halo_purple, halo_red, halo_yellow, halo_light
 *   6. Syncs a/e/index.json (halo_ui + buffs 15001..15008), a/l/index.json (halos),
 *      a/l/bag.json (10-elem items + 4-elem more), a/l/garage.json (halo_items),
 *      and rebuilds a/e/bundle.json cleanly!
 *
 * Idempotent: pass --force to regenerate existing WebPs; otherwise regenerates only
 * missing/outdated assets while always syncing JSON catalogs & bundle.json.
 */

const fs = require('fs');
const path = require('path');
const os = require('os');
const { execFileSync } = require('child_process');

const ROOT_DIR = path.resolve(__dirname, '..', '..');
const A_DIR = path.join(ROOT_DIR, 'server', 'public', 'godot', 'a');
const E_DIR = path.join(A_DIR, 'e');
const L_DIR = path.join(A_DIR, 'l');
const IT_DIR = path.join(L_DIR, 'it');
const OFF_DIR = process.env.BANGBANG_OFFLINE_DIR || '';
const GODOT_EXE = process.env.GODOT_EXE || 'Godot_v4.7.2-stable_win64.exe';

const FORCE = process.argv.includes('--force');

const readJson = p => JSON.parse(fs.readFileSync(p, 'utf8'));
const writeJson = (p, o) => fs.writeFileSync(p, JSON.stringify(o), 'utf8');

function walkFiles(dir, base = dir, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, e.name);
    if (e.isDirectory()) walkFiles(full, base, out);
    else out.push(path.relative(base, full).replace(/\\/g, '/'));
  }
  return out;
}

function isValidWebp(filePath) {
  if (!fs.existsSync(filePath)) return false;
  const st = fs.statSync(filePath);
  if (st.size < 16) return false;
  const fd = fs.openSync(filePath, 'r');
  const buf = Buffer.alloc(12);
  fs.readSync(fd, buf, 0, 12, 0);
  fs.closeSync(fd);
  return buf.slice(0, 4).toString('ascii') === 'RIFF' && buf.slice(8, 12).toString('ascii') === 'WEBP';
}

// Canonical Tank Halo Catalog (all 8 halos: default 7003002 + 7 custom 5500002..5500008)
const CANONICAL_HALOS = [
  {
    id: '7003002',
    buffId: 15001,
    buffSheet: 'buff/buff_level6',
    uiBottom: 'halob/buff_level6',
    uiSurface: 'halos/buff_level6',
    uiScale: null,
    icon: 'tank_guanghuan',
    name: 'Vòng Sáng Bậc Thầy',
    desc: 'Hào quang vinh dự tự động kích hoạt khi chiến xa đạt cấp 6.',
    quality: 5,
  },
  {
    id: '5500002',
    buffId: 15002,
    buffSheet: 'buff/halo_halo_blue',
    uiBottom: 'halob/halo_blue',
    uiSurface: 'halos/halo_blue',
    uiScale: null,
    icon: 'halo_blue',
    name: 'Vòng Sáng Xanh Lam',
    desc: 'Hào quang năng lượng xanh lam rực rỡ dưới chân chiến xa trong sảnh và chiến trường.',
    quality: 5,
  },
  {
    id: '5500003',
    buffId: 15003,
    buffSheet: 'buff/halo_halo_green',
    uiBottom: 'halob/halo_green',
    uiSurface: 'halos/halo_green',
    uiScale: null,
    icon: 'halo_green',
    name: 'Vòng Sáng Xanh Lá',
    desc: 'Hào quang ngọc lục bảo tươi sáng tỏa ra dưới chân chiến xa trong sảnh và chiến trường.',
    quality: 5,
  },
  {
    id: '5500004',
    buffId: 15004,
    buffSheet: 'buff/halo_halo_orange',
    uiBottom: 'halob/halo_orange',
    uiSurface: 'halos/halo_orange',
    uiScale: 0.72,
    icon: 'halo_orange',
    name: 'Vòng Sáng Vô Địch',
    desc: 'Hào quang cam rực lửa biểu tượng khí chất độc quyền của Quán Quân Giải Đấu.',
    quality: 5,
  },
  {
    id: '5500005',
    buffId: 15005,
    buffSheet: 'buff/halo_halo_purple',
    uiBottom: 'halob/halo_purple',
    uiSurface: 'halos/halo_purple',
    uiScale: null,
    icon: 'halo_purple',
    name: 'Vòng Sáng Tím',
    desc: 'Hào quang lôi điện màu tím huyền bí bao quanh chiến xa trong sảnh và chiến trường.',
    quality: 5,
  },
  {
    id: '5500006',
    buffId: 15006,
    buffSheet: 'buff/halo_halo_red',
    uiBottom: 'halob/halo_red',
    uiSurface: 'halos/halo_red',
    uiScale: null,
    icon: 'halo_red',
    name: 'Vòng Sáng Đỏ',
    desc: 'Hào quang chiến khí màu đỏ rực lửa dưới chân chiến xa trong sảnh và chiến trường.',
    quality: 5,
  },
  {
    id: '5500007',
    buffId: 15007,
    buffSheet: 'buff/halo_halo_yellow',
    uiBottom: 'halob/halo_yellow',
    uiSurface: 'halos/halo_yellow',
    uiScale: null,
    icon: 'halo_yellow',
    name: 'Vòng Sáng Vàng',
    desc: 'Hào quang hoàng kim chói lọi tỏa sáng dưới chân chiến xa trong sảnh và chiến trường.',
    quality: 5,
  },
  {
    id: '5500008',
    buffId: 15008,
    buffSheet: 'buff/halo_light',
    uiBottom: 'halob/light',
    uiSurface: 'halos/light',
    uiScale: null,
    icon: 'halo_light',
    name: 'Vòng Ánh Sáng',
    desc: 'Hào quang đa sắc lăng kính đặc biệt chuyển màu rực rỡ trong sảnh và chiến trường.',
    quality: 5,
  },
];

const stats = {
  purplePortraitRepacked: 0,
  hueShiftedAtlases: 0,
  iconsGenerated: 0,
  haloUiEntries: 0,
  buffEntriesAdded: 0,
  bagItemsSynced: 0,
  garageHalosSynced: 0,
  bundleEntriesRebuilt: 0,
};

const phase1Jobs = []; // atlas creation jobs (must run before icons that crop new battle sheets)
const phase2Jobs = []; // 64x64 item icon crop jobs

// ---------------------------------------------------------------------------
// 1. Authentic Purple Portrait Halo (5500005) from Offline m83_presentation_catalog.json
// ---------------------------------------------------------------------------
const presPath = path.join(OFF_DIR, 'www', 'html5', 'm83_presentation_catalog.json');
if (fs.existsSync(presPath)) {
  const pres = readJson(presPath);
  const h5 = pres.halos && pres.halos['5500005'];
  if (h5) {
    for (const [layerKey, subDir] of [['bottom', 'halob'], ['surface', 'halos']]) {
      const dstJson = path.join(E_DIR, subDir, 'halo_purple.json');
      const dstWebp = path.join(E_DIR, subDir, 'halo_purple-0.webp');
      if (FORCE || !fs.existsSync(dstJson) || !isValidWebp(dstWebp)) {
        const layer = h5[layerKey];
        const srcPng = path.join(OFF_DIR, 'www', layer.asset.url.replace(/^\//, ''));
        if (fs.existsSync(srcPng)) {
          phase1Jobs.push({
            op: 'repack_atlas',
            src_png: srcPng,
            dst_webp: dstWebp,
            dst_json: dstJson,
            page_file: `${subDir}/halo_purple-0.webp`,
            max_width: 2048,
            frames: layer.frames.map(fr => ({
              sx: fr.sx,
              sy: fr.sy,
              w: fr.w,
              h: fr.h,
              pivot: [-fr.offsetX, -fr.offsetY],
            })),
          });
          stats.purplePortraitRepacked++;
        }
      }
    }
  }
}

// ---------------------------------------------------------------------------
// 2. Hue-shifted 36-frame Atlases:
//    - 5500002 (halo_blue) portrait bottom & surface (cyan-blue, hue_shift=0.52)
//    - 5500003 (halo_green) portrait bottom & surface + battle ring (emerald green, hue_shift=0.34)
//    - 5500008 (light) portrait bottom & surface upgraded to 36f rainbow prismatic
//      (detect old 23-frame buff_level6 copy automatically so even without --force it upgrades!)
// ---------------------------------------------------------------------------
const hueAtlasSpecs = [
  // Cyan-blue portrait (matching buff/halo_halo_blue)
  { src: 'halob/halo_red', dst: 'halob/halo_blue', mode: 'fixed', hue_shift: 0.52, sat_mul: 1.05 },
  { src: 'halos/halo_red', dst: 'halos/halo_blue', mode: 'fixed', hue_shift: 0.52, sat_mul: 1.05 },
  // Emerald-green portrait + battle ring (buff 15003)
  { src: 'halob/halo_red', dst: 'halob/halo_green', mode: 'fixed', hue_shift: 0.34, sat_mul: 1.05 },
  { src: 'halos/halo_red', dst: 'halos/halo_green', mode: 'fixed', hue_shift: 0.34, sat_mul: 1.05 },
  { src: 'buff/halo_halo_red', dst: 'buff/halo_halo_green', mode: 'fixed', hue_shift: 0.34, sat_mul: 1.05 },
  // Rainbow prismatic portrait for 5500008 (Vòng Ánh Sáng) matching buff/halo_light (36 frames)
  { src: 'halob/halo_red', dst: 'halob/light', mode: 'rainbow', hue_shift: 0.0, sat_mul: 1.10, upgradeIfCountLt: 36 },
  { src: 'halos/halo_red', dst: 'halos/light', mode: 'rainbow', hue_shift: 0.0, sat_mul: 1.10, upgradeIfCountLt: 36 },
];

for (const spec of hueAtlasSpecs) {
  const dstJson = path.join(E_DIR, `${spec.dst}.json`);
  const dstWebp = path.join(E_DIR, `${spec.dst}-0.webp`);
  let needsBuild = FORCE || !fs.existsSync(dstJson) || !isValidWebp(dstWebp);
  if (!needsBuild && spec.upgradeIfCountLt) {
    try {
      const existingDoc = readJson(dstJson);
      if ((existingDoc.frames || []).length < spec.upgradeIfCountLt) needsBuild = true;
    } catch (_) {
      needsBuild = true;
    }
  }
  if (needsBuild) {
    phase1Jobs.push({
      op: 'hue_shift_atlas',
      src_webp: path.join(E_DIR, `${spec.src}-0.webp`),
      src_json: path.join(E_DIR, `${spec.src}.json`),
      dst_webp: dstWebp,
      dst_json: dstJson,
      page_file: `${spec.dst}-0.webp`,
      mode: spec.mode,
      hue_shift: spec.hue_shift,
      sat_mul: spec.sat_mul,
    });
    stats.hueShiftedAtlases++;
  }
}

function runGodotJobs(jobs, tag) {
  if (jobs.length === 0) return;
  if (!fs.existsSync(GODOT_EXE)) {
    console.error(`ERROR: Godot binary not found at ${GODOT_EXE}`);
    process.exit(1);
  }
  const manifestPath = path.join(os.tmpdir(), `bb_halo_${tag}_${Date.now()}.json`);
  fs.writeFileSync(manifestPath, JSON.stringify(jobs), 'utf8');
  console.log(`Running build_halo_assets.gd [${tag}] (${jobs.length} jobs)...`);
  try {
    const out = execFileSync(
      GODOT_EXE,
      ['--headless', '--script', path.join(__dirname, 'build_halo_assets.gd'), '--', manifestPath],
      { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], timeout: 180000 }
    );
    if (out.trim()) console.log(out.trim());
  } finally {
    try { fs.unlinkSync(manifestPath); } catch (_) {}
  }
}

// Run Phase 1 first so all new battle/portrait sheets exist on disk
runGodotJobs(phase1Jobs, 'atlases');

// ---------------------------------------------------------------------------
// 3. Generate all 8 crisp 64x64 WebP item icons in a/l/it/ from frame 0 of each battle halo
// ---------------------------------------------------------------------------
for (const h of CANONICAL_HALOS) {
  const dstIcon = path.join(IT_DIR, `${h.icon}.webp`);
  if (FORCE || !isValidWebp(dstIcon)) {
    const buffJsonPath = path.join(E_DIR, `${h.buffSheet}.json`);
    const buffDoc = readJson(buffJsonPath);
    const f0 = buffDoc.frames && buffDoc.frames[0];
    const pageFile = buffDoc.pages && buffDoc.pages[0] && buffDoc.pages[0].file;
    phase2Jobs.push({
      op: 'crop_icon',
      src_webp: path.join(E_DIR, pageFile),
      dst_webp: dstIcon,
      crop: f0 ? f0.rect : [0, 0, 155, 155],
      size: 64,
    });
    stats.iconsGenerated++;
  }
}
runGodotJobs(phase2Jobs, 'icons');

// ---------------------------------------------------------------------------
// 4. Sync a/e/index.json (halo_ui + buffs 15001..15008)
// ---------------------------------------------------------------------------
const eIndexPath = path.join(E_DIR, 'index.json');
const eIndex = readJson(eIndexPath);
if (!eIndex.halo_ui) eIndex.halo_ui = {};
if (!eIndex.buffs) eIndex.buffs = {};

for (const h of CANONICAL_HALOS) {
  const uiRow = h.uiScale != null ? [h.uiBottom, h.uiSurface, h.uiScale] : [h.uiBottom, h.uiSurface];
  eIndex.halo_ui[h.id] = uiRow;
  stats.haloUiEntries++;

  const bid = String(h.buffId);
  const desiredBuff = [h.buffSheet, 1, 0, 1, 0, 49];
  if (JSON.stringify(eIndex.buffs[bid]) !== JSON.stringify(desiredBuff)) {
    eIndex.buffs[bid] = desiredBuff;
    stats.buffEntriesAdded++;
  }
}
writeJson(eIndexPath, eIndex);

// ---------------------------------------------------------------------------
// 5. Sync a/l/index.json (halos)
// ---------------------------------------------------------------------------
const lIndexPath = path.join(L_DIR, 'index.json');
const lIndex = readJson(lIndexPath);
if (!lIndex.halos) lIndex.halos = {};
for (const h of CANONICAL_HALOS) {
  lIndex.halos[h.id] = h.buffId;
}
writeJson(lIndexPath, lIndex);

// ---------------------------------------------------------------------------
// 6. Sync a/l/bag.json (10-elem items + 4-elem more) & a/l/garage.json (halo_items)
// ---------------------------------------------------------------------------
const bagPath = path.join(L_DIR, 'bag.json');
const bag = readJson(bagPath);
if (!bag.items) bag.items = {};
if (!bag.more) bag.more = {};

const garagePath = path.join(L_DIR, 'garage.json');
const garage = readJson(garagePath);
if (!garage.halo_items) garage.halo_items = {};

for (const h of CANONICAL_HALOS) {
  const itemRow = [h.name, h.desc, h.icon, h.quality, 55, 9, 1, -1, 2, h.buffId];
  const moreRow = [h.name, h.icon, h.quality, 9];
  const garRow = [h.name, h.icon];

  if (JSON.stringify(bag.items[h.id]) !== JSON.stringify(itemRow) ||
      JSON.stringify(bag.more[h.id]) !== JSON.stringify(moreRow)) {
    bag.items[h.id] = itemRow;
    bag.more[h.id] = moreRow;
    stats.bagItemsSynced++;
  }
  if (JSON.stringify(garage.halo_items[h.id]) !== JSON.stringify(garRow)) {
    garage.halo_items[h.id] = garRow;
    stats.garageHalosSynced++;
  }
}
writeJson(bagPath, bag);
writeJson(garagePath, garage);

// ---------------------------------------------------------------------------
// 7. Rebuild a/e/bundle.json so client picks up all new/updated halo JSONs
// ---------------------------------------------------------------------------
const bundleKeys = [
  ...walkFiles(path.join(A_DIR, 'c')).filter(f => f.endsWith('.json')).map(f => `c/${f}`),
  ...walkFiles(E_DIR).filter(f => f.endsWith('.json') && f !== 'index.json' && f !== 'bundle.json').map(f => `e/${f}`),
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
fs.writeFileSync(path.join(E_DIR, 'bundle.json'), Buffer.concat([headBuf, ...chunks]));
stats.bundleEntriesRebuilt = bundleKeys.length;

console.log('=== Tank Halo Asset Repair Summary ===');
console.log(JSON.stringify(stats, null, 2));
