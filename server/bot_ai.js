'use strict';

const skillEngine = require('./skill_engine');

// Reusable A* visited stamp buffer (eliminates per-call Set allocations)
let _astarVisited = new Int32Array(16384);
let _astarStamp = 0;

function _ensureAstarVisited(size) {
  if (_astarVisited.length < size) {
    _astarVisited = new Int32Array(Math.max(size, _astarVisited.length * 2));
    _astarStamp = 0;
  }
  _astarStamp += 1;
  if (_astarStamp >= 0x7fffffff) {
    _astarVisited.fill(0);
    _astarStamp = 1;
  }
  return _astarStamp;
}

// Exact 8-direction 24px step table matching client_godot/battle/battle_state.gd:77
const STEPS = [
  [-24, -24], // 0: NW
  [0, -24],   // 1: N
  [24, -24],  // 2: NE
  [24, 0],    // 3: E
  [24, 24],   // 4: SE
  [0, 24],    // 5: S
  [-24, 24],  // 6: SW
  [-24, 0],   // 7: W
  [0, 0],     // 8: Idle
];
const STEP_CELL_OFFSETS = [
  [-2, -2], [0, -2], [2, -2], [2, 0], [2, 2], [0, 2], [-2, 2], [-2, 0],
];

const DIFFICULTY_PRESETS = {
  passive: { move: false, fire: false, useSkills: false, aimJitter: 40, fireDelayMult: 2.0, skillChance: 0 },
  easy: { move: true, fire: true, useSkills: false, aimJitter: 48, fireDelayMult: 1.7, skillChance: 0.05 },
  normal: { move: true, fire: true, useSkills: true, aimJitter: 24, fireDelayMult: 1.15, skillChance: 0.24 },
  hard: { move: true, fire: true, useSkills: true, aimJitter: 8, fireDelayMult: 0.9, skillChance: 0.48 },
};

function getPreset(difficulty) {
  return DIFFICULTY_PRESETS[difficulty] || DIFFICULTY_PRESETS.normal;
}

/**
 * Determine whether observer can see target (respects LOS, bushes, stealth, disappear, camp radar).
 */
function canSeeTarget(battle, observer, target, now) {
  if (!target || target.dead || target.disappeared) return false;
  if (target.id === observer.id) return false;

  const isFfa = battle.mode === 'happy';
  if (!isFfa && observer.camp !== 0 && target.camp === observer.camp) return false;

  const dx = target.x - observer.x;
  const dy = target.y - observer.y;
  const distSq = dx * dx + dy * dy;
  const los = battle.map.losRange || 1000;
  if (distSq > los * los) return false;

  // Exposed if damaged an ally recently (5s) or observer/ally has radar or shares target's bush
  const recentlyHurt = target.lastAggroAt && now - target.lastAggroAt < 5000;
  const targetBush = battle.getBushId(target.x, target.y);
  let campRadar = Boolean(observer.hasRadar);
  let allyInTargetBush = targetBush !== 0 && battle.getBushId(observer.x, observer.y) === targetBush;
  if ((!campRadar || (targetBush !== 0 && !allyInTargetBush)) && (target.stealthed || targetBush !== 0) && observer.camp > 0) {
    for (const mate of battle.tanks.values()) {
      if (mate.dead || mate.camp !== observer.camp) continue;
      if (!campRadar && mate.hasRadar && (mate.x - target.x) ** 2 + (mate.y - target.y) ** 2 <= 600 * 600) {
        campRadar = true;
      }
      if (targetBush !== 0 && !allyInTargetBush && battle.getBushId(mate.x, mate.y) === targetBush) {
        allyInTargetBush = true;
      }
      if (campRadar && (targetBush === 0 || allyInTargetBush)) break;
    }
  }
  if (target.stealthed && !campRadar && !recentlyHurt) {
    return false;
  }

  // Authentic bush stealth check: hiding inside a bush drops targeting unless recently aggro'd,
  // revealed by camp Radar, or observer/teammate is inside the same bush / point-blank (72px)
  if (targetBush !== 0 && !recentlyHurt && !campRadar && !allyInTargetBush && distSq > 72 * 72) {
    return false;
  }

  return true;
}

function vectorToDir(dx, dy) {
  if (Math.abs(dx) < 1 && Math.abs(dy) < 1) return -1;
  const deg = (Math.atan2(dx, -dy) * 180) / Math.PI;
  const norm = ((deg % 360) + 360) % 360;
  return (Math.floor((norm + 22.5) / 45) + 1) % 8;
}

/**
 * Lightweight bounded A* pathfinder on the 24px map grid.
 */
function findNextStepDirection(battle, startX, startY, goalX, goalY, maxExpansions = 180, actorId = 0) {
  if (!Number.isFinite(startX) || !Number.isFinite(startY) || !Number.isFinite(goalX) || !Number.isFinite(goalY)) {
    return -1;
  }
  const gs = 24;
  const cols = Math.floor(battle.map.width / gs);
  const rows = Math.floor(battle.map.height / gs);
  if (cols <= 2 || rows <= 2) return -1;

  const sc = Math.max(1, Math.min(cols - 2, Math.floor(startX / gs)));
  const sr = Math.max(1, Math.min(rows - 2, Math.floor(startY / gs)));
  const gc = Math.max(1, Math.min(cols - 2, Math.floor(goalX / gs)));
  const gr = Math.max(1, Math.min(rows - 2, Math.floor(goalY / gs)));

  if (sc === gc && sr === gr) return -1;

  const directDir = vectorToDir(goalX - startX, goalY - startY);
  if (directDir >= 0) {
    const nx = startX + STEPS[directDir][0];
    const ny = startY + STEPS[directDir][1];
    const nx2 = nx + STEPS[directDir][0];
    const ny2 = ny + STEPS[directDir][1];
    if (battle.canTankStand(nx, ny, startX, startY, actorId) && battle.canTankStand(nx2, ny2, nx, ny, actorId)) {
      return directDir;
    }
  }

  const stepCells = 2;
  const stamp = _ensureAstarVisited(rows * cols);
  const visited = _astarVisited;
  const startKey = sr * cols + sc;
  const startH = Math.abs(gc - sc) + Math.abs(gr - sr);
  const open = [{ c: sc, r: sr, g: 0, f: startH, firstDir: -1 }];
  visited[startKey] = stamp;
  let bestNode = open[0];
  let bestH = startH;

  let expanded = 0;
  while (open.length > 0 && expanded < maxExpansions) {
    let bestIdx = 0;
    let bestF = open[0].f;
    for (let i = 1, olen = open.length; i < olen; i++) {
      if (open[i].f < bestF) {
        bestF = open[i].f;
        bestIdx = i;
      }
    }
    const cur = open[bestIdx];
    const lastIdx = open.length - 1;
    if (bestIdx !== lastIdx) open[bestIdx] = open[lastIdx];
    open.pop();
    expanded++;

    const hCur = Math.abs(gc - cur.c) + Math.abs(gr - cur.r);
    if (hCur < bestH && cur.firstDir >= 0) {
      bestH = hCur;
      bestNode = cur;
    }
    if (hCur <= stepCells) {
      return cur.firstDir >= 0 ? cur.firstDir : directDir;
    }

    const curWx = cur.c * gs + 12;
    const curWy = cur.r * gs + 12;
    for (let d = 0; d < 8; d++) {
      const nc = cur.c + STEP_CELL_OFFSETS[d][0];
      const nr = cur.r + STEP_CELL_OFFSETS[d][1];
      if (nc < 2 || nr < 2 || nc >= cols - 2 || nr >= rows - 2) continue;
      const key = nr * cols + nc;
      if (visited[key] === stamp) continue;

      const wx = nc * gs + 12;
      const wy = nr * gs + 12;
      if (cur.firstDir < 0) {
        if (!battle.canTankStand(wx, wy, curWx, curWy, actorId)) continue;
      } else if (typeof battle.canTankStandStatic === 'function') {
        if (!battle.canTankStandStatic(wx, wy)) continue;
      } else if (!battle.canTankStand(wx, wy, NaN, NaN, 0)) {
        continue;
      }

      visited[key] = stamp;
      const cost = (d & 1) === 0 ? 2.828 : 2;
      const ng = cur.g + cost;
      const adx = Math.abs(gc - nc);
      const ady = Math.abs(gr - nr);
      const nh = adx > ady ? adx + 0.414 * ady : ady + 0.414 * adx;
      open.push({
        c: nc,
        r: nr,
        g: ng,
        f: ng + nh * 1.15,
        firstDir: cur.firstDir >= 0 ? cur.firstDir : d,
      });
    }
  }

  return bestNode && bestNode.firstDir >= 0 ? bestNode.firstDir : -1;
}

