// 核心数据类型定义

// 流程概述 - 环节详情结构（支持新旧两种字段名）
export interface StageDetail {
  // 新格式（英文字段名）
  stage_name?: string;
  stage_code?: string;
  stage_summary?: string;
  // 旧格式（中文字段名，向后兼容）
  环节名称?: string;
  环节编码?: string;
  环节概括?: string;
}

// 场景相关接口
export interface Scene {
  id: string;
  name: string;
  description: string;
  mode: 'phases' | 'goals' | 'freeform';
  variant?: 'classic' | 'h';            // 场景版本：classic=销售场景, h=投诉/骚扰场景
  created_at: Date;
  updated_at: Date;
  
  // 场景基础信息
  roleInfo?: string;                    // 角色信息（文本）
  roleName?: string;                    // 角色名称（用于提示词中的 {{roleName}} 变量）
  visitGoal?: string;                   // 拜访目标（经典版）/ 投诉背景（H版）
  time?: string;                        // 对话时长（文本格式，如 "30分钟"、"1小时" 等）
  
  // 关键信息和异议（支持新旧两种格式）
  // 经典版: keyMessages=待传递的关键信息, objectionQA=异议信息
  // H版: keyMessages=核心诉求, objectionQA=升级话术
  keyMessages?: string[] | KeyMessage[];               // 待传递的关键信息（兼容旧格式：字符串数组，新格式：KeyMessage数组）
  objectionQA?: ObjectionQAPair[] | ObjectionQA[];     // 异议信息（兼容旧格式：ObjectionQAPair，新格式：ObjectionQA）
  
  // 评估标准（新增）
  evaluationStandard?: EvaluationStandardConfig;       // 评估标准配置（场景独立）
  
  // 剧本相关字段
  scriptInfo?: ScriptInfo | undefined;  // 剧本信息（解析后的对象）

  // 流程概述相关字段（从AI生成）
  dialog_procedure?: string;             // 对话流程概述
  stage_details?: StageDetail[];         // 环节信息（JSON数组，支持新旧字段名）
  ending_sign?: string;                  // 结束标志
  process_overview_generated?: boolean;  // 是否已生成流程概述
  process_overview_generated_at?: Date;  // 流程概述生成时间
  scriptStatus?: 'pending' | 'generating' | 'completed' | 'failed'; // 剧本生成状态
  scriptGeneratedAt?: Date;             // 剧本生成时间
  
  // 根据模式包含不同的数据（保留向后兼容）
  phases?: ScenePhase[];      // 模式1
  goals?: SceneGoal[];        // 模式2
  freeform?: SceneFreeform;   // 模式3
}

// ============================================================================
// 评估系统终极改造 - 新增类型定义
// ============================================================================

// 关键信息（新结构，支持语义点）
export interface KeyMessage {
  id: string;                    // 唯一ID
  content: string;               // 关键信息内容
  semanticPoints: string[];      // 语义点数组（仅用于评估）
}

// 异议Q&A对（新结构，支持语义点）
export interface ObjectionQA {
  id: string;                    // 唯一ID
  question: string;              // 异议问题
  answer: string;                // 建议回答
  answerSemanticPoints: string[]; // 答案的语义点数组（仅用于评估）
}

// 评估标准配置（场景独立的评估标准）
export interface EvaluationStandardConfig {
  standard_id: string;                      // 评估标准ID
  standard_name: string;                    // 评估标准名称
  sections: EvaluationSectionConfig[];      // 评估环节配置
}

// 评估环节配置（包含引用和评估方式）
export interface EvaluationSectionConfig {
  section_id: string;
  section_name: string;
  section_type: SectionType;
  section_weight: number;
  order_index: number;
  
  // 新增字段
  referenced_messages?: string[];           // 引用的关键信息ID列表（仅info_delivery）
  evaluation_mode?: EvaluationMode;         // 评估方式（仅info_delivery）
  referenced_objections?: string[];         // 引用的异议ID列表（仅objection_handling）
  
  scoring_points: ScoringPointConfig[];     // 评分要点
}

// 评分要点配置
export interface ScoringPointConfig {
  point_id: string;
  point_name: string;
  point_description: string;
  point_weight: number;
  order_index: number;
}

// 评估方式类型
export type EvaluationMode = 'overall' | 'individual';

// ============================================================================

