'use strict';
/**
 * Reusable Official BangBang VN (`vi_VN`) Localization Dictionary & XML Loader
 *
 * Parses:
 *  1. All GNU gettext `.mo` files under `<OFFLINE_DIR>/www/rez/vi_VN/mo/*.mo`
 *     (`data_a.mo`..`data_e.mo`, `game.mo`, `LoaderText.mo`, `ui.mo` — ~28,983 official pairs)
 *  2. All 98 official Vietnamese XML files under `<OFFLINE_DIR>/www/rez/vi_VN/xml/*.xml`,
 *     indexed by logical filename (e.g. `ItemTemplate_table.xml`) via `data/fileList_unpacked.xml`
 *
 * Also provides:
 *  - `CJK_RE`: CJK Unified Ideographs (`\u3400-\u4DBF\u4E00-\u9FFF\uF900-\uFAFF`)
 *  - `FULLWIDTH_RE`: CJK Symbols/Punctuation & Halfwidth/Fullwidth Forms (`\u3000-\u303F\uFF00-\uFFEF`)
 *  - `normalizeViPunctuation(str)`: converts fullwidth CJK punctuation to clean standard Vietnamese punctuation
 *  - `translateText(str, moDict, extraMap)`: resolves exact, trimmed, unmangled (`Có -> 是`), and line-split
 *    matches against the official `.mo` dictionary + optional override table.
 */

const fs = require('fs');
const path = require('path');

const DEFAULT_OFFLINE_DIR = process.env.BANGBANG_OFFLINE_DIR || 'D:/Github/BangBang_Offline-main';

const CJK_RE = /[\u3400-\u4DBF\u4E00-\u9FFF\uF900-\uFAFF]/;
const FULLWIDTH_RE = /[\u3000-\u303F\uFF00-\uFFEF]/;

function parseMoFile(filePath) {
  const buf = fs.readFileSync(filePath);
  if (buf.length < 28) return new Map();
  const magic = buf.readUInt32LE(0);
  const le = magic === 0x950412de;
  const be = magic === 0xde120495;
  if (!le && !be) throw new Error(`Invalid GNU .mo magic in ${filePath}: 0x${magic.toString(16)}`);
  const r32 = le ? (o) => buf.readUInt32LE(o) : (o) => buf.readUInt32BE(o);
  const count = r32(8);
  const origOff = r32(12);
  const transOff = r32(16);
  const map = new Map();
  for (let i = 0; i < count; i++) {
    const oLen = r32(origOff + i * 8);
    const oPtr = r32(origOff + i * 8 + 4);
    const tLen = r32(transOff + i * 8);
    const tPtr = r32(transOff + i * 8 + 4);
    if (oLen === 0 || tLen === 0) continue;
    const key = buf.toString('utf8', oPtr, oPtr + oLen);
    const val = buf.toString('utf8', tPtr, tPtr + tLen);
    if (key && val) map.set(key, val);
  }
  return map;
}

/**
 * Load all official BangBang VN `.mo` files into a merged Map<zh, vi>
 * plus a trimmed-key fallback Map.
 */
function loadMoDict(offlineDir = DEFAULT_OFFLINE_DIR) {
  const moDir = path.join(offlineDir, 'www', 'rez', 'vi_VN', 'mo');
  const exact = new Map();
  const trimmed = new Map();
  if (!fs.existsSync(moDir)) return { exact, trimmed, files: [] };

  // Load game/ui/LoaderText after data_* so UI-specific entries stay crisp
  const files = fs.readdirSync(moDir).filter(f => f.endsWith('.mo')).sort();
  for (const f of files) {
    const m = parseMoFile(path.join(moDir, f));
    for (const [k, v] of m.entries()) {
      exact.set(k, v);
      const tk = k.trim();
      if (tk && !trimmed.has(tk)) trimmed.set(tk, v);
    }
  }
  return { exact, trimmed, files };
}

/**
 * Build a Map<logicalBasenameLower, { logical, filePath }> for all 98 official
 * Vietnamese XML files under `www/rez/vi_VN/xml/*.xml`.
 */
