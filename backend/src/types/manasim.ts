/**
 * ManaSim 类型定义
 * 
 * 模拟经理辅导项目的类型定义
 * 学员扮演初级经理，AI 扮演被辅导的下属
 */

// ============================================================================
// 关键行为 (KB) 类型
// ============================================================================

/**
 * 正向关键行为的水平
 */
export type KBLevel = '优秀' | '合格' | '待改进';

/**
 * 正向关键行为 (PKB)
 * 每个行为有三个水平，每个水平有对应的领导表现和下属反应
 */
export interface PositiveKeyBehavior {
  id: string;           // 如 "PKB1"
  name: string;         // 如 "释义确认"
  levels: {
    level: KBLevel;
    leader_performance: string;  // 领导表现
    reaction: string;            // 下属反应
  }[];
}

/**
 * 负向关键行为 (NKB)
 * 触发条件和对应的反应
 */
export interface NegativeKeyBehavior {
  id: string;           // 如 "NKB_强压命令"
  name: string;         // 如 "强压命令"
  trigger: string;      // 触发条件
  reaction: string;     // 下属反应
}

// ============================================================================
// 场景和角色类型
// ============================================================================

/**
 * ManaSim 场景
 */
export interface ManasimScenario {
  id: string;
  task_title: string;              // 场景标题
  background: string;              // 背景（展示给学员）
  background_thirdperson: string;  // 背景（输入给 Facilitator）
  learner_goal: string;            // 学员目标
  key_strategies: string;          // 关键策略（展示给学员）
  key_points: string;              // 考点（可在提示词中引用）
  ai_partner_intro: string;        // 对话角色介绍
  tmip_definition?: TMIPDefinition; // 场景特有的 TMIP 模型定义（语义式）
  tmi_mode: TMIMode;               // TMI 模式：semantic | numeric
  numeric_tmi_definition?: NumericTMIDefinition; // 数值式 TMI 定义
  capability_id?: string | null;   // @deprecated 关联的能力ID（保留但废弃，使用 linked_sub_capabilities）
  linked_sub_capabilities?: ScenarioSubCapability[];  // 🆕 关联的子能力列表（含权重）
  is_active: boolean;
  created_at: Date;
  updated_at: Date;
}

/**
 * TMIP 模型定义 - 场景特有的心理状态模型
 * 
 * 结构说明：
 * - 顶级 key 是维度名（如 trust, mindset, interest）
 * - 每个维度有 definition 和 levels
 * - posture_patterns 是独立部分，描述行为姿态
 * 
 * 示例：
 * {
 *   "trust": { definition: "...", levels: [...] },
 *   "mindset": { definition: "...", levels: [...] },
 *   "posture_patterns": { patterns: [...] }
 * }
 */
export interface TMIPDefinition {
  // 动态维度：key 是维度名（如 trust, mindset, interest, autonomy 等）
  [key: string]: TMIPDimension | TMIPPosturePatterns | TMIPInitialState;
  // posture_patterns 是必须的
  posture_patterns: TMIPPosturePatterns;
  // 初始状态：每个维度的初始级别
  initial_state: TMIPInitialState;
}

/**
 * TMIP 初始状态
 * key 是维度名，value 是该维度的初始级别 label
 */
export interface TMIPInitialState {
  trust: string;      // 如 "guarded"
  mindset: string;    // 如 "burden"
  interest: string;   // 如 "loss"
  [key: string]: string;  // 支持扩展其他维度
}

/**
 * 心理维度定义
 */
export interface TMIPDimension {
  definition: string;              // 维度的核心定义（一句话）
  levels: TMIPLevel[];             // 级别列表（从低到高）
}

/**
 * 维度级别
 */
export interface TMIPLevel {
  label: string;                   // 英文标签（如 guarded, professional, safe）
  description: string;             // 中文描述（处于这个状态时的心理）
  typical_triggers: string[];      // 触发因素（什么行为会导致进入这个状态）
}

