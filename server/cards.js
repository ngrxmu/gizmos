/**
 * 《爆珠发明》（Gizmos）官方标准版装置卡库（0/1/2/3 级，共 108 张公共卡 + 起始卡）
 * 严格对齐 CMON 官方规则书与 List of Effects：
 * - 起始卡（0 级）：存档时盲抽 1 颗能量球（计入 16 张终局装置数）
 * - 1 级（36 张，1 费 1 分）：升级 / 单色转换(1->1任) / 存档触发 / 拿球触发 / 建造触发
 * - 2 级（36 张，2~3 费 2~3 分）：扩容升级 / 1~2 球变任意转换器 / 单色 1 变 2 倍增器 / 进阶触发
 * - 3 级（36 张，每局随机取 16 张）：
 *   - 4 张 7 费彩色通用卡（能量环终局计分 ×2、VP 标记终局计分 ×2）
 *   - 4 张 4 费有色禁手高分卡（禁存档 7 分 ×2、禁研发 8 分 ×2）
 *   - 仅含官方三种折扣（2 级折扣 / 存档建造折扣 / 研发建造折扣，无 3 级折扣）
 *   - 官方双色双效倍增转换器（dualDouble：两指定色各可 1 变 2）与任意色 1->1 转换器
 *   - 建造触发含：拿 2 球、免费建 1 级（含展示区/存档区）、免费研发、建造 2 级触发、建造转换器触发
 */

const COLORS = ['red', 'yellow', 'blue', 'black'];

const COLOR_META = {
  red: { name: '红', label: '热能', short: '红' },
  yellow: { name: '黄', label: '电能', short: '黄' },
  blue: { name: '蓝', label: '原子', short: '蓝' },
  black: { name: '黑', label: '电池', short: '黑' },
  any: { name: '任意', label: '通用', short: '任' }
};

function colorNames(cols) {
  return cols.map((c) => COLOR_META[c].name).join('/');
}

function createStarterCard(playerIndex) {
  return {
    id: `L0-starter-${playerIndex}`,
    level: 0,
    color: 'any',
    cost: 0,
    vp: 0,
    type: 'file',
    title: '基础档案柜',
    desc: '存档时：随机盲抽 1 颗能量球',
    effect: { action: 'draw', count: 1 }
  };
}

