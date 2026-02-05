-- 第二轮优化经理意图分类器英文提示词：表达更简洁地道

UPDATE manasim_prompts
SET template = '<task_description>
Based on your understanding of the scenario and dialog history, determine whether the conversation has ended.
</task_description>

<scenario_context>
{{scenario_background}}
</scenario_context>

<dialog_history>
{{dialog_history}}
</dialog_history>

<classification_criteria>
normal
- Discussion stays relevant to the scenario: task delegation, communication, information gathering, or other normal management activities
- Even if poorly expressed (e.g., pushy commands, bad attitude), it''s still normal as long as it''s about the scenario
- Ongoing dialogue: asking questions, explaining, persuading, etc.

ending
- Look at the final exchange. Classify as ending ONLY when **both** are true:
1. Manager''s last message signals closure (e.g., "okay, go ahead", "alright, that''s all", "sounds good, let''s do that")
2. Subordinate''s last message shows acceptance, not continued pushback or attempts to discuss further

If the subordinate is still pushing back, classify as normal.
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

