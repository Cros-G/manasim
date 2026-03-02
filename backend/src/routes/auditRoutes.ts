import { Router } from 'express';
import { auditController } from '../controllers/auditController';

const router = Router();

// 获取审计日志列表（轻量 + 分页）
router.get('/', auditController.getAllAuditLogs);

// 获取解析失败的日志（轻量 + 分页）
router.get('/failed', auditController.getFailedParsingLogs);

// 根据对话ID获取审计日志
router.get('/conversation/:conversationId', auditController.getAuditLogsByConversation);

// 清理旧日志
router.delete('/cleanup', auditController.cleanupOldLogs);

// 获取单条审计日志完整详情（放最后，避免 /:id 匹配到 /failed 等路径）
router.get('/:id', auditController.getAuditLogById);

export default router;

