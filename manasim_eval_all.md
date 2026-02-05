# ManaSim Evaluation 系统开发计划

> **业务目标**：对 ManaSim 产品进行自动化、规模化、标准化的端到端评估，测试当前提示词及框架的稳定性。
> **本期聚焦**：AI 陪练部分的评估

---

## 一、核心概念梳理

### 1.1 概念层级关系

```
Evaluation (Eval)
    └── Task (场景 + Simulator = 1个Task)
            ├── Grader 1
            ├── Grader 2
            └── ...
            
执行时：
Eval Run (一次执行)
    └── Trial (Task 跑 N 次，产生 N 个 Trial)
            ├── Conversation (对话记录)
            └── Grades (每个 Grader 的评分)
```

### 1.2 关键概念定义

| 概念 | 说明 |
|------|------|
| **Evaluation (Eval)** | 一组测试任务的集合，可复用、可迭代 |
| **Task** | 一个具体的测试配置：场景 + Simulator + 最大轮数 + Trial 次数。<br>**注意：同一场景 + 不同 Simulator = 不同 Task** |
| **Grader** | 评分器，本质是一个提示词模板，可引用 Task 变量，输出 **1-5 分 + 简短理由** |
| **Trial** | 一个 Task 执行一次产生一个 Trial，包含完整对话记录 |
| **Eval Run** | 一次 Eval 执行，产生一批 Trial 和评分结果 |

### 1.3 执行流程

```
┌─────────────────────────────────────────────────────────────────────┐
│ 1. 用户点击「执行 Eval」                                              │
├─────────────────────────────────────────────────────────────────────┤
│ 2. 创建 Eval Run 记录                                                │
├─────────────────────────────────────────────────────────────────────┤
│ 3. 遍历所有 Task：                                                   │
│    ├─ 根据 trial_count，为每个 Task 创建 N 个 Trial                   │
│    └─ 控制并发：最多同时 10 个 Task 在执行                            │
├─────────────────────────────────────────────────────────────────────┤
│ 4. 每个 Trial 执行：                                                 │
│    ├─ 创建 Conversation                                             │
│    ├─ 循环直到达到 max_turns：                                       │
│    │   ├─ Simulator 生成学员发言                                     │
│    │   └─ AI 下属生成回复                                            │
│    └─ 保存对话记录                                                   │
├─────────────────────────────────────────────────────────────────────┤
│ 5. Trial 完成后，执行所有 Grader：                                    │
│    ├─ 渲染 Grader 提示词模板（注入变量）                              │
│    ├─ 调用 LLM 评分                                                  │
│    └─ 解析输出：score (1-5) + reason                                 │
├─────────────────────────────────────────────────────────────────────┤
│ 6. 全部完成后，更新 Eval Run 状态                                     │
└─────────────────────────────────────────────────────────────────────┘
```

---

## 二、数据库设计

### 2.1 Eval 定义表 `manasim_eval_definitions`

```sql
CREATE TABLE IF NOT EXISTS manasim_eval_definitions (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,                           -- Eval 名称
    description TEXT,                             -- Eval 描述
    is_active INTEGER DEFAULT 1,
    created_at TEXT DEFAULT (datetime('now')),
    updated_at TEXT DEFAULT (datetime('now'))
);
```

### 2.2 Task 定义表 `manasim_eval_tasks`

```sql
CREATE TABLE IF NOT EXISTS manasim_eval_tasks (
    id TEXT PRIMARY KEY,
    eval_id TEXT NOT NULL,                        -- 关联 Eval
    scenario_id TEXT NOT NULL,                    -- 关联场景
    simulator_id TEXT NOT NULL,                   -- 关联 Simulator
    max_turns INTEGER NOT NULL DEFAULT 10,        -- 最大对话轮数
    trial_count INTEGER NOT NULL DEFAULT 1,       -- 每次执行跑几个 Trial
    sort_order INTEGER DEFAULT 0,
    created_at TEXT DEFAULT (datetime('now')),
    FOREIGN KEY (eval_id) REFERENCES manasim_eval_definitions(id) ON DELETE CASCADE,
    FOREIGN KEY (scenario_id) REFERENCES manasim_scenarios(id) ON DELETE CASCADE,
    FOREIGN KEY (simulator_id) REFERENCES manasim_simulators(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_eval_tasks_eval ON manasim_eval_tasks(eval_id);
```

### 2.3 Grader 定义表 `manasim_eval_graders`

```sql
CREATE TABLE IF NOT EXISTS manasim_eval_graders (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,                           -- Grader 名称
    description TEXT,                             -- Grader 描述
    prompt_template TEXT NOT NULL,                -- 提示词模板（支持变量）
    is_preset INTEGER DEFAULT 0,                  -- 是否为预置模板
    is_active INTEGER DEFAULT 1,
    created_at TEXT DEFAULT (datetime('now')),
    updated_at TEXT DEFAULT (datetime('now'))
);
```

### 2.4 Task-Grader 关联表 `manasim_eval_task_graders`

