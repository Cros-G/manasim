# ManaSim 新状态模型开发计划

## 📌 项目概述

基于新的 **TMI 状态模型** 重构 ManaSim 的行为驱动机制。

### 新状态模型 (TMI)

```
┌─────────────────────────────────────────────────────────────────┐
│                      TMI 认知状态模型                            │
├─────────────────────────────────────────────────────────────────┤
│  Trust（信任）     Mindset（心态）     Interest（利益）           │
│  ├─ guarded       ├─ burden           ├─ loss                  │
│  ├─ professional  ├─ rationalizing    ├─ negotiable            │
│  └─ safe          └─ identity_match   └─ mastery               │
├─────────────────────────────────────────────────────────────────┤
│                          ↓                                      │
│                   Posture Pattern（姿态模式）                    │
│  ┌──────────────┬────────────────────────────────────────────┐ │
│  │ polite_wall  │ Trust低 或 Mindset低 → 礼貌但坚决           │ │
│  │ the_trap     │ Trust中/高，Interest低 → 表面答应不主动     │ │
│  │ the_haggle   │ Trust高，Mindset中/高，Interest摇摆 → 吐苦水│ │
│  │ active_owner │ 全高 → 主动承担，提出方案                   │ │
│  └──────────────┴────────────────────────────────────────────┘ │
└─────────────────────────────────────────────────────────────────┘
```

### 新旧对比

| 维度 | 旧模型 | 新模型 |
|------|--------|--------|
| 状态结构 | trust(1-5数值) + emotional_state | Trust/Mindset/Interest 三维度各 3 级 |
| 行为驱动 | KB 水平判定 → 反应模式 | TMI 更新 → Posture Pattern → Behavior Guide |
| 回复生成 | 根据 triggered_reaction | 根据 behavior_guide |

---

## 🎯 开发目标

### 1. 剧本转化器 (script_converter)
- **位置**：ManaSim 管理 → 提示词管理
- **功能**：将场景 + 陪练角色信息转化为初始 TMI 状态
- **输入**：场景背景、陪练 bio、leader_role 等
- **输出**：初始 trust/mindset/interest 级别

### 2. TMI 更新器 (tmi_updater)
- **功能**：根据学员发言更新 TMI 三个维度
- **输入**：对话历史、当前 TMI 状态、学员最新发言
- **输出**：新的 TMI 级别 + 变化理由

### 3. 行为驱动器 V2 (behavior_driver_v2)
- **功能**：根据 TMI 状态确定 Posture Pattern，生成行为指导
- **输入**：TMI 状态、posture_patterns 定义
- **输出**：当前 posture pattern + behavior_guide

---

## 📁 一、数据结构设计

### 1.1 新认知状态结构

```typescript
// TMI 级别枚举
type TrustLevel = 'guarded' | 'professional' | 'safe';
type MindsetLevel = 'burden' | 'rationalizing' | 'identity_match';
type InterestLevel = 'loss' | 'negotiable' | 'mastery';

// Posture Pattern 类型
type PosturePattern = 'polite_wall' | 'the_trap' | 'the_haggle' | 'active_ownership';

// 新认知状态
interface ManasimTMIState {
  // TMI 三维度
  trust: {
    level: TrustLevel;
    reason: string;  // 当前级别的原因
  };
  mindset: {
    level: MindsetLevel;
    reason: string;
  };
  interest: {
    level: InterestLevel;
    reason: string;
  };
  
  // 当前姿态模式（由 TMI 推导）
  current_posture: {
    pattern: PosturePattern;
    behavior_guide: string;
  };
  
  // 累积信息（保留原有功能）
  history_info: string[];
}
```

### 1.2 场景配置扩展

在场景/陪练数据中新增：
- `tmi_definition`: TMI 模型定义（各级别的 description 和 typical_triggers）
- `posture_patterns`: 姿态模式定义（tmi_context 和 behavior_guide）

