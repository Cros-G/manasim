-- ManaSim 数据库表创建
-- 模拟经理辅导项目

-- ============================================================================
-- 1. 场景表
-- ============================================================================
CREATE TABLE IF NOT EXISTS manasim_scenarios (
    id TEXT PRIMARY KEY,
    task_title TEXT NOT NULL,
    background TEXT NOT NULL,
    background_thirdperson TEXT NOT NULL,
    learner_goal TEXT NOT NULL,
    key_strategies TEXT,
    ai_partner_intro TEXT,
    is_active INTEGER DEFAULT 1,
    created_at TEXT DEFAULT (datetime('now')),
    updated_at TEXT DEFAULT (datetime('now'))
);

-- ============================================================================
-- 2. 陪练角色表（Manager/下属）
-- ============================================================================
CREATE TABLE IF NOT EXISTS manasim_partners (
    id TEXT PRIMARY KEY,
    scenario_id TEXT NOT NULL,
    name TEXT NOT NULL,
    age INTEGER,
    position TEXT,
    career_length TEXT,
    tenure TEXT,
    bio TEXT NOT NULL,
    leader_role TEXT,
    verbal_language_styles TEXT,
    non_verbal_language_styles TEXT,
    key_behaviours TEXT NOT NULL,       -- JSON: 正向关键行为
    negative_behaviours TEXT NOT NULL,  -- JSON: 负向关键行为
    initial_status TEXT NOT NULL,       -- JSON: 初始状态
    first_line TEXT,
    created_at TEXT DEFAULT (datetime('now')),
    updated_at TEXT DEFAULT (datetime('now')),
    FOREIGN KEY (scenario_id) REFERENCES manasim_scenarios(id) ON DELETE CASCADE
);

-- ============================================================================
-- 3. 对话表
-- ============================================================================
CREATE TABLE IF NOT EXISTS manasim_conversations (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    scenario_id TEXT NOT NULL,
    cognitive_state TEXT NOT NULL,  -- JSON: 认知状态
    created_at TEXT DEFAULT (datetime('now')),
    updated_at TEXT DEFAULT (datetime('now')),
    FOREIGN KEY (scenario_id) REFERENCES manasim_scenarios(id)
);

-- ============================================================================
-- 4. 消息表
-- ============================================================================
CREATE TABLE IF NOT EXISTS manasim_messages (
    id TEXT PRIMARY KEY,
    conversation_id TEXT NOT NULL,
    role TEXT NOT NULL CHECK (role IN ('user', 'assistant')),
    content TEXT NOT NULL,
    cognitive_state TEXT,      -- JSON: 该轮认知状态快照
    facilitator_output TEXT,   -- JSON: Facilitator 输出
    timestamp TEXT DEFAULT (datetime('now')),
    FOREIGN KEY (conversation_id) REFERENCES manasim_conversations(id) ON DELETE CASCADE
);

-- ============================================================================
-- 5. 提示词表
-- ============================================================================
CREATE TABLE IF NOT EXISTS manasim_prompts (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    prompt_type TEXT NOT NULL CHECK (prompt_type IN ('info_extractor', 'behavior_driver', 'trust_tracker', 'manager')),
    template TEXT NOT NULL,
    variables TEXT NOT NULL,  -- JSON: 变量列表
    is_active INTEGER DEFAULT 1,
    version INTEGER DEFAULT 1,
    created_at TEXT DEFAULT (datetime('now')),
    updated_at TEXT DEFAULT (datetime('now'))
);

-- ============================================================================
-- 索引
-- ============================================================================
CREATE INDEX IF NOT EXISTS idx_manasim_partners_scenario ON manasim_partners(scenario_id);
CREATE INDEX IF NOT EXISTS idx_manasim_conversations_scenario ON manasim_conversations(scenario_id);
CREATE INDEX IF NOT EXISTS idx_manasim_messages_conversation ON manasim_messages(conversation_id);
CREATE INDEX IF NOT EXISTS idx_manasim_prompts_type ON manasim_prompts(prompt_type);
CREATE INDEX IF NOT EXISTS idx_manasim_prompts_active ON manasim_prompts(prompt_type, is_active);





























