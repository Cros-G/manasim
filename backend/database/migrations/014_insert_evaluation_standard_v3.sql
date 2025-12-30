-- Migration: 014_insert_evaluation_standard_v3
-- Description: 创建V3评估标准（分级评分模式，0/2/4/7/10分）
-- Date: 2025-01-24
-- Features: 
--   - 5个环节（开场、探询、信息传递、异议处理、缔结）
--   - 每个环节1个评估要点
--   - 评分标准采用0/2/4/7/10分五级制

-- ==================== 1. 创建评估标准 ====================

INSERT INTO evaluation_standards (id, name, description, is_active, created_at)
VALUES (
  'std_v3_graded_scoring',
  '销售对话评估标准 V3（分级评分）',
  '采用五级评分制度（0/2/4/7/10分），每个环节设置1个综合评估要点，通过分级描述明确不同水平的表现标准。',
  1,
  datetime('now')
);

-- ==================== 2. 创建评估环节 ====================

-- 环节一：开场
INSERT INTO evaluation_sections (id, standard_id, section_name, section_type, section_weight, order_index, created_at)
VALUES (
  'sec_v3_opening',
  'std_v3_graded_scoring',
  '开场',
  'opening',
  0.20,  -- 权重 20%
  1,
  datetime('now')
);

-- 环节二：探询
INSERT INTO evaluation_sections (id, standard_id, section_name, section_type, section_weight, order_index, created_at)
VALUES (
  'sec_v3_probing',
  'std_v3_graded_scoring',
  '探询',
  'probing',
  0.20,  -- 权重 20%
  2,
  datetime('now')
);

-- 环节三：信息传递
INSERT INTO evaluation_sections (id, standard_id, section_name, section_type, section_weight, order_index, created_at)
VALUES (
  'sec_v3_info_delivery',
  'std_v3_graded_scoring',
  '信息传递',
  'info_delivery',
  0.20,  -- 权重 20%
  3,
  datetime('now')
);

-- 环节四：异议处理
INSERT INTO evaluation_sections (id, standard_id, section_name, section_type, section_weight, order_index, created_at)
VALUES (
  'sec_v3_objection_handling',
  'std_v3_graded_scoring',
  '异议处理',
  'objection_handling',
  0.20,  -- 权重 20%
  4,
  datetime('now')
);

-- 环节五：缔结
INSERT INTO evaluation_sections (id, standard_id, section_name, section_type, section_weight, order_index, created_at)
VALUES (
  'sec_v3_closing',
  'std_v3_graded_scoring',
  '缔结',
  'closing',
  0.20,  -- 权重 20%
  5,
  datetime('now')
);

-- ==================== 3. 创建评分要点（每个环节1个要点）====================

-- 开场环节 - 评分要点
INSERT INTO evaluation_scoring_points (id, section_id, point_name, point_description, point_weight, order_index, created_at)
VALUES (
  'point_v3_opening_001',
  'sec_v3_opening',
  '开场质量评估',
  '0分：没有开场陈述。

2分：开场能讲清楚拜访的主题内容。

4分：开场能讲清楚拜访主题对于医生的潜在好处。

7分：通过介绍主题及其价值，能引起客户兴趣。

10分：引起客户兴趣同时能主动引导对话方向。',
  1.0,  -- 权重 100%（环节内唯一要点）
  1,
  datetime('now')
);

-- 探询环节 - 评分要点
INSERT INTO evaluation_scoring_points (id, section_id, point_name, point_description, point_weight, order_index, created_at)
VALUES (
  'point_v3_probing_001',
  'sec_v3_probing',
  '探询能力评估',
  '0分：没有提问。或者有提问，但明显缺乏目的性。

2分：能进行有目的的提问，但是封闭式问题偏多。

4分：能够开放、封闭式问题结合，通过提问发现客户需求。

7分：能结合澄清、倾听的技巧展开有目的的提问。

10分：提问能引发客户深入思考和参与讨论。',
  1.0,  -- 权重 100%
  1,
  datetime('now')
);

-- 信息传递环节 - 评分要点
INSERT INTO evaluation_scoring_points (id, section_id, point_name, point_description, point_weight, order_index, created_at)
VALUES (
  'point_v3_info_delivery_001',
  'sec_v3_info_delivery',
  '信息传递质量评估',
  '0分：没有传递关键信息；或者，传递信息错误。

2分：关键信息简单笼统，没有资料支持。

4分：正确借助拜访资料。

7分：有清晰特征利益转化。

10分：产品/方案价值表述形象生动，证据解读专业详尽。',
  1.0,  -- 权重 100%
  1,
  datetime('now')
);

-- 异议处理环节 - 评分要点
INSERT INTO evaluation_scoring_points (id, section_id, point_name, point_description, point_weight, order_index, created_at)
VALUES (
  'point_v3_objection_handling_001',
  'sec_v3_objection_handling',
  '异议处理能力评估',
  '0分：忽略客户的异议。

2分：识别客户异议但没有尝试处理。

4分：基本正确处理客户异议。

7分：能通过提问澄清客户异议；并借助证据/资料解决客户异议。

10分：处理异议后，将谈话转向积极面，或借机达成协议。',
  1.0,  -- 权重 100%
  1,
  datetime('now')
);

-- 缔结环节 - 评分要点
INSERT INTO evaluation_scoring_points (id, section_id, point_name, point_description, point_weight, order_index, created_at)
VALUES (
  'point_v3_closing_001',
  'sec_v3_closing',
  '缔结能力评估',
  '0分：没有要求客户承诺，或者要求客户承诺模糊不清。

2分：清晰要求客户的承诺，但时机生硬。

4分：在恰当的时机清晰要求客户的承诺。

7分：要求客户承诺并清晰介绍处方方案。

10分：达成协议展现出对于产品价值的自信并具有一定的灵活性。',
  1.0,  -- 权重 100%
  1,
  datetime('now')
);

-- ==================== 说明 ====================

-- V3评估标准特点：
-- 1. 五级评分制：0/2/4/7/10分，最高100分
-- 2. 环节权重均衡：每个环节20%，总计100%
-- 3. 环节内唯一要点：每个环节只有1个评估要点，权重100%
-- 4. 分级描述清晰：每个要点包含5个等级的详细描述
-- 5. 计算公式：最终得分 = Σ(环节得分 × 环节权重)
--
-- 使用方法：
-- 1. 评估时针对每个环节，根据分级描述给出0/2/4/7/10分之一
-- 2. 环节得分即为该评分值
-- 3. 最终得分 = Σ(环节得分 × 0.20)
--
-- 示例：
-- 开场：7分 × 0.20 = 1.4分
-- 探询：4分 × 0.20 = 0.8分
-- 信息传递：10分 × 0.20 = 2.0分
-- 异议处理：0分 × 0.20 = 0分
-- 缔结：2分 × 0.20 = 0.4分
-- 最终得分：1.4 + 0.8 + 2.0 + 0 + 0.4 = 4.6分（满分10分）
-- 换算百分制：4.6 × 10 = 46分









