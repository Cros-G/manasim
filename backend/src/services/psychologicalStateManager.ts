import { 
  PsychologicalState, 
  CustomerState, 
  PsychologicalStateUpdate,
  ConcernPoint,
  KeyObjection,
  // 保留旧类型用于向后兼容
  ProgressStatus, 
  KeyPointsUpdate 
} from '../types';

/**
 * 新的心理状态管理器 - Linus风格：简单、直接、可靠
 * 
 * 负责：
 * 1. 从system prompt初始化新的心理状态结构
 * 2. 更新客户状态（信任、关注点、异议、承诺意愿）
 * 3. 更新阶段感
 * 4. 生成下次对话的心理状态文本
 * 5. 向后兼容旧的关注点模式
 */
export class PsychologicalStateManager {

  /**
   * 从system prompt初始化心理状态
   * 支持新的客户状态结构
   */
  initializeFromPrompt(systemPrompt: string): PsychologicalState {
    console.log('=== 初始化心理状态调试 ===');
    console.log('系统提示词长度:', systemPrompt.length);
    
    try {
      // 按优先级尝试多种标签格式（向后兼容）
      let match = null;
      let tagName = '';
      let stateContent = '';
      
      // 1. 尝试 <此前的心理状态>
      match = systemPrompt.match(/<此前的心理状态>\s*([\s\S]*?)\s*<\/此前的心理状态>/i);
      if (match && match[1]) {
        tagName = '此前的心理状态';
        stateContent = match[1].trim();
      }
      
      // 2. 尝试 <你此前的认知状态>
      if (!stateContent) {
        match = systemPrompt.match(/<你此前的认知状态>\s*([\s\S]*?)\s*<\/你此前的认知状态>/i);
        if (match && match[1]) {
          tagName = '你此前的认知状态';
          stateContent = match[1].trim();
        }
      }
      
      // 3. 尝试 <角色此前心理状态>
      if (!stateContent) {
        match = systemPrompt.match(/<角色此前心理状态>\s*([\s\S]*?)\s*<\/角色此前心理状态>/i);
        if (match && match[1]) {
          tagName = '角色此前心理状态';
          stateContent = match[1].trim();
        }
      }
      
      // 4. 尝试旧标签 <当前心理状态>
      if (!stateContent) {
        match = systemPrompt.match(/<当前心理状态>\s*([\s\S]*?)\s*<\/当前心理状态>/i);
        if (match && match[1]) {
          tagName = '当前心理状态';
          stateContent = match[1].trim();
        }
      }
      
      // 如果所有标签都没找到，使用默认状态
      if (!stateContent) {
        console.warn('未找到任何心理状态标签，使用默认状态');
        console.log('系统提示词片段:', systemPrompt.substring(0, 500) + '...');
        return this.createDefaultState();
      }
      
      console.log(`✅ 找到<${tagName}>标签`);
      console.log('提取的心理状态内容长度:', stateContent.length);
      console.log('心理状态内容片段:', stateContent.substring(0, 200) + '...');
      
      // 尝试解析新的心理状态结构
      const parsedState = this.parseNewStateContent(stateContent);
      if (parsedState) {
        console.log('✅ 成功解析新格式心理状态');
        console.log('包含字段:', Object.keys(parsedState));
        if (parsedState.customerState) {
          console.log('customerState字段:', Object.keys(parsedState.customerState));
          console.log('concernPoints数量:', parsedState.customerState.concernPoints?.length || 0);
          console.log('keyObjections数量:', parsedState.customerState.keyObjections?.length || 0);
        }
        return parsedState;
      }
      
      // 如果解析失败，尝试解析旧格式（向后兼容）
      const legacyState = this.parseRawJsonContent(stateContent);
      console.log('使用旧格式心理状态，包含字段数量:', Object.keys(legacyState).length);
      return legacyState;

    } catch (error) {
      console.error('初始化心理状态失败:', error);
      console.log('返回默认状态');
      return this.createDefaultState();
    } finally {
      console.log('=======================================');
    }
  }