/**
 * 姿态模式集合
 */
export interface TMIPPosturePatterns {
  patterns: TMIPPosture[];
}

/**
 * 单个姿态模式
 */
export interface TMIPPosture {
  name: string;                    // 英文名称（如 polite_wall）
  tmi_context: string;             // TMI 上下文（什么状态组合导致这个姿态）
  behavior_guide: string;          // 行为指南（处于这个姿态时的行为表现）
}

/**
 * ManaSim 陪练角色（Manager/下属）
 */
export interface ManasimPartner {
  id: string;
  scenario_id: string;
  name: string;                        // 姓名
  age: number;                         // 年龄
  position: string;                    // 职位
  career_length: string;               // 工龄
  tenure: string;                      // 司龄
  bio: string;                         // 角色系统说明
  hidden_info: string;                 // 隐藏信息（玩家不可见）
  verbal_language_styles: string;      // 语言表达风格
  non_verbal_language_styles: string;  // 非语言风格
  key_behaviours: PositiveKeyBehavior[];     // 正向关键行为
  negative_behaviours: NegativeKeyBehavior[]; // 负向关键行为
  initial_status: ManasimInitialStatus;       // 初始状态
  first_line: string;                  // 第一句话
  created_at: Date;
  updated_at: Date;
}

/**
 * 陪练角色初始状态
 */
export interface ManasimInitialStatus {
  trust_level: number;      // 初始信任度 1-5
  emotional_state: string;  // 初始情绪状态
  concerns: string[];       // 初始顾虑
}

// ============================================================================
// 认知状态类型
// ============================================================================

/**
 * 触发的行为反应
 */
export interface TriggeredBehavior {
  kb_id: string;              // 如 "PKB1" 或 "NKB_强压命令"
  kb_name: string;            // 行为名称
  level?: KBLevel | undefined; // 仅 PKB 有
  reaction: string;           // 对应的反应模式
}

/**
 * ManaSim 认知状态
 * 由三个 Facilitator 维护
 */
export interface ManasimCognitiveState {
  // 信任度（由 trust_tracker 维护）
  trust: {
    level: number;        // 1-5
    summary: string;      // 信任度变化的原因摘要
  };
  
  // 累积的关键信息（由 info_extractor 维护）
  history_info: string[];
  
  // 当前触发的行为反应（由 behavior_driver 填充，每轮对话后清空）
  triggered_behavior: TriggeredBehavior | null;
  
  // 下属当前的情绪/状态
  emotional_state: string;
}

// ============================================================================
// 对话和消息类型
// ============================================================================

/**
 * ManaSim 对话
 */
export interface ManasimConversation {
  id: string;
  name: string;
  scenario_id: string;
  cognitive_state: ManasimCognitiveState;
  is_simulator_mode?: boolean;  // 是否为 Simulator 模式
  simulator_id?: string | null; // 使用的 Simulator ID
  is_eval?: boolean;            // 是否为 Eval 产生的对话
  created_at: Date;
  updated_at: Date;
}

/**
 * ManaSim 消息
 */
export interface ManasimMessage {
  id: string;
  conversation_id: string;
  role: 'user' | 'assistant' | 'simulator';  // 添加 simulator 角色
  content: string;
  cognitive_state?: ManasimCognitiveState | undefined;  // 该轮认知状态快照
  facilitator_output?: ManasimFacilitatorOutput | undefined;  // Facilitator 输出
  timestamp: Date;
  // 🔥 元数据，用于存储策略等额外信息
  metadata?: {
    strategy?: string;      // Simulator 的策略内容
    hasStrategy?: boolean;  // 是否包含策略
  } | undefined;
}

// ============================================================================
// Facilitator 输入输出类型
// ============================================================================

/**
 * 信息提取器输出
 */
export interface InfoExtractorOutput {
  new_info: string[];
  reasoning: string;
}

/**
 * 行为驱动器输出
 */
