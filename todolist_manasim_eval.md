# ManaSim Eval（AI 下属行为评估）开发计划

> **目的**：评估 AI 下属在对话中的表现是否符合场景预期
> **区别于已有评估**：已有的 ManasimEvaluation 是评估学员能力；本 Eval 是评估 AI 下属行为

---

## 一、需求概要

| 项目 | 说明 |
|------|------|
| 评估对象 | AI 下属（扮演 Emily 等角色的 AI） |
| 定义位置 | 场景级别，每个场景可定义多个 Eval |
| Eval 本质 | 提示词模板，支持变量引用 |
| 输出格式 | Markdown 文本（暂不结构化） |
| 模型配置 | 全局级别配置默认 Eval 模型 |
| 执行方式 | 多个 Eval 可并行执行 |
| 结果保存 | 保存到数据库，可查看历史 |

### 支持的变量
| 变量 | 说明 |
|------|------|
| `{{dialog_history}}` | 完整对话历史 |
| `{{background}}` | 场景背景（展示给学员） |
| `{{learner_goal}}` | 学员目标 |
| `{{key_points}}` | 考点 |
| `{{final_tmi_state}}` | 最终 TMI 状态 |
| `{{first_line}}` | AI 下属开场白 |

### 预置 Eval 模板
1. **对话自然度** - AI 的回复是否像真人
2. **情绪一致性** - AI 的情绪表达是否与 TMI 状态一致
3. **角色设定一致性** - AI 是否符合人设（语言风格、背景等）
4. **关键转折点** - AI 在学员给予认可后是否有正向变化

---

## 二、数据库设计

### 2.1 新建 `manasim_scenario_evals` 表

```sql
CREATE TABLE IF NOT EXISTS manasim_scenario_evals (
    id TEXT PRIMARY KEY,
    scenario_id TEXT NOT NULL,                    -- 关联场景
    name TEXT NOT NULL,                           -- Eval 名称
    description TEXT,                             -- Eval 描述
    prompt_template TEXT NOT NULL,                -- 提示词模板（支持变量）
    sort_order INTEGER DEFAULT 0,
    is_active INTEGER DEFAULT 1,
    created_at TEXT DEFAULT (datetime('now')),
    updated_at TEXT DEFAULT (datetime('now')),
    FOREIGN KEY (scenario_id) REFERENCES manasim_scenarios(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_scenario_evals_scenario ON manasim_scenario_evals(scenario_id);
```

### 2.2 新建 `manasim_eval_results` 表

```sql
CREATE TABLE IF NOT EXISTS manasim_eval_results (
    id TEXT PRIMARY KEY,
    conversation_id TEXT NOT NULL,                -- 关联对话
    eval_id TEXT NOT NULL,                        -- 关联 Eval 定义
    eval_name TEXT NOT NULL,                      -- Eval 名称快照
    result TEXT,                                  -- Markdown 结果
    status TEXT NOT NULL DEFAULT 'pending'        -- pending | running | completed | failed
        CHECK (status IN ('pending', 'running', 'completed', 'failed')),
    error_message TEXT,                           -- 错误信息
    model_used TEXT,                              -- 使用的模型
    prompt_tokens INTEGER DEFAULT 0,
    completion_tokens INTEGER DEFAULT 0,
    duration_ms INTEGER DEFAULT 0,
    created_at TEXT DEFAULT (datetime('now')),
    FOREIGN KEY (conversation_id) REFERENCES manasim_conversations(id) ON DELETE CASCADE,
    FOREIGN KEY (eval_id) REFERENCES manasim_scenario_evals(id) ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS idx_eval_results_conversation ON manasim_eval_results(conversation_id);
CREATE INDEX IF NOT EXISTS idx_eval_results_eval ON manasim_eval_results(eval_id);
```

### 2.3 扩展 `system_settings` 表

```sql
ALTER TABLE system_settings ADD COLUMN manasim_eval_default_model TEXT DEFAULT 'qwen-plus';
```

---

## 三、后端开发

### 3.1 类型定义 (`backend/src/types/manasim.ts`)

