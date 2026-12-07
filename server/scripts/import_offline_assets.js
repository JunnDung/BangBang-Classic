'use strict';
/**
 * Phase 2 Asset Import & Repair Script for BangBang Classic
 * Imports missing/authentic visual & audio assets from D:\Github\BangBang_Offline-main
 * into server/public/godot/a/ (and cleans lv/live.json), using Godot 4.7.2 headless
 * for PNG/JPG -> WebP conversion.
 */

const fs = require('fs');
const path = require('path');
const os = require('os');
const { execFileSync } = require('child_process');

const ROOT_DIR = path.resolve(__dirname, '..', '..');
const GODOT_PUB = path.join(ROOT_DIR, 'server', 'public', 'godot');
const A_DIR = path.join(GODOT_PUB, 'a');
const LV_DIR = path.join(GODOT_PUB, 'lv');
const OFF_DIR = process.env.BANGBANG_OFFLINE_DIR || '';
const OFF_REZ = path.join(OFF_DIR, 'www', 'rez');
const OFF_HTML5 = path.join(OFF_DIR, 'www', 'html5');
const GODOT_EXE = process.env.GODOT_EXE || 'Godot_v4.7.2-stable_win64.exe';

function readJson(p) { return JSON.parse(fs.readFileSync(p, 'utf8')); }
function writeJson(p, obj, pretty = false) {
  fs.mkdirSync(path.dirname(p), { recursive: true });
  fs.writeFileSync(p, pretty ? JSON.stringify(obj, null, 2) + '\n' : JSON.stringify(obj), 'utf8');
}
function ensureDir(d) { fs.mkdirSync(d, { recursive: true }); }
function copyFile(src, dst) {
  ensureDir(path.dirname(dst));
  fs.copyFileSync(src, dst);
}

function getWebpDims(filePath) {
  const fd = fs.openSync(filePath, 'r');
  const buf = Buffer.alloc(64);
  fs.readSync(fd, buf, 0, 64, 0);
  fs.closeSync(fd);
  if (buf.toString('ascii', 0, 4) !== 'RIFF' || buf.toString('ascii', 8, 12) !== 'WEBP') return null;
  const chunk = buf.toString('ascii', 12, 16);
  if (chunk === 'VP8X') {
    return [1 + (buf[24] | (buf[25] << 8) | (buf[26] << 16)), 1 + (buf[27] | (buf[28] << 8) | (buf[29] << 16))];
  }
  if (chunk === 'VP8 ' && buf[23] === 0x9d && buf[24] === 0x01 && buf[25] === 0x2a) {
    return [buf.readUInt16LE(26) & 0x3fff, buf.readUInt16LE(28) & 0x3fff];
  }
  if (chunk === 'VP8L' && buf[20] === 0x2f) {
    const bits = buf.readUInt32LE(21);
    return [(bits & 0x3fff) + 1, ((bits >> 14) & 0x3fff) + 1];
  }
  return null;
}

function isValidMp3(filePath) {
  const st = fs.statSync(filePath);
  if (st.size < 128) return false;
  const fd = fs.openSync(filePath, 'r');
  const buf = Buffer.alloc(16);
  fs.readSync(fd, buf, 0, 16, 0);
  fs.closeSync(fd);
  return buf.toString('ascii', 0, 3) === 'ID3' || (buf[0] === 0xff && (buf[1] & 0xe0) === 0xe0);
}

function isPngFile(filePath) {
  const fd = fs.openSync(filePath, 'r');
  const buf = Buffer.alloc(4);
  fs.readSync(fd, buf, 0, 4, 0);
  fs.closeSync(fd);
  return buf.toString('hex') === '89504e47';
}

