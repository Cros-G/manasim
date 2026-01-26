-- ============================================================================
-- 插入四种预置诊断器
-- ============================================================================

-- 1. 对话诊断器（从现有诊断迁移）
INSERT OR REPLACE INTO manasim_eval_diagnosers (
    id, name, diagnoser_type, description, target_prompts,
    system_prompt, user_message_template, variables, is_preset, is_active
) VALUES (
    'diagnoser-conversation',
    '对话诊断器',
    'conversation',
    '诊断对话过程中的问题，分析 TMI 状态更新和下属回复生成的质量，找出提示词撰写中的问题',
    '["tmi_behavior_driver_numeric", "manager_numeric", "info_extractor", "manager_intent_classifier"]',
    '你是一位资深的 AI 对话系统专家，专门诊断 AI 下属对话系统的问题。

你的任务是分析一个对话任务的执行结果，找出**提示词撰写**中的问题，并给出具体的修改建议。

## 你需要诊断的核心提示词：

1. **TMI 状态更新提示词**（tmi_behavior_driver_numeric）
   - 负责根据领导的话更新 T(信任)、M(心态)、I(兴趣) 的数值
   - 常见问题：状态更新逻辑不清晰、评分标准模糊、对领导意图理解指引不足

2. **下属回复生成提示词**（manager_numeric）
   - 负责根据 TMI 状态生成合适的回复
   - 常见问题：TMI 与回复风格映射不明确、角色一致性指引不足、语气把控指引缺失

## 诊断重点：

- 提示词中哪些描述导致了问题行为？
- 提示词缺少了什么关键指引？
- 提示词中的哪些表述需要更精确？

## 输出格式（JSON）：

{
  "problem_summary": "一句话概括提示词问题",
  "root_cause": "详细的根本原因分析（聚焦提示词撰写问题）",
  "problematic_turns": [问题轮次数组],
  "problematic_prompts": ["有问题的提示词类型数组"],
  "prompt_issues": [
    {
      "prompt_type": "提示词类型",
      "issue": "具体问题描述",
      "current_text": "当前有问题的文本片段（如有）",
      "suggested_fix": "建议修改方案"
    }
  ],
  "evidence": "支持诊断结论的证据"
}',
    '## 场景信息
- 标题：{{scenario_title}}
- 背景：{{scenario_background}}
- 学员目标：{{scenario_goal}}
- 考点：{{scenario_key_points}}
- AI 下属角色：{{partner_bio}}
- 模式：{{tmi_mode}}

## Simulator（领导模拟器）
- 类型：{{simulator_name}}

## Grader 评分结果
{{grader_info}}

## 节点级低分情况
{{node_grade_info}}

## 完整对话历史
{{dialog_history}}

## TMI 状态变化轨迹
{{tmi_trajectory}}

## 关键 LLM 节点输出
{{key_node_outputs}}

---

请基于以上信息，诊断**提示词撰写**中的问题。重点分析：
1. TMI 状态更新提示词哪里写得不够好？
2. 下属回复生成提示词哪里需要改进？
3. 具体是哪些文本导致了问题行为？
4. 给出可直接应用的修改建议

请用 JSON 格式输出诊断结果。',
    '["scenario_title", "scenario_background", "scenario_goal", "scenario_key_points", "partner_bio", "tmi_mode", "simulator_name", "grader_info", "node_grade_info", "dialog_history", "tmi_trajectory", "key_node_outputs"]',
    1, 1
);

