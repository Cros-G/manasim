/**
 * ManaSim Eval 类型定义
 */

// ============================================================================
// Grader 相关类型
// ============================================================================

/**
 * Grader 类型（Phase 3 + 评估级）
 */
export type GraderType = 'conversation' | 'llm_node' | 'evaluation';

/**
 * LLM 节点类型（Phase 3）
 */
export type LLMNodeType = 
  | 'simulator'
  | 'intent_classifier'
  | 'info_extractor'
  | 'behavior_driver'
  | 'subordinate_response';

export interface ManasimEvalGrader {
  id: string;
  name: string;
  description: string | null;
  prompt_template: string;
  is_preset: boolean;
  is_active: boolean;
  grader_type: GraderType;                    // Phase 3
  applicable_node_types: LLMNodeType[] | null; // Phase 3
  created_at: string;
  updated_at: string;
}

export interface CreateGraderRequest {
  name: string;
  description?: string;
  prompt_template: string;
  grader_type?: GraderType;                   // Phase 3
  applicable_node_types?: LLMNodeType[];      // Phase 3
}

export interface UpdateGraderRequest {
  name?: string;
  description?: string;
  prompt_template?: string;
  is_active?: boolean;
  grader_type?: GraderType;                   // Phase 3
  applicable_node_types?: LLMNodeType[];      // Phase 3
}

// ============================================================================
// Eval-Grader 关联类型 (Phase 2: Eval 级 Grader)
// ============================================================================

/**
 * Eval-Grader 关联
 * 用于在 Eval 层面配置 Grader，自动应用到所有 Task
 */
export interface ManasimEvalDefinitionGrader {
  id: string;
  eval_id: string;
  grader_id: string;
  grader_name?: string;  // 关联查询时返回
  created_at: string;
}

/**
 * 添加 Eval 级 Grader 请求
 */
export interface AddEvalDefinitionGraderRequest {
  grader_ids: string[];
}

// ============================================================================
// Eval 定义相关类型
// ============================================================================

export interface ManasimEvalDefinition {
  id: string;
  name: string;
  description: string | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
  // 统计信息（列表时返回）
  task_count?: number;
  total_trials?: number;
  last_run_at?: string;
  last_run_avg_score?: number;
  last_run_status?: 'pending' | 'running' | 'completed' | 'failed' | null;
}

export interface ManasimEvalDefinitionWithTasks extends ManasimEvalDefinition {
  tasks: ManasimEvalTask[];
}

export interface CreateEvalRequest {
  name: string;
  description?: string;
}

export interface UpdateEvalRequest {
  name?: string;
  description?: string;
  is_active?: boolean;
}

// ============================================================================
// Task 相关类型
// ============================================================================

/**
 * 对话结束模式
 * - turns: 达到固定轮次后结束
 * - natural: 意图分类器检测到结束信号后结束
 */
export type EndingMode = 'turns' | 'natural';

export interface ManasimEvalTask {
  id: string;
  eval_id: string;
  scenario_id: string;
  simulator_id: string;
  max_turns: number;
  trial_count: number;
  model: string;                    // 使用的模型
  prompt_language: 'zh' | 'en';     // 提示词语言
  ending_mode: EndingMode;          // 🔥 对话结束模式
  sort_order: number;
  created_at: string;
  // 关联信息
  scenario_title?: string;
  simulator_name?: string;
  graders?: ManasimEvalGrader[];
}

export interface CreateTaskRequest {
  scenario_id: string;
  simulator_id: string;
  max_turns?: number;
  trial_count?: number;
  model?: string;                   // 使用的模型
  prompt_language?: 'zh' | 'en';    // 提示词语言
  ending_mode?: EndingMode;         // 🔥 对话结束模式
  grader_ids?: string[];
}

export interface UpdateTaskRequest {
  scenario_id?: string;
  simulator_id?: string;
  max_turns?: number;
  trial_count?: number;
  ending_mode?: EndingMode;         // 🔥 对话结束模式
  sort_order?: number;
}

// ============================================================================
// Run 相关类型
// ============================================================================

export interface ManasimEvalRun {
  id: string;
  eval_id: string;
  eval_name_snapshot: string;
  status: 'pending' | 'running' | 'completed' | 'failed';
  total_tasks: number;
  completed_tasks: number;
  total_trials: number;
  completed_trials: number;
  error_message: string | null;
  started_at: string | null;
  completed_at: string | null;
  created_at: string;
}

