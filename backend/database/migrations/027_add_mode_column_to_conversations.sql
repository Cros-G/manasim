-- ============================================================================
-- 为 conversations 表添加 mode 列
-- 创建时间: 2024-12-09
-- 描述: 区分单 Agent (single_agent) 和 Multi-Agent (multi_agent) 对话模式
-- ============================================================================

-- 添加 mode 列，默认值为 'single_agent'
ALTER TABLE conversations ADD COLUMN mode TEXT DEFAULT 'single_agent';

-- 创建索引加速按模式查询
CREATE INDEX IF NOT EXISTS idx_conversations_mode ON conversations(mode);

-- 验证结果
-- SELECT id, name, mode FROM conversations LIMIT 5;

