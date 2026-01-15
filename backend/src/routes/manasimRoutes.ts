/**
 * ManaSim 路由
 * 
 * /api/manasim/*
 */

import { Router } from 'express';
import * as manasimController from '../controllers/manasimController';
import { manasimScenarioEvalController } from '../controllers/manasimScenarioEvalController';

const router = Router();

// ============================================================================
// 场景相关路由
// ============================================================================

// 获取所有场景
router.get('/scenarios', manasimController.getAllScenarios);

// 导出所有场景
router.get('/scenarios/export', manasimController.exportScenarios);

// 导入场景
router.post('/scenarios/import', manasimController.importScenarios);

// 获取场景详情（含陪练角色）
router.get('/scenarios/:id', manasimController.getScenarioById);

// 创建场景
router.post('/scenarios', manasimController.createScenario);

// 智能生成场景（从文本描述）
router.post('/scenarios/generate', manasimController.generateScenario);

// 根据场景生成 TMIP 模型定义
router.post('/scenarios/:id/generate-tmip', manasimController.generateTMIP);

// 保存场景的 TMIP 定义
router.put('/scenarios/:id/tmip', manasimController.saveTMIP);

// 根据场景生成数值式 TMI 定义
router.post('/scenarios/:id/generate-numeric-tmi', manasimController.generateNumericTMI);

// 保存场景的数值式 TMI 定义
router.put('/scenarios/:id/numeric-tmi', manasimController.saveNumericTMI);

// 更新场景的能力标签
router.put('/scenarios/:id/capability', manasimController.updateScenarioCapability);

// 更新场景
router.put('/scenarios/:id', manasimController.updateScenario);

// 删除场景
router.delete('/scenarios/:id', manasimController.deleteScenario);

// 更新陪练角色
router.put('/partners/:id', manasimController.updatePartner);

// ============================================================================
// 对话相关路由
// ============================================================================

// 获取所有对话
router.get('/conversations', manasimController.getAllConversations);

// 获取对话详情（含消息）
router.get('/conversations/:id', manasimController.getConversation);

// 创建对话
router.post('/conversations', manasimController.createConversation);

// 发送消息
router.post('/conversations/:id/messages', manasimController.sendMessage);

// 重新生成最后一条回复（V1 旧版本）
router.post('/conversations/:id/regenerate', manasimController.regenerateReply);

// 重新生成最后一条回复（V3 版本，使用 manager_v3 提示词）
router.post('/conversations/:id/regenerate/v3', manasimController.regenerateReplyV3);

// 准备编辑：删除最后一轮对话，恢复状态（然后前端用正常流式发送）
router.post('/conversations/:id/prepare-edit', manasimController.prepareEdit);

// V2: 发送消息（TMI 状态模型）
router.post('/conversations/:id/messages/v2', manasimController.sendMessageV2);

// 发送消息 (V3 优化版)
router.post('/conversations/:id/messages/v3', manasimController.sendMessageV3);

// 发送消息 (V3 流式版)
router.post('/conversations/:id/messages/v3/stream', manasimController.sendMessageV3Stream);

// 发送消息 (V3 流式版 + TTS 音频流)
router.post('/conversations/:id/messages/v3/stream-tts', manasimController.sendMessageV3StreamWithTTS);

// 获取信息提取器结果（V3 轮询用）
router.get('/conversations/:id/info-extractor', manasimController.getInfoExtractorResult);

// 删除对话
router.delete('/conversations/:id', manasimController.deleteConversation);

// ============================================================================
// 评估相关路由（学员能力评估）
// ============================================================================

// 生成评估报告
router.post('/conversations/:id/evaluate', manasimController.generateEvaluation);

// 获取评估报告
router.get('/conversations/:id/evaluation', manasimController.getEvaluation);

// ============================================================================
// Scenario Eval 相关路由（AI 下属行为评估）
// ============================================================================

// 获取预置模板列表（必须在 :evalId 之前）
router.get('/evals/presets', (req, res) => manasimScenarioEvalController.getPresetTemplates(req, res));

// 获取场景的所有 Eval
router.get('/scenarios/:scenarioId/evals', (req, res) => manasimScenarioEvalController.getEvalsByScenario(req, res));

// 创建 Eval
router.post('/scenarios/:scenarioId/evals', (req, res) => manasimScenarioEvalController.createEval(req, res));

// 为场景添加预置 Eval 模板
router.post('/scenarios/:scenarioId/evals/add-presets', (req, res) => manasimScenarioEvalController.addPresetEvals(req, res));

// 获取单个 Eval
router.get('/evals/:evalId', (req, res) => manasimScenarioEvalController.getEvalById(req, res));

// 更新 Eval
router.put('/evals/:evalId', (req, res) => manasimScenarioEvalController.updateEval(req, res));

// 删除 Eval
router.delete('/evals/:evalId', (req, res) => manasimScenarioEvalController.deleteEval(req, res));

// 执行 Eval（并行）
router.post('/conversations/:conversationId/run-evals', (req, res) => manasimScenarioEvalController.runEvals(req, res));

// 轮询 Eval 结果
router.post('/eval-results/poll', (req, res) => manasimScenarioEvalController.pollResults(req, res));

// 获取对话的所有 Eval 结果
router.get('/conversations/:conversationId/eval-results', (req, res) => manasimScenarioEvalController.getEvalResults(req, res));

// ============================================================================
// 提示词相关路由
// ============================================================================

// 获取所有提示词
router.get('/prompts', manasimController.getAllPrompts);

// 导出所有提示词
router.get('/prompts/export', manasimController.exportPrompts);

// 导入提示词
router.post('/prompts/import', manasimController.importPrompts);

// 更新提示词排序（必须在 :id 路由之前）
router.put('/prompts/sort', manasimController.updatePromptSortOrder);

// 更新提示词
router.put('/prompts/:id', manasimController.updatePrompt);

// 删除提示词
router.delete('/prompts/:id', manasimController.deletePrompt);

// ============================================================================
// 消息点评路由
// ============================================================================

// 获取对话的所有点评
router.get('/conversations/:conversationId/comments', manasimController.getConversationComments);

// 生成消息点评
router.post('/conversations/:conversationId/messages/:messageId/comment', manasimController.generateMessageComment);

// 重新生成消息点评
router.put('/conversations/:conversationId/messages/:messageId/comment', manasimController.regenerateMessageComment);

// 获取单条消息的点评
router.get('/conversations/:conversationId/messages/:messageId/comment', manasimController.getMessageComment);

export default router;



