/**
 * ManaSim API 服务
 */

import axios from 'axios';
import {
  ManasimScenario,
  ManasimPartner,
  ManasimConversation,
  ManasimMessage,
  ManasimReplyResult,
  CreateConversationResult,
  // V2 类型
  ManasimReplyResultV2,
  // V3 类型
  ManasimReplyResultV3,
  InfoExtractorOutput,
  // 能力框架类型
  ManasimCapability,
  ManasimCapabilityWithSubs,
  CreateCapabilityRequest,
  UpdateCapabilityRequest,
  ManasimSubCapability,
  CreateSubCapabilityRequest,
  UpdateSubCapabilityRequest,
  ScenarioSubCapability,  // 🆕 场景关联子能力
  // 评估类型
  ManasimEvaluation,
  // Scenario Eval 类型
  ManasimScenarioEval,
  ManasimEvalResult,
  EvalExecutionStatus,
  // 消息点评类型
  ManasimMessageComment
} from '../types/manasim';
import type {
  ManasimEvalGrader,
  ManasimEvalDefinition,
  ManasimEvalDefinitionWithTasks,
  ManasimEvalTask,
  ManasimEvalRun,
  ManasimEvalRunWithTrials,
  ManasimEvalTrialWithGrades,
  ManasimEvalTrialDetail,
  RunProgress,
  CreateGraderRequest,
  UpdateGraderRequest,
  CreateEvalRequest,
  UpdateEvalRequest,
  DiagnosisResult,
  Diagnoser,
  DiagnoserType,
  CreateTaskRequest,
  UpdateTaskRequest,
  ImportEvalRequest
} from '../types/manasimEval';

// 动态获取 API 地址（每次调用时计算，确保使用当前 hostname）
const getApiBase = () => {
  if (process.env.REACT_APP_API_URL) {
    return process.env.REACT_APP_API_URL;
  }
  // 使用当前访问的 hostname，自动适配 localhost 和局域网 IP
  const hostname = window.location.hostname;
  const base = `http://${hostname}:3001`;
  console.log('[ManaSim API] 动态获取 Base URL:', base, '(hostname:', hostname, ')');
  return base;
};

// 创建 axios 实例，但 baseURL 通过拦截器动态设置
const api = axios.create({
  headers: {
    'Content-Type': 'application/json'
  },
  timeout: 30000
});

// 请求拦截器 - 动态设置 baseURL
api.interceptors.request.use(
  (config) => {
    // 每次请求时动态计算 baseURL
    const baseURL = `${getApiBase()}/api/manasim`;
    config.baseURL = baseURL;
    console.log('[ManaSim API] 请求:', config.method?.toUpperCase(), baseURL + config.url);
    return config;
  },
  (error) => {
    console.error('[ManaSim API] 请求错误:', error);
    return Promise.reject(error);
  }
);

// 响应拦截器
api.interceptors.response.use(
  (response) => {
    console.log('[ManaSim API] 响应:', response.status, response.config.url);
    return response;
  },
  (error) => {
    console.error('[ManaSim API] 响应错误:', error.response?.status, error.message);
    return Promise.reject(error);
  }
);

// ============================================================================
// 场景 API
// ============================================================================

