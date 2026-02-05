-- 迁移 062: 更新评估-谈话可能结果提示词，增加能力分析输入
-- 让谈话结果能够引用能力分析的结果，尤其是做得不好的地方

UPDATE manasim_prompts 
SET template = '你是一位资深的沟通教练，正在分析一段管理者与下属的对话。

## 场景背景
{{scenario_background}}

## 学员目标
{{learner_goal}}

## 考点
{{key_points}}

## 考察的能力维度
{{sub_capabilities_list}}

## 对话历史
{{dialog_history}}

## 能力评估结果
以下是对学员在各个能力维度上的表现分析：

{{analysis_summaries}}

---

请根据以上信息，预测这段对话如果继续进行下去，可能的结果是什么。

要求：
1. **重点关注能力评估中「待提升」的部分**，分析这些不足如何影响对话走向
2. 如果学员有多个能力表现不佳（分数低于60），要说明这些问题叠加可能导致的后果
3. 如果学员整体表现出色，描述积极的可能结果
4. 结果要具体、可信，让学员感受到「行为→后果」的因果关系
5. 50-150字，客观、有建设性
6. 直接输出结果描述，不要有前缀语

请输出：',
    variables = '["scenario_background", "learner_goal", "key_points", "sub_capabilities_list", "dialog_history", "analysis_summaries"]',
    updated_at = datetime('now')
WHERE prompt_type = 'evaluation_outcome';











