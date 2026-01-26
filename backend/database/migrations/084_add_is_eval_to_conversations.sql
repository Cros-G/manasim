-- ============================================================================
-- 迁移 084: 为 manasim_conversations 添加 is_eval 字段
--
-- 用于区分 eval 产生的对话和用户手动练习的对话
-- is_eval = 1 的对话不会显示在 ManaSim 主界面的对话列表中
-- ============================================================================

-- 添加 is_eval 字段（默认为 0，即非 eval 对话）
ALTER TABLE manasim_conversations ADD COLUMN is_eval INTEGER DEFAULT 0;

-- 为已存在的 eval 对话打标（根据名称特征识别）
UPDATE manasim_conversations 
SET is_eval = 1 
WHERE name LIKE 'Eval Trial%';

-- 创建索引以优化查询
CREATE INDEX IF NOT EXISTS idx_manasim_conversations_is_eval ON manasim_conversations(is_eval);

