'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');
const zlib = require('zlib');
const crypto = require('crypto');
const { LOVE_RINGS, VIP_THRESHOLDS, SUPPORTED_HALO_SET, computeVipLevel, nowSec } = require('./persistence');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.webp': 'image/webp',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.mp3': 'audio/mpeg',
  '.ogg': 'audio/ogg',
  '.wav': 'audio/wav',
  '.ttf': 'font/ttf',
  '.otf': 'font/otf',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.wasm': 'application/wasm',
  '.pck': 'application/octet-stream',
  '.bin': 'application/octet-stream',
};

const GUILD_CARD_IDS = new Set([2600007, 2600006, 2600003]);
const GUILD_DONATION_ITEMS = new Set([8000001, 8000002]);
const WED_BLESS_LINES = [
  'Trăm năm hạnh phúc!',
  'Chúc hai bạn mãi bên nhau!',
  'Hạnh phúc viên mãn!',
  'Bách niên giai lão!',
];
const WED_BLESS_CAP = 200;
const WED_BLESS_GAIN = 50;
const TEA_TAGS = new Set(['tangau', 'ghep', 'amnhac', 'huongdan', 'guild', 'khac']);

// All 14 gated mini-event XML route groups -> return clean 200 visible="0" XML (zero 404 noise)
const MINI_EVENT_XML_GROUPS = [
  ['fortune_wheel', ['/fortune-wheel.xml', '/fortune-wheel-spin.xml']],
  ['mission_book', ['/mission-book.xml', '/mission-book-claim.xml', '/mission-book-buy.xml', '/mission-book-level.xml', '/mission-book-badge.xml']],
  ['dice_board', ['/dice-board.xml', '/dice-board-roll.xml', '/dice-board-claim.xml']],
  ['onet', ['/onet.xml', '/onet-start.xml', '/onet-move.xml', '/onet-end.xml']],
  ['savings_bank', ['/savings-bank.xml', '/savings-bank-deposit.xml', '/savings-bank-care.xml', '/savings-bank-claim.xml', '/savings-bank-break.xml']],
  ['pumpkin_night', ['/pumpkin-night.xml', '/pumpkin-night-buy.xml', '/pumpkin-night-claim.xml']],
  ['tri_an', ['/tri-an.xml', '/tri-an-buy.xml', '/tri-an-claim.xml', '/tri-an-offer.xml', '/tri-an-quiz.xml']],
  ['farm', ['/farm.xml', '/farm-act.xml']],
  ['noel', ['/noel.xml', '/noel-act.xml']],
  ['ctp', ['/ctp.xml', '/ctp-act.xml']],
  ['chess', ['/chess.xml', '/chess-queue.xml', '/chess-invite.xml', '/chess-ai.xml', '/chess-answer.xml', '/chess-act.xml', '/chess-move.xml', '/chess-chat.xml']],
  ['cannon', ['/cannon.xml', '/cannon-start.xml', '/cannon-shot.xml', '/cannon-end.xml']],
  ['phoenix_flight', ['/phoenix-flight.xml', '/phoenix-flight-start.xml', '/phoenix-flight-end.xml']],
  ['duck_race', ['/duck-race.xml', '/duck-race-bet.xml']],
];
const MINI_EVENT_XML_STUBS = {};
for (const [tag, routes] of MINI_EVENT_XML_GROUPS) {
  routes.forEach((route, idx) => {
    MINI_EVENT_XML_STUBS[route] =
      idx === 0
        ? `<?xml version="1.0" encoding="utf-8"?><${tag} visible="0"/>`
        : `<?xml version="1.0" encoding="utf-8"?><${tag} visible="0" ok="0" tip="Sự kiện hiện chưa mở."/>`;
  });
}