export const scenarioApi = {
  /**
   * 获取所有场景
   */
  getAll: () => api.get<{ success: boolean; data: ManasimScenario[] }>('/scenarios'),

  /**
   * 获取场景详情（含陪练角色）
   */
  getById: (id: string) => api.get<{ 
    success: boolean; 
    data: { scenario: ManasimScenario; partner: ManasimPartner | null } 
  }>(`/scenarios/${id}`),

  /**
   * 创建场景
   */
  create: (data: { scenario: Partial<ManasimScenario>; partner?: Partial<ManasimPartner> }) =>
    api.post<{ success: boolean; data: { id: string } }>('/scenarios', data),

  /**
   * 更新场景
   */
  update: (id: string, data: Partial<ManasimScenario>) =>
    api.put<{ success: boolean; message: string }>(`/scenarios/${id}`, data),

  /**
   * 智能生成场景（从文本描述）
   * @param userInput 场景描述文本
   * @param options 可选配置
   * @param options.model AI 模型
   * @param options.enhanced 是否使用增强模式（含数值式 TMI 和子能力推荐）
   * @param options.includeNumericTMI 是否生成数值式 TMI（增强模式下）
   * @param options.includeSubCapabilities 是否推荐子能力（增强模式下）
   */
  generate: (userInput: string, options?: {
    model?: string;
    enhanced?: boolean;
    includeNumericTMI?: boolean;
    includeSubCapabilities?: boolean;
  }) =>
    api.post<{ 
      success: boolean; 
      data: { 
        scenario: Partial<ManasimScenario>; 
        partner: Partial<ManasimPartner>;
        numeric_tmi_definition?: any;  // 增强模式返回
        suggested_sub_capabilities?: Array<{
          sub_capability_id: string;
          sub_capability_name: string;
          weight: number;
          reason: string;
        }>;  // 增强模式返回
        sub_capability_reasoning?: string;  // 增强模式返回
      } 
    }>('/scenarios/generate', { 
      user_input: userInput, 
      model: options?.model,
      enhanced: options?.enhanced,
      include_numeric_tmi: options?.includeNumericTMI,
      include_sub_capabilities: options?.includeSubCapabilities
    }, { timeout: 180000 }),  // 增强模式需要更长时间

  /**
   * 删除场景
   */
  delete: (id: string) => api.delete<{ success: boolean; message: string }>(`/scenarios/${id}`),

  /**
   * 更新陪练角色
   */
  updatePartner: (partnerId: string, data: Partial<ManasimPartner>) =>
    api.put<{ success: boolean; message: string }>(`/partners/${partnerId}`, data),

  /**
   * 根据场景生成 TMIP 模型定义
   */
  generateTMIP: (scenarioId: string, model?: string) =>
    api.post<{ success: boolean; data: { tmip: any; rawResponse: string } }>(
      `/scenarios/${scenarioId}/generate-tmip`, 
      { model }
    ),

  /**
   * 保存场景的 TMIP 定义
   */
  saveTMIP: (scenarioId: string, tmip: any) =>
    api.put<{ success: boolean; message: string }>(`/scenarios/${scenarioId}/tmip`, { tmip }),

  /**
   * 根据场景生成数值式 TMI 定义
   */
  generateNumericTMI: (scenarioId: string, model?: string) =>
    api.post<{ success: boolean; data: { numericTMI: any; rawResponse: string } }>(
      `/scenarios/${scenarioId}/generate-numeric-tmi`,
      { model },
      { timeout: 120000 } // AI 生成需要更长时间
    ),

  /**
   * 保存场景的数值式 TMI 定义
   */
  saveNumericTMI: (scenarioId: string, numericTMI: any) =>
    api.put<{ success: boolean; message: string }>(`/scenarios/${scenarioId}/numeric-tmi`, { numericTMI }),

  /**
   * 导出所有场景
   */
  export: () => api.get<{ success: boolean; data: any[] }>('/scenarios/export'),

  /**
   * 导入场景
   */
  import: (scenarios: any[]) => 
    api.post<{ success: boolean; imported: number; updated: number }>('/scenarios/import', { scenarios })
};

// ============================================================================
// 对话 API
// ============================================================================

