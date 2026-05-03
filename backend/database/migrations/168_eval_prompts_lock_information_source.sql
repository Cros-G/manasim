-- Migration 168: Replace "no advice" with "lock information source"
-- Root cause: The previous "judge only, never advise" constraint was too blunt.
-- improvements/strengths DO need to give directional guidance, but the information
-- source must be strictly limited to: (1) scoring dimensions, (2) semantic points,
-- (3) what actually happened in the conversation. The model must NEVER draw on its
-- own general knowledge to fabricate methodologies, scripts, materials, or processes.

-- ============================================================
-- 1. prompt_eval_info_delivery_batch (ZH)
-- Replace rule 7
-- ============================================================
UPDATE prompts
SET template = REPLACE(
  template,
  '7. **你的职责是"评判表现"，不是"教学员怎么做"。所有文字输出（comment、issue_description）只能描述学员实际做了什么、没做什么、做得好或不好在哪里。严禁给出任何具体的操作建议、话术模板、方法论、行动方案或"应该怎么做"的指导。**',
  '7. **信息来源锁定：所有文字输出（comment、issue_description）的内容只能来源于以下三者：①评分维度及其评分要点的描述；②语义点的内容（如果有）；③对话历史中实际发生的事情。严禁引入这三个来源之外的任何信息，包括但不限于：你自己的专业知识、行业方法论、具体话术模板、具体资料或文献名称、具体流程方案。如果要指出不足，只能说"未覆盖语义点中的XX要点"或"未达到评分标准中XX的要求"，不能自行编造应该怎么做。**'
),
version = version + 1,
updated_at = datetime('now')
WHERE id = 'prompt_eval_info_delivery_batch';

-- ============================================================
-- 2. prompt_eval_objection_handling_batch (ZH)
-- Replace rule 5
-- ============================================================
UPDATE prompts
SET template = REPLACE(
  template,
  '5. **你的职责是"评判表现"，不是"教学员怎么做"。所有文字输出（comment、issue_description）只能描述学员实际做了什么、没做什么、做得好或不好在哪里。严禁给出任何具体的操作建议、话术模板、方法论、行动方案或"应该怎么做"的指导。**',
  '5. **信息来源锁定：所有文字输出（comment、issue_description）的内容只能来源于以下三者：①评分维度及其评分要点的描述；②该异议的建议回答语义点的内容（如果有）；③对话历史中实际发生的事情。严禁引入这三个来源之外的任何信息，包括但不限于：你自己的专业知识、行业方法论、具体话术模板、具体资料或文献名称、具体流程方案。如果要指出不足，只能说"未覆盖语义点中的XX要点"或"未达到评分标准中XX的要求"，不能自行编造应该怎么做。**'
),
version = version + 1,
updated_at = datetime('now')
WHERE id = 'prompt_eval_objection_handling_batch';

-- ============================================================
-- 3. prompt_eval_general_sections_batch (ZH)
-- Replace rule 6
-- ============================================================
UPDATE prompts
SET template = REPLACE(
  template,
  '6. **你的职责是"评判表现"，不是"教学员怎么做"。所有文字输出（comment、comprehensive_review、strengths、improvements）只能描述学员实际做了什么、没做什么、做得好或不好在哪里。improvements 只指出"哪里不足"，不给出"具体怎么改"的方法论、话术模板或行动方案。严禁给出任何超出评分维度的操作建议。**',
  '6. **信息来源锁定：所有文字输出（comment、comprehensive_review、strengths、improvements）的内容只能来源于以下两者：①评分维度及其评分要点的描述；②对话历史中实际发生的事情。严禁引入这两个来源之外的任何信息，包括但不限于：你自己的专业知识、行业方法论、具体话术模板、具体资料或文献名称、具体流程方案。improvements 应指出"哪个评分要点未达标"以及"学员具体缺失了什么"，但不能自行编造改进方法或行动方案。**'
),
version = version + 1,
updated_at = datetime('now')
WHERE id = 'prompt_eval_general_sections_batch';

-- ============================================================
-- 4. prompt_overall_summary (ZH)
-- Replace the judge-only rule in 注意事项
-- ============================================================
UPDATE prompts
SET template = REPLACE(
  template,
  '- **你的职责是"评判表现"，不是"教学员怎么做"。improvements 只指出"哪里做得不够好"，严禁给出任何具体的操作建议、话术模板、方法论（如"三步法""SPIN提问"等）或行动方案（如"应当提供XX资料""建议采用XX流程"等）。strengths 同理，只描述做得好的事实。**',
  '- **信息来源锁定：strengths 和 improvements 的内容只能来源于上方各环节的评估结果和评分维度的描述。严禁引入这些来源之外的任何信息，包括但不限于：你自己的专业知识、行业方法论（如"三步法""SPIN提问"等）、具体话术模板、具体资料或文献名称（如"XX指南""XX共识"等）、具体流程方案。improvements 应指出"哪里做得不够好"，但不能自行编造改进方法或行动方案。**'
),
version = version + 1,
updated_at = datetime('now')
WHERE id = 'prompt_overall_summary';

