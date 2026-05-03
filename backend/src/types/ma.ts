/**
 * Multi-Agent 系统类型定义
 * 
 * 包含 Facilitator 和 Customer 双 Agent 架构所需的所有类型
 */

// ============================================================================
// 环节类型枚举
// ============================================================================

/**
 * MA 环节类型
 * - opening: 开场
 * - probing: 探询诊断
 * - value_demonstration: 信息传递
 * - objection_handling: 异议处理
 * - closing: 收尾
 * - ending: 结束
 * - other: 其他（通用环节，使用 stage_summary 和 key_messages）
 */
// Classic 版环节类型
export type MAStageTypeClassic =
  | 'opening'
  | 'probing'
  | 'value_demonstration'
  | 'objection_handling'
  | 'closing'
  | 'ending'
  | 'other';

// H 版环节类型（骚扰应对5阶段）
export type MAStageTypeH =
  | 'emotional_containment'    // 阶段1: 情绪承接
  | 'issue_framing'            // 阶段2: 事实对齐
  | 'option_offering'          // 阶段3: 选项呈现
  | 'boundary_escalation'      // 阶段4: 边界管理/升级判断
  | 'closure_documentation';   // 阶段5: 结束与记录

// 统一类型（兼容两个版本）
export type MAStageType = MAStageTypeClassic | MAStageTypeH;

// ============================================================================
// 行为准则相关类型
// ============================================================================

/**
 * 行为准则配置
 */
export interface MABehaviorPrinciple {
  id: string;
  stageType: MAStageType;
  principlesContent: string;  // Markdown 格式的行为准则内容
  isActive: boolean;
  version: number;
  variant: 'classic' | 'h';
  language: 'zh' | 'en';
  createdAt: Date;
  updatedAt: Date;
}

/**
 * 行为准则数据库行
 */
export interface MABehaviorPrincipleRow {
  id: string;
  stage_type: string;
  principles_content: string;
  is_active: number;  // SQLite boolean
  version: number;
  variant: string;
  language: string;
  created_at: string;
  updated_at: string;
}

// ============================================================================
// MA 提示词相关类型
// ============================================================================

/**
 * MA 提示词类型
 * - facilitator: 单一 Facilitator（现有）
 * - customer: Customer Agent
 * - facilitator_trust: Multi-F 信任度判定
 * - facilitator_stage: Multi-F 环节信息判定
 * - facilitator_state: Multi-F 认知状态更新
 */
export type MAPromptType = 
  | 'facilitator' 
  | 'customer'
  | 'facilitator_trust'
  | 'facilitator_stage'
  | 'facilitator_state'
  | 'facilitator_info_extractor'
  | 'facilitator_divergence';

/**
 * Facilitator 运行模式
 * - single: 单一 Facilitator（现有，一次调用）
 * - multi: 多 Facilitator 并行（三个子任务并行）
 */
export type FacilitatorMode = 'single' | 'multi';

/**
 * MA 提示词模板
 */
export interface MAPrompt {
  id: string;
  name: string;
  promptType: MAPromptType;
  template: string;
  variables: string[];
  userMessage: string | null;
  isActive: boolean;
  version: number;
  variant: 'classic' | 'h';
  language: 'zh' | 'en';
  createdAt: Date;
  updatedAt: Date;
}

/**
 * MA 提示词数据库行
 */
export interface MAPromptRow {
  id: string;
  name: string;
  prompt_type: string;
  template: string;
  variables: string;  // JSON string
  user_message: string | null;
  is_active: number;  // SQLite boolean
  version: number;
  variant: string;
  language: string;
  created_at: string;
  updated_at: string;
}

// ============================================================================
// Facilitator 输入输出类型
// ============================================================================

/**
 * Facilitator 输入变量
 */
export interface FacilitatorInputVariables {
  roleName: string;           // 角色名称
  detailedBackground: string; // 详细背景信息 (scene.roleInfo)
  goal: string;               // 拜访目标 (scene.visitGoal)
  timeSet: string;            // 设定时间 (scene.time)
  dialogProcedure: string;    // 对话流程 (格式化后)
  endingSign: string;         // 结束标志 (scene.ending_sign)
  previousMentalState: string; // 此前的认知状态 (JSON)
}

/**
 * Facilitator 输出 - 环节信息
 */
export interface FacilitatorStageInfo {
  current_stage_id: string;     // 当前环节实例 ID (如 value_demonstration_1)
  current_stage_type: MAStageType; // 当前环节类型
  why_current_stage: string;    // 判断理由
}

/**
 * Facilitator 输出 - 认知状态更新
 * 与现有 PsychologicalState 保持一致
 */
