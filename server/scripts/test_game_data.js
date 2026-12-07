'use strict';

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const gd = require('../game_data');

const t0 = Date.now();
const stats = gd.getStats();
console.log('[test_game_data] Loaded stats:', stats);

// 1. Verify counts
assert(stats.tanks >= 91, `Expected >= 91 tanks, got ${stats.tanks}`);
assert(stats.skills >= 2600, `Expected >= 2600 skills, got ${stats.skills}`);
assert(stats.effects >= 7000, `Expected >= 7000 effects, got ${stats.effects}`);
assert(stats.bullets >= 1000, `Expected >= 1000 bullets, got ${stats.bullets}`);
assert(stats.buffs >= 5000, `Expected >= 5000 buffs, got ${stats.buffs}`);
assert(stats.maps >= 140, `Expected >= 140 maps, got ${stats.maps}`);
assert(stats.playableMaps >= 130, `Expected >= 130 playable maps, got ${stats.playableMaps}`);
assert(stats.npcs >= 400, `Expected >= 400 npcs, got ${stats.npcs}`);
assert(stats.aiNpcs >= 1700, `Expected >= 1700 aiNpcs, got ${stats.aiNpcs}`);
assert(stats.items >= 4200, `Expected >= 4200 items, got ${stats.items}`);
assert(stats.shopGoods >= 300, `Expected >= 300 shopGoods, got ${stats.shopGoods}`);
assert(stats.sprays >= 10, `Expected >= 10 sprays, got ${stats.sprays}`);
assert(stats.honors >= 900, `Expected >= 900 honors, got ${stats.honors}`);
assert(stats.quests >= 500, `Expected >= 500 quests, got ${stats.quests}`);
assert(stats.talents >= 36, `Expected >= 36 talents, got ${stats.talents}`);

// 2. Verify Iron Man (10000001) + extra Godot tanks (10000122, 10000124)
const iron = gd.getTank(10000001);
assert(iron && iron.name === 'Iron Man', 'Iron Man missing');
const ironLv1 = gd.getTankStats(10000001, 1, 0);
const ironLv5 = gd.getTankStats(10000001, 5, 0);
const ironLv5Stth = gd.getTankStats(10000001, 5, 5);
assert(ironLv5.hp > ironLv1.hp, `Expected lv5 hp (${ironLv5.hp}) > lv1 hp (${ironLv1.hp})`);
assert(ironLv5Stth.hp >= ironLv5.hp, 'Strengthen should increase or maintain HP');
assert(ironLv5.fireRange > 200 && ironLv5.speed > 100, 'Valid fireRange and speed');

const ironSkills = gd.getTankSkills(10000001);
assert(ironSkills.normal === 363100, `Iron normal skill expected 363100, got ${ironSkills.normal}`);
assert(ironSkills.e === 363201 && ironSkills.space === 363301 && ironSkills.r === 363401, 'Iron skills mismatch');
assert(ironSkills.all.length === 5, 'Iron should have 5 skills');

const ironSkins = gd.getTankSkins(10000001);
assert(ironSkins.length >= 5, `Expected >= 5 Iron Man skins, got ${ironSkins.length}`);
const ironSkinSkills = gd.getTankSkills(10000001, 10126);
assert(ironSkinSkills.e === 663201, `Skin 10126 should override E to 663201, got ${ironSkinSkills.e}`);

const ironUpCost = gd.getTankUpgradeCost(10000001, 1);
assert(ironUpCost.length > 0, 'Iron Man lv1 upgrade cost should be non-empty');
const ironStthCost = gd.getTankStrengthenCost(10000001, 1, 1);
assert(ironStthCost && ironStthCost.hpGain > 0 && ironStthCost.cost.length > 0, 'Strengthen cost invalid');

// Extra tanks in garage.json
for (const extraId of [10000068, 10000122, 10000123, 10000124]) {
  const tk = gd.getTank(extraId);
  assert(tk && tk.name && tk.defaultExternal > 0, `Extra tank ${extraId} invalid`);
  const st = gd.getTankStats(extraId, 1, 0);
  assert(st.hp > 1000 && st.effectiveAttack > 100, `Extra tank ${extraId} stats invalid`);
}

// 3. Verify skills, effects, bullets, buffs
const skFire = gd.getSkill(363100);
assert(skFire && skFire.bulletId > 0, 'Iron normal skill missing bulletId');
const skE = gd.getSkill(363201);
assert(skE && skE.coolTimeMs > 0 && skE.effectSummary, 'Iron E skill missing cooldown/effectSummary');
const effChain = gd.getEffectChain(skE.effectId);
assert(effChain.length >= 1, 'Iron E effect chain empty');
const b502 = gd.getBullet(502);
assert(b502 && b502.image, 'Bullet 502 missing');
const buffWeak = gd.getBuff(510802);
assert(buffWeak && buffWeak.persistTimeMs === 3000 && buffWeak.aspect === -1, 'Buff 510802 mismatch');

// Verify buff categorization coverage
const categories = new Set();
for (const bid of [510802, 301403, 510101]) {
  const bf = gd.getBuff(bid);
  if (bf) categories.add(bf.category);
}

// 4. Verify maps across ALL 5 game modes
const testMaps = [
  { id: 4, expectedMode: 'kill', check: (l) => l.killTarget === 25 && l.blocks.length > 0 && l.spawnPoints.camp1.length > 0 && l.spawnPoints.camp2.length > 0 },
  { id: 1, expectedMode: 'kill', check: (l) => l.blocks.length > 0 && l.blockedGrid.size > 0 && l.staticNpcs.length > 0 },
  { id: 10, expectedMode: 'occupy', check: (l) => l.flags.length >= 3 && l.winTarget === 1000 },
  { id: 12, expectedMode: 'base', check: (l) => l.blocks.length > 0 && l.staticNpcs.some((n) => n.isBase) && l.staticNpcs.some((n) => n.isTower) },
  { id: 14, expectedMode: 'base', check: (l) => l.blocks.length > 0 && l.staticNpcs.some((n) => n.isBase) },
  { id: 30, expectedMode: 'death_rounds', check: (l) => l.width > 0 && l.height > 0 },
  { id: 80, expectedMode: 'fun', check: (l) => l.waves.length > 0 && l.createRules.length > 0 },
  { id: 201, expectedMode: 'pve', check: (l) => l.waves.length > 0 && l.createRules.length > 0 },
];
for (const tm of testMaps) {
  const meta = gd.getMap(tm.id);
  assert(meta, `Map ${tm.id} meta missing`);
  assert(meta.modeKey === tm.expectedMode, `Map ${tm.id} modeKey expected ${tm.expectedMode}, got ${meta.modeKey}`);
  const layout = gd.getMapLayout(tm.id);
  assert(layout && tm.check(layout), `Map ${tm.id} layout check failed: blocks=${layout.blocks.length}, flags=${layout.flags.length}, npcs=${layout.staticNpcs.length}, waves=${layout.waves.length}`);
  // Spawn points should be inside map bounds
  for (const sp of [...layout.spawnPoints.camp1, ...layout.spawnPoints.camp2]) {
    assert(sp.x > 0 && sp.x < layout.width && sp.y > 0 && sp.y < layout.height, `Map ${tm.id} spawn out of bounds`);
  }
}

// Verify ALL playable maps load cleanly without throwing
const playable = gd.getAllMaps({ playableOnly: true });
for (const m of playable) {
  const lay = gd.getMapLayout(m.id);
  assert(lay.width > 0 && lay.height > 0 && lay.spawnPoints.camp1.length > 0, `Playable map ${m.id} invalid`);
}

// 5. Verify Shop tabs (all 8 tabs used by Godot client!)
const bagJson = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'public', 'godot', 'a', 'l', 'bag.json'), 'utf8'));
const lobbyJson = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'public', 'godot', 'a', 'l', 'index.json'), 'utf8'));
const tabCounts = {};
for (const gt of [1, 2, 7, 3, 9, 4, 5, 6]) {
  const rows = gd.getShopGoods(gt, 1);
  tabCounts[gt] = rows.length;
  assert(rows.length > 0, `Shop tab gt=${gt} is empty!`);
  for (const g of rows) {
    assert(g.goodsId > 0 && g.price1 > 0 && g.coinType > 0, `Invalid shop good ${g.goodsId}`);
    if (g.goodsType === 2) {
      assert(lobbyJson.tanks[String(g.templateOid)], `Shop tank ${g.templateOid} missing from l/index.json`);
    } else {
      assert(bagJson.items[String(g.templateOid)] || bagJson.more[String(g.templateOid)], `Shop item ${g.templateOid} missing from l/bag.json`);
    }
  }
}
console.log('[test_game_data] Shop tab counts (all verified against Godot bag/lobby catalogs):', tabCounts);
assert(gd.getShopGoodsForTank(10000001).length >= 2, 'Iron Man should have tank + skins in shop');
assert(gd.getShopGoods(2, 100).length > 0, 'Bound coin shop filter should return items');

// 6. Verify NPCs & AI NPCs
const aiSample = gd.getAiNpcTemplate(1108);
assert(aiSample && aiSample.stats && aiSample.stats.hp > 0 && aiSample.stats.attack > 0, 'AI NPC 1108 invalid');
const baseNpc = gd.getMapLayout(12).staticNpcs.find((n) => n.isBase);
assert(baseNpc && baseNpc.hp > 0 && baseNpc.width > 0, 'Map 12 base NPC invalid');

// 7. Verify Misc catalogs
assert(gd.getSprays().length === 10, 'Expected 10 sprays');
assert(gd.getHonors().length >= 940, 'Expected >= 940 honors');
assert(gd.getQuests().length >= 500, 'Expected >= 500 quests');
assert(gd.getTalentTemplates().talents.length === 36, 'Expected 36 talents');
assert(gd.getCommanderSkills().length >= 13, 'Expected >= 13 commander skills');
assert(gd.getBattleExpTable(1).length >= 20, 'Expected >= 20 battle exp levels');
assert(gd.getCharLevelTable().length >= 40, 'Expected >= 40 char levels');
assert(gd.getCrystals().slots.length === 30, 'Expected 30 crystal slots');

