const test = require('node:test');
const assert = require('node:assert/strict');
const {
  COLORS,
  DISPLAY_COUNTS,
  ENERGY_ROW_SIZE,
  END_GIZMO_COUNT,
  END_LEVEL3_COUNT,
  createGameState,
  handleAction,
  getPlayerStats,
  getEffectiveCost,
  findBestPayment,
  calculateScoreboard
} = require('../server/engine');
const {
  buildLevel1Deck,
  buildLevel2Deck,
  buildLevel3Deck
} = require('../server/cards');

function makePlayers(n = 3) {
  return Array.from({ length: n }, (_, i) => ({ id: `p${i + 1}`, name: `发明家${i + 1}` }));
}

test('官方开局配置：52颗能量球(每色13颗)、6球滑道、36/36/36卡库且3级仅用16张、4/3/2展示区', () => {
  const full1 = buildLevel1Deck();
  const full2 = buildLevel2Deck();
  const full3 = buildLevel3Deck();
  assert.equal(full1.length, 36);
  assert.equal(full2.length, 36);
  assert.equal(full3.length, 36);

  const g = createGameState(makePlayers(4));

  // 52 marbles total (13 of each color)
  const allMarbles = [...g.energyRow, ...g.energyBag];
  assert.equal(allMarbles.length, 52);
  assert.equal(g.energyRow.length, ENERGY_ROW_SIZE);
  assert.equal(g.energyBag.length, 46);
  for (const c of COLORS) {
    assert.equal(allMarbles.filter((m) => m === c).length, 13, `${c} must have 13 marbles`);
  }

  // Display 4/3/2 and Level III trimmed to 16 cards total (2 display + 14 deck)
  assert.equal(g.display[1].length, DISPLAY_COUNTS[1]);
  assert.equal(g.display[2].length, DISPLAY_COUNTS[2]);
  assert.equal(g.display[3].length, DISPLAY_COUNTS[3]);
  assert.equal(g.display[1].length + g.decks[1].length, 36);
  assert.equal(g.display[2].length + g.decks[2].length, 36);
  assert.equal(g.display[3].length + g.decks[3].length, 16);

  // Starting player dashboard: 1 L0 File-trigger gizmo, storage 5, file 1, research 3
  for (const p of g.players) {
    assert.equal(p.gizmos.length, 1);
    assert.equal(p.gizmos[0].level, 0);
    assert.equal(p.gizmos[0].type, 'file');
    assert.equal(p.gizmos[0].effect.action, 'draw');
    assert.equal(p.gizmos[0].effect.count, 1);
    const st = getPlayerStats(p);
    assert.equal(st.storageLimit, 5);
    assert.equal(st.fileLimit, 1);
    assert.equal(st.researchLimit, 3);
  }
});

