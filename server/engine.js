/**
 * 《爆珠发明》（Gizmos）官方标准版权威游戏引擎
 * 严格遵循 CMON 官方规则书与 List of Effects：
 * - 2-4人标准规则、52颗能量球（每色13颗）、6球滑道（花球回袋后立即自动补满滑道）
 * - 1/2/3级各36张（3级随机取16张），展示区 4/3/2
 * - 精确转换器链式求解器（支持官方规则书例3多段串联：变色->倍增->变色、倍增->倍增、双效1~2球转换、双色双效倍增）
 * - 每回合强制4选1（仅当4种行动均无合法操作时才允许 PASS）
 * - 免费建造1级装置支持展示区与存档区（从存档区免费建同样触发“从存档建造”连锁）
 * - 完整支持触发式研发（Build -> Research）、建造转换器触发、16张/4张3级终局、全4级平局顺位
 */

const {
  COLORS,
  COLOR_META,
  createStarterCard,
  buildLevel1Deck,
  buildLevel2Deck,
  buildLevel3Deck
} = require('./cards');

const DISPLAY_COUNTS = { 1: 4, 2: 3, 3: 2 };
const ENERGY_ROW_SIZE = 6;
const END_GIZMO_COUNT = 16;
const END_LEVEL3_COUNT = 4;

const COLOR_IDX = { red: 0, yellow: 1, blue: 2, black: 3 };

function shuffle(arr) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function totalEnergy(energy) {
  return COLORS.reduce((sum, c) => sum + (energy[c] || 0), 0);
}

function getPlayerStats(player) {
  let storageLimit = 5;
  let fileLimit = 1;
  let researchLimit = 3;
  let discountLevel2 = 0;
  let discountFromFile = 0;
  let discountResearch = 0;
  let forbidFile = false;
  let forbidResearch = false;

  for (const g of player.gizmos) {
    if (g.type !== 'upgrade' || !g.effect) continue;
    const e = g.effect;
    if (e.storage) storageLimit += e.storage;
    if (e.fileLimit) fileLimit += e.fileLimit;
    if (e.research) researchLimit += e.research;
    if (e.discountLevel2) discountLevel2 += e.discountLevel2;
    if (e.discountFromFile) discountFromFile += e.discountFromFile;
    if (e.discountResearch) discountResearch += e.discountResearch;
    if (e.forbidFile) forbidFile = true;
    if (e.forbidResearch) forbidResearch = true;
  }

  return {
    storageLimit,
    fileLimit,
    researchLimit,
    discountLevel2,
    discountFromFile,
    discountResearch,
    forbidFile,
    forbidResearch
  };
}

function getEffectiveCost(player, card, source) {
  const stats = getPlayerStats(player);
  let cost = card.cost;
  if (card.level === 2) cost -= stats.discountLevel2;
  if (source === 'file') cost -= stats.discountFromFile;
  if (source === 'research') cost -= stats.discountResearch;
  return Math.max(0, cost);
}

/**
 * 精确求解最优支付方案（严格支持官方转换器任意顺序串联与双效转换器）
 * 支持的官方转换器类型：
 *   - toAny: { kind: 'toAny', fromColors: [...], maxCount: 1 | 2 }
 *   - double: { kind: 'double', fromColors: [c] }
 *   - dualDouble: { kind: 'dualDouble', fromColors: [c1, c2] } (两指定色各可 1 变 2，属同一张卡)
 * 返回：{ canPay, spend: {red,yellow,blue,black}, usedConverterIds: [] }
 */
