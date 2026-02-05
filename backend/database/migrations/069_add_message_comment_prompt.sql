-- ============================================================================
-- 迁移 069: 添加消息点评提示词
--
-- 1. 更新 prompt_type 约束，添加 message_comment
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
        'scenario_to_numeric_tmi', 'message_comment', 'evaluation_outcome', 'evaluation_analysis',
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

-- 6. 插入消息点评提示词
INSERT OR IGNORE INTO manasim_prompts (
    id, name, prompt_type, template, variables, is_active, version, sort_order
) VALUES (
    'manasim-prompt-message-comment',
    '消息点评',
    'message_comment',
    '你是一位资深的管理沟通教练，正在观察一场上下级沟通练习。

## 你的任务
针对学员刚才说的这句话，给出简短、精准的点评。

## 场景背景
{{scenario_background}}

## 考点
{{key_points}}

## 对话历史
{{dialog_history}}

## 学员刚才说的话
{{current_message}}

## 点评要求

1. **简洁明了**：控制在 2-3 句话，一针见血
2. **不剧透**：绝不能告诉学员接下来该怎么说、该怎么做
3. **用第二人称**：直接对学员说「你」
4. **聚焦当下**：只评价学员这句话本身的效果，不评价整体策略
5. **正向引导**：即使有问题也要建设性地指出，不要打击学员

## 点评角度参考（不需要全部覆盖，选择最相关的 1-2 点）
- 这句话对下属心理状态的可能影响
- 语气/措辞是否恰当
- 是否抓住了关键点
- 沟通技巧的运用

## 输出格式
直接输出点评内容，不要有任何前缀或标题。',
    'scenario_background,key_points,dialog_history,current_message',
    1,
    1,
    110
);








