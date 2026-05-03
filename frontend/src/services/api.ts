import axios from 'axios';
import type { 
  EvaluationSectionCreateRequest, 
  EvaluationSectionUpdateRequest 
} from '../types/evaluation';

// 动态获取 API 地址：使用当前访问的 hostname，自动适配 localhost 和局域网 IP
export const getApiBaseUrl = () => {
  // 如果有环境变量，优先使用
  if (process.env.REACT_APP_API_BASE_URL) {
    return process.env.REACT_APP_API_BASE_URL;
  }
  // 否则根据当前访问地址动态构建
  const hostname = window.location.hostname;
  return `http://${hostname}:4001/api`;
};

export const API_BASE_URL = getApiBaseUrl();

const apiClient = axios.create({
  baseURL: API_BASE_URL,
  timeout: 30000, // 普通请求 30 秒超时（审计日志数据量大）
  headers: {
    'Content-Type': 'application/json',
  },
});

// 为AI对话创建专门的客户端，使用更长的超时时间
const aiApiClient = axios.create({
  baseURL: API_BASE_URL,
  timeout: 120000, // AI对话使用2分钟超时，适应复杂模型响应时间
  headers: {
    'Content-Type': 'application/json',
  },
});

// 为评估创建专门的客户端，使用更长的超时时间（评估需要两次AI调用）
const evaluationApiClient = axios.create({
  baseURL: API_BASE_URL,
  timeout: 180000, // 评估使用3分钟超时，因为需要执行两步评估
  headers: {
    'Content-Type': 'application/json',
  },
});

// 请求拦截器
apiClient.interceptors.request.use(
  (config) => {
    console.log('API Request:', config.method?.toUpperCase(), config.url);
    return config;
  },
  (error) => {
    console.error('Request Error:', error);
    return Promise.reject(error);
  }
);

// 响应拦截器
apiClient.interceptors.response.use(
  (response) => {
    console.log('API Response:', response.status, response.config.url);
    return response;
  },
  (error) => {
    console.error('Response Error:', error.response?.status, error.response?.data);
    return Promise.reject(error);
  }
);

// 为AI客户端也设置拦截器
aiApiClient.interceptors.request.use(
  (config) => {
    console.log('AI-API Request:', config.method?.toUpperCase(), config.url);
    return config;
  },
  (error) => {
    console.error('AI-API Request Error:', error);
    return Promise.reject(error);
  }
);

aiApiClient.interceptors.response.use(
  (response) => {
    console.log('AI-API Response:', response.status, response.config.url);
    return response;
  },
  (error) => {
    console.error('AI-API Response Error:', error.response?.status, error.response?.data);
    return Promise.reject(error);
  }
);

// 任务相关API
// 场景API
export const sceneApi = {
  // 获取所有场景
  getAllScenes: () => apiClient.get('/scenes'),
  
  // 获取单个场景
  getSceneById: (id: string) => apiClient.get(`/scenes/${id}`),
  
  // 创建场景
  createScene: (data: any) => apiClient.post('/scenes', data),
  
  // 更新场景
  updateScene: (id: string, data: any) => apiClient.put(`/scenes/${id}`, data),
  
  // 删除场景
  deleteScene: (id: string) => apiClient.delete(`/scenes/${id}`),
  
  // 重新生成场景剧本
  regenerateScript: (id: string) => aiApiClient.post(`/scenes/${id}/regenerate-script`),
  
  /**
   * 为场景生成流程概述（SSE流式响应）
   * @param sceneId 场景ID
   * @param model 可选的AI模型名称
   * @returns AsyncGenerator 流式返回生成的内容
   */
  generateProcessOverview: async function* (
    sceneId: string, 
    model?: string
  ): AsyncGenerator<{ type: string; content?: string; message?: string; data?: any }, void, unknown> {
    const response = await fetch(`${API_BASE_URL}/scenes/${sceneId}/generate-process-overview`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ model }), // 不再传递 standardId，后端自动从场景获取
    });

    if (!response.ok) {
      throw new Error(`HTTP error! status: ${response.status}`);
    }

    const reader = response.body?.getReader();
    const decoder = new TextDecoder();

    if (!reader) {
      throw new Error('No response body');
    }

    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        const chunk = decoder.decode(value, { stream: true });
        const lines = chunk.split('\n');

        for (const line of lines) {
          if (line.startsWith('data: ')) {
            try {
              const data = JSON.parse(line.slice(6));
              yield data;
            } catch (e) {
              console.error('Failed to parse SSE data:', e);
            }
          }
        }
      }
    } finally {
      reader.releaseLock();
    }
  }
};

