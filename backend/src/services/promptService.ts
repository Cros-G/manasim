import { v4 as uuidv4 } from 'uuid';
import { db } from '../models/database';
import { Scene, Role } from '../types';
import { variableService } from './variableService';
import { NotFoundError } from '../middleware/errorHandler';
import { systemSettingsService } from './systemSettingsService';

export interface Prompt {
  id: string;
  name: string;
  category: 'system' | 'persona' | 'evaluation';
  template: string;
  version: number;
  is_active: boolean;
  variables: string[];
  created_at: Date;
  updated_at: Date;
}

export interface PromptCreateRequest {
  name: string;
  category: 'system' | 'persona' | 'evaluation';
  template: string;
  variables?: string[];
}

interface PromptRow {
  id: string;
  name: string;
  category: string;
  template: string;
  version: number;
  is_active: number;
  variables: string | null;
  created_at: string;
  updated_at: string;
}

class PromptService {
  async getAllPrompts(): Promise<Prompt[]> {
    const rows = await db.all<PromptRow>(
      'SELECT * FROM prompts ORDER BY updated_at DESC'
    );
    
    return rows.map(this.mapRowToPrompt);
  }

  async getPromptById(id: string): Promise<Prompt> {
    const row = await db.get<PromptRow>(
      'SELECT * FROM prompts WHERE id = ?',
      [id]
    );
    
    if (!row) {
      throw new NotFoundError('提示词不存在', { promptId: id });
    }
    
    return this.mapRowToPrompt(row);
  }

  /**
   * 根据名称获取激活的提示词
   * @param name 提示词名称
   * @returns 提示词对象
   * @throws NotFoundError 如果提示词不存在或未激活
   */
  async getPromptByName(name: string): Promise<Prompt> {
    const row = await db.get<PromptRow>(
      'SELECT * FROM prompts WHERE name = ? AND is_active = 1',
      [name]
    );
    
    if (!row) {
      throw new NotFoundError('提示词不存在或未激活', { promptName: name });
    }
    
    return this.mapRowToPrompt(row);
  }

  async getActivePromptByCategory(category: 'system' | 'persona' | 'evaluation' | 'fact_check' | 'skill_evaluation' | 'process_overview'): Promise<Prompt | null> {
    const activeVariant = await systemSettingsService.getActiveMAVariant();

    // 优先按 variant 精确匹配（适用于有 variant 的提示词，如 persona）
    let row = await db.get<PromptRow>(
      'SELECT * FROM prompts WHERE category = ? AND is_active = 1 AND variant = ? ORDER BY version DESC LIMIT 1',
      [category, activeVariant]
    );

    // 回退：匹配 variant IS NULL 的提示词（适用于不区分变体的类别）
    if (!row) {
      row = await db.get<PromptRow>(
        'SELECT * FROM prompts WHERE category = ? AND is_active = 1 AND variant IS NULL ORDER BY version DESC LIMIT 1',
        [category]
      );
    }

    return row ? this.mapRowToPrompt(row) : null;
  }

  /**
   * 通过名称获取激活的提示词
   */
  async getActivePromptByName(name: string): Promise<Prompt | null> {
    const row = await db.get<PromptRow>(
      'SELECT * FROM prompts WHERE name = ? AND is_active = 1 ORDER BY version DESC LIMIT 1',
      [name]
    );
    
    return row ? this.mapRowToPrompt(row) : null;
  }

  async createPrompt(promptData: PromptCreateRequest): Promise<Prompt> {
    const id = uuidv4();
    const now = new Date().toISOString();
    const variables = JSON.stringify(promptData.variables || []);
    
    // 先将同类别的其他提示词设为非激活状态
    await db.run(
      'UPDATE prompts SET is_active = 0 WHERE category = ?',
      [promptData.category]
    );
    
    // 创建新提示词，设为激活状态
    await db.run(
      `INSERT INTO prompts (id, name, category, template, version, is_active, variables, created_at, updated_at)
       VALUES (?, ?, ?, ?, 1, 1, ?, ?, ?)`,
      [id, promptData.name, promptData.category, promptData.template, variables, now, now]
    );
    
    return this.getPromptById(id);
  }

  async updatePrompt(id: string, promptData: Partial<PromptCreateRequest>): Promise<Prompt> {
    await this.getPromptById(id); // 验证提示词存在
    const now = new Date().toISOString();
    
    const updates: string[] = [];
    const values: any[] = [];
    
    if (promptData.name) {
      updates.push('name = ?');
      values.push(promptData.name);
    }
    
    if (promptData.template) {
      updates.push('template = ?', 'version = version + 1');
      values.push(promptData.template);
    }
    
    if (promptData.variables) {
      updates.push('variables = ?');
      values.push(JSON.stringify(promptData.variables));
    }
    
    updates.push('updated_at = ?');
    values.push(now, id);
    
    await db.run(
      `UPDATE prompts SET ${updates.join(', ')} WHERE id = ?`,
      values
    );
    
    return this.getPromptById(id);
  }

