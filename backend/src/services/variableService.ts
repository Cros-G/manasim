// import { v4 as uuidv4 } from 'uuid'; // 暂时不需要
import { db } from '../models/database';
import { NotFoundError } from '../middleware/errorHandler';
import { sceneFormatterService } from './sceneFormatterService';
import { sceneService } from './sceneService';

export interface VariableConfig {
  id: string;
  name: string;
  default_value: string;
  description: string;
  category: 'role' | 'scene' | 'system' | 'evaluation';
  is_system: boolean;
  created_at: Date;
  updated_at: Date;
}

interface VariableConfigRow {
  id: string;
  name: string;
  default_value: string | null;
  description: string | null;
  category: string;
  is_system: number;
  created_at: string;
  updated_at: string;
}

class VariableService {
  async getAllVariables(): Promise<VariableConfig[]> {
    const rows = await db.all<VariableConfigRow>(
      'SELECT * FROM variables ORDER BY category, name'
    );
    
    return rows.map(this.mapRowToVariable);
  }

  async getVariableById(id: string): Promise<VariableConfig> {
    const row = await db.get<VariableConfigRow>(
      'SELECT * FROM variables WHERE id = ?',
      [id]
    );
    
    if (!row) {
      throw new NotFoundError('变量配置不存在', { variableId: id });
    }
    
    return this.mapRowToVariable(row);
  }

  async updateVariable(id: string, data: Partial<{ default_value: string; description: string }>): Promise<VariableConfig> {
    await this.getVariableById(id); // 验证变量存在
    const now = new Date().toISOString();
    
    const updates: string[] = [];
    const values: any[] = [];
    
    if (data.default_value !== undefined) {
      updates.push('default_value = ?');
      values.push(data.default_value);
    }
    
    if (data.description !== undefined) {
      updates.push('description = ?');
      values.push(data.description);
    }
    
    if (updates.length === 0) {
      return this.getVariableById(id);
    }
    
    updates.push('updated_at = ?');
    values.push(now);
    values.push(id);
    
    await db.run(
      `UPDATE variables SET ${updates.join(', ')} WHERE id = ?`,
      values
    );
    
    return this.getVariableById(id);
  }

  async getSampleVariables(): Promise<Record<string, string>> {
    const variables = await this.getAllVariables();
    const result: Record<string, string> = {};
    
    for (const variable of variables) {
      result[variable.name] = variable.default_value;
    }
    
    return result;
  }

  async getVariablesByCategory(category: 'role' | 'scene' | 'system' | 'evaluation'): Promise<VariableConfig[]> {
    const rows = await db.all<VariableConfigRow>(
      'SELECT * FROM variables WHERE category = ? ORDER BY name',
      [category]
    );
    
    return rows.map(this.mapRowToVariable);
  }

  /**
   * 根据变量名获取变量配置
   */
  async getVariableByName(variableName: string): Promise<VariableConfig> {
    const row = await db.get<VariableConfigRow>(
      'SELECT * FROM variables WHERE name = ?',
      [variableName]
    );
    
    if (!row) {
      throw new NotFoundError(`变量 ${variableName} 不存在`);
    }
    
    return this.mapRowToVariable(row);
  }

  /**
   * 生成场景内容变量
   */
  async generateSceneContentVariable(sceneId: string): Promise<string> {
    try {
      const scene = await sceneService.getSceneById(sceneId);
      return sceneFormatterService.formatSceneToYAML(scene);
    } catch (error) {
      console.error('生成场景内容变量失败:', error);
      return '场景信息加载失败';
    }
  }

  /**
   * 获取模板心理状态变量
   */
  async getTemplatePsychologicalState(_templateId: string): Promise<string> {
    // 这里应该根据templateId获取对应的心理状态
    // 暂时返回空对象
    return '{}';
  }

