"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.auditController = void 0;
const auditService_1 = require("../services/auditService");
class AuditController {
    async getAllAuditLogs(_req, res) {
        try {
            const auditLogs = await auditService_1.auditService.getAllAuditLogs();
            res.json({
                data: auditLogs,
                message: '获取审计日志成功'
            });
        }
        catch (error) {
            console.error('获取审计日志失败:', error);
            res.status(500).json({
                error: '获取审计日志失败',
                details: error instanceof Error ? error.message : '未知错误'
            });
        }
    }
    async getFailedParsingLogs(_req, res) {
        try {
            const failedLogs = await auditService_1.auditService.getFailedParsingLogs();
            res.json({
                data: failedLogs,
                message: '获取解析失败日志成功'
            });
        }
        catch (error) {
            console.error('获取解析失败日志失败:', error);
            res.status(500).json({
                error: '获取解析失败日志失败',
                details: error instanceof Error ? error.message : '未知错误'
            });
        }
    }
    async getAuditLogsByConversation(req, res) {
        try {
            const { conversationId } = req.params;
            if (!conversationId) {
                res.status(400).json({
                    error: '对话ID不能为空'
                });
                return;
            }
            const auditLogs = await auditService_1.auditService.getAuditLogsByConversation(conversationId);
            res.json({
                data: auditLogs,
                message: '获取对话审计日志成功'
            });
        }
        catch (error) {
            console.error('获取对话审计日志失败:', error);
            res.status(500).json({
                error: '获取对话审计日志失败',
                details: error instanceof Error ? error.message : '未知错误'
            });
        }
    }
    async cleanupOldLogs(_req, res) {
        try {
            await auditService_1.auditService.cleanupOldLogs();
            res.json({
                message: '清理旧日志成功'
            });
        }
        catch (error) {
            console.error('清理旧日志失败:', error);
            res.status(500).json({
                error: '清理旧日志失败',
                details: error instanceof Error ? error.message : '未知错误'
            });
        }
    }
}
exports.auditController = new AuditController();
//# sourceMappingURL=auditController.js.map