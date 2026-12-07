'use strict';
/**
 * KHO (Bag) Metadata, Legacy Limits & Vietnamese Description Polish Script
 *
 * Cleans `server/public/godot/a/l/bag.json`:
 *  1. Removes all outdated past template expiry timestamps (`<= 2025-12-31`) from `bag.limits`
 *     (including `2600058` "2021-06-23 23:59:59" and all 211 legacy 2016-2023 dates)
 *  2. Polishes `2600058` (*Gói Lễ Hội Thuyền Rồng*) and all other garbled/concatenated
 *     Vietnamese descriptions (`ĐổiNâng Cấpnguyên liệu`, `TankSkin`, `v.v.vật`, `8888Bạc`,
 *     `đổi[Tank]`, leading commas, `,,`, `..`) into crisp, natural Vietnamese
 *  3. Strips raw GNU gettext `.mo` headers (`Project-Id-Version: ...`) accidentally stored
 *     as item descriptions and decodes raw HTML entities (`&amp;`, `&lt;`, `&gt;`)
 *
 * Idempotent: safe to re-run at any time.
 */

const fs = require('fs');
const path = require('path');

const ROOT_DIR = path.resolve(__dirname, '..', '..');
const BAG_PATH = path.join(ROOT_DIR, 'server', 'public', 'godot', 'a', 'l', 'bag.json');

const bag = JSON.parse(fs.readFileSync(BAG_PATH, 'utf8'));

const CURATED_OVERRIDES = {
  '2600058': {
    name: 'Gói Lễ Hội Thuyền Rồng',
    desc: 'Mở gói quà Lễ Hội Thuyền Rồng để nhận ngẫu nhiên nguyên liệu nâng cấp, Xu Khóa, Bạc, mảnh Tank, gói quà và Skin Tank.',
  },
  '2600068': {
    name: 'Đèn Lồng Trung Thu',
    desc: 'Mở Đèn Lồng Trung Thu để nhận Xu Khóa và phần thưởng sự kiện bất ngờ.',
  },
  '2600071': {
    name: 'Gói May Mắn',
    desc: 'Mở Gói May Mắn để nhận phần thưởng sự kiện và đạo cụ nâng cấp.',
  },
  '2600072': {
    name: 'Xúc Xắc May Mắn',
    desc: 'Mở hoặc dùng Xúc Xắc May Mắn để nhận phần thưởng sự kiện bàn xoay.',
  },
  '2009017': {
    name: 'Hộp Quà Baymax',
    desc: 'Mở ra có cơ hội nhận nguyên liệu nâng cấp Tank, Trứng Baymax, Trứng Khỉ Vàng, 188 Xu Khóa, Bóng Thần Bí, Tank Baymax, 8888 Xu Khóa và nhiều phần thưởng khác!',
  },
  '2004585': {
    name: 'Gói Tháng 11',
    desc: 'Mở ra có cơ hội nhận Tinh Thể Mặt Trời, 188-8888 Xu Khóa, Bóng Thần Bí x5, Đá Quý x5, Trứng Hải Yêu, Hậu Nghệ, Sơn Tinh, Thánh Gióng và nhiều phần thưởng khác!',
  },
  '2004586': {
    name: 'Gói Năng Lượng',
    desc: 'Mở ra có cơ hội nhận Tinh Thể Mặt Trời, 188-8888 Xu Khóa, Bóng Thần Bí x5, Đá Quý x5, Trứng Mikasa, Kaneki, Doraemon và nhiều phần thưởng khác!',
  },
  '2004713': {
    name: 'Phần Thưởng Chiếc Giày Vàng',
    desc: 'Dùng trong Kho để nhận 300 Xu Khóa và phần thưởng sự kiện.',
  },
  '2004714': {
    name: 'Phần Thưởng Giày Bạc',
    desc: 'Dùng trong Kho để nhận 200 Xu Khóa và phần thưởng sự kiện.',
  },
  '2004715': {
    name: 'Phần Thưởng Giày Đồng',
    desc: 'Dùng trong Kho để nhận 100 Xu Khóa và phần thưởng sự kiện.',
  },
  '2009012': {
    name: 'Gói Anh Hùng Việt Nam',
    desc: 'Mở ra có thể nhận ngẫu nhiên một trong các chiến xa: Dracula, Medusa, Phượng Hoàng, Optimus Prime, Ichigo, Thánh Gióng, Sơn Tinh.',
  },
  '2009016': {
    name: 'Hộp Quà Tháng 4',
    desc: 'Mở ra có cơ hội nhận ngẫu nhiên Tinh Thể Mặt Trời, 188-8888 Xu Khóa, Bóng Thần Bí, Đá Quý, Trứng Deadpool và nhiều phần thưởng hấp dẫn.',
  },
  '2009044': {
    name: '300 Xu',
    desc: 'Mở ra nhận ngay 300 Xu dùng để mua vật phẩm tại Cửa Hàng.',
  },
  '2004430': {
    name: 'Tinh Thể Năng Lượng x100',
    desc: 'Mở ra nhận ngay 100 Tinh Thể Năng Lượng.',
  },
};

function decodeEntities(s) {
  return s
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"');
}

