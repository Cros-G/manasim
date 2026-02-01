/**
 * ManaSim Evaluation 类型定义
 * 
 * 用于自动化、规模化、标准化的端到端评估系统
 */

// ============================================================================
// 状态枚举
// ============================================================================

/**
 * 执行状态
 */
export type EvalStatus = 'pending' | 'running' | 'completed' | 'failed';

// ============================================================================
// Grader 类型
// ============================================================================

/**
 * Grader 类型（Phase 3）
 * - conversation: 对话级 Grader，评估整个对话
 * - llm_node: 节点级 Grader，评估单个 LLM 调用
 */
export type GraderType = 'conversation' | 'llm_node';

/**
 * LLM 节点类型
 */
export type LLMNodeType = 
  | 'simulator'           // Simulator 生成领导者发言
  | 'intent_classifier'   // 意图分类器
  | 'info_extractor'      // 信息提取器
  | 'behavior_driver'     // TMI 行为驱动
  | 'subordinate_response'; // 下属回复

/**
 * Grader 定义（评分器）
 * 本质是一个提示词模板，可引用 Task 变量
 */
export interface ManasimEvalGrader {
  id: string;
  name: string;
  description: string | null;
  prompt_template: string;
  is_preset: boolean;
  is_active: boolean;
  grader_type: GraderType;                    // Phase 3: Grader 类型
  applicable_node_types: LLMNodeType[] | null; // Phase 3: 适用的节点类型（仅 llm_node 有效）
  created_at: Date;
  updated_at: Date;
}

/**
 * Grader 数据库行
 */
export interface ManasimEvalGraderRow {
  id: string;
  name: string;
  description: string | null;
  prompt_template: string;
  is_preset: number;
  is_active: number;
  grader_type: string;                        // Phase 3
  applicable_node_types: string | null;       // Phase 3: JSON 字符串
  created_at: string;
  updated_at: string;
}

/**
 * 创建 Grader 请求
 */
export interface CreateEvalGraderRequest {
  name: string;
  description?: string;
  prompt_template: string;
  grader_type?: GraderType;                   // Phase 3
  applicable_node_types?: LLMNodeType[];      // Phase 3
}

/**
 * 更新 Grader 请求
 */
export interface UpdateEvalGraderRequest {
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
  created_at: Date;
}

/**
 * Eval-Grader 关联数据库行
 */
export interface ManasimEvalDefinitionGraderRow {
  id: string;
  eval_id: string;
  grader_id: string;
  created_at: string;
}

/**
 * 添加 Eval 级 Grader 请求
 */
export interface AddEvalDefinitionGraderRequest {
  grader_ids: string[];
}

// ============================================================================
// Eval 定义类型
// ============================================================================

/**
 * Eval 定义
 * 一个 Eval 包含多个 Task
 */
export interface ManasimEvalDefinition {
  id: string;
  name: string;
  description: string | null;
  is_active: boolean;
  created_at: Date;
  updated_at: Date;
}

/**
 * Eval 定义数据库行
 */
export interface ManasimEvalDefinitionRow {
  id: string;
  name: string;
  description: string | null;
  is_active: number;
  created_at: string;
  updated_at: string;
}

/**
 * Eval 定义（含 Tasks）
 */
export interface ManasimEvalDefinitionWithTasks extends ManasimEvalDefinition {
  tasks: ManasimEvalTaskWithGraders[];
}

/**
 * 创建 Eval 请求
 */
export interface CreateEvalDefinitionRequest {
  name: string;
  description?: string;
}

/**
 * 更新 Eval 请求
 */
export interface UpdateEvalDefinitionRequest {
  name?: string;
  description?: string;
  is_active?: boolean;
}

// ============================================================================
// Task 类型
// ============================================================================

/**
 * 对话结束模式
 * - turns: 达到固定轮次后结束
 * - natural: 意图分类器检测到结束信号后结束
 */
export type EndingMode = 'turns' | 'natural';

