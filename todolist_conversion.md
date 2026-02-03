# 智能创建功能增强 - 开发计划

## 📋 需求概要

**目标**：增强智能创建功能，支持自动生成 TMI 数值式定义和关联子能力

| 维度 | 当前 | 目标 |
|------|------|------|
| 场景基础信息 | ✅ 已支持 | 保持 |
| 陪练角色信息 | ✅ 已支持 | 保持 |
| TMI 数值式 | ✅ 已实现 | 🆕 新增 |
| 子能力关联 | ✅ 已实现 | 🆕 新增 |

**子能力现状**：共 21 个子能力，分 5 大类（倾听、提问、表达、共情、推动行动）

---

## 🔧 阶段 1：后端 - 提示词与生成逻辑

### 1.1 更新场景生成提示词
- [x] **迁移脚本**：创建 `122_update_scenario_generator_prompt.sql` ✅
  - 扩展 `scenario_generator` 提示词
  - 新增 `numeric_tmi_definition` 输出结构
  - 新增 `sub_capabilities` 输出结构（从列表中选 5 个 + 分配权重）

**输出 JSON 结构扩展**：
```json
{
  "scenario": { ... },
  "partner": { ... },
  "numeric_tmi_definition": {
    "trust": {
      "definition": "该场景下信任的具体含义",
      "initial_score": 3,
      "increase_direction": "表现出理解和支持时加分",
      "decrease_direction": "忽视感受或强硬要求时减分",
      "score_5_criteria": "完全信任领导的判断和动机",
      "score_1_criteria": "认为领导不可信/有私心"
    },
    "mindset": { ... },
    "interest": { ... }
  },
  "sub_capabilities": [
    { "id": "sub-que-2", "name": "思考引导型提问", "weight": 25 },
    { "id": "sub-emp-2", "name": "对对方的情绪给予理解性回应", "weight": 20 },
    { "id": "sub-lis-2", "name": "识别对方未直接说出的诉求", "weight": 20 },
    { "id": "sub-exp-4", "name": "提供不同的思考角度", "weight": 20 },
    { "id": "sub-act-1", "name": "与对方明确行动计划", "weight": 15 }
  ]
}
```

### 1.2 修改生成服务
- [x] **文件**：`backend/src/services/manasimScenarioService.ts` ✅
- [x] 修改 `generateScenarioFromText()` 方法：✅
  - 调用前：获取所有子能力列表 `{id, name}`
  - 渲染提示词时：将子能力列表作为变量传入
- [x] 修改 `parseScenarioGeneratorResponse()` 方法：✅
  - 解析 `numeric_tmi_definition`，补充缺失字段的默认值
  - 解析 `sub_capabilities`，校验权重和 = 100（否则归一化）
  - 校验子能力数量 = 5（否则警告）
- [x] 返回值增加 `numeric_tmi_definition` 和 `sub_capabilities` ✅

### 1.3 修改创建场景 API
- [x] **文件**：`backend/src/services/manasimScenarioService.ts` ✅
- [x] 修改 `createScenario()` 方法：✅
  - 接收 `sub_capabilities`，创建后批量插入关联表
  - 自动设置 `tmi_mode = 'numeric'` 如果有 `numeric_tmi_definition`
- [x] **文件**：`backend/src/controllers/manasimController.ts` ✅
  - 修改 `createScenario` 控制器接收 `sub_capabilities` 参数

---

## 🎨 阶段 2：前端 - 表单与 UI

### 2.1 更新 API 类型
- [x] **文件**：`frontend/src/services/manasimApi.ts` ✅
- [x] 更新 `generate` 返回类型：✅
  - 增加 `numeric_tmi_definition`
  - 增加 `sub_capabilities`
- [x] 更新 `create` 请求类型：✅
  - 增加 `sub_capabilities` 参数

### 2.2 更新场景编辑弹窗
- [x] **文件**：`frontend/src/pages/ManasimAdminPage.tsx` ✅
- [x] 新增状态变量：✅
  - `generatedNumericTmi`
  - `generatedSubCapabilities`
