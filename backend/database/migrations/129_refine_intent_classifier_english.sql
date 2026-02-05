-- 优化经理意图分类器英文提示词：与中文版结构对齐，表达更地道

UPDATE manasim_prompts
SET template = '<task_description>
Based on the scenario context and dialog history, determine whether the conversation has ended.
</task_description>

<scenario_context>
{{scenario_background}}
</scenario_context>

<dialog_history>
{{dialog_history}}
</dialog_history>

<classification_criteria>
normal
- The message relates to the scenario: task assignment, communication, gathering information, or other typical management activities
- Even if expressed poorly (e.g., pushy commands, dismissive tone), it still counts as normal as long as it stays on topic
- Normal conversation flow: questions, explanations, persuasion, etc.

ending
- Focus on what the manager and subordinate each said last. Classify as ending ONLY when **both** conditions are met:
1. The manager''s last message clearly signals wrapping up or saying goodbye (e.g., "okay, go ahead", "alright, that''s all", "sounds good, let''s do that")
2. The subordinate''s last message also shows willingness to end (NOT continuing to argue or push for more discussion)

If the subordinate is still objecting or trying to continue, classify as normal even if the manager seems ready to wrap up.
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
    updated_at = datetime('now')
WHERE language = 'en' AND prompt_type = 'manager_intent_classifier';

