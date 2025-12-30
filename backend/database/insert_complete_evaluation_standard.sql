-- 创建一套完整的医药销售拜访评估标准（新版V2）

-- 清理旧数据（如果存在）
DELETE FROM evaluation_scoring_points WHERE section_id IN (
  SELECT id FROM evaluation_sections WHERE standard_id = 'eval_std_medical_sales_v2'
);
DELETE FROM evaluation_sections WHERE standard_id = 'eval_std_medical_sales_v2';
DELETE FROM evaluation_standards WHERE id = 'eval_std_medical_sales_v2';

-- 1. 创建评估标准
INSERT INTO evaluation_standards (id, name, description, is_active, created_at, updated_at)
VALUES (
  'eval_std_medical_sales_v2',
  '医药销售评估标准V2',
  '适用于医药销售拜访场景的全面评估标准，包含开场、探询、信息传递、异议处理、收尾五大环节',
  1,
  CURRENT_TIMESTAMP,
  CURRENT_TIMESTAMP
);

-- 2. 创建评估环节

-- 2.1 开场环节 (15%)
INSERT INTO evaluation_sections (id, standard_id, section_name, section_type, section_weight, order_index, created_at)
VALUES (
  'section_opening_v2',
  'eval_std_medical_sales_v2',
  '开场环节',
  'opening',
  0.15,
  1,
  CURRENT_TIMESTAMP
);

-- 2.2 探询环节 (20%)
INSERT INTO evaluation_sections (id, standard_id, section_name, section_type, section_weight, order_index, created_at)
VALUES (
  'section_probing_v2',
  'eval_std_medical_sales_v2',
  '探询环节',
  'probing',
  0.20,
  2,
  CURRENT_TIMESTAMP
);

-- 2.3 信息传递环节 (30%)
INSERT INTO evaluation_sections (id, standard_id, section_name, section_type, section_weight, order_index, created_at)
VALUES (
  'section_info_delivery_v2',
  'eval_std_medical_sales_v2',
  '产品信息传递',
  'info_delivery',
  0.30,
  3,
  CURRENT_TIMESTAMP
);

-- 2.4 异议处理环节 (25%)
INSERT INTO evaluation_sections (id, standard_id, section_name, section_type, section_weight, order_index, created_at)
VALUES (
  'section_objection_v2',
  'eval_std_medical_sales_v2',
  '异议处理',
  'objection_handling',
  0.25,
  4,
  CURRENT_TIMESTAMP
);

-- 2.5 收尾环节 (10%)
INSERT INTO evaluation_sections (id, standard_id, section_name, section_type, section_weight, order_index, created_at)
VALUES (
  'section_closing_v2',
  'eval_std_medical_sales_v2',
  '收尾环节',
  'closing',
  0.10,
  5,
  CURRENT_TIMESTAMP
);

-- 3. 创建评分要点

-- 3.1 开场环节的评分要点

INSERT INTO evaluation_scoring_points (id, section_id, point_name, point_description, point_weight, order_index, created_at)
VALUES (
  'point_opening_1',
  'section_opening_v2',
  '礼貌问候',
  '使用礼貌得体的问候语，语气友好自然',
  0.30,
  1,
  CURRENT_TIMESTAMP
);

INSERT INTO evaluation_scoring_points (id, section_id, point_name, point_description, point_weight, order_index, created_at)
VALUES (
  'point_opening_2',
  'section_opening_v2',
  '建立融洽关系',
  '通过适当的寒暄或话题，快速建立融洽的沟通氛围',
  0.40,
  2,
  CURRENT_TIMESTAMP
);

INSERT INTO evaluation_scoring_points (id, section_id, point_name, point_description, point_weight, order_index, created_at)
VALUES (
  'point_opening_3',
  'section_opening_v2',
  '明确拜访目的',
  '清晰说明本次拜访的目的和价值',
  0.30,
  3,
  CURRENT_TIMESTAMP
);

-- 3.2 探询环节的评分要点

INSERT INTO evaluation_scoring_points (id, section_id, point_name, point_description, point_weight, order_index, created_at)
VALUES (
  'point_probing_1',
  'section_probing_v2',
  '提出开放式问题',
  '使用开放式问题引导客户表达需求和想法',
  0.35,
  1,
  CURRENT_TIMESTAMP
);

INSERT INTO evaluation_scoring_points (id, section_id, point_name, point_description, point_weight, order_index, created_at)
VALUES (
  'point_probing_2',
  'section_probing_v2',
  '认真倾听',
  '认真倾听客户的回答，不打断，表现出关注',
  0.30,
  2,
  CURRENT_TIMESTAMP
);