```typescript
// Eval 定义
export interface ManasimScenarioEval {
  id: string;
  scenario_id: string;
  name: string;
  description: string | null;
  prompt_template: string;
  sort_order: number;
  is_active: boolean;
  created_at: Date;
  updated_at: Date;
}

// Eval 执行结果
export interface ManasimEvalResult {
  id: string;
  conversation_id: string;
  eval_id: string;
  eval_name: string;
  result: string | null;
  status: 'pending' | 'running' | 'completed' | 'failed';
  error_message: string | null;
  model_used: string | null;
  prompt_tokens: number;
  completion_tokens: number;
  duration_ms: number;
  created_at: Date;
}

// 执行请求
export interface RunEvalsRequest {
  conversation_id: string;
  eval_ids: string[];  // 要执行的 eval ID 列表
}

// 执行响应（单个）
export interface EvalExecutionStatus {
  eval_id: string;
  eval_name: string;
  status: 'pending' | 'running' | 'completed' | 'failed';
  result?: string;
  error_message?: string;
  duration_ms?: number;
}
```

### 3.2 服务层

#### `manasimScenarioEvalService.ts` - Eval 定义 CRUD

```typescript
class ManasimScenarioEvalService {
  // CRUD
  async getEvalsByScenario(scenarioId: string): Promise<ManasimScenarioEval[]>
  async getEvalById(id: string): Promise<ManasimScenarioEval | null>
  async createEval(data: CreateEvalRequest): Promise<ManasimScenarioEval>
  async updateEval(id: string, data: UpdateEvalRequest): Promise<void>
  async deleteEval(id: string): Promise<void>
  
  // 预置模板
  async addPresetEvalsToScenario(scenarioId: string): Promise<void>
}
```

#### `manasimEvalExecutionService.ts` - Eval 执行

```typescript
class ManasimEvalExecutionService {
  // 执行 Eval（并行）
  async runEvals(conversationId: string, evalIds: string[]): Promise<string[]>  // 返回 result_ids
  
  // 获取执行结果
  async getResultsByConversation(conversationId: string): Promise<ManasimEvalResult[]>
  async getResultById(resultId: string): Promise<ManasimEvalResult | null>
  
  // 变量替换
  private renderTemplate(template: string, variables: Record<string, string>): string
  
  // 准备变量
  private async prepareVariables(conversationId: string): Promise<Record<string, string>>
}
```

### 3.3 控制器 (`manasimScenarioEvalController.ts`)

| 方法 | 路径 | 说明 |
|------|------|------|
| GET | `/scenarios/:id/evals` | 获取场景的所有 Eval |
| POST | `/scenarios/:id/evals` | 创建 Eval |
| PUT | `/evals/:id` | 更新 Eval |
| DELETE | `/evals/:id` | 删除 Eval |
| POST | `/scenarios/:id/evals/add-presets` | 添加预置模板到场景 |
| POST | `/conversations/:id/run-evals` | 执行 Eval（并行） |
| GET | `/conversations/:id/eval-results` | 获取 Eval 结果 |

### 3.4 路由配置

在 `manasimRoutes.ts` 中添加 Eval 相关路由。

---

## 四、前端开发

### 4.1 API 服务 (`manasimApi.ts`)

```typescript
export const scenarioEvalApi = {
  // Eval 定义
  getByScenario: (scenarioId: string) => api.get(`/scenarios/${scenarioId}/evals`),
  create: (scenarioId: string, data) => api.post(`/scenarios/${scenarioId}/evals`, data),
  update: (evalId: string, data) => api.put(`/evals/${evalId}`, data),
  delete: (evalId: string) => api.delete(`/evals/${evalId}`),
  addPresets: (scenarioId: string) => api.post(`/scenarios/${scenarioId}/evals/add-presets`),
  
  // Eval 执行
  run: (conversationId: string, evalIds: string[]) => 
    api.post(`/conversations/${conversationId}/run-evals`, { eval_ids: evalIds }),
  getResults: (conversationId: string) => 
    api.get(`/conversations/${conversationId}/eval-results`),
};
```

### 4.2 场景详情页 - Eval 管理 Tab

在 `ManasimAdminPage.tsx` 的场景详情面板中新增 **「Eval 配置」** Tab：

