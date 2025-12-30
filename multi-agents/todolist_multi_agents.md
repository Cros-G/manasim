# Multi-Agent 对话系统开发计划

> 创建时间：2024-12-09
> 状态：规划中

---

## 📋 项目概述

实现一个基于 Facilitator + Customer 双 Agent 架构的新对话系统，与现有 Single-Agent 系统并行运行。

### 核心架构
```
用户输入 → Facilitator(环节判定+状态更新) → Customer(回复策略+回复内容) → 输出给用户
```

### 关键决策
- ✅ 复用现有 `conversations` 和 `messages` 表
- ✅ 使用现有审计记录机制
- ✅ 行为准则作为后台可配置项
- ✅ 新建独立的对话页面
- ✅ 认知状态统一使用驼峰命名

---

## 🗂️ 一、数据库设计

### 1.1 新建表：`ma_behavior_principles`（行为准则配置）

| 字段 | 类型 | 说明 |
|------|------|------|
| id | TEXT | 主键 UUID |
| stage_type | TEXT | 环节类型（opening/probing/value_demonstration/objection_handling/closing/ending） |
| principles_content | TEXT | 行为准则内容（Markdown 格式） |
| is_active | INTEGER | 是否启用（0/1） |
| version | INTEGER | 版本号 |
| created_at | TEXT | 创建时间 |
| updated_at | TEXT | 更新时间 |

- [x] ✅ 类型定义：`backend/src/types/ma.ts`（2024-12-09）
- [x] ✅ 服务实现：`backend/src/services/maBehaviorPrinciplesService.ts`（2024-12-09）
- [x] ✅ 单元测试：11 个测试全部通过（2024-12-09）
- [x] ✅ 数据库表结构：`migrations/025_create_ma_tables.sql`（2024-12-09）
- [x] ✅ 初始化 6 种环节类型默认行为准则（2024-12-09）

### 1.2 新建表：`ma_prompts`（MA 提示词模板）

| 字段 | 类型 | 说明 |
|------|------|------|
| id | TEXT | 主键 UUID |
| name | TEXT | 提示词名称 |
| prompt_type | TEXT | 提示词类型（facilitator/customer） |
| template | TEXT | 提示词模板内容 |
| variables | TEXT | 变量列表（JSON 数组） |
| is_active | INTEGER | 是否启用 |
| version | INTEGER | 版本号 |
| created_at | TEXT | 创建时间 |
| updated_at | TEXT | 更新时间 |

- [x] ✅ 服务实现：`backend/src/services/maPromptService.ts`（2024-12-09）
- [x] ✅ 单元测试：13 个测试全部通过（2024-12-09）
- [x] ✅ 数据库表结构：已在 `migrations/025_create_ma_tables.sql` 创建（2024-12-09）
- [x] ✅ 初始化 Facilitator 提示词模板：`migrations/026_insert_ma_prompts.sql`（2024-12-09）
- [x] ✅ 初始化 Customer 提示词模板：`migrations/026_insert_ma_prompts.sql`（2024-12-09）

### 1.3 扩展现有表（可选）

- [ ] `conversations` 表添加 `conversation_mode` 字段（'single_agent' | 'multi_agent'）区分对话类型
- [ ] `messages` 表考虑是否需要存储 `agent_type`（'facilitator' | 'customer'）用于调试

---

## 🔧 二、后端服务开发

### 2.1 核心服务：`maConversationService.ts`

Multi-Agent 对话的主服务，协调 Facilitator 和 Customer。

- [x] ✅ `processMAReply()` - 处理 MA 回复（协调 Facilitator 和 Customer）（2024-12-09）
- [x] ✅ `formatDialogProcedure()` - 格式化对话流程（2024-12-09）
- [x] ✅ `formatDialogProcedureFromScene()` - 从场景格式化对话流程（2024-12-09）
- [x] ✅ 单元测试：6 个测试全部通过（2024-12-09）
- [ ] `createMAConversation()` - 创建 MA 模式对话（Phase 3 - API 路由中实现）
- [ ] `sendMessageWithMAReply()` - 完整的发送消息流程（Phase 3 - API 路由中实现）
- [ ] `regenerateLastMAMessage()` - 重新生成最后一条 MA 回复（可选）