// Parse fileList_unpacked.xml
console.log('=== Loading BangBang_Offline-main fileList_unpacked.xml ===');
const flXml = fs.readFileSync(path.join(OFF_DIR, 'data', 'fileList_unpacked.xml'), 'utf8');
const fl = new Map(); // lowercase logical key -> { key, full, size }
for (const m of flXml.matchAll(/<key>([^<]+)<\/key>\s*<value>([^<]+)<\/value>/g)) {
  const key = m[1].replace(/\\/g, '/');
  const full = path.join(OFF_REZ, m[2].replace(/\\/g, '/'));
  if (fs.existsSync(full)) {
    fl.set(key.toLowerCase(), { key, full, size: fs.statSync(full).size });
  }
}
console.log(`Indexed ${fl.size} existing logical files from fileList_unpacked.xml`);

const stats = {
  bgStubsFixed: 0,
  bgMetaFixed: 0,
  cosmicAliasesAdded: 0,
  mp3Imported: 0,
  minimapsCopied: 0,
  minimapsConverted: 0,
  ornatesCopied: 0,
  ornatesConverted: 0,
  skillsRemappedExisting: 0,
  skillsConverted: 0,
  skill370101Added: 0,
  clanRanksConverted: 0,
  bossRealConverted: 0,
  bossFallbackCopied: 0,
  spraysConverted: 0,
  bagIconsFixed: 0,
  liveJsonPruned: 0,
};

const convertJobs = []; // { src, dst, crop? }

// ---------------------------------------------------------------------------
// 1. Replace 154x70 stub backgrounds for m/33101 & m/34101 + fix 19 stale map.json sizes
// ---------------------------------------------------------------------------
console.log('\n=== 1. Fixing map backgrounds & map.json background.size ===');
for (const [srcId, dstId] of [['23101', '33101'], ['24101', '34101']]) {
  const srcBg = path.join(A_DIR, 'm', srcId, 'background.webp');
  const dstBg = path.join(A_DIR, 'm', dstId, 'background.webp');
  const dstJson = path.join(A_DIR, 'm', dstId, 'map.json');
  const curDims = getWebpDims(dstBg);
  if (curDims && curDims[0] === 154 && curDims[1] === 70 && fs.existsSync(srcBg)) {
    copyFile(srcBg, dstBg);
    stats.bgStubsFixed++;
  }
  const realDims = getWebpDims(dstBg);
  if (realDims && fs.existsSync(dstJson)) {
    const doc = readJson(dstJson);
    if (doc.visual?.images?.background) {
      const sz = doc.visual.images.background.size;
      if (!sz || sz[0] !== realDims[0] || sz[1] !== realDims[1]) {
        doc.visual.images.background.size = realDims;
        writeJson(dstJson, doc);
        stats.bgMetaFixed++;
      }
    }
  }
}

const aIndexPath = path.join(A_DIR, 'index.json');
const aIndex = readJson(aIndexPath);
for (const [mid, relDir] of Object.entries(aIndex.maps || {})) {
  const mjPath = path.join(A_DIR, relDir, 'map.json');
  if (!fs.existsSync(mjPath)) continue;
  const doc = readJson(mjPath);
  const bgMeta = doc.visual?.images?.background;
  if (!bgMeta || !bgMeta.file) continue;
  const bgFile = path.join(A_DIR, relDir, bgMeta.file);
  if (!fs.existsSync(bgFile)) continue;
  const realDims = getWebpDims(bgFile);
  if (realDims && Array.isArray(bgMeta.size) && (bgMeta.size[0] !== realDims[0] || bgMeta.size[1] !== realDims[1])) {
    bgMeta.size = realDims;
    writeJson(mjPath, doc);
    stats.bgMetaFixed++;
  }
}