export interface FacilitatorMentalStateUpdate {
  trust?: {
    score: number;
    progressSummary: string;
  };
  concernPoints?: Array<{
    id: string;
    concern: string;
    status: 'dormant' | 'activated' | 'in-depth' | 'stalled' | 'concluded';
    progressSummary: string;
  }>;
  keyObjections?: Array<{
    id: string;
    objection: string;
    status: 'unvoiced' | 'voiced' | 'mitigated' | 'resolved' | 'reinforced' | 'tabled';
    progressSummary: string;
  }>;
}

/**
 * Facilitator 完整输出
 */
export interface FacilitatorOutput {
  stageInfo: FacilitatorStageInfo;
  mentalStateUpdate: FacilitatorMentalStateUpdate;
}

/**
 * Facilitator 原始 JSON 输出（AI 返回格式）
 */
export interface FacilitatorRawOutput {
  stage_info: {
    current_stage_id: string;
    current_stage_type: string;
    why_current_stage: string;
  };
  mental_state_update: {
    trust?: {
      score: number;
      progressSummary: string;
    };
    concernPoints?: Array<{
      id: string;
      concern: string;
      status: string;
      progressSummary: string;
    }>;
    keyObjections?: Array<{
      id: string;
      objection: string;
      status: string;
      progressSummary: string;
    }>;
  };
}

// ============================================================================
// Multi-Facilitator 类型（并行模式）
// ============================================================================

/**
 * 子 Facilitator 审计信息
 */
export interface SubFacilitatorAuditInfo {
  subType: 'facilitator_trust' | 'facilitator_stage' | 'facilitator_state' | 'facilitator_info_extractor' | 'facilitator_divergence';
  systemPrompt: string;
  rawResponse: string;
  parsedOutput: any;
  durationMs: number;
  model: string;
  // Token 统计
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
  // API 原始请求/响应
  apiRequestFull: any;
  apiResponseFull: any;
}

/**
 * Trust Evaluator 输出
 */
export interface TrustEvaluatorOutput {
  trust: {
    score: number;
    progressSummary: string;
  };
  durationMs: number;
  auditInfo: SubFacilitatorAuditInfo;
}

/**
 * Stage Evaluator 输出
 */
export interface StageEvaluatorOutput {
  current_stage_id: string;
  current_stage_type: MAStageType;
  why_current_stage: string;
  durationMs: number;
  auditInfo: SubFacilitatorAuditInfo;
}

/**
 * State Updater 输出
 */
export interface StateUpdaterOutput {
  // Classic 版字段
  concernPoints?: Array<{
    id: string;
    status: string;
    progressSummary: string;
  }>;
  keyObjections?: Array<{
    id: string;
    status: string;
    progressSummary: string;
  }>;
  commitment?: {
    willingnessStatus?: string;
    briefing?: string;
  };
  // H 版字段（投诉/骚扰应对）
  anger?: {
    score: number;
    progressSummary: string;
  };
  demands?: Array<{
    id: string;
    demand?: string;
    status: string;
    progressSummary: string;
  }>;
  escalations?: Array<{
    id: string;
    tactic?: string;  // 升级话术内容
    status: string;
    progressSummary: string;
  }>;
  durationMs: number;
  auditInfo: SubFacilitatorAuditInfo;
}

/**
 * Info Extractor 提取的单条信息项
 * category 由 LLM 根据角色背景动态推断（如"对方引用的临床证据"、"安全性信息"等）
 */
export interface ExtractedInfoItem {
  category: string;
  content: string;
  source: 'user' | 'assistant';
}

/**
 * Info Extractor 输出
 */
export interface InfoExtractorOutput {
  newItems: ExtractedInfoItem[];
  durationMs: number;
  auditInfo: SubFacilitatorAuditInfo;
}

/**
 * Divergence Detector 输出（LLM 分析结果，不含原话）
 */
export interface DivergenceDetectorOutput {
  hasDivergence: boolean;
  direction: string;
  degree: 'none' | 'slight' | 'moderate' | 'severe';
  reasoning: string;
  durationMs: number;
  auditInfo: SubFacilitatorAuditInfo;
}

/**
 * 累积的发散事件记录（含代码拼接的原话）
 */
export interface DivergenceLogEntry {
  turn: number;
  userText: string;
  assistantText: string;
  direction: string;
  degree: string;
}

/**
 * Multi-Facilitator 合并后的输出
 */
export interface MultiFacilitatorOutput {
  stageInfo: FacilitatorStageInfo;
  mentalStateUpdate: FacilitatorMentalStateUpdate;
  infoExtractor: InfoExtractorOutput;
  divergenceDetector: DivergenceDetectorOutput;
  timing: {
    trustMs: number;
    stageMs: number;
    stateMs: number;
    infoExtractorMs: number;
    divergenceMs: number;
    totalMs: number;
  };
  auditInfos: {
    trust: SubFacilitatorAuditInfo;
    stage: SubFacilitatorAuditInfo;
    state: SubFacilitatorAuditInfo;
    infoExtractor: SubFacilitatorAuditInfo;
    divergence: SubFacilitatorAuditInfo;
  };
}

