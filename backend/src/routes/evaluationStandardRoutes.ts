import express from 'express';
import * as evaluationStandardController from '../controllers/evaluationStandardController';

const router = express.Router();

// ==================== 基础评估标准 API ====================

// 获取所有评估标准
router.get('/', evaluationStandardController.getAllStandards);

// 创建新评估标准
router.post('/', evaluationStandardController.createStandard);

// 获取激活的评估标准
router.get('/active', evaluationStandardController.getActiveStandard);

// 激活指定评估标准
router.post('/:id/activate', evaluationStandardController.activateStandard);

// 获取指定评估标准详情（旧版，含criteria）
router.get('/:id', evaluationStandardController.getStandardById);

// 更新指定评估标准
router.put('/:id', evaluationStandardController.updateStandard);

// 删除指定评估标准
router.delete('/:id', evaluationStandardController.deleteStandard);

// ==================== 新版评估标准 API ====================

// 获取完整评估标准（含环节和要点）
router.get('/:id/complete', evaluationStandardController.getStandardWithSections);

// 创建评估环节
router.post('/:standardId/sections', evaluationStandardController.createSection);

// 更新评估环节
router.put('/sections/:sectionId', evaluationStandardController.updateSection);

// 删除评估环节
router.delete('/sections/:sectionId', evaluationStandardController.deleteSection);

// 创建评分要点
router.post('/sections/:sectionId/points', evaluationStandardController.createScoringPoint);

// 更新评分要点
router.put('/points/:pointId', evaluationStandardController.updateScoringPoint);

// 删除评分要点
router.delete('/points/:pointId', evaluationStandardController.deleteScoringPoint);

// 校验环节权重
router.get('/:standardId/validate-section-weights', evaluationStandardController.validateSectionWeights);

// 校验要点权重
router.get('/sections/:sectionId/validate-point-weights', evaluationStandardController.validatePointWeights);

// ==================== 评估执行 API ====================

// 执行评估
router.post('/execute', evaluationStandardController.executeEvaluation);

export { router as evaluationStandardRoutes };

