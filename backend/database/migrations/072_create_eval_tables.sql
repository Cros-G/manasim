-- ============================================================================
-- ManaSim Evaluation 系统数据库表
-- 用于自动化、规模化、标准化的端到端评估
-- ============================================================================

-- 1. Eval 定义表
-- 一个 Eval 包含多个 Task
CREATE TABLE IF NOT EXISTS manasim_eval_definitions (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,                           -- Eval 名称
    description TEXT,                             -- Eval 描述
    is_active INTEGER DEFAULT 1,
    created_at TEXT DEFAULT (datetime('now')),
    updated_at TEXT DEFAULT (datetime('now'))
);

-- 2. Grader 定义表（全局可复用）
-- Grader 是评分器，本质是提示词模板
CREATE TABLE IF NOT EXISTS manasim_eval_graders (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,                           -- Grader 名称
    description TEXT,                             -- Grader 描述
    prompt_template TEXT NOT NULL,                -- 提示词模板（支持变量）
    is_preset INTEGER DEFAULT 0,                  -- 是否为预置模板
    is_active INTEGER DEFAULT 1,
    created_at TEXT DEFAULT (datetime('now')),
    updated_at TEXT DEFAULT (datetime('now'))
);

-- 3. Task 定义表
-- 一个 Task = 场景 + Simulator + 配置
CREATE TABLE IF NOT EXISTS manasim_eval_tasks (
    id TEXT PRIMARY KEY,
    eval_id TEXT NOT NULL,                        -- 关联 Eval
    scenario_id TEXT NOT NULL,                    -- 关联场景
    simulator_id TEXT NOT NULL,                   -- 关联 Simulator
    max_turns INTEGER NOT NULL DEFAULT 10,        -- 最大对话轮数
    trial_count INTEGER NOT NULL DEFAULT 1,       -- 每次执行跑几个 Trial
    sort_order INTEGER DEFAULT 0,
    created_at TEXT DEFAULT (datetime('now')),
    FOREIGN KEY (eval_id) REFERENCES manasim_eval_definitions(id) ON DELETE CASCADE,
    FOREIGN KEY (scenario_id) REFERENCES manasim_scenarios(id) ON DELETE CASCADE,
    FOREIGN KEY (simulator_id) REFERENCES manasim_simulators(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_eval_tasks_eval ON manasim_eval_tasks(eval_id);
CREATE INDEX IF NOT EXISTS idx_eval_tasks_scenario ON manasim_eval_tasks(scenario_id);

-- 4. Task-Grader 关联表
-- 一个 Task 可以关联多个 Grader
CREATE TABLE IF NOT EXISTS manasim_eval_task_graders (
    id TEXT PRIMARY KEY,
    task_id TEXT NOT NULL,                        -- 关联 Task
    grader_id TEXT NOT NULL,                      -- 关联 Grader
    sort_order INTEGER DEFAULT 0,
    created_at TEXT DEFAULT (datetime('now')),
    FOREIGN KEY (task_id) REFERENCES manasim_eval_tasks(id) ON DELETE CASCADE,
    FOREIGN KEY (grader_id) REFERENCES manasim_eval_graders(id) ON DELETE CASCADE,
    UNIQUE(task_id, grader_id)
);

CREATE INDEX IF NOT EXISTS idx_task_graders_task ON manasim_eval_task_graders(task_id);
CREATE INDEX IF NOT EXISTS idx_task_graders_grader ON manasim_eval_task_graders(grader_id);

-- 5. Eval 执行记录表
-- 每次执行 Eval 产生一条记录
CREATE TABLE IF NOT EXISTS manasim_eval_runs (
    id TEXT PRIMARY KEY,
    eval_id TEXT NOT NULL,                        -- 关联 Eval 定义
    eval_name_snapshot TEXT NOT NULL,             -- Eval 名称快照
    status TEXT NOT NULL DEFAULT 'pending'        -- pending | running | completed | failed
        CHECK (status IN ('pending', 'running', 'completed', 'failed')),
    total_tasks INTEGER DEFAULT 0,                -- 总 Task 数
    completed_tasks INTEGER DEFAULT 0,            -- 已完成 Task 数
    total_trials INTEGER DEFAULT 0,               -- 总 Trial 数
    completed_trials INTEGER DEFAULT 0,           -- 已完成 Trial 数
    error_message TEXT,
    started_at TEXT,
    completed_at TEXT,
    created_at TEXT DEFAULT (datetime('now')),
    FOREIGN KEY (eval_id) REFERENCES manasim_eval_definitions(id) ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS idx_eval_runs_eval ON manasim_eval_runs(eval_id);
CREATE INDEX IF NOT EXISTS idx_eval_runs_status ON manasim_eval_runs(status);
CREATE INDEX IF NOT EXISTS idx_eval_runs_created ON manasim_eval_runs(created_at);

-- 6. Trial 执行记录表
-- 一个 Task 执行一次产生一个 Trial
CREATE TABLE IF NOT EXISTS manasim_eval_trials (
    id TEXT PRIMARY KEY,
    run_id TEXT NOT NULL,                         -- 关联 Eval Run
    task_id TEXT NOT NULL,                        -- 关联 Task 定义
    trial_number INTEGER NOT NULL,                -- 第几次 Trial (1, 2, 3...)
    conversation_id TEXT,                         -- 关联对话（执行后填入）
    status TEXT NOT NULL DEFAULT 'pending'        -- pending | running | completed | failed
        CHECK (status IN ('pending', 'running', 'completed', 'failed')),
    error_message TEXT,
    started_at TEXT,
    completed_at TEXT,
    created_at TEXT DEFAULT (datetime('now')),
    FOREIGN KEY (run_id) REFERENCES manasim_eval_runs(id) ON DELETE CASCADE,
    FOREIGN KEY (task_id) REFERENCES manasim_eval_tasks(id) ON DELETE CASCADE,
    FOREIGN KEY (conversation_id) REFERENCES manasim_conversations(id) ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS idx_eval_trials_run ON manasim_eval_trials(run_id);
CREATE INDEX IF NOT EXISTS idx_eval_trials_task ON manasim_eval_trials(task_id);
CREATE INDEX IF NOT EXISTS idx_eval_trials_status ON manasim_eval_trials(status);

-- 7. Trial 评分记录表
-- 每个 Trial 的每个 Grader 产生一条评分记录
CREATE TABLE IF NOT EXISTS manasim_eval_trial_grades (
    id TEXT PRIMARY KEY,
    trial_id TEXT NOT NULL,                       -- 关联 Trial
    grader_id TEXT NOT NULL,                      -- 关联 Grader 定义
    grader_name_snapshot TEXT NOT NULL,           -- Grader 名称快照
    score INTEGER,                                -- 评分 1-5
    reason TEXT,                                  -- 评分理由
    status TEXT NOT NULL DEFAULT 'pending'        -- pending | running | completed | failed
        CHECK (status IN ('pending', 'running', 'completed', 'failed')),
    error_message TEXT,
    model_used TEXT,
    prompt_tokens INTEGER DEFAULT 0,
    completion_tokens INTEGER DEFAULT 0,
    duration_ms INTEGER DEFAULT 0,
    created_at TEXT DEFAULT (datetime('now')),
    FOREIGN KEY (trial_id) REFERENCES manasim_eval_trials(id) ON DELETE CASCADE,
    FOREIGN KEY (grader_id) REFERENCES manasim_eval_graders(id) ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS idx_trial_grades_trial ON manasim_eval_trial_grades(trial_id);
CREATE INDEX IF NOT EXISTS idx_trial_grades_grader ON manasim_eval_trial_grades(grader_id);
CREATE INDEX IF NOT EXISTS idx_trial_grades_status ON manasim_eval_trial_grades(status);








