-- 为 manasim_prompts 表添加 user_message_template 字段
-- 用于存储诊断等需要同时定义 system prompt 和 user message 的提示词

-- 添加 user_message_template 列
ALTER TABLE manasim_prompts ADD COLUMN user_message_template TEXT DEFAULT NULL;

-- 更新中文诊断提示词的 user_message_template
UPDATE manasim_prompts 
SET user_message_template = '## 场景信息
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

请基于以上信息，诊断这个对话任务中的问题。重点分析：
1. TMI 状态更新是否合理？
2. AI 下属的回复是否符合角色设定和 TMI 状态？
3. 哪些轮次出现了明显问题？
4. 问题的根本原因是什么？
5. 如何改进相关的提示词？

请用 JSON 格式输出诊断结果。'
WHERE prompt_type = 'diagnosis' AND language = 'zh';

-- 更新英文诊断提示词的 user_message_template
UPDATE manasim_prompts 
SET user_message_template = '## Scenario Information
- Title: {{scenario_title}}
- Background: {{scenario_background}}
- Learner Goal: {{scenario_goal}}
- Key Points: {{scenario_key_points}}
- AI Subordinate Role: {{partner_bio}}
- Mode: {{tmi_mode}}

## Simulator (Leader Simulator)
- Type: {{simulator_name}}

## Grader Results
{{grader_info}}

## Low-Score Node Grades
{{node_grade_info}}

## Complete Dialog History
{{dialog_history}}

## TMI State Trajectory
{{tmi_trajectory}}

## Key LLM Node Outputs
{{key_node_outputs}}

---

Based on the above information, diagnose the problems in this conversation task. Focus on:
1. Is the TMI state update reasonable?
2. Does the AI subordinate''s response match the role setting and TMI state?
3. Which turns have obvious problems?
4. What is the root cause?
5. How to improve the related prompts?

Please output diagnosis results in JSON format.'
WHERE prompt_type = 'diagnosis' AND language = 'en';

-- 更新变量列表
UPDATE manasim_prompts 
SET variables = '["scenario_title", "scenario_background", "scenario_goal", "scenario_key_points", "partner_bio", "tmi_mode", "simulator_name", "grader_info", "node_grade_info", "dialog_history", "tmi_trajectory", "key_node_outputs"]'
WHERE prompt_type = 'diagnosis';