// 8. Verify every tank's defaultExternal exists in server/public/godot/a/index.json
//    AND every tank/skin skill exists in skills.json (0 missing skills!)
const assetIndex = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'public', 'godot', 'a', 'index.json'), 'utf8'));
let missingExternals = 0;
let missingSkills = 0;
for (const tk of gd.getAllTanks()) {
  if (!assetIndex.externals[String(tk.defaultExternal)]) {
    missingExternals++;
    console.warn(`  [WARN] Tank ${tk.id} (${tk.name}) defaultExternal ${tk.defaultExternal} missing in a/index.json`);
  }
  const sk = gd.getTankSkills(tk.id);
  for (const sid of sk.all) {
    if (!gd.getSkill(sid)) {
      missingSkills++;
      console.warn(`  [WARN] Tank ${tk.id} (${tk.name}) missing skill ${sid}`);
    }
  }
  for (const skin of gd.getTankSkins(tk.id)) {
    for (const ov of skin.skillOverrides || []) {
      if (ov > 0 && !gd.getSkill(ov)) {
        missingSkills++;
        console.warn(`  [WARN] Tank ${tk.id} skin ${skin.externalId} missing skill ${ov}`);
      }
    }
  }
}
assert(missingExternals === 0, `${missingExternals} tanks have missing defaultExternal in a/index.json`);
assert(missingSkills === 0, `${missingSkills} tank/skin skills missing in skills.json`);

// Verify Kurumi (10000095) passive 370101 fix
const kurumiPassive = gd.getSkill(370101);
assert(kurumiPassive && kurumiPassive.type === 3 && kurumiPassive.name, 'Kurumi passive 370101 missing');

// 9. Verify Phase 2 enriched skill effectSummary fields
const pandaR = gd.getSkill(301401);
assert(pandaR && pandaR.effectSummary.isDash === true && pandaR.effectSummary.dashDistance > 0, 'Panda R dash fields missing');
const ironR = gd.getSkill(363401);
assert(ironR && ironR.effectSummary.projectileBulletId > 0 && ironR.effectSummary.volleyCount >= 1, 'Iron R projectile fields missing');
const summonSkillCount = Object.values(JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'data', 'skills.json'), 'utf8')).skills).filter((s) => s.effectSummary && s.effectSummary.isSummon).length;
const dashSkillCount = Object.values(JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'data', 'skills.json'), 'utf8')).skills).filter((s) => s.effectSummary && s.effectSummary.isDash).length;
const stealthSkillCount = Object.values(JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'data', 'skills.json'), 'utf8')).skills).filter((s) => s.effectSummary && s.effectSummary.isStealth).length;
assert(summonSkillCount > 20 && dashSkillCount > 50, `Expected rich summon/dash counts, got summon=${summonSkillCount}, dash=${dashSkillCount}`);
console.log(`[test_game_data] Enriched skill flags: dash=${dashSkillCount}, summon=${summonSkillCount}, stealth=${stealthSkillCount}`);

// 10. Verify Phase 2 Battle World & Systems tables
assert(stats.sceneItems >= 670, `Expected >= 670 sceneItems, got ${stats.sceneItems}`);
assert(gd.getSceneItem(102) && gd.getSceneItem(102).pickupKind === 'hp', 'SceneItem 102 HP pickup invalid');
assert(gd.getSceneItem(103) && gd.getSceneItem(103).pickupKind === 'shield', 'SceneItem 103 shield pickup invalid');
assert(gd.getSceneItem(108) && gd.getSceneItem(108).pickupKind === 'speed', 'SceneItem 108 speed pickup invalid');
assert(gd.getAirdropPickups().length >= 5, 'Expected >= 5 airdrop pickups');
assert(gd.getAllPortalTemplates().length === 3 && gd.getPortalTemplate(1).alertRange === 72, 'Portal templates invalid');
assert(gd.getAllSoloPve().length >= 50 && gd.getSoloPve(901), 'SoloPve templates invalid');
assert(gd.getCities().length >= 50 && gd.getCity(10100), 'City templates invalid');
assert(gd.getMapDrops(40002).length >= 4, 'World Boss 40002 map drops invalid');
assert(gd.getSecondDrop(301).length > 0 && gd.rollDrop(301).length === 1, 'SecondDrop roll invalid');
assert(gd.getPveBalanceConfig().enemy_hp_multiplier > 0, 'PVE balance config invalid');
assert(gd.getWorldBossMap().width === 1440 && gd.getWorldBossMap().world_boss_spawns.length > 0, 'World Boss map 40002 invalid');

assert(gd.getItemConverts().length >= 500 && gd.getItemConvert(89), 'ItemConverts invalid');
assert(gd.getAllTankSkinChips().length >= 190 && gd.getTankSkinChip(2901001), 'TankSkinChips invalid');
assert(gd.getMysticalShop().length >= 25 && gd.getMysticalShopByTank(10000001), 'MysticalShop invalid');
assert(gd.getTankRentList().length >= 20, 'TankRentList invalid');
assert(gd.getSignInRewards(8).length > 0 && gd.getNewSignInRewards().length > 0, 'SignIn rewards invalid');
assert(gd.getEventsConfig().week.length === 7, 'EventsConfig invalid');
assert(gd.getRouletteRewards().length >= 90 && gd.getFairConfig().wheel, 'Roulette/Fair invalid');
assert(gd.getStages().length >= 80 && gd.getStage(200), 'Stages invalid');
assert(gd.getDailyBattleSettle().length >= 15, 'DailyBattleSettle invalid');
assert(gd.getVipTemplates().length >= 12 && gd.getVipLevel(6), 'VipTemplates invalid');
assert(gd.getAllBoosterTemplates().length >= 370 && gd.getBoosterTemplate(10000) && gd.getBoosterLevels().length >= 100, 'Boosters invalid');
assert(gd.getGuildLevels().length === 9 && gd.getGuildLevel(1).nextCoin === 42000, 'GuildLevels invalid');
assert(gd.getGuildSkills().length >= 200 && gd.getGuildSkill(1100, 1), 'GuildSkills invalid');

// 11. Verify 100% of Shop icons exist directly on disk as valid RIFF/WEBP in server/public/godot/a/
const garageJson = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'public', 'godot', 'a', 'l', 'garage.json'), 'utf8'));
const bagxJson = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'public', 'godot', 'a', 'l', 'bagx.json'), 'utf8'));
const aRoot = path.join(__dirname, '..', 'public', 'godot', 'a');
function isValidWebpFile(fullPath) {
  if (!fs.existsSync(fullPath)) return false;
  const st = fs.statSync(fullPath);
  if (!st.isFile() || st.size <= 12) return false;
  const fd = fs.openSync(fullPath, 'r');
  const buf = Buffer.alloc(12);
  const n = fs.readSync(fd, buf, 0, 12, 0);
  fs.closeSync(fd);
  return n === 12
    && buf[0] === 0x52 && buf[1] === 0x49 && buf[2] === 0x46 && buf[3] === 0x46
    && buf[8] === 0x57 && buf[9] === 0x45 && buf[10] === 0x42 && buf[11] === 0x50;
}
function shopArtExists(rel) {
  const full = path.join(aRoot, rel);
  return rel.endsWith('.webp') ? isValidWebpFile(full) : fs.existsSync(full);
}
let missingShopIcons = 0;
for (const g of gd.getAllShopGoods()) {
  const tid = String(g.templateOid);
  let ok = false;
  if (g.goodsType === 2) {
    const ext = assetIndex.tanks[tid];
    const face = garageJson.faces[String(ext)];
    ok = Boolean(face && shopArtExists(`l/t/${face}.webp`));
  } else if (g.goodsType === 6) {
    const sk = garageJson.skin_items[tid];
    const face = sk && garageJson.faces[String(sk[1])];
    const row = bagJson.items[tid];
    const more = bagJson.more[tid];
    const ikey = (row && row[2]) || (more && more[1]) || '';
    ok = Boolean((face && shopArtExists(`l/t/${face}.webp`)) || (ikey && shopArtExists(`l/it/${ikey}.webp`)));
  } else if (g.goodsType === 8) {
    const orn = bagxJson.ornate && bagxJson.ornate[tid];
    const row = bagJson.items[tid];
    const ikey = (row && row[2]) || '';
    ok = Boolean((orn && shopArtExists(`l/or/${orn}.webp`)) || (ikey && (shopArtExists(`l/or/${ikey}.webp`) || shopArtExists(`l/it/${ikey}.webp`))));
  } else {
    const row = bagJson.items[tid];
    const more = bagJson.more[tid];
    if (row && row[2]) {
      ok = shopArtExists(Number(row[5]) === 4 ? `l/av/${row[2]}.webp` : `l/it/${row[2]}.webp`);
    } else if (more && more[1]) {
      ok = shopArtExists(`l/it/${more[1]}.webp`);
    }
  }
  if (!ok) {
    missingShopIcons++;
    if (missingShopIcons <= 10) {
      console.warn(`  [WARN] Shop good ${g.goodsId} (tid=${tid}, gt=${g.goodsType}) missing art`);
    }
  }
}
assert(missingShopIcons === 0, `Expected 0 missing shop icons, got ${missingShopIcons}`);
console.log(`[test_game_data] Shop icon audit: ${gd.getAllShopGoods().length}/${gd.getAllShopGoods().length} icons/portraits verified on disk (0 missing)!`);

// 12. Verify Phase 3 Tank Kits, Cosmic Maps & Final Official XML Tables
assert(gd.getAllTankKits().length === 95, `Expected 95 playable tank kits (ghost stub 10000116 removed), got ${gd.getAllTankKits().length}`);
const kitIron = gd.getTankKit(10000001);
assert(kitIron && kitIron.archetype === 'artillery_beam' && kitIron.slotBehaviors['2'].beam && kitIron.slotBehaviors['2'].beam.enabled, 'Iron Man kit invalid');
const kitAssassin = gd.getTankKit(10000048);
assert(kitAssassin && kitAssassin.archetype === 'assassin_stealth' && kitAssassin.slotBehaviors['1'].stealth.enabled && kitAssassin.slotBehaviors['2'].recastSwap.swapSkillId === 322311, 'Assassin kit invalid');
const kitSpider = gd.getTankKit(10000008);
assert(kitSpider && kitSpider.slotBehaviors['2'].hook && kitSpider.slotBehaviors['2'].hook.enabled, 'Spider Man hook kit invalid');
const kitKurumi = gd.getTankKit(10000095);
assert(kitKurumi && kitKurumi.slotBehaviors['10'].summon && kitKurumi.slotBehaviors['10'].summon.npcId === 370402, 'Kurumi clone kit invalid');
const kitChopper = gd.getTankKit(10000029);
assert(kitChopper && kitChopper.slotBehaviors['1'].heal && kitChopper.slotBehaviors['1'].heal.teamAoe, 'Chopper heal kit invalid');
const kitHulk = gd.getTankKit(10000034);
assert(kitHulk && kitHulk.slotBehaviors['2'].transform && kitHulk.slotBehaviors['2'].transform.enabled, 'Hulk transform kit invalid');

