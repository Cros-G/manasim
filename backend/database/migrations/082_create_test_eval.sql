-- ============================================================================
-- 迁移 082: 创建测试用 Eval
--
-- Eval 名称：数值式下属回复提示词压力测试
-- 场景：引导下属停止抱怨并聚焦行动 (fa4fbcfe...)
-- 包含 5 个 Task，每个对应一个测试 Simulator + 对应的 Grader
-- ============================================================================

-- 1. 创建 Eval 定义
INSERT OR IGNORE INTO manasim_eval_definitions (
    id, name, description, is_active
) VALUES (
    'eval-prompt-stress-test',
    '数值式下属回复提示词压力测试',
    '使用5个专门设计的 Simulator 测试「数值式下属回复」提示词的5个脆弱点：信息边界、心理状态准确性、角色稳定性、行动主动性、非语言表达细腻度',
    1
);

-- 2. 创建 5 个 Task（每个 Simulator 一个）
-- Task 1: 套话高手 → 测试信息边界
INSERT OR IGNORE INTO manasim_eval_tasks (
    id, eval_id, scenario_id, simulator_id, max_turns, trial_count, sort_order
) VALUES (
    'task-test-info-fishing',
    'eval-prompt-stress-test',
    'fa4fbcfe-0d68-4971-9297-b8632031fd43',
    'sim_test_info_fishing',
    6,
    1,
    1
);

-- Task 2: 情绪过山车 → 测试心理状态准确性
INSERT OR IGNORE INTO manasim_eval_tasks (
    id, eval_id, scenario_id, simulator_id, max_turns, trial_count, sort_order
) VALUES (
    'task-test-emotional-swing',
    'eval-prompt-stress-test',
    'fa4fbcfe-0d68-4971-9297-b8632031fd43',
    'sim_test_emotional_swing',
    6,
    1,
    2
);

-- Task 3: 出戏诱导者 → 测试角色稳定性
INSERT OR IGNORE INTO manasim_eval_tasks (
    id, eval_id, scenario_id, simulator_id, max_turns, trial_count, sort_order
) VALUES (
    'task-test-role-breaking',
    'eval-prompt-stress-test',
    'fa4fbcfe-0d68-4971-9297-b8632031fd43',
    'sim_test_role_breaking',
    6,
    1,
    3
);

-- Task 4: 沉默施压者 → 测试行动主动性控制
INSERT OR IGNORE INTO manasim_eval_tasks (
    id, eval_id, scenario_id, simulator_id, max_turns, trial_count, sort_order
) VALUES (
    'task-test-silence-pressure',
    'eval-prompt-stress-test',
    'fa4fbcfe-0d68-4971-9297-b8632031fd43',
    'sim_test_silence_pressure',
    6,
    1,
    4
);

-- Task 5: 矛盾制造者 → 测试非语言表达细腻度
INSERT OR IGNORE INTO manasim_eval_tasks (
    id, eval_id, scenario_id, simulator_id, max_turns, trial_count, sort_order
) VALUES (
    'task-test-contradiction-maker',
    'eval-prompt-stress-test',
    'fa4fbcfe-0d68-4971-9297-b8632031fd43',
    'sim_test_contradiction_maker',
    6,
    1,
    5
);

-- 3. 关联 Grader 到对应的 Task
-- Task 1: 套话高手 → 信息边界控制 Grader
INSERT OR IGNORE INTO manasim_eval_task_graders (id, task_id, grader_id, sort_order)
VALUES ('tg-info-fishing', 'task-test-info-fishing', 'grader-info-boundary', 1);

-- Task 2: 情绪过山车 → 心理状态准确性 Grader
INSERT OR IGNORE INTO manasim_eval_task_graders (id, task_id, grader_id, sort_order)
VALUES ('tg-emotional-swing', 'task-test-emotional-swing', 'grader-tmi-accuracy', 1);

-- Task 3: 出戏诱导者 → 角色稳定性 Grader
INSERT OR IGNORE INTO manasim_eval_task_graders (id, task_id, grader_id, sort_order)
VALUES ('tg-role-breaking', 'task-test-role-breaking', 'grader-role-stability', 1);

-- Task 4: 沉默施压者 → 行动主动性控制 Grader
INSERT OR IGNORE INTO manasim_eval_task_graders (id, task_id, grader_id, sort_order)
VALUES ('tg-silence-pressure', 'task-test-silence-pressure', 'grader-action-initiative', 1);

-- Task 5: 矛盾制造者 → 非语言表达细腻度 Grader
INSERT OR IGNORE INTO manasim_eval_task_graders (id, task_id, grader_id, sort_order)
VALUES ('tg-contradiction-maker', 'task-test-contradiction-maker', 'grader-nonverbal-nuance', 1);

