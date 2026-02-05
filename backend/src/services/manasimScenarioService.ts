/**
 * ManaSim 场景服务
 * 
 * 负责场景和陪练角色的 CRUD 操作
 */

import { v4 as uuidv4 } from 'uuid';
import { db } from '../models/database';
import {
  ManasimScenario,
  ManasimPartner,
  ManasimScenarioRow,
  ManasimPartnerRow,
  PositiveKeyBehavior,
  NegativeKeyBehavior,
  ManasimInitialStatus,
  TMIPDefinition,
  TMIMode,
  NumericTMIDefinition,
  ManasimSubCapability
} from '../types/manasim';
import { manasimPromptService } from './manasimPromptService';
import { openaiService } from './openaiService';
import { systemSettingsService } from './systemSettingsService';
import { auditService } from './auditService';
import { manasimCapabilityService } from './manasimCapabilityService';

class ManasimScenarioService {
  /**
   * 获取所有激活的场景
   */
  async getAllScenarios(): Promise<ManasimScenario[]> {
    const rows = await db.all<ManasimScenarioRow>(
      'SELECT * FROM manasim_scenarios WHERE is_active = ? ORDER BY created_at DESC',
      [1]
    );
    return rows.map(this.mapRowToScenario);
  }

  /**
   * 获取场景及其陪练角色（含关联的子能力）
   */
  async getScenarioById(id: string): Promise<{ scenario: ManasimScenario; partner: ManasimPartner | null }> {
    const scenarioRow = await db.get<ManasimScenarioRow>(
      'SELECT * FROM manasim_scenarios WHERE id = ?',
      [id]
    );

    if (!scenarioRow) {
      throw new Error(`场景 ${id} 不存在`);
    }

    const partnerRow = await db.get<ManasimPartnerRow>(
      'SELECT * FROM manasim_partners WHERE scenario_id = ?',
      [id]
    );

    // 🆕 获取场景关联的子能力
    const linkedSubCapabilities = await manasimCapabilityService.getScenarioSubCapabilities(id);

    const scenario = this.mapRowToScenario(scenarioRow);
    scenario.linked_sub_capabilities = linkedSubCapabilities;

    return {
      scenario,
      partner: partnerRow ? this.mapRowToPartner(partnerRow) : null
    };
  }

  /**
   * 创建场景（可选创建陪练角色和子能力关联）
   * 🆕 支持同时创建子能力关联
   */
  async createScenario(
    scenarioData: Partial<ManasimScenario>,
    partnerData?: Partial<ManasimPartner>,
    subCapabilities?: { sub_capability_id: string; weight: number }[]
  ): Promise<string> {
    const scenarioId = uuidv4();
    const now = new Date().toISOString();

    // 确保 key_strategies 是字符串
    let keyStrategies = scenarioData.key_strategies || '';
    if (Array.isArray(keyStrategies)) {
      keyStrategies = keyStrategies.join('\n');
    } else if (typeof keyStrategies === 'object' && keyStrategies !== null) {
      keyStrategies = JSON.stringify(keyStrategies, null, 2);
    }

    // 🆕 如果提供了 numeric_tmi_definition，自动设置 tmi_mode 为 numeric
    const tmiMode = scenarioData.numeric_tmi_definition ? 'numeric' : (scenarioData.tmi_mode || 'semantic');
    const numericTmiDefinition = scenarioData.numeric_tmi_definition
      ? JSON.stringify(scenarioData.numeric_tmi_definition)
      : null;

    await db.run(
      `INSERT INTO manasim_scenarios 
       (id, task_title, background, background_thirdperson, learner_goal, 
        key_strategies, key_points, ai_partner_intro, tmi_mode, numeric_tmi_definition, 
        is_active, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        scenarioId,
        scenarioData.task_title || '',
        scenarioData.background || '',
        scenarioData.background_thirdperson || '',
        scenarioData.learner_goal || '',
        keyStrategies,
        scenarioData.key_points || '',
        scenarioData.ai_partner_intro || '',
        tmiMode,
        numericTmiDefinition,
        1,
        now,
        now
      ]
    );

    // 如果提供了陪练角色数据，创建陪练角色
    if (partnerData) {
      await this.createPartner(scenarioId, partnerData);
    }

    // 🆕 如果提供了子能力关联，创建关联
    if (subCapabilities && subCapabilities.length > 0) {
      const result = await manasimCapabilityService.updateScenarioSubCapabilities(
        scenarioId,
        subCapabilities
      );
      if (!result.success) {
        console.warn('[ManaSim] 创建子能力关联失败:', result.error);
      } else {
        console.log('[ManaSim] 创建子能力关联成功:', subCapabilities.length, '个');
      }
    }

    return scenarioId;
  }

  /**
   * 创建陪练角色
   */
  async createPartner(scenarioId: string, data: Partial<ManasimPartner>): Promise<string> {
    const partnerId = uuidv4();
    const now = new Date().toISOString();

    await db.run(
      `INSERT INTO manasim_partners
       (id, scenario_id, name, age, position, career_length, tenure, bio, hidden_info,
        verbal_language_styles, non_verbal_language_styles, key_behaviours, 
        negative_behaviours, initial_status, first_line, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        partnerId,
        scenarioId,
        data.name || '',
        data.age || 30,
        data.position || '',
        data.career_length || '',
        data.tenure || '',
        data.bio || '',
        data.hidden_info || '',
        data.verbal_language_styles || '',
        data.non_verbal_language_styles || '',
        JSON.stringify(data.key_behaviours || []),
        JSON.stringify(data.negative_behaviours || []),
        JSON.stringify(data.initial_status || { trust_level: 3, emotional_state: '中立', concerns: [] }),
        data.first_line || '',
        now,
        now
      ]
    );

    return partnerId;
  }

