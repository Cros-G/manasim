/**
 * MA Multi-Facilitator 服务测试
 * 
 * 测试 maMultiFacilitatorService 的核心功能：
 * 1. 信任度判定 (evaluateTrust)
 * 2. 环节信息判定 (evaluateStage)
 * 3. 认知状态更新 (updateState)
 * 4. 并行调用与合并 (processParallel)
 */

import { MultiFacilitatorContext } from '../../src/types/ma';

// Mock 依赖
jest.mock('../../src/services/maPromptService', () => ({
  maPromptService: {
    getPromptByType: jest.fn(),
    renderPrompt: jest.fn()
  }
}));

// Mock OpenAI client
const mockCreate = jest.fn();
const mockClient = {
  chat: {
    completions: {
      create: mockCreate
    }
  }
};

jest.mock('../../src/services/openaiService', () => ({
  openaiService: {
    getClient: jest.fn(() => mockClient)
  }
}));

jest.mock('../../src/services/systemSettingsService', () => ({
  systemSettingsService: {
    getActiveMAVariant: jest.fn().mockResolvedValue('classic'),
    getActiveMALanguage: jest.fn().mockResolvedValue('zh')
  }
}));

import { maPromptService } from '../../src/services/maPromptService';
import { systemSettingsService } from '../../src/services/systemSettingsService';
import { maMultiFacilitatorService } from '../../src/services/maMultiFacilitatorService';

