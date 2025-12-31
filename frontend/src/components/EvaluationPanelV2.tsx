import React, { useState, useEffect } from 'react';
import { 
  Drawer, 
  Button, 
  Select, 
  Typography, 
  Card, 
  message, 
  Space,
  Progress,
  Alert,
  Timeline,
  Tag,
  Spin,
  Dropdown,
  MenuProps
} from 'antd';
import { 
  ReloadOutlined,
  RobotOutlined,
  TrophyOutlined,
  LoadingOutlined,
  CheckCircleOutlined,
  ClockCircleOutlined,
  SyncOutlined,
  DownOutlined,
  BugOutlined,
  PlayCircleOutlined
} from '@ant-design/icons';
import { evaluationStandardApi, evaluationApi, API_BASE_URL } from '../services/api';
import type { FinalEvaluationReport } from '../types/evaluation';
import EvaluationResultNew from './EvaluationResultNew';
import EvaluationDebugModal from './EvaluationDebugModal';

const { Option } = Select;
const { Text } = Typography;

// 评估阶段状态
interface EvaluationPhase {
  name: string;
  status: 'pending' | 'running' | 'done';
  startTime?: number;
  endTime?: number;
}

interface EvaluationPanelV2Props {
  visible: boolean;
  onClose: () => void;
  conversationId: string;
  canEvaluate: boolean;
}

// AI模型选项（与旧版保持一致）
const AI_MODELS = [
  { value: 'chatbot-roleplay-gpt-5-1', label: 'GPT-5.1 (Roleplay)', provider: 'OpenAI' },
  { value: 'gpt-4o', label: 'GPT-4o', provider: 'OpenAI' },
  { value: 'gpt-4o-mini', label: 'GPT-4o Mini', provider: 'OpenAI' },
  { value: 'gpt-4-turbo', label: 'GPT-4 Turbo', provider: 'OpenAI' },
  { value: 'gpt-4', label: 'GPT-4', provider: 'OpenAI' },
  { value: 'qwen-plus', label: 'Qwen-Plus', provider: '阿里云' }
];

// 评估标准接口
interface EvaluationStandard {
  id: string;
  name: string;
  description?: string;
  is_active: boolean;
}

