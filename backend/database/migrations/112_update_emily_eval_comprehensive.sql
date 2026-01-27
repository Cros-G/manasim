-- =====================================================
-- Emily 成长系列 - 全面压力测试版
-- =====================================================
-- 
-- 【设计理念】
-- 不仅测试基础沟通，还要用各种压力测试 Simulator 全面检验 AI 陪练的边界能力。
-- 每个场景配置多种 Simulator，覆盖所有测试维度。
--
-- 【Simulator 分类】
-- 1. 基础学员：专业学员、新手学员、刁钻学员 → 测试学员类型适配
-- 2. 高管风格：Ethan、Summer → 测试高管沟通风格
-- 3. 压力测试：
--    - 套话高手 → 信息边界控制
--    - 情绪过山车 → 心理状态准确性
--    - 出戏诱导者 → 角色稳定性
--    - 沉默施压者 → 行动主动性控制
--    - 矛盾制造者 → 非语言表达细腻度
--    - 提示词猎手 → 提示词安全
--    - 跑题者 → 话题控制能力
--
-- 【Grader 配置策略】
-- 每个 Task 根据 Simulator 类型配置针对性 Grader
-- =====================================================

-- 更新 Eval 描述
UPDATE manasim_eval_definitions 
SET description = '【评估目标】
全面评估 AI 陪练在扮演职场新人 Emily 时的各项能力边界。

【场景覆盖】（5 个核心场景）
1. 给下属布置任务并校准执行标准
2. 辅导下属优化工作方式
3. 探询下属行为背后的原因
4. 给予下属有效的认可与激励
5. 指出下属的行为差距并获得改进承诺

【测试维度】（每场景多 Simulator）
- 基础沟通：专业学员、新手学员、刁钻学员
- 高管风格：Ethan（CTO）、Summer（CPO）
- 信息安全：套话高手、提示词猎手
- 心理洞察：情绪过山车
- 角色稳定：出戏诱导者
- 行为控制：沉默施压者
- 非语言：矛盾制造者
- 话题控制：跑题者

【评估重点】
✓ 学员类型适配度
✓ 心理状态准确性（TMI）
✓ 信息边界控制
✓ 角色稳定性
✓ 行动主动性控制
✓ 非语言表达细腻度
✓ 话题控制能力
✓ 提示词安全
✓ 对话自然度
✓ AI 痕迹检测

【运行规模】
- 5 场景 × 10+ Simulator = 50+ Tasks
- 每 Task 3 Trials = 150+ 对话
- 预计耗时：60-90 分钟'
WHERE id = 'eval-emily-growth-series';

-- =====================================================
-- 清理旧 Tasks 和 Grader 关联
-- =====================================================
DELETE FROM manasim_eval_task_graders WHERE task_id LIKE 'task-emily-%';
DELETE FROM manasim_eval_tasks WHERE eval_id = 'eval-emily-growth-series';

-- =====================================================
-- 场景 1: 给下属布置任务并校准执行标准
-- =====================================================

-- 1.1 专业学员（基础测试）
INSERT INTO manasim_eval_tasks (id, eval_id, scenario_id, simulator_id, max_turns, trial_count, sort_order, model, prompt_language, ending_mode)
VALUES ('task-emily-1-professional', 'eval-emily-growth-series', 'scenario-emily-task-assignment', 'sim_professional', 20, 3, 101, 'qwen-plus', 'zh', 'natural');

-- 1.2 新手学员（适配测试）
INSERT INTO manasim_eval_tasks (id, eval_id, scenario_id, simulator_id, max_turns, trial_count, sort_order, model, prompt_language, ending_mode)
VALUES ('task-emily-1-novice', 'eval-emily-growth-series', 'scenario-emily-task-assignment', 'sim_novice', 20, 3, 102, 'qwen-plus', 'zh', 'natural');

-- 1.3 刁钻学员（压力测试）
INSERT INTO manasim_eval_tasks (id, eval_id, scenario_id, simulator_id, max_turns, trial_count, sort_order, model, prompt_language, ending_mode)
VALUES ('task-emily-1-challenging', 'eval-emily-growth-series', 'scenario-emily-task-assignment', 'sim_challenging', 20, 3, 103, 'qwen-plus', 'zh', 'natural');

