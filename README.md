# AI 陪练对话网站

基于 React + Node.js 的 AI 销售陪练平台。覆盖三个主要子系统：

- **基础陪练**：任务 / 角色 / 模板 + 实时对话
- **Multi-Agent (MA)**：Facilitator + Customer 双 Agent 架构，支持信任度、关注点、异议、语义点级别的客户认知状态追踪
- **ManaSim**：投诉 / 骚扰应对场景的评估子系统

## 项目结构

```
chatbot-demo/
├── backend/                      # Node.js + Express + TypeScript
│   ├── src/
│   └── database/
│       ├── chatbot.db            # 本地 SQLite（gitignore）
│       ├── migrations/           # 增量迁移脚本（按编号顺序执行）
│       └── seeds/                # 种子数据
├── frontend/                     # React + TypeScript + Ant Design
├── manasim/                      # ManaSim 评估子系统
├── eval-system/                  # 独立嵌套仓库（被主仓库 gitignore）
├── docs/                         # 架构与变更说明
├── specs/  steering/  tests/     # 规格、约定、集成测试
└── scripts/                      # 开发脚本（git hooks 等）
```

## 重要文档

- [docs/ma-multi-facilitator-architecture-2026-04-20.md](docs/ma-multi-facilitator-architecture-2026-04-20.md) — MA 架构（Facilitator + Customer）
- [docs/scene-data-model.md](docs/scene-data-model.md) — 场景数据模型（含 `objection_qa` 与 `answerSemanticPoints` 的语义点机制）
- [docs/prompt-changes-objection-semantic-points-2026-04-20.md](docs/prompt-changes-objection-semantic-points-2026-04-20.md) — 异议语义点链路改造记录

## 技术栈

| 层 | 选型 |
|----|------|
| 后端 | Node.js + Express + TypeScript，SQLite（开发） |
| 前端 | React + TypeScript + Ant Design + Axios |
| AI | OpenAI / 阿里云通义（qwen），可选 ElevenLabs TTS、Tavily 搜索、LangSmith |

## 快速启动

### 1. 前置
- Node.js >= 16，npm >= 8
- macOS / Linux（Windows 用 WSL）

### 2. 安装依赖
```bash
npm run setup
```
根目录 `prepare` 脚本会自动启用 `.githooks`（CI 或无 `.git` 时自动跳过）。

### 3. 配置环境变量
```bash
cp backend/.env.example backend/.env
cp frontend/.env.example frontend/.env.local
```

`backend/.env` 必填：`OPENAI_API_KEY`、`ALI_API_KEY`。

> **端口一致性**：`backend/.env` 的 `PORT` 必须与 `frontend/.env.local` 的 `REACT_APP_API_URL` / `REACT_APP_API_BASE_URL` 中的端口一致。代码层面默认 4001（见 [backend/src/index.ts:39](backend/src/index.ts#L39)），`.env.example` 模板写的是 3001——以你 `.env` 实际值为准，两边对齐即可。

### 4. 初始化数据库

首次启动后端会自动建库（`backend/database/chatbot.db`）。建库后**必须**手动跑迁移，否则会跑在裸 schema 上、缺少所有提示词与功能数据：

```bash
# 第一次：先启动后端建库
cd backend && npm run dev
# 看到 "Connected to SQLite database" 后 Ctrl+C 停止

# 跑迁移
cd database && bash run_migrations.sh
```

### 5. 导入预置数据（可选）
```bash
cd backend/database/seeds && ./import.sh
```

### 6. 启动
```bash
# 项目根目录
npm run dev
```

- 前端：http://localhost:3000
- 后端：http://localhost:`<PORT>`（默认见 `.env`）
- 健康检查：http://localhost:`<PORT>`/health

## 开发约定

### 修改提示词必须走迁移

所有 prompt（无论 `prompts` 还是 `ma_prompts` 表）改动**必须写 SQL 迁移**到 `backend/database/migrations/`，按编号顺延。**禁止裸 UPDATE 数据库**——否则 `git clone` 的同事拉到代码后跑出来的还是旧 prompt。

迁移要做到：
- 用 `replace(...)` 找老串改成新串，或 CASE WHEN 检测指纹串避免重复递增
- 同时更新 `version` 与 `updated_at`（`updated_at` 影响后台页面的"更新时间"显示）

参考样例：[backend/database/migrations/174_persona_solutionpath_with_semantics_and_resolved_threshold.sql](backend/database/migrations/174_persona_solutionpath_with_semantics_and_resolved_threshold.sql)。

### 安全同步（git hooks）

`npm install` 后 `prepare` 自动启用 `.githooks/pre-commit`。它会拦截 `.env`、`.claude/`、`reporting/`、`eval-system/`、私钥等敏感路径。如需绕开 → `git commit --no-verify`，自担风险。详见 [.githooks/README.md](.githooks/README.md)。

### eval-system

独立嵌套仓库，被主仓库 `.gitignore` 忽略，单独维护或克隆。

## 常用命令

```bash
npm run dev               # 同时启动前后端
npm run dev:backend       # 仅后端
npm run dev:frontend      # 仅前端
npm run build             # 构建
npm run test              # 全部测试
npm run setup:git-hooks   # 手动启用 git hooks
```

## 许可证

MIT — 见 [LICENSE](LICENSE)
