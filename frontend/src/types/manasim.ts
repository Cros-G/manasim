/**
 * ManaSim 前端类型定义
 */

// ============================================================================
// 关键行为 (KB) 类型
// ============================================================================

export type KBLevel = '优秀' | '合格' | '待改进';

export interface PositiveKeyBehavior {
  id: string;
  name: string;
  levels: {
    level: KBLevel;
    leader_performance: string;
    reaction: string;
  }[];
}

export interface NegativeKeyBehavior {
  id: string;
  name: string;
  trigger: string;
  reaction: string;
}

// ============================================================================
// 场景和角色类型
// ============================================================================

// TMI 模式
export type TMIMode = 'semantic' | 'numeric';

// 数值式 TMI 单维度定义
export interface NumericTMIDimension {
  definition?: string;          // 该维度在当前场景下的定义（可选，兼容旧数据）
  initial_score: number;        // 初始分值 1-5
  increase_direction: string;   // 加分方向描述
  decrease_direction: string;   // 减分方向描述
  score_5_criteria: string;     // 满分标准
  score_1_criteria: string;     // 1分标准
}

// 数值式 TMI 定义
export interface NumericTMIDefinition {
  trust: NumericTMIDimension;
  mindset: NumericTMIDimension;
  interest: NumericTMIDimension;
}

// 数值式 TMI 状态
export interface NumericTMIState {
  trust: number;    // 1-5
  mindset: number;  // 1-5
  interest: number; // 1-5
}