/**
 * Multi-Facilitator 上下文（传给三个子任务）
 */
export interface MultiFacilitatorContext {
  conversationId: string;
  dialogHistory: Array<{ role: string; content: string }>;
  /** 全量对话历史文本（客户:/销售: 格式） */
  fullDialogHistoryText?: string;
  /** 最近5轮对话历史文本（客户:/销售: 格式），不满5轮则为全部 */
  recentFiveTurnsText?: string;
  currentPsychState: any;
  scene: any;
  model: string;
  /** 历史累积的提取信息（传给 Info Extractor 做去重参考） */
  accumulatedExtractedInfo?: Array<{ turn: number; items: ExtractedInfoItem[] }>;
  /** 历史累积的发散记录（传给 Divergence Detector 做上下文参考） */
  accumulatedDivergenceLog?: DivergenceLogEntry[];
}

// ============================================================================
// Customer 输入输出类型
// ============================================================================

/**
 * Customer 输入变量
 */
export interface CustomerInputVariables {
  roleName: string;           // 角色名称
  detailedBackground: string; // 详细背景信息
  timeSet: string;            // 设定时间
  stageType: MAStageType;     // 当前环节类型
  behaviorPrinciples: string; // 行为准则
  currentMentalState: string; // 当前认知状态（Markdown full）
  currentMentalStateConcise?: string; // 当前认知状态（Markdown concise）
  // 状态摘要变量（用于行为准则模板）
  // ---- Classic 版 ----
  concernStatus?: string;     // 关注点状态摘要，如 "C01: dormant, C02: stalled"
  objectionStatus?: string;   // 异议状态摘要，如 "OBJ01: unvoiced, OBJ02: voiced"
  statusSummary?: string;     // 综合状态摘要，如 "C01: dormant, OBJ01: unvoiced"
  // ---- H 版 ----
  angerScore?: string;        // 愤怒度分数，如 "75"
  demandStatus?: string;      // 核心诉求状态摘要，如 "C01: unvoiced, C02: acknowledged"
  escalationStatus?: string;  // 升级话术状态摘要，如 "E01: unvoiced, E02: used"
  // ---- Other 环节专用 ----
  stageSummary?: string;      // 当前环节概况（从 dialogProcedure 中获取）
  keyMessages?: string;       // 待传递的关键信息（格式化文本）
  current_stage_id?: string;    // 当前环节ID（如 value_demonstration_1）
  // ---- Multi-F 新增：信息提取器 + 发散判定器 ----
  extractedInfo?: string;     // 累积提取信息（格式化文本）
  divergenceLog?: string;     // 累积发散记录（格式化文本）
}

/**
 * Customer 完整输出
 */
export type CustomerEmotion = 'positive' | 'neutral' | 'negative';

export interface CustomerOutput {
  strategy: string;  // 回复策略
  content: string;   // 回复内容
  emotion?: CustomerEmotion;  // 情绪状态 (仅 classic 中文提示词)
}

// ============================================================================
// MA 对话相关类型
// ============================================================================

/**
 * MA 对话模式
 */
export type ConversationMode = 'single_agent' | 'multi_agent';

/**
 * MA 消息的 Agent 类型（用于调试）
 */
export type MessageAgentType = 'user' | 'facilitator' | 'customer';

/**
 * Agent 调用的审计信息
 */
export interface AgentAuditInfo {
  systemPrompt: string;           // 完整的系统提示词
  apiRequestFull: any;            // 完整的 API 请求参数
  apiResponseFull: any;           // 完整的 API 响应
  promptTokens: number;           // prompt tokens
  completionTokens: number;       // completion tokens
  totalTokens: number;            // 总 tokens
  responseTimeMs: number;         // 响应时间（毫秒）
}

/**
 * MA 回复结果
 */
export interface MAReplyResult {
  // Facilitator 阶段输出
  facilitatorOutput: FacilitatorOutput;
  facilitatorRawResponse: string;
  facilitatorAuditInfo: AgentAuditInfo;  // Facilitator 审计信息

  // Customer 阶段输出
  customerOutput: CustomerOutput;
  customerRawResponse: string;
  customerAuditInfo: AgentAuditInfo;     // Customer 审计信息

  // 最终输出
  finalContent: string;         // 给用户看的回复内容
  updatedMentalState: any;      // 更新后的完整认知状态

  // 使用的模型
  modelUsed: string;