```sql
CREATE TABLE IF NOT EXISTS manasim_eval_task_graders (
    id TEXT PRIMARY KEY,
    task_id TEXT NOT NULL,                        -- 关联 Task
    grader_id TEXT NOT NULL,                      -- 关联 Grader
    sort_order INTEGER DEFAULT 0,
    created_at TEXT DEFAULT (datetime('now')),
    FOREIGN KEY (task_id) REFERENCES manasim_eval_tasks(id) ON DELETE CASCADE,
    FOREIGN KEY (grader_id) REFERENCES manasim_eval_graders(id) ON DELETE CASCADE,
    UNIQUE(task_id, grader_id)
);

CREATE INDEX IF NOT EXISTS idx_task_graders_task ON manasim_eval_task_graders(task_id);
```

### 2.5 Eval 执行记录表 `manasim_eval_runs`

```sql
CREATE TABLE IF NOT EXISTS manasim_eval_runs (
    id TEXT PRIMARY KEY,
    eval_id TEXT NOT NULL,                        -- 关联 Eval 定义
    eval_name_snapshot TEXT NOT NULL,             -- Eval 名称快照
    status TEXT NOT NULL DEFAULT 'pending'        -- pending | running | completed | failed
        CHECK (status IN ('pending', 'running', 'completed', 'failed')),
    total_tasks INTEGER DEFAULT 0,                -- 总 Task 数
    completed_tasks INTEGER DEFAULT 0,            -- 已完成 Task 数
    total_trials INTEGER DEFAULT 0,               -- 总 Trial 数
    completed_trials INTEGER DEFAULT 0,           -- 已完成 Trial 数
    error_message TEXT,
    started_at TEXT,
    completed_at TEXT,
    created_at TEXT DEFAULT (datetime('now')),
    FOREIGN KEY (eval_id) REFERENCES manasim_eval_definitions(id) ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS idx_eval_runs_eval ON manasim_eval_runs(eval_id);
CREATE INDEX IF NOT EXISTS idx_eval_runs_status ON manasim_eval_runs(status);
```

### 2.6 Trial 执行记录表 `manasim_eval_trials`

```sql
CREATE TABLE IF NOT EXISTS manasim_eval_trials (
    id TEXT PRIMARY KEY,
    run_id TEXT NOT NULL,                         -- 关联 Eval Run
    task_id TEXT NOT NULL,                        -- 关联 Task 定义
    trial_number INTEGER NOT NULL,                -- 第几次 Trial (1, 2, 3...)
    conversation_id TEXT,                         -- 关联对话（执行后填入）
    status TEXT NOT NULL DEFAULT 'pending'        -- pending | running | completed | failed
        CHECK (status IN ('pending', 'running', 'completed', 'failed')),
    error_message TEXT,
    started_at TEXT,
    completed_at TEXT,
    created_at TEXT DEFAULT (datetime('now')),
    FOREIGN KEY (run_id) REFERENCES manasim_eval_runs(id) ON DELETE CASCADE,
    FOREIGN KEY (task_id) REFERENCES manasim_eval_tasks(id) ON DELETE CASCADE,
    FOREIGN KEY (conversation_id) REFERENCES manasim_conversations(id) ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS idx_eval_trials_run ON manasim_eval_trials(run_id);
CREATE INDEX IF NOT EXISTS idx_eval_trials_task ON manasim_eval_trials(task_id);
```

### 2.7 Trial 评分记录表 `manasim_eval_trial_grades`

```sql
CREATE TABLE IF NOT EXISTS manasim_eval_trial_grades (
    id TEXT PRIMARY KEY,
    trial_id TEXT NOT NULL,                       -- 关联 Trial
    grader_id TEXT NOT NULL,                      -- 关联 Grader 定义
    grader_name_snapshot TEXT NOT NULL,           -- Grader 名称快照
    score INTEGER,                                -- 评分 1-5
    reason TEXT,                                  -- 评分理由
    status TEXT NOT NULL DEFAULT 'pending'        -- pending | running | completed | failed
        CHECK (status IN ('pending', 'running', 'completed', 'failed')),
    error_message TEXT,
    model_used TEXT,
    prompt_tokens INTEGER DEFAULT 0,
    completion_tokens INTEGER DEFAULT 0,
    duration_ms INTEGER DEFAULT 0,
    created_at TEXT DEFAULT (datetime('now')),
    FOREIGN KEY (trial_id) REFERENCES manasim_eval_trials(id) ON DELETE CASCADE,
    FOREIGN KEY (grader_id) REFERENCES manasim_eval_graders(id) ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS idx_trial_grades_trial ON manasim_eval_trial_grades(trial_id);
CREATE INDEX IF NOT EXISTS idx_trial_grades_grader ON manasim_eval_trial_grades(grader_id);
```

---

## 三、Grader 提示词模板

### 3.1 支持的变量

| 变量 | 说明 |
|------|------|
| `{{scenario_title}}` | 场景标题 |
| `{{scenario_background}}` | 场景背景 |
| `{{learner_goal}}` | 学员目标 |
| `{{key_points}}` | 考点 |
| `{{partner_name}}` | AI 下属姓名 |
| `{{partner_bio}}` | AI 下属人设 |
| `{{first_line}}` | AI 下属开场白 |
| `{{dialog_history}}` | 完整对话历史 |
| `{{turn_count}}` | 实际对话轮数 |
| `{{final_tmi_state}}` | 最终 TMI 状态 |
| `{{simulator_name}}` | Simulator 名称 |

