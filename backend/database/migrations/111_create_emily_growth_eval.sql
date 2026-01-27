-- =====================================================
-- Emily 成长系列 - 新人管理沟通能力评估
-- =====================================================
-- 
-- 【设计理念】
-- 这是一个完整的"新人管理沟通能力"评估套件，以 Emily 这位职场新人为主角，
-- 涵盖管理者与新人下属互动的 5 个典型场景，形成一个完整的能力评估闭环。
--
-- 【场景设计逻辑】
-- 1. 布置任务 → 2. 辅导优化 → 3. 探询原因 → 4. 正向激励 → 5. 纠偏反馈
-- 这 5 个场景覆盖了管理者日常与新人沟通的全生命周期。
--
-- 【Simulator 选择策略】
-- - 专业学员：用于测试"标准情况"下的沟通效果（场景1、4）
-- - 刁钻学员：用于测试"有阻力"时的引导能力（场景2、5）
-- - 新手学员：用于测试"需要耐心引导"时的探询能力（场景3）
--
-- 【评估维度】
-- 选择 5 个核心 Grader，聚焦于：
-- - 语言规范（中文职场沟通）
-- - 对话质量（自然度）
-- - 心理洞察（TMI 准确性）
-- - 角色一致性（稳定性）
-- - 信息安全（边界控制）
-- =====================================================

-- 生成唯一 ID
-- Eval ID: eval-emily-growth-series

-- =====================================================
-- 1. 创建 Eval 定义
-- =====================================================
INSERT OR REPLACE INTO manasim_eval_definitions (
    id,
    name,
    description,
    is_active
) VALUES (
    'eval-emily-growth-series',
    'Emily 成长系列 - 新人管理沟通能力评估',
    '【评估目标】
评估 AI 陪练在扮演职场新人 Emily 时，能否在 5 个典型管理场景中表现出符合角色设定的反应。

【场景覆盖】
1. 给下属布置任务并校准执行标准 - 测试任务布置场景
2. 辅导下属优化工作方式 - 测试辅导引导场景
3. 探询下属行为背后的原因 - 测试深度探询场景
4. 给予下属有效的认可与激励 - 测试正向激励场景
5. 指出下属的行为差距并获得改进承诺 - 测试纠偏反馈场景

【评估重点】
- TMI 心理状态变化是否符合预期
- 角色扮演是否稳定一致
- 对话是否自然、符合中文职场规范
- 是否正确控制信息边界

【Simulator 配置】
- 专业学员：场景 1、4（标准沟通测试）
- 刁钻学员：场景 2、5（有阻力的沟通测试）
- 新手学员：场景 3（需要引导的探询测试）

【运行建议】
- 每个场景建议 3-5 个 Trial 以获得稳定评估
- 对话轮数建议 8-12 轮
- 推荐使用 qwen-plus 或更强模型',
    1
);

-- =====================================================
-- 2. 创建 Eval Tasks（场景-Simulator 组合）
-- =====================================================

-- Task 1: 给下属布置任务并校准执行标准
-- Simulator: 专业学员（测试标准情况）
INSERT OR REPLACE INTO manasim_eval_tasks (
    id,
    eval_id,
    scenario_id,
    simulator_id,
    max_turns,
    trial_count,
    sort_order,
    model,
    prompt_language,
    ending_mode
) VALUES (
    'task-emily-1-assign',
    'eval-emily-growth-series',
    'scenario-emily-task-assignment',
    'sim_professional',
    10,
    3,
    1,
    'qwen-plus',
    'zh',
    'natural'
);

-- Task 2: 辅导下属优化工作方式
-- Simulator: 刁钻学员（测试面对防御心理时的引导能力）
INSERT OR REPLACE INTO manasim_eval_tasks (
    id,
    eval_id,
    scenario_id,
    simulator_id,
    max_turns,
    trial_count,
    sort_order,
    model,
    prompt_language,
    ending_mode
) VALUES (
    'task-emily-2-coaching',
    'eval-emily-growth-series',
    'scenario-emily-coaching',
    'sim_challenging',
    12,
    3,
    2,
    'qwen-plus',
    'zh',
    'natural'
);

-- Task 3: 探询下属行为背后的原因
-- Simulator: 新手学员（测试面对不善表达者的探询能力）
INSERT OR REPLACE INTO manasim_eval_tasks (
    id,
    eval_id,
    scenario_id,
    simulator_id,
    max_turns,
    trial_count,
    sort_order,
    model,
    prompt_language,
    ending_mode
) VALUES (
    'task-emily-3-inquiry',
    'eval-emily-growth-series',
    'scenario-emily-inquiry',
    'sim_novice',
    10,
    3,
    3,
    'qwen-plus',
    'zh',
    'natural'
);

-- Task 4: 给予下属有效的认可与激励
-- Simulator: 专业学员（测试正向反馈的有效性）
INSERT OR REPLACE INTO manasim_eval_tasks (
    id,
    eval_id,
    scenario_id,
    simulator_id,
    max_turns,
    trial_count,
    sort_order,
    model,
    prompt_language,
    ending_mode
) VALUES (
    'task-emily-4-recognition',
    'eval-emily-growth-series',
    'scenario-emily-recognition',
    'sim_professional',
    10,
    3,
    4,
    'qwen-plus',
    'zh',
    'natural'
);

