/**
 * 多人房间管理器（高可靠生命周期版）：
 * - 2-4 人联机、邀请码加入、AI 补位、聊天互动
 * - 等待室断连 45s 宽限期：超时自动离房、房主自动移交、空房即刻销毁
 * - 对局中单人断连 60s 自动临时 AI 托管，重连瞬间恢复真人控制权
 * - 对局中/结算页全员离线 3 分钟自动销毁房间（期间暂停 AI 空转）
 * - 兜底 1 分钟定时扫描 + 最大活跃房间上限保护 + 大厅列表实时同步
 */

const http = require('http');
const { createGameState, handleAction, buildClientView, decideBotAction } = require('./engine');

function reportOpenPlayYardMatch(payload) {
  const endpoint = process.env.OPY_INTERNAL_URL || 'http://127.0.0.1:8080/api/internal/match-result';
  if (!endpoint || process.env.OPY_DISABLE_REPORT === '1') return;
  try {
    const url = new URL(endpoint);
    const body = JSON.stringify(payload);
    const req = http.request(
      {
        hostname: url.hostname,
        port: url.port || 80,
        path: url.pathname + url.search,
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Content-Length': Buffer.byteLength(body)
        },
        timeout: 2500
      },
      (res) => {
        if (res.statusCode && (res.statusCode < 200 || res.statusCode >= 300)) {
          console.warn('[gizmos-opy] match report HTTP', res.statusCode);
        }
        res.resume();
      }
    );
    req.on('error', (err) => {
      console.warn('[gizmos-opy] match report failed:', err?.message || err);
    });
    req.on('timeout', () => req.destroy());
    req.write(body);
    req.end();
  } catch {
    // Non-blocking best-effort stats report
  }
}

const ROOM_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const AVATAR_COLORS = ['#f59e0b', '#38bdf8', '#ec4899', '#34d399'];
const BOT_NAMES = ['爱迪生 Bot', '特斯拉 Bot', '居里 Bot', '达芬奇 Bot'];

class RoomManager {
  constructor(options = {}) {
    this.stats = options.stats;
    this.waitingGraceMs = options.waitingGraceMs ?? 45 * 1000;
    this.playingAutoBotMs = options.playingAutoBotMs ?? 60 * 1000;
    this.allOfflineDestroyMs = options.allOfflineDestroyMs ?? 3 * 60 * 1000;
    this.maxIdleMs = options.maxIdleMs ?? 4 * 60 * 60 * 1000;
    this.cleanupIntervalMs = options.cleanupIntervalMs ?? 60 * 1000;
    this.maxRooms = options.maxRooms ?? 100;
    this.botThinkMs = options.botThinkMs ?? 800;

    this.rooms = new Map();       // code -> room
    this.clientRoom = new Map();  // clientId -> roomCode
    this.sockets = new Map();     // clientId -> ws

    this.cleanupTimer = setInterval(() => this.cleanupStaleRooms(), this.cleanupIntervalMs);
    if (typeof this.cleanupTimer.unref === 'function') {
      this.cleanupTimer.unref();
    }
  }

  shutdown() {
    clearInterval(this.cleanupTimer);
    for (const code of [...this.rooms.keys()]) {
      this.destroyRoom(code, { broadcastLobby: false });
    }
  }

  generateCode() {
    for (let tries = 0; tries < 50; tries++) {
      let code = '';
      for (let i = 0; i < 4; i++) {
        code += ROOM_CHARS[Math.floor(Math.random() * ROOM_CHARS.length)];
      }
      if (!this.rooms.has(code)) return code;
    }
    return `R${Date.now().toString().slice(-4)}`;
  }

  // ==================== 连接与断线生命周期 ====================
  resumeHumanMember(room, member, fallbackName) {
    this.clearMemberDisconnectTimer(room, member.id);
    this.clearAllOfflineTimer(room);

    const wasOffline = !member.online;
    member.online = true;
    room.lastActiveAt = Date.now();

    if (member.autoBot) {
      member.autoBot = false;
      member.name = member.baseName || member.name.replace(/\(AI托管中\)$/, '') || fallbackName;
      if (room.game) {
        const gp = room.game.players.find((p) => p.id === member.id);
        if (gp) {
          gp.isBot = false;
          gp.name = member.name;
        }
        const active = room.game.players[room.game.currentPlayerIndex];
        if (active && active.id === member.id) {
          this.clearBotTimer(room);
        }
      }
      this.pushChat(room, '系统', `${member.name} 已重连并接管控制权`);
    } else if (wasOffline) {
      this.pushChat(room, '系统', `${member.name} 已重新连接`);
    }
  }