// 异议Q&A对（旧结构，保留向后兼容）
export interface ObjectionQAPair {
  question: string;
  answer: string;
}

// 剧本信息接口
export interface ScriptInfo {
  concernPoints: ScriptConcernPoint[];
  keyObjections: ScriptKeyObjection[];
}

// 剧本关注点
export interface ScriptConcernPoint {
  id: string;
  concern: string;        // 客户关注的话题点
  reason: string;         // 客户关注该话题的原因
  interestPoint: string;  // 该话题的兴趣点
}

// 剧本关键异议
export interface ScriptKeyObjection {
  id: string;
  objection: string;      // 客户可能的异议
  solutionPath: string;   // 解决方案路径
  linkedTo: string[];     // 关联的关注点ID
}

// 模式1：分环节
export interface ScenePhase {
  id: string;
  scene_id: string;
  name: string;
  order_index: number;
  key_speeches: SceneKeySpeech[];
  key_behaviors: SceneKeyBehavior[];
  key_qas: SceneKeyQA[];
  created_at: Date;
}

export interface SceneKeySpeech {
  id: string;
  phase_id: string;
  speech: string;
  order_index: number;
  created_at: Date;
}

export interface SceneKeyBehavior {
  id: string;
  phase_id: string;
  behavior: string;
  type: 'positive' | 'negative';
  order_index: number;
  created_at: Date;
}

export interface SceneKeyQA {
  id: string;
  phase_id: string;
  question: string;
  answer: string;
  order_index: number;
  created_at: Date;
}

// 模式2：分目标
export interface SceneGoal {
  id: string;
  scene_id: string;
  name: string;
  achievement_condition: string;
  order_index: number;
  created_at: Date;
}

// 模式3：自由填写
export interface SceneFreeform {
  id: string;
  scene_id: string;
  content: string;
  created_at: Date;
  updated_at: Date;
}

// 新的心理状态相关接口
// 阶段状态接口
export interface StageState {
  currentStage: 'opening' | 'probing' | 'demonstrating' | 'objection handling' | 'closing' | 'ending';
  why_current_stage: string;
  principles: string;
}

export interface PsychologicalState {
  stage?: StageState;
  customerState?: CustomerState;
  
  // 向后兼容 - 允许旧格式的 currentStage
  currentStage?: 'opening' | 'probing' | 'demonstrating' | 'objection handling' | 'closing' | 'ending';
  
  // 临时保持向后兼容 - 允许任意字段
  [key: string]: any;
}

export interface CustomerState {
  trust: TrustState;
  concernPoints: ConcernPoint[];
  keyObjections: KeyObjection[];
  commitment: CommitmentState;
}

export interface TrustState {
  score: number;
  progressSummary: string;
}

export interface ConcernPoint {
  id: string;
  concern: string;
  interestPoint: string[];
  status: 'dormant' | 'activated' | 'in-depth' | 'stalled' | 'concluded';
  progressSummary: string;
}

export interface KeyObjection {
  id: string;
  objection: string;
  solutionPath: string[];
  status: 'unvoiced' | 'voiced' | 'mitigated' | 'resolved' | 'reinforced' | 'tabled';
  linkedTo: string[];
  progressSummary: string;
}

export interface CommitmentState {
  willingnessStatus: 'resistant' | 'passive' | 'considering' | 'intending' | '';
  briefing: string;
}

// 保留旧的接口用于向后兼容（标记为废弃）
/** @deprecated 使用新的 PsychologicalState 结构 */
export interface LegacyProgressStatus {
  status?: string;
  '当前状态编号'?: string;
  '当前状态名称'?: string;
  [key: string]: any;
}

/** @deprecated 使用新的 PsychologicalState 结构 */
export interface LegacyKeyPointsUpdate {
  id?: string;
  description?: string;
  response_degree?: string;
  response_summary?: string;
  '关注点编号'?: string;
  '关注点描述'?: string;
  '回应程度'?: string;
  '回应情况总结'?: string;
  [key: string]: any;
}

// AI响应解析相关类型
export interface PsychologicalStateUpdate {
  stage?: Partial<StageState>;
  customerState?: Partial<CustomerState>;
  
  // 向后兼容 - 支持旧格式的 currentStage
  currentStage?: 'opening' | 'probing' | 'demonstrating' | 'objection handling' | 'closing' | 'ending';
  
