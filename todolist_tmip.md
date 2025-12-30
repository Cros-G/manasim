# TMIP 场景特化开发计划

## 目标
让对话引擎使用场景特定的 TMIP 模型驱动，而不是硬编码的通用模型。

---

## 一、后端改动

### 1.1 新建 TMIP 转提示词方法
**文件**: `backend/src/services/manasimConversationService.ts`

- [x] **1.1.1** 新建 `buildTMIDefinitionFromTMIP(tmipDefinition)` 方法 ✅
  - 输入：场景的 `tmip_definition` 对象
  - 输出：提示词需要的 TMI 定义字符串
  - 格式示例：
    ```
    ## Trust（信任维度）
    定义：对领导意图的判断
    - guarded：警惕防御——心门紧闭...
    - respect_seeking：寻求尊重——愿意听解释...
    - trusted：信任建立——感觉被看见...
    
    ## Mindset（认知维度）
    定义：...
    - overreach：视为越界...
    - necessary_step：必要之举...
    - strategic_move：战略机遇...
    
    ## Interest（利益维度）
    ...
    ```

- [x] **1.1.2** 新建 `buildPosturePatternsFromTMIP(tmipDefinition)` 方法 ✅
  - 输入：场景的 `tmip_definition` 对象
  - 输出：提示词需要的 Posture 定义字符串
  - 格式示例：
    ```
    ## Posture Patterns（姿态模式）
    
    ### boundary_holding
    触发条件：trust=guarded 或 mindset=overreach
    行为指导：用反问质疑合理性，皱眉沉默...
    
    ### skeptical_listening
    触发条件：trust=respect_seeking, interest=cost_only
    行为指导：简短回应，语气保留...
    ```

- [x] **1.1.3** 测试：验证生成的字符串格式正确 ✅
  - 10 个单元测试全部通过

### 1.2 修改对话流程，传入场景 TMIP
**文件**: `backend/src/services/manasimConversationService.ts`

- [x] **1.2.1** 修改 `streamMessageV3` ✅
  - 获取场景的 `tmip_definition`
  - 调用新方法构建 TMI/Posture 定义字符串
  - 传给 `manasimFacilitatorService.runTMIBehaviorDriverOnly()`
  - 如果场景无 TMIP，fallback 到 `getTMIDefinition()` 硬编码

- [x] **1.2.2** 修改 `processMessageV2` ✅
  - 同上逻辑

- [x] **1.2.3** 修改 `processMessageV3` ✅
  - 同上逻辑

- [x] **1.2.4** 测试：编译通过 + 单元测试通过 ✅

### 1.3 保留硬编码方法作为 Fallback
- [ ] **1.3.1** `getTMIDefinition()` 改名为 `getDefaultTMIDefinition()` （暂时跳过，保持兼容）
- [ ] **1.3.2** `getPosturePatterns()` 改名为 `getDefaultPosturePatterns()` （暂时跳过，保持兼容）
- [x] **1.3.3** Fallback 逻辑已实现：如果场景无 TMIP，使用硬编码定义 ✅

---

## 二、前端改动

### 2.1 加载场景 TMIP 定义
**文件**: `frontend/src/components/ManasimChatInterface.tsx`

- [x] **2.1.1** 新增状态 `scenarioTMIP` 存储场景的 TMIP 定义 ✅
  ```typescript
  const [scenarioTMIP, setScenarioTMIP] = useState<TMIPDefinition | null>(null);
  ```

- [x] **2.1.2** 在 `loadConversation` 时加载场景 TMIP ✅
  - API 已返回 `scenario.tmip_definition`，直接使用

- [x] **2.1.3** 测试：前端编译通过 ✅

### 2.2 使用 TMIP 初始化 TMI 状态
**文件**: `frontend/src/components/ManasimChatInterface.tsx`

- [x] **2.2.1** 新增 `getInitialTMIStateFromTMIP` 方法 ✅
  - 优先从 `tmipDefinition.initial_state` 读取
  - Fallback：无 TMIP 时用老的硬编码逻辑

