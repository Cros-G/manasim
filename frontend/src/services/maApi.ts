/**
 * Multi-Agent API 服务
 * 
 * 提供 MA 系统的 API 调用方法：
 * - 行为准则管理
 * - MA 提示词管理
 * - MA 对话管理
 */

import axios from 'axios';
import type {
  MABehaviorPrinciple,
  MAPrompt,
  MAConversation,
  MAConversationDetail,
  MAReplyResponse,
  CreateMAConversationRequest,
  SendMAMessageRequest,
  MAStageType,
  MAPromptType,
  MASimulator
} from '../types/ma';

import { API_BASE_URL } from './api';

// 创建 MA 专用的 axios 实例（使用较长超时，因为涉及两次 AI 调用）
const maApiClient = axios.create({
  baseURL: API_BASE_URL,
  timeout: 180000, // 3分钟超时，因为 MA 需要 Facilitator + Customer 两次 AI 调用
  headers: {
    'Content-Type': 'application/json',
  },
});

// 请求拦截器
maApiClient.interceptors.request.use(
  (config) => {
    console.log('🚀 [MA-API] Request:', config.method?.toUpperCase(), config.url);
    return config;
  },
  (error) => {
    console.error('❌ [MA-API] Request Error:', error);
    return Promise.reject(error);
  }
);

// 响应拦截器
maApiClient.interceptors.response.use(
  (response) => {
    console.log('✅ [MA-API] Response:', response.status, response.config.url);
    return response;
  },
  (error) => {
    console.error('❌ [MA-API] Response Error:', error.response?.status, error.response?.data);
    return Promise.reject(error);
  }
);

/**
 * MA API 服务对象
 */
