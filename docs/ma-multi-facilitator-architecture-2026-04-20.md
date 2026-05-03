# Multi-Agent 经典模式架构解析（2026-04-20）

> 本文档记录对 Classic Multi-Facilitator 模式的深度梳理，基于代码现状（截至 2026-04-20）。

---

## 一、整体数据流

```
用户消息 → 保存 DB
        ↓
[5路并行 Promise.all]
  ├─ Trust Evaluator      → trust.score (1–5)
  ├─ Stage Evaluator      → current_stage_type + stage_id
  ├─ State Updater        → concernPoints[] + keyObjections[] 增量更新
  ├─ Info Extractor       → newItems[]（新知识点，极简主义）
  └─ Divergence Detector  → hasDivergence + degree
        ↓
 合并结果 → psychologicalStateManager.updatePsychologicalState()
         → appendExtractedInfo()
         → appendDivergenceLog()（代码拼接原话，不由 LLM 写入）
        ↓
[Customer Agent] → [emotion]回复内容
        ↓
保存消息 + 更新 conversations.psychological_state → 返回前端
```

核心入口：[maConversationService.ts](../backend/src/services/maConversationService.ts) `processMAReply()` / `processFacilitatorStage()`

并行执行：[maMultiFacilitatorService.ts](../backend/src/services/maMultiFacilitatorService.ts) `processParallel()`

---

## 二、5 个 Sub-Facilitator 详解（Classic ZH 激活版本）

### 1. 信任度判定（`facilitator_trust`）

**输入变量：** `detailedBackground`、`previousTrust`（JSON）、`5turns_dialog_history`

**评分规则：** 1–5 分，极端时可为负。只看最近一轮对话中的行为。
- 加分：专业回答、准确理解需求、提供有价值信息、态度诚恳
- 减分：答非所问、过度推销、不专业、态度傲慢、踩红线

**输出：**
```json
{ "trust": { "score": 4, "progressSummary": "回答专业，命中需求（≤20字）" } }
```

---

### 2. 环节判定（`facilitator_stage`）

**输入变量：** `roleName`、`detailedBackground`、`dialogProcedure`、`endingSign`、`5turns_dialog_history`、`concernStatus`、`objectionStatus`

**7个阶段类型及触发逻辑：**

| 阶段 | 触发条件 |
|---|---|
| `opening` | 只在对话最开始；对话中段出现开场特征不回退 |
| `probing` | 销售通过提问挖掘既有观念、信息和痛点 |
| `value_demonstration` | 有关注点 + 关注点未全部 concluded/stalled |
| `objection_handling` | 关注点全完成 **或** 客户明确提出异议（满足其一即触发） |
| `closing` | 销售提出缔结请求 |
| `ending` | 结束标志/违规/不信任/成功缔结/其他不想继续 |
| `other` | 预设的特殊环节实例 |

**输出：**
```json
{ "current_stage_id": "value_demonstration_1", "current_stage_type": "value_demonstration", "why_current_stage": "≤20字理由" }
```

---

### 3. 认知状态更新（`facilitator_state`）

**输入变量：** `5turns_dialog_history`、`previousMentalState`（完整 markdown 序列化）

**关注点状态机：**
```
dormant → activated → in-depth → concluded
                   ↘ stalled
```
- `concluded` 判定宽松：interestPoint 核心方向命中即可，不逐字覆盖
- **只以销售说的话为判据**，不得根据 interestPoint 自行补全
- 在 in-depth / concluded 之间犹豫时：**倾向 concluded**

**异议状态机：**
```
unvoiced → voiced → mitigated → resolved
                             ↘ reinforced
                  → tabled（客户主动放弃）
```
- `resolved` 判定宽松：涉及 solutionPath 方向 + 有实质内容即可
- `tabled`：客户主动选择搁置，与 resolved 的区别是「谁主动」
- 在 mitigated / resolved 之间犹豫时：**倾向 resolved**

**输出（只含需要变化的字段）：**
```json
{
  "concernPoints": [{ "id": "C01", "status": "in-depth", "progressSummary": "提到XX数据" }],
  "keyObjections": [{ "id": "OBJ01", "status": "voiced", "progressSummary": "已提出成本异议" }]
}
```
禁止：添加认知状态里不存在的新 concern/objection；输出 id 只能使用已有 id。

---

### 4. 信息提取（`facilitator_info_extractor`）

**输入变量：** `roleName`、`detailedBackground`、`recentOneTurnText`、`accumulatedExtractedInfo`（历史）

**设计哲学：极简主义记忆系统**
- 每轮最多 2 条，大多数轮次应为 0–1 条
- 值得记录：具体数据/事实/证据、明确承诺、态度立场变化
- 不记录：寒暄、铺垫、已有记忆语义重复的内容
- 严格去重：犹豫是否重复时，默认重复、不提取

