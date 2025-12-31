import React, { useState, useRef, useEffect } from 'react';
import { 
  Card, 
  Button, 
  Input, 
  Select, 
  Space, 
  Typography, 
  Statistic, 
  Row, 
  Col, 
  Progress, 
  Tag,
  Divider,
  Table,
  message
} from 'antd';
import { 
  ThunderboltOutlined, 
  ClockCircleOutlined, 
  DashboardOutlined,
  SendOutlined,
  ClearOutlined,
  HistoryOutlined
} from '@ant-design/icons';
import { sceneApi, API_BASE_URL } from '../services/api';

const { TextArea } = Input;
const { Title, Text, Paragraph } = Typography;

// AI模型配置
const AI_MODELS = [
  { value: 'chatbot-roleplay-gpt-5-1', label: 'GPT-5.1 (Roleplay)' },
  { value: 'gpt-4o', label: 'GPT-4o' },
  { value: 'gpt-4o-mini', label: 'GPT-4o Mini' },
  { value: 'gpt-4-turbo', label: 'GPT-4 Turbo' },
  { value: 'gpt-4', label: 'GPT-4' },
  { value: 'qwen-plus', label: 'Qwen-Plus' },
];

interface TestResult {
  id: string;
  model: string;
  message: string;
  ttft: number | null;
  totalTokens: number;
  totalTime: number;
  outputTime: number;
  averageTpm: number;
  response: string;
  timestamp: Date;
}

interface Scene {
  id: string;
  name: string;
}

