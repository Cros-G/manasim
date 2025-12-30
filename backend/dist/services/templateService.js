"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.templateService = void 0;
const uuid_1 = require("uuid");
const database_1 = require("../models/database");
const errorHandler_1 = require("../middleware/errorHandler");
const psychologicalStateGeneratorService_1 = require("./psychologicalStateGeneratorService");
class TemplateService {
    async getAllTemplates() {
        const templateRows = await database_1.db.all('SELECT * FROM templates ORDER BY created_at DESC');
        const templates = [];
        for (const templateRow of templateRows) {
            const template = await this.buildTemplateFromRow(templateRow);
            templates.push(template);
        }
        return templates;
    }
    async getTemplateById(id) {
        const templateRow = await database_1.db.get('SELECT * FROM templates WHERE id = ?', [id]);
        if (!templateRow) {
            throw new errorHandler_1.NotFoundError('模板不存在', { templateId: id });
        }
        return this.buildTemplateFromRow(templateRow);
    }
    async createTemplate(templateData) {
        const sceneRow = await database_1.db.get('SELECT * FROM scenes WHERE id = ?', [templateData.task_id]);
        if (!sceneRow) {
            throw new errorHandler_1.NotFoundError('指定的场景不存在', { sceneId: templateData.task_id });
        }
        const roleRow = await database_1.db.get('SELECT * FROM roles WHERE id = ?', [templateData.role_id]);
        if (!roleRow) {
            throw new errorHandler_1.NotFoundError('指定的角色不存在', { roleId: templateData.role_id });
        }
        const scene = await this.buildSceneFromRow(sceneRow);
        const role = this.buildRoleFromRow(roleRow);
        let psychologicalState = null;
        try {
            psychologicalState = await psychologicalStateGeneratorService_1.psychologicalStateGeneratorService.generateWithRetry(scene, role, 3);
        }
        catch (error) {
            console.error('生成心理状态失败:', error);
            psychologicalState = null;
        }
        const templateId = (0, uuid_1.v4)();
        const now = new Date().toISOString();
        await database_1.db.run('INSERT INTO templates (id, name, task_id, role_id, description, psychological_state, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)', [templateId, templateData.name, templateData.task_id, templateData.role_id, templateData.description || null, psychologicalState, now, now]);
        return this.getTemplateById(templateId);
    }
    async updateTemplate(id, templateData) {
        const existingTemplate = await database_1.db.get('SELECT * FROM templates WHERE id = ?', [id]);
        if (!existingTemplate) {
            throw new errorHandler_1.NotFoundError('模板不存在', { templateId: id });
        }
        const sceneRow = await database_1.db.get('SELECT * FROM scenes WHERE id = ?', [templateData.task_id]);
        if (!sceneRow) {
            throw new errorHandler_1.NotFoundError('指定的场景不存在', { sceneId: templateData.task_id });
        }
        const roleRow = await database_1.db.get('SELECT * FROM roles WHERE id = ?', [templateData.role_id]);
        if (!roleRow) {
            throw new errorHandler_1.NotFoundError('指定的角色不存在', { roleId: templateData.role_id });
        }
        let psychologicalState = existingTemplate.psychological_state;
        const sceneChanged = existingTemplate.task_id !== templateData.task_id;
        const roleChanged = existingTemplate.role_id !== templateData.role_id;
        if (sceneChanged || roleChanged) {
            const scene = await this.buildSceneFromRow(sceneRow);
            const role = this.buildRoleFromRow(roleRow);
            try {
                psychologicalState = await psychologicalStateGeneratorService_1.psychologicalStateGeneratorService.generateWithRetry(scene, role, 3);
            }
            catch (error) {
                console.error('重新生成心理状态失败:', error);
            }
        }
        const now = new Date().toISOString();
        await database_1.db.run('UPDATE templates SET name = ?, task_id = ?, role_id = ?, description = ?, psychological_state = ?, updated_at = ? WHERE id = ?', [templateData.name, templateData.task_id, templateData.role_id, templateData.description || null, psychologicalState, now, id]);
        return this.getTemplateById(id);
    }
    async deleteTemplate(id) {
        const template = await database_1.db.get('SELECT * FROM templates WHERE id = ?', [id]);
        if (!template) {
            throw new errorHandler_1.NotFoundError('模板不存在', { templateId: id });
        }
        await database_1.db.run('DELETE FROM templates WHERE id = ?', [id]);
    }
    async buildTemplateFromRow(templateRow) {
        const scene = await database_1.db.get('SELECT * FROM scenes WHERE id = ?', [templateRow.task_id]);
        const role = await database_1.db.get('SELECT * FROM roles WHERE id = ?', [templateRow.role_id]);
        const template = {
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
        if (scene) {
            const sceneInfo = {
                id: scene.id,
                name: scene.name,
                phases: [],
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
    async buildSceneFromRow(sceneRow) {
        const scene = {
            id: sceneRow.id,
            name: sceneRow.name,
            description: sceneRow.description,
            mode: 'freeform',
            created_at: new Date(sceneRow.created_at),
            updated_at: new Date(sceneRow.updated_at)
        };
        switch (scene.mode) {
            case 'phases':
                const phaseRows = await database_1.db.all('SELECT * FROM scene_phases WHERE scene_id = ? ORDER BY order_index', [scene.id]);
                scene.phases = await Promise.all(phaseRows.map(async (phaseRow) => {
                    const [keySpeeches, keyBehaviors, keyQAs] = await Promise.all([
                        database_1.db.all('SELECT * FROM scene_key_speeches WHERE phase_id = ? ORDER BY order_index', [phaseRow.id]),
                        database_1.db.all('SELECT * FROM scene_key_behaviors WHERE phase_id = ? ORDER BY order_index', [phaseRow.id]),
                        database_1.db.all('SELECT * FROM scene_key_qas WHERE phase_id = ? ORDER BY order_index', [phaseRow.id])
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
                            type: row.type,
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
                const goalRows = await database_1.db.all('SELECT * FROM scene_goals WHERE scene_id = ? ORDER BY order_index', [scene.id]);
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
                const freeformRow = await database_1.db.get('SELECT * FROM scene_freeform WHERE scene_id = ?', [scene.id]);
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
    buildRoleFromRow(roleRow) {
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
exports.templateService = new TemplateService();
//# sourceMappingURL=templateService.js.map