export interface BehaviorDriverOutput {
  triggered: boolean;
  kb_id?: string;
  kb_name?: string;
  level?: KBLevel;
  reaction?: string;
  reasoning: string;
}

/**
 * 信任度追踪器输出
 */
export interface TrustTrackerOutput {
  trust_level: number;
  trust_summary: string;
  reasoning: string;
}

/**
 * Facilitator 合并输出
 */
export interface ManasimFacilitatorOutput {
  info_extractor: InfoExtractorOutput;
  behavior_driver: BehaviorDriverOutput;
  trust_tracker: TrustTrackerOutput;
  timing: {
    info_extractor_ms: number;
    behavior_driver_ms: number;
    trust_tracker_ms: number;
    total_ms: number;
  };
}

// ============================================================================
// Manager 输入输出类型
// ============================================================================

/**
 * Manager 输入变量
 */
export interface ManagerInputVariables {
  name: string;
  age: number;
  position: string;
  career_length: string;
  tenure: string;
  bio: string;
  hidden_info: string;
  verbal_language_styles: string;
  non_verbal_language_styles: string;
  dialog_history: string;
  cognitive_state: string;  // JSON
  triggered_reaction: string | null;
}

/**
 * Manager 输出
 */
export interface ManagerOutput {
  strategy: string;
  content: string;
  emotional_state_update: string;
}

// ============================================================================
// 提示词类型
// ============================================================================

/**
 * ManaSim 提示词类型
 */
export type ManasimPromptType = 
  | 'info_extractor'      // 信息提取器
  | 'behavior_driver'     // 行为驱动器 (V1)
  | 'trust_tracker'       // 信任度追踪器 (V1)
  | 'manager'             // Manager（下属）(V1)
  // V2 新增
  | 'script_converter'    // 剧本转化器 - 将场景转化为初始 TMI 状态
  | 'tmi_updater'         // TMI 更新器 - 根据对话更新 TMI 状态
  | 'behavior_driver_v2'  // 行为驱动器 V2 - 根据 TMI 推导姿态模式
  | 'manager_v2'          // Manager V2 - 根据 behavior_guide 生成回复
  // V3 合并优化
  | 'tmi_behavior_driver' // TMI 更新 + 行为驱动合并（V3）
  | 'manager_v3'          // Manager V3 - 直接输出回复
  // 数值式 TMI 模式
  | 'tmi_behavior_driver_numeric' // 数值式 TMI 状态更新与行为驱动
  | 'manager_numeric'             // 数值式模式下的下属回复
  // Nudger：检测不合理回复方向
  | 'nudger'                      // Nudger - 检测并提醒下属回复方向偏离
  // 工具类
  | 'scenario_generator'  // 智能场景生成器
  | 'scenario_to_tmip'    // 场景到 TMIP 转化器（语义式）
  | 'scenario_to_numeric_tmi' // 场景到数值式 TMI 转化器
  | 'message_comment'     // 消息点评（逐句点评学员发言）
  // 评估类
  | 'evaluation_outcome'  // 评估-谈话可能结果
  | 'evaluation_analysis' // 评估-能力分析
  // 意图分类
  | 'manager_intent_classifier'   // 经理发言意图分类器（normal/abnormal/ending）
  // 安全检测
  | 'prompt_hacking_detector'     // Prompt Hacking 检测器（1=检测到/0=正常）
  // 评估 V3：独立子能力评估
  | 'sub_capability_evaluator'    // 单个子能力评估器（场景化分析 + 评分）
  | 'encouragement_generator';    // 鼓励语生成器（基于所有子能力评估结果）

/**
 * ManaSim 提示词
 */
export interface ManasimPrompt {
  id: string;
  name: string;
  prompt_type: ManasimPromptType;
  template: string;
  user_message_template?: string | null;  // 🆕 User Message 模板（用于诊断等类型）
  variables: string[];
  language: 'zh' | 'en';
  is_active: boolean;
  version: number;
  sort_order: number;
  created_at: Date;
  updated_at: Date;
}