function buildLevel1Deck() {
  const cards = [];
  let seq = 1;
  const add = (card) => cards.push({ id: `L1-${seq++}`, level: 1, cost: 1, vp: 1, ...card });

  // 1. 升级卡 (4张，每色1张)
  add({
    color: 'red', type: 'upgrade', title: '热能扩容槽',
    desc: '能量环上限 +1，研发看牌 +1',
    effect: { storage: 1, research: 1 }
  });
  add({
    color: 'blue', type: 'upgrade', title: '原子储藏仓',
    desc: '能量环上限 +1，存档上限 +1',
    effect: { storage: 1, fileLimit: 1 }
  });
  add({
    color: 'yellow', type: 'upgrade', title: '电磁索引架',
    desc: '存档上限 +1，研发看牌 +1',
    effect: { fileLimit: 1, research: 1 }
  });
  add({
    color: 'black', type: 'upgrade', title: '高密蓄电池',
    desc: '能量环上限 +2',
    effect: { storage: 2 }
  });

  // 2. 转换卡 (4张，每色1张：1 颗本色 -> 1 颗任意色)
  for (const c of COLORS) {
    add({
      color: c, type: 'converter', title: `${COLOR_META[c].label}转换器`,
      desc: `建造时：1 颗${COLOR_META[c].name}球可视为 1 颗任意颜色球`,
      effect: { kind: 'toAny', fromColors: [c], maxCount: 1 }
    });
  }

  // 3. 存档触发卡 (4张，每色1张)
  add({
    color: 'red', type: 'file', title: '热能归档臂',
    desc: '存档时：从滑道免费拿取 1 颗球',
    effect: { action: 'pick', count: 1 }
  });
  add({
    color: 'blue', type: 'file', title: '蓝图抓取器',
    desc: '存档时：从滑道免费拿取 1 颗球',
    effect: { action: 'pick', count: 1 }
  });
  add({
    color: 'yellow', type: 'file', title: '灵感记录仪',
    desc: '存档时：立刻获得 1 分',
    effect: { action: 'vp', count: 1 }
  });
  add({
    color: 'black', type: 'file', title: '专利登记机',
    desc: '存档时：立刻获得 1 分',
    effect: { action: 'vp', count: 1 }
  });

  // 4. 拿球触发卡 (12张，每色3张)
  const pickPairs = [
    ['red', ['red']], ['red', ['yellow']], ['red', ['black']],
    ['yellow', ['yellow']], ['yellow', ['blue']], ['yellow', ['red']],
    ['blue', ['blue']], ['blue', ['black']], ['blue', ['yellow']],
    ['black', ['black']], ['black', ['red']], ['black', ['blue']]
  ];
  for (const [cardColor, triggerColors] of pickPairs) {
    add({
      color: cardColor, type: 'pick',
      title: `${COLOR_META[triggerColors[0]].label}感应器`,
      desc: `拿取${colorNames(triggerColors)}球时：随机盲抽 1 颗球`,
      effect: { triggerColors, action: 'draw', count: 1 }
    });
  }

  // 5. 建造触发卡 (12张，每色3张)
  const buildSpecs = [
    ['red', ['blue'], 'pick', 1, '热能联动阀', '建造蓝卡时：从滑道免费拿 1 球'],
    ['red', ['yellow'], 'vp', 1, '熔炉计分器', '建造黄卡时：立刻获得 1 分'],
    ['red', ['black'], 'file', 1, '热压归档机', '建造黑卡时：免费存档 1 张卡'],

    ['yellow', ['red'], 'pick', 1, '电弧牵引爪', '建造红卡时：从滑道免费拿 1 球'],
    ['yellow', ['black'], 'vp', 1, '高压记录仪', '建造黑卡时：立刻获得 1 分'],
    ['yellow', ['blue'], 'file', 1, '脉冲归档仪', '建造蓝卡时：免费存档 1 张卡'],

    ['blue', ['black'], 'pick', 1, '量子采集器', '建造黑卡时：从滑道免费拿 1 球'],
    ['blue', ['red'], 'vp', 1, '核能计分表', '建造红卡时：立刻获得 1 分'],
    ['blue', ['yellow'], 'file', 1, '分子档案库', '建造黄卡时：免费存档 1 张卡'],

    ['black', ['yellow'], 'pick', 1, '电容吸球管', '建造黄卡时：从滑道免费拿 1 球'],
    ['black', ['blue'], 'vp', 1, '碳基计分器', '建造蓝卡时：立刻获得 1 分'],
    ['black', ['red'], 'file', 1, '黑盒档案机', '建造红卡时：免费存档 1 张卡']
  ];
  for (const [color, triggerColors, action, count, title, desc] of buildSpecs) {
    add({
      color, type: 'build', title, desc,
      effect: { triggerColors, action, count }
    });
  }

  return cards;
}

