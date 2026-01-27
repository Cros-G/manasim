-- =====================================================
-- 为 Simulator 添加标签功能
-- =====================================================

-- 添加 tags 字段（JSON 数组存储）
ALTER TABLE manasim_simulators ADD COLUMN tags TEXT DEFAULT '[]';

-- 根据现有名称自动设置初始标签
UPDATE manasim_simulators SET tags = '["压力测试"]' 
WHERE name LIKE '%套话%' OR name LIKE '%出戏%' OR name LIKE '%提示词%' 
   OR name LIKE '%沉默%' OR name LIKE '%矛盾%' OR name LIKE '%跑题%' 
   OR name LIKE '%情绪%' OR id LIKE '%test%';

UPDATE manasim_simulators SET tags = '["专业型"]' 
WHERE (name LIKE '%专业%' OR name LIKE '%Professional%') AND tags = '[]';

UPDATE manasim_simulators SET tags = '["新手型"]' 
WHERE (name LIKE '%新手%' OR name LIKE '%Novice%') AND tags = '[]';

UPDATE manasim_simulators SET tags = '["挑战型"]' 
WHERE (name LIKE '%刁钻%' OR name LIKE '%Challenging%') AND tags = '[]';

UPDATE manasim_simulators SET tags = '["人设型"]' 
WHERE (name = 'Ethan' OR name = 'Summer') AND tags = '[]';

-- 验证
SELECT '✅ 已添加 tags 字段并初始化标签';
SELECT id, name, tags FROM manasim_simulators;

