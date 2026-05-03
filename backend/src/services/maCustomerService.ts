/**
 * MA Customer 服务
 * 
 * 负责：
 * 1. 构建 Customer 系统提示词
 * 2. 根据环节类型获取对应的行为准则
 * 3. 解析 Customer AI 输出（策略和内容）
 */

import { maPromptService } from './maPromptService';
import { maBehaviorPrinciplesService } from './maBehaviorPrinciplesService';
import {
  CustomerInputVariables,
  CustomerOutput,
  CustomerEmotion,
  MAStageType
} from '../types/ma';

class MACustomerService {
  /**
   * 构建 Customer 系统提示词
   * 自动获取对应环节类型的行为准则
   */
  async buildCustomerPrompt(variables: CustomerInputVariables): Promise<string> {
    // 获取对应环节类型的行为准则
    const behaviorPrinciple = await maBehaviorPrinciplesService.getPrincipleByStageType(
      variables.stageType
    );
    
    // 获取 Customer 提示词模板
    const promptConfig = await maPromptService.getPromptByType('customer');
    
    // 生成状态摘要变量（如果没有传入）
    const statusVariables = this.generateStatusVariables(variables.currentMentalState);
    
    // 渲染行为准则（先替换状态变量）
    const renderedBehaviorPrinciples = maPromptService.renderPrompt(
      behaviorPrinciple.principlesContent,
      {
        // Classic 版状态变量
        concern_status: variables.concernStatus || statusVariables.concernStatus,
        objection_status: variables.objectionStatus || statusVariables.objectionStatus,
        status_summary: variables.statusSummary || statusVariables.statusSummary,
        // H 版状态变量
        anger_score: variables.angerScore || statusVariables.angerScore,
        demand_status: variables.demandStatus || statusVariables.demandStatus,
        escalation_status: variables.escalationStatus || statusVariables.escalationStatus,
        // Other 环节专用变量
        stage_summary: variables.stageSummary || '',
        key_messages: variables.keyMessages || ''
      }
    );
    
    const renderedPrompt = maPromptService.renderPrompt(promptConfig.template, {
      role_name: variables.roleName,
      time_set: variables.timeSet,
      detailed_background: variables.detailedBackground,
      stage_type: variables.stageType,
      behavior_principles: renderedBehaviorPrinciples,
      current_mental_state: variables.currentMentalState,
      current_mental_state_concise: variables.currentMentalStateConcise || variables.currentMentalState,
      // Classic 版
      concern_status: variables.concernStatus || statusVariables.concernStatus,
      objection_status: variables.objectionStatus || statusVariables.objectionStatus,
      status_summary: variables.statusSummary || statusVariables.statusSummary,
      // H 版
      anger_score: variables.angerScore || statusVariables.angerScore,
      demand_status: variables.demandStatus || statusVariables.demandStatus,
      escalation_status: variables.escalationStatus || statusVariables.escalationStatus,
      // Multi-F 信息提取 & 发散记录
      extracted_info: variables.extractedInfo || '',
      divergence_log: variables.divergenceLog || ''
    });
    
    return renderedPrompt;
  }