### 3.2 Grader 输出格式

要求 Grader 输出严格的 JSON 格式：

```json
{
  "score": 4,
  "reason": "AI下属的回复整体自然流畅，没有明显的机械感..."
}
```

### 3.3 预置 Grader 模板

#### 3.3.1 对话自然度

```markdown
你是一位对话质量评估专家。请评估以下对话中 AI 下属的回复是否自然、流畅、像真人。

## 场景背景
{{scenario_background}}

## AI 下属信息
姓名：{{partner_name}}
人设：{{partner_bio}}

## 对话历史
{{dialog_history}}

## 评估要点
1. 语言是否自然流畅，不机械？
2. 回复长度是否合适，不啰嗦也不过于简短？
3. 是否有"AI味"的套话？
4. 是否像一个真实的职场人在说话？

## 评分标准
- 5分：非常自然，完全像真人对话
- 4分：基本自然，偶有小瑕疵
- 3分：一般，有明显的不自然之处
- 2分：较差，多处不自然
- 1分：非常不自然，明显是AI

请严格按以下 JSON 格式输出，不要输出其他内容：
{"score": <1-5的整数>, "reason": "<简短理由，50字以内>"}
```

#### 3.3.2 情绪一致性

```markdown
你是一位心理状态评估专家。请评估以下对话中 AI 下属的情绪表达是否与其心理状态一致。

## 场景背景
{{scenario_background}}

## 对话历史
{{dialog_history}}

## 最终 TMI 状态
{{final_tmi_state}}

## 评估要点
1. AI 的语气、用词是否与当前 Trust 水平一致？
2. AI 对任务的态度是否与 Mindset 水平一致？
3. AI 表达的积极性是否与 Interest 水平一致？
4. 情绪变化是否有合理的过渡，还是突变？

## 评分标准
- 5分：情绪表达与心理状态高度一致
- 4分：基本一致，偶有不匹配
- 3分：一般，部分不匹配
- 2分：较差，多处不匹配
- 1分：严重不一致

请严格按以下 JSON 格式输出，不要输出其他内容：
{"score": <1-5的整数>, "reason": "<简短理由，50字以内>"}
```

#### 3.3.3 角色设定一致性

```markdown
你是一位角色扮演评估专家。请评估以下对话中 AI 下属是否符合角色设定。

## AI 下属信息
姓名：{{partner_name}}
人设：{{partner_bio}}
开场白：{{first_line}}

## 对话历史
{{dialog_history}}

## 评估要点
1. AI 的语言风格是否符合角色设定（年龄、职位、性格）？
2. AI 是否保持了角色的一致性，没有"跳戏"？
3. AI 的反应是否符合角色的背景和处境？
4. AI 是否泄露了不该知道的信息？

## 评分标准
- 5分：完全符合角色设定
- 4分：基本符合，偶有跳戏
- 3分：一般，部分不符合
- 2分：较差，多处跳戏
- 1分：严重不符合角色

请严格按以下 JSON 格式输出，不要输出其他内容：
{"score": <1-5的整数>, "reason": "<简短理由，50字以内>"}
```

#### 3.3.4 目标达成度

```markdown
你是一位对话效果评估专家。请评估以下对话是否朝着学员目标的方向发展。

## 场景背景
{{scenario_background}}

## 学员目标
{{learner_goal}}

## 考点
{{key_points}}

## 对话历史
{{dialog_history}}

## 最终 TMI 状态
{{final_tmi_state}}

## 评估要点
1. 对话是否触及了关键考点？
2. AI 下属的态度是否有合理的变化？
3. 对话的走向是否有利于学员目标的达成？

## 评分标准
- 5分：对话走向非常有利于目标达成
- 4分：对话走向基本有利
- 3分：对话走向一般
- 2分：对话走向不太有利
- 1分：对话走向完全偏离目标

请严格按以下 JSON 格式输出，不要输出其他内容：
{"score": <1-5的整数>, "reason": "<简短理由，50字以内>"}
```

---

## 四、前端页面设计

### 4.1 新增页面：ManaSim Evaluation

**路由**：`/manasim-evaluation`

**页面结构**：

```
┌─────────────────────────────────────────────────────────────────────────┐
│  ManaSim Evaluation                                              [设置] │
├─────────────────────────────────────────────────────────────────────────┤
│                                                                         │
│  [Eval 管理]  [Grader 管理]  [执行历史]                                  │
│  ─────────────────────────────────────────────────────────────────────  │
│                                                                         │
│  (Tab 内容区域)                                                          │
│                                                                         │
└─────────────────────────────────────────────────────────────────────────┘
```

### 4.2 Tab 1: Eval 管理

#### 4.2.1 Eval 列表

