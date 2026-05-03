-- conversations 表增加 is_eval 字段
-- Eval 产生的对话设 is_eval=1，主界面列表过滤 is_eval=0
ALTER TABLE conversations ADD COLUMN is_eval INTEGER DEFAULT 0;

CREATE INDEX IF NOT EXISTS idx_conversations_is_eval ON conversations(is_eval);