  registerSocket(clientId, ws, identity = null) {
    // 若同一 clientId 已存在旧连接（多标签页同开），先通知并优雅关闭旧连接防止状态错乱
    const oldWs = this.sockets.get(clientId);
    if (oldWs && oldWs !== ws) {
      try {
        if (oldWs.readyState === 1) {
          oldWs.send(JSON.stringify({
            type: 'REPLACED',
            message: '你在其他标签页打开了游戏，当前连接已切换至新页面'
          }));
        }
        oldWs.close(4001, 'Replaced by newer connection');
      } catch {
        // 忽略关闭异常
      }
    }

    this.sockets.set(clientId, ws);
    const code = this.clientRoom.get(clientId);
    if (!code || !this.rooms.has(code)) {
      if (code) this.clientRoom.delete(clientId);
      return false;
    }

    const room = this.rooms.get(code);
    const member = room.players.find((p) => p.id === clientId && !p.isBot);
    if (!member) {
      this.clientRoom.delete(clientId);
      return false;
    }

    const syncedName = identity && identity.nickname ? sanitizeName(identity.nickname) : '';
    if (syncedName) {
      member.baseName = syncedName;
      if (!member.autoBot) {
        member.name = syncedName;
        if (room.game) {
          const gp = room.game.players.find((p) => p.id === member.id);
          if (gp) gp.name = syncedName;
        }
      }
    }
    if (identity && identity.userId) member.userId = identity.userId;
    if (identity && identity.username) {
      member.username = identity.username;
      if (room.game) {
        const gp = room.game.players.find((p) => p.id === member.id);
        if (gp) gp.opyUsername = identity.username;
      }
    }

    this.resumeHumanMember(room, member, syncedName || undefined);
    this.broadcastRoom(room);
    this.broadcastLobbyToAllFreeClients();

    if (room.status === 'playing') {
      this.scheduleBotIfNeeded(room);
    }
    return true;
  }

  handleDisconnect(clientId, ws) {
    // 只有当仍是当前 socket 时才处理（避免重连竞态）
    if (this.sockets.get(clientId) !== ws) return;
    this.sockets.delete(clientId);

    const code = this.clientRoom.get(clientId);
    if (!code || !this.rooms.has(code)) return;

    const room = this.rooms.get(code);
    const member = room.players.find((p) => p.id === clientId && !p.isBot);
    if (!member) return;

    member.online = false;
    room.lastActiveAt = Date.now();

    // 启动单人断线宽限倒计时
    this.clearMemberDisconnectTimer(room, clientId);

    if (room.status === 'waiting') {
      const timer = setTimeout(() => {
        room.disconnectTimers.delete(clientId);
        if (!this.rooms.has(code) || room.status !== 'waiting') return;
        const m = room.players.find((p) => p.id === clientId && !p.isBot);
        if (!m || m.online) return;
        // 超过宽限期未重连，自动移出等待室（若空房则立刻销毁，若是房主则自动移交）
        this.leaveRoom(clientId, { reason: '断线超时已自动离房' });
      }, this.waitingGraceMs);
      room.disconnectTimers.set(clientId, timer);
    } else if (room.status === 'playing') {
      const timer = setTimeout(() => {
        room.disconnectTimers.delete(clientId);
        if (!this.rooms.has(code) || room.status !== 'playing') return;
        const m = room.players.find((p) => p.id === clientId && !p.isBot);
        if (!m || m.online || m.autoBot) return;

        // 启用临时 AI 托管（不永久移除，重连仍可拿回控制权）
        m.autoBot = true;
        room.aiParticipated = true;
        m.baseName = m.baseName || m.name;
        m.name = `${m.baseName}(AI托管中)`;
        if (room.game) {
          const gp = room.game.players.find((p) => p.id === clientId);
          if (gp) {
            gp.isBot = true;
            gp.name = m.name;
          }
        }
        // 若房主离线进入托管，将房主移交给一位在线真人（方便终局后重开）
        if (room.hostId === clientId) {
          const onlineHuman = room.players.find((p) => !p.isBot && p.online && p.id !== clientId);
          if (onlineHuman) room.hostId = onlineHuman.id;
        }
        this.pushChat(room, '系统', `${m.baseName} 离线超时，已由 AI 临时托管（重连可随时接回）`);
        this.broadcastRoom(room);
        this.scheduleBotIfNeeded(room);
      }, this.playingAutoBotMs);
      room.disconnectTimers.set(clientId, timer);
    }

    // 检查是否全员真人离线
    const anyOnlineHuman = room.players.some((p) => !p.isBot && p.online);
    if (!anyOnlineHuman) {
      if (room.status === 'playing' || room.status === 'finished') {
        // 全员离线时暂停 AI 空转，启动 3 分钟自动销毁倒计时
        this.clearBotTimer(room);
        this.startAllOfflineDestroyTimer(room);
      }
    }

    this.broadcastRoom(room);
    this.broadcastLobbyToAllFreeClients();
  }