INSERT INTO evaluation_scoring_points (id, section_id, point_name, point_description, point_weight, order_index, created_at)
VALUES (
  'point_probing_3',
  'section_probing_v2',
  '深入了解需求',
  '通过追问或确认，深入了解客户的真实需求和痛点',
  0.35,
  3,
  CURRENT_TIMESTAMP
);

-- 3.3 信息传递环节的评分要点

INSERT INTO evaluation_scoring_points (id, section_id, point_name, point_description, point_weight, order_index, created_at)
VALUES (
  'point_info_1',
  'section_info_delivery_v2',
  '准确性',
  '传递的信息准确无误，没有错误或误导',
  0.40,
  1,
  CURRENT_TIMESTAMP
);

INSERT INTO evaluation_scoring_points (id, section_id, point_name, point_description, point_weight, order_index, created_at)
VALUES (
  'point_info_2',
  'section_info_delivery_v2',
  '完整性',
  '所有关键信息点都有传递，没有重要遗漏',
  0.35,
  2,
  CURRENT_TIMESTAMP
);

INSERT INTO evaluation_scoring_points (id, section_id, point_name, point_description, point_weight, order_index, created_at)
VALUES (
  'point_info_3',
  'section_info_delivery_v2',
  '清晰度',
  '表达清晰易懂，逻辑清晰，客户容易理解',
  0.25,
  3,
  CURRENT_TIMESTAMP
);

-- 3.4 异议处理环节的评分要点

INSERT INTO evaluation_scoring_points (id, section_id, point_name, point_description, point_weight, order_index, created_at)
VALUES (
  'point_objection_1',
  'section_objection_v2',
  '共情倾听',
  '认真倾听客户的异议，表达理解和尊重',
  0.25,
  1,
  CURRENT_TIMESTAMP
);

INSERT INTO evaluation_scoring_points (id, section_id, point_name, point_description, point_weight, order_index, created_at)
VALUES (
  'point_objection_2',
  'section_objection_v2',
  '针对性回应',
  '回应直接针对客户的具体关切，不答非所问',
  0.30,
  2,
  CURRENT_TIMESTAMP
);

INSERT INTO evaluation_scoring_points (id, section_id, point_name, point_description, point_weight, order_index, created_at)
VALUES (
  'point_objection_3',
  'section_objection_v2',
  '证据支撑',
  '使用数据、案例或权威证据支撑自己的回应',
  0.25,
  3,
  CURRENT_TIMESTAMP
);

INSERT INTO evaluation_scoring_points (id, section_id, point_name, point_description, point_weight, order_index, created_at)
VALUES (
  'point_objection_4',
  'section_objection_v2',
  '化解效果',
  '有效化解客户疑虑，客户表示理解或接受',
  0.20,
  4,
  CURRENT_TIMESTAMP
);

-- 3.5 收尾环节的评分要点

INSERT INTO evaluation_scoring_points (id, section_id, point_name, point_description, point_weight, order_index, created_at)
VALUES (
  'point_closing_1',
  'section_closing_v2',
  '总结要点',
  '简洁总结本次沟通的关键要点或共识',
  0.40,
  1,
  CURRENT_TIMESTAMP
);

INSERT INTO evaluation_scoring_points (id, section_id, point_name, point_description, point_weight, order_index, created_at)
VALUES (
  'point_closing_2',
  'section_closing_v2',
  '明确下一步',
  '明确下一步的行动计划或跟进事项',
  0.35,
  2,
  CURRENT_TIMESTAMP
);

INSERT INTO evaluation_scoring_points (id, section_id, point_name, point_description, point_weight, order_index, created_at)
VALUES (
  'point_closing_3',
  'section_closing_v2',
  '礼貌告别',
  '礼貌得体地结束对话，给客户留下良好印象',
  0.25,
  3,
  CURRENT_TIMESTAMP
);

-- 验证权重总和
SELECT 
  '环节权重总和' AS 检查项,
  SUM(section_weight) AS 总和,
  CASE 
    WHEN ABS(SUM(section_weight) - 1.0) < 0.001 THEN '✅ 通过'
    ELSE '❌ 失败'
  END AS 结果
FROM evaluation_sections 
WHERE standard_id = 'eval_std_medical_sales_v2';

SELECT 
  es.section_name AS 环节名称,
  SUM(esp.point_weight) AS 要点权重总和,
  CASE 
    WHEN ABS(SUM(esp.point_weight) - 1.0) < 0.001 THEN '✅ 通过'
    ELSE '❌ 失败'
  END AS 结果
FROM evaluation_sections es
JOIN evaluation_scoring_points esp ON es.id = esp.section_id
WHERE es.standard_id = 'eval_std_medical_sales_v2'
GROUP BY es.id, es.section_name;