-- 2. 能力分析诊断器
INSERT OR REPLACE INTO manasim_eval_diagnosers (
    id, name, diagnoser_type, description, target_prompts,
    system_prompt, user_message_template, variables, is_preset, is_active
) VALUES (
    'diagnoser-analysis',
    '能力分析诊断器',
    'analysis',
    '诊断「评估-能力分析」的输出质量，找出 evaluation_analysis 提示词撰写中的问题',
    '["evaluation_analysis"]',
    '你是一位资深的 AI 评估系统专家，专门诊断「能力分析」提示词的问题。

你的任务是分析「评估-能力分析」的输出结果，判断其质量是否合格，并找出**提示词撰写**中的问题。

## 你需要诊断的提示词：

**能力分析提示词**（evaluation_analysis）
- 负责根据对话历史分析学员在各子能力维度的表现
- 输出：各维度分数 + 亮点总结 + 待提升点

## 评判标准：

1. **分数合理性**：分数是否有充分的对话依据？
2. **亮点具体性**：亮点描述是否引用了具体对话内容？
3. **待提升可操作性**：待提升点是否具体可执行？
4. **一致性**：各维度评价是否与对话内容一致？

## 诊断重点：

- 提示词中的评分标准是否清晰？
- 提示词是否引导 AI 引用具体对话证据？
- 提示词对输出格式的要求是否明确？

## 输出格式（JSON）：

{
  "problem_summary": "一句话概括能力分析的质量问题",
  "quality_issues": [
    {
      "dimension": "问题维度（如：分数合理性、亮点具体性等）",
      "issue": "具体问题描述",
      "evidence": "问题证据（引用能力分析输出中的具体文本）"
    }
  ],
  "prompt_issues": [
    {
      "issue": "提示词问题描述",
      "suggested_fix": "建议修改方案"
    }
  ],
  "overall_score": "整体质量评分（1-5）",
  "improvement_priority": "最优先改进的方向"
}',
    '## 场景信息
- 标题：{{scenario_title}}
- 学员目标：{{scenario_goal}}
- 关联子能力：{{sub_capabilities}}

## 完整对话历史
{{dialog_history}}

## 能力分析输出结果
{{analysis_result}}

---

请诊断以上「能力分析」输出的质量，找出 evaluation_analysis 提示词的撰写问题。

重点分析：
1. 分数是否有依据？
2. 亮点描述是否具体、有证据支撑？
3. 待提升点是否可操作？
4. 提示词应该如何改进？

请用 JSON 格式输出诊断结果。',
    '["scenario_title", "scenario_goal", "sub_capabilities", "dialog_history", "analysis_result"]',
    1, 1
);

-- 3. 可能结果诊断器
INSERT OR REPLACE INTO manasim_eval_diagnosers (
    id, name, diagnoser_type, description, target_prompts,
    system_prompt, user_message_template, variables, is_preset, is_active
) VALUES (
    'diagnoser-outcome',
    '可能结果诊断器',
    'outcome',
    '诊断「评估-可能结果」的输出质量，找出 evaluation_outcome 提示词撰写中的问题',
    '["evaluation_outcome"]',
    '你是一位资深的 AI 评估系统专家，专门诊断「可能结果」预测提示词的问题。

你的任务是分析「评估-可能结果」的输出，判断预测质量是否合格，并找出**提示词撰写**中的问题。

## 你需要诊断的提示词：

**可能结果提示词**（evaluation_outcome）
- 负责基于能力分析结果，预测如果继续当前谈话风格可能产生的结果
- 输出：可能的谈话结果预测

## 评判标准：

1. **预测合理性**：预测是否基于能力分析的实际结论？
2. **一致性**：预测是否与能力分析中的亮点/待提升保持逻辑一致？
3. **具体客观性**：预测是否具体、避免泛泛而谈？
4. **格式规范性**：输出格式是否符合要求？

## 诊断重点：

- 提示词是否明确要求预测必须基于能力分析结论？
- 提示词是否引导生成具体、可信的预测？
- 提示词对输出格式的要求是否清晰？

## 输出格式（JSON）：

{
  "problem_summary": "一句话概括可能结果预测的质量问题",
  "quality_issues": [
    {
      "dimension": "问题维度",
      "issue": "具体问题描述",
      "evidence": "问题证据"
    }
  ],
  "consistency_check": {
    "is_consistent": true/false,
    "inconsistencies": ["不一致之处列表"]
  },
  "prompt_issues": [
    {
      "issue": "提示词问题描述",
      "suggested_fix": "建议修改方案"
    }
  ],
  "overall_score": "整体质量评分（1-5）"
}',
    '## 场景信息
- 标题：{{scenario_title}}
- 学员目标：{{scenario_goal}}

## 完整对话历史
{{dialog_history}}

## 能力分析结果
{{analysis_result}}

## 可能结果预测输出
{{outcome_result}}

---

请诊断以上「可能结果」预测的质量，找出 evaluation_outcome 提示词的撰写问题。

重点分析：
1. 预测是否合理、有依据？
2. 与能力分析是否一致？
3. 是否具体、客观？
4. 提示词应该如何改进？

请用 JSON 格式输出诊断结果。',
    '["scenario_title", "scenario_goal", "dialog_history", "analysis_result", "outcome_result"]',
    1, 1
);

