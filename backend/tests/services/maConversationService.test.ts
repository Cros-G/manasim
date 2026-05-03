/**
 * MA 对话服务测试
 * 
 * 测试 maConversationService 的核心功能：
 * 1. 创建 MA 对话
 * 2. 发送消息并获取 MA 回复
 * 3. 协调 Facilitator 和 Customer
 */

// Mock 所有依赖
jest.mock('../../src/models/database', () => ({
  db: {
    all: jest.fn(),
    get: jest.fn(),
    run: jest.fn(),
  }
}));

jest.mock('../../src/services/openaiService', () => ({
  openaiService: {
    getClient: jest.fn()
  }
}));

jest.mock('../../src/services/maFacilitatorService', () => ({
  maFacilitatorService: {
    buildFacilitatorPrompt: jest.fn(),
    parseFacilitatorResponse: jest.fn()
  }
}));

jest.mock('../../src/services/maCustomerService', () => ({
  maCustomerService: {
    buildCustomerPrompt: jest.fn(),
    parseCustomerResponse: jest.fn()
  }
}));

jest.mock('../../src/services/sceneService', () => ({
  sceneService: {
    getSceneById: jest.fn()
  }
}));

jest.mock('../../src/services/psychologicalStateManager', () => ({
  psychologicalStateManager: {
    updatePsychologicalState: jest.fn(),
    serializeMarkdownFull: jest.fn().mockReturnValue('(md-full)'),
    serializeMarkdownConcise: jest.fn().mockReturnValue('(md-concise)')
  }
}));

jest.mock('../../src/services/systemSettingsService', () => ({
  systemSettingsService: {
    getPsychologicalStateModel: jest.fn().mockResolvedValue('qwen-plus'),
    getMemoryWindowSize: jest.fn().mockResolvedValue(20),
    getActiveMAVariant: jest.fn().mockResolvedValue('classic'),
    getActiveMALanguage: jest.fn().mockResolvedValue('zh')
  }
}));

jest.mock('../../src/services/psychologicalStateInitializer', () => ({
  psychologicalStateInitializer: {
    initializeFromScript: jest.fn().mockResolvedValue({
      customerState: { trust: { score: 0, progressSummary: '' }, concernPoints: [], keyObjections: [] }
    })
  }
}));

import { db } from '../../src/models/database';
import { openaiService } from '../../src/services/openaiService';
import { maFacilitatorService } from '../../src/services/maFacilitatorService';
import { maCustomerService } from '../../src/services/maCustomerService';
import { sceneService } from '../../src/services/sceneService';
import { psychologicalStateManager } from '../../src/services/psychologicalStateManager';
import { maConversationService } from '../../src/services/maConversationService';

