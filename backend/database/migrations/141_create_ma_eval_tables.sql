-- MA Eval 系统核心表（11张）
-- 与 ManaSim Eval 完全隔离，独立前缀 ma_eval_

-- 1. Grader 评分器模板
CREATE TABLE IF NOT EXISTS ma_eval_graders (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    description TEXT,
    prompt_template TEXT NOT NULL,
    grader_type TEXT NOT NULL DEFAULT 'conversation'
        CHECK (grader_type IN ('conversation', 'llm_node')),
    applicable_node_types TEXT DEFAULT NULL,
    is_preset INTEGER DEFAULT 0,
    is_active INTEGER DEFAULT 1,
    created_at TEXT DEFAULT (datetime('now')),
    updated_at TEXT DEFAULT (datetime('now'))
);

-- 2. Eval 定义
CREATE TABLE IF NOT EXISTS ma_eval_definitions (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    description TEXT,
    is_active INTEGER DEFAULT 1,
    created_at TEXT DEFAULT (datetime('now')),
    updated_at TEXT DEFAULT (datetime('now'))
);

-- 3. Task（场景 + Simulator + 配置）
CREATE TABLE IF NOT EXISTS ma_eval_tasks (
    id TEXT PRIMARY KEY,
    eval_id TEXT NOT NULL,
    scene_id TEXT NOT NULL,
    simulator_id TEXT NOT NULL,
    max_turns INTEGER NOT NULL DEFAULT 20,
    trial_count INTEGER NOT NULL DEFAULT 3,
    model TEXT DEFAULT 'qwen-plus',
    facilitator_mode TEXT NOT NULL DEFAULT 'multi'
        CHECK (facilitator_mode IN ('single', 'multi')),
    ending_mode TEXT NOT NULL DEFAULT 'natural'
        CHECK (ending_mode IN ('turns', 'natural')),
    sort_order INTEGER DEFAULT 0,
    created_at TEXT DEFAULT (datetime('now')),
    FOREIGN KEY (eval_id) REFERENCES ma_eval_definitions(id) ON DELETE CASCADE,
    FOREIGN KEY (scene_id) REFERENCES scenes(id) ON DELETE CASCADE,
    FOREIGN KEY (simulator_id) REFERENCES ma_simulators(id) ON DELETE CASCADE
);

-- 4. Eval 级 Grader 关联
CREATE TABLE IF NOT EXISTS ma_eval_definition_graders (
    id TEXT PRIMARY KEY,
    eval_id TEXT NOT NULL,
    grader_id TEXT NOT NULL,
    created_at TEXT DEFAULT (datetime('now')),
    FOREIGN KEY (eval_id) REFERENCES ma_eval_definitions(id) ON DELETE CASCADE,
    FOREIGN KEY (grader_id) REFERENCES ma_eval_graders(id) ON DELETE CASCADE,
    UNIQUE(eval_id, grader_id)
);

-- 5. Task 级 Grader 关联
CREATE TABLE IF NOT EXISTS ma_eval_task_graders (
    id TEXT PRIMARY KEY,
    task_id TEXT NOT NULL,
    grader_id TEXT NOT NULL,
    sort_order INTEGER DEFAULT 0,
    created_at TEXT DEFAULT (datetime('now')),
    FOREIGN KEY (task_id) REFERENCES ma_eval_tasks(id) ON DELETE CASCADE,
    FOREIGN KEY (grader_id) REFERENCES ma_eval_graders(id) ON DELETE CASCADE,
    UNIQUE(task_id, grader_id)
);

-- 6. Task 节点级 Grader 关联
CREATE TABLE IF NOT EXISTS ma_eval_task_node_graders (
    id TEXT PRIMARY KEY,
    task_id TEXT NOT NULL,
    grader_id TEXT NOT NULL,
    node_type TEXT NOT NULL,
    created_at TEXT DEFAULT (datetime('now')),
    FOREIGN KEY (task_id) REFERENCES ma_eval_tasks(id) ON DELETE CASCADE,
    FOREIGN KEY (grader_id) REFERENCES ma_eval_graders(id) ON DELETE CASCADE,
    UNIQUE(task_id, grader_id, node_type)
);

-- 7. 执行记录
CREATE TABLE IF NOT EXISTS ma_eval_runs (
    id TEXT PRIMARY KEY,
    eval_id TEXT NOT NULL,
    eval_name_snapshot TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'pending'
        CHECK (status IN ('pending', 'running', 'completed', 'failed', 'stopped')),
    total_trials INTEGER DEFAULT 0,
    completed_trials INTEGER DEFAULT 0,
    error_message TEXT,
    started_at TEXT,
    completed_at TEXT,
    created_at TEXT DEFAULT (datetime('now')),
    FOREIGN KEY (eval_id) REFERENCES ma_eval_definitions(id) ON DELETE SET NULL
);