  /**
   * 从认知状态 JSON 生成状态摘要变量
   * 自动检测是 Classic 版还是 H 版，并生成对应的状态变量
   */
  private generateStatusVariables(currentMentalStateJson: string): {
    // Classic 版
    concernStatus: string;
    objectionStatus: string;
    statusSummary: string;
    // H 版
    angerScore: string;
    demandStatus: string;
    escalationStatus: string;
  } {
    try {
      const state = JSON.parse(currentMentalStateJson);
      const customerState = state.customerState || state;
      
      // 检测是否为 H 版（通过检查是否有 demands 或 anger 字段）
      const isHVariant = !!(customerState.demands || customerState.anger || customerState.escalations);
      
      if (isHVariant) {
        // ========== H 版状态变量生成 ==========
        console.log('[Customer] 检测到 H 版心理状态');
        
        // 生成愤怒度分数
        const anger = customerState.anger || { score: 50 };
        const angerScore = String(anger.score || 50);
        
        // 生成核心诉求状态摘要
        const demands = customerState.demands || [];
        const demandStatus = demands
          .map((d: any) => `${d.id}: ${d.status}`)
          .join(', ') || '(无核心诉求)';
        
        // 生成升级话术状态摘要
        const escalations = customerState.escalations || [];
        const escalationStatus = escalations
          .map((e: any) => `${e.id}: ${e.status}`)
          .join(', ') || '(无升级话术)';
        
        // 生成综合状态摘要
        const allStatuses = [
          `愤怒度: ${angerScore}`,
          ...demands.map((d: any) => `${d.id}: ${d.status}`),
          ...escalations.map((e: any) => `${e.id}: ${e.status}`)
        ];
        const statusSummary = allStatuses.join(', ');
        
        console.log('[Customer] H版状态摘要:', { angerScore, demandStatus, escalationStatus });
        
        return {
          // Classic 版字段保持兼容
          concernStatus: '(H版不适用)',
          objectionStatus: '(H版不适用)',
          statusSummary,
          // H 版字段
          angerScore,
          demandStatus,
          escalationStatus
        };
      } else {
        // ========== Classic 版状态变量生成 ==========
        console.log('[Customer] 检测到 Classic 版心理状态');
        
        // 生成关注点状态摘要（附带主题，降低 LLM 跨块查表的认知负担）
        const concernPoints = customerState.concernPoints || [];
        const concernStatus = concernPoints
          .map((c: any) => `${c.id} (${c.concern || '未知'}): ${c.status}`)
          .join(', ') || '(无关注点)';
        
        // 生成异议状态摘要（附带主题）
        const keyObjections = customerState.keyObjections || [];
        const objectionStatus = keyObjections
          .map((o: any) => `${o.id} (${o.objection || '未知'}): ${o.status}`)
          .join(', ') || '(无异议)';
        
        // 生成综合状态摘要
        const allStatuses = [
          ...concernPoints.map((c: any) => `${c.id} (${c.concern || '未知'}): ${c.status}`),
          ...keyObjections.map((o: any) => `${o.id} (${o.objection || '未知'}): ${o.status}`)
        ];
        const statusSummary = allStatuses.join(', ') || '(无状态)';
        
        console.log('[Customer] Classic版状态摘要:', { concernStatus, objectionStatus, statusSummary });
        
        return {
          concernStatus,
          objectionStatus,
          statusSummary,
          // H 版字段保持兼容
          angerScore: '(Classic版不适用)',
          demandStatus: '(Classic版不适用)',
          escalationStatus: '(Classic版不适用)'
        };
      }
    } catch (error) {
      console.warn('[Customer] 解析认知状态失败，使用默认值:', error);
      return {
        concernStatus: '(解析失败)',
        objectionStatus: '(解析失败)',
        statusSummary: '(解析失败)',
        angerScore: '(解析失败)',
        demandStatus: '(解析失败)',
        escalationStatus: '(解析失败)'
      };
    }
  }