// 保留任务API以向后兼容
export const taskApi = {
  // 获取所有任务
  getAllTasks: () => sceneApi.getAllScenes(),
  
  // 获取单个任务
  getTaskById: (id: string) => sceneApi.getSceneById(id),
  
  // 创建任务
  createTask: (data: any) => sceneApi.createScene(data),
  
  // 更新任务
  updateTask: (id: string, data: any) => sceneApi.updateScene(id, data),
  
  // 删除任务
  deleteTask: (id: string) => sceneApi.deleteScene(id),
};

// 角色相关API
export const roleApi = {
  getAllRoles: () => apiClient.get('/roles'),
  getRoleById: (id: string) => apiClient.get(`/roles/${id}`),
  createRole: (data: any) => apiClient.post('/roles', data),
  updateRole: (id: string, data: any) => apiClient.put(`/roles/${id}`, data),
  deleteRole: (id: string) => apiClient.delete(`/roles/${id}`)
};

// 模板相关API
export const templateApi = {
  getAllTemplates: () => apiClient.get('/templates'),
  getTemplateById: (id: string) => apiClient.get(`/templates/${id}`),
  // 创建和更新模板使用AI客户端，因为需要生成心理状态（可能需要较长时间）
  createTemplate: (data: any) => aiApiClient.post('/templates', data),
  updateTemplate: (id: string, data: any) => aiApiClient.put(`/templates/${id}`, data),
  deleteTemplate: (id: string) => apiClient.delete(`/templates/${id}`)
};

// 对话相关API
export const conversationApi = {
  getAllConversations: () => apiClient.get('/conversations'),
  getConversationById: (id: string) => apiClient.get(`/conversations/${id}`),
  createConversation: (data: any) => apiClient.post('/conversations', data),
  updateConversation: (id: string, data: any) => apiClient.put(`/conversations/${id}`, data),
  deleteConversation: (id: string) => apiClient.delete(`/conversations/${id}`),
  sendMessage: (conversationId: string, data: any) => 
    apiClient.post(`/conversations/${conversationId}/messages`, data),
  sendMessageWithAI: (conversationId: string, content: string, model?: string, isTimeUp?: boolean) => 
    aiApiClient.post(`/conversations/${conversationId}/chat`, { content, model, isTimeUp }),
  regenerateLastMessage: (conversationId: string, model?: string) => 
    aiApiClient.post(`/conversations/${conversationId}/regenerate`, { model })
};

// 提示词相关API
export const promptApi = {
  getAllPrompts: () => apiClient.get('/prompts'),
  getPromptById: (id: string) => apiClient.get(`/prompts/${id}`),
  createPrompt: (data: any) => apiClient.post('/prompts', data),
  updatePrompt: (id: string, data: any) => apiClient.put(`/prompts/${id}`, data),
  deletePrompt: (id: string) => apiClient.delete(`/prompts/${id}`),
  activatePrompt: (id: string) => apiClient.put(`/prompts/${id}/activate`),
  previewPrompt: (template: string, variables?: Record<string, any>) => 
    apiClient.post('/prompts/preview', { template, variables }),
  getPromptVersions: (name: string) => apiClient.get(`/prompts/versions/${encodeURIComponent(name)}`),
  getVersionStats: () => apiClient.get('/prompts/versions/stats'),
  getCurrentSystemPrompt: (taskId?: string, roleId?: string) => {
    const params = new URLSearchParams();
    if (taskId) params.append('taskId', taskId);
    if (roleId) params.append('roleId', roleId);
    return apiClient.get(`/prompts/current-system?${params.toString()}`);
  }
};