-- 8. Trial（单次对话）
CREATE TABLE IF NOT EXISTS ma_eval_trials (
    id TEXT PRIMARY KEY,
    run_id TEXT NOT NULL,
    task_id TEXT NOT NULL,
    trial_number INTEGER NOT NULL,
    conversation_id TEXT,
    status TEXT NOT NULL DEFAULT 'pending'
        CHECK (status IN ('pending', 'running', 'completed', 'failed')),
    current_turn INTEGER DEFAULT 0,
    grading_status TEXT DEFAULT 'pending'
        CHECK (grading_status IN ('pending', 'grading', 'done', 'failed')),
    error_message TEXT,
    started_at TEXT,
    completed_at TEXT,
    created_at TEXT DEFAULT (datetime('now')),
    FOREIGN KEY (run_id) REFERENCES ma_eval_runs(id) ON DELETE CASCADE,
    FOREIGN KEY (task_id) REFERENCES ma_eval_tasks(id) ON DELETE CASCADE,
    FOREIGN KEY (conversation_id) REFERENCES conversations(id) ON DELETE SET NULL
);

-- 9. 对话级评分
CREATE TABLE IF NOT EXISTS ma_eval_trial_grades (
    id TEXT PRIMARY KEY,
    trial_id TEXT NOT NULL,
    grader_id TEXT NOT NULL,
    grader_name_snapshot TEXT NOT NULL,
    score INTEGER,
    reason TEXT,
    status TEXT NOT NULL DEFAULT 'pending'
        CHECK (status IN ('pending', 'running', 'completed', 'failed')),
    error_message TEXT,
    model_used TEXT,
    prompt_tokens INTEGER DEFAULT 0,
    completion_tokens INTEGER DEFAULT 0,
    duration_ms INTEGER DEFAULT 0,
    grader_llm_system_prompt TEXT,
    grader_llm_user_message TEXT,
    grader_llm_output TEXT,
    created_at TEXT DEFAULT (datetime('now')),
    FOREIGN KEY (trial_id) REFERENCES ma_eval_trials(id) ON DELETE CASCADE,
    FOREIGN KEY (grader_id) REFERENCES ma_eval_graders(id) ON DELETE SET NULL
);

-- 10. LLM 调用记录（供节点级评分用）
CREATE TABLE IF NOT EXISTS ma_eval_trial_llm_calls (
    id TEXT PRIMARY KEY,
    trial_id TEXT NOT NULL,
    turn_number INTEGER NOT NULL,
    node_type TEXT NOT NULL,
    system_prompt TEXT NOT NULL,
    user_message TEXT NOT NULL,
    llm_output TEXT NOT NULL,
    model_used TEXT,
    prompt_tokens INTEGER,
    completion_tokens INTEGER,
    duration_ms INTEGER,
    created_at TEXT DEFAULT (datetime('now')),
    FOREIGN KEY (trial_id) REFERENCES ma_eval_trials(id) ON DELETE CASCADE
);

-- 11. 节点级评分
CREATE TABLE IF NOT EXISTS ma_eval_trial_node_grades (
    id TEXT PRIMARY KEY,
    trial_id TEXT NOT NULL,
    llm_call_id TEXT NOT NULL,
    grader_id TEXT NOT NULL,
    grader_name_snapshot TEXT,
    node_type TEXT NOT NULL,
    turn_number INTEGER NOT NULL,
    score INTEGER,
    reason TEXT,
    status TEXT DEFAULT 'pending'
        CHECK (status IN ('pending', 'running', 'completed', 'failed')),
    error_message TEXT,
    model_used TEXT,
    prompt_tokens INTEGER,
    completion_tokens INTEGER,
    duration_ms INTEGER,
    grader_prompt TEXT,
    grader_output TEXT,
    created_at TEXT DEFAULT (datetime('now')),
    FOREIGN KEY (trial_id) REFERENCES ma_eval_trials(id) ON DELETE CASCADE,
    FOREIGN KEY (llm_call_id) REFERENCES ma_eval_trial_llm_calls(id) ON DELETE CASCADE,
    FOREIGN KEY (grader_id) REFERENCES ma_eval_graders(id) ON DELETE CASCADE
);

-- 索引
CREATE INDEX IF NOT EXISTS idx_ma_eval_tasks_eval_id ON ma_eval_tasks(eval_id);
CREATE INDEX IF NOT EXISTS idx_ma_eval_runs_eval_id ON ma_eval_runs(eval_id);
CREATE INDEX IF NOT EXISTS idx_ma_eval_runs_status ON ma_eval_runs(status);
CREATE INDEX IF NOT EXISTS idx_ma_eval_trials_run_id ON ma_eval_trials(run_id);
CREATE INDEX IF NOT EXISTS idx_ma_eval_trials_task_id ON ma_eval_trials(task_id);
CREATE INDEX IF NOT EXISTS idx_ma_eval_trials_status ON ma_eval_trials(status);
CREATE INDEX IF NOT EXISTS idx_ma_eval_trial_grades_trial_id ON ma_eval_trial_grades(trial_id);
CREATE INDEX IF NOT EXISTS idx_ma_eval_trial_llm_calls_trial_id ON ma_eval_trial_llm_calls(trial_id);
CREATE INDEX IF NOT EXISTS idx_ma_eval_trial_node_grades_trial_id ON ma_eval_trial_node_grades(trial_id);
