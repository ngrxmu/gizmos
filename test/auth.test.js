const assert = require('assert');
const crypto = require('crypto');
const fs = require('fs');
const http = require('http');
const os = require('os');
const path = require('path');
const { WebSocket } = require('ws');
const { createServer, extractProxyAuth } = require('../server/index');
const { RoomManager } = require('../server/roomManager');
const { WinStats, resolveDefaultStatsPath } = require('../server/winStats');
const { buildClientView } = require('../server/engine');

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function connectWs(url, headers = {}) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(url, { headers });
    const inbox = [];
    ws.on('message', (raw) => {
      inbox.push(JSON.parse(raw.toString('utf8')));
    });
    ws.on('open', () => resolve({ ws, inbox }));
    ws.on('error', reject);
  });
}

function startMockOpyReceiver() {
  const received = [];
  const server = http.createServer((req, res) => {
    let raw = '';
    req.on('data', (chunk) => { raw += chunk; });
    req.on('end', () => {
      try {
        received.push({
          method: req.method,
          url: req.url,
          body: JSON.parse(raw)
        });
      } catch {
        received.push({ method: req.method, url: req.url, body: null });
      }
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ ok: true }));
    });
  });

  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      resolve({
        received,
        url: `http://127.0.0.1:${addr.port}/api/internal/match-result`,
        close: () => new Promise((done) => server.close(done))
      });
    });
  });
}

function setupFinalTurn(room, lastId, winnerId) {
  const g = room.game;
  g.players.sort((a, b) => Number(a.id === lastId) - Number(b.id === lastId));
  g.currentPlayerIndex = g.players.length - 1;
  g.endTriggered = true;
  g.players.forEach((p) => {
    p.vpTokens = p.id === winnerId ? 25 : 5;
  });
}

