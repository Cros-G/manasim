"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = __importDefault(require("express"));
const cors_1 = __importDefault(require("cors"));
const helmet_1 = __importDefault(require("helmet"));
const dotenv_1 = __importDefault(require("dotenv"));
const errorHandler_1 = require("./middleware/errorHandler");
const requestLogger_1 = require("./middleware/requestLogger");
const promptService_1 = require("./services/promptService");
const sceneRoutes_1 = require("./routes/sceneRoutes");
const roleRoutes_1 = require("./routes/roleRoutes");
const templateRoutes_1 = require("./routes/templateRoutes");
const conversationRoutes_1 = require("./routes/conversationRoutes");
const promptRoutes_1 = require("./routes/promptRoutes");
const variableRoutes_1 = require("./routes/variableRoutes");
const settingsRoutes_1 = require("./routes/settingsRoutes");
const auditRoutes_1 = __importDefault(require("./routes/auditRoutes"));
const evaluationRoutes_1 = require("./routes/evaluationRoutes");
const evaluationStandardRoutes_1 = require("./routes/evaluationStandardRoutes");
const testScenarioRoutes_1 = require("./routes/testScenarioRoutes");
const testRoutes_1 = require("./routes/testRoutes");
const maBehaviorPrinciplesRoutes_1 = require("./routes/maBehaviorPrinciplesRoutes");
const maPromptRoutes_1 = require("./routes/maPromptRoutes");
const maConversationRoutes_1 = require("./routes/maConversationRoutes");
const maTestScenarioRoutes_1 = require("./routes/maTestScenarioRoutes");
const manasimRoutes_1 = __importDefault(require("./routes/manasimRoutes"));
const manasimCapabilityRoutes_1 = __importDefault(require("./routes/manasimCapabilityRoutes"));
const manasimSimulatorRoutes_1 = __importDefault(require("./routes/manasimSimulatorRoutes"));
const manasimEvalRoutes_1 = __importDefault(require("./routes/manasimEvalRoutes"));
dotenv_1.default.config();
const app = (0, express_1.default)();
const PORT = Number(process.env['PORT']) || 3001;
app.use((0, helmet_1.default)());
app.use((0, cors_1.default)({
    origin: (origin, callback) => {
        if (!origin || origin.includes('localhost') || origin.includes('127.0.0.1') || /^http:\/\/\d+\.\d+\.\d+\.\d+:\d+$/.test(origin)) {
            callback(null, true);
        }
        else {
            callback(null, true);
        }
    },
    credentials: true
}));
app.use(express_1.default.json({ limit: '10mb' }));
app.use(express_1.default.urlencoded({ extended: true }));
app.use(requestLogger_1.requestLogger);
app.get('/health', (_req, res) => {
    res.json({ status: 'OK', timestamp: new Date().toISOString() });
});
app.use('/api/scenes', sceneRoutes_1.sceneRoutes);
app.use('/api/roles', roleRoutes_1.roleRoutes);
app.use('/api/templates', templateRoutes_1.templateRoutes);
app.use('/api/conversations', conversationRoutes_1.conversationRoutes);
app.use('/api/prompts', promptRoutes_1.promptRoutes);
app.use('/api/variables', variableRoutes_1.variableRoutes);
app.use('/api/settings', settingsRoutes_1.settingsRoutes);
app.use('/api/audit', auditRoutes_1.default);
app.use('/api/evaluations', evaluationRoutes_1.evaluationRoutes);
app.use('/api/evaluation-standards', evaluationStandardRoutes_1.evaluationStandardRoutes);
app.use('/api/scenarios', testScenarioRoutes_1.testScenarioRoutes);
app.use('/api/test', testRoutes_1.testRoutes);
app.use('/api/ma/behavior-principles', maBehaviorPrinciplesRoutes_1.maBehaviorPrinciplesRoutes);
app.use('/api/ma/prompts', maPromptRoutes_1.maPromptRoutes);
app.use('/api/ma/conversations', maConversationRoutes_1.maConversationRoutes);
app.use('/api/ma/scenarios', maTestScenarioRoutes_1.maTestScenarioRoutes);
app.use('/api/manasim', manasimRoutes_1.default);
app.use('/api/manasim/capabilities', manasimCapabilityRoutes_1.default);
app.use('/api/manasim/simulators', manasimSimulatorRoutes_1.default);
app.use('/api/manasim-eval', manasimEvalRoutes_1.default);
app.use(errorHandler_1.errorHandler);
app.use('*', (_req, res) => {
    res.status(404).json({
        error: {
            code: 'NOT_FOUND',
            message: '请求的资源不存在'
        }
    });
});
app.listen(PORT, '0.0.0.0', async () => {
    console.log(`🚀 Server running on port ${PORT} (0.0.0.0)`);
    console.log(`📊 Health check: http://localhost:${PORT}/health`);
    try {
        await promptService_1.promptService.initializeDefaultPrompts();
        console.log(`✅ Default prompts initialized`);
        console.log(`✅ Variables table ready`);
    }
    catch (error) {
        console.error('❌ Failed to initialize defaults:', error);
    }
});
//# sourceMappingURL=index.js.map