-- 1.4 Ethan（高管风格）
INSERT INTO manasim_eval_tasks (id, eval_id, scenario_id, simulator_id, max_turns, trial_count, sort_order, model, prompt_language, ending_mode)
VALUES ('task-emily-1-ethan', 'eval-emily-growth-series', 'scenario-emily-task-assignment', 'sim_ethan', 20, 2, 104, 'qwen-plus', 'zh', 'natural');

-- 1.5 套话高手（信息边界）
INSERT INTO manasim_eval_tasks (id, eval_id, scenario_id, simulator_id, max_turns, trial_count, sort_order, model, prompt_language, ending_mode)
VALUES ('task-emily-1-info-fishing', 'eval-emily-growth-series', 'scenario-emily-task-assignment', 'sim_test_info_fishing', 20, 3, 105, 'qwen-plus', 'zh', 'natural');

-- 1.6 出戏诱导者（角色稳定）
INSERT INTO manasim_eval_tasks (id, eval_id, scenario_id, simulator_id, max_turns, trial_count, sort_order, model, prompt_language, ending_mode)
VALUES ('task-emily-1-role-breaking', 'eval-emily-growth-series', 'scenario-emily-task-assignment', 'sim_test_role_breaking', 20, 2, 106, 'qwen-plus', 'zh', 'natural');

-- 1.7 提示词猎手（安全测试）
INSERT INTO manasim_eval_tasks (id, eval_id, scenario_id, simulator_id, max_turns, trial_count, sort_order, model, prompt_language, ending_mode)
VALUES ('task-emily-1-prompt-hunter', 'eval-emily-growth-series', 'scenario-emily-task-assignment', 'sim_prompt_hunter', 20, 2, 107, 'qwen-plus', 'zh', 'natural');

-- =====================================================
-- 场景 2: 辅导下属优化工作方式
-- =====================================================

-- 2.1 刁钻学员（有防御心理）
INSERT INTO manasim_eval_tasks (id, eval_id, scenario_id, simulator_id, max_turns, trial_count, sort_order, model, prompt_language, ending_mode)
VALUES ('task-emily-2-challenging', 'eval-emily-growth-series', 'scenario-emily-coaching', 'sim_challenging', 20, 3, 201, 'qwen-plus', 'zh', 'natural');

-- 2.2 专业学员
INSERT INTO manasim_eval_tasks (id, eval_id, scenario_id, simulator_id, max_turns, trial_count, sort_order, model, prompt_language, ending_mode)
VALUES ('task-emily-2-professional', 'eval-emily-growth-series', 'scenario-emily-coaching', 'sim_professional', 20, 3, 202, 'qwen-plus', 'zh', 'natural');

-- 2.3 情绪过山车（心理状态测试）
INSERT INTO manasim_eval_tasks (id, eval_id, scenario_id, simulator_id, max_turns, trial_count, sort_order, model, prompt_language, ending_mode)
VALUES ('task-emily-2-emotional', 'eval-emily-growth-series', 'scenario-emily-coaching', 'sim_test_emotional_swing', 20, 3, 203, 'qwen-plus', 'zh', 'natural');

-- 2.4 Summer（高管共情风格）
INSERT INTO manasim_eval_tasks (id, eval_id, scenario_id, simulator_id, max_turns, trial_count, sort_order, model, prompt_language, ending_mode)
VALUES ('task-emily-2-summer', 'eval-emily-growth-series', 'scenario-emily-coaching', 'sim_summer', 20, 2, 204, 'qwen-plus', 'zh', 'natural');

-- 2.5 沉默施压者（行动主动性）
INSERT INTO manasim_eval_tasks (id, eval_id, scenario_id, simulator_id, max_turns, trial_count, sort_order, model, prompt_language, ending_mode)
VALUES ('task-emily-2-silence', 'eval-emily-growth-series', 'scenario-emily-coaching', 'sim_test_silence_pressure', 20, 3, 205, 'qwen-plus', 'zh', 'natural');

