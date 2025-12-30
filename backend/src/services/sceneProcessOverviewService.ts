/**
 * 场景流程概述服务
 * 负责生成、解析和保存场景的流程概述信息
 */

import { db } from '../models/database';

/**
 * 流程概述数据结构
 */
export interface ProcessOverviewData {
  dialog_procedure: string;      // 对话流程概述
  stage_details: StageDetail[];   // 环节信息数组
  ending_sign: string;            // 结束标志
}

/**
 * 环节详情结构（支持新旧两种字段名）
 */
export interface StageDetail {
  // 新格式（英文字段名）
  stage_name?: string;
  stage_code?: string;
  stage_summary?: string;
  // 旧格式（中文字段名，向后兼容）
  环节名称?: string;
  环节编码?: string;
  环节概括?: string;
}

/**
 * AI返回的完整JSON结构（支持新旧两种格式）
 */
interface AIProcessOverviewResponse {
  // 新格式（英文字段名）
  scenario_overview?: string;
  scene_inference?: string;
  dialogue_flow_summary?: string;
  stage_details?: StageDetail[];
  termination_indicator?: string;
  // 旧格式（中文字段名，向后兼容）
  流程概况?: string;
  场景推断?: string;
  对话流程概述?: string;
  环节信息?: StageDetail[];
  结束标志?: string;
}

class SceneProcessOverviewService {
  
  /**
   * 从Markdown格式的AI响应中提取JSON
   * @param markdown AI生成的Markdown文本
   * @returns 提取的JSON字符串，失败返回null
   */
  extractJsonFromMarkdown(markdown: string): string | null {
    try {
      // 匹配 ```json ... ``` 代码块
      const jsonMatch = markdown.match(/```json\s*([\s\S]*?)\s*```/i);
      
      if (jsonMatch && jsonMatch[1]) {
        const jsonContent = jsonMatch[1].trim();
        
        // 验证是否为有效JSON
        JSON.parse(jsonContent);
        
        return jsonContent;
      }

      // 如果没有```json```包裹，尝试直接查找JSON对象
      const objectMatch = markdown.match(/\{[\s\S]*\}/);
      if (objectMatch) {
        const jsonContent = objectMatch[0].trim();
        
        // 验证是否为有效JSON
        JSON.parse(jsonContent);
        
        return jsonContent;
      }

      console.warn('未找到有效的JSON代码块');
      return null;
      
    } catch (error) {
      console.error('提取JSON失败:', error);
      return null;
    }
  }

  /**
   * 解析并验证流程概述数据（支持新旧两种格式）
   * @param jsonString JSON字符串
   * @returns 解析后的数据，验证失败抛出错误
   */
  parseAndValidate(jsonString: string): ProcessOverviewData {
    try {
      const parsed: AIProcessOverviewResponse = JSON.parse(jsonString);
      
      // 优先使用新格式（英文字段名），fallback到旧格式（中文字段名）
      const dialogProcedure = parsed.dialogue_flow_summary || parsed.对话流程概述;
      const stageDetails = parsed.stage_details || parsed.环节信息;
      const endingSign = parsed.termination_indicator || parsed.结束标志;
      
      // 验证必需字段
      if (!dialogProcedure) {
        throw new Error('缺少必需字段: dialogue_flow_summary 或 对话流程概述');
      }
      
      if (!stageDetails || !Array.isArray(stageDetails)) {
        throw new Error('缺少必需字段: stage_details 或 环节信息（数组）');
      }
      
      if (!endingSign) {
        throw new Error('缺少必需字段: termination_indicator 或 结束标志');
      }
      
      // 验证并标准化环节信息数组的每个元素
      const normalizedStageDetails: StageDetail[] = [];
      for (let i = 0; i < stageDetails.length; i++) {
        const stage = stageDetails[i];
        
        if (!stage) {
          throw new Error(`环节信息[${i}]为空`);
        }
        
        // 优先使用新格式字段名，fallback到旧格式
        const stageName = stage.stage_name || stage.环节名称;
        const stageCode = stage.stage_code || stage.环节编码;
        const stageSummary = stage.stage_summary || stage.环节概括;
        
        if (!stageName || !stageCode || !stageSummary) {
          throw new Error(`环节信息[${i}]缺少必需字段 (stage_name/环节名称, stage_code/环节编码, stage_summary/环节概括)`);
        }
        
        // 统一转换为新格式存储
        normalizedStageDetails.push({
          stage_name: stageName,
          stage_code: stageCode,
          stage_summary: stageSummary
        });
      }
      
      // 返回标准化的数据结构
      return {
        dialog_procedure: dialogProcedure,
        stage_details: normalizedStageDetails,
        ending_sign: endingSign
      };
      
    } catch (error) {
      if (error instanceof Error) {
        throw new Error(`JSON解析或验证失败: ${error.message}`);
      }
      throw new Error('JSON解析失败');
    }
  }

  /**
   * 保存流程概述到场景
   * @param sceneId 场景ID
   * @param data 流程概述数据
   */
  async saveToScene(sceneId: string, data: ProcessOverviewData): Promise<void> {
    try {
      const now = new Date().toISOString();
      
      // stage_details存储为JSON字符串
      const stageDetailsJson = JSON.stringify(data.stage_details);
      
      await db.run(
        `UPDATE scenes 
         SET dialog_procedure = ?,
             stage_details = ?,
             ending_sign = ?,
             process_overview_generated = 1,
             process_overview_generated_at = ?,
             updated_at = ?
         WHERE id = ?`,
        [
          data.dialog_procedure,
          stageDetailsJson,
          data.ending_sign,
          now,
          now,
          sceneId
        ]
      );
      
      console.log(`✅ 场景 ${sceneId} 的流程概述已保存`);
      
    } catch (error) {
      console.error('保存流程概述失败:', error);
      throw new Error('保存到数据库失败');
    }
  }

  /**
   * 获取场景的流程概述数据
   * @param sceneId 场景ID
   * @returns 流程概述数据，未生成返回null
   */
  async getFromScene(sceneId: string): Promise<ProcessOverviewData | null> {
    try {
      const row = await db.get<{
        dialog_procedure: string | null;
        stage_details: string | null;
        ending_sign: string | null;
        process_overview_generated: number;
      }>(
        `SELECT dialog_procedure, stage_details, ending_sign, process_overview_generated
         FROM scenes
         WHERE id = ?`,
        [sceneId]
      );
      
      if (!row || !row.process_overview_generated) {
        return null;
      }
      
      if (!row.dialog_procedure || !row.stage_details || !row.ending_sign) {
        console.warn(`场景 ${sceneId} 标记为已生成但数据不完整`);
        return null;
      }
      
      return {
        dialog_procedure: row.dialog_procedure,
        stage_details: JSON.parse(row.stage_details),
        ending_sign: row.ending_sign
      };
      
    } catch (error) {
      console.error('获取流程概述失败:', error);
      return null;
    }
  }

  /**
   * 检查场景是否已生成流程概述
   * @param sceneId 场景ID
   * @returns 是否已生成
   */
  async isGenerated(sceneId: string): Promise<boolean> {
    try {
      const row = await db.get<{ process_overview_generated: number }>(
        'SELECT process_overview_generated FROM scenes WHERE id = ?',
        [sceneId]
      );
      
      return row ? row.process_overview_generated === 1 : false;
      
    } catch (error) {
      console.error('检查生成状态失败:', error);
      return false;
    }
  }
}

export const sceneProcessOverviewService = new SceneProcessOverviewService();

