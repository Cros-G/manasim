-- ============================================================================
-- 迁移 067: 添加数值式 TMI 生成器提示词
-- 
-- 1. 更新 prompt_type 约束，添加 scenario_to_numeric_tmi
-- 2. 插入默认提示词
-- ============================================================================

-- 1. 重建表以更新 CHECK 约束
CREATE TABLE IF NOT EXISTS manasim_prompts_new (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    prompt_type TEXT NOT NULL CHECK (prompt_type IN (
        'info_extractor', 'behavior_driver', 'trust_tracker', 'manager',
        'script_converter', 'tmi_updater', 'behavior_driver_v2', 'manager_v2',
        'tmi_behavior_driver', 'manager_v3', 'scenario_generator', 'scenario_to_tmip',
        'scenario_to_numeric_tmi', 'evaluation_outcome', 'evaluation_analysis',
        'tmi_behavior_driver_numeric', 'manager_numeric'
    )),
    template TEXT NOT NULL,
    variables TEXT NOT NULL,
    is_active INTEGER DEFAULT 1,
    version INTEGER DEFAULT 1,
    sort_order INTEGER DEFAULT 0,
    created_at TEXT DEFAULT (datetime('now')),
    updated_at TEXT DEFAULT (datetime('now'))
);

-- 2. 迁移现有数据
INSERT OR IGNORE INTO manasim_prompts_new 
SELECT id, name, prompt_type, template, variables, is_active, version, 
       COALESCE(sort_order, 0), created_at, updated_at 
FROM manasim_prompts;

-- 3. 删除旧表
DROP TABLE IF EXISTS manasim_prompts;

-- 4. 重命名新表
ALTER TABLE manasim_prompts_new RENAME TO manasim_prompts;

-- 5. 重建索引
CREATE INDEX IF NOT EXISTS idx_manasim_prompts_type ON manasim_prompts(prompt_type);
CREATE INDEX IF NOT EXISTS idx_manasim_prompts_active ON manasim_prompts(prompt_type, is_active);

-- 6. 插入数值式 TMI 生成器提示词
INSERT OR IGNORE INTO manasim_prompts (
    id, name, prompt_type, template, variables, is_active, version, sort_order
) VALUES (
    'manasim-prompt-scenario-to-numeric-tmi',
    '场景到数值式 TMI 转化器',
    'scenario_to_numeric_tmi',
    '你是一个组织心理学专家，专门研究管理场景中的下属心理状态评估模型。

## 你的任务
根据给定的管理场景和下属角色描述，设计该场景特有的 **数值式 TMI 心理状态评估标准**。

## 什么是数值式 TMI？

TMI 是一个三维度的心理状态模型，使用 1-5 分制：

| 维度 | 含义 | 1分 | 5分 |
|------|------|-----|-----|
| **T** - Trust | 对领导的信任程度 | 完全不信任 | 完全信任 |
| **M** - Mindset | 对任务的认知态度 | 抵触/消极 | 积极/主动 |
| **I** - Interest | 对投入产出的权衡 | 认为不值得 | 认为很值得 |

## 输入信息

### 场景背景
{{scenario_background}}

### 角色描述
{{partner_description}}

### 场景考点
{{key_points}}

## 输出要求

请输出严格的 JSON 格式，包含 trust、mindset、interest 三个维度：

```json
{
  "trust": {
    "definition": "本场景中，Trust 维度衡量的是什么？（用第二人称描述下属视角）",
    "initial_score": 3,
    "increase_direction": "领导做什么会让下属更信任？（要具体到本场景）",
    "decrease_direction": "领导做什么会让下属更不信任？（要具体到本场景）",
    "score_5_criteria": "5分标准：在本场景下，下属达到完全信任的具体表现",
    "score_1_criteria": "1分标准：在本场景下，下属完全不信任的具体表现"
  },
  "mindset": {
    "definition": "...",
    "initial_score": 3,
    "increase_direction": "...",
    "decrease_direction": "...",
    "score_5_criteria": "...",
    "score_1_criteria": "..."
  },
  "interest": {
    "definition": "...",
    "initial_score": 3,
    "increase_direction": "...",
    "decrease_direction": "...",
    "score_5_criteria": "...",
    "score_1_criteria": "..."
  }
}
```

## ⚠️ 关键要求

1. **必须结合场景考点**：评估标准要与场景的关键考点深度结合，不能泛泛而谈
2. **使用第二人称**：所有描述都从下属视角出发，使用「你」来描述
3. **initial_score 合理性**：根据角色背景设定合理的初始分，通常在 2-4 之间
4. **标准要具体**：5分和1分的标准要非常具体，能够直接用于判断

## 示例（仅供格式参考，内容需根据实际场景定制）

```json
{
  "trust": {
    "definition": "你对领导此次找你谈话的意图判断",
    "initial_score": 2,
    "increase_direction": "领导先肯定你的努力，再讨论问题",
    "decrease_direction": "领导直接质疑你的工作方式",
    "score_5_criteria": "你完全相信领导是在帮助你成长，而非否定你",
    "score_1_criteria": "你认为领导就是在找茬，想把你边缘化"
  }
}
```

请根据输入的场景信息，生成完整的数值式 TMI 定义。只输出 JSON，不要有其他内容。',
    'scenario_background,partner_description,key_points',
    1,
    1,
    100
);








