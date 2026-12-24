// 教学只在本页运行。练习固定抽到蓝球，不读取也不改变房间里的牌和能量。
window.initGizmosGuide = function ({ marbleHTML, renderMarketCardHTML, getRoom }) {
  const $ = id => document.getElementById(id);
  const dialog = $('lesson'), game = $('learnGame'), next = $('lessonNext'), back = $('lessonBack');
  const book = $('lessonBook');
  const colors = { red: '红', yellow: '黄', blue: '蓝', black: '黑' };
  const cards = {
    valve: { id:'L1-25', color:'red', type:'build', title:'热能联动阀', desc:'建造蓝卡时，从滑道免费拿 1 球', effect:{ triggerColors:['blue'],action:'pick',count:1 } },
    store: { id:'L1-2', color:'blue', type:'upgrade',title:'原子储藏仓',desc:'能量环容量和存档上限各加 1',effect:{storage:1,fileLimit:1} },
    stack: { id:'L1-3', color:'yellow', type:'upgrade',title:'电磁索引架',desc:'存档上限和研发张数各加 1',effect:{fileLimit:1,research:1} },
    cell: { id:'L1-4', color:'black', type:'upgrade',title:'高密蓄电池',desc:'能量环容量加 2',effect:{storage:2} },
    heat: { id:'L1-1', color:'red', type:'upgrade',title:'热能扩容槽',desc:'能量环容量和研发张数各加 1',effect:{storage:1,research:1} }
  };
  const track = (list) => `<div class="learn-track">${list.map(c =>
    `<button data-try="${c}" aria-label="${colors[c]}球">${marbleHTML(c,'md')}</button>`).join('')}</div>`;
  function cardGroup(...keys) {
    return `<div class="learn-cards">${keys.map(k => {
      const card = { level:1, cost:1, vp:1, ...cards[k] };
      return renderMarketCardHTML(card,1,false,'','').replace('<div class="gcard ', '<div role="button" tabindex="0" data-try="' + k + '" class="gcard ');
    }).join('')}</div>`;
  }
  const options = entries => '<div class="learn-options">' + entries.map(([k,label]) =>
    `<button class="btn btn-ghost" data-try="${k}">${label}</button>`).join('') + '</div>';
  const trigger = (id, name, desc) => `<button class="learn-trigger" data-try="${id}"><strong>⚡ ${name}</strong>${desc}<b>点击触发</b></button>`;
  const steps = [
    {
      title:'先看顺序，轮到谁？',
      text:'每轮按开局顺序各行动一次。轮到你，从拿球、建造、存档、研发中选一项，再处理连锁。正式对局点顶部轮次看顺序。',
      body:'<div class="learn-order"><span>小满<small>先手行动中</small></span> → <b>你<small>下一位</small></b> → <span>阿青<small>本轮最后</small></span></div>' +
        options([['first','小满'],['me','我'],['last','阿青']]),
      hint:'小满结束回合后，接下来轮到谁？', target:'me', retry:'沿箭头看，小满后面是你，然后才是阿青。', good:'答对了。练习将跳过其他玩家的回合。', action:'进入第 1 轮'
    },
    {
      title:'先为红色装置拿 1 球', round:1,
      text:'滑道展示 6 颗球，每次选 1 颗。能量环起初能放 5 颗。点红球预览，再确认，留到以后建造。',
      body:track(['yellow','red','blue','black','yellow','blue']),
      hint:'红球上有火焰图案。预览时还能改选。', target:'red',retry:'这次要造红色装置，找火焰图案。',good:'红球 +1，下轮可建热能联动阀。',action:'拿红球'
    },
    {
      title:'读懂装置，建造联动阀',round:2, held:'red',
      text:'左上是能量费用，右上是得分。付 1 颗红球，建造热能联动阀。它会在你以后建造蓝色装置时提供奖励。',
      body:cardGroup('valve','store'),hint:'点热能联动阀，看看要付多少。',target:'valve',retry:'蓝卡要蓝球，你手中只有红球。',good:'支付 1 红，得 1 分。花掉的球会回到袋中。',action:'确认建造'
    },
    {
      title:'没蓝球，先存档',round:3,score:1,
      text:'存档可以把市场中的一张卡留给自己，初始上限 1 张。存档不花球，卡要建好才生效。选原子储藏仓。',
      body:cardGroup('cell','store'),hint:'将来造蓝卡，就能触发刚才的联动阀。',target:'store',retry:'找蓝色的原子储藏仓。',good:'存档会触发起始装置「基础档案柜」。',action:'存档'
    },
    {
      title:'触发档案柜，盲抽 1 球',round:3,score:1,file:1,
      text:'每人开局有一个基础档案柜。完成存档后，点亮起的装置领额外奖励。盲抽颜色随机，不会触发拿球效果。',
      body:trigger('starter','基础档案柜','存档后可盲抽 1 球'),hint:'这次仍在第 3 轮，连锁不占下轮行动。',target:'starter',good:'教学中固定抽到蓝球。下一轮就能建存档卡了。',action:'收下蓝球'
    },
    {
      title:'从自己的存档里建造',round:4,score:1,file:1,held:'blue',
      text:'点「存档」能找到保留的装置。这次用蓝球建造原子储藏仓，加 1 分，同时扩充能量环和存档容量。',
      body:cardGroup('store'),hint:'我的存档里有 1 张卡。点蓝卡建造。',target:'store',good:'支付 1 蓝，腾出存档位，并触发热能联动阀。',action:'从存档建造'
    },
    {
      title:'让两张装置连起来',round:4,score:2,capacity:6,
      text:'你刚建了蓝卡，所以红色联动阀亮了。每张装置每回合最多触发一次。有多项时可自己安排顺序，或点「全部触发」。',
      body:trigger('valve','热能联动阀','建造蓝卡后，可免费拿 1 球'),hint:'点联动阀，接着选奖励。',target:'valve',good:'这次可以自己选颜色。拿球还能触发匹配的装置。',action:'选择奖励'
    },
    {
      title:'同一回合，再拿一颗黄球',round:4,score:2,capacity:6,
      text:'奖励拿球不消耗主行动。正式对局在免费拿球时，点选后会直接拿走。这里选黄球，准备下一轮研发。',
      body:track(['blue','black','yellow','red','black','blue']),hint:'点闪电图案的黄球。',target:'yellow',retry:'本次练习需要黄球。',good:'联动完成。下轮用它建一张新图纸。',action:'结束本轮'
    },
    {
      title:'研发自己想要的图纸',round:5,score:2,capacity:6,held:'yellow',
      text:'点任一级牌堆研发，初始看 3 张。可建造或存档其中 1 张，其余放到牌堆底。全部放回也会用掉这次行动。',
      body:options([['research','一级研发'],['two','二级研发'],['three','三级研发']]),
      hint:'点「一级研发」，再找花 1 黄的装置。',target:'stack',retry:'本次研发选一级，找能用 1 黄建造的电磁索引架。',good:'支付 1 黄建造，得 1 分。以后研发能看 4 张。',action:'研发建造'
    },
    {
      title:'谁赢得科学博览会？',
      text:'有人有了 16 张装置（含起始）或 4 张三级装置，打完本轮再结算。加总装置分、得分标记和终局奖励，最高分获胜。',
      body:'<div class="learn-ranking"><b>小满</b><span>16 张装置</span><strong>24 分</strong><b>你</b><span>14 张装置</span><strong>26 分</strong></div>'+ options([['first','小满'],['me','我'],['draw','平局']]),
      hint:'小满先造满 16 张。按上面的最终得分，谁赢？',target:'me',retry:'造满 16 张只触发终局，结算看分数。',good:'你赢了！同分时依次比装置多、余球多、行动顺序更靠后。',action:'完成教学'
    }
  ];
  let index = 0;
  const feedback = (text, kind = '') => {
    $('lessonFeedback').className = kind;
    $('lessonFeedback').textContent = text;
  };
  function paint() {
    const step = steps[index];
    $('lessonStep').textContent = step ? (index+1)+' / '+steps.length : '完成';
    $('lessonProgress').max = steps.length;
    $('lessonProgress').value = Math.min(index+1,steps.length);
    back.disabled = !index;
    back.textContent = step ? '上一步' : '再练一次';
    next.disabled = !!step;
    $('lessonTitle').textContent = step?.title || '练习完成，准备开局';
    if (!step) {
      $('lessonText').textContent = '你学会了四种主行动，还用「建蓝卡 → 触发联动阀 → 免费拿球」完成了连锁。';
      game.innerHTML = '<div class="learn-notes"><p>点球预览拿取后的新选择，点卡看费用、效果和存档条件。</p><p>转换器能改色或倍增，建造时系统会计算方案，你确认后才付款。</p><p>按轮次查看对手与终局进度。达到 16 张装置或 4 张三级装置后，打完本轮比分。</p></div>';
      feedback('单人教学不计入胜率。');
      next.textContent = getRoom() ? '返回房间' : $('nicknameInput').value.trim() ? '创建新房间' : '去填写昵称';
    } else {
      $('lessonText').textContent = step.text;
      next.textContent = step.action;
      const cap = step.capacity || 5;
      const hud = step.round ? `<div class="learn-hud"><b>第 ${step.round} 轮</b><span>★ ${step.score||0}</span>
        <span>能量 ${step.held ? marbleHTML(step.held,'sm') : ''}${step.held ? 1:0}/${cap}</span><span>存档 ${step.file||0}/${cap===6 ? 2:1}</span></div>` : '';
      game.innerHTML = hud + '<div class="learn-demo">' + step.body + '</div>';
      feedback(step.hint);
    }
    dialog.scrollTop = 0;
    $('lessonTitle').focus({preventScroll:true});
  }
  game.addEventListener('click', e => {
    const btn = e.target.closest('[data-try]');
    if (!btn) return;
    const step = steps[index];
    if (btn.dataset.try === 'research') {
      game.querySelector('.learn-demo').innerHTML = cardGroup('heat','stack','cell');
      feedback('翻到 3 张图纸，哪张可以用黄球建造？');
      return;
    }
    for (const el of game.querySelectorAll('[data-try]')) el.removeAttribute('aria-pressed');
    const ok = btn.dataset.try === step.target;
    btn.setAttribute('aria-pressed', String(ok));
    next.disabled = !ok;
    feedback(ok ? step.good : step.retry, ok ? 'right' : 'wrong');
  });
  game.addEventListener('keydown', e => {
    if (e.target.matches('[role="button"]') && ['Enter',' '].includes(e.key)) { e.preventDefault(); e.target.click(); }
  });
  function rules(on) {
    $('lessonStage').classList.toggle('hidden',on);
    book.classList.toggle('hidden',!on);
    dialog.querySelector('.learn-steps').classList.toggle('hidden',on);
    $('learnRules').textContent = on ? '返回教学' : '查规则';
    if (on) {
      book.replaceChildren(document.querySelector('#rulesModal .rules-content').cloneNode(true));
      book.scrollTop = 0;
    }
  }
  $('learnRules').onclick = () => rules(book.classList.contains('hidden'));
  dialog.oncancel = e => { if (!book.classList.contains('hidden')) {e.preventDefault();rules(false);} };
  back.onclick = () => {index = index === steps.length ? 0 : Math.max(0,index-1); paint();};
  next.onclick = () => {
    if (next.disabled) return;
    if (index < steps.length) {index++;paint();return;}
    dialog.close();
    if (!getRoom()) {
      if ($('nicknameInput').value.trim()) $('createRoomBtn').click();
      else $('nicknameInput').focus();
    }
  };
  for (const btn of document.querySelectorAll('[data-learn]')) btn.onclick = () => {
    dialog.dataset.room = getRoom()?.code || '';
    index=0;
    rules(false);
    dialog.showModal();
    paint();
  };
};