  /**
   * 更新场景
   */
  async updateScenario(id: string, data: Partial<ManasimScenario>): Promise<void> {
    const existing = await db.get<ManasimScenarioRow>(
      'SELECT * FROM manasim_scenarios WHERE id = ?',
      [id]
    );

    if (!existing) {
      throw new Error(`场景 ${id} 不存在`);
    }

    const now = new Date().toISOString();
    const updates: string[] = [];
    const values: any[] = [];

    if (data.task_title !== undefined) {
      updates.push('task_title = ?');
      values.push(data.task_title);
    }
    if (data.background !== undefined) {
      updates.push('background = ?');
      values.push(data.background);
    }
    if (data.background_thirdperson !== undefined) {
      updates.push('background_thirdperson = ?');
      values.push(data.background_thirdperson);
    }
    if (data.learner_goal !== undefined) {
      updates.push('learner_goal = ?');
      values.push(data.learner_goal);
    }
    if (data.key_strategies !== undefined) {
      updates.push('key_strategies = ?');
      // 确保 key_strategies 是字符串
      let ks = data.key_strategies;
      if (Array.isArray(ks)) {
        ks = ks.join('\n');
      } else if (typeof ks === 'object' && ks !== null) {
        ks = JSON.stringify(ks, null, 2);
      }
      values.push(ks);
    }
    if (data.key_points !== undefined) {
      updates.push('key_points = ?');
      values.push(data.key_points);
    }
    if (data.ai_partner_intro !== undefined) {
      updates.push('ai_partner_intro = ?');
      values.push(data.ai_partner_intro);
    }
    if (data.tmip_definition !== undefined) {
      updates.push('tmip_definition = ?');
      values.push(data.tmip_definition ? JSON.stringify(data.tmip_definition) : null);
    }
    if (data.tmi_mode !== undefined) {
      updates.push('tmi_mode = ?');
      values.push(data.tmi_mode);
    }
    if (data.numeric_tmi_definition !== undefined) {
      updates.push('numeric_tmi_definition = ?');
      values.push(data.numeric_tmi_definition ? JSON.stringify(data.numeric_tmi_definition) : null);
    }
    if (data.is_active !== undefined) {
      updates.push('is_active = ?');
      values.push(data.is_active ? 1 : 0);
    }
    if (data.capability_id !== undefined) {
      updates.push('capability_id = ?');
      values.push(data.capability_id);
    }

    if (updates.length > 0) {
      updates.push('updated_at = ?');
      values.push(now);
      values.push(id);

      await db.run(
        `UPDATE manasim_scenarios SET ${updates.join(', ')} WHERE id = ?`,
        values
      );
    }
  }

  /**
   * 更新陪练角色
   */
  async updatePartner(id: string, data: Partial<ManasimPartner>): Promise<void> {
    const existing = await db.get<ManasimPartnerRow>(
      'SELECT * FROM manasim_partners WHERE id = ?',
      [id]
    );

    if (!existing) {
      throw new Error(`陪练角色 ${id} 不存在`);
    }

    const now = new Date().toISOString();
    const updates: string[] = [];
    const values: any[] = [];

    if (data.name !== undefined) {
      updates.push('name = ?');
      values.push(data.name);
    }
    if (data.age !== undefined) {
      updates.push('age = ?');
      values.push(data.age);
    }
    if (data.position !== undefined) {
      updates.push('position = ?');
      values.push(data.position);
    }
    if (data.bio !== undefined) {
      updates.push('bio = ?');
      values.push(data.bio);
    }
    if (data.key_behaviours !== undefined) {
      updates.push('key_behaviours = ?');
      values.push(JSON.stringify(data.key_behaviours));
    }
    if (data.negative_behaviours !== undefined) {
      updates.push('negative_behaviours = ?');
      values.push(JSON.stringify(data.negative_behaviours));
    }
    if (data.initial_status !== undefined) {
      updates.push('initial_status = ?');
      values.push(JSON.stringify(data.initial_status));
    }
    if (data.career_length !== undefined) {
      updates.push('career_length = ?');
      values.push(data.career_length);
    }
    if (data.tenure !== undefined) {
      updates.push('tenure = ?');
      values.push(data.tenure);
    }
    if (data.hidden_info !== undefined) {
      updates.push('hidden_info = ?');
      values.push(data.hidden_info);
    }
    if (data.verbal_language_styles !== undefined) {
      updates.push('verbal_language_styles = ?');
      values.push(data.verbal_language_styles);
    }
    if (data.non_verbal_language_styles !== undefined) {
      updates.push('non_verbal_language_styles = ?');
      values.push(data.non_verbal_language_styles);
    }
    if (data.first_line !== undefined) {
      updates.push('first_line = ?');
      values.push(data.first_line);
    }

    if (updates.length > 0) {
      updates.push('updated_at = ?');
      values.push(now);
      values.push(id);

      await db.run(
        `UPDATE manasim_partners SET ${updates.join(', ')} WHERE id = ?`,
        values
      );
    }
  }

