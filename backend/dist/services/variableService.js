"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.variableService = void 0;
const database_1 = require("../models/database");
const errorHandler_1 = require("../middleware/errorHandler");
const sceneFormatterService_1 = require("./sceneFormatterService");
const sceneService_1 = require("./sceneService");
class VariableService {
    async getAllVariables() {
        const rows = await database_1.db.all('SELECT * FROM variables ORDER BY category, name');
        return rows.map(this.mapRowToVariable);
    }
    async getVariableById(id) {
        const row = await database_1.db.get('SELECT * FROM variables WHERE id = ?', [id]);
        if (!row) {
            throw new errorHandler_1.NotFoundError('变量配置不存在', { variableId: id });
        }
        return this.mapRowToVariable(row);
    }
    async updateVariable(id, data) {
        await this.getVariableById(id);
        const now = new Date().toISOString();
        const updates = [];
        const values = [];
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
        await database_1.db.run(`UPDATE variables SET ${updates.join(', ')} WHERE id = ?`, values);
        return this.getVariableById(id);
    }
    async getSampleVariables() {
        const variables = await this.getAllVariables();
        const result = {};
        for (const variable of variables) {
            result[variable.name] = variable.default_value;
        }
        return result;
    }
    async getVariablesByCategory(category) {
        const rows = await database_1.db.all('SELECT * FROM variables WHERE category = ? ORDER BY name', [category]);
        return rows.map(this.mapRowToVariable);
    }
    async getVariableByName(variableName) {
        const row = await database_1.db.get('SELECT * FROM variables WHERE name = ?', [variableName]);
        if (!row) {
            throw new errorHandler_1.NotFoundError(`变量 ${variableName} 不存在`);
        }
        return this.mapRowToVariable(row);
    }
    async generateSceneContentVariable(sceneId) {
        try {
            const scene = await sceneService_1.sceneService.getSceneById(sceneId);
            return sceneFormatterService_1.sceneFormatterService.formatSceneToYAML(scene);
        }
        catch (error) {
            console.error('生成场景内容变量失败:', error);
            return '场景信息加载失败';
        }
    }
    async getTemplatePsychologicalState(_templateId) {
        return '{}';
    }
    async generateKeyMessagesWithSemanticPoints(sceneId) {
        try {
            const scene = await sceneService_1.sceneService.getSceneById(sceneId);
            if (!scene.keyMessages || scene.keyMessages.length === 0) {
                return '无关键信息';
            }
            let result = '## 关键信息及语义点\n\n';
            const messages = scene.keyMessages;
            const firstItem = messages[0];
            if (typeof firstItem === 'object' && 'id' in firstItem) {
                messages.forEach((msg, index) => {
                    result += `### ${index + 1}. ${msg.id}\n`;
                    result += `**内容：** ${msg.content}\n\n`;
                    if (msg.semanticPoints && msg.semanticPoints.length > 0) {
                        result += `**语义点：**\n`;
                        msg.semanticPoints.forEach((point) => {
                            result += `- ${point}\n`;
                        });
                    }
                    else {
                        result += `**语义点：** 无\n`;
                    }
                    result += `\n`;
                });
            }
            else {
                messages.forEach((msg, index) => {
                    result += `### ${index + 1}. 关键信息${index + 1}\n`;
                    result += `**内容：** ${msg}\n`;
                    result += `**语义点：** 无（旧格式数据）\n\n`;
                });
            }
            return result.trim();
        }
        catch (error) {
            console.error('生成关键信息及语义点变量失败:', error);
            return '关键信息加载失败';
        }
    }
    async generateKeyMessagesWithSemanticPointsByIds(sceneId, messageIds) {
        try {
            const scene = await sceneService_1.sceneService.getSceneById(sceneId);
            if (!scene.keyMessages || scene.keyMessages.length === 0) {
                return '无关键信息';
            }
            let result = '## 关键信息及语义点\n\n';
            const messages = scene.keyMessages;
            const firstItem = messages[0];
            if (typeof firstItem === 'object' && 'id' in firstItem) {
                const filteredMessages = messages.filter(msg => messageIds.includes(msg.id));
                if (filteredMessages.length === 0) {
                    return '指定的关键信息未找到';
                }
                filteredMessages.forEach((msg, index) => {
                    result += `### ${index + 1}. ${msg.id}\n`;
                    result += `**内容：** ${msg.content}\n\n`;
                    if (msg.semanticPoints && msg.semanticPoints.length > 0) {
                        result += `**语义点：**\n`;
                        msg.semanticPoints.forEach((point) => {
                            result += `- ${point}\n`;
                        });
                    }
                    else {
                        result += `**语义点：** 无\n`;
                    }
                    result += `\n`;
                });
            }
            else {
                return await this.generateKeyMessagesWithSemanticPoints(sceneId);
            }
            return result.trim();
        }
        catch (error) {
            console.error('生成指定ID的关键信息失败:', error);
            return '关键信息加载失败';
        }
    }
    async generateObjectionsWithSemanticPoints(sceneId) {
        try {
            const scene = await sceneService_1.sceneService.getSceneById(sceneId);
            if (!scene.objectionQA || scene.objectionQA.length === 0) {
                return '无异议信息';
            }
            let result = '## 异议处理信息及语义点\n\n';
            const objections = scene.objectionQA;
            const firstItem = objections[0];
            if (typeof firstItem === 'object' && 'id' in firstItem) {
                objections.forEach((qa, index) => {
                    result += `### ${index + 1}. ${qa.id}\n`;
                    result += `**异议问题：** ${qa.question}\n\n`;
                    result += `**建议回答：** ${qa.answer}\n\n`;
                    if (qa.answerSemanticPoints && qa.answerSemanticPoints.length > 0) {
                        result += `**答案语义点：**\n`;
                        qa.answerSemanticPoints.forEach((point) => {
                            result += `- ${point}\n`;
                        });
                    }
                    else {
                        result += `**答案语义点：** 无\n`;
                    }
                    result += `\n`;
                });
            }
            else {
                objections.forEach((qa, index) => {
                    result += `### ${index + 1}. 异议${index + 1}\n`;
                    result += `**异议问题：** ${qa.question}\n\n`;
                    result += `**建议回答：** ${qa.answer}\n`;
                    result += `**答案语义点：** 无（旧格式数据）\n\n`;
                });
            }
            return result.trim();
        }
        catch (error) {
            console.error('生成异议处理信息及语义点变量失败:', error);
            return '异议信息加载失败';
        }
    }
    async generateObjectionsWithSemanticPointsByIds(sceneId, objectionIds) {
        try {
            const scene = await sceneService_1.sceneService.getSceneById(sceneId);
            if (!scene.objectionQA || scene.objectionQA.length === 0) {
                return '无异议信息';
            }
            let result = '## 异议处理信息及语义点\n\n';
            const objections = scene.objectionQA;
            const firstItem = objections[0];
            if (typeof firstItem === 'object' && 'id' in firstItem) {
                const filteredObjections = objections.filter(qa => objectionIds.includes(qa.id));
                if (filteredObjections.length === 0) {
                    return '指定的异议未找到';
                }
                filteredObjections.forEach((qa, index) => {
                    result += `### ${index + 1}. ${qa.id}\n`;
                    result += `**异议问题：** ${qa.question}\n\n`;
                    result += `**建议回答：** ${qa.answer}\n\n`;
                    if (qa.answerSemanticPoints && qa.answerSemanticPoints.length > 0) {
                        result += `**答案语义点：**\n`;
                        qa.answerSemanticPoints.forEach((point) => {
                            result += `- ${point}\n`;
                        });
                    }
                    else {
                        result += `**答案语义点：** 无\n`;
                    }
                    result += `\n`;
                });
            }
            else {
                return await this.generateObjectionsWithSemanticPoints(sceneId);
            }
            return result.trim();
        }
        catch (error) {
            console.error('生成指定ID的异议处理信息失败:', error);
            return '异议信息加载失败';
        }
    }
    async generateEvaluationStandardYaml(standardId) {
        try {
            const { evaluationStandardService } = require('./evaluationStandardService');
            const standard = await evaluationStandardService.getStandardWithSections(standardId);
            if (!standard) {
                return '评估标准不存在';
            }
            let yaml = `标准名称: ${standard.name}\n`;
            if (standard.description) {
                yaml += `标准描述: ${standard.description}\n`;
            }
            yaml += `\n环节列表:\n`;
            const sections = standard.sections || [];
            for (const section of sections) {
                yaml += `  - ${section.section_name}:\n`;
                yaml += `      类型: ${section.section_type}\n`;
                yaml += `      权重: ${(section.section_weight * 100).toFixed(0)}%\n`;
                const points = section.scoring_points || [];
                if (points.length > 0) {
                    yaml += `      评分要点:\n`;
                    for (const point of points) {
                        yaml += `        - ${point.point_name}:\n`;
                        yaml += `            权重: ${(point.point_weight * 100).toFixed(0)}%\n`;
                        if (point.point_description) {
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
        }
        catch (error) {
            console.error('生成评估标准YAML失败:', error);
            return '评估标准YAML生成失败';
        }
    }
    async getSceneDialogProcedure(sceneId) {
        try {
            const { sceneProcessOverviewService } = require('./sceneProcessOverviewService');
            const data = await sceneProcessOverviewService.getFromScene(sceneId);
            if (!data || !data.dialog_procedure) {
                return '流程概述未生成';
            }
            return data.dialog_procedure;
        }
        catch (error) {
            console.error('获取对话流程概述失败:', error);
            return '流程概述加载失败';
        }
    }
    async getSceneStageDetails(sceneId) {
        try {
            const { sceneProcessOverviewService } = require('./sceneProcessOverviewService');
            const data = await sceneProcessOverviewService.getFromScene(sceneId);
            if (!data || !data.stage_details || data.stage_details.length === 0) {
                return '环节信息未生成';
            }
            let result = '## 对话环节信息\n\n';
            data.stage_details.forEach((stage, index) => {
                const stageName = stage.stage_name || stage.环节名称;
                const stageCode = stage.stage_code || stage.环节编码;
                const stageSummary = stage.stage_summary || stage.环节概括;
                result += `### 环节${index + 1}：${stageName}\n`;
                result += `- **编码**：${stageCode}\n`;
                result += `- **概括**：${stageSummary}\n\n`;
            });
            return result.trim();
        }
        catch (error) {
            console.error('获取环节信息失败:', error);
            return '环节信息加载失败';
        }
    }
    async getSceneEndingSign(sceneId) {
        try {
            const { sceneProcessOverviewService } = require('./sceneProcessOverviewService');
            const data = await sceneProcessOverviewService.getFromScene(sceneId);
            if (!data || !data.ending_sign) {
                return '结束标志未生成';
            }
            return data.ending_sign;
        }
        catch (error) {
            console.error('获取结束标志失败:', error);
            return '结束标志加载失败';
        }
    }
    mapRowToVariable(row) {
        return {
            id: row.id,
            name: row.name,
            default_value: row.default_value || '',
            description: row.description || '',
            category: row.category,
            is_system: Boolean(row.is_system),
            created_at: new Date(row.created_at),
            updated_at: new Date(row.updated_at)
        };
    }
}
exports.variableService = new VariableService();
//# sourceMappingURL=variableService.js.map