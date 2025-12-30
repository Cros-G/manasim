-- 018_add_process_overview_variables.sql
-- 添加场景流程概述相关变量到 variables 表

-- 变量1：对话流程概述
INSERT INTO variables (id, name, default_value, description, category, is_system)
VALUES (
  'var_dialog_procedure',
  'scene.dialog_procedure',
  '本次对话将按照开场、探询、信息传递、异议处理、缔结五个环节依次展开。',
  '对话流程概述：描述整体对话的流程和结构',
  'scene',
  1
);

-- 变量2：环节信息
INSERT INTO variables (id, name, default_value, description, category, is_system)
VALUES (
  'var_stage_details',
  'scene.stage_details',
  '## 对话环节信息

### 环节1：开场
- **编码**：opening_1
- **概括**：建立对话起点，明确拜访主题及其价值

### 环节2：探询
- **编码**：probing_1
- **概括**：通过有目的的提问，了解客户需求

### 环节3：信息传递
- **编码**：value_demonstration_1
- **概括**：传递产品关键信息，强调特征与利益转化

### 环节4：异议处理
- **编码**：objection_handling_1
- **概括**：识别并回应客户疑虑，化解反对意见

### 环节5：缔结
- **编码**：closing_1
- **概括**：寻求客户的具体行动承诺',
  '对话环节信息：各环节的名称、编码和概括说明',
  'scene',
  1
);

-- 变量3：结束标志
INSERT INTO variables (id, name, default_value, description, category, is_system)
VALUES (
  'var_ending_sign',
  'scene.ending_sign',
  '客户明确表达是否接受方案，或因时间等原因终止对话。',
  '结束标志：描述对话何时及如何结束',
  'scene',
  1
);