### 2.2 Facilitator 服务：`maFacilitatorService.ts`

- [x] ✅ `buildFacilitatorPrompt()` - 构建 Facilitator 系统提示词（2024-12-09）
- [x] ✅ `parseFacilitatorResponse()` - 解析 Facilitator JSON 输出（2024-12-09）
- [x] ✅ `extractJsonFromResponse()` - 从 AI 响应中提取 JSON（2024-12-09）
- [x] ✅ 单元测试：12 个测试全部通过（2024-12-09）
- [ ] `callFacilitator()` - 调用 AI 获取 Facilitator 输出（在 maConversationService 中实现）

### 2.3 Customer 服务：`maCustomerService.ts`

- [x] ✅ `buildCustomerPrompt()` - 构建 Customer 系统提示词（2024-12-09）
- [x] ✅ `parseCustomerResponse()` - 解析 Customer 输出（2024-12-09）
- [x] ✅ `getBehaviorPrinciples()` - 获取指定环节的行为准则（2024-12-09）
- [x] ✅ 单元测试：11 个测试全部通过（2024-12-09）
- [ ] `callCustomer()` - 调用 AI 获取 Customer 输出（在 maConversationService 中实现）

### 2.4 行为准则服务：`maBehaviorPrinciplesService.ts`

- [ ] `getAllPrinciples()` - 获取所有行为准则
- [ ] `getPrincipleByStageType()` - 根据环节类型获取行为准则
- [ ] `updatePrinciple()` - 更新行为准则
- [ ] `getActivePrincipleByStageType()` - 获取激活的行为准则

### 2.5 MA 提示词服务：`maPromptService.ts`

- [ ] `getFacilitatorPromptTemplate()` - 获取 Facilitator 提示词模板
- [ ] `getCustomerPromptTemplate()` - 获取 Customer 提示词模板
- [ ] `updatePromptTemplate()` - 更新提示词模板
- [ ] `renderPrompt()` - 渲染提示词（变量替换）

### 2.6 对话流程格式化服务（扩展）

- [ ] `formatDialogProcedureForMA()` - 将 scene.stage_details 格式化为 MA 所需格式
  - 关联 keyMessages 到 value_demonstration 类型环节
  - 关联 objectionQA 到 objection_handling 类型环节

---

## 🌐 三、API 路由设计

### 3.1 MA 对话 API：`/api/ma/conversations`

- [x] ✅ `POST /api/ma/conversations` - 创建 MA 对话（2024-12-09）
- [x] ✅ `GET /api/ma/conversations/:id` - 获取 MA 对话详情（2024-12-09）
- [x] ✅ `POST /api/ma/conversations/:id/messages` - 发送消息（2024-12-09）
- [x] ✅ `GET /api/ma/conversations` - 获取所有 MA 对话列表（2024-12-09）
- [x] ✅ 路由测试：9 个测试全部通过（2024-12-09）

### 3.2 行为准则 API：`/api/ma/behavior-principles`

- [x] ✅ `GET /api/ma/behavior-principles` - 获取所有行为准则（2024-12-09）
- [x] ✅ `GET /api/ma/behavior-principles/stage/:stageType` - 获取指定环节类型的行为准则（2024-12-09）
- [x] ✅ `PUT /api/ma/behavior-principles/:id` - 更新行为准则（2024-12-09）
- [x] ✅ 路由测试：8 个测试全部通过（2024-12-09）

### 3.3 MA 提示词 API：`/api/ma/prompts`

- [x] ✅ `GET /api/ma/prompts` - 获取所有 MA 提示词模板（2024-12-09）
- [x] ✅ `GET /api/ma/prompts/type/:promptType` - 获取指定类型的提示词（2024-12-09）
- [x] ✅ `PUT /api/ma/prompts/:id` - 更新提示词模板（2024-12-09）
- [x] ✅ 路由测试：9 个测试全部通过（2024-12-09）
- [x] ✅ 路由注册到 `index.ts`（2024-12-09）

---

## 🖥️ 四、前端开发