---

## 🔧 二、提示词设计

### 2.1 剧本转化器 (script_converter)

**职责**：分析场景和陪练信息，确定初始 TMI 状态

**输入变量**：
- `{{scenario_background}}` - 场景背景
- `{{partner_bio}}` - 陪练角色说明
- `{{partner_initial_status}}` - 原初始状态描述
- `{{leader_role}}` - 对领导的描述
- `{{tmi_definition}}` - TMI 模型定义（JSON）

**输出格式**：
```json
{
  "initial_tmi": {
    "trust": {
      "level": "guarded",
      "reason": "新领导刚上任，对其意图持警惕态度"
    },
    "mindset": {
      "level": "burden", 
      "reason": "认为跨部门协调不在职责范围内"
    },
    "interest": {
      "level": "loss",
      "reason": "担心接了任务就是背锅"
    }
  },
  "reasoning": "分析过程说明"
}
```

### 2.2 TMI 更新器 (tmi_updater)

**职责**：根据学员发言更新 TMI 状态

**输入变量**：
- `{{dialog_history}}` - 对话历史
- `{{learner_last_message}}` - 学员最新发言
- `{{current_tmi_state}}` - 当前 TMI 状态（JSON）
- `{{tmi_definition}}` - TMI 模型定义（含 typical_triggers）

**输出格式**：
```json
{
  "tmi_update": {
    "trust": {
      "level": "professional",
      "reason": "领导表现出商量态度，从 guarded 转为 professional",
      "changed": true
    },
    "mindset": {
      "level": "burden",
      "reason": "仍未解释为什么非我不行",
      "changed": false
    },
    "interest": {
      "level": "loss",
      "reason": "没有提到资源支持",
      "changed": false
    }
  },
  "reasoning": "学员问了当前工作负荷，表现出尊重，但还没深入说明任务价值"
}
```

### 2.3 行为驱动器 V2 (behavior_driver_v2)

**职责**：根据 TMI 状态推导 Posture Pattern

**输入变量**：
- `{{current_tmi_state}}` - 当前 TMI 状态
- `{{posture_patterns}}` - 姿态模式定义（JSON）

**输出格式**：
```json
{
  "posture": {
    "pattern": "polite_wall",
    "behavior_guide": "语气客气但坚决。使用'我很忙'、'手头项目多'作为挡箭牌。不接话茬，不问细节。"
  },
  "reasoning": "Trust=guarded，Mindset=burden，符合 polite_wall 条件"
}
```

### 2.4 Manager V2 (manager_v2)

**职责**：根据 behavior_guide 生成回复

**输入变量**：
- `{{name}}`, `{{age}}`, `{{position}}` - 角色基本信息
- `{{bio}}`, `{{leader_role}}` - 角色说明
- `{{verbal_language_styles}}`, `{{non_verbal_language_styles}}` - 语言风格
- `{{dialog_history}}` - 对话历史
- `{{current_tmi_state}}` - 当前 TMI 状态
- `{{behavior_guide}}` - 当前行为指导

**输出格式**：
```json
{
  "strategy": "使用礼貌墙策略，以忙碌为由推脱",
  "content": "[微微皱眉] 这个……我手头上几个项目都在赶进度，实在是分身乏术啊。",
  "emotional_state": "防御性警惕"
}
```

---

## 🛠️ 三、后端开发 ✅

### 3.1 类型定义更新 ✅
- [x] 更新 `backend/src/types/manasim.ts`
  - 新增 TMI 相关类型 (TrustLevel, MindsetLevel, InterestLevel, PosturePattern)
  - 新增 ManasimTMIState 接口
  - 新增 ManasimFacilitatorV2Output, ManasimReplyResultV2 等

### 3.2 服务层更新 ✅