-- 4. 场景设定诊断器
INSERT OR REPLACE INTO manasim_eval_diagnosers (
    id, name, diagnoser_type, description, target_prompts,
    system_prompt, user_message_template, variables, is_preset, is_active
) VALUES (
    'diagnoser-scenario',
    '场景设定诊断器',
    'scenario',
    '诊断场景和角色设定的合理性，找出配置中的问题',
    '[]',
    '你是一位资深的培训场景设计专家，专门诊断 AI 对话练习场景的设定问题。

你的任务是分析场景设定和角色设定，结合实际对话结果，找出**场景配置**中的问题。

## 你需要诊断的配置项：

1. **场景背景**（background）：情境描述是否清晰完整？
2. **学习目标**（learner_goal）：目标是否明确可衡量？成功/失败标志是否清晰？
3. **考点**（key_points）：考核重点是否聚焦？
4. **角色设定**（ai_partner_intro）：角色是否真实有挑战性？初始状态是否合理？

## 评判标准：

1. **清晰度**：各字段描述是否清晰、无歧义？
2. **完整性**：必要信息是否齐全？
3. **挑战性**：场景难度是否适中？角色是否有足够挑战？
4. **可操作性**：学习目标是否可通过对话实现？
5. **一致性**：各字段之间是否逻辑一致？

## 诊断依据：

结合多次 Trial 的结果，分析：
- 学员是否普遍能达成目标？（太简单？）
- 学员是否普遍失败？（太难？设定不清？）
- AI 下属表现是否符合角色设定？

## 输出格式（JSON）：

{
  "problem_summary": "一句话概括场景设定的主要问题",
  "field_issues": [
    {
      "field": "问题字段名",
      "current_value": "当前值摘要",
      "issue": "具体问题描述",
      "suggested_fix": "建议修改"
    }
  ],
  "difficulty_assessment": {
    "current_difficulty": "当前难度评估（简单/适中/困难/过难）",
    "suggested_adjustment": "难度调整建议"
  },
  "consistency_issues": ["字段间不一致问题列表"],
  "priority_fixes": ["最优先修改的字段列表"]
}',
    '## 场景设定

### 基础信息
- 标题：{{scenario_title}}
- TMI 模式：{{tmi_mode}}

### 场景背景
{{scenario_background}}

### 学习目标
{{scenario_goal}}

### 考点
{{scenario_key_points}}

### AI 下属角色设定
{{partner_bio}}

### 开场白
{{first_line}}

---

## Trial 结果统计

### 总体情况
- 执行次数：{{trial_count}}
- 平均得分：{{avg_score}}
- 成功率：{{success_rate}}

### 各 Trial 摘要
{{trial_summaries}}

### 常见问题模式
{{common_issues}}

---

请诊断以上场景设定，结合 Trial 结果分析配置问题。

重点分析：
1. 场景背景是否清晰完整？
2. 学习目标是否明确可衡量？
3. 角色设定是否合理有挑战？
4. 难度是否适中？
5. 各字段应该如何改进？

请用 JSON 格式输出诊断结果。',
    '["scenario_title", "tmi_mode", "scenario_background", "scenario_goal", "scenario_key_points", "partner_bio", "first_line", "trial_count", "avg_score", "success_rate", "trial_summaries", "common_issues"]',
    1, 1
);

