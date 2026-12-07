'use strict';
/**
 * Convert / Đổi UI Asset & Metadata Repair Script for BangBang Classic
 *
 * Ensures EVERY unique item ID (both left-side `materials[].itemId` and right-side
 * `newItemId`) across ALL 507 recipes in `server/data/systems.json` (`itemConverts`)
 * has:
 *  1. A complete 10-element entry in `server/public/godot/a/l/bag.json` `items[id]`:
 *     [name, desc, iconStem, quality, type, contType, stackMax, salePrice, saleCoinType, reuseA]
 *  2. Clean Vietnamese name (0 CJK, never "Vật phẩm <id>") and non-empty Vietnamese `[Giới thiệu]` desc (0 CJK)
 *  3. A valid RIFF/WEBP icon on disk at `server/public/godot/a/l/it/<iconStem>.webp`
 *     (or `a/l/av/<iconStem>.webp` for `contType === 4`)
 *
 * Idempotent: safe to re-run at any time.
 */

const fs = require('fs');
const path = require('path');
const os = require('os');
const { execFileSync } = require('child_process');

const ROOT_DIR = path.resolve(__dirname, '..', '..');
const A_DIR = path.join(ROOT_DIR, 'server', 'public', 'godot', 'a');
const DATA_DIR = path.join(ROOT_DIR, 'server', 'data');
const IT_DIR = path.join(A_DIR, 'l', 'it');
const T_DIR = path.join(A_DIR, 'l', 't');
const AV_DIR = path.join(A_DIR, 'l', 'av');
const OFF_DIR = process.env.BANGBANG_OFFLINE_DIR || '';
const OFF_REZ = path.join(OFF_DIR, 'www', 'rez');
const GODOT_EXE = process.env.GODOT_EXE || 'Godot_v4.7.2-stable_win64.exe';

const CJK_RE = /[\u4E00-\u9FFF\u3400-\u4DBF]/;
const readJson = p => JSON.parse(fs.readFileSync(p, 'utf8'));
const writeJson = (p, o) => fs.writeFileSync(p, JSON.stringify(o), 'utf8');
const ensureDir = d => fs.mkdirSync(d, { recursive: true });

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

function cleanStem(raw) {
  return String(raw || '').trim().replace(/\.(png|jpg|jpeg|webp)$/i, '').trim();
}

// ---------------------------------------------------------------------------
// 1. Load datasets
// ---------------------------------------------------------------------------
const systems = readJson(path.join(DATA_DIR, 'systems.json'));
const itemsFile = readJson(path.join(DATA_DIR, 'items.json'));
const itemsMap = itemsFile.items || itemsFile;
const shopFile = readJson(path.join(DATA_DIR, 'shop.json'));
const shopList = Array.isArray(shopFile)
  ? shopFile
  : (shopFile.goods || shopFile.items || Object.values(shopFile).flat());
const shopByTpl = new Map();
for (const s of shopList) {
  if (s && s.templateOid != null) shopByTpl.set(String(s.templateOid), s);
}

const bagPath = path.join(A_DIR, 'l', 'bag.json');
const bag = readJson(bagPath);
if (!bag.items) bag.items = {};
if (!bag.more) bag.more = {};

// Parse Offline fileList_unpacked.xml for authentic non-stub PNG/JPG icons
const flByStem = new Map();
const flXmlPath = path.join(OFF_DIR, 'data', 'fileList_unpacked.xml');
if (fs.existsSync(flXmlPath)) {
  const flXml = fs.readFileSync(flXmlPath, 'utf8');
  for (const m of flXml.matchAll(/<key>([^<]+)<\/key>\s*<value>([^<]+)<\/value>/g)) {
    const key = m[1].replace(/\\/g, '/');
    if (!/\.(png|jpg|jpeg|webp)$/i.test(key)) continue;
    if (!/icon\/item|avatar/i.test(key)) continue;
    const full = path.join(OFF_REZ, m[2].replace(/\\/g, '/'));
    if (!fs.existsSync(full)) continue;
    const size = fs.statSync(full).size;
    // Skip 1x1 (<= 200B) stubs and 14567B JPEG placeholder stubs
    if (size <= 500 || size === 14567) continue;
    const stem = path.basename(key).replace(/\.(png|jpg|jpeg|webp)$/i, '').toLowerCase();
    const isItemIcon = /icon\/item/i.test(key);
    const prev = flByStem.get(stem);
    if (!prev || (isItemIcon && !prev.isItemIcon)) {
      flByStem.set(stem, { key, full, size, isItemIcon });
    }
  }
}