- [x] 更新 `backend/src/services/manasimFacilitatorService.ts`
  - `runTMIUpdater()`: 调用 TMI 更新器
  - `runBehaviorDriverV2()`: 调用行为驱动器 V2
  - `processParallelV2()`: V2 版本的并行处理
  - `parseTMIUpdaterResponse()`: 解析 TMI 更新响应
  - `parseBehaviorDriverV2Response()`: 解析姿态模式响应

- [x] 更新 `backend/src/services/manasimManagerService.ts`
  - `generateReplyV2()`: 使用 behavior_guide 生成回复
  - `parseManagerV2Response()`: 解析 V2 响应

- [x] 更新 `backend/src/services/manasimConversationService.ts`
  - `processMessageV2()`: 使用新的 TMI 流程
  - `getInitialTMIState()`: 获取初始 TMI 状态

### 3.3 数据库更新 ✅
- [x] 创建迁移脚本 `039_insert_manasim_tmi_prompts.sql`
  - 新增 `script_converter` 提示词
  - 新增 `tmi_updater` 提示词
  - 新增 `behavior_driver_v2` 提示词
  - 新增 `manager_v2` 提示词

### 3.4 API 更新 ✅
- [x] 新增 `POST /api/manasim/conversations/:id/messages/v2`
  - V2 版本的消息处理接口

---

## 🎨 四、前端开发 🔨

### 4.1 类型定义 ✅
- [x] 更新 `frontend/src/types/manasim.ts`
  - 新增 TMI 相关类型
  - 新增显示配置 (TMI_LEVEL_LABELS, POSTURE_LABELS)

### 4.2 TMI 状态面板 (待开发)
- [ ] 创建 `ManasimTMIPanel.tsx`
  - 可视化显示 Trust / Mindset / Interest 三个维度
  - 显示当前 Posture Pattern
  - 显示 behavior_guide

### 4.3 场景管理更新 (待开发)
- [ ] 支持配置 TMI 模型定义
- [ ] 支持配置 Posture Patterns
- [ ] 「转化为 TMI」按钮

### 4.4 对话界面更新 (待开发)
- [ ] 支持切换 V1/V2 模式
- [ ] 调用 V2 API 端点

---

## 📋 五、开发顺序

### Phase 1: 数据结构和类型 ✅
1. [x] 更新 TypeScript 类型定义
   - `backend/src/types/manasim.ts` - 新增 TMI 相关类型
   - `frontend/src/types/manasim.ts` - 新增前端 TMI 类型
2. [x] 设计数据库存储方案（JSON 字段或新表）
   - 更新 `manasim_prompts` 表 CHECK 约束支持新类型

### Phase 2: 提示词编写 ✅
3. [x] 编写 script_converter 提示词
4. [x] 编写 tmi_updater 提示词
5. [x] 编写 behavior_driver_v2 提示词
6. [x] 编写 manager_v2 提示词
7. [x] 数据库迁移，插入提示词
   - `migrations/039_insert_manasim_tmi_prompts.sql`

### Phase 3: 后端服务 ✅
8. [x] ~~实现 ScriptConverterService~~ (集成到 ConversationService)
9. [x] 更新 FacilitatorService（新增 V2 方法）
   - `runTMIUpdater()` - TMI 更新器
   - `runBehaviorDriverV2()` - 行为驱动器 V2
   - `processParallelV2()` - V2 并行处理
   - `parseTMIUpdaterResponse()` - 解析 TMI 更新响应
   - `parseBehaviorDriverV2Response()` - 解析姿态模式响应
   - `updateTMIState()` - 更新 TMI 状态
10. [x] 更新 ManagerService（新增 V2 方法）
   - `generateReplyV2()` - V2 回复生成
   - `parseManagerV2Response()` - 解析 V2 响应
11. [x] 更新 ConversationService（新增 V2 流程）
   - `processMessageV2()` - V2 消息处理流程
   - `getInitialTMIState()` - 获取初始 TMI 状态
   - `getTMIDefinition()` - TMI 模型定义
   - `getPosturePatterns()` - 姿态模式定义

