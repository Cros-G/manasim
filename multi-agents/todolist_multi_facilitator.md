# Multi-Facilitator 并行模式开发计划

## 背景

当前 Single-Facilitator 模式下，Facilitator 需要一次性输出：环节信息 + 信任度 + 认知状态更新，导致延迟较高（约 3-5 秒）。

**优化思路**：将 Facilitator 拆分为三个独立子任务并行调用，理论耗时降至 max(三者) ≈ 1-2 秒。

---

## 架构设计

```
Single-Facilitator 模式（现有）:
┌─────────────────────────────────────────────┐
│  Facilitator AI (一次调用，串行)              │
│  输出: 环节信息 + 信任度 + 认知状态更新         │
└─────────────────────────────────────────────┘

Multi-Facilitator 模式（新增）:
┌─────────────────┐  ┌─────────────────┐  ┌─────────────────┐
│ Trust Evaluator │  │ Stage Evaluator │  │ State Updater   │
│ (信任度判定)     │  │ (环节信息判定)   │  │ (认知状态更新)   │
└────────┬────────┘  └────────┬────────┘  └────────┬────────┘
         │                    │                    │
         └────────── Promise.all 并行 ─────────────┘
                              │
                              ▼
                      合并结果 → Customer AI
```

---

## 三个子任务定义

| 子任务 | prompt_type | 输入 | 输出 |
|--------|-------------|------|------|
| Trust Evaluator | `facilitator_trust` | 对话历史 + 当前信任度 | `{ trust: { score, progressSummary } }` |
| Stage Evaluator | `facilitator_stage` | 对话历史 + 场景流程 | `{ current_stage_id, current_stage_type, why_current_stage }` |
| State Updater | `facilitator_state` | 对话历史 + 当前认知状态 | `{ concernPoints: [...], keyObjections: [...], commitment?: {...} }` |

---

## 开发任务清单

### Phase 1: 数据库 & 提示词

- [x] **1.1** 新增三种 `prompt_type` 到 `ma_prompts` 表
  - `facilitator_trust`
  - `facilitator_stage`
  - `facilitator_state`

- [x] **1.2** 编写迁移脚本 `031_add_multi_facilitator_prompts.sql`
  - 插入三个子 Facilitator 的初始提示词
  - 从现有 `facilitator` 提示词拆分内容

- [x] **1.3** 更新 `MAPromptType` 类型定义
  - 新增三种类型

### Phase 2: 后端服务

- [x] **2.1** 创建 `maMultiFacilitatorService.ts`
  - `evaluateTrust()`: 信任度判定
  - `evaluateStage()`: 环节信息判定
  - `updateState()`: 认知状态更新
  - `processParallel()`: 并行调用三个子任务，合并结果

- [x] **2.2** 修改 `maConversationService.ts`
  - `processFacilitatorStage()` 支持 `facilitatorMode` 参数
  - `mode === 'single'`: 走现有逻辑
  - `mode === 'multi'`: 调用 `maMultiFacilitatorService.processParallel()`

- [x] **2.3** 修改 `maConversationRoutes.ts`
  - 流式接口接收 `facilitatorMode` 参数（`single` | `multi`）
  - 传递给 `processFacilitatorStage()`

- [x] **2.4** 审计日志
  - Multi 模式下记录三次独立的 AI 调用
  - 标注调用类型（如 `facilitator_trust`、`facilitator_stage`、`facilitator_state`）

### Phase 3: 提示词内容

- [x] **3.1** 拆分 Trust Evaluator 提示词
  - 仅保留信任度判定相关指令
  - 输出格式: `{ "trust": { "score": number, "progressSummary": string } }`

- [x] **3.2** 拆分 Stage Evaluator 提示词
  - 仅保留环节判定相关指令
  - 输出格式: `{ "current_stage_id": string, "current_stage_type": string, "why_current_stage": string }`

- [x] **3.3** 拆分 State Updater 提示词
  - 仅保留认知状态更新相关指令
  - 输出格式: `{ "concernPoints": [...], "keyObjections": [...] }`