const StreamTestPage: React.FC = () => {
  const [inputMessage, setInputMessage] = useState('你好，请介绍一下你自己。');
  const [selectedModel, setSelectedModel] = useState('chatbot-roleplay-gpt-5-1');
  const [selectedScene, setSelectedScene] = useState<string | undefined>(undefined);
  const [scenes, setScenes] = useState<Scene[]>([]);
  
  // 测试状态
  const [isTesting, setIsTesting] = useState(false);
  const [currentResponse, setCurrentResponse] = useState('');
  const [currentTokenCount, setCurrentTokenCount] = useState(0);
  const [currentTTFT, setCurrentTTFT] = useState<number | null>(null);
  const [currentTPM, setCurrentTPM] = useState(0);
  const [elapsedTime, setElapsedTime] = useState(0);
  
  // 历史记录
  const [testHistory, setTestHistory] = useState<TestResult[]>([]);
  
  // 计时器引用
  const timerRef = useRef<NodeJS.Timeout | null>(null);
  const startTimeRef = useRef<number>(0);

  // 加载场景列表
  useEffect(() => {
    const loadScenes = async () => {
      try {
        const response = await sceneApi.getAllScenes();
        setScenes(response.data.data || []);
      } catch (error) {
        console.error('加载场景失败:', error);
      }
    };
    loadScenes();
  }, []);

  // 开始测试
  const handleStartTest = async () => {
    if (!inputMessage.trim()) {
      message.warning('请输入测试消息');
      return;
    }

    setIsTesting(true);
    setCurrentResponse('');
    setCurrentTokenCount(0);
    setCurrentTTFT(null);
    setCurrentTPM(0);
    setElapsedTime(0);
    startTimeRef.current = Date.now();

    // 启动计时器
    timerRef.current = setInterval(() => {
      setElapsedTime(Date.now() - startTimeRef.current);
    }, 100);

    try {
      const response = await fetch(`${API_BASE_URL}/test/stream-latency`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          message: inputMessage,
          model: selectedModel,
          sceneId: selectedScene
        }),
      });

      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`);
      }

      const reader = response.body?.getReader();
      const decoder = new TextDecoder();

      if (!reader) {
        throw new Error('No response body');
      }

      let fullResponse = '';
      let finalStats: any = null;

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        const chunk = decoder.decode(value, { stream: true });
        const lines = chunk.split('\n');

        for (const line of lines) {
          if (line.startsWith('data: ')) {
            try {
              const data = JSON.parse(line.slice(6));
              
              switch (data.type) {
                case 'first_token':
                  setCurrentTTFT(data.ttft);
                  break;
                  
                case 'token':
                  fullResponse += data.content;
                  setCurrentResponse(fullResponse);
                  setCurrentTokenCount(data.tokenIndex);
                  setCurrentTPM(data.realtimeTpm || 0);
                  break;
                  
                case 'complete':
                  finalStats = data.stats;
                  break;
                  
                case 'error':
                  throw new Error(data.message);
              }
            } catch (parseError) {
              // 忽略解析错误
            }
          }
        }
      }

      // 停止计时
      if (timerRef.current) {
        clearInterval(timerRef.current);
        timerRef.current = null;
      }

      // 添加到历史记录
      if (finalStats) {
        const result: TestResult = {
          id: `test-${Date.now()}`,
          model: selectedModel,
          message: inputMessage,
          ttft: finalStats.ttft,
          totalTokens: finalStats.totalTokens,
          totalTime: finalStats.totalTime,
          outputTime: finalStats.outputTime,
          averageTpm: finalStats.averageTpm,
          response: finalStats.fullContent,
          timestamp: new Date()
        };
        setTestHistory(prev => [result, ...prev].slice(0, 20)); // 保留最近20条
        message.success('测试完成');
      }

    } catch (error: any) {
      console.error('测试失败:', error);
      message.error(`测试失败: ${error.message}`);
    } finally {
      setIsTesting(false);
      if (timerRef.current) {
        clearInterval(timerRef.current);
        timerRef.current = null;
      }
    }
  };

  // 清除历史
  const handleClearHistory = () => {
    setTestHistory([]);
    message.success('历史记录已清除');
  };

  // 历史记录表格列
  const historyColumns = [
    {
      title: '时间',
      dataIndex: 'timestamp',
      key: 'timestamp',
      width: 100,
      render: (timestamp: Date) => new Date(timestamp).toLocaleTimeString()
    },
    {
      title: '模型',
      dataIndex: 'model',
      key: 'model',
      width: 150,
      render: (model: string) => {
        const modelInfo = AI_MODELS.find(m => m.value === model);
        return <Tag color="blue">{modelInfo?.label || model}</Tag>;
      }
    },
    {
      title: '首Token延迟',
      dataIndex: 'ttft',
      key: 'ttft',
      width: 120,
      render: (ttft: number | null) => (
        <span style={{ 
          color: ttft && ttft < 500 ? '#52c41a' : ttft && ttft < 1000 ? '#faad14' : '#f5222d',
          fontWeight: 'bold'
        }}>
          {ttft !== null ? `${ttft}ms` : 'N/A'}
        </span>
      )
    },
    {
      title: 'Token数',
      dataIndex: 'totalTokens',
      key: 'totalTokens',
      width: 80,
    },
    {
      title: '平均TPM',
      dataIndex: 'averageTpm',
      key: 'averageTpm',
      width: 100,
      render: (tpm: number) => (
        <span style={{ color: '#1890ff', fontWeight: 'bold' }}>{tpm}</span>
      )
    },
    {
      title: '总耗时',
      dataIndex: 'totalTime',
      key: 'totalTime',
      width: 100,
      render: (time: number) => `${(time / 1000).toFixed(2)}s`
    },
    {
      title: '消息',
      dataIndex: 'message',
      key: 'message',
      ellipsis: true,
      render: (text: string) => (
        <Text ellipsis={{ tooltip: text }} style={{ maxWidth: 200 }}>{text}</Text>
      )
    }
  ];

  return (
    <div style={{ padding: '24px', maxWidth: '1400px', margin: '0 auto' }}>
      <Title level={2} style={{ marginBottom: '24px' }}>
        <ThunderboltOutlined style={{ marginRight: '12px', color: '#faad14' }} />
        流式响应性能测试
      </Title>
      
      <Row gutter={24}>
        {/* 左侧：配置和输入 */}
        <Col span={10}>
          <Card title="测试配置" style={{ marginBottom: '16px' }}>
            <Space direction="vertical" style={{ width: '100%' }} size="middle">
              <div>
                <Text strong>选择模型:</Text>
                <Select
                  value={selectedModel}
                  onChange={setSelectedModel}
                  style={{ width: '100%', marginTop: '8px' }}
                  options={AI_MODELS}
                  disabled={isTesting}
                />
              </div>
              
              <div>
                <Text strong>选择场景 (可选):</Text>
                <Select
                  value={selectedScene}
                  onChange={setSelectedScene}
                  style={{ width: '100%', marginTop: '8px' }}
                  allowClear
                  placeholder="不选择则使用默认提示词"
                  disabled={isTesting}
                  options={scenes.map(s => ({ value: s.id, label: s.name }))}
                />
              </div>
              
              <div>
                <Text strong>测试消息:</Text>
                <TextArea
                  value={inputMessage}
                  onChange={(e) => setInputMessage(e.target.value)}
                  placeholder="输入测试消息..."
                  rows={4}
                  style={{ marginTop: '8px' }}
                  disabled={isTesting}
                />
              </div>
              
              <Button
                type="primary"
                icon={<SendOutlined />}
                onClick={handleStartTest}
                loading={isTesting}
                size="large"
                block
              >
                {isTesting ? '测试中...' : '开始测试'}
              </Button>
            </Space>
          </Card>

          {/* 实时指标 */}
          <Card title="实时指标" style={{ marginBottom: '16px' }}>
            <Row gutter={16}>
              <Col span={12}>
                <Statistic
                  title={
                    <span>
                      <ClockCircleOutlined style={{ marginRight: '4px' }} />
                      首Token延迟 (TTFT)
                    </span>
                  }
                  value={currentTTFT !== null ? currentTTFT : '-'}
                  suffix={currentTTFT !== null ? 'ms' : ''}
                  valueStyle={{ 
                    color: currentTTFT && currentTTFT < 500 ? '#52c41a' : 
                           currentTTFT && currentTTFT < 1000 ? '#faad14' : '#f5222d'
                  }}
                />
              </Col>
              <Col span={12}>
                <Statistic
                  title={
                    <span>
                      <DashboardOutlined style={{ marginRight: '4px' }} />
                      实时 TPM
                    </span>
                  }
                  value={currentTPM}
                  suffix="tokens/min"
                  valueStyle={{ color: '#1890ff' }}
                />
              </Col>
            </Row>
            
            <Divider style={{ margin: '16px 0' }} />
            
            <Row gutter={16}>
              <Col span={12}>
                <Statistic
                  title="已输出 Token 数"
                  value={currentTokenCount}
                  valueStyle={{ color: '#722ed1' }}
                />
              </Col>
              <Col span={12}>
                <Statistic
                  title="已耗时"
                  value={(elapsedTime / 1000).toFixed(1)}
                  suffix="秒"
                  valueStyle={{ color: '#13c2c2' }}
                />
              </Col>
            </Row>
            
            {isTesting && (
              <div style={{ marginTop: '16px' }}>
                <Progress 
                  percent={100} 
                  status="active" 
                  strokeColor={{ from: '#108ee9', to: '#87d068' }}
                  showInfo={false}
                />
              </div>
            )}
          </Card>
        </Col>

        {/* 右侧：响应内容 */}
        <Col span={14}>
          <Card 
            title="AI 响应内容" 
            style={{ marginBottom: '16px', minHeight: '300px' }}
            extra={
              <Tag color={isTesting ? 'processing' : currentResponse ? 'success' : 'default'}>
                {isTesting ? '生成中...' : currentResponse ? '完成' : '等待测试'}
              </Tag>
            }
          >
            <div style={{ 
              minHeight: '200px', 
              maxHeight: '400px', 
              overflow: 'auto',
              padding: '12px',
              backgroundColor: '#fafafa',
              borderRadius: '6px',
              fontFamily: 'inherit',
              lineHeight: '1.8',
              whiteSpace: 'pre-wrap'
            }}>
              {currentResponse || (
                <Text type="secondary" italic>
                  点击"开始测试"按钮，AI响应将在这里实时显示...
                </Text>
              )}
              {isTesting && (
                <span 
                  style={{ 
                    animation: 'blink 1s infinite',
                    marginLeft: '2px',
                    color: '#1890ff'
                  }}
                >
                  |
                </span>
              )}
            </div>
          </Card>

          {/* 历史记录 */}
          <Card 
            title={
              <span>
                <HistoryOutlined style={{ marginRight: '8px' }} />
                测试历史
              </span>
            }
            extra={
              <Button 
                icon={<ClearOutlined />} 
                size="small"
                onClick={handleClearHistory}
                disabled={testHistory.length === 0}
              >
                清除
              </Button>
            }
          >
            <Table
              dataSource={testHistory}
              columns={historyColumns}
              rowKey="id"
              size="small"
              pagination={{ pageSize: 5 }}
              locale={{ emptyText: '暂无测试记录' }}
            />
          </Card>
        </Col>
      </Row>

      {/* 添加闪烁动画样式 */}
      <style>{`
        @keyframes blink {
          0%, 50% { opacity: 1; }
          51%, 100% { opacity: 0; }
        }
      `}</style>
    </div>
  );
};

export default StreamTestPage;


















