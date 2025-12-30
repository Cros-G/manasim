-- 审计日志增强：添加完整的API请求和响应信息
-- 版本：004
-- 日期：2025-11-01
-- 目的：记录所有OpenAI API调用的完整输入和输出

-- 1. 添加完整的API请求信息（JSON格式）
ALTER TABLE ai_audit_logs ADD COLUMN api_request_full TEXT;

-- 2. 添加完整的API响应信息（JSON格式）
ALTER TABLE ai_audit_logs ADD COLUMN api_response_full TEXT;

-- 3. 添加token使用统计
ALTER TABLE ai_audit_logs ADD COLUMN prompt_tokens INTEGER DEFAULT 0;
ALTER TABLE ai_audit_logs ADD COLUMN completion_tokens INTEGER DEFAULT 0;
ALTER TABLE ai_audit_logs ADD COLUMN total_tokens INTEGER DEFAULT 0;

-- 4. 添加响应时间（毫秒）
ALTER TABLE ai_audit_logs ADD COLUMN response_time_ms INTEGER DEFAULT 0;

-- 5. 添加API调用类型标签
ALTER TABLE ai_audit_logs ADD COLUMN call_type TEXT;

-- 说明：
-- api_request_full: 存储完整的请求对象，例如：
-- {
--   "model": "chatbot-faq-azure-gpt-4o",
--   "messages": [
--     {"role": "system", "content": "..."},
--     {"role": "user", "content": "..."}
--   ],
--   "temperature": 0.3,
--   "top_p": 1,
--   "frequency_penalty": 0,
--   "presence_penalty": 0
-- }
--
-- api_response_full: 存储完整的响应对象，例如：
-- {
--   "id": "chatcmpl-xxx",
--   "object": "chat.completion",
--   "created": 1234567890,
--   "model": "chatbot-faq-azure-gpt-4o",
--   "choices": [{
--     "index": 0,
--     "message": {"role": "assistant", "content": "..."},
--     "finish_reason": "stop"
--   }],
--   "usage": {
--     "prompt_tokens": 123,
--     "completion_tokens": 456,
--     "total_tokens": 579
--   }
-- }
--
-- call_type: 标识调用类型，例如：
-- - 'conversation': 正常对话
-- - 'evaluation_v2': 评估V2
-- - 'evaluation_v1': 评估V1
-- - 'script_generation': 剧本生成
-- - 'psychological_state': 心理状态生成