  /**
   * 生成关键信息及语义点变量（用于评估）
   * 格式化为易于阅读的文本格式
   */
  async generateKeyMessagesWithSemanticPoints(sceneId: string): Promise<string> {
    try {
      const scene = await sceneService.getSceneById(sceneId);
      
      if (!scene.keyMessages || scene.keyMessages.length === 0) {
        return '无关键信息';
      }
      
      let result = '## 关键信息及语义点\n\n';
      
      // 处理新格式（KeyMessage数组）或旧格式（string[]）
      const messages = scene.keyMessages;
      const firstItem = messages[0];
      
      if (typeof firstItem === 'object' && 'id' in firstItem) {
        // 新格式：KeyMessage[]
        (messages as any[]).forEach((msg, index) => {
          result += `### ${index + 1}. ${msg.id}\n`;
          result += `**内容：** ${msg.content}\n\n`;
          
          if (msg.semanticPoints && msg.semanticPoints.length > 0) {
            result += `**语义点：**\n`;
            msg.semanticPoints.forEach((point: string) => {
              result += `- ${point}\n`;
            });
          } else {
            result += `**语义点：** 无\n`;
          }
          result += `\n`;
        });
      } else {
        // 旧格式：string[]
        (messages as string[]).forEach((msg, index) => {
          result += `### ${index + 1}. 关键信息${index + 1}\n`;
          result += `**内容：** ${msg}\n`;
          result += `**语义点：** 无（旧格式数据）\n\n`;
        });
      }
      
      return result.trim();
    } catch (error) {
      console.error('生成关键信息及语义点变量失败:', error);
      return '关键信息加载失败';
    }
  }

  /**
   * 生成指定ID的关键信息及语义点变量（用于评估）
   * @param sceneId 场景ID
   * @param messageIds 要包含的关键信息ID数组
   */
  async generateKeyMessagesWithSemanticPointsByIds(sceneId: string, messageIds: string[]): Promise<string> {
    try {
      const scene = await sceneService.getSceneById(sceneId);
      
      if (!scene.keyMessages || scene.keyMessages.length === 0) {
        return '无关键信息';
      }
      
      let result = '## 关键信息及语义点\n\n';
      
      // 处理新格式（KeyMessage数组）
      const messages = scene.keyMessages;
      const firstItem = messages[0];
      
      if (typeof firstItem === 'object' && 'id' in firstItem) {
        // 新格式：KeyMessage[] - 筛选指定ID
        const filteredMessages = (messages as any[]).filter(msg => messageIds.includes(msg.id));
        
        if (filteredMessages.length === 0) {
          return '指定的关键信息未找到';
        }
        
        filteredMessages.forEach((msg, index) => {
          result += `### ${index + 1}. ${msg.id}\n`;
          result += `**内容：** ${msg.content}\n\n`;
          
          if (msg.semanticPoints && msg.semanticPoints.length > 0) {
            result += `**语义点：**\n`;
            msg.semanticPoints.forEach((point: string) => {
              result += `- ${point}\n`;
            });
          } else {
            result += `**语义点：** 无\n`;
          }
          result += `\n`;
        });
      } else {
        // 旧格式不支持按ID筛选，返回所有
        return await this.generateKeyMessagesWithSemanticPoints(sceneId);
      }
      
      return result.trim();
    } catch (error) {
      console.error('生成指定ID的关键信息失败:', error);
      return '关键信息加载失败';
    }
  }