// Add Cosmic Secret Realm 7001..7030 + Guild Boss 40101..40103 aliases in a/index.json
const COSMIC_MAPS = {
  7001: 504, 7002: 505, 7003: 403, 7004: 702, 7005: 30103,
  7006: 404, 7007: 211, 7008: 703, 7009: 504, 7010: 31203,
  7011: 302, 7012: 702, 7013: 31201, 7014: 212, 7015: 31303,
  7016: 301, 7017: 301, 7018: 31501, 7019: 211, 7020: 31503,
  7021: 502, 7022: 701, 7023: 31401, 7024: 212, 7025: 30103,
  7026: 602, 7027: 601, 7028: 31201, 7029: 502, 7030: 31302,
  40101: 40002, 40102: 40002, 40103: 40002,
};
for (const [cid, baseId] of Object.entries(COSMIC_MAPS)) {
  if (!aIndex.maps[cid] && aIndex.maps[String(baseId)]) {
    aIndex.maps[cid] = aIndex.maps[String(baseId)];
    stats.cosmicAliasesAdded++;
  }
}
writeJson(aIndexPath, aIndex);

// ---------------------------------------------------------------------------
// 2. Import authentic MP3s from BangBang_Offline-main/www/rez/zh_CN/sound/
// ---------------------------------------------------------------------------
console.log('=== 2. Importing missing authentic MP3s ===');
const sIndexPath = path.join(A_DIR, 's', 'index.json');
const sIndex = readJson(sIndexPath);
const offSoundDir = path.join(OFF_REZ, 'zh_CN', 'sound');

const audioMap = [
  // Direct UI fixes + authentic UI SFX
  ['tankuplevel.mp3', 'u', 'levelup'],
  ['ui/buy.mp3', 'u', 'buy'],
  ['ui/ui_common.mp3', 'u', 'ui_common'],
  ['ui/ui_crystdown.mp3', 'u', 'ui_crystdown'],
  ['kaichang.mp3', 'u', 'kaichang'],
  ['tankechongsheng.mp3', 'u', 'tankechongsheng'],
  // Explosion SFX
  ['bullet/blow/zhouyu_e03.mp3', 'x', 'zhouyu_e03'],
  // Skill / fire SFX
  ['bullet/caocao_e_02.mp3', 'f', 'caocao_e_02'],
  ['bullet/caocao_k.mp3', 'f', 'caocao_k'],
  ['bullet/caocao_p.mp3', 'f', 'caocao_p'],
  ['bullet/caocao_r.mp3', 'f', 'caocao_r'],
  ['bullet/lvbu_k_01.mp3', 'f', 'lvbu_k_01'],
  ['bullet/nangua2_1.mp3', 'f', 'nangua2_1'],
  ['bullet/nangua2_3.mp3', 'f', 'nangua2_3'],
  ['bullet/nangua4.mp3', 'f', 'nangua4'],
  ['bullet/renyugongzhu_e_02.mp3', 'f', 'renyugongzhu_e_02'],
  ['bullet/renyugongzhu_p.mp3', 'f', 'renyugongzhu_p'],
  ['bullet/shanjing2.mp3', 'f', 'shanjing2'],
  ['bullet/simayi_e.mp3', 'f', 'simayi_e'],
  ['bullet/sishen_k_03.mp3', 'f', 'sishen_k_03'],
  ['bullet/tianshi_p_01.mp3', 'f', 'tianshi_p_01'],
  ['bullet/zhizhuwang_fly.mp3', 'f', 'zhizhuwang_fly'],
  ['bullet/zhouyu_e01.mp3', 'f', 'zhouyu_e01'],
  ['bullet/zhouyu_k.mp3', 'f', 'zhouyu_k'],
  ['bullet/zhouyu_p.mp3', 'f', 'zhouyu_p'],
  ['bullet/zhouyu_r.mp3', 'f', 'zhouyu_r'],
  ['bullet/zhouyu_r01.mp3', 'f', 'zhouyu_r01'],
  // Death SFX
  ['death/renyugongzhu_e_02.mp3', 'd', 'renyugongzhu_e_02'],
  // NPC SFX
  ['npc/caoduo_bufen.mp3', 'n', 'caoduo_bufen'],
  ['npc/caoduo_quanbu.mp3', 'n', 'caoduo_quanbu'],
  ['npc/cuihui_tiekuai_bufen.mp3', 'n', 'cuihui_tiekuai_bufen'],
  ['npc/dianti_quanbu.mp3', 'n', 'dianti_quanbu'],
  ['npc/duwu_bufen.mp3', 'n', 'duwu_bufen'],
  ['npc/nitu_bufen.mp3', 'n', 'nitu_bufen'],
  ['npc/nitu_quanbu.mp3', 'n', 'nitu_quanbu'],
  ['npc/waixingchuansongqi_quanbu.mp3', 'n', 'waixingchuansongqi_quanbu'],
];