export const maApi = {
  /**
   * 行为准则 API
   */
  behaviorPrinciples: {
    /** 获取所有行为准则 */
    getAll: () => 
      maApiClient.get<{ data: MABehaviorPrinciple[] }>('/ma/behavior-principles'),
    
    /** 根据环节类型获取行为准则 */
    getByStageType: (stageType: MAStageType) =>
      maApiClient.get<{ data: MABehaviorPrinciple }>(`/ma/behavior-principles/stage/${stageType}`),
    
    /** 更新行为准则 */
    update: (id: string, data: { principlesContent: string }) =>
      maApiClient.put<{ data: MABehaviorPrinciple }>(`/ma/behavior-principles/${id}`, data),
  },

  /**
   * MA 提示词 API（支持版本管理）
   */
  prompts: {
    /** 获取所有 MA 提示词（所有版本） */
    getAll: () =>
      maApiClient.get<{ data: MAPrompt[] }>('/ma/prompts'),
    
    /** 根据类型获取激活的提示词 */
    getByType: (promptType: MAPromptType) =>
      maApiClient.get<{ data: MAPrompt }>(`/ma/prompts/type/${promptType}`),
    
    /** 获取指定类型的所有版本 */
    getVersions: (promptType: MAPromptType) =>
      maApiClient.get<{ data: MAPrompt[] }>(`/ma/prompts/type/${promptType}/versions`),
    
    /** 创建新版本 */
    createVersion: (promptType: MAPromptType, data: { name: string; template: string; variables?: string[]; userMessage?: string | null }) =>
      maApiClient.post<{ data: MAPrompt }>(`/ma/prompts/type/${promptType}/versions`, data),

    /** 更新提示词 */
    update: (id: string, data: { name?: string; template?: string; variables?: string[]; userMessage?: string | null }) =>
      maApiClient.put<{ data: MAPrompt }>(`/ma/prompts/${id}`, data),
    
    /** 激活版本 */
    activate: (id: string) =>
      maApiClient.post<{ data: MAPrompt }>(`/ma/prompts/${id}/activate`),
    
    /** 复制版本 */
    duplicate: (id: string, name?: string) =>
      maApiClient.post<{ data: MAPrompt }>(`/ma/prompts/${id}/duplicate`, { name }),
    
    /** 删除版本 */
    delete: (id: string) =>
      maApiClient.delete<{ data: { id: string } }>(`/ma/prompts/${id}`),
  },

  /**
   * MA 对话 API
   */
  conversations: {
    /** 获取所有 MA 对话列表 */
    getAll: () =>
      maApiClient.get<{ data: MAConversation[] }>('/ma/conversations'),
    
    /** 获取对话详情（包含消息列表） */
    getById: (id: string) =>
      maApiClient.get<{ data: MAConversationDetail }>(`/ma/conversations/${id}`),
    
    /** 创建 MA 对话 */
    create: (data: CreateMAConversationRequest) =>
      maApiClient.post<{ data: MAConversation }>('/ma/conversations', data),
    
    /** 发送消息并获取 MA 回复 */
    sendMessage: (conversationId: string, data: SendMAMessageRequest) =>
      maApiClient.post<{ data: MAReplyResponse }>(
        `/ma/conversations/${conversationId}/messages`,
        data
      ),
    
    /** 重命名 MA 对话 */
    rename: (id: string, name: string) =>
      maApiClient.put<{ data: MAConversation }>(`/ma/conversations/${id}`, { name }),
    
    /** 删除 MA 对话 */
    delete: (id: string) =>
      maApiClient.delete<{ data: { id: string } }>(`/ma/conversations/${id}`),

    /** 批量删除 MA 对话 */
    batchDelete: (ids: string[]) =>
      maApiClient.post<{ data: { deletedCount: number }; message: string }>('/ma/conversations/batch-delete', { ids }),
    
    /** 重新生成最后一条 AI 回复（重说） */
    regenerate: (conversationId: string, model?: string, facilitatorMode?: 'single' | 'multi') =>
      maApiClient.post<{ data: MAReplyResponse }>(
        `/ma/conversations/${conversationId}/regenerate`,
        { model, facilitatorMode }
      ),
    
    /**
     * 流式发送消息
     * 返回一个 AsyncGenerator，按事件类型 yield 数据
     * 
     * 事件类型：
     * - user_message: 用户消息确认
     * - facilitator_done: Facilitator 完成，包含耗时和环节信息
     * - customer_chunk: Customer 的流式内容块
     * - done: 全部完成，包含完整回复和状态
     * - error: 错误信息
     * 
     * @param facilitatorMode 'single' | 'multi' - single 为单一 Facilitator，multi 为并行三子任务
     */
    sendMessageStream: async function* (
      conversationId: string, 
      content: string, 
      model?: string,
      facilitatorMode?: 'single' | 'multi',
      signal?: AbortSignal,
    ): AsyncGenerator<MAStreamEvent> {
      // Bug 修复：透传 AbortSignal 到 fetch，让用户切换对话/离开页面时
      // 能取消 in-flight 请求，避免烧 token + setState on unmounted。
      const fetchInit: RequestInit = {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ content, model, facilitatorMode }),
      };
      if (signal) {
        fetchInit.signal = signal;
      }
      const response = await fetch(
        `${API_BASE_URL}/ma/conversations/${conversationId}/messages/stream`,
        fetchInit,
      );
      
      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`);
      }
      
      const reader = response.body?.getReader();
      if (!reader) {
        throw new Error('No response body');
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
          
          for (const line of lines) {
            if (line.startsWith('data: ')) {
              try {
                const data = JSON.parse(line.slice(6));
                yield data as MAStreamEvent;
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
  },

  /**
   * MA Simulator API
   */
  simulators: {
    getAll: () =>
      maApiClient.get<{ success: boolean; data: MASimulator[] }>('/ma/simulators'),

    getById: (id: string) =>
      maApiClient.get<{ success: boolean; data: MASimulator }>(`/ma/simulators/${id}`),

    create: (data: { name: string; description?: string; system_prompt: string; model?: string; tags?: string[]; variant?: string | null }) =>
      maApiClient.post<{ success: boolean; data: MASimulator }>('/ma/simulators', data),

    update: (id: string, data: { name?: string; description?: string | null; system_prompt?: string; model?: string; tags?: string[]; variant?: string | null }) =>
      maApiClient.put<{ success: boolean; data: MASimulator }>(`/ma/simulators/${id}`, data),

    delete: (id: string) =>
      maApiClient.delete<{ success: boolean; message: string }>(`/ma/simulators/${id}`),
  },

  /**
   * MA 残局（测试场景）API
   */
  scenarios: {
    /** 获取所有 MA 残局 */
    getAll: (params?: { tags?: string[]; sceneId?: string; sortBy?: string; order?: string }) =>
      maApiClient.get<{ data: MATestScenario[] }>('/ma/scenarios', { params }),
    
    /** 获取单个残局详情 */
    getById: (id: string) =>
      maApiClient.get<{ data: MATestScenario }>(`/ma/scenarios/${id}`),
    
    /** 创建残局（保存当前对话） */
    create: (data: { conversation_id: string; name: string; description: string; tags: string[] }) =>
      maApiClient.post<{ data: MATestScenario }>('/ma/scenarios', data),
    
    /** 更新残局信息 */
    update: (id: string, data: { name?: string; description?: string; tags?: string[] }) =>
      maApiClient.put<{ data: MATestScenario }>(`/ma/scenarios/${id}`, data),
    
    /** 删除残局 */
    delete: (id: string) =>
      maApiClient.delete(`/ma/scenarios/${id}`),
    
    /** 加载残局（创建新对话） */
    load: (id: string) =>
      maApiClient.post<{ data: LoadMAScenarioResponse }>(`/ma/scenarios/${id}/load`),
  },
};

// MA 测试场景类型（前端使用）
export interface MATestScenario {
  id: string;
  name: string;
  description: string;
  tags: string[];
  conversation_snapshot: any;
  source_conversation_id?: string;
  scene_id?: string;
  scene_name: string;
  message_count: number;
  last_message_role: 'user' | 'assistant';
  last_message_preview: string;
  conversation_model: string;
  created_at: string;
  created_by?: string;
  last_used_at?: string;
  use_count: number;
}

export interface LoadMAScenarioResponse {
  new_conversation_id: string;
  scenario_name: string;
  snapshot: any;
}

// MA 流式事件类型
export type MAStreamEvent = 
  | { type: 'user_message'; data: { id: string; role: 'user'; content: string; timestamp: string } }
  | { type: 'facilitator_done'; data: { 
      stageInfo: any; 
      mentalStateUpdate: any; 
      facilitatorMs: number;
      facilitatorMode?: 'single' | 'multi';
      multiFTiming?: {
        trustMs: number;
        stageMs: number;
        stateMs: number;
        totalMs: number;
      };
    }}
  | { type: 'customer_chunk'; data: { content: string } }
  | { type: 'done'; data: { 
      reply: { id: string; role: 'assistant'; content: string; timestamp: string; strategy: string };
      updatedPsychologicalState: any;
      timing: { facilitatorMs: number; customerMs: number; totalMs: number };
    }}
  | { type: 'error'; message: string };

export default maApi;

