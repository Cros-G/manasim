/**
 * 两步式评估调试视图
 * Step 1: 三路并行评估
 *   - Classic: 信息传递、异议处理、一般环节
 *   - H版: 诉求对齐、边界管理、一般环节
 * Step 2: 基于三路结果生成总体报告
 */

import React, { useState, useRef } from 'react';
import {
  Card,
  Button,
  Alert,
  Space,
  Typography,
  Collapse,
  Spin,
  Tag,
  message
} from 'antd';
import {
  ArrowLeftOutlined,
  PlayCircleOutlined,
  CheckCircleOutlined,
  CloseCircleOutlined,
  LoadingOutlined,
  CopyOutlined
} from '@ant-design/icons';
import ReactMarkdown from 'react-markdown';
import { Prism as SyntaxHighlighter } from 'react-syntax-highlighter';
import { vscDarkPlus } from 'react-syntax-highlighter/dist/esm/styles/prism';
import { evaluationApi } from '../services/api';
import { decideSseFallback } from '../utils/sseFallback';

const { Text, Title, Paragraph } = Typography;
const { Panel } = Collapse;

type VariantType = 'classic' | 'h';

interface TwoStepDebugViewProps {
  conversationId: string;
  variant?: VariantType;  // 场景版本：classic（默认）或 h
  onBack: () => void;
  onClose: () => void;
}

interface ThreeWayResultItem {
  status: 'success' | 'error';
  output?: string;
  error?: string;
  elapsedTime: number;
  promptId?: string;
  apiRequest?: any;
}

interface ThreeWayResult {
  infoDelivery: ThreeWayResultItem;
  objectionHandling: ThreeWayResultItem;
  generalSections: ThreeWayResultItem;
}

type Step1Status = 'idle' | 'loading' | 'success' | 'error';
type Step2Status = 'idle' | 'loading' | 'success' | 'error';

