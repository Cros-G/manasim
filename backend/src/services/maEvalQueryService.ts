/**
 * MA Eval Query 服务
 *
 * 封装所有 Trial/Grade/LLMCall/NodeGrade 的查询与数据映射。
 * 路由只调方法、不写 SQL，方便测试和复用。
 */

import { db } from '../models/database';

// ============================================================================
// node_type → 友好显示名
// ============================================================================

const NODE_TYPE_DISPLAY: Record<string, string> = {
  ma_simulator: '🗣️ Simulator',
  ma_facilitator_trust: '🤝 Trust',
  ma_facilitator_stage: '📍 Stage',
  ma_facilitator_state: '🧠 State',
  ma_facilitator_info_extractor: '📝 InfoExtractor',
  ma_facilitator_divergence: '🔀 Divergence',
  ma_customer: '🤖 Customer',
  ma_intent_detector: '🎯 IntentDetector',
};

export function mapNodeTypeDisplay(nodeType: string): string {
  return NODE_TYPE_DISPLAY[nodeType] || nodeType;
}

// ============================================================================
// Run
// ============================================================================

export async function getRunById(runId: string): Promise<any | null> {
  const row = await db.get<any>('SELECT * FROM ma_eval_runs WHERE id = ?', [runId]);
  return row || null;
}

// ============================================================================
// Trial — 列表（Run Detail 用）
// ============================================================================

const TRIAL_BASE_SQL = `
  SELECT t.*, tk.scene_id, tk.max_turns, tk.facilitator_mode, tk.ending_mode,
    s.name AS scene_name, sim.name AS simulator_name
  FROM ma_eval_trials t
  JOIN ma_eval_tasks tk ON t.task_id = tk.id
  LEFT JOIN scenes s ON tk.scene_id = s.id
  LEFT JOIN ma_simulators sim ON tk.simulator_id = sim.id`;

export async function getTrialsByRunId(runId: string): Promise<any[]> {
  return db.all<any>(`${TRIAL_BASE_SQL} WHERE t.run_id = ? ORDER BY t.created_at ASC`, [runId]);
}

export async function getTrialById(trialId: string): Promise<any | null> {
  const row = await db.get<any>(`${TRIAL_BASE_SQL} WHERE t.id = ?`, [trialId]);
  return row || null;
}

// ============================================================================
// Grades — JOIN grader_type
// ============================================================================

export async function getGradesByTrialId(trialId: string): Promise<any[]> {
  const rows = await db.all<any>(
    `SELECT tg.*, COALESCE(g.grader_type, 'conversation') AS grader_type
     FROM ma_eval_trial_grades tg
     LEFT JOIN ma_eval_graders g ON tg.grader_id = g.id
     WHERE tg.trial_id = ?
     ORDER BY tg.created_at ASC`,
    [trialId]
  );
  return rows;
}

// ============================================================================
// Node Grades
// ============================================================================

export async function getNodeGradesByTrialId(trialId: string): Promise<any[]> {
  return db.all<any>(
    `SELECT * FROM ma_eval_trial_node_grades WHERE trial_id = ? ORDER BY turn_number ASC, created_at ASC`,
    [trialId]
  );
}

// ============================================================================
// LLM Calls — 增加 node_type_display + total_tokens
// ============================================================================

export async function getLLMCallsByTrialId(trialId: string): Promise<any[]> {
  const rows = await db.all<any>(
    `SELECT * FROM ma_eval_trial_llm_calls WHERE trial_id = ? ORDER BY turn_number ASC, created_at ASC`,
    [trialId]
  );
  return rows.map((r: any) => ({
    ...r,
    node_type_display: mapNodeTypeDisplay(r.node_type),
    total_tokens: (r.prompt_tokens || 0) + (r.completion_tokens || 0),
  }));
}

// ============================================================================
// LLM Calls Summary（轻量版，Run 列表用）
// ============================================================================

export async function getLLMCallsSummary(trialId: string): Promise<{
  totalCalls: number;
  totalPromptTokens: number;
  totalCompletionTokens: number;
  totalDurationMs: number;
}> {
  const row = await db.get<any>(
    `SELECT COUNT(*) AS cnt,
            COALESCE(SUM(prompt_tokens), 0) AS pt,
            COALESCE(SUM(completion_tokens), 0) AS ct,
            COALESCE(SUM(duration_ms), 0) AS dm
     FROM ma_eval_trial_llm_calls WHERE trial_id = ?`,
    [trialId]
  );
  return {
    totalCalls: row?.cnt || 0,
    totalPromptTokens: row?.pt || 0,
    totalCompletionTokens: row?.ct || 0,
    totalDurationMs: row?.dm || 0,
  };
}

// ============================================================================
// LLM Calls — 按 node_type 分组汇总
// ============================================================================

export async function getLLMCallsByNodeTypeSummary(trialId: string): Promise<any[]> {
  return db.all<any>(
    `SELECT node_type,
            COUNT(*) AS call_count,
            COALESCE(SUM(prompt_tokens), 0) AS total_prompt_tokens,
            COALESCE(SUM(completion_tokens), 0) AS total_completion_tokens,
            COALESCE(AVG(prompt_tokens + completion_tokens), 0) AS avg_tokens,
            COALESCE(AVG(duration_ms), 0) AS avg_duration_ms
     FROM ma_eval_trial_llm_calls
     WHERE trial_id = ?
     GROUP BY node_type
     ORDER BY node_type ASC`,
    [trialId]
  );
}

// ============================================================================
// Messages — 含 psychological_state / parsed_info
// ============================================================================

export async function getMessagesByConversationId(conversationId: string): Promise<any[]> {
  const rows = await db.all<any>(
    `SELECT role, content, timestamp, psychological_state, progress_status, parsed_info
     FROM messages WHERE conversation_id = ? ORDER BY timestamp ASC`,
    [conversationId]
  );
  return rows.map((m: any) => ({
    ...m,
    psychological_state: safeParse(m.psychological_state),
    parsed_info: safeParse(m.parsed_info),
  }));
}

function safeParse(jsonStr: string | null): any {
  if (!jsonStr) return null;
  try { return JSON.parse(jsonStr); } catch { return null; }
}

// ============================================================================
// 组合 — Trial With Full Detail（Trial 详情页用）
// ============================================================================

export async function getTrialWithFullDetail(trialId: string): Promise<any | null> {
  const trial = await getTrialById(trialId);
  if (!trial) return null;

  const [grades, nodeGrades, llmCalls, llmByNodeType] = await Promise.all([
    getGradesByTrialId(trialId),
    getNodeGradesByTrialId(trialId),
    getLLMCallsByTrialId(trialId),
    getLLMCallsByNodeTypeSummary(trialId),
  ]);

  let messages: any[] = [];
  if (trial.conversation_id) {
    messages = await getMessagesByConversationId(trial.conversation_id);
  }

  return {
    ...trial,
    grades,
    node_grades: nodeGrades,
    llm_calls: llmCalls,
    llm_by_node_type: llmByNodeType,
    messages,
  };
}

// ============================================================================
// 组合 — Trial With Summary（Run 列表用）
// ============================================================================

export async function enrichTrialForRunList(trial: any): Promise<any> {
  const [grades, nodeGrades, llmCallsSummary] = await Promise.all([
    getGradesByTrialId(trial.id),
    getNodeGradesByTrialId(trial.id),
    getLLMCallsSummary(trial.id),
  ]);
  return { ...trial, grades, node_grades: nodeGrades, llm_calls_summary: llmCallsSummary };
}
