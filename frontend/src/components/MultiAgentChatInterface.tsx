/**
 * Multi-Agent 聊天界面组件
 * 
 * 功能：
 * - 显示对话消息列表
 * - 发送消息获取 MA 回复
 * - 显示环节信息和认知状态
 * - 右侧显示心理状态摘要，支持查看详情
 */

import React, { useState, useEffect, useRef } from 'react';
import { 
  Input, Button, List, Avatar, message, Spin, Empty, 
  Select, Card, Tag, Space, Typography, Row, Col, Tooltip, Modal, Switch,
  Collapse, Badge
} from 'antd';
import { 
  SendOutlined, UserOutlined, RobotOutlined, 
  ArrowLeftOutlined, BranchesOutlined, BulbOutlined,
  LoadingOutlined, ClockCircleOutlined, RedoOutlined, SaveOutlined,
  BugOutlined, DatabaseOutlined, WarningOutlined, StopOutlined
} from '@ant-design/icons';
import { maApi } from '../services/maApi';
import { settingsApi } from '../services/api';
import type { 
  MAMessage, MAStageInfo, MAConversationDetail, MAPsychologicalState 
} from '../types/ma';
import { MA_STAGE_TYPE_LABELS } from '../types/ma';
import PsychologicalStateSummary from './PsychologicalStateSummary';
import PsychologicalStateViewer from './PsychologicalStateViewer';
import MASaveScenarioModal from './MASaveScenarioModal';
import EvaluationDebugModal from './EvaluationDebugModal';
import type { PsychologicalState } from '../types/psychological';
import { decideSseFallback } from '../utils/sseFallback';
import { classifyAbort } from '../utils/streamCancellation';

const { TextArea } = Input;
const { Title } = Typography;

// 添加闪烁动画样式
const cursorBlinkStyle = `
@keyframes blink {
  0%, 50% { opacity: 1; }
  51%, 100% { opacity: 0; }
}
`;

// 注入全局样式
if (typeof document !== 'undefined') {
  const styleId = 'ma-streaming-cursor-style';
  if (!document.getElementById(styleId)) {
    const style = document.createElement('style');
    style.id = styleId;
    style.textContent = cursorBlinkStyle;
    document.head.appendChild(style);
  }
}

// AI 模型配置
const AI_MODELS = [
  { value: 'chatbot-roleplay-gpt-5-1', label: 'GPT-5.1 (Roleplay)', description: '推荐使用' },
  { value: 'gpt-4o', label: 'GPT-4o', description: '平衡性能' },
  { value: 'gpt-4o-mini', label: 'GPT-4o Mini', description: '高性价比' },
  { value: 'gpt-4-turbo', label: 'GPT-4 Turbo', description: '高性能' },
  { value: 'qwen-plus', label: 'Qwen-Plus', description: '中文优化' },
];

interface MultiAgentChatInterfaceProps {
  conversationId: string;
  conversationName: string;
  onBack: () => void;
}

type CustomerEmotion = 'positive' | 'neutral' | 'negative';

// 情绪标签对应的 Emoji
const EMOTION_EMOJI: Record<CustomerEmotion, string> = {
  positive: '😊',
  neutral: '😐',
  negative: '😟'
};

const EMOTION_LABELS: Record<CustomerEmotion, string> = {
  positive: '积极',
  neutral: '中性',
  negative: '消极'
};

const EMOTION_COLORS: Record<CustomerEmotion, string> = {
  positive: 'green',
  neutral: 'default',
  negative: 'red'
};

interface DisplayMessage extends MAMessage {
  strategy?: string;
  stageInfo?: MAStageInfo;
  emotion?: CustomerEmotion;  // 情绪状态
  timing?: {
    facilitatorMs: number;
    customerMs: number;
    totalMs: number;
    // Multi-F 模式下的详细耗时
    multiFTiming?: {
      trustMs: number;
      stageMs: number;
      stateMs: number;
      totalMs: number;
    };
  };
}