function loadViXmlMap(offlineDir = DEFAULT_OFFLINE_DIR) {
  const xmlDir = path.join(offlineDir, 'www', 'rez', 'vi_VN', 'xml');
  const flPath = path.join(offlineDir, 'data', 'fileList_unpacked.xml');
  const byLogical = new Map();
  if (!fs.existsSync(xmlDir) || !fs.existsSync(flPath)) return byLogical;

  const existing = new Set(fs.readdirSync(xmlDir));
  const flXml = fs.readFileSync(flPath, 'utf8');
  for (const m of flXml.matchAll(/<key>([^<]+)<\/key>\s*<value>([^<]+)<\/value>/g)) {
    const logical = m[1].replace(/\\/g, '/');
    const baseHash = path.basename(m[2].replace(/\\/g, '/'));
    if (!existing.has(baseHash)) continue;
    const baseLogical = path.basename(logical);
    const fullPath = path.join(xmlDir, baseHash);
    byLogical.set(baseLogical.toLowerCase(), { logical, name: baseLogical, filePath: fullPath });
    byLogical.set(logical.toLowerCase(), { logical, name: baseLogical, filePath: fullPath });
  }
  return byLogical;
}

const FW_PUNCT_MAP = {
  '\u3000': ' ',   // Ideographic space
  '\u3001': ', ',  // 、
  '\u3002': '. ',  // 。
  '\u3008': '<',   // 〈
  '\u3009': '>',   // 〉
  '\u300A': '«',   // 《
  '\u300B': '»',   // 》
  '\u300C': '"',   // 「
  '\u300D': '"',   // 」
  '\u300E': '"',   // 『
  '\u300F': '"',   // 』
  '\u3010': '[',   // 【
  '\u3011': ']',   // 】
  '\u3014': '[',   // 〔
  '\u3015': ']',   // 〕
  '\u3016': '[',   // 〖
  '\u3017': ']',   // 〗
  '\uFF01': '!',   // ！
  '\uFF02': '"',   // ＂
  '\uFF03': '#',   // ＃
  '\uFF04': '$',   // ＄
  '\uFF05': '%',   // ％
  '\uFF06': '&',   // ＆
  '\uFF07': "'",   // ＇
  '\uFF08': '(',   // （
  '\uFF09': ')',   // ）
  '\uFF0A': '*',   // ＊
  '\uFF0B': '+',   // ＋
  '\uFF0C': ', ',  // ，
  '\uFF0D': '-',   // －
  '\uFF0E': '.',   // ．
  '\uFF0F': '/',   // ／
  '\uFF1A': ': ',  // ：
  '\uFF1B': '; ',  // ；
  '\uFF1C': '<',   // ＜
  '\uFF1D': '=',   // ＝
  '\uFF1E': '>',   // ＞
  '\uFF1F': '?',   // ？
  '\uFF20': '@',   // ＠
  '\uFF3B': '[',   // ［
  '\uFF3C': '\\',  // ＼
  '\uFF3D': ']',   // ］
  '\uFF3E': '^',   // ＾
  '\uFF3F': '_',   // ＿
  '\uFF40': '`',   // ｀
  '\uFF5B': '{',   // ｛
  '\uFF5C': '|',   // ｜
  '\uFF5D': '}',   // ｝
  '\uFF5E': '~',   // ～
  '\uFF5F': '(',   // ｟
  '\uFF60': ')',   // ｠
  '\uFF61': '.',   // ｡
  '\uFF62': '"',   // ｢
  '\uFF63': '"',   // ｣
  '\uFF64': ', ',  // ､
  '\uFF65': '·',   // ･
};

/**
 * Normalize fullwidth CJK punctuation, fullwidth ASCII letters/digits, and
 * common broken Vietnamese spacing/markup artifacts cleanly.
 */
