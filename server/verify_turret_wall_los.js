'use strict';

const assert = require('assert');
const gameData = require('./game_data');
const { BattleSession } = require('./battle_engine');
const botAi = require('./bot_ai');
const skillEngine = require('./skill_engine');

function createTestBattle(mapId, mode = 'escort') {
  const b = new BattleSession({
    sceneId: 9900 + mapId,
    mapId,
    config: { modeOverride: mode, botMode: 'off', loadGraceMs: 0 },
    gameData,
    players: [
      {
        accountOid: 50001,
        name: 'TestBlue',
        camp: 1,
        tankId: 10000019,
        tankLevel: 5,
        isBot: false,
      },
    ],
  });
  if (b.timer) { clearInterval(b.timer); b.timer = null; }
  if (b.loadGraceTimer) { clearTimeout(b.loadGraceTimer); b.loadGraceTimer = null; }
  if (b.emptyGraceTimer) { clearTimeout(b.emptyGraceTimer); b.emptyGraceTimer = null; }
  b.started = true;
  b.roundTransitioning = false;
  return b;
}

function emptyFrame() {
  return {
    moveVec: [],
    fireVec: [],
    skillVec: [],
    hpVec: [],
    mpVec: [],
    shieldVec: [],
    deadVec: [],
    delVec: [],
    overVec: [],
    blowUpVec: [],
    hpChgVec: [],
  };
}

let passed = 0;

// 1. Map 70 (Cuộc Chiến Tử Thần [Hộ Tống]) — exact user screenshot scenario
{
  const b = createTestBattle(70, 'escort');
  const player = Array.from(b.tanks.values())[0];
  player.hp = 3000;
  player.maxHp = 3000;
  player.dead = false;
  player.stealthed = false;
  player.disappeared = false;

  const tower8 = Array.from(b.staticNpcs.values()).find((n) => n.instanceId === 8);
  const tower9 = Array.from(b.staticNpcs.values()).find((n) => n.instanceId === 9);
  const tower92 = Array.from(b.staticNpcs.values()).find((n) => n.instanceId === 92);
  assert(tower8 && tower9 && tower92, 'Map 70 towers 8, 9, 92 must exist');

  // 1a. Player directly across the solid vertical wall from Tower 8 (636,756 -> 816,756)
  player.x = 816;
  player.y = 756;
  assert.strictEqual(b.hasWallBetween(tower8.x, tower8.y, player.x, player.y), true, 'Wall must exist between Tower 8 and (816,756)');
  const now0 = Date.now();
  for (let i = 0; i < 10; i++) {
    const f = emptyFrame();
    tower8.nextFireAt = 0;
    botAi.tickTowers(b, now0 + i * 50, f);
    assert.strictEqual(tower8.aimTargetId, 0, 'Tower 8 must NOT lock on through vertical wall');
    assert.strictEqual(f.fireVec.filter((x) => x.m_objId === tower8.id).length, 0, 'Tower 8 must NOT fire through vertical wall');
  }
  assert.strictEqual(player.hp, 3000, 'Player behind vertical wall must take 0 damage from Tower 8');

  // 1b. Player across solid wall from Tower 92 (900,540 -> 1080,540)
  player.x = 1080;
  player.y = 540;
  assert.strictEqual(b.hasWallBetween(tower92.x, tower92.y, player.x, player.y), true, 'Wall must exist between Tower 92 and (1080,540)');
  for (let i = 0; i < 10; i++) {
    const f = emptyFrame();
    tower92.nextFireAt = 0;
    botAi.tickTowers(b, now0 + i * 50, f);
    assert.strictEqual(tower92.aimTargetId, 0, 'Tower 92 must NOT lock on through solid wall');
    assert.strictEqual(f.fireVec.filter((x) => x.m_objId === tower92.id).length, 0, 'Tower 92 must NOT fire through solid wall');
  }

  // 1c. Player in CLEAR LOS of Tower 9 (180,756 -> 360,900) — must lock on & fire with throughWalls=false
  player.x = 360;
  player.y = 900;
  assert.strictEqual(b.hasWallBetween(tower9.x, tower9.y, player.x, player.y), false, 'Open lane between Tower 9 and (360,900)');
  const nowClear = Date.now();
  tower9.nextFireAt = 0;
  const fClear = emptyFrame();
  botAi.tickTowers(b, nowClear, fClear);
  assert.strictEqual(tower9.aimTargetId, player.id, 'Tower 9 must lock onto clear-LOS player');
  const shot9 = fClear.fireVec.find((x) => x.m_objId === tower9.id);
  assert(shot9, 'Tower 9 must fire at clear-LOS player');
  const bullet9 = b.bullets.get(shot9.m_bullteId);
  assert(bullet9 && bullet9.throughWalls === false, 'Tower 9 bullet must have throughWalls === false');

  // Advance bullet until it hits player in clear LOS
  let hitClear = false;
  for (let step = 1; step <= 25; step++) {
    const f = emptyFrame();
    skillEngine.tickBullets(b, nowClear + step * 50, 0.05, f);
    if (player.hp < 3000) {
      hitClear = true;
      break;
    }
  }
  assert(hitClear, 'Tower 9 bullet must deal damage to clear-LOS player');
  console.log('PASS 1: Map 70 wall-blocked towers never lock/fire, clear-LOS tower fires & hits normally');
  passed++;
}