if (!Array.isArray(sIndex.u)) sIndex.u = [];
for (const [srcRel, folder, stem] of audioMap) {
  const src = path.join(offSoundDir, srcRel);
  const dst = path.join(A_DIR, 's', folder, `${stem}.mp3`);
  if (!fs.existsSync(src) || !isValidMp3(src)) {
    console.warn('  SKIP invalid/missing audio:', srcRel);
    continue;
  }
  copyFile(src, dst);
  stats.mp3Imported++;
  if (folder === 'u' && !sIndex.u.includes(stem)) {
    sIndex.u.push(stem);
  }
}
writeJson(sIndexPath, sIndex);

// ---------------------------------------------------------------------------
// 3. Battle Loading Minimap Previews (36/36 in a/l/map/mini<id>.webp)
// ---------------------------------------------------------------------------
console.log('=== 3. Populating 36/36 battle loading minimap previews ===');
const PREVIEWS = [1, 4, 7, 9, 10, 12, 14, 17, 18, 19, 20, 21, 30, 34, 35, 36, 37, 40, 50, 70, 101, 102, 103, 104, 130, 152, 166, 167, 169, 170, 175, 177, 333, 334, 1201, 1202];
const MINI_FALLBACK = {
  130: 104, // Đấu Cầu Lửa -> Soccer/Ball arena
  152: 18,  // Băng Thiên Tuyết Địa -> Ice map
  166: 30,  // Tranh đoạt mỏ khoáng -> Mine map
  167: 14,  // Di Chỉ Maya -> Maya map
  175: 12,  // Luyện Cứ Điểm [Di Chỉ Khảo Cổ] -> Ruins map
};
for (const id of PREVIEWS) {
  const dst = path.join(A_DIR, 'l', 'map', `mini${id}.webp`);
  if (fs.existsSync(dst)) continue;
  const localMini = path.join(A_DIR, 'm', String(id), 'minimap.webp');
  if (fs.existsSync(localMini)) {
    copyFile(localMini, dst);
    stats.minimapsCopied++;
    continue;
  }
  const offMini = fl.get(`zh_cn/map/stage${id}_mini.jpg`);
  if (offMini && offMini.size !== 14567) {
    convertJobs.push({ src: offMini.full, dst });
    stats.minimapsConverted++;
    continue;
  }
  const fb = MINI_FALLBACK[id];
  if (fb && fs.existsSync(path.join(A_DIR, 'm', String(fb), 'minimap.webp'))) {
    copyFile(path.join(A_DIR, 'm', String(fb), 'minimap.webp'), dst);
    stats.minimapsCopied++;
  }
}

