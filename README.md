# 爆珠发明 · GIZMOS

《爆珠发明》（Gizmos）2～4 人官方标准版联机 Web 桌游，完整还原 52 颗四色能量球与 6 球滑道、1/2/3 级 108 张发明装置（3 级每局随机抽取 16 张）、转换器任意串联求解器、连锁触发引擎与 4 级平局顺位规则，内置交互式教学模式、智能策略 AI 补位/托管与胜率统计，并支持接入 **OpenPlayYard** 统一账号登录与纯真人跨游戏战绩联动。

## 功能特性

- **完整官方标准版规则**：严格遵循 CMON 官方规则书与 List of Effects，涵盖拿球（Pick）、建造（Build）、存档（File）、研发（Research）四大行动、自动最优转换器串联求解、多段连锁触发与 16 张装置 / 4 张 3 级装置终局判定。
- **2～4 人实时联机与 AI 补位**：基于 Node.js + Express + `ws` 的权威房间服务端，支持 4 位房间码与邀请链接直连、断线重连、AI 临时托管与聊天互动。
- **OpenPlayYard 统一账号与胜率联动**：启用 `TRUST_PROXY_AUTH=1` 后，自动读取反向代理（Caddy `forward_auth`）注入的 `X-OPY-User-Id`、`X-OPY-Username`、`X-OPY-Nickname`、`X-OPY-Role` 请求头：
  - 将玩家 `clientId` 与 OpenPlayYard 账号 ID 确定性绑定，跨设备/换浏览器可自动重连回原座位；
  - 服务端强制同步 OpenPlayYard 账号昵称，前端自动锁定昵称展示并按账号聚合战绩统计；
  - 纯真人对局（零 AI 机器人、零中途 AI 托管、至少 2 名实名平台玩家）结算后自动向 OpenPlayYard 上报战绩，并支持在等待室、对局玩家栏与终局榜单点击真人玩家查看全平台各游戏胜率；
  - 支持在 OpenPlayYard 嵌入式窗口中点击返回按钮关闭当前窗口。
- **交互式教学与速查**：内置本地单人分步教学模式与 30 秒规则速查。

## 快速开始

需要 Node.js 18+：

```bash
npm install
npm start
```

默认监听 `http://127.0.0.1:3001`。

### 环境变量

| 变量 | 默认值 | 说明 |
| --- | --- | --- |
| `HOST` | `127.0.0.1` | 服务端监听地址 |
| `PORT` | `3001` | 服务端监听端口 |
| `TRUST_PROXY_AUTH` | 未开启 | 设为 `1`（或传入 `--trust-proxy-auth`）时信任反向代理注入的 `X-OPY-*` 平台账号头 |
| `GIZMOS_DATA_DIR` | `STATE_DIRECTORY` 或 `./data` | 战绩统计文件 `win-stats.json` 存储目录 |
| `OPY_INTERNAL_URL` | `http://127.0.0.1:8080/api/internal/match-result` | OpenPlayYard 纯真人对局战绩上报接口 |
| `OPY_DISABLE_REPORT` | 未开启 | 设为 `1` 时禁用向 OpenPlayYard 上报战绩 |

## 运行测试

```bash
npm test
```

## OpenPlayYard 服务器部署

仓库在 `deploy/gizmos.service` 提供了配合 OpenPlayYard 与 Caddy `forward_auth` 的 systemd 配置：

```bash
git clone git@github.com:ngrxmu/gizmos.git /opt/gizmos
cd /opt/gizmos
npm ci --omit=dev
sudo cp deploy/gizmos.service /etc/systemd/system/gizmos.service
sudo systemctl daemon-reload
sudo systemctl enable --now gizmos
```

在 OpenPlayYard 的 Caddyfile 中将 `/gizmos/*` 通过 `forward_auth 127.0.0.1:8080`（`/api/auth/verify`）剥离前缀后反代至 `127.0.0.1:3001` 即可上线。