  // Multi-F 模式专用字段（可选）
  multiFAuditInfos?: {
    trust: SubFacilitatorAuditInfo;
    stage: SubFacilitatorAuditInfo;
    state: SubFacilitatorAuditInfo;
    infoExtractor?: SubFacilitatorAuditInfo;
    divergence?: SubFacilitatorAuditInfo;
  } | undefined;
  multiFTiming?: {
    trustMs: number;
    stageMs: number;
    stateMs: number;
    infoExtractorMs?: number;
    divergenceMs?: number;
    totalMs: number;
  } | undefined;
}

// ============================================================================
// API 请求/响应类型
// ============================================================================

/**
 * 创建 MA 对话请求
 */
export interface CreateMAConversationRequest {
  name: string;
  sceneId: string;  // 使用 scene 而不是 task
}

/**
 * 发送 MA 消息请求
 */
export interface SendMAMessageRequest {
  content: string;
  model?: string;   // 可选指定模型
}

/**
 * 更新行为准则请求
 */
export interface UpdateBehaviorPrincipleRequest {
  principlesContent: string;
}

/**
 * 更新 MA 提示词请求
 */
export interface UpdateMAPromptRequest {
  name?: string;
  template?: string;
  variables?: string[];
  userMessage?: string | null;
}

/**
 * 创建 MA 提示词版本请求
 */
export interface CreateMAPromptVersionRequest {
  name: string;
  template: string;
  variables?: string[];
}

// ============================================================================
// MA 测试场景（残局）相关类型
// ============================================================================

/**
 * MA 对话快照
 */
export interface MAConversationSnapshot {
  conversation_id: string;
  conversation_name: string;
  
  scene: any;  // Scene 类型
  
  messages: Array<{
    id: string;
    role: 'user' | 'assistant';
    content: string;
    timestamp: string;
    parsed_info?: string;  // JSON string
    psychological_state?: string;  // JSON string
  }>;
  
  current_psychological_state: any;  // 当前认知状态
  
  conversation_model: string;
  
  snapshot_at: string;
  message_count: number;
  last_message_role: 'user' | 'assistant';
  last_message_preview: string;
}

/**
 * MA 测试场景（残局）
 */
export interface MATestScenario {
  id: string;
  name: string;
  description: string;
  tags: string[];
  
  conversation_snapshot: MAConversationSnapshot;
  
  source_conversation_id?: string;
  scene_id?: string;
  scene_name: string;
  message_count: number;
  last_message_role: 'user' | 'assistant';
  last_message_preview: string;
  
  conversation_model: string;
  
  created_at: Date;
  created_by?: string;
  last_used_at?: Date;
  use_count: number;
}

/**
 * MA 测试场景数据库行
 */
export interface MATestScenarioRow {
  id: string;
  name: string;
  description: string;
  tags: string;  // JSON string
  conversation_snapshot: string;  // JSON string
  source_conversation_id: string | null;
  scene_id: string | null;
  scene_name: string;
  message_count: number;
  last_message_role: string;
  last_message_preview: string;
  conversation_model: string;
  created_at: string;
  created_by: string | null;
  last_used_at: string | null;
  use_count: number;
}

/**
 * 创建 MA 测试场景请求
 */
export interface CreateMATestScenarioRequest {
  conversation_id: string;
  name: string;
  description: string;
  tags: string[];
}

/**
 * 更新 MA 测试场景请求
 */
export interface UpdateMATestScenarioRequest {
  name?: string;
  description?: string;
  tags?: string[];
}

/**
 * 加载 MA 残局响应
 */
export interface LoadMAScenarioResponse {
  new_conversation_id: string;
  scenario_name: string;
  snapshot: MAConversationSnapshot;
}

// ============================================================================
// MA Simulator
// ============================================================================

export interface MASimulator {
  id: string;
  name: string;
  description: string | null;
  system_prompt: string;
  model: string;
  tags: string[];
  variant: 'classic' | 'h' | null;
  sort_order: number;
  is_active: boolean;
  created_at: Date;
  updated_at: Date;
}

export interface MASimulatorRow {
  id: string;
  name: string;
  description: string | null;
  system_prompt: string;
  model: string;
  tags: string; // JSON string
  variant: string | null;
  sort_order: number;
  is_active: number;
  created_at: string;
  updated_at: string;
}

export interface CreateMASimulatorRequest {
  name: string;
  description?: string;
  system_prompt: string;
  model?: string;
  tags?: string[];
  variant?: 'classic' | 'h' | null;
}

export interface UpdateMASimulatorRequest {
  name?: string;
  description?: string | null;
  system_prompt?: string;
  model?: string;
  tags?: string[];
  variant?: 'classic' | 'h' | null;
  sort_order?: number;
  is_active?: boolean;
}