  /**
   * 创建默认的新心理状态结构
   */
  private createDefaultState(): PsychologicalState {
    return {
      stage: {
        currentStage: 'opening',
        why_current_stage: '',
        principles: ''
      },
      customerState: {
        trust: {
          score: 0,
          progressSummary: ''
        },
        concernPoints: [],
        keyObjections: [],
        commitment: {
          willingnessStatus: '',
          briefing: ''
        }
      }
    };
  }

  /**
   * 解析新的心理状态内容（增强解析能力）
   */
  private parseNewStateContent(content: string): PsychologicalState | null {
    try {
      console.log('尝试解析新格式心理状态，内容前100字符:', content.substring(0, 100));
      
      // 清理内容：移除注释和多余空格
      let cleanContent = content
        .replace(/\/\/.*$/gm, '') // 移除单行注释
        .replace(/\/\*[\s\S]*?\*\//g, '') // 移除多行注释
        .trim();
      
      console.log('清理后内容前100字符:', cleanContent.substring(0, 100));
      
      // 尝试直接解析为新的心理状态结构
      const parsed = JSON.parse(cleanContent);
      console.log('JSON解析成功，顶级字段:', Object.keys(parsed));
      
      // 验证是否为新格式（优先检查 stage 对象）
      if (parsed.stage && parsed.customerState) {
        console.log('✅ 确认为新格式心理状态（带stage对象）');
        console.log('currentStage:', parsed.stage.currentStage);
        console.log('why_current_stage:', parsed.stage.why_current_stage);
        console.log('principles:', parsed.stage.principles);
        console.log('concernPoints数量:', parsed.customerState.concernPoints?.length || 0);
        console.log('keyObjections数量:', parsed.customerState.keyObjections?.length || 0);
        return parsed as PsychologicalState;
      }
      
      // 向后兼容：检查旧格式（currentStage 在顶层）
      if (parsed.currentStage && parsed.customerState) {
        console.log('✅ 检测到旧格式心理状态（currentStage在顶层），自动转换为新格式');
        const converted: PsychologicalState = {
          stage: {
            currentStage: parsed.currentStage,
            why_current_stage: '',
            principles: ''
          },
          customerState: parsed.customerState
        };
        return converted;
      }
      
      console.log('❌ 不是新格式结构');
      return null;
    } catch (error) {
      console.log('❌ JSON解析失败:', error);
      return null;
    }
  }

  /**
   * 更新心理状态 - 增量更新逻辑
   * AI返回的是需要更新的字段，应该合并到现有状态中，而不是替换
   */
  updatePsychologicalState(currentState: PsychologicalState, update: PsychologicalStateUpdate, turnNumber?: number): PsychologicalState {
    console.log('=== 增量更新心理状态 ===');
    console.log('当前完整状态:', JSON.stringify(currentState, null, 2));
    console.log('AI返回的更新字段:', JSON.stringify(update, null, 2));
    
    // 深拷贝当前状态，避免修改原对象
    const newState = JSON.parse(JSON.stringify(currentState));
    
    // 确保新状态有基本结构，但保留现有数据
    // 检测是否为 H 版（通过检查是否有 anger/demands/escalations 字段）
    const isHVariant = !!(newState.customerState?.anger || newState.customerState?.demands || (newState.customerState as any)?.escalations);
    
    if (!newState.customerState) {
      console.log('初始化customerState结构, isHVariant:', isHVariant);
      if (isHVariant) {
        // H 版初始化
        newState.customerState = {
          anger: { score: 4, progressSummary: '' },
          demands: [],
          escalations: []
        } as any;
      } else {
        // Classic 版初始化
        newState.customerState = {
          trust: { score: 0, progressSummary: '' },
          concernPoints: [],
          keyObjections: [],
          commitment: { willingnessStatus: '', briefing: '' }
        };
      }
    } else {
      console.log('保留现有customerState结构, isHVariant:', isHVariant);
      if (isHVariant) {
        console.log('现有demands数量:', (newState.customerState as any).demands?.length || 0);
        console.log('现有escalations数量:', (newState.customerState as any).escalations?.length || 0);
      } else {
        console.log('现有concernPoints数量:', newState.customerState.concernPoints?.length || 0);
        console.log('现有keyObjections数量:', newState.customerState.keyObjections?.length || 0);
      }
    }
    
    // 1. 更新阶段状态
    // 确保 stage 对象存在
    if (!newState.stage) {
      console.log('初始化stage结构');
      newState.stage = {
        currentStage: 'opening',
        why_current_stage: '',
        principles: ''
      };
    }
    
    // 处理新格式的 stage 更新
    if (update.stage) {
      console.log('更新stage对象:', JSON.stringify(update.stage));
      
      // 合并stage，确保principles是字符串
      newState.stage = {
        ...newState.stage,
        ...update.stage
      };
      
      // 确保principles始终是字符串（AI可能返回对象）
      if (newState.stage.principles && typeof newState.stage.principles !== 'string') {
        console.warn('⚠️  principles不是字符串，转换中:', typeof newState.stage.principles);
        // 如果是对象，转换为JSON字符串或提取关键信息
        if (typeof newState.stage.principles === 'object') {
          // 尝试提取对象的值并组合成字符串
          const principlesObj = newState.stage.principles as any;
          const parts: string[] = [];
          
          if (principlesObj['对方行为']) parts.push(`对方行为: ${principlesObj['对方行为']}`);
          if (principlesObj['你的定位']) parts.push(`你的定位: ${principlesObj['你的定位']}`);
          if (principlesObj['你的典型反应']) parts.push(`你的典型反应: ${principlesObj['你的典型反应']}`);
          if (principlesObj['你的行为约束']) parts.push(`你的行为约束: ${principlesObj['你的行为约束']}`);
          
          newState.stage.principles = parts.join('; ') || JSON.stringify(principlesObj);
          console.log('✅ 转换后的principles:', newState.stage.principles);
        } else {
          newState.stage.principles = String(newState.stage.principles);
        }
      }
    }
    
    // 向后兼容：处理旧格式的 currentStage 更新（AI可能返回旧格式）
    if (update.currentStage) {
      console.log('检测到旧格式currentStage更新，转换为新格式');
      console.log('更新currentStage:', newState.stage.currentStage, '->', update.currentStage);
      newState.stage.currentStage = update.currentStage;
    }
    
    // 2. 增量更新客户状态字段
    
    // 处理嵌套的customerState结构
    if (update.customerState) {
      console.log('处理嵌套的customerState更新');
      newState.customerState = this.deepMergeCustomerState(newState.customerState, update.customerState, turnNumber);
    }
    
    // 处理平铺的字段结构（AI直接返回trust, concernPoints等）
    if (update.trust) {
      console.log('增量更新trust:', newState.customerState.trust, '->', update.trust);
      newState.customerState.trust = { ...newState.customerState.trust, ...update.trust };
    }
    
    if (update.concernPoints) {
      console.log('增量更新concernPoints:', update.concernPoints.length, '个更新');
      newState.customerState.concernPoints = this.updateConcernPointsArray(
        newState.customerState.concernPoints, 
        update.concernPoints,
        turnNumber
      );
    }
    
    if (update.keyObjections) {
      console.log('增量更新keyObjections:', update.keyObjections.length, '个更新');
      newState.customerState.keyObjections = this.updateKeyObjectionsArray(
        newState.customerState.keyObjections, 
        update.keyObjections,
        turnNumber
      );
    }
    
    if (update.commitment) {
      console.log('增量更新commitment:', newState.customerState.commitment, '->', update.commitment);
      newState.customerState.commitment = { ...newState.customerState.commitment, ...update.commitment };
    }
    
    // ========== H 版字段处理（投诉/骚扰应对场景） ==========
    // 注意：这些字段只在 h 版中使用，不影响 classic 版
    const updateAny = update as any;
    const customerStateAny = newState.customerState as any;
    
    // 处理 anger（愤怒程度）
    if (updateAny.anger) {
      console.log('[H版] 增量更新anger:', customerStateAny.anger, '->', updateAny.anger);
      customerStateAny.anger = { ...customerStateAny.anger, ...updateAny.anger };
    }
    
    // 处理 demands（核心诉求）
    if (updateAny.demands && Array.isArray(updateAny.demands)) {
      console.log('[H版] 增量更新demands:', updateAny.demands.length, '个更新');
      customerStateAny.demands = this.updateDemandsArray(
        customerStateAny.demands || [], 
        updateAny.demands
      );
    }
    
    // 处理 escalations（升级话术）
    if (updateAny.escalations && Array.isArray(updateAny.escalations)) {
      console.log('[H版] 增量更新escalations:', updateAny.escalations.length, '个更新');
      customerStateAny.escalations = this.updateEscalationsArray(
        customerStateAny.escalations || [], 
        updateAny.escalations
      );
    }
    
    console.log('更新后的完整状态:', JSON.stringify(newState, null, 2));
    console.log('customerState是否存在:', !!newState.customerState);
    console.log('===============================================');
    
    return newState;
  }

  /**
   * 深度合并客户状态（支持 classic 和 h 两种版本）
   */
  private deepMergeCustomerState(current: CustomerState, update: Partial<CustomerState>, turnNumber?: number): CustomerState {
    const merged = { ...current } as any;
    const updateAny = update as any;
    
    // ========== Classic 版字段 ==========
    if (update.trust) {
      merged.trust = { ...merged.trust, ...update.trust };
    }
    
    if (update.concernPoints) {
      merged.concernPoints = this.updateConcernPointsArray(merged.concernPoints || [], update.concernPoints, turnNumber);
    }
    
    if (update.keyObjections) {
      merged.keyObjections = this.updateKeyObjectionsArray(merged.keyObjections || [], update.keyObjections, turnNumber);
    }
    
    if (update.commitment) {
      merged.commitment = { ...merged.commitment, ...update.commitment };
    }
    
    // ========== H 版字段（投诉/骚扰应对场景） ==========
    if (updateAny.anger) {
      merged.anger = { ...merged.anger, ...updateAny.anger };
    }
    
    if (updateAny.demands) {
      merged.demands = this.updateDemandsArray(merged.demands || [], updateAny.demands);
    }
    
    if (updateAny.escalations) {
      merged.escalations = this.updateEscalationsArray(merged.escalations || [], updateAny.escalations);
    }
    
    return merged;
  }

  /**
   * 增量更新关注点数组 - 按ID匹配更新
   * progressSummary 采用 append 模式：带轮次编号追加，保留完整进展历史
   */
  private updateConcernPointsArray(current: ConcernPoint[], updates: ConcernPoint[], turnNumber?: number): ConcernPoint[] {
    const result = [...current];
    
    for (const update of updates) {
      const existingIndex = result.findIndex(cp => cp.id === update.id);
      if (existingIndex >= 0 && result[existingIndex]) {
        const existing = result[existingIndex]!;
        result[existingIndex] = {
          id: existing.id,
          concern: update.concern !== undefined ? update.concern : existing.concern,
          interestPoint: update.interestPoint !== undefined ? update.interestPoint : existing.interestPoint,
          status: update.status !== undefined ? update.status : existing.status,
          progressSummary: update.progressSummary !== undefined
            ? this.appendProgressSummary(existing.progressSummary || '', update.progressSummary, turnNumber)
            : existing.progressSummary
        };
        console.log(`更新关注点 ${update.id}:`, result[existingIndex]);
      } else if (existingIndex < 0) {
        // 新关注点：如果有 turnNumber，给首条 progressSummary 也加上轮次前缀
        if (update.progressSummary && turnNumber) {
          update.progressSummary = `[Turn ${turnNumber}] ${update.progressSummary}`;
        }
        result.push(update);
        console.log(`添加新关注点 ${update.id}:`, update);
      }
    }
    
    return result;
  }

  /**
   * 增量更新异议数组 - 按ID匹配更新
   * progressSummary 采用 append 模式：带轮次编号追加，保留完整进展历史
   */
  private updateKeyObjectionsArray(current: KeyObjection[], updates: KeyObjection[], turnNumber?: number): KeyObjection[] {
    const result = [...current];
    
    for (const update of updates) {
      const existingIndex = result.findIndex(ko => ko.id === update.id);
      if (existingIndex >= 0 && result[existingIndex]) {
        const existing = result[existingIndex]!;
        result[existingIndex] = {
          id: existing.id,
          objection: update.objection !== undefined ? update.objection : existing.objection,
          solutionPath: update.solutionPath !== undefined ? update.solutionPath : existing.solutionPath,
          linkedTo: update.linkedTo !== undefined ? update.linkedTo : existing.linkedTo,
          status: update.status !== undefined ? update.status : existing.status,
          progressSummary: update.progressSummary !== undefined
            ? this.appendProgressSummary(existing.progressSummary || '', update.progressSummary, turnNumber)
            : existing.progressSummary
        };
        console.log(`更新异议 ${update.id}:`, result[existingIndex]);
      } else if (existingIndex < 0) {
        if (update.progressSummary && turnNumber) {
          update.progressSummary = `[Turn ${turnNumber}] ${update.progressSummary}`;
        }
        result.push(update);
        console.log(`添加新异议 ${update.id}:`, update);
      }
    }
    
    return result;
  }

  // ========== H 版专用方法（投诉/骚扰应对场景） ==========

  /**
   * [H版] 增量更新核心诉求数组 - 按ID匹配更新
   */
  private updateDemandsArray(current: any[], updates: any[]): any[] {
    const result = [...current];
    
    for (const update of updates) {
      const existingIndex = result.findIndex(d => d.id === update.id);
      if (existingIndex >= 0 && result[existingIndex]) {
        // 增量更新现有诉求
        const existing = result[existingIndex]!;
        result[existingIndex] = {
          id: existing.id,
          demand: update.demand !== undefined ? update.demand : existing.demand,
          status: update.status !== undefined ? update.status : existing.status,
          progressSummary: update.progressSummary !== undefined ? update.progressSummary : existing.progressSummary
        };
        console.log(`[H版] 更新诉求 ${update.id}:`, result[existingIndex]);
      } else if (existingIndex < 0) {
        // 添加新诉求
        result.push(update);
        console.log(`[H版] 添加新诉求 ${update.id}:`, update);
      }
    }
    
    return result;
  }

  /**
   * [H版] 增量更新升级话术数组 - 按ID匹配更新
   */
  private updateEscalationsArray(current: any[], updates: any[]): any[] {
    const result = [...current];
    
    for (const update of updates) {
      const existingIndex = result.findIndex(e => e.id === update.id);
      if (existingIndex >= 0 && result[existingIndex]) {
        // 增量更新现有升级话术
        const existing = result[existingIndex]!;
        result[existingIndex] = {
          id: existing.id,
          tactic: update.tactic !== undefined ? update.tactic : existing.tactic,
          status: update.status !== undefined ? update.status : existing.status,
          progressSummary: update.progressSummary !== undefined ? update.progressSummary : existing.progressSummary
        };
        console.log(`[H版] 更新升级话术 ${update.id}:`, result[existingIndex]);
      } else if (existingIndex < 0) {
        // 添加新升级话术
        result.push(update);
        console.log(`[H版] 添加新升级话术 ${update.id}:`, update);
      }
    }
    
    return result;
  }



  /**
   * 生成心理状态文本（用于注入system prompt）
   */
  generateStateText(state: PsychologicalState): string {
    // 如果是新格式（带 stage 对象），生成新的文本格式
    if (state.stage && state.customerState) {
      return JSON.stringify(state, null, 2);
    }
    
    // 向后兼容：如果是旧格式（currentStage 在顶层），也生成JSON
    if (state.currentStage && state.customerState) {
      return JSON.stringify(state, null, 2);
    }
    
    // 如果是旧格式，使用旧的生成逻辑（向后兼容）
    return this.generateLegacyStateText(state);
  }

  /**
   * 生成旧格式的状态文本（向后兼容）
   */
  private generateLegacyStateText(state: PsychologicalState): string {
    try {
      return JSON.stringify(state, null, 2);
    } catch (error) {
      console.error('生成状态文本失败:', error);
      return '{}';
    }
  }

  /**
   * Markdown 完整视图 — 保留 interestPoint / solutionPath / linkedTo
   * 供 Facilitator / State Updater 使用
   */
  serializeMarkdownFull(state: any): string {
    if (!state) return '(empty)';
    const lines: string[] = [];

    // 阶段
    const stg = state.stage;
    if (stg) {
      lines.push(`阶段：${stg.currentStage || state.currentStage || '?'}`);
      if (stg.why_current_stage) lines.push(`- 说明：${stg.why_current_stage}`);
      lines.push('');
    } else if (state.currentStage) {
      lines.push(`阶段：${state.currentStage}`);
      lines.push('');
    }

    // customerState
    const cs = state.customerState || state;
    if (cs.anger) { this.appendHVariant(lines, cs, true); return lines.join('\n').trim() || '(empty)'; }

    // 关注点
    const cps: any[] = cs.concernPoints || [];
    if (cps.length) {
      lines.push('关注点：');
      for (const c of cps) {
        lines.push(`[${c.status || '?'}] ${c.id}：${c.concern || ''}`);
        const log = this.buildLogChain(c.progressSummary);
        if (log) lines.push(`- 进展：${log}`);
        const ip = Array.isArray(c.interestPoint) ? c.interestPoint.join('、') : (c.interestPoint || '');
        if (ip) lines.push(`- 兴趣点：${ip}`);
      }
      lines.push('');
    }

    // 异议
    const obs: any[] = cs.keyObjections || [];
    if (obs.length) {
      lines.push('异议：');
      for (const o of obs) {
        lines.push(`[${o.status || '?'}] ${o.id}：${o.objection || ''}`);
        const log = this.buildLogChain(o.progressSummary);
        if (log) lines.push(`- 进展：${log}`);
        if (Array.isArray(o.solutionPath) && o.solutionPath.length > 1) {
          // 多条语义点：逐条列出，便于 State Updater 和 Customer 逐项核查
          lines.push(`- 解决路径（请逐条判断）：`);
          o.solutionPath.forEach((point: string, idx: number) => {
            lines.push(`  ${idx + 1}. ${point}`);
          });
        } else {
          const sp = Array.isArray(o.solutionPath) ? o.solutionPath[0] || '' : (o.solutionPath || '');
          if (sp) lines.push(`- 解决路径：${sp}`);
        }
      }
      lines.push('');
    }

    // 信任度
    const t = cs.trust;
    if (t) {
      lines.push(`信任度：${t.score ?? '?'}/5`);
      const log = this.buildLogChain(t.progressSummary);
      if (log) lines.push(`- 进展：${log}`);
      lines.push('');
    }

    // 承诺意愿
    const cm = cs.commitment;
    if (cm && (cm.willingnessStatus || cm.briefing)) {
      lines.push(`承诺意愿：${cm.willingnessStatus || '(未评估)'}`);
      if (cm.briefing) lines.push(`- 说明：${cm.briefing}`);
    }

    return lines.join('\n').trim() || '(empty)';
  }

  /**
   * 简洁视图 — 只有最新进展，无兴趣点/解决路径
   */
  serializeMarkdownConcise(state: any): string {
    if (!state) return '(empty)';
    const lines: string[] = [];

    // 阶段
    const stg = state.stage;
    if (stg) {
      lines.push(`阶段：${stg.currentStage || state.currentStage || '?'}`);
      if (stg.why_current_stage) lines.push(`- 说明：${stg.why_current_stage}`);
      lines.push('');
    } else if (state.currentStage) {
      lines.push(`阶段：${state.currentStage}`);
      lines.push('');
    }

    const cs = state.customerState || state;
    if (cs.anger) { this.appendHVariant(lines, cs, false); return lines.join('\n').trim() || '(empty)'; }

    // 关注点
    const cps: any[] = cs.concernPoints || [];
    if (cps.length) {
      lines.push('关注点：');
      for (const c of cps) {
        const latest = this.normalizeTurnMarkers(this.latestSummary(c.progressSummary));
        lines.push(`[${c.status || '?'}] ${c.id}：${c.concern || ''}${latest ? ' — ' + latest : ''}`);
      }
      lines.push('');
    }

    // 异议
    const obs: any[] = cs.keyObjections || [];
    if (obs.length) {
      lines.push('异议：');
      for (const o of obs) {
        const latest = this.normalizeTurnMarkers(this.latestSummary(o.progressSummary));
        lines.push(`[${o.status || '?'}] ${o.id}：${o.objection || ''}${latest ? ' — ' + latest : ''}`);
      }
      lines.push('');
    }

    // 信任度
    const t = cs.trust;
    if (t) {
      const latest = this.normalizeTurnMarkers(this.latestSummary(t.progressSummary));
      lines.push(`信任度：${t.score ?? '?'}/5${latest ? ' — ' + latest : ''}`);
      lines.push('');
    }

    // 承诺意愿
    const cm = cs.commitment;
    if (cm && (cm.willingnessStatus || cm.briefing)) {
      lines.push(`承诺意愿：${cm.willingnessStatus || '(未评估)'}`);
      if (cm.briefing) lines.push(`- 说明：${cm.briefing}`);
    }

    return lines.join('\n').trim() || '(empty)';
  }

  /** 从多行 progressSummary 中取最后一行（最新状态） */
  private latestSummary(ps: string | undefined): string {
    if (!ps) return '';
    const parts = ps.split('\n').map(s => s.trim()).filter(Boolean);
    return parts.length > 0 ? parts[parts.length - 1]! : '';
  }

  /** [Turn N] → (TN)，避免与 status 方括号冲突 */
  private normalizeTurnMarkers(text: string): string {
    return text.replace(/\[Turn\s*(\d+)]/g, '(T$1)');
  }

  /** 完整进展链：多行 progressSummary → 箭头连接的单行，已 normalize turn markers */
  private buildLogChain(ps: string | undefined): string {
    if (!ps) return '';
    const parts = ps.split('\n').map(s => s.trim()).filter(Boolean);
    if (parts.length === 0) return '';
    return parts.map(p => this.normalizeTurnMarkers(p)).join(' → ');
  }

  private appendHVariant(lines: string[], cs: any, full: boolean): void {
    // 愤怒度
    if (cs.anger) {
      const log = full ? this.buildLogChain(cs.anger.progressSummary) : this.normalizeTurnMarkers(this.latestSummary(cs.anger.progressSummary));
      lines.push(`愤怒度：${cs.anger.score ?? '?'}/5`);
      if (log) lines.push(`- 进展：${log}`);
      lines.push('');
    }
    // 核心诉求
    const ds: any[] = cs.demands || [];
    if (ds.length) {
      lines.push('核心诉求：');
      for (const d of ds) {
        lines.push(`[${d.status || '?'}] ${d.id}：${d.demand || ''}`);
        if (full) {
          const log = this.buildLogChain(d.progressSummary);
          if (log) lines.push(`- 进展：${log}`);
        } else {
          const latest = this.normalizeTurnMarkers(this.latestSummary(d.progressSummary));
          if (latest) lines.push(`- 进展：${latest}`);
        }
      }
      lines.push('');
    }
    // 升级话术
    const es: any[] = cs.escalations || [];
    if (es.length) {
      lines.push('升级话术：');
      for (const e of es) {
        lines.push(`[${e.status || '?'}] ${e.id}：${e.tactic || ''}`);
        if (full) {
          const log = this.buildLogChain(e.progressSummary);
          if (log) lines.push(`- 进展：${log}`);
        } else {
          const latest = this.normalizeTurnMarkers(this.latestSummary(e.progressSummary));
          if (latest) lines.push(`- 进展：${latest}`);
        }
      }
    }
  }

  // ========== 向后兼容的旧方法 ==========

  /**
   * @deprecated 使用 updatePsychologicalState
   */
  updateKeyPoints(currentState: PsychologicalState, update: KeyPointsUpdate): PsychologicalState {
    console.warn('使用了废弃的 updateKeyPoints 方法，建议使用 updatePsychologicalState');
    
    // 如果是旧格式状态（既没有 stage 也没有 currentStage），使用旧逻辑
    if (!currentState.stage && !currentState.currentStage) {
      return this.legacyUpdateKeyPoints(currentState, update);
    }
    
    // 如果是新格式，转换为新的更新方式
    return currentState;
  }

  /**
   * @deprecated 使用 updatePsychologicalState
   */
  updateProgressStatus(currentState: PsychologicalState, progressStatus: ProgressStatus): PsychologicalState {
    console.warn('使用了废弃的 updateProgressStatus 方法，建议使用 updatePsychologicalState');
    
    // 如果是旧格式状态（既没有 stage 也没有 currentStage），使用旧逻辑
    if (!currentState.stage && !currentState.currentStage) {
      return { ...currentState, 当前进度感: progressStatus };
    }
    
    // 如果是新格式，可以根据进度状态映射到阶段感
    return currentState;
  }

  /**
   * 旧的关注点更新逻辑（向后兼容）
   */
  private legacyUpdateKeyPoints(currentState: PsychologicalState, update: KeyPointsUpdate): PsychologicalState {
    const newState = { ...currentState };
    const targetIndex = (parseInt(update.关注点编号 || '1') - 1).toString();
    
    if (newState[targetIndex]) {
      const existing = newState[targetIndex];
      newState[targetIndex] = {
        ...existing,
        回应程度: update.回应程度,
        回应情况总结: this.appendSummary(existing.回应情况总结 || '', update.回应情况总结 || '')
      };
    }
    
    return newState;
  }

  /**
   * 旧的解析逻辑（向后兼容）
   */
  private parseRawJsonContent(content: string): PsychologicalState {
    try {
      // 尝试直接解析为JSON
      const directParsed = JSON.parse(content);
      if (typeof directParsed === 'object') {
        return directParsed;
      }
    } catch (error) {
      // 继续尝试其他解析方式
    }
    
    // 其他解析逻辑...
    return {};
  }

  /**
   * 追加 progressSummary（append 模式）
   * 格式：[Turn N] 新进展内容
   * 多条之间用换行分隔
   */
  private appendProgressSummary(existing: string, newSummary: string, turnNumber?: number): string {
    if (!newSummary || newSummary.trim() === '') {
      return existing;
    }

    const entry = turnNumber
      ? `[Turn ${turnNumber}] ${newSummary.trim()}`
      : newSummary.trim();

    if (!existing || existing.trim() === '') {
      return entry;
    }

    return `${existing}\n${entry}`;
  }

  /**
   * 追加回应情况总结（向后兼容）
   */
  private appendSummary(existing: string, newSummary: string): string {
    if (!existing || existing.trim() === '') {
      return newSummary;
    }
    
    if (!newSummary || newSummary.trim() === '') {
      return existing;
    }

    return existing + '---\n' + newSummary;
  }

  // ========== Multi-F 信息提取 & 发散记录 累积管理 ==========

  /**
   * 将本轮信息提取结果 append 到 PsychologicalState 中
   * @param state 当前状态（会被直接修改）
   * @param turnNumber 当前轮次
   * @param newItems 本轮提取的信息项（可能为空数组）
   */
  appendExtractedInfo(
    state: PsychologicalState,
    turnNumber: number,
    newItems: Array<{ category: string; content: string; source: string }>
  ): void {
    if (!newItems || newItems.length === 0) return;

    const stateAny = state as any;
    if (!Array.isArray(stateAny.extractedInfoHistory)) {
      stateAny.extractedInfoHistory = [];
    }
    stateAny.extractedInfoHistory.push({ turn: turnNumber, items: newItems });
    console.log(`[PsychState] 追加 ${newItems.length} 条提取信息 (Turn ${turnNumber})`);
  }

  /**
   * 将本轮发散事件 append 到 PsychologicalState 中
   * 只在 hasDivergence === true 时调用，原话由调用方提供
   * @param state 当前状态（会被直接修改）
   * @param entry 已拼接好的发散记录
   */
  appendDivergenceLog(
    state: PsychologicalState,
    entry: { turn: number; userText: string; assistantText: string; direction: string; degree: string }
  ): void {
    const stateAny = state as any;
    if (!Array.isArray(stateAny.divergenceLog)) {
      stateAny.divergenceLog = [];
    }
    stateAny.divergenceLog.push(entry);
    console.log(`[PsychState] 追加发散记录 (Turn ${entry.turn}, degree: ${entry.degree})`);
  }
}

// 单例导出
export const psychologicalStateManager = new PsychologicalStateManager();