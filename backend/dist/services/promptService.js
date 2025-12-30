"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.promptService = void 0;
const uuid_1 = require("uuid");
const database_1 = require("../models/database");
const variableService_1 = require("./variableService");
const errorHandler_1 = require("../middleware/errorHandler");
class PromptService {
    async getAllPrompts() {
        const rows = await database_1.db.all('SELECT * FROM prompts ORDER BY category, name');
        return rows.map(this.mapRowToPrompt);
    }
    async getPromptById(id) {
        const row = await database_1.db.get('SELECT * FROM prompts WHERE id = ?', [id]);
        if (!row) {
            throw new errorHandler_1.NotFoundError('提示词不存在', { promptId: id });
        }
        return this.mapRowToPrompt(row);
    }
    async getPromptByName(name) {
        const row = await database_1.db.get('SELECT * FROM prompts WHERE name = ? AND is_active = 1', [name]);
        if (!row) {
            throw new errorHandler_1.NotFoundError('提示词不存在或未激活', { promptName: name });
        }
        return this.mapRowToPrompt(row);
    }
    async getActivePromptByCategory(category) {
        const row = await database_1.db.get('SELECT * FROM prompts WHERE category = ? AND is_active = 1 ORDER BY version DESC LIMIT 1', [category]);
        return row ? this.mapRowToPrompt(row) : null;
    }
    async getActivePromptByName(name) {
        const row = await database_1.db.get('SELECT * FROM prompts WHERE name = ? AND is_active = 1 ORDER BY version DESC LIMIT 1', [name]);
        return row ? this.mapRowToPrompt(row) : null;
    }
    async createPrompt(promptData) {
        const id = (0, uuid_1.v4)();
        const now = new Date().toISOString();
        const variables = JSON.stringify(promptData.variables || []);
        await database_1.db.run('UPDATE prompts SET is_active = 0 WHERE category = ?', [promptData.category]);
        await database_1.db.run(`INSERT INTO prompts (id, name, category, template, version, is_active, variables, created_at, updated_at)
       VALUES (?, ?, ?, ?, 1, 1, ?, ?, ?)`, [id, promptData.name, promptData.category, promptData.template, variables, now, now]);
        return this.getPromptById(id);
    }
    async updatePrompt(id, promptData) {
        await this.getPromptById(id);
        const now = new Date().toISOString();
        const updates = [];
        const values = [];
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
        await database_1.db.run(`UPDATE prompts SET ${updates.join(', ')} WHERE id = ?`, values);
        return this.getPromptById(id);
    }
    async deletePrompt(id) {
        await this.getPromptById(id);
        await database_1.db.run('DELETE FROM prompts WHERE id = ?', [id]);
    }
    async activatePrompt(id) {
        const prompt = await this.getPromptById(id);
        await database_1.db.run('UPDATE prompts SET is_active = 0 WHERE category = ? AND id != ?', [prompt.category, id]);
        await database_1.db.run('UPDATE prompts SET is_active = 1, updated_at = ? WHERE id = ?', [new Date().toISOString(), id]);
        return this.getPromptById(id);
    }
    async getPromptVersions(name) {
        const rows = await database_1.db.all('SELECT * FROM prompts WHERE name = ? ORDER BY version DESC', [name]);
        return rows.map(this.mapRowToPrompt);
    }
    async getVersionStats() {
        const rows = await database_1.db.all(`SELECT 
         name, 
         category,
         COUNT(*) as versions,
         MAX(CASE WHEN is_active = 1 THEN version END) as active_version
       FROM prompts 
       GROUP BY name, category
       ORDER BY category, name`);
        return rows;
    }
    async migrateCoachToSystem() {
        await database_1.db.run('UPDATE prompts SET is_active = 0 WHERE category = ?', ['system']);
        await database_1.db.run('UPDATE prompts SET category = ?, updated_at = ? WHERE category = ?', ['system', new Date().toISOString(), 'coach']);
    }
    async renderPrompt(category, variables) {
        const prompt = await this.getActivePromptByCategory(category);
        if (!prompt) {
            throw new errorHandler_1.NotFoundError(`没有找到激活的${category}类型提示词`);
        }
        return this.replaceVariables(prompt.template, variables);
    }
    async buildSystemPrompt(scene, role, templateId, initialPsychologicalState) {
        const systemPrompt = await this.getActivePromptByCategory('system');
        if (!systemPrompt) {
            throw new Error('系统提示词未配置');
        }
        const variables = {
            'scene.name': scene?.name || '',
            'scene.description': scene?.description || '',
        };
        if (scene?.roleInfo) {
            variables['role.info'] = scene.roleInfo;
            variables['role.name'] = '';
            variables['role.personality'] = '';
            variables['role.speaking_style'] = '';
            variables['role.background'] = '';
        }
        else if (role) {
            variables['role.name'] = role.name || '';
            variables['role.personality'] = role.personality || '';
            variables['role.speaking_style'] = role.speaking_style || '';
            variables['role.background'] = role.background || '';
            variables['role.info'] = `${role.personality} ${role.speaking_style} ${role.background}`.trim();
        }
        else {
            variables['role.name'] = '';
            variables['role.personality'] = '';
            variables['role.speaking_style'] = '';
            variables['role.background'] = '';
            variables['role.info'] = '';
        }
        if (scene?.keyMessages) {
            variables['scene.keyMessages'] = scene.keyMessages.join('\n');
        }
        else {
            variables['scene.keyMessages'] = '';
        }
        if (scene?.objectionQA) {
            variables['scene.objectionQA'] = scene.objectionQA.map(qa => `Q: ${qa.question}\nA: ${qa.answer}`).join('\n\n');
        }
        else {
            variables['scene.objectionQA'] = '';
        }
        variables['scene.visitGoal'] = scene?.visitGoal || '';
        if (scene?.id) {
            try {
                variables['scene.content'] = await variableService_1.variableService.generateSceneContentVariable(scene.id);
            }
            catch (error) {
                console.error('生成scene.content变量失败:', error);
                variables['scene.content'] = '场景信息加载失败';
            }
        }
        else {
            variables['scene.content'] = '';
        }
        if (templateId) {
            try {
                variables['character.psychological_state'] = await variableService_1.variableService.getTemplatePsychologicalState(templateId);
            }
            catch (error) {
                console.error('获取character.psychological_state变量失败:', error);
                variables['character.psychological_state'] = '{}';
            }
        }
        else {
            variables['character.psychological_state'] = '{}';
        }
        if (scene?.id) {
            try {
                variables['scene.dialog_procedure'] = await variableService_1.variableService.getSceneDialogProcedure(scene.id);
                variables['scene.stage_details'] = await variableService_1.variableService.getSceneStageDetails(scene.id);
                variables['scene.ending_sign'] = await variableService_1.variableService.getSceneEndingSign(scene.id);
            }
            catch (error) {
                console.error('获取场景流程概述变量失败:', error);
                variables['scene.dialog_procedure'] = '流程概述加载失败';
                variables['scene.stage_details'] = '环节信息加载失败';
                variables['scene.ending_sign'] = '结束标志加载失败';
            }
        }
        else {
            variables['scene.dialog_procedure'] = '';
            variables['scene.stage_details'] = '';
            variables['scene.ending_sign'] = '';
        }
        let finalPrompt = this.replaceVariables(systemPrompt.template, variables);
        if (initialPsychologicalState) {
            console.log('🔄 使用当前心理状态替换系统提示词模板中的标签内容（支持多语言标签并存）');
            let replacedCount = 0;
            if (finalPrompt.includes('<此前的心理状态>')) {
                finalPrompt = finalPrompt.replace(/<此前的心理状态>[\s\S]*?<\/此前的心理状态>/g, `<此前的心理状态>\n${initialPsychologicalState}\n</此前的心理状态>`);
                replacedCount++;
                console.log('✅ 替换了<此前的心理状态>标签');
            }
            if (finalPrompt.includes('<你此前的认知状态>')) {
                finalPrompt = finalPrompt.replace(/<你此前的认知状态>[\s\S]*?<\/你此前的认知状态>/g, `<你此前的认知状态>\n${initialPsychologicalState}\n</你此前的认知状态>`);
                replacedCount++;
                console.log('✅ 替换了<你此前的认知状态>标签');
            }
            if (finalPrompt.includes('<角色此前心理状态>')) {
                finalPrompt = finalPrompt.replace(/<角色此前心理状态>[\s\S]*?<\/角色此前心理状态>/g, `<角色此前心理状态>\n${initialPsychologicalState}\n</角色此前心理状态>`);
                replacedCount++;
                console.log('✅ 替换了<角色此前心理状态>标签');
            }
            if (finalPrompt.includes('<当前心理状态>')) {
                finalPrompt = finalPrompt.replace(/<当前心理状态>[\s\S]*?<\/当前心理状态>/g, `<当前心理状态>\n${initialPsychologicalState}\n</当前心理状态>`);
                replacedCount++;
                console.log('✅ 替换了<当前心理状态>标签');
            }
            if (finalPrompt.includes('<Your Previous Cognitive State>')) {
                finalPrompt = finalPrompt.replace(/<Your Previous Cognitive State>[\s\S]*?<\/Your Previous Cognitive State>/g, `<Your Previous Cognitive State>\n${initialPsychologicalState}\n</Your Previous Cognitive State>`);
                replacedCount++;
                console.log('✅ 替换了<Your Previous Cognitive State>标签（英文）');
            }
            if (finalPrompt.includes('<あなたの以前の認知状態>')) {
                finalPrompt = finalPrompt.replace(/<あなたの以前の認知状態>[\s\S]*?<\/あなたの以前の認知状態>/g, `<あなたの以前の認知状態>\n${initialPsychologicalState}\n</あなたの以前の認知状態>`);
                replacedCount++;
                console.log('✅ 替換了<あなたの以前の認知状態>標籤（日文）');
            }
            if (replacedCount === 0) {
                console.warn('⚠️ 未找到任何心理状态标签可供替换');
            }
            else {
                console.log(`✅ 总共替换了 ${replacedCount} 种语言的认知状态标签`);
            }
        }
        return finalPrompt;
    }
    replaceVariables(template, variables) {
        let result = template;
        for (const [key, value] of Object.entries(variables)) {
            const regex = new RegExp(`\\$\\{${key}\\}`, 'g');
            result = result.replace(regex, String(value || ''));
        }
        return result;
    }
    replaceTemplateVariables(template, variables) {
        let result = template;
        for (const [key, value] of Object.entries(variables)) {
            const regex = new RegExp(`\\{\\{${key}\\}\\}`, 'g');
            result = result.replace(regex, String(value || ''));
        }
        return result;
    }
    mapRowToPrompt(row) {
        return {
            id: row.id,
            name: row.name,
            category: row.category,
            template: row.template,
            version: row.version,
            is_active: Boolean(row.is_active),
            variables: PromptService.parseVariables(row.variables),
            created_at: new Date(row.created_at),
            updated_at: new Date(row.updated_at)
        };
    }
    static parseVariables(variablesStr) {
        if (!variablesStr || variablesStr.trim() === '') {
            return [];
        }
        try {
            return JSON.parse(variablesStr);
        }
        catch (error) {
            console.warn('Failed to parse variables as JSON:', variablesStr);
            if (typeof variablesStr === 'string' && variablesStr.includes(',')) {
                return variablesStr.split(',').map(v => v.trim()).filter(v => v.length > 0);
            }
            if (typeof variablesStr === 'string' && variablesStr.trim().length > 0) {
                return [variablesStr.trim()];
            }
            return [];
        }
    }
    async initializeDefaultPrompts() {
        const existingPrompts = await this.getAllPrompts();
        if (existingPrompts.length > 0) {
            return;
        }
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
exports.promptService = new PromptService();
//# sourceMappingURL=promptService.js.map