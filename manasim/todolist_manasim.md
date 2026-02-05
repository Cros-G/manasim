# ManaSim 开发计划

## 📌 项目概述

ManaSim 是一个模拟经理辅导项目，学员扮演初级经理，AI 扮演被辅导的下属。采用双层 Multi-Agent 架构：

```
学员（初级经理）发消息
        ↓
┌─────────────────────────────────────────┐
│         Facilitator 层（并行调用）         │
├─────────────────────────────────────────┤
│ 1. 信息提取器 → history_info (累积事实)     │
│ 2. 行为驱动器 → KB id + 水平 → 反应模式     │
│ 3. 信任度器  → 信任度更新 + summary         │
└─────────────────────────────────────────┘
        ↓ (认知状态 + 反应模式)
┌─────────────────────────────────────────┐
│      Manager 层（被辅导的下属角色）         │
│    根据反应模式 + 认知状态生成回复          │
└─────────────────────────────────────────┘
        ↓
Manager 的回复呈现给学员
```

---

## 🗂️ 一、数据结构设计

### 1.1 场景表 `manasim_scenarios`

| 字段 | 类型 | 说明 |
|------|------|------|
| id | TEXT PRIMARY KEY | UUID |
| task_title | TEXT | 场景标题 |
| background | TEXT | 背景（展示给学员） |
| background_thirdperson | TEXT | 背景（输入给 Facilitator） |
| learner_goal | TEXT | 学员目标 |
| key_strategies | TEXT | 关键策略（展示给学员） |
| ai_partner_intro | TEXT | 对话角色介绍 |
| is_active | INTEGER | 是否激活 |
| created_at | TEXT | 创建时间 |
| updated_at | TEXT | 更新时间 |

### 1.2 AI 陪练（Manager 角色）表 `manasim_partners`

| 字段 | 类型 | 说明 |
|------|------|------|
| id | TEXT PRIMARY KEY | UUID |
| scenario_id | TEXT | 关联场景 ID |
| name | TEXT | 姓名 |
| age | INTEGER | 年龄 |
| position | TEXT | 职位 |
| career_length | TEXT | 工龄 |
| tenure | TEXT | 司龄 |
| bio | TEXT | 角色系统说明 |
| leader_role | TEXT | 从陪练角度描述领导 |
| verbal_language_styles | TEXT | 语言表达风格 |
| non_verbal_language_styles | TEXT | 非语言风格 |
| key_behaviours | TEXT | 正向关键行为 (JSON) |
| negative_behaviours | TEXT | 负向关键行为 (JSON) |
| initial_status | TEXT | 初始状态 (JSON) |
| first_line | TEXT | 第一句话 |
| created_at | TEXT | 创建时间 |
| updated_at | TEXT | 更新时间 |

### 1.3 对话表 `manasim_conversations`

| 字段 | 类型 | 说明 |
|------|------|------|
| id | TEXT PRIMARY KEY | UUID |
| name | TEXT | 对话名称 |
| scenario_id | TEXT | 关联场景 ID |
| cognitive_state | TEXT | 认知状态 (JSON) |
| history_info | TEXT | 累积的关键信息 (JSON) |
| created_at | TEXT | 创建时间 |
| updated_at | TEXT | 更新时间 |

### 1.4 消息表 `manasim_messages`

| 字段 | 类型 | 说明 |
|------|------|------|
| id | TEXT PRIMARY KEY | UUID |
| conversation_id | TEXT | 关联对话 ID |
| role | TEXT | 'user' / 'assistant' |
| content | TEXT | 消息内容 |
| cognitive_state | TEXT | 该轮认知状态快照 (JSON) |
| facilitator_output | TEXT | Facilitator 输出 (JSON) |
| timestamp | TEXT | 时间戳 |

### 1.5 提示词表 `manasim_prompts`

| 字段 | 类型 | 说明 |
|------|------|------|
| id | TEXT PRIMARY KEY | UUID |
| name | TEXT | 提示词名称 |
| prompt_type | TEXT | 类型: info_extractor / behavior_driver / trust_tracker / manager |
| template | TEXT | 提示词模板 |
| variables | TEXT | 变量列表 (JSON) |
| is_active | INTEGER | 是否激活 |
| version | INTEGER | 版本号 |
| created_at | TEXT | 创建时间 |
| updated_at | TEXT | 更新时间 |

### 1.6 认知状态结构 `CognitiveState`