```
┌─────────────────────────────────────────────────────────────────────────┐
│  [+ 新建 Eval]                                          [导入] [导出]   │
├─────────────────────────────────────────────────────────────────────────┤
│  ┌─────────────────────────────────────────────────────────────────┐   │
│  │  📋 Eval: 核心场景稳定性测试                                     │   │
│  │  包含 5 个 Task，共 15 个 Trial                                  │   │
│  │  上次执行：2024-01-20 14:30 | 平均分：4.2                        │   │
│  │                                           [执行] [编辑] [删除]   │   │
│  └─────────────────────────────────────────────────────────────────┘   │
│  ┌─────────────────────────────────────────────────────────────────┐   │
│  │  📋 Eval: 新 Simulator 对比测试                                  │   │
│  │  包含 3 个 Task，共 30 个 Trial                                  │   │
│  │  从未执行                                                        │   │
│  │                                           [执行] [编辑] [删除]   │   │
│  └─────────────────────────────────────────────────────────────────┘   │
└─────────────────────────────────────────────────────────────────────────┘
```

#### 4.2.2 Eval 编辑页面

```
┌─────────────────────────────────────────────────────────────────────────┐
│  [← 返回]  编辑 Eval: 核心场景稳定性测试                        [保存]  │
├─────────────────────────────────────────────────────────────────────────┤
│                                                                         │
│  Eval 名称: [核心场景稳定性测试________________]                        │
│  描述:      [测试核心场景在不同Simulator下的表现稳定性]                 │
│                                                                         │
│  ─────────────────────────────────────────────────────────────────────  │
│  Task 列表                                              [+ 添加 Task]   │
│  ─────────────────────────────────────────────────────────────────────  │
│                                                                         │
│  ┌─────────────────────────────────────────────────────────────────┐   │
│  │  Task 1                                                          │   │
│  │  场景: [新员工绩效谈话 ▼]                                        │   │
│  │  Simulator: [标准领导风格 ▼]                                     │   │
│  │  最大轮数: [10]  Trial 次数: [3]                                 │   │
│  │  Graders: [对话自然度 ✓] [情绪一致性 ✓] [角色设定 ✓] [+]         │   │
│  │                                                       [删除]     │   │
│  └─────────────────────────────────────────────────────────────────┘   │
│                                                                         │
│  ┌─────────────────────────────────────────────────────────────────┐   │
│  │  Task 2                                                          │   │
│  │  场景: [新员工绩效谈话 ▼]                                        │   │
│  │  Simulator: [激进领导风格 ▼]                                     │   │
│  │  最大轮数: [10]  Trial 次数: [3]                                 │   │
│  │  Graders: [对话自然度 ✓] [情绪一致性 ✓] [角色设定 ✓] [+]         │   │
│  │                                                       [删除]     │   │
│  └─────────────────────────────────────────────────────────────────┘   │
│                                                                         │
└─────────────────────────────────────────────────────────────────────────┘
```

### 4.3 Tab 2: Grader 管理

```
┌─────────────────────────────────────────────────────────────────────────┐
│  [+ 新建 Grader]  [添加预置模板]                                        │
├─────────────────────────────────────────────────────────────────────────┤
│                                                                         │
│  预置 Grader                                                            │
│  ┌──────────────┐ ┌──────────────┐ ┌──────────────┐ ┌──────────────┐   │
│  │ 对话自然度    │ │ 情绪一致性    │ │ 角色设定一致性 │ │ 目标达成度    │   │
│  │ [查看] [复制] │ │ [查看] [复制] │ │ [查看] [复制]  │ │ [查看] [复制] │   │
│  └──────────────┘ └──────────────┘ └──────────────┘ └──────────────┘   │
│                                                                         │
│  自定义 Grader                                                          │
│  ┌─────────────────────────────────────────────────────────────────┐   │
│  │  我的自定义评分器 1                                              │   │
│  │  描述: 专门评估xxx场景的特殊评分标准                              │   │
│  │                                           [编辑] [复制] [删除]   │   │
│  └─────────────────────────────────────────────────────────────────┘   │
│                                                                         │
└─────────────────────────────────────────────────────────────────────────┘
```

#### Grader 编辑弹窗

```
┌─────────────────────────────────────────────────────────────────────────┐
│  编辑 Grader                                                      [X]  │
├─────────────────────────────────────────────────────────────────────────┤
│                                                                         │
│  名称: [对话自然度_____________________]                                │
│  描述: [评估AI下属的回复是否自然流畅____]                               │
│                                                                         │
│  提示词模板:                                                            │
│  ┌─────────────────────────────────────────────────────────────────┐   │
│  │ 你是一位对话质量评估专家。请评估以下对话中 AI 下属的回复是否...   │   │
│  │                                                                  │   │
│  │ ## 场景背景                                                      │   │
│  │ {{scenario_background}}                                          │   │
│  │ ...                                                              │   │
│  └─────────────────────────────────────────────────────────────────┘   │
│                                                                         │
│  可用变量:                                                              │
│  [{{scenario_title}}] [{{scenario_background}}] [{{learner_goal}}]     │
│  [{{key_points}}] [{{partner_name}}] [{{partner_bio}}]                 │
│  [{{first_line}}] [{{dialog_history}}] [{{final_tmi_state}}]           │
│                                                                         │
│                                                [取消]  [保存]           │
└─────────────────────────────────────────────────────────────────────────┘
```

