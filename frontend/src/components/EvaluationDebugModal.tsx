/**
 * 评估提示词调试弹窗
 * 用于单独测试特定的评估提示词，查看原始流式输出
 */

import React, { useState, useEffect, useRef } from 'react';
import { 
  Modal, 
  Radio, 
  Button, 
  Alert, 
  Space, 
  Typography, 
  Card, 
  Tag,
  message,
  Spin,
  Select,
  Switch,
  Collapse
} from 'antd';
import { 
  BugOutlined, 
  CopyOutlined, 
  ReloadOutlined, 
  CheckCircleOutlined,
  CloseCircleOutlined,
  LoadingOutlined,
  DownloadOutlined
} from '@ant-design/icons';
import ReactMarkdown from 'react-markdown';
import { Prism as SyntaxHighlighter } from 'react-syntax-highlighter';
import { vscDarkPlus } from 'react-syntax-highlighter/dist/esm/styles/prism';
import TwoStepDebugView from './TwoStepDebugView';
import { evaluationStandardApi, evaluationApi, API_BASE_URL } from '../services/api';
import { decideSseFallback } from '../utils/sseFallback';

const { Text, Paragraph } = Typography;
const { Option } = Select;

// Classic 版提示词类型
type ClassicPromptType = 'info_delivery_batch' | 'info_delivery_overall' | 'objection_handling_batch' | 'general_sections_batch' | 'overall_summary_two_step';
// H 版提示词类型
type HVariantPromptType = 'h_general_sections_batch' | 'h_demand_alignment_batch' | 'h_boundary_management_batch' | 'h_overall_summary' | 'h_overall_summary_two_step';
// 所有提示词类型
type PromptType = ClassicPromptType | HVariantPromptType;
// 场景版本
type VariantType = 'classic' | 'h';

type DebugStatus = 'idle' | 'loading' | 'success' | 'error';

interface EvaluationDebugModalProps {
  visible: boolean;
  conversationId: string;
  onClose: () => void;
}

interface DebugContext {
  conversationId: string;
  sceneId: string;
  model: string;
  promptType: PromptType;
  promptId?: string;
  apiRequest?: any;
}