function chooseFallbackDir(battle, actor, preferredDir) {
  const base = preferredDir >= 0 && preferredDir < 8 ? preferredDir : (actor.dir || 3);
  const order = [
    base,
    (base + 1) % 8,
    (base + 7) % 8,
    (base + 2) % 8,
    (base + 6) % 8,
    (base + 3) % 8,
    (base + 5) % 8,
    (base + 4) % 8,
  ];
  const actorId = actor.isTank ? actor.id : 0;
  for (const d of order) {
    const nx = actor.x + STEPS[d][0];
    const ny = actor.y + STEPS[d][1];
    if (battle.canTankStand(nx, ny, actor.x, actor.y, actorId)) {
      return d;
    }
  }
  return -1;
}

/**
 * Find nearby helpful SceneItem pickup (HP/shield/power/energy orb/happy card).
 */
function findHelpfulPickup(battle, bot) {
  if (!battle.sceneItems || battle.sceneItems.size === 0) return null;
  const lowHp = bot.hp < bot.maxHp * 0.65;
  let best = null;
  let bestDist = lowHp ? 420 : 220;

  for (const item of battle.sceneItems.values()) {
    if (item.isZoneMarker) continue;
    if (item.templateId === 412 && bot.hp >= bot.maxHp * 0.92) continue;
    const d = Math.hypot(item.x - bot.x, item.y - bot.y);
    if (d < bestDist) {
      bestDist = d;
      best = item;
    }
  }
  return best;
}

/**
 * Phase 6: Check if routing via a Map Portal (tag 13) saves > 350px to objective/target.
 */
function findUsefulPortal(battle, bot, goalX, goalY) {
  if (!battle.portals || battle.portals.size === 0) return null;
  const directDist = Math.hypot(goalX - bot.x, goalY - bot.y);
  if (directDist < 480) return null;

  let bestPortal = null;
  let bestSavings = 350;
  for (const p of battle.portals.values()) {
    if (p.state !== 1 || !Array.isArray(p.destIndices) || p.destIndices.length === 0) continue;
    if (bot.portalExitId === p.index) continue;
    const dest = battle.portals.get(p.destIndices[0]);
    if (!dest) continue;
    const viaDist = Math.hypot(p.x - bot.x, p.y - bot.y) + Math.hypot(goalX - dest.x, goalY - dest.y);
    const savings = directDist - viaDist;
    if (savings > bestSavings) {
      bestSavings = savings;
      bestPortal = p;
    }
  }
  return bestPortal;
}

/**
 * Phase 6: Rate-limited (>=12s) Bot Tactical Pings (1594 TankMessage.NotifySignalInfo).
 * 1 = Attack Objective/Boss, 2 = Retreat Low HP, 3 = Request Assist.
 */
function maybeEmitBotTacticalPing(battle, bot, combatTarget, now) {
  if (!bot.ai) return false;
  if (now < (bot.ai.nextPingAt || 0)) return false;

  let sigType = 0;
  let px = bot.x;
  let py = bot.y;

  if (bot.hp < bot.maxHp * 0.28) {
    sigType = 2; // Retreat!
  } else if (
    combatTarget &&
    (combatTarget.isBoss || combatTarget.isBase || combatTarget.isTower || combatTarget.isWorldBossMain || combatTarget.isGuildBoss)
  ) {
    sigType = 1; // Focus objective / Boss!
    px = combatTarget.x;
    py = combatTarget.y;
  } else if (combatTarget && bot.hp < bot.maxHp * 0.55 && Math.hypot(combatTarget.x - bot.x, combatTarget.y - bot.y) <= 440) {
    sigType = 3; // Need assist!
  }

  if (sigType <= 0) return false;
  bot.ai.nextPingAt = now + 12000 + Math.floor(Math.random() * 6000);
  battle.broadcast(
    'TankMessage.NotifySignalInfo',
    {
      m_objectId: bot.id,
      m_iDestX: Math.round(px),
      m_iDestY: Math.round(py),
      m_iSignalType: sigType,
    },
    (h) => h.isObserver || h.camp === bot.camp
  );
  return true;
}

/**
 * Phase 6: Tactical Commander / Guild Q-Skill AI (Slot 4: Cleanse, Heal, Shield, Invuln, Blink, Execute).
 */
function tryBotCommanderQSkill(battle, bot, combatTarget, dist, now, frame) {
  if (!bot.skills || !bot.skills[4]) return false;
  const readyAt = (bot.cooldowns && bot.cooldowns[4]) || 0;
  if (now < readyAt) return false;

  const qSid = Number(bot.skills[4]);
  const qInfo =
    battle.gameData && typeof battle.gameData.getCommanderSkill === 'function'
      ? battle.gameData.getCommanderSkill(qSid)
      : null;
  const qEffect = (qInfo && qInfo.qEffect) || (qSid === 510701 ? 'cleanse' : qSid === 510201 ? 'shield' : qSid === 511001 ? 'blink' : 'heal_haste');

  // Cleanse triggers even while stunned / reversed / silenced!
  if (qEffect === 'cleanse') {
    if (bot.stunned || bot.reversed || bot.silenced || bot.rooted) {
      return battle.executeSkill(bot, { m_soltNo: 4, m_destX: bot.x, m_destY: bot.y, m_targetId: bot.id }, frame);
    }
    return false;
  }

  if (bot.stunned || bot.silenced) return false;

  let shouldCast = false;
  let destX = combatTarget ? combatTarget.x : bot.spawnX;
  let destY = combatTarget ? combatTarget.y : bot.spawnY;

  if (qEffect === 'heal_haste') {
    shouldCast = bot.hp < bot.maxHp * 0.5;
  } else if (qEffect === 'shield' || qEffect === 'invuln') {
    shouldCast = bot.hp < bot.maxHp * 0.55 && Boolean(combatTarget) && dist <= 480;
  } else if (qEffect === 'blink' || qEffect === 'knockback_haste' || qEffect === 'stealth') {
    if (bot.hp < bot.maxHp * 0.3) {
      shouldCast = true;
      destX = bot.spawnX;
      destY = bot.spawnY;
    } else if (combatTarget && dist > 260 && dist <= 560) {
      shouldCast = true;
    }
  } else if (combatTarget && dist <= 440) {
    shouldCast = true;
  }

  if (!shouldCast) return false;
  return battle.executeSkill(
    bot,
    {
      m_soltNo: 4,
      m_destX: Math.round(destX),
      m_destY: Math.round(destY),
      m_targetId: combatTarget ? combatTarget.id : bot.id,
    },
    frame
  );
}

