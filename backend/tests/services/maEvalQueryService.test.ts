/**
 * maEvalQueryService 单元测试
 *
 * 测试所有 getter / mapper / 组合方法。
 * DB 全量 mock，聚焦逻辑正确性。
 */

jest.mock('../../src/models/database', () => ({
  db: {
    get: jest.fn(),
    all: jest.fn(),
    run: jest.fn(),
  },
}));

import { db } from '../../src/models/database';
import {
  mapNodeTypeDisplay,
  getRunById,
  getTrialsByRunId,
  getTrialById,
  getGradesByTrialId,
  getLLMCallsByTrialId,
  getLLMCallsSummary,
  getMessagesByConversationId,
  getTrialWithFullDetail,
  enrichTrialForRunList,
} from '../../src/services/maEvalQueryService';

const mockGet = db.get as jest.Mock;
const mockAll = db.all as jest.Mock;

beforeEach(() => jest.clearAllMocks());

// ============================================================================
// mapNodeTypeDisplay
// ============================================================================

describe('mapNodeTypeDisplay', () => {
  it('returns emoji display for known types', () => {
    expect(mapNodeTypeDisplay('ma_simulator')).toBe('🗣️ Simulator');
    expect(mapNodeTypeDisplay('ma_facilitator_trust')).toBe('🤝 Trust');
    expect(mapNodeTypeDisplay('ma_customer')).toBe('🤖 Customer');
  });

  it('returns raw string for unknown types', () => {
    expect(mapNodeTypeDisplay('unknown_node')).toBe('unknown_node');
  });
});

// ============================================================================
// getRunById
// ============================================================================

describe('getRunById', () => {
  it('returns run when found', async () => {
    mockGet.mockResolvedValue({ id: 'r1', status: 'completed' } as any);
    const result = await getRunById('r1');
    expect(result).toEqual({ id: 'r1', status: 'completed' });
    expect(mockGet).toHaveBeenCalledWith(expect.stringContaining('ma_eval_runs'), ['r1']);
  });

  it('returns null when not found', async () => {
    mockGet.mockResolvedValue(undefined as any);
    expect(await getRunById('nonexistent')).toBeNull();
  });
});

// ============================================================================
// getTrialsByRunId / getTrialById
// ============================================================================

describe('getTrialsByRunId', () => {
  it('returns trials list with joined fields', async () => {
    mockAll.mockResolvedValue([
      { id: 't1', scene_name: '阔展物流', simulator_name: '专业销售' },
    ] as any);
    const result = await getTrialsByRunId('r1');
    expect(result).toHaveLength(1);
    expect(result[0].scene_name).toBe('阔展物流');
  });
});

describe('getTrialById', () => {
  it('returns single trial', async () => {
    mockGet.mockResolvedValue({ id: 't1', facilitator_mode: 'multi' } as any);
    const result = await getTrialById('t1');
    expect(result!.facilitator_mode).toBe('multi');
  });

  it('returns null when not found', async () => {
    mockGet.mockResolvedValue(undefined as any);
    expect(await getTrialById('bad')).toBeNull();
  });
});

// ============================================================================
// getGradesByTrialId — 最关键：验证 grader_type JOIN
// ============================================================================

describe('getGradesByTrialId', () => {
  it('returns grades with grader_type from JOIN', async () => {
    mockAll.mockResolvedValue([
      { id: 'g1', grader_name_snapshot: '对话真实性', score: 4, grader_type: 'conversation' },
      { id: 'g2', grader_name_snapshot: 'Node', score: 3, grader_type: 'llm_node' },
    ] as any);
    const grades = await getGradesByTrialId('t1');
    expect(grades[0].grader_type).toBe('conversation');
    expect(grades[1].grader_type).toBe('llm_node');
    expect(mockAll).toHaveBeenCalledWith(
      expect.stringContaining('COALESCE(g.grader_type'),
      ['t1']
    );
  });

  it('defaults to conversation when grader_type is null', async () => {
    mockAll.mockResolvedValue([
      { id: 'g1', grader_type: 'conversation' },
    ] as any);
    const grades = await getGradesByTrialId('t1');
    expect(grades[0].grader_type).toBe('conversation');
  });
});

// ============================================================================
// getLLMCallsByTrialId — node_type_display + total_tokens
// ============================================================================

describe('getLLMCallsByTrialId', () => {
  it('enriches with node_type_display and total_tokens', async () => {
    mockAll.mockResolvedValue([
      { id: 'c1', node_type: 'ma_facilitator_trust', prompt_tokens: 100, completion_tokens: 50 },
      { id: 'c2', node_type: 'ma_customer', prompt_tokens: 200, completion_tokens: 80 },
    ] as any);
    const calls = await getLLMCallsByTrialId('t1');
    expect(calls[0].node_type_display).toBe('🤝 Trust');
    expect(calls[0].total_tokens).toBe(150);
    expect(calls[1].node_type_display).toBe('🤖 Customer');
    expect(calls[1].total_tokens).toBe(280);
  });

  it('handles null tokens gracefully', async () => {
    mockAll.mockResolvedValue([
      { id: 'c1', node_type: 'ma_simulator', prompt_tokens: null, completion_tokens: null },
    ] as any);
    const calls = await getLLMCallsByTrialId('t1');
    expect(calls[0].total_tokens).toBe(0);
  });
});

