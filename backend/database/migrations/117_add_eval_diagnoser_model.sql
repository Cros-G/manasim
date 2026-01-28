-- 添加智能诊断器模型设置
-- 用户可以在设置中配置 diagnoser 使用的 LLM 模型

-- 添加列（如果不存在）
ALTER TABLE system_settings ADD COLUMN eval_diagnoser_model TEXT DEFAULT 'gpt-4o';

-- 设置默认值
UPDATE system_settings SET eval_diagnoser_model = 'gpt-4o' WHERE eval_diagnoser_model IS NULL;