export interface ManasimEvalRunWithTrials extends ManasimEvalRun {
  trials: ManasimEvalTrialWithGrades[];
}

export interface RunProgress {
  id: string;
  status: 'pending' | 'running' | 'completed' | 'failed';
  total_tasks: number;
  completed_tasks: number;
  total_trials: number;
  completed_trials: number;
  error_message: string | null;
}

// ============================================================================
// Trial 相关类型
// ============================================================================

export interface ManasimEvalTrial {
  id: string;
  run_id: string;
  task_id: string;
  trial_number: number;
  conversation_id: string | null;
  status: 'pending' | 'running' | 'completed' | 'failed';
  error_message: string | null;
  started_at: string | null;
  completed_at: string | null;
  created_at: string;
  current_turn?: number;
  grading_status?: 'grading' | 'done' | null;
  // 🆕 评估结果字段
  evaluation_analysis_result?: string | null;
  evaluation_outcome_result?: string | null;
  evaluation_status?: 'pending' | 'running' | 'completed' | 'failed' | 'skipped' | null;
  evaluation_error?: string | null;
}

export interface ManasimEvalTrialWithGrades extends ManasimEvalTrial {
  grades: ManasimEvalTrialGrade[];
  node_grades?: ManasimEvalTrialNodeGrade[];  // 🔥 节点级评分
  scenario_title?: string;
  simulator_name?: string;
  max_turns?: number;
  current_turn?: number;
  grading_status?: 'grading' | 'done' | null;
  // 🔥 业务过程 LLM 调用汇总
  llm_calls_summary?: {
    totalCalls: number;
    totalPromptTokens: number;
    totalCompletionTokens: number;
    totalDurationMs: number;
  };
}

// TMI 状态（数值式）
export interface NumericTMIState {
  trust: number;
  mindset: number;
  interest: number;
}

// TMI 状态快照（AI 下属消息附带）
export interface MessageCognitiveState {
  trust?: { score?: number; reason?: string; level?: number; summary?: string };
  mindset?: { score?: number; reason?: string; level?: number; summary?: string };
  interest?: { score?: number; reason?: string; level?: number; summary?: string };
  history_info?: string[];
}

// Facilitator 输出（AI 下属消息附带）
export interface MessageFacilitatorOutput {
  tmi_behavior_driver?: {
    tmi_update?: {
      trust?: { score?: number; reason?: string };
      mindset?: { score?: number; reason?: string };
      interest?: { score?: number; reason?: string };
    };
  };
  info_extractor?: {
    new_info?: string[];
  };
  timing?: {
    total_ms?: number;
  };
}

// Trial 详情中的消息
export interface TrialMessage {
  id: string;
  role: 'user' | 'assistant' | 'simulator';
  content: string;
  cognitive_state?: MessageCognitiveState;
  facilitator_output?: MessageFacilitatorOutput;
  timestamp: string;
}

// LLM 调用记录（从审计日志获取）
export interface LLMCallRecord {
  id: string;
  node_type: string;
  node_type_display: string;
  system_prompt: string;
  user_message: string;
  llm_output: string;
  model_used: string;
  prompt_tokens?: number;
  completion_tokens?: number;
  total_tokens?: number;
  duration_ms?: number;
  prompt_id?: string;
  prompt_name?: string;
  created_at: string;
}

// Trial 详情（包含对话历史）
export interface ManasimEvalTrialDetail extends ManasimEvalTrialWithGrades {
  messages: TrialMessage[];
  llm_calls?: LLMCallRecord[];  // 🔥 扩展 2: LLM 调用记录
  node_grades?: any[];           // 节点级评分
}

// ============================================================================
// Grade 相关类型
// ============================================================================

export interface ManasimEvalTrialGrade {
  id: string;
  trial_id: string;
  grader_id: string;
  grader_name_snapshot: string;
  grader_type: 'conversation' | 'llm_node' | 'evaluation';  // 🔥 区分对话级/节点级/评估级
  score: number | null;
  reason: string | null;
  status: 'pending' | 'running' | 'completed' | 'failed';
  error_message: string | null;
  model_used: string | null;
  prompt_tokens: number;
  completion_tokens: number;
  duration_ms: number;
  created_at: string;
  // 🔥 Grader LLM 调用记录
  grader_llm_system_prompt?: string | null;
  grader_llm_user_message?: string | null;
  grader_llm_output?: string | null;
}

