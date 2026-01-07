# ManaSim 数值式 TMI 模式开发计划

## 需求概述

新增一种**数值式 TMI 模式**，与现有的**语义标签式 TMI** 互斥使用：

| 对比项 | 语义标签式（现有） | 数值式（新增） |
|--------|------------------|---------------|
| 状态表示 | 多个语义标签（如"高度信任"） | 1-5 分数值 |
| 配置内容 | 状态定义、触发条件等 | 加分方向、减分方向、满分/1分标准 |
| Posture | 有 | 无 |
| 生成方式 | 支持 AI 生成 | 纯手动配置 |
| 变化幅度 | 状态跳转 | 固定 ±1 |

---

## 阶段一：数据结构与数据库

### 1.1 类型定义 (`backend/src/types/manasim.ts`)
- [x] 新增 `TMIMode` 类型：`'semantic' | 'numeric'` ✅
- [x] 新增 `NumericTMIDimension` 接口 ✅
- [x] 新增 `NumericTMIDefinition` 接口 ✅
- [x] 新增 `NumericTMIState` 接口 ✅
- [x] 新增 `NumericTMIUpdateOutput` 接口（LLM 输出） ✅
- [x] 扩展 `ManasimScenario`：添加 `tmi_mode` 和 `numeric_tmi_definition` 字段 ✅
- [x] 扩展 `ManasimPromptType`：添加 `tmi_behavior_driver_numeric` 和 `manager_numeric` ✅

### 1.2 数据库迁移
- [x] 创建迁移脚本 `059_scenario_tmi_mode.sql` ✅
  - 添加 `tmi_mode TEXT DEFAULT 'semantic'` 字段
  - 添加 `numeric_tmi_definition TEXT` 字段（存储 JSON）
- [x] 迁移执行成功，验证通过 ✅

### 1.3 前端类型定义 (`frontend/src/types/manasim.ts`)
- [x] 同步后端新增的类型定义 ✅

---

## 阶段二：后端服务层

### 2.1 场景服务 (`manasimScenarioService.ts`)
- [x] 更新 `mapRowToScenario`：解析 `tmi_mode` 和 `numeric_tmi_definition` ✅
- [x] 更新 `createScenario`：支持保存数值式 TMI 定义 ✅
- [x] 更新 `updateScenario`：支持更新数值式 TMI 定义 ✅
- [x] 更新 `exportAllScenarios`：导出包含 TMI 模式信息 ✅
- [ ] 更新 `importScenarios`：导入支持 TMI 模式（已有逻辑自动支持）

### 2.2 对话服务 (`manasimConversationService.ts`)
- [ ] 更新 `createConversation`：
  - 根据场景的 `tmi_mode` 初始化对应格式的 TMI 状态
  - 数值式：使用 `NumericTMIState`，分值来自场景定义的 `initial_score`
- [ ] 新增 `updateNumericTMIState` 方法：处理数值式 TMI 状态更新（±1 限制）

### 2.3 提示词服务 (`manasimPromptService.ts`)
- [ ] 更新提示词类型枚举，新增：
  - `tmi_behavior_driver_numeric`：数值式 TMI 状态更新与行为驱动
  - `manager_numeric`：数值式模式下的下属回复

### 2.4 Manager 服务 (`manasimManagerService.ts`)
- [ ] 新增 `generateReplyNumeric` 方法：使用数值式提示词生成回复
- [ ] 更新变量渲染逻辑：支持数值式 TMI 相关变量

### 2.5 Facilitator 服务 (`manasimFacilitatorService.ts`)
- [ ] 新增数值式 TMI 更新逻辑
- [ ] 更新变量渲染逻辑：支持数值式 TMI 相关变量

---

## 阶段三：API 与控制器

### 3.1 路由更新
- [ ] 确保场景 CRUD 接口支持新字段

### 3.2 对话流程更新 (`sendMessageV3`, `sendMessageV3Stream`)
- [ ] 检测场景的 `tmi_mode`
- [ ] 根据模式调用对应的提示词：
  - 语义式 → `tmi_behavior_driver` + `manager_v3`
  - 数值式 → `tmi_behavior_driver_numeric` + `manager_numeric`
- [ ] 根据模式解析对应格式的 TMI 输出

