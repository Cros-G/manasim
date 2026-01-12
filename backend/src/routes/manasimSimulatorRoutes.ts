/**
 * ManaSim Simulator 路由
 * 
 * /api/manasim/simulators/*
 */

import { Router } from 'express';
import * as controller from '../controllers/manasimSimulatorController';

const router = Router();

// ============================================================================
// Simulator CRUD 路由
// ============================================================================

// 获取所有启用的 Simulator（供前端选择）- 必须在 /:id 之前
router.get('/active', controller.getActiveSimulators);

// 更新排序 - 必须在 /:id 之前
router.put('/reorder', controller.updateSortOrder);

// 获取所有 Simulator
router.get('/', controller.getAllSimulators);

// 获取单个 Simulator
router.get('/:id', controller.getSimulatorById);

// 创建 Simulator
router.post('/', controller.createSimulator);

// 更新 Simulator
router.put('/:id', controller.updateSimulator);

// 删除 Simulator
router.delete('/:id', controller.deleteSimulator);

// ============================================================================
// Simulator 对话路由
// ============================================================================

// 开启 Simulator 模式
router.post('/conversation/:conversationId/start', controller.startSimulatorMode);

// 停止 Simulator 模式
router.post('/conversation/:conversationId/stop', controller.stopSimulatorMode);

// 执行一轮对话（流式）
router.post('/conversation/:conversationId/turn', controller.runSimulatorTurn);

export default router;

