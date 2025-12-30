"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.promptRoutes = void 0;
const express_1 = require("express");
const promptService_1 = require("../services/promptService");
const database_1 = require("../models/database");
const router = (0, express_1.Router)();
exports.promptRoutes = router;
router.get('/', async (_req, res, next) => {
    try {
        const prompts = await promptService_1.promptService.getAllPrompts();
        res.json({ data: prompts, message: '获取提示词成功' });
    }
    catch (error) {
        next(error);
    }
});
router.get('/category/:category', async (req, res, next) => {
    try {
        const { category } = req.params;
        const prompts = await promptService_1.promptService.getAllPrompts().then(all => all.filter(p => p.category === category));
        res.json({ data: prompts, message: '获取分类提示词成功' });
    }
    catch (error) {
        next(error);
    }
});
router.get('/versions/:name', async (req, res, next) => {
    try {
        const { name } = req.params;
        console.log('版本历史请求 - 原始名称:', name);
        console.log('版本历史请求 - 解码后名称:', name ? decodeURIComponent(name) : 'undefined');
        if (!name) {
            res.status(400).json({ message: '缺少提示词名称' });
            return;
        }
        const prompts = await promptService_1.promptService.getPromptVersions(decodeURIComponent(name));
        console.log('查询结果:', prompts.length, '个版本');
        res.json({ data: prompts, message: '获取版本历史成功' });
    }
    catch (error) {
        console.error('版本历史查询错误:', error);
        next(error);
    }
});
router.get('/:id', async (req, res, next) => {
    try {
        const { id } = req.params;
        if (!id) {
            res.status(400).json({ message: '缺少提示词ID' });
            return;
        }
        const prompt = await promptService_1.promptService.getPromptById(id);
        res.json({ data: prompt, message: '获取提示词成功' });
    }
    catch (error) {
        next(error);
    }
});
router.post('/', async (req, res, next) => {
    try {
        const prompt = await promptService_1.promptService.createPrompt(req.body);
        res.status(201).json({ data: prompt, message: '创建提示词成功' });
    }
    catch (error) {
        next(error);
    }
});
router.put('/:id', async (req, res, next) => {
    try {
        const { id } = req.params;
        if (!id) {
            res.status(400).json({ message: '缺少提示词ID' });
            return;
        }
        const prompt = await promptService_1.promptService.updatePrompt(id, req.body);
        res.json({ data: prompt, message: '更新提示词成功' });
    }
    catch (error) {
        next(error);
    }
});
router.delete('/:id', async (req, res, next) => {
    try {
        const { id } = req.params;
        if (!id) {
            res.status(400).json({ message: '缺少提示词ID' });
            return;
        }
        await promptService_1.promptService.deletePrompt(id);
        res.json({ message: '删除提示词成功' });
    }
    catch (error) {
        next(error);
    }
});
router.put('/:id/activate', async (req, res, next) => {
    try {
        const { id } = req.params;
        if (!id) {
            res.status(400).json({ message: '缺少提示词ID' });
            return;
        }
        const prompt = await promptService_1.promptService.activatePrompt(id);
        res.json({ data: prompt, message: '激活提示词成功' });
    }
    catch (error) {
        next(error);
    }
});
router.put('/:id/deactivate', async (req, res, next) => {
    try {
        const { id } = req.params;
        if (!id) {
            res.status(400).json({ message: '缺少提示词ID' });
            return;
        }
        const { db } = require('../models/database');
        await db.run('UPDATE prompts SET is_active = 0 WHERE id = ?', [id]);
        const prompt = await promptService_1.promptService.getPromptById(id);
        res.json({ data: prompt, message: '停用提示词成功' });
    }
    catch (error) {
        next(error);
    }
});
router.post('/preview', async (req, res, next) => {
    try {
        const { template, variables } = req.body;
        let actualVariables = variables;
        if (!actualVariables) {
            try {
                const variableMatches = template.match(/\$\{([^}]+)\}/g);
                if (variableMatches) {
                    const variableNames = variableMatches.map((match) => match.slice(2, -1));
                    actualVariables = {};
                    for (const varName of variableNames) {
                        const row = await database_1.db.get('SELECT sample_value FROM variable_configs WHERE variable_name = ?', [varName]);
                        if (row) {
                            actualVariables[varName] = row.sample_value;
                        }
                        else {
                            actualVariables[varName] = `[${varName}]`;
                        }
                    }
                }
            }
            catch (error) {
                console.warn('获取示例变量失败:', error);
                actualVariables = {};
            }
        }
        let preview = template;
        if (actualVariables) {
            Object.keys(actualVariables).forEach(key => {
                const regex = new RegExp(`\\$\\{${key}\\}`, 'g');
                preview = preview.replace(regex, actualVariables[key] || '');
            });
        }
        res.json({
            data: {
                preview,
                variables: actualVariables || {}
            },
            message: '预览生成成功'
        });
    }
    catch (error) {
        next(error);
    }
});
router.get('/:id/versions', async (req, res, next) => {
    try {
        const { id } = req.params;
        if (!id) {
            res.status(400).json({ message: '缺少提示词ID' });
            return;
        }
        const prompt = await promptService_1.promptService.getPromptById(id);
        res.json({ data: [prompt], message: '获取版本历史成功' });
    }
    catch (error) {
        next(error);
    }
});
//# sourceMappingURL=promptRoutes.js.map