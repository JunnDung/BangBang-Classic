'use strict';
/**
 * Complete Vietnamese Localization Script for `server/public/godot/a/`
 *
 * Uses the official BangBang VN `vi_VN/mo/*.mo` dictionary (`load_vi_vn_dict.js`)
 * to localize 100% of user-visible strings across:
 *   - All 132 `server/public/godot/a/m/<id>/map.json` files (1,483+ NPC/object names & dialogs)
 *   - All `server/public/godot/a/l/*.json` (`bag.json`, `garage.json`, etc.)
 *   - All `server/public/godot/a/i/*.json`, `a/e/index.json`, `a/index.json`
 *
 * Enforces:
 *   - 0 CJK ideographs (`\u3400-\u4DBF\u4E00-\u9FFF\uF900-\uFAFF`)
 *   - 0 fullwidth CJK punctuation (`\u3000-\u303F\uFF00-\uFFEF`)
 *   - Never alters asset filenames, paths, stems, JSON keys, coordinates, or IDs.
 *
 * Idempotent: safe to re-run at any time.
 */

const fs = require('fs');
const path = require('path');
const {
  loadMoDict,
  translateText,
  normalizeViPunctuation,
  CJK_RE,
  FULLWIDTH_RE,
} = require('./load_vi_vn_dict.js');

const ROOT_DIR = path.resolve(__dirname, '..', '..');
const A_DIR = path.join(ROOT_DIR, 'server', 'public', 'godot', 'a');

// Keys whose values are asset paths/filenames/identifiers — NEVER touch these
const ASSET_PATH_KEYS = new Set([
  'file', 'src', 'dst', 'url', 'path', 'dir', 'icon', 'swf', 'sheet',
  'szImageFile', 'szLeftImage', 'szDestorySwf', 'szBrokenImage1', 'szBrokenImage2',
  'szBrokenImage3', 'szAllSound', 'szPartSound', 'szBuffSwf', 'background', 'minimap',
]);

function looksLikeAssetPath(s) {
  return /\.(webp|png|jpg|jpeg|mp3|ogg|swf|json|xml|dat|anm)$/i.test(s)
    || /^[a-z0-9_]+\/[a-z0-9_./-]+$/i.test(s);
}

function collectTargetJsonFiles() {
  const out = [];
  const walk = (dir) => {
    if (!fs.existsSync(dir)) return;
    for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, ent.name);
      if (ent.isDirectory()) {
        const rel = path.relative(A_DIR, full).replace(/\\/g, '/');
        if (rel === 'c' || rel.startsWith('e/')) continue; // sprite atlas geometry only
        walk(full);
      } else if (ent.name.endsWith('.json') && ent.name !== 'bundle.json') {
        out.push(full);
      }
    }
  };
  walk(A_DIR);
  return out.sort();
}

const mo = loadMoDict();
const files = collectTargetJsonFiles();

const stats = {
  moEntriesLoaded: mo.exact.size,
  filesScanned: files.length,
  filesModified: 0,
  mapFilesModified: 0,
  cjkStringsTranslated: 0,
  fwStringsNormalized: 0,
  colorEndTagsFixed: 0,
  remainingCjk: 0,
  remainingFw: 0,
};

const remainingSamples = [];

for (const filePath of files) {
  const rel = path.relative(A_DIR, filePath).replace(/\\/g, '/');
  const raw = fs.readFileSync(filePath, 'utf8');
  const doc = JSON.parse(raw);
  let dirty = false;

  const transform = (node, keyName) => {
    if (typeof node === 'string') {
      if (ASSET_PATH_KEYS.has(keyName) || looksLikeAssetPath(node)) return node;
      const hadCjk = CJK_RE.test(node);
      const hadFw = FULLWIDTH_RE.test(node);
      const hadBadTag = node.includes('_KẾT THÚC#');
      if (!hadCjk && !hadFw && !hadBadTag) return node;

      const next = hadCjk ? translateText(node, mo) : normalizeViPunctuation(node);
      if (next !== node) {
        dirty = true;
        if (hadCjk) stats.cjkStringsTranslated++;
        else if (hadFw) stats.fwStringsNormalized++;
        if (hadBadTag) stats.colorEndTagsFixed++;
      }
      if (CJK_RE.test(next)) {
        stats.remainingCjk++;
        if (remainingSamples.length < 20) remainingSamples.push({ rel, keyName, orig: node, next });
      }
      if (FULLWIDTH_RE.test(next)) {
        stats.remainingFw++;
        if (remainingSamples.length < 20) remainingSamples.push({ rel, keyName, orig: node, next });
      }
      return next;
    }
    if (Array.isArray(node)) {
      for (let i = 0; i < node.length; i++) {
        node[i] = transform(node[i], keyName);
      }
      return node;
    }
    if (node && typeof node === 'object') {
      for (const k of Object.keys(node)) {
        node[k] = transform(node[k], k);
      }
      return node;
    }
    return node;
  };

  transform(doc, 'root');
  if (dirty) {
    fs.writeFileSync(filePath, JSON.stringify(doc), 'utf8');
    stats.filesModified++;
    if (rel.startsWith('m/')) stats.mapFilesModified++;
  }
}

console.log('=== Godot Client Asset Vietnamese Localization Summary ===');
console.log(JSON.stringify(stats, null, 2));
if (remainingSamples.length > 0) {
  console.error('REMAINING CJK/FW SAMPLES:', JSON.stringify(remainingSamples, null, 2));
  process.exit(1);
}