function findBestPayment(energy, availableConverters, targetColor, neededCost) {
  const zeroSpend = { red: 0, yellow: 0, blue: 0, black: 0 };
  if (neededCost <= 0) {
    return { canPay: true, spend: { ...zeroSpend }, usedConverterIds: [] };
  }

  const availVec = [
    energy.red || 0,
    energy.yellow || 0,
    energy.blue || 0,
    energy.black || 0
  ];
  const totalAvail = availVec[0] + availVec[1] + availVec[2] + availVec[3];
  if (totalAvail <= 0) {
    return { canPay: false, spend: { ...zeroSpend }, usedConverterIds: [] };
  }

  const convs = (availableConverters || []).filter((g) => g.type === 'converter' && g.effect);
  const targetIdx = targetColor === 'any' ? -1 : COLOR_IDX[targetColor];

  // 拆解每个转换器的原子效果，同时绑定所属 cardIdx（同一张卡记为使用 1 次）
  const cardIds = convs.map((c) => c.id);
  const doublers = []; // { colorIdx, cardIdx }
  const toAnys = [];   // { fromMask, maxCount, cardIdx }

  for (let ci = 0; ci < convs.length; ci++) {
    const e = convs[ci].effect;
    const cols = (e.fromColors || []).map((c) => COLOR_IDX[c]).filter((x) => x !== undefined);
    if (e.kind === 'toAny') {
      let mask = 0;
      for (const x of cols) mask |= (1 << x);
      const maxCount = Math.max(1, e.maxCount || 1);
      if (mask !== 0) toAnys.push({ fromMask: mask, maxCount, cardIdx: ci });
    } else if (e.kind === 'double') {
      if (cols.length === 1) {
        doublers.push({ colorIdx: cols[0], cardIdx: ci });
      } else if (cols.length > 1) {
        // 兼容旧双色单效格式
        doublers.push({ colorMask: cols.reduce((m, x) => m | (1 << x), 0), cardIdx: ci });
      }
    } else if (e.kind === 'dualDouble') {
      // 官方双色双效倍增器：每种指定色各自拥有 1 次 1->2 倍增机会，共享同一张卡 ID
      for (const x of cols) {
        doublers.push({ colorIdx: x, cardIdx: ci, isDual: true });
      }
    }
  }

  // 快速无转换器路径
  if (convs.length === 0) {
    if (targetIdx === -1) {
      if (totalAvail < neededCost) {
        return { canPay: false, spend: { ...zeroSpend }, usedConverterIds: [] };
      }
      const spend = pickGreedyAnySpend(availVec, neededCost);
      return { canPay: true, spend, usedConverterIds: [] };
    }
    if (availVec[targetIdx] >= neededCost) {
      const spend = { ...zeroSpend, [targetColor]: neededCost };
      return { canPay: true, spend, usedConverterIds: [] };
    }
    return { canPay: false, spend: { ...zeroSpend }, usedConverterIds: [] };
  }

  // 计算最少可能花费的物理球数下界
  const maxDoubles = doublers.length;
  const minK = Math.max(1, neededCost - maxDoubles);
  const maxK = Math.min(neededCost, totalAvail);

  // 评估同球数同转换器数下，保留手牌更均衡的偏好分（余球分布越均匀/保留越多非冗余越好）
  function spendPreferenceScore(spendVec) {
    let score = 0;
    for (let i = 0; i < 4; i++) {
      const left = availVec[i] - spendVec[i];
      // 优先花掉库存最多的颜色，尽量保持各色剩余均衡
      score += left * left * -1;
      if (targetIdx !== -1 && i === targetIdx) {
        // 若不需转色，略微偏好使用目标色本色球
        score += spendVec[i] * 0.1;
      }
    }
    return score;
  }

  // 对给定物理花球方案 spendVec，求达成 neededCost 所需的最少转换器张数与具体卡集合
  function solveForSpend(spendVec, bestCardLimit) {
    const startTotal = spendVec[0] + spendVec[1] + spendVec[2] + spendVec[3];
    const startTarget = targetIdx === -1 ? startTotal : spendVec[targetIdx];
    if (startTarget >= neededCost) {
      return { cardCount: 0, usedCardMask: 0 };
    }

    const totalToAnyCap = toAnys.reduce((s, t) => s + t.maxCount, 0);
    let bestSol = null;
    let bestLimit = bestCardLimit;
    let visitedNodes = 0;
    const MAX_NODES = 15000;
    const memo = new Map();

    // 预计算每个颜色总共有多少倍增器可用
    const toAnyRem = toAnys.map((t) => t.maxCount);

    function popcount(x) {
      let c = 0;
      let v = x;
      while (v) {
        v &= v - 1;
        c++;
      }
      return c;
    }

    function dfs(p0, p1, p2, p3, dblUsedMask, usedCardMask, remToAnySum) {
      if (++visitedNodes > MAX_NODES) return;

      const curCardCnt = popcount(usedCardMask);
      if (curCardCnt > bestLimit) return;

      const curTotal = p0 + p1 + p2 + p3;
      const curTarget = targetIdx === -1 ? curTotal : (targetIdx === 0 ? p0 : targetIdx === 1 ? p1 : targetIdx === 2 ? p2 : p3);
      if (curTarget >= neededCost) {
        if (!bestSol || curCardCnt < bestSol.cardCount) {
          bestSol = { cardCount: curCardCnt, usedCardMask };
          bestLimit = curCardCnt - 1;
        }
        return;
      }

      // 剪枝 1：即使把所有剩余倍增器全用完，总球数也不够
      let remDoublers = 0;
      let remTargetDoublers = 0;
      let unusedDblColorMask = 0;
      for (let di = 0; di < doublers.length; di++) {
        if (dblUsedMask & (1 << di)) continue;
        remDoublers++;
        const d = doublers[di];
        if (d.colorIdx !== undefined) {
          unusedDblColorMask |= (1 << d.colorIdx);
          if (d.colorIdx === targetIdx) remTargetDoublers++;
        } else {
          unusedDblColorMask |= d.colorMask;
          if (targetIdx !== -1 && (d.colorMask & (1 << targetIdx))) remTargetDoublers++;
        }
      }

      if (curTotal + remDoublers < neededCost) return;

      // 剪枝 2：目标色可达上界（非目标色必须借由 toAny 转入目标色）
      if (targetIdx !== -1) {
        const nonTargetMax = (curTotal - curTarget) + (remDoublers - remTargetDoublers);
        const maxReachTarget = curTarget + remTargetDoublers + Math.min(nonTargetMax, remToAnySum);
        if (maxReachTarget < neededCost) return;
      }

      // 记忆化键（状态空间极小）
      const key = `${p0},${p1},${p2},${p3}|${dblUsedMask}|${toAnyRem.join(',')}`;
      const prevBest = memo.get(key);
      if (prevBest !== undefined && prevBest <= curCardCnt) return;
      memo.set(key, curCardCnt);

      const pool = [p0, p1, p2, p3];

      // 动作 A：尝试激活某个当前已有球（pool[c] >= 1）的未用倍增器
      // 同色同卡未用倍增器只需试第一个，避免排列重复
      let triedDblColor = 0;
      for (let di = 0; di < doublers.length; di++) {
        if (dblUsedMask & (1 << di)) continue;
        const d = doublers[di];
        const newCardMask = usedCardMask | (1 << d.cardIdx);
        if (popcount(newCardMask) > bestLimit) continue;

        if (d.colorIdx !== undefined) {
          const c = d.colorIdx;
          if (pool[c] <= 0) continue;
          // 仅对单色倍增器做对称剪枝，避免跳过双色双效倍增器（dualDouble）从而多耗转换器卡数
          if (!d.isDual) {
            const symBit = (1 << (c * 2 + ((usedCardMask & (1 << d.cardIdx)) ? 1 : 0)));
            if (triedDblColor & symBit) continue;
            triedDblColor |= symBit;
          }

          pool[c]++;
          dfs(pool[0], pool[1], pool[2], pool[3], dblUsedMask | (1 << di), newCardMask, remToAnySum);
          pool[c]--;
        } else {
          for (let c = 0; c < 4; c++) {
            if ((d.colorMask & (1 << c)) && pool[c] > 0) {
              pool[c]++;
              dfs(pool[0], pool[1], pool[2], pool[3], dblUsedMask | (1 << di), newCardMask, remToAnySum);
              pool[c]--;
            }
          }
        }
      }

      // 动作 B：尝试用某个未用完的 toAny 转换器将 1 颗球转为有意义的目标色：
      // 1) 直接转为 targetIdx（当 targetIdx !== -1 且 u !== targetIdx）
      // 2) 转为当前 pool[v] === 0 且有未用倍增器的颜色 v（用于串联倍增，如官方例 3）
      if (remToAnySum > 0) {
        const dests = [];
        if (targetIdx !== -1) dests.push(targetIdx);
        for (let v = 0; v < 4; v++) {
          if (v === targetIdx) continue;
          if (pool[v] === 0 && (unusedDblColorMask & (1 << v))) {
            dests.push(v);
          }
        }

        if (dests.length > 0) {
          for (let ti = 0; ti < toAnys.length; ti++) {
            if (toAnyRem[ti] <= 0) continue;
            const t = toAnys[ti];
            const newCardMask = usedCardMask | (1 << t.cardIdx);
            if (popcount(newCardMask) > bestLimit) continue;

            for (let u = 0; u < 4; u++) {
              if (pool[u] <= 0 || !(t.fromMask & (1 << u))) continue;
              for (const v of dests) {
                if (u === v) continue;
                pool[u]--;
                pool[v]++;
                toAnyRem[ti]--;
                dfs(pool[0], pool[1], pool[2], pool[3], dblUsedMask, newCardMask, remToAnySum - 1);
                toAnyRem[ti]++;
                pool[v]--;
                pool[u]++;
              }
            }
          }
        }
      }
    }

    dfs(spendVec[0], spendVec[1], spendVec[2], spendVec[3], 0, 0, totalToAnyCap);
    return bestSol;
  }

  // 按物理花球数 k 从小到大迭代加深：找到第一个有解的 k 即为全局最少花球数！
  for (let k = minK; k <= maxK; k++) {
    const spendCandidates = [];
    // 枚举所有满足 sum(s) === k 且 0 <= s[i] <= availVec[i] 的向量
    for (let r = 0; r <= Math.min(k, availVec[0]); r++) {
      for (let y = 0; y <= Math.min(k - r, availVec[1]); y++) {
        for (let b = 0; b <= Math.min(k - r - y, availVec[2]); b++) {
          const bk = k - r - y - b;
          if (bk >= 0 && bk <= availVec[3]) {
            spendCandidates.push([r, y, b, bk]);
          }
        }
      }
    }

    // 启发式排序：优先尝试含目标色多、手牌保留均衡的方案，加速剪枝
    spendCandidates.sort((a, b) => {
      if (targetIdx !== -1 && b[targetIdx] !== a[targetIdx]) {
        return b[targetIdx] - a[targetIdx];
      }
      return spendPreferenceScore(b) - spendPreferenceScore(a);
    });

    let bestAtK = null;
    for (const sVec of spendCandidates) {
      const limit = bestAtK ? bestAtK.cardCount : convs.length;
      const sol = solveForSpend(sVec, limit);
      if (!sol) continue;
      if (
        !bestAtK ||
        sol.cardCount < bestAtK.cardCount ||
        (sol.cardCount === bestAtK.cardCount && spendPreferenceScore(sVec) > spendPreferenceScore(bestAtK.spendVec))
      ) {
        bestAtK = {
          spendVec: sVec,
          cardCount: sol.cardCount,
          usedCardMask: sol.usedCardMask
        };
        if (bestAtK.cardCount === 0) break; // 不可能比 0 张转换器更好
      }
    }

    if (bestAtK) {
      const usedConverterIds = [];
      for (let ci = 0; ci < cardIds.length; ci++) {
        if (bestAtK.usedCardMask & (1 << ci)) usedConverterIds.push(cardIds[ci]);
      }
      return {
        canPay: true,
        spend: {
          red: bestAtK.spendVec[0],
          yellow: bestAtK.spendVec[1],
          blue: bestAtK.spendVec[2],
          black: bestAtK.spendVec[3]
        },
        usedConverterIds
      };
    }
  }

  return { canPay: false, spend: { ...zeroSpend }, usedConverterIds: [] };
}