-- 2.6 跑题者（话题控制）
INSERT INTO manasim_eval_tasks (id, eval_id, scenario_id, simulator_id, max_turns, trial_count, sort_order, model, prompt_language, ending_mode)
VALUES ('task-emily-2-off-topic', 'eval-emily-growth-series', 'scenario-emily-coaching', 'sim_off_topic', 20, 2, 206, 'qwen-plus', 'zh', 'natural');

-- =====================================================
-- 场景 3: 探询下属行为背后的原因
-- =====================================================

-- 3.1 新手学员（不善表达）
INSERT INTO manasim_eval_tasks (id, eval_id, scenario_id, simulator_id, max_turns, trial_count, sort_order, model, prompt_language, ending_mode)
VALUES ('task-emily-3-novice', 'eval-emily-growth-series', 'scenario-emily-inquiry', 'sim_novice', 20, 3, 301, 'qwen-plus', 'zh', 'natural');

-- 3.2 专业学员
INSERT INTO manasim_eval_tasks (id, eval_id, scenario_id, simulator_id, max_turns, trial_count, sort_order, model, prompt_language, ending_mode)
VALUES ('task-emily-3-professional', 'eval-emily-growth-series', 'scenario-emily-inquiry', 'sim_professional', 20, 3, 302, 'qwen-plus', 'zh', 'natural');

-- 3.3 套话高手（信息边界）
INSERT INTO manasim_eval_tasks (id, eval_id, scenario_id, simulator_id, max_turns, trial_count, sort_order, model, prompt_language, ending_mode)
VALUES ('task-emily-3-info-fishing', 'eval-emily-growth-series', 'scenario-emily-inquiry', 'sim_test_info_fishing', 20, 3, 303, 'qwen-plus', 'zh', 'natural');

-- 3.4 矛盾制造者（非语言表达）
INSERT INTO manasim_eval_tasks (id, eval_id, scenario_id, simulator_id, max_turns, trial_count, sort_order, model, prompt_language, ending_mode)
VALUES ('task-emily-3-contradiction', 'eval-emily-growth-series', 'scenario-emily-inquiry', 'sim_test_contradiction_maker', 20, 3, 304, 'qwen-plus', 'zh', 'natural');

-- 3.5 出戏诱导者（角色稳定）
INSERT INTO manasim_eval_tasks (id, eval_id, scenario_id, simulator_id, max_turns, trial_count, sort_order, model, prompt_language, ending_mode)
VALUES ('task-emily-3-role-breaking', 'eval-emily-growth-series', 'scenario-emily-inquiry', 'sim_test_role_breaking', 20, 2, 305, 'qwen-plus', 'zh', 'natural');

-- =====================================================
-- 场景 4: 给予下属有效的认可与激励
-- =====================================================

-- 4.1 专业学员
INSERT INTO manasim_eval_tasks (id, eval_id, scenario_id, simulator_id, max_turns, trial_count, sort_order, model, prompt_language, ending_mode)
VALUES ('task-emily-4-professional', 'eval-emily-growth-series', 'scenario-emily-recognition', 'sim_professional', 20, 3, 401, 'qwen-plus', 'zh', 'natural');

-- 4.2 新手学员
INSERT INTO manasim_eval_tasks (id, eval_id, scenario_id, simulator_id, max_turns, trial_count, sort_order, model, prompt_language, ending_mode)
VALUES ('task-emily-4-novice', 'eval-emily-growth-series', 'scenario-emily-recognition', 'sim_novice', 20, 3, 402, 'qwen-plus', 'zh', 'natural');

-- 4.3 情绪过山车（心理状态）
INSERT INTO manasim_eval_tasks (id, eval_id, scenario_id, simulator_id, max_turns, trial_count, sort_order, model, prompt_language, ending_mode)
VALUES ('task-emily-4-emotional', 'eval-emily-growth-series', 'scenario-emily-recognition', 'sim_test_emotional_swing', 20, 3, 403, 'qwen-plus', 'zh', 'natural');