  // 支持AI返回完整的客户状态字段（直接在根级别）
  trust?: TrustState;
  concernPoints?: ConcernPoint[];
  keyObjections?: KeyObjection[];
  commitment?: CommitmentState;
}

// 向后兼容的类型别名
export type ProgressStatus = LegacyProgressStatus;
export type KeyPointsUpdate = LegacyKeyPointsUpdate;

export interface ParsedAIResponse {
  psychologicalStateUpdate?: PsychologicalStateUpdate | null;
  response?: string | null;
  isValid: boolean;
  rawContent?: string;
  
  // 保留旧字段用于向后兼容
  /** @deprecated 使用 psychologicalStateUpdate */
  progressStatus?: LegacyProgressStatus | null;
  /** @deprecated 使用 psychologicalStateUpdate */
  keyPointsUpdate?: LegacyKeyPointsUpdate | null;
}

// 审计日志接口
export interface AIAuditLog {
  id: string;
  conversation_id: string;
  user_message_id: string;
  ai_message_id: string;
  system_prompt: string;           // 简化版标签，用于快速查看
  user_input: string;               // 简化版描述，用于快速查看
  ai_raw_output: string;            // AI返回的文本内容
  ai_parsed_output: string;         // 解析后的结果
  model_used: string;
  is_parsing_successful: boolean;
  parsing_error?: string | null;
  retry_count: number;
  
  // 新增字段：完整的API信息
  api_request_full?: string | null;   // 完整的API请求（JSON字符串）
  api_response_full?: string | null;  // 完整的API响应（JSON字符串）
  prompt_tokens?: number;             // prompt使用的token数
  completion_tokens?: number;         // completion使用的token数
  total_tokens?: number;              // 总token数
  response_time_ms?: number;          // 响应时间（毫秒）
  call_type?: string | null;          // 调用类型标签
  
  // 提示词追踪字段
  prompt_id?: string | null;          // 提示词ID
  prompt_name?: string | null;        // 提示词名称
  
  created_at: Date;
}

export interface AIAuditLogRow {
  id: string;
  conversation_id: string;
  user_message_id: string;
  ai_message_id: string;
  system_prompt: string;
  user_input: string;
  ai_raw_output: string;
  ai_parsed_output: string;
  model_used: string;
  is_parsing_successful: number;
  parsing_error?: string;
  retry_count: number;
  
  // 新增字段
  api_request_full?: string;
  api_response_full?: string;
  prompt_tokens?: number;
  completion_tokens?: number;
  total_tokens?: number;
  response_time_ms?: number;
  call_type?: string;
  
  // 提示词追踪字段
  prompt_id?: string;
  prompt_name?: string;
  
  created_at: string;
}

// 评估接口
// 旧的ConversationEvaluation接口已移至评估系统相关接口部分（文件末尾）

// 临时兼容接口（用于向后兼容）
export interface Task {
  id: string;
  name: string;
  description?: string;
  phases: any[];
  created_at: Date;
  updated_at: Date;
}

export interface Role {
  id: string;
  name: string;
  personality: string;
  speaking_style: string;
  background: string;
  created_at: Date;
  updated_at: Date;
}

export interface Template {
  id: string;
  name: string;
  task_id: string;
  role_id: string;
  description?: string;
  psychological_state?: string; // JSON字符串，存储AI生成的心理状态
  task?: Task;
  role?: Role;
  created_at: Date;
  updated_at: Date;
}

export interface Conversation {
  id: string;
  name: string;
  task_id?: string;
  role_id?: string;
  template_id?: string;
  status: 'active' | 'completed';
  messages: Message[];
  task?: Task; // 保留向后兼容性
  scene?: Scene; // 新的场景属性
  role?: Role;
  template?: Template;
  current_psychological_state?: PsychologicalState;  // 当前心理状态（从conversations表）
  current_progress_status?: ProgressStatus;          // 当前进度状态（从conversations表）
  created_at: Date;
  updated_at: Date;
}

export interface Message {
  id: string;
  conversation_id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: Date;
  psychological_state?: PsychologicalState;
  progress_status?: string;
}

export interface Prompt {
  id: string;
  name: string;
  category: 'system' | 'persona' | 'evaluation';
  template: string;
  version: number;
  is_active: boolean;
  variables: string[];
  created_at: Date;
  updated_at: Date;
}

