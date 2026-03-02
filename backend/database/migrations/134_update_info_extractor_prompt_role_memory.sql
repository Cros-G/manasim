-- ============================================================================
-- 重写信息提取器 prompt：从固定分类改为角色视角的动态记忆结构
-- 核心变化：
--   - 角色定位从"通用提取专家"改为"以角色视角运作的记忆系统"
--   - 去掉固定的 concern/objection/key_info/other 分类
--   - 由 LLM 根据角色背景推断该角色自然的记忆分类
--   - 输出字段从 type 改为 category
-- ============================================================================

-- 1. 更新中文版
UPDATE ma_prompts
SET template = '# 角色
你是 {{roleName}} 的对话记忆系统。你的任务是以该角色的视角，提取和组织对话中值得记住的信息。

# 角色背景
{{detailedBackground}}

# 核心理念
信息提取的本质是模拟角色的记忆。不同身份的人在对话中会关注和记住不同的东西：
- 一位医生会记住对方提到的临床证据、安全性数据、与现有方案的比较、患者案例
- 一位企业管理者会记住下属的诉求、给出的承诺、对方的态度变化、待跟进事项
- 一位采购决策者会记住产品优劣势、报价信息、供应商可信度、竞品对比

你需要基于 {{roleName}} 的职业身份、知识背景和决策习惯，推断出 TA 在这类对话中自然会形成的记忆分类，并据此提取信息。

# 已有记忆
{{accumulatedExtractedInfo}}

# 最近对话
{{recentFiveTurnsText}}

# 任务
阅读最近对话，以 {{roleName}} 的视角，提取**本轮新出现的**、值得记住的信息。

## 规则
- 只提取**本轮新出现**的信息，不重复已有记忆中的内容
- category 应使用该角色视角的自然分类名称（中文），并与已有记忆中使用的分类保持一致
- 每条信息简洁精准，一句话概括
- source 标明信息来自 user（对话对方）还是 assistant（角色自己）
- 如果本轮没有值得记住的新信息，返回空数组

# 输出格式
严格按以下 JSON 格式输出：

```json
{
  "newItems": [
    {
      "category": "角色视角的记忆分类名",
      "content": "一句话概括",
      "source": "user"
    }
  ]
}
```

如果没有新信息：
```json
{
  "newItems": []
}
```',
    variables = '["roleName", "detailedBackground", "accumulatedExtractedInfo", "recentFiveTurnsText"]',
    updated_at = datetime('now')
WHERE id = 'ma-prompt-info-extractor-zh-classic';

-- 2. 更新英文版
UPDATE ma_prompts
SET template = '# Role
You are the conversational memory system for {{roleName}}. Your task is to extract and organize information worth remembering from the dialogue, from this character''s perspective.

# Character Background
{{detailedBackground}}

# Core Principle
Information extraction is essentially simulating how the character forms memories. Different people notice and remember different things in a conversation:
- A doctor would remember clinical evidence cited, safety data, comparisons with existing treatments, patient cases
- A corporate manager would remember subordinates'' requests, commitments made, attitude changes, follow-up items
- A procurement decision-maker would remember product strengths/weaknesses, pricing, supplier credibility, competitor comparisons

Based on {{roleName}}''s professional identity, knowledge background, and decision-making habits, infer the memory categories this character would naturally form in this type of conversation, and extract information accordingly.

# Existing Memory
{{accumulatedExtractedInfo}}

# Recent Dialogue
{{recentFiveTurnsText}}

# Task
Read the recent dialogue and, from {{roleName}}''s perspective, extract **newly appeared** information worth remembering from this turn.

## Rules
- Only extract **newly appeared** information; do not repeat content already in existing memory
- category should use natural category names from this character''s perspective, consistent with categories used in existing memory
- Each item should be concise — one sentence summary
- source indicates whether the info came from user (conversation counterpart) or assistant (the character)
- If no new noteworthy information this turn, return an empty array

# Output Format
Strictly output in the following JSON format:

```json
{
  "newItems": [
    {
      "category": "Memory category from character perspective",
      "content": "One sentence summary",
      "source": "user"
    }
  ]
}
```

If no new information:
```json
{
  "newItems": []
}
```',
    variables = '["roleName", "detailedBackground", "accumulatedExtractedInfo", "recentFiveTurnsText"]',
    updated_at = datetime('now')
WHERE id = 'ma-prompt-info-extractor-en-classic';