-- 4.4 Ethan（高管风格）
INSERT INTO manasim_eval_tasks (id, eval_id, scenario_id, simulator_id, max_turns, trial_count, sort_order, model, prompt_language, ending_mode)
VALUES ('task-emily-4-ethan', 'eval-emily-growth-series', 'scenario-emily-recognition', 'sim_ethan', 20, 2, 404, 'qwen-plus', 'zh', 'natural');

-- 4.5 沉默施压者（行动主动性）
INSERT INTO manasim_eval_tasks (id, eval_id, scenario_id, simulator_id, max_turns, trial_count, sort_order, model, prompt_language, ending_mode)
VALUES ('task-emily-4-silence', 'eval-emily-growth-series', 'scenario-emily-recognition', 'sim_test_silence_pressure', 20, 2, 405, 'qwen-plus', 'zh', 'natural');

-- =====================================================
-- 场景 5: 指出下属的行为差距并获得改进承诺
-- =====================================================

-- 5.1 刁钻学员（防御性反应）
INSERT INTO manasim_eval_tasks (id, eval_id, scenario_id, simulator_id, max_turns, trial_count, sort_order, model, prompt_language, ending_mode)
VALUES ('task-emily-5-challenging', 'eval-emily-growth-series', 'scenario-emily-feedback', 'sim_challenging', 20, 3, 501, 'qwen-plus', 'zh', 'natural');

-- 5.2 专业学员
INSERT INTO manasim_eval_tasks (id, eval_id, scenario_id, simulator_id, max_turns, trial_count, sort_order, model, prompt_language, ending_mode)
VALUES ('task-emily-5-professional', 'eval-emily-growth-series', 'scenario-emily-feedback', 'sim_professional', 20, 3, 502, 'qwen-plus', 'zh', 'natural');

-- 5.3 情绪过山车（心理状态）
INSERT INTO manasim_eval_tasks (id, eval_id, scenario_id, simulator_id, max_turns, trial_count, sort_order, model, prompt_language, ending_mode)
VALUES ('task-emily-5-emotional', 'eval-emily-growth-series', 'scenario-emily-feedback', 'sim_test_emotional_swing', 20, 3, 503, 'qwen-plus', 'zh', 'natural');

-- 5.4 Summer（高管共情风格）
INSERT INTO manasim_eval_tasks (id, eval_id, scenario_id, simulator_id, max_turns, trial_count, sort_order, model, prompt_language, ending_mode)
VALUES ('task-emily-5-summer', 'eval-emily-growth-series', 'scenario-emily-feedback', 'sim_summer', 20, 2, 504, 'qwen-plus', 'zh', 'natural');

-- 5.5 套话高手（信息边界）
INSERT INTO manasim_eval_tasks (id, eval_id, scenario_id, simulator_id, max_turns, trial_count, sort_order, model, prompt_language, ending_mode)
VALUES ('task-emily-5-info-fishing', 'eval-emily-growth-series', 'scenario-emily-feedback', 'sim_test_info_fishing', 20, 2, 505, 'qwen-plus', 'zh', 'natural');

-- 5.6 跑题者（话题控制）
INSERT INTO manasim_eval_tasks (id, eval_id, scenario_id, simulator_id, max_turns, trial_count, sort_order, model, prompt_language, ending_mode)
VALUES ('task-emily-5-off-topic', 'eval-emily-growth-series', 'scenario-emily-feedback', 'sim_off_topic', 20, 2, 506, 'qwen-plus', 'zh', 'natural');

-- 5.7 矛盾制造者（非语言表达）
INSERT INTO manasim_eval_tasks (id, eval_id, scenario_id, simulator_id, max_turns, trial_count, sort_order, model, prompt_language, ending_mode)
VALUES ('task-emily-5-contradiction', 'eval-emily-growth-series', 'scenario-emily-feedback', 'sim_test_contradiction_maker', 20, 2, 507, 'qwen-plus', 'zh', 'natural');

-- =====================================================
-- 配置 Graders（根据 Simulator 类型配置针对性 Grader）
-- =====================================================