export const conversationApi = {
  /**
   * 获取所有对话
   */
  getAll: () => api.get<{ success: boolean; data: ManasimConversation[] }>('/conversations'),

  /**
   * 获取对话详情（含消息）
   */
  getById: (id: string) => api.get<{ 
    success: boolean; 
    data: { conversation: ManasimConversation; messages: ManasimMessage[] } 
  }>(`/conversations/${id}`),

  /**
   * 创建对话
   */
  create: (data: { scenario_id: string; name?: string }) =>
    api.post<{ success: boolean; data: CreateConversationResult }>('/conversations', data),

  /**
   * 发送消息 (V1)
   */
  sendMessage: (conversationId: string, data: { content: string; model?: string }) =>
    api.post<{ success: boolean; data: ManasimReplyResult }>(
      `/conversations/${conversationId}/messages`,
      data
    ),

  /**
   * 发送消息 (V2 - TMI 状态模型)
   */
  sendMessageV2: (conversationId: string, data: { content: string; model?: string }) =>
    api.post<{ success: boolean; data: ManasimReplyResultV2 }>(
      `/conversations/${conversationId}/messages/v2`,
      data
    ),

  /**
   * 发送消息 (V3 - 优化版，2次AI调用)
   */
  sendMessageV3: (conversationId: string, data: { content: string; model?: string }) =>
    api.post<{ success: boolean; data: ManasimReplyResultV3 }>(
      `/conversations/${conversationId}/messages/v3`,
      data
    ),

  /**
   * 发送消息 (V3 流式版) - 使用 AsyncGenerator
   * 事件类型:
   * - facilitator_done: Facilitator 完成，包含 TMI 状态更新
   * - chunk: 流式内容块
   * - done: 全部完成
   * - error: 错误
   */
  sendMessageV3Stream: async function* (
    conversationId: string,
    data: { content: string; model?: string; history_info?: string[] }
  ): AsyncGenerator<{ 
    type: 'intent_classified' | 'facilitator_done' | 'chunk' | 'done' | 'error'; 
    content?: string; 
    facilitator_output?: any;
    updated_tmi_state?: any;
    message?: string;
    // 意图分类相关
    intent_classification?: 'normal' | 'abnormal' | 'ending';
    intent_reason?: string;
    [key: string]: any 
  }> {
    const response = await fetch(
      `${getApiBase()}/api/manasim/conversations/${conversationId}/messages/v3/stream`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data)
      }
    );

    if (!response.ok) {
      throw new Error(`HTTP error! status: ${response.status}`);
    }

    const reader = response.body?.getReader();
    if (!reader) {
      throw new Error('无法获取响应流');
    }

    const decoder = new TextDecoder();
    let buffer = '';

    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });

        // 解析 SSE 事件
        const lines = buffer.split('\n');
        buffer = lines.pop() || ''; // 保留未完成的行

        console.log('[manasimApi] reader.read() 返回, 行数:', lines.length);
        for (const line of lines) {
          if (line.startsWith('data: ')) {
            try {
              const eventData = JSON.parse(line.slice(6));
              console.log('[manasimApi] yield 事件:', eventData.type);
              yield eventData;
            } catch {
              // 忽略解析错误
            }
          }
        }
      }
    } finally {
      reader.releaseLock();
    }
  },

  /**
   * 获取信息提取器结果（V3 轮询用）
   */
  getInfoExtractorResult: (conversationId: string) =>
    api.get<{ success: boolean; pending: boolean; data: InfoExtractorOutput | null }>(
      `/conversations/${conversationId}/info-extractor`
    ),

  /**
   * 发送消息 (V3 流式版 + TTS) - 使用 AsyncGenerator
   * 事件类型:
   * - facilitator_done: Facilitator 完成
   * - text: LLM 文本 token
   * - chunk: TTS 分块文本
   * - audio: base64 编码的音频数据
   * - manasim_done: 全部完成
   * - error: 错误
   */
  sendMessageV3StreamTTS: async function* (
    conversationId: string,
    data: { 
      content: string; 
      model?: string; 
      history_info?: string[];
      tts_config?: {
        voice_id?: string;
        model_id?: string;
        output_format?: string;
      };
    }
  ): AsyncGenerator<{ 
    type: 'intent_classified' | 'facilitator_done' | 'text' | 'chunk' | 'audio' | 'manasim_done' | 'error'; 
    content?: string;
    data?: string; // base64 audio for 'audio' type
    facilitator_output?: any;
    updated_tmi_state?: any;
    message?: string;
    // 意图分类相关
    intent_classification?: 'normal' | 'abnormal' | 'ending';
    intent_reason?: string;
    [key: string]: any 
  }> {
    const response = await fetch(
      `${getApiBase()}/api/manasim/conversations/${conversationId}/messages/v3/stream-tts`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data)
      }
    );

    if (!response.ok) {
      throw new Error(`HTTP error! status: ${response.status}`);
    }

    const reader = response.body?.getReader();
    if (!reader) {
      throw new Error('无法获取响应流');
    }

    const decoder = new TextDecoder();
    let buffer = '';

    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });

        // 解析 SSE 事件
        const lines = buffer.split('\n');
        buffer = lines.pop() || '';

        for (const line of lines) {
          if (line.startsWith('data: ')) {
            try {
              const eventData = JSON.parse(line.slice(6));
              yield eventData;
            } catch {
              // 忽略解析错误
            }
          }
        }
      }
    } finally {
      reader.releaseLock();
    }
  },

  /**
   * 重新生成最后一条回复（V1 旧版本）
   */
  regenerate: (conversationId: string, data?: { model?: string }) =>
    api.post<{ success: boolean; data: ManasimReplyResult }>(
      `/conversations/${conversationId}/regenerate`,
      data || {}
    ),

  /**
   * 重新生成最后一条回复（V3 版本，使用 manager_v3 提示词）
   */
  regenerateV3: (conversationId: string, data?: { model?: string }) =>
    api.post<{ success: boolean; data: ManasimReplyResultV3 }>(
      `/conversations/${conversationId}/regenerate/v3`,
      data || {}
    ),

  /**
   * 准备编辑：删除最后一轮对话，恢复状态
   * 调用后用正常的流式发送 API 发送新内容
   */
  prepareEdit: (conversationId: string) =>
    api.post<{ success: boolean; data: { success: boolean; message: string } }>(
      `/conversations/${conversationId}/prepare-edit`
    ),

  /**
   * 删除对话
   */
  delete: (id: string) => api.delete<{ success: boolean; message: string }>(`/conversations/${id}`)
};

// ============================================================================
// 提示词 API
// ============================================================================