// ============================================================================
// 数据库行类型（与数据库字段对应）
// ============================================================================

export interface ManasimScenarioRow {
  id: string;
  task_title: string;
  background: string;
  background_thirdperson: string;
  learner_goal: string;
  key_strategies: string;
  key_points: string;
  ai_partner_intro: string;
  tmip_definition: string | null;  // JSON 字符串（语义式）
  tmi_mode: string;                // TMI 模式：semantic | numeric
  numeric_tmi_definition: string | null;  // JSON 字符串（数值式）
  capability_id: string | null;    // 关联的能力ID
  is_active: number;
  created_at: string;
  updated_at: string;
}

export interface ManasimPartnerRow {
  id: string;
  scenario_id: string;
  name: string;
  age: number;
  position: string;
  career_length: string;
  tenure: string;
  bio: string;
  hidden_info: string;
  verbal_language_styles: string;
  non_verbal_language_styles: string;
  key_behaviours: string;      // JSON
  negative_behaviours: string; // JSON
  initial_status: string;      // JSON
  first_line: string;
  created_at: string;
  updated_at: string;
}

export interface ManasimConversationRow {
  id: string;
  name: string;
  scenario_id: string;
  cognitive_state: string;  // JSON
  is_simulator_mode: number;  // 0 或 1
  simulator_id: string | null;
  is_eval: number;            // 0 或 1，是否为 Eval 产生的对话
  created_at: string;
  updated_at: string;
}

export interface ManasimMessageRow {
  id: string;
  conversation_id: string;
  role: string;
  content: string;
  cognitive_state: string | null;     // JSON
  facilitator_output: string | null;  // JSON
  metadata: string | null;            // 🔥 JSON，存储策略等额外信息
  timestamp: string;
}

export interface ManasimPromptRow {
  id: string;
  name: string;
  prompt_type: string;
  template: string;
  user_message_template?: string | null;  // 🆕 User Message 模板
  variables: string;  // JSON
  language: string;   // 'zh' | 'en'
  is_active: number;
  version: number;
  sort_order: number;
  created_at: string;
  updated_at: string;
}

// ============================================================================
// API 请求/响应类型
// ============================================================================

export interface CreateManasimConversationRequest {
  scenario_id: string;
  name?: string;
}

export interface SendManasimMessageRequest {
  content: string;
  model?: string;
}

export interface ManasimReplyResult {
  facilitator_output: ManasimFacilitatorOutput;
  manager_output: ManagerOutput;
  final_content: string;
  updated_cognitive_state: ManasimCognitiveState;
  model_used: string;
}

// ============================================================================
// TMI 状态模型类型 (V2)
// ============================================================================

/**
 * Trust 级别 - 对领导意图的判断
 */
export type TrustLevel = 'guarded' | 'professional' | 'safe';

/**
 * Mindset 级别 - 对任务性质的定义
 */
export type MindsetLevel = 'burden' | 'rationalizing' | 'identity_match';

/**
 * Interest 级别 - 投入产出计算
 */
export type InterestLevel = 'loss' | 'negotiable' | 'mastery';

/**
 * Posture Pattern 姿态模式
 */
export type PosturePattern = 'polite_wall' | 'the_trap' | 'the_haggle' | 'active_ownership';

/**
 * TMI 单维度状态
 */
export interface TMIDimension<T extends string> {
  level: T;
  reason: string;  // 当前级别的原因
}

/**
 * TMI 认知状态 (V2)
 * 三维度状态模型
 */
export interface ManasimTMIState {
  // TMI 三维度
  trust: TMIDimension<TrustLevel>;
  mindset: TMIDimension<MindsetLevel>;
  interest: TMIDimension<InterestLevel>;
  
  // 当前姿态模式（由 TMI 推导）
  current_posture: {
    pattern: PosturePattern;
    behavior_guide: string;
  };
  
  // 累积信息（保留原有功能）
  history_info: string[];
}

/**
 * TMI 级别定义（用于提示词变量）
 */
