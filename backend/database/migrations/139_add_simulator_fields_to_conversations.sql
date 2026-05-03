-- ============================================================================
-- conversations 表增加 Simulator 模式相关字段
-- 用于 Multi-Agent 对话的 Simulator（AI 扮演销售）模式
-- ============================================================================

ALTER TABLE conversations ADD COLUMN is_simulator_mode INTEGER DEFAULT 0;
ALTER TABLE conversations ADD COLUMN simulator_id TEXT DEFAULT NULL;