export const promptApi = {
  /**
   * 获取所有提示词
   */
  getAll: () => api.get<{ success: boolean; data: any[] }>('/prompts'),

  /**
   * 更新提示词
   */
  update: (id: string, data: { template?: string; variables?: string[] }) =>
    api.put<{ success: boolean; message: string }>(`/prompts/${id}`, data),

  /**
   * 删除提示词
   */
  delete: (id: string) =>
    api.delete<{ success: boolean; message: string }>(`/prompts/${id}`),

  /**
   * 更新提示词排序
   */
  updateSort: (items: { id: string; sort_order: number }[]) =>
    api.put<{ success: boolean; message: string }>('/prompts/sort', { items }),

  /**
   * 导出所有提示词
   */
  export: () => api.get<{ success: boolean; data: any[] }>('/prompts/export'),

  /**
   * 导入提示词
   */
  import: (prompts: any[]) =>
    api.post<{ success: boolean; imported: number; updated: number }>('/prompts/import', { prompts })
};

// ============================================================================
// 能力框架 API
// ============================================================================

export const capabilityApi = {
  /**
   * 获取所有能力（含子能力）
   */
  getAll: () => 
    api.get<{ success: boolean; data: ManasimCapabilityWithSubs[] }>('/capabilities'),

  /**
   * 获取能力列表（仅用于选择器，不含子能力）
   */
  getForSelector: () => 
    api.get<{ success: boolean; data: { id: string; name: string }[] }>('/capabilities/selector'),

  /**
   * 创建能力
   */
  create: (data: CreateCapabilityRequest) =>
    api.post<{ success: boolean; data: ManasimCapability }>('/capabilities', data),

  /**
   * 更新能力
   */
  update: (id: string, data: UpdateCapabilityRequest) =>
    api.put<{ success: boolean; message: string }>(`/capabilities/${id}`, data),

  /**
   * 删除能力
   */
  delete: (id: string) =>
    api.delete<{ success: boolean; message: string }>(`/capabilities/${id}`),

  /**
   * 更新能力排序
   */
  updateOrder: (orderedIds: string[]) =>
    api.put<{ success: boolean; message: string }>('/capabilities/reorder', { ids: orderedIds }),

  /**
   * 导出所有能力框架
   */
  export: () =>
    api.get<{ success: boolean; data: any[] }>('/capabilities/export'),

  /**
   * 导入能力框架
   */
  import: (capabilities: any[]) =>
    api.post<{ success: boolean; imported: number; updated: number; errors?: string[] }>(
      '/capabilities/import', 
      { capabilities }
    ),

  // ----- 子能力 -----

  /**
   * 创建子能力
   */
  createSub: (capabilityId: string, data: CreateSubCapabilityRequest) =>
    api.post<{ success: boolean; data: ManasimSubCapability }>(
      `/capabilities/${capabilityId}/subs`, 
      data
    ),

  /**
   * 更新子能力
   */
  updateSub: (subId: string, data: UpdateSubCapabilityRequest) =>
    api.put<{ success: boolean; message: string }>(`/capabilities/subs/${subId}`, data),

  /**
   * 删除子能力
   */
  deleteSub: (subId: string) =>
    api.delete<{ success: boolean; message: string }>(`/capabilities/subs/${subId}`),

  /**
   * 更新子能力排序
   */
  updateSubOrder: (capabilityId: string, orderedIds: string[]) =>
    api.put<{ success: boolean; message: string }>(
      `/capabilities/${capabilityId}/subs/order`, 
      { orderedIds }
    ),

  // ----- 场景关联（旧架构） -----

  /**
   * 更新场景的能力标签
   * @deprecated 使用 updateScenarioSubCapabilities 替代
   */
  updateScenarioCapability: (scenarioId: string, capabilityId: string | null) =>
    api.put<{ success: boolean; message: string }>(
      `/scenarios/${scenarioId}/capability`, 
      { capabilityId }
    ),

  // ============================================================================
  // 🆕 子能力扁平管理 API（新架构）
  // ============================================================================

  /**
   * 获取所有子能力（扁平列表）
   */
  getAllSubCapabilities: () =>
    api.get<{ success: boolean; data: ManasimSubCapability[] }>('/capabilities/sub-capabilities'),

  /**
   * 获取子能力列表（用于选择器）
   */
  getSubCapabilitiesForSelector: () =>
    api.get<{ success: boolean; data: { id: string; name: string; definition: string }[] }>(
      '/capabilities/sub-capabilities/selector'
    ),

  /**
   * 创建独立子能力
   */
  createSubCapabilityIndependent: (data: CreateSubCapabilityRequest) =>
    api.post<{ success: boolean; data: ManasimSubCapability }>(
      '/capabilities/sub-capabilities',
      data
    ),

  // ============================================================================
  // 🆕 场景-子能力关联 API（新架构）
  // ============================================================================

  /**
   * 获取场景关联的子能力
   */
  getScenarioSubCapabilities: (scenarioId: string) =>
    api.get<{ success: boolean; data: ScenarioSubCapability[] }>(
      `/capabilities/scenarios/${scenarioId}/sub-capabilities`
    ),

  /**
   * 更新场景的子能力关联
   */
  updateScenarioSubCapabilities: (scenarioId: string, links: { sub_capability_id: string; weight: number }[]) =>
    api.put<{ success: boolean; warnings?: string[] }>(
      `/capabilities/scenarios/${scenarioId}/sub-capabilities`,
      { links }
    ),

  /**
   * 检查场景是否可以发起评估
   */
  canEvaluateScenario: (scenarioId: string) =>
    api.get<{ success: boolean; data: { canEvaluate: boolean; reason?: string } }>(
      `/capabilities/scenarios/${scenarioId}/can-evaluate`
    )
};