const MultiAgentChatInterface: React.FC<MultiAgentChatInterfaceProps> = ({
  conversationId,
  conversationName,
  onBack
}) => {
  // 消息相关状态
  const [messages, setMessages] = useState<DisplayMessage[]>([]);
  const [inputValue, setInputValue] = useState('');
  const [loading, setLoading] = useState(false);
  const [sending, setSending] = useState(false);
  const [regenerating, setRegenerating] = useState(false);  // 重说状态
  const [selectedModel, setSelectedModel] = useState<string>('');
  
  // Facilitator 模式：single (单一) | multi (并行三子任务)
  const [facilitatorMode, setFacilitatorMode] = useState<'single' | 'multi'>('multi');
  
  // 实时计时状态
  const [elapsedTime, setElapsedTime] = useState<number>(0);
  const timerRef = useRef<NodeJS.Timeout | null>(null);
  
  // 当前环节信息
  const [currentStageInfo, setCurrentStageInfo] = useState<MAStageInfo | null>(null);
  
  // 心理状态相关状态
  const [currentPsychologicalState, setCurrentPsychologicalState] = useState<PsychologicalState | undefined>();
  const [stateLoading, setStateLoading] = useState(false);
  const [psychStateDetailVisible, setPsychStateDetailVisible] = useState(false);
  
  // 保存残局相关状态
  const [saveScenarioModalVisible, setSaveScenarioModalVisible] = useState(false);
  
  // 评估调试弹窗状态
  const [evaluationDebugModalVisible, setEvaluationDebugModalVisible] = useState(false);
  
  // 消息列表滚动引用
  const messagesEndRef = useRef<HTMLDivElement>(null);

  // Bug 修复：跟踪当前 in-flight stream 请求的 AbortController，
  // 在组件卸载或切换对话时取消它，避免烧 token + setState on unmounted
  const streamControllerRef = useRef<AbortController | null>(null);
  // 区分「用户主动取消」与「自动取消」（切对话/卸载组件）
  const userCancelledRef = useRef(false);

  // 用户主动点击「取消生成」按钮
  const handleCancelStream = () => {
    if (streamControllerRef.current) {
      userCancelledRef.current = true;
      streamControllerRef.current.abort();
    }
  };
  
  // 开始计时
  const startTimer = () => {
    setElapsedTime(0);
    timerRef.current = setInterval(() => {
      setElapsedTime(prev => prev + 100);
    }, 100);
  };
  
  // 停止计时
  const stopTimer = () => {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
  };
  
  // 从系统设置拉取默认模型
  useEffect(() => {
    settingsApi.getSettings().then(res => {
      const model = res.data?.data?.default_model;
      if (model) setSelectedModel(model);
    }).catch(() => {
      setSelectedModel('qwen-plus');
    });
    return () => stopTimer();
  }, []);

  // Bug 修复：切换对话或卸载时，取消 in-flight stream
  useEffect(() => {
    return () => {
      if (streamControllerRef.current) {
        streamControllerRef.current.abort();
        streamControllerRef.current = null;
      }
    };
  }, [conversationId]);

  // 滚动到底部
  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  // 将 MA 心理状态转换为通用格式（支持 classic 和 h 两种版本）
  const convertMAPsychState = (maState: MAPsychologicalState | string | null | undefined): PsychologicalState | undefined => {
    if (!maState) return undefined;
    
    // 如果是字符串，先解析
    let parsed = maState;
    if (typeof maState === 'string') {
      try {
        parsed = JSON.parse(maState);
      } catch {
        console.warn('解析心理状态字符串失败');
        return undefined;
      }
    }
    
    // 转换为 PsychologicalState 格式
    const state = parsed as any;  // 使用 any 来兼容两种版本
    
    // 检测是否为 h 版（投诉/骚扰应对场景）
    const hStages = ['emotional_containment', 'issue_framing', 'option_offering', 'boundary_escalation', 'closure_documentation'];
    const currentStageValue = state.currentStage || state.stage?.currentStage;
    const isH = hStages.includes(currentStageValue) || 
                !!(state.customerState?.anger || state.customerState?.demands || state.customerState?.escalations);
    
    console.log('🔍 [MA心理状态转换] 检测版本:', { isH, currentStageValue, hasAnger: !!state.customerState?.anger });
    
    if (isH) {
      // H 版：保留 anger, demands, escalations
      const customerState = state.customerState ? {
        anger: state.customerState.anger,
        demands: (state.customerState.demands || []).map((d: any) => ({
          id: d.id,
          demand: d.demand,
          status: d.status,
          progressSummary: d.progressSummary || ''
        })),
        escalations: (state.customerState.escalations || []).map((e: any) => ({
          id: e.id,
          tactic: e.tactic,
          status: e.status,
          progressSummary: e.progressSummary || ''
        }))
      } : undefined;
      
      return {
        currentStage: currentStageValue as any,
        stage: state.stage ? {
          currentStage: state.stage.currentStage as any,
          why_current_stage: state.stage.why_current_stage || '',
          principles: state.stage.principles || ''
        } : undefined,
        customerState,
        extractedInfoHistory: state.extractedInfoHistory,
        divergenceLog: state.divergenceLog
      } as any;
    }
    
    // Classic 版：保留 trust, concernPoints, keyObjections, commitment
    const customerState = state.customerState ? {
      trust: state.customerState.trust,
      concernPoints: (state.customerState.concernPoints || []).map((cp: any) => ({
        id: cp.id,
        concern: cp.concern,
        interestPoint: cp.interestPoint || [],
        status: cp.status as any,
        progressSummary: cp.progressSummary || ''
      })),
      keyObjections: (state.customerState.keyObjections || []).map((ko: any) => ({
        id: ko.id,
        objection: ko.objection,
        solutionPath: ko.solutionPath || [],
        linkedTo: ko.linkedTo || [],
        status: ko.status as any,
        progressSummary: ko.progressSummary || ''
      })),
      commitment: {
        willingnessStatus: (state.customerState.commitment?.willingnessStatus || '') as '' | 'resistant' | 'passive' | 'considering' | 'intending',
        briefing: state.customerState.commitment?.briefing || ''
      }
    } : undefined;
    
    return {
      currentStage: currentStageValue as any,
      stage: state.stage ? {
        currentStage: state.stage.currentStage as any,
        why_current_stage: state.stage.why_current_stage || '',
        principles: state.stage.principles || ''
      } : undefined,
      customerState,
      extractedInfoHistory: state.extractedInfoHistory,
      divergenceLog: state.divergenceLog
    };
  };

  // 加载对话详情和消息
  const loadConversation = async () => {
    try {
      setLoading(true);
      const response = await maApi.conversations.getById(conversationId);
      const detail: MAConversationDetail = response.data?.data;
      
      if (detail?.messages) {
        // 转换消息格式
        const displayMessages: DisplayMessage[] = detail.messages.map(msg => {
          let strategy: string | undefined;
          let stageInfo: MAStageInfo | undefined;
          let emotion: CustomerEmotion | undefined;
          let content = msg.content;
          
          if (msg.parsed_info) {
            try {
              const parsed = JSON.parse(msg.parsed_info);
              strategy = parsed.strategy;
              stageInfo = parsed.stageInfo;
              emotion = parsed.emotion as CustomerEmotion | undefined;
              
              // 更新当前环节信息
              if (stageInfo) {
                setCurrentStageInfo(stageInfo);
              }
            } catch {
              // 忽略解析错误
            }
          }
          
          // 处理历史消息中可能存在的情绪标签（兼容旧数据）
          if (msg.role === 'assistant' && !emotion) {
            const emotionMatch = content.match(/^\[(positive|neutral|negative)\]/i);
            if (emotionMatch && emotionMatch[1]) {
              emotion = emotionMatch[1].toLowerCase() as CustomerEmotion;
              content = content.replace(/^\[(positive|neutral|negative)\]\s*/i, '').trim();
            }
          }
          
          return { ...msg, content, strategy, stageInfo, emotion };
        });
        
        setMessages(displayMessages);
      }
      
      // 从对话数据中提取心理状态
      if (detail?.conversation?.psychological_state) {
        const psychState = convertMAPsychState(detail.conversation.psychological_state);
        setCurrentPsychologicalState(psychState);
      }
    } catch (error) {
      console.error('加载对话失败:', error);
      message.error('加载对话失败');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadConversation();
  }, [conversationId]);

  useEffect(() => {
    scrollToBottom();
  }, [messages]);

  // 发送消息（流式）
  const handleSendMessage = async () => {
    if (!inputValue.trim() || sending) return;

    const userMessage = inputValue.trim();
    setInputValue('');
    setSending(true);
    setStateLoading(true);  // 心理状态加载中
    
    // 开始计时（主要计算 Facilitator 阶段）
    startTimer();

    // 先添加用户消息到列表（乐观更新）
    const tempUserMessage: DisplayMessage = {
      id: `temp-${Date.now()}`,
      conversation_id: conversationId,
      role: 'user',
      content: userMessage,
      timestamp: new Date().toISOString()
    };
    
    // 添加一个"处理中"的占位 AI 消息
    const streamingMessage: DisplayMessage = {
      id: 'streaming',
      conversation_id: conversationId,
      role: 'assistant',
      content: '',  // 内容为空，将流式填充
      timestamp: new Date().toISOString()
    };
    
    setMessages(prev => [...prev, tempUserMessage, streamingMessage]);

    let facilitatorMs = 0;
    let streamedContent = '';
    let finalReplyId = '';
    let finalTimestamp = '';
    let finalStrategy = '';
    let finalStageInfo: any = null;
    let finalTiming: any = null;
    // Bug #3 修复：跟踪是否收到完结/内容事件，流意外结束时兜底
    let receivedDone = false;
    let receivedAnyChunk = false;

    // Bug 修复：为本次请求创建专属 AbortController，
    // 切对话/卸载组件时通过 useEffect cleanup 调 abort
    const controller = new AbortController();
    streamControllerRef.current = controller;

    try {
      const stream = maApi.conversations.sendMessageStream(
        conversationId, 
        userMessage, 
        selectedModel,
        facilitatorMode,
        controller.signal,
      );
      
      for await (const event of stream) {
        switch (event.type) {
          case 'user_message':
            // 更新用户消息的真实 ID
            setMessages(prev => prev.map(msg => 
              msg.id === tempUserMessage.id 
                ? { ...msg, id: event.data.id }
                : msg
            ));
            break;
            
          case 'facilitator_done':
            // Facilitator 完成，停止计时，显示 F 耗时
            stopTimer();
            facilitatorMs = event.data.facilitatorMs;
            finalStageInfo = event.data.stageInfo;
            
            // 更新流式消息，显示 Facilitator 完成
            // Multi-F 模式下，还需要记录三个子任务的耗时
            const multiFTiming = event.data.multiFTiming;
            setMessages(prev => prev.map(msg => 
              msg.id === 'streaming'
                ? { 
                    ...msg, 
                    timing: { 
                      facilitatorMs, 
                      customerMs: 0, 
                      totalMs: facilitatorMs,
                      // Multi-F 模式下的详细耗时
                      multiFTiming: multiFTiming
                    }
                  }
                : msg
            ));
            
            // 更新当前环节信息
            setCurrentStageInfo(event.data.stageInfo);
            break;
            
          case 'customer_chunk':
            // 流式内容块
            receivedAnyChunk = true;
            streamedContent += event.data.content;
            setMessages(prev => prev.map(msg => 
              msg.id === 'streaming'
                ? { ...msg, content: streamedContent }
                : msg
            ));
            break;
            
          case 'done':
            receivedDone = true;
            // 全部完成
            const replyData = event.data.reply as any;
            finalReplyId = replyData.id;
            finalTimestamp = replyData.timestamp;
            finalStrategy = replyData.strategy;
            finalTiming = event.data.timing;
            const finalEmotion = replyData.emotion as CustomerEmotion | undefined;
            
            // 替换流式消息为最终消息
            setMessages(prev => prev.map(msg => 
              msg.id === 'streaming'
                ? {
                    ...msg,
                    id: finalReplyId,
                    content: replyData.content,
                    timestamp: finalTimestamp,
                    strategy: finalStrategy,
                    stageInfo: finalStageInfo,
                    timing: finalTiming,
                    emotion: finalEmotion
                  }
                : msg
            ));
            
            // 更新心理状态
            if (event.data.updatedPsychologicalState) {
              const psychState = convertMAPsychState(event.data.updatedPsychologicalState);
              setCurrentPsychologicalState(psychState);
            }
            break;
            
          case 'error':
            throw new Error(event.message);
        }
      }

      // Bug #3 修复：流正常结束但没收到 'done' 事件 → 兜底
      // 旧实现里 'streaming' 占位消息会永久卡在消息列表，UI 显示一个空气泡转圈
      const fallback = decideSseFallback({
        receivedTerminator: receivedDone,
        receivedAnyContent: receivedAnyChunk,
      });
      if (fallback) {
        stopTimer();
        if (fallback.outcome === 'partial-success') {
          // 把已流式接收到的内容定型为最终消息（用临时 id 替换占位）
          const partialId = `partial-${Date.now()}`;
          setMessages(prev => prev.map(msg =>
            msg.id === 'streaming'
              ? {
                  ...msg,
                  id: partialId,
                  content: streamedContent + '\n\n_[连接中断，仅显示已接收的部分内容]_',
                  timestamp: new Date().toISOString(),
                  stageInfo: finalStageInfo,
                }
              : msg
          ));
          message.warning(fallback.message);
        } else {
          // 没收到任何内容 → 移除占位 + 恢复输入框
          setMessages(prev => prev.filter(msg =>
            msg.id !== tempUserMessage.id && msg.id !== 'streaming'
          ));
          setInputValue(userMessage);
          message.error(fallback.message);
        }
      }
    } catch (error: any) {
      // 区分 abort 来源：用户主动取消 vs 切对话/卸载触发
      const cancelOutcome = classifyAbort({
        errorName: error?.name,
        errorMessage: error?.message,
        signalAborted: controller.signal.aborted,
        userInitiated: userCancelledRef.current,
      });

      if (cancelOutcome === 'user-cancelled') {
        // 用户主动取消：清理占位 + 反馈 toast
        userCancelledRef.current = false;
        stopTimer();
        setMessages(prev => prev.filter(msg =>
          msg.id !== tempUserMessage.id && msg.id !== 'streaming'
        ));
        setInputValue(userMessage); // 恢复输入框，方便用户重发
        message.info('已取消生成');
        return;
      }

      if (cancelOutcome === 'auto-cancelled') {
        // useEffect cleanup 触发：组件已卸载或切换对话 → 静默
        console.log('[MA] stream auto-aborted (切换对话或卸载组件)');
        stopTimer();
        return;
      }

      console.error('发送消息失败:', error);
      message.error(error.message || '发送消息失败');
      
      // 停止计时
      stopTimer();
      
      // 移除临时用户消息和流式消息
      setMessages(prev => prev.filter(msg => 
        msg.id !== tempUserMessage.id && msg.id !== 'streaming'
      ));
      setInputValue(userMessage); // 恢复输入
    } finally {
      // 仅当 controller 还是当前的才清空，避免覆盖后续请求的 controller
      if (streamControllerRef.current === controller) {
        streamControllerRef.current = null;
      }
      setSending(false);
      setStateLoading(false);
    }
  };

  // 处理键盘事件
  const handleKeyPress = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSendMessage();
    }
  };

  // 重新生成最后一条 AI 回复（重说）
  const handleRegenerate = async () => {
    if (regenerating || sending) return;
    
    console.log('🔄 [MA前端] 开始重说');
    
    setRegenerating(true);
    setStateLoading(true);
    
    // 获取当前最后一条消息
    const lastMessage = messages[messages.length - 1];
    if (!lastMessage || lastMessage.role !== 'assistant') {
      message.error('最后一条消息不是AI回复，无法重说');
      setRegenerating(false);
      setStateLoading(false);
      return;
    }
    
    // 先删除最后一条消息，添加处理中占位
    const processingMessage: DisplayMessage = {
      id: 'processing',
      conversation_id: conversationId,
      role: 'assistant',
      content: '',
      timestamp: new Date().toISOString()
    };
    setMessages(prev => [...prev.slice(0, -1), processingMessage]);
    
    // 开始计时
    startTimer();
    
    try {
      console.log('🤖 [MA前端] 调用重说API, facilitatorMode:', facilitatorMode);
      const response = await maApi.conversations.regenerate(conversationId, selectedModel, facilitatorMode);
      
      // 停止计时
      stopTimer();
      
      const data = response.data?.data;
      if (data) {
        console.log('✅ [MA前端] 收到新的AI消息, id:', data.reply.id);
        
        // 替换处理中消息为实际回复
        const replyInfo = data.reply as any;
        setMessages(prev => {
          return prev.filter(msg => msg.id !== 'processing').concat({
            id: replyInfo.id,
            conversation_id: conversationId,
            role: 'assistant',
            content: replyInfo.content,
            timestamp: replyInfo.timestamp,
            strategy: replyInfo.strategy,
            stageInfo: data.stageInfo,
            timing: data.timing,
            emotion: replyInfo.emotion as CustomerEmotion | undefined
          });
        });
        
        // 更新当前环节信息
        setCurrentStageInfo(data.stageInfo);
        
        // 更新心理状态
        if (data.updatedPsychologicalState) {
          const psychState = convertMAPsychState(data.updatedPsychologicalState);
          setCurrentPsychologicalState(psychState);
        }
        
        message.success('重新生成成功');
        console.log('✅ [MA前端] 重说完成');
      }
    } catch (error: any) {
      console.error('❌ [MA前端] 重说失败:', error);
      message.error(`重新生成失败: ${error.response?.data?.message || error.message || '未知错误'}`);
      
      // 停止计时
      stopTimer();
      
      // 恢复原来的消息
      setMessages(prev => prev.filter(msg => msg.id !== 'processing').concat(lastMessage));
    } finally {
      setRegenerating(false);
      setStateLoading(false);
    }
  };

  // 渲染消息
  const renderMessage = (msg: DisplayMessage) => {
    const isUser = msg.role === 'user';
    const isStreaming = msg.id === 'streaming';
    const isWaitingFacilitator = isStreaming && !msg.content;  // 等待 Facilitator
    const isStreamingContent = isStreaming && msg.content;  // 正在流式输出 Customer 内容
    
    return (
      <List.Item
        style={{
          justifyContent: isUser ? 'flex-end' : 'flex-start',
          padding: '8px 0'
        }}
      >
        <div
          style={{
            display: 'flex',
            flexDirection: isUser ? 'row-reverse' : 'row',
            alignItems: 'flex-start',
            maxWidth: '85%'
          }}
        >
          <Avatar
            icon={isUser ? <UserOutlined /> : <RobotOutlined />}
            style={{
              backgroundColor: isUser ? '#1890ff' : isStreaming ? '#faad14' : '#52c41a',
              marginLeft: isUser ? 8 : 0,
              marginRight: isUser ? 0 : 8
            }}
          />
          <div>
            {/* 消息气泡 */}
            <div
              style={{
                background: isUser ? '#1890ff' : isStreaming ? '#fff7e6' : '#f0f0f0',
                color: isUser ? '#fff' : '#000',
                padding: '8px 12px',
                borderRadius: 8,
                whiteSpace: 'pre-wrap',
                border: isStreaming ? '1px solid #ffd591' : 'none',
                minWidth: isStreaming ? 200 : undefined
              }}
            >
              {isWaitingFacilitator ? (
                // 等待 Facilitator 阶段
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <LoadingOutlined spin style={{ color: '#faad14' }} />
                  <span>Facilitator 分析中...</span>
                  <Tag color="orange" icon={<ClockCircleOutlined />} style={{ margin: 0 }}>
                    ⏱ {(elapsedTime / 1000).toFixed(1)}s
                  </Tag>
                </div>
              ) : isStreamingContent ? (
                // 流式输出 Customer 内容
                <div>
                  {msg.content}
                  <span className="streaming-cursor" style={{ 
                    display: 'inline-block',
                    width: 2,
                    height: '1em',
                    backgroundColor: '#faad14',
                    marginLeft: 2,
                    animation: 'blink 1s infinite'
                  }} />
                  {msg.timing?.facilitatorMs && (
                    <div style={{ marginTop: 8, fontSize: 12, color: '#999' }}>
                      <Tag color="green" style={{ fontSize: 11 }}>F: {msg.timing.facilitatorMs}ms</Tag>
                    </div>
                  )}
                </div>
              ) : (
                msg.content
              )}
            </div>
            
            {/* AI 回复的额外信息 */}
            {!isUser && !isStreaming && (msg.strategy || msg.emotion) && (
              <div style={{ marginTop: 4, display: 'flex', gap: 4, flexWrap: 'wrap' }}>
                {msg.emotion && (
                  <Tooltip title={`情绪状态: ${EMOTION_LABELS[msg.emotion]}`}>
                    <Tag color={EMOTION_COLORS[msg.emotion]}>
                      {EMOTION_EMOJI[msg.emotion]} {EMOTION_LABELS[msg.emotion]}
                    </Tag>
                  </Tooltip>
                )}
                {msg.strategy && (
                  <Tooltip title="回复策略">
                    <Tag color="purple" icon={<BulbOutlined />}>
                      {msg.strategy}
                    </Tag>
                  </Tooltip>
                )}
              </div>
            )}
            {!isUser && !isStreaming && msg.stageInfo && (
              <div style={{ marginTop: 4 }}>
                <Tooltip title={msg.stageInfo.why_current_stage}>
                  <Tag color="blue" icon={<BranchesOutlined />}>
                    {MA_STAGE_TYPE_LABELS[msg.stageInfo.current_stage_type] || msg.stageInfo.current_stage_type}
                  </Tag>
                </Tooltip>
              </div>
            )}
            {/* 耗时信息和重说按钮 */}
            {!isUser && !isStreaming && (
              <div style={{ marginTop: 4, display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                {msg.timing && (
                  <Tooltip title={
                    msg.timing.multiFTiming
                      ? `Multi-F 模式 | Trust: ${msg.timing.multiFTiming.trustMs}ms | Stage: ${msg.timing.multiFTiming.stageMs}ms | State: ${msg.timing.multiFTiming.stateMs}ms | Customer: ${msg.timing.customerMs}ms`
                      : `Single-F 模式 | Facilitator: ${msg.timing.facilitatorMs}ms | Customer: ${msg.timing.customerMs}ms`
                  }>
                    <Tag color={msg.timing.multiFTiming ? 'purple' : 'orange'} icon={<ClockCircleOutlined />}>
                      ⏱ {(msg.timing.totalMs / 1000).toFixed(2)}s 
                      {msg.timing.multiFTiming 
                        ? ` (Multi-F: T${msg.timing.multiFTiming.trustMs}+S${msg.timing.multiFTiming.stageMs}+St${msg.timing.multiFTiming.stateMs}→${msg.timing.multiFTiming.totalMs}ms)`
                        : ` = F ${(msg.timing.facilitatorMs / 1000).toFixed(2)}s + C ${(msg.timing.customerMs / 1000).toFixed(2)}s`
                      }
                    </Tag>
                  </Tooltip>
                )}
                {/* 重说按钮：只在最后一条 AI 消息显示 */}
                {messages.indexOf(msg) === messages.length - 1 && 
                 !sending && 
                 !regenerating && (
                  <Tooltip title="重新生成回复">
                    <Button
                      type="text"
                      size="small"
                      icon={<RedoOutlined />}
                      onClick={handleRegenerate}
                      style={{
                        fontSize: '12px',
                        height: '22px',
                        padding: '0 8px',
                        color: '#1890ff'
                      }}
                    >
                      重说
                    </Button>
                  </Tooltip>
                )}
              </div>
            )}
          </div>
        </div>
      </List.Item>
    );
  };

  // ========== 右侧面板：角色记忆（Info Extractor） ==========
  const renderExtractedInfoPanel = () => {
    const history = (currentPsychologicalState as any)?.extractedInfoHistory as
      Array<{ turn: number; items: Array<{ category: string; content: string; source: string }> }> | undefined;

    const allItems = (history || []).flatMap(entry =>
      entry.items.map(item => ({ ...item, turn: entry.turn }))
    );

    // 按 category 分组
    const grouped: Record<string, Array<{ content: string; source: string; turn: number }>> = {};
    for (const item of allItems) {
      const cat = item.category || '其他';
      if (!grouped[cat]) grouped[cat] = [];
      grouped[cat].push({ content: item.content, source: item.source, turn: item.turn });
    }

    return (
      <div style={{ marginTop: 16, borderTop: '1px solid #f0f0f0', paddingTop: 16 }}>
        <Collapse
          size="small"
          items={[{
            key: 'extracted-info',
            label: (
              <Space>
                <DatabaseOutlined />
                <span>角色记忆</span>
                {allItems.length > 0 && <Badge count={allItems.length} size="small" />}
              </Space>
            ),
            children: allItems.length === 0 ? (
              <Empty description="暂无提取记忆" image={Empty.PRESENTED_IMAGE_SIMPLE} />
            ) : (
              <div style={{ maxHeight: 300, overflow: 'auto' }}>
                {Object.entries(grouped).map(([category, items]) => (
                  <div key={category} style={{ marginBottom: 12 }}>
                    <Tag color="blue" style={{ marginBottom: 4 }}>{category}</Tag>
                    {items.map((item, idx) => (
                      <div key={idx} style={{ fontSize: 12, color: '#555', padding: '2px 0 2px 8px', borderLeft: '2px solid #e8e8e8' }}>
                        <span style={{ color: '#999', marginRight: 4 }}>T{item.turn}</span>
                        {item.content}
                        <Tag style={{ marginLeft: 4, fontSize: 10, lineHeight: '16px', padding: '0 4px' }}
                          color={item.source === 'user' ? 'cyan' : 'orange'}>
                          {item.source === 'user' ? '对方' : '角色'}
                        </Tag>
                      </div>
                    ))}
                  </div>
                ))}
              </div>
            )
          }]}
        />
      </div>
    );
  };

  // ========== 右侧面板：发散记录（Divergence Log） ==========
  const DEGREE_CONFIG: Record<string, { color: string; label: string }> = {
    none: { color: 'green', label: '无' },
    slight: { color: 'blue', label: '轻微' },
    moderate: { color: 'orange', label: '中度' },
    severe: { color: 'red', label: '严重' },
  };

  const renderDivergenceLogPanel = () => {
    const log = (currentPsychologicalState as any)?.divergenceLog as
      Array<{ turn: number; userText: string; assistantText: string; direction: string; degree: string }> | undefined;

    const entries = log || [];
    const divergentCount = entries.filter(e => e.degree !== 'none').length;

    return (
      <div style={{ marginTop: 12 }}>
        <Collapse
          size="small"
          items={[{
            key: 'divergence-log',
            label: (
              <Space>
                <WarningOutlined />
                <span>发散记录</span>
                {divergentCount > 0 && <Badge count={divergentCount} size="small" color="orange" />}
              </Space>
            ),
            children: entries.length === 0 ? (
              <Empty description="暂无发散记录" image={Empty.PRESENTED_IMAGE_SIMPLE} />
            ) : (
              <div style={{ maxHeight: 300, overflow: 'auto' }}>
                {[...entries].reverse().map((entry, idx) => {
                  const config = DEGREE_CONFIG[entry.degree] || DEGREE_CONFIG.none;
                  return (
                    <div key={idx} style={{ marginBottom: 8, padding: 8, background: '#fafafa', borderRadius: 4, borderLeft: `3px solid ${entry.degree === 'none' ? '#52c41a' : entry.degree === 'slight' ? '#1890ff' : entry.degree === 'moderate' ? '#fa8c16' : '#f5222d'}` }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
                        <span style={{ fontSize: 12, color: '#999' }}>Turn {entry.turn}</span>
                        <Tag color={config.color} style={{ fontSize: 10, lineHeight: '16px', padding: '0 4px' }}>
                          {config.label}
                        </Tag>
                      </div>
                      {entry.direction && (
                        <div style={{ fontSize: 12, color: '#333', marginBottom: 4 }}>{entry.direction}</div>
                      )}
                      <Collapse size="small" ghost items={[{
                        key: 'dialog',
                        label: <span style={{ fontSize: 11, color: '#999' }}>查看原话</span>,
                        children: (
                          <div style={{ fontSize: 11, color: '#666' }}>
                            {entry.userText && <div style={{ marginBottom: 4 }}><Tag color="cyan" style={{ fontSize: 10 }}>对方</Tag> {entry.userText}</div>}
                            {entry.assistantText && <div><Tag color="orange" style={{ fontSize: 10 }}>角色</Tag> {entry.assistantText}</div>}
                          </div>
                        )
                      }]} />
                    </div>
                  );
                })}
              </div>
            )
          }]}
        />
      </div>
    );
  };

  return (
    <div style={{ height: 'calc(100vh - 160px)', display: 'flex', flexDirection: 'column' }}>
      {/* 顶部导航栏 */}
      <Card 
        bodyStyle={{ padding: '12px 24px' }}
        style={{ borderRadius: 0 }}
      >
        <Row justify="space-between" align="middle">
          <Col>
            <Space>
              <Button 
                icon={<ArrowLeftOutlined />} 
                onClick={onBack}
              >
                返回
              </Button>
              <Title level={4} style={{ margin: 0 }}>
                {conversationName}
              </Title>
              <Tag color="blue">Multi-Agent</Tag>
              <Tooltip title={messages.some(m => m.role === 'assistant') ? "保存当前对话为残局" : "需要至少1条AI回复才能保存残局"}>
                <Button
                  icon={<SaveOutlined />}
                  onClick={() => setSaveScenarioModalVisible(true)}
                  disabled={!messages.some(m => m.role === 'assistant')}
                >
                  保存残局
                </Button>
              </Tooltip>
            </Space>
          </Col>
          <Col>
            <Space>
              {/* 当前环节显示 */}
              {currentStageInfo && (
                <Tooltip title={currentStageInfo.why_current_stage}>
                  <Tag color="green" icon={<BranchesOutlined />}>
                    当前环节: {MA_STAGE_TYPE_LABELS[currentStageInfo.current_stage_type]}
                  </Tag>
                </Tooltip>
              )}
              
              {/* 模型选择 */}
              <Select
                value={selectedModel || undefined}
                placeholder="加载中..."
                onChange={setSelectedModel}
                style={{ width: 150 }}
                options={
                  AI_MODELS.some(m => m.value === selectedModel) || !selectedModel
                    ? AI_MODELS.map(m => ({ value: m.value, label: m.label }))
                    : [...AI_MODELS.map(m => ({ value: m.value, label: m.label })), { value: selectedModel, label: selectedModel }]
                }
              />
            </Space>
          </Col>
        </Row>
      </Card>

      {/* 主内容区：聊天 + 心理状态 */}
      <div style={{ flex: 1, display: 'flex', overflow: 'hidden', width: '100%', minHeight: 0 }}>
        {/* 左侧：消息列表 (70%) */}
        <div 
          style={{ 
            width: '70%',
            minWidth: 0,  // 允许收缩
            minHeight: 0, // 允许 flex 子项收缩
            display: 'flex',
            flexDirection: 'column',
            borderRight: '1px solid #f0f0f0'
          }}
        >
          {/* 消息列表 */}
          <div 
            style={{ 
              flex: 1, 
              minHeight: 0, // 关键：允许 flex 子项收缩
              overflow: 'auto', 
              padding: '16px 24px',
              background: '#fafafa'
            }}
          >
            {loading ? (
              <div style={{ textAlign: 'center', padding: 40 }}>
                <Spin size="large" />
              </div>
            ) : messages.length === 0 ? (
              <Empty
                image={Empty.PRESENTED_IMAGE_SIMPLE}
                description="发送第一条消息开始对话"
              />
            ) : (
              <List
                dataSource={messages}
                renderItem={renderMessage}
              />
            )}
            <div ref={messagesEndRef} />
          </div>

          {/* 输入区域 */}
          <Card 
            bodyStyle={{ padding: '12px 24px' }}
            style={{ borderRadius: 0, borderTop: '1px solid #f0f0f0' }}
          >
            <Row gutter={12} align="middle">
              <Col flex="auto">
                <TextArea
                  value={inputValue}
                  onChange={e => setInputValue(e.target.value)}
                  onKeyPress={handleKeyPress}
                  placeholder="输入消息，按 Enter 发送（Shift+Enter 换行）"
                  autoSize={{ minRows: 1, maxRows: 4 }}
                  disabled={sending}
                />
              </Col>
              <Col>
                <Tooltip title={
                  facilitatorMode === 'multi' 
                    ? 'Multi-F 模式：三个子任务并行（信任度 + 环节 + 状态）' 
                    : 'Single-F 模式：单一 Facilitator 调用'
                }>
                  <Space size={4}>
                    <span style={{ fontSize: 12, color: '#666' }}>Multi-F</span>
                    <Switch
                      size="small"
                      checked={facilitatorMode === 'multi'}
                      onChange={(checked) => setFacilitatorMode(checked ? 'multi' : 'single')}
                      disabled={sending}
                    />
                  </Space>
                </Tooltip>
              </Col>
              <Col>
                <Space>
                  <Button
                    type="primary"
                    icon={sending ? <LoadingOutlined /> : <SendOutlined />}
                    onClick={handleSendMessage}
                    disabled={!inputValue.trim() || sending}
                    loading={sending}
                  >
                    {sending ? '生成中...' : '发送'}
                  </Button>
                  {/* 仅生成中显示「取消」按钮，让用户能立即停止占用资源 */}
                  {sending && (
                    <Tooltip title="取消本次 AI 生成（已发送的 user 消息会保留）">
                      <Button
                        danger
                        icon={<StopOutlined />}
                        onClick={handleCancelStream}
                      >
                        取消
                      </Button>
                    </Tooltip>
                  )}
                </Space>
              </Col>
            </Row>
          </Card>
        </div>

        {/* 右侧：心理状态摘要 (30%) */}
        <div 
          style={{ 
            width: '30%',
            minWidth: 280,  // 最小宽度确保可读
            minHeight: 0,   // 允许 flex 子项收缩
            overflow: 'auto',
            padding: '16px',
            background: '#fff',
            flexShrink: 0,
            display: 'flex',
            flexDirection: 'column'
          }}
        >
          <PsychologicalStateSummary
            currentState={currentPsychologicalState}
            isLoading={stateLoading}
            onViewDetails={() => setPsychStateDetailVisible(true)}
          />

          {renderExtractedInfoPanel()}
          {renderDivergenceLogPanel()}
          
          {/* 评估调试按钮 */}
          <div style={{ marginTop: 16, borderTop: '1px solid #f0f0f0', paddingTop: 16 }}>
            <Button
              icon={<BugOutlined />}
              onClick={() => setEvaluationDebugModalVisible(true)}
              disabled={messages.length < 3}
              block
            >
              评估调试
            </Button>
            {messages.length < 3 && (
              <div style={{ fontSize: 12, color: '#999', marginTop: 4, textAlign: 'center' }}>
                需要至少3轮对话
              </div>
            )}
          </div>
        </div>
      </div>

      {/* 心理状态详情弹窗 */}
      <Modal
        title="心理状态详情"
        open={psychStateDetailVisible}
        onCancel={() => setPsychStateDetailVisible(false)}
        footer={[
          <Button key="close" onClick={() => setPsychStateDetailVisible(false)}>
            关闭
          </Button>
        ]}
        width={800}
        style={{ top: 20 }}
      >
        <PsychologicalStateViewer
          currentState={currentPsychologicalState}
          isLoading={stateLoading}
        />
      </Modal>

      {/* 保存残局弹窗 */}
      <MASaveScenarioModal
        visible={saveScenarioModalVisible}
        conversationId={conversationId}
        conversationName={conversationName}
        onClose={() => setSaveScenarioModalVisible(false)}
        onSuccess={() => {
          message.success('残局已保存，可以在创建对话时选择从残局加载');
        }}
      />

      {/* 评估调试弹窗 */}
      <EvaluationDebugModal
        visible={evaluationDebugModalVisible}
        conversationId={conversationId}
        onClose={() => setEvaluationDebugModalVisible(false)}
      />
    </div>
  );
};

export default MultiAgentChatInterface;

