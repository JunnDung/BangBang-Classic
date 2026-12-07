'use strict';

const http = require('http');
const path = require('path');
const { Protocol } = require('./protocol');
const { attachWebSocketServer } = require('./ws_server');
const { PersistenceStore } = require('./persistence');
const { createHttpHandler, getLanAddresses } = require('./http_api');
const { RoomManager, handleLoginWs } = require('./room_manager');

const ROOT_DIR = path.resolve(__dirname, '..');
const CLIENT_DIR = path.join(ROOT_DIR, 'client_godot');
const PUBLIC_DIR = path.join(__dirname, 'public');

function tryLoadModule(relPath) {
  try {
    return require(relPath);
  } catch (err) {
    if (err && err.code === 'MODULE_NOT_FOUND') return null;
    console.error(`[SERVER] Error loading ${relPath}:`, err.message);
    return null;
  }
}

function createServer(options = {}) {
  const host = options.host || process.env.HOST || '0.0.0.0';
  const port = Number(options.port != null ? options.port : (process.env.PORT || 8081));
  const startedAtMs = Date.now();

  const protocol = new Protocol(CLIENT_DIR);
  let gameData = options.gameData || tryLoadModule('./game_data');
  let battleEngine = options.battleEngine || tryLoadModule('./battle_engine');

  const getGameData = () => {
    if (!gameData) gameData = tryLoadModule('./game_data');
    return gameData;
  };
  const getBattleEngine = () => {
    if (!battleEngine) battleEngine = tryLoadModule('./battle_engine');
    return battleEngine;
  };

  const store = new PersistenceStore({
    filePath: options.accountsFile || process.env.ACCOUNTS_FILE,
    gameData: getGameData(),
  });

  const roomManager = new RoomManager({
    protocol,
    store,
    host,
    port,
    getGameData,
    getBattleEngine,
  });

  const httpHandler = createHttpHandler({
    host,
    port,
    publicDir: PUBLIC_DIR,
    store,
    roomManager,
    getGameData,
    startedAtMs,
  });

  const server = http.createServer((req, res) => {
    Promise.resolve(httpHandler(req, res)).catch((err) => {
      console.error('[HTTP] Unhandled error:', err);
      if (!res.headersSent) {
        res.writeHead(500, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({ ok: false, error: 'Internal Server Error' }));
      }
    });
  });

  attachWebSocketServer(server, (ws, req) => {
    let pathname = '/';
    try {
      pathname = new URL(req.url, `http://${req.headers.host || '127.0.0.1'}`).pathname;
    } catch (_) {}
    if (pathname === '/ws/login') {
      handleLoginWs(ws, { protocol, store, host, port });
    } else if (pathname === '/ws/gate') {
      roomManager.attachGateConnection(ws);
    } else {
      ws.close(1008);
    }
  });

  const shutdown = () => {
    if (typeof roomManager.shutdown === 'function') {
      roomManager.shutdown();
    }
    for (const battle of roomManager.battles.values()) {
      try {
        if (typeof battle.stop === 'function') battle.stop();
      } catch (_) {}
    }
    for (const sess of Array.from(roomManager.allSessions)) {
      try {
        sess.ws.close(1001);
      } catch (_) {}
    }
    store.flushSync();
  };

  return { server, protocol, store, roomManager, host, port, shutdown, getGameData, getBattleEngine };
}