// ---------------------------------------------------------------------------
// 4. Loading Ornates (a/l/gda/or/) & a/l/or/
// ---------------------------------------------------------------------------
console.log('=== 4. Populating loading ornates (l/gda/or & l/or) ===');
const loadingJson = readJson(path.join(A_DIR, 'l', 'gda', 'loading.json'));
for (const stem of Object.values(loadingJson.ornate || {})) {
  const dst = path.join(A_DIR, 'l', 'gda', 'or', `${stem}.webp`);
  if (fs.existsSync(dst)) continue;
  // Prefer dedicated Offline loading PNG if available (e.g. douwa001.png, springFestival_2016.png)
  const offLoad = fl.get(`zh_cn/individual/loading/${stem.toLowerCase()}.png`);
  if (offLoad) {
    convertJobs.push({ src: offLoad.full, dst });
    stats.ornatesConverted++;
    continue;
  }
  // If animated sheet exists in l/gda/or/<stem>_anim.webp, crop frame 0
  const animSheet = path.join(A_DIR, 'l', 'gda', 'or', `${stem}_anim.webp`);
  const animSpec = loadingJson.anim && loadingJson.anim[`l/gda/or/${stem}.webp`];
  if (fs.existsSync(animSheet) && Array.isArray(animSpec) && animSpec.length >= 4) {
    convertJobs.push({ src: animSheet, dst, crop: [0, 0, Number(animSpec[2]), Number(animSpec[3])] });
    stats.ornatesConverted++;
    continue;
  }
  // Otherwise copy existing a/l/or/<stem>.webp
  const fromOr = path.join(A_DIR, 'l', 'or', `${stem}.webp`);
  if (fs.existsSync(fromOr)) {
    copyFile(fromOr, dst);
    stats.ornatesCopied++;
  }
}
// Also ensure a/l/or/decoration_990020012.webp exists (crop frame 0 from decoration_990020012_anim.webp)
const orDec12 = path.join(A_DIR, 'l', 'or', 'decoration_990020012.webp');
const orDec12Anim = path.join(A_DIR, 'l', 'or', 'decoration_990020012_anim.webp');
if (!fs.existsSync(orDec12) && fs.existsSync(orDec12Anim)) {
  convertJobs.push({ src: orDec12Anim, dst: orDec12, crop: [0, 0, 180, 240] });
  stats.ornatesConverted++;
}

// ---------------------------------------------------------------------------
// 5. Skill Icons (a/i/index.json & a/i/s/)
// ---------------------------------------------------------------------------
console.log('=== 5. Repairing skill icons (a/i/index.json & a/i/s/) ===');
const iIndexPath = path.join(A_DIR, 'i', 'index.json');
const iIndex = readJson(iIndexPath);
const skillXml = fs.readFileSync(path.join(OFF_DIR, 'data', 'xmlpack', 'SkillTemplate_table.xml'), 'utf8');
const xmlSkillIcon = new Map();
for (const em of skillXml.matchAll(/<entry>([\s\S]*?)<\/entry>/g)) {
  const idM = em[1].match(/<nId>(\d+)<\/nId>/);
  const icM = em[1].match(/<szIconPath1>([^<]*)<\/szIconPath1>/);
  if (idM && icM && icM[1].trim()) {
    const raw = icM[1].trim();
    const stem = path.basename(raw, path.extname(raw));
    if (stem && stem !== 'offline_empty_skill') xmlSkillIcon.set(idM[1], { raw, stem });
  }
}

const queuedSkillStems = new Set();
for (const [sid, row] of Object.entries(iIndex.skills || {})) {
  if (!Array.isArray(row) || row[0] !== 'offline_empty_skill') continue;
  const info = xmlSkillIcon.get(sid);
  if (!info) continue;
  const dst = path.join(A_DIR, 'i', 's', `${info.stem}.webp`);
  if (fs.existsSync(dst)) {
    row[0] = info.stem;
    stats.skillsRemappedExisting++;
  } else {
    const hit = fl.get(`zh_cn/icon/skills/${info.raw.toLowerCase()}`) ||
      fl.get(`zh_cn/icon/skills/${info.stem.toLowerCase()}.jpg`) ||
      fl.get(`zh_cn/icon/skills/${info.stem.toLowerCase()}.png`);
    if (hit && hit.size !== 14567) {
      if (!queuedSkillStems.has(info.stem)) {
        queuedSkillStems.add(info.stem);
        convertJobs.push({ src: hit.full, dst });
      }
      row[0] = info.stem;
      stats.skillsConverted++;
    }
  }
}
// Add missing skill 370101 (Tinh Linh Thời Không passive)
if (!iIndex.skills['370101'] && fs.existsSync(path.join(A_DIR, 'i', 's', 'skill_kuangsanr.webp'))) {
  iIndex.skills['370101'] = ['skill_kuangsanr', 0, 0, 0, -1];
  stats.skill370101Added = 1;
}
writeJson(iIndexPath, iIndex);

