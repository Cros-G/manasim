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
    updatePsychologicalState: jest.fn()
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
});