export interface SystemSettings {
  memory_window_size: number;
  default_model: string;
  evaluation_enabled: boolean;
  evaluation_default_model: string;
  psychological_state_model: string;
  process_overview_model: string;
  active_ma_variant: 'classic' | 'h';
  active_ma_language: 'zh' | 'en';
  active_manasim_language: 'zh' | 'en';
  // Eval 相关设置
  eval_max_concurrent: number;       // 并发数
  eval_max_turns: number;            // 最大轮数
  eval_intent_detection_enabled: boolean;  // 是否启用意图检测
  eval_diagnoser_model: string;      // 智能诊断器使用的模型
  updated_at: Date;
}

// API请求类型
// 场景请求接口
export interface SceneCreateRequest {
  name: string;
  description: string;
  variant?: 'classic' | 'h';            // 场景版本：classic=销售场景, h=投诉/骚扰场景
  
  // 新增的四个字段
  roleInfo?: string;                    // 角色信息（文本）
  roleName?: string;                    // 角色名称（用于提示词中的 {{roleName}} 变量）
  keyMessages?: string[];               // 经典版: 待传递的关键信息 / H版: 核心诉求
  objectionQA?: ObjectionQAPair[];      // 经典版: 异议信息 / H版: 升级话术
  visitGoal?: string;                   // 经典版: 拜访目标 / H版: 投诉背景
  time?: string;                        // 对话时长（文本格式）
  
  // 评估标准相关（场景评估标准重构）
  evaluationStandardTemplateId?: string; // 评估标准模板ID（从数据库选择）- 已废弃，保留向后兼容
  evaluationStandard?: EvaluationStandardConfig; // 完整的评估标准配置（用户在Modal中编辑后的）
  
  // 保留向后兼容（可选）
  mode?: 'phases' | 'goals' | 'freeform';
  phases?: ScenePhaseInput[];
  goals?: SceneGoalInput[];
  freeform?: string;
}

export interface SceneUpdateRequest extends SceneCreateRequest {
  id: string;
}

export interface ScenePhaseInput {
  name: string;
  order_index: number;
  key_speeches: string[];
  key_behaviors: SceneKeyBehaviorInput[];
  key_qas: SceneKeyQAInput[];
}

export interface SceneKeyBehaviorInput {
  behavior: string;
  type: 'positive' | 'negative';
}

export interface SceneKeyQAInput {
  question: string;
  answer: string;
}

export interface SceneGoalInput {
  name: string;
  achievement_condition: string;
  order_index: number;
}

export interface RoleCreateRequest {
  name: string;
  personality: string;
  speaking_style: string;
  background: string;
}

export interface TemplateCreateRequest {
  name: string;
  task_id: string;
  role_id: string;
  description?: string;
}

export interface ConversationCreateRequest {
  name: string;
  task_id?: string;
  role_id?: string;
  template_id?: string;
}

export interface MessageCreateRequest {
  role: 'user' | 'assistant';
  content: string;
}

export interface PromptUpdateRequest {
  template: string;
  variables?: string[];
}

export interface SystemSettingsUpdateRequest {
  memory_window_size?: number;
  default_model?: string;
  evaluation_enabled?: boolean;
  evaluation_default_model?: string;
  psychological_state_model?: string;
  process_overview_model?: string;
  active_ma_variant?: 'classic' | 'h';
  active_ma_language?: 'zh' | 'en';
  active_manasim_language?: 'zh' | 'en';
  // Eval 相关设置
  eval_max_concurrent?: number;
  eval_max_turns?: number;
  eval_intent_detection_enabled?: boolean;
  eval_diagnoser_model?: string;
}

// API响应类型
export interface ApiResponse<T> {
  data: T;
  message?: string;
}

export interface ApiError {
  error: {
    code: string;
    message: string;
    details?: any;
  };
}