function vnTodayKey(now = nowSec()) {
  const d = new Date((now + 7 * 3600) * 1000);
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}`;
}

function vnMidnightSec(now = nowSec()) {
  const VN = 25200;
  return Math.floor((now + VN) / 86400) * 86400 - VN;
}

function formatVnHm(unixSec) {
  const d = new Date((Number(unixSec) + 7 * 3600) * 1000);
  return `${String(d.getUTCHours()).padStart(2, '0')}:${String(d.getUTCMinutes()).padStart(2, '0')}`;
}

function pushCurrencyUpdate(roomManager, accountOid) {
  if (!roomManager || !accountOid) return;
  if (typeof roomManager.sendCurrencyToAccount === 'function') {
    roomManager.sendCurrencyToAccount(accountOid);
    return;
  }
  if (typeof roomManager.getOnlineSession === 'function') {
    const sess = roomManager.getOnlineSession(accountOid);
    if (sess && typeof sess.sendCurrency === 'function') sess.sendCurrency();
  }
}

function parseImageDimensions(buf, mime) {
  if (!Buffer.isBuffer(buf) || buf.length < 10) return null;
  try {
    // PNG: 8-byte signature + IHDR chunk (w at 16..19, h at 20..23 BE)
    if (
      (mime === 'image/png' || (buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47)) &&
      buf.length >= 24 &&
      buf.toString('ascii', 12, 16) === 'IHDR'
    ) {
      const w = buf.readUInt32BE(16);
      const h = buf.readUInt32BE(20);
      if (w > 0 && h > 0 && w <= 16384 && h <= 16384) return { w, h };
    }
    // GIF: "GIF87a" / "GIF89a" (w at 6..7, h at 8..9 LE)
    if (
      (mime === 'image/gif' || buf.toString('ascii', 0, 3) === 'GIF') &&
      buf.length >= 10
    ) {
      const w = buf.readUInt16LE(6);
      const h = buf.readUInt16LE(8);
      if (w > 0 && h > 0 && w <= 16384 && h <= 16384) return { w, h };
    }
    // WebP: RIFF....WEBP + VP8 / VP8L / VP8X
    if (
      (mime === 'image/webp' || (buf.toString('ascii', 0, 4) === 'RIFF' && buf.toString('ascii', 8, 12) === 'WEBP')) &&
      buf.length >= 30
    ) {
      const chunk = buf.toString('ascii', 12, 16);
      if (chunk === 'VP8X' && buf.length >= 30) {
        const w = 1 + (buf[24] | (buf[25] << 8) | (buf[26] << 16));
        const h = 1 + (buf[27] | (buf[28] << 8) | (buf[29] << 16));
        if (w > 0 && h > 0) return { w, h };
      } else if (chunk === 'VP8L' && buf.length >= 25 && buf[20] === 0x2f) {
        const bits = buf.readUInt32LE(21);
        const w = (bits & 0x3fff) + 1;
        const h = ((bits >> 14) & 0x3fff) + 1;
        if (w > 0 && h > 0) return { w, h };
      } else if (chunk === 'VP8 ' && buf.length >= 30 && buf[23] === 0x9d && buf[24] === 0x01 && buf[25] === 0x2a) {
        const w = buf.readUInt16LE(26) & 0x3fff;
        const h = buf.readUInt16LE(28) & 0x3fff;
        if (w > 0 && h > 0) return { w, h };
      }
    }
    // JPEG: SOI (FF D8) -> scan SOF0..SOF15 markers
    if (
      (mime === 'image/jpeg' || (buf[0] === 0xff && buf[1] === 0xd8)) &&
      buf.length >= 16
    ) {
      let off = 2;
      while (off + 9 < buf.length) {
        if (buf[off] !== 0xff) {
          off++;
          continue;
        }
        while (off < buf.length && buf[off] === 0xff) off++;
        if (off >= buf.length) break;
        const marker = buf[off++];
        if (marker === 0xd9 || marker === 0xda) break; // EOI / SOS
        if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd8)) continue;
        if (off + 2 > buf.length) break;
        const segLen = buf.readUInt16BE(off);
        if (segLen < 2 || off + segLen > buf.length) break;
        const isSof =
          (marker >= 0xc0 && marker <= 0xc3) ||
          (marker >= 0xc5 && marker <= 0xc7) ||
          (marker >= 0xc9 && marker <= 0xcb) ||
          (marker >= 0xcd && marker <= 0xcf);
        if (isSof && off + 7 < buf.length) {
          const h = buf.readUInt16BE(off + 3);
          const w = buf.readUInt16BE(off + 5);
          if (w > 0 && h > 0 && w <= 16384 && h <= 16384) return { w, h };
          break;
        }
        off += segLen;
      }
    }
  } catch (_) {}
  return null;
}

function buildNameStylesXml(store) {
  const presets = [
    ['style_gold', 'Hoàng Kim', '#ffd700,#ff9800'],
    ['style_fire', 'Hỏa Long', '#ff5252,#ff9100,#ffd740'],
    ['style_ice', 'Băng Giá', '#80d8ff,#40c4ff,#00b0ff'],
    ['style_sakura', 'Anh Đào', '#ff80ab,#ff4081,#f8bbd0'],
    ['style_emerald', 'Ngọc Lục', '#69f0ae,#00e676,#00bfa5'],
    ['style_royal', 'Hoàng Gia', '#ea80fc,#b388ff,#82b1ff'],
    ['style_rainbow', 'Cầu Vồng', '#ff5252,#ffd740,#69f0ae,#40c4ff'],
  ];
  const rows = [];
  const seenIds = new Set();
  for (const [id, name, colors] of presets) {
    rows.push(`<style id="${xmlEscape(id)}" name="${xmlEscape(name)}" colors="${colors}"/>`);
    seenIds.add(id);
  }
  if (store && typeof store.getAllAccounts === 'function') {
    const accounts = store.getAllAccounts();
    const sortedElo = [...accounts].sort((a, b) => Number((b.stats && b.stats.elo) || 0) - Number((a.stats && a.stats.elo) || 0));
    const top1Oid = sortedElo[0] ? sortedElo[0].accountOid : 0;
    for (const acc of accounts) {
      if (!acc || !acc.accountOid) continue;
      let colors = '';
      if (Number(acc.gmLevel || 0) > 0) {
        colors = '#ff5252,#ffd740,#69f0ae,#40c4ff';
      } else if (acc.accountOid === top1Oid && accounts.length > 1) {
        colors = '#ffd700,#ff9800';
      } else if (typeof store.computeVipLevel === 'function' && store.computeVipLevel(acc.vipPoints) >= 10) {
        colors = '#ffe57f,#ffab40';
      }
      if (colors && !seenIds.has(String(acc.accountOid))) {
        seenIds.add(String(acc.accountOid));
        rows.push(`<style id="${acc.accountOid}" name="${xmlEscape(acc.name)}" colors="${colors}"/>`);
      }
    }
  }
  return `<?xml version="1.0" encoding="UTF-8"?><styles>${rows.join('')}</styles>`;
}
const UPLOADS_DIR = path.join(__dirname, 'data', 'uploads');
const UPLOAD_MAX_BYTES = 2 * 1024 * 1024; // 2MB strict cap
const UPLOAD_MIME_EXT = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/webp': 'webp',
  'image/gif': 'gif',
  'audio/mpeg': 'mp3',
  'audio/ogg': 'ogg',
  'audio/webm': 'webm',
};
const VALID_UPLOAD_ID_RE = /^[a-f0-9-]{8,64}$/i;
const VALID_THEME_RE = /^[a-z0-9_]{1,24}$/;

function normalizeUploadMime(rawHeader) {
  const clean = String(rawHeader || '').split(';')[0].trim().toLowerCase();
  return Object.prototype.hasOwnProperty.call(UPLOAD_MIME_EXT, clean) ? clean : null;
}

function readBoundedRawBody(req, maxBytes = UPLOAD_MAX_BYTES) {
  return new Promise((resolve) => {
    const contentLen = Number(req.headers['content-length']);
    if (Number.isFinite(contentLen) && contentLen > maxBytes) {
      if (typeof req.pause === 'function') req.pause();
      return resolve({ ok: false, tooLarge: true, buf: Buffer.alloc(0) });
    }
    const chunks = [];
    let total = 0;
    let settled = false;
    const finish = (val) => {
      if (settled) return;
      settled = true;
      resolve(val);
    };
    req.on('data', (c) => {
      if (settled) return;
      total += c.length;
      if (total > maxBytes) {
        chunks.length = 0;
        if (typeof req.pause === 'function') req.pause();
        finish({ ok: false, tooLarge: true, buf: Buffer.alloc(0) });
        return;
      }
      chunks.push(c);
    });
    req.on('end', () => finish({ ok: true, tooLarge: false, buf: Buffer.concat(chunks) }));
    req.on('error', () => finish({ ok: false, tooLarge: false, buf: Buffer.alloc(0) }));
  });
}

const MAX_STORED_UPLOADS = 400;
const MAX_TOTAL_UPLOAD_BYTES = 100 * 1024 * 1024;

function pruneStoredUploads(store) {
  if (!store || !store.forum || !store.forum.images || typeof store.forum.images !== 'object') return;
  const entries = Object.values(store.forum.images).sort((a, b) => Number(a.at || 0) - Number(b.at || 0));
  let totalBytes = entries.reduce((sum, e) => sum + Math.max(0, Number(e.size || 0)), 0);
  while (entries.length > MAX_STORED_UPLOADS || totalBytes > MAX_TOTAL_UPLOAD_BYTES) {
    const oldest = entries.shift();
    if (!oldest) break;
    totalBytes -= Math.max(0, Number(oldest.size || 0));
    delete store.forum.images[oldest.id];
    if (oldest.file) {
      try {
        const safeBase = path.basename(String(oldest.file));
        const rootResolved = path.resolve(UPLOADS_DIR);
        const fullPath = path.resolve(UPLOADS_DIR, safeBase);
        if (fullPath.startsWith(rootResolved + path.sep) && fs.existsSync(fullPath)) {
          fs.unlinkSync(fullPath);
        }
      } catch (_) {}
    }
  }
}

function saveUploadedBinary(store, rawContentType, buf, meta = {}) {
  const mime = normalizeUploadMime(rawContentType);
  if (!mime) return { ok: false, status: 415, error: 'Định dạng tệp không được hỗ trợ.' };
  if (!buf || buf.length === 0) return { ok: false, status: 400, error: 'Tệp tải lên trống.' };
  if (buf.length > UPLOAD_MAX_BYTES) return { ok: false, status: 413, error: 'Tệp vượt quá giới hạn 2MB.' };
  const ext = UPLOAD_MIME_EXT[mime];
  const id = typeof crypto.randomUUID === 'function' ? crypto.randomUUID() : crypto.randomBytes(16).toString('hex');
  const file = `${id}.${ext}`;
  try {
    fs.mkdirSync(UPLOADS_DIR, { recursive: true });
    fs.writeFileSync(path.join(UPLOADS_DIR, file), buf);
  } catch (err) {
    return { ok: false, status: 500, error: `Không lưu được tệp: ${err.message}` };
  }
  const dims = mime.startsWith('image/') ? parseImageDimensions(buf, mime) : null;
  const entry = {
    id,
    mime,
    ext,
    file,
    size: buf.length,
    kind: String(meta.kind || (mime.startsWith('audio/') ? 'voice' : 'img')),
    sec: Math.max(0, Math.min(60, Number(meta.sec) || 0)),
    w: (dims && dims.w) || Number(meta.w) || 320,
    h: (dims && dims.h) || Number(meta.h) || 240,
    ownerOid: Number(meta.ownerOid) || 0,
    at: nowSec(),
  };
  if (!store.forum.images || typeof store.forum.images !== 'object') store.forum.images = {};
  store.forum.images[id] = entry;
  pruneStoredUploads(store);
  store.scheduleSave();
  return { ok: true, status: 200, entry };
}

function serveUploadedBinary(res, store, rawId) {
  const id = String(rawId || '').trim();
  if (!VALID_UPLOAD_ID_RE.test(id)) {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Not found');
    return;
  }
  const im = store.forum && store.forum.images ? store.forum.images[id] : null;
  if (!im) {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Not found');
    return;
  }
  let buf = null;
  if (im.file) {
    const safeBase = path.basename(String(im.file));
    const rootResolved = path.resolve(UPLOADS_DIR);
    const fullPath = path.resolve(UPLOADS_DIR, safeBase);
    if (fullPath.startsWith(rootResolved + path.sep) && fs.existsSync(fullPath)) {
      buf = fs.readFileSync(fullPath);
    }
  }
  if (!buf && im.b64) {
    buf = Buffer.from(im.b64, 'base64');
  }
  if (!buf) {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Not found');
    return;
  }
  const mime = normalizeUploadMime(im.mime) || 'application/octet-stream';
  res.writeHead(200, {
    'Content-Type': mime,
    'Content-Length': buf.length,
    'Cache-Control': 'public, max-age=86400',
    'X-Content-Type-Options': 'nosniff',
    'Access-Control-Allow-Origin': '*',
  });
  res.end(buf);
}

function buildReputationXml(state) {
  const s = state || {
    score: 100,
    max: 100,
    status: 'claimable',
    tip: '',
    notice: '',
    thresholds: [60, 90],
    rewards: [[2002064, 1], [2004003, 1], [2000162, 1], [2003175, 1]],
    rules: [],
  };
  const parts = [
    `<?xml version="1.0" encoding="utf-8"?>`,
    `<reputation score="${Number(s.score)}" max="${Number(s.max || 100)}" status="${xmlEscape(s.status)}" tip="${xmlEscape(s.tip || '')}" notice="${xmlEscape(s.notice || '')}">`,
  ];
  for (const th of s.thresholds || [60, 90]) {
    parts.push(`<threshold value="${Number(th)}"/>`);
  }
  for (const [item, count] of s.rewards || []) {
    parts.push(`<reward item="${Number(item)}" count="${Math.max(1, Number(count) || 1)}"/>`);
  }
  for (const r of s.rules || []) {
    parts.push(`<rule>${xmlEscape(r)}</rule>`);
  }
  parts.push('</reputation>');
  return parts.join('');
}

function buildChatEmotesXml() {
  const basicItems = [
    ['smile', 'Cười', '101'],
    ['grin', 'Cười lớn', '102'],
    ['wink', 'Nháy mắt', '103'],
    ['cool', 'Ngầu', '104'],
    ['love', 'Thả tim', '105'],
    ['angry', 'Giận dữ', '106'],
    ['cry', 'Khóc', '107'],
    ['wow', 'Ngạc nhiên', '108'],
    ['gg', 'GGWP', '109'],
    ['boom', 'Bùng nổ', '110'],
  ];
  const itemsXml = basicItems
    .map(([id, label, code]) => `<item id="${id}" label="${xmlEscape(label)}" code="${code}" format="png"/>`)
    .join('');
  return `<?xml version="1.0" encoding="utf-8"?><emotes revision="p6:1"><pack id="basic_v1" label="Cơ Bản" owned="1" kind="emote">${itemsXml}</pack></emotes>`;
}

function buildSilentMp3Fallback() {
  // Minimal valid MPEG-1 Layer 3 128kbps 44.1kHz stereo frames (>= 417 bytes)
  const frame = Buffer.alloc(417, 0);
  frame[0] = 0xff;
  frame[1] = 0xfb;
  frame[2] = 0x90;
  frame[3] = 0x00;
  return Buffer.concat([frame, frame]);
}

function loadAudioAsset(publicDir, relCandidates) {
  for (const rel of relCandidates) {
    try {
      const full = path.join(publicDir, rel);
      if (fs.existsSync(full)) {
        const buf = fs.readFileSync(full);
        if (buf.length >= 128) return buf;
      }
    } catch (_) {}
  }
  return buildSilentMp3Fallback();
}

function safeInt(val, fallback = 0, min = -2147483648, max = 2147483647) {
  const n = Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, Math.trunc(n)));
}

function isLoopbackIp(addr) {
  const s = String(addr || '').trim().toLowerCase();
  return s === '127.0.0.1' || s === '::1' || s === '::ffff:127.0.0.1';
}

function isLocalhostRequest(req) {
  const remote = req && req.socket ? req.socket.remoteAddress : '';
  if (!isLoopbackIp(remote)) return false;
  // Reject proxy-forwarded external requests or spoofed forwarding headers
  const headers = (req && req.headers) || {};
  for (const h of ['x-forwarded-for', 'x-real-ip', 'forwarded']) {
    const val = headers[h];
    if (val != null && String(val).trim() !== '') {
      const parts = String(val).split(',').map((x) => x.trim()).filter(Boolean);
      if (parts.some((p) => !isLoopbackIp(p.replace(/^for=/i, '').replace(/^"|"$/g, '')))) {
        return false;
      }
    }
  }
  return true;
}

function buildCaptchaPngBase64() {
  const width = 100;
  const height = 36;
  const raw = Buffer.alloc((width * 3 + 1) * height);
  for (let y = 0; y < height; y++) {
    const rowStart = y * (width * 3 + 1);
    raw[rowStart] = 0;
    for (let x = 0; x < width; x++) {
      const p = rowStart + 1 + x * 3;
      const border = x < 2 || y < 2 || x >= width - 2 || y >= height - 2;
      raw[p] = border ? 120 : 228;
      raw[p + 1] = border ? 140 : 232;
      raw[p + 2] = border ? 165 : 238;
    }
  }
  const crcTable = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
    crcTable[i] = c >>> 0;
  }
  const crc32 = (buf) => {
    let c = 0xffffffff;
    for (let i = 0; i < buf.length; i++) c = crcTable[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  };
  const chunk = (type, data) => {
    const t = Buffer.from(type, 'ascii');
    const len = Buffer.alloc(4);
    len.writeUInt32BE(data.length, 0);
    const crcBuf = Buffer.alloc(4);
    crcBuf.writeUInt32BE(crc32(Buffer.concat([t, data])), 0);
    return Buffer.concat([len, t, data, crcBuf]);
  };
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = 2;
  const idat = zlib.deflateSync(raw);
  const png = Buffer.concat([sig, chunk('IHDR', ihdr), chunk('IDAT', idat), chunk('IEND', Buffer.alloc(0))]);
  return png.toString('base64');
}

const CAPTCHA_PNG_B64 = buildCaptchaPngBase64();

function getLanAddresses() {
  const nets = os.networkInterfaces();
  const list = [];
  for (const [iface, addrs] of Object.entries(nets)) {
    for (const addr of addrs || []) {
      if (addr.family === 'IPv4' && !addr.internal) {
        let priority = 5;
        if (addr.address.startsWith('192.168.')) priority = 1;
        else if (addr.address.startsWith('10.')) priority = 2;
        else if (/^172\.(1[6-9]|2\d|3[0-1])\./.test(addr.address)) priority = 3;
        else if (addr.address.startsWith('26.') || addr.address.startsWith('100.')) priority = 4;
        list.push({ iface, address: addr.address, priority });
      }
    }
  }
  list.sort((a, b) => a.priority - b.priority || a.address.localeCompare(b.address));
  return list;
}

function xmlEscape(val) {
  return String(val == null ? '' : val)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function shopGoodToXmlRow(g) {
  const attrs = {
    goods_id: g.goodsId ?? g.goods_id ?? 0,
    first_label: g.firstLabel ?? g.first_label ?? 1,
    second_label: g.secondLabel ?? g.second_label ?? 1,
    goods_type: g.goodsType ?? g.goods_type ?? 4,
    template_oid: g.templateOid ?? g.template_oid ?? 0,
    limit_level: g.limitLevel ?? g.limit_level ?? 0,
    vip_level: g.vipLevel ?? g.vip_level ?? 0,
    count_1: g.count1 ?? g.count_1 ?? 1,
    count_2: g.count2 ?? g.count_2 ?? 0,
    count_3: g.count3 ?? g.count_3 ?? 0,
    coin_type: g.coinType ?? g.coin_type ?? 2,
    coin_type2: g.coinType2 ?? g.coin_type2 ?? 0,
    price1: g.price1 ?? 100,
    price2: g.price2 ?? 0,
    price3: g.price3 ?? 0,
    price2_1: g.price2_1 ?? 0,
    price2_2: g.price2_2 ?? 0,
    price2_3: g.price2_3 ?? 0,
    agio_price1: g.agioPrice1 ?? g.agio_price1 ?? 0,
    agio_price2: g.agioPrice2 ?? g.agio_price2 ?? 0,
    agio_price3: g.agioPrice3 ?? g.agio_price3 ?? 0,
    agio_price2_1: g.agioPrice2_1 ?? g.agio_price2_1 ?? 0,
    agio_price2_2: g.agioPrice2_2 ?? g.agio_price2_2 ?? 0,
    agio_price2_3: g.agioPrice2_3 ?? g.agio_price2_3 ?? 0,
    is_agio: g.isAgio ? 1 : 0,
    is_hot: g.isHot ? 1 : 0,
    is_new: g.isNew ? 1 : 0,
    is_limit_count: g.isLimitCount ? 1 : 0,
    is_limit_time: g.isLimitTime ? 1 : 0,
    can_use_gift: g.canUseGift == null ? 1 : (g.canUseGift ? 1 : 0),
    char_limit_count: g.charLimitCount ?? 0,
    char_count: g.charCount ?? 0,
    token_itemid: g.tokenItemId ?? 0,
  };
  const parts = Object.entries(attrs).map(([k, v]) => `${k}="${xmlEscape(v)}"`);
  return `<row ${parts.join(' ')}/>`;
}

function buildShopXml(goodsList) {
  const list = goodsList || [];
  const rows = list.map(shopGoodToXmlRow).join('');
  const curTime = Math.floor(Date.now() / 1000);
  return `<?xml version="1.0" encoding="utf-8"?><query amount="${list.length}" cur_time="${curTime}">${rows}</query>`;
}

function buildActivityTemplateXml() {
  const entries = [
    { id: 8, type: 5, level: 1, isHide: 0, name: 'Boss Thế Giới', desc: 'Cùng bạn bè tiêu diệt Boss Thế Giới nhận Bạc, Xu Khóa và Rương báu!', drops: '2600004$2003170$8000009', start: 'once,2026-01-01,00:00:00', duration: 5256000, timeDesc: 'Mở cả ngày (LAN/Online)' },
    { id: 14, type: 14, level: 1, isHide: 0, name: 'Đấu Xếp Hạng', desc: 'Chế độ Đấu Xếp Hạng Ban-Pick luân phiên theo lượt, leo bậc Đồng -> Chỉ Huy!', drops: '2600004$4050011$3000005', start: 'once,2026-01-01,00:00:00', duration: 5256000, timeDesc: 'Mở cả ngày' },
    { id: 4, type: 4, level: 1, isHide: 0, name: 'Nhiệt Huyết Kích Chiến', desc: 'Tham chiến Đấu Trường PVP nhận thưởng năng động, Vé May Mắn và đá nâng cấp!', drops: '2003170$2600004$3000056', start: 'once,2026-01-01,00:00:00', duration: 5256000, timeDesc: 'Mở cả ngày' },
    { id: 1, type: 1, level: 1, isHide: 0, name: 'Đấu Team Quân Đoàn', desc: 'Lập đội Quân Đoàn chiến đấu 5v5 giành vinh dự và bảng xếp hạng tuần!', drops: '2600004$4050013$3700002', start: 'once,2026-01-01,00:00:00', duration: 5256000, timeDesc: 'Mở cả ngày' },
    { id: 2, type: 2, level: 1, isHide: 0, name: 'Giải Đấu Team', desc: 'Đăng ký Giải Đấu Team toàn máy chủ nhận danh hiệu và phần thưởng mùa giải!', drops: '2600004$3000056$8000009', start: 'once,2026-01-01,00:00:00', duration: 5256000, timeDesc: 'Mở cả ngày' },
    { id: 3, type: 3, level: 1, isHide: 0, name: 'Đấu Giải Trí (Happy FFA)', desc: 'Hỗn chiến tự do nhặt thẻ điểm, tranh hạng 1 siêu vui nhộn!', drops: '2600004$2003170$8000006', start: 'once,2026-01-01,00:00:00', duration: 5256000, timeDesc: 'Mở cả ngày' },
    { id: 28, type: 28, level: 1, isHide: 0, name: 'Sự Kiện Đặc Biệt', desc: 'Phòng sự kiện chế độ đặc biệt mở liên tục cho bạn bè cùng chiến!', drops: '2600004$4050013$3800002', start: 'once,2026-01-01,00:00:00', duration: 5256000, timeDesc: 'Mở cả ngày' },
    { id: 32, type: 32, level: 1, isHide: 0, name: 'Đấu Trường Quả Cầu Lửa', desc: 'Chiến trường sự kiện Quả Cầu Lửa dành cho các chiến xa đặc biệt!', drops: '2600004$3000055$4400001', start: 'once,2026-01-01,00:00:00', duration: 5256000, timeDesc: 'Mở cả ngày' },
    { id: 3001, type: 30, level: 1, isHide: 0, name: 'Chiến Lãnh Thổ Quân Đoàn', desc: 'Tranh đoạt lãnh thổ Quân Đoàn, tích lũy điểm xếp hạng hội và cá nhân!', drops: '2600004$3000056$3800002', start: 'once,2026-01-01,00:00:00', duration: 5256000, timeDesc: 'Mở cả ngày' },
    { id: 99040, type: 40, level: 6, isHide: 0, name: 'Lửa Trại BangBang', desc: 'Góp củi lửa trại toàn server nhận rương và vật phẩm đổi thưởng!', drops: '3205525$2600004$8000006', start: 'once,2026-01-01,00:00:00', duration: 5256000, timeDesc: 'Mở cả ngày' },
    { id: 1370, type: 137, level: 1, isHide: 0, name: 'Vòng Quay May Mắn', desc: 'Quay thưởng nhận Tank hiếm, Skin và nguyên liệu nâng cấp!', drops: '2003170$2600065$8000009', start: 'once,2026-01-01,00:00:00', duration: 5256000, timeDesc: 'Mở cả ngày' },
    { id: 45, type: 45, level: 1, isHide: 1, name: 'Ghép Nhanh PVP', desc: 'Ghép trận PVP nhanh cùng bạn bè hoặc AI Bot thông minh!', drops: '4050011$3000005', start: 'once,2026-01-01,00:00:00', duration: 5256000, timeDesc: 'Mở cả ngày' },
    { id: 1070, type: 107, level: 1, isHide: 1, name: 'Cửa Hàng Thần Bí', desc: 'Ưu đãi đặc biệt Tank và vật phẩm hiếm làm mới định kỳ!', drops: '2600004$8000009', start: 'once,2026-01-01,00:00:00', duration: 5256000, timeDesc: 'Mở cả ngày' },
  ];
  const rows = entries
    .map(
      (e) =>
        `<entry><nId>${e.id}</nId><nType>${e.type}</nType><nLevel>${e.level}</nLevel>` +
        `<szName>${xmlEscape(e.name)}</szName><szDesc>${xmlEscape(e.desc)}</szDesc>` +
        `<szDropItems>${xmlEscape(e.drops)}</szDropItems><isHide>${e.isHide ? 1 : 0}</isHide>` +
        `<szStartTime>${xmlEscape(e.start)}</szStartTime><nDuration>${e.duration}</nDuration>` +
        `<szTimeDesc>${xmlEscape(e.timeDesc)}</szTimeDesc></entry>`
    )
    .join('');
  return `<?xml version="1.0" encoding="utf-8"?><table>${rows}</table>`;
}

function buildItemConvertXml(gameData) {
  const rows = [];
  const list = gameData && typeof gameData.getItemConverts === 'function' ? gameData.getItemConverts() : [];
  for (const r of list) {
    const mats = Array.isArray(r.materials) ? r.materials : [];
    const m = (idx) => {
      const entry = mats[idx];
      if (!entry) return { itemId: 0, count: 0 };
      return Array.isArray(entry) ? { itemId: entry[0], count: entry[1] } : entry;
    };
    rows.push(
      `<entry>` +
        `<nId>${Number(r.id) || 0}</nId>` +
        `<nType>${Number(r.type) || 4}</nType>` +
        `<nItemId1>${Number(m(0).itemId) || 0}</nItemId1><iCount1>${Number(m(0).count) || 0}</iCount1>` +
        `<nItemId2>${Number(m(1).itemId) || 0}</nItemId2><iCount2>${Number(m(1).count) || 0}</iCount2>` +
        `<nItemId3>${Number(m(2).itemId) || 0}</nItemId3><iCount3>${Number(m(2).count) || 0}</iCount3>` +
        `<nItemId4>${Number(m(3).itemId) || 0}</nItemId4><iCount4>${Number(m(3).count) || 0}</iCount4>` +
        `<nItemId5>${Number(m(4).itemId) || 0}</nItemId5><iCount5>${Number(m(4).count) || 0}</iCount5>` +
        `<nCoinType>${Number(r.coinType) || 0}</nCoinType><iPrice>${Number(r.price) || 0}</iPrice>` +
        `<nNewItemId>${Number(r.newItemId) || 0}</nNewItemId><nNewItemCount>${Number(r.newItemCount) || 1}</nNewItemCount>` +
        `<nTankId>${Number(r.tankId) || 0}</nTankId><nConvertMax>${Number(r.convertMax) || 0}</nConvertMax>` +
        `<nHeft>${Number(r.heft) || 1}</nHeft><szBegin></szBegin><szEnd></szEnd>` +
        `</entry>`
    );
  }
  return `<?xml version="1.0" encoding="utf-8"?><table>${rows.join('')}</table>`;
}

function createPayloadTooLargeError(maxBytes) {
  const err = new Error(`Payload exceeds limit (${maxBytes} bytes)`);
  err.status = 413;
  err.code = 'PAYLOAD_TOO_LARGE';
  return err;
}

function readRawBody(req, maxBytes = 2 * 1024 * 1024) {
  return new Promise((resolve, reject) => {
    const contentLen = Number(req.headers['content-length']);
    if (Number.isFinite(contentLen) && contentLen > maxBytes) {
      if (typeof req.pause === 'function') req.pause();
      return reject(createPayloadTooLargeError(maxBytes));
    }
    const chunks = [];
    let total = 0;
    let settled = false;
    req.on('data', (c) => {
      if (settled) return;
      total += c.length;
      if (total > maxBytes) {
        settled = true;
        chunks.length = 0;
        if (typeof req.pause === 'function') req.pause();
        reject(createPayloadTooLargeError(maxBytes));
        return;
      }
      chunks.push(c);
    });
    req.on('end', () => {
      if (settled) return;
      settled = true;
      resolve(Buffer.concat(chunks));
    });
    req.on('error', () => {
      if (settled) return;
      settled = true;
      resolve(Buffer.alloc(0));
    });
  });
}

async function readJsonBody(req, maxBytes = 256 * 1024) {
  const buf = await readRawBody(req, maxBytes);
  try {
    return JSON.parse(buf.toString('utf8') || '{}');
  } catch (_) {
    return {};
  }
}

function isRequestHttps(req) {
  if (req && req.socket && req.socket.encrypted) return true;
  const xfp = String((req && req.headers && req.headers['x-forwarded-proto']) || '')
    .split(',')[0]
    .trim()
    .toLowerCase();
  return xfp === 'https';
}

function buildSessionCookieHeader(req, sessionCookie) {
  return `bb_session=${sessionCookie}; Path=/; HttpOnly; SameSite=Lax${isRequestHttps(req) ? '; Secure' : ''}`;
}

function applyChatFilter(text, gameData, store) {
  const raw = String(text || '');
  if (!raw) return '';
  const gd = gameData || (store && store.gameData) || null;
  if (gd && typeof gd.filterChatText === 'function') {
    try {
      return String(gd.filterChatText(raw) || raw);
    } catch (_) {}
  }
  return raw;
}

function isBlacklistedBy(ownerAcc, otherAcc) {
  if (!ownerAcc || !otherAcc) return false;
  const list = Array.isArray(ownerAcc.blacks) ? ownerAcc.blacks : [];
  if (list.length === 0) return false;
  return (
    list.includes(otherAcc.charUuid) ||
    list.includes(String(otherAcc.accountOid)) ||
    list.includes(otherAcc.accountOid)
  );
}

function getClientIpKey(req) {
  const remote = String((req && req.socket && req.socket.remoteAddress) || 'unknown');
  return remote.replace(/^::ffff:/, '');
}

function checkRateLimit(rateMap, key, limit, windowMs) {
  const now = Date.now();
  if (rateMap.size > 1000) {
    for (const [k, v] of rateMap.entries()) {
      if (!v || v.resetAt <= now) rateMap.delete(k);
    }
  }
  let rec = rateMap.get(key);
  if (!rec || rec.resetAt <= now) {
    rec = { count: 0, resetAt: now + windowMs };
    rateMap.set(key, rec);
  }
  rec.count += 1;
  if (rec.count > limit) {
    return { ok: false, retryAfterSec: Math.max(1, Math.ceil((rec.resetAt - now) / 1000)) };
  }
  return { ok: true, remaining: Math.max(0, limit - rec.count) };
}

function sendJson(res, status, obj, extraHeaders = {}) {
  const body = JSON.stringify(obj);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
    'Access-Control-Allow-Origin': '*',
    'Cache-Control': 'no-cache',
    ...extraHeaders,
  });
  res.end(body);
}

function sendXml(res, status, xml) {
  const body = String(xml || '');
  res.writeHead(status, {
    'Content-Type': 'application/xml; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
    'Access-Control-Allow-Origin': '*',
    'Cache-Control': 'no-cache',
  });
  res.end(body);
}

const VALID_VERSION_TAG_RE = /^[A-Za-z0-9._-]{1,64}$/;

function isSafeRelSegments(segments) {
  if (!Array.isArray(segments) || segments.length === 0) return false;
  for (const seg of segments) {
    if (!seg || seg === '.' || seg === '..') return false;
    if (seg.includes('\\') || seg.includes('\0') || seg.includes(':')) return false;
  }
  return true;
}

const GZIP_EXTS = new Set(['.json', '.xml', '.js', '.css', '.html', '.txt', '.svg']);
const GZIP_CACHE_MAX_ENTRIES = 128;
const GZIP_CACHE_MAX_BYTES = 16 * 1024 * 1024;
const _gzipStaticCache = new Map();
let _gzipStaticCacheBytes = 0;

function getCachedGzipBuffer(resolvedTarget, etag) {
  const key = `${resolvedTarget}|${etag}`;
  const hit = _gzipStaticCache.get(key);
  if (hit) {
    // Refresh LRU order
    _gzipStaticCache.delete(key);
    _gzipStaticCache.set(key, hit);
    return hit;
  }
  const raw = fs.readFileSync(resolvedTarget);
  const gz = zlib.gzipSync(raw, { level: 6 });
  if (gz.length >= raw.length) return null;
  while (
    _gzipStaticCache.size >= GZIP_CACHE_MAX_ENTRIES ||
    (_gzipStaticCacheBytes + gz.length > GZIP_CACHE_MAX_BYTES && _gzipStaticCache.size > 0)
  ) {
    const oldestKey = _gzipStaticCache.keys().next().value;
    const oldestBuf = _gzipStaticCache.get(oldestKey);
    _gzipStaticCache.delete(oldestKey);
    _gzipStaticCacheBytes -= oldestBuf ? oldestBuf.length : 0;
  }
  _gzipStaticCache.set(key, gz);
  _gzipStaticCacheBytes += gz.length;
  return gz;
}

function streamStaticFile(req, res, resolvedTarget, stat, cacheControl = 'public, max-age=3600') {
  const ext = path.extname(resolvedTarget).toLowerCase();
  const contentType = MIME_TYPES[ext] || 'application/octet-stream';
  const etag = `"${stat.size.toString(16)}-${Math.floor(stat.mtimeMs).toString(16)}"`;
  const compressible = GZIP_EXTS.has(ext) && stat.size >= 1024 && stat.size <= 4 * 1024 * 1024;
  const acceptsGzip = compressible && /\bgzip\b/i.test(String(req.headers['accept-encoding'] || ''));
  const baseHeaders = {
    'Content-Type': contentType,
    'Accept-Ranges': 'bytes',
    'ETag': etag,
    'Last-Modified': stat.mtime.toUTCString(),
    'Access-Control-Allow-Origin': '*',
    'Cache-Control': cacheControl,
  };
  if (compressible) {
    baseHeaders['Vary'] = 'Accept-Encoding';
  }

  if (req.headers['if-none-match'] === etag) {
    res.writeHead(304, baseHeaders);
    res.end();
    return;
  }

  if (req.method === 'HEAD') {
    res.writeHead(200, { ...baseHeaders, 'Content-Length': stat.size });
    res.end();
    return;
  }

  const rangeHeader = req.headers.range;
  if (rangeHeader && /^bytes=\d*-\d*$/.test(rangeHeader)) {
    const [startStr, endStr] = rangeHeader.replace('bytes=', '').split('-');
    let start = startStr ? parseInt(startStr, 10) : 0;
    let end = endStr ? parseInt(endStr, 10) : stat.size - 1;
    if (!startStr && endStr) {
      start = Math.max(0, stat.size - parseInt(endStr, 10));
      end = stat.size - 1;
    }
    if (isNaN(start) || isNaN(end) || start > end || start >= stat.size) {
      res.writeHead(416, { 'Content-Range': `bytes */${stat.size}` });
      res.end();
      return;
    }
    end = Math.min(end, stat.size - 1);
    res.writeHead(206, {
      ...baseHeaders,
      'Content-Range': `bytes ${start}-${end}/${stat.size}`,
      'Content-Length': end - start + 1,
    });
    fs.createReadStream(resolvedTarget, { start, end }).pipe(res);
    return;
  }

  if (acceptsGzip) {
    try {
      const gz = getCachedGzipBuffer(resolvedTarget, etag);
      if (gz) {
        res.writeHead(200, {
          ...baseHeaders,
          'Content-Encoding': 'gzip',
          'Content-Length': gz.length,
        });
        res.end(gz);
        return;
      }
    } catch (_) {}
  }

  res.writeHead(200, { ...baseHeaders, 'Content-Length': stat.size });
  fs.createReadStream(resolvedTarget).pipe(res);
}

function serveStaticFile(req, res, publicDir, pathname) {
  const rawReqPath = String((req && req.url) || pathname || '').split('?')[0];
  let decodedRaw;
  try {
    decodedRaw = decodeURIComponent(rawReqPath);
  } catch (_) {
    res.writeHead(400);
    res.end('Bad Request');
    return;
  }
  if (
    /(?:^|[/\\])\.\.(?:$|[/\\])/.test(rawReqPath) ||
    /(?:^|[/\\])\.\.(?:$|[/\\])/.test(decodedRaw) ||
    rawReqPath.includes('\\') ||
    decodedRaw.includes('\\') ||
    rawReqPath.includes('\0') ||
    decodedRaw.includes('\0')
  ) {
    res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Forbidden');
    return;
  }

  let decoded;
  try {
    decoded = decodeURIComponent(pathname);
  } catch (_) {
    res.writeHead(400);
    res.end('Bad Request');
    return;
  }
  if (decoded.includes('\0') || decoded.includes('\\')) {
    res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Forbidden');
    return;
  }

  // Reject any explicit traversal segments or Windows drive prefixes
  const rawSegments = decoded.replace(/^\/+/, '').split('/');
  if (!isSafeRelSegments(rawSegments)) {
    res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Forbidden');
    return;
  }

  const resolvedRoot = path.resolve(publicDir);

  // Intercept /godot/av/<stamp>/<relPath> and /godot/lv/<rev>/<relPath>:
  // Serve authoritative server/public/godot/a/<relPath> FIRST, falling back to
  // server/public/godot/av/<stamp>/<relPath> (preserves av-only island assets) or lv/<rev>/<relPath>.
  if (
    rawSegments[0] === 'godot' &&
    (rawSegments[1] === 'av' || rawSegments[1] === 'lv') &&
    rawSegments.length >= 4
  ) {
    const kind = rawSegments[1]; // 'av' or 'lv'
    const tag = rawSegments[2];
    const relSegments = rawSegments.slice(3);
    if (!VALID_VERSION_TAG_RE.test(tag) || !isSafeRelSegments(relSegments)) {
      res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Forbidden');
      return;
    }

    const godotRoot = path.resolve(publicDir, 'godot');
    const aRoot = path.resolve(godotRoot, 'a');
    const kindRoot = path.resolve(godotRoot, kind);
    const candA = path.resolve(aRoot, ...relSegments);
    const candOrig = path.resolve(kindRoot, tag, ...relSegments);

    if (
      !candA.startsWith(aRoot + path.sep) ||
      !candOrig.startsWith(kindRoot + path.sep)
    ) {
      res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Forbidden');
      return;
    }

    const immutableCache = 'public, max-age=31536000, immutable';
    const isChPortrait = relSegments.length === 3 && relSegments[0] === 'l' && relSegments[1] === 'ch';
    const candAvFallback = isChPortrait ? path.resolve(aRoot, 'l', 'av', relSegments[2]) : null;
    fs.stat(candA, (errA, statA) => {
      if (!errA && statA.isFile()) {
        return streamStaticFile(req, res, candA, statA, immutableCache);
      }
      fs.stat(candOrig, (errOrig, statOrig) => {
        if (!errOrig && statOrig.isFile()) {
          return streamStaticFile(req, res, candOrig, statOrig, immutableCache);
        }
        if (candAvFallback && candAvFallback.startsWith(aRoot + path.sep)) {
          return fs.stat(candAvFallback, (errAv, statAv) => {
            if (!errAv && statAv.isFile()) {
              return streamStaticFile(req, res, candAvFallback, statAv, immutableCache);
            }
            res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8', 'Access-Control-Allow-Origin': '*' });
            res.end('Not found');
          });
        }
        res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8', 'Access-Control-Allow-Origin': '*' });
        res.end('Not found');
      });
    });
    return;
  }

  const resolvedTarget = path.resolve(resolvedRoot, ...rawSegments);
  if (!resolvedTarget.startsWith(resolvedRoot + path.sep) && resolvedTarget !== resolvedRoot) {
    res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Forbidden');
    return;
  }

  const isLiveManifest = decoded === '/godot/lv/live.json';
  const cacheControl = isLiveManifest ? 'no-cache' : 'public, max-age=3600';
  const isDirectChPortrait =
    rawSegments.length === 5 &&
    rawSegments[0] === 'godot' &&
    rawSegments[1] === 'a' &&
    rawSegments[2] === 'l' &&
    rawSegments[3] === 'ch';
  const directAvFallback = isDirectChPortrait
    ? path.resolve(resolvedRoot, 'godot', 'a', 'l', 'av', rawSegments[4])
    : null;

  fs.stat(resolvedTarget, (err, stat) => {
    if (err || !stat.isFile()) {
      if (directAvFallback && directAvFallback.startsWith(resolvedRoot + path.sep)) {
        return fs.stat(directAvFallback, (errAv, statAv) => {
          if (!errAv && statAv.isFile()) {
            return streamStaticFile(req, res, directAvFallback, statAv, cacheControl);
          }
          res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8', 'Access-Control-Allow-Origin': '*' });
          res.end('Not found');
        });
      }
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8', 'Access-Control-Allow-Origin': '*' });
      res.end('Not found');
      return;
    }
    streamStaticFile(req, res, resolvedTarget, stat, cacheControl);
  });
}

function buildFallbackShopGoods(store, gt) {
  const goods = [];
  const g = store.staticCatalogs.garage || {};
  const b = store.staticCatalogs.bag || {};
  const l = store.staticCatalogs.lobbyIndex || {};
  const wantGt = Number(gt) || 1;
  let gid = 900001;
  if (wantGt === 1 || wantGt === 2) {
    for (const tid of Object.keys(l.tanks || {}).slice(0, 60)) {
      goods.push({ goodsId: gid++, goodsType: 2, templateOid: Number(tid), coinType: 2, price1: 5000, coinType2: 1, price2_1: 200, count1: 1, canUseGift: 1 });
    }
  }
  if (wantGt === 1 || wantGt === 7) {
    for (const sid of Object.keys(g.skin_items || {}).slice(0, 60)) {
      goods.push({ goodsId: gid++, goodsType: 6, templateOid: Number(sid), coinType: 1, price1: 300, coinType2: 2, price2_1: 10000, count1: 1, canUseGift: 1 });
    }
  }
  if (wantGt === 4 || wantGt === 5) {
    for (const iid of Object.keys(b.items || {}).slice(0, 50)) {
      goods.push({ goodsId: gid++, goodsType: wantGt, templateOid: Number(iid), coinType: 2, price1: 500, coinType2: 1, price2_1: 50, count1: 1, canUseGift: 1 });
    }
  }
  return goods;
}

function resolveRequestAccount(req, parsed, store, roomManager, opts = {}) {
  const byCookie = store.resolveHttpSession(req.headers.cookie);
  if (byCookie) return byCookie;
  if (opts && opts.requireAuth) return null;
  if (opts && opts.allowQueryParam) {
    const charParam =
      parsed.searchParams.get('char') ||
      parsed.searchParams.get('account_id') ||
      parsed.searchParams.get('oid') ||
      '';
    if (charParam) {
      const byParam =
        store.getAccountByUuid(charParam) ||
        (Number(charParam) > 0 ? store.getAccountById(Number(charParam)) : null) ||
        store.getAccountByName(charParam);
      if (byParam) return byParam;
    }
  }
  return null;
}

// ---- Love / Wedding Helpers ----
function handleLoveApi(pathname, req, res, parsed, store, roomManager, publicDir = '') {
  const sub = pathname.slice('/api/love/'.length);
  const isPublicPeek = sub === 'peek' && (req.method === 'GET' || req.method === 'HEAD');
  const me = resolveRequestAccount(req, parsed, store, roomManager, { requireAuth: !isPublicPeek });
  if (!isPublicPeek && !me) return sendJson(res, 401, { ok: false, error: 'Chưa đăng nhập.' });
  const myId = me ? me.accountOid : 0;
  const love = store.love;

  const findCouple = (oid) => love.couples.find((c) => c.a === oid || c.b === oid) || null;
  const partnerIdOf = (c, oid) => (c.a === oid ? c.b : c.a);

  const refundProposalRing = (prop) => {
    if (!prop || !prop.ringReserved) return;
    const fromKey = String(prop.from);
    if (!love.rings[fromKey]) love.rings[fromKey] = { '1': 0, '2': 0, '3': 0 };
    const tKey = String(prop.tier);
    love.rings[fromKey][tKey] = (Number(love.rings[fromKey][tKey]) || 0) + 1;
    prop.ringReserved = false;
  };

  const buildCoupleObj = (c, oid) => {
    if (!c) return null;
    const pid = partnerIdOf(c, oid);
    const selfAcc = store.getAccountById(oid);
    const pAcc = store.getAccountById(pid);
    const days = Math.max(1, Math.floor((nowSec() - (c.since || nowSec())) / 86400) + 1);
    return {
      id: c.id || 1,
      partnerId: pid,
      partnerName: pAcc ? pAcc.name : `Player${pid}`,
      partnerAvatar: pAcc ? pAcc.avatarId : 2801001,
      partnerLevel: pAcc ? pAcc.level : 1,
      since: c.since,
      days,
      state: c.kind || 1, // 1=dating, 2=married
      ringTier: c.ringTier || 0,
      intimacy: c.intimacy || 500,
      hallName: c.hallName || `Lễ Đường ${selfAcc ? selfAcc.name : `Player${oid}`}`,
      hallOwn: c.hallOwn || '',
    };
  };

  const buildHallObj = (wed, viewerOid) => {
    if (!wed) return {};
    const accA = store.getAccountById(wed.a);
    const accB = store.getAccountById(wed.b);
    const couple = love.couples.find((x) => x.id === wed.coupleId) || null;
    const list = love.blesses[String(wed.id)] || [];
    const role = wed.a === viewerOid || wed.b === viewerOid ? 'couple' : 'guest';
    const blessed = list.some((b) => b && Number(b.by) === viewerOid);
    const blessTotal = Math.min(WED_BLESS_CAP, list.length * WED_BLESS_GAIN);
    return {
      ...wed,
      aName: (accA ? accA.name : wed.aName) || `Player${wed.a}`,
      bName: (accB ? accB.name : wed.bName) || `Player${wed.b}`,
      ringTier: Number(wed.ringTier || (couple ? couple.ringTier : 0) || 0),
      role,
      blessed,
      blessTotal,
      blessCap: WED_BLESS_CAP,
      bless: list,
      blessings: list,
    };
  };

  if (sub === 'state') {
    const c = findCouple(myId);
    const incoming = love.invites
      .filter((iv) => iv.to === myId)
      .map((iv) => {
        const fromAcc = store.getAccountById(iv.from);
        return { id: iv.id, fromId: iv.from, fromName: fromAcc ? fromAcc.name : `Player${iv.from}`, avatar: fromAcc ? fromAcc.avatarId : 2801001, level: fromAcc ? fromAcc.level : 1, at: iv.at };
      });
    const outgoing = love.invites
      .filter((iv) => iv.from === myId)
      .map((iv) => {
        const toAcc = store.getAccountById(iv.to);
        return { id: iv.id, toId: iv.to, toName: toAcc ? toAcc.name : `Player${iv.to}`, at: iv.at };
      });
    return sendJson(res, 200, {
      ok: true,
      on: true,
      couple: buildCoupleObj(c, myId),
      incoming,
      outgoing,
      close: [],
      blockInvites: Boolean(love.blocks[String(myId)]),
      rules: { loveNeed: 0, breakupWaitDays: 0 },
    });
  }

  if (sub === 'peek') {
    const targetId = Number(parsed.searchParams.get('id') || 0);
    const c = findCouple(targetId);
    return sendJson(res, 200, { ok: true, couple: buildCoupleObj(c, targetId) });
  }

  if (sub === 'invite' && req.method === 'POST') {
    if (findCouple(myId)) return sendJson(res, 400, { ok: false, error: 'Bạn đã có Người Yêu rồi.' });
    const toId = Number(parsed.searchParams.get('to') || 0);
    const toName = String(parsed.searchParams.get('name') || '').trim();
    const target = toId ? store.getAccountById(toId) : store.getAccountByName(toName);
    if (!target) return sendJson(res, 404, { ok: false, error: 'Không tìm thấy người chơi.' });
    if (target.accountOid === myId) return sendJson(res, 400, { ok: false, error: 'Không thể tự tỏ tình với mình.' });
    if (isBlacklistedBy(target, me)) return sendJson(res, 403, { ok: false, error: 'Đối phương đã chặn bạn.' });
    if (isBlacklistedBy(me, target)) return sendJson(res, 400, { ok: false, error: 'Người này đang nằm trong sổ đen của bạn.' });
    if (findCouple(target.accountOid)) return sendJson(res, 400, { ok: false, error: 'Người này đã có đôi rồi.' });
    if (love.blocks[String(target.accountOid)]) return sendJson(res, 400, { ok: false, error: 'Người này đang chặn lời tỏ tình.' });
    if (!love.invites.some((iv) => iv.from === myId && iv.to === target.accountOid)) {
      love.invites.push({ id: store.nextLoveReqId++, from: myId, to: target.accountOid, at: nowSec() });
      store.scheduleSave();
    }
    return sendJson(res, 200, { ok: true });
  }

  if (sub === 'accept' && req.method === 'POST') {
    const reqId = Number(parsed.searchParams.get('id') || 0);
    const idx = love.invites.findIndex((iv) => iv.id === reqId && iv.to === myId);
    if (idx < 0) return sendJson(res, 404, { ok: false, error: 'Lời tỏ tình không còn tồn tại.' });
    const iv = love.invites.splice(idx, 1)[0];
    if (findCouple(myId) || findCouple(iv.from)) {
      return sendJson(res, 400, { ok: false, error: 'Một trong hai người đã có đôi.' });
    }
    const partner = store.getAccountById(iv.from);
    if (partner && (isBlacklistedBy(partner, me) || isBlacklistedBy(me, partner))) {
      return sendJson(res, 403, { ok: false, error: 'Không thể kết đôi với người trong danh sách chặn.' });
    }
    love.couples.push({
      id: store.nextLoveReqId++,
      a: iv.from,
      b: myId,
      since: nowSec(),
      kind: 1,
      ringTier: 0,
      intimacy: 200,
      hallName: '',
      hallOwn: '',
    });
    love.invites = love.invites.filter((x) => x.from !== myId && x.to !== myId && x.from !== iv.from && x.to !== iv.from);
    store.scheduleSave();
    return sendJson(res, 200, { ok: true, partnerName: partner ? partner.name : '' });
  }

  if (sub === 'reject' && req.method === 'POST') {
    const reqId = Number(parsed.searchParams.get('id') || 0);
    love.invites = love.invites.filter((iv) => !(iv.id === reqId && iv.to === myId));
    store.scheduleSave();
    return sendJson(res, 200, { ok: true });
  }

  if (sub === 'cancel' && req.method === 'POST') {
    const reqId = Number(parsed.searchParams.get('id') || 0);
    love.invites = love.invites.filter((iv) => !(iv.id === reqId && iv.from === myId));
    store.scheduleSave();
    return sendJson(res, 200, { ok: true });
  }

  if (sub === 'breakup' && req.method === 'POST') {
    const removedWeds = love.weddings.filter((w) => w.a === myId || w.b === myId);
    love.weddings = love.weddings.filter((w) => w.a !== myId && w.b !== myId);
    for (const rw of removedWeds) {
      delete love.blesses[String(rw.id)];
    }
    for (const p of love.proposals) {
      if (p.from === myId || p.to === myId) refundProposalRing(p);
    }
    love.couples = love.couples.filter((c) => c.a !== myId && c.b !== myId);
    love.proposals = love.proposals.filter((p) => p.from !== myId && p.to !== myId);
    store.scheduleSave();
    return sendJson(res, 200, { ok: true });
  }

  if (sub === 'block' && req.method === 'POST') {
    const on = parsed.searchParams.get('on') === '1';
    love.blocks[String(myId)] = on;
    store.scheduleSave();
    return sendJson(res, 200, { ok: true, blockInvites: on });
  }

  // ---- Wedding sub-routes (/api/love/wed/*) ----
  if (sub.startsWith('wed/')) {
    const wsub = sub.slice('wed/'.length);
    const bag = love.rings[String(myId)] || { '1': 0, '2': 0, '3': 0 };
    love.rings[String(myId)] = bag;
    const c = findCouple(myId);

    if (wsub === 'state') {
      const pIn = love.proposals.filter((p) => p.to === myId).map((p) => {
        const f = store.getAccountById(p.from);
        return { id: p.id, fromId: p.from, fromName: f ? f.name : '', tier: p.tier, at: p.at };
      });
      const pOut = love.proposals.filter((p) => p.from === myId).map((p) => {
        const t = store.getAccountById(p.to);
        return { id: p.id, toId: p.to, toName: t ? t.name : '', tier: p.tier, at: p.at };
      });
      const myWed = c ? love.weddings.find((w) => w.coupleId === c.id) || null : null;
      return sendJson(res, 200, {
        ok: true,
        on: true,
        rings: LOVE_RINGS,
        bag,
        couple: buildCoupleObj(c, myId),
        proposeIn: pIn,
        proposeOut: pOut,
        wedding: myWed,
        invites: love.weddings.filter((w) => (w.guests || []).includes(myId)),
        bless: WED_BLESS_LINES,
        rules: { loveNeed: 0, guestMax: 30, blessCap: WED_BLESS_CAP, blessPoints: WED_BLESS_GAIN, bookDaysAhead: 7 },
      });
    }
    if (wsub === 'ring/buy' && req.method === 'POST') {
      const tier = Number(parsed.searchParams.get('tier') || 1);
      const ring = LOVE_RINGS.find((r) => r.tier === tier);
      if (!ring) return sendJson(res, 400, { ok: false, error: 'Nhẫn không hợp lệ.' });
      const coinType = ring.currency === 'cashgold' ? 1 : ring.currency === 'cash' ? 3 : 2;
      const paid = store.spendCoins(me, [{ m_coinType: coinType, m_value: ring.price }]);
      if (!paid.ok) return sendJson(res, 400, { ok: false, error: `Không đủ ${ring.curName}.` });
      bag[String(tier)] = (Number(bag[String(tier)]) || 0) + 1;
      store.scheduleSave();
      pushCurrencyUpdate(roomManager, me.accountOid);
      return sendJson(res, 200, { ok: true, tier, name: ring.name });
    }
    if (wsub === 'ring/upgrade' && req.method === 'POST') {
      const tier = Math.floor(Number(parsed.searchParams.get('tier') || 0));
      const ring = LOVE_RINGS.find((r) => r.tier === tier);
      if (!ring) return sendJson(res, 400, { ok: false, error: 'Nhẫn không hợp lệ.' });
      if (!c || c.kind !== 2) return sendJson(res, 400, { ok: false, error: 'Cần kết hôn trước khi nâng nhẫn.' });
      if (tier <= (c.ringTier || 0)) return sendJson(res, 400, { ok: false, error: 'Bậc nhẫn phải cao hơn hiện tại.' });
      if ((Number(bag[String(tier)]) || 0) <= 0) {
        return sendJson(res, 400, { ok: false, error: 'Bạn chưa có nhẫn bậc này để nâng cấp.' });
      }
      bag[String(tier)] -= 1;
      c.ringTier = tier;
      store.scheduleSave();
      return sendJson(res, 200, { ok: true, ringTier: c.ringTier });
    }
    if (wsub === 'propose' && req.method === 'POST') {
      const tier = Math.floor(Number(parsed.searchParams.get('tier') || 1));
      const ring = LOVE_RINGS.find((r) => r.tier === tier);
      if (!ring) return sendJson(res, 400, { ok: false, error: 'Nhẫn không hợp lệ.' });
      if (!c) return sendJson(res, 400, { ok: false, error: 'Cần có Người Yêu trước khi cầu hôn.' });
      if (c.kind === 2) return sendJson(res, 400, { ok: false, error: 'Hai bạn đã kết hôn rồi.' });
      if ((Number(bag[String(tier)]) || 0) <= 0) return sendJson(res, 400, { ok: false, error: 'Bạn chưa có nhẫn bậc này.' });
      const pid = partnerIdOf(c, myId);
      const dupPending = love.proposals.some((p) => (p.from === myId && p.to === pid) || (p.from === pid && p.to === myId));
      if (dupPending) return sendJson(res, 400, { ok: false, error: 'Đã có lời cầu hôn đang chờ phản hồi.' });
      // Reserve ring immediately so proposer cannot spend/reuse it before partner answers
      bag[String(tier)] = Number(bag[String(tier)]) - 1;
      love.proposals.push({ id: store.nextLoveReqId++, from: myId, to: pid, tier, ringReserved: true, at: nowSec() });
      store.scheduleSave();
      return sendJson(res, 200, { ok: true });
    }
    if (wsub === 'answer' && req.method === 'POST') {
      const id = Number(parsed.searchParams.get('id') || 0);
      const yes = parsed.searchParams.get('yes') === '1';
      const idx = love.proposals.findIndex((p) => p.id === id && p.to === myId);
      if (idx < 0) return sendJson(res, 404, { ok: false, error: 'Lời cầu hôn không tồn tại.' });
      const prop = love.proposals.splice(idx, 1)[0];
      if (yes) {
        if (!c || (c.a !== prop.from && c.b !== prop.from)) {
          refundProposalRing(prop);
          store.scheduleSave();
          return sendJson(res, 400, { ok: false, error: 'Hai bạn hiện không còn là Người Yêu.' });
        }
        if (c.kind === 2) {
          refundProposalRing(prop);
          store.scheduleSave();
          return sendJson(res, 400, { ok: false, error: 'Hai bạn đã kết hôn rồi.' });
        }
        if (!prop.ringReserved) {
          const fromBag = love.rings[String(prop.from)];
          if (!fromBag || Number(fromBag[String(prop.tier)] || 0) <= 0) {
            store.scheduleSave();
            return sendJson(res, 400, { ok: false, error: 'Đối phương không còn đủ nhẫn để hoàn tất kết hôn.' });
          }
          fromBag[String(prop.tier)] = Number(fromBag[String(prop.tier)]) - 1;
        }
        c.kind = 2;
        c.ringTier = prop.tier;
        store.scheduleSave();
        const partner = store.getAccountById(prop.from);
        return sendJson(res, 200, { ok: true, married: true, partnerName: partner ? partner.name : '' });
      }
      refundProposalRing(prop);
      store.scheduleSave();
      return sendJson(res, 200, { ok: true, married: false });
    }
    if (wsub === 'withdraw' && req.method === 'POST') {
      const id = Number(parsed.searchParams.get('id') || 0);
      const removed = love.proposals.filter((p) => p.id === id && p.from === myId);
      for (const p of removed) refundProposalRing(p);
      love.proposals = love.proposals.filter((p) => !(p.id === id && p.from === myId));
      store.scheduleSave();
      return sendJson(res, 200, { ok: true });
    }
    if (wsub === 'slots') {
      const day = safeInt(parsed.searchParams.get('day'), 0, 0, 7);
      const now = nowSec();
      const dayStart = vnMidnightSec(now) + day * 86400;
      const bookedAt = new Set(love.weddings.map((w) => Number(w.at || 0)));
      const slotHours = [9, 11, 13, 15, 17, 19, 20, 21, 22];
      const slots = slotHours.map((hr) => {
        const at = dayStart + hr * 3600;
        const past = at <= now - 1800;
        return {
          at,
          time: formatVnHm(at),
          free: !past && !bookedAt.has(at),
        };
      });
      return sendJson(res, 200, { ok: true, day, slots });
    }
    if (wsub === 'book' && req.method === 'POST') {
      if (!c || c.kind !== 2) return sendJson(res, 400, { ok: false, error: 'Cần kết hôn trước khi đặt Lễ đường.' });
      const existingWed = love.weddings.find((w) => w.coupleId === c.id);
      if (existingWed) return sendJson(res, 400, { ok: false, error: 'Hai bạn đã có lịch Lễ đường đang hoạt động.' });
      const now = nowSec();
      const rawAt = parsed.searchParams.get('at');
      const at = rawAt != null && rawAt !== '' ? Math.floor(Number(rawAt)) : now + 3600;
      const maxAt = vnMidnightSec(now) + 8 * 86400;
      if (!Number.isFinite(at) || at <= now - 1800 || at > maxAt) {
        return sendJson(res, 400, { ok: false, error: 'Khung giờ đặt Lễ đường không hợp lệ (chỉ đặt trong 7 ngày tới).' });
      }
      if (love.weddings.some((w) => Number(w.at) === at)) {
        return sendJson(res, 400, { ok: false, error: 'Khung giờ này đã được đặt trước.' });
      }
      const guests = String(parsed.searchParams.get('guests') || '').split(',').map(Number).filter((n) => Number.isFinite(n) && n > 0).slice(0, 30);
      const wid = store.nextWeddingId++;
      const accA = store.getAccountById(c.a);
      const accB = store.getAccountById(c.b);
      const wed = {
        id: wid,
        coupleId: c.id,
        a: c.a,
        b: c.b,
        aName: accA ? accA.name : `Player${c.a}`,
        bName: accB ? accB.name : `Player${c.b}`,
        ringTier: c.ringTier || 1,
        at,
        guests,
        hallName: c.hallName || `Lễ Đường #${wid}`,
      };
      love.weddings.push(wed);
      store.scheduleSave();
      return sendJson(res, 200, { ok: true, id: wid });
    }
    if (wsub === 'guests' && req.method === 'POST') {
      const wid = Number(parsed.searchParams.get('id') || 0);
      const guests = String(parsed.searchParams.get('guests') || '').split(',').map(Number).filter((n) => Number.isFinite(n) && n > 0).slice(0, 30);
      const wed = love.weddings.find((w) => w.id === wid);
      if (!wed) return sendJson(res, 404, { ok: false, error: 'Lễ cưới không tồn tại.' });
      if (wed.a !== myId && wed.b !== myId) return sendJson(res, 403, { ok: false, error: 'Không có quyền sửa khách mời.' });
      wed.guests = guests;
      store.scheduleSave();
      return sendJson(res, 200, { ok: true, guests: guests.length });
    }
    if (wsub === 'unbook' && req.method === 'POST') {
      const wid = Number(parsed.searchParams.get('id') || 0);
      const wed = love.weddings.find((w) => w.id === wid);
      if (!wed) return sendJson(res, 404, { ok: false, error: 'Lễ cưới không tồn tại.' });
      if (wed.a !== myId && wed.b !== myId) return sendJson(res, 403, { ok: false, error: 'Không có quyền hủy lễ cưới.' });
      love.weddings = love.weddings.filter((w) => w.id !== wid);
      delete love.blesses[String(wid)];
      store.scheduleSave();
      return sendJson(res, 200, { ok: true });
    }
    if (wsub === 'hall' || wsub === 'join') {
      const wid = Math.floor(Number(parsed.searchParams.get('id') || 0));
      if (!Number.isFinite(wid) || wid <= 0) {
        return sendJson(res, 404, { ok: false, error: 'Lễ cưới không tồn tại.' });
      }
      const wed = love.weddings.find((w) => w.id === wid);
      if (!wed) {
        return sendJson(res, 404, { ok: false, error: 'Lễ cưới không tồn tại hoặc đã kết thúc.' });
      }
      const hall = buildHallObj(wed, myId);
      return sendJson(res, 200, { ok: true, ...hall });
    }
    if (wsub === 'bless' && req.method === 'POST') {
      const wid = Number(parsed.searchParams.get('id') || 0);
      const wed = love.weddings.find((w) => w.id === wid);
      if (!wed) return sendJson(res, 404, { ok: false, error: 'Lễ cưới không tồn tại.' });
      const key = String(wid);
      if (!Array.isArray(love.blesses[key])) love.blesses[key] = [];
      if (love.blesses[key].some((b) => b && Number(b.by) === myId)) {
        return sendJson(res, 400, { ok: false, error: 'Bạn đã chúc phúc lễ cưới này rồi.' });
      }
      const kIdx = safeInt(parsed.searchParams.get('k'), 0, 0, WED_BLESS_LINES.length - 1);
      const text = WED_BLESS_LINES[kIdx] || WED_BLESS_LINES[0];
      const prevTotal = love.blesses[key].length * WED_BLESS_GAIN;
      const gain = Math.max(0, Math.min(WED_BLESS_GAIN, WED_BLESS_CAP - prevTotal));
      const couple = love.couples.find((x) => x.id === wed.coupleId);
      if (couple && gain > 0) couple.intimacy = (couple.intimacy || 0) + gain;
      love.blesses[key].push({ by: myId, name: me.name, text, at: nowSec() });
      store.scheduleSave();
      const hall = buildHallObj(wed, myId);
      return sendJson(res, 200, {
        ok: true,
        gain,
        blessed: true,
        bless: love.blesses[key],
        blessings: love.blesses[key],
        hall,
      });
    }
    if (wsub === 'theme') {
      const cuoiExists = publicDir
        ? fs.existsSync(path.join(publicDir, 'godot', 'a', 'l', 'island', 'cuoi', 'd_sea.webp'))
        : false;
      return sendJson(res, 200, { ok: true, theme: c && c.kind === 2 && cuoiExists ? 'cuoi' : '' });
    }
    if (wsub === 'name' && req.method === 'POST') {
      const name = String(parsed.searchParams.get('name') || '').trim().slice(0, 30);
      if (c) {
        c.hallOwn = name;
        c.hallName = name || `Lễ Đường ${me.name}`;
        store.scheduleSave();
      }
      return sendJson(res, 200, { ok: true, name, hallName: c ? c.hallName : name });
    }
  }

  return sendJson(res, 200, { ok: true, on: true });
}