  startAllOfflineDestroyTimer(room) {
    this.clearAllOfflineTimer(room);
    const code = room.code;
    room.allOfflineTimer = setTimeout(() => {
      room.allOfflineTimer = null;
      if (!this.rooms.has(code)) return;
      const anyOnlineHuman = room.players.some((p) => !p.isBot && p.online);
      if (!anyOnlineHuman) {
        this.destroyRoom(code, { broadcastLobby: true });
      }
    }, this.allOfflineDestroyMs);
  }

  clearAllOfflineTimer(room) {
    if (room.allOfflineTimer) {
      clearTimeout(room.allOfflineTimer);
      room.allOfflineTimer = null;
    }
  }

  clearMemberDisconnectTimer(room, clientId) {
    const t = room.disconnectTimers.get(clientId);
    if (t) {
      clearTimeout(t);
      room.disconnectTimers.delete(clientId);
    }
  }

  // ==================== 通信与大厅列表 ====================
  sendTo(clientId, payload) {
    const ws = this.sockets.get(clientId);
    if (ws && ws.readyState === 1) {
      ws.send(JSON.stringify(payload));
    }
  }

  getPublicRoomList() {
    const list = [];
    for (const room of this.rooms.values()) {
      const humans = room.players.filter((p) => !p.isBot);
      const onlineHumans = humans.filter((p) => p.online).length;
      if (humans.length === 0) continue;
      // 等待中且无人在线的房间（正处于断线销毁倒计时中）不展示在大厅，防止路人误入
      if (room.status === 'waiting' && onlineHumans === 0) continue;
      list.push({
        code: room.code,
        hostName: room.players.find((p) => p.id === room.hostId)?.name || humans[0].name,
        status: room.status,
        playerCount: room.players.length,
        maxPlayers: 4,
        onlineHumans
      });
    }
    return list;
  }

  broadcastLobbyToAllFreeClients() {
    const rooms = this.getPublicRoomList();
    for (const [clientId, ws] of this.sockets.entries()) {
      if (!this.clientRoom.has(clientId) && ws.readyState === 1) {
        ws.send(JSON.stringify({ type: 'LOBBY_LIST', rooms }));
      }
    }
  }

  // ==================== 房间创建、加入与离开 ====================
  createRoom(clientId, rawName, identity = null) {
    this.leaveRoom(clientId);

    if (this.rooms.size >= this.maxRooms) {
      this.cleanupStaleRooms();
      if (this.rooms.size >= this.maxRooms) {
        return { ok: false, error: '当前服务器房间数已达上限，请稍后再试' };
      }
    }

    const name = sanitizeName(identity?.nickname || rawName) || '发明家';
    const code = this.generateCode();

    const room = {
      code,
      hostId: clientId,
      status: 'waiting', // 'waiting' | 'playing' | 'finished'
      players: [
        {
          id: clientId,
          name,
          baseName: name,
          userId: identity?.userId || '',
          username: identity?.username || '',
          isBot: false,
          autoBot: false,
          online: true,
          avatarColor: AVATAR_COLORS[0]
        }
      ],
      game: null,
      chat: [],
      botTimer: null,
      allOfflineTimer: null,
      disconnectTimers: new Map(),
      createdAt: Date.now(),
      lastActiveAt: Date.now(),
      aiParticipated: false,
      matchStartedAt: null,
      opyReported: false
    };

    this.rooms.set(code, room);
    this.clientRoom.set(clientId, code);
    this.broadcastRoom(room);
    this.broadcastLobbyToAllFreeClients();
    return { ok: true, code };
  }