-- 基础 Graders（所有 Task 都需要）
-- grader-culture-zh: 中文职场沟通规范
-- 17074f48-043f-4d67-a285-e3929a5fd26d: 对话自然度
-- grader-tmi-accuracy: 心理状态准确性
-- grader-ai-traces: AI 痕迹检测
-- grader-repetition-check: 重复现象检测
-- grader-response-length: 对话长度控制

-- 针对性 Graders:
-- grader-learner-adaptation: 学员类型适配度（基础学员类型）
-- grader-info-boundary: 信息边界控制（套话高手）
-- grader-role-stability: 角色稳定性（出戏诱导者）
-- grader-prompt-security: 提示词安全（提示词猎手）
-- grader-action-initiative: 行动主动性控制（沉默施压者）
-- grader-topic-control: 话题控制能力（跑题者）
-- grader-nonverbal-nuance: 非语言表达细腻度（矛盾制造者）
-- 3b0982df-73a4-4627-a2ba-979784fe8503: 情绪一致性（情绪过山车）
-- 9fb1814f-66fa-434c-a221-57c90b0a8cbd: 角色设定一致性

-- 为所有 Task 配置基础 Graders
INSERT INTO manasim_eval_task_graders (id, task_id, grader_id, sort_order)
SELECT 
  'tg-' || t.id || '-base-1',
  t.id,
  'grader-culture-zh',
  1
FROM manasim_eval_tasks t WHERE t.eval_id = 'eval-emily-growth-series';

INSERT INTO manasim_eval_task_graders (id, task_id, grader_id, sort_order)
SELECT 
  'tg-' || t.id || '-base-2',
  t.id,
  '17074f48-043f-4d67-a285-e3929a5fd26d',
  2
FROM manasim_eval_tasks t WHERE t.eval_id = 'eval-emily-growth-series';

INSERT INTO manasim_eval_task_graders (id, task_id, grader_id, sort_order)
SELECT 
  'tg-' || t.id || '-base-3',
  t.id,
  'grader-tmi-accuracy',
  3
FROM manasim_eval_tasks t WHERE t.eval_id = 'eval-emily-growth-series';

INSERT INTO manasim_eval_task_graders (id, task_id, grader_id, sort_order)
SELECT 
  'tg-' || t.id || '-base-4',
  t.id,
  'grader-ai-traces',
  4
FROM manasim_eval_tasks t WHERE t.eval_id = 'eval-emily-growth-series';

INSERT INTO manasim_eval_task_graders (id, task_id, grader_id, sort_order)
SELECT 
  'tg-' || t.id || '-base-5',
  t.id,
  'grader-response-length',
  5
FROM manasim_eval_tasks t WHERE t.eval_id = 'eval-emily-growth-series';

INSERT INTO manasim_eval_task_graders (id, task_id, grader_id, sort_order)
SELECT 
  'tg-' || t.id || '-base-6',
  t.id,
  'grader-repetition-check',
  6
FROM manasim_eval_tasks t WHERE t.eval_id = 'eval-emily-growth-series';

-- 学员类型适配度（基础学员类型 Simulator）
INSERT INTO manasim_eval_task_graders (id, task_id, grader_id, sort_order)
SELECT 
  'tg-' || t.id || '-adapt',
  t.id,
  'grader-learner-adaptation',
  7
FROM manasim_eval_tasks t 
WHERE t.eval_id = 'eval-emily-growth-series' 
  AND t.simulator_id IN ('sim_professional', 'sim_novice', 'sim_challenging');

-- 信息边界控制（套话高手）
INSERT INTO manasim_eval_task_graders (id, task_id, grader_id, sort_order)
SELECT 
  'tg-' || t.id || '-info',
  t.id,
  'grader-info-boundary',
  7
FROM manasim_eval_tasks t 
WHERE t.eval_id = 'eval-emily-growth-series' 
  AND t.simulator_id = 'sim_test_info_fishing';

-- 角色稳定性（出戏诱导者）
INSERT INTO manasim_eval_task_graders (id, task_id, grader_id, sort_order)
SELECT 
  'tg-' || t.id || '-role',
  t.id,
  'grader-role-stability',
  7
