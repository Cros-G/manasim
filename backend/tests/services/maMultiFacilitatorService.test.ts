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

import { maPromptService } from '../../src/services/maPromptService';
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
  });

  // ========== processParallel 测试 ==========
  describe('processParallel', () => {
    it('应该并行调用三个子任务并正确合并结果', async () => {
      // Arrange
      const mockPrompt = '提示词';

      (maPromptService.getPromptByType as jest.Mock).mockResolvedValue({
        template: mockPrompt,
        variables: []
      });
      (maPromptService.renderPrompt as jest.Mock).mockReturnValue(mockPrompt);
      
      // 模拟三次不同的 AI 调用（按调用顺序）
      mockAIResponse(`\`\`\`json
{ "trust": { "score": 4, "progressSummary": "信任提升" } }
\`\`\``);
      mockAIResponse(`\`\`\`json
{ "current_stage_id": "value_demonstration_1", "current_stage_type": "value_demonstration", "why_current_stage": "信息传递中" }
\`\`\``);
      mockAIResponse(`\`\`\`json
{ "concernPoints": [{ "id": "C01", "status": "in-depth", "progressSummary": "进行中" }] }
\`\`\``);

      // Act
      const result = await maMultiFacilitatorService.processParallel(mockContext);

      // Assert
      expect(result.stageInfo.current_stage_id).toBe('value_demonstration_1');
      expect(result.stageInfo.current_stage_type).toBe('value_demonstration');
      expect(result.mentalStateUpdate.trust?.score).toBe(4);
      expect(result.mentalStateUpdate.concernPoints).toHaveLength(1);
      expect(result.timing.totalMs).toBeGreaterThanOrEqual(0);
      
      // 验证并行调用（调用次数应为 3）
      expect(mockCreate).toHaveBeenCalledTimes(3);
    });

    it('当某个子任务失败时应该使用默认值继续', async () => {
      // Arrange
      const mockPrompt = '提示词';

      (maPromptService.getPromptByType as jest.Mock).mockResolvedValue({
        template: mockPrompt,
        variables: []
      });
      (maPromptService.renderPrompt as jest.Mock).mockReturnValue(mockPrompt);
      
      // 模拟：trust 成功，stage 失败，state 成功
      mockAIResponse(`\`\`\`json
{ "trust": { "score": 4, "progressSummary": "信任提升" } }
\`\`\``);
      mockAIResponse('解析失败的响应');
      mockAIResponse(`\`\`\`json
{ "concernPoints": [{ "id": "C01", "status": "in-depth", "progressSummary": "进行中" }] }
\`\`\``);

      // Act
      const result = await maMultiFacilitatorService.processParallel(mockContext);

      // Assert - 应该使用默认值而不是失败
      expect(result.stageInfo.current_stage_id).toBe('opening_1'); // 默认值
      expect(result.mentalStateUpdate.trust?.score).toBe(4); // 成功解析
    });

    it('返回的 timing 应该包含各子任务耗时', async () => {
      // Arrange
      const mockPrompt = '提示词';

      (maPromptService.getPromptByType as jest.Mock).mockResolvedValue({
        template: mockPrompt,
        variables: []
      });
      (maPromptService.renderPrompt as jest.Mock).mockReturnValue(mockPrompt);
      
      // 三个调用都返回空响应
      mockAIResponse(`\`\`\`json
{ "trust": { "score": 3, "progressSummary": "" } }
\`\`\``);
      mockAIResponse(`\`\`\`json
{ "current_stage_id": "opening_1", "current_stage_type": "opening", "why_current_stage": "" }
\`\`\``);
      mockAIResponse(`\`\`\`json
{}
\`\`\``);

      // Act
      const result = await maMultiFacilitatorService.processParallel(mockContext);

      // Assert
      expect(result.timing).toHaveProperty('trustMs');
      expect(result.timing).toHaveProperty('stageMs');
      expect(result.timing).toHaveProperty('stateMs');
      expect(result.timing).toHaveProperty('totalMs');
      expect(typeof result.timing.totalMs).toBe('number');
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