// ---------------------------------------------------------------------------
// 6. Bag item icons + clean server/public/godot/lv/live.json
// ---------------------------------------------------------------------------
console.log('=== 6. Importing missing bag/live icons & cleaning lv/live.json ===');
const yadSrc = path.join(OFF_HTML5, 'assets', 'm81335', 'icons', 'yadianna_pf01_animation.webp');
const yadDst = path.join(A_DIR, 'l', 'it', 'yadianna_pf01_anim.webp');
if (fs.existsSync(yadSrc) && !fs.existsSync(yadDst)) {
  copyFile(yadSrc, yadDst);
  stats.bagIconsFixed++;
}
const shanDst = path.join(A_DIR, 'l', 'it', 'shanjing_pf_lock12.webp');
const shanHit = fl.get('zh_cn/icon/item/shanjing_pf_lock12.png');
if (shanHit && !fs.existsSync(shanDst)) {
  convertJobs.push({ src: shanHit.full, dst: shanDst });
  stats.bagIconsFixed++;
}

// Clean lv/live.json: prune nonexistent files/sums & anim entries whose sheet does not exist
const livePath = path.join(LV_DIR, 'live.json');
if (fs.existsSync(livePath)) {
  const live = readJson(livePath);
  const rev = String(live.rev || '');
  const existLive = (rel) => fs.existsSync(path.join(A_DIR, rel)) || fs.existsSync(path.join(LV_DIR, rev, rel));
  const origCount = (live.files || []).length;
  const keptFiles = (live.files || []).filter(existLive);
  stats.liveJsonPruned = origCount - keptFiles.length;
  live.files = keptFiles;
  if (live.sums && typeof live.sums === 'object') {
    const keptSums = {};
    for (const f of keptFiles) if (live.sums[f]) keptSums[f] = live.sums[f];
    live.sums = keptSums;
  }
  if (live.anim && typeof live.anim === 'object') {
    for (const [k, row] of Object.entries(live.anim)) {
      if (Array.isArray(row) && row[0] && !existLive(row[0])) {
        delete live.anim[k];
      }
    }
  }
  writeJson(livePath, live);
}

// ---------------------------------------------------------------------------
// 7. Clan Rank Icons 1..50 (a/l/gda/cr/rank_1..50.webp)
// ---------------------------------------------------------------------------
console.log('=== 7. Queueing 50/50 clan rank icons ===');
for (let i = 1; i <= 50; i++) {
  const dst = path.join(A_DIR, 'l', 'gda', 'cr', `rank_${i}.webp`);
  if (fs.existsSync(dst)) continue;
  const hit = fl.get(`zh_cn/gui_summer/controls/clan/rank_${i}.png`);
  if (hit) {
    convertJobs.push({ src: hit.full, dst });
    stats.clanRanksConverted++;
  }
}

// ---------------------------------------------------------------------------
// 8. PVE Boss Loading Portraits (26 real PNGs + 21 chapter-matched fallbacks = 47/47)
// ---------------------------------------------------------------------------
console.log('=== 8. Queueing 47/47 PVE loading boss portraits ===');
const pveload = readJson(path.join(A_DIR, 'l', 'gda', 'pveload.json'));
const bossStems = [...new Set(Object.values(pveload.maps || {}).map(v => Array.isArray(v) ? v[0] : '').filter(Boolean))];
const realBosses = new Set();
for (const stem of bossStems) {
  const hit = fl.get(`zh_cn/map/${stem.toLowerCase()}.png`);
  if (hit && isPngFile(hit.full)) {
    realBosses.add(stem);
    const dst = path.join(A_DIR, 'l', 'gda', 'boss', `${stem}.webp`);
    if (!fs.existsSync(dst)) {
      convertJobs.push({ src: hit.full, dst });
      stats.bossRealConverted++;
    }
  }
}