// 变量配置相关API
export const variableApi = {
  getAllVariables: () => apiClient.get('/variables'),
  getVariableById: (id: string) => apiClient.get(`/variables/${id}`),
  updateVariable: (id: string, data: any) => apiClient.put(`/variables/${id}`, data),
  getVariablesByCategory: (category: string) => apiClient.get(`/variables/category/${category}`),
  getSampleVariables: () => apiClient.get('/variables/sample')
};

// 系统设置API
export const settingsApi = {
  getSettings: () => apiClient.get('/settings'),
  updateSettings: (data: any) => apiClient.put('/settings', data)
};

// 评估相关API
export const evaluationApi = {
  // 检查对话是否可以评估
  canEvaluateConversation: (conversationId: string) => 
    apiClient.get(`/evaluations/conversation/${conversationId}/can-evaluate`),
  
  // 获取对话的评估记录
  getEvaluationsByConversation: (conversationId: string) => 
    apiClient.get(`/evaluations/conversation/${conversationId}`),
  
  // 创建评估（非流式）- 使用V2批量评估，支持并行执行
  createEvaluation: (data: { conversation_id: string; model?: string }) => 
    evaluationApiClient.post('/evaluations/create-v2', {
      conversationId: data.conversation_id,
      standardId: undefined  // 使用场景自带的评估标准
    }),
  
  // 删除评估记录
  deleteEvaluation: (evaluationId: string) => 
    apiClient.delete(`/evaluations/${evaluationId}`),

  // 流式评估（使用fetch处理POST + SSE）
  streamEvaluation: async (data: { conversation_id: string; model?: string }) => {
    const response = await fetch(`${API_BASE_URL}/evaluations/stream`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(data)
    });

    if (!response.ok) {
      throw new Error('流式评估请求失败');
    }

    return response;
  },

  // 两步式调试 - Step 1: 三路并行评估
  debugThreeWay: (data: { conversationId: string; model?: string; variant?: 'classic' | 'h' }) =>
    evaluationApiClient.post('/evaluations/debug/three-way', data),

  // 两步式调试 - Step 2: 生成总体报告（流式）
  debugOverallSummary: async (data: { conversationId: string; threeWayResults: any; model?: string; variant?: 'classic' | 'h' }, signal?: AbortSignal) => {
    const response = await fetch(`${API_BASE_URL}/evaluations/debug/overall-summary`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(data),
      signal
    });

    if (!response.ok) {
      throw new Error(`HTTP ${response.status}: ${response.statusText}`);
    }

    return response;
  },

  // 批量获取评估提示词
  getEvaluationPrompts: (variant: 'classic' | 'h', lang: 'zh' | 'en') =>
    apiClient.get(`/evaluations/prompts/batch?variant=${variant}&lang=${lang}`)
};

// 审计管理API
export const auditApi = {
  getAllAuditLogs: (params?: { page?: number; pageSize?: number; callType?: string }) =>
    apiClient.get('/audit', { params }),

  getFailedParsingLogs: (params?: { page?: number; pageSize?: number }) =>
    apiClient.get('/audit/failed', { params }),

  getAuditLogById: (id: string) => apiClient.get(`/audit/${id}`),

  getAuditLogsByConversation: (conversationId: string) =>
    apiClient.get(`/audit/conversation/${conversationId}`),

  cleanupOldLogs: () => apiClient.delete('/audit/cleanup')
};

// 测试场景API（残局）
export const testScenarioApi = {
  // 创建测试场景（保存残局）
  createScenario: (data: {
    conversation_id: string;
    name: string;
    description: string;
    tags: string[];
    ui_state?: any;
  }) => apiClient.post('/scenarios', data),
  
  // 获取所有测试场景（支持筛选）
  getAllScenarios: (filters?: {
    tags?: string[];
    scene_id?: string;
    sort_by?: 'created_at' | 'use_count';
    order?: 'ASC' | 'DESC';
  }) => {
    const params = new URLSearchParams();
    if (filters?.tags) {
      params.append('tags', filters.tags.join(','));
    }
    if (filters?.scene_id) {
      params.append('scene_id', filters.scene_id);
    }
    if (filters?.sort_by) {
      params.append('sort_by', filters.sort_by);
    }
    if (filters?.order) {
      params.append('order', filters.order);
    }
    return apiClient.get(`/scenarios${params.toString() ? '?' + params.toString() : ''}`);
  },
  
  // 获取单个测试场景详情
  getScenarioById: (id: string) => apiClient.get(`/scenarios/${id}`),
  
  // 更新测试场景元数据
  updateScenario: (id: string, data: {
    name?: string;
    description?: string;
    tags?: string[];
  }) => apiClient.put(`/scenarios/${id}`, data),
  
  // 删除测试场景
  deleteScenario: (id: string) => apiClient.delete(`/scenarios/${id}`),
  
  // 加载测试场景（创建新对话）
  loadScenario: (id: string) => apiClient.post(`/scenarios/${id}/load`)
};