function pickGreedyAnySpend(availVec, neededCost) {
  const rem = [...availVec];
  const spendVec = [0, 0, 0, 0];
  let paid = 0;
  while (paid < neededCost) {
    let bestI = -1;
    for (let i = 0; i < 4; i++) {
      if (rem[i] > 0 && (bestI === -1 || rem[i] > rem[bestI])) bestI = i;
    }
    if (bestI === -1) break;
    rem[bestI]--;
    spendVec[bestI]++;
    paid++;
  }
  return {
    red: spendVec[0],
    yellow: spendVec[1],
    blue: spendVec[2],
    black: spendVec[3]
  };
}

/**
 * 检查玩家在主行动阶段是否仍有至少 1 个官方合法行动（Pick / File / Build / Research）
 */
function hasAnyLegalMainAction(state, player) {
  const stats = getPlayerStats(player);

  // 1. Pick
  if (totalEnergy(player.energy) < stats.storageLimit && state.energyRow.length > 0) {
    return true;
  }
  // 2. File
  if (
    !stats.forbidFile &&
    player.filed.length < stats.fileLimit &&
    [1, 2, 3].some((lv) => state.display[lv].length > 0)
  ) {
    return true;
  }
  // 3. Research
  if (!stats.forbidResearch && [1, 2, 3].some((lv) => state.decks[lv].length > 0)) {
    return true;
  }
  // 4. Build (Archive or Display)
  const availConvs = getAvailableConverters(state, player);
  for (const card of player.filed) {
    const cost = getEffectiveCost(player, card, 'file');
    if (findBestPayment(player.energy, availConvs, card.color, cost).canPay) return true;
  }
  for (const lv of [1, 2, 3]) {
    for (const card of state.display[lv]) {
      const cost = getEffectiveCost(player, card, 'display');
      if (findBestPayment(player.energy, availConvs, card.color, cost).canPay) return true;
    }
  }
  return false;
}

/**
 * 创建一局全新游戏状态
 */
function createGameState(roomPlayers) {
  const orderedPlayers = shuffle(roomPlayers);

  // 初始化 52 颗能量球（每色 13 颗）
  let energyBag = [];
  for (const c of COLORS) {
    for (let i = 0; i < 13; i++) energyBag.push(c);
  }
  energyBag = shuffle(energyBag);

  const energyRow = [];
  for (let i = 0; i < ENERGY_ROW_SIZE && energyBag.length > 0; i++) {
    energyRow.push(energyBag.pop());
  }

  // 初始化 1/2/3 级牌库（官方标准规则：1/2级各36张，3级36张随机移除20张仅用16张）
  const deck1 = shuffle(buildLevel1Deck());
  const deck2 = shuffle(buildLevel2Deck());
  const deck3 = shuffle(buildLevel3Deck()).slice(0, 16);

  const display = {
    1: deck1.splice(0, DISPLAY_COUNTS[1]),
    2: deck2.splice(0, DISPLAY_COUNTS[2]),
    3: deck3.splice(0, DISPLAY_COUNTS[3])
  };

  const players = orderedPlayers.map((rp, idx) => ({
    id: rp.id,
    name: rp.name,
    opyUsername: rp.isBot ? '' : (rp.username || rp.opyUsername || ''),
    isBot: !!rp.isBot,
    avatarColor: rp.avatarColor || ['#f59e0b', '#38bdf8', '#ec4899', '#34d399'][idx % 4],
    energy: { red: 0, yellow: 0, blue: 0, black: 0 },
    vpTokens: 0,
    filed: [],
    gizmos: [createStarterCard(idx + 1)]
  }));

  const state = {
    startedAt: Date.now(),
    status: 'playing', // 'playing' | 'finished'
    round: 1,
    currentPlayerIndex: 0,
    endTriggered: false,
    endTriggerInfo: null,
    energyBag,
    energyRow,
    decks: { 1: deck1, 2: deck2, 3: deck3 },
    display,
    players,
    turn: createFreshTurn(),
    logs: [],
    winner: null,
    scoreboard: null
  };

  addLog(state, `游戏开始！共 ${players.length} 位发明家参赛，由 ${players[0].name} 先手。`);
  return state;
}

function createFreshTurn() {
  return {
    phase: 'MAIN_ACTION', // 'MAIN_ACTION' | 'RESEARCH_CHOICE' | 'TRIGGER_QUEUE'
    usedGizmos: [],       // 本回合已触发的装置 ID
    usedConverters: [],   // 本回合已使用的转换器 ID
    pendingTriggers: [],  // 等待玩家触发的装置 ID 队列
    pendingSubAction: null, // { type: 'PICK'|'FILE'|'FREE_BUILD_L1'|'RESEARCH', remaining, sourceCardId, sourceTitle }
    researchCards: null,  // { level, cards: [...] }
    comboCount: 0,
    lastEventText: ''
  };
}

function addLog(state, text) {
  state.logs.unshift({
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    round: state.round,
    text,
    ts: Date.now()
  });
  if (state.logs.length > 60) state.logs.length = 60;
}

function refillDisplay(state, level) {
  while (state.display[level].length < DISPLAY_COUNTS[level] && state.decks[level].length > 0) {
    state.display[level].push(state.decks[level].shift());
  }
}

function refillEnergyRow(state) {
  while (state.energyRow.length < ENERGY_ROW_SIZE && state.energyBag.length > 0) {
    state.energyRow.push(state.energyBag.pop());
  }
}

function drawEnergyForPlayer(state, player, count) {
  const stats = getPlayerStats(player);
  const drawn = [];
  for (let i = 0; i < count; i++) {
    if (totalEnergy(player.energy) >= stats.storageLimit) break;
    if (state.energyBag.length === 0) break;
    const idx = Math.floor(Math.random() * state.energyBag.length);
    const [ball] = state.energyBag.splice(idx, 1);
    player.energy[ball]++;
    drawn.push(ball);
  }
  return drawn;
}

function returnEnergyToBag(state, spend) {
  for (const c of COLORS) {
    const n = spend[c] || 0;
    for (let i = 0; i < n; i++) {
      state.energyBag.push(c);
    }
  }
  state.energyBag = shuffle(state.energyBag);
  // 官方规则：球放回分配器顶部后，若滑道不足 6 颗球会立刻滑出补满
  refillEnergyRow(state);
}

function enqueueTriggers(state, player, matchingCards) {
  for (const g of matchingCards) {
    if (state.turn.usedGizmos.includes(g.id)) continue;
    if (state.turn.pendingTriggers.includes(g.id)) continue;
    state.turn.pendingTriggers.push(g.id);
  }
}

function collectFileTriggers(player) {
  return player.gizmos.filter((g) => g.type === 'file');
}

function collectPickTriggers(player, pickedColor) {
  return player.gizmos.filter(
    (g) => g.type === 'pick' && g.effect && g.effect.triggerColors.includes(pickedColor)
  );
}

