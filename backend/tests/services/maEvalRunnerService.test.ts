/**
 * maEvalRunnerService 测试
 *
 * 关注：
 *   - Grader 输出解析的行为（Bug #5：解析失败必须可识别，不能伪装成「3 分通过」）
 */

// 必要的 mock：runner 依赖了多个 service
jest.mock('../../src/models/database', () => ({
  db: {
    all: jest.fn().mockResolvedValue([]),
    get: jest.fn().mockResolvedValue(undefined),
    run: jest.fn().mockResolvedValue(undefined)
  }
}));
jest.mock('../../src/services/maSimulatorConversationService', () => ({
  maSimulatorConversationService: { runSimulatorTurn: jest.fn() }
}));
jest.mock('../../src/services/maEvalDefinitionService', () => ({
  maEvalDefinitionService: {
    getDefinitionById: jest.fn(),
    getEffectiveGraderIds: jest.fn()
  }
}));
jest.mock('../../src/services/maEvalGraderService', () => ({
  maEvalGraderService: { getGradersByIds: jest.fn(), getGraderById: jest.fn() }
}));
jest.mock('../../src/services/openaiService', () => ({
  openaiService: { getClient: jest.fn() }
}));
jest.mock('../../src/services/sceneService', () => ({
  sceneService: { getSceneById: jest.fn() }
}));
jest.mock('../../src/services/psychologicalStateInitializer', () => ({
  psychologicalStateInitializer: { initializeFromScript: jest.fn() }
}));

import { maEvalRunnerService } from '../../src/services/maEvalRunnerService';
import { db } from '../../src/models/database';

describe('maEvalRunnerService.stopRun（Bug #8 回归：必须清理 pending/running trial）', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('Run 在本进程活跃时，stopRun 应同时把所有未完成 trial 标 failed（避免 completed_trials 卡死）', async () => {
    // Arrange：模拟 run 在 activeRuns 中
    (maEvalRunnerService as any).activeRuns.set('run-active', true);

    // Act
    await maEvalRunnerService.stopRun('run-active');

    // Assert：必须出现一条 UPDATE ma_eval_trials SET status='failed' WHERE run_id=? AND status IN (...)
    const cancelTrialCall = (db.run as jest.Mock).mock.calls.find((c) =>
      typeof c[0] === 'string' &&
      /UPDATE ma_eval_trials/i.test(c[0]) &&
      /status\s*=\s*'failed'/i.test(c[0]) &&
      /status IN/i.test(c[0])
    );
    expect(cancelTrialCall).toBeDefined();
    expect(cancelTrialCall![1]).toContain('run-active');

    // 清理
    (maEvalRunnerService as any).activeRuns.delete('run-active');
  });

  it('Run 不在活跃 Map 中（僵尸 run 重启场景），stopRun 也应清理 trial', async () => {
    // Arrange：activeRuns 不含此 runId
    (maEvalRunnerService as any).activeRuns.delete('zombie-run');

    // Act
    await maEvalRunnerService.stopRun('zombie-run');

    // Assert：必须有把 trial 标 failed 的 SQL
    const cancelTrialCall = (db.run as jest.Mock).mock.calls.find((c) =>
      typeof c[0] === 'string' &&
      /UPDATE ma_eval_trials/i.test(c[0]) &&
      /status\s*=\s*'failed'/i.test(c[0])
    );
    expect(cancelTrialCall).toBeDefined();
    expect(cancelTrialCall![1]).toContain('zombie-run');

    // 同时仍要把 run 自己置为 stopped
    const stopRunCall = (db.run as jest.Mock).mock.calls.find((c) =>
      typeof c[0] === 'string' &&
      /UPDATE ma_eval_runs/i.test(c[0]) &&
      /status\s*=\s*'stopped'/i.test(c[0])
    );
    expect(stopRunCall).toBeDefined();
  });
});

