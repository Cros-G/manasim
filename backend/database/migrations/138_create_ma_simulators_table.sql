-- ============================================================================
-- MA Simulator 表
-- 存放 Multi-Agent 模块的 Simulator 定义（扮演销售角色的 AI）
-- ============================================================================

CREATE TABLE IF NOT EXISTS ma_simulators (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    description TEXT,
    system_prompt TEXT NOT NULL,
    model TEXT NOT NULL DEFAULT 'qwen-plus',
    tags TEXT DEFAULT '[]',
    variant TEXT DEFAULT NULL,
    sort_order INTEGER DEFAULT 0,
    is_active INTEGER DEFAULT 1,
    created_at TEXT DEFAULT (datetime('now')),
    updated_at TEXT DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_ma_simulators_active ON ma_simulators(is_active);
CREATE INDEX IF NOT EXISTS idx_ma_simulators_variant ON ma_simulators(variant);