describe('maConversationService', () => {
  // Mock OpenAI client
  const mockOpenAIClient = {
    chat: {
      completions: {
        create: jest.fn()
      }
    }
  };

  beforeEach(() => {
    jest.clearAllMocks();
    (openaiService.getClient as jest.Mock).mockReturnValue(mockOpenAIClient);
  });

  // ========== processMAReply 测试 ==========
  describe('processMAReply', () => {
    const mockScene = {
      id: 'scene-1',
      name: '测试场景',
      roleInfo: '你是李主任，医院科室主任',
      visitGoal: '介绍新产品',
      time: '30分钟',
      dialog_procedure: '开场 -> 信息传递',
      ending_sign: '客户表示需要时间考虑'
    };

    const mockConversation = {
      id: 'conv-1',
      task_id: 'scene-1',
      psychological_state: JSON.stringify({
        customerState: {
          trust: { score: 0, progressSummary: '' },
          concernPoints: [],
          keyObjections: []
        }
      })
    };

    const mockFacilitatorOutput = {
      stageInfo: {
        current_stage_id: 'opening_1',
        current_stage_type: 'opening',
        why_current_stage: '对话刚开始'
      },
      mentalStateUpdate: {
        trust: { score: 1, progressSummary: '销售态度友好' }
      }
    };

    const mockCustomerOutput = {
      strategy: '礼貌回应',
      content: '你好，请坐。'
    };

    it('应该成功处理 MA 回复流程', async () => {
      // Arrange
      (sceneService.getSceneById as jest.Mock).mockResolvedValue(mockScene);
      (db.get as jest.Mock).mockResolvedValue(mockConversation);
      (db.all as jest.Mock).mockResolvedValue([]);  // 没有历史消息
      (maFacilitatorService.buildFacilitatorPrompt as jest.Mock).mockResolvedValue('facilitator prompt');
      (maFacilitatorService.parseFacilitatorResponse as jest.Mock).mockReturnValue(mockFacilitatorOutput);
      (maCustomerService.buildCustomerPrompt as jest.Mock).mockResolvedValue('customer prompt');
      (maCustomerService.parseCustomerResponse as jest.Mock).mockReturnValue(mockCustomerOutput);
      (psychologicalStateManager.updatePsychologicalState as jest.Mock).mockReturnValue({
        customerState: {
          trust: { score: 1, progressSummary: '销售态度友好' },
          concernPoints: [],
          keyObjections: []
        }
      });
      
      mockOpenAIClient.chat.completions.create
        .mockResolvedValueOnce({
          choices: [{ message: { content: 'facilitator response' } }],
          usage: { total_tokens: 100 }
        })
        .mockResolvedValueOnce({
          choices: [{ message: { content: 'customer response' } }],
          usage: { total_tokens: 50 }
        });

      // Act
      const result = await maConversationService.processMAReply(
        'conv-1',
        '你好',
        'gpt-4'
      );

      // Assert
      expect(maFacilitatorService.buildFacilitatorPrompt).toHaveBeenCalled();
      expect(maCustomerService.buildCustomerPrompt).toHaveBeenCalled();
      expect(mockOpenAIClient.chat.completions.create).toHaveBeenCalledTimes(2);
      expect(result.finalContent).toBe('你好，请坐。');
      expect(result.facilitatorOutput.stageInfo.current_stage_type).toBe('opening');
    });

    it('当 Facilitator 调用失败时应该抛出错误', async () => {
      // Arrange
      (sceneService.getSceneById as jest.Mock).mockResolvedValue(mockScene);
      (db.get as jest.Mock).mockResolvedValue(mockConversation);
      (maFacilitatorService.buildFacilitatorPrompt as jest.Mock).mockResolvedValue('prompt');
      mockOpenAIClient.chat.completions.create.mockRejectedValue(new Error('API Error'));

      // Act & Assert
      await expect(maConversationService.processMAReply('conv-1', '你好', 'gpt-4'))
        .rejects.toThrow();
    });

    it('当 Facilitator 输出解析失败时应该抛出错误', async () => {
      // Arrange
      (sceneService.getSceneById as jest.Mock).mockResolvedValue(mockScene);
      (db.get as jest.Mock).mockResolvedValue(mockConversation);
      (maFacilitatorService.buildFacilitatorPrompt as jest.Mock).mockResolvedValue('prompt');
      mockOpenAIClient.chat.completions.create.mockResolvedValue({
        choices: [{ message: { content: 'invalid json' } }],
        usage: { total_tokens: 100 }
      });
      (maFacilitatorService.parseFacilitatorResponse as jest.Mock).mockImplementation(() => {
        throw new Error('解析失败');
      });

      // Act & Assert
      await expect(maConversationService.processMAReply('conv-1', '你好', 'gpt-4'))
        .rejects.toThrow();
    });

    it('应该正确传递环节类型给 Customer', async () => {
      // Arrange
      const facilitatorOutputWithType = {
        ...mockFacilitatorOutput,
        stageInfo: {
          ...mockFacilitatorOutput.stageInfo,
          current_stage_type: 'value_demonstration'
        }
      };

      (sceneService.getSceneById as jest.Mock).mockResolvedValue(mockScene);
      (db.get as jest.Mock).mockResolvedValue(mockConversation);
      (db.all as jest.Mock).mockResolvedValue([]);  // 没有历史消息
      (maFacilitatorService.buildFacilitatorPrompt as jest.Mock).mockResolvedValue('facilitator prompt');
      (maFacilitatorService.parseFacilitatorResponse as jest.Mock).mockReturnValue(facilitatorOutputWithType);
      (maCustomerService.buildCustomerPrompt as jest.Mock).mockResolvedValue('customer prompt');
      (maCustomerService.parseCustomerResponse as jest.Mock).mockReturnValue(mockCustomerOutput);
      (psychologicalStateManager.updatePsychologicalState as jest.Mock).mockReturnValue({});
      
      mockOpenAIClient.chat.completions.create
        .mockResolvedValueOnce({
          choices: [{ message: { content: 'facilitator response' } }],
          usage: { total_tokens: 100 }
        })
        .mockResolvedValueOnce({
          choices: [{ message: { content: 'customer response' } }],
          usage: { total_tokens: 50 }
        });

      // Act
      await maConversationService.processMAReply('conv-1', '介绍一下产品', 'gpt-4');

      // Assert
      expect(maCustomerService.buildCustomerPrompt).toHaveBeenCalledWith(
        expect.objectContaining({
          stageType: 'value_demonstration'
        })
      );
    });
  });

  // ========== formatDialogHistoryText 测试 ==========
  describe('formatDialogHistoryText', () => {
    it('应该正确将消息格式化为「客户:/销售:」文本', () => {
      const messages = [
        { id: '1', conversation_id: 'c1', role: 'assistant', content: '你好，请问有什么事？', timestamp: '' },
        { id: '2', conversation_id: 'c1', role: 'user', content: '你好，我是销售小王', timestamp: '' },
        { id: '3', conversation_id: 'c1', role: 'assistant', content: '请坐，什么产品？', timestamp: '' }
      ];

      // 通过 any 访问私有方法
      const result = (maConversationService as any).formatDialogHistoryText(messages);

      expect(result).toBe(
        '客户: 你好，请问有什么事？\n销售: 你好，我是销售小王\n客户: 请坐，什么产品？'
      );
    });

    it('空消息数组应该返回空字符串', () => {
      const result = (maConversationService as any).formatDialogHistoryText([]);
      expect(result).toBe('');
    });

    it('应该过滤非 user/assistant 角色的消息', () => {
      const messages = [
        { id: '1', conversation_id: 'c1', role: 'system', content: '系统消息', timestamp: '' },
        { id: '2', conversation_id: 'c1', role: 'user', content: '销售的话', timestamp: '' },
        { id: '3', conversation_id: 'c1', role: 'assistant', content: '客户的话', timestamp: '' }
      ];

      const result = (maConversationService as any).formatDialogHistoryText(messages);

      expect(result).toBe('销售: 销售的话\n客户: 客户的话');
    });
  });

  // ========== getRecentNTurnsText 测试 ==========
  describe('getRecentNTurnsText', () => {
    const mkMsg = (role: string, content: string) => ({
      id: '', conversation_id: '', role, content, timestamp: ''
    });

    it('超过5轮时应只取最近5轮（10条消息）', () => {
      // 构造12条 user/assistant 消息（6轮）
      const messages = [];
      for (let i = 1; i <= 6; i++) {
        messages.push(mkMsg('user', `销售第${i}句`));
        messages.push(mkMsg('assistant', `客户第${i}句`));
      }

      const result = (maConversationService as any).getRecentNTurnsText(messages, 5);

      // 应该从第2轮开始（跳过第1轮）
      expect(result).not.toContain('销售第1句');
      expect(result).toContain('销售第2句');
      expect(result).toContain('客户第6句');
    });

    it('不满5轮时应返回全部', () => {
      const messages = [
        mkMsg('user', '销售话1'),
        mkMsg('assistant', '客户话1'),
        mkMsg('user', '销售话2'),
        mkMsg('assistant', '客户话2')
      ];

      const result = (maConversationService as any).getRecentNTurnsText(messages, 5);

      expect(result).toBe(
        '销售: 销售话1\n客户: 客户话1\n销售: 销售话2\n客户: 客户话2'
      );
    });

    it('应过滤掉 system 消息再计算轮次', () => {
      const messages = [
        mkMsg('system', '系统消息'),
        mkMsg('user', '销售话1'),
        mkMsg('assistant', '客户话1'),
        mkMsg('system', '又一条系统消息'),
        mkMsg('user', '销售话2'),
        mkMsg('assistant', '客户话2')
      ];

      const result = (maConversationService as any).getRecentNTurnsText(messages, 5);

      // system 被过滤后只有4条，不满5轮，全部返回
      expect(result).toBe(
        '销售: 销售话1\n客户: 客户话1\n销售: 销售话2\n客户: 客户话2'
      );
    });

    it('空消息数组应返回空字符串', () => {
      const result = (maConversationService as any).getRecentNTurnsText([], 5);
      expect(result).toBe('');
    });
  });

  // ========== formatDialogProcedure 测试 ==========
  describe('formatDialogProcedure', () => {
    it('应该正确格式化对话流程', () => {
      // Arrange
      const stageDetails = [
        { stage_name: '开场', stage_code: 'opening_1', stage_summary: '建立信任' },
        { stage_name: '信息传递', stage_code: 'value_demonstration_1', stage_summary: '介绍产品' }
      ];
      const keyMessages = [
        { id: 'KM01', content: '产品特点1' },
        { id: 'KM02', content: '产品特点2' }
      ];

      // Act
      const result = maConversationService.formatDialogProcedure(stageDetails, keyMessages, []);

      // Assert
      expect(result).toContain('开场');
      expect(result).toContain('信息传递');
    });

    it('当没有环节详情时应该返回空字符串', () => {
      // Act
      const result = maConversationService.formatDialogProcedure([], [], []);

      // Assert
      expect(result).toBe('');
    });
  });

  // ========== regenerateLastReply 测试（Bug #1 回归） ==========
  describe('regenerateLastReply', () => {
    const mockScene = {
      id: 'scene-1',
      name: '测试场景',
      roleInfo: '你是李主任',
      visitGoal: '介绍新产品',
      time: '30分钟',
      dialog_procedure: '开场',
      ending_sign: '客户表示需要时间考虑'
    };

    const mockConversation = {
      id: 'conv-1',
      task_id: 'scene-1',
      psychological_state: JSON.stringify({
        customerState: { trust: { score: 2, progressSummary: '当前' }, concernPoints: [], keyObjections: [] }
      })
    };

    const lastAssistantMessage = {
      id: 'msg-assistant-2',
      conversation_id: 'conv-1',
      role: 'assistant',
      content: '原始的 AI 回复内容',
      timestamp: '2025-01-01T10:00:02Z',
      parsed_info: JSON.stringify({ strategy: '原策略' }),
      psychological_state: JSON.stringify({
        customerState: { trust: { score: 2, progressSummary: '当前' }, concernPoints: [], keyObjections: [] }
      })
    };

    const previousAssistantMessage = {
      id: 'msg-assistant-1',
      conversation_id: 'conv-1',
      role: 'assistant',
      content: '之前的 AI 回复',
      timestamp: '2025-01-01T10:00:00Z',
      parsed_info: null,
      psychological_state: JSON.stringify({
        customerState: { trust: { score: 1, progressSummary: '之前' }, concernPoints: [], keyObjections: [] }
      })
    };

    const userMessage = {
      id: 'msg-user-1',
      conversation_id: 'conv-1',
      role: 'user',
      content: '销售的最后一句话',
      timestamp: '2025-01-01T10:00:01Z'
    };

    it('processMAReply 成功时不应触发补偿写回', async () => {
      // Arrange
      const allMessages = [previousAssistantMessage, userMessage, lastAssistantMessage];
      (db.all as jest.Mock).mockResolvedValue(allMessages);
      (db.get as jest.Mock).mockResolvedValue(mockConversation);
      (db.run as jest.Mock).mockResolvedValue(undefined);

      (sceneService.getSceneById as jest.Mock).mockResolvedValue(mockScene);
      (maFacilitatorService.buildFacilitatorPrompt as jest.Mock).mockResolvedValue('p');
      (maFacilitatorService.parseFacilitatorResponse as jest.Mock).mockReturnValue({
        stageInfo: { current_stage_id: 'opening_1', current_stage_type: 'opening', why_current_stage: '' },
        mentalStateUpdate: { trust: { score: 3, progressSummary: '新' } }
      });
      (maCustomerService.buildCustomerPrompt as jest.Mock).mockResolvedValue('p');
      (maCustomerService.parseCustomerResponse as jest.Mock).mockReturnValue({
        strategy: '新策略',
        content: '新的 AI 回复内容'
      });
      (psychologicalStateManager.updatePsychologicalState as jest.Mock).mockReturnValue({
        customerState: { trust: { score: 3, progressSummary: '新' }, concernPoints: [], keyObjections: [] }
      });
      mockOpenAIClient.chat.completions.create
        .mockResolvedValueOnce({ choices: [{ message: { content: 'f' } }], usage: { total_tokens: 1 } })
        .mockResolvedValueOnce({ choices: [{ message: { content: 'c' } }], usage: { total_tokens: 1 } });

      // Act
      const result = await maConversationService.regenerateLastReply('conv-1');

      // Assert：返回新内容
      expect(result.finalContent).toBe('新的 AI 回复内容');

      // Assert：不应有补偿性的 INSERT messages 调用（即原消息不应被重新插入）
      const insertCalls = (db.run as jest.Mock).mock.calls.filter(
        (call) => typeof call[0] === 'string' && call[0].includes('INSERT INTO messages')
      );
      expect(insertCalls).toHaveLength(0);
    });

    it('processMAReply 失败时应补偿写回原 assistant 消息和原心理状态（Bug #1 回归）', async () => {
      // Arrange：DB 状态
      const allMessages = [previousAssistantMessage, userMessage, lastAssistantMessage];
      (db.all as jest.Mock).mockResolvedValue(allMessages);
      (db.get as jest.Mock).mockResolvedValue(mockConversation);
      (db.run as jest.Mock).mockResolvedValue(undefined);

      // 让 LLM 失败
      (sceneService.getSceneById as jest.Mock).mockResolvedValue(mockScene);
      (maFacilitatorService.buildFacilitatorPrompt as jest.Mock).mockResolvedValue('prompt');
      mockOpenAIClient.chat.completions.create.mockRejectedValue(new Error('LLM API timeout'));

      // Act + Assert：原始错误应被抛出
      await expect(maConversationService.regenerateLastReply('conv-1')).rejects.toThrow('LLM API timeout');

      // Assert：核心 - 补偿性的 INSERT 必须出现，且使用原消息的 id 与 content
      const insertCalls = (db.run as jest.Mock).mock.calls.filter(
        (call) => typeof call[0] === 'string' && call[0].includes('INSERT INTO messages')
      );
      expect(insertCalls.length).toBeGreaterThanOrEqual(1);

      const compensationInsert = insertCalls[0]!;
      const params = compensationInsert[1] as any[];
      // 至少要包含 id 和 content
      expect(params).toContain(lastAssistantMessage.id);
      expect(params).toContain(lastAssistantMessage.content);

      // Assert：心理状态应被恢复回原值（即 lastAssistantMessage.psychological_state 的状态对象）
      const restoreStateCalls = (db.run as jest.Mock).mock.calls.filter(
        (call) =>
          typeof call[0] === 'string' &&
          call[0].includes('UPDATE conversations') &&
          call[0].includes('psychological_state')
      );
      // 至少有一次最终的恢复 update（除了删除前的回滚）
      expect(restoreStateCalls.length).toBeGreaterThanOrEqual(1);
      const finalRestore = restoreStateCalls[restoreStateCalls.length - 1]!;
      const restoreParams = finalRestore[1] as any[];
      // 恢复时应该用原 lastAssistantMessage 的状态（即被删前的 conversations 状态）
      const restoredState = JSON.parse(restoreParams[0] as string);
      expect(restoredState.customerState.trust.score).toBe(2);
    });
  });
});

