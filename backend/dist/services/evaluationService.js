"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.evaluationService = void 0;
const uuid_1 = require("uuid");
const database_1 = require("../models/database");
const systemSettingsService_1 = require("./systemSettingsService");
const promptService_1 = require("./promptService");
const openaiService_1 = require("./openaiService");
const evaluationStandardService_1 = require("./evaluationStandardService");
const auditService_1 = require("./auditService");
class EvaluationService {
    async getEvaluationsByConversation(conversationId) {
        const rows = await database_1.db.all('SELECT * FROM conversation_evaluations WHERE conversation_id = ? ORDER BY created_at DESC', [conversationId]);
        return rows.map(this.mapRowToEvaluation);
    }
    async extractConversationHistory(conversationId) {
        const messageRows = await database_1.db.all('SELECT role, content FROM messages WHERE conversation_id = ? ORDER BY timestamp ASC', [conversationId]);
        if (messageRows.length === 0) {
            return '暂无对话记录';
        }
        return messageRows.map(row => {
            const roleLabel = row.role === 'user' ? '学员' : '客户';
            return `${roleLabel}: ${row.content}`;
        }).join('\n');
    }
    async canEvaluateConversation(conversationId) {
        const messageCount = await database_1.db.get('SELECT COUNT(*) as count FROM messages WHERE conversation_id = ?', [conversationId]);
        if ((messageCount?.count || 0) < 3) {
            return false;
        }
        const activeStandard = await evaluationStandardService_1.evaluationStandardService.getActiveStandard();
        if (!activeStandard) {
            return false;
        }
        try {
            await promptService_1.promptService.getActivePromptByCategory('fact_check');
            await promptService_1.promptService.getActivePromptByCategory('skill_evaluation');
            return true;
        }
        catch (error) {
            console.warn('没有找到激活的评估提示词:', error);
            return false;
        }
    }
    async createEvaluation(request) {
        const { conversation_id, model } = request;
        console.log('🎯 开始评估对话:', conversation_id);
        const canEvaluate = await this.canEvaluateConversation(conversation_id);
        if (!canEvaluate) {
            throw new Error('无法进行评估：对话消息数量不足或没有激活的评估标准/提示词');
        }
        const evaluationModel = model || await systemSettingsService_1.systemSettingsService.getEvaluationDefaultModel();
        console.log('📊 使用评估模型:', evaluationModel);
        const conversationHistory = await this.extractConversationHistory(conversation_id);
        const scene = await this.getSceneByConversationId(conversation_id);
        if (!scene) {
            throw new Error('无法获取对话所属的场景信息');
        }
        const activeStandard = await evaluationStandardService_1.evaluationStandardService.getActiveStandard();
        if (!activeStandard) {
            throw new Error('没有激活的评估标准');
        }
        console.log('📝 Step1: 关键信息检查');
        const step1Result = await this.executeStep1FactCheck(conversationHistory, scene, evaluationModel, conversation_id);
        console.log('📊 Step2: 整体销售技巧评估');
        const step2Result = await this.executeStep2SkillEvaluation(conversationHistory, activeStandard.id, evaluationModel, conversation_id, step1Result);
        const totalScore = await this.calculateTotalScore(step2Result, activeStandard.id);
        console.log('🎯 总分:', totalScore);
        const evaluationId = (0, uuid_1.v4)();
        const now = new Date().toISOString();
        await database_1.db.run(`INSERT INTO conversation_evaluations 
       (id, conversation_id, standard_id, step1_result, step2_result, total_score, 
        step1_model, step2_model, conversation_history, created_at) 
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`, [
            evaluationId,
            conversation_id,
            activeStandard.id,
            JSON.stringify(step1Result),
            JSON.stringify(step2Result),
            totalScore,
            evaluationModel,
            evaluationModel,
            conversationHistory,
            now
        ]);
        console.log('✅ 评估完成，ID:', evaluationId);
        const evaluationRow = await database_1.db.get('SELECT * FROM conversation_evaluations WHERE id = ?', [evaluationId]);
        return this.mapRowToEvaluation(evaluationRow);
    }
    async executeStep1FactCheck(conversationHistory, scene, model, conversationId) {
        try {
            const factCheckPrompt = await promptService_1.promptService.getActivePromptByName('关键信息检查');
            if (!factCheckPrompt) {
                throw new Error('未找到激活的关键信息检查提示词');
            }
            const keyMessages = this.formatKeyMessagesForPrompt(scene.keyMessages || []);
            const objections = this.formatObjectionsForPrompt(scene.objectionQA || []);
            let renderedPrompt = factCheckPrompt.template;
            renderedPrompt = renderedPrompt.replace(/\$\{conversation\.history\}/g, conversationHistory);
            renderedPrompt = renderedPrompt.replace(/\$\{key_messages\}/g, keyMessages);
            renderedPrompt = renderedPrompt.replace(/\$\{objections\}/g, objections);
            const messages = [
                {
                    id: (0, uuid_1.v4)(),
                    conversation_id: conversationId,
                    role: 'user',
                    content: renderedPrompt,
                    timestamp: new Date()
                }
            ];
            const aiResponse = await openaiService_1.openaiService.generateResponse(undefined, undefined, messages, 0, model, '');
            const parsedResult = this.parseFactCheckResult(aiResponse);
            await auditService_1.auditService.logAIInteraction({
                conversationId: conversationId,
                userMessageId: undefined,
                aiMessageId: undefined,
                systemPrompt: renderedPrompt,
                userInput: '关键信息检查',
                aiRawOutput: aiResponse,
                aiParsedOutput: JSON.stringify(parsedResult),
                modelUsed: model,
                isParsingSuccessful: parsedResult.length > 0,
                parsingError: parsedResult.length === 0 ? '解析失败' : undefined,
                retryCount: 0,
                promptId: factCheckPrompt.id,
                promptName: factCheckPrompt.name
            });
            return parsedResult;
        }
        catch (error) {
            console.error('Step1执行失败:', error);
            throw new Error(`关键信息检查失败: ${error instanceof Error ? error.message : '未知错误'}`);
        }
    }
    async executeStep2SkillEvaluation(conversationHistory, standardId, model, conversationId, factCheckResults) {
        try {
            const skillEvalPrompt = await promptService_1.promptService.getActivePromptByName('整体销售技巧评估');
            if (!skillEvalPrompt) {
                throw new Error('未找到激活的整体销售技巧评估提示词');
            }
            const evalsMarkdown = await evaluationStandardService_1.evaluationStandardService.formatStandardForPrompt(standardId);
            const factCheckResultsJson = JSON.stringify(factCheckResults, null, 2);
            let renderedPrompt = skillEvalPrompt.template;
            renderedPrompt = renderedPrompt.replace(/\$\{conversation\.history\}/g, conversationHistory);
            renderedPrompt = renderedPrompt.replace(/\$\{evals\}/g, evalsMarkdown);
            renderedPrompt = renderedPrompt.replace(/\$\{fact_check_results\}/g, factCheckResultsJson);
            const messages = [
                {
                    id: (0, uuid_1.v4)(),
                    conversation_id: conversationId,
                    role: 'user',
                    content: renderedPrompt,
                    timestamp: new Date()
                }
            ];
            const aiResponse = await openaiService_1.openaiService.generateResponse(undefined, undefined, messages, 0, model, '');
            const parsedResult = this.parseSkillEvaluationResult(aiResponse);
            await auditService_1.auditService.logAIInteraction({
                conversationId: conversationId,
                userMessageId: undefined,
                aiMessageId: undefined,
                systemPrompt: renderedPrompt,
                userInput: '整体销售技巧评估',
                aiRawOutput: aiResponse,
                aiParsedOutput: JSON.stringify(parsedResult),
                modelUsed: model,
                isParsingSuccessful: parsedResult.length > 0,
                parsingError: parsedResult.length === 0 ? '解析失败' : undefined,
                retryCount: 0,
                promptId: skillEvalPrompt.id,
                promptName: skillEvalPrompt.name
            });
            return parsedResult;
        }
        catch (error) {
            console.error('Step2执行失败:', error);
            throw new Error(`整体销售技巧评估失败: ${error instanceof Error ? error.message : '未知错误'}`);
        }
    }
    parseFactCheckResult(aiResponse) {
        try {
            const jsonMatch = aiResponse.match(/```json\s*([\s\S]*?)\s*```/) ||
                aiResponse.match(/\[[\s\S]*\]/);
            if (!jsonMatch) {
                console.warn('未找到JSON格式的关键信息检查结果');
                return [];
            }
            const jsonStr = jsonMatch[1] || jsonMatch[0];
            const parsed = JSON.parse(jsonStr);
            if (!Array.isArray(parsed)) {
                console.warn('关键信息检查结果不是数组');
                return [];
            }
            return parsed;
        }
        catch (error) {
            console.error('解析关键信息检查结果失败:', error);
            return [];
        }
    }
    parseSkillEvaluationResult(aiResponse) {
        try {
            const jsonMatch = aiResponse.match(/```json\s*([\s\S]*?)\s*```/) ||
                aiResponse.match(/\[[\s\S]*\]/);
            if (!jsonMatch) {
                console.warn('未找到JSON格式的技巧评估结果');
                return [];
            }
            const jsonStr = jsonMatch[1] || jsonMatch[0];
            const parsed = JSON.parse(jsonStr);
            if (!Array.isArray(parsed)) {
                console.warn('技巧评估结果不是数组');
                return [];
            }
            return parsed;
        }
        catch (error) {
            console.error('解析技巧评估结果失败:', error);
            return [];
        }
    }
    async calculateTotalScore(skillEvaluationResults, standardId) {
        if (skillEvaluationResults.length === 0) {
            return 0;
        }
        const criteria = await evaluationStandardService_1.evaluationStandardService.getCriteriaByStandardId(standardId);
        const weightMap = new Map();
        criteria.forEach(c => {
            weightMap.set(c.phase_name, c.weight);
        });
        let totalWeightedScore = 0;
        let totalWeight = 0;
        for (const item of skillEvaluationResults) {
            const weight = weightMap.get(item.评估维度) || 0;
            totalWeightedScore += item.得分 * weight;
            totalWeight += weight;
        }
        if (totalWeight === 0) {
            return 0;
        }
        return Math.round((totalWeightedScore / totalWeight) * 100) / 100;
    }
    formatKeyMessagesForPrompt(keyMessages) {
        if (keyMessages.length === 0) {
            return '暂无关键信息';
        }
        if (typeof keyMessages[0] === 'string') {
            return keyMessages.map((msg, index) => {
                return `${index + 1}. ${msg}`;
            }).join('\n');
        }
        else {
            return keyMessages.map((msg, index) => {
                let text = `${index + 1}. ${msg.content}`;
                if (msg.semanticPoints && msg.semanticPoints.length > 0) {
                    text += `\n   语义点（评估时需要确认这些要点是否都传达）：\n${msg.semanticPoints.map(sp => `   - ${sp}`).join('\n')}`;
                }
                return text;
            }).join('\n\n');
        }
    }
    formatObjectionsForPrompt(objectionQA) {
        if (objectionQA.length === 0) {
            return '暂无异议处理信息';
        }
        return objectionQA.map((qa, index) => {
            let text = `${index + 1}. 异议：${qa.question}\n   解决方案：${qa.answer}`;
            if ('answerSemanticPoints' in qa && qa.answerSemanticPoints && qa.answerSemanticPoints.length > 0) {
                text += `\n   回应策略的语义点（评估时需要确认这些要点是否都体现）：\n${qa.answerSemanticPoints.map(sp => `   - ${sp}`).join('\n')}`;
            }
            return text;
        }).join('\n\n');
    }
    async getSceneByConversationId(conversationId) {
        try {
            const conversation = await database_1.db.get('SELECT task_id FROM conversations WHERE id = ?', [conversationId]);
            if (!conversation?.task_id) {
                return null;
            }
            const sceneRow = await database_1.db.get('SELECT * FROM scenes WHERE id = ?', [conversation.task_id]);
            if (!sceneRow) {
                return null;
            }
            const scene = {
                id: sceneRow.id,
                name: sceneRow.name,
                description: sceneRow.description,
                mode: sceneRow.mode,
                created_at: new Date(sceneRow.created_at),
                updated_at: new Date(sceneRow.updated_at),
                roleInfo: sceneRow.role_info,
                keyMessages: sceneRow.key_messages ? JSON.parse(sceneRow.key_messages) : [],
                objectionQA: sceneRow.objection_qa ? JSON.parse(sceneRow.objection_qa) : [],
                visitGoal: sceneRow.visit_goal
            };
            return scene;
        }
        catch (error) {
            console.error('获取场景信息失败:', error);
            return null;
        }
    }
    mapRowToEvaluation(row) {
        const evaluation = {
            id: row.id,
            conversation_id: row.conversation_id,
            conversation_history: row.conversation_history,
            created_at: new Date(row.created_at)
        };
        if (row.standard_id) {
            evaluation.standard_id = row.standard_id;
        }
        if (row.step1_result) {
            const step1Data = JSON.parse(row.step1_result);
            if (step1Data.info_delivery || step1Data.objection_handling || step1Data.overall_summary) {
                evaluation.info_delivery = step1Data.info_delivery;
                evaluation.objection_handling = step1Data.objection_handling;
                evaluation.overall_summary = step1Data.overall_summary;
            }
            else {
                evaluation.step1_result = step1Data;
            }
        }
        if (row.step2_result) {
            const step2Data = JSON.parse(row.step2_result);
            if (Array.isArray(step2Data)) {
                evaluation.general = {
                    sections: step2Data,
                    total_weight: 0,
                    weighted_score: 0
                };
            }
            else if (step2Data.sections) {
                evaluation.general = step2Data;
            }
            else {
                evaluation.step2_result = step2Data;
            }
        }
        if (row.total_score !== undefined && row.total_score !== null) {
            evaluation.total_score = row.total_score;
        }
        if (row.step1_model) {
            evaluation.step1_model = row.step1_model;
        }
        if (row.step2_model) {
            evaluation.step2_model = row.step2_model;
        }
        return evaluation;
    }
}
exports.evaluationService = new EvaluationService();
//# sourceMappingURL=evaluationService.js.map