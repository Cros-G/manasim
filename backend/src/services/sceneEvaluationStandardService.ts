import { db } from '../models/database';
import {
  EvaluationStandardRow,
  EvaluationSectionRow,
  EvaluationScoringPointRow,
  EvaluationStandardWithSections,
  EvaluationSectionWithPoints
} from '../types';
import { nanoid } from 'nanoid';

/**
 * 场景评估标准服务
 * 负责管理场景专属的评估标准（从模板复制、更新、删除）
 */
class SceneEvaluationStandardService {
  
  /**
   * 从模板创建场景专属评估标准
   * @param sceneId 场景ID
   * @param sceneName 场景名称
   * @param templateStandardId 模板评估标准ID
   * @returns 新创建的场景专属标准ID
   */
  async createSceneSpecificStandard(
    sceneId: string,
    sceneName: string,
    templateStandardId: string
  ): Promise<string> {
    // 1. 验证模板标准是否存在
    const templateStandard = await db.get<EvaluationStandardRow>(
      'SELECT * FROM evaluation_standards WHERE id = ?',
      [templateStandardId]
    );
    
    if (!templateStandard) {
      throw new Error(`模板评估标准不存在: ${templateStandardId}`);
    }
    
    // 2. 生成场景专属标准ID（格式：std_scene_{场景ID前8位}）
    const scenePrefix = sceneId.substring(0, 8);
    const newStandardId = `std_scene_${scenePrefix}_${nanoid(6)}`;
    
    // 3. 创建场景专属标准记录
    const newStandardName = `${sceneName} - 自定义评估标准`;
    const now = new Date().toISOString();
    
    await db.run(
      `INSERT INTO evaluation_standards 
       (id, name, description, is_active, is_scene_specific, source_standard_id, scene_id, template_version, created_at, updated_at)
       VALUES (?, ?, ?, 0, 1, ?, ?, ?, ?, ?)`,
      [
        newStandardId,
        newStandardName,
        `基于"${templateStandard.name}"创建的场景专属评估标准`,
        templateStandardId,
        sceneId,
        '1.0',
        now,
        now
      ]
    );
    
    console.log(`✅ 创建场景专属标准: ${newStandardId} (场景: ${sceneId})`);
    
    // 4. 复制模板的所有环节（sections）
    const templateSections = await db.all<EvaluationSectionRow>(
      'SELECT * FROM evaluation_sections WHERE standard_id = ? ORDER BY order_index',
      [templateStandardId]
    );
    
    const sectionIdMap = new Map<string, string>(); // 旧section ID -> 新section ID
    
    for (const section of templateSections) {
      const newSectionId = `sec_scene_${nanoid(12)}`;
      sectionIdMap.set(section.id, newSectionId);
      
      await db.run(
        `INSERT INTO evaluation_sections 
         (id, standard_id, section_name, section_type, section_weight, order_index, 
          referenced_messages, evaluation_mode, referenced_objections, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          newSectionId,
          newStandardId,
          section.section_name,
          section.section_type,
          section.section_weight,
          section.order_index,
          section.referenced_messages,
          section.evaluation_mode,
          section.referenced_objections,
          now
        ]
      );
      
      // 5. 复制该环节的所有评分要点（scoring_points）
      const templatePoints = await db.all<EvaluationScoringPointRow>(
        'SELECT * FROM evaluation_scoring_points WHERE section_id = ? ORDER BY order_index',
        [section.id]
      );
      
      for (const point of templatePoints) {
        const newPointId = `point_scene_${nanoid(12)}`;
        
        await db.run(
          `INSERT INTO evaluation_scoring_points 
           (id, section_id, point_name, point_description, point_weight, order_index, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?)`,
          [
            newPointId,
            newSectionId,
            point.point_name,
            point.point_description,
            point.point_weight,
            point.order_index,
            now
          ]
        );
      }
      
      console.log(`  ✅ 复制环节: ${section.section_name} (${templatePoints.length}个评分要点)`);
    }
    
    console.log(`✅ 场景专属标准创建完成，共复制${templateSections.length}个环节`);
    
    return newStandardId;
  }
  
  /**
   * 从用户编辑的配置创建场景专属评估标准
   * @param sceneId 场景ID
   * @param sceneName 场景名称
   * @param standardConfig 用户在Modal中编辑后的完整评估标准配置
   * @returns 新创建的场景专属标准ID
   */
  async createSceneSpecificStandardFromConfig(
    sceneId: string,
    sceneName: string,
    standardConfig: any
  ): Promise<string> {
    // 1. 生成场景专属标准ID
    const scenePrefix = sceneId.substring(0, 8);
    const newStandardId = `std_scene_${scenePrefix}_${nanoid(6)}`;
    
    // 2. 创建场景专属标准记录
    const now = new Date().toISOString();
    
    await db.run(
      `INSERT INTO evaluation_standards 
       (id, name, description, is_active, is_scene_specific, scene_id, template_version, created_at, updated_at)
       VALUES (?, ?, ?, 0, 1, ?, ?, ?, ?)`,
      [
        newStandardId,
        standardConfig.standard_name || `${sceneName} - 自定义评估标准`,
        `场景"${sceneName}"的专属评估标准（用户自定义）`,
        sceneId,
        '1.0',
        now,
        now
      ]
    );
    
    console.log(`✅ 创建场景专属标准: ${newStandardId} (场景: ${sceneId})`);
    
    // 3. 创建所有环节（sections）
    if (standardConfig.sections && standardConfig.sections.length > 0) {
      for (const section of standardConfig.sections) {
        const newSectionId = `sec_scene_${nanoid(12)}`;
        
        await db.run(
          `INSERT INTO evaluation_sections 
           (id, standard_id, section_name, section_type, section_weight, order_index, 
            referenced_messages, evaluation_mode, referenced_objections, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            newSectionId,
            newStandardId,
            section.section_name,
            section.section_type,
            section.section_weight,
            section.order_index,
            section.referenced_messages ? JSON.stringify(section.referenced_messages) : null,
            section.evaluation_mode || null,
            section.referenced_objections ? JSON.stringify(section.referenced_objections) : null,
            now
          ]
        );
        
        // 4. 创建该环节的所有评分要点（scoring_points）
        if (section.scoring_points && section.scoring_points.length > 0) {
          for (const point of section.scoring_points) {
            const newPointId = `point_scene_${nanoid(12)}`;
            
            await db.run(
              `INSERT INTO evaluation_scoring_points 
               (id, section_id, point_name, point_description, point_weight, order_index, created_at)
               VALUES (?, ?, ?, ?, ?, ?, ?)`,
              [
                newPointId,
                newSectionId,
                point.point_name,
                point.point_description || '',
                point.point_weight,
                point.order_index,
                now
              ]
            );
          }
          
          console.log(`  ✅ 创建环节: ${section.section_name} (${section.scoring_points.length}个评分要点)`);
        }
      }
    }
    