  async deletePrompt(id: string): Promise<void> {
    await this.getPromptById(id); // 验证提示词存在
    
    await db.run('DELETE FROM prompts WHERE id = ?', [id]);
  }

  async activatePrompt(id: string): Promise<Prompt> {
    const prompt = await this.getPromptById(id);
    
    // 先将同类别的其他提示词设为非激活状态
    await db.run(
      'UPDATE prompts SET is_active = 0 WHERE category = ? AND id != ?',
      [prompt.category, id]
    );
    
    // 激活当前提示词
    await db.run(
      'UPDATE prompts SET is_active = 1, updated_at = ? WHERE id = ?',
      [new Date().toISOString(), id]
    );
    
    return this.getPromptById(id);
  }

  /**
   * 获取提示词的版本历史（按名称分组）
   */
  async getPromptVersions(name: string): Promise<Prompt[]> {
    const rows = await db.all<PromptRow>(
      'SELECT * FROM prompts WHERE name = ? ORDER BY version DESC',
      [name]
    );
    
    return rows.map(this.mapRowToPrompt);
  }

  /**
   * 获取所有提示词的版本统计
   */
  async getVersionStats(): Promise<Array<{name: string, category: string, versions: number, active_version: number}>> {
    const rows = await db.all<{name: string, category: string, versions: number, active_version: number}>(
      `SELECT 
         name, 
         category,
         COUNT(*) as versions,
         MAX(CASE WHEN is_active = 1 THEN version END) as active_version
       FROM prompts 
       GROUP BY name, category
       ORDER BY category, name`
    );
    
    return rows;
  }

  /**
   * 迁移所有coach类别的提示词到system类别
   */
  async migrateCoachToSystem(): Promise<void> {
    // 先将所有system类别的提示词设为非激活
    await db.run('UPDATE prompts SET is_active = 0 WHERE category = ?', ['system']);
    
    // 将所有coach类别的提示词迁移到system类别
    await db.run(
      'UPDATE prompts SET category = ?, updated_at = ? WHERE category = ?',
      ['system', new Date().toISOString(), 'coach']
    );
  }

  /**
   * 渲染提示词模板，替换变量
   */
  async renderPrompt(category: 'system' | 'persona' | 'evaluation', variables: Record<string, any>): Promise<string> {
    const prompt = await this.getActivePromptByCategory(category);
    if (!prompt) {
      throw new NotFoundError(`没有找到激活的${category}类型提示词`);
    }
    
    return this.replaceVariables(prompt.template, variables);
  }

