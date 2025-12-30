-- 重构 ma_prompts 表以支持版本管理
-- 删除 UNIQUE(prompt_type, is_active) 约束，允许同一类型有多个版本

-- 1. 创建新表（不带唯一约束）
CREATE TABLE IF NOT EXISTS ma_prompts_new (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    prompt_type TEXT NOT NULL,  -- facilitator/customer
    template TEXT NOT NULL,
    variables TEXT,  -- JSON array of variable names
    is_active INTEGER DEFAULT 0,  -- 默认不激活
    version INTEGER DEFAULT 1,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);

-- 2. 复制数据
INSERT INTO ma_prompts_new (id, name, prompt_type, template, variables, is_active, version, created_at, updated_at)
SELECT id, name, prompt_type, template, variables, is_active, version, created_at, updated_at
FROM ma_prompts;

-- 3. 删除旧表
DROP TABLE ma_prompts;

-- 4. 重命名新表
ALTER TABLE ma_prompts_new RENAME TO ma_prompts;

-- 5. 重新创建索引
CREATE INDEX IF NOT EXISTS idx_ma_prompts_type ON ma_prompts(prompt_type);
CREATE INDEX IF NOT EXISTS idx_ma_prompts_active ON ma_prompts(is_active);
CREATE INDEX IF NOT EXISTS idx_ma_prompts_type_version ON ma_prompts(prompt_type, version);