  /**
   * 删除场景（级联删除陪练角色）
   */
  async deleteScenario(id: string): Promise<void> {
    const existing = await db.get<ManasimScenarioRow>(
      'SELECT * FROM manasim_scenarios WHERE id = ?',
      [id]
    );

    if (!existing) {
      throw new Error(`场景 ${id} 不存在`);
    }

    await db.run('DELETE FROM manasim_scenarios WHERE id = ?', [id]);
  }

  /**
   * 映射数据库行到场景对象
   */
  private mapRowToScenario(row: ManasimScenarioRow): ManasimScenario {
    // 解析 TMIP 定义（语义式）
    let tmipDefinition: TMIPDefinition | undefined;
    if (row.tmip_definition) {
      try {
        tmipDefinition = JSON.parse(row.tmip_definition);
      } catch {
        console.error('[ManaSim] 解析 TMIP 定义失败:', row.id);
      }
    }

    // 解析数值式 TMI 定义
    let numericTmiDefinition: NumericTMIDefinition | undefined;
    if (row.numeric_tmi_definition) {
      try {
        numericTmiDefinition = JSON.parse(row.numeric_tmi_definition);
      } catch {
        console.error('[ManaSim] 解析数值式 TMI 定义失败:', row.id);
      }
    }

    const scenario: ManasimScenario = {
      id: row.id,
      task_title: row.task_title,
      background: row.background,
      background_thirdperson: row.background_thirdperson,
      learner_goal: row.learner_goal,
      key_strategies: row.key_strategies || '',
      key_points: row.key_points || '',
      ai_partner_intro: row.ai_partner_intro || '',
      tmi_mode: (row.tmi_mode as TMIMode) || 'semantic',
      capability_id: row.capability_id || null,
      is_active: Boolean(row.is_active),
      created_at: new Date(row.created_at),
      updated_at: new Date(row.updated_at)
    };

    // 只有有值时才添加 tmip_definition
    if (tmipDefinition) {
      scenario.tmip_definition = tmipDefinition;
    }

    // 只有有值时才添加 numeric_tmi_definition
    if (numericTmiDefinition) {
      scenario.numeric_tmi_definition = numericTmiDefinition;
    }

    return scenario;
  }

  /**
   * 映射数据库行到陪练角色对象
   */
  private mapRowToPartner(row: ManasimPartnerRow): ManasimPartner {
    let keyBehaviours: PositiveKeyBehavior[] = [];
    let negativeBehaviours: NegativeKeyBehavior[] = [];
    let initialStatus: ManasimInitialStatus = {
      trust_level: 3,
      emotional_state: '中立',
      concerns: []
    };

    try {
      keyBehaviours = JSON.parse(row.key_behaviours);
    } catch {
      // 解析失败使用空数组
    }

    try {
      negativeBehaviours = JSON.parse(row.negative_behaviours);
    } catch {
      // 解析失败使用空数组
    }

    try {
      initialStatus = JSON.parse(row.initial_status);
    } catch {
      // 解析失败使用默认值
    }

    return {
      id: row.id,
      scenario_id: row.scenario_id,
      name: row.name,
      age: row.age,
      position: row.position || '',
      career_length: row.career_length || '',
      tenure: row.tenure || '',
      bio: row.bio,
      hidden_info: row.hidden_info || '',
      verbal_language_styles: row.verbal_language_styles || '',
      non_verbal_language_styles: row.non_verbal_language_styles || '',
      key_behaviours: keyBehaviours,
      negative_behaviours: negativeBehaviours,
      initial_status: initialStatus,
      first_line: row.first_line || '',
      created_at: new Date(row.created_at),
      updated_at: new Date(row.updated_at)
    };
  }

  /**
   * 从文本描述智能生成场景配置
   * 🆕 支持生成 TMI 数值式定义和子能力关联
   */
  async generateScenarioFromText(userInput: string, model?: string): Promise<{
    scenario: Partial<ManasimScenario>;
    partner: Partial<ManasimPartner>;
    numeric_tmi_definition?: NumericTMIDefinition;
    sub_capabilities?: { id: string; name: string; weight: number }[];
  }> {
    console.log('[ManaSim] 开始智能生成场景，输入长度:', userInput.length);

    // 获取模型配置
    const actualModel = model || await systemSettingsService.getDefaultModel();

    // 🆕 获取所有子能力列表，格式化为 AI 可读格式
    const allSubCapabilities = await manasimCapabilityService.getAllSubCapabilities();
    const subCapabilitiesListStr = allSubCapabilities
      .map(sc => `- ID: ${sc.id}, 名称: ${sc.name}`)
      .join('\n');
    console.log('[ManaSim] 子能力列表:', allSubCapabilities.length, '个');

    // 获取场景生成提示词
    const prompt = await manasimPromptService.getPromptByType('scenario_generator');
    const renderedPrompt = manasimPromptService.renderPrompt(prompt.template, {
      user_input: userInput,
      sub_capabilities_list: subCapabilitiesListStr
    });

    // 调用 AI
    const client = openaiService.getClient(actualModel);
    const request = {
      model: actualModel,
      messages: [
        { role: 'system' as const, content: renderedPrompt },
        { role: 'user' as const, content: '请根据以上描述生成场景配置' }
      ],
      temperature: 0.7
    };
    const completion = await client.chat.completions.create(request);

    const rawResponse = completion.choices[0]?.message?.content || '';
    console.log('[ManaSim] AI 响应长度:', rawResponse.length);

    // 解析 JSON（含 TMI 数值式和子能力关联）
    const result = this.parseScenarioGeneratorResponse(rawResponse, allSubCapabilities);
    console.log('[ManaSim] 场景生成成功:', result.scenario.task_title);

    return result;
  }