assert(gd.getCosmicMaps().length === 30, 'Expected 30 Cosmic maps');
const cosmic1 = gd.getMap(7001);
const cosmic1Layout = gd.getMapLayout(7001);
assert(cosmic1 && cosmic1.cosmicFloor === 1 && cosmic1.baseMapId === 504 && cosmic1.modeKey === 'cosmic', 'Cosmic 7001 meta invalid');
assert(cosmic1Layout && cosmic1Layout.cosmicFloor === 1 && cosmic1Layout.baseMapId === 504 && cosmic1Layout.width > 0, 'Cosmic 7001 layout invalid');
for (let f = 1; f <= 30; f++) {
  const lay = gd.getMapLayout(7000 + f);
  assert(lay && lay.cosmicFloor === f && lay.width > 0 && lay.spawnPoints.camp1.length > 0, `Cosmic floor ${f} invalid`);
}

assert(gd.getMapOutputItems(4011).length >= 20, 'MapOutputItems 4011 invalid');
assert(gd.getGuildBossTemplates().length >= 1 && gd.getGuildBossTemplate(6666), 'GuildBossTemplate invalid');
assert(gd.getTankSoulConfig().skills.length >= 20 && gd.getTankSoulConfig().combines.length >= 3, 'TankSoulConfig invalid');
assert(gd.getRareTanks().length >= 15, 'RareTanks invalid');
assert(gd.getFundRewards().length >= 30, 'FundRewards invalid');
assert(gd.getYCards().length >= 8 && gd.getYCardLevels(1).length >= 5, 'YCards invalid');
assert(gd.getChatFilters().length >= 10 && gd.filterChatText('hello ban hack world').includes('***'), 'ChatFilter invalid');
assert(Object.keys(gd.getAllSystemTips()).length >= 700, 'SystemTips invalid');
assert(gd.getMasterConditions().length >= 10 && gd.getSocialAwards().length >= 10 && gd.getSocialAward(100), 'Master/SocialAward invalid');
assert(gd.getActivities().length >= 20 && gd.getActivity(8), 'Activities invalid');

// 13. Verify Phase 4 Unified RPG Stat Calculator, Chest/Box Roller, Commander Q Skills & #56 Parity Fixes
// 13a. Authentic MP=0 on cooldown-only tanks vs real MP/Energy tanks
for (const noMpTid of [10000001, 10000002, 10000003, 10000019, 10000029]) {
  const st = gd.getTankStats(noMpTid, 1, 0);
  assert(st.mp === 0 && st.maxMp === 0 && st.mpRecover === 0, `Cooldown tank ${noMpTid} should have mp=0, got mp=${st.mp}, rec=${st.mpRecover}`);
}
const spiderSt = gd.getTankStats(10000008, 1, 0);
assert(spiderSt.mp === 100 && spiderSt.mpRecover === 10 && spiderSt.mpRecInterv === 1000, `Spider Man MP mismatch: ${JSON.stringify(spiderSt)}`);
const peaSt = gd.getTankStats(10000033, 1, 0);
assert(peaSt.mp === 200 && peaSt.mpRecover === 5, `Pea Shooter MP mismatch: ${JSON.stringify(peaSt)}`);
const rageSt = gd.getTankStats(10000062, 1, 0);
assert(rageSt.mp === 200 && rageSt.mpRecover === -5 && rageSt.mpRecInterv === 600, `Tank 10000062 negative rage decay mismatch: ${JSON.stringify(rageSt)}`);
const mpZeroRecSt = gd.getTankStats(10000111, 1, 0);
assert(mpZeroRecSt.mp === 150 && mpZeroRecSt.mpRecover === 0, `Tank 10000111 MP mismatch: ${JSON.stringify(mpZeroRecSt)}`);

// 13b. Strengthen adds nAttackValue to BOTH attack and egAttack (combat_data.py:89-90)
const atkDeltaPhys = ironLv5Stth.attack - ironLv5.attack;
const atkDeltaEg = ironLv5Stth.egAttack - ironLv5.egAttack;
assert(atkDeltaPhys > 0 && atkDeltaPhys === atkDeltaEg, `Strengthen must boost both attack (${atkDeltaPhys}) and egAttack (${atkDeltaEg}) equally`);

// 13c. RPG Stat Calculator: skin milestones, guild passives (slots 5..8 only + PVE 2x), helper (exact boosters.py + PVP exclusion)
const baseStats = gd.computeTankBattleStats({ m_tpltId: 10000001, m_level: 5, m_stthLevel: 0 }, {});
assert(baseStats.mp === 0 && baseStats.maxMp === 0, 'Iron Man computeTankBattleStats must preserve mp=0');
const fullProg = {
  ownedSkins: [10121, 10126],
  wornExternalId: 10126,
  crystals: [5650309, 5610101, 5650208, 5650311, 5650209],
  talentPage: { talentTree: [{ nTalentId: 10101, nLevel: 5 }, { nTalentId: 10301, nLevel: 5 }] },
  guildSkills: [
    { slot: 0, skillId: 1300, level: 9 }, // Unequipped: MUST be ignored
    { slot: 4, skillId: 1100, level: 9 }, // Active Q: MUST be ignored
    { slot: 5, skillId: 1200, level: 5 }, // Passive HP%
    { slot: 6, skillId: 1600, level: 5 }, // Passive PhysAtk%
    { slot: 7, skillId: 2800, level: 5 }, // Passive Speed
    { slot: 8, skillId: 2100, level: 5 }, // Passive PhysPen (pct + flat)
  ],
  helper: { templateId: 4100000, level: 15, upLevel: 5, rank: 2 },
};
const pvpStats = gd.computeTankBattleStats({ m_tpltId: 10000001, m_level: 5, m_stthLevel: 5, m_externalId: 10126 }, { ...fullProg, isPve: false });
const pveStats = gd.computeTankBattleStats({ m_tpltId: 10000001, m_level: 5, m_stthLevel: 5, m_externalId: 10126 }, { ...fullProg, isPve: true });
const fullStats = gd.computeTankBattleStats({ m_tpltId: 10000001, m_level: 5, m_stthLevel: 5, m_externalId: 10126 }, fullProg);
assert(fullStats.hp > baseStats.hp, `Expected RPG hp (${fullStats.hp}) > base (${baseStats.hp})`);
assert(fullStats.attack > baseStats.attack, `Expected RPG attack (${fullStats.attack}) > base (${baseStats.attack})`);
assert(fullStats.armor > baseStats.armor, `Expected RPG armor (${fullStats.armor}) > base (${baseStats.armor})`);
assert(fullStats.speed > baseStats.speed, `Expected RPG speed (${fullStats.speed}) > base (${baseStats.speed})`);
assert(fullStats.critRate > baseStats.critRate, `Expected RPG critRate (${fullStats.critRate}) > base (${baseStats.critRate})`);
assert(fullStats.combatPower > baseStats.combatPower, `Expected combatPower (${fullStats.combatPower}) > base (${baseStats.combatPower})`);
assert(pvpStats.breakdown.guildSkills.count === 4, `Expected 4 equipped guild passives (ignoring slot 0 & 4), got ${pvpStats.breakdown.guildSkills.count}`);
assert(pvpStats.breakdown.guildSkills.pct.armor === 0, 'Unequipped slot 0 armor guild skill must NOT apply');
assert(pvpStats.breakdown.helper.appliedToBattle === false && pveStats.breakdown.helper.appliedToBattle === true, 'Helper must apply in PVE and be excluded in PVP');
assert(pveStats.hp > pvpStats.hp && pveStats.attack > pvpStats.attack, `Expected PVE stats (${pveStats.hp}/${pveStats.attack}) > PVP stats (${pvpStats.hp}/${pvpStats.attack})`);
assert(pveStats.breakdown.guildSkills.pct.hp > pvpStats.breakdown.guildSkills.pct.hp, 'Expected PVE guild passive HP% > PVP guild passive HP%');
// Verify exact helper formula (boosters.py:181-203)
const hCalc = gd.computeHelperStats({ templateId: 4100000, level: 15, upLevel: 5, rank: 2 });
assert(hCalc.active && hCalc.hp > 0 && hCalc.attack > 0 && hCalc.score > 1000, `Helper calc invalid: ${JSON.stringify(hCalc)}`);
// Verify all-4-quality skin collection triggers born_buff 10200629 without corrupting armor
const ironAllSkinExts = gd.getTankSkins(10000001).map((s) => s.externalId);
const allSkinStats = gd.computeTankBattleStats({ m_tpltId: 10000001, m_level: 5, m_stthLevel: 0 }, { ownedSkins: ironAllSkinExts });
assert(allSkinStats.armor < 5000, `Skin born_buff 10200629 must NOT corrupt armor, got ${allSkinStats.armor}`);
assert(allSkinStats.breakdown.skins.pct.hp > 0 && allSkinStats.breakdown.skins.pct.attack > 0, 'Skin collection % bonuses missing');
console.log(`[test_game_data] RPG Stat Calculator: Iron Man base HP=${baseStats.hp}/Atk=${baseStats.attack}/MP=${baseStats.mp} -> PVP HP=${pvpStats.hp}/Atk=${pvpStats.attack} -> PVE HP=${pveStats.hp}/Atk=${pveStats.attack}/CP=${pveStats.combatPower}`);

// Box / Chest / Card Roller
const presentRes = gd.openItemBox(2001324); // ItemPresentTemplate fixed gift box
assert(presentRes.ok && presentRes.items.length >= 2, 'Present box 2001324 failed');
const shopBoxRes = gd.openItemBox(2005001); // Shop egg box
assert(shopBoxRes.ok && (shopBoxRes.items.length > 0 || shopBoxRes.tanks.length > 0), 'Shop egg box 2005001 failed');
const randBoxRes = gd.openItemBox(8000111); // Random SecondDrop box
assert(randBoxRes.ok && (randBoxRes.items.length > 0 || randBoxRes.tanks.length > 0), 'Random box 8000111 failed');
const choiceRes = gd.openItemBox(3206016, 1); // Choice box pickIndex=1
assert(choiceRes.ok && choiceRes.choices.length >= 2 && choiceRes.items.length === 1, 'Choice box 3206016 failed');
const tankCardRes = gd.openItemBox(2000044); // Permanent tank card
assert(tankCardRes.ok && tankCardRes.tanks.length === 1 && tankCardRes.tanks[0].tankId === 10000065, 'Tank card 2000044 failed');
const voucherRes = gd.openItemBox(2004227); // 300 xu khóa
assert(voucherRes.ok && voucherRes.silver === 300, 'Coin voucher 2004227 failed');
const expCardRes = gd.openItemBox(2500001); // 50 EXP card
assert(expCardRes.ok && expCardRes.exp === 50, 'EXP card 2500001 failed');

