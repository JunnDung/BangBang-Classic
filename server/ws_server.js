'use strict';

const crypto = require('crypto');
const EventEmitter = require('events');

const WS_GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11';
const MAX_FRAME_PAYLOAD = 1024 * 1024; // 1 MB max per WebSocket message
const MAX_BUFFER_BYTES = 2 * 1024 * 1024; // 2 MB max receive buffer
const MAX_FRAG_CHUNKS = 256;
const PING_INTERVAL_MS = 30000;
const IDLE_TIMEOUT_MS = 90000;
const VALID_OPCODES = new Set([0x00, 0x01, 0x02, 0x08, 0x09, 0x0a]);

class WsConnection extends EventEmitter {
  constructor(socket, req, opts = {}) {
    super();
    this.socket = socket;
    this.req = req;
    this.closed = false;
    this._closing = false;
    this._closeTimer = null;
    this._buf = Buffer.alloc(0);
    this._fragOpcode = null;
    this._fragChunks = [];
    this._fragBytes = 0;
    this._lastActivity = Date.now();
    this._maxPayload = Math.max(1024, Number(opts.maxPayload) || MAX_FRAME_PAYLOAD);
    this._maxBuffer = Math.max(this._maxPayload * 2, Number(opts.maxBuffer) || MAX_BUFFER_BYTES);
    this._idleTimeoutMs = Math.max(15000, Number(opts.idleTimeoutMs) || IDLE_TIMEOUT_MS);

    socket.setNoDelay(true);
    socket.on('data', (chunk) => this._onData(chunk));
    socket.on('close', () => this._finish());
    socket.on('end', () => this._finish());
    socket.on('error', (err) => {
      if (!this.closed && this.listenerCount('error') > 0) this.emit('error', err);
      this._finish();
    });

    this._keepalive = setInterval(() => {
      if (this.closed || this.socket.destroyed) {
        this._finish();
        return;
      }
      const idleMs = Date.now() - this._lastActivity;
      if (idleMs > this._idleTimeoutMs) {
        this.close(1001);
        return;
      }
      this.sendPing();
    }, PING_INTERVAL_MS);
    if (this._keepalive.unref) this._keepalive.unref();
  }

  _finish() {
    if (this.closed) return;
    this.closed = true;
    this._closing = true;
    if (this._closeTimer) {
      clearTimeout(this._closeTimer);
      this._closeTimer = null;
    }
    if (this._keepalive) {
      clearInterval(this._keepalive);
      this._keepalive = null;
    }
    this.req = null;
    this._buf = Buffer.alloc(0);
    this._fragChunks = [];
    this._fragBytes = 0;
    this._fragOpcode = null;
    try {
      if (this.socket && !this.socket.destroyed) {
        this.socket.destroy();
      }
    } catch (_) {}
    this.emit('close');
  }

  get isOpen() {
    return !this.closed && !this._closing && Boolean(this.socket && !this.socket.destroyed);
  }

  sendBinary(data) {
    if (this.closed || this._closing || this.socket.destroyed) return;
    this._sendFrame(0x02, Buffer.isBuffer(data) ? data : Buffer.from(data));
  }

  sendText(text) {
    if (this.closed || this._closing || this.socket.destroyed) return;
    this._sendFrame(0x01, Buffer.from(String(text), 'utf8'));
  }

  sendPing(payload) {
    if (this.closed || this._closing || this.socket.destroyed) return;
    const p = payload ? (Buffer.isBuffer(payload) ? payload.subarray(0, 125) : Buffer.from(payload).subarray(0, 125)) : Buffer.alloc(0);
    this._sendFrame(0x09, p);
  }

  sendPong(payload) {
    if (this.closed || this._closing || this.socket.destroyed) return;
    const p = payload ? (Buffer.isBuffer(payload) ? payload.subarray(0, 125) : Buffer.from(payload).subarray(0, 125)) : Buffer.alloc(0);
    this._sendFrame(0x0a, p);
  }

  close(code = 1000) {
    if (this.closed || this._closing) return;
    this._closing = true;
    if (this._keepalive) {
      clearInterval(this._keepalive);
      this._keepalive = null;
    }
    const safeCode = (Number.isInteger(code) && code >= 1000 && code <= 4999) ? code : 1000;
    const payload = Buffer.alloc(2);
    payload.writeUInt16BE(safeCode, 0);
    let ending = false;
    try {
      if (this.socket && !this.socket.destroyed) {
        this._sendFrame(0x08, payload);
        this.socket.end();
        ending = true;
      }
    } catch (_) {}
    if (ending) {
      this._closeTimer = setTimeout(() => this._finish(), 500);
      if (this._closeTimer.unref) this._closeTimer.unref();
    } else {
      this._finish();
    }
  }

  _sendFrame(opcode, payload) {
    if (this.closed || !this.socket || this.socket.destroyed) return;
    const len = payload.length;
    let header;
    if (len < 126) {
      header = Buffer.alloc(2);
      header[0] = 0x80 | (opcode & 0x0f);
      header[1] = len;
    } else if (len < 65536) {
      header = Buffer.alloc(4);
      header[0] = 0x80 | (opcode & 0x0f);
      header[1] = 126;
      header.writeUInt16BE(len, 2);
    } else {
      header = Buffer.alloc(10);
      header[0] = 0x80 | (opcode & 0x0f);
      header[1] = 127;
      header.writeUInt32BE(Math.floor(len / 4294967296), 2);
      header.writeUInt32BE(len >>> 0, 6);
    }
    try {
      this.socket.write(Buffer.concat([header, payload]));
    } catch (_) {
      this._finish();
    }
  }