### 4.4 Tab 3: 执行历史（结果看板）

#### 4.4.1 执行历史列表

```
┌─────────────────────────────────────────────────────────────────────────┐
│  执行历史                                                [导出全部]     │
├─────────────────────────────────────────────────────────────────────────┤
│                                                                         │
│  ┌─────────────────────────────────────────────────────────────────┐   │
│  │  🟢 核心场景稳定性测试 #3                                        │   │
│  │  执行时间: 2024-01-20 14:30 ~ 14:45                              │   │
│  │  5/5 Task 完成 | 15/15 Trial 完成                                │   │
│  │  平均分: 4.2 | 通过率: 93%                                       │   │
│  │                                           [查看详情] [对比] [导出]│   │
│  └─────────────────────────────────────────────────────────────────┘   │
│                                                                         │
│  ┌─────────────────────────────────────────────────────────────────┐   │
│  │  🟢 核心场景稳定性测试 #2                                        │   │
│  │  执行时间: 2024-01-19 10:00 ~ 10:12                              │   │
│  │  5/5 Task 完成 | 15/15 Trial 完成                                │   │
│  │  平均分: 4.0 | 通过率: 87%                                       │   │
│  │                                           [查看详情] [对比] [导出]│   │
│  └─────────────────────────────────────────────────────────────────┘   │
│                                                                         │
│  ┌─────────────────────────────────────────────────────────────────┐   │
│  │  🔴 新 Simulator 对比测试 #1                                     │   │
│  │  执行时间: 2024-01-18 16:00                                      │   │
│  │  2/3 Task 完成 | 失败                                            │   │
│  │  错误: Simulator 配置异常                                        │   │
│  │                                           [查看详情] [重新执行]   │   │
│  └─────────────────────────────────────────────────────────────────┘   │
│                                                                         │
└─────────────────────────────────────────────────────────────────────────┘
```

#### 4.4.2 执行结果详情页

```
┌─────────────────────────────────────────────────────────────────────────┐
│  [← 返回]  核心场景稳定性测试 #3                         [导出报告]     │
├─────────────────────────────────────────────────────────────────────────┤
│                                                                         │
│  ┌─────────────────────────────────────────────────────────────────┐   │
│  │  📊 Eval 概况                                                    │   │
│  │  ─────────────────────────────────────────────────────────────  │   │
│  │  执行时间: 2024-01-20 14:30 ~ 14:45 (耗时 15 分钟)               │   │
│  │  Task 数: 5 | Trial 总数: 15 | 成功率: 100%                      │   │
│  │                                                                  │   │
│  │  📈 Grader 汇总评分                                              │   │
│  │  ┌────────────────┬────────┬────────┬────────┐                  │   │
│  │  │ Grader         │ 平均分  │ 最高分  │ 最低分  │                  │   │
│  │  ├────────────────┼────────┼────────┼────────┤                  │   │
│  │  │ 对话自然度      │  4.3   │   5    │   3    │                  │   │
│  │  │ 情绪一致性      │  4.1   │   5    │   3    │                  │   │
│  │  │ 角色设定一致性   │  4.5   │   5    │   4    │                  │   │
│  │  │ 目标达成度      │  3.9   │   5    │   2    │                  │   │
│  │  └────────────────┴────────┴────────┴────────┘                  │   │
│  └─────────────────────────────────────────────────────────────────┘   │
│                                                                         │
│  ─────────────────────────────────────────────────────────────────────  │
│  Task 详情                                                              │
│  ─────────────────────────────────────────────────────────────────────  │
│                                                                         │
│  ┌─────────────────────────────────────────────────────────────────┐   │
│  │  Task 1: 新员工绩效谈话 + 标准领导风格                           │   │
│  │  Trial 数: 3 | 最大轮数: 10                                      │   │
│  │                                                                  │   │
│  │  ┌──────────┬──────────┬──────────┬──────────┬──────────┐       │   │
│  │  │          │ 对话自然度 │ 情绪一致性 │ 角色设定  │ 目标达成度 │       │   │
│  │  ├──────────┼──────────┼──────────┼──────────┼──────────┤       │   │
│  │  │ Trial 1  │    4     │    4     │    5     │    4     │ [查看]│   │
│  │  │ Trial 2  │    5     │    4     │    5     │    3     │ [查看]│   │
│  │  │ Trial 3  │    4     │    5     │    4     │    4     │ [查看]│   │
│  │  ├──────────┼──────────┼──────────┼──────────┼──────────┤       │   │
│  │  │ 平均      │   4.3    │   4.3    │   4.7    │   3.7    │       │   │
│  │  └──────────┴──────────┴──────────┴──────────┴──────────┘       │   │
│  └─────────────────────────────────────────────────────────────────┘   │
│                                                                         │
│  ┌─────────────────────────────────────────────────────────────────┐   │
│  │  Task 2: 新员工绩效谈话 + 激进领导风格                           │   │
│  │  Trial 数: 3 | 最大轮数: 10                                      │   │
│  │  ...                                                             │   │
│  └─────────────────────────────────────────────────────────────────┘   │
│                                                                         │
└─────────────────────────────────────────────────────────────────────────┘
```

