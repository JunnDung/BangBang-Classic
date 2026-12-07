'use strict';

const fs = require('fs');
const path = require('path');

function parseGdConstDict(filePath, constName) {
  const raw = fs.readFileSync(filePath, 'utf8');
  const idx = raw.indexOf(`const ${constName}`);
  if (idx < 0) throw new Error(`Constant ${constName} not found in ${filePath}`);
  const start = raw.indexOf('{', idx);
  let depth = 0;
  let inStr = false;
  let esc = false;
  let end = -1;
  for (let i = start; i < raw.length; i++) {
    const ch = raw[i];
    if (inStr) {
      if (esc) esc = false;
      else if (ch === '\\') esc = true;
      else if (ch === '"') inStr = false;
    } else {
      if (ch === '"') inStr = true;
      else if (ch === '{') depth++;
      else if (ch === '}') {
        depth--;
        if (depth === 0) {
          end = i + 1;
          break;
        }
      }
    }
  }
  if (end < 0) throw new Error(`Unclosed dict ${constName} in ${filePath}`);
  const body = raw
    .slice(start, end)
    .replace(/,(\s*[}\]])/g, '$1')
    .replace(/([{,]\s*)(-?\d+)(\s*:)/g, '$1"$2"$3');
  return JSON.parse(body);
}

function parseGdConstDictAny(filePath, constNames) {
  for (const name of constNames) {
    const raw = fs.readFileSync(filePath, 'utf8');
    if (raw.indexOf(`const ${name}`) >= 0) {
      return parseGdConstDict(filePath, name);
    }
  }
  throw new Error(`None of constants [${constNames.join(', ')}] found in ${filePath}`);
}

const MAX_ARRAY_LEN = 4096;
const MAX_UTF8_LEN = 65535;
const MAX_DEPTH = 16;
const MAX_FRAME_LEN = 65535;
const MAX_STREAM_BUF = 512 * 1024;

function safeNum(val, fallback = 0) {
  const n = Number(val);
  return Number.isFinite(n) ? n : fallback;
}

class Protocol {
  constructor(clientGodotDir) {
    const coreSchema = parseGdConstDict(
      path.join(clientGodotDir, 'net/protocol/protocol_schema.gd'),
      'CLASSES'
    );
    const battleSchema = parseGdConstDict(
      path.join(clientGodotDir, 'net/battle_protocol/protocol_schema.gd'),
      'CLASSES'
    );
    this.classes = { ...coreSchema, ...battleSchema };

    const coreIdToClass = parseGdConstDictAny(
      path.join(clientGodotDir, 'net/protocol/message_ids.gd'),
      ['ID_TO_CLASS', 'BY_ID']
    );
    const battleIdToClass = parseGdConstDictAny(
      path.join(clientGodotDir, 'net/battle_protocol/message_ids.gd'),
      ['ID_TO_CLASS', 'BY_ID']
    );
    this.idToClass = { ...coreIdToClass, ...battleIdToClass };

    this.classToId = {};
    for (const [idStr, cls] of Object.entries(this.idToClass)) {
      this.classToId[cls] = Number(idStr);
    }
  }

  resolveClass(nameOrId) {
    if (typeof nameOrId === 'number') {
      const cls = this.idToClass[String(nameOrId)];
      if (!cls) throw new Error(`Unknown message id: ${nameOrId}`);
      return { id: nameOrId, className: cls };
    }
    const full = nameOrId.startsWith('sixcube.protocol.')
      ? nameOrId
      : `sixcube.protocol.${nameOrId}`;
    const id = this.classToId[full];
    if (id === undefined) throw new Error(`Unknown message class: ${nameOrId}`);
    return { id: Number(id), className: full };
  }