// ---------------------------------------------------------------------------
// 2. Explicit metadata for the 11 legacy Convert IDs absent from items.json
//    (9 tank skins + 2 event exchange tokens)
// ---------------------------------------------------------------------------
const LEGACY_META = {
  '2903902': {
    name: 'Thần Sấm Hoàng Kim (Thor)',
    desc: 'Trang phục đặc biệt dành cho chiến xa Thor. Dùng trong Kho để kích hoạt diện mạo chiến đấu mới.',
    icon: 'leishen_pf02',
    quality: 4, type: 29, contType: 6, stackMax: 1, salePrice: -1, saleCoinType: 2, reuseA: 10000039,
  },
  '2904101': {
    name: 'Hoàng Tử Rừng Xanh (Legolas)',
    desc: 'Trang phục đặc biệt dành cho chiến xa Legolas. Dùng trong Kho để kích hoạt diện mạo chiến đấu mới.',
    icon: 'wangzi_pf01',
    quality: 4, type: 29, contType: 6, stackMax: 1, salePrice: -1, saleCoinType: 2, reuseA: 10000041,
  },
  '2901907': {
    name: 'Gundam Chiến Giáp (Gundam)',
    desc: 'Trang phục đặc biệt dành cho chiến xa Gundam. Dùng trong Kho để kích hoạt diện mạo chiến đấu mới.',
    icon: 'feiyi_pf06',
    quality: 4, type: 29, contType: 6, stackMax: 1, salePrice: -1, saleCoinType: 2, reuseA: 10000019,
  },
  '2904702': {
    name: 'Pikachu Sấm Sét (Pikachu)',
    desc: 'Trang phục đặc biệt dành cho chiến xa Pikachu. Dùng trong Kho để kích hoạt diện mạo chiến đấu mới.',
    icon: 'bika_pf03_skin_v1',
    quality: 4, type: 29, contType: 6, stackMax: 1, salePrice: -1, saleCoinType: 2, reuseA: 10000047,
  },
  '2903004': {
    name: 'Kỵ Sĩ Bóng Đêm (Batman)',
    desc: 'Trang phục đặc biệt dành cho chiến xa Batman. Dùng trong Kho để kích hoạt diện mạo chiến đấu mới.',
    icon: 'heianqishi_pf01',
    quality: 4, type: 29, contType: 6, stackMax: 1, salePrice: -1, saleCoinType: 2, reuseA: 10000030,
  },
  '2903005': {
    name: 'Ánh Trăng Đen (Batman)',
    desc: 'Trang phục đặc biệt dành cho chiến xa Batman. Dùng trong Kho để kích hoạt diện mạo chiến đấu mới.',
    icon: 'heianqishi_pf02',
    quality: 4, type: 29, contType: 6, stackMax: 1, salePrice: -1, saleCoinType: 2, reuseA: 10000030,
  },
  '2904916': {
    name: 'Chiến Binh Thép (Transformer)',
    desc: 'Trang phục đặc biệt dành cho chiến xa Transformer. Dùng trong Kho để kích hoạt diện mạo chiến đấu mới.',
    icon: 'dahuangfeng_pf_lock13',
    quality: 4, type: 29, contType: 6, stackMax: 1, salePrice: -1, saleCoinType: 2, reuseA: 10000049,
  },
  '2902901': {
    name: 'Tuần Lộc Xanh (Chopper)',
    desc: 'Trang phục đặc biệt dành cho chiến xa Chopper. Dùng trong Kho để kích hoạt diện mạo chiến đấu mới.',
    icon: 'qiaoba_pf01',
    quality: 4, type: 29, contType: 6, stackMax: 1, salePrice: -1, saleCoinType: 2, reuseA: 10000029,
  },
  '2900801': {
    name: 'Người Nhện Đen (Spider-Man)',
    desc: 'Trang phục đặc biệt dành cho chiến xa Spider-Man. Dùng trong Kho để kích hoạt diện mạo chiến đấu mới.',
    icon: 'zhizhuxia_pf01',
    quality: 4, type: 29, contType: 6, stackMax: 1, salePrice: -1, saleCoinType: 2, reuseA: 10000008,
  },
  '8000189': {
    name: 'Phiếu Đổi Trang Phục Hiếm',
    desc: 'Vật phẩm sự kiện dùng để đổi trang phục chiến xa hiếm tại mục ĐỔI.',
    icon: 'gift_liquan',
    quality: 4, type: 26, contType: 3, stackMax: 9999, salePrice: -1, saleCoinType: 2, reuseA: 0,
  },
  '8000011': {
    name: 'Huy Hiệu Đổi Trang Phục',
    desc: 'Huy hiệu sự kiện dùng để đổi trang phục đặc biệt tại mục ĐỔI.',
    icon: 'dianquan',
    quality: 4, type: 26, contType: 3, stackMax: 9999, salePrice: -1, saleCoinType: 2, reuseA: 0,
  },
};

