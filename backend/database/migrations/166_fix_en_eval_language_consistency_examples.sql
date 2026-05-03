-- Migration 166: Restore language-consistency examples in EN eval prompts
-- Issue: ZH prompts have full examples (Chinese/English/Japanese) in the
-- language-consistency rule, but EN versions were simplified and lost them.

-- ============================================================
-- prompt_eval_info_delivery_batch_en: restore examples in Special Attention #0
-- ============================================================
UPDATE prompts
SET template = REPLACE(
  template,
  '0. (Extremely important) **The language of the output content should be consistent with the language of the input content**. JSON field names always remain in English.',
  '0. (Extremely important) **The language of the output content should be consistent with the language of the input content**. For example, if the conversation history and key messages are in Chinese, all evaluation content (including text fields such as actual_content, issue_description, comment, etc.) should be in Chinese; if the input is in English, the output should also be in English; if the input is in Japanese, the output should also be in Japanese. JSON field names always remain in English.'
),
version = version + 1,
updated_at = datetime('now')
WHERE id = 'prompt_eval_info_delivery_batch_en';

-- ============================================================
-- prompt_eval_objection_handling_batch_en: restore examples in Special Attention #0
-- ============================================================
UPDATE prompts
SET template = REPLACE(
  template,
  '0. (Extremely important) **The language of the output content should be consistent with the language of the input content**. JSON field names always remain in English.',
  '0. (Extremely important) **The language of the output content should be consistent with the language of the input content**. For example, if the conversation history and objection list are in Chinese, all evaluation content (including text fields such as actual_content, issue_description, comment, etc.) should be in Chinese; if the input is in English, the output should also be in English; if the input is in Japanese, the output should also be in Japanese. JSON field names always remain in English.'
),
version = version + 1,
updated_at = datetime('now')
WHERE id = 'prompt_eval_objection_handling_batch_en';

-- ============================================================
-- prompt_eval_general_sections_batch_en: restore examples in Special Attention #0
-- ============================================================
UPDATE prompts
SET template = REPLACE(
  template,
  '0. (Extremely important) **The language of the output content should be consistent with the language of the input content**. JSON field names always remain in English.',
  '0. (Extremely important) **The language of the output content should be consistent with the language of the input content**. For example, if the conversation history and scoring dimensions are in Chinese, all evaluation content (including text fields such as comprehensive_review, comment, strengths, improvements, etc.) should be in Chinese; if the input is in English, the output should also be in English; if the input is in Japanese, the output should also be in Japanese. JSON field names always remain in English.'
),
version = version + 1,
updated_at = datetime('now')
WHERE id = 'prompt_eval_general_sections_batch_en';