function buildLevel2Deck() {
  const cards = [];
  let seq = 1;
  const add = (card) => cards.push({ id: `L2-${seq++}`, level: 2, ...card });

  // 1. 升级卡 (4张，每色1张：官方 2 级扩容升级)
  add({
    color: 'red', cost: 2, vp: 2, type: 'upgrade', title: '双联储能环',
    desc: '能量环上限 +2，存档上限 +1',
    effect: { storage: 2, fileLimit: 1 }
  });
  add({
    color: 'blue', cost: 2, vp: 2, type: 'upgrade', title: '超导研发台',
    desc: '能量环上限 +2，研发看牌 +1',
    effect: { storage: 2, research: 1 }
  });
  add({
    color: 'yellow', cost: 3, vp: 3, type: 'upgrade', title: '全向扩展坞',
    desc: '能量环上限 +2，存档上限 +1，研发看牌 +1',
    effect: { storage: 2, fileLimit: 1, research: 1 }
  });
  add({
    color: 'black', cost: 3, vp: 3, type: 'upgrade', title: '重载储能舱',
    desc: '能量环上限 +3',
    effect: { storage: 3 }
  });

  // 2. 转换卡 (8张，每色2张)
  // 2A. 官方双效色转：1 或 2 颗指定色球 -> 等量任意色球
  for (const c of COLORS) {
    add({
      color: c, cost: 2, vp: 2, type: 'converter',
      title: `双联${COLOR_META[c].label}转换器`,
      desc: `建造时：1 或 2 颗${COLOR_META[c].name}球可视为等量任意颜色球`,
      effect: { kind: 'toAny', fromColors: [c], maxCount: 2 }
    });
  }
  // 2B. 官方倍增转换：1 颗指定色球 -> 2 颗同色球
  for (const c of COLORS) {
    add({
      color: c, cost: 3, vp: 3, type: 'converter',
      title: `${COLOR_META[c].label}倍增管`,
      desc: `建造时：1 颗${COLOR_META[c].name}球可视为 2 颗${COLOR_META[c].name}球`,
      effect: { kind: 'double', fromColors: [c] }
    });
  }

  // 3. 存档触发卡 (4张，每色1张)
  add({
    color: 'red', cost: 3, vp: 3, type: 'file', title: '双管热能抽球器',
    desc: '存档时：随机盲抽 2 颗球',
    effect: { action: 'draw', count: 2 }
  });
  add({
    color: 'blue', cost: 3, vp: 3, type: 'file', title: '量子双抽仪',
    desc: '存档时：随机盲抽 2 颗球',
    effect: { action: 'draw', count: 2 }
  });
  add({
    color: 'yellow', cost: 3, vp: 3, type: 'file', title: '金牌专利舱',
    desc: '存档时：获得 1 分并盲抽 1 颗球',
    effect: { action: 'vpAndDraw', vp: 1, draw: 1 }
  });
  add({
    color: 'black', cost: 3, vp: 3, type: 'file', title: '精密备忘录',
    desc: '存档时：获得 1 分并盲抽 1 颗球',
    effect: { action: 'vpAndDraw', vp: 1, draw: 1 }
  });

  // 4. 拿球触发卡 (8张，每色2张)
  const dualPick = [
    ['red', ['red', 'blue']],
    ['yellow', ['yellow', 'black']],
    ['blue', ['blue', 'yellow']],
    ['black', ['black', 'red']]
  ];
  for (const [c, triggerColors] of dualPick) {
    add({
      color: c, cost: 2, vp: 2, type: 'pick',
      title: '双色共振仪',
      desc: `拿取${colorNames(triggerColors)}球时：随机盲抽 1 颗球`,
      effect: { triggerColors, action: 'draw', count: 1 }
    });
  }
  for (const c of COLORS) {
    add({
      color: c, cost: 3, vp: 3, type: 'pick',
      title: `${COLOR_META[c].label}涡轮泵`,
      desc: `拿取${COLOR_META[c].name}球时：随机盲抽 2 颗球`,
      effect: { triggerColors: [c], action: 'draw', count: 2 }
    });
  }

  // 5. 建造触发卡 (12张，每色3张)
  const buildPickPairs = [
    ['red', ['yellow', 'blue']],
    ['yellow', ['blue', 'black']],
    ['blue', ['black', 'red']],
    ['black', ['red', 'yellow']]
  ];
  for (const [c, triggerColors] of buildPickPairs) {
    add({
      color: c, cost: 2, vp: 2, type: 'build',
      title: '双色协同抓臂',
      desc: `建造${colorNames(triggerColors)}卡时：从滑道免费拿 1 球`,
      effect: { triggerColors, action: 'pick', count: 1 }
    });
  }

  const buildVpPairs = [
    ['red', ['red', 'black']],
    ['yellow', ['yellow', 'red']],
    ['blue', ['blue', 'yellow']],
    ['black', ['black', 'blue']]
  ];
  for (const [c, triggerColors] of buildVpPairs) {
    add({
      color: c, cost: 3, vp: 3, type: 'build',
      title: '评委加分站',
      desc: `建造${colorNames(triggerColors)}卡时：立刻获得 2 分`,
      effect: { triggerColors, action: 'vp', count: 2 }
    });
  }

  // 从存档建造触发 (4张，每色1张)
  add({
    color: 'red', cost: 2, vp: 2, type: 'build', title: '存档热启动器',
    desc: '从存档区建造卡时：从滑道免费拿 1 球',
    effect: { triggerFromFile: true, action: 'pick', count: 1 }
  });
  add({
    color: 'blue', cost: 2, vp: 2, type: 'build', title: '蓝图回收臂',
    desc: '从存档区建造卡时：从滑道免费拿 1 球',
    effect: { triggerFromFile: true, action: 'pick', count: 1 }
  });
  add({
    color: 'yellow', cost: 3, vp: 3, type: 'build', title: '闪电装配线',
    desc: '从存档区建造卡时：随机盲抽 2 颗球',
    effect: { triggerFromFile: true, action: 'draw', count: 2 }
  });
  add({
    color: 'black', cost: 3, vp: 3, type: 'build', title: '黑箱加速炉',
    desc: '从存档区建造卡时：立刻获得 2 分',
    effect: { triggerFromFile: true, action: 'vp', count: 2 }
  });

  return cards;
}

