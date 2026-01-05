-- ManaSim 能力框架表
-- 用于定义管理能力体系

-- 1. 能力表
CREATE TABLE IF NOT EXISTS manasim_capabilities (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    description TEXT,
    sort_order INTEGER DEFAULT 0,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- 2. 子能力表
CREATE TABLE IF NOT EXISTS manasim_sub_capabilities (
    id TEXT PRIMARY KEY,
    capability_id TEXT NOT NULL,
    name TEXT NOT NULL,
    definition TEXT NOT NULL,
    level_1_criteria TEXT NOT NULL,  -- 等级1标准（最低）
    level_2_criteria TEXT NOT NULL,  -- 等级2标准
    level_3_criteria TEXT NOT NULL,  -- 等级3标准
    level_4_criteria TEXT NOT NULL,  -- 等级4标准
    level_5_criteria TEXT NOT NULL,  -- 等级5标准（最高）
    sort_order INTEGER DEFAULT 0,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (capability_id) REFERENCES manasim_capabilities(id) ON DELETE CASCADE
);

-- 3. 场景表增加能力字段（如果不存在）
-- SQLite 不支持 IF NOT EXISTS 对列，需要用 PRAGMA 检查
-- 这里用简单方式：尝试添加，失败则忽略
ALTER TABLE manasim_scenarios ADD COLUMN capability_id TEXT REFERENCES manasim_capabilities(id) ON DELETE SET NULL;

-- 4. 创建索引
CREATE INDEX IF NOT EXISTS idx_sub_capabilities_capability_id ON manasim_sub_capabilities(capability_id);
CREATE INDEX IF NOT EXISTS idx_scenarios_capability_id ON manasim_scenarios(capability_id);

