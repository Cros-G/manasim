/**
 * MA Simulator Conversation Service 单元测试
 *
 * 测试：
 * - parseStrategyReply 纯函数
 * - error 事件使用 message 字段
 * - 审计日志失败不阻断 done 事件
 */

const mockDb = { all: jest.fn(), get: jest.fn(), run: jest.fn() };
const mockGetClient = jest.fn();
const mockGetSimulatorById = jest.fn();
const mockProcessFacilitatorStage = jest.fn();
const mockStreamCustomerAI = jest.fn();
const mockProcessMAReply = jest.fn();
const mockParseCustomerResponse = jest.fn();
const mockGetSceneById = jest.fn();
const mockLogAIInteraction = jest.fn();

jest.mock('../../src/models/database', () => ({ db: mockDb }));
jest.mock('../../src/services/openaiService', () => ({ openaiService: { getClient: mockGetClient } }));
jest.mock('../../src/services/maSimulatorService', () => ({ maSimulatorService: { getSimulatorById: mockGetSimulatorById } }));
jest.mock('../../src/services/maConversationService', () => ({
  maConversationService: {
    processFacilitatorStage: mockProcessFacilitatorStage,
    streamCustomerAI: mockStreamCustomerAI,
    processMAReply: mockProcessMAReply,
  }
}));
jest.mock('../../src/services/maCustomerService', () => ({ maCustomerService: { parseCustomerResponse: mockParseCustomerResponse } }));
jest.mock('../../src/services/sceneService', () => ({ sceneService: { getSceneById: mockGetSceneById } }));
jest.mock('../../src/services/auditService', () => ({ auditService: { logAIInteraction: mockLogAIInteraction } }));

import { parseStrategyReply, maSimulatorConversationService } from '../../src/services/maSimulatorConversationService';
import type { SimTurnEvent } from '../../src/services/maSimulatorConversationService';

async function collectEvents(gen: AsyncGenerator<SimTurnEvent>): Promise<SimTurnEvent[]> {
  const events: SimTurnEvent[] = [];
  for await (const e of gen) events.push(e);
  return events;
}

describe('parseStrategyReply', () => {
  it('should parse strategy + content format (Chinese colon)', () => {
    const result = parseStrategyReply('策略：先用数据建立信任\n李主任您好，我带来了最新的SUSTAIN China研究数据。');
    expect(result.strategy).toBe('先用数据建立信任');
    expect(result.content).toBe('李主任您好，我带来了最新的SUSTAIN China研究数据。');
  });

  it('should parse strategy + content format (English colon)', () => {
    const result = parseStrategyReply('策略: 回应客户异议\n这个问题问得好，研究数据显示...');
    expect(result.strategy).toBe('回应客户异议');
    expect(result.content).toBe('这个问题问得好，研究数据显示...');
  });

  it('should handle no strategy prefix', () => {
    const result = parseStrategyReply('李主任，关于血糖控制这个话题...');
    expect(result.strategy).toBeNull();
    expect(result.content).toBe('李主任，关于血糖控制这个话题...');
  });

  it('should handle multiline content after strategy', () => {
    const result = parseStrategyReply('策略：循序渐进\n第一句话。\n第二句话。');
    expect(result.strategy).toBe('循序渐进');
    expect(result.content).toBe('第一句话。\n第二句话。');
  });

  it('should handle empty input gracefully', () => {
    const result = parseStrategyReply('');
    expect(result.strategy).toBeNull();
    expect(result.content).toBe('');
  });

  it('should not match if only one line with strategy prefix', () => {
    const result = parseStrategyReply('策略：仅此一行');
    expect(result.strategy).toBeNull();
    expect(result.content).toBe('策略：仅此一行');
  });
});

describe('runSimulatorTurn - error events use message field', () => {
  beforeEach(() => jest.clearAllMocks());

  it('should yield error with message field when simulator not found', async () => {
    mockGetSimulatorById.mockResolvedValue(null);

    const events = await collectEvents(
      maSimulatorConversationService.runSimulatorTurn('conv-1', 'sim-bad')
    );

    expect(events).toHaveLength(1);
    const err = events[0]!;
    expect(err.type).toBe('error');
    expect(err.message).toBe('Simulator 不存在');
    expect(err.content).toBeUndefined();
  });

  it('should yield error with message field when conversation not found', async () => {
    mockGetSimulatorById.mockResolvedValue({ id: 'sim-1', system_prompt: 'test' });
    mockDb.get.mockResolvedValue(null);

    const events = await collectEvents(
      maSimulatorConversationService.runSimulatorTurn('conv-bad', 'sim-1')
    );

    expect(events).toHaveLength(1);
    const err = events[0]!;
    expect(err.type).toBe('error');
    expect(err.message).toBe('对话不存在');
    expect(err.content).toBeUndefined();
  });

  it('should yield error with message field on unexpected throw', async () => {
    mockGetSimulatorById.mockRejectedValue(new Error('DB连接失败'));

    const events = await collectEvents(
      maSimulatorConversationService.runSimulatorTurn('conv-1', 'sim-1')
    );

    expect(events).toHaveLength(1);
    const err = events[0]!;
    expect(err.type).toBe('error');
    expect(err.message).toBe('DB连接失败');
    expect(err.content).toBeUndefined();
  });
});

