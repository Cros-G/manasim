-- ============================================================================
-- 初始数据库架构
-- 创建所有基础表
-- ============================================================================

-- 1. 基础表
CREATE TABLE IF NOT EXISTS tasks (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    description TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS task_phases (
    id TEXT PRIMARY KEY,
    task_id TEXT NOT NULL,
    name TEXT NOT NULL,
    order_index INTEGER NOT NULL,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (task_id) REFERENCES tasks (id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS key_behaviors (
    id TEXT PRIMARY KEY,
    phase_id TEXT NOT NULL,
    description TEXT NOT NULL,
    type TEXT NOT NULL CHECK (type IN ('positive', 'negative')),
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (phase_id) REFERENCES task_phases (id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS key_phrases (
    id TEXT PRIMARY KEY,
    phase_id TEXT NOT NULL,
    phrase TEXT NOT NULL,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (phase_id) REFERENCES task_phases (id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS roles (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    personality TEXT NOT NULL,
    speaking_style TEXT NOT NULL,
    background TEXT NOT NULL,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- 2. 场景表（需要先创建，因为其他表依赖它）
CREATE TABLE IF NOT EXISTS scenes (
    id TEXT PRIMARY KEY,
    name TEXT,
    description TEXT,
    role_info TEXT,
    key_messages TEXT,
    objection_qa TEXT,
    visit_objective TEXT,
    visit_goal TEXT,
    script_info TEXT DEFAULT NULL,
    script_status TEXT DEFAULT 'pending' CHECK (script_status IN ('pending', 'generating', 'completed', 'failed')),
    script_generated_at DATETIME DEFAULT NULL,
    evaluation_standard TEXT,
    dialog_procedure TEXT DEFAULT NULL,
    stage_details TEXT DEFAULT NULL,
    ending_sign TEXT DEFAULT NULL,
    process_overview_generated INTEGER DEFAULT 0,
    process_overview_generated_at DATETIME DEFAULT NULL,
    evaluation_standard_id TEXT DEFAULT NULL,
    evaluation_standard_is_scene_specific INTEGER DEFAULT 0 CHECK (evaluation_standard_is_scene_specific IN (0, 1)),
    time TEXT,
    variant TEXT DEFAULT 'classic' CHECK (variant IN ('classic', 'h')),
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS scene_phases (
    id TEXT PRIMARY KEY,
    scene_id TEXT NOT NULL,
    name TEXT NOT NULL,
    order_index INTEGER NOT NULL,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (scene_id) REFERENCES scenes (id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS scene_key_speeches (
    id TEXT PRIMARY KEY,
    phase_id TEXT NOT NULL,
    speech TEXT NOT NULL,
    order_index INTEGER NOT NULL,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (phase_id) REFERENCES scene_phases (id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS scene_key_behaviors (
    id TEXT PRIMARY KEY,
    phase_id TEXT NOT NULL,
    description TEXT NOT NULL,
    type TEXT NOT NULL CHECK (type IN ('positive', 'negative')),
    order_index INTEGER NOT NULL,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (phase_id) REFERENCES scene_phases (id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS scene_key_qas (
    id TEXT PRIMARY KEY,
    phase_id TEXT NOT NULL,
    question TEXT NOT NULL,
    answer TEXT NOT NULL,
    order_index INTEGER NOT NULL,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (phase_id) REFERENCES scene_phases (id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS scene_goals (
    id TEXT PRIMARY KEY,
    scene_id TEXT NOT NULL,
    name TEXT NOT NULL,
    description TEXT,
    order_index INTEGER NOT NULL,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (scene_id) REFERENCES scenes (id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS scene_freeform (
    id TEXT PRIMARY KEY,
    scene_id TEXT NOT NULL,
    content TEXT NOT NULL,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (scene_id) REFERENCES scenes (id) ON DELETE CASCADE
);

-- 3. 模板和对话表
CREATE TABLE IF NOT EXISTS templates (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    task_id TEXT NOT NULL,
    role_id TEXT NOT NULL,
    description TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (task_id) REFERENCES tasks (id) ON DELETE CASCADE,
    FOREIGN KEY (role_id) REFERENCES roles (id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS conversations (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    task_id TEXT,
    role_id TEXT,
    template_id TEXT,
    status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'completed')),
    psychological_state TEXT,
    progress_status TEXT,
    mode TEXT DEFAULT 'single_agent',
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (task_id) REFERENCES tasks (id),
    FOREIGN KEY (role_id) REFERENCES roles (id),
    FOREIGN KEY (template_id) REFERENCES templates (id)
);

CREATE TABLE IF NOT EXISTS messages (
    id TEXT PRIMARY KEY,
    conversation_id TEXT NOT NULL,
    role TEXT NOT NULL CHECK (role IN ('user', 'assistant')),
    content TEXT NOT NULL,
    psychological_state TEXT,
    progress_status TEXT,
    parsed_info TEXT,
    timestamp DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (conversation_id) REFERENCES conversations (id) ON DELETE CASCADE
);

-- 4. 系统配置表
CREATE TABLE IF NOT EXISTS system_settings (
    id TEXT PRIMARY KEY DEFAULT 'default',
    memory_window_size INTEGER NOT NULL DEFAULT 10,
    default_model TEXT NOT NULL DEFAULT 'gpt-4o',
    evaluation_enabled BOOLEAN NOT NULL DEFAULT true,
    evaluation_default_model TEXT NOT NULL DEFAULT 'gpt-4o',
    psychological_state_model TEXT NOT NULL DEFAULT 'gpt-4o',
    process_overview_model TEXT NOT NULL DEFAULT 'chatbot-faq-azure-gpt-4o',
    active_ma_variant TEXT DEFAULT 'classic',
    active_ma_language TEXT DEFAULT 'zh',
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS variables (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL UNIQUE,
    description TEXT,
    category TEXT NOT NULL DEFAULT 'custom',
    default_value TEXT,
    is_system BOOLEAN NOT NULL DEFAULT false,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- 5. 提示词表
CREATE TABLE IF NOT EXISTS prompts (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    category TEXT NOT NULL CHECK (category IN ('system', 'persona', 'evaluation', 'fact_check', 'skill_evaluation', 'process_overview')),
    template TEXT NOT NULL,
    version INTEGER NOT NULL DEFAULT 1,
    is_active BOOLEAN NOT NULL DEFAULT true,
    variables TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- 6. 对话状态和审计表
CREATE TABLE IF NOT EXISTS conversation_states (
    id TEXT PRIMARY KEY,
    conversation_id TEXT NOT NULL,
    message_id TEXT NOT NULL,
    user_message_content TEXT NOT NULL,
    psychological_state TEXT,
    progress_status TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (conversation_id) REFERENCES conversations (id) ON DELETE CASCADE,
    FOREIGN KEY (message_id) REFERENCES messages (id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS ai_audit_logs (
    id TEXT PRIMARY KEY,
    conversation_id TEXT,
    user_message_id TEXT,
    ai_message_id TEXT,
    system_prompt TEXT NOT NULL,
    user_input TEXT NOT NULL,
    ai_raw_output TEXT NOT NULL,
    ai_parsed_output TEXT,
    model_used TEXT NOT NULL,
    is_parsing_successful INTEGER NOT NULL DEFAULT 0,
    parsing_error TEXT,
    retry_count INTEGER DEFAULT 0,
    api_request_full TEXT,
    api_response_full TEXT,
    prompt_tokens INTEGER DEFAULT 0,
    completion_tokens INTEGER DEFAULT 0,
    total_tokens INTEGER DEFAULT 0,
    response_time_ms INTEGER DEFAULT 0,
    call_type TEXT,
    prompt_id TEXT,
    prompt_name TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- 7. 评估标准表
CREATE TABLE IF NOT EXISTS evaluation_standards (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    description TEXT,
    is_active BOOLEAN NOT NULL DEFAULT 0,
    is_scene_specific INTEGER DEFAULT 0 CHECK (is_scene_specific IN (0, 1)),
    source_standard_id TEXT DEFAULT NULL,
    scene_id TEXT DEFAULT NULL,
    template_version TEXT DEFAULT NULL,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS evaluation_sections (
    id TEXT PRIMARY KEY,
    standard_id TEXT NOT NULL,
    section_name TEXT NOT NULL,
    section_type TEXT NOT NULL CHECK (section_type IN (
        'opening', 'probing', 'info_delivery', 'objection_handling', 'closing', 'other',
        'emotional_containment', 'issue_framing', 'option_offering', 'boundary_escalation', 'closure_documentation'
    )),
    section_weight REAL NOT NULL CHECK (section_weight >= 0 AND section_weight <= 1),
    order_index INTEGER NOT NULL,
    referenced_messages TEXT,
    evaluation_mode TEXT DEFAULT 'individual',
    referenced_objections TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (standard_id) REFERENCES evaluation_standards(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS evaluation_scoring_points (
    id TEXT PRIMARY KEY,
    section_id TEXT NOT NULL,
    point_name TEXT NOT NULL,
    point_description TEXT,
    point_weight REAL NOT NULL CHECK (point_weight >= 0 AND point_weight <= 1),
    order_index INTEGER NOT NULL,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (section_id) REFERENCES evaluation_sections(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS evaluation_criteria (
    id TEXT PRIMARY KEY,
    standard_id TEXT NOT NULL,
    phase_name TEXT NOT NULL,
    evaluation_content TEXT NOT NULL,
    score_3_criteria TEXT NOT NULL,
    score_4_criteria TEXT NOT NULL,
    score_5_criteria TEXT NOT NULL,
    weight REAL NOT NULL,
    order_index INTEGER NOT NULL,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (standard_id) REFERENCES evaluation_standards(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS conversation_evaluations (
    id TEXT PRIMARY KEY,
    conversation_id TEXT NOT NULL,
    standard_id TEXT,
    step1_result TEXT,
    step2_result TEXT,
    total_score REAL,
    step1_model TEXT,
    step2_model TEXT,
    conversation_history TEXT NOT NULL,
    evaluation_content TEXT,
    model_used TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (conversation_id) REFERENCES conversations (id) ON DELETE CASCADE,
    FOREIGN KEY (standard_id) REFERENCES evaluation_standards (id)
);

-- 8. 测试场景表
CREATE TABLE IF NOT EXISTS test_scenarios (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    description TEXT,
    tags TEXT,
    conversation_snapshot TEXT NOT NULL,
    source_conversation_id TEXT,
    scene_id TEXT,
    scene_name TEXT,
    message_count INTEGER NOT NULL,
    last_message_role TEXT,
    last_message_preview TEXT,
    conversation_model TEXT,
    psychological_model TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    created_by TEXT,
    last_used_at DATETIME,
    use_count INTEGER DEFAULT 0,
    FOREIGN KEY (source_conversation_id) REFERENCES conversations(id) ON DELETE SET NULL,
    FOREIGN KEY (scene_id) REFERENCES scenes(id) ON DELETE SET NULL
);

-- 9. 迁移记录表
CREATE TABLE IF NOT EXISTS migration_notes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    migration_file TEXT NOT NULL,
    note TEXT NOT NULL,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- ============================================================================
-- 索引
-- ============================================================================
CREATE INDEX IF NOT EXISTS idx_conversations_mode ON conversations(mode);
CREATE INDEX IF NOT EXISTS idx_test_scenarios_scene_id ON test_scenarios(scene_id);
CREATE INDEX IF NOT EXISTS idx_test_scenarios_created_at ON test_scenarios(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_test_scenarios_use_count ON test_scenarios(use_count DESC);
CREATE INDEX IF NOT EXISTS idx_evaluation_sections_standard_id ON evaluation_sections(standard_id);
CREATE INDEX IF NOT EXISTS idx_evaluation_sections_type ON evaluation_sections(section_type);
CREATE INDEX IF NOT EXISTS idx_evaluation_scoring_points_section_id ON evaluation_scoring_points(section_id);
CREATE INDEX IF NOT EXISTS idx_evaluation_standards_scene_specific ON evaluation_standards(is_scene_specific);
CREATE INDEX IF NOT EXISTS idx_evaluation_standards_source ON evaluation_standards(source_standard_id);
CREATE INDEX IF NOT EXISTS idx_evaluation_standards_scene_id ON evaluation_standards(scene_id);
CREATE INDEX IF NOT EXISTS idx_scenes_evaluation_standard_id ON scenes(evaluation_standard_id);

-- ============================================================================
-- 插入默认系统设置
-- ============================================================================
INSERT OR IGNORE INTO system_settings (id, memory_window_size, default_model, evaluation_enabled, evaluation_default_model, psychological_state_model)
VALUES ('default', 10, 'gpt-4o', 1, 'gpt-4o', 'gpt-4o');

