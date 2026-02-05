-- ============================================================================
-- 迁移 070: 创建场景-子能力关联表
--
-- 目的：实现场景直接关联子能力（去掉能力标签中间层）
-- 约束：每个场景应关联 5 个子能力，权重和 = 100
-- ============================================================================

-- 创建场景-子能力关联表
CREATE TABLE IF NOT EXISTS manasim_scenario_sub_capabilities (
    id TEXT PRIMARY KEY,
    scenario_id TEXT NOT NULL,
    sub_capability_id TEXT NOT NULL,
    weight INTEGER DEFAULT 20,           -- 权重（1-100），5个子能力权重和应=100
    sort_order INTEGER DEFAULT 0,        -- 排序
    created_at TEXT DEFAULT (datetime('now')),
    updated_at TEXT DEFAULT (datetime('now')),
    FOREIGN KEY (scenario_id) REFERENCES manasim_scenarios(id) ON DELETE CASCADE,
    FOREIGN KEY (sub_capability_id) REFERENCES manasim_sub_capabilities(id) ON DELETE CASCADE,
    UNIQUE(scenario_id, sub_capability_id)  -- 同一场景不能重复关联同一子能力
);

-- 索引
CREATE INDEX IF NOT EXISTS idx_scenario_sub_caps_scenario ON manasim_scenario_sub_capabilities(scenario_id);
CREATE INDEX IF NOT EXISTS idx_scenario_sub_caps_sub_cap ON manasim_scenario_sub_capabilities(sub_capability_id);








