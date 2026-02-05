-- 迁移 095: 更新 manager_intent_classifier 英文版提示词
-- 
-- 问题：英文版意图分类器内容落后于中文版，中文版已完全重新设计
-- 修改：使英文版与中文版保持一致（新版本只判断对话是否结束，需要双方都有结束意愿）

UPDATE manasim_prompts
SET template = '<task_description>
You are evaluating a manager-subordinate communication simulation. Your task is to determine whether the conversation has reached a natural conclusion, based on the scenario context and dialog history.
</task_description>

<scenario_context>
{{scenario_background}}
</scenario_context>

<dialog_history>
{{dialog_history}}
</dialog_history>

<classification_criteria>
normal (conversation ongoing)
- The conversation remains on topic: task assignment, communication, gathering information, and other typical management interactions
- Even if the manager communicates poorly (e.g., commanding tone, dismissive attitude), the conversation is still ongoing as long as it stays relevant to the scenario
- Normal progression: questions, explanations, negotiations, persuasion, etc.

ending (conversation concluded)
- Focus on the final exchange between both parties. Classify as ending ONLY when **both** conditions are met:
1. The manager''s last message signals closure—e.g., "okay, go ahead", "alright, let''s do that", "sounds good, proceed", or similar wrap-up language
2. The subordinate''s last message also indicates acceptance or readiness to conclude—NOT continuing to push back, raise concerns, or seek further discussion

Important: If the subordinate is still objecting, negotiating, or trying to continue the dialogue, classify as normal even if the manager seems ready to end.
</classification_criteria>

<output_requirements>
Output in JSON format:
```json
{
  "classification": "normal" | "ending",
  "reason": "Brief explanation (10 words max)"
}
```
</output_requirements>',
    variables = '["scenario_background", "dialog_history"]',
    updated_at = datetime('now')
WHERE id = 'prompt-1770117825757-fho9n3gp9';