// 2. Mid-flight wall duck test (both Map 70 tpl=300 and Map 12 tpl=301 homing missiles!)
for (const cfg of [
  { mapId: 70, mode: 'escort', towerInst: 8, openPos: [540, 880], wallDuckPos: [816, 756], label: 'Map 70 tpl=300' },
  { mapId: 12, mode: 'base', towerTpl: 407, label: 'Map 12 tpl=301' },
]) {
  const b = createTestBattle(cfg.mapId, cfg.mode);
  const player = Array.from(b.tanks.values())[0];
  player.hp = 3000;
  player.maxHp = 3000;

  let tower;
  let openX, openY, duckX, duckY;
  if (cfg.towerInst) {
    tower = Array.from(b.staticNpcs.values()).find((n) => n.instanceId === cfg.towerInst);
    [openX, openY] = cfg.openPos;
    [duckX, duckY] = cfg.wallDuckPos;
  } else {
    tower = Array.from(b.staticNpcs.values()).find((n) => n.isTower && n.camp === 2 && n.propId === 301);
    assert(tower, 'Map 12 must have a Camp 2 tpl=301 tower');
    // Find a valid open point <= 320px and a wall-blocked point <= 420px from this tower
    for (let ang = 0; ang < 360; ang += 15) {
      const rad = (ang * Math.PI) / 180;
      const px = Math.round(tower.x + Math.cos(rad) * 280);
      const py = Math.round(tower.y + Math.sin(rad) * 280);
      if (px < 60 || py < 60 || px > b.map.width - 60 || py > b.map.height - 60) continue;
      if (b.isBulletBlocked(px, py)) continue;
      const blocked = b.hasWallBetween(tower.x, tower.y, px, py);
      if (!blocked && openX === undefined) { openX = px; openY = py; }
      if (blocked && duckX === undefined) { duckX = px; duckY = py; }
    }
    if (duckX === undefined) {
      // Search slightly wider radius up to 440px for a point behind a wall
      for (let dist = 160; dist <= 440 && duckX === undefined; dist += 40) {
        for (let ang = 0; ang < 360; ang += 10) {
          const rad = (ang * Math.PI) / 180;
          const px = Math.round(tower.x + Math.cos(rad) * dist);
          const py = Math.round(tower.y + Math.sin(rad) * dist);
          if (px < 60 || py < 60 || px > b.map.width - 60 || py > b.map.height - 60) continue;
          if (b.isBulletBlocked(px, py)) continue;
          if (b.hasWallBetween(tower.x, tower.y, px, py)) { duckX = px; duckY = py; break; }
        }
      }
    }
  }
  assert(tower && openX !== undefined && duckX !== undefined, `${cfg.label}: must find open and wall-blocked spots`);

  // Verify direct behind-wall lock is refused
  player.x = duckX;
  player.y = duckY;
  const t0 = Date.now();
  const fBlocked = emptyFrame();
  botAi.tickTowers(b, t0, fBlocked);
  assert.strictEqual(tower.aimTargetId, 0, `${cfg.label}: tower must NOT lock onto behind-wall player`);
  assert.strictEqual(fBlocked.fireVec.filter((x) => x.m_objId === tower.id).length, 0, `${cfg.label}: tower must NOT fire through wall`);

  // Now put player in open LOS so tower fires, then player ducks behind wall mid-flight!
  player.x = openX;
  player.y = openY;
  tower.nextFireAt = 0;
  const tFire = Date.now();
  const fFire = emptyFrame();
  botAi.tickTowers(b, tFire, fFire);
  const shot = fFire.fireVec.find((x) => x.m_objId === tower.id);
  assert(shot, `${cfg.label}: tower must fire in open LOS`);
  const bullet = b.bullets.get(shot.m_bullteId);
  assert(bullet && bullet.throughWalls === false, `${cfg.label}: bullet must NEVER have throughWalls=true`);

  let orbitUpdates = 0;
  const origBroadcast = b.broadcast.bind(b);
  b.broadcast = (msg, payload, pred) => {
    if (msg === 'TankMessage.UpdateBulletOrbit' && payload.m_bullteId === shot.m_bullteId) orbitUpdates++;
    return origBroadcast(msg, payload, pred);
  };

  // Duck behind solid wall immediately after 1 tick of flight!
  skillEngine.tickBullets(b, tFire + 50, 0.05, emptyFrame());
  player.x = duckX;
  player.y = duckY;
  // Also confirm tower immediately drops lock when player ducks behind wall!
  botAi.tickTowers(b, tFire + 100, emptyFrame());
  assert.strictEqual(tower.aimTargetId, 0, `${cfg.label}: tower must drop lock when player ducks behind wall`);

  let blownUp = false;
  for (let s = 2; s <= 40; s++) {
    const f = emptyFrame();
    skillEngine.tickBullets(b, tFire + s * 50, 0.05, f);
    if (f.blowUpVec.includes(shot.m_bullteId) || f.overVec.includes(shot.m_bullteId)) {
      blownUp = true;
      break;
    }
  }
  assert(blownUp, `${cfg.label}: mid-flight bullet must terminate on wall`);
  assert(orbitUpdates >= 1, `${cfg.label}: mid-flight wall duck must broadcast 1562 UpdateBulletOrbit to clamp client visual`);
  assert.strictEqual(player.hp, 3000, `${cfg.label}: player who ducked behind wall must take 0 damage`);
  console.log(`PASS 2 (${cfg.label}): mid-flight wall duck breaks homing, clamps 1562 orbit to wall, deals 0 damage`);
  passed++;
}