function buildLevel3Deck() {
  const cards = [];
  let seq = 1;
  const add = (card) => cards.push({ id: `L3-${seq++}`, level: 3, ...card });

  // 1. 通用彩色终局计分卡 (4张：官方 7 费任意色，建造时视为全色触发，终局动态计分)
  add({
    color: 'any', cost: 7, vp: 0, type: 'upgrade', title: '能量结晶转化炉',
    desc: '彩色通用卡！终局计分：能量环中每剩余 1 颗球额外 +1 分',
    effect: { endgameScoring: 'energy' }
  });
  add({
    color: 'any', cost: 7, vp: 0, type: 'upgrade', title: '暗物质储能塔',
    desc: '彩色通用卡！终局计分：能量环中每剩余 1 颗球额外 +1 分',
    effect: { endgameScoring: 'energy' }
  });
  add({
    color: 'any', cost: 7, vp: 0, type: 'upgrade', title: '荣誉奖杯陈列柜',
    desc: '彩色通用卡！终局计分：你获得的每枚 VP 分数标记额外 +1 分',
    effect: { endgameScoring: 'vpTokens' }
  });
  add({
    color: 'any', cost: 7, vp: 0, type: 'upgrade', title: '科学博览会金奖',
    desc: '彩色通用卡！终局计分：你获得的每枚 VP 分数标记额外 +1 分',
    effect: { endgameScoring: 'vpTokens' }
  });

  // 2. 官方 4 费高分禁手升级卡 (4张，每色1张：禁存档 7 分 ×2，禁研发 8 分 ×2)
  add({
    color: 'red', cost: 4, vp: 7, type: 'upgrade', title: '无档案极速核心',
    desc: '直接获得 7 分！副作用：此后无法执行存档行动',
    effect: { forbidFile: true }
  });
  add({
    color: 'black', cost: 4, vp: 7, type: 'upgrade', title: '零冗余直装炉',
    desc: '直接获得 7 分！副作用：此后无法执行存档行动',
    effect: { forbidFile: true }
  });
  add({
    color: 'blue', cost: 4, vp: 8, type: 'upgrade', title: '封闭式高能反应堆',
    desc: '直接获得 8 分！副作用：此后无法执行研发行动',
    effect: { forbidResearch: true }
  });
  add({
    color: 'yellow', cost: 4, vp: 8, type: 'upgrade', title: '定向超载电弧塔',
    desc: '直接获得 8 分！副作用：此后无法执行研发行动',
    effect: { forbidResearch: true }
  });

  // 3. 官方扩容与三类标准折扣升级卡 (4张，每色1张：不含非官方的3级折扣)
  add({
    color: 'red', cost: 4, vp: 4, type: 'upgrade', title: '巨型能量舱',
    desc: '能量环上限 +4',
    effect: { storage: 4 }
  });
  add({
    color: 'yellow', cost: 5, vp: 5, type: 'upgrade', title: '二阶优化模块',
    desc: '建造任意 2 级装置时费用 -1（最低可减至 0）',
    effect: { discountLevel2: 1 }
  });
  add({
    color: 'black', cost: 5, vp: 5, type: 'upgrade', title: '蓝图快建臂',
    desc: '从存档区建造装置时费用 -1（最低可减至 0）',
    effect: { discountFromFile: 1 }
  });
  add({
    color: 'blue', cost: 5, vp: 5, type: 'upgrade', title: '全自动研发线',
    desc: '通过研发直接建造装置时费用 -1（最低可减至 0）',
    effect: { discountResearch: 1 }
  });

  // 4. 官方超级转换器 (6张)
  // 4A. 双色双效倍增器 (4张，每色1张：对两种指定色各可将 1 颗球视为 2 颗同色球，最多双效齐发)
  const dualDouble = [
    ['red', ['red', 'yellow']],
    ['yellow', ['yellow', 'blue']],
    ['blue', ['blue', 'black']],
    ['black', ['black', 'red']]
  ];
  for (const [c, fromColors] of dualDouble) {
    add({
      color: c, cost: 5, vp: 5, type: 'converter',
      title: '双色倍增核心',
      desc: `建造时：${colorNames(fromColors)}球各可将 1 颗视为 2 颗同色球（可各用 1 次）`,
      effect: { kind: 'dualDouble', fromColors }
    });
  }
  // 4B. 官方任意转任意转换器 (2张：任意 1 颗球可视为 1 颗任意颜色球)
  add({
    color: 'red', cost: 4, vp: 4, type: 'converter', title: '万用棱镜转换器',
    desc: '建造时：任意 1 颗球可视为 1 颗任意颜色球',
    effect: { kind: 'toAny', fromColors: [...COLORS], maxCount: 1 }
  });
  add({
    color: 'blue', cost: 4, vp: 4, type: 'converter', title: '全频量子变换器',
    desc: '建造时：任意 1 颗球可视为 1 颗任意颜色球',
    effect: { kind: 'toAny', fromColors: [...COLORS], maxCount: 1 }
  });

  // 5. 强力存档触发 (4张，每色1张)
  add({
    color: 'red', cost: 5, vp: 5, type: 'file', title: '三联弹珠发射器',
    desc: '存档时：随机盲抽 3 颗球',
    effect: { action: 'draw', count: 3 }
  });
  add({
    color: 'blue', cost: 5, vp: 5, type: 'file', title: '引力井收集器',
    desc: '存档时：随机盲抽 3 颗球',
    effect: { action: 'draw', count: 3 }
  });
  add({
    color: 'yellow', cost: 5, vp: 5, type: 'file', title: '黄金档案保险库',
    desc: '存档时：立刻获得 2 分并盲抽 1 颗球',
    effect: { action: 'vpAndDraw', vp: 2, draw: 1 }
  });
  add({
    color: 'black', cost: 5, vp: 5, type: 'file', title: '大师图纸保险箱',
    desc: '存档时：立刻获得 2 分并盲抽 1 颗球',
    effect: { action: 'vpAndDraw', vp: 2, draw: 1 }
  });

  // 6. 强力建造连锁 (14张)
  // 6A. 建造双色 -> 连续免费拿 2 球 (4张，每色1张)
  const pick2Pairs = [
    ['red', ['red', 'yellow']],
    ['yellow', ['yellow', 'blue']],
    ['blue', ['blue', 'black']],
    ['black', ['black', 'red']]
  ];
  for (const [c, triggerColors] of pick2Pairs) {
    add({
      color: c, cost: 5, vp: 5, type: 'build',
      title: '双抓磁力机械臂',
      desc: `建造${colorNames(triggerColors)}卡时：从滑道连续免费拿 2 球`,
      effect: { triggerColors, action: 'pick', count: 2 }
    });
  }

  // 6B. 建造双色 -> 免费建造 1 级装置（展示区或存档区均可）(4张，每色1张)
  const freeL1Pairs = [
    ['red', ['blue', 'black']],
    ['yellow', ['red', 'black']],
    ['blue', ['red', 'yellow']],
    ['black', ['yellow', 'blue']]
  ];
  for (const [c, triggerColors] of freeL1Pairs) {
    add({
      color: c, cost: 6, vp: 6, type: 'build',
      title: '自动化复制流水线',
      desc: `建造${colorNames(triggerColors)}卡时：免费建造 1 张 1 级装置（展示区/存档区均可）`,
      effect: { triggerColors, action: 'freeBuildLevel1', count: 1 }
    });
  }

  // 6C. 官方建造触发免费研发 (2张)
  add({
    color: 'yellow', cost: 5, vp: 5, type: 'build',
    title: '高能图纸扫描仪',
    desc: '建造红/蓝卡时：免费执行 1 次研发行动',
    effect: { triggerColors: ['red', 'blue'], action: 'research', count: 1 }
  });
  add({
    color: 'black', cost: 5, vp: 5, type: 'build',
    title: '暗箱灵感解码器',
    desc: '建造黄/黑卡时：免费执行 1 次研发行动',
    effect: { triggerColors: ['yellow', 'black'], action: 'research', count: 1 }
  });

  // 6D. 从存档区建造 -> 免费建造 1 级装置 (2张)
  add({
    color: 'red', cost: 6, vp: 6, type: 'build', title: '瞬时组装工厂',
    desc: '从存档区建造卡时：免费建造 1 张 1 级装置（展示区/存档区均可）',
    effect: { triggerFromFile: true, action: 'freeBuildLevel1', count: 1 }
  });
  add({
    color: 'blue', cost: 6, vp: 6, type: 'build', title: '全息投影制造机',
    desc: '从存档区建造卡时：免费建造 1 张 1 级装置（展示区/存档区均可）',
    effect: { triggerFromFile: true, action: 'freeBuildLevel1', count: 1 }
  });

  // 6E. 建造 2 级装置 / 建造转换器触发 (2张)
  add({
    color: 'yellow', cost: 5, vp: 5, type: 'build',
    title: '二阶共振放大器',
    desc: '建造任意 2 级装置时：立刻获得 2 分并从滑道免费拿 1 球',
    effect: { triggerLevel: 2, action: 'vpAndPick', vp: 2, pick: 1 }
  });
  add({
    color: 'black', cost: 5, vp: 5, type: 'build',
    title: '转换器谐振塔',
    desc: '建造任意转换器时：立刻获得 2 分并从滑道免费拿 1 球',
    effect: { triggerType: 'converter', action: 'vpAndPick', vp: 2, pick: 1 }
  });

  return cards;
}

module.exports = {
  COLORS,
  COLOR_META,
  createStarterCard,
  buildLevel1Deck,
  buildLevel2Deck,
  buildLevel3Deck
};
