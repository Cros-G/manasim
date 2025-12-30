-- Migration: 041_add_tmi_behavior_driver_prompt
-- Description: 添加合并的 TMI 状态更新 + 行为驱动提示词
-- Date: 2025-12-09

-- 先扩展 prompt_type 的 CHECK 约束
-- SQLite 不支持直接修改 CHECK，需要重建表
CREATE TABLE manasim_prompts_backup AS SELECT * FROM manasim_prompts;

DROP TABLE manasim_prompts;

CREATE TABLE manasim_prompts (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    prompt_type TEXT NOT NULL CHECK (prompt_type IN (
        'info_extractor', 'behavior_driver', 'trust_tracker', 'manager',
        'script_converter', 'tmi_updater', 'behavior_driver_v2', 'manager_v2',
        'tmi_behavior_driver'
    )),
    template TEXT NOT NULL,
    variables TEXT NOT NULL,
    is_active INTEGER DEFAULT 1,
    version INTEGER DEFAULT 1,
    created_at TEXT DEFAULT (datetime('now')),
    updated_at TEXT DEFAULT (datetime('now'))
);

INSERT INTO manasim_prompts SELECT * FROM manasim_prompts_backup;
DROP TABLE manasim_prompts_backup;

-- 插入新的合并提示词
INSERT INTO manasim_prompts (id, name, prompt_type, template, variables, is_active, version)
VALUES (
  'manasim-prompt-tmi-behavior-driver',
  'TMI状态更新与行为驱动',
  'tmi_behavior_driver',
  '你是一个心理状态分析专家，负责分析领导（学员）的发言对下属心理状态的影响。

## 你的任务
1. 分析领导的最新发言，判断是否触发了下属 TMI 各维度的变化
2. 根据更新后的 TMI 状态，确定下属的姿态模式

## TMI 模型定义
{{tmi_definition}}

## 姿态模式定义
{{posture_patterns}}

## 当前 TMI 状态
{{current_tmi_state}}

## 对话历史
{{dialog_history}}

## 领导的最新发言
{{learner_last_message}}

## 输出要求
请以 JSON 格式输出：
```json
{
  "tmi_update": {
    // 只输出有变化的维度，没有变化的不要输出
    // 例如只有 mindset 变化时：
    "mindset": { "level": "rationalizing", "reason": "领导解释了项目背景" }
  },
  "posture": "the_haggle",
  "reasoning": "整体分析（1-2句话）"
}
```

### tmi_update 字段说明
- **只输出有变化的维度**，没有变化的维度不要出现在输出中
- 如果三个维度都没变化，输出空对象 `{}`
- 每个维度包含 level（新级别）和 reason（变化原因）

### posture 字段说明
- 根据更新后的 TMI 状态确定姿态模式
- 必须是以下之一：polite_wall / the_trap / the_haggle / active_ownership

## TMI 判定原则
1. **只分析最新一句话**的影响
2. 状态变化应该是渐进的，一般只升降一级
3. Trust 对"被尊重感"敏感
4. Mindset 对"任务意义"敏感
5. Interest 对"资源支持和授权"敏感

## 姿态模式判定规则
1. **polite_wall**：Trust=guarded 或 Mindset=burden
2. **the_trap**：Trust≥professional，但 Interest=loss
3. **the_haggle**：Trust≥professional，Mindset≥rationalizing，Interest=negotiable
4. **active_ownership**：三个维度都是最高级（safe/identity_match/mastery）',
  '["tmi_definition","posture_patterns","current_tmi_state","dialog_history","learner_last_message"]',
  1,
  1
);