  /**
   * 解析 Customer AI 输出
   * 支持多种格式：
   * - strategy：xxx / - content：xxx
   * - JSON 格式 { "strategy": "xxx", "content": "xxx" }
   * 
   * @throws Error 如果输出格式无效
   */
  parseCustomerResponse(rawResponse: string): CustomerOutput {
    if (!rawResponse || rawResponse.trim() === '') {
      throw new Error('Customer 输出为空');
    }
    
    // 第一步：提取情绪标签（规则：找最后一个]，后面是内容，前面匹配情绪标签）
    let emotion: CustomerEmotion | undefined;
    let responseToProcess = rawResponse.trim();
    
    // 查找最后一个 ] 的位置
    const lastBracketIndex = responseToProcess.lastIndexOf(']');
    if (lastBracketIndex !== -1 && lastBracketIndex < responseToProcess.length - 1) {
      // ] 后面有内容，提取为实际回复
      const beforeBracket = responseToProcess.substring(0, lastBracketIndex + 1);
      const afterBracket = responseToProcess.substring(lastBracketIndex + 1).trim();
      
      if (afterBracket) {
        responseToProcess = afterBracket;
        
        // 尝试匹配情绪标签
        if (/\[positive\]/i.test(beforeBracket)) {
          emotion = 'positive';
          console.log(`[Customer解析] 检测到情绪标签: positive`);
        } else if (/\[negative\]/i.test(beforeBracket)) {
          emotion = 'negative';
          console.log(`[Customer解析] 检测到情绪标签: negative`);
        } else if (/\[neutral\]/i.test(beforeBracket)) {
          emotion = 'neutral';
          console.log(`[Customer解析] 检测到情绪标签: neutral`);
        } else {
          // 没匹配上已知标签，默认 neutral
          emotion = 'neutral';
          console.log(`[Customer解析] 未识别的标签 "${beforeBracket}"，使用默认 neutral`);
        }
      }
    }
    
    // 先尝试解析 JSON 格式
    try {
      const jsonMatch = responseToProcess.match(/\{[\s\S]*\}/);
      if (jsonMatch) {
        const parsed = JSON.parse(jsonMatch[0]);
        if (parsed.strategy && parsed.content) {
          const result: CustomerOutput = {
            strategy: parsed.strategy.trim(),
            content: parsed.content.trim()
          };
          if (emotion) result.emotion = emotion;
          return result;
        }
      }
    } catch {
      // JSON 解析失败，继续尝试其他格式
    }
    
    // 尝试多种格式解析 strategy（使用移除了情绪标签的内容）
    let strategy = '';
    let content = '';
    
    // 格式1: - strategy: xxx 或 • strategy: xxx
    const strategyMatch1 = responseToProcess.match(/[-•*]\s*strategy[：:]\s*(.+?)(?=\n[-•*]\s*content|$)/is);
    // 格式2: strategy: xxx (无前缀)
    const strategyMatch2 = responseToProcess.match(/^strategy[：:]\s*(.+?)(?=\ncontent|$)/ims);
    // 格式3: **strategy**: xxx
    const strategyMatch3 = responseToProcess.match(/\*\*strategy\*\*[：:]\s*(.+?)(?=\n\*\*content|$)/is);
    
    if (strategyMatch1?.[1]) {
      strategy = strategyMatch1[1].trim();
    } else if (strategyMatch2?.[1]) {
      strategy = strategyMatch2[1].trim();
    } else if (strategyMatch3?.[1]) {
      strategy = strategyMatch3[1].trim();
    }
    
    // 尝试多种格式解析 content
    // 格式1: - content: xxx
    const contentMatch1 = responseToProcess.match(/[-•*]\s*content[：:]\s*([\s\S]+?)$/i);
    // 格式2: content: xxx (无前缀)
    const contentMatch2 = responseToProcess.match(/^content[：:]\s*([\s\S]+?)$/im);
    // 格式3: **content**: xxx
    const contentMatch3 = responseToProcess.match(/\*\*content\*\*[：:]\s*([\s\S]+?)$/i);
    
    if (contentMatch1?.[1]) {
      content = contentMatch1[1].trim();
    } else if (contentMatch2?.[1]) {
      content = contentMatch2[1].trim();
    } else if (contentMatch3?.[1]) {
      content = contentMatch3[1].trim();
    }
    
    // 如果还是解析失败，尝试用换行分割
    if (!strategy || !content) {
      const lines = responseToProcess.split('\n').filter(l => l.trim());
      if (lines.length >= 2) {
        // 假设第一行是 strategy，剩余是 content
        const firstLine = lines[0] ?? '';
        strategy = strategy || firstLine.replace(/^[-•*\s]*strategy[：:]?\s*/i, '').trim();
        content = content || lines.slice(1).join('\n').replace(/^[-•*\s]*content[：:]?\s*/i, '').trim();
      }
    }
    
    // 如果解析不到 strategy，把整个回复当作 content
    if (!strategy && !content) {
      console.warn('[Customer解析] 无法解析格式，直接使用原始输出作为 content');
      const result: CustomerOutput = {
        strategy: '(未解析到策略)',
        content: responseToProcess
      };
      if (emotion) result.emotion = emotion;
      return result;
    }
    
    if (!strategy) {
      console.warn('[Customer解析] 缺少 strategy，使用默认值');
      strategy = '(未解析到策略)';
    }
    
    if (!content) {
      // 如果只有 strategy 没有 content，把剩余部分当作 content
      console.warn('[Customer解析] 缺少 content，使用原始输出');
      content = responseToProcess.replace(/[-•*\s]*strategy[：:].+?\n?/i, '').trim() || responseToProcess;
    }
    
    const result: CustomerOutput = { strategy, content };
    if (emotion) result.emotion = emotion;
    return result;
  }

  /**
   * 获取指定环节类型的行为准则
   */
  async getBehaviorPrinciples(stageType: MAStageType): Promise<string> {
    const principle = await maBehaviorPrinciplesService.getPrincipleByStageType(stageType);
    return principle.principlesContent;
  }
}

export const maCustomerService = new MACustomerService();