  _writeScalar(chunks, type, val) {
    let b;
    switch (type) {
      case 'u8':
        b = Buffer.alloc(1);
        b.writeUInt8(Math.trunc(safeNum(val)) & 0xff, 0);
        chunks.push(b);
        return;
      case 'i8':
        b = Buffer.alloc(1);
        b.writeInt8(Math.max(-128, Math.min(127, Math.trunc(safeNum(val)))), 0);
        chunks.push(b);
        return;
      case 'u16':
        b = Buffer.alloc(2);
        b.writeUInt16LE(Math.trunc(safeNum(val)) & 0xffff, 0);
        chunks.push(b);
        return;
      case 'i16':
        b = Buffer.alloc(2);
        b.writeInt16LE(Math.max(-32768, Math.min(32767, Math.trunc(safeNum(val)))), 0);
        chunks.push(b);
        return;
      case 'u32':
        b = Buffer.alloc(4);
        b.writeUInt32LE(Math.trunc(safeNum(val)) >>> 0, 0);
        chunks.push(b);
        return;
      case 'i32':
        b = Buffer.alloc(4);
        b.writeInt32LE(Math.trunc(safeNum(val)) | 0, 0);
        chunks.push(b);
        return;
      case 'f32':
        b = Buffer.alloc(4);
        b.writeFloatLE(safeNum(val), 0);
        chunks.push(b);
        return;
      case 'utf8': {
        let strBuf = Buffer.from(val == null ? '' : String(val), 'utf8');
        if (strBuf.length > MAX_UTF8_LEN) {
          strBuf = strBuf.subarray(0, MAX_UTF8_LEN);
        }
        const lenBuf = Buffer.alloc(2);
        lenBuf.writeUInt16LE(strBuf.length, 0);
        chunks.push(lenBuf, strBuf);
        return;
      }
      case 'u64_words': {
        b = Buffer.alloc(8);
        let lo = 0;
        let hi = 0;
        if (val && typeof val === 'object') {
          lo = Math.trunc(safeNum(val.lowpart)) >>> 0;
          hi = Math.trunc(safeNum(val.hipart)) >>> 0;
        } else if (typeof val === 'bigint') {
          lo = Number(val & 0xffffffffn) >>> 0;
          hi = Number((val >> 32n) & 0xffffffffn) >>> 0;
        } else {
          const n = Math.max(0, Math.floor(safeNum(val)));
          lo = n % 4294967296 >>> 0;
          hi = Math.floor(n / 4294967296) >>> 0;
        }
        b.writeUInt32LE(lo, 0);
        b.writeUInt32LE(hi, 4);
        chunks.push(b);
        return;
      }
      case 'i64_words': {
        b = Buffer.alloc(8);
        let lo = 0;
        let hi = 0;
        if (val && typeof val === 'object') {
          lo = Math.trunc(safeNum(val.lowpart)) >>> 0;
          hi = Math.trunc(safeNum(val.hipart)) | 0;
        } else {
          const n = Math.floor(safeNum(val));
          lo = (n >>> 0);
          hi = Math.floor(n / 4294967296) | 0;
        }
        b.writeUInt32LE(lo, 0);
        b.writeInt32LE(hi, 4);
        chunks.push(b);
        return;
      }
      default:
        throw new Error(`Unsupported scalar type: ${type}`);
    }
  }

  _writeField(chunks, field, val, depth = 0) {
    if (depth > MAX_DEPTH) throw new Error('Max struct encode depth exceeded');
    if (field.kind === 'scalar') {
      this._writeScalar(chunks, field.type, val);
    } else if (field.kind === 'struct') {
      this._writeStruct(chunks, field.class, val || {}, depth + 1);
    } else if (field.kind === 'array') {
      const arr = Array.isArray(val) ? val : [];
      const lenType = field.length_type || 'u16';
      const maxLen = lenType === 'u8' ? 255 : Math.min(arr.length, MAX_ARRAY_LEN);
      const count = Math.min(arr.length, maxLen);
      this._writeScalar(chunks, lenType, count);
      for (let i = 0; i < count; i++) {
        this._writeField(chunks, field.element, arr[i], depth + 1);
      }
    } else {
      throw new Error(`Unsupported field kind: ${field.kind}`);
    }
  }

