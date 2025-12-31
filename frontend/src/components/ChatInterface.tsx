import React, { useState, useEffect, useRef } from 'react';
import { Input, Button, List, Avatar, message, Spin, Empty, Select, Tooltip, Modal, Typography, Row, Col } from 'antd';
import { SendOutlined, UserOutlined, RobotOutlined, LoadingOutlined, SettingOutlined, EyeOutlined, FileTextOutlined, SaveOutlined, RedoOutlined, ClockCircleOutlined } from '@ant-design/icons';
import { conversationApi, promptApi, settingsApi, evaluationApi } from '../services/api';
import PsychologicalStateViewer from './PsychologicalStateViewer';
import PsychologicalStateSummary from './PsychologicalStateSummary';
import EvaluationPanelV2 from './EvaluationPanelV2';
import SaveScenarioModal from './SaveScenarioModal';
import { MessageWithState, PsychologicalState, ProgressStatus } from '../types/psychological';

const { TextArea } = Input;
const { Text, Title } = Typography;

// 使用扩展的Message类型
type Message = MessageWithState;

interface Conversation {
  id: string;
  name: string;
  task?: {
    id: string;
    name: string;
  };
  role?: {
    id: string;
    name: string;
  };
  current_psychological_state?: PsychologicalState;
  current_progress_status?: ProgressStatus;
}

interface ChatInterfaceProps {
  conversation: Conversation;
}

// 添加光标闪烁动画样式
const cursorStyle = `
  @keyframes blink {
    0%, 50% { opacity: 1; }
    51%, 100% { opacity: 0; }
  }
`;

// 注入样式到页面
if (typeof document !== 'undefined' && !document.getElementById('cursor-blink-style')) {
  const style = document.createElement('style');
  style.id = 'cursor-blink-style';
  style.textContent = cursorStyle;
  document.head.appendChild(style);
}

// AI模型配置
const AI_MODELS = [
  {
    value: 'chatbot-roleplay-gpt-5-1',
    label: 'GPT-5.1 (Roleplay)',
    description: '最新一代GPT-5.1模型，专为角色扮演优化，响应更快',
    provider: 'openai'
  },
  {
    value: 'gpt-4o',
    label: 'GPT-4o',
    description: '最先进的GPT模型，支持多模态，速度快成本低',
    provider: 'openai'
  },
  {
    value: 'gpt-4o-mini',
    label: 'GPT-4o Mini', 
    description: '高性价比小型模型，适用于低成本低延迟场景',
    provider: 'openai'
  },
  {
    value: 'gpt-4-turbo',
    label: 'GPT-4 Turbo',
    description: '高性能GPT-4模型，支持更长上下文',
    provider: 'openai'
  },
  {
    value: 'gpt-4',
    label: 'GPT-4',
    description: '经典GPT-4模型，稳定可靠',
    provider: 'openai'
  },
  {
    value: 'qwen-plus',
    label: 'Qwen-Plus',
    description: '阿里云通义千问Plus模型，中文理解能力强',
    provider: 'aliyun'
  }
];

