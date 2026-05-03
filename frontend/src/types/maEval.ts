/**
 * MA Eval 前端类型定义
 */

export type MAEvalGraderType = 'conversation' | 'llm_node';

export type MALLMNodeType =
  | 'ma_simulator'
  | 'ma_facilitator_trust'
  | 'ma_facilitator_stage'
  | 'ma_facilitator_state'
  | 'ma_facilitator_info_extractor'
  | 'ma_facilitator_divergence'
  | 'ma_customer'
  | 'ma_intent_detector';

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

export type MAEvalStatus = 'pending' | 'running' | 'completed' | 'failed' | 'stopped';
export type MAEvalFacilitatorMode = 'single' | 'multi';
export type MAEvalEndingMode = 'turns' | 'natural';

export interface MAEvalDefinition {
  id: string;
  name: string;
  description: string | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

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
  scene_name?: string;
  simulator_name?: string;
  grader_ids?: string[];
}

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

export interface MAEvalTrial {
  id: string;
  run_id: string;
  task_id: string;
  trial_number: number;
  conversation_id: string | null;
  status: MAEvalStatus;
  current_turn: number;
  grading_status: string;
  error_message: string | null;
  started_at: string | null;
  completed_at: string | null;
  created_at: string;
  scene_name?: string;
  simulator_name?: string;
  max_turns?: number;
}

export interface MAEvalTrialGrade {
  id: string;
  trial_id: string;
  grader_id: string;
  grader_name_snapshot: string;
  score: number | null;
  reason: string | null;
  status: MAEvalStatus;
  error_message: string | null;
  grader_llm_system_prompt?: string | null;
  grader_llm_output?: string | null;
  created_at: string;
}