---

## 阶段四：提示词设计与种子数据

### 4.1 设计提示词模板
- [x] `tmi_behavior_driver_numeric`：✅
  - 输入：对话历史、当前 TMI 分值、各维度定义
  - 输出：T/M/I 各自的变化值（+1/0/-1）和变化理由
- [x] `manager_numeric`：✅
  - 输入：对话历史、当前 TMI 分值、角色设定
  - 输出：下属回复内容

### 4.2 种子数据
- [x] 创建迁移脚本 `060_numeric_tmi_prompts.sql` 插入新提示词 ✅
- [x] 更新 `manasim_prompts` 表的 `CHECK` 约束 ✅
- [x] 迁移执行成功，验证通过 ✅

---

## 阶段五：前端 - 场景管理

### 5.1 TMIP 模型编辑区（`ManasimAdminPage.tsx`）
- [x] 添加 TMI 模式切换器（语义式 / 数值式）✅
- [x] 数值式模式下的配置界面 ✅
  - 信任（Trust）配置卡片
  - 心态（Mindset）配置卡片
  - 兴趣（Interest）配置卡片
  - 每个卡片包含：初始分值、加分方向、减分方向、满分标准、1分标准
- [x] 保存逻辑更新 ✅
- [ ] 切换模式时的确认提示（可选优化）

### 5.2 变量参考（`ManasimAdminPage.tsx`）
- [x] 新增数值式 TMI 相关变量 ✅
  - trust_score, mindset_score, interest_score
  - 加减分方向、满分/1分标准
  - 状态描述变量

---

## 阶段六：前端 - 对话界面

### 6.1 TMI 显示组件
- [x] 创建 `ManasimNumericTMIPanel` 组件 ✅
  - 显示 T/M/I 各自的分数（1-5）
  - 进度条可视化
  - 状态描述

### 6.2 对话界面适配 (`ManasimChatInterface.tsx`)
- [x] 添加 `scenarioTmiMode` 和 `numericTmiState` 状态 ✅
- [x] 加载场景时检测 TMI 模式 ✅
- [x] 根据模式渲染不同的 TMI 显示组件 ✅
- [x] 初始化和恢复数值式 TMI 状态 ✅

### 6.3 对话逻辑适配（待完成）
- [ ] 后端根据场景 TMI 模式调用对应提示词
- [ ] 前端解析数值式 TMI 更新响应
- [ ] 更新本地数值式 TMI 状态

---

## 阶段七：测试与验证

### 7.1 后端测试
- [ ] 场景创建/编辑：数值式 TMI 定义正确保存
- [ ] 对话创建：根据场景模式正确初始化 TMI 状态
- [ ] 消息发送：调用正确的提示词
- [ ] TMI 更新：分值变化限制在 ±1，边界处理（1 不能再减，5 不能再加）

### 7.2 前端测试
- [ ] 场景管理：模式切换、配置保存
- [ ] 对话界面：TMI 显示正确
- [ ] 对话过程：TMI 状态实时更新

### 7.3 端到端测试
- [ ] 完整流程：创建数值式 TMI 场景 → 开始对话 → 发送消息 → 验证 TMI 变化

---

## 阶段八：收尾

- [ ] 代码审查
- [ ] 更新 `update.sh` 迁移脚本
- [ ] Git 提交并推送
- [ ] 通知朋友同步

---

## 开发顺序建议

```
阶段一 → 阶段二 → 阶段三 → 阶段四 → 阶段五 → 阶段六 → 阶段七 → 阶段八
```

预计涉及文件：
- `backend/src/types/manasim.ts`
- `backend/database/migrations/059_scenario_tmi_mode.sql`
- `backend/database/migrations/060_numeric_tmi_prompts.sql`
- `backend/src/services/manasimScenarioService.ts`
- `backend/src/services/manasimConversationService.ts`
- `backend/src/services/manasimManagerService.ts`
- `backend/src/services/manasimFacilitatorService.ts`
- `backend/src/controllers/manasimController.ts`
- `frontend/src/types/manasim.ts`
- `frontend/src/pages/ManasimAdminPage.tsx`
- `frontend/src/components/ManasimChatInterface.tsx`
- `frontend/src/services/manasimApi.ts`