**输出：**
```json
{ "newItems": [{ "category": "产品数据", "content": "降本15%已有案例（≤20字）", "source": "user" }] }
```
分类名优先复用历史已有分类，无法归类才创建新分类。

---

### 5. 发散检测（`facilitator_divergence`）

**输入变量：** `detailedBackground`、`previousMentalState`、`recentFiveTurnsText`、`accumulatedDivergenceLog`

**检测对象：AI 客户（assistant）的发言**，不检测销售。

**发散判定标准（满足其一即算发散）：**
1. 发言超出角色背景知识/人设
2. 对 interestPoint / solutionPath 字面内容有**任何延伸深化**（即使合理也算）

**程度：** `none` / `slight` / `moderate` / `severe`

**重要：** 发散记录由调用方代码拼接原话（`appendDivergenceLog`），LLM 只输出分析结论。

**输出：**
```json
{ "hasDivergence": true, "direction": "追问了C01兴趣点外的数据", "degree": "moderate", "reasoning": "≤20字" }
```

---

## 三、合并逻辑（Classic 版）

```typescript
// processParallel() 合并后
mentalStateUpdate.trust = trustResult.trust;
if (stateResult.concernPoints?.length > 0) mentalStateUpdate.concernPoints = stateResult.concernPoints;
if (stateResult.keyObjections?.length > 0) mentalStateUpdate.keyObjections = stateResult.keyObjections;
// stageInfo 来自 stageResult（独立字段，不进 mentalStateUpdate）
// infoExtractor.newItems → appendExtractedInfo()
// divergenceDetector → appendDivergenceLog()（仅 hasDivergence=true 时）
```

stage 信息写入心理状态的**两处**（代码注释标"关键修复"）：
- `updatedMentalState.currentStage`
- `updatedMentalState.stage.currentStage`

---

## 四、Customer Agent

**提示词：** [maCustomerService.ts](../backend/src/services/maCustomerService.ts) 渲染，模板在 DB `ma_prompts` 表（`prompt_type='customer'`）

**信息边界（最高优先级）：**
> 只讨论 interestPoint/solutionPath **字面列出**的内容。延伸、推导、追问细节一律禁止。
> 唯一允许的主动行为：行为准则要求提出异议时，提出认知状态中已有的异议。

**行为准则按阶段切换（`behaviorPrinciples` 变量）：**

| 阶段 | 角色定位 | 核心行为 |
|---|---|---|
| `opening` | 守门人 | 礼貌疏远，等建立信任后才放行 |
| `probing` | 情报持有者 | 问题太空泛则隐藏痛点，说行业套话 |
| `value_demonstration` | 被动接收者 | 只对命中 interestPoint 的信息有反应 |
| `objection_handling` | 质疑者 | 提出已有异议，不追问、不延伸 |
| `closing` | 决策者 | 根据整体表现决定接受/拒绝/条件接受 |
| `ending` | 对话终结者 | 自然结束，礼貌得体 |

**输出格式：** `[positive/neutral/negative]回复内容`（情绪标签 + 2–3 句话，禁用 markdown）

---

## 五、消息构造方式（Classic vs H 的差异）

Classic 模式下，5 个 sub-facilitator 均采用：
```
messages = [
  { role: 'system', content: systemPrompt },   // 含对话历史（嵌入模板变量）
  { role: 'user',   content: promptConfig.userMessage }  // 固定触发句，如"请输出信任度评估。"
]
```
H 模式下改为真实对话历史作为 messages 对（`buildMessages(context.dialogHistory, systemPrompt)`）。

`userMessage` 字段存在 DB 的 `ma_prompts.user_message` 列，migration 135 引入。

---

## 六、关键文件索引

| 文件 | 职责 |
|---|---|
| [maConversationService.ts](../backend/src/services/maConversationService.ts) | 核心编排器，`processMAReply()` / `processFacilitatorStage()` |
| [maMultiFacilitatorService.ts](../backend/src/services/maMultiFacilitatorService.ts) | 5 路并行 Facilitator（~830 行） |
| [maCustomerService.ts](../backend/src/services/maCustomerService.ts) | Customer Agent 提示词构建与输出解析 |
| [maFacilitatorService.ts](../backend/src/services/maFacilitatorService.ts) | Single-F 模式（较简单，备用） |
| [psychologicalStateManager.ts](../backend/src/services/psychologicalStateManager.ts) | 心理状态序列化/合并/累积（~1000 行） |
| [maPromptService.ts](../backend/src/services/maPromptService.ts) | 提示词模板 CRUD + `{{variable}}` 渲染 |
| [maConversationRoutes.ts](../backend/src/routes/maConversationRoutes.ts) | HTTP / SSE 接口 |
| [backend/src/types/ma.ts](../backend/src/types/ma.ts) | 全部类型定义（~713 行） |

提示词内容存储在 SQLite `ma_prompts` 表，按 `variant`+`language`+`is_active` 筛选激活版本。行为准则存储在 `ma_behavior_principles` 表，按阶段类型注入 Customer 提示词。