describe('maEvalRunnerService.recordLLMCallsFromAudit（Bug #6 回归：用 rowid 游标，不用时间字符串）', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('查询 ai_audit_logs 必须用 rowid 游标，而不是 created_at 时间字符串', async () => {
    // Arrange
    (db.all as jest.Mock).mockResolvedValue([]);
    (db.run as jest.Mock).mockResolvedValue(undefined);

    // Act
    await (maEvalRunnerService as any).recordLLMCallsFromAudit(
      'trial-id', 1, 'conv-id', 0
    );

    // Assert：db.all 被调用过 1 次，并且第一次调用就是 SELECT FROM ai_audit_logs
    expect((db.all as jest.Mock)).toHaveBeenCalledTimes(1);
    const firstCallSql = (db.all as jest.Mock).mock.calls[0]![0] as string;
    expect(firstCallSql).toMatch(/SELECT.*FROM ai_audit_logs/is);
    expect(firstCallSql).toMatch(/rowid\s*>/i);
    expect(firstCallSql).not.toMatch(/created_at\s*>=/i);
    expect(firstCallSql).toMatch(/ORDER BY rowid/i);
  });

  it('应返回此轮处理过的最大 rowid，作为下一轮的游标', async () => {
    // Arrange：mock 返回 3 条 audit log
    (db.all as jest.Mock).mockResolvedValue([
      { rowid: 100, id: 'a-1', call_type: 'ma_simulator', system_prompt: '', user_input: '', ai_raw_output: '', model_used: 'm', prompt_tokens: 0, completion_tokens: 0, response_time_ms: 0, created_at: 't' },
      { rowid: 101, id: 'a-2', call_type: 'ma_facilitator_trust', system_prompt: '', user_input: '', ai_raw_output: '', model_used: 'm', prompt_tokens: 0, completion_tokens: 0, response_time_ms: 0, created_at: 't' },
      { rowid: 105, id: 'a-3', call_type: 'ma_customer', system_prompt: '', user_input: '', ai_raw_output: '', model_used: 'm', prompt_tokens: 0, completion_tokens: 0, response_time_ms: 0, created_at: 't' },
    ]);

    // Act
    const newCursor = await (maEvalRunnerService as any).recordLLMCallsFromAudit(
      'trial-id', 1, 'conv-id', 50
    );

    // Assert：返回值必须是本轮见到的最大 rowid（105）
    expect(newCursor).toBe(105);
  });

  it('当本轮没有新 audit log 时，应返回原游标（不动）', async () => {
    // Arrange：mock 返回空
    (db.all as jest.Mock).mockResolvedValue([]);

    // Act
    const newCursor = await (maEvalRunnerService as any).recordLLMCallsFromAudit(
      'trial-id', 1, 'conv-id', 42
    );

    // Assert
    expect(newCursor).toBe(42);
  });

  it('同秒内的多条 audit log（旧 bug 场景）应全部被捕获 —— 因为不再依赖时间', async () => {
    // Arrange：3 条 audit log 时间一模一样（同秒），但 rowid 不同
    const sameSecond = '2025-01-01 10:00:00';
    (db.all as jest.Mock).mockResolvedValue([
      { rowid: 1, id: 'a-1', call_type: 'ma_simulator', created_at: sameSecond, system_prompt: '', user_input: '', ai_raw_output: '', model_used: 'm', prompt_tokens: 0, completion_tokens: 0, response_time_ms: 0 },
      { rowid: 2, id: 'a-2', call_type: 'ma_facilitator_trust', created_at: sameSecond, system_prompt: '', user_input: '', ai_raw_output: '', model_used: 'm', prompt_tokens: 0, completion_tokens: 0, response_time_ms: 0 },
      { rowid: 3, id: 'a-3', call_type: 'ma_customer', created_at: sameSecond, system_prompt: '', user_input: '', ai_raw_output: '', model_used: 'm', prompt_tokens: 0, completion_tokens: 0, response_time_ms: 0 },
    ]);

    // Act
    await (maEvalRunnerService as any).recordLLMCallsFromAudit(
      'trial-id', 1, 'conv-id', 0
    );

    // Assert：3 条 INSERT 都应触发（每条 audit_log 一条 trial_llm_calls）
    const insertCalls = (db.run as jest.Mock).mock.calls.filter((c) =>
      typeof c[0] === 'string' && /INSERT INTO ma_eval_trial_llm_calls/i.test(c[0])
    );
    expect(insertCalls).toHaveLength(3);
  });
});

describe('maEvalRunnerService.parseGraderOutput（Bug #5 回归）', () => {
  // parseGraderOutput 是 private；通过 any 调用，验证行为契约
  const parse = (raw: string) => (maEvalRunnerService as any).parseGraderOutput(raw);

  it('解析合法 JSON 时应返回真实 score 和 reason', () => {
    const result = parse('{"score": 4, "reason": "推进有效"}');
    expect(result).not.toBeNull();
    expect(result.score).toBe(4);
    expect(result.reason).toBe('推进有效');
  });

  it('解析合法 JSON 时应将 score 限制在 [1, 5]', () => {
    expect(parse('{"score": 9, "reason": "x"}').score).toBe(5);
    expect(parse('{"score": -1, "reason": "x"}').score).toBe(1);
  });

  it('JSON 中带代码块包裹也应能解析', () => {
    const result = parse('```json\n{"score": 3, "reason": "中等"}\n```');
    expect(result).not.toBeNull();
    expect(result.score).toBe(3);
  });

  it('完全不可解析的输出应返回 null（而非伪装成 3 分通过）', () => {
    expect(parse('这不是 JSON，模型胡言乱语')).toBeNull();
    expect(parse('')).toBeNull();
    expect(parse('{ broken json }')).toBeNull();
  });

  it('JSON 结构存在但缺少 score 字段时应返回 null', () => {
    expect(parse('{"reason": "只有理由"}')).toBeNull();
  });

  it('JSON 中 score 是非数字（例如 "high"）时应返回 null', () => {
    expect(parse('{"score": "high", "reason": "x"}')).toBeNull();
  });
});