### 4.1 类型定义和 API 服务

- [x] ✅ `src/types/ma.ts` - MA 前端类型定义（2024-12-09）
- [x] ✅ `src/services/maApi.ts` - MA API 服务（2024-12-09）
- [x] ✅ MA API 服务测试：11 个测试全部通过（2024-12-09）

### 4.2 新页面：Multi-Agent 对话页面

- [x] ✅ `MultiAgentPracticePage.tsx` - MA 练习页面（2024-12-09）
  - 场景选择
  - 创建 MA 对话
  - 历史对话列表
- [x] ✅ `MultiAgentChatInterface.tsx` - MA 聊天界面组件（2024-12-09）
  - 消息列表
  - 输入框
  - 发送消息（调用 MA API）
  - 显示环节信息和回复策略
- [x] ✅ 路由注册（App.tsx, Layout.tsx）（2024-12-09）
  - 时间到了功能
- [ ] `MAStateViewer.tsx` - MA 认知状态查看器
  - 显示当前环节信息
  - 显示认知状态（信任度、关注点、异议）
- [ ] `MADebugPanel.tsx`（可选）- 调试面板
  - 显示 Facilitator 原始输出
  - 显示 Customer 原始输出
  - 显示回复策略

### 4.2 新页面：行为准则管理

- [ ] `MABehaviorPrinciplesManagement.tsx` - 行为准则管理页面
  - 6 种环节类型的 Tab 切换
  - Markdown 编辑器
  - 保存/重置功能
  - 版本历史（可选）

### 4.3 新页面：MA 提示词管理

- [ ] `MAPromptsManagement.tsx` - MA 提示词管理页面
  - Facilitator 提示词编辑
  - Customer 提示词编辑
  - 变量预览
  - 保存/重置功能

### 4.4 路由配置

- [ ] 添加 `/ma-practice` 路由 → `MultiAgentPracticePage`
- [ ] 添加 `/admin/ma-behavior-principles` 路由 → `MABehaviorPrinciplesManagement`
- [ ] 添加 `/admin/ma-prompts` 路由 → `MAPromptsManagement`
- [ ] 更新导航菜单

### 4.5 API 服务层

- [ ] `frontend/src/services/maApi.ts` - MA 相关 API 调用
  - `maConversationApi` - 对话相关
  - `maBehaviorPrinciplesApi` - 行为准则相关
  - `maPromptsApi` - 提示词相关

---

## 🔍 五、数据流程详解

### 5.1 用户发送消息的完整流程

```
1. 用户在 MultiAgentChatInterface 输入消息并发送
   ↓
2. 前端调用 POST /api/ma/conversations/:id/messages
   ↓
3. maConversationService.sendMessageWithMAReply() 被触发
   ↓
4. 保存用户消息到 messages 表
   ↓
5. 获取当前认知状态
   ↓
6. 【Facilitator 阶段】
   - maFacilitatorService.buildFacilitatorPrompt()
   - maFacilitatorService.callFacilitator()
   - maFacilitatorService.parseFacilitatorResponse()
   - 输出：stage_info, mental_state_update
   - 记录审计日志
   ↓
7. 应用认知状态更新
   ↓
8. 【Customer 阶段】
   - 根据 stage_info.current_stage_type 获取行为准则
   - maCustomerService.buildCustomerPrompt()
   - maCustomerService.callCustomer()
   - maCustomerService.parseCustomerResponse()
   - 输出：strategy, content
   - 记录审计日志
   ↓
9. 保存 AI 消息到 messages 表（content）
   ↓
10. 保存更新后的认知状态
   ↓
11. 返回给前端：userMessage, aiMessage, 新的认知状态
   ↓
12. 前端更新 UI，显示 AI 回复（打字机效果）
```

### 5.2 Facilitator 输入/输出

**输入（系统提示词变量）**：
- `role_name`: 角色名称
- `detailed_background`: scene.roleInfo
- `goal`: scene.visitGoal  
- `time_set`: scene.time
- `dialog_procedure`: 格式化后的对话流程（含关键信息/异议关联）
- `ending_sign`: scene.ending_sign
- 当前认知状态 JSON

