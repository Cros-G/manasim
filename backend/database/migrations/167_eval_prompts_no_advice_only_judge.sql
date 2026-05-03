-- Migration 167: Evaluation prompts — judge only, never advise
-- Root cause: Model generates specific advice/methodology/scripts in comment,
-- issue_description, improvements, comprehensive_review fields, which then
-- propagates into the overall summary. Fix: add explicit "judge, don't teach"
-- constraint to ALL text-producing fields across all 8 eval prompts.

-- ============================================================
-- 1. prompt_eval_info_delivery_batch (ZH)
-- Add rule 7 to <特别注意>
-- ============================================================
UPDATE prompts
SET template = REPLACE(
  template,
  '6. **对话历史来自语音识别转写，可能存在错别字、断句异常或语义不通顺。这些是语音识别技术原因导致的，不是学员的表达问题。评估时忽略语音识别相关瑕疵（如错别字、口音、发音、断句不自然），只关注学员传达的实际内容和意图。**
</特别注意>',
  '6. **对话历史来自语音识别转写，可能存在错别字、断句异常或语义不通顺。这些是语音识别技术原因导致的，不是学员的表达问题。评估时忽略语音识别相关瑕疵（如错别字、口音、发音、断句不自然），只关注学员传达的实际内容和意图。**
7. **你的职责是"评判表现"，不是"教学员怎么做"。所有文字输出（comment、issue_description）只能描述学员实际做了什么、没做什么、做得好或不好在哪里。严禁给出任何具体的操作建议、话术模板、方法论、行动方案或"应该怎么做"的指导。**
</特别注意>'
),
version = version + 1,
updated_at = datetime('now')
WHERE id = 'prompt_eval_info_delivery_batch';

-- ============================================================
-- 2. prompt_eval_objection_handling_batch (ZH)
-- Add rule 5 to <特别注意>
-- ============================================================
UPDATE prompts
SET template = REPLACE(
  template,
  '4. **对话历史来自语音识别转写，可能存在错别字、断句异常或语义不通顺。这些是语音识别技术原因导致的，不是学员的表达问题。评估时忽略语音识别相关瑕疵（如错别字、口音、发音、断句不自然），只关注学员传达的实际内容和意图。**
</特别注意>',
  '4. **对话历史来自语音识别转写，可能存在错别字、断句异常或语义不通顺。这些是语音识别技术原因导致的，不是学员的表达问题。评估时忽略语音识别相关瑕疵（如错别字、口音、发音、断句不自然），只关注学员传达的实际内容和意图。**
5. **你的职责是"评判表现"，不是"教学员怎么做"。所有文字输出（comment、issue_description）只能描述学员实际做了什么、没做什么、做得好或不好在哪里。严禁给出任何具体的操作建议、话术模板、方法论、行动方案或"应该怎么做"的指导。**
</特别注意>'
),
version = version + 1,
updated_at = datetime('now')
WHERE id = 'prompt_eval_objection_handling_batch';

-- ============================================================
-- 3. prompt_eval_general_sections_batch (ZH)
-- Add rule 6 to <特别注意>
-- ============================================================
UPDATE prompts
SET template = REPLACE(
  template,
  '5. **对话历史来自语音识别转写，可能存在错别字、断句异常或语义不通顺。这些是语音识别技术原因导致的，不是学员的表达问题。评估时忽略语音识别相关瑕疵（如错别字、口音、发音、断句不自然），只关注学员传达的实际内容和意图。**
</特别注意>',
  '5. **对话历史来自语音识别转写，可能存在错别字、断句异常或语义不通顺。这些是语音识别技术原因导致的，不是学员的表达问题。评估时忽略语音识别相关瑕疵（如错别字、口音、发音、断句不自然），只关注学员传达的实际内容和意图。**
6. **你的职责是"评判表现"，不是"教学员怎么做"。所有文字输出（comment、comprehensive_review、strengths、improvements）只能描述学员实际做了什么、没做什么、做得好或不好在哪里。improvements 只指出"哪里不足"，不给出"具体怎么改"的方法论、话术模板或行动方案。严禁给出任何超出评分维度的操作建议。**
</特别注意>'
),
version = version + 1,
updated_at = datetime('now')
WHERE id = 'prompt_eval_general_sections_batch';

-- ============================================================
-- 4. prompt_overall_summary (ZH)
-- Strengthen the existing anti-fabrication rule and add judge-only rule
-- ============================================================
UPDATE prompts
SET template = REPLACE(
  template,
  '- **优势和改进点必须且只能来源于上方各环节的评估结果，禁止引入评估标准之外的维度或建议**',
  '- **优势和改进点必须且只能来源于上方各环节的评估结果，禁止引入评估标准之外的维度或建议**
- **你的职责是"评判表现"，不是"教学员怎么做"。improvements 只指出"哪里做得不够好"，严禁给出任何具体的操作建议、话术模板、方法论（如"三步法""SPIN提问"等）或行动方案（如"应当提供XX资料""建议采用XX流程"等）。strengths 同理，只描述做得好的事实。**'
),
version = version + 1,
updated_at = datetime('now')
WHERE id = 'prompt_overall_summary';