- [x] **2.2.2** 修改调用方，传入 `scenarioTMIP` ✅

- [x] **2.2.3** 测试：前端编译通过 ✅

### 2.3 动态展示 TMI 状态（核心 UI 改动）
**文件**: `frontend/src/components/ManasimTMIPanel.tsx`

- [x] **2.3.1** 重构 TMI 状态展示组件 ✅
  - 新增 `tmipDefinition` prop
  - 从 TMIP 动态获取级别描述

- [x] **2.3.2** 展示每个维度 ✅
  - 动态获取维度 levels
  - 动态计算进度条百分比

- [x] **2.3.3** Fallback：无 TMIP 时显示老的通用展示 ✅

- [ ] **2.3.4** 测试：端到端手动测试 （需用户验证）

### 2.4 类型定义调整
**文件**: `frontend/src/types/manasim.ts`

- [ ] **2.4.1** `ManasimTMIState` 类型调整 （暂时跳过，使用 any 兼容）
  - 现状：`trust.level` 类型是 `'guarded' | 'professional' | 'safe'`
  - 目标：改为 `string`，支持动态值

---

## 三、测试计划

### 3.1 单元测试 ✅
- [x] `buildTMIDefinitionFromTMIP()` 输出格式正确
- [x] `buildPosturePatternsFromTMIP()` 输出格式正确
- [x] 场景无 TMIP 时 fallback 到硬编码

### 3.2 集成测试 ✅
- [x] 编译通过
- [x] 24 个单元测试全部通过

### 3.3 端到端测试
- [ ] Susan 场景：生成 TMIP → 保存 → 开始对话 → 验证状态展示 （需用户验证）
- [ ] 对话中 TMI 状态变化正确 （需用户验证）
- [ ] 前端展示与场景 TMIP 定义一致 （需用户验证）

---

## 四、执行顺序

```
阶段 1：后端基础（1.1）           ✅ 完成
    ↓
阶段 2：后端流程改造（1.2-1.3）   ✅ 完成
    ↓
阶段 3：后端测试验证             ✅ 完成
    ↓
阶段 4：前端加载和初始化（2.1-2.2） ✅ 完成
    ↓
阶段 5：前端 UI 改造（2.3-2.4）   ✅ 基本完成
    ↓
阶段 6：端到端测试               ⏳ 待用户验证
```

---

## 五、风险和注意事项

1. **向后兼容** ✅ 已处理
   - 老场景没有 `tmip_definition`，fallback 到硬编码
   - 前端处理 `scenarioTMIP` 为 null 的情况

2. **类型安全** ⚠️ 部分放宽
   - 使用 `as any` 兼容动态 level 值
   - 后续可优化类型定义

3. **提示词兼容** ✅ 已验证
   - 生成的 TMI 定义字符串格式与现有提示词兼容

4. **性能** ✅ 可接受
   - 每次对话都读取 TMIP 定义
   - 数据量小，暂不需要缓存

---

## 六、实际完成情况

| 阶段 | 任务 | 状态 | 实际改动 |
|------|------|------|---------|
| 1 | 后端新建转换方法 | ✅ 完成 | 新增 `buildTMIDefinitionFromTMIP` 和 `buildPosturePatternsFromTMIP` |
| 2 | 后端流程改造 | ✅ 完成 | 修改 `streamMessageV3`、`processMessageV2`、`processMessageV3` |
| 3 | 后端测试 | ✅ 完成 | 10 个新单元测试 + 24 个总测试通过 |
| 4 | 前端加载和初始化 | ✅ 完成 | 新增 `scenarioTMIP` 状态 + `getInitialTMIStateFromTMIP` |
| 5 | 前端 UI 改造 | ✅ 基本完成 | `ManasimTMIPanel` 支持动态展示 |
| 6 | 端到端测试 | ⏳ 待验证 | 需用户手动测试 |

---

**状态**：✅ 开发完成，待端到端测试验证
**完成时间**：2024-12-09