```typescript
interface ManasimCognitiveState {
  // 信任度
  trust: {
    level: number;        // 1-5
    summary: string;      // 信任度变化的原因摘要
  };
  
  // 累积的关键信息（由信息提取器维护）
  history_info: string[];
  
  // 当前触发的行为反应（由行为驱动器填充）
  triggered_behavior: {
    kb_id: string;        // 如 "PKB1" 或 "NKB_强压命令"
    level?: string;       // 仅 PKB 有: "优秀" / "合格" / "待改进"
    reaction: string;     // 对应的反应模式
  } | null;
  
  // 下属当前的情绪/状态（初始来自 initial_status，后续更新）
  emotional_state: string;
}
```

---

## 🔧 二、后端开发

### 2.1 类型定义
- [ ] 创建 `backend/src/types/manasim.ts`
  - ManasimScenario 场景类型
  - ManasimPartner 陪练角色类型
  - ManasimConversation 对话类型
  - ManasimMessage 消息类型
  - ManasimCognitiveState 认知状态类型
  - ManasimPrompt 提示词类型
  - Facilitator 输入/输出类型
  - Manager 输入/输出类型
  - KB 关键行为类型

### 2.2 数据库迁移
- [ ] 创建 `backend/database/048_create_manasim_tables.sql`
  - manasim_scenarios 表
  - manasim_partners 表
  - manasim_conversations 表
  - manasim_messages 表
  - manasim_prompts 表

### 2.3 服务层
- [ ] 创建 `backend/src/services/manasimScenarioService.ts`
  - CRUD 场景和陪练角色
  - 获取场景的 KB 列表
  
- [ ] 创建 `backend/src/services/manasimFacilitatorService.ts`
  - **信息提取器** `extractInfo()`: 提取对话中的事实信息，append 到 history_info
  - **行为驱动器** `driveBehavior()`: 判定学员发言属于哪个 KB、什么水平，读取对应反应模式
  - **信任度追踪器** `trackTrust()`: 更新信任度分数和 summary
  - `processParallel()`: 并行调用三个子任务

- [ ] 创建 `backend/src/services/manasimManagerService.ts`
  - `buildManagerPrompt()`: 构建 Manager 系统提示词
  - `parseManagerResponse()`: 解析 Manager 回复
  - 根据认知状态 + 触发的反应模式生成回复

- [ ] 创建 `backend/src/services/manasimConversationService.ts`
  - `createConversation()`: 创建对话，初始化认知状态
  - `processReply()`: 核心流程编排（Facilitator → Manager）
  - `getConversationHistory()`: 获取对话历史
  - `regenerateLastReply()`: 重新生成最后一条回复

- [ ] 创建 `backend/src/services/manasimPromptService.ts`
  - 提示词 CRUD
  - 提示词渲染（变量替换）

### 2.4 控制器层
- [ ] 创建 `backend/src/controllers/manasimController.ts`
  - 场景管理 API
  - 对话管理 API
  - 消息发送 API

### 2.5 路由层
- [ ] 创建 `backend/src/routes/manasimRoutes.ts`
  - `GET /api/manasim/scenarios` - 获取场景列表
  - `GET /api/manasim/scenarios/:id` - 获取场景详情
  - `POST /api/manasim/scenarios` - 创建场景
  - `PUT /api/manasim/scenarios/:id` - 更新场景
  - `DELETE /api/manasim/scenarios/:id` - 删除场景
  - `GET /api/manasim/conversations` - 获取对话列表
  - `POST /api/manasim/conversations` - 创建对话
  - `GET /api/manasim/conversations/:id` - 获取对话详情（含消息）
  - `POST /api/manasim/conversations/:id/messages` - 发送消息
  - `POST /api/manasim/conversations/:id/regenerate` - 重新生成
  - `DELETE /api/manasim/conversations/:id` - 删除对话
  - `GET /api/manasim/prompts` - 获取提示词列表
  - `PUT /api/manasim/prompts/:id` - 更新提示词

### 2.6 注册路由
- [ ] 更新 `backend/src/index.ts`，注册 manasim 路由

---

## 🎨 三、前端开发

### 3.1 类型定义
- [ ] 创建 `frontend/src/types/manasim.ts`
  - 与后端对应的类型定义

### 3.2 API 服务
- [ ] 创建 `frontend/src/services/manasimApi.ts`
  - 场景 API
  - 对话 API
  - 提示词 API

### 3.3 页面组件
- [ ] 创建 `frontend/src/pages/ManasimPage.tsx`
  - 场景选择
  - 对话列表
  - 创建对话弹窗

- [ ] 创建 `frontend/src/components/ManasimChatInterface.tsx`
  - 聊天界面
  - 消息显示
  - 认知状态面板（可折叠）
  - 调试信息面板（可折叠）

- [ ] 创建 `frontend/src/components/ManasimCognitiveStatePanel.tsx`
  - 显示信任度
  - 显示累积的关键信息
  - 显示当前触发的行为反应