// 3. Stationary summoned turret / PVE turret in tickAiNpcs must NOT target or fire through solid walls
{
  const b = createTestBattle(70, 'escort');
  const enemyA = Array.from(b.tanks.values())[0];
  enemyA.x = 816;
  enemyA.y = 756; // Behind solid wall from (636, 756)
  enemyA.hp = 3000;
  enemyA.maxHp = 3000;

  const turretId = (5 << 26) | 9991;
  const turret = {
    id: turretId,
    templateId: 1601,
    camp: 2,
    ownerId: 0,
    isAiNpc: true,
    isSummon: true,
    x: 636,
    y: 756,
    hp: 1000,
    maxHp: 1000,
    attack: 120,
    speed: 0,
    fireRange: 480,
    fireIntervalMs: 900,
    nextFireAt: 0,
    dead: false,
    buffs: new Map(),
  };
  b.aiNpcs.set(turretId, turret);

  const now = Date.now();
  const f1 = emptyFrame();
  botAi.tickAiNpcs(b, now, f1);
  assert.strictEqual(f1.fireVec.length, 0, 'Stationary turret must NOT fire through wall at Enemy A');

  // Move Enemy A into clear LOS (540, 880) — stationary turret MUST now fire!
  enemyA.x = 540;
  enemyA.y = 880;
  const f2 = emptyFrame();
  botAi.tickAiNpcs(b, now + 1000, f2);
  assert.strictEqual(f2.fireVec.length, 1, 'Stationary turret must fire at clear-LOS Enemy A');
  console.log('PASS 3: Stationary summoned/PVE turrets ignore wall-blocked targets and fire at clear-LOS targets');
  passed++;
}

// 4. All 27 tower maps (150 towers) sanity check: every tower has clear center & >=3 open firing rays
{
  const allMaps = gameData.getAllMaps();
  let towerCount = 0;
  for (const meta of allMaps) {
    const m = gameData.getMapLayout(meta.id);
    if (!m || !m.staticNpcs) continue;
    for (const n of m.staticNpcs) {
      const tpl = gameData.getNpcTemplate(n.templateId);
      const isTower = Boolean(n.isTower || (tpl && tpl.isTower) || n.npcType === 4 || (tpl && tpl.type === 4));
      if (!isTower) continue;
      towerCount++;
      assert.strictEqual(m.isBulletBlocked(n.x, n.y), false, `Map ${meta.id} tower ${n.instanceId} center must not be inside wall`);
      let clearRays = 0;
      for (let k = 0; k < 16; k++) {
        const ang = (k / 16) * Math.PI * 2;
        let hit = false;
        for (let d = 12; d <= 200; d += 8) {
          if (m.isBulletBlocked(n.x + Math.cos(ang) * d, n.y + Math.sin(ang) * d)) { hit = true; break; }
        }
        if (!hit) clearRays++;
      }
      assert(clearRays >= 3, `Map ${meta.id} tower ${n.instanceId} has only ${clearRays} clear rays`);
    }
  }
  assert(towerCount >= 140, `Expected >= 140 towers across maps, found ${towerCount}`);
  console.log(`PASS 4: All ${towerCount} towers across all tower maps have open center & >=3 clear firing corridors`);
  passed++;
}

console.log(`\nALL ${passed}/${passed} TURRET WALL-LOS TESTS PASSED!`);
