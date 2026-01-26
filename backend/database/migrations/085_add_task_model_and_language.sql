-- ============================================================================
-- 迁移 085: 为 manasim_eval_tasks 添加 model 和 prompt_language 字段
--
-- model: 用于该 Task 的模型
-- prompt_language: 提示词语言 (zh/en)
-- ============================================================================

-- 添加 model 字段（默认使用 qwen-plus）
ALTER TABLE manasim_eval_tasks ADD COLUMN model TEXT DEFAULT 'qwen-plus';

-- 添加 prompt_language 字段（默认使用中文）
ALTER TABLE manasim_eval_tasks ADD COLUMN prompt_language TEXT DEFAULT 'zh';

