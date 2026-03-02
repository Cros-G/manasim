/**
 * MA Customer 服务测试
 * 
 * 测试 maCustomerService 的核心功能：
 * 1. 构建 Customer 提示词
 * 2. 解析 Customer 输出
 */

import { CustomerInputVariables } from '../../src/types/ma';

// Mock 依赖
jest.mock('../../src/services/maPromptService', () => ({
  maPromptService: {
    getPromptByType: jest.fn(),
    renderPrompt: jest.fn()
  }
}));

jest.mock('../../src/services/maBehaviorPrinciplesService', () => ({
  maBehaviorPrinciplesService: {
    getPrincipleByStageType: jest.fn()
  }
}));

import { maPromptService } from '../../src/services/maPromptService';
import { maBehaviorPrinciplesService } from '../../src/services/maBehaviorPrinciplesService';
import { maCustomerService } from '../../src/services/maCustomerService';

describe('maCustomerService', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  // ========== buildCustomerPrompt 测试 ==========
  describe('buildCustomerPrompt', () => {
    it('应该成功构建 Customer 提示词', async () => {
      // Arrange
      const mockTemplate = '你是{{roleName}}，当前环节是{{stageType}}';
      const mockRenderedPrompt = '你是李主任，当前环节是value_demonstration';
      const mockBehaviorPrinciple = {
        principlesContent: '你的定位是倾听者...'
      };
      
      (maPromptService.getPromptByType as jest.Mock).mockResolvedValue({
        id: '1',
        template: mockTemplate,
        variables: ['roleName', 'stageType', 'behaviorPrinciples']
      });
      (maPromptService.renderPrompt as jest.Mock).mockReturnValue(mockRenderedPrompt);
      (maBehaviorPrinciplesService.getPrincipleByStageType as jest.Mock)
        .mockResolvedValue(mockBehaviorPrinciple);

      const inputVariables: CustomerInputVariables = {
        roleName: '李主任',
        detailedBackground: '医院科室主任',
        timeSet: '30分钟',
        stageType: 'value_demonstration',
        behaviorPrinciples: '',  // 会被自动填充
        currentMentalState: '{}'
      };

      // Act
      const result = await maCustomerService.buildCustomerPrompt(inputVariables);

      // Assert
      expect(maBehaviorPrinciplesService.getPrincipleByStageType)
        .toHaveBeenCalledWith('value_demonstration');
      expect(maPromptService.getPromptByType).toHaveBeenCalledWith('customer');
      expect(maPromptService.renderPrompt).toHaveBeenCalled();
      expect(result).toBe(mockRenderedPrompt);
    });

    it('应该为不同环节类型获取对应的行为准则', async () => {
      // Arrange
      const mockTemplate = 'template';
      const mockPrinciple = { principlesContent: '探询行为准则' };
      
      (maPromptService.getPromptByType as jest.Mock).mockResolvedValue({
        template: mockTemplate
      });
      (maPromptService.renderPrompt as jest.Mock).mockReturnValue('rendered');
      (maBehaviorPrinciplesService.getPrincipleByStageType as jest.Mock)
        .mockResolvedValue(mockPrinciple);

      const inputVariables: CustomerInputVariables = {
        roleName: '李主任',
        detailedBackground: '',
        timeSet: '30分钟',
        stageType: 'probing',
        behaviorPrinciples: '',
        currentMentalState: '{}'
      };

      // Act
      await maCustomerService.buildCustomerPrompt(inputVariables);

      // Assert
      expect(maBehaviorPrinciplesService.getPrincipleByStageType)
        .toHaveBeenCalledWith('probing');
    });

    it('当行为准则不存在时应该抛出错误', async () => {
      // Arrange
      (maBehaviorPrinciplesService.getPrincipleByStageType as jest.Mock)
        .mockRejectedValue(new Error('行为准则不存在'));

      const inputVariables: CustomerInputVariables = {
        roleName: '李主任',
        detailedBackground: '',
        timeSet: '30分钟',
        stageType: 'opening',
        behaviorPrinciples: '',
        currentMentalState: '{}'
      };

      // Act & Assert
      await expect(maCustomerService.buildCustomerPrompt(inputVariables))
        .rejects.toThrow();
    });
  });

  // ========== generateStatusVariables（通过 buildCustomerPrompt 间接测试） ==========
  describe('generateStatusVariables - concernStatus / objectionStatus 携带主题', () => {
    const setupMocks = () => {
      (maPromptService.getPromptByType as jest.Mock).mockResolvedValue({
        template: '{{concernStatus}} {{objectionStatus}}'
      });
      (maPromptService.renderPrompt as jest.Mock).mockImplementation(
        (_tpl: string, vars: Record<string, string>) => JSON.stringify(vars)
      );
      (maBehaviorPrinciplesService.getPrincipleByStageType as jest.Mock)
        .mockResolvedValue({ principlesContent: '' });
    };

    const makeInput = (mentalState: object): CustomerInputVariables => ({
      roleName: '李主任',
      detailedBackground: '',
      timeSet: '12分钟',
      stageType: 'value_demonstration',
      behaviorPrinciples: '',
      currentMentalState: JSON.stringify(mentalState)
    });

    it('concernStatus 应包含关注点主题描述', async () => {
      setupMocks();
      const state = {
        customerState: {
          concernPoints: [
            { id: 'C01', concern: '降糖效应', status: 'concluded' },
            { id: 'C02', concern: '可及性', status: 'in-depth' }
          ],
          keyObjections: []
        }
      };

      await maCustomerService.buildCustomerPrompt(makeInput(state));

      const renderCalls = (maPromptService.renderPrompt as jest.Mock).mock.calls;
      // 第二次调用是渲染 customer prompt（第一次是渲染行为准则）
      const customerVars = renderCalls[1][1];
      expect(customerVars.concernStatus).toBe('C01 (降糖效应): concluded, C02 (可及性): in-depth');
    });

    it('objectionStatus 应包含异议主题描述', async () => {
      setupMocks();
      const state = {
        customerState: {
          concernPoints: [],
          keyObjections: [
            { id: 'OBJ01', objection: '胃肠道反应', status: 'voiced' },
            { id: 'OBJ02', objection: '漏针风险', status: 'unvoiced' }
          ]
        }
      };

      await maCustomerService.buildCustomerPrompt(makeInput(state));

      const renderCalls = (maPromptService.renderPrompt as jest.Mock).mock.calls;
      const customerVars = renderCalls[1][1];
      expect(customerVars.objectionStatus).toBe('OBJ01 (胃肠道反应): voiced, OBJ02 (漏针风险): unvoiced');
    });

    it('statusSummary 应同时包含关注点和异议的主题描述', async () => {
      setupMocks();
      const state = {
        customerState: {
          concernPoints: [
            { id: 'C01', concern: '降糖效应', status: 'concluded' }
          ],
          keyObjections: [
            { id: 'OBJ01', objection: '胃肠道反应', status: 'voiced' }
          ]
        }
      };

      await maCustomerService.buildCustomerPrompt(makeInput(state));

      const renderCalls = (maPromptService.renderPrompt as jest.Mock).mock.calls;
      const customerVars = renderCalls[1][1];
      expect(customerVars.statusSummary).toBe('C01 (降糖效应): concluded, OBJ01 (胃肠道反应): voiced');
    });

    it('concern/objection 字段缺失时应显示"未知"', async () => {
      setupMocks();
      const state = {
        customerState: {
          concernPoints: [
            { id: 'C01', status: 'dormant' }  // 缺少 concern 字段
          ],
          keyObjections: [
            { id: 'OBJ01', status: 'unvoiced' }  // 缺少 objection 字段
          ]
        }
      };

      await maCustomerService.buildCustomerPrompt(makeInput(state));

      const renderCalls = (maPromptService.renderPrompt as jest.Mock).mock.calls;
      const customerVars = renderCalls[1][1];
      expect(customerVars.concernStatus).toBe('C01 (未知): dormant');
      expect(customerVars.objectionStatus).toBe('OBJ01 (未知): unvoiced');
    });

    it('空数组时应返回兜底文本', async () => {
      setupMocks();
      const state = {
        customerState: {
          concernPoints: [],
          keyObjections: []
        }
      };

      await maCustomerService.buildCustomerPrompt(makeInput(state));

      const renderCalls = (maPromptService.renderPrompt as jest.Mock).mock.calls;
      const customerVars = renderCalls[1][1];
      expect(customerVars.concernStatus).toBe('(无关注点)');
      expect(customerVars.objectionStatus).toBe('(无异议)');
      expect(customerVars.statusSummary).toBe('(无状态)');
    });
  });

  // ========== parseCustomerResponse 测试 ==========
  describe('parseCustomerResponse', () => {
    it('应该正确解析标准格式的 Customer 输出', () => {
      // Arrange
      const rawResponse = `- strategy：表达已收到信息，保持被动倾听
- content：嗯，这个数据确实挺有说服力的，我了解了。`;

      // Act
      const result = maCustomerService.parseCustomerResponse(rawResponse);

      // Assert
      expect(result.strategy).toBe('表达已收到信息，保持被动倾听');
      expect(result.content).toBe('嗯，这个数据确实挺有说服力的，我了解了。');
    });

    it('应该处理带有多余空格的输出', () => {
      // Arrange
      const rawResponse = `-   strategy：  提出异议  
-   content：  但是价格方面...  `;

      // Act
      const result = maCustomerService.parseCustomerResponse(rawResponse);

      // Assert
      expect(result.strategy).toBe('提出异议');
      expect(result.content).toBe('但是价格方面...');
    });

    it('应该处理中文冒号', () => {
      // Arrange
      const rawResponse = `- strategy：继续探询
- content：那你们的服务范围包括哪些？`;

      // Act
      const result = maCustomerService.parseCustomerResponse(rawResponse);

      // Assert
      expect(result.strategy).toBe('继续探询');
      expect(result.content).toBe('那你们的服务范围包括哪些？');
    });

    it('应该处理英文冒号', () => {
      // Arrange
      const rawResponse = `- strategy: keep listening
- content: I see, please continue.`;

      // Act
      const result = maCustomerService.parseCustomerResponse(rawResponse);

      // Assert
      expect(result.strategy).toBe('keep listening');
      expect(result.content).toBe('I see, please continue.');
    });

    it('当缺少 strategy 时应该抛出错误', () => {
      // Arrange
      const rawResponse = `- content：只有内容没有策略`;

      // Act & Assert
      expect(() => maCustomerService.parseCustomerResponse(rawResponse))
        .toThrow();
    });

    it('当缺少 content 时应该抛出错误', () => {
      // Arrange
      const rawResponse = `- strategy：只有策略没有内容`;

      // Act & Assert
      expect(() => maCustomerService.parseCustomerResponse(rawResponse))
        .toThrow();
    });

    it('应该处理多行内容', () => {
      // Arrange
      const rawResponse = `- strategy：详细回应
- content：首先，关于价格问题...
其次，关于服务范围...
最后，关于合同条款...`;

      // Act
      const result = maCustomerService.parseCustomerResponse(rawResponse);

      // Assert
      expect(result.strategy).toBe('详细回应');
      expect(result.content).toContain('首先');
      expect(result.content).toContain('其次');
      expect(result.content).toContain('最后');
    });

    it('应该处理空输出（抛出错误）', () => {
      // Arrange
      const rawResponse = '';

      // Act & Assert
      expect(() => maCustomerService.parseCustomerResponse(rawResponse))
        .toThrow();
    });
  });
});

