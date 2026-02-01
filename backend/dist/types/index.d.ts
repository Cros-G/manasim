export interface StageDetail {
    stage_name?: string;
    stage_code?: string;
    stage_summary?: string;
    环节名称?: string;
    环节编码?: string;
    环节概括?: string;
}
export interface Scene {
    id: string;
    name: string;
    description: string;
    mode: 'phases' | 'goals' | 'freeform';
    variant?: 'classic' | 'h';
    created_at: Date;
    updated_at: Date;
    roleInfo?: string;
    roleName?: string;
    visitGoal?: string;
    time?: string;
    keyMessages?: string[] | KeyMessage[];
    objectionQA?: ObjectionQAPair[] | ObjectionQA[];
    evaluationStandard?: EvaluationStandardConfig;
    scriptInfo?: ScriptInfo | undefined;
    dialog_procedure?: string;
    stage_details?: StageDetail[];
    ending_sign?: string;
    process_overview_generated?: boolean;
    process_overview_generated_at?: Date;
    scriptStatus?: 'pending' | 'generating' | 'completed' | 'failed';
    scriptGeneratedAt?: Date;
    phases?: ScenePhase[];
    goals?: SceneGoal[];
    freeform?: SceneFreeform;
}
export interface KeyMessage {
    id: string;
    content: string;
    semanticPoints: string[];
}
export interface ObjectionQA {
    id: string;
    question: string;
    answer: string;
    answerSemanticPoints: string[];
}
export interface EvaluationStandardConfig {
    standard_id: string;
    standard_name: string;
    sections: EvaluationSectionConfig[];
}
export interface EvaluationSectionConfig {
    section_id: string;
    section_name: string;
    section_type: SectionType;
    section_weight: number;
    order_index: number;
    referenced_messages?: string[];
    evaluation_mode?: EvaluationMode;
    referenced_objections?: string[];
    scoring_points: ScoringPointConfig[];
}
export interface ScoringPointConfig {
    point_id: string;
    point_name: string;
    point_description: string;
    point_weight: number;
    order_index: number;
}
export type EvaluationMode = 'overall' | 'individual';
export interface ObjectionQAPair {
    question: string;
    answer: string;
}
export interface ScriptInfo {
    concernPoints: ScriptConcernPoint[];
    keyObjections: ScriptKeyObjection[];
}
export interface ScriptConcernPoint {
    id: string;
    concern: string;
    reason: string;
    interestPoint: string;
}
export interface ScriptKeyObjection {
    id: string;
    objection: string;
    solutionPath: string;
    linkedTo: string[];
}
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
export interface SceneGoal {
    id: string;
    scene_id: string;
    name: string;
    achievement_condition: string;
    order_index: number;
    created_at: Date;
}
export interface SceneFreeform {
    id: string;
    scene_id: string;
    content: string;
    created_at: Date;
    updated_at: Date;
}
export interface StageState {
    currentStage: 'opening' | 'probing' | 'demonstrating' | 'objection handling' | 'closing' | 'ending';
    why_current_stage: string;
    principles: string;
}
export interface PsychologicalState {
    stage?: StageState;
    customerState?: CustomerState;
    currentStage?: 'opening' | 'probing' | 'demonstrating' | 'objection handling' | 'closing' | 'ending';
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
    status: 'unvoiced' | 'voiced' | 'mitigated' | 'resolved' | 'reinforced';
    linkedTo: string[];
    progressSummary: string;
}
export interface CommitmentState {
    willingnessStatus: 'resistant' | 'passive' | 'considering' | 'intending' | '';
    briefing: string;
}
export interface LegacyProgressStatus {
    status?: string;
    '当前状态编号'?: string;
    '当前状态名称'?: string;
    [key: string]: any;
}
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
export interface PsychologicalStateUpdate {
    stage?: Partial<StageState>;
    customerState?: Partial<CustomerState>;
    currentStage?: 'opening' | 'probing' | 'demonstrating' | 'objection handling' | 'closing' | 'ending';
    trust?: TrustState;
    concernPoints?: ConcernPoint[];
    keyObjections?: KeyObjection[];
    commitment?: CommitmentState;
}
export type ProgressStatus = LegacyProgressStatus;
export type KeyPointsUpdate = LegacyKeyPointsUpdate;
export interface ParsedAIResponse {
    psychologicalStateUpdate?: PsychologicalStateUpdate | null;
    response?: string | null;
    isValid: boolean;
    rawContent?: string;
    progressStatus?: LegacyProgressStatus | null;
    keyPointsUpdate?: LegacyKeyPointsUpdate | null;
}
export interface AIAuditLog {
    id: string;
    conversation_id: string;
    user_message_id: string;
    ai_message_id: string;
    system_prompt: string;
    user_input: string;
    ai_raw_output: string;
    ai_parsed_output: string;
    model_used: string;
    is_parsing_successful: boolean;
    parsing_error?: string | null;
    retry_count: number;
    api_request_full?: string | null;
    api_response_full?: string | null;
    prompt_tokens?: number;
    completion_tokens?: number;
    total_tokens?: number;
    response_time_ms?: number;
    call_type?: string | null;
    prompt_id?: string | null;
    prompt_name?: string | null;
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
    api_request_full?: string;
    api_response_full?: string;
    prompt_tokens?: number;
    completion_tokens?: number;
    total_tokens?: number;
    response_time_ms?: number;
    call_type?: string;
    prompt_id?: string;
    prompt_name?: string;
    created_at: string;
}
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
    psychological_state?: string;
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
    task?: Task;
    scene?: Scene;
    role?: Role;
    template?: Template;
    current_psychological_state?: PsychologicalState;
    current_progress_status?: ProgressStatus;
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
    eval_max_concurrent: number;
    eval_max_turns: number;
    eval_intent_detection_enabled: boolean;
    eval_diagnoser_model: string;
    updated_at: Date;
}
export interface SceneCreateRequest {
    name: string;
    description: string;
    variant?: 'classic' | 'h';
    roleInfo?: string;
    roleName?: string;
    keyMessages?: string[];
    objectionQA?: ObjectionQAPair[];
    visitGoal?: string;
    time?: string;
    evaluationStandardTemplateId?: string;
    evaluationStandard?: EvaluationStandardConfig;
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
    eval_max_concurrent?: number;
    eval_max_turns?: number;
    eval_intent_detection_enabled?: boolean;
    eval_diagnoser_model?: string;
}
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
export interface SceneRow {
    id: string;
    name: string;
    description: string;
    variant?: string;
    role_info?: string;
    role_name?: string;
    key_messages?: string;
    objection_qa?: string;
    visit_goal?: string;
    time?: string;
    evaluation_standard?: string;
    evaluation_standard_id?: string;
    evaluation_standard_is_scene_specific?: number;
    script_info?: string;
    script_status?: 'pending' | 'generating' | 'completed' | 'failed';
    script_generated_at?: string;
    dialog_procedure?: string;
    stage_details?: string;
    ending_sign?: string;
    process_overview_generated?: number;
    process_overview_generated_at?: string;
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
    psychological_state?: string;
    progress_status?: string;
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
    is_active: number;
    variables?: string;
    created_at: string;
    updated_at: string;
}
export interface SystemSettingsRow {
    id: string;
    memory_window_size: number;
    default_model: string;
    evaluation_enabled: number;
    evaluation_default_model: string;
    psychological_state_model: string;
    process_overview_model: string;
    active_ma_variant: string;
    active_ma_language: string;
    active_manasim_language: string;
    eval_max_concurrent: number;
    eval_max_turns: number;
    eval_intent_detection_enabled: number;
    eval_diagnoser_model: string;
    updated_at: string;
}
export interface EvaluationStandard {
    id: string;
    name: string;
    description?: string;
    is_active: boolean;
    created_at: Date;
    updated_at: Date;
}
export interface EvaluationStandardRow {
    id: string;
    name: string;
    description?: string;
    is_active: number;
    created_at: string;
    updated_at: string;
    is_scene_specific?: number;
    source_standard_id?: string;
    scene_id?: string;
    template_version?: string;
}
export interface EvaluationCriteria {
    id: string;
    standard_id: string;
    phase_name: string;
    evaluation_content: string;
    score_3_criteria: string;
    score_4_criteria: string;
    score_5_criteria: string;
    weight: number;
    order_index: number;
    created_at: Date;
}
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
export type SectionType = 'opening' | 'probing' | 'info_delivery' | 'objection_handling' | 'closing' | 'other';
export interface EvaluationSection {
    id: string;
    standard_id: string;
    section_name: string;
    section_type: SectionType;
    section_weight: number;
    order_index: number;
    created_at: Date;
    referenced_messages?: string[];
    evaluation_mode?: EvaluationMode;
    referenced_objections?: string[];
}
export interface EvaluationSectionRow {
    id: string;
    standard_id: string;
    section_name: string;
    section_type: string;
    section_weight: number;
    order_index: number;
    created_at: string;
    referenced_messages?: string;
    evaluation_mode?: string;
    referenced_objections?: string;
}
export interface EvaluationScoringPoint {
    id: string;
    section_id: string;
    point_name: string;
    point_description?: string;
    point_weight: number;
    order_index: number;
    created_at: Date;
}
export interface EvaluationScoringPointRow {
    id: string;
    section_id: string;
    point_name: string;
    point_description?: string;
    point_weight: number;
    order_index: number;
    created_at: string;
}
export interface EvaluationSectionWithPoints extends EvaluationSection {
    scoring_points: EvaluationScoringPoint[];
}
export interface EvaluationStandardWithSections extends EvaluationStandard {
    sections: EvaluationSectionWithPoints[];
}
export interface EvaluationSectionCreateRequest {
    section_name: string;
    section_type: SectionType;
    section_weight: number;
    order_index: number;
    referenced_messages?: string[];
    evaluation_mode?: EvaluationMode;
    referenced_objections?: string[];
}
export interface EvaluationSectionUpdateRequest {
    section_name?: string;
    section_type?: SectionType;
    section_weight?: number;
    order_index?: number;
    referenced_messages?: string[];
    evaluation_mode?: EvaluationMode;
    referenced_objections?: string[];
}
export interface ScoringPointCreateRequest {
    point_name: string;
    point_description?: string;
    point_weight: number;
    order_index: number;
}
export interface ScoringPointUpdateRequest {
    point_name?: string;
    point_description?: string;
    point_weight?: number;
    order_index?: number;
}
export interface FactCheckItem {
    信息类型: '待传递的关键信息' | '异议处理信息';
    信息ID: string;
    传达情况: '完整传达' | '不完整传达' | '错误传达' | '未传达';
    原话: string;
    问题说明?: string;
}
export interface SkillEvaluationItem {
    评估维度: string;
    得分: number;
    综合评价: string;
    优势表现: string[];
    改进建议: string[];
}
export interface ConversationEvaluation {
    id: string;
    conversation_id: string;
    standard_id?: string;
    step1_result?: FactCheckItem[];
    step2_result?: SkillEvaluationItem[];
    info_delivery?: InfoDeliveryEvaluation;
    objection_handling?: ObjectionHandlingEvaluation;
    general?: GeneralEvaluation;
    overall_summary?: OverallSummary;
    total_score?: number;
    step1_model?: string;
    step2_model?: string;
    conversation_history: string;
    created_at: Date;
}
export interface ConversationEvaluationRow {
    id: string;
    conversation_id: string;
    standard_id?: string;
    step1_result?: string;
    step2_result?: string;
    total_score?: number;
    step1_model?: string;
    step2_model?: string;
    conversation_history: string;
    created_at: string;
}
export interface EvaluationRequest {
    conversation_id: string;
    model?: string;
}
export interface MessageEvaluationDetail {
    message_id: string;
    message_content: string;
    delivery_status: '完整传达' | '不完整传达' | '错误传达' | '未传达';
    actual_content?: string;
    issue_description?: string;
    scoring_points_met: {
        point_id: string;
        point_name: string;
        score: number;
        grade: '极差' | '较差' | '一般' | '较好' | '极好';
        point_weight: number;
        comment?: string;
        is_met?: boolean;
    }[];
    message_score: number;
}
export interface SectionEvaluationResult {
    section_id: string;
    section_name: string;
    section_type: SectionType;
    section_weight: number;
    message_details?: MessageEvaluationDetail[];
    scoring_points_met?: {
        point_id: string;
        point_name: string;
        score: number;
        grade: '极差' | '较差' | '一般' | '较好' | '极好';
        point_weight: number;
        comment?: string;
        is_met?: boolean;
    }[];
    section_score: number;
    comprehensive_review?: string;
    strengths?: string[];
    improvements?: string[];
}
export interface InfoDeliveryEvaluation {
    sections: SectionEvaluationResult[];
    overall_summary: string;
    total_weight: number;
    weighted_score: number;
}
export interface ObjectionHandlingEvaluation {
    sections: SectionEvaluationResult[];
    overall_summary: string;
    total_weight: number;
    weighted_score: number;
}
export interface GeneralEvaluation {
    sections: SectionEvaluationResult[];
    total_weight: number;
    weighted_score: number;
}
export interface OverallSummary {
    strengths: string[];
    improvements: string[];
}
export interface FinalEvaluationReport {
    evaluation_id: string;
    conversation_id: string;
    standard_id: string;
    standard_name: string;
    info_delivery: InfoDeliveryEvaluation;
    objection_handling: ObjectionHandlingEvaluation;
    general: GeneralEvaluation;
    overall_summary: OverallSummary;
    total_score: number;
    model_used: string;
    evaluated_at: Date;
    conversation_history: string;
}
export interface FinalEvaluationReportRow {
    id: string;
    conversation_id: string;
    standard_id: string;
    standard_name: string;
    info_delivery_result: string;
    objection_handling_result: string;
    general_result: string;
    total_score: number;
    model_used: string;
    conversation_history: string;
    created_at: string;
}
export interface PromptSnapshot {
    prompt_id: string;
    prompt_name: string;
    template: string;
    rendered_content: string;
}
export interface UIStateSnapshot {
    can_evaluate: boolean;
    conversation_ending_triggered: boolean;
    show_conversation_ending: boolean;
    input_disabled: boolean;
}
export interface ConversationSnapshot {
    conversation_id: string;
    conversation_name: string;
    conversation_status: 'active' | 'completed';
    scene: Scene;
    role?: Role;
    messages: MessageRow[];
    current_psychological_state: PsychologicalState;
    current_progress_status?: ProgressStatus;
    system_prompt_snapshot: PromptSnapshot;
    persona_prompt_snapshot: PromptSnapshot;
    conversation_model: string;
    psychological_model: string;
    ui_state: UIStateSnapshot;
    snapshot_at: string;
    message_count: number;
    last_message_role: 'user' | 'assistant';
    last_message_preview: string;
}
export interface TestScenario {
    id: string;
    name: string;
    description: string;
    tags: string[];
    conversation_snapshot: ConversationSnapshot;
    source_conversation_id?: string;
    scene_id?: string;
    scene_name: string;
    message_count: number;
    last_message_role: 'user' | 'assistant';
    last_message_preview: string;
    conversation_model: string;
    psychological_model: string;
    created_at: Date;
    created_by?: string;
    last_used_at?: Date;
    use_count: number;
}
export interface TestScenarioRow {
    id: string;
    name: string;
    description: string | null;
    tags: string | null;
    conversation_snapshot: string;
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
export interface TestScenarioCreateRequest {
    conversation_id: string;
    name: string;
    description: string;
    tags: string[];
}
export interface TestScenarioUpdateRequest {
    name?: string;
    description?: string;
    tags?: string[];
}
export interface LoadScenarioResponse {
    new_conversation_id: string;
    scenario_name: string;
}
//# sourceMappingURL=index.d.ts.map