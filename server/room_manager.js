'use strict';

const { FrameStreamReader } = require('./protocol');
const {
  nowSec,
  todayKey,
  vnDateParts,
  vnMidnightSec,
  hashPassword,
  verifyPassword,
  GUILD_SKILL_SLOTS,
  DEFAULT_MASTER_HALO_ID,
  SUPPORTED_HALO_IDS,
  SUPPORTED_HALO_SET,
} = require('./persistence');

const DRAFT_BOT_TANK_POOL = [
  10000001, 10000002, 10000003, 10000008, 10000019,
  10000029, 10000031, 10000035, 10000044, 10000051,
  10000055, 10000061, 10000084, 10000095, 10000102,
];

const WEEKLY_FREE_TANK_IDS = [10000001, 10000003, 10000019, 10000008, 10000044, 10000055];
const PLAYER_RENAME_CARD = 2600002;
const CRYSTAL_PIECE_ITEM = 8000024;

const BUILTIN_GIFTCODES = {
  BANGBANG2026: {
    label: 'Quà Tân Niên BangBang 2026',
    golden: 50000,
    silver: 5000,
    cash: 1000,
    items: [
      { itemId: 2600004, count: 10 }, // 10 Cầu Thần Bí
      { itemId: 2004603, count: 5 },  // 5 Rương Quà
      { itemId: 8000009, count: 5 },  // 5 Thẻ Nghiên Cứu Skin
    ],
  },
  VIPMAX: {
    label: 'Gói Đặc Quyền VIP Max',
    cash: 50000,
    golden: 50000,
    silver: 20000,
    vipPoints: 200000,
    items: [{ itemId: 2600004, count: 20 }],
  },
  TANKALL: {
    label: 'Gói Mở Khóa Toàn Bộ 96 Tank',
    unlockAllTanks: true,
    golden: 100000,
    items: [],
  },
  WELCOME: {
    label: 'Quà Chào Mừng BangBang LAN',
    golden: 30000,
    silver: 10000,
    items: [{ itemId: 2600004, count: 5 }],
  },
};

const CLASSIC_MAPS = [
  1, 4, 7, 9, 10, 12, 14, 17, 18, 19, 20, 21, 30, 34, 35, 36, 37, 40, 50, 70, 169, 170, 333, 334,
];

const PVP_REP_MODES = new Set([1, 2, 5, 6, 9, 11, 12, 13, 100]);
const TRAINING_BOT_MAPS = new Set([82, 101, 102, 103, 150, 151, 152, 153, 166, 167, 168, 175]);
const EGG_HAMMERS = {
  2001009: 2001010, 2003007: 2003010, 2003008: 2003011, 2003009: 2003012,
  2003109: 2003110, 2003114: 2003115, 2004077: 2004078, 2004140: 2004141,
  3000157: 3000156, 3000158: 3000156, 3000159: 3000156, 3000160: 3000156,
  3000201: 3000156, 3000202: 3000156, 3000203: 3000156, 3000204: 3000156,
  3000205: 3000156, 3000206: 3000156, 3000207: 3000156, 3000208: 3000156,
  3000209: 3000156, 3000210: 3000156, 3000211: 3000156, 3000212: 3000156,
  3000213: 3000156, 3000214: 3000156, 3000215: 3000156, 3000216: 3000156,
  3000217: 3000156, 3000218: 3000156, 3000219: 3000156, 3000220: 3000156,
  3000221: 3000156, 3000222: 3000156, 3000223: 3000156, 3000224: 3000156,
  3000225: 3000156, 3000226: 3000156, 3000227: 3000156, 3000228: 3000156,
  3000229: 3000156, 3000230: 3000156, 3000231: 3000156, 3000232: 3000156,
  3000233: 3000156, 3000234: 3000156, 3000235: 3000156, 3000236: 3000156,
  3000237: 3000156, 3000238: 3000156, 3000239: 3000156, 3000240: 3000156,
  3000241: 3000156, 3000242: 3000156, 3000247: 3000156, 3000249: 3000156,
  3000250: 3000156, 3000251: 3000156, 3000252: 3000156, 3000254: 3000156,
  3000255: 3000156, 3000256: 3000156, 3000257: 3000156, 3000258: 3000156,
  3000259: 3000156, 3000260: 3000156, 3000261: 3000156, 3000262: 3000156,
  3000263: 3000156, 3000264: 3000156, 3000265: 3000156, 3000266: 3000156,
  3000267: 3000156, 3000268: 3000156, 3000269: 3000156, 3000270: 3000156,
  3000272: 3000156, 3000273: 3000156, 3000274: 3000156, 3000275: 3000156,
  3000276: 3000156, 3000277: 3000156, 3000296: 3000156, 3000298: 3000156,
  3000299: 3000156, 3000300: 3000156, 3001001: 3000156, 3001002: 3000156,
  3001003: 3000156, 3001004: 3000156, 3001005: 3000156, 3001006: 3000156,
  3001007: 3000156, 3001008: 3000156, 3001009: 3000156, 3001010: 3000156,
  3001011: 3000156, 3001012: 3000156, 3001013: 3000156, 3001014: 3000156,
  3001015: 3000156, 3001016: 3000156, 3001017: 3000156, 3001018: 3000156,
};

const BOT_PROFILES = [
  { tankId: 10000003, name: 'Bot Gấu Trúc' },
  { tankId: 10000019, name: 'Bot Phi Dực' },
  { tankId: 10000001, name: 'Bot Iron Man' },
  { tankId: 10000008, name: 'Bot Người Nhện' },
  { tankId: 10000002, name: 'Bot Groot' },
  { tankId: 10000029, name: 'Bot Sát Thủ' },
  { tankId: 10000031, name: 'Bot Pháo Thủ' },
  { tankId: 10000035, name: 'Bot Chiến Binh' },
  { tankId: 10000051, name: 'Bot Lôi Thần' },
  { tankId: 10000061, name: 'Bot Xạ Thủ' },
];

const BONFIRE_WOOD_ITEM = 3205525;
const BONFIRE_PRESENT_DROPS = [
  2600085, 2600086, 2600087, 2600088, 2600089,
  2600090, 2600091, 2600092, 2600093, 2600094,
];
const BONFIRE_CONVERTS = {
  9902801: { materials: [{ itemId: 2600116, count: 50 }], coinType: 2, price: 100000, newItemId: 2020002, newItemCount: 1 },
  9902802: { materials: [{ itemId: 3205526, count: 60 }], coinType: 0, price: 0, newItemId: 3205525, newItemCount: 1 },
};
const GUILD_CARD_CREATE = 2600007;
const GUILD_CARD_RENAME_GUILD = 2600006;
const GUILD_CARD_RENAME_TEAM = 2600003;
const GUILD_DONATION_ITEM = 8000002;
const SWEEP_TICKET_ITEM = 8000006;
const SKIN_CARD_ITEM = 8000009;
const STAGE_DROPS_ID = 9;
const MAX_TANK_LEVEL = 6;
const MAX_TANK_STTH = 10;

// ---- Binary Helpers for Raw S2C/C2S Payloads ----
function msToU64Words(ms) {
  const n = Math.max(0, Math.floor(ms));
  return {
    lowpart: (n % 4294967296) >>> 0,
    hipart: Math.floor(n / 4294967296) >>> 0,
  };
}

function packPstr(str) {
  const b = Buffer.from(String(str || ''), 'utf8');
  const hdr = Buffer.alloc(2);
  hdr.writeUInt16LE(b.length, 0);
  return Buffer.concat([hdr, b]);
}

function readPstr(buf, offset = 0) {
  if (!buf || offset + 2 > buf.length) return { str: '', next: offset };
  const len = buf.readUInt16LE(offset);
  const start = offset + 2;
  if (start + len > buf.length) return { str: '', next: buf.length };
  return { str: buf.subarray(start, start + len).toString('utf8'), next: start + len };
}

function packU32(val) {
  const b = Buffer.alloc(4);
  b.writeUInt32LE((Number(val) || 0) >>> 0, 0);
  return b;
}

function calcMilitaryStars(account) {
  if (!account || !Array.isArray(account.tanks)) return 5;
  let total = 0;
  for (const t of account.tanks) {
    if (Number(t.m_contType) === 0) {
      total += Math.max(1, Number(t.m_level) || 1);
    }
  }
  return Math.max(5, total);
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

// ---- Protocol Struct Builders ----
function buildCharBasic(account) {
  const st = account.stages || {};
  const cb = account.cashback || {};
  const buffs = account.activeBuffs && typeof account.activeBuffs === 'object' ? account.activeBuffs : {};
  const vipPts = Math.max(0, Number(account.vipPoints || 0));
  const vipEnd = Math.max(0, Number(account.vipEndTime || 0));
  const superVipEnd = Math.max(0, Number(account.superVipEndTime || 0));
  return {
    account_oid: account.accountOid,
    sexes: account.sex,
    level: account.level,
    vipTime: vipEnd,
    exp: account.exp,
    tankExpDoubleTime: Math.max(0, Number(buffs.tankExpDoubleTime || 0)),
    expDoubleTime: Math.max(0, Number(buffs.expDoubleTime || 0)),
    tokenDoubleTime: Math.max(0, Number(buffs.tokenDoubleTime || 0)),
    materialDoubleTime: Math.max(0, Number(buffs.materialDoubleTime || 0)),
    tokenDoubleUse: Math.max(0, Number(buffs.tokenDoubleUse || 0)),
    materialDoubleUse: Math.max(0, Number(buffs.materialDoubleUse || 0)),
    tankExpDoubleUse: Math.max(0, Number(buffs.tankExpDoubleUse || 0)),
    milLevel: account.milLevel,
    milExp: account.milExp || 1000,
    sprayId: account.sprayId,
    vipPoints: vipPts,
    vipPointsAddToday: Math.max(0, Number(account.vipPointsAddToday || 0)),
    avatarId: account.avatarId,
    decorateId: account.decorateId,
    iFizz: Number(account.iFizz || 0),
    iWeekFizz: Number(account.iWeekFizz || 0),
    vipTankTryTime: 0,
    superVipTime: superVipEnd,
    actionFlag: 1, // enables Talent UI
    thew: Number(account.thew != null ? account.thew : 200),
    thew_buy: Number(account.thewBuy || 0),
    create_time: account.createTime,
    online_time: account.onlineTime || 3600,
    honor_id: account.honorId || 0,
    goldenPool: Number((account.goldenPool && account.goldenPool.drawsLeft) != null ? account.goldenPool.drawsLeft : 5),
    rlteStageCount: Number(st.rouletteCount || 0),
    setting_flag: account.settingFlag || 0,
    cashback_times: Number(cb.times || 0),
    cashback_picked: Number(cb.picked || 0),
    prentice_cashback: 0,
    graduate_count: Math.max(0, Number(account.graduateCount || 0)),
    grocery_add: account.groceryAdd || 0,
    gm_level: Math.max(0, Number(account.gmLevel || 0)),
    hasTankSoulRankAward: 0,
    nMilitaryStar: account.militaryStar || calcMilitaryStars(account),
    name: account.name,
    charUuid: account.charUuid,
  };
}

function buildCharBrief(store, account, camp = 1) {
  const tank = store.getActiveTank(account) || {
    m_tpltId: 10000001,
    m_level: 5,
    m_externalId: 123,
    m_haloId: 0,
    m_skinFrameType: 0,
    m_comSkillId: 0,
  };
  const s = account.stats || { elo: 1500, eloSectionId: 11 };
  const helper = store.getActiveHelper(account);
  const helperAtk = helper ? store.computeHelperScore(helper) : 0;
  const mg = store.getMemberGuild(account.accountOid);
  return {
    charData: {
      nAcctId: account.accountOid,
      szCharUuid: account.charUuid,
      szName: account.name,
      bLevel: account.level,
      bSex: account.sex,
      nVipLevel: store && typeof store.computeVipLevel === 'function' ? store.computeVipLevel(account.vipPoints) : 0,
      eloSectionId: s.eloSectionId || 11,
      preEloSectionId: s.preEloSectionId || s.eloSectionId || 11,
      nAvatar: account.avatarId,
      nDecorateId: account.decorateId || 0,
      nGraduate: Math.max(0, Number(account.graduateCount || 0)),
      iElo: s.elo || 1500,
      nHonorId: account.honorId || 0,
      nBoosterAttack: helperAtk,
      nMilitaryStar: account.militaryStar || calcMilitaryStars(account),
      nTeamPlace: mg && mg.team && typeof store.getTeamRank === 'function' ? store.getTeamRank(mg.team.id) : 0,
      szTeamName: mg && mg.team ? mg.team.name : '',
    },
    otherData: {
      tankId: tank.m_tpltId,
      tankLevel: tank.m_level,
      tryTank: tank.m_contType === 0 ? 0 : 1,
      btItemId: helper ? helper.m_templateId : 0,
      btRank: helper ? helper.m_rank : 0,
      btLevel: helper ? helper.m_level : 0,
      btUpLevel: helper ? helper.m_upLevel : 0,
      btUpCost: helper ? helper.m_upCost : 0,
      btRankCost: helper ? helper.m_rankCost : 0,
      honorId: account.honorId || 0,
      tankExternal: tank.m_externalId,
      haloId: tank.m_haloId || 0,
      skinFrameType: tank.m_skinFrameType || 0,
      btAtk: helperAtk,
      tankPartScore: 100,
      commandSkill:
        (typeof store.buildPlayerProgression === 'function'
          ? store.buildPlayerProgression(account, tank).encodedCommandSkill
          : 0) ||
        tank.m_comSkillId ||
        0,
      sprayId: account.sprayId || 1,
    },
    regionUid: 299001,
    nIp: 0x7f000001,
    bCamp: camp,
    buffVec: [],
  };
}

function buildBotBrief(store, botOid, name, camp = 2, tankId = 10000003) {
  const ext = store._getTankExternal(tankId, 5);
  return {
    charData: {
      nAcctId: botOid,
      szCharUuid: `bot-${botOid}`,
      szName: name,
      bLevel: 20,
      bSex: 1,
      nVipLevel: 2,
      eloSectionId: 5,
      preEloSectionId: 5,
      nAvatar: 2801002,
      nDecorateId: 0,
      nGraduate: 0,
      iElo: 1200,
      nHonorId: 0,
      nBoosterAttack: 300,
      nMilitaryStar: 2,
      nTeamPlace: 0,
      szTeamName: 'AI Bot',
    },
    otherData: {
      tankId,
      tankLevel: 5,
      tryTank: 0,
      btItemId: 0,
      btRank: 0,
      btLevel: 0,
      btUpLevel: 0,
      btUpCost: 0,
      btRankCost: 0,
      honorId: 0,
      tankExternal: ext,
      haloId: 0,
      skinFrameType: 0,
      btAtk: 0,
      tankPartScore: 50,
      commandSkill: 0,
      sprayId: 1,
    },
    regionUid: 299001,
    nIp: 0x7f000001,
    bCamp: camp,
    buffVec: [],
  };
}

function buildBuddyBrief(account, onlineSession, store = null) {
  const online = onlineSession ? 1 : 0;
  let state = 0;
  let roomType = 0;
  if (onlineSession) {
    if (onlineSession.battle) {
      state = 4; // PS_BATTLE
      roomType = onlineSession.battle.roomType || 1;
    } else if (onlineSession.room) {
      state = 2; // PS_ROOM
      roomType = onlineSession.room.type || 1;
    } else {
      state = 1; // online lobby/hall
    }
  }
  return {
    m_accountId: account.accountOid,
    m_charUuid: account.charUuid,
    m_name: account.name,
    m_usedName: '',
    m_level: account.level,
    m_sex: account.sex,
    m_online: online,
    m_state: state,
    m_roomType: roomType,
    m_vipLevel: store && typeof store.computeVipLevel === 'function' ? store.computeVipLevel(account.vipPoints) : 0,
    m_gmLevel: Math.max(0, Number(account.gmLevel || 0)),
    m_eloSectionId: (account.stats && account.stats.eloSectionId) || 11,
    m_elo: (account.stats && account.stats.elo) || 1500,
    m_nSessionTime: nowSec(),
    m_lastLoginTime: account.lastLoginTime || nowSec(),
    m_avatarId: account.avatarId,
    m_decorateId: account.decorateId || 0,
    m_nHonorId: account.honorId || 0,
    m_nBoosterAttack: store ? store.computeAccountPower(account) : 500,
  };
}

function buildGuildInfoStruct(store, guild) {
  const leader = store.getAccountById(guild.leaderOid);
  const vice = guild.viceOid ? store.getAccountById(guild.viceOid) : null;
  return {
    nGuildId: guild.id,
    strName: guild.name,
    nLevel: guild.level,
    leaderUuid: leader ? leader.charUuid : '',
    viceLeaderUuid: vice ? vice.charUuid : '',
    strNotice: guild.notice || '',
    nActiveNum: guild.members.length * 100,
    iCoin: guild.coin || 0,
    nCreateTime: guild.created || nowSec(),
    iSettingBit: guild.settings || 0,
    nLevelLimit: guild.minLevel || 1,
    nLadderLimit: guild.minLadder || 0,
    strRecruitNotice: guild.recruit || '',
    weekLiveness: guild.members.length * 150,
    monthLiveness: guild.members.length * 500,
  };
}

function buildTeamInfoStruct(store, guild, team) {
  const leader = team.leaderOid ? store.getAccountById(team.leaderOid) : null;
  return {
    nTeamId: team.id,
    nGuildId: guild.id,
    strName: team.name,
    leaderUuid: leader ? leader.charUuid : '',
    nPlace: typeof store.getTeamRank === 'function' ? store.getTeamRank(team.id) : 0,
    nHonorId: 0,
    nCreateTime: team.created || nowSec(),
    nLevel: team.level || 1,
    iCoin: team.coin || 0,
    iGlory: team.glory || 0,
    iMerit: team.merit || 0,
    nExtFlag: team.pveOpen ? 1 : 0,
    iOverdueCount: 0,
  };
}

function buildMemberInfoStruct(store, member) {
  const acc = store.getAccountById(member.oid);
  return {
    nTeamId: member.teamId,
    charUuid: acc ? acc.charUuid : `char-${member.oid}`,
    nAcctId: member.oid,
    nJoinTime: member.joined || nowSec(),
    nTransTime: member.transferred || 0,
    iMerit: member.merit || 0,
    iAllMerit: member.allMerit || 0,
    weekLiveness: 100,
    monthLiveness: 400,
  };
}

function parseEffectiveHostPort(ws, fallbackHost, fallbackPort) {
  const headers = (ws && ws.req && ws.req.headers) || {};
  const rawProto = String(headers['x-forwarded-proto'] || '').split(',')[0].trim().toLowerCase();
  const encrypted = Boolean(ws && ws.req && ws.req.socket && ws.req.socket.encrypted);
  const proto = rawProto === 'https' || rawProto === 'http' ? rawProto : (encrypted ? 'https' : 'http');
  const formatOrigin = (p, h, portNum) => {
    const hostPart = h.includes(':') && !h.startsWith('[') ? `[${h}]` : h;
    const isDefault = (p === 'https' && portNum === 443) || (p === 'http' && portNum === 80);
    return isDefault ? `${p}://${hostPart}` : `${p}://${hostPart}:${portNum}`;
  };

  const hdr = typeof headers.host === 'string' ? headers.host.trim() : '';
  if (hdr) {
    try {
      const parsed = new URL(`${proto}://${hdr}`);
      const host = (parsed.hostname || hdr).replace(/^\[|\]$/g, '');
      const port = parsed.port
        ? Number(parsed.port) || fallbackPort
        : rawProto === 'https'
        ? 443
        : rawProto === 'http'
        ? 80
        : proto === 'https'
        ? 443
        : fallbackPort;
      return { proto, host, port, origin: formatOrigin(proto, host, port) };
    } catch (_) {
      const idx = hdr.lastIndexOf(':');
      if (idx > 0 && !hdr.includes(']')) {
        const h = hdr.slice(0, idx);
        const p = Number(hdr.slice(idx + 1)) || fallbackPort;
        return { proto, host: h, port: p, origin: formatOrigin(proto, h, p) };
      }
      const h = hdr.replace(/^\[|\]$/g, '');
      const p = proto === 'https' ? 443 : rawProto === 'http' ? 80 : fallbackPort;
      return { proto, host: h, port: p, origin: formatOrigin(proto, h, p) };
    }
  }
  const host = fallbackHost === '0.0.0.0' ? '127.0.0.1' : fallbackHost;
  return {
    proto,
    host,
    port: fallbackPort,
    origin: formatOrigin(proto, host, fallbackPort),
  };
}

function handleLoginWs(ws, { protocol, store, host, port }) {
  const reader = new FrameStreamReader();
  ws.on('error', () => {});
  // CRITICAL: client frame_stream.gd expects 2 zero bytes immediately on WS open
  ws.sendBinary(Buffer.from([0x00, 0x00]));

  ws.on('message', (chunk) => {
    const frames = reader.push(chunk);
    for (const frame of frames) {
      const dec = protocol.decodeFrame(frame);
      if (!dec.ok) continue;

      if (dec.type === 52) {
        ws.sendBinary(protocol.encodeProtocolVersionReply());
      } else if (dec.type === 51) {
        const name = String(dec.value.m_name || '').trim();
        const token = String(dec.value.m_passwd || '');
        let account = token ? store.resolveAuthToken(token) : null;
        if (account) {
          // Consume one-time authToken after successful WS login
          if (store.authTokens && typeof store.authTokens.delete === 'function') {
            store.authTokens.delete(token);
          }
        } else {
          const existing = name ? store.getAccountByUsername(name) : null;
          if (!existing) {
            ws.sendBinary(
              protocol.encodeFrame('AuthMessage.LoginFail', {
                m_reason: 1,
                m_uOpenTime: 0,
                m_errMsg: 'Tài khoản hoặc mật khẩu không đúng.',
              })
            );
            return;
          }
          if (!existing.passwordHash || !existing.passwordSalt || !token || !verifyPassword(token, existing.passwordSalt, existing.passwordHash)) {
            ws.sendBinary(
              protocol.encodeFrame('AuthMessage.LoginFail', {
                m_reason: 1,
                m_uOpenTime: 0,
                m_errMsg: 'Sai mật khẩu tài khoản.',
              })
            );
            return;
          }
          account = existing;
        }
        const banUntil = Math.max(0, Number(account.accountBanUntil || 0));
        if (banUntil > nowSec()) {
          const leftMin = Math.max(1, Math.ceil((banUntil - nowSec()) / 60));
          ws.sendBinary(
            protocol.encodeFrame('AuthMessage.LoginFail', {
              m_reason: 3,
              m_uOpenTime: banUntil,
              m_errMsg: `Tài khoản đang bị khóa (còn khoảng ${leftMin} phút).`,
            })
          );
          return;
        }
        const sessionKey = store.issueGateSession(account);
        const eff = parseEffectiveHostPort(ws, host, port);

        console.log(`[LOGIN] WS login ok: ${account.username} -> oid=${account.accountOid}`);

        ws.sendBinary(
          protocol.encodeFrame('AuthMessage.LoginOk', {
            m_sessionkey: sessionKey,
            m_expire_time: nowSec() + 3600,
            m_has_char: account.hasChar === false ? 0 : 1,
            m_nAcctId: account.accountId,
          })
        );

        ws.sendBinary(
          protocol.encodeFrame('AuthMessage.RegionServerList', {
            m_regions: [
              {
                region_id: 299001,
                region_name: 'BangBang Multiplayer',
                gate_realm: eff.host,
                gate_port: eff.port,
                comm_realm: eff.host,
                comm_port: eff.port,
                cur_load: 1,
                is_pvp: 1,
                open_time: nowSec() - 86400,
              },
            ],
          })
        );
      }
    }
  });
}

// ============================================================================
// Shared Multiplayer Room
// ============================================================================
class GameRoom {
  constructor({ id, name, mapId, type, mode, password, maxPlayers, hostOid, teamId = 0, territorySlot = 0, hostGuildId = 0 }) {
    this.id = id;
    this.name = name;
    this.mapId = mapId;
    this.type = type; // 1=PVP custom, 2=PVP match, 3/4/8=PVE, 5=Team, 9=Ladder, 12=Territory, 100=Happy
    this.mode = mode || 0; // 20 = tournament (supports observers)
    this.password = Number(password) || 0;
    this.maxPlayers = maxPlayers || 10;
    this.hostOid = hostOid;
    this.teamId = teamId || 0;
    this.hostGuildId = Number(hostGuildId) || 0;
    this.territorySlot = Number(territorySlot) || 0;
    this.members = new Map();   // oid -> { oid, isBot, camp, ready, inBattle, session, account, botData }
    this.observers = new Map(); // oid -> { oid, session, account }
    this.battle = null;
    this.nextBotOid = 20001;
    this.createdAt = nowSec();
  }

  isPve() {
    return [3, 4, 8].includes(this.type);
  }

  getHumanMembers() {
    const out = [];
    for (const m of this.members.values()) {
      if (!m.isBot && m.session && !m.session.ws.closed) out.push(m);
    }
    return out;
  }

  getAllHumanSessions() {
    const out = [];
    for (const m of this.members.values()) {
      if (!m.isBot && m.session && !m.session.ws.closed) out.push(m.session);
    }
    for (const ob of this.observers.values()) {
      if (ob.session && !ob.session.ws.closed) out.push(ob.session);
    }
    return out;
  }

  broadcast(nameOrId, obj = {}, excludeOid = 0) {
    for (const sess of this.getAllHumanSessions()) {
      if (excludeOid && sess.account && sess.account.accountOid === excludeOid) continue;
      sess.send(nameOrId, obj);
    }
  }

  broadcastBulletin(text, color = '#ffd700', pos = 1) {
    for (const sess of this.getAllHumanSessions()) {
      sess.sendBulletin(text, color, pos);
    }
  }

  countCamp(camp) {
    let n = 0;
    for (const m of this.members.values()) {
      if (m.camp === camp) n++;
    }
    return n;
  }

  pickJoinCamp() {
    if (this.isPve() || [2, 5, 9, 100].includes(this.type)) return 1;
    const c1 = this.countCamp(1);
    const c2 = this.countCamp(2);
    return c1 <= c2 ? 1 : 2;
  }

  toRoomInfo() {
    return {
      m_nRoomId: this.id,
      m_nNum: this.members.size,
      m_nMax: this.maxPlayers,
      m_mapId: this.mapId,
      m_mode: this.mode,
      m_state: this.battle ? 3 : 1,
      m_isValidate: this.password > 0 ? 1 : 0,
      m_type: this.type,
      m_szName: this.name,
      m_nTeamId: this.teamId || 0,
    };
  }

  toEnterRoomOk(store) {
    const charVec = [];
    for (const m of this.members.values()) {
      const brief = m.isBot
        ? buildBotBrief(store, m.oid, m.botData.name, m.camp, m.botData.tankId)
        : buildCharBrief(store, m.account, m.camp);
      charVec.push({
        bReady: m.ready ? 1 : 0,
        bBattle: m.inBattle ? 1 : 0,
        charBrief: brief,
      });
    }
    const observerVec = [];
    for (const ob of this.observers.values()) {
      observerVec.push({
        bReady: 0,
        bBattle: 0,
        charBrief: buildCharBrief(store, ob.account, 0),
      });
    }
    return {
      m_nRoomId: this.id,
      m_nCreateId: this.hostOid,
      m_nMax: this.maxPlayers,
      m_nMin: 1,
      m_nObNum: this.observers.size,
      m_nPassword: this.password,
      m_szName: this.name,
      m_state: this.battle ? 3 : 1,
      m_bType: this.type,
      m_mode: this.mode,
      roomConfig: {
        m_nMapId: this.mapId,
        m_bBanRobot: 0,
        m_nTankAvailableLevel: 10,
        m_iLadderScetionMin: 0,
        m_iLadderScetionMax: 18,
      },
      charVec,
      observerVec,
    };
  }

  addBot(store, preferredCamp = 0, opts = {}) {
    if (this.members.size >= this.maxPlayers) return null;
    const camp = preferredCamp === 1 || preferredCamp === 2 ? preferredCamp : this.pickJoinCamp();
    const botOid = this.nextBotOid++;
    const prof = BOT_PROFILES[(botOid - 20001) % BOT_PROFILES.length];
    const botName = this.members.size > BOT_PROFILES.length ? `${prof.name} #${botOid - 20000}` : prof.name;
    const member = {
      oid: botOid,
      isBot: true,
      autoAdded: Boolean(opts && opts.autoAdded),
      camp,
      ready: true,
      inBattle: false,
      session: null,
      account: null,
      botData: {
        name: botName,
        tankId: prof.tankId,
        externalId: store._getTankExternal(prof.tankId, 5),
      },
    };
    this.members.set(botOid, member);
    const brief = buildBotBrief(store, botOid, botName, camp, prof.tankId);
    this.broadcast('RoomMessage.NotifyRoomAdd', { m_charData: brief, isObserver: 0 });
    this.broadcast('RoomMessage.NotifyRoomOp', {
      m_roomOp: 2,
      m_nStartOid: botOid,
      m_nTarget: botOid,
    });
    return member;
  }

  clearBots() {
    const removed = [];
    for (const [oid, m] of Array.from(this.members.entries())) {
      if (m.isBot) {
        this.members.delete(oid);
        removed.push(oid);
        this.broadcast('RoomMessage.NotifyRoomOp', {
          m_roomOp: 20,
          m_nStartOid: this.hostOid,
          m_nTarget: oid,
        });
      }
    }
    return removed.length;
  }
}

// ============================================================================
// Room Manager (Sessions, Hall, Rooms, Matchmaking, World Boss, Guilds, Battles)
// ============================================================================
class RoomManager {
  constructor({ protocol, store, host, port, getGameData, getBattleEngine, matchBotDelayMs }) {
    this.protocol = protocol;
    this.store = store;
    this.host = host;
    this.port = port;
    this.getGameData = getGameData || (() => null);
    this.getBattleEngine = getBattleEngine || (() => null);

    this.allSessions = new Set();
    this.sessionsByOid = new Map();
    this.rooms = new Map();
    this.battles = new Map();
    this.disconnectedBattleByOid = new Map(); // oid -> { battle, room, expiresAt }
    this.teaState = { rooms: new Map(), memberRoom: new Map(), nextId: 1 };

    // Watchers for real-time World Boss & Bonfire broadcasts
    this.worldBossWatchers = new Set();
    this.bonfireWatchers = new Set();
    this.wbEnterCooldown = new Map(); // oid -> unixSec

    // Quick Match / Pairing / Ban-Pick state
    this.matchQueues = new Map();    // matchType -> [{ oid, session, queuedAt }]
    this.queueTimers = new Map();    // matchType -> Timeout
    this.pairMatches = new Map();    // sceneId -> PairMatch object
    this.sessionPairScene = new Map(); // oid -> sceneId
    this.matchBotDelayMs = Number(matchBotDelayMs != null ? matchBotDelayMs : (process.env.MATCH_BOT_DELAY_MS || 1800));
    this.pairPickTimeoutMs = Number(process.env.PAIR_PICK_TIMEOUT_MS || 20000);

    this.nextRoomId = 101;
    this.nextSceneId = 5001;
    this.nextPairBotOid = 30001;
  }

  shutdown() {
    for (const t of this.queueTimers.values()) clearTimeout(t);
    this.queueTimers.clear();
    for (const pm of this.pairMatches.values()) {
      if (pm.confirmTimer) clearTimeout(pm.confirmTimer);
      if (pm.pickTimer) clearTimeout(pm.pickTimer);
      if (pm.turnTimer) clearTimeout(pm.turnTimer);
      if (pm.botDraftTimer) clearTimeout(pm.botDraftTimer);
      if (pm.launchTimer) clearTimeout(pm.launchTimer);
    }
    this.pairMatches.clear();
    this.matchQueues.clear();
    this.sessionPairScene.clear();
  }

  attachGateConnection(ws) {
    return new GateSession(ws, this);
  }

  registerSession(session) {
    const oid = session.account.accountOid;
    const prev = this.sessionsByOid.get(oid);
    // Register new session BEFORE tearing down previous session so friends never see a bogus offline flicker
    this.sessionsByOid.set(oid, session);
    if (prev && prev !== session) {
      try {
        prev.send('AuthMessage.CloseSessionConfirm', { m_reason: 1 });
      } catch (_) {}
      // Detach previous session idempotently BEFORE closing WS so the later WS 'close' event is a no-op
      this.handleDisconnect(prev, { replacedBy: session });
      try {
        prev.ws.close(1000);
      } catch (_) {}
    }
  }

  getOnlineSession(oid) {
    const s = this.sessionsByOid.get(Number(oid));
    return s && !s.ws.closed && !s.ws._closing ? s : null;
  }

  getOnlineSessionByUuid(uuid) {
    const acc = this.store.getAccountByUuid(uuid);
    return acc ? this.getOnlineSession(acc.accountOid) : null;
  }

  getOnlineSessionByName(name) {
    const acc = this.store.getAccountByName(name);
    return acc ? this.getOnlineSession(acc.accountOid) : null;
  }

  getFirstOnlineAccount() {
    for (const s of this.sessionsByOid.values()) {
      if (s.account && !s.ws.closed) return s.account;
    }
    return null;
  }

  notifyFriendsOfStatus(account) {
    if (!account) return;
    const mySession = this.getOnlineSession(account.accountOid);
    const brief = buildBuddyBrief(account, mySession, this.store);
    const mg = this.store.getMemberGuild(account.accountOid);
    let charState = 0;
    let roomId = 0;
    let roomType = 0;
    let sceneId = 0;
    if (mySession && !mySession.ws.closed) {
      if (mySession.battle) {
        charState = 4;
        sceneId = mySession.battle.sceneId || 0;
        roomType = mySession.battle.roomType || 1;
      } else if (mySession.room) {
        charState = 2;
        roomId = mySession.room.id || 0;
        roomType = mySession.room.type || 1;
      } else {
        charState = 1;
      }
    }
    const statePayload = {
      m_szTargetUuid: account.charUuid,
      m_nState: charState,
      m_nRoomId: roomId,
      m_nRoomType: roomType,
      m_nSceneId: sceneId,
      m_nGuildId: mg ? mg.guild.id : 0,
      m_nGuildLevel: mg ? mg.guild.level : 0,
      m_szGuildName: mg ? mg.guild.name : '',
      m_nTeamId: mg && mg.team ? mg.team.id : 0,
      m_nTeamLevel: mg && mg.team ? mg.team.level : 0,
      m_szTeamName: mg && mg.team ? mg.team.name : '',
    };

    const notified = new Set();
    for (const friendUuid of account.friends || []) {
      const fsess = this.getOnlineSessionByUuid(friendUuid);
      if (fsess && !notified.has(fsess.account.accountOid)) {
        notified.add(fsess.account.accountOid);
        fsess.send('CharMessage.UpdateBuddyBrief', { m_data: brief });
        fsess.send('CharMessage.NotifyCharState', statePayload);
      }
    }
    // Also notify online guildmates so guild_briefs stays live
    if (mg) {
      for (const m of mg.guild.members) {
        if (m.oid === account.accountOid || notified.has(m.oid)) continue;
        const gs = this.getOnlineSession(m.oid);
        if (gs) {
          notified.add(m.oid);
          gs.send('CharMessage.UpdateBuddyBrief', { m_data: brief });
          gs.send('CharMessage.NotifyCharState', statePayload);
        }
      }
    }
  }

  leaveTeaRoom(oid) {
    const tea = this.teaState;
    if (!tea || !tea.memberRoom) return;
    const rid = tea.memberRoom.get(oid);
    if (!rid) return;
    tea.memberRoom.delete(oid);
    const room = tea.rooms && tea.rooms.get(rid);
    if (!room) return;
    room.members.delete(oid);
    if (room.invites && typeof room.invites.delete === 'function') room.invites.delete(oid);
    if (Array.isArray(room.asks)) room.asks = room.asks.filter((a) => a.c !== oid);
    if (Array.isArray(room.seats)) {
      for (const s of room.seats) {
        if (s && s.c === oid) s.c = 0;
      }
    }
    if (room.members.size === 0) {
      tea.rooms.delete(rid);
      return;
    }
    if (room.hostOid === oid) {
      const nextHost = Array.from(room.members)[0];
      room.hostOid = nextHost;
      if (Array.isArray(room.seats)) {
        for (const s of room.seats) {
          if (s && s.c === nextHost) s.c = 0;
        }
      }
      const nh = this.store.getAccountById(nextHost);
      if (Array.isArray(room.lines)) {
        room.lines.push({ sys: 1, text: `${nh ? nh.name : 'Thành viên'} trở thành chủ phòng.` });
      }
    }
    room.rev = (Number(room.rev) || 0) + 1;
    if (typeof this.sendVoiceNoticeToOid === 'function') {
      for (const mOid of room.members) {
        if (mOid === oid) continue;
        this.sendVoiceNoticeToOid(mOid, 4, 'tea', String(room.rev));
      }
    }
  }

  isSessionInQueueOrPair(oid) {
    const id = Number(oid);
    if (this.sessionPairScene && this.sessionPairScene.has(id)) return true;
    for (const q of this.matchQueues.values()) {
      if (q.some((e) => Number(e.oid) === id && e.session && !e.session.ws.closed && !e.session.ws._closing)) {
        return true;
      }
    }
    return false;
  }

  handleDisconnect(session, opts = {}) {
    if (!session || session._disconnected) return;
    session._disconnected = true;

    this.allSessions.delete(session);
    this.worldBossWatchers.delete(session);
    this.bonfireWatchers.delete(session);
    if (!session.account) return;
    const oid = session.account.accountOid;
    const isReplaced = Boolean(opts && opts.replacedBy);
    if (this.sessionsByOid.get(oid) === session) {
      this.sessionsByOid.delete(oid);
    }

    // Remove from any quick-match queue or active pairing
    this.cancelMatchmaking(session, false);

    // Clean up Tea Room membership when truly disconnecting (not on duplicate-login session takeover)
    if (!isReplaced) {
      this.leaveTeaRoom(oid);
    }

    // Detach from battle gracefully & preserve mid-battle reconnect window (90s)
    let keepRoomForReconnect = false;
    if (session.battle) {
      const battle = session.battle;
      session.battle = null;
      const roomRef = session.room && session.room.battle === battle ? session.room : null;
      try {
        if (typeof battle.handlePlayerDisconnect === 'function') {
          battle.handlePlayerDisconnect(oid);
        } else if (typeof battle.removeObserver === 'function') {
          battle.removeObserver(oid);
        }
      } catch (err) {
        console.error(`[BATTLE] disconnect cleanup error oid=${oid}:`, err.message);
      }
      const canReattach =
        !battle.ended &&
        (typeof battle.canReattach === 'function' ? battle.canReattach(oid) : typeof battle.reattachPlayer === 'function');
      if (canReattach) {
        this.disconnectedBattleByOid.set(oid, {
          battle,
          room: roomRef,
          expiresAt: Date.now() + 90000,
        });
        if (roomRef && roomRef.members.has(oid)) {
          roomRef.members.get(oid).session = null;
          keepRoomForReconnect = true;
        }
      }
    }

    // Always detach room reference from dead session; only call leaveRoom if not preserved for battle reconnect
    if (session.room) {
      if (keepRoomForReconnect) {
        session.room = null;
      } else {
        this.leaveRoom(session, false);
      }
    }

    if (!isReplaced) {
      this.notifyFriendsOfStatus(session.account);
    }
  }

  findReconnectableBattle(oid) {
    const id = Number(oid);
    const now = Date.now();
    const rec = this.disconnectedBattleByOid.get(id);
    if (rec) {
      const b = rec.battle;
      const ok =
        b &&
        !b.ended &&
        rec.expiresAt > now &&
        typeof b.reattachPlayer === 'function' &&
        (typeof b.canReattach !== 'function' || b.canReattach(id));
      if (ok) return rec;
      this.disconnectedBattleByOid.delete(id);
    }
    // Fallback scan of live battles in case handleDisconnect raced with reconnect
    for (const battle of this.battles.values()) {
      if (
        battle &&
        !battle.ended &&
        typeof battle.canReattach === 'function' &&
        typeof battle.reattachPlayer === 'function' &&
        battle.canReattach(id)
      ) {
        let roomRef = null;
        for (const r of this.rooms.values()) {
          if (r.battle === battle) {
            roomRef = r;
            break;
          }
        }
        return { battle, room: roomRef };
      }
    }
    return null;
  }

  sendVoiceNoticeToOid(oid, op, scope = 'tea', code = '') {
    const sess = this.getOnlineSession(oid);
    if (!sess) return;
    const opBuf = Buffer.from([Number(op) & 0xff]);
    sess.sendRaw(1975, Buffer.concat([opBuf, packPstr(scope), packPstr(code)]));
  }

  broadcastAnnouncement(message, color = '#ffd700', pos = 7) {
    const text = String(message || '').trim().slice(0, 300);
    if (!text) return 0;
    let delivered = 0;
    for (const sess of this.sessionsByOid.values()) {
      if (sess && sess.account && !sess.ws.closed) {
        sess.sendBulletin(text, color, pos);
        delivered++;
      }
    }
    return delivered;
  }

  validateMapId(mapId, isPve = false) {
    const id = Number(mapId) || 0;
    if (id >= 7001 && id <= 7030) return id; // Cosmic Secret Realm floors 1..30
    if (id === 80 || id === 81) return id; // Happy FFA maps
    if (id === 40101 || id === 40102 || id === 40103) return id; // Guild Boss maps (aliased in asset_pack.gd:903)
    const gd = this.getGameData();
    const assetMaps = (this.store && this.store.staticCatalogs && this.store.staticCatalogs.assetIndex && this.store.staticCatalogs.assetIndex.maps) || {};
    if (id > 0) {
      const hasClientMap = Boolean(assetMaps[String(id)]);
      if (gd && typeof gd.getMap === 'function') {
        const m = gd.getMap(id);
        if (m && m.hasMapJson !== false && hasClientMap) return id;
        // If server map has no client map entry (e.g. unbacked training maps 82/103/150..153/166..168/175),
        // resolve to its client-renderable baseMapId so Godot never fails to load the map!
        const fallbackId =
          typeof gd.getPlayableMapFallback === 'function'
            ? gd.getPlayableMapFallback(id)
            : (m && Number(m.baseMapId)) || 0;
        if (fallbackId > 0 && assetMaps[String(fallbackId)]) return fallbackId;
      }
      if (hasClientMap) return id;
    }
    return isPve ? 201 : 4;
  }

  sendTankRankBadges(sessions, players) {
    if (!Array.isArray(sessions) || !Array.isArray(players)) return;
    const rankPackets = [];
    for (const p of players) {
      if (p.isBot) continue;
      const tid = p.tank ? Number(p.tank.m_tpltId || 0) : 0;
      let rank = 0;
      if (tid > 0 && typeof this.store.queryCharRank === 'function') {
        const res = this.store.queryCharRank(10, p.accountOid, tid);
        rank = res && res.total_rank > 0 ? res.total_rank : 1;
      }
      if (rank > 0) {
        rankPackets.push({ m_nOid: p.accountOid, m_nRank: rank });
      }
    }
    for (const s of sessions) {
      if (!s || s.ws.closed) continue;
      for (const pkt of rankPackets) {
        s.send('RoomMessage.NotifyCharTankRank', pkt);
      }
    }
  }

  // ---- Guild Broadcast Helpers ----
  broadcastGuild(guild, nameOrId, obj = {}, excludeOid = 0) {
    if (!guild) return;
    for (const m of guild.members) {
      if (excludeOid && m.oid === excludeOid) continue;
      const sess = this.getOnlineSession(m.oid);
      if (sess) sess.send(nameOrId, obj);
    }
  }

  broadcastGuildRaw(guild, msgId, bodyBuf, excludeOid = 0) {
    if (!guild) return;
    for (const m of guild.members) {
      if (excludeOid && m.oid === excludeOid) continue;
      const sess = this.getOnlineSession(m.oid);
      if (sess) sess.sendRaw(msgId, bodyBuf);
    }
  }

  // ---- World Boss Live Sync ----
  buildWorldBossRankVec(ranking) {
    return (ranking || []).slice(0, 10).map((r) => ({
      m_charUuid: String(r.uuid || `char-${r.oid}`),
      m_strName: String(r.name || ''),
      m_iHarm: Math.max(0, Math.round(Number(r.damage) || 0)),
    }));
  }

  getWorldBossCooldownLeft(oid) {
    const until = Number(this.wbEnterCooldown.get(Number(oid)) || 0);
    return Math.max(0, until - nowSec());
  }

  sendWorldBossSnapshot(session) {
    if (!session || !session.account || session.ws.closed) return;
    const wb = this.store.advanceWorldBoss();
    const ranking = this.store.getWorldBossRanking();
    const myIdx = ranking.findIndex((r) => Number(r.oid) === session.account.accountOid);
    const myHarm = myIdx >= 0 ? ranking[myIdx].damage : 0;
    const myRank = myIdx >= 0 ? myIdx + 1 : 0;
    session.send('ActivityMessage.ActivityNotifyBossData', {
      m_nActId: 8,
      m_iBossHp: Math.max(0, Math.round(wb.hp)),
      m_iBossMaxHp: Math.max(1, Math.round(wb.maxHp)),
      m_iHarm: myHarm,
      m_nRank: myRank,
      m_nEnterCD: this.getWorldBossCooldownLeft(session.account.accountOid),
      m_rankVec: this.buildWorldBossRankVec(ranking),
    });
  }

  broadcastWorldBossSync() {
    const wb = this.store.advanceWorldBoss();
    const ranking = this.store.getWorldBossRanking();
    const rankVec = this.buildWorldBossRankVec(ranking);
    const payload = {
      m_nActId: 8,
      m_iBossHp: Math.max(0, Math.round(wb.hp)),
      m_iBossMaxHp: Math.max(1, Math.round(wb.maxHp)),
      m_rankVec: rankVec,
    };
    const notifiedOids = new Set();
    for (const sess of this.worldBossWatchers) {
      if (!sess.ws.closed && sess.account) {
        const oid = sess.account.accountOid;
        notifiedOids.add(oid);
        sess.send('ActivityMessage.ActivitySyncBossData', payload);
        const myIdx = ranking.findIndex((r) => Number(r.oid) === oid);
        sess.send('ActivityMessage.ActivityNotifyBossData', {
          m_nActId: 8,
          m_iBossHp: payload.m_iBossHp,
          m_iBossMaxHp: payload.m_iBossMaxHp,
          m_iHarm: myIdx >= 0 ? ranking[myIdx].damage : 0,
          m_nRank: myIdx >= 0 ? myIdx + 1 : 0,
          m_nEnterCD: this.getWorldBossCooldownLeft(oid),
          m_rankVec: rankVec,
        });
      }
    }
    for (let i = 0; i < ranking.length; i++) {
      const r = ranking[i];
      if (notifiedOids.has(Number(r.oid))) continue;
      const sess = this.getOnlineSession(r.oid);
      if (sess) {
        sess.send('ActivityMessage.ActivityNotifyBossData', {
          m_nActId: 8,
          m_iBossHp: payload.m_iBossHp,
          m_iBossMaxHp: payload.m_iBossMaxHp,
          m_iHarm: r.damage || 0,
          m_nRank: i + 1,
          m_nEnterCD: this.getWorldBossCooldownLeft(r.oid),
          m_rankVec: rankVec,
        });
      }
    }
  }

  _clearEndedBattle(session) {
    if (session && session.battle && (session.battle.ended || !this.battles.has(session.battle.sceneId))) {
      session.battle = null;
      if (session.account) this.notifyFriendsOfStatus(session.account);
    }
  }

  startWorldBossBattle(session) {
    const wb = this.store.advanceWorldBoss();
    if (wb.closedMs !== null || wb.hp <= 0) {
      session.sendBulletin('Boss Thế Giới đang tái sinh, vui lòng đợi giây lát!', '#ffd700', 2);
      this.sendWorldBossSnapshot(session);
      return;
    }
    const cdLeft = this.getWorldBossCooldownLeft(session.account.accountOid);
    if (cdLeft > 0) {
      session.sendBulletin(`Vui lòng chờ ${cdLeft} giây trước khi vào lại Boss Thế Giới.`, '#ffd700', 2);
      this.sendWorldBossSnapshot(session);
      return;
    }
    this._clearEndedBattle(session);
    if (session.battle) return;
    if (session.room) this.leaveRoom(session, true);

    const battleEngineMod = this.getBattleEngine();
    if (!battleEngineMod || !battleEngineMod.BattleSession) {
      session.sendBulletin('Battle engine chưa sẵn sàng!', '#ff6b6b', 2);
      return;
    }

    const sceneId = this.nextSceneId++;
    const activeTank = this.store.getActiveTank(session.account);
    const players = [
      {
        accountOid: session.account.accountOid,
        charUuid: session.account.charUuid,
        name: session.account.name,
        camp: 1,
        isBot: false,
        session,
        account: session.account,
        tank: activeTank,
        progression: this.store.buildPlayerProgression(session.account, activeTank),
        brief: buildCharBrief(this.store, session.account, 1),
      },
    ];
    const ranking = this.store.getWorldBossRanking();
    const remainingMs = Math.max(15000, wb.endMs - Date.now());

    const battle = new battleEngineMod.BattleSession({
      sceneId,
      roomId: 0,
      mapId: 40002,
      roomType: 7,
      mode: 0,
      name: 'Boss Thế Giới',
      players,
      observers: [],
      config: { maxPlayers: 1 },
      worldBoss: {
        actId: 8,
        hp: Math.max(1, Math.round(wb.hp)),
        maxHp: Math.max(1, Math.round(wb.maxHp)),
        remainingMs,
        rankVec: this.buildWorldBossRankVec(ranking),
      },
      onWorldBossDamage: ({ deltaDamage, players: dmgPlayers, lastHitOid }) => {
        const res = this.store.recordWorldBossDamage(dmgPlayers || [], deltaDamage || 0);
        this.broadcastWorldBossSync();
        if (res.justDefeated) {
          const now = nowSec();
          const killerOid =
            Number(lastHitOid || res.lastHitOid || 0) ||
            (Array.isArray(dmgPlayers) && dmgPlayers.length > 0 ? Number(dmgPlayers[0].accountOid || 0) : 0) ||
            (res.ranking && res.ranking[0] ? Number(res.ranking[0].oid || 0) : 0);
          const killerAcc = killerOid > 0 ? this.store.getAccountById(killerOid) : null;
          if (killerAcc) {
            killerAcc.currency.m_iSilver = (Number(killerAcc.currency.m_iSilver) || 0) + 5000;
            killerAcc.mails.unshift({
              uuid: `mail-wb-kill-${wb.roundId}-${killerAcc.accountOid}`,
              sender: 'Sự Kiện Boss Thế Giới',
              title: 'Thưởng Kết Liễu Boss Thế Giới',
              text: 'Chúc mừng bạn đã tung đòn kết liễu Boss Thế Giới và nhận thưởng 5.000 Xu Khóa!',
              arriveTime: now + 86400 * 14,
              createTime: now,
              state: 0,
              cash: 0,
              golden: 10000,
              items: [this.store._makeItemInstance(2600004, 3)],
            });
            const ks = this.getOnlineSession(killerAcc.accountOid);
            if (ks) {
              ks.sendCurrency();
              ks.sendMailSummary();
            }
          }
          for (const s of this.sessionsByOid.values()) {
            if (!s.ws.closed) {
              const killNote = killerAcc ? ` (${killerAcc.name} tung đòn kết liễu!)` : '';
              s.sendBulletin(`Boss Thế Giới đã bị tiêu diệt${killNote}! Phần thưởng xếp hạng đã gửi vào Hòm Thư.`, '#66ff99', 4);
            }
          }
          // Reward top contributors by mail
          for (let i = 0; i < Math.min(10, res.ranking.length); i++) {
            const row = res.ranking[i];
            const acc = this.store.getAccountById(row.oid);
            if (!acc) continue;
            const bonus = Math.max(5000, 30000 - i * 2500);
            acc.mails.unshift({
              uuid: `mail-wb-${wb.roundId}-${row.oid}`,
              sender: 'Sự Kiện Boss Thế Giới',
              title: `Thưởng Hạng #${i + 1} Boss Thế Giới`,
              text: `Chúc mừng bạn đạt Hạng #${i + 1} với ${row.damage} sát thương lên Boss Thế Giới!`,
              arriveTime: now + 86400 * 14,
              createTime: now,
              state: 0,
              cash: Math.max(50, 300 - i * 25),
              golden: bonus,
              items: [this.store._makeItemInstance(2600004, 5)],
            });
            const rs = this.getOnlineSession(row.oid);
            if (rs) rs.sendMailSummary();
          }
          this.store.scheduleSave();
        }
        return {
          hp: Math.max(0, Math.round(res.wb.hp)),
          maxHp: Math.max(1, Math.round(res.wb.maxHp)),
          rankVec: this.buildWorldBossRankVec(res.ranking),
        };
      },
      onBuyLife: (accountOid, payType, customCost) => this.handleBattleBuyLife(accountOid, payType, customCost),
      onBattleEnd: (summary) => this._onBattleEnd(null, battle, summary),
      onPlayerExit: (accountOid, exitType) => this._onPlayerExitBattle(null, battle, accountOid, exitType),
      onEmpty: () => {
        this.battles.delete(sceneId);
      },
    });

    this.battles.set(sceneId, battle);
    session.battle = battle;
    session.send('RoomMessage.NotifyStartGame', battle.getStartGamePacket(0));
    session.send('SceneMessage.NotifyBattleTankProficiencyValMessage', {
      infoVec: [{ m_charId: session.account.accountOid, m_proficiencyVal: (activeTank && activeTank.m_proficiencyVal) || 0 }],
    });
    this.sendTankRankBadges([session], players);
    this.notifyFriendsOfStatus(session.account);
    console.log(`[WORLD_BOSS] ${session.account.name} entered scene=${sceneId} bossHp=${wb.hp}/${wb.maxHp}`);
  }

  // ---- Guild Boss Battle (roomType: 14, C2S 323) ----
  startGuildBossBattle(session, guild, boss) {
    if (!session || !guild || !boss) return;
    this._clearEndedBattle(session);
    if (session.battle) return;
    if (session.room) this.leaveRoom(session, true);

    const battleEngineMod = this.getBattleEngine();
    if (!battleEngineMod || !battleEngineMod.BattleSession) {
      session.sendBulletin('Battle engine chưa sẵn sàng!', '#ff6b6b', 2);
      return;
    }

    const ga = session.account.guildAccount;
    const now = nowSec();
    if (Number(ga.bossEntries || 0) >= Number(ga.bossEntriesMax || 5)) {
      session.sendBulletin('Bạn đã hết lượt đánh Boss Quân Đoàn hôm nay.', '#ffd700', 2);
      session._sendGuildBossState();
      return;
    }
    if (Number(ga.bossCooldown || 0) > now) {
      session.sendBulletin(`Vui lòng chờ ${ga.bossCooldown - now} giây trước khi vào lại.`, '#ffd700', 2);
      session._sendGuildBossState();
      return;
    }

    ga.bossEntries = (Number(ga.bossEntries) || 0) + 1;
    ga.bossCooldown = now + 5;
    this.store.scheduleSave();

    const sceneId = this.nextSceneId++;
    const activeTank = this.store.getActiveTank(session.account);
    const players = [
      {
        accountOid: session.account.accountOid,
        charUuid: session.account.charUuid,
        name: session.account.name,
        camp: 1,
        isBot: false,
        session,
        account: session.account,
        tank: activeTank,
        progression: this.store.buildPlayerProgression(session.account, activeTank),
        brief: buildCharBrief(this.store, session.account, 1),
      },
    ];

    const battle = new battleEngineMod.BattleSession({
      sceneId,
      roomId: 0,
      mapId: this.validateMapId(boss.map || 40002, true),
      roomType: 14,
      mode: 0,
      name: boss.name || 'Boss Quân Đoàn',
      players,
      observers: [],
      config: { maxPlayers: 1 },
      guildBoss: {
        bossId: boss.id,
        templateId: 10001,
        name: boss.name,
        hp: Math.max(1, Math.round(boss.hp)),
        maxHp: Math.max(1, Math.round(boss.maxHp)),
        attack: boss.attack || 800,
      },
      onGuildBossDamage: ({ bossId, deltaDamage, players: dmgPlayers }) => {
        const res = this.store.recordGuildBossDamage(guild, bossId || boss.id, dmgPlayers || [], deltaDamage || 0);
        if (!res) return { hp: boss.hp, maxHp: boss.maxHp };
        for (const m of guild.members) {
          const gs = this.getOnlineSession(m.oid);
          if (gs) gs._sendGuildBossState();
        }
        if (res.defeatedNow) {
          for (const s of this.sessionsByOid.values()) {
            if (!s.ws.closed) {
              s._sendGuildBossFeed();
              s.sendBulletin(`Quân Đoàn [${guild.name}] đã tiêu diệt ${res.boss.name}!`, '#66ff99', 4);
            }
          }
        }
        return { hp: res.hp, maxHp: res.maxHp };
      },
      onBuyLife: (accountOid, payType, customCost) => this.handleBattleBuyLife(accountOid, payType, customCost),
      onBattleEnd: (summary) => {
        if (summary && summary.guildBoss && summary.guildBoss.totalDamage > 0) {
          const res = this.store.recordGuildBossDamage(
            guild,
            boss.id,
            (summary.players || []).filter((p) => !p.isBot),
            0
          );
          if (res) {
            for (const m of guild.members) {
              const gs = this.getOnlineSession(m.oid);
              if (gs) gs._sendGuildBossState();
            }
          }
        }
        this._onBattleEnd(null, battle, summary);
      },
      onPlayerExit: (accountOid, exitType) => this._onPlayerExitBattle(null, battle, accountOid, exitType),
      onEmpty: () => {
        this.battles.delete(sceneId);
      },
    });

    this.battles.set(sceneId, battle);
    session.battle = battle;
    session.send('RoomMessage.NotifyStartGame', battle.getStartGamePacket(0));
    session.send('SceneMessage.NotifyBattleTankProficiencyValMessage', {
      infoVec: [{ m_charId: session.account.accountOid, m_proficiencyVal: (activeTank && activeTank.m_proficiencyVal) || 0 }],
    });
    this.sendTankRankBadges([session], players);
    session._sendGuildBossState();
    this.notifyFriendsOfStatus(session.account);
    console.log(`[GUILD_BOSS] ${session.account.name} entered scene=${sceneId} guild=${guild.name} boss=${boss.id} hp=${boss.hp}/${boss.maxHp}`);
  }

  // ---- Solo Tutorial / Cosmic / Direct Map Launch (304 / MAP_KEY) ----
  _getPveMapThewCost(mapId, isHard = false) {
    const gd = this.getGameData();
    const m = gd && typeof gd.getMap === 'function' ? gd.getMap(mapId) : null;
    const raw = m ? Number(m.thew || m.needThew || (m.soloPve && m.soloPve.thew) || 0) : 0;
    if (raw > 0) return raw;
    return isHard ? 10 : 5;
  }

  startDirectSoloBattle(session, mapId, roomType = 4) {
    this._clearEndedBattle(session);
    if (session.battle) return;
    if (session.room) this.leaveRoom(session, true);
    const battleEngineMod = this.getBattleEngine();
    if (!battleEngineMod || !battleEngineMod.BattleSession) {
      session.sendBulletin('Battle engine chưa sẵn sàng!', '#ff6b6b', 2);
      return;
    }
    const validMap = this.validateMapId(mapId, true);
    const cosmicFloor = validMap >= 7001 && validMap <= 7030 ? validMap - 7000 : 0;
    const gd = this.getGameData();
    const mapMeta = gd && typeof gd.getMap === 'function' ? gd.getMap(validMap) : null;
    const foundCity = cosmicFloor === 0 && (roomType === 3 || roomType === 4) ? this.store.findCityByMapId(validMap) : null;

    if (foundCity) {
      const st = (session.account.pveCities && session.account.pveCities[String(foundCity.city.id)]) || {};
      if (foundCity.hard && Number(st.diffPass || 0) >= 3) {
        session.sendBulletin('Bạn đã hết 3 lượt khiêu chiến Anh Hùng hôm nay. Hãy làm mới lượt!', '#ff7b7b', 2);
        return;
      }
      const needThew = this._getPveMapThewCost(validMap, foundCity.hard);
      if (Number(session.account.thew || 0) < needThew) {
        session.sendBulletin(`Không đủ Thể Lực để vào phụ bản (cần ${needThew}).`, '#ff7b7b', 2);
        return;
      }
      session.account.thew = Math.max(0, Number(session.account.thew || 0) - needThew);
      this.store.scheduleSave();
      session._sendThew();
    }

    const sceneId = this.nextSceneId++;
    const activeTank = this.store.getActiveTank(session.account);
    const players = [
      {
        accountOid: session.account.accountOid,
        charUuid: session.account.charUuid,
        name: session.account.name,
        camp: 1,
        isBot: false,
        session,
        account: session.account,
        tank: activeTank,
        progression: this.store.buildPlayerProgression(session.account, activeTank),
        brief: buildCharBrief(this.store, session.account, 1),
      },
    ];

    // Non-kill_ai training maps (e.g. 101/102/103/82/150..153/166..168/175) need camp-balanced bots
    const isTrainingBotMap =
      cosmicFloor === 0 &&
      !foundCity &&
      (TRAINING_BOT_MAPS.has(validMap) ||
        (mapMeta && mapMeta.modeKey && !['pve', 'kill_ai', 'world_boss', 'guild_boss'].includes(mapMeta.modeKey)));
    if (isTrainingBotMap) {
      const botCamps = [1, 2, 2];
      for (const camp of botCamps) {
        const botOid = this.nextPairBotOid++;
        const prof = BOT_PROFILES[(botOid - 30001) % BOT_PROFILES.length];
        const botExt = this.store._getTankExternal(prof.tankId, 5);
        players.push({
          accountOid: botOid,
          charUuid: `bot-${botOid}`,
          name: prof.name,
          camp,
          isBot: true,
          session: null,
          account: null,
          tank: {
            m_tpltId: prof.tankId,
            m_level: 5,
            m_stthLevel: 5,
            m_externalId: botExt,
            m_haloId: 0,
            m_skinFrameType: 0,
            m_comSkillId: 0,
            m_proficiencyVal: 500,
          },
          brief: buildBotBrief(this.store, botOid, prof.name, camp, prof.tankId),
        });
      }
    }

    const battle = new battleEngineMod.BattleSession({
      sceneId,
      roomId: 0,
      mapId: validMap,
      roomType,
      mode: 0,
      name: cosmicFloor > 0 ? `Bí Cảnh Vũ Trụ No.${cosmicFloor}` : (mapMeta && mapMeta.name) || `Phụ Bản #${validMap}`,
      players,
      observers: [],
      config: { maxPlayers: players.length },
      onBuyLife: (accountOid, payType, customCost) => this.handleBattleBuyLife(accountOid, payType, customCost),
      onBattleEnd: (summary) => this._onBattleEnd(null, battle, summary),
      onPlayerExit: (accountOid, exitType) => this._onPlayerExitBattle(null, battle, accountOid, exitType),
      onEmpty: () => {
        this.battles.delete(sceneId);
      },
    });
    this.battles.set(sceneId, battle);
    session.battle = battle;
    session.send('RoomMessage.NotifyStartGame', battle.getStartGamePacket(0));
    session.send('SceneMessage.NotifyBattleTankProficiencyValMessage', {
      infoVec: players.map((p) => ({
        m_charId: p.accountOid,
        m_proficiencyVal: (p.tank && p.tank.m_proficiencyVal) || 0,
      })),
    });
    this.sendTankRankBadges([session], players);
    if (players.length > 1 && typeof battle.broadcastLoadedBots === 'function') {
      battle.broadcastLoadedBots();
    }
    this.notifyFriendsOfStatus(session.account);
  }

  // ============================================================================
  // Quick Match / Pairing / Ban-Pick Pipeline (610/611/619/215/614/567/568)
  // ============================================================================
  _checkReputationGate(session, modeType) {
    if (!session || !session.account) return false;
    const mType = Number(modeType) || 1;
    if (!PVP_REP_MODES.has(mType)) return true;
    const rep = Number(session.account.reputation != null ? session.account.reputation : 100);
    if (mType === 9 && rep < 90) {
      session.sendBulletin(`Điểm Uy Tín dưới 90 (${rep}/100): không thể tham gia Đấu Xếp Hạng.`, '#ff7b7b', 2);
      return false;
    }
    if (rep < 60) {
      session.sendBulletin(`Điểm Uy Tín dưới 60 (${rep}/100): không thể tham gia các chế độ PvP.`, '#ff7b7b', 2);
      return false;
    }
    return true;
  }

  sendTeamMatchState(room, state = 6, targetSession = null) {
    if (!room || room.type !== 5) return;
    const hostAcc = this.store.getAccountById(room.hostOid);
    const mg = hostAcc ? this.store.getMemberGuild(hostAcc.accountOid) : null;
    const teamBrief = {
      m_nTeamId: mg && mg.team ? mg.team.id : (room.teamId || 1),
      m_szCluster: 'LAN',
      m_szName: mg && mg.team ? mg.team.name : room.name,
      m_iPlace: 1,
      m_iGlory: mg && mg.team ? mg.team.glory : 100,
    };
    const payload = {
      m_cgTeamBrief: teamBrief,
      m_beCgTeamBrief: { m_nTeamId: 0, m_szCluster: '', m_szName: '', m_iPlace: 0, m_iGlory: 0 },
      m_bCgStart: state === 7 ? 1 : 0,
      m_bBeCgStart: 0,
      m_cgWin: 0,
      m_beCgWin: 0,
      m_nState: Number(state) || 6,
      m_nStartTime: nowSec(),
      m_roomType: 5,
      m_notifyType: 1,
      m_isPariPolicy: 0,
    };
    if (targetSession) {
      if (!targetSession.ws.closed) targetSession.send('TeamMessage.NotifyTeamMatchInfo', payload);
    } else {
      room.broadcast('TeamMessage.NotifyTeamMatchInfo', payload);
    }
  }

  _getMatchQueueKey(mType, room = null) {
    const t = Number(mType) || 2;
    if (t === 9 && room && Number(room.mode) === 3) return '9:3';
    return String(t);
  }

  _scheduleQueueTimer(qKey) {
    if (this.queueTimers.has(qKey)) return;
    const timer = setTimeout(() => {
      this.queueTimers.delete(qKey);
      this._formPairMatch(qKey);
    }, Math.max(50, this.matchBotDelayMs));
    timer.unref();
    this.queueTimers.set(qKey, timer);
  }

  startMatchmaking(session, matchType = 2) {
    const mType = Number(matchType) || 2;
    this._clearEndedBattle(session);
    if (session.battle && !session.battle.ended) {
      session.sendBulletin('Bạn đang trong trận đấu.', '#ffd700', 2);
      return;
    }
    if (this.sessionPairScene.has(session.account.accountOid)) {
      session.sendBulletin('Đang ghép trận, không thể thao tác.', '#ffd700', 2);
      return;
    }

    // Collect sessions entering queue (whole room if in PVP_ROOM=2 / LADDER_ROOM=9 / TEAM_ROOM=5)
    let partyRoom = null;
    let groupSessions = [session];
    if (session.room && [2, 5, 9].includes(session.room.type)) {
      partyRoom = session.room;
      if (partyRoom.battle || partyRoom.inPairMatch) {
        session.sendBulletin('Phòng đang ghép trận hoặc trong trận đấu.', '#ffd700', 2);
        return;
      }
      if (partyRoom.hostOid !== session.account.accountOid) {
        session.sendBulletin('Chỉ chủ phòng mới có thể bắt đầu ghép trận.', '#ffd700', 2);
        return;
      }
      const liveMembers = [];
      for (const [mOid, m] of Array.from(partyRoom.members.entries())) {
        if (m.isBot) continue;
        if (!m.session || m.session.ws.closed || m.session.ws._closing) {
          partyRoom.members.delete(mOid);
          partyRoom.broadcast('RoomMessage.NotifyRoomOp', { m_roomOp: 1, m_nStartOid: mOid, m_nTarget: mOid });
          continue;
        }
        // TEAM_ROOM=5 has an explicit Ready button; PVP_ROOM=2 / LADDER_ROOM=9 show waiting banner for non-hosts
        if (partyRoom.type === 5 && m.oid !== partyRoom.hostOid && !m.ready) {
          session.sendBulletin('Tất cả người chơi sẵn sàng mới bắt đầu được', '#ffd700', 2);
          return;
        }
        liveMembers.push(m);
      }
      groupSessions = liveMembers.map((m) => m.session);
      if (groupSessions.length === 0) groupSessions = [session];
    }

    for (const s of groupSessions) {
      this._clearEndedBattle(s);
      if ((s.battle && !s.battle.ended) || this.sessionPairScene.has(s.account.accountOid)) {
        session.sendBulletin(`${s.account.name} đang trong trận đấu hoặc đang ghép trận.`, '#ff7b7b', 2);
        return;
      }
      if (!this._checkReputationGate(s, mType)) {
        if (s !== session) {
          session.sendBulletin(`${s.account.name} không đủ Điểm Uy Tín để ghép trận này.`, '#ff7b7b', 2);
        }
        return;
      }
    }

    // Remove any previous queue state for these sessions
    for (const s of groupSessions) {
      this._removeFromAllQueues(s.account.accountOid);
    }

    const qKey = this._getMatchQueueKey(mType, partyRoom);
    if (!this.matchQueues.has(qKey)) {
      this.matchQueues.set(qKey, []);
    }
    const queue = this.matchQueues.get(qKey);
    const now = Date.now();
    const partyId = partyRoom
      ? `room_${partyRoom.id}_${now}`
      : `solo_${session.account.accountOid}_${now}`;
    for (const s of groupSessions) {
      queue.push({ oid: s.account.accountOid, session: s, queuedAt: now, partyId, matchType: mType, roomId: partyRoom ? partyRoom.id : 0 });
    }

    const count = queue.length;
    for (const entry of queue) {
      if (!entry.session || entry.session.ws.closed || entry.session.ws._closing) continue;
      entry.session.send('RoomMessage.NotifyStartMatch', {
        m_nPairTime: Math.floor((Date.now() - entry.queuedAt) / 1000),
        m_pairInfo: { m_type: mType, m_nAvgTime: 3, m_nCount: count },
      });
      entry.session.send('RoomMessage.SyncPvpPairInfo', {
        m_infoVec: [{ m_type: mType, m_nAvgTime: 3, m_nCount: count }],
      });
    }

    // Only fire immediately when >= 2 distinct parties are queued or a full 2-team lobby is ready
    const distinctParties = new Set(queue.map((e) => e.partyId || `solo_${e.oid}`));
    const teamSize = qKey === '9:3' ? 3 : 5;
    if (distinctParties.size >= 2 || queue.length >= teamSize * 2) {
      this._clearQueueTimer(qKey);
      this._formPairMatch(qKey);
    } else {
      this._scheduleQueueTimer(qKey);
    }
  }

  _clearQueueTimer(qKey) {
    const t = this.queueTimers.get(qKey);
    if (t) {
      clearTimeout(t);
      this.queueTimers.delete(qKey);
    }
  }

  _removeFromAllQueues(oid, cancelWholeParty = false) {
    const removedPeers = [];
    for (const [qKey, queue] of this.matchQueues.entries()) {
      const hit = queue.find((e) => Number(e.oid) === Number(oid));
      const targetPartyId = cancelWholeParty && hit && hit.partyId && String(hit.partyId).startsWith('room_') ? hit.partyId : null;
      const next = [];
      for (const e of queue) {
        const isClosed = !e.session || e.session.ws.closed || e.session.ws._closing;
        const drop = isClosed || Number(e.oid) === Number(oid) || (targetPartyId && e.partyId === targetPartyId);
        if (drop) {
          if (!isClosed && Number(e.oid) !== Number(oid) && targetPartyId && e.partyId === targetPartyId) {
            removedPeers.push(e.session);
          }
        } else {
          next.push(e);
        }
      }
      if (next.length === 0) {
        this.matchQueues.delete(qKey);
        this._clearQueueTimer(qKey);
      } else {
        this.matchQueues.set(qKey, next);
      }
    }
    return removedPeers;
  }

  cancelMatchmaking(session, sendStopPacket = true) {
    const oid = session.account.accountOid;
    const canceledPeers = this._removeFromAllQueues(oid, true);
    for (const peer of canceledPeers) {
      if (peer && !peer.ws.closed && !peer.ws._closing) {
        peer.sendRaw(1720, Buffer.alloc(4));
      }
    }

    const sceneId = this.sessionPairScene.get(oid);
    if (sceneId && this.pairMatches.has(sceneId)) {
      const pm = this.pairMatches.get(sceneId);
      if (pm.phase === 'confirm' || pm.phase === 'pick') {
        this._abortPairMatch(pm, oid);
      }
    }
    if (session.room && [2, 5, 9].includes(session.room.type)) {
      session.room.inPairMatch = false;
      if (session.room.type === 5) {
        this.sendTeamMatchState(session.room, 6);
      }
    }
    if (sendStopPacket && !session.ws.closed && !session.ws._closing) {
      // 4-byte body tells game_client.gd:4730 to cleanly end quick_pair
      session.sendRaw(1720, Buffer.alloc(4));
    }
  }

  _abortPairMatch(pm, actorOid = 0) {
    if (pm.confirmTimer) clearTimeout(pm.confirmTimer);
    if (pm.pickTimer) clearTimeout(pm.pickTimer);
    if (pm.turnTimer) clearTimeout(pm.turnTimer);
    if (pm.botDraftTimer) clearTimeout(pm.botDraftTimer);
    if (pm.launchTimer) clearTimeout(pm.launchTimer);
    pm.confirmTimer = null;
    pm.pickTimer = null;
    pm.turnTimer = null;
    pm.botDraftTimer = null;
    pm.launchTimer = null;
    this.pairMatches.delete(pm.sceneId);
    const resetRooms = new Set();
    if (pm.partyRooms) {
      for (const r of pm.partyRooms) {
        if (r) r.inPairMatch = false;
      }
    }
    for (const p of pm.participants) {
      if (!p.isBot) {
        this.sessionPairScene.delete(p.oid);
        if (p.session && !p.session.ws.closed && !p.session.ws._closing) {
          if (pm.phase === 'confirm') {
            p.session.sendRaw(1750, Buffer.alloc(0));
          }
          if (p.oid !== actorOid) {
            p.session.sendRaw(1720, Buffer.alloc(4));
          }
          if (p.session.room) {
            p.session.room.inPairMatch = false;
            if (p.session.room.type === 5 && !resetRooms.has(p.session.room)) {
              resetRooms.add(p.session.room);
              this.sendTeamMatchState(p.session.room, 6);
            }
          }
        }
      }
    }
  }

  _formPairMatch(qKey) {
    const key = String(qKey);
    const mType = Number(key.split(':')[0]) || 2;
    const maxPerCamp = key === '9:3' ? 3 : 5;
    const maxMatchHumans = maxPerCamp * 2;
    const rawQueue = (this.matchQueues.get(key) || []).filter(
      (e) => e.session && !e.session.ws.closed && !e.session.ws._closing && (!e.session.battle || e.session.battle.ended)
    );
    if (rawQueue.length === 0) {
      this.matchQueues.delete(key);
      this._clearQueueTimer(key);
      return;
    }

    // Group FIFO parties atomically so pre-made parties are NEVER split across the match cap
    const orderedGroups = [];
    const groupByPid = new Map();
    for (const entry of rawQueue) {
      const pid = entry.partyId || `solo_${entry.oid}`;
      let grp = groupByPid.get(pid);
      if (!grp) {
        grp = [];
        groupByPid.set(pid, grp);
        orderedGroups.push(grp);
      }
      grp.push(entry);
    }

    const chosen = [];
    const remaining = [];
    for (const grp of orderedGroups) {
      if (chosen.length + grp.length <= maxMatchHumans) {
        chosen.push(...grp);
      } else if (chosen.length === 0) {
        // Fallback only if a single party somehow exceeds maxMatchHumans
        chosen.push(...grp.slice(0, maxMatchHumans));
        remaining.push(...grp.slice(maxMatchHumans));
      } else {
        remaining.push(...grp);
      }
    }

    if (remaining.length === 0) {
      this.matchQueues.delete(key);
      this._clearQueueTimer(key);
    } else {
      this.matchQueues.set(key, remaining);
      // Schedule follow-up match for leftover queued entries so they are never stranded!
      const remParties = new Set(remaining.map((e) => e.partyId || `solo_${e.oid}`));
      if (remParties.size >= 2 || remaining.length >= maxMatchHumans) {
        setImmediate(() => this._formPairMatch(key));
      } else {
        this._scheduleQueueTimer(key);
      }
    }

    const sceneId = this.nextSceneId++;
    const mapPool =
      mType === 100
        ? [80, 81]
        : mType === 11
        ? [70, 14, 7]
        : mType === 13
        ? [4, 7, 10]
        : mType === 5 || mType === 6 || mType === 12 || mType === 9
        ? [4, 7, 10, 14]
        : CLASSIC_MAPS;
    const mapId = this.validateMapId(mapPool[Math.floor(Math.random() * mapPool.length)], false);
    const isLadderDraft = Number(mType) === 9;

    // Keep pre-made party/room members together on the same camp, balancing camp sizes
    const partyGroups = [];
    const partyMap = new Map();
    for (const entry of chosen) {
      const pid = entry.partyId || `solo_${entry.oid}`;
      let grp = partyMap.get(pid);
      if (!grp) {
        grp = [];
        partyMap.set(pid, grp);
        partyGroups.push(grp);
      }
      grp.push(entry);
    }
    // Assign largest parties first to the camp with fewer players (max maxPerCamp per camp)
    partyGroups.sort((a, b) => b.length - a.length);
    const campCounts = { 1: 0, 2: 0 };
    const participants = [];
    for (const grp of partyGroups) {
      let targetCamp = campCounts[1] <= campCounts[2] ? 1 : 2;
      if (campCounts[targetCamp] + grp.length > maxPerCamp && campCounts[3 - targetCamp] + grp.length <= maxPerCamp) {
        targetCamp = 3 - targetCamp;
      }
      for (const entry of grp) {
        const camp = campCounts[targetCamp] < maxPerCamp ? targetCamp : (3 - targetCamp);
        campCounts[camp] += 1;
        const activeTank = this.store.getActiveTank(entry.session.account);
        const prog = this.store.buildPlayerProgression(entry.session.account, activeTank);
        participants.push({
          oid: entry.oid,
          isBot: false,
          camp,
          session: entry.session,
          account: entry.session.account,
          confirmed: false,
          locked: false,
          tankId: activeTank ? activeTank.m_tpltId : 10000001,
          contType: activeTank ? activeTank.m_contType : 0,
          externalId: activeTank ? activeTank.m_externalId : 123,
          haloId: activeTank ? activeTank.m_haloId || 0 : 0,
          skinFrameType: activeTank ? activeTank.m_skinFrameType || 0 : 0,
          comSkillId: prog ? prog.encodedCommandSkill : (activeTank ? activeTank.m_comSkillId || 0 : 0),
          tankLevel: activeTank ? activeTank.m_level : 5,
        });
      }
    }

    const targetPerCamp = Math.min(maxPerCamp, Math.max(2, campCounts[1], campCounts[2]));
    for (const camp of [1, 2]) {
      while (participants.filter((p) => p.camp === camp).length < targetPerCamp) {
        const botOid = this.nextPairBotOid++;
        const prof = BOT_PROFILES[(botOid - 30001) % BOT_PROFILES.length];
        participants.push({
          oid: botOid,
          isBot: true,
          camp,
          session: null,
          account: null,
          confirmed: true,
          // In Ladder Draft (9), bots unlock and pick/lock turn-by-turn via 1722/1727/1728!
          locked: !isLadderDraft,
          name: prof.name,
          tankId: isLadderDraft ? 0 : prof.tankId,
          contType: 0,
          externalId: isLadderDraft ? 0 : this.store._getTankExternal(prof.tankId, 5),
          haloId: 0,
          skinFrameType: 0,
          comSkillId: 0,
          tankLevel: 5,
        });
      }
    }

    const totalCount = participants.length;
    const confirmedBots = participants.filter((p) => p.isBot).length;

    const pm = {
      sceneId,
      matchType: mType,
      mapId,
      phase: 'confirm',
      turnCamp: 1,
      turnIndex: -1,
      turnTargetLocks: 0,
      turnLocksDone: 0,
      draftTurns: [],
      participants,
      confirmTimer: null,
      pickTimer: null,
      turnTimer: null,
      botDraftTimer: null,
      launchTimer: null,
    };
    this.pairMatches.set(sceneId, pm);

    for (const p of participants) {
      if (!p.isBot) {
        this.sessionPairScene.set(p.oid, sceneId);
        // Set m_robotCount: 0 so client sends 619 immediately on Confirm (no 5s PAIR_ROBOT_WAIT)
        p.session.send('SceneMessage.NotifyEnterPairConfirmStateMessage', {
          m_stateTime: 15,
          m_totalCount: totalCount,
          m_confirmCount: confirmedBots,
          m_robotCount: 0,
          m_sceneId: sceneId,
        });
      }
    }

    pm.confirmTimer = setTimeout(() => {
      if (this.pairMatches.get(sceneId) === pm && pm.phase === 'confirm') {
        this._abortPairMatch(pm, 0);
      }
    }, 16000);
    pm.confirmTimer.unref();

    console.log(`[PAIR] Formed match scene=${sceneId} type=${mType} map=${mapId} humans=${chosen.length} total=${totalCount}`);
  }

  handlePairConfirm(session, sceneId) {
    const pm = this.pairMatches.get(Number(sceneId));
    if (!pm || pm.phase !== 'confirm') return;
    const p = pm.participants.find((x) => !x.isBot && x.oid === session.account.accountOid);
    if (!p || p.confirmed) return;
    p.confirmed = true;

    const confirmedCount = pm.participants.filter((x) => x.confirmed).length;
    for (const m of pm.participants) {
      if (!m.isBot && m.session && !m.session.ws.closed) {
        m.session.send('SceneMessage.NotifyPairConfirmMessage', { m_confirmCount: confirmedCount });
      }
    }

    const allHumansConfirmed = pm.participants.filter((x) => !x.isBot).every((x) => x.confirmed);
    if (allHumansConfirmed) {
      if (pm.confirmTimer) {
        clearTimeout(pm.confirmTimer);
        pm.confirmTimer = null;
      }
      this._enterPairPickPhase(pm);
    }
  }

  _buildDraftTurns(pm) {
    // Classic alternating snake draft schedule: Camp 1 picks 1, Camp 2 picks up to 2, Camp 1 picks up to 2, etc.
    let rem1 = pm.participants.filter((p) => p.camp === 1 && !p.locked).length;
    let rem2 = pm.participants.filter((p) => p.camp === 2 && !p.locked).length;
    const turns = [];
    let camp = rem1 > 0 ? 1 : 2;
    let firstTurn = true;
    while (rem1 > 0 || rem2 > 0) {
      if (camp === 1 && rem1 > 0) {
        const take = Math.min(rem1, firstTurn ? 1 : 2);
        turns.push({ camp: 1, count: take });
        rem1 -= take;
        firstTurn = false;
      } else if (camp === 2 && rem2 > 0) {
        const take = Math.min(rem2, firstTurn ? 1 : 2);
        turns.push({ camp: 2, count: take });
        rem2 -= take;
        firstTurn = false;
      }
      camp = 3 - camp;
    }
    return turns;
  }

  _pickDistinctTankForDraftBot(pm, bot) {
    const usedGlobal = new Set(
      pm.participants
        .filter((x) => Number(x.tankId) > 0 && x.oid !== bot.oid)
        .map((x) => Number(x.tankId))
    );
    for (const tid of DRAFT_BOT_TANK_POOL) {
      if (!usedGlobal.has(tid)) return tid;
    }
    const usedOnCamp = new Set(
      pm.participants
        .filter((x) => x.camp === bot.camp && Number(x.tankId) > 0 && x.oid !== bot.oid)
        .map((x) => Number(x.tankId))
    );
    for (const tid of DRAFT_BOT_TANK_POOL) {
      if (!usedOnCamp.has(tid)) return tid;
    }
    return 10000001;
  }

  _advanceDraftTurn(pm) {
    if (this.pairMatches.get(pm.sceneId) !== pm || pm.phase !== 'pick') return;
    if (pm.turnTimer) {
      clearTimeout(pm.turnTimer);
      pm.turnTimer = null;
    }
    if (pm.botDraftTimer) {
      clearTimeout(pm.botDraftTimer);
      pm.botDraftTimer = null;
    }

    // Check if everyone is locked
    const anyUnlocked = pm.participants.some((x) => !x.locked && (x.isBot || (x.session && !x.session.ws.closed)));
    if (!anyUnlocked) {
      pm.launchTimer = setTimeout(() => {
        if (this.pairMatches.get(pm.sceneId) === pm && pm.phase === 'pick') {
          this._launchPairBattle(pm);
        }
      }, 350);
      pm.launchTimer.unref();
      return;
    }

    // Find next turn with unlocked members on that camp
    let nextTurn = null;
    while (pm.turnIndex + 1 < pm.draftTurns.length) {
      pm.turnIndex += 1;
      const cand = pm.draftTurns[pm.turnIndex];
      const open = pm.participants.filter(
        (x) => x.camp === cand.camp && !x.locked && (x.isBot || (x.session && !x.session.ws.closed))
      ).length;
      if (open > 0) {
        nextTurn = { camp: cand.camp, count: Math.min(cand.count, open) };
        break;
      }
    }
    if (!nextTurn) {
      const remCamp1 = pm.participants.filter((x) => x.camp === 1 && !x.locked && (x.isBot || (x.session && !x.session.ws.closed))).length;
      const remCamp2 = pm.participants.filter((x) => x.camp === 2 && !x.locked && (x.isBot || (x.session && !x.session.ws.closed))).length;
      if (remCamp1 > 0) nextTurn = { camp: 1, count: remCamp1 };
      else if (remCamp2 > 0) nextTurn = { camp: 2, count: remCamp2 };
      else {
        this._launchPairBattle(pm);
        return;
      }
    }

    pm.turnCamp = nextTurn.camp;
    pm.turnTargetLocks = nextTurn.count;
    pm.turnLocksDone = 0;

    const turnSec = Math.max(10, Math.min(30, Math.round(this.pairPickTimeoutMs / 1000)));
    for (const m of pm.participants) {
      if (!m.isBot && m.session && !m.session.ws.closed) {
        m.session.send('RoomMessage.NotifySceneChangeCamp', {
          m_nSceneId: pm.sceneId,
          m_campId: pm.turnCamp,
          m_nTime: turnSec,
          m_iLockNum: pm.turnTargetLocks,
        });
      }
    }
    // Enforce per-turn timeout so an AFK player never freezes the draft UI at 0s
    const turnIdxSnap = pm.turnIndex;
    pm.turnTimer = setTimeout(() => {
      pm.turnTimer = null;
      if (this.pairMatches.get(pm.sceneId) !== pm || pm.phase !== 'pick' || pm.turnIndex !== turnIdxSnap) return;
      const needed = Math.max(0, pm.turnTargetLocks - pm.turnLocksDone);
      const open = pm.participants.filter(
        (x) => x.camp === pm.turnCamp && !x.locked && (x.isBot || (x.session && !x.session.ws.closed))
      );
      for (const member of open.slice(0, needed)) {
        if (!member.tankId || member.tankId <= 0 || this._isPairTankTaken(pm, member, member.tankId)) {
          const fallbackId = this._pickDistinctTankForParticipant(pm, member);
          member.tankId = fallbackId;
          const owned = !member.isBot && member.account
            ? member.account.tanks.find((t) => Number(t.m_tpltId) === fallbackId)
            : null;
          const allowWeeklyFree = Number(pm.matchType) === 2;
          member.contType = owned ? owned.m_contType : (allowWeeklyFree && WEEKLY_FREE_TANK_IDS.includes(fallbackId) ? 3 : 0);
          member.externalId = owned ? owned.m_externalId : this.store._getTankExternal(fallbackId, 5);
        }
        member.locked = true;
        pm.turnLocksDone += 1;
        const selPayload = {
          m_nCharOid: member.oid,
          m_nTankId: member.tankId,
          m_nTankCont: member.contType,
          m_nTankExt: member.externalId,
          m_nSkinFrameType: member.skinFrameType || 0,
          m_nCommandSkill: member.comSkillId || 0,
        };
        const lockPayload = { m_nCharOid: member.oid, m_nTankId: member.tankId, m_nTankCont: member.contType };
        for (const m of pm.participants) {
          if (!m.isBot && m.session && !m.session.ws.closed) {
            m.session.send('SceneMessage.NotifyTankSelected', selPayload);
            m.session.send('SceneMessage.NotifyTankLocked', lockPayload);
          }
        }
      }
      this._advanceDraftTurn(pm);
    }, turnSec * 1000 + 300);
    pm.turnTimer.unref();
    this._scheduleDraftBotPicks(pm);
  }

  _isPairTankTaken(pm, participant, tankId) {
    const tid = Number(tankId) || 0;
    if (tid <= 0) return false;
    const isLadderDraft = Number(pm.matchType) === 9;
    return pm.participants.some((other) => {
      if (other.oid === participant.oid) return false;
      if (Number(other.tankId) !== tid) return false;
      // In Ranked Draft (9), locked tanks are unique across both camps; same-camp picks are always unique
      if (isLadderDraft && other.locked) return true;
      return other.camp === participant.camp && other.locked;
    });
  }

  _pickDistinctTankForParticipant(pm, participant) {
    if (participant.isBot || !participant.account) {
      return this._pickDistinctTankForDraftBot(pm, participant);
    }
    for (const t of participant.account.tanks || []) {
      const tid = Number(t.m_tpltId);
      if (tid > 0 && !this._isPairTankTaken(pm, participant, tid)) return tid;
    }
    if (Number(pm.matchType) === 2) {
      for (const tid of WEEKLY_FREE_TANK_IDS) {
        if (!this._isPairTankTaken(pm, participant, tid)) return tid;
      }
    }
    return this._pickDistinctTankForDraftBot(pm, participant);
  }

  _scheduleDraftBotPicks(pm) {
    if (this.pairMatches.get(pm.sceneId) !== pm || pm.phase !== 'pick') return;
    if (pm.botDraftTimer) {
      clearTimeout(pm.botDraftTimer);
      pm.botDraftTimer = null;
    }
    const remainingSlots = Math.max(0, pm.turnTargetLocks - pm.turnLocksDone);
    if (remainingSlots <= 0) {
      this._advanceDraftTurn(pm);
      return;
    }
    const openHumans = pm.participants.filter(
      (x) => !x.isBot && x.camp === pm.turnCamp && !x.locked && x.session && !x.session.ws.closed
    );
    const openBots = pm.participants.filter((x) => x.isBot && x.camp === pm.turnCamp && !x.locked);
    // Let humans pick their own slots on this camp turn; bots only take slots beyond unlocked humans!
    const botSlotsThisTurn = Math.min(openBots.length, Math.max(0, remainingSlots - openHumans.length));
    if (botSlotsThisTurn <= 0) return;

    const bot = openBots[0];
    pm.botDraftTimer = setTimeout(() => {
      pm.botDraftTimer = null;
      if (this.pairMatches.get(pm.sceneId) !== pm || pm.phase !== 'pick' || bot.locked) return;
      const tankId = this._pickDistinctTankForDraftBot(pm, bot);
      bot.tankId = tankId;
      bot.externalId = this.store._getTankExternal(tankId, 5);
      const selPayload = {
        m_nCharOid: bot.oid,
        m_nTankId: bot.tankId,
        m_nTankCont: 0,
        m_nTankExt: bot.externalId,
        m_nSkinFrameType: 0,
        m_nCommandSkill: 0,
      };
      const lockPayload = {
        m_nCharOid: bot.oid,
        m_nTankId: bot.tankId,
        m_nTankCont: 0,
      };
      bot.locked = true;
      pm.turnLocksDone += 1;
      for (const m of pm.participants) {
        if (!m.isBot && m.session && !m.session.ws.closed) {
          m.session.send('SceneMessage.NotifyTankSelected', selPayload);
          m.session.send('SceneMessage.NotifyTankLocked', lockPayload);
        }
      }
      if (pm.turnLocksDone >= pm.turnTargetLocks) {
        this._advanceDraftTurn(pm);
      } else {
        this._scheduleDraftBotPicks(pm);
      }
    }, 220);
    pm.botDraftTimer.unref();
  }

  _enterPairPickPhase(pm) {
    pm.phase = 'pick';
    const isLadderDraft = Number(pm.matchType) === 9;
    const charData = pm.participants.map((p) => {
      if (p.isBot) {
        const b = buildBotBrief(this.store, p.oid, p.name, p.camp, p.tankId || 10000001);
        if (isLadderDraft && !p.tankId) {
          b.otherData.tankId = 0;
          b.otherData.tankExternal = 0;
        }
        return b;
      }
      return buildCharBrief(this.store, p.account, p.camp);
    });
    const lockCharIdVec = pm.participants.filter((p) => p.locked).map((p) => p.oid);
    const pickSec = Math.max(5, Math.round(this.pairPickTimeoutMs / 1000));

    pm.partyRooms = new Set();
    for (const p of pm.participants) {
      if (!p.isBot && p.session && !p.session.ws.closed && !p.session.ws._closing) {
        // Preserve pre-made party rooms (PVP=2 / TEAM=5 / LADDER=9) through draft & battle; leave other rooms
        if (p.session.room) {
          if ([2, 5, 9].includes(p.session.room.type)) {
            p.session.room.inPairMatch = true;
            pm.partyRooms.add(p.session.room);
          } else {
            this.leaveRoom(p.session, true);
          }
        }
        p.session.send('RoomMessage.NotifyPairSceneStart', {
          m_nSceneId: pm.sceneId,
          m_nMapId: pm.mapId,
          m_type: pm.matchType,
          m_charData: charData,
          m_lockCharIdVec: lockCharIdVec,
          m_nTime: pickSec,
        });
      }
    }

    // For Ladder (9), run full turn-by-turn camp Ban-Pick draft (1722 + bot auto-pick/lock 1727/1728)
    if (isLadderDraft) {
      pm.draftTurns = this._buildDraftTurns(pm);
      pm.turnIndex = -1;
      this._advanceDraftTurn(pm);
    }

    const turnSec = Math.max(10, Math.min(30, Math.round(this.pairPickTimeoutMs / 1000)));
    const totalPickTimeout = isLadderDraft
      ? Math.max(this.pairPickTimeoutMs, Math.max(1, pm.draftTurns.length) * turnSec * 1000 + 15000)
      : this.pairPickTimeoutMs;
    pm.pickTimer = setTimeout(() => {
      if (this.pairMatches.get(pm.sceneId) === pm && pm.phase === 'pick') {
        for (const p of pm.participants) {
          if (p.isBot && (!p.tankId || p.tankId <= 0)) {
            p.tankId = this._pickDistinctTankForDraftBot(pm, p);
            p.externalId = this.store._getTankExternal(p.tankId, 5);
          }
          p.locked = true;
        }
        this._launchPairBattle(pm);
      }
    }, totalPickTimeout);
    pm.pickTimer.unref();
  }

  handlePairPickTank(session, sceneId, tankId, contType) {
    const pm = this.pairMatches.get(Number(sceneId));
    if (!pm || pm.phase !== 'pick') return;
    const p = pm.participants.find((x) => !x.isBot && x.oid === session.account.accountOid);
    if (!p || p.locked) return;

    const tid = Number(tankId) || 0;
    const reqCont = Number(contType) || 0;
    const inst =
      session.account.tanks.find((t) => Number(t.m_tpltId) === tid && Number(t.m_contType) === reqCont) ||
      session.account.tanks.find((t) => Number(t.m_tpltId) === tid);
    const isWeeklyFree = Number(pm.matchType) === 2 && WEEKLY_FREE_TANK_IDS.includes(tid);
    if (!inst && !isWeeklyFree) {
      session.sendBulletin('Bạn chưa sở hữu Tank này.', '#ff7b7b', 2);
      return;
    }
    if (this._isPairTankTaken(pm, p, tid)) {
      session.sendBulletin('Tank này đã có người chọn!', '#ffd700', 2);
      return;
    }
    const prog = this.store.buildPlayerProgression(session.account, inst);
    p.tankId = tid;
    p.contType = inst ? inst.m_contType : 3;
    p.externalId = inst ? inst.m_externalId : this.store._getTankExternal(p.tankId, 5);
    p.haloId = inst ? inst.m_haloId || 0 : 0;
    p.skinFrameType = inst ? inst.m_skinFrameType || 0 : 0;
    p.comSkillId = prog ? prog.encodedCommandSkill : (inst ? inst.m_comSkillId || 0 : 0);
    p.tankLevel = inst ? inst.m_level : 5;

    const payload = {
      m_nCharOid: p.oid,
      m_nTankId: p.tankId,
      m_nTankCont: p.contType,
      m_nTankExt: p.externalId,
      m_nSkinFrameType: p.skinFrameType,
      m_nCommandSkill: p.comSkillId,
    };
    for (const m of pm.participants) {
      if (!m.isBot && m.session && !m.session.ws.closed) {
        m.session.send('SceneMessage.NotifyTankSelected', payload);
      }
    }
  }

  handlePairLockTank(session, sceneId) {
    const pm = this.pairMatches.get(Number(sceneId));
    if (!pm || pm.phase !== 'pick') return;
    const p = pm.participants.find((x) => !x.isBot && x.oid === session.account.accountOid);
    if (!p || p.locked) return;
    if (Number(pm.matchType) === 9 && p.camp !== pm.turnCamp) return;
    if (this._isPairTankTaken(pm, p, p.tankId)) {
      session.sendBulletin('Tank này đã bị khóa, hãy chọn Tank khác!', '#ffd700', 2);
      return;
    }
    p.locked = true;

    const payload = {
      m_nCharOid: p.oid,
      m_nTankId: p.tankId,
      m_nTankCont: p.contType,
    };
    for (const m of pm.participants) {
      if (!m.isBot && m.session && !m.session.ws.closed) {
        m.session.send('SceneMessage.NotifyTankLocked', payload);
      }
    }

    // For Ladder Draft (9), advance turn-by-turn schedule & trigger bot picks on their turns
    if (Number(pm.matchType) === 9) {
      pm.turnLocksDone += 1;
      if (pm.turnLocksDone >= pm.turnTargetLocks) {
        this._advanceDraftTurn(pm);
      } else {
        this._scheduleDraftBotPicks(pm);
      }
      return;
    }

    const allLocked = pm.participants.every((x) => x.locked || x.isBot || !x.session || x.session.ws.closed);
    if (allLocked) {
      this._launchPairBattle(pm);
    }
  }

  _launchPairBattle(pm) {
    if (pm.pickTimer) {
      clearTimeout(pm.pickTimer);
      pm.pickTimer = null;
    }
    if (pm.turnTimer) {
      clearTimeout(pm.turnTimer);
      pm.turnTimer = null;
    }
    if (pm.botDraftTimer) {
      clearTimeout(pm.botDraftTimer);
      pm.botDraftTimer = null;
    }
    if (pm.launchTimer) {
      clearTimeout(pm.launchTimer);
      pm.launchTimer = null;
    }
    pm.phase = 'battle';
    this.pairMatches.delete(pm.sceneId);
    for (const p of pm.participants) {
      if (!p.isBot) this.sessionPairScene.delete(p.oid);
    }

    const battleEngineMod = this.getBattleEngine();
    if (!battleEngineMod || !battleEngineMod.BattleSession) return;

    const players = pm.participants.map((p) => {
      if (p.isBot) {
        const botTankId = Number(p.tankId) > 0 ? Number(p.tankId) : this._pickDistinctTankForDraftBot(pm, p);
        const botExt = p.externalId || this.store._getTankExternal(botTankId, 5);
        return {
          accountOid: p.oid,
          charUuid: `bot-${p.oid}`,
          name: p.name,
          camp: p.camp,
          isBot: true,
          session: null,
          account: null,
          tank: {
            m_tpltId: botTankId,
            m_level: 5,
            m_stthLevel: 5,
            m_externalId: botExt,
            m_haloId: 0,
            m_skinFrameType: 0,
            m_comSkillId: 0,
            m_proficiencyVal: 500,
          },
          brief: buildBotBrief(this.store, p.oid, p.name, p.camp, botTankId),
        };
      }
      let chosenTank =
        p.account.tanks.find(
          (t) => Number(t.m_tpltId) === Number(p.tankId) && Number(t.m_contType || 0) === Number(p.contType || 0)
        ) ||
        p.account.tanks.find((t) => Number(t.m_tpltId) === Number(p.tankId)) ||
        null;
      if (!chosenTank && Number(pm.matchType) === 2 && (Number(p.contType) === 3 || WEEKLY_FREE_TANK_IDS.includes(Number(p.tankId)))) {
        const freeTid = Number(p.tankId);
        chosenTank = {
          m_tankUuid: `free-${p.oid}-${freeTid}`,
          m_tpltId: freeTid,
          m_level: 5,
          m_stthLevel: 0,
          m_externalId: p.externalId || this.store._getTankExternal(freeTid, 5),
          m_haloId: 0,
          m_skinFrameType: 0,
          m_comSkillId: p.comSkillId || 0,
          m_proficiencyVal: 0,
          m_contType: 3,
          m_crystalSchemeId: 1,
          m_talPageUuid: (p.account.talentPages && p.account.talentPages[0] && p.account.talentPages[0].strUuid) || '',
        };
      }
      if (!chosenTank) chosenTank = this.store.getActiveTank(p.account);
      const brief = buildCharBrief(this.store, p.account, p.camp);
      if (chosenTank) {
        brief.otherData.tankId = chosenTank.m_tpltId;
        brief.otherData.tankLevel = chosenTank.m_level;
        brief.otherData.tankExternal = chosenTank.m_externalId;
        brief.otherData.haloId = chosenTank.m_haloId || 0;
        brief.otherData.skinFrameType = chosenTank.m_skinFrameType || 0;
      }
      return {
        accountOid: p.oid,
        charUuid: p.account.charUuid,
        name: p.account.name,
        camp: p.camp,
        isBot: false,
        session: p.session,
        account: p.account,
        tank: chosenTank,
        progression: this.store.buildPlayerProgression(p.account, chosenTank),
        brief,
      };
    });

    const matchName =
      pm.matchType === 9
        ? 'Đấu Xếp Hạng'
        : pm.matchType === 100
        ? 'Đấu Giải Trí'
        : pm.matchType === 5
        ? 'Đấu Team Quân Đoàn'
        : pm.matchType === 6
        ? 'Giải Đấu Team'
        : pm.matchType === 12
        ? 'Chiến Lãnh Thổ'
        : pm.matchType === 11 || pm.matchType === 13
        ? 'Đấu Sự Kiện'
        : 'Ghép Nhanh';

    const partyRooms = Array.from(pm.partyRooms || []).filter((r) => r && this.rooms.has(r.id));
    const battle = new battleEngineMod.BattleSession({
      sceneId: pm.sceneId,
      roomId: partyRooms.length === 1 ? partyRooms[0].id : 0,
      mapId: pm.mapId,
      roomType: pm.matchType,
      mode: 0,
      name: matchName,
      players,
      observers: [],
      config: { maxPlayers: players.length },
      onBuyLife: (accountOid, payType, customCost) => this.handleBattleBuyLife(accountOid, payType, customCost),
      onBattleEnd: (summary) => this._onBattleEnd(partyRooms.length ? partyRooms : null, battle, summary),
      onPlayerExit: (accountOid, exitType) => this._onPlayerExitBattle(partyRooms.length ? partyRooms : null, battle, accountOid, exitType),
      onEmpty: () => this._onBattleEmpty(partyRooms.length ? partyRooms : null, battle),
    });

    for (const pr of partyRooms) {
      pr.inPairMatch = false;
      pr.battle = battle;
      for (const m of pr.members.values()) {
        if (!m.isBot && m.session && !m.session.ws.closed && !m.session.ws._closing) {
          m.inBattle = true;
        }
      }
    }

    this.battles.set(pm.sceneId, battle);
    const startPacket = battle.getStartGamePacket(0);
    const profVec = players.map((p) => ({
      m_charId: p.accountOid,
      m_proficiencyVal: (p.tank && p.tank.m_proficiencyVal) || 0,
    }));

    const humanSessions = [];
    for (const p of players) {
      if (!p.isBot && p.session && !p.session.ws.closed) {
        p.session.battle = battle;
        p.session.send('RoomMessage.NotifyStartGame', startPacket);
        p.session.send('SceneMessage.NotifyBattleTankProficiencyValMessage', { infoVec: profVec });
        humanSessions.push(p.session);
        this.notifyFriendsOfStatus(p.account);
      }
    }
    this.sendTankRankBadges(humanSessions, players);
    if (typeof battle.broadcastLoadedBots === 'function') {
      battle.broadcastLoadedBots();
    }
    console.log(`[PAIR] Launched battle scene=${pm.sceneId} type=${pm.matchType} map=${pm.mapId} players=${players.length}`);
  }

  // ---- Territory War Helper ----
  isTerritoryCastleUnlocked(account, slot) {
    const s = Math.trunc(Number(slot) || 0);
    if (!account || s < 1 || s > 15) return { ok: false, reason: 'BAD_SLOT' };
    const mg = this.store.getMemberGuild(account.accountOid);
    if (!mg || !mg.guild) return { ok: false, reason: 'NO_GUILD' };
    const myGuildId = Number(mg.guild.id);
    const cfg = this.store.getTerritoryConfig();
    const castle = cfg.castles.find((c) => Number(c.slot) === s);
    if (!castle) return { ok: false, reason: 'BAD_SLOT' };
    const ownedSlots = new Set();
    const childrenByParent = new Map();
    for (const c of cfg.castles) {
      const rec = this.store.territories && this.store.territories[String(c.slot)];
      if (rec && Number(rec.guildId) === myGuildId) ownedSlots.add(c.slot);
      if (!childrenByParent.has(c.up)) childrenByParent.set(c.up, []);
      childrenByParent.get(c.up).push(c.slot);
    }
    const children = childrenByParent.get(castle.slot) || [];
    const isOwned = ownedSlots.has(castle.slot);
    const isLeaf = children.length === 0;
    const hasOwnedChild = children.some((ch) => ownedSlots.has(ch));
    const hasOwnedParent = castle.up > 0 && ownedSlots.has(castle.up);
    if (isOwned || isLeaf || hasOwnedChild || hasOwnedParent) {
      return { ok: true, state: isOwned ? 'O' : 'A', guild: mg.guild };
    }
    return { ok: false, reason: 'LOCKED' };
  }

  // ---- Room Lifecycle ----
  createRoom(session, val) {
    this._clearEndedBattle(session);
    const type = Number(val.m_bType) || 1;
    const mode = Number(val.m_bMode) || 0;
    const isPve = [3, 4, 8].includes(type);
    if (!isPve && !this._checkReputationGate(session, type)) {
      return null;
    }
    const gd = this.getGameData();
    const mg = this.store.getMemberGuild(session.account.accountOid);
    let territorySlot = Number(val.territorySlot || 0);
    let requestedMap = Number(val.m_mapId || 0);
    let castleName = '';
    if (type === 12) {
      const castle =
        gd && typeof gd.getTerritoryCastle === 'function'
          ? gd.getTerritoryCastle(territorySlot || requestedMap || 8)
          : null;
      if (castle) {
        territorySlot = Number(castle.slot);
        requestedMap = Number(castle.battleMapId || 14);
        castleName = castle.name || '';
      } else {
        if (!territorySlot && requestedMap >= 1201001 && requestedMap <= 1201015) {
          territorySlot = requestedMap - 1201000;
        }
        territorySlot = Math.max(1, Math.min(15, territorySlot || 8));
        requestedMap = territorySlot === 1 ? 1202 : territorySlot <= 3 ? 14 : 12;
      }
      const check = this.isTerritoryCastleUnlocked(session.account, territorySlot);
      if (!check.ok) {
        session.sendBulletin(
          check.reason === 'NO_GUILD'
            ? 'Bạn cần gia nhập Quân Đoàn để tham gia Lãnh Thổ Chiến.'
            : 'Thành này chưa mở khóa. Hãy công chiếm thành tuyến ngoài trước!',
          '#ff7b7b',
          2
        );
        return null;
      }
    }
    if (session.room) {
      this.leaveRoom(session, true);
    }
    const defaultMap = type === 100 ? 80 : isPve ? 201 : 4;
    const mapId = this.validateMapId(requestedMap || defaultMap, isPve);
    const id = this.nextRoomId++;
    const rawName = String(val.m_szName || '').trim();
    const name =
      rawName ||
      (type === 12
        ? `Lãnh Thổ Chiến · ${castleName || `Thành #${territorySlot}`}`
        : `Phòng của ${session.account.name} #${id}`);
    const mapMeta = gd && typeof gd.getMap === 'function' ? gd.getMap(mapId) : null;
    const mapMax = Number((mapMeta && mapMeta.maxPlayers) || 0);
    const maxPlayers =
      type === 9
        ? mode === 3 ? 3 : 5
        : type === 2 || type === 5
        ? 5
        : type === 8
        ? 2
        : isPve
        ? Math.min(3, mapMax > 0 ? mapMax : 3)
        : Math.min(10, Math.max(2, mapMax > 0 ? mapMax : 10));

    const room = new GameRoom({
      id,
      name,
      mapId,
      type,
      mode,
      password: Number(val.m_passWord) || 0,
      maxPlayers,
      hostOid: session.account.accountOid,
      teamId: (type === 5 || type === 12) && mg && mg.team ? mg.team.id : 0,
      hostGuildId: mg && mg.guild ? mg.guild.id : 0,
      territorySlot,
    });
    room.members.set(session.account.accountOid, {
      oid: session.account.accountOid,
      isBot: false,
      camp: 1,
      ready: true,
      inBattle: false,
      session,
      account: session.account,
    });

    this.rooms.set(id, room);
    session.room = room;
    session.send('RoomMessage.EnterRoomOk', room.toEnterRoomOk(this.store));
    if (type === 5) {
      this.sendTeamMatchState(room, 6, session);
    }
    this.notifyFriendsOfStatus(session.account);
    console.log(`[ROOM] Created #${id} "${name}" map=${mapId} type=${type} host=${session.account.name}`);
    return room;
  }

  joinRoom(session, val) {
    this._clearEndedBattle(session);
    if (session.battle && !session.battle.ended) {
      session.sendBulletin('Bạn đang trong trận đấu.', '#ffd700', 2);
      return;
    }
    if (this.sessionPairScene.has(session.account.accountOid)) {
      session.sendBulletin('Đang ghép trận, không thể vào phòng.', '#ffd700', 2);
      return;
    }
    const reqId = Number(val.m_nRoomId) || 0;
    const reqType = Number(val.m_bType) || 1;
    const reqPwd = Number(val.m_nPassword) || 0;
    const watch = Number(val.m_bMode) === 20;

    // League Queue (type 6): enter matchmaking directly
    if (reqType === 6 && reqId === 0) {
      this.startMatchmaking(session, 6);
      return;
    }

    let room = reqId > 0 ? this.rooms.get(reqId) : null;
    if (!room && reqId === 0) {
      const reqMap = Number(val.m_mapId) || 0;
      const wantTerritorySlot =
        reqType === 12
          ? reqMap >= 1201001 && reqMap <= 1201015
            ? reqMap - 1201000
            : Math.max(1, Math.min(15, reqMap || 8))
          : 0;
      for (const candidate of this.rooms.values()) {
        if (!candidate.battle && !candidate.inPairMatch && candidate.password === 0 && candidate.members.size < candidate.maxPlayers) {
          if (reqType === 12) {
            if (candidate.type === 12 && candidate.territorySlot === wantTerritorySlot) {
              room = candidate;
              break;
            }
          } else if (reqType === 0 || candidate.type === reqType || ([1, 2].includes(reqType) && [1, 2].includes(candidate.type))) {
            room = candidate;
            break;
          }
        }
      }
      if (!room) {
        const defaultMap =
          [3, 4, 8].includes(reqType)
            ? 201
            : reqType === 100
            ? 80
            : reqType === 11
            ? 70
            : reqType === 12
            ? reqMap || 1201008
            : 4;
        return this.createRoom(session, {
          m_bType: [3, 4, 8, 5, 9, 11, 12, 13, 100].includes(reqType) ? reqType : 1,
          m_bMode: 0,
          m_mapId: reqMap || defaultMap,
          territorySlot: wantTerritorySlot,
          m_passWord: 0,
          m_szName:
            reqType === 5
              ? `Đấu Team · ${session.account.name}`
              : '',
        });
      }
    }

    if (!room) {
      session.sendBulletin('Phòng không tồn tại hoặc đã giải tán.', '#ff7b7b', 2);
      return;
    }

    if (room.members.has(session.account.accountOid) || room.observers.has(session.account.accountOid)) {
      if (session.room && session.room !== room) {
        this.leaveRoom(session, true);
      }
      session.room = room;
      session.send('RoomMessage.EnterRoomOk', room.toEnterRoomOk(this.store));
      return;
    }

    // Validate ALL target room constraints BEFORE leaving caller's current room!
    if (room.inPairMatch) {
      session.sendBulletin('Phòng đang ghép trận, không thể vào lúc này.', '#ffd700', 2);
      return;
    }

    if (room.password > 0 && reqPwd !== room.password) {
      if (reqPwd > 0) {
        session.sendBulletin('Mật khẩu phòng không chính xác!', '#ff7b7b', 2);
      }
      session.send('RoomMessage.NotifyNeedRoomPassword', {
        m_nRoomId: room.id,
        m_nRoomType: room.type,
        m_bMode: room.mode,
      });
      return;
    }

    if (room.battle) {
      if (typeof room.battle.addObserver === 'function') {
        if (session.room && session.room !== room) {
          this.leaveRoom(session, true);
        }
        this.spectateBattle(session, room.battle.sceneId);
        return;
      }
      session.sendBulletin('Phòng đang trong trận đấu.', '#ffd700', 2);
      return;
    }

    if (watch && room.mode === 20) {
      if (session.room && session.room !== room) {
        this.leaveRoom(session, true);
      }
      room.observers.set(session.account.accountOid, {
        oid: session.account.accountOid,
        session,
        account: session.account,
      });
      session.room = room;
      const brief = buildCharBrief(this.store, session.account, 0);
      room.broadcast('RoomMessage.NotifyRoomAdd', { m_charData: brief, isObserver: 1 }, session.account.accountOid);
      session.send('RoomMessage.EnterRoomOk', room.toEnterRoomOk(this.store));
      this.notifyFriendsOfStatus(session.account);
      return;
    }

    if (!room.isPve() && !this._checkReputationGate(session, room.type)) {
      return;
    }

    if (room.members.size >= room.maxPlayers) {
      session.sendBulletin('Số người trong room đã đầy, không thể vào', '#ff7b7b', 2);
      return;
    }

    let camp = room.pickJoinCamp();
    if (room.type === 12) {
      const check = this.isTerritoryCastleUnlocked(session.account, room.territorySlot || 8);
      if (!check.ok) {
        session.sendBulletin(
          check.reason === 'NO_GUILD'
            ? 'Bạn cần gia nhập Quân Đoàn để tham gia Lãnh Thổ Chiến.'
            : 'Thành này chưa mở khóa cho Quân Đoàn của bạn.',
          '#ff7b7b',
          2
        );
        return;
      }
      if (room.hostGuildId > 0) {
        camp = Number(check.guild.id) === Number(room.hostGuildId) ? 1 : 2;
      }
    }

    // All validations passed — now leave any previous room cleanly
    if (session.room && session.room !== room) {
      this.leaveRoom(session, true);
    }

    room.members.set(session.account.accountOid, {
      oid: session.account.accountOid,
      isBot: false,
      camp,
      ready: false,
      inBattle: false,
      session,
      account: session.account,
    });
    session.room = room;

    const joinerBrief = buildCharBrief(this.store, session.account, camp);
    room.broadcast('RoomMessage.NotifyRoomAdd', { m_charData: joinerBrief, isObserver: 0 }, session.account.accountOid);
    session.send('RoomMessage.EnterRoomOk', room.toEnterRoomOk(this.store));
    if (room.type === 5) {
      this.sendTeamMatchState(room, 6, session);
    }
    this.notifyFriendsOfStatus(session.account);
    console.log(`[ROOM] #${room.id} joined by ${session.account.name} (camp=${camp}, total=${room.members.size})`);
  }

  leaveRoom(session, notifySelf = true) {
    const room = session.room;
    if (!room) return;
    const selfId = session.account.accountOid;
    session.room = null;

    const wasHost = room.hostOid === selfId;
    room.members.delete(selfId);
    room.observers.delete(selfId);

    const opPayload = { m_roomOp: 1, m_nStartOid: selfId, m_nTarget: selfId };
    if (notifySelf && !session.ws.closed) {
      session.send('RoomMessage.NotifyRoomOp', opPayload);
    }
    room.broadcast('RoomMessage.NotifyRoomOp', opPayload);

    const humansLeft = room.getHumanMembers();
    if (!room.battle && humansLeft.length === 0 && room.observers.size === 0) {
      this.rooms.delete(room.id);
      console.log(`[ROOM] Destroyed empty room #${room.id}`);
    } else if (wasHost) {
      if (humansLeft.length > 0) {
        const nextHost = humansLeft[0];
        room.hostOid = nextHost.oid;
        nextHost.ready = true;
        room.broadcast('RoomMessage.NotifyRoomOp', {
          m_roomOp: 26,
          m_nStartOid: selfId,
          m_nTarget: nextHost.oid,
        });
        console.log(`[ROOM] #${room.id} transferred host to ${nextHost.account.name}`);
      } else if (room.observers.size > 0) {
        const nextOb = Array.from(room.observers.values()).find((ob) => ob.session && !ob.session.ws.closed);
        if (nextOb) {
          room.hostOid = nextOb.oid;
          room.broadcast('RoomMessage.NotifyRoomOp', {
            m_roomOp: 26,
            m_nStartOid: selfId,
            m_nTarget: nextOb.oid,
          });
          console.log(`[ROOM] #${room.id} transferred host to observer ${nextOb.account.name}`);
        } else {
          room.hostOid = 0;
        }
      } else {
        room.hostOid = 0;
      }
    }

    this.notifyFriendsOfStatus(session.account);
  }

  handleRoomOp(session, val) {
    const room = session.room;
    if (!room) return;
    const op = Number(val.m_roomOp);
    const target = Number(val.m_nTarget) || 0;
    const selfId = session.account.accountOid;
    const isHost = room.hostOid === selfId;

    switch (op) {
      case 1:
        this.leaveRoom(session, true);
        return;

      case 2:
      case 3: {
        if (room.battle || room.inPairMatch) return;
        const m = room.members.get(selfId);
        if (!m) return;
        m.ready = op === 2;
        room.broadcast('RoomMessage.NotifyRoomOp', {
          m_roomOp: op,
          m_nStartOid: selfId,
          m_nTarget: selfId,
        });
        return;
      }

      case 4: {
        if (room.battle || room.inPairMatch || room.isPve() || [2, 5, 9, 100].includes(room.type)) return;
        const m = room.members.get(selfId);
        if (!m) return;
        const targetCamp = 3 - m.camp;
        const maxPerCamp = Math.max(1, Math.ceil(room.maxPlayers / 2));
        if (room.countCamp(targetCamp) >= maxPerCamp) {
          session.sendBulletin(
            targetCamp === 2 ? 'Vị trí bên xanh đã đủ' : 'Vị trí bên đỏ đã đủ',
            '#ffd700',
            2
          );
          return;
        }
        m.camp = targetCamp;
        const wasReady = m.ready;
        if (selfId !== room.hostOid) {
          m.ready = false;
        }
        room.broadcast('RoomMessage.NotifyRoomOp', {
          m_roomOp: 4,
          m_nStartOid: selfId,
          m_nTarget: selfId,
        });
        if (wasReady && !m.ready) {
          room.broadcast('RoomMessage.NotifyRoomOp', {
            m_roomOp: 3,
            m_nStartOid: selfId,
            m_nTarget: selfId,
          });
        }
        return;
      }

      case 6: {
        if (room.battle && !room.battle.ended) {
          this.spectateBattle(session, room.battle.sceneId);
        } else if (target > 0 && this.battles.has(target)) {
          this.spectateBattle(session, target);
        }
        return;
      }

      case 9: {
        if (room.mode !== 20 || room.battle || room.inPairMatch) return;
        const m = room.members.get(selfId);
        if (!m) return;
        room.members.delete(selfId);
        room.observers.set(selfId, { oid: selfId, session, account: session.account });
        room.broadcast('RoomMessage.NotifyRoomOp', { m_roomOp: 9, m_nStartOid: selfId, m_nTarget: selfId });
        return;
      }

      case 10: {
        if (room.mode !== 20 || room.battle || room.inPairMatch || room.members.size >= room.maxPlayers) return;
        const ob = room.observers.get(selfId);
        if (!ob) return;
        room.observers.delete(selfId);
        const camp = room.pickJoinCamp();
        const becomeHost = !room.hostOid || (!room.members.has(room.hostOid) && !room.observers.has(room.hostOid));
        room.members.set(selfId, {
          oid: selfId,
          isBot: false,
          camp,
          ready: becomeHost,
          inBattle: false,
          session,
          account: session.account,
        });
        room.broadcast('RoomMessage.NotifyRoomOp', { m_roomOp: 10, m_nStartOid: selfId, m_nTarget: camp });
        if (becomeHost) {
          room.hostOid = selfId;
          room.broadcast('RoomMessage.NotifyRoomOp', { m_roomOp: 26, m_nStartOid: selfId, m_nTarget: selfId });
        }
        return;
      }

      case 20: {
        if (!isHost || !target || target === selfId || room.battle || room.inPairMatch) return;
        const victim = room.members.get(target);
        const victimOb = room.observers.get(target);
        if (!victim && !victimOb) return;
        room.broadcast('RoomMessage.NotifyRoomOp', {
          m_roomOp: 20,
          m_nStartOid: selfId,
          m_nTarget: target,
        });
        room.members.delete(target);
        room.observers.delete(target);
        if (victim && !victim.isBot && victim.session) {
          victim.session.room = null;
          this.notifyFriendsOfStatus(victim.account);
        } else if (victimOb && victimOb.session) {
          victimOb.session.room = null;
          this.notifyFriendsOfStatus(victimOb.account);
        }
        return;
      }

      case 21:
      case 22: {
        if (!isHost || room.battle || room.inPairMatch) return;
        const cap = room.isPve() ? 4 : 10;
        const nextMax =
          op === 21
            ? Math.max(2, Math.max(room.members.size, room.maxPlayers - 2))
            : Math.min(cap, room.maxPlayers + 2);
        room.maxPlayers = nextMax;
        room.broadcast('RoomMessage.NotifyRoomOp', {
          m_roomOp: op,
          m_nStartOid: selfId,
          m_nTarget: nextMax,
        });
        return;
      }

      case 23: {
        if (!isHost || room.battle || room.inPairMatch) return;
        room.password = Math.max(0, Number(target) || 0);
        room.broadcast('RoomMessage.NotifyRoomOp', {
          m_roomOp: 101,
          m_nStartOid: selfId,
          m_nTarget: room.password,
        });
        return;
      }

      case 26: {
        if (!isHost || !target || target === selfId || room.battle || room.inPairMatch) return;
        const targetMem = room.members.get(target);
        if (!targetMem || targetMem.isBot) return;
        room.hostOid = target;
        targetMem.ready = true;
        room.broadcast('RoomMessage.NotifyRoomOp', {
          m_roomOp: 26,
          m_nStartOid: selfId,
          m_nTarget: target,
        });
        return;
      }

      case 24:
        if (!isHost) {
          session.sendBulletin('Chỉ chủ phòng mới có thể bắt đầu trận.', '#ffd700', 2);
          return;
        }
        this.startRoomBattle(room, session);
        return;

      default:
        // Ignore unknown/unauthenticated roomOp values instead of blindly broadcasting them
        return;
    }
  }

  handleSetMap(session, val) {
    const room = session.room;
    if (!room || room.hostOid !== session.account.accountOid || room.battle || room.inPairMatch) return;
    let mapId = Number(val.m_nMapId) || 0;
    if (mapId === 0) {
      mapId = CLASSIC_MAPS[Math.floor(Math.random() * CLASSIC_MAPS.length)];
    } else {
      mapId = this.validateMapId(mapId, room.isPve());
    }
    room.mapId = mapId;
    room.broadcast('RoomMessage.NotifyRoomMap', { m_nMapId: mapId });
  }

  startRoomBattle(room, hostSession) {
    if (room.battle || room.inPairMatch) {
      hostSession.sendBulletin('Trận đấu đang diễn ra.', '#ffd700', 2);
      return;
    }

    // Prune any disconnected/ghost human members before checking ready state
    for (const [mOid, m] of Array.from(room.members.entries())) {
      if (!m.isBot && (!m.session || m.session.ws.closed || m.session.ws._closing)) {
        room.members.delete(mOid);
        room.broadcast('RoomMessage.NotifyRoomOp', { m_roomOp: 1, m_nStartOid: mOid, m_nTarget: mOid });
      }
    }
    for (const [obOid, ob] of Array.from(room.observers.entries())) {
      if (!ob.session || ob.session.ws.closed || ob.session.ws._closing) {
        room.observers.delete(obOid);
      }
    }

    for (const m of room.members.values()) {
      if (!m.isBot && m.oid !== room.hostOid && !m.ready) {
        hostSession.sendBulletin('Tất cả người chơi sẵn sàng mới bắt đầu được', '#ffd700', 2);
        return;
      }
    }

    if (room.isPve()) {
      const foundCity = this.store.findCityByMapId(room.mapId);
      if (foundCity) {
        const needThew = this._getPveMapThewCost(room.mapId, foundCity.hard);
        const humans = room.getHumanMembers();
        for (const hm of humans) {
          const st = (hm.account.pveCities && hm.account.pveCities[String(foundCity.city.id)]) || {};
          if (foundCity.hard && Number(st.diffPass || 0) >= 3) {
            hostSession.sendBulletin(`${hm.account.name} đã hết 3 lượt Anh Hùng hôm nay.`, '#ff7b7b', 2);
            return;
          }
          if (Number(hm.account.thew || 0) < needThew) {
            hostSession.sendBulletin(`${hm.account.name} không đủ Thể Lực (cần ${needThew}).`, '#ff7b7b', 2);
            return;
          }
        }
        for (const hm of humans) {
          hm.account.thew = Math.max(0, Number(hm.account.thew || 0) - needThew);
          hm.session._sendThew();
        }
        this.store.scheduleSave();
      }
    } else {
      const c1 = room.countCamp(1);
      const c2 = room.countCamp(2);
      if (room.type === 100 || room.mapId === 80 || room.mapId === 81) {
        const targetFfa = Math.min(room.maxPlayers, Math.max(4, room.members.size));
        while (room.members.size < targetFfa) {
          if (!room.addBot(this.store, 1, { autoAdded: true })) break;
        }
      } else if (c1 === 0 && c2 === 0) {
        const perCamp = Math.min(2, Math.max(1, Math.floor(room.maxPlayers / 2)));
        for (let i = 0; i < perCamp; i++) room.addBot(this.store, 1, { autoAdded: true });
        for (let i = 0; i < perCamp; i++) room.addBot(this.store, 2, { autoAdded: true });
      } else if (c1 === 0 || c2 === 0) {
        const emptyCamp = c1 === 0 ? 1 : 2;
        const otherCount = Math.max(c1, c2);
        const toAdd = Math.min(Math.max(2, otherCount), Math.max(1, room.maxPlayers - room.members.size));
        for (let i = 0; i < toAdd; i++) {
          room.addBot(this.store, emptyCamp, { autoAdded: true });
        }
      }
    }

    const battleEngineMod = this.getBattleEngine();
    if (!battleEngineMod || !battleEngineMod.BattleSession) {
      hostSession.sendBulletin('Battle engine chưa sẵn sàng!', '#ff6b6b', 2);
      console.error('[BATTLE] server/battle_engine.js not loaded!');
      return;
    }

    const sceneId = this.nextSceneId++;
    const players = [];
    for (const m of room.members.values()) {
      if (m.isBot) {
        players.push({
          accountOid: m.oid,
          charUuid: `bot-${m.oid}`,
          name: m.botData.name,
          camp: m.camp,
          isBot: true,
          session: null,
          account: null,
          tank: {
            m_tpltId: m.botData.tankId,
            m_level: 5,
            m_stthLevel: 5,
            m_externalId: m.botData.externalId,
            m_haloId: 0,
            m_skinFrameType: 0,
            m_comSkillId: 0,
            m_proficiencyVal: 500,
          },
          brief: buildBotBrief(this.store, m.oid, m.botData.name, m.camp, m.botData.tankId),
        });
      } else {
        const activeTank = this.store.getActiveTank(m.account);
        players.push({
          accountOid: m.account.accountOid,
          charUuid: m.account.charUuid,
          name: m.account.name,
          camp: m.camp,
          isBot: false,
          session: m.session,
          account: m.account,
          tank: activeTank,
          progression: this.store.buildPlayerProgression(m.account, activeTank),
          brief: buildCharBrief(this.store, m.account, m.camp),
        });
      }
    }

    const observers = [];
    for (const ob of room.observers.values()) {
      observers.push({
        accountOid: ob.oid,
        charUuid: ob.account.charUuid,
        name: ob.account.name,
        session: ob.session,
        brief: buildCharBrief(this.store, ob.account, 0),
      });
    }

    const battle = new battleEngineMod.BattleSession({
      sceneId,
      roomId: room.id,
      hostOid: room.hostOid,
      mapId: room.mapId,
      roomType: room.type,
      mode: room.mode,
      name: room.name,
      territorySlot: room.territorySlot || 0,
      players,
      observers,
      config: { maxPlayers: room.maxPlayers, territorySlot: room.territorySlot || 0 },
      onBuyLife: (accountOid, payType, customCost) => this.handleBattleBuyLife(accountOid, payType, customCost),
      onBattleEnd: (summary) =>
        this._onBattleEnd(room, battle, { ...summary, territorySlot: summary.territorySlot || room.territorySlot || 0 }),
      onPlayerExit: (accountOid, exitType) => this._onPlayerExitBattle(room, battle, accountOid, exitType),
      onEmpty: () => this._onBattleEmpty(room, battle),
    });

    room.battle = battle;
    this.battles.set(sceneId, battle);

    const startPacket = battle.getStartGamePacket(0);
    const profVec = players.map((p) => ({
      m_charId: p.accountOid,
      m_proficiencyVal: (p.tank && p.tank.m_proficiencyVal) || 0,
    }));

    const roomHumanSessions = [];
    for (const m of room.members.values()) {
      if (!m.isBot && m.session && !m.session.ws.closed) {
        m.inBattle = true;
        m.session.battle = battle;
        m.session.send('RoomMessage.NotifyStartGame', startPacket);
        m.session.send('SceneMessage.NotifyBattleTankProficiencyValMessage', { infoVec: profVec });
        roomHumanSessions.push(m.session);
        this.notifyFriendsOfStatus(m.account);
      }
    }
    this.sendTankRankBadges(roomHumanSessions, players);
    for (const ob of room.observers.values()) {
      if (ob.session && !ob.session.ws.closed) {
        ob.session.battle = battle;
        ob.session.send('RoomMessage.NotifyStartGame', battle.getStartGamePacket(2));
      }
    }

    if (typeof battle.broadcastLoadedBots === 'function') {
      battle.broadcastLoadedBots();
    }

    console.log(
      `[BATTLE] Started scene=${sceneId} room=#${room.id} map=${room.mapId} players=${players.length} (${room.getHumanMembers().length} humans)`
    );
  }

  spectateBattle(session, sceneId) {
    this._clearEndedBattle(session);
    if (session.battle && !session.battle.ended) {
      session.sendBulletin('Bạn đang trong trận đấu, không thể xem trận khác.', '#ffd700', 2);
      return;
    }
    const oid = session.account.accountOid;
    if (this.sessionPairScene.has(oid)) {
      session.sendBulletin('Đang ghép trận, không thể xem trận.', '#ffd700', 2);
      return;
    }
    const battle = this.battles.get(Number(sceneId));
    if (!battle || battle.ended) {
      session.sendBulletin('Trận đấu đã kết thúc.', '#ffd700', 2);
      return;
    }
    if (typeof battle.addObserver !== 'function') {
      session.sendBulletin('Không thể xem trận này.', '#ffd700', 2);
      return;
    }
    // Cancel any waiting matchmaking queue & leave unrelated room before spectating
    this.cancelMatchmaking(session, true);
    if (session.room && session.room.battle !== battle) {
      this.leaveRoom(session, true);
    }
    session.battle = battle;
    battle.addObserver(oid, session, session.account.name);
    if (battle.tanks && battle.tanks.size > 0) {
      const tankPlayers = Array.from(battle.tanks.values()).map((t) => ({
        accountOid: t.accountOid,
        isBot: Boolean(t.isBot),
        tank: t.tankInst || { m_tpltId: t.tankId, m_proficiencyVal: 0 },
      }));
      session.send('SceneMessage.NotifyBattleTankProficiencyValMessage', {
        infoVec: tankPlayers.map((p) => ({
          m_charId: p.accountOid,
          m_proficiencyVal: Number((p.tank && p.tank.m_proficiencyVal) || 0),
        })),
      });
      this.sendTankRankBadges([session], tankPlayers);
    }
    this.notifyFriendsOfStatus(session.account);
  }

  _normalizeRoomList(roomOrRooms) {
    if (!roomOrRooms) return [];
    return Array.isArray(roomOrRooms) ? roomOrRooms.filter(Boolean) : [roomOrRooms];
  }

  _resetRoomAfterBattle(room, battle) {
    if (!room || (battle && room.battle && room.battle !== battle)) return;
    room.battle = null;
    room.inPairMatch = false;

    // Prune closed observers
    for (const [obOid, ob] of Array.from(room.observers.entries())) {
      if (!ob.session || ob.session.ws.closed || ob.session.ws._closing) {
        room.observers.delete(obOid);
      }
    }

    const oldHostOid = room.hostOid;
    let hostRemoved = false;

    for (const [mOid, m] of Array.from(room.members.entries())) {
      if (m.isBot && m.autoAdded) {
        room.members.delete(mOid);
        room.broadcast('RoomMessage.NotifyRoomOp', {
          m_roomOp: 20,
          m_nStartOid: oldHostOid,
          m_nTarget: mOid,
        });
      } else if (!m.isBot && (!m.session || m.session.ws.closed || m.session.ws._closing)) {
        room.members.delete(mOid);
        if (room.hostOid === mOid) hostRemoved = true;
        room.broadcast('RoomMessage.NotifyRoomOp', {
          m_roomOp: 1,
          m_nStartOid: mOid,
          m_nTarget: mOid,
        });
      }
    }

    const liveHumans = room.getHumanMembers().filter((m) => m.session && !m.session.ws.closed && !m.session.ws._closing);
    const liveObservers = Array.from(room.observers.values()).filter((ob) => ob.session && !ob.session.ws.closed && !ob.session.ws._closing);

    if (liveHumans.length === 0 && liveObservers.length === 0) {
      this.rooms.delete(room.id);
      return;
    }

    // Migrate host cleanly if previous host dropped or left
    const hostStillPresent =
      !hostRemoved &&
      room.hostOid > 0 &&
      (liveHumans.some((m) => m.oid === room.hostOid) || liveObservers.some((ob) => ob.oid === room.hostOid));
    if (!hostStillPresent) {
      const nextHost = liveHumans[0] || liveObservers[0] || null;
      room.hostOid = nextHost ? nextHost.oid : 0;
      if (room.hostOid > 0) {
        room.broadcast('RoomMessage.NotifyRoomOp', {
          m_roomOp: 26,
          m_nStartOid: oldHostOid,
          m_nTarget: room.hostOid,
        });
      }
    }

    // Reset inBattle & ready state for all surviving members on the server.
    // NOTE: Do NOT broadcast m_roomOp=103 here! Godot game_client.gd:3471 treats 103 as
    // "player left the post-battle Result screen and returned to Room" and immediately closes
    // pvp_result / pve_result / happy_result! Instead, m_roomOp=103 is sent when each player
    // actually exits the Result screen via RequestExitBattleEnd (m_type=2).
    for (const m of room.members.values()) {
      m.inBattle = false;
      if (m.isBot) {
        m.ready = true;
      } else {
        m.ready = m.oid === room.hostOid;
      }
    }
  }

  _onBattleEmpty(roomOrRooms, battle) {
    if (!battle) return;
    for (const [dOid, rec] of Array.from(this.disconnectedBattleByOid.entries())) {
      if (rec.battle === battle) this.disconnectedBattleByOid.delete(dOid);
    }
    for (const s of this.sessionsByOid.values()) {
      if (s && s.battle === battle) {
        s.battle = null;
        if (s.account) this.notifyFriendsOfStatus(s.account);
      }
    }
    for (const r of this._normalizeRoomList(roomOrRooms)) {
      this._resetRoomAfterBattle(r, battle);
    }
    this.battles.delete(battle.sceneId);
  }

  _onBattleEnd(room, battle, summary) {
    const updates = this.store.recordBattleResult(summary);
    const gd = this.getGameData();
    const isPve = [3, 4, 8].includes(Number(summary && summary.roomType));
    for (const u of updates) {
      const sess = this.getOnlineSession(u.account.accountOid);
      if (!sess) continue;

      // Grant PVE / Cosmic / Guild Boss drop items (prefer exact rolled drops from BattleSession 1708 m_itemVec)
      const settleItems = [];
      const summaryPlayer =
        summary && Array.isArray(summary.players)
          ? summary.players.find((p) => Number(p.accountOid) === Number(u.account.accountOid))
          : null;
      const isDropMode = isPve || Number(summary && summary.roomType) === 14;
      if (u.won && summaryPlayer && Array.isArray(summaryPlayer.drops) && summaryPlayer.drops.length > 0) {
        for (const d of summaryPlayer.drops) {
          const tid = Number(d.itemId || d.id || 0);
          const cnt = Math.max(1, Number(d.count || 1));
          if (tid > 0) {
            const cont = this.store.resolveItemContainer(tid, 2);
            const inst = this.store.addItem(u.account, cont, tid, cnt);
            sess.send('ItemMessage.UpdateItemInstance', { m_contType: cont, m_item: inst });
            settleItems.push({ m_itemId: tid, m_count: cnt });
          }
        }
      } else if (isDropMode && u.won && gd && typeof gd.getMapDrops === 'function' && typeof gd.rollDrop === 'function') {
        const dropEntries = gd.getMapDrops(summary.mapId) || [];
        const seenDropIds = new Set();
        for (const entry of dropEntries.slice(0, 4)) {
          const dropId = Number((entry && (entry.dropId || entry.id)) || entry) || 0;
          if (dropId <= 0) continue;
          let rolled = gd.rollDrop(dropId) || [];
          if (rolled.length === 0 && typeof gd.getItem === 'function' && gd.getItem(dropId)) {
            rolled = [{ itemId: dropId, count: 1 }];
          }
          for (const d of rolled) {
            const tid = Number(d.itemId || d.id || 0);
            const cnt = Math.max(1, Number(d.count || 1));
            if (tid > 0 && !seenDropIds.has(tid)) {
              seenDropIds.add(tid);
              const cont = this.store.resolveItemContainer(tid, 2);
              const inst = this.store.addItem(u.account, cont, tid, cnt);
              sess.send('ItemMessage.UpdateItemInstance', { m_contType: cont, m_item: inst });
              settleItems.push({ m_itemId: tid, m_count: cnt });
            }
          }
        }
      }

      // Bonfire PvP/Ranked win drops per bonfire_data.gd:80 (3205526 Mảnh Củi up to 100/day + 2600116 Pure Fire)
      if (u.won && !isDropMode) {
        if (!u.account.limits || typeof u.account.limits !== 'object') u.account.limits = {};
        const bfDayKey = todayKey();
        if (u.account.bfWoodDay !== bfDayKey) {
          u.account.bfWoodDay = bfDayKey;
          u.account.limits['99040'] = 0;
        }
        const dailyWood = Math.max(0, Number(u.account.limits['99040'] || 0));
        const woodGrant = Math.min(10, Math.max(0, 100 - dailyWood));
        if (woodGrant > 0) {
          u.account.limits['99040'] = dailyWood + woodGrant;
          const wCont = this.store.resolveItemContainer(3205526, 3);
          const wInst = this.store.addItem(u.account, wCont, 3205526, woodGrant);
          sess.send('ItemMessage.UpdateItemInstance', { m_contType: wCont, m_item: wInst });
          settleItems.push({ m_itemId: 3205526, m_count: woodGrant });
        }
        const pfCont = this.store.resolveItemContainer(2600116, 3);
        const pfInst = this.store.addItem(u.account, pfCont, 2600116, 3);
        sess.send('ItemMessage.UpdateItemInstance', { m_contType: pfCont, m_item: pfInst });
        settleItems.push({ m_itemId: 2600116, m_count: 3 });
        this.store.scheduleSave();
      }

      sess.send('CurrencyMessage.CharCurrencyAction', {
        m_flow: 1,
        m_reason: 2,
        m_currency: u.account.currency,
      });
      sess.send('CharMessage.NotifyCharExp', {
        m_nExp: u.account.exp,
        m_iAddExp: u.expGain,
        m_type: 1,
      });
      if (u.milExpGain > 0) {
        sess.send('CharMessage.NotifyCharExp', {
          m_nExp: u.account.milExp,
          m_iAddExp: u.milExpGain,
          m_type: 2,
        });
      }
      if (u.leveledUp) {
        sess.send('CharMessage.NotifyAddLevel', {
          m_nChar: u.account.accountOid,
          m_nLevel: u.account.level,
          m_type: 1,
        });
      }
      if (u.milLeveledUp) {
        sess.send('CharMessage.NotifyAddLevel', {
          m_nChar: u.account.accountOid,
          m_nLevel: u.milLevel,
          m_type: 2,
        });
      }
      if (u.starChanged) {
        sess.send('CharMessage.NotifyUpdateCharData', {
          m_bType: 27,
          m_upUint: u.militaryStar,
          m_upStr: '',
        });
      }
      if (u.tankInst) {
        sess.send('TankMessage.UpdateTankInstance', {
          m_tankInst: u.tankInst,
          m_opType: 19,
        });
        sess.send('TankMessage.NotifyTankBattleValMessage', {
          m_valType: 0,
          m_tankId: u.tankInst.m_tpltId,
          m_battleVal: u.tankInst.m_proficiencyVal,
        });
      }
      const s = u.account.stats || {};
      const isRankedBattle = Number(summary && summary.roomType) === 9;
      sess.send('CharMessage.UpdateBattleTechno', {
        m_szUuid: u.account.charUuid,
        m_technoVec: [
          Number(s.totalMatches || 0),
          Number(s.wins || 0),
          Number(s.losses || 0),
          Number(s.escapes || 0),
          Number(s.kills || 0),
          Number(s.deaths || 0),
          Number(s.assists || 0),
          0,
          Number(s.elo || 1500),
          Number(s.elo || 1500),
          Number(s.eloSectionId || 11),
          Number(u.prevEloSectionId || s.preEloSectionId || s.eloSectionId || 11),
        ],
        m_enemyElo: 1500,
        m_battleResult: u.won ? 1 : 0,
        m_eloUpType: isRankedBattle ? 0 : 1,
      });
      sess.send('ItemMessage.NotifySettleAward', {
        m_opType: isPve ? 1 : 7,
        m_info: {
          m_cash: 0,
          m_gift: 0,
          m_golden: u.goldGain,
          m_glory: 10,
          m_settleItemVec: settleItems.length ? [{ m_nType: 0, m_itemVec: settleItems }] : [],
          m_tankVec: [],
          m_exp: u.expGain,
          m_fizz: u.won ? 20 : 10,
        },
        m_isShow: 1,
        m_nExtInfo: 0,
      });

      // Push updated daily drops (1309), PVE city progress (1304), & quest progress
      sess._sendStageProgress();
      if (u.leveledUp || (Array.isArray(u.updatedQuests) && u.updatedQuests.length > 0)) {
        sess._syncAndEmitMilestoneQuests(u.updatedQuests || []);
      }
      if (u.pveCityCleared) {
        const snap = this.store.getPveCitiesSnapshot(u.account).find((c) => c.m_cityId === u.pveCityCleared);
        if (snap) {
          sess.send('ChapterMessage.UpdateCityInfo', { m_infoVec: [snap] });
        }
      }
      if (u.cosmicClearedFloor > 0) {
        sess.sendBags();
        sess.sendBulletin(
          `Chúc mừng vượt Bí Cảnh Vũ Trụ No.${u.cosmicClearedFloor}! Nhận Chìa Khóa tầng tiếp theo & Chip siêu dẫn.`,
          '#66ff99',
          2
        );
      }
      if (u.warQuestUpdated && u.account.quests && u.account.quests['1200']) {
        const wq = u.account.quests['1200'];
        sess.send('QuestMessage.NotifyQuestInfo', {
          m_questInfo: {
            m_nId: 1200,
            m_nState: Number(wq.state || 3),
            m_nCheckCount: Number(wq.count || 1),
            m_nAcceptTime: Number(wq.acceptTime || nowSec()),
            m_nBeginTime: Number(wq.beginTime || nowSec() - 60),
            m_nEndTime: Number(wq.endTime || nowSec() + 86400 * 30),
            m_nChangeTime: 0,
          },
        });
      }
      sess._trackQuestProgress(u.won ? 'battle_win' : 'battle_play', 1);
      if (u.kills > 0) sess._trackQuestProgress('battle_kill', u.kills);
      if (u.achievementsChanged) sess._sendAchievements();
      if (Array.isArray(u.honorsAdded) && u.honorsAdded.length > 0) {
        sess.send('CharMessage.NotifyHonorList', { m_honorList: u.honorsAdded, m_nOpType: 2 });
      }
      if (u.graduated) {
        sess.sendMailSummary();
        sess._sendMasterPrenticeBootstrap();
      }
    }
    const conquered = updates.find((u) => u.territoryConquered);
    if (conquered && conquered.territoryConquered) {
      const tc = conquered.territoryConquered;
      this.broadcastAnnouncement(
        `[Lãnh Thổ Chiến] Quân Đoàn "${tc.guildName}" đã công chiếm thành công ${tc.castleName} (Lãnh Thổ #${tc.slot})!`,
        '#ffd700',
        7
      );
    }
    // Clear reconnect entries & detached room members for this finished battle
    for (const [dOid, rec] of Array.from(this.disconnectedBattleByOid.entries())) {
      if (rec.battle === battle) this.disconnectedBattleByOid.delete(dOid);
    }
    // Release session.battle unconditionally for every participant so room chat, invites,
    // and friend status never stay stuck in-battle after a room or solo match ends.
    const endedRoomType = Number((battle && battle.roomType) || (summary && summary.roomType) || 1);
    for (const s of this.sessionsByOid.values()) {
      if (s && s.battle === battle) {
        s.lastBattleRoomType = endedRoomType;
        s.battle = null;
        if (endedRoomType === 7 && s.account) {
          this.wbEnterCooldown.set(s.account.accountOid, nowSec() + 15);
          this.sendWorldBossSnapshot(s);
        }
        if (s.account) this.notifyFriendsOfStatus(s.account);
      }
    }
    for (const r of this._normalizeRoomList(room)) {
      this._resetRoomAfterBattle(r, battle);
    }
    this.battles.delete(battle.sceneId);
  }

  _onPlayerExitBattle(roomOrRooms, battle, accountOid, exitType) {
    const sess = this.getOnlineSession(accountOid);
    const bType = Number((battle && battle.roomType) || 1);
    if (bType === 7) {
      this.wbEnterCooldown.set(Number(accountOid), nowSec() + 15);
    }
    if (sess && sess.battle === battle) {
      sess.lastBattleRoomType = bType;
      sess.battle = null;
    }
    const rooms = this._normalizeRoomList(roomOrRooms);
    const room =
      rooms.find((r) => r.members.has(accountOid) || r.observers.has(accountOid)) ||
      (sess && sess.room && sess.room.battle === battle ? sess.room : null);
    const et = Number(exitType);
    if (room && room.members.has(accountOid)) {
      const m = room.members.get(accountOid);
      m.inBattle = false;
      m.ready = accountOid === room.hostOid;
      room.broadcast('RoomMessage.NotifyRoomOp', {
        m_roomOp: 103,
        m_nStartOid: accountOid,
        m_nTarget: accountOid,
      });
      if ((et === 0 || et === 3 || et === 1) && sess) {
        this.leaveRoom(sess, et === 3);
      } else if (m.ready) {
        room.broadcast('RoomMessage.NotifyRoomOp', {
          m_roomOp: 2,
          m_nStartOid: accountOid,
          m_nTarget: accountOid,
        });
      }
    } else if (room && room.observers.has(accountOid)) {
      if ((et === 0 || et === 3 || et === 1) && sess) {
        this.leaveRoom(sess, et === 3);
      }
    }
    if (sess && sess.account) {
      if (bType === 7) this.sendWorldBossSnapshot(sess);
      this.notifyFriendsOfStatus(sess.account);
    }
  }

  // ---- Hall Display & Player Lists ----
  _matchesHallType(reqType, candidateType) {
    const t = Number(candidateType) || 1;
    const isPveHall = [3, 4, 8].includes(reqType);
    if (isPveHall) return [3, 4, 8].includes(t);
    if (reqType === 5) return t === 5;
    if (reqType === 9) return t === 9;
    if (reqType === 12) return t === 12;
    if ([11, 13, 100].includes(reqType)) return t === reqType;
    return ![3, 4, 8, 5, 7, 9, 12, 14].includes(t);
  }

  sendHallList(session, bType = 2, site = 0) {
    const reqType = Number(bType) || 2;
    const roomList = [];
    for (const room of this.rooms.values()) {
      // Do not duplicate active battles in both m_roomList and m_sceneList; hide rooms mid-draft
      if (room.battle || room.inPairMatch) continue;
      if (this._matchesHallType(reqType, room.type)) {
        roomList.push(room.toRoomInfo());
      }
    }

    const sceneList = [];
    for (const battle of this.battles.values()) {
      if (battle.ended) continue;
      const snap = typeof battle.getSnapshot === 'function' ? battle.getSnapshot() : null;
      if (!snap) continue;
      if (!this._matchesHallType(reqType, snap.roomType || 1)) continue;
      sceneList.push({
        m_nSceneId: snap.sceneId,
        m_nNum: snap.playerCount || 0,
        m_nAllNum: snap.maxPlayers || 10,
        m_mapId: snap.mapId || 4,
        m_inBattle: snap.started ? 1 : 0,
        m_roomType: snap.roomType || 1,
        m_isLookerMax: 0,
        m_startTime: Math.floor((snap.startTimeMs || Date.now()) / 1000),
        m_szName: snap.name || `Trận #${snap.sceneId}`,
      });
    }

    session.send('RoomMessage.NotifyHallDisplayList', {
      m_roomList: roomList,
      m_sceneList: sceneList,
      m_iSite: Number(site) || 0,
      m_bType: Number(bType) || 2,
    });
  }

  sendPlayerList(session, listType = 3, maxCount = 0) {
    const reqListType = Number.isFinite(Number(listType)) ? Number(listType) : 3;
    const list = [];
    const selfAcc = session.account;
    const selfOid = selfAcc.accountOid;
    const friendSet = new Set(selfAcc.friends || []);
    const selfGuild = reqListType === 3 ? this.store.getMemberGuild(selfOid) : null;
    const selfGuildMemberOids = selfGuild ? new Set(selfGuild.guild.members.map((m) => Number(m.oid))) : null;
    const isInviteList = reqListType === 0 || reqListType === 2 || reqListType === 3;

    if (reqListType === 5) {
      // Recent players from battle history (excluding self & blacklisted accounts)
      const recent = Array.isArray(selfAcc.recentPlayers) ? selfAcc.recentPlayers : [];
      for (const rec of recent) {
        if (!rec) continue;
        const rAcc = this.store.getAccountById(rec.oid) || (rec.uuid ? this.store.getAccountByUuid(rec.uuid) : null);
        if (!rAcc || rAcc.accountOid === selfOid) continue;
        if (isBlacklistedBy(selfAcc, rAcc) || isBlacklistedBy(rAcc, selfAcc)) continue;
        list.push(buildCharBrief(this.store, rAcc, 1).charData);
      }
    } else if (reqListType === 3 && !selfGuildMemberOids) {
      // Caller is not in a guild -> Guild tab must be empty (never list unrelated online strangers)
    } else {
      for (const other of this.sessionsByOid.values()) {
        if (!other.account || other.ws.closed || other.ws._closing) continue;
        const oAcc = other.account;
        if (oAcc.accountOid === selfOid) continue;
        if (isBlacklistedBy(selfAcc, oAcc) || isBlacklistedBy(oAcc, selfAcc)) continue;
        if (reqListType === 2 && !friendSet.has(oAcc.charUuid)) continue;
        if (reqListType === 3 && !selfGuildMemberOids.has(Number(oAcc.accountOid))) continue;
        if (reqListType === 11 && friendSet.has(oAcc.charUuid)) continue;
        if (isInviteList) {
          if (other.battle && !other.battle.ended) continue;
          if (session.room && other.room && other.room.id === session.room.id) continue;
        }
        list.push(buildCharBrief(this.store, oAcc, 1).charData);
        if (reqListType === 11 && maxCount > 0 && list.length >= maxCount) break;
      }
    }

    session.send('RoomMessage.NotifyPlayerList', {
      m_listType: reqListType,
      m_pageNumber: 0,
      m_playerList: list,
    });
  }

  // ---- Global Host / Friend Slash Commands (Lobby / Room / Battle) ----
  handleGlobalSlashCommand(session, rawText) {
    const acc = session.account;
    if (!acc) return false;
    const trimmed = String(rawText || '').trim();
    if (!trimmed.startsWith('/')) return false;
    const parts = trimmed.split(/\s+/);
    const cmd = parts[0].toLowerCase();

    if (cmd === '/help') {
      session.sendBulletin(
        'Lệnh nhanh: /unlockall (mở 96 Tank), /rich (+1M tiền), /tank <id>, /skin <extId>, /level <1-40>, /announce <tin> | Phòng: /addbot [n], /bot <n>, /clearbots, /map <id> | Trận: /heal, /god, /killbot, /end',
        '#66ff99',
        1
      );
      return true;
    }

    if (cmd === '/unlockall') {
      const res = this.store.unlockAllTanksAndGear(acc);
      session.send('TankMessage.NotifyTankList', {
        m_tankVec: acc.tanks,
        m_notifyType: 1,
        m_contType: 0,
      });
      session.sendBags();
      session._sendExpeditionState();
      session.sendBulletin(
        `Đã mở khóa toàn bộ ${res.totalTanks} Tank (+${res.addedTanks} mới), ${res.totalSkins || 0} Skin (+${res.addedSkins || 0} mới), ${res.totalHalos || 0} Vòng sáng (+${res.addedHalos || 0} mới) & Tinh Thể!`,
        '#66ff99',
        2
      );
      return true;
    }

    if (cmd === '/rich') {
      acc.currency.m_iCash = (Number(acc.currency.m_iCash) || 0) + 1000000;
      acc.currency.m_iGolden = (Number(acc.currency.m_iGolden) || 0) + 1000000;
      acc.currency.m_iSilver = (Number(acc.currency.m_iSilver) || 0) + 1000000;
      acc.currency.m_iHonor = (Number(acc.currency.m_iHonor) || 0) + 100000;
      acc.currency.m_icrystal = (Number(acc.currency.m_icrystal) || 0) + 100000;
      this.store.scheduleSave();
      session.sendCurrency();
      session.sendBulletin('Đã nhận +1.000.000 Xu/Bạc/Xu Khóa và +100.000 Vinh Dự/Tinh Thạch!', '#66ff99', 2);
      return true;
    }

    if (cmd === '/tank' && parts[1]) {
      const tankId = Number(parts[1]) || 0;
      const res = this.store.ensureTankOwned(acc, tankId, true);
      if (!res.ok) {
        session.sendBulletin(`Không tìm thấy Tank ID #${tankId}. Ví dụ: /tank 10000044`, '#ff9c9c', 2);
        return true;
      }
      if (res.created) {
        session.send('TankMessage.NotifyTankList', { m_tankVec: acc.tanks, m_notifyType: 1, m_contType: 0 });
      }
      session.send('TankMessage.UpdateTankInstance', { m_tankInst: res.tank, m_opType: 1 });
      session._broadcastRoomAppearance(res.tank);
      session._sendExpeditionState();
      session.sendBulletin(`Đã trang bị Tank #${tankId}!`, '#66ff99', 1);
      return true;
    }

    if (cmd === '/skin' && parts[1]) {
      const extId = Math.max(1, Math.min(999999, Math.trunc(Number(parts[1]) || 0)));
      const active = this.store.getActiveTank(acc);
      if (!active || extId <= 0) {
        session.sendBulletin('Không thể đổi skin lúc này.', '#ff9c9c', 2);
        return true;
      }
      active.m_externalId = extId;
      this.store.scheduleSave();
      session.send('TankMessage.UpdateTankInstance', { m_tankInst: active, m_opType: 19 });
      session._broadcastRoomAppearance(active);
      session.sendBulletin(`Đã đổi ngoại trang Tank sang external #${extId}!`, '#66ff99', 1);
      return true;
    }

    if (cmd === '/halo') {
      const active = this.store.getActiveTank(acc);
      if (!active || Number(active.m_contType || 0) !== 0) {
        session.sendBulletin('Chỉ có thể đổi vòng sáng cho Tank sở hữu vĩnh viễn.', '#ff9c9c', 2);
        return true;
      }
      if (!parts[1]) {
        session.sendBulletin(
          `Cú pháp: /halo <0 | ${SUPPORTED_HALO_IDS.join(' | ')}> (hiện tại: ${active.m_haloId || 0})`,
          '#ffd700',
          1
        );
        return true;
      }
      const reqHalo = Math.trunc(Number(parts[1]) || 0);
      const nextHalo = reqHalo === DEFAULT_MASTER_HALO_ID ? 0 : reqHalo;
      if (nextHalo !== 0 && !SUPPORTED_HALO_SET.has(nextHalo)) {
        session.sendBulletin(`Vòng sáng #${reqHalo} không hợp lệ. Hỗ trợ: 0 hoặc ${SUPPORTED_HALO_IDS.join(', ')}`, '#ff9c9c', 2);
        return true;
      }
      if (nextHalo > 0) {
        const added = this.store.addItem(acc, 9, nextHalo, 1, { lifeTime: 0, extFlag: 0 });
        session.send('ItemMessage.UpdateItemInstance', { m_contType: 9, m_item: added });
      }
      session._handleUseHalo({ m_sTankUUID: active.m_tankUuid, m_nHaloId: nextHalo });
      return true;
    }

    if (cmd === '/level' && parts[1]) {
      const lv = Math.max(1, Math.min(40, Math.trunc(Number(parts[1]) || 1)));
      acc.level = lv;
      this.store.scheduleSave();
      session.send('CharMessage.NotifyAddLevel', {
        m_nChar: acc.accountOid,
        m_nLevel: lv,
        m_type: 1,
      });
      session.sendBulletin(`Đã đặt cấp nhân vật thành Lv.${lv}!`, '#66ff99', 1);
      return true;
    }

    if (cmd === '/announce') {
      const msg = trimmed.slice('/announce'.length).trim();
      if (!msg) {
        session.sendBulletin('Cú pháp: /announce <nội dung thông báo>', '#ffd700', 1);
        return true;
      }
      this.broadcastAnnouncement(`[${acc.name}] ${msg}`, '#ffd700', 7);
      return true;
    }

    return false;
  }

  // ---- Chat Routing & Room Commands ----
  handleChat(session, val) {
    const acc = session.account;
    const c = val.m_contents || {};
    const channel = Number(c.channel) || 2;
    const rawText = String(c.content || '').trim().slice(0, 400);
    if (!rawText) return;
    const gd = this.getGameData();
    const text =
      !rawText.startsWith('/') && gd && typeof gd.filterChatText === 'function'
        ? gd.filterChatText(rawText)
        : rawText;

    // 0. Enforce active GM chat ban before routing any non-GM chat
    const chatBanUntil = Math.max(0, Number(acc.chatBanUntil || 0));
    if (chatBanUntil > nowSec() && Number(acc.gmLevel || 0) <= 0 && text.toLowerCase() !== '/help') {
      const leftMin = Math.max(1, Math.ceil((chatBanUntil - nowSec()) / 60));
      session.sendBulletin(`Bạn đang bị cấm chat (còn khoảng ${leftMin} phút).`, '#ff7b7b', 2);
      return;
    }

    // 0. Global Host / Friend Convenience Slash Commands (works in Lobby, Room & Battle!)
    if (text.startsWith('/')) {
      const handledGlobal = this.handleGlobalSlashCommand(session, text);
      if (handledGlobal) return;
    }

    // 1. Battle chat & battle slash commands
    if (session.battle && channel !== 1) {
      if (typeof session.battle.handlePacket === 'function') {
        const handled = session.battle.handlePacket(acc.accountOid, {
          type: 450,
          shortName: 'ChatMessage.ChatMessage',
          value: val,
        });
        if (handled) return;
      }
    }

    // 2. Room slash commands (/addbot, /clearbots, /bot <n>, /map <id>) — host only
    if (session.room && !session.battle && text.startsWith('/')) {
      const parts = text.split(/\s+/);
      const cmd = parts[0].toLowerCase();
      const room = session.room;
      if (['/addbot', '/clearbots', '/bot', '/map'].includes(cmd)) {
        if (room.hostOid !== acc.accountOid) {
          session.sendBulletin('Chỉ chủ phòng mới có quyền dùng lệnh này.', '#ff7b7b', 2);
          return;
        }
      }
      if (cmd === '/addbot') {
        const count = Math.max(1, Math.min(8, Number(parts[1]) || 1));
        let added = 0;
        for (let i = 0; i < count; i++) {
          if (room.addBot(this.store)) added++;
        }
        room.broadcastBulletin(`Đã thêm ${added} AI Bot vào phòng.`, '#66ff99', 1);
        return;
      }
      if (cmd === '/clearbots') {
        const removed = room.clearBots();
        room.broadcastBulletin(`Đã xóa ${removed} AI Bot khỏi phòng.`, '#ffd700', 1);
        return;
      }
      if (cmd === '/bot') {
        const want = Math.max(0, Math.min(9, Number(parts[1]) || 0));
        room.clearBots();
        let added = 0;
        for (let i = 0; i < want; i++) {
          if (room.addBot(this.store)) added++;
        }
        room.broadcastBulletin(`Đã đặt số lượng AI Bot trong phòng thành ${added}.`, '#66ff99', 1);
        return;
      }
      if (cmd === '/map' && parts[1]) {
        const mapId = this.validateMapId(Number(parts[1]), room.isPve());
        room.mapId = mapId;
        room.broadcast('RoomMessage.NotifyRoomMap', { m_nMapId: mapId });
        room.broadcastBulletin(`Đã đổi sang bản đồ #${mapId}.`, '#66ff99', 1);
        return;
      }
    }

    const nowMs = Date.now();
    const senderVipLvl = typeof this.store.computeVipLevel === 'function' ? this.store.computeVipLevel(acc.vipPoints) : 0;
    const senderGmLv = Math.max(0, Number(acc.gmLevel || 0));
    const out = {
      m_contents: {
        channel,
        senderVipLvl,
        senderGmLv,
        receiverVipLvl: 0,
        senderOid: acc.accountOid,
        senderUuid: acc.charUuid,
        sender: acc.name,
        senderGid: acc.accountOid,
        receiverOid: Number(c.receiverOid) || 0,
        receiverUuid: String(c.receiverUuid || ''),
        receiver: String(c.receiver || ''),
        content: text,
        paramVec: String(c.paramVec || ''),
      },
      m_recvClientTime: msToU64Words(nowMs),
      m_recvChatTime: msToU64Words(nowMs),
    };

    // Private whisper (channel 1) — self-PM guard, bidirectional blacklist check & persisted with paramVec
    if (channel === 1) {
      const targetAcc =
        (out.m_contents.receiverOid ? this.store.getAccountById(out.m_contents.receiverOid) : null) ||
        this.store.getAccountByName(out.m_contents.receiver);
      if (!targetAcc) {
        session.sendBulletin(`Không tìm thấy người chơi "${out.m_contents.receiver}".`, '#ff9c9c', 1);
        return;
      }
      if (targetAcc.accountOid === acc.accountOid) {
        session.sendBulletin('Không thể tự nhắn tin riêng cho chính mình.', '#ffd700', 1);
        return;
      }
      if (isBlacklistedBy(targetAcc, acc)) {
        session.sendBulletin('Người chơi này đã chặn tin nhắn từ bạn.', '#ff7b7b', 1);
        return;
      }
      if (isBlacklistedBy(acc, targetAcc)) {
        session.sendBulletin('Người chơi này đang nằm trong sổ đen của bạn.', '#ffd700', 1);
        return;
      }
      this.store.addPrivateMessage(acc.accountOid, targetAcc.accountOid, text, out.m_contents.paramVec);
      out.m_contents.receiverOid = targetAcc.accountOid;
      out.m_contents.receiverUuid = targetAcc.charUuid;
      out.m_contents.receiver = targetAcc.name;
      out.m_contents.receiverVipLvl =
        typeof this.store.computeVipLevel === 'function' ? this.store.computeVipLevel(targetAcc.vipPoints) : 0;
      session.send('ChatMessage.ChatMessage', out);
      const targetSess = this.getOnlineSession(targetAcc.accountOid);
      if (targetSess && targetSess !== session) {
        targetSess.send('ChatMessage.ChatMessage', out);
      } else if (!targetSess) {
        session.sendBulletin(`${targetAcc.name} đang ngoại tuyến — tin nhắn đã được lưu lại.`, '#ffd700', 1);
      }
      return;
    }

    // Guild chat (channel 1024) & Guild Team chat (channel 4)
    if (channel === 1024 || channel === 4) {
      const mg = this.store.getMemberGuild(acc.accountOid);
      if (!mg) {
        session.sendBulletin('Bạn chưa tham gia Quân Đoàn.', '#ffd700', 1);
        return;
      }
      for (const m of mg.guild.members) {
        if (channel === 4 && m.teamId !== mg.member.teamId) continue;
        const gs = this.getOnlineSession(m.oid);
        if (gs && (m.oid === acc.accountOid || !isBlacklistedBy(gs.account, acc))) {
          gs.send('ChatMessage.ChatMessage', out);
        }
      }
      return;
    }

    // Pair-match / Draft lobby / Room chat (8, 16, 32, 64) — STRICTLY isolated (never leak to global World chat!)
    if (channel === 8 || channel === 16 || channel === 32 || channel === 64) {
      const pairSceneId = this.sessionPairScene.get(acc.accountOid);
      const activePm = pairSceneId ? this.pairMatches.get(pairSceneId) : null;
      if (activePm) {
        const mePart = activePm.participants.find((x) => !x.isBot && Number(x.oid) === Number(acc.accountOid));
        const myCamp = mePart ? mePart.camp : 0;
        for (const m of activePm.participants) {
          if (m.isBot || !m.session || m.session.ws.closed || m.session.ws._closing) continue;
          if ((channel === 16 || channel === 64) && myCamp > 0 && m.camp !== myCamp) continue;
          if (m.oid !== acc.accountOid && isBlacklistedBy(m.account, acc)) continue;
          m.session.send('ChatMessage.ChatMessage', out);
        }
        return;
      }
      if (session.room) {
        const myMem = session.room.members.get(acc.accountOid);
        const myCamp = myMem ? myMem.camp : 0;
        for (const peer of session.room.getAllHumanSessions()) {
          if ((channel === 16 || channel === 64) && myCamp > 0) {
            const peerMem = session.room.members.get(peer.account.accountOid);
            if (!peerMem || peerMem.camp !== myCamp) continue;
          }
          if (peer.account.accountOid !== acc.accountOid && isBlacklistedBy(peer.account, acc)) continue;
          peer.send('ChatMessage.ChatMessage', out);
        }
        return;
      }
      session.sendBulletin('Bạn hiện không ở trong phòng chờ hoặc trận đấu.', '#ffd700', 1);
      return;
    }

    // Tea Room chat (channel 4096) — STRICTLY isolated (never fall through to global World chat!)
    if (channel === 4096) {
      const rid = this.teaState ? this.teaState.memberRoom.get(acc.accountOid) : 0;
      const tRoom = rid && this.teaState ? this.teaState.rooms.get(rid) : null;
      if (!tRoom) {
        session.sendBulletin('Bạn chưa vào Phòng Trà nào.', '#ffd700', 1);
        return;
      }
      tRoom.lines.push({ sys: 0, c: acc.accountOid, name: acc.name, text });
      if (tRoom.lines.length > 60) tRoom.lines = tRoom.lines.slice(-60);
      for (const oid of tRoom.members) {
        const ts = this.getOnlineSession(oid);
        if (ts && (oid === acc.accountOid || !isBlacklistedBy(ts.account, acc))) {
          ts.send('ChatMessage.ChatMessage', out);
        }
      }
      return;
    }

    // Horn cooldown + deduction for megaphone channels (128, 256, 2048)
    const hornItemByChan = { 128: 2100001, 256: 2100002, 2048: 2100007 };
    if (hornItemByChan[channel]) {
      if (!this.hornCooldownByOid) this.hornCooldownByOid = new Map();
      const HORN_COOLDOWN_MS = 10000;
      const lastHorn = this.hornCooldownByOid.get(acc.accountOid) || 0;
      if (nowMs - lastHorn < HORN_COOLDOWN_MS) {
        const waitSec = Math.max(1, Math.ceil((HORN_COOLDOWN_MS - (nowMs - lastHorn)) / 1000));
        session.sendBulletin(`Vui lòng chờ ${waitSec} giây trước khi dùng Loa tiếp.`, '#ffd700', 1);
        return;
      }
      const consumed = this.store.consumeMaterial(acc, hornItemByChan[channel], 1);
      if (!consumed.ok) {
        session.sendBulletin('Không đủ Loa để phát tin nhắn kênh này.', '#ff7b7b', 2);
        return;
      }
      this.hornCooldownByOid.set(acc.accountOid, nowMs);
      session._emitMaterialUpdates(consumed);
    }

    // Lobby / World / Global broadcast (filter receivers who blacklisted sender)
    for (const client of this.sessionsByOid.values()) {
      if (client.account && !client.ws.closed) {
        if (client.account.accountOid !== acc.accountOid && isBlacklistedBy(client.account, acc)) continue;
        client.send('ChatMessage.ChatMessage', out);
      }
    }
  }

  // ---- Dashboard status summary ----
  getStatusSummary() {
    const onlinePlayers = [];
    for (const s of this.sessionsByOid.values()) {
      if (!s.account || s.ws.closed) continue;
      onlinePlayers.push({
        accountOid: s.account.accountOid,
        name: s.account.name,
        username: s.account.username,
        level: s.account.level,
        elo: (s.account.stats && s.account.stats.elo) || 1500,
        state: s.battle ? 'battle' : s.room ? 'room' : 'lobby',
        roomId: s.room ? s.room.id : 0,
        sceneId: s.battle ? s.battle.sceneId : 0,
      });
    }

    const activeRooms = [];
    for (const r of this.rooms.values()) {
      let humans = 0;
      let bots = 0;
      for (const m of r.members.values()) {
        if (m.isBot) bots++;
        else humans++;
      }
      activeRooms.push({
        roomId: r.id,
        name: r.name,
        mapId: r.mapId,
        type: r.type,
        hasPassword: r.password > 0,
        humans,
        bots,
        maxPlayers: r.maxPlayers,
        inBattle: Boolean(r.battle),
      });
    }

    const activeBattles = [];
    for (const b of this.battles.values()) {
      if (b.ended) continue;
      const snap = typeof b.getSnapshot === 'function' ? b.getSnapshot() : { sceneId: b.sceneId, mapId: b.mapId };
      const startMs = Number(snap.startTimeMs || b.startedAtMs || Date.now());
      const camp1Score = Number(snap.camp1Score != null ? snap.camp1Score : (b.campKills && b.campKills[1]) || 0);
      const camp2Score = Number(snap.camp2Score != null ? snap.camp2Score : (b.campKills && b.campKills[2]) || 0);
      activeBattles.push({
        ...snap,
        mode: snap.mode || b.mode || 'pvp',
        startTimeMs: startMs,
        elapsedSec: Math.max(0, Math.floor((Date.now() - startMs) / 1000)),
        camp1Score,
        camp2Score,
        scoreText: `${camp1Score} - ${camp2Score}`,
      });
    }

    return { onlinePlayers, activeRooms, activeBattles };
  }

  // ---- Cross-System Helpers (for http_api.js & battle_engine.js) ----
  sendCurrencyToAccount(oid) {
    const sess = this.getOnlineSession(oid);
    if (sess) sess.sendCurrency();
    return Boolean(sess);
  }

  pushRechargeUpdateToAccount(oid, opts = {}) {
    const sess = this.getOnlineSession(oid);
    if (!sess || !sess.account) return { online: false, packets: [] };
    const acc = sess.account;
    const packets = [];

    sess.sendCurrency();
    packets.push('CurrencyMessage.CharCurrencyAction(1039)');

    sess._sendFirstCharge();
    packets.push('CharMessage.NotifyFirstCharge(1031)');

    sess.send('VipMessage.NotifyVipChange', {
      m_nPoints: Math.max(0, Number(acc.vipPoints || 0)),
      m_nEnded: Math.max(0, Number(acc.vipEndTime || 0)),
      m_nAddTime: Math.max(0, Number(opts.addVipSec || 0)),
      m_nTodayAddPoints: Math.max(0, Number(acc.vipPointsAddToday || 0)),
      m_superVipEndTime: Math.max(0, Number(acc.superVipEndTime || 0)),
      m_superVipAddTime: Math.max(0, Number(opts.addSuperVipSec || 0)),
    });
    packets.push('VipMessage.NotifyVipChange(1049)');

    sess._sendCashback();
    packets.push('Cashback(81)');

    if (opts.growthFund) {
      sess._activateGrowthFund();
      packets.push('CharMessage.NotifyLimitInfo(1045)', 'QuestMessage.NotifyQuestInfo(1250)');
    } else if (opts.reset) {
      sess._sendLimits();
      sess._sendQuests();
      packets.push('CharMessage.NotifyLimitInfo(1045)');
    }

    sess._sendStages();
    packets.push('StageMessage.NotifyStageReward/Cleared/Progress(1306/1308/1309)');

    const cashGain = Math.max(0, Math.trunc(Number(opts.cashGain || 0)));
    if (cashGain > 0 && !opts.reset) {
      sess.send('ItemMessage.NotifySettleAward', {
        m_opType: 2,
        m_info: {
          m_cash: cashGain,
          m_gift: 0,
          m_golden: 0,
          m_glory: 0,
          m_settleItemVec: [],
          m_tankVec: [],
          m_exp: 0,
          m_fizz: 0,
        },
        m_isShow: 1,
        m_nExtInfo: 0,
      });
      packets.push('ItemMessage.NotifySettleAward(1105)');
    }

    if (opts.bulletin) {
      sess.sendBulletin(String(opts.bulletin), opts.reset ? '#ffd700' : '#66ff99', 2);
      packets.push('NotifyBulletin(1015)');
    }

    if (sess.room) {
      const activeTank = this.store.getActiveTank(acc);
      if (activeTank) {
        sess._broadcastRoomAppearance(activeTank);
        packets.push('RoomMessage.NotifyRoomCharChange');
      }
    }
    this.notifyFriendsOfStatus(acc);
    return { online: true, packets };
  }

  broadcastRedEnvelope(env, senderAcc) {
    if (!env) return 0;
    const acc = senderAcc || (env.fromId ? this.store.getAccountById(env.fromId) : null);
    const chKey = String(env.ch || env.scope || 'server');
    const isGuild = chKey === 'guild' && Number(env.guildId || 0) > 0;
    const channel = isGuild ? 1024 : 2;
    const wish = String(env.wish || env.note || 'Chúc mừng phát tài!').trim() || 'Chúc mừng phát tài!';
    const nowMs = Date.now();
    const out = {
      m_contents: {
        channel,
        senderVipLvl:
          acc && typeof this.store.computeVipLevel === 'function' ? this.store.computeVipLevel(acc.vipPoints) : 0,
        senderGmLv: acc ? Math.max(0, Number(acc.gmLevel || 0)) : 0,
        receiverVipLvl: 0,
        senderOid: acc ? acc.accountOid : Number(env.fromId || 0),
        senderUuid: acc ? acc.charUuid : '',
        sender: (acc && acc.name) || env.fromName || env.senderName || 'Người chơi',
        senderGid: acc ? acc.accountOid : Number(env.fromId || 0),
        receiverOid: 0,
        receiverUuid: '',
        receiver: '',
        content: `[Lì xì] ${wish}`,
        paramVec: JSON.stringify({ rp: Number(env.id || 0), rm: String(env.money || 'cash') }),
      },
      m_recvClientTime: msToU64Words(nowMs),
      m_recvChatTime: msToU64Words(nowMs),
    };
    let delivered = 0;
    if (isGuild) {
      const guild = this.store.getGuildById(env.guildId);
      if (guild) {
        for (const m of guild.members || []) {
          const gs = this.getOnlineSession(m.oid);
          if (gs && !gs.ws.closed) {
            gs.send('ChatMessage.ChatMessage', out);
            delivered++;
          }
        }
        return delivered;
      }
    }
    for (const sess of this.sessionsByOid.values()) {
      if (sess && !sess.ws.closed) {
        sess.send('ChatMessage.ChatMessage', out);
        delivered++;
      }
    }
    return delivered;
  }

  pushPrivateChat(fromAcc, toAcc, msgObj) {
    if (!fromAcc || !toAcc || !msgObj) return false;
    const nowMs = Date.now();
    const out = {
      m_contents: {
        channel: 1,
        senderVipLvl: typeof this.store.computeVipLevel === 'function' ? this.store.computeVipLevel(fromAcc.vipPoints) : 0,
        senderGmLv: Math.max(0, Number(fromAcc.gmLevel || 0)),
        receiverVipLvl: typeof this.store.computeVipLevel === 'function' ? this.store.computeVipLevel(toAcc.vipPoints) : 0,
        senderOid: fromAcc.accountOid,
        senderUuid: fromAcc.charUuid,
        sender: fromAcc.name,
        senderGid: fromAcc.accountOid,
        receiverOid: toAcc.accountOid,
        receiverUuid: toAcc.charUuid,
        receiver: toAcc.name,
        content: String(msgObj.text || ''),
        paramVec: String(msgObj.paramVec || ''),
      },
      m_recvClientTime: msToU64Words(nowMs),
      m_recvChatTime: msToU64Words(nowMs),
    };
    const fromSess = this.getOnlineSession(fromAcc.accountOid);
    const toSess = this.getOnlineSession(toAcc.accountOid);
    if (fromSess) fromSess.send('ChatMessage.ChatMessage', out);
    if (toSess && toSess !== fromSess) toSess.send('ChatMessage.ChatMessage', out);
    return Boolean(toSess);
  }

  handleBattleBuyLife(accountOid, payType = 0, customCost = 0) {
    const acc = this.store.getAccountById(accountOid);
    if (!acc) return { ok: false, error: 'NO_ACCOUNT' };
    const pt = Number(payType) || 0;
    const ctx = customCost && typeof customCost === 'object' ? customCost : null;
    if (pt === 0) {
      const freeRem = ctx && ctx.freeRemaining !== undefined ? Number(ctx.freeRemaining) : 1;
      if (freeRem <= 0) {
        return { ok: false, error: 'NO_FREE_REVIVE', reason: 'Bạn đã dùng hết lượt hồi sinh miễn phí trong trận này!' };
      }
      return { ok: true, free: true, cost: 0 };
    }
    const coinType = pt === 2 ? 2 : pt === 3 ? 3 : 1;
    const defaultCost = coinType === 2 ? 200 : coinType === 3 ? 200 : 10;
    const rawCost = ctx ? Number(ctx.cost || 0) : Number(customCost || 0);
    const cost = Math.max(1, Math.trunc(rawCost > 0 ? rawCost : defaultCost));
    const paid = this.store.spendCoins(acc, [{ m_coinType: coinType, m_value: cost }]);
    const sess = this.getOnlineSession(accountOid);
    if (!paid.ok) {
      if (sess) {
        const coinLabel = coinType === 2 ? 'Bạc' : coinType === 3 ? 'Xu Khóa' : 'Xu';
        sess.sendBulletin(`Không đủ ${cost} ${coinLabel} để hồi sinh!`, '#ff7b7b', 2);
      }
      return { ok: false, error: 'INSUFFICIENT_FUNDS', coinType, cost };
    }
    if (sess) sess.sendCurrency();
    return { ok: true, coinType, cost };
  }

  resetStuckRooms() {
    let clearedRooms = 0;
    let clearedBattles = 0;
    let clearedQueues = 0;

    // Abort stale matchmaking queues & pair sessions
    for (const [mType, q] of Array.from(this.matchQueues.entries())) {
      clearedQueues += q.length;
      this._clearQueueTimer(mType);
      for (const e of q) {
        if (e.session && !e.session.ws.closed) e.session.sendRaw(1720, Buffer.alloc(4));
      }
      this.matchQueues.delete(mType);
    }
    for (const pm of Array.from(this.pairMatches.values())) {
      clearedQueues += 1;
      this._abortPairMatch(pm, 0);
    }

    // Clear disconnected battle reconnect records & ended/empty battles
    this.disconnectedBattleByOid.clear();
    for (const [sceneId, battle] of Array.from(this.battles.entries())) {
      const hasLiveHuman = Array.from(this.sessionsByOid.values()).some(
        (s) => s.battle === battle && !s.ws.closed
      );
      if (battle.ended || !hasLiveHuman) {
        try {
          if (typeof battle.stop === 'function') battle.stop();
        } catch (_) {}
        this.battles.delete(sceneId);
        clearedBattles++;
      }
    }

    // Clear stuck/empty rooms (and rooms whose battle is gone)
    for (const [roomId, room] of Array.from(this.rooms.entries())) {
      if (room.battle && !this.battles.has(room.battle.sceneId)) {
        room.battle = null;
      }
      const liveHumans = room.getHumanMembers().filter((m) => m.session && !m.session.ws.closed);
      if (liveHumans.length === 0 || !room.battle) {
        for (const m of liveHumans) {
          m.session.room = null;
          m.session.send('RoomMessage.NotifyRoomOp', { m_roomOp: 1, m_nStartOid: m.oid, m_nTarget: m.oid });
          m.session.sendBulletin('Host Admin đã dọn dẹp các phòng chờ.', '#ffd700', 1);
        }
        this.rooms.delete(roomId);
        clearedRooms++;
      }
    }
    return { clearedRooms, clearedBattles, clearedQueues };
  }
}

// ============================================================================
// WebSocket Gate Session (Per Connected Client)
// ============================================================================
class GateSession {
  constructor(ws, manager) {
    this.ws = ws;
    this.manager = manager;
    this.protocol = manager.protocol;
    this.store = manager.store;
    this.reader = new FrameStreamReader();
    this.account = null;
    this.room = null;
    this.battle = null;
    this.pwdUnlocked = true;
    this._pwdFailCount = 0;
    this._pwdLockUntil = 0;
    this.lastBattleRoomType = 1;

    manager.allSessions.add(this);
    // CRITICAL: client frame_stream.gd expects 2 zero bytes immediately on WS open
    ws.sendBinary(Buffer.from([0x00, 0x00]));

    ws.on('message', (data) => this.onBytes(data));
    ws.on('error', () => {});
    ws.on('close', () => manager.handleDisconnect(this));
  }

  send(nameOrId, obj = {}) {
    if (this.ws.closed) return;
    try {
      const frame = this.protocol.encodeFrame(nameOrId, obj);
      this.ws.sendBinary(frame);
    } catch (err) {
      console.error(`[GATE] encode error for ${nameOrId}:`, err.message);
    }
  }

  sendRaw(msgId, bodyBuf) {
    if (this.ws.closed) return;
    this.ws.sendBinary(this.protocol.encodeRawFrame(msgId, bodyBuf || Buffer.alloc(0)));
  }

  sendBulletin(text, color = '#ffd700', pos = 1) {
    this.send('ChatMessage.SystemBulletinNotify', {
      m_nPos: pos,
      m_szColor: color,
      m_szContent: text,
      m_strPlatform: '',
      m_nPlayItemId: 0,
    });
  }

  _requireProtectPwd() {
    const pp = this.account && this.account.protectPwd;
    if (pp && pp.hash && !this.pwdUnlocked) {
      this.send('CharMessage.NotifyNeedCheckProtectPwd', {});
      this.sendBulletin('Vui lòng mở khóa Mật Khẩu Cấp 2 trước khi thực hiện thao tác này.', '#ffd700', 2);
      return false;
    }
    return true;
  }

  _emitMaterialUpdates(consumed) {
    if (!consumed) return;
    for (const u of consumed.updated || []) {
      this.send('ItemMessage.UpdateItemInstance', { m_contType: u.contType, m_item: u.item });
    }
    for (const d of consumed.deleted || []) {
      this.send('ItemMessage.NotifyDeleteItem', {
        m_contType: d.contType,
        m_slotVec: [d.slotNo],
        m_itemUuidVec: [d.uuid],
      });
    }
  }

  onBytes(chunk) {
    const frames = this.reader.push(chunk);
    for (const frame of frames) {
      const dec = this.protocol.decodeFrame(frame);
      if (!dec.ok) {
        if (process.env.DEBUG_PACKETS) {
          console.log(`[GATE] decode fail type=${dec.type}: ${dec.error}`);
        }
        continue;
      }
      try {
        this.handlePacket(dec);
      } catch (err) {
        console.error(`[GATE] packet handler error type=${dec.type} (${dec.shortName || 'raw'}):`, err && err.message ? err.message : err);
      }
    }
  }

  handlePacket(pkt) {
    const { type, shortName, value, body } = pkt;

    // Security guard: before Gate auth succeeds (this.account === null), ONLY allow
    // pre-auth handshake/heartbeat packets; drop all gameplay packets silently (0 stderr).
    if (!this.account) {
      const allowedPreAuth =
        shortName === 'AuthMessage.RequestProtocolVersion' ||
        shortName === 'AuthMessage.RequestAuthLogin' ||
        shortName === 'AuthMessage.RequestServerLogin' ||
        shortName === 'SystemMessage.SystemHeartBeat' ||
        shortName === 'SystemMessage.RequestPing';
      if (!allowedPreAuth) {
        this._preAuthRejected = (this._preAuthRejected || 0) + 1;
        if (this._preAuthRejected > 200) {
          this.ws.close(1008);
        }
        return;
      }
    }

    // ---- Raw C2S Packets (not in protocol_schema.gd) ----
    if (type === 64) return this._handleCreateCharRaw(body);
    if (type === 68) return this._handleGuildCreateTeamRaw(body);
    if (type === 69) return this._handleGuildCreateRaw(body);
    if (type === 73) return this._handleUseSprayRaw(body);
    if (type === 80) return this._handleCashbackPickRaw();
    if (type === 150) return this._handleSwapItemRaw(body);
    if (type === 151) return this._handleSellItemRaw(body);
    if (type === 156) return this._handleHelperPlantRaw(body);
    if (type === 157) return this._handleHelperStrengthenRaw(body);
    if (type === 158) return this._handleHelperComposeRaw(body);
    if (type === 159) return this._handleHelperTransRaw(body);
    if (type === 161) return this._handleRouletteSpinRaw(body);
    if (type === 162) return this._handleHelperSplitRaw(body);
    if (type === 166) return this._handleHelperBattleRaw(body);
    if (type === 170) return this._handleSelAwardUseRaw(body);
    if (type === 202) return this._handleHireTankRaw(body);
    if (type === 203 || type === 204) return this._handleUpgradeOrStrengthenTankRaw(type, body);
    if (type === 209) return this._handlePresentHireTankRaw(body);
    if (type === 215) return this._handlePairPickTankRaw(body);
    if (type === 256) return this._handleMysteriousStoreReqRaw(body);
    if (type === 258) return this._handleMysteriousStoreBuyRaw(body);
    if (type === 259) return this._handleMysticalTankBuyRaw(body);
    if (type === 270) return this._handleSendMailRaw(body);
    if (type === 272) return this._handleClaimMailItemRaw(body);
    if (type === 281 && body && body.length >= 1) return this._handleQuestOpenUI(body.readUInt8(0));
    if (type === 285) return this._handleRandQuestSwitchRaw(body);
    if (type === 323) return this._handleGuildBossActionRaw(body);
    if (type === 324) return this._handleGuildBossClaimRaw(body);
    if (type === 354 || type === 355) return this._handleFeatureUiRaw(type, body);
    if (type === 356) return this._handleChallengeOpenRaw();
    if (type === 357) return this._handleChallengeAwardRaw();
    if (type === 359) return this._handleChallengeFightRaw(body);
    if (type === 376) return this._handleExpeditionStartRaw(body);
    if (type === 377) return this._handleExpeditionRecallRaw(body);
    if (type === 378) return this._handleExpeditionClaimRaw(body);
    if (type === 426) return this._handleCrystalForgeRaw(body);
    if (type === 512 || type === 513) {
      if (this.battle && typeof this.battle.handlePacket === 'function') {
        this.battle.handlePacket(this.account.accountOid, pkt);
      }
      return;
    }
    if (type === 554) return this._handleRouletteListRaw(body);
    if (type === 568) return this.manager.cancelMatchmaking(this, true);
    if (type === 574) return this._handleChallengeBuyRaw();
    if (type === 614) return this._handlePairLockTankRaw(body);
    if (type === 619) return this._handlePairConfirmRaw(body);
    if (type === 663) return this._handleGuildSetRecruitRaw(body);
    if (type === 707) {
      const reqCount = body && body.length >= 4 ? Math.max(0, Math.min(50, body.readUInt32LE(0))) : 0;
      this.manager.sendPlayerList(this, 11, reqCount);
      return;
    }
    if (type === 708) return this._handleMPListRaw(body);
    if (type === 709) return this._handleMPApplyRaw(body);
    if (type === 710) return this._handleMPApproveRaw(body);
    if (type === 711) return this._handleMPRejectRaw(body);
    if (type === 712) {
      if (value && value.m_tgtUuid) return this._handleMPDeleteRelation(String(value.m_tgtUuid));
      return this._handleMPDeleteRelationRaw(body);
    }
    if (type === 713) return this._handleMPClaimQuestRaw(body);
    if (type === 716) return this._sendMPApplyList();

    // ---- Structured Protocol Packets ----
    switch (shortName) {
      // ---- Handshake & World Entry ----
      case 'AuthMessage.RequestProtocolVersion':
        this.ws.sendBinary(this.protocol.encodeProtocolVersionReply());
        return;

      case 'AuthMessage.RequestAuthLogin': {
        // Token-verified fallback if a client sends type 51 directly on /ws/gate
        const token = String(value.m_passwd || '');
        const acc = token ? this.store.resolveAuthToken(token) : null;
        if (!acc) return;
        const banUntil = Math.max(0, Number(acc.accountBanUntil || 0));
        if (banUntil > nowSec()) {
          const leftMin = Math.max(1, Math.ceil((banUntil - nowSec()) / 60));
          this.send('AuthMessage.LoginFail', {
            m_reason: 3,
            m_uOpenTime: banUntil,
            m_errMsg: `Tài khoản đang bị khóa (còn khoảng ${leftMin} phút).`,
          });
          this.ws.close(1008);
          return;
        }
        if (this.store.authTokens && typeof this.store.authTokens.delete === 'function') {
          this.store.authTokens.delete(token);
        }
        this.account = acc;
        this.pwdUnlocked = !(acc.protectPwd && acc.protectPwd.hash);
        this.manager.registerSession(this);
        const sessionKey = this.store.issueGateSession(acc);
        const hasChar = acc.hasChar === false ? 0 : 1;
        this.send('AuthMessage.LoginOk', {
          m_sessionkey: sessionKey,
          m_expire_time: nowSec() + 3600,
          m_has_char: hasChar,
          m_nAcctId: acc.accountId,
        });
        if (!hasChar) {
          this.send('CharMessage.NotifyCreateNewChar', {});
        } else {
          this.send('CharMessage.NotifyCharList', {
            m_list: [{ m_basic: buildCharBasic(acc), m_charUuid: acc.charUuid }],
          });
        }
        return;
      }

      case 'AuthMessage.RequestServerLogin': {
        const sess = value.m_session;
        const acctId = Number(value.m_nAcctId) || 0;
        const resolved = this.store.resolveGateSession(sess);
        if (!resolved || (acctId > 0 && resolved.accountId !== acctId)) {
          this.send('AuthMessage.LoginFail', {
            m_reason: 2,
            m_uOpenTime: 0,
            m_errMsg: 'Phiên đăng nhập không hợp lệ hoặc đã hết hạn.',
          });
          this.ws.close(1008);
          return;
        }
        const banUntil = Math.max(0, Number(resolved.accountBanUntil || 0));
        if (banUntil > nowSec()) {
          const leftMin = Math.max(1, Math.ceil((banUntil - nowSec()) / 60));
          this.send('AuthMessage.LoginFail', {
            m_reason: 3,
            m_uOpenTime: banUntil,
            m_errMsg: `Tài khoản đang bị khóa (còn khoảng ${leftMin} phút).`,
          });
          this.ws.close(1008);
          return;
        }
        // Consume one-time gate session key after successful verification
        if (this.store.gateSessions && typeof this.store.gateSessions.delete === 'function') {
          this.store.gateSessions.delete(Number(sess));
        }
        this.account = resolved;
        this.pwdUnlocked = !(resolved.protectPwd && resolved.protectPwd.hash);
        this.manager.registerSession(this);

        if (this.account.hasChar === false) {
          this.send('CharMessage.NotifyCreateNewChar', {});
        } else {
          this.send('CharMessage.NotifyCharList', {
            m_list: [
              {
                m_basic: buildCharBasic(this.account),
                m_charUuid: this.account.charUuid,
              },
            ],
          });
        }
        return;
      }

      case 'WorldMessage.WorldEnterMessage':
        if (!this.account) return;
        this.enterWorld();
        return;

      case 'SystemMessage.SystemHeartBeat':
        return;

      case 'SystemMessage.RequestPing':
        this.send('SystemMessage.NotifyPingGateSvr', {
          m_recvTime: msToU64Words(Date.now()),
          m_time: nowSec(),
        });
        return;

      case 'SystemMessage.GmCommand':
        this._handleGmCommand(String(value.m_command || ''));
        return;

      // ---- Character / Settings / Protect Pwd / Thew / Sign-In ----
      case 'CharMessage.RequestChangeSetting':
        this.account.settingFlag = Number(value.m_setting) || 0;
        this.store.scheduleSave();
        this.send('CharMessage.NotifySyncSetting', { m_setting: this.account.settingFlag });
        return;

      case 'CharMessage.RequestSetCharOption':
        this.account.optionJson = String(value.m_strOption || '');
        this.store.scheduleSave();
        this.send('CharMessage.NotifyCharOption', { m_strOption: this.account.optionJson });
        return;

      case 'CharMessage.RequestChangeName':
        this._handleChangeName(value);
        return;

      case 'CharMessage.RequestChangeHonor':
        this._handleChangeHonor(value);
        return;

      case 'CharMessage.RequestCharState':
        this._handleCharState(value);
        return;

      case 'CharMessage.RequestProtectPwdOp':
        this._handleProtectPwdOp(value);
        return;

      case 'CharMessage.RequestBuyThew':
        this._handleBuyThew(value);
        return;

      case 'CharMessage.RequestSignIn':
        this._handleSignInToday();
        return;

      case 'CharMessage.RequestSignInStageAward':
        this._handleSignInStageAward(Number(value.m_nStage) || 0);
        return;

      case 'CharMessage.RequestGetVipDoubleAward':
        this._handleSignInVipDouble();
        return;

      case 'CharMessage.ImpeachBadPlayer':
        this.sendRaw(1512, packU32(0));
        return;

      // ---- Quests & Stages ----
      case 'QuestMessage.RequestCompleteQuest':
        this._handleCompleteQuest(Number(value.m_nQuestId) || 0, Number(value.m_nChoItemId) || 0);
        return;

      case 'QuestMessage.RequestOpenUI':
        this._handleQuestOpenUI(Number(value.m_nUIType) || 0);
        return;

      case 'StageMessage.RequestReapStageReward':
        this._handleReapStage(Number(value.m_nStage) || 0, Number(value.m_isShow) !== 0);
        return;

      // ---- Bags, Items & Convert ----
      case 'ItemMessage.RequestContainerItemMessage':
        this.sendBags();
        return;

      case 'ItemMessage.RequestUseItem':
        this._handleUseItem(value);
        return;

      case 'ItemMessage.RequestCleanUpCont':
        this._handleCleanUpBag(Number(value.m_contType) || 2);
        return;

      case 'ItemMessage.RequestExpandContainer': {
        const expandCfg = (this.store.staticCatalogs && this.store.staticCatalogs.bag && this.store.staticCatalogs.bag.expand) || [10, 45];
        const expandCost = Math.max(1, Number(expandCfg[0]) || 10);
        const curAdd = Number(this.account.groceryAdd || 0);
        if (curAdd >= 90) {
          this.sendBulletin('Kho đồ đã đạt giới hạn mở rộng tối đa.', '#ffd700', 2);
          return;
        }
        const paid = this.store.spendCoins(this.account, [{ m_coinType: 3, m_value: expandCost }]);
        if (!paid.ok) {
          this.sendBulletin(`Không đủ ${expandCost} Xu Khóa để mở rộng kho đồ.`, '#ff7b7b', 2);
          return;
        }
        this.account.groceryAdd = Math.min(90, curAdd + 15);
        this.store.scheduleSave();
        this.sendCurrency();
        this.send('CharMessage.UpdateGroceryAdd', { m_nAdd: this.account.groceryAdd });
        return;
      }

      case 'ItemMessage.RequestConvertItem':
        this._handleConvertItem(value);
        return;

      case 'AwardMessage.RequestDrawAward':
        this._handleDrawAward(value);
        return;

      case 'AwardMessage.RequestDrawGift':
        this._handleDrawGift(value);
        return;

      case 'CharMessage.RequestDrawGoldenPool':
        this._handleDrawGoldenPool();
        return;

      case 'CurrencyMessage.RequestPaymentRmb':
        this._handlePaymentRmb(value);
        return;

      // ---- Shop & Trade ----
      case 'TradeMessage.BuyGoodsMessage':
        this._handleBuyGoods(value);
        return;

      case 'TradeMessage.PresentGoodsMessage':
        this._handlePresentGoods(value);
        return;

      // ---- Garage / Tanks / Skins / Skin Chips / Halos ----
      case 'TankMessage.ChangeBattleTank':
        this._handleChangeBattleTank(value.m_tankUuid);
        return;

      case 'TankMessage.RequestChangeSkin':
        this._handleChangeSkin(value);
        return;

      case 'TankMessage.RequestUseTankHalo':
        this._handleUseHalo(value);
        return;

      case 'TankMessage.RequestBuyTankSkinChip':
        this._handleBuySkinChip(value);
        return;

      case 'TankMessage.RequestGetTankSkin':
        this._handleGetTankSkin(Number(value.m_nSkinId) || 0);
        return;

      // ---- Mail ----
      case 'MailMessage.RequestMailOperate':
        this._handleMailOperate(value);
        return;

      // ---- Talent Pages ----
      case 'TalentMessage.RequestAddTalentPage':
        this._handleTalentAdd(value);
        return;

      case 'TalentMessage.RequestSaveTalentPage':
        this._handleTalentSave(value);
        return;

      case 'TalentMessage.RequestOpTalentPage':
        this._handleTalentOp(value);
        return;

      // ---- Crystals ----
      case 'ItemMessage.RequestCrystalSchemeInfoMessage':
        this._sendCrystals();
        return;

      case 'ItemMessage.RequestSaveCrystalSchemeInfoMessage':
        this._handleCrystalSave(value, body);
        return;

      case 'ItemMessage.RequestChangeCrystalSchemeNameMessage':
        this._handleCrystalRename(value, body);
        return;

      case 'ItemMessage.RequestSetCurCrystalSchemeIdMessage':
        this._handleCrystalSetTank(value);
        return;

      case 'ItemMessage.RequestCrystalMakeMessage':
        this._handleCrystalMake(value, body);
        return;

      // ---- Friends & Relations ----
      case 'FriendMessage.RequestAddFriend':
        this._handleAddFriend(value);
        return;

      case 'FriendMessage.ApproveFriendApply':
        this._handleApproveFriend(String(value.m_approveUuid || ''));
        return;

      case 'FriendMessage.ApproveAllFriendApply':
        for (const a of [...(this.account.friendApplies || [])]) {
          this._handleApproveFriend(a.m_charUuid);
        }
        return;

      case 'FriendMessage.IgnoreFriendApply':
        this._handleIgnoreFriend(String(value.m_ignoreUuid || ''));
        return;

      case 'FriendMessage.IgnoreAllFriendApply':
        this.account.friendApplies = [];
        this.store.scheduleSave();
        this.send('FriendMessage.NotifyFriendApplyList', { m_applyList: [] });
        return;

      case 'FriendMessage.RequestFriendApplyList':
        this.send('FriendMessage.NotifyFriendApplyList', {
          m_applyList: this.account.friendApplies || [],
        });
        return;

      case 'FriendMessage.RequestRefreshFriendData':
        this.sendFriends();
        return;

      case 'FriendMessage.RequestAddRelation':
        this._handleAddRelation(value);
        return;

      case 'FriendMessage.RequestDeleteRelation':
        this._handleDeleteRelation(value);
        return;

      // ---- Guild / Clan / Team / League ----
      case 'TeamMessage.RequestInGuildUI':
        this._sendGuildSnapshot();
        return;

      case 'TeamMessage.RequestOutGuildUI':
        return;

      case 'TeamMessage.RequestJoinGuild':
        this._handleGuildJoin(Number(value.m_nGuildId) || 0, Number(value.m_nTeamId) || 0, false);
        return;

      case 'TeamMessage.RequestJoinApply':
        this._handleGuildJoinApply(value);
        return;

      case 'TeamMessage.RequestApplyList':
        this._sendGuildApplyList();
        return;

      case 'TeamMessage.RequestApproveApply':
        this._handleGuildApproveApply(String(value.m_charUuid || ''), Number(value.m_nTeamId) || 0);
        return;

      case 'TeamMessage.RequestRejectApply':
        this._handleGuildRejectApply(String(value.m_charUuid || ''));
        return;

      case 'TeamMessage.RequestLeaveGuild':
        this._handleGuildLeave();
        return;

      case 'TeamMessage.RequestGuildKickout':
        this._handleGuildKickout(String(value.m_targetUuid || ''));
        return;

      case 'TeamMessage.RequestChangePost':
        this._handleGuildChangePost(value);
        return;

      case 'TeamMessage.RequestGuildOp':
        this._handleGuildOp(Number(value.m_type) || 0, Number(value.m_iparam) || 0);
        return;

      case 'TeamMessage.RequestGuildUpgrade':
        this._handleGuildUpgrade();
        return;

      case 'TeamMessage.RequestSetChannel':
        this._handleGuildSetChannel(String(value.m_szChannel || ''));
        return;

      case 'TeamMessage.RequestSetNotice':
        this._handleGuildSetNotice(String(value.m_szNotice || ''));
        return;

      case 'TeamMessage.RequestTeamMember':
        this._handleGuildTeamMembers(Number(value.m_nTeamId) || 0);
        return;

      case 'TeamMessage.RequestDeleteTeam':
        this._handleGuildDeleteTeam(Number(value.m_nTeamId) || 0);
        return;

      case 'TeamMessage.RequestMoveMember':
        this._handleGuildMoveMember(value);
        return;

      case 'TeamMessage.RequestInviteMember':
        this._handleGuildInviteMember(Number(value.m_nTeamId) || 0, String(value.m_charUuid || ''));
        return;

      case 'TeamMessage.AcceptChangeTeam':
        this._handleGuildAcceptChangeTeam(Number(value.m_nTeamId) || 0);
        return;

      case 'TeamMessage.RequestChangeTeamPveFlag':
        this._handleGuildTeamPveFlag(Number(value.m_isOpen) !== 0);
        return;

      case 'TeamMessage.RequestGuildGift':
        this._handleGuildGift();
        return;

      case 'TeamMessage.RequestTransferTeamCoin':
        this._handleGuildTransferCoin(Number(value.m_nCoins) || 0, Number(value.m_nDirection) || 0);
        return;

      case 'TeamMessage.RequestChangeTeamName':
        this._handleGuildRenameTeam(Number(value.m_nTeamId) || 0, String(value.m_newName || ''));
        return;

      case 'TeamMessage.RequestChangeGuildName':
        this._handleGuildRename(String(value.m_newName || ''));
        return;

      case 'TeamMessage.RequestGuildInvite':
        this._handleGuildInviteExternal(String(value.m_nTargeter || ''), Number(value.m_nTeamId) || 0);
        return;

      case 'TeamMessage.RequestResearchGuildSkill':
        this._handleGuildResearchSkill(Number(value.m_nGuildSkillId) || 0);
        return;

      case 'CharMessage.RequestLearnGuildSkill':
        this._handleGuildLearnSkill(Number(value.m_nGuildSkillId) || 0);
        return;

      case 'CharMessage.RequestUnlockSkillSlot':
        this._handleGuildUnlockSlot(Number(value.m_nSkillSlot) || 0);
        return;

      case 'CharMessage.RequestSetGuildSkill':
        this._handleGuildSetSkill(value.m_skillSlotInfo || {});
        return;

      case 'TeamMessage.TeamMatchStartPair':
        this._handleTeamMatchStartPair();
        return;

      case 'LeagueMessage.LeagueRequestEnroll': {
        const sid = Number(value.m_session) || 1;
        const mg = this.store.getMemberGuild(this.account.accountOid);
        if (!mg || !mg.team) {
          this.send('LeagueMessage.LeagueEnrollResult', {
            m_team_id: 0,
            m_session: sid,
            m_zone_id: Number(value.m_zone_id) || 0,
            m_result: 2,
          });
          this.sendBulletin('Bạn cần tham gia Đội Quân Đoàn để đăng ký Giải Đấu.', '#ff7b7b', 2);
          return;
        }
        const oid = this.account.accountOid;
        const isLeader =
          Number(mg.team.leaderOid) === oid ||
          Number(mg.guild.leaderOid) === oid ||
          Number(mg.guild.viceOid) === oid;
        if (!isLeader) {
          this.send('LeagueMessage.LeagueEnrollResult', {
            m_team_id: mg.team.id,
            m_session: sid,
            m_zone_id: Number(value.m_zone_id) || 0,
            m_result: 3,
          });
          this.sendBulletin('Chỉ Đội Trưởng hoặc Cán Bộ Quân Đoàn mới có thể đăng ký Giải Đấu.', '#ff7b7b', 2);
          return;
        }
        const tid = Number(value.m_team_id) || mg.team.id;
        const res = this.store.enrollTeamInLeague(sid, tid);
        this.send('LeagueMessage.LeagueEnrollResult', {
          m_team_id: tid,
          m_session: sid,
          m_zone_id: Number(value.m_zone_id) || 0,
          m_result: res.ok ? 0 : 1,
        });
        if (res.ok) {
          this.sendBulletin(
            res.already ? 'Đội của bạn đã đăng ký Giải Đấu mùa này.' : 'Đăng ký tham gia Giải Đấu BangBang thành công!',
            '#66ff99',
            2
          );
        }
        return;
      }

      case 'LeagueMessage.LeagueRequestAward': {
        const aid = Number(value.m_awardId) || 0;
        const res = this.store.claimLeagueAward(this.account, aid);
        if (res.ok) {
          const settleItems = [];
          for (const g of res.grantedItems || []) {
            this.send('ItemMessage.UpdateItemInstance', { m_contType: g.cont, m_item: g.inst });
            settleItems.push({ m_itemId: g.itemId, m_count: g.count });
          }
          this.sendCurrency();
          this.send('ItemMessage.NotifySettleAward', {
            m_opType: 2,
            m_info: {
              m_cash: 0,
              m_gift: Number(res.award.nGift || 0),
              m_golden: Number(res.award.nCoin || 0),
              m_glory: Number(res.award.nGlory || 0),
              m_settleItemVec: settleItems.length ? [{ m_nType: 0, m_itemVec: settleItems }] : [],
              m_tankVec: [],
              m_exp: Number(res.award.nExp || 0),
              m_fizz: 0,
            },
            m_isShow: 1,
            m_nExtInfo: res.award.nAid,
          });
        }
        const errCode = res.reason === 'ALREADY_CLAIMED' || res.code === 'ALREADY_CLAIMED' ? 2 : 1;
        this.send('LeagueMessage.LeagueAwardResult', {
          m_result: res.ok ? 0 : errCode,
          m_awardId: res.ok ? res.award.nAid : aid,
          m_belongs: 1,
        });
        return;
      }

      case 'MasterPrenticeMessage.RequestDeleteSocialRelation':
        this._handleMPDeleteRelation(String(value.m_tgtUuid || ''));
        return;

      // ---- Chat ----
      case 'ChatMessage.ChatMessage':
        this.manager.handleChat(this, value);
        return;

      // ---- Hall, Rooms, Invites, Matchmaking, PVE & World Boss ----
      case 'RoomMessage.RequestInHall':
        this.manager.sendHallList(this, value.m_bType || 2, value.m_iSite || 0);
        return;

      case 'RoomMessage.RequestOutHall':
        return;

      case 'RoomMessage.RequestPlayerList':
        this.manager.sendPlayerList(this, value.m_listType != null ? Number(value.m_listType) : 3);
        return;

      case 'RoomMessage.RequestCreateRoom':
        this.manager.createRoom(this, value);
        return;

      case 'RoomMessage.RequestJoinRoom':
        this.manager.joinRoom(this, value);
        return;

      case 'RoomMessage.RequestSetMap':
        this.manager.handleSetMap(this, value);
        return;

      case 'RoomMessage.RequestRoomOp':
        this.manager.handleRoomOp(this, value);
        return;

      case 'RoomMessage.RequestRoomInvite':
        this._handleRoomInvite(value);
        return;

      case 'RoomMessage.RejectRoomInvite':
        this._handleRejectRoomInvite(value);
        return;

      case 'RoomMessage.RequestStartMatch':
        this.manager.startMatchmaking(this, Number(value.m_bType) || 2);
        return;

      case 'RoomMessage.RequestStopMatch':
        this.manager.cancelMatchmaking(this, true);
        return;

      case 'RoomMessage.RequestLookScene':
        this.manager.spectateBattle(this, value.m_nSceneId);
        return;

      case 'ChapterMessage.RequestSoloPveInfoMessage':
        this._sendPveCities();
        return;

      case 'ChapterMessage.RequestSweepSoloMap':
        this._handlePveSweep(Number(value.m_nCityId) || 0, Number(value.m_nCount) || 1);
        return;

      case 'CharMessage.RequestRestMapEnterCount':
        this._handlePveResetEnter(Number(value.m_nMapId) || 0);
        return;

      case 'CharMessage.RequestPveRecord':
        this._handlePveRecord(Number(value.m_nMapId) || 0);
        return;

      case 'ChapterMessage.RequestSelectTutorMap':
        this.manager.startDirectSoloBattle(this, Number(value.m_nMapId) || 201, 4);
        return;

      case 'ActivityMessage.OpenBossActUI':
        this.manager.worldBossWatchers.add(this);
        this.manager.sendWorldBossSnapshot(this);
        return;

      case 'ActivityMessage.CloseBossActUI':
        this.manager.worldBossWatchers.delete(this);
        return;

      case 'ActivityMessage.ActivityEnterBoss':
        this.manager.startWorldBossBattle(this);
        return;

      // ---- Battle Loading, Combat & Exit ----
      case 'RoomMessage.SyncLoadAndDelay':
        if (this.battle && typeof this.battle.handleLoadProgress === 'function') {
          this.battle.handleLoadProgress(this.account.accountOid, value);
        }
        return;

      case 'MovementMessage.RequestMoveForward':
      case 'TankMessage.RequestUseSkill':
      case 'SceneMessage.RequestSceneStat':
      case 'SceneMessage.RequestBuyLife':
      case 'TankMessage.RequestOpSpray':
      case 'SkillMessage.RequestAutoBullet':
      case 'TankMessage.RequestSignalInfo':
      case 'SkillMessage.RequestCacheSkillDestPos':
        if (this.battle && typeof this.battle.handlePacket === 'function') {
          this.battle.handlePacket(this.account.accountOid, pkt);
        }
        return;

      case 'SceneMessage.RequestExitBattle':
      case 'RoomMessage.RequestExitBattleEnd': {
        const exitType = shortName === 'RoomMessage.RequestExitBattleEnd' ? Number(value.m_type || 2) : 0;
        const oid = Number(this.account.accountOid);
        const prevRoomType = Number((this.battle && this.battle.roomType) || this.lastBattleRoomType || 1);
        this.lastBattleRoomType = prevRoomType;
        const isObserver = Boolean(
          (this.battle && this.battle.observers && this.battle.observers.has(oid)) ||
          (this.room && this.room.observers && this.room.observers.has(oid))
        );
        if (this.battle && !this.battle.ended && !isObserver && PVP_REP_MODES.has(prevRoomType)) {
          // Voluntary early PvP battle leave penalizes -5 Reputation (clamped 0..100)
          const nextRep = this.store.adjustReputation(this.account, -5);
          this.sendBulletin(`Bạn rời trận sớm: -5 Điểm Uy Tín (hiện tại: ${nextRep}/100).`, '#ffd700', 2);
        }
        if (this.battle && typeof this.battle.handlePlayerExit === 'function') {
          this.battle.handlePlayerExit(oid, exitType);
        } else {
          this.send('SceneMessage.NotifyExitBattle', {
            m_nErrId: 0,
            m_nSceneId: 0,
            m_nCharId: oid,
            m_exitType: exitType,
            m_isLook: isObserver ? 1 : 0,
          });
          if ((exitType === 0 || exitType === 3 || exitType === 1) && this.room) {
            this.manager.leaveRoom(this, exitType === 3);
          } else if (exitType === 2 && this.room && this.room.members.has(oid)) {
            const mem = this.room.members.get(oid);
            mem.inBattle = false;
            mem.ready = oid === this.room.hostOid;
            this.room.broadcast('RoomMessage.NotifyRoomOp', {
              m_roomOp: 103,
              m_nStartOid: oid,
              m_nTarget: oid,
            });
            if (mem.ready) {
              this.room.broadcast('RoomMessage.NotifyRoomOp', {
                m_roomOp: 2,
                m_nStartOid: oid,
                m_nTarget: oid,
              });
            }
          }
        }
        if (exitType === 1 && !isObserver && [2, 5, 6, 9, 11, 13, 100].includes(prevRoomType)) {
          this.manager.startMatchmaking(this, prevRoomType);
        }
        return;
      }

      default:
        if (process.env.DEBUG_PACKETS) {
          console.log(`[GATE] unhandled packet type=${type} (${shortName || 'raw'})`);
        }
    }
  }

  // ============================================================================
  // World Bootstrap (Full Phase 1 + Phase 2 State Sync)
  // ============================================================================
  enterWorld() {
    const acc = this.account;
    const eff = parseEffectiveHostPort(this.ws, this.manager.host, this.manager.port);
    const httpUrl = eff.origin;
    const s = acc.stats || { elo: 1500, eloSectionId: 11 };
    const now = nowSec();
    console.log(`[GATE] World enter: ${acc.username} (oid=${acc.accountOid})`);

    this.send('WorldMessage.WorldEnterConfirm', {
      m_account_oid: acc.accountOid,
      m_game_token: 123456,
    });

    this.send('CharMessage.NotifyCharData', {
      m_charData: buildCharBasic(acc),
      m_currency: acc.currency,
      m_queryUrl: httpUrl,
      m_technoVec: [
        Number(s.totalMatches || 0),
        Number(s.wins || 0),
        Number(s.losses || 0),
        Number(s.escapes || 0),
        Number(s.kills || 0),
        Number(s.deaths || 0),
        Number(s.assists || 0),
        0,
        Number(s.elo || 1500),
        Number(s.elo || 1500),
        Number(s.eloSectionId || 11),
        Number(s.preEloSectionId || s.eloSectionId || 11),
      ],
    });

    this._sendProtectPwdInfo();
    this._sendThew();
    this.send('CharMessage.NotifySyncSetting', { m_setting: acc.settingFlag || 0 });
    this.send('CharMessage.NotifyCharOption', { m_strOption: acc.optionJson });
    this.send('LeagueMessage.LeagueNotifyConfig', { m_websvc: httpUrl });

    // Tanks, Bags, Sprays, Honors, Helpers, Skin Chips, Tank Rents
    this.send('TankMessage.NotifyTankList', {
      m_tankVec: acc.tanks,
      m_notifyType: 1,
      m_contType: 0,
    });
    this.sendBags();
    this.sendRaw(1056, packPstr(acc.battleHelperUuid || ''));
    this.send('ItemMessage.NotifySprayList', { m_sprayList: acc.sprays || [1, 2, 3, 4, 5] });
    this.send('CharMessage.NotifyHonorList', { m_honorList: acc.honors || [], m_nOpType: 1 });
    this.send('CharMessage.NotifyHonor', {
      m_honorId: (acc.honorsWorn && acc.honorsWorn[0]) || acc.honorId || 0,
      m_honorId2: (acc.honorsWorn && acc.honorsWorn[1]) || 0,
      m_honorId3: (acc.honorsWorn && acc.honorsWorn[2]) || 0,
      m_honorId4: (acc.honorsWorn && acc.honorsWorn[3]) || 0,
    });
    this._sendSkinChips();
    this._sendTankRents();

    // Events, Sign-In, VIP, Cashback, First Charge, Limits, Mysterious Store, Mystical Tank
    this._sendSignIn();
    this._sendCashback();
    this._sendFirstCharge();
    this.send('VipMessage.NotifyVipChange', {
      m_nPoints: Math.max(0, Number(acc.vipPoints || 0)),
      m_nEnded: Math.max(0, Number(acc.vipEndTime || 0)),
      m_nAddTime: 0,
      m_nTodayAddPoints: Math.max(0, Number(acc.vipPointsAddToday || 0)),
      m_superVipEndTime: Math.max(0, Number(acc.superVipEndTime || 0)),
      m_superVipAddTime: 0,
    });
    this._sendLimits();
    this._sendActiveEvents();
    this._sendMysteriousBrief();
    this._sendRecommendTank();

    // Quests, Achievements, Stages, PVE Cities, Talents, Crystals, Mail, Friends, Guild
    this._sendQuests();
    this._sendAchievements();
    this._sendStages();
    this._sendStageProgress();
    this._sendPveCities();
    this.sendMailSummary();
    this.sendFriends();
    this._sendTalents();
    this._sendCrystals();
    this._sendGuildSnapshot();
    this._sendExpeditionState();
    this._sendMasterPrenticeBootstrap();
    this._sendWeeklyFreeTanks();
    this._sendFireBallTanks();

    // Phase 3: Seamless Mid-Battle Reconnect BEFORE notifying friends so friends see 4=InBattle (not 1=Lobby)
    const recon = this.manager.findReconnectableBattle(acc.accountOid);
    if (recon && recon.battle && !recon.battle.ended && typeof recon.battle.reattachPlayer === 'function') {
      this.manager.disconnectedBattleByOid.delete(acc.accountOid);
      this.battle = recon.battle;
      if (recon.room && recon.room.members.has(acc.accountOid)) {
        this.room = recon.room;
        recon.room.members.get(acc.accountOid).session = this;
        this.send('RoomMessage.EnterRoomOk', recon.room.toEnterRoomOk(this.store));
      }
      try {
        recon.battle.reattachPlayer(acc.accountOid, this);
        if (recon.battle.tanks && recon.battle.tanks.size > 0) {
          const tankPlayers = Array.from(recon.battle.tanks.values()).map((t) => ({
            accountOid: t.accountOid,
            isBot: Boolean(t.isBot),
            tank: t.tankInst || { m_tpltId: t.tankId, m_proficiencyVal: 0 },
          }));
          this.manager.sendTankRankBadges([this], tankPlayers);
        }
        this.manager.notifyFriendsOfStatus(acc);
        this.sendBulletin('Đã tự động kết nối lại trận đấu đang diễn ra!', '#66ff99', 2);
        console.log(`[RECONNECT] Reattached ${acc.username} (oid=${acc.accountOid}) to battle scene=${recon.battle.sceneId}`);
        return;
      } catch (err) {
        console.error(`[RECONNECT] Failed reattach oid=${acc.accountOid}:`, err && err.message ? err.message : err);
        this.battle = null;
      }
    }

    this.manager.notifyFriendsOfStatus(acc);

    this.sendBulletin(
      'Chào mừng đến BangBang Multiplayer! Vào Đấu Trường, Ghép Nhanh, Phụ Bản, Bí Cảnh, Boss Thế Giới hoặc Quân Đoàn.',
      '#66ff99',
      1
    );
  }

  sendCurrency() {
    this.send('CurrencyMessage.CharCurrencyAction', {
      m_flow: 1,
      m_reason: 1,
      m_currency: this.account.currency,
    });
  }

  _sendThew() {
    this.send('CharMessage.NotifyThew', {
      m_thew: Number(this.account.thew != null ? this.account.thew : 200),
      m_thewBuy: Number(this.account.thewBuy || 0),
      m_thewVip: Number(this.account.thewVip || 0),
    });
  }

  _sendProtectPwdInfo() {
    const pp = this.account.protectPwd || {};
    this.send('CharMessage.NotifyCharProtectInfo', {
      m_bHasPwd: pp.hash ? 1 : 0,
      m_nDelPwdTicket: Number(pp.delTicket || 0),
    });
  }

  sendBags() {
    const CHUNK_SIZE = 150;
    for (const contType of [2, 3, 4, 5, 6, 7, 9, 10]) {
      const list = this.store.getBag(this.account, contType) || [];
      if (list.length <= CHUNK_SIZE) {
        this.send('ItemMessage.NotifyItemList', {
          m_contType: contType,
          m_itemVec: list,
          m_notifyType: 1,
        });
      } else {
        for (let off = 0; off < list.length; off += CHUNK_SIZE) {
          this.send('ItemMessage.NotifyItemList', {
            m_contType: contType,
            m_itemVec: list.slice(off, off + CHUNK_SIZE),
            m_notifyType: off === 0 ? 1 : 5,
          });
        }
      }
    }
  }

  sendMailSummary() {
    const unread = (this.account.mails || []).filter((m) => m.state === 0).length;
    this.send('MailMessage.NotifyNoReadMailCount', { m_count: unread });
  }

  sendFriends() {
    const acc = this.account;
    const attentionVec = (acc.friends || []).map((uuid) => ({ m_friendUuid: uuid }));
    this.send('FriendMessage.NotifyRelationInit', {
      m_attentionVec: attentionVec,
      m_blackVec: acc.blacks || [],
    });

    const friendBriefs = [];
    const seenUuids = new Set();
    for (const uuid of acc.friends || []) {
      const fAcc = this.store.getAccountByUuid(uuid);
      if (fAcc && !seenUuids.has(fAcc.charUuid)) {
        seenUuids.add(fAcc.charUuid);
        friendBriefs.push(buildBuddyBrief(fAcc, this.manager.getOnlineSession(fAcc.accountOid), this.store));
      }
    }
    const allBriefs = friendBriefs.slice();
    for (const uuid of acc.blacks || []) {
      const bAcc = this.store.getAccountByUuid(uuid);
      if (bAcc && !seenUuids.has(bAcc.charUuid)) {
        seenUuids.add(bAcc.charUuid);
        allBriefs.push(buildBuddyBrief(bAcc, this.manager.getOnlineSession(bAcc.accountOid), this.store));
      }
    }
    this.send('FriendMessage.NotifyInitFriendData', { m_vecFriend: friendBriefs });
    if (allBriefs.length) {
      this.send('FriendMessage.NotifyRefreshFriendData', { m_vecData: allBriefs });
    }
    const applies = acc.friendApplies || [];
    this.send('FriendMessage.NotifyFriendApplyList', { m_applyList: applies });
    this.send('FriendMessage.NotifyFriendApplyCount', { m_applyCount: applies.length });
  }

  _getMaxTalentPoints() {
    return Math.max(1, Math.min(40, Number(this.account && this.account.level) || 1));
  }

  _sendTalents() {
    this.send('TalentMessage.NotifyTalentInfo', {
      talentPageVec: this.account.talentPages || [],
      talTotalPoint: this._getMaxTalentPoints(),
      buyPageCount: Math.max(0, (this.account.talentPages || []).length - 1),
    });
  }

  _sendCrystals() {
    const schemes = this.account.crystalSchemes || { '1': new Array(30).fill(0) };
    const entries = Object.entries(schemes);
    const buf1454 = Buffer.alloc(2 + entries.length * 124);
    buf1454.writeUInt16LE(entries.length, 0);
    let off = 2;
    for (const [idStr, slots] of entries) {
      buf1454.writeUInt32LE(Number(idStr) || 1, off);
      off += 4;
      for (let i = 0; i < 30; i++) {
        buf1454.writeUInt32LE(Number((slots && slots[i]) || 0) >>> 0, off);
        off += 4;
      }
    }
    this.sendRaw(1454, buf1454);

    const names = this.account.crystalNames || {};
    const nameEntries = Object.entries(names);
    const nameChunks = [Buffer.alloc(2)];
    nameChunks[0].writeUInt16LE(nameEntries.length, 0);
    for (const [idStr, nm] of nameEntries) {
      const tb = Buffer.from(String(nm || ''), 'utf8');
      const hdr = Buffer.alloc(6);
      hdr.writeUInt32LE(Number(idStr) || 1, 0);
      hdr.writeUInt16LE(tb.length, 4);
      nameChunks.push(hdr, tb);
    }
    this.sendRaw(1455, Buffer.concat(nameChunks));
    const cool = Buffer.alloc(4);
    cool.writeUInt32LE(Math.max(0, Number(this.account.crystalFreeAt || 0)) >>> 0, 0);
    this.sendRaw(1461, cool);
  }

  _sendPveCities() {
    // Fix #4: Send ALL 52 real PVE cities with persistent flags & grades (no .slice(0, 60))
    const infoVec = this.store.getPveCitiesSnapshot(this.account);
    this.send('ChapterMessage.NotifyCityInfoInit', { m_infoVec: infoVec });
  }

  _sendSignIn() {
    const parts = vnDateParts();
    const si = this.account.signIn || {};
    if (si.year !== parts.year || si.month !== parts.month) {
      si.year = parts.year;
      si.month = parts.month;
      si.flag = 0;
      si.vipFlag = 0;
      si.count = 0;
      si.stage = 0;
      this.account.signIn = si;
      this.store.scheduleSave();
    }
    this.send('CharMessage.NotifySignIn', {
      m_nSignInFlag: Number(si.flag || 0) >>> 0,
      m_nVipDoubleFlag: Number(si.vipFlag || 0) >>> 0,
      m_nYear: parts.year,
      m_nMonth: parts.month,
      m_nDay: parts.day,
      m_nSignInCount: Number(si.count || 0),
      m_nSignInStage: Number(si.stage || 0) >>> 0,
    });
  }

  _sendCashback() {
    const cb = this.account.cashback || { times: vnMidnightSec() + 86400 * 30, picked: vnMidnightSec() - 86400 };
    this.send('CharMessage.NotifyCashbackInfo', {
      m_cashback_times: Number(cb.times || 0),
      m_cashback_picked: Number(cb.picked || 0),
    });
  }

  _sendFirstCharge() {
    this.send('CharMessage.NotifyFirstCharge', {
      m_nChargeCount: Number(this.account.firstChargeCount || 0),
      m_nRate: 100,
      m_nMin: 10,
      m_nMax: 100000,
    });
  }

  _getVipLevel() {
    if (this.store && typeof this.store.computeVipLevel === 'function') {
      return this.store.computeVipLevel(this.account.vipPoints);
    }
    const pts = Number(this.account.vipPoints || 0);
    const thresholds = [10, 250, 500, 2000, 7000, 15000, 40000, 70000, 100000, 150000, 200000, 300000];
    let lv = 0;
    for (let i = 0; i < thresholds.length; i++) {
      if (pts >= thresholds[i]) lv = i + 1;
    }
    return lv;
  }

  _syncSkinFrames(onlyTankId = 0) {
    if (!this.store || typeof this.store.syncTankSkinFrameTypes !== 'function') return [];
    const updated = this.store.syncTankSkinFrameTypes(this.account, onlyTankId);
    if (updated.length > 0) {
      this.store.scheduleSave();
      const activeTank = this.store.getActiveTank(this.account);
      for (const t of updated) {
        this.send('TankMessage.UpdateTankInstance', { m_tankInst: t, m_opType: 10 });
        if (activeTank && t.m_tankUuid === activeTank.m_tankUuid) {
          this._broadcastRoomAppearance(t);
        }
      }
    }
    return updated;
  }

  _sendLimits() {
    if (typeof this.store.ensureDailyLimits === 'function') {
      this.store.ensureDailyLimits(this.account);
    }
    const lims = this.account.limits || {};
    const infos = Object.entries(lims).map(([id, cnt]) => ({
      m_nLimitId: Number(id),
      m_iCount: Number(cnt) || 0,
    }));
    this.send('CharMessage.NotifyLimitInfo', { m_infos: infos });
  }

  _sendActiveEvents() {
    const now = nowSec();
    const start = now - 3600;
    const dur = 86400 * 30;
    const wb = this.store.advanceWorldBoss();
    const wbStart = Math.floor((wb.startMs || Date.now()) / 1000);
    const wbDur = Math.max(60, Math.floor(((wb.endMs || Date.now() + 1800000) - (wb.startMs || Date.now())) / 1000));
    const wbState = wb.closedMs === null && wb.hp > 0 ? 2 : 1;

    // Activity IDs match /xml/ActivityTemplate_table.xml in http_api.js
    const actList = [
      { m_nActId: 1, m_nStartTime: start, m_nDurationTime: dur, m_state: 2 },
      { m_nActId: 2, m_nStartTime: start, m_nDurationTime: dur, m_state: 2 },
      { m_nActId: 3, m_nStartTime: start, m_nDurationTime: dur, m_state: 2 },
      { m_nActId: 4, m_nStartTime: start, m_nDurationTime: dur, m_state: 2 },
      { m_nActId: 8, m_nStartTime: wbStart, m_nDurationTime: wbDur, m_state: wbState },
      { m_nActId: 14, m_nStartTime: start, m_nDurationTime: dur, m_state: 2 },
      { m_nActId: 28, m_nStartTime: start, m_nDurationTime: dur, m_state: 2 },
      { m_nActId: 32, m_nStartTime: start, m_nDurationTime: dur, m_state: 2 },
      { m_nActId: 45, m_nStartTime: start, m_nDurationTime: dur, m_state: 2 },
      { m_nActId: 1070, m_nStartTime: start, m_nDurationTime: dur, m_state: 2 },
      { m_nActId: 1370, m_nStartTime: start, m_nDurationTime: dur, m_state: 2 },
      { m_nActId: 3001, m_nStartTime: start, m_nDurationTime: dur, m_state: 2 },
      { m_nActId: 99040, m_nStartTime: start, m_nDurationTime: dur, m_state: 2 },
    ];
    this.send('ActivityMessage.NotifyActInfoList', { m_actList: actList });
  }

  _sendSkinChips() {
    const chips = this.account.skinChips || {};
    const vec = Object.entries(chips).map(([sid, sch]) => ({
      m_nSkinId: Number(sid),
      m_nSchedule: Number(sch) || 0,
    }));
    this.send('TankMessage.NotifyTankSkinChipInfo', { m_vecChip: vec });
  }

  _sendTankRents() {
    const gd = this.manager.getGameData();
    const rows = gd && typeof gd.getTankRentList === 'function' ? gd.getTankRentList() : [];
    const payload = Buffer.from(JSON.stringify(Array.isArray(rows) ? rows : []), 'utf8');
    this.sendRaw(1157, payload);
  }

  _sendMysteriousBrief() {
    const ms = this.account.mysteriousStore || { lastUpdate: nowSec(), refreshCount: 0 };
    this.send('StoreMessage.NotifyStoreBrief', {
      m_ntoreType: 1,
      m_lastUpdate: Number(ms.lastUpdate || nowSec()),
      m_refreshCount: Number(ms.refreshCount || 0),
    });
  }

  _sendRecommendTank() {
    const gd = this.manager.getGameData();
    const list = gd && typeof gd.getMysticalShop === 'function' ? gd.getMysticalShop() : [];
    const arr = Array.isArray(list) ? list : [];
    const fullList = arr.filter(
      (r) =>
        r &&
        Number(r.tankId || r.nTankId) > 0 &&
        Number(r.giftId) > 0 &&
        Number(r.skin3SId) > 0 &&
        Number(r.skin2SId) > 0
    );
    const pool = fullList.length > 0 ? fullList : arr;
    const ownedPerm = new Set(
      (this.account.tanks || [])
        .filter((t) => Number(t.m_contType || 0) === 0)
        .map((t) => Number(t.m_tpltId || 0))
    );
    const unowned = pool.filter((r) => !ownedPerm.has(Number(r.tankId || r.nTankId || 0)));
    const dayIndex = Math.floor((nowSec() + 25200) / 86400);
    const pickPool = unowned.length > 0 ? unowned : pool;
    const chosen = pickPool.length > 0 ? pickPool[dayIndex % pickPool.length] : null;
    const tankId = Number((chosen && (chosen.tankId || chosen.nTankId)) || 10000001);
    this.send('TradeMessage.NotifyRecommendTankMessage', {
      m_tankId: tankId,
      m_recommendEndTime: nowSec() + 86400 * 7,
    });
  }

  _sendQuests() {
    this._syncBonfireQuests(false);
    const msSync = this.store.syncMilestoneQuests(this.account);
    if (msSync && msSync.changed) this.store.scheduleSave();
    const now = nowSec();
    const vec = Object.entries(this.account.quests || {}).map(([idStr, q]) => ({
      m_nId: Number(idStr),
      m_nState: Number(q.state || 2),
      m_nCheckCount: Number(q.count || 0),
      m_nAcceptTime: Number(q.acceptTime || now),
      m_nBeginTime: Number(q.beginTime || now - 3600),
      m_nEndTime: Number(q.endTime || now + 86400 * 30),
      m_nChangeTime: Number(q.changeTime || 0),
    }));
    this.send('QuestMessage.NotifyQuestList', { m_questVec: vec, m_type: 1 });
  }

  _syncAndEmitMilestoneQuests(extraUpdated = []) {
    const sync = this.store.syncMilestoneQuests(this.account);
    const byId = new Map();
    for (const item of Array.isArray(extraUpdated) ? extraUpdated : []) {
      if (item && item.id && item.q) byId.set(Number(item.id), item.q);
    }
    if (sync && Array.isArray(sync.updated)) {
      for (const item of sync.updated) {
        if (item && item.id && item.q) byId.set(Number(item.id), item.q);
      }
    }
    if (sync && sync.changed) this.store.scheduleSave();
    if (byId.size === 0) return;
    const now = nowSec();
    for (const [qid, q] of byId.entries()) {
      this.send('QuestMessage.NotifyQuestInfo', {
        m_questInfo: {
          m_nId: qid,
          m_nState: Number(q.state || 2),
          m_nCheckCount: Number(q.count || 0),
          m_nAcceptTime: Number(q.acceptTime || now),
          m_nBeginTime: Number(q.beginTime || now - 3600),
          m_nEndTime: Number(q.endTime || now + 86400 * 30),
          m_nChangeTime: Number(q.changeTime || 0),
        },
      });
    }
  }

  _sendAchievements() {
    const now = nowSec();
    const vec = Object.entries(this.account.achievements || {}).map(([idStr, a]) => ({
      m_nId: Number(idStr),
      m_nOpenTime: Number(a.openTime || now - 86400),
      m_nState: Number(a.state || 2),
      m_nCheckCount: Number(a.count || 0),
    }));
    this.send('QuestMessage.NotifyAcemList', { m_acemVec: vec });
  }

  _sendStages() {
    const st = this.account.stages || {};
    const reapedArr = Array.isArray(st.reaped) ? st.reaped : [];
    const cleared = st.cleared && typeof st.cleared === 'object' ? st.cleared : {};
    const gd = this.manager.getGameData();
    const fcCfg = gd && typeof gd.getFirstChargeAward === 'function' ? gd.getFirstChargeAward() : null;

    // 1. Active daily chest stage (700..706, quest.json thresholds [25,50,75,100,150,175,200])
    const activeStages = (this.store.staticCatalogs.quest && Array.isArray(this.store.staticCatalogs.quest.stages) && this.store.staticCatalogs.quest.stages.length > 0)
      ? this.store.staticCatalogs.quest.stages
      : [[700, 25, 2000401, 1], [701, 50, 2000402, 1], [702, 75, 2000403, 1], [703, 100, 2000404, 1], [704, 150, 2000405, 1], [705, 175, 2000406, 1], [706, 200, 2000407, 1]];
    const curFizz = Math.max(0, Number(this.account.iFizz || 0));
    const activeId = Number(st.activeStageId || 700);
    if (activeId > 706 || cleared['706']) {
      this.send('StageMessage.NotifyStageCleared', { m_nStage: 706, m_nCharLv: this.account.level });
    } else {
      const aRow = activeStages.find((r) => Number(r[0]) === activeId) || activeStages[Math.max(0, Math.min(activeStages.length - 1, activeId - 700))];
      const needFizz = aRow ? Number(aRow[1] || 25) : 25;
      const reaped = reapedArr.includes(activeId) ? 1 : 0;
      const canGet = !reaped && curFizz >= needFizz ? 1 : 0;
      this.send('StageMessage.NotifyStageReward', {
        m_nStage: activeId,
        m_bReward: canGet,
        m_nReaped: reaped,
        m_nNextTime: 0,
        m_nGetFlag: canGet,
        m_nStartLv: this.account.level,
        m_curStageVal: curFizz,
      });
    }

    // 2. Fair Roulette milestone stage (1000..1004 -> thresholds [20, 50, 80, 120, 180])
    const fairCfg = gd && typeof gd.getFairAwards === 'function' ? gd.getFairAwards() : null;
    const fairStages = fairCfg && Array.isArray(fairCfg.stages) ? fairCfg.stages : [];
    const fallbackFairSpins = [20, 50, 80, 120, 180];
    const rlteId = Math.max(1000, Math.min(1004, Number(st.rouletteStageId || 1000)));
    const fairRow = fairStages.find((s) => Number(s.stageId) === rlteId);
    const needFairSpins =
      fairRow && Number(fairRow.needSpins || fairRow.needCount || fairRow.count || 0) > 0
        ? Number(fairRow.needSpins || fairRow.needCount || fairRow.count)
        : fallbackFairSpins[rlteId - 1000] || 20;
    const curFairSpins = Math.max(0, Number(st.rouletteCount || 0));
    const rlteReaped = reapedArr.includes(rlteId) ? 1 : 0;
    const rlteCanGet = !rlteReaped && curFairSpins >= needFairSpins ? 1 : 0;
    // Keep sending NotifyStageReward(1004, m_nReaped: 1, m_curStageVal: curFairSpins) even after 1004 is reaped
    // so fair.gd retains the player's real spin count on the progress bar instead of resetting to 0!
    this.send('StageMessage.NotifyStageReward', {
      m_nStage: rlteId,
      m_bReward: rlteCanGet,
      m_nReaped: rlteReaped,
      m_nNextTime: 0,
      m_nGetFlag: rlteCanGet,
      m_nStartLv: this.account.level,
      m_curStageVal: curFairSpins,
    });

    // 3. First Charge stage (1400)
    // Only send NotifyStageReward(1400) once ready (m_bReward=1) or NotifyStageCleared(1400) when claimed;
    // omitting 1400 before recharge lets events.gd render clickable ef_go ("NHẬN QUÀ") instead of grey ef_get_off!
    if (st.firstChargeCleared || reapedArr.includes(1400) || cleared['1400']) {
      this.send('StageMessage.NotifyStageCleared', { m_nStage: 1400, m_nCharLv: this.account.level });
    } else {
      const fcReady = Number(this.account.firstChargeCount || 0) > 0 || Boolean(st.firstChargeReady);
      if (fcReady) {
        this.send('StageMessage.NotifyStageReward', {
          m_nStage: 1400,
          m_bReward: 1,
          m_nReaped: 0,
          m_nNextTime: 0,
          m_nGetFlag: 1,
          m_nStartLv: this.account.level,
          m_curStageVal: Number(this.account.totalChargeCash || 0),
        });
      }
    }

    // 4. Accumulate Recharge stage (1500..1507) + progress (type 15)
    const accumList = fcCfg && Array.isArray(fcCfg.accumAwards) ? fcCfg.accumAwards : [];
    const accumId = Number(st.accumStageId || 1500);
    const totalCharge = Number(this.account.totalChargeCash || 0);
    if (accumId > 1507 || cleared['1507']) {
      this.send('StageMessage.NotifyStageCleared', { m_nStage: 1507, m_nCharLv: this.account.level });
    } else {
      const accumRow = accumList.find((r) => Number(r.awardId) === accumId);
      const fallbackNeeds = [2000, 5000, 10000, 20000, 50000, 100000, 200000, 500000];
      const needCash = accumRow ? Number(accumRow.needCash || 2000) : (fallbackNeeds[accumId - 1500] || 2000);
      const accumReady = totalCharge >= needCash && !reapedArr.includes(accumId);
      this.send('StageMessage.NotifyStageReward', {
        m_nStage: accumId,
        m_bReward: accumReady ? 1 : 0,
        m_nReaped: reapedArr.includes(accumId) ? 1 : 0,
        m_nNextTime: 0,
        m_nGetFlag: accumReady ? 1 : 0,
        m_nStartLv: this.account.level,
        m_curStageVal: totalCharge,
      });
      this.send('StageMessage.NotifyStageProgress', {
        m_stage: 15,
        m_now: [totalCharge],
        m_max: [needCash],
      });
    }

    // 5. VIP Level Gift stage (1600..1611 — respect st.vipLevelStageId floor so starter VIP7 never triggers VIP1..7 popup storm)
    const curVip = this._getVipLevel();
    const minVipStage = Math.max(1600, Number(st.vipLevelStageId || 1600));
    let vipStageId = 0;
    if (!cleared['1611']) {
      for (let s = minVipStage; s <= 1611; s++) {
        if (!reapedArr.includes(s) && !cleared[String(s)]) {
          vipStageId = s;
          break;
        }
      }
    }
    if (vipStageId === 0) {
      this.send('StageMessage.NotifyStageCleared', { m_nStage: 1611, m_nCharLv: this.account.level });
    } else {
      const needVip = vipStageId - 1600 + 1;
      const vipReady = curVip >= needVip;
      this.send('StageMessage.NotifyStageReward', {
        m_nStage: vipStageId,
        m_bReward: vipReady ? 1 : 0,
        m_nReaped: 0,
        m_nNextTime: 0,
        m_nGetFlag: vipReady ? 1 : 0,
        m_nStartLv: this.account.level,
        m_curStageVal: curVip,
      });
    }

    // 6. Newbie Login 10-Stage Chain (1800..1809, newbie_login.gd:26-28, TYPE=18)
    const newbieDaysReq = [1, 2, 3, 4, 5, 6, 7, 14, 21, 30];
    const newbieId = Number(st.newbieStageId || 1800);
    const loginDays = Math.max(1, Number(st.newbieLoginDays || 1));
    if (newbieId > 1809 || cleared['1809']) {
      this.send('StageMessage.NotifyStageCleared', { m_nStage: 1809, m_nCharLv: this.account.level });
    } else {
      const reqDay = newbieDaysReq[newbieId - 1800] || 1;
      const nbReady = loginDays >= reqDay && !reapedArr.includes(newbieId);
      this.send('StageMessage.NotifyStageReward', {
        m_nStage: newbieId,
        m_bReward: nbReady ? 1 : 0,
        m_nReaped: reapedArr.includes(newbieId) ? 1 : 0,
        m_nNextTime: 0,
        m_nGetFlag: nbReady ? 1 : 0,
        m_nStartLv: this.account.level,
        m_curStageVal: loginDays,
      });
      this.send('StageMessage.NotifyStageProgress', {
        m_stage: 18,
        m_now: [loginDays],
        m_max: [reqDay],
      });
    }

    // 7. Return Gift stage (800, return_gift.gd:9)
    if (st.returnStageCleared || reapedArr.includes(800) || cleared['800']) {
      this.send('StageMessage.NotifyStageCleared', { m_nStage: 800, m_nCharLv: this.account.level });
    } else {
      this.send('StageMessage.NotifyStageReward', {
        m_nStage: 800,
        m_bReward: 1,
        m_nReaped: 0,
        m_nNextTime: 0,
        m_nGetFlag: 1,
        m_nStartLv: this.account.level,
        m_curStageVal: 1,
      });
    }
  }

  _sendStageProgress() {
    const drops = (this.account.stages && Array.isArray(this.account.stages.dailyDrops))
      ? this.account.stages.dailyDrops.slice(0, 5)
      : [0, 0, 0, 0, 0];
    while (drops.length < 5) drops.push(0);
    this.send('StageMessage.NotifyStageProgress', {
      m_stage: STAGE_DROPS_ID,
      m_now: drops,
      m_max: [3, 3, 3, 3, 3],
    });
  }

  _getBonfireThresholds() {
    const th = (this.store && this.store.bonfire && Array.isArray(this.store.bonfire.stageThresholds))
      ? this.store.bonfire.stageThresholds
      : [2400, 7200, 12000, 16800];
    return {
      '7101': Number(th[0] || 2400),
      '7103': Number(th[1] || 7200),
      '7105': Number(th[2] || 12000),
      '7107': Number(th[3] || 16800),
    };
  }

  _syncBonfireQuests(emit = true) {
    const acc = this.account;
    if (!acc || !acc.quests) return;
    const thresholds = this._getBonfireThresholds();
    const total = Math.max(0, Number((this.store && this.store.bonfire && this.store.bonfire.totalCount) || 0));
    const doneSet = new Set(Array.isArray(acc.completedQuests) ? acc.completedQuests.map((x) => Number(x)) : []);
    const now = nowSec();
    let changed = false;
    for (const idStr of ['7101', '7103', '7105', '7107']) {
      const qid = Number(idStr);
      const target = thresholds[idStr];
      let q = acc.quests[idStr];
      if (!q) {
        q = {
          id: qid,
          state: doneSet.has(qid) ? 4 : total >= target ? 3 : 2,
          count: total,
          need: target,
          acceptTime: now,
          beginTime: now - 3600,
          endTime: now + 86400 * 30,
          changeTime: 0,
        };
        acc.quests[idStr] = q;
        changed = true;
      } else {
        const prevState = Number(q.state || 2);
        const prevCount = Number(q.count || 0);
        q.need = target;
        if (doneSet.has(qid)) {
          q.state = 4;
          q.count = total;
        } else if (prevState === 2 || prevState === 3) {
          q.count = total;
          if (total >= target) q.state = 3;
        }
        if (q.state !== prevState || q.count !== prevCount) changed = true;
      }
      if (emit) {
        this.send('QuestMessage.NotifyQuestInfo', {
          m_questInfo: {
            m_nId: qid,
            m_nState: q.state,
            m_nCheckCount: q.count,
            m_nAcceptTime: q.acceptTime || now,
            m_nBeginTime: q.beginTime || now - 3600,
            m_nEndTime: q.endTime || now + 86400 * 30,
            m_nChangeTime: q.changeTime || 0,
          },
        });
      }
    }
    if (changed) this.store.scheduleSave();
  }

  // ---- Quest & Achievement Auto-Progress Hook ----
  _trackQuestProgress(eventKind, delta = 1) {
    const acc = this.account;
    if (!acc || !acc.quests) return;
    const kind = String(eventKind || '');
    if (kind === 'bonfire') {
      this._syncBonfireQuests();
      return;
    }
    const catalog = (this.store.staticCatalogs.quest && this.store.staticCatalogs.quest.quests) || {};
    let changed = false;
    for (const [idStr, q] of Object.entries(acc.quests)) {
      if (!q || Number(q.state) !== 2) continue;
      if (['7101', '7103', '7105', '7107'].includes(idStr)) continue;
      // Match quest category against event kind so unrelated UI opens don't complete combat/upgrade quests
      const row = catalog[idStr];
      const checkType = Array.isArray(row) ? Number(row[12] || 0) : 0;
      if ([19, 24, 36, 37, 64, 65, 66].includes(checkType)) continue;
      const qType = Array.isArray(row) ? Number(row[0] || 0) : 0;
      const qTitle = Array.isArray(row) ? `${String(row[1] || '')} ${String(row[2] || '')}`.toLowerCase() : '';
      if (kind.startsWith('ui_')) {
        const isUiQuest = qType === 1 || /mở|xem|giao diện|cửa hàng|túi|ga-ra|garage|shop/.test(qTitle);
        if (!isUiQuest) continue;
      } else if (kind === 'buy_goods') {
        const isBuyQuest = /mua|cửa hàng|shop|tiêu|vật phẩm/.test(qTitle);
        if (!isBuyQuest && qType !== 2) continue;
      } else if (kind === 'upgrade_tank' || kind === 'strengthen_tank') {
        const isUpQuest = /nâng|cường|tank|xe|tăng/.test(qTitle);
        if (!isUpQuest && qType !== 2) continue;
      }
      const target = Array.isArray(row) && Number(row[4]) > 0 ? Number(row[4]) : 1;
      q.count = Math.min(target, Number(q.count || 0) + delta);
      if (q.count >= target) q.state = 3;
      changed = true;
      this.send('QuestMessage.NotifyQuestInfo', {
        m_questInfo: {
          m_nId: Number(idStr),
          m_nState: q.state,
          m_nCheckCount: q.count,
          m_nAcceptTime: q.acceptTime || nowSec(),
          m_nBeginTime: q.beginTime || nowSec() - 3600,
          m_nEndTime: q.endTime || nowSec() + 86400 * 30,
          m_nChangeTime: q.changeTime || 0,
        },
      });
    }
    if (changed) this.store.scheduleSave();
  }

  // ============================================================================
  // Progression, Quests, Stages, Sign-In, Cashback, Roulette, Bonfire, Store
  // ============================================================================
  _handleQuestOpenUI(uiType) {
    this._trackQuestProgress(`ui_${uiType}`, 1);
  }

  _handleCompleteQuest(questId, choice) {
    const q = this.account.quests && this.account.quests[String(questId)];
    if (!q || Number(q.state) !== 3) {
      this.sendRaw(1254, packU32(questId));
      return;
    }
    const isBonfireQuest = [7101, 7103, 7105, 7107].includes(Number(questId));
    if (isBonfireQuest) {
      // Keep bonfire quest with state=4 so bonfire.gd:364 displays the "Đã nhận" stamp!
      q.state = 4;
      q.count = Math.max(Number(q.count || 0), Number((this.store.bonfire && this.store.bonfire.totalCount) || 0));
    } else {
      delete this.account.quests[String(questId)];
    }
    if (!Array.isArray(this.account.completedQuests)) this.account.completedQuests = [];
    if (!this.account.completedQuests.includes(questId)) this.account.completedQuests.push(questId);

    const gd = this.manager.getGameData();
    const qMeta = gd && typeof gd.getQuest === 'function' ? gd.getQuest(questId) : null;
    const catalog = (this.store.staticCatalogs.quest && this.store.staticCatalogs.quest.quests) || {};
    const row = catalog[String(questId)];

    // quest.json row layout: [0]=type,[1]=title,[2]=desc,[3]=checkDesc,[4]=checkCount,[5]=fizz,[6]=exp,[7]=gold,[8]=gift,[9]=thew,[10]=items
    const expGain = qMeta
      ? Math.max(0, Number(qMeta.rewardExp || 0))
      : Array.isArray(row)
      ? Math.max(0, Number(row[6] || 0))
      : 400;
    const goldGain = qMeta
      ? Math.max(0, Number(qMeta.rewardGolden || 0))
      : Array.isArray(row)
      ? Math.max(0, Number(row[7] || 0))
      : 2500;
    const giftGain = qMeta
      ? Math.max(0, Number(qMeta.rewardGift || 0))
      : Array.isArray(row)
      ? Math.max(0, Number(row[8] || 0))
      : 0;
    const thewGain = qMeta
      ? Math.max(0, Number(qMeta.rewardThew || qMeta.thew || 0))
      : Array.isArray(row)
      ? Math.max(0, Number(row[9] || 0))
      : 0;
    const fizzGain =
      qMeta && Number(qMeta.fizz) > 0
        ? Number(qMeta.fizz)
        : Array.isArray(row) && Number(row[5]) > 0
        ? Number(row[5])
        : isBonfireQuest
        ? 0
        : 15;

    if (goldGain > 0) this.account.currency.m_iGolden = (Number(this.account.currency.m_iGolden) || 0) + goldGain;
    if (giftGain > 0) this.account.currency.m_iSilver = (Number(this.account.currency.m_iSilver) || 0) + giftGain;
    if (thewGain > 0) this.account.thew = Math.min(999, (Number(this.account.thew) || 0) + thewGain);
    if (fizzGain > 0) {
      this.account.iFizz = Math.min(500, (Number(this.account.iFizz) || 0) + fizzGain);
      this.account.iWeekFizz = (Number(this.account.iWeekFizz) || 0) + fizzGain;
    }
    const expRes = expGain > 0 ? this.store.addExp(this.account, expGain) : { leveledUp: false };

    const grantedItems = [];
    let metaItems = qMeta && Array.isArray(qMeta.items) && qMeta.items.length > 0 ? qMeta.items : [];
    if (metaItems.length === 0 && Array.isArray(row) && Array.isArray(row[10]) && row[10].length > 0) {
      metaItems = row[10]
        .filter((pair) => Array.isArray(pair) && Number(pair[0]) > 0)
        .map((pair) => ({ itemId: Number(pair[0]), count: Math.max(1, Number(pair[1] || 1)) }));
    }
    for (const it of metaItems) {
      const tid = Number(it.itemId || it.id || 0);
      const cnt = Math.max(1, Number(it.count || 1));
      if (tid > 0) {
        const cont = this.store.resolveItemContainer(tid, 2);
        const inst = this.store.addItem(this.account, cont, tid, cnt);
        this.send('ItemMessage.UpdateItemInstance', { m_contType: cont, m_item: inst });
        grantedItems.push({ m_itemId: tid, m_count: cnt });
      }
    }

    const choiceId = Number(choice) || 0;
    if (choiceId > 0 && !grantedItems.some((g) => g.m_itemId === choiceId)) {
      const validItem =
        (gd && typeof gd.getItem === 'function' && gd.getItem(choiceId)) ||
        (this.store.staticCatalogs.bag && this.store.staticCatalogs.bag.items && this.store.staticCatalogs.bag.items[String(choiceId)]);
      if (validItem) {
        const cont = this.store.resolveItemContainer(choiceId, 2);
        const inst = this.store.addItem(this.account, cont, choiceId, 1);
        this.send('ItemMessage.UpdateItemInstance', { m_contType: cont, m_item: inst });
        grantedItems.push({ m_itemId: choiceId, m_count: 1 });
      }
    }

    // Chain next main quest if this was a main quest (type === 3)
    let chainedQuest = null;
    if (qMeta && Number(qMeta.type) === 3 && gd && typeof gd.getQuests === 'function') {
      const allQuests = gd.getQuests() || [];
      const doneSet = new Set(this.account.completedQuests || []);
      const nextMain =
        allQuests.find(
          (cand) =>
            cand &&
            Number(cand.type) === 3 &&
            Number(cand.preId || cand.preQuestId || 0) === questId &&
            !this.account.quests[String(cand.id)] &&
            !doneSet.has(Number(cand.id))
        ) ||
        allQuests.find(
          (cand) =>
            cand &&
            Number(cand.type) === 3 &&
            Number(cand.id) > questId &&
            Number(cand.levelMin || 1) <= Number(this.account.level || 1) &&
            !this.account.quests[String(cand.id)] &&
            !doneSet.has(Number(cand.id))
        );
      if (nextMain) {
        const now = nowSec();
        const entry = {
          id: Number(nextMain.id),
          state: 2,
          count: 0,
          need: Math.max(1, Number(nextMain.checkCount || 1)),
          acceptTime: now,
          beginTime: now,
          endTime: now + 86400 * 30,
          changeTime: now,
        };
        this.account.quests[String(nextMain.id)] = entry;
        chainedQuest = entry;
      }
    }

    this.store.scheduleSave();

    if (isBonfireQuest) {
      this.send('QuestMessage.NotifyQuestInfo', {
        m_questInfo: {
          m_nId: Number(questId),
          m_nState: 4,
          m_nCheckCount: q.count,
          m_nAcceptTime: q.acceptTime || nowSec(),
          m_nBeginTime: q.beginTime || nowSec() - 3600,
          m_nEndTime: q.endTime || nowSec() + 86400 * 30,
          m_nChangeTime: q.changeTime || 0,
        },
      });
    } else {
      this.send('QuestMessage.NotifyDeleteQuest', { m_questIdVec: [questId] });
    }
    if (chainedQuest) {
      this.store.syncMilestoneQuests(this.account);
      this.send('QuestMessage.NotifyQuestInfo', {
        m_questInfo: {
          m_nId: chainedQuest.id,
          m_nState: Number(chainedQuest.state || 2),
          m_nCheckCount: Number(chainedQuest.count || 0),
          m_nAcceptTime: chainedQuest.acceptTime,
          m_nBeginTime: chainedQuest.beginTime,
          m_nEndTime: chainedQuest.endTime,
          m_nChangeTime: chainedQuest.changeTime,
        },
      });
    }
    this.sendCurrency();
    if (thewGain > 0) this._sendThew();
    if (expGain > 0) {
      this.send('CharMessage.NotifyCharExp', { m_nExp: this.account.exp, m_iAddExp: expGain, m_type: 1 });
      if (expRes.leveledUp) {
        this.send('CharMessage.NotifyAddLevel', { m_nChar: this.account.accountOid, m_nLevel: this.account.level, m_type: 1 });
      }
    }
    if (expRes.leveledUp || (Array.isArray(expRes.updatedQuests) && expRes.updatedQuests.length > 0)) {
      this._syncAndEmitMilestoneQuests(expRes.updatedQuests || []);
    }
    this._sendStages();
    this.send('ItemMessage.NotifySettleAward', {
      m_opType: 3,
      m_info: {
        m_cash: 0,
        m_gift: giftGain,
        m_golden: goldGain,
        m_glory: 0,
        m_settleItemVec: grantedItems.length ? [{ m_nType: 0, m_itemVec: grantedItems }] : [],
        m_tankVec: [],
        m_exp: expGain,
        m_fizz: fizzGain,
      },
      m_isShow: 1,
      m_nExtInfo: questId,
    });
  }

  _handleRandQuestSwitchRaw(body) {
    if (!body || body.length < 4) return;
    const oldId = body.readUInt32LE(0);
    if (!this.account.quests || !this.account.quests[String(oldId)]) return;
    if (!this.account.limits || typeof this.account.limits !== 'object') this.account.limits = {};
    const usedRefreshes = Number(this.account.limits['240'] || 0);
    if (usedRefreshes >= 3) {
      this.sendBulletin('Bạn đã dùng hết 3 lượt làm mới nhiệm vụ ngày hôm nay.', '#ffd700', 2);
      return;
    }

    const gd = this.manager.getGameData();
    const catalog = (this.store.staticCatalogs.quest && this.store.staticCatalogs.quest.quests) || {};
    const oldMeta = gd && typeof gd.getQuest === 'function' ? gd.getQuest(oldId) : null;
    const oldRow = catalog[String(oldId)];
    const oldType = oldMeta ? Number(oldMeta.type || 0) : Array.isArray(oldRow) ? Number(oldRow[0] || 0) : 0;
    const RAND_SELECT_TYPES = [35, 37, 38, 39, 40];

    const allQuests = gd && typeof gd.getQuests === 'function' ? gd.getQuests() || [] : [];
    let candidates = [];
    if (oldType > 0 && allQuests.length > 0) {
      candidates = allQuests
        .filter((q) => q && Number(q.type) === oldType && Number(q.id) !== oldId && !this.account.quests[String(q.id)])
        .map((q) => Number(q.id));
    }
    if (candidates.length === 0 && oldType > 0) {
      candidates = Object.entries(catalog)
        .filter(([k, r]) => Number(k) !== oldId && !this.account.quests[k] && Array.isArray(r) && Number(r[0]) === oldType)
        .map(([k]) => Number(k));
    }
    if (candidates.length === 0 && allQuests.length > 0) {
      candidates = allQuests
        .filter((q) => q && RAND_SELECT_TYPES.includes(Number(q.type)) && Number(q.id) !== oldId && !this.account.quests[String(q.id)])
        .map((q) => Number(q.id));
    }
    if (candidates.length === 0) {
      candidates = Object.keys(catalog)
        .map((k) => Number(k))
        .filter((id) => id > 0 && !this.account.quests[String(id)] && id !== oldId);
    }
    if (!candidates.length) return;

    const newId = candidates[Math.floor(Math.random() * candidates.length)];
    const newMeta = gd && typeof gd.getQuest === 'function' ? gd.getQuest(newId) : null;
    delete this.account.quests[String(oldId)];
    const now = nowSec();
    this.account.quests[String(newId)] = {
      id: newId,
      state: 2,
      count: 0,
      need: Math.max(1, Number((newMeta && newMeta.checkCount) || 1)),
      acceptTime: now,
      beginTime: now,
      endTime: now + 86400 * 30,
      changeTime: now,
    };
    this.account.limits['240'] = usedRefreshes + 1;
    this.store.scheduleSave();
    this._sendLimits();
    this.send('QuestMessage.NotifyDeleteQuest', { m_questIdVec: [oldId] });
    this.send('QuestMessage.NotifyQuestInfo', {
      m_questInfo: {
        m_nId: newId,
        m_nState: 2,
        m_nCheckCount: 0,
        m_nAcceptTime: now,
        m_nBeginTime: now,
        m_nEndTime: now + 86400 * 30,
        m_nChangeTime: now,
      },
    });
  }

  _handleReapStage(stageId, show) {
    if (!stageId) return;
    const st = this.account.stages;
    if (!Array.isArray(st.reaped)) st.reaped = [];
    if (!st.cleared || typeof st.cleared !== 'object') st.cleared = {};

    // Client events.gd:592 & fair.gd:830: m_nResult 0 = OK, 1 = ALREADY CLAIMED, 2 = NOT ELIGIBLE
    if (st.reaped.includes(stageId) || st.cleared[String(stageId)]) {
      this.send('StageMessage.NotifyStageReapResult', { m_nResult: 1, m_nStage: stageId });
      return;
    }

    const gd = this.manager.getGameData();
    const fcCfg = gd && typeof gd.getFirstChargeAward === 'function' ? gd.getFirstChargeAward() : null;
    let cashGain = 0;
    let goldGain = 5000;
    let giftGain = 0;
    let expGain = 500;
    const rewardItems = [];
    let isCleared = false;

    if (stageId === 1400) {
      // First-Charge reward: Trứng tank ngẫu nhiên (2003104), Tinh Linh Vu Độc (4440006), Thẻ Vip Tuần (2200002), 200 xu khóa (2002050)
      const ready = Number(this.account.firstChargeCount || 0) > 0 || Boolean(st.firstChargeReady);
      if (!ready) {
        this.send('StageMessage.NotifyStageReapResult', { m_nResult: 2, m_nStage: stageId });
        return;
      }
      goldGain = 20000;
      giftGain = 200;
      const fcItems =
        fcCfg && Array.isArray(fcCfg.items) && fcCfg.items.length > 0
          ? fcCfg.items
          : [
              { itemId: 2003104, count: 1 },
              { itemId: 4440006, count: 1 },
              { itemId: 2200002, count: 1 },
              { itemId: 2002050, count: 1 },
            ];
      for (const it of fcItems) rewardItems.push({ itemId: Number(it.itemId), count: Math.max(1, Number(it.count || 1)) });
      st.firstChargeCleared = true;
      st.cleared['1400'] = this.account.level;
      isCleared = true;
    } else if (stageId >= 1500 && stageId <= 1507) {
      // Accumulate Recharge milestone (enforce strict sequential order)
      const expectedAccum = Math.max(1500, Math.min(1507, Number(st.accumStageId || 1500)));
      if (stageId !== expectedAccum) {
        this.send('StageMessage.NotifyStageReapResult', { m_nResult: stageId < expectedAccum ? 1 : 2, m_nStage: stageId });
        return;
      }
      const accumList = fcCfg && Array.isArray(fcCfg.accumAwards) ? fcCfg.accumAwards : [];
      const row = accumList.find((r) => Number(r.awardId) === stageId);
      const fallbackNeeds = [2000, 5000, 10000, 20000, 50000, 100000, 200000, 500000];
      const needCash = row ? Number(row.needCash || 2000) : (fallbackNeeds[stageId - 1500] || 2000);
      if (Number(this.account.totalChargeCash || 0) < needCash) {
        this.send('StageMessage.NotifyStageReapResult', { m_nResult: 2, m_nStage: stageId });
        return;
      }
      goldGain = 15000;
      giftGain = 500;
      if (row && Array.isArray(row.items) && row.items.length > 0) {
        for (const it of row.items) rewardItems.push({ itemId: Number(it.itemId), count: Math.max(1, Number(it.count || 1)) });
      } else {
        rewardItems.push({ itemId: 2600004, count: 5 });
      }
      if (stageId < 1507) {
        st.accumStageId = stageId + 1;
      } else {
        st.accumStageId = 1508;
        st.cleared[String(stageId)] = this.account.level;
        isCleared = true;
      }
    } else if (stageId >= 1600 && stageId <= 1611) {
      // VIP Level gift stage: claimable in any order for any needVip <= player VIP level
      const needVip = stageId - 1600 + 1;
      if (this._getVipLevel() < needVip) {
        this.send('StageMessage.NotifyStageReapResult', { m_nResult: 2, m_nStage: stageId });
        return;
      }
      const vipTpl = gd && typeof gd.getVipLevel === 'function' ? gd.getVipLevel(needVip) : null;
      const levelGiftBoxId = 2001120 + Math.min(10, needVip);
      const fallbackGiftBoxId = vipTpl && Number(vipTpl.vipGift) > 0 ? Number(vipTpl.vipGift) : 0;
      const boxOpened =
        (gd && typeof gd.openItemBox === 'function' && gd.openItemBox(levelGiftBoxId, 0)) ||
        (fallbackGiftBoxId > 0 && gd && typeof gd.openItemBox === 'function' && gd.openItemBox(fallbackGiftBoxId, 0)) ||
        null;
      if (boxOpened && boxOpened.ok) {
        goldGain = Math.max(0, Number(boxOpened.golden || 0));
        giftGain = Math.max(0, Number(boxOpened.silver || 0));
        expGain = Math.max(0, Number(boxOpened.exp || 0));
        for (const it of Array.isArray(boxOpened.items) ? boxOpened.items : []) {
          const tid = Number(it.itemId || it.id || 0);
          const cnt = Math.max(1, Number(it.count || 1));
          if (tid > 0) rewardItems.push({ itemId: tid, count: cnt });
        }
      } else if (fallbackGiftBoxId > 0) {
        goldGain = 0;
        giftGain = 0;
        expGain = 0;
        rewardItems.push({ itemId: fallbackGiftBoxId, count: 1 });
      } else {
        goldGain = 12500 * needVip;
        giftGain = 0;
        expGain = 0;
        rewardItems.push({ itemId: 3000153, count: 5 * needVip });
      }
      const nextReaped = new Set(st.reaped || []);
      nextReaped.add(stageId);
      const minVipFloor = Math.max(1600, Number(st.vipLevelStageId || 1600));
      let nextLowest = 1612;
      for (let s = minVipFloor; s <= 1611; s++) {
        if (!nextReaped.has(s) && !st.cleared[String(s)]) {
          nextLowest = s;
          break;
        }
      }
      st.vipLevelStageId = Math.max(minVipFloor, nextLowest);
      if (st.vipLevelStageId > 1611) {
        st.cleared['1611'] = this.account.level;
        isCleared = true;
      }
    } else if (stageId >= 1800 && stageId <= 1809) {
      // Newbie Login 10-Stage Chain (newbie_atlas.gd::STAGES)
      const newbieTable = {
        1800: { need: 1, gold: 10000, gift: 20, items: [[2004595, 1], [3000147, 2], [3000001, 50], [3000051, 50]] },
        1801: { need: 2, gold: 20000, gift: 40, items: [[2600004, 3], [3700002, 10], [3000051, 50], [3000001, 50]] },
        1802: { need: 3, gold: 30000, gift: 60, items: [[2200002, 1], [3700003, 10], [3000003, 50], [3000052, 50]] },
        1803: { need: 4, gold: 50000, gift: 80, items: [[4400002, 1], [3000147, 2], [3000003, 100], [3000052, 100]] },
        1804: { need: 5, gold: 100000, gift: 100, items: [[3800001, 5], [3700004, 5], [3000148, 3], [3000053, 75]] },
        1805: { need: 6, gold: 150000, gift: 0, items: [[3000148, 1], [4400002, 2], [2700002, 5], [3700004, 5], [3000147, 3]] },
        1806: { need: 7, gold: 200000, gift: 0, items: [[2000003, 1], [3000151, 10], [3000148, 3], [3000053, 50], [3000004, 50]] },
        1807: { need: 14, gold: 300000, gift: 0, items: [[2004596, 1], [2900005, 1], [3000160, 5], [3000053, 75], [3000004, 75]] },
        1808: { need: 21, gold: 400000, gift: 200, items: [[2004597, 1], [3000148, 3], [3000156, 5], [3000005, 50]] },
        1809: { need: 30, gold: 500000, gift: 0, items: [[2003042, 1], [3700008, 1], [3800003, 5], [2700002, 20], [3000054, 75]] },
      };
      const nb = newbieTable[stageId] || newbieTable[1800];
      const loginDays = Math.max(1, Number(st.newbieLoginDays || 1));
      if (loginDays < nb.need) {
        this.send('StageMessage.NotifyStageReapResult', { m_nResult: 2, m_nStage: stageId });
        return;
      }
      goldGain = nb.gold;
      giftGain = nb.gift;
      for (const [iid, cnt] of nb.items) rewardItems.push({ itemId: iid, count: cnt });
      if (stageId < 1809) {
        st.newbieStageId = stageId + 1;
      } else {
        st.newbieStageId = 1810;
        st.cleared['1809'] = this.account.level;
        isCleared = true;
      }
    } else if (stageId === 800) {
      // Return Gift (return_gift.gd:9)
      goldGain = 20000;
      giftGain = 500;
      rewardItems.push({ itemId: 2600004, count: 5 }, { itemId: 3000151, count: 10 });
      st.returnStageCleared = true;
      st.cleared['800'] = this.account.level;
      isCleared = true;
    } else if (stageId === st.activeStageId || (stageId >= 700 && stageId <= 706)) {
      const activeStages = (this.store.staticCatalogs.quest && Array.isArray(this.store.staticCatalogs.quest.stages) && this.store.staticCatalogs.quest.stages.length > 0)
        ? this.store.staticCatalogs.quest.stages
        : [[700, 25, 2000401, 1], [701, 50, 2000402, 1], [702, 75, 2000403, 1], [703, 100, 2000404, 1], [704, 150, 2000405, 1], [705, 175, 2000406, 1], [706, 200, 2000407, 1]];
      const idx = Math.max(0, Math.min(activeStages.length - 1, stageId - 700));
      const row = activeStages.find((r) => Number(r[0]) === stageId) || activeStages[idx];
      const needFizz = row ? Number(row[1] || 25) : 25;
      if (Number(this.account.iFizz || 0) < needFizz) {
        this.send('StageMessage.NotifyStageReapResult', { m_nResult: 2, m_nStage: stageId });
        return;
      }
      goldGain = 0;
      giftGain = 0;
      expGain = 0;
      const boxId = row ? Number(row[2] || (2000401 + idx)) : 2000401 + idx;
      const boxCnt = row ? Math.max(1, Number(row[3] || 1)) : 1;
      rewardItems.push({ itemId: boxId, count: boxCnt });
      if (stageId >= 700 && stageId < 706) {
        st.activeStageId = stageId + 1;
      } else {
        st.activeStageId = 707;
        st.cleared[String(stageId)] = this.account.level;
        isCleared = true;
      }
    } else if (stageId >= 1000 && stageId <= 1004) {
      const expectedStage = Math.max(1000, Math.min(1004, Number(st.rouletteStageId || 1000)));
      if (stageId !== expectedStage) {
        this.send('StageMessage.NotifyStageReapResult', { m_nResult: stageId < expectedStage ? 1 : 2, m_nStage: stageId });
        return;
      }
      const fairCfg = gd && typeof gd.getFairAwards === 'function' ? gd.getFairAwards() : null;
      const fairStages = fairCfg && Array.isArray(fairCfg.stages) ? fairCfg.stages : [];
      const matched = fairStages.find((s) => Number(s.stageId) === stageId);
      const fallbackSpins = [20, 50, 80, 120, 180];
      const needSpins =
        matched && Number(matched.needSpins || matched.needCount || matched.count || 0) > 0
          ? Number(matched.needSpins || matched.needCount || matched.count)
          : fallbackSpins[Math.max(0, Math.min(fallbackSpins.length - 1, stageId - 1000))] || 20;
      const curSpins = Math.max(Number(st.rouletteCount || 0), Number(this.account.rouletteCount || 0));
      if (curSpins < needSpins) {
        this.send('StageMessage.NotifyStageReapResult', { m_nResult: 2, m_nStage: stageId });
        return;
      }
      goldGain = 0;
      expGain = 0;
      if (matched && Array.isArray(matched.rewards) && matched.rewards.length > 0) {
        // fair.gd:53 COINS = ["Xu", "Xu Khóa", "Bạc"] -> coinType 0=Xu (m_iCash), 1=Xu Khóa (m_iSilver), 2=Bạc (m_iGolden)
        for (const r of matched.rewards) {
          if (r.kind === 'currency') {
            const amt = Math.max(0, Number(r.count || 0));
            const ct = Number(r.coinType);
            if (ct === 0) cashGain += amt;
            else if (ct === 1) giftGain += amt;
            else goldGain += amt;
          } else if (Number(r.itemId) > 0) {
            rewardItems.push({ itemId: Number(r.itemId), count: Math.max(1, Number(r.count || 1)) });
          }
        }
      } else {
        rewardItems.push({ itemId: 2600004, count: 3 });
      }
      if (stageId >= 1000 && stageId < 1004) {
        st.rouletteStageId = stageId + 1;
      } else {
        st.rouletteStageId = 1004;
        st.cleared[String(stageId)] = this.account.level;
        isCleared = true;
      }
    } else {
      // Reject unknown/forged stage IDs instead of granting free currency & items
      this.send('StageMessage.NotifyStageReapResult', { m_nResult: 2, m_nStage: stageId });
      return;
    }

    st.reaped.push(stageId);
    if (cashGain > 0) this.account.currency.m_iCash = (Number(this.account.currency.m_iCash) || 0) + cashGain;
    if (goldGain > 0) this.account.currency.m_iGolden = (Number(this.account.currency.m_iGolden) || 0) + goldGain;
    if (giftGain > 0) this.account.currency.m_iSilver = (Number(this.account.currency.m_iSilver) || 0) + giftGain;

    const settleItems = [];
    let skinsGrantedInStage = false;
    for (const ri of rewardItems) {
      if (ri.itemId > 0) {
        const cont = this.store.resolveItemContainer(ri.itemId, 2);
        const inst = this.store.addItem(this.account, cont, ri.itemId, ri.count);
        if (cont === 6) {
          this.send('ItemMessage.NotifyItemList', { m_contType: 6, m_itemVec: [inst], m_notifyType: 2 });
          skinsGrantedInStage = true;
        } else {
          this.send('ItemMessage.UpdateItemInstance', { m_contType: cont, m_item: inst });
        }
        settleItems.push({ m_itemId: ri.itemId, m_count: ri.count });
      }
    }
    if (skinsGrantedInStage) this._syncSkinFrames();
    this.store.scheduleSave();

    this.send('StageMessage.NotifyStageReapResult', { m_nResult: 0, m_nStage: stageId });
    this.sendCurrency();
    this.send('ItemMessage.NotifySettleAward', {
      m_opType: 4,
      m_info: {
        m_cash: cashGain,
        m_gift: giftGain,
        m_golden: goldGain,
        m_glory: 0,
        m_settleItemVec: settleItems.length ? [{ m_nType: 0, m_itemVec: settleItems }] : [],
        m_tankVec: [],
        m_exp: expGain,
        m_fizz: 0,
      },
      m_isShow: show ? 1 : 0,
      m_nExtInfo: stageId,
    });
    if (isCleared) {
      this.send('StageMessage.NotifyStageCleared', { m_nStage: stageId, m_nCharLv: this.account.level });
    }
    this._sendStages();
  }

  _handleSignInToday() {
    const parts = vnDateParts();
    const si = this.account.signIn;
    if (si.year !== parts.year || si.month !== parts.month) {
      si.year = parts.year;
      si.month = parts.month;
      si.flag = 0;
      si.vipFlag = 0;
      si.count = 0;
      si.stage = 0;
    }
    // events.gd:253 checks ((flag >> day) & 1) == 1 (1-based day bit)
    const bit = (1 << parts.day) >>> 0;
    if ((si.flag & bit) !== 0) {
      this.sendBulletin('Hôm nay bạn đã điểm danh rồi!', '#ffd700', 2);
      return;
    }
    si.flag = (si.flag | bit) >>> 0;
    si.count = (si.count || 0) + 1;

    const gd = this.manager.getGameData();
    const monthRows = gd && typeof gd.getSignInRewards === 'function' ? gd.getSignInRewards(parts.month) : null;
    const rewardRow = Array.isArray(monthRows) ? monthRows[parts.day - 1] || monthRows[0] : null;
    const granted = [];
    const goldGain = 2000;
    if (rewardRow && Number(rewardRow.itemId || rewardRow.nItemId) > 0) {
      const tid = Number(rewardRow.itemId || rewardRow.nItemId);
      const cnt = Math.max(1, Number(rewardRow.count || rewardRow.iCount || 1));
      const cont = this.store.resolveItemContainer(tid, 2);
      const inst = this.store.addItem(this.account, cont, tid, cnt);
      this.send('ItemMessage.UpdateItemInstance', { m_contType: cont, m_item: inst });
      granted.push({ m_itemId: tid, m_count: cnt });
    }
    this.account.currency.m_iGolden += goldGain;
    this.account.iFizz = Math.min(500, (Number(this.account.iFizz) || 0) + 10);
    this.account.iWeekFizz = (Number(this.account.iWeekFizz) || 0) + 10;
    this.store.scheduleSave();

    this._sendSignIn();
    this.sendCurrency();
    this._sendStages();
    this.send('ItemMessage.NotifySettleAward', {
      m_opType: 5,
      m_info: {
        m_cash: 0,
        m_gift: 0,
        m_golden: goldGain,
        m_glory: 0,
        m_settleItemVec: granted.length ? [{ m_nType: 0, m_itemVec: granted }] : [],
        m_tankVec: [],
        m_exp: 0,
        m_fizz: 10,
      },
      m_isShow: 1,
      m_nExtInfo: parts.day,
    });
  }

  _handleSignInStageAward(stageDays) {
    const si = this.account.signIn;
    const mark = Math.max(1, Number(stageDays) || 0);
    if ((si.count || 0) < mark) {
      this.sendBulletin(`Cần điểm danh đủ ${mark} ngày để nhận mốc thưởng này.`, '#ffd700', 2);
      return;
    }
    // events.gd:288 checks stage >= mark (monotonically increasing milestone day count)
    if (Number(si.stage || 0) >= mark) {
      this.sendBulletin('Bạn đã nhận mốc điểm danh này rồi.', '#ffd700', 2);
      return;
    }
    const gd = this.manager.getGameData();
    const evCfg = gd && typeof gd.getEventsConfig === 'function' ? gd.getEventsConfig() : null;
    const marks = evCfg && Array.isArray(evCfg.marks) ? evCfg.marks : [];
    const matched = marks.find((r) => Array.isArray(r) && Number(r[0]) === mark);
    if (marks.length > 0 && !matched) {
      this.sendBulletin('Mốc thưởng điểm danh không hợp lệ.', '#ff7b7b', 2);
      return;
    }

    si.stage = mark;
    let bonusCash = 0;
    let bonusGift = 0;
    let bonusSilver = 0;
    const settleItems = [];
    if (matched && Array.isArray(matched[1])) {
      for (const entry of matched[1]) {
        if (!Array.isArray(entry)) continue;
        if (Number(entry[0]) === 0 && entry.length >= 3) {
          // events.gd COINS = ["Xu", "Xu Khóa", "Bạc"] -> 0=Cash, 1=Silver(Gift), 2=Golden(Bạc)
          const idx = Number(entry[1]);
          const amt = Math.max(0, Number(entry[2]) || 0);
          if (idx === 0) bonusCash += amt;
          else if (idx === 1) bonusGift += amt;
          else if (idx === 2) bonusSilver += amt;
        } else if (Number(entry[0]) > 0) {
          const tid = Number(entry[0]);
          const cnt = Math.max(1, Number(entry[1] || 1));
          const cont = this.store.resolveItemContainer(tid, 2);
          const inst = this.store.addItem(this.account, cont, tid, cnt);
          this.send('ItemMessage.UpdateItemInstance', { m_contType: cont, m_item: inst });
          settleItems.push({ m_itemId: tid, m_count: cnt });
        }
      }
    } else {
      bonusSilver = 10000;
      bonusGift = 50;
      const ballInst = this.store.addItem(this.account, 2, 2600004, 3);
      this.send('ItemMessage.UpdateItemInstance', { m_contType: 2, m_item: ballInst });
      settleItems.push({ m_itemId: 2600004, m_count: 3 });
    }

    if (bonusCash > 0) this.account.currency.m_iCash = (Number(this.account.currency.m_iCash) || 0) + bonusCash;
    if (bonusGift > 0) this.account.currency.m_iSilver = (Number(this.account.currency.m_iSilver) || 0) + bonusGift;
    if (bonusSilver > 0) this.account.currency.m_iGolden = (Number(this.account.currency.m_iGolden) || 0) + bonusSilver;
    this.store.scheduleSave();

    this._sendSignIn();
    this.sendCurrency();
    this.send('ItemMessage.NotifySettleAward', {
      m_opType: 5,
      m_info: {
        m_cash: bonusCash,
        m_gift: bonusGift,
        m_golden: bonusSilver,
        m_glory: 0,
        m_settleItemVec: settleItems.length ? [{ m_nType: 0, m_itemVec: settleItems }] : [],
        m_tankVec: [],
        m_exp: 0,
        m_fizz: 0,
      },
      m_isShow: 1,
      m_nExtInfo: mark,
    });
  }

  _handleSignInVipDouble() {
    const parts = vnDateParts();
    const si = this.account.signIn;
    const vipUntil = Math.max(Number(this.account.vipEndTime || 0), Number(this.account.superVipEndTime || 0));
    const hasActiveVip = vipUntil > nowSec() && this._getVipLevel() > 0;
    if (!hasActiveVip) {
      this.sendBulletin('Cần kích hoạt VIP đang còn hạn để nhận thưởng x2 điểm danh!', '#ff7b7b', 2);
      return;
    }
    // events.gd:256 checks ((vip_flag >> day) & 1) == 1
    const bit = (1 << parts.day) >>> 0;
    if ((si.flag & bit) === 0) {
      this.sendBulletin('Hãy điểm danh hôm nay trước khi nhận thưởng x2 VIP!', '#ffd700', 2);
      return;
    }
    if ((si.vipFlag & bit) !== 0) {
      this.sendBulletin('Hôm nay bạn đã nhận thưởng x2 VIP rồi!', '#ffd700', 2);
      return;
    }
    si.vipFlag = (si.vipFlag | bit) >>> 0;

    // Grant exact VIP daily gift matching events.gd:1056-1070 (gd.getVipLevel(vipLv).vipGift / events.json["vip_gift"][vipLv-1])
    const gd = this.manager.getGameData();
    const vipLv = Math.max(1, Math.min(12, this._getVipLevel()));
    const vipTpl = gd && typeof gd.getVipLevel === 'function' ? gd.getVipLevel(vipLv) : null;
    const vipGiftBoxId = vipTpl && Number(vipTpl.vipGift) > 0 ? Number(vipTpl.vipGift) : 0;
    const opened =
      vipGiftBoxId > 0 && gd && typeof gd.openItemBox === 'function' ? gd.openItemBox(vipGiftBoxId, 0) : null;

    const granted = [];
    let cashGain = 0;
    let giftGain = 0;
    let goldGain = 0;
    let skinsGrantedInVipDaily = false;
    if (opened && opened.ok && (Number(opened.golden || 0) > 0 || (Array.isArray(opened.items) && opened.items.length > 0))) {
      cashGain = Math.max(0, Number(opened.cash || 0));
      giftGain = Math.max(0, Number(opened.silver || 0));
      goldGain = Math.max(0, Number(opened.golden || 0));
      for (const it of Array.isArray(opened.items) ? opened.items : []) {
        const tid = Number(it.itemId || it.id || 0);
        const cnt = Math.max(1, Number(it.count || 1));
        if (tid > 0) {
          const cont = this.store.resolveItemContainer(tid, 2);
          const inst = this.store.addItem(this.account, cont, tid, cnt);
          if (cont === 6) {
            this.send('ItemMessage.NotifyItemList', { m_contType: 6, m_itemVec: [inst], m_notifyType: 2 });
            skinsGrantedInVipDaily = true;
          } else {
            this.send('ItemMessage.UpdateItemInstance', { m_contType: cont, m_item: inst });
          }
          granted.push({ m_itemId: tid, m_count: cnt });
        }
      }
    } else {
      const evCfg = gd && typeof gd.getEventsConfig === 'function' ? gd.getEventsConfig() : null;
      const vipGiftList = evCfg && Array.isArray(evCfg.vip_gift) ? evCfg.vip_gift : [];
      const row = vipGiftList[Math.min(vipGiftList.length - 1, vipLv - 1)] || null;
      if (Array.isArray(row) && row.length > 0) {
        for (const entry of row) {
          if (!Array.isArray(entry)) continue;
          if (Number(entry[0]) === 0 && entry.length >= 3) {
            const ct = Number(entry[1]);
            const amt = Math.max(0, Number(entry[2] || 0));
            if (ct === 0) cashGain += amt;
            else if (ct === 1) giftGain += amt;
            else goldGain += amt;
          } else if (Number(entry[0]) > 0) {
            const tid = Number(entry[0]);
            const cnt = Math.max(1, Number(entry[1] || 1));
            const cont = this.store.resolveItemContainer(tid, 2);
            const inst = this.store.addItem(this.account, cont, tid, cnt);
            if (cont === 6) {
              this.send('ItemMessage.NotifyItemList', { m_contType: 6, m_itemVec: [inst], m_notifyType: 2 });
              skinsGrantedInVipDaily = true;
            } else {
              this.send('ItemMessage.UpdateItemInstance', { m_contType: cont, m_item: inst });
            }
            granted.push({ m_itemId: tid, m_count: cnt });
          }
        }
      } else {
        goldGain = 5000;
      }
    }
    if (skinsGrantedInVipDaily) this._syncSkinFrames();
    if (cashGain > 0) this.account.currency.m_iCash = (Number(this.account.currency.m_iCash) || 0) + cashGain;
    if (giftGain > 0) this.account.currency.m_iSilver = (Number(this.account.currency.m_iSilver) || 0) + giftGain;
    if (goldGain > 0) this.account.currency.m_iGolden = (Number(this.account.currency.m_iGolden) || 0) + goldGain;
    this.store.scheduleSave();
    this._sendSignIn();
    this.sendCurrency();
    this.send('ItemMessage.NotifySettleAward', {
      m_opType: 5,
      m_info: {
        m_cash: cashGain,
        m_gift: giftGain,
        m_golden: goldGain,
        m_glory: 0,
        m_settleItemVec: granted.length ? [{ m_nType: 0, m_itemVec: granted }] : [],
        m_tankVec: [],
        m_exp: 0,
        m_fizz: 0,
      },
      m_isShow: 1,
      m_nExtInfo: parts.day,
    });
  }

  _handleCashbackPickRaw() {
    const todayMid = vnMidnightSec();
    const cb = this.account.cashback || { times: todayMid + 86400 * 30, picked: todayMid - 86400 };
    const times = Number(cb.times || 0);
    const picked = Number(cb.picked || 0);
    const cap = Math.min(todayMid, times);
    const days = Math.max(0, Math.floor((cap - picked) / 86400));
    if (days <= 0) {
      this.sendBulletin('Hôm nay bạn đã nhận quà Thẻ Tháng rồi!', '#ffd700', 2);
      return;
    }

    const gd = this.manager.getGameData();
    const cardCfg = gd && typeof gd.getMonthlyCardConfig === 'function' ? gd.getMonthlyCardConfig() : null;
    const dailyCash = cardCfg ? Number(cardCfg.dailyCash || 100) : 100;
    const dailyItemId = cardCfg ? Number(cardCfg.dailyItemId || 2600004) : 2600004;
    const dailyItemCount = cardCfg ? Number(cardCfg.dailyItemCount || 1) : 1;

    cb.picked = cap;
    this.account.cashback = cb;
    const giftGain = dailyCash * days;
    const itemCount = dailyItemCount * days;
    this.account.currency.m_iSilver += giftGain;
    let itemInst = null;
    if (dailyItemId > 0 && itemCount > 0) {
      const cont = this.store.resolveItemContainer(dailyItemId, 2);
      itemInst = { cont, inst: this.store.addItem(this.account, cont, dailyItemId, itemCount) };
    }
    this.store.scheduleSave();

    this._sendCashback();
    if (itemInst) {
      this.send('ItemMessage.UpdateItemInstance', { m_contType: itemInst.cont, m_item: itemInst.inst });
    }
    this.sendCurrency();
    this.send('ItemMessage.NotifySettleAward', {
      m_opType: 6,
      m_info: {
        m_cash: 0,
        m_gift: giftGain,
        m_golden: 0,
        m_glory: 0,
        m_settleItemVec: itemInst ? [{ m_nType: 0, m_itemVec: [{ m_itemId: dailyItemId, m_count: itemCount }] }] : [],
        m_tankVec: [],
        m_exp: 0,
        m_fizz: 0,
      },
      m_isShow: 1,
      m_nExtInfo: days,
    });
  }

  // ---- Roulette & Luck Wheel (161, 554, 354/355 fnType=4) ----
  _handleRouletteSpinRaw(body) {
    if (!body || body.length < 5) return;
    const kind = body.readUInt32LE(0);
    const ten = body.readUInt8(4) !== 0;
    const spins = ten ? 10 : 1;

    // VIP Fair Wheel (kind === 3) requires VIP3+ before consuming balls
    if (kind === 3 && this._getVipLevel() < 3) {
      this.sendBulletin('Cần VIP3 trở lên để quay Vòng Quay VIP!', '#ff7b7b', 2);
      return;
    }

    const gd = this.manager.getGameData();
    const pool = (gd && typeof gd.getRouletteRewards === 'function' ? gd.getRouletteRewards(kind) : null) || [];
    // Real item costs: Fair Wheel kind=1 -> 1x 2600004, kind=3 (VIP) -> 10x 2600004, Bag Luck kind=13 -> needItemId (2003170) or 2600038
    const poolNeedItem = pool.length > 0 && Number(pool[0].needItemId) > 0 ? Number(pool[0].needItemId) : 0;
    const perSpin = kind === 3 ? 10 : 1;
    const needTotal = perSpin * spins;
    let consumed = null;
    if (kind === 1 || kind === 3) {
      const ballId = poolNeedItem || 2600004;
      consumed = this.store.consumeMaterial(this.account, ballId, needTotal);
      if (!consumed.ok) {
        this.sendBulletin(`Không đủ ${needTotal} Bóng Thần Bí để quay.`, '#ff7b7b', 2);
        return;
      }
      this._emitMaterialUpdates(consumed);
    } else if (kind === 13) {
      const primaryItem = poolNeedItem || 2003170;
      consumed = this.store.consumeMaterial(this.account, primaryItem, needTotal);
      if (!consumed.ok && primaryItem !== 2600038) {
        consumed = this.store.consumeMaterial(this.account, 2600038, needTotal);
      }
      if (!consumed.ok) {
        this.sendBulletin(`Không đủ vật phẩm quay may mắn (cần ${needTotal}).`, '#ff7b7b', 2);
        return;
      }
      this._emitMaterialUpdates(consumed);
    } else {
      const paid = this.store.spendCoins(this.account, [{ m_coinType: 2, m_value: 2000 * spins }]);
      if (!paid.ok) {
        this.sendBulletin('Không đủ tiền tệ để quay vòng quay.', '#ff7b7b', 2);
        return;
      }
    }
    const fallbackPool = [
      { id: 1, itemId: 2600004, count: 2 },
      { id: 2, itemId: 4050011, count: 20 },
      { id: 3, itemId: 3700002, count: 5 },
      { id: 4, itemId: 8000006, count: 5 },
      { id: 5, itemId: 8000009, count: 2 },
    ];
    const items = pool.length ? pool : fallbackPool;
    const totalWeight = items.reduce(
      (sum, it) => sum + Math.max(0, Number(it && (it.dropRate ?? it.nDropRate ?? 0)) || 0),
      0
    );
    const pickWeighted = () => {
      if (totalWeight <= 0) return items[Math.floor(Math.random() * items.length)];
      let r = Math.random() * totalWeight;
      for (const it of items) {
        r -= Math.max(0, Number(it && (it.dropRate ?? it.nDropRate ?? 0)) || 0);
        if (r <= 0) return it;
      }
      return items[items.length - 1];
    };
    const granted = [];
    const rolledAwardIds = [];
    let jackpotGiftTotal = 0;
    let skinsGrantedInSpin = false;
    const logs = this.store.rouletteLogs[String(kind)] || [];
    if (kind === 13) {
      this.store.luckFund = Math.min(999999, Math.max(1888, Number(this.store.luckFund || 88888)) + spins * 10);
    }

    for (let i = 0; i < spins; i++) {
      const pick = pickWeighted();
      const awardId = Number(pick.id || pick.nId || pick.rollId || (i + 1));
      const tid = Number(pick.itemId || pick.nItemId || pick.item || 2600004);
      const cnt = Math.max(1, Number(pick.count || pick.iCount || 1));
      rolledAwardIds.push(awardId);
      if (tid === 5000001) {
        // Jackpot slot 176 ("Giải độc đắc xu khóa"): credit bound Xu directly instead of dropping unusable item
        const jackpotGain = Math.max(1888, Math.min(88888, Math.trunc(Number(this.store.luckFund || 88888))));
        this.account.currency.m_iSilver = (Number(this.account.currency.m_iSilver) || 0) + jackpotGain;
        jackpotGiftTotal += jackpotGain;
        this.store.luckFund = 18888;
        logs.unshift({ name: this.account.name, rollId: awardId, itemId: tid, count: jackpotGain, time: nowSec() });
        this.manager.broadcastAnnouncement(
          `[Vòng Quay May Mắn] Chúc mừng ${this.account.name} trúng Giải Độc Đắc +${jackpotGain} Xu Khóa!`,
          '#ffd700',
          4
        );
      } else if (tid > 0) {
        const cont = this.store.resolveItemContainer(tid, 2);
        const inst = this.store.addItem(this.account, cont, tid, cnt);
        if (cont === 6) {
          this.send('ItemMessage.NotifyItemList', { m_contType: 6, m_itemVec: [inst], m_notifyType: 2 });
          skinsGrantedInSpin = true;
        } else {
          this.send('ItemMessage.UpdateItemInstance', { m_contType: cont, m_item: inst });
        }
        granted.push({ m_itemId: tid, m_count: cnt });
        logs.unshift({ name: this.account.name, rollId: awardId, itemId: tid, count: cnt, time: nowSec() });
      }
    }
    if (skinsGrantedInSpin) this._syncSkinFrames();
    if (logs.length > 30) logs.length = 30;
    this.store.rouletteLogs[String(kind)] = logs;

    // Only count Mystic Ball consumption for Normal (kind=1, +1/spin) & VIP (kind=3, +10/spin) Fair Wheels
    if (kind === 1 || kind === 3) {
      this.account.stages.rouletteCount = (Number(this.account.stages.rouletteCount) || 0) + needTotal;
    }
    this.store.scheduleSave();

    // Emit one 1107 slot packet per spin (10 packets on 10x multi-spin so fair.gd _btb_tick animates every prize cleanly!)
    for (const aid of rolledAwardIds) {
      this.sendRaw(1107, packU32(aid));
    }
    this.sendCurrency();
    this.send('ItemMessage.NotifySettleAward', {
      m_opType: kind === 13 ? 9 : 8,
      m_info: {
        m_cash: 0,
        m_gift: jackpotGiftTotal,
        m_golden: 0,
        m_glory: 0,
        m_settleItemVec: granted.length ? [{ m_nType: 0, m_itemVec: granted }] : [],
        m_tankVec: [],
        m_exp: 0,
        m_fizz: 0,
      },
      m_isShow: 1,
      m_nExtInfo: kind === 13 ? (ten ? 1 : 0) : kind,
    });
    this._sendStages();
    if (kind === 13) {
      this.sendRaw(4223, packU32(Number(this.store.luckFund || 88888)));
      this._sendLuckLines();
    }
    this._trackQuestProgress('roulette', spins);
  }

  _sendLuckLines() {
    const logs = (this.store.rouletteLogs['13'] || []).slice(0, 15);
    const gd = this.manager.getGameData();
    // game_client.gd:2693 & bag_luck.gd:417 render UTF-8 text + "x<u32 count>"!
    const parts = [Buffer.alloc(6)];
    parts[0].writeUInt32LE(13, 0);
    parts[0].writeUInt16LE(logs.length, 4);
    for (const r of logs) {
      const itemId = Number(r.itemId || 0);
      const meta = itemId > 0 && gd && typeof gd.getItem === 'function' ? gd.getItem(itemId) : null;
      const itemName = itemId === 5000001 ? 'Giải Độc Đắc Xu Khóa' : (meta && meta.name) || 'Quà May Mắn';
      const label = `${String(r.name || 'Người chơi')} nhận ${itemName}`;
      const nb = Buffer.from(label, 'utf8');
      const head = Buffer.alloc(6);
      head.writeUInt32LE(0, 0);
      head.writeUInt16LE(nb.length, 4);
      const tail = Buffer.alloc(8);
      tail.writeUInt32LE(0, 0);
      tail.writeUInt32LE(Math.max(1, Number(r.count || 1)) >>> 0, 4);
      parts.push(head, nb, tail);
    }
    this.sendRaw(4223, Buffer.concat(parts));
  }

  _handleRouletteListRaw(body) {
    if (!body || body.length < 4) return;
    const kind = body.readUInt32LE(0);
    if (kind === 13) {
      this._sendLuckLines();
      return;
    }
    // Reverse newest-first logs so fair.gd:1285's backward loop puts newest wins at row 0!
    const logs = (this.store.rouletteLogs[String(kind)] || []).slice(0, 20).reverse();
    this.send('ItemMessage.NotifyRouletteAwardList', {
      m_nType: kind,
      m_list: logs.map((r) => ({
        m_strName: r.name,
        m_rollId: Number(r.rollId) || 1,
        m_iCount: Number(r.count) || 1,
        m_nTime: Number(r.time) || nowSec(),
      })),
    });
  }

  _handleFeatureUiRaw(type, body) {
    if (!body || body.length < 4) return;
    const fnType = body.readUInt32LE(0);
    if (fnType === 4) {
      // Luck Wheel UI
      if (type === 354) {
        this.sendRaw(4223, packU32(Number(this.store.luckFund || 88888))); // luck fund
        this.sendRaw(4251, packPstr('2030-12-31 23:59:59'));
        this._sendLuckLines();
      }
      return;
    }
    if (fnType === 8) {
      // Bonfire UI
      if (type === 354) {
        this.manager.bonfireWatchers.add(this);
        this._sendBonfireState(0);
        this._syncBonfireQuests();
      } else {
        this.manager.bonfireWatchers.delete(this);
      }
    }
  }

  _sendBonfireState(addVal = 0) {
    const bf = this.store.bonfire;
    const b4235 = Buffer.alloc(12);
    b4235.writeUInt32LE((Number(bf.totalCount) || 0) >>> 0, 0);
    b4235.writeUInt32LE((Number(addVal) || 0) >>> 0, 4);
    b4235.writeInt32LE(0, 8);
    this.sendRaw(4235, b4235);
    this.sendRaw(4238, packU32(bf.completedCount || 1));
  }

  // ---- Mysterious Store (256, 258, 259) ----
  _ensureMysteriousGoods() {
    const ms = this.account.mysteriousStore;
    const now = nowSec();
    const hasLegacyStub =
      Array.isArray(ms.goods) && ms.goods.some((g) => Number((g && g.m_nItemId) || 0) === 2900103);
    if (!Array.isArray(ms.goods) || ms.goods.length < 6 || hasLegacyStub || now - (ms.lastUpdate || 0) > 1800) {
      ms.lastUpdate = now;
      ms.refreshCount = (ms.refreshCount || 0) + 1;
      const cycle = Math.max(0, ms.refreshCount - 1);
      // Verified type=29 skins (bag[6], full icons & faces in a/l/it/ & a/l/t/) + random tank eggs (bag[2])
      const skinPool = [2900105, 2900303, 2901906, 2910002, 2905003, 2904003];
      const matPool = [
        { itemId: 8000009, left: 5, price: 50, coin: 1, orig: 100 },
        { itemId: 3800002, left: 5, price: 80, coin: 3, orig: 160 },
        { itemId: 4400001, left: 5, price: 120, coin: 3, orig: 240 },
        { itemId: 3700002, left: 10, price: 5000, coin: 2, orig: 10000 },
      ];
      const pickSkin = skinPool[cycle % skinPool.length];
      const pickMat = matPool[cycle % matPool.length];
      ms.goods = [
        { m_nGoodId: 90101, m_nItemId: 2600004, m_nLeftCount: 10, m_nPrice: 3000, m_nCoinType: 2, m_nOriginPrice: 6000 },
        { m_nGoodId: 90102, m_nItemId: 990030101, m_nLeftCount: 5, m_nPrice: 8000, m_nCoinType: 2, m_nOriginPrice: 16000 },
        { m_nGoodId: 90103, m_nItemId: 990030102, m_nLeftCount: 5, m_nPrice: 120, m_nCoinType: 3, m_nOriginPrice: 240 },
        { m_nGoodId: 90104, m_nItemId: 2003104, m_nLeftCount: 3, m_nPrice: 150, m_nCoinType: 3, m_nOriginPrice: 300 },
        { m_nGoodId: 90105, m_nItemId: pickMat.itemId, m_nLeftCount: pickMat.left, m_nPrice: pickMat.price, m_nCoinType: pickMat.coin, m_nOriginPrice: pickMat.orig },
        { m_nGoodId: 90106, m_nItemId: pickSkin, m_nLeftCount: 1, m_nPrice: 300, m_nCoinType: 1, m_nOriginPrice: 600 },
      ];
      this.store.scheduleSave();
    }
    return ms;
  }

  _handleMysteriousStoreReqRaw(body) {
    const storeType = body && body.length >= 4 ? body.readUInt32LE(0) : 1;
    const ms = this._ensureMysteriousGoods();
    this.send('StoreMessage.NotifyStoreMerchandise', {
      m_storeType: storeType,
      m_lastUpdate: ms.lastUpdate,
      m_refreshCount: ms.refreshCount,
      m_storeGoods: ms.goods,
    });
  }

  _handleMysteriousStoreBuyRaw(body) {
    if (!body || body.length < 6) return;
    const storeType = body.readUInt16LE(0);
    const pos = body.readUInt16LE(2);
    const count = Math.max(1, body.readUInt16LE(4));
    const ms = this._ensureMysteriousGoods();
    const row = ms.goods[pos];
    if (!row || row.m_nLeftCount < count) {
      this.sendBulletin('Vật phẩm trong Cửa Hàng Bí Ẩn đã hết hàng.', '#ff7b7b', 2);
      return;
    }
    const buyCont = this.store.resolveItemContainer(row.m_nItemId, 2);
    if (buyCont === 6) {
      const alreadySkin = this.store
        .getBag(this.account, 6)
        .some((it) => Number(it.m_templateId) === Number(row.m_nItemId) && Number(it.m_lifeTime || 0) === 0);
      if (alreadySkin) {
        this.sendBulletin('Bạn đã sở hữu trang phục này rồi!', '#ffd700', 2);
        return;
      }
    }
    const ct = Number(row.m_nCoinType) || 2;
    const totalCost = Math.max(0, Number(row.m_nPrice || 0)) * count;
    if (ct === 7) {
      const tokRes = this.store.consumeMaterial(this.account, 8000005, totalCost);
      if (!tokRes.ok) {
        this.sendBulletin(`Không đủ ${totalCost} Huy Hiệu để mua vật phẩm này.`, '#ff7b7b', 2);
        return;
      }
      this._emitMaterialUpdates(tokRes);
    } else {
      if ((ct === 1 || ct === 3) && !this._requireProtectPwd()) return;
      const paid = this.store.spendCoins(this.account, [{ m_coinType: ct, m_value: totalCost }]);
      if (!paid.ok) {
        this.sendBulletin('Không đủ tiền tệ để mua vật phẩm này.', '#ff7b7b', 2);
        return;
      }
    }
    row.m_nLeftCount -= count;
    const cont = buyCont;
    const inst = this.store.addItem(this.account, cont, row.m_nItemId, count);
    this.store.scheduleSave();

    if (cont === 6) {
      this.send('ItemMessage.NotifyItemList', { m_contType: 6, m_itemVec: [inst], m_notifyType: 2 });
      this._syncSkinFrames();
    } else {
      this.send('ItemMessage.UpdateItemInstance', { m_contType: cont, m_item: inst });
    }
    this.sendCurrency();
    this.send('StoreMessage.ConfirmStorePurchase', {
      m_storeType: storeType,
      m_itemPos: pos,
      m_storeGood: row,
    });
  }

  _handleMysticalTankBuyRaw(body) {
    if (!body || body.length < 8) return;
    if (!this._requireProtectPwd()) return;
    const tankId = body.readUInt32LE(0);
    // mystical_shop.gd:31-34 -> 1=MSBT_TANK (Col 2), 2=MSBT_GIFT (Col 1), 3=MSBT_SKIN2S (Col 4), 4=MSBT_SKIN3S (Col 3)
    const kind = body.readUInt32LE(4);
    const gd = this.manager.getGameData();
    const row = gd && typeof gd.getMysticalShopByTank === 'function' ? gd.getMysticalShopByTank(tankId) : null;
    if (!row) {
      this.send('TradeMessage.RejectGoodsBuy', { m_type: 1, m_iCount: 0 });
      this.sendBulletin('Không tìm thấy gói Cửa Hàng Thần Bí cho Tank này.', '#ff7b7b', 2);
      return;
    }

    const ownsTank = this.account.tanks.some(
      (t) => Number(t.m_tpltId) === tankId && Number(t.m_contType || 0) === 0
    );
    const bag6 = this.store.getBag(this.account, 6);
    const hasSkin = (sid) => sid > 0 && bag6.some((it) => Number(it.m_templateId) === sid && Number(it.m_lifeTime || 0) === 0);

    let price = 0;
    let grantTank = false;
    let grantSkinId = 0;
    const extraGiftItems = [];
    let purchasedItemId = 0;

    if (kind === 1) {
      // MSBT_TANK (Col 2)
      if (ownsTank) {
        this.send('TradeMessage.RejectGoodsBuy', { m_type: 1, m_iCount: 0 });
        this.sendBulletin('Bạn đã sở hữu Tank này vĩnh viễn!', '#ffd700', 2);
        return;
      }
      price = Number(row.tankDiscPrice || row.tankOrigPrice || 10000);
      grantTank = true;
      purchasedItemId = Number(row.tankCardId || tankId);
    } else if (kind === 2) {
      // MSBT_GIFT (Col 1 combo: Tank + 3S Skin matching mystical_shop.gd avTank1/avSkin1/giftItems)
      const giftId = Number(row.giftId || 0);
      const giftItems = Array.isArray(row.giftItems) ? row.giftItems.map((x) => Number(x) || 0).filter((x) => x > 0) : [];
      if (giftId <= 0 && giftItems.length === 0) {
        this.send('TradeMessage.RejectGoodsBuy', { m_type: 1, m_iCount: 0 });
        this.sendBulletin('Gói Ưu Đãi chưa mở bán.', '#ff7b7b', 2);
        return;
      }
      const bundleSkin = Number(row.skin3SId || 0);
      if (ownsTank && (bundleSkin === 0 || hasSkin(bundleSkin))) {
        this.send('TradeMessage.RejectGoodsBuy', { m_type: 1, m_iCount: 0 });
        this.sendBulletin('Bạn đã sở hữu toàn bộ gói ưu đãi này!', '#ffd700', 2);
        return;
      }
      price = Number(row.giftDiscPrice || row.giftOrigPrice || 10000);
      grantTank = !ownsTank;
      if (bundleSkin > 0 && !hasSkin(bundleSkin)) grantSkinId = bundleSkin;
      // Grant any additional non-card/non-skin bonus items explicitly listed in row.giftItems
      for (const gi of giftItems) {
        if (gi === Number(row.tankCardId || 0) || gi === bundleSkin) continue;
        const meta = gd && typeof gd.getItem === 'function' ? gd.getItem(gi) : null;
        if (meta && Number(meta.type) === 46 && Number(meta.reuseA) === tankId) continue;
        extraGiftItems.push(gi);
      }
      purchasedItemId = giftId || tankId;
    } else if (kind === 3) {
      // MSBT_SKIN2S (Col 4)
      const s2 = Number(row.skin2SId || 0);
      if (s2 <= 0) {
        this.send('TradeMessage.RejectGoodsBuy', { m_type: 1, m_iCount: 0 });
        this.sendBulletin('Gói Trang Phục 2S chưa mở bán.', '#ff7b7b', 2);
        return;
      }
      if (hasSkin(s2)) {
        this.send('TradeMessage.RejectGoodsBuy', { m_type: 1, m_iCount: 0 });
        this.sendBulletin('Bạn đã sở hữu trang phục này rồi!', '#ffd700', 2);
        return;
      }
      price = Number(row.skin2SDiscPrice || row.skin2SOrigPrice || 2000);
      grantSkinId = s2;
      purchasedItemId = s2;
    } else if (kind === 4) {
      // MSBT_SKIN3S (Col 3)
      const s3 = Number(row.skin3SId || 0);
      if (s3 <= 0) {
        this.send('TradeMessage.RejectGoodsBuy', { m_type: 1, m_iCount: 0 });
        this.sendBulletin('Gói Trang Phục 3S chưa mở bán.', '#ff7b7b', 2);
        return;
      }
      if (hasSkin(s3)) {
        this.send('TradeMessage.RejectGoodsBuy', { m_type: 1, m_iCount: 0 });
        this.sendBulletin('Bạn đã sở hữu trang phục này rồi!', '#ffd700', 2);
        return;
      }
      price = Number(row.skin3SDiscPrice || row.skin3SOrigPrice || 8000);
      grantSkinId = s3;
      purchasedItemId = s3;
    } else {
      this.send('TradeMessage.RejectGoodsBuy', { m_type: 1, m_iCount: 0 });
      return;
    }

    const paid = this.store.spendCoins(this.account, [{ m_coinType: 1, m_value: Math.max(1, price) }]);
    if (!paid.ok) {
      this.send('TradeMessage.RejectGoodsBuy', { m_type: 1, m_iCount: 0 });
      this.sendBulletin(`Không đủ ${price} Xu để mua gói Cửa Hàng Thần Bí.`, '#ff7b7b', 2);
      return;
    }

    const settleTanks = [];
    const settleItems = [];
    if (grantTank) {
      const ownRes = this.store.ensureTankOwned(this.account, tankId, false);
      if (ownRes && ownRes.ok && ownRes.tank) {
        this.send('TankMessage.UpdateTankInstance', { m_tankInst: ownRes.tank, m_opType: 1 });
        this.send('TankMessage.NotifyTankList', { m_tankVec: [ownRes.tank], m_notifyType: 2, m_contType: 0 });
        this._sendExpeditionState();
        settleTanks.push(tankId);
      }
    }
    if (grantSkinId > 0) {
      const sInst = this.store.addItem(this.account, 6, grantSkinId, 1);
      this.send('ItemMessage.NotifyItemList', { m_contType: 6, m_itemVec: [sInst], m_notifyType: 2 });
      this._syncSkinFrames();
      settleItems.push({ m_itemId: grantSkinId, m_count: 1 });
    }
    for (const gi of extraGiftItems) {
      const cont = this.store.resolveItemContainer(gi, 2);
      const inst = this.store.addItem(this.account, cont, gi, 1);
      if (cont === 6) {
        this.send('ItemMessage.NotifyItemList', { m_contType: 6, m_itemVec: [inst], m_notifyType: 2 });
        this._syncSkinFrames();
      } else {
        this.send('ItemMessage.UpdateItemInstance', { m_contType: cont, m_item: inst });
      }
      settleItems.push({ m_itemId: gi, m_count: 1 });
    }
    this.store.scheduleSave();
    this.sendCurrency();
    if (settleTanks.length > 0 || settleItems.length > 0) {
      this.send('ItemMessage.NotifySettleAward', {
        m_opType: 2,
        m_info: {
          m_cash: 0,
          m_gift: 0,
          m_golden: 0,
          m_glory: 0,
          m_settleItemVec: settleItems.length ? [{ m_nType: 0, m_itemVec: settleItems }] : [],
          m_tankVec: settleTanks,
          m_exp: 0,
          m_fizz: 0,
        },
        m_isShow: 1,
        m_nExtInfo: 0,
      });
    }
    const okBuf = Buffer.alloc(8);
    okBuf.writeInt32LE(1, 0);
    okBuf.writeUInt32LE((purchasedItemId || tankId) >>> 0, 4);
    this.sendRaw(1041, okBuf);
  }

  // ============================================================================
  // Guild / Clan / Team / Skills (68/69/70/71/76/77/320-322/651-672/778)
  // ============================================================================
  _sendGuildSnapshot() {
    const acc = this.account;
    const ga = acc.guildAccount || {};
    if (!ga.slots || typeof ga.slots !== 'object') ga.slots = {};
    if (!ga.learned || typeof ga.learned !== 'object') ga.learned = {};

    // Always send personal guild skill slots & learned skills
    const slotList = GUILD_SKILL_SLOTS.map((slot) => {
      const pair = ga.slots[String(slot)] || [0, 0];
      return { m_nSkillSlot: slot, m_nSkillId: Number(pair[0] || 0), m_nSkillLevel: Number(pair[1] || 0) };
    });
    this.send('CharMessage.NotifyGuildSkillSlotInfo', {
      m_skillSlotList: slotList,
      m_nSlotFlag: Number(ga.flags || 0) >>> 0,
    });
    const learnedList = Object.entries(ga.learned).map(([sid, lv]) => ({
      m_nGuildSkillId: Number(sid),
      m_nSkillLevel: Number(lv),
    }));
    this.send('CharMessage.NotifyCharGuildSkillInfo', { m_skillList: learnedList, m_nOpType: 1 });
    this.send('CharMessage.NotifyGuildGiftTime', { m_nTime: Number(ga.giftTime || 0) });

    const mg = this.store.getMemberGuild(acc.accountOid);
    if (!mg) {
      this._sendGuildBossState();
      return;
    }
    const { guild, member } = mg;

    this.send('TeamMessage.NotifyGuildInfo', {
      m_info: buildGuildInfoStruct(this.store, guild),
      m_teamVec: guild.teams.map((t) => buildTeamInfoStruct(this.store, guild, t)),
      m_selfTeamId: member.teamId,
    });

    for (const team of guild.teams) {
      const teamMembers = guild.members.filter((m) => m.teamId === team.id);
      this.send('TeamMessage.NotifyTeamMember', {
        m_nContestId: 0,
        m_nGuildId: guild.id,
        m_nTeamId: team.id,
        m_memberVec: teamMembers.map((m) => buildMemberInfoStruct(this.store, m)),
      });
      for (const m of teamMembers) {
        const mAcc = this.store.getAccountById(m.oid);
        if (mAcc) {
          this.send('CharMessage.UpdateBuddyBrief', {
            m_data: buildBuddyBrief(mAcc, this.manager.getOnlineSession(mAcc.accountOid), this.store),
          });
        }
      }
    }

    const researchList = Object.entries(guild.research || {}).map(([sid, lv]) => ({
      m_nGuildSkillId: Number(sid),
      m_nSkillLevel: Number(lv),
    }));
    this.send('TeamMessage.NotifyGuildSkillInfo', { m_skillList: researchList, m_nOpType: 1 });
    this._sendGuildBossState();

    if (guild.leaderOid === acc.accountOid || guild.viceOid === acc.accountOid) {
      this._sendGuildApplyList();
      if (guild.applications.length > 0) {
        this.send('TeamMessage.NotifyJoinApplyLogin', { m_count: guild.applications.length });
      }
    }
  }

  _sendGuildApplyList() {
    const mg = this.store.getMemberGuild(this.account.accountOid);
    if (!mg) return;
    const { guild } = mg;
    const charVec = [];
    const inviteVec = [];
    for (const app of guild.applications || []) {
      const aAcc = this.store.getAccountById(app.oid);
      if (!aAcc) continue;
      charVec.push(buildBuddyBrief(aAcc, this.manager.getOnlineSession(aAcc.accountOid), this.store));
      if (app.inviteName) {
        inviteVec.push({ nAcctId: aAcc.accountOid, szInviteName: app.inviteName });
      }
    }
    this.send('TeamMessage.NotifyApplyList', { m_charVec: charVec, m_inviteVec: inviteVec });
  }

  _isGuildOfficer(guild) {
    return Boolean(guild && (guild.leaderOid === this.account.accountOid || guild.viceOid === this.account.accountOid));
  }

  _handleGuildCreateRaw(body) {
    const r1 = readPstr(body, 0);
    const r2 = readPstr(body, r1.next);
    const guildName = r1.str.trim();
    const teamName = r2.str.trim();

    // Validate eligibility BEFORE consuming Create Guild Card or 50,000 Bạc!
    if (this.store.getMemberGuild(this.account.accountOid)) {
      this.sendBulletin('Bạn đã ở trong một Quân Đoàn rồi.', '#ff7b7b', 2);
      return;
    }
    if (!guildName || guildName.length < 2 || guildName.length > 12) {
      this.sendBulletin('Tên Quân Đoàn phải từ 2 đến 12 ký tự.', '#ff7b7b', 2);
      return;
    }
    if (teamName && (teamName.length < 2 || teamName.length > 12)) {
      this.sendBulletin('Tên Đội phải từ 2 đến 12 ký tự.', '#ff7b7b', 2);
      return;
    }
    const cleanGuildLower = guildName.toLowerCase();
    const resolvedTeamLower = (teamName || `${guildName.slice(0, 8)} 1`).trim().slice(0, 12).toLowerCase();
    for (const g of this.store.guilds.values()) {
      if (String(g.name || '').trim().toLowerCase() === cleanGuildLower) {
        this.sendBulletin('Tên Quân Đoàn đã tồn tại.', '#ff7b7b', 2);
        return;
      }
      if ((g.teams || []).some((t) => String(t.name || '').trim().toLowerCase() === resolvedTeamLower)) {
        this.sendBulletin('Tên Đội đã tồn tại.', '#ff7b7b', 2);
        return;
      }
    }

    const hasCard = this.store.countItem(this.account, GUILD_CARD_CREATE) >= 1;
    if (!hasCard && (Number(this.account.currency.m_iGolden) || 0) < 50000) {
      this.sendBulletin('Cần Thẻ Tạo Quân Đoàn hoặc 50.000 Bạc.', '#ff7b7b', 2);
      return;
    }

    const res = this.store.createGuild(this.account, guildName, teamName);
    if (!res.ok) {
      this.sendBulletin(res.error, '#ff7b7b', 2);
      return;
    }

    // Deduct resources only AFTER guild creation succeeds
    if (hasCard) {
      const cardRes = this.store.consumeMaterial(this.account, GUILD_CARD_CREATE, 1);
      if (cardRes.ok) this._emitMaterialUpdates(cardRes);
    } else {
      this.store.spendCoins(this.account, [{ m_coinType: 2, m_value: 50000 }]);
      this.sendCurrency();
    }

    this._sendGuildSnapshot();
    this.manager.notifyFriendsOfStatus(this.account);
    this.sendBulletin(`Tạo Quân Đoàn "${res.guild.name}" thành công!`, '#66ff99', 2);
  }

  _handleGuildCreateTeamRaw(body) {
    const { str: rawName } = readPstr(body, 0);
    const teamName = String(rawName || '').trim();
    if (teamName.length < 2 || teamName.length > 12) {
      this.sendBulletin('Tên Đội phải từ 2 đến 12 ký tự.', '#ff7b7b', 2);
      return;
    }
    const res = this.store.createGuildTeam(this.account, teamName);
    if (!res.ok) {
      this.sendBulletin(res.error, '#ff7b7b', 2);
      return;
    }
    const info = buildTeamInfoStruct(this.store, res.guild, res.team);
    this.manager.broadcastGuild(res.guild, 'TeamMessage.NotifyCreateTeam', { m_info: info });
    this.manager.broadcastGuild(res.guild, 'TeamMessage.UpdateGuildInfo', {
      m_info: buildGuildInfoStruct(this.store, res.guild),
      m_nType: 1,
    });
    this.sendBulletin(`Đã tạo Đội "${res.team.name}"!`, '#66ff99', 2);
  }

  _handleGuildJoin(gid, tid, bypass = false) {
    const guild = this.store.getGuildById(gid);
    let effectiveBypass = Boolean(bypass);
    let resolvedTid = tid;
    if (guild && !effectiveBypass) {
      const now = nowSec();
      const invites = Array.isArray(guild.invites) ? guild.invites : [];
      const invIdx = invites.findIndex(
        (iv) => Number(iv.oid) === this.account.accountOid && (!iv.at || now - Number(iv.at) <= 86400)
      );
      if (invIdx >= 0) {
        effectiveBypass = true;
        if (!resolvedTid && invites[invIdx].teamId) resolvedTid = Number(invites[invIdx].teamId) || 0;
        invites.splice(invIdx, 1);
        guild.invites = invites;
      }
    }
    const res = this.store.joinGuild(this.account, gid, resolvedTid, effectiveBypass);
    if (!res.ok) {
      this.sendBulletin(res.error, '#ff7b7b', 2);
      return;
    }
    this._sendGuildSnapshot();
    this.manager.notifyFriendsOfStatus(this.account);
    const mInfo = buildMemberInfoStruct(this.store, res.member);
    const brief = buildBuddyBrief(this.account, this, this.store);
    this.manager.broadcastGuild(res.guild, 'TeamMessage.UpdateMemberInfo', { m_info: mInfo }, this.account.accountOid);
    this.manager.broadcastGuild(res.guild, 'TeamMessage.UpdateTeamInfo', { m_info: buildTeamInfoStruct(this.store, res.guild, res.team), m_nType: 1 }, this.account.accountOid);
    this.manager.broadcastGuild(res.guild, 'CharMessage.UpdateBuddyBrief', { m_data: brief }, this.account.accountOid);
    this.sendBulletin(`Chào mừng gia nhập Quân Đoàn ${res.guild.name}!`, '#66ff99', 2);
  }

  _handleGuildJoinApply(val) {
    let gid = Number(val.m_nGuildId) || 0;
    const isFast = Number(val.m_isFastJoin) === 1;
    const inviteName = String(val.m_szInviteName || '');
    const myEloSec = Number((this.account.stats && this.account.stats.eloSectionId) || 0);
    if (isFast && gid === 0) {
      for (const g of this.store.guilds.values()) {
        if (
          !(g.settings & 2) &&
          this.account.level >= (g.minLevel || 1) &&
          myEloSec >= (g.minLadder || 0)
        ) {
          gid = g.id;
          break;
        }
      }
    }
    const guild = this.store.getGuildById(gid);
    if (!guild) {
      this.sendBulletin('Không tìm thấy Quân Đoàn phù hợp.', '#ff7b7b', 2);
      return;
    }
    if (guild.settings & 2) {
      this.sendBulletin('Quân Đoàn hiện đang đóng tuyển thành viên.', '#ff7b7b', 2);
      return;
    }
    if (this.account.level < (guild.minLevel || 1)) {
      this.sendBulletin(`Yêu cầu tối thiểu cấp ${guild.minLevel}.`, '#ff7b7b', 2);
      return;
    }
    if ((guild.minLadder || 0) > 0 && myEloSec < guild.minLadder) {
      this.sendBulletin('Bậc Xếp Hạng chưa đủ điều kiện gia nhập Quân Đoàn này.', '#ff7b7b', 2);
      return;
    }
    // Auto-join if enabled or fast-join
    if ((guild.settings & 1) || isFast) {
      return this._handleGuildJoin(guild.id, 0, false);
    }
    if (!guild.applications.some((a) => Number(a.oid) === this.account.accountOid)) {
      guild.applications.push({ oid: this.account.accountOid, inviteName, at: nowSec() });
      this.store.scheduleSave();
    }
    const brief = buildBuddyBrief(this.account, this, this.store);
    for (const officerOid of [guild.leaderOid, guild.viceOid]) {
      const os = officerOid ? this.manager.getOnlineSession(officerOid) : null;
      if (os) {
        os.send('TeamMessage.NotifyJoinApply', { m_data: brief });
        os.send('TeamMessage.NotifyJoinApplyLogin', { m_count: guild.applications.length });
        os._sendGuildApplyList();
      }
    }
    this.sendBulletin(`Đã gửi đơn xin vào Quân Đoàn ${guild.name}.`, '#66ff99', 2);
  }

  _handleGuildApproveApply(charUuid, teamId) {
    const mg = this.store.getMemberGuild(this.account.accountOid);
    if (!mg) return;
    const { guild } = mg;
    if (!this._isGuildOfficer(guild)) {
      this.sendBulletin('Chỉ Quân Đoàn Trưởng hoặc Phó mới có quyền duyệt đơn.', '#ff7b7b', 2);
      return;
    }
    const targetAcc = this.store.getAccountByUuid(charUuid);
    if (!targetAcc) return;
    const res = this.store.joinGuild(targetAcc, guild.id, teamId, true);
    if (!res.ok) {
      this.sendBulletin(res.error, '#ff7b7b', 2);
      return;
    }
    const targetSess = this.manager.getOnlineSession(targetAcc.accountOid);
    if (targetSess) {
      targetSess._sendGuildSnapshot();
      targetSess.sendBulletin(`Bạn đã được duyệt vào Quân Đoàn ${guild.name}!`, '#66ff99', 2);
    }
    const mInfo = buildMemberInfoStruct(this.store, res.member);
    const brief = buildBuddyBrief(targetAcc, targetSess, this.store);
    this.manager.broadcastGuild(guild, 'TeamMessage.UpdateMemberInfo', { m_info: mInfo }, targetAcc.accountOid);
    this.manager.broadcastGuild(guild, 'TeamMessage.UpdateTeamInfo', { m_info: buildTeamInfoStruct(this.store, guild, res.team), m_nType: 1 }, targetAcc.accountOid);
    this.manager.broadcastGuild(guild, 'CharMessage.UpdateBuddyBrief', { m_data: brief }, targetAcc.accountOid);
    this._sendGuildApplyList();
  }

  _handleGuildRejectApply(charUuid) {
    const mg = this.store.getMemberGuild(this.account.accountOid);
    if (!mg) return;
    const { guild } = mg;
    if (!this._isGuildOfficer(guild)) {
      this.sendBulletin('Chỉ Quân Đoàn Trưởng hoặc Phó mới có quyền từ chối đơn.', '#ff7b7b', 2);
      return;
    }
    if (!charUuid) {
      guild.applications = [];
    } else {
      const targetAcc = this.store.getAccountByUuid(charUuid);
      if (targetAcc) {
        guild.applications = guild.applications.filter((a) => Number(a.oid) !== targetAcc.accountOid);
        const ts = this.manager.getOnlineSession(targetAcc.accountOid);
        if (ts) {
          ts.sendBulletin(`Đơn xin vào Quân Đoàn "${guild.name}" chưa được duyệt.`, '#ffd700', 1);
        }
      }
    }
    this.store.scheduleSave();
    this._sendGuildApplyList();
  }

  _handleGuildLeave() {
    const res = this.store.leaveOrKickGuildMember(this.account, this.account.accountOid, false);
    if (!res.ok) {
      this.sendBulletin(res.error, '#ff7b7b', 2);
      return;
    }
    this.send('TeamMessage.NotifyLeaveGuild', { m_charUuid: this.account.charUuid });
    this._sendGuildBossState();
    this.manager.notifyFriendsOfStatus(this.account);
    if (!res.dissolved) {
      this.manager.broadcastGuild(res.guild, 'TeamMessage.NotifyTeamKickout', { m_targetUuid: this.account.charUuid });
      this.manager.broadcastGuild(res.guild, 'TeamMessage.UpdateGuildInfo', {
        m_info: buildGuildInfoStruct(this.store, res.guild),
        m_nType: 1,
      });
      for (const t of res.guild.teams || []) {
        this.manager.broadcastGuild(res.guild, 'TeamMessage.UpdateTeamInfo', {
          m_info: buildTeamInfoStruct(this.store, res.guild, t),
          m_nType: 1,
        });
      }
    }
  }

  _handleGuildKickout(targetUuid) {
    if (!this._requireProtectPwd()) return;
    const targetAcc = this.store.getAccountByUuid(targetUuid);
    if (!targetAcc) return;
    const res = this.store.leaveOrKickGuildMember(this.account, targetAcc.accountOid, true);
    if (!res.ok) {
      this.sendBulletin(res.error, '#ff7b7b', 2);
      return;
    }
    const ts = this.manager.getOnlineSession(targetAcc.accountOid);
    if (ts) {
      ts.send('TeamMessage.NotifyTeamKickout', { m_targetUuid: targetAcc.charUuid });
      ts._sendGuildBossState();
      ts.sendBulletin('Bạn đã bị mời khỏi Quân Đoàn.', '#ffd700', 2);
    }
    this.manager.notifyFriendsOfStatus(targetAcc);
    if (!res.dissolved) {
      this.manager.broadcastGuild(res.guild, 'TeamMessage.NotifyTeamKickout', { m_targetUuid: targetAcc.charUuid });
      this.manager.broadcastGuild(res.guild, 'TeamMessage.UpdateGuildInfo', {
        m_info: buildGuildInfoStruct(this.store, res.guild),
        m_nType: 1,
      });
      for (const t of res.guild.teams || []) {
        this.manager.broadcastGuild(res.guild, 'TeamMessage.UpdateTeamInfo', {
          m_info: buildTeamInfoStruct(this.store, res.guild, t),
          m_nType: 1,
        });
      }
    }
  }

  _handleGuildChangePost(val) {
    const mg = this.store.getMemberGuild(this.account.accountOid);
    if (!mg) return;
    const { guild } = mg;
    const targetAcc = this.store.getAccountByUuid(String(val.m_targetUuid || ''));
    if (!targetAcc) return;
    const post = Number(val.m_iPost);
    const teamId = Number(val.m_nTeamId) || 0;
    const targetMem = guild.members.find((m) => m.oid === targetAcc.accountOid);
    if (!targetMem) return;

    const isLeader = guild.leaderOid === this.account.accountOid;
    const isOfficer = isLeader || guild.viceOid === this.account.accountOid;

    if (post === 10) {
      if (!isLeader) {
        this.sendBulletin('Chỉ Quân Đoàn Trưởng mới có quyền chuyển nhượng chức vụ.', '#ff7b7b', 2);
        return;
      }
      if (targetAcc.accountOid === this.account.accountOid) {
        this.sendBulletin('Bạn đã là Quân Đoàn Trưởng.', '#ffd700', 2);
        return;
      }
      guild.leaderOid = targetAcc.accountOid;
      if (guild.viceOid === targetAcc.accountOid) guild.viceOid = 0;
    } else if (post === 9) {
      if (!isLeader) {
        this.sendBulletin('Chỉ Quân Đoàn Trưởng mới có quyền bổ nhiệm Phó Quân Đoàn.', '#ff7b7b', 2);
        return;
      }
      if (targetAcc.accountOid === guild.leaderOid) {
        this.sendBulletin('Không thể đổi chức Quân Đoàn Trưởng sang Phó.', '#ff7b7b', 2);
        return;
      }
      guild.viceOid = targetAcc.accountOid;
    } else if (post === 5) {
      if (!isOfficer) {
        this.sendBulletin('Chỉ Quân Đoàn Trưởng hoặc Phó mới có quyền bổ nhiệm Đội Trưởng.', '#ff7b7b', 2);
        return;
      }
      const targetTeamId = teamId || targetMem.teamId;
      const team = guild.teams.find((t) => t.id === targetTeamId);
      if (!team || Number(targetMem.teamId) !== Number(team.id)) {
        this.sendBulletin('Thành viên phải thuộc cùng Đội để được bổ nhiệm Đội Trưởng.', '#ff7b7b', 2);
        return;
      }
      for (const t of guild.teams) {
        if (t.leaderOid === targetAcc.accountOid) t.leaderOid = 0;
      }
      team.leaderOid = targetAcc.accountOid;
    } else if (post === 0) {
      if (!isOfficer) {
        this.sendBulletin('Chỉ Quân Đoàn Trưởng hoặc Phó mới có quyền bãi nhiệm chức vụ.', '#ff7b7b', 2);
        return;
      }
      if (targetAcc.accountOid === guild.leaderOid) {
        this.sendBulletin('Không thể bãi nhiệm Quân Đoàn Trưởng.', '#ff7b7b', 2);
        return;
      }
      if (guild.viceOid === targetAcc.accountOid) {
        if (!isLeader) {
          this.sendBulletin('Chỉ Quân Đoàn Trưởng mới có quyền bãi nhiệm Phó Quân Đoàn.', '#ff7b7b', 2);
          return;
        }
        guild.viceOid = 0;
      }
      for (const t of guild.teams) if (t.leaderOid === targetAcc.accountOid) t.leaderOid = 0;
    } else {
      return;
    }
    this.store.scheduleSave();
    this.manager.broadcastGuild(guild, 'TeamMessage.UpdateGuildInfo', { m_info: buildGuildInfoStruct(this.store, guild), m_nType: 1 });
    for (const t of guild.teams) {
      this.manager.broadcastGuild(guild, 'TeamMessage.UpdateTeamInfo', { m_info: buildTeamInfoStruct(this.store, guild, t), m_nType: 1 });
    }
    for (const m of guild.members) {
      const gs = this.manager.getOnlineSession(m.oid);
      if (gs) gs._sendGuildBossState();
    }
  }

  _handleGuildOp(kind, param) {
    const mg = this.store.getMemberGuild(this.account.accountOid);
    if (!mg) return;
    const { guild } = mg;
    if (guild.leaderOid !== this.account.accountOid && guild.viceOid !== this.account.accountOid) {
      this.sendBulletin('Chỉ Quân Đoàn Trưởng hoặc Phó mới có quyền thay đổi thiết lập.', '#ff7b7b', 2);
      return;
    }
    // guild_recruit.gd: OP_SETTING_BIT=1 (bitmask: 1=autojoin, 2=banApply, 4=memberInvite), OP_LEVEL_LIMIT=2, OP_LADDER_LIMIT=3
    if (kind === 1) {
      let bits = Math.max(0, Math.trunc(Number(param) || 0)) & 7;
      if ((bits & 1) && (bits & 2)) bits &= ~1;
      guild.settings = bits;
    } else if (kind === 2) {
      guild.minLevel = Math.max(1, Math.min(40, Math.trunc(Number(param) || 1)));
    } else if (kind === 3) {
      guild.minLadder = Math.max(0, Math.min(18, Math.trunc(Number(param) || 0)));
    } else {
      return;
    }
    this.store.scheduleSave();
    this.manager.broadcastGuild(guild, 'TeamMessage.UpdateGuildInfo', { m_info: buildGuildInfoStruct(this.store, guild), m_nType: 1 });
  }

  _handleGuildUpgrade() {
    const mg = this.store.getMemberGuild(this.account.accountOid);
    if (!mg) return;
    const { guild } = mg;
    if (guild.leaderOid !== this.account.accountOid && guild.viceOid !== this.account.accountOid) return;
    const cost = this.store._guildUpgradeCost(guild.level);
    if (cost <= 0 || guild.level >= 9) {
      this.sendBulletin('Quân Đoàn đã đạt cấp tối đa!', '#ffd700', 2);
      return;
    }
    if (guild.coin < cost) {
      this.sendBulletin(`Không đủ Quỹ Quân Đoàn (cần ${cost}).`, '#ff7b7b', 2);
      return;
    }
    guild.coin -= cost;
    guild.level += 1;
    this.store.scheduleSave();
    this.manager.broadcastGuild(guild, 'TeamMessage.UpdateGuildInfo', { m_info: buildGuildInfoStruct(this.store, guild), m_nType: 1 });
    this.sendBulletin(`Quân Đoàn đã thăng lên cấp ${guild.level}!`, '#66ff99', 2);
  }

  _handleGuildSetChannel(ch) {
    const mg = this.store.getMemberGuild(this.account.accountOid);
    if (!mg || !this._isGuildOfficer(mg.guild)) return;
    mg.guild.channel = ch.slice(0, 64);
    this.store.scheduleSave();
    this.manager.broadcastGuild(mg.guild, 'TeamMessage.UpdateGuildInfo', {
      m_info: buildGuildInfoStruct(this.store, mg.guild),
      m_nType: 1,
    });
  }

  _handleGuildSetNotice(notice) {
    const mg = this.store.getMemberGuild(this.account.accountOid);
    if (!mg || !this._isGuildOfficer(mg.guild)) {
      if (mg) this.sendBulletin('Chỉ Quân Đoàn Trưởng hoặc Phó mới có quyền sửa thông báo.', '#ff7b7b', 2);
      return;
    }
    mg.guild.notice = notice.slice(0, 200);
    this.store.scheduleSave();
    this.manager.broadcastGuild(mg.guild, 'TeamMessage.UpdateGuildInfo', { m_info: buildGuildInfoStruct(this.store, mg.guild), m_nType: 1 });
  }

  _handleGuildSetRecruitRaw(body) {
    const { str } = readPstr(body, 0);
    const mg = this.store.getMemberGuild(this.account.accountOid);
    if (!mg || !this._isGuildOfficer(mg.guild)) {
      if (mg) this.sendBulletin('Chỉ Quân Đoàn Trưởng hoặc Phó mới có quyền sửa chiêu mộ.', '#ff7b7b', 2);
      return;
    }
    mg.guild.recruit = str.slice(0, 200);
    this.store.scheduleSave();
    this.manager.broadcastGuild(mg.guild, 'TeamMessage.UpdateGuildInfo', { m_info: buildGuildInfoStruct(this.store, mg.guild), m_nType: 1 });
  }

  _handleGuildTeamMembers(teamId) {
    const mg = this.store.getMemberGuild(this.account.accountOid);
    if (!mg) return;
    const team = mg.guild.teams.find((t) => t.id === teamId) || mg.team;
    if (!team) return;
    const members = mg.guild.members.filter((m) => m.teamId === team.id);
    this.send('TeamMessage.NotifyTeamMember', {
      m_nContestId: 0,
      m_nGuildId: mg.guild.id,
      m_nTeamId: team.id,
      m_memberVec: members.map((m) => buildMemberInfoStruct(this.store, m)),
    });
  }

  _handleGuildDeleteTeam(teamId) {
    const mg = this.store.getMemberGuild(this.account.accountOid);
    if (!mg) return;
    const { guild } = mg;
    if (!this._isGuildOfficer(guild)) {
      this.sendBulletin('Chỉ Quân Đoàn Trưởng hoặc Phó mới có quyền xóa đội.', '#ff7b7b', 2);
      return;
    }
    if (guild.teams.length <= 1) {
      this.sendBulletin('Không thể xóa đội cuối cùng của Quân Đoàn.', '#ff7b7b', 2);
      return;
    }
    if (guild.members.some((m) => m.teamId === teamId)) {
      this.sendBulletin('Hãy chuyển hết thành viên ra khỏi đội trước khi xóa.', '#ff7b7b', 2);
      return;
    }
    guild.teams = guild.teams.filter((t) => t.id !== teamId);
    this.store.scheduleSave();
    this.manager.broadcastGuild(guild, 'TeamMessage.NotifyDeleteTeam', { m_nTeamId: teamId });
  }

  _handleGuildMoveMember(val, allowSelf = false) {
    const mg = this.store.getMemberGuild(this.account.accountOid);
    if (!mg) return;
    const { guild } = mg;
    const origAcc = this.store.getAccountByUuid(String(val.m_origUuid || ''));
    const destTeamId = Number(val.m_nDestTeamId) || 0;
    if (!origAcc || !guild.teams.some((t) => t.id === destTeamId)) return;
    const isSelfMove = allowSelf && origAcc.accountOid === this.account.accountOid && !val.m_destUuid;
    if (!isSelfMove && !this._isGuildOfficer(guild)) {
      this.sendBulletin('Chỉ Quân Đoàn Trưởng hoặc Phó mới có quyền điều chuyển thành viên.', '#ff7b7b', 2);
      return;
    }
    const origMem = guild.members.find((m) => m.oid === origAcc.accountOid);
    if (!origMem) return;
    const oldTeamId = origMem.teamId;
    const destUuid = String(val.m_destUuid || '');
    const destAcc = destUuid ? this.store.getAccountByUuid(destUuid) : null;
    const destMem = destAcc ? guild.members.find((m) => m.oid === destAcc.accountOid) : null;

    if (!destMem && oldTeamId !== destTeamId) {
      const destCount = guild.members.filter((m) => m.teamId === destTeamId).length;
      if (destCount >= 10) {
        this.sendBulletin('Đội đích đã đủ 10 thành viên.', '#ff7b7b', 2);
        return;
      }
    }

    let teamInfoChanged = false;
    if (oldTeamId !== destTeamId) {
      const oldTeam = guild.teams.find((t) => t.id === oldTeamId);
      if (oldTeam && Number(oldTeam.leaderOid) === Number(origAcc.accountOid)) {
        oldTeam.leaderOid = 0;
        teamInfoChanged = true;
      }
    }
    origMem.teamId = destTeamId;
    origMem.transferred = nowSec();
    const targetTeamObj = guild.teams.find((t) => t.id === destTeamId);
    if (targetTeamObj && !Number(targetTeamObj.leaderOid)) {
      targetTeamObj.leaderOid = origAcc.accountOid;
      teamInfoChanged = true;
    }
    if (destMem) {
      if (destMem.teamId !== oldTeamId) {
        const destTeam = guild.teams.find((t) => t.id === destMem.teamId);
        if (destTeam && Number(destTeam.leaderOid) === Number(destAcc.accountOid)) {
          destTeam.leaderOid = 0;
          teamInfoChanged = true;
        }
      }
      destMem.teamId = oldTeamId;
      destMem.transferred = nowSec();
      const origOldTeamObj = guild.teams.find((t) => t.id === oldTeamId);
      if (origOldTeamObj && !Number(origOldTeamObj.leaderOid)) {
        origOldTeamObj.leaderOid = destAcc.accountOid;
        teamInfoChanged = true;
      }
    }
    this.store.scheduleSave();
    for (const tid of new Set([oldTeamId, destTeamId])) {
      const members = guild.members.filter((m) => m.teamId === tid);
      this.manager.broadcastGuild(guild, 'TeamMessage.NotifyTeamMember', {
        m_nContestId: 0,
        m_nGuildId: guild.id,
        m_nTeamId: tid,
        m_memberVec: members.map((m) => buildMemberInfoStruct(this.store, m)),
      });
      if (teamInfoChanged) {
        const tObj = guild.teams.find((t) => t.id === tid);
        if (tObj) {
          this.manager.broadcastGuild(guild, 'TeamMessage.UpdateTeamInfo', {
            m_info: buildTeamInfoStruct(this.store, guild, tObj),
            m_nType: 1,
          });
        }
      }
    }
  }

  _handleGuildInviteMember(teamId, charUuid) {
    const mg = this.store.getMemberGuild(this.account.accountOid);
    if (!mg) return;
    const team = mg.guild.teams.find((t) => t.id === teamId);
    const targetSess = this.manager.getOnlineSessionByUuid(charUuid);
    if (!team || !targetSess) return;
    if (!this._isGuildOfficer(mg.guild) && team.leaderOid !== this.account.accountOid) {
      this.sendBulletin('Chỉ cán bộ Quân Đoàn hoặc Đội Trưởng mới có quyền mời đổi đội.', '#ff7b7b', 2);
      return;
    }
    if (!mg.guild.members.some((m) => m.oid === targetSess.account.accountOid)) return;
    if (!this.manager.pendingTeamInvites) this.manager.pendingTeamInvites = new Map();
    this.manager.pendingTeamInvites.set(targetSess.account.accountOid, {
      guildId: mg.guild.id,
      teamId: team.id,
      expiresAt: nowSec() + 600,
    });
    targetSess.send('TeamMessage.NotifyInviteMember', {
      m_szStarter: this.account.name,
      m_charUuid: this.account.charUuid,
      m_nTeamId: team.id,
      m_nTeamName: team.name,
    });
  }

  _handleGuildAcceptChangeTeam(teamId) {
    const mg = this.store.getMemberGuild(this.account.accountOid);
    if (!mg) return;
    const invites = this.manager.pendingTeamInvites;
    const inv = invites ? invites.get(this.account.accountOid) : null;
    if (
      !inv ||
      inv.expiresAt <= nowSec() ||
      Number(inv.guildId) !== Number(mg.guild.id) ||
      Number(inv.teamId) !== Number(teamId)
    ) {
      if (invites) invites.delete(this.account.accountOid);
      this.sendBulletin('Lời mời chuyển đội không tồn tại hoặc đã hết hạn.', '#ff7b7b', 2);
      return;
    }
    invites.delete(this.account.accountOid);
    this._handleGuildMoveMember(
      {
        m_origUuid: this.account.charUuid,
        m_nDestTeamId: teamId,
        m_destUuid: '',
      },
      true
    );
  }

  _handleGuildTeamPveFlag(isOpen) {
    const mg = this.store.getMemberGuild(this.account.accountOid);
    if (!mg || !mg.guild) return;
    const oid = this.account.accountOid;
    const targetTeam =
      mg.guild.teams.find((t) => Number(t.leaderOid) === oid) ||
      mg.team ||
      mg.guild.teams[0];
    if (!targetTeam) return;
    if (!this._isGuildOfficer(mg.guild) && Number(targetTeam.leaderOid) !== oid) return;
    targetTeam.pveOpen = isOpen ? 1 : 0;
    this.store.scheduleSave();
    this.manager.broadcastGuild(mg.guild, 'TeamMessage.UpdateTeamInfo', {
      m_info: buildTeamInfoStruct(this.store, mg.guild, targetTeam),
      m_nType: 1,
    });
  }

  _handleGuildGift() {
    const mg = this.store.getMemberGuild(this.account.accountOid);
    if (!mg) return;
    const now = nowSec();
    const ga = this.account.guildAccount;
    const lastDay = ga.giftTime ? new Date((ga.giftTime + 7 * 3600) * 1000).toISOString().slice(0, 10) : '';
    if (lastDay === todayKey()) {
      this.sendBulletin('Hôm nay bạn đã nhận quà Quân Đoàn rồi!', '#ffd700', 2);
      return;
    }
    // guild.gd:2217-2279 & guild_manage_atlas.gd:41: "Tiêu 400 cống hiến, nhận quà Guild" -> box 2006001..2006009
    const MERIT_COST = 400;
    if (Number(mg.member.merit || 0) < MERIT_COST) {
      this.sendBulletin(`Cần ${MERIT_COST} Cống Hiến để nhận Quà Quân Đoàn!`, '#ff7b7b', 2);
      return;
    }
    ga.giftTime = now;
    mg.member.merit = Math.max(0, Number(mg.member.merit || 0) - MERIT_COST);
    const guildLv = Math.max(1, Math.min(9, Number((mg.guild && mg.guild.level) || 1)));
    const boxId = 2006000 + guildLv;
    const cont = this.store.resolveItemContainer(boxId, 2);
    const inst = this.store.addItem(this.account, cont, boxId, 1);
    this.store.scheduleSave();

    this.send('CharMessage.NotifyGuildGiftTime', { m_nTime: now });
    this.send('TeamMessage.UpdateMemberInfo', { m_info: buildMemberInfoStruct(this.store, mg.member) });
    this.send('ItemMessage.UpdateItemInstance', { m_contType: cont, m_item: inst });
    this.send('ItemMessage.NotifySettleAward', {
      m_opType: 9,
      m_info: {
        m_cash: 0,
        m_gift: 0,
        m_golden: 0,
        m_glory: 0,
        m_settleItemVec: [{ m_nType: 0, m_itemVec: [{ m_itemId: boxId, m_count: 1 }] }],
        m_tankVec: [],
        m_exp: 0,
        m_fizz: 0,
      },
      m_isShow: 1,
      m_nExtInfo: mg.guild.id,
    });
  }

  _handleGuildTransferCoin(coins, direction) {
    const mg = this.store.getMemberGuild(this.account.accountOid);
    if (!mg || !mg.team || coins <= 0) return;
    const { guild, team } = mg;
    if (!this._isGuildOfficer(guild)) {
      this.sendBulletin('Chỉ Quân Đoàn Trưởng hoặc Phó mới có quyền chuyển quỹ.', '#ff7b7b', 2);
      return;
    }
    if (direction === 1) {
      const move = Math.min(guild.coin, coins);
      guild.coin -= move;
      team.coin += move;
    } else {
      const move = Math.min(team.coin, coins);
      team.coin -= move;
      guild.coin += move;
    }
    this.store.scheduleSave();
    this.manager.broadcastGuild(guild, 'TeamMessage.UpdateGuildInfo', { m_info: buildGuildInfoStruct(this.store, guild), m_nType: 1 });
    this.manager.broadcastGuild(guild, 'TeamMessage.UpdateTeamInfo', { m_info: buildTeamInfoStruct(this.store, guild, team), m_nType: 1 });
  }

  _handleGuildRenameTeam(teamId, newName) {
    const mg = this.store.getMemberGuild(this.account.accountOid);
    const clean = String(newName || '').trim().slice(0, 12);
    if (!mg || clean.length < 2) {
      if (mg) this.sendBulletin('Tên Đội phải từ 2 đến 12 ký tự.', '#ff7b7b', 2);
      return;
    }
    const team = mg.guild.teams.find((t) => t.id === teamId) || mg.team;
    if (!team) return;
    if (!this._isGuildOfficer(mg.guild) && team.leaderOid !== this.account.accountOid) {
      this.sendBulletin('Chỉ đội trưởng hoặc cán bộ Quân Đoàn mới có quyền đổi tên Đội.', '#ff7b7b', 2);
      return;
    }
    const lower = clean.toLowerCase();
    for (const g of this.store.guilds.values()) {
      if ((g.teams || []).some((t) => t.id !== team.id && String(t.name || '').trim().toLowerCase() === lower)) {
        this.sendBulletin('Tên Đội đã tồn tại.', '#ff7b7b', 2);
        return;
      }
    }
    const cardRes = this.store.consumeMaterial(this.account, GUILD_CARD_RENAME_TEAM, 1);
    if (!cardRes.ok) {
      this.sendBulletin('Cần Thẻ Đổi Tên Đội để thực hiện.', '#ff7b7b', 2);
      return;
    }
    this._emitMaterialUpdates(cardRes);
    team.name = clean;
    this.store.scheduleSave();
    this.manager.broadcastGuild(mg.guild, 'TeamMessage.UpdateTeamInfo', { m_info: buildTeamInfoStruct(this.store, mg.guild, team), m_nType: 1 });
    this.sendBulletin(`Đã đổi tên Đội thành ${clean}`, '#66ff99', 2);
  }

  _handleGuildRename(newName) {
    const mg = this.store.getMemberGuild(this.account.accountOid);
    const clean = String(newName || '').trim().slice(0, 12);
    if (!mg || clean.length < 2) {
      if (mg) this.sendBulletin('Tên Quân Đoàn phải từ 2 đến 12 ký tự.', '#ff7b7b', 2);
      return;
    }
    if (mg.guild.leaderOid !== this.account.accountOid) {
      this.sendBulletin('Chỉ Quân Đoàn Trưởng mới có quyền đổi tên Quân Đoàn.', '#ff7b7b', 2);
      return;
    }
    const lower = clean.toLowerCase();
    for (const g of this.store.guilds.values()) {
      if (g.id !== mg.guild.id && String(g.name || '').trim().toLowerCase() === lower) {
        this.sendBulletin('Tên Quân Đoàn đã tồn tại.', '#ff7b7b', 2);
        return;
      }
    }
    const cardRes = this.store.consumeMaterial(this.account, GUILD_CARD_RENAME_GUILD, 1);
    if (!cardRes.ok) {
      this.sendBulletin('Cần Thẻ Đổi Tên Quân Đoàn để thực hiện.', '#ff7b7b', 2);
      return;
    }
    this._emitMaterialUpdates(cardRes);
    mg.guild.name = clean;
    this.store.scheduleSave();
    this.manager.broadcastGuild(mg.guild, 'TeamMessage.UpdateGuildInfo', { m_info: buildGuildInfoStruct(this.store, mg.guild), m_nType: 1 });
    for (const m of mg.guild.members) {
      const gs = this.manager.getOnlineSession(m.oid);
      if (gs) gs._sendGuildBossState();
    }
    this.sendBulletin(`Đã đổi tên Quân Đoàn thành ${clean}`, '#66ff99', 2);
  }

  _handleGuildInviteExternal(targetKey, teamId) {
    const mg = this.store.getMemberGuild(this.account.accountOid);
    if (!mg) return;
    // BIT_MEMBER_INVITE = 4 in guild_recruit.gd / friends.gd
    const allowMemberInvite = (Number(mg.guild.settings || 0) & 4) !== 0;
    const isTeamLeader = Boolean(mg.team && Number(mg.team.leaderOid) === Number(this.account.accountOid));
    if (!this._isGuildOfficer(mg.guild) && !isTeamLeader && !allowMemberInvite) {
      this.sendBulletin('Chỉ cán bộ Quân Đoàn hoặc Đội Trưởng mới có quyền mời người ngoài.', '#ff7b7b', 2);
      return;
    }
    const cleanKey = String(targetKey || '').trim();
    const targetSess =
      this.manager.getOnlineSessionByUuid(cleanKey) ||
      this.manager.getOnlineSessionByName(cleanKey);
    if (!targetSess) {
      this.sendBulletin(`Người chơi "${cleanKey}" hiện không trực tuyến.`, '#ffd700', 2);
      return;
    }
    if (isBlacklistedBy(targetSess.account, this.account)) {
      this.sendBulletin('Người chơi này đã chặn lời mời từ bạn.', '#ff7b7b', 2);
      return;
    }
    if (isBlacklistedBy(this.account, targetSess.account)) {
      this.sendBulletin('Người chơi này đang nằm trong sổ đen của bạn.', '#ffd700', 2);
      return;
    }
    if (this.store.getMemberGuild(targetSess.account.accountOid)) {
      this.sendBulletin(`Người chơi "${targetSess.account.name}" đã có Quân Đoàn.`, '#ffd700', 2);
      return;
    }
    const targetTeam =
      (teamId ? mg.guild.teams.find((t) => Number(t.id) === Number(teamId)) : null) ||
      mg.team ||
      mg.guild.teams[0] ||
      null;
    const resolvedTeamId = targetTeam ? targetTeam.id : 0;
    const resolvedTeamName = targetTeam ? targetTeam.name : '';
    const now = nowSec();
    if (!Array.isArray(mg.guild.invites)) mg.guild.invites = [];
    mg.guild.invites = mg.guild.invites.filter(
      (iv) => Number(iv.oid) !== targetSess.account.accountOid && (!iv.at || now - Number(iv.at) <= 86400)
    );
    mg.guild.invites.push({ oid: targetSess.account.accountOid, teamId: resolvedTeamId, by: this.account.name, at: now });
    this.store.scheduleSave();
    targetSess.send('TeamMessage.NotifyGuildInvite', {
      m_szStarter: this.account.name,
      m_nGuildId: mg.guild.id,
      m_nGuildName: mg.guild.name,
      m_nTeamId: resolvedTeamId,
      m_nTeamName: resolvedTeamName,
      m_isJoinGuild: 1,
    });
    targetSess.sendBulletin(`${this.account.name} mời bạn gia nhập Quân Đoàn ${mg.guild.name}!`, '#66ff99', 2);
    this.sendBulletin(`Đã gửi lời mời vào Quân Đoàn tới ${targetSess.account.name}.`, '#66ff99', 1);
  }

  _handleGuildResearchSkill(skillId) {
    const mg = this.store.getMemberGuild(this.account.accountOid);
    if (!mg || !skillId) return;
    const { guild } = mg;
    if (!this._isGuildOfficer(guild)) {
      this.sendBulletin('Chỉ Quân Đoàn Trưởng hoặc Phó mới có quyền nghiên cứu kỹ năng.', '#ff7b7b', 2);
      return;
    }
    const curLv = Number(guild.research[String(skillId)] || 0);
    const nextLv = curLv + 1;
    const gd = this.manager.getGameData();
    const spec = gd && typeof gd.getGuildSkill === 'function' ? gd.getGuildSkill(skillId, nextLv) : null;
    const fee = spec && spec.researchFee != null ? Number(spec.researchFee) : 200;
    const maxLv = spec ? Number(spec.levelMax || 10) : 10;
    const needGuildLv = spec ? Number(spec.needGuildLevel || 1) : 1;
    if (nextLv > maxLv) {
      this.sendBulletin('Kỹ năng Quân Đoàn đã đạt cấp tối đa.', '#ffd700', 2);
      return;
    }
    if (Number(guild.level || 1) < needGuildLv) {
      this.sendBulletin(`Cần Quân Đoàn đạt cấp ${needGuildLv} để nghiên cứu.`, '#ff7b7b', 2);
      return;
    }
    if (guild.coin < fee) {
      this.sendBulletin(`Không đủ Quỹ Quân Đoàn (cần ${fee}).`, '#ff7b7b', 2);
      return;
    }
    guild.coin -= fee;
    guild.research[String(skillId)] = nextLv;
    this.store.scheduleSave();

    const list = Object.entries(guild.research).map(([sid, lv]) => ({ m_nGuildSkillId: Number(sid), m_nSkillLevel: Number(lv) }));
    this.manager.broadcastGuild(guild, 'TeamMessage.NotifyGuildSkillInfo', { m_skillList: list, m_nOpType: 1 });
    this.manager.broadcastGuild(guild, 'TeamMessage.UpdateGuildInfo', { m_info: buildGuildInfoStruct(this.store, guild), m_nType: 1 });
  }

  _handleGuildLearnSkill(skillId) {
    const mg = this.store.getMemberGuild(this.account.accountOid);
    if (!mg || !skillId) return;
    const ga = this.account.guildAccount;
    if (!ga.learned) ga.learned = {};
    const curLv = Number(ga.learned[String(skillId)] || 0);
    const guildLv = Number(mg.guild.research[String(skillId)] || 0);
    const nextLv = curLv + 1;
    if (guildLv <= 0 || nextLv > guildLv) {
      this.sendBulletin('Cần nghiên cứu cấp kỹ năng Quân Đoàn cao hơn trước.', '#ffd700', 2);
      return;
    }
    const gd = this.manager.getGameData();
    const spec = gd && typeof gd.getGuildSkill === 'function' ? gd.getGuildSkill(skillId, nextLv) : null;
    const needMerit = spec && spec.needMerit != null ? Number(spec.needMerit) : 100;
    const needCharLv = spec ? Number(spec.charLevelMin || 1) : 1;
    if (Number(this.account.level || 1) < needCharLv) {
      this.sendBulletin(`Nhân vật cần đạt cấp ${needCharLv} để học kỹ năng này.`, '#ff7b7b', 2);
      return;
    }
    if (mg.member.merit < needMerit) {
      this.sendBulletin(`Không đủ Cống Hiến (cần ${needMerit}).`, '#ff7b7b', 2);
      return;
    }
    mg.member.merit -= needMerit;
    ga.learned[String(skillId)] = nextLv;
    this.store.scheduleSave();
    this.send('CharMessage.NotifyCharGuildSkillInfo', {
      m_skillList: [{ m_nGuildSkillId: skillId, m_nSkillLevel: nextLv }],
      m_nOpType: 2,
    });
    this.send('TeamMessage.UpdateMemberInfo', { m_info: buildMemberInfoStruct(this.store, mg.member) });
  }

  _handleGuildUnlockSlot(slot) {
    const mg = this.store.getMemberGuild(this.account.accountOid);
    if (!mg) return;
    const ga = this.account.guildAccount;
    if (!ga.slots) ga.slots = {};
    const idx = slot >= 4 && slot <= 8 ? (slot - 4) : (slot >= 0 && slot < 5 ? slot : -1);
    const bit = idx >= 0 ? (1 << idx) : 0;
    const curFlags = Number(ga.flags || 0) >>> 0;
    if (bit && (curFlags & bit) === 0) {
      if (idx >= 2 && (curFlags & (1 << (idx - 1))) === 0) {
        this.sendBulletin('Cần mở khóa ô kỹ năng trước đó.', '#ff7b7b', 2);
      } else {
        const meritCost = idx > 0 ? 750 * idx * idx : 0;
        if (meritCost > 0 && Number(mg.member.merit || 0) < meritCost) {
          this.sendBulletin(`Không đủ điểm cống hiến (cần ${meritCost}).`, '#ff7b7b', 2);
        } else {
          if (meritCost > 0) mg.member.merit -= meritCost;
          ga.flags = (curFlags | bit) >>> 0;
          this.store.scheduleSave();
          if (meritCost > 0) {
            this.send('TeamMessage.UpdateMemberInfo', { m_info: buildMemberInfoStruct(this.store, mg.member) });
          }
        }
      }
    }
    const slotList = GUILD_SKILL_SLOTS.map((s) => {
      const pair = ga.slots[String(s)] || [0, 0];
      return { m_nSkillSlot: s, m_nSkillId: Number(pair[0] || 0), m_nSkillLevel: Number(pair[1] || 0) };
    });
    this.send('CharMessage.NotifyGuildSkillSlotInfo', { m_skillSlotList: slotList, m_nSlotFlag: ga.flags || 0 });
  }

  _handleGuildSetSkill(slotInfo) {
    const mg = this.store.getMemberGuild(this.account.accountOid);
    if (!mg) {
      this.sendBulletin('Bạn cần gia nhập Quân Đoàn để trang bị kỹ năng.', '#ff7b7b', 2);
      return;
    }
    const slot = Number(slotInfo.m_nSkillSlot) || 0;
    const skillId = Number(slotInfo.m_nSkillId) || 0;
    const reqLv = Number(slotInfo.m_nSkillLevel) || 0;
    if (!slot) return;
    const ga = this.account.guildAccount;
    if (!ga.slots) ga.slots = {};
    const idx = slot >= 4 && slot <= 8 ? (slot - 4) : (slot === 1 ? 0 : -1);
    if (idx < 0) return;
    const unlocked = idx === 0 || ((Number(ga.flags || 0) & (1 << idx)) !== 0);
    if (!unlocked) {
      this.sendBulletin('Ô kỹ năng Quân Đoàn này chưa được mở khóa.', '#ff7b7b', 2);
      return;
    }
    const canonicalSlot = slot === 1 ? 4 : slot;
    let validatedLv = 0;
    if (skillId > 0) {
      const learnedLv = Number((ga.learned && ga.learned[String(skillId)]) || 0);
      if (learnedLv <= 0) {
        this.sendBulletin('Bạn chưa học kỹ năng Quân Đoàn này.', '#ff7b7b', 2);
        return;
      }
      validatedLv = Math.max(1, Math.min(learnedLv, reqLv || learnedLv));

      const gd = this.manager.getGameData();
      const spec = gd && typeof gd.getGuildSkill === 'function' ? gd.getGuildSkill(skillId, validatedLv) : null;
      const pvpSid = spec ? Number(spec.pvpSkillId || 0) : 0;
      const isActiveSkill = pvpSid >= 510000 && pvpSid < 520000;
      const isPassiveSkill = pvpSid >= 500000 && pvpSid < 510000;
      if (canonicalSlot === 4 && isPassiveSkill) {
        this.sendBulletin('Ô chủ động chỉ trang bị được kỹ năng chủ động Quân Đoàn!', '#ff7b7b', 2);
        return;
      }
      if (canonicalSlot >= 5 && canonicalSlot <= 8) {
        if (isActiveSkill) {
          this.sendBulletin('Ô bị động chỉ trang bị được kỹ năng bị động Quân Đoàn!', '#ff7b7b', 2);
          return;
        }
        for (const otherSlot of [5, 6, 7, 8]) {
          if (otherSlot === canonicalSlot) continue;
          const pair = ga.slots[String(otherSlot)];
          if (Array.isArray(pair) && Number(pair[0]) === skillId) {
            this.sendBulletin('Không thể trang bị trùng kỹ năng bị động Quân Đoàn!', '#ff7b7b', 2);
            return;
          }
        }
      }
    }
    ga.slots[String(canonicalSlot)] = [skillId, validatedLv];
    // Wire slot 4 is CORPS_SLOT (active Q skill); also accept legacy slot 1
    if (canonicalSlot === 4) {
      const encoded =
        skillId > 0
          ? (skillId >= 1000 && skillId < 10000 ? (skillId << 4) | Math.min(9, validatedLv) : skillId)
          : 0;
      const active = this.store.getActiveTank(this.account);
      if (active) {
        active.m_comSkillId = encoded;
        this.send('TankMessage.UpdateTankInstance', { m_tankInst: active, m_opType: 19 });
        this._broadcastRoomAppearance(active);
      }
    }
    this.store.scheduleSave();
    const slotList = GUILD_SKILL_SLOTS.map((s) => {
      const pair = ga.slots[String(s)] || [0, 0];
      return { m_nSkillSlot: s, m_nSkillId: Number(pair[0] || 0), m_nSkillLevel: Number(pair[1] || 0) };
    });
    this.send('CharMessage.NotifyGuildSkillSlotInfo', { m_skillSlotList: slotList, m_nSlotFlag: ga.flags || 0 });
  }

  _handleTeamMatchStartPair() {
    if (!this.room || this.room.type !== 5) return;
    this.manager.sendTeamMatchState(this.room, 7);
    this.manager.startMatchmaking(this, 5);
  }

  // ============================================================================
  // Helpers / Pets (Container 5: 156/157/158/159/162/166 -> 1056, 1106)
  // ============================================================================
  _getHelperBySlot(slot) {
    return this.store.getBag(this.account, 5).find((it) => Number(it.m_slotNo) === Number(slot)) || null;
  }

  _handleHelperPlantRaw(body) {
    if (!body || body.length < 6) return;
    const slot = body.readInt16LE(0);
    const expSlot = body.readInt32LE(2);
    const helper = this._getHelperBySlot(slot);
    if (!helper) return;

    const gd = this.manager.getGameData();
    const tpl = gd && typeof gd.getBoosterTemplate === 'function' ? gd.getBoosterTemplate(helper.m_templateId) : null;
    const hCfg = gd && typeof gd.getHelperConfig === 'function' ? gd.getHelperConfig() : null;
    const boosterLevels = gd && typeof gd.getBoosterLevels === 'function' ? gd.getBoosterLevels() : [];
    const expTable = (hCfg && Array.isArray(hCfg.exp) && hCfg.exp.length > 0)
      ? hCfg.exp
      : boosterLevels.map((r) => Number(r.exp || 100));
    const maxLv = Math.max(
      1,
      Number((tpl && tpl.levelLimit) || (expTable.length > 1 ? expTable.length - 1 : 60))
    );
    if (Number(helper.m_level || 0) >= maxLv) {
      this.send('ItemMessage.NotifyBoosterResult', { m_type: 31, m_isOk: 0, m_errNo: 247, m_uuid: helper.m_itemUuid, m_oldParam: helper.m_level, m_nowParam: helper.m_level });
      return;
    }

    const resolveChipExp = (tid) => {
      const mRow = hCfg && hCfg.mats && hCfg.mats[String(tid)];
      if (Array.isArray(mRow) && Number(mRow[1]) > 0) return Number(mRow[1]);
      const meta = gd && typeof gd.getItem === 'function' ? gd.getItem(tid) : null;
      return meta && Number(meta.reuseA) > 0 ? Number(meta.reuseA) : 500;
    };

    let expGain = 500;
    if (expSlot >= 0) {
      const chip = this.store.getBag(this.account, 3).find((x) => Number(x.m_slotNo) === expSlot);
      const chipTid = chip ? Number(chip.m_templateId) : 0;
      const isExpChip = chip && chipTid >= 3700000 && chipTid < 3710000;
      if (!isExpChip) {
        this.sendBulletin('Không có Chip Kinh Nghiệm hợp lệ để nuôi Trợ Thủ.', '#ff7b7b', 2);
        this.send('ItemMessage.NotifyBoosterResult', { m_type: 31, m_isOk: 0, m_errNo: 240, m_uuid: helper.m_itemUuid, m_oldParam: helper.m_level, m_nowParam: helper.m_level });
        return;
      }
      expGain = resolveChipExp(chipTid);
      const rem = this.store.removeItemBySlot(this.account, 3, expSlot, 1);
      if (!rem.removed) return;
      if (rem.deleted) this.send('ItemMessage.NotifyDeleteItem', { m_contType: 3, m_slotVec: [expSlot], m_itemUuidVec: [rem.item.m_itemUuid] });
      else this.send('ItemMessage.UpdateItemInstance', { m_contType: 3, m_item: rem.item });
    } else {
      const c = this.store.consumeMaterial(this.account, 3700002, 1);
      if (!c.ok) {
        this.sendBulletin('Thiếu Chip Kinh Nghiệm Trợ Thủ.', '#ff7b7b', 2);
        this.send('ItemMessage.NotifyBoosterResult', { m_type: 31, m_isOk: 0, m_errNo: 240, m_uuid: helper.m_itemUuid, m_oldParam: helper.m_level, m_nowParam: helper.m_level });
        return;
      }
      expGain = resolveChipExp(3700002);
      this._emitMaterialUpdates(c);
    }

    const oldLv = Number(helper.m_level || 0);
    helper.m_exp = (Number(helper.m_exp) || 0) + expGain;
    let guard = 0;
    while (guard++ < 200 && helper.m_level < maxLv) {
      const need =
        helper.m_level >= 0 && helper.m_level < expTable.length
          ? Math.max(1, Number(expTable[helper.m_level]) || 100)
          : Math.max(100, (helper.m_level + 1) * 200);
      if (helper.m_exp < need) break;
      helper.m_exp -= need;
      helper.m_level += 1;
    }
    if (helper.m_level >= maxLv) helper.m_exp = 0;
    this.store.scheduleSave();
    this.send('ItemMessage.UpdateItemInstance', { m_contType: 5, m_item: helper });
    this.send('ItemMessage.NotifyBoosterResult', {
      m_type: 31,
      m_isOk: 1,
      m_errNo: 0,
      m_uuid: helper.m_itemUuid,
      m_oldParam: oldLv,
      m_nowParam: helper.m_level,
    });
    if (Number(helper.m_level) > oldLv) {
      this._syncAndEmitMilestoneQuests();
    }
  }

  _handleHelperStrengthenRaw(body) {
    if (!body || body.length < 2) return;
    const slot = body.readInt16LE(0);
    const helper = this._getHelperBySlot(slot);
    if (!helper) return;

    const gd = this.manager.getGameData();
    const tpl = gd && typeof gd.getBoosterTemplate === 'function' ? gd.getBoosterTemplate(helper.m_templateId) : null;
    const hCfg = gd && typeof gd.getHelperConfig === 'function' ? gd.getHelperConfig() : null;
    const upMax = Math.min(150, Math.max(1, Number((tpl && tpl.upLevelLimit) || 150)));
    const curUp = Number(helper.m_upLevel || 0);
    if (curUp >= upMax) {
      this.send('ItemMessage.NotifyBoosterResult', { m_type: 32, m_isOk: 0, m_errNo: 248, m_uuid: helper.m_itemUuid, m_oldParam: curUp, m_nowParam: curUp });
      return;
    }

    const row = hCfg && hCfg.cost && hCfg.cost['1'] && hCfg.cost['1'][String(curUp + 1)];
    const matId = Array.isArray(row) && Number(row[0]) > 0 ? Number(row[0]) : curUp >= 10 ? 3800002 : 3800001;
    const matCnt = Array.isArray(row) && Number(row[1]) > 0 ? Number(row[1]) : 1;
    const luckStep = Array.isArray(row) && Number(row[2]) > 0 ? Number(row[2]) : 50;
    const luckMax = Array.isArray(row) && Number(row[3]) > 0 ? Number(row[3]) : 100;
    const rate10M = Array.isArray(row) && Number(row[4]) > 0 ? Number(row[4]) : 10000000;
    const silverCost = Array.isArray(row) && Number(row[5]) > 0 ? Number(row[5]) : 0;

    if (this.store.countItem(this.account, matId) < matCnt) {
      this.sendBulletin('Thiếu Tinh Thể Siêu Năng để cường hóa Trợ Thủ.', '#ff7b7b', 2);
      this.send('ItemMessage.NotifyBoosterResult', { m_type: 32, m_isOk: 0, m_errNo: 240, m_uuid: helper.m_itemUuid, m_oldParam: curUp, m_nowParam: curUp });
      return;
    }
    if (silverCost > 0 && (Number(this.account.currency.m_iGolden) || 0) < silverCost) {
      this.sendBulletin(`Không đủ ${silverCost} Bạc để cường hóa Trợ Thủ.`, '#ff7b7b', 2);
      this.send('ItemMessage.NotifyBoosterResult', { m_type: 32, m_isOk: 0, m_errNo: 241, m_uuid: helper.m_itemUuid, m_oldParam: curUp, m_nowParam: curUp });
      return;
    }

    const matRes = this.store.consumeMaterial(this.account, matId, matCnt);
    if (!matRes.ok) return;
    this._emitMaterialUpdates(matRes);
    if (silverCost > 0) {
      this.store.spendCoins(this.account, [{ m_coinType: 2, m_value: silverCost }]);
      this.sendCurrency();
    }

    const curCost = Number(helper.m_upCost || 0);
    const succeeded = curCost + luckStep >= luckMax || Math.random() * 10000000 < rate10M;
    if (succeeded) {
      helper.m_upLevel = curUp + 1;
      helper.m_upCost = 0;
    } else {
      helper.m_upCost = Math.min(luckMax, curCost + luckStep);
    }
    this.store.scheduleSave();
    this.send('ItemMessage.UpdateItemInstance', { m_contType: 5, m_item: helper });
    this.send('ItemMessage.NotifyBoosterResult', {
      m_type: 32,
      m_isOk: succeeded ? 1 : 0,
      m_errNo: 0,
      m_uuid: helper.m_itemUuid,
      m_oldParam: curUp,
      m_nowParam: helper.m_upLevel,
    });
    if (succeeded) {
      this._syncAndEmitMilestoneQuests();
    }
  }

  _handleHelperComposeRaw(body) {
    if (!body || body.length < 4) return;
    const slot = body.readInt16LE(0);
    const matCount = body.readUInt16LE(2);
    const helper = this._getHelperBySlot(slot);
    if (!helper) return;

    const gd = this.manager.getGameData();
    const tpl = gd && typeof gd.getBoosterTemplate === 'function' ? gd.getBoosterTemplate(helper.m_templateId) : null;
    const hCfg = gd && typeof gd.getHelperConfig === 'function' ? gd.getHelperConfig() : null;
    const rankMax = Math.min(20, Math.max(1, Number((tpl && tpl.rankLimit) || 20)));
    const curRank = Number(helper.m_rank || 0);
    if (curRank >= rankMax) {
      this.send('ItemMessage.NotifyBoosterResult', { m_type: 33, m_isOk: 0, m_errNo: 249, m_uuid: helper.m_itemUuid, m_oldParam: curRank, m_nowParam: curRank });
      return;
    }

    const row = hCfg && hCfg.cost && hCfg.cost['2'] && hCfg.cost['2'][String(curRank + 1)];
    const coreId = Array.isArray(row) && Number(row[0]) > 0 ? Number(row[0]) : 4400001;
    const coreCnt = Array.isArray(row) && Number(row[1]) > 0 ? Number(row[1]) : 1;
    const luckStep = Array.isArray(row) && Number(row[2]) > 0 ? Number(row[2]) : 100;
    const luckMax = Array.isArray(row) && Number(row[3]) > 0 ? Number(row[3]) : 400;
    const rate10M = Array.isArray(row) && Number(row[4]) > 0 ? Number(row[4]) : 10000000;
    const silverCost = Array.isArray(row) && Number(row[5]) > 0 ? Number(row[5]) : 0;

    if (this.store.countItem(this.account, coreId) < coreCnt) {
      this.sendBulletin('Thiếu Hạt Nhân Siêu Năng để tăng sao Trợ Thủ.', '#ff7b7b', 2);
      this.send('ItemMessage.NotifyBoosterResult', { m_type: 33, m_isOk: 0, m_errNo: 240, m_uuid: helper.m_itemUuid, m_oldParam: curRank, m_nowParam: curRank });
      return;
    }
    if (silverCost > 0 && (Number(this.account.currency.m_iGolden) || 0) < silverCost) {
      this.sendBulletin(`Không đủ ${silverCost} Bạc để tăng sao Trợ Thủ.`, '#ff7b7b', 2);
      this.send('ItemMessage.NotifyBoosterResult', { m_type: 33, m_isOk: 0, m_errNo: 241, m_uuid: helper.m_itemUuid, m_oldParam: curRank, m_nowParam: curRank });
      return;
    }

    const coreRes = this.store.consumeMaterial(this.account, coreId, coreCnt);
    if (!coreRes.ok) return;
    this._emitMaterialUpdates(coreRes);
    if (silverCost > 0) {
      this.store.spendCoins(this.account, [{ m_coinType: 2, m_value: silverCost }]);
      this.sendCurrency();
    }

    // Consume optional nano boost materials passed in matSlots (helper_model.gd kind=39)
    let nanoBonus = 0;
    let matchedNano = 0;
    const needTier = Math.floor(curRank / 2);
    for (let i = 0; i < Math.min(3, matCount) && 4 + i * 2 + 2 <= body.length; i++) {
      const ms = body.readInt16LE(4 + i * 2);
      if (ms < 0) continue;
      const cand = this.store.getBag(this.account, 3).find((x) => Number(x.m_slotNo) === ms);
      const tid = cand ? Number(cand.m_templateId) : 0;
      const mRow = hCfg && hCfg.mats && hCfg.mats[String(tid)];
      if (!cand || !Array.isArray(mRow) || Number(mRow[0]) !== 39) continue;
      const rem = this.store.removeItemBySlot(this.account, 3, ms, 1);
      if (rem.removed) {
        if (rem.deleted) this.send('ItemMessage.NotifyDeleteItem', { m_contType: 3, m_slotVec: [ms], m_itemUuidVec: [rem.item.m_itemUuid] });
        else this.send('ItemMessage.UpdateItemInstance', { m_contType: 3, m_item: rem.item });
        const gain = Number(mRow[1]) || 0;
        const tier = Number(mRow[2]) || 0;
        if (tier >= needTier) {
          nanoBonus += gain;
          matchedNano += 1;
        } else {
          nanoBonus += Math.floor(gain / Math.pow(2, needTier - tier));
        }
      }
    }
    if (matchedNano === 2) nanoBonus += 2000000;
    else if (matchedNano >= 3) nanoBonus += 6000000;

    const curCost = Number(helper.m_rankCost || 0);
    const succeeded = curCost + luckStep >= luckMax || Math.random() * 10000000 < rate10M + nanoBonus;
    if (succeeded) {
      helper.m_rank = curRank + 1;
      helper.m_rankCost = 0;
    } else {
      helper.m_rankCost = Math.min(luckMax, curCost + luckStep);
    }
    this.store.scheduleSave();
    this.send('ItemMessage.UpdateItemInstance', { m_contType: 5, m_item: helper });
    this.send('ItemMessage.NotifyBoosterResult', {
      m_type: 33,
      m_isOk: succeeded ? 1 : 0,
      m_errNo: 0,
      m_uuid: helper.m_itemUuid,
      m_oldParam: curRank,
      m_nowParam: helper.m_rank,
    });
    if (succeeded) {
      this._syncAndEmitMilestoneQuests();
    }
  }

  _handleHelperTransRaw(body) {
    if (!body || body.length < 4) return;
    const slotA = body.readInt16LE(0);
    const slotB = body.readInt16LE(2);
    const a = this._getHelperBySlot(slotA);
    const b = this._getHelperBySlot(slotB);
    if (!a || !b || a === b) return;
    const gd = this.manager.getGameData();
    const tplA = gd && typeof gd.getBoosterTemplate === 'function' ? gd.getBoosterTemplate(a.m_templateId) : null;
    const tplB = gd && typeof gd.getBoosterTemplate === 'function' ? gd.getBoosterTemplate(b.m_templateId) : null;
    const aLvMax = Math.max(1, Number((tplA && tplA.levelLimit) || 60));
    const bLvMax = Math.max(1, Number((tplB && tplB.levelLimit) || 60));
    const aUpMax = Math.max(1, Number((tplA && tplA.upLevelLimit) || 150));
    const bUpMax = Math.max(1, Number((tplB && tplB.upLevelLimit) || 150));
    const aRankMax = Math.max(1, Number((tplA && tplA.rankLimit) || 20));
    const bRankMax = Math.max(1, Number((tplB && tplB.rankLimit) || 20));
    if (Number(a.m_level || 0) > bLvMax || Number(b.m_level || 0) > aLvMax) {
      this.sendBulletin('Cấp độ Trợ Thủ vượt quá giới hạn của Trợ Thủ đích!', '#ff7b7b', 2);
      this.send('ItemMessage.NotifyBoosterResult', { m_type: 34, m_isOk: 0, m_errNo: 250, m_uuid: a.m_itemUuid, m_oldParam: 0, m_nowParam: 0 });
      return;
    }
    if (Number(a.m_upLevel || 0) > bUpMax || Number(b.m_upLevel || 0) > aUpMax) {
      this.sendBulletin('Cấp cường hóa Trợ Thủ vượt quá giới hạn của Trợ Thủ đích!', '#ff7b7b', 2);
      this.send('ItemMessage.NotifyBoosterResult', { m_type: 34, m_isOk: 0, m_errNo: 251, m_uuid: a.m_itemUuid, m_oldParam: 0, m_nowParam: 0 });
      return;
    }
    if (Number(a.m_rank || 0) > bRankMax || Number(b.m_rank || 0) > aRankMax) {
      this.sendBulletin('Bậc sao Trợ Thủ vượt quá giới hạn của Trợ Thủ đích!', '#ff7b7b', 2);
      this.send('ItemMessage.NotifyBoosterResult', { m_type: 34, m_isOk: 0, m_errNo: 252, m_uuid: a.m_itemUuid, m_oldParam: 0, m_nowParam: 0 });
      return;
    }
    const maxApt = Math.max(Number((tplA && tplA.aptitude) || 1), Number((tplB && tplB.aptitude) || 1));
    const matId = maxApt <= 20 ? 4010000 : 4000001;
    const matNeed = maxApt <= 10 ? 1 : maxApt <= 20 ? 10 : maxApt <= 50 ? Math.max(1, Math.floor(maxApt / 5) - 1) : 10;
    const c = this.store.consumeMaterial(this.account, matId, matNeed);
    if (!c.ok) {
      const matName = matId === 4010000 ? 'Mảnh bộ nhớ thông tin (4010000)' : 'Đá Chuyển Hóa Trợ Thủ (4000001)';
      this.sendBulletin(`Thiếu ${matNeed} ${matName} để chuyển hóa Trợ Thủ.`, '#ff7b7b', 2);
      this.send('ItemMessage.NotifyBoosterResult', { m_type: 34, m_isOk: 0, m_errNo: 240, m_uuid: a.m_itemUuid, m_oldParam: 0, m_nowParam: 0 });
      return;
    }
    this._emitMaterialUpdates(c);
    for (const k of ['m_level', 'm_exp', 'm_upLevel', 'm_rank', 'm_upCost', 'm_rankCost']) {
      const tmp = a[k];
      a[k] = b[k];
      b[k] = tmp;
    }
    this.store.scheduleSave();
    this.send('ItemMessage.UpdateItemInstance', { m_contType: 5, m_item: a });
    this.send('ItemMessage.UpdateItemInstance', { m_contType: 5, m_item: b });
    this.send('ItemMessage.NotifyBoosterResult', {
      m_type: 34,
      m_isOk: 1,
      m_errNo: 0,
      m_uuid: a.m_itemUuid,
      m_oldParam: 0,
      m_nowParam: 1,
    });
  }

  _handleHelperSplitRaw(body) {
    if (!body || body.length < 6) return;
    if (!this._requireProtectPwd()) return;
    const count = body.readUInt16LE(4);
    const slots = [];
    for (let i = 0; i < count && 6 + i * 2 + 2 <= body.length; i++) {
      slots.push(body.readInt16LE(6 + i * 2));
    }
    const deletedSlots = [];
    const deletedUuids = [];
    let chipsGain = 0;
    let crystalsGain = 0;
    for (const slot of slots) {
      const h = this._getHelperBySlot(slot);
      if (!h) continue;
      if (h.m_itemUuid === this.account.battleHelperUuid) {
        this.sendBulletin('Trợ thủ đang trang bị không thể tách!', '#ff7b7b', 2);
        continue;
      }
      const rem = this.store.removeItemBySlot(this.account, 5, slot, 1);
      if (rem.removed) {
        deletedSlots.push(slot);
        deletedUuids.push(h.m_itemUuid);
        chipsGain += 2 + Math.floor((h.m_level || 1) / 2);
        crystalsGain += 1 + (h.m_upLevel || 0);
      }
    }
    if (deletedSlots.length === 0) return;
    this.send('ItemMessage.NotifyDeleteItem', { m_contType: 5, m_slotVec: deletedSlots, m_itemUuidVec: deletedUuids });
    const instA = this.store.addItem(this.account, 3, 3700002, chipsGain);
    const instB = this.store.addItem(this.account, 3, 3800001, crystalsGain);
    this.store.scheduleSave();
    this.send('ItemMessage.UpdateItemInstance', { m_contType: 3, m_item: instA });
    this.send('ItemMessage.UpdateItemInstance', { m_contType: 3, m_item: instB });
    this.send('ItemMessage.NotifySettleAward', {
      m_opType: 2,
      m_info: {
        m_cash: 0,
        m_gift: 0,
        m_golden: 0,
        m_glory: 0,
        m_settleItemVec: [{ m_nType: 0, m_itemVec: [{ m_itemId: 3700002, m_count: chipsGain }, { m_itemId: 3800001, m_count: crystalsGain }] }],
        m_tankVec: [],
        m_exp: 0,
        m_fizz: 0,
      },
      m_isShow: 1,
      m_nExtInfo: 0,
    });
  }

  _handleHelperBattleRaw(body) {
    const { str: uuid } = readPstr(body, 0);
    if (!uuid || uuid === this.account.battleHelperUuid) {
      this.account.battleHelperUuid = '';
      this.store.scheduleSave();
      this.sendRaw(1056, packPstr(''));
      const tank = this.store.getActiveTank(this.account);
      if (tank) this._broadcastRoomAppearance(tank);
      return;
    }
    const found = this.store.getBag(this.account, 5).find((h) => h.m_itemUuid === uuid);
    if (!found) return;
    this.account.battleHelperUuid = found.m_itemUuid;
    this.store.scheduleSave();
    this.sendRaw(1056, packPstr(found.m_itemUuid));
    const tank = this.store.getActiveTank(this.account);
    if (tank) this._broadcastRoomAppearance(tank);
  }

  // ============================================================================
  // PVE Sweep, Reset, Records (306, 307, 558 -> 1304, 1305, 1516)
  // ============================================================================
  _handlePveSweep(cityOrMapId, count) {
    const runs = Math.max(1, Math.min(10, Math.trunc(Number(count) || 1)));
    const catalog = this.store.getPveCityCatalog();
    const found = this.store.findCityByMapId(cityOrMapId);
    const city = found ? found.city : catalog.find((c) => Number(c.id) === cityOrMapId);
    const isHard = Boolean(found && found.hard);
    const mapId = city ? (isHard ? Number(city.heroMapId) : Number(city.mapId)) : cityOrMapId;

    if (!city) {
      this.sendBulletin('Không tìm thấy ải PVE hợp lệ để càn quét.', '#ff7b7b', 2);
      return;
    }

    let cityState = null;
    if (city) {
      const cid = String(city.id);
      if (!this.account.pveCities || typeof this.account.pveCities !== 'object') this.account.pveCities = {};
      cityState = this.account.pveCities[cid] || { clears: 0, bestGrade: 0, hardClears: 0, hardGrade: 0, diffPass: 0, resetTime: 0 };
      const curEval = isHard ? Number(cityState.hardGrade || 0) : Number(cityState.bestGrade || 0);
      const minEval = isHard ? 7 : 5;
      if (curEval < minEval) {
        this.sendBulletin(
          isHard ? 'Cần đạt đánh giá SSS ở độ khó Anh Hùng mới được càn quét.' : 'Cần đạt đánh giá A trở lên mới được càn quét.',
          '#ff7b7b',
          2
        );
        return;
      }
      if (isHard) {
        const left = Math.max(0, 3 - Number(cityState.diffPass || 0));
        if (left < runs) {
          this.sendBulletin(`Chỉ còn ${left} lượt Anh Hùng hôm nay. Hãy làm mới lượt!`, '#ff7b7b', 2);
          return;
        }
      }
    }

    const needThew = this.manager._getPveMapThewCost(mapId, isHard) * runs;
    if (Number(this.account.thew || 0) < needThew) {
      this.sendBulletin(`Không đủ Thể Lực để càn quét (cần ${needThew}).`, '#ff7b7b', 2);
      return;
    }
    if (this.store.countItem(this.account, SWEEP_TICKET_ITEM) < runs) {
      this.sendBulletin(`Không đủ Vé Càn Quét (cần ${runs}).`, '#ff7b7b', 2);
      return;
    }
    const ticketRes = this.store.consumeMaterial(this.account, SWEEP_TICKET_ITEM, runs);
    if (!ticketRes.ok) return;
    this._emitMaterialUpdates(ticketRes);
    this.account.thew = Math.max(0, Number(this.account.thew || 0) - needThew);

    if (city && isHard && cityState) {
      cityState.diffPass = Number(cityState.diffPass || 0) + runs;
      this.account.pveCities[String(city.id)] = cityState;
    }

    const gd = this.manager.getGameData();
    const dropIds = gd && typeof gd.getMapDrops === 'function' ? gd.getMapDrops(mapId) || [] : [];
    const awards = [];
    let totalGold = 0;
    let totalExp = 0;

    for (let r = 0; r < runs; r++) {
      const runGold = isHard ? 2000 : 1200;
      const runExp = isHard ? 550 : 350;
      totalGold += runGold;
      totalExp += runExp;
      const itemVec = [];
      if (dropIds.length > 0 && gd && typeof gd.rollDrop === 'function') {
        const seenSweep = new Set();
        for (const entry of dropIds.slice(0, 3)) {
          const did = Number((entry && (entry.dropId || entry.id)) || entry) || 0;
          if (did <= 0) continue;
          let rolled = gd.rollDrop(did) || [];
          if (rolled.length === 0 && typeof gd.getItem === 'function' && gd.getItem(did)) {
            rolled = [{ itemId: did, count: 1 }];
          }
          for (const d of rolled) {
            const tid = Number(d.itemId || d.id || 0);
            const cnt = Math.max(1, Number(d.count || 1));
            if (tid > 0 && !seenSweep.has(tid)) {
              seenSweep.add(tid);
              const cont = this.store.resolveItemContainer(tid, 2);
              const inst = this.store.addItem(this.account, cont, tid, cnt);
              this.send('ItemMessage.UpdateItemInstance', { m_contType: cont, m_item: inst });
              itemVec.push({ m_itemId: tid, m_count: cnt });
            }
          }
        }
      }
      if (itemVec.length === 0) {
        const inst = this.store.addItem(this.account, 3, 4050011, 5);
        this.send('ItemMessage.UpdateItemInstance', { m_contType: 3, m_item: inst });
        itemVec.push({ m_itemId: 4050011, m_count: 5 });
      }
      awards.push({
        m_cash: 0,
        m_gift: 0,
        m_golden: runGold,
        m_glory: 0,
        m_settleItemVec: [{ m_nType: 0, m_itemVec: itemVec }],
        m_tankVec: [],
        m_exp: runExp,
        m_fizz: 5,
      });
    }

    this.account.currency.m_iGolden = (Number(this.account.currency.m_iGolden) || 0) + totalGold;
    const expRes = this.store.addExp(this.account, totalExp);
    this.store.scheduleSave();

    this.send('ChapterMessage.NotifySweepSoloAward', { m_awards: awards });
    if (city) {
      const row = this.store.getPveCitiesSnapshot(this.account).find((c) => c.m_cityId === city.id);
      if (row) this.send('ChapterMessage.UpdateCityInfo', { m_infoVec: [row] });
    }
    this._sendThew();
    this.sendCurrency();
    this.send('CharMessage.NotifyCharExp', { m_nExp: this.account.exp, m_iAddExp: totalExp, m_type: 1 });
    if (expRes.leveledUp) {
      this.send('CharMessage.NotifyAddLevel', { m_nChar: this.account.accountOid, m_nLevel: this.account.level, m_type: 1 });
    }
    this._trackQuestProgress('pve_sweep', runs);
  }

  _handlePveResetEnter(mapId) {
    if (!this._requireProtectPwd()) return;
    const found = this.store.findCityByMapId(mapId);
    if (!found) {
      this.sendBulletin('Không tìm thấy phụ bản cần làm mới.', '#ff7b7b', 2);
      return;
    }
    const cid = String(found.city.id);
    if (!this.account.pveCities[cid]) {
      this.account.pveCities[cid] = { clears: 0, bestGrade: 0, hardClears: 0, hardGrade: 0, diffPass: 0, resetTime: 0 };
    }
    const resetTime = Number(this.account.pveCities[cid].resetTime || 0);
    const resetCost = 50 * (1 << Math.min(6, Math.floor(resetTime / 3)));
    const paid = this.store.spendCoinsWithGift(this.account, resetCost);
    if (!paid.ok) {
      this.sendBulletin(`Không đủ ${resetCost} Xu / Xu Khóa để làm mới lượt Phụ Bản.`, '#ff7b7b', 2);
      return;
    }
    this.account.pveCities[cid].diffPass = 0;
    this.account.pveCities[cid].resetTime = resetTime + 1;
    this.store.scheduleSave();
    this.sendCurrency();
    const row = this.store.getPveCitiesSnapshot(this.account).find((c) => c.m_cityId === found.city.id);
    if (row) this.send('ChapterMessage.UpdateCityInfo', { m_infoVec: [row] });
    this.sendBulletin(`Đã làm mới lượt khiêu chiến Phụ Bản (-${resetCost} Xu/Xu Khóa)!`, '#66ff99', 2);
  }

  _handlePveRecord(mapId) {
    const rec = this.store.getPveRecord(mapId);
    this.send('CharMessage.NotifyPveRecord', {
      m_record: {
        m_mapId: mapId,
        m_nPassTime: Number(rec.passTime || 0),
        m_nUseTime: Number(rec.useSec || 0),
        m_charVec: (rec.players || []).map((p) => ({
          nActId: Number(p.oid || 0),
          szCharUuid: String(p.uuid || ''),
          szName: String(p.name || ''),
        })),
      },
      m_nByte: 0,
    });
  }

  // ============================================================================
  // Challenge Arena (356, 357, 359, 574 -> 1413-1417, 1838)
  // ============================================================================
  _challengeAwardForRank(rank) {
    const r = Math.max(1, Number(rank) || 10);
    const gift = Math.max(20, Math.round(300 / Math.sqrt(r)));
    const chipCnt = Math.max(2, Math.min(10, Math.ceil(12 / Math.sqrt(r))));
    const cryCnt = Math.max(1, Math.min(8, Math.ceil(8 / Math.sqrt(r))));
    const coreCnt = Math.max(1, Math.min(5, Math.ceil(5 / Math.sqrt(r))));
    // challenge.gd:595,606 -> [gift, item1_id, item1_cnt, item2_id, item2_cnt, item3_id, item3_cnt]
    return [gift, 3700002, chipCnt, 3800001, cryCnt, 4400001, coreCnt];
  }

  _sendChallengeInfo() {
    const ch = this.account.challenge;
    const today = todayKey();
    if (ch.day !== today) {
      ch.day = today;
      ch.count = 10;
      ch.buy = 0;
      ch.todaySeq = 0;
      ch.yesterdayClaimed = false;
      ch.yesterdayRank = ch.rank;
      this.store.scheduleSave();
    }
    const atk = this.store.computeAccountPower(this.account);
    const b1413 = Buffer.alloc(40);
    const vals = [
      ch.count,
      ch.buy,
      ch.buyLimit || 10,
      ch.seqWin || 0,
      ch.win || 0,
      ch.lose || 0,
      Math.max(0, Number(ch.cool || 0)), // unix expiry timestamp (challenge.gd:453 subtracts now)
      ch.rank || 10,
      ch.todaySeq || 0,
      atk,
    ];
    vals.forEach((v, idx) => b1413.writeUInt32LE((Number(v) || 0) >>> 0, idx * 4));
    this.sendRaw(1413, b1413);

    // 1415: History
    const hist = (ch.history || []).slice(0, 15);
    const hParts = [Buffer.alloc(2)];
    hParts[0].writeUInt16LE(hist.length, 0);
    for (const row of hist) {
      hParts.push(packPstr(row.enemy || ''));
      const t = Buffer.alloc(12);
      t.writeUInt32LE((Number(row.result) || 0) >>> 0, 0);
      t.writeUInt32LE((Number(row.rank) || 0) >>> 0, 4);
      t.writeUInt32LE((Number(row.time) || 0) >>> 0, 8);
      hParts.push(t);
    }
    this.sendRaw(1415, Buffer.concat(hParts));

    // 1416: Yesterday award
    const yAward = this._challengeAwardForRank(ch.yesterdayRank || ch.rank || 10);
    const b1416 = Buffer.alloc(33);
    b1416.writeUInt8(ch.yesterdayClaimed ? 0 : 1, 0);
    b1416.writeUInt32LE((ch.yesterdayRank || ch.rank || 10) >>> 0, 1);
    for (let i = 0; i < 7; i++) b1416.writeUInt32LE((yAward[i] || 0) >>> 0, 5 + i * 4);
    this.sendRaw(1416, b1416);

    // 1417: Current rank award preview
    const nAward = this._challengeAwardForRank(ch.rank || 10);
    const b1417 = Buffer.alloc(28);
    for (let i = 0; i < 7; i++) b1417.writeUInt32LE((nAward[i] || 0) >>> 0, i * 4);
    this.sendRaw(1417, b1417);

    // 1838: Enemies list
    const enemies = this.store.getChallengeEnemies(this.account);
    const eParts = [Buffer.alloc(2)];
    eParts[0].writeUInt16LE(enemies.length, 0);
    for (const e of enemies) {
      eParts.push(packU32(e.oid), packPstr(e.uuid), packPstr(e.name));
      const f = Buffer.alloc(60);
      const keys = [
        e.avatar, e.item, e.level, e.up_level, e.grade, e.up_cost, e.grade_cost,
        e.tank_level, e.tank_id, e.external, e.seq_win, e.win, e.lose, e.rank, e.atk,
      ];
      keys.forEach((v, idx) => f.writeUInt32LE((Number(v) || 0) >>> 0, idx * 4));
      eParts.push(f);
    }
    this.sendRaw(1838, Buffer.concat(eParts));
  }

  _handleChallengeOpenRaw() {
    this._sendChallengeInfo();
  }

  _handleChallengeAwardRaw() {
    const ch = this.account.challenge;
    if (ch.yesterdayClaimed) {
      this.sendBulletin('Bạn đã nhận thưởng xếp hạng hôm qua rồi.', '#ffd700', 2);
      return;
    }
    ch.yesterdayClaimed = true;
    const award = this._challengeAwardForRank(ch.yesterdayRank || ch.rank);
    const gift = Math.max(0, Number(award[0] || 0));
    this.account.currency.m_iSilver = (Number(this.account.currency.m_iSilver) || 0) + gift;
    const settleItems = [];
    for (const [idIdx, cntIdx] of [[1, 2], [3, 4], [5, 6]]) {
      const tid = Number(award[idIdx] || 0);
      const cnt = Number(award[cntIdx] || 0);
      if (tid > 0 && cnt > 0) {
        const cont = this.store.resolveItemContainer(tid, 3);
        const inst = this.store.addItem(this.account, cont, tid, cnt);
        this.send('ItemMessage.UpdateItemInstance', { m_contType: cont, m_item: inst });
        settleItems.push({ m_itemId: tid, m_count: cnt });
      }
    }
    this.store.scheduleSave();
    this._sendChallengeInfo();
    this.sendCurrency();
    this.send('ItemMessage.NotifySettleAward', {
      m_opType: 10,
      m_info: {
        m_cash: 0,
        m_gift: gift,
        m_golden: 0,
        m_glory: 0,
        m_settleItemVec: settleItems.length ? [{ m_nType: 0, m_itemVec: settleItems }] : [],
        m_tankVec: [],
        m_exp: 0,
        m_fizz: 0,
      },
      m_isShow: 1,
      m_nExtInfo: 0,
    });
  }

  _handleChallengeBuyRaw() {
    if (!this._requireProtectPwd()) return;
    const ch = this.account.challenge;
    const limit = Number(ch.buyLimit || 10);
    const bought = Number(ch.buy || 0);
    if (bought >= limit) {
      this.sendBulletin('Đã hết lượt mua khiêu chiến hôm nay.', '#ffd700', 2);
      return;
    }
    const cost = 2 + 2 * bought;
    const paid = this.store.spendCoinsWithGift(this.account, cost);
    if (!paid.ok) {
      this.sendBulletin(`Không đủ ${cost} Xu / Xu Khóa để mua lượt khiêu chiến.`, '#ff7b7b', 2);
      return;
    }
    ch.buy = bought + 1;
    ch.count = (Number(ch.count) || 0) + 1;
    this.store.scheduleSave();
    this._sendChallengeInfo();
    this.sendCurrency();
  }

  _handleChallengeFightRaw(body) {
    if (!body || body.length < 10) return;
    const targetRank = body.readUInt32LE(0);
    const { str: targetUuid } = readPstr(body, 4);
    const ch = this.account.challenge;
    if ((ch.count || 0) <= 0) {
      this.sendBulletin('Đã hết lượt khiêu chiến hôm nay. Hãy mua thêm lượt!', '#ff7b7b', 2);
      return;
    }
    const now = nowSec();
    const vipUntil = Math.max(Number(this.account.vipEndTime || 0), Number(this.account.superVipEndTime || 0));
    const vipNoCd = vipUntil > now && this._getVipLevel() >= 3;
    if (!vipNoCd && Number(ch.cool || 0) > now) {
      this.sendBulletin(`Đang trong thời gian hồi chiêu khiêu chiến (${ch.cool - now}s).`, '#ffd700', 2);
      this._sendChallengeInfo();
      return;
    }

    const enemies = this.store.getChallengeEnemies(this.account);
    const rival = enemies.find((e) => e.uuid === targetUuid || e.rank === targetRank) || enemies[0];
    if (!rival) return;

    ch.count -= 1;
    ch.cool = vipNoCd ? 0 : now + 300;
    const myAtk = this.store.computeAccountPower(this.account);
    const winProb = Math.min(0.95, Math.max(0.25, myAtk / Math.max(1, myAtk + rival.atk * 0.7)));
    const won = myAtk >= rival.atk || Math.random() < winProb;

    const oldRank = ch.rank;
    const rankImproved = won && rival.rank < ch.rank;
    const rivalAcc = this.store.getAccountByUuid(rival.uuid);
    if (won) {
      ch.win = (ch.win || 0) + 1;
      ch.seqWin = (ch.seqWin || 0) + 1;
      ch.todaySeq = Math.max(ch.todaySeq || 0, ch.seqWin);
      if (rankImproved) {
        ch.rank = rival.rank;
        if (rivalAcc && rivalAcc.challenge) {
          rivalAcc.challenge.rank = oldRank;
        }
      }
    } else {
      ch.lose = (ch.lose || 0) + 1;
      ch.seqWin = 0;
    }

    const silverGain = won ? 3000 : 1000;
    this.account.currency.m_iGolden += silverGain;
    const dropItem = won ? 3700002 : 3800001;
    const dropCnt = won ? 2 : 1;
    const added = this.store.addItem(this.account, 3, dropItem, dropCnt);
    this.send('ItemMessage.UpdateItemInstance', { m_contType: 3, m_item: added });

    // challenge.gd:260-275: 1=atk win+rank up, 2=atk lose, 3=def win, 4=def lose+rank down, 5=atk win+no rank change
    ch.history.unshift({
      enemy: rival.name,
      result: won ? (rankImproved ? 1 : 5) : 2,
      rank: ch.rank,
      time: now,
    });
    if (ch.history.length > 20) ch.history.length = 20;
    if (rivalAcc && rivalAcc.challenge) {
      if (!Array.isArray(rivalAcc.challenge.history)) rivalAcc.challenge.history = [];
      rivalAcc.challenge.history.unshift({
        enemy: this.account.name,
        result: won ? 4 : 3,
        rank: rivalAcc.challenge.rank,
        time: now,
      });
      if (rivalAcc.challenge.history.length > 20) rivalAcc.challenge.history.length = 20;
    }
    this.store.scheduleSave();

    // 1414 raw: u8 win, u32 silver, u16 itemCount, count*(u32 id, u32 cnt)
    const b1414 = Buffer.alloc(15);
    b1414.writeUInt8(won ? 1 : 0, 0);
    b1414.writeUInt32LE(silverGain >>> 0, 1);
    b1414.writeUInt16LE(1, 5);
    b1414.writeUInt32LE(dropItem >>> 0, 7);
    b1414.writeUInt32LE(dropCnt >>> 0, 11);
    this.sendRaw(1414, b1414);
    this.sendCurrency();
    this._sendChallengeInfo();
  }

  // ============================================================================
  // Quick Match Raw Handlers (619, 215, 614)
  // ============================================================================
  _handlePairConfirmRaw(body) {
    if (!body || body.length < 4) return;
    this.manager.handlePairConfirm(this, body.readUInt32LE(0));
  }

  _handlePairPickTankRaw(body) {
    if (!body || body.length < 13) return;
    const sceneId = body.readUInt32LE(0);
    const tankId = body.readUInt32LE(4);
    const contType = body.readUInt32LE(8);
    this.manager.handlePairPickTank(this, sceneId, tankId, contType);
  }

  _handlePairLockTankRaw(body) {
    if (!body || body.length < 4) return;
    this.manager.handlePairLockTank(this, body.readUInt32LE(0));
  }

  // ============================================================================
  // Protect Pwd (87), Buy Thew (78), Skin Chips (212/213), Item Convert (155), SelAward (170)
  // ============================================================================
  _handleProtectPwdOp(val) {
    const op = Number(val.m_nOpType) || 0;
    const pwd = String(val.m_strPwd || '');
    const change = String(val.m_strPwdChange || '');
    const pp = this.account.protectPwd || { hash: '', salt: '', delTicket: 0 };
    const now = nowSec();
    let ok = false;

    if ((op === 1 || op === 6) && this._pwdLockUntil > now) {
      this.sendBulletin(`Bạn đã nhập sai mật khẩu cấp 2 quá nhiều lần. Vui lòng thử lại sau ${this._pwdLockUntil - now} giây.`, '#ff7b7b', 2);
      this.send('CharMessage.NotifyProtectPwdOpResult', { m_nOpType: op, m_bResult: 0 });
      return;
    }

    if (op === 1) {
      // Verify / Unlock
      if (!pp.hash || verifyPassword(pwd, pp.salt, pp.hash)) {
        ok = true;
        this.pwdUnlocked = true;
        this._pwdFailCount = 0;
        this._pwdLockUntil = 0;
      } else {
        this._pwdFailCount = (this._pwdFailCount || 0) + 1;
        if (this._pwdFailCount >= 5) {
          this._pwdLockUntil = now + 60;
          this._pwdFailCount = 0;
        }
      }
    } else if (op === 2) {
      // Finalize pending delete if expired
      if (pp.hash && pp.delTicket > 0 && now >= pp.delTicket) {
        pp.hash = '';
        pp.salt = '';
        pp.delTicket = 0;
        this.pwdUnlocked = true;
        ok = true;
      }
    } else if (op === 3) {
      // Set new password (min length 6 matching second_pwd.gd MIN_LEN=6)
      if (!pp.hash && pwd.length >= 6) {
        const h = hashPassword(pwd);
        pp.salt = h.salt;
        pp.hash = h.hash;
        pp.delTicket = 0;
        this.pwdUnlocked = false;
        ok = true;
      }
    } else if (op === 4) {
      // Cancel pending delete
      if (pp.delTicket > 0) {
        pp.delTicket = 0;
        ok = true;
      }
    } else if (op === 5) {
      // Request 3-day delete ticket
      if (pp.hash) {
        pp.delTicket = now + 86400 * 3;
        ok = true;
      }
    } else if (op === 6) {
      // Change password (min length 6, must differ from old password)
      if (pp.hash && verifyPassword(pwd, pp.salt, pp.hash)) {
        this._pwdFailCount = 0;
        if (change.length >= 6 && change !== pwd) {
          const h = hashPassword(change);
          pp.salt = h.salt;
          pp.hash = h.hash;
          pp.delTicket = 0;
          ok = true;
        }
      } else if (pp.hash) {
        this._pwdFailCount = (this._pwdFailCount || 0) + 1;
        if (this._pwdFailCount >= 5) {
          this._pwdLockUntil = now + 60;
          this._pwdFailCount = 0;
        }
      }
    } else if (op === 7) {
      // Lock session
      if (pp.hash) {
        this.pwdUnlocked = false;
        ok = true;
      }
    }

    this.account.protectPwd = pp;
    this.store.scheduleSave();
    this.send('CharMessage.NotifyProtectPwdOpResult', { m_nOpType: op, m_bResult: ok ? 1 : 0 });
    this._sendProtectPwdInfo();
  }

  _handleBuyThew() {
    if (!this._requireProtectPwd()) return;
    const todayCount = Number(this.account.thewBuy || 0);
    if (todayCount >= 10) {
      this.sendBulletin('Hôm nay bạn đã mua tối đa số lần Thể Lực (10 lần).', '#ffd700', 2);
      return;
    }
    const price = 20 * (1 + Math.min(4, Math.floor(todayCount / 2)));
    const paid = this.store.spendCoins(this.account, [{ m_coinType: 1, m_value: price }]);
    if (!paid.ok) {
      this.sendBulletin(`Không đủ Xu để mua Thể Lực (cần ${price} Xu).`, '#ff7b7b', 2);
      return;
    }
    this.account.thew = Math.min(999, (this.account.thew || 0) + 60);
    this.account.thewBuy = todayCount + 1;
    this.store.scheduleSave();
    this._sendThew();
    this.sendCurrency();
  }

  _resolveSkinChipSpec(skinId) {
    const id = Number(skinId) || 0;
    if (id <= 0) return null;
    const gd = this.manager.getGameData();
    const raw = gd && typeof gd.getTankSkinChip === 'function' ? gd.getTankSkinChip(id) : null;
    if (raw) {
      const schedule = Math.max(1, Number(raw.schedule) || 150);
      const cashCost = Math.max(1, Number(raw.cashCost) || 99);
      const tokenCost = Math.max(1, Number(raw.tokenCost) || 1);
      const batchCashCost = Math.max(1, Number(raw.batchCashCost) || (schedule >= 550 ? 999 : 980));
      const batchTokenCost = Math.max(1, Number(raw.batchTokenCost) || 10);
      return {
        itemId: id,
        schedule,
        cashCost,
        tokenCost,
        batchCashCost,
        batchTokenCost,
        skinRate2: Math.max(0, Number(raw.skinRate2) || 0),
        skinRate3: Math.max(0, Number(raw.skinRate3) || 0),
        skinRate4: Math.max(0, Number(raw.skinRate4) || 0),
      };
    }
    // Fallback for any valid skin item not explicitly listed in skinChips table
    const skinInfo = gd && typeof gd.getTankSkinByItem === 'function' ? gd.getTankSkinByItem(id) : null;
    const garEntry = (this.store.staticCatalogs && this.store.staticCatalogs.garage && this.store.staticCatalogs.garage.skin_items || {})[String(id)];
    const itemDef = gd && typeof gd.getItem === 'function' ? gd.getItem(id) : null;
    if (!skinInfo && !garEntry && !(itemDef && Number(itemDef.type) === 29)) {
      return null;
    }
    const quality = Number(
      (skinInfo && skinInfo.quality) ||
      (Array.isArray(garEntry) && garEntry[2]) ||
      (itemDef && itemDef.quality) ||
      4
    );
    const isSSS = quality >= 5;
    return {
      itemId: id,
      schedule: isSSS ? 550 : 150,
      cashCost: 99,
      tokenCost: 1,
      batchCashCost: isSSS ? 999 : 980,
      batchTokenCost: 10,
      skinRate2: 10,
      skinRate3: 150,
      skinRate4: 200,
    };
  }

  _hasPermanentSkin(skinId) {
    const id = Number(skinId) || 0;
    if (id <= 0) return false;
    const bag6 = this.store.getBag(this.account, 6) || [];
    return bag6.some(
      (it) => it && Number(it.m_templateId) === id && Number(it.m_count || 0) > 0 && Number(it.m_lifeTime || 0) === 0
    );
  }

  _grantTankSkinFromChip(skinId, opts = {}) {
    const id = Number(skinId) || 0;
    if (id <= 0) return null;
    if (!this.account.skinChips || typeof this.account.skinChips !== 'object') {
      this.account.skinChips = {};
    }
    const inst = this.store.addItem(this.account, 6, id, 1);
    if (inst && Number(inst.m_lifeTime || 0) > 0) {
      inst.m_lifeTime = 0;
      inst.m_extFlag = 0;
    }
    this.account.skinChips[String(id)] = 0;
    this.store.scheduleSave();
    this.send('ItemMessage.NotifyItemList', { m_contType: 6, m_itemVec: [inst], m_notifyType: 2 });
    this._syncSkinFrames();
    this.send('TankMessage.NotifyGetTankSkinResult', { m_nResult: 1, m_nSkinId: id });
    this._sendSkinChips();
    if (opts && opts.earlyUnlock) {
      this.sendBulletin('Chúc mừng! Nghiên cứu may mắn nhận ngay Skin hoàn chỉnh!', '#ffd700', 2);
    }
    return inst;
  }

  _handleBuySkinChip(val) {
    const skinId = Number(val.m_nSkinId) || 0;
    const batch = Number(val.m_bBatch) === 1;
    const coinType = Number(val.m_nCoinType) || 1;
    if (!skinId) return;

    if (!this.account.skinChips || typeof this.account.skinChips !== 'object') {
      this.account.skinChips = {};
    }
    const spec = this._resolveSkinChipSpec(skinId);
    if (!spec) {
      this.send('TankMessage.NotifySkinChipResult', { m_nResult: 0, m_nSkinId: skinId, m_nSchedule: 0 });
      this.sendBulletin('Skin này không hỗ trợ nghiên cứu.', '#ff7b7b', 2);
      return;
    }
    const maxSchedule = spec.schedule;

    // Post-unlock spend protection: never charge Xu or cards for a skin already owned!
    if (this._hasPermanentSkin(skinId)) {
      if (Number(this.account.skinChips[String(skinId)] || 0) !== 0) {
        this.account.skinChips[String(skinId)] = 0;
        this.store.scheduleSave();
      }
      this.send('TankMessage.NotifySkinChipResult', { m_nResult: 0, m_nSkinId: skinId, m_nSchedule: 0 });
      this.sendBulletin('Bạn đã sở hữu Skin này rồi.', '#ffd700', 2);
      return;
    }

    const cur = Math.max(0, Number(this.account.skinChips[String(skinId)] || 0));
    // Cap spend protection: never deduct currency for +0 progress; immediately unlock if already full!
    if (cur >= maxSchedule) {
      this._grantTankSkinFromChip(skinId);
      return;
    }

    const cardNeed = batch ? spec.batchTokenCost : spec.tokenCost;
    const cashCost = batch ? spec.batchCashCost : spec.cashCost;
    const haveCards = this.store.countItem(this.account, SKIN_CARD_ITEM);
    // Respect card priority ("Ưu tiên dùng Thẻ Nghiên Cứu Skin"): use cards if coinType===7 OR player has >= cardNeed cards
    if (coinType === 7 || haveCards >= cardNeed) {
      const cardRes = this.store.consumeMaterial(this.account, SKIN_CARD_ITEM, cardNeed);
      if (!cardRes.ok) {
        this.send('TankMessage.NotifySkinChipResult', {
          m_nResult: 0,
          m_nSkinId: skinId,
          m_nSchedule: cur,
        });
        this.sendBulletin(`Không đủ ${cardNeed} Thẻ Nghiên Cứu Skin.`, '#ff7b7b', 2);
        return;
      }
      this._emitMaterialUpdates(cardRes);
    } else {
      if (!this._requireProtectPwd()) return;
      const paid = this.store.spendCoins(this.account, [{ m_coinType: 1, m_value: cashCost }]);
      if (!paid.ok) {
        this.send('TankMessage.NotifySkinChipResult', {
          m_nResult: 0,
          m_nSkinId: skinId,
          m_nSchedule: cur,
        });
        this.sendBulletin('Không đủ Xu để nghiên cứu Skin.', '#ff7b7b', 2);
        return;
      }
    }

    // Roll progress with crit multipliers from systems.json skinChips (skinRate2/3/4 out of 1000)
    // plus small authentic chance (0.5% per pull) to unlock the complete skin immediately
    const pulls = batch ? 10 : 1;
    const r2 = spec.skinRate2;
    const r3 = spec.skinRate3;
    const r4 = spec.skinRate4;
    let gain = 0;
    let earlyUnlock = false;
    for (let i = 0; i < pulls; i++) {
      if (Math.random() < 0.005) {
        earlyUnlock = true;
      }
      const roll = Math.floor(Math.random() * 1000);
      if (roll < r2) gain += 40;
      else if (roll < r2 + r3) gain += 30;
      else if (roll < r2 + r3 + r4) gain += 20;
      else gain += 10;
    }
    const next = earlyUnlock ? maxSchedule : Math.min(maxSchedule, cur + gain);
    this.account.skinChips[String(skinId)] = next;
    this.store.scheduleSave();

    this.sendCurrency();
    this.send('TankMessage.NotifySkinChipResult', { m_nResult: 1, m_nSkinId: skinId, m_nSchedule: next });

    // Immediately unlock, persist, sync bag 6 + skin frames + activation when reaching max or early jackpot
    if (next >= maxSchedule) {
      this._grantTankSkinFromChip(skinId, { earlyUnlock });
    }
  }

  _handleGetTankSkin(skinId) {
    const id = Number(skinId) || 0;
    if (!id) return;
    if (!this.account.skinChips || typeof this.account.skinChips !== 'object') {
      this.account.skinChips = {};
    }
    // Idempotent: if already unlocked (e.g., auto-granted during _handleBuySkinChip), acknowledge cleanly without duplicating
    if (this._hasPermanentSkin(id)) {
      if (Number(this.account.skinChips[String(id)] || 0) !== 0) {
        this.account.skinChips[String(id)] = 0;
        this.store.scheduleSave();
      }
      this.send('TankMessage.NotifyGetTankSkinResult', { m_nResult: 1, m_nSkinId: id });
      return;
    }
    const spec = this._resolveSkinChipSpec(id);
    if (!spec) {
      this.send('TankMessage.NotifyGetTankSkinResult', { m_nResult: 0, m_nSkinId: id });
      return;
    }
    const cur = Math.max(0, Number(this.account.skinChips[String(id)] || 0));
    if (cur < spec.schedule) {
      this.send('TankMessage.NotifyGetTankSkinResult', { m_nResult: 0, m_nSkinId: id });
      return;
    }
    this._grantTankSkinFromChip(id);
  }

  _handleConvertItem(val) {
    const convVec = Array.isArray(val.m_convertVec) ? val.m_convertVec.slice(0, 50) : [];
    if (convVec.length === 0) return;
    const gd = this.manager.getGameData();
    const grantedItems = [];
    const grantedTanks = [];

    // Phase 1: Resolve all recipes & pre-validate ownership, convertMax, materials + currency atomically
    const plan = [];
    const totalMatNeed = new Map();
    const totalCoinNeed = new Map();
    let totalSilverOrCashNeed = 0;
    const pendingTanks = new Set();
    const pendingSkins = new Set();
    const pendingHalos = new Set();

    for (const req of convVec) {
      const convId = Number(req.m_nConvertId) || 0;
      let count = Math.max(1, Math.min(999, Math.trunc(Number(req.m_nConvertCnt) || 1)));
      let recipe =
        (gd && typeof gd.getItemConvert === 'function' ? gd.getItemConvert(convId) : null) ||
        BONFIRE_CONVERTS[convId] ||
        null;
      if (!recipe && convId >= 49000000 && gd && typeof gd.getTankConvertRecipe === 'function') {
        recipe = gd.getTankConvertRecipe(10000000 + (convId % 1000));
      }
      if (!recipe) {
        this.sendBulletin(`Công thức đổi #${convId} không tồn tại.`, '#ff7b7b', 2);
        return;
      }
      const convertMax = Number(recipe.convertMax || 0);
      if (convertMax > 0 && count > convertMax) {
        this.sendBulletin(`Số lượng đổi tối đa mỗi lần cho công thức này là ${convertMax}.`, '#ff7b7b', 2);
        return;
      }

      // Resolve output tank/skin/halo BEFORE spending mats/coins to guard duplicate permanent ownership!
      // Note: item_convert rows for skins (contType=6) and tank eggs (type=27) also set recipe.tankId as tank metadata,
      // so only treat the recipe as a Tank grant when newItemId is a Tank ID, a Tank Card (type=46), or empty with tankId>0.
      const outItemId = Number(recipe.newItemId || 0);
      const outMeta = outItemId > 0 && gd && typeof gd.getItem === 'function' ? gd.getItem(outItemId) : null;
      let outTankId = 0;
      if (outItemId >= 10000000 && outItemId < 10100000) {
        outTankId = outItemId;
      } else if (outMeta && Number(outMeta.type) === 46 && Number(outMeta.reuseA) > 0) {
        outTankId = Number(outMeta.reuseA);
      } else if (!outItemId && Number(recipe.tankId || 0) > 0) {
        outTankId = Number(recipe.tankId);
      }
      const outCont = outItemId > 0 ? this.store.resolveItemContainer(outItemId, 2) : 0;
      const isPermHalo =
        outTankId === 0 &&
        outItemId > 0 &&
        (SUPPORTED_HALO_SET.has(outItemId) || outCont === 9);
      const isPermSkin = outTankId === 0 && !isPermHalo && outItemId > 0 && outCont === 6;

      if (outTankId > 0) {
        const alreadyTank =
          pendingTanks.has(outTankId) ||
          this.account.tanks.some((t) => Number(t.m_tpltId) === outTankId && Number(t.m_contType || 0) === 0);
        if (alreadyTank) {
          this.sendBulletin('Bạn đã sở hữu Tank này vĩnh viễn!', '#ffd700', 2);
          return;
        }
        pendingTanks.add(outTankId);
        count = 1;
      } else if (isPermSkin) {
        if (pendingSkins.has(outItemId) || this._hasPermanentSkin(outItemId)) {
          this.sendBulletin('Bạn đã sở hữu Skin này vĩnh viễn!', '#ffd700', 2);
          return;
        }
        pendingSkins.add(outItemId);
        count = 1;
      } else if (isPermHalo) {
        const alreadyHalo =
          pendingHalos.has(outItemId) ||
          this.store
            .getBag(this.account, 9)
            .some(
              (it) =>
                Number(it.m_templateId) === outItemId &&
                Number(it.m_count || 0) > 0 &&
                Number(it.m_lifeTime || 0) === 0 &&
                (Number(it.m_extFlag || 0) & 4) === 0
            );
        if (alreadyHalo) {
          this.sendBulletin('Bạn đã sở hữu Vòng sáng này vĩnh viễn!', '#ffd700', 2);
          return;
        }
        pendingHalos.add(outItemId);
        count = 1;
      }

      const mats = (recipe.materials || []).filter((m) => Number(m.itemId) > 0 && Number(m.count) > 0);
      for (const m of mats) {
        const tid = Number(m.itemId);
        totalMatNeed.set(tid, (totalMatNeed.get(tid) || 0) + Number(m.count) * count);
      }
      const priceTotal = Math.max(0, Number(recipe.price || 0)) * count;
      const coinType = Number(recipe.coinType || 0);
      let payMode = 'none';
      if (priceTotal > 0 && coinType > 0) {
        if (coinType === 7) {
          const prevToken = totalMatNeed.get(8000005) || 0;
          payMode = 'token';
          totalMatNeed.set(8000005, prevToken + priceTotal);
        } else if (coinType === 3) {
          payMode = 'silver_or_cash';
          totalSilverOrCashNeed += priceTotal;
        } else {
          payMode = 'coin';
          totalCoinNeed.set(coinType, (totalCoinNeed.get(coinType) || 0) + priceTotal);
        }
      }
      plan.push({ recipe, count, mats, priceTotal, coinType, payMode, outTankId, outItemId, outCont });
    }

    for (const [tid, needQty] of totalMatNeed.entries()) {
      if (this.store.countItem(this.account, tid) < needQty) {
        this.sendBulletin('Không đủ vật liệu để ghép/đổi.', '#ff7b7b', 2);
        return;
      }
    }
    for (const [ct, needVal] of totalCoinNeed.entries()) {
      const key = this.store.coinKeyForType(ct);
      if ((Number(this.account.currency[key]) || 0) < needVal) {
        this.sendBulletin('Không đủ tiền tệ để ghép/đổi.', '#ff7b7b', 2);
        return;
      }
    }
    if ((totalCoinNeed.get(1) || 0) > 0 || (totalCoinNeed.get(3) || 0) > 0 || totalSilverOrCashNeed > 0) {
      if (!this._requireProtectPwd()) return;
    }
    if (totalSilverOrCashNeed > 0) {
      const remSilver = Math.max(0, (Number(this.account.currency.m_iSilver) || 0) - (totalCoinNeed.get(3) || 0));
      const remCash = Math.max(0, (Number(this.account.currency.m_iCash) || 0) - (totalCoinNeed.get(1) || 0));
      if (remSilver + remCash < totalSilverOrCashNeed) {
        this.sendBulletin('Không đủ Xu Khóa / Xu để ghép/đổi.', '#ff7b7b', 2);
        return;
      }
    }

    // Phase 2: All checks passed — deduct & grant
    for (const step of plan) {
      const { recipe, count, mats, priceTotal, coinType, payMode, outTankId, outItemId, outCont } = step;
      for (const m of mats) {
        const res = this.store.consumeMaterial(this.account, m.itemId, Number(m.count) * count);
        if (res.ok) this._emitMaterialUpdates(res);
      }
      if (payMode === 'token') {
        const tRes = this.store.consumeMaterial(this.account, 8000005, priceTotal);
        if (tRes.ok) this._emitMaterialUpdates(tRes);
      } else if (payMode === 'gold') {
        this.store.spendCoins(this.account, [{ m_coinType: 2, m_value: priceTotal }]);
      } else if (payMode === 'silver_or_cash') {
        const takeSilver = Math.min(Number(this.account.currency.m_iSilver) || 0, priceTotal);
        const takeCash = priceTotal - takeSilver;
        const vec = [];
        if (takeSilver > 0) vec.push({ m_coinType: 3, m_value: takeSilver });
        if (takeCash > 0) vec.push({ m_coinType: 1, m_value: takeCash });
        this.store.spendCoins(this.account, vec);
      } else if (payMode === 'coin') {
        this.store.spendCoins(this.account, [{ m_coinType: coinType, m_value: priceTotal }]);
      }

      // Grant permanent Tank (triggers client tank_achieved celebration via NotifyTankList m_notifyType=2, m_contType=0!)
      if (outTankId > 0) {
        const ownRes = this.store.ensureTankOwned(this.account, outTankId, false);
        const tInst = ownRes && ownRes.ok ? ownRes.tank : this.store.addTank(this.account, outTankId, { contType: 0, level: 1 });
        if (tInst) {
          this.send('TankMessage.UpdateTankInstance', { m_tankInst: tInst, m_opType: 1 });
          this.send('TankMessage.NotifyTankList', { m_tankVec: [tInst], m_notifyType: 2, m_contType: 0 });
          grantedTanks.push(outTankId);
        }
      } else if (outItemId > 0) {
        const qty = Math.max(1, Number(recipe.newItemCount || 1)) * count;
        const cont = outCont || this.store.resolveItemContainer(outItemId, 2);
        const inst = this.store.addItem(this.account, cont, outItemId, qty);
        if (cont === 6) {
          this.send('ItemMessage.NotifyItemList', { m_contType: 6, m_itemVec: [inst], m_notifyType: 2 });
          this._syncSkinFrames();
        } else {
          this.send('ItemMessage.UpdateItemInstance', { m_contType: cont, m_item: inst });
        }
        grantedItems.push({ m_itemId: outItemId, m_count: qty });
      }
    }

    this.store.scheduleSave();
    this.sendCurrency();
    if (grantedTanks.length > 0) {
      this._sendExpeditionState();
    }
    this.send('ItemMessage.NotifySettleAward', {
      m_opType: 2,
      m_info: {
        m_cash: 0,
        m_gift: 0,
        m_golden: 0,
        m_glory: 0,
        m_settleItemVec: grantedItems.length ? [{ m_nType: 0, m_itemVec: grantedItems }] : [],
        m_tankVec: grantedTanks,
        m_exp: 0,
        m_fizz: 0,
      },
      m_isShow: 1,
      m_nExtInfo: 0,
    });
  }

  _applyItemBoxGrant(boxRes, mult = 1, fallbackGold = 0) {
    const qty = Math.max(1, Math.min(999, Math.trunc(Number(mult) || 1)));
    const acc = this.account;
    let cashGain = 0;
    let goldGain = 0;
    let silverGain = 0;
    let expGain = 0;
    const settleItems = [];
    const settleTanks = [];
    let tanksChanged = false;
    let spraysChanged = false;

    if (boxRes && boxRes.ok) {
      cashGain = Math.max(0, Math.trunc(Number(boxRes.cash || 0))) * qty;
      goldGain = Math.max(0, Math.trunc(Number(boxRes.golden || 0))) * qty;
      silverGain = Math.max(0, Math.trunc(Number(boxRes.silver || 0))) * qty;
      expGain = Math.max(0, Math.trunc(Number(boxRes.exp || 0))) * qty;
      const vipPts = Math.max(0, Math.trunc(Number(boxRes.vipPoints || 0))) * qty;
      const vipHours = Math.max(0, Math.trunc(Number(boxRes.vipHours || 0))) * qty;
      const superVipHours = Math.max(0, Math.trunc(Number(boxRes.superVipHours || 0))) * qty;
      let grantedSpecial = vipPts > 0 || vipHours > 0 || superVipHours > 0;
      if (grantedSpecial) {
        const now = nowSec();
        if (vipPts > 0) {
          acc.vipPoints = (Number(acc.vipPoints) || 0) + vipPts;
          acc.vipPointsAddToday = (Number(acc.vipPointsAddToday) || 0) + vipPts;
        }
        if (vipHours > 0) {
          acc.vipEndTime = Math.max(now, Number(acc.vipEndTime || 0)) + vipHours * 3600;
        }
        if (superVipHours > 0) {
          acc.superVipEndTime = Math.max(now, Number(acc.superVipEndTime || 0)) + superVipHours * 3600;
        }
        this.send('VipMessage.NotifyVipChange', {
          m_nPoints: Math.max(0, Number(acc.vipPoints || 0)),
          m_nEnded: Math.max(0, Number(acc.vipEndTime || 0)),
          m_nAddTime: vipHours * 3600,
          m_nTodayAddPoints: Math.max(0, Number(acc.vipPointsAddToday || vipPts)),
          m_superVipEndTime: Math.max(0, Number(acc.superVipEndTime || 0)),
          m_superVipAddTime: superVipHours * 3600,
        });
        this._sendStages();
      }
      const meritGain = Math.max(0, Math.trunc(Number(boxRes.merit || 0))) * qty;
      const guildFundGain = Math.max(0, Math.trunc(Number(boxRes.guildFund || 0))) * qty;
      if (meritGain > 0 || guildFundGain > 0) {
        const mg = this.store.getMemberGuild(acc.accountOid);
        if (mg && mg.member) {
          if (meritGain > 0) {
            mg.member.merit = (Number(mg.member.merit) || 0) + meritGain;
            mg.member.allMerit = (Number(mg.member.allMerit) || 0) + meritGain;
            this.send('TeamMessage.UpdateMemberInfo', { m_info: buildMemberInfoStruct(this.store, mg.member) });
          }
          if (guildFundGain > 0 && mg.guild) {
            mg.guild.coin = (Number(mg.guild.coin) || 0) + guildFundGain;
            this.manager.broadcastGuild(mg.guild, 'TeamMessage.UpdateGuildInfo', {
              m_info: buildGuildInfoStruct(this.store, mg.guild),
              m_nType: 1,
            });
          }
          grantedSpecial = true;
        } else {
          // Not in a guild yet — grant fallback Bạc & inform cleanly instead of swallowing card
          goldGain += 5000 * qty;
          this.sendBulletin('Bạn chưa gia nhập Quân Đoàn nên Thẻ Team được quy đổi thành Bạc!', '#ffd700', 2);
        }
      }
      if (Array.isArray(boxRes.buffs) && boxRes.buffs.length > 0) {
        if (!acc.activeBuffs || typeof acc.activeBuffs !== 'object') acc.activeBuffs = {};
        const now = nowSec();
        for (const bf of boxRes.buffs) {
          const bField = bf.field || '';
          if (bField) {
            if (bf.isUse) {
              acc.activeBuffs[bField] = (Number(acc.activeBuffs[bField]) || 0) + Math.max(1, Number(bf.count || 1)) * qty;
            } else {
              const addSec = Math.max(3600, Number(bf.durationSec || (bf.hours || bf.count || 1) * 3600)) * qty;
              acc.activeBuffs[bField] = Math.max(now, Number(acc.activeBuffs[bField] || 0)) + addSec;
            }
          } else {
            const bKey = Number(bf.type) === 2 ? 'materialDoubleTime' : 'expDoubleTime';
            const addSec = Math.max(3600, Number(bf.durationSec || (bf.hours || bf.count || 1) * 3600)) * qty;
            acc.activeBuffs[bKey] = Math.max(now, Number(acc.activeBuffs[bKey] || 0)) + addSec;
          }
        }
        grantedSpecial = true;
      }
      if (grantedSpecial) boxRes._appliedSpecial = true;

      if (cashGain > 0) acc.currency.m_iCash = (Number(acc.currency.m_iCash) || 0) + cashGain;
      if (goldGain > 0) acc.currency.m_iGolden = (Number(acc.currency.m_iGolden) || 0) + goldGain;
      if (silverGain > 0) acc.currency.m_iSilver = (Number(acc.currency.m_iSilver) || 0) + silverGain;

      // Items
      for (const entry of Array.isArray(boxRes.items) ? boxRes.items : []) {
        const tid = Number(entry.itemId || entry.id || 0);
        const cnt = Math.max(1, Math.trunc(Number(entry.count || 1))) * qty;
        if (tid <= 0) continue;
        const destCont = this.store.resolveItemContainer(tid, 2);
        const inst = this.store.addItem(acc, destCont, tid, cnt);
        this.send('ItemMessage.UpdateItemInstance', { m_contType: destCont, m_item: inst });
        settleItems.push({ m_itemId: tid, m_count: cnt });
      }

      // Tanks (permanent or trial — NEVER promote trial tank to permanent on 2nd use!)
      const newlyGrantedPermTanks = [];
      for (const tEntry of Array.isArray(boxRes.tanks) ? boxRes.tanks : []) {
        const tankId = Number(typeof tEntry === 'number' ? tEntry : (tEntry.tankId || tEntry.id || 0));
        if (tankId <= 0) continue;
        const trialMin = typeof tEntry === 'object' ? Number(tEntry.trialMinutes || 0) : 0;
        const existing = acc.tanks.find((t) => Number(t.m_tpltId) === tankId);
        if (trialMin > 0) {
          if (existing && Number(existing.m_contType || 0) === 0) {
            // Already owned permanently; keep permanent
          } else if (existing && Number(existing.m_contType) === 1) {
            existing.m_existTime = Math.max(nowSec(), Number(existing.m_existTime || 0)) + trialMin * 60 * qty;
            this.send('TankMessage.UpdateTankInstance', { m_tankInst: existing, m_opType: 1 });
            settleTanks.push(tankId);
            tanksChanged = true;
          } else {
            const tObj = this.store._makeTankEntry(acc.accountId, tankId, false);
            tObj.m_contType = 1;
            tObj.m_existTime = nowSec() + trialMin * 60 * qty;
            acc.tanks.push(tObj);
            this.send('TankMessage.UpdateTankInstance', { m_tankInst: tObj, m_opType: 1 });
            settleTanks.push(tankId);
            tanksChanged = true;
          }
        } else {
          // Permanent tank grant — if already permanently owned, convert to 10 Tank Shards (fallback 50k Bạc + 5x 3000148)
          const gd = this.manager.getGameData();
          const tkMeta = gd && typeof gd.getTank === 'function' ? gd.getTank(tankId) : null;
          for (let k = 0; k < qty; k++) {
            const alreadyPerm = acc.tanks.some(
              (t) => Number(t.m_tpltId) === tankId && Number(t.m_contType || 0) === 0
            );
            if (alreadyPerm) {
              const chipId = Number((tkMeta && tkMeta.chipId) || 0);
              const tankName = (tkMeta && tkMeta.name) || `Tank #${tankId}`;
              if (chipId > 0) {
                const chipCont = this.store.resolveItemContainer(chipId, 3);
                const chipInst = this.store.addItem(acc, chipCont, chipId, 10);
                this.send('ItemMessage.UpdateItemInstance', { m_contType: chipCont, m_item: chipInst });
                const prevSettle = settleItems.find((si) => si.m_itemId === chipId);
                if (prevSettle) prevSettle.m_count += 10;
                else settleItems.push({ m_itemId: chipId, m_count: 10 });
                this.sendBulletin(`Đã sở hữu ${tankName}, quy đổi thành 10 Mảnh Tank!`, '#ffd700', 2);
              } else {
                goldGain += 50000;
                acc.currency.m_iGolden = (Number(acc.currency.m_iGolden) || 0) + 50000;
                const altCont = this.store.resolveItemContainer(3000148, 3);
                const altInst = this.store.addItem(acc, altCont, 3000148, 5);
                this.send('ItemMessage.UpdateItemInstance', { m_contType: altCont, m_item: altInst });
                const prevAlt = settleItems.find((si) => si.m_itemId === 3000148);
                if (prevAlt) prevAlt.m_count += 5;
                else settleItems.push({ m_itemId: 3000148, m_count: 5 });
                this.sendBulletin(`Đã sở hữu ${tankName}, quy đổi thành 50.000 Bạc và 5 Thạch Anh Mặt Trời!`, '#ffd700', 2);
              }
            } else {
              const ownRes = this.store.ensureTankOwned(acc, tankId, false);
              if (ownRes.ok) {
                this.send('TankMessage.UpdateTankInstance', { m_tankInst: ownRes.tank, m_opType: 1 });
                newlyGrantedPermTanks.push(ownRes.tank);
                settleTanks.push(tankId);
                tanksChanged = true;
              }
            }
          }
        }
      }
      if (newlyGrantedPermTanks.length > 0) {
        this.send('TankMessage.NotifyTankList', { m_tankVec: newlyGrantedPermTanks, m_notifyType: 2, m_contType: 0 });
      }

      // Skins (bag 6)
      let skinsGranted = false;
      for (const sk of Array.isArray(boxRes.skins) ? boxRes.skins : []) {
        const skinItemId = Number(typeof sk === 'number' ? sk : (sk.itemId || sk.externalId || 0));
        if (skinItemId <= 0) continue;
        const bag6 = this.store.getBag(acc, 6);
        if (!bag6.some((x) => Number(x.m_templateId) === skinItemId)) {
          const inst = this.store.addItem(acc, 6, skinItemId, 1);
          this.send('ItemMessage.UpdateItemInstance', { m_contType: 6, m_item: inst });
          skinsGranted = true;
        }
        settleItems.push({ m_itemId: skinItemId, m_count: 1 });
      }
      if (skinsGranted) this._syncSkinFrames();

      // Sprays
      for (const spId of Array.isArray(boxRes.sprays) ? boxRes.sprays : []) {
        const sid = Number(spId || 0);
        if (sid > 0 && !acc.sprays.includes(sid)) {
          acc.sprays.push(sid);
          this.send('ItemMessage.NotifyAddSpray', { m_sprayId: sid });
          spraysChanged = true;
        }
      }

      // Honors / Titles
      const addedHonors = [];
      if (!Array.isArray(acc.honors)) acc.honors = [];
      const existingHonorIds = new Set(
        acc.honors.map((h) => Number(h && typeof h === 'object' ? (h.nHonorId || h.honor_id || h.id) : h) || 0)
      );
      for (const hId of Array.isArray(boxRes.honors) ? boxRes.honors : []) {
        const hid = Number(hId && typeof hId === 'object' ? (hId.nHonorId || hId.id) : hId) || 0;
        if (hid <= 0 || existingHonorIds.has(hid)) continue;
        existingHonorIds.add(hid);
        const hEntry = { nHonorId: hid, nGainTime: nowSec() };
        acc.honors.push(hEntry);
        addedHonors.push(hEntry);
      }
      if (addedHonors.length > 0) {
        this.send('CharMessage.NotifyHonorList', { m_honorList: addedHonors, m_nOpType: 2 });
        boxRes._appliedSpecial = true;
      }
    }

    if (
      cashGain === 0 &&
      goldGain === 0 &&
      silverGain === 0 &&
      expGain === 0 &&
      settleItems.length === 0 &&
      settleTanks.length === 0 &&
      !spraysChanged &&
      !(boxRes && boxRes._appliedSpecial) &&
      fallbackGold > 0
    ) {
      goldGain = fallbackGold * qty;
      acc.currency.m_iGolden = (Number(acc.currency.m_iGolden) || 0) + goldGain;
    }

    let expRes = { leveledUp: false };
    if (expGain > 0) {
      expRes = this.store.addExp(acc, expGain);
    }

    this.store.scheduleSave();
    if (cashGain > 0 || goldGain > 0 || silverGain > 0) this.sendCurrency();
    if (expGain > 0) {
      this.send('CharMessage.NotifyCharExp', { m_nExp: acc.exp, m_iAddExp: expGain, m_type: 1 });
      if (expRes.leveledUp) {
        this.send('CharMessage.NotifyAddLevel', { m_nChar: acc.accountOid, m_nLevel: acc.level, m_type: 1 });
      }
    }
    if (tanksChanged) {
      this.send('TankMessage.NotifyTankList', { m_tankVec: acc.tanks, m_notifyType: 1, m_contType: 0 });
      this._sendExpeditionState();
    }
    if (spraysChanged) {
      this.send('ItemMessage.NotifySprayList', { m_sprayList: acc.sprays });
    }

    this.send('ItemMessage.NotifySettleAward', {
      m_opType: 2,
      m_info: {
        m_cash: cashGain,
        m_gift: silverGain,
        m_golden: goldGain,
        m_glory: 0,
        m_settleItemVec: settleItems.length ? [{ m_nType: 0, m_itemVec: settleItems }] : [],
        m_tankVec: settleTanks,
        m_exp: expGain,
        m_fizz: 0,
      },
      m_isShow: 1,
      m_nExtInfo: 0,
    });
  }

  _handleSelAwardUseRaw(body) {
    if (!body || body.length < 14) return;
    const cont = body.readUInt32LE(0);
    if (cont !== 2 && cont !== 3) return;
    const slot = body.readInt16LE(4);
    const reqCount = Math.max(1, Math.min(99, body.readInt32LE(6)));
    const pick = Math.max(1, Math.min(8, body.readInt32LE(10)));
    const list = this.store.getBag(this.account, cont);
    const it = list.find((x) => Number(x.m_slotNo) === slot);
    if (!it) return;

    const haveCount = Math.max(1, Math.trunc(Number(it.m_count || 1)));
    const count = Math.min(reqCount, haveCount);
    const templateId = Number(it.m_templateId);
    const rem = this.store.removeItemBySlot(this.account, cont, slot, count);
    if (!rem.removed) return;
    if (rem.deleted) {
      this.send('ItemMessage.NotifyDeleteItem', { m_contType: cont, m_slotVec: [slot], m_itemUuidVec: [rem.item.m_itemUuid] });
    } else if (rem.item) {
      this.send('ItemMessage.UpdateItemInstance', { m_contType: cont, m_item: rem.item });
    }

    const gd = this.manager.getGameData();
    if (gd && typeof gd.openItemBox === 'function') {
      const rolled = gd.openItemBox(templateId, pick - 1);
      if (rolled && rolled.ok) {
        this._applyItemBoxGrant(rolled, count, 2000);
        return;
      }
    }

    const box = gd && typeof gd.getItemPresents === 'function' ? gd.getItemPresents(templateId) : null;
    const chosen = Array.isArray(box) && box.length > 0 ? box[Math.min(pick - 1, box.length - 1)] : null;
    if (chosen && Number(chosen.itemId || chosen.id) > 0) {
      this._applyItemBoxGrant(
        { ok: true, items: [{ itemId: Number(chosen.itemId || chosen.id), count: Math.max(1, Number(chosen.count || 1)) }] },
        count,
        0
      );
    } else {
      this._applyItemBoxGrant(null, count, 2000);
    }
  }

  // ============================================================================
  // Character / GM / Shop / Bag / Garage / Mail / Talent / Crystal / Friends
  // ============================================================================
  _handleCreateCharRaw(body) {
    if (!this.account) return;
    let sex = 1;
    let rawName = '';
    if (body && body.length >= 6) {
      sex = body.readUInt32LE(0) === 2 ? 2 : 1;
      const nameLen = body.readUInt16LE(4);
      if (nameLen > 0 && 6 + nameLen <= body.length) {
        rawName = body.subarray(6, 6 + nameLen).toString('utf8').trim();
      }
    }
    if (rawName.length < 2 || rawName.length > 15) {
      this.send('CharMessage.CharCreateFail', { m_reason: 1 });
      this.sendBulletin('Tên nhân vật phải từ 2 đến 15 ký tự.', '#ff7b7b', 2);
      return;
    }
    const lower = rawName.toLowerCase();
    const conflict = this.store.getAllAccounts().some(
      (a) => a && a.accountOid !== this.account.accountOid && String(a.name || '').trim().toLowerCase() === lower
    );
    if (conflict) {
      this.send('CharMessage.CharCreateFail', { m_reason: 2 });
      this.sendBulletin('Tên nhân vật đã được sử dụng.', '#ff7b7b', 2);
      return;
    }
    this.account.sex = sex;
    this.account.name = rawName;
    this.account.hasChar = true;
    this.store.scheduleSave();
    this.sendRaw(1012, Buffer.alloc(0));
    this.send('CharMessage.NotifyCharList', {
      m_list: [{ m_basic: buildCharBasic(this.account), m_charUuid: this.account.charUuid }],
    });
    this.enterWorld();
  }

  _handleUseSprayRaw(body) {
    if (!body || body.length < 4) return;
    const id = body.readUInt32LE(0);
    if (id <= 0) return;
    const ownedSprays = Array.isArray(this.account.sprays) ? this.account.sprays.map(Number) : [];
    if (!ownedSprays.includes(id)) {
      this.sendBulletin('Bạn chưa sở hữu Hình Phun này!', '#ff7b7b', 2);
      return;
    }
    if (Number(this.account.sprayId || 0) !== id) {
      const canRes = this.store.consumeMaterial(this.account, 2600001, 1);
      if (!canRes.ok) {
        this.sendBulletin('Đổi Hình Phun cần 1 Bình Sơn (2600001)!', '#ff7b7b', 2);
        return;
      }
      this._emitMaterialUpdates(canRes);
    }
    this.account.sprayId = id;
    this.store.scheduleSave();
    this.send('CharMessage.NotifyChangeSpray', { m_sprayId: id });
    const activeTank = this.store.getActiveTank(this.account);
    if (activeTank) this._broadcastRoomAppearance(activeTank);
  }

  _handleChangeName(val) {
    const newName = String(val.m_newName || '').trim().slice(0, 15);
    if (!newName || newName.length < 2) {
      this.send('CharMessage.NotifyRenameResult', { m_result: 0, m_uuid: this.account.charUuid, m_name: this.account.name, m_sexes: this.account.sex });
      this.sendBulletin('Tên nhân vật phải từ 2 đến 15 ký tự.', '#ff7b7b', 2);
      return;
    }
    const existing = this.store.getAccountByName(newName);
    if (existing && existing.accountOid !== this.account.accountOid) {
      this.send('CharMessage.NotifyRenameResult', { m_result: 0, m_uuid: this.account.charUuid, m_name: this.account.name, m_sexes: this.account.sex });
      this.sendBulletin('Tên nhân vật này đã tồn tại.', '#ff7b7b', 2);
      return;
    }
    const cardRes = this.store.consumeMaterial(this.account, PLAYER_RENAME_CARD, 1);
    if (!cardRes.ok) {
      this.send('CharMessage.NotifyRenameResult', { m_result: 0, m_uuid: this.account.charUuid, m_name: this.account.name, m_sexes: this.account.sex });
      this.sendBulletin('Cần Thẻ Đổi Tên nhân vật để thực hiện.', '#ff7b7b', 2);
      return;
    }
    this._emitMaterialUpdates(cardRes);
    this.account.name = newName;
    if (Number(val.m_sexes) === 1 || Number(val.m_sexes) === 2) {
      this.account.sex = Number(val.m_sexes);
    }
    this.store.scheduleSave();
    this.send('CharMessage.NotifyRenameResult', {
      m_result: 1,
      m_uuid: this.account.charUuid,
      m_name: newName,
      m_sexes: this.account.sex,
    });
    // Refresh room & friends caches with updated name
    const activeTank = this.store.getActiveTank(this.account);
    if (activeTank) this._broadcastRoomAppearance(activeTank);
    this.manager.notifyFriendsOfStatus(this.account);
    // game_client.gd:3390 listens for bulletin starting with "Đã đổi tên thành "
    this.sendBulletin(`Đã đổi tên thành ${newName}`, '#66ff99', 2);
  }

  _handleChangeHonor(val) {
    const ownedHonors = new Set(
      Array.isArray(this.account.honors)
        ? this.account.honors.map((h) => Number(h && typeof h === 'object' ? (h.nHonorId || h.honor_id || h.id) : h) || 0)
        : []
    );
    const seen = new Set();
    const ids = [val.m_nHonorId, val.m_nHonorId2, val.m_nHonorId3, val.m_nHonorId4]
      .map((x) => Number(x) || 0)
      .filter((x) => {
        if (x <= 0 || !ownedHonors.has(x) || seen.has(x)) return false;
        seen.add(x);
        return true;
      });
    this.account.honorsWorn = ids;
    this.account.honorId = ids[0] || 0;
    this.store.scheduleSave();
    this.send('CharMessage.NotifyHonor', {
      m_honorId: ids[0] || 0,
      m_honorId2: ids[1] || 0,
      m_honorId3: ids[2] || 0,
      m_honorId4: ids[3] || 0,
    });
    const activeTank = this.store.getActiveTank(this.account);
    if (activeTank) this._broadcastRoomAppearance(activeTank);
  }

  _handleCharState(val) {
    const targetUuid = String(val.m_targetUuid || '');
    const targetAcc = this.store.getAccountByUuid(targetUuid);
    const targetSess = targetAcc ? this.manager.getOnlineSession(targetAcc.accountOid) : null;
    const mg = targetAcc ? this.store.getMemberGuild(targetAcc.accountOid) : null;
    let state = 0;
    let roomId = 0;
    let roomType = 0;
    let sceneId = 0;
    if (targetSess) {
      if (targetSess.battle) {
        state = 4;
        sceneId = targetSess.battle.sceneId || 0;
        roomType = targetSess.battle.roomType || 1;
      } else if (targetSess.room) {
        state = 2;
        roomId = targetSess.room.id || 0;
        roomType = targetSess.room.type || 1;
      } else {
        state = 1;
      }
    }
    this.send('CharMessage.NotifyCharState', {
      m_szTargetUuid: targetUuid,
      m_nState: state,
      m_nRoomId: roomId,
      m_nRoomType: roomType,
      m_nSceneId: sceneId,
      m_nGuildId: mg ? mg.guild.id : 0,
      m_nGuildLevel: mg ? mg.guild.level : 0,
      m_szGuildName: mg ? mg.guild.name : '',
      m_nTeamId: mg && mg.team ? mg.team.id : 0,
      m_nTeamLevel: mg && mg.team ? mg.team.level : 0,
      m_szTeamName: mg && mg.team ? mg.team.name : '',
    });
  }

  _handleGmCommand(cmd) {
    const text = String(cmd || '').trim();
    if (!text) return;
    if (this.manager.handleGlobalSlashCommand(this, text)) return;
    const lower = text.toLowerCase();
    const stripped = lower.startsWith('/') ? text.slice(1).trim() : text;
    const tokens = stripped.split(/\s+/);
    const action = (tokens[0] || '').toLowerCase();

    if (action === 'banchat' || action === 'banaccount' || action === 'unbanchat' || action === 'unbanaccount') {
      if (Number(this.account.gmLevel || 0) <= 0) {
        this.sendBulletin('Bạn không có quyền GM để thực hiện lệnh này.', '#ff7b7b', 2);
        return;
      }
      // Supports gm_option.gd format: "banchat -n <name> -t <days>" AND positional: "banchat <name> <minutes>"
      let targetName = '';
      let durSec = 0;
      const nIdx = tokens.indexOf('-n');
      const tIdx = tokens.indexOf('-t');
      if (nIdx >= 0) {
        const endIdx = tIdx > nIdx ? tIdx : tokens.length;
        targetName = tokens.slice(nIdx + 1, endIdx).join(' ').trim();
      } else if (tokens.length >= 2) {
        targetName = tokens[1];
      }
      if (action === 'banchat' || action === 'banaccount') {
        if (tIdx >= 0 && tokens[tIdx + 1] != null) {
          const days = Math.max(0, Math.min(365, Number(tokens[tIdx + 1]) || 0));
          durSec = Math.round(days * 86400);
        } else if (tokens.length >= 3) {
          const mins = Math.max(0, Math.min(525600, Number(tokens[tokens.length - 1]) || 0));
          durSec = Math.round(mins * 60);
        } else {
          durSec = 86400;
        }
      }
      if (!targetName) {
        this.sendBulletin(`Cú pháp: ${action} -n <tên> -t <ngày> hoặc ${action} <tên> <phút>`, '#ffd700', 2);
        return;
      }
      const targetAcc = this.store.getAccountByName(targetName);
      if (!targetAcc) {
        this.sendBulletin(`GM: Không tìm thấy người chơi "${targetName}".`, '#ff7b7b', 2);
        return;
      }
      if (targetAcc.accountOid === this.account.accountOid) {
        this.sendBulletin('GM: Không thể tự xử phạt chính mình.', '#ff7b7b', 2);
        return;
      }
      const now = nowSec();
      const targetSess = this.manager.getOnlineSession(targetAcc.accountOid);
      if (action === 'banchat' || action === 'unbanchat') {
        targetAcc.chatBanUntil = durSec > 0 ? now + durSec : 0;
        this.store.scheduleSave();
        const label = durSec > 0 ? `${Math.max(1, Math.ceil(durSec / 60))} phút` : 'đã gỡ cấm';
        this.sendBulletin(`GM: Đã ${durSec > 0 ? `cấm chat ${targetAcc.name} (${label})` : `gỡ cấm chat cho ${targetAcc.name}`}.`, '#66ff99', 2);
        if (targetSess) {
          targetSess.sendBulletin(
            durSec > 0 ? `Bạn đã bị GM cấm chat (${label}).` : 'Bạn đã được GM gỡ cấm chat.',
            durSec > 0 ? '#ff7b7b' : '#66ff99',
            2
          );
        }
        return;
      }
      // banaccount / unbanaccount
      targetAcc.accountBanUntil = durSec > 0 ? now + durSec : 0;
      this.store.scheduleSave();
      const label = durSec > 0 ? `${Math.max(1, Math.ceil(durSec / 60))} phút` : 'đã mở khóa';
      this.sendBulletin(`GM: Đã ${durSec > 0 ? `khóa tài khoản ${targetAcc.name} (${label})` : `mở khóa tài khoản ${targetAcc.name}`}.`, '#66ff99', 2);
      if (durSec > 0 && targetSess) {
        targetSess.sendBulletin(`Tài khoản của bạn đã bị GM khóa (${label}).`, '#ff7b7b', 2);
        targetSess.send('AuthMessage.CloseSessionConfirm', { m_reason: 2 });
        this.manager.handleDisconnect(targetSess);
        try {
          targetSess.ws.close(1008);
        } catch (_) {}
      }
      return;
    }

    if (lower.startsWith('/gold')) {
      const n = Math.max(1, Math.min(10000000, Number(text.split(/\s+/)[1]) || 100000));
      this.account.currency.m_iGolden += n;
      this.store.scheduleSave();
      this.sendCurrency();
      this.sendBulletin(`GM: +${n} Bạc`, '#66ff99', 1);
    } else if (lower.startsWith('/cash')) {
      const n = Math.max(1, Math.min(10000000, Number(text.split(/\s+/)[1]) || 100000));
      this.account.currency.m_iCash += n;
      this.store.scheduleSave();
      this.sendCurrency();
      this.sendBulletin(`GM: +${n} Xu`, '#66ff99', 1);
    } else {
      this.sendBulletin(`Lệnh GM không hợp lệ: "${action || text}".`, '#ffd700', 1);
    }
  }

  // ---- Shop Buying (Mixed Xu+Xu Khoa, Timed Avatar/Decor Tiers, Dup Guards, Renew, Gift & Donate) ----
  _resolveServerPrice(good, clientCoinType, reqCount, clientUnitPrice = 0) {
    if (!good) return null;
    const ct1 = Number(good.coinType) || 2;
    const ct2 = Number(good.coinType2) || 0;
    const reqCt = Number(clientCoinType) || ct1;
    const goodsType = Number(good.goodsType) || 4;
    const isTimed = goodsType === 3 || goodsType === 8 || Number(good.firstLabel) === 3 || Number(good.firstLabel) === 9;
    const isAgio = Number(good.isAgio) !== 0;

    let ct = ct1;
    let basePrices = [Number(good.price1) || 0, Number(good.price2) || 0, Number(good.price3) || 0];
    let agioPrices = [Number(good.agioPrice1) || 0, Number(good.agioPrice2) || 0, Number(good.agioPrice3) || 0];

    if (ct2 > 0 && reqCt === ct2) {
      ct = ct2;
      basePrices = [Number(good.price2_1) || 0, Number(good.price2_2) || 0, Number(good.price2_3) || 0];
      agioPrices = [Number(good.agioPrice2_1) || 0, Number(good.agioPrice2_2) || 0, Number(good.agioPrice2_3) || 0];
    } else if (reqCt === 3 && ct2 === 1 && Number(good.canUseGift) !== 0) {
      ct = 3;
      basePrices = [Number(good.price2_1) || 0, Number(good.price2_2) || 0, Number(good.price2_3) || 0];
      agioPrices = [Number(good.agioPrice2_1) || 0, Number(good.agioPrice2_2) || 0, Number(good.agioPrice2_3) || 0];
    } else if (reqCt === 3 && ct1 === 1 && Number(good.canUseGift) !== 0) {
      ct = 3;
    }

    const tierDays = [30, 90, 365];
    let unitPrice = 0;
    let days = 0;
    let tierIndex = 0;

    if (isTimed) {
      const useCut = isAgio && agioPrices.some((p) => p > 0);
      const table = useCut ? agioPrices : basePrices;
      const validTiers = [];
      for (let k = 0; k < 3; k++) {
        if (table[k] > 0) validTiers.push({ k, unit: table[k], days: tierDays[k] });
      }
      if (validTiers.length === 0) {
        validTiers.push({ k: 0, unit: Math.max(0, basePrices[0]), days: 30 });
      }
      const reqUnit = Math.trunc(Number(clientUnitPrice) || 0);
      const matched = reqUnit > 0 ? validTiers.find((t) => t.unit === reqUnit) : null;
      const chosen = matched || validTiers[0];
      unitPrice = chosen.unit;
      days = chosen.days;
      tierIndex = chosen.k;
    } else {
      unitPrice = isAgio && agioPrices[0] > 0 ? agioPrices[0] : basePrices[0];
    }

    const allowGift = ct === 1 && Number(good.canUseGift) !== 0;
    return {
      coinType: ct,
      unitPrice: Math.max(0, unitPrice),
      total: Math.max(0, unitPrice) * reqCount,
      days,
      tierIndex,
      allowGift,
    };
  }

  _grantOrExtendTimedItem(contType, templateOid, days) {
    const now = nowSec();
    const addSec = Math.max(1, Number(days) || 30) * 86400;
    const bag = this.store.getBag(this.account, contType);
    const existing = bag.find((it) => Number(it.m_templateId) === Number(templateOid));
    if (existing) {
      // Permanent item stays permanent; timed item extends from max(now, currentExpire)
      if (Number(existing.m_lifeTime || 0) > 0) {
        const curFlag = Number(existing.m_extFlag || 0);
        const curExpire = (curFlag & 4) ? Number(existing.m_lifeTime) : now + Number(existing.m_lifeTime) * 86400;
        existing.m_lifeTime = Math.max(now, curExpire) + addSec;
        existing.m_extFlag = curFlag | 4; // TIME_START = 4 in bag_model.gd
        this.store.scheduleSave();
      }
      return existing;
    }
    return this.store.addItem(this.account, contType, templateOid, 1, {
      lifeTime: now + addSec,
      extFlag: 4, // TIME_START = 4 -> bag_model.gd computes left = life - now
    });
  }

  _handleBuyGoods(val) {
    const buyType = Number(val.m_type) || 1;
    const info = val.m_info || {};
    const goodsId = Number(info.m_goodsId) || 0;
    const reqCount = Math.max(1, Math.min(9999, Math.trunc(Number(info.m_count) || 1)));
    const gd = this.manager.getGameData();
    let good = gd && typeof gd.getShopGoodById === 'function' ? gd.getShopGoodById(goodsId) : null;

    // Special Case A: Guild (8000001 -> guild.coin) vs Team (8000002 -> team.coin) Donation
    // Daily limits match guild_donate.gd: Cash (coinType=1) -> limit 220 (cap 10000), Silver (coinType=2) -> limit 12 (cap max(300, lv*150-1500))
    const isGuildDonateGood =
      goodsId === 400000000 + 8000001 || (good && Number(good.templateOid) === 8000001);
    const isTeamDonateGood =
      goodsId === 400000000 + GUILD_DONATION_ITEM || (good && Number(good.templateOid) === GUILD_DONATION_ITEM);
    if (buyType === 8 || isGuildDonateGood || isTeamDonateGood) {
      const mg = this.store.getMemberGuild(this.account.accountOid);
      if (!mg) {
        this.send('TradeMessage.RejectGoodsBuy', { m_type: buyType, m_iCount: 0 });
        this.sendBulletin('Bạn chưa gia nhập Quân Đoàn.', '#ff7b7b', 2);
        return;
      }
      const reqCoinType = Number(info.m_coinType) === 1 ? 1 : 2;
      if (reqCoinType === 1 && !this._requireProtectPwd()) return;
      if (typeof this.store.ensureDailyLimits === 'function') {
        this.store.ensureDailyLimits(this.account);
      }
      const cappedCount = Math.min(1000, reqCount);
      const isCashDonate = reqCoinType === 1;
      const donateUnits = cappedCount * 10;
      const maxDaily = isCashDonate
        ? 10000
        : Math.max(300, Number(this.account.level || 1) * 150 - 1500);
      const limitKey = isCashDonate ? '220' : '12';
      const usedToday = Math.max(0, Number((this.account.limits && this.account.limits[limitKey]) || 0));
      if (usedToday + donateUnits > maxDaily) {
        this.send('TradeMessage.RejectGoodsBuy', { m_type: buyType, m_iCount: 0 });
        this.sendBulletin(
          isCashDonate
            ? `Vượt giới hạn quyên góp Xu mỗi ngày (${usedToday}/${maxDaily}).`
            : `Vượt giới hạn quyên góp Bạc mỗi ngày (${usedToday}/${maxDaily}).`,
          '#ff7b7b',
          2
        );
        return;
      }

      const unitPrice = isCashDonate ? 10 : 100;
      const coinVec = [{ m_coinType: reqCoinType, m_value: unitPrice * cappedCount }];
      const paid = this.store.spendCoins(this.account, coinVec);
      if (!paid.ok) {
        this.send('TradeMessage.RejectGoodsBuy', { m_type: buyType, m_iCount: 0 });
        this.sendBulletin('Không đủ tiền để cống hiến Quân Đoàn.', '#ff7b7b', 2);
        return;
      }
      const contrib = donateUnits;
      if (typeof this.store.recordGuildDonation === 'function') {
        this.store.recordGuildDonation(this.account, isCashDonate ? 'cash' : 'silver', donateUnits, maxDaily);
      } else {
        if (!this.account.limits || typeof this.account.limits !== 'object') this.account.limits = {};
        this.account.limits[limitKey] = usedToday + donateUnits;
      }
      // Matches guild_donate.png banner ("KHI CỐNG HIẾN QUỸ GUILD VÀ QUỸ TEAM SẼ TĂNG CÙNG LÚC")
      mg.guild.coin += contrib;
      if (mg.team) {
        mg.team.coin += contrib;
        mg.team.merit += contrib;
      }
      mg.member.merit += contrib;
      mg.member.allMerit += contrib;
      this.store.scheduleSave();

      this._sendLimits();
      this.manager.broadcastGuild(mg.guild, 'TeamMessage.UpdateGuildInfo', { m_info: buildGuildInfoStruct(this.store, mg.guild), m_nType: 1 });
      if (mg.team) {
        this.manager.broadcastGuild(mg.guild, 'TeamMessage.UpdateTeamInfo', { m_info: buildTeamInfoStruct(this.store, mg.guild, mg.team), m_nType: 1 });
      }
      this.manager.broadcastGuild(mg.guild, 'TeamMessage.UpdateMemberInfo', { m_info: buildMemberInfoStruct(this.store, mg.member) });
      this.sendCurrency();
      const okBuf = Buffer.alloc(8);
      okBuf.writeInt32LE(buyType, 0);
      okBuf.writeUInt32LE(goodsId >>> 0, 4);
      this.sendRaw(1041, okBuf);
      return;
    }

    // Special Case B: Guild Card Quick-Buy (400000000 + cardId)
    let syntheticTid = 0;
    if (goodsId >= 400000000 && goodsId < 405000000) {
      syntheticTid = goodsId - 400000000;
    }

    // Special Case C: Universal Quick-Buy fallback (500000000 + tid from /goodsshopquickquery.php)
    // Supports Lucky Wheel ticket 2003170, Mystic Ball 2600004 & all quick-buy items absent from shop.json
    if (!good && goodsId >= 500000000 && goodsId < 600000000) {
      const qbTid = goodsId - 500000000;
      const tankMeta = qbTid >= 10000000 && gd && typeof gd.getTank === 'function' ? gd.getTank(qbTid) : null;
      const itemMeta = qbTid > 0 && gd && typeof gd.getItem === 'function' ? gd.getItem(qbTid) : null;
      if (tankMeta) {
        good = {
          goodsId,
          goodsType: 2,
          templateOid: qbTid,
          coinType: 2,
          price1: 5000,
          coinType2: 1,
          price2_1: 200,
          count1: 1,
          canUseGift: 1,
        };
      } else if (SUPPORTED_HALO_SET.has(qbTid)) {
        good = {
          goodsId,
          goodsType: 9,
          templateOid: qbTid,
          coinType: 1,
          price1: 200,
          coinType2: 2,
          price2_1: 10000,
          count1: 1,
          canUseGift: 1,
        };
      } else if (itemMeta) {
        const cType = Number(itemMeta.contType || 2);
        const iType = Number(itemMeta.type || 0);
        const gType =
          cType === 9 || iType === 55
            ? 9
            : cType === 6 || iType === 29
            ? 6
            : cType === 4
            ? 3
            : cType === 7
            ? 8
            : cType === 3
            ? 5
            : 4;
        if (qbTid === 2003170) {
          good = {
            goodsId,
            goodsType: 4,
            templateOid: qbTid,
            coinType: 1,
            price1: 10,
            coinType2: 0,
            price2_1: 0,
            count1: 1,
            canUseGift: 1,
          };
        } else if (qbTid === 2600004) {
          good = {
            goodsId,
            goodsType: 4,
            templateOid: qbTid,
            coinType: 1,
            price1: 10,
            coinType2: 2,
            price2_1: 2000,
            count1: 1,
            canUseGift: 1,
          };
        } else {
          good = {
            goodsId,
            goodsType: gType,
            templateOid: qbTid,
            coinType: 2,
            price1: 500,
            coinType2: 1,
            price2_1: 50,
            count1: 1,
            canUseGift: 1,
          };
        }
      }
    }

    // Determine template & goodsType
    let goodsType = good ? Number(good.goodsType) : 4;
    let templateOid = good ? Number(good.templateOid) : syntheticTid;
    const packCount = good ? Math.max(1, Number(good.count1) || 1) : 1;

    if (!good && !syntheticTid) {
      this.send('TradeMessage.RejectGoodsBuy', { m_type: buyType, m_iCount: 0 });
      this.sendBulletin('Vật phẩm này không có trong cửa hàng.', '#ff7b7b', 2);
      return;
    }

    // Duplicate permanent tank guard BEFORE charging coins!
    if (goodsType === 2 && templateOid > 0) {
      const ownedTank = this.account.tanks.some(
        (t) => Number(t.m_tpltId) === templateOid && Number(t.m_contType || 0) === 0
      );
      if (ownedTank) {
        this.send('TradeMessage.RejectGoodsBuy', { m_type: buyType, m_iCount: 0 });
        this.sendBulletin('Bạn đã sở hữu Tank này vĩnh viễn!', '#ffd700', 2);
        return;
      }
    }

    // Duplicate permanent skin check BEFORE charging coins!
    if (goodsType === 6 && templateOid > 0) {
      const ownedPerm = this.store.getBag(this.account, 6).some(
        (it) => Number(it.m_templateId) === templateOid && Number(it.m_lifeTime || 0) === 0
      );
      if (ownedPerm) {
        this.send('TradeMessage.RejectGoodsBuy', { m_type: buyType, m_iCount: 0 });
        this.sendBulletin('Bạn đã sở hữu Skin này vĩnh viễn!', '#ffd700', 2);
        return;
      }
    }

    // Duplicate permanent halo check BEFORE charging coins!
    if (
      templateOid > 0 &&
      (goodsType === 9 || SUPPORTED_HALO_SET.has(templateOid) || this.store.resolveItemContainer(templateOid, 0) === 9)
    ) {
      const ownedPermHalo = this.store.getBag(this.account, 9).some(
        (it) =>
          Number(it.m_templateId) === templateOid &&
          Number(it.m_count || 0) > 0 &&
          Number(it.m_lifeTime || 0) === 0 &&
          (Number(it.m_extFlag || 0) & 4) === 0
      );
      if (ownedPermHalo) {
        this.send('TradeMessage.RejectGoodsBuy', { m_type: buyType, m_iCount: 0 });
        this.sendBulletin('Bạn đã sở hữu Vòng sáng này vĩnh viễn!', '#ffd700', 2);
        return;
      }
    }

    // Duplicate Growth Fund guard BEFORE charging coins!
    const isGrowthFundBuy = goodsId === 6000523 || templateOid === 2003166;
    const isMonthlyCardBuy = templateOid === 2600008;
    if (isGrowthFundBuy) {
      const gf = gd && typeof gd.getGrowthFundRewards === 'function' ? gd.getGrowthFundRewards() : null;
      const limitId = gf ? Number(gf.limitId || 1018) : 1018;
      if (Number((this.account.limits && this.account.limits[String(limitId)]) || 0) > 0) {
        this.send('TradeMessage.RejectGoodsBuy', { m_type: buyType, m_iCount: 0 });
        this.sendBulletin('Bạn đã kích hoạt Quỹ Trưởng Thành rồi!', '#ffd700', 2);
        return;
      }
    }

    // Always compute price & coinType authoritatively server-side (supports token 7, canUseGift Xu Khoa + Xu & timed tiers)
    let expected = null;
    let paid;
    if (good) {
      expected = this._resolveServerPrice(good, info.m_coinType, reqCount, info.m_price);
      if (expected.coinType === 7) {
        const tokId = Number(good.tokenItemId) || 8000005;
        const tokRes = this.store.consumeMaterial(this.account, tokId, expected.total);
        if (tokRes.ok) {
          this._emitMaterialUpdates(tokRes);
          paid = { ok: true };
        } else {
          paid = { ok: false };
        }
      } else {
        if ((expected.coinType === 1 || expected.coinType === 3 || expected.allowGift) && !this._requireProtectPwd()) {
          return;
        }
        if (expected.allowGift) {
          paid = this.store.spendCoinsWithGift(this.account, expected.total);
        } else {
          paid = this.store.spendCoins(this.account, [{ m_coinType: expected.coinType, m_value: expected.total }]);
        }
      }
    } else {
      const synthCost = syntheticTid === GUILD_CARD_CREATE ? 50000 : 10000;
      paid = this.store.spendCoins(this.account, [{ m_coinType: 2, m_value: synthCost * reqCount }]);
    }

    if (!paid.ok) {
      this.send('TradeMessage.RejectGoodsBuy', { m_type: buyType, m_iCount: 0 });
      this.sendBulletin('Không đủ tiền tệ hoặc vật phẩm trao đổi để mua.', '#ff7b7b', 2);
      return;
    }

    // Deliver item / tank / renew
    const tierDays = (expected && expected.days > 0 ? expected.days : 30) * reqCount;
    const isTimedFashion = goodsType === 3 || Number(good && good.firstLabel) === 3;
    const isTimedDecor = goodsType === 8 || Number(good && good.firstLabel) === 9;
    if (buyType === 7 && templateOid > 0) {
      // Renew Avatar (container 4)
      const inst = this._grantOrExtendTimedItem(4, templateOid, tierDays);
      this.send('ItemMessage.UpdateItemInstance', { m_contType: 4, m_item: inst });
    } else if (buyType === 14 && templateOid > 0) {
      // Renew Decor (container 7)
      const inst = this._grantOrExtendTimedItem(7, templateOid, tierDays);
      this.send('ItemMessage.UpdateItemInstance', { m_contType: 7, m_item: inst });
    } else if (goodsType === 2 && templateOid > 0) {
      const tankInst = this.store.addTank(this.account, templateOid, { contType: 0, level: 1 });
      if (tankInst) {
        this.send('TankMessage.NotifyTankList', {
          m_tankVec: [tankInst],
          m_notifyType: 2,
          m_contType: 0,
        });
      }
    } else if (goodsType === 6 && templateOid > 0) {
      const inst = this.store.addItem(this.account, 6, templateOid, 1);
      this.send('ItemMessage.NotifyItemList', {
        m_contType: 6,
        m_itemVec: [inst],
        m_notifyType: 2,
      });
      this._syncSkinFrames();
    } else if (isTimedFashion && templateOid > 0) {
      const inst = this._grantOrExtendTimedItem(4, templateOid, tierDays);
      this.send('ItemMessage.UpdateItemInstance', { m_contType: 4, m_item: inst });
    } else if (isTimedDecor && templateOid > 0) {
      const inst = this._grantOrExtendTimedItem(7, templateOid, tierDays);
      this.send('ItemMessage.UpdateItemInstance', { m_contType: 7, m_item: inst });
    } else if (isGrowthFundBuy) {
      // Activate Growth Fund directly (grants bonusItems + quests without dropping a redundant 2003166 bag item)
      this._activateGrowthFund();
    } else if (isMonthlyCardBuy) {
      // Activate/extend Monthly Card directly without dropping a redundant 2600008 bag item
      const todayMid = vnMidnightSec();
      const cb = this.account.cashback || { times: todayMid, picked: todayMid - 86400 };
      cb.times = Math.max(Number(cb.times || 0), todayMid) + 86400 * 30 * reqCount;
      if (!cb.picked || cb.picked > todayMid) cb.picked = todayMid - 86400;
      this.account.cashback = cb;
      this.store.scheduleSave();
      this._sendCashback();
    } else if (templateOid > 0) {
      let cont = this.store.resolveItemContainer(templateOid, goodsType === 5 ? 3 : 2);
      if (good && Number(good.containerType) > 0) cont = Number(good.containerType);
      const inst = this.store.addItem(this.account, cont, templateOid, reqCount * packCount);
      this.send('ItemMessage.UpdateItemInstance', { m_contType: cont, m_item: inst });
    }

    this.sendCurrency();
    const okBuf = Buffer.alloc(8);
    okBuf.writeInt32LE(buyType, 0);
    okBuf.writeUInt32LE(goodsId >>> 0, 4);
    this.sendRaw(1041, okBuf);
    this._trackQuestProgress('buy_goods', 1);
  }

  // Fix #2b: PresentGoodsMessage delivers real item/tank in recipient's mail (blocks self-gift, matches timed tiers & isAgio)
  _handlePresentGoods(val) {
    if (!this._requireProtectPwd()) return;
    const goodsId = Number(val.m_goodsId) || 0;
    const count = Math.max(1, Math.min(999, Number(val.m_count) || 1));
    const receiverName = String(val.m_receiverName || '').trim();
    const targetAcc = this.store.getAccountByName(receiverName);
    if (!targetAcc) {
      this.send('TradeMessage.RejectGoodsBuy', { m_type: 5, m_iCount: 0 });
      this.sendBulletin(`Không tìm thấy người chơi "${receiverName}".`, '#ff7b7b', 2);
      return;
    }
    if (Number(targetAcc.accountOid) === Number(this.account.accountOid)) {
      this.send('TradeMessage.RejectGoodsBuy', { m_type: 5, m_iCount: 0 });
      this.sendBulletin('Không thể tự tặng quà cho bản thân.', '#ff7b7b', 2);
      return;
    }
    if (isBlacklistedBy(targetAcc, this.account)) {
      this.send('TradeMessage.RejectGoodsBuy', { m_type: 5, m_iCount: 0 });
      this.sendBulletin('Người chơi này đã chặn quà tặng từ bạn.', '#ff7b7b', 2);
      return;
    }
    if (isBlacklistedBy(this.account, targetAcc)) {
      this.send('TradeMessage.RejectGoodsBuy', { m_type: 5, m_iCount: 0 });
      this.sendBulletin('Người chơi này đang nằm trong sổ đen của bạn.', '#ffd700', 2);
      return;
    }

    const gd = this.manager.getGameData();
    let good = gd && typeof gd.getShopGoodById === 'function' ? gd.getShopGoodById(goodsId) : null;
    if (!good) {
      this.send('TradeMessage.RejectGoodsBuy', { m_type: 5, m_iCount: 0 });
      this.sendBulletin('Vật phẩm này không thể tặng.', '#ff7b7b', 2);
      return;
    }
    const expected = this._resolveServerPrice(good, 1, count, val.m_price);
    const serverTotal = expected ? expected.total : 0;
    if (serverTotal <= 0) {
      this.send('TradeMessage.RejectGoodsBuy', { m_type: 5, m_iCount: 0 });
      this.sendBulletin('Giá vật phẩm không hợp lệ.', '#ff7b7b', 2);
      return;
    }
    const paid = this.store.spendCoins(this.account, [{ m_coinType: 1, m_value: serverTotal }]);
    if (!paid.ok) {
      this.send('TradeMessage.RejectGoodsBuy', { m_type: 5, m_iCount: 0 });
      this.sendBulletin('Không đủ Xu để tặng quà.', '#ff7b7b', 2);
      return;
    }

    const now = nowSec();
    const templateOid = good ? Number(good.templateOid) : goodsId;
    const goodsType = good ? Number(good.goodsType) : 4;
    const packCount = good ? Math.max(1, Number(good.count1) || 1) : 1;
    const mailItems = [];
    let mailTankId = 0;

    if (goodsType === 2 && templateOid > 0) {
      mailTankId = templateOid;
    } else if ((goodsType === 3 || goodsType === 8) && templateOid > 0) {
      const days = (expected && expected.days > 0 ? expected.days : 30) * count;
      mailItems.push(this.store._makeItemInstance(templateOid, 1, 0, now + days * 86400, 4));
    } else if (templateOid > 0) {
      mailItems.push(this.store._makeItemInstance(templateOid, packCount * count, 0));
    }

    targetAcc.mails.unshift({
      uuid: `mail-gift-${now}-${Math.floor(Math.random() * 100000)}`,
      sendUuid: this.account.charUuid,
      sender: this.account.name,
      title: `Quà tặng từ ${this.account.name}`,
      text: `${this.account.name} đã tặng bạn món quà${good && good.name ? ` "${good.name}"` : ` #${goodsId}`} (x${count})!`,
      arriveTime: now + 86400 * 30,
      createTime: now,
      state: 0,
      cash: 0,
      tankId: mailTankId,
      items: mailItems,
    });
    this.store.scheduleSave();

    const targetSess = this.manager.getOnlineSession(targetAcc.accountOid);
    if (targetSess) {
      targetSess.sendMailSummary();
      targetSess.sendBulletin(`Bạn nhận được quà tặng từ ${this.account.name}! Hãy mở Hòm Thư.`, '#66ff99', 1);
    }

    this.sendCurrency();
    const okBuf = Buffer.alloc(8);
    okBuf.writeInt32LE(5, 0);
    okBuf.writeUInt32LE(goodsId >>> 0, 4);
    this.sendRaw(1041, okBuf);
  }

  // ---- Bag Item Ops (incl. Bonfire Wood 3205525 & Fix #5 real sellPrice) ----
  _handleUseItem(val) {
    const cont = Number(val.m_contType) || 2;
    const slot = Number(val.m_iSlotNo);
    const count = Math.max(1, Number(val.m_iCount) || 1);
    const isItemExpired = (item) =>
      Boolean(
        item &&
          Number(item.m_lifeTime || 0) > 0 &&
          (Number(item.m_extFlag || 0) & 4) !== 0 &&
          Number(item.m_lifeTime) <= nowSec()
      );

    if (cont === 7) {
      if (slot < 0) {
        this.account.decorateId = 0;
      } else {
        const it = this.store.getBag(this.account, 7).find((x) => Number(x.m_slotNo) === slot);
        if (!it || isItemExpired(it)) {
          if (it && isItemExpired(it)) this.sendBulletin('Trang sức đã hết hạn sử dụng!', '#ff7b7b', 2);
          this.send('ItemMessage.NotifyClientUseItemFailedMessage', { m_contType: cont, m_slotNo: slot });
          return;
        }
        this.account.decorateId = Number(it.m_templateId);
      }
      this.store.scheduleSave();
      const activeTank = this.store.getActiveTank(this.account);
      if (activeTank) this._broadcastRoomAppearance(activeTank);
      return;
    }

    const list = this.store.getBag(this.account, cont);
    const it = list.find((x) => Number(x.m_slotNo) === slot);
    if (!it) {
      this.send('ItemMessage.NotifyClientUseItemFailedMessage', { m_contType: cont, m_slotNo: slot });
      return;
    }
    if (isItemExpired(it)) {
      this.sendBulletin('Vật phẩm đã hết hạn sử dụng!', '#ff7b7b', 2);
      this.send('ItemMessage.NotifyClientUseItemFailedMessage', { m_contType: cont, m_slotNo: slot });
      return;
    }

    if (cont === 4) {
      this.account.avatarId = Number(it.m_templateId);
      this.store.scheduleSave();
      this.send('CharMessage.NotifyUseAvatar', { m_avatarId: this.account.avatarId });
      const activeTank = this.store.getActiveTank(this.account);
      if (activeTank) this._broadcastRoomAppearance(activeTank);
      return;
    }

    // Only bag 2 (props/consumables) can be consumed via UseItem; bag 3 (materials) cannot be directly consumed
    if (cont !== 2) {
      this.send('ItemMessage.NotifyClientUseItemFailedMessage', { m_contType: cont, m_slotNo: slot });
      return;
    }

    const haveCount = Math.max(1, Math.trunc(Number(it.m_count || 1)));
    const useCount = Math.min(Math.max(1, Math.min(999, Math.trunc(count))), haveCount);
    const templateId = Number(it.m_templateId);
    const gdForItem = this.manager.getGameData();
    const itemMeta = gdForItem && typeof gdForItem.getItem === 'function' ? gdForItem.getItem(templateId) : null;

    // Special: Crystal Scheme Unlock Card (5600001 "Bộ vi xử lý" — crystal.gd:41,1795 / bag.gd:75)
    if (templateId === 5600001) {
      if (!this.account.crystalSchemes || typeof this.account.crystalSchemes !== 'object') {
        this.account.crystalSchemes = { '1': new Array(30).fill(0), '2': new Array(30).fill(0), '3': new Array(30).fill(0) };
      }
      if (!this.account.crystalNames || typeof this.account.crystalNames !== 'object') {
        this.account.crystalNames = { '1': 'Trang 1', '2': 'Trang 2', '3': 'Trang 3' };
      }
      let nextSchemeId = 0;
      for (let sid = 1; sid <= 5; sid++) {
        if (!Array.isArray(this.account.crystalSchemes[String(sid)])) {
          nextSchemeId = sid;
          break;
        }
      }
      if (nextSchemeId <= 0) {
        this.sendBulletin('Số phương án Tinh Thể đã đạt tối đa (5/5)!', '#ff7b7b', 2);
        this.send('ItemMessage.NotifyClientUseItemFailedMessage', { m_contType: cont, m_slotNo: slot });
        return;
      }
      const resScheme = this.store.removeItemBySlot(this.account, cont, slot, 1);
      if (!resScheme.removed) return;
      if (resScheme.deleted) {
        this.send('ItemMessage.NotifyDeleteItem', {
          m_contType: cont,
          m_slotVec: [slot],
          m_itemUuidVec: [resScheme.item.m_itemUuid],
        });
      } else if (resScheme.item) {
        this.send('ItemMessage.UpdateItemInstance', { m_contType: cont, m_item: resScheme.item });
      }
      this.account.crystalSchemes[String(nextSchemeId)] = new Array(30).fill(0);
      this.account.crystalNames[String(nextSchemeId)] = `Trang ${nextSchemeId}`;
      this.store.scheduleSave();
      this._sendCrystals();
      this.sendBulletin(`Đã mở khóa Phương án Tinh Thể #${nextSchemeId}!`, '#66ff99', 2);
      return;
    }

    // Special: Cosmic Secret Realm Map Keys (type 43, IDs 2620001..2620030 -> maps 7001..7030)
    const isCosmicKey =
      (itemMeta && Number(itemMeta.type) === 43 && Number(itemMeta.reuseA) >= 7001 && Number(itemMeta.reuseA) <= 7030) ||
      (templateId >= 2620001 && templateId <= 2620030);
    if (isCosmicKey) {
      this.manager._clearEndedBattle(this);
      if (this.battle || this.room) {
        this.sendBulletin('Hãy rời phòng trước khi mở Bí Cảnh Vũ Trụ.', '#ffd700', 2);
        return;
      }
      const targetMapId =
        itemMeta && Number(itemMeta.reuseA) >= 7001 && Number(itemMeta.reuseA) <= 7030
          ? Number(itemMeta.reuseA)
          : 7000 + (templateId - 2620000);
      if (Number(this.account.thew || 0) < 10) {
        this.sendBulletin('Không đủ 10 Thể Lực để mở Bí Cảnh Vũ Trụ.', '#ff7b7b', 2);
        this.send('ItemMessage.NotifyClientUseItemFailedMessage', { m_contType: cont, m_slotNo: slot });
        return;
      }
      const resKey = this.store.removeItemBySlot(this.account, cont, slot, 1);
      if (!resKey.removed) return;
      if (resKey.deleted) {
        this.send('ItemMessage.NotifyDeleteItem', {
          m_contType: cont,
          m_slotVec: [slot],
          m_itemUuidVec: [resKey.item.m_itemUuid],
        });
      } else if (resKey.item) {
        this.send('ItemMessage.UpdateItemInstance', { m_contType: cont, m_item: resKey.item });
      }
      this.account.thew = Math.max(0, Number(this.account.thew || 0) - 10);
      this.store.scheduleSave();
      this._sendThew();
      this.manager.startDirectSoloBattle(this, targetMapId, 4);
      return;
    }

    // Safety guard: block ONLY true dedicated-UI utility tools & non-consumable bag-3 crafting materials!
    // Never blanket-block type=26 (e.g. 2600058 Dragon Boat pack), type=54 (3000324 VIP points),
    // or event/lottery/challenge packs (type 42/43/45/48/49/50/57/61/67/74/75, 2600038).
    const NON_CONSUMABLE_UTILITY_IDS = new Set([
      2100001, 2100002, 2100007, // Horns (Loa)
      2600001,                   // Spray Can
      2600002, 2600003, 2600006, 2600007, // Rename & Guild cards
      2600004,                   // Mystery Ball (dedicated Fair Wheel UI)
      4050003, 4050004, 8400027, // Tank Convert shards (routed to ĐỔI UI)
      8000002, 8000005, 8000006, 8000009, // Guild donate / PVP coin / Sweep ticket / Skin draw card
    ]);
    const itemType = itemMeta ? Number(itemMeta.type || 0) : 0;
    const PURE_MATERIAL_TYPES = new Set([28, 36, 37, 38, 39, 40, 41, 47, 56, 72]);
    const isMaterialRange =
      templateId !== BONFIRE_WOOD_ITEM &&
      !EGG_HAMMERS[templateId] &&
      ((itemMeta && Number(itemMeta.contType) === 3) || PURE_MATERIAL_TYPES.has(itemType));
    if (NON_CONSUMABLE_UTILITY_IDS.has(templateId) || isMaterialRange) {
      this.send('ItemMessage.NotifyClientUseItemFailedMessage', { m_contType: cont, m_slotNo: slot });
      return;
    }

    // Tank-gated gift boxes (type 20 with reuseA pointing to a tank ID, matching bag.gd:659-670)
    const reqTankId = itemType === 20 && itemMeta ? Number(itemMeta.reuseA || 0) : 0;
    if (reqTankId >= 10000000 && gdForItem && typeof gdForItem.getTank === 'function' && gdForItem.getTank(reqTankId)) {
      const ownsPermTank = (this.account.tanks || []).some(
        (t) => Number(t.m_tpltId) === reqTankId && Number(t.m_contType || 0) === 0
      );
      if (!ownsPermTank) {
        const reqTankMeta = gdForItem.getTank(reqTankId);
        const tkName = (reqTankMeta && reqTankMeta.name) || `Tank #${reqTankId}`;
        this.sendBulletin(`Cần sở hữu vĩnh viễn ${tkName} mới có thể mở gói quà này!`, '#ff7b7b', 2);
        this.send('ItemMessage.NotifyClientUseItemFailedMessage', { m_contType: cont, m_slotNo: slot });
        return;
      }
    }

    // Egg break (EGG_HAMMERS or type === 69): verify & consume required hammer item BEFORE removing egg!
    const reqHammerId = Number(EGG_HAMMERS[templateId] || 0);
    if (reqHammerId > 0) {
      if (this.store.countItem(this.account, reqHammerId) < useCount) {
        this.sendBulletin(`Cần ${useCount} Búa đập trứng (#${reqHammerId}) để mở vật phẩm này!`, '#ff7b7b', 2);
        this.send('ItemMessage.NotifyClientUseItemFailedMessage', { m_contType: cont, m_slotNo: slot });
        return;
      }
      const hamRes = this.store.consumeMaterial(this.account, reqHammerId, useCount);
      if (!hamRes.ok) {
        this.send('ItemMessage.NotifyClientUseItemFailedMessage', { m_contType: cont, m_slotNo: slot });
        return;
      }
      this._emitMaterialUpdates(hamRes);
    }

    const res = this.store.removeItemBySlot(this.account, cont, slot, useCount);
    if (!res.removed) return;
    if (res.deleted) {
      this.send('ItemMessage.NotifyDeleteItem', {
        m_contType: cont,
        m_slotVec: [slot],
        m_itemUuidVec: [res.item.m_itemUuid],
      });
    } else if (res.item) {
      this.send('ItemMessage.UpdateItemInstance', { m_contType: cont, m_item: res.item });
    }

    // Special: Bonfire Wood (3205525)
    if (templateId === BONFIRE_WOOD_ITEM) {
      const addVal = 100 * useCount;
      this.store.bonfire.totalCount = (this.store.bonfire.totalCount || 0) + addVal;
      const dropId = BONFIRE_PRESENT_DROPS[Math.floor(Math.random() * BONFIRE_PRESENT_DROPS.length)];
      const dropCont = this.store.resolveItemContainer(dropId, 2);
      const inst = this.store.addItem(this.account, dropCont, dropId, useCount);
      this.account.currency.m_iGolden += 1000 * useCount;
      this.store.scheduleSave();

      this.send('ItemMessage.UpdateItemInstance', { m_contType: dropCont, m_item: inst });
      this.sendCurrency();
      this.sendRaw(1114, Buffer.alloc(0)); // bonfire_tossed signal!
      for (const watcher of this.manager.bonfireWatchers) {
        if (!watcher.ws.closed) {
          watcher._sendBonfireState(addVal);
          watcher._syncBonfireQuests();
        }
      }
      this.send('ItemMessage.NotifySettleAward', {
        m_opType: 2,
        m_info: {
          m_cash: 0,
          m_gift: 0,
          m_golden: 1000 * useCount,
          m_glory: 0,
          m_settleItemVec: [{ m_nType: 0, m_itemVec: [{ m_itemId: dropId, m_count: useCount }] }],
          m_tankVec: [],
          m_exp: 0,
          m_fizz: 0,
        },
        m_isShow: 1,
        m_nExtInfo: 0,
      });
      this._trackQuestProgress('bonfire', addVal);
      return;
    }

    // Timed Cards: type 32 (Avatar), 52 (Decor), 63 (Timed Skin) honor reuseB days via _grantOrExtendTimedItem
    if (itemMeta && (itemType === 32 || itemType === 52 || itemType === 63)) {
      const targetId = Number(itemMeta.reuseA || 0);
      const days = Math.max(1, Number(itemMeta.reuseB || 0)) * useCount;
      if (targetId > 0) {
        if (itemType === 63) {
          const ownedPermSkin = this.store
            .getBag(this.account, 6)
            .some((x) => Number(x.m_templateId) === targetId && Number(x.m_lifeTime || 0) === 0);
          if (ownedPermSkin && Number(itemMeta.reuseC || 0) > 0 && Number(itemMeta.reuseD || 0) > 0) {
            const altId = Number(itemMeta.reuseC);
            const altCnt = Number(itemMeta.reuseD) * useCount;
            const altCont = this.store.resolveItemContainer(altId, 2);
            const altInst = this.store.addItem(this.account, altCont, altId, altCnt);
            this.send('ItemMessage.UpdateItemInstance', { m_contType: altCont, m_item: altInst });
            this.send('ItemMessage.NotifySettleAward', {
              m_opType: 2,
              m_info: { m_cash: 0, m_gift: 0, m_golden: 0, m_glory: 0, m_settleItemVec: [{ m_nType: 0, m_itemVec: [{ m_itemId: altId, m_count: altCnt }] }], m_tankVec: [], m_exp: 0, m_fizz: 0 },
              m_isShow: 1,
              m_nExtInfo: 0,
            });
            return;
          }
          const inst = this._grantOrExtendTimedItem(6, targetId, days);
          this.send('ItemMessage.NotifyItemList', { m_contType: 6, m_itemVec: [inst], m_notifyType: 2 });
          this._syncSkinFrames();
          return;
        }
        const destCont = itemType === 32 ? 4 : 7;
        const inst = this._grantOrExtendTimedItem(destCont, targetId, days);
        this.send('ItemMessage.UpdateItemInstance', { m_contType: destCont, m_item: inst });
        return;
      }
    }

    // Double Buff Cards: type 23 (reuseB: 0=EXP, 1=Token/Gold, 2=Material; reuseC: 0=hours, 1=uses)
    if (itemMeta && itemType === 23) {
      const valAmt = Math.max(1, Number(itemMeta.reuseA || 1));
      const bKind = Number(itemMeta.reuseB || 0);
      const isUse = Number(itemMeta.reuseC || 0) === 1;
      const fieldMap = isUse
        ? { 0: 'tankExpDoubleUse', 1: 'tokenDoubleUse', 2: 'materialDoubleUse' }
        : { 0: 'expDoubleTime', 1: 'tokenDoubleTime', 2: 'materialDoubleTime' };
      const field = fieldMap[bKind] || 'expDoubleTime';
      this._applyItemBoxGrant(
        {
          ok: true,
          buffs: [{ field, isUse, count: valAmt, hours: isUse ? 0 : valAmt }],
        },
        useCount,
        0
      );
      return;
    }

    // Gift box / Present / Tank Card / Skin Card / Voucher / Egg via game_data.openItemBox()
    // For multi-use boxes (useCount > 1), roll independently per box and aggregate!
    const gd = this.manager.getGameData();
    if (gd && typeof gd.openItemBox === 'function') {
      if (useCount === 1) {
        const rolled = gd.openItemBox(templateId, 0);
        if (rolled && rolled.ok) {
          this._applyItemBoxGrant(rolled, 1, 500);
          return;
        }
      } else {
        const agg = {
          ok: false,
          cash: 0,
          golden: 0,
          silver: 0,
          exp: 0,
          vipPoints: 0,
          vipHours: 0,
          superVipHours: 0,
          merit: 0,
          guildFund: 0,
          items: [],
          tanks: [],
          skins: [],
          sprays: [],
          honors: [],
          buffs: [],
        };
        const itemTotals = new Map();
        for (let r = 0; r < useCount; r++) {
          const one = gd.openItemBox(templateId, 0);
          if (!one || !one.ok) break;
          agg.ok = true;
          agg.cash += Math.max(0, Math.trunc(Number(one.cash || 0)));
          agg.golden += Math.max(0, Math.trunc(Number(one.golden || 0)));
          agg.silver += Math.max(0, Math.trunc(Number(one.silver || 0)));
          agg.exp += Math.max(0, Math.trunc(Number(one.exp || 0)));
          agg.vipPoints += Math.max(0, Math.trunc(Number(one.vipPoints || 0)));
          agg.vipHours += Math.max(0, Math.trunc(Number(one.vipHours || 0)));
          agg.superVipHours += Math.max(0, Math.trunc(Number(one.superVipHours || 0)));
          agg.merit += Math.max(0, Math.trunc(Number(one.merit || 0)));
          agg.guildFund += Math.max(0, Math.trunc(Number(one.guildFund || 0)));
          for (const entry of Array.isArray(one.items) ? one.items : []) {
            const tid = Number(entry.itemId || entry.id || 0);
            const cnt = Math.max(1, Math.trunc(Number(entry.count || 1)));
            if (tid > 0) itemTotals.set(tid, (itemTotals.get(tid) || 0) + cnt);
          }
          for (const tk of Array.isArray(one.tanks) ? one.tanks : []) agg.tanks.push(tk);
          for (const sk of Array.isArray(one.skins) ? one.skins : []) agg.skins.push(sk);
          for (const sp of Array.isArray(one.sprays) ? one.sprays : []) agg.sprays.push(sp);
          for (const hn of Array.isArray(one.honors) ? one.honors : []) agg.honors.push(hn);
          for (const bf of Array.isArray(one.buffs) ? one.buffs : []) agg.buffs.push(bf);
        }
        if (agg.ok) {
          for (const [tid, cnt] of itemTotals.entries()) agg.items.push({ itemId: tid, count: cnt });
          this._applyItemBoxGrant(agg, 1, 500);
          return;
        }
      }
    }
    const box = gd && typeof gd.getItemPresents === 'function' ? gd.getItemPresents(templateId) : null;
    if (box && Array.isArray(box) && box.length > 0) {
      const items = box.slice(0, 4).map((drop) => ({
        itemId: Number(drop.itemId || drop.id || 0),
        count: Math.max(1, Number(drop.count || 1)),
      }));
      this._applyItemBoxGrant({ ok: true, golden: 500, items }, useCount, 500);
      return;
    }
    this._applyItemBoxGrant(null, useCount, 500);
  }

  _handleSwapItemRaw(body) {
    if (!body || body.length < 12) return;
    const cont = body.readUInt32LE(0);
    if (cont !== 2 && cont !== 3) return;
    const slotA = body.readInt16LE(4);
    const slotB = body.readInt16LE(6);
    const splitCount = body.readInt32LE(8);
    if (slotA < 0 || slotB < 0 || slotA >= 200 || slotB >= 200 || slotA === slotB) return;
    const list = this.store.getBag(this.account, cont);
    const a = list.find((x) => Number(x.m_slotNo) === slotA);
    const b = list.find((x) => Number(x.m_slotNo) === slotB);
    if (!a) return;
    // Support partial stack split into an empty destination slot
    const aCnt = Number(a.m_count || 1);
    if (!b && splitCount > 0 && splitCount < aCnt) {
      a.m_count = aCnt - splitCount;
      const splitInst = this.store._makeItemInstance(a.m_templateId, splitCount, slotB, a.m_lifeTime || 0, a.m_extFlag || 0);
      list.push(splitInst);
      list.sort((x, y) => Number(x.m_slotNo) - Number(y.m_slotNo));
      this.store.scheduleSave();
      this.send('ItemMessage.UpdateItemInstance', { m_contType: cont, m_item: a });
      this.send('ItemMessage.UpdateItemInstance', { m_contType: cont, m_item: splitInst });
      // Emit ItemSwapOk with m_slotA == m_slotB so game_client.gd:2092 does NOT re-swap/invert
      // the two already-placed stacks while bag.gd:510 (_on_swapped) still clears _locks cleanly!
      this.send('ItemMessage.ItemSwapOk', {
        m_contType: cont,
        m_itemA: a.m_itemUuid,
        m_slotA: slotA,
        m_itemB: '',
        m_slotB: slotA,
      });
      return;
    }
    a.m_slotNo = slotB;
    if (b) b.m_slotNo = slotA;
    list.sort((x, y) => Number(x.m_slotNo) - Number(y.m_slotNo));
    this.store.scheduleSave();
    this.send('ItemMessage.ItemSwapOk', {
      m_contType: cont,
      m_itemA: a.m_itemUuid,
      m_slotA: slotA,
      m_itemB: b ? b.m_itemUuid : '',
      m_slotB: slotB,
    });
  }

  // Fix #5b: Use real ItemTemplate.salePrice & saleCoinType instead of hardcoded 100!
  _handleSellItemRaw(body) {
    if (!body || body.length < 6) return;
    if (!this._requireProtectPwd()) return;
    const cont = body.readUInt32LE(0);
    if (cont !== 2 && cont !== 3) return;
    const slot = body.readInt16LE(4);
    if (slot < 0) return;
    const list = this.store.getBag(this.account, cont);
    const item = list.find((x) => Number(x.m_slotNo) === slot);
    if (!item) return;

    const gd = this.manager.getGameData();
    const meta = gd && typeof gd.getItem === 'function' ? gd.getItem(item.m_templateId) : null;
    const unitPrice = meta && Number(meta.salePrice || meta.sellPrice || 0) > 0
      ? Number(meta.salePrice || meta.sellPrice)
      : 100;
    const saleCoinType = meta && Number(meta.saleCoinType || meta.sellCoinType || 0) > 0
      ? Number(meta.saleCoinType || meta.sellCoinType)
      : 2; // default Bạc (m_iGolden)
    const qty = Math.max(1, Number(item.m_count) || 1);

    const res = this.store.removeItemBySlot(this.account, cont, slot, qty);
    if (res.removed) {
      const coinKey = this.store.coinKeyForType(saleCoinType);
      this.account.currency[coinKey] = (Number(this.account.currency[coinKey]) || 0) + unitPrice * qty;
      this.store.scheduleSave();
      this.send('ItemMessage.NotifyDeleteItem', {
        m_contType: cont,
        m_slotVec: [slot],
        m_itemUuidVec: [item.m_itemUuid],
      });
      this.sendCurrency();
    }
  }

  _handleCleanUpBag(cont) {
    const list = this.store.getBag(this.account, cont);
    const bagItems = (this.store.staticCatalogs && this.store.staticCatalogs.bag && this.store.staticCatalogs.bag.items) || {};
    const gd = this.manager.getGameData();

    // Merge split stacks of identical m_templateId (when permanent m_lifeTime === 0 & same m_extFlag) respecting max stack size
    if ([2, 3, 10].includes(Number(cont)) && list.length > 1) {
      const merged = [];
      const bucketByKey = new Map();
      for (const it of list) {
        const tid = Number(it.m_templateId) || 0;
        const life = Number(it.m_lifeTime || 0);
        const flag = Number(it.m_extFlag || 0);
        const row = bagItems[String(tid)];
        const gdMeta = gd && typeof gd.getItem === 'function' ? gd.getItem(tid) : null;
        const maxStack =
          (Array.isArray(row) && row.length > 6 && Number(row[6]) > 0 ? Number(row[6]) : 0) ||
          (gdMeta && Number(gdMeta.maxCount || gdMeta.stackCount || 0) > 0 ? Number(gdMeta.maxCount || gdMeta.stackCount) : 9999);
        if (life !== 0 || maxStack <= 1) {
          merged.push(it);
          continue;
        }
        const key = `${tid}:${flag}`;
        let rem = Math.max(1, Math.trunc(Number(it.m_count || 1)));
        const existingArr = bucketByKey.get(key) || [];
        for (const dst of existingArr) {
          if (rem <= 0) break;
          const cur = Math.max(0, Math.trunc(Number(dst.m_count || 1)));
          const space = maxStack - cur;
          if (space > 0) {
            const add = Math.min(space, rem);
            dst.m_count = cur + add;
            rem -= add;
          }
        }
        if (rem > 0) {
          it.m_count = rem;
          merged.push(it);
          existingArr.push(it);
          bucketByKey.set(key, existingArr);
        }
      }
      list.length = 0;
      for (const it of merged) list.push(it);
    }

    list.sort((a, b) => Number(a.m_templateId) - Number(b.m_templateId));
    list.forEach((it, idx) => {
      it.m_slotNo = idx;
    });
    this.store.scheduleSave();
    this.send('ItemMessage.NotifyItemList', {
      m_contType: cont,
      m_itemVec: list,
      m_notifyType: 1,
    });
  }

  _activateGrowthFund() {
    const acc = this.account;
    const gd = this.manager.getGameData();
    const gf = gd && typeof gd.getGrowthFundRewards === 'function' ? gd.getGrowthFundRewards() : null;
    const limitId = gf ? Number(gf.limitId || 1018) : 1018;
    if (!acc.limits || typeof acc.limits !== 'object') acc.limits = {};
    if (Number(acc.limits[String(limitId)] || 0) > 0) {
      return false;
    }
    acc.limits[String(limitId)] = 1;
    const qIds = gf && Array.isArray(gf.quests) ? gf.quests : [];
    const now = nowSec();
    if (!acc.quests || typeof acc.quests !== 'object') acc.quests = {};
    for (const qid of qIds) {
      if (!acc.quests[String(qid)]) {
        acc.quests[String(qid)] = {
          state: 3, // ready to claim in local LAN play
          count: 1,
          acceptTime: now,
          beginTime: now - 60,
          endTime: now + 86400 * 90,
          changeTime: 0,
        };
      }
    }
    // Grant promised immediate bonus items (3000001 x100 Mảnh Sắt + 3000052 x50 Hồng Bảo) once on activation!
    const bonusList =
      gf && Array.isArray(gf.bonusItems) && gf.bonusItems.length > 0
        ? gf.bonusItems
        : [
            { itemId: 3000001, count: 100 },
            { itemId: 3000052, count: 50 },
          ];
    const settleItems = [];
    for (const b of bonusList) {
      const tid = Number(b.itemId || b.id || 0);
      const cnt = Math.max(1, Number(b.count || 1));
      if (tid > 0) {
        const cont = this.store.resolveItemContainer(tid, 3);
        const inst = this.store.addItem(acc, cont, tid, cnt);
        this.send('ItemMessage.UpdateItemInstance', { m_contType: cont, m_item: inst });
        settleItems.push({ m_itemId: tid, m_count: cnt });
      }
    }
    this.store.scheduleSave();
    this._sendLimits();
    this._sendQuests();
    if (settleItems.length > 0) {
      this.send('ItemMessage.NotifySettleAward', {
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
        m_nExtInfo: limitId,
      });
    }
    return true;
  }

  _handleDrawAward(val) {
    const awardId = Number(val.m_awardId) || 0;
    const code = String(val.m_validate || '').trim().toUpperCase();
    const acc = this.account;
    const gd = this.manager.getGameData();
    if (!Array.isArray(acc.claimedAwards)) acc.claimedAwards = [];
    if (!Array.isArray(acc.claimedCodes)) acc.claimedCodes = [];

    // 1. Giftcode redemption (fair.gd CODE_AWARD = 900001 or any non-empty m_validate code)
    if (code.length > 0 || awardId === 900001) {
      const gc =
        (gd && typeof gd.getGiftCode === 'function' ? gd.getGiftCode(code) : null) ||
        BUILTIN_GIFTCODES[code] ||
        null;
      if (!code || !gc) {
        this.send('AwardMessage.DrawAwardResult', { m_awardId: awardId, m_isOk: 1, m_sysTip: 0 });
        this.sendBulletin(
          'Mã Giftcode không hợp lệ! Thử: BANGBANG2026, VIPMAX, TANKALL, WELCOME, CRYSTAL99, SKINBOX',
          '#ff9c9c',
          2
        );
        return;
      }
      const codeKey = String(gc.code || code).toUpperCase();
      if (acc.claimedCodes.includes(codeKey)) {
        this.send('AwardMessage.DrawAwardResult', { m_awardId: awardId, m_isOk: 1, m_sysTip: 0 });
        this.sendBulletin(`Bạn đã sử dụng mã Giftcode "${codeKey}" rồi!`, '#ffd700', 2);
        return;
      }

      acc.claimedCodes.push(codeKey);
      const cashGain = Math.max(0, Number(gc.cash || 0));
      const goldGain = Math.max(0, Number(gc.golden || 0));
      const silverGain = Math.max(0, Number(gc.silver || 0));
      const vipPts = Math.max(0, Number(gc.vipPoints || 0));
      if (cashGain > 0) acc.currency.m_iCash += cashGain;
      if (goldGain > 0) acc.currency.m_iGolden += goldGain;
      if (silverGain > 0) acc.currency.m_iSilver += silverGain;
      if (vipPts > 0) acc.vipPoints = (Number(acc.vipPoints) || 0) + vipPts;

      const settleItems = [];
      for (const it of Array.isArray(gc.items) ? gc.items : []) {
        const tid = Number(it.itemId || it.id || 0);
        const cnt = Math.max(1, Number(it.count || 1));
        if (tid > 0) {
          const cont = this.store.resolveItemContainer(tid, 2);
          const inst = this.store.addItem(acc, cont, tid, cnt);
          this.send('ItemMessage.UpdateItemInstance', { m_contType: cont, m_item: inst });
          settleItems.push({ m_itemId: tid, m_count: cnt });
        }
      }

      const settleTanks = [];
      if (gc.unlockAllTanks) {
        this.store.unlockAllTanksAndGear(acc);
        this.send('TankMessage.NotifyTankList', { m_tankVec: acc.tanks, m_notifyType: 1, m_contType: 0 });
        this.sendBags();
        this._sendExpeditionState();
      } else if (Array.isArray(gc.tanks) && gc.tanks.length > 0) {
        for (const tid of gc.tanks) {
          const tInst = this.store.addTank(acc, Number(tid), { contType: 0, level: 1 });
          if (tInst) {
            this.send('TankMessage.NotifyTankList', { m_tankVec: [tInst], m_notifyType: 2, m_contType: 0 });
            settleTanks.push(Number(tid));
          }
        }
      }

      if (vipPts > 0 || Number(gc.vipHours || 0) > 0 || Number(gc.superVipHours || 0) > 0) {
        const now = nowSec();
        const addVipSec = Math.max(0, Number(gc.vipHours || 0)) * 3600;
        const addSuperSec = Math.max(0, Number(gc.superVipHours || 0)) * 3600;
        if (addVipSec > 0) acc.vipEndTime = Math.max(now, Number(acc.vipEndTime || 0)) + addVipSec;
        if (addSuperSec > 0) acc.superVipEndTime = Math.max(now, Number(acc.superVipEndTime || 0)) + addSuperSec;
        acc.vipPointsAddToday = (Number(acc.vipPointsAddToday) || 0) + vipPts;
        this.send('VipMessage.NotifyVipChange', {
          m_nPoints: Math.max(0, Number(acc.vipPoints || 0)),
          m_nEnded: Math.max(0, Number(acc.vipEndTime || 0)),
          m_nAddTime: addVipSec,
          m_nTodayAddPoints: Math.max(0, Number(acc.vipPointsAddToday || vipPts)),
          m_superVipEndTime: Math.max(0, Number(acc.superVipEndTime || 0)),
          m_superVipAddTime: addSuperSec,
        });
        this._sendStages();
      }

      // Send a receipt mail matching fair.gd:844 "Đã gửi quà vào Thư."
      const now = nowSec();
      acc.mails.unshift({
        uuid: `mail-code-${codeKey}-${now}`,
        sender: 'Hệ Thống Phúc Lợi',
        title: `Đổi Giftcode thành công: ${codeKey}`,
        text: `${gc.title || codeKey} — ${gc.desc || 'Phần thưởng đã được cộng trực tiếp vào tài khoản của bạn!'}`,
        arriveTime: now + 86400 * 30,
        createTime: now,
        state: 0,
        cash: 0,
        items: [],
      });
      this.store.scheduleSave();

      this.sendMailSummary();
      this.sendCurrency();
      this.send('AwardMessage.DrawAwardResult', { m_awardId: awardId, m_isOk: 0, m_sysTip: 0 });
      this.send('ItemMessage.NotifySettleAward', {
        m_opType: 2,
        m_info: {
          m_cash: cashGain,
          m_gift: silverGain,
          m_golden: goldGain,
          m_glory: 0,
          m_settleItemVec: settleItems.length ? [{ m_nType: 0, m_itemVec: settleItems }] : [],
          m_tankVec: settleTanks,
          m_exp: 0,
          m_fizz: 0,
        },
        m_isShow: 1,
        m_nExtInfo: awardId,
      });
      return;
    }

    // 2. Direct Fair / Welfare award (900002, 900003, ...)
    if (acc.claimedAwards.includes(awardId)) {
      this.send('AwardMessage.DrawAwardResult', { m_awardId: awardId, m_isOk: 1, m_sysTip: 0 });
      return;
    }
    acc.claimedAwards.push(awardId);

    const fa = gd && typeof gd.getFairAwards === 'function' ? gd.getFairAwards() : null;
    const awardList = Array.isArray(fa) ? fa : fa && Array.isArray(fa.awards) ? fa.awards : [];
    const matched = awardList.find((a) => Number(a.id) === awardId);
    const r = (matched && matched.rewards) || null;
    const cashGain = r ? Math.max(0, Number(r.cash || 0)) : 0;
    const goldGain = r ? Math.max(0, Number(r.golden || 0)) : awardId === 900002 ? 50000 : 20000;
    const silverGain = r ? Math.max(0, Number(r.silver || 0)) : awardId === 900002 ? 1000 : 500;
    const itemList =
      r && Array.isArray(r.items) && r.items.length > 0
        ? r.items
        : awardId === 900002
        ? [{ itemId: 2600004, count: 5 }]
        : [{ itemId: 3000052, count: 20 }];

    if (cashGain > 0) acc.currency.m_iCash += cashGain;
    if (goldGain > 0) acc.currency.m_iGolden += goldGain;
    if (silverGain > 0) acc.currency.m_iSilver += silverGain;
    const settleItems = [];
    for (const it of itemList) {
      const tid = Number(it.itemId || it.id || 0);
      const cnt = Math.max(1, Number(it.count || 1));
      if (tid > 0) {
        const cont = this.store.resolveItemContainer(tid, 2);
        const inst = this.store.addItem(acc, cont, tid, cnt);
        this.send('ItemMessage.UpdateItemInstance', { m_contType: cont, m_item: inst });
        settleItems.push({ m_itemId: tid, m_count: cnt });
      }
    }
    // Send receipt mail matching fair.gd:901 ("Đã gửi quà vào Thư.") & giftcode 900001
    const now = nowSec();
    const awardTitle = (matched && matched.title) || `Phúc Lợi #${awardId}`;
    const awardDesc = (matched && matched.desc) || 'Phần thưởng đã được cộng trực tiếp vào tài khoản của bạn!';
    if (!Array.isArray(acc.mails)) acc.mails = [];
    acc.mails.unshift({
      uuid: `mail-award-${awardId}-${now}`,
      sender: 'Hệ Thống Phúc Lợi',
      title: `Nhận thưởng thành công: ${awardTitle}`,
      text: `${awardTitle} — ${awardDesc}`,
      arriveTime: now + 86400 * 30,
      createTime: now,
      state: 0,
      cash: 0,
      items: [],
    });
    this.store.scheduleSave();
    this.sendMailSummary();
    this.sendCurrency();
    this.send('AwardMessage.DrawAwardResult', { m_awardId: awardId, m_isOk: 0, m_sysTip: 0 });
    this.send('ItemMessage.NotifySettleAward', {
      m_opType: 2,
      m_info: {
        m_cash: cashGain,
        m_gift: silverGain,
        m_golden: goldGain,
        m_glory: 0,
        m_settleItemVec: settleItems.length ? [{ m_nType: 0, m_itemVec: settleItems }] : [],
        m_tankVec: [],
        m_exp: 0,
        m_fizz: 0,
      },
      m_isShow: 1,
      m_nExtInfo: awardId,
    });
  }

  _handleDrawGift(val) {
    const giftType = Math.trunc(Number(val.m_bGiftType) || 1);
    const level = Math.trunc(Number(val.m_nLevel) || 0);
    const acc = this.account;
    if (giftType !== 1 && giftType !== 2) {
      this.send('AwardMessage.DrawGiftResult', { m_bGiftType: giftType, m_bRes: 2, m_errMsg: 'Loại quà không hợp lệ.' });
      return;
    }
    const maxLevel = giftType === 1 ? 40 : 10;
    if (level < 1 || level > maxLevel) {
      this.send('AwardMessage.DrawGiftResult', { m_bGiftType: giftType, m_bRes: 2, m_errMsg: 'Mốc quà không hợp lệ.' });
      return;
    }
    if (!Array.isArray(acc.claimedGifts)) acc.claimedGifts = [];
    const key = `${giftType}:${level}`;
    if (acc.claimedGifts.includes(key)) {
      this.send('AwardMessage.DrawGiftResult', {
        m_bGiftType: giftType,
        m_bRes: 1,
        m_errMsg: 'Bạn đã nhận phần quà này rồi.',
      });
      return;
    }
    if (giftType === 1 && level > Number(acc.level || 1)) {
      this.send('AwardMessage.DrawGiftResult', {
        m_bGiftType: giftType,
        m_bRes: 2,
        m_errMsg: 'Chưa đạt cấp độ yêu cầu.',
      });
      return;
    }

    acc.claimedGifts.push(key);
    const goldGain = Math.min(40000, Math.max(5000, level * 1000));
    const giftGain = Math.min(800, Math.max(100, level * 20));
    acc.currency.m_iGolden += goldGain;
    acc.currency.m_iSilver += giftGain;
    const ballInst = this.store.addItem(acc, 2, 2600004, 2);
    this.store.scheduleSave();

    this.send('ItemMessage.UpdateItemInstance', { m_contType: 2, m_item: ballInst });
    this.sendCurrency();
    this.send('AwardMessage.DrawGiftResult', { m_bGiftType: giftType, m_bRes: 0, m_errMsg: '' });
    this.send('ItemMessage.NotifySettleAward', {
      m_opType: 2,
      m_info: {
        m_cash: 0,
        m_gift: giftGain,
        m_golden: goldGain,
        m_glory: 0,
        m_settleItemVec: [{ m_nType: 0, m_itemVec: [{ m_itemId: 2600004, m_count: 2 }] }],
        m_tankVec: [],
        m_exp: 0,
        m_fizz: 0,
      },
      m_isShow: 1,
      m_nExtInfo: level,
    });
  }

  _handleDrawGoldenPool() {
    const acc = this.account;
    const todayStr = todayKey();
    if (!acc.goldenPool || acc.goldenPool.day !== todayStr) {
      acc.goldenPool = {
        amount: Math.max(5000, Number(acc.goldenPool && acc.goldenPool.amount) || 5000),
        day: todayStr,
        drawnToday: false,
        drawsLeft: 5,
        totalDrawn: 0,
      };
    }
    const left = Number(acc.goldenPool.drawsLeft ?? (acc.goldenPool.drawnToday ? 0 : 5));
    if (left <= 0) {
      this.send('CharMessage.NotifyDrawGoldenPoolResult', { m_nResult: 1, m_nCount: 0 });
      this.sendBulletin('Hôm nay bạn đã rút hết lượt Hồ Vàng!', '#ffd700', 2);
      return;
    }

    const vipLv = this._getVipLevel();
    const goldGain = 10000 + vipLv * 1500 + Math.floor(Math.random() * 5000);
    acc.goldenPool.drawsLeft = left - 1;
    acc.goldenPool.drawnToday = acc.goldenPool.drawsLeft <= 0;
    acc.goldenPool.totalDrawn = (Number(acc.goldenPool.totalDrawn) || 0) + goldGain;
    acc.currency.m_iGolden += goldGain;
    this.store.scheduleSave();

    this.sendCurrency();
    this.send('CharMessage.NotifyDrawGoldenPoolResult', { m_nResult: 0, m_nCount: goldGain });
    this.send('ItemMessage.NotifySettleAward', {
      m_opType: 2,
      m_info: {
        m_cash: 0,
        m_gift: 0,
        m_golden: goldGain,
        m_glory: 0,
        m_settleItemVec: [],
        m_tankVec: [],
        m_exp: 0,
        m_fizz: 0,
      },
      m_isShow: 1,
      m_nExtInfo: acc.goldenPool.drawsLeft,
    });
  }

  _handlePaymentRmb(val) {
    // Local LAN free recharge simulator (unlocks First-Charge 1400, Accum 1500..1507, VIP, Monthly Card, Growth Fund)
    const acc = this.account;
    const orderId = String((val && val.m_orderId) || '').trim();
    const lower = orderId.toLowerCase();
    const numMatch = orderId.match(/(\d+)/);
    const parsedNum = numMatch ? Number(numMatch[1]) : 0;
    const cashGain = parsedNum >= 100 && parsedNum <= 500000 ? parsedNum : 2000;

    acc.firstChargeCount = (Number(acc.firstChargeCount) || 0) + 1;
    acc.totalChargeCash = (Number(acc.totalChargeCash) || 0) + cashGain;
    acc.currency.m_iCash = (Number(acc.currency.m_iCash) || 0) + cashGain;
    acc.vipPoints = (Number(acc.vipPoints) || 0) + cashGain;
    if (!acc.stages || typeof acc.stages !== 'object') acc.stages = {};
    acc.stages.firstChargeReady = true;

    if (lower.includes('card') || lower.includes('month')) {
      const todayMid = vnMidnightSec();
      const cb = acc.cashback || { times: todayMid, picked: todayMid - 86400 };
      cb.times = Math.max(Number(cb.times || 0), todayMid) + 86400 * 30;
      if (!cb.picked || cb.picked > todayMid) cb.picked = todayMid - 86400;
      acc.cashback = cb;
      this._sendCashback();
    }
    if (lower.includes('fund') || lower.includes('growth')) {
      this._activateGrowthFund();
    }
    this.store.scheduleSave();

    const now = nowSec();
    acc.vipEndTime = Math.max(now, Number(acc.vipEndTime || 0)) + 86400 * 30;
    acc.vipPointsAddToday = (Number(acc.vipPointsAddToday) || 0) + cashGain;
    this.store.scheduleSave();
    this.sendCurrency();
    this._sendFirstCharge();
    this.send('VipMessage.NotifyVipChange', {
      m_nPoints: acc.vipPoints,
      m_nEnded: acc.vipEndTime,
      m_nAddTime: 86400 * 30,
      m_nTodayAddPoints: acc.vipPointsAddToday,
      m_superVipEndTime: Math.max(0, Number(acc.superVipEndTime || 0)),
      m_superVipAddTime: 0,
    });
    this._sendStages();
    this.send('ItemMessage.NotifySettleAward', {
      m_opType: 2,
      m_info: {
        m_cash: cashGain,
        m_gift: 0,
        m_golden: 0,
        m_glory: 0,
        m_settleItemVec: [],
        m_tankVec: [],
        m_exp: 0,
        m_fizz: 0,
      },
      m_isShow: 1,
      m_nExtInfo: 0,
    });
    this.sendBulletin(
      `[Local Sim] Nạp miễn phí thành công +${cashGain} Xu! Đã mở khóa mốc Nạp Đầu & Tích Lũy.`,
      '#66ff99',
      2
    );
  }

  // ---- Garage: Active Tank, Upgrade/Strengthen (Fix #1), Hire/PresentHire, Skin, Halo ----
  _broadcastRoomAppearance(tank) {
    if (!tank || !this.account) return;
    const oid = this.account.accountOid;
    const sent1727Oids = new Set();

    // 1. If in an active Pair Match pick lobby and editing the currently selected tank, sync 1727 there
    const pairSceneId = this.manager.sessionPairScene.get(oid);
    if (pairSceneId && this.manager.pairMatches.has(pairSceneId)) {
      const pm = this.manager.pairMatches.get(pairSceneId);
      if (pm && pm.phase === 'pick') {
        const p = pm.participants.find((x) => !x.isBot && x.oid === oid);
        if (p && Number(p.tankId) === Number(tank.m_tpltId)) {
          p.externalId = tank.m_externalId;
          p.haloId = tank.m_haloId || 0;
          p.skinFrameType = tank.m_skinFrameType || 0;
          const payload = {
            m_nCharOid: p.oid,
            m_nTankId: p.tankId,
            m_nTankCont: p.contType,
            m_nTankExt: p.externalId,
            m_nSkinFrameType: p.skinFrameType,
            m_nCommandSkill: p.comSkillId,
          };
          for (const pmMember of pm.participants) {
            if (!pmMember.isBot && pmMember.session && !pmMember.session.ws.closed && !pmMember.session.ws._closing) {
              pmMember.session.send('SceneMessage.NotifyTankSelected', payload);
              sent1727Oids.add(Number(pmMember.oid));
            }
          }
        }
      }
    }

    // 2. For Room sync, ONLY broadcast if `tank` is the player's currently active battle tank!
    if (!this.room) return;
    const active = this.store.getActiveTank(this.account);
    if (active && tank.m_tankUuid && active.m_tankUuid !== tank.m_tankUuid) return;
    const m = this.room.members.get(oid);
    const brief = buildCharBrief(this.store, this.account, m ? m.camp : 1);
    this.room.broadcast('RoomMessage.NotifyRoomCharChange', {
      m_charData: brief.charData,
      m_otherData: brief.otherData,
    });
    const tankSelPayload = {
      m_nCharOid: oid,
      m_nTankId: tank.m_tpltId,
      m_nTankCont: tank.m_contType,
      m_nTankExt: tank.m_externalId,
      m_nSkinFrameType: tank.m_skinFrameType || 0,
      m_nCommandSkill: tank.m_comSkillId || 0,
    };
    for (const peer of this.room.getAllHumanSessions()) {
      if (peer.account && sent1727Oids.has(Number(peer.account.accountOid))) continue;
      peer.send('SceneMessage.NotifyTankSelected', tankSelPayload);
    }
  }

  _handleChangeBattleTank(tankUuid) {
    const chosen = this.store.setActiveTank(this.account, tankUuid);
    if (!chosen) return;
    this.send('TankMessage.UpdateTankInstance', {
      m_tankInst: chosen,
      m_opType: 1,
    });
    this._broadcastRoomAppearance(chosen);
  }

  _findTankRentOffer(tankId, level, hours, coinType = 0) {
    const gd = this.manager.getGameData();
    const rows = gd && typeof gd.getTankRentList === 'function' ? gd.getTankRentList() || [] : [];
    const byTank = rows.filter((r) => Number(r.tank_id || r.tankId) === Number(tankId));
    if (byTank.length === 0) return null;
    return (
      byTank.find(
        (r) =>
          Number(r.tank_lv || r.tankLv) === Number(level) &&
          Number(r.hire_time || r.hireTime) === Number(hours) &&
          (!coinType || Number(r.coin_type || r.coinType) === Number(coinType))
      ) ||
      byTank.find((r) => Number(r.tank_lv || r.tankLv) === Number(level) && Number(r.hire_time || r.hireTime) === Number(hours)) ||
      byTank.find((r) => Number(r.hire_time || r.hireTime) === Number(hours)) ||
      byTank[0]
    );
  }

  _handleHireTankRaw(body) {
    if (!body || body.length < 21) return;
    const tankId = body.readUInt32LE(0);
    const level = Math.max(1, Math.min(MAX_TANK_LEVEL, body.readUInt32LE(4) || 1));
    const reqHours = body.readUInt32LE(8) || 24;
    const hours = Math.max(1, Math.min(168, reqHours));
    const reqCoinType = body.readUInt32LE(12) || 2;
    const reqVipFree = body.readUInt8(20) === 1;

    const offer = this._findTankRentOffer(tankId, level, hours, reqCoinType);
    const effLevel = offer ? Math.max(1, Number(offer.tank_lv || offer.tankLv || level)) : level;
    const effHours = offer ? Math.max(1, Number(offer.hire_time || offer.hireTime || hours)) : hours;
    const coinType = offer
      ? Number(offer.coin_type || offer.coinType || 2)
      : reqCoinType === 1 || reqCoinType === 3
      ? reqCoinType
      : 2;

    const vn = vnDateParts();
    const monthKey = `${vn.year}-${String(vn.month).padStart(2, '0')}`;
    if (this.account.vipRentMonth !== monthKey) {
      this.account.vipRentMonth = monthKey;
      this.account.vipRentUsed = 0;
    }
    const vipLv = this._getVipLevel();
    const vipUntil = Math.max(Number(this.account.vipEndTime || 0), Number(this.account.superVipEndTime || 0));
    const vipActive = vipLv >= 1 && vipUntil > nowSec();
    const needVipLv = offer ? Math.max(1, Number(offer.vip_freelv || offer.vipFreeLv || 1)) : 1;
    const vipRentCap = Math.min(10, Math.max(1, vipLv));
    let usedVipFree = false;
    if (reqVipFree) {
      if (!vipActive || vipLv < needVipLv) {
        this.sendBulletin(`Cần VIP ${needVipLv} còn hạn để thuê miễn phí.`, '#ff7b7b', 2);
        return;
      }
      if (Number(this.account.vipRentUsed || 0) >= vipRentCap) {
        this.sendBulletin(`Bạn đã dùng hết ${vipRentCap} lượt thuê miễn phí VIP tháng này.`, '#ffd700', 2);
        return;
      }
      usedVipFree = true;
      this.account.vipRentUsed = Number(this.account.vipRentUsed || 0) + 1;
    }

    if (!usedVipFree) {
      if ((coinType === 1 || coinType === 3) && !this._requireProtectPwd()) return;
      const offerPrice = offer ? Number(offer.agio_price > 0 ? offer.agio_price : offer.price) : 0;
      const serverPrice =
        offerPrice > 0
          ? offerPrice
          : coinType === 2
          ? Math.max(1000, Math.round(effLevel * effHours * 50))
          : Math.max(20, Math.ceil(effLevel * effHours * 0.5));
      const paid = this.store.spendCoins(this.account, [{ m_coinType: coinType, m_value: serverPrice }]);
      if (!paid.ok) {
        this.sendBulletin('Không đủ tiền để thuê Tank.', '#ff7b7b', 2);
        return;
      }
    }
    const existing = this.account.tanks.find(
      (t) => Number(t.m_tpltId) === tankId && Number(t.m_contType) === 1
    );
    let inst;
    if (existing) {
      existing.m_level = Math.max(existing.m_level, effLevel);
      existing.m_existTime = Math.max(nowSec(), existing.m_existTime || nowSec()) + effHours * 3600;
      inst = existing;
    } else {
      inst = this.store.addTank(this.account, tankId, {
        contType: 1,
        level: effLevel,
        existTime: nowSec() + effHours * 3600,
      });
    }
    const backChip = offer ? Math.max(0, Number(offer.back_chip || 0)) : 0;
    if (backChip > 0) {
      const gd = this.manager.getGameData();
      const chipItem = gd && typeof gd.getChipForTank === 'function' ? gd.getChipForTank(tankId) : null;
      const chipTid = Number((chipItem && (chipItem.itemId || chipItem.id)) || chipItem || 0);
      if (chipTid > 0) {
        const cCont = this.store.resolveItemContainer(chipTid, 3);
        const cInst = this.store.addItem(this.account, cCont, chipTid, backChip);
        this.send('ItemMessage.UpdateItemInstance', { m_contType: cCont, m_item: cInst });
      }
    }
    this.store.scheduleSave();
    if (inst) {
      this.send('TankMessage.NotifyTankList', { m_tankVec: [inst], m_notifyType: 2, m_contType: 1 });
    }
    this.sendCurrency();
  }

  _handlePresentHireTankRaw(body) {
    if (!body || body.length < 18) return;
    if (!this._requireProtectPwd()) return;
    const tankId = body.readUInt32LE(0);
    const level = Math.max(1, Math.min(MAX_TANK_LEVEL, body.readUInt32LE(4) || 1));
    const hours = Math.max(1, Math.min(168, body.readUInt32LE(8) || 24));
    const { str: receiverName } = readPstr(body, 16);

    const targetAcc = this.store.getAccountByName(receiverName.trim());
    if (!targetAcc) {
      this.sendBulletin(`Không tìm thấy người chơi "${receiverName}".`, '#ff7b7b', 2);
      return;
    }
    const offer = this._findTankRentOffer(tankId, level, hours, 1);
    const offerPrice = offer ? Number(offer.agio_price > 0 ? offer.agio_price : offer.price) : 0;
    const serverPrice = offerPrice > 0 ? offerPrice : Math.max(20, Math.ceil(level * hours * 0.5));
    const paid = this.store.spendCoins(this.account, [{ m_coinType: 1, m_value: serverPrice }]);
    if (!paid.ok) {
      this.sendBulletin('Không đủ Xu để tặng thuê Tank.', '#ff7b7b', 2);
      return;
    }

    const inst = this.store.addTank(targetAcc, tankId, {
      contType: 1,
      level,
      existTime: nowSec() + hours * 3600,
    });
    this.store.scheduleSave();
    const targetSess = this.manager.getOnlineSession(targetAcc.accountOid);
    if (targetSess) {
      if (inst) {
        targetSess.send('TankMessage.NotifyTankList', { m_tankVec: [inst], m_notifyType: 2, m_contType: 1 });
      }
      targetSess.send('TankMessage.NotifyReceivePresentHireTank', {
        m_strPresentName: this.account.name,
        m_nTankId: tankId,
        m_nTankLevel: level,
        m_nHireTime: hours,
      });
    }
    this.sendCurrency();
    this.send('TankMessage.NotifyPresentHireTankOK', {
      m_nTankId: tankId,
      m_nTankLevel: level,
      m_nHireTime: hours,
    });
  }

  // Fix #1: Pre-check ALL mats before deducting, block rented tanks, require MAX_TANK_STTH before Lv up, preserve paid skin!
  _handleUpgradeOrStrengthenTankRaw(type, body) {
    if (!body || body.length < 2) return;
    const len = body.readUInt16LE(0);
    if (2 + len > body.length) return;
    const uuid = body.subarray(2, 2 + len).toString('utf8');
    const tank = this.account.tanks.find((t) => t.m_tankUuid === uuid);
    if (!tank) return;
    if (Number(tank.m_contType || 0) !== 0) {
      this.send('TankMessage.UpdateTankInstance', { m_tankInst: tank, m_opType: type === 203 ? 3 : 5 });
      this.sendBulletin('Không thể nâng cấp hoặc cường hóa Tank thuê/dùng thử.', '#ff7b7b', 2);
      return;
    }
    const gd = this.manager.getGameData();
    const tMeta = gd && typeof gd.getTank === 'function' ? gd.getTank(tank.m_tpltId) : null;
    const stTable = tMeta && tMeta.strengthen && tMeta.strengthen[String(tank.m_level)];
    const hasStrengthenMap = Boolean(tMeta && tMeta.strengthen && typeof tMeta.strengthen === 'object' && Object.keys(tMeta.strengthen).length > 0);
    const maxStth = stTable && typeof stTable === 'object' && Object.keys(stTable).length > 0
      ? Object.keys(stTable).length
      : (hasStrengthenMap || Number(tank.m_level) >= MAX_TANK_LEVEL ? 0 : MAX_TANK_STTH);

    if (type === 203) {
      if (Number(tank.m_level) >= MAX_TANK_LEVEL) {
        this.send('TankMessage.UpdateTankInstance', { m_tankInst: tank, m_opType: 3 });
        this.sendBulletin(`Tank đã đạt cấp tối đa (Lv${MAX_TANK_LEVEL})!`, '#ffd700', 2);
        return;
      }
      if (Number(tank.m_stthLevel || 0) < maxStth) {
        this.send('TankMessage.UpdateTankInstance', { m_tankInst: tank, m_opType: 3 });
        this.sendBulletin(`Cần cường hóa tối đa (+${maxStth}) trước khi nâng cấp Tank!`, '#ffd700', 2);
        return;
      }
      const costList =
        gd && typeof gd.getTankUpgradeCost === 'function'
          ? gd.getTankUpgradeCost(tank.m_tpltId, tank.m_level) || []
          : [];
      // Pre-check ALL materials BEFORE deducting ANY
      for (const req of costList) {
        const needId = Number(req.itemId || 0);
        const needCnt = Number(req.count || 0);
        if (needId > 0 && needCnt > 0 && this.store.countItem(this.account, needId) < needCnt) {
          this.send('TankMessage.UpdateTankInstance', { m_tankInst: tank, m_opType: 3 });
          this.sendBulletin('Không đủ vật liệu để nâng cấp Tank!', '#ff7b7b', 2);
          return;
        }
      }
      for (const req of costList) {
        const res = this.store.consumeMaterial(this.account, req.itemId, req.count);
        if (res.ok) this._emitMaterialUpdates(res);
      }

      const oldDefaultExt = this.store._getTankExternal(tank.m_tpltId, tank.m_level);
      const wearingDefault = !tank.m_externalId || Number(tank.m_externalId) === Number(oldDefaultExt);
      tank.m_level += 1;
      tank.m_stthLevel = 0;
      const newDefaultExt = this.store._getTankExternal(tank.m_tpltId, tank.m_level);
      if (wearingDefault && newDefaultExt > 0) tank.m_externalId = newDefaultExt;
      this.account.militaryStar = calcMilitaryStars(this.account);
      this.store.scheduleSave();

      this.send('TankMessage.UpdateTankInstance', { m_tankInst: tank, m_opType: 2 });
      this.send('CharMessage.NotifyUpdateCharData', {
        m_bType: 27,
        m_upUint: this.account.militaryStar,
        m_upStr: '',
      });
      this._broadcastRoomAppearance(tank);
      this._trackQuestProgress('upgrade_tank', 1);
      this._syncAndEmitMilestoneQuests();
      return;
    }

    if (type === 204) {
      if (maxStth <= 0) {
        this.send('TankMessage.UpdateTankInstance', { m_tankInst: tank, m_opType: 5 });
        this.sendBulletin('Tank đã đạt cấp tối đa, không thể cường hóa thêm!', '#ffd700', 2);
        return;
      }
      if (Number(tank.m_stthLevel) >= maxStth) {
        this.send('TankMessage.UpdateTankInstance', { m_tankInst: tank, m_opType: 5 });
        this.sendBulletin(`Tank đã đạt cường hóa tối đa (+${maxStth})!`, '#ffd700', 2);
        return;
      }
      const stInfo =
        gd && typeof gd.getTankStrengthenCost === 'function'
          ? gd.getTankStrengthenCost(tank.m_tpltId, tank.m_level, tank.m_stthLevel + 1)
          : null;
      if (hasStrengthenMap && !stInfo) {
        this.send('TankMessage.UpdateTankInstance', { m_tankInst: tank, m_opType: 5 });
        this.sendBulletin('Không có dữ liệu cường hóa cho cấp độ này!', '#ffd700', 2);
        return;
      }
      const costList = (stInfo && Array.isArray(stInfo.cost) ? stInfo.cost : []);
      // Pre-check ALL materials BEFORE deducting ANY
      for (const req of costList) {
        const needId = Number(req.itemId || 0);
        const needCnt = Number(req.count || 0);
        if (needId > 0 && needCnt > 0 && this.store.countItem(this.account, needId) < needCnt) {
          this.send('TankMessage.UpdateTankInstance', { m_tankInst: tank, m_opType: 5 });
          this.sendBulletin('Không đủ vật liệu để cường hóa Tank!', '#ff7b7b', 2);
          return;
        }
      }
      for (const req of costList) {
        const res = this.store.consumeMaterial(this.account, req.itemId, req.count);
        if (res.ok) this._emitMaterialUpdates(res);
      }

      tank.m_stthLevel += 1;
      tank.m_stthCount = (tank.m_stthCount || 0) + 1;
      this.account.militaryStar = calcMilitaryStars(this.account);
      this.store.scheduleSave();

      // m_opType: 4 = strengthen success (per #24 garage.gd)!
      this.send('TankMessage.UpdateTankInstance', { m_tankInst: tank, m_opType: 4 });
      this.send('CharMessage.NotifyUpdateCharData', {
        m_bType: 27,
        m_upUint: this.account.militaryStar,
        m_upStr: '',
      });
      this._trackQuestProgress('strengthen_tank', 1);
    }
  }

  _handleChangeSkin(val) {
    const tank = this.account.tanks.find((t) => t.m_tankUuid === val.m_tankUuid);
    if (!tank) return;
    const skinUuid = String(val.m_skinUuid || '');
    if (!skinUuid) {
      tank.m_externalId = this.store._getTankExternal(tank.m_tpltId, tank.m_level);
    } else {
      const skinItem = this.store.getBag(this.account, 6).find((it) => it.m_itemUuid === skinUuid);
      if (!skinItem) return;
      const gd = this.manager.getGameData();
      let ext = 0;
      let skinTankId = 0;
      if (gd && typeof gd.getTankSkinByItem === 'function') {
        const s = gd.getTankSkinByItem(skinItem.m_templateId);
        if (s) {
          ext = Number(s.externalId || 0);
          skinTankId = Number(s.tankId || 0);
        }
      }
      if (!ext || !skinTankId) {
        const entry = (this.store.staticCatalogs.garage.skin_items || {})[String(skinItem.m_templateId)];
        if (Array.isArray(entry) && entry.length >= 2) {
          skinTankId = skinTankId || Number(entry[0]) || 0;
          ext = ext || Number(entry[1]) || 0;
        }
      }
      if (ext <= 0) return;
      if (skinTankId > 0 && skinTankId !== Number(tank.m_tpltId)) {
        this.sendBulletin('Skin này không tương thích với Tank đang chọn.', '#ff7b7b', 2);
        return;
      }
      tank.m_externalId = ext;
    }
    tank.m_skinFrameType = this.store.computeTankSkinFrameType(this.account, tank.m_tpltId);
    this.store.scheduleSave();
    this.send('TankMessage.UpdateTankInstance', { m_tankInst: tank, m_opType: 10 });
    // _broadcastRoomAppearance already syncs both Room (1711+1727) and active Pick Lobby (1727)
    this._broadcastRoomAppearance(tank);
  }

  _handleUseHalo(val) {
    const uuid = String(val.m_sTankUUID || '');
    const rawHaloId = Number(val.m_nHaloId) || 0;
    const haloId = rawHaloId === DEFAULT_MASTER_HALO_ID ? 0 : Math.trunc(rawHaloId);

    this.manager._clearEndedBattle(this);
    if (this.battle && !this.battle.ended) {
      this.send('TankMessage.NotifyUseTankHaloResult', { m_bSuccess: 0, m_sTankUUID: uuid, m_nHaloId: haloId });
      this.sendBulletin('Không thể đổi vòng sáng khi đang trong trận đấu.', '#ff7b7b', 2);
      return;
    }

    const tank = this.account.tanks.find((t) => t.m_tankUuid === uuid);
    if (!tank) {
      this.send('TankMessage.NotifyUseTankHaloResult', { m_bSuccess: 0, m_sTankUUID: uuid, m_nHaloId: haloId });
      this.sendBulletin('Không tìm thấy Tank để đổi vòng sáng.', '#ff7b7b', 2);
      return;
    }

    if (Number(tank.m_contType || 0) !== 0) {
      this.send('TankMessage.NotifyUseTankHaloResult', { m_bSuccess: 0, m_sTankUUID: uuid, m_nHaloId: haloId });
      this.sendBulletin('Chỉ có thể trang bị vòng sáng cho Tank sở hữu vĩnh viễn.', '#ff7b7b', 2);
      return;
    }

    if (haloId < 0 || (haloId > 0 && !SUPPORTED_HALO_SET.has(haloId))) {
      this.send('TankMessage.NotifyUseTankHaloResult', { m_bSuccess: 0, m_sTankUUID: uuid, m_nHaloId: haloId });
      this.sendBulletin('Vòng sáng này chưa được hỗ trợ.', '#ff7b7b', 2);
      return;
    }

    if (haloId > 0) {
      const now = nowSec();
      const bag9 = this.store.getBag(this.account, 9);
      const owned = bag9.some((it) => {
        if (!it || Number(it.m_templateId || 0) !== haloId) return false;
        if (Number(it.m_count || 0) <= 0) return false;
        const life = Number(it.m_lifeTime || 0);
        const timed = (Number(it.m_extFlag || 0) & 4) !== 0;
        if (!timed && life === 0) return true;
        return life > now;
      });
      if (!owned) {
        this.send('TankMessage.NotifyUseTankHaloResult', { m_bSuccess: 0, m_sTankUUID: uuid, m_nHaloId: haloId });
        this.sendBulletin('Bạn chưa sở hữu hoặc vòng sáng đã hết hạn.', '#ff7b7b', 2);
        return;
      }
    }

    // Equipping a halo does not consume bag 9 inventory; one owned halo can be worn on multiple permanent tanks.
    tank.m_haloId = haloId;
    this.store.scheduleSave();
    this.send('TankMessage.NotifyUseTankHaloResult', { m_bSuccess: 1, m_sTankUUID: uuid, m_nHaloId: haloId });
    this._broadcastRoomAppearance(tank);
  }

  // ---- Mail (Fix #3: credit m.cash -> m_iCash, m.golden -> m_iGolden, real resolveItemContainer, tank gift!) ----
  _buildMailBrief(m) {
    const hasAffix =
      (Number(m.cash) || 0) > 0 ||
      (Number(m.golden) || 0) > 0 ||
      (Number(m.tankId) || 0) > 0 ||
      (Array.isArray(m.items) && m.items.length > 0);
    const isPlayerMail = Boolean(m.sendUuid && m.sendUuid !== 'system');
    return {
      m_strUuid: m.uuid,
      m_strSendUuid: m.sendUuid || 'system',
      m_strSender: m.sender,
      m_strTitle: m.title,
      m_nArriveTime: m.arriveTime,
      m_nMailType: isPlayerMail ? 2 : 1,
      m_nMailState: m.state,
      m_nSendMode: hasAffix ? 1 : 0,
      m_nAffixSign: hasAffix ? 1 : 0,
      m_nCreateTime: m.createTime,
    };
  }

  _sendMailList() {
    this.send('MailMessage.NotifyMailList', {
      m_briefList: (this.account.mails || []).map((m) => this._buildMailBrief(m)),
    });
  }

  _handleMailOperate(val) {
    const op = Number(val.m_opType);
    const uuid = String(val.m_strUuid || '');
    if (op === 1) {
      this._sendMailList();
    } else if (op === 4) {
      const m = (this.account.mails || []).find((x) => x.uuid === uuid);
      if (!m) {
        this.send('MailMessage.NotifyMailOperateResult', { m_result: 0, m_opType: 4, m_strMailUuid: uuid });
        return;
      }
      m.state = 1;
      this.store.scheduleSave();
      const tankPreview =
        Number(m.tankId) > 0
          ? {
              m_tankUuid: `mail-tank-${m.tankId}`,
              m_tpltId: Number(m.tankId),
              m_level: 1,
              m_stthLevel: 0,
              m_externalId: this.store._getTankExternal(Number(m.tankId), 1),
              m_contType: 0,
            }
          : {};
      const cashNum = Number(m.cash || 0);
      const goldenNum = Number(m.golden || 0);
      let displayText = String(m.text || '');
      if (cashNum > 0 && goldenNum > 0 && !displayText.includes('Bạc')) {
        displayText = `${displayText}\n(Đính kèm: ${cashNum} Xu & ${goldenNum} Bạc)`.trim();
      }
      this.send('MailMessage.NotifyMailInsideInfo', {
        m_info: {
          m_strUuid: m.uuid,
          m_strText: displayText,
          m_cashNum: cashNum > 0 ? cashNum : goldenNum,
          m_itemVec: m.items || [],
          m_tankInst: tankPreview,
        },
      });
      this.send('MailMessage.UpdateMailBriefInfo', { m_briefInfo: this._buildMailBrief(m) });
      this.sendMailSummary();
    } else if (op === 5) {
      if (!this._requireProtectPwd()) return;
      if (uuid) {
        const targetMail = (this.account.mails || []).find((x) => x.uuid === uuid);
        const hasAffix =
          targetMail &&
          (Number(targetMail.cash) > 0 ||
            Number(targetMail.golden) > 0 ||
            Number(targetMail.tankId) > 0 ||
            (Array.isArray(targetMail.items) && targetMail.items.length > 0));
        if (hasAffix) {
          this.send('MailMessage.NotifyMailOperateResult', { m_result: 0, m_opType: 5, m_strMailUuid: uuid });
          this.sendBulletin('Hãy nhận hết vật phẩm đính kèm trước khi xóa thư!', '#ffd700', 2);
          return;
        }
        this.account.mails = this.account.mails.filter((x) => x.uuid !== uuid);
      } else {
        this.account.mails = this.account.mails.filter(
          (x) => x.state === 0 || x.cash > 0 || x.golden > 0 || x.tankId > 0 || (x.items && x.items.length > 0)
        );
      }
      this.store.scheduleSave();
      this.send('MailMessage.NotifyMailOperateResult', { m_result: 1, m_opType: 5, m_strMailUuid: uuid });
      if (!uuid) this._sendMailList();
      this.sendMailSummary();
    } else if (op === 8) {
      let gainedCash = 0;
      let gainedGold = 0;
      for (const m of this.account.mails || []) {
        if (!uuid || m.uuid === uuid) {
          gainedCash += Number(m.cash) || 0;
          gainedGold += Number(m.golden) || 0;
          m.cash = 0;
          m.golden = 0;
          if (Number(m.tankId) > 0) {
            const tInst = this.store.addTank(this.account, m.tankId, { contType: 0, level: 1 });
            if (tInst) {
              this.send('TankMessage.NotifyTankList', { m_tankVec: [tInst], m_notifyType: 2, m_contType: 0 });
            }
            m.tankId = 0;
          }
          if (Array.isArray(m.items) && m.items.length > 0) {
            let claimedSkin = false;
            for (const it of m.items) {
              const destCont = this.store.resolveItemContainer(it.m_templateId, 2);
              const added = this.store.addItem(this.account, destCont, it.m_templateId, it.m_count || 1, {
                lifeTime: Number(it.m_lifeTime || 0),
                extFlag: Number(it.m_extFlag || 0),
              });
              if (destCont === 6) {
                this.send('ItemMessage.NotifyItemList', { m_contType: 6, m_itemVec: [added], m_notifyType: 2 });
                claimedSkin = true;
              } else {
                this.send('ItemMessage.UpdateItemInstance', { m_contType: destCont, m_item: added });
              }
            }
            if (claimedSkin) this._syncSkinFrames();
            m.items = [];
          }
          m.state = 1;
        }
      }
      if (gainedCash > 0 || gainedGold > 0) {
        this.account.currency.m_iCash = (Number(this.account.currency.m_iCash) || 0) + gainedCash;
        this.account.currency.m_iGolden = (Number(this.account.currency.m_iGolden) || 0) + gainedGold;
        this.sendCurrency();
      }
      this.store.scheduleSave();
      this.send('MailMessage.NotifyMailOperateResult', { m_result: 1, m_opType: 8, m_strMailUuid: uuid });
      this._sendMailList();
      this.sendMailSummary();
    }
  }

  _handleSendMailRaw(body) {
    const failSend = (msg) => {
      this.send('MailMessage.NotifyMailOperateResult', { m_result: 0, m_opType: 3, m_strMailUuid: '' });
      if (msg) this.sendBulletin(msg, '#ff7b7b', 2);
    };
    if (!body || body.length < 6) {
      failSend('Dữ liệu thư không hợp lệ.');
      return;
    }
    let off = 0;
    const readStr = () => {
      if (off + 2 > body.length) return '';
      const n = body.readUInt16LE(off);
      off += 2;
      if (off + n > body.length) return '';
      const s = body.subarray(off, off + n).toString('utf8');
      off += n;
      return s;
    };
    const receiverName = readStr().trim();
    const rawTitle = readStr().trim().slice(0, 40) || 'Thư mới';
    const rawText = readStr().trim().slice(0, 400);
    if (!receiverName) {
      failSend('Vui lòng nhập tên người nhận.');
      return;
    }
    if (!rawText) {
      failSend('Nội dung thư không được để trống.');
      return;
    }
    const targetAcc = this.store.getAccountByName(receiverName);
    if (!targetAcc) {
      failSend(`Không tìm thấy người nhận "${receiverName}".`);
      return;
    }
    if (targetAcc.accountOid === this.account.accountOid) {
      failSend('Không thể tự gửi thư cho chính mình.');
      return;
    }
    if (isBlacklistedBy(targetAcc, this.account)) {
      failSend('Người chơi này đã chặn nhận thư từ bạn.');
      return;
    }
    if (isBlacklistedBy(this.account, targetAcc)) {
      failSend('Người chơi này đang nằm trong sổ đen của bạn.');
      return;
    }
    const gd = this.manager.getGameData();
    const filter = (s) => (gd && typeof gd.filterChatText === 'function' ? gd.filterChatText(s) : s);
    const title = filter(rawTitle).slice(0, 40);
    const text = filter(rawText).slice(0, 400);
    if (!Array.isArray(targetAcc.mails)) targetAcc.mails = [];
    const MAX_INBOX = 100;
    if (targetAcc.mails.length >= MAX_INBOX) {
      // Prune oldest read giftless mail first; if still full, reject cleanly
      let pruned = false;
      for (let i = targetAcc.mails.length - 1; i >= 0; i--) {
        const em = targetAcc.mails[i];
        const hasAffix =
          Number(em.cash || 0) > 0 ||
          Number(em.golden || 0) > 0 ||
          Number(em.tankId || 0) > 0 ||
          (Array.isArray(em.items) && em.items.length > 0);
        if (em.state !== 0 && !hasAffix) {
          targetAcc.mails.splice(i, 1);
          pruned = true;
          break;
        }
      }
      if (!pruned && targetAcc.mails.length >= MAX_INBOX) {
        failSend('Hộp thư của người nhận đã đầy.');
        return;
      }
    }
    const now = nowSec();
    const mailUuid = `mail-${now}-${Math.floor(Math.random() * 100000)}`;
    const newMail = {
      uuid: mailUuid,
      sendUuid: this.account.charUuid,
      sender: this.account.name,
      title,
      text,
      arriveTime: now + 86400 * 30,
      createTime: now,
      state: 0,
      cash: 0,
      items: [],
    };
    targetAcc.mails.unshift(newMail);
    this.account.sentMails.unshift({
      send_mail_id: mailUuid,
      mail_title: title,
      receiver_name: targetAcc.name,
      mail_text: text,
      arrive_time: now + 86400 * 30,
    });
    if (this.account.sentMails.length > 50) this.account.sentMails.length = 50;
    this.store.scheduleSave();

    const targetSess = this.manager.getOnlineSession(targetAcc.accountOid);
    if (targetSess) {
      targetSess.send('MailMessage.UpdateMailBriefInfo', { m_briefInfo: targetSess._buildMailBrief(newMail) });
      targetSess.sendMailSummary();
      targetSess.sendBulletin(`Bạn có thư mới từ ${this.account.name}!`, '#66ff99', 1);
    }
    this.send('MailMessage.NotifyMailOperateResult', { m_result: 1, m_opType: 3, m_strMailUuid: mailUuid });
  }

  _handleClaimMailItemRaw(body) {
    if (!body || body.length < 2) return;
    const len = body.readUInt16LE(0);
    if (2 + len > body.length) return;
    const mailUuid = body.subarray(2, 2 + len).toString('utf8');
    this._handleMailOperate({ m_opType: 8, m_strUuid: mailUuid });
  }

  // ---- Talents ----
  _decodeTalentBase36Code(codeStr) {
    const code = String(codeStr || '').trim().toLowerCase();
    if (!code || code.length % 2 !== 0 || code.length > 72 || !/^[0-9a-z]+$/.test(code)) return null;
    // Exact (series, group, slot) -> [talentId, maxLv] mapping matching client_godot/ui/talent_atlas.gd:180
    const SLOT_MAP = {
      '1_1_1': [10101, 5], '1_1_2': [10102, 5], '1_2_1': [10201, 1], '1_2_2': [10202, 1],
      '1_3_1': [10301, 5], '1_3_2': [10302, 5], '1_4_1': [10401, 1], '1_4_2': [10402, 1],
      '1_5_1': [10501, 5], '1_5_2': [10502, 5], '1_6_1': [10602, 1], '1_6_2': [10601, 1],
      '2_1_1': [20101, 5], '2_1_2': [20102, 5], '2_2_1': [20201, 1], '2_2_2': [20202, 1],
      '2_3_1': [20301, 5], '2_3_2': [20302, 5], '2_4_1': [20401, 1], '2_4_2': [20402, 1],
      '2_5_1': [20501, 5], '2_5_2': [20502, 5], '2_6_1': [20601, 1], '2_6_2': [20602, 1],
      '3_1_1': [30101, 5], '3_1_2': [30102, 5], '3_2_1': [30201, 1], '3_2_2': [30202, 1],
      '3_3_1': [30301, 5], '3_3_2': [30302, 5], '3_4_1': [30401, 1], '3_4_2': [30402, 1],
      '3_5_1': [30501, 5], '3_5_2': [30502, 5], '3_6_1': [30601, 1], '3_6_2': [30602, 1],
    };
    const seen = new Set();
    const out = [];
    for (let i = 0; i < code.length; i += 2) {
      const val = parseInt(code.slice(i, i + 2), 36);
      if (!Number.isFinite(val) || val < 0) return null;
      const lv = val & 7;
      const slot = (val & 31) >> 3;
      const grp = (val & 255) >> 5;
      const series = (val & 1023) >> 8;
      const entry = SLOT_MAP[`${series}_${grp}_${slot}`];
      if (!entry || lv <= 0 || lv > entry[1]) return null;
      const tid = entry[0];
      if (seen.has(tid)) return null;
      seen.add(tid);
      out.push({ nTalentId: tid, nLevel: lv, nTalentLevel: lv });
    }
    return out.length > 0 ? out : null;
  }

  _handleTalentAdd(val) {
    if (this.account.talentPages.length >= 5) {
      this.sendBulletin('Lượng Combo Kỹ Thuật đạt giới hạn (5/5).', '#ff7b7b', 2);
      return;
    }
    const page = {
      strUuid: `tal-${this.account.accountOid}-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      strPageName: String(val.strPageName || 'Trang mới').trim().slice(0, 20) || 'Trang mới',
      talentTree: [],
      nCreateTime: nowSec(),
    };
    this.account.talentPages.push(page);
    this.store.scheduleSave();
    this.send('TalentMessage.NotifyUpdateTalentPage', { opType: 1, talentPage: page });
  }

  _handleTalentSave(val) {
    const incoming = val.talentPage || {};
    const existing = this.account.talentPages.find((p) => p.strUuid === incoming.strUuid);
    if (!existing) return;
    const maxPoints = this._getMaxTalentPoints();
    const rawTree = Array.isArray(incoming.talentTree) ? incoming.talentTree.slice(0, 60) : [];
    const seen = new Set();
    const cleanTree = [];
    let totalSpent = 0;
    for (const node of rawTree) {
      if (!node || typeof node !== 'object') continue;
      const tid = Number(node.nTalentId || node.talentId || node.id || 0);
      const lv = Math.max(0, Math.min(5, Math.trunc(Number(node.nLevel ?? node.nTalentLevel ?? node.level ?? 0))));
      if (tid <= 0 || lv <= 0 || seen.has(tid)) continue;
      if (totalSpent + lv > maxPoints) {
        this.sendBulletin(`Tổng điểm Thiên Phú không được vượt quá ${maxPoints} (theo cấp nhân vật).`, '#ff7b7b', 2);
        return;
      }
      seen.add(tid);
      totalSpent += lv;
      cleanTree.push({ nTalentId: tid, nLevel: lv, nTalentLevel: lv });
    }
    existing.strPageName = String(incoming.strPageName || existing.strPageName).trim().slice(0, 20) || existing.strPageName;
    existing.talentTree = cleanTree;
    this.store.scheduleSave();
    this.send('TalentMessage.NotifyUpdateTalentPage', { opType: 2, talentPage: existing });
  }

  _handleTalentOp(val) {
    const op = Number(val.opType);
    const pageUuid = String(val.strPageUuid || '');
    const tankUuid = String(val.tankUuid || '');

    if (op === 6) {
      this._sendTalents();
      return;
    }
    if (op === 3) {
      const p = this.account.talentPages.find((x) => x.strUuid === pageUuid);
      if (p) {
        p.talentTree = [];
        this.store.scheduleSave();
        this.send('TalentMessage.NotifyOpTalentPage', { opType: 3, strPageUuid: pageUuid });
      }
      return;
    }
    if (op === 4) {
      if (this.account.talentPages.length > 1) {
        this.account.talentPages = this.account.talentPages.filter((x) => x.strUuid !== pageUuid);
        this.store.scheduleSave();
        this.send('TalentMessage.NotifyOpTalentPage', { opType: 4, strPageUuid: pageUuid });
      }
      return;
    }
    if (op === 5 && tankUuid) {
      const tank = this.account.tanks.find((t) => t.m_tankUuid === tankUuid);
      if (tank) {
        tank.m_talPageUuid = pageUuid;
        this.store.scheduleSave();
        this.send('TankMessage.UpdateTankInstance', { m_tankInst: tank, m_opType: 20 });
      }
      return;
    }
    if (op === 7) {
      if (this.account.talentPages.length >= 5) {
        this.sendBulletin('Lượng Combo Kỹ Thuật đạt giới hạn (5/5).', '#ff7b7b', 2);
        return;
      }
      const src = this.account.talentPages.find((x) => x.strUuid === pageUuid);
      let copyTree = null;
      let copyName = '';
      if (src) {
        copyTree = (Array.isArray(src.talentTree) ? src.talentTree : [])
          .map((n) => {
            const tid = Number(n.nTalentId || n.talentId || n.id || 0);
            const lv = Math.max(0, Math.min(5, Math.trunc(Number(n.nLevel ?? n.nTalentLevel ?? n.level ?? 0))));
            return tid > 0 && lv > 0 ? { nTalentId: tid, nLevel: lv, nTalentLevel: lv } : null;
          })
          .filter(Boolean);
        copyName = String(tankUuid || `${src.strPageName} (2)`).trim().slice(0, 20) || 'Bản sao';
      } else {
        const decoded = this._decodeTalentBase36Code(pageUuid);
        if (!decoded) {
          this.sendBulletin('Bảng Kỹ Thuật không hợp lệ.', '#ff7b7b', 2);
          return;
        }
        const maxPoints = this._getMaxTalentPoints();
        const totalPts = decoded.reduce((acc, n) => acc + Number(n.nLevel || 0), 0);
        if (totalPts > maxPoints) {
          this.sendBulletin(`Không đủ điểm Kỹ Thuật để sao chép (cần ${totalPts}, hiện có ${maxPoints}).`, '#ff7b7b', 2);
          return;
        }
        copyTree = decoded;
        copyName = String(tankUuid || 'Bản sao').trim().slice(0, 20) || 'Bản sao';
      }
      const copy = {
        strUuid: `tal-${this.account.accountOid}-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
        strPageName: copyName,
        talentTree: copyTree,
        nCreateTime: nowSec(),
      };
      this.account.talentPages.push(copy);
      this.store.scheduleSave();
      this.send('TalentMessage.NotifyUpdateTalentPage', { opType: 1, talentPage: copy });
    }
  }

  // ---- Crystals (Fix #5a: ownership validation, equipped crystal guard, 8000024 pieces, m_schemeId/m_tankUuid, Make settle op 19!) ----
  _handleCrystalSave(val, body) {
    let scheme = 0;
    let slots = [];
    if (body && body.length >= 124) {
      scheme = body.readUInt32LE(0);
      for (let i = 0; i < 30; i++) {
        slots.push(body.readUInt32LE(4 + i * 4));
      }
    } else if (val) {
      scheme = Number(val.m_nSchemeId || val.m_schemeId || val.schemeId || 1);
      slots = Array.isArray(val.m_crystalVec) ? val.m_crystalVec.slice(0, 30) : new Array(30).fill(0);
    }
    if (scheme < 1 || scheme > 5) return;
    while (slots.length < 30) slots.push(0);

    // Validate ownership in bag 10 so unowned crystals cannot be slotted for free
    const bag10 = this.store.getBag(this.account, 10);
    const ownedMap = new Map();
    for (const it of bag10) {
      const tid = Number(it.m_templateId) || 0;
      if (tid > 0) ownedMap.set(tid, (ownedMap.get(tid) || 0) + Math.max(1, Number(it.m_count || 1)));
    }
    const cryCatalog = this.store.staticCatalogs.crystal || {};
    const slotDefs = Array.isArray(cryCatalog.slots) ? cryCatalog.slots : [];
    const cryItems = cryCatalog.items || {};
    const playerLv = Math.max(1, Number(this.account.level || 1));
    const wantMap = new Map();
    for (let i = 0; i < 30; i++) {
      const cid = Number(slots[i]) || 0;
      slots[i] = cid;
      if (cid > 0) {
        const slotDef = slotDefs[i];
        const itemRow = cryItems[String(cid)];
        if (Array.isArray(slotDef) && slotDef.length >= 2) {
          const needSlotLv = Number(slotDef[0] || 1);
          const slotKind = Number(slotDef[1] || 0);
          if (playerLv < needSlotLv) {
            this.sendBulletin(`Ô Tinh Thể #${i + 1} yêu cầu cấp ${needSlotLv} mới mở!`, '#ff7b7b', 2);
            this._sendCrystals();
            return;
          }
          if (Array.isArray(itemRow) && itemRow.length >= 3) {
            const itemKind = Number(itemRow[0] || 0);
            const itemNeedLv = Number(itemRow[2] || 1);
            if (slotKind > 0 && itemKind !== slotKind) {
              this.sendBulletin(`Ô Tinh Thể #${i + 1} không đúng loại Tinh Thể!`, '#ff7b7b', 2);
              this._sendCrystals();
              return;
            }
            if (playerLv < itemNeedLv) {
              this.sendBulletin(`Cần cấp ${itemNeedLv} để khảm Tinh Thể này!`, '#ff7b7b', 2);
              this._sendCrystals();
              return;
            }
          }
        }
        wantMap.set(cid, (wantMap.get(cid) || 0) + 1);
      }
    }
    for (const [cid, needQty] of wantMap.entries()) {
      if ((ownedMap.get(cid) || 0) < needQty) {
        this.sendBulletin('Bạn không đủ Tinh Thạch để lắp vào bảng này!', '#ff7b7b', 2);
        this._sendCrystals();
        return;
      }
    }
    this.account.crystalSchemes[String(scheme)] = slots;
    this.store.scheduleSave();
    this._sendCrystals();
  }

  _handleCrystalRename(val, body) {
    let scheme = 1;
    let name = '';
    if (body && body.length >= 6) {
      scheme = body.readUInt32LE(0);
      const len = body.readUInt16LE(4);
      if (6 + len <= body.length) name = body.subarray(6, 6 + len).toString('utf8');
    } else if (val) {
      scheme = Number(val.m_nSchemeId || 1);
      name = String(val.m_strName || '');
    }
    if (scheme >= 1 && scheme <= 5 && name) {
      this.account.crystalNames[String(scheme)] = name.slice(0, 24);
      this.store.scheduleSave();
      this._sendCrystals();
      this.sendRaw(1457, Buffer.from([0]));
    }
  }

  _handleCrystalForgeRaw(body) {
    if (!body || body.length < 6) {
      this.sendRaw(1459, Buffer.from([1]));
      return;
    }
    const sell = body.readUInt32LE(0) === 1;
    if (sell && !this._requireProtectPwd()) {
      this.sendRaw(1459, Buffer.from([1]));
      return;
    }
    const count = body.readUInt16LE(4);
    const reqIds = [];
    for (let i = 0; i < count && 6 + i * 4 + 4 <= body.length; i++) {
      reqIds.push(body.readUInt32LE(6 + i * 4));
    }
    if (reqIds.length === 0) {
      this.sendRaw(1459, Buffer.from([1]));
      return;
    }

    // Count required quantities per crystal templateId and verify unequipped ownership in bag 10
    if (!sell && reqIds.length < 2) {
      this.sendRaw(1459, Buffer.from([1]));
      this.sendBulletin('Cần ít nhất 2 Tinh Thạch để ghép!', '#ff7b7b', 2);
      return;
    }
    const needed = new Map();
    for (const id of reqIds) needed.set(id, (needed.get(id) || 0) + 1);
    const bag10 = this.store.getBag(this.account, 10);
    const equippedCounts = this.store._equippedCrystalCounts(this.account);
    for (const [id, needQty] of needed.entries()) {
      const have = bag10
        .filter((it) => Number(it.m_templateId) === id)
        .reduce((s, it) => s + Number(it.m_count || 1), 0);
      const reserved = equippedCounts.get(id) || 0;
      if (have - reserved < needQty) {
        this.sendRaw(1459, Buffer.from([1]));
        this.sendBulletin(
          have >= needQty ? 'Tinh Thạch đang trang bị không thể ghép/tách!' : 'Không đủ Tinh Thạch để ghép/tách!',
          '#ff7b7b',
          2
        );
        return;
      }
    }

    // Deduct consumed crystals from bag 10
    const deletedSlots = [];
    const deletedUuids = [];
    for (const [id, needQty] of needed.entries()) {
      let rem = needQty;
      for (let i = bag10.length - 1; i >= 0 && rem > 0; i--) {
        const it = bag10[i];
        if (Number(it.m_templateId) !== id) continue;
        const take = Math.min(Number(it.m_count || 1), rem);
        rem -= take;
        if (Number(it.m_count || 1) > take) {
          it.m_count = Number(it.m_count) - take;
          this.send('ItemMessage.UpdateItemInstance', { m_contType: 10, m_item: it });
        } else {
          bag10.splice(i, 1);
          deletedSlots.push(it.m_slotNo);
          deletedUuids.push(it.m_itemUuid);
        }
      }
    }
    if (deletedSlots.length > 0) {
      this.send('ItemMessage.NotifyDeleteItem', { m_contType: 10, m_slotVec: deletedSlots, m_itemUuidVec: deletedUuids });
    }

    const cryItems = (this.store.staticCatalogs.crystal && this.store.staticCatalogs.crystal.items) || {};
    if (sell) {
      // Sell / Dismantle crystals -> Crystal Pieces item (8000024): row[5] or 10 * lv (matches crystal_model.gd:45)
      let pieceGain = 0;
      let silverGain = 0;
      for (const id of reqIds) {
        const r = cryItems[String(id)];
        const lv = Array.isArray(r) && Number(r[1]) > 0 ? Number(r[1]) : 1;
        const pcs = Array.isArray(r) && Number(r[5]) > 0 ? Number(r[5]) : 10 * lv;
        pieceGain += pcs;
        silverGain += lv * 250;
      }
      const pieceInst = this.store.addItem(this.account, 3, CRYSTAL_PIECE_ITEM, pieceGain);
      this.account.currency.m_iGolden = (Number(this.account.currency.m_iGolden) || 0) + silverGain;
      this.store.scheduleSave();
      this.send('ItemMessage.UpdateItemInstance', { m_contType: 3, m_item: pieceInst });
      this.sendCurrency();
    } else {
      // Forge -> preserve or upgrade input crystal tier (socketable pool id % 10000 >= 100)
      let sumLv = 0;
      let maxLv = 1;
      for (const id of reqIds) {
        const r = cryItems[String(id)];
        const lv = Array.isArray(r) && Number(r[1]) > 0 ? Number(r[1]) : 1;
        sumLv += lv;
        if (lv > maxLv) maxLv = lv;
      }
      const avgLv = Math.max(1, Math.round(sumLv / reqIds.length));
      const targetLv = Math.min(5, Math.max(avgLv, maxLv) + (maxLv < 5 && Math.random() < 0.4 ? 1 : 0));
      const allSocketable = Object.entries(cryItems)
        .map(([k, r]) => ({ id: Number(k), lv: Array.isArray(r) ? Number(r[1] || 1) : 1 }))
        .filter((x) => x.id > 0 && x.id % 10000 >= 100);
      const tierMatches = allSocketable.filter((x) => x.lv === targetLv && !needed.has(x.id));
      const fallbackTier = allSocketable.filter((x) => x.lv >= avgLv);
      const pickList = tierMatches.length
        ? tierMatches
        : fallbackTier.length
        ? fallbackTier
        : allSocketable;
      const forgedId = pickList.length ? pickList[Math.floor(Math.random() * pickList.length)].id : reqIds[0];
      const inst = this.store.addItem(this.account, 10, forgedId, 1);
      this.store.scheduleSave();
      this.send('ItemMessage.UpdateItemInstance', { m_contType: 10, m_item: inst });
      this.send('ItemMessage.NotifySettleAward', {
        m_opType: 2,
        m_info: {
          m_cash: 0,
          m_gift: 0,
          m_golden: 0,
          m_glory: 0,
          m_settleItemVec: [{ m_nType: 0, m_itemVec: [{ m_itemId: forgedId, m_count: 1 }] }],
          m_tankVec: [],
          m_exp: 0,
          m_fizz: 0,
        },
        m_isShow: 1,
        m_nExtInfo: 0,
      });
    }
    this.sendRaw(1459, Buffer.from([0]));
  }

  _handleCrystalSetTank(val) {
    if (!val) return;
    const schemeId = Math.max(1, Math.min(5, Number(val.m_schemeId || val.m_nSchemeId) || 0));
    if (!schemeId) return;
    const tankUuid = String(val.m_tankUuid || val.m_strTankUuid || '').trim();
    const tank =
      (tankUuid ? this.account.tanks.find((t) => t.m_tankUuid === tankUuid) : null) ||
      this.store.getActiveTank(this.account);
    if (tank) {
      tank.m_crystalSchemeId = schemeId;
      this.store.scheduleSave();
      this.send('TankMessage.UpdateTankInstance', { m_tankInst: tank, m_opType: 19 });
    }
  }

  _handleCrystalMake(val, body) {
    // crystal_model.gd: 2=Free(168h CD), 3=1x Cash(120 Xu), 4=5x Cash(488 Xu), 5=1x Gift(120 Xu Khoa), 6=5x Gift(488 Xu Khoa)
    const kind =
      Number((val && (val.nType ?? val.m_nType)) || (body && body.length >= 4 ? body.readUInt32LE(0) : 2)) || 2;
    const now = nowSec();
    const cryCatalog = this.store.staticCatalogs.crystal || {};
    const makeCfg = cryCatalog.make || { cash: [120, 488], gift: [120, 488], free_hours: 168 };
    const freeHours = Math.max(1, Number(makeCfg.free_hours || 168));
    const emitCool = () => {
      const cool = Buffer.alloc(4);
      cool.writeUInt32LE(Math.max(0, Number(this.account.crystalFreeAt || 0)) >>> 0, 0);
      this.sendRaw(1461, cool);
    };

    if (![2, 3, 4, 5, 6].includes(kind)) {
      emitCool();
      return;
    }

    const drawCount = kind === 4 || kind === 6 ? 5 : 1;
    const isFree = kind === 2;
    const isCash = kind === 3 || kind === 4;
    const isGift = kind === 5 || kind === 6;

    if (isFree) {
      if (Number(this.account.crystalFreeAt || 0) > now) {
        this.sendBulletin('Chưa hết thời gian chờ chế tạo Tinh Thể miễn phí.', '#ffd700', 2);
        emitCool();
        return;
      }
      this.account.crystalFreeAt = now + freeHours * 3600;
    } else {
      if (!this._requireProtectPwd()) {
        emitCool();
        return;
      }
      const coinType = isCash ? 1 : 3;
      const table = isCash ? makeCfg.cash || [120, 488] : makeCfg.gift || [120, 488];
      const costAmount = Number(drawCount === 5 ? table[1] : table[0]) || (drawCount === 5 ? 488 : 120);
      const paid = this.store.spendCoins(this.account, [{ m_coinType: coinType, m_value: costAmount }]);
      if (!paid.ok) {
        this.sendBulletin(
          isGift ? `Không đủ ${costAmount} Xu Khóa để chế tạo Tinh Thể.` : `Không đủ ${costAmount} Xu để chế tạo Tinh Thể.`,
          '#ff7b7b',
          2
        );
        emitCool();
        return;
      }
    }

    const cryItems = cryCatalog.items || {};
    const allEntries = Object.entries(cryItems)
      .map(([k, r]) => ({ id: Number(k), lv: Array.isArray(r) ? Number(r[1] || 1) : 1 }))
      .filter((x) => x.id > 0 && x.id % 10000 >= 100);
    const pool = allEntries.length
      ? allEntries
      : Object.keys(cryItems).map((k) => ({ id: Number(k), lv: 1 })).filter((x) => x.id > 0);
    const highPool = pool.filter((x) => x.lv >= 4);

    if (!this.account.limits || typeof this.account.limits !== 'object') this.account.limits = {};
    const pityKey = isGift ? '284' : '285';
    let pityCount = Number(this.account.limits[pityKey] || 0);

    const settleItems = [];
    if (pool.length) {
      for (let i = 0; i < drawCount; i++) {
        let hitHigh = false;
        if (!isFree) {
          pityCount += 1;
          if (pityCount >= 5) {
            pityCount = 0;
            hitHigh = true;
          }
        }
        const srcPool = hitHigh && highPool.length ? highPool : pool;
        const pick = srcPool[Math.floor(Math.random() * srcPool.length)].id;
        const inst = this.store.addItem(this.account, 10, pick, 1);
        this.send('ItemMessage.UpdateItemInstance', { m_contType: 10, m_item: inst });
        settleItems.push({ m_itemId: pick, m_count: 1 });
      }
    }
    if (!isFree) {
      this.account.limits[pityKey] = pityCount;
    }
    this.store.scheduleSave();
    this._sendLimits();
    this.sendCurrency();
    // Emit NotifySettleAward m_opType: 19 (SETTLE_CRYSTAL_MAKE in client_godot/ui/crystal.gd:117,621)
    this.send('ItemMessage.NotifySettleAward', {
      m_opType: 19,
      m_info: {
        m_cash: 0,
        m_gift: 0,
        m_golden: 0,
        m_glory: 0,
        m_settleItemVec: settleItems.length ? [{ m_nType: 0, m_itemVec: settleItems }] : [],
        m_tankVec: [],
        m_exp: 0,
        m_fizz: 0,
      },
      m_isShow: 1,
      m_nExtInfo: kind,
    });
    emitCool();
  }

  // ---- Friends & Room Invites ----
  _handleAddFriend(val) {
    const MAX_FRIENDS = 200;
    const MAX_APPLIES = 50;
    const targetName = String(val.m_targetName || '').trim();
    const targetAcc = this.store.getAccountByName(targetName);
    if (!targetAcc) {
      this.send('FriendMessage.NotifyApplyFriendResult', { m_result: 0 });
      return;
    }
    if (targetAcc.accountOid === this.account.accountOid) {
      this.send('FriendMessage.NotifyApplyFriendResult', { m_result: 7 });
      return;
    }
    if ((this.account.friends || []).includes(targetAcc.charUuid)) {
      this.send('FriendMessage.NotifyApplyFriendResult', { m_result: 6 });
      return;
    }
    if (isBlacklistedBy(this.account, targetAcc)) {
      this.send('FriendMessage.NotifyApplyFriendResult', { m_result: 8 });
      return;
    }
    if (isBlacklistedBy(targetAcc, this.account)) {
      this.send('FriendMessage.NotifyApplyFriendResult', { m_result: 3 });
      return;
    }
    if ((this.account.friends || []).length >= MAX_FRIENDS || (targetAcc.friends || []).length >= MAX_FRIENDS) {
      this.send('FriendMessage.NotifyApplyFriendResult', { m_result: 9 });
      return;
    }
    if (!Array.isArray(targetAcc.friendApplies)) targetAcc.friendApplies = [];
    const alreadyPending = targetAcc.friendApplies.some((a) => a.m_charUuid === this.account.charUuid);
    if (alreadyPending) {
      this.send('FriendMessage.NotifyApplyFriendResult', { m_result: 5 });
      return;
    }
    if (targetAcc.friendApplies.length >= MAX_APPLIES) {
      this.send('FriendMessage.NotifyApplyFriendResult', { m_result: 2 });
      return;
    }
    targetAcc.friendApplies.push({
      m_charUuid: this.account.charUuid,
      m_name: this.account.name,
      m_avatarId: this.account.avatarId,
      m_level: this.account.level,
      m_vipLevel: this._getVipLevel(),
      m_sex: this.account.sex,
      m_eloSectionId: (this.account.stats && this.account.stats.eloSectionId) || 11,
      m_applyOrigin: Number(val.m_applyOrigin) || 0,
    });
    this.store.scheduleSave();
    this.send('FriendMessage.NotifyApplyFriendResult', { m_result: 1 });

    const targetSess = this.manager.getOnlineSession(targetAcc.accountOid);
    if (targetSess) {
      targetSess.send('FriendMessage.NotifyFriendApplyList', { m_applyList: targetAcc.friendApplies });
      targetSess.send('FriendMessage.NotifyFriendApplyCount', { m_applyCount: targetAcc.friendApplies.length });
    }
  }

  _handleApproveFriend(fromUuid) {
    const MAX_FRIENDS = 200;
    const idx = (this.account.friendApplies || []).findIndex((a) => a.m_charUuid === fromUuid);
    if (idx < 0) return;
    this.account.friendApplies.splice(idx, 1);

    const otherAcc = this.store.getAccountByUuid(fromUuid);
    if (!otherAcc) {
      this.store.scheduleSave();
      this.send('FriendMessage.NotifyFriendApplyList', { m_applyList: this.account.friendApplies });
      this.send('FriendMessage.NotifyFriendApplyCount', { m_applyCount: this.account.friendApplies.length });
      return;
    }
    if (isBlacklistedBy(this.account, otherAcc) || isBlacklistedBy(otherAcc, this.account)) {
      this.store.scheduleSave();
      this.send('FriendMessage.NotifyApplyFriendResult', {
        m_result: isBlacklistedBy(this.account, otherAcc) ? 8 : 3,
      });
      this.send('FriendMessage.NotifyFriendApplyList', { m_applyList: this.account.friendApplies });
      this.send('FriendMessage.NotifyFriendApplyCount', { m_applyCount: this.account.friendApplies.length });
      return;
    }
    if (
      (!this.account.friends.includes(otherAcc.charUuid) && this.account.friends.length >= MAX_FRIENDS) ||
      (!otherAcc.friends.includes(this.account.charUuid) && otherAcc.friends.length >= MAX_FRIENDS)
    ) {
      this.store.scheduleSave();
      this.send('FriendMessage.NotifyApplyFriendResult', { m_result: 9 });
      this.send('FriendMessage.NotifyFriendApplyList', { m_applyList: this.account.friendApplies });
      this.send('FriendMessage.NotifyFriendApplyCount', { m_applyCount: this.account.friendApplies.length });
      return;
    }

    if (!this.account.friends.includes(otherAcc.charUuid)) this.account.friends.push(otherAcc.charUuid);
    if (!otherAcc.friends.includes(this.account.charUuid)) otherAcc.friends.push(this.account.charUuid);
    // Clear reverse pending apply if both sides requested each other
    if (Array.isArray(otherAcc.friendApplies)) {
      otherAcc.friendApplies = otherAcc.friendApplies.filter((a) => a.m_charUuid !== this.account.charUuid);
    }
    this.store.scheduleSave();

    const otherSess = this.manager.getOnlineSession(otherAcc.accountOid);
    this.send('FriendMessage.NotifyAddFriend', {
      m_vecFriends: [buildBuddyBrief(otherAcc, otherSess, this.store)],
    });
    this.sendFriends();

    if (otherSess) {
      otherSess.send('FriendMessage.NotifyAddFriend', {
        m_vecFriends: [buildBuddyBrief(this.account, this, this.store)],
      });
      otherSess.sendFriends();
      otherSess.sendBulletin(`${this.account.name} đã chấp nhận lời mời kết bạn!`, '#66ff99', 1);
    }
  }

  _handleIgnoreFriend(fromUuid) {
    this.account.friendApplies = (this.account.friendApplies || []).filter((a) => a.m_charUuid !== fromUuid);
    this.store.scheduleSave();
    this.send('FriendMessage.NotifyFriendApplyList', { m_applyList: this.account.friendApplies });
    this.send('FriendMessage.NotifyFriendApplyCount', { m_applyCount: this.account.friendApplies.length });
  }

  _handleAddRelation(val) {
    const relType = Number(val.m_type) || 2;
    const targetName = String(val.m_strName || '').trim();
    const targetAcc = this.store.getAccountByName(targetName);
    if (!targetAcc) {
      this.sendBulletin(`Không tìm thấy người chơi "${targetName}".`, '#ff7b7b', 2);
      return;
    }
    if (targetAcc.accountOid === this.account.accountOid) {
      this.sendBulletin(relType & 2 ? 'Không thể tự chặn chính mình.' : 'Không thể tự kết bạn với chính mình.', '#ffd700', 2);
      return;
    }
    if (relType & 1) {
      this._handleAddFriend({ m_targetName: targetAcc.name, m_applyOrigin: 0 });
      return;
    }
    if (relType & 2) {
      const wasFriendSelf = (this.account.friends || []).includes(targetAcc.charUuid);
      const wasFriendOther = (targetAcc.friends || []).includes(this.account.charUuid);
      this.account.friends = (this.account.friends || []).filter((u) => u !== targetAcc.charUuid);
      targetAcc.friends = (targetAcc.friends || []).filter((u) => u !== this.account.charUuid);
      this.account.friendApplies = (this.account.friendApplies || []).filter((a) => a.m_charUuid !== targetAcc.charUuid);
      targetAcc.friendApplies = (targetAcc.friendApplies || []).filter((a) => a.m_charUuid !== this.account.charUuid);
      if (!Array.isArray(this.account.blacks)) this.account.blacks = [];
      if (!this.account.blacks.includes(targetAcc.charUuid)) this.account.blacks.push(targetAcc.charUuid);
      this.store.scheduleSave();

      const targetSess = this.manager.getOnlineSession(targetAcc.accountOid);
      if (wasFriendSelf) {
        this.send('FriendMessage.NotifyDeleteRelation', { m_charUuid: targetAcc.charUuid, m_type: 1 });
      }
      this.send('FriendMessage.NotifyAddRelationInfo', {
        m_type: 2,
        m_info: buildBuddyBrief(targetAcc, targetSess, this.store),
      });
      this.send('FriendMessage.NotifyFriendApplyList', { m_applyList: this.account.friendApplies });
      this.send('FriendMessage.NotifyFriendApplyCount', { m_applyCount: this.account.friendApplies.length });

      if (targetSess) {
        if (wasFriendOther) {
          targetSess.send('FriendMessage.NotifyDeleteRelation', { m_charUuid: this.account.charUuid, m_type: 1 });
        }
        targetSess.send('FriendMessage.NotifyFriendApplyList', { m_applyList: targetAcc.friendApplies });
        targetSess.send('FriendMessage.NotifyFriendApplyCount', { m_applyCount: targetAcc.friendApplies.length });
      }
    }
  }

  _handleDeleteRelation(val) {
    const relType = Number(val.m_type) || 1;
    const targetUuid = String(val.m_charUuid || '');
    if (relType & 1) {
      this.account.friends = (this.account.friends || []).filter((u) => u !== targetUuid);
      const otherAcc = this.store.getAccountByUuid(targetUuid);
      if (otherAcc) {
        otherAcc.friends = (otherAcc.friends || []).filter((u) => u !== this.account.charUuid);
        const otherSess = this.manager.getOnlineSession(otherAcc.accountOid);
        if (otherSess) {
          otherSess.send('FriendMessage.NotifyDeleteRelation', { m_charUuid: this.account.charUuid, m_type: 1 });
        }
      }
    } else if (relType & 2) {
      this.account.blacks = (this.account.blacks || []).filter((u) => u !== targetUuid);
    }
    this.store.scheduleSave();
    this.send('FriendMessage.NotifyDeleteRelation', { m_charUuid: targetUuid, m_type: relType });
  }

  _handleRoomInvite(val) {
    this.manager._clearEndedBattle(this);
    if (!this.room || (this.battle && !this.battle.ended)) return;
    if (this.room.battle || this.room.inPairMatch) {
      this.sendBulletin('Phòng đang trong trận đấu hoặc ghép trận, không thể mời.', '#ffd700', 2);
      return;
    }
    if (this.room.members.size >= this.room.maxPlayers) {
      this.sendBulletin('Phòng đã đầy, không thể mời thêm người chơi.', '#ffd700', 2);
      return;
    }
    const targetName = String(val.m_target || '').trim();
    if (!targetName) return;
    const targetSess = this.manager.getOnlineSessionByName(targetName);
    if (!targetSess) {
      this.sendBulletin(`Người chơi "${targetName}" không trực tuyến.`, '#ffd700', 2);
      return;
    }
    const targetAcc = targetSess.account;
    if (targetAcc.accountOid === this.account.accountOid) {
      this.sendBulletin('Không thể tự mời chính mình.', '#ffd700', 2);
      return;
    }
    if (targetSess.room && targetSess.room.id === this.room.id) {
      this.sendBulletin(`${targetAcc.name} đã ở trong phòng của bạn.`, '#ffd700', 2);
      return;
    }
    this.manager._clearEndedBattle(targetSess);
    if (targetSess.battle && !targetSess.battle.ended) {
      this.sendBulletin(`${targetAcc.name} đang trong trận đấu.`, '#ffd700', 2);
      return;
    }
    if (this.manager.isSessionInQueueOrPair(targetAcc.accountOid)) {
      this.sendBulletin(`${targetAcc.name} đang ghép trận.`, '#ffd700', 2);
      return;
    }
    const targetBlacks = Array.isArray(targetAcc.blacks) ? targetAcc.blacks : [];
    const myBlacks = Array.isArray(this.account.blacks) ? this.account.blacks : [];
    const blocked =
      targetBlacks.includes(this.account.charUuid) ||
      targetBlacks.includes(String(this.account.accountOid)) ||
      myBlacks.includes(targetAcc.charUuid) ||
      myBlacks.includes(String(targetAcc.accountOid));
    if (blocked) {
      this.sendBulletin('Không thể gửi lời mời vào phòng tới người chơi này.', '#ff7b7b', 2);
      return;
    }
    targetSess.send('RoomMessage.NotifyRoomInvite', {
      m_start: this.account.name,
      m_nRoomId: this.room.id,
      m_bType: this.room.type,
      m_nPassword: this.room.password,
      m_nStartId: this.account.accountOid,
      m_nMapId: this.room.mapId,
      m_nBattleMode: this.room.mode,
    });
    this.sendBulletin(`Đã gửi lời mời vào phòng tới ${targetAcc.name}.`, '#66ff99', 1);
  }

  _handleRejectRoomInvite(val) {
    const starter = this.manager.getOnlineSession(Number(val.m_nStartId) || 0);
    if (starter) {
      starter.sendBulletin(`${this.account.name} đã từ chối lời mời vào phòng.`, '#ffd700', 1);
    }
  }

  // ============================================================================
  // Phase 3 Systems: Weekly Free (30001), Fire Ball (1962), Expedition (1409/376..378),
  // Guild Boss (1833/1352/1840/323/324), Master-Apprentice (708..716/1703/1905..1913)
  // ============================================================================
  _sendWeeklyFreeTanks() {
    const endAt = nowSec() + 86400 * 7;
    const offers = {};
    for (const id of WEEKLY_FREE_TANK_IDS) {
      offers[String(id)] = { endAt, eligible: true, level: 5 };
    }
    this.sendRaw(30001, Buffer.from(JSON.stringify({ offers }), 'utf8'));
  }

  _sendFireBallTanks() {
    const ids = [10000001, 10000003, 10000019, 10000002, 10000008, 10000029];
    const buf = Buffer.alloc(2 + ids.length * 4);
    buf.writeUInt16LE(ids.length, 0);
    for (let i = 0; i < ids.length; i++) {
      buf.writeUInt32LE(ids[i] >>> 0, 2 + i * 4);
    }
    this.sendRaw(1962, buf);
  }

  // ---- Expedition (Viễn Chinh) ----
  _sendExpeditionState() {
    const exp = this.account.expedition || { times: [0, 0, 0], tanks: [0, 0, 0, 0, 0, 0, 0, 0, 0] };
    const buf = Buffer.alloc(60);
    for (let i = 0; i < 3; i++) {
      buf.writeUInt32LE((Number(exp.times[i]) || 0) >>> 0, i * 4);
    }
    for (let i = 0; i < 9; i++) {
      buf.writeUInt32LE((Number(exp.tanks[i]) || 0) >>> 0, 12 + i * 4);
    }
    buf.writeUInt32LE(1, 48); // live = true
    buf.writeUInt32LE(nowSec() >>> 0, 52);
    buf.writeUInt32LE(this.store.countOwnedPermanentTanks(this.account) >>> 0, 56);
    this.sendRaw(1409, buf);
  }

  _handleExpeditionStartRaw(body) {
    if (!body || body.length < 16) return;
    const group = body.readUInt32LE(0);
    const tanks = [body.readUInt32LE(4), body.readUInt32LE(8), body.readUInt32LE(12)];
    const res = this.store.startExpedition(this.account, group, tanks);
    if (!res.ok) {
      this.sendBulletin('Không thể xuất phát Viễn Chinh lúc này.', '#ffd700', 2);
    }
    this._sendExpeditionState();
  }

  _handleExpeditionRecallRaw(body) {
    if (!body || body.length < 4) return;
    const group = body.readUInt32LE(0);
    this.store.recallExpedition(this.account, group);
    this._sendExpeditionState();
  }

  _handleExpeditionClaimRaw(body) {
    if (!body || body.length < 4) return;
    const group = body.readUInt32LE(0);
    const res = this.store.claimExpedition(this.account, group, false);
    if (!res.ok) {
      this.sendBulletin('Đội Viễn Chinh chưa hoàn thành nhiệm vụ.', '#ffd700', 2);
      this._sendExpeditionState();
      return;
    }
    let goldGain = 0;
    const settleItems = [];
    for (const r of res.rewards || []) {
      if (r.isCurrency) {
        goldGain += r.count;
      } else if (r.inst) {
        this.send('ItemMessage.UpdateItemInstance', { m_contType: r.cont || 2, m_item: r.inst });
        settleItems.push({ m_itemId: r.itemId, m_count: r.count });
      }
    }
    this.sendCurrency();
    this._sendExpeditionState();
    this.send('ItemMessage.NotifySettleAward', {
      m_opType: 2,
      m_info: {
        m_cash: 0,
        m_gift: 0,
        m_golden: goldGain,
        m_glory: 0,
        m_settleItemVec: settleItems.length ? [{ m_nType: 0, m_itemVec: settleItems }] : [],
        m_tankVec: [],
        m_exp: 0,
        m_fizz: 0,
      },
      m_isShow: 1,
      m_nExtInfo: 0,
    });
  }

  // ---- Guild Boss (1833 / 1352 / 1840 / 323 / 324) ----
  _sendGuildBossFeed() {
    const feed = this.store.guildBossFeed || [];
    const chunks = [];
    const cnt = Buffer.alloc(2);
    cnt.writeUInt16LE(feed.length, 0);
    chunks.push(cnt);
    for (const row of feed) {
      chunks.push(packPstr(row.boss || ''), packPstr(row.guild || ''), packU32(row.time || nowSec()));
    }
    this.sendRaw(1840, Buffer.concat(chunks));
  }

  _sendGuildBossAwards() {
    const awards = (this.account.guildAccount && this.account.guildAccount.bossAwards) || [];
    const buf = Buffer.alloc(2 + awards.length * 16);
    buf.writeUInt16LE(awards.length, 0);
    let off = 2;
    for (const a of awards) {
      buf.writeUInt32LE((Number(a.boss) || 0) >>> 0, off); off += 4;
      buf.writeUInt32LE((Number(a.base) || 0) >>> 0, off); off += 4;
      buf.writeUInt32LE((Number(a.rand) || 0) >>> 0, off); off += 4;
      buf.writeUInt32LE((Number(a.time) || 0) >>> 0, off); off += 4;
    }
    this.sendRaw(1352, buf);
  }

  _sendGuildBossState() {
    const mg = this.store.getMemberGuild(this.account.accountOid);
    const guild = mg ? mg.guild : null;
    const bosses = guild ? this.store.refreshGuildBosses(guild) : [];
    const now = nowSec();

    let role = 255;
    if (guild) {
      if (guild.leaderOid === this.account.accountOid) role = 2;
      else if (guild.viceOid === this.account.accountOid) role = 1;
      else role = 0;
    }

    const ga = this.account.guildAccount || {};
    const chunks = [];

    // 1. Flash damage rankings block
    const flashBosses = bosses.filter((b) => (b.rows && b.rows.length > 0) || b.status >= 2);
    const fcBuf = Buffer.alloc(2);
    fcBuf.writeUInt16LE(flashBosses.length, 0);
    chunks.push(fcBuf);
    for (const b of flashBosses) {
      const hdr = Buffer.alloc(12);
      hdr.writeUInt32LE(b.id >>> 0, 0);
      hdr.writeUInt32LE((b.deadTime || 0) >>> 0, 4);
      hdr.writeUInt32LE((b.openAt || 0) >>> 0, 8);
      chunks.push(hdr, packPstr(b.roundId || ''), packPstr(b.lucky || ''));
      const rows = Array.isArray(b.rows) ? b.rows.slice(0, 30) : [];
      const rc = Buffer.alloc(2);
      rc.writeUInt16LE(rows.length, 0);
      chunks.push(rc);
      for (const r of rows) {
        const tail = Buffer.alloc(8);
        tail.writeInt32LE(Math.trunc(Number(r.dmg) || 0) | 0, 0);
        tail.writeUInt32LE((Number(r.closeAt) || b.closeAt || 0) >>> 0, 4);
        chunks.push(packPstr(r.uid || ''), packPstr(r.name || ''), tail);
      }
    }

    // 2. Guild meta block (u32 live=1, u32 now, u8 role, u16 entries, u16 entriesMax, u32 cooldown, pstr guildName, u16 bossCount)
    const meta = Buffer.alloc(17);
    meta.writeUInt32LE(1, 0);
    meta.writeUInt32LE(now >>> 0, 4);
    meta.writeUInt8(role & 0xff, 8);
    meta.writeUInt16LE((Number(ga.bossEntries) || 0) & 0xffff, 9);
    meta.writeUInt16LE((Number(ga.bossEntriesMax) || 5) & 0xffff, 11);
    meta.writeUInt32LE((Number(ga.bossCooldown) || 0) >>> 0, 13);
    chunks.push(meta, packPstr(guild ? guild.name : ''));

    const bc = Buffer.alloc(2);
    bc.writeUInt16LE(bosses.length, 0);
    chunks.push(bc);

    // 3. Boss entries block
    for (const b of bosses) {
      const bHead = Buffer.alloc(10);
      bHead.writeUInt32LE(b.id >>> 0, 0);
      bHead.writeUInt16LE(b.tier & 0xffff, 4);
      bHead.writeUInt32LE((b.map || 40002) >>> 0, 6);
      chunks.push(bHead, packPstr(b.name || ''), packPstr(b.desc || ''));

      const bMid = Buffer.alloc(33);
      bMid.writeUInt32LE((b.maxHp || 300000) >>> 0, 0);
      bMid.writeUInt32LE(Math.max(0, Math.round(b.hp || 0)) >>> 0, 4);
      bMid.writeUInt8(b.status & 0xff, 8);
      bMid.writeUInt32LE((b.closeAt || 0) >>> 0, 9);
      bMid.writeUInt8((b.summons || 0) & 0xff, 13);
      bMid.writeUInt8(this.store.isGuildBossTankOk(this.account, b) ? 1 : 0, 14);
      bMid.writeUInt16LE(((b.needA && b.needA[0]) || 0) & 0xffff, 15);
      bMid.writeUInt16LE(((b.needA && b.needA[1]) || 0) & 0xffff, 17);
      bMid.writeUInt16LE(((b.needB && b.needB[0]) || 0) & 0xffff, 19);
      bMid.writeUInt16LE(((b.needB && b.needB[1]) || 0) & 0xffff, 21);
      bMid.writeUInt32LE((b.base || 990031101) >>> 0, 23);
      bMid.writeUInt32LE((b.rand || 990031102) >>> 0, 27);
      bMid.writeUInt16LE((b.attack || 800) & 0xffff, 31);
      chunks.push(bMid, packPstr(b.avatar || 'gb_boss_01'));
    }

    this.sendRaw(1833, Buffer.concat(chunks));
    this._sendGuildBossAwards();
    this._sendGuildBossFeed();
  }

  _handleGuildBossActionRaw(body) {
    if (!body || body.length < 4) return;
    const bossId = body.readUInt32LE(0);
    const mg = this.store.getMemberGuild(this.account.accountOid);
    if (!mg) {
      this.sendBulletin('Bạn cần gia nhập Quân Đoàn để đánh Boss Guild.', '#ffd700', 2);
      return;
    }
    const guild = mg.guild;
    const bosses = this.store.refreshGuildBosses(guild);
    const boss = bosses.find((b) => Number(b.id) === Number(bossId));
    if (!boss) return;

    if (boss.status === 1 || boss.status === 4) {
      const isOfficer = guild.leaderOid === this.account.accountOid || guild.viceOid === this.account.accountOid;
      if (!isOfficer) {
        this.sendBulletin('Chỉ Hội trưởng hoặc Hội phó mới có thể triệu hồi Boss Guild.', '#ffd700', 2);
        return;
      }
      const res = this.store.summonGuildBoss(guild, bossId);
      if (!res.ok) {
        this.sendBulletin('Hết lượt triệu hồi Boss Guild hôm nay.', '#ffd700', 2);
        this._sendGuildBossState();
        return;
      }
      for (const m of guild.members) {
        const gs = this.manager.getOnlineSession(m.oid);
        if (gs) {
          gs._sendGuildBossState();
          gs.sendBulletin(`${this.account.name} đã triệu hồi ${boss.name}! Mau vào khiêu chiến!`, '#66ff99', 2);
        }
      }
      return;
    }

    if (boss.status === 2) {
      this.manager.startGuildBossBattle(this, guild, boss);
      return;
    }

    this._sendGuildBossState();
  }

  _handleGuildBossClaimRaw(body) {
    if (!body || body.length < 4) return;
    const bossId = body.readUInt32LE(0);
    const res = this.store.claimGuildBossAward(this.account, bossId);
    if (!res.ok) {
      this.sendBulletin('Không có rương thưởng Boss Guild để nhận.', '#ffd700', 2);
      this._sendGuildBossAwards();
      return;
    }
    const settleItems = [];
    for (const g of res.grantedItems || []) {
      if (g.inst) {
        this.send('ItemMessage.UpdateItemInstance', { m_contType: 2, m_item: g.inst });
        settleItems.push({ m_itemId: g.itemId, m_count: g.count });
      }
    }
    this.sendCurrency();
    this._sendGuildBossAwards();
    this.send('ItemMessage.NotifySettleAward', {
      m_opType: 2,
      m_info: {
        m_cash: 0,
        m_gift: res.silverGain || 0,
        m_golden: 0,
        m_glory: res.honorGain || 0,
        m_settleItemVec: settleItems.length ? [{ m_nType: 0, m_itemVec: settleItems }] : [],
        m_tankVec: [],
        m_exp: 0,
        m_fizz: 0,
      },
      m_isShow: 1,
      m_nExtInfo: 0,
    });
  }

  // ---- Master-Apprentice (Sư Đồ: 708..716 -> 1703, 1905..1913) ----
  _buildMPBriefStruct(partnerAcc, identity, amity = 0, charge = 0) {
    return {
      m_nIdentity: Number(identity) || 2,
      m_brief: buildBuddyBrief(partnerAcc, this.manager.getOnlineSession(partnerAcc.accountOid), this.store),
      m_nAmity: Number(amity) || 0,
      m_nCharge: Number(charge) || 0,
    };
  }

  _formatMPQuestList(qList) {
    return (Array.isArray(qList) ? qList : []).map((q) => ({
      m_nQuestId: Number(q.id || 0),
      m_nState: Number(q.state || 2),
      m_nCheckCount: Number(q.count || 0),
    }));
  }

  _sendMPApplyList() {
    const mp = this.account.masterPrentice || { applies: [] };
    const list = [];
    for (const a of mp.applies || []) {
      const fromAcc = this.store.getAccountByUuid(a.fromUuid);
      if (fromAcc) {
        list.push(buildBuddyBrief(fromAcc, this.manager.getOnlineSession(fromAcc.accountOid), this.store));
      }
    }
    this.send('MasterPrenticeMessage.NotifyMPApplyList', { m_applyList: list });
  }

  _sendMasterPrenticeBootstrap() {
    const mp = this.account.masterPrentice || {};
    const briefs = [];
    if (mp.masterUuid) {
      const mAcc = this.store.getAccountByUuid(mp.masterUuid);
      if (mAcc) {
        briefs.push(this._buildMPBriefStruct(mAcc, 1, mp.masterAmity || 0, mp.masterCharge || 0));
      }
    } else {
      for (const p of mp.prentices || []) {
        const pAcc = this.store.getAccountByUuid(p.uuid);
        if (pAcc) {
          briefs.push(this._buildMPBriefStruct(pAcc, 2, p.amity || 0, p.charge || 0));
        }
      }
    }
    this.send('MasterPrenticeMessage.NotifyMasterPrenticeInfo', { m_vecMPBrief: briefs });

    // Send quest lists for every active partner
    for (const [partnerUuid, qList] of Object.entries(mp.quests || {})) {
      this.send('MasterPrenticeMessage.NotifyMPQuestList', {
        m_strUuid: partnerUuid,
        m_vecQuest: this._formatMPQuestList(qList),
      });
    }
    this._sendMPApplyList();
  }

  _handleMPListRaw(body) {
    if (!body || body.length < 12) return;
    const kind = body.readUInt32LE(0); // 12=PLT_MASTERLIST, 13=PLT_PRENTICELIST
    const page = Math.max(1, body.readUInt32LE(4));
    const per = Math.max(1, Math.min(20, body.readUInt32LE(8) || 10));

    const myMp = this.account.masterPrentice || {};
    const myPrenticeUuids = new Set((myMp.prentices || []).map((p) => p.uuid));
    const candidates = [];
    for (const other of this.store.getAllAccounts()) {
      if (other.accountOid === this.account.accountOid) continue;
      if (isBlacklistedBy(this.account, other) || isBlacklistedBy(other, this.account)) continue;
      const omp = other.masterPrentice || {};
      if (kind === 12) {
        if (other.level < 18) continue;
        if ((omp.prentices || []).length >= 5) continue;
        if (myMp.masterUuid && myMp.masterUuid === other.charUuid) continue;
      }
      if (kind === 13) {
        if (other.level >= 18) continue;
        if (omp.masterUuid) continue;
        if (myPrenticeUuids.has(other.charUuid)) continue;
      }
      candidates.push(other);
    }
    // Sort online players first, then highest level
    candidates.sort((a, b) => {
      const ao = this.manager.getOnlineSession(a.accountOid) ? 1 : 0;
      const bo = this.manager.getOnlineSession(b.accountOid) ? 1 : 0;
      return bo - ao || b.level - a.level;
    });
    const slice = candidates.slice((page - 1) * per, page * per);
    const playerList = slice.map((a) => buildCharBrief(this.store, a, 1).charData);

    this.send('RoomMessage.NotifyPlayerList', {
      m_listType: kind & 0xff,
      m_pageNumber: page & 0xff,
      m_playerList: playerList,
    });
  }

  _handleMPApplyRaw(body) {
    if (!body || body.length < 6) return;
    const { str: targetUuid, next } = readPstr(body, 0);
    const applyType = next + 4 <= body.length ? body.readUInt32LE(next) : 1;
    const targetAcc = this.store.getAccountByUuid(targetUuid);
    if (!targetAcc) {
      this.sendBulletin('Không tìm thấy người chơi này.', '#ffd700', 2);
      return;
    }
    if (isBlacklistedBy(targetAcc, this.account)) {
      this.sendBulletin('Người chơi này đã chặn yêu cầu từ bạn.', '#ff7b7b', 2);
      return;
    }
    if (isBlacklistedBy(this.account, targetAcc)) {
      this.sendBulletin('Người chơi này đang nằm trong sổ đen của bạn.', '#ffd700', 2);
      return;
    }
    const res = this.store.applyMasterPrentice(this.account, targetAcc, applyType);
    if (!res.ok) {
      const errMap = {
        BLACKLISTED: 'Không thể gửi yêu cầu Sư Đồ vì có trong danh sách chặn.',
        LEVEL_MISMATCH: 'Cấp độ chưa đáp ứng yêu cầu Sư Đồ (Sư Phụ ≥ Lv.18, Đồ Đệ < Lv.18).',
        MASTER_LEVEL_LOW: 'Sư Phụ phải đạt từ Lv.18 trở lên.',
        PRENTICE_LEVEL_HIGH: 'Đồ Đệ phải dưới Lv.18.',
        ALREADY_HAS_MASTER: 'Đồ Đệ đã có Sư Phụ rồi.',
        PRENTICE_LIMIT: 'Sư Phụ đã đủ 5 Đồ Đệ.',
        ALREADY_RELATED: 'Hai bạn đã có quan hệ Sư Đồ rồi.',
      };
      this.sendBulletin(errMap[res.reason] || 'Không thể gửi yêu cầu Sư Đồ.', '#ffd700', 2);
      return;
    }
    this.sendBulletin(`Đã gửi yêu cầu Sư Đồ tới ${targetAcc.name}.`, '#66ff99', 1);
    const targetSess = this.manager.getOnlineSession(targetAcc.accountOid);
    if (targetSess) {
      targetSess.send('MasterPrenticeMessage.NotifyReceiveMPApply', {
        m_Buddy: buildBuddyBrief(this.account, this, this.store),
        m_nApplyType: res.applyType,
      });
      targetSess._sendMPApplyList();
    }
  }

  _handleMPApproveRaw(body) {
    if (!body || body.length < 2) return;
    const { str: applicantUuid } = readPstr(body, 0);
    const applicantAcc = this.store.getAccountByUuid(applicantUuid);
    if (!applicantAcc) return;
    const res = this.store.approveMasterPrentice(this.account, applicantAcc);
    if (!res.ok) {
      const errMap = {
        NO_APPLY: 'Yêu cầu Sư Đồ không tồn tại hoặc đã hết hạn.',
        BLACKLISTED: 'Không thể kết nối Sư Đồ vì có trong danh sách chặn.',
        PRENTICE_LIMIT: 'Sư Phụ đã đạt tối đa 5 Đồ Đệ.',
        ALREADY_HAS_MASTER: 'Người này đã có Sư Phụ rồi.',
        LEVEL_MISMATCH: 'Cấp độ không còn phù hợp điều kiện Sư Đồ.',
      };
      this.sendBulletin(errMap[res.reason] || 'Không thể thiết lập quan hệ Sư Đồ.', '#ffd700', 2);
      this._sendMPApplyList();
      return;
    }
    const { masterAcc, prenticeAcc, mQuests, pQuests } = res;
    const mSess = this.manager.getOnlineSession(masterAcc.accountOid);
    const pSess = this.manager.getOnlineSession(prenticeAcc.accountOid);

    if (mSess) {
      const pEntry = masterAcc.masterPrentice.prentices.find((p) => p.uuid === prenticeAcc.charUuid);
      mSess.send('MasterPrenticeMessage.NotifyMPRelationCreated', {
        m_mpBrief: mSess._buildMPBriefStruct(prenticeAcc, 2, (pEntry && pEntry.amity) || 100, 0),
      });
      mSess.send('MasterPrenticeMessage.NotifyMPQuestList', {
        m_strUuid: prenticeAcc.charUuid,
        m_vecQuest: mSess._formatMPQuestList(mQuests),
      });
      mSess._sendMPApplyList();
    }
    if (pSess) {
      pSess.send('MasterPrenticeMessage.NotifyMPRelationCreated', {
        m_mpBrief: pSess._buildMPBriefStruct(masterAcc, 1, prenticeAcc.masterPrentice.masterAmity || 100, 0),
      });
      pSess.send('MasterPrenticeMessage.NotifyMPQuestList', {
        m_strUuid: masterAcc.charUuid,
        m_vecQuest: pSess._formatMPQuestList(pQuests),
      });
      pSess._sendMPApplyList();
    }
  }

  _handleMPRejectRaw(body) {
    if (!body || body.length < 2) return;
    const { str: applicantUuid } = readPstr(body, 0);
    this.store.rejectMasterPrentice(this.account, applicantUuid);
    this._sendMPApplyList();
  }

  _handleMPDeleteRelationRaw(body) {
    // master_model.gd:371 delete_relation(uuid): u32 CSOT_TRAINEE(1) + pstr(uuid)
    if (!body || body.length < 6) return;
    const relType = body.readUInt32LE(0);
    if (relType !== 1) return;
    const { str: targetUuid } = readPstr(body, 4);
    if (!targetUuid) return;
    this._handleMPDeleteRelation(targetUuid);
  }

  _handleMPDeleteRelation(targetUuid) {
    if (!targetUuid) return;
    const res = this.store.deleteMasterPrentice(this.account, targetUuid);
    if (!res.ok) {
      this.sendBulletin('Không tìm thấy quan hệ Sư Đồ để hủy.', '#ffd700', 2);
      return;
    }
    this.send('MasterPrenticeMessage.NotifyRemoveSocialRelation', {
      m_nType: 1,
      m_tgtUuid: targetUuid,
    });
    this.sendBulletin('Đã hủy quan hệ Sư Đồ.', '#ffd700', 1);
    if (res.other) {
      const oSess = this.manager.getOnlineSession(res.other.accountOid);
      if (oSess) {
        oSess.send('MasterPrenticeMessage.NotifyRemoveSocialRelation', {
          m_nType: 1,
          m_tgtUuid: this.account.charUuid,
        });
        oSess.sendBulletin(`${this.account.name} đã hủy quan hệ Sư Đồ với bạn.`, '#ffd700', 2);
      }
    }
  }

  _handleMPClaimQuestRaw(body) {
    if (!body || body.length < 6) return;
    const { str: partnerUuid, next } = readPstr(body, 0);
    if (next + 4 > body.length) return;
    const condId = body.readUInt32LE(next);
    const res = this.store.claimMasterPrenticeQuest(this.account, partnerUuid, condId);
    if (!res.ok) {
      this.sendBulletin('Nhiệm vụ Sư Đồ chưa thể nhận thưởng.', '#ffd700', 2);
      return;
    }

    this.send('MasterPrenticeMessage.NotifyMPQuestInfo', {
      m_strUuid: partnerUuid,
      m_nQuestInfo: {
        m_nQuestId: res.quest.id,
        m_nState: res.quest.state,
        m_nCheckCount: res.quest.count,
      },
    });
    const partnerAcc = this.store.getAccountByUuid(partnerUuid);
    if (partnerAcc) {
      this.send('MasterPrenticeMessage.NotifyUpdateMasterPrenticeInfo', {
        m_mpBrief: this._buildMPBriefStruct(partnerAcc, res.isStudent ? 1 : 2, res.amity, 0),
      });
      const partnerSess = this.manager.getOnlineSession(partnerAcc.accountOid);
      if (partnerSess) {
        partnerSess.send('MasterPrenticeMessage.NotifyUpdateMasterPrenticeInfo', {
          m_mpBrief: partnerSess._buildMPBriefStruct(this.account, res.isStudent ? 2 : 1, res.amity, 0),
        });
      }
    }

    const settleItems = [];
    for (const g of res.grantedItems || []) {
      if (g.inst) {
        this.send('ItemMessage.UpdateItemInstance', { m_contType: g.cont || 2, m_item: g.inst });
        settleItems.push({ m_itemId: g.itemId, m_count: g.count });
      }
    }
    this.sendCurrency();
    this._sendThew();
    this.send('ItemMessage.NotifySettleAward', {
      m_opType: 2,
      m_info: {
        m_cash: 0,
        m_gift: (res.award && res.award.silver) || 0,
        m_golden: 0,
        m_glory: 0,
        m_settleItemVec: settleItems.length ? [{ m_nType: 0, m_itemVec: settleItems }] : [],
        m_tankVec: [],
        m_exp: (res.award && res.award.exp) || 0,
        m_fizz: 0,
      },
      m_isShow: 1,
      m_nExtInfo: 0,
    });
  }
}

module.exports = {
  RoomManager,
  GateSession,
  GameRoom,
  handleLoginWs,
  buildCharBasic,
  buildCharBrief,
  buildBotBrief,
  buildBuddyBrief,
  buildGuildInfoStruct,
  buildTeamInfoStruct,
  buildMemberInfoStruct,
  msToU64Words,
};