// ---- Forum API Helpers (/api/forum/*) ----
async function handleForumApi(pathname, req, res, parsed, store, roomManager, gameData = null) {
  const sub = pathname.slice('/api/forum/'.length);
  const isPrivateRead = sub === 'bell' || sub === 'notices';
  const requireAuth = isPrivateRead || (req.method !== 'GET' && req.method !== 'HEAD');
  const me = resolveRequestAccount(req, parsed, store, roomManager, { requireAuth });
  if (requireAuth && !me) return sendJson(res, 401, { ok: false, error: 'Chưa đăng nhập.' });
  const myId = me ? me.accountOid : 0;
  const forum = store.forum;
  const MAX_FORUM_POSTS = 500;
  const MAX_FORUM_NOTICES = 100;
  const MAX_FORUM_REPORTS = 200;

  const myFollows = new Set(myId > 0 ? forum.follows[String(myId)] || [] : []);
  const isHiddenByBlacklist = (otherOid) => {
    if (!me || !otherOid || otherOid === myId) return false;
    const otherAcc = store.getAccountById(otherOid);
    if (!otherAcc) return false;
    return isBlacklistedBy(me, otherAcc) || isBlacklistedBy(otherAcc, me);
  };
  const cleanupUnreferencedImage = (imgId, expectedOwnerOid) => {
    if (!imgId || !forum.images || !forum.images[imgId]) return;
    const im = forum.images[imgId];
    if (expectedOwnerOid && Number(im.ownerOid || 0) !== Number(expectedOwnerOid)) return;
    const usedInPosts = forum.posts.some((p) => Array.isArray(p.images) && p.images.some((x) => x && x.id === imgId));
    if (usedInPosts) return;
    const albums = forum.chatAlbums && typeof forum.chatAlbums === 'object' ? Object.values(forum.chatAlbums) : [];
    const usedInAlbum = albums.some(
      (arr) => Array.isArray(arr) && arr.some((x) => (typeof x === 'string' ? x : x && x.id) === imgId)
    );
    if (usedInAlbum) return;
    delete forum.images[imgId];
    if (im.file) {
      try {
        const safeBase = path.basename(String(im.file));
        const rootResolved = path.resolve(UPLOADS_DIR);
        const fullPath = path.resolve(UPLOADS_DIR, safeBase);
        if (fullPath.startsWith(rootResolved + path.sep) && fs.existsSync(fullPath)) {
          fs.unlinkSync(fullPath);
        }
      } catch (_) {}
    }
  };
  const removePostNotices = (postId) => {
    if (!forum.notices || typeof forum.notices !== 'object') return;
    for (const nk of Object.keys(forum.notices)) {
      if (Array.isArray(forum.notices[nk])) {
        forum.notices[nk] = forum.notices[nk].filter((n) => Number(n && n.post) !== Number(postId));
      }
    }
  };

  const formatPost = (p) => {
    const author = store.getAccountById(p.by);
    const likesArr = Array.isArray(p.likedBy) ? p.likedBy : [];
    const commentsArr = (forum.comments[String(p.id)] || []).filter((c) => !isHiddenByBlacklist(c.by));
    return {
      id: p.id,
      by: p.by,
      name: author ? author.name : p.name || `Player${p.by}`,
      avatar: author ? author.avatarId : 2801001,
      level: author ? author.level : 1,
      text: p.text,
      images: p.images || [],
      likes: likesArr.length,
      comments: commentsArr.length,
      liked: myId > 0 && likesArr.includes(myId),
      followed: myId > 0 && myFollows.has(p.by),
      at: p.at,
    };
  };

  if (sub === 'feed') {
    const tab = parsed.searchParams.get('tab') || 'new';
    const tag = String(parsed.searchParams.get('tag') || '').toLowerCase();
    const userId = Number(parsed.searchParams.get('user') || 0);
    const before = Number(parsed.searchParams.get('before') || 0);
    const page = Math.max(0, Number(parsed.searchParams.get('page') || 0));

    let list = forum.posts.filter((p) => !isHiddenByBlacklist(p.by));
    if (tab === 'follow') list = myId > 0 ? list.filter((p) => myFollows.has(p.by)) : [];
    else if (tab === 'tag' && tag) list = list.filter((p) => String(p.text || '').toLowerCase().includes(`#${tag}`));
    else if (tab === 'user' && userId > 0) list = list.filter((p) => p.by === userId);

    let hasMore = false;
    if (tab === 'hot') {
      list.sort((a, b) => (b.likedBy ? b.likedBy.length : 0) - (a.likedBy ? a.likedBy.length : 0) || b.id - a.id);
      const offset = page * 20;
      hasMore = list.length > offset + 20;
      list = list.slice(offset, offset + 20);
    } else {
      list.sort((a, b) => b.id - a.id);
      if (before > 0) list = list.filter((p) => p.id < before);
      hasMore = list.length > 20;
      list = list.slice(0, 20);
    }

    const resp = { ok: true, items: list.map(formatPost), more: hasMore };
    if (tab === 'user' && userId > 0) {
      const target = store.getAccountById(userId);
      if (target) {
        let followers = 0;
        for (const arr of Object.values(forum.follows)) {
          if (Array.isArray(arr) && arr.includes(userId)) followers++;
        }
        resp.profile = {
          id: target.accountOid,
          name: target.name,
          avatar: target.avatarId,
          level: target.level,
          posts: forum.posts.filter((p) => p.by === userId).length,
          followers,
          following: (forum.follows[String(userId)] || []).length,
          followed: myId > 0 && myFollows.has(userId),
        };
      }
    }
    return sendJson(res, 200, resp);
  }

  if (sub === 'post') {
    const id = Number(parsed.searchParams.get('id') || 0);
    const post = forum.posts.find((p) => p.id === id);
    if (!post) return sendJson(res, 410, { ok: false, error: 'Bài viết đã bị xoá.' });
    if (isHiddenByBlacklist(post.by)) return sendJson(res, 403, { ok: false, error: 'Không thể xem bài viết này.' });
    const comments = (forum.comments[String(id)] || [])
      .filter((c) => !isHiddenByBlacklist(c.by))
      .map((c) => {
        const a = store.getAccountById(c.by);
        return { id: c.id, by: c.by, name: a ? a.name : c.name, avatar: a ? a.avatarId : 2801001, level: a ? a.level : 1, text: c.text, at: c.at };
      });
    return sendJson(res, 200, { ok: true, post: formatPost(post), comments });
  }

  if (sub === 'create' && req.method === 'POST') {
    if (!me) return sendJson(res, 401, { ok: false, error: 'Chưa đăng nhập.' });
    const body = await readJsonBody(req);
    const rawText = String(body.text || '').trim().slice(0, 500);
    const text = applyChatFilter(rawText, gameData, store).trim().slice(0, 500);
    const imgIds = Array.isArray(body.images) ? body.images.slice(0, 4) : [];
    const images = [];
    for (const rawId of imgIds) {
      const im = forum.images && forum.images[String(rawId)];
      if (!im) continue;
      if (Number(im.ownerOid || 0) !== myId && Number(me.gmLevel || 0) <= 0) {
        return sendJson(res, 403, { ok: false, error: 'Không thể đính kèm ảnh của người chơi khác.' });
      }
      images.push({ id: im.id, w: im.w || 320, h: im.h || 240 });
    }
    if (!text && images.length === 0) return sendJson(res, 400, { ok: false, error: 'Nội dung không được để trống.' });
    const post = { id: store.nextForumPostId++, by: myId, name: me.name, text, images, likedBy: [], at: nowSec() };
    forum.posts.unshift(post);
    while (forum.posts.length > MAX_FORUM_POSTS) {
      const dropped = forum.posts.pop();
      if (dropped) {
        delete forum.comments[String(dropped.id)];
        removePostNotices(dropped.id);
        for (const im of dropped.images || []) cleanupUnreferencedImage(im.id, dropped.by);
      }
    }
    store.scheduleSave();
    return sendJson(res, 200, { ok: true, post: formatPost(post), comments: [] });
  }

  if (sub === 'like' && req.method === 'POST') {
    if (!me) return sendJson(res, 401, { ok: false, error: 'Chưa đăng nhập.' });
    const id = Number(parsed.searchParams.get('id') || 0);
    const on = parsed.searchParams.get('on') === '1';
    const post = forum.posts.find((p) => p.id === id);
    if (!post) return sendJson(res, 410, { ok: false, error: 'Bài viết không tồn tại.' });
    if (isHiddenByBlacklist(post.by)) return sendJson(res, 403, { ok: false, error: 'Không thể tương tác với bài viết này.' });
    if (!Array.isArray(post.likedBy)) post.likedBy = [];
    if (on && !post.likedBy.includes(myId)) {
      post.likedBy.push(myId);
      if (post.by !== myId) {
        const nk = String(post.by);
        if (!forum.notices[nk]) forum.notices[nk] = [];
        forum.notices[nk].unshift({ id: store.nextForumNoticeId++, kind: 'like', by: myId, name: me.name, post: id, excerpt: post.text.slice(0, 40), at: nowSec(), seen: false });
        if (forum.notices[nk].length > MAX_FORUM_NOTICES) forum.notices[nk].length = MAX_FORUM_NOTICES;
      }
    } else if (!on) {
      post.likedBy = post.likedBy.filter((x) => x !== myId);
    }
    store.scheduleSave();
    return sendJson(res, 200, { ok: true, likes: post.likedBy.length, liked: post.likedBy.includes(myId) });
  }

  if (sub === 'comment' && req.method === 'POST') {
    if (!me) return sendJson(res, 401, { ok: false, error: 'Chưa đăng nhập.' });
    const id = Number(parsed.searchParams.get('id') || 0);
    const post = forum.posts.find((p) => p.id === id);
    if (!post) return sendJson(res, 410, { ok: false, error: 'Bài viết không tồn tại.' });
    if (isHiddenByBlacklist(post.by)) return sendJson(res, 403, { ok: false, error: 'Không thể bình luận bài viết này.' });
    const body = await readJsonBody(req);
    const rawText = String(body.text || '').trim().slice(0, 200);
    const text = applyChatFilter(rawText, gameData, store).trim().slice(0, 200);
    if (!text) return sendJson(res, 400, { ok: false, error: 'Bình luận trống.' });
    if (!forum.comments[String(id)]) forum.comments[String(id)] = [];
    const c = { id: store.nextForumCommentId++, by: myId, name: me.name, text, at: nowSec() };
    forum.comments[String(id)].push(c);
    if (forum.comments[String(id)].length > 200) {
      forum.comments[String(id)] = forum.comments[String(id)].slice(-200);
    }
    if (post.by !== myId) {
      const nk = String(post.by);
      if (!forum.notices[nk]) forum.notices[nk] = [];
      forum.notices[nk].unshift({ id: store.nextForumNoticeId++, kind: 'comment', by: myId, name: me.name, post: id, excerpt: text.slice(0, 40), at: nowSec(), seen: false });
      if (forum.notices[nk].length > MAX_FORUM_NOTICES) forum.notices[nk].length = MAX_FORUM_NOTICES;
    }
    store.scheduleSave();
    return sendJson(res, 200, { ok: true, id: c.id });
  }

  if (sub === 'uncomment' && req.method === 'POST') {
    if (!me) return sendJson(res, 401, { ok: false, error: 'Chưa đăng nhập.' });
    const cid = Number(parsed.searchParams.get('id') || 0);
    const isGm = Number(me.gmLevel || 0) > 0;
    for (const key of Object.keys(forum.comments)) {
      const post = forum.posts.find((p) => String(p.id) === key);
      const isPostOwner = Boolean(post && post.by === myId);
      forum.comments[key] = (forum.comments[key] || []).filter(
        (c) => !(c.id === cid && (c.by === myId || isPostOwner || isGm))
      );
    }
    store.scheduleSave();
    return sendJson(res, 200, { ok: true });
  }

  if (sub === 'follow' && req.method === 'POST') {
    if (!me) return sendJson(res, 401, { ok: false, error: 'Chưa đăng nhập.' });
    const targetId = Math.floor(Number(parsed.searchParams.get('id') || 0));
    const on = parsed.searchParams.get('on') === '1';
    if (!Number.isFinite(targetId) || targetId <= 0) {
      return sendJson(res, 400, { ok: false, error: 'Tài khoản mục tiêu không hợp lệ.' });
    }
    if (targetId === myId) {
      return sendJson(res, 400, { ok: false, error: 'Không thể tự theo dõi chính mình.' });
    }
    if (on && !store.getAccountById(targetId)) {
      return sendJson(res, 404, { ok: false, error: 'Không tìm thấy người chơi.' });
    }
    const arr = Array.isArray(forum.follows[String(myId)]) ? forum.follows[String(myId)].slice() : [];
    if (on && !arr.includes(targetId)) arr.push(targetId);
    forum.follows[String(myId)] = on ? arr : arr.filter((x) => x !== targetId);
    store.scheduleSave();
    return sendJson(res, 200, { ok: true, followed: on });
  }

  if (sub === 'delete' && req.method === 'POST') {
    if (!me) return sendJson(res, 401, { ok: false, error: 'Chưa đăng nhập.' });
    const id = Number(parsed.searchParams.get('id') || 0);
    const post = forum.posts.find((p) => p.id === id);
    if (!post) return sendJson(res, 404, { ok: false, error: 'Bài viết không tồn tại.' });
    if (post.by !== myId && Number(me.gmLevel || 0) <= 0) {
      return sendJson(res, 403, { ok: false, error: 'Không có quyền xóa bài viết này.' });
    }
    const postImages = Array.isArray(post.images) ? post.images.slice() : [];
    forum.posts = forum.posts.filter((p) => p.id !== id);
    delete forum.comments[String(id)];
    removePostNotices(id);
    for (const im of postImages) cleanupUnreferencedImage(im.id, post.by);
    store.scheduleSave();
    return sendJson(res, 200, { ok: true });
  }

  if (sub === 'report' && req.method === 'POST') {
    if (!me) return sendJson(res, 401, { ok: false, error: 'Chưa đăng nhập.' });
    const body = await readJsonBody(req);
    const targetId = safeInt(body.id != null ? body.id : parsed.searchParams.get('id'), 0, 0, 2147483647);
    const kind = String(body.kind || parsed.searchParams.get('kind') || 'post').slice(0, 24);
    const reason = String(body.reason || parsed.searchParams.get('reason') || '').trim().slice(0, 200);
    if (!Array.isArray(forum.reports)) forum.reports = [];
    forum.reports.unshift({
      id: (forum.reports[0] ? Number(forum.reports[0].id) : 0) + 1,
      by: myId,
      byName: me.name,
      kind,
      targetId,
      reason,
      at: nowSec(),
    });
    if (forum.reports.length > MAX_FORUM_REPORTS) forum.reports.length = MAX_FORUM_REPORTS;
    store.scheduleSave();
    return sendJson(res, 200, { ok: true });
  }

  if (sub === 'tags') {
    const counts = {};
    for (const p of forum.posts) {
      const matches = String(p.text || '').match(/#[\p{L}\p{N}_]{2,24}/gu) || [];
      for (const m of matches) {
        const t = m.slice(1).toLowerCase();
        counts[t] = (counts[t] || 0) + 1;
      }
    }
    const items = Object.entries(counts)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 15)
      .map(([tag, n]) => ({ tag, n }));
    return sendJson(res, 200, { ok: true, items });
  }

  if (sub === 'bell') {
    const list = forum.notices[String(myId)] || [];
    return sendJson(res, 200, { ok: true, unread: list.filter((n) => !n.seen).length });
  }

  if (sub === 'notices') {
    const list = (forum.notices[String(myId)] || []).slice(0, 30);
    return sendJson(res, 200, { ok: true, items: list });
  }

  if (sub === 'seen' && req.method === 'POST') {
    if (!me) return sendJson(res, 401, { ok: false, error: 'Chưa đăng nhập.' });
    for (const n of forum.notices[String(myId)] || []) n.seen = true;
    store.scheduleSave();
    return sendJson(res, 200, { ok: true });
  }

  if (sub === 'upload' && req.method === 'POST') {
    if (!me) return sendJson(res, 401, { ok: false, error: 'Chưa đăng nhập.' });
    const rawRes = await readBoundedRawBody(req, UPLOAD_MAX_BYTES);
    if (rawRes.tooLarge) return sendJson(res, 413, { ok: false, error: 'Ảnh vượt quá giới hạn 2MB.' });
    const saved = saveUploadedBinary(store, req.headers['content-type'], rawRes.buf, { kind: 'img', ownerOid: myId });
    if (!saved.ok) return sendJson(res, saved.status, { ok: false, error: saved.error });
    return sendJson(res, 200, { ok: true, image: { id: saved.entry.id, w: saved.entry.w, h: saved.entry.h } });
  }

  if (sub.startsWith('image/')) {
    const id = sub.slice('image/'.length);
    return serveUploadedBinary(res, store, id);
  }

  return sendJson(res, 200, { ok: true, items: [] });
}