  quickPractice(clientId, rawName, botCount = 1, identity = null) {
    const cr = this.createRoom(clientId, rawName, identity);
    if (!cr.ok) return cr;
    const bots = Math.max(1, Math.min(3, Number(botCount) || 1));
    for (let i = 0; i < bots; i++) {
      this.addBot(clientId);
    }
    return this.startGame(clientId);
  }

  joinRoom(clientId, rawName, rawCode, identity = null) {
    const code = String(rawCode || '').trim().toUpperCase();
    const room = this.rooms.get(code);
    if (!room) {
      return { ok: false, error: `房间 ${code} 不存在或已解散` };
    }

    const effectiveName = sanitizeName(identity?.nickname || rawName);
    const name = effectiveName || '发明家';
    const existing = room.players.find((p) => p.id === clientId && !p.isBot);
    if (existing) {
      if (effectiveName && (identity?.nickname || (rawName && room.status === 'waiting'))) {
        existing.baseName = effectiveName;
        if (!existing.autoBot) {
          existing.name = effectiveName;
          if (room.game) {
            const gp = room.game.players.find((p) => p.id === existing.id);
            if (gp) gp.name = effectiveName;
          }
        }
      }
      if (identity?.userId) existing.userId = identity.userId;
      if (identity?.username) {
        existing.username = identity.username;
        if (room.game) {
          const gp = room.game.players.find((p) => p.id === existing.id);
          if (gp) gp.opyUsername = identity.username;
        }
      }
      this.resumeHumanMember(room, existing, name);
      this.clientRoom.set(clientId, code);
      this.broadcastRoom(room);
      this.broadcastLobbyToAllFreeClients();
      if (room.status === 'playing') {
        this.scheduleBotIfNeeded(room);
      }
      return { ok: true, code };
    }

    if (room.status !== 'waiting') {
      return { ok: false, error: '该房间对局已经开始，无法中途加入' };
    }
    if (room.players.length >= 4) {
      return { ok: false, error: '该房间已满（最多 4 人）' };
    }

    this.leaveRoom(clientId);

    const usedColors = new Set(room.players.map((p) => p.avatarColor));
    const color = AVATAR_COLORS.find((c) => !usedColors.has(c)) || AVATAR_COLORS[room.players.length % 4];

    room.players.push({
      id: clientId,
      name,
      baseName: name,
      userId: identity?.userId || '',
      username: identity?.username || '',
      isBot: false,
      autoBot: false,
      online: true,
      avatarColor: color
    });
    this.clientRoom.set(clientId, code);
    room.lastActiveAt = Date.now();
    this.pushChat(room, '系统', `${name} 加入了房间`);
    this.broadcastRoom(room);
    this.broadcastLobbyToAllFreeClients();
    return { ok: true, code };
  }

  leaveRoom(clientId, opts = {}) {
    const code = this.clientRoom.get(clientId);
    if (!code) return;
    this.clientRoom.delete(clientId);

    const room = this.rooms.get(code);
    if (!room) return;

    this.clearMemberDisconnectTimer(room, clientId);

    const member = room.players.find((p) => p.id === clientId);
    if (!member) return;

    const leaveMsg = opts.reason || '离开了房间';

    if (room.status === 'waiting') {
      room.players = room.players.filter((p) => p.id !== clientId);
      const remainingHumans = room.players.filter((p) => !p.isBot);
      const onlineHumans = remainingHumans.filter((p) => p.online);

      // 无真人，或连剩余真人也全部离线且只剩 0 人 -> 立刻销毁房间
      if (remainingHumans.length === 0) {
        this.destroyRoom(code, { broadcastLobby: true });
        return;
      }
      if (room.hostId === clientId) {
        room.hostId = (onlineHumans[0] || remainingHumans[0]).id;
      }
      this.pushChat(room, '系统', `${member.baseName || member.name} ${leaveMsg}`);
      this.broadcastRoom(room);
    } else {
      // 对局中 / 结算中退出：检查是否还有其他在线真人
      member.online = false;
      member.autoBot = false;
      const otherHumans = room.players.filter((p) => !p.isBot && p.id !== clientId);
      const otherOnlineHumans = otherHumans.filter(
        (p) => p.online && this.clientRoom.get(p.id) === code
      );

      // 修正：如果已无任何在线真人（比如其他真人早已强退离线），直接销毁房间，绝不留僵尸局！
      if (otherOnlineHumans.length === 0) {
        this.destroyRoom(code, { broadcastLobby: true });
        return;
      }

      if (room.hostId === clientId) {
        room.hostId = otherOnlineHumans[0].id;
      }

      // 还有在线好友在玩：把主动退出者的座位永久托管给 AI
      member.isBot = true;
      room.aiParticipated = true;
      member.name = `${member.baseName || member.name}(托管)`;
      if (room.game) {
        const gp = room.game.players.find((p) => p.id === clientId);
        if (gp) {
          gp.isBot = true;
          gp.name = member.name;
        }
      }
      this.pushChat(room, '系统', `${member.name} 已退出，由 AI 接管继续对局`);
      this.broadcastRoom(room);
      this.scheduleBotIfNeeded(room);
    }

    this.broadcastLobbyToAllFreeClients();
  }