const EvaluationDebugModal: React.FC<EvaluationDebugModalProps> = ({
  visible,
  conversationId,
  onClose
}) => {
  // 状态管理
  const [step, setStep] = useState<'select' | 'result'>('select');
  const [variant, setVariant] = useState<VariantType>('classic');
  const [promptType, setPromptType] = useState<PromptType>('info_delivery_batch');
  const [output, setOutput] = useState<string>('');
  const [status, setStatus] = useState<DebugStatus>('idle');
  const [errorMessage, setErrorMessage] = useState<string>('');
  const [elapsedTime, setElapsedTime] = useState<number>(0);
  const [context, setContext] = useState<DebugContext | null>(null);
  
  // 评估标准选择
  const [standards, setStandards] = useState<any[]>([]);
  const [selectedStandardId, setSelectedStandardId] = useState<string | undefined>(undefined);
  const [loadingStandards, setLoadingStandards] = useState<boolean>(false);
  
  // Global 模式（使用英文提示词）
  const [globalMode, setGlobalMode] = useState<boolean>(false);
  
  // 用于中断SSE连接
  const abortControllerRef = useRef<AbortController | null>(null);

  // 加载评估标准列表
  useEffect(() => {
    if (visible) {
      loadStandards();
    }
  }, [visible]);

  const loadStandards = async () => {
    setLoadingStandards(true);
    try {
      const response = await evaluationStandardApi.getAllStandards();
      console.log('📊 加载评估标准响应:', response);
      
      // API 返回格式: { data: [...], message: "..." }
      let standardsList = [];
      const responseData = response.data;
      
      if (responseData && Array.isArray(responseData.data)) {
        // 标准格式: response.data.data 是数组
        standardsList = responseData.data;
      } else if (Array.isArray(responseData)) {
        // 兜底: response.data 直接是数组
        standardsList = responseData;
      }
      
      console.log('📋 评估标准列表:', standardsList);
      setStandards(standardsList);
      // 默认不选择（使用激活的标准）
      setSelectedStandardId(undefined);
    } catch (error: any) {
      console.error('❌ 加载评估标准失败:', error);
      message.error('加载评估标准失败');
      setStandards([]); // 确保出错时也是数组
    } finally {
      setLoadingStandards(false);
    }
  };

  // 提示词名称映射
  const promptNameMap: Record<string, string> = {
    // Classic 中文
    'prompt_eval_info_delivery_batch': '信息传递 - 逐条评估',
    'prompt_eval_info_delivery_overall': '信息传递 - 整体评估',
    'prompt_eval_objection_handling_batch': '异议处理 - 批量评估',
    'prompt_eval_general_sections_batch': '一般环节 - 批量评估',
    'prompt_overall_summary': '总体简报',
    // Classic 英文
    'prompt_eval_info_delivery_batch_en': '信息传递 - 逐条评估',
    'prompt_eval_info_delivery_overall_en': '信息传递 - 整体评估',
    'prompt_eval_objection_handling_batch_en': '异议处理 - 批量评估',
    'prompt_eval_general_sections_batch_en': '一般环节 - 批量评估',
    'prompt_eval_overall_summary_en': '总体简报',
    // H版 中文
    'prompt_eval_h_demand_alignment_batch': '诉求对齐 - 逐条评估',
    'prompt_eval_h_demand_alignment_overall': '诉求对齐 - 整体评估',
    'prompt_eval_h_boundary_management_batch': '边界管理 - 批量评估',
    'prompt_eval_h_general_sections_batch': '一般环节 - 批量评估',
    'prompt_eval_h_overall_summary': '总体简报',
    // H版 英文
    'prompt_eval_h_demand_alignment_batch_en': '诉求对齐 - 逐条评估',
    'prompt_eval_h_demand_alignment_overall_en': '诉求对齐 - 整体评估',
    'prompt_eval_h_boundary_management_batch_en': '边界管理 - 批量评估',
    'prompt_eval_h_general_sections_batch_en': '一般环节 - 批量评估',
    'prompt_eval_h_overall_summary_en': '总体简报',
  };

  // 转义HTML特殊字符
  const escapeHtml = (text: string) => {
    return text
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#039;')
      .replace(/\n/g, '<br/>');
  };

  // 下载评估提示词
  const handleDownloadPrompts = async () => {
    try {
      const lang = globalMode ? 'en' : 'zh';
      const response = await evaluationApi.getEvaluationPrompts(variant, lang);
      
      const data = response.data?.data;
      if (!data || !data.prompts || data.prompts.length === 0) {
        message.warning('没有找到相应的提示词');
        return;
      }
      
      // 组装HTML表格内容
      const variantLabel = variant === 'classic' ? 'Classic（经典版）' : 'H版';
      const langLabel = lang === 'zh' ? '中文' : '英文';
      
      let html = `<!DOCTYPE html>
<html>
<head>
  <meta charset="UTF-8">
  <title>评估提示词 - ${variantLabel} ${langLabel}</title>
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; padding: 20px; max-width: 1200px; margin: 0 auto; }
    h1 { color: #333; border-bottom: 2px solid #1890ff; padding-bottom: 10px; }
    .meta { color: #666; margin-bottom: 20px; }
    table { width: 100%; border-collapse: collapse; margin-top: 20px; }
    th, td { border: 1px solid #ddd; padding: 12px; text-align: left; vertical-align: top; }
    th { background-color: #f5f5f5; font-weight: bold; width: 180px; }
    td { background-color: #fff; }
    .prompt-content { font-family: 'SF Mono', Monaco, 'Courier New', monospace; font-size: 13px; line-height: 1.6; white-space: pre-wrap; word-break: break-word; }
  </style>
</head>
<body>
  <h1>评估提示词导出</h1>
  <div class="meta">
    <p><strong>版本:</strong> ${variantLabel}</p>
    <p><strong>语言:</strong> ${langLabel}</p>
    <p><strong>导出时间:</strong> ${new Date().toLocaleString('zh-CN')}</p>
  </div>
  <table>
    <thead>
      <tr>
        <th>提示词类型</th>
        <th>完整提示词</th>
      </tr>
    </thead>
    <tbody>`;

      for (const prompt of data.prompts) {
        const displayName = promptNameMap[prompt.id] || prompt.name || prompt.id;
        html += `
      <tr>
        <td>${escapeHtml(displayName)}</td>
        <td><div class="prompt-content">${escapeHtml(prompt.template)}</div></td>
      </tr>`;
      }

      html += `
    </tbody>
  </table>
</body>
</html>`;
      
      // 创建下载
      const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `evaluation_prompts_${variant}_${lang}_${new Date().toISOString().slice(0,10)}.html`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
      
      message.success(`已下载 ${variantLabel} ${langLabel} 评估提示词`);
    } catch (error: any) {
      console.error('❌ 下载提示词失败:', error);
      message.error('下载提示词失败: ' + (error.message || '未知错误'));
    }
  };

  // 根据选项 value 和 global 模式获取 prompt ID
  const getPromptId = (value: string, isGlobal: boolean): string | string[] => {
    const suffix = isGlobal ? '_en' : '';
    const map: Record<string, string | string[]> = {
      'info_delivery_batch': `prompt_eval_info_delivery_batch${suffix}`,
      'info_delivery_overall': `prompt_eval_info_delivery_overall${suffix}`,
      'objection_handling_batch': `prompt_eval_objection_handling_batch${suffix}`,
      'general_sections_batch': `prompt_eval_general_sections_batch${suffix}`,
      'overall_summary_two_step': [
        `prompt_eval_info_delivery_batch${suffix}`,
        `prompt_eval_objection_handling_batch${suffix}`,
        `prompt_eval_general_sections_batch${suffix}`,
        isGlobal ? 'prompt_eval_overall_summary_en' : 'prompt_overall_summary',
      ],
      'h_general_sections_batch': `prompt_eval_h_general_sections_batch${suffix}`,
      'h_demand_alignment_batch': `prompt_eval_h_demand_alignment_batch${suffix}`,
      'h_boundary_management_batch': `prompt_eval_h_boundary_management_batch${suffix}`,
      'h_overall_summary': `prompt_eval_h_overall_summary${suffix}`,
      'h_overall_summary_two_step': [
        `prompt_eval_h_general_sections_batch${suffix}`,
        `prompt_eval_h_demand_alignment_batch${suffix}`,
        `prompt_eval_h_boundary_management_batch${suffix}`,
        `prompt_eval_h_overall_summary${suffix}`,
      ],
    };
    return map[value] || value;
  };

  // Classic 版提示词选项
  const classicPromptOptions = [
    {
      value: 'info_delivery_batch' as PromptType,
      label: '批量信息传递评估（逐条模式）',
      description: '对每条关键信息按所有评估标准评估，输出每条信息的各标准评分'
    },
    {
      value: 'info_delivery_overall' as PromptType,
      label: '信息传递整体评估（整体模式）',
      description: '对所有关键信息整体按评估标准评估，输出一个总体的各标准评分'
    },
    {
      value: 'objection_handling_batch' as PromptType,
      label: '批量异议处理评估',
      description: '评估所有异议的处理情况，一次AI调用评估所有异议'
    },
    {
      value: 'general_sections_batch' as PromptType,
      label: '批量一般环节评估',
      description: '一次性评估所有一般环节（开场、探询、收尾等），输出每个环节的评分'
    },
    {
      value: 'overall_summary_two_step' as PromptType,
      label: '整体评估报告生成（两步式）',
      description: 'Step 1: 并行执行三路评估（信息传递、异议处理、一般环节）；Step 2: 基于三路结果生成总体报告'
    }
  ];

  // H 版提示词选项
  const hVariantPromptOptions = [
    {
      value: 'h_general_sections_batch' as PromptType,
      label: 'H版一般环节评估',
      description: '评估情绪承接、结束记录环节，检验客服的情绪管理和收尾能力'
    },
    {
      value: 'h_demand_alignment_batch' as PromptType,
      label: 'H版诉求对齐评估',
      description: '评估事实对齐、选项呈现环节，检验客服对核心诉求的理解和回应（引用核心诉求）'
    },
    {
      value: 'h_boundary_management_batch' as PromptType,
      label: 'H版边界管理评估',
      description: '评估客服对客户升级话术的应对能力（引用升级话术）'
    },
    {
      value: 'h_overall_summary' as PromptType,
      label: 'H版总体简报',
      description: '基于各环节评估结果生成总体简报'
    },
    {
      value: 'h_overall_summary_two_step' as PromptType,
      label: 'H版整体评估报告（两步式）',
      description: 'Step 1: 并行执行三路评估（诉求对齐、边界管理、一般环节）；Step 2: 基于三路结果生成总体报告'
    }
  ];

  // 根据版本选择提示词选项
  const promptOptions = variant === 'classic' ? classicPromptOptions : hVariantPromptOptions;

  // 切换版本时重置提示词类型
  const handleVariantChange = (newVariant: VariantType) => {
    setVariant(newVariant);
    // 重置为对应版本的第一个选项
    if (newVariant === 'classic') {
      setPromptType('info_delivery_batch');
    } else {
      setPromptType('h_general_sections_batch');
    }
  };

  // 重置状态
  const resetState = () => {
    // 先中断请求（静默处理，不触发错误提示）
    if (abortControllerRef.current) {
      try {
        abortControllerRef.current.abort();
      } catch {
        // 忽略 abort 相关的错误
      }
      abortControllerRef.current = null;
    }
    
    setStep('select');
    setVariant('classic');
    setPromptType('info_delivery_batch');
    setOutput('');
    setStatus('idle');
    setErrorMessage('');
    setElapsedTime(0);
    setContext(null);
    setSelectedStandardId(undefined);
    setGlobalMode(false);
  };

  // 关闭弹窗
  const handleClose = () => {
    // 先中断请求
    if (abortControllerRef.current) {
      try {
        abortControllerRef.current.abort();
      } catch {
        // 忽略 abort 相关的错误
      }
      abortControllerRef.current = null;
    }
    resetState();
    onClose();
  };

  // 开始调试
  const handleDebug = async () => {
    // 如果选择了两步式调试，直接切换到result步骤（由TwoStepDebugView处理）
    if (promptType === 'overall_summary_two_step' || promptType === 'h_overall_summary_two_step') {
      setStep('result');
      return;
    }

    setStep('result');
    setStatus('loading');
    setOutput('');
    setErrorMessage('');
    setContext(null);
    const startTime = Date.now();

    // 创建AbortController用于取消请求
    abortControllerRef.current = new AbortController();

    // Bug #16 修复：用 local 变量跟踪关键事件，避免依赖闭包过期的 status
    let receivedComplete = false;
    let receivedAnyChunk = false;

    try {
      const response = await fetch(`${API_BASE_URL}/evaluations/debug`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          conversationId,
          promptType,
          standardId: selectedStandardId,
          global: globalMode  // 传递 global 模式标志
        }),
        signal: abortControllerRef.current.signal
      });

      if (!response.ok) {
        throw new Error(`HTTP ${response.status}: ${response.statusText}`);
      }

      if (!response.body) {
        throw new Error('响应体为空');
      }

      // 读取SSE流
      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';

      while (true) {
        const { done, value } = await reader.read();
        
        if (done) {
          console.log('✅ SSE流读取完成');
          break;
        }

        // 解码数据
        buffer += decoder.decode(value, { stream: true });
        
        // 按行分割
        const lines = buffer.split('\n');
        buffer = lines.pop() || ''; // 保留最后一行（可能不完整）

        // 处理每一行
        for (const line of lines) {
          if (line.trim() === '') continue;
          
          if (line.startsWith('data: ')) {
            try {
              const data = JSON.parse(line.slice(6));
              
              switch (data.type) {
                case 'connected':
                  console.log('🔗 SSE连接成功');
                  break;
                
                case 'status':
                  console.log('📊 状态更新:', data.message);
                  break;
                
                case 'context':
                  console.log('📝 上下文信息:', data.data);
                  setContext(data.data);
                  break;
                
                case 'chunk':
                  // 累加输出内容
                  receivedAnyChunk = true;
                  setOutput(prev => prev + data.content);
                  break;
                
                case 'complete':
                  console.log('✅ 评估完成:', data);
                  receivedComplete = true;
                  setElapsedTime(data.elapsedTime || (Date.now() - startTime));
                  setStatus('success');
                  break;
                
                case 'done':
                  console.log('🏁 SSE流结束');
                  break;
                
                case 'error':
                  throw new Error(data.message || '评估失败');
                
                default:
                  console.warn('⚠️  未知的SSE事件类型:', data.type);
              }
            } catch (parseError) {
              console.error('❌ 解析SSE数据失败:', parseError, 'Line:', line);
            }
          }
        }
      }

      // Bug #16 修复：流结束后用 decideSseFallback 决定终态
      // 旧代码 `if (status === 'loading')` 用了闭包过期的 status，判断不可靠
      const fallback = decideSseFallback({ receivedTerminator: receivedComplete, receivedAnyContent: receivedAnyChunk });
      if (fallback) {
        setElapsedTime(Date.now() - startTime);
        if (fallback.outcome === 'partial-success') {
          setStatus('success');
        } else {
          setErrorMessage(fallback.message);
          setStatus('error');
        }
      }

    } catch (error: any) {
      // AbortError 是主动取消，不需要显示错误
      if (error.name === 'AbortError') {
        console.log('🛑 请求已取消（用户关闭弹窗）');
        // 不更新状态，因为弹窗可能已经关闭
        return;
      }
      
      console.error('❌ 调试失败:', error);
      setErrorMessage(error.message || '调试失败，请重试');
      setStatus('error');
    }
  };

  // 复制结果
  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(output);
      message.success('复制成功');
    } catch (error) {
      message.error('复制失败');
    }
  };

  // 重新调试
  const handleRetry = () => {
    handleDebug();
  };

  // 返回选择
  const handleBackToSelect = () => {
    setStep('select');
    setOutput('');
    setStatus('idle');
    setErrorMessage('');
  };

  // 组件卸载时清理
  useEffect(() => {
    return () => {
      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
      }
    };
  }, []);

  // 弹窗关闭时重置状态
  useEffect(() => {
    if (!visible) {
      resetState();
    }
  }, [visible]);

  return (
    <Modal
      title={
        <Space>
          <BugOutlined />
          <span>评估提示词调试</span>
        </Space>
      }
      open={visible}
      onCancel={handleClose}
      width={900}
      footer={null}
      destroyOnClose
    >
      {/* 第一步：选择提示词 */}
      {step === 'select' && (
        <div>
          <Paragraph type="secondary">
            选择要调试的评估提示词，查看AI的原始输出结果，用于优化提示词。
          </Paragraph>

          {/* 场景版本选择 */}
          <div style={{ marginBottom: 16 }}>
            <Text strong style={{ marginBottom: 8, display: 'block' }}>
              场景版本：
            </Text>
            <Radio.Group 
              value={variant} 
              onChange={(e) => handleVariantChange(e.target.value)}
              buttonStyle="solid"
            >
              <Radio.Button value="classic">Classic（经典销售）</Radio.Button>
              <Radio.Button value="h">H 版（投诉/骚扰）</Radio.Button>
            </Radio.Group>
            <Text type="secondary" style={{ fontSize: 12, marginTop: 4, display: 'block' }}>
              {variant === 'classic' 
                ? '💼 适用于销售拜访、产品介绍等场景' 
                : '🔥 适用于客户投诉、骚扰应对等场景'}
            </Text>
          </div>

          {/* 评估标准选择 */}
          <div style={{ marginBottom: 16 }}>
            <Text strong style={{ marginBottom: 8, display: 'block' }}>
              评估标准：
            </Text>
            <Select
              style={{ width: '100%' }}
              placeholder="默认使用激活的评估标准"
              value={selectedStandardId}
              onChange={setSelectedStandardId}
              loading={loadingStandards}
              allowClear
            >
              {standards.map(std => (
                <Option key={std.id} value={std.id}>
                  {std.name} {std.is_active ? <Tag color="green">激活</Tag> : ''}
                </Option>
              ))}
            </Select>
            <Text type="secondary" style={{ fontSize: 12, marginTop: 4, display: 'block' }}>
              💡 不选择时将使用当前激活的评估标准
            </Text>
          </div>

          {/* Global 模式切换 */}
          <div style={{ marginBottom: 16 }}>
            <Space align="center">
              <Text strong>提示词语言：</Text>
              <Switch
                checked={globalMode}
                onChange={setGlobalMode}
                checkedChildren="英文"
                unCheckedChildren="中文"
              />
              {globalMode && <Tag color="blue">Global Mode</Tag>}
            </Space>
            <Text type="secondary" style={{ fontSize: 12, marginTop: 4, display: 'block' }}>
              🌐 切换到 Global 模式将使用英文版评估提示词
            </Text>
          </div>

          <Radio.Group
            value={promptType}
            onChange={(e) => setPromptType(e.target.value)}
            style={{ width: '100%' }}
          >
            <Space direction="vertical" style={{ width: '100%' }} size="middle">
              {promptOptions.map(option => {
                const pid = getPromptId(option.value, globalMode);
                return (
                  <Card
                    key={option.value}
                    hoverable
                    size="small"
                    style={{ 
                      cursor: 'pointer',
                      borderColor: promptType === option.value ? '#1890ff' : undefined
                    }}
                    onClick={() => setPromptType(option.value)}
                  >
                    <Radio value={option.value}>
                      <div style={{ marginLeft: 8 }}>
                        <Text strong>{option.label}</Text>
                        <br />
                        <Text type="secondary" style={{ fontSize: 12 }}>
                          {option.description}
                        </Text>
                        <div style={{ marginTop: 4 }}>
                          {Array.isArray(pid)
                            ? pid.map(id => (
                                <Tag key={id} color="geekblue" style={{ fontSize: 11, marginBottom: 2 }}>{id}</Tag>
                              ))
                            : <Tag color="geekblue" style={{ fontSize: 11 }}>{pid}</Tag>
                          }
                        </div>
                      </div>
                    </Radio>
                  </Card>
                );
              })}
            </Space>
          </Radio.Group>

          <div style={{ marginTop: 24, display: 'flex', justifyContent: 'space-between' }}>
            <Button 
              icon={<DownloadOutlined />} 
              onClick={handleDownloadPrompts}
            >
              下载{variant === 'classic' ? '经典版' : 'H版'}{globalMode ? '英文' : '中文'}提示词
            </Button>
            <Space>
              <Button onClick={handleClose}>取消</Button>
              <Button type="primary" icon={<BugOutlined />} onClick={handleDebug}>
                开始调试
              </Button>
            </Space>
          </div>
        </div>
      )}

      {/* 第二步：显示调试结果（两步式 - Classic 或 H 版） */}
      {step === 'result' && (promptType === 'overall_summary_two_step' || promptType === 'h_overall_summary_two_step') && (
        <TwoStepDebugView
          conversationId={conversationId}
          variant={variant}
          onBack={handleBackToSelect}
          onClose={handleClose}
        />
      )}

      {/* 第二步：显示调试结果（单步模式） */}
      {step === 'result' && promptType !== 'overall_summary_two_step' && promptType !== 'h_overall_summary_two_step' && (
        <div>
          {/* 上下文信息 */}
          {context && (
            <Card size="small" style={{ marginBottom: 16 }}>
              <Space direction="vertical" size="small" style={{ width: '100%' }}>
                <div>
                  <Text type="secondary">对话ID：</Text>
                  <Text code style={{ fontSize: 12 }}>{context.conversationId}</Text>
                </div>
                <div>
                  <Text type="secondary">场景ID：</Text>
                  <Text code style={{ fontSize: 12 }}>{context.sceneId}</Text>
                </div>
                <div>
                  <Text type="secondary">模型：</Text>
                  <Tag color="blue">{context.model}</Tag>
                </div>
                <div>
                  <Text type="secondary">提示词类型：</Text>
                  <Tag color="green">
                    {promptOptions.find(o => o.value === context.promptType)?.label}
                  </Tag>
                  {context.promptId && (
                    <Tag color="geekblue" style={{ marginLeft: 4 }}>{context.promptId}</Tag>
                  )}
                </div>
              </Space>
            </Card>
          )}

          {/* AI 输入（发送给模型的完整请求） */}
          {context?.apiRequest && (
            <Collapse
              size="small"
              style={{ marginBottom: 16 }}
              items={[{
                key: 'api-request',
                label: (
                  <Space>
                    <Text strong style={{ fontSize: 13 }}>AI 输入（发送给模型的请求 JSON）</Text>
                    <Tag color="orange">{context.model}</Tag>
                  </Space>
                ),
                extra: (
                  <Button
                    size="small"
                    icon={<CopyOutlined />}
                    onClick={(e) => {
                      e.stopPropagation();
                      navigator.clipboard.writeText(JSON.stringify(context.apiRequest, null, 2))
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
                    fontSize: 12,
                    lineHeight: 1.5,
                    whiteSpace: 'pre-wrap',
                    wordBreak: 'break-word',
                    margin: 0
                  }}>
                    {JSON.stringify(context.apiRequest, null, 2)}
                  </pre>
                )
              }]}
            />
          )}

          {/* 状态标签 */}
          <div style={{ marginBottom: 16 }}>
            {status === 'loading' && (
              <Alert
                message="正在评估中..."
                description="请稍候，AI正在生成评估结果"
                type="info"
                icon={<LoadingOutlined />}
                showIcon
              />
            )}
            
            {status === 'success' && (
              <Alert
                message="评估完成"
                description={`耗时 ${(elapsedTime / 1000).toFixed(2)} 秒`}
                type="success"
                icon={<CheckCircleOutlined />}
                showIcon
              />
            )}
            
            {status === 'error' && (
              <Alert
                message="评估失败"
                description={errorMessage}
                type="error"
                icon={<CloseCircleOutlined />}
                showIcon
                action={
                  <Button size="small" danger onClick={handleRetry}>
                    重试
                  </Button>
                }
              />
            )}
          </div>

          {/* AI输出 */}
          <Card
            title="AI输出"
            size="small"
            style={{ marginBottom: 16 }}
            extra={
              output && (
                <Button
                  size="small"
                  icon={<CopyOutlined />}
                  onClick={handleCopy}
                >
                  复制
                </Button>
              )
            }
          >
            {status === 'loading' && !output && (
              <div style={{ textAlign: 'center', padding: '40px 0' }}>
                <Spin tip="等待AI响应..." />
              </div>
            )}

            {output && (
              <div
                style={{
                  maxHeight: 500,
                  overflow: 'auto',
                  padding: 16,
                  backgroundColor: '#f5f5f5',
                  borderRadius: 4
                }}
              >
                <ReactMarkdown
                  components={{
                    code({ className, children, ...props }) {
                      const match = /language-(\w+)/.exec(className || '');
                      const isInline = !match;
                      
                      return !isInline ? (
                        <SyntaxHighlighter
                          style={vscDarkPlus as any}
                          language={match[1]}
                          PreTag="div"
                        >
                          {String(children).replace(/\n$/, '')}
                        </SyntaxHighlighter>
                      ) : (
                        <code className={className} {...props}>
                          {children}
                        </code>
                      );
                    }
                  }}
                >
                  {output}
                </ReactMarkdown>
              </div>
            )}

            {!output && status !== 'loading' && (
              <Text type="secondary">暂无输出</Text>
            )}
          </Card>

          {/* 操作按钮 */}
          <div style={{ textAlign: 'right' }}>
            <Space>
              <Button onClick={handleBackToSelect}>
                返回选择
              </Button>
              {status === 'success' && (
                <Button icon={<ReloadOutlined />} onClick={handleRetry}>
                  重新调试
                </Button>
              )}
              <Button type="primary" onClick={handleClose}>
                关闭
              </Button>
            </Space>
          </div>
        </div>
      )}
    </Modal>
  );
};

export default EvaluationDebugModal;