function cleanText(raw) {
  if (typeof raw !== 'string' || !raw) return raw;
  // Preserve inline #COLOR_xxxxxx_ / _END# / #ENTER# tokens while polishing surrounding text
  const tokens = [];
  let s = decodeEntities(raw).replace(/#COLOR_[0-9a-fA-F]+_|_END#|#ENTER#/g, (m) => {
    const idx = tokens.length;
    tokens.push(m);
    return `\uE000${idx}\uE001`;
  });

  s = s
    // Fix specific known concatenated Vietnamese phrases
    .replace(/ĐổiNâng\s*Cấpnguyên\s*liệu/gi, 'đổi nguyên liệu nâng cấp')
    .replace(/TankNâng\s*Cấpnguyên\s*liệu/gi, 'nguyên liệu nâng cấp Tank')
    .replace(/Nâng\s*Cấpnguyên\s*liệu/gi, 'nguyên liệu nâng cấp')
    .replace(/TankSkin/g, 'Skin Tank')
    .replace(/Cửa\s*HàngMuavật\s*phẩmhoặc/gi, 'mua vật phẩm tại Cửa Hàng hoặc')
    .replace(/Cửa\s*HàngMuavật\s*phẩm/gi, 'mua vật phẩm tại Cửa Hàng')
    .replace(/Mởcó\s*thể/gi, 'Mở ra có thể')
    .replace(/tỉ\s*lệnhận/gi, 'tỉ lệ nhận')
    .replace(/Khôngnhận/g, 'không nhận')
    .replace(/Năng\s*LượngTinh\s*Thể/gi, 'Tinh Thể Năng Lượng')
    .replace(/v\.v\.\s*vật\s*phẩm/gi, 'và nhiều vật phẩm khác')
    .replace(/sauTank\s*:/gi, 'một trong các Tank sau:')
    .replace(/ngẫu nhiên nhận một trong các Tank sau:/gi, 'ngẫu nhiên một trong các Tank sau:')
    .replace(/Sơn TinhTank/g, 'Sơn Tinh')
    // Fix missing space before opening bracket [ (e.g. `đổi[Sơn Tinh]` -> `đổi [Sơn Tinh]`)
    .replace(/(\p{L})\[/gu, '$1 [')
    .replace(/\](\p{L}|\d)/gu, '] $1')
    // Fix glued number + Vietnamese currency/unit (`8888Bạc` -> `8888 Bạc`, `188Xu Khóa` -> `188 Xu Khóa`)
    .replace(/(\d)(Xu Khóa|Xu|Bạc|Điểm|Mảnh|Thẻ|Gói|Hộp|Rương|Ngày|Giờ|Phút|Cấp|Lần)(?=$|[\s.,!?:;)\uE000])/gu, '$1 $2')
    // Fix glued `Tinh ThểX1` -> `Tinh Thể x1`
    .replace(/(\p{L})X(\d+)/gu, '$1 x$2')
    // Clean punctuation artifacts
    .replace(/^,\s*/, '')
    .replace(/,\s*,+/g, ', ')
    .replace(/\(\s*\)/g, '')
    .replace(/\.\.(?!\.)/g, '.')
    .replace(/[ \t]{2,}/g, ' ')
    .trim();

  // Restore tokens & collapse triple #ENTER#
  s = s.replace(/\uE000(\d+)\uE001/g, (_, idx) => tokens[Number(idx)]);
  s = s.replace(/(#ENTER#){3,}/g, '#ENTER##ENTER#');
  return s;
}

const stats = {
  pastLimitsRemoved: 0,
  curatedApplied: 0,
  poHeadersFixed: 0,
  entitiesFixed: 0,
  descriptionsPolished: 0,
  namesPolished: 0,
  moreSynced: 0,
};

// 1. Remove all past legacy timestamps (<= 2025) from bag.limits
if (bag.limits && typeof bag.limits === 'object') {
  for (const [id, val] of Object.entries(bag.limits)) {
    if (typeof val === 'string' && /^20(1\d|2[0-5])-/.test(val.trim())) {
      delete bag.limits[id];
      stats.pastLimitsRemoved++;
    }
  }
}

// 2. Clean all bag.items entries
for (const [id, row] of Object.entries(bag.items || {})) {
  if (!Array.isArray(row) || row.length < 2) continue;
  const origName = String(row[0] || '');
  const origDesc = String(row[1] || '');
  let nextName = origName;
  let nextDesc = origDesc;

  if (CURATED_OVERRIDES[id]) {
    nextName = CURATED_OVERRIDES[id].name;
    nextDesc = CURATED_OVERRIDES[id].desc;
    if (nextName !== origName || nextDesc !== origDesc) stats.curatedApplied++;
  } else {
    if (nextName.includes('&amp;') || nextName.includes('&lt;') || nextName.includes('&gt;') || nextDesc.includes('&amp;')) {
      stats.entitiesFixed++;
    }
    nextName = cleanText(nextName);
    if (nextDesc.includes('Project-Id-Version:')) {
      nextDesc = `Vật phẩm ${nextName} dùng trong Kho.`;
      stats.poHeadersFixed++;
    } else {
      nextDesc = cleanText(nextDesc);
    }
  }

  if (nextName !== origName) {
    row[0] = nextName;
    stats.namesPolished++;
  }
  if (nextDesc !== origDesc) {
    row[1] = nextDesc;
    stats.descriptionsPolished++;
  }

  // Sync bag.more name if present
  if (bag.more && Array.isArray(bag.more[id]) && bag.more[id][0] !== row[0]) {
    bag.more[id][0] = row[0];
    stats.moreSynced++;
  }
}

// Also clean any raw HTML entities in bag.more
for (const [id, row] of Object.entries(bag.more || {})) {
  if (!Array.isArray(row) || !row[0]) continue;
  const orig = String(row[0]);
  const cleaned = cleanText(orig);
  if (cleaned !== orig) {
    row[0] = cleaned;
    stats.moreSynced++;
  }
}

fs.writeFileSync(BAG_PATH, JSON.stringify(bag), 'utf8');

console.log('=== Bag JSON Limits & Description Polish Summary ===');
console.log(JSON.stringify(stats, null, 2));