test('盲抽(Draw)不触发拿球触发(Pick)，而滑道拿球(Pick/SUB_PICK)触发且每张装置每回合限触发1次', () => {
  const g = createGameState(makePlayers(2));
  const p = g.players[0];

  // Give player a "When you Pick Red, Draw 1" AND "When you Pick Yellow, Pick 1"
  const pickRedDraw = {
    id: 'test-pick-red', level: 1, color: 'red', cost: 1, vp: 1, type: 'pick',
    title: '红球感应', desc: '拿红球时盲抽1球',
    effect: { triggerColors: ['red'], action: 'draw', count: 1 }
  };
  const pickYellowPick = {
    id: 'test-pick-yellow', level: 2, color: 'yellow', cost: 2, vp: 2, type: 'pick',
    title: '黄球连拿', desc: '拿黄球时免费拿1球',
    effect: { triggerColors: ['yellow'], action: 'pick', count: 1 }
  };
  p.gizmos.push(pickRedDraw, pickYellowPick);

  // Force energy bag to be all red so blind draw is guaranteed red
  g.energyBag = ['red', 'red', 'red', 'red', 'red'];
  // File triggers Starter L0 -> blind draw red -> must NOT enqueue pickRedDraw!
  const fileCard = g.display[1][0];
  assert.equal(handleAction(g, p.id, { type: 'FILE', cardId: fileCard.id }).ok, true);
  assert.equal(g.turn.phase, 'TRIGGER_QUEUE');
  assert.deepEqual(g.turn.pendingTriggers, [p.gizmos[0].id]);
  assert.equal(handleAction(g, p.id, { type: 'TRIGGER_GIZMO', gizmoId: p.gizmos[0].id }).ok, true);
  // Drawn 1 red, did NOT trigger pickRedDraw -> turn advanced to player 2!
  assert.equal(p.energy.red, 1);
  assert.equal(g.currentPlayerIndex, 1);

  // Advance back to player 1 for once-per-turn cap test
  assert.equal(handleAction(g, g.players[1].id, { type: 'PICK', index: 0 }).ok, true);
  assert.equal(g.currentPlayerIndex, 0);

  // Row has two yellows: main Pick yellow -> triggers pickYellowPick -> SUB_PICK another yellow -> must NOT re-trigger pickYellowPick!
  g.energyRow = ['yellow', 'yellow', 'blue', 'black', 'red', 'blue'];
  p.energy = { red: 0, yellow: 0, blue: 0, black: 0 };
  assert.equal(handleAction(g, p.id, { type: 'PICK', index: 0 }).ok, true);
  assert.equal(g.turn.phase, 'TRIGGER_QUEUE');
  assert.deepEqual(g.turn.pendingTriggers, ['test-pick-yellow']);

  assert.equal(handleAction(g, p.id, { type: 'TRIGGER_GIZMO', gizmoId: 'test-pick-yellow' }).ok, true);
  assert.equal(g.turn.pendingSubAction.type, 'PICK');

  // Now pick second yellow via SUB_PICK -> pickYellowPick already in usedGizmos, so no re-trigger!
  assert.equal(handleAction(g, p.id, { type: 'SUB_PICK', index: 0 }).ok, true);
  assert.equal(p.energy.yellow, 2);
  assert.equal(g.currentPlayerIndex, 1, 'Used gizmo must not trigger twice in same turn');
});

test('研发(Research)从牌堆顶翻看X张并将未选卡牌放回牌堆底，且研发建造享受研发折扣与连锁', () => {
  const g = createGameState(makePlayers(2));
  const p = g.players[0];
  const l3 = buildLevel3Deck();
  const discResearch = l3.find((c) => c.effect && c.effect.discountResearch);
  p.gizmos.push(discResearch);

  const origTop3 = g.decks[1].slice(0, 3).map((c) => c.id);
  const origDeckLen = g.decks[1].length;

  assert.equal(handleAction(g, p.id, { type: 'RESEARCH', level: 1 }).ok, true);
  assert.equal(g.turn.phase, 'RESEARCH_CHOICE');
  assert.deepEqual(g.turn.researchCards.cards.map((c) => c.id), origTop3);

  // Cost of L1 (1) minus discountResearch (1) = 0 (can build with 0 energy!)
  const chosenCard = g.turn.researchCards.cards[0];
  assert.equal(getEffectiveCost(p, chosenCard, 'research'), 0);
  const returnedIds = origTop3.slice(1);

  assert.equal(handleAction(g, p.id, { type: 'RESEARCH_BUILD', cardId: chosenCard.id }).ok, true);
  assert.equal(g.decks[1].length, origDeckLen - 1);
  // Remaining 2 unchosen cards must be at the BOTTOM of Level 1 deck!
  assert.deepEqual(g.decks[1].slice(-2).map((c) => c.id), returnedIds);
  assert.ok(p.gizmos.some((c) => c.id === chosenCard.id));
});