// ============================================================================
// 导出相关类型
// ============================================================================

export interface ExportedRunReport {
  eval_name: string;
  status: string;
  total_tasks: number;
  completed_tasks: number;
  total_trials: number;
  completed_trials: number;
  started_at: string | null;
  completed_at: string | null;
  duration_minutes: number | null;
  summary: {
    overall_average: number;
    pass_rate: number;
    average_scores: Record<string, number>;
    score_ranges: Record<string, { min: number; max: number }>;
  };
  trials: Array<{
    trial_number: number;
    scenario: string;
    simulator: string;
    status: string;
    conversation_id: string | null;
    grades: Array<{
      grader: string;
      score: number | null;
      reason: string | null;
      model: string | null;
      duration_ms: number;
    }>;
  }>;
  exported_at: string;
}

export interface ExportedEvalDefinition {
  version: string;
  name: string;
  description: string | null;
  tasks: Array<{
    scenario_id: string;
    simulator_id: string;
    max_turns: number;
    trial_count: number;
    grader_ids: string[];
  }>;
  exported_at: string;
}

export interface ImportEvalRequest {
  version?: string;
  name: string;
  description?: string;
  tasks: Array<{
    scenario_id: string;
    simulator_id: string;
    max_turns?: number;
    trial_count?: number;
    grader_ids?: string[];
  }>;
}

// ============================================================================
// 统计相关类型
// ============================================================================

export interface GraderStats {
  average: number;
  min: number;
  max: number;
  count: number;
}

export interface RunStatistics {
  graderStats: Record<string, GraderStats>;
  overallAverage: number;
  passRate: number;
}

// ============================================================================
// Phase 3: LLM 节点级 Grading 类型
// ============================================================================

/**
 * LLM 调用记录
 */
export interface ManasimEvalTrialLLMCall {
  id: string;
  trial_id: string;
  turn_number: number;
  node_type: LLMNodeType;
  system_prompt: string;
  user_message: string;
  llm_output: string;
  model_used: string | null;
  prompt_tokens: number | null;
  completion_tokens: number | null;
  duration_ms: number | null;
  created_at: string;
}

/**
 * 节点级评分结果
 */
export interface ManasimEvalTrialNodeGrade {
  id: string;
  trial_id: string;
  llm_call_id: string;
  grader_id: string;
  grader_name_snapshot: string | null;
  node_type: LLMNodeType;
  turn_number: number;
  score: number | null;
  reason: string | null;
  status: 'pending' | 'running' | 'completed' | 'failed';
  error_message: string | null;
  created_at: string;
}

/**
 * 节点级 Grader 变量集
 */
export interface NodeGraderVariables {
  node_type: string;
  turn_number: number;
  llm_system_prompt: string;
  llm_user_message: string;
  llm_output: string;
  dialog_history: string;
  current_user_message: string;
  scenario_title: string;
  scenario_background: string;
}

// ============================================================================
// 🔥 智能诊断相关类型
// ============================================================================

/**
 * 诊断器类型
 */
export type DiagnoserType = 'conversation' | 'analysis' | 'outcome' | 'scenario';

/**
 * 诊断器
 */
export interface Diagnoser {
  id: string;
  name: string;
  diagnoser_type: DiagnoserType;
  description: string | null;
  target_prompts: string[];
  system_prompt: string;
  user_message_template: string;
  variables: string[];
  is_preset: boolean;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

/**
 * 诊断结果
 */
export interface DiagnosisResult {
  id?: string;                  // 诊断报告 ID
  trial_id?: string;            // 关联的 Trial ID
  grade_id?: string;            // 关联的 Grade ID
  diagnoser_id?: string;        // 🆕 使用的诊断器 ID
  diagnoser_type?: string;      // 🆕 诊断器类型
  problem_summary: string;      // 问题概要
  root_cause: string;           // 根本原因分析
  problematic_turns: number[];  // 问题轮次
  problematic_nodes: string[];  // 问题节点类型
  suggestions: string[];        // 改进建议
  evidence: string;             // 证据/依据
  raw_analysis?: string;        // 原始分析文本
  // 🔥 LLM 调用原始输入输出
  llm_input: {
    system_prompt: string;
    user_message: string;
  };
  llm_output: string;
  model_used?: string;          // 使用的模型
  created_at?: string;          // 创建时间
}

