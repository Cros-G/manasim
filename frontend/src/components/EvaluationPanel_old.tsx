import React, { useState, useEffect } from 'react';
import { Drawer, Button, Select, Typography, Spin, Empty, Card, message, Divider, Switch, Space } from 'antd';
import { 
  FileTextOutlined, 
  CloseOutlined, 
  ReloadOutlined,
  DeleteOutlined,
  RobotOutlined,
  EyeOutlined,
  FileMarkdownOutlined
} from '@ant-design/icons';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import rehypeHighlight from 'rehype-highlight';
import rehypeRaw from 'rehype-raw';
import { evaluationApi } from '../services/api';

// 引入代码高亮样式
import 'highlight.js/styles/github.css';

// 添加光标闪烁样式和Markdown样式
const cursorStyle = `
  .cursor {
    animation: blink 1s infinite;
  }
  @keyframes blink {
    0%, 50% { opacity: 1; }
    51%, 100% { opacity: 0; }
  }
  
  .markdown-content {
    line-height: 1.6;
    color: #333;
  }
  
  .markdown-content h1,
  .markdown-content h2,
  .markdown-content h3,
  .markdown-content h4,
  .markdown-content h5,
  .markdown-content h6 {
    margin-top: 1.5em;
    margin-bottom: 0.5em;
    font-weight: 600;
    color: #1f2328;
  }
  
  .markdown-content h1 {
    font-size: 1.5em;
    border-bottom: 1px solid #d0d7de;
    padding-bottom: 0.3em;
  }
  
  .markdown-content h2 {
    font-size: 1.3em;
    border-bottom: 1px solid #d0d7de;
    padding-bottom: 0.3em;
  }
  
  .markdown-content h3 {
    font-size: 1.1em;
  }
  
  .markdown-content p {
    margin-bottom: 1em;
  }
  
  .markdown-content ul,
  .markdown-content ol {
    margin-bottom: 1em;
    padding-left: 2em;
  }
  
  .markdown-content li {
    margin-bottom: 0.25em;
  }
  
  .markdown-content code {
    background-color: rgba(175, 184, 193, 0.2);
    padding: 0.2em 0.4em;
    border-radius: 3px;
    font-family: 'SFMono-Regular', Consolas, 'Liberation Mono', Menlo, monospace;
    font-size: 0.85em;
  }
  
  .markdown-content pre {
    background-color: #f6f8fa;
    border-radius: 6px;
    padding: 1em;
    overflow-x: auto;
    margin-bottom: 1em;
  }
  
  .markdown-content pre code {
    background-color: transparent;
    padding: 0;
  }
  
  .markdown-content blockquote {
    border-left: 4px solid #d0d7de;
    padding-left: 1em;
    margin-left: 0;
    margin-bottom: 1em;
    color: #656d76;
  }
  
  .markdown-content table {
    border-collapse: collapse;
    width: 100%;
    margin-bottom: 1em;
  }
  
  .markdown-content th,
  .markdown-content td {
    border: 1px solid #d0d7de;
    padding: 0.5em;
    text-align: left;
  }
  
  .markdown-content th {
    background-color: #f6f8fa;
    font-weight: 600;
  }
  
  .markdown-content strong {
    font-weight: 600;
  }
  
  .markdown-content em {
    font-style: italic;
  }
`;

const { Option } = Select;
const { Text, Paragraph } = Typography;

interface EvaluationRecord {
  id: string;
  conversation_id: string;
  evaluation_content: string;
  model_used: string;
  conversation_history: string;
  created_at: string;
}

interface EvaluationPanelProps {
  visible: boolean;
  onClose: () => void;
  conversationId: string;
  canEvaluate: boolean;
}

// AI模型选项（与SystemSettings保持一致）
const AI_MODELS = [
  {
    value: 'gpt-4o',
    label: 'GPT-4o',
    provider: 'OpenAI'
  },
  {
    value: 'gpt-4o-mini',
    label: 'GPT-4o Mini', 
    provider: 'OpenAI'
  },
  {
    value: 'gpt-4-turbo',
    label: 'GPT-4 Turbo',
    provider: 'OpenAI'
  },
  {
    value: 'gpt-4',
    label: 'GPT-4',
    provider: 'OpenAI'
  },
  {
    value: 'qwen-plus',
    label: 'Qwen-Plus',
    provider: '阿里云'
  }
];