export interface TMILevelDefinition {
  label: string;
  description: string;
  typical_triggers: string[];
}

/**
 * TMI 模型定义（完整配置）
 */
export interface TMIModelDefinition {
  trust: {
    definition: string;
    levels: TMILevelDefinition[];
  };
  mindset: {
    definition: string;
    levels: TMILevelDefinition[];
  };
  interest: {
    definition: string;
    levels: TMILevelDefinition[];
  };
}

/**
 * Posture Pattern 定义
 */
export interface PosturePatternDefinition {
  name: PosturePattern;
  tmi_context: string;
  behavior_guide: string;
}

/**
 * 完整的 TMI 配置（包含模型定义和姿态模式）
 */
export interface TMIConfiguration {
  tmi_model: TMIModelDefinition;
  posture_patterns: PosturePatternDefinition[];
}

// ============================================================================
// TMI Facilitator 输入输出类型 (V2)
// ============================================================================

/**
 * 剧本转化器输出
 */
export interface ScriptConverterOutput {
  initial_tmi: {
    trust: TMIDimension<TrustLevel>;
    mindset: TMIDimension<MindsetLevel>;
    interest: TMIDimension<InterestLevel>;
  };
  reasoning: string;
}

/**
 * TMI 更新器输出
 */
export interface TMIUpdaterOutput {
  tmi_update: {
    trust: TMIDimension<TrustLevel> & { changed: boolean };
    mindset: TMIDimension<MindsetLevel> & { changed: boolean };
    interest: TMIDimension<InterestLevel> & { changed: boolean };
  };
  reasoning: string;
}

/**
 * 行为驱动器 V2 输出
 */
export interface BehaviorDriverV2Output {
  posture: {
    pattern: PosturePattern;
    behavior_guide: string;
  };
  reasoning: string;
}

/**
 * Manager V2 输出
 */
export interface ManagerV2Output {
  strategy: string;
  content: string;
  emotional_state: string;
}

/**
 * Facilitator V2 合并输出
 */
export interface ManasimFacilitatorV2Output {
  info_extractor: InfoExtractorOutput;
  tmi_updater: TMIUpdaterOutput;
  behavior_driver_v2: BehaviorDriverV2Output;
  timing: {
    info_extractor_ms: number;
    tmi_updater_ms: number;
    behavior_driver_v2_ms: number;
    total_ms: number;
  };
}

/**
 * V2 回复结果
 */
export interface ManasimReplyResultV2 {
  facilitator_output: ManasimFacilitatorV2Output;
  manager_output: ManagerV2Output;
  final_content: string;
  updated_tmi_state: ManasimTMIState;
  model_used: string;
}

// ============================================================================
// V3 优化：TMI 更新 + 行为驱动合并
// ============================================================================

/**
 * TMI 更新部分（只包含有变化的维度）
 */
export interface TMIUpdatePartial {
  trust?: { level: TrustLevel; reason: string };
  mindset?: { level: MindsetLevel; reason: string };
  interest?: { level: InterestLevel; reason: string };
}

/**
 * TMI 行为驱动合并输出（V3）
 */
export interface TMIBehaviorDriverOutput {
  tmi_update: TMIUpdatePartial;
  posture: PosturePattern;
  reasoning: string;
}

/**
 * Facilitator V3 合并输出
 * 主流程只有 TMI+行为驱动，信息提取异步返回
 */
export interface ManasimFacilitatorV3Output {
  tmi_behavior_driver: TMIBehaviorDriverOutput;
  // 信息提取器：异步完成后单独推送
  info_extractor_pending: boolean;
  timing: {
    tmi_behavior_driver_ms: number;
    total_ms: number;
  };
}

/**
 * Manager V3 输出（直接回复）
 */
export interface ManagerV3Output {
  content: string;
}

/**
 * V3 回复结果
 */
export interface ManasimReplyResultV3 {
  facilitator_output: ManasimFacilitatorV3Output;
  manager_output: ManagerV3Output;
  final_content: string;
  updated_tmi_state: ManasimTMIState;
  model_used: string;
}