test('转换器多段串联、双色双效倍增器最优解、以及每张转换器每回合限用1次', () => {
  const convRedToAny = {
    id: 'c1', type: 'converter',
    effect: { kind: 'toAny', fromColors: ['red'], maxCount: 1 }
  };
  const convYellowDouble = {
    id: 'c2', type: 'converter',
    effect: { kind: 'double', fromColors: ['yellow'] }
  };
  const convYellowToAny2 = {
    id: 'c3', type: 'converter',
    effect: { kind: 'toAny', fromColors: ['yellow'], maxCount: 2 }
  };

  // Chained: 1 Red -> 1 Yellow (c1) -> 2 Yellow (c2) -> 2 Blue (c3)
  const chainRes = findBestPayment(
    { red: 1, yellow: 0, blue: 0, black: 0 },
    [convRedToAny, convYellowDouble, convYellowToAny2],
    'blue',
    2
  );
  assert.equal(chainRes.canPay, true);
  assert.deepEqual(chainRes.spend, { red: 1, yellow: 0, blue: 0, black: 0 });
  assert.equal(chainRes.usedConverterIds.length, 3);

  // Regression test: single Red doubler + dualDouble (Red+Yellow) needing 4 Any from 1 Red + 1 Yellow
  // Must choose ONLY the single dualDouble card (1 card) instead of wasting 2 cards!
  const singleRedDbl = {
    id: 's-red', type: 'converter',
    effect: { kind: 'double', fromColors: ['red'] }
  };
  const dualRedYellow = {
    id: 'dual-ry', type: 'converter',
    effect: { kind: 'dualDouble', fromColors: ['red', 'yellow'] }
  };
  const optRes = findBestPayment(
    { red: 1, yellow: 1, blue: 0, black: 0 },
    [singleRedDbl, dualRedYellow],
    'any',
    4
  );
  assert.equal(optRes.canPay, true);
  assert.deepEqual(optRes.usedConverterIds, ['dual-ry']);

  // Once-per-turn converter cap across two builds in the same turn (Build -> Research -> Build)
  const g = createGameState(makePlayers(2));
  const p = g.players[0];
  p.gizmos.push(
    {
      id: 'conv-r2a', level: 1, color: 'red', cost: 1, vp: 1, type: 'converter',
      title: '红转任', desc: '1红变1任',
      effect: { kind: 'toAny', fromColors: ['red'], maxCount: 1 }
    },
    {
      id: 'build-res', level: 3, color: 'yellow', cost: 5, vp: 5, type: 'build',
      title: '建蓝研发', desc: '建蓝卡时免费研发',
      effect: { triggerColors: ['blue'], action: 'research', count: 1 }
    }
  );
  p.energy = { red: 2, yellow: 0, blue: 0, black: 0 };
  const blueCard1 = {
    id: 'b-1', level: 1, color: 'blue', cost: 1, vp: 1, type: 'upgrade',
    title: '蓝卡1', desc: '存储+1', effect: { storage: 1 }
  };
  const blueCard2 = {
    id: 'b-2', level: 1, color: 'blue', cost: 1, vp: 1, type: 'upgrade',
    title: '蓝卡2', desc: '存储+1', effect: { storage: 1 }
  };
  g.display[1][0] = blueCard1;
  g.decks[1].unshift(blueCard2);

  // Build #1 uses conv-r2a (1 red -> 1 blue)
  assert.equal(handleAction(g, p.id, { type: 'BUILD', source: 'display', cardId: 'b-1' }).ok, true);
  assert.deepEqual(g.turn.usedConverters, ['conv-r2a']);
  assert.equal(handleAction(g, p.id, { type: 'TRIGGER_GIZMO', gizmoId: 'build-res' }).ok, true);
  assert.equal(handleAction(g, p.id, { type: 'SUB_RESEARCH', level: 1 }).ok, true);
  // Build #2 from research needs 1 blue, player has 1 red left, BUT conv-r2a is already used this turn -> MUST FAIL!
  const res2 = handleAction(g, p.id, { type: 'RESEARCH_BUILD', cardId: 'b-2' });
  assert.equal(res2.ok, false);
});

