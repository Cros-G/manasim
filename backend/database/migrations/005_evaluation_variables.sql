-- 评估变量增强：添加关键信息和异议的语义点变量
-- 版本：005
-- 日期：2025-11-02
-- 目的：为评估提示词提供关键信息及语义点、异议处理及语义点的格式化变量

-- 1. 添加关键信息及语义点变量
INSERT OR IGNORE INTO variables (
  id,
  name,
  default_value,
  description,
  category,
  is_system
) VALUES (
  'var_eval_key_messages',
  'evaluation.key_messages_with_semantic_points',
  '',
  '所有关键信息及其语义点（格式化为Markdown，包含ID、内容、语义点列表）',
  'evaluation',
  1
);

-- 2. 添加异议处理信息及语义点变量
INSERT OR IGNORE INTO variables (
  id,
  name,
  default_value,
  description,
  category,
  is_system
) VALUES (
  'var_eval_objections',
  'evaluation.objections_with_semantic_points',
  '',
  '所有异议处理信息及其语义点（格式化为Markdown，包含ID、问题、答案、语义点列表）',
  'evaluation',
  1
);

-- 说明：
-- 这两个变量是动态生成的，用于评估提示词中
-- 
-- evaluation.key_messages_with_semantic_points 示例输出：
-- ## 关键信息及语义点
--
-- ### 1. msg_zdXoGUWs
-- **内容：** 在以70%中国患者为主的SUSTAIN China研究中...
--
-- **语义点：**
-- - 70%中国患者
-- - SUSTAIN China研究
-- - 1.0mg剂量可将HbA1c强效降低1.8%
--
-- ### 2. msg_sbXXHAsU
-- ...
--
-- evaluation.objections_with_semantic_points 示例输出：
-- ## 异议处理信息及语义点
--
-- ### 1. obj_ls-6Oh6q
-- **异议问题：** 效果听起来不错，但这类注射药物的胃肠道反应是个大问题...
--
-- **建议回答：** 您对不良反应的关注非常重要...
--
-- **答案语义点：**
-- - 您对不良反应的关注非常重要
-- - 这些反应是可预期、可管理的
-- - 从0.25mg的起始剂量开始，持续4周，再增加至0.5mg治疗剂量
--
-- ### 2. obj_4p5BT5Pc
-- ...

