-- 添加场景到 TMIP 转化提示词
-- 用于根据场景描述自动生成该场景特有的 TMIP 模型定义

-- SQLite 不支持直接修改 CHECK 约束，需要重建表
-- 步骤：1. 创建新表  2. 迁移数据  3. 删除旧表  4. 重命名新表

-- 1. 创建新表（包含新的 prompt_type）
CREATE TABLE IF NOT EXISTS manasim_prompts_new (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    prompt_type TEXT NOT NULL CHECK (prompt_type IN (
        'info_extractor', 'behavior_driver', 'trust_tracker', 'manager',
        'script_converter', 'tmi_updater', 'behavior_driver_v2', 'manager_v2',
        'tmi_behavior_driver', 'manager_v3', 'scenario_generator',
        'scenario_to_tmip'
    )),
    template TEXT NOT NULL,
    variables TEXT NOT NULL,
    is_active INTEGER DEFAULT 1,
    version INTEGER DEFAULT 1,
    created_at TEXT DEFAULT (datetime('now')),
    updated_at TEXT DEFAULT (datetime('now'))
);

-- 2. 迁移现有数据
INSERT OR IGNORE INTO manasim_prompts_new 
SELECT * FROM manasim_prompts;

-- 3. 删除旧表
DROP TABLE IF EXISTS manasim_prompts;

-- 4. 重命名新表
ALTER TABLE manasim_prompts_new RENAME TO manasim_prompts;

-- 5. 重建索引
CREATE INDEX IF NOT EXISTS idx_manasim_prompts_type ON manasim_prompts(prompt_type);
CREATE INDEX IF NOT EXISTS idx_manasim_prompts_active ON manasim_prompts(prompt_type, is_active);

-- 6. 插入新提示词
INSERT OR REPLACE INTO manasim_prompts (
  id,
  name,
  prompt_type,
  template,
  variables,
  is_active,
  version
) VALUES (
  'manasim-prompt-scenario-to-tmip',
  '场景到 TMIP 转化器',
  'scenario_to_tmip',
  '你是一个组织心理学专家，专门研究管理场景中的下属心理状态模型。

## 你的任务
根据给定的管理场景和下属角色描述，设计该场景特有的 **TMIP 心理状态模型**。

## 什么是 TMIP？
TMIP 是用于刻画下属心理状态的多维模型，包含：
- **T (Trust)** - 信任度：下属对领导意图的信任程度
- **M (Mindset)** - 任务认知：下属如何看待这个任务
- **I (Interest)** - 利益权衡：下属对投入产出的评估
- **P (Posture)** - 行为姿态：下属在对话中的表现模式

**重要**：不是所有场景都需要 T、M、I 全部三个维度。根据场景特点，选择 2-4 个最相关的心理维度。维度可以自定义命名。

## 输入信息

### 场景背景
{{scenario_background}}

### 角色描述
{{partner_description}}

### 角色初始状态
{{initial_status}}

## 输出要求

请以 JSON 格式输出该场景的 TMIP 模型定义：

```json
{
  "scenario_summary": "一句话概括这个场景的核心冲突",
  "dimensions": [
    {
      "id": "trust",
      "name": "信任度",
      "description": "该维度在此场景中的具体含义",
      "levels": [
        {
          "id": "level_low",
          "name": "低级别名称",
          "description": "状态描述",
          "behavioral_signs": ["具体行为表现1", "具体行为表现2"]
        },
        {
          "id": "level_mid",
          "name": "中级别名称",
          "description": "状态描述",
          "behavioral_signs": ["具体行为表现1", "具体行为表现2"]
        },
        {
          "id": "level_high",
          "name": "高级别名称",
          "description": "状态描述",
          "behavioral_signs": ["具体行为表现1", "具体行为表现2"]
        }
      ]
    }
  ],
  "postures": [
    {
      "id": "posture_id",
      "name": "姿态名称",
      "description": "该姿态的总体描述",
      "trigger_conditions": "触发此姿态的 TMI 状态组合",
      "verbal_behaviors": ["语言表现1", "语言表现2"],
      "non_verbal_behaviors": ["非语言表现1", "非语言表现2"]
    }
  ],
  "initial_state": {
    "维度id": "初始级别id",
    "另一个维度id": "初始级别id"
  },
  "transition_principles": [
    "状态转变原则1：什么样的领导行为会触发什么样的状态变化",
    "状态转变原则2：...",
    "状态转变原则3：..."
  ]
}
```

## 设计原则

1. **场景特异性**：维度和级别的定义要紧密贴合场景特点，不要套用通用模板
2. **行为可观测**：每个状态级别都要有可观测的行为表现
3. **渐进性**：级别之间应该有明确的递进关系
4. **可触发性**：状态转变要与领导的具体行为相关联
5. **姿态合理性**：Posture 要能覆盖该场景可能出现的主要对话模式

## 示例思路

对于「说服资深员工接受额外任务」的场景：
- 关键维度可能是：职责认同（是否认为这是自己该做的）、价值感知（是否觉得值得做）、自主权（是否有决定权）
- 姿态可能是：礼貌推脱、设条件试探、讨价还价、主动承担

现在请根据输入的场景信息，设计 TMIP 模型：',
  '["scenario_background", "partner_description", "initial_status"]',
  1,
  1
);