/**
 * Pick best objective & combat target for a Tank Bot across ALL game modes.
 */
function pickTankBotTarget(battle, bot, now) {
  let nearestEnemy = null;
  let nearestEnemyDist = Infinity;

  for (const other of battle.tanks.values()) {
    if (!canSeeTarget(battle, bot, other, now)) continue;
    const d = Math.hypot(other.x - bot.x, other.y - bot.y);
    if (d < nearestEnemyDist) {
      nearestEnemyDist = d;
      nearestEnemy = other;
    }
  }

  const isFfa = battle.mode === 'happy';
  const losRange = battle.map.losRange || 1000;
  for (const npc of battle.aiNpcs.values()) {
    if (npc.dead || npc.disappeared || npc.isTrap || npc.isTornado || npc.isEnergyPillar) continue;
    if (isFfa ? npc.ownerId === bot.id : npc.camp === bot.camp) continue;
    const d = Math.hypot(npc.x - bot.x, npc.y - bot.y);
    if (!npc.isBoss && !npc.isWorldBossMain && !npc.isGuildBoss && !npc.isBombCart && d > losRange) continue;
    if (d < nearestEnemyDist) {
      nearestEnemyDist = d;
      nearestEnemy = npc;
    }
  }

  let goalX = battle.map.width / 2;
  let goalY = battle.map.height / 2;
  let structureTarget = null;
  let urgentSafeZone = false;

  // Death Rounds shrink zone survival priority
  if (battle.mode === 'death' && battle.shrinkWarned && battle.shrinkCenter) {
    const distCenter = Math.hypot(bot.x - battle.shrinkCenter.x, bot.y - battle.shrinkCenter.y);
    if (distCenter > (battle.shrinkRadius || 250) - 55) {
      goalX = battle.shrinkCenter.x;
      goalY = battle.shrinkCenter.y;
      urgentSafeZone = true;
    }
  }

  if (!urgentSafeZone) {
    const pickup = findHelpfulPickup(battle, bot);
    if (pickup && (bot.hp < bot.maxHp * 0.6 || battle.mode === 'happy' || battle.mode === 'world_boss')) {
      goalX = pickup.x;
      goalY = pickup.y;
    } else if (battle.mode === 'guild_boss' && battle.guildBoss && battle.guildBoss.bossObjId) {
      const gBoss = battle.aiNpcs.get(battle.guildBoss.bossObjId);
      if (gBoss && !gBoss.dead) {
        goalX = gBoss.x;
        goalY = gBoss.y;
        structureTarget = gBoss;
      }
    } else if (battle.mode === 'happy' && battle.happyLeaderId && battle.happyLeaderId !== bot.id) {
      const leader = battle.tanks.get(battle.happyLeaderId);
      if (leader && !leader.dead && canSeeTarget(battle, bot, leader, now)) {
        goalX = leader.x;
        goalY = leader.y;
        nearestEnemy = leader;
        nearestEnemyDist = Math.hypot(leader.x - bot.x, leader.y - bot.y);
      } else if (nearestEnemy) {
        goalX = nearestEnemy.x;
        goalY = nearestEnemy.y;
      }
    } else if (battle.mode === 'occupy' && battle.flags.length > 0) {
      let bestFlag = null;
      let bestFlagDist = Infinity;
      for (const f of battle.flags) {
        if (f.camp === bot.camp && f.occupy >= 100) continue;
        const d = Math.hypot(f.x - bot.x, f.y - bot.y);
        if (d < bestFlagDist) {
          bestFlagDist = d;
          bestFlag = f;
        }
      }
      const targetFlag = bestFlag || battle.flags[0];
      goalX = targetFlag.x;
      goalY = targetFlag.y;
    } else if (battle.mode === 'escort' && Array.isArray(battle.bombCarts) && battle.bombCarts.length > 0) {
      const ownCart = battle.bombCarts.find((c) => c.camp === bot.camp && !c.dead);
      const enemyCart = battle.bombCarts.find((c) => c.camp !== bot.camp && !c.dead);
      const chosenCart = (bot.id % 3 !== 0 && ownCart) ? ownCart : (enemyCart || ownCart);
      if (chosenCart) {
        goalX = chosenCart.x;
        goalY = chosenCart.y;
        if (chosenCart.camp !== bot.camp) structureTarget = chosenCart;
      }
    } else if (battle.mode === 'home') {
      let bestTower = null;
      let bestTowerDist = Infinity;
      let enemyBase = null;
      for (const npc of battle.staticNpcs.values()) {
        if (npc.dead || npc.camp === bot.camp || npc.camp === 0) continue;
        if (npc.isTower) {
          const d = Math.hypot(npc.x - bot.x, npc.y - bot.y);
          if (d < bestTowerDist) {
            bestTowerDist = d;
            bestTower = npc;
          }
        } else if (npc.isBase) {
          enemyBase = npc;
        }
      }
      structureTarget = bestTower || enemyBase;
      if (structureTarget) {
        goalX = structureTarget.x;
        goalY = structureTarget.y;
      }
    } else if (nearestEnemy) {
      goalX = nearestEnemy.x;
      goalY = nearestEnemy.y;
    } else {
      const enemySpawns = bot.camp === 1 ? battle.map.spawnPoints.camp2 : battle.map.spawnPoints.camp1;
      if (enemySpawns && enemySpawns.length > 0) {
        const pt = enemySpawns[bot.id % enemySpawns.length];
        goalX = (pt.x + battle.map.width * 0.5) * 0.5;
        goalY = (pt.y + battle.map.height * 0.5) * 0.5;
      }
    }
  }

  const combatTarget =
    nearestEnemy && nearestEnemyDist <= (bot.fireRange || 480) + 120
      ? nearestEnemy
      : structureTarget || nearestEnemy;

  return { combatTarget, nearestEnemy, nearestEnemyDist, goalX, goalY, urgentSafeZone };
}

/**
 * Choose smartest ready active skill slot based on HP, distance, and skill meta.
 */