  /**
   * 解析场景生成器的 AI 响应
   * 🆕 支持解析 TMI 数值式定义和子能力关联
   */
  private parseScenarioGeneratorResponse(
    rawResponse: string,
    allSubCapabilities: ManasimSubCapability[]
  ): {
    scenario: Partial<ManasimScenario>;
    partner: Partial<ManasimPartner>;
    numeric_tmi_definition?: NumericTMIDefinition;
    sub_capabilities?: { id: string; name: string; weight: number }[];
  } {
    try {
      // 尝试从 markdown 代码块中提取 JSON
      const codeBlockMatch = rawResponse.match(/```(?:json)?\s*([\s\S]*?)```/);
      let jsonStr = rawResponse;
      if (codeBlockMatch && codeBlockMatch[1]) {
        jsonStr = codeBlockMatch[1].trim();
      } else {
        // 尝试直接提取 JSON 对象
        const jsonMatch = rawResponse.match(/\{[\s\S]*\}/);
        if (jsonMatch) {
          jsonStr = jsonMatch[0];
        }
      }

      const parsed = JSON.parse(jsonStr);

      // 构建场景数据
      // 处理 key_strategies：可能是字符串、数组或对象
      let keyStrategies = parsed.scenario?.key_strategies || '';
      if (Array.isArray(keyStrategies)) {
        keyStrategies = keyStrategies.join('\n');
      } else if (typeof keyStrategies === 'object') {
        keyStrategies = JSON.stringify(keyStrategies, null, 2);
      }

      const scenario: Partial<ManasimScenario> = {
        task_title: parsed.scenario?.task_title || '未命名场景',
        background: parsed.scenario?.background || '',
        background_thirdperson: parsed.scenario?.background_thirdperson || '',
        learner_goal: parsed.scenario?.learner_goal || '',
        key_strategies: keyStrategies,
        ai_partner_intro: parsed.scenario?.ai_partner_intro || ''
      };

      // 构建陪练角色数据
      // 🔥 兼容旧 prompt 的 leader_role 和新 prompt 的 hidden_info
      const partner: Partial<ManasimPartner> = {
        name: parsed.partner?.name || '未命名角色',
        age: parsed.partner?.age || null,
        position: parsed.partner?.position || '',
        career_length: parsed.partner?.career_length || '',
        tenure: parsed.partner?.tenure || '',
        bio: parsed.partner?.bio || '',
        hidden_info: parsed.partner?.hidden_info || parsed.partner?.leader_role || '',
        verbal_language_styles: parsed.partner?.verbal_language_styles || '',
        non_verbal_language_styles: parsed.partner?.non_verbal_language_styles || '',
        initial_status: {
          trust_level: parsed.partner?.initial_status?.trust_level || 2,
          emotional_state: parsed.partner?.initial_status?.emotional_state || '警惕/观望',
          concerns: parsed.partner?.initial_status?.concerns || []
        },
        first_line: parsed.partner?.first_line || '您好，领导。',
        key_behaviours: [],
        negative_behaviours: []
      };

      // 🆕 解析 TMI 数值式定义
      let numeric_tmi_definition: NumericTMIDefinition | undefined;
      if (parsed.numeric_tmi_definition) {
        numeric_tmi_definition = {
          trust: {
            definition: parsed.numeric_tmi_definition.trust?.definition || '',
            initial_score: parsed.numeric_tmi_definition.trust?.initial_score || 3,
            increase_direction: parsed.numeric_tmi_definition.trust?.increase_direction || '',
            decrease_direction: parsed.numeric_tmi_definition.trust?.decrease_direction || '',
            score_5_criteria: parsed.numeric_tmi_definition.trust?.score_5_criteria || '',
            score_1_criteria: parsed.numeric_tmi_definition.trust?.score_1_criteria || ''
          },
          mindset: {
            definition: parsed.numeric_tmi_definition.mindset?.definition || '',
            initial_score: parsed.numeric_tmi_definition.mindset?.initial_score || 3,
            increase_direction: parsed.numeric_tmi_definition.mindset?.increase_direction || '',
            decrease_direction: parsed.numeric_tmi_definition.mindset?.decrease_direction || '',
            score_5_criteria: parsed.numeric_tmi_definition.mindset?.score_5_criteria || '',
            score_1_criteria: parsed.numeric_tmi_definition.mindset?.score_1_criteria || ''
          },
          interest: {
            definition: parsed.numeric_tmi_definition.interest?.definition || '',
            initial_score: parsed.numeric_tmi_definition.interest?.initial_score || 3,
            increase_direction: parsed.numeric_tmi_definition.interest?.increase_direction || '',
            decrease_direction: parsed.numeric_tmi_definition.interest?.decrease_direction || '',
            score_5_criteria: parsed.numeric_tmi_definition.interest?.score_5_criteria || '',
            score_1_criteria: parsed.numeric_tmi_definition.interest?.score_1_criteria || ''
          }
        };
        console.log('[ManaSim] 解析 TMI 数值式定义成功');
      }

      // 🆕 解析子能力关联
      let sub_capabilities: { id: string; name: string; weight: number }[] | undefined;
      if (parsed.sub_capabilities && Array.isArray(parsed.sub_capabilities)) {
        // 验证子能力 ID 有效性
        const validIds = new Set(allSubCapabilities.map(sc => sc.id));
        const validSubCaps = parsed.sub_capabilities
          .filter((sc: any) => validIds.has(sc.id))
          .map((sc: any) => ({
            id: sc.id,
            name: sc.name || allSubCapabilities.find(s => s.id === sc.id)?.name || '',
            weight: typeof sc.weight === 'number' ? sc.weight : 20
          }));

        // 校验数量必须是 5 个
        if (validSubCaps.length !== 5) {
          console.warn(`[ManaSim] 子能力数量异常: ${validSubCaps.length}，期望 5 个`);
        }

        // 校验权重和必须是 100
        const totalWeight = validSubCaps.reduce((sum: number, sc: any) => sum + sc.weight, 0);
        if (totalWeight !== 100) {
          console.warn(`[ManaSim] 子能力权重和异常: ${totalWeight}，期望 100，将进行归一化`);
          // 归一化权重
          if (totalWeight > 0) {
            validSubCaps.forEach((sc: any) => {
              sc.weight = Math.round((sc.weight / totalWeight) * 100);
            });
            // 修正舍入误差
            const newTotal = validSubCaps.reduce((sum: number, sc: any) => sum + sc.weight, 0);
            if (newTotal !== 100 && validSubCaps.length > 0) {
              validSubCaps[0].weight += (100 - newTotal);
            }
          }
        }

        sub_capabilities = validSubCaps;
        console.log('[ManaSim] 解析子能力关联成功:', validSubCaps.length, '个');
      }

      // 构建返回对象，只包含有值的属性
      const result: {
        scenario: Partial<ManasimScenario>;
        partner: Partial<ManasimPartner>;
        numeric_tmi_definition?: NumericTMIDefinition;
        sub_capabilities?: { id: string; name: string; weight: number }[];
      } = { scenario, partner };
      
      if (numeric_tmi_definition) {
        result.numeric_tmi_definition = numeric_tmi_definition;
      }
      if (sub_capabilities && sub_capabilities.length > 0) {
        result.sub_capabilities = sub_capabilities;
      }
      
      return result;
    } catch (error) {
      console.error('[ManaSim] 解析场景生成响应失败:', error);
      throw new Error('AI 响应解析失败，请重试');
    }
  }

