# ManaSim 能力框架重构 - 开发计划

## 📋 需求概要

**核心改动**：去掉「能力标签」层级，子能力变为独立实体，场景直接关联 5 个子能力。

| 维度 | 旧结构 | 新结构 |
|------|--------|--------|
| 层级 | 能力标签 → 子能力 | 只有子能力 |
| 场景关联 | 关联 1 个能力标签 | 关联 5 个子能力 + 各自权重 |
| 权重 | 能力标签内子能力权重和=100 | 场景关联的 5 个子能力权重和=100 |
| 约束 | 无 | 必须关联 5 个子能力 |

**决策**：
- 旧能力标签数据：保留在数据库，但不再使用
- 迁移策略：现有场景自动关联其能力标签下的子能力，人工补全

---

## 🗂️ 阶段 1：数据库

### 1.1 创建关联表
- [ ] **迁移 070**：创建 `manasim_scenario_sub_capabilities` 表
  ```sql
  CREATE TABLE manasim_scenario_sub_capabilities (
    id TEXT PRIMARY KEY,
    scenario_id TEXT NOT NULL,
    sub_capability_id TEXT NOT NULL,
    weight INTEGER DEFAULT 20,  -- 权重，5个子能力和=100
    sort_order INTEGER DEFAULT 0,
    created_at TEXT,
    updated_at TEXT,
    FOREIGN KEY (scenario_id) REFERENCES manasim_scenarios(id),
    FOREIGN KEY (sub_capability_id) REFERENCES manasim_sub_capabilities(id),
    UNIQUE(scenario_id, sub_capability_id)
  );
  ```

### 1.2 数据迁移
- [ ] **迁移 071**：现有场景关联迁移
  - 遍历所有 `manasim_scenarios`，根据 `capability_id` 查找子能力
  - 将子能力插入关联表，权重平均分配（100 / 子能力数）
  - 不删除 `capability_id` 列（保留但废弃）

### 1.3 更新迁移脚本
- [ ] 更新 `run_migrations.sh`，添加 070、071 迁移

---

## 🔧 阶段 2：后端类型

### 2.1 类型定义更新 (`types/manasim.ts`)
- [ ] 新增 `ScenarioSubCapabilityLink` 类型
  ```typescript
  interface ScenarioSubCapabilityLink {
    id: string;
    scenario_id: string;
    sub_capability_id: string;
    weight: number;  // 1-100
    sort_order: number;
  }
  ```
- [ ] 新增 `ScenarioSubCapability` 类型（含子能力详情 + 权重）
  ```typescript
  interface ScenarioSubCapability extends ManasimSubCapability {
    weight: number;  // 该场景下的权重
  }
  ```
- [ ] 更新 `ManasimScenario`：新增 `linked_sub_capabilities?: ScenarioSubCapability[]`
- [ ] 更新 `ManasimEvaluation`：移除 `capability_id`、`capability_name`，改用 `sub_capabilities_snapshot`

### 2.2 数据库行类型
- [ ] 新增 `ScenarioSubCapabilityLinkRow`

---

## 🚀 阶段 3：后端服务

### 3.1 子能力管理 (`manasimCapabilityService.ts`)
- [ ] 新增 `getAllSubCapabilities()` - 获取所有子能力（扁平列表）
- [ ] 保留现有能力标签 CRUD（标记为 @deprecated）
- [ ] 子能力 CRUD 支持独立操作（不依赖 capability_id）

### 3.2 场景服务 (`manasimScenarioService.ts`)
- [ ] 新增 `linkSubCapabilities(scenarioId, links: {subCapabilityId, weight}[])` 
- [ ] 新增 `getScenarioSubCapabilities(scenarioId)` - 获取场景关联的子能力
- [ ] 更新 `getScenarioById()` - 返回时包含 `linked_sub_capabilities`
- [ ] 更新 `updateScenario()` - 支持更新子能力关联
- [ ] 新增校验：权重和必须 = 100

### 3.3 评估服务 (`manasimEvaluationService.ts`)
- [ ] 重构：从场景关联获取子能力，而非能力标签
- [ ] 更新 `createEvaluation()`：使用场景关联的子能力
- [ ] 更新提示词变量：`sub_capabilities_list`、`sub_capabilities_with_criteria`

---

## 🌐 阶段 4：后端 API