  /**
   * 生成异议处理信息及语义点变量（用于评估）
   * 格式化为易于阅读的文本格式
   */
  async generateObjectionsWithSemanticPoints(sceneId: string): Promise<string> {
    try {
      const scene = await sceneService.getSceneById(sceneId);
      
      if (!scene.objectionQA || scene.objectionQA.length === 0) {
        return '无异议信息';
      }
      
      let result = '## 异议处理信息及语义点\n\n';
      
      // 处理新格式（ObjectionQA数组）或旧格式（ObjectionQAPair[]）
      const objections = scene.objectionQA;
      const firstItem = objections[0];
      
      if (typeof firstItem === 'object' && 'id' in firstItem) {
        // 新格式：ObjectionQA[]
        (objections as any[]).forEach((qa, index) => {
          result += `### ${index + 1}. ${qa.id}\n`;
          result += `**异议问题：** ${qa.question}\n\n`;
          result += `**建议回答：** ${qa.answer}\n\n`;
          
          if (qa.answerSemanticPoints && qa.answerSemanticPoints.length > 0) {
            result += `**答案语义点：**\n`;
            qa.answerSemanticPoints.forEach((point: string) => {
              result += `- ${point}\n`;
            });
          } else {
            result += `**答案语义点：** 无\n`;
          }
          result += `\n`;
        });
      } else {
        // 旧格式：ObjectionQAPair[]
        (objections as any[]).forEach((qa, index) => {
          result += `### ${index + 1}. 异议${index + 1}\n`;
          result += `**异议问题：** ${qa.question}\n\n`;
          result += `**建议回答：** ${qa.answer}\n`;
          result += `**答案语义点：** 无（旧格式数据）\n\n`;
        });
      }
      
      return result.trim();
    } catch (error) {
      console.error('生成异议处理信息及语义点变量失败:', error);
      return '异议信息加载失败';
    }
  }

  /**
   * 生成指定ID的异议处理信息及语义点变量（用于评估）
   * @param sceneId 场景ID
   * @param objectionIds 要包含的异议ID数组
   */
  async generateObjectionsWithSemanticPointsByIds(sceneId: string, objectionIds: string[]): Promise<string> {
    try {
      const scene = await sceneService.getSceneById(sceneId);
      
      if (!scene.objectionQA || scene.objectionQA.length === 0) {
        return '无异议信息';
      }
      
      let result = '## 异议处理信息及语义点\n\n';
      
      // 处理新格式（ObjectionQA数组）
      const objections = scene.objectionQA;
      const firstItem = objections[0];
      
      if (typeof firstItem === 'object' && 'id' in firstItem) {
        // 新格式：ObjectionQA[] - 筛选指定ID
        const filteredObjections = (objections as any[]).filter(qa => objectionIds.includes(qa.id));
        
        if (filteredObjections.length === 0) {
          return '指定的异议未找到';
        }
        
        filteredObjections.forEach((qa, index) => {
          result += `### ${index + 1}. ${qa.id}\n`;
          result += `**异议问题：** ${qa.question}\n\n`;
          result += `**建议回答：** ${qa.answer}\n\n`;
          
          if (qa.answerSemanticPoints && qa.answerSemanticPoints.length > 0) {
            result += `**答案语义点：**\n`;
            qa.answerSemanticPoints.forEach((point: string) => {
              result += `- ${point}\n`;
            });
          } else {
            result += `**答案语义点：** 无\n`;
          }
          result += `\n`;
        });
      } else {
        // 旧格式不支持按ID筛选，返回所有
        return await this.generateObjectionsWithSemanticPoints(sceneId);
      }
      
      return result.trim();
    } catch (error) {
      console.error('生成指定ID的异议处理信息失败:', error);
      return '异议信息加载失败';
    }
  }