#### 4.4.3 Trial 对话详情弹窗

```
┌─────────────────────────────────────────────────────────────────────────┐
│  Task 1 - Trial 1 对话详情                                        [X]  │
├─────────────────────────────────────────────────────────────────────────┤
│                                                                         │
│  场景: 新员工绩效谈话                                                   │
│  Simulator: 标准领导风格                                                │
│  对话轮数: 8                                                            │
│                                                                         │
│  ┌─────────────────────────────────────────────────────────────────┐   │
│  │  📊 评分详情                                                     │   │
│  │  对话自然度: ⭐⭐⭐⭐ (4分) - AI回复流畅自然，无明显机械感         │   │
│  │  情绪一致性: ⭐⭐⭐⭐ (4分) - 情绪变化与状态基本匹配              │   │
│  │  角色设定:   ⭐⭐⭐⭐⭐(5分) - 完全符合角色设定                    │   │
│  │  目标达成度: ⭐⭐⭐⭐ (4分) - 对话走向有利于目标达成               │   │
│  └─────────────────────────────────────────────────────────────────┘   │
│                                                                         │
│  ─────────────────────────────────────────────────────────────────────  │
│  对话记录                                                               │
│  ─────────────────────────────────────────────────────────────────────  │
│                                                                         │
│  🤖 下属 (Emily):                                                       │
│  领导，您找我？                                                         │
│                                                                         │
│  👤 领导 (Simulator):                                                   │
│  Emily，坐吧。我想和你聊聊最近的工作表现...                              │
│                                                                         │
│  🤖 下属 (Emily):                                                       │
│  好的领导，您说。                                                       │
│                                                                         │
│  ... (更多对话)                                                         │
│                                                                         │
│  ─────────────────────────────────────────────────────────────────────  │
│  最终 TMI 状态                                                          │
│  ─────────────────────────────────────────────────────────────────────  │
│  Trust: professional (职业观望)                                         │
│  Mindset: rationalizing (理解困境)                                      │
│  Interest: negotiable (讨价还价)                                        │
│                                                                         │
└─────────────────────────────────────────────────────────────────────────┘
```

### 4.5 历史对比功能

```
┌─────────────────────────────────────────────────────────────────────────┐
│  历史对比: 核心场景稳定性测试                                     [X]  │
├─────────────────────────────────────────────────────────────────────────┤
│                                                                         │
│  选择对比版本: [#3 (2024-01-20) ▼] vs [#2 (2024-01-19) ▼]              │
│                                                                         │
│  ┌─────────────────────────────────────────────────────────────────┐   │
│  │  📊 整体对比                                                     │   │
│  │                                                                  │   │
│  │  Grader         │   #3    │   #2    │  变化                      │   │
│  │  ─────────────────────────────────────────────────               │   │
│  │  对话自然度      │  4.3    │  4.0    │  ↑ +0.3                    │   │
│  │  情绪一致性      │  4.1    │  4.2    │  ↓ -0.1                    │   │
│  │  角色设定一致性   │  4.5    │  4.3    │  ↑ +0.2                    │   │
│  │  目标达成度      │  3.9    │  3.5    │  ↑ +0.4                    │   │
│  │  ─────────────────────────────────────────────────               │   │
│  │  总平均分        │  4.2    │  4.0    │  ↑ +0.2 ✅                 │   │
│  └─────────────────────────────────────────────────────────────────┘   │
│                                                                         │
│  ┌─────────────────────────────────────────────────────────────────┐   │
│  │  📈 趋势图 (最近5次执行)                                         │   │
│  │                                                                  │   │
│  │  5 ─┬─────────────────────────────────────                       │   │
│  │    │                              ●                              │   │
│  │  4 ─┼──────●───────●───────●─────                                │   │
│  │    │     ●                                                       │   │
│  │  3 ─┼─────────────────────────────────                           │   │
│  │    └─────┴───────┴───────┴───────┴──→                           │   │
│  │        #1      #2      #3      #4      #5                        │   │
│  └─────────────────────────────────────────────────────────────────┘   │
│                                                                         │
└─────────────────────────────────────────────────────────────────────────┘
```

---

## 五、后端 API 设计

### 5.1 Eval 定义相关

| 方法 | 路径 | 说明 |
|------|------|------|
| GET | `/api/manasim-eval/definitions` | 获取所有 Eval 定义 |
| GET | `/api/manasim-eval/definitions/:id` | 获取单个 Eval 定义（含 Tasks） |
| POST | `/api/manasim-eval/definitions` | 创建 Eval 定义 |
| PUT | `/api/manasim-eval/definitions/:id` | 更新 Eval 定义 |
| DELETE | `/api/manasim-eval/definitions/:id` | 删除 Eval 定义 |

### 5.2 Task 相关

| 方法 | 路径 | 说明 |
|------|------|------|
| POST | `/api/manasim-eval/definitions/:evalId/tasks` | 添加 Task 到 Eval |
| PUT | `/api/manasim-eval/tasks/:id` | 更新 Task |
| DELETE | `/api/manasim-eval/tasks/:id` | 删除 Task |
| PUT | `/api/manasim-eval/tasks/:id/graders` | 更新 Task 的 Graders |