### Phase 4: 前端 UI

- [x] **4.1** 添加模式切换开关
  - 位置：发送消息输入框附近
  - 样式：Switch 组件，标签 "Multi-F" 或 "并行模式"
  - 默认值：`single`（保守起见）

- [x] **4.2** 修改 `MultiAgentChatInterface.tsx`
  - 新增 `facilitatorMode` state
  - 发送消息时传递 `facilitatorMode` 参数

- [x] **4.3** 修改 `maApi.ts`
  - `sendMessageStream()` 支持 `facilitatorMode` 参数

- [x] **4.4** 耗时显示优化
  - Multi 模式下显示三个子任务各自耗时
  - 如：`F-Trust: 800ms | F-Stage: 1200ms | F-State: 900ms | Total: 1200ms`

### Phase 5: 测试 & 优化

- [x] **5.1** 功能测试
  - Single 模式正常工作（回归）
  - Multi 模式三个子任务并行执行
  - 合并结果正确性

- [x] **5.2** 性能对比
  - 记录 Single vs Multi 模式的实际耗时差异
  - 评估 token 消耗变化

- [x] **5.3** 错误处理
  - 某个子任务失败时的降级策略
  - 超时处理

---

## 关键实现细节

### 1. 并行调用合并逻辑

```typescript
async processParallel(context: FacilitatorContext): Promise<FacilitatorResult> {
  const startTime = Date.now();
  
  // 并行调用三个子任务
  const [trustResult, stageResult, stateResult] = await Promise.all([
    this.evaluateTrust(context),
    this.evaluateStage(context),
    this.updateState(context)
  ]);
  
  // 合并结果
  return {
    current_stage_id: stageResult.current_stage_id,
    current_stage_type: stageResult.current_stage_type,
    why_current_stage: stageResult.why_current_stage,
    mentalStateUpdate: {
      trust: trustResult.trust,
      concernPoints: stateResult.concernPoints,
      keyObjections: stateResult.keyObjections,
      commitment: stateResult.commitment
    },
    timing: {
      trustMs: trustResult.durationMs,
      stageMs: stageResult.durationMs,
      stateMs: stateResult.durationMs,
      totalMs: Date.now() - startTime
    }
  };
}
```

### 2. 前端模式切换

```tsx
<Space>
  <span style={{ fontSize: 12, color: '#666' }}>Facilitator 模式:</span>
  <Switch
    checkedChildren="Multi"
    unCheckedChildren="Single"
    checked={facilitatorMode === 'multi'}
    onChange={(checked) => setFacilitatorMode(checked ? 'multi' : 'single')}
  />
</Space>
```

---

## 风险点

1. **Token 消耗增加**：三个子提示词可能有重复的上下文，总 token 可能略增
2. **网络开销**：三个并行请求 vs 一个请求的网络开销
3. **合并冲突**：理论上三个子任务独立，不应有冲突，但需验证

---

## 时间估算

| Phase | 预估时间 |
|-------|---------|
| Phase 1: 数据库 & 提示词 | 30min |
| Phase 2: 后端服务 | 1.5h |
| Phase 3: 提示词内容 | 1h |
| Phase 4: 前端 UI | 45min |
| Phase 5: 测试 & 优化 | 1h |
| **总计** | **约 5 小时** |

---

## 文件变更清单

### 新增文件
- `backend/database/migrations/031_add_multi_facilitator_prompts.sql`
- `backend/src/services/maMultiFacilitatorService.ts`

### 修改文件
- `backend/src/types/ma.ts` - 新增类型定义
- `backend/src/services/maConversationService.ts` - 支持模式切换
- `backend/src/routes/maConversationRoutes.ts` - 接收模式参数
- `backend/src/services/maPromptService.ts` - 支持新 prompt_type
- `frontend/src/components/MultiAgentChatInterface.tsx` - 模式切换 UI
- `frontend/src/services/maApi.ts` - 传递模式参数