const ChatInterface: React.FC<ChatInterfaceProps> = ({ conversation }) => {
  const [messages, setMessages] = useState<Message[]>([]);
  const [inputValue, setInputValue] = useState('');
  const [loading, setLoading] = useState(false);
  const [sending, setSending] = useState(false);
  const [regenerating, setRegenerating] = useState(false);
  const [typingMessageId, setTypingMessageId] = useState<string | null>(null);
  const [selectedModel, setSelectedModel] = useState<string>('chatbot-roleplay-gpt-5-1'); // 默认值，将从系统设置加载
  const [systemPromptVisible, setSystemPromptVisible] = useState(false);
  const [systemPromptData, setSystemPromptData] = useState<{
    prompt: string;
    template: string;
    promptInfo: any;
  } | null>(null);
  
  // 心理状态相关状态
  const [currentPsychologicalState, setCurrentPsychologicalState] = useState<PsychologicalState | undefined>();
  const [currentProgressStatus, setCurrentProgressStatus] = useState<ProgressStatus | undefined>();
  const [stateLoading, setStateLoading] = useState(false);

  // 评估相关状态
  const [evaluationPanelVisible, setEvaluationPanelVisible] = useState(false);
  
  // 保存残局相关状态
  const [saveScenarioModalVisible, setSaveScenarioModalVisible] = useState(false);
  const [canEvaluate, setCanEvaluate] = useState(false);

  // 表态收尾相关状态
  const [showConversationEnding, setShowConversationEnding] = useState(false);
  const [conversationEndingTriggered, setConversationEndingTriggered] = useState(false);
  const [inputDisabled, setInputDisabled] = useState(false);

  // 心理状态详情弹窗状态
  const [psychStateDetailVisible, setPsychStateDetailVisible] = useState(false);

  // "时间到了"功能状态
  const [isTimeUp, setIsTimeUp] = useState(false);
  const [showTimeUpEnding, setShowTimeUpEnding] = useState(false);

  // AI回复计时相关状态
  const [aiThinkingStartTime, setAiThinkingStartTime] = useState<number | null>(null);
  const [aiThinkingElapsed, setAiThinkingElapsed] = useState<number>(0);
  const [messageResponseTimes, setMessageResponseTimes] = useState<Record<string, number>>({});

  // 处理模型切换
  const handleModelChange = (newModel: string) => {
    setSelectedModel(newModel);
    const modelInfo = AI_MODELS.find(m => m.value === newModel);
    message.success(`已切换到 ${modelInfo?.label}，将在下次对话中生效`);
  };

  // 检查是否可以评估
  const checkCanEvaluate = async () => {
    if (!conversation.id) return;
    
    try {
      const response = await evaluationApi.canEvaluateConversation(conversation.id);
      setCanEvaluate(response.data.data.canEvaluate);
    } catch (error) {
      console.error('检查评估条件失败:', error);
      setCanEvaluate(false);
    }
  };

  // 计算是否有AI回复（用于判断是否可以保存残局）
  const hasAIResponse = messages.some(msg => msg.role === 'assistant');

  // 打开评估面板
  const handleOpenEvaluationPanel = () => {
    setEvaluationPanelVisible(true);
  };

  // 处理表态收尾选择
  const handleConversationEndingChoice = async (choice: 'evaluate' | 'continue') => {
    if (choice === 'evaluate') {
      // 结束并进入评估
      setShowConversationEnding(false);
      setEvaluationPanelVisible(true);
      message.info('开始对话评估');
    } else {
      // 继续对话
      setShowConversationEnding(false);
      setInputDisabled(false);
      message.info('继续对话');
    }
  };

  // 处理"时间到了"结束选择
  const handleTimeUpEndingChoice = async (choice: 'evaluate' | 'continue') => {
    if (choice === 'evaluate') {
      // 结束并进入评估
      setShowTimeUpEnding(false);
      setEvaluationPanelVisible(true);
      message.info('开始对话评估');
    } else {
      // 继续对话（但"时间到了"后不应该继续，所以只是关闭弹窗）
      setShowTimeUpEnding(false);
      message.info('对话已结束，无法继续');
    }
  };

  // 处理"时间到了"按钮点击
  const handleTimeUp = () => {
    setIsTimeUp(true);
    message.info('已标记为"时间到了"，请输入您的最后一句话并发送');
  };

  // 查看当前系统提示词
  const handleViewSystemPrompt = async () => {
    try {
      setLoading(true);
      const response = await promptApi.getCurrentSystemPrompt(
        conversation.task?.id,
        conversation.role?.id
      );
      setSystemPromptData(response.data.data);
      setSystemPromptVisible(true);
    } catch (error) {
      console.error('获取系统提示词失败:', error);
      message.error('获取系统提示词失败');
    } finally {
      setLoading(false);
    }
  };
  const messagesEndRef = useRef<HTMLDivElement>(null);

  // 滚动到底部
  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  // 打字机效果
  const typewriterEffect = (messageId: string, fullText: string, speed: number = 30) => {
    setTypingMessageId(messageId);
    let currentIndex = 0;
    
    const typeNextChar = () => {
      if (currentIndex < fullText.length) {
        const partialText = fullText.substring(0, currentIndex + 1);
        
        setMessages(prev => 
          prev.map(msg => 
            msg.id === messageId 
              ? { ...msg, content: partialText }
              : msg
          )
        );
        
        currentIndex++;
        setTimeout(typeNextChar, speed);
      } else {
        setTypingMessageId(null);
        
        // 打字机效果完成后，更新心理状态
        setMessages(prev => {
          const updatedMessages = [...prev];
          updatePsychologicalStateFromMessages(updatedMessages);
          setStateLoading(false); // 停止心理状态加载
          
          // 检查是否触发表态收尾
          checkConversationEnding(updatedMessages);
          
          return updatedMessages;
        });
      }
    };
    
    typeNextChar();
  };

  // 加载对话详情和消息
  const loadConversationDetails = async () => {
    try {
      setLoading(true);
      const response = await conversationApi.getConversationById(conversation.id);
      const conversationData = response.data.data;
      const messages = conversationData.messages || [];
      setMessages(messages);
      
      console.log('🔍 [前端] 加载对话详情，API返回:', {
        hasCurrentPsychState: !!conversationData.current_psychological_state,
        hasCurrentProgressStatus: !!conversationData.current_progress_status,
        messageCount: messages.length
      });
      
      // 优先使用API返回的当前心理状态（从conversations表）
      if (conversationData.current_psychological_state) {
        console.log('✅ [前端] 使用conversations表中的心理状态');
        setCurrentPsychologicalState(conversationData.current_psychological_state);
      } else {
        console.log('⚠️  [前端] conversations表无心理状态，降级到messages');
        // 降级：从最新的AI消息中提取
        updatePsychologicalStateFromMessages(messages);
      }
      
      if (conversationData.current_progress_status) {
        console.log('✅ [前端] 使用conversations表中的进度状态');
        setCurrentProgressStatus(conversationData.current_progress_status);
      }
    } catch (error) {
      console.error('加载对话详情失败:', error);
      message.error('加载对话详情失败');
    } finally {
      setLoading(false);
    }
  };

  // 从消息列表中更新心理状态
  const updatePsychologicalStateFromMessages = (messages: Message[]) => {
    console.log('=== ChatInterface 心理状态更新调试 ===');
    console.log('消息总数:', messages.length);
    
    // 找到最新的AI消息
    const latestAIMessage = [...messages]
      .reverse()
      .find(msg => msg.role === 'assistant' && (msg.psychological_state || msg.progress_status));
    
    console.log('找到的最新AI消息:', !!latestAIMessage);
    
    if (latestAIMessage) {
      console.log('AI消息ID:', latestAIMessage.id);
      console.log('包含psychological_state:', !!latestAIMessage.psychological_state);
      console.log('包含progress_status:', !!latestAIMessage.progress_status);
      
      if (latestAIMessage.psychological_state) {
        console.log('原始psychological_state数据:', latestAIMessage.psychological_state);
        console.log('psychological_state字段:', Object.keys(latestAIMessage.psychological_state));
        console.log('currentStage值:', latestAIMessage.psychological_state.currentStage);
        console.log('customerState值:', latestAIMessage.psychological_state.customerState);
        
        setCurrentPsychologicalState(latestAIMessage.psychological_state);
        console.log('已调用setCurrentPsychologicalState');
      }
      if (latestAIMessage.progress_status) {
        console.log('设置progress_status:', latestAIMessage.progress_status);
        setCurrentProgressStatus(latestAIMessage.progress_status);
      }
    } else {
      console.log('未找到包含心理状态的AI消息');
    }
    console.log('==========================================');
  };

  // 检查是否触发对话结束
  const checkConversationEnding = (messages: Message[]) => {
    console.log('🔍 [调试] checkConversationEnding 被调用, messages.length:', messages.length);
    console.log('🔍 [调试] conversationEndingTriggered:', conversationEndingTriggered);
    
    // 如果已经触发过，不再检查
    if (conversationEndingTriggered) {
      console.log('⚠️  [调试] 已经触发过结束，跳过检查');
      return;
    }

    // 找到最新的AI消息
    const latestAIMessage = [...messages]
      .reverse()
      .find(msg => msg.role === 'assistant' && msg.psychological_state);
    
    console.log('🔍 [调试] latestAIMessage存在?', !!latestAIMessage);
    
    if (latestAIMessage && latestAIMessage.psychological_state) {
      const psychState = latestAIMessage.psychological_state;
      
      console.log('🔍 [调试] psychState:', psychState);
      console.log('🔍 [调试] psychState.stage:', psychState.stage);
      console.log('🔍 [调试] psychState.currentStage:', psychState.currentStage);
      
      // 优先检查新格式：stage.currentStage
      const currentStage = psychState.stage?.currentStage || psychState.currentStage;
      
      console.log('🔍 [调试] 最终currentStage:', currentStage);
      console.log('🔍 [调试] typeof currentStage:', typeof currentStage);
      console.log('🔍 [调试] currentStage === "ending"?', currentStage === 'ending');
      
      if (currentStage === 'ending') {
        console.log('🎬 检测到结束阶段 (currentStage = ending)，触发对话结束交互');
        console.log('🎬 设置 showConversationEnding = true');
        setShowConversationEnding(true);
        setConversationEndingTriggered(true);
        setInputDisabled(true);
        return;
      }
      
      console.log('ℹ️  当前阶段:', currentStage, '- 未达到ending阶段');
    } else {
      console.log('⚠️  [调试] 没有找到包含psychological_state的AI消息');
    }
  };

  // 加载系统设置（包括心理状态模型）
  const loadSystemSettings = async () => {
    try {
      const response = await settingsApi.getSettings();
      const settings = response.data.data;
      if (settings.psychological_state_model) {
        setSelectedModel(settings.psychological_state_model);
      }
    } catch (error) {
      console.error('加载系统设置失败:', error);
      // 保持默认值
    }
  };

  useEffect(() => {
    // 页面加载时先加载系统设置
    loadSystemSettings();
    
    if (conversation.id) {
      loadConversationDetails();
      checkCanEvaluate();
    }
  }, [conversation.id]);

  useEffect(() => {
    scrollToBottom();
  }, [messages]);

  // AI思考计时器
  useEffect(() => {
    let timer: NodeJS.Timeout | null = null;
    
    if (aiThinkingStartTime !== null) {
      timer = setInterval(() => {
        const elapsed = Date.now() - aiThinkingStartTime;
        setAiThinkingElapsed(elapsed);
      }, 100); // 每100ms更新一次
    }
    
    return () => {
      if (timer) clearInterval(timer);
    };
  }, [aiThinkingStartTime]);

  // 发送消息
  const handleSendMessage = async () => {
    if (!inputValue.trim() || inputDisabled) return;

    const userMessage = inputValue.trim();
    setInputValue('');
    setSending(true);
    setStateLoading(true); // 开始心理状态加载

    // 立即显示用户消息
    const tempUserMessage: Message = {
      id: `temp-${Date.now()}`, // 临时ID
      conversation_id: conversation.id,
      role: 'user',
      content: userMessage,
      timestamp: new Date().toISOString()
    };
    setMessages(prev => [...prev, tempUserMessage]);

    // 添加AI思考中的占位消息
    const thinkingMessage: Message = {
      id: `thinking-${Date.now()}`,
      conversation_id: conversation.id,
      role: 'assistant',
      content: '正在思考中...',
      timestamp: new Date().toISOString()
    };
    setMessages(prev => [...prev, thinkingMessage]);

    // 开始计时
    const startTime = Date.now();
    setAiThinkingStartTime(startTime);

    try {
      // 使用新的AI对话端点，同时发送用户消息并获取AI回复
      // 如果isTimeUp为true，传递给后端
      const response = await conversationApi.sendMessageWithAI(
        conversation.id, 
        userMessage, 
        selectedModel,
        isTimeUp  // 传递"时间到了"标记
      );
      
      // 获取真实的消息数据
      const { userMessage: realUserMsg, aiMessage: aiMsg } = response.data.data;
      
      // 停止计时并记录总耗时
      const endTime = Date.now();
      const totalTime = endTime - startTime;
      setAiThinkingStartTime(null);
      setMessageResponseTimes(prev => ({
        ...prev,
        [aiMsg.id]: totalTime
      }));
      console.log(`⏱️ AI回复耗时: ${(totalTime / 1000).toFixed(2)}秒`);
      
      // 如果是"时间到了"，重置标记
      if (isTimeUp) {
        setIsTimeUp(false);
        console.log('⏰ "时间到了"消息已发送，对话将结束');
      }
      
      // 替换临时消息为真实用户消息，移除思考消息，添加空的AI消息准备打字机效果
      const emptyAiMessage: Message = {
        ...aiMsg,
        content: '' // 开始时内容为空
      };
      
      setMessages(prev => {
        // 移除临时用户消息和思考消息，添加真实消息
        const withoutTemp = prev.filter(msg => 
          !msg.id.startsWith('temp-') && !msg.id.startsWith('thinking-')
        );
        return [...withoutTemp, realUserMsg, emptyAiMessage];
      });
      
      // 启动打字机效果
      setTimeout(() => {
        typewriterEffect(aiMsg.id, aiMsg.content);
      }, 500); // 稍微延迟一下让用户看到AI开始回复

      // 更新评估条件
      checkCanEvaluate();

      // 检查对话是否结束（通过重新加载对话详情）
      if (response.data.message === '对话已结束') {
        console.log('⏰ 对话已结束，显示选项弹窗');
        // 延迟一下，等打字机效果完成后再显示弹窗
        setTimeout(() => {
          loadConversationDetails();
          setShowTimeUpEnding(true);
          setInputDisabled(true);
        }, aiMsg.content.length * 30 + 1000); // 根据打字机速度计算延迟
      }

    } catch (error) {
      console.error('AI对话失败:', error);
      message.error('AI对话失败，请稍后再试');
      
      // 停止计时
      setAiThinkingStartTime(null);
      
      // 移除思考消息，保留用户消息，添加错误提示
      setMessages(prev => {
        const withoutThinking = prev.filter(msg => !msg.id.startsWith('thinking-'));
        const errorMessage: Message = {
          id: `error-${Date.now()}`,
          conversation_id: conversation.id,
          role: 'assistant',
          content: '抱歉，我暂时无法回复。请稍后再试。',
          timestamp: new Date().toISOString()
        };
        return [...withoutThinking, errorMessage];
      });
    } finally {
      setSending(false);
      setStateLoading(false); // 确保在任何情况下都停止状态加载
    }
  };

  // 重新生成最后一条AI回复
  const handleRegenerate = async () => {
    if (regenerating || sending || inputDisabled) return;
    
    console.log('🔄 [前端] 开始重说');
    
    setRegenerating(true);
    setInputDisabled(true);
    setStateLoading(true);
    
    // 保存最后一条AI消息（用于错误恢复）
    const lastMessage = messages[messages.length - 1];
    
    try {
      // 乐观更新：删除最后一条AI消息
      setMessages(prev => prev.slice(0, -1));
      console.log('🗑️  [前端] 已删除最后一条AI消息（乐观更新）');
      
      // 添加AI思考中的占位消息
      const thinkingMessage: Message = {
        id: `thinking-${Date.now()}`,
        conversation_id: conversation.id,
        role: 'assistant',
        content: '正在重新思考中...',
        timestamp: new Date().toISOString()
      };
      setMessages(prev => [...prev, thinkingMessage]);
      console.log('💭 [前端] 添加思考中占位消息');
      
      // 开始计时
      const startTime = Date.now();
      setAiThinkingStartTime(startTime);
      
      // 调用API重新生成
      console.log('🤖 [前端] 调用API重新生成');
      const response = await conversationApi.regenerateLastMessage(conversation.id, selectedModel);
      
      // 获取新的AI消息
      const newAIMessage = response.data.data;
      console.log('✅ [前端] 收到新的AI消息, id:', newAIMessage.id);
      
      // 停止计时并记录总耗时
      const endTime = Date.now();
      const totalTime = endTime - startTime;
      setAiThinkingStartTime(null);
      setMessageResponseTimes(prev => ({
        ...prev,
        [newAIMessage.id]: totalTime
      }));
      console.log(`⏱️ AI重新生成耗时: ${(totalTime / 1000).toFixed(2)}秒`);
      
      // 移除思考消息，添加空的AI消息准备打字机效果
      const emptyAiMessage: Message = {
        ...newAIMessage,
        content: '' // 开始时内容为空
      };
      
      setMessages(prev => {
        // 移除思考消息
        const withoutThinking = prev.filter(msg => !msg.id.startsWith('thinking-'));
        return [...withoutThinking, emptyAiMessage];
      });
      
      // 启动打字机效果
      setTimeout(() => {
        typewriterEffect(newAIMessage.id, newAIMessage.content);
      }, 300);
      
      // 更新心理状态
      if (newAIMessage.psychological_state) {
        console.log('💭 [前端] 更新心理状态');
        setCurrentPsychologicalState(newAIMessage.psychological_state);
      }
      
      if (newAIMessage.progress_status) {
        setCurrentProgressStatus(newAIMessage.progress_status);
      }
      
      // 更新评估条件
      checkCanEvaluate();
      
      message.success('重新生成成功');
      console.log('✅ [前端] 重说完成');
      
    } catch (error: any) {
      console.error('❌ [前端] 重说失败:', error);
      message.error(`重新生成失败: ${error.response?.data?.message || error.message || '未知错误'}`);
      
      // 停止计时
      setAiThinkingStartTime(null);
      
      // 错误恢复：移除思考消息，恢复删除的消息
      setMessages(prev => {
        const withoutThinking = prev.filter(msg => !msg.id.startsWith('thinking-'));
        if (lastMessage) {
          console.log('🔙 [前端] 恢复删除的消息');
          return [...withoutThinking, lastMessage];
        }
        return withoutThinking;
      });
    } finally {
      setRegenerating(false);
      setInputDisabled(false);
      setStateLoading(false);
    }
  };

  const handleKeyPress = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSendMessage();
    }
  };

  return (
    <div style={{ height: 'calc(100% - 60px)' }}>
      <Row gutter={16} style={{ height: '100%' }}>
        {/* 左侧：聊天界面 */}
        <Col span={18}>
          <div style={{ height: '100%', display: 'flex', flexDirection: 'column' }}>
      {/* 对话信息和模型选择 */}
      <div style={{ 
        padding: '12px 16px', 
        backgroundColor: '#f5f5f5', 
        borderRadius: '6px',
        marginBottom: '16px',
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center'
      }}>
        <div style={{ fontSize: '14px', color: '#666' }}>
          {conversation.task && <span>任务: {conversation.task.name}</span>}
          {conversation.task && conversation.role && <span style={{ margin: '0 8px' }}>•</span>}
          {conversation.role && <span>角色: {conversation.role.name}</span>}
        </div>
        
        {/* 模型选择器和系统提示词查看 */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <SettingOutlined style={{ color: '#666', fontSize: '14px' }} />
          <Tooltip title="选择AI模型">
            <Select
              value={selectedModel}
              onChange={handleModelChange}
              style={{ width: 150 }}
              size="small"
              options={AI_MODELS.map(model => ({
                value: model.value,
                label: model.label,
                title: model.description
              }))}
            />
          </Tooltip>
          
          <Tooltip title="查看当前系统提示词">
            <Button
              type="text"
              size="small"
              icon={<EyeOutlined />}
              onClick={handleViewSystemPrompt}
              style={{ color: '#666' }}
            >
              提示词
            </Button>
          </Tooltip>

          <Tooltip title={canEvaluate ? "开始整体评估" : "需要至少3条消息才能评估"}>
            <Button
              type="text"
              size="small"
              icon={<FileTextOutlined />}
              onClick={handleOpenEvaluationPanel}
              disabled={!canEvaluate}
              style={{ 
                color: canEvaluate ? '#1890ff' : '#999',
                marginLeft: 8 
              }}
            >
              评估
            </Button>
          </Tooltip>

          <Tooltip title={hasAIResponse ? "保存当前对话为残局" : "需要至少1条AI回复才能保存残局"}>
            <Button
              type="text"
              size="small"
              icon={<SaveOutlined />}
              onClick={() => setSaveScenarioModalVisible(true)}
              disabled={!hasAIResponse}
              style={{ 
                color: hasAIResponse ? '#52c41a' : '#999',
                marginLeft: 8 
              }}
            >
              保存残局
            </Button>
          </Tooltip>
        </div>
      </div>

      {/* 消息列表 */}
      <div style={{ 
        flex: 1, 
        display: 'flex',
        flexDirection: 'column',
        marginBottom: '16px',
        border: '1px solid #d9d9d9',
        borderRadius: '6px',
        minHeight: '400px',
        maxHeight: '500px'
      }}>
        <div style={{
          flex: 1,
          overflow: 'auto',
          padding: '8px',
          scrollBehavior: 'smooth'
        }}>
        {loading ? (
          <div style={{ 
            display: 'flex', 
            justifyContent: 'center', 
            alignItems: 'center', 
            height: '200px' 
          }}>
            <Spin size="large" />
          </div>
        ) : messages.length === 0 ? (
          <Empty 
            description="还没有消息，开始对话吧！"
            image={Empty.PRESENTED_IMAGE_SIMPLE}
            style={{ marginTop: '60px' }}
          />
        ) : (
          <List
            dataSource={messages}
            renderItem={(message) => (
              <List.Item
                key={message.id}
                style={{ 
                  border: 'none',
                  padding: '8px 0',
                  justifyContent: message.role === 'user' ? 'flex-end' : 'flex-start'
                }}
              >
                <div
                  style={{
                    display: 'flex',
                    flexDirection: message.role === 'user' ? 'row-reverse' : 'row',
                    alignItems: 'flex-start',
                    maxWidth: '80%'
                  }}
                >
                  <Avatar
                    size={40}
                    icon={
                      message.role === 'user' 
                        ? <UserOutlined /> 
                        : message.id.startsWith('thinking-')
                          ? <LoadingOutlined spin />
                          : <RobotOutlined />
                    }
                    style={{
                      backgroundColor: message.role === 'user' ? '#1890ff' : '#52c41a',
                      margin: message.role === 'user' ? '0 0 0 8px' : '0 8px 0 0',
                      flexShrink: 0,
                      minWidth: '40px'
                    }}
                  />
                  <div
                    style={{
                      backgroundColor: message.role === 'user' 
                        ? '#1890ff' 
                        : message.id.startsWith('thinking-')
                          ? '#e6f7ff'
                          : '#f0f0f0',
                      color: message.role === 'user' 
                        ? 'white' 
                        : message.id.startsWith('thinking-')
                          ? '#1890ff'
                          : 'black',
                      padding: '8px 12px',
                      borderRadius: '8px',
                      maxWidth: '100%',
                      wordBreak: 'break-word',
                      fontStyle: message.id.startsWith('thinking-') ? 'italic' : 'normal'
                    }}
                  >
                    <div>
                      {message.content}
                      {/* 思考中的计时器 */}
                      {message.id.startsWith('thinking-') && aiThinkingStartTime !== null && (
                        <span style={{ 
                          marginLeft: '8px', 
                          color: '#1890ff',
                          fontSize: '12px',
                          fontWeight: 'normal'
                        }}>
                          ({(aiThinkingElapsed / 1000).toFixed(1)}s)
                        </span>
                      )}
                      {typingMessageId === message.id && (
                        <span 
                          style={{ 
                            animation: 'blink 1s infinite',
                            marginLeft: '2px'
                          }}
                        >
                          |
                        </span>
                      )}
                    </div>
                    {/* AI消息的总耗时显示 */}
                    {message.role === 'assistant' && 
                     !message.id.startsWith('thinking-') && 
                     !message.id.startsWith('error-') &&
                     messageResponseTimes[message.id] && (
                      <div style={{
                        fontSize: '11px',
                        color: '#8c8c8c',
                        marginTop: '4px',
                        fontStyle: 'italic'
                      }}>
                        ⏱️ 本次回复耗时: {(messageResponseTimes[message.id] / 1000).toFixed(2)}秒
                      </div>
                    )}
                    <div
                      style={{
                        fontSize: '11px',
                        opacity: 0.7,
                        marginTop: '4px',
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center'
                      }}
                    >
                      <span>{new Date(message.timestamp).toLocaleTimeString()}</span>
                      {/* 重说按钮：只在最后一条AI消息显示 */}
                      {message.role === 'assistant' && 
                       messages.indexOf(message) === messages.length - 1 && 
                       !sending && 
                       !regenerating && 
                       !inputDisabled &&
                       !message.id.startsWith('thinking-') && (
                        <Tooltip title="重新生成回复">
                          <Button
                            type="text"
                            size="small"
                            icon={<RedoOutlined />}
                            onClick={handleRegenerate}
                            style={{
                              fontSize: '12px',
                              height: '20px',
                              padding: '0 4px',
                              color: '#1890ff'
                            }}
                          >
                            重说
                          </Button>
                        </Tooltip>
                      )}
                    </div>
                  </div>
                </div>
              </List.Item>
            )}
          />
        )}
        <div ref={messagesEndRef} />
        </div>
        
        {/* 表态收尾特殊消息 */}
        {showConversationEnding && (
          <div style={{
            padding: '16px',
            textAlign: 'center',
            backgroundColor: '#fff7e6',
            border: '1px solid #ffd591',
            borderRadius: '6px',
            margin: '8px 0'
          }}>
            <div style={{
              fontSize: '16px',
              fontWeight: 'bold',
              color: '#d46b08',
              marginBottom: '12px'
            }}>
              🎭 角色已经主动结束对话
            </div>
            <div style={{ display: 'flex', justifyContent: 'center', gap: '12px' }}>
              <Button 
                type="primary" 
                onClick={() => handleConversationEndingChoice('evaluate')}
                style={{ minWidth: '120px' }}
              >
                结束并进入评估
              </Button>
              <Button 
                onClick={() => handleConversationEndingChoice('continue')}
                style={{ minWidth: '120px' }}
              >
                继续对话
              </Button>
            </div>
          </div>
        )}

        {/* "时间到了"结束特殊消息 */}
        {showTimeUpEnding && (
          <div style={{
            padding: '16px',
            textAlign: 'center',
            backgroundColor: '#fff7e6',
            border: '1px solid #ffd591',
            borderRadius: '6px',
            margin: '8px 0'
          }}>
            <div style={{
              fontSize: '16px',
              fontWeight: 'bold',
              color: '#d46b08',
              marginBottom: '12px'
            }}>
              ⏰ 对话时间已到
            </div>
            <div style={{ display: 'flex', justifyContent: 'center', gap: '12px' }}>
              <Button 
                type="primary" 
                onClick={() => handleTimeUpEndingChoice('evaluate')}
                style={{ minWidth: '120px' }}
              >
                进入评估
              </Button>
              <Button 
                onClick={() => handleTimeUpEndingChoice('continue')}
                style={{ minWidth: '120px' }}
              >
                关闭
              </Button>
            </div>
          </div>
        )}
      </div>

      {/* 输入区域 */}
      <div style={{ display: 'flex', gap: '8px' }}>
        <TextArea
          value={inputValue}
          onChange={(e) => setInputValue(e.target.value)}
          onKeyPress={handleKeyPress}
          placeholder={inputDisabled ? "对话已暂停，请选择上方选项" : "输入您的消息... (Enter发送，Shift+Enter换行)"}
          autoSize={{ minRows: 1, maxRows: 4 }}
          disabled={sending || inputDisabled}
        />
        <Tooltip title="标记对话时间到了">
          <Button
            icon={<ClockCircleOutlined />}
            onClick={handleTimeUp}
            disabled={sending || inputDisabled || isTimeUp}
            style={{ 
              alignSelf: 'flex-end',
              backgroundColor: isTimeUp ? '#fff7e6' : undefined,
              borderColor: isTimeUp ? '#ffa940' : undefined,
              color: isTimeUp ? '#fa8c16' : undefined
            }}
          >
            {isTimeUp ? '已标记' : '时间到了'}
          </Button>
        </Tooltip>
        <Button
          type="primary"
          icon={<SendOutlined />}
          onClick={handleSendMessage}
          loading={sending}
          disabled={!inputValue.trim() || sending || inputDisabled}
          style={{ alignSelf: 'flex-end' }}
        >
          发送
        </Button>
      </div>

          </div>
        </Col>
        
        {/* 右侧：心理状态摘要 */}
        <Col span={6}>
          <PsychologicalStateSummary
            currentState={currentPsychologicalState}
            isLoading={stateLoading}
            onViewDetails={() => setPsychStateDetailVisible(true)}
            className="psychological-state-summary"
          />
        </Col>
      </Row>

      {/* 系统提示词查看模态框 */}
      <Modal
        title="当前系统提示词"
        open={systemPromptVisible}
        onCancel={() => setSystemPromptVisible(false)}
        footer={[
          <Button key="close" onClick={() => setSystemPromptVisible(false)}>
            关闭
          </Button>
        ]}
        width={800}
      >
        {systemPromptData && (
          <div>
            {/* 提示词信息 */}
            {systemPromptData.promptInfo && (
              <div style={{ 
                padding: '12px', 
                backgroundColor: '#f0f9ff', 
                borderRadius: '6px', 
                marginBottom: '16px',
                border: '1px solid #91d5ff'
              }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                  <Title level={5} style={{ margin: 0, color: '#1890ff' }}>
                    {systemPromptData.promptInfo.name}
                  </Title>
                  <Text style={{ fontSize: '12px', color: '#666' }}>
                    版本 v{systemPromptData.promptInfo.version}
                  </Text>
                </div>
                <Text style={{ fontSize: '12px', color: '#666' }}>
                  更新时间: {new Date(systemPromptData.promptInfo.updated_at).toLocaleString()}
                </Text>
              </div>
            )}

            {/* 渲染后的提示词内容 */}
            <div style={{ marginBottom: '16px' }}>
              <Title level={5}>实际发送给AI的提示词:</Title>
              <div style={{ 
                padding: '12px', 
                backgroundColor: '#f5f5f5', 
                borderRadius: '6px',
                border: '1px solid #d9d9d9',
                maxHeight: '400px',
                overflow: 'auto'
              }}>
                <pre style={{ 
                  whiteSpace: 'pre-wrap', 
                  fontFamily: 'inherit',
                  margin: 0,
                  fontSize: '13px',
                  lineHeight: '1.5'
                }}>
                  {systemPromptData.prompt}
                </pre>
              </div>
            </div>

            {/* 原始模板 */}
            <div>
              <Title level={5}>原始模板:</Title>
              <div style={{ 
                padding: '12px', 
                backgroundColor: '#fafafa', 
                borderRadius: '6px',
                border: '1px solid #e8e8e8',
                maxHeight: '300px',
                overflow: 'auto'
              }}>
                <pre style={{ 
                  whiteSpace: 'pre-wrap', 
                  fontFamily: 'inherit',
                  margin: 0,
                  fontSize: '13px',
                  lineHeight: '1.5',
                  color: '#666'
                }}>
                  {systemPromptData.template}
                </pre>
              </div>
            </div>
          </div>
        )}
      </Modal>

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
          progressStatus={currentProgressStatus}
          isLoading={stateLoading}
        />
      </Modal>

      {/* 评估面板 */}
      <EvaluationPanelV2
        visible={evaluationPanelVisible}
        onClose={() => setEvaluationPanelVisible(false)}
        conversationId={conversation.id || ''}
        canEvaluate={canEvaluate}
      />

      {/* 保存残局弹窗 */}
      <SaveScenarioModal
        visible={saveScenarioModalVisible}
        conversationId={conversation.id || ''}
        conversationName={conversation.name || '未命名对话'}
        uiState={{
          can_evaluate: canEvaluate,
          conversation_ending_triggered: conversationEndingTriggered,
          show_conversation_ending: showConversationEnding,
          input_disabled: inputDisabled
        }}
        onClose={() => setSaveScenarioModalVisible(false)}
        onSuccess={() => {
          message.success('残局已保存，可以在管理后台查看');
        }}
      />
    </div>
  );
};

export default ChatInterface;