const TwoStepDebugView: React.FC<TwoStepDebugViewProps> = ({
  conversationId,
  variant = 'classic',
  onBack,
  onClose
}) => {
  // 根据版本设置标签
  const isHVariant = variant === 'h';
  const labels = {
    title: isHVariant ? 'H版整体评估报告生成（两步式调试）' : '整体评估报告生成（两步式调试）',
    step1Title: isHVariant ? 'Step 1: 三路并行评估（H版）' : 'Step 1: 三路并行评估',
    step1Desc: isHVariant 
      ? '并行执行三路评估：诉求对齐、边界管理、一般环节。每个评估独立进行，互不影响。'
      : '并行执行三路评估：信息传递、异议处理、一般环节。每个评估独立进行，互不影响。',
    infoLabel: isHVariant ? '诉求对齐评估' : '信息传递评估',
    objectionLabel: isHVariant ? '边界管理评估' : '异议处理评估',
    generalLabel: '一般环节评估'
  };
  // Step 1 状态
  const [step1Status, setStep1Status] = useState<Step1Status>('idle');
  const [step1Results, setStep1Results] = useState<ThreeWayResult | null>(null);
  const [step1Error, setStep1Error] = useState<string>('');
  const [step1ElapsedTime, setStep1ElapsedTime] = useState<number>(0);

  // Step 2 状态
  const [step2Status, setStep2Status] = useState<Step2Status>('idle');
  const [step2Output, setStep2Output] = useState<string>('');
  const [step2Error, setStep2Error] = useState<string>('');
  const [step2ElapsedTime, setStep2ElapsedTime] = useState<number>(0);
  const [step2Context, setStep2Context] = useState<any>(null);

  // 用于中断SSE连接
  const abortControllerRef = useRef<AbortController | null>(null);

  /**
   * 执行 Step 1: 三路并行评估
   */
  const handleStep1 = async () => {
    setStep1Status('loading');
    setStep1Error('');
    setStep1Results(null);

    const startTime = Date.now();

    try {
      const response = await evaluationApi.debugThreeWay({ conversationId, variant });

      const elapsedTime = Date.now() - startTime;
      setStep1ElapsedTime(elapsedTime);

      if (response.data && response.data.data) {
        setStep1Results(response.data.data);
        setStep1Status('success');
        message.success(`三路评估完成！耗时 ${(elapsedTime / 1000).toFixed(1)}s`);
      } else {
        throw new Error('响应数据格式错误');
      }
    } catch (error: any) {
      console.error('❌ Step 1 失败:', error);
      const errorMsg = error.response?.data?.message || error.message || '三路评估失败';
      setStep1Error(errorMsg);
      setStep1Status('error');
      message.error(`三路评估失败: ${errorMsg}`);
    }
  };

  /**
   * 执行 Step 2: 生成总体报告（流式）
   */
  const handleStep2 = async () => {
    if (!step1Results) {
      message.warning('请先完成 Step 1');
      return;
    }

    setStep2Status('loading');
    setStep2Error('');
    setStep2Output('');
    setStep2Context(null);

    const startTime = Date.now();

    // Bug #16 修复：跟踪是否收到完结/内容事件，流结束后兜底决策
    let receivedComplete = false;
    let receivedAnyChunk = false;

    try {
      // 创建 AbortController
      const abortController = new AbortController();
      abortControllerRef.current = abortController;

      const response = await evaluationApi.debugOverallSummary({
        conversationId,
        threeWayResults: step1Results,
        variant
      }, abortController.signal);

      if (!response.ok) {
        throw new Error(`HTTP ${response.status}: ${response.statusText}`);
      }

      if (!response.body) {
        throw new Error('响应体为空');
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';

      while (true) {
        const { done, value } = await reader.read();

        if (done) {
          break;
        }

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop() || '';

        for (const line of lines) {
          if (line.startsWith('data: ')) {
            const jsonStr = line.slice(6);

            try {
              const event = JSON.parse(jsonStr);

              switch (event.type) {
                case 'status':
                  console.log('📌 状态:', event.message);
                  break;

                case 'context':
                  console.log('📋 上下文信息已接收:', event.data);
                  setStep2Context(event.data);
                  break;

                case 'chunk':
                  receivedAnyChunk = true;
                  setStep2Output(prev => prev + event.content);
                  break;

                case 'complete':
                  receivedComplete = true;
                  const elapsedTime = Date.now() - startTime;
                  setStep2ElapsedTime(elapsedTime);
                  setStep2Status('success');
                  message.success(`总体报告生成完成！耗时 ${(elapsedTime / 1000).toFixed(1)}s`);
                  break;

                case 'done':
                  // 流结束
                  break;

                case 'error':
                  throw new Error(event.message || '生成总体报告失败');

                default:
                  console.warn('未知事件类型:', event.type);
              }
            } catch (parseError) {
              console.warn('解析SSE事件失败:', parseError);
            }
          }
        }
      }

      // Bug #16 修复：流正常结束但未收到 complete 事件 → 兜底
      const fallback = decideSseFallback({
        receivedTerminator: receivedComplete,
        receivedAnyContent: receivedAnyChunk,
      });
      if (fallback) {
        const elapsedTime = Date.now() - startTime;
        setStep2ElapsedTime(elapsedTime);
        if (fallback.outcome === 'partial-success') {
          setStep2Status('success');
          message.warning(fallback.message);
        } else {
          setStep2Error(fallback.message);
          setStep2Status('error');
          message.error(fallback.message);
        }
      }
    } catch (error: any) {
      if (error.name === 'AbortError') {
        console.log('⚠️  Step 2 已取消（用户关闭弹窗）');
        // 不更新状态，因为弹窗可能已经关闭
        return;
      }
      
      console.error('❌ Step 2 失败:', error);
      const errorMsg = error.message || '生成总体报告失败';
      setStep2Error(errorMsg);
      setStep2Status('error');
      message.error(`生成总体报告失败: ${errorMsg}`);
    } finally {
      abortControllerRef.current = null;
    }
  };

  /**
   * 复制结果到剪贴板
   */
  const handleCopy = (content: string, label: string) => {
    navigator.clipboard.writeText(content)
      .then(() => message.success(`${label}已复制到剪贴板`))
      .catch(() => message.error('复制失败'));
  };

  /**
   * 渲染三路评估结果的单个面板
   */
  const renderResultPanel = (
    title: string,
    result: ThreeWayResultItem,
    key: string
  ) => {
    const statusIcon = result.status === 'success' 
      ? <CheckCircleOutlined style={{ color: '#52c41a' }} />
      : <CloseCircleOutlined style={{ color: '#ff4d4f' }} />;

    const statusTag = result.status === 'success'
      ? <Tag color="success">成功</Tag>
      : <Tag color="error">失败</Tag>;

    return (
      <Panel
        header={
          <Space>
            {statusIcon}
            <Text strong>{title}</Text>
            {statusTag}
            <Text type="secondary">({(result.elapsedTime / 1000).toFixed(1)}s)</Text>
            {result.promptId && <Tag color="geekblue" style={{ fontSize: 11 }}>{result.promptId}</Tag>}
          </Space>
        }
        key={key}
      >
        {/* API 请求 JSON */}
        {result.apiRequest && (
          <Collapse
            size="small"
            style={{ marginBottom: 12 }}
            items={[{
              key: `${key}-api-request`,
              label: (
                <Text strong style={{ fontSize: 12 }}>AI 输入（请求 JSON）</Text>
              ),
              extra: (
                <Button
                  size="small"
                  icon={<CopyOutlined />}
                  onClick={(e) => {
                    e.stopPropagation();
                    navigator.clipboard.writeText(JSON.stringify(result.apiRequest, null, 2))
                      .then(() => message.success('已复制请求 JSON'))
                      .catch(() => message.error('复制失败'));
                  }}
                >
                  复制
                </Button>
              ),
              children: (
                <pre style={{
                  maxHeight: 400,
                  overflow: 'auto',
                  padding: 12,
                  backgroundColor: '#1e1e1e',
                  color: '#d4d4d4',
                  borderRadius: 4,
                  fontSize: 11,
                  lineHeight: 1.5,
                  whiteSpace: 'pre-wrap',
                  wordBreak: 'break-word',
                  margin: 0
                }}>
                  {JSON.stringify(result.apiRequest, null, 2)}
                </pre>
              )
            }]}
          />
        )}

        {result.status === 'success' && result.output ? (
          <div>
            <div style={{ marginBottom: 8, textAlign: 'right' }}>
              <Button
                size="small"
                icon={<CopyOutlined />}
                onClick={() => handleCopy(result.output!, `${title}结果`)}
              >
                复制
              </Button>
            </div>
            <div style={{ 
              maxHeight: '400px', 
              overflow: 'auto', 
              backgroundColor: '#f5f5f5', 
              padding: '12px', 
              borderRadius: '4px' 
            }}>
              <ReactMarkdown
                components={{
                  code({ className, children }) {
                    const match = /language-(\w+)/.exec(className || '');
                    const isInline = !className;
                    return !isInline && match ? (
                      <SyntaxHighlighter
                        style={vscDarkPlus as any}
                        language={match[1]}
                        PreTag="div"
                      >
                        {String(children).replace(/\n$/, '')}
                      </SyntaxHighlighter>
                    ) : (
                      <code className={className}>
                        {children}
                      </code>
                    );
                  }
                }}
              >
                {result.output}
              </ReactMarkdown>
            </div>
          </div>
        ) : (
          <Alert
            type="error"
            message="评估失败"
            description={result.error || '未知错误'}
          />
        )}
      </Panel>
    );
  };

  return (
    <div>
      {/* 顶部操作栏 */}
      <div style={{ marginBottom: 16, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <Button icon={<ArrowLeftOutlined />} onClick={onBack}>
          返回选择
        </Button>
        <Space>
          <Title level={4} style={{ margin: 0 }}>{labels.title}</Title>
          {isHVariant && <Tag color="orange">H版</Tag>}
        </Space>
        <div style={{ width: 100 }} /> {/* 占位，保持居中 */}
      </div>

      {/* Step 1: 三路并行评估 */}
      <Card
        title={
          <Space>
            <Text strong>{labels.step1Title}</Text>
            {step1Status === 'loading' && <Spin indicator={<LoadingOutlined spin />} />}
            {step1Status === 'success' && <CheckCircleOutlined style={{ color: '#52c41a' }} />}
            {step1Status === 'error' && <CloseCircleOutlined style={{ color: '#ff4d4f' }} />}
          </Space>
        }
        style={{ marginBottom: 16 }}
        extra={
          <Button
            type="primary"
            icon={<PlayCircleOutlined />}
            onClick={handleStep1}
            loading={step1Status === 'loading'}
            disabled={step1Status === 'loading'}
          >
            {step1Status === 'idle' ? '开始执行' : '重新执行'}
          </Button>
        }
      >
        <Paragraph type="secondary">
          {labels.step1Desc}
        </Paragraph>

        {step1Status === 'loading' && (
          <Alert
            type="info"
            message="正在执行三路并行评估..."
            description="请稍候，这可能需要1-2分钟"
            showIcon
          />
        )}

        {step1Status === 'error' && (
          <Alert
            type="error"
            message="三路评估失败"
            description={step1Error}
            showIcon
            action={
              <Button size="small" onClick={handleStep1}>
                重试
              </Button>
            }
          />
        )}

        {step1Status === 'success' && step1Results && (
          <div>
            <Alert
              type="success"
              message={`三路评估全部完成！总耗时 ${(step1ElapsedTime / 1000).toFixed(1)}s`}
              showIcon
              style={{ marginBottom: 16 }}
            />
            <Collapse>
              {renderResultPanel(labels.infoLabel, step1Results.infoDelivery, 'info')}
              {renderResultPanel(labels.objectionLabel, step1Results.objectionHandling, 'objection')}
              {renderResultPanel(labels.generalLabel, step1Results.generalSections, 'general')}
            </Collapse>
          </div>
        )}
      </Card>

      {/* Step 2: 生成总体报告 */}
      <Card
        title={
          <Space>
            <Text strong>Step 2: 生成总体报告</Text>
            {step2Status === 'loading' && <Spin indicator={<LoadingOutlined spin />} />}
            {step2Status === 'success' && <CheckCircleOutlined style={{ color: '#52c41a' }} />}
            {step2Status === 'error' && <CloseCircleOutlined style={{ color: '#ff4d4f' }} />}
          </Space>
        }
        extra={
          <Button
            type="primary"
            icon={<PlayCircleOutlined />}
            onClick={handleStep2}
            loading={step2Status === 'loading'}
            disabled={step1Status !== 'success' || step2Status === 'loading'}
          >
            生成总体报告
          </Button>
        }
      >
        <Paragraph type="secondary">
          基于三路评估结果，调用AI生成综合性的总体评估报告。
        </Paragraph>

        {step1Status !== 'success' && (
          <Alert
            type="warning"
            message="请先完成 Step 1"
            description="只有三路评估全部成功后，才能生成总体报告"
            showIcon
          />
        )}

        {step2Status === 'loading' && (
          <Alert
            type="info"
            message="正在流式生成总体报告..."
            description="请稍候，AI正在分析三路评估结果"
            showIcon
          />
        )}

        {step2Status === 'error' && (
          <Alert
            type="error"
            message="生成总体报告失败"
            description={step2Error}
            showIcon
            action={
              <Button size="small" onClick={handleStep2}>
                重试
              </Button>
            }
          />
        )}

        {/* Step 2 AI 输入 */}
        {step2Context?.apiRequest && (
          <Collapse
            size="small"
            style={{ marginTop: 16, marginBottom: 0 }}
            items={[{
              key: 'step2-api-request',
              label: (
                <Space>
                  <Text strong style={{ fontSize: 12 }}>AI 输入（总体报告请求 JSON）</Text>
                  {step2Context.promptId && <Tag color="geekblue" style={{ fontSize: 11 }}>{step2Context.promptId}</Tag>}
                  {step2Context.model && <Tag color="orange" style={{ fontSize: 11 }}>{step2Context.model}</Tag>}
                </Space>
              ),
              extra: (
                <Button
                  size="small"
                  icon={<CopyOutlined />}
                  onClick={(e) => {
                    e.stopPropagation();
                    navigator.clipboard.writeText(JSON.stringify(step2Context.apiRequest, null, 2))
                      .then(() => message.success('已复制请求 JSON'))
                      .catch(() => message.error('复制失败'));
                  }}
                >
                  复制
                </Button>
              ),
              children: (
                <pre style={{
                  maxHeight: 500,
                  overflow: 'auto',
                  padding: 12,
                  backgroundColor: '#1e1e1e',
                  color: '#d4d4d4',
                  borderRadius: 4,
                  fontSize: 11,
                  lineHeight: 1.5,
                  whiteSpace: 'pre-wrap',
                  wordBreak: 'break-word',
                  margin: 0
                }}>
                  {JSON.stringify(step2Context.apiRequest, null, 2)}
                </pre>
              )
            }]}
          />
        )}

        {(step2Status === 'loading' || step2Status === 'success') && step2Output && (
          <div style={{ marginTop: 16 }}>
            <div style={{ marginBottom: 8, textAlign: 'right' }}>
              <Button
                size="small"
                icon={<CopyOutlined />}
                onClick={() => handleCopy(step2Output, '总体报告')}
              >
                复制结果
              </Button>
            </div>
            <div style={{
              maxHeight: '500px',
              overflow: 'auto',
              backgroundColor: '#f5f5f5',
              padding: '16px',
              borderRadius: '4px',
              border: '1px solid #d9d9d9'
            }}>
              <ReactMarkdown
                components={{
                  code({ className, children }) {
                    const match = /language-(\w+)/.exec(className || '');
                    const isInline = !className;
                    return !isInline && match ? (
                      <SyntaxHighlighter
                        style={vscDarkPlus as any}
                        language={match[1]}
                        PreTag="div"
                      >
                        {String(children).replace(/\n$/, '')}
                      </SyntaxHighlighter>
                    ) : (
                      <code className={className}>
                        {children}
                      </code>
                    );
                  }
                }}
              >
                {step2Output}
              </ReactMarkdown>
            </div>
            {step2Status === 'success' && (
              <Alert
                type="success"
                message={`总体报告生成完成！耗时 ${(step2ElapsedTime / 1000).toFixed(1)}s`}
                showIcon
                style={{ marginTop: 16 }}
              />
            )}
          </div>
        )}
      </Card>
    </div>
  );
};

export default TwoStepDebugView;