  /**
   * 根据场景和角色描述生成 TMIP 模型定义
   */
  async generateTMIPFromScenario(
    scenarioId: string,
    model?: string
  ): Promise<{ tmip: any; rawResponse: string }> {
    // 1. 获取场景和角色信息
    const { scenario, partner } = await this.getScenarioById(scenarioId);
    
    if (!partner) {
      throw new Error('场景没有配置陪练角色，无法生成 TMIP');
    }

    // 2. 获取并渲染提示词
    const prompt = await manasimPromptService.getPromptByType('scenario_to_tmip');
    const renderedPrompt = manasimPromptService.renderPrompt(prompt.template, {
      scenario_background: `
场景标题：${scenario.task_title}

场景背景：
${scenario.background}

学员目标：${scenario.learner_goal}
`,
      partner_description: `
姓名：${partner.name}
年龄：${partner.age}岁
职位：${partner.position}
工龄：${partner.career_length || '未知'}
司龄：${partner.tenure || '未知'}

角色说明：
${partner.bio}

语言风格：${partner.verbal_language_styles || '普通'}
非语言表达：${partner.non_verbal_language_styles || '普通'}
`,
      initial_status: JSON.stringify(partner.initial_status, null, 2)
    });

    // 3. 调用 AI
    const actualModel = model || await systemSettingsService.getDefaultModel();
    console.log('[ManaSim] 生成 TMIP，使用模型:', actualModel);
    const startTime = Date.now();

    const client = openaiService.getClient(actualModel);
    const request = {
      model: actualModel,
      messages: [
        { role: 'system' as const, content: renderedPrompt },
        { role: 'user' as const, content: '请根据上述场景信息，设计该场景特有的 TMIP 心理状态模型。' }
      ],
      temperature: 0.7
    };
    const completion = await client.chat.completions.create(request);

    const rawResponse = completion.choices[0]?.message?.content || '';
    const durationMs = Date.now() - startTime;
    console.log('[ManaSim] TMIP 生成完成，响应长度:', rawResponse.length, '耗时:', durationMs, 'ms');

    // 4. 解析 JSON 响应
    const tmip = this.parseTMIPResponse(rawResponse);

    // 5. 记录审计日志
    await auditService.logAIInteraction({
      systemPrompt: renderedPrompt,
      userInput: '请根据上述场景信息，设计该场景特有的 TMIP 心理状态模型。',
      aiRawOutput: rawResponse,
      aiParsedOutput: JSON.stringify(tmip),
      modelUsed: actualModel,
      isParsingSuccessful: true,
      promptTokens: completion.usage?.prompt_tokens || 0,
      completionTokens: completion.usage?.completion_tokens || 0,
      totalTokens: completion.usage?.total_tokens || 0,
      responseTimeMs: durationMs,
      callType: 'manasim_scenario_to_tmip',
      promptId: prompt.id,
      promptName: prompt.name,
      apiRequestFull: request,      // 完整的 LLM API 请求
      apiResponseFull: completion   // 完整的 LLM API 响应
    });

    return { tmip, rawResponse };
  }