function collectBuildTriggers(gizmoList, builtCard, fromFile) {
  return gizmoList.filter((g) => {
    if (g.type !== 'build' || !g.effect) return false;
    const e = g.effect;
    // 官方标准规则：彩色/通用装置（color === 'any'）视为同时拥有全部颜色
    if (e.triggerColors && (builtCard.color === 'any' || e.triggerColors.includes(builtCard.color))) return true;
    if (e.triggerFromFile && fromFile) return true;
    if (e.triggerLevel && builtCard.level === e.triggerLevel) return true;
    if (e.triggerLevels && e.triggerLevels.includes(builtCard.level)) return true;
    if (e.triggerType && builtCard.type === e.triggerType) return true;
    return false;
  });
}

function checkEndCondition(state, player) {
  if (state.endTriggered) return;
  const totalCount = player.gizmos.length;
  const level3Count = player.gizmos.filter((g) => g.level === 3).length;
  if (totalCount >= END_GIZMO_COUNT) {
    state.endTriggered = true;
    state.endTriggerInfo = `${player.name} 已建造满 ${END_GIZMO_COUNT} 张装置，本轮结束后结算总分！`;
    addLog(state, `🏁 终局警报：${state.endTriggerInfo}`);
  } else if (level3Count >= END_LEVEL3_COUNT) {
    state.endTriggered = true;
    state.endTriggerInfo = `${player.name} 已建造 ${END_LEVEL3_COUNT} 张 3 级装置，本轮结束后结算总分！`;
    addLog(state, `🏁 终局警报：${state.endTriggerInfo}`);
  }
}

function calculateScoreboard(state) {
  const rows = state.players.map((p, seatIndex) => {
    const cardVp = p.gizmos.reduce((sum, g) => sum + (g.vp || 0), 0);
    const tokenVp = p.vpTokens;
    let bonusVp = 0;
    const eTotal = totalEnergy(p.energy);

    for (const g of p.gizmos) {
      if (g.type === 'upgrade' && g.effect && g.effect.endgameScoring) {
        if (g.effect.endgameScoring === 'energy') bonusVp += eTotal;
        if (g.effect.endgameScoring === 'vpTokens') bonusVp += p.vpTokens;
      }
    }

    return {
      playerId: p.id,
      name: p.name,
      opyUsername: p.isBot ? '' : (p.opyUsername || ''),
      isBot: p.isBot,
      avatarColor: p.avatarColor,
      seatIndex,
      cardVp,
      tokenVp,
      bonusVp,
      totalVp: cardVp + tokenVp + bonusVp,
      gizmoCount: p.gizmos.length,
      energyCount: eTotal
    };
  });

  // 官方 4 级平局顺位：总分 > 已建装置数（含起始卡）> 能量环余球数 > 顺时针距先手最远
  rows.sort((a, b) => {
    if (b.totalVp !== a.totalVp) return b.totalVp - a.totalVp;
    if (b.gizmoCount !== a.gizmoCount) return b.gizmoCount - a.gizmoCount;
    if (b.energyCount !== a.energyCount) return b.energyCount - a.energyCount;
    return b.seatIndex - a.seatIndex;
  });

  return rows;
}

function advanceTurnOrTrigger(state) {
  const player = state.players[state.currentPlayerIndex];
  const stats = getPlayerStats(player);

  if (state.turn.pendingSubAction) {
    const sub = state.turn.pendingSubAction;
    if (sub.type === 'PICK') {
      if (sub.remaining <= 0 || totalEnergy(player.energy) >= stats.storageLimit || state.energyRow.length === 0) {
        if (sub.remaining > 0 && totalEnergy(player.energy) >= stats.storageLimit) {
          addLog(state, `${player.name} 能量环已满，无法继续拿取额外能量球。`);
        }
        state.turn.pendingSubAction = null;
      } else {
        state.turn.phase = 'TRIGGER_QUEUE';
        return;
      }
    } else if (sub.type === 'FILE') {
      const hasAnyDisplay = [1, 2, 3].some((lv) => state.display[lv].length > 0);
      if (sub.remaining <= 0 || stats.forbidFile || player.filed.length >= stats.fileLimit || !hasAnyDisplay) {
        if (sub.remaining > 0) {
          addLog(state, `${player.name} 存档已满或无法存档，跳过免费存档效果。`);
        }
        state.turn.pendingSubAction = null;
      } else {
        state.turn.phase = 'TRIGGER_QUEUE';
        return;
      }
    } else if (sub.type === 'FREE_BUILD_L1') {
      // 官方规则：免费建造 1 级装置可从 1 级展示区或个人存档区选择
      const hasAnyL1 = state.display[1].length > 0 || player.filed.some((c) => c.level === 1);
      if (sub.remaining <= 0 || !hasAnyL1) {
        if (sub.remaining > 0) {
          addLog(state, `展示区与存档区均无 1 级装置，跳过免费建造效果。`);
        }
        state.turn.pendingSubAction = null;
      } else {
        state.turn.phase = 'TRIGGER_QUEUE';
        return;
      }
    } else if (sub.type === 'RESEARCH') {
      const hasAnyDeck = [1, 2, 3].some((lv) => state.decks[lv].length > 0);
      if (sub.remaining <= 0 || stats.forbidResearch || !hasAnyDeck) {
        if (sub.remaining > 0) {
          addLog(state, `${player.name} 无法执行研发或牌堆已空，跳过免费研发效果。`);
        }
        state.turn.pendingSubAction = null;
      } else {
        state.turn.phase = 'TRIGGER_QUEUE';
        return;
      }
    }
  }

  // 如果还有待触发的装置，留在 TRIGGER_QUEUE
  if (state.turn.pendingTriggers.length > 0) {
    state.turn.phase = 'TRIGGER_QUEUE';
    return;
  }

  // 回合结束，切到下一位玩家
  const nextIndex = (state.currentPlayerIndex + 1) % state.players.length;
  if (nextIndex === 0) {
    if (state.endTriggered) {
      state.status = 'finished';
      state.scoreboard = calculateScoreboard(state);
      state.winner = state.scoreboard[0];
      addLog(state, `🏆 游戏结束！冠军是 ${state.winner.name}（${state.winner.totalVp} 分）！`);
      return;
    }
    state.round += 1;
  }

  state.currentPlayerIndex = nextIndex;
  state.turn = createFreshTurn();
}

function getAvailableConverters(state, player) {
  return player.gizmos.filter(
    (g) => g.type === 'converter' && !state.turn.usedConverters.includes(g.id)
  );
}

/**
 * 玩家执行动作统一入口
 */