/**
 * Task 定义
 * 一个 Task = 场景 + Simulator + 配置
 */
export interface ManasimEvalTask {
  id: string;
  eval_id: string;
  scenario_id: string;
  simulator_id: string;
  max_turns: number;
  trial_count: number;
  model: string;                      // 使用的模型
  prompt_language: 'zh' | 'en';       // 提示词语言
  ending_mode: EndingMode;            // 🔥 结束模式
  sort_order: number;
  created_at: Date;
}

/**
 * Task 数据库行
 */
export interface ManasimEvalTaskRow {
  id: string;
  eval_id: string;
  scenario_id: string;
  simulator_id: string;
  max_turns: number;
  trial_count: number;
  model: string;
  prompt_language: string;
  ending_mode: string;                // 🔥 结束模式
  sort_order: number;
  created_at: string;
}

/**
 * Task（含场景和 Simulator 信息）
 */
export interface ManasimEvalTaskWithDetails extends ManasimEvalTask {
  scenario_title: string;
  simulator_name: string;
}

/**
 * Task（含 Graders）
 */
export interface ManasimEvalTaskWithGraders extends ManasimEvalTaskWithDetails {
  graders: ManasimEvalGrader[];
}

/**
 * 创建 Task 请求
 */
export interface CreateEvalTaskRequest {
  scenario_id: string;
  simulator_id: string;
  max_turns?: number;
  trial_count?: number;
  model?: string;                     // 使用的模型
  prompt_language?: 'zh' | 'en';      // 提示词语言
  ending_mode?: EndingMode;           // 🔥 结束模式
  grader_ids?: string[];
}

/**
 * 更新 Task 请求
 */
export interface UpdateEvalTaskRequest {
  scenario_id?: string;
  simulator_id?: string;
  max_turns?: number;
  trial_count?: number;
  model?: string;
  prompt_language?: 'zh' | 'en';
  ending_mode?: EndingMode;           // 🔥 结束模式
  sort_order?: number;
}

/**
 * 更新 Task Graders 请求
 */
export interface UpdateTaskGradersRequest {
  grader_ids: string[];
}

// ============================================================================
// Task-Grader 关联类型
// ============================================================================

/**
 * Task-Grader 关联
 */
export interface ManasimEvalTaskGrader {
  id: string;
  task_id: string;
  grader_id: string;
  sort_order: number;
  created_at: Date;
}

/**
 * Task-Grader 关联数据库行
 */
export interface ManasimEvalTaskGraderRow {
  id: string;
  task_id: string;
  grader_id: string;
  sort_order: number;
  created_at: string;
}

// ============================================================================
// Eval Run 类型（执行记录）
// ============================================================================

/**
 * Eval 执行记录
 */
export interface ManasimEvalRun {
  id: string;
  eval_id: string;
  eval_name_snapshot: string;
  status: EvalStatus;
  total_tasks: number;
  completed_tasks: number;
  total_trials: number;
  completed_trials: number;
  error_message: string | null;
  started_at: Date | null;
  completed_at: Date | null;
  created_at: Date;
}

/**
 * Eval Run 数据库行
 */
export interface ManasimEvalRunRow {
  id: string;
  eval_id: string;
  eval_name_snapshot: string;
  status: string;
  total_tasks: number;
  completed_tasks: number;
  total_trials: number;
  completed_trials: number;
  error_message: string | null;
  started_at: string | null;
  completed_at: string | null;
  created_at: string;
}

/**
 * Eval Run（含 Trials）
 */
export interface ManasimEvalRunWithTrials extends ManasimEvalRun {
  trials: ManasimEvalTrialWithGrades[];
}

/**
 * Eval Run 进度信息
 */
export interface EvalRunProgress {
  id: string;
  status: EvalStatus;
  total_tasks: number;
  completed_tasks: number;
  total_trials: number;
  completed_trials: number;
  error_message: string | null;
}

// ============================================================================
// Trial 类型
// ============================================================================