export interface ManasimScenario {
  id: string;
  task_title: string;
  background: string;
  background_thirdperson: string;
  learner_goal: string;
  key_strategies: string;
  key_points: string;                // 考点
  ai_partner_intro: string;
  tmip_definition?: TMIPDefinition;  // 场景特有的 TMIP 模型定义（语义式）
  tmi_mode?: TMIMode;                // TMI 模式：semantic | numeric
  numeric_tmi_definition?: NumericTMIDefinition;  // 数值式 TMI 定义
  capability_id?: string | null;     // @deprecated 关联的能力 ID（保留但废弃）
  linked_sub_capabilities?: ScenarioSubCapability[];  // 🆕 关联的子能力列表（含权重）
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

/**
 * TMIP 模型定义 - 场景特有的心理状态模型
 * 
 * 结构：顶级 key 是维度名（如 trust, mindset），posture_patterns 是独立部分
 */
export interface TMIPDefinition {
  [key: string]: TMIPDimension | TMIPPosturePatterns | TMIPInitialState;
  posture_patterns: TMIPPosturePatterns;
  initial_state: TMIPInitialState;
}

/**
 * TMIP 初始状态
 */
export interface TMIPInitialState {
  trust: string;
  mindset: string;
  interest: string;
  [key: string]: string;
}

/**
 * 心理维度定义
 */
export interface TMIPDimension {
  definition: string;              // 维度的核心定义
  levels: TMIPLevel[];             // 级别列表
}

/**
 * 维度级别
 */
export interface TMIPLevel {
  label: string;                   // 英文标签
  description: string;             // 中文描述
  typical_triggers: string[];      // 触发因素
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
  name: string;                    // 英文名称
  tmi_context: string;             // TMI 上下文
  behavior_guide: string;          // 行为指南
}

export interface ManasimInitialStatus {
  trust_level: number;
  emotional_state: string;
  concerns: string[];
}

export interface ManasimPartner {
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
  key_behaviours: PositiveKeyBehavior[];
  negative_behaviours: NegativeKeyBehavior[];
  initial_status: ManasimInitialStatus;
  first_line: string;
  created_at: string;
  updated_at: string;
}

// ============================================================================
// 认知状态类型
// ============================================================================

export interface TriggeredBehavior {
  kb_id: string;
  kb_name: string;
  level?: KBLevel;
  reaction: string;
}

export interface ManasimCognitiveState {
  trust: {
    level: number;
    summary: string;
  };
  history_info: string[];
  triggered_behavior: TriggeredBehavior | null;
  emotional_state: string;
}

// ============================================================================
// 对话和消息类型
// ============================================================================

export interface ManasimConversation {
  id: string;
  name: string;
  scenario_id: string;
  cognitive_state: ManasimCognitiveState;
  is_simulator_mode?: boolean;   // 是否为 Simulator 模式
  simulator_id?: string | null;  // 使用的 Simulator ID
  created_at: string;
  updated_at: string;
}

export interface ManasimFacilitatorOutput {
  info_extractor: {
    new_info: string[];
    reasoning: string;
  };
  behavior_driver: {
    triggered: boolean;
    kb_id?: string;
    kb_name?: string;
    level?: KBLevel;
    reaction?: string;
    reasoning: string;
  };
  trust_tracker: {
    trust_level: number;
    trust_summary: string;
    reasoning: string;
  };
  timing: {
    info_extractor_ms: number;
    behavior_driver_ms: number;
    trust_tracker_ms: number;
    total_ms: number;
  };
}

export interface ManasimMessage {
  id: string;
  conversation_id: string;
  role: 'user' | 'assistant' | 'simulator';  // 添加 simulator 角色
  content: string;
  cognitive_state?: ManasimCognitiveState;
  facilitator_output?: ManasimFacilitatorOutput;
  timestamp: string;
  // 🔥 元数据，用于存储策略等额外信息
  metadata?: {
    strategy?: string;      // Simulator 的策略内容
    hasStrategy?: boolean;  // 是否包含策略
  };
}

// ============================================================================
// API 响应类型
// ============================================================================

export interface ManasimReplyResult {
  facilitator_output: ManasimFacilitatorOutput;
  manager_output: {
    strategy: string;
    content: string;
    emotional_state_update: string;
  };
  final_content: string;
  updated_cognitive_state: ManasimCognitiveState;
  model_used: string;
}

export interface CreateConversationResult {
  conversationId: string;
  firstMessage: string;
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
  reason: string;
}

/**
 * TMI 认知状态 (V2)
 */
export interface ManasimTMIState {
  trust: TMIDimension<TrustLevel>;
  mindset: TMIDimension<MindsetLevel>;
  interest: TMIDimension<InterestLevel>;
  current_posture: {
    pattern: PosturePattern;
    behavior_guide: string;
  };
  history_info: string[];
}

/**
 * V2 Facilitator 输出
 */
export interface ManasimFacilitatorV2Output {
  info_extractor: {
    new_info: string[];
    reasoning: string;
  };
  tmi_updater: {
    tmi_update: {
      trust: TMIDimension<TrustLevel> & { changed: boolean };
      mindset: TMIDimension<MindsetLevel> & { changed: boolean };
      interest: TMIDimension<InterestLevel> & { changed: boolean };
    };
    reasoning: string;
  };
  behavior_driver_v2: {
    posture: {
      pattern: PosturePattern;
      behavior_guide: string;
    };
    reasoning: string;
  };
  timing: {
    info_extractor_ms: number;
    tmi_updater_ms: number;
    behavior_driver_v2_ms: number;
    total_ms: number;
  };
}

/**
 * V2 API 响应类型
 */
export interface ManasimReplyResultV2 {
  facilitator_output: ManasimFacilitatorV2Output;
  manager_output: {
    strategy: string;
    content: string;
    emotional_state: string;
  };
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
 * V3 Facilitator 输出（合并版）
 */
export interface ManasimFacilitatorV3Output {
  tmi_behavior_driver: {
    tmi_update: TMIUpdatePartial;
    posture: PosturePattern;
    reasoning: string;
  };
  info_extractor_pending: boolean;
  timing: {
    tmi_behavior_driver_ms: number;
    total_ms: number;
  };
}

/**
 * 信息提取器输出
 */
export interface InfoExtractorOutput {
  new_info: string[];
  reasoning: string;
}

/**
 * V3 API 响应类型
 */
export interface ManasimReplyResultV3 {
  facilitator_output: ManasimFacilitatorV3Output;
  manager_output: {
    content: string;  // V3: 只有 content，无 strategy/emotional_state
  };
  final_content: string;
  updated_tmi_state: ManasimTMIState;
  model_used: string;
}

// TMI 级别显示配置
export const TMI_LEVEL_LABELS: Record<string, Record<string, string>> = {
  trust: {
    guarded: '警惕防御',
    professional: '职业观望',
    safe: '心理安全'
  },
  mindset: {
    burden: '视作负担',
    rationalizing: '理解困境',
    identity_match: '自我投射'
  },
  interest: {
    loss: '拒斥/亏损',
    negotiable: '讨价还价',
    mastery: '掌控/成就'
  }
};

export const POSTURE_LABELS: Record<PosturePattern, string> = {
  polite_wall: '礼貌墙',
  the_trap: '被动陷阱',
  the_haggle: '讨价还价',
  active_ownership: '主动承担'
};

// ============================================================================
// 能力框架类型
// ============================================================================

/**
 * 子能力
 */
export interface ManasimSubCapability {
  id: string;
  capability_id: string | null;  // 🔄 改为可选（新架构下子能力独立）
  name: string;
  definition: string;
  level_1_criteria: string;  // 等级1标准（最低）
  level_2_criteria: string;
  level_3_criteria: string;
  level_4_criteria: string;
  level_5_criteria: string;  // 等级5标准（最高）
  weight: number;            // @deprecated 子能力自身权重（新架构下不再使用）
  sort_order: number;
  created_at: string;
  updated_at: string;
}

/**
 * 能力
 * @deprecated 新架构下直接使用子能力
 */
export interface ManasimCapability {
  id: string;
  name: string;
  description: string | null;
  sort_order: number;
  created_at: string;
  updated_at: string;
}

/**
 * 能力（含子能力列表）
 * @deprecated 新架构下直接使用子能力
 */
export interface ManasimCapabilityWithSubs extends ManasimCapability {
  sub_capabilities: ManasimSubCapability[];
}

// ============================================================================
// 🆕 场景-子能力关联类型（新架构）
// ============================================================================

/**
 * 场景关联的子能力（含权重）
 */
export interface ScenarioSubCapability extends ManasimSubCapability {
  link_weight: number;      // 该场景下的权重
  link_sort_order: number;  // 该场景下的排序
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
 * 子能力快照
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
  
  created_at: string;
  updated_at: string;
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
  created_at: string;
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

// ============================================================================
// 消息点评（逐句点评学员发言）
// ============================================================================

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
  created_at: string;
  updated_at: string;
}

// ============================================================================
// 意图分类类型
// ============================================================================

/**
 * 意图分类结果
 */
export type IntentClassification = 'normal' | 'abnormal' | 'ending';

/**
 * 意图分类结果详情
 */
export interface IntentClassificationResult {
  classification: IntentClassification;
  reason: string;
}