  /**
   * 生成评估标准的YAML格式（用于流程概述生成）
   * @param standardId 评估标准ID
   */
  async generateEvaluationStandardYaml(standardId: string): Promise<string> {
    try {
      const { evaluationStandardService } = require('./evaluationStandardService');
      const standard = await evaluationStandardService.getStandardWithSections(standardId);
      
      if (!standard) {
        return '评估标准不存在';
      }

      // 构建YAML格式
      let yaml = `标准名称: ${standard.name}\n`;
      if (standard.description) {
        yaml += `标准描述: ${standard.description}\n`;
      }
      yaml += `\n环节列表:\n`;

      // 处理每个环节
      const sections = standard.sections || [];
      for (const section of sections) {
        yaml += `  - ${section.section_name}:\n`;
        yaml += `      类型: ${section.section_type}\n`;
        yaml += `      权重: ${(section.section_weight * 100).toFixed(0)}%\n`;
        
        // 处理评分要点
        const points = section.scoring_points || [];
        if (points.length > 0) {
          yaml += `      评分要点:\n`;
          for (const point of points) {
            yaml += `        - ${point.point_name}:\n`;
            yaml += `            权重: ${(point.point_weight * 100).toFixed(0)}%\n`;
            if (point.point_description) {
              // 处理多行描述，每行缩进
              const descLines = point.point_description.split('\n');
              yaml += `            描述: |\n`;
              for (const line of descLines) {
                yaml += `              ${line}\n`;
              }
            }
          }
        }
      }

      return yaml;
    } catch (error) {
      console.error('生成评估标准YAML失败:', error);
      return '评估标准YAML生成失败';
    }
  }

  /**
   * 获取场景的流程概述变量（用于注入系统提示词）
   * @param sceneId 场景ID
   * @returns 对话流程概述文本
   */
  async getSceneDialogProcedure(sceneId: string): Promise<string> {
    try {
      const { sceneProcessOverviewService } = require('./sceneProcessOverviewService');
      const data = await sceneProcessOverviewService.getFromScene(sceneId);
      
      if (!data || !data.dialog_procedure) {
        return '流程概述未生成';
      }
      
      return data.dialog_procedure;
    } catch (error) {
      console.error('获取对话流程概述失败:', error);
      return '流程概述加载失败';
    }
  }

  /**
   * 格式化环节信息为易读文本（用于注入系统提示词）
   * 支持新旧两种字段名格式
   * @param sceneId 场景ID
   * @returns 格式化后的环节信息文本
   */
  async getSceneStageDetails(sceneId: string): Promise<string> {
    try {
      const { sceneProcessOverviewService } = require('./sceneProcessOverviewService');
      const data = await sceneProcessOverviewService.getFromScene(sceneId);
      
      if (!data || !data.stage_details || data.stage_details.length === 0) {
        return '环节信息未生成';
      }
      
      // 格式化为易读的文本
      let result = '## 对话环节信息\n\n';
      data.stage_details.forEach((stage: any, index: number) => {
        // 优先使用新格式（英文字段名），fallback到旧格式（中文字段名）
        const stageName = stage.stage_name || stage.环节名称;
        const stageCode = stage.stage_code || stage.环节编码;
        const stageSummary = stage.stage_summary || stage.环节概括;
        
        result += `### 环节${index + 1}：${stageName}\n`;
        result += `- **编码**：${stageCode}\n`;
        result += `- **概括**：${stageSummary}\n\n`;
      });
      
      return result.trim();
    } catch (error) {
      console.error('获取环节信息失败:', error);
      return '环节信息加载失败';
    }
  }

  /**
   * 获取场景的结束标志（用于注入系统提示词）
   * @param sceneId 场景ID
   * @returns 结束标志文本
   */
  async getSceneEndingSign(sceneId: string): Promise<string> {
    try {
      const { sceneProcessOverviewService } = require('./sceneProcessOverviewService');
      const data = await sceneProcessOverviewService.getFromScene(sceneId);
      
      if (!data || !data.ending_sign) {
        return '结束标志未生成';
      }
      
      return data.ending_sign;
    } catch (error) {
      console.error('获取结束标志失败:', error);
      return '结束标志加载失败';
    }
  }

  private mapRowToVariable(row: VariableConfigRow): VariableConfig {
    return {
      id: row.id,
      name: row.name,
      default_value: row.default_value || '',
      description: row.description || '',
      category: row.category as 'role' | 'scene' | 'system' | 'evaluation',
      is_system: Boolean(row.is_system),
      created_at: new Date(row.created_at),
      updated_at: new Date(row.updated_at)
    };
  }
}

export const variableService = new VariableService();