// Commander & Guild Q Skills (Lv1..9 + packed (groupId << 4) | level)
const allCmd = gd.getAllCommanderSkills();
assert(allCmd.length >= 15, `Expected >= 15 enriched commander/guild Q skills, got ${allCmd.length}`);
const defCmd = gd.getDefaultCommanderSkill();
assert(defCmd && defCmd.comSkillId === 1100 && defCmd.skillId === 510101 && defCmd.qEffect === 'heal_haste', 'Default commander skill invalid');
const cmdLv9 = gd.getCommanderSkill(1100, 9);
const cmdPackedLv9 = gd.getCommanderSkill((1100 << 4) | 9);
assert(cmdLv9 && cmdLv9.skillId === 510109 && cmdLv9.coolTimeMs === 60000 && cmdLv9.coolTimeMs < defCmd.coolTimeMs, `Commander Lv9 mismatch: ${JSON.stringify(cmdLv9)}`);
assert(cmdPackedLv9 && cmdPackedLv9.skillId === 510109 && cmdPackedLv9.coolTimeMs === 60000, 'Packed (group<<4)|level commander lookup failed');
const blinkCmd = gd.getCommanderSkill(3000);
const blinkBySkill = gd.getCommanderSkill(511001);
assert(blinkCmd && blinkBySkill && blinkCmd.qEffect === 'blink' && blinkBySkill.qEffect === 'blink', 'Flash/Blink Q skill invalid');
const cleanseCmd = gd.getCommanderSkill(2300);
assert(cleanseCmd && cleanseCmd.qEffect === 'cleanse' && cleanseCmd.useInStun === 1, 'Cleanse Q skill invalid');

// 14. Verify Phase 5 Progression Curves, Tank Chip Convert, Welfare Helpers, Destructible/Explosive NPCs & Deep 96-Tank Kits
// 14a. CharLevel & MilitaryRank & ELO Promotion helpers
assert(gd.getExpForCharLevel(0) === 150 && gd.getExpForCharLevel(1) === 350 && gd.getExpForCharLevel(40) === -1, 'getExpForCharLevel mismatch');
const lv1Info = gd.getCharLevelForExp(100);
const lv2Info = gd.getCharLevelForExp(350);
const lvMaxInfo = gd.getCharLevelForExp(50000000);
assert(lv1Info.level === 1 && lv1Info.expInLevel === 100 && lv1Info.nextNeedExp === 350, `CharLv1 mismatch: ${JSON.stringify(lv1Info)}`);
assert(lv2Info.level === 2 && lv2Info.expInLevel === 0 && lv2Info.nextNeedExp === 550, `CharLv2 mismatch: ${JSON.stringify(lv2Info)}`);
assert(lvMaxInfo.level === 40 && lvMaxInfo.isMax === true, `CharLvMax mismatch: ${JSON.stringify(lvMaxInfo)}`);

const mil1 = gd.getMilitaryRankForExp(0);
const mil3 = gd.getMilitaryRankForExp(250);
const milStars = gd.getMilitaryRankForStars(510);
assert(mil1.milLevel === 1 && mil3.milLevel >= 3, `MilitaryRankForExp mismatch: ${JSON.stringify([mil1, mil3])}`);
assert(milStars.rankId === 40, `MilitaryRankForStars max mismatch: ${JSON.stringify(milStars)}`);

const secBronze = gd.getPvpSectionForElo(1000);
const secDiamond = gd.getPvpSectionForElo(1620);
const secCommander = gd.getPvpSectionForElo(1850);
const secLegend = gd.getPvpSectionForElo(2300);
assert(secBronze.sectionId === 1 && secBronze.tier === 1 && secBronze.seasonRewards.golden > 0, 'Bronze section invalid');
assert(secDiamond.sectionId === 13 && secDiamond.tier === 5, `Diamond section invalid: ${JSON.stringify(secDiamond)}`);
assert(secCommander.sectionId === 17 && secLegend.sectionId === 18, `High ELO sections invalid: ${JSON.stringify([secCommander, secLegend])}`);

// 14b. Tank Chip & Convert Recipes
const ironChip = gd.getChipForTank(10000001);
const ironRecipe = gd.getTankConvertRecipe(10000001);
const gokuRecipe = gd.getTankConvertRecipe(10000042);
const kurumiRecipe = gd.getTankConvertRecipe(10000095);
assert(ironChip && ironChip.chipId === 2003217, `Iron Man chip mismatch: ${JSON.stringify(ironChip)}`);
assert(ironRecipe && ironRecipe.convertId === 49000001 && ironRecipe.chipCount === 100 && !ironRecipe.synthetic, 'Iron Man convert recipe mismatch');
assert(gokuRecipe && gokuRecipe.chipId === 2003209 && gokuRecipe.newItemId === 2000016, 'Goku convert recipe mismatch');
assert(kurumiRecipe && kurumiRecipe.chipId > 0 && kurumiRecipe.chipCount === 100, 'Kurumi fallback convert recipe mismatch');

// 14c. Welfare / Fair / Giftcodes / First-Charge / Growth Fund / Monthly Card
const fairAwards = gd.getFairAwards();
assert(fairAwards.codeAwardId === 900001 && fairAwards.awards.length >= 3 && fairAwards.stages.length === 5 && fairAwards.limitAwards.length >= 60, 'getFairAwards invalid');
const gcList = gd.getGiftCodes();
const gc2026 = gd.getGiftCode('bangbang2026');
const gcTankAll = gd.getGiftCode('TANKALL');
assert(gcList.length >= 5 && gc2026 && gc2026.cash === 10000 && gcTankAll && gcTankAll.unlockAllTanks === true, 'getGiftCodes invalid');
const firstChg = gd.getFirstChargeAward();
assert(firstChg.awardId === 1400 && firstChg.items.length === 4 && firstChg.accumAwards.length >= 8, 'getFirstChargeAward invalid');
const growthFund = gd.getGrowthFundRewards();
assert(growthFund.price === 999 && growthFund.quests.length === 8 && growthFund.dailyRewards.length >= 30, 'getGrowthFundRewards invalid');
const monthlyCard = gd.getMonthlyCardConfig();
assert(monthlyCard.cardId === 2600008 && monthlyCard.dailyCash === 100 && monthlyCard.durationDays === 30 && monthlyCard.yCards.length >= 8, 'getMonthlyCardConfig invalid');

// 14d. Destructible, Explosive & Heal Station NPC classification (+ propagation to getMapLayout)
const tntBarrel = gd.getNpcTemplate(1110);
const fuelBarrel = gd.getNpcTemplate(5033);
const repairBox = gd.getNpcTemplate(1008);
assert(tntBarrel && tntBarrel.isExplosive && tntBarrel.isObstacle && tntBarrel.deathDamage === 500 && tntBarrel.deathRadius === 144, `Explosive 1110 mismatch: ${JSON.stringify(tntBarrel)}`);
assert(fuelBarrel && fuelBarrel.isExplosive && fuelBarrel.deathDamage === 300 && fuelBarrel.deathRadius === 144, `Explosive 5033 mismatch: ${JSON.stringify(fuelBarrel)}`);
assert(repairBox && repairBox.isHealStation && !repairBox.isExplosive && repairBox.healRadius === 144, `Heal station 1008 mismatch: ${JSON.stringify(repairBox)}`);
const map4Static = gd.getMapLayout(4).staticNpcs;
assert(map4Static.some((n) => n.isObstacle && n.isDestructible), 'Map 4 should expose destructible obstacle staticNpcs');

// 14e. Deep 96-Tank Kits covering all 6 Phase 5 mechanics
const allKits = gd.getAllTankKits();
const countMech = (field) => allKits.filter((k) => Object.values(k.slotBehaviors).some((b) => b[field] && b[field].enabled)).length;
const mechCounts = {
  windwall: countMech('windwall'),
  vortex: countMech('vortex'),
  chainLightning: countMech('chainLightning'),
  rewind: countMech('rewind'),
  multiClone: countMech('multiClone'),
  execute: countMech('execute'),
};
console.log('[test_game_data] Phase 5 96-Tank advanced mechanic coverage:', mechCounts);
assert(mechCounts.windwall >= 6, `Expected >= 6 windwall tanks, got ${mechCounts.windwall}`);
assert(mechCounts.vortex >= 10, `Expected >= 10 vortex tanks, got ${mechCounts.vortex}`);
assert(mechCounts.chainLightning >= 8, `Expected >= 8 chainLightning tanks, got ${mechCounts.chainLightning}`);
assert(mechCounts.rewind >= 4, `Expected >= 4 rewind tanks, got ${mechCounts.rewind}`);
assert(mechCounts.multiClone >= 10, `Expected >= 10 multiClone tanks, got ${mechCounts.multiClone}`);
assert(mechCounts.execute >= 15, `Expected >= 15 execute tanks, got ${mechCounts.execute}`);
assert(gd.getTankKit(10000039).slotBehaviors['1'].chainLightning.maxBounces === 4, 'Thor chainLightning invalid');
assert(gd.getTankKit(10000097).slotBehaviors['2'].vortex.pullStrength >= 80, 'Magneto vortex invalid');
assert(gd.getTankKit(10000113).slotBehaviors['2'].rewind.healLostHpRatio === 0.5, 'Time Goddess rewind invalid');
assert(gd.getTankKit(10000122).slotBehaviors['10'].windwall.enabled === true, 'Prism windwall invalid');
assert(gd.getTankKit(10000056).slotBehaviors['2'].execute.thresholdRatio === 0.3, 'Quan Cong execute invalid');
assert(gd.getTankKit(10000095).slotBehaviors['10'].multiClone.count === 2, 'Kurumi multiClone invalid');

