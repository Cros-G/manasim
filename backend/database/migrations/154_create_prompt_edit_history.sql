-- 创建统一的 prompt 编辑历史表
-- 适用于 ma_prompts、ma_behavior_principles、ma_eval_graders 三类可编辑 prompt
CREATE TABLE IF NOT EXISTS prompt_edit_history (
    id TEXT PRIMARY KEY,
    source_table TEXT NOT NULL,
    source_id TEXT NOT NULL,
    version INTEGER NOT NULL,
    content TEXT NOT NULL,
    edited_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_prompt_edit_history_source
ON prompt_edit_history(source_table, source_id, version DESC);