/**
 * Trial 执行记录
 */
export interface ManasimEvalTrial {
  id: string;
  run_id: string;
  task_id: string;
  trial_number: number;
  conversation_id: string | null;
  status: EvalStatus;
  error_message: string | null;
  started_at: Date | null;
  completed_at: Date | null;
  created_at: Date;
  current_turn?: number;
  grading_status?: 'grading' | 'done' | null;
  // 🆕 评估结果字段
  evaluation_analysis_result?: string | null;
  evaluation_outcome_result?: string | null;
  evaluation_status?: 'pending' | 'running' | 'completed' | 'failed' | 'skipped' | null;
  evaluation_error?: string | null;
}

/**
 * Trial 数据库行
 */
export interface ManasimEvalTrialRow {
  id: string;
  run_id: string;
  task_id: string;
  trial_number: number;
  conversation_id: string | null;
  status: string;
  error_message: string | null;
  started_at: string | null;
  completed_at: string | null;
  created_at: string;
  current_turn?: number;
  grading_status?: string | null;
  // 🆕 评估结果字段
  evaluation_analysis_result?: string | null;
  evaluation_outcome_result?: string | null;
  evaluation_status?: string | null;
  evaluation_error?: string | null;
}

/**
 * Trial（含 Task 信息）
 */
export interface ManasimEvalTrialWithTask extends ManasimEvalTrial {
  scenario_title: string;
  simulator_name: string;
  max_turns: number;
}

/**
 * Trial（含 Grades）
 */
export interface ManasimEvalTrialWithGrades extends ManasimEvalTrialWithTask {
  grades: ManasimEvalTrialGrade[];
}

// ============================================================================
// Grade 类型
// ============================================================================

/**
 * Trial 评分记录
 */
export interface ManasimEvalTrialGrade {
  id: string;
  trial_id: string;
  grader_id: string | null;
  grader_name_snapshot: string;
  grader_type: GraderType;                    // 🔥 区分对话级/评估级
  score: number | null;
  reason: string | null;
  status: EvalStatus;
  error_message: string | null;
  model_used: string | null;
  prompt_tokens: number;
  completion_tokens: number;
  duration_ms: number;
  created_at: Date;
  // 🔥 Grader LLM 调用记录
  grader_llm_system_prompt: string | null;
  grader_llm_user_message: string | null;
  grader_llm_output: string | null;
}

/**
 * Grade 数据库行
 */
export interface ManasimEvalTrialGradeRow {
  id: string;
  trial_id: string;
  grader_id: string | null;
  grader_name_snapshot: string;
  grader_type: string;                        // 🔥 区分对话级/评估级
  score: number | null;
  reason: string | null;
  status: string;
  error_message: string | null;
  model_used: string | null;
  prompt_tokens: number;
  completion_tokens: number;
  duration_ms: number;
  created_at: string;
  // 🔥 Grader LLM 调用记录
  grader_llm_system_prompt: string | null;
  grader_llm_user_message: string | null;
  grader_llm_output: string | null;
}

/**
 * Grader 评分输出（LLM 返回格式）
 */
export interface GraderOutput {
  score: number;   // 1-5
  reason: string;  // 评分理由
}

// ============================================================================
// Grader 模板变量
// ============================================================================

/**
 * Grader 模板可用变量
 */
export interface GraderTemplateVariables {
  // 场景信息
  scenario_title: string;
  scenario_background: string;
  background_thirdperson: string;   // 🔥 场景背景（第三人称）
  learner_goal: string;
  key_points: string;
  // 角色信息（完整版）
  partner_name: string;
  partner_bio: string;
  bio: string;                      // 🔥 partner_bio 的别名
  first_line: string;
  hidden_info: string;
  name: string;                     // 🔥 角色姓名
  age: string;                      // 🔥 角色年龄
  position: string;                 // 🔥 角色职位
  career_length: string;            // 🔥 从业年限
  tenure: string;                   // 🔥 任期
  // 对话数据
  dialog_history: string;
  turn_count: number;
  final_tmi_state: string;
  numeric_tmi_definition: string;
  // 其他
  simulator_name: string;
}

