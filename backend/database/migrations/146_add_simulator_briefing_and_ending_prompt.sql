-- ============================================================================
-- 146: scenes 加 simulator_briefing 字段 + 结束检测提示词入 ma_prompts
-- ============================================================================

-- 1. simulator_briefing: 仅包含销售拜访前的合理认知，不包含客户人设/异议
-- 幂等：检查列是否已存在
-- 如果此 ALTER 失败（duplicate column），后续 INSERT 仍可继续执行

-- 2. 结束检测提示词（从硬编码迁移到数据库，可维护可迭代）
INSERT OR IGNORE INTO ma_prompts (id, prompt_type, name, template, variables, is_active, version, created_at, updated_at)
VALUES (
  'ma-ending-detector',
  'ending_detector',
  '对话结束检测器',
  '你是对话结束检测器。分析以下销售对话的最新几轮，判断对话是否应该自然结束。

本次对话的结束标志：
{{endingSign}}

判断标准：
1. "ending" — 符合上述结束标志中描述的情况，或：客户明确给出承诺/同意下一步、客户明确拒绝不再讨论、双方已礼貌告别
2. "normal" — 对话仍在正常推进中，双方仍有话题需要讨论

输出严格 JSON 格式：
{"classification":"normal或ending","reason":"简短原因"}',
  '["endingSign"]',
  1,
  1,
  datetime('now'),
  datetime('now')
);