test('刚建好的装置不能触发自身建造，但可被同回合后续免费建造触发；禁手卡生效', () => {
  const g = createGameState(makePlayers(2));
  const p = g.players[0];

  // Existing trigger: Building Blue -> freeBuildLevel1
  p.gizmos.push({
    id: 'trig-free-l1', level: 3, color: 'red', cost: 6, vp: 6, type: 'build',
    title: '免费1级', desc: '建蓝卡免费建1级',
    effect: { triggerColors: ['blue'], action: 'freeBuildLevel1', count: 1 }
  });

  // Newly built Blue card triggers on Building Blue (+2 VP)
  const newBlueTrigger = {
    id: 'new-blue-vp', level: 2, color: 'blue', cost: 2, vp: 2, type: 'build',
    title: '新蓝加分', desc: '建蓝卡+2分',
    effect: { triggerColors: ['blue'], action: 'vp', count: 2 }
  };
  const freeL1Blue = {
    id: 'free-l1-blue', level: 1, color: 'blue', cost: 1, vp: 1, type: 'upgrade',
    title: '免费蓝1', desc: '存+1', effect: { storage: 1 }
  };
  g.display[2][0] = newBlueTrigger;
  g.display[1][0] = freeL1Blue;
  p.energy.blue = 2;

  assert.equal(handleAction(g, p.id, { type: 'BUILD', source: 'display', cardId: 'new-blue-vp' }).ok, true);
  // Must NOT self-trigger new-blue-vp! Only trig-free-l1 should be pending.
  assert.deepEqual(g.turn.pendingTriggers, ['trig-free-l1']);

  assert.equal(handleAction(g, p.id, { type: 'TRIGGER_GIZMO', gizmoId: 'trig-free-l1' }).ok, true);
  assert.equal(handleAction(g, p.id, { type: 'SUB_FREE_BUILD', cardId: 'free-l1-blue', source: 'display' }).ok, true);
  // Now new-blue-vp IS in play and triggers on the subsequent L1 blue build!
  assert.deepEqual(g.turn.pendingTriggers, ['new-blue-vp']);
  assert.equal(handleAction(g, p.id, { type: 'TRIGGER_GIZMO', gizmoId: 'new-blue-vp' }).ok, true);
  assert.equal(p.vpTokens, 2);

  // Check forbidFile & forbidResearch trade-off cards
  const l3 = buildLevel3Deck();
  const p2 = g.players[1];
  p2.gizmos.push(l3.find((c) => c.effect.forbidFile), l3.find((c) => c.effect.forbidResearch));
  assert.equal(handleAction(g, p2.id, { type: 'FILE', cardId: g.display[1][0].id }).ok, false);
  assert.equal(handleAction(g, p2.id, { type: 'RESEARCH', level: 1 }).ok, false);
});

test('16张装置(含起始卡)与4张3级装置触发终局，并保证所有玩家完成相等回合数', () => {
  // Case A: 16 total gizmos triggered by player 0 (index 0 of 3)
  const g1 = createGameState(makePlayers(3));
  const p0 = g1.players[0];
  // Starter (1) + 14 filler gizmos = 15; building 1 more hits 16!
  for (let i = 0; i < 14; i++) {
    p0.gizmos.push({ id: `fill-${i}`, level: 1, color: 'red', cost: 1, vp: 1, type: 'upgrade', title: '填', desc: '', effect: {} });
  }
  const cheapCard = { id: 'win-16', level: 1, color: 'red', cost: 1, vp: 1, type: 'upgrade', title: '第16张', desc: '', effect: {} };
  g1.display[1][0] = cheapCard;
  p0.energy.red = 1;

  assert.equal(handleAction(g1, p0.id, { type: 'BUILD', source: 'display', cardId: 'win-16' }).ok, true);
  assert.equal(p0.gizmos.length, END_GIZMO_COUNT);
  assert.equal(g1.endTriggered, true);
  assert.equal(g1.status, 'playing', 'Game must NOT end immediately; players 1 and 2 must finish the round');
  assert.equal(g1.currentPlayerIndex, 1);

  assert.equal(handleAction(g1, g1.players[1].id, { type: 'PICK', index: 0 }).ok, true);
  assert.equal(g1.status, 'playing');
  assert.equal(g1.currentPlayerIndex, 2);

  assert.equal(handleAction(g1, g1.players[2].id, { type: 'PICK', index: 0 }).ok, true);
  assert.equal(g1.status, 'finished', 'Game finishes once last player in round finishes turn');

  // Case B: 4 Level III gizmos
  const g2 = createGameState(makePlayers(2));
  const q0 = g2.players[0];
  for (let i = 0; i < 3; i++) {
    q0.gizmos.push({ id: `l3-${i}`, level: 3, color: 'blue', cost: 4, vp: 4, type: 'upgrade', title: '3级', desc: '', effect: {} });
  }
  const fourthL3 = { id: 'l3-4th', level: 3, color: 'blue', cost: 4, vp: 4, type: 'upgrade', title: '第4张3级', desc: '', effect: {} };
  g2.display[3][0] = fourthL3;
  q0.energy.blue = 4;

  assert.equal(handleAction(g2, q0.id, { type: 'BUILD', source: 'display', cardId: 'l3-4th' }).ok, true);
  assert.equal(q0.gizmos.filter((c) => c.level === 3).length, END_LEVEL3_COUNT);
  assert.equal(g2.endTriggered, true);
  assert.equal(g2.status, 'playing');
  assert.equal(handleAction(g2, g2.players[1].id, { type: 'PICK', index: 0 }).ok, true);
  assert.equal(g2.status, 'finished');
});