// Thematic icon fallback sources (copied into a/l/it/<targetStem>.webp when absent on disk & Offline)
const THEMATIC_ICON_SOURCES = {
  'jinganglang_pf02': path.join(IT_DIR, 'jinganglang_sss01_icon.webp'),
  'feiyi_pf04': path.join(IT_DIR, 'feiyi_pf03.webp'),
  'gangtiexia_pf06': path.join(IT_DIR, 'gangtiexia_pf05.webp'),
  'saiya_pf_lock06': path.join(T_DIR, 'saiya04.webp'),
  'aisha_pf_lock01': path.join(T_DIR, 'aisha01.webp'),
  'yankai_pf_lock01': path.join(T_DIR, 'yankai01.webp'),
  'zuqiuxiaozi_pf_lock01': path.join(T_DIR, 'zuqiuxiaozi01.webp'),
  'icon_upitem_f_06': path.join(IT_DIR, 'icon_upitem_f_05.webp'),
  'zhouniantouzi01': path.join(IT_DIR, 'zhouniantouzi.webp'),
  'hongbaojifen': path.join(IT_DIR, 'hongbaoshidai.webp'),
  'gift_yyguid': path.join(IT_DIR, 'gift_51box.webp'),
  'yugou_diaochan_quan': path.join(IT_DIR, 'gift_liquan.webp'),
  'jieri_bianpao': path.join(IT_DIR, 'purefire.webp'),
  'qingyuanbi': path.join(IT_DIR, 'dianquan.webp'),
  'icon_fruit': path.join(IT_DIR, 'egg_red.webp'),
  'icon_flour': path.join(IT_DIR, 'chaihuosuipian.webp'),
  'icon_olivenut': path.join(IT_DIR, 'caishenyuanbao_t.webp'),
};

// ---------------------------------------------------------------------------
// 3. Collect all unique Convert item IDs (inputs + outputs)
// ---------------------------------------------------------------------------
const convertIds = new Set();
const matIds = new Set();
const outIds = new Set();
for (const r of systems.itemConverts || []) {
  if (r.newItemId) {
    convertIds.add(String(r.newItemId));
    outIds.add(String(r.newItemId));
  }
  for (const m of r.materials || []) {
    if (m && m.itemId) {
      convertIds.add(String(m.itemId));
      matIds.add(String(m.itemId));
    }
  }
}

const stats = {
  totalRecipes: (systems.itemConverts || []).length,
  totalUniqueIds: convertIds.size,
  bagItemsAdded: 0,
  bagItemsUpdated: 0,
  bagMoreSynced: 0,
  iconsCopiedFromT: 0,
  iconsQueuedFromOffline: 0,
  iconsCopiedThematic: 0,
  emptyDescFilled: 0,
  emptyIconFixed: 0,
};