function pickSmartBotSkillSlot(battle, bot, combatTarget, dist, now) {
  // Recast active swapped slot (1579): rewind if HP dropped >= 25%, otherwise recast in range!
  if (bot.slotSwaps instanceof Map && bot.slotSwaps.size > 0) {
    for (const [slot, sw] of bot.slotSwaps.entries()) {
      const readyAt = (bot.cooldowns && bot.cooldowns[slot]) || 0;
      if (now < readyAt) continue;
      if (sw.kind === 'rewind') {
        if (bot.hp < (sw.markHp || bot.maxHp) * 0.75 || now >= sw.expireAt - 700) return slot;
      } else if (dist <= 420) {
        return slot;
      }
    }
  }
  const lowHp = bot.hp < bot.maxHp * 0.48;
  const kit = skillEngine.getResolvedTankKit(battle.gameData, bot.tankId);
  const slots = [1, 10, 2];
  const ready = [];

  for (const slot of slots) {
    const sid = bot.skills && bot.skills[slot];
    if (!sid) continue;
    const readyAt = (bot.cooldowns && bot.cooldowns[slot]) || 0;
    if (now < readyAt) continue;
    const meta = skillEngine.resolveSkillMeta(battle.gameData, sid, slot);
    if (bot.maxMp > 0 && meta.mpCost > bot.mp) continue;
    const sb = (kit && kit.slotBehaviors && kit.slotBehaviors[String(slot)]) || {};
    ready.push({ slot, meta, sb });
  }
  if (ready.length === 0) return -1;

  // Priority 0: Windwall defensively when an enemy projectile is flying toward this bot!
  const wwSkill = ready.find((r) => r.sb && r.sb.windwall && r.sb.windwall.enabled);
  const isFfa = battle.mode === 'happy';
  if (wwSkill && battle.bullets && battle.bullets.size > 0) {
    for (const b of battle.bullets.values()) {
      const isEnemyBullet = isFfa ? b.shooter !== bot.id : b.camp !== bot.camp;
      if (isEnemyBullet && Math.hypot(b.x - bot.x, b.y - bot.y) <= 220) {
        return wwSkill.slot;
      }
    }
  }

  // Priority 1: Execute ultimate when enemy target is below 45% HP!
  if (combatTarget && combatTarget.maxHp > 0 && combatTarget.hp / combatTarget.maxHp <= 0.45) {
    const execSkill = ready.find((r) => r.sb && r.sb.execute && r.sb.execute.enabled && dist <= 520);
    if (execSkill) return execSkill.slot;
  }

  // Priority 2: Heal / Shield / Self-buff when low HP
  if (lowHp) {
    const def = ready.find(
      (r) =>
        r.meta.isSelfBuff ||
        r.meta.healScale > 0 ||
        r.meta.flatHeal > 0 ||
        (r.sb && (r.sb.heal || r.sb.shield || r.sb.rewind))
    );
    if (def) return def.slot;
  }

  // Priority 2: Dash gap-closer when enemy is mid-far range & healthy
  if (!lowHp && dist > 260 && dist <= 520) {
    const dash = ready.find((r) => r.meta.isDash || r.meta.isBlink);
    if (dash && Math.random() < 0.5) return dash.slot;
  }

  // Priority 3: Ultimate (Space) when enemy is well within range and fight is real
  const ult = ready.find((r) => r.slot === 2 && dist <= Math.min(540, r.meta.range || 520));
  if (ult && (combatTarget.hp > combatTarget.maxHp * 0.25 || combatTarget.isBoss)) {
    return 2;
  }

  // Priority 4: Any offensive ready skill in range
  const inRange = ready.filter((r) => dist <= Math.max(240, r.meta.range || 500));
  if (inRange.length === 0) return -1;
  return inRange[Math.floor(Math.random() * inRange.length)].slot;
}

/**
 * Tick all AI Tank Bots with smooth _cl1/_ch1 fractional step cadence and clean NotifyStopMove halts.
 */