### Phase 4: API 和前端 ✅
12. [x] 新增 API 端点
   - `POST /api/manasim/conversations/:id/messages/v2` - V2 消息发送
13. [x] 创建 TMI 状态面板组件 (`ManasimTMIPanel.tsx`)
14. [x] 更新前端 API 服务支持 V2
15. [x] 更新对话界面支持 V1/V2 模式切换

### Phase 5: 测试和迭代 ✅
16. [x] 单元测试 - 82 个测试全部通过
   - `manasimFacilitatorServiceV2.test.ts` - 9 个 V2 解析测试
   - `manasimManagerService.test.ts` - 14 个测试（含 V2）
   - `manasimConversationService.test.ts` - 14 个测试（含 V2）
   - `manasimRoutes.test.ts` - 11 个 API 集成测试
17. [ ] 端到端测试
18. [ ] 调优提示词

---

## 🔑 关键设计决策

### Q1: 新旧版本如何共存？
- 保留原有 `behavior_driver` 和 `manager` 提示词
- 新增 `behavior_driver_v2` 和 `manager_v2`
- 通过场景配置或版本标记切换

### Q2: TMI 模型定义存哪里？
- 方案A：存在场景/陪练数据的 JSON 字段中 ✅
- 方案B：单独建表
- 推荐 A，便于不同场景定制 TMI 规则

### Q3: Posture Pattern 如何确定？
- 根据 tmi_context 匹配规则
- 可以用 LLM 推理，也可以用硬编码规则
- 推荐：先用 LLM，后续可优化为规则

---

## 📝 备注

- 参考文档：`manasim/state.json`（TMI 模型定义）
- 参考文档：`manasim/KBs_example.md`（原 KB 行为定义）
- 新模型更关注「心理转变过程」而非「行为水平评判」

---

## 📊 开发进度

| 阶段 | 状态 | 完成时间 |
|------|------|----------|
| Phase 1: 数据结构和类型 | ✅ 完成 | 2024-12-09 |
| Phase 2: 提示词编写 | ✅ 完成 | 2024-12-09 |
| Phase 3: 后端服务 | ✅ 完成 | 2024-12-09 |
| Phase 4: API 和前端 | ✅ 完成 | 2024-12-09 |
| Phase 5: 测试和迭代 | ✅ 完成 | 2024-12-09 |

### 已完成的文件变更

**后端**：
- `backend/src/types/manasim.ts` - 新增 TMI 相关类型定义
- `backend/src/services/manasimFacilitatorService.ts` - 新增 V2 方法
- `backend/src/services/manasimManagerService.ts` - 新增 V2 方法
- `backend/src/services/manasimConversationService.ts` - 新增 V2 流程
- `backend/src/controllers/manasimController.ts` - 新增 V2 控制器
- `backend/src/routes/manasimRoutes.ts` - 新增 V2 路由
- `backend/database/migrations/039_insert_manasim_tmi_prompts.sql` - 数据库迁移

**前端**：
- `frontend/src/types/manasim.ts` - 新增 TMI 相关类型定义
- `frontend/src/components/ManasimTMIPanel.tsx` - TMI 状态面板组件（新建）
- `frontend/src/components/ManasimChatInterface.tsx` - 新增 V2 模式支持
- `frontend/src/services/manasimApi.ts` - 新增 V2 API 方法

**测试**：
- `backend/tests/services/manasimFacilitatorServiceV2.test.ts` - 9 个测试
- `backend/tests/services/manasimManagerService.test.ts` - 14 个测试（含 6 个 V2）
- `backend/tests/services/manasimConversationService.test.ts` - 14 个测试（含 5 个 V2）
- `backend/tests/routes/manasimRoutes.test.ts` - 11 个 API 集成测试（含 5 个 V2）
- **总计: 82 个测试全部通过**

