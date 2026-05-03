import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import dotenv from 'dotenv';
import { errorHandler } from './middleware/errorHandler';
import { requestLogger } from './middleware/requestLogger';
import { promptService } from './services/promptService';
import { sceneRoutes } from './routes/sceneRoutes';
import { roleRoutes } from './routes/roleRoutes';
import { templateRoutes } from './routes/templateRoutes';
import { conversationRoutes } from './routes/conversationRoutes';
import { promptRoutes } from './routes/promptRoutes';
import { variableRoutes } from './routes/variableRoutes';
import { settingsRoutes } from './routes/settingsRoutes';
import auditRoutes from './routes/auditRoutes';
import { evaluationRoutes } from './routes/evaluationRoutes';
import { evaluationStandardRoutes } from './routes/evaluationStandardRoutes';
import { testScenarioRoutes } from './routes/testScenarioRoutes';
import { testRoutes } from './routes/testRoutes';
// MA (Multi-Agent) Routes
import { maBehaviorPrinciplesRoutes } from './routes/maBehaviorPrinciplesRoutes';
import { maPromptRoutes } from './routes/maPromptRoutes';
import { maConversationRoutes } from './routes/maConversationRoutes';
import { maTestScenarioRoutes } from './routes/maTestScenarioRoutes';
import maEvalRoutes from './routes/maEvalRoutes';
import { maSimulatorRoutes } from './routes/maSimulatorRoutes';
import { promptVersionHistoryRoutes } from './routes/promptVersionHistoryRoutes';
// ManaSim Routes
import manasimRoutes from './routes/manasimRoutes';
import manasimCapabilityRoutes from './routes/manasimCapabilityRoutes';
import manasimSimulatorRoutes from './routes/manasimSimulatorRoutes';
import manasimEvalRoutes from './routes/manasimEvalRoutes';
import realtimeRoutes from './routes/realtimeRoutes';

// Load environment variables
dotenv.config();

const app = express();
const PORT = Number(process.env['PORT']) || 4001;

// Middleware
app.use(helmet());
app.use(cors({
  origin: (origin, callback) => {
    // 允许无 origin（如 curl）和所有 localhost/局域网 IP
    if (!origin || origin.includes('localhost') || origin.includes('127.0.0.1') || /^http:\/\/\d+\.\d+\.\d+\.\d+:\d+$/.test(origin)) {
      callback(null, true);
    } else {
      callback(null, true); // 开发环境允许所有
    }
  },
  credentials: true
}));
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true }));
app.use(requestLogger);

// Health check
app.get('/health', (_req, res) => {
  res.json({ status: 'OK', timestamp: new Date().toISOString() });
});

// API Routes
app.use('/api/scenes', sceneRoutes);
app.use('/api/roles', roleRoutes);
app.use('/api/templates', templateRoutes);
app.use('/api/conversations', conversationRoutes);
app.use('/api/prompts', promptRoutes);
app.use('/api/variables', variableRoutes);
app.use('/api/settings', settingsRoutes);
app.use('/api/audit', auditRoutes);
app.use('/api/evaluations', evaluationRoutes);
app.use('/api/evaluation-standards', evaluationStandardRoutes);
app.use('/api/scenarios', testScenarioRoutes);
app.use('/api/test', testRoutes);

// MA (Multi-Agent) Routes
app.use('/api/ma/behavior-principles', maBehaviorPrinciplesRoutes);
app.use('/api/ma/prompts', maPromptRoutes);
app.use('/api/ma/conversations', maConversationRoutes);
app.use('/api/ma/scenarios', maTestScenarioRoutes);
app.use('/api/ma/eval', maEvalRoutes);
app.use('/api/ma/simulators', maSimulatorRoutes);
app.use('/api/prompt-history', promptVersionHistoryRoutes);

// ManaSim Routes
app.use('/api/manasim', manasimRoutes);
app.use('/api/manasim/capabilities', manasimCapabilityRoutes);
app.use('/api/manasim/simulators', manasimSimulatorRoutes);
app.use('/api/manasim-eval', manasimEvalRoutes);

// Realtime API Routes
app.use('/api/realtime', realtimeRoutes);

// Error handling
app.use(errorHandler);

// 404 handler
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
  
  // 初始化默认提示词和变量配置
  try {
    await promptService.initializeDefaultPrompts();
    console.log(`✅ Default prompts initialized`);
    
    // 变量配置已通过数据库初始化
    console.log(`✅ Variables table ready`);
  } catch (error) {
    console.error('❌ Failed to initialize defaults:', error);
  }
});
