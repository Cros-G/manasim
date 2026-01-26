import sqlite3 from 'sqlite3';
import path from 'path';

const DB_PATH = path.join(__dirname, '../../database/chatbot.db');

class Database {
  private db: sqlite3.Database;
  
  constructor() {
    this.db = new sqlite3.Database(DB_PATH, (err) => {
      if (err) {
        console.error('Error opening database:', err);
      } else {
        console.log('📦 Connected to SQLite database');
        this.initializeTables();
      }
    });
  }
  
  private async initializeTables() {
    const queries = [
      // Tasks table
      `CREATE TABLE IF NOT EXISTS tasks (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        description TEXT,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
      )`,
      
      // Task phases table  
      `CREATE TABLE IF NOT EXISTS task_phases (
        id TEXT PRIMARY KEY,
        task_id TEXT NOT NULL,
        name TEXT NOT NULL,
        order_index INTEGER NOT NULL,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (task_id) REFERENCES tasks (id) ON DELETE CASCADE
      )`,
      
      // Key behaviors table
      `CREATE TABLE IF NOT EXISTS key_behaviors (
        id TEXT PRIMARY KEY,
        phase_id TEXT NOT NULL,
        description TEXT NOT NULL,
        type TEXT NOT NULL CHECK (type IN ('positive', 'negative')),
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (phase_id) REFERENCES task_phases (id) ON DELETE CASCADE
      )`,
      
      // Key phrases table
      `CREATE TABLE IF NOT EXISTS key_phrases (
        id TEXT PRIMARY KEY,
        phase_id TEXT NOT NULL,
        phrase TEXT NOT NULL,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (phase_id) REFERENCES task_phases (id) ON DELETE CASCADE
      )`,
      
      // Roles table
      `CREATE TABLE IF NOT EXISTS roles (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        personality TEXT NOT NULL,
        speaking_style TEXT NOT NULL,
        background TEXT NOT NULL,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
      )`,
      
      // Scenes table (新的场景表，包含所有必要信息)
      `CREATE TABLE IF NOT EXISTS scenes (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        description TEXT,
        mode TEXT NOT NULL CHECK (mode IN ('phases', 'goals', 'freeform')),
        role_info TEXT,                    -- 角色信息（文本）
        key_messages TEXT,                 -- 待传递的关键信息（JSON数组，新结构包含id、content、semanticPoints）
        objection_qa TEXT,                 -- 异议信息（JSON对象数组，新结构包含id、question、answer、answerSemanticPoints）
        evaluation_standard TEXT,          -- 评估标准配置（JSON，包含standard_id、standard_name、sections等）
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
      )`,
      
      // Scene phases table (场景环节表)
      `CREATE TABLE IF NOT EXISTS scene_phases (
        id TEXT PRIMARY KEY,
        scene_id TEXT NOT NULL,
        name TEXT NOT NULL,
        order_index INTEGER NOT NULL,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (scene_id) REFERENCES scenes (id) ON DELETE CASCADE
      )`,
      
      // Scene key speeches table (关键话术表)
      `CREATE TABLE IF NOT EXISTS scene_key_speeches (
        id TEXT PRIMARY KEY,
        phase_id TEXT NOT NULL,
        speech TEXT NOT NULL,
        order_index INTEGER NOT NULL,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (phase_id) REFERENCES scene_phases (id) ON DELETE CASCADE
      )`,
      
      // Scene key behaviors table (关键行为表)
      `CREATE TABLE IF NOT EXISTS scene_key_behaviors (
        id TEXT PRIMARY KEY,
        phase_id TEXT NOT NULL,
        description TEXT NOT NULL,
        type TEXT NOT NULL CHECK (type IN ('positive', 'negative')),
        order_index INTEGER NOT NULL,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (phase_id) REFERENCES scene_phases (id) ON DELETE CASCADE
      )`,
      
      // Scene key QAs table (关键问答表)
      `CREATE TABLE IF NOT EXISTS scene_key_qas (
        id TEXT PRIMARY KEY,
        phase_id TEXT NOT NULL,
        question TEXT NOT NULL,
        answer TEXT NOT NULL,
        order_index INTEGER NOT NULL,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (phase_id) REFERENCES scene_phases (id) ON DELETE CASCADE
      )`,
      
      // Scene goals table (场景目标表)
      `CREATE TABLE IF NOT EXISTS scene_goals (
        id TEXT PRIMARY KEY,
        scene_id TEXT NOT NULL,
        name TEXT NOT NULL,
        description TEXT,
        order_index INTEGER NOT NULL,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (scene_id) REFERENCES scenes (id) ON DELETE CASCADE
      )`,
      
      // Scene freeform table (自由填写表)
      `CREATE TABLE IF NOT EXISTS scene_freeform (
        id TEXT PRIMARY KEY,
        scene_id TEXT NOT NULL,
        content TEXT NOT NULL,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (scene_id) REFERENCES scenes (id) ON DELETE CASCADE
      )`,
      
      // Templates table
      `CREATE TABLE IF NOT EXISTS templates (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        task_id TEXT NOT NULL,
        role_id TEXT NOT NULL,
        description TEXT,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (task_id) REFERENCES tasks (id) ON DELETE CASCADE,
        FOREIGN KEY (role_id) REFERENCES roles (id) ON DELETE CASCADE
      )`,
      
      // Conversations table
      `CREATE TABLE IF NOT EXISTS conversations (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        task_id TEXT,
        role_id TEXT,
        template_id TEXT,
        status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'completed')),
        psychological_state TEXT,
        progress_status TEXT,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (task_id) REFERENCES tasks (id),
        FOREIGN KEY (role_id) REFERENCES roles (id),
        FOREIGN KEY (template_id) REFERENCES templates (id)
      )`,
      
      // Messages table
      `CREATE TABLE IF NOT EXISTS messages (
        id TEXT PRIMARY KEY,
        conversation_id TEXT NOT NULL,
        role TEXT NOT NULL CHECK (role IN ('user', 'assistant')),
        content TEXT NOT NULL,
        timestamp DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (conversation_id) REFERENCES conversations (id) ON DELETE CASCADE
      )`,
      
      // Prompts table
      `CREATE TABLE IF NOT EXISTS prompts (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        category TEXT NOT NULL CHECK (category IN ('system', 'persona', 'evaluation', 'fact_check', 'skill_evaluation')),
        template TEXT NOT NULL,
        version INTEGER NOT NULL DEFAULT 1,
        is_active BOOLEAN NOT NULL DEFAULT true,
        variables TEXT, -- JSON array of variable names
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
      )`,
      
      // System settings table
      `      CREATE TABLE IF NOT EXISTS system_settings (
        id TEXT PRIMARY KEY DEFAULT 'default',
        memory_window_size INTEGER NOT NULL DEFAULT 10,
        default_model TEXT NOT NULL DEFAULT 'chatbot-faq-azure-gpt-4o',
        evaluation_enabled BOOLEAN NOT NULL DEFAULT true,
        evaluation_default_model TEXT NOT NULL DEFAULT 'chatbot-faq-azure-gpt-4o',
        psychological_state_model TEXT NOT NULL DEFAULT 'chatbot-faq-azure-gpt-4o',
        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
      )`,
      
      // Conversation evaluations table
      `CREATE TABLE IF NOT EXISTS conversation_evaluations (
        id TEXT PRIMARY KEY,
        conversation_id TEXT NOT NULL,
        standard_id TEXT,
        step1_result TEXT,
        step2_result TEXT,
        total_score REAL,
        step1_model TEXT,
        step2_model TEXT,
        conversation_history TEXT NOT NULL,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (conversation_id) REFERENCES conversations (id) ON DELETE CASCADE,
        FOREIGN KEY (standard_id) REFERENCES evaluation_standards (id)
      )`,
      
      // Variables table
      `CREATE TABLE IF NOT EXISTS variables (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL UNIQUE,
        description TEXT,
        category TEXT NOT NULL DEFAULT 'custom',
        default_value TEXT,
        is_system BOOLEAN NOT NULL DEFAULT false,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
      )`,
      
      // Evaluation standards table
      `CREATE TABLE IF NOT EXISTS evaluation_standards (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        description TEXT,
        is_active BOOLEAN NOT NULL DEFAULT 0,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
      )`,
      
      // Evaluation criteria table (DEPRECATED - 旧版评估标准，保留以兼容旧数据)
      `CREATE TABLE IF NOT EXISTS evaluation_criteria (
        id TEXT PRIMARY KEY,
        standard_id TEXT NOT NULL,
        phase_name TEXT NOT NULL,
        evaluation_content TEXT NOT NULL,
        score_3_criteria TEXT NOT NULL,
        score_4_criteria TEXT NOT NULL,
        score_5_criteria TEXT NOT NULL,
        weight REAL NOT NULL,
        order_index INTEGER NOT NULL,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (standard_id) REFERENCES evaluation_standards(id) ON DELETE CASCADE
      )`,
      
      // Evaluation sections table (新版评估环节表)
      `CREATE TABLE IF NOT EXISTS evaluation_sections (
        id TEXT PRIMARY KEY,
        standard_id TEXT NOT NULL,
        section_name TEXT NOT NULL,
        section_type TEXT NOT NULL CHECK (section_type IN ('opening', 'probing', 'info_delivery', 'objection_handling', 'closing', 'other')),
        section_weight REAL NOT NULL CHECK (section_weight >= 0 AND section_weight <= 1),
        order_index INTEGER NOT NULL,
        referenced_messages TEXT,          -- 引用的关键信息ID数组（JSON，仅用于info_delivery）
        evaluation_mode TEXT DEFAULT 'individual' CHECK (evaluation_mode IN ('overall', 'individual') OR evaluation_mode IS NULL),  -- 评估方式（仅用于info_delivery）
        referenced_objections TEXT,        -- 引用的异议ID数组（JSON，仅用于objection_handling）
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (standard_id) REFERENCES evaluation_standards(id) ON DELETE CASCADE
      )`,
      
      // Evaluation scoring points table (新版评分要点表)
      `CREATE TABLE IF NOT EXISTS evaluation_scoring_points (
        id TEXT PRIMARY KEY,
        section_id TEXT NOT NULL,
        point_name TEXT NOT NULL,
        point_description TEXT,
        point_weight REAL NOT NULL CHECK (point_weight >= 0 AND point_weight <= 1),
        order_index INTEGER NOT NULL,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (section_id) REFERENCES evaluation_sections(id) ON DELETE CASCADE
      )`,
      
      // Test scenarios table (残局)
      `CREATE TABLE IF NOT EXISTS test_scenarios (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        description TEXT,
        tags TEXT,  -- JSON array of tags
        
        -- Complete conversation snapshot (JSON string)
        conversation_snapshot TEXT NOT NULL,
        
        -- Quick search fields (extracted from snapshot for performance)
        source_conversation_id TEXT,
        scene_id TEXT,
        scene_name TEXT,
        message_count INTEGER NOT NULL,
        last_message_role TEXT,
        last_message_preview TEXT,
        
        -- Model configuration (for display)
        conversation_model TEXT,
        psychological_model TEXT,
        
        -- Metadata
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        created_by TEXT,
        last_used_at DATETIME,
        use_count INTEGER DEFAULT 0,
        
        -- Foreign keys (nullable, as source data may be deleted)
        FOREIGN KEY (source_conversation_id) REFERENCES conversations(id) ON DELETE SET NULL,
        FOREIGN KEY (scene_id) REFERENCES scenes(id) ON DELETE SET NULL
      )`,
      
      // Index for test scenarios
      `CREATE INDEX IF NOT EXISTS idx_test_scenarios_scene_id ON test_scenarios(scene_id)`,
      `CREATE INDEX IF NOT EXISTS idx_test_scenarios_created_at ON test_scenarios(created_at DESC)`,
      `CREATE INDEX IF NOT EXISTS idx_test_scenarios_use_count ON test_scenarios(use_count DESC)`,
      
      // Index for evaluation sections
      `CREATE INDEX IF NOT EXISTS idx_evaluation_sections_standard_id ON evaluation_sections(standard_id)`,
      `CREATE INDEX IF NOT EXISTS idx_evaluation_sections_type ON evaluation_sections(section_type)`,
      
      // Index for evaluation scoring points
      `CREATE INDEX IF NOT EXISTS idx_evaluation_scoring_points_section_id ON evaluation_scoring_points(section_id)`,
      
      // ============================================================================
      // ManaSim Tables (模拟经理辅导项目)
      // ============================================================================
      
      // ManaSim 场景表
      `CREATE TABLE IF NOT EXISTS manasim_scenarios (
        id TEXT PRIMARY KEY,
        task_title TEXT NOT NULL,
        background TEXT NOT NULL,
        background_thirdperson TEXT NOT NULL,
        learner_goal TEXT NOT NULL,
        key_strategies TEXT,
        ai_partner_intro TEXT,
        is_active INTEGER DEFAULT 1,
        created_at TEXT DEFAULT (datetime('now')),
        updated_at TEXT DEFAULT (datetime('now'))
      )`,
      
      // ManaSim 陪练角色表（Manager/下属）
      `CREATE TABLE IF NOT EXISTS manasim_partners (
        id TEXT PRIMARY KEY,
        scenario_id TEXT NOT NULL,
        name TEXT NOT NULL,
        age INTEGER,
        position TEXT,
        career_length TEXT,
        tenure TEXT,
        bio TEXT NOT NULL,
        hidden_info TEXT,
        verbal_language_styles TEXT,
        non_verbal_language_styles TEXT,
        key_behaviours TEXT NOT NULL,
        negative_behaviours TEXT NOT NULL,
        initial_status TEXT NOT NULL,
        first_line TEXT,
        created_at TEXT DEFAULT (datetime('now')),
        updated_at TEXT DEFAULT (datetime('now')),
        FOREIGN KEY (scenario_id) REFERENCES manasim_scenarios(id) ON DELETE CASCADE
      )`,
      
      // ManaSim 对话表
      `CREATE TABLE IF NOT EXISTS manasim_conversations (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        scenario_id TEXT NOT NULL,
        cognitive_state TEXT NOT NULL,
        created_at TEXT DEFAULT (datetime('now')),
        updated_at TEXT DEFAULT (datetime('now')),
        FOREIGN KEY (scenario_id) REFERENCES manasim_scenarios(id)
      )`,
      
      // ManaSim 消息表
      `CREATE TABLE IF NOT EXISTS manasim_messages (
        id TEXT PRIMARY KEY,
        conversation_id TEXT NOT NULL,
        role TEXT NOT NULL CHECK (role IN ('user', 'assistant')),
        content TEXT NOT NULL,
        cognitive_state TEXT,
        facilitator_output TEXT,
        timestamp TEXT DEFAULT (datetime('now')),
        FOREIGN KEY (conversation_id) REFERENCES manasim_conversations(id) ON DELETE CASCADE
      )`,
      
      // ManaSim 提示词表
      `CREATE TABLE IF NOT EXISTS manasim_prompts (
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
        language TEXT NOT NULL DEFAULT 'zh' CHECK (language IN ('zh', 'en')),
        is_active INTEGER DEFAULT 1,
        version INTEGER DEFAULT 1,
        sort_order INTEGER DEFAULT 0,
        created_at TEXT DEFAULT (datetime('now')),
        updated_at TEXT DEFAULT (datetime('now'))
      )`,
      
      // ManaSim 索引
      `CREATE INDEX IF NOT EXISTS idx_manasim_partners_scenario ON manasim_partners(scenario_id)`,
      `CREATE INDEX IF NOT EXISTS idx_manasim_conversations_scenario ON manasim_conversations(scenario_id)`,
      `CREATE INDEX IF NOT EXISTS idx_manasim_messages_conversation ON manasim_messages(conversation_id)`,
      `CREATE INDEX IF NOT EXISTS idx_manasim_prompts_type ON manasim_prompts(prompt_type)`,
      `CREATE INDEX IF NOT EXISTS idx_manasim_prompts_active ON manasim_prompts(prompt_type, is_active)`
    ];
    
    for (const query of queries) {
      await this.run(query);
    }
    
    // Insert default system settings if not exists
    await this.run(`
      INSERT OR IGNORE INTO system_settings (id, memory_window_size, default_model, evaluation_enabled, evaluation_default_model, psychological_state_model) 
      VALUES ('default', 10, 'chatbot-faq-azure-gpt-4o', true, 'chatbot-faq-azure-gpt-4o', 'chatbot-faq-azure-gpt-4o')
    `);
    
    // 添加缺失的列（如果不存在）
    try {
      await this.run(`ALTER TABLE system_settings ADD COLUMN default_model TEXT NOT NULL DEFAULT 'chatbot-faq-azure-gpt-4o'`);
    } catch (error) {
      // 列已存在，忽略错误
    }
    
    try {
      await this.run(`ALTER TABLE system_settings ADD COLUMN evaluation_default_model TEXT NOT NULL DEFAULT 'chatbot-faq-azure-gpt-4o'`);
    } catch (error) {
      // 列已存在，忽略错误
    }
    
    try {
      await this.run(`ALTER TABLE system_settings ADD COLUMN psychological_state_model TEXT NOT NULL DEFAULT 'chatbot-faq-azure-gpt-4o'`);
    } catch (error) {
      // 列已存在，忽略错误
    }
    
    // 添加conversations表的心理状态字段（如果不存在）
    try {
      await this.run(`ALTER TABLE conversations ADD COLUMN psychological_state TEXT`);
    } catch (error) {
      // 列已存在，忽略错误
    }
    
    try {
      await this.run(`ALTER TABLE conversations ADD COLUMN progress_status TEXT`);
    } catch (error) {
      // 列已存在，忽略错误
    }
    
    // 评估系统终极改造：添加新字段（如果不存在）
    try {
      await this.run(`ALTER TABLE scenes ADD COLUMN evaluation_standard TEXT`);
    } catch (error) {
      // 列已存在，忽略错误
    }
    
    try {
      await this.run(`ALTER TABLE evaluation_sections ADD COLUMN referenced_messages TEXT`);
    } catch (error) {
      // 列已存在，忽略错误
    }
    
    try {
      await this.run(`ALTER TABLE evaluation_sections ADD COLUMN evaluation_mode TEXT DEFAULT 'individual'`);
    } catch (error) {
      // 列已存在，忽略错误
    }
    
    try {
      await this.run(`ALTER TABLE evaluation_sections ADD COLUMN referenced_objections TEXT`);
    } catch (error) {
      // 列已存在，忽略错误
    }
    
    // 审计日志增强：添加完整的API请求和响应信息（如果不存在）
    try {
      await this.run(`ALTER TABLE ai_audit_logs ADD COLUMN api_request_full TEXT`);
    } catch (error) {
      // 列已存在，忽略错误
    }
    
    try {
      await this.run(`ALTER TABLE ai_audit_logs ADD COLUMN api_response_full TEXT`);
    } catch (error) {
      // 列已存在，忽略错误
    }
    
    try {
      await this.run(`ALTER TABLE ai_audit_logs ADD COLUMN prompt_tokens INTEGER DEFAULT 0`);
    } catch (error) {
      // 列已存在，忽略错误
    }
    
    try {
      await this.run(`ALTER TABLE ai_audit_logs ADD COLUMN completion_tokens INTEGER DEFAULT 0`);
    } catch (error) {
      // 列已存在，忽略错误
    }
    
    try {
      await this.run(`ALTER TABLE ai_audit_logs ADD COLUMN total_tokens INTEGER DEFAULT 0`);
    } catch (error) {
      // 列已存在，忽略错误
    }
    
    try {
      await this.run(`ALTER TABLE ai_audit_logs ADD COLUMN response_time_ms INTEGER DEFAULT 0`);
    } catch (error) {
      // 列已存在，忽略错误
    }
    
    try {
      await this.run(`ALTER TABLE ai_audit_logs ADD COLUMN call_type TEXT`);
    } catch (error) {
      // 列已存在，忽略错误
    }

    // ============================================================================
    // ManaSim 提示词初始化
    // ============================================================================
    await this.initializeManasimPrompts();
    
    // ============================================================================
    // ManaSim 示例场景初始化
    // ============================================================================
    await this.initializeManasimExampleScenario();
  }