const EvaluationPanel: React.FC<EvaluationPanelProps> = ({
  visible,
  onClose,
  conversationId,
  canEvaluate
}) => {
  const [evaluations, setEvaluations] = useState<EvaluationRecord[]>([]);
  const [loading, setLoading] = useState(false);
  const [creating, setCreating] = useState(false);
  const [selectedModel, setSelectedModel] = useState<string>(''); // 空字符串表示使用系统默认
  const [streamingContent, setStreamingContent] = useState('');
  const [isStreaming, setIsStreaming] = useState(false);
  const [markdownPreview, setMarkdownPreview] = useState(true); // 默认开启Markdown预览
  const [historyMarkdownStates, setHistoryMarkdownStates] = useState<{[key: string]: boolean}>({});

  // 切换历史记录的Markdown预览状态
  const toggleHistoryMarkdown = (evaluationId: string) => {
    setHistoryMarkdownStates(prev => ({
      ...prev,
      [evaluationId]: !prev[evaluationId]
    }));
  };

  // 渲染内容：支持Markdown预览和纯文本
  const renderContent = (content: string, isMarkdown: boolean) => {
    if (isMarkdown) {
      return (
        <div className="markdown-content">
          <ReactMarkdown
            remarkPlugins={[remarkGfm]}
            rehypePlugins={[rehypeHighlight, rehypeRaw]}
          >
            {content}
          </ReactMarkdown>
        </div>
      );
    } else {
      return (
        <div style={{ whiteSpace: 'pre-wrap', fontFamily: 'monospace' }}>
          {content}
        </div>
      );
    }
  };

  // 加载评估记录
  const loadEvaluations = async () => {
    if (!conversationId) return;
    
    try {
      setLoading(true);
      const response = await evaluationApi.getEvaluationsByConversation(conversationId);
      setEvaluations(response.data.data);
    } catch (error) {
      console.error('加载评估记录失败:', error);
      message.error('加载评估记录失败');
    } finally {
      setLoading(false);
    }
  };

  // 流式评估
  const handleStreamEvaluation = async () => {
    if (!canEvaluate) {
      message.warning('对话消息数量不足，需要至少3条消息才能进行评估');
      return;
    }

    try {
      setCreating(true);
      setIsStreaming(true);
      setStreamingContent('');

      const requestData: any = { conversation_id: conversationId };
      if (selectedModel) {
        requestData.model = selectedModel;
      }

      // 发起流式请求
      console.log('[DEBUG] 开始流式评估请求');
      const response = await evaluationApi.streamEvaluation(requestData);
      console.log('[DEBUG] 获得响应:', response.status);
      
      const reader = response.body?.getReader();
      const decoder = new TextDecoder();

      if (!reader) {
        throw new Error('无法获取响应流');
      }

      let buffer = '';
      let currentEvaluationId = '';

      console.log('[DEBUG] 开始读取流式数据');
      while (true) {
        const { done, value } = await reader.read();
        if (done) {
          console.log('[DEBUG] 流式数据读取完成');
          break;
        }

        // 解码数据
        const chunk = decoder.decode(value, { stream: true });
        console.log('[DEBUG] 收到数据块:', chunk);
        buffer += chunk;
        
        // 处理SSE数据
        const lines = buffer.split('\n');
        buffer = lines.pop() || ''; // 保留不完整的行

        for (const line of lines) {
          if (line.trim().startsWith('data: ')) {
            try {
              const jsonStr = line.slice(6).trim();
              if (jsonStr) {
                const data = JSON.parse(jsonStr);
                console.log('[DEBUG] 解析SSE数据:', data);
              
                switch (data.type) {
                  case 'start':
                    currentEvaluationId = data.data.evaluationId;
                    message.info(`开始评估，使用模型: ${data.data.model}`);
                    break;
                  
                  case 'content':
                    console.log('[DEBUG] 更新内容:', data.data.content);
                    setStreamingContent(prev => prev + data.data.content);
                    break;
                  
                  case 'complete':
                    message.success('评估完成');
                    setIsStreaming(false);
                    // 刷新评估列表
                    await loadEvaluations();
                    setStreamingContent('');
                    break;
                  
                  case 'error':
                    throw new Error(data.data.message);
                }
              }
            } catch (parseError) {
              console.warn('解析SSE数据失败:', parseError, '原始行:', line);
            }
          }
        }
      }

    } catch (error) {
      console.error('流式评估失败:', error);
      message.error('流式评估失败');
      setIsStreaming(false);
      setStreamingContent('');
    } finally {
      setCreating(false);
    }
  };

  // 删除评估记录
  const handleDeleteEvaluation = async (evaluationId: string) => {
    try {
      await evaluationApi.deleteEvaluation(evaluationId);
      message.success('评估记录已删除');
      await loadEvaluations();
    } catch (error) {
      console.error('删除评估记录失败:', error);
      message.error('删除评估记录失败');
    }
  };

  // 格式化日期
  const formatDate = (dateString: string) => {
    return new Date(dateString).toLocaleString('zh-CN');
  };

  // 当面板打开时加载数据
  useEffect(() => {
    if (visible && conversationId) {
      loadEvaluations();
    }
  }, [visible, conversationId]);

  return (
    <>
      {/* 注入CSS样式 */}
      <style>{cursorStyle}</style>
      
      <Drawer
      title={
        <div style={{ display: 'flex', alignItems: 'center' }}>
          <FileTextOutlined style={{ marginRight: 8 }} />
          对话评估
        </div>
      }
      placement="right"
      width={500}
      onClose={onClose}
      open={visible}
      extra={
        <Button 
          icon={<ReloadOutlined />} 
          onClick={loadEvaluations}
          disabled={loading}
          size="small"
        >
          刷新
        </Button>
      }
    >
      {/* 创建评估区域 */}
      <Card 
        title="开始新评估" 
        size="small" 
        style={{ marginBottom: 16 }}
        extra={
          <Button
            type="primary"
            icon={<RobotOutlined />}
            onClick={handleStreamEvaluation}
            loading={creating}
            disabled={!canEvaluate}
          >
            开始整体评估
          </Button>
        }
      >
        <div style={{ marginBottom: 12 }}>
          <Text strong>评估模型：</Text>
        </div>
        <Select
          placeholder="选择评估模型（留空使用系统默认）"
          style={{ width: '100%' }}
          value={selectedModel}
          onChange={setSelectedModel}
          allowClear
          size="small"
        >
          {AI_MODELS.map(model => (
            <Option key={model.value} value={model.value}>
              {model.label} ({model.provider})
            </Option>
          ))}
        </Select>
        
        {!canEvaluate && (
          <div style={{ marginTop: 12, color: '#ff4d4f', fontSize: '12px' }}>
            ⚠️ 对话消息数量不足，需要至少3条消息才能进行评估
          </div>
        )}

        {/* 流式评估内容显示 */}
        {isStreaming && (
          <div style={{ 
            marginTop: 16, 
            padding: 12, 
            border: '1px solid #d9d9d9', 
            borderRadius: 6,
            backgroundColor: '#fafafa'
          }}>
            <div style={{ 
              display: 'flex', 
              alignItems: 'center', 
              justifyContent: 'space-between',
              marginBottom: 8,
              fontSize: '12px',
              color: '#666'
            }}>
              <div style={{ display: 'flex', alignItems: 'center' }}>
                <Spin size="small" style={{ marginRight: 8 }} />
                正在生成评估...
              </div>
              <Space size="small">
                <FileMarkdownOutlined style={{ color: markdownPreview ? '#1890ff' : '#ccc' }} />
                <Switch
                  size="small"
                  checked={markdownPreview}
                  onChange={setMarkdownPreview}
                  checkedChildren="MD"
                  unCheckedChildren="文本"
                />
              </Space>
            </div>
            <div style={{ 
              fontSize: '14px',
              lineHeight: '1.6',
              maxHeight: '200px',
              overflowY: 'auto'
            }}>
              {markdownPreview ? (
                <div>
                  {renderContent(streamingContent, true)}
                  <span className="cursor">|</span>
                </div>
              ) : (
                <div style={{ whiteSpace: 'pre-wrap', fontFamily: 'monospace' }}>
                  {streamingContent}
                  <span className="cursor">|</span>
                </div>
              )}
            </div>
          </div>
        )}
      </Card>

      <Divider orientation="left">评估历史</Divider>

      {/* 评估记录列表 */}
      <div style={{ flex: 1 }}>
        {loading ? (
          <div style={{ textAlign: 'center', padding: '50px 0' }}>
            <Spin size="large" />
          </div>
        ) : evaluations.length === 0 ? (
          <Empty 
            description="暂无评估记录"
            image={Empty.PRESENTED_IMAGE_SIMPLE}
          />
        ) : (
          <div style={{ maxHeight: 'calc(100vh - 400px)', overflowY: 'auto' }}>
            {evaluations.map((evaluation, index) => (
              <Card
                key={evaluation.id}
                size="small"
                style={{ marginBottom: 12 }}
                title={
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span>评估 #{evaluations.length - index}</span>
                    <Space size="small">
                      <Button
                        type="text"
                        size="small"
                        icon={<EyeOutlined />}
                        onClick={() => toggleHistoryMarkdown(evaluation.id)}
                        title={historyMarkdownStates[evaluation.id] ? '切换到纯文本' : '切换到Markdown预览'}
                      >
                        {historyMarkdownStates[evaluation.id] ? 'MD' : '文本'}
                      </Button>
                      <Button
                        type="text"
                        size="small"
                        icon={<DeleteOutlined />}
                        onClick={() => handleDeleteEvaluation(evaluation.id)}
                        danger
                      />
                    </Space>
                  </div>
                }
                extra={
                  <div style={{ fontSize: '12px', color: '#666' }}>
                    {evaluation.model_used}
                  </div>
                }
              >
                <div style={{ marginBottom: 8, fontSize: '12px', color: '#666' }}>
                  {formatDate(evaluation.created_at)}
                </div>
                <div style={{ 
                  fontSize: '14px',
                  lineHeight: '1.6'
                }}>
                  {renderContent(evaluation.evaluation_content, historyMarkdownStates[evaluation.id] || false)}
                </div>
              </Card>
            ))}
          </div>
        )}
      </div>
    </Drawer>
    </>
  );
};

export default EvaluationPanel;