```
[基本信息] [角色设定] [TMI 定义] [Eval 配置]  ← 新增
```

**功能点：**
- Eval 列表展示（名称、描述、状态）
- 新建 Eval 表单
  - 名称
  - 描述
  - 提示词模板（带变量提示）
- 编辑/删除 Eval
- 「添加预置模板」按钮
- 变量列表提示（可复制）

### 4.3 对话界面 - Eval 按钮与弹窗

在 `ManasimChatInterface.tsx` 头部操作区新增 **「Eval」** 按钮：

```
[返回] 对话名称 [ManaSim] [信息] ... [Eval] [评估]
                                       ↑ 新增
```

**Eval 弹窗设计：**

```
┌───────────────────────────────────────────────────────────┐
│                    AI 下属行为评估                          │
├──────────────────┬────────────────────────────────────────┤
│  ☑ 对话自然度     │  ## 对话自然度评估                       │
│  ☑ 情绪一致性     │                                        │
│  ☑ 角色设定一致性  │  AI 下属的回复整体自然流畅...             │
│  ☑ 关键转折点     │                                        │
│                  │  ### 亮点                               │
│  [全选] [取消]    │  - 语言风格符合职场新人特点               │
│                  │  - 情绪表达真实                          │
│                  │                                        │
│                  │  ⏳ 情绪一致性：评估中...                  │
│                  │  ✅ 角色设定一致性：完成                   │
│                  │  ⏳ 关键转折点：评估中...                  │
├──────────────────┴────────────────────────────────────────┤
│                              [关闭] [重新评估]              │
└───────────────────────────────────────────────────────────┘
```

**功能点：**
- 左侧：多选 Eval 列表（默认全选）
- 右侧：选中 Eval 的结果展示
  - 每个 Eval 独立显示状态（pending/running/completed/failed）
  - 结果用 Markdown 渲染
- 并行执行：点击「开始评估」后并行调用
- 结果轮询：每秒轮询获取最新状态

### 4.4 系统设置页面

在系统设置中增加 **Eval 默认模型** 配置项。

---

## 五、预置 Eval 模板

### 5.1 对话自然度

```markdown
你是一位对话质量评估专家。请评估以下对话中 AI 下属的回复是否自然、流畅、像真人。

## 对话背景
{{background}}

## 对话历史
{{dialog_history}}

## 评估要点
1. 语言是否自然流畅，不机械？
2. 回复长度是否合适，不啰嗦也不过于简短？
3. 是否有"AI味"的套话？
4. 是否像一个真实的职场人在说话？

请用 Markdown 格式输出你的评估结论。
```

### 5.2 情绪一致性

```markdown
你是一位心理状态评估专家。请评估以下对话中 AI 下属的情绪表达是否与其 TMI 状态一致。

## 对话背景
{{background}}

## 对话历史
{{dialog_history}}

## 最终 TMI 状态
{{final_tmi_state}}

## 评估要点
1. AI 的语气、用词是否与当前 Trust 水平一致？
2. AI 对任务的态度是否与 Mindset 水平一致？
3. AI 表达的积极性是否与 Interest 水平一致？
4. 情绪变化是否有合理的过渡，还是突变？

请用 Markdown 格式输出你的评估结论。
```

### 5.3 角色设定一致性

```markdown
你是一位角色扮演评估专家。请评估以下对话中 AI 下属是否符合角色设定。

## 对话背景
{{background}}

## AI 下属开场白
{{first_line}}

## 对话历史
{{dialog_history}}

## 评估要点
1. AI 的语言风格是否符合角色设定（年龄、职位、性格）？
2. AI 是否保持了角色的一致性，没有"跳戏"？
3. AI 的反应是否符合角色的背景和处境？
4. AI 是否泄露了不该知道的信息？

请用 Markdown 格式输出你的评估结论。
```

### 5.4 关键转折点