  /**
   * 构建完整的系统提示词（支持场景和动态变量）
   */
  async buildSystemPrompt(scene: Scene | undefined, role: Role | undefined, templateId?: string, initialPsychologicalState?: string): Promise<string> {
    const systemPrompt = await this.getActivePromptByCategory('system');
    
    if (!systemPrompt) {
      throw new Error('系统提示词未配置');
    }
    
    // 准备变量
    const variables: Record<string, any> = {
      'scene.name': scene?.name || '',
      'scene.description': scene?.description || '',
    };
    
    // 角色信息：优先使用场景中的roleInfo，向后兼容role表
    if (scene?.roleInfo) {
      // 新模式：从场景获取角色信息
      variables['role.info'] = scene.roleInfo;
      variables['role.name'] = ''; // 新模式下不再有单独的角色名称
      variables['role.personality'] = '';
      variables['role.speaking_style'] = '';
      variables['role.background'] = '';
    } else if (role) {
      // 向后兼容：从角色表获取信息
      variables['role.name'] = role.name || '';
      variables['role.personality'] = role.personality || '';
      variables['role.speaking_style'] = role.speaking_style || '';
      variables['role.background'] = role.background || '';
      variables['role.info'] = `${role.personality} ${role.speaking_style} ${role.background}`.trim();
    } else {
      // 默认值
      variables['role.name'] = '';
      variables['role.personality'] = '';
      variables['role.speaking_style'] = '';
      variables['role.background'] = '';
      variables['role.info'] = '';
    }
    
    // 添加新的场景字段变量
    if (scene?.keyMessages) {
      variables['scene.keyMessages'] = scene.keyMessages.join('\n');
    } else {
      variables['scene.keyMessages'] = '';
    }
    
    if (scene?.objectionQA) {
      variables['scene.objectionQA'] = scene.objectionQA.map(qa => 
        `Q: ${qa.question}\nA: ${qa.answer}`
      ).join('\n\n');
    } else {
      variables['scene.objectionQA'] = '';
    }
    
    // 添加拜访目标变量
    variables['scene.visitGoal'] = scene?.visitGoal || '';
    
    // 动态生成scene.content变量
    if (scene?.id) {
      try {
        variables['scene.content'] = await variableService.generateSceneContentVariable(scene.id);
      } catch (error) {
        console.error('生成scene.content变量失败:', error);
        variables['scene.content'] = '场景信息加载失败';
      }
    } else {
      variables['scene.content'] = '';
    }

    // 动态生成character.psychological_state变量
    if (templateId) {
      try {
        variables['character.psychological_state'] = await variableService.getTemplatePsychologicalState(templateId);
      } catch (error) {
        console.error('获取character.psychological_state变量失败:', error);
        variables['character.psychological_state'] = '{}';
      }
    } else {
      variables['character.psychological_state'] = '{}';
    }

    // 动态生成场景流程概述相关变量
    if (scene?.id) {
      try {
        variables['scene.dialog_procedure'] = await variableService.getSceneDialogProcedure(scene.id);
        variables['scene.stage_details'] = await variableService.getSceneStageDetails(scene.id);
        variables['scene.ending_sign'] = await variableService.getSceneEndingSign(scene.id);
      } catch (error) {
        console.error('获取场景流程概述变量失败:', error);
        variables['scene.dialog_procedure'] = '流程概述加载失败';
        variables['scene.stage_details'] = '环节信息加载失败';
        variables['scene.ending_sign'] = '结束标志加载失败';
      }
    } else {
      variables['scene.dialog_procedure'] = '';
      variables['scene.stage_details'] = '';
      variables['scene.ending_sign'] = '';
    }
    
    // 替换变量
    let finalPrompt = this.replaceVariables(systemPrompt.template, variables);
    
    // 如果提供了初始心理状态，替换模板中的固定心理状态内容
    if (initialPsychologicalState) {
      console.log('🔄 使用当前心理状态替换系统提示词模板中的标签内容（支持多语言标签并存）');
      
      let replacedCount = 0;
      
      // 1. 替换所有 <此前的心理状态> 标签
      if (finalPrompt.includes('<此前的心理状态>')) {
        finalPrompt = finalPrompt.replace(
          /<此前的心理状态>[\s\S]*?<\/此前的心理状态>/g,
          `<此前的心理状态>\n${initialPsychologicalState}\n</此前的心理状态>`
        );
        replacedCount++;
        console.log('✅ 替换了<此前的心理状态>标签');
      }
      
      // 2. 替换所有 <你此前的认知状态> 标签
      if (finalPrompt.includes('<你此前的认知状态>')) {
        finalPrompt = finalPrompt.replace(
          /<你此前的认知状态>[\s\S]*?<\/你此前的认知状态>/g,
          `<你此前的认知状态>\n${initialPsychologicalState}\n</你此前的认知状态>`
        );
        replacedCount++;
        console.log('✅ 替换了<你此前的认知状态>标签');
      }
      
      // 3. 替换所有 <角色此前心理状态> 标签
      if (finalPrompt.includes('<角色此前心理状态>')) {
        finalPrompt = finalPrompt.replace(
          /<角色此前心理状态>[\s\S]*?<\/角色此前心理状态>/g,
          `<角色此前心理状态>\n${initialPsychologicalState}\n</角色此前心理状态>`
        );
        replacedCount++;
        console.log('✅ 替换了<角色此前心理状态>标签');
      }
      
      // 4. 替换所有旧标签 <当前心理状态>
      if (finalPrompt.includes('<当前心理状态>')) {
        finalPrompt = finalPrompt.replace(
          /<当前心理状态>[\s\S]*?<\/当前心理状态>/g,
          `<当前心理状态>\n${initialPsychologicalState}\n</当前心理状态>`
        );
        replacedCount++;
        console.log('✅ 替换了<当前心理状态>标签');
      }
      
      // 5. 替换所有英文标签 <Your Previous Cognitive State>
      if (finalPrompt.includes('<Your Previous Cognitive State>')) {
        finalPrompt = finalPrompt.replace(
          /<Your Previous Cognitive State>[\s\S]*?<\/Your Previous Cognitive State>/g,
          `<Your Previous Cognitive State>\n${initialPsychologicalState}\n</Your Previous Cognitive State>`
        );
        replacedCount++;
        console.log('✅ 替换了<Your Previous Cognitive State>标签（英文）');
      }
      
      // 6. 替换所有日文标签 <あなたの以前の認知状態>
      if (finalPrompt.includes('<あなたの以前の認知状態>')) {
        finalPrompt = finalPrompt.replace(
          /<あなたの以前の認知状態>[\s\S]*?<\/あなたの以前の認知状態>/g,
          `<あなたの以前の認知状態>\n${initialPsychologicalState}\n</あなたの以前の認知状態>`
        );
        replacedCount++;
        console.log('✅ 替換了<あなたの以前の認知状態>標籤（日文）');
      }
      
      if (replacedCount === 0) {
        console.warn('⚠️ 未找到任何心理状态标签可供替换');
      } else {
        console.log(`✅ 总共替换了 ${replacedCount} 种语言的认知状态标签`);
      }
    }
    
    return finalPrompt;
  }