-- ============================================================
-- 5. prompt_eval_info_delivery_batch_en
-- Add rule 7 to <Special Attention>
-- ============================================================
UPDATE prompts
SET template = REPLACE(
  template,
  '6. **The conversation history comes from speech recognition transcription and may contain typos, unnatural sentence breaks, or semantic inconsistencies. These are caused by speech recognition technology, not the trainee''s expression ability. When evaluating, ignore all speech recognition artifacts (typos, accent issues, pronunciation, unnatural breaks) and focus only on the actual content and intent the trainee conveyed.**
</Special Attention>',
  '6. **The conversation history comes from speech recognition transcription and may contain typos, unnatural sentence breaks, or semantic inconsistencies. These are caused by speech recognition technology, not the trainee''s expression ability. When evaluating, ignore all speech recognition artifacts (typos, accent issues, pronunciation, unnatural breaks) and focus only on the actual content and intent the trainee conveyed.**
7. **Your role is to "judge performance", NOT to "teach the trainee what to do". All text output (comment, issue_description) must only describe what the trainee actually did or failed to do, and where they performed well or poorly. Do NOT provide any specific action suggestions, script templates, methodologies, action plans, or "how to improve" guidance.**
</Special Attention>'
),
version = version + 1,
updated_at = datetime('now')
WHERE id = 'prompt_eval_info_delivery_batch_en';

-- ============================================================
-- 6. prompt_eval_objection_handling_batch_en
-- Add rule 5 to <Special Attention>
-- ============================================================
UPDATE prompts
SET template = REPLACE(
  template,
  '4. **The conversation history comes from speech recognition transcription and may contain typos, unnatural sentence breaks, or semantic inconsistencies. These are caused by speech recognition technology, not the trainee''s expression ability. When evaluating, ignore all speech recognition artifacts (typos, accent issues, pronunciation, unnatural breaks) and focus only on the actual content and intent the trainee conveyed.**
</Special Attention>',
  '4. **The conversation history comes from speech recognition transcription and may contain typos, unnatural sentence breaks, or semantic inconsistencies. These are caused by speech recognition technology, not the trainee''s expression ability. When evaluating, ignore all speech recognition artifacts (typos, accent issues, pronunciation, unnatural breaks) and focus only on the actual content and intent the trainee conveyed.**
5. **Your role is to "judge performance", NOT to "teach the trainee what to do". All text output (comment, issue_description) must only describe what the trainee actually did or failed to do, and where they performed well or poorly. Do NOT provide any specific action suggestions, script templates, methodologies, action plans, or "how to improve" guidance.**
</Special Attention>'
),
version = version + 1,
updated_at = datetime('now')
WHERE id = 'prompt_eval_objection_handling_batch_en';

-- ============================================================
-- 7. prompt_eval_general_sections_batch_en
-- Add rule 6 to <Special Attention>
-- ============================================================
UPDATE prompts
SET template = REPLACE(
  template,
  '5. **The conversation history comes from speech recognition transcription and may contain typos, unnatural sentence breaks, or semantic inconsistencies. These are caused by speech recognition technology, not the trainee''s expression ability. When evaluating, ignore all speech recognition artifacts (typos, accent issues, pronunciation, unnatural breaks) and focus only on the actual content and intent the trainee conveyed.**
</Special Attention>',
  '5. **The conversation history comes from speech recognition transcription and may contain typos, unnatural sentence breaks, or semantic inconsistencies. These are caused by speech recognition technology, not the trainee''s expression ability. When evaluating, ignore all speech recognition artifacts (typos, accent issues, pronunciation, unnatural breaks) and focus only on the actual content and intent the trainee conveyed.**
6. **Your role is to "judge performance", NOT to "teach the trainee what to do". All text output (comment, comprehensive_review, strengths, improvements) must only describe what the trainee actually did or failed to do, and where they performed well or poorly. "improvements" should only point out "what was insufficient", NOT provide "how to fix it" methodologies, script templates, or action plans. Do NOT provide any suggestions beyond the scoring dimensions.**
</Special Attention>'
),
version = version + 1,
updated_at = datetime('now')
WHERE id = 'prompt_eval_general_sections_batch_en';

-- ============================================================
-- 8. prompt_eval_overall_summary_en
-- Strengthen the existing anti-fabrication rule and add judge-only rule
-- ============================================================
UPDATE prompts
SET template = REPLACE(
  template,
  '- **Strengths and improvements must and can only come from the evaluation results of the stages above. Do NOT introduce dimensions or suggestions outside the evaluation criteria.**',
  '- **Strengths and improvements must and can only come from the evaluation results of the stages above. Do NOT introduce dimensions or suggestions outside the evaluation criteria.**
- **Your role is to "judge performance", NOT to "teach the trainee what to do". "improvements" should only state "what was not done well enough". Do NOT provide any specific action suggestions, script templates, methodologies (e.g., "three-step method", "SPIN questioning"), or action plans (e.g., "should provide XX materials", "recommend using XX process"). "strengths" should likewise only describe factual performance.**'
),
version = version + 1,
updated_at = datetime('now')
WHERE id = 'prompt_eval_overall_summary_en';
