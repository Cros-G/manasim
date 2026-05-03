jest.mock('../../src/services/conversationService', () => ({
  conversationService: {
    getConversationById: jest.fn(),
  },
}));

jest.mock('../../src/services/evaluationStandardService', () => ({
  evaluationStandardService: {
    getActiveStandard: jest.fn(),
    getStandardById: jest.fn(),
    getStandardWithSections: jest.fn(),
    getScoringPointsBySectionId: jest.fn(),
  },
}));

jest.mock('../../src/services/promptService', () => ({
  promptService: {
    getPromptById: jest.fn(),
    replaceTemplateVariables: jest.fn(),
  },
}));

jest.mock('../../src/services/variableService', () => ({
  variableService: {
    generateKeyMessagesWithSemanticPoints: jest.fn(),
    generateKeyMessagesWithSemanticPointIds: jest.fn(),
    generateObjectionsWithSemanticPoints: jest.fn(),
  },
}));

jest.mock('../../src/services/systemSettingsService', () => ({
  systemSettingsService: {
    getEvaluationDefaultModel: jest.fn(),
  },
}));

import { evaluationDebugService } from '../../src/services/evaluationDebugService';
import { conversationService } from '../../src/services/conversationService';
import { evaluationStandardService } from '../../src/services/evaluationStandardService';
import { promptService } from '../../src/services/promptService';
import { variableService } from '../../src/services/variableService';
import { systemSettingsService } from '../../src/services/systemSettingsService';

const mockConversationService = conversationService as jest.Mocked<typeof conversationService>;
const mockEvaluationStandardService = evaluationStandardService as jest.Mocked<typeof evaluationStandardService>;
const mockPromptService = promptService as jest.Mocked<typeof promptService>;
const mockVariableService = variableService as jest.Mocked<typeof variableService>;
const mockSystemSettingsService = systemSettingsService as jest.Mocked<typeof systemSettingsService>;

describe('evaluationDebugService semantic point prompt', () => {
  beforeEach(() => {
    jest.clearAllMocks();

    mockConversationService.getConversationById.mockResolvedValue({
      id: 'conv-1',
      task_id: 'scene-1',
      messages: [
        { role: 'user', content: '你好' },
        { role: 'assistant', content: '这款产品适合中小团队，部署也很快。' },
      ],
    } as any);

    mockEvaluationStandardService.getActiveStandard.mockResolvedValue({
      id: 'std-active',
      name: '默认标准',
    } as any);

    mockEvaluationStandardService.getStandardWithSections.mockResolvedValue({
      id: 'std-active',
      name: '默认标准',
      sections: [
        {
          id: 'section-info',
          section_type: 'info_delivery',
          referenced_messages: ['msg-1'],
        },
      ],
    } as any);

    mockPromptService.getPromptById.mockResolvedValue({
      id: 'prompt_eval_info_delivery_semantic_points',
      name: '信息传递语义点得分评估',
      template: 'History: {{conversation_history}}\nPayload: {{key_messages_with_semantic_point_ids}}',
    } as any);

    mockPromptService.replaceTemplateVariables.mockImplementation((template, variables) => (
      template
        .replace('{{conversation_history}}', String(variables['conversation_history']))
        .replace('{{key_messages_with_semantic_point_ids}}', String(variables['key_messages_with_semantic_point_ids']))
    ));

    mockVariableService.generateKeyMessagesWithSemanticPointIds.mockResolvedValue('SEMANTIC_INPUT');
    mockSystemSettingsService.getEvaluationDefaultModel.mockResolvedValue('gpt-test');
  });

  it('应该为语义点评估选择新提示词并注入过滤后的信息变量', async () => {
    const context = await (evaluationDebugService as any).prepareDebugContext({
      conversationId: 'conv-1',
      promptType: 'info_delivery_semantic_points',
    });

    expect(mockVariableService.generateKeyMessagesWithSemanticPointIds).toHaveBeenCalledWith('scene-1', ['msg-1']);
    expect(mockPromptService.getPromptById).toHaveBeenCalledWith('prompt_eval_info_delivery_semantic_points');
    expect(context.promptId).toBe('prompt_eval_info_delivery_semantic_points');
    expect(context.renderedPrompt).toContain('SEMANTIC_INPUT');
    expect(context.model).toBe('gpt-test');
  });

  it('传入 standardId 时应该优先使用指定标准', async () => {
    mockEvaluationStandardService.getStandardById.mockResolvedValue({
      id: 'std-custom',
      name: '自定义标准',
    } as any);

    mockEvaluationStandardService.getStandardWithSections.mockResolvedValue({
      id: 'std-custom',
      name: '自定义标准',
      sections: [
        {
          id: 'section-info',
          section_type: 'info_delivery',
          referenced_messages: ['msg-custom'],
        },
      ],
    } as any);

    await (evaluationDebugService as any).prepareDebugContext({
      conversationId: 'conv-1',
      promptType: 'info_delivery_semantic_points',
      standardId: 'std-custom',
    });

    expect(mockEvaluationStandardService.getStandardById).toHaveBeenCalledWith('std-custom');
    expect(mockVariableService.generateKeyMessagesWithSemanticPointIds).toHaveBeenCalledWith('scene-1', ['msg-custom']);
  });

  it('对话未关联场景时应该抛错', async () => {
    mockConversationService.getConversationById.mockResolvedValue({
      id: 'conv-1',
      messages: [],
    } as any);

    await expect((evaluationDebugService as any).prepareDebugContext({
      conversationId: 'conv-1',
      promptType: 'info_delivery_semantic_points',
    })).rejects.toThrow('对话未关联场景');
  });
});