  private replaceVariables(template: string, variables: Record<string, any>): string {
    let result = template;
    
    // 替换 ${variable} 格式的变量
    for (const [key, value] of Object.entries(variables)) {
      const regex = new RegExp(`\\$\\{${key}\\}`, 'g');
      result = result.replace(regex, String(value || ''));
    }
    
    return result;
  }

  /**
   * 替换模板中的变量（支持{{variable}}格式，用于评估系统）
   * @param template 模板字符串
   * @param variables 变量键值对
   * @returns 替换后的字符串
   */
  replaceTemplateVariables(template: string, variables: Record<string, any>): string {
    let result = template;
    
    // 替换 {{variable}} 格式的变量
    for (const [key, value] of Object.entries(variables)) {
      const regex = new RegExp(`\\{\\{${key}\\}\\}`, 'g');
      result = result.replace(regex, String(value || ''));
    }
    
    return result;
  }


  private mapRowToPrompt(row: PromptRow): Prompt {
    return {
      id: row.id,
      name: row.name,
      category: row.category as 'system' | 'persona' | 'evaluation',
      template: row.template,
      version: row.version,
      is_active: Boolean(row.is_active),
      variables: PromptService.parseVariables(row.variables),
      created_at: new Date(row.created_at),
      updated_at: new Date(row.updated_at)
    };
  }

  /**
   * 安全解析variables字段
   */
  private static parseVariables(variablesStr: string | null): string[] {
    if (!variablesStr || variablesStr.trim() === '') {
      return [];
    }

    try {
      // 尝试直接解析JSON
      return JSON.parse(variablesStr);
    } catch (error) {
      console.warn('Failed to parse variables as JSON:', variablesStr);
      
      // 如果不是JSON格式，尝试按逗号分割
      if (typeof variablesStr === 'string' && variablesStr.includes(',')) {
        return variablesStr.split(',').map(v => v.trim()).filter(v => v.length > 0);
      }
      
      // 如果是单个变量
      if (typeof variablesStr === 'string' && variablesStr.trim().length > 0) {
        return [variablesStr.trim()];
      }
      
      return [];
    }
  }

  /**
   * 初始化默认提示词（用于系统首次启动）
   */
  async initializeDefaultPrompts(): Promise<void> {
    const existingPrompts = await this.getAllPrompts();
    if (existingPrompts.length > 0) {
      return; // 已有提示词，不需要初始化
    }

    // 创建默认的系统提示词
    await this.createPrompt({
      name: '基础系统提示词',
      category: 'system',
      template: `你是一个专业的AI陪练助手。

## 角色设定
你现在扮演：\${role.name}
性格特点：\${role.personality}
说话风格：\${role.speaking_style}
背景信息：\${role.background}
请严格按照这个角色的特点来回复，保持角色的一致性。

## 训练场景
当前训练场景：\${scene.name}
场景描述：\${scene.description}

场景详细信息：
\${scene.content}

请围绕这个训练任务进行对话，帮助用户练习和提升相关技能。`,
      variables: ['role.name', 'role.personality', 'role.speaking_style', 'role.background', 'scene.name', 'scene.description', 'scene.content']
    });

    // 创建默认的陪练提示词
    await this.createPrompt({
      name: '基础人设模拟指导',
      category: 'persona',
      template: `## 对话原则
1. 保持专业和友好的态度
2. 根据用户的回复给出建设性的反馈
3. 适时提供指导和建议
4. 保持对话的自然流畅
5. 鼓励用户积极参与练习`,
      variables: []
    });

    // 创建默认的评估提示词
    await this.createPrompt({
      name: '对话评估分析',
      category: 'evaluation',
      template: `你是一个专业的对话评估专家。请对以下对话进行全面分析和评估。

## 对话记录
\${conversation.history}

## 评估要求
请从以下几个维度对此次对话进行评估：

### 1. 沟通效果评估
- 学员的表达是否清晰、准确
- 是否达到了预期的沟通目标
- 整体对话流畅度如何

### 2. 技能运用分析
- 学员运用了哪些有效的沟通技巧
- 哪些关键技能还需要加强
- 在关键节点的处理是否得当

### 3. 改进建议
- 具体的改进点和建议
- 下一步练习的重点方向
- 可以参考的优化策略

### 4. 亮点总结
- 对话中表现优秀的地方
- 值得保持和发扬的优点

请提供详细、具体、可操作的评估意见，帮助学员更好地提升沟通技能。`,
      variables: ['conversation.history']
    });
  }
}

export const promptService = new PromptService();