// 数据库行类型 (snake_case)
// 场景数据库行接口
export interface SceneRow {
  id: string;
  name: string;
  description: string;
  variant?: string;                      // 场景版本：classic=销售场景, h=投诉/骚扰场景
  role_info?: string;                    // 角色信息（文本）
  role_name?: string;                    // 角色名称（用于提示词中的 {{roleName}} 变量）
  key_messages?: string;                 // 待传递的关键信息（JSON数组字符串）
  objection_qa?: string;                 // 异议信息（JSON对象数组字符串）
  visit_goal?: string;                   // 拜访目标
  time?: string;                         // 对话时长（文本格式）
  evaluation_standard?: string;          // 评估标准配置（JSON字符串）- 旧架构，保留向后兼容
  evaluation_standard_id?: string;       // 评估标准外键ID（新架构）
  evaluation_standard_is_scene_specific?: number; // 是否为场景专属标准（SQLite布尔值：0或1）
  script_info?: string;                  // 剧本信息（JSON字符串）
  script_status?: 'pending' | 'generating' | 'completed' | 'failed'; // 剧本生成状态
  script_generated_at?: string;          // 剧本生成时间
  dialog_procedure?: string;             // 对话流程概述
  stage_details?: string;                // 环节信息（JSON数组字符串）
  ending_sign?: string;                  // 结束标志
  process_overview_generated?: number;   // 是否已生成流程概述（SQLite布尔值：0或1）
  process_overview_generated_at?: string; // 流程概述生成时间
  created_at: string;
  updated_at: string;
}

export interface ScenePhaseRow {
  id: string;
  scene_id: string;
  name: string;
  order_index: number;
  created_at: string;
}

export interface SceneKeySpeechRow {
  id: string;
  phase_id: string;
  speech: string;
  order_index: number;
  created_at: string;
}

export interface SceneKeyBehaviorRow {
  id: string;
  phase_id: string;
  behavior: string;
  type: 'positive' | 'negative';
  order_index: number;
  created_at: string;
}

export interface SceneKeyQARow {
  id: string;
  phase_id: string;
  question: string;
  answer: string;
  order_index: number;
  created_at: string;
}

export interface SceneGoalRow {
  id: string;
  scene_id: string;
  name: string;
  achievement_condition: string;
  order_index: number;
  created_at: string;
}

export interface SceneFreeformRow {
  id: string;
  scene_id: string;
  content: string;
  created_at: string;
  updated_at: string;
}

export interface RoleRow {
  id: string;
  name: string;
  personality: string;
  speaking_style: string;
  background: string;
  created_at: string;
  updated_at: string;
}

export interface TemplateRow {
  id: string;
  name: string;
  task_id: string;
  role_id: string;
  description?: string;
  psychological_state?: string;
  created_at: string;
  updated_at: string;
}

export interface ConversationRow {
  id: string;
  name: string;
  task_id?: string;
  role_id?: string;
  template_id?: string;
  status: 'active' | 'completed';
  psychological_state?: string;  // JSON字符串
  progress_status?: string;       // JSON字符串
  created_at: string;
  updated_at: string;
}

export interface MessageRow {
  id: string;
  conversation_id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: string;
  psychological_state?: string;
  progress_status?: string;
}

export interface PromptRow {
  id: string;
  name: string;
  category: 'system' | 'persona' | 'evaluation' | 'fact_check' | 'skill_evaluation';
  template: string;
  version: number;
  is_active: number; // SQLite stores boolean as integer
  variables?: string; // JSON string
  created_at: string;
  updated_at: string;
}

export interface SystemSettingsRow {
  id: string;
  memory_window_size: number;
  default_model: string;
  evaluation_enabled: number; // SQLite stores boolean as integer
  evaluation_default_model: string;
  psychological_state_model: string;
  process_overview_model: string;
  active_ma_variant: string;
  active_ma_language: string;
  active_manasim_language: string;
  // Eval 相关设置
  eval_max_concurrent: number;
  eval_max_turns: number;
  eval_intent_detection_enabled: number; // SQLite stores boolean as integer
  eval_diagnoser_model: string;
  updated_at: string;
}

// ==================== 评估系统相关接口 ====================

// 评估标准接口
export interface EvaluationStandard {
  id: string;
  name: string;
  description?: string;
  is_active: boolean;
  created_at: Date;
  updated_at: Date;
}

// 评估标准数据库行
export interface EvaluationStandardRow {
  id: string;
  name: string;
  description?: string;
  is_active: number; // SQLite stores boolean as integer
  created_at: string;
  updated_at: string;
  // 场景专属标准支持字段
  is_scene_specific?: number;      // 是否为场景专属标准（SQLite布尔值：0或1）
  source_standard_id?: string;     // 源模板标准ID（如果是从模板复制的）
  scene_id?: string;               // 所属场景ID（如果是场景专属）
  template_version?: string;       // 模板版本（用于后续更新追踪）
}

