-- ============================================================================
-- 为节点级评分表添加 Grader 调用 LLM 的原始输入输出字段
-- ============================================================================

-- 添加 grader_prompt 字段（Grader 发送给 LLM 的完整 prompt）
ALTER TABLE manasim_eval_trial_node_grades ADD COLUMN grader_prompt TEXT;

-- 添加 grader_output 字段（LLM 返回的原始输出）
ALTER TABLE manasim_eval_trial_node_grades ADD COLUMN grader_output TEXT;