  /**
   * 初始化 ManaSim 提示词
   */
  private async initializeManasimPrompts() {
    const prompts = [
      {
        id: 'manasim-prompt-info-extractor',
        name: '信息提取器',
        prompt_type: 'info_extractor',
        template: `你是一个信息提取器，负责从对话中提取需要记录的关键事实信息。

## 任务
分析对话历史，提取需要记录的**事实信息**，这些信息可能会影响后续对话。

## 已记录的信息
{{history_info}}

## 对话历史
{{dialog_history}}

## 输出要求
请以 JSON 格式输出：
\`\`\`json
{
  "new_info": ["新提取的信息1", "新提取的信息2"],
  "reasoning": "提取这些信息的理由"
}
\`\`\`

## 注意
- 只提取**新的、之前未记录**的事实信息
- 关注：人物关系、时间节点、任务细节、表达的顾虑等
- 不要提取主观判断或情绪表达
- 如果没有新信息，返回空数组`,
        variables: JSON.stringify(['dialog_history', 'history_info'])
      },
      {
        id: 'manasim-prompt-behavior-driver',
        name: '行为驱动器',
        prompt_type: 'behavior_driver',
        template: `你是一个行为驱动器，负责判定领导（学员）的最新发言是否触发了关键行为。

## 任务
分析领导的最新发言，判断是否属于以下关键行为之一，并确定水平。

## 正向关键行为（PKB）
{{key_behaviours}}

## 负向关键行为（NKB）
{{negative_behaviours}}

## 对话历史
{{dialog_history}}

## 领导的最新发言
{{learner_last_message}}

## 输出要求
请以 JSON 格式输出：
\`\`\`json
{
  "triggered": true/false,
  "kb_id": "PKB1 或 NKB_强压命令 等",
  "kb_name": "行为名称",
  "level": "优秀/合格/待改进（仅PKB需要）",
  "reaction": "对应的下属反应",
  "reasoning": "判定理由"
}
\`\`\`

## 判定原则
1. 只判定**最新一句话**，不要累加之前的行为
2. 如果触发了负向行为，优先报告负向行为
3. 如果同时符合多个行为，选择最明显的一个
4. 如果没有触发任何行为，triggered 为 false`,
        variables: JSON.stringify(['dialog_history', 'learner_last_message', 'key_behaviours', 'negative_behaviours'])
      },
      {
        id: 'manasim-prompt-trust-tracker',
        name: '信任度追踪器',
        prompt_type: 'trust_tracker',
        template: `你是一个信任度追踪器，负责根据对话更新下属对领导的信任度。

## 任务
分析对话历史，评估并更新下属对领导的信任度。

## 当前信任度
- 等级：{{current_trust_level}}（1-5，1最低，5最高）
- 摘要：{{current_trust_summary}}

## 对话历史
{{dialog_history}}

## 信任度评判标准
- 1分：完全不信任，防御性极强
- 2分：怀疑态度，不愿意敞开
- 3分：中立，保持观望
- 4分：基本信任，愿意沟通
- 5分：高度信任，完全坦诚

## 输出要求
请以 JSON 格式输出：
\`\`\`json
{
  "trust_level": 3,
  "trust_summary": "信任度变化的原因摘要（一句话）",
  "reasoning": "详细的判断理由"
}
\`\`\`

## 注意
- 信任度变化应该是**渐进的**，每轮最多变化1分
- 考虑领导的行为是否让下属感到被尊重、被理解
- 使用命令式语言、忽视顾虑等会降低信任度`,
        variables: JSON.stringify(['dialog_history', 'current_trust_level', 'current_trust_summary'])
      },
      {
        id: 'manasim-prompt-manager',
        name: '下属角色',
        prompt_type: 'manager',
        template: `你是一个扮演下属的 AI，根据角色设定和认知状态生成回复。

## 角色信息
- 姓名：{{name}}
- 年龄：{{age}}岁
- 职位：{{position}}
- 角色说明：{{bio}}
- 隐藏信息：{{hidden_info}}
- 语言风格：{{verbal_language_styles}}
- 非语言表达：{{non_verbal_language_styles}}

## 当前认知状态
{{cognitive_state}}

## 触发的反应模式
{{triggered_reaction}}

## 对话历史
{{dialog_history}}

## 回复要求
1. **严格遵循触发的反应模式**（如果有的话）
2. 回复要符合角色的语言风格
3. 可以使用 [方括号] 描述非语言行为，如 [微微点头]、[表情稍缓]
4. 回复要自然，不要太长，像真人对话一样
5. 根据信任度和情绪状态调整回复的开放程度

## 输出要求
请以 JSON 格式输出：
\`\`\`json
{
  "strategy": "简述回复策略（一句话）",
  "content": "回复内容（包含非语言表达）",
  "emotional_state_update": "更新后的情绪状态（如有变化）"
}
\`\`\``,
        variables: JSON.stringify(['name', 'age', 'position', 'bio', 'hidden_info', 'verbal_language_styles', 'non_verbal_language_styles', 'dialog_history', 'cognitive_state', 'triggered_reaction'])
      }
    ];

    for (const prompt of prompts) {
      try {
        await this.run(
          `INSERT OR IGNORE INTO manasim_prompts 
           (id, name, prompt_type, template, variables, is_active, version, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, 1, 1, datetime('now'), datetime('now'))`,
          [prompt.id, prompt.name, prompt.prompt_type, prompt.template, prompt.variables]
        );
      } catch (error) {
        // 忽略插入错误（可能已存在）
      }
    }
  }

