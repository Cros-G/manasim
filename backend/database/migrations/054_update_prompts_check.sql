-- 更新 manasim_prompts 表的 CHECK 约束，添加评估类型

-- 1. 创建临时表（新的 CHECK 约束）
CREATE TABLE manasim_prompts_new (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    prompt_type TEXT NOT NULL CHECK (prompt_type IN (
        'info_extractor', 'behavior_driver', 'trust_tracker', 'manager',
        'script_converter', 'tmi_updater', 'behavior_driver_v2', 'manager_v2',
        'tmi_behavior_driver', 'manager_v3', 'scenario_generator', 'scenario_to_tmip',
        'evaluation_outcome', 'evaluation_analysis'
    )),
    template TEXT NOT NULL,
    variables TEXT NOT NULL,
    is_active INTEGER DEFAULT 1,
    version INTEGER DEFAULT 1,
    created_at TEXT DEFAULT (datetime('now')),
    updated_at TEXT DEFAULT (datetime('now'))
);

-- 2. 复制数据
INSERT INTO manasim_prompts_new SELECT * FROM manasim_prompts;

-- 3. 删除旧表
DROP TABLE manasim_prompts;

-- 4. 重命名新表
ALTER TABLE manasim_prompts_new RENAME TO manasim_prompts;

-- 5. 重建索引
CREATE INDEX idx_manasim_prompts_type ON manasim_prompts(prompt_type);
CREATE INDEX idx_manasim_prompts_active ON manasim_prompts(prompt_type, is_active);

