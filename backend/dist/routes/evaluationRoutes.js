"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.evaluationRoutes = void 0;
const express_1 = __importDefault(require("express"));
const evaluationService_1 = require("../services/evaluationService");
const evaluationServiceV2_1 = require("../services/evaluationServiceV2");
const evaluationStandardService_1 = require("../services/evaluationStandardService");
const evaluationProgressManager_1 = require("../services/evaluationProgressManager");
const evaluationDebugController_1 = require("../controllers/evaluationDebugController");
const processOverviewController_1 = require("../controllers/processOverviewController");
const promptService_1 = require("../services/promptService");
const router = express_1.default.Router();
exports.evaluationRoutes = router;
router.get('/progress/:conversationId', async (req, res) => {
    try {
        const { conversationId } = req.params;
        const progress = evaluationProgressManager_1.evaluationProgressManager.getProgress(conversationId);
        if (!progress) {
            return res.status(404).json({
                message: '未找到评估进度'
            });
        }
        return res.json({
            data: progress,
            message: '获取评估进度成功'
        });
    }
    catch (error) {
        console.error('获取评估进度失败:', error);
        return res.status(500).json({
            message: '获取评估进度失败'
        });
    }
});
router.get('/conversation/:conversationId', async (req, res) => {
    try {
        const { conversationId } = req.params;
        const evaluations = await evaluationService_1.evaluationService.getEvaluationsByConversation(conversationId);
        return res.json({
            data: evaluations,
            message: '获取评估记录成功'
        });
    }
    catch (error) {
        console.error('获取评估记录失败:', error);
        return res.status(500).json({
            message: '获取评估记录失败'
        });
    }
});
router.get('/conversation/:conversationId/can-evaluate', async (req, res) => {
    try {
        const { conversationId } = req.params;
        const canEvaluate = await evaluationService_1.evaluationService.canEvaluateConversation(conversationId);
        return res.json({
            data: { canEvaluate },
            message: canEvaluate ? '可以进行评估' : '消息数量不足，需要至少3条消息'
        });
    }
    catch (error) {
        console.error('检查评估条件失败:', error);
        return res.status(500).json({
            message: '检查评估条件失败'
        });
    }
});
router.post('/create', async (req, res) => {
    try {
        const request = req.body;
        const evaluation = await evaluationService_1.evaluationService.createEvaluation(request);
        return res.status(201).json({
            data: evaluation,
            message: '评估创建成功'
        });
    }
    catch (error) {
        console.error('创建评估失败:', error);
        return res.status(500).json({
            message: error instanceof Error ? error.message : '创建评估失败'
        });
    }
});
router.post('/create-v2', async (req, res) => {
    try {
        const { conversationId, standardId } = req.body;
        if (!conversationId) {
            return res.status(400).json({
                message: '缺少conversationId参数'
            });
        }
        console.log(`\n🚀 [API] 收到V2评估请求: conversationId=${conversationId}, standardId=${standardId || '使用场景自带'}`);
        const evaluation = await evaluationServiceV2_1.evaluationServiceV2.executeEvaluation(conversationId, standardId);
        return res.status(201).json({
            data: evaluation,
            message: '评估创建成功（V2批量评估）'
        });
    }
    catch (error) {
        console.error('创建V2评估失败:', error);
        return res.status(500).json({
            message: error instanceof Error ? error.message : '创建评估失败'
        });
    }
});
router.post('/debug', (req, res) => {
    evaluationDebugController_1.evaluationDebugController.debugPrompt(req, res);
});
router.post('/debug/three-way', async (req, res) => {
    try {
        const { conversationId, model, variant } = req.body;
        if (!conversationId) {
            return res.status(400).json({ message: '缺少必需参数: conversationId' });
        }
        const { evaluationDebugTwoStepService } = await Promise.resolve().then(() => __importStar(require('../services/evaluationDebugTwoStepService')));
        const result = await evaluationDebugTwoStepService.executeThreeWayEvaluation({ conversationId, model, variant });
        return res.json({ data: result, message: '三路评估完成' });
    }
    catch (error) {
        console.error('❌ 三路评估失败:', error);
        return res.status(500).json({ message: error.message || '三路评估失败' });
    }
});
router.post('/debug/overall-summary', async (req, res) => {
    try {
        const { conversationId, threeWayResults, model, variant } = req.body;
        if (!conversationId) {
            res.status(400).json({ message: '缺少必需参数: conversationId' });
            return;
        }
        if (!threeWayResults) {
            res.status(400).json({ message: '缺少必需参数: threeWayResults' });
            return;
        }
        res.setHeader('Content-Type', 'text/event-stream');
        res.setHeader('Cache-Control', 'no-cache');
        res.setHeader('Connection', 'keep-alive');
        res.setHeader('X-Accel-Buffering', 'no');
        const { evaluationDebugTwoStepService } = await Promise.resolve().then(() => __importStar(require('../services/evaluationDebugTwoStepService')));
        for await (const chunk of evaluationDebugTwoStepService.generateOverallSummary({
            conversationId,
            threeWayResults,
            model,
            variant
        })) {
            res.write(`data: ${chunk}\n`);
            if (typeof res.flush === 'function') {
                res.flush();
            }
        }
        res.write(`data: ${JSON.stringify({ type: 'done' })}\n\n`);
        res.end();
    }
    catch (error) {
        console.error('❌ 生成总体报告失败:', error);
        if (!res.headersSent) {
            res.status(500).json({ message: error.message || '生成总体报告失败' });
        }
        else {
            res.write(`data: ${JSON.stringify({ type: 'error', message: error.message })}\n\n`);
            res.end();
        }
    }
});
router.get('/standards/active', async (_req, res) => {
    try {
        const standard = await evaluationStandardService_1.evaluationStandardService.getActiveStandard();
        if (!standard) {
            return res.status(404).json({
                message: '没有激活的评估标准'
            });
        }
        const criteria = await evaluationStandardService_1.evaluationStandardService.getCriteriaByStandardId(standard.id);
        return res.json({
            data: {
                standard,
                criteria
            },
            message: '获取评估标准成功'
        });
    }
    catch (error) {
        console.error('获取评估标准失败:', error);
        return res.status(500).json({
            message: '获取评估标准失败'
        });
    }
});
router.get('/standards/:standardId', async (req, res) => {
    try {
        const { standardId } = req.params;
        const result = await evaluationStandardService_1.evaluationStandardService.getStandardWithCriteria(standardId);
        if (!result) {
            return res.status(404).json({
                message: '评估标准不存在'
            });
        }
        return res.json({
            data: result,
            message: '获取评估标准成功'
        });
    }
    catch (error) {
        console.error('获取评估标准失败:', error);
        return res.status(500).json({
            message: '获取评估标准失败'
        });
    }
});
router.post('/standards/:standardId/criteria', async (req, res) => {
    try {
        const { standardId } = req.params;
        const { phase_name, evaluation_content, score_3_criteria, score_4_criteria, score_5_criteria, weight } = req.body;
        if (!phase_name || !evaluation_content || !score_3_criteria || !score_4_criteria || !score_5_criteria || weight === undefined) {
            return res.status(400).json({
                message: '缺少必填字段'
            });
        }
        if (weight < 0 || weight > 1) {
            return res.status(400).json({
                message: '权重必须在0-1之间'
            });
        }
        const criteria = await evaluationStandardService_1.evaluationStandardService.createCriteria(standardId, {
            phase_name,
            evaluation_content,
            score_3_criteria,
            score_4_criteria,
            score_5_criteria,
            weight
        });
        return res.status(201).json({
            data: criteria,
            message: '添加环节成功'
        });
    }
    catch (error) {
        console.error('添加环节失败:', error);
        return res.status(500).json({
            message: error instanceof Error ? error.message : '添加环节失败'
        });
    }
});
router.put('/standards/:standardId/criteria/reorder', async (req, res) => {
    try {
        const { updates } = req.body;
        if (!Array.isArray(updates)) {
            return res.status(400).json({
                message: '更新数据格式错误'
            });
        }
        await evaluationStandardService_1.evaluationStandardService.reorderCriteria(updates);
        return res.json({
            message: '更新排序成功'
        });
    }
    catch (error) {
        console.error('更新排序失败:', error);
        return res.status(500).json({
            message: error instanceof Error ? error.message : '更新排序失败'
        });
    }
});
router.put('/standards/:standardId/criteria/:criteriaId', async (req, res) => {
    try {
        const { criteriaId } = req.params;
        const { phase_name, evaluation_content, score_3_criteria, score_4_criteria, score_5_criteria, weight } = req.body;
        if (weight !== undefined && (weight < 0 || weight > 1)) {
            return res.status(400).json({
                message: '权重必须在0-1之间'
            });
        }
        const criteria = await evaluationStandardService_1.evaluationStandardService.updateCriteria(criteriaId, {
            phase_name,
            evaluation_content,
            score_3_criteria,
            score_4_criteria,
            score_5_criteria,
            weight
        });
        return res.json({
            data: criteria,
            message: '更新环节成功'
        });
    }
    catch (error) {
        console.error('更新环节失败:', error);
        return res.status(500).json({
            message: error instanceof Error ? error.message : '更新环节失败'
        });
    }
});
router.delete('/standards/:standardId/criteria/:criteriaId', async (req, res) => {
    try {
        const { criteriaId } = req.params;
        await evaluationStandardService_1.evaluationStandardService.deleteCriteria(criteriaId);
        return res.json({
            message: '删除环节成功'
        });
    }
    catch (error) {
        console.error('删除环节失败:', error);
        return res.status(500).json({
            message: error instanceof Error ? error.message : '删除环节失败'
        });
    }
});
router.get('/standards/:standardId/validate-weights', async (req, res) => {
    try {
        const { standardId } = req.params;
        const result = await evaluationStandardService_1.evaluationStandardService.validateWeights(standardId);
        return res.json({
            data: result,
            message: result.valid ? '权重校验通过' : result.message
        });
    }
    catch (error) {
        console.error('权重校验失败:', error);
        return res.status(500).json({
            message: '权重校验失败'
        });
    }
});
const EVALUATION_PROMPT_IDS = {
    classic: {
        zh: [
            'prompt_eval_info_delivery_batch',
            'prompt_eval_info_delivery_overall',
            'prompt_eval_objection_handling_batch',
            'prompt_eval_general_sections_batch',
            'prompt_overall_summary'
        ],
        en: [
            'prompt_eval_info_delivery_batch_en',
            'prompt_eval_info_delivery_overall_en',
            'prompt_eval_objection_handling_batch_en',
            'prompt_eval_general_sections_batch_en',
            'prompt_eval_overall_summary_en'
        ]
    },
    h: {
        zh: [
            'prompt_eval_h_demand_alignment_batch',
            'prompt_eval_h_demand_alignment_overall',
            'prompt_eval_h_boundary_management_batch',
            'prompt_eval_h_general_sections_batch',
            'prompt_eval_h_overall_summary'
        ],
        en: [
            'prompt_eval_h_demand_alignment_batch_en',
            'prompt_eval_h_demand_alignment_overall_en',
            'prompt_eval_h_boundary_management_batch_en',
            'prompt_eval_h_general_sections_batch_en',
            'prompt_eval_h_overall_summary_en'
        ]
    }
};
router.get('/prompts/batch', async (req, res) => {
    try {
        const variantParam = req.query['variant'];
        const langParam = req.query['lang'];
        const variant = (variantParam === 'classic' || variantParam === 'h') ? variantParam : 'classic';
        const lang = (langParam === 'zh' || langParam === 'en') ? langParam : 'zh';
        const promptIds = EVALUATION_PROMPT_IDS[variant][lang];
        const prompts = [];
        for (const promptId of promptIds) {
            try {
                const prompt = await promptService_1.promptService.getPromptById(promptId);
                if (prompt) {
                    prompts.push({
                        id: promptId,
                        name: prompt.name,
                        template: prompt.template
                    });
                }
            }
            catch (error) {
                console.warn(`获取提示词 ${promptId} 失败:`, error);
            }
        }
        return res.json({
            data: {
                variant,
                lang,
                prompts
            },
            message: `获取 ${variant} 版 (${lang === 'zh' ? '中文' : '英文'}) 评估提示词成功`
        });
    }
    catch (error) {
        console.error('批量获取评估提示词失败:', error);
        return res.status(500).json({
            message: '批量获取评估提示词失败'
        });
    }
});
router.post('/generate-process-overview', (req, res) => {
    processOverviewController_1.processOverviewController.generateProcessOverview(req, res);
});
//# sourceMappingURL=evaluationRoutes.js.map