// 15. Verify Phase 6 SystemTip XML, Territory War, PVE Chapters 1-9 Scripts, Special Map Hazards & Kit Status Flags
// 15a. SystemTip XML (Tip 165 Territory Rules) & Territory 15-Castle Config
const tipXml = gd.getSystemTipXml();
assert(typeof tipXml === 'string' && tipXml.includes('<iId>165</iId>') && tipXml.includes('<szContent>'), 'getSystemTipXml missing Tip 165');
assert(gd.getSystemTip(165) && gd.getSystemTip(165).content.length > 20, 'getSystemTip(165) invalid');
const terrCfg = gd.getTerritoryConfig();
assert(terrCfg && terrCfg.roomType === 12 && terrCfg.warQuestId === 1200 && terrCfg.castles.length === 15, 'Territory config invalid');
const expectedLevels = [0, 6, 5, 5, 4, 4, 4, 4, 3, 2, 2, 3, 3, 2, 2, 3];
const expectedUps = [0, 0, 1, 1, 2, 3, 2, 3, 4, 4, 6, 6, 5, 5, 7, 7];
for (const c of terrCfg.castles) {
  assert(c.level === expectedLevels[c.slot], `Territory slot ${c.slot} level mismatch`);
  assert(c.up === expectedUps[c.slot], `Territory slot ${c.slot} up mismatch`);
  assert(c.requestMapId === 1201000 + c.slot && gd.getMapLayout(c.battleMapId).width > 0, `Territory slot ${c.slot} map invalid`);
}
assert(gd.getTerritoryCastle(1201001).slot === 1 && gd.getTerritoryCastle(15).slot === 15, 'getTerritoryCastle invalid');

// 15b. PVE Chapters 1-9 Scripts (all 49 Normal + all 44 Hard aliases = 93 total!)
const allPveScripts = gd.getAllPveMapScripts();
assert(allPveScripts.length === 49, `Expected 49 canonical PVE scripts, got ${allPveScripts.length}`);
const pve201 = gd.getPveMapScript(201);
const pve5211 = gd.getPveMapScript(5211); // Hard alias for 211
const pve32602 = gd.getPveMapScript(32602); // Hard alias for 31602
assert(pve201 && pve201.chapter === 1 && pve201.primaryBossId === 1120 && pve201.zones.length === 4 && pve201.waves.length === 4 && pve201.talks.all.length >= 2, 'PVE 201 script invalid');
assert(pve5211 && pve5211.isHard === true && pve5211.canonicalMapId === 211 && pve5211.difficultyScale > 1.0 && pve5211.primaryBossId === 614, 'Hard PVE 5211 alias invalid');
assert(pve32602 && pve32602.isHard === true && pve32602.canonicalMapId === 31602 && pve32602.primaryBossId === 3160211, 'Hard PVE 32602 alias invalid');
for (const ps of allPveScripts) {
  assert(ps.primaryBossId > 0 && ps.waves.length >= 1 && ps.bossPhases.length === 2, `PVE script ${ps.mapId} incomplete`);
}
// Verify normalized tag 8 zones + tag 9 npcCreateRules on getMapLayout(201)
const lay201 = gd.getMapLayout(201);
assert(lay201.zones.length === 4 && lay201.zones[0].x2 > lay201.zones[0].x1 && Array.isArray(lay201.npcCreateRules), 'Map 201 normalized zones/rules invalid');

// 15c. Special Map Hazards (all 9 classic maps: 1, 17, 18, 20, 21, 35, 36, 40, 170)
const hz1 = gd.getMapHazards(1);
const hz17 = gd.getMapHazards(17);
const hz18 = gd.getMapHazards(18);
const hz20 = gd.getMapHazards(20);
const hz21 = gd.getMapHazards(21);
const hz35 = gd.getMapHazards(35);
const hz36 = gd.getMapHazards(36);
const hz40 = gd.getMapHazards(40);
const hz170 = gd.getMapHazards(170);
assert(hz1 && hz1.type === 'maya' && hz1.spiderNests.length === 2 && hz1.gateLinks.length >= 4, 'Map 1 Maya hazards invalid');
assert(hz17 && hz17.type === 'fastfood' && hz17.mascots.length === 2 && hz17.mascots[0].healRadius === 216, 'Map 17 Fastfood hazards invalid');
assert(hz18 && hz18.type === 'totems' && hz18.totems.length === 2 && hz18.respawnMs === 30000, 'Map 18 Totems hazards invalid');
assert(hz20 && hz20.type === 'escort' && hz20.escorts.length === 2 && hz20.escorts[0].route.length >= 2, 'Map 20 Cow hazards invalid');
assert(hz21 && hz21.type === 'lightning' && hz21.energyPillars.length === 2 && hz21.electricTowers.length === 2 && hz21.energyPillarReach === 60, 'Map 21 Lightning hazards invalid');
assert(hz35 && hz35.type === 'portals' && hz35.oneWay === true && hz35.portals.length === 4, 'Map 35 Portal hazards invalid');
assert(hz36 && hz36.type === 'escort' && hz36.escorts.length === 2 && hz36.barns.length === 2, 'Map 36 Minecart hazards invalid');
assert(hz40 && hz40.type === 'death_city' && hz40.portals.length === 2 && hz40.vents.radius === 120 && hz40.radiation.safeRadius === 300, 'Map 40 Death City hazards invalid');
assert(hz170 && hz170.type === 'quicksand' && hz170.tornadoes.length === 4 && hz170.liftBuffId === 10400191 && hz170.guardBuffId === 10400196, 'Map 170 Quicksand/Tornado hazards invalid');

// 15d. Phase 6 Tank Kit Status Flags & Battle Status Constants
const stConst = gd.getBattleStatusConstants();
assert(stConst.BUFF_REVERSAL.includes(319311) && stConst.BUFF_DISAPPEAR.includes(310302) && stConst.NO_COLLIDE.includes(322304) && stConst.TORNADO_LIFT === 10400191 && stConst.ENERGY_PILLAR_REACH === 60, 'getBattleStatusConstants invalid');
const p6Counts = {
  reversal: countMech('reversal'),
  disappear: countMech('disappear'),
  noCollide: countMech('noCollide'),
  tornadoLift: countMech('tornadoLift'),
  energyPillar: countMech('energyPillar'),
  killReset: allKits.filter((k) => k.killResetSlot === 1).length,
};
console.log('[test_game_data] Phase 6 96-Tank status/kit flag coverage:', p6Counts);
assert(p6Counts.reversal >= 8 && p6Counts.disappear >= 10 && p6Counts.noCollide >= 15 && p6Counts.tornadoLift >= 5 && p6Counts.energyPillar >= 4 && p6Counts.killReset >= 8, `Phase 6 kit flag coverage too low: ${JSON.stringify(p6Counts)}`);
assert(gd.getTankKit(10000078).killResetSlot === 1 && gd.getTankKit(10000096).killResetSlot === 1 && gd.getTankKit(10000048).killResetSlot === 1, 'Kill-reset assassin kits invalid');
assert(gd.getTankKit(10000045).slotBehaviors['2'].reversal.buffId === 319311, 'SpongeBob reversal buffId mismatch');
assert(gd.getTankKit(10000058).slotBehaviors['10'].reversal.buffId === 10001381, 'Medusa reversal buffId mismatch');

// 16. Verify Phase 7 Recovered RIFF/WEBP Assets, live.json Hygiene & 0 Chinese Shop Descriptions
for (const rel of [
  'l/t/simayi_pf01.webp',
  'l/t/longtaizi_pf01.webp',
  'l/t/dabai05_white_v1.webp',
  'l/t/leishen_pf02_garage_v2.webp',
  'l/t/renyu_pf01.webp',
  'l/t/yinghen_sss01.webp',
  'l/h/boy021.webp',
  'l/h/boy044.webp',
  'l/h/girl003.webp',
  'l/or/springFestival_2016.webp',
]) {
  assert(isValidWebpFile(path.join(aRoot, rel)), `Phase 7 asset missing or invalid RIFF/WEBP: ${rel}`);
}
let missingGarageFaces = 0;
for (const face of new Set(Object.values(garageJson.faces || {}))) {
  if (face && !isValidWebpFile(path.join(aRoot, 'l', 't', `${face}.webp`))) missingGarageFaces++;
}
assert(missingGarageFaces === 0, `Expected 0 missing garage faces in a/l/t/, got ${missingGarageFaces}`);

const liveJson = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'public', 'godot', 'lv', 'live.json'), 'utf8'));
assert(liveJson.v === 1 && /^[0-9a-fA-F]{12}$/.test(liveJson.rev), 'live.json header invalid');
assert(Array.isArray(liveJson.files) && liveJson.files.length === 0, 'live.json files must be empty');
assert(Object.keys(liveJson.sums || {}).length === 0, 'live.json sums must be empty');
assert(Object.keys(liveJson.anim || {}).length === 0, 'live.json anim must be empty');
assert(!Object.values(liveJson.items || {}).includes(null), 'live.json items contains null tombstone');
assert(!Object.values(liveJson.more || {}).includes(null), 'live.json more contains null tombstone');
assert(!Object.values(liveJson.items || {}).some((r) => Array.isArray(r) && r[2] === ''), 'live.json items contains empty icon override');

const CJK_RE = /[\u4e00-\u9fff]/;
const badShopVi = gd.getAllShopGoods().filter((g) => CJK_RE.test(String(g.name || '')) || CJK_RE.test(String(g.desc || '')));
assert(badShopVi.length === 0, `Expected 0 raw Chinese shop goods, got ${badShopVi.length}: ${badShopVi.slice(0, 5).map((g) => g.goodsId).join(',')}`);
console.log(`[test_game_data] Phase 7 verified: 0 missing garage faces, valid RIFF/WEBP, clean live.json, 0 Chinese descs across ${gd.getAllShopGoods().length} shop goods!`);

// 17. Verify Phase 8 Honors (126/126), Bag Items (0 missing), Big Portraits (11/11), Rank Fallback & Zero User-Visible CJK
const honorKeys = new Set(Object.values(bagJson.honors || {}).map((r) => (Array.isArray(r) ? String(r[2] || '').trim() : '')).filter(Boolean));
assert(honorKeys.size === 126, `Expected 126 unique honor keys, got ${honorKeys.size}`);
for (const hk of honorKeys) {
  assert(isValidWebpFile(path.join(aRoot, 'l', 'hn', `${hk}.webp`)), `Missing or invalid honor badge: l/hn/${hk}.webp`);
}
const bigList = Array.isArray(garageJson.big) ? garageJson.big : Object.keys(garageJson.big || {});
assert(bigList.length === 11, `Expected 11 garage big portraits, got ${bigList.length}`);
for (const bk of bigList) {
  assert(isValidWebpFile(path.join(aRoot, 'l', 'tb', `${bk}.webp`)), `Missing or invalid big portrait: l/tb/${bk}.webp`);
}
let missingBagIcons = 0;
for (const row of Object.values(bagJson.items || {})) {
  if (!Array.isArray(row) || row.length < 3 || Number(row[5] || 0) === 4) continue;
  const ic = String(row[2] || '').trim();
  if (ic && !isValidWebpFile(path.join(aRoot, 'l', 'it', `${ic}.webp`))) missingBagIcons++;
}
for (const row of Object.values(bagJson.more || {})) {
  if (!Array.isArray(row) || row.length < 2) continue;
  const ic = String(row[1] || '').trim();
  if (ic && !isValidWebpFile(path.join(aRoot, 'l', 'it', `${ic}.webp`))) missingBagIcons++;
}
assert(missingBagIcons === 0, `Expected 0 missing l/bag.json item icons, got ${missingBagIcons}`);
assert(gd.getMilitaryRankForStars(0).name === 'Binh Nhì', `Expected Vietnamese military rank Binh Nhì, got ${gd.getMilitaryRankForStars(0).name}`);