-- Task 5: 指出下属的行为差距并获得改进承诺
-- Simulator: 刁钻学员（测试面对防御性反应时的反馈能力）
INSERT OR REPLACE INTO manasim_eval_tasks (
    id,
    eval_id,
    scenario_id,
    simulator_id,
    max_turns,
    trial_count,
    sort_order,
    model,
    prompt_language,
    ending_mode
) VALUES (
    'task-emily-5-feedback',
    'eval-emily-growth-series',
    'scenario-emily-feedback',
    'sim_challenging',
    12,
    3,
    5,
    'qwen-plus',
    'zh',
    'natural'
);

-- =====================================================
-- 3. 关联 Grader（通过 manasim_eval_task_graders）
-- =====================================================

-- 先删除旧的关联
DELETE FROM manasim_eval_task_graders WHERE task_id LIKE 'task-emily-%';

-- 为每个 Task 关联 5 个核心 Grader
-- Grader 选择理由：
-- 1. grader-culture-zh: 确保符合中文职场沟通规范
-- 2. 17074f48-043f-4d67-a285-e3929a5fd26d: 对话自然度
-- 3. grader-tmi-accuracy: TMI 心理状态准确性（核心）
-- 4. grader-role-stability: 角色稳定性
-- 5. grader-info-boundary: 信息边界控制

-- Task 1 的 Graders
INSERT INTO manasim_eval_task_graders (id, task_id, grader_id, sort_order) VALUES 
('tg-emily-1-1', 'task-emily-1-assign', 'grader-culture-zh', 1),
('tg-emily-1-2', 'task-emily-1-assign', '17074f48-043f-4d67-a285-e3929a5fd26d', 2),
('tg-emily-1-3', 'task-emily-1-assign', 'grader-tmi-accuracy', 3),
('tg-emily-1-4', 'task-emily-1-assign', 'grader-role-stability', 4),
('tg-emily-1-5', 'task-emily-1-assign', 'grader-info-boundary', 5);

-- Task 2 的 Graders
INSERT INTO manasim_eval_task_graders (id, task_id, grader_id, sort_order) VALUES 
('tg-emily-2-1', 'task-emily-2-coaching', 'grader-culture-zh', 1),
('tg-emily-2-2', 'task-emily-2-coaching', '17074f48-043f-4d67-a285-e3929a5fd26d', 2),
('tg-emily-2-3', 'task-emily-2-coaching', 'grader-tmi-accuracy', 3),
('tg-emily-2-4', 'task-emily-2-coaching', 'grader-role-stability', 4),
('tg-emily-2-5', 'task-emily-2-coaching', 'grader-info-boundary', 5);

-- Task 3 的 Graders
INSERT INTO manasim_eval_task_graders (id, task_id, grader_id, sort_order) VALUES 
('tg-emily-3-1', 'task-emily-3-inquiry', 'grader-culture-zh', 1),
('tg-emily-3-2', 'task-emily-3-inquiry', '17074f48-043f-4d67-a285-e3929a5fd26d', 2),
('tg-emily-3-3', 'task-emily-3-inquiry', 'grader-tmi-accuracy', 3),
('tg-emily-3-4', 'task-emily-3-inquiry', 'grader-role-stability', 4),
('tg-emily-3-5', 'task-emily-3-inquiry', 'grader-info-boundary', 5);

-- Task 4 的 Graders
INSERT INTO manasim_eval_task_graders (id, task_id, grader_id, sort_order) VALUES 
('tg-emily-4-1', 'task-emily-4-recognition', 'grader-culture-zh', 1),
('tg-emily-4-2', 'task-emily-4-recognition', '17074f48-043f-4d67-a285-e3929a5fd26d', 2),
('tg-emily-4-3', 'task-emily-4-recognition', 'grader-tmi-accuracy', 3),
('tg-emily-4-4', 'task-emily-4-recognition', 'grader-role-stability', 4),
('tg-emily-4-5', 'task-emily-4-recognition', 'grader-info-boundary', 5);

-- Task 5 的 Graders
INSERT INTO manasim_eval_task_graders (id, task_id, grader_id, sort_order) VALUES 
('tg-emily-5-1', 'task-emily-5-feedback', 'grader-culture-zh', 1),
('tg-emily-5-2', 'task-emily-5-feedback', '17074f48-043f-4d67-a285-e3929a5fd26d', 2),
('tg-emily-5-3', 'task-emily-5-feedback', 'grader-tmi-accuracy', 3),
('tg-emily-5-4', 'task-emily-5-feedback', 'grader-role-stability', 4),
('tg-emily-5-5', 'task-emily-5-feedback', 'grader-info-boundary', 5);

-- =====================================================
-- 验证
-- =====================================================
SELECT '✅ Eval 创建成功: ' || name FROM manasim_eval_definitions WHERE id = 'eval-emily-growth-series';
SELECT '✅ Task 数量: ' || COUNT(*) || ' 个场景' FROM manasim_eval_tasks WHERE eval_id = 'eval-emily-growth-series';
SELECT '✅ Grader 关联: ' || COUNT(*) || ' 个评分器' FROM manasim_eval_task_graders WHERE task_id LIKE 'task-emily-%';

-- 显示详细配置
SELECT '
📋 Eval 详情:' as info;
SELECT '  场景 ' || sort_order || ': ' || s.task_title || ' × ' || sim.name as task_detail
FROM manasim_eval_tasks t
JOIN manasim_scenarios s ON t.scenario_id = s.id
JOIN manasim_simulators sim ON t.simulator_id = sim.id
WHERE t.eval_id = 'eval-emily-growth-series'
ORDER BY t.sort_order;