### 4.1 子能力 API (`manasimRoutes.ts`)
- [ ] `GET /capabilities/sub-capabilities` - 获取所有子能力（扁平）
- [ ] `POST /capabilities/sub-capabilities` - 创建子能力（不需要 capability_id）
- [ ] `PUT /capabilities/sub-capabilities/:id` - 更新子能力
- [ ] `DELETE /capabilities/sub-capabilities/:id` - 删除子能力

### 4.2 场景子能力关联 API
- [ ] `GET /scenarios/:id/sub-capabilities` - 获取场景关联的子能力
- [ ] `PUT /scenarios/:id/sub-capabilities` - 更新场景子能力关联
  - 请求体：`{ links: [{ sub_capability_id, weight }] }`
  - 校验：权重和 = 100（可选：数量 = 5）

### 4.3 控制器更新
- [ ] `manasimCapabilityController.ts` - 新增子能力扁平管理
- [ ] `manasimController.ts` - 场景子能力关联

---

## 💻 阶段 5：前端类型

### 5.1 类型定义 (`types/manasim.ts`)
- [ ] 同步后端类型：`ScenarioSubCapabilityLink`、`ScenarioSubCapability`
- [ ] 更新 `ManasimScenario` 类型

---

## 🎨 阶段 6：前端 - 能力框架管理

### 6.1 能力框架 Tab 重构 (`ManasimAdminPage.tsx`)
- [ ] 移除「能力标签」层级展示
- [ ] 改为扁平的「子能力列表」
- [ ] 子能力卡片：名称、定义、5级标准预览
- [ ] 子能力 CRUD 弹窗

### 6.2 新增子能力弹窗
- [ ] 表单：名称、定义、5级标准（level_1_criteria ~ level_5_criteria）
- [ ] 移除 capability_id 选择（不再需要）

---

## 🎨 阶段 7：前端 - 场景详情

### 7.1 关联子能力配置
- [ ] 移除「关联能力标签」下拉
- [ ] 新增「关联子能力」多选组件
  - 从全部子能力中选择
  - 最多/必须选 5 个
  - 每个子能力配置权重（1-100）
- [ ] 权重和校验：总和必须 = 100
- [ ] 保存前校验：未关联 5 个子能力时警告（允许保存但提示）

### 7.2 UI 设计
- [ ] 子能力选择器（穿梭框/多选下拉）
- [ ] 权重配置（数字输入/滑块）
- [ ] 实时显示权重总和
- [ ] 不满 5 个时显示警告

---

## 🎨 阶段 8：前端 - 评估结果

### 8.1 评估结果展示
- [ ] 雷达图：按场景关联的子能力显示（而非能力标签下所有子能力）
- [ ] 子能力得分列表：显示场景配置的 5 个子能力

### 8.2 历史评估兼容
- [ ] 旧评估数据（基于能力标签）仍能正常展示
- [ ] 新评估数据按新结构展示

---

## 🧪 阶段 9：测试

### 9.1 后端测试
- [ ] 子能力 CRUD 单元测试
- [ ] 场景-子能力关联测试
- [ ] 权重校验测试
- [ ] 评估服务测试

### 9.2 集成测试
- [ ] 数据迁移测试（本地模拟）
- [ ] 端到端：创建子能力 → 关联场景 → 发起评估 → 查看雷达图

---

## 📦 阶段 10：迁移与发布

### 10.1 迁移脚本完善
- [ ] 确保 070、071 迁移幂等
- [ ] 回滚脚本（如需）

### 10.2 发布清单
- [ ] 后端改动 commit & push
- [ ] 前端改动 commit & push
- [ ] 通知伙伴执行 `./run_migrations.sh`

---

## ⚠️ 风险与注意事项

1. **向后兼容**：旧评估数据（含 capability_id）需兼容展示
2. **数据迁移**：子能力数 ≠ 5 的场景，迁移后需人工补全
3. **权重计算**：迁移时平均分配权重，可能有小数/余数问题
4. **并发编辑**：场景子能力关联的并发更新需考虑

---

## 📊 预估工作量

| 阶段 | 预估时间 |
|------|----------|
| 数据库迁移 | 0.5h |
| 后端类型 | 0.5h |
| 后端服务 | 2h |
| 后端 API | 1h |
| 前端类型 | 0.5h |
| 前端-能力管理 | 2h |
| 前端-场景详情 | 2h |
| 前端-评估结果 | 1h |
| 测试 | 1h |
| **总计** | **~10h** |