function parseCliArgs(argv = []) {
  const out = {};
  for (let i = 0; i < argv.length; i++) {
    const arg = String(argv[i] || '');
    if (arg === '--port' || arg === '-p') {
      const next = Number(argv[i + 1]);
      if (Number.isFinite(next) && next > 0 && next <= 65535) {
        out.port = Math.trunc(next);
        i++;
      }
    } else if (arg.startsWith('--port=')) {
      const val = Number(arg.slice('--port='.length));
      if (Number.isFinite(val) && val > 0 && val <= 65535) out.port = Math.trunc(val);
    } else if (arg === '--host' || arg === '-h') {
      const next = String(argv[i + 1] || '').trim();
      if (next && !next.startsWith('-')) {
        out.host = next;
        i++;
      }
    } else if (arg.startsWith('--host=')) {
      const val = arg.slice('--host='.length).trim();
      if (val) out.host = val;
    } else if (arg === '--accounts') {
      const next = String(argv[i + 1] || '').trim();
      if (next && !next.startsWith('-')) {
        out.accountsFile = next;
        i++;
      }
    } else if (arg.startsWith('--accounts=')) {
      const val = arg.slice('--accounts='.length).trim();
      if (val) out.accountsFile = val;
    }
  }
  return out;
}

if (require.main === module) {
  const cli = parseCliArgs(process.argv.slice(2));
  const app = createServer(cli);
  const { server, protocol, store, host, port, shutdown, getGameData, getBattleEngine } = app;

  let exiting = false;
  const onSignal = (sig) => {
    if (exiting) return;
    exiting = true;
    console.log(`\n[SERVER] Received ${sig}, saving accounts and shutting down...`);
    shutdown();
    server.close(() => process.exit(0));
    setTimeout(() => process.exit(0), 1500).unref();
  };
  process.on('SIGINT', () => onSignal('SIGINT'));
  process.on('SIGTERM', () => onSignal('SIGTERM'));

  server.on('error', (err) => {
    if (err && err.code === 'EADDRINUSE') {
      console.error(`[SERVER] Loi: Cong ${host}:${port} dang duoc su dung boi tien trinh khac (EADDRINUSE).`);
      console.error(`[SERVER] Hay tat server dang chay tren cong ${port} hoac doi cong: set PORT=8085 && start_server.bat`);
    } else if (err && err.code === 'EACCES') {
      console.error(`[SERVER] Loi: Khong co quyen mo cong ${host}:${port} (EACCES). Hay chon cong >= 1024 hoac chay bang quyen Administrator.`);
    } else {
      console.error(`[SERVER] Loi khoi dong may chu (${host}:${port}):`, err && err.message ? err.message : err);
    }
    try {
      shutdown();
    } catch (_) {}
    process.exit(1);
  });

  server.listen(port, host, () => {
    const lanIps = getLanAddresses();
    const gd = getGameData();
    const be = getBattleEngine();
    const gdStats = gd && typeof gd.getStats === 'function' ? gd.getStats() : null;
    const localUrl = (host === '0.0.0.0' || host === '::' || host === '127.0.0.1')
      ? `http://127.0.0.1:${port}/`
      : `http://${host}:${port}/`;

    console.log('===============================================================');
    console.log('  BangBang Classic Multiplayer Backend is RUNNING!');
    console.log('===============================================================');
    console.log(`  Bind Address  : ${host}:${port}`);
    console.log(`  Local URL     : ${localUrl}`);
    if (lanIps.length > 0) {
      for (const item of lanIps) {
        console.log(`  LAN/VPN URL   : http://${item.address}:${port}/  (${item.iface})`);
      }
    }
    console.log(`  WebSockets    : /ws/login & /ws/gate`);
    console.log(`  Protocol      : ${Object.keys(protocol.classes).length} structs loaded`);
    console.log(`  Accounts      : ${store.accountsById.size} persisted in ${store.filePath}`);
    console.log(`  Backup File   : ${store.backupPath} (auto-rotating + auto-recovery)`);
    console.log(
      `  Game Data     : ${
        gdStats
          ? `${gdStats.tanks || 0} tanks, ${gdStats.skills || 0} skills, ${gdStats.maps || 0} maps, ${gdStats.shopGoods || 0} shop goods`
          : gd
          ? 'loaded'
          : 'fallback static catalogs (game_data.js not yet built)'
      }`
    );
    console.log(`  Battle Engine : ${be && be.BattleSession ? 'ready (authoritative 20Hz)' : 'pending'}`);
    console.log('===============================================================');
  });
}

module.exports = { createServer, parseCliArgs };