function tickTankBots(battle, now, frame) {
  if (battle.roundTransitioning) return;
  const globalMode = battle.botMode || 'normal';
  if (globalMode === 'off') return;

  for (const bot of battle.tanks.values()) {
    if (!bot.isBot || bot.dead) continue;
    const preset = getPreset(globalMode === 'passive' ? 'passive' : bot.botDifficulty || globalMode);
    if (!preset.move && !preset.fire) continue;

    if (!bot.ai) {
      bot.ai = {
        nextMoveAt: now + 300 + (bot.id % 5) * 120,
        nextFireAt: now + 800 + (bot.id % 5) * 150,
        nextSkillAt: now + 3000 + (bot.id % 4) * 900,
        nextPingAt: now + 4000 + (bot.id % 6) * 1500,
        nextPathAt: 0,
        nextTargetAt: 0,
        cachedTarget: null,
        cachedDir: bot.camp === 2 ? 7 : 3,
        strafeSign: bot.id % 2 === 0 ? 1 : -1,
        nextStrafeFlipAt: now + 2000,
        wasMoving: false,
      };
    }

    const cachedPick = bot.ai.cachedTarget;
    const needRetarget =
      !cachedPick ||
      now >= (bot.ai.nextTargetAt || 0) ||
      (cachedPick.combatTarget && (cachedPick.combatTarget.dead || cachedPick.combatTarget.disappeared));
    const pick = needRetarget ? pickTankBotTarget(battle, bot, now) : cachedPick;
    if (needRetarget) {
      bot.ai.cachedTarget = pick;
      bot.ai.nextTargetAt = now + 150;
    }
    const { combatTarget, goalX, goalY, urgentSafeZone } = pick;
    const combatDist = combatTarget ? Math.hypot(combatTarget.x - bot.x, combatTarget.y - bot.y) : Infinity;

    // Phase 6: Tactical Bot Commander Q-Skill (Slot 4 — runs before stun gate so Cleanse works in stun!)
    if (preset.useSkills) {
      tryBotCommanderQSkill(battle, bot, combatTarget, combatDist, now, frame);
    }

    // Phase 6: Rate-limited Bot Tactical Ping Signals (1594)
    maybeEmitBotTacticalPing(battle, bot, combatTarget, now);

    // 1. Movement & Positioning (fractional debt timer matches client _cl1 speed cleanly!)
    if (preset.move && !bot.stunned && !bot.rooted && bot.speed > 0 && !(bot.throwEndAt && now < bot.throwEndAt) && now >= bot.ai.nextMoveAt) {
      let desiredX = goalX;
      let desiredY = goalY;
      const lowHp = bot.hp < bot.maxHp * 0.25;

      // Smart hazard dodge: step out of enemy ground AoE / Gravity Vortex zones!
      let dodgeGoal = null;
      const isFfaMode = battle.mode === 'happy';
      if (Array.isArray(battle.activeZones) && battle.activeZones.length > 0) {
        for (const z of battle.activeZones) {
          if (z.isHealZone || (isFfaMode ? z.casterId === bot.id : z.camp === bot.camp)) continue;
          const dz = Math.hypot(bot.x - z.x, bot.y - z.y);
          if (dz <= (z.radius || 140) + 32) {
            const awayX = dz > 1 ? (bot.x - z.x) / dz : 1;
            const awayY = dz > 1 ? (bot.y - z.y) / dz : 0;
            dodgeGoal = { x: bot.x + awayX * 160, y: bot.y + awayY * 160 };
            break;
          }
        }
      }

      // Smart tower retreat: back away if tanking an enemy Base Tower alone!
      if (!dodgeGoal && bot.hp < bot.maxHp * 0.72) {
        for (const tw of battle.staticNpcs.values()) {
          if (tw.dead || !tw.isTower || tw.camp === bot.camp || tw.camp === 0) continue;
          const range = Math.max(360, tw.alertRange || 460);
          const dtTw = Math.hypot(bot.x - tw.x, bot.y - tw.y);
          if (dtTw <= range - 20 && tw.aimTargetId === bot.id) {
            let hasCloserAlly = false;
            for (const mate of battle.tanks.values()) {
              if (!mate.dead && mate.id !== bot.id && mate.camp === bot.camp && Math.hypot(mate.x - tw.x, mate.y - tw.y) < dtTw) {
                hasCloserAlly = true;
                break;
              }
            }
            if (!hasCloserAlly) {
              const awayX = dtTw > 1 ? (bot.x - tw.x) / dtTw : 1;
              const awayY = dtTw > 1 ? (bot.y - tw.y) / dtTw : 0;
              dodgeGoal = { x: bot.x + awayX * 200, y: bot.y + awayY * 200 };
              break;
            }
          }
        }
      }

      if (urgentSafeZone) {
        desiredX = goalX;
        desiredY = goalY;
      } else if (dodgeGoal) {
        desiredX = dodgeGoal.x;
        desiredY = dodgeGoal.y;
      } else if (lowHp) {
        const hpDrop = findHelpfulPickup(battle, bot);
        desiredX = hpDrop ? hpDrop.x : bot.spawnX;
        desiredY = hpDrop ? hpDrop.y : bot.spawnY;
      } else if (combatTarget && battle.mode !== 'escort') {
        const dx = combatTarget.x - bot.x;
        const dy = combatTarget.y - bot.y;
        const dist = Math.hypot(dx, dy);
        const range = bot.fireRange || 460;
        const optMin = range * 0.45;
        const optMax = range * 0.8;

        if (dist < optMin) {
          desiredX = bot.x - dx;
          desiredY = bot.y - dy;
        } else if (dist <= optMax) {
          if (battle.mode === 'occupy' && Math.hypot(goalX - bot.x, goalY - bot.y) > 96) {
            desiredX = goalX;
            desiredY = goalY;
          } else {
            if (now >= bot.ai.nextStrafeFlipAt) {
              bot.ai.strafeSign = -bot.ai.strafeSign;
              bot.ai.nextStrafeFlipAt = now + 1800 + Math.random() * 1400;
            }
            const len = dist || 1;
            desiredX = bot.x + (-dy / len) * 120 * bot.ai.strafeSign;
            desiredY = bot.y + (dx / len) * 120 * bot.ai.strafeSign;
          }
        } else {
          desiredX = combatTarget.x;
          desiredY = combatTarget.y;
        }
      }

      // Phase 6: Route through active Map Portals (tag 13) when portal shortcut saves > 350px!
      if (!urgentSafeZone && !dodgeGoal && !lowHp) {
        const portal = findUsefulPortal(battle, bot, desiredX, desiredY);
        if (portal) {
          desiredX = portal.x;
          desiredY = portal.y;
        }
      }

      const distToDesired = Math.hypot(desiredX - bot.x, desiredY - bot.y);
      let chosen = -1;
      if (distToDesired > 28) {
        if (now >= bot.ai.nextPathAt) {
          bot.ai.nextPathAt = now + 550;
          chosen = findNextStepDirection(battle, bot.x, bot.y, desiredX, desiredY, 96, bot.id);
          if (chosen >= 0) bot.ai.cachedDir = chosen;
        } else {
          const pref = vectorToDir(desiredX - bot.x, desiredY - bot.y);
          if (pref >= 0 && battle.canTankStand(bot.x + STEPS[pref][0], bot.y + STEPS[pref][1], bot.x, bot.y, bot.id)) {
            chosen = pref;
          } else if (
            bot.ai.cachedDir >= 0 &&
            battle.canTankStand(
              bot.x + STEPS[bot.ai.cachedDir][0],
              bot.y + STEPS[bot.ai.cachedDir][1],
              bot.x,
              bot.y,
              bot.id
            )
          ) {
            chosen = bot.ai.cachedDir;
          } else {
            bot.ai.nextPathAt = 0;
          }
        }
        if (chosen < 0) {
          chosen = chooseFallbackDir(battle, bot, vectorToDir(desiredX - bot.x, desiredY - bot.y));
        }
      }

      // Phase 6: Invert bot movement direction while confused (BUFF_REVERSAL)!
      if (chosen >= 0 && bot.reversed) {
        const inv = (chosen + 4) % 8;
        if (battle.canTankStand(bot.x + STEPS[inv][0], bot.y + STEPS[inv][1], bot.x, bot.y, bot.id)) {
          chosen = inv;
        } else {
          chosen = chooseFallbackDir(battle, bot, inv);
        }
      }

      // Final stand check honoring Energy Pillars & NO_COLLIDE
      if (chosen >= 0 && !battle.canTankStand(bot.x + STEPS[chosen][0], bot.y + STEPS[chosen][1], bot.x, bot.y, bot.id)) {
        chosen = -1;
      }

      if (chosen >= 0) {
        const startX = bot.x;
        const startY = bot.y;
        bot.dir = chosen;
        bot.x = Math.round(bot.x + STEPS[chosen][0]);
        bot.y = Math.round(bot.y + STEPS[chosen][1]);
        const stepLen = Math.hypot(STEPS[chosen][0], STEPS[chosen][1]);
        const stepMs = (stepLen / Math.max(80, bot.speed)) * 1000;
        // Debt-preserving cadence: avoids 50ms tick quantization drift in Godot _cl1_base!
        const anchor = bot.ai.wasMoving && now - bot.ai.nextMoveAt <= 120 ? bot.ai.nextMoveAt : now;
        bot.ai.nextMoveAt = anchor + Math.max(70, stepMs);
        bot.ai.wasMoving = true;

        frame.moveVec.push({
          m_objId: bot.id,
          m_x: Math.round(startX),
          m_y: Math.round(startY),
          m_speed: Math.round(bot.speed),
          m_direction: chosen,
          m_moveType: 0,
        });
      } else {
        if (bot.ai.wasMoving) {
          bot.ai.wasMoving = false;
          battle.broadcast('MovementMessage.NotifyStopMove', {
            m_sceneId: battle.sceneId,
            m_oid: bot.id,
            m_x: Math.round(bot.x),
            m_y: Math.round(bot.y),
          });
        }
        bot.ai.nextMoveAt = now + 260;
      }
    }

    // 2. Combat (Smart Skills + Normal Attack)
    if (preset.fire && combatTarget && !bot.stunned) {
      const dist = Math.hypot(combatTarget.x - bot.x, combatTarget.y - bot.y);
      const jitter = preset.aimJitter;
      const aimX = Math.round(combatTarget.x + (Math.random() - 0.5) * 2 * jitter);
      const aimY = Math.round(combatTarget.y + (Math.random() - 0.5) * 2 * jitter);

      if (preset.useSkills && !bot.silenced && now >= bot.ai.nextSkillAt && dist <= 600) {
        bot.ai.nextSkillAt = now + 2000 + Math.random() * 2400;
        if (Math.random() < preset.skillChance) {
          const slot = pickSmartBotSkillSlot(battle, bot, combatTarget, dist, now);
          if (slot > 0) {
            battle.executeSkill(
              bot,
              {
                m_soltNo: slot,
                m_destX: aimX,
                m_destY: aimY,
                m_targetId: combatTarget.id,
              },
              frame
            );
          }
        }
      }

      if (now >= bot.ai.nextFireAt && dist <= (bot.fireRange || 480) + 30) {
        const fireDelay = Math.max(380, Math.round((bot.fireRate || 650) * preset.fireDelayMult));
        bot.ai.nextFireAt = now + fireDelay + Math.round(Math.random() * 180);
        battle.executeSkill(
          bot,
          {
            m_soltNo: 0,
            m_destX: aimX,
            m_destY: aimY,
            m_targetId: combatTarget.id,
          },
          frame
        );
      }
    }
  }
}

/**
 * Tick Summoned AI NPCs (Turrets, Traps/Mines, Minions) + PVE AI NPCs.
 */