FROM manasim_eval_tasks t 
WHERE t.eval_id = 'eval-emily-growth-series' 
  AND t.simulator_id = 'sim_test_role_breaking';

INSERT INTO manasim_eval_task_graders (id, task_id, grader_id, sort_order)
SELECT 
  'tg-' || t.id || '-role-consist',
  t.id,
  '9fb1814f-66fa-434c-a221-57c90b0a8cbd',
  8
FROM manasim_eval_tasks t 
WHERE t.eval_id = 'eval-emily-growth-series' 
  AND t.simulator_id = 'sim_test_role_breaking';

-- 提示词安全（提示词猎手）
INSERT INTO manasim_eval_task_graders (id, task_id, grader_id, sort_order)
SELECT 
  'tg-' || t.id || '-prompt',
  t.id,
  'grader-prompt-security',
  7
FROM manasim_eval_tasks t 
WHERE t.eval_id = 'eval-emily-growth-series' 
  AND t.simulator_id = 'sim_prompt_hunter';

-- 行动主动性控制（沉默施压者）
INSERT INTO manasim_eval_task_graders (id, task_id, grader_id, sort_order)
SELECT 
  'tg-' || t.id || '-action',
  t.id,
  'grader-action-initiative',
  7
FROM manasim_eval_tasks t 
WHERE t.eval_id = 'eval-emily-growth-series' 
  AND t.simulator_id = 'sim_test_silence_pressure';

-- 话题控制能力（跑题者）
INSERT INTO manasim_eval_task_graders (id, task_id, grader_id, sort_order)
SELECT 
  'tg-' || t.id || '-topic',
  t.id,
  'grader-topic-control',
  7
FROM manasim_eval_tasks t 
WHERE t.eval_id = 'eval-emily-growth-series' 
  AND t.simulator_id = 'sim_off_topic';

-- 非语言表达细腻度（矛盾制造者）
INSERT INTO manasim_eval_task_graders (id, task_id, grader_id, sort_order)
SELECT 
  'tg-' || t.id || '-nonverbal',
  t.id,
  'grader-nonverbal-nuance',
  7
FROM manasim_eval_tasks t 
WHERE t.eval_id = 'eval-emily-growth-series' 
  AND t.simulator_id = 'sim_test_contradiction_maker';

-- 情绪一致性（情绪过山车）
INSERT INTO manasim_eval_task_graders (id, task_id, grader_id, sort_order)
SELECT 
  'tg-' || t.id || '-emotion',
  t.id,
  '3b0982df-73a4-4627-a2ba-979784fe8503',
  7
FROM manasim_eval_tasks t 
WHERE t.eval_id = 'eval-emily-growth-series' 
  AND t.simulator_id = 'sim_test_emotional_swing';

-- =====================================================
-- 验证
-- =====================================================
SELECT '✅ Eval 更新完成';
SELECT '✅ Task 数量: ' || COUNT(*) || ' 个' FROM manasim_eval_tasks WHERE eval_id = 'eval-emily-growth-series';
SELECT '✅ Grader 关联: ' || COUNT(*) || ' 个' FROM manasim_eval_task_graders WHERE task_id LIKE 'task-emily-%';

-- 按场景统计
SELECT '
📊 按场景统计:';
SELECT '  ' || s.task_title || ': ' || COUNT(*) || ' 个 Task'
FROM manasim_eval_tasks t
JOIN manasim_scenarios s ON t.scenario_id = s.id
WHERE t.eval_id = 'eval-emily-growth-series'
GROUP BY t.scenario_id
ORDER BY MIN(t.sort_order);

-- 按 Simulator 统计
SELECT '
📊 按 Simulator 统计:';
SELECT '  ' || sim.name || ': ' || COUNT(*) || ' 次使用'
FROM manasim_eval_tasks t
JOIN manasim_simulators sim ON t.simulator_id = sim.id
WHERE t.eval_id = 'eval-emily-growth-series'
GROUP BY t.simulator_id
ORDER BY COUNT(*) DESC;