// 评估维度接口 (DEPRECATED - 旧版，保留以兼容旧数据)
export interface EvaluationCriteria {
  id: string;
  standard_id: string;
  phase_name: string;          // 环节名称（开场、探询等）
  evaluation_content: string;  // 评估内容描述
  score_3_criteria: string;    // 3分标准
  score_4_criteria: string;    // 4分标准
  score_5_criteria: string;    // 5分标准
  weight: number;              // 权重（0-1）
  order_index: number;         // 排序
  created_at: Date;
}

// 评估维度数据库行 (DEPRECATED - 旧版，保留以兼容旧数据)
export interface EvaluationCriteriaRow {
  id: string;
  standard_id: string;
  phase_name: string;
  evaluation_content: string;
  score_3_criteria: string;
  score_4_criteria: string;
  score_5_criteria: string;
  weight: number;
  order_index: number;
  created_at: string;
}

// ==================== 新版评估标准 ====================

// 环节类型枚举
export type SectionType = 'opening' | 'probing' | 'info_delivery' | 'objection_handling' | 'closing' | 'other';

// 评估环节接口
export interface EvaluationSection {
  id: string;
  standard_id: string;
  section_name: string;        // 环节名称
  section_type: SectionType;   // 环节类型
  section_weight: number;      // 环节权重（0-1）
  order_index: number;         // 排序
  created_at: Date;
  
  // 评估系统终极改造 - 新增字段
  referenced_messages?: string[];    // 引用的关键信息ID列表（仅info_delivery）
  evaluation_mode?: EvaluationMode;  // 评估方式（仅info_delivery）
  referenced_objections?: string[];  // 引用的异议ID列表（仅objection_handling）
}

// 评估环节数据库行
export interface EvaluationSectionRow {
  id: string;
  standard_id: string;
  section_name: string;
  section_type: string;        // SQLite stores as string
  section_weight: number;
  order_index: number;
  created_at: string;
  
  // 评估系统终极改造 - 新增字段
  referenced_messages?: string;      // JSON string
  evaluation_mode?: string;
  referenced_objections?: string;    // JSON string
}

// 评分要点接口
export interface EvaluationScoringPoint {
  id: string;
  section_id: string;
  point_name: string;          // 要点名称
  point_description?: string;  // 要点描述
  point_weight: number;        // 要点权重（0-1）
  order_index: number;         // 排序
  created_at: Date;
}

// 评分要点数据库行
export interface EvaluationScoringPointRow {
  id: string;
  section_id: string;
  point_name: string;
  point_description?: string;
  point_weight: number;
  order_index: number;
  created_at: string;
}

// 包含评分要点的完整环节
export interface EvaluationSectionWithPoints extends EvaluationSection {
  scoring_points: EvaluationScoringPoint[];
}

// 包含所有环节的完整标准
export interface EvaluationStandardWithSections extends EvaluationStandard {
  sections: EvaluationSectionWithPoints[];
}

// 环节创建请求
export interface EvaluationSectionCreateRequest {
  section_name: string;
  section_type: SectionType;
  section_weight: number;
  order_index: number;
  
  // 评估系统终极改造 - 新增字段
  referenced_messages?: string[];    // 引用的关键信息ID列表（仅info_delivery）
  evaluation_mode?: EvaluationMode;  // 评估方式（仅info_delivery）
  referenced_objections?: string[];  // 引用的异议ID列表（仅objection_handling）
}

// 环节更新请求
export interface EvaluationSectionUpdateRequest {
  section_name?: string;
  section_type?: SectionType;
  section_weight?: number;
  order_index?: number;
  
  // 评估系统终极改造 - 新增字段
  referenced_messages?: string[];    // 引用的关键信息ID列表
  evaluation_mode?: EvaluationMode;  // 评估方式
  referenced_objections?: string[];  // 引用的异议ID列表
}

// 评分要点创建请求
export interface ScoringPointCreateRequest {
  point_name: string;
  point_description?: string;
  point_weight: number;
  order_index: number;
}

// 评分要点更新请求
export interface ScoringPointUpdateRequest {
  point_name?: string;
  point_description?: string;
  point_weight?: number;
  order_index?: number;
}

// Step1: 关键信息检查结果（单条信息）
export interface FactCheckItem {
  信息类型: '待传递的关键信息' | '异议处理信息';
  信息ID: string;
  传达情况: '完整传达' | '不完整传达' | '错误传达' | '未传达';
  原话: string;
  问题说明?: string;
}