describe('maMultiFacilitatorService', () => {
  // 测试用的上下文
  const mockContext: MultiFacilitatorContext = {
    conversationId: 'test-conv-001',
    dialogHistory: [
      { role: 'user', content: '你好，我是销售小王' },
      { role: 'assistant', content: '你好，请问有什么事？' }
    ],
    currentPsychState: {
      customerState: {
        trust: { score: 3, progressSummary: '' },
        concernPoints: [
          { id: 'C01', concern: '产品疗效', status: 'dormant', progressSummary: '' }
        ],
        keyObjections: [
          { id: 'OBJ01', objection: '副作用担忧', status: 'unvoiced', progressSummary: '' }
        ]
      }
    },
    scene: {
      id: 'scene-001',
      name: '测试场景',
      role_info: '李主任',
      detailed_background: '医院科室主任',
      dialog_procedure: '开场 -> 信息传递',
      ending_sign: '客户表示需要考虑'
    },
    model: 'qwen-plus'
  };

  beforeEach(() => {
    jest.clearAllMocks();
    mockCreate.mockReset();
    // 每个测试前重置 variant 为 classic（clearAllMocks 不重置 mock 实现）
    (systemSettingsService.getActiveMAVariant as jest.Mock).mockResolvedValue('classic');
  });

  // Helper: mock AI response
  const mockAIResponse = (content: string) => {
    mockCreate.mockResolvedValueOnce({
      choices: [{ message: { content } }]
    });
  };

  // ========== evaluateTrust 测试 ==========
  describe('evaluateTrust', () => {
    it('应该正确解析信任度判定结果', async () => {
      // Arrange
      const mockPrompt = '信任度判定提示词';
      
      (maPromptService.getPromptByType as jest.Mock).mockResolvedValue({
        template: mockPrompt,
        variables: []
      });
      (maPromptService.renderPrompt as jest.Mock).mockReturnValue(mockPrompt);
      mockAIResponse(`\`\`\`json
{
  "trust": {
    "score": 4,
    "progressSummary": "销售专业，信任提升"
  }
}
\`\`\``);

      // Act
      const result = await maMultiFacilitatorService.evaluateTrust(mockContext);

      // Assert
      expect(maPromptService.getPromptByType).toHaveBeenCalledWith('facilitator_trust');
      expect(result.trust.score).toBe(4);
      expect(result.trust.progressSummary).toBe('销售专业，信任提升');
      expect(result.durationMs).toBeGreaterThanOrEqual(0);
    });

    it('当 AI 返回无效 JSON 时应该使用默认值', async () => {
      // Arrange
      const mockPrompt = '信任度判定提示词';

      (maPromptService.getPromptByType as jest.Mock).mockResolvedValue({
        template: mockPrompt,
        variables: []
      });
      (maPromptService.renderPrompt as jest.Mock).mockReturnValue(mockPrompt);
      mockAIResponse('这不是有效的 JSON');

      // Act
      const result = await maMultiFacilitatorService.evaluateTrust(mockContext);

      // Assert
      expect(result.trust.score).toBe(3); // 默认值
      expect(result.trust.progressSummary).toBe('(解析失败)');
    });

    it('Classic 版有 fullDialogHistoryText 时，应注入对话历史变量并发固定 user 消息', async () => {
      // Arrange
      (systemSettingsService.getActiveMAVariant as jest.Mock).mockResolvedValue('classic');
      
      const contextWithHistory: MultiFacilitatorContext = {
        ...mockContext,
        fullDialogHistoryText: '销售: 你好\n客户: 你好，请问有什么事？',
        recentFiveTurnsText: '销售: 你好\n客户: 你好，请问有什么事？'
      };

      const mockPrompt = '信任度提示词';

      (maPromptService.getPromptByType as jest.Mock).mockResolvedValue({
        template: mockPrompt,
        variables: []
      });
      (maPromptService.renderPrompt as jest.Mock).mockReturnValue(mockPrompt);
      mockAIResponse(`\`\`\`json
{ "trust": { "score": 4, "progressSummary": "信任提升" } }
\`\`\``);

      // Act
      const result = await maMultiFacilitatorService.evaluateTrust(contextWithHistory);

      // Assert - 验证 renderPrompt 被调用时包含对话历史变量
      expect(maPromptService.renderPrompt).toHaveBeenCalledWith(
        mockPrompt,
        expect.objectContaining({
          dialogHistory: '销售: 你好\n客户: 你好，请问有什么事？',
          '5turns_dialog_history': '销售: 你好\n客户: 你好，请问有什么事？'
        })
      );

      // Assert - Classic 版用固定 user 消息
      expect(mockCreate).toHaveBeenCalledWith(
        expect.objectContaining({
          messages: [
            { role: 'system', content: mockPrompt },
            { role: 'user', content: '请输出信任度评估。' }
          ]
        })
      );

      expect(result.trust.score).toBe(4);
    });

    it('H 版即使传了 fullDialogHistoryText 也应保持原方式（消息对）', async () => {
      // Arrange
      (systemSettingsService.getActiveMAVariant as jest.Mock).mockResolvedValue('h');
      
      const contextWithHistory: MultiFacilitatorContext = {
        ...mockContext,
        fullDialogHistoryText: '销售: 你好\n客户: 你好'
      };

      const mockPrompt = 'H版信任度提示词';

      (maPromptService.getPromptByType as jest.Mock).mockResolvedValue({
        template: mockPrompt,
        variables: []
      });
      (maPromptService.renderPrompt as jest.Mock).mockReturnValue(mockPrompt);
      mockAIResponse(`\`\`\`json
{ "anger": { "score": 6, "progressSummary": "客户愤怒" } }
\`\`\``);

      // Act
      const result = await maMultiFacilitatorService.evaluateTrust(contextWithHistory);

      // Assert - H 版仍用消息对（不是固定 user 消息）
      const callArgs = mockCreate.mock.calls[0][0];
      expect(callArgs.messages.length).toBeGreaterThan(2);

      // Assert - H 版返回 anger 映射到 trust
      expect(result.trust.score).toBe(6);
    });
  });

  // ========== evaluateStage 测试 ==========
  describe('evaluateStage', () => {
    it('应该正确解析环节信息判定结果', async () => {
      // Arrange
      const mockPrompt = '环节判定提示词';

      (maPromptService.getPromptByType as jest.Mock).mockResolvedValue({
        template: mockPrompt,
        variables: []
      });
      (maPromptService.renderPrompt as jest.Mock).mockReturnValue(mockPrompt);
      mockAIResponse(`\`\`\`json
{
  "current_stage_id": "value_demonstration_1",
  "current_stage_type": "value_demonstration",
  "why_current_stage": "销售正在介绍产品"
}
\`\`\``);

      // Act
      const result = await maMultiFacilitatorService.evaluateStage(mockContext);

      // Assert
      expect(maPromptService.getPromptByType).toHaveBeenCalledWith('facilitator_stage');
      expect(result.current_stage_id).toBe('value_demonstration_1');
      expect(result.current_stage_type).toBe('value_demonstration');
      expect(result.why_current_stage).toBe('销售正在介绍产品');
    });

    it('当 AI 返回无效 JSON 时应该使用默认值', async () => {
      // Arrange
      const mockPrompt = '环节判定提示词';

      (maPromptService.getPromptByType as jest.Mock).mockResolvedValue({
        template: mockPrompt,
        variables: []
      });
      (maPromptService.renderPrompt as jest.Mock).mockReturnValue(mockPrompt);
      mockAIResponse('这不是有效的 JSON');

      // Act
      const result = await maMultiFacilitatorService.evaluateStage(mockContext);

      // Assert
      expect(result.current_stage_id).toBe('opening_1'); // 默认值
      expect(result.current_stage_type).toBe('opening'); // 默认值
    });

    it('Classic 版有 fullDialogHistoryText 时，应注入对话历史变量并发固定 user 消息', async () => {
      // Arrange
      (systemSettingsService.getActiveMAVariant as jest.Mock).mockResolvedValue('classic');
      
      const contextWithHistory: MultiFacilitatorContext = {
        ...mockContext,
        fullDialogHistoryText: '销售: 你好\n客户: 你好，请问有什么事？',
        recentFiveTurnsText: '销售: 你好\n客户: 你好，请问有什么事？'
      };

      const mockPrompt = '环节判定提示词';

      (maPromptService.getPromptByType as jest.Mock).mockResolvedValue({
        template: mockPrompt,
        variables: []
      });
      (maPromptService.renderPrompt as jest.Mock).mockReturnValue(mockPrompt);
      mockAIResponse(`\`\`\`json
{ "current_stage_id": "probing_1", "current_stage_type": "probing", "why_current_stage": "正在探寻需求" }
\`\`\``);

      // Act
      const result = await maMultiFacilitatorService.evaluateStage(contextWithHistory);

      // Assert - 验证 renderPrompt 包含对话历史变量
      expect(maPromptService.renderPrompt).toHaveBeenCalledWith(
        mockPrompt,
        expect.objectContaining({
          dialogHistory: '销售: 你好\n客户: 你好，请问有什么事？',
          '5turns_dialog_history': '销售: 你好\n客户: 你好，请问有什么事？'
        })
      );

      // Assert - Classic 版用固定 user 消息
      expect(mockCreate).toHaveBeenCalledWith(
        expect.objectContaining({
          messages: [
            { role: 'system', content: mockPrompt },
            { role: 'user', content: '请输出环节判定。' }
          ]
        })
      );

      expect(result.current_stage_type).toBe('probing');
    });

    it('H 版即使传了 fullDialogHistoryText 也应保持原方式（消息对）', async () => {
      // Arrange
      (systemSettingsService.getActiveMAVariant as jest.Mock).mockResolvedValue('h');
      
      const contextWithHistory: MultiFacilitatorContext = {
        ...mockContext,
        fullDialogHistoryText: '销售: 你好\n客户: 你好'
      };

      const mockPrompt = 'H版环节判定提示词';

      (maPromptService.getPromptByType as jest.Mock).mockResolvedValue({
        template: mockPrompt,
        variables: []
      });
      (maPromptService.renderPrompt as jest.Mock).mockReturnValue(mockPrompt);
      mockAIResponse(`\`\`\`json
{ "current_stage_id": "emotional_containment_1", "current_stage_type": "emotional_containment", "why_current_stage": "客户情绪激动" }
\`\`\``);

      // Act
      const result = await maMultiFacilitatorService.evaluateStage(contextWithHistory);

      // Assert - H 版仍用消息对
      const callArgs = mockCreate.mock.calls[0][0];
      expect(callArgs.messages.length).toBeGreaterThan(2);

      expect(result.current_stage_type).toBe('emotional_containment');
    });
  });

  // ========== updateState 测试 ==========
  describe('updateState', () => {
    it('应该正确解析认知状态更新结果', async () => {
      // Arrange
      const mockPrompt = '状态更新提示词';

      (maPromptService.getPromptByType as jest.Mock).mockResolvedValue({
        template: mockPrompt,
        variables: []
      });
      (maPromptService.renderPrompt as jest.Mock).mockReturnValue(mockPrompt);
      mockAIResponse(`\`\`\`json
{
  "concernPoints": [
    {
      "id": "C01",
      "status": "in-depth",
      "progressSummary": "已提及产品疗效"
    }
  ],
  "keyObjections": [
    {
      "id": "OBJ01",
      "status": "voiced",
      "progressSummary": "客户提出副作用担忧"
    }
  ]
}
\`\`\``);

      // Act
      const result = await maMultiFacilitatorService.updateState(mockContext);

      // Assert
      expect(maPromptService.getPromptByType).toHaveBeenCalledWith('facilitator_state');
      expect(result.concernPoints).toHaveLength(1);
      expect(result.concernPoints?.[0]?.id).toBe('C01');
      expect(result.concernPoints?.[0]?.status).toBe('in-depth');
      expect(result.keyObjections).toHaveLength(1);
      expect(result.keyObjections?.[0]?.id).toBe('OBJ01');
      expect(result.keyObjections?.[0]?.status).toBe('voiced');
    });

    it('当 AI 返回空更新时应该返回空数组', async () => {
      // Arrange
      const mockPrompt = '状态更新提示词';

      (maPromptService.getPromptByType as jest.Mock).mockResolvedValue({
        template: mockPrompt,
        variables: []
      });
      (maPromptService.renderPrompt as jest.Mock).mockReturnValue(mockPrompt);
      mockAIResponse(`\`\`\`json
{}
\`\`\``);

      // Act
      const result = await maMultiFacilitatorService.updateState(mockContext);

      // Assert
      expect(result.concernPoints).toBeUndefined();
      expect(result.keyObjections).toBeUndefined();
    });

    // ========== Classic 新逻辑：对话历史作为模板变量 ==========
    it('Classic 版有 fullDialogHistoryText 时，应注入 dialogHistory 变量并发固定 user 消息', async () => {
      // Arrange
      (systemSettingsService.getActiveMAVariant as jest.Mock).mockResolvedValue('classic');
      
      const contextWithHistory: MultiFacilitatorContext = {
        ...mockContext,
        fullDialogHistoryText: '客户: 你好，请问有什么事？\n销售: 你好，我是销售小王'
      };

      const mockPrompt = '含对话历史的提示词';

      (maPromptService.getPromptByType as jest.Mock).mockResolvedValue({
        template: mockPrompt,
        variables: []
      });
      (maPromptService.renderPrompt as jest.Mock).mockReturnValue(mockPrompt);
      mockAIResponse(`\`\`\`json
{
  "concernPoints": [
    { "id": "C01", "status": "activated", "progressSummary": "开始讨论" }
  ]
}
\`\`\``);

      // Act
      const result = await maMultiFacilitatorService.updateState(contextWithHistory);

      // Assert - 验证 renderPrompt 被调用时包含 dialogHistory 变量
      expect(maPromptService.renderPrompt).toHaveBeenCalledWith(
        mockPrompt,
        expect.objectContaining({
          dialogHistory: '客户: 你好，请问有什么事？\n销售: 你好，我是销售小王'
        })
      );

      // Assert - 验证 AI 调用的消息格式：system + 固定 user 消息
      expect(mockCreate).toHaveBeenCalledWith(
        expect.objectContaining({
          messages: [
            { role: 'system', content: mockPrompt },
            { role: 'user', content: '请输出认知状态的更新。' }
          ]
        })
      );

      // Assert - 结果正常解析
      expect(result.concernPoints).toHaveLength(1);
      expect(result.concernPoints?.[0]?.status).toBe('activated');
    });

    it('H 版应保持原方式（对话历史作为消息对），即使传了 fullDialogHistoryText', async () => {
      // Arrange
      (systemSettingsService.getActiveMAVariant as jest.Mock).mockResolvedValue('h');
      
      const contextWithHistory: MultiFacilitatorContext = {
        ...mockContext,
        fullDialogHistoryText: '客户: 你好\n销售: 你好'
      };

      const mockPrompt = 'H版提示词';

      (maPromptService.getPromptByType as jest.Mock).mockResolvedValue({
        template: mockPrompt,
        variables: []
      });
      (maPromptService.renderPrompt as jest.Mock).mockReturnValue(mockPrompt);
      mockAIResponse(`\`\`\`json
{
  "demands": [
    { "id": "D01", "status": "unmet", "progressSummary": "未处理" }
  ]
}
\`\`\``);

      // Act
      const result = await maMultiFacilitatorService.updateState(contextWithHistory);

      // Assert - H 版也会注入 dialogHistory（模板不引用就不影响）
      expect(maPromptService.renderPrompt).toHaveBeenCalledWith(
        mockPrompt,
        expect.objectContaining({
          dialogHistory: '客户: 你好\n销售: 你好'
        })
      );

      // Assert - H 版仍用原方式（对话历史作为消息对）
      expect(mockCreate).toHaveBeenCalledWith(
        expect.objectContaining({
          messages: expect.arrayContaining([
            { role: 'system', content: mockPrompt },
            { role: 'user', content: '你好，我是销售小王' },
            { role: 'assistant', content: '你好，请问有什么事？' }
          ])
        })
      );

      // Assert - H 版字段正常解析
      expect(result.demands).toHaveLength(1);
      expect(result.demands?.[0]?.status).toBe('unmet');
    });

    it('有 recentFiveTurnsText 时应注入 5turns_dialog_history 渲染变量', async () => {
      // Arrange
      (systemSettingsService.getActiveMAVariant as jest.Mock).mockResolvedValue('classic');
      
      const contextWith5Turns: MultiFacilitatorContext = {
        ...mockContext,
        fullDialogHistoryText: '完整历史',
        recentFiveTurnsText: '客户: 最近的话\n销售: 最近的回复'
      };

      const mockPrompt = '含5轮历史的提示词';

      (maPromptService.getPromptByType as jest.Mock).mockResolvedValue({
        template: mockPrompt,
        variables: []
      });
      (maPromptService.renderPrompt as jest.Mock).mockReturnValue(mockPrompt);
      mockAIResponse(`\`\`\`json
{ "concernPoints": [{ "id": "C01", "status": "activated", "progressSummary": "讨论中" }] }
\`\`\``);

      // Act
      await maMultiFacilitatorService.updateState(contextWith5Turns);

      // Assert - 验证 renderPrompt 同时注入了两个对话历史变量
      expect(maPromptService.renderPrompt).toHaveBeenCalledWith(
        mockPrompt,
        expect.objectContaining({
          dialogHistory: '完整历史',
          '5turns_dialog_history': '客户: 最近的话\n销售: 最近的回复'
        })
      );
    });

    it('Classic 版无 fullDialogHistoryText 时应兜底到原方式', async () => {
      // Arrange
      (systemSettingsService.getActiveMAVariant as jest.Mock).mockResolvedValue('classic');
      
      // mockContext 不包含 fullDialogHistoryText
      const mockPrompt = '提示词';

      (maPromptService.getPromptByType as jest.Mock).mockResolvedValue({
        template: mockPrompt,
        variables: []
      });
      (maPromptService.renderPrompt as jest.Mock).mockReturnValue(mockPrompt);
      mockAIResponse(`\`\`\`json
{ "concernPoints": [{ "id": "C01", "status": "dormant", "progressSummary": "" }] }
\`\`\``);

      // Act
      await maMultiFacilitatorService.updateState(mockContext);

      // Assert - 验证使用了原方式（消息对，不是固定消息）
      expect(mockCreate).toHaveBeenCalledWith(
        expect.objectContaining({
          messages: expect.arrayContaining([
            { role: 'system', content: mockPrompt },
            { role: 'user', content: '你好，我是销售小王' }
          ])
        })
      );

      // Assert - 不应只有两条消息（system + 固定 user）
      const callArgs = mockCreate.mock.calls[0][0];
      expect(callArgs.messages.length).toBeGreaterThan(2);
    });
  });

  // ========== processParallel 测试 ==========
  describe('processParallel', () => {
    /**
     * 并行执行下 mockResolvedValueOnce 顺序不可靠
     * 改用统一返回包含所有字段的 JSON，确保每个子任务都能解析出自己需要的字段
     */
    const mockAllFieldsResponse = (trustScore: number, stageId: string, stageType: string, concernStatus?: string) => {
      const content = JSON.stringify({
        trust: { score: trustScore, progressSummary: '信任变化' },
        current_stage_id: stageId,
        current_stage_type: stageType,
        why_current_stage: '阶段信息',
        concernPoints: concernStatus ? [{ id: 'C01', status: concernStatus, progressSummary: '进行中' }] : undefined,
        newItems: [],
        hasDivergence: false, direction: '', degree: 'none', reasoning: ''
      });
      mockCreate.mockResolvedValue({
        choices: [{ message: { content: `\`\`\`json\n${content}\n\`\`\`` } }]
      });
    };

    it('应该并行调用三个子任务并正确合并结果', async () => {
      // Arrange
      const mockPrompt = '提示词';

      (maPromptService.getPromptByType as jest.Mock).mockResolvedValue({
        template: mockPrompt,
        variables: []
      });
      (maPromptService.renderPrompt as jest.Mock).mockReturnValue(mockPrompt);
      
      // 每次调用都返回包含全部字段的响应，各子任务各取所需
      mockAllFieldsResponse(4, 'value_demonstration_1', 'value_demonstration', 'in-depth');

      // Act
      const result = await maMultiFacilitatorService.processParallel(mockContext);

      // Assert
      expect(result.stageInfo.current_stage_id).toBe('value_demonstration_1');
      expect(result.stageInfo.current_stage_type).toBe('value_demonstration');
      expect(result.mentalStateUpdate.trust?.score).toBe(4);
      expect(result.mentalStateUpdate.concernPoints).toHaveLength(1);
      expect(result.timing.totalMs).toBeGreaterThanOrEqual(0);
      
      // 验证并行调用（调用次数应为 5：trust + stage + state + infoExtractor + divergence）
      expect(mockCreate).toHaveBeenCalledTimes(5);
    });

    it('当某个子任务的 AI 返回无效 JSON 时应该使用默认值继续', async () => {
      // Arrange
      const mockPrompt = '提示词';

      (maPromptService.getPromptByType as jest.Mock).mockResolvedValue({
        template: mockPrompt,
        variables: []
      });
      (maPromptService.renderPrompt as jest.Mock).mockReturnValue(mockPrompt);
      
      // 所有调用统一返回「不可解析响应」
      mockCreate.mockResolvedValue({
        choices: [{ message: { content: '无法解析的响应' } }]
      });

      // Act
      const result = await maMultiFacilitatorService.processParallel(mockContext);

      // Assert - 应该使用默认值而不是失败
      expect(result.stageInfo.current_stage_id).toBe('opening_1'); // 默认值
      expect(result.mentalStateUpdate.trust?.score).toBe(3); // 默认值
    });

    it('返回的 timing 应该包含各子任务耗时', async () => {
      // Arrange
      const mockPrompt = '提示词';

      (maPromptService.getPromptByType as jest.Mock).mockResolvedValue({
        template: mockPrompt,
        variables: []
      });
      (maPromptService.renderPrompt as jest.Mock).mockReturnValue(mockPrompt);
      
      // 统一返回包含全部字段的响应
      mockAllFieldsResponse(3, 'opening_1', 'opening');

      // Act
      const result = await maMultiFacilitatorService.processParallel(mockContext);

      // Assert
      expect(result.timing).toHaveProperty('trustMs');
      expect(result.timing).toHaveProperty('stageMs');
      expect(result.timing).toHaveProperty('stateMs');
      expect(result.timing).toHaveProperty('infoExtractorMs');
      expect(result.timing).toHaveProperty('divergenceMs');
      expect(result.timing).toHaveProperty('totalMs');
      expect(typeof result.timing.totalMs).toBe('number');
    });

    it('Classic 版：State Updater 返回 commitment 时，应合并到 mentalStateUpdate（回归 Bug #4）', async () => {
      // Arrange
      const mockPrompt = '提示词';

      (maPromptService.getPromptByType as jest.Mock).mockResolvedValue({
        template: mockPrompt,
        variables: []
      });
      (maPromptService.renderPrompt as jest.Mock).mockReturnValue(mockPrompt);

      // 五个子任务都返回包含 commitment 的统一响应
      const content = JSON.stringify({
        trust: { score: 4, progressSummary: '信任提升' },
        current_stage_id: 'closing_1',
        current_stage_type: 'closing',
        why_current_stage: '进入收尾',
        concernPoints: [{ id: 'C01', status: 'concluded', progressSummary: '已闭环' }],
        keyObjections: [{ id: 'OBJ01', status: 'resolved', progressSummary: '已解决' }],
        commitment: { willingnessStatus: 'considering', briefing: '客户表示倾向考虑' },
        newItems: [],
        hasDivergence: false, direction: '', degree: 'none', reasoning: ''
      });
      mockCreate.mockResolvedValue({
        choices: [{ message: { content: `\`\`\`json\n${content}\n\`\`\`` } }]
      });

      // Act
      const result = await maMultiFacilitatorService.processParallel(mockContext);

      // Assert - 这是 Bug #4 的核心：commitment 必须被合并
      expect((result.mentalStateUpdate as any).commitment).toBeDefined();
      expect((result.mentalStateUpdate as any).commitment.willingnessStatus).toBe('considering');
      expect((result.mentalStateUpdate as any).commitment.briefing).toBe('客户表示倾向考虑');
    });

    it('Classic 版：State Updater 未返回 commitment 时，mentalStateUpdate 不应携带 commitment 字段', async () => {
      // Arrange
      const mockPrompt = '提示词';

      (maPromptService.getPromptByType as jest.Mock).mockResolvedValue({
        template: mockPrompt,
        variables: []
      });
      (maPromptService.renderPrompt as jest.Mock).mockReturnValue(mockPrompt);

      // 不带 commitment 的响应
      mockAllFieldsResponse(3, 'opening_1', 'opening');

      // Act
      const result = await maMultiFacilitatorService.processParallel(mockContext);

      // Assert - 没返回时不要塞 undefined 进去
      expect((result.mentalStateUpdate as any).commitment).toBeUndefined();
    });
  });

  // ========== extractInfo 测试 ==========
  describe('extractInfo', () => {
    it('应该正确解析信息提取结果', async () => {
      const mockPrompt = '信息提取提示词';
      (maPromptService.getPromptByType as jest.Mock).mockResolvedValue({ template: mockPrompt, variables: [] });
      (maPromptService.renderPrompt as jest.Mock).mockReturnValue(mockPrompt);
      mockAIResponse(`\`\`\`json
{
  "newItems": [
    { "category": "对方提到的关注点", "content": "客户关心售后服务", "source": "assistant" },
    { "category": "关键数据", "content": "预算约50万", "source": "user" }
  ]
}
\`\`\``);

      const result = await maMultiFacilitatorService.extractInfo(mockContext);

      expect(maPromptService.getPromptByType).toHaveBeenCalledWith('facilitator_info_extractor');
      expect(result.newItems).toHaveLength(2);
      expect(result.newItems[0]?.category).toBe('对方提到的关注点');
      expect(result.newItems[0]?.source).toBe('assistant');
      expect(result.newItems[1]?.category).toBe('关键数据');
      expect(result.durationMs).toBeGreaterThanOrEqual(0);
    });

    it('无新信息时应返回空数组', async () => {
      const mockPrompt = '信息提取提示词';
      (maPromptService.getPromptByType as jest.Mock).mockResolvedValue({ template: mockPrompt, variables: [] });
      (maPromptService.renderPrompt as jest.Mock).mockReturnValue(mockPrompt);
      mockAIResponse(`\`\`\`json
{ "newItems": [] }
\`\`\``);

      const result = await maMultiFacilitatorService.extractInfo(mockContext);

      expect(result.newItems).toHaveLength(0);
    });

    it('AI 返回无效 JSON 时应返回空数组', async () => {
      const mockPrompt = '信息提取提示词';
      (maPromptService.getPromptByType as jest.Mock).mockResolvedValue({ template: mockPrompt, variables: [] });
      (maPromptService.renderPrompt as jest.Mock).mockReturnValue(mockPrompt);
      mockAIResponse('不是 JSON');

      const result = await maMultiFacilitatorService.extractInfo(mockContext);

      expect(result.newItems).toHaveLength(0);
    });

    it('应将累积历史信息传入渲染变量', async () => {
      const contextWithHistory: MultiFacilitatorContext = {
        ...mockContext,
        fullDialogHistoryText: '销售: 你好\n客户: 你好',
        accumulatedExtractedInfo: [{ turn: 1, items: [{ category: '关键数据', content: '已有信息', source: 'user' }] }]
      };
      const mockPrompt = '提示词';
      (maPromptService.getPromptByType as jest.Mock).mockResolvedValue({ template: mockPrompt, variables: [] });
      (maPromptService.renderPrompt as jest.Mock).mockReturnValue(mockPrompt);
      mockAIResponse('```json\n{ "newItems": [] }\n```');

      await maMultiFacilitatorService.extractInfo(contextWithHistory);

      expect(maPromptService.renderPrompt).toHaveBeenCalledWith(
        mockPrompt,
        expect.objectContaining({
          accumulatedExtractedInfo: expect.stringContaining('已有信息')
        })
      );
    });
  });

  // ========== detectDivergence 测试 ==========
  describe('detectDivergence', () => {
    it('应该正确解析发散判定结果（有发散）', async () => {
      const mockPrompt = '发散判定提示词';
      (maPromptService.getPromptByType as jest.Mock).mockResolvedValue({ template: mockPrompt, variables: [] });
      (maPromptService.renderPrompt as jest.Mock).mockReturnValue(mockPrompt);
      mockAIResponse(`\`\`\`json
{
  "hasDivergence": true,
  "direction": "偏离产品讨论，转向私人话题",
  "degree": "moderate",
  "reasoning": "客户开始聊私人事务"
}
\`\`\``);

      const result = await maMultiFacilitatorService.detectDivergence(mockContext);

      expect(maPromptService.getPromptByType).toHaveBeenCalledWith('facilitator_divergence');
      expect(result.hasDivergence).toBe(true);
      expect(result.direction).toBe('偏离产品讨论，转向私人话题');
      expect(result.degree).toBe('moderate');
      expect(result.reasoning).toBe('客户开始聊私人事务');
    });

    it('应该正确解析发散判定结果（无发散）', async () => {
      const mockPrompt = '发散判定提示词';
      (maPromptService.getPromptByType as jest.Mock).mockResolvedValue({ template: mockPrompt, variables: [] });
      (maPromptService.renderPrompt as jest.Mock).mockReturnValue(mockPrompt);
      mockAIResponse(`\`\`\`json
{
  "hasDivergence": false,
  "direction": "",
  "degree": "none",
  "reasoning": "对话在合理范围内"
}
\`\`\``);

      const result = await maMultiFacilitatorService.detectDivergence(mockContext);

      expect(result.hasDivergence).toBe(false);
      expect(result.degree).toBe('none');
      expect(result.direction).toBe('');
    });

    it('AI 返回无效 JSON 时应返回 hasDivergence=false', async () => {
      const mockPrompt = '发散判定提示词';
      (maPromptService.getPromptByType as jest.Mock).mockResolvedValue({ template: mockPrompt, variables: [] });
      (maPromptService.renderPrompt as jest.Mock).mockReturnValue(mockPrompt);
      mockAIResponse('不是 JSON');

      const result = await maMultiFacilitatorService.detectDivergence(mockContext);

      expect(result.hasDivergence).toBe(false);
      expect(result.degree).toBe('none');
    });

    it('AI 返回无效 degree 时应回退为 none', async () => {
      const mockPrompt = '发散判定提示词';
      (maPromptService.getPromptByType as jest.Mock).mockResolvedValue({ template: mockPrompt, variables: [] });
      (maPromptService.renderPrompt as jest.Mock).mockReturnValue(mockPrompt);
      mockAIResponse(`\`\`\`json
{ "hasDivergence": true, "direction": "跑题了", "degree": "invalid_value", "reasoning": "..." }
\`\`\``);

      const result = await maMultiFacilitatorService.detectDivergence(mockContext);

      expect(result.hasDivergence).toBe(true);
      expect(result.degree).toBe('none');
    });
  });

  // ========== 边界情况测试 ==========
  describe('边界情况', () => {
    it('空对话历史应该正常处理', async () => {
      // Arrange
      const emptyContext: MultiFacilitatorContext = {
        ...mockContext,
        dialogHistory: []
      };

      const mockPrompt = '提示词';

      (maPromptService.getPromptByType as jest.Mock).mockResolvedValue({
        template: mockPrompt,
        variables: []
      });
      (maPromptService.renderPrompt as jest.Mock).mockReturnValue(mockPrompt);
      mockAIResponse(`\`\`\`json
{ "trust": { "score": 3, "progressSummary": "" } }
\`\`\``);

      // Act & Assert - 不应该抛出错误
      await expect(maMultiFacilitatorService.evaluateTrust(emptyContext))
        .resolves.toBeDefined();
    });

    it('没有关注点和异议时应该正常处理', async () => {
      // Arrange
      const noStateContext: MultiFacilitatorContext = {
        ...mockContext,
        currentPsychState: {
          customerState: {
            trust: { score: 3, progressSummary: '' },
            concernPoints: [],
            keyObjections: []
          }
        }
      };

      const mockPrompt = '提示词';

      (maPromptService.getPromptByType as jest.Mock).mockResolvedValue({
        template: mockPrompt,
        variables: []
      });
      (maPromptService.renderPrompt as jest.Mock).mockReturnValue(mockPrompt);
      mockAIResponse(`\`\`\`json
{}
\`\`\``);

      // Act & Assert - 不应该抛出错误
      await expect(maMultiFacilitatorService.updateState(noStateContext))
        .resolves.toBeDefined();
    });
  });
});
