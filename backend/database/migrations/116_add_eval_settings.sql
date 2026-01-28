-- =====================================================
-- 添加 Eval 相关设置字段
-- =====================================================

-- 并发数（默认 10）
ALTER TABLE system_settings ADD COLUMN eval_max_concurrent INTEGER DEFAULT 10;

-- 最大轮数（默认 20）
ALTER TABLE system_settings ADD COLUMN eval_max_turns INTEGER DEFAULT 20;

-- 是否启用意图检测自然结束（默认开启）
ALTER TABLE system_settings ADD COLUMN eval_intent_detection_enabled INTEGER DEFAULT 1;

-- 初始化默认值
UPDATE system_settings SET 
  eval_max_concurrent = 10,
  eval_max_turns = 20,
  eval_intent_detection_enabled = 1
WHERE id = 'default';

SELECT '✅ Eval 设置字段已添加';

