-- ============================================================================
-- 迁移 071: 迁移现有场景的能力关联
--
-- 策略：
-- 1. 遍历所有有 capability_id 的场景
-- 2. 查找该能力标签下的所有子能力
-- 3. 将子能力关联到场景，权重平均分配
-- 4. 保留 capability_id 列（废弃但不删除）
-- ============================================================================

-- 迁移数据：将场景关联的能力标签下的子能力，关联到场景
-- 使用 INSERT OR IGNORE 避免重复插入
INSERT OR IGNORE INTO manasim_scenario_sub_capabilities (id, scenario_id, sub_capability_id, weight, sort_order, created_at, updated_at)
SELECT 
    'ssc-' || lower(hex(randomblob(8))) AS id,
    s.id AS scenario_id,
    sub.id AS sub_capability_id,
    -- 权重平均分配：100 / 子能力数量（取整）
    CAST(100.0 / (
        SELECT COUNT(*) FROM manasim_sub_capabilities WHERE capability_id = s.capability_id
    ) AS INTEGER) AS weight,
    sub.sort_order AS sort_order,
    datetime('now') AS created_at,
    datetime('now') AS updated_at
FROM manasim_scenarios s
JOIN manasim_sub_capabilities sub ON sub.capability_id = s.capability_id
WHERE s.capability_id IS NOT NULL;

-- 注意：
-- 1. 旧的 capability_id 列保留但不再使用
-- 2. 子能力数量可能不等于 5，需要人工补全
-- 3. 权重平均分配可能有余数，需要人工调整








