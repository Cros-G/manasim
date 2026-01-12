/**
 * MA Facilitator 服务
 * 
 * 负责：
 * 1. 构建 Facilitator 系统提示词
 * 2. 解析 Facilitator AI 输出
 * 3. 提取环节信息和认知状态更新
 */

import { maPromptService } from './maPromptService';
import {
  FacilitatorInputVariables,
  FacilitatorOutput,
  FacilitatorRawOutput,
  FacilitatorStageInfo,
  FacilitatorMentalStateUpdate,
  MAStageType
} from '../types/ma';

class MAFacilitatorService {
  /**
   * 构建 Facilitator 系统提示词
   */
  async buildFacilitatorPrompt(variables: FacilitatorInputVariables): Promise<string> {
    // 获取 Facilitator 提示词模板
    const promptConfig = await maPromptService.getPromptByType('facilitator');
    
    // 渲染提示词
    // 同时传入 camelCase 和 snake_case 变量名，兼容不同版本的模板
    const renderedPrompt = maPromptService.renderPrompt(promptConfig.template, {
      roleName: variables.roleName,
      timeSet: variables.timeSet,
      time_set: variables.timeSet,  // 兼容 snake_case 格式的模板
      detailedBackground: variables.detailedBackground,
      goal: variables.goal,
      dialogProcedure: variables.dialogProcedure,
      endingSign: variables.endingSign,
      previousMentalState: variables.previousMentalState
    });
    
    return renderedPrompt;
  }

  /**
   * 解析 Facilitator AI 输出
   * 当 JSON 解析失败时，使用默认值而不是抛出错误
   */
  parseFacilitatorResponse(rawResponse: string): FacilitatorOutput {
    // 提取 JSON
    const jsonStr = this.extractJsonFromResponse(rawResponse);
    
    // 解析 JSON
    let parsed: FacilitatorRawOutput;
    try {
      parsed = JSON.parse(jsonStr);
    } catch (error) {
      // JSON 解析失败，使用默认值
      console.warn('[Facilitator] JSON 解析失败，使用默认值。原始响应:', rawResponse.substring(0, 200));
      
      // 尝试从响应中推断环节类型
      let inferredStageType: MAStageType = 'probing';
      if (rawResponse.includes('开场') || rawResponse.includes('opening')) {
        inferredStageType = 'opening';
      } else if (rawResponse.includes('异议') || rawResponse.includes('objection')) {
        inferredStageType = 'objection_handling';
      } else if (rawResponse.includes('传递') || rawResponse.includes('价值') || rawResponse.includes('value')) {
        inferredStageType = 'value_demonstration';
      } else if (rawResponse.includes('缔结') || rawResponse.includes('closing')) {
        inferredStageType = 'closing';
      } else if (rawResponse.includes('结束') || rawResponse.includes('ending')) {
        inferredStageType = 'ending';
      }
      
      return {
        stageInfo: {
          current_stage_id: `${inferredStageType}_1`,
          current_stage_type: inferredStageType,
          why_current_stage: '(Facilitator 未返回有效 JSON，使用默认推断)'
        },
        mentalStateUpdate: {}
      };
    }
    
    // 验证必要字段（允许缺失，使用默认值）
    if (!parsed.stage_info) {
      console.warn('[Facilitator] 输出缺少 stage_info 字段，使用默认值');
      parsed.stage_info = {
        current_stage_id: 'probing_1',
        current_stage_type: 'probing',
        why_current_stage: '(未提供)'
      };
    }
    if (!parsed.mental_state_update) {
      console.warn('[Facilitator] 输出缺少 mental_state_update 字段，使用空对象');
      parsed.mental_state_update = {};
    }
    
    // 转换为业务对象
    const output: FacilitatorOutput = {
      stageInfo: this.parseStageInfo(parsed.stage_info),
      mentalStateUpdate: this.parseMentalStateUpdate(parsed.mental_state_update)
    };
    
    return output;
  }

  /**
   * 从 AI 响应中提取 JSON
   * 支持 markdown 代码块和纯 JSON
   */
  extractJsonFromResponse(response: string): string {
    // 尝试提取 markdown 代码块中的 JSON
    const codeBlockMatch = response.match(/```(?:json)?\s*([\s\S]*?)```/);
    if (codeBlockMatch && codeBlockMatch[1]) {
      return codeBlockMatch[1].trim();
    }
    
    // 尝试提取大括号包裹的 JSON
    const jsonMatch = response.match(/\{[\s\S]*\}/);
    if (jsonMatch) {
      return jsonMatch[0];
    }
    
    // 如果都没找到，返回原始响应（可能就是纯 JSON）
    return response.trim();
  }

  /**
   * 解析环节信息
   */
  private parseStageInfo(raw: FacilitatorRawOutput['stage_info']): FacilitatorStageInfo {
    return {
      current_stage_id: raw.current_stage_id,
      current_stage_type: raw.current_stage_type as MAStageType,
      why_current_stage: raw.why_current_stage
    };
  }

  /**
   * 解析认知状态更新
   */
  private parseMentalStateUpdate(raw: FacilitatorRawOutput['mental_state_update']): FacilitatorMentalStateUpdate {
    const update: FacilitatorMentalStateUpdate = {};
    
    if (raw.trust) {
      update.trust = {
        score: raw.trust.score,
        progressSummary: raw.trust.progressSummary
      };
    }
    
    if (raw.concernPoints && raw.concernPoints.length > 0) {
      update.concernPoints = raw.concernPoints.map(cp => ({
        id: cp.id,
        concern: cp.concern,
        status: cp.status as 'dormant' | 'activated' | 'in-depth' | 'stalled' | 'concluded',
        progressSummary: cp.progressSummary
      }));
    }
    
    if (raw.keyObjections && raw.keyObjections.length > 0) {
      update.keyObjections = raw.keyObjections.map(ko => ({
        id: ko.id,
        objection: ko.objection,
        status: ko.status as 'unvoiced' | 'voiced' | 'mitigated' | 'resolved' | 'reinforced',
        progressSummary: ko.progressSummary
      }));
    }
    
    return update;
  }
}

export const maFacilitatorService = new MAFacilitatorService();