// ---- Red Envelope API Helpers (/api/red-envelope/*) ----
function handleRedEnvelopeApi(pathname, req, res, parsed, store, roomManager) {
  const me = resolveRequestAccount(req, parsed, store, roomManager, { requireAuth: true });
  if (!me) return sendJson(res, 401, { ok: false, error: 'Chưa đăng nhập.' });
  const myId = me.accountOid;
  const re = store.redEnvelopes;
  if (!re.daily || typeof re.daily !== 'object') re.daily = {};
  const now = nowSec();
  if (Array.isArray(re.envelopes) && re.envelopes.length > 0) {
    let pruned = false;
    const kept = [];
    for (const env of re.envelopes) {
      if (env && env.expiresAt && env.expiresAt <= now) {
        if (!env.fromGrant && !env.refunded && Number(env.remaining || 0) > 0) {
          const senderAcc = store.getAccountById(env.fromId);
          if (senderAcc && senderAcc.currency) {
            const refundKey = env.money === 'cash' ? 'm_iSilver' : 'm_iGolden';
            senderAcc.currency[refundKey] = (Number(senderAcc.currency[refundKey]) || 0) + Number(env.remaining);
            pushCurrencyUpdate(roomManager, senderAcc.accountOid);
          }
          env.remaining = 0;
          env.refunded = true;
        }
        pruned = true;
      } else if (env) {
        kept.push(env);
      }
    }
    if (pruned) {
      re.envelopes = kept.slice(-200);
      store.scheduleSave();
    }
  }
  const today = vnTodayKey();
  // Prune stale daily buckets
  for (const k of Object.keys(re.daily)) {
    if (k !== today) delete re.daily[k];
  }
  if (!re.daily[today]) re.daily[today] = {};
  if (!re.daily[today][String(myId)]) {
    re.daily[today][String(myId)] = { sends: 0, xu: 0, serverGrabs: 0 };
  }
  const daily = re.daily[today][String(myId)];
  const MAX_SERVER_GRABS = 20;
  const MAX_DAILY_SENDS = 10;
  const MAX_DAILY_XU = 10000;
  const sub = pathname.slice('/api/red-envelope/'.length);

  const buildOpenInfo = (env) => {
    const senderAcc = store.getAccountById(env.fromId);
    const liveFromName = senderAcc ? senderAcc.name : env.fromName;
    const claims = Array.isArray(env.claims) ? env.claims : [];
    let bestId = 0;
    let bestAmt = -1;
    const list = claims.map((c) => {
      const cid = Number(c.id || c.oid || 0);
      const amt = Number(c.amount || 0);
      const claimerAcc = cid > 0 ? store.getAccountById(cid) : null;
      if (amt > bestAmt) {
        bestAmt = amt;
        bestId = cid;
      }
      return { id: cid, oid: cid, name: claimerAcc ? claimerAcc.name : String(c.name || ''), amount: amt, at: Number(c.at || 0) };
    });
    const taken = list.length;
    return {
      from: liveFromName,
      fromId: env.fromId,
      ch: env.ch,
      money: env.money,
      wish: env.wish,
      taken,
      parts: env.parts,
      total: env.total,
      best: env.parts > 0 && taken >= env.parts ? bestId : 0,
      list,
    };
  };

  if (sub === 'bag') {
    const mg = store.getMemberGuild(myId);
    const open = re.envelopes
      .filter((e) => e.expiresAt > nowSec() && (e.ch === 'server' || (e.ch === 'guild' && mg && e.guildId === mg.guild.id)))
      .slice(-20)
      .map((e) => {
        const mine = (e.claims || []).find((c) => c.oid === myId);
        const senderAcc = store.getAccountById(e.fromId);
        return {
          id: e.id,
          fromId: e.fromId,
          fromName: senderAcc ? senderAcc.name : e.fromName,
          ch: e.ch,
          money: e.money,
          total: e.total,
          parts: e.parts,
          taken: (e.claims || []).length,
          wish: e.wish,
          at: e.at,
          ...(mine ? { mine: mine.amount } : {}),
        };
      });
    return sendJson(res, 200, {
      ok: true,
      on: true,
      ingame: true,
      level: me.level,
      minLevel: 1,
      selfClaim: true,
      serverLeft: Math.max(0, MAX_SERVER_GRABS - Number(daily.serverGrabs || 0)),
      wishMax: 30,
      grants: re.grants[String(myId)] || [],
      open,
      guild: mg ? { id: mg.guild.id, name: mg.guild.name } : {},
      own: {
        sendsLeft: Math.max(0, MAX_DAILY_SENDS - Number(daily.sends || 0)),
        xuLeft: Math.max(0, MAX_DAILY_XU - Number(daily.xu || 0)),
        parts: [2, 50],
        silver: [1000, 1000000],
        cash: [10, 10000],
        cashgold: { range: [10, 500], toCash: 1, toSilver: 1000 },
      },
    });
  }

  if (sub === 'send' && req.method === 'POST') {
    const ch = parsed.searchParams.get('ch') === 'guild' ? 'guild' : 'server';
    const src = String(parsed.searchParams.get('src') || 'own');
    const wish = String(parsed.searchParams.get('wish') || 'Chúc mừng phát tài!').slice(0, 30);
    const mg = store.getMemberGuild(myId);
    if (ch === 'guild' && !mg) {
      return sendJson(res, 400, { ok: false, error: 'Bạn chưa gia nhập Quân Đoàn.' });
    }

    let money = 'silver';
    let payoutTotal = 0;
    let parts = 5;
    let fromGrant = false;

    if (src.startsWith('grant:')) {
      fromGrant = true;
      const grantId = Number(src.slice('grant:'.length) || 0);
      const userGrants = Array.isArray(re.grants[String(myId)]) ? re.grants[String(myId)] : [];
      const gIdx = userGrants.findIndex((g) => g && Number(g.id) === grantId);
      if (gIdx < 0) {
        return sendJson(res, 404, { ok: false, error: 'Bao lì xì tặng không tồn tại hoặc đã dùng.' });
      }
      const grant = userGrants.splice(gIdx, 1)[0];
      re.grants[String(myId)] = userGrants;
      money = grant.money === 'cash' ? 'cash' : 'silver';
      payoutTotal = Math.max(2, Math.floor(Number(grant.total || 1000)));
      parts = Math.max(2, Math.min(50, Math.min(payoutTotal, Math.floor(Number(grant.parts || 5)))));
    } else {
      if (Number(daily.sends || 0) >= MAX_DAILY_SENDS) {
        return sendJson(res, 400, { ok: false, error: 'Hôm nay đã tự phát đủ số bao.' });
      }
      money = parsed.searchParams.get('money') || 'silver';
      const pay = parsed.searchParams.get('pay') || money;
      if (money !== 'silver' && money !== 'cash') {
        return sendJson(res, 400, { ok: false, error: 'Loại tiền lì xì không hợp lệ.' });
      }
      const validPayCombo =
        (pay === 'silver' && money === 'silver') ||
        (pay === 'cash' && money === 'cash') ||
        (pay === 'cashgold' && (money === 'cash' || money === 'silver'));
      if (!validPayCombo) {
        return sendJson(res, 400, { ok: false, error: 'Phương thức thanh toán không khớp loại lì xì.' });
      }

      const rawTotal = Number(parsed.searchParams.get('total'));
      const rawParts = Number(parsed.searchParams.get('parts'));
      if (!Number.isFinite(rawTotal) || !Number.isFinite(rawParts)) {
        return sendJson(res, 400, { ok: false, error: 'Số tiền hoặc số phần không hợp lệ.' });
      }
      const [minTotal, maxTotal] =
        pay === 'cashgold' ? [10, 500] : pay === 'cash' ? [10, 10000] : [1000, 1000000];
      const total = Math.floor(rawTotal);
      parts = Math.floor(rawParts);
      if (total < minTotal || total > maxTotal || parts < 2 || parts > 50) {
        return sendJson(res, 400, { ok: false, error: 'Số tiền hoặc số phần vượt giới hạn.' });
      }
      payoutTotal = pay === 'cashgold' && money === 'silver' ? total * 1000 : total;
      if (payoutTotal < parts) {
        return sendJson(res, 400, { ok: false, error: 'Tổng giá trị lì xì phải lớn hơn hoặc bằng số phần chia.' });
      }
      if (pay === 'cashgold' && Number(daily.xu || 0) + total > MAX_DAILY_XU) {
        return sendJson(res, 400, { ok: false, error: 'Vượt hạn mức Xu phát lì xì trong ngày.' });
      }

      const coinType = pay === 'cashgold' ? 1 : pay === 'cash' ? 3 : 2;
      const paid = store.spendCoins(me, [{ m_coinType: coinType, m_value: total }]);
      if (!paid.ok) return sendJson(res, 400, { ok: false, error: 'Không đủ tiền phát lì xì.' });

      daily.sends = Number(daily.sends || 0) + 1;
      if (pay === 'cashgold') daily.xu = Number(daily.xu || 0) + total;
    }

    const env = {
      id: store.nextRedEnvelopeId++,
      fromId: myId,
      fromName: me.name,
      fromGrant,
      ch,
      guildId: ch === 'guild' && mg ? mg.guild.id : 0,
      money,
      total: payoutTotal,
      remaining: payoutTotal,
      parts,
      wish,
      claims: [],
      at: nowSec(),
      expiresAt: nowSec() + 86400,
    };
    re.envelopes.push(env);
    store.scheduleSave();

    pushCurrencyUpdate(roomManager, myId);
    if (roomManager) {
      if (typeof roomManager.broadcastRedEnvelope === 'function') {
        roomManager.broadcastRedEnvelope(env, me);
      } else if (roomManager.sessionsByOid && typeof roomManager.sessionsByOid.values === 'function') {
        const channelId = ch === 'guild' ? 3 : 0;
        const payload = {
          m_channel: channelId,
          m_senderUuid: me.charUuid,
          m_senderName: me.name,
          m_senderOid: me.accountOid,
          m_senderLevel: me.level,
          m_senderVip: store.computeVipLevel(me.vipPoints),
          m_content: `[Lì xì] ${env.wish}`,
          m_paramVec: JSON.stringify({ rp: env.id, rm: env.money }),
        };
        const guildMemberOids = ch === 'guild' && mg ? new Set((mg.guild.members || []).map((m) => Number(m.oid))) : null;
        for (const sess of roomManager.sessionsByOid.values()) {
          if (!sess || (sess.ws && sess.ws.closed)) continue;
          if (guildMemberOids && !guildMemberOids.has(Number(sess.account && sess.account.accountOid))) continue;
          if (typeof sess.send === 'function') sess.send('ChatMessage.ChatMessage', payload);
        }
      }
    }
    return sendJson(res, 200, { ok: true, id: env.id });
  }

  if (sub === 'open' && req.method === 'POST') {
    const id = Number(parsed.searchParams.get('id') || 0);
    const env = re.envelopes.find((e) => e.id === id);
    if (!env) return sendJson(res, 404, { ok: false, error: 'Bao lì xì không tồn tại.' });
    if (env.expiresAt && env.expiresAt <= nowSec()) {
      return sendJson(res, 410, { ok: false, error: 'Bao lì xì đã hết hạn.' });
    }
    if (env.ch === 'guild') {
      const mg = store.getMemberGuild(myId);
      if (!mg || mg.guild.id !== env.guildId) {
        return sendJson(res, 403, { ok: false, error: 'Chỉ thành viên Quân Đoàn mới mở được lì xì này.' });
      }
    }
    const existing = (env.claims || []).find((c) => c.oid === myId);
    if (existing) {
      return sendJson(res, 200, {
        ok: true,
        already: true,
        amount: existing.amount,
        money: env.money,
        wish: env.wish,
        claims: env.claims,
        info: buildOpenInfo(env),
      });
    }
    if (env.ch === 'server' && Number(daily.serverGrabs || 0) >= MAX_SERVER_GRABS) {
      return sendJson(res, 400, { ok: false, error: 'Hôm nay bạn đã nhận đủ số bao lì xì toàn server.' });
    }
    const leftParts = env.parts - env.claims.length;
    if (leftParts <= 0 || env.remaining <= 0) {
      return sendJson(res, 200, {
        ok: true,
        already: false,
        amount: 0,
        money: env.money,
        wish: env.wish,
        empty: true,
        claims: env.claims,
        info: buildOpenInfo(env),
      });
    }
    const amount =
      leftParts === 1
        ? env.remaining
        : Math.max(1, Math.floor((env.remaining / leftParts) * (0.5 + Math.random())));
    const finalAmt = Math.min(env.remaining, amount);
    env.remaining -= finalAmt;
    env.claims.push({ oid: myId, name: me.name, amount: finalAmt, at: nowSec() });
    if (env.ch === 'server') {
      daily.serverGrabs = Number(daily.serverGrabs || 0) + 1;
    }

    const key = env.money === 'cash' ? 'm_iSilver' : 'm_iGolden';
    me.currency[key] = (Number(me.currency[key]) || 0) + finalAmt;
    store.scheduleSave();
    pushCurrencyUpdate(roomManager, myId);
    return sendJson(res, 200, {
      ok: true,
      already: false,
      amount: finalAmt,
      money: env.money,
      wish: env.wish,
      claims: env.claims,
      info: buildOpenInfo(env),
    });
  }

  return sendJson(res, 200, { ok: true });
}

// ---- Tea Room API Helpers (/api/voice/tea?op=...) ----
function ensureTeaState(roomManager) {
  if (!roomManager) {
    return { rooms: new Map(), memberRoom: new Map(), nextId: 1 };
  }
  if (!roomManager.teaState) {
    roomManager.teaState = { rooms: new Map(), memberRoom: new Map(), nextId: 1 };
  }
  return roomManager.teaState;
}

function buildTeaSummary(room, store, me) {
  const hostAcc = store.getAccountById(room.hostOid) || { name: 'Host', avatarId: 2801001, sex: 1 };
  const mic = room.seats
    .filter((s) => s.c > 0)
    .map((s) => {
      const a = store.getAccountById(s.c);
      return { a: a ? a.avatarId : 2801001, sex: a ? a.sex : 1 };
    });
  let friends = 0;
  if (me && Array.isArray(me.friends)) {
    const friendSet = new Set(me.friends);
    for (const oid of room.members) {
      const a = store.getAccountById(oid);
      if (a && friendSet.has(a.charUuid)) friends++;
    }
  }
  return {
    id: room.id,
    name: room.name,
    tag: room.tag,
    lock: Boolean(room.pass),
    approve: Boolean(room.approve),
    n: room.members.size,
    max: room.max,
    seats: room.seatCount,
    full: room.members.size >= room.max,
    mic,
    host: { name: hostAcc.name, a: hostAcc.avatarId, sex: hostAcc.sex },
    friends,
  };
}

function buildTeaStatePayload(room, store, me) {
  const hostAcc = store.getAccountById(room.hostOid) || { accountOid: room.hostOid, name: 'Host', avatarId: 2801001, sex: 1 };
  const seatedOids = new Set([room.hostOid]);
  const seats = room.seats.map((s) => {
    if (s.c > 0) {
      seatedOids.add(s.c);
      const a = store.getAccountById(s.c);
      return {
        i: s.i,
        c: s.c,
        name: a ? a.name : `Player${s.c}`,
        a: a ? a.avatarId : 2801001,
        sex: a ? a.sex : 1,
        lock: Boolean(s.lock),
      };
    }
    return { i: s.i, c: 0, name: '', a: 0, sex: 1, lock: Boolean(s.lock) };
  });

  const listeners = [];
  for (const oid of room.members) {
    if (seatedOids.has(oid)) continue;
    const a = store.getAccountById(oid);
    if (a) listeners.push({ c: a.accountOid, name: a.name, a: a.avatarId, sex: a.sex });
  }

  const myId = me ? me.accountOid : 0;
  const isHost = myId > 0 && myId === room.hostOid;
  let mySeat = isHost ? 0 : -1;
  if (!isHost && myId > 0) {
    const found = room.seats.find((s) => s.c === myId);
    if (found) mySeat = found.i;
  }

  return {
    room: {
      id: room.id,
      name: room.name,
      tag: room.tag,
      lock: Boolean(room.pass),
      approve: Boolean(room.approve),
      seats: room.seatCount,
      max: room.max,
      host: { c: hostAcc.accountOid, name: hostAcc.name, a: hostAcc.avatarId, sex: hostAcc.sex },
    },
    seat: seats,
    listen: { n: listeners.length, top: listeners.slice(0, 12) },
    you: {
      role: isHost ? 'host' : 'guest',
      seat: mySeat,
      canPublish: mySeat >= 0,
      invite: room.invites.get(myId) || 0,
    },
    lines: room.lines.slice(-40),
    asks: room.asks.slice(0, 20),
    rev: room.rev,
  };
}

function notifyTeaMembers(roomManager, room, op, code, excludeOid = 0) {
  if (!roomManager || typeof roomManager.sendVoiceNoticeToOid !== 'function') return;
  for (const oid of room.members) {
    if (excludeOid && oid === excludeOid) continue;
    roomManager.sendVoiceNoticeToOid(oid, op, 'tea', String(code || ''));
  }
}

function leaveTeaRoomInternal(tea, roomManager, store, oid, giveOid = 0) {
  const rid = tea.memberRoom.get(oid);
  if (!rid) return;
  tea.memberRoom.delete(oid);
  const room = tea.rooms.get(rid);
  if (!room) return;
  room.members.delete(oid);
  room.invites.delete(oid);
  room.asks = room.asks.filter((a) => a.c !== oid);
  for (const s of room.seats) {
    if (s.c === oid) s.c = 0;
  }

  if (room.members.size === 0) {
    tea.rooms.delete(rid);
    return;
  }
  if (room.hostOid === oid) {
    const nextHost = giveOid > 0 && room.members.has(giveOid) ? giveOid : Array.from(room.members)[0];
    room.hostOid = nextHost;
    for (const s of room.seats) {
      if (s.c === nextHost) s.c = 0;
    }
    const nh = store.getAccountById(nextHost);
    room.lines.push({ sys: 1, text: `${nh ? nh.name : 'Thành viên'} trở thành chủ phòng.` });
  }
  room.rev += 1;
  notifyTeaMembers(roomManager, room, 4, room.rev, oid);
}

async function handleTeaRoomApi(req, res, parsed, store, roomManager) {
  const op = String(parsed.searchParams.get('op') || 'list').toLowerCase();
  const requireAuth = op !== 'list' || (req.method !== 'GET' && req.method !== 'HEAD');
  const me = resolveRequestAccount(req, parsed, store, roomManager, { requireAuth });
  if (requireAuth && !me) return sendJson(res, 401, { ok: false, error: 'Chưa đăng nhập.' });
  const body = req.method === 'POST' ? await readJsonBody(req) : {};
  const tea = ensureTeaState(roomManager);

  if (op === 'list') {
    const filterMode = String(body.f || parsed.searchParams.get('f') || 'all');
    const tag = String(body.tag || parsed.searchParams.get('tag') || '');
    const nolock = Boolean(body.nolock || parsed.searchParams.get('nolock') === '1');
    const q = String(body.q || parsed.searchParams.get('q') || '').trim().toLowerCase();
    const page = safeInt(body.page || parsed.searchParams.get('page'), 1, 1, 100);

    const allRooms = Array.from(tea.rooms.values());
    const friendSet = new Set(me && Array.isArray(me.friends) ? me.friends : []);
    const myGuild = me ? store.getMemberGuild(me.accountOid) : null;
    const guildMembers = new Set(myGuild ? myGuild.guild.members.map((m) => m.oid) : []);

    let friendRooms = 0;
    let guildRooms = 0;
    let totalPeople = 0;
    for (const r of allRooms) {
      totalPeople += r.members.size;
      const hasFriend = Array.from(r.members).some((oid) => {
        const a = store.getAccountById(oid);
        return a && friendSet.has(a.charUuid);
      });
      const hasGuild = Array.from(r.members).some((oid) => guildMembers.has(oid));
      if (hasFriend) friendRooms++;
      if (hasGuild) guildRooms++;
    }

    let list = allRooms.filter((r) => {
      if (nolock && r.pass) return false;
      if (tag && r.tag !== tag) return false;
      if (q && !r.name.toLowerCase().includes(q) && String(r.id) !== q) return false;
      if (filterMode === 'friend') {
        return Array.from(r.members).some((oid) => {
          const a = store.getAccountById(oid);
          return a && friendSet.has(a.charUuid);
        });
      }
      if (filterMode === 'guild') {
        return Array.from(r.members).some((oid) => guildMembers.has(oid));
      }
      return true;
    });
    list.sort((a, b) => b.members.size - a.members.size || b.id - a.id);

    const perPage = 8;
    const pages = Math.max(1, Math.ceil(list.length / perPage));
    const p = Math.min(page, pages);
    const slice = list.slice((p - 1) * perPage, p * perPage).map((r) => buildTeaSummary(r, store, me));
    return sendJson(res, 200, {
      ok: true,
      rooms: slice,
      total: list.length,
      people: totalPeople,
      page: p,
      pages,
      counts: { all: allRooms.length, friend: friendRooms, guild: guildRooms },
    });
  }

  if (!me) return sendJson(res, 200, { ok: false, code: 'auth' });
  const myId = me.accountOid;

  if (op === 'create') {
    leaveTeaRoomInternal(tea, roomManager, store, myId);
    const name = String(body.name || `Phòng Trà ${me.name}`).trim().slice(0, 24) || `Phòng Trà ${me.name}`;
    const rawTag = String(body.tag || 'tangau');
    const tag = TEA_TAGS.has(rawTag) ? rawTag : 'tangau';
    const rawSeats = safeInt(body.seats, 6, 4, 8);
    const seatCount = [4, 6, 8].includes(rawSeats) ? rawSeats : 6;
    const pass = String(body.pass || '').trim().slice(0, 8);
    const approve = Boolean(body.approve);

    const id = tea.nextId++;
    const seats = [];
    for (let i = 1; i <= seatCount; i++) seats.push({ i, c: 0, lock: false });
    const room = {
      id,
      name,
      tag,
      pass,
      approve,
      seatCount,
      max: 20,
      hostOid: myId,
      seats,
      members: new Set([myId]),
      asks: [],
      invites: new Map(),
      kicked: new Map(),
      lines: [{ sys: 1, text: `${me.name} đã mở Phòng Trà "${name}".` }],
      rev: 1,
    };
    tea.rooms.set(id, room);
    tea.memberRoom.set(myId, id);
    return sendJson(res, 200, { ok: true, state: buildTeaStatePayload(room, store, me) });
  }

  if (op === 'join') {
    const id = safeInt(body.id, 0, 1, 1000000);
    const room = tea.rooms.get(id);
    if (!room) return sendJson(res, 200, { ok: false, code: 'gone' });
    const now = nowSec();
    if (room.kicked && room.kicked.has(myId)) {
      if (room.kicked.get(myId) > now) {
        return sendJson(res, 200, { ok: false, code: 'kicked', error: 'Bạn tạm thời chưa thể vào lại phòng này.' });
      }
      room.kicked.delete(myId);
    }
    const hostAcc = store.getAccountById(room.hostOid);
    if (hostAcc && room.hostOid !== myId && isBlacklistedBy(hostAcc, me)) {
      return sendJson(res, 200, { ok: false, code: 'blocked', error: 'Chủ phòng đã chặn bạn.' });
    }
    const pin = String(body.pass || '');
    if (room.pass && room.hostOid !== myId && !room.members.has(myId) && pin !== room.pass) {
      return sendJson(res, 200, { ok: false, code: 'pass' });
    }
    if (room.members.size >= room.max && !room.members.has(myId)) {
      return sendJson(res, 200, { ok: false, code: 'full' });
    }
    const prevId = tea.memberRoom.get(myId);
    if (prevId && prevId !== id) {
      leaveTeaRoomInternal(tea, roomManager, store, myId);
    }
    if (!room.members.has(myId)) {
      room.members.add(myId);
      tea.memberRoom.set(myId, id);
      room.lines.push({ sys: 1, text: `${me.name} đã vào Phòng Trà.` });
      if (room.lines.length > 60) room.lines = room.lines.slice(-60);
      room.rev += 1;
      notifyTeaMembers(roomManager, room, 4, room.rev, myId);
    }
    return sendJson(res, 200, { ok: true, ...buildTeaStatePayload(room, store, me) });
  }

  if (op === 'leave') {
    const give = safeInt(body.give, 0, 0, 2147483647);
    leaveTeaRoomInternal(tea, roomManager, store, myId, give);
    return sendJson(res, 200, { ok: true });
  }

  const rid = tea.memberRoom.get(myId);
  const room = rid ? tea.rooms.get(rid) : null;
  if (!room) return sendJson(res, 200, { ok: false, code: 'gone' });

  if (op === 'state') {
    const clientRev = safeInt(body.rev, -1, -1, 2147483647);
    if (clientRev === room.rev) return sendJson(res, 200, { ok: true, same: 1 });
    return sendJson(res, 200, { ok: true, ...buildTeaStatePayload(room, store, me) });
  }

  if (op === 'seat') {
    const act = String(body.do || '');
    const idx = safeInt(body.i, 0, 0, room.seatCount);
    if (act === 'drop') {
      for (const s of room.seats) {
        if (s.c === myId) s.c = 0;
      }
      room.rev += 1;
      notifyTeaMembers(roomManager, room, 4, room.rev);
      return sendJson(res, 200, { ok: true, ...buildTeaStatePayload(room, store, me) });
    }
    if (act === 'ask') {
      if (!room.asks.some((a) => a.c === myId)) {
        room.asks.push({ c: myId, name: me.name, a: me.avatarId, sex: me.sex, i: idx });
      }
      room.rev += 1;
      notifyTeaMembers(roomManager, room, 4, room.rev);
      return sendJson(res, 200, { ok: true, ...buildTeaStatePayload(room, store, me) });
    }
    if (act === 'take' || act === 'accept') {
      const invitedSeat = room.invites.get(myId) || 0;
      if (act === 'accept' && invitedSeat <= 0) {
        return sendJson(res, 200, { ok: false, code: room.approve ? 'approve' : 'bad' });
      }
      if (act === 'take' && room.approve && room.hostOid !== myId && invitedSeat <= 0) {
        return sendJson(res, 200, { ok: false, code: 'approve' });
      }
      const wantIdx = act === 'accept' ? invitedSeat : idx;
      const targetSeat = wantIdx > 0
        ? room.seats.find((s) => s.i === wantIdx)
        : room.seats.find((s) => s.c === 0 && !s.lock);
      if (!targetSeat) return sendJson(res, 200, { ok: false, code: 'bad' });
      if (targetSeat.lock) return sendJson(res, 200, { ok: false, code: 'seatlock' });
      if (targetSeat.c > 0 && targetSeat.c !== myId) return sendJson(res, 200, { ok: false, code: 'taken' });
      for (const s of room.seats) {
        if (s.c === myId) s.c = 0;
      }
      targetSeat.c = myId;
      room.invites.delete(myId);
      room.asks = room.asks.filter((a) => a.c !== myId);
      room.rev += 1;
      notifyTeaMembers(roomManager, room, 4, room.rev);
      return sendJson(res, 200, { ok: true, ...buildTeaStatePayload(room, store, me) });
    }
    return sendJson(res, 200, { ok: false, code: 'bad' });
  }

  if (op === 'host') {
    if (room.hostOid !== myId) return sendJson(res, 200, { ok: false, code: 'nothost' });
    const act = String(body.do || '');
    const targetOid = safeInt(body.c, 0, 0, 2147483647);
    const idx = safeInt(body.i, 0, 0, room.seatCount);

    if (act === 'close') {
      const membersCopy = Array.from(room.members);
      for (const mOid of membersCopy) {
        tea.memberRoom.delete(mOid);
        if (mOid !== myId && roomManager && typeof roomManager.sendVoiceNoticeToOid === 'function') {
          roomManager.sendVoiceNoticeToOid(mOid, 6, 'tea', 'closed');
        }
      }
      tea.rooms.delete(room.id);
      return sendJson(res, 200, { ok: true, closed: true });
    }
    if (act === 'invite') {
      if (targetOid <= 0 || targetOid === myId || !room.members.has(targetOid)) {
        return sendJson(res, 200, { ok: false, code: 'bad', error: 'Người chơi không có trong phòng.' });
      }
      const freeSeat = idx > 0
        ? room.seats.find((s) => s.i === idx && s.c === 0 && !s.lock)
        : room.seats.find((s) => s.c === 0 && !s.lock);
      const seatNum = freeSeat ? freeSeat.i : Math.max(1, idx);
      room.invites.set(targetOid, seatNum);
      room.asks = room.asks.filter((a) => a.c !== targetOid);
      if (roomManager && typeof roomManager.sendVoiceNoticeToOid === 'function') {
        roomManager.sendVoiceNoticeToOid(targetOid, 5, 'tea', String(seatNum));
      }
    } else if (act === 'kick' && targetOid > 0 && targetOid !== myId) {
      if (!room.kicked) room.kicked = new Map();
      room.kicked.set(targetOid, nowSec() + 300);
      leaveTeaRoomInternal(tea, roomManager, store, targetOid);
      if (roomManager && typeof roomManager.sendVoiceNoticeToOid === 'function') {
        roomManager.sendVoiceNoticeToOid(targetOid, 6, 'tea', 'kicked');
      }
    } else if (act === 'down' && targetOid > 0) {
      for (const s of room.seats) {
        if (s.c === targetOid) s.c = 0;
      }
    } else if ((act === 'lock' || act === 'unlock') && idx > 0) {
      const s = room.seats.find((x) => x.i === idx);
      if (s) {
        s.lock = act === 'lock';
        if (s.lock) s.c = 0;
      }
    } else if (act === 'reject' && targetOid > 0) {
      room.asks = room.asks.filter((a) => a.c !== targetOid);
    } else if (act === 'give' && targetOid > 0 && targetOid !== myId && room.members.has(targetOid)) {
      room.hostOid = targetOid;
      for (const s of room.seats) {
        if (s.c === targetOid) s.c = 0;
      }
      const nh = store.getAccountById(targetOid);
      room.lines.push({ sys: 1, text: `${nh ? nh.name : 'Thành viên'} trở thành chủ phòng.` });
    } else if (act === 'edit') {
      if (body.name) room.name = String(body.name).trim().slice(0, 24) || room.name;
      if (body.tag && TEA_TAGS.has(String(body.tag))) room.tag = String(body.tag);
      if (body.pass !== undefined) room.pass = String(body.pass || '').trim().slice(0, 8);
      if (body.approve !== undefined) room.approve = Boolean(body.approve);
    }
    room.rev += 1;
    notifyTeaMembers(roomManager, room, 4, room.rev);
    return sendJson(res, 200, { ok: true, ...buildTeaStatePayload(room, store, me) });
  }

  return sendJson(res, 200, { ok: false, code: 'bad' });
}