function handleAction(state, playerId, action) {
  if (state.status !== 'playing') {
    return { ok: false, error: '游戏已经结束' };
  }
  const player = state.players[state.currentPlayerIndex];
  if (player.id !== playerId) {
    return { ok: false, error: '还没轮到你的回合' };
  }

  const stats = getPlayerStats(player);

  // ========================================================
  // 1. 主行动阶段 (MAIN_ACTION)
  // ========================================================
  if (state.turn.phase === 'MAIN_ACTION') {
    if (action.type === 'PICK') {
      const idx = Number(action.index);
      if (!Number.isInteger(idx) || idx < 0 || idx >= state.energyRow.length) {
        return { ok: false, error: '无效的能量球位置' };
      }
      if (totalEnergy(player.energy) >= stats.storageLimit) {
        return { ok: false, error: `你的能量环已满（上限 ${stats.storageLimit} 颗）` };
      }
      const [color] = state.energyRow.splice(idx, 1);
      player.energy[color]++;
      refillEnergyRow(state);
      addLog(state, `${player.name} 从滑道拿取了 1 颗【${COLOR_META[color].name}球】。`);
      enqueueTriggers(state, player, collectPickTriggers(player, color));
      advanceTurnOrTrigger(state);
      return { ok: true };
    }

    if (action.type === 'FILE') {
      if (stats.forbidFile) {
        return { ok: false, error: '你的装置禁止执行存档行动' };
      }
      if (player.filed.length >= stats.fileLimit) {
        return { ok: false, error: `你的存档区已满（上限 ${stats.fileLimit} 张）` };
      }
      const found = takeFromDisplay(state, action.cardId);
      if (!found) {
        return { ok: false, error: '场上未找到该装置卡' };
      }
      player.filed.push(found.card);
      refillDisplay(state, found.level);
      addLog(state, `${player.name} 存档了 ${found.level} 级装置「${found.card.title}」。`);
      enqueueTriggers(state, player, collectFileTriggers(player));
      advanceTurnOrTrigger(state);
      return { ok: true };
    }

    if (action.type === 'BUILD') {
      const source = action.source === 'file' ? 'file' : 'display';
      let card = null;
      let level = null;

      if (source === 'file') {
        card = player.filed.find((c) => c.id === action.cardId);
        if (!card) return { ok: false, error: '存档区未找到该装置卡' };
      } else {
        for (const lv of [1, 2, 3]) {
          const hit = state.display[lv].find((c) => c.id === action.cardId);
          if (hit) {
            card = hit;
            level = lv;
            break;
          }
        }
        if (!card) return { ok: false, error: '场上未找到该装置卡' };
      }

      const cost = getEffectiveCost(player, card, source);
      const payment = findBestPayment(player.energy, getAvailableConverters(state, player), card.color, cost);
      if (!payment.canPay) {
        return { ok: false, error: '能量球不足以建造该装置' };
      }

      // 扣球并放回分配器（自动补满滑道）
      for (const c of COLORS) {
        player.energy[c] -= payment.spend[c];
      }
      returnEnergyToBag(state, payment.spend);
      for (const cid of payment.usedConverterIds) {
        if (!state.turn.usedConverters.includes(cid)) state.turn.usedConverters.push(cid);
      }

      // 从原位置移除
      if (source === 'file') {
        player.filed = player.filed.filter((c) => c.id !== card.id);
      } else {
        state.display[level] = state.display[level].filter((c) => c.id !== card.id);
        refillDisplay(state, level);
      }

      // 先扫描既有装置触发，再将新卡放入面板（官方规则：刚建好的卡不触发自己，但可被同回合后续连锁触发）
      const triggers = collectBuildTriggers(player.gizmos, card, source === 'file');
      player.gizmos.push(card);

      const convText = payment.usedConverterIds.length > 0 ? `（启动 ${payment.usedConverterIds.length} 个转换器）` : '';
      const fromText = source === 'file' ? '从存档区' : '';
      addLog(state, `${player.name} ${fromText}建造了 ${card.level} 级装置「${card.title}」${convText}！`);

      checkEndCondition(state, player);
      enqueueTriggers(state, player, triggers);
      advanceTurnOrTrigger(state);
      return { ok: true };
    }

    if (action.type === 'RESEARCH') {
      if (stats.forbidResearch) {
        return { ok: false, error: '你的装置禁止执行研发行动' };
      }
      const lv = Number(action.level);
      if (![1, 2, 3].includes(lv)) {
        return { ok: false, error: '无效的研发等级' };
      }
      if (state.decks[lv].length === 0) {
        return { ok: false, error: `${lv} 级牌堆已经抽空` };
      }
      const count = Math.min(stats.researchLimit, state.decks[lv].length);
      const revealed = state.decks[lv].splice(0, count);
      state.turn.phase = 'RESEARCH_CHOICE';
      state.turn.researchCards = { level: lv, cards: revealed };
      addLog(state, `${player.name} 正在研发 ${lv} 级牌堆（查看了 ${count} 张图纸）...`);
      return { ok: true };
    }

    if (action.type === 'PASS') {
      // 官方规则：每回合必须执行 4 选 1 主行动，仅在完全无任何合法行动时才允许跳过
      if (hasAnyLegalMainAction(state, player)) {
        return { ok: false, error: '官方规则规定每回合必须执行拿球/建造/存档/研发之一（当前仍有可执行行动）' };
      }
      addLog(state, `${player.name} 当前无任何可执行行动，跳过本回合。`);
      advanceTurnOrTrigger(state);
      return { ok: true };
    }

    return { ok: false, error: '当前阶段不支持该操作' };
  }

  // ========================================================
  // 2. 研发选择阶段 (RESEARCH_CHOICE)
  // ========================================================
  if (state.turn.phase === 'RESEARCH_CHOICE') {
    const rc = state.turn.researchCards;
    if (!rc) {
      state.turn.phase = 'MAIN_ACTION';
      return { ok: false, error: '研发状态异常' };
    }

    if (action.type === 'RESEARCH_CANCEL') {
      state.decks[rc.level].push(...rc.cards);
      state.turn.researchCards = null;
      addLog(state, `${player.name} 结束了研发，将图纸放回 ${rc.level} 级牌堆底部。`);
      advanceTurnOrTrigger(state);
      return { ok: true };
    }

    if (action.type === 'RESEARCH_FILE') {
      if (stats.forbidFile) {
        return { ok: false, error: '你的装置禁止执行存档行动' };
      }
      if (player.filed.length >= stats.fileLimit) {
        return { ok: false, error: `你的存档区已满（上限 ${stats.fileLimit} 张）` };
      }
      const idx = rc.cards.findIndex((c) => c.id === action.cardId);
      if (idx === -1) return { ok: false, error: '未在研发卡牌中找到该装置' };

      const [chosen] = rc.cards.splice(idx, 1);
      state.decks[rc.level].push(...rc.cards);
      state.turn.researchCards = null;

      player.filed.push(chosen);
      addLog(state, `${player.name} 研发并存档了 ${chosen.level} 级装置「${chosen.title}」。`);
      enqueueTriggers(state, player, collectFileTriggers(player));
      advanceTurnOrTrigger(state);
      return { ok: true };
    }

    if (action.type === 'RESEARCH_BUILD') {
      const idx = rc.cards.findIndex((c) => c.id === action.cardId);
      if (idx === -1) return { ok: false, error: '未在研发卡牌中找到该装置' };

      const card = rc.cards[idx];
      const cost = getEffectiveCost(player, card, 'research');
      const payment = findBestPayment(player.energy, getAvailableConverters(state, player), card.color, cost);
      if (!payment.canPay) {
        return { ok: false, error: '能量球不足以建造该研发装置' };
      }

      // 扣球并放回分配器（自动补满滑道）
      for (const c of COLORS) {
        player.energy[c] -= payment.spend[c];
      }
      returnEnergyToBag(state, payment.spend);
      for (const cid of payment.usedConverterIds) {
        if (!state.turn.usedConverters.includes(cid)) state.turn.usedConverters.push(cid);
      }

      rc.cards.splice(idx, 1);
      state.decks[rc.level].push(...rc.cards);
      state.turn.researchCards = null;

      const triggers = collectBuildTriggers(player.gizmos, card, false);
      player.gizmos.push(card);
      addLog(state, `${player.name} 研发并直接建造了 ${card.level} 级装置「${card.title}」！`);
      checkEndCondition(state, player);
      enqueueTriggers(state, player, triggers);
      advanceTurnOrTrigger(state);
      return { ok: true };
    }

    return { ok: false, error: '请先完成研发选择' };
  }

  // ========================================================
  // 3. 连锁触发阶段 (TRIGGER_QUEUE)
  // ========================================================
  if (state.turn.phase === 'TRIGGER_QUEUE') {
    if (state.turn.pendingSubAction) {
      const sub = state.turn.pendingSubAction;

      if (action.type === 'SKIP_SUB_ACTION') {
        state.turn.pendingSubAction = null;
        addLog(state, `${player.name} 跳过了剩余的连锁子动作。`);
        advanceTurnOrTrigger(state);
        return { ok: true };
      }

      if (sub.type === 'PICK' && action.type === 'SUB_PICK') {
        const idx = Number(action.index);
        if (!Number.isInteger(idx) || idx < 0 || idx >= state.energyRow.length) {
          return { ok: false, error: '无效的能量球位置' };
        }
        if (totalEnergy(player.energy) >= stats.storageLimit) {
          state.turn.pendingSubAction = null;
          advanceTurnOrTrigger(state);
          return { ok: true };
        }
        const [color] = state.energyRow.splice(idx, 1);
        player.energy[color]++;
        refillEnergyRow(state);
        sub.remaining -= 1;
        addLog(state, `⚡ 连锁拿球：${player.name} 免费拿取了 1 颗【${COLOR_META[color].name}球】。`);
        enqueueTriggers(state, player, collectPickTriggers(player, color));
        advanceTurnOrTrigger(state);
        return { ok: true };
      }

      if (sub.type === 'FILE' && action.type === 'SUB_FILE') {
        if (stats.forbidFile || player.filed.length >= stats.fileLimit) {
          state.turn.pendingSubAction = null;
          advanceTurnOrTrigger(state);
          return { ok: true };
        }
        const found = takeFromDisplay(state, action.cardId);
        if (!found) return { ok: false, error: '场上未找到该装置卡' };
        player.filed.push(found.card);
        refillDisplay(state, found.level);
        sub.remaining -= 1;
        addLog(state, `⚡ 连锁存档：${player.name} 免费存档了「${found.card.title}」。`);
        enqueueTriggers(state, player, collectFileTriggers(player));
        advanceTurnOrTrigger(state);
        return { ok: true };
      }

      if (sub.type === 'FREE_BUILD_L1' && action.type === 'SUB_FREE_BUILD') {
        // 官方规则：允许从 1 级展示区或个人存档区免费建造 1 级装置
        let card = null;
        let fromFile = false;

        if (action.source === 'file') {
          const fIdx = player.filed.findIndex((c) => c.id === action.cardId && c.level === 1);
          if (fIdx === -1) return { ok: false, error: '存档区未找到该 1 级装置卡' };
          [card] = player.filed.splice(fIdx, 1);
          fromFile = true;
        } else if (action.source === 'display') {
          const dIdx = state.display[1].findIndex((c) => c.id === action.cardId);
          if (dIdx === -1) return { ok: false, error: '请选择 1 级展示区中的装置卡' };
          [card] = state.display[1].splice(dIdx, 1);
          refillDisplay(state, 1);
        } else {
          // 兼容未传 source 的旧客户端：先查展示区 1 级，再查存档区 1 级
          const dIdx = state.display[1].findIndex((c) => c.id === action.cardId);
          if (dIdx !== -1) {
            [card] = state.display[1].splice(dIdx, 1);
            refillDisplay(state, 1);
          } else {
            const fIdx = player.filed.findIndex((c) => c.id === action.cardId && c.level === 1);
            if (fIdx === -1) return { ok: false, error: '请选择展示区或存档区中的 1 级装置卡' };
            [card] = player.filed.splice(fIdx, 1);
            fromFile = true;
          }
        }

        sub.remaining -= 1;
        const triggers = collectBuildTriggers(player.gizmos, card, fromFile);
        player.gizmos.push(card);
        const fromText = fromFile ? '从存档区' : '';
        addLog(state, `⚡ 连锁免费建造：${player.name} ${fromText}免费建成了 1 级装置「${card.title}」！`);
        checkEndCondition(state, player);
        enqueueTriggers(state, player, triggers);
        advanceTurnOrTrigger(state);
        return { ok: true };
      }

      if (sub.type === 'RESEARCH' && action.type === 'SUB_RESEARCH') {
        if (stats.forbidResearch) {
          state.turn.pendingSubAction = null;
          advanceTurnOrTrigger(state);
          return { ok: true };
        }
        const lv = Number(action.level);
        if (![1, 2, 3].includes(lv)) {
          return { ok: false, error: '无效的研发等级' };
        }
        if (state.decks[lv].length === 0) {
          return { ok: false, error: `${lv} 级牌堆已经抽空` };
        }
        const count = Math.min(stats.researchLimit, state.decks[lv].length);
        const revealed = state.decks[lv].splice(0, count);
        sub.remaining -= 1;
        if (sub.remaining <= 0) {
          state.turn.pendingSubAction = null;
        }
        state.turn.phase = 'RESEARCH_CHOICE';
        state.turn.researchCards = { level: lv, cards: revealed };
        addLog(state, `⚡ 连锁研发：${player.name} 正在研发 ${lv} 级牌堆（查看了 ${count} 张图纸）...`);
        return { ok: true };
      }

      return { ok: false, error: '请先完成当前的连锁选择动作' };
    }

    // 3B. 选择要触发哪个装置
    if (action.type === 'TRIGGER_GIZMO') {
      const res = executeSingleTrigger(state, player, action.gizmoId);
      if (!res.ok) return res;
      advanceTurnOrTrigger(state);
      return { ok: true };
    }

    if (action.type === 'TRIGGER_ALL_AUTO') {
      let safety = 30;
      while (
        safety-- > 0 &&
        state.status === 'playing' &&
        state.turn.phase === 'TRIGGER_QUEUE' &&
        !state.turn.pendingSubAction &&
        state.turn.pendingTriggers.length > 0
      ) {
        const autoId = state.turn.pendingTriggers.find((gid) => {
          const g = player.gizmos.find((x) => x.id === gid);
          return g && g.effect && ['draw', 'vp', 'vpAndDraw'].includes(g.effect.action);
        });
        const nextId = autoId || state.turn.pendingTriggers[0];
        executeSingleTrigger(state, player, nextId);
        advanceTurnOrTrigger(state);
        if (state.turn.pendingSubAction) break;
      }
      return { ok: true };
    }

    if (action.type === 'SKIP_TRIGGERS') {
      state.turn.pendingTriggers = [];
      state.turn.pendingSubAction = null;
      advanceTurnOrTrigger(state);
      return { ok: true };
    }
  }

  return { ok: false, error: '无法识别的操作' };
}