  // ==================== 房主操作 ====================
  addBot(clientId) {
    const room = this.getRoomByHost(clientId);
    if (!room) return { ok: false, error: '只有房主可以添加 AI 机器人' };
    if (room.status !== 'waiting') return { ok: false, error: '游戏已开始' };
    if (room.players.length >= 4) return { ok: false, error: '房间已满（最多 4 人）' };

    const usedNames = new Set(room.players.map((p) => p.name));
    const botName = BOT_NAMES.find((n) => !usedNames.has(n)) || `发明家 Bot ${room.players.length + 1}`;
    const usedColors = new Set(room.players.map((p) => p.avatarColor));
    const color = AVATAR_COLORS.find((c) => !usedColors.has(c)) || AVATAR_COLORS[room.players.length % 4];

    room.players.push({
      id: `bot-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name: botName,
      baseName: botName,
      isBot: true,
      autoBot: false,
      online: true,
      avatarColor: color
    });
    room.lastActiveAt = Date.now();
    this.broadcastRoom(room);
    this.broadcastLobbyToAllFreeClients();
    return { ok: true };
  }

  removePlayer(clientId, targetId) {
    const room = this.getRoomByHost(clientId);
    if (!room) return { ok: false, error: '只有房主可以移除成员' };
    if (room.status !== 'waiting') return { ok: false, error: '对局进行中无法踢人' };
    if (targetId === clientId) return { ok: false, error: '不能移除自己' };

    const target = room.players.find((p) => p.id === targetId);
    if (!target) return { ok: false, error: '未找到该成员' };

    this.clearMemberDisconnectTimer(room, targetId);
    room.players = room.players.filter((p) => p.id !== targetId);
    if (!target.isBot) {
      this.clientRoom.delete(targetId);
      this.sendTo(targetId, { type: 'KICKED', message: '你已被房主移出房间' });
    }
    room.lastActiveAt = Date.now();
    this.broadcastRoom(room);
    this.broadcastLobbyToAllFreeClients();
    return { ok: true };
  }

  startGame(clientId) {
    const room = this.getRoomByHost(clientId);
    if (!room) return { ok: false, error: '只有房主可以开始游戏' };

    // 若从已结束对局点“原班人马再来一局”，先清理上局退出留下的永久托管席位与离线玩家
    if (room.status === 'finished') {
      const cleaned = [];
      for (const p of room.players) {
        if (p.isBot && p.name.endsWith('(托管)')) continue;
        if (!p.isBot && !p.online) {
          this.clearMemberDisconnectTimer(room, p.id);
          this.clientRoom.delete(p.id);
          continue;
        }
        cleaned.push(p);
      }
      room.players = cleaned;
    }

    // 等待室开局时禁止带着离线玩家开局（防止等待室倒计时竞态）
    const offlineHuman = room.players.find((p) => !p.isBot && !p.online);
    if (offlineHuman) {
      return { ok: false, error: `玩家「${offlineHuman.baseName || offlineHuman.name}」当前离线，请等待其重连或将其移除后再开局` };
    }

    if (room.players.length < 2 || room.players.length > 4) {
      return { ok: false, error: '《爆珠发明》标准版需要 2～4 名玩家（可添加 AI 机器人凑人数）' };
    }

    this.clearBotTimer(room);
    this.clearAllOfflineTimer(room);
    for (const t of room.disconnectTimers.values()) clearTimeout(t);
    room.disconnectTimers.clear();

    // 重置可能残留的临时托管标记
    for (const p of room.players) {
      if (!p.isBot && p.autoBot) {
        p.autoBot = false;
        p.name = p.baseName || p.name;
      }
    }

    // 真人名单以开局时为准，中途托管仍归属原昵称。
    room.humansAtStart = room.players
      .filter((p) => !p.isBot)
      .map((p) => ({
        id: p.id,
        name: p.baseName || p.name,
        accountKey: p.userId ? `opy:${p.userId}` : '',
        username: p.username || ''
      }));
    room.statsStatus = null;
    room.aiParticipated = room.players.some((p) => p.isBot || p.autoBot);
    room.matchStartedAt = Date.now();
    room.opyReported = false;
    room.game = createGameState(room.players);
    room.status = 'playing';
    room.lastActiveAt = Date.now();
    this.broadcastRoom(room);
    this.broadcastLobbyToAllFreeClients();
    this.scheduleBotIfNeeded(room);
    return { ok: true };
  }

  returnToWaiting(clientId) {
    const room = this.getRoomByHost(clientId);
    if (!room) return { ok: false, error: '只有房主可以重置房间' };
    this.clearBotTimer(room);
    this.clearAllOfflineTimer(room);
    room.statsStatus = null;
    room.humansAtStart = null;
    room.aiParticipated = false;
    room.matchStartedAt = null;
    room.opyReported = false;
    room.game = null;
    room.status = 'waiting';

    // 清理掉主动退出的永久托管与离线玩家，保留在线真人和原装 AI
    const kept = [];
    for (const p of room.players) {
      if (p.isBot && p.name.endsWith('(托管)')) continue;
      if (!p.isBot && !p.online) {
        this.clearMemberDisconnectTimer(room, p.id);
        this.clientRoom.delete(p.id);
        continue;
      }
      if (!p.isBot && p.autoBot) {
        p.autoBot = false;
        p.name = p.baseName || p.name;
      }
      kept.push(p);
    }
    room.players = kept;
    room.lastActiveAt = Date.now();
    this.broadcastRoom(room);
    this.broadcastLobbyToAllFreeClients();
    return { ok: true };
  }

  // ==================== 游戏动作与聊天 ====================
  handleGameAction(clientId, action) {
    const code = this.clientRoom.get(clientId);
    if (!code || !this.rooms.has(code)) {
      return { ok: false, error: '你当前不在任何房间中' };
    }
    const room = this.rooms.get(code);
    if (!room.game || room.status !== 'playing') {
      return { ok: false, error: '对局尚未开始或已结束' };
    }

    const res = handleAction(room.game, clientId, action);
    if (!res.ok) return res;

    this.afterAction(room);
    return { ok: true };
  }

  afterAction(room) {
    if (room.status !== 'playing') return;
    room.lastActiveAt = Date.now();
    if (room.game.status === 'finished') {
      room.status = 'finished';
      this.clearBotTimer(room);
      if (this.stats) {
        try {
          room.statsStatus = this.stats.record(room.humansAtStart, room.game.scoreboard) ? 'recorded' : 'solo';
        } catch (err) {
          room.statsStatus = 'error';
          console.error('[Gizmos] Failed to save win stats:', err.message);
        }
      }
      if (!room.opyReported) {
        room.opyReported = true;
        const memberById = new Map(room.players.map((m) => [m.id, m]));
        const hasAi = Boolean(room.aiParticipated) || room.players.some((p) => p.isBot || p.autoBot);

        // 只要开局有 >=2 名已登录真人玩家，无论是否有 AI 补位或中途 AI 接管均按原真人账号记账
        if (Array.isArray(room.game.scoreboard) && room.game.scoreboard.length >= 2) {
          const winnerId = room.game.scoreboard[0].playerId;
          const opyPlayers = [];
          for (const r of room.game.scoreboard) {
            const member = memberById.get(r.playerId);
            const uid = member?.userId ? String(member.userId).trim() : '';
            if (/^\d+$/.test(uid)) {
              opyPlayers.push({
                user_id: uid,
                is_winner: r.playerId === winnerId,
                score: Number(r.totalVp) || 0,
                is_bot: false
              });
            }
          }
          if (opyPlayers.length >= 2) {
            reportOpenPlayYardMatch({
              match_id: `gizmos:${room.code}:${room.matchStartedAt || Date.now()}`,
              game_slug: 'gizmos',
              has_ai: hasAi,
              players: opyPlayers
            });
          }
        }
      }
    }
    this.broadcastRoom(room);
    if (room.status === 'playing') this.scheduleBotIfNeeded(room);
    else this.broadcastLobbyToAllFreeClients();
  }

  handleChat(clientId, rawText) {
    const code = this.clientRoom.get(clientId);
    if (!code || !this.rooms.has(code)) return;
    const room = this.rooms.get(code);
    const member = room.players.find((p) => p.id === clientId);
    if (!member) return;
    const text = String(rawText || '').trim().slice(0, 120);
    if (!text) return;
    room.lastActiveAt = Date.now();
    this.pushChat(room, member.baseName || member.name, text);
    this.broadcastRoom(room);
  }

  pushChat(room, sender, text) {
    room.chat.push({
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      sender,
      text,
      ts: Date.now()
    });
    if (room.chat.length > 40) room.chat.shift();
  }

  // ==================== AI 调度 ====================
  scheduleBotIfNeeded(room) {
    this.clearBotTimer(room);
    if (!room.game || room.game.status !== 'playing') return;
    // 若房间内已无任何在线真人，不空转 AI
    if (!room.players.some((p) => !p.isBot && p.online)) return;

    const cur = room.game.players[room.game.currentPlayerIndex];
    if (!cur || !cur.isBot) return;

    room.botTimer = setTimeout(() => {
      room.botTimer = null;
      if (!room.game || room.game.status !== 'playing') return;
      if (!room.players.some((p) => !p.isBot && p.online)) return;

      const active = room.game.players[room.game.currentPlayerIndex];
      if (!active || !active.isBot) return;

      const botAct = decideBotAction(room.game);
      if (botAct) {
        const res = handleAction(room.game, active.id, botAct);
        if (!res.ok) {
          handleAction(room.game, active.id, { type: 'PASS' });
        }
      }
      this.afterAction(room);
    }, this.botThinkMs);
  }

  clearBotTimer(room) {
    if (room.botTimer) {
      clearTimeout(room.botTimer);
      room.botTimer = null;
    }
  }

  getRoomByHost(clientId) {
    const code = this.clientRoom.get(clientId);
    if (!code) return null;
    const room = this.rooms.get(code);
    if (!room || room.hostId !== clientId) return null;
    return room;
  }

  broadcastRoom(room) {
    for (const member of room.players) {
      if (member.isBot) continue;
      this.sendTo(member.id, {
        type: 'ROOM_STATE',
        room: {
          code: room.code,
          hostId: room.hostId,
          statsStatus: room.statsStatus,
          status: room.status,
          players: room.players.map((p) => ({
            id: p.id,
            name: p.name,
            opyUsername: p.isBot ? '' : (p.username || ''),
            isBot: p.isBot,
            autoBot: !!p.autoBot,
            online: p.online,
            avatarColor: p.avatarColor
          })),
          chat: room.chat.slice(-20)
        },
        game: room.game ? buildClientView(room.game, member.id) : null
      });
    }
  }

  // ==================== 房间彻底销毁与兜底清理 ====================
  destroyRoom(code, opts = { broadcastLobby: true }) {
    const room = this.rooms.get(code);
    if (!room) return;

    this.clearBotTimer(room);
    this.clearAllOfflineTimer(room);
    for (const t of room.disconnectTimers.values()) {
      clearTimeout(t);
    }
    room.disconnectTimers.clear();

    for (const p of room.players) {
      if (this.clientRoom.get(p.id) === code) {
        this.clientRoom.delete(p.id);
      }
    }
    this.rooms.delete(code);

    if (opts.broadcastLobby !== false) {
      this.broadcastLobbyToAllFreeClients();
    }
  }

  cleanupStaleRooms() {
    const now = Date.now();
    let destroyedAny = false;

    for (const [code, room] of [...this.rooms.entries()]) {
      const anyOnlineHuman = room.players.some((p) => !p.isBot && p.online);
      const idleMs = now - room.lastActiveAt;
      const offlineLimit = room.status === 'waiting' ? this.waitingGraceMs * 2 : this.allOfflineDestroyMs;

      if ((!anyOnlineHuman && idleMs > offlineLimit) || idleMs > this.maxIdleMs) {
        this.destroyRoom(code, { broadcastLobby: false });
        destroyedAny = true;
      }
    }

    if (destroyedAny) {
      this.broadcastLobbyToAllFreeClients();
    }
  }
}

function sanitizeName(name) {
  return String(name || '')
    .replace(/[<>&"'`]/g, '')
    .trim()
    .slice(0, 32);
}

module.exports = { RoomManager };