// ============================================================================
// getLLMCallsSummary
// ============================================================================

describe('getLLMCallsSummary', () => {
  it('returns aggregated summary', async () => {
    mockGet.mockResolvedValue({ cnt: 12, pt: 5000, ct: 800, dm: 15000 } as any);
    const s = await getLLMCallsSummary('t1');
    expect(s.totalCalls).toBe(12);
    expect(s.totalPromptTokens).toBe(5000);
    expect(s.totalCompletionTokens).toBe(800);
    expect(s.totalDurationMs).toBe(15000);
  });

  it('returns zeros when no calls', async () => {
    mockGet.mockResolvedValue(undefined as any);
    const s = await getLLMCallsSummary('t1');
    expect(s.totalCalls).toBe(0);
  });
});

// ============================================================================
// getMessagesByConversationId — psychological_state parse
// ============================================================================

describe('getMessagesByConversationId', () => {
  it('parses psychological_state JSON', async () => {
    mockAll.mockResolvedValue([{
      role: 'assistant', content: '你好',
      psychological_state: '{"trust":3}',
      parsed_info: '{"strategy":"探询"}',
      progress_status: null,
    }] as any);
    const msgs = await getMessagesByConversationId('c1');
    expect(msgs[0].psychological_state).toEqual({ trust: 3 });
    expect(msgs[0].parsed_info).toEqual({ strategy: '探询' });
  });

  it('returns null for invalid JSON', async () => {
    mockAll.mockResolvedValue([{
      role: 'user', content: '嗯',
      psychological_state: 'not-json',
      parsed_info: null,
    }] as any);
    const msgs = await getMessagesByConversationId('c1');
    expect(msgs[0].psychological_state).toBeNull();
    expect(msgs[0].parsed_info).toBeNull();
  });

  it('returns null for empty string', async () => {
    mockAll.mockResolvedValue([{
      role: 'user', content: 'hi',
      psychological_state: '',
      parsed_info: '',
    }] as any);
    const msgs = await getMessagesByConversationId('c1');
    expect(msgs[0].psychological_state).toBeNull();
  });
});

// ============================================================================
// getTrialWithFullDetail — 组合验证
// ============================================================================

describe('getTrialWithFullDetail', () => {
  it('returns null when trial not found', async () => {
    mockGet.mockResolvedValue(undefined as any);
    expect(await getTrialWithFullDetail('bad')).toBeNull();
  });

  it('assembles all sub-queries', async () => {
    // getTrialById
    mockGet.mockResolvedValueOnce({ id: 't1', conversation_id: 'c1' } as any);
    // getGradesByTrialId
    mockAll.mockResolvedValueOnce([{ id: 'g1', grader_type: 'conversation' }] as any);
    // getNodeGradesByTrialId
    mockAll.mockResolvedValueOnce([{ id: 'ng1' }] as any);
    // getLLMCallsByTrialId
    mockAll.mockResolvedValueOnce([{ id: 'lc1', node_type: 'ma_customer', prompt_tokens: 10, completion_tokens: 5 }] as any);
    // getLLMCallsByNodeTypeSummary
    mockAll.mockResolvedValueOnce([{ node_type: 'ma_customer', call_count: 1 }] as any);
    // getMessagesByConversationId
    mockAll.mockResolvedValueOnce([{
      role: 'user', content: 'hi', psychological_state: null, parsed_info: null, progress_status: null,
    }] as any);

    const result = await getTrialWithFullDetail('t1');
    expect(result).not.toBeNull();
    expect(result.grades).toHaveLength(1);
    expect(result.node_grades).toHaveLength(1);
    expect(result.llm_calls).toHaveLength(1);
    expect(result.llm_calls[0].node_type_display).toBe('🤖 Customer');
    expect(result.llm_by_node_type).toHaveLength(1);
    expect(result.messages).toHaveLength(1);
  });

  it('returns empty messages when no conversation_id', async () => {
    mockGet.mockResolvedValueOnce({ id: 't1', conversation_id: null } as any);
    mockAll.mockResolvedValueOnce([] as any); // grades
    mockAll.mockResolvedValueOnce([] as any); // node_grades
    mockAll.mockResolvedValueOnce([] as any); // llm_calls
    mockAll.mockResolvedValueOnce([] as any); // llm_by_node_type

    const result = await getTrialWithFullDetail('t1');
    expect(result.messages).toEqual([]);
  });
});

// ============================================================================
// enrichTrialForRunList
// ============================================================================

describe('enrichTrialForRunList', () => {
  it('attaches grades, node_grades, llm_calls_summary', async () => {
    mockAll.mockResolvedValueOnce([{ id: 'g1', grader_type: 'conversation' }] as any); // grades
    mockAll.mockResolvedValueOnce([{ id: 'ng1' }] as any); // node_grades
    mockGet.mockResolvedValueOnce({ cnt: 5, pt: 1000, ct: 200, dm: 5000 } as any); // summary

    const result = await enrichTrialForRunList({ id: 't1', scene_name: 'test' });
    expect(result.grades).toHaveLength(1);
    expect(result.node_grades).toHaveLength(1);
    expect(result.llm_calls_summary.totalCalls).toBe(5);
    expect(result.scene_name).toBe('test');
  });
});