### 3.4 导航更新
- [ ] 更新 `frontend/src/components/Layout.tsx`
  - 添加 ManaSim 菜单项

- [ ] 更新 `frontend/src/App.tsx`
  - 添加 `/manasim` 路由

---

## ✍️ 四、提示词设计

### 4.1 信息提取器 (info_extractor)

**职责**：从对话中提取需要记录的事实信息

**输入变量**：
- `{{dialog_history}}` - 对话历史
- `{{history_info}}` - 已累积的关键信息

**输出格式**：
```json
{
  "new_info": ["新提取的信息1", "新提取的信息2"],
  "reasoning": "提取理由"
}
```

### 4.2 行为驱动器 (behavior_driver)

**职责**：判定学员最新发言体现了哪个关键行为、什么水平

**输入变量**：
- `{{dialog_history}}` - 对话历史
- `{{learner_last_message}}` - 学员最新发言
- `{{key_behaviours}}` - 正向关键行为列表 (JSON)
- `{{negative_behaviours}}` - 负向关键行为列表 (JSON)

**输出格式**：
```json
{
  "triggered": true,
  "kb_id": "PKB1",
  "level": "优秀",
  "reaction": "感到被理解，开始说出真实想法。示例：[表情稍缓] '……对，我就是担心这个。'",
  "reasoning": "判定理由"
}
```

### 4.3 信任度追踪器 (trust_tracker)

**职责**：根据对话更新信任度

**输入变量**：
- `{{dialog_history}}` - 对话历史
- `{{current_trust_level}}` - 当前信任度 (1-5)
- `{{current_trust_summary}}` - 当前信任度摘要

**输出格式**：
```json
{
  "trust_level": 3,
  "trust_summary": "领导使用了释义确认，员工感到被理解，信任度略有提升",
  "reasoning": "更新理由"
}
```

### 4.4 Manager（下属角色）

**职责**：根据认知状态和触发的反应模式生成回复

**输入变量**：
- `{{name}}` - 姓名
- `{{age}}` - 年龄
- `{{position}}` - 职位
- `{{bio}}` - 角色系统说明
- `{{leader_role}}` - 对领导的描述
- `{{verbal_language_styles}}` - 语言风格
- `{{non_verbal_language_styles}}` - 非语言风格
- `{{dialog_history}}` - 对话历史
- `{{cognitive_state}}` - 当前认知状态 (JSON)
- `{{triggered_reaction}}` - 触发的反应模式（如果有）

**输出格式**：
```json
{
  "strategy": "回复策略说明",
  "content": "回复内容",
  "emotional_state_update": "更新后的情绪状态"
}
```

---

## 📋 五、开发顺序

### Phase 1: 基础架构 ✅
1. [x] 后端类型定义
2. [x] 数据库迁移脚本
3. [x] 场景服务（CRUD）✅ 9 测试通过
4. [x] 提示词服务（CRUD）✅ 11 测试通过

### Phase 2: 核心服务 ✅
5. [x] Facilitator 服务（三个子任务）✅ 14 测试通过
6. [x] Manager 服务 ✅ 8 测试通过
7. [x] 对话服务（流程编排）✅ 7 测试通过

### Phase 3: API 层 ✅
8. [x] 控制器
9. [x] 路由
10. [x] 注册到主应用

### Phase 4: 前端实现 ✅
11. [x] 类型定义
12. [x] API 服务
13. [x] ManaSim 页面
14. [x] 聊天界面组件
15. [x] 导航更新

### Phase 5: 提示词编写 ✅
16. [x] 信息提取器提示词
17. [x] 行为驱动器提示词
18. [x] 信任度追踪器提示词
19. [x] Manager 提示词

### Phase 6: 测试与优化 ⬜
20. [ ] 创建测试场景数据
21. [ ] 端到端测试
22. [ ] 调试与优化

---

## ✅ 开发完成状态

**后端测试统计：50 个测试全部通过**
- manasimScenarioService: 9 测试
- manasimPromptService: 11 测试
- manasimFacilitatorService: 14 测试
- manasimManagerService: 8 测试
- manasimConversationService: 8 测试（含 regenerateLastReply）

**TypeScript 编译：✅ 通过**
- 后端编译通过
- 前端编译通过

---

## 📝 备注

- KB（关键行为）数据存储在 `manasim_partners.key_behaviours` 和 `negative_behaviours` 字段中
- 变量管理：在现有 variables 表中新增 `manasim` 分类
- 参考现有 Multi-Agent 架构，但 Facilitator 拆分为三个专门的 LLM





