async function run() {
  console.log('=== 1. 校验 OpenPlayYard 代理鉴权头解析与确定性 clientId ===');
  const nick = '南宫小瑞_OpenPlayYard_爆珠发明';
  const authHeaders = {
    'X-OPY-User-Id': '42',
    'X-OPY-Username': 'ngr',
    'X-OPY-Nickname': encodeURIComponent(nick),
    'X-OPY-Role': 'admin'
  };
  const expectedClientId = crypto
    .createHash('sha256')
    .update('opy:42')
    .digest('hex')
    .slice(0, 32);

  const parsed = extractProxyAuth({
    headers: {
      'x-opy-user-id': '42',
      'x-opy-username': 'ngr',
      'x-opy-nickname': encodeURIComponent(nick),
      'x-opy-role': 'admin'
    }
  });
  assert.ok(parsed);
  assert.strictEqual(parsed.provider, 'openplayyard');
  assert.strictEqual(parsed.userId, '42');
  assert.strictEqual(parsed.username, 'ngr');
  assert.strictEqual(parsed.nickname, nick);
  assert.strictEqual(parsed.role, 'admin');
  assert.strictEqual(parsed.clientId, expectedClientId);
  assert.strictEqual(parsed.clientId.length, 32);
  assert.strictEqual(extractProxyAuth({ headers: {} }), null);

  console.log('=== 2. 校验 TRUST_PROXY_AUTH=1 下 /api/me、/api/health、WS 身份绑定与跨设备重连 ===');
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'gizmos-auth-test-'));
  const statsPath = path.join(tmpDir, 'win-stats.json');
  const srv = createServer({
    trustProxyAuth: true,
    heartbeatIntervalMs: 0,
    statsFilePath: statsPath,
    roomManagerOptions: { cleanupIntervalMs: 600000, botThinkMs: 20 }
  });

  try {
    const addr = await srv.start(0, '127.0.0.1');
    const baseUrl = `http://127.0.0.1:${addr.port}`;
    const wsUrl = `ws://127.0.0.1:${addr.port}/ws`;

    // /api/health reports trustProxyAuth
    const healthRes = await fetch(`${baseUrl}/api/health`);
    assert.strictEqual(healthRes.status, 200);
    const healthJson = await healthRes.json();
    assert.strictEqual(healthJson.ok, true);
    assert.strictEqual(healthJson.service, 'gizmos-web');
    assert.strictEqual(healthJson.trustProxyAuth, true);

    // /api/me returns OpenPlayYard identity with no-store
    const meRes = await fetch(`${baseUrl}/api/me`, { headers: authHeaders });
    assert.strictEqual(meRes.status, 200);
    assert.strictEqual(meRes.headers.get('cache-control'), 'no-store');
    const meJson = await meRes.json();
    assert.deepStrictEqual(meJson, {
      ok: true,
      authenticated: true,
      provider: 'openplayyard',
      user: {
        id: '42',
        username: 'ngr',
        nickname: nick,
        role: 'admin',
        clientId: parsed.clientId
      }
    });

    // /api/me without headers returns unauthenticated
    const anonRes = await fetch(`${baseUrl}/api/me`);
    assert.strictEqual(anonRes.status, 200);
    assert.deepStrictEqual(await anonRes.json(), {
      ok: true,
      authenticated: false,
      user: null
    });

    // WS ignores client-forged clientId and name, binds to OpenPlayYard identity
    const c1 = await connectWs(wsUrl, authHeaders);
    c1.ws.send(JSON.stringify({ type: 'HELLO', clientId: 'fake-client-1' }));
    await sleep(40);

    assert.strictEqual(c1.inbox[0].type, 'WELCOME');
    assert.strictEqual(c1.inbox[0].clientId, parsed.clientId);
    assert.strictEqual(c1.inbox[0].authProvider, 'openplayyard');
    assert.strictEqual(c1.inbox[0].username, 'ngr');
    assert.strictEqual(c1.inbox[0].nickname, nick);
    assert.strictEqual(c1.inbox[0].role, 'admin');
    assert.strictEqual(c1.inbox[1].type, 'LOBBY_LIST');

    c1.ws.send(JSON.stringify({ type: 'CREATE_ROOM', name: '伪造昵称' }));
    await sleep(40);
    const roomMsg = c1.inbox.find((m) => m.type === 'ROOM_STATE');
    assert.ok(roomMsg, 'Expected ROOM_STATE after CREATE_ROOM');
    assert.strictEqual(roomMsg.room.hostId, parsed.clientId);
    assert.strictEqual(roomMsg.room.players[0].name, nick);
    assert.strictEqual(roomMsg.room.players[0].opyUsername, 'ngr');
    assert.strictEqual('userId' in roomMsg.room.players[0], false, 'Private userId must not leak in room broadcasts');
    const roomCode = roomMsg.room.code;

    // Second player joins with forged name -> server enforces OpenPlayYard nickname
    const p2Headers = {
      'X-OPY-User-Id': '99',
      'X-OPY-Username': 'tesla',
      'X-OPY-Nickname': encodeURIComponent('特斯拉首席发明家'),
      'X-OPY-Role': 'player'
    };
    const p2 = await connectWs(wsUrl, p2Headers);
    p2.ws.send(JSON.stringify({ type: 'HELLO', clientId: 'fake-p2' }));
    await sleep(40);
    p2.ws.send(JSON.stringify({ type: 'JOIN_ROOM', name: '伪造对手昵称', code: roomCode }));
    await sleep(40);
    const p2Room = p2.inbox.find((m) => m.type === 'ROOM_STATE');
    assert.ok(p2Room, 'Expected ROOM_STATE after JOIN_ROOM');
    assert.strictEqual(p2Room.room.players.length, 2);
    assert.strictEqual(p2Room.room.players[1].name, '特斯拉首席发明家');
    assert.strictEqual(p2Room.room.players[1].opyUsername, 'tesla');
    assert.strictEqual('userId' in p2Room.room.players[1], false, 'Private userId must not leak in room broadcasts');

    // Second device with same OpenPlayYard account (different forged clientId) reclaims seat
    const c2 = await connectWs(wsUrl, authHeaders);
    c2.ws.send(JSON.stringify({ type: 'HELLO', clientId: 'fake-client-2' }));
    await sleep(50);

    assert.strictEqual(c2.inbox[0].type, 'WELCOME');
    assert.strictEqual(c2.inbox[0].clientId, parsed.clientId);
    const rejoinedRoom = c2.inbox.find((m) => m.type === 'ROOM_STATE');
    assert.ok(rejoinedRoom, 'Second connection with same OPY user should rejoin room');
    assert.strictEqual(rejoinedRoom.room.code, roomCode);
    assert.ok(c1.inbox.some((m) => m.type === 'REPLACED'), 'Old connection should receive REPLACED');

    c2.ws.close();
    p2.ws.close();
    await sleep(20);
  } finally {
    await srv.close();
  }

  console.log('=== 3. 校验未启用 TRUST_PROXY_AUTH 时忽略代理鉴权头 ===');
  const unauthSrv = createServer({
    trustProxyAuth: false,
    heartbeatIntervalMs: 0,
    statsFilePath: statsPath,
    roomManagerOptions: { cleanupIntervalMs: 600000 }
  });
  try {
    const addr = await unauthSrv.start(0, '127.0.0.1');
    const healthRes = await fetch(`http://127.0.0.1:${addr.port}/api/health`);
    const healthJson = await healthRes.json();
    assert.strictEqual(healthJson.trustProxyAuth, false);

    const meRes = await fetch(`http://127.0.0.1:${addr.port}/api/me`, { headers: authHeaders });
    assert.strictEqual(meRes.status, 200);
    assert.deepStrictEqual(await meRes.json(), {
      ok: true,
      authenticated: false,
      user: null
    });
  } finally {
    await unauthSrv.close();
  }

  console.log('=== 4. 校验 WinStats 目录解析、按 OpenPlayYard 账号聚合且不泄露私密 userId ===');
  const prevGizmosDir = process.env.GIZMOS_DATA_DIR;
  process.env.GIZMOS_DATA_DIR = tmpDir;
  assert.strictEqual(resolveDefaultStatsPath(), path.join(tmpDir, 'win-stats.json'));
  if (prevGizmosDir === undefined) delete process.env.GIZMOS_DATA_DIR;
  else process.env.GIZMOS_DATA_DIR = prevGizmosDir;

  const wsStats = new WinStats(statsPath);
  const ok1 = wsStats.record(
    [
      { id: 'c1', name: '旧昵称', accountKey: 'opy:42', username: 'ngr' },
      { id: 'c2', name: '特斯拉', accountKey: 'opy:99', username: 'tesla' }
    ],
    [
      { playerId: 'c1', totalVp: 25 },
      { playerId: 'c2', totalVp: 10 }
    ]
  );
  assert.strictEqual(ok1, true);

  const ok2 = wsStats.record(
    [
      { id: 'c1', name: '新昵称', accountKey: 'opy:42', username: 'ngr' },
      { id: 'c2', name: '特斯拉', accountKey: 'opy:99', username: 'tesla' }
    ],
    [
      { playerId: 'c2', totalVp: 28 },
      { playerId: 'c1', totalVp: 18 }
    ]
  );
  assert.strictEqual(ok2, true);

  const rows = wsStats.read();
  assert.strictEqual(rows.length, 2);
  const ngrRow = rows.find((r) => r.username === 'ngr');
  assert.deepStrictEqual(ngrRow, {
    name: '新昵称',
    games: 2,
    wins: 1,
    username: 'ngr'
  });
  assert.strictEqual('accountKey' in ngrRow, false, 'accountKey must not leak in public stats');
  assert.strictEqual('userId' in ngrRow, false, 'userId must not leak in public stats');

  console.log('=== 5. 校验仅向 OpenPlayYard 上报纯真人对局（跳过含 AI 及中途托管局） ===');
  const mockOpy = await startMockOpyReceiver();
  const prevOpyUrl = process.env.OPY_INTERNAL_URL;
  const prevOpyDisable = process.env.OPY_DISABLE_REPORT;
  process.env.OPY_INTERNAL_URL = mockOpy.url;
  delete process.env.OPY_DISABLE_REPORT;

  const rmStats = new WinStats(path.join(tmpDir, 'report-stats.json'));
  const rm = new RoomManager({ stats: rmStats, cleanupIntervalMs: 600000, botThinkMs: 50 });

  const idA = { userId: '101', username: 'alice', nickname: '爱丽丝' };
  const idB = { userId: '202', username: 'bob', nickname: '鲍勃' };

  try {
    // 5a. Pure human 2-player OPY match -> MUST report
    const { code: pureCode } = rm.createRoom('uA', 'ignoredA', idA);
    assert.ok(rm.joinRoom('uB', 'ignoredB', pureCode, idB).ok);
    assert.ok(rm.startGame('uA').ok);
    const pureRoom = rm.rooms.get(pureCode);
    assert.strictEqual(pureRoom.aiParticipated, false);

    setupFinalTurn(pureRoom, 'uB', 'uA');
    assert.ok(rm.handleGameAction('uB', { type: 'PICK', index: 0 }).ok);
    assert.strictEqual(pureRoom.status, 'finished');

    // Verify client view exposes opyUsername and never leaks userId
    const view = buildClientView(pureRoom.game, 'uA');
    for (const p of view.players) {
      assert.ok(p.opyUsername === 'alice' || p.opyUsername === 'bob');
      assert.strictEqual('userId' in p, false, 'Private userId must not leak in game.players');
    }
    for (const row of view.scoreboard) {
      assert.ok(row.opyUsername === 'alice' || row.opyUsername === 'bob');
      assert.strictEqual('userId' in row, false, 'Private userId must not leak in scoreboard');
    }
    assert.strictEqual(view.winner.opyUsername, 'alice');
    assert.strictEqual('userId' in view.winner, false, 'Private userId must not leak in winner');

    await sleep(60);
    assert.strictEqual(mockOpy.received.length, 1, 'Pure-human OPY match should be reported');
    const report = mockOpy.received[0];
    assert.strictEqual(report.method, 'POST');
    assert.strictEqual(report.body.game_slug, 'gizmos');
    assert.strictEqual(report.body.has_ai, false);
    assert.ok(report.body.match_id.startsWith(`gizmos:${pureCode}:`));
    assert.strictEqual(report.body.players.length, 2);
    const repA = report.body.players.find((p) => p.user_id === '101');
    const repB = report.body.players.find((p) => p.user_id === '202');
    assert.ok(repA && repB);
    assert.strictEqual(repA.is_winner, true);
    assert.strictEqual(repA.is_bot, false);
    assert.strictEqual(repB.is_winner, false);
    assert.strictEqual(repB.is_bot, false);

    // 5b. Match with >=2 humans + AI bot -> MUST report human accounts
    const { code: botCode } = rm.createRoom('uA', 'ignoredA', idA);
    assert.ok(rm.joinRoom('uB', 'ignoredB', botCode, idB).ok);
    assert.ok(rm.addBot('uA').ok);
    assert.ok(rm.startGame('uA').ok);
    const botRoom = rm.rooms.get(botCode);
    rm.clearBotTimer(botRoom);
    assert.strictEqual(botRoom.aiParticipated, true);

    const botView = buildClientView(botRoom.game, 'uA');
    const botPlayer = botView.players.find((p) => p.isBot);
    assert.ok(botPlayer);
    assert.strictEqual(botPlayer.opyUsername, '', 'Bots must expose empty opyUsername');

    setupFinalTurn(botRoom, 'uB', 'uA');
    assert.ok(rm.handleGameAction('uB', { type: 'PICK', index: 0 }).ok);
    assert.strictEqual(botRoom.status, 'finished');
    await sleep(60);
    assert.strictEqual(mockOpy.received.length, 2, 'Match with >=2 humans + AI bot MUST report human accounts');
    assert.strictEqual(mockOpy.received[1].body.has_ai, true);
    assert.strictEqual(mockOpy.received[1].body.players.length, 2);

    // 5c. Match where a human leaves mid-game (AI takeover) -> MUST still report both original humans
    const { code: takeCode } = rm.createRoom('uA', 'ignoredA', idA);
    assert.ok(rm.joinRoom('uB', 'ignoredB', takeCode, idB).ok);
    assert.ok(rm.startGame('uA').ok);
    const takeRoom = rm.rooms.get(takeCode);
    setupFinalTurn(takeRoom, 'uA', 'uA');
    rm.leaveRoom('uB');
    assert.strictEqual(takeRoom.aiParticipated, true);
    assert.ok(rm.handleGameAction('uA', { type: 'PICK', index: 0 }).ok);
    assert.strictEqual(takeRoom.status, 'finished');
    await sleep(60);
    assert.strictEqual(mockOpy.received.length, 3, 'Mid-game AI takeover match with >=2 humans MUST still report');
    assert.strictEqual(mockOpy.received[2].body.players.length, 2);

    // 5d. Solo 1 human + AI bot -> MUST NOT report
    const { code: soloCode } = rm.createRoom('uA', 'ignoredA', idA);
    assert.ok(rm.addBot('uA').ok);
    assert.ok(rm.startGame('uA').ok);
    const soloRoom = rm.rooms.get(soloCode);
    rm.clearBotTimer(soloRoom);
    setupFinalTurn(soloRoom, 'uA', 'uA');
    assert.ok(rm.handleGameAction('uA', { type: 'PICK', index: 0 }).ok);
    assert.strictEqual(soloRoom.status, 'finished');
    await sleep(60);
    assert.strictEqual(mockOpy.received.length, 3, 'Solo 1-human + AI match must NOT be reported');
  } finally {
    rm.shutdown();
    await mockOpy.close();
    if (prevOpyUrl === undefined) delete process.env.OPY_INTERNAL_URL;
    else process.env.OPY_INTERNAL_URL = prevOpyUrl;
    if (prevOpyDisable === undefined) delete process.env.OPY_DISABLE_REPORT;
    else process.env.OPY_DISABLE_REPORT = prevOpyDisable;
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }

  console.log('🎉 ALL GIZMOS OPENPLAYYARD AUTH TESTS PASSED!');
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