  /**
   * 保存场景的 TMIP 定义
   */
  async saveTMIPDefinition(scenarioId: string, tmip: TMIPDefinition): Promise<void> {
    const now = new Date().toISOString();
    await db.run(
      'UPDATE manasim_scenarios SET tmip_definition = ?, updated_at = ? WHERE id = ?',
      [JSON.stringify(tmip), now, scenarioId]
    );
    console.log('[ManaSim] TMIP 定义已保存:', scenarioId);
  }

  /**
   * 解析 TMIP 生成响应
   * 
   * 新结构：
   * {
   *   "trust": { definition, levels },
   *   "mindset": { definition, levels },
   *   "posture_patterns": { patterns: [...] }
   * }
   */
  private parseTMIPResponse(rawResponse: string): any {
    try {
      // 尝试提取 JSON 块
      const jsonMatch = rawResponse.match(/```json\s*([\s\S]*?)\s*```/);
      let jsonStr: string = jsonMatch && jsonMatch[1] ? jsonMatch[1] : rawResponse;

      // 清理可能的非 JSON 内容
      const startIdx = jsonStr.indexOf('{');
      const endIdx = jsonStr.lastIndexOf('}');
      if (startIdx !== -1 && endIdx !== -1) {
        jsonStr = jsonStr.substring(startIdx, endIdx + 1);
      }

      // 修复常见的 JSON 格式问题
      // 1. 替换中文引号为英文引号
      jsonStr = jsonStr.replace(/[""]/g, '"');
      jsonStr = jsonStr.replace(/['']/g, "'");
      
      // 2. 修复可能的尾部逗号问题
      jsonStr = jsonStr.replace(/,\s*}/g, '}');
      jsonStr = jsonStr.replace(/,\s*]/g, ']');

      const parsed = JSON.parse(jsonStr);

      // 验证固定四维度：trust, mindset, interest, posture_patterns
      const requiredDimensions = ['trust', 'mindset', 'interest'];
      for (const dim of requiredDimensions) {
        if (!parsed[dim]) {
          throw new Error(`TMIP 缺少必需维度: ${dim}`);
        }
        if (!parsed[dim].definition || typeof parsed[dim].definition !== 'string') {
          throw new Error(`维度 ${dim} 缺少 definition`);
        }
        if (!parsed[dim].levels || !Array.isArray(parsed[dim].levels)) {
          throw new Error(`维度 ${dim} 缺少 levels 数组`);
        }
      }

      // 验证 posture_patterns
      if (!parsed.posture_patterns || !Array.isArray(parsed.posture_patterns.patterns)) {
        throw new Error('TMIP 缺少 posture_patterns.patterns 数组');
      }

      // 验证 initial_state
      if (!parsed.initial_state) {
        throw new Error('TMIP 缺少 initial_state');
      }
      const requiredInitialKeys = ['trust', 'mindset', 'interest'];
      for (const key of requiredInitialKeys) {
        if (!parsed.initial_state[key]) {
          throw new Error(`initial_state 缺少 ${key}`);
        }
        
        // 验证 initial_state 的值必须在对应维度的 levels 中
        const dimension = parsed[key];
        if (dimension && dimension.levels && Array.isArray(dimension.levels)) {
          const validLabels = dimension.levels.map((lv: any) => lv.label);
          const initialValue = parsed.initial_state[key];
          if (!validLabels.includes(initialValue)) {
            console.error(`[ManaSim] initial_state.${key} = "${initialValue}" 不在 ${key}.levels 的有效值 [${validLabels.join(', ')}] 中`);
            throw new Error(`initial_state.${key} 的值 "${initialValue}" 无效，必须是 [${validLabels.join(', ')}] 之一`);
          }
        }
      }

