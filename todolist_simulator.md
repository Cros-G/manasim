# ManaSim Simulator 模式开发计划

> AI vs AI 对话模拟器，让 Simulator（扮演学员/领导）与 AI 下属自动对话

---

## 📋 需求确认

### 核心概念

```
┌─────────────────────────────────────────────────────────────────┐
│  正常模式                                                        │
│  用户（真人）──输入──▶ AI 下属 ──回复──▶ 用户                    │
└─────────────────────────────────────────────────────────────────┘

┌─────────────────────────────────────────────────────────────────┐
│  Simulator 模式                                                  │
│  AI 下属 (first_line) ──▶ Simulator 生成回复 ──▶ AI 下属回复     │
│       ▲                                              │          │
│       └──────────────────────────────────────────────┘          │
│                    循环，直到用户手动停止                         │
└─────────────────────────────────────────────────────────────────┘
```

### 已确认规则

| 问题 | 答案 |
|------|------|
| Simulator 角色 | 扮演"学员/领导"，代替真人用户 |
| 信息可见性 | 只看学员视角背景，不知道隐藏信息和心理状态 |
| 谁先开口 | AI 下属 (first_line) |
| 结束条件 | 用户手动点击"停止" |
| 延迟控制 | 不需要，自然等待 LLM 响应即可 |
| 存储范围 | 全局共享 Simulator 模板，场景可选择使用哪个 |
| 开启后行为 | 自动开始对话 |
| 消息样式 | 与普通用户消息相同（右侧气泡），但标注 "simulator" |
| 消息 role | 存储为 `simulator`（新值） |
| 评估支持 | 支持，Simulator 对话可评估 |

---

## 🗄️ 数据模型设计

### 新建表：`manasim_simulators`

```sql
CREATE TABLE manasim_simulators (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,                    -- Simulator 名称
    description TEXT,                       -- 描述
    system_prompt TEXT NOT NULL,            -- LLM 系统提示词
    model TEXT DEFAULT 'qwen-plus',         -- 使用的模型
    sort_order INTEGER DEFAULT 0,           -- 排序
    is_active INTEGER DEFAULT 1,            -- 是否启用
    created_at TEXT DEFAULT CURRENT_TIMESTAMP,
    updated_at TEXT DEFAULT CURRENT_TIMESTAMP
);
```

### 修改表：`manasim_conversations`

```sql
-- 新增字段：记录该对话是否为 Simulator 模式
ALTER TABLE manasim_conversations ADD COLUMN is_simulator_mode INTEGER DEFAULT 0;
ALTER TABLE manasim_conversations ADD COLUMN simulator_id TEXT REFERENCES manasim_simulators(id);
```

---

## 📡 后端 API 设计

### Simulator CRUD

| 方法 | 路径 | 说明 |
|------|------|------|
| GET | `/api/manasim/simulators` | 获取所有 Simulator |
| GET | `/api/manasim/simulators/active` | 获取所有启用的 Simulator |
| GET | `/api/manasim/simulators/:id` | 获取单个 Simulator |
| POST | `/api/manasim/simulators` | 创建 Simulator |
| PUT | `/api/manasim/simulators/:id` | 更新 Simulator |
| DELETE | `/api/manasim/simulators/:id` | 删除 Simulator |

### Simulator 对话 API

| 方法 | 路径 | 说明 |
|------|------|------|
| POST | `/api/manasim/simulators/conversation/:id/start` | 开启 Simulator 模式 |
| POST | `/api/manasim/simulators/conversation/:id/turn` | 执行一轮对话（流式 SSE） |
| POST | `/api/manasim/simulators/conversation/:id/stop` | 停止 Simulator 模式 |

---

## ✅ 开发任务清单

### Phase 1：后端基础 ✅

- [x] **1.1** 创建数据库迁移 `064_create_simulators_table.sql`
- [x] **1.2** 创建 `manasimSimulatorService.ts` - CRUD + 对话逻辑
- [x] **1.3** 创建 `manasimSimulatorController.ts` - API 控制器
- [x] **1.4** 创建路由并挂载到主路由
- [x] **1.5** 单元测试通过

### Phase 2：后端对话逻辑 ✅

- [x] **2.1** 实现 `/simulator/start` - 开启模式
- [x] **2.2** 实现 `/simulator/turn` - 流式执行一轮对话
  - Simulator LLM 生成回复（流式）
  - 保存 simulator 消息
  - AI 下属 LLM 生成回复（流式，复用 V3）
- [x] **2.3** 实现 `/simulator/stop` - 停止模式

### Phase 3：前端 UI ✅

- [x] **3.1** 创建 `ManasimSimulatorModal.tsx` - 设置弹窗
- [x] **3.2** 修改 `ManasimChatInterface.tsx` - 添加 Simulator 模式开关
- [x] **3.3** 修改消息列表渲染 - 支持 simulator 角色样式
- [x] **3.4** 实现流式对话循环逻辑
- [x] **3.5** 新增 API 调用方法

### Phase 4：完善

- [x] **4.1** 预置 Simulator 模板（专业/新手/刁钻）
- [ ] **4.2** 测试 & 调试

---

## 📁 文件变更清单

### 后端新建

| 文件 | 状态 |
|------|------|
| `backend/database/migrations/064_create_simulators_table.sql` | ✅ 已创建 |
| `backend/src/services/manasimSimulatorService.ts` | ✅ 已创建 |
| `backend/src/controllers/manasimSimulatorController.ts` | ✅ 已创建 |
| `backend/src/routes/manasimSimulatorRoutes.ts` | ✅ 已创建 |
| `backend/tests/services/manasimSimulatorService.test.ts` | ✅ 已创建 |

### 后端修改

| 文件 | 状态 |
|------|------|
| `backend/src/index.ts` | ✅ 已修改（挂载路由） |

### 前端新建

| 文件 | 状态 |
|------|------|
| `frontend/src/components/ManasimSimulatorModal.tsx` | ✅ 已创建 |

### 前端修改

| 文件 | 状态 |
|------|------|
| `frontend/src/components/ManasimChatInterface.tsx` | ✅ 已修改 |
| `frontend/src/services/manasimApi.ts` | ✅ 已修改 |

---

## 🎯 实际工作量

| 阶段 | 实际时间 |
|------|----------|
| Phase 1：后端基础 | ~45 分钟 |
| Phase 2：后端对话逻辑 | ~30 分钟 |
| Phase 3：前端 UI | ~45 分钟 |
| Phase 4：完善 | 进行中 |
| **总计** | **~2 小时** |

---

## 🚀 使用说明

1. 在 ManaSim 聊天界面，点击头部的 **Simulator 开关**
2. 如果第一次使用，会弹出 **设置弹窗**，选择一个 Simulator 模板
3. 开启后，输入框会变成 **对话状态面板**，显示 "Simulator 对话中..."
4. Simulator 会自动生成回复（流式显示），然后 AI 下属会回复
5. 对话循环持续进行，直到点击 **停止** 按钮
6. Simulator 的消息会显示在右侧（与用户相同位置），带有 `Simulator` 标签

---

*文档更新于 2026-01-12*