function renderDashboardHtml(ctx) {
  const { host, port, lanIps, status, isLocalhost } = ctx;
  const primaryIp = lanIps.length > 0 ? lanIps[0].address : '127.0.0.1';
  const ipBadges =
    lanIps.length > 0
      ? lanIps
          .map(
            (i) =>
              `<div class="ip-pill"><span class="iface">${xmlEscape(i.iface)}</span><code>${xmlEscape(i.address)}:${port}</code>` +
              `<button class="copy-btn" onclick="copyText('${xmlEscape(i.address)}:${port}', this)">Copy</button></div>`
          )
          .join('')
      : `<div class="ip-pill"><span class="iface">Local</span><code>127.0.0.1:${port}</code><button class="copy-btn" onclick="copyText('127.0.0.1:${port}', this)">Copy</button></div>`;

  const adminPanelHtml = isLocalhost
    ? `<div class="card" style="border-color:#2d5a8e">
    <h2>Bảng Điều Khiển Chủ Phòng (Host Admin — Localhost Only) <span id="adm-sandbox-badge" class="badge ${status.sandboxAllTanks ? 'b-ok' : 'b-room'}">Sandbox 96 Tank: ${status.sandboxAllTanks ? 'BẬT' : 'TẮT'}</span></h2>
    <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(280px,1fr));gap:14px">
      <div style="background:#0f172a;padding:12px;border-radius:8px;border:1px solid var(--line)">
        <div style="font-size:12px;color:var(--muted);margin-bottom:6px">Thông báo toàn Server (Banner chạy chữ)</div>
        <div style="display:flex;gap:6px">
          <input id="adm-ann" placeholder="Nhập thông báo..." style="flex:1;background:#0a101d;color:#fff;border:1px solid var(--line);border-radius:6px;padding:6px 9px">
          <button class="copy-btn" onclick="admAnnounce()">Gửi</button>
        </div>
      </div>
      <div style="background:#0f172a;padding:12px;border-radius:8px;border:1px solid var(--line)">
        <div style="font-size:12px;color:var(--muted);margin-bottom:6px">Cấp tài nguyên / Mở khóa 96 Tank</div>
        <div style="display:flex;gap:6px;flex-wrap:wrap">
          <input id="adm-user" placeholder="Username (hoặc * cho tất cả)" style="flex:1;min-width:140px;background:#0a101d;color:#fff;border:1px solid var(--line);border-radius:6px;padding:6px 9px">
          <button class="copy-btn" onclick="admGrant(false)">+1M Tiền</button>
          <button class="copy-btn" style="background:#166534;border-color:#22c55e" onclick="admGrant(true)">Mở 96 Tank</button>
        </div>
      </div>
      <div style="background:#0f172a;padding:12px;border-radius:8px;border:1px solid var(--line);display:flex;flex-wrap:wrap;gap:8px;align-items:center">
        <button class="copy-btn" onclick="admToggleSandbox()">Bật/Tắt Sandbox 96 Tank</button>
        <button class="copy-btn" style="background:#7f1d1d;border-color:#ef4444" onclick="admResetWB()">Hồi sinh Boss Thế Giới</button>
        <button class="copy-btn" style="background:#78350f;border-color:#f59e0b" onclick="admResetRooms()">Dọn Phòng Kẹt</button>
        <select id="adm-theme" onchange="admSetTheme()" style="background:#0a101d;color:#fff;border:1px solid var(--line);border-radius:6px;padding:4px 8px;font-size:12px">
          <option value="native"${status.hallTheme === 'native' ? ' selected' : ''}>Sảnh: Cổ điển (native)</option>
          <option value="noel"${status.hallTheme === 'noel' ? ' selected' : ''}>Sảnh: Giáng Sinh (noel)</option>
          <option value="tet"${status.hallTheme === 'tet' ? ' selected' : ''}>Sảnh: Tết (tet)</option>
          <option value="summer"${status.hallTheme === 'summer' ? ' selected' : ''}>Sảnh: Mùa Hè (summer)</option>
          <option value="cuoi"${status.hallTheme === 'cuoi' ? ' selected' : ''}>Sảnh: Lễ Cưới (cuoi)</option>
        </select>
        <a class="copy-btn" style="text-decoration:none" href="/api/admin/backup" download="bangbang_accounts_backup.json">Tải Backup JSON</a>
      </div>
    </div>
    <div style="margin-top:8px;font-size:12px;color:var(--muted)">Giftcode trong game (Sự Kiện -&gt; Nhận Quà): <code>BANGBANG2026</code> · <code>VIPMAX</code> · <code>TANKALL</code> · Backup tự động xoay vòng: <code>accounts.backup.json</code></div>
    <div id="adm-msg" style="margin-top:8px;font-size:12px;color:var(--green)"></div>
  </div>`
    : `<div class="card"><div style="font-size:13px;color:var(--muted)">Chế độ xem LAN/VPN (chỉ đọc). Bảng điều khiển Host Admin chỉ mở tại <code>http://127.0.0.1:${port}/</code> trên máy chủ phòng.</div></div>`;

  return `<!doctype html>
<html lang="vi">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>BangBang Classic Multiplayer Server</title>
<style>
  :root{--bg:#0b1220;--card:#131d31;--line:#243554;--text:#e6eefc;--muted:#93a8cc;--accent:#38bdf8;--green:#4ade80;--gold:#facc15;--red:#f87171;--purple:#c084fc}
  *{box-sizing:border-box}
  body{margin:0;font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;background:var(--bg);color:var(--text);padding:24px;line-height:1.5}
  .wrap{max-width:1120px;margin:0 auto}
  h1{margin:0 0 6px;font-size:26px;color:#fff;display:flex;align-items:center;gap:10px}
  .dot{width:12px;height:12px;border-radius:50%;background:var(--green);box-shadow:0 0 12px var(--green)}
  .sub{color:var(--muted);margin-bottom:20px;font-size:14px}
  .grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:12px;margin-bottom:20px}
  .stat{background:var(--card);border:1px solid var(--line);border-radius:12px;padding:14px 16px}
  .stat .label{font-size:11px;color:var(--muted);text-transform:uppercase;letter-spacing:.05em}
  .stat .val{font-size:26px;font-weight:700;color:var(--accent);margin-top:4px}
  .two-col{display:grid;grid-template-columns:repeat(auto-fit,minmax(460px,1fr));gap:18px}
  .card{background:var(--card);border:1px solid var(--line);border-radius:12px;padding:18px;margin-bottom:18px}
  .card h2{margin:0 0 12px;font-size:16px;color:var(--gold);display:flex;justify-content:space-between;align-items:center}
  .ip-list{display:flex;flex-wrap:wrap;gap:10px;margin-top:8px;margin-bottom:10px}
  .ip-pill{background:#0f172a;border:1px solid var(--line);border-radius:8px;padding:7px 10px;display:flex;align-items:center;gap:8px}
  .iface{font-size:12px;color:var(--muted)}
  code{background:#0a101d;color:#7dd3fc;padding:2px 7px;border-radius:5px;font-family:Consolas,monospace;font-size:13px}
  .copy-btn{background:#1e3a5f;color:#e0f2fe;border:1px solid #2d5a8e;border-radius:6px;padding:3px 9px;cursor:pointer;font-size:12px}
  .copy-btn:hover{background:#2563eb}
  table{width:100%;border-collapse:collapse;font-size:13px}
  th,td{text-align:left;padding:7px 9px;border-bottom:1px solid var(--line)}
  th{color:var(--muted);font-weight:600}
  .badge{display:inline-block;padding:2px 8px;border-radius:999px;font-size:11px;font-weight:600}
  .b-ok{background:rgba(74,222,128,.15);color:var(--green)}
  .b-room{background:rgba(56,189,248,.15);color:var(--accent)}
  .b-battle{background:rgba(250,204,21,.15);color:var(--gold)}
  .b-win{background:rgba(74,222,128,.18);color:var(--green)}
  .b-lose{background:rgba(248,113,113,.18);color:var(--red)}
  .hpbar{height:10px;background:#1e293b;border-radius:999px;overflow:hidden;margin:8px 0 12px}
  .hpfill{height:100%;background:linear-gradient(90deg,#ef4444,#f59e0b);transition:width .4s}
  ol{margin:6px 0 0;padding-left:20px;color:#cbd5e1;font-size:14px}
  li{margin-bottom:5px}
</style>
</head>
<body>
<div class="wrap">
  <h1><span class="dot"></span> BangBang Classic Multiplayer Server <a href="/recharge" style="margin-left:auto;text-decoration:none;background:linear-gradient(135deg,#f59e0b,#d97706);color:#0b1220;font-weight:700;font-size:13px;padding:7px 14px;border-radius:8px;box-shadow:0 2px 10px rgba(245,158,11,.35)">⚡ Trang Nạp Tiền / Test VIP</a></h1>
  <div class="sub">Bind: <code>${xmlEscape(host)}:${port}</code> · WebSocket: <code>/ws/login</code> &amp; <code>/ws/gate</code> · Uptime: <span id="s-uptime">${status.uptimeSec}s</span> · Cập nhật tự động mỗi 4 giây</div>

  <div class="grid">
    <div class="stat"><div class="label">Online</div><div class="val" id="s-online">${status.onlinePlayers.length}</div></div>
    <div class="stat"><div class="label">Phòng mở</div><div class="val" id="s-rooms">${status.activeRooms.length}</div></div>
    <div class="stat"><div class="label">Đang đấu</div><div class="val" id="s-battles">${status.activeBattles.length}</div></div>
    <div class="stat"><div class="label">Tài khoản</div><div class="val" id="s-accounts">${status.totalAccounts}</div></div>
    <div class="stat"><div class="label">Quân Đoàn</div><div class="val" id="s-guilds">${status.totalGuilds || 0}</div></div>
    <div class="stat"><div class="label">Boss Thế Giới</div><div class="val" id="s-wbhp" style="color:var(--red)">100%</div></div>
  </div>

  <div class="card">
    <h2>Kết nối Bạn bè (LAN / Radmin VPN / ZeroTier / Tailscale)</h2>
    <div class="ip-list">${ipBadges}</div>
    <ol>
      <li>Đảm bảo bạn bè cùng mạng LAN hoặc VPN (Radmin VPN / ZeroTier / Tailscale) và mở cổng TCP <code>${port}</code>.</li>
      <li>Trên máy bạn bè, chạy <code>join_friend.bat</code> và dán địa chỉ <code>${xmlEscape(primaryIp)}:${port}</code>.</li>
      <li>Đăng ký tài khoản mới bằng nút <b>Đăng ký</b> ngay trên màn hình đăng nhập, sau đó đăng nhập để lưu tiến độ vĩnh viễn!</li>
      <li>Lệnh nhanh: <code>/help</code>, <code>/unlockall</code>, <code>/rich</code>, <code>/tank &lt;id&gt;</code>, <code>/skin &lt;ext&gt;</code>, <code>/level 40</code>, <code>/announce &lt;tin&gt;</code> · Phòng: <code>/addbot [số]</code>, <code>/bot 4</code>, <code>/map 4</code> · Trận: <code>/heal</code>, <code>/god</code>, <code>/killbot</code>, <code>/end</code>.</li>
    </ol>
  </div>

  ${adminPanelHtml}

  <div class="two-col">
    <div class="card">
      <h2>Người chơi Online</h2>
      <table><thead><tr><th>Tên</th><th>Cấp</th><th>ELO</th><th>Trạng thái</th></tr></thead>
      <tbody id="t-players"><tr><td colspan="4" style="color:var(--muted)">Đang tải...</td></tr></tbody></table>
    </div>
    <div class="card">
      <h2>Phòng &amp; Trận đấu</h2>
      <table><thead><tr><th>ID</th><th>Phòng</th><th>Map</th><th>Người</th><th>Trạng thái</th></tr></thead>
      <tbody id="t-rooms"><tr><td colspan="5" style="color:var(--muted)">Chưa có phòng nào.</td></tr></tbody></table>
    </div>
  </div>

  <div class="two-col">
    <div class="card">
      <h2>Bảng Xếp Hạng Top ELO</h2>
      <table><thead><tr><th>#</th><th>Người chơi</th><th>Cấp</th><th>ELO</th><th>Thắng</th></tr></thead>
      <tbody id="t-rank"><tr><td colspan="5" style="color:var(--muted)">Chưa có dữ liệu.</td></tr></tbody></table>
    </div>
    <div class="card">
      <h2>Quân Đoàn &amp; Boss Thế Giới <span id="wb-label" style="font-size:12px;color:var(--muted)"></span></h2>
      <div class="hpbar"><div class="hpfill" id="wb-bar" style="width:100%"></div></div>
      <table><thead><tr><th>Quân Đoàn</th><th>Chủ hội</th><th>Cấp</th><th>TV</th></tr></thead>
      <tbody id="t-guilds"><tr><td colspan="4" style="color:var(--muted)">Chưa có Quân Đoàn nào.</td></tr></tbody></table>
    </div>
  </div>

  <div class="card">
    <h2>Trận Đấu Đang Diễn Ra (Live Battle Monitor)</h2>
    <table><thead><tr><th>Scene</th><th>Chế độ</th><th>Bản đồ</th><th>Tỉ số</th><th>Người chơi</th><th>Thời gian</th></tr></thead>
    <tbody id="t-battles"><tr><td colspan="6" style="color:var(--muted)">Chưa có trận đấu đang chạy.</td></tr></tbody></table>
  </div>

  <div class="card">
    <h2>Bản Đồ Chiến Tranh Lãnh Thổ (15 Thành)</h2>
    <table><thead><tr><th>#</th><th>Tên Thành</th><th>Cấp Bậc</th><th>Quân Đoàn Chiếm Giữ</th><th>Điểm</th></tr></thead>
    <tbody id="t-territories"><tr><td colspan="5" style="color:var(--muted)">Đang tải...</td></tr></tbody></table>
  </div>

  <div class="card">
    <h2>Lịch sử trận đấu gần đây</h2>
    <table><thead><tr><th>Chế độ</th><th>Bản đồ</th><th>Người chơi</th><th>K/D/A</th><th>Kết quả</th></tr></thead>
    <tbody id="t-matches"><tr><td colspan="5" style="color:var(--muted)">Chưa có trận đấu nào.</td></tr></tbody></table>
  </div>
</div>
<script>
function copyText(txt, btn) {
  if (navigator.clipboard) navigator.clipboard.writeText(txt);
  const old = btn.textContent;
  btn.textContent = 'Đã copy!';
  setTimeout(() => { btn.textContent = old; }, 1400);
}
function esc(s){return String(s==null?'':s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));}
let _sandboxState = ${status.sandboxAllTanks ? 'true' : 'false'};
function setAdmMsg(txt, err){const el=document.getElementById('adm-msg');if(!el)return;el.style.color=err?'#f87171':'#4ade80';el.textContent=txt;}
async function admPost(url, body){
  const r = await fetch(url,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body||{})});
  return await r.json();
}
async function admAnnounce(){
  const inp=document.getElementById('adm-ann');
  const msg=(inp&&inp.value||'').trim();
  if(!msg) return setAdmMsg('Vui lòng nhập nội dung thông báo.',true);
  const d=await admPost('/api/admin/announce',{message:msg});
  if(d.ok){if(inp)inp.value='';setAdmMsg('Đã gửi thông báo tới '+d.delivered+' người chơi online!');}else setAdmMsg(d.error||'Lỗi',true);
}
async function admGrant(unlockAll){
  const u=(document.getElementById('adm-user')&&document.getElementById('adm-user').value||'').trim()||'*';
  const payload = unlockAll ? {username:u,unlockAllTanks:true} : {username:u,cash:1000000,golden:1000000,silver:1000000,honor:100000,crystal:100000};
  const d=await admPost('/api/admin/grant',payload);
  if(d.ok){setAdmMsg('Thành công cho '+(d.updated?d.updated.length:0)+' tài khoản!');refresh();}else setAdmMsg(d.error||'Lỗi',true);
}
async function admToggleSandbox(){
  const d=await admPost('/api/admin/sandbox',{enabled:!_sandboxState});
  if(d.ok){_sandboxState=!!d.sandboxAllTanks;setAdmMsg('Sandbox 96 Tank: '+(_sandboxState?'BẬT':'TẮT'));refresh();}else setAdmMsg(d.error||'Lỗi',true);
}
async function admResetWB(){
  const d=await admPost('/api/admin/world-boss/reset',{});
  if(d.ok){setAdmMsg('Đã hồi sinh Boss Thế Giới (Vòng #'+d.worldBoss.roundId+')!');refresh();}else setAdmMsg(d.error||'Lỗi',true);
}
async function admResetRooms(){
  const d=await admPost('/api/admin/reset-rooms',{});
  if(d.ok){setAdmMsg('Đã dọn '+d.clearedRooms+' phòng, '+d.clearedBattles+' trận & '+d.clearedQueues+' hàng chờ!');refresh();}else setAdmMsg(d.error||'Lỗi',true);
}
async function admSetTheme(){
  const sel=document.getElementById('adm-theme');
  const theme=(sel&&sel.value)||'native';
  const d=await admPost('/api/admin/hall-theme',{theme});
  if(d.ok){setAdmMsg('Đã đổi giao diện sảnh sang: '+d.theme);refresh();}else setAdmMsg(d.error||'Lỗi',true);
}
async function refresh() {
  try {
    const r = await fetch('/api/status');
    const d = await r.json();
    document.getElementById('s-online').textContent = d.onlinePlayers.length;
    document.getElementById('s-rooms').textContent = d.activeRooms.length;
    document.getElementById('s-battles').textContent = d.activeBattles.length;
    document.getElementById('s-accounts').textContent = d.totalAccounts;
    document.getElementById('s-guilds').textContent = d.totalGuilds || 0;
    document.getElementById('s-uptime').textContent = d.uptimeSec + 's';
    if (typeof d.sandboxAllTanks === 'boolean') {
      _sandboxState = d.sandboxAllTanks;
      const sb = document.getElementById('adm-sandbox-badge');
      if (sb) {
        sb.textContent = 'Sandbox 96 Tank: ' + (d.sandboxAllTanks ? 'BẬT' : 'TẮT');
        sb.className = 'badge ' + (d.sandboxAllTanks ? 'b-ok' : 'b-room');
      }
    }

    if (d.worldBoss) {
      const pct = d.worldBoss.maxHp > 0 ? Math.max(0, Math.round(d.worldBoss.hp * 100 / d.worldBoss.maxHp)) : 0;
      document.getElementById('s-wbhp').textContent = pct + '%';
      document.getElementById('wb-bar').style.width = pct + '%';
      document.getElementById('wb-label').textContent = 'HP: ' + d.worldBoss.hp.toLocaleString() + ' / ' + d.worldBoss.maxHp.toLocaleString();
    }

    const tp = document.getElementById('t-players');
    tp.innerHTML = d.onlinePlayers.length ? d.onlinePlayers.map(p => {
      const cls = p.state === 'battle' ? 'b-battle' : (p.state === 'room' ? 'b-room' : 'b-ok');
      return '<tr><td><b>'+esc(p.name)+'</b></td><td>Lv.'+p.level+'</td><td>'+p.elo+'</td><td><span class="badge '+cls+'">'+esc(p.state)+'</span></td></tr>';
    }).join('') : '<tr><td colspan="4" style="color:#93a8cc">Chưa có người chơi online.</td></tr>';

    const tr = document.getElementById('t-rooms');
    tr.innerHTML = d.activeRooms.length ? d.activeRooms.map(rm => {
      const cls = rm.inBattle ? 'b-battle' : 'b-room';
      return '<tr><td>#'+rm.roomId+'</td><td>'+esc(rm.name)+(rm.hasPassword?' 🔒':'')+'</td><td>Map '+rm.mapId+'</td><td>'+rm.humans+'+'+rm.bots+'bot/'+rm.maxPlayers+'</td><td><span class="badge '+cls+'">'+(rm.inBattle?'Đang đấu':'Đang chờ')+'</span></td></tr>';
    }).join('') : '<tr><td colspan="5" style="color:#93a8cc">Chưa có phòng nào mở.</td></tr>';

    const trk = document.getElementById('t-rank');
    trk.innerHTML = (d.topPlayers && d.topPlayers.length) ? d.topPlayers.map((p,i) =>
      '<tr><td>#'+(i+1)+'</td><td><b>'+esc(p.name)+'</b></td><td>Lv.'+p.level+'</td><td>'+p.elo+'</td><td>'+p.wins+'</td></tr>'
    ).join('') : '<tr><td colspan="5" style="color:#93a8cc">Chưa có tài khoản.</td></tr>';

    const tg = document.getElementById('t-guilds');
    tg.innerHTML = (d.guilds && d.guilds.length) ? d.guilds.map(g =>
      '<tr><td><b>'+esc(g.guild_name)+'</b></td><td>'+esc(g.guild_leader)+'</td><td>Lv.'+g.guild_level+'</td><td>'+g.guild_number+'/'+g.guild_maxnum+'</td></tr>'
    ).join('') : '<tr><td colspan="4" style="color:#93a8cc">Chưa có Quân Đoàn nào.</td></tr>';

    const tb = document.getElementById('t-battles');
    if (tb) {
      tb.innerHTML = (d.activeBattles && d.activeBattles.length) ? d.activeBattles.map(b => {
        const elapsed = b.startTimeMs ? Math.max(0, Math.floor((Date.now() - b.startTimeMs) / 1000)) : (b.elapsedSec || 0);
        const mm = String(Math.floor(elapsed / 60)).padStart(2, '0');
        const ss = String(elapsed % 60).padStart(2, '0');
        const scoreTxt = b.scoreText || ((b.camp1Score != null && b.camp2Score != null) ? (b.camp1Score + ' - ' + b.camp2Score) : 'Live');
        return '<tr><td>#'+b.sceneId+'</td><td><span class="badge b-battle">'+esc(b.mode || b.name || 'PVP')+'</span></td><td>Map '+b.mapId+'</td><td><b>'+esc(scoreTxt)+'</b></td><td>'+(b.playerCount || 0)+'/'+(b.maxPlayers || 10)+'</td><td>'+mm+':'+ss+'</td></tr>';
      }).join('') : '<tr><td colspan="6" style="color:#93a8cc">Chưa có trận đấu đang chạy.</td></tr>';
    }

    const tt = document.getElementById('t-territories');
    if (tt) {
      tt.innerHTML = (d.territories && d.territories.length) ? d.territories.map(c =>
        '<tr><td>#'+c.slot+'</td><td><b>'+esc(c.name)+'</b></td><td>'+esc(c.levelName || ('Lv.'+c.level))+'</td><td>'+(c.guildName?'<span class="badge b-ok">'+esc(c.guildName)+'</span>':'<span style="color:#93a8cc">Quân Thủ Thành NPC</span>')+'</td><td>'+(c.score||0)+'</td></tr>'
      ).join('') : '<tr><td colspan="5" style="color:#93a8cc">Chưa có dữ liệu.</td></tr>';
    }
    if (d.hallTheme) {
      const sel = document.getElementById('adm-theme');
      if (sel && sel.value !== d.hallTheme) sel.value = d.hallTheme;
    }

    const tm = document.getElementById('t-matches');
    tm.innerHTML = (d.recentMatches && d.recentMatches.length) ? d.recentMatches.map(m =>
      '<tr><td>'+esc(m.mode)+'</td><td>Map '+m.mapId+'</td><td>'+esc(m.playerName)+' ('+m.playerCount+'P)</td><td>'+m.kills+'/'+m.deaths+'/'+m.assists+'</td><td><span class="badge '+(m.won?'b-win':'b-lose')+'">'+(m.won?'THẮNG':'THUA')+'</span></td></tr>'
    ).join('') : '<tr><td colspan="5" style="color:#93a8cc">Chưa có trận đấu nào.</td></tr>';
  } catch (_) {}
}
refresh();
setInterval(refresh, 4000);
</script>
</body></html>`;
}

// ---- Local Web Recharge & VIP Test Portal (/recharge, /nap, /topup, /api/recharge/*) ----
function buildRechargeAccountView(acc, store, roomManager) {
  const now = nowSec();
  const todayMid = vnMidnightSec();
  const vipPts = Math.max(0, Math.floor(Number(acc.vipPoints || 0)));
  const vipLevel =
    store && typeof store.computeVipLevel === 'function' ? store.computeVipLevel(vipPts) : computeVipLevel(vipPts);
  const vipEndTime = Math.max(0, Math.floor(Number(acc.vipEndTime || 0)));
  const superVipEndTime = Math.max(0, Math.floor(Number(acc.superVipEndTime || 0)));
  const vipDaysLeft = vipEndTime > now ? Math.ceil((vipEndTime - now) / 86400) : 0;
  const superVipDaysLeft = superVipEndTime > now ? Math.ceil((superVipEndTime - now) / 86400) : 0;
  const prevVipPoints = vipLevel > 0 ? VIP_THRESHOLDS[vipLevel - 1] : 0;
  const nextVipLevel = vipLevel < VIP_THRESHOLDS.length ? vipLevel + 1 : VIP_THRESHOLDS.length;
  const nextVipPoints = vipLevel < VIP_THRESHOLDS.length ? VIP_THRESHOLDS[vipLevel] : VIP_THRESHOLDS[VIP_THRESHOLDS.length - 1];
  const cbTimes = Math.max(0, Math.floor(Number((acc.cashback && acc.cashback.times) || 0)));
  const monthCardDaysLeft = cbTimes > todayMid ? Math.ceil((cbTimes - todayMid) / 86400) : 0;
  const st = acc.stages || {};
  const reaped = Array.isArray(st.reaped) ? st.reaped : [];
  const cleared = st.cleared && typeof st.cleared === 'object' ? st.cleared : {};
  const firstChargeCleared = Boolean(st.firstChargeCleared || reaped.includes(1400) || cleared['1400']);
  const firstChargeReady = !firstChargeCleared && (Number(acc.firstChargeCount || 0) > 0 || Boolean(st.firstChargeReady));
  const growthFundActive = Number((acc.limits && acc.limits['1018']) || 0) > 0;
  const online = Boolean(roomManager && typeof roomManager.getOnlineSession === 'function' && roomManager.getOnlineSession(acc.accountOid));
  const history = Array.isArray(acc.rechargeHistory) ? acc.rechargeHistory.slice(0, 30) : [];

  return {
    oid: acc.accountOid,
    username: acc.username,
    name: acc.name,
    level: Number(acc.level || 1),
    online,
    cash: Number((acc.currency && acc.currency.m_iCash) || 0),
    golden: Number((acc.currency && acc.currency.m_iGolden) || 0),
    silver: Number((acc.currency && acc.currency.m_iSilver) || 0),
    vipLevel,
    vipPoints: vipPts,
    vipPointsAddToday: Math.max(0, Math.floor(Number(acc.vipPointsAddToday || 0))),
    vipEndTime,
    vipDaysLeft,
    superVipEndTime,
    superVipDaysLeft,
    prevVipPoints,
    nextVipLevel,
    nextVipPoints,
    totalChargeCash: Math.max(0, Math.floor(Number(acc.totalChargeCash || 0))),
    firstChargeCount: Math.max(0, Math.floor(Number(acc.firstChargeCount || 0))),
    firstChargeReady,
    firstChargeCleared,
    monthCardDaysLeft,
    growthFundActive,
    rechargeHistory: history,
  };
}

function resolveRechargeAccess(req, parsed, body, store, roomManager, tokenAcc = null) {
  const local = isLocalhostRequest(req);
  const cookieAcc = store.resolveHttpSession(req.headers.cookie) || tokenAcc;
  const reqOid = Number((body && body.oid) || parsed.searchParams.get('oid') || 0);
  const reqAccStr = String((body && (body.account || body.username)) || parsed.searchParams.get('account') || parsed.searchParams.get('username') || '').trim();

  let target = null;
  if (reqOid > 0) target = store.getAccountById(reqOid);
  if (!target && reqAccStr) {
    target = store.getAccountByUsername(reqAccStr) || store.getAccountByName(reqAccStr) || store.getAccountById(Number(reqAccStr));
  }

  if (local) {
    if (!target) {
      target =
        cookieAcc ||
        (roomManager && typeof roomManager.getFirstOnlineAccount === 'function' ? roomManager.getFirstOnlineAccount() : null) ||
        store.getAllAccounts()[0] ||
        null;
    }
    return { ok: true, isLocalhost: true, account: target };
  }

  // Non-localhost (LAN/WAN friends): require authenticated bb_session cookie or valid recharge token
  if (!cookieAcc) {
    return { ok: false, status: 401, error: 'Vui lòng mở trang nạp từ nút Nạp Tiền trong game (hoặc đăng nhập lại).' };
  }
  if (target && target.accountOid !== cookieAcc.accountOid) {
    return { ok: false, status: 403, error: 'Bạn chỉ có thể nạp cho tài khoản đang đăng nhập của mình.' };
  }
  return { ok: true, isLocalhost: false, account: cookieAcc };
}

