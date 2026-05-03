-- Migration 169: Improve extracted info deduplication and Customer memory usage
--
-- Problem: Info extractor repeatedly extracts the same fact across turns (e.g.,
-- "0.3% patients stop due to nausea" extracted 8 times). Customer prompt doesn't
-- strongly guide the model to actively USE its memory, only to "not re-ask".
--
-- Fix B: Strengthen dedup rules in info extractor prompts (ZH + EN)
-- Fix C: Strengthen memory utilization guidance in Customer prompts (ZH + EN)

-- ============================================================
-- B1. Info Extractor ZH: strengthen dedup rules
-- ============================================================
UPDATE ma_prompts
SET template = REPLACE(
  template,
  '## 规则
1. **宁少勿多**：每轮最多提取 2 条。如果没有值得记录的新信息，返回空数组。大多数轮次应该是 0~1 条。
2. **分类约束**：优先复用已有记忆中使用过的分类名称。只有当已有分类完全无法归类时，才可创建新分类。
3. **极简内容**：每条不超过 20 字，第一人称，只记录最核心的信息（关键数据、关键事实）。
4. **不重复**：已有记忆中已经覆盖的信息，即使措辞不同，也不要重复提取。',
  '## 规则
1. **宁少勿多**：每轮最多提取 2 条。如果没有值得记录的新信息，返回空数组。大多数轮次应该是 0~1 条。
2. **分类约束**：优先复用已有记忆中使用过的分类名称。只有当已有分类完全无法归类时，才可创建新分类。
3. **极简内容**：每条不超过 20 字，第一人称，只记录最核心的信息（关键数据、关键事实）。
4. **严格去重（最高优先级）**：提取前，你必须逐条扫描[已有记忆]。如果本轮对话中的某个事实与已有记忆中的任何一条语义相同——即使措辞不同、细节略有出入——都必须跳过，不得提取。同一个事实在对话中被反复提及不算"新信息"。当你犹豫"这算不算重复"时，默认为重复，不提取。'
),
version = version + 1,
updated_at = datetime('now')
WHERE id = 'ma-prompt-info-extractor-zh-classic-v2';

-- ============================================================
-- B2. Info Extractor EN: strengthen dedup rules
-- ============================================================
UPDATE ma_prompts
SET template = REPLACE(
  template,
  '## Rules
1. **Less is more**: Extract at most 2 items per turn. If there is nothing worth recording, return an empty array. Most turns should yield 0-1 items.
2. **Category constraint**: Prefer reusing category names from existing memory. Only create a new category when existing ones absolutely cannot apply.
3. **Minimal content**: Each item max 20 characters, first person, only the most critical information (key data, key facts).
4. **No duplicates**: Do not re-extract information already covered in existing memory, even if worded differently.',
  '## Rules
1. **Less is more**: Extract at most 2 items per turn. If there is nothing worth recording, return an empty array. Most turns should yield 0-1 items.
2. **Category constraint**: Prefer reusing category names from existing memory. Only create a new category when existing ones absolutely cannot apply.
3. **Minimal content**: Each item max 20 characters, first person, only the most critical information (key data, key facts).
4. **Strict deduplication (highest priority)**: Before extracting, you MUST scan every item in [Existing Memory]. If any fact in the recent dialogue is semantically the same as any existing memory item — even if worded differently or with slight detail variations — you MUST skip it. The same fact being mentioned repeatedly in conversation does NOT make it "new information". When in doubt whether something is a duplicate, default to treating it as a duplicate and do NOT extract.'
),
version = version + 1,
updated_at = datetime('now')
WHERE id = 'ma-prompt-info-extractor-en-classic-v2';

-- ============================================================
-- C1. Customer ZH: strengthen memory utilization
-- ============================================================
UPDATE ma_prompts
SET template = REPLACE(
  template,
  '你记性非常好，绝不会重复询问已知的信息。',
  '你记性非常好。回复时应自然地体现你记住了这些信息——例如在回应中引用已知事实作为讨论基础，而不是表现得像第一次听到。绝不重复询问已知的信息，也不要对已经知道的事情表现出惊讶。'
),
version = version + 1,
updated_at = datetime('now')
WHERE id = 'ma-prompt-customer-classic-zh-v2';

-- ============================================================
-- C2. Customer EN: strengthen memory utilization
-- ============================================================
UPDATE ma_prompts
SET template = REPLACE(
  template,
  'You have an excellent memory and never ask about information you already know.',
  'You have an excellent memory. Your responses should naturally reflect what you already know — for example, reference known facts as a basis for discussion rather than reacting as if hearing them for the first time. Never re-ask about information you already know, and do not express surprise at things you have already learned.'
),
version = version + 1,
updated_at = datetime('now')
WHERE id = 'ma-prompt-customer-classic-en-v2';
