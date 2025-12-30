import { v4 as uuidv4 } from 'uuid';
import { db } from '../models/database';
import { 
  Template, 
  TemplateCreateRequest, 
  TemplateRow,
  SceneRow,
  RoleRow,
  Scene,
  Role
} from '../types';
import { NotFoundError } from '../middleware/errorHandler';
import { psychologicalStateGeneratorService } from './psychologicalStateGeneratorService';

class TemplateService {
  async getAllTemplates(): Promise<Template[]> {
    const templateRows = await db.all<TemplateRow>('SELECT * FROM templates ORDER BY created_at DESC');
    
    const templates: Template[] = [];
    for (const templateRow of templateRows) {
      const template = await this.buildTemplateFromRow(templateRow);
      templates.push(template);
    }
    
    return templates;
  }

  async getTemplateById(id: string): Promise<Template> {
    const templateRow = await db.get<TemplateRow>('SELECT * FROM templates WHERE id = ?', [id]);
    
    if (!templateRow) {
      throw new NotFoundError('模板不存在', { templateId: id });
    }
    
    return this.buildTemplateFromRow(templateRow);
  }

  async createTemplate(templateData: TemplateCreateRequest): Promise<Template> {
    // 验证任务和角色是否存在
    const sceneRow = await db.get<SceneRow>('SELECT * FROM scenes WHERE id = ?', [templateData.task_id]);
    if (!sceneRow) {
      throw new NotFoundError('指定的场景不存在', { sceneId: templateData.task_id });
    }

    const roleRow = await db.get<RoleRow>('SELECT * FROM roles WHERE id = ?', [templateData.role_id]);
    if (!roleRow) {
      throw new NotFoundError('指定的角色不存在', { roleId: templateData.role_id });
    }

    // 构建完整的场景和角色对象
    const scene = await this.buildSceneFromRow(sceneRow);
    const role = this.buildRoleFromRow(roleRow);

    // 生成心理状态
    let psychologicalState: string | null = null;
    try {
      psychologicalState = await psychologicalStateGeneratorService.generateWithRetry(scene, role, 3);
    } catch (error) {
      console.error('生成心理状态失败:', error);
      // 心理状态生成失败不应该阻止模板创建，设为null
      psychologicalState = null;
    }

    const templateId = uuidv4();
    const now = new Date().toISOString();
    
    await db.run(
      'INSERT INTO templates (id, name, task_id, role_id, description, psychological_state, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
      [templateId, templateData.name, templateData.task_id, templateData.role_id, templateData.description || null, psychologicalState, now, now]
    );
    
    return this.getTemplateById(templateId);
  }

  async updateTemplate(id: string, templateData: TemplateCreateRequest): Promise<Template> {
    // 检查模板是否存在
    const existingTemplate = await db.get<TemplateRow>('SELECT * FROM templates WHERE id = ?', [id]);
    if (!existingTemplate) {
      throw new NotFoundError('模板不存在', { templateId: id });
    }

    // 验证任务和角色是否存在
    const sceneRow = await db.get<SceneRow>('SELECT * FROM scenes WHERE id = ?', [templateData.task_id]);
    if (!sceneRow) {
      throw new NotFoundError('指定的场景不存在', { sceneId: templateData.task_id });
    }

    const roleRow = await db.get<RoleRow>('SELECT * FROM roles WHERE id = ?', [templateData.role_id]);
    if (!roleRow) {
      throw new NotFoundError('指定的角色不存在', { roleId: templateData.role_id });
    }

    // 检查场景或角色是否发生变化，如果变化则重新生成心理状态
    let psychologicalState = existingTemplate.psychological_state;
    const sceneChanged = existingTemplate.task_id !== templateData.task_id;
    const roleChanged = existingTemplate.role_id !== templateData.role_id;
    
    if (sceneChanged || roleChanged) {
      // 构建完整的场景和角色对象
      const scene = await this.buildSceneFromRow(sceneRow);
      const role = this.buildRoleFromRow(roleRow);

      // 重新生成心理状态
      try {
        psychologicalState = await psychologicalStateGeneratorService.generateWithRetry(scene, role, 3);
      } catch (error) {
        console.error('重新生成心理状态失败:', error);
        // 保持原有的心理状态
      }
    }
    
    const now = new Date().toISOString();
    
    await db.run(
      'UPDATE templates SET name = ?, task_id = ?, role_id = ?, description = ?, psychological_state = ?, updated_at = ? WHERE id = ?',
      [templateData.name, templateData.task_id, templateData.role_id, templateData.description || null, psychologicalState, now, id]
    );
    
    return this.getTemplateById(id);
  }

  async deleteTemplate(id: string): Promise<void> {
    const template = await db.get<TemplateRow>('SELECT * FROM templates WHERE id = ?', [id]);
    if (!template) {
      throw new NotFoundError('模板不存在', { templateId: id });
    }
    
    await db.run('DELETE FROM templates WHERE id = ?', [id]);
  }

