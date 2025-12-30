"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.psychologicalStateManager = exports.PsychologicalStateManager = void 0;
class PsychologicalStateManager {
    initializeFromPrompt(systemPrompt) {
        console.log('=== 初始化心理状态调试 ===');
        console.log('系统提示词长度:', systemPrompt.length);
        try {
            let match = null;
            let tagName = '';
            let stateContent = '';
            match = systemPrompt.match(/<此前的心理状态>\s*([\s\S]*?)\s*<\/此前的心理状态>/i);
            if (match && match[1]) {
                tagName = '此前的心理状态';
                stateContent = match[1].trim();
            }
            if (!stateContent) {
                match = systemPrompt.match(/<你此前的认知状态>\s*([\s\S]*?)\s*<\/你此前的认知状态>/i);
                if (match && match[1]) {
                    tagName = '你此前的认知状态';
                    stateContent = match[1].trim();
                }
            }
            if (!stateContent) {
                match = systemPrompt.match(/<角色此前心理状态>\s*([\s\S]*?)\s*<\/角色此前心理状态>/i);
                if (match && match[1]) {
                    tagName = '角色此前心理状态';
                    stateContent = match[1].trim();
                }
            }
            if (!stateContent) {
                match = systemPrompt.match(/<当前心理状态>\s*([\s\S]*?)\s*<\/当前心理状态>/i);
                if (match && match[1]) {
                    tagName = '当前心理状态';
                    stateContent = match[1].trim();
                }
            }
            if (!stateContent) {
                console.warn('未找到任何心理状态标签，使用默认状态');
                console.log('系统提示词片段:', systemPrompt.substring(0, 500) + '...');
                return this.createDefaultState();
            }
            console.log(`✅ 找到<${tagName}>标签`);
            console.log('提取的心理状态内容长度:', stateContent.length);
            console.log('心理状态内容片段:', stateContent.substring(0, 200) + '...');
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
            const legacyState = this.parseRawJsonContent(stateContent);
            console.log('使用旧格式心理状态，包含字段数量:', Object.keys(legacyState).length);
            return legacyState;
        }
        catch (error) {
            console.error('初始化心理状态失败:', error);
            console.log('返回默认状态');
            return this.createDefaultState();
        }
        finally {
            console.log('=======================================');
        }
    }
    createDefaultState() {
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
    parseNewStateContent(content) {
        try {
            console.log('尝试解析新格式心理状态，内容前100字符:', content.substring(0, 100));
            let cleanContent = content
                .replace(/\/\/.*$/gm, '')
                .replace(/\/\*[\s\S]*?\*\//g, '')
                .trim();
            console.log('清理后内容前100字符:', cleanContent.substring(0, 100));
            const parsed = JSON.parse(cleanContent);
            console.log('JSON解析成功，顶级字段:', Object.keys(parsed));
            if (parsed.stage && parsed.customerState) {
                console.log('✅ 确认为新格式心理状态（带stage对象）');
                console.log('currentStage:', parsed.stage.currentStage);
                console.log('why_current_stage:', parsed.stage.why_current_stage);
                console.log('principles:', parsed.stage.principles);
                console.log('concernPoints数量:', parsed.customerState.concernPoints?.length || 0);
                console.log('keyObjections数量:', parsed.customerState.keyObjections?.length || 0);
                return parsed;
            }
            if (parsed.currentStage && parsed.customerState) {
                console.log('✅ 检测到旧格式心理状态（currentStage在顶层），自动转换为新格式');
                const converted = {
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
        }
        catch (error) {
            console.log('❌ JSON解析失败:', error);
            return null;
        }
    }
    updatePsychologicalState(currentState, update) {
        console.log('=== 增量更新心理状态 ===');
        console.log('当前完整状态:', JSON.stringify(currentState, null, 2));
        console.log('AI返回的更新字段:', JSON.stringify(update, null, 2));
        const newState = JSON.parse(JSON.stringify(currentState));
        const isHVariant = !!(newState.customerState?.anger || newState.customerState?.demands || newState.customerState?.escalations);
        if (!newState.customerState) {
            console.log('初始化customerState结构, isHVariant:', isHVariant);
            if (isHVariant) {
                newState.customerState = {
                    anger: { score: 4, progressSummary: '' },
                    demands: [],
                    escalations: []
                };
            }
            else {
                newState.customerState = {
                    trust: { score: 0, progressSummary: '' },
                    concernPoints: [],
                    keyObjections: [],
                    commitment: { willingnessStatus: '', briefing: '' }
                };
            }
        }
        else {
            console.log('保留现有customerState结构, isHVariant:', isHVariant);
            if (isHVariant) {
                console.log('现有demands数量:', newState.customerState.demands?.length || 0);
                console.log('现有escalations数量:', newState.customerState.escalations?.length || 0);
            }
            else {
                console.log('现有concernPoints数量:', newState.customerState.concernPoints?.length || 0);
                console.log('现有keyObjections数量:', newState.customerState.keyObjections?.length || 0);
            }
        }
        if (!newState.stage) {
            console.log('初始化stage结构');
            newState.stage = {
                currentStage: 'opening',
                why_current_stage: '',
                principles: ''
            };
        }
        if (update.stage) {
            console.log('更新stage对象:', JSON.stringify(update.stage));
            newState.stage = {
                ...newState.stage,
                ...update.stage
            };
            if (newState.stage.principles && typeof newState.stage.principles !== 'string') {
                console.warn('⚠️  principles不是字符串，转换中:', typeof newState.stage.principles);
                if (typeof newState.stage.principles === 'object') {
                    const principlesObj = newState.stage.principles;
                    const parts = [];
                    if (principlesObj['对方行为'])
                        parts.push(`对方行为: ${principlesObj['对方行为']}`);
                    if (principlesObj['你的定位'])
                        parts.push(`你的定位: ${principlesObj['你的定位']}`);
                    if (principlesObj['你的典型反应'])
                        parts.push(`你的典型反应: ${principlesObj['你的典型反应']}`);
                    if (principlesObj['你的行为约束'])
                        parts.push(`你的行为约束: ${principlesObj['你的行为约束']}`);
                    newState.stage.principles = parts.join('; ') || JSON.stringify(principlesObj);
                    console.log('✅ 转换后的principles:', newState.stage.principles);
                }
                else {
                    newState.stage.principles = String(newState.stage.principles);
                }
            }
        }
        if (update.currentStage) {
            console.log('检测到旧格式currentStage更新，转换为新格式');
            console.log('更新currentStage:', newState.stage.currentStage, '->', update.currentStage);
            newState.stage.currentStage = update.currentStage;
        }
        if (update.customerState) {
            console.log('处理嵌套的customerState更新');
            newState.customerState = this.deepMergeCustomerState(newState.customerState, update.customerState);
        }
        if (update.trust) {
            console.log('增量更新trust:', newState.customerState.trust, '->', update.trust);
            newState.customerState.trust = { ...newState.customerState.trust, ...update.trust };
        }
        if (update.concernPoints) {
            console.log('增量更新concernPoints:', update.concernPoints.length, '个更新');
            newState.customerState.concernPoints = this.updateConcernPointsArray(newState.customerState.concernPoints, update.concernPoints);
        }
        if (update.keyObjections) {
            console.log('增量更新keyObjections:', update.keyObjections.length, '个更新');
            newState.customerState.keyObjections = this.updateKeyObjectionsArray(newState.customerState.keyObjections, update.keyObjections);
        }
        if (update.commitment) {
            console.log('增量更新commitment:', newState.customerState.commitment, '->', update.commitment);
            newState.customerState.commitment = { ...newState.customerState.commitment, ...update.commitment };
        }
        const updateAny = update;
        const customerStateAny = newState.customerState;
        if (updateAny.anger) {
            console.log('[H版] 增量更新anger:', customerStateAny.anger, '->', updateAny.anger);
            customerStateAny.anger = { ...customerStateAny.anger, ...updateAny.anger };
        }
        if (updateAny.demands && Array.isArray(updateAny.demands)) {
            console.log('[H版] 增量更新demands:', updateAny.demands.length, '个更新');
            customerStateAny.demands = this.updateDemandsArray(customerStateAny.demands || [], updateAny.demands);
        }
        if (updateAny.escalations && Array.isArray(updateAny.escalations)) {
            console.log('[H版] 增量更新escalations:', updateAny.escalations.length, '个更新');
            customerStateAny.escalations = this.updateEscalationsArray(customerStateAny.escalations || [], updateAny.escalations);
        }
        console.log('更新后的完整状态:', JSON.stringify(newState, null, 2));
        console.log('customerState是否存在:', !!newState.customerState);
        console.log('===============================================');
        return newState;
    }
    deepMergeCustomerState(current, update) {
        const merged = { ...current };
        const updateAny = update;
        if (update.trust) {
            merged.trust = { ...merged.trust, ...update.trust };
        }
        if (update.concernPoints) {
            merged.concernPoints = this.updateConcernPointsArray(merged.concernPoints || [], update.concernPoints);
        }
        if (update.keyObjections) {
            merged.keyObjections = this.updateKeyObjectionsArray(merged.keyObjections || [], update.keyObjections);
        }
        if (update.commitment) {
            merged.commitment = { ...merged.commitment, ...update.commitment };
        }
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
    updateConcernPointsArray(current, updates) {
        const result = [...current];
        for (const update of updates) {
            const existingIndex = result.findIndex(cp => cp.id === update.id);
            if (existingIndex >= 0 && result[existingIndex]) {
                const existing = result[existingIndex];
                result[existingIndex] = {
                    id: existing.id,
                    concern: update.concern !== undefined ? update.concern : existing.concern,
                    interestPoint: update.interestPoint !== undefined ? update.interestPoint : existing.interestPoint,
                    status: update.status !== undefined ? update.status : existing.status,
                    progressSummary: update.progressSummary !== undefined ? update.progressSummary : existing.progressSummary
                };
                console.log(`更新关注点 ${update.id}:`, result[existingIndex]);
            }
            else if (existingIndex < 0) {
                result.push(update);
                console.log(`添加新关注点 ${update.id}:`, update);
            }
        }
        return result;
    }
    updateKeyObjectionsArray(current, updates) {
        const result = [...current];
        for (const update of updates) {
            const existingIndex = result.findIndex(ko => ko.id === update.id);
            if (existingIndex >= 0 && result[existingIndex]) {
                const existing = result[existingIndex];
                result[existingIndex] = {
                    id: existing.id,
                    objection: update.objection !== undefined ? update.objection : existing.objection,
                    solutionPath: update.solutionPath !== undefined ? update.solutionPath : existing.solutionPath,
                    linkedTo: update.linkedTo !== undefined ? update.linkedTo : existing.linkedTo,
                    status: update.status !== undefined ? update.status : existing.status,
                    progressSummary: update.progressSummary !== undefined ? update.progressSummary : existing.progressSummary
                };
                console.log(`更新异议 ${update.id}:`, result[existingIndex]);
            }
            else if (existingIndex < 0) {
                result.push(update);
                console.log(`添加新异议 ${update.id}:`, update);
            }
        }
        return result;
    }
    updateDemandsArray(current, updates) {
        const result = [...current];
        for (const update of updates) {
            const existingIndex = result.findIndex(d => d.id === update.id);
            if (existingIndex >= 0 && result[existingIndex]) {
                const existing = result[existingIndex];
                result[existingIndex] = {
                    id: existing.id,
                    demand: update.demand !== undefined ? update.demand : existing.demand,
                    status: update.status !== undefined ? update.status : existing.status,
                    progressSummary: update.progressSummary !== undefined ? update.progressSummary : existing.progressSummary
                };
                console.log(`[H版] 更新诉求 ${update.id}:`, result[existingIndex]);
            }
            else if (existingIndex < 0) {
                result.push(update);
                console.log(`[H版] 添加新诉求 ${update.id}:`, update);
            }
        }
        return result;
    }
    updateEscalationsArray(current, updates) {
        const result = [...current];
        for (const update of updates) {
            const existingIndex = result.findIndex(e => e.id === update.id);
            if (existingIndex >= 0 && result[existingIndex]) {
                const existing = result[existingIndex];
                result[existingIndex] = {
                    id: existing.id,
                    tactic: update.tactic !== undefined ? update.tactic : existing.tactic,
                    status: update.status !== undefined ? update.status : existing.status,
                    progressSummary: update.progressSummary !== undefined ? update.progressSummary : existing.progressSummary
                };
                console.log(`[H版] 更新升级话术 ${update.id}:`, result[existingIndex]);
            }
            else if (existingIndex < 0) {
                result.push(update);
                console.log(`[H版] 添加新升级话术 ${update.id}:`, update);
            }
        }
        return result;
    }
    generateStateText(state) {
        if (state.stage && state.customerState) {
            return JSON.stringify(state, null, 2);
        }
        if (state.currentStage && state.customerState) {
            return JSON.stringify(state, null, 2);
        }
        return this.generateLegacyStateText(state);
    }
    generateLegacyStateText(state) {
        try {
            return JSON.stringify(state, null, 2);
        }
        catch (error) {
            console.error('生成状态文本失败:', error);
            return '{}';
        }
    }
    updateKeyPoints(currentState, update) {
        console.warn('使用了废弃的 updateKeyPoints 方法，建议使用 updatePsychologicalState');
        if (!currentState.stage && !currentState.currentStage) {
            return this.legacyUpdateKeyPoints(currentState, update);
        }
        return currentState;
    }
    updateProgressStatus(currentState, progressStatus) {
        console.warn('使用了废弃的 updateProgressStatus 方法，建议使用 updatePsychologicalState');
        if (!currentState.stage && !currentState.currentStage) {
            return { ...currentState, 当前进度感: progressStatus };
        }
        return currentState;
    }
    legacyUpdateKeyPoints(currentState, update) {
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
    parseRawJsonContent(content) {
        try {
            const directParsed = JSON.parse(content);
            if (typeof directParsed === 'object') {
                return directParsed;
            }
        }
        catch (error) {
        }
        return {};
    }
    appendSummary(existing, newSummary) {
        if (!existing || existing.trim() === '') {
            return newSummary;
        }
        if (!newSummary || newSummary.trim() === '') {
            return existing;
        }
        return existing + '---\n' + newSummary;
    }
}
exports.PsychologicalStateManager = PsychologicalStateManager;
exports.psychologicalStateManager = new PsychologicalStateManager();
//# sourceMappingURL=psychologicalStateManager.js.map