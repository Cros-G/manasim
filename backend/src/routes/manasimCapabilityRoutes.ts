/**
 * ManaSim 能力框架路由
 */

import { Router } from 'express';
import * as controller from '../controllers/manasimCapabilityController';

const router = Router();

// ============================================================================
// 🆕 子能力扁平管理路由（新架构）- 必须在其他路由之前
// ============================================================================

// 获取所有子能力（扁平列表）
router.get('/sub-capabilities', controller.getAllSubCapabilitiesFlat);

// 获取子能力列表（用于选择器）
router.get('/sub-capabilities/selector', controller.getSubCapabilitiesForSelector);

// 创建独立子能力（不依赖能力标签）
router.post('/sub-capabilities', controller.createSubCapabilityIndependent);

// ============================================================================
// 🆕 场景-子能力关联路由（新架构）
// ============================================================================

// 获取场景关联的子能力
router.get('/scenarios/:scenarioId/sub-capabilities', controller.getScenarioSubCapabilities);

// 更新场景的子能力关联
router.put('/scenarios/:scenarioId/sub-capabilities', controller.updateScenarioSubCapabilities);

// 检查场景是否可以发起评估
router.get('/scenarios/:scenarioId/can-evaluate', controller.canEvaluateScenario);

// ============================================================================
// 能力路由（@deprecated 保留向后兼容）
// ============================================================================

// 导出所有能力（必须在 /:id 之前）
router.get('/export', controller.exportCapabilities);

// 导入能力（必须在 /:id 之前）
router.post('/import', controller.importCapabilities);

// 获取所有能力
router.get('/', controller.getAllCapabilities);

// 获取能力列表（用于选择器）- 必须在 /:id 之前
// @deprecated 使用 /sub-capabilities/selector 替代
router.get('/selector', controller.getForSelector);

// 能力排序 - 必须在 /:id 之前
router.put('/reorder', controller.reorderCapabilities);

// 获取单个能力
router.get('/:id', controller.getCapabilityById);

// 创建能力
router.post('/', controller.createCapability);

// 更新能力
router.put('/:id', controller.updateCapability);

// 删除能力
router.delete('/:id', controller.deleteCapability);

// ============================================================================
// 子能力路由（旧架构，依赖能力标签）
// ============================================================================

// 创建子能力（在能力标签下）
router.post('/:id/subs', controller.createSubCapability);

// 子能力排序
router.put('/:id/subs/reorder', controller.reorderSubCapabilities);

// 更新子能力（注意：这里用的是子能力ID）
router.put('/subs/:id', controller.updateSubCapability);

// 删除子能力
router.delete('/subs/:id', controller.deleteSubCapability);

export default router;