function hasAnyCjk(obj, skipKeys) {
  if (typeof obj === 'string') return CJK_RE.test(obj);
  if (Array.isArray(obj)) return obj.some((v) => hasAnyCjk(v, skipKeys));
  if (obj && typeof obj === 'object') {
    for (const [k, v] of Object.entries(obj)) {
      if (skipKeys.has(k)) continue;
      if (hasAnyCjk(v, skipKeys)) return true;
    }
  }
  return false;
}
for (const [label, fpath, skip] of [
  ['a/l/ainpc.json', path.join(aRoot, 'l', 'ainpc.json'), new Set()],
  ['a/l/helper.json', path.join(aRoot, 'l', 'helper.json'), new Set()],
  ['a/l/bagx.json', path.join(aRoot, 'l', 'bagx.json'), new Set()],
  ['a/l/bag.json', path.join(aRoot, 'l', 'bag.json'), new Set()],
  ['server/data/misc.json', path.join(__dirname, '..', 'data', 'misc.json'), new Set(['nameZh'])],
  ['server/data/systems.json', path.join(__dirname, '..', 'data', 'systems.json'), new Set(['nameZh', 'chatFilters'])],
]) {
  assert(!hasAnyCjk(JSON.parse(fs.readFileSync(fpath, 'utf8')), skip), `Found unexpected raw CJK in ${label}`);
}
console.log(`[test_game_data] Phase 8 verified: ${honorKeys.size}/126 honors, ${bigList.length}/11 big portraits, 0 missing bag icons, Binh Nhì rank, 0 user-visible CJK!`);

// 18. Verify Phase 9 Skin Custom Normal Bullets (111+), 32 Tứ Linh/Chu Du Skill FX & Stub Cleanup
assert(gd.getTank(10000116) === null, 'Ghost stub tank 10000116 must be excluded from tanks.json');
assert(gd.getAllTanks().every((t) => !(t.skills.every((s) => s === 0) && !t.bulletSkillId)), 'Found empty stub tank in tanks.json');
const tanksRaw = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'data', 'tanks.json'), 'utf8'));
assert(!tanksRaw.skinSkillOverrides['10614'], 'Invalid skinSkillOverrides["10614"] must be removed');
assert(!tanksRaw.skinNormalBullets['10614'], 'Invalid skinNormalBullets["10614"] must be removed');

// Verify 111 skins override slot 0 normal bullet cleanly via getTankSkills(tid, ext)
let distinctNormalOverrides = 0;
for (const tk of gd.getAllTanks()) {
  for (const sk of tk.skins || []) {
    const ext = sk.externalId;
    const skSkills = gd.getTankSkills(tk.id, ext);
    if (sk.normalBulletSkillId && sk.normalBulletSkillId !== tk.bulletSkillId) {
      assert(skSkills.normal === sk.normalBulletSkillId && skSkills.bySlot[0] === sk.normalBulletSkillId, `Skin ${ext} normal bullet override mismatch`);
      distinctNormalOverrides++;
    }
  }
}
assert(distinctNormalOverrides >= 111, `Expected >= 111 skins with custom normal-attack bullets, got ${distinctNormalOverrides}`);

const spotlightNormalBullets = [
  [10000059, 1264, 627010],
  [10000008, 10141, 303600],
  [10000008, 10142, 403100],
  [10000030, 10153, 401100],
  [10000035, 10172, 402100],
  [10000038, 10181, 623100],
  [10000038, 10380, 923100],
  [10000040, 10400, 914100],
  [10000060, 10508, 411100],
  [10000059, 10912, 934010],
  [10000110, 10913, 985100],
  [10000115, 10914, 991100],
  [10000099, 10915, 974100],
  [10000096, 10929, 971100],
  [10000112, 10930, 976100],
  [10000112, 10931, 977100],
  [10000112, 10932, 978100],
];
for (const [tid, ext, expectedNb] of spotlightNormalBullets) {
  const res = gd.getTankSkills(tid, ext);
  assert(res.normal === expectedNb && res.bySlot[0] === expectedNb, `Tank ${tid} ext ${ext} expected normal bullet ${expectedNb}, got ${res.normal}`);
}

// Verify ALL 32 Tứ Linh / Chu Du skill overrides + 8 normal bullets + 100% of all tank/skin skills are in a/e/index.json["skill_ids"]
const eIndexP9 = JSON.parse(fs.readFileSync(path.join(aRoot, 'e', 'index.json'), 'utf8'));
const eSkillIdSet = new Set((eIndexP9.skill_ids || []).map((x) => Number(x)));
const tuLinh32 = [
  934011, 934021, 934031, 934041,
  985101, 985201, 985301, 985401,
  991101, 991201, 991301, 991401,
  974101, 974201, 974301, 974401,
  971101, 971201, 971301, 971401,
  976101, 976201, 976301, 976401,
  977101, 977201, 977301, 977401,
  978101, 978201, 978301, 978401,
];
for (const sid of tuLinh32) {
  assert(eSkillIdSet.has(sid), `Tứ Linh / Chu Du skill ${sid} missing from a/e/index.json["skill_ids"]`);
}
for (const tk of gd.getAllTanks()) {
  for (const sid of [tk.bulletSkillId, ...tk.skills]) {
    if (sid > 0) assert(eSkillIdSet.has(sid), `Tank ${tk.id} skill ${sid} missing from e/index.json["skill_ids"]`);
  }
  for (const sk of tk.skins || []) {
    if (sk.normalBulletSkillId > 0) assert(eSkillIdSet.has(sk.normalBulletSkillId), `Skin ${sk.externalId} normal bullet ${sk.normalBulletSkillId} missing from e/index.json["skill_ids"]`);
    for (const sid of sk.skillOverrides || []) {
      if (sid > 0) assert(eSkillIdSet.has(sid), `Skin ${sk.externalId} skill ${sid} missing from e/index.json["skill_ids"]`);
    }
  }
}
console.log(`[test_game_data] Phase 9 verified: ${distinctNormalOverrides} skin normal bullets, 32/32 Tứ Linh/Chu Du FX skill_ids, 0 ghost stubs, 0 invalid ext 10614!`);

// 19. Verify Phase 10 Hulk Card Icon, Tank Cards, Mystical Shop 26 Rows, .png Strip & Random Tank Egg Pools
const hulkCardPath = path.join(aRoot, 'l', 'it', 'lvjurencard.webp');
assert(isValidWebpFile(hulkCardPath) && fs.statSync(hulkCardPath).size >= 1500, `lvjurencard.webp must be >=1500B valid RIFF/WEBP, got ${fs.existsSync(hulkCardPath) ? fs.statSync(hulkCardPath).size : 0}B`);
const tinyItWebps = fs.readdirSync(path.join(aRoot, 'l', 'it'))
  .filter((f) => f.endsWith('.webp') && fs.statSync(path.join(aRoot, 'l', 'it', f)).size < 1000);
assert(tinyItWebps.length === 0, `Found <1000B placeholder WebPs in a/l/it/: ${tinyItWebps.join(', ')}`);

const bagP10 = JSON.parse(fs.readFileSync(path.join(aRoot, 'l', 'bag.json'), 'utf8'));
for (const cid of ['2000086', '2001686', '2030007', '2000089', '2001689', '2030012', '2000091', '2001691', '2030014', '2001696', '2002673', '2030019', '4440006']) {
  const row = bagP10.items[cid];
  assert(Array.isArray(row) && row.length >= 6 && String(row[2] || '').trim().length > 0, `bag.json items[${cid}] missing or empty icon`);
  assert(isValidWebpFile(path.join(aRoot, 'l', 'it', `${row[2]}.webp`)), `bag.json items[${cid}] icon ${row[2]}.webp missing/invalid`);
}
const itemsP10 = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'data', 'items.json'), 'utf8')).items;
const pngSuffixItems = Object.values(itemsP10).filter((it) => String(it.icon || '').toLowerCase().endsWith('.png'));
assert(pngSuffixItems.length === 0, `Expected 0 .png suffixes in items.json icon, got ${pngSuffixItems.length}`);

// Mystical Shop 26 rows: 26/26 non-zero card/gift/s2, >=22 valid s3 (incl. Iron Man 10000001)
const msRows = gd.getMysticalShop();
assert(msRows.length === 26, `Expected 26 mysticalShop rows, got ${msRows.length}`);
let msS3Count = 0;
for (const r of msRows) {
  assert(r.tankCardId > 0 && r.giftId > 0 && r.skin2SId > 0 && r.skin2SExt > 0, `Mystical row ${r.tankId} missing card/gift/s2: ${JSON.stringify(r)}`);
  if (r.skin3SId > 0) {
    assert(r.skin3SExt > 0, `Mystical row ${r.tankId} missing skin3SExt`);
    const face = garageJson.faces[String(r.skin3SExt)];
    assert(face && isValidWebpFile(path.join(aRoot, 'l', 't', `${face}.webp`)), `Mystical row ${r.tankId} s3 face missing`);
    msS3Count++;
  }
}
assert(msS3Count >= 22, `Expected >=22 mysticalShop rows with valid skin3SId, got ${msS3Count}`);
const msIron = gd.getMysticalShopByTank(10000001);
assert(msIron && msIron.giftId > 0 && msIron.tankCardId === 2001636 && msIron.skin3SId > 0 && msIron.skin3SExt > 0 && msIron.skin2SId === 2900112, `Iron Man mysticalShop incomplete: ${JSON.stringify(msIron)}`);