function tickAiNpcs(battle, now, frame) {
  if (battle.roundTransitioning || battle.aiNpcs.size === 0) return;

  for (const npc of Array.from(battle.aiNpcs.values())) {
    if (
      npc.dead ||
      npc.isBombCart ||
      npc.isWorldBoss ||
      npc.isGuildBoss ||
      npc.isTornado ||
      npc.isEnergyPillar ||
      npc.isMascot ||
      npc.isMapEscort ||
      npc.isAiTotem ||
      npc.isHostage ||
      npc.isAiDoor ||
      npc.isPveHazard ||
      npc.isPveEscort
    ) {
      // Still expire timed Energy Pillars spawned by tank skills!
      if (npc.isEnergyPillar && npc.expireAt && now >= npc.expireAt) {
        npc.dead = true;
        frame.delVec.push(npc.id);
        battle.aiNpcs.delete(npc.id);
      }
      continue;
    }

    // Expiry for player summons & timed minions
    if (npc.expireAt && now >= npc.expireAt) {
      npc.dead = true;
      frame.delVec.push(npc.id);
      battle.aiNpcs.delete(npc.id);
      continue;
    }

    if (npc.stunned) continue;

    // Trap / Mine proximity detonation (supports Happy FFA too!)
    if (npc.isTrap) {
      let triggered = false;
      const isFfa = battle.mode === 'happy';
      const trigR = Math.max(64, npc.triggerRadius || 84);
      for (const t of battle.tanks.values()) {
        if (t.dead || t.disappeared || t.id === npc.ownerId) continue;
        if (!isFfa && t.camp === npc.camp) continue;
        if (Math.hypot(t.x - npc.x, t.y - npc.y) <= trigR) {
          triggered = true;
          break;
        }
      }
      if (!triggered) {
        for (const other of battle.aiNpcs.values()) {
          if (other.dead || other.isTrap || other.isTornado || other.isEnergyPillar) continue;
          if (isFfa ? other.ownerId === npc.ownerId : other.camp === npc.camp) continue;
          if (Math.hypot(other.x - npc.x, other.y - npc.y) <= trigR) {
            triggered = true;
            break;
          }
        }
      }
      if (triggered) {
        const owner = battle.getActor(npc.ownerId) || npc;
        const skillEngine = require('./skill_engine');
        const blastR = Math.max(96, npc.aoeRadius || 120);
        for (const t of battle.tanks.values()) {
          if (t.dead || t.disappeared || t.id === npc.ownerId) continue;
          if (!isFfa && t.camp === npc.camp) continue;
          if (Math.hypot(t.x - npc.x, t.y - npc.y) <= blastR + 36) {
            battle.applyDamage(owner, t, npc.attack || 220, {
              skillId: npc.skillId || 1,
              harmType: npc.harmType || 1,
              frame,
            });
            for (const bid of npc.onHitBuffs || []) {
              if (skillEngine.resolveBuffMeta(battle.gameData, bid).aspect < 0) {
                skillEngine.applyBuff(battle, t, bid, owner.id);
              }
            }
          }
        }
        // Also damage enemy AI NPCs / PVE mobs / enemy summons inside trap blast radius!
        for (const other of Array.from(battle.aiNpcs.values())) {
          if (other.dead || other.id === npc.id || other.isTrap || other.isTornado || other.isEnergyPillar) continue;
          if (isFfa ? other.ownerId === npc.ownerId : other.camp === npc.camp) continue;
          if (Math.hypot(other.x - npc.x, other.y - npc.y) <= blastR + 40) {
            battle.applyDamage(owner, other, npc.attack || 220, {
              skillId: npc.skillId || 1,
              harmType: npc.harmType || 1,
              frame,
            });
            if (!other.dead) {
              for (const bid of npc.onHitBuffs || []) {
                if (skillEngine.resolveBuffMeta(battle.gameData, bid).aspect < 0) {
                  skillEngine.applyBuff(battle, other, bid, owner.id);
                }
              }
            }
          }
        }
        npc.dead = true;
        frame.delVec.push(npc.id);
        battle.aiNpcs.delete(npc.id);
      }
      continue;
    }

    // Resolve any pending telegraphed PVE Boss AoE slam after windup delay!
    if (npc.pendingSlam && now >= npc.pendingSlam.fireAt) {
      const sl = npc.pendingSlam;
      npc.pendingSlam = null;
      for (const t of battle.tanks.values()) {
        if (t.dead || t.camp === npc.camp || t.disappeared) continue;
        if (Math.hypot(t.x - sl.x, t.y - sl.y) <= sl.radius) {
          battle.applyDamage(npc, t, sl.damage, {
            skillId: sl.skillId,
            harmType: 2,
            frame,
          });
        }
      }
    }

    // Find nearest alive visible enemy target (respects FFA, stealth, bushes, camp radar, & solid wall LOS!)
    // Stationary turrets (speed <= 0) NEVER acquire targets through solid walls; moving mobs prefer clear-LOS
    // targets in fire range and fall back to wall-blocked targets solely to pathfind around walls.
    const fireRange = Math.max(180, Math.min(720, npc.fireRange || 420));
    const isStationaryNpc = !(npc.speed > 0);
    // Authentic PVE notice/aggro range: enemies patrol until player enters alertRange (or damages them);
    // Cosmic/small arena maps keep wide awareness so arena waves engage swiftly!
    const isDungeonPve =
      battle.mode === 'kill_ai' &&
      !battle.cosmicFloor &&
      !npc.isSummon &&
      !npc.isBaseRobot &&
      battle.pveState &&
      Array.isArray(battle.pveState.zones) &&
      battle.pveState.zones.length > 0;
    const noticeRange =
      isDungeonPve && !(npc.aggroedUntil && now < npc.aggroedUntil)
        ? npc.isFlying
          ? Math.max(1400, npc.alertRange || 1400)
          : Math.max(600, npc.alertRange || (npc.isBoss ? 840 : 600))
        : Infinity;
    const getPos = (actor) =>
      actor && actor.isTank && typeof battle.getTankPosAt === 'function'
        ? battle.getTankPosAt(actor, now)
        : actor;
    const isBlockedByWall = (actor) => {
      if (!actor || typeof battle.hasWallBetween !== 'function') return false;
      const pos = getPos(actor);
      return battle.hasWallBetween(npc.x, npc.y, pos.x, pos.y);
    };

    let clearTarget = null;
    let clearBestDist = Infinity;
    let anyTarget = null;
    let anyBestDist = Infinity;
    const isFfa = battle.mode === 'happy';
    const npcBush = battle.getBushId(npc.x, npc.y);
    for (const t of battle.tanks.values()) {
      if (t.dead || t.disappeared) continue;
      if (isFfa ? t.id === npc.ownerId : t.camp === npc.camp) continue;
      const tPos = getPos(t);
      const recentlyHurt = Boolean(t.lastAggroAt && now - t.lastAggroAt < 5000);
      const d = Math.hypot(tPos.x - npc.x, tPos.y - npc.y);
      if (d > noticeRange) continue;
      const tBush = battle.getBushId(tPos.x, tPos.y);
      let revealed = recentlyHurt;
      if (!revealed && (t.stealthed || tBush !== 0) && npc.camp > 0 && !isFfa) {
        for (const mate of battle.tanks.values()) {
          if (mate.dead || mate.camp !== npc.camp) continue;
          if (mate.hasRadar && Math.hypot(mate.x - tPos.x, mate.y - tPos.y) <= 600) { revealed = true; break; }
          if (tBush !== 0 && !t.stealthed && battle.getBushId(mate.x, mate.y) === tBush) { revealed = true; break; }
        }
      }
      if (t.stealthed && !revealed) continue;
      if (tBush !== 0 && !revealed && d > 72 && npcBush !== tBush) continue;
      const wallBlocked = isBlockedByWall(t);
      if (!wallBlocked && d < clearBestDist) {
        clearBestDist = d;
        clearTarget = t;
      }
      if (!isStationaryNpc && d < anyBestDist) {
        anyBestDist = d;
        anyTarget = t;
      }
    }
    if (npc.isSummon || npc.isBaseRobot || npc.isPveAlly || (battle.mode === 'kill_ai' && !npc.isPveAlly)) {
      for (const other of battle.aiNpcs.values()) {
        if (
          other.dead ||
          other.id === npc.id ||
          other.isTrap ||
          other.isTornado ||
          other.isEnergyPillar ||
          other.isHostage ||
          other.isAiDoor ||
          other.isPveHazard ||
          other.damageImmune
        ) continue;
        if (isFfa ? other.ownerId === npc.ownerId : other.camp === npc.camp) continue;
        const d = Math.hypot(other.x - npc.x, other.y - npc.y);
        if (d > noticeRange) continue;
        const wallBlocked = isBlockedByWall(other);
        if (!wallBlocked && d < clearBestDist) {
          clearBestDist = d;
          clearTarget = other;
        }
        if (!isStationaryNpc && d < anyBestDist) {
          anyBestDist = d;
          anyTarget = other;
        }
      }
    }
    // Base Mode lane robots also siege enemy towers & base!
    if (npc.isBaseRobot) {
      for (const st of battle.staticNpcs.values()) {
        if (st.dead || st.camp === 0 || st.camp === npc.camp) continue;
        if (!st.isTower && !st.isBase) continue;
        if (st.isBase && battle._isBaseProtected(st)) continue;
        const d = Math.hypot(st.x - npc.x, st.y - npc.y);
        const wallBlocked = isBlockedByWall(st);
        if (!wallBlocked && d < clearBestDist) {
          clearBestDist = d;
          clearTarget = st;
        }
        if (!isStationaryNpc && d < anyBestDist) {
          anyBestDist = d;
          anyTarget = st;
        }
      }
    }
    let target = null;
    let bestDist = Infinity;
    let targetWallBlocked = false;
    if (clearTarget && (isStationaryNpc || clearBestDist <= fireRange || !anyTarget)) {
      target = clearTarget;
      bestDist = clearBestDist;
      targetWallBlocked = false;
    } else if (anyTarget) {
      target = anyTarget;
      bestDist = anyBestDist;
      targetWallBlocked = isBlockedByWall(anyTarget);
    }
    if (!target) {
      // Phase 6: PVE tag-9 patrol graph & routes when idle (no enemy in range!)
      if (npc.speed > 0 && !npc.rooted && now >= (npc.nextMoveAt || 0)) {
        let wp = null;
        if (typeof battle.getPvePatrolWaypoint === 'function' && npc.routePoint) {
          wp = battle.getPvePatrolWaypoint(npc);
        }
        if (!wp && Array.isArray(npc.patrolRoute) && npc.patrolRoute.length >= 2) {
          wp = npc.patrolRoute[npc.patrolIdx % npc.patrolRoute.length];
          if (Math.hypot(wp[0] - npc.x, wp[1] - npc.y) <= 32) {
            if (npc.patrolIdx + (npc.patrolDir || 1) >= npc.patrolRoute.length || npc.patrolIdx + (npc.patrolDir || 1) < 0) {
              npc.patrolDir = -(npc.patrolDir || 1);
            }
            npc.patrolIdx = Math.max(0, Math.min(npc.patrolRoute.length - 1, npc.patrolIdx + (npc.patrolDir || 1)));
            npc.nextMoveAt = now + 260;
            wp = null;
          }
        }
        if (wp) {
          const pdx = wp[0] - npc.x;
          const pdy = wp[1] - npc.y;
          let pdir = vectorToDir(pdx, pdy);
          if (pdir >= 0 && !npc.isFlying && !battle.canTankStand(npc.x + STEPS[pdir][0], npc.y + STEPS[pdir][1], npc.x, npc.y)) {
            pdir = chooseFallbackDir(battle, npc, pdir);
          }
          if (pdir >= 0) {
            const sx = npc.x;
            const sy = npc.y;
            const nx = Math.round(Math.max(48, Math.min(battle.map.width - 48, npc.x + STEPS[pdir][0])));
            const ny = Math.round(Math.max(48, Math.min(battle.map.height - 48, npc.y + STEPS[pdir][1])));
            npc.dir = pdir;
            npc.x = nx;
            npc.y = ny;
            const stepLen = Math.hypot(nx - sx, ny - sy) || 24;
            npc.nextMoveAt = now + Math.max(120, Math.round((stepLen / Math.max(50, npc.speed)) * 1000));
            frame.moveVec.push({
              m_objId: npc.id,
              m_x: Math.round(sx),
              m_y: Math.round(sy),
              m_speed: Math.round(npc.speed),
              m_direction: pdir,
              m_moveType: 0,
            });
          } else {
            npc.nextMoveAt = now + 400;
          }
        }
      }
      continue;
    }

    // Phase 6: Map 1 Maya Spider Bomb OR PVE Suicide Bomber proximity detonation!
    if ((npc.isSpiderBomb && bestDist <= 84) || (npc.isSuicideBomber && bestDist <= 96)) {
      if (npc.isSpiderBomb) {
        npc.dead = true;
        frame.delVec.push(npc.id);
        battle.aiNpcs.delete(npc.id);
        if (typeof battle._detonateSpiderBomb === 'function') {
          battle._detonateSpiderBomb(npc, frame);
        }
      } else {
        battle.applyDamage(npc, npc, npc.hp + 9999, { skillId: npc.skillId || 1000034, harmType: 4, canCrit: false, frame });
      }
      continue;
    }

    // Support / Healer PVE NPC (skillId 1000057): heal nearby wounded allies on cooldown
    if (npc.skillId === 1000057 && now >= (npc.nextFireAt || 0)) {
      let wounded = null;
      let lowestRatio = 0.92;
      for (const mate of battle.aiNpcs.values()) {
        if (mate.dead || mate.id === npc.id || mate.camp !== npc.camp || mate.damageImmune || mate.maxHp <= 1) continue;
        if (Math.hypot(mate.x - npc.x, mate.y - npc.y) > 360) continue;
        const r = mate.hp / mate.maxHp;
        if (r < lowestRatio) { lowestRatio = r; wounded = mate; }
      }
      if (wounded) {
        npc.nextFireAt = now + Math.max(2000, npc.fireIntervalMs || 2800);
        battle.applyHeal(npc, wounded, Math.max(80, Math.round(wounded.maxHp * 0.18)), frame);
      }
    }

    if (npc.speed > 0 && !npc.rooted && now >= (npc.nextMoveAt || 0)) {
      const chaseThresh = npc.isSuicideBomber ? 64 : fireRange * 0.7;
      if (bestDist > chaseThresh || targetWallBlocked) {
        let dir = -1;
        if (npc.isFlying) {
          dir = vectorToDir(target.x - npc.x, target.y - npc.y);
        } else {
          dir = findNextStepDirection(battle, npc.x, npc.y, target.x, target.y, 100);
          if (dir < 0) {
            dir = chooseFallbackDir(battle, npc, vectorToDir(target.x - npc.x, target.y - npc.y));
          }
        }
        if (dir >= 0) {
          const sx = npc.x;
          const sy = npc.y;
          const nx = Math.round(Math.max(48, Math.min(battle.map.width - 48, npc.x + STEPS[dir][0])));
          const ny = Math.round(Math.max(48, Math.min(battle.map.height - 48, npc.y + STEPS[dir][1])));
          npc.dir = dir;
          npc.x = nx;
          npc.y = ny;
          const stepLen = Math.hypot(nx - sx, ny - sy) || 24;
          npc.nextMoveAt = now + Math.max(120, Math.round((stepLen / Math.max(50, npc.speed)) * 1000));
          frame.moveVec.push({
            m_objId: npc.id,
            m_x: Math.round(sx),
            m_y: Math.round(sy),
            m_speed: Math.round(npc.speed),
            m_direction: dir,
            m_moveType: 0,
          });
        } else {
          npc.nextMoveAt = now + 450;
        }
      } else {
        npc.nextMoveAt = now + 300;
      }
    }

    // PVE Boss periodic AoE slam attack (every 6.5s) with 900ms dodgeable telegraph — requires clear wall LOS!
    if (npc.isBoss && !npc.pendingSlam && !targetWallBlocked && bestDist <= fireRange + 80 && now >= (npc.nextBossSkillAt || 0)) {
      npc.nextBossSkillAt = now + 6500;
      const slamX = Math.round(target.x);
      const slamY = Math.round(target.y);
      frame.skillVec.push({
        m_nCasterId: npc.id,
        m_nTargetId: target.id,
        m_nSkillId: 1020095,
        m_StartX: Math.round(npc.x),
        m_StartY: Math.round(npc.y),
        m_x: slamX,
        m_y: slamY,
        m_isReady: 1,
        m_nCount: 1,
      });
      npc.pendingSlam = {
        x: slamX,
        y: slamY,
        radius: 156,
        damage: Math.round((npc.attack || 120) * 1.35),
        skillId: 1020095,
        fireAt: now + 900,
      };
    } else if (!targetWallBlocked && bestDist <= fireRange && now >= (npc.nextFireAt || 0)) {
      npc.nextFireAt = now + Math.max(700, npc.fireIntervalMs || 1400);
      battle.fireNpcBullet(npc, target, frame);
    }
  }
}