**输出（JSON）**：
```json
{
  "stage_info": {
    "current_stage_id": "value_demonstration_1",
    "current_stage_type": "value_demonstration",
    "why_current_stage": "..."
  },
  "mental_state_update": {
    "trust": { "score": 1, "progressSummary": "..." },
    "concernPoints": [...],
    "keyObjections": [...]
  }
}
```

### 5.3 Customer 输入/输出

**输入（系统提示词变量）**：
- `role_name`: 角色名称
- `detailed_background`: scene.roleInfo
- `time_set`: scene.time
- `stage_type`: 当前环节类型
- `behavior_principles`: 对应环节的行为准则
- 当前认知状态 JSON

**输出（文本）**：
```
- strategy：表达已收到信息，保持被动倾听
- content：嗯，这个数据确实挺有说服力的，我了解了。
```

---

## ✅ 六、实施顺序

### Phase 1：基础设施（预计 2 天）
- [ ] 1.1 创建数据库表
- [ ] 1.2 初始化默认数据（行为准则、提示词模板）
- [ ] 1.3 创建基础类型定义 `types/ma.ts`

### Phase 2：后端核心服务（预计 3 天）
- [ ] 2.1 实现 `maBehaviorPrinciplesService`
- [ ] 2.2 实现 `maPromptService`
- [ ] 2.3 实现 `maFacilitatorService`
- [ ] 2.4 实现 `maCustomerService`
- [ ] 2.5 实现 `maConversationService`
- [ ] 2.6 创建 API 路由

### Phase 3：前端对话页面（预计 2 天）
- [ ] 3.1 创建 `MultiAgentPracticePage`
- [ ] 3.2 创建 `MultiAgentChatInterface`
- [ ] 3.3 创建 `MAStateViewer`
- [ ] 3.4 集成 API 调用
- [ ] 3.5 添加路由配置

### Phase 4：后台管理页面（预计 1 天）
- [ ] 4.1 创建 `MABehaviorPrinciplesManagement`
- [ ] 4.2 创建 `MAPromptsManagement`
- [ ] 4.3 更新导航菜单

### Phase 5：测试与优化（预计 1 天）
- [ ] 5.1 端到端测试
- [ ] 5.2 边界情况处理
- [ ] 5.3 错误处理优化
- [ ] 5.4 性能优化（并行调用等）

---

## 📝 七、注意事项

### 7.1 兼容性
- 新系统与现有 Single-Agent 系统完全独立
- 复用现有的 `conversations` 和 `messages` 表，通过 `conversation_mode` 字段区分
- 复用现有的审计日志机制

### 7.2 可扩展性
- 行为准则可在后台随时修改
- 提示词模板可在后台随时修改
- 支持版本管理，便于回滚

### 7.3 调试友好
- 审计日志记录 Facilitator 和 Customer 的完整输入输出
- 前端可选显示调试面板
- 错误信息清晰明确

---

## 📊 八、进度跟踪

| 阶段 | 状态 | 开始时间 | 完成时间 | 备注 |
|------|------|----------|----------|------|
| Phase 1 | ✅ 完成 | 2024-12-09 | 2024-12-09 | 24 个测试通过 |
| Phase 2 | ✅ 完成 | 2024-12-09 | 2024-12-09 | 53 个测试通过（核心服务） |
| Phase 3 | ✅ 完成 | 2024-12-09 | 2024-12-09 | 79 个测试通过（API 路由） |
| Phase 4 | ✅ 完成 | 2024-12-09 | 2024-12-09 | 90 个测试通过（前端 + 后端） |
| Phase 5 | ⏳ 待开始 | - | - | 集成测试 & 优化 |
| Phase 3 | ⏳ 待开始 | - | - | - |
| Phase 4 | ⏳ 待开始 | - | - | - |
| Phase 5 | ⏳ 待开始 | - | - | - |

---

## 🔗 相关文档

- PRD 文档：`/multi-agents/prd_ma.md`
- 现有对话服务：`/backend/src/services/conversationService.ts`
- 现有心理状态管理：`/backend/src/services/psychologicalStateManager.ts`
- 变量说明：`/流程概述变量说明.md`