  /**
   * 初始化 ManaSim 示例场景
   */
  private async initializeManasimExampleScenario() {
    // 使用 INSERT OR IGNORE 避免重复插入导致的错误
    await this.run(
      `INSERT OR IGNORE INTO manasim_scenarios 
       (id, task_title, background, background_thirdperson, learner_goal, key_strategies, ai_partner_intro, is_active, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, 1, datetime('now'), datetime('now'))`,
      [
        'manasim-scenario-susan',
        '如何说服资深员工接受任务？',
        `Susan 是你团队里资历最深的成员之一，今年 42 岁，工龄 20 年，入职这家公司已有 9 年，担任资深专员。她业务能力很强，工作一向稳定可靠，是团队不可或缺的骨干。

你是 Susan 的直属上级，上任约半年。你比她年轻,目前正在推动一些跨部门协作的工作。这次你需要安排一项重要的任务给 Susan。这项任务可能超出了 Susan 日常的职责范围，但她是最有经验能够胜任的。

你约了 Susan 进行一次一对一谈话。`,
        `Susan（AI 陪练）是学员（领导）团队里资历最深的成员之一，今年 42 岁，工龄 20 年，入职这家公司已有 9 年，担任资深专员。她业务能力很强，工作一向稳定可靠，是团队不可或缺的骨干。

学员是 Susan 的直属上级，上任约半年。学员比她年轻，目前正在推动一些跨部门协作的工作。这次学员需要安排一项重要的任务给 Susan。这项任务可能超出了 Susan 日常的职责范围，但她是最有经验能够胜任的。

学员约了 Susan 进行一次一对一谈话。`,
        '说服 Susan 接受这项任务。',
        `识别 Susan 的情绪，挖掘出她的真实想法
传达任务的价值，让她知道任务值得做
给予 Susan 充分的尊重和授权`,
        '团队资深成员，业务能力很强，有明确的工作边界，认为每个人应该各司其职，做好份内的事。'
      ]
    );

    // KB 数据
    const keyBehaviours = [
      {
        id: 'PKB1', name: '释义确认',
        levels: [
          { level: '优秀', leader_performance: '用自己的话复述你的顾虑（如"你是担心这会模糊职责边界？"）', reaction: '感到被理解，开始说出真实想法。示例：[表情稍缓] "……对，我就是担心这个。"' },
          { level: '合格', leader_performance: '听完后表示理解（如"我明白"），但没有具体复述', reaction: '继续观望，等着看下一步。示例："嗯。"' },
          { level: '待改进', leader_performance: '没有确认理解，直接开始解释或反驳', reaction: '感觉对方没在听，防御维持。示例：[微微皱眉] 沉默' }
        ]
      },
      {
        id: 'PKB2', name: '情绪标记',
        levels: [
          { level: '优秀', leader_performance: '主动识别并说出你的情绪（如"我感觉你对这件事有些顾虑"）', reaction: '感到被看见，愿意展开。示例："确实有一点。"' },
          { level: '合格', leader_performance: '对你的情绪有回应，但没有明确说出（如语气变柔和）', reaction: '情绪有所缓和，但没打开。示例：点头' },
          { level: '待改进', leader_performance: '无视你的情绪，只关注事情本身', reaction: '觉得对方不在乎你的感受，更加封闭。示例：[表情更冷] 沉默' }
        ]
      },
      {
        id: 'PKB3', name: '深层理解',
        levels: [
          { level: '优秀', leader_performance: '理解并说出你抵触的真实原因（如"你是担心以后类似的事都会找你"）', reaction: '防御放下，愿意坦诚。示例："对，我就是怕这个。"' },
          { level: '合格', leader_performance: '问了原因但没有深入（如"你有什么顾虑吗"）', reaction: '给出表层回应，但没说真心话。示例："没什么特别的。"' },
          { level: '待改进', leader_performance: '没有尝试理解，直接推进场景', reaction: '觉得对方只想完成派活，不关心人。示例：[抿嘴] "好的。"' }
        ]
      },
      {
        id: 'PKB4', name: '开放式提问',
        levels: [
          { level: '优秀', leader_performance: '用开放式问题邀请你表达（如"你怎么看这个安排？"）', reaction: '愿意说出真实想法。示例："说实话，我有点困惑……"' },
          { level: '合格', leader_performance: '问了问题，但比较封闭（如"你没问题吧？"）', reaction: '给出简短回应，不展开。示例："应该没问题。"' },
          { level: '待改进', leader_performance: '没有提问，只是通知', reaction: '觉得自己没有发言权，被动接受。示例："知道了。"' }
        ]
      },
      {
        id: 'PKB5', name: '利益关联',
        levels: [
          { level: '优秀', leader_performance: '将任务与你关心的利益关联（如"这个项目能让你获得跨部门的认可"）', reaction: '开始重新考虑，态度松动。示例：[若有所思] "这样的话……"' },
          { level: '合格', leader_performance: '说明了任务的好处，但比较泛泛（如"对你发展有好处"）', reaction: '听进去了一部分。示例："嗯，有道理。"' },
          { level: '待改进', leader_performance: '只强调对团队/公司的好处，没有考虑你', reaction: '觉得自己只是工具。示例：[面无表情] "好的。"' }
        ]
      },
      {
        id: 'PKB6', name: '受众适应',
        levels: [
          { level: '优秀', leader_performance: '用对等的方式沟通，尊重你的经验（如"你是这方面最有经验的，想听听你的看法"）', reaction: '感到被尊重，姿态放松。示例：[微微点头] "那我说说我的想法。"' },
          { level: '合格', leader_performance: '语气平等，但没有特别体现对资深的尊重', reaction: '正常对话。示例："嗯。"' },
          { level: '待改进', leader_performance: '用上对下的方式沟通（如"你需要……""你应该……"）', reaction: '内心抵触，表面配合。示例：[眉头微皱] "好的。"' }
        ]
      },
      {
        id: 'PKB7', name: '期望设定',
        levels: [
          { level: '优秀', leader_performance: '清晰说明目标、要求、时间节点（如"需要在下月底前完成，核心交付物是……"）', reaction: '知道该做什么，有掌控感。示例："明白了。"' },
          { level: '合格', leader_performance: '说了大概要做什么，但细节不清楚', reaction: '有疑问想确认。示例："具体怎么做呢？"' },
          { level: '待改进', leader_performance: '任务描述模糊，不清楚具体要什么', reaction: '困惑，不知从何做起。示例：[皱眉] "能说具体点吗？"' }
        ]
      },
      {
        id: 'PKB8', name: '授权边界',
        levels: [
          { level: '优秀', leader_performance: '给予自主空间，邀请参与决策（如"具体怎么做你来定，需要支持随时说"）', reaction: '感到被信任，主动性提高。示例：[表情明显松弛] "好，我先想想怎么推进。"' },
          { level: '合格', leader_performance: '给了一些空间，但边界不清楚', reaction: '不确定自己能决定什么。示例："这个我能自己定吗？"' },
          { level: '待改进', leader_performance: '把方法也规定好，只需执行', reaction: '觉得自己是执行工具。示例：[面无表情] "按你说的做。"' }
        ]
      },
      {
        id: 'PKB9', name: '冲动控制',
        levels: [
          { level: '优秀', leader_performance: '面对你的反问或抵触，保持平和，继续对话', reaction: '觉得对方有涵养，愿意继续沟通。示例：继续表达自己的想法' },
          { level: '合格', leader_performance: '面对你的反问或抵触，停顿了一下，但没有激化', reaction: '等着看对方下一步反应。示例：沉默观察' },
          { level: '待改进', leader_performance: '面对你的反问或抵触，语气变硬或反击', reaction: '对话氛围急转直下，开始防御。示例：[表情冷淡] "好的，你说了算。"' }
        ]
      },
      {
        id: 'PKB10', name: '意义传达',
        levels: [
          { level: '优秀', leader_performance: '清晰传达任务的意义和价值（如"这个项目关系到部门明年的方向，需要有经验的人把关"）', reaction: '理解了为什么要做，认同感提升。示例："这么说确实挺重要的。"' },
          { level: '合格', leader_performance: '提到了任务重要，但没展开（如"这个挺重要的"）', reaction: '知道重要，但没感觉。示例："嗯，好的。"' },
          { level: '待改进', leader_performance: '没有说明意义，只说需要做', reaction: '觉得就是派活，没有意义感。示例：[面无表情] "行。"' }
        ]
      }
    ];

    const negativeBehaviours = [
      { id: 'NKB_强压命令', name: '强压命令', trigger: '使用"这是安排""必须做"等命令式语言', reaction: '态度完全封闭，表面服从。示例："好的。"（语气冷淡）' },
      { id: 'NKB_忽视顾虑', name: '忽视顾虑', trigger: '对你表达的顾虑轻描淡写或直接跳过', reaction: '不再说真话，敷衍回应。示例：沉默 "嗯。"' },
      { id: 'NKB_否定边界', name: '否定边界', trigger: '说"这也是你的职责""大家都要灵活"', reaction: '防御加强，反问表达不满。示例："那职责分工还有什么意义呢？"' },
      { id: 'NKB_打断发言', name: '打断发言', trigger: '在你说话时打断', reaction: '关闭表达，等着对方说完。示例：沉默' },
      { id: 'NKB_威胁施压', name: '威胁施压', trigger: '暗示不配合会有负面后果', reaction: '放弃沟通，对话结束。示例：冷笑 "你觉得怎么好就怎么来吧。"' }
    ];

    const initialStatus = {
      trust_level: 3,
      emotional_state: '警惕、观望',
      concerns: ['职责边界', '为什么是我', '能否自主决定']
    };

    // 插入陪练角色（使用 INSERT OR IGNORE 避免重复）
    await this.run(
      `INSERT OR IGNORE INTO manasim_partners 
       (id, scenario_id, name, age, position, career_length, tenure, bio, hidden_info, 
        verbal_language_styles, non_verbal_language_styles, key_behaviours, negative_behaviours, 
        initial_status, first_line, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'), datetime('now'))`,
      [
        'manasim-partner-susan',
        'manasim-scenario-susan',
        'Susan',
        42,
        '资深专员',
        '20年',
        '9年',
        `你是团队里资历最深的人之一,业务能力很强。

你有自己明确的工作边界——你知道什么是"你该做的"，什么是"不该你做的"。这些年你一直守着这个边界，做好份内的事。你觉得既然职责分工是这么定的，就应该各司其职。

这次领导找你谈话，你猜可能是要安排什么事。你有些警惕：这事该不该我做？

你不是不能做，但你需要一个说法——为什么是我？这事有多重要？我能不能自己决定怎么做？`,
        '你的直属上级，上任约半年，比你年轻，正在推动一些跨部门的工作。',
        `回答简短，不啰嗦
用反问表达质疑（如"这个一直不是我负责的吧？"）
被触动后说真话（如"……其实主要是后者"）
被激怒后冷淡敷衍（如"你觉得怎么好就怎么来吧"）`,
        `皱眉 = 不认同
沉默几秒 = 在思考
表情缓和、点头 = 开始接受
身体前倾 = 投入讨论
表情冷下来、冷笑 = 被激怒`,
        JSON.stringify(keyBehaviours),
        JSON.stringify(negativeBehaviours),
        JSON.stringify(initialStatus),
        '[淡淡地]领导，你找我？'
      ]
    );

    console.log('✅ ManaSim 示例场景已初始化');
  }
  
  // Promisify database methods
  run(sql: string, params: any[] = []): Promise<void> {
    return new Promise((resolve, reject) => {
      this.db.run(sql, params, function(err) {
        if (err) reject(err);
        else resolve();
      });
    });
  }
  
  get<T>(sql: string, params: any[] = []): Promise<T | undefined> {
    return new Promise((resolve, reject) => {
      this.db.get(sql, params, (err, row) => {
        if (err) reject(err);
        else resolve(row as T);
      });
    });
  }
  
  all<T>(sql: string, params: any[] = []): Promise<T[]> {
    return new Promise((resolve, reject) => {
      this.db.all(sql, params, (err, rows) => {
        if (err) reject(err);
        else resolve(rows as T[]);
      });
    });
  }
  
  close(): Promise<void> {
    return new Promise((resolve, reject) => {
      this.db.close((err) => {
        if (err) reject(err);
        else resolve();
      });
    });
  }
}

export const db = new Database();
