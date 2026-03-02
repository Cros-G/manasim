-- ============================================================================
-- ma_prompts 表新增 user_message 列
-- 用于存储 Classic 变体下发给 LLM 的 user 触发消息（此前硬编码在代码中）
-- H 变体不使用此字段（对话历史直接作为消息对）
-- ============================================================================

ALTER TABLE ma_prompts ADD COLUMN user_message TEXT DEFAULT NULL;

-- 为现有 5 类 facilitator 的所有中文版本设置默认 user_message
UPDATE ma_prompts SET user_message = '请输出信任度评估。'
WHERE prompt_type = 'facilitator_trust' AND language = 'zh';

UPDATE ma_prompts SET user_message = 'Please output the trust assessment.'
WHERE prompt_type = 'facilitator_trust' AND language = 'en';

UPDATE ma_prompts SET user_message = '请输出环节判定。'
WHERE prompt_type = 'facilitator_stage' AND language = 'zh';

UPDATE ma_prompts SET user_message = 'Please output the stage determination.'
WHERE prompt_type = 'facilitator_stage' AND language = 'en';

UPDATE ma_prompts SET user_message = '请输出认知状态的更新。'
WHERE prompt_type = 'facilitator_state' AND language = 'zh';

UPDATE ma_prompts SET user_message = 'Please output the mental state update.'
WHERE prompt_type = 'facilitator_state' AND language = 'en';

UPDATE ma_prompts SET user_message = '请提取本轮对话中的关键信息。'
WHERE prompt_type = 'facilitator_info_extractor' AND language = 'zh';

UPDATE ma_prompts SET user_message = 'Please extract key information from this turn.'
WHERE prompt_type = 'facilitator_info_extractor' AND language = 'en';

UPDATE ma_prompts SET user_message = '请判定本轮对话的发散程度。'
WHERE prompt_type = 'facilitator_divergence' AND language = 'zh';

UPDATE ma_prompts SET user_message = 'Please assess the degree of divergence in this turn.'
WHERE prompt_type = 'facilitator_divergence' AND language = 'en';

-- customer 类型也可能需要，先设为 NULL（保持现状）