function _getTowerActorPos(battle, actor, now) {
  return actor && actor.isTank && typeof battle.getTankPosAt === 'function'
    ? battle.getTankPosAt(actor, now)
    : actor;
}

function _isTowerTargetVisible(battle, npc, t, pos, distSq, antiStealthSq, now) {
  if (t.lastAggroAt && now - t.lastAggroAt < 5000) return true;
  let campRadar = antiStealthSq > 0 && distSq <= antiStealthSq;
  const tBush = battle.getBushId(pos.x, pos.y);
  if (!campRadar && (t.stealthed || tBush !== 0)) {
    for (const mate of battle.tanks.values()) {
      if (mate.dead || mate.camp !== npc.camp) continue;
      if (mate.hasRadar) {
        const mdx = mate.x - pos.x;
        const mdy = mate.y - pos.y;
        if (mdx * mdx + mdy * mdy <= 360000) {
          campRadar = true;
          break;
        }
      }
      if (tBush !== 0 && battle.getBushId(mate.x, mate.y) === tBush) {
        campRadar = true;
        break;
      }
    }
  }
  if (t.stealthed && !campRadar) return false;
  if (tBush !== 0 && !campRadar && distSq > 5184) return false; // 72 * 72
  return true;
}

/**
 * Tick Base/Tower Mode Turrets (static NPCs with isTower === true) with MOBA aggro, anti-stealth reveal,
 * and strict solid-wall line-of-sight blocking (turrets never lock on or shoot through solid walls).
 */
