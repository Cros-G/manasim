import { v4 as uuidv4 } from 'uuid';
import { db } from '../models/database';
import { 
  Scene, 
  SceneCreateRequest, 
  SceneUpdateRequest,
  SceneRow,
  ScriptInfo,
  KeyMessage,
  ObjectionQA,
  ObjectionQAPair,
  EvaluationStandardConfig
} from '../types';
import { NotFoundError, ValidationError } from '../middleware/errorHandler';
import { scriptGenerationService } from './scriptGenerationService';
import { sceneEvaluationStandardService } from './sceneEvaluationStandardService';

class SceneService {
  /**
   * 获取所有场景
   */
  async getAllScenes(): Promise<Scene[]> {
    const sceneRows = await db.all<SceneRow>('SELECT * FROM scenes ORDER BY created_at DESC');
    
    const scenes: Scene[] = [];
    for (const sceneRow of sceneRows) {
      const scene = await this.buildSceneFromRow(sceneRow);
      scenes.push(scene);
    }
    
    return scenes;
  }

  /**
   * 根据ID获取场景
   */
  async getSceneById(id: string): Promise<Scene> {
    const sceneRow = await db.get<SceneRow>('SELECT * FROM scenes WHERE id = ?', [id]);
    if (!sceneRow) {
      throw new NotFoundError('场景不存在');
    }
    
    return this.buildSceneFromRow(sceneRow);
  }