test('官方终局动态计分与四级平局顺位：总分 > 已建装置数(不含存档) > 余球数 > 顺时针距先手最远', () => {
  const g = createGameState(makePlayers(4));
  const [p0, p1, p2, p3] = g.players;

  // All 4 players end up with EXACTLY 10 total VP!
  // p0 (seat 0): 10 VP (via endgame energy card + 4 energy + 6 vpTokens), 3 gizmos, 4 energy, 2 filed (filed must NOT count!)
  p0.gizmos.push(
    { id: 'e-score', level: 3, color: 'any', cost: 7, vp: 0, type: 'upgrade', title: '能量计分', desc: '', effect: { endgameScoring: 'energy' } },
    { id: 'v0', level: 1, color: 'red', cost: 1, vp: 0, type: 'upgrade', title: '零分', desc: '', effect: {} }
  );
  p0.vpTokens = 6;
  p0.energy = { red: 2, yellow: 1, blue: 1, black: 0 }; // 4 energy -> +4 bonus VP = 10 total, 3 gizmos
  p0.filed = [
    { id: 'f1', level: 1, color: 'red', cost: 1, vp: 1, type: 'upgrade', title: '存1', desc: '', effect: {} },
    { id: 'f2', level: 1, color: 'red', cost: 1, vp: 1, type: 'upgrade', title: '存2', desc: '', effect: {} }
  ];

  // p1 (seat 1): 10 VP (via endgame vpTokens card: 5 tokens * 2 = 10), 4 gizmos, 2 energy
  p1.gizmos.push(
    { id: 'vp-score', level: 3, color: 'any', cost: 7, vp: 0, type: 'upgrade', title: '标记计分', desc: '', effect: { endgameScoring: 'vpTokens' } },
    { id: 'v1a', level: 1, color: 'blue', cost: 1, vp: 0, type: 'upgrade', title: 'a', desc: '', effect: {} },
    { id: 'v1b', level: 1, color: 'blue', cost: 1, vp: 0, type: 'upgrade', title: 'b', desc: '', effect: {} }
  );
  p1.vpTokens = 5; // 5 tokenVp + 5 bonusVp = 10 total, 4 gizmos, 2 energy
  p1.energy = { red: 1, yellow: 1, blue: 0, black: 0 };

  // p2 (seat 2): 10 VP, 4 gizmos, 3 energy (beats p1 on energy!)
  p2.gizmos.push(
    { id: 'v2a', level: 2, color: 'red', cost: 2, vp: 4, type: 'upgrade', title: 'a', desc: '', effect: {} },
    { id: 'v2b', level: 2, color: 'red', cost: 2, vp: 3, type: 'upgrade', title: 'b', desc: '', effect: {} },
    { id: 'v2c', level: 2, color: 'red', cost: 2, vp: 3, type: 'upgrade', title: 'c', desc: '', effect: {} }
  );
  p2.energy = { red: 1, yellow: 1, blue: 1, black: 0 }; // 3 energy

  // p3 (seat 3): 10 VP, 4 gizmos, 3 energy (tied with p2 on VP, gizmos, energy -> wins by seatIndex 3 > 2!)
  p3.gizmos.push(
    { id: 'v3a', level: 2, color: 'yellow', cost: 2, vp: 5, type: 'upgrade', title: 'a', desc: '', effect: {} },
    { id: 'v3b', level: 2, color: 'yellow', cost: 2, vp: 5, type: 'upgrade', title: 'b', desc: '', effect: {} },
    { id: 'v3c', level: 1, color: 'yellow', cost: 1, vp: 0, type: 'upgrade', title: 'c', desc: '', effect: {} }
  );
  p3.energy = { red: 0, yellow: 2, blue: 0, black: 1 }; // 3 energy

  const board = calculateScoreboard(g);
  assert.deepEqual(board.map((r) => r.totalVp), [10, 10, 10, 10]);
  assert.deepEqual(
    board.map((r) => r.playerId),
    [p3.id, p2.id, p1.id, p0.id],
    'Official tie-breaker order: gizmos (4>3), then energy (3>2), then furthest seat (3>2)'
  );
});