```markdown
你是一位行为分析专家。请评估以下对话中 AI 下属在关键节点的反应是否合理。

## 对话背景
{{background}}

## 学员目标
{{learner_goal}}

## 考点
{{key_points}}

## 对话历史
{{dialog_history}}

## 最终 TMI 状态
{{final_tmi_state}}

## 评估要点
1. 当学员给予认可/理解时，AI 是否有正向变化？
2. 当学员施压/命令时，AI 是否有合理的防御反应？
3. TMI 状态的变化是否与对话内容匹配？
4. 关键转折是否自然，还是过于突兀？

请用 Markdown 格式输出你的评估结论。
```

---

## 六、开发顺序（TDD）

### Phase 1: 数据库 & 类型
- [ ] 1.1 创建迁移脚本 `066_create_scenario_evals_table.sql`
- [ ] 1.2 扩展 `manasim.ts` 类型定义
- [ ] 1.3 运行迁移，验证表结构

### Phase 2: 后端服务
- [ ] 2.1 实现 `manasimScenarioEvalService.ts` - CRUD
- [ ] 2.2 实现 `manasimEvalExecutionService.ts` - 执行逻辑
- [ ] 2.3 实现变量替换和准备
- [ ] 2.4 插入预置 Eval 模板

### Phase 3: 后端 API
- [ ] 3.1 创建 `manasimScenarioEvalController.ts`
- [ ] 3.2 配置路由
- [ ] 3.3 手动测试 API

### Phase 4: 前端 - 管理
- [ ] 4.1 扩展 `manasimApi.ts`
- [ ] 4.2 在场景详情页添加 Eval 管理 Tab
- [ ] 4.3 实现 Eval CRUD UI

### Phase 5: 前端 - 执行
- [ ] 5.1 在对话界面添加 Eval 按钮
- [ ] 5.2 实现 Eval 弹窗组件 `ManasimEvalModal.tsx`
- [ ] 5.3 实现并行执行和状态轮询
- [ ] 5.4 Markdown 渲染结果

### Phase 6: 收尾
- [ ] 6.1 系统设置增加 Eval 默认模型
- [ ] 6.2 端到端测试
- [ ] 6.3 文档更新

---

## 七、关键注意点

### 7.1 与已有评估的区别
- **ManasimEvaluation**：评估学员能力，结构化输出（雷达图等）
- **ManasimScenarioEval**：评估 AI 下属行为，Markdown 输出

命名上用 `ScenarioEval` 区分，避免混淆。

### 7.2 并行执行
- 使用 `Promise.all` 并行调用多个 Eval
- 每个 Eval 独立保存结果，独立显示状态
- 一个失败不影响其他

### 7.3 变量准备
- 需要从对话和场景中提取所有变量
- `final_tmi_state` 需要格式化为可读文本

### 7.4 结果保存
- 每次执行保存新记录
- 同一对话可以有多次 Eval 执行历史

---

## 八、文件变更清单

| 文件 | 变更类型 | 说明 |
|------|---------|------|
| `066_create_scenario_evals_table.sql` | 新建 | 数据库迁移 |
| `backend/src/types/manasim.ts` | 修改 | 新增类型定义 |
| `backend/src/services/manasimScenarioEvalService.ts` | 新建 | Eval 定义 CRUD |
| `backend/src/services/manasimEvalExecutionService.ts` | 新建 | Eval 执行逻辑 |
| `backend/src/controllers/manasimScenarioEvalController.ts` | 新建 | API 控制器 |
| `backend/src/routes/manasimRoutes.ts` | 修改 | 添加路由 |
| `frontend/src/services/manasimApi.ts` | 修改 | 添加 API |
| `frontend/src/types/manasim.ts` | 修改 | 新增类型 |
| `frontend/src/pages/ManasimAdminPage.tsx` | 修改 | 添加 Eval Tab |
| `frontend/src/components/ManasimChatInterface.tsx` | 修改 | 添加 Eval 按钮 |
| `frontend/src/components/ManasimEvalModal.tsx` | 新建 | Eval 弹窗 |
| `backend/src/services/systemSettingsService.ts` | 修改 | 添加 Eval 模型配置 |

---

**预估工作量**：约 8-10 小时

**开发原则**：
1. TDD：先写测试用例，再实现功能
2. 遵循 good_habits.md
3. 小步提交，每个 Phase 完成后验证