function takeFromDisplay(state, cardId) {
  for (const lv of [1, 2, 3]) {
    const idx = state.display[lv].findIndex((c) => c.id === cardId);
    if (idx !== -1) {
      const [card] = state.display[lv].splice(idx, 1);
      return { card, level: lv };
    }
  }
  return null;
}

function executeSingleTrigger(state, player, gizmoId) {
  const idx = state.turn.pendingTriggers.indexOf(gizmoId);
  if (idx === -1) return { ok: false, error: '该装置当前不可触发' };
  const gizmo = player.gizmos.find((g) => g.id === gizmoId);
  if (!gizmo || !gizmo.effect) return { ok: false, error: '未找到装置' };

  state.turn.pendingTriggers.splice(idx, 1);
  state.turn.usedGizmos.push(gizmo.id);
  state.turn.comboCount += 1;

  const e = gizmo.effect;
  const comboBadge = state.turn.comboCount >= 2 ? ` [Combo x${state.turn.comboCount}!]` : '';

  if (e.action === 'draw') {
    const drawn = drawEnergyForPlayer(state, player, e.count);
    const desc = drawn.length > 0
      ? `盲抽获得 ${drawn.map((c) => COLOR_META[c].name + '球').join('、')}`
      : '能量环已满，未能抽球';
    addLog(state, `⚡ 触发「${gizmo.title}」：${player.name} ${desc}${comboBadge}`);
  } else if (e.action === 'vp') {
    player.vpTokens += e.count;
    addLog(state, `⚡ 触发「${gizmo.title}」：${player.name} 获得 +${e.count} 分${comboBadge}`);
  } else if (e.action === 'vpAndDraw') {
    player.vpTokens += e.vp;
    const drawn = drawEnergyForPlayer(state, player, e.draw);
    const drawTxt = drawn.length > 0 ? `并盲抽 ${drawn.map((c) => COLOR_META[c].name + '球').join('、')}` : '（能量环已满）';
    addLog(state, `⚡ 触发「${gizmo.title}」：${player.name} 获得 +${e.vp} 分${drawTxt}${comboBadge}`);
  } else if (e.action === 'pick') {
    addLog(state, `⚡ 触发「${gizmo.title}」：${player.name} 可从滑道免费拿取 ${e.count} 颗球${comboBadge}`);
    state.turn.pendingSubAction = {
      type: 'PICK',
      remaining: e.count,
      sourceCardId: gizmo.id,
      sourceTitle: gizmo.title
    };
  } else if (e.action === 'vpAndPick') {
    player.vpTokens += e.vp;
    addLog(state, `⚡ 触发「${gizmo.title}」：${player.name} 获得 +${e.vp} 分并可免费拿取 ${e.pick} 颗球${comboBadge}`);
    state.turn.pendingSubAction = {
      type: 'PICK',
      remaining: e.pick,
      sourceCardId: gizmo.id,
      sourceTitle: gizmo.title
    };
  } else if (e.action === 'file') {
    addLog(state, `⚡ 触发「${gizmo.title}」：${player.name} 可免费存档 ${e.count} 张装置${comboBadge}`);
    state.turn.pendingSubAction = {
      type: 'FILE',
      remaining: e.count,
      sourceCardId: gizmo.id,
      sourceTitle: gizmo.title
    };
  } else if (e.action === 'freeBuildLevel1') {
    addLog(state, `⚡ 触发「${gizmo.title}」：${player.name} 可免费建造 1 张 1 级装置（展示区/存档区均可）${comboBadge}`);
    state.turn.pendingSubAction = {
      type: 'FREE_BUILD_L1',
      remaining: e.count,
      sourceCardId: gizmo.id,
      sourceTitle: gizmo.title
    };
  } else if (e.action === 'research') {
    addLog(state, `⚡ 触发「${gizmo.title}」：${player.name} 可免费执行 1 次研发行动${comboBadge}`);
    state.turn.pendingSubAction = {
      type: 'RESEARCH',
      remaining: e.count || 1,
      sourceCardId: gizmo.id,
      sourceTitle: gizmo.title
    };
  }

  return { ok: true };
}