  _writeStruct(chunks, className, obj, depth = 0) {
    if (depth > MAX_DEPTH) throw new Error('Max struct encode depth exceeded');
    const def = this.classes[className];
    if (!def) throw new Error(`Schema not found for class: ${className}`);
    const data = obj && typeof obj === 'object' ? obj : {};
    for (const field of def.fields) {
      this._writeField(chunks, field, data[field.name], depth + 1);
    }
  }

  encodeBody(className, obj) {
    const chunks = [];
    this._writeStruct(chunks, className, obj || {}, 0);
    return Buffer.concat(chunks);
  }

  encodeRawFrame(msgId, bodyBuf, seq = 0) {
    const body = Buffer.isBuffer(bodyBuf) ? bodyBuf : (bodyBuf ? Buffer.from(bodyBuf) : Buffer.alloc(0));
    const totalLen = 8 + body.length;
    if (totalLen > MAX_FRAME_LEN) {
      throw new Error(`Frame length ${totalLen} exceeds u16 maximum (${MAX_FRAME_LEN}) for msgId=${msgId}`);
    }
    const header = Buffer.alloc(8);
    header.writeUInt16LE(totalLen, 0);
    header.writeInt16LE(Math.max(-32768, Math.min(32767, Math.trunc(safeNum(msgId)))), 2);
    header.writeUInt32LE(Math.trunc(safeNum(seq)) >>> 0, 4);
    return Buffer.concat([header, body]);
  }

  encodeFrame(nameOrId, obj, seq = 0) {
    const { id, className } = this.resolveClass(nameOrId);
    const body = this.encodeBody(className, obj);
    return this.encodeRawFrame(id, body, seq);
  }

  encodeProtocolVersionReply() {
    // game_client.gd:1606 requires type == 903 and exact frame.size() == 20
    return this.encodeRawFrame(903, Buffer.alloc(12), 0);
  }

  _readScalar(buf, cursor, type) {
    const off = cursor.offset;
    switch (type) {
      case 'u8':
        if (off + 1 > buf.length) throw new Error('EOF u8');
        cursor.offset += 1;
        return buf.readUInt8(off);
      case 'i8':
        if (off + 1 > buf.length) throw new Error('EOF i8');
        cursor.offset += 1;
        return buf.readInt8(off);
      case 'u16':
        if (off + 2 > buf.length) throw new Error('EOF u16');
        cursor.offset += 2;
        return buf.readUInt16LE(off);
      case 'i16':
        if (off + 2 > buf.length) throw new Error('EOF i16');
        cursor.offset += 2;
        return buf.readInt16LE(off);
      case 'u32':
        if (off + 4 > buf.length) throw new Error('EOF u32');
        cursor.offset += 4;
        return buf.readUInt32LE(off);
      case 'i32':
        if (off + 4 > buf.length) throw new Error('EOF i32');
        cursor.offset += 4;
        return buf.readInt32LE(off);
      case 'f32': {
        if (off + 4 > buf.length) throw new Error('EOF f32');
        cursor.offset += 4;
        const v = buf.readFloatLE(off);
        return Number.isFinite(v) ? v : 0;
      }
      case 'utf8': {
        if (off + 2 > buf.length) throw new Error('EOF utf8 len');
        const len = buf.readUInt16LE(off);
        if (len > MAX_UTF8_LEN || off + 2 + len > buf.length) throw new Error('EOF utf8 body');
        cursor.offset += 2 + len;
        return buf.subarray(off + 2, off + 2 + len).toString('utf8');
      }
      case 'u64_words': {
        if (off + 8 > buf.length) throw new Error('EOF u64_words');
        cursor.offset += 8;
        return { lowpart: buf.readUInt32LE(off), hipart: buf.readUInt32LE(off + 4) };
      }
      case 'i64_words': {
        if (off + 8 > buf.length) throw new Error('EOF i64_words');
        cursor.offset += 8;
        return { lowpart: buf.readUInt32LE(off), hipart: buf.readInt32LE(off + 4) };
      }
      default:
        throw new Error(`Unsupported scalar type: ${type}`);
    }
  }

