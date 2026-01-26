-- ============================================================================
-- 创建诊断器表
-- ============================================================================

-- 诊断器定义表
CREATE TABLE IF NOT EXISTS manasim_eval_diagnosers (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,                    -- 诊断器名称
    diagnoser_type TEXT NOT NULL CHECK (diagnoser_type IN (
        'conversation',      -- 对话诊断器：诊断 TMI 更新和下属回复提示词
        'analysis',          -- 能力分析诊断器：诊断 evaluation_analysis 提示词
        'outcome',           -- 可能结果诊断器：诊断 evaluation_outcome 提示词
        'scenario'           -- 场景设定诊断器：诊断场景和角色设定
    )),
    description TEXT,                      -- 诊断器描述
    target_prompts TEXT,                   -- 优化目标提示词列表 (JSON)
    system_prompt TEXT NOT NULL,           -- System Prompt
    user_message_template TEXT NOT NULL,   -- User Message 模板
    variables TEXT NOT NULL DEFAULT '[]',  -- 可用变量列表 (JSON)
    is_preset INTEGER DEFAULT 0,           -- 是否预置
    is_active INTEGER DEFAULT 1,           -- 是否激活
    created_at TEXT DEFAULT (datetime('now')),
    updated_at TEXT DEFAULT (datetime('now'))
);

-- 索引
CREATE INDEX IF NOT EXISTS idx_diagnosers_type ON manasim_eval_diagnosers(diagnoser_type);
CREATE INDEX IF NOT EXISTS idx_diagnosers_active ON manasim_eval_diagnosers(is_active);

-- 更新诊断报告表，添加 diagnoser_id 字段
ALTER TABLE manasim_eval_diagnosis_reports ADD COLUMN diagnoser_id TEXT DEFAULT NULL REFERENCES manasim_eval_diagnosers(id);
ALTER TABLE manasim_eval_diagnosis_reports ADD COLUMN diagnoser_type TEXT DEFAULT 'conversation';

-- 创建索引
CREATE INDEX IF NOT EXISTS idx_diagnosis_reports_diagnoser ON manasim_eval_diagnosis_reports(diagnoser_id);