describe('runSimulatorTurn - audit failure does not block done event', () => {
  beforeEach(() => {
    jest.clearAllMocks();

    mockGetSimulatorById.mockResolvedValue({
      id: 'sim-1', name: 'Test', system_prompt: '你好 {{dialog_history}}', model: 'qwen-plus'
    });
    mockDb.get.mockResolvedValue({
      id: 'conv-1', task_id: 'scene-1', psychological_state: '{}', model: 'qwen-plus'
    });
    mockDb.all.mockResolvedValue([]);
    mockDb.run.mockResolvedValue(undefined);
    mockGetSceneById.mockResolvedValue({
      roleName: '医生', roleInfo: '背景', visitGoal: '目标',
      keyMessages: [], objectionQA: []
    });
    mockGetClient.mockReturnValue({
      chat: {
        completions: {
          create: jest.fn().mockResolvedValue({
            choices: [{ message: { content: '策略：测试\n你好医生' } }],
            usage: { prompt_tokens: 10, completion_tokens: 5, total_tokens: 15 }
          })
        }
      }
    });
    mockProcessFacilitatorStage.mockResolvedValue({
      facilitatorOutput: {
        stageInfo: { currentStage: 'opening', stageDescription: '' },
        mentalStateUpdate: {}
      },
      updatedMentalState: { variant: 'classic' },
      customerContext: {
        model: 'qwen-plus',
        customerMessages: [{ role: 'user', content: 'test' }],
        customerPrompt: 'prompt'
      },
      multiFAuditInfos: {
        main: { systemPrompt: 'p', rawResponse: 'r', parsedOutput: {}, model: 'm', promptTokens: 1, completionTokens: 1, totalTokens: 2, durationMs: 100 }
      },
      multiFTiming: undefined
    });

    async function* fakeStream() {
      yield { type: 'chunk' as const, content: '好的' };
      yield { type: 'done' as const, fullContent: '好的', auditInfo: { systemPrompt: 'p', promptTokens: 1, completionTokens: 1, totalTokens: 2, responseTimeMs: 50 } };
    }
    mockStreamCustomerAI.mockReturnValue(fakeStream());

    mockParseCustomerResponse.mockReturnValue({ strategy: '回应', content: '好的', emotion: 'neutral' });
  });

  it('should yield done even when audit logging throws', async () => {
    mockLogAIInteraction
      .mockResolvedValueOnce(undefined) // Simulator audit OK
      .mockRejectedValueOnce(new Error('审计DB写入失败')); // Facilitator audit fails

    const events = await collectEvents(
      maSimulatorConversationService.runSimulatorTurn('conv-1', 'sim-1')
    );

    const types = events.map(e => e.type);
    expect(types).toContain('simulator_done');
    expect(types).toContain('facilitator_done');
    expect(types).toContain('customer_chunk');
    expect(types).toContain('done');
    expect(types).not.toContain('error');

    const doneEvent = events.find(e => e.type === 'done')!;
    expect(doneEvent.data).toBeDefined();
    expect(doneEvent.data.customerReply.content).toBe('好的');
  });

  it('should yield done when all audit calls succeed', async () => {
    mockLogAIInteraction.mockResolvedValue(undefined);

    const events = await collectEvents(
      maSimulatorConversationService.runSimulatorTurn('conv-1', 'sim-1')
    );

    const types = events.map(e => e.type);
    expect(types).toContain('done');
    expect(types).not.toContain('error');
  });
});