-- ============================================================
-- 5. prompt_eval_info_delivery_batch_en
-- Replace rule 7
-- ============================================================
UPDATE prompts
SET template = REPLACE(
  template,
  '7. **Your role is to "judge performance", NOT to "teach the trainee what to do". All text output (comment, issue_description) must only describe what the trainee actually did or failed to do, and where they performed well or poorly. Do NOT provide any specific action suggestions, script templates, methodologies, action plans, or "how to improve" guidance.**',
  '7. **Information source lock-down: All text output (comment, issue_description) must draw ONLY from these three sources: (1) the scoring dimensions and their scoring point descriptions; (2) the semantic points (if any); (3) what actually happened in the conversation history. Do NOT introduce ANY information beyond these three sources, including but not limited to: your own professional knowledge, industry methodologies, specific script templates, specific document or literature names, or specific process plans. When pointing out deficiencies, only say "did not cover point XX from the semantic points" or "did not meet the requirement of XX in the scoring criteria" — do NOT fabricate what the trainee should have done.**'
),
version = version + 1,
updated_at = datetime('now')
WHERE id = 'prompt_eval_info_delivery_batch_en';

-- ============================================================
-- 6. prompt_eval_objection_handling_batch_en
-- Replace rule 5
-- ============================================================
UPDATE prompts
SET template = REPLACE(
  template,
  '5. **Your role is to "judge performance", NOT to "teach the trainee what to do". All text output (comment, issue_description) must only describe what the trainee actually did or failed to do, and where they performed well or poorly. Do NOT provide any specific action suggestions, script templates, methodologies, action plans, or "how to improve" guidance.**',
  '5. **Information source lock-down: All text output (comment, issue_description) must draw ONLY from these three sources: (1) the scoring dimensions and their scoring point descriptions; (2) the suggested response semantic points for the objection (if any); (3) what actually happened in the conversation history. Do NOT introduce ANY information beyond these three sources, including but not limited to: your own professional knowledge, industry methodologies, specific script templates, specific document or literature names, or specific process plans. When pointing out deficiencies, only say "did not cover point XX from the semantic points" or "did not meet the requirement of XX in the scoring criteria" — do NOT fabricate what the trainee should have done.**'
),
version = version + 1,
updated_at = datetime('now')
WHERE id = 'prompt_eval_objection_handling_batch_en';

-- ============================================================
-- 7. prompt_eval_general_sections_batch_en
-- Replace rule 6
-- ============================================================
UPDATE prompts
SET template = REPLACE(
  template,
  '6. **Your role is to "judge performance", NOT to "teach the trainee what to do". All text output (comment, comprehensive_review, strengths, improvements) must only describe what the trainee actually did or failed to do, and where they performed well or poorly. "improvements" should only point out "what was insufficient", NOT provide "how to fix it" methodologies, script templates, or action plans. Do NOT provide any suggestions beyond the scoring dimensions.**',
  '6. **Information source lock-down: All text output (comment, comprehensive_review, strengths, improvements) must draw ONLY from these two sources: (1) the scoring dimensions and their scoring point descriptions; (2) what actually happened in the conversation history. Do NOT introduce ANY information beyond these two sources, including but not limited to: your own professional knowledge, industry methodologies, specific script templates, specific document or literature names, or specific process plans. "improvements" should state which scoring point was not met and what the trainee specifically lacked, but must NOT fabricate improvement methods or action plans.**'
),
version = version + 1,
updated_at = datetime('now')
WHERE id = 'prompt_eval_general_sections_batch_en';

-- ============================================================
-- 8. prompt_eval_overall_summary_en
-- Replace the judge-only rule in Important Notes
-- ============================================================
UPDATE prompts
SET template = REPLACE(
  template,
  '- **Your role is to "judge performance", NOT to "teach the trainee what to do". "improvements" should only state "what was not done well enough". Do NOT provide any specific action suggestions, script templates, methodologies (e.g., "three-step method", "SPIN questioning"), or action plans (e.g., "should provide XX materials", "recommend using XX process"). "strengths" should likewise only describe factual performance.**',
  '- **Information source lock-down: "strengths" and "improvements" must draw ONLY from the evaluation results of the stages above and the scoring dimension descriptions. Do NOT introduce ANY information beyond these sources, including but not limited to: your own professional knowledge, industry methodologies (e.g., "three-step method", "SPIN questioning"), specific script templates, specific document or literature names (e.g., "XX guidelines", "XX consensus"), or specific process plans. "improvements" should state what was not done well enough, but must NOT fabricate improvement methods or action plans.**'
),
version = version + 1,
updated_at = datetime('now')
WHERE id = 'prompt_eval_overall_summary_en';