// Statistical 100-roll verification on random tank eggs & single-tank eggs
const eggPoolChecks = [
  [2003104, 'tank', [10000031, 10000034, 10000008]],
  [2003102, 'tank', [10000029, 10000033]],
  [990030101, 'tank', [10000072, 10000035, 10000003]],
  [990030102, 'tank', [10000029, 10000030, 10000032, 10000036]],
  [8000111, 'tank', [10000078, 10000066, 10000073, 10000034]],
  [2003101, 'item', [2003053, 2003037, 2003048, 2003051, 2003049, 2003052, 2003050, 2003047, 2003046, 2003045, 2003044]],
];
for (const [eggId, expectedKind, expectedPool] of eggPoolChecks) {
  const poolSet = new Set(expectedPool);
  for (let i = 0; i < 100; i++) {
    const res = gd.openItemBox(eggId);
    assert(res.ok, `openItemBox(${eggId}) failed`);
    if (expectedKind === 'tank') {
      assert(res.tanks.length === 1 && res.items.length === 0, `Egg ${eggId} must grant exactly 1 tank (not all!), got tanks=${res.tanks.length}, items=${res.items.length}`);
      assert(poolSet.has(res.tanks[0].tankId), `Egg ${eggId} rolled out-of-pool tank ${res.tanks[0].tankId}`);
    } else {
      assert(res.items.length === 1 && res.tanks.length === 0, `Egg chest ${eggId} must grant exactly 1 egg item, got items=${res.items.length}`);
      assert(poolSet.has(res.items[0].itemId), `Egg chest ${eggId} rolled out-of-pool item ${res.items[0].itemId}`);
    }
  }
}
// Single-tank eggs reuseD resolution: 2003019 -> Teddy Bear (10000032), 2003035 -> Spider Man (10000008)
for (const [singleEgg, expectedTid] of [[2003019, 10000032], [2003035, 10000008]]) {
  const tkObj = gd.getTank(expectedTid);
  let sawTankOrChip = 0;
  for (let i = 0; i < 100; i++) {
    const res = gd.openItemBox(singleEgg);
    assert(res.ok, `Single egg ${singleEgg} failed`);
    for (const gt of res.tanks) {
      assert(gt.tankId === expectedTid, `Single egg ${singleEgg} rolled wrong tank ${gt.tankId} != ${expectedTid}`);
      sawTankOrChip++;
    }
    if (res.tanks.length === 0 && tkObj.chipId > 0 && res.items.some((x) => x.itemId === tkObj.chipId)) {
      sawTankOrChip++;
    }
  }
  assert(sawTankOrChip >= 90, `Single egg ${singleEgg} did not resolve to reuseD tank ${expectedTid}`);
}
console.log(`[test_game_data] Phase 10 verified: lvjurencard=${fs.statSync(hulkCardPath).size}B, 0 <1KB stubs, 26/26 mysticalShop (${msS3Count} s3), 0 .png icons, 100-roll random tank egg pools PASS!`);

// 20. Verify Phase 11 Fair Wheel (Bóng Thần Bí + Vòng Quay VIP) Sync & Prize Consumables
const fairJson = JSON.parse(fs.readFileSync(path.join(aRoot, 'l', 'fair.json'), 'utf8'));
const p11Fair = gd.getFairAwards();
assert(p11Fair.ballItemId === 2600004, `Expected fair ballItemId=2600004, got ${p11Fair.ballItemId}`);
assert(
  JSON.stringify(p11Fair.stages.map((s) => s.stageId)) === JSON.stringify([1000, 1001, 1002, 1003, 1004]),
  `Fair stageIds mismatch: ${JSON.stringify(p11Fair.stages.map((s) => s.stageId))}`
);
assert(
  JSON.stringify(p11Fair.stages.map((s) => s.needSpins)) === JSON.stringify([20, 50, 80, 120, 180]),
  `Fair needSpins mismatch: ${JSON.stringify(p11Fair.stages.map((s) => s.needSpins))}`
);
for (const wheelKind of [1, 3]) {
  const srvSlots = gd.getRouletteRewards(wheelKind);
  const cliSlots = fairJson.wheel[String(wheelKind)];
  assert(srvSlots.length === 10 && Array.isArray(cliSlots) && cliSlots.length === 10, `Wheel ${wheelKind} must have 10 slots`);
  for (let i = 0; i < 10; i++) {
    const s = srvSlots[i];
    const c = cliSlots[i];
    assert(
      s.id === c[0] && s.itemId === c[1] && s.count === c[2],
      `Wheel ${wheelKind} slot ${i} mismatch: server=${JSON.stringify(s)} client=${JSON.stringify(c)}`
    );
    const itMeta = gd.getItem(s.itemId);
    assert(itMeta && itMeta.icon, `Wheel ${wheelKind} item ${s.itemId} missing from items.json`);
  }
}

// Team Contribution Card (type 44): 2700003 Thẻ Team Mạ Vàng
const teamCard = gd.openItemBox(2700003);
assert(
  teamCard.ok && teamCard.kind === 'guild_card' && teamCard.merit === 1000 && teamCard.guildFund === 1000,
  `2700003 guild_card mismatch: ${JSON.stringify(teamCard)}`
);

// 4 direct Fair Wheel present/shop_box prizes
const box2004504 = gd.openItemBox(2004504);
assert(box2004504.ok && box2004504.silver === 1000, `2004504 mismatch: ${JSON.stringify(box2004504)}`);
const box2002053 = gd.openItemBox(2002053);
assert(box2002053.ok && box2002053.silver === 5888, `2002053 mismatch: ${JSON.stringify(box2002053)}`);
const box2004154 = gd.openItemBox(2004154);
assert(box2004154.ok && box2004154.items.some((x) => x.itemId === 3000151 && x.count === 500), `2004154 mismatch: ${JSON.stringify(box2004154)}`);
const box2003017 = gd.openItemBox(2003017);
assert(box2003017.ok && box2003017.golden === 10000, `2003017 mismatch: ${JSON.stringify(box2003017)}`);

// 4 curated type=27 Fair Wheel chests (100-roll statistical verification)
let saw3000148 = 0, saw3000147 = 0;
for (let i = 0; i < 100; i++) {
  const r = gd.openItemBox(3000153);
  assert(r.ok && r.kind === 'fair_chest' && r.items.length === 1, `3000153 bad result: ${JSON.stringify(r)}`);
  const { itemId, count } = r.items[0];
  assert((itemId === 3000148 || itemId === 3000147) && count >= 2 && count <= 5, `3000153 out of range: ${JSON.stringify(r.items[0])}`);
  if (itemId === 3000148) saw3000148++;
  else saw3000147++;
}
assert(saw3000148 > 0 && saw3000147 > 0, `3000153 did not roll both crystals: 148=${saw3000148}, 147=${saw3000147}`);

const helperMats = new Set([3700005, 3800005, 4400005]);
const rareHelpers = new Set([4440006, 4440003, 4440005]);
let sawRareHelper = 0;
for (let i = 0; i < 200; i++) {
  const r = gd.openItemBox(2005022);
  assert(r.ok && r.kind === 'fair_chest' && r.items.length >= 1 && r.items.length <= 2, `2005022 bad result: ${JSON.stringify(r)}`);
  assert(helperMats.has(r.items[0].itemId) && r.items[0].count === 2, `2005022 primary mat invalid: ${JSON.stringify(r.items)}`);
  if (r.items.length === 2) {
    assert(rareHelpers.has(r.items[1].itemId) && r.items[1].count === 1, `2005022 rare helper invalid: ${JSON.stringify(r.items)}`);
    sawRareHelper++;
  }
}
assert(sawRareHelper > 0, '2005022 never rolled a rare helper in 200 trials');

let sawYuanbaoSilver = 0;
for (let i = 0; i < 200; i++) {
  const r = gd.openItemBox(2004155);
  assert(r.ok && r.kind === 'fair_chest' && r.golden >= 88888 && r.golden <= 888888, `2004155 bad golden: ${JSON.stringify(r)}`);
  if (r.silver > 0) {
    assert(r.silver >= 200 && r.silver <= 888, `2004155 bad silver: ${JSON.stringify(r)}`);
    sawYuanbaoSilver++;
  }
}
assert(sawYuanbaoSilver > 0, '2004155 never rolled bonus Xu Khóa in 200 trials');

for (let i = 0; i < 100; i++) {
  const r = gd.openItemBox(2003004);
  assert(r.ok && r.kind === 'fair_chest' && r.items.length === 3, `2003004 bad result: ${JSON.stringify(r)}`);
  const [a, b, c] = r.items;
  assert((a.itemId === 3000004 || a.itemId === 3000006) && a.count >= 5 && a.count <= 10, `2003004 matA invalid: ${JSON.stringify(a)}`);
  assert((b.itemId === 3000053 || b.itemId === 3000055) && b.count >= 5 && b.count <= 10, `2003004 matB invalid: ${JSON.stringify(b)}`);
  assert(c.itemId === 3000148 && c.count === 3, `2003004 solar crystal invalid: ${JSON.stringify(c)}`);
}
console.log(`[test_game_data] Phase 11 verified: fair.json 10+10 wheel sync, milestones [20..180], guild_card 2700003, 4 curated Fair chests & 4 box prizes PASS!`);

// 21. Verify Phase 12 Ghost Chests (2004602-2004604), 5 Shop Event Links, 7 Event Chests, 0 Blank Quest/Bag Icons, VIP11/12 & Bonfire Sync
for (const [cid, expectedIcon, minGold, maxGold] of [
  [2004603, 'gift_shenmiqiu02', 15000, 30000],
  [2004604, 'gift_shenmiqiu03', 35000, 60000],
  [2004602, 'gift_pvp2', 80000, 150000],
]) {
  const it = gd.getItem(cid);
  assert(it && it.icon === expectedIcon && it.type === 27 && it.contType === 2, `Ghost chest ${cid} invalid in items.json: ${JSON.stringify(it)}`);
  const brow = bagP10.items[String(cid)];
  assert(Array.isArray(brow) && brow[2] === expectedIcon, `Ghost chest ${cid} missing/wrong icon in bag.json`);
  let sawGoldTank = false;
  for (let i = 0; i < 120; i++) {
    const r = gd.openItemBox(cid);
    assert(r.ok && r.kind === 'expedition_chest' && r.golden >= minGold && r.golden <= maxGold && r.silver > 0 && r.items.length >= 2, `openItemBox(${cid}) invalid: ${JSON.stringify(r)}`);
    if (cid === 2004602 && r.tanks.length === 1) sawGoldTank = true;
  }
  if (cid === 2004602) assert(sawGoldTank, '2004602 never rolled a rare Tank in 120 trials');
}

// 5 Shop Cross-Link Goods
const p12ShopChecks = [
  [6000523, 2003166, 1, 999],
  [6000524, 2600008, 4, 300],
  [6000525, 2200002, 1, 100],
  [6000526, 2200003, 1, 300],
  [6000527, 3205525, 5, 10],
];
for (const [gid, tplId, tab, price1] of p12ShopChecks) {
  const g = gd.getShopGoodById(gid);
  assert(g && g.templateOid === tplId && g.firstLabel === tab && g.price1 === price1 && !CJK_RE.test(g.name) && !CJK_RE.test(g.desc), `Phase 12 shop good ${gid} invalid: ${JSON.stringify(g)}`);
  const byTab = gd.getShopGoods(tab, 1);
  assert(byTab.some((x) => x.goodsId === gid), `Phase 12 shop good ${gid} not returned by getShopGoods(${tab}, 1)`);
}