- [x] 在场景编辑弹窗中新增 **高级配置预览区域**：✅
  - 使用 Collapse 折叠面板
  - 显示 AI 生成的 TMI 数值式配置（三个维度）
  - 显示 AI 生成的子能力关联（Tag 列表 + 权重）

### 2.3 智能创建流程适配
- [x] **文件**：`frontend/src/pages/ManasimAdminPage.tsx` ✅
- [x] 修改 `handleAiGenerate()` 方法：✅
  - 接收新增的 `numeric_tmi_definition` 和 `sub_capabilities`
  - 保存到状态变量
  - 根据生成结果给出详细提示

### 2.4 保存逻辑适配
- [x] **文件**：`frontend/src/pages/ManasimAdminPage.tsx` ✅
- [x] 修改 `handleSaveScenarioWithPartner()` 方法：✅
  - 如果有生成的 TMI 数值式，加入场景数据
  - 如果有生成的子能力关联，转换格式后传给创建 API
  - 清理状态

---

## 🔗 阶段 3：数据库迁移

### 3.1 迁移脚本
- [x] 创建 `122_update_scenario_generator_prompt.sql` ✅
- [x] 更新 `run_migrations.sh` ✅

---

## ✅ 测试验证

### 编译检查
- [x] 后端 TypeScript 编译通过 ✅
- [x] 前端 TypeScript 编译通过 ✅

### 待手动测试
- [ ] 用例 1：正常生成 - 输入场景描述，验证生成的 TMI 数值式结构完整
- [ ] 用例 2：权重归一化 - 验证系统自动归一化权重和
- [ ] 用例 3：保存成功 - 验证场景 + 陪练角色 + TMI 配置 + 子能力关联一并保存
- [ ] 用例 4：数据回显 - 验证已有场景的 TMI 和子能力关联正确显示

---

## 📊 子能力完整列表（供提示词使用）

| ID | 名称 | 类别 |
|----|------|------|
| sub-lis-1 | 准确复述对方表达的内容 | 倾听 |
| sub-lis-2 | 识别对方未直接说出的诉求 | 倾听 |
| sub-lis-3 | 不打断，给对方留出思考空间 | 倾听 |
| sub-lis-4 | 小结已讨论的要点 | 倾听 |
| sub-que-1 | 信息获取型提问 | 提问 |
| sub-que-2 | 思考引导型提问 | 提问 |
| sub-que-3 | 理解确认型提问 | 提问 |
| sub-exp-1 | 用词准确、表达简洁 | 表达 |
| sub-exp-2 | 逻辑清晰地组织信息 | 表达 |
| sub-exp-3 | 根据对方调整表达方式 | 表达 |
| sub-exp-4 | 提供不同的思考角度 | 表达 |
| sub-exp-5 | 保持表达的前后一致 | 表达 |
| sub-emp-1 | 对对方分享的内容表达兴趣 | 共情 |
| sub-emp-2 | 对对方的情绪给予理解性回应 | 共情 |
| sub-emp-3 | 避免引发防御的表达 | 共情 |
| sub-act-1 | 与对方明确行动计划 | 推动行动 |
| sub-act-2 | 预估行动中可能的障碍 | 推动行动 |
| sub-act-3 | 提供行动所需的支持 | 推动行动 |
| sub-act-4 | 让对方看到行动的意义 | 推动行动 |
| sub-act-5 | 获取对方的明确承诺 | 推动行动 |
| sub-act-6 | 与对方约定跟进方式 | 推动行动 |

---

## 📝 修改文件清单

| 文件 | 修改内容 |
|------|----------|
| `backend/database/migrations/122_update_scenario_generator_prompt.sql` | 🆕 新增提示词迁移 |
| `backend/database/run_migrations.sh` | 添加 122 迁移执行 |
| `backend/src/services/manasimScenarioService.ts` | 修改生成和解析逻辑 |
| `backend/src/controllers/manasimController.ts` | 修改创建 API 参数 |
| `frontend/src/services/manasimApi.ts` | 更新 API 类型定义 |
| `frontend/src/pages/ManasimAdminPage.tsx` | 添加状态、修改生成/保存逻辑、添加预览区域 |
