/**
 * MA Facilitator 服务测试
 * 
 * 测试 maFacilitatorService 的核心功能：
 * 1. 构建 Facilitator 提示词
 * 2. 解析 Facilitator 输出
 */

import { FacilitatorInputVariables } from '../../src/types/ma';

// Mock 依赖
jest.mock('../../src/services/maPromptService', () => ({
  maPromptService: {
    getPromptByType: jest.fn(),
    renderPrompt: jest.fn()
  }
}));

import { maPromptService } from '../../src/services/maPromptService';
import { maFacilitatorService } from '../../src/services/maFacilitatorService';

describe('maFacilitatorService', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  // ========== buildFacilitatorPrompt 测试 ==========
  describe('buildFacilitatorPrompt', () => {
    it('应该成功构建 Facilitator 提示词', async () => {
      // Arrange
      const mockTemplate = '你是{{roleName}}，背景是{{detailedBackground}}';
      const mockRenderedPrompt = '你是李主任，背景是医院科室主任';
      
      (maPromptService.getPromptByType as jest.Mock).mockResolvedValue({
        id: '1',
        template: mockTemplate,
        variables: ['roleName', 'detailedBackground']
      });
      (maPromptService.renderPrompt as jest.Mock).mockReturnValue(mockRenderedPrompt);

      const inputVariables: FacilitatorInputVariables = {
        roleName: '李主任',
        detailedBackground: '医院科室主任',
        goal: '介绍新产品',
        timeSet: '30分钟',
        dialogProcedure: '开场 -> 信息传递 -> 收尾',
        endingSign: '客户表示需要时间考虑',
        previousMentalState: '{}'
      };

      // Act
      const result = await maFacilitatorService.buildFacilitatorPrompt(inputVariables);

      // Assert
      expect(maPromptService.getPromptByType).toHaveBeenCalledWith('facilitator');
      expect(maPromptService.renderPrompt).toHaveBeenCalled();
      expect(result).toBe(mockRenderedPrompt);
    });

    it('当提示词不存在时应该抛出错误', async () => {
      // Arrange
      (maPromptService.getPromptByType as jest.Mock).mockRejectedValue(
        new Error('提示词不存在')
      );

      const inputVariables: FacilitatorInputVariables = {
        roleName: '李主任',
        detailedBackground: '医院科室主任',
        goal: '介绍新产品',
        timeSet: '30分钟',
        dialogProcedure: '',
        endingSign: '',
        previousMentalState: '{}'
      };

      // Act & Assert
      await expect(maFacilitatorService.buildFacilitatorPrompt(inputVariables))
        .rejects.toThrow();
    });
  });

  // ========== parseFacilitatorResponse 测试 ==========
  describe('parseFacilitatorResponse', () => {
    it('应该正确解析有效的 Facilitator JSON 输出', () => {
      // Arrange
      const rawResponse = `\`\`\`json
{
  "stage_info": {
    "current_stage_id": "value_demonstration_1",
    "current_stage_type": "value_demonstration",
    "why_current_stage": "销售正在介绍产品信息"
  },
  "mental_state_update": {
    "trust": {
      "score": 2,
      "progressSummary": "销售表现专业，信任度提升"
    },
    "concernPoints": [
      {
        "id": "C01",
        "concern": "产品效果",
        "status": "in-depth",
        "progressSummary": "正在讨论产品效果"
      }
    ]
  }
}
\`\`\``;

      // Act
      const result = maFacilitatorService.parseFacilitatorResponse(rawResponse);

      // Assert
      expect(result.stageInfo.current_stage_id).toBe('value_demonstration_1');
      expect(result.stageInfo.current_stage_type).toBe('value_demonstration');
      expect(result.stageInfo.why_current_stage).toBe('销售正在介绍产品信息');
      expect(result.mentalStateUpdate.trust?.score).toBe(2);
      expect(result.mentalStateUpdate.concernPoints?.[0]?.status).toBe('in-depth');
    });

    it('应该处理没有 markdown 代码块的 JSON', () => {
      // Arrange
      const rawResponse = `{
  "stage_info": {
    "current_stage_id": "opening_1",
    "current_stage_type": "opening",
    "why_current_stage": "对话刚开始"
  },
  "mental_state_update": {
    "trust": {
      "score": 0,
      "progressSummary": "初始状态"
    }
  }
}`;

      // Act
      const result = maFacilitatorService.parseFacilitatorResponse(rawResponse);

      // Assert
      expect(result.stageInfo.current_stage_id).toBe('opening_1');
      expect(result.stageInfo.current_stage_type).toBe('opening');
    });

    it('应该处理只有 concernPoints 没有 keyObjections 的情况', () => {
      // Arrange
      const rawResponse = `{
  "stage_info": {
    "current_stage_id": "probing_1",
    "current_stage_type": "probing",
    "why_current_stage": "销售正在提问"
  },
  "mental_state_update": {
    "concernPoints": [
      {
        "id": "C01",
        "concern": "价格问题",
        "status": "activated",
        "progressSummary": "已提及价格"
      }
    ]
  }
}`;

      // Act
      const result = maFacilitatorService.parseFacilitatorResponse(rawResponse);

      // Assert
      expect(result.mentalStateUpdate.concernPoints).toHaveLength(1);
      expect(result.mentalStateUpdate.keyObjections).toBeUndefined();
    });

    it('应该处理只有 keyObjections 没有 concernPoints 的情况', () => {
      // Arrange
      const rawResponse = `{
  "stage_info": {
    "current_stage_id": "objection_handling_1",
    "current_stage_type": "objection_handling",
    "why_current_stage": "客户提出异议"
  },
  "mental_state_update": {
    "keyObjections": [
      {
        "id": "O01",
        "objection": "价格太贵",
        "status": "voiced",
        "progressSummary": "客户提出价格异议"
      }
    ]
  }
}`;

      // Act
      const result = maFacilitatorService.parseFacilitatorResponse(rawResponse);

      // Assert
      expect(result.mentalStateUpdate.keyObjections).toHaveLength(1);
      expect(result.mentalStateUpdate.concernPoints).toBeUndefined();
    });

    it('当 JSON 格式无效时应该抛出错误', () => {
      // Arrange
      const invalidResponse = '这不是有效的 JSON';

      // Act & Assert
      expect(() => maFacilitatorService.parseFacilitatorResponse(invalidResponse))
        .toThrow();
    });

    it('当缺少 stage_info 时应该抛出错误', () => {
      // Arrange
      const missingStageInfo = `{
  "mental_state_update": {
    "trust": { "score": 0, "progressSummary": "" }
  }
}`;

      // Act & Assert
      expect(() => maFacilitatorService.parseFacilitatorResponse(missingStageInfo))
        .toThrow();
    });

    it('当缺少 mental_state_update 时应该抛出错误', () => {
      // Arrange
      const missingMentalState = `{
  "stage_info": {
    "current_stage_id": "opening_1",
    "current_stage_type": "opening",
    "why_current_stage": "开始"
  }
}`;

      // Act & Assert
      expect(() => maFacilitatorService.parseFacilitatorResponse(missingMentalState))
        .toThrow();
    });
  });

  // ========== extractJsonFromResponse 测试 ==========
  describe('extractJsonFromResponse', () => {
    it('应该从 markdown 代码块中提取 JSON', () => {
      // Arrange
      const response = '一些文本\n```json\n{"key": "value"}\n```\n更多文本';

      // Act
      const result = maFacilitatorService.extractJsonFromResponse(response);

      // Assert
      expect(result).toBe('{"key": "value"}');
    });

    it('应该处理没有代码块的纯 JSON', () => {
      // Arrange
      const response = '{"key": "value"}';

      // Act
      const result = maFacilitatorService.extractJsonFromResponse(response);

      // Assert
      expect(result).toBe('{"key": "value"}');
    });

    it('应该处理大括号包裹的 JSON', () => {
      // Arrange
      const response = '前缀文本 {"stage_info": {}, "mental_state_update": {}} 后缀文本';

      // Act
      const result = maFacilitatorService.extractJsonFromResponse(response);

      // Assert
      expect(result).toContain('stage_info');
    });
  });
});

