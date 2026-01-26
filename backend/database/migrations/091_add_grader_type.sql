-- ============================================================================
-- Phase 3.2: 扩展 Grader 类型
-- 
-- 新增字段：
-- - grader_type: 'conversation' | 'llm_node'
-- - applicable_node_types: JSON 数组，指定适用的节点类型（仅 llm_node 类型有效）
-- ============================================================================

-- 添加 grader_type 字段（默认为 conversation，向后兼容）
ALTER TABLE manasim_eval_graders ADD COLUMN grader_type TEXT DEFAULT 'conversation';

-- 添加 applicable_node_types 字段（JSON 数组）
ALTER TABLE manasim_eval_graders ADD COLUMN applicable_node_types TEXT DEFAULT NULL;

-- 更新现有 Grader 为 conversation 类型
UPDATE manasim_eval_graders SET grader_type = 'conversation' WHERE grader_type IS NULL;

-- 验证
SELECT 'Grader type fields added successfully' AS status;
SELECT id, name, grader_type FROM manasim_eval_graders LIMIT 5;

