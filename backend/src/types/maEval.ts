/**
 * MA Eval 类型定义
 *
 * Multi-Agent 模块的自动化评估系统。
 * 与 ManaSim Eval 结构相似但完全独立（不同的角色、变量、节点类型）。
 */

// ============================================================================
// 枚举与常量
// ============================================================================

export type MAEvalStatus = 'pending' | 'running' | 'completed' | 'failed' | 'stopped';

export type MAEvalGraderType = 'conversation' | 'llm_node';

export type MAEvalFacilitatorMode = 'single' | 'multi';

export type MAEvalEndingMode = 'turns' | 'natural';

export type MAEvalGradingStatus = 'pending' | 'grading' | 'done' | 'failed';

export type MALLMNodeType =
  | 'ma_simulator'
  | 'ma_facilitator_trust'
  | 'ma_facilitator_stage'
  | 'ma_facilitator_state'
  | 'ma_facilitator_info_extractor'
  | 'ma_facilitator_divergence'
  | 'ma_customer'
  | 'ma_intent_detector';

// ============================================================================
// Grader
// ============================================================================

export interface MAEvalGrader {
  id: string;
  name: string;
  description: string | null;
  prompt_template: string;
  grader_type: MAEvalGraderType;
  applicable_node_types: MALLMNodeType[] | null;
  is_preset: boolean;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface MAEvalGraderRow {
  id: string;
  name: string;
  description: string | null;
  prompt_template: string;
  grader_type: string;
  applicable_node_types: string | null;
  is_preset: number;
  is_active: number;
  created_at: string;
  updated_at: string;
}

export interface CreateMAEvalGraderRequest {
  name: string;
  description?: string;
  prompt_template: string;
  grader_type?: MAEvalGraderType;
  applicable_node_types?: MALLMNodeType[];
}

export interface UpdateMAEvalGraderRequest {
  name?: string;
  description?: string;
  prompt_template?: string;
  is_active?: boolean;
  grader_type?: MAEvalGraderType;
  applicable_node_types?: MALLMNodeType[];
}

// ============================================================================
// Eval Definition
// ============================================================================

export interface MAEvalDefinition {
  id: string;
  name: string;
  description: string | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface MAEvalDefinitionRow {
  id: string;
  name: string;
  description: string | null;
  is_active: number;
  created_at: string;
  updated_at: string;
}

export interface MAEvalDefinitionWithTasks extends MAEvalDefinition {
  tasks: MAEvalTaskWithDetails[];
  grader_ids: string[];
}

export interface CreateMAEvalDefinitionRequest {
  name: string;
  description?: string;
}

export interface UpdateMAEvalDefinitionRequest {
  name?: string;
  description?: string;
  is_active?: boolean;
}

// ============================================================================
// Task
// ============================================================================

export interface MAEvalTask {
  id: string;
  eval_id: string;
  scene_id: string;
  simulator_id: string;
  max_turns: number;
  trial_count: number;
  model: string;
  facilitator_mode: MAEvalFacilitatorMode;
  ending_mode: MAEvalEndingMode;
  sort_order: number;
  created_at: string;
}

export interface MAEvalTaskRow {
  id: string;
  eval_id: string;
  scene_id: string;
  simulator_id: string;
  max_turns: number;
  trial_count: number;
  model: string;
  facilitator_mode: string;
  ending_mode: string;
  sort_order: number;
  created_at: string;
}

export interface MAEvalTaskWithDetails extends MAEvalTask {
  scene_name: string;
  simulator_name: string;
  grader_ids: string[];
  node_grader_configs: MAEvalNodeGraderConfig[];
}

export interface MAEvalNodeGraderConfig {
  grader_id: string;
  node_type: MALLMNodeType;
}

export interface CreateMAEvalTaskRequest {
  scene_id: string;
  simulator_id: string;
  max_turns?: number;
  trial_count?: number;
  model?: string;
  facilitator_mode?: MAEvalFacilitatorMode;
  ending_mode?: MAEvalEndingMode;
  grader_ids?: string[];
  node_grader_configs?: MAEvalNodeGraderConfig[];
}

export interface UpdateMAEvalTaskRequest {
  scene_id?: string;
  simulator_id?: string;
  max_turns?: number;
  trial_count?: number;
  model?: string;
  facilitator_mode?: MAEvalFacilitatorMode;
  ending_mode?: MAEvalEndingMode;
  sort_order?: number;
}

// ============================================================================
// Run
// ============================================================================

export interface MAEvalRun {
  id: string;
  eval_id: string;
  eval_name_snapshot: string;
  status: MAEvalStatus;
  total_trials: number;
  completed_trials: number;
  error_message: string | null;
  started_at: string | null;
  completed_at: string | null;
  created_at: string;
}

export interface MAEvalRunRow {
  id: string;
  eval_id: string;
  eval_name_snapshot: string;
  status: string;
  total_trials: number;
  completed_trials: number;
  error_message: string | null;
  started_at: string | null;
  completed_at: string | null;
  created_at: string;
}

export interface MAEvalRunProgress {
  id: string;
  status: MAEvalStatus;
  total_trials: number;
  completed_trials: number;
  error_message: string | null;
}

// ============================================================================
// Trial
// ============================================================================

export interface MAEvalTrial {
  id: string;
  run_id: string;
  task_id: string;
  trial_number: number;
  conversation_id: string | null;
  status: MAEvalStatus;
  current_turn: number;
  grading_status: MAEvalGradingStatus;
  error_message: string | null;
  started_at: string | null;
  completed_at: string | null;
  created_at: string;
}

export interface MAEvalTrialRow {
  id: string;
  run_id: string;
  task_id: string;
  trial_number: number;
  conversation_id: string | null;
  status: string;
  current_turn: number;
  grading_status: string;
  error_message: string | null;
  started_at: string | null;
  completed_at: string | null;
  created_at: string;
}

export interface MAEvalTrialWithTask extends MAEvalTrial {
  scene_name: string;
  simulator_name: string;
  max_turns: number;
}

export interface MAEvalTrialWithGrades extends MAEvalTrialWithTask {
  grades: MAEvalTrialGrade[];
}

// ============================================================================
// Trial Grade（对话级评分）
// ============================================================================

export interface MAEvalTrialGrade {
  id: string;
  trial_id: string;
  grader_id: string;
  grader_name_snapshot: string;
  score: number | null;
  reason: string | null;
  status: MAEvalStatus;
  error_message: string | null;
  model_used: string | null;
  prompt_tokens: number;
  completion_tokens: number;
  duration_ms: number;
  grader_llm_system_prompt: string | null;
  grader_llm_user_message: string | null;
  grader_llm_output: string | null;
  created_at: string;
}

export interface MAEvalTrialGradeRow {
  id: string;
  trial_id: string;
  grader_id: string;
  grader_name_snapshot: string;
  score: number | null;
  reason: string | null;
  status: string;
  error_message: string | null;
  model_used: string | null;
  prompt_tokens: number;
  completion_tokens: number;
  duration_ms: number;
  grader_llm_system_prompt: string | null;
  grader_llm_user_message: string | null;
  grader_llm_output: string | null;
  created_at: string;
}

// ============================================================================
// Trial LLM Call（每轮 LLM 调用记录）
// ============================================================================

export interface MAEvalTrialLLMCall {
  id: string;
  trial_id: string;
  turn_number: number;
  node_type: MALLMNodeType;
  system_prompt: string;
  user_message: string;
  llm_output: string;
  model_used: string | null;
  prompt_tokens: number | null;
  completion_tokens: number | null;
  duration_ms: number | null;
  created_at: string;
}

export interface MAEvalTrialLLMCallRow {
  id: string;
  trial_id: string;
  turn_number: number;
  node_type: string;
  system_prompt: string;
  user_message: string;
  llm_output: string;
  model_used: string | null;
  prompt_tokens: number | null;
  completion_tokens: number | null;
  duration_ms: number | null;
  created_at: string;
}

// ============================================================================
// Trial Node Grade（节点级评分）
// ============================================================================

export interface MAEvalTrialNodeGrade {
  id: string;
  trial_id: string;
  llm_call_id: string;
  grader_id: string;
  grader_name_snapshot: string | null;
  node_type: MALLMNodeType;
  turn_number: number;
  score: number | null;
  reason: string | null;
  status: MAEvalStatus;
  error_message: string | null;
  model_used: string | null;
  prompt_tokens: number | null;
  completion_tokens: number | null;
  duration_ms: number | null;
  grader_prompt: string | null;
  grader_output: string | null;
  created_at: string;
}

export interface MAEvalTrialNodeGradeRow {
  id: string;
  trial_id: string;
  llm_call_id: string;
  grader_id: string;
  grader_name_snapshot: string | null;
  node_type: string;
  turn_number: number;
  score: number | null;
  reason: string | null;
  status: string;
  error_message: string | null;
  model_used: string | null;
  prompt_tokens: number | null;
  completion_tokens: number | null;
  duration_ms: number | null;
  grader_prompt: string | null;
  grader_output: string | null;
  created_at: string;
}

// ============================================================================
// Grader 变量
// ============================================================================

export interface MAEvalConversationGraderVariables {
  scene_name: string;
  role_name: string;
  role_info: string;
  visit_goal: string;
  key_messages: string;
  objection_qa: string;
  variant: string;
  dialog_history: string;
  turn_count: string;
  psychological_state: string;
  extracted_info: string;
  divergence_log: string;
  concern_status: string;
  objection_status: string;
  trust_level: string;
  final_stage: string;
  commitment_status: string;
  simulator_name: string;
  simulator_description: string;
  ending_reason: string;
  facilitator_mode: string;
}

export interface MAEvalNodeGraderVariables extends MAEvalConversationGraderVariables {
  node_type: string;
  system_prompt: string;
  user_message: string;
  llm_output: string;
  turn_number: string;
}

// ============================================================================
// Grader 输出
// ============================================================================

export interface MAEvalGraderOutput {
  score: number;
  reason: string;
}

// ============================================================================
// 导出
// ============================================================================

export interface MAEvalRunExport {
  run: MAEvalRun;
  eval_name: string;
  tasks: {
    scene_name: string;
    simulator_name: string;
    trials: {
      trial_number: number;
      conversation_id: string | null;
      status: string;
      turn_count: number;
      grades: {
        grader_name: string;
        score: number | null;
        reason: string | null;
      }[];
      conversation_history?: string;
    }[];
  }[];
  summary: {
    total_trials: number;
    completed_trials: number;
    average_scores: Record<string, number>;
    pass_rate: number;
  };
}

// ============================================================================
// 统计
// ============================================================================

export interface MAEvalGraderStats {
  grader_name: string;
  average_score: number;
  max_score: number;
  min_score: number;
  count: number;
  pass_rate: number;
}

export interface MAEvalRunStats {
  run_id: string;
  eval_name: string;
  status: MAEvalStatus;
  total_trials: number;
  completed_trials: number;
  overall_average_score: number;
  pass_rate: number;
  grader_stats: MAEvalGraderStats[];
  duration_seconds: number;
}
