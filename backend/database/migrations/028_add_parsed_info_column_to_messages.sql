-- ============================================================================
-- 为 messages 表添加 parsed_info 列
-- 创建时间: 2024-12-09
-- 描述: 存储 MA 对话中 Facilitator 和 Customer 的结构化输出信息
-- ============================================================================

-- 添加 parsed_info 列用于存储 JSON 格式的解析信息
ALTER TABLE messages ADD COLUMN parsed_info TEXT;

-- 验证结果
-- SELECT id, role, parsed_info FROM messages LIMIT 5;