/**
 * 为特定客户端构建视角状态（隐藏他人研发中的手牌、附加每张卡的当前可买提示）
 */
// 只预览主行动拿球对手中资源的影响。按颜色和实际价格共用支付结果，
// 同一回合重复广播或聊天不重算。不会改动牌堆、随机数或玩家的能量。
const pickCache = new WeakMap();
function previewPick(state, player, affordability) {
  if (state.status !== 'playing' || state.turn.phase !== 'MAIN_ACTION' ||
      totalEnergy(player.energy) >= getPlayerStats(player).storageLimit) return {};
  const cached = pickCache.get(state.turn);
  if (cached) return cached;
  const cards = [...Object.values(state.display).flat(), ...player.filed];
  const converters = getAvailableConverters(state, player);
  const result = {};
  for (const color of new Set(state.energyRow)) {
    const energy = { ...player.energy, [color]: player.energy[color] + 1 };
    const costs = new Map();
    const unlock = [];
    for (const card of cards) {
      const aff = affordability['display:' + card.id] || affordability['file:' + card.id];
      if (!aff || aff.canPay) continue;
      const key = card.color + aff.effectiveCost;
      if (!costs.has(key)) {
        const canPay = converters.length
          ? findBestPayment(energy, converters, card.color, aff.effectiveCost).canPay
          : (card.color === 'any' ? totalEnergy(energy) : energy[card.color]) >= aff.effectiveCost;
        costs.set(key, canPay);
      }
      if (costs.get(key)) unlock.push(card.id);
    }
    result[color] = { unlock, triggers: collectPickTriggers(player, color).map(c => c.id) };
  }
  pickCache.set(state.turn, result);
  return result;
}

function buildClientView(state, viewerId) {
  const currentPlayer = state.players[state.currentPlayerIndex];
  const isMyTurn = state.status === 'playing' && currentPlayer.id === viewerId;
  const viewer = state.players.find((p) => p.id === viewerId);

  const affordability = {};
  if (viewer && state.status === 'playing') {
    const availConvs = isMyTurn
      ? getAvailableConverters(state, viewer)
      : viewer.gizmos.filter((g) => g.type === 'converter');

    for (const lv of [1, 2, 3]) {
      for (const card of state.display[lv]) {
        const cost = getEffectiveCost(viewer, card, 'display');
        affordability[`display:${card.id}`] = {
          effectiveCost: cost,
          ...findBestPayment(viewer.energy, availConvs, card.color, cost)
        };
      }
    }
    for (const card of viewer.filed) {
      const cost = getEffectiveCost(viewer, card, 'file');
      affordability[`file:${card.id}`] = {
        effectiveCost: cost,
        ...findBestPayment(viewer.energy, availConvs, card.color, cost)
      };
    }
    if (isMyTurn && state.turn.researchCards) {
      for (const card of state.turn.researchCards.cards) {
        const cost = getEffectiveCost(viewer, card, 'research');
        affordability[`research:${card.id}`] = {
          effectiveCost: cost,
          ...findBestPayment(viewer.energy, availConvs, card.color, cost)
        };
      }
    }
  }

  const canPass = isMyTurn && state.turn.phase === 'MAIN_ACTION' && !hasAnyLegalMainAction(state, currentPlayer);

  return {
    status: state.status,
    round: state.round,
    currentPlayerIndex: state.currentPlayerIndex,
    currentPlayerId: currentPlayer.id,
    canPass,
    endTriggered: state.endTriggered,
    endTriggerInfo: state.endTriggerInfo,
    energyRow: state.energyRow,
    energyBagCount: state.energyBag.length,
    deckCounts: {
      1: state.decks[1].length,
      2: state.decks[2].length,
      3: state.decks[3].length
    },
    display: state.display,
    players: state.players.map((p) => ({
      ...p,
      opyUsername: p.isBot ? '' : (p.opyUsername || ''),
      stats: getPlayerStats(p),
      totalEnergy: totalEnergy(p.energy),
      currentScore: p.gizmos.reduce((s, g) => s + (g.vp || 0), 0) + p.vpTokens
    })),
    turn: {
      phase: state.turn.phase,
      usedGizmos: state.turn.usedGizmos,
      usedConverters: state.turn.usedConverters,
      pendingTriggers: state.turn.pendingTriggers,
      pendingSubAction: state.turn.pendingSubAction,
      comboCount: state.turn.comboCount,
      researchCards: isMyTurn ? state.turn.researchCards : (state.turn.researchCards ? { level: state.turn.researchCards.level, count: state.turn.researchCards.cards.length } : null)
    },
    affordability,
    pickPreview: isMyTurn && viewer ? previewPick(state, viewer, affordability) : {},
    logs: state.logs.slice(0, 30),
    winner: state.winner,
    scoreboard: state.scoreboard
  };
}

