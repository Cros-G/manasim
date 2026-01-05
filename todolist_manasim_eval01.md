# ManaSim 评估设计 - 第一部分：能力框架

## 需求概述

在 ManaSim 管理中增加「能力框架」Tab，用于定义管理能力体系。每个场景可以关联一个能力标签。

### 数据结构

```
能力（Capability）
├── id, name, description, sort_order
└── 子能力（SubCapability）[]
    ├── id, name, definition, sort_order
    └── 等级标准（LevelCriteria）[5]
        ├── level: 1-5（1最低，5最高）
        └── criteria: 该等级的标准描述
```

### 业务规则

- 能力和子能力支持拖拽排序
- 子能力必须有定义 + 5个等级标准，否则不能保存
- 场景可以贴一个能力标签（单选），也可以不贴
- 删除被场景引用的能力时，提示确认

---

## 开发计划

### Phase 1: 后端 - 数据库设计 ⬜

- [ ] **1.1** 创建能力表 `manasim_capabilities`
  ```sql
  CREATE TABLE manasim_capabilities (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    description TEXT,
    sort_order INTEGER DEFAULT 0,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );
  ```

- [ ] **1.2** 创建子能力表 `manasim_sub_capabilities`
  ```sql
  CREATE TABLE manasim_sub_capabilities (
    id TEXT PRIMARY KEY,
    capability_id TEXT NOT NULL,
    name TEXT NOT NULL,
    definition TEXT NOT NULL,
    level_1_criteria TEXT NOT NULL,
    level_2_criteria TEXT NOT NULL,
    level_3_criteria TEXT NOT NULL,
    level_4_criteria TEXT NOT NULL,
    level_5_criteria TEXT NOT NULL,
    sort_order INTEGER DEFAULT 0,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (capability_id) REFERENCES manasim_capabilities(id) ON DELETE CASCADE
  );
  ```

- [ ] **1.3** 场景表增加能力字段
  ```sql
  ALTER TABLE manasim_scenarios ADD COLUMN capability_id TEXT;
  ```

- [ ] **1.4** 创建数据库迁移文件 `052_capability_framework.sql`

### Phase 2: 后端 - 类型定义 ⬜

- [ ] **2.1** 在 `types/manasim.ts` 中添加类型
  - `ManasimCapability`
  - `ManasimSubCapability`
  - `CapabilityWithSubs`（能力+子能力聚合类型）

### Phase 3: 后端 - 服务层 ⬜

- [ ] **3.1** 创建 `manasimCapabilityService.ts`
  - `getAllCapabilities()` - 获取所有能力（含子能力）
  - `getCapabilityById(id)` - 获取单个能力详情
  - `createCapability(data)` - 创建能力
  - `updateCapability(id, data)` - 更新能力
  - `deleteCapability(id)` - 删除能力（检查引用）
  - `reorderCapabilities(ids)` - 能力排序
  
- [ ] **3.2** 子能力相关方法
  - `createSubCapability(capabilityId, data)` - 创建子能力
  - `updateSubCapability(id, data)` - 更新子能力
  - `deleteSubCapability(id)` - 删除子能力
  - `reorderSubCapabilities(capabilityId, ids)` - 子能力排序

- [ ] **3.3** 场景能力关联
  - 修改 `manasimScenarioService` 支持 `capability_id` 字段

### Phase 4: 后端 - API 路由 ⬜

- [ ] **4.1** 创建 `manasimCapabilityRoutes.ts`
  ```
  GET    /api/manasim/capabilities           - 获取所有能力
  GET    /api/manasim/capabilities/:id       - 获取单个能力
  POST   /api/manasim/capabilities           - 创建能力
  PUT    /api/manasim/capabilities/:id       - 更新能力
  DELETE /api/manasim/capabilities/:id       - 删除能力
  PUT    /api/manasim/capabilities/reorder   - 能力排序
  
  POST   /api/manasim/capabilities/:id/subs           - 创建子能力
  PUT    /api/manasim/sub-capabilities/:id            - 更新子能力
  DELETE /api/manasim/sub-capabilities/:id            - 删除子能力
  PUT    /api/manasim/capabilities/:id/subs/reorder   - 子能力排序
  ```

- [ ] **4.2** 创建 `manasimCapabilityController.ts`

- [ ] **4.3** 注册路由到主路由

### Phase 5: 前端 - API 层 ⬜

- [ ] **5.1** 在 `manasimApi.ts` 中添加能力相关 API 调用
  - `capabilityApi.getAll()`
  - `capabilityApi.getById(id)`
  - `capabilityApi.create(data)`
  - `capabilityApi.update(id, data)`
  - `capabilityApi.delete(id)`
  - `capabilityApi.reorder(ids)`
  - `capabilityApi.createSub(capabilityId, data)`
  - `capabilityApi.updateSub(id, data)`
  - `capabilityApi.deleteSub(id)`
  - `capabilityApi.reorderSubs(capabilityId, ids)`

- [ ] **5.2** 在 `types/manasim.ts` 中添加前端类型定义

### Phase 6: 前端 - 能力框架 Tab ⬜

- [ ] **6.1** 在 `ManasimAdminPage.tsx` 中新增「能力框架」Tab

- [ ] **6.2** 创建 `CapabilityFramework` 组件
  - 能力列表展示（支持展开/折叠子能力）
  - 新增能力按钮
  - 能力拖拽排序（使用 `@dnd-kit/core` 或 `react-beautiful-dnd`）

- [ ] **6.3** 创建 `CapabilityEditModal` 组件
  - 能力名称、描述编辑
  - 子能力列表管理
  - 子能力拖拽排序

- [ ] **6.4** 创建 `SubCapabilityForm` 组件
  - 子能力名称、定义
  - 5个等级标准输入（1-5）
  - 保存前校验（定义 + 5个等级必填）

- [ ] **6.5** 删除确认
  - 删除能力时检查是否被场景引用
  - 显示确认弹窗，列出引用的场景

### Phase 7: 前端 - 场景能力标签 ⬜

- [ ] **7.1** 修改场景详情/编辑界面
  - 添加「关联能力」下拉选择器（单选）
  - 下拉选项来自能力框架

- [ ] **7.2** 场景列表展示能力标签（可选，作为优化）

### Phase 8: 测试与优化 ⬜

- [ ] **8.1** 后端 API 测试
- [ ] **8.2** 前端功能测试
- [ ] **8.3** 拖拽排序体验优化
- [ ] **8.4** 数据校验完善

---

## 技术选型

| 功能 | 方案 |
|------|------|
| 拖拽排序 | `@dnd-kit/core` + `@dnd-kit/sortable`（推荐）或 `react-beautiful-dnd` |
| 表单校验 | Ant Design Form + 自定义 validator |
| 数据库迁移 | SQLite + 迁移脚本 |

---

## 预计工作量

| 阶段 | 预计时间 |
|------|----------|
| Phase 1-2: 数据库 + 类型 | 30 分钟 |
| Phase 3-4: 后端服务 + API | 1.5 小时 |
| Phase 5: 前端 API | 30 分钟 |
| Phase 6: 能力框架 Tab | 2-3 小时 |
| Phase 7: 场景关联 | 30 分钟 |
| Phase 8: 测试优化 | 1 小时 |
| **总计** | **约 6-7 小时** |

---

## 注意事项

1. 拖拽排序库需要 `npm install`，记得更新依赖
2. 数据库迁移需要同步给朋友（更新 `run_migrations.sh`）
3. 子能力的5个等级是固定的（1-5），不是动态的
4. 能力框架是全局的，不是按场景隔离的