function tickTowers(battle, now, frame) {
  if (battle.roundTransitioning) return;
  const towers = Array.isArray(battle._towers) ? battle._towers : battle.staticNpcs.values();
  const hasLosFn = typeof battle.hasWallBetween === 'function';
  for (const npc of towers) {
    if (npc.dead || !npc.isTower || npc.camp === 0) continue;

    const range = Math.max(360, Math.min(620, npc.alertRange || 460));
    const rangeSq = range * range;
    const antiStealth = Math.max(0, Number(npc.antiStealthRange || 0));
    const antiStealthSq = antiStealth * antiStealth;
    let target = null;
    let bestDistSq = rangeSq;

    // MOBA turret aggro: immediately focus enemy tank that recently damaged a friendly tank near this tower
    for (const t of battle.tanks.values()) {
      if (t.dead || t.camp === npc.camp || t.disappeared) continue;
      if (t.lastAggroAt && now - t.lastAggroAt < 3000) {
        const pos = _getTowerActorPos(battle, t, now);
        const dx = pos.x - npc.x;
        const dy = pos.y - npc.y;
        const dSq = dx * dx + dy * dy;
        if (dSq < bestDistSq && (!hasLosFn || !battle.hasWallBetween(npc.x, npc.y, pos.x, pos.y))) {
          bestDistSq = dSq;
          target = t;
        }
      }
    }

    if (!target && npc.aimTargetId) {
      const cur = battle.tanks.get(npc.aimTargetId);
      if (cur && !cur.dead && cur.camp !== npc.camp && !cur.disappeared) {
        const pos = _getTowerActorPos(battle, cur, now);
        const dx = pos.x - npc.x;
        const dy = pos.y - npc.y;
        const dSq = dx * dx + dy * dy;
        if (
          dSq <= rangeSq &&
          _isTowerTargetVisible(battle, npc, cur, pos, dSq, antiStealthSq, now) &&
          (!hasLosFn || !battle.hasWallBetween(npc.x, npc.y, pos.x, pos.y))
        ) {
          target = cur;
          bestDistSq = dSq;
        }
      }
    }

    if (!target && battle.aiNpcs.size > 0) {
      // Base Mode towers prioritize enemy BaseRobot lane minions before passive tanks (MOBA rule)
      for (const ai of battle.aiNpcs.values()) {
        if (ai.dead || !ai.isBaseRobot || ai.camp === npc.camp) continue;
        const dx = ai.x - npc.x;
        const dy = ai.y - npc.y;
        const dSq = dx * dx + dy * dy;
        if (dSq < bestDistSq && (!hasLosFn || !battle.hasWallBetween(npc.x, npc.y, ai.x, ai.y))) {
          bestDistSq = dSq;
          target = ai;
        }
      }
    }

    if (!target) {
      for (const t of battle.tanks.values()) {
        if (t.dead || t.camp === npc.camp || t.disappeared) continue;
        const pos = _getTowerActorPos(battle, t, now);
        const dx = pos.x - npc.x;
        const dy = pos.y - npc.y;
        const dSq = dx * dx + dy * dy;
        // Distance-first early reject BEFORE expensive visibility/bush checks & wall raycasting!
        if (dSq >= bestDistSq) continue;
        if (!_isTowerTargetVisible(battle, npc, t, pos, dSq, antiStealthSq, now)) continue;
        if (hasLosFn && battle.hasWallBetween(npc.x, npc.y, pos.x, pos.y)) continue;
        bestDistSq = dSq;
        target = t;
      }
    }

    const nextTargetId = target ? target.id : 0;
    if (nextTargetId !== (npc.aimTargetId || 0)) {
      npc.aimTargetId = nextTargetId;
      npc.turretHits = 0;
      battle.broadcast('NpcMessage.NotifyBarbetteTarget', {
        m_nBarbetteId: npc.id,
        m_nTargetId: nextTargetId,
        m_isSetTarget: nextTargetId > 0 ? 1 : 0,
      });
    }

    if (target && now >= (npc.nextFireAt || 0)) {
      npc.nextFireAt = now + Math.max(850, npc.intervalMs || 1200);
      npc.turretHits = Math.min(5, (npc.turretHits || 0) + 1);
      // Authentic consecutive-hit ramp: +20% damage after 5 shots on same target (map_objects.py:236)
      const rampMult = npc.turretHits >= 5 ? 1.2 : 1.0;
      battle.fireNpcBullet(npc, target, frame, { damageMult: rampMult, throughWalls: false });
    }
  }
}

module.exports = {
  STEPS,
  DIFFICULTY_PRESETS,
  vectorToDir,
  chooseFallbackDir,
  canSeeTarget,
  findNextStepDirection,
  findUsefulPortal,
  maybeEmitBotTacticalPing,
  tryBotCommanderQSkill,
  tickTankBots,
  tickAiNpcs,
  tickTowers,
};