// ============================================================================
// 能力框架类型
// ============================================================================

/**
 * 子能力等级标准
 */
export interface SubCapabilityLevelCriteria {
  level: 1 | 2 | 3 | 4 | 5;
  criteria: string;
}

/**
 * 子能力
 */
export interface ManasimSubCapability {
  id: string;
  capability_id: string | null;  // 🔄 改为可选（新架构下子能力独立，不再依赖能力标签）
  name: string;
  definition: string;
  level_1_criteria: string;  // 等级1标准（最低）
  level_2_criteria: string;
  level_3_criteria: string;
  level_4_criteria: string;
  level_5_criteria: string;  // 等级5标准（最高）
  weight: number;            // 🔄 废弃：子能力自身权重不再使用，权重落实到场景关联层面
  sort_order: number;
  created_at: Date;
  updated_at: Date;
}

// ============================================================================
// 场景-子能力关联类型（新架构）
// ============================================================================

/**
 * 场景-子能力关联
 */
export interface ScenarioSubCapabilityLink {
  id: string;
  scenario_id: string;
  sub_capability_id: string;
  weight: number;       // 权重（1-100），场景的 5 个子能力权重和应 = 100
  sort_order: number;
  created_at: Date;
  updated_at: Date;
}

/**
 * 场景-子能力关联数据库行
 */
export interface ScenarioSubCapabilityLinkRow {
  id: string;
  scenario_id: string;
  sub_capability_id: string;
  weight: number;
  sort_order: number;
  created_at: string;
  updated_at: string;
}

/**
 * 场景关联的子能力（含子能力详情 + 权重）
 */
export interface ScenarioSubCapability extends ManasimSubCapability {
  link_weight: number;  // 该场景下的权重（区分于子能力自身的 weight）
  link_sort_order: number;
}

/**
 * 更新场景子能力关联请求
 */
export interface UpdateScenarioSubCapabilitiesRequest {
  links: {
    sub_capability_id: string;
    weight: number;
  }[];
}

/**
 * 能力
 */
export interface ManasimCapability {
  id: string;
  name: string;
  description: string | null;
  sort_order: number;
  created_at: Date;
  updated_at: Date;
}

/**
 * 能力（含子能力列表）
 */
export interface ManasimCapabilityWithSubs extends ManasimCapability {
  sub_capabilities: ManasimSubCapability[];
}

/**
 * 子能力数据库行
 */
export interface ManasimSubCapabilityRow {
  id: string;
  capability_id: string | null;  // 🔄 改为可选
  name: string;
  definition: string;
  level_1_criteria: string;
  level_2_criteria: string;
  level_3_criteria: string;
  level_4_criteria: string;
  level_5_criteria: string;
  weight: number;
  sort_order: number;
  created_at: string;
  updated_at: string;
}

/**
 * 能力数据库行
 */
export interface ManasimCapabilityRow {
  id: string;
  name: string;
  description: string | null;
  sort_order: number;
  created_at: string;
  updated_at: string;
}

/**
 * 创建能力请求
 */
export interface CreateCapabilityRequest {
  name: string;
  description?: string;
}

/**
 * 更新能力请求
 */
export interface UpdateCapabilityRequest {
  name?: string;
  description?: string;
  sort_order?: number;
}

/**
 * 创建子能力请求
 */
export interface CreateSubCapabilityRequest {
  name: string;
  definition: string;
  level_1_criteria: string;
  level_2_criteria: string;
  level_3_criteria: string;
  level_4_criteria: string;
  level_5_criteria: string;
  weight?: number;  // 可选，默认为 1
}

/**
 * 更新子能力请求
 */
export interface UpdateSubCapabilityRequest {
  name?: string;
  definition?: string;
  level_1_criteria?: string;
  level_2_criteria?: string;
  level_3_criteria?: string;
  level_4_criteria?: string;
  level_5_criteria?: string;
  weight?: number;
  sort_order?: number;
}