function normalizeViPunctuation(input) {
  if (typeof input !== 'string' || !input) return input;
  let out = '';
  for (let i = 0; i < input.length; i++) {
    const ch = input[i];
    const code = input.charCodeAt(i);
    if (FW_PUNCT_MAP[ch] !== undefined) {
      out += FW_PUNCT_MAP[ch];
    } else if (code >= 0xFF10 && code <= 0xFF19) {
      // Fullwidth digits ０-９ -> 0-9
      out += String.fromCharCode(code - 0xFEE0);
    } else if ((code >= 0xFF21 && code <= 0xFF3A) || (code >= 0xFF41 && code <= 0xFF5A)) {
      // Fullwidth ASCII letters Ａ-Ｚ, ａ-ｚ -> A-Z, a-z
      out += String.fromCharCode(code - 0xFEE0);
    } else {
      out += ch;
    }
  }
  // Clean up double spaces created by fullwidth comma/colon/period replacement
  out = out
    .replace(/([,;:])\s{2,}/g, '$1 ')
    .replace(/\.\s{2,}/g, '. ')
    .replace(/([,\.])\s+(?=[)\]'"!?.])/g, '$1')
    .replace(/:\s+(?=\d)/g, ':') // preserve ratios / times if needed, e.g. 12:00
    .replace(/\s+\./g, '.')
    .replace(/\s+,/g, ',')
    .replace(/\(\s+/g, '(')
    .replace(/\s+\)/g, ')')
    .replace(/\[\s+/g, '[')
    .replace(/\s+\]/g, ']')
    // Fix broken machine-translated #COLOR_..._KẾT THÚC# tag back to valid client tag _END#
    .replace(/_KẾT THÚC#/g, '_END#')
    // Fix glued Vietnamese rental tank bracket phrasing like `[5 cấpZoro]tank` -> `[Cấp 5 Zoro] tank`
    .replace(/\[(\d+)\s*cấp([A-ZĐÀ-Ỹ])/g, '[Cấp $1 $2')
    .replace(/(\])([A-Za-zÀ-ỹđĐ])/g, '$1 $2')
    .replace(/([A-Za-zÀ-ỹđĐ0-9])\((?=[A-ZĐÀ-Ỹ])/g, '$1 (')
    .replace(/\s+$/g, '');
  return out;
}

/**
 * Attempt to reverse naive single-word Vietnamese-into-Chinese mangling
 * (e.g. `这次的任务Có不惜一切代价` where `是` was replaced by `Có`).
 */
function unmangleZhCandidates(str) {
  const cands = [str];
  const trimmed = str.trim();
  if (trimmed !== str) cands.push(trimmed);
  if (str.includes('Có')) {
    cands.push(str.replace(/Có/g, '是'));
    cands.push(trimmed.replace(/Có/g, '是'));
    cands.push(str.replace(/Có/g, '有'));
  }
  if (str.includes('Không')) {
    cands.push(str.replace(/Không/g, '不'));
    cands.push(str.replace(/Không/g, '无'));
  }
  return [...new Set(cands)];
}

/**
 * Translate a string using official BangBang `vi_VN` `.mo` dictionary + optional overrides.
 * Always normalizes fullwidth CJK punctuation on the output.
 */
function translateText(str, moDict, extraMap = null) {
  if (typeof str !== 'string' || !str) return str;
  if (!CJK_RE.test(str)) return normalizeViPunctuation(str);

  const exact = moDict && moDict.exact ? moDict.exact : moDict;
  const trimmed = moDict && moDict.trimmed ? moDict.trimmed : null;

  const lookupOne = (s) => {
    if (extraMap && extraMap.has(s)) return extraMap.get(s);
    for (const c of unmangleZhCandidates(s)) {
      if (exact && exact.has(c)) return exact.get(c);
      if (trimmed && trimmed.has(c)) return trimmed.get(c);
    }
    return null;
  };

  const direct = lookupOne(str);
  if (direct != null) return normalizeViPunctuation(direct);

  // Try splitting on #ENTER# or newline
  if (str.includes('#ENTER#')) {
    const parts = str.split('#ENTER#');
    const translated = parts.map(p => (CJK_RE.test(p) ? (lookupOne(p) ?? p) : p));
    const joined = translated.join('#ENTER#');
    if (!CJK_RE.test(joined)) return normalizeViPunctuation(joined);
  }
  if (str.includes('\n')) {
    const parts = str.split('\n');
    const translated = parts.map(p => (CJK_RE.test(p) ? (lookupOne(p) ?? p) : p));
    const joined = translated.join('\n');
    if (!CJK_RE.test(joined)) return normalizeViPunctuation(joined);
  }

  return normalizeViPunctuation(str);
}

module.exports = {
  DEFAULT_OFFLINE_DIR,
  CJK_RE,
  FULLWIDTH_RE,
  parseMoFile,
  loadMoDict,
  loadViXmlMap,
  normalizeViPunctuation,
  unmangleZhCandidates,
  translateText,
};