// ==================== 新版评估标准 API ====================

export const evaluationStandardApi = {
  // 获取所有评估标准
  getAllStandards: () => apiClient.get('/evaluation-standards'),
  
  // 创建新评估标准
  createStandard: (data: {
    name: string;
    description?: string;
    is_active?: boolean;
  }) => apiClient.post('/evaluation-standards', data),
  
  // 更新评估标准
  updateStandard: (id: string, data: {
    name?: string;
    description?: string;
  }) => apiClient.put(`/evaluation-standards/${id}`, data),
  
  // 删除评估标准
  deleteStandard: (id: string) => apiClient.delete(`/evaluation-standards/${id}`),
  
  // 激活评估标准
  activateStandard: (id: string) => apiClient.post(`/evaluation-standards/${id}/activate`),
  
  // 获取激活的评估标准
  getActiveStandard: () => apiClient.get('/evaluation-standards/active'),
  
  // 获取完整评估标准（含环节和要点）
  getStandardWithSections: (standardId: string) => 
    apiClient.get(`/evaluation-standards/${standardId}/complete`),
  
  // 创建评估环节
  createSection: (standardId: string, data: EvaluationSectionCreateRequest) => 
    apiClient.post(`/evaluation-standards/${standardId}/sections`, data),

  // 更新评估环节
  updateSection: (sectionId: string, data: EvaluationSectionUpdateRequest) => 
    apiClient.put(`/evaluation-standards/sections/${sectionId}`, data),
  
  // 删除评估环节
  deleteSection: (sectionId: string) => 
    apiClient.delete(`/evaluation-standards/sections/${sectionId}`),
  
  // 创建评分要点
  createScoringPoint: (sectionId: string, data: {
    point_name: string;
    point_description?: string;
    point_weight: number;
    order_index: number;
  }) => apiClient.post(`/evaluation-standards/sections/${sectionId}/points`, data),
  
  // 更新评分要点
  updateScoringPoint: (pointId: string, data: {
    point_name?: string;
    point_description?: string;
    point_weight?: number;
    order_index?: number;
  }) => apiClient.put(`/evaluation-standards/points/${pointId}`, data),
  
  // 删除评分要点
  deleteScoringPoint: (pointId: string) => 
    apiClient.delete(`/evaluation-standards/points/${pointId}`),
  
  // 校验环节权重
  validateSectionWeights: (standardId: string) => 
    apiClient.get(`/evaluation-standards/${standardId}/validate-section-weights`),
  
  // 校验要点权重
  validatePointWeights: (sectionId: string) => 
    apiClient.get(`/evaluation-standards/sections/${sectionId}/validate-point-weights`),
  
  // 执行评估（使用evaluationApiClient以支持更长超时）
  executeEvaluation: (data: {
    conversationId: string;
    standardId: string;
    model?: string;
  }) => evaluationApiClient.post('/evaluation-standards/execute', data)
};

export type SourceTable = 'ma_prompts' | 'ma_behavior_principles' | 'ma_eval_graders';

export interface VersionHistoryEntry {
  id: string;
  sourceTable: SourceTable;
  sourceId: string;
  version: number;
  content: string;
  editedAt: string;
}

export const promptHistoryApi = {
  getHistory: (sourceTable: SourceTable, sourceId: string) =>
    apiClient.get<{ data: VersionHistoryEntry[] }>(`/prompt-history/${sourceTable}/${sourceId}`),
  rollback: (historyId: string) =>
    apiClient.post(`/prompt-history/${historyId}/rollback`),
};

export default apiClient;