// ============================================================================
// 评估报告类型
// ============================================================================

/**
 * 子能力快照（评估时保存）
 */
export interface SubCapabilitySnapshot {
  id: string;
  name: string;
  definition: string;
  level_1_criteria: string;
  level_2_criteria: string;
  level_3_criteria: string;
  level_4_criteria: string;
  level_5_criteria: string;
  weight: number;  // 权重
}

/**
 * 子能力表现总结
 */
export interface SubCapabilitySummary {
  highlights: string[];    // 亮点 0-3个
  improvements: string[];  // 待提升点 0-3个
}

/**
 * 评估报告
 */
export interface ManasimEvaluation {
  id: string;
  conversation_id: string;
  
  // 快照
  capability_id: string;
  capability_name: string;
  sub_capabilities_snapshot: SubCapabilitySnapshot[];
  
  // 评估结果
  possible_outcome: string;                              // 谈话可能结果
  radar_scores: Record<string, number>;                  // {子能力ID: 分数(0-100)}
  sub_capability_summaries: Record<string, SubCapabilitySummary>;  // {子能力ID: 总结}
  encouragement: string;                                 // 鼓励语
  
  created_at: Date;
  updated_at: Date;
}

/**
 * 评估报告数据库行
 */
export interface ManasimEvaluationRow {
  id: string;
  conversation_id: string;
  capability_id: string;
  capability_name: string;
  sub_capabilities_snapshot: string;  // JSON
  possible_outcome: string | null;
  radar_scores: string | null;        // JSON
  sub_capability_summaries: string | null;  // JSON
  encouragement: string | null;
  created_at: string;
  updated_at: string;
}

/**
 * 生成评估请求
 */
export interface GenerateEvaluationRequest {
  conversation_id: string;
}

/**
 * 生成评估响应
 */
export interface GenerateEvaluationResponse {
  success: boolean;
  data?: ManasimEvaluation;
  error?: string;
}

/**
 * 提示词1输出：谈话可能结果
 */
export interface EvaluationOutcomeOutput {
  possible_outcome: string;
}

/**
 * 提示词2输出：能力分析
 */
export interface EvaluationAnalysisOutput {
  scores: Record<string, number>;                        // {子能力ID: 分数}
  summaries: Record<string, SubCapabilitySummary>;       // {子能力ID: 总结}
  encouragement: string;
}

// ============================================================================
// 数值式 TMI 模式类型
// ============================================================================

/**
 * TMI 模式
 * - semantic: 语义标签式（现有）
 * - numeric: 数值式（新增）
 */
export type TMIMode = 'semantic' | 'numeric';

/**
 * 数值式 TMI 单维度定义
 */
export interface NumericTMIDimension {
  definition?: string;          // 该维度在当前场景下的定义（可选，兼容旧数据）
  initial_score: number;        // 初始分值 1-5
  increase_direction: string;   // 加分方向描述
  decrease_direction: string;   // 减分方向描述
  score_5_criteria: string;     // 满分标准
  score_1_criteria: string;     // 1分标准
}

/**
 * 数值式 TMI 定义
 */
export interface NumericTMIDefinition {
  trust: NumericTMIDimension;
  mindset: NumericTMIDimension;
  interest: NumericTMIDimension;
}

/**
 * 数值式 TMI 状态
 */
export interface NumericTMIState {
  trust: number;    // 1-5
  mindset: number;  // 1-5
  interest: number; // 1-5
}

/**
 * 数值式 TMI 更新输出（LLM 返回）
 */
export interface NumericTMIUpdateOutput {
  trust_change: -1 | 0 | 1;
  trust_reason: string;
  mindset_change: -1 | 0 | 1;
  mindset_reason: string;
  interest_change: -1 | 0 | 1;
  interest_reason: string;
}

/**
 * 数值式 TMI 行为驱动输出（解析后）
 * 注意：score 是 LLM 直接输出的目标分数（1-5），不再是变化量
 */