function renderRechargePortalHtml({ host, port, initialAccount = '', initialOid = 0 }) {
  const safeInitAcc = JSON.stringify(String(initialAccount || ''));
  const safeInitOid = Number(initialOid) || 0;
  return `<!doctype html>
<html lang="vi">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>BangBang Classic — Cổng Nạp Tiền &amp; Test VIP</title>
<style>
  :root{--bg:#090f1d;--card:#121b2f;--card2:#0d1526;--line:#233554;--text:#e8f0ff;--muted:#8fa6cc;--gold:#facc15;--amber:#f59e0b;--cyan:#38bdf8;--green:#4ade80;--red:#f87171;--purple:#c084fc}
  *{box-sizing:border-box}
  body{margin:0;font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;background:radial-gradient(circle at top,#162442 0%,var(--bg) 60%);color:var(--text);padding:20px;line-height:1.5;min-height:100vh}
  .wrap{max-width:1100px;margin:0 auto}
  .topbar{display:flex;flex-wrap:wrap;align-items:center;gap:12px;justify-content:space-between;margin-bottom:18px}
  .brand{display:flex;align-items:center;gap:10px}
  .brand h1{margin:0;font-size:24px;background:linear-gradient(90deg,#fef08a,#f59e0b,#38bdf8);-webkit-background-clip:text;-webkit-text-fill-color:transparent}
  .tag{font-size:11px;font-weight:700;padding:3px 9px;border-radius:999px;background:rgba(250,204,21,.15);color:var(--gold);border:1px solid rgba(250,204,21,.35)}
  .nav-actions{display:flex;align-items:center;gap:10px;flex-wrap:wrap}
  .btn-link{text-decoration:none;color:var(--text);background:var(--card);border:1px solid var(--line);padding:7px 12px;border-radius:8px;font-size:13px}
  .btn-link:hover{border-color:var(--cyan);color:var(--cyan)}
  select,input{background:#09101f;color:var(--text);border:1px solid var(--line);border-radius:8px;padding:8px 11px;font-size:14px}
  select:focus,input:focus{outline:none;border-color:var(--cyan)}
  .card{background:var(--card);border:1px solid var(--line);border-radius:14px;padding:18px;margin-bottom:16px;box-shadow:0 8px 24px rgba(0,0,0,.28)}
  .card h2{margin:0 0 12px;font-size:16px;color:var(--gold);display:flex;align-items:center;justify-content:space-between;gap:8px}
  .hero{display:grid;grid-template-columns:1.3fr 1fr;gap:16px;align-items:center}
  @media(max-width:820px){.hero{grid-template-columns:1fr}}
  .player-head{display:flex;align-items:center;gap:12px;flex-wrap:wrap}
  .vip-pill{display:inline-flex;align-items:center;gap:6px;background:linear-gradient(135deg,#f59e0b,#b45309);color:#090f1d;font-weight:800;font-size:15px;padding:4px 12px;border-radius:999px;box-shadow:0 0 14px rgba(245,158,11,.4)}
  .vip-pill.svip{background:linear-gradient(135deg,#fde047,#ec4899,#8b5cf6);color:#fff}
  .status-dot{display:inline-flex;align-items:center;gap:6px;font-size:12px;font-weight:600;padding:3px 10px;border-radius:999px}
  .status-on{background:rgba(74,222,128,.15);color:var(--green);border:1px solid rgba(74,222,128,.35)}
  .status-off{background:rgba(148,163,184,.14);color:var(--muted);border:1px solid rgba(148,163,184,.25)}
  .prog-wrap{margin-top:12px}
  .prog-meta{display:flex;justify-content:space-between;font-size:12px;color:var(--muted);margin-bottom:5px}
  .prog-bar{height:12px;background:#09101f;border-radius:999px;overflow:hidden;border:1px solid var(--line)}
  .prog-fill{height:100%;background:linear-gradient(90deg,#f59e0b,#facc15,#4ade80);transition:width .35s ease}
  .stats-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(135px,1fr));gap:10px}
  .mini{background:var(--card2);border:1px solid var(--line);border-radius:10px;padding:10px 12px}
  .mini .k{font-size:11px;color:var(--muted);text-transform:uppercase;letter-spacing:.04em}
  .mini .v{font-size:18px;font-weight:700;margin-top:2px;color:var(--text)}
  .mini .v.gold{color:var(--gold)} .mini .v.cyan{color:var(--cyan)} .mini .v.green{color:var(--green)} .mini .v.purple{color:var(--purple)}
  .pack-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(160px,1fr));gap:10px}
  .pack-btn{cursor:pointer;background:linear-gradient(180deg,#182744,#101a2e);border:1px solid #2b4470;border-radius:11px;padding:12px;color:var(--text);text-align:left;transition:.16s transform,.16s border-color,.16s box-shadow}
  .pack-btn:hover{transform:translateY(-2px);border-color:var(--gold);box-shadow:0 6px 16px rgba(250,204,21,.18)}
  .pack-btn:disabled{opacity:.5;cursor:not-allowed;transform:none}
  .pack-xu{font-size:19px;font-weight:800;color:var(--gold)}
  .pack-sub{font-size:12px;color:var(--cyan);margin-top:3px}
  .custom-row{display:flex;gap:10px;margin-top:12px;flex-wrap:wrap;align-items:center}
  .btn-primary{cursor:pointer;background:linear-gradient(135deg,#f59e0b,#d97706);color:#090f1d;font-weight:800;border:none;border-radius:9px;padding:9px 18px;font-size:14px}
  .btn-primary:hover{filter:brightness(1.08)}
  .btn-cyan{cursor:pointer;background:linear-gradient(135deg,#0284c7,#0369a1);color:#fff;font-weight:700;border:1px solid #38bdf8;border-radius:9px;padding:10px 16px;font-size:13px}
  .btn-purple{cursor:pointer;background:linear-gradient(135deg,#9333ea,#6d28d9);color:#fff;font-weight:700;border:1px solid #c084fc;border-radius:9px;padding:10px 16px;font-size:13px}
  .btn-green{cursor:pointer;background:linear-gradient(135deg,#16a34a,#15803d);color:#fff;font-weight:700;border:1px solid #4ade80;border-radius:9px;padding:10px 16px;font-size:13px}
  .btn-danger{cursor:pointer;background:linear-gradient(135deg,#991b1b,#7f1d1d);color:#fee2e2;font-weight:700;border:1px solid #f87171;border-radius:9px;padding:10px 16px;font-size:13px}
  .vip-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:9px}
  .vip-card{cursor:pointer;background:var(--card2);border:1px solid var(--line);border-radius:10px;padding:10px 11px;color:var(--text);text-align:left;transition:.15s}
  .vip-card:hover{border-color:var(--gold);transform:translateY(-2px)}
  .vip-card.reached{border-color:rgba(74,222,128,.45);background:rgba(22,101,52,.18)}
  .vip-card .vt{display:flex;justify-content:space-between;align-items:center;font-weight:800;font-size:14px;color:var(--gold)}
  .vip-card.reached .vt{color:var(--green)}
  .vip-card .vp{font-size:12px;color:var(--muted);margin-top:2px}
  .vip-card .vn{font-size:11px;color:var(--cyan);margin-top:4px;font-weight:600}
  .perk-row{display:flex;flex-wrap:wrap;gap:10px;align-items:center}
  .toast{display:none;padding:12px 15px;border-radius:10px;margin-bottom:14px;font-size:14px;font-weight:600}
  .toast.ok{display:block;background:rgba(22,163,74,.18);border:1px solid rgba(74,222,128,.45);color:#bbf7d0}
  .toast.err{display:block;background:rgba(185,28,28,.2);border:1px solid rgba(248,113,113,.45);color:#fecaca}
  table{width:100%;border-collapse:collapse;font-size:13px}
  th,td{text-align:left;padding:8px 10px;border-bottom:1px solid var(--line)}
  th{color:var(--muted);font-weight:600}
  .note{font-size:12px;color:var(--muted);margin-top:8px}
</style>
</head>
<body>
<div class="wrap">
  <div class="topbar">
    <div class="brand">
      <h1>⚡ BangBang — Cổng Nạp Tiền &amp; Test VIP</h1>
      <span class="tag">LOCAL / LAN SANDBOX</span>
    </div>
    <div class="nav-actions">
      <label id="acc-wrap" style="display:none;font-size:13px;color:var(--muted)">
        Tài khoản:
        <select id="acc-sel" onchange="onSelectAccount()"></select>
      </label>
      <a class="btn-link" href="/">← Dashboard Server</a>
    </div>
  </div>

  <div id="toast" class="toast"></div>

  <div class="card">
    <div class="hero">
      <div>
        <div class="player-head">
          <div style="font-size:21px;font-weight:800" id="p-name">Đang tải...</div>
          <span class="vip-pill" id="p-vip">VIP 0</span>
          <span class="status-dot status-off" id="p-online">● Offline</span>
        </div>
        <div style="font-size:13px;color:var(--muted);margin-top:4px" id="p-sub">Tài khoản: — · OID: — · Cấp: —</div>
        <div class="prog-wrap">
          <div class="prog-meta">
            <span id="p-prog-left">Điểm VIP: 0</span>
            <span id="p-prog-right">Cần thêm 10 điểm → VIP 1</span>
          </div>
          <div class="prog-bar"><div class="prog-fill" id="p-prog-fill" style="width:0%"></div></div>
        </div>
      </div>
      <div class="stats-grid">
        <div class="mini"><div class="k">Xu hiện có</div><div class="v gold" id="s-cash">0</div></div>
        <div class="mini"><div class="k">Xu Khóa</div><div class="v cyan" id="s-silver">0</div></div>
        <div class="mini"><div class="k">Bạc</div><div class="v" id="s-golden">0</div></div>
        <div class="mini"><div class="k">Tổng Xu đã nạp</div><div class="v green" id="s-total">0</div></div>
        <div class="mini"><div class="k">Nạp hôm nay</div><div class="v cyan" id="s-today">0</div></div>
        <div class="mini"><div class="k">Quà Nạp Đầu</div><div class="v" id="s-fc">—</div></div>
        <div class="mini"><div class="k">Thẻ Tháng</div><div class="v purple" id="s-mc">—</div></div>
        <div class="mini"><div class="k">Super VIP</div><div class="v gold" id="s-svip">—</div></div>
      </div>
    </div>
  </div>

  <div class="card">
    <h2>💰 Gói Nạp Xu Nhanh <span style="font-size:12px;color:var(--muted);font-weight:500">Tỷ lệ chuẩn: 1 Xu = 1 Điểm VIP · Đẩy realtime vào game ngay lập tức</span></h2>
    <div class="pack-grid" id="pack-grid"></div>
    <div class="custom-row">
      <input id="custom-xu" type="number" min="1" max="10000000" step="100" placeholder="Nhập số Xu tùy chỉnh (vd: 3500)" style="width:260px">
      <button class="btn-primary" onclick="topupCustom()">Nạp Xu Tùy Chỉnh</button>
    </div>
  </div>

  <div class="card">
    <h2>👑 Nạp Nhanh Theo Mốc VIP (VIP 1 → VIP 12) <span style="font-size:12px;color:var(--muted);font-weight:500">Bấm mốc bất kỳ để nạp đúng số Xu &amp; Điểm VIP lên bậc đó</span></h2>
    <div class="vip-grid" id="vip-grid"></div>
  </div>

  <div class="card">
    <h2>🎁 Gói Đặc Quyền &amp; Công Cụ Test VIP</h2>
    <div class="perk-row">
      <button class="btn-cyan" onclick="doTopup({buyMonthCard:true}, 'Mua Thẻ Tháng (+30 ngày)')">📅 Mua Thẻ Tháng (+30 ngày)</button>
      <button class="btn-purple" onclick="doTopup({addSuperVipDays:30}, 'Kích hoạt Super VIP (+30 ngày)')">⭐ Kích hoạt Super VIP (+30 ngày)</button>
      <button class="btn-green" onclick="doTopup({buyGrowthFund:true}, 'Kích hoạt Quỹ Trưởng Thành')">📈 Kích hoạt Quỹ Trưởng Thành</button>
      <button class="btn-danger" onclick="doResetVip()">🔄 Reset VIP &amp; Lịch sử nạp về VIP 0</button>
    </div>
    <div class="note">Mẹo test: Bấm <b>Reset VIP về VIP 0</b> rồi thử nạp từng mốc <b>VIP 1 → VIP 12</b> — thanh Xu, huy hiệu VIP, Quà Nạp Đầu, Tích Lũy Nạp &amp; Quà Cấp VIP trong game sẽ tự động cập nhật ngay lập tức không cần đăng nhập lại!</div>
  </div>

  <div class="card">
    <h2>📜 Lịch Sử Giao Dịch Nạp Thử</h2>
    <table>
      <thead><tr><th>Thời gian</th><th>Gói / Thao tác</th><th>+Xu</th><th>+Điểm VIP</th><th>VIP sau nạp</th><th>Đồng bộ Game</th></tr></thead>
      <tbody id="hist-body"><tr><td colspan="6" style="color:var(--muted)">Chưa có giao dịch nạp thử nào.</td></tr></tbody>
    </table>
  </div>
</div>

<script>
const INIT_ACCOUNT = ${safeInitAcc};
const INIT_OID = ${safeInitOid};
const QUICK_PACKS = [100, 500, 1000, 2000, 5000, 10000, 20000, 50000];
let curAccount = INIT_ACCOUNT;
let curOid = INIT_OID;
let lastData = null;

function fmt(n){ return Number(n || 0).toLocaleString('vi-VN'); }
function esc(s){ return String(s == null ? '' : s).replace(/[&<>"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c])); }
function showToast(msg, isErr){
  const el = document.getElementById('toast');
  el.className = 'toast ' + (isErr ? 'err' : 'ok');
  el.textContent = msg;
}
function renderPacks(){
  document.getElementById('pack-grid').innerHTML = QUICK_PACKS.map(v =>
    '<button class="pack-btn" onclick="doTopup({xu:'+v+'}, \\'Gói '+fmt(v)+' Xu\\')">' +
      '<div class="pack-xu">+' + fmt(v) + ' Xu</div>' +
      '<div class="pack-sub">+' + fmt(v) + ' Điểm VIP · Tích lũy nạp</div>' +
    '</button>'
  ).join('');
}
function renderAll(d){
  lastData = d;
  if (d.isLocalhost && Array.isArray(d.accounts) && d.accounts.length > 0) {
    const wrap = document.getElementById('acc-wrap');
    const sel = document.getElementById('acc-sel');
    wrap.style.display = 'inline-block';
    sel.innerHTML = d.accounts.map(a =>
      '<option value="' + a.oid + '"' + (d.account && a.oid === d.account.oid ? ' selected' : '') + '>' +
        esc(a.name) + ' (' + esc(a.username) + ')' + (a.online ? ' ● ON' : '') + ' — VIP ' + a.vipLevel +
      '</option>'
    ).join('');
  }
  const a = d.account;
  if (!a) {
    document.getElementById('p-name').textContent = 'Chưa có tài khoản nào';
    return;
  }
  curOid = a.oid;
  curAccount = a.username;
  document.getElementById('p-name').textContent = a.name;
  document.getElementById('p-sub').textContent = 'Tài khoản: ' + a.username + ' · OID: ' + a.oid + ' · Cấp nhân vật: Lv.' + a.level;
  const vp = document.getElementById('p-vip');
  vp.textContent = (a.superVipDaysLeft > 0 ? '★ SUPER VIP ' : 'VIP ') + a.vipLevel;
  vp.className = 'vip-pill' + (a.superVipDaysLeft > 0 ? ' svip' : '');
  const on = document.getElementById('p-online');
  on.textContent = a.online ? '● Online trong game (Realtime WS)' : '● Offline (Lưu vào tài khoản)';
  on.className = 'status-dot ' + (a.online ? 'status-on' : 'status-off');

  const thresholds = d.vipThresholds || [10,250,500,2000,7000,15000,40000,70000,100000,150000,200000,300000];
  const isMax = a.vipLevel >= thresholds.length;
  const pct = isMax ? 100 : Math.min(100, Math.max(0, Math.round(((a.vipPoints - a.prevVipPoints) / Math.max(1, a.nextVipPoints - a.prevVipPoints)) * 100)));
  document.getElementById('p-prog-left').textContent = 'Điểm VIP: ' + fmt(a.vipPoints) + (isMax ? ' (MAX VIP 12)' : ' / ' + fmt(a.nextVipPoints));
  document.getElementById('p-prog-right').textContent = isMax ? 'Đã đạt cấp VIP tối đa!' : ('Cần thêm ' + fmt(Math.max(0, a.nextVipPoints - a.vipPoints)) + ' điểm → VIP ' + a.nextVipLevel);
  document.getElementById('p-prog-fill').style.width = pct + '%';

  document.getElementById('s-cash').textContent = fmt(a.cash);
  document.getElementById('s-silver').textContent = fmt(a.silver);
  document.getElementById('s-golden').textContent = fmt(a.golden);
  document.getElementById('s-total').textContent = fmt(a.totalChargeCash);
  document.getElementById('s-today').textContent = fmt(a.vipPointsAddToday);
  document.getElementById('s-fc').textContent = a.firstChargeCleared ? 'Đã nhận' : (a.firstChargeReady ? 'Sẵn sàng nhận!' : 'Chưa nạp');
  document.getElementById('s-fc').style.color = a.firstChargeReady ? '#4ade80' : (a.firstChargeCleared ? '#8fa6cc' : '#facc15');
  document.getElementById('s-mc').textContent = a.monthCardDaysLeft > 0 ? ('Còn ' + a.monthCardDaysLeft + ' ngày') : 'Chưa kích hoạt';
  document.getElementById('s-svip').textContent = a.superVipDaysLeft > 0 ? ('Còn ' + a.superVipDaysLeft + ' ngày') : 'Chưa kích hoạt';

  document.getElementById('vip-grid').innerHTML = thresholds.map((need, idx) => {
    const lv = idx + 1;
    const reached = a.vipPoints >= need;
    const diff = Math.max(0, need - a.vipPoints);
    return '<button class="vip-card' + (reached ? ' reached' : '') + '" onclick="doTopup({targetVipLevel:'+lv+'}, \\'Lên VIP '+lv+'\\')">' +
      '<div class="vt"><span>VIP ' + lv + '</span><span>' + (reached ? '✓' : '↑') + '</span></div>' +
      '<div class="vp">Mốc: ' + fmt(need) + ' điểm</div>' +
      '<div class="vn">' + (reached ? 'Đã đạt mốc' : ('+' + fmt(diff) + ' Xu → VIP ' + lv)) + '</div>' +
    '</button>';
  }).join('');

  const hb = document.getElementById('hist-body');
  if (Array.isArray(a.rechargeHistory) && a.rechargeHistory.length) {
    hb.innerHTML = a.rechargeHistory.map(h => {
      const dt = new Date((h.at || 0) * 1000).toLocaleTimeString('vi-VN');
      return '<tr><td>' + esc(dt) + '</td><td>' + esc(h.label || '') + '</td><td style="color:var(--gold)">' + (h.xu > 0 ? '+' + fmt(h.xu) : '0') + '</td><td style="color:var(--cyan)">' + (h.vipPoints > 0 ? '+' + fmt(h.vipPoints) : (h.reset ? 'Reset 0' : '0')) + '</td><td><b>VIP ' + Number(h.vipAfter || 0) + '</b></td><td>' + (h.pushedOnline ? '<span style="color:var(--green)">✓ Đã đẩy vào game</span>' : '<span style="color:var(--muted)">Lưu offline</span>') + '</td></tr>';
    }).join('');
  } else {
    hb.innerHTML = '<tr><td colspan="6" style="color:var(--muted)">Chưa có giao dịch nạp thử nào.</td></tr>';
  }
}
async function loadStatus(){
  const qs = new URLSearchParams();
  if (curOid > 0) qs.set('oid', String(curOid));
  else if (curAccount) qs.set('account', curAccount);
  try {
    const r = await fetch('/api/recharge/status?' + qs.toString(), { credentials: 'same-origin' });
    const d = await r.json();
    if (!d.ok) return showToast(d.error || 'Không tải được thông tin tài khoản.', true);
    renderAll(d);
  } catch (e) {
    showToast('Lỗi kết nối tới server: ' + e.message, true);
  }
}
function onSelectAccount(){
  const sel = document.getElementById('acc-sel');
  curOid = Number(sel.value) || 0;
  curAccount = '';
  loadStatus();
}
function topupCustom(){
  const val = Math.floor(Number(document.getElementById('custom-xu').value || 0));
  if (!Number.isFinite(val) || val < 1 || val > 10000000) {
    return showToast('Vui lòng nhập số Xu hợp lệ (1 – 10.000.000).', true);
  }
  doTopup({ xu: val }, 'Nạp tùy chỉnh ' + fmt(val) + ' Xu');
}
async function doTopup(payload, label){
  const body = Object.assign({}, payload, curOid > 0 ? { oid: curOid } : { account: curAccount }, { label });
  try {
    const r = await fetch('/api/recharge/topup', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    const d = await r.json();
    if (!d.ok) return showToast(d.error || 'Nạp thất bại.', true);
    showToast(d.message || 'Nạp thành công!', false);
    if (lastData && d.account) {
      lastData.account = d.account;
      renderAll(lastData);
    }
    loadStatus();
  } catch (e) {
    showToast('Lỗi gửi yêu cầu nạp: ' + e.message, true);
  }
}
async function doResetVip(){
  if (!confirm('Đặt lại VIP, điểm VIP, Quà Nạp Đầu, Tích Lũy Nạp & Thẻ Tháng về 0 để test lại từ VIP 0?')) return;
  const body = curOid > 0 ? { oid: curOid } : { account: curAccount };
  try {
    const r = await fetch('/api/recharge/reset-vip', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    const d = await r.json();
    if (!d.ok) return showToast(d.error || 'Reset thất bại.', true);
    showToast(d.message || 'Đã reset VIP về 0!', false);
    loadStatus();
  } catch (e) {
    showToast('Lỗi reset VIP: ' + e.message, true);
  }
}
renderPacks();
try {
  const u = new URL(window.location.href);
  if (u.searchParams.has('rtoken')) {
    u.searchParams.delete('rtoken');
    window.history.replaceState({}, '', u.pathname + (u.search ? u.search : ''));
  }
} catch (_) {}
loadStatus();
setInterval(loadStatus, 6000);
</script>
</body>
</html>`;
}

