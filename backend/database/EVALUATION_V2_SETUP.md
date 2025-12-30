# 评估系统 V2 - 数据库初始化指南

## 📋 概述

本文档说明如何初始化评估系统V2的提示词和评估标准。

---

## 🚀 快速开始

### 1️⃣ 插入三套评估提示词

这三套提示词用于AI评估：
- **信息传递评估**：评估关键信息的传递质量
- **异议处理评估**：评估异议处理的效果
- **其他环节评估**：评估开场、探询、收尾等环节

**执行命令**：

```bash
# 方法1：直接执行SQL文件
sqlite3 database.db < backend/database/insert_evaluation_prompts.sql

# 方法2：使用Backend API（推荐）
# 在后台管理页面的"提示词管理"中手动创建
```

**或者手动复制SQL内容到数据库工具中执行**

---

### 2️⃣ 创建完整的评估标准

这会创建一套标准的医药销售拜访评估标准，包含5个环节和15个评分要点。

**执行命令**：

```bash
# 方法1：直接执行SQL文件
sqlite3 database.db < backend/database/insert_complete_evaluation_standard.sql

# 方法2：使用Frontend界面（推荐）
# 在后台管理页面的"评估标准管理"中手动创建
```

---

## 📊 创建的评估标准详情

### 标准信息
- **ID**：`eval_std_medical_sales_v2`
- **名称**：医药销售评估标准V2
- **状态**：激活

### 环节结构

```
医药销售评估标准V2
├─ 开场环节 (15%)
│  ├─ 礼貌问候 (30%)
│  ├─ 建立融洽关系 (40%)
│  └─ 明确拜访目的 (30%)
│
├─ 探询环节 (20%)
│  ├─ 提出开放式问题 (35%)
│  ├─ 认真倾听 (30%)
│  └─ 深入了解需求 (35%)
│
├─ 产品信息传递 (30%) [特殊类型：info_delivery]
│  ├─ 准确性 (40%)
│  ├─ 完整性 (35%)
│  └─ 清晰度 (25%)
│
├─ 异议处理 (25%) [特殊类型：objection_handling]
│  ├─ 共情倾听 (25%)
│  ├─ 针对性回应 (30%)
│  ├─ 证据支撑 (25%)
│  └─ 化解效果 (20%)
│
└─ 收尾环节 (10%)
   ├─ 总结要点 (40%)
   ├─ 明确下一步 (35%)
   └─ 礼貌告别 (25%)
```

### 权重验证
- ✅ 环节权重总和：100%
- ✅ 开场要点权重总和：100%
- ✅ 探询要点权重总和：100%
- ✅ 信息传递要点权重总和：100%
- ✅ 异议处理要点权重总和：100%
- ✅ 收尾要点权重总和：100%

---

## 🎯 提示词详情

### 1. 信息传递评估提示词

**ID**：`prompt_eval_info_delivery_v2`  
**用途**：评估销售代表传递关键信息的质量

**变量**：
- `conversation_history`：对话历史
- `key_messages`：待传递的关键信息列表
- `scoring_points`：评分要点列表

**输出**：JSON格式，包含每条信息的评估详情

### 2. 异议处理评估提示词

**ID**：`prompt_eval_objection_handling_v2`  
**用途**：评估销售代表处理客户异议的能力

**变量**：
- `conversation_history`：对话历史
- `objections`：客户异议列表
- `scoring_points`：评分要点列表

**输出**：JSON格式，包含每个异议的处理评估

### 3. 其他环节评估提示词

**ID**：`prompt_eval_general_sections_v2`  
**用途**：评估开场、探询、收尾等其他环节

**变量**：
- `conversation_history`：对话历史
- `sections_with_points`：环节和要点列表

**输出**：JSON格式，包含各环节的评估结果

---

## 🔧 自定义修改

### 修改权重

如果需要调整权重，编辑SQL文件中的`section_weight`和`point_weight`值：

```sql
-- 修改环节权重
UPDATE evaluation_sections 
SET section_weight = 0.25  -- 改为25%
WHERE id = 'section_opening_v2';

-- 修改要点权重
UPDATE evaluation_scoring_points 
SET point_weight = 0.50  -- 改为50%
WHERE id = 'point_opening_1';
```

**注意**：修改后确保同一标准下的环节权重总和为1.0，同一环节下的要点权重总和为1.0。

### 添加新要点

```sql
INSERT INTO evaluation_scoring_points (
  id, 
  section_id, 
  point_name, 
  point_description, 
  point_weight, 
  order_index, 
  created_at
)
VALUES (
  'point_opening_4',  -- 新要点ID
  'section_opening_v2',  -- 所属环节
  '要点名称',
  '详细的评分描述',
  0.20,  -- 权重
  4,  -- 排序
  CURRENT_TIMESTAMP
);
```

---

## ✅ 验证安装

### 1. 检查提示词

```sql
SELECT id, category, name 
FROM prompts 
WHERE category = 'evaluation' 
AND id LIKE '%_v2';
```

应该返回3条记录。

### 2. 检查评估标准

```sql
SELECT id, name, is_active 
FROM evaluation_standards 
WHERE id = 'eval_std_medical_sales_v2';
```

应该返回1条记录，且`is_active = 1`。

### 3. 检查环节

```sql
SELECT section_name, section_type, section_weight 
FROM evaluation_sections 
WHERE standard_id = 'eval_std_medical_sales_v2' 
ORDER BY order_index;
```

应该返回5条记录。

### 4. 检查要点

```sql
SELECT 
  es.section_name,
  COUNT(esp.id) AS 要点数量,
  SUM(esp.point_weight) AS 权重总和
FROM evaluation_sections es
LEFT JOIN evaluation_scoring_points esp ON es.id = esp.section_id
WHERE es.standard_id = 'eval_std_medical_sales_v2'
GROUP BY es.id, es.section_name;
```

应该显示每个环节的要点数量和权重总和（应为1.0）。

---

## 📞 需要帮助？

如果遇到问题，请检查：
1. 数据库文件路径是否正确
2. SQL语法是否有错误
3. 权重总和是否为100%
4. ID是否有重复

---

**祝您使用愉快！** 🎉