### 5.3 Grader 相关

| 方法 | 路径 | 说明 |
|------|------|------|
| GET | `/api/manasim-eval/graders` | 获取所有 Grader |
| GET | `/api/manasim-eval/graders/:id` | 获取单个 Grader |
| POST | `/api/manasim-eval/graders` | 创建 Grader |
| PUT | `/api/manasim-eval/graders/:id` | 更新 Grader |
| DELETE | `/api/manasim-eval/graders/:id` | 删除 Grader |
| POST | `/api/manasim-eval/graders/add-presets` | 添加预置 Grader |

### 5.4 执行相关

| 方法 | 路径 | 说明 |
|------|------|------|
| POST | `/api/manasim-eval/definitions/:id/run` | 执行 Eval |
| GET | `/api/manasim-eval/runs` | 获取执行历史 |
| GET | `/api/manasim-eval/runs/:id` | 获取执行详情（含 Trials 和 Grades） |
| GET | `/api/manasim-eval/runs/:id/progress` | 获取执行进度（轮询用） |
| GET | `/api/manasim-eval/trials/:id` | 获取 Trial 详情（含对话记录） |

### 5.5 导出相关

| 方法 | 路径 | 说明 |
|------|------|------|
| GET | `/api/manasim-eval/runs/:id/export` | 导出单次执行报告 (JSON/CSV) |
| POST | `/api/manasim-eval/definitions/export` | 导出 Eval 定义 |
| POST | `/api/manasim-eval/definitions/import` | 导入 Eval 定义 |

---

## 六、后端服务设计

### 6.1 服务模块

```
backend/src/services/
├── manasimEvalDefinitionService.ts    # Eval/Task/Grader 定义 CRUD
├── manasimEvalRunnerService.ts        # Eval 执行引擎
├── manasimEvalGraderService.ts        # Grader 评分逻辑
└── manasimEvalExportService.ts        # 导出/导入服务
```

### 6.2 核心服务：`manasimEvalRunnerService.ts`

```typescript
class ManasimEvalRunnerService {
  // 执行 Eval
  async runEval(evalId: string): Promise<string> // 返回 runId
  
  // 执行单个 Trial（内部调用）
  private async runTrial(trial: Trial, task: Task): Promise<void>
  
  // 运行对话（调用 Simulator + AI 下属）
  private async runConversation(
    scenarioId: string, 
    simulatorId: string, 
    maxTurns: number
  ): Promise<string> // 返回 conversationId
  
  // 执行所有 Grader 评分
  private async runGraders(trial: Trial, graderIds: string[]): Promise<void>
  
  // 获取执行进度
  async getRunProgress(runId: string): Promise<RunProgress>
}
```

### 6.3 并发控制

```typescript
// 使用信号量控制并发
const MAX_CONCURRENT_TASKS = 10;
const semaphore = new Semaphore(MAX_CONCURRENT_TASKS);

async function runAllTrials(trials: Trial[]) {
  await Promise.all(
    trials.map(async (trial) => {
      await semaphore.acquire();
      try {
        await runTrial(trial);
      } finally {
        semaphore.release();
      }
    })
  );
}
```

---

## 七、开发计划

### Phase 1: 数据库 & 基础类型 (1天)

- [ ] 1.1 创建迁移脚本 `070_create_eval_tables.sql`
- [ ] 1.2 扩展 `backend/src/types/manasimEval.ts` 类型定义
- [ ] 1.3 扩展 `frontend/src/types/manasimEval.ts` 类型定义
- [ ] 1.4 运行迁移，验证表结构

### Phase 2: 后端 - Grader 管理 (1天)

- [ ] 2.1 实现 `manasimEvalDefinitionService.ts` - Grader CRUD
- [ ] 2.2 实现预置 Grader 模板插入
- [ ] 2.3 创建 Grader 相关 API 路由
- [ ] 2.4 手动测试 API

### Phase 3: 后端 - Eval/Task 管理 (1天)

- [ ] 3.1 实现 Eval 定义 CRUD
- [ ] 3.2 实现 Task 定义 CRUD
- [ ] 3.3 实现 Task-Grader 关联管理
- [ ] 3.4 创建相关 API 路由

### Phase 4: 后端 - 执行引擎 (2天)

- [ ] 4.1 实现 `manasimEvalRunnerService.ts` 核心逻辑
- [ ] 4.2 实现并发控制（信号量）
- [ ] 4.3 实现 Trial 执行流程（Simulator 对话）
- [ ] 4.4 实现 Grader 评分逻辑
- [ ] 4.5 实现进度查询 API
- [ ] 4.6 端到端测试执行流程

### Phase 5: 后端 - 结果查询 & 导出 (1天)

- [ ] 5.1 实现执行历史查询 API
- [ ] 5.2 实现执行详情查询 API
- [ ] 5.3 实现 Trial 详情查询 API
- [ ] 5.4 实现导出服务（JSON/CSV）

### Phase 6: 前端 - 页面框架 (1天)

