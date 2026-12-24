(() => {
  'use strict';

  const COLOR_NAME = { red: '红', yellow: '黄', blue: '蓝', black: '黑', any: '彩色' };
  const TYPE_LABEL = {
    upgrade: '升级',
    converter: '转换',
    file: '存档触发',
    pick: '拿球触发',
    build: '建造触发'
  };
  const TYPE_SHORT = {
    upgrade: '升',
    converter: '转',
    file: '存',
    pick: '拿',
    build: '建'
  };
  const TYPE_ORDER = ['upgrade', 'converter', 'file', 'pick', 'build'];

  const audio = window.GizmosAudio || {
    getMode: () => 'off', cycleMode: () => 'off',
    pick() {}, marbleDrop() {}, drawBlind() {}, build() {}, converter() {},
    file() {}, research() {}, combo() {}, vpGain() {}, yourTurn() {},
    opponentAction() {}, endgameAlert() {}, victory() {}, uiClick() {},
    uiHover() {}, error() {}, chatPop() {}
  };

  const vfx = window.GizmosVFX || {
    init() {}, isEnabled: () => false, toggle: () => false,
    burst() {}, clickRipple() {}, floatText() {}, marbleFly() {},
    buildBurst() {}, fileBeam() {}, researchScan() {}, triggerLightning() {},
    comboBanner() {}, turnSweep() {}, endgameShockwave() {},
    victoryFireworks() {}, stopFireworks() {}
  };

  // ==================== 原版 Gizmos 风格内联矢量 SVG 图标库 ====================
  const MARBLE_SVG = {
    red: `<svg viewBox="0 0 24 24"><path d="M12 3c.5 3.6-2.8 5.2-2.8 8.3a3.6 3.6 0 0 0 7.2 0c0-2-1.1-3.6-2-4.8 2.4 1.2 4.1 3.5 4.1 6.4a6.5 6.5 0 1 1-13 0C5.5 8.4 9.5 6.3 12 3z" fill="currentColor"/></svg>`,
    yellow: `<svg viewBox="0 0 24 24"><path d="M13 2L4.5 13.5H11L10 22l9.5-12H13V2z" fill="currentColor"/></svg>`,
    blue: `<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="2.4" fill="currentColor"/><ellipse cx="12" cy="12" rx="9" ry="3.8" fill="none" stroke="currentColor" stroke-width="1.9"/><ellipse cx="12" cy="12" rx="9" ry="3.8" transform="rotate(60 12 12)" fill="none" stroke="currentColor" stroke-width="1.9"/><ellipse cx="12" cy="12" rx="9" ry="3.8" transform="rotate(120 12 12)" fill="none" stroke="currentColor" stroke-width="1.9"/></svg>`,
    black: `<svg viewBox="0 0 24 24"><rect x="6" y="6" width="12" height="14" rx="2" fill="none" stroke="currentColor" stroke-width="2.1"/><rect x="9.5" y="3" width="5" height="3" rx="1" fill="currentColor"/><path d="M9.5 11.5h5M12 9v5" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>`,
    any: `<svg viewBox="0 0 24 24"><path d="M12 2l2.6 6.8L21.5 12l-6.9 3.2L12 22l-2.6-6.8L2.5 12l6.9-3.2L12 2z" fill="currentColor"/></svg>`
  };

  const TYPE_SVG = {
    upgrade: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 19V5"/><path d="M5 12l7-7 7 7"/><path d="M5 20h14"/></svg>`,
    converter: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M17 2l4 4-4 4"/><path d="M3 11V9a4 4 0 0 1 4-4h14"/><path d="M7 22l-4-4 4-4"/><path d="M21 13v2a4 4 0 0 1-4 4H3"/></svg>`,
    file: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M3 7a2 2 0 0 1 2-2h5l2 2h7a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7z"/><path d="M8 13h8"/></svg>`,
    pick: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="9" r="5"/><path d="M12 14v7"/><path d="M8.5 17.5L12 21l3.5-3.5"/></svg>`,
    build: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M14.7 6.3a4 4 0 0 0-5.4 5.4L3 18l3 3 6.3-6.3a4 4 0 0 0 5.4-5.4l-2.3 2.3-2.5-2.5 2.3-2.3z"/></svg>`
  };

  const ICON_SVG = {
    vp: `<svg viewBox="0 0 24 24" fill="currentColor"><polygon points="12,2 15.2,8.5 22,9.4 17,14.2 18.2,21 12,17.7 5.8,21 7,14.2 2,9.4 8.8,8.5"/></svg>`,
    draw: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M9.6 9.5a2.5 2.5 0 0 1 4.8.9c0 1.6-2.4 2-2.4 3.4"/><circle cx="12" cy="17.2" r="0.8" fill="currentColor"/></svg>`,
    ring: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="3.2"/></svg>`,
    research: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="6.5"/><path d="M20 20l-4.2-4.2"/></svg>`,
    discount: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M20.6 13.4l-7.2 7.2a2 2 0 0 1-2.8 0L3 13V3h10l7.6 7.6a2 2 0 0 1 0 2.8z"/><circle cx="8" cy="8" r="1.4" fill="currentColor"/></svg>`,
    forbid: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round"><circle cx="12" cy="12" r="9"/><path d="M5.6 5.6l12.8 12.8"/></svg>`,
    endgame: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 21V4"/><path d="M4 5h12l-2 4 2 4H4"/></svg>`
  };

  function marbleHTML(color, size = 'sm', title = '', extraCls = '') {
    const t = title || `${COLOR_NAME[color] || ''}色能量球`;
    return `<span class="marble m-${color} ${size} ${extraCls}" title="${esc(t)}">${MARBLE_SVG[color] || ''}</span>`;
  }

  function cardDotsHTML(colors) {
    return colors.map((c) => `<span class="f-card-dot c-${c}" title="${COLOR_NAME[c]}色装置"></span>`).join('');
  }

  function renderCardFormula(card, compact = false) {
    const e = card.effect || {};
    const cls = compact ? 'formula-bar compact' : 'formula-bar';
    let inner = '';

    if (card.type === 'upgrade') {
      const items = [];
      if (e.storage) items.push(`<span class="f-token f-up" title="能量环上限">${ICON_SVG.ring} +${e.storage}</span>`);
      if (e.fileLimit) items.push(`<span class="f-token f-file" title="存档上限">${TYPE_SVG.file} +${e.fileLimit}</span>`);
      if (e.research) items.push(`<span class="f-token f-up" title="研发张数">${ICON_SVG.research} +${e.research}</span>`);
      if (e.discountLevel2) {
        items.push(`<span class="f-token f-pick">${ICON_SVG.discount} II -${e.discountLevel2}</span>`);
      }
      if (e.discountFromFile) items.push(`<span class="f-token f-pick">${TYPE_SVG.file}建-${e.discountFromFile}</span>`);
      if (e.discountResearch) items.push(`<span class="f-token f-pick">${ICON_SVG.research}建-${e.discountResearch}</span>`);
      if (e.endgameScoring === 'energy') {
        items.push(`<span class="f-token f-vp">${ICON_SVG.endgame}${marbleHTML('any', 'xs')}=+1★</span>`);
      }
      if (e.endgameScoring === 'vpTokens') {
        items.push(`<span class="f-token f-vp">${ICON_SVG.endgame}${ICON_SVG.vp}×2</span>`);
      }
      if (e.forbidFile) {
        items.push(`<span class="f-token f-warn">${ICON_SVG.forbid}禁存</span><span class="f-token f-vp">${ICON_SVG.vp}+${card.vp}</span>`);
      }
      if (e.forbidResearch) {
        items.push(`<span class="f-token f-warn">${ICON_SVG.forbid}禁研</span><span class="f-token f-vp">${ICON_SVG.vp}+${card.vp}</span>`);
      }
      inner = items.join('');
    } else if (card.type === 'converter') {
      const fromCols = e.fromColors || [];
      const isAnyFrom = fromCols.length >= 4;
      const fromIcons = isAnyFrom
        ? marbleHTML('any', 'sm')
        : fromCols.map((c) => marbleHTML(c, 'sm')).join('');

      if (e.kind === 'toAny') {
        const countPrefix = (e.maxCount && e.maxCount > 1) ? `1~${e.maxCount}×` : '';
        inner = `<span class="f-token">${countPrefix}${fromIcons}</span><span class="f-arrow">➜</span><span class="f-token">${marbleHTML('any', 'sm')}任意</span>`;
      } else if (e.kind === 'double') {
        inner = `<span class="f-token">${fromIcons}</span><span class="f-arrow">➜</span><span class="f-token f-up">×2同色</span>`;
      } else if (e.kind === 'dualDouble') {
        inner = `<span class="f-token">${fromIcons}</span><span class="f-arrow">➜</span><span class="f-token f-up">各×2同色</span>`;
      } else if (e.kind === 'anyDouble') {
        inner = `<span class="f-token">${marbleHTML('any', 'sm')}</span><span class="f-arrow">➜</span><span class="f-token f-up">×2${marbleHTML('any', 'sm')}</span>`;
      }
    } else if (card.type === 'file') {
      const left = `<span class="f-token f-file">${TYPE_SVG.file}存</span>`;
      inner = `${left}<span class="f-arrow">➜</span>${renderRewardTokens(e)}`;
    } else if (card.type === 'pick') {
      const cols = (e.triggerColors || []).map((c) => marbleHTML(c, 'sm')).join('');
      const left = `<span class="f-token f-pick">${TYPE_SVG.pick}${cols}</span>`;
      inner = `${left}<span class="f-arrow">➜</span>${renderRewardTokens(e)}`;
    } else if (card.type === 'build') {
      let cond = '';
      if (e.triggerColors) cond = cardDotsHTML(e.triggerColors);
      else if (e.triggerFromFile) cond = `${TYPE_SVG.file}存`;
      else if (e.triggerType === 'converter') cond = `${TYPE_SVG.converter}转换`;
      else if (e.triggerLevel) cond = `II级`;
      else if (e.triggerLevels) cond = `II/III`;
      const left = `<span class="f-token f-build">${TYPE_SVG.build}${cond}</span>`;
      inner = `${left}<span class="f-arrow">➜</span>${renderRewardTokens(e)}`;
    }

    return `<div class="${cls}">${inner}</div>`;
  }

  function renderRewardTokens(e) {
    const out = [];
    if (e.action === 'draw') {
      out.push(`<span class="f-token f-draw">${ICON_SVG.draw}抽×${e.count}</span>`);
    } else if (e.action === 'pick') {
      out.push(`<span class="f-token f-pick">${TYPE_SVG.pick}拿×${e.count}</span>`);
    } else if (e.action === 'vp') {
      out.push(`<span class="f-token f-vp">${ICON_SVG.vp}+${e.count}</span>`);
    } else if (e.action === 'vpAndDraw') {
      out.push(`<span class="f-token f-vp">${ICON_SVG.vp}+${e.vp}</span>`);
      out.push(`<span class="f-token f-draw">${ICON_SVG.draw}×${e.draw}</span>`);
    } else if (e.action === 'vpAndPick') {
      out.push(`<span class="f-token f-vp">${ICON_SVG.vp}+${e.vp}</span>`);
      out.push(`<span class="f-token f-pick">${TYPE_SVG.pick}×${e.pick}</span>`);
    } else if (e.action === 'file') {
      out.push(`<span class="f-token f-file">${TYPE_SVG.file}免费存</span>`);
    } else if (e.action === 'freeBuildLevel1') {
      out.push(`<span class="f-token f-build">${TYPE_SVG.build}免费I级</span>`);
    } else if (e.action === 'research') {
      out.push(`<span class="f-token f-up">${ICON_SVG.research}免费研发</span>`);
    }
    return out.join('');
  }

  // ==================== 持久化身份与客户端状态 ====================
  function getClientId() {
    let id = localStorage.getItem('gizmos_client_id');
    if (!id) {
      id = 'p-' + Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
      localStorage.setItem('gizmos_client_id', id);
    }
    return id;
  }

  const state = {
    clientId: getClientId(),
    platformAuth: null,
    nickname: localStorage.getItem('gizmos_nickname') || '',
    ws: null,
    connected: false,
    replaced: false,
    reconnectDelay: 1000,
    reconnectTimer: null,
    pingTimer: null,
    pongTimeout: null,
    lastActionSentAt: 0,
    lastActionKey: null,
    dismissedResults: false,
    rooms: [],
    room: null,
    game: null,
    viewingPlayerId: null,
    engineFilter: 'all',
    mobileDockOpen: false,
    pickIndex: null,
    pendingBuildConfirm: null,
    lastComboSeen: 0,
    lastTurnPlayerId: null,
    lastChatCount: 0,
    prevMarketIds: new Set(),
    prevEnergyRowKey: '',
    prevMyEnergyTotal: 0,
    prevMyVpTokens: 0,
    prevEndTriggered: false,
    prevGameStatus: null,
    cardIndex: new Map(),
    pendingInviteCode: new URLSearchParams(location.search).get('room')?.trim().toUpperCase() || ''
  };

  // ==================== 工具函数 ====================
  const $ = (id) => document.getElementById(id);

  function esc(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function getOpyStatsBinding(p) {
    if (!p || p.isBot || !p.opyUsername) {
      return { cls: '', attrs: '', hint: '' };
    }
    const cleanName = String(p.name || p.opyUsername).replace(/\((?:AI托管中|托管)\)$/, '');
    return {
      cls: ' opy-ps-clickable',
      attrs: ` data-opy-username="${esc(p.opyUsername)}" data-opy-name="${esc(cleanName)}" title="点击查看 ${esc(cleanName)} 的 OpenPlayYard 各游戏胜率"`,
      hint: ' <span class="opy-stat-hint" aria-hidden="true">📊</span>'
    };
  }

  // ==================== OpenPlayYard 账号同步 ====================
  function syncAccountUI() {
    const input = $('nicknameInput');
    const badge = $('accountSyncBadge');
    const synced = Boolean(state.platformAuth && state.platformAuth.nickname);
    if (input) {
      input.readOnly = synced;
      input.classList.toggle('synced-readonly', synced);
      if (synced) {
        input.value = state.platformAuth.nickname;
      }
    }
    if (badge) {
      if (synced) {
        const suffix = state.platformAuth.username ? ` · @${state.platformAuth.username}` : '';
        badge.textContent = `已同步 OpenPlayYard 账号${suffix}`;
        badge.classList.remove('hidden');
      } else {
        badge.textContent = '';
        badge.classList.add('hidden');
      }
    }
  }

  function applyPlatformAuth(auth) {
    if (!auth || !auth.nickname) return;
    const cleanNick = String(auth.nickname).trim().slice(0, 32);
    if (!cleanNick) return;
    state.platformAuth = {
      provider: auth.provider || 'openplayyard',
      id: auth.id || '',
      username: auth.username || '',
      nickname: cleanNick,
      role: auth.role || 'player'
    };
    state.nickname = cleanNick;
    if (auth.clientId) {
      state.clientId = auth.clientId;
    }
    syncAccountUI();
  }

  async function hydratePlatformProfile() {
    try {
      const res = await fetch('api/me', { credentials: 'same-origin', cache: 'no-store' });
      if (res.status === 401) {
        const nextUrl = encodeURIComponent(location.pathname + location.search);
        location.href = `/?next=${nextUrl}`;
        return;
      }
      if (!res.ok) return;
      const data = await res.json();
      if (data && data.authenticated && data.user) {
        applyPlatformAuth({
          provider: data.provider || 'openplayyard',
          id: data.user.id,
          username: data.user.username,
          nickname: data.user.nickname || data.user.username || '发明家',
          role: data.user.role,
          clientId: data.user.clientId
        });
      }
    } catch {
      // Ignore transient network failures; WS WELCOME will also sync identity
    }
  }

  function showToast(msg, kind = '') {
    const box = $('toastContainer');
    const el = document.createElement('div');
    el.className = `toast ${kind}`;
    el.textContent = msg;
    box.appendChild(el);
    setTimeout(() => {
      el.style.opacity = '0';
      el.style.transform = 'translateY(-8px)';
      el.style.transition = 'all 0.25s ease';
      setTimeout(() => el.remove(), 260);
    }, 2500);
  }

  function getWsUrl() {
    const proto = location.protocol === 'https:' ? 'wss:' : 'ws:';
    const basePath = location.pathname.endsWith('/')
      ? location.pathname
      : location.pathname.replace(/\/[^/]*$/, '/');
    return `${proto}//${location.host}${basePath}ws`;
  }

  function getInviteUrl(code) {
    const url = new URL(location.href);
    url.search = `?room=${encodeURIComponent(code)}`;
    return url.toString();
  }

  function copyInviteLink() {
    if (!state.room) return;
    audio.uiClick();
    const link = getInviteUrl(state.room.code);
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(link)
        .then(() => showToast(`已复制邀请链接（房间 ${state.room.code}）`, 'ok'))
        .catch(() => fallbackCopy(link));
    } else {
      fallbackCopy(link);
    }
  }

  function fallbackCopy(text) {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    try {
      document.execCommand('copy');
      showToast('已复制邀请链接！', 'ok');
    } catch {
      showToast(`请手动复制链接：${text}`);
    }
    ta.remove();
  }

  // ==================== WebSocket 连接、应用层心跳与切后台探活 ====================
  function clearTimers() {
    if (state.reconnectTimer) { clearTimeout(state.reconnectTimer); state.reconnectTimer = null; }
    if (state.pingTimer) { clearInterval(state.pingTimer); state.pingTimer = null; }
    if (state.pongTimeout) { clearTimeout(state.pongTimeout); state.pongTimeout = null; }
  }

  function probeConnectionAlive() {
    if (state.replaced) return;
    if (!state.ws || state.ws.readyState !== WebSocket.OPEN) {
      connect();
      return;
    }
    try {
      state.ws.send(JSON.stringify({ type: 'PING', ts: Date.now() }));
      if (state.pongTimeout) clearTimeout(state.pongTimeout);
      state.pongTimeout = setTimeout(() => {
        state.pongTimeout = null;
        if (state.ws) {
          try { state.ws.close(); } catch {}
        }
      }, 3000);
    } catch {
      connect();
    }
  }

  function connect() {
    clearTimers();
    state.replaced = false;
    if (state.ws && (state.ws.readyState === WebSocket.OPEN || state.ws.readyState === WebSocket.CONNECTING)) {
      try { state.ws.close(); } catch {}
    }

    updateConnBadge('connecting', '连接服务器中...');
    const ws = new WebSocket(getWsUrl());
    state.ws = ws;

    ws.addEventListener('open', () => {
      if (state.ws !== ws) return;
      state.connected = true;
      state.reconnectDelay = 1000;
      updateConnBadge('ok', '联机服务在线');
      send({ type: 'HELLO', clientId: state.clientId });

      state.pingTimer = setInterval(() => {
        if (document.visibilityState === 'visible') probeConnectionAlive();
      }, 20000);
    });

    ws.addEventListener('message', (ev) => {
      if (state.ws !== ws) return;
      let msg;
      try {
        msg = JSON.parse(ev.data);
      } catch {
        return;
      }
      if (msg.type === 'PONG') {
        if (state.pongTimeout) { clearTimeout(state.pongTimeout); state.pongTimeout = null; }
        return;
      }
      handleServerMessage(msg);
    });

    ws.addEventListener('close', (ev) => {
      if (state.ws !== ws) return;
      state.connected = false;
      clearTimers();

      if (ev.code === 4001 || state.replaced) {
        state.replaced = true;
        updateConnBadge('err', '已在其他标签页打开');
        return;
      }

      updateConnBadge('err', '连接断开，正在重连...');
      state.reconnectTimer = setTimeout(() => {
        state.reconnectDelay = Math.min(state.reconnectDelay * 1.5, 6000);
        connect();
      }, state.reconnectDelay);
    });
  }

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && !state.replaced) {
      probeConnectionAlive();
    }
  });
  window.addEventListener('online', () => {
    if (!state.replaced) probeConnectionAlive();
  });

  function send(payload, { debounce = false } = {}) {
    if (state.replaced) {
      audio.error();
      showToast('当前连接已被其他标签页接管，刷新即可切回此页', 'err');
      return;
    }
    if (debounce) {
      const now = Date.now();
      const key = JSON.stringify(payload);
      if (key === state.lastActionKey && now - state.lastActionSentAt < 220) return;
      state.lastActionKey = key;
      state.lastActionSentAt = now;
    }
    if (state.ws && state.ws.readyState === WebSocket.OPEN) {
      if (payload.type === 'GAME_ACTION') {
        state.pickIndex = null;
        if (state.mobileDockOpen) {
          state.mobileDockOpen = false;
          state.viewingPlayerId = state.clientId;
        }
      }
      state.ws.send(JSON.stringify(payload));
    } else {
      audio.error();
      showToast('网络正在重连，请稍候...', 'err');
      probeConnectionAlive();
    }
  }

  function updateConnBadge(status, text) {
    const el = $('connBadge');
    if (!el) return;
    el.className = `conn-badge ${status}`;
    el.querySelector('.text').textContent = text;
  }

  // ==================== 服务端状态差分：驱动精准特效与多样音效 ====================
  function processGameFeedbackDiff(prevGame, nextGame, room) {
    const me = nextGame.players.find((p) => p.id === state.clientId);
    const prevMe = prevGame?.players?.find((p) => p.id === state.clientId);
    const isMyTurn = nextGame.status === 'playing' && nextGame.currentPlayerId === state.clientId;

    // 1. 聊天未读红点与音效
    const chatLen = (room?.chat || []).length;
    if (chatLen > state.lastChatCount && state.lastChatCount > 0) {
      const drawerHidden = $('sideDrawer').classList.contains('hidden');
      const chatHidden = $('drawerChatPane').classList.contains('hidden');
      if (drawerHidden || chatHidden) {
        $('chatUnreadDot').classList.remove('hidden');
      }
      audio.chatPop();
    }
    state.lastChatCount = chatLen;

    // 2. 轮到你的回合
    if (isMyTurn && state.lastTurnPlayerId && state.lastTurnPlayerId !== state.clientId) {
      audio.yourTurn();
      vfx.turnSweep();
      showToast('✨ 轮到你的回合了！', 'ok');
    } else if (prevGame && !isMyTurn && nextGame.logs.length > (prevGame.logs?.length || 0)) {
      // 对手/机器人动作的轻柔提示音
      audio.opponentAction();
    }
    state.lastTurnPlayerId = nextGame.currentPlayerId;

    // 3. 连锁 Combo 爆发
    const combo = nextGame.turn.comboCount || 0;
    if (combo > state.lastComboSeen && combo >= 2) {
      audio.combo(combo);
      vfx.comboBanner(combo);
      if (isMyTurn) {
        const dashEl = $('dashboardPanel');
        if (dashEl) vfx.triggerLightning(dashEl, combo);
      }
    }
    state.lastComboSeen = combo;

    // 4. 我方 VP 标记增长
    if (me && prevMe && me.vpTokens > prevMe.vpTokens) {
      const diff = me.vpTokens - prevMe.vpTokens;
      audio.vpGain(diff);
      const vpEl = narrow.matches ? $('turnBanner') : $('dashOwnerVp');
      if (vpEl) {
        const r = vpEl.getBoundingClientRect();
        vfx.floatText(r.left + r.width / 2, r.top + 10, `+${diff} ★`, '#fde047', 22);
      }
    }

    // 5. 连锁也能主动选球。只为本次新增的盲抽记录播放盲抽动画。
    if (me && prevMe && me.totalEnergy > prevMe.totalEnergy &&
        nextGame.logs[0]?.text.includes('盲抽') && nextGame.logs[0].id !== prevGame.logs[0]?.id) {
      const gain = me.totalEnergy - prevMe.totalEnergy;
      audio.drawBlind(gain);
      const slotEl = narrow.matches ? $('compactMyHud') : $('dashEnergySlots');
      if (slotEl) {
        const r = slotEl.getBoundingClientRect();
        vfx.burst(r.left + r.width / 2, r.top + r.height / 2, 'purple', 16, 0.85);
        vfx.floatText(r.left + r.width / 2, r.top, `+${gain} 盲抽球`, '#e9d5ff', 16);
      }
    }

    // 6. 能量滑道刷新声
    const newRowKey = (nextGame.energyRow || []).join(',');
    if (state.prevEnergyRowKey && newRowKey !== state.prevEnergyRowKey) {
      audio.marbleDrop();
    }

    // 7. 终局触发警报
    if (nextGame.endTriggered && !state.prevEndTriggered) {
      audio.endgameAlert();
      vfx.endgameShockwave();
      showToast(`🏁 ${nextGame.endTriggerInfo}`, 'combo');
    }
    state.prevEndTriggered = !!nextGame.endTriggered;

    // 8. 结算烟花与胜利号角
    if (nextGame.status === 'finished' && state.prevGameStatus !== 'finished') {
      const isWinner = (nextGame.winner?.playerId || nextGame.winner?.id) === state.clientId;
      audio.victory(isWinner);
      vfx.victoryFireworks();
    } else if (nextGame.status !== 'finished' && state.prevGameStatus === 'finished') {
      vfx.stopFireworks();
    }
    state.prevGameStatus = nextGame.status;
  }

  // ==================== 服务端消息处理 ====================
  function handleServerMessage(msg) {
    switch (msg.type) {
      case 'WELCOME':
        if (msg.clientId) {
          state.clientId = msg.clientId;
        }
        if (msg.authProvider && msg.nickname) {
          applyPlatformAuth({
            provider: msg.authProvider,
            username: msg.username || '',
            nickname: msg.nickname,
            role: msg.role || 'player',
            clientId: msg.clientId
          });
        }
        break;

      case 'REPLACED':
        state.replaced = true;
        updateConnBadge('err', '已在其他标签页打开');
        audio.error();
        showToast(msg.message || '你在其他标签页打开了游戏', 'err');
        break;

      case 'LOBBY_LIST':
        state.rooms = msg.rooms || [];
        if (msg.resetRoom && state.room) {
          state.room = null;
          state.game = null;
          closeAllModals();
          clearRoomQuery();
          showToast('原房间已解散或离线超时，已返回大厅', 'err');
          renderCurrentView();
        } else if (!state.room) {
          renderLobby();
        }
        if (state.pendingInviteCode && !state.room) {
          $('roomCodeInput').value = state.pendingInviteCode;
          const inviteNick = state.platformAuth?.nickname || state.nickname;
          if (inviteNick) {
            const code = state.pendingInviteCode;
            state.pendingInviteCode = '';
            send({ type: 'JOIN_ROOM', name: inviteNick, code });
          } else {
            showToast(`检测到邀请房间 ${state.pendingInviteCode}，输入昵称后点“加入房间”即可进入！`, 'ok');
            state.pendingInviteCode = '';
          }
        }
        break;

      case 'ROOM_STATE': {
        const prevGame = state.game;
        state.room = msg.room;
        state.game = msg.game;
        const g = state.game;
        if (!g || g.status !== 'finished') state.dismissedResults = false;
        if (g?.logs[0]?.id !== prevGame?.logs[0]?.id) state.lastActionKey = null;
        if (!prevGame || !g || g.round !== prevGame.round || g.currentPlayerId !== prevGame.currentPlayerId ||
            g.status !== prevGame.status || g.turn.phase !== prevGame.turn.phase ||
            g.turn.comboCount !== prevGame.turn.comboCount || g.energyRow.join() !== prevGame.energyRow.join()) {
          state.pickIndex = null;
          $('inspect').close();
          $('buildModal').classList.add('hidden');
          state.pendingBuildConfirm = null;
          if (!prevGame || !g || (g.status === 'playing' && g.currentPlayerId === state.clientId) || g.status === 'finished') {
            state.mobileDockOpen = false;
            state.viewingPlayerId = state.clientId;
            state.engineFilter = 'all';
          }
        }

        if (state.game) {
          if (!state.viewingPlayerId || !state.game.players.some((p) => p.id === state.viewingPlayerId)) {
            state.viewingPlayerId = state.clientId;
          }
          const isMyTurn = state.game.currentPlayerId === state.clientId;
          if (isMyTurn && state.game.turn.phase === 'TRIGGER_QUEUE' && !state.game.turn.pendingSubAction) {
            state.viewingPlayerId = state.clientId;
          }

          processGameFeedbackDiff(prevGame, state.game, state.room);

          if (state.room && state.room.code) {
            const u = new URL(location.href);
            if (u.searchParams.get('room') !== state.room.code) {
              u.searchParams.set('room', state.room.code);
              history.replaceState(null, '', u.toString());
            }
          }
        } else {
          state.lastComboSeen = 0;
          state.lastTurnPlayerId = null;
          state.prevEndTriggered = false;
          state.prevGameStatus = null;
          state.prevMarketIds = new Set();
          state.prevEnergyRowKey = '';
          vfx.stopFireworks();
          if (prevGame) closeAllModals();
        }

        renderCurrentView();
        break;
      }

      case 'LEFT_ROOM':
        state.room = null;
        state.game = null;
        state.rooms = msg.rooms || [];
        vfx.stopFireworks();
        closeAllModals();
        clearRoomQuery();
        renderCurrentView();
        break;

      case 'KICKED':
        state.room = null;
        state.game = null;
        vfx.stopFireworks();
        closeAllModals();
        clearRoomQuery();
        audio.error();
        showToast(msg.message || '你已离开房间', 'err');
        send({ type: 'LIST_ROOMS' });
        renderCurrentView();
        break;

      case 'ERROR':
        audio.error();
        showToast(msg.message || '操作失败', 'err');
        break;
    }
  }

  function clearRoomQuery() {
    const u = new URL(location.href);
    u.searchParams.delete('room');
    history.replaceState(null, '', u.toString());
  }

  function closeAllModals() {
    $('researchModal').classList.add('hidden');
    $('buildModal').classList.add('hidden');
    $('endModal').classList.add('hidden');
    hideCardHoverTip();
  }

  // ==================== 视图切换与总渲染 ====================
  function renderCurrentView() {
    if (!state.game) {
      $('inspect').close();
      state.pickIndex = null;
      state.mobileDockOpen = false;
    }
    if (state.game || ($('lesson').open && $('lesson').dataset.room !== (state.room?.code || ''))) {
      $('lesson').close();
      if (state.game?.status === 'playing') $('stats').close();
    }
    $('lobbyView').classList.add('hidden');
    $('waitingView').classList.add('hidden');
    $('gameView').classList.add('hidden');
    document.body.classList.remove('state-my-turn', 'state-trigger', 'state-endgame');

    if (!state.room) {
      $('lobbyView').classList.remove('hidden');
      renderLobby();
    } else if (state.room.status === 'waiting' || !state.game) {
      $('waitingView').classList.remove('hidden');
      renderWaitingRoom();
    } else {
      $('gameView').classList.remove('hidden');
      renderGameBoard();
    }
  }

  // ==================== 1. 大厅渲染 ====================
  function renderLobby() {
    const box = $('roomListBox');
    if (!state.rooms || state.rooms.length === 0) {
      box.innerHTML = `<div class="empty-hint">还没有公开房间。创建房间，邀请朋友一起玩。</div>`;
      return;
    }
    box.innerHTML = state.rooms
      .map((r) => {
        const statusTxt = r.status === 'waiting' ? '等待加入' : r.status === 'playing' ? '对局中' : '已结束';
        const canJoin = r.status === 'waiting' && r.playerCount < r.maxPlayers;
        return `
          <div class="room-item">
            <div>
              <div class="room-item-code">#${esc(r.code)}</div>
              <div class="room-item-meta">房主：${esc(r.hostName)} · ${r.playerCount}/${r.maxPlayers}人 · ${statusTxt}</div>
            </div>
            <button class="btn ${canJoin ? 'btn-secondary' : 'btn-ghost'} btn-sm" data-quick-join="${esc(r.code)}" ${canJoin ? '' : 'disabled'}>
              ${canJoin ? '加入' : statusTxt}
            </button>
          </div>
        `;
      })
      .join('');
  }

  // ==================== 2. 等待室渲染 ====================
  function renderWaitingRoom() {
    const room = state.room;
    const isHost = room.hostId === state.clientId;

    $('waitRoomCode').textContent = room.code;
    $('waitPlayerCount').textContent = room.players.length;
    $('hostHintTag').textContent = isHost ? '你是房主' : '等待房主开局';

    const seatsEl = $('waitSeats');
    let html = '';
    for (let i = 0; i < 4; i++) {
      const p = room.players[i];
      if (!p) {
        html += `<div class="seat-card empty">空位 · 等待朋友或 AI 加入</div>`;
        continue;
      }
      const isMe = p.id === state.clientId;
      const isRoomHost = p.id === room.hostId;
      const tags = [
        isRoomHost ? '👑 房主' : '',
        p.isBot ? '🤖 AI' : (p.online ? '🟢 在线' : '🔴 离线'),
        isMe ? '(你)' : ''
      ].filter(Boolean).join(' · ');

      const opy = getOpyStatsBinding(p);
      const kickBtn = isHost && !isMe
        ? `<button class="btn btn-danger btn-xs" data-opy-ignore="1" data-remove-player="${esc(p.id)}">移除</button>`
        : '';

      html += `
        <div class="seat-card${opy.cls}"${opy.attrs}>
          <div class="seat-left">
            <div class="avatar-dot" style="background:${esc(p.avatarColor)}">${esc(p.name.slice(0, 1))}</div>
            <div style="min-width:0">
              <div class="seat-name">${esc(p.name)}${opy.hint}</div>
              <div class="seat-tags">${tags}</div>
            </div>
          </div>
          ${kickBtn}
        </div>
      `;
    }
    seatsEl.innerHTML = html;

    $('hostControls').classList.toggle('hidden', !isHost);
    $('guestWaitNote').classList.toggle('hidden', isHost);

    if (isHost) {
      $('addBotBtn').disabled = room.players.length >= 4;
      $('startGameBtn').disabled = room.players.length < 2;
      $('startGameBtn').textContent = room.players.length < 2
        ? '🚀 至少需要 2 人开局'
        : `🚀 开始 ${room.players.length} 人对局`;
    }

    renderChatMessages($('waitChatList'), room.chat || []);
  }

  function renderChatMessages(container, chatList) {
    if (!chatList || chatList.length === 0) {
      container.innerHTML = `<div class="empty-hint" style="padding:24px 10px">暂无聊天消息</div>`;
      return;
    }
    container.innerHTML = chatList
      .map((m) => {
        const isSys = m.sender === '系统';
        return `<div class="chat-line ${isSys ? 'sys' : ''}">
          ${isSys ? '' : `<span class="chat-sender">${esc(m.sender)}:</span>`}${esc(m.text)}
        </div>`;
      })
      .join('');
    container.scrollTop = container.scrollHeight;
  }

  // ==================== 3. 人体工学驾驶舱桌面渲染 ====================
  function rebuildCardIndex(game) {
    state.cardIndex.clear();
    for (const lv of [1, 2, 3]) {
      for (const c of game.display[lv] || []) state.cardIndex.set(c.id, c);
    }
    for (const p of game.players) {
      for (const c of p.filed || []) state.cardIndex.set(c.id, c);
      for (const g of p.gizmos || []) state.cardIndex.set(g.id, g);
    }
  }

  function renderGameBoard() {
    const game = state.game;
    const room = state.room;
    const me = game.players.find((p) => p.id === state.clientId);
    const curPlayer = game.players[game.currentPlayerIndex];
    const isMyTurn = game.status === 'playing' && curPlayer.id === state.clientId;
    const turn = game.turn;

    rebuildCardIndex(game);

    // 氛围光随回合状态动态变色
    document.body.classList.toggle('state-my-turn', isMyTurn && turn.phase === 'MAIN_ACTION');
    document.body.classList.toggle('state-trigger', isMyTurn && turn.phase === 'TRIGGER_QUEUE');
    document.body.classList.toggle('state-endgame', !!game.endTriggered);

    $('gameRoomCode').textContent = room.code;
    $('gameRound').textContent = game.round;
    $('showOrder').classList.toggle('final', game.endTriggered);

    const endAlert = $('endAlertBanner');
    if (game.endTriggered && game.status === 'playing') {
      endAlert.className = 'end-alert-pill final-round';
      endAlert.textContent = '🏁 末轮结算';
      endAlert.title = game.endTriggerInfo;
    } else if (game.status === 'playing') {
      let maxG = 0, maxGName = '', maxL3 = 0, maxL3Name = '';
      for (const p of game.players) {
        if (p.gizmos.length > maxG) { maxG = p.gizmos.length; maxGName = p.name; }
        const l3 = p.gizmos.filter((g) => g.level === 3).length;
        if (l3 > maxL3) { maxL3 = l3; maxL3Name = p.name; }
      }
      if (maxG >= 13 || maxL3 >= 3) {
        endAlert.className = 'end-alert-pill near-end';
        const parts = [];
        if (maxG >= 13) parts.push(`${maxGName} ${maxG}/16装`);
        if (maxL3 >= 3) parts.push(`${maxL3Name} Ⅲ级${maxL3}/4`);
        endAlert.textContent = `⚠️ 临近终局 · ${parts.join(' · ')}`;
        endAlert.title = '任意玩家达到 16 张装置或 4 张 3 级装置时，完成本轮后立刻结算总分';
      } else {
        endAlert.className = 'end-alert-pill hidden';
      }
    } else {
      endAlert.className = 'end-alert-pill hidden';
    }

    const comboBadge = $('turnComboBadge');
    if (comboBadge) {
      const c = turn.comboCount || 0;
      if (game.status === 'playing' && c >= 2) {
        comboBadge.textContent = `⚡ 连锁反应 ×${c}！`;
        comboBadge.classList.remove('hidden');
      } else {
        comboBadge.classList.add('hidden');
      }
    }

    renderTurnBanner(game, me, curPlayer, isMyTurn);
    renderPlayerStrip(game);
    renderCompactMyHud(game, me);
    renderDispenser(game, me, isMyTurn);
    renderMarketTiers(game, me, isMyTurn);

    const viewingPlayer = game.players.find((p) => p.id === state.viewingPlayerId) || me || game.players[0];
    renderCockpitDashboard(game, me, viewingPlayer, isMyTurn && viewingPlayer.id === state.clientId);
    renderMobileEngineBar(game, me, isMyTurn);
    renderPickPreview(game, me);

    renderGameLogs(game.logs || []);
    renderChatMessages($('gameChatList'), room.chat || []);

    if (isMyTurn && turn.phase === 'RESEARCH_CHOICE' && turn.researchCards && turn.researchCards.cards) {
      renderResearchModal(game, me, turn.researchCards);
    } else {
      $('researchModal').classList.add('hidden');
    }

    if (game.status === 'finished' && game.scoreboard && !state.dismissedResults) {
      renderEndModal(game, room);
    } else {
      $('endModal').classList.add('hidden');
    }

    for (const item of document.querySelectorAll('#gameView [data-hover-card]:not(button), #researchCardsGrid .gcard')) {
      item.classList.add('card-hit');
      item.tabIndex = 0;
      const model = state.cardIndex.get(item.dataset.hoverCard);
      if (model) item.setAttribute('aria-label', model.title + '，' + model.desc);
    }
    if ($('inspect').open) {
      const id = $('inspect').dataset.card;
      if (!id) showOrder();
      else {
        const tile = document.querySelector('#gameView [data-hover-card="' + CSS.escape(id) + '"]:not(button), #researchCardsGrid .gcard[data-hover-card="' + CSS.escape(id) + '"]');
        if (tile) inspectCard(tile);
        else $('inspect').close();
      }
    }

    // 记录本次市场卡与能量滑道快照用于下一次差分动画
    const currentMarketIds = new Set();
    for (const lv of [1, 2, 3]) {
      for (const c of game.display[lv] || []) currentMarketIds.add(c.id);
    }
    state.prevMarketIds = currentMarketIds;
    state.prevEnergyRowKey = (game.energyRow || []).join(',');
    if (me) {
      state.prevMyEnergyTotal = me.totalEnergy;
      state.prevMyVpTokens = me.vpTokens;
    }
  }

  function renderTurnBanner(game, me, curPlayer, isMyTurn) {
    const banner = $('turnBanner');
    const icon = $('turnStatusIcon');
    const text = $('turnStatusText');
    const actions = $('turnBannerActions');
    const turn = game.turn;

    banner.className = 'turn-banner';
    actions.innerHTML = '';
    text.title = '';

    if (game.status === 'finished') {
      icon.textContent = '🏆';
      text.textContent = `对局结束！冠军：${game.winner?.name || ''}（${game.winner?.totalVp || 0} 分）`;
      actions.innerHTML = `<button class="btn btn-gold btn-sm" id="reopenEndModalBtn">🏆 查看结算榜单</button>`;
      return;
    }

    if (!isMyTurn) {
      icon.textContent = curPlayer.isBot ? '🤖' : '⏳';
      const subTxt = turn.phase === 'TRIGGER_QUEUE' ? '处理连锁' : turn.phase === 'RESEARCH_CHOICE' ? '研发中' : '行动';
      text.textContent = `等待 ${curPlayer.name} ${subTxt}`;
      return;
    }

    if (turn.phase === 'MAIN_ACTION') {
      banner.classList.add('my-turn');
      icon.textContent = '✨';
      text.textContent = game.canPass
        ? '无可用行动'
        : me.totalEnergy >= me.stats.storageLimit
          ? '能量已满 · 点装置建造、存档或选研发'
          : '轮到你 · 点球预览，点装置建造或存档';
      actions.innerHTML = game.canPass
        ? `<button class="btn btn-ghost btn-sm" data-game-action="PASS">跳过回合</button>`
        : '';
    } else if (turn.phase === 'RESEARCH_CHOICE') {
      banner.classList.add('my-turn');
      icon.textContent = '🔬';
      text.textContent = '研发中：请从弹窗中选择 1 张图纸直接建造或存档';
    } else if (turn.phase === 'TRIGGER_QUEUE') {
      banner.classList.add('trigger-mode');
      icon.textContent = '⚡';

      if (turn.pendingSubAction) {
        const sub = turn.pendingSubAction;
        if (sub.type === 'PICK') {
          text.textContent = `免费拿 ${sub.remaining} 球 · 点滑道`;
        } else if (sub.type === 'FILE') {
          text.textContent = `点市场装置免费存档`;
        } else if (sub.type === 'FREE_BUILD_L1') {
          text.textContent = `免费建 1 级 · 市场或存档`;
        } else if (sub.type === 'RESEARCH') {
          text.textContent = `点牌堆免费研发`;
        }
        actions.innerHTML = `<button class="btn btn-ghost btn-sm" data-game-action="SKIP_SUB_ACTION">跳过此效果</button>`;
      } else {
        const cnt = turn.pendingTriggers.length;
        text.textContent = `${cnt} 项连锁可用`;
        actions.innerHTML = `
          <button class="btn btn-gold btn-sm" data-game-action="TRIGGER_ALL_AUTO">全部触发</button>
          <button class="btn btn-ghost btn-sm" data-game-action="SKIP_TRIGGERS">跳过</button>
        `;
      }
    }
  }

  function renderPlayerStrip(game) {
    const container = $('playerTabs');
    container.style.setProperty('--players', game.players.length);
    container.innerHTML = game.players
      .map((p, idx) => {
        const isCur = idx === game.currentPlayerIndex && game.status === 'playing';
        const isViewing = p.id === state.viewingPlayerId;
        const isMe = p.id === state.clientId;
        const lv3Count = p.gizmos.filter((g) => g.level === 3).length;

        const dots = [];
        for (const c of ['red', 'yellow', 'blue', 'black']) {
          for (let i = 0; i < (p.energy[c] || 0); i++) {
            dots.push(`<span class="mini-dot c-${c}"></span>`);
          }
        }

        const cleanName = String(p.name || p.opyUsername || '').replace(/\((?:AI托管中|托管)\)$/, '');
        const statsPill = !p.isBot && p.opyUsername
          ? ` <span class="ptab-stats-pill opy-ps-clickable" data-opy-username="${esc(p.opyUsername)}" data-opy-name="${esc(cleanName)}" title="点击查看 ${esc(cleanName)} 的 OpenPlayYard 各游戏胜率">📊</span>`
          : '';

        const isNearEnd = game.status === 'playing' && (p.gizmos.length >= 13 || lv3Count >= 3);
        return `
          <button class="player-chip ${isViewing ? 'viewing' : ''} ${isCur ? 'active-turn' : ''} ${isNearEnd ? 'near-endgame' : ''}" data-view-player="${esc(p.id)}" title="点击查看 ${esc(p.name)} 的发明台">
            <span class="pc-avatar" style="background:${esc(p.avatarColor)}">${esc(p.name.slice(0, 1))}</span>
            <div class="pc-info">
              <div class="pc-name">${isCur ? '▶' : ''}${isMe ? '我 · ' : ''}${esc(p.name)}${statsPill}</div>
              <div class="pc-meta">装${p.gizmos.length}/16 · Ⅲ ${lv3Count}/4</div>
            </div>
            <div class="pc-right">
              <span class="pc-vp">★${p.currentScore}</span>
              <span class="pc-marbles">${dots.join('') || '<span style="font-size:9px;color:var(--text-dim)">0球</span>'}</span>
            </div>
          </button>
        `;
      })
      .join('');
  }

  function renderCompactMyHud(game, me) {
    if (!me) return;
    const color = state.pickIndex == null ? '' : game.energyRow[state.pickIndex];
    $('compactMyHud').innerHTML = `<b>我的<br>${me.totalEnergy}/${me.stats.storageLimit}</b>${energyHTML(me, color)}`;
  }

  function renderDispenser(game, me, isMyTurn) {
    const panel = $('dispenserPanel');
    const rowBox = $('energyRowBox');
    const hint = $('dispenserHint');
    $('bagCount').textContent = game.energyBagCount;

    const isSubPick = isMyTurn && game.turn.phase === 'TRIGGER_QUEUE' && game.turn.pendingSubAction?.type === 'PICK';
    const isMainPick = isMyTurn && game.turn.phase === 'MAIN_ACTION';
    const hasSpace = me && me.totalEnergy < me.stats.storageLimit;
    const canClickMarble = (isSubPick || isMainPick) && hasSpace;

    panel.classList.toggle('highlight-pick', isSubPick);

    if (isSubPick) {
      hint.textContent = '⚡ 免费拿球 (1-6)';
      hint.style.color = '#38bdf8';
    } else if (isMainPick && !hasSpace) {
      hint.textContent = '能量环已满';
      hint.style.color = '#fca5a5';
    } else if (isMainPick) {
      hint.textContent = '点球 / 按 1-6';
      hint.style.color = '#93c5fd';
    } else {
      hint.textContent = '能量队列';
      hint.style.color = '';
    }

    const rowChanged = state.prevEnergyRowKey && state.prevEnergyRowKey !== (game.energyRow || []).join(',');

    rowBox.innerHTML = game.energyRow
      .map((color, idx) => {
        const act = isSubPick ? 'SUB_PICK' : 'PICK';
        const dropCls = rowChanged ? 'marble-drop-in' : '';
        return `
          <button class="marble-btn" data-pick-action="${act}" data-pick-index="${idx}" aria-pressed="false" aria-label="${COLOR_NAME[color]}球，第 ${idx+1} 颗" data-marble-color="${color}" ${canClickMarble ? '' : 'disabled'} title="${COLOR_NAME[color]}色能量球（快捷键 ${idx + 1}）">
            ${marbleHTML(color, 'lg', `${COLOR_NAME[color]}色能量球`, dropCls)}
            <span class="marble-key-badge" aria-hidden="true">${idx + 1}</span>
          </button>
        `;
      })
      .join('');
  }

  function renderTelemetryWidget(game, me) {
    let maxGizmos = 0;
    let maxGizmoPlayer = '';
    let maxLv3 = 0;
    let maxLv3Player = '';
    for (const p of game.players) {
      if (p.gizmos.length > maxGizmos) {
        maxGizmos = p.gizmos.length;
        maxGizmoPlayer = p.name;
      }
      const lv3 = p.gizmos.filter((g) => g.level === 3).length;
      if (lv3 > maxLv3) {
        maxLv3 = lv3;
        maxLv3Player = p.name;
      }
    }

    let affordableCount = 0;
    if (me && game.affordability) {
      for (const key of Object.keys(game.affordability)) {
        if (key.startsWith('display:') && game.affordability[key]?.canPay) affordableCount++;
      }
    }

    const combo = game.turn.comboCount || 0;
    const badgeHtml = combo >= 2
      ? `<span class="telemetry-badge combo-hot">⚡ COMBO ×${combo}</span>`
      : `<span class="telemetry-badge">${affordableCount > 0 ? `可建 ${affordableCount} 张` : '收集能量中'}</span>`;

    const gizmoPct = Math.min(100, Math.round((maxGizmos / 16) * 100));
    const lv3Pct = Math.min(100, Math.round((maxLv3 / 4) * 100));
    const latestLog = (game.logs && game.logs.length > 0) ? game.logs[0] : null;

    return `
      <div class="telemetry-widget">
        <div class="telemetry-head">
          <span class="telemetry-title">📡 终局进度</span>
          ${badgeHtml}
        </div>
        <div class="telemetry-bars">
          <div class="tbar-row">
            <div class="tbar-meta">
              <span>已建装置</span>
              <strong>${esc(maxGizmoPlayer)} ${maxGizmos}/16</strong>
            </div>
            <div class="tbar-track">
              <div class="tbar-fill ${maxGizmos >= 13 ? 'fill-danger' : 'fill-gizmo'}" style="width:${gizmoPct}%"></div>
            </div>
          </div>
          <div class="tbar-row">
            <div class="tbar-meta">
              <span>三级装置</span>
              <strong>${maxLv3 > 0 ? `${esc(maxLv3Player)} ` : ''}${maxLv3}/4</strong>
            </div>
            <div class="tbar-track">
              <div class="tbar-fill ${maxLv3 >= 3 ? 'fill-danger' : 'fill-lv3'}" style="width:${lv3Pct}%"></div>
            </div>
          </div>
        </div>
        <div class="telemetry-log-preview" title="${esc(latestLog ? latestLog.text : '')}">
          ${latestLog ? `<strong>[R${latestLog.round}]</strong> ${esc(latestLog.text)}` : '对局已就绪，点击任意球或装置开始发明！'}
        </div>
      </div>
    `;
  }

  function renderMarketTiers(game, me, isMyTurn) {
    const isMain = isMyTurn && game.turn.phase === 'MAIN_ACTION';
    const sub = isMyTurn && game.turn.phase === 'TRIGGER_QUEUE' ? game.turn.pendingSubAction : null;
    const isSubFile = sub && sub.type === 'FILE';
    const isSubFreeL1 = sub && sub.type === 'FREE_BUILD_L1';
    const isSubResearch = sub && sub.type === 'RESEARCH';

    const canFileNow = me && !me.stats.forbidFile && me.filed.length < me.stats.fileLimit;
    const canResearchNow = (isMain || isSubResearch) && me && !me.stats.forbidResearch;

    for (const lv of [3, 2, 1]) {
      const count = game.deckCounts[lv];
      $(`deckCount${lv}`).textContent = `${count} 张`;
      const pileBtn = document.querySelector(`.deck-pile[data-research="${lv}"]`);
      if (pileBtn) {
        const usable = canResearchNow && count > 0;
        pileBtn.disabled = !usable;
        pileBtn.dataset.researchAction = isSubResearch ? 'SUB_RESEARCH' : 'RESEARCH';
        pileBtn.classList.toggle('sub-target', !!(isSubResearch && usable));
      }

      const rowEl = $(`displayRow${lv}`);
      const cards = game.display[lv] || [];
      let cardsHtml = cards
        .map((card) => {
          const aff = game.affordability[`display:${card.id}`];
          const canPay = aff && aff.canPay;
          const effCost = aff ? aff.effectiveCost : card.cost;
          const discounted = effCost < card.cost;

          let actionButtons = '';
          let extraCls = '';
          if (state.prevMarketIds.size > 0 && !state.prevMarketIds.has(card.id)) {
            extraCls += ' card-enter';
          }

          if (isSubFreeL1 && lv === 1) {
            extraCls += ' sub-target';
            actionButtons = `<button class="btn btn-gold" data-sub-free-build="${esc(card.id)}" data-sub-free-source="display">⚡ 免费建造</button>`;
          } else if (isSubFile) {
            extraCls += ' sub-target';
            actionButtons = `<button class="btn btn-gold" data-sub-file="${esc(card.id)}">⚡ 免费存档</button>`;
          } else if (isMain) {
            if (canPay) {
              extraCls += aff.usedConverterIds.length > 0 ? ' affordable via-converter' : ' affordable';
            }
            actionButtons = `
              <button class="btn ${canPay ? (aff.usedConverterIds.length > 0 ? 'btn-secondary' : 'btn-green') : 'btn-ghost'}" data-build-card="${esc(card.id)}" data-build-source="display" ${canPay ? '' : 'disabled'}>
                ${canPay ? (aff.usedConverterIds.length > 0 ? '🔄 转换建' : '建造') : cardState(card, aff)}
              </button>
              <button class="btn btn-ghost" data-file-card="${esc(card.id)}" ${canFileNow ? '' : 'disabled'}>存档</button>
            `;
          } else if (canPay) {
            extraCls += aff.usedConverterIds.length > 0 ? ' affordable via-converter' : ' affordable';
          }

          const status = cardState(card, aff, isSubFreeL1 && lv === 1, isSubFile);
          return renderMarketCardHTML(card, effCost, discounted, extraCls.trim(), actionButtons, status);
        })
        .join('');

      // 3 级区右侧天然有 2 列空位：嵌入实时终局遥测 & 连锁核心卡片
      if (lv === 3) {
        cardsHtml += renderTelemetryWidget(game, me);
      }

      rowEl.innerHTML = cardsHtml;
    }
  }

  function renderMarketCardHTML(card, effCost, discounted, extraCls, actionButtons, status = '') {
    const vpVal = card.effect && card.effect.endgameScoring ? '?' : card.vp;
    const costTxt = discounted
      ? `<span>${effCost}</span><span class="discount-tag">(${card.cost})</span>`
      : `<span>${effCost}</span>`;

    return `
      <div class="gcard col-${card.color} ${extraCls}" data-card-id="${esc(card.id)}" data-hover-card="${esc(card.id)}">
        <div class="gcard-head">
          <div class="gcard-top">
            <span class="cost-pill" title="需要 ${effCost} 颗${COLOR_NAME[card.color]}球">
              ${marbleHTML(card.color, 'sm')}
              ${costTxt}
            </span>
            <span class="type-icon-chip" title="${TYPE_LABEL[card.type]}">
              ${TYPE_SVG[card.type] || ''}
            </span>
            <span class="vp-pill" title="基础分值">
              ${ICON_SVG.vp}<span>${vpVal}</span>
            </span>
          </div>
          <div class="gcard-title" title="${esc(card.title)}">${esc(card.title)}</div>
        </div>
        <div class="gcard-body">
          <span class="gcard-watermark" aria-hidden="true">${TYPE_SVG[card.type] || ''}</span>
          ${renderCardFormula(card, false)}
          <div class="gcard-desc" title="${esc(card.desc)}">${esc(card.desc)}</div>
          ${status ? compactEffect(card) : ''}
          ${status ? `<div class="card-state">${status}</div>` : ''}
          ${actionButtons ? `<div class="gcard-actions">${actionButtons}</div>` : ''}
        </div>
      </div>
    `;
  }

  function renderCockpitDashboard(game, me, player, canOperate) {
    const isMe = player.id === state.clientId;
    const lv3Count = player.gizmos.filter((g) => g.level === 3).length;

    // 面板头部
    $('dashOwnerDot').style.background = player.avatarColor;
    $('dashOwnerDot').style.color = player.avatarColor;
    const ownerNameEl = $('dashOwnerName');
    const ownerOpy = getOpyStatsBinding(player);
    const ownerLabel = isMe ? '我的发明台' : `👀 ${player.name}`;
    if (ownerOpy.cls) {
      const cleanOwner = String(player.name || player.opyUsername).replace(/\((?:AI托管中|托管)\)$/, '');
      ownerNameEl.classList.add('opy-ps-clickable');
      ownerNameEl.dataset.opyUsername = player.opyUsername;
      ownerNameEl.dataset.opyName = cleanOwner;
      ownerNameEl.title = `点击查看 ${cleanOwner} 的 OpenPlayYard 各游戏胜率`;
      ownerNameEl.innerHTML = `${esc(ownerLabel)}${ownerOpy.hint}`;
    } else {
      ownerNameEl.classList.remove('opy-ps-clickable');
      delete ownerNameEl.dataset.opyUsername;
      delete ownerNameEl.dataset.opyName;
      ownerNameEl.removeAttribute('title');
      ownerNameEl.textContent = ownerLabel;
    }
    $('dashOwnerProgress').textContent = `装置 ${player.gizmos.length}/16 · 三级 ${lv3Count}/4`;
    $('dashOwnerVp').textContent = `★${player.currentScore}`;
    $('backToMeBtn').classList.toggle('hidden', isMe);

    // 1. 能量环
    $('dashEnergyCap').textContent = `${player.totalEnergy} / ${player.stats.storageLimit}`;
    $('dashEnergySlots').innerHTML = energyHTML(player);

    // 2. 发明家能力属性
    const st = player.stats;
    const pills = [
      `<span class="stat-pill" title="能量环上限">${ICON_SVG.ring} 环 ${st.storageLimit}</span>`,
      `<span class="stat-pill" title="存档上限">${TYPE_SVG.file} 存 ${st.fileLimit}</span>`,
      `<span class="stat-pill" title="每次研发翻牌数">${ICON_SVG.research} 研 ${st.researchLimit}</span>`,
      `<span class="stat-pill vp-pill-stat" title="额外胜利点标记">${ICON_SVG.vp} 标记 +${player.vpTokens}</span>`
    ];
    if (st.discountLevel2) pills.push(`<span class="stat-pill discount-pill">${ICON_SVG.discount} II级-${st.discountLevel2}</span>`);
    if (st.discountFromFile) pills.push(`<span class="stat-pill discount-pill">${ICON_SVG.discount} 存建-${st.discountFromFile}</span>`);
    if (st.discountResearch) pills.push(`<span class="stat-pill discount-pill">${ICON_SVG.discount} 研建-${st.discountResearch}</span>`);
    if (st.forbidFile) pills.push(`<span class="stat-pill warn">${ICON_SVG.forbid} 禁存</span>`);
    if (st.forbidResearch) pills.push(`<span class="stat-pill warn">${ICON_SVG.forbid} 禁研</span>`);
    $('dashStatsPills').innerHTML = pills.join('');

    // 3. 存档区（超紧凑横条，始终固定可见，一键建造）
    $('dashFileCap').textContent = `${player.filed.length} / ${st.fileLimit}`;
    const filedBox = $('dashFiledCards');
    const isMain = canOperate && game.turn.phase === 'MAIN_ACTION';
    const isSubFreeL1 = canOperate && game.turn.phase === 'TRIGGER_QUEUE' && game.turn.pendingSubAction?.type === 'FREE_BUILD_L1';
    if (player.filed.length === 0) {
      filedBox.innerHTML = `<div class="filed-empty">点市场里的装置可存档，留到以后建造。</div>`;
    } else {
      filedBox.innerHTML = player.filed
        .map((card) => {
          const aff = isMe ? game.affordability[`file:${card.id}`] : null;
          const canPay = aff && aff.canPay;
          const effCost = aff ? aff.effectiveCost : card.cost;
          const discounted = effCost < card.cost;
          const vpVal = card.effect && card.effect.endgameScoring ? '?' : card.vp;
          let btnHtml = '';
          let stripExtraCls = '';
          if (isSubFreeL1 && card.level === 1) {
            stripExtraCls = 'sub-target';
            btnHtml = `<button class="btn btn-gold btn-xs" data-sub-free-build="${esc(card.id)}" data-sub-free-source="file">⚡ 免费建</button>`;
          } else if (isMain) {
            if (canPay) stripExtraCls = aff.usedConverterIds.length > 0 ? 'affordable via-converter' : 'affordable';
            btnHtml = `<button class="btn ${canPay ? (aff.usedConverterIds.length > 0 ? 'btn-secondary' : 'btn-green') : 'btn-ghost'} btn-xs" data-build-card="${esc(card.id)}" data-build-source="file" ${canPay ? '' : 'disabled'}>
                 ${canPay ? (aff.usedConverterIds.length > 0 ? '🔄 转换建' : '建造') : '缺球'}
               </button>`;
          }
          return `
            <div class="filed-strip col-${card.color} ${stripExtraCls}" data-hover-card="${esc(card.id)}">
              <div class="filed-strip-info">
                <div class="filed-strip-top">
                  <span class="cost-pill">${marbleHTML(card.color, 'xs')}${effCost}${discounted ? `<span class="discount-tag">(${card.cost})</span>` : ''}</span>
                  <span class="filed-strip-title">${esc(card.title)}</span>
                  <span class="ec-vp">★${vpVal}</span>
                </div>
                <div class="filed-strip-formula">${renderCardFormula(card, true)}</div>
              </div>
              ${btnHtml}
            </div>
          `;
        })
        .join('');
    }

    // 4. 连锁待触发优先区
    const isCurPlayer = player.id === game.currentPlayerId;
    const pendingSet = new Set(isCurPlayer ? game.turn.pendingTriggers : []);
    const usedSet = new Set(isCurPlayer ? [...game.turn.usedGizmos, ...game.turn.usedConverters] : []);
    const allowTriggerClick = canOperate && game.turn.phase === 'TRIGGER_QUEUE' && !game.turn.pendingSubAction;

    const triggerDock = $('triggerPriorityDock');
    const triggerableCards = allowTriggerClick
      ? player.gizmos.filter((g) => pendingSet.has(g.id))
      : [];

    if (triggerableCards.length > 0) {
      triggerDock.classList.remove('hidden');
      triggerDock.innerHTML = `
        <div class="tpd-head">
          <span>⚡ 可立即触发连锁 (${triggerableCards.length})</span>
          <button class="btn btn-gold btn-xs" data-game-action="TRIGGER_ALL_AUTO">一键全触发</button>
        </div>
        <div class="tpd-list">
          ${triggerableCards.map((g) => `
            <button class="tpd-btn" data-trigger-gizmo="${esc(g.id)}" data-hover-card="${esc(g.id)}">
              ⚡ ${esc(g.title)} · ${esc(g.desc)}
            </button>
          `).join('')}
        </div>
      `;
    } else {
      triggerDock.classList.add('hidden');
      triggerDock.innerHTML = '';
    }

    // 5. 引擎分类快速筛选条
    const filterEl = $('engineFilterTabs');
    const filterTabs = [
      `<button class="ef-tab ${state.engineFilter === 'all' ? 'active' : ''}" data-engine-filter="all">全部 ${player.gizmos.length}</button>`
    ];
    for (const type of TYPE_ORDER) {
      const list = player.gizmos.filter((g) => g.type === type);
      const hasTrig = allowTriggerClick && list.some((g) => pendingSet.has(g.id));
      filterTabs.push(`
        <button class="ef-tab ${state.engineFilter === type ? 'active' : ''} ${hasTrig ? 'has-trigger' : ''}"
                data-engine-filter="${type}" title="${TYPE_LABEL[type]} (${list.length})">
          ${TYPE_SVG[type]}<span>${TYPE_SHORT[type]}${list.length}</span>
        </button>
      `);
    }
    filterEl.innerHTML = filterTabs.join('');

    // 6. 已建装置引擎双列分组渲染（常驻右侧，一眼看到全部装置）
    const colsBox = $('dashGizmoColumns');
    const typesToShow = state.engineFilter === 'all'
      ? TYPE_ORDER.filter((t) => player.gizmos.some((g) => g.type === t))
      : [state.engineFilter];

    if (typesToShow.length === 0) {
      colsBox.innerHTML = `<div class="empty-hint" style="padding:20px 10px">还没有建造装置，点击左侧能量球或中央卡片开始吧！</div>`;
    } else {
      colsBox.innerHTML = typesToShow.map((type) => {
        const list = player.gizmos.filter((g) => g.type === type);
        const cardsHtml = list.length === 0
          ? `<div style="font-size:11px;color:var(--text-dim);padding:6px 4px">该类别暂无已建装置</div>`
          : `<div class="engine-group-grid">${list.map((g) => {
              const isTrig = pendingSet.has(g.id);
              const isUsed = usedSet.has(g.id);
              const clickable = isTrig && allowTriggerClick;
              const vpTxt = g.level === 0 ? '起始' : (g.effect && g.effect.endgameScoring ? '★?' : `★${g.vp}`);
              return `
                <div class="engine-card col-${g.color} ${clickable ? 'triggerable' : ''} ${isUsed ? 'used' : ''}"
                     data-hover-card="${esc(g.id)}"
                     ${clickable ? `data-trigger-gizmo="${esc(g.id)}"` : ''}>
                  <div class="ec-head">
                    <span class="ec-title" title="${esc(g.title)}">${esc(g.title)}</span>
                    <span class="ec-vp">${vpTxt}</span>
                  </div>
                  <div class="ec-body">
                    ${renderCardFormula(g, true)}
                    ${clickable ? `<div class="ec-trigger-cta">⚡ 点击触发</div>` : ''}
                    ${isUsed ? `<div class="ec-used-tag">✓ 已使用</div>` : ''}
                  </div>
                </div>
              `;
            }).join('')}</div>`;

        return `
          <div class="engine-group">
            <div class="engine-group-head">
              <div class="col-title-wrap">
                <span class="col-icon-badge t-${type}">${TYPE_SVG[type]}</span>
                <span>${TYPE_LABEL[type]}</span>
              </div>
              <span class="gizmo-col-count">${list.length}</span>
            </div>
            ${cardsHtml}
          </div>
        `;
      }).join('');
    }

    // 7. 查看对手时底部常驻“我的能量”防迷路条
    const miniBar = $('myMiniStatusBar');
    if (!isMe && me) {
      miniBar.classList.remove('hidden');
      const myMarbles = [];
      for (const c of ['red', 'yellow', 'blue', 'black']) {
        for (let i = 0; i < (me.energy[c] || 0); i++) myMarbles.push(marbleHTML(c, 'xs'));
      }
      miniBar.innerHTML = `
        <div class="my-mini-marbles">
          <strong>我的球(${me.totalEnergy}/${me.stats.storageLimit}):</strong>
          ${myMarbles.join('') || '<span style="color:var(--text-dim)">无</span>'}
        </div>
        <button class="btn btn-primary btn-xs" id="miniBackToMeBtn">切回我的面板</button>
      `;
    } else {
      miniBar.classList.add('hidden');
    }
  }

  const colors = ['red', 'yellow', 'blue', 'black'];
  const narrow = matchMedia('(max-width: 1023px)');
  const mine = () => state.game?.players.find(p => p.id === state.clientId);
  const energyHTML = (p, preview = '') => colors.map(c =>
    `<span class="count-ball ${c === preview ? 'extra' : ''}" aria-label="${COLOR_NAME[c]}球 ${p.energy[c]} 颗">
       ${marbleHTML(c, 'sm')}<b>${p.energy[c]}</b>${c === preview ? '<small>+1</small>' : ''}
     </span>`).join('');

  function openPanel(id, focusFile = false) {
    state.viewingPlayerId = id;
    state.engineFilter = 'all';
    state.mobileDockOpen = narrow.matches;
    state.pickIndex = null;
    renderGameBoard();
    $('dashboardPanel').scrollTop = 0;
    $('dashGizmoColumns').scrollTop = 0;
    if (focusFile) $('dashFiledCards').scrollIntoView({ block: 'nearest' });
  }

  function closePanel() {
    state.mobileDockOpen = false;
    state.viewingPlayerId = state.clientId;
    state.engineFilter = 'all';
    if (state.game) renderGameBoard();
  }

  function renderMobileEngineBar(game, me, isMyTurn) {
    if (!me) return;
    const pending = isMyTurn && !game.turn.pendingSubAction && game.turn.pendingTriggers.length;
    const toggler = $('toggleMobileDockBtn');
    const open = state.mobileDockOpen;
    toggler.textContent = open ? '收起' : pending ? '触发 ' + pending : '装置 ' + me.gizmos.length;
    toggler.className = 'btn btn-sm ' + (pending ? 'btn-gold' : 'btn-primary');
    const files = $('mobileFiles');
    const free = isMyTurn && game.turn.pendingSubAction?.type === 'FREE_BUILD_L1';
    const ready = me.filed.some(c => free ? c.level === 1 : game.affordability['file:' + c.id]?.canPay);
    files.textContent = me.stats.forbidFile ? '禁存' : `存档 ${me.filed.length}/${me.stats.fileLimit}`;
    files.classList.toggle('ready', ready);
    $('dashboardPanel').classList.toggle('mobile-open', open);
    $('dashboardPanel').inert = narrow.matches && !open;
    $('dockScrim').classList.toggle('hidden', !open || !narrow.matches);
  }

  // 未确认的选择只在本地保留。切换颜色和取消都不会发送行动。
  function renderPickPreview(game, me) {
    if (state.pickIndex == null) return;
    const index = state.pickIndex;
    const color = game.energyRow[index];
    const btn = $('energyRowBox').querySelector('[data-pick-index="' + index + '"]');
    if (!btn || btn.disabled) { state.pickIndex = null; return; }
    btn.setAttribute('aria-pressed', 'true');
    const { unlock = [], triggers = [] } = game.pickPreview?.[color] || {};
    for (const card of document.querySelectorAll('#gameView [data-hover-card]')) {
      const id = card.dataset.hoverCard;
      if (unlock.includes(id)) {
        card.classList.add('projected');
        const hint = card.querySelector('.card-state');
        if (hint) hint.textContent = '拿后够建';
      }
      if (triggers.includes(id)) card.classList.add('will-trigger');
    }
    const files = me.filed.filter(c => unlock.includes(c.id));
    $('mobileFiles').classList.toggle('projected', files.length > 0);
    const info = [];
    if (unlock.length > files.length) info.push('新增可建 ' + (unlock.length - files.length));
    if (files.length) info.push('存档可建 ' + files.length);
    if (triggers.length) info.push('触发 ' + triggers.length);
    $('turnStatusText').textContent = info.length ? info.join(' · ') : '未新增可建装置';
    $('turnStatusText').title = unlock.concat(triggers).map(id => state.cardIndex.get(id)?.title).join('、');
    $('turnBanner').classList.add('preview');
    $('turnBannerActions').innerHTML = `<button class="btn btn-ghost btn-sm" id="cancelPick">取消</button>
      <button class="btn btn-primary btn-sm" id="confirmPick">拿${COLOR_NAME[color]}球</button>`;
    if (state.viewingPlayerId === me.id) $('dashEnergySlots').innerHTML = energyHTML(me, color);
  }

  function cardState(card, aff, free, subFile) {
    if (free) return '免费建造';
    if (subFile) return '免费存档';
    if (aff?.canPay) return aff.usedConverterIds.length ? '可转换建' : '可建造';
    const p = mine();
    if (!aff || !p) return '看详情';
    if (p.gizmos.some(c => c.type === 'converter')) return '缺能量';
    const diff = aff.effectiveCost - (card.color === 'any' ? p.totalEnergy : p.energy[card.color]);
    return '差 ' + diff + (card.color === 'any' ? ' 球' : ' ' + COLOR_NAME[card.color]);
  }

  function inspectCard(tile) {
    const id = tile.dataset.hoverCard;
    const card = state.cardIndex.get(id);
    if (!card) return;
    const game = state.game, me = mine();
    const source = tile.closest('#researchCardsGrid') ? 'research' :
      tile.closest('.tier-cards') ? 'display' : tile.matches('.filed-strip') ? 'file' : 'built';
    const owner = game.players.find(p => p.id === state.viewingPlayerId) || me;
    const opponent = (source === 'built' || source === 'file') && owner !== me;
    const aff = !opponent && game.affordability[source + ':' + id];
    const cost = aff ? aff.effectiveCost : card.cost;
    const label = source === 'display' ? '市场' : source === 'research' ? '研发' :
      (opponent ? owner.name : '我') + (source === 'file' ? '的存档' : '的装置');
    const buttons = [...tile.querySelectorAll('.gcard-actions button, [data-build-source="file"], [data-sub-free-source="file"]')];
    const detail = $('inspect');
    const canAct = game.currentPlayerId === state.clientId && game.status === 'playing';
    let tip = '';
    if (aff && source !== 'built') {
      if (tile.querySelector('[data-sub-free-build]')) tip = '本次连锁免费建造，无需消耗能量。';
      else if (aff.canPay) {
        const pay = colors.filter(c => aff.spend[c]).map(c => aff.spend[c] + ' ' + COLOR_NAME[c]).join('、');
        tip = '建造支付 ' + (pay || '0 球') + (aff.usedConverterIds.length ? '，下一步确认转换方案。' : '。');
      } else {
        const pick = Object.entries(game.pickPreview || {}).filter(([,p]) => p.unlock.includes(id)).map(([c]) => COLOR_NAME[c]);
        tip = pick.length ? '先拿 1 颗' + pick.join('或') + '球，之后能量就够了。' : '当前能量不足。';
      }
      if (!canAct) tip += ' 轮到你时才能操作。';
      else if (buttons.some(b => b.disabled && (b.hasAttribute('data-file-card') || b.hasAttribute('data-research-file')))) {
        tip += me.stats.forbidFile ? ' 已建装置禁止存档。' : ' 存档已满。';
      }
    }
    $('detailTitle').textContent = label + ' · ' + (card.level || '起始') + (card.level ? ' 级' : '') + ' · ' + TYPE_LABEL[card.type];
    $('detailContent').innerHTML = renderMarketCardHTML(card, cost, cost < card.cost, '', '') +
      (aff ? `<div class="detail-energy">我的能量 ${energyHTML(me)}</div><p class="note">${esc(tip)}</p>` : '') +
      '<div class="detail-actions"></div>';
    const actions = $('detailContent').querySelector('.detail-actions');
    for (const original of buttons) {
      const btn = document.createElement('button');
      btn.className = original.className;
      btn.disabled = original.disabled;
      btn.textContent = original.textContent.trim();
      btn.onclick = () => {
        detail.close();
        if (original.isConnected && !original.disabled) original.click();
      };
      actions.append(btn);
    }
    detail.dataset.card = id;
    detail.showModal();
  }

  function showOrder() {
    const game = state.game;
    const panel = $('inspect');
    panel.dataset.card = '';
    $('detailTitle').textContent = '第 ' + game.round + ' 轮 · 行动顺序';
    $('detailContent').innerHTML = (game.endTriggered ? '<p class="end-note">' + esc(game.endTriggerInfo) + '</p>' : '') +
      game.players.map((p, i) => {
        const turn = game.status === 'finished' ? '已结束' : i < game.currentPlayerIndex ? '已行动' :
          i === game.currentPlayerIndex ? '行动中' : i === game.currentPlayerIndex + 1 ? '下一位' : '待行动';
        const bonus = p.gizmos.reduce((sum,c) => sum + (c.effect.endgameScoring === 'energy' ? p.totalEnergy :
          c.effect.endgameScoring === 'vpTokens' ? p.vpTokens : 0), 0);
        const cleanName = String(p.name || p.opyUsername || '').replace(/\((?:AI托管中|托管)\)$/, '');
        const statsPill = !p.isBot && p.opyUsername
          ? ` <span class="ptab-stats-pill opy-ps-clickable" data-opy-username="${esc(p.opyUsername)}" data-opy-name="${esc(cleanName)}" title="点击查看 ${esc(cleanName)} 的 OpenPlayYard 各游戏胜率">📊</span>`
          : '';
        return `<button class="order-line ${turn === '行动中' ? 'current' : ''}" data-seat="${i}">
          <b>${i+1} · ${esc(p.name)}${p.id === state.clientId ? '（我）' : ''}${statsPill}</b><span>${turn}</span>
          <span>装置 ${p.gizmos.length}/16 · 三级 ${p.gizmos.filter(c => c.level===3).length}/4</span>
          <strong>★ ${p.currentScore}${bonus ? ' + ' + bonus : ''}</strong>
          <div>${energyHTML(p)}</div><span>存档 ${p.filed.length}/${p.stats.fileLimit}</span>
        </button>`;
      }).join('') + '<p class="note">星标为装置分和得分标记之和。加号后是按当前资源估算的终局奖励。点玩家可查看发明台。</p>';
    if (!panel.open) panel.showModal();
  }

  function bindLab() {
    $('showOrder').onclick = showOrder;
    $('inspect').onclick = e => {
      if (e.target.closest('[data-opy-username]')) return;
      const seat = e.target.closest('[data-seat]');
      if (seat) {
        $('inspect').close();
        openPanel(state.game.players[Number(seat.dataset.seat)].id);
      }
    };
    $('mobileFiles').onclick = () => openPanel(state.clientId, true);
    $('dockScrim').onclick = closePanel;
    narrow.addEventListener('change', () => {
      if (state.game) closePanel();
    });
    document.addEventListener('keydown', e => {
      const target = e.target;
      const inInput = target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable);

      if (e.key === 'Escape') {
        if (document.querySelector('dialog[open]')) return;
        if (!$('buildModal').classList.contains('hidden')) {
          audio.uiClick();
          $('buildModal').classList.add('hidden');
          state.pendingBuildConfirm = null;
          return;
        }
        if (!$('rulesModal').classList.contains('hidden')) {
          audio.uiClick();
          $('rulesModal').classList.add('hidden');
          return;
        }
        if (!$('endModal').classList.contains('hidden')) {
          audio.uiClick();
          state.dismissedResults = true;
          $('endModal').classList.add('hidden');
          return;
        }
        if (!$('sideDrawer').classList.contains('hidden')) {
          audio.uiClick();
          $('sideDrawer').classList.add('hidden');
          return;
        }
        if (state.pickIndex != null) {
          audio.uiClick();
          state.pickIndex = null;
          if (state.game) renderGameBoard();
          return;
        }
        if (state.mobileDockOpen) {
          closePanel();
          return;
        }
      }

      if (inInput || e.metaKey || e.ctrlKey || e.altKey) return;

      // 桌面快捷拿球：1-6 快速预览/确认拿取滑道能量球，Enter 确认当前预览球
      if (
        state.game &&
        state.game.status === 'playing' &&
        !$('gameView').classList.contains('hidden') &&
        !document.querySelector('dialog[open]') &&
        $('buildModal').classList.contains('hidden') &&
        $('rulesModal').classList.contains('hidden') &&
        $('researchModal').classList.contains('hidden') &&
        $('endModal').classList.contains('hidden')
      ) {
        if (e.key >= '1' && e.key <= '6') {
          const idx = Number(e.key) - 1;
          const btn = $('energyRowBox')?.querySelector(`[data-pick-index="${idx}"]`);
          if (btn && !btn.disabled) {
            e.preventDefault();
            if (btn.dataset.pickAction === 'SUB_PICK') {
              btn.click();
            } else if (state.pickIndex === idx) {
              $('confirmPick')?.click();
            } else {
              btn.click();
            }
          }
          return;
        }
        if (e.key === 'Enter' && state.pickIndex != null && !target?.matches('button, a, .card-hit')) {
          e.preventDefault();
          $('confirmPick')?.click();
          return;
        }
      }

      if (['Enter',' '].includes(e.key) && target?.matches?.('.card-hit')) {
        e.preventDefault();
        target.click();
      }
    });
    document.addEventListener('click', e => {
      if (e.target.closest('[data-close]')) e.target.closest('dialog')?.close();
      if (e.target.closest('[data-stats]')) {
        $('statsFilter').value = '';
        $('stats').showModal();
        loadStats();
      }
    });
    $('statsRefresh').onclick = loadStats;
    $('statsFilter').oninput = paintStats;
  }

  let scores = [];
  async function loadStats() {
    $('statRows').replaceChildren();
    $('statMessage').textContent = '正在读取战绩…';
    $('statsRefresh').disabled = true;
    try {
      const response = await fetch('api/stats', { cache: 'no-store' });
      if (!response.ok) throw new Error('stats');
      scores = (await response.json()).players;
      scores.sort((a,b) => b.wins/b.games - a.wins/a.games || b.games-a.games || a.name.localeCompare(b.name,'zh'));
      paintStats();
    } catch {
      scores = [];
      $('statMessage').textContent = '战绩暂时不可用，请刷新重试。';
    } finally { $('statsRefresh').disabled = false; }
  }
  function paintStats() {
    const keyword = $('statsFilter').value.trim().toLowerCase();
    const rows = scores.filter(
      (p) =>
        p.name.toLowerCase().includes(keyword) ||
        (p.username && p.username.toLowerCase().includes(keyword))
    );
    $('statMessage').textContent = rows.length ? '' : keyword ? '没有匹配的昵称。' : '还没有战绩，完成一场真人对局后显示。';
    $('statRows').innerHTML = rows.map((p) => {
      const opy = p.username ? getOpyStatsBinding({ name: p.name, opyUsername: p.username, isBot: false }) : { cls: '', attrs: '', hint: '' };
      return `<tr class="${opy.cls.trim()}"${opy.attrs}><td>${esc(p.name)}${opy.hint}</td><td>${p.games}</td><td>${p.wins}</td>
      <td><strong>${(100*p.wins/p.games).toFixed(1)}%</strong><progress max="${p.games}" value="${p.wins}"></progress></td></tr>`;
    }).join('');
  }


  // 将效果按触发条件与收益分行，完整描述仍在详情面板。
  function compactEffect(c) {
    const e = c.effect || {};
    const hues = list => list.map(k => COLOR_NAME[k]).join('/');
    const parts = [];
    if (c.type === 'upgrade') {
      if (e.storage) parts.push('容量 +' + e.storage);
      if (e.research) parts.push('研发 +' + e.research);
      if (e.fileLimit) parts.push('存档 +' + e.fileLimit);
      if (e.endgameScoring) parts.push('终局加分', e.endgameScoring === 'energy' ? '每球 +1 分' : '标记分翻倍');
      if (e.forbidFile || e.forbidResearch) parts.push('高分限制', e.forbidFile ? '禁止存档' : '禁止研发');
      if (e.discountLevel2) parts.push('建二级', '少付 1 球');
      if (e.discountResearch) parts.push('研发建造', '少付 1 球');
      if (e.discountFromFile) parts.push('存档建造', '少付 1 球');
    } else if (c.type === 'converter') {
      parts.push(e.fromColors.length === 4 ? '任意 1 球' : hues(e.fromColors) + '球');
      parts.push(e.kind === 'toAny' ? (e.maxCount === 2 ? '最多改色 2 球' : '改色 1 球') : e.kind === 'dualDouble' ? '各可翻倍' : '同色翻倍');
    } else {
      if (c.type === 'pick') parts.push('拿' + hues(e.triggerColors) + '球');
      if (c.type === 'file') parts.push('存档时');
      if (c.type === 'build') parts.push(e.triggerColors ? '建' + hues(e.triggerColors) + '卡' :
        e.triggerFromFile ? '存档建造' : e.triggerType ? '建转换器' : e.triggerLevels ? '建二/三级' : '建二级');
      const reward = { pick:'拿 ' + e.count + ' 球', draw:'抽 ' + e.count + ' 球', vp:'得 ' + e.count + ' 分',
        file:'存 1 张', freeBuildLevel1:'免费建一级', research:'免费研发', vpAndDraw:'+' + e.vp + ' 分，抽 ' + e.draw + ' 球',
        vpAndPick:'+' + e.vp + ' 分，拿 ' + e.pick + ' 球' };
      parts.push(reward[e.action] || c.desc);
    }
    return '<div class="compact-effect" data-kind="' + TYPE_LABEL[c.type] + '">' + parts.map(s => '<span>' + esc(s) + '</span>').join('') + '</div>';
  }

  function renderResearchModal(game, me, rc) {
    $('researchModalTitle').textContent = `🔬 研发 ${rc.level} 级图纸（共翻开 ${rc.cards.length} 张）`;
    const canFile = me && !me.stats.forbidFile && me.filed.length < me.stats.fileLimit;

    $('researchEnergy').innerHTML = '我的能量 ' + energyHTML(me) + `<span>存档 ${me.filed.length}/${me.stats.fileLimit}</span>`;
    $('researchCardsGrid').innerHTML = rc.cards
      .map((card) => {
        state.cardIndex.set(card.id, card);
        const aff = game.affordability[`research:${card.id}`];
        const canPay = aff && aff.canPay;
        const effCost = aff ? aff.effectiveCost : card.cost;
        const discounted = effCost < card.cost;
        const btns = `
          <button class="btn ${canPay ? 'btn-green' : 'btn-ghost'}" data-research-build="${esc(card.id)}" ${canPay ? '' : 'disabled'}>
            ${canPay ? '直接建造' : '能量不足'}
          </button>
          <button class="btn btn-secondary" data-research-file="${esc(card.id)}" ${canFile ? '' : 'disabled'}>存档</button>
        `;
        return renderMarketCardHTML(card, effCost, discounted, canPay ? 'affordable' : '', btns);
      })
      .join('');

    $('researchModal').classList.remove('hidden');
  }

  function openBuildConfirmModal(card, source, aff) {
    audio.uiClick();
    const me = state.game.players.find((p) => p.id === state.clientId);
    const spendMarbles = [];
    for (const c of ['red', 'yellow', 'blue', 'black']) {
      for (let i = 0; i < (aff.spend[c] || 0); i++) {
        spendMarbles.push(marbleHTML(c, 'md'));
      }
    }

    const usedConvs = (aff.usedConverterIds || [])
      .map((id) => me?.gizmos.find((g) => g.id === id))
      .filter(Boolean);

    const convHtml = usedConvs.length > 0
      ? `<div class="pay-box">
           <div><strong>🔄 自动启动的转换器（本回合限用一次）：</strong></div>
           <div style="margin-top:6px;color:#7dd3fc">${usedConvs.map((c) => `• ${esc(c.title)}（${esc(c.desc)}）`).join('<br>')}</div>
         </div>`
      : '';

    const wildTip = card.color === 'any'
      ? `<div class="pay-box" style="border-color:rgba(192,132,252,0.55);color:#e9d5ff">🌈 <strong>彩色装置</strong>：建造后将触发你全部颜色的「建造触发」装置！</div>`
      : '';

    $('buildModalBody').innerHTML = `
      <div class="payment-summary">
        ${renderMarketCardHTML(card, aff.effectiveCost, aff.effectiveCost < card.cost, '', '')}
        ${wildTip}
        <div class="pay-box">
          <div><strong>将消耗能量球：</strong></div>
          <div class="pay-marbles-row">${spendMarbles.join('') || '<span style="color:#34d399">免费（折后 0 费）</span>'}</div>
        </div>
        ${convHtml}
      </div>
    `;

    state.pendingBuildConfirm = { card, source, aff };
    $('buildModal').classList.remove('hidden');
  }

  function renderEndModal(game, room) {
    const isHost = room.hostId === state.clientId;
    const rowsHtml = game.scoreboard
      .map((row, idx) => {
        const rank = idx === 0 ? '🥇' : idx === 1 ? '🥈' : idx === 2 ? '🥉' : `#${idx + 1}`;
        const opy = getOpyStatsBinding(row);
        return `
          <tr class="${idx === 0 ? 'score-row-win' : ''}${opy.cls}"${opy.attrs}>
            <td><strong>${rank} ${esc(row.name)}${opy.hint}</strong></td>
            <td>${row.cardVp}</td>
            <td>+${row.tokenVp}</td>
            <td>+${row.bonusVp}</td>
            <td class="total-vp-cell">${row.totalVp}</td>
            <td>${row.gizmoCount} / ${row.energyCount}</td>
          </tr>
        `;
      })
      .join('');

    $('endScoreboardBody').innerHTML = `
      <p class="modal-sub" style="text-align:center;font-size:15px;color:#fde68a">
        🎉 恭喜 <strong>${esc(game.winner.name)}</strong> 以 <strong>${game.winner.totalVp} 分</strong> 夺得本届科学博览会冠军！
      </p>
      <table class="score-table">
        <thead>
          <tr>
            <th>发明家</th>
            <th>装置分</th>
            <th>VP标记</th>
            <th>终局奖励</th>
            <th>总分</th>
            <th>装置/余球</th>
          </tr>
        </thead>
        <tbody>${rowsHtml}</tbody>
      </table>
    `;

    $('endModalFoot').innerHTML = isHost
      ? `
          <button class="btn btn-ghost" id="closeEndModalBtn">查看最终桌面</button>
          <button class="btn btn-secondary" id="backToWaitBtn">返回等待室</button>
          <button class="btn btn-primary" id="playAgainBtn">🔄 原班人马再来一局</button>
        `
      : `
          <button class="btn btn-ghost" id="closeEndModalBtn">查看最终桌面</button>
          <span style="font-size:13px;color:var(--text-muted);align-self:center">等待房主开启下一局...</span>
        `;

    const comment = room.statsStatus === 'recorded' ? '本局已计入真人胜率' :
      room.statsStatus === 'error' ? '战绩保存失败' : '不足两位真人，本局不计入胜率';
    $('endModalFoot').insertAdjacentHTML('afterbegin', `<button class="link-btn" data-stats>${comment} · 查看胜率</button>`);
    $('endModal').classList.remove('hidden');
  }

  function renderGameLogs(logs) {
    const box = $('gameLogList');
    if (!logs || logs.length === 0) {
      box.innerHTML = `<div class="empty-hint">暂无日志</div>`;
      return;
    }
    box.innerHTML = logs
      .map((l) => `<div class="log-item"><span class="log-round">[R${l.round}]</span>${esc(l.text)}</div>`)
      .join('');
  }

  // ==================== 紧凑卡片悬浮详情提示 ====================
  function showCardHoverTip(cardId, anchorEl) {
    const card = state.cardIndex.get(cardId);
    const tip = $('cardHoverTip');
    if (!card || !tip || window.innerWidth < 1024) return;
    const lvTxt = card.level === 0 ? '起始装置' : `${card.level} 级装置`;
    const vpTxt = card.effect && card.effect.endgameScoring ? '终局计分 ★?' : `基础 ${card.vp} 分`;
    tip.innerHTML = `
      <div class="cht-title">${esc(card.title)}</div>
      <div class="cht-meta">${lvTxt} · ${COLOR_NAME[card.color] || ''}色 · ${TYPE_LABEL[card.type] || ''} · ${vpTxt}</div>
      <div class="cht-desc">${esc(card.desc)}</div>
    `;
    tip.classList.remove('hidden');

    const r = anchorEl.getBoundingClientRect();
    const tw = 240;
    const th = tip.offsetHeight || 96;
    let left = r.left - tw - 10;
    if (left < 10) left = r.right + 10;
    if (left + tw > window.innerWidth - 10) left = window.innerWidth - tw - 10;
    let top = r.top;
    if (top + th > window.innerHeight - 10) top = window.innerHeight - th - 10;
    if (top < 10) top = 10;
    tip.style.left = `${left}px`;
    tip.style.top = `${top}px`;
  }

  function hideCardHoverTip() {
    const tip = $('cardHoverTip');
    if (tip) tip.classList.add('hidden');
  }

  // ==================== 事件绑定 ====================
  function initBindings() {
    vfx.init();

    if (state.platformAuth?.nickname || state.nickname) {
      $('nicknameInput').value = state.platformAuth?.nickname || state.nickname;
    }
    syncAccountUI();

    let isEmbedded = false;
    try {
      isEmbedded = window.self !== window.top;
    } catch {
      isEmbedded = true;
    }
    if (isEmbedded) {
      const backLink = $('backHubLink');
      if (backLink) {
        backLink.addEventListener('click', (ev) => {
          ev.preventDefault();
          try {
            window.parent.postMessage({ type: 'opy:close-arcade' }, window.location.origin);
          } catch {}
        });
      }
    }

    $('nicknameInput').addEventListener('input', () => {
      if (state.platformAuth) return;
      state.nickname = $('nicknameInput').value.trim().slice(0, 32);
      localStorage.setItem('gizmos_nickname', state.nickname);
    });

    const urlRoom = new URLSearchParams(location.search).get('room');
    if (urlRoom) $('roomCodeInput').value = urlRoom.toUpperCase();

    function readNickname() {
      if (state.platformAuth && state.platformAuth.nickname) {
        return state.platformAuth.nickname;
      }
      const v = $('nicknameInput').value.trim().slice(0, 32);
      if (!v) {
        audio.error();
        showToast('请先输入一个发明家昵称', 'err');
        $('nicknameInput').focus();
        return null;
      }
      state.nickname = v;
      localStorage.setItem('gizmos_nickname', v);
      return v;
    }

    $('createRoomBtn').addEventListener('click', () => {
      const name = readNickname();
      if (!name) return;
      audio.uiClick();
      send({ type: 'CREATE_ROOM', name }, { debounce: true });
    });

    $('joinRoomBtn').addEventListener('click', () => {
      const name = readNickname();
      if (!name) return;
      const code = $('roomCodeInput').value.trim().toUpperCase();
      if (!code) {
        audio.error();
        showToast('请输入房间邀请码', 'err');
        $('roomCodeInput').focus();
        return;
      }
      audio.uiClick();
      send({ type: 'JOIN_ROOM', name, code }, { debounce: true });
    });

    $('refreshRoomsBtn').addEventListener('click', () => {
      audio.uiClick();
      send({ type: 'LIST_ROOMS' });
    });

    $('roomListBox').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-quick-join]');
      if (!btn) return;
      const name = readNickname();
      if (!name) return;
      audio.uiClick();
      send({ type: 'JOIN_ROOM', name, code: btn.dataset.quickJoin }, { debounce: true });
    });

    // 等待室事件
    $('leaveWaitingBtn').addEventListener('click', () => { audio.uiClick(); send({ type: 'LEAVE_ROOM' }); });
    $('copyInviteBtn').addEventListener('click', copyInviteLink);
    $('copyInviteInGame').addEventListener('click', copyInviteLink);
    $('addBotBtn').addEventListener('click', () => { audio.uiClick(); send({ type: 'ADD_BOT' }, { debounce: true }); });
    $('startGameBtn').addEventListener('click', () => { audio.uiClick(); send({ type: 'START_GAME' }, { debounce: true }); });

    $('waitSeats').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-remove-player]');
      if (!btn) return;
      audio.uiClick();
      send({ type: 'REMOVE_PLAYER', targetId: btn.dataset.removePlayer });
    });

    $('waitChatForm').addEventListener('submit', (e) => {
      e.preventDefault();
      const input = $('waitChatInput');
      const text = input.value.trim();
      if (!text) return;
      send({ type: 'CHAT', text });
      input.value = '';
    });

    // 游戏内顶栏
    $('leaveGameBtn').addEventListener('click', () => {
      audio.uiClick();
      if (confirm('确定要离开当前对局吗？如果还有其他好友在对局中，你的座位将由 AI 接管。')) {
        send({ type: 'LEAVE_ROOM' });
      }
    });

    const updateSoundBtn = () => {
      const m = audio.getMode();
      $('soundToggleBtn').textContent = m === 'full' ? '🔊 音效' : m === 'soft' ? '🔉 轻音' : '🔇 静音';
    };
    updateSoundBtn();
    $('soundToggleBtn').addEventListener('click', () => {
      const m = audio.cycleMode();
      updateSoundBtn();
      showToast(m === 'full' ? '🔊 音效已设为标准' : m === 'soft' ? '🔉 音效已设为轻音' : '🔇 音效已静音');
    });

    const updateVfxBtn = () => {
      $('vfxToggleBtn').textContent = vfx.isEnabled() ? '✨ 特效' : '✨ 极简';
    };
    updateVfxBtn();
    $('vfxToggleBtn').addEventListener('click', () => {
      const on = vfx.toggle();
      audio.uiClick();
      updateVfxBtn();
      showToast(on ? '✨ 粒子与光效已开启' : '✨ 已切换为极简模式');
    });

    // 侧滑抽屉
    $('toggleDrawerBtn').addEventListener('click', () => {
      audio.uiClick();
      $('sideDrawer').classList.toggle('hidden');
      if (!$('sideDrawer').classList.contains('hidden')) {
        $('chatUnreadDot').classList.add('hidden');
      }
    });
    $('closeDrawerBtn').addEventListener('click', () => {
      audio.uiClick();
      $('sideDrawer').classList.add('hidden');
    });
    document.querySelectorAll('.drawer-tab').forEach((tab) => {
      tab.addEventListener('click', () => {
        audio.uiClick();
        document.querySelectorAll('.drawer-tab').forEach((t) => t.classList.remove('active'));
        tab.classList.add('active');
        const isLog = tab.dataset.tab === 'log';
        $('drawerLogPane').classList.toggle('hidden', !isLog);
        $('drawerChatPane').classList.toggle('hidden', isLog);
        if (!isLog) $('chatUnreadDot').classList.add('hidden');
      });
    });

    $('gameChatForm').addEventListener('submit', (e) => {
      e.preventDefault();
      const input = $('gameChatInput');
      const text = input.value.trim();
      if (!text) return;
      send({ type: 'CHAT', text });
      input.value = '';
    });

    document.querySelectorAll('.emote-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        audio.uiClick();
        send({ type: 'CHAT', text: btn.dataset.msg });
      });
    });

    // 规则弹窗
    const openRules = () => { audio.uiClick(); $('rulesModal').classList.remove('hidden'); };
    const closeRules = () => { audio.uiClick(); $('rulesModal').classList.add('hidden'); };
    $('openRulesFromLobby').addEventListener('click', openRules);
    $('openRulesFromWait').addEventListener('click', openRules);
    $('openRulesFromGame').addEventListener('click', openRules);
    $('closeRulesModal').addEventListener('click', closeRules);
    $('okRulesBtn').addEventListener('click', closeRules);

    // 建造确认弹窗
    const closeBuild = () => {
      $('buildModal').classList.add('hidden');
      state.pendingBuildConfirm = null;
    };
    $('closeBuildModal').addEventListener('click', () => { audio.uiClick(); closeBuild(); });
    $('cancelBuildBtn').addEventListener('click', () => { audio.uiClick(); closeBuild(); });
    $('confirmBuildBtn').addEventListener('click', () => {
      if (!state.pendingBuildConfirm) return;
      const { card, source, aff } = state.pendingBuildConfirm;
      closeBuild();
      if (aff?.usedConverterIds?.length > 0) audio.converter();
      audio.build(card.level, card.color);
      const targetEl = document.querySelector(`[data-card-id="${CSS.escape(card.id)}"]`) || $('dashboardPanel');
      vfx.buildBurst(targetEl, card.color, card.level, card.vp);
      if (source === 'research') {
        send({ type: 'GAME_ACTION', action: { type: 'RESEARCH_BUILD', cardId: card.id } }, { debounce: true });
      } else {
        send({ type: 'GAME_ACTION', action: { type: 'BUILD', cardId: card.id, source } }, { debounce: true });
      }
    });

    // 研发弹窗事件
    $('researchCancelBtn').addEventListener('click', () => {
      audio.uiClick();
      send({ type: 'GAME_ACTION', action: { type: 'RESEARCH_CANCEL' } }, { debounce: true });
    });

    $('researchCardsGrid').addEventListener('click', (e) => {
      const tile = e.target.closest('.gcard');
      if (tile && !e.target.closest('button')) return inspectCard(tile);
      const buildBtn = e.target.closest('[data-research-build]');
      if (buildBtn) {
        const cardId = buildBtn.dataset.researchBuild;
        const card = state.game?.turn?.researchCards?.cards?.find((c) => c.id === cardId);
        const aff = state.game?.affordability?.[`research:${cardId}`];
        if (card && aff && (aff.usedConverterIds.length > 0 || card.color === 'any')) {
          openBuildConfirmModal(card, 'research', aff);
        } else {
          audio.build(card?.level || 1, card?.color || 'blue');
          vfx.buildBurst(buildBtn.closest('.gcard') || buildBtn, card?.color || 'blue', card?.level || 1, card?.vp || 0);
          send({ type: 'GAME_ACTION', action: { type: 'RESEARCH_BUILD', cardId } }, { debounce: true });
        }
        return;
      }
      const fileBtn = e.target.closest('[data-research-file]');
      if (fileBtn) {
        audio.file();
        vfx.fileBeam(fileBtn.closest('.gcard') || fileBtn, $('dashFiledCards') || $('dashboardPanel'), 'gold');
        send({ type: 'GAME_ACTION', action: { type: 'RESEARCH_FILE', cardId: fileBtn.dataset.researchFile } }, { debounce: true });
      }
    });

    // 终局弹窗按钮委托
    $('endModalFoot').addEventListener('click', (e) => {
      if (e.target.id === 'closeEndModalBtn') {
        audio.uiClick();
        state.dismissedResults = true;
        $('endModal').classList.add('hidden');
      }
      if (e.target.id === 'backToWaitBtn') { audio.uiClick(); send({ type: 'RETURN_TO_WAITING' }, { debounce: true }); }
      if (e.target.id === 'playAgainBtn') { audio.uiClick(); send({ type: 'START_GAME' }, { debounce: true }); }
    });

    // 紧凑引擎卡悬浮详情
    $('dashboardPanel').addEventListener('mouseover', (e) => {
      const cardEl = e.target.closest('[data-hover-card]');
      if (cardEl) showCardHoverTip(cardEl.dataset.hoverCard, cardEl);
    });
    $('dashboardPanel').addEventListener('mouseout', (e) => {
      const cardEl = e.target.closest('[data-hover-card]');
      if (cardEl && !cardEl.contains(e.relatedTarget)) hideCardHoverTip();
    });

    // 小屏底部引擎抽屉开关
    $('toggleMobileDockBtn').onclick = () => state.mobileDockOpen ? closePanel() : openPanel(state.clientId);
    $('closeMobileDockBtn').onclick = closePanel;

    // 游戏主桌面统一事件委托
    $('gameView').addEventListener('click', (e) => {
      hideCardHoverTip();

      if (e.target.closest('[data-opy-username]')) {
        return;
      }

      if (e.target.id === 'reopenEndModalBtn') {
        audio.uiClick();
        state.dismissedResults = false;
        renderEndModal(state.game, state.room);
        return;
      }

      if (e.target.id === 'backToMeBtn' || e.target.id === 'miniBackToMeBtn') {
        audio.uiClick();
        state.viewingPlayerId = state.clientId;
        renderGameBoard();
        return;
      }

      const tile = e.target.closest('[data-hover-card]');
      if (tile && !e.target.closest('button') && !tile.dataset.triggerGizmo) {
        inspectCard(tile);
        return;
      }
      if (e.target.id === 'cancelPick') {
        state.pickIndex = null;
        renderGameBoard();
        return;
      }
      const filterBtn = e.target.closest('[data-engine-filter]');
      if (filterBtn) {
        audio.uiClick();
        state.engineFilter = filterBtn.dataset.engineFilter;
        renderGameBoard();
        return;
      }

      const gaBtn = e.target.closest('[data-game-action]');
      if (gaBtn) {
        const act = gaBtn.dataset.gameAction;
        if (act === 'TRIGGER_ALL_AUTO') {
          audio.combo((state.game?.turn?.comboCount || 0) + 1);
          vfx.triggerLightning($('dashboardPanel') || gaBtn, (state.game?.turn?.comboCount || 0) + 2);
        } else {
          audio.uiClick();
        }
        send({ type: 'GAME_ACTION', action: { type: act } }, { debounce: true });
        return;
      }

      const confirmPick = e.target.id === 'confirmPick';
      const marbleBtn = confirmPick ?
        $('energyRowBox').querySelector('[data-pick-index="' + state.pickIndex + '"]') :
        e.target.closest('[data-pick-action]');
      if (marbleBtn && !marbleBtn.disabled && !confirmPick && marbleBtn.dataset.pickAction === 'PICK') {
        const idx = Number(marbleBtn.dataset.pickIndex);
        state.pickIndex = state.pickIndex === idx ? null : idx;
        state.viewingPlayerId = state.clientId;
        audio.uiClick();
        renderGameBoard();
        return;
      }
      if (marbleBtn && !marbleBtn.disabled) {
        const col = marbleBtn.dataset.marbleColor || 'blue';
        const comboStep = state.game?.turn?.comboCount || 0;
        audio.pick(col, comboStep);
        const target = window.innerWidth >= 1024 ? $('dashEnergySlots') : $('compactMyHud');
        vfx.marbleFly(marbleBtn, target || $('dashboardPanel'), col);
        send({
          type: 'GAME_ACTION',
          action: { type: marbleBtn.dataset.pickAction, index: Number(marbleBtn.dataset.pickIndex) }
        }, { debounce: true });
        return;
      }

      const resBtn = e.target.closest('[data-research]');
      if (resBtn && !resBtn.disabled) {
        const lv = Number(resBtn.dataset.research);
        const resAction = resBtn.dataset.researchAction || 'RESEARCH';
        audio.research();
        vfx.researchScan(resBtn, lv);
        send({
          type: 'GAME_ACTION',
          action: { type: resAction, level: lv }
        }, { debounce: true });
        return;
      }

      const buildBtn = e.target.closest('[data-build-card]');
      if (buildBtn && !buildBtn.disabled) {
        const cardId = buildBtn.dataset.buildCard;
        const source = buildBtn.dataset.buildSource;
        const aff = state.game?.affordability?.[`${source}:${cardId}`];
        const card = findCardById(cardId, source);
        if (card && aff && (aff.usedConverterIds.length > 0 || card.color === 'any')) {
          openBuildConfirmModal(card, source, aff);
        } else {
          audio.build(card?.level || 1, card?.color || 'blue');
          vfx.buildBurst(buildBtn.closest('.gcard, .filed-strip') || buildBtn, card?.color || 'blue', card?.level || 1, card?.vp || 0);
          send({ type: 'GAME_ACTION', action: { type: 'BUILD', cardId, source } }, { debounce: true });
        }
        return;
      }

      const fileBtn = e.target.closest('[data-file-card]');
      if (fileBtn && !fileBtn.disabled) {
        const card = findCardById(fileBtn.dataset.fileCard, 'display');
        audio.file();
        vfx.fileBeam(fileBtn.closest('.gcard') || fileBtn, $('dashFiledCards') || $('dashboardPanel'), card?.color || 'gold');
        send({ type: 'GAME_ACTION', action: { type: 'FILE', cardId: fileBtn.dataset.fileCard } }, { debounce: true });
        return;
      }

      const subFileBtn = e.target.closest('[data-sub-file]');
      if (subFileBtn) {
        const card = findCardById(subFileBtn.dataset.subFile, 'display');
        audio.file();
        vfx.fileBeam(subFileBtn.closest('.gcard') || subFileBtn, $('dashFiledCards') || $('dashboardPanel'), card?.color || 'gold');
        send({ type: 'GAME_ACTION', action: { type: 'SUB_FILE', cardId: subFileBtn.dataset.subFile } }, { debounce: true });
        return;
      }

      const subFreeBtn = e.target.closest('[data-sub-free-build]');
      if (subFreeBtn) {
        const source = subFreeBtn.dataset.subFreeSource || 'display';
        const card = findCardById(subFreeBtn.dataset.subFreeBuild, source);
        audio.build(card?.level || 1, card?.color || 'blue');
        vfx.buildBurst(subFreeBtn.closest('.gcard, .filed-strip') || subFreeBtn, card?.color || 'blue', card?.level || 1, card?.vp || 0);
        send({ type: 'GAME_ACTION', action: { type: 'SUB_FREE_BUILD', cardId: subFreeBtn.dataset.subFreeBuild, source } }, { debounce: true });
        return;
      }

      const trigEl = e.target.closest('[data-trigger-gizmo]');
      if (trigEl) {
        const nextCombo = (state.game?.turn?.comboCount || 0) + 1;
        audio.combo(nextCombo);
        vfx.triggerLightning(trigEl, nextCombo);
        send({ type: 'GAME_ACTION', action: { type: 'TRIGGER_GIZMO', gizmoId: trigEl.dataset.triggerGizmo } }, { debounce: true });
        return;
      }

      const viewTab = e.target.closest('[data-view-player]');
      if (viewTab) {
        audio.uiClick();
        openPanel(viewTab.dataset.viewPlayer);
      }
    });
  }

  function findCardById(cardId, source) {
    if (!state.game) return null;
    if (source === 'file') {
      const me = state.game.players.find((p) => p.id === state.clientId);
      return me?.filed.find((c) => c.id === cardId) || null;
    }
    for (const lv of [1, 2, 3]) {
      const hit = state.game.display[lv].find((c) => c.id === cardId);
      if (hit) return hit;
    }
    return null;
  }

  initBindings();
  for (const [id, label] of [['soundToggleBtn','音效'],['vfxToggleBtn','特效'],['openRulesFromGame','规则'],['toggleDrawerBtn','日志']]) {
    const btn = $(id);
    const update = () => { btn.dataset.short = id === 'soundToggleBtn' || id === 'vfxToggleBtn' ? btn.textContent.trim().split(' ').pop() : label; };
    new MutationObserver(update).observe(btn, {childList:true});
    update();
  }
  bindLab();
  window.initGizmosGuide?.({ marbleHTML, renderMarketCardHTML, getRoom: () => state.room });
  hydratePlatformProfile();
  connect();
})();