  _readField(buf, cursor, field, depth = 0) {
    if (depth > MAX_DEPTH) throw new Error('Max struct decode depth exceeded');
    if (field.kind === 'scalar') {
      return this._readScalar(buf, cursor, field.type);
    }
    if (field.kind === 'struct') {
      return this._readStruct(buf, cursor, field.class, depth + 1);
    }
    if (field.kind === 'array') {
      const lenType = field.length_type || 'u16';
      const count = this._readScalar(buf, cursor, lenType);
      if (count < 0 || count > MAX_ARRAY_LEN) {
        throw new Error(`Array length out of bounds: ${count}`);
      }
      const arr = [];
      for (let i = 0; i < count; i++) {
        arr.push(this._readField(buf, cursor, field.element, depth + 1));
      }
      return arr;
    }
    throw new Error(`Unsupported field kind: ${field.kind}`);
  }

  _readStruct(buf, cursor, className, depth = 0) {
    if (depth > MAX_DEPTH) throw new Error('Max struct decode depth exceeded');
    const def = this.classes[className];
    if (!def) throw new Error(`Schema not found for class: ${className}`);
    const out = {};
    for (const field of def.fields) {
      out[field.name] = this._readField(buf, cursor, field, depth + 1);
    }
    return out;
  }

  decodeFrame(frameBuf) {
    let type;
    let seq = 0;
    let className;
    let body;
    try {
      if (!Buffer.isBuffer(frameBuf)) {
        if (frameBuf instanceof Uint8Array) frameBuf = Buffer.from(frameBuf);
        else return { ok: false, error: 'invalid buffer' };
      }
      if (frameBuf.length < 8) return { ok: false, error: 'frame too short' };
      const length = frameBuf.readUInt16LE(0);
      type = frameBuf.readInt16LE(2);
      seq = frameBuf.readUInt32LE(4);
      if (length < 8 || length > frameBuf.length) {
        return { ok: false, type, seq, error: `frame length mismatch (${length} vs ${frameBuf.length})` };
      }
      body = frameBuf.subarray(8, length);
      className = this.idToClass[String(type)];
      if (!className || !this.classes[className]) {
        return { ok: true, raw: true, type, seq, body };
      }
      const cursor = { offset: 0 };
      const value = this._readStruct(body, cursor, className, 0);
      const shortName = className.replace(/^sixcube\.protocol\./, '');
      // Tolerates trailing 0-padding added by Flash/Godot 8-byte alignment
      return { ok: true, raw: false, type, seq, className, shortName, value, body };
    } catch (err) {
      return {
        ok: false,
        type,
        seq,
        className,
        body,
        error: err && err.message ? err.message : 'decode error',
      };
    }
  }
}

class FrameStreamReader {
  constructor(opts = {}) {
    this.buf = Buffer.alloc(0);
    this.maxBuf = Math.max(65536, Number(opts.maxBuf) || MAX_STREAM_BUF);
    this.overflowCount = 0;
  }

  push(chunk) {
    if (!chunk || !chunk.length) return [];
    const part = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    if (this.buf.length + part.length > this.maxBuf) {
      // Drop oversized buffered stream safely instead of unbounded memory growth
      this.buf = Buffer.alloc(0);
      this.overflowCount += 1;
      return [];
    }
    this.buf = this.buf.length ? Buffer.concat([this.buf, part]) : Buffer.from(part);
    const frames = [];
    while (this.buf.length >= 2) {
      const len = this.buf.readUInt16LE(0);
      if (len < 8 || len > MAX_FRAME_LEN) {
        // Resync guard
        this.buf = Buffer.alloc(0);
        break;
      }
      if (this.buf.length < len) break;
      frames.push(Buffer.from(this.buf.subarray(0, len)));
      this.buf = this.buf.subarray(len);
    }
    return frames;
  }
}

module.exports = {
  Protocol,
  FrameStreamReader,
  MAX_ARRAY_LEN,
  MAX_UTF8_LEN,
  MAX_DEPTH,
  MAX_FRAME_LEN,
  MAX_STREAM_BUF,
};