// ============================================================================
// 执行请求类型
// ============================================================================

/**
 * 执行 Eval 请求
 */
export interface RunEvalRequest {
  // 可以在这里添加执行时的可选参数
  model?: string;
}

/**
 * 执行 Eval 响应
 */
export interface RunEvalResponse {
  run_id: string;
  status: EvalStatus;
  total_tasks: number;
  total_trials: number;
}

// ============================================================================
// 导出类型
// ============================================================================

/**
 * 导出 Eval 定义
 */
export interface ExportEvalDefinition {
  eval: ManasimEvalDefinition;
  tasks: {
    scenario_id: string;
    simulator_id: string;
    max_turns: number;
    trial_count: number;
    grader_ids: string[];
  }[];
  graders: ManasimEvalGrader[];
}

/**
 * 导出 Run 报告
 */
export interface ExportRunReport {
  run: ManasimEvalRun;
  eval_name: string;
  tasks: {
    scenario_title: string;
    simulator_name: string;
    trials: {
      trial_number: number;
      grades: {
        grader_name: string;
        score: number | null;
        reason: string | null;
      }[];
    }[];
  }[];
  summary: {
    total_trials: number;
    completed_trials: number;
    average_scores: Record<string, number>;  // grader_name -> average score
    pass_rate: number;  // 分数 >= 4 的比例
  };
}

// ============================================================================
// 统计类型
// ============================================================================

/**
 * Grader 统计信息
 */
export interface GraderStats {
  grader_name: string;
  average_score: number;
  max_score: number;
  min_score: number;
  count: number;
}

/**
 * Task 统计信息
 */
export interface TaskStats {
  task_id: string;
  scenario_title: string;
  simulator_name: string;
  trial_count: number;
  completed_count: number;
  grader_stats: GraderStats[];
}

/**
 * Run 统计信息
 */
export interface RunStats {
  run_id: string;
  eval_name: string;
  status: EvalStatus;
  total_tasks: number;
  completed_tasks: number;
  total_trials: number;
  completed_trials: number;
  overall_average_score: number;
  pass_rate: number;
  grader_stats: GraderStats[];
  task_stats: TaskStats[];
  duration_seconds: number;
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
  created_at: Date;
}

/**
 * LLM 调用记录数据库行
 */
export interface ManasimEvalTrialLLMCallRow {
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
  status: EvalStatus;
  error_message: string | null;
  model_used: string | null;
  prompt_tokens: number | null;
  completion_tokens: number | null;
  duration_ms: number | null;
  created_at: Date;
}

/**
 * 节点级评分结果数据库行
 */
export interface ManasimEvalTrialNodeGradeRow {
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
  created_at: string;
}

/**
 * 节点级 Grader 变量集
 */
export interface NodeGraderVariables {
  // 节点信息
  node_type: string;
  turn_number: number;
  
  // LLM 输入输出（核心，支持两种写法）
  llm_system_prompt: string;
  system_prompt: string;      // 别名，兼容旧模板
  llm_user_message: string;
  user_message: string;       // 别名，兼容旧模板
  llm_output: string;
  
  // 🔥 对话上下文（修正后的语义）
  dialog_history: string;              // 截至当前轮之前的对话（不含当前轮）
  current_leader_message: string;      // 当前轮领导说的话
  current_assistant_message: string;   // 当前轮 AI 下属说的话
  
  // 场景信息（完整）
  scenario_title: string;
  scenario_background: string;
  background_thirdperson: string;
  learner_goal: string;
  key_points: string;
  
  // 角色信息（完整）
  partner_name: string;
  partner_bio: string;
  bio: string;                // 别名
  first_line: string;
  hidden_info: string;
  name: string;
  age: string;
  position: string;
  career_length: string;
  tenure: string;
}