  private async buildTemplateFromRow(templateRow: TemplateRow): Promise<Template> {
    // 获取关联的场景信息
    const scene = await db.get<SceneRow>('SELECT * FROM scenes WHERE id = ?', [templateRow.task_id]);
    
    // 获取关联的角色信息
    const role = await db.get<RoleRow>('SELECT * FROM roles WHERE id = ?', [templateRow.role_id]);

    const template: Template = {
      id: templateRow.id,
      name: templateRow.name,
      task_id: templateRow.task_id,
      role_id: templateRow.role_id,
      created_at: new Date(templateRow.created_at),
      updated_at: new Date(templateRow.updated_at)
    };

    if (templateRow.description) {
      template.description = templateRow.description;
    }

    if (templateRow.psychological_state) {
      template.psychological_state = templateRow.psychological_state;
    }

    // 添加关联信息用于显示
    if (scene) {
      const sceneInfo: any = {
        id: scene.id,
        name: scene.name,
        phases: [], // 模板列表不需要详细的phases信息
        created_at: new Date(scene.created_at),
        updated_at: new Date(scene.updated_at)
      };
      
      if (scene.description) {
        sceneInfo.description = scene.description;
      }
      
      template.task = sceneInfo;
    }

    if (role) {
      template.role = {
        id: role.id,
        name: role.name,
        personality: role.personality,
        speaking_style: role.speaking_style,
        background: role.background,
        created_at: new Date(role.created_at),
        updated_at: new Date(role.updated_at)
      };
    }

    return template;
  }

  /**
   * 从SceneRow构建完整的Scene对象
   */
  private async buildSceneFromRow(sceneRow: SceneRow): Promise<Scene> {
    const scene: Scene = {
      id: sceneRow.id,
      name: sceneRow.name,
      description: sceneRow.description,
      mode: 'freeform', // 简化模式，固定为freeform
      created_at: new Date(sceneRow.created_at),
      updated_at: new Date(sceneRow.updated_at)
    };

    // 根据模式加载详细数据
    switch (scene.mode) {
      case 'phases':
        // 加载环节数据
        const phaseRows = await db.all<any>(
          'SELECT * FROM scene_phases WHERE scene_id = ? ORDER BY order_index',
          [scene.id]
        );
        scene.phases = await Promise.all(phaseRows.map(async (phaseRow) => {
          const [keySpeeches, keyBehaviors, keyQAs] = await Promise.all([
            db.all<any>('SELECT * FROM scene_key_speeches WHERE phase_id = ? ORDER BY order_index', [phaseRow.id]),
            db.all<any>('SELECT * FROM scene_key_behaviors WHERE phase_id = ? ORDER BY order_index', [phaseRow.id]),
            db.all<any>('SELECT * FROM scene_key_qas WHERE phase_id = ? ORDER BY order_index', [phaseRow.id])
          ]);
          
          return {
            id: phaseRow.id,
            scene_id: phaseRow.scene_id,
            name: phaseRow.name,
            order_index: phaseRow.order_index,
            key_speeches: keySpeeches.map(row => ({
              id: row.id,
              phase_id: row.phase_id,
              speech: row.speech,
              order_index: row.order_index,
              created_at: new Date(row.created_at)
            })),
            key_behaviors: keyBehaviors.map(row => ({
              id: row.id,
              phase_id: row.phase_id,
              behavior: row.behavior,
              type: row.type as 'positive' | 'negative',
              order_index: row.order_index,
              created_at: new Date(row.created_at)
            })),
            key_qas: keyQAs.map(row => ({
              id: row.id,
              phase_id: row.phase_id,
              question: row.question,
              answer: row.answer,
              order_index: row.order_index,
              created_at: new Date(row.created_at)
            })),
            created_at: new Date(phaseRow.created_at)
          };
        }));
        break;
        
      case 'goals':
        // 加载目标数据
        const goalRows = await db.all<any>(
          'SELECT * FROM scene_goals WHERE scene_id = ? ORDER BY order_index',
          [scene.id]
        );
        scene.goals = goalRows.map(row => ({
          id: row.id,
          scene_id: row.scene_id,
          name: row.name,
          achievement_condition: row.achievement_condition,
          order_index: row.order_index,
          created_at: new Date(row.created_at)
        }));
        break;
        
      case 'freeform':
        // 加载自由填写数据
        const freeformRow = await db.get<any>(
          'SELECT * FROM scene_freeform WHERE scene_id = ?',
          [scene.id]
        );
        if (freeformRow) {
          scene.freeform = {
            id: freeformRow.id,
            scene_id: freeformRow.scene_id,
            content: freeformRow.content,
            created_at: new Date(freeformRow.created_at),
            updated_at: new Date(freeformRow.updated_at)
          };
        }
        break;
    }
    
    return scene;
  }

  /**
   * 从RoleRow构建Role对象
   */
  private buildRoleFromRow(roleRow: RoleRow): Role {
    return {
      id: roleRow.id,
      name: roleRow.name,
      personality: roleRow.personality,
      speaking_style: roleRow.speaking_style,
      background: roleRow.background,
      created_at: new Date(roleRow.created_at),
      updated_at: new Date(roleRow.updated_at)
    };
  }
}

export const templateService = new TemplateService();
