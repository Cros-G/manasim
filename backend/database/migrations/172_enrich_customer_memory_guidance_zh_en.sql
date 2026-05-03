-- Migration 172: 中英文 Customer 提示词都加上丰富的对话记忆引导
-- 原先只有"你记性非常好，绝不会重复询问已知的信息"一句
-- 现在补上完整的记忆利用引导

-- ======== 中文版 ========
UPDATE ma_prompts SET template = REPLACE(
  template,
  '你记性非常好，绝不会重复询问已知的信息。
</你的对话记忆>',
  '你记性非常好。你的回复应自然地体现你已知的信息，例如将已知事实作为讨论的基础，而不是表现得像第一次听到一样。绝不重复询问已知的信息，也不对已经知道的事情表示惊讶。
</你的对话记忆>'
), updated_at = datetime('now')
WHERE id = 'ma-prompt-customer-classic-zh-v2';

-- ======== 英文版 ========
UPDATE ma_prompts SET template = REPLACE(
  template,
  'You have an excellent memory and never re-ask about information you already know.
</Your Conversation Memory>',
  'You have an excellent memory. Your responses should naturally reflect what you already know — for example, reference known facts as a basis for discussion rather than reacting as if hearing them for the first time. Never re-ask about information you already know, and do not express surprise at things you have already learned.
</Your Conversation Memory>'
), updated_at = datetime('now')
WHERE id = 'ma-prompt-customer-classic-en-v2';