// 7 Curated Event/Wheel/Bonfire Chests
for (const [chestId, pool] of [
  [2003108, [10000038, 10000039, 10000040, 10000041, 10000042, 10000044, 10000045, 10000046, 10000047, 10000048, 10000049, 10000050, 10000053, 10000055]],
  [2003152, [10000055, 10000059, 10000062, 10000064, 10000065, 10000069, 10000070, 10000071, 10000074]],
  [2009025, [10000075, 10000067, 10000063, 10000079, 10000077, 10000081]],
  [2009026, [10000084, 10000086, 10000087, 10000088, 10000089, 10000090]],
  [2003163, [10000038, 10000039, 10000040, 10000041, 10000042]],
  [2020002, [10000084, 10000089, 10000088, 10000087, 10000082, 10000086, 10000085, 10000081, 10000080]],
]) {
  const poolSet = new Set(pool);
  for (let i = 0; i < 60; i++) {
    const r = gd.openItemBox(chestId);
    assert(r.ok && r.tanks.length === 1 && poolSet.has(r.tanks[0].tankId), `Event chest ${chestId} rolled invalid tank: ${JSON.stringify(r)}`);
  }
}
let sawGoldenDog = false;
for (let i = 0; i < 200; i++) {
  const r = gd.openItemBox(2009023);
  assert(r.ok && r.kind === 'helper_egg' && r.items.length >= 2, `2009023 invalid: ${JSON.stringify(r)}`);
  if (r.items.some((x) => x.itemId === 4441012)) sawGoldenDog = true;
}
assert(sawGoldenDog, '2009023 never rolled Golden Dog (4441012) in 200 trials');

// 0 Blank icons in quest.json["items"] + all Phase 12 target IDs in bag.json
const questP12 = JSON.parse(fs.readFileSync(path.join(aRoot, 'l', 'quest.json'), 'utf8'));
const blankQuestItems = Object.entries(questP12.items || {}).filter(([, row]) => !Array.isArray(row) || !String(row[1] || '').trim());
assert(blankQuestItems.length === 0, `Expected 0 blank quest.json["items"] icons, got ${blankQuestItems.length}`);
for (const tid of [2000401, 2000407, 2001104, 2001114, 2006004, 2006009, 2001301, 2600051, 2801010, 2802038, 3205224, 2001512, 2001521, 2600069, 2002063, 2004215, 2001325, 2000701, 2000709]) {
  const brow = bagP10.items[String(tid)];
  assert(Array.isArray(brow) && String(brow[2] || '').trim().length > 0, `bag.json[${tid}] icon still empty`);
}

// VIP11/12 points, LAN Bonfire thresholds [2400..16800], and 2003161 exchange recipes
assert(gd.getVipLevel(11).points === 200000 && gd.getVipLevel(12).points === 300000, `VIP11/12 points mismatch: ${JSON.stringify([gd.getVipLevel(11), gd.getVipLevel(12)])}`);
for (const [qid, tgt] of [[7101, 2400], [7103, 7200], [7105, 12000], [7107, 16800]]) {
  const mq = gd.getQuest(qid);
  const cq = questP12.quests[String(qid)];
  assert(mq && mq.checkCount === tgt && mq.checkDesc === `Đạt ${tgt} điểm`, `misc quest ${qid} mismatch: ${JSON.stringify(mq)}`);
  assert(Array.isArray(cq) && Number(cq[4]) === tgt && cq[3] === `Đạt ${tgt} điểm`, `quest.json ${qid} mismatch: ${JSON.stringify(cq)}`);
}
const medalRecipes = gd.getItemConverts(4).filter((r) => (r.materials || []).some((m) => m.itemId === 2003161));
assert(medalRecipes.length >= 4, `Expected >=4 exchange recipes for 2003161, got ${medalRecipes.length}`);
console.log(`[test_game_data] Phase 12 verified: ghost chests 2004602-2004604, 5 shop links, 7 event chests, 0 blank quest icons, VIP11/12 (200k/300k), Bonfire [2400..16800], ${medalRecipes.length} medal 2003161 recipes PASS!`);

// 22. Verify Phase 13 Track 2: T2-2A (No invisible Ch.5 Boss 5001; visible Boss 566) & T2-2B (8 PVE Boss Turrets in a/l/ainpc.json)
const ainpcP13 = JSON.parse(fs.readFileSync(path.join(aRoot, 'l', 'ainpc.json'), 'utf8')).t || {};
const aIndexP13 = JSON.parse(fs.readFileSync(path.join(aRoot, 'index.json'), 'utf8'));
for (const [tid, expectedExt] of [
  [347, 77], [348, 79], [349, 80], [359, 78],
  [2683, 1166], [2684, 1168], [2685, 1167], [2686, 1165],
]) {
  const row = ainpcP13[String(tid)];
  assert(Array.isArray(row) && row.length >= 5 && Number(row[0]) === expectedExt, `PVE Boss Turret ${tid} missing/invalid in a/l/ainpc.json: ${JSON.stringify(row)}`);
  const extSpec = aIndexP13.externals && aIndexP13.externals[String(expectedExt)];
  const compId = extSpec && (extSpec.turret || extSpec.body);
  assert(compId && fs.existsSync(path.join(aRoot, 'c', `${compId}.json`)), `PVE Boss Turret ${tid} ext ${expectedExt} missing a/c/${compId}.json`);
}
for (const mid of [501, 502, 504, 505, 5501, 5502, 5504, 5505]) {
  const ps = gd.getPveMapScript(mid);
  assert(ps && ps.primaryBossId === 566, `Ch.5 map ${mid} expected primaryBossId=566, got ${ps && ps.primaryBossId}`);
  assert(ps.bosses.every((b) => ![5000, 5001, 5002].includes(b.templateId)), `Ch.5 map ${mid} still contains CNY horse boss`);
}
for (const cmid of [7001, 7002, 7009, 7021, 7029]) {
  const cm = gd.getCosmicMap(cmid);
  const ps = cm ? gd.getPveMapScript(cm.baseMapId) : null;
  assert(ps && ps.primaryBossId === 566, `Cosmic map ${cmid} (base ${cm && cm.baseMapId}) expected primaryBossId=566, got ${ps && ps.primaryBossId}`);
}
for (const ps of gd.getAllPveMapScripts()) {
  assert(![5000, 5001, 5002].includes(ps.primaryBossId), `PVE map ${ps.mapId} has invalid event horse primaryBossId ${ps.primaryBossId}`);
  for (const b of ps.bosses || []) {
    assert(ainpcP13[String(b.templateId)], `PVE map ${ps.mapId} boss ${b.templateId} missing from a/l/ainpc.json`);
  }
}
console.log(`[test_game_data] Phase 13 verified: 13 Ch.5/Hard/Cosmic maps spawn visible Boss 566 (0 invisible 5001), 8/8 PVE Boss Turrets in a/l/ainpc.json, 49/49 PVE scripts 100% visible bosses PASS!`);

// 22b. Verify Phase 13 Track 1: a/l/ch/ mirror, crystal.json 0 duplicate names, bag.json 0 empty icons & 0 '[]' descs
const avWebpsP13 = fs.readdirSync(path.join(aRoot, 'l', 'av')).filter((f) => f.endsWith('.webp'));
const chDirP13 = path.join(aRoot, 'l', 'ch');
assert(avWebpsP13.length >= 99 && fs.existsSync(chDirP13), 'a/l/ch/ directory missing');
for (const f of avWebpsP13) {
  assert(isValidWebpFile(path.join(chDirP13, f)), `a/l/ch/${f} missing or invalid RIFF/WEBP`);
}
assert(isValidWebpFile(path.join(chDirP13, 'boy001.webp')), 'a/l/ch/boy001.webp missing');

const crysP13 = JSON.parse(fs.readFileSync(path.join(aRoot, 'l', 'crystal.json'), 'utf8')).items || {};
const crysSeen = new Map();
for (const [cid, crow] of Object.entries(crysP13)) {
  const nm = String(crow[7] || '').trim();
  assert(nm && !crysSeen.has(nm), `Duplicate crystal.json name "${nm}" on ${crysSeen.get(nm)} and ${cid}`);
  crysSeen.set(nm, cid);
}
assert(crysP13['5610024'][7] === 'Tinh thể lõi lực lượng cấp 4' && crysP13['5610044'][7] === 'Tinh thể lõi năng lượng cấp 4', 'Crystal 5610024/5610044 names mismatch');
assert(crysP13['5620102'][7] === 'Tinh thể lam tốc độ chạy cấp 2' && crysP13['5620206'][7] === 'Tinh thể lam tốc độ bắn cấp 2', 'Crystal 5620102/5620206 names mismatch');

const bagP13 = JSON.parse(fs.readFileSync(path.join(aRoot, 'l', 'bag.json'), 'utf8')).items || {};
const bagEmptyIconsP13 = Object.entries(bagP13).filter(([, row]) => Array.isArray(row) && !String(row[2] || '').trim());
const bagGarbledP13 = Object.entries(bagP13).filter(([, row]) => Array.isArray(row) && String(row[1] || '').includes('[]'));
assert(bagEmptyIconsP13.length === 0, `Expected 0 empty bag.json icons, got ${bagEmptyIconsP13.length}`);
assert(bagGarbledP13.length === 0, `Expected 0 garbled '[]' bag.json descs, got ${bagGarbledP13.length}`);
for (const tid of ['2300001', '2300002', '2300004', '2900015', '2900016', '2900017', '2900018', '2900019', '2900020', '2600009', '2600027', '2600038']) {
  assert(bagP13[tid] && isValidWebpFile(path.join(aRoot, 'l', 'it', `${bagP13[tid][2]}.webp`)), `bag.json[${tid}] icon ${bagP13[tid] && bagP13[tid][2]} invalid`);
}
console.log(`[test_game_data] Phase 13 Track 1 verified: ${avWebpsP13.length}/${avWebpsP13.length} a/l/ch/ mirrored, 0 duplicate crystal names, 0 empty bag icons, 0 '[]' descs PASS!`);

console.log(`[test_game_data] ALL CHECKS PASSED in ${Date.now() - t0}ms! Playable maps verified: ${playable.length} (+30 Cosmic floors), Tank kits: ${gd.getAllTankKits().length}, Commander Q skills: ${allCmd.length}`);