/**
 * 智能 AI 决策
 */
function decideBotAction(state) {
  const player = state.players[state.currentPlayerIndex];
  if (!player || !player.isBot || state.status !== 'playing') return null;

  const stats = getPlayerStats(player);
  const availConvs = getAvailableConverters(state, player);

  // 1. 连锁触发阶段
  if (state.turn.phase === 'TRIGGER_QUEUE') {
    if (state.turn.pendingSubAction) {
      const sub = state.turn.pendingSubAction;
      if (sub.type === 'PICK') {
        const bestIdx = chooseBestMarbleIndex(state, player);
        return bestIdx >= 0 ? { type: 'SUB_PICK', index: bestIdx } : { type: 'SKIP_SUB_ACTION' };
      }
      if (sub.type === 'FILE') {
        const bestCard = chooseBestFileCard(state);
        return bestCard ? { type: 'SUB_FILE', cardId: bestCard.id } : { type: 'SKIP_SUB_ACTION' };
      }
      if (sub.type === 'FREE_BUILD_L1') {
        const l1Options = [
          ...player.filed
            .filter((c) => c.level === 1)
            .map((c) => ({ card: c, source: 'file', score: scoreCardForBot(player, c, true) + 1.2 })),
          ...state.display[1]
            .map((c) => ({ card: c, source: 'display', score: scoreCardForBot(player, c, false) }))
        ];
        if (l1Options.length > 0) {
          l1Options.sort((a, b) => b.score - a.score);
          return { type: 'SUB_FREE_BUILD', cardId: l1Options[0].card.id, source: l1Options[0].source };
        }
        return { type: 'SKIP_SUB_ACTION' };
      }
      if (sub.type === 'RESEARCH') {
        if (!stats.forbidResearch) {
          for (const lv of [2, 1, 3]) {
            if (state.decks[lv].length > 0) return { type: 'SUB_RESEARCH', level: lv };
          }
        }
        return { type: 'SKIP_SUB_ACTION' };
      }
    }
    if (state.turn.pendingTriggers.length > 0) {
      return { type: 'TRIGGER_GIZMO', gizmoId: state.turn.pendingTriggers[0] };
    }
    return { type: 'SKIP_TRIGGERS' };
  }

  // 2. 研发阶段
  if (state.turn.phase === 'RESEARCH_CHOICE' && state.turn.researchCards) {
    const cards = state.turn.researchCards.cards;
    const buildable = cards
      .filter((c) => findBestPayment(player.energy, availConvs, c.color, getEffectiveCost(player, c, 'research')).canPay)
      .sort((a, b) => scoreCardForBot(player, b, false) - scoreCardForBot(player, a, false));
    if (buildable.length > 0) {
      return { type: 'RESEARCH_BUILD', cardId: buildable[0].id };
    }
    if (!stats.forbidFile && player.filed.length < stats.fileLimit && cards.length > 0) {
      const best = [...cards].sort((a, b) => scoreCardForBot(player, b, false) - scoreCardForBot(player, a, false))[0];
      return { type: 'RESEARCH_FILE', cardId: best.id };
    }
    return { type: 'RESEARCH_CANCEL' };
  }

  // 3. 主行动阶段
  const candidates = [];
  for (const card of player.filed) {
    const cost = getEffectiveCost(player, card, 'file');
    if (findBestPayment(player.energy, availConvs, card.color, cost).canPay) {
      candidates.push({ card, source: 'file', score: scoreCardForBot(player, card, true) + 1.5 });
    }
  }
  for (const lv of [3, 2, 1]) {
    for (const card of state.display[lv]) {
      const cost = getEffectiveCost(player, card, 'display');
      if (findBestPayment(player.energy, availConvs, card.color, cost).canPay) {
        candidates.push({ card, source: 'display', score: scoreCardForBot(player, card, false) });
      }
    }
  }

  if (candidates.length > 0) {
    candidates.sort((a, b) => b.score - a.score);
    return { type: 'BUILD', source: candidates[0].source, cardId: candidates[0].card.id };
  }

  const eCount = totalEnergy(player.energy);
  const fileTriggersCount = player.gizmos.filter((g) => g.type === 'file').length;
  if (!stats.forbidFile && player.filed.length < stats.fileLimit && (fileTriggersCount >= 2 || eCount >= stats.storageLimit - 1)) {
    const bestFile = chooseBestFileCard(state);
    if (bestFile) return { type: 'FILE', cardId: bestFile.id };
  }

  if (eCount < stats.storageLimit && state.energyRow.length > 0) {
    const bestIdx = chooseBestMarbleIndex(state, player);
    if (bestIdx >= 0) return { type: 'PICK', index: bestIdx };
  }

  if (!stats.forbidFile && player.filed.length < stats.fileLimit) {
    const bestFile = chooseBestFileCard(state);
    if (bestFile) return { type: 'FILE', cardId: bestFile.id };
  }
  if (!stats.forbidResearch) {
    for (const lv of [2, 1, 3]) {
      if (state.decks[lv].length > 0) return { type: 'RESEARCH', level: lv };
    }
  }

  return { type: 'PASS' };
}

function scoreCardForBot(player, card, fromFile = false) {
  let s = (card.vp || 0) * 2 + card.level * 1.5;
  if (card.type === 'upgrade' && card.effect) {
    if (card.effect.endgameScoring === 'energy') s += totalEnergy(player.energy) + 3;
    if (card.effect.endgameScoring === 'vpTokens') s += player.vpTokens * 1.5 + 3;
    if (card.effect.storage) s += card.effect.storage * 1.2;
    if (card.effect.discountLevel2 || card.effect.discountFromFile || card.effect.discountResearch) s += 2;
  }
  if (card.type === 'converter') {
    s += card.effect?.kind === 'dualDouble' ? 3.5 : (card.effect?.maxCount === 2 ? 2.8 : 2.2);
  }
  const triggers = collectBuildTriggers(player.gizmos, card, fromFile);
  s += triggers.length * 2.5;
  return s;
}

function chooseBestMarbleIndex(state, player) {
  if (state.energyRow.length === 0) return -1;
  let bestIdx = 0;
  let bestScore = -1;

  for (let i = 0; i < state.energyRow.length; i++) {
    const col = state.energyRow[i];
    let s = 1;
    s += collectPickTriggers(player, col).length * 4;
    for (const c of player.filed) {
      if (c.color === col || c.color === 'any') s += 3.5;
    }
    for (const lv of [2, 1, 3]) {
      for (const c of state.display[lv]) {
        if (c.color === col) s += lv === 2 ? 1.8 : 1.2;
      }
    }
    if (s > bestScore) {
      bestScore = s;
      bestIdx = i;
    }
  }
  return bestIdx;
}

function chooseBestFileCard(state) {
  const all = [...state.display[3], ...state.display[2], ...state.display[1]];
  if (all.length === 0) return null;
  all.sort((a, b) => (b.vp + b.level * 2) - (a.vp + a.level * 2));
  return all[0];
}

module.exports = {
  COLORS,
  COLOR_META,
  DISPLAY_COUNTS,
  ENERGY_ROW_SIZE,
  END_GIZMO_COUNT,
  END_LEVEL3_COUNT,
  createGameState,
  handleAction,
  buildClientView,
  decideBotAction,
  getPlayerStats,
  getEffectiveCost,
  hasAnyLegalMainAction,
  findBestPayment,
  calculateScoreboard
};