describe('runSimulatorTurn - useStreaming=false (batch mode)', () => {
  beforeEach(() => {
    jest.clearAllMocks();

    mockGetSimulatorById.mockResolvedValue({
      id: 'sim-1', name: 'Test', system_prompt: '你好 {{dialog_history}}', model: 'qwen-plus'
    });
    mockDb.get.mockResolvedValue({
      id: 'conv-1', task_id: 'scene-1', psychological_state: '{}', model: 'qwen-plus'
    });
    mockDb.all.mockResolvedValue([]);
    mockDb.run.mockResolvedValue(undefined);
    mockGetSceneById.mockResolvedValue({
      roleName: '医生', roleInfo: '背景', visitGoal: '目标',
      keyMessages: [], objectionQA: []
    });
    mockGetClient.mockReturnValue({
      chat: {
        completions: {
          create: jest.fn().mockResolvedValue({
            choices: [{ message: { content: '策略：测试\n你好医生' } }],
            usage: { prompt_tokens: 10, completion_tokens: 5, total_tokens: 15 }
          })
        }
      }
    });
    mockProcessMAReply.mockResolvedValue({
      facilitatorOutput: {
        stageInfo: { currentStage: 'opening', stageDescription: '' },
        mentalStateUpdate: {}
      },
      facilitatorAuditInfo: { responseTimeMs: 200 },
      customerOutput: { strategy: '回应', content: '没问题', emotion: 'positive' },
      customerAuditInfo: { responseTimeMs: 150 },
      finalContent: '没问题',
      updatedMentalState: { variant: 'classic' },
      modelUsed: 'qwen-plus',
      multiFAuditInfos: null
    });
    mockLogAIInteraction.mockResolvedValue(undefined);
    mockParseCustomerResponse.mockReturnValue({ strategy: '回应', content: '没问题', emotion: 'positive' });
  });

  it('should NOT yield intermediate streaming events', async () => {
    const events = await collectEvents(
      maSimulatorConversationService.runSimulatorTurn('conv-1', 'sim-1', { useStreaming: false })
    );

    const types = events.map(e => e.type);
    expect(types).not.toContain('simulator_start');
    expect(types).not.toContain('simulator_done');
    expect(types).not.toContain('facilitator_done');
    expect(types).not.toContain('customer_chunk');
    expect(types).toContain('done');
  });

  it('should use processMAReply instead of streaming pipeline', async () => {
    await collectEvents(
      maSimulatorConversationService.runSimulatorTurn('conv-1', 'sim-1', { useStreaming: false })
    );

    expect(mockProcessMAReply).toHaveBeenCalledTimes(1);
    expect(mockProcessFacilitatorStage).not.toHaveBeenCalled();
    expect(mockStreamCustomerAI).not.toHaveBeenCalled();
  });

  it('should yield done with correct customer content from processMAReply', async () => {
    const events = await collectEvents(
      maSimulatorConversationService.runSimulatorTurn('conv-1', 'sim-1', { useStreaming: false })
    );

    const doneEvent = events.find(e => e.type === 'done')!;
    expect(doneEvent.data).toBeDefined();
    expect(doneEvent.data.customerReply.content).toBe('没问题');
    expect(doneEvent.data.simulatorMessage.content).toBe('你好医生');
    expect(doneEvent.data.simulatorMessage.strategy).toBe('测试');
  });

  it('should still yield streaming events when useStreaming=true (default)', async () => {
    async function* fakeStream() {
      yield { type: 'chunk' as const, content: '好' };
      yield { type: 'done' as const, fullContent: '好', auditInfo: { systemPrompt: 'p', promptTokens: 1, completionTokens: 1, totalTokens: 2, responseTimeMs: 50 } };
    }
    mockStreamCustomerAI.mockReturnValue(fakeStream());
    mockProcessFacilitatorStage.mockResolvedValue({
      facilitatorOutput: { stageInfo: { currentStage: 'opening' }, mentalStateUpdate: {} },
      updatedMentalState: { variant: 'classic' },
      customerContext: { model: 'qwen-plus', customerMessages: [], customerPrompt: 'p' },
      multiFAuditInfos: null, multiFTiming: undefined
    });
    mockParseCustomerResponse.mockReturnValue({ strategy: '回应', content: '好', emotion: 'neutral' });

    const events = await collectEvents(
      maSimulatorConversationService.runSimulatorTurn('conv-1', 'sim-1', { useStreaming: true })
    );

    const types = events.map(e => e.type);
    expect(types).toContain('simulator_start');
    expect(types).toContain('simulator_done');
    expect(types).toContain('facilitator_done');
    expect(types).toContain('customer_chunk');
    expect(types).toContain('done');
    expect(mockProcessMAReply).not.toHaveBeenCalled();
  });
});
