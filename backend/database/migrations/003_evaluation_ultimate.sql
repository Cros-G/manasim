-- ============================================================================
-- 评估系统终极改造 - 数据库迁移脚本
-- ============================================================================
-- 说明：
-- 1. 为 scenes 表添加 evaluation_standard 字段（存储场景独立的评估标准）
-- 2. 为 evaluation_sections 表添加引用字段和评估方式字段
-- 3. 确保向后兼容：所有新字段都可为 NULL
-- ============================================================================

BEGIN TRANSACTION;

-- ----------------------------------------------------------------------------
-- 1. 修改 scenes 表：添加 evaluation_standard 字段
-- ----------------------------------------------------------------------------
-- 说明：evaluation_standard 存储 JSON 格式的评估标准配置
-- 结构：{ standard_id, standard_name, sections: [...] }
-- 可为 NULL（场景可以没有绑定评估标准）

ALTER TABLE scenes ADD COLUMN evaluation_standard TEXT;

-- ----------------------------------------------------------------------------
-- 2. 修改 evaluation_sections 表：添加引用和评估方式字段
-- ----------------------------------------------------------------------------

-- 2.1 添加 referenced_messages 字段
-- 说明：仅用于 info_delivery 类型的环节
-- 存储引用的关键信息ID数组（JSON格式）
-- 例如：["msg_1", "msg_2", "msg_3"]
ALTER TABLE evaluation_sections ADD COLUMN referenced_messages TEXT;

-- 2.2 添加 evaluation_mode 字段
-- 说明：仅用于 info_delivery 类型的环节
-- 可选值：'overall'（整体评估）或 'individual'（逐条评估）
-- 默认为 'individual'（保持现有行为）
ALTER TABLE evaluation_sections ADD COLUMN evaluation_mode TEXT DEFAULT 'individual' 
  CHECK (evaluation_mode IN ('overall', 'individual') OR evaluation_mode IS NULL);

-- 2.3 添加 referenced_objections 字段
-- 说明：仅用于 objection_handling 类型的环节
-- 存储引用的异议ID数组（JSON格式）
-- 例如：["obj_1", "obj_2"]
ALTER TABLE evaluation_sections ADD COLUMN referenced_objections TEXT;

-- ----------------------------------------------------------------------------
-- 3. 创建索引以提高查询性能
-- ----------------------------------------------------------------------------

-- 为新字段创建索引（如果字段经常被查询）
CREATE INDEX IF NOT EXISTS idx_evaluation_sections_referenced 
  ON evaluation_sections(section_type, referenced_messages, referenced_objections);

COMMIT;

-- ============================================================================
-- 验证迁移
-- ============================================================================
-- 运行以下查询验证迁移是否成功：
-- 
-- 1. 检查 scenes 表结构：
--    PRAGMA table_info(scenes);
--    应该看到 evaluation_standard 列
--
-- 2. 检查 evaluation_sections 表结构：
--    PRAGMA table_info(evaluation_sections);
--    应该看到 referenced_messages, evaluation_mode, referenced_objections 列
--
-- 3. 检查现有数据是否完整：
--    SELECT COUNT(*) FROM scenes;
--    SELECT COUNT(*) FROM evaluation_sections;
--    数量应该保持不变
-- ============================================================================