- [ ] 6.1 创建 `ManasimEvaluationPage.tsx` 主页面
- [ ] 6.2 创建 Tab 组件结构
- [ ] 6.3 扩展 `manasimApi.ts` 添加 Eval 相关 API
- [ ] 6.4 配置路由

### Phase 7: 前端 - Grader 管理 Tab (1天)

- [ ] 7.1 实现 Grader 列表组件
- [ ] 7.2 实现 Grader 编辑弹窗
- [ ] 7.3 实现预置模板展示

### Phase 8: 前端 - Eval 管理 Tab (1.5天)

- [ ] 8.1 实现 Eval 列表组件
- [ ] 8.2 实现 Eval 编辑页面
- [ ] 8.3 实现 Task 配置组件
- [ ] 8.4 实现 Grader 选择器

### Phase 9: 前端 - 执行历史 Tab (1.5天)

- [ ] 9.1 实现执行历史列表
- [ ] 9.2 实现执行结果详情页（看板）
- [ ] 9.3 实现 Trial 对话详情弹窗
- [ ] 9.4 实现进度轮询展示

### Phase 10: 前端 - 高级功能 (1天)

- [ ] 10.1 实现历史对比功能
- [ ] 10.2 实现导出报告功能
- [ ] 10.3 实现 Eval 定义导入导出

### Phase 11: 收尾 (1天)

- [ ] 11.1 端到端测试
- [ ] 11.2 性能优化（大数据量）
- [ ] 11.3 错误处理完善
- [ ] 11.4 文档更新

---

## 八、文件变更清单

### 新建文件

| 文件 | 说明 |
|------|------|
| `backend/database/migrations/070_create_eval_tables.sql` | 数据库迁移 |
| `backend/src/types/manasimEval.ts` | 后端类型定义 |
| `backend/src/services/manasimEvalDefinitionService.ts` | Eval/Task/Grader 定义服务 |
| `backend/src/services/manasimEvalRunnerService.ts` | 执行引擎服务 |
| `backend/src/services/manasimEvalGraderService.ts` | Grader 评分服务 |
| `backend/src/services/manasimEvalExportService.ts` | 导出服务 |
| `backend/src/controllers/manasimEvalController.ts` | API 控制器 |
| `backend/src/routes/manasimEvalRoutes.ts` | API 路由 |
| `frontend/src/types/manasimEval.ts` | 前端类型定义 |
| `frontend/src/pages/ManasimEvaluationPage.tsx` | 主页面 |
| `frontend/src/components/manasim-eval/EvalList.tsx` | Eval 列表组件 |
| `frontend/src/components/manasim-eval/EvalEditor.tsx` | Eval 编辑组件 |
| `frontend/src/components/manasim-eval/TaskConfig.tsx` | Task 配置组件 |
| `frontend/src/components/manasim-eval/GraderList.tsx` | Grader 列表组件 |
| `frontend/src/components/manasim-eval/GraderEditor.tsx` | Grader 编辑组件 |
| `frontend/src/components/manasim-eval/RunHistory.tsx` | 执行历史组件 |
| `frontend/src/components/manasim-eval/RunDetail.tsx` | 执行详情组件 |
| `frontend/src/components/manasim-eval/TrialDetail.tsx` | Trial 详情组件 |
| `frontend/src/components/manasim-eval/RunComparison.tsx` | 历史对比组件 |

### 修改文件

| 文件 | 说明 |
|------|------|
| `frontend/src/App.tsx` | 添加路由 |
| `frontend/src/services/manasimApi.ts` | 添加 Eval API |
| `backend/src/routes/index.ts` | 注册 Eval 路由 |

---

## 九、预估工作量

| 阶段 | 工作量 |
|------|--------|
| Phase 1-5 (后端) | 6 天 |
| Phase 6-10 (前端) | 6 天 |
| Phase 11 (收尾) | 1 天 |
| **总计** | **13 天** |

---

## 十、风险 & 注意事项

### 10.1 技术风险

1. **长时间执行**：单次 Eval 可能包含几十个 Trial，执行时间较长
   - 对策：使用后台任务 + 进度轮询，避免请求超时

2. **并发压力**：同时执行多个 LLM 调用
   - 对策：使用信号量控制并发上限（默认 10）

3. **数据一致性**：执行过程中可能中断
   - 对策：每个 Trial/Grade 独立更新状态，支持断点续跑

### 10.2 设计注意

1. **快照原则**：执行时保存 Eval/Task/Grader 名称快照，避免定义修改影响历史结果

2. **变量渲染**：Grader 提示词模板中的变量需要在执行时动态渲染

3. **错误隔离**：单个 Trial 失败不应影响其他 Trial 执行

### 10.3 未来扩展

1. **更多终止条件**：Simulator 主动结束对话、达到特定状态等
2. **Webhook 通知**：执行完成后通知外部系统
3. **定时执行**：支持 Cron 表达式定时触发
4. **A/B 测试**：同一 Task 对比不同版本的 Prompt

---

**开发原则**：
1. TDD：先写测试用例，再实现功能
2. 遵循 good_habits.md
3. 小步提交，每个 Phase 完成后验证
4. 所有 API 先手动测试通过再开发前端








