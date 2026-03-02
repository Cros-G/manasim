-- 优化 ai_audit_logs 查询性能
CREATE INDEX IF NOT EXISTS idx_audit_logs_calltype_created ON ai_audit_logs(call_type, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_audit_logs_parsing ON ai_audit_logs(is_parsing_successful);
CREATE INDEX IF NOT EXISTS idx_audit_logs_call_type ON ai_audit_logs(call_type);
-- conversation_id 索引（删除对话时按 conversation_id 级联删审计日志）
CREATE INDEX IF NOT EXISTS idx_audit_logs_conversation_id ON ai_audit_logs(conversation_id);
-- messages 表 conversation_id 索引
CREATE INDEX IF NOT EXISTS idx_messages_conversation_id ON messages(conversation_id);
