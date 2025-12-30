-- Migration: 021_add_prompt_tracking_to_audit
-- Description: 在审计日志中添加提示词追踪字段
-- Date: 2025-11-10
-- Purpose: 让用户能够清晰看到每次AI调用使用了哪个提示词

-- 添加提示词ID字段
ALTER TABLE ai_audit_logs ADD COLUMN prompt_id TEXT;

-- 添加提示词名称字段
ALTER TABLE ai_audit_logs ADD COLUMN prompt_name TEXT;

-- 说明：
-- prompt_id: 提示词的唯一标识符
--   - 对于数据库中的提示词：存储实际的prompt ID（如 'prompt_eval_info_delivery_batch'）
--   - 对于激活的提示词：存储获取到的prompt ID
--   - 对于硬编码的提示词：存储 'hardcoded' 或 null
--
-- prompt_name: 提示词的可读名称
--   - 对于数据库中的提示词：存储实际的prompt name（如 '批量信息传递评估'）
--   - 对于激活的提示词：存储获取到的prompt name
--   - 对于硬编码的提示词：存储描述性名称（如 '评估V2（硬编码）'）
--
-- 这两个字段为可选字段，向后兼容现有代码