const EvaluationPanelV2: React.FC<EvaluationPanelV2Props> = ({
  visible,
  onClose,
  conversationId,
  canEvaluate
}) => {
  // 状态管理
  const [standards, setStandards] = useState<EvaluationStandard[]>([]);
  const [loadingStandards, setLoadingStandards] = useState(false);
  const [selectedStandardId, setSelectedStandardId] = useState<string>('');
  const [selectedModel, setSelectedModel] = useState<string>('chatbot-roleplay-gpt-5-1');
  const [evaluating, setEvaluating] = useState(false);
  const [progress, setProgress] = useState(0);
  const [currentResult, setCurrentResult] = useState<FinalEvaluationReport | null>(null);
  const [loadingHistory, setLoadingHistory] = useState(false);
  const [debugModalVisible, setDebugModalVisible] = useState(false);
  
  // 实时评估阶段状态
  const [phases, setPhases] = useState<{
    infoDelivery: EvaluationPhase;
    objectionHandling: EvaluationPhase;
    general: EvaluationPhase;
    summary: EvaluationPhase;
  }>({
    infoDelivery: { name: '信息传递评估', status: 'pending' },
    objectionHandling: { name: '异议处理评估', status: 'pending' },
    general: { name: '其他环节评估', status: 'pending' },
    summary: { name: '生成评估报告', status: 'pending' }
  });

  // 加载评估标准列表
  const loadStandards = async () => {
    try {
      setLoadingStandards(true);
      const response = await evaluationStandardApi.getAllStandards();
      console.log('📊 加载评估标准响应:', response.data);
      
      // 根据实际API响应格式调整
      const standardsList = response.data.data || response.data;
      const activeStandards = standardsList.filter((s: EvaluationStandard) => s.is_active);
      
      setStandards(activeStandards);
      
      // 默认选中第一个激活的标准
      if (activeStandards.length > 0 && !selectedStandardId) {
        setSelectedStandardId(activeStandards[0].id);
      }
    } catch (error) {
      console.error('❌ 加载评估标准失败:', error);
      message.error('加载评估标准失败');
    } finally {
      setLoadingStandards(false);
    }
  };

  // 加载该对话的最新评估记录
  const loadLatestEvaluation = async () => {
    if (!conversationId) return;

    try {
      setLoadingHistory(true);
      console.log('📜 加载对话评估历史:', conversationId);
      
      const response = await evaluationApi.getEvaluationsByConversation(conversationId);
      const evaluations = response.data.data || response.data;
      
      console.log('📜 评估历史响应:', evaluations);

      if (evaluations && evaluations.length > 0) {
        // 获取最新的评估（第一条，因为后端按created_at DESC排序）
        const latestEval = evaluations[0];
        
        // 检查是否是新版评估（包含info_delivery, objection_handling, general）
        if (latestEval.step1_result && latestEval.step2_result) {
          try {
            const step1 = typeof latestEval.step1_result === 'string' 
              ? JSON.parse(latestEval.step1_result) 
              : latestEval.step1_result;
            
            const step2 = typeof latestEval.step2_result === 'string'
              ? JSON.parse(latestEval.step2_result)
              : latestEval.step2_result;

            // 如果step1包含info_delivery和objection_handling，说明是新版评估
            if (step1.info_delivery && step1.objection_handling && step2) {
              const report: FinalEvaluationReport = {
                evaluation_id: latestEval.id,
                conversation_id: latestEval.conversation_id,
                standard_id: latestEval.standard_id || '',
                standard_name: latestEval.standard_name || '未知标准',
                info_delivery: step1.info_delivery,
                objection_handling: step1.objection_handling,
                general: step2,
                overall_summary: step1.overall_summary || { strengths: [], improvements: [] },  // 【新增】总体简要报告
                total_score: latestEval.total_score || 0,
                model_used: latestEval.step1_model || 'unknown',
                evaluated_at: latestEval.created_at,
                conversation_history: latestEval.conversation_history || ''
              };
              
              setCurrentResult(report);
              console.log('✅ 已加载最新评估结果 (新版)', report);
            } else {
              console.log('⚠️  最新评估是旧版格式，不显示');
              setCurrentResult(null);
            }
          } catch (parseError) {
            console.error('❌ 解析评估结果失败:', parseError);
            setCurrentResult(null);
          }
        } else {
          console.log('ℹ️  该对话暂无评估记录');
          setCurrentResult(null);
        }
      } else {
        console.log('ℹ️  该对话暂无评估记录');
        setCurrentResult(null);
      }
    } catch (error) {
      console.error('❌ 加载评估历史失败:', error);
      // 不显示错误消息，因为没有历史记录是正常情况
      setCurrentResult(null);
    } finally {
      setLoadingHistory(false);
    }
  };

  // 面板打开时加载标准
  useEffect(() => {
    if (visible) {
      loadStandards();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible]);

  // 当conversationId或visible变化时，加载该对话的历史评估
  useEffect(() => {
    if (visible && conversationId) {
      console.log('🔄 对话切换或面板打开，加载评估历史:', conversationId);
      loadLatestEvaluation();
    } else if (!visible) {
      // 面板关闭时不清空结果，这样重新打开时还能看到
      console.log('ℹ️  面板关闭，保持当前评估结果');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [conversationId, visible]);

  // 处理评估菜单点击
  const handleEvaluationMenuClick: MenuProps['onClick'] = ({ key }) => {
    if (key === 'full') {
      // 整体评估
      handleStartEvaluation();
    } else if (key === 'debug') {
      // 提示词调试
      setDebugModalVisible(true);
    }
  };

  // 开始评估
  const handleStartEvaluation = async () => {
    if (!selectedStandardId) {
      message.warning('请选择评估标准');
      return;
    }

    console.log('🚀 开始评估:', {
      conversationId,
      standardId: selectedStandardId,
      model: selectedModel
    });

    setEvaluating(true);
    setProgress(0);
    setCurrentResult(null);
    
    // 重置所有阶段状态
    setPhases({
      infoDelivery: { name: '信息传递评估', status: 'pending' },
      objectionHandling: { name: '异议处理评估', status: 'pending' },
      general: { name: '其他环节评估', status: 'pending' },
      summary: { name: '生成评估报告', status: 'pending' }
    });

    try {
      // 启动后端评估（异步）
      const evaluationPromise = evaluationStandardApi.executeEvaluation({
        conversationId,
        standardId: selectedStandardId,
        model: selectedModel
      });

      // 等待100ms确保后端已初始化进度
      await new Promise(resolve => setTimeout(resolve, 100));

      // 启动轮询进度
      const pollInterval = setInterval(async () => {
        try {
          const progressResponse = await fetch(`${API_BASE_URL}/evaluations/progress/${conversationId}`);
          if (progressResponse.ok) {
            const progressData = await progressResponse.json();
            const progressInfo = progressData.data;
            
            console.log('📊 进度更新:', progressInfo.percentage + '% - ' + progressInfo.message);
            
            // 更新进度条
            setProgress(progressInfo.percentage);
            
            // 根据后端step更新阶段状态
            const now = Date.now();
            setPhases(prev => {
              const newPhases = { ...prev };
              
              // 根据后端的step字段判断当前阶段
              if (progressInfo.step === 'parallel_start') {
                // 三路并行评估开始
                newPhases.infoDelivery = { ...prev.infoDelivery, status: 'running', startTime: now };
                newPhases.objectionHandling = { ...prev.objectionHandling, status: 'running', startTime: now };
                newPhases.general = { ...prev.general, status: 'running', startTime: now };
              } else if (progressInfo.step === 'info_delivery_done') {
                // 信息传递评估完成
                newPhases.infoDelivery = { ...prev.infoDelivery, status: 'done', endTime: now };
              } else if (progressInfo.step === 'objection_handling_done') {
                // 异议处理评估完成
                newPhases.objectionHandling = { ...prev.objectionHandling, status: 'done', endTime: now };
              } else if (progressInfo.step === 'general_done') {
                // 其他环节评估完成
                newPhases.general = { ...prev.general, status: 'done', endTime: now };
              } else if (progressInfo.step === 'parallel_done') {
                // 三路并行评估全部完成（保险起见，确保所有任务都标记为完成）
                newPhases.infoDelivery = { ...prev.infoDelivery, status: 'done', endTime: now };
                newPhases.objectionHandling = { ...prev.objectionHandling, status: 'done', endTime: now };
                newPhases.general = { ...prev.general, status: 'done', endTime: now };
              } else if (progressInfo.step === 'summary_start') {
                // 开始生成评估报告
                newPhases.summary = { ...prev.summary, status: 'running', startTime: now };
              } else if (progressInfo.step === 'done') {
                // 评估完成
                newPhases.summary = { ...prev.summary, status: 'done', endTime: now };
              }
              
              return newPhases;
            });
            
            // 检查状态
            if (progressInfo.status === 'completed') {
              clearInterval(pollInterval);
              setProgress(100);
            } else if (progressInfo.status === 'failed') {
              clearInterval(pollInterval);
              message.error(`评估失败: ${progressInfo.error || '未知错误'}`);
              setEvaluating(false);
              setProgress(0);
            }
          }
        } catch (pollError) {
          // 忽略轮询错误（可能是进度还未初始化）
        }
      }, 1000); // 每秒轮询一次

      // 等待评估完成
      const response = await evaluationPromise;
      clearInterval(pollInterval);
      setProgress(100);

      console.log('✅ 评估完成，响应:', response.data);

      // 根据实际API响应格式调整
      const result = response.data.data || response.data;
      setCurrentResult(result);

      message.success('评估完成！');
    } catch (error: any) {
      console.error('❌ 评估失败:', error);
      message.error(error.response?.data?.error || '评估失败，请重试');
    } finally {
      setEvaluating(false);
      setTimeout(() => setProgress(0), 1000);
    }
  };

  return (
    <Drawer
      title={
        <div style={{ display: 'flex', alignItems: 'center' }}>
          <TrophyOutlined style={{ marginRight: 8 }} />
          对话评估（新版）
        </div>
      }
      placement="right"
      width={720}
      onClose={onClose}
      open={visible}
      extra={
        <Button 
          icon={<ReloadOutlined />} 
          onClick={loadStandards}
          disabled={loadingStandards}
          size="small"
        >
          刷新标准
        </Button>
      }
    >
      {/* 配置评估区域 */}
      <Card 
        title="📊 配置评估" 
        size="small" 
        style={{ marginBottom: 16 }}
      >
        <Space direction="vertical" style={{ width: '100%' }} size="middle">
          {/* 评估标准选择 */}
          <div>
            <Text strong>评估标准：</Text>
            <Select
              placeholder="选择评估标准"
              style={{ width: '100%', marginTop: 8 }}
              value={selectedStandardId}
              onChange={setSelectedStandardId}
              loading={loadingStandards}
              size="middle"
            >
              {standards.map(standard => (
                <Option key={standard.id} value={standard.id}>
                  {standard.name}
                  {standard.description && <Text type="secondary"> - {standard.description}</Text>}
                </Option>
              ))}
            </Select>
            {standards.length === 0 && !loadingStandards && (
              <Alert
                message="暂无激活的评估标准"
                description="请在后台页面创建并激活评估标准"
                type="warning"
                showIcon
                style={{ marginTop: 8 }}
              />
            )}
          </div>

          {/* AI模型选择 */}
          <div>
            <Text strong>AI模型：</Text>
            <Select
              placeholder="选择AI模型"
              style={{ width: '100%', marginTop: 8 }}
              value={selectedModel}
              onChange={setSelectedModel}
              size="middle"
            >
              {AI_MODELS.map(model => (
                <Option key={model.value} value={model.value}>
                  {model.label} ({model.provider})
                </Option>
              ))}
            </Select>
          </div>

          {/* 评估按钮（下拉菜单） */}
          <Dropdown
            menu={{
              items: [
                {
                  key: 'full',
                  label: '整体评估',
                  icon: <CheckCircleOutlined />,
                  disabled: !canEvaluate || !selectedStandardId || evaluating
                },
                {
                  key: 'debug',
                  label: '评估提示词调试',
                  icon: <BugOutlined />,
                  disabled: !canEvaluate || evaluating
                }
              ],
              onClick: handleEvaluationMenuClick
            }}
            disabled={!canEvaluate || evaluating}
          >
            <Button
              type="primary"
              icon={evaluating ? <LoadingOutlined /> : <PlayCircleOutlined />}
              loading={evaluating}
              disabled={!canEvaluate || evaluating}
              block
              size="large"
            >
              {evaluating ? '评估中...' : '评估'} <DownOutlined />
            </Button>
          </Dropdown>

          {!canEvaluate && (
            <Alert
              message="对话尚未结束"
              description="请在对话结束后进行评估"
              type="info"
              showIcon
            />
          )}
        </Space>
      </Card>

      {/* 评估进度区域 - 实时状态展示 */}
      {evaluating && (
        <Card 
          title={
            <Space>
              <SyncOutlined spin />
              <span>实时评估状态</span>
            </Space>
          }
          size="small" 
          style={{ marginBottom: 16 }}
        >
          <Space direction="vertical" style={{ width: '100%' }} size="large">
            {/* 三路并行评估状态 */}
            <div>
              <Text strong style={{ marginBottom: 8, display: 'block' }}>
                🔀 并行评估中：
              </Text>
              <Space direction="vertical" style={{ width: '100%' }} size="small">
                {/* 信息传递 */}
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                  <Space>
                    {phases.infoDelivery.status === 'pending' && <ClockCircleOutlined style={{ color: '#d9d9d9' }} />}
                    {phases.infoDelivery.status === 'running' && <LoadingOutlined style={{ color: '#1890ff' }} />}
                    {phases.infoDelivery.status === 'done' && <CheckCircleOutlined style={{ color: '#52c41a' }} />}
                    <Text>{phases.infoDelivery.name}</Text>
                  </Space>
                  {phases.infoDelivery.status === 'pending' && <Tag>等待中</Tag>}
                  {phases.infoDelivery.status === 'running' && <Tag color="processing">进行中</Tag>}
                  {phases.infoDelivery.status === 'done' && <Tag color="success">已完成</Tag>}
                </div>
                
                {/* 异议处理 */}
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                  <Space>
                    {phases.objectionHandling.status === 'pending' && <ClockCircleOutlined style={{ color: '#d9d9d9' }} />}
                    {phases.objectionHandling.status === 'running' && <LoadingOutlined style={{ color: '#1890ff' }} />}
                    {phases.objectionHandling.status === 'done' && <CheckCircleOutlined style={{ color: '#52c41a' }} />}
                    <Text>{phases.objectionHandling.name}</Text>
                  </Space>
                  {phases.objectionHandling.status === 'pending' && <Tag>等待中</Tag>}
                  {phases.objectionHandling.status === 'running' && <Tag color="processing">进行中</Tag>}
                  {phases.objectionHandling.status === 'done' && <Tag color="success">已完成</Tag>}
                </div>
                
                {/* 其他环节 */}
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                  <Space>
                    {phases.general.status === 'pending' && <ClockCircleOutlined style={{ color: '#d9d9d9' }} />}
                    {phases.general.status === 'running' && <LoadingOutlined style={{ color: '#1890ff' }} />}
                    {phases.general.status === 'done' && <CheckCircleOutlined style={{ color: '#52c41a' }} />}
                    <Text>{phases.general.name}</Text>
                  </Space>
                  {phases.general.status === 'pending' && <Tag>等待中</Tag>}
                  {phases.general.status === 'running' && <Tag color="processing">进行中</Tag>}
                  {phases.general.status === 'done' && <Tag color="success">已完成</Tag>}
                </div>
              </Space>
            </div>
            
            {/* 总结报告生成状态 */}
            <div>
              <Text strong style={{ marginBottom: 8, display: 'block' }}>
                📝 评估报告：
              </Text>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <Space>
                  {phases.summary.status === 'pending' && <ClockCircleOutlined style={{ color: '#d9d9d9' }} />}
                  {phases.summary.status === 'running' && <LoadingOutlined style={{ color: '#1890ff' }} />}
                  {phases.summary.status === 'done' && <CheckCircleOutlined style={{ color: '#52c41a' }} />}
                  <Text>{phases.summary.name}</Text>
                </Space>
                {phases.summary.status === 'pending' && <Tag>等待中</Tag>}
                {phases.summary.status === 'running' && <Tag color="processing">生成中</Tag>}
                {phases.summary.status === 'done' && <Tag color="success">已完成</Tag>}
              </div>
            </div>
          </Space>
        </Card>
      )}

      {/* 评估结果区域 */}
      {currentResult && !evaluating && (
        <Card 
          title="📊 评估结果" 
          size="small"
        >
          <EvaluationResultNew evaluation={currentResult} />
        </Card>
      )}

      {/* 调试弹窗 */}
      <EvaluationDebugModal
        visible={debugModalVisible}
        conversationId={conversationId}
        onClose={() => setDebugModalVisible(false)}
      />
    </Drawer>
  );
};

export default EvaluationPanelV2;