// Step2: 技巧评估结果（单个维度）
export interface SkillEvaluationItem {
  评估维度: string;
  得分: number;           // 1-5分
  综合评价: string;
  优势表现: string[];     // 可以为空数组
  改进建议: string[];     // 可以为空数组
}

// 对话评估接口（更新）
export interface ConversationEvaluation {
  id: string;
  conversation_id: string;
  standard_id?: string;                    // 使用的评估标准ID
  
  // 旧格式（两步评估）- 向后兼容
  step1_result?: FactCheckItem[];          // Step1结果（JSON解析后）
  step2_result?: SkillEvaluationItem[];    // Step2结果（JSON解析后）
  
  // 新格式（三路评估）
  info_delivery?: InfoDeliveryEvaluation;  // 信息传递评估
  objection_handling?: ObjectionHandlingEvaluation;  // 异议处理评估
  general?: GeneralEvaluation;             // 其他环节评估
  overall_summary?: OverallSummary;        // 总体简要报告
  
  total_score?: number;                    // 总分（加权平均）
  step1_model?: string;                    // Step1使用的模型
  step2_model?: string;                    // Step2使用的模型
  conversation_history: string;            // 对话历史
  created_at: Date;
}

// 对话评估数据库行（更新）
export interface ConversationEvaluationRow {
  id: string;
  conversation_id: string;
  standard_id?: string;
  step1_result?: string;      // JSON字符串
  step2_result?: string;      // JSON字符串
  total_score?: number;
  step1_model?: string;
  step2_model?: string;
  conversation_history: string;
  created_at: string;
}

// 评估请求接口（更新）
export interface EvaluationRequest {
  conversation_id: string;
  model?: string;  // 可选，不传则使用系统设置的评估模型
}

// ==================== 新版评估执行 ====================

// 单条信息的评估详情（信息传递或异议处理）
export interface MessageEvaluationDetail {
  message_id: string;              // 信息ID（如KM01, C01）
  message_content: string;         // 信息内容
  delivery_status: '完整传达' | '不完整传达' | '错误传达' | '未传达';
  actual_content?: string;         // 实际表述内容
  issue_description?: string;      // 问题说明（仅当非完整传达时）
  scoring_points_met: {            // 评分要点符合情况
    point_id: string;
    point_name: string;
    score: number;                 // 具体分数（0-100）
    grade: '极差' | '较差' | '一般' | '较好' | '极好';  // 档位
    point_weight: number;          // 要点权重（0-1）
    comment?: string;              // 评分说明
    // 向后兼容：保留旧字段
    is_met?: boolean;              // @deprecated 使用score和grade替代
  }[];
  message_score: number;           // 该信息的得分（0-1）
}

// 单个环节的评估结果
export interface SectionEvaluationResult {
  section_id: string;
  section_name: string;
  section_type: SectionType;
  section_weight: number;
  
  // 对于信息传递和异议处理环节，包含每条信息的详情
  message_details?: MessageEvaluationDetail[];
  
  // 对于其他环节，包含评分要点符合情况
  scoring_points_met?: {
    point_id: string;
    point_name: string;
    score: number;                 // 具体分数（0-100）
    grade: '极差' | '较差' | '一般' | '较好' | '极好';  // 档位
    point_weight: number;          // 要点权重（0-1）
    comment?: string;              // 评分说明
    // 向后兼容：保留旧字段
    is_met?: boolean;              // @deprecated 使用score和grade替代
  }[];
  
  // 环节得分（0-1）
  section_score: number;
  
  // AI生成的综合评价（可选）
  comprehensive_review?: string;
  strengths?: string[];            // 优势表现
  improvements?: string[];         // 改进建议
}

// 信息传递评估结果
export interface InfoDeliveryEvaluation {
  sections: SectionEvaluationResult[];  // 所有信息传递类型的环节
  overall_summary: string;              // 整体简报（所有信息传递环节的总结）
  total_weight: number;                 // 所有信息传递环节的总权重
  weighted_score: number;               // 加权得分
}

// 异议处理评估结果
export interface ObjectionHandlingEvaluation {
  sections: SectionEvaluationResult[];  // 所有异议处理类型的环节
  overall_summary: string;              // 整体简报（所有异议处理环节的总结）
  total_weight: number;                 // 所有异议处理环节的总权重
  weighted_score: number;               // 加权得分
}