export interface NumericTMIBehaviorDriverOutput {
  tmi_update: {
    trust: { score: number; reason: string };
    mindset: { score: number; reason: string };
    interest: { score: number; reason: string };
  };
  new_tmi_state: NumericTMIState;
  reasoning: string;
}

// ============================================================================
// Nudger 类型（检测 AI 下属回复方向偏离）
// ============================================================================

/**
 * Nudger 输出
 * - has_issue: 是否检测到不合理方向
 * - reminder: 提醒内容（注入到 manager_numeric 提示词的 {{nudger}} 变量）
 * - reasoning: 分析推理过程
 */
export interface NudgerOutput {
  has_issue: boolean;
  reminder: string;
  reasoning: string;
}

// ============================================================================
// Scenario Eval 类型（AI 下属行为评估）
// 注意：这与 ManasimEvaluation 不同，后者是评估学员能力
// ============================================================================

/**
 * Scenario Eval 定义
 */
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

/**
 * Scenario Eval 数据库行
 */
export interface ManasimScenarioEvalRow {
  id: string;
  scenario_id: string;
  name: string;
  description: string | null;
  prompt_template: string;
  sort_order: number;
  is_active: number;
  created_at: string;
  updated_at: string;
}

/**
 * Eval 执行状态
 */
export type EvalResultStatus = 'pending' | 'running' | 'completed' | 'failed';

/**
 * Eval 执行结果
 */
export interface ManasimEvalResult {
  id: string;
  conversation_id: string;
  eval_id: string | null;
  eval_name: string;
  result: string | null;
  status: EvalResultStatus;
  error_message: string | null;
  model_used: string | null;
  prompt_tokens: number;
  completion_tokens: number;
  duration_ms: number;
  created_at: Date;
}

/**
 * Eval 执行结果数据库行
 */
export interface ManasimEvalResultRow {
  id: string;
  conversation_id: string;
  eval_id: string | null;
  eval_name: string;
  result: string | null;
  status: string;
  error_message: string | null;
  model_used: string | null;
  prompt_tokens: number;
  completion_tokens: number;
  duration_ms: number;
  created_at: string;
}

/**
 * 创建 Eval 请求
 */
export interface CreateScenarioEvalRequest {
  name: string;
  description?: string;
  prompt_template: string;
}

/**
 * 更新 Eval 请求
 */
export interface UpdateScenarioEvalRequest {
  name?: string;
  description?: string;
  prompt_template?: string;
  sort_order?: number;
  is_active?: boolean;
}

/**
 * 执行 Eval 请求
 */
export interface RunEvalsRequest {
  eval_ids: string[];
}

/**
 * 单个 Eval 执行状态（用于前端轮询）
 */
export interface EvalExecutionStatus {
  eval_id: string;
  eval_name: string;
  result_id: string;
  status: EvalResultStatus;
  result?: string;
  error_message?: string;
  duration_ms?: number;
}

/**
 * Eval 变量（用于模板渲染）
 */
export interface EvalTemplateVariables {
  dialog_history: string;
  background: string;
  learner_goal: string;
  key_points: string;
  final_tmi_state: string;
  first_line: string;
}

// ============================================================================
// 消息点评（逐句点评学员发言）
// ============================================================================

/**
 * 消息点评数据库行
 */
export interface ManasimMessageCommentRow {
  id: string;
  message_id: string;
  conversation_id: string;
  comment: string;
  model_used: string | null;
  prompt_tokens: number | null;
  completion_tokens: number | null;
  duration_ms: number | null;
  created_at: string;
  updated_at: string;
}

/**
 * 消息点评
 */
export interface ManasimMessageComment {
  id: string;
  message_id: string;
  conversation_id: string;
  comment: string;
  model_used: string | null;
  prompt_tokens: number | null;
  completion_tokens: number | null;
  duration_ms: number | null;
  created_at: Date;
  updated_at: Date;
}