function createHttpHandler({ host, port, publicDir, store, roomManager, getGameData, startedAtMs }) {
  const rechargeTokens = new Map();
  const authRateMap = new Map();

  const resolveRechargeToken = (rawToken, consume = false) => {
    const tok = String(rawToken || '').trim();
    if (!tok) return null;
    const rec = rechargeTokens.get(tok);
    if (!rec) return null;
    if (rec.expiresAt <= Date.now()) {
      rechargeTokens.delete(tok);
      return null;
    }
    if (consume) rechargeTokens.delete(tok);
    return store.getAccountById(rec.accountOid);
  };

  return async function handleHttpRequest(req, res) {
    const reqHost = req.headers.host || `${host}:${port}`;
    let parsed;
    try {
      parsed = new URL(req.url, `http://${reqHost}`);
    } catch (_) {
      res.writeHead(400);
      res.end('Bad Request');
      return;
    }
    const pathname = parsed.pathname;
    const lowerPath = pathname.toLowerCase();
    const gameData = typeof getGameData === 'function' ? getGameData() : null;

    if (req.method === 'OPTIONS') {
      res.writeHead(204, {
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type, Cookie, X-Client-Instance, Authorization',
      });
      res.end();
      return;
    }

    try {
    // -------------------------------------------------------------------------
    // 1. Auth API (/api/auth)
    // -------------------------------------------------------------------------
    if (pathname === '/api/auth' && req.method === 'POST') {
      const rl = checkRateLimit(authRateMap, `auth:${getClientIpKey(req)}`, 120, 60000);
      if (!rl.ok) {
        return sendJson(
          res,
          429,
          { ok: false, code: 'RATE_LIMITED', error: 'Quá nhiều lần đăng nhập, vui lòng thử lại sau giây lát.' },
          { 'Retry-After': String(rl.retryAfterSec) }
        );
      }
      const body = await readJsonBody(req);
      let account = null;

      if (body.resume) {
        const oldResume = String(body.resume);
        account = store.resolveResumeToken(oldResume);
        if (!account) {
          return sendJson(res, 401, {
            ok: false,
            code: 'RESUME_EXPIRED',
            error: 'Phiên nối lại đã hết hạn, vui lòng đăng nhập lại.',
          });
        }
        // Rotate single-use resume token so old tokens cannot accumulate or replay
        if (typeof store.revokeResumeToken === 'function') {
          store.revokeResumeToken(oldResume);
        } else if (store.resumeTokens && typeof store.resumeTokens.delete === 'function') {
          store.resumeTokens.delete(oldResume);
        }
      } else {
        const username = String(body.username || '').trim();
        const password = String(body.password != null ? body.password : '');
        const authRes = store.authenticate(username, password, { autoCreate: false });
        if (!authRes.ok) {
          const codeNum = authRes.code === 'BAD_PASSWORD' || authRes.code === 'NOT_FOUND' ? 401 : 400;
          return sendJson(res, codeNum, { ok: false, error: authRes.error, code: authRes.code });
        }
        account = authRes.account;
      }

      const rawBan = Math.max(0, Number(account.accountBanUntil || 0));
      const banUntil = rawBan > 1e12 ? Math.floor(rawBan / 1000) : rawBan;
      if (banUntil > nowSec()) {
        const leftMin = Math.max(1, Math.ceil((banUntil - nowSec()) / 60));
        return sendJson(res, 403, {
          ok: false,
          code: 'ACCOUNT_BANNED',
          banUntil,
          error: `Tài khoản đang bị khóa (còn khoảng ${leftMin} phút).`,
        });
      }

      const { authToken, resumeToken, sessionCookie } = store.issueAuthTokens(account);
      console.log(`[HTTP] /api/auth OK -> ${account.username} (oid=${account.accountOid})`);
      return sendJson(
        res,
        200,
        {
          ok: true,
          authToken,
          resumeToken,
          account: { username: account.username, name: account.name },
        },
        {
          'Set-Cookie': buildSessionCookieHeader(req, sessionCookie),
        }
      );
    }

    // -------------------------------------------------------------------------
    // 2. Register APIs (/api/register/*)
    // -------------------------------------------------------------------------
    if (pathname === '/api/register/status') {
      return sendJson(res, 200, {
        ok: true,
        state: 'open',
        open: true,
        email: false,
        quiz: false,
        regcode: false,
        captcha: false,
        left: 999,
        cap: 1000,
      });
    }
    if (pathname === '/api/register/captcha') {
      return sendJson(res, 200, {
        ok: true,
        id: `cap-${Date.now()}`,
        png: CAPTCHA_PNG_B64,
        email: false,
        quiz: false,
        regcode: false,
      });
    }
    if (pathname === '/api/register/email-code' && req.method === 'POST') {
      const body = await readJsonBody(req);
      return sendJson(res, 200, { ok: true, to: String(body.email || 'local@lan'), ttl: 600, resend: 30 });
    }
    if (pathname === '/api/register/quiz-rooms') {
      return sendJson(res, 200, {
        ok: true,
        count: 1,
        pass: 1,
        levels: ['Dễ', 'Vừa', 'Khó'],
        groups: [{ g: 'game', tab: 'LOẠN CHIẾN', count: 1, pass: 1 }],
        rooms: [{ id: 'local', g: 'game', n: 'BangBang LAN', l: [1, 1, 1] }],
        on: {},
        full: {},
      });
    }
    if (pathname === '/api/register/quiz' && req.method === 'POST') {
      return sendJson(res, 200, {
        ok: true,
        id: `quiz-${Date.now()}`,
        pass: 1,
        room: 'local',
        lv: 0,
        items: [{ s: 'BangBang', q: 'Bạn sẵn sàng chơi BangBang LAN chưa?', a: ['Sẵn sàng!', 'Rất sẵn sàng!'] }],
      });
    }
    if (pathname === '/api/register/quiz-check' && req.method === 'POST') {
      return sendJson(res, 200, {
        ok: true,
        pass: true,
        score: 1,
        need: 1,
        total: 1,
        token: `qt-${Date.now()}`,
      });
    }
    if (pathname === '/api/register' && req.method === 'POST') {
      const rl = checkRateLimit(authRateMap, `register:${getClientIpKey(req)}`, 60, 60000);
      if (!rl.ok) {
        return sendJson(
          res,
          429,
          { ok: false, code: 'RATE_LIMITED', error: 'Quá nhiều yêu cầu đăng ký, vui lòng thử lại sau giây lát.' },
          { 'Retry-After': String(rl.retryAfterSec) }
        );
      }
      const body = await readJsonBody(req);
      const username = String(body.username || '').trim();
      const password = String(body.password || '');
      if (!/^[a-z0-9_]{4,20}$/.test(username)) {
        return sendJson(res, 400, {
          ok: false,
          code: 'BAD_USERNAME',
          error: 'Tên tài khoản chỉ gồm chữ thường, số, dấu gạch dưới (4-20 ký tự).',
        });
      }
      if (password.length < 6) {
        return sendJson(res, 400, {
          ok: false,
          code: 'BAD_PASSWORD',
          error: 'Mật khẩu cần ít nhất 6 ký tự.',
        });
      }
      const created = store.createAccount(username, password, { fromRegister: true });
      if (!created.ok) {
        return sendJson(res, 409, { ok: false, code: created.code, error: created.error });
      }
      console.log(`[HTTP] /api/register OK -> ${created.account.username} (oid=${created.account.accountOid})`);
      return sendJson(res, 200, {
        ok: true,
        username: created.account.username,
        account: { username: created.account.username, name: created.account.name, hasChar: created.account.hasChar },
      });
    }

    // -------------------------------------------------------------------------
    // 3. Shop Catalog XML Endpoints (case-insensitive PHP routes)
    // -------------------------------------------------------------------------
    if (lowerPath === '/goodsshopquery.php') {
      const gt = Number(parsed.searchParams.get('gt') || 1);
      const st = Number(parsed.searchParams.get('st') || 1);
      let list = [];
      if (gameData && typeof gameData.getShopGoods === 'function') {
        list = gameData.getShopGoods(gt, st) || [];
      }
      if (!list.length) {
        list = buildFallbackShopGoods(store, gt, st);
      }
      return sendXml(res, 200, buildShopXml(list));
    }

    if (lowerPath === '/goodsshopquickquery.php') {
      const tid = Number(parsed.searchParams.get('tid') || 0);
      // Special guild cards & guild donation items (8000001 Xu donate + 8000002 Bạc donate)
      if (GUILD_CARD_IDS.has(tid) || GUILD_DONATION_ITEMS.has(tid)) {
        const isDonate = GUILD_DONATION_ITEMS.has(tid);
        return sendXml(
          res,
          200,
          buildShopXml([
            {
              goodsId: 400000000 + tid,
              firstLabel: 100,
              secondLabel: 0,
              goodsType: 4,
              templateOid: tid,
              coinType: isDonate ? 1 : 2,
              price1: isDonate ? 10 : tid === 2600007 ? 50000 : 10000,
              coinType2: isDonate ? 2 : 0,
              price2_1: isDonate ? 100 : 0,
              count1: 0,
              canUseGift: 0,
            },
          ])
        );
      }
      let list = [];
      if (tid > 0 && gameData && typeof gameData.getShopGoodsByTemplate === 'function') {
        list = gameData.getShopGoodsByTemplate(tid) || [];
      }
      if (!list.length && tid === 2003170) {
        // Vé may mắn (Lucky Wheel ticket) — authoritative 10 Xu / Xu Khóa matching room_manager.js
        list = [
          {
            goodsId: 500000000 + tid,
            goodsType: 4,
            templateOid: tid,
            coinType: 1,
            price1: 10,
            coinType2: 0,
            price2_1: 0,
            count1: 1,
            canUseGift: 1,
          },
        ];
      } else if (!list.length && tid === 2600004) {
        // Bóng Thần Bí — authoritative 10 Xu / Xu Khóa or 2000 Bạc matching room_manager.js
        list = [
          {
            goodsId: 500000000 + tid,
            goodsType: 4,
            templateOid: tid,
            coinType: 1,
            price1: 10,
            coinType2: 2,
            price2_1: 2000,
            count1: 1,
            canUseGift: 1,
          },
        ];
      } else if (!list.length && SUPPORTED_HALO_SET.has(tid)) {
        // Supported Tank Halo quick-buy — authoritative 200 Xu / Xu Khóa or 10.000 Bạc matching room_manager.js
        list = [
          {
            goodsId: 500000000 + tid,
            goodsType: 9,
            templateOid: tid,
            coinType: 1,
            price1: 200,
            coinType2: 2,
            price2_1: 10000,
            count1: 1,
            canUseGift: 1,
          },
        ];
      } else if (!list.length && tid > 0) {
        // Collision-free synthetic quick-buy goodsId (500000000 + tid) resolved in room_manager.js
        list = [
          {
            goodsId: 500000000 + tid,
            goodsType: tid >= 10000000 ? 2 : 4,
            templateOid: tid,
            coinType: 2,
            price1: 500,
            coinType2: 1,
            price2_1: 50,
            count1: 1,
            canUseGift: 1,
          },
        ];
      }
      return sendXml(res, 200, buildShopXml(list));
    }

    if (lowerPath === '/ctankrelategoods.php') {
      const tid = Number(parsed.searchParams.get('tid') || 0);
      let list = [];
      if (tid > 0 && gameData && typeof gameData.getShopGoodsForTank === 'function') {
        list = gameData.getShopGoodsForTank(tid) || [];
      }
      if (!list.length && tid > 0) {
        list = [
          {
            goodsId: 700000 + (tid % 100000),
            goodsType: 2,
            templateOid: tid,
            coinType: 2,
            price1: 5000,
            coinType2: 1,
            price2_1: 200,
            count1: 1,
            canUseGift: 1,
          },
        ];
      }
      return sendXml(res, 200, buildShopXml(list));
    }

    // -------------------------------------------------------------------------
    // 4. Player Profile, Leaderboards, Guilds, Teams, League (case-insensitive)
    // -------------------------------------------------------------------------
    if (lowerPath === '/observechar.php') {
      const raw = String(parsed.searchParams.get('charoid') || parsed.searchParams.get('char') || '').trim();
      let acc = null;
      if (raw) {
        acc =
          store.getAccountByUuid(raw) ||
          (Number(raw) > 0 ? store.getAccountById(Number(raw)) : null) ||
          store.getAccountByName(raw);
      } else {
        acc = store.resolveHttpSession(req.headers.cookie);
      }
      if (!acc) return sendJson(res, 404, { state: 0, code: 1 });
      return sendJson(res, 200, store.buildObserveChar(acc));
    }

    if (lowerPath === '/crankquery.php') {
      const rt = Number(parsed.searchParams.get('rt') || 4);
      const p = Number(parsed.searchParams.get('p') || 0);
      const limit = Number(parsed.searchParams.get('limit') || 10);
      const tid = Number(parsed.searchParams.get('tid') || 0);
      return sendJson(res, 200, store.queryRank(rt, p, limit, tid));
    }

    if (lowerPath === '/ccharrankquery.php') {
      const rt = Number(parsed.searchParams.get('rt') || 4);
      const charId = Number(parsed.searchParams.get('char') || 0);
      const ti = Number(parsed.searchParams.get('ti') || 0);
      return sendJson(res, 200, store.queryCharRank(rt, charId, ti));
    }

    if (lowerPath === '/cchallengerankquery.php') {
      const p = Number(parsed.searchParams.get('p') || 0);
      const li = Number(parsed.searchParams.get('li') || 10);
      return sendJson(res, 200, store.queryChallengeRank(p, li));
    }

    if (lowerPath === '/ctoppowertanklist.php') {
      return sendJson(res, 200, store.queryTopPowerTanks());
    }

    if (lowerPath === '/getcharsendmail.php') {
      const me = store.resolveHttpSession(req.headers.cookie);
      if (!me) return sendJson(res, 401, { ok: false, error: 'Chưa đăng nhập.' });
      const rawChar = String(parsed.searchParams.get('char') || parsed.searchParams.get('char_uuid') || '').trim();
      if (
        rawChar &&
        rawChar !== me.charUuid &&
        rawChar !== String(me.accountOid) &&
        rawChar !== String(me.accountId) &&
        Number(me.gmLevel || 0) <= 0
      ) {
        return sendJson(res, 403, { ok: false, error: 'Không có quyền xem thư đã gửi của tài khoản khác.' });
      }
      const targetAcc = rawChar && Number(me.gmLevel || 0) > 0 ? store.getAccountByUuid(rawChar) || me : me;
      const rows = targetAcc && Array.isArray(targetAcc.sentMails) ? targetAcc.sentMails : [];
      return sendJson(res, 200, rows);
    }

    // ---- Guild & Team PHP Endpoints (case-insensitive!) ----
    if (lowerPath === '/cguildjoinlist.php') {
      const p = Math.max(0, Number(parsed.searchParams.get('p') || 0));
      const li = Math.max(1, Math.min(100, Number(parsed.searchParams.get('li') || 10)));
      const charFilter = parsed.searchParams.get('char') || '';
      const kw = String(parsed.searchParams.get('q') || parsed.searchParams.get('gn') || parsed.searchParams.get('kw') || '').trim().toLowerCase();
      if (!kw) {
        return sendJson(res, 200, store.queryGuildJoinList(p, li, charFilter));
      }
      let list = Array.from(store.guilds.values()).sort((a, b) => a.id - b.id);
      if (charFilter) {
        const acc = store.getAccountByUuid(charFilter) || store.getAccountByName(charFilter);
        if (acc) {
          list = list.filter((g) => !(g.settings & 2) && acc.level >= g.minLevel);
        }
      }
      list = list.filter(
        (g) => String(g.name || '').toLowerCase().includes(kw) || String(g.id) === kw
      );
      return sendJson(res, 200, {
        amount: list.length,
        datas: list.slice(p * li, (p + 1) * li).map((g) => store.buildGuildListRow(g)),
      });
    }

    if (lowerPath === '/cguildinfo.php') {
      const gid = Number(parsed.searchParams.get('gid') || 0);
      const gn = String(parsed.searchParams.get('gn') || '').trim();
      let guild = gid ? store.getGuildById(gid) : gn ? store.getGuildByName(gn) : null;
      if (!guild && gn && store.guilds) {
        const needle = gn.toLowerCase();
        const allGuilds = Array.from(store.guilds.values());
        guild =
          allGuilds.find((g) => String(g.name || '').toLowerCase().startsWith(needle)) ||
          allGuilds.find((g) => String(g.name || '').toLowerCase().includes(needle)) ||
          null;
      }
      if (!guild) return sendJson(res, 200, { nGuildRank: -1 });
      return sendJson(res, 200, store.buildGuildDetail(guild));
    }

    if (lowerPath === '/cteaminfo.php') {
      const tid = Number(parsed.searchParams.get('tid') || 0);
      const found = store.getTeamById(tid);
      if (!found) return sendJson(res, 200, {});
      return sendJson(res, 200, store.buildTeamRow(found.guild, found.team, store.getTeamRank(tid)));
    }

    if (lowerPath === '/cteammember.php') {
      const tid = Number(parsed.searchParams.get('tid') || 0);
      return sendJson(res, 200, store.queryTeamMembers(tid));
    }

    if (lowerPath === '/cguildranklist.php' || lowerPath === '/cguildlist.php') {
      const p = Number(parsed.searchParams.get('p') || 1);
      const li = Number(parsed.searchParams.get('li') || 10);
      return sendJson(res, 200, store.queryGuildRankList(p, li));
    }

    if (lowerPath === '/cteamserverlist.php') {
      const p = Number(parsed.searchParams.get('p') || 1);
      const li = Number(parsed.searchParams.get('li') || 10);
      return sendJson(res, 200, store.queryTeamRankList(p, li));
    }

    if (lowerPath === '/cteamplace.php') {
      let tid = Number(parsed.searchParams.get('tid') || parsed.searchParams.get('teamid') || parsed.searchParams.get('team_id') || 0);
      if (!tid) {
        const acc = resolveRequestAccount(req, parsed, store, roomManager);
        const mg = acc ? store.getMemberGuild(acc.accountOid) : null;
        if (mg && mg.team) tid = mg.team.id;
      }
      return sendJson(res, 200, store.getTeamPlaceSummary(tid));
    }

    if (lowerPath === '/cteamlastweekrank.php') {
      return sendJson(res, 200, store.queryTeamLastWeekRank(10));
    }

    // ---- Corps Match & League PHP Endpoints ----
    if (lowerPath === '/cguildmatchranklist.php') {
      const rd = Number(parsed.searchParams.get('rd') || parsed.searchParams.get('round') || 2);
      const page = Number(parsed.searchParams.get('page') || 1);
      const limit = Number(parsed.searchParams.get('limit') || 10);
      return sendJson(res, 200, store.queryGuildMatchRankList(rd, page, limit));
    }

    if (lowerPath === '/cqueryguildmatchrank.php') {
      const round = Number(parsed.searchParams.get('round') || parsed.searchParams.get('rd') || 2);
      const gid = Number(parsed.searchParams.get('gid') || 0);
      return sendJson(res, 200, store.queryGuildMatchRank(round, gid));
    }

    if (lowerPath === '/cgetguildmatchplayerrank.php') {
      const round = Number(parsed.searchParams.get('round') || parsed.searchParams.get('rd') || 2);
      const gid = Number(parsed.searchParams.get('gid') || 0);
      const page = Number(parsed.searchParams.get('page') || 1);
      const limit = Number(parsed.searchParams.get('limit') || 10);
      return sendJson(res, 200, store.queryGuildMatchPlayerRank(round, gid, page, limit));
    }

    if (lowerPath === '/cqueryguildmatchcharrank.php') {
      const rd = Number(parsed.searchParams.get('rd') || parsed.searchParams.get('round') || 2);
      const gid = Number(parsed.searchParams.get('gid') || 0);
      const charUuid = String(parsed.searchParams.get('char_uuid') || parsed.searchParams.get('char') || '');
      return sendJson(res, 200, store.queryGuildMatchCharRank(rd, gid, charUuid));
    }

    if (lowerPath === '/cleaguelist.php') {
      const now = nowSec();
      const enrolled1 = (store.league && store.league.enrolled && store.league.enrolled['1']) || [];
      // league.gd:365 expects a raw JSON Array with nSessionId/szMatchName/nState/...
      return sendJson(res, 200, [
        {
          nSessionId: 1,
          szMatchName: 'Giải Đấu BangBang LAN Mùa 1',
          nState: 1,
          nEnrollcoin: 100,
          nLevelmin: 1,
          nGlorymin: 0,
          nMembermin: 1,
          nCreatemin: 0,
          nPlacemin: 0,
          nEnrollstart: now - 86400,
          nEnrollclose: now + 86400 * 30,
          nLaunch: now,
          nCanenroll: 1,
          nNumber: Math.max(4, enrolled1.length),
          // Legacy aliases
          session_id: 1,
          name: 'Giải Đấu BangBang LAN Mùa 1',
          state: 1,
        },
      ]);
    }

    if (lowerPath === '/cleagueinfo.php') {
      const sid = parseInt(parsed.searchParams.get('sid') || '1', 10) || 1;
      const now = nowSec();
      const rounds = [
        { nRoundId: 1, szRoundName: 'Vòng Loại Bảng', nHeldTime: now + 3600 },
        { nRoundId: 2, szRoundName: 'Vòng Tứ Kết', nHeldTime: now + 86400 },
        { nRoundId: 3, szRoundName: 'Chung Kết Mùa', nHeldTime: now + 86400 * 2 },
      ];
      return sendJson(res, 200, {
        session_id: sid,
        nSessionId: sid,
        szMatchName: 'Giải Đấu BangBang LAN Mùa 1',
        nCurRound: 1,
        nMatchVsNum: 5,
        szRule:
          'Giải Đấu BangBang LAN Mùa 1:#ENTER#' +
          '1. Tất cả Đội Quân Đoàn đều có thể đăng ký tham gia miễn phí.#ENTER#' +
          '2. Thi đấu 5v5, tích lũy điểm Vinh Dự để nhận quà Vòng Loại & Chung Kết.#ENTER#' +
          '3. Bấm Nhận Quà để nhận thưởng trực tiếp vào tài khoản!',
        allPhases: [
          {
            nPhaseId: 1,
            szPhaseName: 'Vòng Loại & Bảng Xếp Hạng',
            nZonesInitial: 1,
            allRounds: rounds,
          },
        ],
        allPrizes: [
          {
            szTitle: 'Quán Quân Mùa 1',
            nCoin: 100000,
            nGift: 2000,
            nExp: 10000,
            nGlory: 1000,
            nAvatar: 2801005,
            nItem1: 2600004, nItemcnt1: 20,
            nItem2: 3000151, nItemcnt2: 50,
            nItem3: 3000148, nItemcnt3: 20,
            nItem4: 0, nItemcnt4: 0,
          },
        ],
        nRoundId: 1,
        nRoundPre: 0,
        nRoundNext: 2,
        szRoundName: 'Vòng Loại Bảng',
        nHeldTime: now + 3600,
        nWinnerAward: 1001,
        nLoserAward: 1002,
        nPhaseId: 1,
        szPhaseName: 'Vòng Loại & Bảng Xếp Hạng',
        style: 'score',
        rounds,
      });
    }

    if (lowerPath === '/cleaguecheckenroll.php') {
      const sid = parseInt(parsed.searchParams.get('sid') || '1', 10) || 1;
      const tid = parseInt(parsed.searchParams.get('tid') || '0', 10) || 0;
      const reqType = parseInt(parsed.searchParams.get('type') || '0', 10) || 0;
      const enrolled = store.isTeamEnrolledInLeague(sid, tid) ? 1 : 0;
      // league.gd: type=0 -> applied (0/1), type=1 -> process_state (0=KICK_OUT, 1=MOVE_ON, 2=ARMISTICE, 3=GAME_OVER)
      const processState = enrolled ? 1 : 0;
      return sendJson(res, 200, {
        type: reqType,
        tag: reqType === 1 ? processState : enrolled,
        enrolled,
        process_state: processState,
        can_enroll: 1,
      });
    }

    if (lowerPath === '/cleagueroundinfo.php') {
      const rid = parseInt(parsed.searchParams.get('rid') || parsed.searchParams.get('round') || '1', 10) || 1;
      const now = nowSec();
      const roundNames = { 1: 'Vòng Loại Bảng', 2: 'Vòng Tứ Kết', 3: 'Chung Kết Mùa' };
      return sendJson(res, 200, {
        nRoundId: rid,
        nRoundPre: rid > 1 ? rid - 1 : 0,
        nRoundNext: rid < 3 ? rid + 1 : 0,
        szRoundName: roundNames[rid] || `Vòng #${rid}`,
        nHeldTime: now + rid * 3600,
        nWinnerAward: 1001,
        nLoserAward: 1002,
        nPhaseId: 1,
        szPhaseName: 'Vòng Loại & Bảng Xếp Hạng',
        style: 'score',
        rounds: [
          { nRoundId: 1, szRoundName: 'Vòng Loại Bảng', nHeldTime: now + 3600 },
          { nRoundId: 2, szRoundName: 'Vòng Tứ Kết', nHeldTime: now + 86400 },
          { nRoundId: 3, szRoundName: 'Chung Kết Mùa', nHeldTime: now + 86400 * 2 },
        ],
      });
    }

    if (lowerPath === '/cleagueroundteams.php') {
      const p = parseInt(parsed.searchParams.get('p') || parsed.searchParams.get('page') || '0', 10) || 0;
      const limit = parseInt(parsed.searchParams.get('limit') || parsed.searchParams.get('li') || '10', 10) || 10;
      const search = String(parsed.searchParams.get('search') || parsed.searchParams.get('tn') || parsed.searchParams.get('q') || '');
      return sendJson(res, 200, store.queryLeagueTeams(p, limit, search));
    }

    if (lowerPath === '/cleagueaward.php') {
      const aid = parseInt(parsed.searchParams.get('aid') || '1001', 10) || 1001;
      const isWin = aid !== 1002;
      return sendJson(res, 200, {
        nAid: aid,
        nCoin: isWin ? 50000 : 20000,
        nExp: isWin ? 5000 : 2000,
        nGift: isWin ? 1000 : 300,
        nGlory: isWin ? 500 : 150,
        nTank: 0,
        nAvatar: isWin ? 2801005 : 0,
        nItem1: 2600004, nItemcnt1: isWin ? 10 : 3,
        nItem2: 3000151, nItemcnt2: isWin ? 20 : 5,
        nItem3: 3000148, nItemcnt3: isWin ? 10 : 3,
        nItem4: 3700002, nItemcnt4: isWin ? 10 : 5,
        nItem5: 0, nItemcnt5: 0,
      });
    }

    if (lowerPath === '/cleagueawardforplayer.php') {
      const pid = String(parsed.searchParams.get('pid') || parsed.searchParams.get('char') || '');
      const acc = (pid ? store.getAccountByUuid(pid) : null) || resolveRequestAccount(req, parsed, store, roomManager);
      // league_award.gd:65 expects a raw JSON Array
      return sendJson(res, 200, store.getLeagueAwardsForPlayer(acc));
    }

    // -------------------------------------------------------------------------
    // 5. Awards, Fair & Activity XML/JSON Endpoints
    // -------------------------------------------------------------------------
    if (lowerPath === '/awardquery.php') {
      const fallbackAwards = [
        {
          id: 900001,
          name: 'Đổi Giftcode Bang Bang',
          desc: 'Nhập mã quà tặng (BANGBANG2026, VIPMAX, TANKALL, WELCOME, CRYSTAL99, SKINBOX) để nhận quà ngay!',
          type: 2,
          end: 2147483647,
        },
        {
          id: 900002,
          name: 'Quà Chào Mừng Tân Thủ',
          desc: 'Nhận ngay 5.000 Xu, 50.000 Bạc, 1.000 Xu Khóa & 5 Cầu Thần Bí miễn phí!',
          type: 1,
          end: 2147483647,
        },
        {
          id: 900003,
          name: 'Quà Phúc Lợi Chiến Trường',
          desc: 'Nhận 20 Đá Cường Hóa, 50 Mảnh Tinh Thạch & 20.000 Bạc!',
          type: 1,
          end: 2147483647,
        },
      ];
      let awards = [];
      if (gameData && typeof gameData.getFairAwards === 'function') {
        try {
          const fa = gameData.getFairAwards();
          const list = Array.isArray(fa) ? fa : fa && Array.isArray(fa.awards) ? fa.awards : [];
          for (const a of list) {
            const id = Number(a.id || a.op_act_id || 0);
            if (id <= 0) continue;
            awards.push({
              id,
              name: String(a.title || a.name || a.op_act_name || `Quà #${id}`),
              desc: String(a.desc || a.op_act_desc || ''),
              type: Number(a.type || a.op_act_type || (a.isGiftCode ? 2 : 1)),
              end: Number(a.end || a.op_act_time_end || 2147483647),
            });
          }
        } catch (_) {}
      }
      if (awards.length === 0) awards = fallbackAwards;
      const rowsXml = awards
        .map(
          (a) =>
            `<row op_act_id="${a.id}" op_act_name="${xmlEscape(a.name)}" op_act_desc="${xmlEscape(a.desc)}" ` +
            `op_act_type="${a.type}" op_act_time_end="${a.end}" op_act_plat=""/>`
        )
        .join('');
      return sendXml(res, 200, `<?xml version="1.0" encoding="utf-8"?><rows>${rowsXml}</rows>`);
    }

    if (lowerPath === '/getuseraward.php') {
      const accId = Number(parsed.searchParams.get('account_id') || 0);
      const acc = store.getAccountById(accId) || store.resolveHttpSession(req.headers.cookie);
      const claimed = acc ? acc.claimedAwards || [] : [];
      let directIds = [];
      let codeIds = [];
      if (gameData && typeof gameData.getFairAwards === 'function') {
        try {
          const fa = gameData.getFairAwards();
          const list = Array.isArray(fa) ? fa : fa && Array.isArray(fa.awards) ? fa.awards : [];
          for (const a of list) {
            const id = Number(a.id || a.op_act_id || 0);
            const t = Number(a.type || a.op_act_type || (a.isGiftCode ? 2 : 1));
            if (id <= 0) continue;
            if (t === 2 && !codeIds.includes(id)) codeIds.push(id);
            else if (t !== 2 && !directIds.includes(id)) directIds.push(id);
          }
        } catch (_) {}
      }
      if (directIds.length === 0 && codeIds.length === 0) {
        codeIds = [900001];
        directIds = [900002, 900003];
      }
      const codeSet = new Set(codeIds);
      const availableDirect = directIds.filter((id) => !claimed.includes(id));
      // Keep Giftcode rows (op_act_type=2, e.g. 900001) always open in ok_code so players can enter all giftcodes
      const availableCodes = codeIds.slice();
      return sendJson(res, 200, {
        ok: availableDirect.join(','),
        ok_code: availableCodes.join(','),
        complete: claimed.filter((id) => !codeSet.has(id)).join(','),
        hide: '',
      });
    }

    if (lowerPath === '/cmysticballrank.php') {
      const p = Number(parsed.searchParams.get('p') || 0);
      const limit = Number(parsed.searchParams.get('limit') || 50);
      return sendJson(res, 200, store.queryMysticBallRank(p, limit));
    }

    if (lowerPath === '/xml/activitytemplate_table.xml') {
      return sendXml(res, 200, buildActivityTemplateXml());
    }

    if (lowerPath === '/xml/itemconverttemplate_table.xml') {
      return sendXml(res, 200, buildItemConvertXml(gameData));
    }

    if (lowerPath === '/xml/systemtip_table.xml') {
      const xml =
        (gameData && typeof gameData.getSystemTipXml === 'function' ? gameData.getSystemTipXml() : '') ||
        '<?xml version="1.0" encoding="utf-8"?><root><entry><iId>165</iId><szContent>Chiến Tranh Lãnh Thổ: Gia nhập Quân Đoàn, bấm vào cứ điểm tuyến ngoài để công chiếm và mở đường tiến vào Thành Vĩnh Hằng!</szContent></entry></root>';
      return sendXml(res, 200, xml);
    }

    if (lowerPath === '/territory/map.txt') {
      const oidParam = Number(parsed.searchParams.get('oid') || 0);
      const acc = (oidParam > 0 ? store.getAccountById(oidParam) : null) || resolveRequestAccount(req, parsed, store, roomManager);
      const txt = store.buildTerritoryMapText(acc);
      res.writeHead(200, {
        'Content-Type': 'text/plain; charset=utf-8',
        'Content-Length': Buffer.byteLength(txt),
        'Cache-Control': 'no-cache',
        'Access-Control-Allow-Origin': '*',
      });
      res.end(txt);
      return;
    }

    if (lowerPath === '/reputation.xml') {
      const oidParam = Number(parsed.searchParams.get('oid') || 0);
      const acc = (oidParam > 0 ? store.getAccountById(oidParam) : null) || resolveRequestAccount(req, parsed, store, roomManager);
      return sendXml(res, 200, buildReputationXml(store.getReputationStatus(acc)));
    }

    if (lowerPath === '/reputation-claim.xml') {
      const acc = resolveRequestAccount(req, parsed, store, roomManager, { requireAuth: true });
      if (!acc) return sendXml(res, 401, buildReputationXml({ score: 0, max: 100, status: 'locked', tip: 'Chưa đăng nhập.' }));
      const claimRes = store.claimReputationWeekly(acc);
      if (claimRes.ok && acc && roomManager) {
        const sess = roomManager.getOnlineSession(acc.accountOid);
        if (sess) {
          const settleItems = [];
          for (const g of claimRes.grantedItems || []) {
            sess.send('ItemMessage.UpdateItemInstance', { m_contType: g.cont, m_item: g.inst });
            settleItems.push({ m_itemId: g.itemId, m_count: g.count });
          }
          if (settleItems.length) {
            sess.send('ItemMessage.NotifySettleAward', {
              m_opType: 2,
              m_info: {
                m_cash: 0,
                m_gift: 0,
                m_golden: 0,
                m_glory: 0,
                m_settleItemVec: [{ m_nType: 0, m_itemVec: settleItems }],
                m_tankVec: [],
                m_exp: 0,
                m_fizz: 0,
              },
              m_isShow: 1,
              m_nExtInfo: 0,
            });
          }
        }
      }
      return sendXml(res, 200, buildReputationXml(claimRes.state));
    }

    if (lowerPath === '/hall-theme.xml') {
      const theme = String(store.hallTheme || 'native');
      return sendXml(res, 200, `<?xml version="1.0" encoding="utf-8"?><hall theme="${xmlEscape(theme)}"/>`);
    }

    if (lowerPath === '/chat-emotes.xml') {
      return sendXml(res, 200, buildChatEmotesXml());
    }

    if (lowerPath === '/zero-pack.xml') {
      return sendXml(res, 200, '<?xml version="1.0" encoding="utf-8"?><zero_pack visible="0"/>');
    }

    if (lowerPath === '/zero-pack-buy.xml' || lowerPath === '/zero-pack-claim.xml') {
      return sendXml(
        res,
        200,
        '<?xml version="1.0" encoding="utf-8"?><zero_pack visible="0" ok="0" tip="Sự kiện 0 Đồng hiện chưa mở."/>'
      );
    }

    if (Object.prototype.hasOwnProperty.call(MINI_EVENT_XML_STUBS, lowerPath)) {
      return sendXml(res, 200, MINI_EVENT_XML_STUBS[lowerPath]);
    }

    // Serve emote icons safely from server/public/rez/zh_CN/icon/emote/:pack/:file
    if (lowerPath.startsWith('/rez/zh_cn/icon/emote/')) {
      const relParts = pathname.slice('/rez/zh_CN/icon/emote/'.length).split('/').filter(Boolean);
      if (relParts.length !== 2 || !/^[a-z0-9_-]{1,32}$/i.test(relParts[0]) || !/^[a-z0-9_-]{1,48}\.(png|webp|gif|jpg|jpeg)$/i.test(relParts[1])) {
        res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end('Not Found');
        return;
      }
      const emoteRoot = path.resolve(publicDir, 'rez', 'zh_CN', 'icon', 'emote');
      const fullPath = path.resolve(emoteRoot, relParts[0], relParts[1]);
      if (!fullPath.startsWith(emoteRoot + path.sep) || !fs.existsSync(fullPath)) {
        res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end('Not Found');
        return;
      }
      const buf = fs.readFileSync(fullPath);
      const ext = path.extname(fullPath).toLowerCase();
      res.writeHead(200, {
        'Content-Type': MIME_TYPES[ext] || 'application/octet-stream',
        'Content-Length': buf.length,
        'Cache-Control': 'public, max-age=86400',
        'X-Content-Type-Options': 'nosniff',
        'Access-Control-Allow-Origin': '*',
      });
      res.end(buf);
      return;
    }

    // -------------------------------------------------------------------------
    // 6. Match History API (/api/match-history & /api/match-history/:key)
    // -------------------------------------------------------------------------
    if (pathname === '/api/match-history') {
      const acc = resolveRequestAccount(req, parsed, store, roomManager, { requireAuth: true });
      if (!acc) return sendJson(res, 401, { ok: false, error: 'Chưa đăng nhập.' });
      const mode = String(parsed.searchParams.get('mode') || '');
      const page = Number(parsed.searchParams.get('page') || 1);
      return sendJson(res, 200, store.queryMatchHistory(acc, mode, page, 10));
    }

    if (pathname.startsWith('/api/match-history/')) {
      const acc = resolveRequestAccount(req, parsed, store, roomManager, { requireAuth: true });
      if (!acc) return sendJson(res, 401, { ok: false, error: 'Chưa đăng nhập.' });
      let key;
      try {
        key = decodeURIComponent(pathname.slice('/api/match-history/'.length));
      } catch (_) {
        return sendJson(res, 400, { ok: false, error: 'Invalid match key' });
      }
      let match = store.queryMatchDetail(acc, key);
      if (!match) {
        for (const a of store.getAllAccounts()) {
          const found = store.queryMatchDetail(a, key);
          if (found) {
            match = found;
            break;
          }
        }
      }
      if (!match) return sendJson(res, 404, { ok: false, error: 'Not found' });
      return sendJson(res, 200, { ok: true, match });
    }

    // -------------------------------------------------------------------------
    // 7. Social HTTP APIs (Private Chat, Love/Wedding, Forum, Red Envelope)
    // -------------------------------------------------------------------------
    if (pathname === '/api/client-error') {
      const body = await readJsonBody(req);
      if (body && body.message) {
        console.warn(`[CLIENT-ERROR] ${String(body.message).slice(0, 200)}`);
      }
      return sendJson(res, 200, { ok: true });
    }

    if (pathname === '/api/chat-faces') {
      const faces = {};
      for (const acc of store.getAllAccounts()) {
        faces[String(acc.accountOid)] = { avatar: acc.avatarId, level: acc.level, name: acc.name };
      }
      return sendJson(res, 200, { ok: true, faces });
    }

    if (pathname === '/api/couples.json') {
      const pairs = (store.love.couples || []).map((c) => [c.a, c.b, c.since || nowSec(), c.kind || 1]);
      return sendJson(res, 200, { on: true, battleHeart: true, pairs });
    }

    if (pathname === '/api/name-styles.xml') {
      return sendXml(res, 200, buildNameStylesXml(store));
    }

    if (pathname.startsWith('/api/chat-private/')) {
      const me = resolveRequestAccount(req, parsed, store, roomManager, { requireAuth: true });
      if (!me) return sendJson(res, 401, { ok: false, error: 'Chưa đăng nhập.' });
      const sub = pathname.slice('/api/chat-private/'.length);
      if (sub === 'list') {
        return sendJson(res, 200, { ok: true, items: store.queryPrivateList(me.accountOid) });
      }
      if (sub === 'history') {
        const peer = Number(parsed.searchParams.get('peer') || 0);
        const before = Number(parsed.searchParams.get('before') || 0);
        return sendJson(res, 200, { ok: true, items: store.queryPrivateHistory(me.accountOid, peer, before, 50) });
      }
      if (sub === 'read' && req.method === 'POST') {
        const peer = Number(parsed.searchParams.get('peer') || 0);
        const upto = Number(parsed.searchParams.get('upto') || 0);
        store.markPrivateRead(me.accountOid, peer, upto);
        return sendJson(res, 200, { ok: true });
      }
      if (sub === 'send' && req.method === 'POST') {
        const body = await readJsonBody(req);
        const peer = Number(body.peer || parsed.searchParams.get('peer') || 0);
        const rawText = String(body.text || '').trim().slice(0, 500);
        const text = applyChatFilter(rawText, gameData, store).trim().slice(0, 500);
        const paramVec = String(body.paramVec || body.param_vec || '').trim();
        if (!peer || !text) return sendJson(res, 400, { ok: false, error: 'Tin nhắn trống.' });
        if (peer === me.accountOid) {
          return sendJson(res, 400, { ok: false, error: 'Không thể tự nhắn tin cho chính mình.' });
        }
        const targetAcc = store.getAccountById(peer);
        if (!targetAcc) return sendJson(res, 404, { ok: false, error: 'Không tìm thấy người nhận.' });
        if (isBlacklistedBy(targetAcc, me)) {
          return sendJson(res, 403, { ok: false, error: 'Đối phương đã chặn tin nhắn từ bạn.' });
        }
        if (isBlacklistedBy(me, targetAcc)) {
          return sendJson(res, 400, { ok: false, error: 'Người này đang nằm trong sổ đen của bạn.' });
        }
        const msg = store.addPrivateMessage(me.accountOid, peer, text, paramVec);
        if (roomManager) {
          if (typeof roomManager.pushPrivateChat === 'function') {
            roomManager.pushPrivateChat(me, targetAcc, msg);
          } else if (typeof roomManager.getOnlineSession === 'function') {
            const toSess = roomManager.getOnlineSession(targetAcc.accountOid);
            if (toSess && typeof toSess.send === 'function') {
              toSess.send('ChatMessage.ChatMessage', {
                m_channel: 1,
                m_senderUuid: me.charUuid,
                m_senderName: me.name,
                m_senderOid: me.accountOid,
                m_senderLevel: me.level,
                m_senderVip: store.computeVipLevel(me.vipPoints),
                m_receiverUuid: targetAcc.charUuid,
                m_receiverName: targetAcc.name,
                m_content: msg.text,
                m_paramVec: msg.paramVec || '',
              });
            }
          }
        }
        return sendJson(res, 200, { ok: true, item: msg });
      }
      return sendJson(res, 200, { ok: true, items: [] });
    }

    if (pathname.startsWith('/api/love/')) {
      return handleLoveApi(pathname, req, res, parsed, store, roomManager, publicDir);
    }

    if (pathname.startsWith('/api/forum/')) {
      return await handleForumApi(pathname, req, res, parsed, store, roomManager, gameData);
    }

    if (pathname.startsWith('/api/red-envelope/')) {
      return handleRedEnvelopeApi(pathname, req, res, parsed, store, roomManager);
    }

    if (pathname === '/api/chat-tts.mp3') {
      const buf = loadAudioAsset(publicDir, ['godot/a/s/u/msg.mp3', 'godot/a/s/u/small_happy.mp3', 'godot/a/s/u/click.mp3']);
      res.writeHead(200, {
        'Content-Type': 'audio/mpeg',
        'Content-Length': buf.length,
        'Cache-Control': 'public, max-age=3600',
        'Access-Control-Allow-Origin': '*',
      });
      res.end(buf);
      return;
    }

    if (lowerPath === '/rez/vi_vn/sound/ui/dalaba.mp3') {
      const buf = loadAudioAsset(publicDir, ['godot/a/s/u/Inviteroom.mp3', 'godot/a/s/u/begin.mp3', 'godot/a/s/u/msg.mp3']);
      res.writeHead(200, {
        'Content-Type': 'audio/mpeg',
        'Content-Length': buf.length,
        'Cache-Control': 'public, max-age=3600',
        'Access-Control-Allow-Origin': '*',
      });
      res.end(buf);
      return;
    }

    if (pathname === '/api/chat-media/upload' && req.method === 'POST') {
      const me = resolveRequestAccount(req, parsed, store, roomManager, { requireAuth: true });
      if (!me) return sendJson(res, 401, { ok: false, error: 'Chưa đăng nhập.' });
      const rawRes = await readBoundedRawBody(req, UPLOAD_MAX_BYTES);
      if (rawRes.tooLarge) return sendJson(res, 413, { ok: false, error: 'Tệp vượt quá giới hạn 2MB.' });
      const kind = String(parsed.searchParams.get('kind') || 'img');
      const sec = safeInt(parsed.searchParams.get('sec'), 0, 0, 60);
      const saved = saveUploadedBinary(store, req.headers['content-type'], rawRes.buf, { kind, sec, ownerOid: me.accountOid });
      if (!saved.ok) return sendJson(res, saved.status, { ok: false, error: saved.error });
      const e = saved.entry;
      return sendJson(res, 200, {
        ok: true,
        state: 'ok',
        id: e.id,
        media: { id: e.id, kind: e.kind, sec: e.sec, w: e.w, h: e.h },
        image: { id: e.id, w: e.w, h: e.h },
      });
    }

    if (pathname === '/api/chat-media/album') {
      const me = resolveRequestAccount(req, parsed, store, roomManager, { requireAuth: true });
      if (!me) return sendJson(res, 401, { ok: false, error: 'Chưa đăng nhập.' });
      const key = String(me.accountOid);
      if (!store.forum.chatAlbums || typeof store.forum.chatAlbums !== 'object') store.forum.chatAlbums = {};
      return sendJson(res, 200, { ok: true, items: store.forum.chatAlbums[key] || [] });
    }

    if (pathname === '/api/chat-media/album/add' && req.method === 'POST') {
      const me = resolveRequestAccount(req, parsed, store, roomManager, { requireAuth: true });
      if (!me) return sendJson(res, 401, { ok: false, error: 'Chưa đăng nhập.' });
      const key = String(me.accountOid);
      const body = await readJsonBody(req);
      const id = String(body.id || parsed.searchParams.get('id') || '').slice(0, 64);
      if (!store.forum.chatAlbums || typeof store.forum.chatAlbums !== 'object') store.forum.chatAlbums = {};
      const list = Array.isArray(store.forum.chatAlbums[key]) ? store.forum.chatAlbums[key] : [];
      if (id && !list.some((x) => (typeof x === 'string' ? x : x.id) === id)) {
        const imgEntry = store.forum && store.forum.images ? store.forum.images[id] : null;
        const w = (imgEntry && Number(imgEntry.w)) || Number(body.w) || 320;
        const h = (imgEntry && Number(imgEntry.h)) || Number(body.h) || 240;
        list.unshift({ id, w, h, at: nowSec() });
        store.forum.chatAlbums[key] = list.slice(0, 50);
        store.scheduleSave();
      }
      return sendJson(res, 200, { ok: true, items: store.forum.chatAlbums[key] || [] });
    }

    if (pathname === '/api/chat-media/album/del' && req.method === 'POST') {
      const me = resolveRequestAccount(req, parsed, store, roomManager, { requireAuth: true });
      if (!me) return sendJson(res, 401, { ok: false, error: 'Chưa đăng nhập.' });
      const key = String(me.accountOid);
      const body = await readJsonBody(req);
      const id = String(body.id || parsed.searchParams.get('id') || '').slice(0, 64);
      if (!store.forum.chatAlbums || typeof store.forum.chatAlbums !== 'object') store.forum.chatAlbums = {};
      store.forum.chatAlbums[key] = (store.forum.chatAlbums[key] || []).filter((x) => (typeof x === 'string' ? x : x.id) !== id);
      store.scheduleSave();
      return sendJson(res, 200, { ok: true, items: store.forum.chatAlbums[key] || [] });
    }

    if (pathname === '/api/chat-media/report' && req.method === 'POST') {
      return sendJson(res, 200, { ok: true });
    }

    if (pathname.startsWith('/api/chat-media/')) {
      const rest = pathname.slice('/api/chat-media/'.length);
      const id = rest.startsWith('file/') ? rest.slice(5) : rest.startsWith('image/') ? rest.slice(6) : rest;
      return serveUploadedBinary(res, store, id);
    }

    if (pathname === '/api/voice/tea') {
      return await handleTeaRoomApi(req, res, parsed, store, roomManager);
    }

    if (pathname === '/api/voice/report' && req.method === 'POST') {
      const me = resolveRequestAccount(req, parsed, store, roomManager, { requireAuth: true });
      if (!me) return sendJson(res, 401, { ok: false, code: 'auth', error: 'Chưa đăng nhập.' });
      return sendJson(res, 200, { ok: true, code: 'ok' });
    }

    if (pathname === '/api/voice/ticket' || pathname.startsWith('/api/voice/')) {
      return sendJson(res, 200, { ok: false, code: 'disabled', error: 'Voice media relay không yêu cầu trong chế độ LAN.' });
    }

    // Catch-all for any remaining legacy PHP queries
    if (lowerPath.endsWith('.php')) {
      return sendJson(res, 200, { ok: true, code: 0, amount: 0, rank: [], datas: [], data: [], list: [], items: [], rows: [], total: 0 });
    }

    // -------------------------------------------------------------------------
    // 8. Static Assets (/godot/*) + zero-404 probe stubs
    // -------------------------------------------------------------------------
    if (lowerPath === '/godot/ik3') {
      return sendJson(res, 200, {});
    }

    if (lowerPath === '/godot/a/pcdl.json') {
      const diskPath = path.join(publicDir, 'godot', 'a', 'pcdl.json');
      if (!fs.existsSync(diskPath)) {
        return sendJson(res, 200, {});
      }
    }

    if (lowerPath === '/godot/app/lc/version.txt') {
      const diskPath = path.join(publicDir, 'godot', 'app', 'lc', 'version.txt');
      if (!fs.existsSync(diskPath)) {
        res.writeHead(200, {
          'Content-Type': 'text/plain; charset=utf-8',
          'Content-Length': 0,
          'Cache-Control': 'no-cache',
          'Access-Control-Allow-Origin': '*',
        });
        res.end('');
        return;
      }
    }

    if (pathname.startsWith('/godot/')) {
      return serveStaticFile(req, res, publicDir, pathname);
    }

    // -------------------------------------------------------------------------
    // 9. Localhost-Only Host Admin Control APIs (/api/admin/*)
    // -------------------------------------------------------------------------
    if (pathname.startsWith('/api/admin/')) {
      if (!isLocalhostRequest(req)) {
        return sendJson(res, 403, { ok: false, error: 'Forbidden: Host Admin APIs are strictly localhost-only.' });
      }
      const sub = pathname.slice('/api/admin/'.length);

      if (sub === 'announce' && req.method === 'POST') {
        const body = await readJsonBody(req);
        const msg = String(body.message || body.text || '').trim().slice(0, 300);
        if (!msg) return sendJson(res, 400, { ok: false, error: 'Nội dung thông báo trống.' });
        const color = String(body.color || '#ffd700').slice(0, 16);
        const pos = safeInt(body.pos, 7, 1, 15);
        const delivered =
          roomManager && typeof roomManager.broadcastAnnouncement === 'function'
            ? roomManager.broadcastAnnouncement(msg, color, pos)
            : 0;
        return sendJson(res, 200, { ok: true, message: msg, delivered });
      }

      if (sub === 'grant' && req.method === 'POST') {
        const body = await readJsonBody(req);
        const targetUser = String(body.username || '').trim();
        const targetOid = safeInt(body.accountOid, 0, 0, 2147483647);
        let targets = [];
        if (targetUser === '*') {
          targets = store.getAllAccounts();
        } else if (targetOid > 0) {
          const acc = store.getAccountById(targetOid);
          if (acc) targets = [acc];
        } else if (targetUser) {
          const acc = store.getAccountByUsername(targetUser) || store.getAccountByName(targetUser);
          if (acc) targets = [acc];
        }
        if (targets.length === 0) {
          return sendJson(res, 404, { ok: false, error: 'Không tìm thấy tài khoản mục tiêu.' });
        }

        const dCash = safeInt(body.cash, 0, 0, 100000000);
        const dGolden = safeInt(body.golden, 0, 0, 100000000);
        const dSilver = safeInt(body.silver, 0, 0, 100000000);
        const dHonor = safeInt(body.honor, 0, 0, 10000000);
        const dCrystal = safeInt(body.crystal, 0, 0, 10000000);
        const unlockAll = Boolean(body.unlockAllTanks);
        const updated = [];

        for (const acc of targets) {
          if (dCash > 0) acc.currency.m_iCash = (Number(acc.currency.m_iCash) || 0) + dCash;
          if (dGolden > 0) acc.currency.m_iGolden = (Number(acc.currency.m_iGolden) || 0) + dGolden;
          if (dSilver > 0) acc.currency.m_iSilver = (Number(acc.currency.m_iSilver) || 0) + dSilver;
          if (dHonor > 0) acc.currency.m_iHonor = (Number(acc.currency.m_iHonor) || 0) + dHonor;
          if (dCrystal > 0) acc.currency.m_icrystal = (Number(acc.currency.m_icrystal) || 0) + dCrystal;
          let addedTanks = 0;
          if (unlockAll) {
            addedTanks = store.unlockAllTanksAndGear(acc).addedTanks;
          }
          store.scheduleSave();
          if (roomManager) {
            const sess = roomManager.getOnlineSession(acc.accountOid);
            if (sess) {
              sess.sendCurrency();
              if (unlockAll) {
                sess.send('TankMessage.NotifyTankList', { m_tankVec: acc.tanks, m_notifyType: 1, m_contType: 0 });
                sess.sendBags();
                sess._sendExpeditionState();
              }
              sess.sendBulletin(
                unlockAll
                  ? `Host Admin đã mở khóa toàn bộ ${acc.tanks.length} Tank cho bạn!`
                  : 'Host Admin đã gửi tài nguyên vào tài khoản của bạn!',
                '#66ff99',
                2
              );
            }
          }
          updated.push({
            accountOid: acc.accountOid,
            username: acc.username,
            totalTanks: acc.tanks.length,
            addedTanks,
            currency: acc.currency,
          });
        }
        return sendJson(res, 200, { ok: true, updated });
      }

      if (sub === 'world-boss/reset' && req.method === 'POST') {
        const wb = store.resetWorldBoss();
        if (roomManager) {
          if (typeof roomManager.broadcastWorldBossSync === 'function') roomManager.broadcastWorldBossSync();
          if (typeof roomManager.broadcastAnnouncement === 'function') {
            roomManager.broadcastAnnouncement('Boss Thế Giới đã hồi sinh đầy máu! Mau tham chiến!', '#66ff99', 7);
          }
        }
        return sendJson(res, 200, {
          ok: true,
          worldBoss: { roundId: wb.roundId, hp: wb.hp, maxHp: wb.maxHp, active: wb.closedMs === null },
        });
      }

      if (sub === 'sandbox' && req.method === 'POST') {
        const body = await readJsonBody(req);
        const nextVal = body && typeof body.enabled === 'boolean' ? body.enabled : !store.sandboxAllTanks;
        const sandboxAllTanks = store.setSandboxAllTanks(nextVal);
        return sendJson(res, 200, { ok: true, sandboxAllTanks });
      }

      if (sub === 'reset-rooms' && req.method === 'POST') {
        const resReset =
          roomManager && typeof roomManager.resetStuckRooms === 'function'
            ? roomManager.resetStuckRooms()
            : { clearedRooms: 0, clearedBattles: 0, clearedQueues: 0 };
        return sendJson(res, 200, { ok: true, ...resReset });
      }

      if (sub === 'hall-theme' && req.method === 'POST') {
        const body = await readJsonBody(req);
        const rawTheme = String((body && body.theme) || 'native').trim().toLowerCase();
        if (!VALID_THEME_RE.test(rawTheme)) {
          return sendJson(res, 400, { ok: false, error: 'Tên giao diện sảnh không hợp lệ.' });
        }
        const theme = store.setHallTheme(rawTheme);
        return sendJson(res, 200, { ok: true, theme });
      }

      if (sub === 'backup' && req.method === 'GET') {
        const snapshot = JSON.stringify(store.exportBackupSnapshot(), null, 2);
        res.writeHead(200, {
          'Content-Type': 'application/json; charset=utf-8',
          'Content-Disposition': 'attachment; filename="bangbang_accounts_backup.json"',
          'Content-Length': Buffer.byteLength(snapshot),
          'Cache-Control': 'no-store',
        });
        res.end(snapshot);
        return;
      }

      return sendJson(res, 404, { ok: false, error: 'Unknown admin endpoint.' });
    }

    // -------------------------------------------------------------------------
    // 9.5. Local Web Recharge & VIP Test Portal (/recharge, /nap, /topup, /api/recharge/*)
    // -------------------------------------------------------------------------
    if ((pathname === '/api/recharge-token' || pathname === '/api/recharge/token') && req.method === 'POST') {
      const me = resolveRequestAccount(req, parsed, store, roomManager, { requireAuth: true });
      if (!me) return sendJson(res, 401, { ok: false, error: 'Chưa đăng nhập.' });
      const nowMs = Date.now();
      if (rechargeTokens.size > 256) {
        for (const [k, v] of rechargeTokens.entries()) {
          if (!v || v.expiresAt <= nowMs) rechargeTokens.delete(k);
        }
      }
      const token = crypto.randomBytes(24).toString('hex');
      rechargeTokens.set(token, { accountOid: me.accountOid, expiresAt: nowMs + 5 * 60 * 1000 });
      return sendJson(res, 200, { ok: true, token, expiresIn: 300 });
    }

    if ((lowerPath === '/recharge' || lowerPath === '/nap' || lowerPath === '/topup') && (req.method === 'GET' || req.method === 'HEAD')) {
      let initAcc = String(parsed.searchParams.get('account') || parsed.searchParams.get('username') || '').trim();
      let initOid = Math.max(0, Math.floor(Number(parsed.searchParams.get('oid') || 0)));
      const headers = {
        'Content-Type': 'text/html; charset=utf-8',
        'Cache-Control': 'no-cache',
      };
      const rawRtoken = String(parsed.searchParams.get('rtoken') || '').trim();
      if (rawRtoken) {
        const tokAcc = resolveRechargeToken(rawRtoken, req.method === 'GET');
        if (tokAcc) {
          initAcc = tokAcc.username;
          initOid = tokAcc.accountOid;
          if (req.method === 'GET' && store.httpSessions && typeof store.httpSessions.set === 'function') {
            const browserSession = crypto.randomBytes(24).toString('hex');
            store.httpSessions.set(browserSession, {
              accountId: tokAcc.accountId,
              expiresAt: Date.now() + 2 * 3600 * 1000,
            });
            store.scheduleSave();
            headers['Set-Cookie'] = buildSessionCookieHeader(req, browserSession);
          }
        }
      }
      const html = renderRechargePortalHtml({ host, port, initialAccount: initAcc, initialOid: initOid });
      headers['Content-Length'] = Buffer.byteLength(html);
      res.writeHead(200, headers);
      if (req.method === 'HEAD') res.end();
      else res.end(html);
      return;
    }

    if (pathname === '/api/recharge/status' && req.method === 'GET') {
      const tokAcc = resolveRechargeToken(parsed.searchParams.get('rtoken'), false);
      const access = resolveRechargeAccess(req, parsed, null, store, roomManager, tokAcc);
      if (!access.ok) return sendJson(res, access.status, { ok: false, error: access.error });
      const acc = access.account;
      const accounts = access.isLocalhost
        ? store.getAllAccounts().map((a) => ({
            oid: a.accountOid,
            username: a.username,
            name: a.name,
            vipLevel: store.computeVipLevel(a.vipPoints),
            online: Boolean(roomManager && roomManager.getOnlineSession(a.accountOid)),
          }))
        : undefined;
      return sendJson(res, 200, {
        ok: true,
        isLocalhost: access.isLocalhost,
        vipThresholds: VIP_THRESHOLDS.slice(),
        account: acc ? buildRechargeAccountView(acc, store, roomManager) : null,
        ...(accounts ? { accounts } : {}),
      });
    }

    if (pathname === '/api/recharge/topup' && req.method === 'POST') {
      const body = await readJsonBody(req);
      const tokAcc = resolveRechargeToken((body && body.rtoken) || parsed.searchParams.get('rtoken'), false);
      const access = resolveRechargeAccess(req, parsed, body, store, roomManager, tokAcc);
      if (!access.ok) return sendJson(res, access.status, { ok: false, error: access.error });
      const acc = access.account;
      if (!acc) return sendJson(res, 404, { ok: false, error: 'Không tìm thấy tài khoản để nạp.' });

      const now = nowSec();
      const todayMid = vnMidnightSec();
      const vipBefore = store.computeVipLevel(acc.vipPoints);
      const curPts = Math.max(0, Math.floor(Number(acc.vipPoints || 0)));

      let xuGain = 0;
      const targetVip = Math.floor(Number(body.targetVipLevel || 0));
      if (Number.isFinite(targetVip) && targetVip >= 1 && targetVip <= VIP_THRESHOLDS.length) {
        const targetNeed = VIP_THRESHOLDS[targetVip - 1];
        xuGain = Math.max(0, targetNeed - curPts);
      } else {
        const rawXu = body.xu != null ? body.xu : body.gold != null ? body.gold : body.cash;
        if (rawXu != null) {
          const parsedXu = Math.floor(Number(rawXu));
          if (!Number.isFinite(parsedXu) || parsedXu < 0 || parsedXu > 10000000) {
            return sendJson(res, 400, { ok: false, error: 'Số Xu nạp phải từ 1 đến 10.000.000.' });
          }
          xuGain = parsedXu;
        }
      }

      const buyMonthCard = Boolean(body.buyMonthCard);
      const addSuperVipDays = Math.max(0, Math.min(365, Math.floor(Number(body.addSuperVipDays || 0))));
      const buyGrowthFund = Boolean(body.buyGrowthFund);

      if (xuGain <= 0 && !buyMonthCard && addSuperVipDays <= 0 && !buyGrowthFund && !(targetVip >= 1 && targetVip <= VIP_THRESHOLDS.length)) {
        return sendJson(res, 400, { ok: false, error: 'Vui lòng chọn gói nạp hoặc nhập số Xu > 0.' });
      }

      let addVipSec = 0;
      let addSuperVipSec = 0;
      if (!acc.stages || typeof acc.stages !== 'object') acc.stages = {};

      if (xuGain > 0) {
        acc.firstChargeCount = (Number(acc.firstChargeCount) || 0) + 1;
        acc.totalChargeCash = (Number(acc.totalChargeCash) || 0) + xuGain;
        acc.currency.m_iCash = (Number(acc.currency.m_iCash) || 0) + xuGain;
        acc.vipPoints = curPts + xuGain;
        acc.vipPointsAddToday = (Number(acc.vipPointsAddToday) || 0) + xuGain;
        acc.stages.firstChargeReady = true;
        addVipSec = 86400 * 30;
        acc.vipEndTime = Math.max(now, Number(acc.vipEndTime || 0)) + addVipSec;
        // Authentic BangBang rule: VIP 7+ (>= 40,000 pts) activates Super VIP time
        if (acc.vipPoints >= VIP_THRESHOLDS[6] && Number(acc.superVipEndTime || 0) < now + 86400 * 30) {
          addSuperVipSec = 86400 * 30;
          acc.superVipEndTime = Math.max(now, Number(acc.superVipEndTime || 0)) + addSuperVipSec;
        }
      } else if (targetVip >= 1 && targetVip <= VIP_THRESHOLDS.length && Number(acc.vipEndTime || 0) <= now) {
        addVipSec = 86400 * 30;
        acc.vipEndTime = now + addVipSec;
      }

      if (buyMonthCard) {
        const cb = acc.cashback && typeof acc.cashback === 'object' ? acc.cashback : { times: todayMid, picked: todayMid - 86400 };
        cb.times = Math.max(Number(cb.times || 0), todayMid) + 86400 * 30;
        if (!cb.picked || cb.picked > todayMid) cb.picked = todayMid - 86400;
        acc.cashback = cb;
      }

      if (addSuperVipDays > 0) {
        const addSec = addSuperVipDays * 86400;
        addSuperVipSec += addSec;
        acc.superVipEndTime = Math.max(now, Number(acc.superVipEndTime || 0)) + addSec;
        if (Number(acc.vipEndTime || 0) < acc.superVipEndTime) {
          addVipSec += addSec;
          acc.vipEndTime = acc.superVipEndTime;
        }
      }

      if (buyGrowthFund) {
        const gf = gameData && typeof gameData.getGrowthFundRewards === 'function' ? gameData.getGrowthFundRewards() : null;
        const limitId = gf ? Number(gf.limitId || 1018) : 1018;
        if (!acc.limits || typeof acc.limits !== 'object') acc.limits = {};
        acc.limits[String(limitId)] = 1;
        // Offline unlock of growth fund quests too (online session also triggers _activateGrowthFund)
        const qIds = gf && Array.isArray(gf.quests) ? gf.quests : [];
        if (!acc.quests || typeof acc.quests !== 'object') acc.quests = {};
        for (const qid of qIds) {
          if (!acc.quests[String(qid)]) {
            acc.quests[String(qid)] = {
              state: 3,
              count: 1,
              acceptTime: now,
              beginTime: now - 60,
              endTime: now + 86400 * 90,
              changeTime: 0,
            };
          }
        }
      }

      const vipAfter = store.computeVipLevel(acc.vipPoints);
      // Ensure VIP level gift floor lets newly earned VIP tier gifts be claimed
      if (vipAfter > vipBefore) {
        const nextExpectedStage = 1600 + vipBefore;
        if (!acc.stages.vipLevelStageId || Number(acc.stages.vipLevelStageId) > nextExpectedStage) {
          acc.stages.vipLevelStageId = nextExpectedStage;
        }
      }

      const parts = [];
      if (xuGain > 0) parts.push(`+${xuGain.toLocaleString('vi-VN')} Xu & +${xuGain.toLocaleString('vi-VN')} Điểm VIP`);
      if (buyMonthCard) parts.push('Thẻ Tháng (+30 ngày)');
      if (addSuperVipDays > 0) parts.push(`Super VIP (+${addSuperVipDays} ngày)`);
      if (buyGrowthFund) parts.push('Quỹ Trưởng Thành');
      const summary = parts.length ? parts.join(' · ') : `Đã đạt sẵn VIP ${vipAfter}`;
      const bulletin = `[Nạp Test] ${summary} → VIP ${vipAfter}!`;

      const pushRes =
        roomManager && typeof roomManager.pushRechargeUpdateToAccount === 'function'
          ? roomManager.pushRechargeUpdateToAccount(acc.accountOid, {
              cashGain: xuGain,
              addVipSec,
              addSuperVipSec,
              growthFund: buyGrowthFund,
              bulletin,
            })
          : { online: false, packets: [] };

      if (!Array.isArray(acc.rechargeHistory)) acc.rechargeHistory = [];
      acc.rechargeHistory.unshift({
        at: now,
        label: String(body.label || (targetVip ? `Lên VIP ${targetVip}` : summary)).slice(0, 60),
        xu: xuGain,
        vipPoints: xuGain,
        vipBefore,
        vipAfter,
        pushedOnline: pushRes.online,
      });
      if (acc.rechargeHistory.length > 30) acc.rechargeHistory.length = 30;
      store.scheduleSave();

      return sendJson(res, 200, {
        ok: true,
        message: `${summary} → VIP ${vipAfter}${pushRes.online ? ' (đã đồng bộ realtime vào game!)' : ' (đã lưu vào tài khoản offline)'}`,
        pushedOnline: pushRes.online,
        packets: pushRes.packets,
        gained: {
          xu: xuGain,
          vipPoints: xuGain,
          vipBefore,
          vipAfter,
          monthCard: buyMonthCard,
          superVipDays: addSuperVipDays,
          growthFund: buyGrowthFund,
        },
        account: buildRechargeAccountView(acc, store, roomManager),
      });
    }

    if (pathname === '/api/recharge/reset-vip' && req.method === 'POST') {
      const body = await readJsonBody(req);
      const tokAcc = resolveRechargeToken((body && body.rtoken) || parsed.searchParams.get('rtoken'), false);
      const access = resolveRechargeAccess(req, parsed, body, store, roomManager, tokAcc);
      if (!access.ok) return sendJson(res, access.status, { ok: false, error: access.error });
      const acc = access.account;
      if (!acc) return sendJson(res, 404, { ok: false, error: 'Không tìm thấy tài khoản.' });

      const now = nowSec();
      const vipBefore = store.computeVipLevel(acc.vipPoints);
      acc.vipPoints = 0;
      acc.vipEndTime = 0;
      acc.superVipEndTime = 0;
      acc.vipPointsAddToday = 0;
      acc.firstChargeCount = 0;
      acc.totalChargeCash = 0;
      acc.cashback = { times: 0, picked: 0 };
      if (!acc.limits || typeof acc.limits !== 'object') acc.limits = {};
      acc.limits['1018'] = 0;
      if (!acc.stages || typeof acc.stages !== 'object') acc.stages = {};
      acc.stages.firstChargeReady = false;
      acc.stages.firstChargeCleared = false;
      acc.stages.accumStageId = 1500;
      acc.stages.vipLevelStageId = 1600;
      if (Array.isArray(acc.stages.reaped)) {
        acc.stages.reaped = acc.stages.reaped.filter(
          (id) => id !== 1400 && !(id >= 1500 && id <= 1507) && !(id >= 1600 && id <= 1611)
        );
      }
      if (acc.stages.cleared && typeof acc.stages.cleared === 'object') {
        delete acc.stages.cleared['1400'];
        for (let s = 1500; s <= 1507; s++) delete acc.stages.cleared[String(s)];
        for (let s = 1600; s <= 1611; s++) delete acc.stages.cleared[String(s)];
      }

      const pushRes =
        roomManager && typeof roomManager.pushRechargeUpdateToAccount === 'function'
          ? roomManager.pushRechargeUpdateToAccount(acc.accountOid, {
              reset: true,
              bulletin: '[Test VIP] Đã đặt lại VIP & mốc nạp về VIP 0!',
            })
          : { online: false, packets: [] };

      if (!Array.isArray(acc.rechargeHistory)) acc.rechargeHistory = [];
      acc.rechargeHistory.unshift({
        at: now,
        label: 'Reset VIP & lịch sử mốc nạp về VIP 0',
        xu: 0,
        vipPoints: 0,
        vipBefore,
        vipAfter: 0,
        reset: true,
        pushedOnline: pushRes.online,
      });
      if (acc.rechargeHistory.length > 30) acc.rechargeHistory.length = 30;
      store.scheduleSave();

      return sendJson(res, 200, {
        ok: true,
        message: `Đã đặt lại ${acc.name} về VIP 0${pushRes.online ? ' (đã đồng bộ realtime vào game!)' : ''}`,
        pushedOnline: pushRes.online,
        packets: pushRes.packets,
        account: buildRechargeAccountView(acc, store, roomManager),
      });
    }

    // -------------------------------------------------------------------------
    // 10. Health, Status API, and Enhanced Web Dashboard
    // -------------------------------------------------------------------------
    if (pathname === '/health' || pathname === '/api/status' || pathname === '/') {
      const lanIps = getLanAddresses();
      const status = roomManager
        ? roomManager.getStatusSummary()
        : { onlinePlayers: [], activeRooms: [], activeBattles: [] };
      const wb = store.advanceWorldBoss();
      const topPlayers = store.getAllAccounts()
        .map((a) => ({
          name: a.name,
          level: a.level,
          elo: (a.stats && a.stats.elo) || 1500,
          wins: (a.stats && a.stats.wins) || 0,
        }))
        .sort((a, b) => b.elo - a.elo || b.wins - a.wins)
        .slice(0, 10);
      const guilds = store.queryGuildRankList(1, 10).datas;
      const recentMatches = store.getRecentMatches(8);

      const fullStatus = {
        ok: true,
        host,
        port,
        lanIps: lanIps.map((x) => x.address),
        clients: status.onlinePlayers.length,
        totalAccounts: store.accountsById.size,
        totalGuilds: store.guilds.size,
        sandboxAllTanks: Boolean(store.sandboxAllTanks),
        hallTheme: store.hallTheme || 'native',
        territories: store.getTerritoryList(),
        uptimeSec: Math.floor((Date.now() - startedAtMs) / 1000),
        onlinePlayers: status.onlinePlayers,
        activeRooms: status.activeRooms,
        activeBattles: status.activeBattles,
        topPlayers,
        guilds,
        recentMatches,
        worldBoss: {
          roundId: wb.roundId,
          hp: wb.hp,
          maxHp: wb.maxHp,
          active: wb.closedMs === null,
        },
      };
      if (pathname === '/health' || pathname === '/api/status') {
        return sendJson(res, 200, fullStatus);
      }
      const html = renderDashboardHtml({
        host,
        port,
        lanIps,
        status: fullStatus,
        isLocalhost: isLocalhostRequest(req),
      });
      res.writeHead(200, {
        'Content-Type': 'text/html; charset=utf-8',
        'Content-Length': Buffer.byteLength(html),
        'Cache-Control': 'no-cache',
      });
      res.end(html);
      return;
    }

    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Not Found');
    } catch (err) {
      if (err && err.status === 413) {
        if (!res.headersSent) {
          sendJson(
            res,
            413,
            { ok: false, code: 'PAYLOAD_TOO_LARGE', error: 'Dữ liệu gửi lên vượt quá giới hạn cho phép.' },
            { Connection: 'close' }
          );
        }
        return;
      }
      console.error(`[HTTP] Unhandled error on ${req.method} ${pathname}:`, err && err.stack ? err.stack : err);
      if (!res.headersSent) {
        sendJson(res, 500, { ok: false, error: 'Lỗi máy chủ nội bộ.' });
      }
    }
  };
}

module.exports = {
  createHttpHandler,
  getLanAddresses,
  isLocalhostRequest,
  buildShopXml,
  shopGoodToXmlRow,
  buildActivityTemplateXml,
  buildItemConvertXml,
  leaveTeaRoomInternal,
};