const convertJobs = [];
const queuedDsts = new Set();

function ensureIconOnDisk(stem, contType) {
  if (!stem) return false;
  if (contType === 4 && isValidWebp(path.join(AV_DIR, `${stem}.webp`))) return true;
  const dst = path.join(IT_DIR, `${stem}.webp`);
  if (isValidWebp(dst) || queuedDsts.has(dst)) return true;

  // 1. Copy from a/l/t/<stem>.webp if available
  const tSrc = path.join(T_DIR, `${stem}.webp`);
  if (isValidWebp(tSrc)) {
    ensureDir(IT_DIR);
    fs.copyFileSync(tSrc, dst);
    stats.iconsCopiedFromT++;
    return true;
  }

  // 2. Convert from Offline authentic non-stub PNG/JPG if available
  const offHit = flByStem.get(stem.toLowerCase());
  if (offHit) {
    convertJobs.push({ src: offHit.full, dst });
    queuedDsts.add(dst);
    stats.iconsQueuedFromOffline++;
    return true;
  }

  // 3. Copy from curated thematic icon source
  const themeSrc = THEMATIC_ICON_SOURCES[stem];
  if (themeSrc && isValidWebp(themeSrc)) {
    ensureDir(IT_DIR);
    fs.copyFileSync(themeSrc, dst);
    stats.iconsCopiedThematic++;
    return true;
  }

  return false;
}

// ---------------------------------------------------------------------------
// 4. Repair every Convert item in bag.items (and sync bag.more if present)
// ---------------------------------------------------------------------------
const unresolved = [];