  _dispatchMessage(payload, isBinary) {
    try {
      this.emit('message', payload, isBinary);
    } catch (err) {
      console.error('[WS] message handler error:', err && err.message ? err.message : err);
    }
  }

  _onData(chunk) {
    if (this.closed || !chunk || !chunk.length) return;
    this._lastActivity = Date.now();

    if (this._buf.length + chunk.length > this._maxBuffer) {
      this.close(1009);
      return;
    }
    this._buf = this._buf.length ? Buffer.concat([this._buf, chunk]) : Buffer.from(chunk);

    while (!this.closed && this._buf.length >= 2) {
      const b0 = this._buf[0];
      const b1 = this._buf[1];
      const fin = (b0 & 0x80) !== 0;
      const rsv = b0 & 0x70;
      const opcode = b0 & 0x0f;
      const masked = (b1 & 0x80) !== 0;
      let payloadLen = b1 & 0x7f;
      let offset = 2;

      if (rsv !== 0 || !VALID_OPCODES.has(opcode)) {
        this.close(1002);
        return;
      }

      const isControl = opcode >= 0x08;
      if (isControl && (!fin || payloadLen > 125)) {
        this.close(1002);
        return;
      }

      if (payloadLen === 126) {
        if (this._buf.length < 4) return;
        payloadLen = this._buf.readUInt16BE(2);
        offset = 4;
      } else if (payloadLen === 127) {
        if (this._buf.length < 10) return;
        const hi = this._buf.readUInt32BE(2);
        const lo = this._buf.readUInt32BE(6);
        if (hi > 0 || lo > this._maxPayload) {
          this.close(1009);
          return;
        }
        payloadLen = lo;
        offset = 10;
      }

      if (payloadLen > this._maxPayload) {
        this.close(1009);
        return;
      }

      const maskLen = masked ? 4 : 0;
      const totalFrameBytes = offset + maskLen + payloadLen;
      if (this._buf.length < totalFrameBytes) return;

      const payload = Buffer.from(this._buf.subarray(offset + maskLen, totalFrameBytes));
      if (masked) {
        const mask = this._buf.subarray(offset, offset + 4);
        for (let i = 0; i < payload.length; i++) {
          payload[i] ^= mask[i & 3];
        }
      }
      this._buf = this._buf.subarray(totalFrameBytes);

      if (opcode === 0x08) {
        if (this._closing) {
          this._finish();
        } else {
          this.close(1000);
        }
        return;
      }
      if (opcode === 0x09) {
        this.sendPong(payload);
        continue;
      }
      if (opcode === 0x0a) {
        continue;
      }

      if (opcode !== 0x00) {
        if (this._fragOpcode !== null) {
          this.close(1002);
          return;
        }
        if (fin) {
          this._dispatchMessage(payload, opcode === 0x02);
        } else {
          this._fragOpcode = opcode;
          this._fragChunks = [payload];
          this._fragBytes = payload.length;
        }
      } else {
        if (this._fragOpcode === null) {
          this.close(1002);
          return;
        }
        this._fragBytes += payload.length;
        if (this._fragBytes > this._maxPayload || this._fragChunks.length >= MAX_FRAG_CHUNKS) {
          this.close(1009);
          return;
        }
        this._fragChunks.push(payload);
        if (fin) {
          const full = Buffer.concat(this._fragChunks);
          const isBin = this._fragOpcode === 0x02;
          this._fragOpcode = null;
          this._fragChunks = [];
          this._fragBytes = 0;
          this._dispatchMessage(full, isBin);
        }
      }
    }
  }
}

function attachWebSocketServer(httpServer, onConnection, opts = {}) {
  httpServer.on('upgrade', (req, socket, head) => {
    const key = req.headers['sec-websocket-key'];
    if (typeof key !== 'string' || key.length < 8 || key.length > 128) {
      try {
        socket.write('HTTP/1.1 400 Bad Request\r\n\r\n');
      } catch (_) {}
      socket.destroy();
      return;
    }
    const accept = crypto
      .createHash('sha1')
      .update(key + WS_GUID)
      .digest('base64');

    const headers = [
      'HTTP/1.1 101 Switching Protocols',
      'Upgrade: websocket',
      'Connection: Upgrade',
      `Sec-WebSocket-Accept: ${accept}`,
      '\r\n',
    ];
    try {
      socket.write(headers.join('\r\n'));
    } catch (_) {
      socket.destroy();
      return;
    }

    const conn = new WsConnection(socket, req, opts);
    try {
      onConnection(conn, req);
    } catch (err) {
      console.error('[WS] upgrade handler error:', err && err.message ? err.message : err);
      conn.close(1011);
      return;
    }
    if (head && head.length > 0) {
      conn._onData(head);
    }
  });
}

module.exports = {
  WsConnection,
  attachWebSocketServer,
  MAX_FRAME_PAYLOAD,
  MAX_BUFFER_BYTES,
  MAX_FRAG_CHUNKS,
};