const BOSS_FALLBACK = {
  stage504_boss: 'stage501_boss',
  stage505_boss: 'stage502_boss',
  stage506_boss: 'stage503_boss',
  stage603_boss: 'stage602_boss',
  stage30101_boss: 'stage601_boss',
  stage30102_boss: 'stage602_boss',
  stage30103_boss: 'stage601_boss',
  stage31201_boss: 'stage13101_boss',
  stage31202_boss: 'stage23101_boss',
  stage31203_boss: 'stage13101_boss',
  stage31301_boss: 'stage23101_boss',
  stage31302_boss: 'stage13101_boss',
  stage31303_boss: 'stage23101_boss',
  stage31401_boss: 'stage31602_boss',
  stage31402_boss: 'stage23101_boss',
  stage31403_boss: 'stage31602_boss',
  stage31501_boss: 'stage13101_boss',
  stage31502_boss: 'stage31602_boss',
  stage31503_boss: 'stage23101_boss',
  stage31601_boss: 'stage31602_boss',
  worldBoss: 'morenjijia',
};

// ---------------------------------------------------------------------------
// 9. Extra 33 authentic sprays (spray11..54.png -> a/l/sp/<stem>.webp)
// ---------------------------------------------------------------------------
console.log('=== 9. Queueing 33 extra authentic sprays ===');
const eIndexPath = path.join(A_DIR, 'e', 'index.json');
const eIndex = readJson(eIndexPath);
const bagPath = path.join(A_DIR, 'l', 'bag.json');
const bagJson = readJson(bagPath);
const extraSprays = [];
for (const [k, hit] of fl) {
  const mm = k.match(/^zh_cn\/spray\/(spray(\d+)(?:_t)?)\.png$/);
  if (!mm) continue;
  const stem = mm[1];
  const idNum = Number(mm[2]);
  if (idNum <= 10) continue;
  if (!isPngFile(hit.full)) continue;
  extraSprays.push({ id: idNum, stem, src: hit.full });
}
extraSprays.sort((a, b) => a.id - b.id);
for (const sp of extraSprays) {
  const dst = path.join(A_DIR, 'l', 'sp', `${sp.stem}.webp`);
  if (!fs.existsSync(dst)) {
    convertJobs.push({ src: sp.src, dst });
    stats.spraysConverted++;
  }
  eIndex.sprays[String(sp.id)] = sp.stem;
  bagJson.sprays[String(sp.id)] = [`Hình phun ${sp.id}`, `Hình phun ${sp.id}`, sp.stem];
}
writeJson(eIndexPath, eIndex);
writeJson(bagPath, bagJson);

// ---------------------------------------------------------------------------
// 10. Execute batch WebP conversion via Godot 4.7.2 headless
// ---------------------------------------------------------------------------
console.log(`\n=== 10. Running Godot 4.7.2 headless WebP converter (${convertJobs.length} jobs) ===`);
if (convertJobs.length > 0) {
  const manifestPath = path.join(os.tmpdir(), `bb_webp_jobs_${Date.now()}.json`);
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

// Copy chapter-matched boss fallbacks now that real bosses are converted
for (const stem of bossStems) {
  if (realBosses.has(stem)) continue;
  const dst = path.join(A_DIR, 'l', 'gda', 'boss', `${stem}.webp`);
  if (fs.existsSync(dst)) continue;
  const fbStem = BOSS_FALLBACK[stem] || 'morenjijia';
  const src = path.join(A_DIR, 'l', 'gda', 'boss', `${fbStem}.webp`);
  if (fs.existsSync(src)) {
    copyFile(src, dst);
    stats.bossFallbackCopied++;
  }
}

console.log('\n=== Phase 2 Asset Import Summary ===');
console.table(stats);