for (const id of [...convertIds].sort((a, b) => Number(a) - Number(b))) {
  const existing = bag.items[id];
  const moreRow = bag.more[id];
  const srv = itemsMap[id];
  const sh = shopByTpl.get(id);
  const leg = LEGACY_META[id];

  // Resolve clean Vietnamese name
  let name = '';
  const nameCandidates = [
    existing && existing[0],
    srv && srv.name,
    sh && sh.name,
    moreRow && moreRow[0],
    leg && leg.name,
  ];
  for (const c of nameCandidates) {
    const s = String(c || '').trim();
    if (s && !CJK_RE.test(s) && !/^Vật phẩm \d+$/i.test(s)) {
      name = s;
      break;
    }
  }
  if (!name) name = leg ? leg.name : `Vật phẩm sự kiện #${id}`;

  // Resolve non-empty Vietnamese description
  let desc = '';
  const descCandidates = [
    existing && existing[1],
    srv && srv.desc,
    sh && sh.desc,
    leg && leg.desc,
  ];
  for (const c of descCandidates) {
    const s = String(c || '').trim();
    if (s && !CJK_RE.test(s)) {
      desc = s;
      break;
    }
  }
  if (!desc) {
    const isSkin = (srv && srv.contType === 6) || (moreRow && moreRow[3] === 6) || (leg && leg.contType === 6);
    desc = isSkin
      ? `Trang phục đặc biệt ${name}. Dùng trong Kho để mở khóa ngoại hình chiến xa.`
      : `Vật phẩm ${name} dùng trong hệ thống ĐỔI để quy đổi phần thưởng.`;
    stats.emptyDescFilled++;
  }

  // Resolve contType & numeric fields
  const quality = Number(
    (existing && existing[3] != null ? existing[3] : null) ??
    (srv && srv.quality != null ? srv.quality : null) ??
    (moreRow && moreRow[2] != null ? moreRow[2] : null) ??
    (leg ? leg.quality : 2)
  );
  const itemType = Number(
    (existing && existing[4] != null ? existing[4] : null) ??
    (srv && srv.type != null ? srv.type : null) ??
    (leg ? leg.type : 26)
  );
  const contType = Number(
    (existing && existing[5] != null ? existing[5] : null) ??
    (srv && srv.contType != null ? srv.contType : null) ??
    (moreRow && moreRow[3] != null ? moreRow[3] : null) ??
    (leg ? leg.contType : 3)
  );
  const stackMax = Number(
    (existing && existing[6] != null ? existing[6] : null) ??
    (srv && srv.stackMax != null ? srv.stackMax : null) ??
    (leg ? leg.stackMax : (contType === 6 ? 1 : 9999))
  );
  const salePrice = Number(
    (existing && existing[7] != null ? existing[7] : null) ??
    (srv && srv.salePrice != null ? srv.salePrice : null) ??
    (leg ? leg.salePrice : -1)
  );
  const saleCoinType = Number(
    (existing && existing[8] != null ? existing[8] : null) ??
    (srv && srv.saleCoinType != null ? srv.saleCoinType : null) ??
    (leg ? leg.saleCoinType : 2)
  );
  const reuseA = Number(
    (existing && existing[9] != null ? existing[9] : null) ??
    (srv && srv.reuseA != null ? srv.reuseA : null) ??
    (leg ? leg.reuseA : 0)
  );

  // Resolve icon stem
  const iconCandidates = [
    existing && existing[2],
    moreRow && moreRow[1],
    srv && srv.icon,
    leg && leg.icon,
  ].map(cleanStem).filter(Boolean);

  let iconStem = '';
  for (const cand of iconCandidates) {
    if (ensureIconOnDisk(cand, contType)) {
      iconStem = cand;
      break;
    }
  }
  if (!iconStem) {
    unresolved.push({ id, name, iconCandidates });
    continue;
  }

  const newRow = [name, desc, iconStem, quality, itemType, contType, stackMax, salePrice, saleCoinType, reuseA];

  if (!existing) {
    bag.items[id] = newRow;
    stats.bagItemsAdded++;
  } else {
    const prevEmptyIcon = !cleanStem(existing[2]);
    const prevEmptyDesc = !String(existing[1] || '').trim();
    const changed = JSON.stringify(existing) !== JSON.stringify(newRow);
    if (changed) {
      bag.items[id] = newRow;
      stats.bagItemsUpdated++;
      if (prevEmptyIcon) stats.emptyIconFixed++;
      if (prevEmptyDesc) stats.emptyDescFilled++;
    }
  }

  // Keep bag.more in sync if entry exists
  if (moreRow) {
    const syncedMore = [name, iconStem, quality, contType];
    if (JSON.stringify(moreRow) !== JSON.stringify(syncedMore)) {
      bag.more[id] = syncedMore;
      stats.bagMoreSynced++;
    }
  }
}

// ---------------------------------------------------------------------------
// 5. Run Godot headless batch conversion for queued Offline icons
// ---------------------------------------------------------------------------
if (convertJobs.length > 0) {
  if (!fs.existsSync(GODOT_EXE)) {
    console.error(`ERROR: Godot binary not found at ${GODOT_EXE}`);
    process.exit(1);
  }
  const jobFile = path.join(os.tmpdir(), `bb_convert_icons_${Date.now()}.json`);
  fs.writeFileSync(jobFile, JSON.stringify(convertJobs, null, 2), 'utf8');
  console.log(`Converting ${convertJobs.length} authentic Offline icon(s) to WebP via Godot headless...`);
  try {
    const out = execFileSync(
      GODOT_EXE,
      ['--headless', '--script', path.join(__dirname, 'convert_to_webp.gd'), '--', jobFile],
      { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], timeout: 120000 }
    );
    if (out.trim()) console.log(out.trim());
  } finally {
    if (fs.existsSync(jobFile)) fs.unlinkSync(jobFile);
  }
}

// ---------------------------------------------------------------------------
// 6. Save bag.json & verify zero unresolved items
// ---------------------------------------------------------------------------
writeJson(bagPath, bag);

console.log('=== Convert/Đổi Asset Repair Summary ===');
console.log(JSON.stringify(stats, null, 2));
if (unresolved.length > 0) {
  console.error('UNRESOLVED ITEMS:', JSON.stringify(unresolved, null, 2));
  process.exit(1);
}
console.log('All Convert/Đổi items and icons repaired cleanly.');