  /**
   * 创建场景
   */
  async createScene(request: SceneCreateRequest): Promise<Scene> {
    this.validateSceneRequest(request);
    
    const id = uuidv4();
    const now = new Date().toISOString();
    
    let sceneSpecificStandardId: string | null = null;
    
    // 1. 创建场景专属标准
    // 优先使用evaluationStandard（用户在Modal中编辑后的完整配置）
    // 其次使用evaluationStandardTemplateId（简单从模板复制）
    if (request.evaluationStandard) {
      // 用户提供了完整的评估标准配置（在Modal中编辑后的）
      console.log(`📝 场景 ${id} 提供了完整的评估标准配置`);
      try {
        sceneSpecificStandardId = await sceneEvaluationStandardService.createSceneSpecificStandardFromConfig(
          id,
          request.name,
          request.evaluationStandard
        );
        console.log(`✅ 为场景 ${id} 创建了专属评估标准: ${sceneSpecificStandardId}`);
      } catch (error) {
        console.error('创建场景专属评估标准失败:', error);
        throw new ValidationError(`创建评估标准失败: ${error}`);
      }
    } else if (request.evaluationStandardTemplateId) {
      // 向后兼容：使用模板ID（简单从模板复制）
      console.log(`📋 场景 ${id} 使用模板ID: ${request.evaluationStandardTemplateId}`);
      try {
        sceneSpecificStandardId = await sceneEvaluationStandardService.createSceneSpecificStandard(
          id,
          request.name,
          request.evaluationStandardTemplateId
        );
        console.log(`✅ 为场景 ${id} 创建了专属评估标准: ${sceneSpecificStandardId}`);
      } catch (error) {
        console.error('创建场景专属评估标准失败:', error);
        throw new ValidationError(`创建评估标准失败: ${error}`);
      }
    }
    
    // 2. 开始事务，创建场景主记录
    await db.run('BEGIN TRANSACTION');
    
    try {
      // 先创建场景主记录（状态为generating）
      await db.run(
        `INSERT INTO scenes (
          id, name, description, variant, role_info, role_name, key_messages, objection_qa, visit_goal, time,
          evaluation_standard_id, evaluation_standard_is_scene_specific, 
          script_status, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          id, 
          request.name, 
          request.description, 
          request.variant || 'classic',  // 场景版本，默认为经典版
          request.roleInfo || null,
          request.roleName || null,      // 角色名称（用于提示词中的 {{roleName}} 变量）
          request.keyMessages ? JSON.stringify(request.keyMessages) : null,
          request.objectionQA ? JSON.stringify(request.objectionQA) : null,
          request.visitGoal || null,
          request.time || null,
          sceneSpecificStandardId, // 新增：评估标准外键
          sceneSpecificStandardId ? 1 : 0, // 新增：标记是否为场景专属
          'generating', // 设置为生成中状态
          now, 
          now
        ]
      );
      
      await db.run('COMMIT');
    } catch (error) {
      await db.run('ROLLBACK');
      // 如果创建场景失败，回滚删除已创建的场景专属标准
      if (sceneSpecificStandardId) {
        try {
          await sceneEvaluationStandardService.deleteSceneStandard(sceneSpecificStandardId);
        } catch (cleanupError) {
          console.error('清理场景专属标准失败:', cleanupError);
        }
      }
      throw error;
    }
      
    // 3. 生成剧本信息（在事务外进行，避免长时间锁定）
    try {
      const scriptResult = await this.generateScriptForScene(id, request);
      
      if (!scriptResult.success) {
        // 剧本生成失败，删除场景并抛出错误
        await db.run('DELETE FROM scenes WHERE id = ?', [id]);
        // 同时删除场景专属标准
        if (sceneSpecificStandardId) {
          await sceneEvaluationStandardService.deleteSceneStandard(sceneSpecificStandardId);
        }
        throw new ValidationError(`剧本生成失败: ${scriptResult.error}`);
      }
      
      // 4. 更新场景状态和剧本信息
      await db.run(
        'UPDATE scenes SET script_info = ?, script_status = ?, script_generated_at = ? WHERE id = ?',
        [
          JSON.stringify(scriptResult.scriptInfo),
          'completed',
          new Date().toISOString(),
          id
        ]
      );
      
      return this.getSceneById(id);
    } catch (error) {
      // 剧本生成或更新失败，删除场景和场景专属标准
      await db.run('DELETE FROM scenes WHERE id = ?', [id]);
      if (sceneSpecificStandardId) {
        await sceneEvaluationStandardService.deleteSceneStandard(sceneSpecificStandardId);
      }
      throw error;
    }
  }

  /**
   * 更新场景
   */
  async updateScene(id: string, request: SceneUpdateRequest): Promise<Scene> {
    console.log(`\n💾 [更新场景] sceneId: ${id}`);
    console.log(`📋 [更新场景] request.evaluationStandard:`, request.evaluationStandard ? '存在' : '不存在');
    if (request.evaluationStandard) {
      console.log(`   - standard_id: ${request.evaluationStandard.standard_id}`);
      console.log(`   - standard_name: ${request.evaluationStandard.standard_name}`);
      console.log(`   - sections数量: ${request.evaluationStandard.sections?.length || 0}`);
    }
    
    const existingScene = await this.getSceneById(id);
    this.validateSceneRequest(request);
    
    const now = new Date().toISOString();
    let newSceneSpecificStandardId: string | null = null;
    
    // 1. 处理评估标准的更新
    // 优先使用evaluationStandard（用户在Modal中编辑后的完整配置）
    // 其次使用evaluationStandardTemplateId（简单从模板复制）
    if (request.evaluationStandard) {
      // 用户提供了完整的评估标准配置（在Modal中编辑后的）
      console.log(`📝 场景 ${id} 提供了完整的评估标准配置`);
      
      try {
        // 1.1 检查场景是否已有专属标准
        const hasOldStandard = await sceneEvaluationStandardService.hasSceneStandard(id);
        
        if (hasOldStandard) {
          // 如果已有专属标准，更新它
          const oldStandard = await sceneEvaluationStandardService.getSceneStandardWithSections(id);
          if (oldStandard) {
            console.log(`🔄 更新场景 ${id} 的现有专属评估标准: ${oldStandard.id}`);
            // TODO: 实现updateSceneStandardFromConfig方法
            // 暂时先删除旧的，创建新的
            await sceneEvaluationStandardService.deleteSceneStandard(oldStandard.id);
          }
        }
        
        // 1.2 创建新的场景专属标准（基于用户编辑的配置）
        newSceneSpecificStandardId = await sceneEvaluationStandardService.createSceneSpecificStandardFromConfig(
          id,
          request.name,
          request.evaluationStandard
        );
        console.log(`✅ 为场景 ${id} 创建了新的专属评估标准: ${newSceneSpecificStandardId}`);
      } catch (error) {
        console.error('创建/更新场景专属评估标准失败:', error);
        throw new ValidationError(`创建评估标准失败: ${error}`);
      }
    } else if (request.evaluationStandardTemplateId) {
      // 向后兼容：使用模板ID（简单从模板复制）
      console.log(`📋 场景 ${id} 使用模板ID: ${request.evaluationStandardTemplateId}`);
      
      // 1.1 删除旧的场景专属标准（如果存在）
      const hasOldStandard = await sceneEvaluationStandardService.hasSceneStandard(id);
      if (hasOldStandard) {
        const oldStandard = await sceneEvaluationStandardService.getSceneStandardWithSections(id);
        if (oldStandard) {
          await sceneEvaluationStandardService.deleteSceneStandard(oldStandard.id);
          console.log(`✅ 已删除场景 ${id} 的旧专属评估标准: ${oldStandard.id}`);
        }
      }
      
      // 1.2 创建新的场景专属标准（从模板复制）
      try {
        newSceneSpecificStandardId = await sceneEvaluationStandardService.createSceneSpecificStandard(
          id,
          request.name,
          request.evaluationStandardTemplateId
        );
        console.log(`✅ 为场景 ${id} 创建了新的专属评估标准: ${newSceneSpecificStandardId}`);
      } catch (error) {
        console.error('创建新的场景专属评估标准失败:', error);
        throw new ValidationError(`创建评估标准失败: ${error}`);
      }
    }
    
    // 2. 开始事务，更新场景主记录
    await db.run('BEGIN TRANSACTION');
    
    try {
      // 更新场景主记录
      if (newSceneSpecificStandardId) {
        // 如果有新的评估标准ID，更新外键字段
        await db.run(
          `UPDATE scenes SET 
            name = ?, description = ?, variant = ?, role_info = ?, role_name = ?, key_messages = ?, objection_qa = ?, visit_goal = ?, time = ?,
            evaluation_standard_id = ?, evaluation_standard_is_scene_specific = ?, 
            script_status = ?, updated_at = ? 
          WHERE id = ?`,
          [
            request.name, 
            request.description, 
            request.variant || 'classic',
            request.roleInfo || null,
            request.roleName || null,    // 角色名称（用于提示词中的 {{roleName}} 变量）
            request.keyMessages ? JSON.stringify(request.keyMessages) : null,
            request.objectionQA ? JSON.stringify(request.objectionQA) : null,
            request.visitGoal || null,
            request.time || null,
            newSceneSpecificStandardId,
            1, // 标记为场景专属
            'generating', // 设置为生成中状态
            now, 
            id
          ]
        );
      } else {
        // 如果没有新的评估标准ID，不更新evaluation_standard_id字段
        await db.run(
          `UPDATE scenes SET 
            name = ?, description = ?, variant = ?, role_info = ?, role_name = ?, key_messages = ?, objection_qa = ?, visit_goal = ?, time = ?,
            script_status = ?, updated_at = ? 
          WHERE id = ?`,
          [
            request.name, 
            request.description, 
            request.variant || 'classic',
            request.roleInfo || null,
            request.roleName || null,    // 角色名称（用于提示词中的 {{roleName}} 变量）
            request.keyMessages ? JSON.stringify(request.keyMessages) : null,
            request.objectionQA ? JSON.stringify(request.objectionQA) : null,
            request.visitGoal || null,
            request.time || null,
            'generating', // 设置为生成中状态
            now, 
            id
          ]
        );
      }
      
      await db.run('COMMIT');
      
      // 2. 检查是否需要重新生成剧本（关键字段是否变化）
      const needsRegeneration = this.checkIfScriptRegenerationNeeded(existingScene, request);
      
      if (needsRegeneration) {
        // 重新生成剧本信息
        const scriptResult = await this.generateScriptForScene(id, request);
        
        if (!scriptResult.success) {
          // 剧本生成失败，更新状态为失败但不阻止场景更新
          await db.run(
            'UPDATE scenes SET script_status = ? WHERE id = ?',
            ['failed', id]
          );
          console.error(`场景 ${id} 剧本重新生成失败:`, scriptResult.error);
        } else {
          // 更新剧本信息
          await db.run(
            'UPDATE scenes SET script_info = ?, script_status = ?, script_generated_at = ? WHERE id = ?',
            [
              JSON.stringify(scriptResult.scriptInfo),
              'completed',
              new Date().toISOString(),
              id
            ]
          );
        }
      } else {
        // 不需要重新生成，恢复原状态
        await db.run(
          'UPDATE scenes SET script_status = ? WHERE id = ?',
          [existingScene.scriptStatus || 'pending', id]
        );
      }
      
      return this.getSceneById(id);
    } catch (error) {
      await db.run('ROLLBACK');
      throw error;
    }
  }

  /**
   * 删除场景
   */
  async deleteScene(id: string): Promise<void> {
    const scene = await this.getSceneById(id);
    
    // 开始事务
    await db.run('BEGIN TRANSACTION');
    
    try {
      // 1. 删除场景专属的评估标准（如果存在）
      const hasSceneStandard = await sceneEvaluationStandardService.hasSceneStandard(id);
      if (hasSceneStandard) {
        // 获取场景专属标准ID
        const sceneStandard = await sceneEvaluationStandardService.getSceneStandardWithSections(id);
        if (sceneStandard) {
          await sceneEvaluationStandardService.deleteSceneStandard(sceneStandard.id);
          console.log(`✅ 已删除场景 ${id} 的专属评估标准: ${sceneStandard.id}`);
        }
      }
      
      // 2. 清理子数据
      await this.clearSceneData(id, scene.mode);
      
      // 3. 删除主记录
      await db.run('DELETE FROM scenes WHERE id = ?', [id]);
      
      await db.run('COMMIT');
    } catch (error) {
      await db.run('ROLLBACK');
      throw error;
    }
  }

  /**
   * 从数据库行构建场景对象
   */
  private async buildSceneFromRow(sceneRow: SceneRow): Promise<Scene> {
    const scene: Scene = {
      id: sceneRow.id,
      name: sceneRow.name,
      description: sceneRow.description,
      mode: 'freeform', // 简化模式，固定为freeform
      variant: (sceneRow.variant as 'classic' | 'h') || 'classic', // 场景版本，默认经典版
      created_at: new Date(sceneRow.created_at),
      updated_at: new Date(sceneRow.updated_at),
      // 新的简化字段
      ...(sceneRow.role_info && { roleInfo: sceneRow.role_info }),
      ...(sceneRow.role_name && { roleName: sceneRow.role_name }),
      ...(sceneRow.key_messages && { keyMessages: JSON.parse(sceneRow.key_messages) }),
      ...(sceneRow.objection_qa && { objectionQA: JSON.parse(sceneRow.objection_qa) }),
      ...(sceneRow.visit_goal && { visitGoal: sceneRow.visit_goal }),
      ...(sceneRow.time && { time: sceneRow.time }),
      // 剧本相关字段
      ...(sceneRow.script_status && { scriptStatus: sceneRow.script_status }),
      ...(sceneRow.script_generated_at && { scriptGeneratedAt: new Date(sceneRow.script_generated_at) }),
      ...(sceneRow.script_info && { 
        scriptInfo: this.parseScriptInfo(sceneRow.script_info) 
      }),
      // 流程概述相关字段
      ...(sceneRow.dialog_procedure && { dialog_procedure: sceneRow.dialog_procedure }),
      ...(sceneRow.stage_details && { stage_details: JSON.parse(sceneRow.stage_details) }),
      ...(sceneRow.ending_sign && { ending_sign: sceneRow.ending_sign }),
      ...(sceneRow.process_overview_generated !== undefined && { 
        process_overview_generated: Boolean(sceneRow.process_overview_generated) 
      }),
      ...(sceneRow.process_overview_generated_at && { 
        process_overview_generated_at: new Date(sceneRow.process_overview_generated_at) 
      })
    };
    
    // 加载评估标准（优先使用外键，回退到旧的JSON字段）
    if (sceneRow.evaluation_standard_id) {
      // 新架构：通过外键加载完整的评估标准
      try {
        const fullStandard = await sceneEvaluationStandardService.getSceneStandardWithSections(sceneRow.id);
        if (fullStandard) {
          // 将完整标准转换为EvaluationStandardConfig格式（保持向后兼容）
          scene.evaluationStandard = {
            standard_id: fullStandard.id,
            standard_name: fullStandard.name,
            sections: fullStandard.sections.map(section => {
              const sectionConfig: any = {
                section_id: section.id,
                section_name: section.section_name,
                section_type: section.section_type,
                section_weight: section.section_weight,
                order_index: section.order_index,
                scoring_points: section.scoring_points.map(point => ({
                  point_id: point.id,
                  point_name: point.point_name,
                  point_description: point.point_description || '',
                  point_weight: point.point_weight,
                  order_index: point.order_index
                }))
              };
              
              // 只在值存在时才添加可选字段
              if (section.referenced_messages) {
                sectionConfig.referenced_messages = section.referenced_messages;
              }
              if (section.evaluation_mode) {
                sectionConfig.evaluation_mode = section.evaluation_mode;
              }
              if (section.referenced_objections) {
                sectionConfig.referenced_objections = section.referenced_objections;
              }
              
              return sectionConfig;
            })
          };
        }
      } catch (error) {
        console.error('加载场景评估标准失败:', error);
        // 加载失败，尝试使用旧的JSON字段作为回退
      }
    }
    
    // 回退：使用旧的JSON字段（向后兼容）
    if (!scene.evaluationStandard && sceneRow.evaluation_standard) {
      scene.evaluationStandard = JSON.parse(sceneRow.evaluation_standard) as EvaluationStandardConfig;
    }
    
    return scene;
  }

  /**
   * 解析剧本信息JSON
   */
  private parseScriptInfo(scriptInfoJson: string): ScriptInfo | undefined {
    try {
      return JSON.parse(scriptInfoJson) as ScriptInfo;
    } catch (error) {
      console.error('解析剧本信息失败:', error);
      return undefined;
    }
  }

  /**
   * 提取关键信息的内容（兼容新旧格式）
   * 评估系统终极改造：语义点仅用于评估，不用于剧本生成
   */
  private extractKeyMessageContents(keyMessages: string[] | KeyMessage[]): string[] {
    if (!keyMessages || keyMessages.length === 0) {
      return [];
    }
    
    // 判断是旧格式（字符串数组）还是新格式（KeyMessage数组）
    if (typeof keyMessages[0] === 'string') {
      return keyMessages as string[];
    } else {
      return (keyMessages as KeyMessage[]).map(msg => msg.content);
    }
  }

  /**
   * 提取异议Q&A的内容（兼容新旧格式）
   * 评估系统终极改造：语义点仅用于评估，不用于剧本生成
   */
  private extractObjectionQAContents(objectionQA: any[]): Array<{ question: string; answer: string; answerSemanticPoints?: string[] }> {
    if (!objectionQA || objectionQA.length === 0) {
      return [];
    }

    // 判断是旧格式（ObjectionQAPair）还是新格式（ObjectionQA）
    const firstItem = objectionQA[0];
    if ('id' in firstItem && 'answerSemanticPoints' in firstItem) {
      // 新格式：ObjectionQA[]，保留语义点供剧本生成使用
      return (objectionQA as ObjectionQA[]).map(qa => ({
        question: qa.question,
        answer: qa.answer,
        answerSemanticPoints: qa.answerSemanticPoints
      }));
    } else {
      // 旧格式：ObjectionQAPair[]，无语义点
      return objectionQA as ObjectionQAPair[];
    }
  }








  /**
   * 清理场景数据
   */
  private async clearSceneData(sceneId: string, mode: string) {
    switch (mode) {
      case 'phases':
        // 删除环节相关的所有数据
        await db.run('DELETE FROM scene_key_speeches WHERE phase_id IN (SELECT id FROM scene_phases WHERE scene_id = ?)', [sceneId]);
        await db.run('DELETE FROM scene_key_behaviors WHERE phase_id IN (SELECT id FROM scene_phases WHERE scene_id = ?)', [sceneId]);
        await db.run('DELETE FROM scene_key_qas WHERE phase_id IN (SELECT id FROM scene_phases WHERE scene_id = ?)', [sceneId]);
        await db.run('DELETE FROM scene_phases WHERE scene_id = ?', [sceneId]);
        break;
      case 'goals':
        await db.run('DELETE FROM scene_goals WHERE scene_id = ?', [sceneId]);
        break;
      case 'freeform':
        await db.run('DELETE FROM scene_freeform WHERE scene_id = ?', [sceneId]);
        break;
    }
  }

  /**
   * 为场景生成剧本信息
   */
  private async generateScriptForScene(sceneId: string, request: SceneCreateRequest) {
    try {
      // 构建剧本生成请求
      const scriptRequest = {
        roleInfo: request.roleInfo || '',
        keyMessages: request.keyMessages || [],
        objectionQA: request.objectionQA || [],
        visitGoal: request.visitGoal || ''
      };
      
      // 调用剧本生成服务
      const result = await scriptGenerationService.generateScript(scriptRequest, sceneId);
      
      if (!result.success) {
        console.error(`场景 ${sceneId} 剧本生成失败:`, result.error);
        // 更新场景状态为失败
        await db.run(
          'UPDATE scenes SET script_status = ? WHERE id = ?',
          ['failed', sceneId]
        );
      }
      
      return result;
    } catch (error) {
      console.error(`场景 ${sceneId} 剧本生成异常:`, error);
      // 更新场景状态为失败
      await db.run(
        'UPDATE scenes SET script_status = ? WHERE id = ?',
        ['failed', sceneId]
      );
      
      return {
        success: false,
        error: error instanceof Error ? error.message : '剧本生成过程中发生未知错误'
      };
    }
  }

  /**
   * 手动重新生成场景剧本
   */
  async regenerateScript(sceneId: string): Promise<{ success: boolean; error?: string }> {
    const scene = await this.getSceneById(sceneId);
    
    // 更新状态为生成中
    await db.run(
      'UPDATE scenes SET script_status = ?, script_generated_at = NULL WHERE id = ?',
      ['generating', sceneId]
    );
    
    try {
      // 构建剧本生成请求
      // 注意：剧本生成只使用content，不使用语义点（语义点仅用于评估）
      const scriptRequest = {
        roleInfo: scene.roleInfo || '',
        keyMessages: this.extractKeyMessageContents(scene.keyMessages || []),
        objectionQA: this.extractObjectionQAContents(scene.objectionQA || []),
        visitGoal: scene.visitGoal || ''
      };
      
      const result = await scriptGenerationService.generateScript(scriptRequest, sceneId);
      
      if (result.success && result.scriptInfo) {
        // 更新场景剧本信息
        await db.run(
          'UPDATE scenes SET script_info = ?, script_status = ?, script_generated_at = ? WHERE id = ?',
          [
            JSON.stringify(result.scriptInfo),
            'completed',
            new Date().toISOString(),
            sceneId
          ]
        );
        
        return { success: true };
      } else {
        // 更新状态为失败
        await db.run(
          'UPDATE scenes SET script_status = ? WHERE id = ?',
          ['failed', sceneId]
        );
        
        return { 
          success: false, 
          error: result.error || '剧本生成失败' 
        };
      }
    } catch (error) {
      console.error(`场景 ${sceneId} 剧本重新生成异常:`, error);
      
      // 更新状态为失败
      await db.run(
        'UPDATE scenes SET script_status = ? WHERE id = ?',
        ['failed', sceneId]
      );
      
      return {
        success: false,
        error: error instanceof Error ? error.message : '剧本生成过程中发生未知错误'
      };
    }
  }

  /**
   * 检查是否需要重新生成剧本
   */
  private checkIfScriptRegenerationNeeded(existingScene: Scene, request: SceneUpdateRequest): boolean {
    // 检查关键字段是否发生变化
    const keyFieldsChanged = 
      existingScene.roleInfo !== (request.roleInfo || '') ||
      JSON.stringify(existingScene.keyMessages || []) !== JSON.stringify(request.keyMessages || []) ||
      JSON.stringify(existingScene.objectionQA || []) !== JSON.stringify(request.objectionQA || []) ||
      existingScene.visitGoal !== (request.visitGoal || '');
    
    return keyFieldsChanged;
  }

  /**
   * 验证场景请求数据
   */
  private validateSceneRequest(request: SceneCreateRequest) {
    if (!request.name || request.name.trim().length === 0) {
      throw new ValidationError('场景名称不能为空');
    }
    
    if (!request.description || request.description.trim().length === 0) {
      throw new ValidationError('场景描述不能为空');
    }
    
    // 简化模式：不需要复杂的模式验证
    // 只要有基本的名称和描述即可
  }
}

export const sceneService = new SceneService();
