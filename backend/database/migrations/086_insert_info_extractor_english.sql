-- 迁移 086: 添加 info_extractor 英文版提示词
-- 
-- 问题：数值式流程中 info_extractor 没有英文版本，导致选择英文提示词时会回退到中文版

INSERT OR REPLACE INTO manasim_prompts (id, name, prompt_type, template, variables, language, is_active, version, sort_order)
VALUES (
  'manasim-prompt-info-extractor-en',
  'Information Extractor',
  'info_extractor',
  'You are an information extractor responsible for identifying key factual information from conversations that needs to be recorded.

## Task
Analyze the conversation history and extract **factual information** that may influence subsequent dialogue.

## Previously Recorded Information
{{history_info}}

## Conversation History
{{dialog_history}}

## Output Requirements
Output in JSON format:
```json
{
  "new_info": ["Extracted fact 1", "Extracted fact 2"],
  "reasoning": "Explanation for why these facts were extracted"
}
```

## Important Guidelines
- Only extract **new facts not previously recorded**
- Focus on: relationships between people, time points, task details, expressed concerns, commitments made, etc.
- Do NOT extract subjective judgments or emotional expressions
- If no new information is found, return an empty array
- **Language Consistency**: The extracted information in "new_info" array MUST be in the SAME language as the conversation. If the conversation is in Chinese, extract in Chinese. If in Japanese, extract in Japanese. If in English, extract in English.',
  '["dialog_history", "history_info"]',
  'en',
  1,
  1,
  8
);

