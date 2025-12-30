-- 添加场景流程概述相关字段
-- 用于存储基于评估标准生成的流程概述信息

-- 添加对话流程概述字段
ALTER TABLE scenes ADD COLUMN dialog_procedure TEXT DEFAULT NULL;

-- 添加环节信息字段（存储JSON字符串）
ALTER TABLE scenes ADD COLUMN stage_details TEXT DEFAULT NULL;

-- 添加结束标志字段
ALTER TABLE scenes ADD COLUMN ending_sign TEXT DEFAULT NULL;

-- 添加生成状态标记字段
ALTER TABLE scenes ADD COLUMN process_overview_generated INTEGER DEFAULT 0;

-- 添加生成时间戳字段
ALTER TABLE scenes ADD COLUMN process_overview_generated_at DATETIME DEFAULT NULL;

-- 验证：查看更新后的表结构
-- PRAGMA table_info(scenes);