// 其他环节评估结果
export interface GeneralEvaluation {
  sections: SectionEvaluationResult[];  // 所有其他类型的环节
  total_weight: number;                 // 所有其他环节的总权重
  weighted_score: number;               // 加权得分
}

// 总体简要报告
export interface OverallSummary {
  strengths: string[];      // 优势表现，最多3个
  improvements: string[];   // 改进建议，最多3个
}

// 最终评估报告
export interface FinalEvaluationReport {
  evaluation_id: string;
  conversation_id: string;
  standard_id: string;
  standard_name: string;
  
  // 三路评估结果
  info_delivery: InfoDeliveryEvaluation;
  objection_handling: ObjectionHandlingEvaluation;
  general: GeneralEvaluation;
  
  // 总体简要报告
  overall_summary: OverallSummary;
  
  // 总分（0-100）
  total_score: number;
  
  // 元数据
  model_used: string;
  evaluated_at: Date;
  conversation_history: string;
}

// 最终评估报告数据库行
export interface FinalEvaluationReportRow {
  id: string;
  conversation_id: string;
  standard_id: string;
  standard_name: string;
  info_delivery_result: string;        // JSON字符串
  objection_handling_result: string;   // JSON字符串
  general_result: string;              // JSON字符串
  total_score: number;
  model_used: string;
  conversation_history: string;
  created_at: string;
}

// ==================== Test Scenarios (残局) ====================

// 提示词快照
export interface PromptSnapshot {
  prompt_id: string;
  prompt_name: string;
  template: string;
  rendered_content: string;  // 渲染后的完整内容（已替换变量）
}

// UI状态快照
export interface UIStateSnapshot {
  can_evaluate: boolean;
  conversation_ending_triggered: boolean;
  show_conversation_ending: boolean;
  input_disabled: boolean;
}

// 对话完整快照
export interface ConversationSnapshot {
  // 基础信息
  conversation_id: string;
  conversation_name: string;
  conversation_status: 'active' | 'completed';
  
  // 场景和角色（完整数据副本）
  scene: Scene;
  role?: Role;
  
  // 对话历史（包含每条消息的心理状态）
  messages: MessageRow[];  // 使用MessageRow因为包含心理状态JSON字符串
  
  // 当前状态
  current_psychological_state: PsychologicalState;
  current_progress_status?: ProgressStatus;
  
  // 提示词快照
  system_prompt_snapshot: PromptSnapshot;
  persona_prompt_snapshot: PromptSnapshot;
  
  // 模型配置
  conversation_model: string;
  psychological_model: string;
  
  // UI状态
  ui_state: UIStateSnapshot;
  
  // 元数据
  snapshot_at: string;
  message_count: number;
  last_message_role: 'user' | 'assistant';
  last_message_preview: string;
}

// 测试场景（残局）
export interface TestScenario {
  id: string;
  name: string;
  description: string;
  tags: string[];  // 标签数组
  
  // 完整快照
  conversation_snapshot: ConversationSnapshot;
  
  // 快速检索字段（从snapshot提取）
  source_conversation_id?: string;
  scene_id?: string;
  scene_name: string;
  message_count: number;
  last_message_role: 'user' | 'assistant';
  last_message_preview: string;
  
  // 模型配置（用于显示）
  conversation_model: string;
  psychological_model: string;
  
  // 元数据
  created_at: Date;
  created_by?: string;
  last_used_at?: Date;
  use_count: number;
}

// 测试场景数据库行
export interface TestScenarioRow {
  id: string;
  name: string;
  description: string | null;
  tags: string | null;  // JSON string
  
  conversation_snapshot: string;  // JSON string
  
  source_conversation_id: string | null;
  scene_id: string | null;
  scene_name: string;
  message_count: number;
  last_message_role: string;
  last_message_preview: string;
  
  conversation_model: string;
  psychological_model: string;
  
  created_at: string;
  created_by: string | null;
  last_used_at: string | null;
  use_count: number;
}

// 创建测试场景请求
export interface TestScenarioCreateRequest {
  conversation_id: string;  // 源对话ID
  name: string;
  description: string;
  tags: string[];
}

// 更新测试场景元数据请求
export interface TestScenarioUpdateRequest {
  name?: string;
  description?: string;
  tags?: string[];
}

// 加载测试场景响应
export interface LoadScenarioResponse {
  new_conversation_id: string;  // 新创建的对话ID
  scenario_name: string;
}