    console.log(`✅ 场景专属标准创建完成，共创建${standardConfig.sections.length}个环节`);
    
    return newStandardId;
  }
  
  /**
   * 更新场景专属评估标准
   * @param standardId 标准ID
   * @param updates 更新内容
   */
  async updateSceneStandard(
    standardId: string,
    updates: {
      name?: string;
      description?: string;
    }
  ): Promise<void> {
    // 1. 验证是否为场景专属标准
    const standard = await db.get<EvaluationStandardRow>(
      'SELECT * FROM evaluation_standards WHERE id = ?',
      [standardId]
    );
    
    if (!standard) {
      throw new Error(`评估标准不存在: ${standardId}`);
    }
    
    if (!standard.is_scene_specific) {
      throw new Error(`只能更新场景专属标准，当前标准不是场景专属: ${standardId}`);
    }
    
    // 2. 构建更新SQL
    const updateFields: string[] = [];
    const updateValues: any[] = [];
    
    if (updates.name !== undefined) {
      updateFields.push('name = ?');
      updateValues.push(updates.name);
    }
    
    if (updates.description !== undefined) {
      updateFields.push('description = ?');
      updateValues.push(updates.description);
    }
    
    if (updateFields.length === 0) {
      return; // 没有需要更新的字段
    }
    
    updateFields.push('updated_at = ?');
    updateValues.push(new Date().toISOString());
    updateValues.push(standardId);
    
    // 3. 执行更新
    await db.run(
      `UPDATE evaluation_standards SET ${updateFields.join(', ')} WHERE id = ?`,
      updateValues
    );
    
    console.log(`✅ 更新场景专属标准: ${standardId}`);
  }
  
  /**
   * 删除场景专属评估标准
   * @param standardId 标准ID
   */
  async deleteSceneStandard(standardId: string): Promise<void> {
    // 1. 验证是否为场景专属标准
    const standard = await db.get<EvaluationStandardRow>(
      'SELECT * FROM evaluation_standards WHERE id = ?',
      [standardId]
    );
    
    if (!standard) {
      throw new Error(`评估标准不存在: ${standardId}`);
    }
    
    if (!standard.is_scene_specific) {
      throw new Error(`只能删除场景专属标准，当前标准不是场景专属: ${standardId}`);
    }
    
    // 2. 手动级联删除（确保彻底删除）
    // 2.1 获取所有关联的sections
    const sections = await db.all<{ id: string }>(
      'SELECT id FROM evaluation_sections WHERE standard_id = ?',
      [standardId]
    );
    
    // 2.2 删除每个section的scoring_points
    for (const section of sections) {
      await db.run(
        'DELETE FROM evaluation_scoring_points WHERE section_id = ?',
        [section.id]
      );
    }
    
    // 2.3 删除所有sections
    await db.run(
      'DELETE FROM evaluation_sections WHERE standard_id = ?',
      [standardId]
    );
    
    // 2.4 删除标准本身
    await db.run(
      'DELETE FROM evaluation_standards WHERE id = ?',
      [standardId]
    );
    
    console.log(`✅ 删除场景专属标准: ${standardId} (包括${sections.length}个环节及其评分要点)`);
  }
  
  /**
   * 获取或创建场景专属评估标准
   * @param sceneId 场景ID
   * @param sceneName 场景名称
   * @param templateStandardId 模板评估标准ID
   * @returns 场景专属标准ID（现有的或新创建的）
   */
  async getOrCreateSceneStandard(
    sceneId: string,
    sceneName: string,
    templateStandardId: string
  ): Promise<string> {
    // 1. 检查场景是否已有专属标准
    const existingStandard = await db.get<EvaluationStandardRow>(
      'SELECT * FROM evaluation_standards WHERE scene_id = ? AND is_scene_specific = 1',
      [sceneId]
    );
    
    if (existingStandard) {
      console.log(`✅ 场景已有专属标准: ${existingStandard.id}`);
      return existingStandard.id;
    }
    
    // 2. 如果没有，则创建新的
    console.log(`📝 场景尚无专属标准，从模板创建...`);
    const newStandardId = await this.createSceneSpecificStandard(
      sceneId,
      sceneName,
      templateStandardId
    );
    
    return newStandardId;
  }
  
  /**
   * 获取场景的专属评估标准（完整信息，包括sections和scoring_points）
   * @param sceneId 场景ID
   * @returns 完整的评估标准对象，如果不存在则返回null
   */
  async getSceneStandardWithSections(sceneId: string): Promise<EvaluationStandardWithSections | null> {
    // 1. 查找场景的专属标准
    const standardRow = await db.get<EvaluationStandardRow>(
      'SELECT * FROM evaluation_standards WHERE scene_id = ? AND is_scene_specific = 1',
      [sceneId]
    );
    
    if (!standardRow) {
      return null;
    }
    
    // 2. 加载所有环节
    const sectionRows = await db.all<EvaluationSectionRow>(
      'SELECT * FROM evaluation_sections WHERE standard_id = ? ORDER BY order_index',
      [standardRow.id]
    );
    
    // 3. 为每个环节加载评分要点
    const sections: EvaluationSectionWithPoints[] = await Promise.all(
      sectionRows.map(async (sectionRow) => {
        const pointRows = await db.all<EvaluationScoringPointRow>(
          'SELECT * FROM evaluation_scoring_points WHERE section_id = ? ORDER BY order_index',
          [sectionRow.id]
        );
        
        const points = pointRows.map(pointRow => {
          const point: any = {
            id: pointRow.id,
            section_id: pointRow.section_id,
            point_name: pointRow.point_name,
            point_weight: pointRow.point_weight,
            order_index: pointRow.order_index,
            created_at: new Date(pointRow.created_at)
          };
          if (pointRow.point_description) {
            point.point_description = pointRow.point_description;
          }
          return point;
        });
        
        // 构建section对象
        const section: any = {
          id: sectionRow.id,
          standard_id: sectionRow.standard_id,
          section_name: sectionRow.section_name,
          section_type: sectionRow.section_type,
          section_weight: sectionRow.section_weight,
          order_index: sectionRow.order_index,
          created_at: new Date(sectionRow.created_at),
          scoring_points: points
        };
        
        // 处理JSON字段：referenced_messages 和 referenced_objections
        if (sectionRow.referenced_messages) {
          try {
            section.referenced_messages = JSON.parse(sectionRow.referenced_messages);
          } catch (e) {
            console.warn('解析referenced_messages失败:', e);
          }
        }
        
        if (sectionRow.referenced_objections) {
          try {
            section.referenced_objections = JSON.parse(sectionRow.referenced_objections);
          } catch (e) {
            console.warn('解析referenced_objections失败:', e);
          }
        }
        
        if (sectionRow.evaluation_mode) {
          section.evaluation_mode = sectionRow.evaluation_mode;
        }
        
        return section;
      })
    );
    
    // 4. 构建完整的标准对象
    const standard: any = {
      id: standardRow.id,
      name: standardRow.name,
      is_active: Boolean(standardRow.is_active),
      created_at: new Date(standardRow.created_at),
      updated_at: new Date(standardRow.updated_at),
      sections: sections
    };
    
    if (standardRow.description) {
      standard.description = standardRow.description;
    }
    
    return standard as EvaluationStandardWithSections;
  }
  
  /**
   * 检查场景是否已有专属评估标准
   * @param sceneId 场景ID
   * @returns 是否已有专属标准
   */
  async hasSceneStandard(sceneId: string): Promise<boolean> {
    const result = await db.get<{ count: number }>(
      'SELECT COUNT(*) as count FROM evaluation_standards WHERE scene_id = ? AND is_scene_specific = 1',
      [sceneId]
    );
    
    return (result?.count || 0) > 0;
  }
}

export const sceneEvaluationStandardService = new SceneEvaluationStandardService();