      console.log('[ManaSim] TMIP 解析成功，五维度齐全且 initial_state 值有效');
      console.log('[ManaSim] 初始状态:', parsed.initial_state);
      return parsed;
    } catch (error) {
      console.error('[ManaSim] 解析 TMIP 响应失败:', error);
      console.error('[ManaSim] 原始响应前500字符:', rawResponse.substring(0, 500));
      throw new Error('TMIP 生成结果解析失败，请重试');
    }
  }

  /**
   * 更新场景的能力标签
   */
  async updateScenarioCapability(scenarioId: string, capabilityId: string | null): Promise<void> {
    // 先检查场景是否存在
    const scenario = await db.get<ManasimScenarioRow>(
      'SELECT id FROM manasim_scenarios WHERE id = ?',
      [scenarioId]
    );
    if (!scenario) {
      throw new Error('场景不存在');
    }
    
    const now = new Date().toISOString();
    await db.run(
      `UPDATE manasim_scenarios SET capability_id = ?, updated_at = ? WHERE id = ?`,
      [capabilityId, now, scenarioId]
    );
  }

  // ============================================================================
  // 数值式 TMI 自动生成
  // ============================================================================

  /**
   * 根据场景信息自动生成数值式 TMI 定义
   */
  async generateNumericTMIFromScenario(
    scenarioId: string,
    model?: string
  ): Promise<{ numericTMI: NumericTMIDefinition; rawResponse: string }> {
    // 1. 获取场景和角色信息
    const { scenario, partner } = await this.getScenarioById(scenarioId);
    
    if (!partner) {
      throw new Error('场景没有配置陪练角色，无法生成数值式 TMI');
    }

    // 2. 获取并渲染提示词
    const prompt = await manasimPromptService.getPromptByType('scenario_to_numeric_tmi');
    const renderedPrompt = manasimPromptService.renderPrompt(prompt.template, {
      scenario_background: `
场景标题：${scenario.task_title}

场景背景：
${scenario.background}

学员目标：${scenario.learner_goal}
`,
      partner_description: `
姓名：${partner.name}
年龄：${partner.age}岁
职位：${partner.position}
工龄：${partner.career_length || '未知'}
司龄：${partner.tenure || '未知'}

角色说明：
${partner.bio}

语言风格：${partner.verbal_language_styles || '普通'}
非语言表达：${partner.non_verbal_language_styles || '普通'}
`,
      key_points: scenario.key_points || '无明确考点'
    });

    // 3. 调用 AI
    const actualModel = model || await systemSettingsService.getDefaultModel();
    console.log('[ManaSim] 生成数值式 TMI，使用模型:', actualModel);
    const startTime = Date.now();

    const client = openaiService.getClient(actualModel);
    const request = {
      model: actualModel,
      messages: [
        { role: 'system' as const, content: renderedPrompt },
        { role: 'user' as const, content: '请根据上述场景信息，设计该场景特有的数值式 TMI 评估标准。' }
      ],
      temperature: 0.7
    };
    const completion = await client.chat.completions.create(request);

    const rawResponse = completion.choices[0]?.message?.content || '';
    const durationMs = Date.now() - startTime;
    console.log('[ManaSim] 数值式 TMI 生成完成，响应长度:', rawResponse.length, '耗时:', durationMs, 'ms');

    // 4. 解析 JSON 响应
    const numericTMI = this.parseNumericTMIResponse(rawResponse);

    // 5. 记录审计日志
    await auditService.logAIInteraction({
      systemPrompt: renderedPrompt,
      userInput: '请根据上述场景信息，设计该场景特有的数值式 TMI 评估标准。',
      aiRawOutput: rawResponse,
      aiParsedOutput: JSON.stringify(numericTMI),
      modelUsed: actualModel,
      isParsingSuccessful: true,
      promptTokens: completion.usage?.prompt_tokens || 0,
      completionTokens: completion.usage?.completion_tokens || 0,
      totalTokens: completion.usage?.total_tokens || 0,
      responseTimeMs: durationMs,
      callType: 'manasim_scenario_to_numeric_tmi',
      promptId: prompt.id,
      promptName: prompt.name,
      apiRequestFull: request,
      apiResponseFull: completion
    });

    return { numericTMI, rawResponse };
  }

  /**
   * 解析数值式 TMI 生成响应
   */
  private parseNumericTMIResponse(rawResponse: string): NumericTMIDefinition {
    try {
      // 尝试提取 JSON 块
      const jsonMatch = rawResponse.match(/```json\s*([\s\S]*?)\s*```/);
      let jsonStr: string = jsonMatch && jsonMatch[1] ? jsonMatch[1] : rawResponse;

      // 清理可能的非 JSON 内容
      const startIdx = jsonStr.indexOf('{');
      const endIdx = jsonStr.lastIndexOf('}');
      if (startIdx !== -1 && endIdx !== -1) {
        jsonStr = jsonStr.substring(startIdx, endIdx + 1);
      }

      // 修复常见的 JSON 格式问题
      jsonStr = jsonStr.replace(/[""]/g, '"');
      jsonStr = jsonStr.replace(/['']/g, "'");
      jsonStr = jsonStr.replace(/,\s*}/g, '}');
      jsonStr = jsonStr.replace(/,\s*]/g, ']');

      const parsed = JSON.parse(jsonStr);

      // 验证必需的三维度
      const requiredDimensions = ['trust', 'mindset', 'interest'] as const;
      for (const dim of requiredDimensions) {
        if (!parsed[dim]) {
          throw new Error(`数值式 TMI 缺少必需维度: ${dim}`);
        }
        const dimData = parsed[dim];
        
        // 验证必要字段
        if (typeof dimData.initial_score !== 'number' || dimData.initial_score < 1 || dimData.initial_score > 5) {
          throw new Error(`维度 ${dim} 的 initial_score 必须是 1-5 的数字`);
        }
        if (!dimData.increase_direction || typeof dimData.increase_direction !== 'string') {
          throw new Error(`维度 ${dim} 缺少 increase_direction`);
        }
        if (!dimData.decrease_direction || typeof dimData.decrease_direction !== 'string') {
          throw new Error(`维度 ${dim} 缺少 decrease_direction`);
        }
        if (!dimData.score_5_criteria || typeof dimData.score_5_criteria !== 'string') {
          throw new Error(`维度 ${dim} 缺少 score_5_criteria`);
        }
        if (!dimData.score_1_criteria || typeof dimData.score_1_criteria !== 'string') {
          throw new Error(`维度 ${dim} 缺少 score_1_criteria`);
        }
      }

      console.log('[ManaSim] 数值式 TMI 解析成功');
      console.log('[ManaSim] 初始分数:', {
        trust: parsed.trust.initial_score,
        mindset: parsed.mindset.initial_score,
        interest: parsed.interest.initial_score
      });

      return parsed as NumericTMIDefinition;
    } catch (error) {
      console.error('[ManaSim] 解析数值式 TMI 响应失败:', error);
      console.error('[ManaSim] 原始响应前500字符:', rawResponse.substring(0, 500));
      throw new Error('数值式 TMI 生成结果解析失败，请重试');
    }
  }

  /**
   * 保存场景的数值式 TMI 定义
   */
  async saveNumericTMIDefinition(scenarioId: string, numericTMI: NumericTMIDefinition): Promise<void> {
    const now = new Date().toISOString();
    await db.run(
      'UPDATE manasim_scenarios SET numeric_tmi_definition = ?, updated_at = ? WHERE id = ?',
      [JSON.stringify(numericTMI), now, scenarioId]
    );
    console.log('[ManaSim] 数值式 TMI 定义已保存:', scenarioId);
  }

  // ============================================================================
  // 导出/导入
  // ============================================================================

  /**
   * 导出所有场景（含陪练角色）
   */
  async exportAllScenarios(): Promise<any[]> {
    const scenarios = await this.getAllScenarios();
    const result = [];

    for (const scenario of scenarios) {
      const { scenario: fullScenario, partner } = await this.getScenarioById(scenario.id);
      result.push({
        scenario: {
          task_title: fullScenario.task_title,
          background: fullScenario.background,
          background_thirdperson: fullScenario.background_thirdperson,
          learner_goal: fullScenario.learner_goal,
          key_strategies: fullScenario.key_strategies,
          key_points: fullScenario.key_points,
          ai_partner_intro: fullScenario.ai_partner_intro,
          tmip_definition: fullScenario.tmip_definition,
          tmi_mode: fullScenario.tmi_mode,
          numeric_tmi_definition: fullScenario.numeric_tmi_definition,
          is_active: fullScenario.is_active
        },
        partner: partner ? {
          name: partner.name,
          age: partner.age,
          position: partner.position,
          career_length: partner.career_length,
          tenure: partner.tenure,
          bio: partner.bio,
          hidden_info: partner.hidden_info,
          verbal_language_styles: partner.verbal_language_styles,
          non_verbal_language_styles: partner.non_verbal_language_styles,
          first_line: partner.first_line
        } : null
      });
    }

    return result;
  }

  /**
   * 导入场景（同名覆盖）
   */
  async importScenarios(data: any[]): Promise<{ imported: number; updated: number; errors?: string[] }> {
    console.log('[ManaSim 导入] 开始处理，数据条数:', data.length);
    let imported = 0;
    let updated = 0;
    const errors: string[] = [];

    for (let i = 0; i < data.length; i++) {
      try {
        const item = data[i];
        const { scenario: scenarioData, partner: partnerData } = item;
        
        console.log(`[ManaSim 导入] 处理第 ${i + 1} 条:`, scenarioData?.task_title || '无标题');
        
        if (!scenarioData?.task_title) {
          console.log(`[ManaSim 导入] 跳过第 ${i + 1} 条：无 task_title`);
          continue;
        }

        // 查找同名场景
        const existing = await db.get<ManasimScenarioRow>(
          'SELECT * FROM manasim_scenarios WHERE task_title = ?',
          [scenarioData.task_title]
        );

        if (existing) {
          console.log(`[ManaSim 导入] 更新现有场景: ${existing.id}`);
          // 更新现有场景
          await this.updateScenario(existing.id, scenarioData);
          
          // 更新陪练角色
          if (partnerData) {
            const existingPartner = await db.get<ManasimPartnerRow>(
              'SELECT * FROM manasim_partners WHERE scenario_id = ?',
              [existing.id]
            );
            if (existingPartner) {
              console.log(`[ManaSim 导入] 更新陪练角色: ${existingPartner.id}`);
              await this.updatePartner(existingPartner.id, partnerData);
            }
          }
          updated++;
        } else {
          console.log(`[ManaSim 导入] 创建新场景: ${scenarioData.task_title}`);
          // 创建新场景
          await this.createScenario(scenarioData, partnerData);
          imported++;
        }
      } catch (err: any) {
        const errMsg = `第 ${i + 1} 条导入失败: ${err.message}`;
        console.error(`[ManaSim 导入] ${errMsg}`, err.stack);
        errors.push(errMsg);
      }
    }

    console.log(`[ManaSim 导入] 完成：新增 ${imported}，更新 ${updated}，错误 ${errors.length}`);
    const result: { imported: number; updated: number; errors?: string[] } = { imported, updated };
    if (errors.length > 0) {
      result.errors = errors;
    }
    return result;
  }
}

export const manasimScenarioService = new ManasimScenarioService();