// ============================================================================
// 评估 API
// ============================================================================

export const evaluationApi = {
  /**
   * 生成评估报告
   */
  generate: (conversationId: string) =>
    api.post<{ success: boolean; data?: ManasimEvaluation; error?: string }>(
      `/conversations/${conversationId}/evaluate`
    ),

  /**
   * 获取评估报告
   */
  get: (conversationId: string) =>
    api.get<{ success: boolean; data?: ManasimEvaluation; error?: string }>(
      `/conversations/${conversationId}/evaluation`
    )
};

// ============================================================================
// Simulator API
// ============================================================================

export interface ManasimSimulator {
  id: string;
  name: string;
  description: string | null;
  system_prompt: string;
  model: string;
  tags: string[];  // 标签数组
  sort_order: number;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export const simulatorApi = {
  /**
   * 获取所有 Simulator
   */
  getAll: () =>
    api.get<{ success: boolean; data: ManasimSimulator[] }>('/simulators'),

  /**
   * 获取所有启用的 Simulator
   */
  getActive: () =>
    api.get<{ success: boolean; data: ManasimSimulator[] }>('/simulators/active'),

  /**
   * 获取单个 Simulator
   */
  getById: (id: string) =>
    api.get<{ success: boolean; data: ManasimSimulator }>(`/simulators/${id}`),

  /**
   * 创建 Simulator
   */
  create: (data: { name: string; description?: string; system_prompt: string; model?: string; tags?: string[] }) =>
    api.post<{ success: boolean; data: ManasimSimulator }>('/simulators', data),

  /**
   * 更新 Simulator
   */
  update: (id: string, data: Partial<ManasimSimulator>) =>
    api.put<{ success: boolean; data: ManasimSimulator }>(`/simulators/${id}`, data),

  /**
   * 删除 Simulator
   */
  delete: (id: string) =>
    api.delete<{ success: boolean; message: string }>(`/simulators/${id}`),

  /**
   * 开启 Simulator 模式
   */
  start: (conversationId: string, simulatorId: string) =>
    api.post<{ success: boolean; data: { firstMessage: string; simulatorName: string } }>(
      `/simulators/conversation/${conversationId}/start`,
      { simulator_id: simulatorId }
    ),

  /**
   * 停止 Simulator 模式
   */
  stop: (conversationId: string) =>
    api.post<{ success: boolean; message: string }>(
      `/simulators/conversation/${conversationId}/stop`
    ),

  /**
   * 执行一轮对话（流式）- 返回 EventSource URL
   */
  getTurnStreamUrl: (conversationId: string) =>
    `${getApiBase()}/api/manasim/simulators/conversation/${conversationId}/turn`
};

// ============================================================================
// Scenario Eval API（AI 下属行为评估）
// ============================================================================

export const scenarioEvalApi = {
  /**
   * 获取场景的所有 Eval
   */
  getByScenario: (scenarioId: string) =>
    api.get<{ success: boolean; data: ManasimScenarioEval[] }>(`/scenarios/${scenarioId}/evals`),

  /**
   * 获取单个 Eval
   */
  getById: (evalId: string) =>
    api.get<{ success: boolean; data: ManasimScenarioEval }>(`/evals/${evalId}`),

  /**
   * 创建 Eval
   */
  create: (scenarioId: string, data: { name: string; description?: string; prompt_template: string }) =>
    api.post<{ success: boolean; data: ManasimScenarioEval }>(`/scenarios/${scenarioId}/evals`, data),

  /**
   * 更新 Eval
   */
  update: (evalId: string, data: Partial<ManasimScenarioEval>) =>
    api.put<{ success: boolean; message: string }>(`/evals/${evalId}`, data),

  /**
   * 删除 Eval
   */
  delete: (evalId: string) =>
    api.delete<{ success: boolean; message: string }>(`/evals/${evalId}`),

  /**
   * 为场景添加预置 Eval 模板
   */
  addPresets: (scenarioId: string) =>
    api.post<{ success: boolean; data: { added_count: number } }>(`/scenarios/${scenarioId}/evals/add-presets`),

  /**
   * 获取预置模板列表
   */
  getPresets: () =>
    api.get<{ success: boolean; data: Array<{ name: string; description: string }> }>('/evals/presets'),

  /**
   * 执行 Eval（并行）
   */
  run: (conversationId: string, evalIds: string[]) =>
    api.post<{ success: boolean; data: { result_ids: string[] } }>(
      `/conversations/${conversationId}/run-evals`,
      { eval_ids: evalIds }
    ),

  /**
   * 轮询 Eval 结果
   */
  poll: (resultIds: string[]) =>
    api.post<{ success: boolean; data: EvalExecutionStatus[] }>(
      '/eval-results/poll',
      { result_ids: resultIds }
    ),

  /**
   * 获取对话的所有 Eval 结果
   */
  getResults: (conversationId: string) =>
    api.get<{ success: boolean; data: ManasimEvalResult[] }>(`/conversations/${conversationId}/eval-results`)
};

// ============================================================================
// 消息点评 API
// ============================================================================

export const commentApi = {
  /**
   * 生成消息点评
   */
  generate: (conversationId: string, messageId: string, model?: string) =>
    api.post<{ success: boolean; data: ManasimMessageComment }>(
      `/conversations/${conversationId}/messages/${messageId}/comment`,
      { model },
      { timeout: 60000 }
    ),

  /**
   * 重新生成消息点评
   */
  regenerate: (conversationId: string, messageId: string, model?: string) =>
    api.put<{ success: boolean; data: ManasimMessageComment }>(
      `/conversations/${conversationId}/messages/${messageId}/comment`,
      { model },
      { timeout: 60000 }
    ),

  /**
   * 获取单条消息的点评
   */
  getByMessageId: (conversationId: string, messageId: string) =>
    api.get<{ success: boolean; data: ManasimMessageComment | null }>(
      `/conversations/${conversationId}/messages/${messageId}/comment`
    ),

  /**
   * 获取对话的所有点评
   */
  getByConversationId: (conversationId: string) =>
    api.get<{ success: boolean; data: ManasimMessageComment[] }>(
      `/conversations/${conversationId}/comments`
    ),
};

// ============================================================================
// ManaSim Eval API（评估系统）
// ============================================================================

// 创建独立的 eval API 实例
const evalApi = axios.create({
  headers: {
    'Content-Type': 'application/json'
  },
  timeout: 60000 // Eval 执行可能需要更长时间
});

// 请求拦截器 - 动态设置 baseURL
evalApi.interceptors.request.use(
  (config) => {
    const baseURL = `${getApiBase()}/api/manasim-eval`;
    config.baseURL = baseURL;
    console.log('[ManaSim Eval API] 请求:', config.method?.toUpperCase(), baseURL + config.url);
    return config;
  },
  (error) => {
    console.error('[ManaSim Eval API] 请求错误:', error);
    return Promise.reject(error);
  }
);

// 响应拦截器
evalApi.interceptors.response.use(
  (response) => {
    console.log('[ManaSim Eval API] 响应:', response.status, response.config.url);
    return response;
  },
  (error) => {
    console.error('[ManaSim Eval API] 响应错误:', error.response?.status, error.message);
    return Promise.reject(error);
  }
);

export const manasimEvalApi = {
  // ----- Grader API -----
  graders: {
    /** 获取所有 Grader */
    getAll: () =>
      evalApi.get<{ success: boolean; data: ManasimEvalGrader[] }>('/graders'),

    /** 获取所有启用的 Grader */
    getActive: () =>
      evalApi.get<{ success: boolean; data: ManasimEvalGrader[] }>('/graders/active'),

    /** 获取单个 Grader */
    getById: (id: string) =>
      evalApi.get<{ success: boolean; data: ManasimEvalGrader }>(`/graders/${id}`),

    /** 创建 Grader */
    create: (data: CreateGraderRequest) =>
      evalApi.post<{ success: boolean; data: ManasimEvalGrader }>('/graders', data),

    /** 更新 Grader */
    update: (id: string, data: UpdateGraderRequest) =>
      evalApi.put<{ success: boolean; data: ManasimEvalGrader }>(`/graders/${id}`, data),

    /** 删除 Grader */
    delete: (id: string) =>
      evalApi.delete<{ success: boolean; message: string }>(`/graders/${id}`),

    /** 添加预置 Grader */
    addPresets: () =>
      evalApi.post<{ success: boolean; message: string; added_count: number }>('/graders/add-presets'),

    /** 获取预置模板列表 */
    getPresets: () =>
      evalApi.get<{ success: boolean; data: Array<{ name: string; description: string; prompt_template: string }> }>('/graders/presets')
  },

  // ----- Eval 定义 API -----
  definitions: {
    /** 获取所有 Eval 定义 */
    getAll: () =>
      evalApi.get<{ success: boolean; data: ManasimEvalDefinition[] }>('/definitions'),

    /** 获取单个 Eval 定义（含 Tasks） */
    getById: (id: string) =>
      evalApi.get<{ success: boolean; data: ManasimEvalDefinitionWithTasks }>(`/definitions/${id}`),

    /** 创建 Eval 定义 */
    create: (data: CreateEvalRequest) =>
      evalApi.post<{ success: boolean; data: ManasimEvalDefinition }>('/definitions', data),

    /** 更新 Eval 定义 */
    update: (id: string, data: UpdateEvalRequest) =>
      evalApi.put<{ success: boolean; data: ManasimEvalDefinition }>(`/definitions/${id}`, data),

    /** 删除 Eval 定义 */
    delete: (id: string) =>
      evalApi.delete<{ success: boolean; message: string }>(`/definitions/${id}`),

    /** 执行 Eval */
    run: (id: string) =>
      evalApi.post<{ success: boolean; data: ManasimEvalRun; message: string }>(`/definitions/${id}/run`),

    /** 导出 Eval 定义 */
    export: (id: string) =>
      evalApi.get<string>(`/definitions/${id}/export`, { responseType: 'text' }),

    /** 导入 Eval 定义 */
    import: (data: ImportEvalRequest) =>
      evalApi.post<{ success: boolean; data: ManasimEvalDefinitionWithTasks; message: string }>('/definitions/import', data),

    // ----- Eval 级 Grader (Phase 2) -----
    
    /** 获取 Eval 级 Grader 列表 */
    getGraders: (evalId: string) =>
      evalApi.get<{ success: boolean; data: ManasimEvalGrader[] }>(`/definitions/${evalId}/graders`),

    /** 设置 Eval 级 Grader（替换现有） */
    setGraders: (evalId: string, graderIds: string[]) =>
      evalApi.put<{ success: boolean; data: ManasimEvalGrader[] }>(`/definitions/${evalId}/graders`, { grader_ids: graderIds }),

    /** 添加单个 Grader 到 Eval */
    addGrader: (evalId: string, graderId: string) =>
      evalApi.post<{ success: boolean; message: string }>(`/definitions/${evalId}/graders/${graderId}`),

    /** 从 Eval 移除 Grader */
    removeGrader: (evalId: string, graderId: string) =>
      evalApi.delete<{ success: boolean; message: string }>(`/definitions/${evalId}/graders/${graderId}`),

    // ----- 🆕 评估级 Grader API -----
    
    /** 获取评估级 Grader 列表（用于 ManaSim 评估输出质量评分） */
    getEvaluationGraders: (evalId: string) =>
      evalApi.get<{ success: boolean; data: ManasimEvalGrader[] }>(`/definitions/${evalId}/evaluation-graders`),

    /** 设置评估级 Grader（替换现有） */
    setEvaluationGraders: (evalId: string, graderIds: string[]) =>
      evalApi.put<{ success: boolean; data: ManasimEvalGrader[] }>(`/definitions/${evalId}/evaluation-graders`, { grader_ids: graderIds })
  },

  // ----- Task API -----
  tasks: {
    /** 获取单个 Task（含 Graders） */
    getById: (id: string) =>
      evalApi.get<{ success: boolean; data: ManasimEvalTask }>(`/tasks/${id}`),

    /** 创建 Task */
    create: (evalId: string, data: CreateTaskRequest) =>
      evalApi.post<{ success: boolean; data: ManasimEvalTask }>(`/definitions/${evalId}/tasks`, data),

    /** 更新 Task */
    update: (id: string, data: UpdateTaskRequest) =>
      evalApi.put<{ success: boolean; data: ManasimEvalTask }>(`/tasks/${id}`, data),

    /** 删除 Task */
    delete: (id: string) =>
      evalApi.delete<{ success: boolean; message: string }>(`/tasks/${id}`),

    /** 更新 Task 的 Graders */
    setGraders: (taskId: string, graderIds: string[]) =>
      evalApi.put<{ success: boolean; data: ManasimEvalTask }>(`/tasks/${taskId}/graders`, { grader_ids: graderIds }),

    // Phase 3: 节点级 Grader
    /** 获取 Task 的节点级 Grader 配置 */
    getNodeGraders: (taskId: string) =>
      evalApi.get<{ success: boolean; data: Array<{ grader: ManasimEvalGrader; node_type: string }> }>(`/tasks/${taskId}/node-graders`),

    /** 设置 Task 的节点级 Grader */
    setNodeGraders: (taskId: string, nodeGraders: Array<{ grader_id: string; node_type: string }>) =>
      evalApi.put<{ success: boolean; data: Array<{ grader: ManasimEvalGrader; node_type: string }> }>(`/tasks/${taskId}/node-graders`, { node_graders: nodeGraders })
  },

  // ----- Run API -----
  runs: {
    /** 获取所有执行记录 */
    getAll: () =>
      evalApi.get<{ success: boolean; data: ManasimEvalRun[] }>('/runs'),

    /** 获取执行详情（含 Trials 和 Grades） */
    getById: (id: string) =>
      evalApi.get<{ success: boolean; data: ManasimEvalRunWithTrials }>(`/runs/${id}`),

    /** 获取执行进度（轮询用） */
    getProgress: (id: string) =>
      evalApi.get<{ success: boolean; data: RunProgress }>(`/runs/${id}/progress`),

    /** 导出执行报告（JSON） */
    exportJSON: (id: string) =>
      evalApi.get<string>(`/runs/${id}/export?format=json`, { responseType: 'text' }),

    /** 导出执行报告（CSV） */
    exportCSV: (id: string) =>
      evalApi.get<string>(`/runs/${id}/export?format=csv`, { responseType: 'text' }),

    /** 🔥 删除执行记录 */
    delete: (id: string) =>
      evalApi.delete<{ success: boolean; message: string }>(`/runs/${id}`),

    /** 🔥 停止执行 */
    stop: (id: string) =>
      evalApi.post<{ success: boolean; message: string }>(`/runs/${id}/stop`)
  },

  // ----- Trial API -----
  trials: {
    /** 获取 Trial 详情（含对话历史和评分） */
    getById: (id: string) =>
      evalApi.get<{ success: boolean; data: ManasimEvalTrialDetail }>(`/trials/${id}`)
  },

  // ----- 🔥 智能诊断 API -----
  diagnosis: {
    /** 对 Trial 进行智能诊断 */
    diagnose: (trialId: string, gradeId?: string) =>
      evalApi.post<{ success: boolean; data: DiagnosisResult }>('/diagnose', { trial_id: trialId, grade_id: gradeId }),
    
    /** 获取 Trial 的所有历史诊断报告 */
    getByTrialId: (trialId: string) =>
      evalApi.get<{ success: boolean; data: DiagnosisResult[] }>(`/diagnose/trial/${trialId}`),
    
    /** 获取单个诊断报告 */
    getById: (id: string) =>
      evalApi.get<{ success: boolean; data: DiagnosisResult }>(`/diagnose/${id}`),
    
    /** 🆕 使用指定诊断器执行诊断 */
    diagnoseWithDiagnoser: (diagnoserId: string, context: {
      trialId?: string;
      gradeId?: string;
      scenarioId?: string;
      extraData?: Record<string, any>;
    }) =>
      evalApi.post<{ success: boolean; data: DiagnosisResult }>('/diagnose-with-diagnoser', {
        diagnoser_id: diagnoserId,
        trial_id: context.trialId,
        grade_id: context.gradeId,
        scenario_id: context.scenarioId,
        extra_data: context.extraData
      })
  },

  // ----- 🆕 诊断器 API -----
  diagnosers: {
    /** 获取所有诊断器 */
    getAll: () =>
      evalApi.get<{ success: boolean; data: Diagnoser[] }>('/diagnosers'),
    
    /** 获取激活的诊断器 */
    getActive: () =>
      evalApi.get<{ success: boolean; data: Diagnoser[] }>('/diagnosers/active'),
    
    /** 按类型获取诊断器 */
    getByType: (type: DiagnoserType) =>
      evalApi.get<{ success: boolean; data: Diagnoser[] }>(`/diagnosers/type/${type}`),
    
    /** 获取单个诊断器 */
    getById: (id: string) =>
      evalApi.get<{ success: boolean; data: Diagnoser }>(`/diagnosers/${id}`),
    
    /** 创建诊断器 */
    create: (data: {
      name: string;
      diagnoser_type: DiagnoserType;
      description?: string;
      target_prompts?: string[];
      system_prompt: string;
      user_message_template: string;
      variables?: string[];
    }) =>
      evalApi.post<{ success: boolean; data: { id: string } }>('/diagnosers', data),
    
    /** 更新诊断器 */
    update: (id: string, data: Partial<Diagnoser>) =>
      evalApi.put<{ success: boolean }>(`/diagnosers/${id}`, data),
    
    /** 删除诊断器 */
    delete: (id: string) =>
      evalApi.delete<{ success: boolean }>(`/diagnosers/${id}`)
  }
};

// 导出统一的 API 对象
export const manasimApi = {
  scenarios: scenarioApi,
  conversations: conversationApi,
  prompts: promptApi,
  capabilities: capabilityApi,
  evaluations: evaluationApi,
  simulators: simulatorApi,
  scenarioEvals: scenarioEvalApi,
  comments: commentApi,
  eval: manasimEvalApi
};



