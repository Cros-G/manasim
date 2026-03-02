/**
 * ManaSim 聊天界面组件
 * 
 * 功能：
 * - 显示对话消息
 * - 发送消息
 * - 显示认知状态面板（V1/V2）
 * - 显示 Facilitator 调试信息
 * - 支持 V1/V2 模式切换
 */

import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  Card, Input, Button, List, Space, Typography, Spin, message,
  Collapse, Tag, Progress, Descriptions, Tooltip, Select, Switch, Popover, Dropdown
} from 'antd';
import {
  ArrowLeftOutlined, SendOutlined, UserOutlined, RobotOutlined,
  BulbOutlined, HeartOutlined, FileTextOutlined, ThunderboltOutlined,
  ClockCircleOutlined, RedoOutlined, HistoryOutlined, ExperimentOutlined,
  SoundOutlined, BarChartOutlined, PlayCircleOutlined, PauseCircleOutlined,
  SettingOutlined, InfoCircleOutlined, EditOutlined
} from '@ant-design/icons';
import ManasimEvaluationModal from './ManasimEvaluationModal';
import ManasimEvalModal from './ManasimEvalModal';
import ReactMarkdown from 'react-markdown';
import ManasimSimulatorModal from './ManasimSimulatorModal';
import ManasimMessageCommentComponent from './ManasimMessageComment';
import { simulatorApi, ManasimSimulator } from '../services/manasimApi';
import type { ManasimEvaluation, ManasimMessageComment, IntentClassification } from '../types/manasim';
import { manasimApi } from '../services/manasimApi';
import ManasimTMIPanel from './ManasimTMIPanel';
import ManasimNumericTMIPanel from './ManasimNumericTMIPanel';
import type { 
  ManasimMessage, 
  ManasimConversation, 
  ManasimCognitiveState,
  ManasimFacilitatorOutput,
  ManasimTMIState,
  ManasimFacilitatorV2Output,
  InfoExtractorOutput,
  TMIPDefinition,
  NumericTMIState,
  TMIMode as ScenarioTMIMode,
  ManasimScenario
} from '../types/manasim';

// 扩展消息类型，添加计时信息
interface DisplayMessage extends ManasimMessage {
  timing?: {
    facilitatorMs: number;
    managerMs: number;
    totalMs: number;
  };
}

const { TextArea } = Input;
const { Text, Paragraph } = Typography;
const { Panel } = Collapse;

interface ManasimChatInterfaceProps {
  conversationId: string;
  conversationName: string;
  onBack: () => void;
}

const ManasimChatInterface: React.FC<ManasimChatInterfaceProps> = ({
  conversationId,
  conversationName,
  onBack
}) => {
  // 状态
  const [messages, setMessages] = useState<DisplayMessage[]>([]);
  const [conversation, setConversation] = useState<ManasimConversation | null>(null);
  const [inputValue, setInputValue] = useState('');
  const [sending, setSending] = useState(false);
  const [regenerating, setRegenerating] = useState(false);
  const [loading, setLoading] = useState(true);
  const [lastFacilitatorOutput, setLastFacilitatorOutput] = useState<ManasimFacilitatorOutput | null>(null);

  // TMI 模式：'v1' | 'v2' | 'v3'
  type TMIMode = 'v1' | 'v2' | 'v3';
  const [tmiMode, setTmiMode] = useState<TMIMode>('v3');  // 默认使用 V3
  const [tmiState, setTmiState] = useState<ManasimTMIState | null>(null);
  const [lastFacilitatorV2Output, setLastFacilitatorV2Output] = useState<ManasimFacilitatorV2Output | null>(null);
  
  // 场景特化 TMIP 定义
  const [scenarioTMIP, setScenarioTMIP] = useState<TMIPDefinition | null>(null);
  
  // 场景 TMI 模式（语义式 or 数值式）
  const [scenarioTmiMode, setScenarioTmiMode] = useState<ScenarioTMIMode>('semantic');
  const [numericTmiState, setNumericTmiState] = useState<NumericTMIState | null>(null);
  const [numericTmiReasons, setNumericTmiReasons] = useState<{ trust: string; mindset: string; interest: string } | null>(null);  // 🔥 数值式 TMI 的 reason
  const [numericHistoryInfo, setNumericHistoryInfo] = useState<string[]>([]);  // 🔥 数值式 TMI 的 history_info
  // Nudger 每轮检测历史
  const [nudgerHistory, setNudgerHistory] = useState<Array<{
    round: number;
    has_issue: boolean;
    reminder: string;
    reasoning: string;
  }>>([]);
  
  // V3 信息提取器状态
  const [infoExtractorResult, setInfoExtractorResult] = useState<InfoExtractorOutput | null>(null);
  const [infoExtractorPending, setInfoExtractorPending] = useState(false);
  
  // 评估状态（学员能力评估）
  const [evaluationVisible, setEvaluationVisible] = useState(false);
  const [evaluation, setEvaluation] = useState<ManasimEvaluation | null>(null);
  const [evaluationLoading, setEvaluationLoading] = useState(false);
  const [evaluationError, setEvaluationError] = useState<string | null>(null);
  // 评估模式：'unified'(整体评估) | 'independent'(独立评估，默认)
  const [evaluationMode, setEvaluationMode] = useState<'unified' | 'independent'>('independent');
  const infoExtractorPollRef = useRef<NodeJS.Timeout | null>(null);

  // Scenario Eval 状态（AI 下属行为评估）
  const [scenarioEvalVisible, setScenarioEvalVisible] = useState(false);

  // 实时计时状态
  const [elapsedTime, setElapsedTime] = useState<number>(0);
  const timerRef = useRef<NodeJS.Timeout | null>(null);

  // Simulator 模式状态
  const [simulatorMode, setSimulatorMode] = useState(false);
  const [simulatorRunning, setSimulatorRunning] = useState(false);

  // 消息点评状态
  const [messageComments, setMessageComments] = useState<Record<string, ManasimMessageComment>>({});
  const [commentGenerating, setCommentGenerating] = useState<string | null>(null);  // 正在生成点评的 messageId
  
  // 场景信息气泡状态
  const [scenarioInfo, setScenarioInfo] = useState<ManasimScenario | null>(null);
  const [showScenarioInfo, setShowScenarioInfo] = useState(false);
  
  // 编辑消息状态
  const [editingMessageId, setEditingMessageId] = useState<string | null>(null);
  const [selectedSimulator, setSelectedSimulator] = useState<ManasimSimulator | null>(null);
  const [simulatorModalVisible, setSimulatorModalVisible] = useState(false);
  const [simulatorContent, setSimulatorContent] = useState(''); // Simulator 生成中的内容
  const simulatorStopRef = useRef(false);

  // TTS 状态
  const [ttsEnabled, setTtsEnabled] = useState<boolean>(false);
  const audioContextRef = useRef<AudioContext | null>(null);
  const audioQueueRef = useRef<ArrayBuffer[]>([]);
  const isPlayingRef = useRef<boolean>(false);

  // 🔍 意图分类状态
  const [isConversationEnded, setIsConversationEnded] = useState(false);  // 对话是否已结束
  const [lastIntentResult, setLastIntentResult] = useState<{
    classification: IntentClassification;
    reason: string;
  } | null>(null);  // 最近一次意图判定结果

  const messagesEndRef = useRef<HTMLDivElement>(null);

  // 初始化 AudioContext
  const getAudioContext = useCallback(() => {
    if (!audioContextRef.current) {
      audioContextRef.current = new AudioContext();
    }
    return audioContextRef.current;
  }, []);

  // 播放音频队列
  const playNextAudio = useCallback(async () => {
    if (isPlayingRef.current || audioQueueRef.current.length === 0) return;
    
    isPlayingRef.current = true;
    const audioData = audioQueueRef.current.shift();
    
    if (audioData) {
      try {
        const audioContext = getAudioContext();
        const audioBuffer = await audioContext.decodeAudioData(audioData.slice(0));
        const source = audioContext.createBufferSource();
        source.buffer = audioBuffer;
        source.connect(audioContext.destination);
        
        source.onended = () => {
          isPlayingRef.current = false;
          playNextAudio(); // 播放下一个
        };
        
        source.start();
      } catch (err) {
        console.error('[TTS] 解码音频失败:', err);
        isPlayingRef.current = false;
        playNextAudio(); // 跳过错误，继续播放
      }
    } else {
      isPlayingRef.current = false;
    }
  }, [getAudioContext]);

  // 添加音频到队列
  const queueAudio = useCallback((base64Audio: string) => {
    try {
      const binaryString = atob(base64Audio);
      const len = binaryString.length;
      const bytes = new Uint8Array(len);
      for (let i = 0; i < len; i++) {
        bytes[i] = binaryString.charCodeAt(i);
      }
      audioQueueRef.current.push(bytes.buffer);
      playNextAudio();
    } catch (err) {
      console.error('[TTS] Base64 解码失败:', err);
    }
  }, [playNextAudio]);

  // 清空音频队列
  const clearAudioQueue = useCallback(() => {
    audioQueueRef.current = [];
    isPlayingRef.current = false;
  }, []);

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

  // V3: 轮询信息提取器结果
  const startInfoExtractorPoll = () => {
    // 先停止之前的轮询
    stopInfoExtractorPoll();
    
    setInfoExtractorPending(true);
    setInfoExtractorResult(null);
    
    let pollCount = 0;
    const MAX_POLLS = 30; // 最多轮询 30 次（15秒）
    
    const poll = async () => {
      pollCount++;
      
      // 超时停止
      if (pollCount > MAX_POLLS) {
        console.log('[V3] 信息提取器轮询超时，停止');
        setInfoExtractorPending(false);
        if (infoExtractorPollRef.current) {
          clearInterval(infoExtractorPollRef.current);
          infoExtractorPollRef.current = null;
        }
        return;
      }
      
      try {
        const response = await manasimApi.conversations.getInfoExtractorResult(conversationId);
        const data = response.data;
        
        // 当 pending 为 false 时停止轮询（不管有没有数据）
        if (data.success && !data.pending) {
          setInfoExtractorPending(false);
          if (infoExtractorPollRef.current) {
            clearInterval(infoExtractorPollRef.current);
            infoExtractorPollRef.current = null;
          }
          
          if (data.data) {
            setInfoExtractorResult(data.data);
            
            // 🔥 关键：把新提取的信息合并到 tmiState.history_info
            const newInfo = data.data?.new_info || [];
            console.log('[V3] 信息提取器结果:', { newInfo });
            if (newInfo.length > 0) {
              setTmiState(prev => {
                if (!prev) return prev;
                const merged = [...prev.history_info, ...newInfo];
                console.log('[V3] 合并后 history_info:', merged);
                return {
                  ...prev,
                  history_info: merged
                };
              });
            }
            console.log('[V3] 信息提取器结果获取成功，新增信息:', newInfo.length);
          } else {
            console.log('[V3] 信息提取器无结果');
          }
        }
      } catch (error) {
        console.error('[V3] 轮询信息提取器失败:', error);
      }
    };
    
    // 每 500ms 轮询一次
    infoExtractorPollRef.current = setInterval(poll, 500);
    // 立即执行一次
    poll();
  };

  // 停止信息提取器轮询
  const stopInfoExtractorPoll = () => {
    if (infoExtractorPollRef.current) {
      clearInterval(infoExtractorPollRef.current);
      infoExtractorPollRef.current = null;
    }
  };

  // 组件卸载时清理计时器
  useEffect(() => {
    return () => {
      stopTimer();
      stopInfoExtractorPoll();
    };
  }, []);

  // 滚动到底部
  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  // 渲染消息内容，将 [非语言行为] 用特殊样式显示
  const renderMessageContent = (content: string, isUser: boolean) => {
    // 匹配 [xxx] 格式的非语言行为
    const parts = content.split(/(\[[^\]]+\])/g);
    
    return parts.map((part, index) => {
      if (part.match(/^\[[^\]]+\]$/)) {
        // 非语言行为：用斜体+特殊颜色
        return (
          <span
            key={index}
            style={{
              fontStyle: 'italic',
              color: isUser ? 'rgba(255,255,255,0.8)' : '#8c8c8c',
              backgroundColor: isUser ? 'rgba(255,255,255,0.1)' : '#f5f5f5',
              padding: '0 4px',
              borderRadius: 4,
              fontSize: '0.9em'
            }}
          >
            {part}
          </span>
        );
      }
      return <span key={index}>{part}</span>;
    });
  };

  // 根据 initial_status 计算初始 TMI 状态
  const getInitialTMIState = (initialStatus: { trust_level: number; emotional_state: string; concerns: string[] }): ManasimTMIState => {
    // 根据 trust_level (1-5) 推断 Trust 维度
    let trustLevel: 'guarded' | 'professional' | 'safe' = 'guarded';
    let trustReason = '对领导意图持警惕态度';
    if (initialStatus.trust_level >= 4) {
      trustLevel = 'safe';
      trustReason = '对领导有较高信任';
    } else if (initialStatus.trust_level >= 2.5) {
      trustLevel = 'professional';
      trustReason = '保持职业化观望态度';
    }

    // 默认初始状态较低
    return {
      trust: {
        level: trustLevel,
        reason: trustReason
      },
      mindset: {
        level: 'burden',
        reason: '视任务为额外负担'
      },
      interest: {
        level: 'loss',
        reason: '担心投入产出不成比例'
      },
      current_posture: {
        pattern: 'polite_wall',
        behavior_guide: '语气客气但坚决。使用"忙"等理由推脱。'
      },
      history_info: []
    };
  };

  // 从 TMIP initial_state 初始化 TMI 状态（新方法，优先使用）
  const getInitialTMIStateFromTMIP = (
    initialState: { trust: string; mindset: string; interest: string },
    posturePatterns?: { patterns?: Array<{ name: string; tmi_context: string; behavior_guide: string }> }
  ): ManasimTMIState => {
    // 根据 TMIP 的 posture_patterns 匹配初始姿态
    const inferPosture = () => {
      if (posturePatterns?.patterns && posturePatterns.patterns.length > 0) {
        // 遍历场景定义的姿态模式，找到匹配的
        for (const pattern of posturePatterns.patterns) {
          const context = pattern.tmi_context || '';
          // 解析 tmi_context（如 "trust=doubtful or mindset=task_as_assignment"）
          const conditions = context.split(/\s+or\s+|,\s*/i);
          
          for (const condition of conditions) {
            const match = condition.trim().match(/(\w+)\s*=\s*(\w+)/);
            if (match) {
              const [, dimension, value] = match;
              const currentValue = { trust: initialState.trust, mindset: initialState.mindset, interest: initialState.interest }[dimension];
              if (currentValue === value) {
                console.log(`[ManaSim] 匹配姿态 "${pattern.name}"，条件: ${condition}`);
                return { pattern: pattern.name as any, behavior_guide: pattern.behavior_guide || '' };
              }
            }
          }
        }
        // 默认使用第一个姿态
        const defaultPattern = posturePatterns.patterns[0];
        return { pattern: defaultPattern.name as any, behavior_guide: defaultPattern.behavior_guide || '' };
      }
      
      // 没有 posture_patterns，回退到老逻辑
      if (initialState.trust.includes('guard') || initialState.trust.includes('doubt')) {
        return { pattern: 'polite_wall' as const, behavior_guide: '语气客气但坚决' };
      }
      return { pattern: 'polite_wall' as const, behavior_guide: '默认姿态' };
    };

    return {
      trust: {
        level: initialState.trust as any,
        reason: `初始状态: ${initialState.trust}`
      },
      mindset: {
        level: initialState.mindset as any,
        reason: `初始状态: ${initialState.mindset}`
      },
      interest: {
        level: initialState.interest as any,
        reason: `初始状态: ${initialState.interest}`
      },
      current_posture: inferPosture(),
      history_info: []
    };
  };

  // 从 cognitive_state 恢复 TMI 状态（用于继续已有对话）
  const recoverTMIStateFromCognitive = (cognitiveState: any): ManasimTMIState => {
    // 检测是否是新的 TMI 格式（trust.level 是字符串）
    const isNewTMIFormat = cognitiveState.trust?.level && 
      typeof cognitiveState.trust.level === 'string';
    
    if (isNewTMIFormat) {
      // 新格式：直接使用存储的值
      return {
        trust: {
          level: cognitiveState.trust.level,
          reason: cognitiveState.trust.reason || ''
        },
        mindset: {
          level: cognitiveState.mindset?.level || 'burden',
          reason: cognitiveState.mindset?.reason || ''
        },
        interest: {
          level: cognitiveState.interest?.level || 'loss',
          reason: cognitiveState.interest?.reason || ''
        },
        current_posture: {
          pattern: cognitiveState.current_posture?.pattern || 'polite_wall',
          behavior_guide: cognitiveState.current_posture?.behavior_guide || ''
        },
        history_info: cognitiveState.history_info || []
      };
    }

    // 老格式：从 trust.level (1-5) 反推 TMI trust level
    let trustLevel: 'guarded' | 'professional' | 'safe' = 'guarded';
    if (cognitiveState.trust?.level >= 4) {
      trustLevel = 'safe';
    } else if (cognitiveState.trust?.level >= 2.5) {
      trustLevel = 'professional';
    }

    // 从 emotional_state 反推 posture
    type PostureType = 'polite_wall' | 'the_trap' | 'the_haggle' | 'active_ownership';
    const emotionToPosture: Record<string, PostureType> = {
      '警惕/疏离': 'polite_wall',
      '警惕/客气': 'polite_wall',
      '怀疑/试探': 'the_trap',
      '犹豫/试探': 'the_haggle',
      '积极/投入': 'active_ownership',
      '中立': 'polite_wall',
      '平静': 'polite_wall'
    };
    const posture: PostureType = emotionToPosture[cognitiveState.emotional_state] || 'polite_wall';

    // 根据 posture 推断 mindset 和 interest
    // 使用与后端一致的类型: identity_match, mastery
    let mindsetLevel: 'burden' | 'rationalizing' | 'identity_match' = 'burden';
    let interestLevel: 'loss' | 'negotiable' | 'mastery' = 'loss';

    if (posture === 'active_ownership') {
      mindsetLevel = 'identity_match';
      interestLevel = 'mastery';
    } else if (posture === 'the_haggle') {
      mindsetLevel = 'rationalizing';
      interestLevel = 'negotiable';
    } else if (posture === 'the_trap') {
      mindsetLevel = 'rationalizing';
      interestLevel = 'loss';
    }

    const postureGuides: Record<PostureType, string> = {
      'polite_wall': '语气客气但坚决。使用"忙"等理由推脱。',
      'the_trap': '表面配合，实则设套。提出苛刻条件试探。',
      'the_haggle': '开始讨价还价，试探能获得什么支持。',
      'active_ownership': '主动承担责任，积极投入工作。'
    };

    return {
      trust: {
        level: trustLevel,
        reason: cognitiveState.trust?.summary || '从历史状态恢复'
      },
      mindset: {
        level: mindsetLevel,
        reason: '从历史状态推断'
      },
      interest: {
        level: interestLevel,
        reason: '从历史状态推断'
      },
      current_posture: {
        pattern: posture,
        behavior_guide: postureGuides[posture]
      },
      history_info: cognitiveState.history_info || []
    };
  };

  // 加载对话数据
  const loadConversation = async () => {
    try {
      setLoading(true);
      const response = await manasimApi.conversations.getById(conversationId);
      const data = response.data?.data;
      if (data) {
        setConversation(data.conversation);
        setMessages(data.messages);
        
        // 找到最后一条 assistant 消息的 facilitator_output
        const lastAssistantMsg = [...data.messages].reverse().find(m => m.role === 'assistant');
        if (lastAssistantMsg?.facilitator_output) {
          setLastFacilitatorOutput(lastAssistantMsg.facilitator_output);
        }

        // V2/V3 模式：恢复或初始化 TMI 状态
        if (tmiMode === 'v2' || tmiMode === 'v3') {
          // 🔥 无论是新对话还是继续对话，都需要加载场景 TMIP 定义
          try {
            const scenarioResponse = await manasimApi.scenarios.getById(data.conversation.scenario_id);
            const scenarioData = scenarioResponse.data?.data;
            
            // 检测场景 TMI 模式
            const scenarioTmiModeValue = scenarioData?.scenario?.tmi_mode || 'semantic';
            setScenarioTmiMode(scenarioTmiModeValue);
            console.log('📋 [ManaSim] 场景 TMI 模式:', scenarioTmiModeValue);
            
            // 🔥 保存场景信息（用于信息气泡展示）
            if (scenarioData?.scenario) {
              setScenarioInfo(scenarioData.scenario);
            }
            
            // 保存场景 TMIP 定义（用于 Panel 显示正确的级别标签）
            if (scenarioData?.scenario?.tmip_definition) {
              console.log('📋 [ManaSim] 加载场景特化 TMIP 定义');
              setScenarioTMIP(scenarioData.scenario.tmip_definition);
            }
            
            // 检查是否有用户消息或 Simulator 消息（有的话说明是继续对话，需要恢复状态）
            // 🔥 修复：Simulator 对话中 role='simulator' 代替了 role='user'
            const hasUserMessages = data.messages.some((m: any) => m.role === 'user' || m.role === 'simulator');
            
            // 数值式 TMI 模式处理
            if (scenarioTmiModeValue === 'numeric') {
              // 恢复或初始化数值式 TMI 状态
              if (hasUserMessages && data.conversation?.cognitive_state) {
                // 从对话状态恢复
                // 🔥 修复：cognitive_state 格式是 {trust: {score, reason}, ...}，不是 {trust: number}
                const cs = data.conversation.cognitive_state as any;
                // 检查是否是数值式格式（有 score 字段）
                if (cs.trust?.score !== undefined) {
                  setNumericTmiState({
                    trust: cs.trust.score,
                    mindset: cs.mindset.score,
                    interest: cs.interest.score
                  });
                  // 🔥 恢复 reason（如果有）
                  setNumericTmiReasons({
                    trust: cs.trust.reason || '',
                    mindset: cs.mindset.reason || '',
                    interest: cs.interest.reason || ''
                  });
                  // 🔥 恢复 history_info
                  setNumericHistoryInfo(cs.history_info || []);
                  console.log('📋 [ManaSim] 恢复数值式 TMI (score格式):', {
                    trust: cs.trust.score,
                    mindset: cs.mindset.score,
                    interest: cs.interest.score,
                    reasons: { trust: cs.trust.reason, mindset: cs.mindset.reason, interest: cs.interest.reason },
                    history_info: cs.history_info
                  });
                } else if (typeof cs.trust === 'number') {
                  // 兼容旧格式（直接是数字）
                  setNumericTmiState({
                    trust: cs.trust,
                    mindset: cs.mindset,
                    interest: cs.interest
                  });
                  setNumericTmiReasons(null);  // 旧格式没有 reason
                  setNumericHistoryInfo(cs.history_info || []);
                  console.log('📋 [ManaSim] 恢复数值式 TMI (number格式):', cs);
                }
              } else {
                // 从场景定义初始化
                const numDef = scenarioData?.scenario?.numeric_tmi_definition;
                if (numDef) {
                  setNumericTmiState({
                    trust: numDef.trust?.initial_score || 3,
                    mindset: numDef.mindset?.initial_score || 3,
                    interest: numDef.interest?.initial_score || 3
                  });
                  setNumericHistoryInfo([]);  // 🔥 初始化为空
                  console.log('📋 [ManaSim] 初始化数值式 TMI:', numDef);
                }
              }
              // 🔥 恢复 nudger 历史（从所有 assistant 消息的 facilitator_output 中提取）
              const restoredNudgerHistory: Array<{
                round: number; has_issue: boolean; reminder: string; reasoning: string;
              }> = [];
              let nudgerRound = 0;
              for (const msg of data.messages) {
                if (msg.role === 'assistant' && (msg as any).facilitator_output?.nudger) {
                  nudgerRound++;
                  const n = (msg as any).facilitator_output.nudger;
                  restoredNudgerHistory.push({
                    round: nudgerRound,
                    has_issue: Boolean(n.has_issue),
                    reminder: n.reminder || '',
                    reasoning: n.reasoning || ''
                  });
                }
              }
              if (restoredNudgerHistory.length > 0) {
                setNudgerHistory(restoredNudgerHistory);
                console.log('📋 [ManaSim] 恢复 Nudger 历史:', restoredNudgerHistory.length, '轮');
              }
            } else {
              // 语义式 TMI 模式处理（原有逻辑）
              // 🔥 修复：优先从 conversation.cognitive_state 恢复（和后端逻辑一致）
              // 因为后端每次处理消息后都会 updateConversationState 更新对话表
              if (hasUserMessages && data.conversation?.cognitive_state) {
                console.log('📋 [ManaSim] 从对话表的 cognitive_state 恢复 TMI');
                console.log('📋 [ManaSim] conversation.cognitive_state:', data.conversation.cognitive_state);
                const recoveredTMI = recoverTMIStateFromCognitive(data.conversation.cognitive_state);
                setTmiState(recoveredTMI);
                console.log('📋 [ManaSim] 恢复的 TMI 状态:', recoveredTMI);
                console.log('📋 [ManaSim] 恢复的 history_info:', recoveredTMI.history_info);
              } else {
                // 首次对话，使用初始状态
                // 优先从 TMIP 的 initial_state 初始化
                if (scenarioData?.scenario?.tmip_definition?.initial_state) {
                  console.log('📋 [ManaSim] 从 TMIP initial_state 初始化 TMI 状态');
                  const initialState = scenarioData.scenario.tmip_definition.initial_state;
                  const posturePatterns = scenarioData.scenario.tmip_definition.posture_patterns;
                  const initialTMI = getInitialTMIStateFromTMIP(initialState, posturePatterns);
                  setTmiState(initialTMI);
                } else if (scenarioData?.partner?.initial_status) {
                  // Fallback: 使用老的 initial_status
                  console.log('📋 [ManaSim] Fallback: 使用 initial_status 初始化 TMI 状态');
                  const initialTMI = getInitialTMIState(scenarioData.partner.initial_status);
                  setTmiState(initialTMI);
                }
              }
            }
          } catch (err) {
            console.error('获取场景信息失败:', err);
          }
        }
      }
      // 🔥 加载历史点评
      try {
        const commentsResponse = await manasimApi.comments.getByConversationId(conversationId);
        if (commentsResponse.data?.data) {
          const commentsMap: Record<string, ManasimMessageComment> = {};
          commentsResponse.data.data.forEach(c => {
            commentsMap[c.message_id] = c;
          });
          setMessageComments(commentsMap);
          console.log('📋 [ManaSim] 加载历史点评:', Object.keys(commentsMap).length, '条');
        }
      } catch (err) {
        console.error('加载历史点评失败:', err);
        // 点评加载失败不影响主流程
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
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [conversationId]);

  // 🔥 注意：TMI 状态的初始化和恢复都在 loadConversation 中处理
  // 这个 effect 只用于手动切换 tmiMode 时重新加载
  // 删除了对 conversation 的依赖，避免与 loadConversation 产生竞争条件
  useEffect(() => {
    const loadInitialTMI = async () => {
      // 只在手动切换 tmiMode 且确实没有状态时才加载初始状态
      // conversation 变化时的状态恢复由 loadConversation 处理
      if ((tmiMode === 'v2' || tmiMode === 'v3') && !tmiState && conversation && !loading) {
        console.log('📋 [ManaSim] tmiMode 切换，加载初始 TMI 状态');
        try {
          const scenarioResponse = await manasimApi.scenarios.getById(conversation.scenario_id);
          const scenarioData = scenarioResponse.data?.data;
          
          // 保存场景 TMIP 定义
          if (scenarioData?.scenario?.tmip_definition) {
            setScenarioTMIP(scenarioData.scenario.tmip_definition);
          }
          
          // 优先从 TMIP 初始化
          if (scenarioData?.scenario?.tmip_definition?.initial_state) {
            const posturePatterns = scenarioData.scenario.tmip_definition.posture_patterns;
            const initialTMI = getInitialTMIStateFromTMIP(scenarioData.scenario.tmip_definition.initial_state, posturePatterns);
            setTmiState(initialTMI);
          } else if (scenarioData?.partner?.initial_status) {
            const initialTMI = getInitialTMIState(scenarioData.partner.initial_status);
            setTmiState(initialTMI);
          }
        } catch (err) {
          console.error('获取初始 TMI 状态失败:', err);
        }
      }
    };
    loadInitialTMI();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tmiMode]);  // 🔥 移除 conversation 依赖，避免竞争条件

  useEffect(() => {
    scrollToBottom();
  }, [messages]);

  // 发送消息
  const handleSendMessage = async () => {
    const content = inputValue.trim();
    if (!content) return;

    // 🔥 检查是否是编辑模式
    const isEditing = !!editingMessageId;
    
    // 如果是编辑模式，需要移除被编辑消息及之后的消息
    if (isEditing) {
      const editIndex = messages.findIndex(m => m.id === editingMessageId);
      if (editIndex !== -1) {
        setMessages(prev => prev.slice(0, editIndex));
      }
      setEditingMessageId(null);
    }

    // 添加用户消息到列表（用临时ID，后续会被真实ID替换）
    const tempUserMsgId = `temp-${Date.now()}`;
    const userMessage: DisplayMessage = {
      id: tempUserMsgId,
      conversation_id: conversationId,
      role: 'user',
      content,
      timestamp: new Date().toISOString()
    };

    // 添加一个"等待中"的占位 AI 消息
    const waitingMessage: DisplayMessage = {
      id: 'waiting',
      conversation_id: conversationId,
      role: 'assistant',
      content: '',  // 空内容表示等待中
      timestamp: new Date().toISOString()
    };

    setMessages(prev => [...prev, userMessage, waitingMessage]);
    setInputValue('');
    setSending(true);

    // 开始计时
    const startTime = Date.now();
    startTimer();

    try {
      // 🔥 编辑模式：先调用 prepareEdit 删除旧消息，然后继续正常流式发送
      if (isEditing) {
        try {
          await manasimApi.conversations.prepareEdit(conversationId);
          console.log('✅ [编辑模式] 已删除旧消息，继续流式发送');
        } catch (error: any) {
          stopTimer();
          setMessages(prev => prev.filter(m => m.id !== 'waiting'));
          console.error('准备编辑失败:', error);
          message.error(error.response?.data?.error || '准备编辑失败');
          setSending(false);
          return;
        }
        // prepareEdit 成功后，继续执行下面的正常流式发送逻辑
      }
      
      // 根据模式调用不同的 API
      if (tmiMode === 'v3') {
        // V3 模式：流式输出（使用 AsyncGenerator）
        let streamContent = '';
        let doneResult: any = null;
        let facilitatorMs = 0;
        
        // 清空音频队列
        if (ttsEnabled) {
          clearAudioQueue();
        }
        
        try {
          // 🔥 根据 TMI 模式选择正确的 history_info
          const historyInfoToSend = scenarioTmiMode === 'numeric' 
            ? numericHistoryInfo 
            : (tmiState?.history_info || []);
          
          // 根据 TTS 开关选择端点
          const stream = ttsEnabled 
            ? manasimApi.conversations.sendMessageV3StreamTTS(
                conversationId,
                { content, history_info: historyInfoToSend }
              )
            : manasimApi.conversations.sendMessageV3Stream(
                conversationId,
                { content, history_info: historyInfoToSend }
              );
          
          for await (const event of stream) {
            console.log('[V3 Stream] 收到事件:', event.type, event.content?.substring(0, 20));
            
            // 🔍 处理意图分类事件
            if (event.type === 'intent_classified') {
              const intentClassification = (event as any).intent_classification as IntentClassification;
              const intentReason = (event as any).intent_reason as string;
              console.log('[V3 Stream] 意图分类结果:', intentClassification, intentReason);
              
              setLastIntentResult({
                classification: intentClassification,
                reason: intentReason
              });
              
              // 如果是 ending，标记对话结束
              if (intentClassification === 'ending') {
                setIsConversationEnded(true);
                message.warning({
                  content: `对话已结束：${intentReason}`,
                  duration: 5
                });
                // 移除等待消息
                setMessages(prev => prev.filter(m => m.id !== 'waiting'));
                stopTimer();
                setSending(false);
                return;  // 终止处理
              }
              
              // 如果是 abnormal，显示警告但继续
              if (intentClassification === 'abnormal') {
                message.warning({
                  content: `⚠️ 非正常发言：${intentReason}`,
                  duration: 4
                });
              }
              
              continue;  // 继续处理下一个事件
            }
            
            if (event.type === 'facilitator_done') {
              // 记录 Facilitator 耗时
              facilitatorMs = event.facilitator_output?.timing?.total_ms || 0;
              console.log('[V3 Stream] Facilitator 完成, 耗时:', facilitatorMs, 'ms, new_info:', event.new_info);
              
              // 根据场景 TMI 模式更新对应的状态
              if (event.updated_tmi_state) {
                if (scenarioTmiMode === 'numeric') {
                  // 数值式 TMI：更新 numericTmiState
                  const numericState = event.updated_tmi_state as NumericTMIState;
                  console.log('[V3 Stream] 更新数值式 TMI 状态:', numericState);
                  setNumericTmiState({
                    trust: numericState.trust,
                    mindset: numericState.mindset,
                    interest: numericState.interest
                  });
                  // 🔥 提取本轮 TMI 变化的 reason（只有非空时才更新，否则保留之前的）
                  const tmiUpdate = event.facilitator_output?.tmi_behavior_driver?.tmi_update;
                  if (tmiUpdate) {
                    setNumericTmiReasons(prev => ({
                      trust: tmiUpdate.trust?.reason || prev?.trust || '',
                      mindset: tmiUpdate.mindset?.reason || prev?.mindset || '',
                      interest: tmiUpdate.interest?.reason || prev?.interest || ''
                    }));
                    console.log('[V3 Stream] 更新数值式 TMI reasons:', tmiUpdate);
                  }
                  // 🔥 数值式模式也要累积 history_info
                  if (event.new_info && event.new_info.length > 0) {
                    setNumericHistoryInfo(prev => {
                      const merged = [...prev, ...event.new_info];
                      console.log('[V3 Stream] 数值式模式合并 history_info:', { prev, newInfo: event.new_info, merged });
                      return merged;
                    });
                  }
                } else {
                  // 语义式 TMI：更新 tmiState + 合并新提取的信息
                  setTmiState(prev => {
                    const preserved = prev?.history_info || [];
                    const newInfo = event.new_info || [];
                    const merged = [...preserved, ...newInfo];
                    console.log('[V3 Stream] 合并 history_info:', { preserved, newInfo, merged });
                    return {
                      ...event.updated_tmi_state,
                      history_info: merged
                    };
                  });
                }
              }
              // 更新信息提取结果（用于显示本轮新提取的）
              if (event.new_info && event.new_info.length > 0) {
                setInfoExtractorResult({ new_info: event.new_info, reasoning: '' });
              }
              setInfoExtractorPending(false);
              // 🔥 Nudger 历史：追加本轮结果
              const nudgerOutput = event.facilitator_output?.nudger;
              if (nudgerOutput) {
                setNudgerHistory(prev => [...prev, {
                  round: prev.length + 1,
                  has_issue: nudgerOutput.has_issue,
                  reminder: nudgerOutput.reminder || '',
                  reasoning: nudgerOutput.reasoning || ''
                }]);
              }
            } else if (event.type === 'text') {
              // TTS 模式：'text' 是用于显示的文本 token
              streamContent += event.content || '';
              setMessages(prev => prev.map(m => 
                m.id === 'waiting' 
                  ? { ...m, content: streamContent }
                  : m
              ));
            } else if (event.type === 'chunk') {
              // 普通模式：'chunk' 是文本块；TTS 模式：'chunk' 是内部 TTS 分块，忽略
              // 只在非 TTS 模式下使用 chunk 更新显示
              if (!ttsEnabled) {
                streamContent += event.content || '';
                setMessages(prev => prev.map(m => 
                  m.id === 'waiting' 
                    ? { ...m, content: streamContent }
                    : m
                ));
              }
              // TTS 模式下 chunk 用于语音合成，不用于显示
            } else if (event.type === 'audio') {
              // TTS 音频数据，加入播放队列
              if (event.data) {
                queueAudio(event.data);
              }
            } else if (event.type === 'done' || event.type === 'manasim_done') {
              console.log('[V3 Stream] 完成, posture:', event.updated_tmi_state?.current_posture?.pattern);
              console.log('[V3 Stream] 最终 TMI 状态:', event.updated_tmi_state);
              doneResult = event;
              
              // 🔥 处理意图分类结果（在 AI 下属回复后判断）
              const intentClassification = (event as any).intent_classification as IntentClassification;
              const intentReason = (event as any).intent_reason as string;
              if (intentClassification) {
                console.log('[V3 Stream] 意图分类（AI下属回复后）:', intentClassification, intentReason);
                setLastIntentResult({ classification: intentClassification, reason: intentReason });
                
                if (intentClassification === 'ending') {
                  setIsConversationEnded(true);
                  message.info({
                    content: `对话已结束：${intentReason}`,
                    duration: 5
                  });
                }
              }
              
              // 🔥 重要：用 done 事件的最终完整 TMI 状态更新（包含 AI 判断的 trust/mindset/interest 变化）
              if (event.updated_tmi_state) {
                setTmiState(prev => {
                  // 保留累积的 history_info
                  const preservedHistory = prev?.history_info || [];
                  return {
                    ...event.updated_tmi_state,
                    history_info: preservedHistory.length > 0 ? preservedHistory : event.updated_tmi_state.history_info
                  };
                });
              }
              
              // 🔥 用真实 ID 替换临时 ID，并触发点评生成
              if (event.user_message_id) {
                const realMsgId = event.user_message_id;
                console.log('[点评] 替换临时ID为真实ID:', tempUserMsgId, '->', realMsgId);
                
                // 更新消息列表中的用户消息 ID
                setMessages(prev => prev.map(m => 
                  m.id === tempUserMsgId ? { ...m, id: realMsgId } : m
                ));
                
                // 触发点评生成
                console.log('[点评] 触发点评生成，消息ID:', realMsgId);
                setCommentGenerating(realMsgId);
                manasimApi.comments.generate(conversationId, realMsgId)
                  .then(res => {
                    if (res.data?.data) {
                      setMessageComments(prev => ({
                        ...prev,
                        [realMsgId]: res.data.data
                      }));
                      console.log('[点评] 生成成功:', res.data.data.comment.substring(0, 50));
                    }
                  })
                  .catch(err => {
                    console.error('[点评] 生成失败:', err);
                  })
                  .finally(() => {
                    setCommentGenerating(null);
                  });
              }
            } else if (event.type === 'error') {
              throw new Error(event.message || '流式处理失败');
            }
          }
          
          // 处理完成
          const totalMs = Date.now() - startTime;
          stopTimer();

          // facilitatorMs 已在 facilitator_done 事件中记录
          const managerMs = Math.max(0, totalMs - facilitatorMs);

          const assistantMessage: DisplayMessage = {
            id: `msg-${Date.now()}`,
            conversation_id: conversationId,
            role: 'assistant',
            content: streamContent,
            timestamp: new Date().toISOString(),
            timing: { facilitatorMs, managerMs, totalMs }
          };
          setMessages(prev => prev.map(m => m.id === 'waiting' ? assistantMessage : m));
          
          // TMI 状态已在 facilitator_done 事件中更新
          setLastFacilitatorV2Output(null);
          
          setSending(false);
        } catch (err) {
          stopTimer();
          message.error(err instanceof Error ? err.message : '流式处理失败');
          setMessages(prev => prev.filter(m => m.id !== 'waiting'));
          setSending(false);
        }
        return; // 流式处理完成后直接返回
      } else if (tmiMode === 'v2') {
        // V2 模式：使用 TMI 状态模型
        const response = await manasimApi.conversations.sendMessageV2(conversationId, { content });
        const result = response.data?.data;

        const totalMs = Date.now() - startTime;
        stopTimer();

        if (result) {
          const facilitatorMs = result.facilitator_output?.timing?.total_ms || 0;
          const managerMs = Math.max(0, totalMs - facilitatorMs);

          const assistantMessage: DisplayMessage = {
            id: `msg-${Date.now()}`,
            conversation_id: conversationId,
            role: 'assistant',
            content: result.final_content,
            timestamp: new Date().toISOString(),
            timing: { facilitatorMs, managerMs, totalMs }
          };
          setMessages(prev => prev.map(m => m.id === 'waiting' ? assistantMessage : m));
          
          // 更新 TMI 状态（保留累积的 history_info）
          setTmiState(prev => ({
            ...result.updated_tmi_state,
            history_info: prev?.history_info || []
          }));
          setLastFacilitatorV2Output(result.facilitator_output);
        }
      } else {
        // V1 模式：使用原有认知状态模型
        const response = await manasimApi.conversations.sendMessage(conversationId, { content });
        const result = response.data?.data;

        const totalMs = Date.now() - startTime;
        stopTimer();

        if (result) {
          const facilitatorMs = result.facilitator_output?.timing?.total_ms || 0;
          const managerMs = Math.max(0, totalMs - facilitatorMs);

          const assistantMessage: DisplayMessage = {
            id: `msg-${Date.now()}`,
            conversation_id: conversationId,
            role: 'assistant',
            content: result.final_content,
            cognitive_state: result.updated_cognitive_state,
            facilitator_output: result.facilitator_output,
            timestamp: new Date().toISOString(),
            timing: { facilitatorMs, managerMs, totalMs }
          };
          setMessages(prev => prev.map(m => m.id === 'waiting' ? assistantMessage : m));
          
          if (conversation) {
            setConversation({
              ...conversation,
              cognitive_state: result.updated_cognitive_state
            });
          }
          setLastFacilitatorOutput(result.facilitator_output);
        }
      }
    } catch (error: any) {
      console.error('发送消息失败:', error);
      message.error(error.response?.data?.message || '发送消息失败');
      // 停止计时
      stopTimer();
      // 移除临时用户消息和等待消息
      setMessages(prev => prev.filter(m => m.id !== userMessage.id && m.id !== 'waiting'));
    } finally {
      setSending(false);
    }
  };

  // 编辑用户消息（填充到输入框，准备重发）
  const handleEditMessage = (msg: DisplayMessage) => {
    // 记录正在编辑的消息 ID
    setEditingMessageId(msg.id);
    // 填充消息内容到输入框
    setInputValue(msg.content);
    // 聚焦输入框
    message.info('已填充到输入框，修改后点击发送');
  };

  // 取消编辑
  const handleCancelEdit = () => {
    setEditingMessageId(null);
    setInputValue('');
  };

  // 重新生成回复
  const handleRegenerate = async () => {
    // 找到最后一条 AI 消息
    const lastAiIndex = [...messages].reverse().findIndex(m => m.role === 'assistant');
    if (lastAiIndex === -1) {
      message.warning('没有可以重新生成的回复');
      return;
    }

    const lastMessage = messages[messages.length - 1 - lastAiIndex];
    setRegenerating(true);

    // 先显示处理中状态
    const processingMessage: DisplayMessage = {
      id: 'processing',
      conversation_id: conversationId,
      role: 'assistant',
      content: '正在重新生成...',
      timestamp: new Date().toISOString()
    };
    setMessages(prev => [...prev.slice(0, -1), processingMessage]);

    // 开始计时
    const startTime = Date.now();
    startTimer();

    try {
      // 使用 V3 接口重新生成（与正常对话使用相同的 manager_v3 提示词）
      const response = await manasimApi.conversations.regenerateV3(conversationId);
      const result = response.data?.data;

      // 计算实际耗时（用 Date.now 而不是 React 状态）
      const totalMs = Date.now() - startTime;

      // 停止计时
      stopTimer();

      if (result) {
        // 计算耗时信息
        const facilitatorMs = result.facilitator_output?.timing?.total_ms || 0;
        const managerMs = Math.max(0, totalMs - facilitatorMs);

        // 更新为新的 AI 回复
        const newAssistantMessage: DisplayMessage = {
          id: `msg-${Date.now()}`,
          conversation_id: conversationId,
          role: 'assistant',
          content: result.final_content,
          cognitive_state: result.updated_tmi_state as any,  // V3 返回的是 updated_tmi_state
          // V3 的 facilitator_output 类型不同，这里不设置
          timestamp: new Date().toISOString(),
          timing: {
            facilitatorMs,
            managerMs,
            totalMs
          }
        };
        setMessages(prev => [...prev.slice(0, -1), newAssistantMessage]);

        // 更新认知状态（V3 返回的是 updated_tmi_state）
        if (conversation) {
          setConversation({
            ...conversation,
            cognitive_state: result.updated_tmi_state as any
          });
        }

        // 更新 TMI 状态显示
        if (result.updated_tmi_state) {
          setTmiState(result.updated_tmi_state as any);
        }

        // V3 的 facilitator_output 类型与 V1 不同，清空旧的输出
        setLastFacilitatorOutput(null);
        message.success('重新生成成功');
      }
    } catch (error: any) {
      console.error('重新生成失败:', error);
      message.error(error.response?.data?.message || '重新生成失败');
      // 停止计时
      stopTimer();
      // 恢复原来的消息
      setMessages(prev => prev.filter(m => m.id !== 'processing').concat(lastMessage));
    } finally {
      setRegenerating(false);
    }
  };

  // ============================================================================
  // Simulator 模式相关函数
  // ============================================================================

  // 开启 Simulator 模式
  const handleStartSimulator = async () => {
    if (!selectedSimulator) {
      // 没有选择 Simulator，打开设置弹窗
      setSimulatorModalVisible(true);
      return;
    }

    try {
      const res = await simulatorApi.start(conversationId, selectedSimulator.id);
      if (res.data.success) {
        setSimulatorMode(true);
        message.success(`已开启 Simulator 模式: ${res.data.data.simulatorName}`);
        // 自动开始对话
        runSimulatorLoop();
      }
    } catch (error: any) {
      message.error(error.message || '开启 Simulator 模式失败');
    }
  };

  // 停止 Simulator 模式
  const handleStopSimulator = async () => {
    simulatorStopRef.current = true;
    setSimulatorRunning(false);
    setSimulatorContent('');
    
    try {
      await simulatorApi.stop(conversationId);
      setSimulatorMode(false);
      message.info('已停止 Simulator 模式');
    } catch (error) {
      console.error('停止 Simulator 模式失败:', error);
    }
  };

  // 选择 Simulator
  const handleSelectSimulator = (simulator: ManasimSimulator) => {
    setSelectedSimulator(simulator);
    setSimulatorModalVisible(false);
    message.success(`已选择 Simulator: ${simulator.name}`);
    
    // 如果已开启模式但还没运行，自动开始
    if (simulatorMode && !simulatorRunning) {
      handleStartSimulator();
    }
  };

  // Simulator 对话循环
  const runSimulatorLoop = async () => {
    if (simulatorRunning || !selectedSimulator) return;
    
    simulatorStopRef.current = false;
    setSimulatorRunning(true);

    try {
      while (!simulatorStopRef.current) {
        await runOneSimulatorTurn();
        
        // 检查是否停止
        if (simulatorStopRef.current) break;
        
        // 短暂延迟，让 UI 有时间更新
        await new Promise(resolve => setTimeout(resolve, 500));
      }
    } finally {
      setSimulatorRunning(false);
    }
  };

  // 执行一轮 Simulator 对话
  const runOneSimulatorTurn = async (): Promise<void> => {
    if (!selectedSimulator) return;

    // 开始计时
    startTimer();

    return new Promise((resolve, reject) => {
      const url = simulatorApi.getTurnStreamUrl(conversationId);
      
      // 使用 fetch 进行 POST 请求（SSE）
      fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          simulator_id: selectedSimulator.id,
          history_info: scenarioTmiMode === 'numeric' ? numericHistoryInfo : (tmiState?.history_info || [])
        })
      })
        .then(response => {
          const reader = response.body?.getReader();
          if (!reader) {
            stopTimer();
            reject(new Error('无法读取响应流'));
            return;
          }

          const decoder = new TextDecoder();
          let simulatorText = '';
          let assistantText = '';

          const processStream = async () => {
            try {
              while (true) {
                const { done, value } = await reader.read();
                if (done) break;

                const chunk = decoder.decode(value, { stream: true });
                const lines = chunk.split('\n');

                for (const line of lines) {
                  if (line.startsWith('data: ')) {
                    const data = line.slice(6);
                    if (data === '[DONE]') {
                      // 流结束，停止计时
                      stopTimer();
                      // 滚动到底部
                      setTimeout(scrollToBottom, 100);
                      resolve();
                      return;
                    }

                    try {
                      const event = JSON.parse(data);
                      
                      switch (event.type) {
                        case 'simulator_start':
                          simulatorText = '';
                          setSimulatorContent('');
                          break;
                          
                        case 'simulator_chunk':
                          simulatorText += event.content || '';
                          setSimulatorContent(simulatorText);
                          // 滚动到底部
                          scrollToBottom();
                          break;
                          
                        case 'simulator_done':
                          // Simulator 回复完成，添加消息
                          // 🔥 使用事件中解析后的 content（不含策略），并保存策略到 metadata
                          const simMsg: DisplayMessage = {
                            id: `sim-${Date.now()}`,
                            conversation_id: conversationId,
                            role: 'simulator' as any,
                            content: event.content || simulatorText,  // 优先使用解析后的纯回复
                            timestamp: new Date().toISOString(),
                            // 🔥 保存策略信息到 metadata
                            metadata: event.hasStrategy ? {
                              strategy: event.strategy,
                              hasStrategy: true
                            } : undefined
                          };
                          setMessages(prev => [...prev, simMsg]);
                          setSimulatorContent('');
                          console.log('📝 [Simulator] 消息已添加，策略:', event.strategy || '无');
                          break;
                          
                        case 'assistant_start':
                          assistantText = '';
                          // 添加等待中的 AI 消息
                          const waitingMsg: DisplayMessage = {
                            id: 'waiting',
                            conversation_id: conversationId,
                            role: 'assistant',
                            content: '',
                            timestamp: new Date().toISOString()
                          };
                          setMessages(prev => [...prev, waitingMsg]);
                          break;
                          
                        case 'chunk':
                          assistantText += event.content || '';
                          // 更新等待中的消息内容
                          setMessages(prev => prev.map(m => 
                            m.id === 'waiting' ? { ...m, content: assistantText } : m
                          ));
                          break;
                          
                        case 'facilitator_done':
                          // 更新 TMI 状态
                          if (event.updated_tmi_state) {
                            if (scenarioTmiMode === 'numeric') {
                              // 数值式 TMI：更新 numericTmiState
                              const numericState = event.updated_tmi_state as NumericTMIState;
                              setNumericTmiState({
                                trust: numericState.trust,
                                mindset: numericState.mindset,
                                interest: numericState.interest
                              });
                              // 🔥 关键：从 facilitator_output.tmi_behavior_driver.tmi_update 提取 reasons
                              const tmiUpdate = event.facilitator_output?.tmi_behavior_driver?.tmi_update;
                              if (tmiUpdate) {
                                setNumericTmiReasons(prev => ({
                                  trust: tmiUpdate.trust?.reason || prev?.trust || '',
                                  mindset: tmiUpdate.mindset?.reason || prev?.mindset || '',
                                  interest: tmiUpdate.interest?.reason || prev?.interest || ''
                                }));
                                console.log('[Simulator] 更新数值式 TMI reasons:', tmiUpdate);
                              }
                              // 更新累积信息
                              if (event.new_info && event.new_info.length > 0) {
                                setNumericHistoryInfo(prev => [...prev, ...event.new_info]);
                              }
                            } else {
                              // 语义式 TMI：更新 tmiState + 合并新提取的信息
                              setTmiState(prev => {
                                const preserved = prev?.history_info || [];
                                const newInfo = event.new_info || [];
                                const merged = [...preserved, ...newInfo];
                                return {
                                  ...event.updated_tmi_state,
                                  history_info: merged
                                };
                              });
                            }
                          }
                          // 🔥 Nudger 历史：追加本轮结果（Simulator 模式）
                          {
                            const nudgerOutput = event.facilitator_output?.nudger;
                            if (nudgerOutput) {
                              setNudgerHistory(prev => [...prev, {
                                round: prev.length + 1,
                                has_issue: nudgerOutput.has_issue,
                                reminder: nudgerOutput.reminder || '',
                                reasoning: nudgerOutput.reasoning || ''
                              }]);
                            }
                          }
                          break;
                          
                        case 'done':
                          // AI 回复完成，更新消息 ID 和 cognitive_state
                          setMessages(prev => prev.map(m => 
                            m.id === 'waiting' 
                              ? { ...m, id: `msg-${Date.now()}`, cognitive_state: event.updated_tmi_state }
                              : m
                          ));
                          // 更新最终 TMI 状态
                          if (event.updated_tmi_state) {
                            if (scenarioTmiMode === 'numeric') {
                              setNumericTmiState(event.updated_tmi_state);
                              // 更新累积信息
                              if (event.updated_tmi_state.history_info) {
                                setNumericHistoryInfo(event.updated_tmi_state.history_info);
                              }
                            } else {
                              setTmiState(event.updated_tmi_state);
                            }
                          }
                          
                          // 🔥 处理意图分类（Simulator 模式）
                          const simIntentClassification = (event as any).intent_classification as IntentClassification;
                          const simIntentReason = (event as any).intent_reason as string;
                          if (simIntentClassification) {
                            console.log('[Simulator] 意图分类:', simIntentClassification, simIntentReason);
                            setLastIntentResult({ classification: simIntentClassification, reason: simIntentReason });
                            
                            if (simIntentClassification === 'ending') {
                              // 🔥 Simulator 模式下对话结束
                              setIsConversationEnded(true);
                              message.info({
                                content: `对话已结束：${simIntentReason}`,
                                duration: 5
                              });
                              // 停止 Simulator 自动对话
                              simulatorStopRef.current = true;
                            }
                          }
                          break;
                          
                        case 'error':
                          stopTimer();
                          message.error(event.message || '对话出错');
                          simulatorStopRef.current = true;
                          reject(new Error(event.message));
                          return;
                      }
                    } catch {
                      // 忽略解析错误
                    }
                  }
                }
              }
              stopTimer();
              resolve();
            } catch (error) {
              stopTimer();
              reject(error);
            }
          };

          processStream();
        })
        .catch(err => {
          stopTimer();
          reject(err);
        });
    });
  };

  // 打开评估弹窗（先检查是否有已保存的评估，或使用指定模式生成新评估）
  const handleOpenEvaluation = async (mode?: 'unified' | 'independent') => {
    const targetMode = mode ?? evaluationMode;
    if (mode) setEvaluationMode(mode);  // 如果指定了模式，更新状态
    
    setEvaluationVisible(true);
    setEvaluationLoading(true);
    setEvaluationError(null);
    
    // 如果指定了模式，直接生成新评估（不检查已保存的）
    if (mode) {
      try {
        const response = await manasimApi.evaluations.generate(conversationId, targetMode);
        if (response.data?.success && response.data.data) {
          setEvaluation(response.data.data);
          message.success(`评估完成（${targetMode === 'unified' ? '整体评估' : '独立评估'}）`);
        } else {
          const err = response.data?.error as any;
          setEvaluationError(typeof err === 'string' ? err : err?.message || '评估生成失败');
        }
      } catch (error: any) {
        console.error('评估生成失败:', error);
        const err = error.response?.data?.error as any;
        setEvaluationError(typeof err === 'string' ? err : err?.message || error.message || '评估生成失败');
      } finally {
        setEvaluationLoading(false);
      }
      return;
    }
    
    // 未指定模式时，先检查已保存的评估
    try {
      const existingResponse = await manasimApi.evaluations.get(conversationId);
      if (existingResponse.data?.success && existingResponse.data.data) {
        // 有已保存的评估，直接显示
        setEvaluation(existingResponse.data.data);
        setEvaluationLoading(false);
        return;
      }
    } catch {
      // 404 表示没有评估，继续生成新的
    }
    
    // 没有已保存的评估，使用当前模式生成新的
    try {
      const response = await manasimApi.evaluations.generate(conversationId, targetMode);
      if (response.data?.success && response.data.data) {
        setEvaluation(response.data.data);
      } else {
        const err = response.data?.error as any;
        setEvaluationError(typeof err === 'string' ? err : err?.message || '评估生成失败');
      }
    } catch (error: any) {
      console.error('评估生成失败:', error);
      const err = error.response?.data?.error as any;
      setEvaluationError(typeof err === 'string' ? err : err?.message || error.message || '评估生成失败');
    } finally {
      setEvaluationLoading(false);
    }
  };

  // 重新生成评估（使用指定模式或当前模式）
  const handleRegenerateEvaluation = async (mode?: 'unified' | 'independent') => {
    const targetMode = mode ?? evaluationMode;
    if (mode) setEvaluationMode(mode);  // 切换模式时更新状态
    setEvaluationLoading(true);
    setEvaluationError(null);
    
    try {
      const response = await manasimApi.evaluations.generate(conversationId, targetMode);
      if (response.data?.success && response.data.data) {
        setEvaluation(response.data.data);
        message.success(`评估已更新（${targetMode === 'unified' ? '整体评估' : '独立评估'}）`);
      } else {
        const err = response.data?.error as any;
        setEvaluationError(typeof err === 'string' ? err : err?.message || '评估生成失败');
      }
    } catch (error: any) {
      console.error('评估生成失败:', error);
      const err = error.response?.data?.error as any;
      setEvaluationError(typeof err === 'string' ? err : err?.message || error.message || '评估生成失败');
    } finally {
      setEvaluationLoading(false);
    }
  };

  // 关闭评估弹窗
  const handleCloseEvaluation = () => {
    setEvaluationVisible(false);
  };

  // 再练一遍
  const handleRetry = () => {
    setEvaluationVisible(false);
    // 可以在这里添加重新开始对话的逻辑
    message.info('继续加油！');
  };

  // 渲染消息
  const renderMessage = (msg: DisplayMessage, index: number) => {
    const isUser = msg.role === 'user';
    const isSimulator = (msg.role as string) === 'simulator';  // Simulator 生成的消息
    const isUserSide = isUser || isSimulator;  // 用户侧（包括 simulator）
    const isWaiting = msg.id === 'waiting' || msg.id === 'processing';  // 等待中
    const isLastAiMessage = !isUserSide && index === messages.length - 1 && !isWaiting;
    
    // 🔥 判断是否是最后一条用户消息（用于显示编辑按钮）
    const lastUserIndex = [...messages].reverse().findIndex(m => m.role === 'user' || m.role === 'simulator');
    const isLastUserMessage = isUserSide && !isWaiting && 
      (lastUserIndex !== -1 && index === messages.length - 1 - lastUserIndex);
    
    return (
      <div
        style={{
          display: 'flex',
          justifyContent: isUserSide ? 'flex-end' : 'flex-start',
          marginBottom: 16
        }}
      >
        <div
          style={{
            maxWidth: '70%',
            padding: '12px 16px',
            borderRadius: 12,
            backgroundColor: isSimulator ? '#9254de' : isUser ? '#722ed1' : isWaiting ? '#fff7e6' : '#f5f5f5',
            color: isUserSide ? 'white' : 'inherit',
            border: isWaiting ? '1px solid #ffd591' : 'none',
            minWidth: isWaiting ? 200 : undefined
          }}
        >
          <Space align="start">
            {!isUserSide && <RobotOutlined style={{ color: isWaiting ? '#faad14' : '#722ed1' }} />}
            <div>
              <Text strong style={{ color: isUserSide ? 'white' : isWaiting ? '#faad14' : '#722ed1' }}>
                {isSimulator ? (
                  <Space size={4}>
                    <span>你（领导）</span>
                    <Tag color="purple" style={{ margin: 0, fontSize: 10, lineHeight: '14px' }}>Simulator</Tag>
                  </Space>
                ) : isUser ? '你（领导）' : '下属'}
              </Text>
              
              {isWaiting && !msg.content ? (
                // 等待中且无内容：显示实时计时
                <div style={{ marginTop: 4 }}>
                  <Space>
                    <Spin size="small" />
                    <span>思考中...</span>
                    <Tag color="orange" icon={<ClockCircleOutlined />}>
                      ⏱ {(elapsedTime / 1000).toFixed(1)}s
                    </Tag>
                  </Space>
                </div>
              ) : isWaiting && msg.content ? (
                // 流式输出中：显示内容 + 闪烁光标
                <div style={{ marginTop: 4 }}>
                  <Paragraph style={{ margin: 0, whiteSpace: 'pre-wrap' }}>
                    {renderMessageContent(msg.content, false)}
                    <span style={{
                      display: 'inline-block',
                      width: 2,
                      height: '1em',
                      backgroundColor: '#faad14',
                      marginLeft: 2,
                      animation: 'blink 1s infinite'
                    }} />
                  </Paragraph>
                  <Tag color="orange" icon={<ClockCircleOutlined />} style={{ marginTop: 8 }}>
                    ⏱ {(elapsedTime / 1000).toFixed(1)}s
                  </Tag>
                </div>
              ) : (
                // 正常消息
                <>
                  {/* 🔥 Simulator 策略展示（如果有） */}
                  {isSimulator && msg.metadata?.hasStrategy && msg.metadata?.strategy && (
                    <div style={{
                      marginBottom: 8,
                      padding: '6px 10px',
                      background: 'rgba(255,255,255,0.15)',
                      borderRadius: 6,
                      borderLeft: '3px solid rgba(255,255,255,0.5)',
                      fontSize: 13
                    }}>
                      <Space size={4}>
                        <BulbOutlined style={{ color: 'rgba(255,255,255,0.8)' }} />
                        <Text style={{ color: 'rgba(255,255,255,0.9)', fontStyle: 'italic' }}>
                          {msg.metadata.strategy}
                        </Text>
                      </Space>
                    </div>
                  )}
                  
                  <Paragraph style={{ margin: '4px 0 0', color: isUser ? 'white' : 'inherit', whiteSpace: 'pre-wrap' }}>
                    {renderMessageContent(msg.content, isUser)}
                  </Paragraph>
                  
                  {/* 编辑按钮（仅最后一条用户消息显示） */}
                  {isLastUserMessage && !sending && !regenerating && !simulatorMode && (
                    <div style={{ marginTop: 6 }}>
                      <Tooltip title="编辑并重发">
                        <Button
                          type="text"
                          size="small"
                          icon={<EditOutlined />}
                          onClick={() => handleEditMessage(msg)}
                          style={{
                            fontSize: '12px',
                            height: '22px',
                            padding: '0 8px',
                            color: 'rgba(255,255,255,0.8)'
                          }}
                        >
                          编辑
                        </Button>
                      </Tooltip>
                    </div>
                  )}
                  
                  {/* 🔥 AI 点评（仅学员消息显示） */}
                  {isUserSide && (
                    <ManasimMessageCommentComponent
                      comment={messageComments[msg.id] || null}
                      isGenerating={commentGenerating === msg.id}
                      isLastUserMessage={isLastUserMessage}
                      onRegenerate={isLastUserMessage ? () => {
                        setCommentGenerating(msg.id);
                        manasimApi.comments.regenerate(conversationId, msg.id)
                          .then(res => {
                            if (res.data?.data) {
                              setMessageComments(prev => ({
                                ...prev,
                                [msg.id]: res.data.data
                              }));
                              message.success('点评已重新生成');
                            }
                          })
                          .catch(err => {
                            console.error('[点评] 重新生成失败:', err);
                            message.error('点评重新生成失败');
                          })
                          .finally(() => {
                            setCommentGenerating(null);
                          });
                      } : undefined}
                    />
                  )}
                  
                  {/* 耗时信息和重说按钮（仅 AI 消息显示） */}
                  {!isUser && (
                    <div style={{ marginTop: 8, display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                      {msg.timing && (
                        <Tooltip title={
                          `Facilitator: ${msg.timing.facilitatorMs}ms (信息提取+行为驱动+信任追踪) | Manager: ${msg.timing.managerMs}ms`
                        }>
                          <Tag color="purple" icon={<ClockCircleOutlined />}>
                            ⏱ {(msg.timing.totalMs / 1000).toFixed(2)}s = F {(msg.timing.facilitatorMs / 1000).toFixed(2)}s + M {(msg.timing.managerMs / 1000).toFixed(2)}s
                          </Tag>
                        </Tooltip>
                      )}
                      
                      {/* 重说按钮：只在最后一条 AI 消息显示 */}
                      {isLastAiMessage && !sending && !regenerating && (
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
                              color: '#722ed1'
                            }}
                          >
                            重说
                          </Button>
                        </Tooltip>
                      )}
                    </div>
                  )}
                </>
              )}
            </div>
            {isUser && <UserOutlined />}
          </Space>
        </div>
      </div>
    );
  };

  // 渲染认知状态面板
  const renderCognitiveStatePanel = () => {
    const state = conversation?.cognitive_state;
    if (!state) return null;

    return (
      <Card 
        title={<Space><HeartOutlined /> 下属状态</Space>} 
        size="small"
        style={{ marginBottom: 16 }}
      >
        <Space direction="vertical" style={{ width: '100%' }}>
          {/* 信任度 */}
          <div>
            <Text strong>信任度: </Text>
            <Progress
              percent={state.trust.level * 20}
              steps={5}
              size="small"
              strokeColor={state.trust.level >= 4 ? '#52c41a' : state.trust.level >= 3 ? '#faad14' : '#f5222d'}
            />
            <Text type="secondary" style={{ fontSize: 12 }}>{state.trust.summary}</Text>
          </div>

          {/* 情绪状态 */}
          <div>
            <Text strong>情绪状态: </Text>
            <Tag color="purple">{state.emotional_state}</Tag>
          </div>

          {/* 触发的行为 */}
          {state.triggered_behavior && (
            <div>
              <Text strong>触发的行为: </Text>
              <Tag color={state.triggered_behavior.kb_id.startsWith('PKB') ? 'green' : 'red'}>
                {state.triggered_behavior.kb_name}
                {state.triggered_behavior.level && ` - ${state.triggered_behavior.level}`}
              </Tag>
              <br />
              <Text type="secondary" style={{ fontSize: 12 }}>
                {state.triggered_behavior.reaction}
              </Text>
            </div>
          )}

          {/* 累积信息 */}
          {state.history_info.length > 0 && (
            <div>
              <Text strong>对话中记录的信息 ({state.history_info.length}):</Text>
              <ul style={{ margin: '4px 0', paddingLeft: 20, maxHeight: 150, overflowY: 'auto' }}>
                {state.history_info.map((info, i) => (
                  <li key={i}><Text type="secondary" style={{ fontSize: 12 }}>{info}</Text></li>
                ))}
              </ul>
            </div>
          )}
        </Space>
      </Card>
    );
  };

  // 渲染 Facilitator 调试面板
  const renderFacilitatorPanel = () => {
    if (!lastFacilitatorOutput) return null;

    return (
      <Collapse ghost>
        <Panel
          header={
            <Space>
              <ThunderboltOutlined />
              <span>Facilitator 调试信息</span>
              <Tag color="blue">{lastFacilitatorOutput.timing.total_ms}ms</Tag>
            </Space>
          }
          key="1"
        >
          <Descriptions column={1} size="small" bordered>
            {/* 信息提取器 */}
            <Descriptions.Item label={<><FileTextOutlined /> 信息提取器</>}>
              <Tag color="cyan">{lastFacilitatorOutput.timing.info_extractor_ms}ms</Tag>
              {lastFacilitatorOutput.info_extractor.new_info.length > 0 ? (
                <ul style={{ margin: '4px 0', paddingLeft: 16 }}>
                  {lastFacilitatorOutput.info_extractor.new_info.map((info, i) => (
                    <li key={i}><Text type="secondary">{info}</Text></li>
                  ))}
                </ul>
              ) : (
                <Text type="secondary">无新信息</Text>
              )}
            </Descriptions.Item>

            {/* 行为驱动器 */}
            <Descriptions.Item label={<><BulbOutlined /> 行为驱动器</>}>
              <Tag color="cyan">{lastFacilitatorOutput.timing.behavior_driver_ms}ms</Tag>
              {lastFacilitatorOutput.behavior_driver.triggered ? (
                <div>
                  <Tag color={lastFacilitatorOutput.behavior_driver.kb_id?.startsWith('PKB') ? 'green' : 'red'}>
                    {lastFacilitatorOutput.behavior_driver.kb_name}
                    {lastFacilitatorOutput.behavior_driver.level && ` - ${lastFacilitatorOutput.behavior_driver.level}`}
                  </Tag>
                  <br />
                  <Text type="secondary">{lastFacilitatorOutput.behavior_driver.reasoning}</Text>
                </div>
              ) : (
                <Text type="secondary">未触发特定行为</Text>
              )}
            </Descriptions.Item>

            {/* 信任度追踪器 */}
            <Descriptions.Item label={<><HeartOutlined /> 信任度追踪器</>}>
              <Tag color="cyan">{lastFacilitatorOutput.timing.trust_tracker_ms}ms</Tag>
              <div>
                <Text>信任度: {lastFacilitatorOutput.trust_tracker.trust_level}</Text>
                <br />
                <Text type="secondary">{lastFacilitatorOutput.trust_tracker.trust_summary}</Text>
              </div>
            </Descriptions.Item>
          </Descriptions>
        </Panel>
      </Collapse>
    );
  };

  // 渲染 Facilitator V2 调试面板
  const renderFacilitatorV2Panel = () => {
    if (!lastFacilitatorV2Output) return null;

    const { tmi_updater, behavior_driver_v2, info_extractor, timing } = lastFacilitatorV2Output;

    return (
      <Collapse ghost style={{ marginTop: 16 }}>
        <Panel
          header={
            <Space>
              <ThunderboltOutlined />
              <span>Facilitator V2 调试</span>
              <Tag color="purple">{timing.total_ms}ms</Tag>
            </Space>
          }
          key="1"
        >
          <Descriptions column={1} size="small" bordered>
            {/* 信息提取器 */}
            <Descriptions.Item label={<><FileTextOutlined /> 信息提取器</>}>
              <Tag color="cyan">{timing.info_extractor_ms}ms</Tag>
              {info_extractor.new_info.length > 0 ? (
                <ul style={{ margin: '4px 0', paddingLeft: 16 }}>
                  {info_extractor.new_info.map((info, i) => (
                    <li key={i}><Text type="secondary">{info}</Text></li>
                  ))}
                </ul>
              ) : (
                <Text type="secondary">无新信息</Text>
              )}
            </Descriptions.Item>

            {/* TMI 更新器 */}
            <Descriptions.Item label={<><HeartOutlined /> TMI 更新器</>}>
              <Tag color="cyan">{timing.tmi_updater_ms}ms</Tag>
              <div style={{ marginTop: 4 }}>
                {tmi_updater.tmi_update.trust.changed && (
                  <Tag color="blue">Trust → {tmi_updater.tmi_update.trust.level}</Tag>
                )}
                {tmi_updater.tmi_update.mindset.changed && (
                  <Tag color="purple">Mindset → {tmi_updater.tmi_update.mindset.level}</Tag>
                )}
                {tmi_updater.tmi_update.interest.changed && (
                  <Tag color="green">Interest → {tmi_updater.tmi_update.interest.level}</Tag>
                )}
                {!tmi_updater.tmi_update.trust.changed && 
                 !tmi_updater.tmi_update.mindset.changed && 
                 !tmi_updater.tmi_update.interest.changed && (
                  <Text type="secondary">无变化</Text>
                )}
              </div>
              <Text type="secondary" style={{ fontSize: 12, display: 'block', marginTop: 4 }}>
                {tmi_updater.reasoning}
              </Text>
            </Descriptions.Item>

            {/* 行为驱动器 V2 */}
            <Descriptions.Item label={<><BulbOutlined /> 姿态模式</>}>
              <Tag color="cyan">{timing.behavior_driver_v2_ms}ms</Tag>
              <div style={{ marginTop: 4 }}>
                <Tag color="orange">{behavior_driver_v2.posture.pattern}</Tag>
              </div>
              <Text type="secondary" style={{ fontSize: 12, display: 'block', marginTop: 4 }}>
                {behavior_driver_v2.posture.behavior_guide}
              </Text>
            </Descriptions.Item>
          </Descriptions>
        </Panel>
      </Collapse>
    );
  };

  // 渲染 V3 信息提取器面板
  const renderV3InfoExtractorPanel = () => {
    // 🔥 根据 TMI 模式选择正确的 history_info 来源
    const allInfo = scenarioTmiMode === 'numeric' 
      ? numericHistoryInfo 
      : (tmiState?.history_info || []);
    // 本轮新提取的信息
    const newInfo = infoExtractorResult?.new_info || [];

    return (
      <Collapse ghost style={{ marginTop: 16 }} defaultActiveKey={['1']}>
        <Panel
          header={
            <Space>
              <FileTextOutlined />
              <span>累积信息</span>
              <Tag color="blue">{allInfo.length + newInfo.length} 条</Tag>
              {infoExtractorPending && <Tag color="processing">提取中...</Tag>}
            </Space>
          }
          key="1"
        >
          {/* 可滚动的信息列表 */}
          <div style={{ 
            maxHeight: 200, 
            overflowY: 'auto',
            border: '1px solid #f0f0f0',
            borderRadius: 4,
            padding: 8,
            backgroundColor: '#fafafa'
          }}>
            {/* 本轮新提取的信息（高亮） */}
            {newInfo.length > 0 && (
              <div style={{ marginBottom: 8 }}>
                <Text strong style={{ fontSize: 12, color: '#52c41a' }}>📍 本轮新提取：</Text>
                <ul style={{ margin: '4px 0 0 0', paddingLeft: 20 }}>
                  {newInfo.map((info, i) => (
                    <li key={`new-${i}`}>
                      <Text style={{ fontSize: 12, color: '#52c41a' }}>{info}</Text>
                    </li>
                  ))}
                </ul>
              </div>
            )}
            {/* 历史累积信息 */}
            {allInfo.length > 0 ? (
              <ul style={{ margin: 0, paddingLeft: 20 }}>
                {allInfo.map((info, i) => (
                  <li key={`hist-${i}`}>
                    <Text type="secondary" style={{ fontSize: 12 }}>{info}</Text>
                  </li>
                ))}
              </ul>
            ) : !newInfo.length && (
              <Text type="secondary" style={{ fontSize: 12 }}>暂无累积信息</Text>
            )}
          </div>
          {/* 提取状态 */}
          {infoExtractorPending && (
            <div style={{ textAlign: 'center', padding: 8 }}>
              <Spin size="small" />
              <Text type="secondary" style={{ marginLeft: 8, fontSize: 12 }}>正在后台提取...</Text>
            </div>
          )}
        </Panel>
      </Collapse>
    );
  };

  // 渲染 Nudger 监控面板（每轮检测结果）
  const renderNudgerPanel = () => {
    // 仅在数值式 TMI 模式下显示
    if (scenarioTmiMode !== 'numeric') return null;

    const issueCount = nudgerHistory.filter(n => n.has_issue).length;

    return (
      <Collapse ghost style={{ marginTop: 8 }} defaultActiveKey={nudgerHistory.length > 0 ? ['nudger-history'] : []}>
        <Panel
          header={
            <Space>
              <BulbOutlined />
              <span>Nudger 监控</span>
              {nudgerHistory.length > 0 && <Tag color="blue">{nudgerHistory.length} 轮</Tag>}
              {issueCount > 0 && <Tag color="orange">{issueCount} 次提醒</Tag>}
            </Space>
          }
          key="nudger-history"
        >
          {nudgerHistory.length === 0 ? (
            <Text type="secondary" style={{ fontSize: 12 }}>发送消息后将显示 Nudger 检测结果</Text>
          ) : (
            <div style={{ maxHeight: 300, overflowY: 'auto' }}>
              {nudgerHistory.map((item, index) => (
                <Card
                  key={index}
                  size="small"
                  style={{
                    marginBottom: 8,
                    borderLeft: item.has_issue ? '3px solid #fa8c16' : '3px solid #52c41a'
                  }}
                  bodyStyle={{ padding: '8px 12px' }}
                >
                  <div style={{ marginBottom: 4 }}>
                    <Tag color="blue">第 {item.round} 轮</Tag>
                    {item.has_issue ? (
                      <Tag color="orange">检测到问题</Tag>
                    ) : (
                      <Tag color="green">正常</Tag>
                    )}
                  </div>
                  {item.has_issue && item.reminder && (
                    <div style={{
                      marginTop: 4,
                      padding: '4px 8px',
                      backgroundColor: '#fff7e6',
                      borderRadius: 4,
                      fontSize: 12
                    }}>
                      <Text style={{ color: '#d46b08' }}>{item.reminder}</Text>
                    </div>
                  )}
                  {item.reasoning && (
                    <Tooltip title={item.reasoning}>
                      <Text type="secondary" style={{ fontSize: 11, cursor: 'pointer' }}>
                        {item.reasoning.length > 60
                          ? item.reasoning.slice(0, 60) + '...'
                          : item.reasoning}
                      </Text>
                    </Tooltip>
                  )}
                </Card>
              ))}
            </div>
          )}
        </Panel>
      </Collapse>
    );
  };

  // 渲染 KB 命中历史面板
  const renderKBHistoryPanel = () => {
    // 提取所有有 facilitator_output 的消息对（用户发言 + AI 响应）
    const kbHistory: Array<{
      round: number;
      userMessage: string;
      triggered: boolean;
      kbId?: string;
      kbName?: string;
      level?: string;
      reaction?: string;
    }> = [];

    let round = 0;
    for (let i = 0; i < messages.length; i++) {
      const msg = messages[i];
      // 找到有 facilitator_output 的 assistant 消息
      if (msg?.role === 'assistant' && msg.facilitator_output) {
        round++;
        // 找到前一条用户消息
        let userMessage = '';
        for (let j = i - 1; j >= 0; j--) {
          if (messages[j]?.role === 'user') {
            userMessage = messages[j]!.content;
            break;
          }
        }

        const bd = msg.facilitator_output.behavior_driver;
        kbHistory.push({
          round,
          userMessage,
          triggered: bd.triggered,
          kbId: bd.kb_id,
          kbName: bd.kb_name,
          level: bd.level,
          reaction: bd.reaction
        });
      }
    }

    if (kbHistory.length === 0) return null;

    return (
      <Collapse ghost style={{ marginTop: 8 }}>
        <Panel
          header={
            <Space>
              <HistoryOutlined />
              <span>KB 命中历史</span>
              <Tag color="purple">{kbHistory.length} 轮</Tag>
            </Space>
          }
          key="kb-history"
        >
          <div style={{ maxHeight: 300, overflowY: 'auto' }}>
            {kbHistory.map((item, index) => (
              <Card 
                key={index} 
                size="small" 
                style={{ marginBottom: 8 }}
                bodyStyle={{ padding: '8px 12px' }}
              >
                <div style={{ marginBottom: 4 }}>
                  <Tag color="blue">第 {item.round} 轮</Tag>
                </div>
                <div style={{ marginBottom: 4 }}>
                  <Text type="secondary" style={{ fontSize: 12 }}>领导说：</Text>
                  <br />
                  <Text style={{ fontSize: 13 }}>
                    "{item.userMessage.length > 50 
                      ? item.userMessage.slice(0, 50) + '...' 
                      : item.userMessage}"
                  </Text>
                </div>
                {item.triggered ? (
                  <div>
                    <Tag color={item.kbId?.startsWith('PKB') ? 'green' : 'red'}>
                      {item.kbId} - {item.kbName}
                      {item.level && ` (${item.level})`}
                    </Tag>
                    {item.reaction && (
                      <div style={{ marginTop: 4 }}>
                        <Text type="secondary" style={{ fontSize: 11 }}>
                          → {item.reaction.length > 60 
                              ? item.reaction.slice(0, 60) + '...' 
                              : item.reaction}
                        </Text>
                      </div>
                    )}
                  </div>
                ) : (
                  <Tag color="default">未命中 KB</Tag>
                )}
              </Card>
            ))}
          </div>
        </Panel>
      </Collapse>
    );
  };

  if (loading) {
    return (
      <div style={{ textAlign: 'center', padding: 100 }}>
        <Spin size="large" />
      </div>
    );
  }

  return (
    <div style={{ height: 'calc(100vh - 200px)', display: 'flex', flexDirection: 'column' }}>
      {/* 头部 */}
      <Card size="small" style={{ marginBottom: 16 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <Space>
            <Button icon={<ArrowLeftOutlined />} onClick={onBack}>返回</Button>
            <Text strong>{conversationName}</Text>
            <Tag color="purple">ManaSim</Tag>
            {/* 场景信息悬浮气泡 */}
            <Popover
              open={showScenarioInfo}
              onOpenChange={setShowScenarioInfo}
              trigger="click"
              placement="bottomLeft"
              overlayStyle={{ maxWidth: 520 }}
              content={
                scenarioInfo ? (
                  <div style={{ maxWidth: 480 }}>
                    {/* 标题 */}
                    <div style={{ marginBottom: 12, borderBottom: '1px solid #f0f0f0', paddingBottom: 8 }}>
                      <Text strong style={{ fontSize: 15, color: '#389e0d' }}>
                        📋 {scenarioInfo.task_title}
                      </Text>
                    </div>
                    
                    {/* 背景描述 */}
                    <div style={{ marginBottom: 12 }}>
                      <Text type="secondary" style={{ fontSize: 12 }}>背景描述</Text>
                      <div 
                        style={{ 
                          margin: '4px 0 0', 
                          fontSize: 13, 
                          maxHeight: 120, 
                          overflow: 'auto',
                          lineHeight: 1.6
                        }}
                        className="markdown-content"
                      >
                        <ReactMarkdown>{scenarioInfo.background || ''}</ReactMarkdown>
                      </div>
                    </div>
                    
                    {/* 关键策略 */}
                    <div style={{ marginBottom: 12 }}>
                      <Text type="secondary" style={{ fontSize: 12 }}>关键策略</Text>
                      <div 
                        style={{ 
                          margin: '4px 0 0', 
                          fontSize: 13, 
                          maxHeight: 100, 
                          overflow: 'auto',
                          lineHeight: 1.6
                        }}
                        className="markdown-content"
                      >
                        <ReactMarkdown>{scenarioInfo.key_strategies || ''}</ReactMarkdown>
                      </div>
                    </div>
                    
                    {/* AI角色介绍 */}
                    <div>
                      <Text type="secondary" style={{ fontSize: 12 }}>AI 角色介绍</Text>
                      <div 
                        style={{ 
                          margin: '4px 0 0', 
                          fontSize: 13, 
                          maxHeight: 80, 
                          overflow: 'auto',
                          lineHeight: 1.6
                        }}
                        className="markdown-content"
                      >
                        <ReactMarkdown>{scenarioInfo.ai_partner_intro || ''}</ReactMarkdown>
                      </div>
                    </div>
                  </div>
                ) : (
                  <Spin size="small" />
                )
              }
            >
              <Button
                type={showScenarioInfo ? "primary" : "text"}
                size="small"
                icon={<InfoCircleOutlined />}
              />
            </Popover>
          </Space>
          <Space size="large">
            {/* Simulator 模式 */}
            <Space>
              <Tooltip title="AI vs AI 对话模拟">
                <Switch
                  checked={simulatorMode}
                  onChange={(checked) => {
                    if (checked) {
                      if (!selectedSimulator) {
                        setSimulatorModalVisible(true);
                      } else {
                        handleStartSimulator();
                      }
                    } else {
                      handleStopSimulator();
                    }
                  }}
                  checkedChildren={<PlayCircleOutlined />}
                  unCheckedChildren={<PauseCircleOutlined />}
                  disabled={sending || regenerating}
                />
              </Tooltip>
              <Text style={{ color: simulatorMode ? '#722ed1' : '#666' }}>
                Simulator
              </Text>
              <Tooltip title="Simulator 设置">
                <Button
                  type="text"
                  size="small"
                  icon={<SettingOutlined />}
                  onClick={() => setSimulatorModalVisible(true)}
                />
              </Tooltip>
              {selectedSimulator && (
                <Tag color="purple">{selectedSimulator.name}</Tag>
              )}
            </Space>
            
            <Tooltip title="V1=原版, V2=TMI状态模型, V3=优化版(2次AI调用)">
              <Space>
                <ExperimentOutlined />
                <Text>模式</Text>
                <Select
                  value={tmiMode}
                  onChange={(value: TMIMode) => setTmiMode(value)}
                  style={{ width: 90 }}
                  disabled={simulatorMode}
                  options={[
                    { value: 'v1', label: 'V1 原版' },
                    { value: 'v2', label: 'V2 TMI' },
                    { value: 'v3', label: 'V3 优化' }
                  ]}
                />
              </Space>
            </Tooltip>
            {/* TTS 开关 - 仅 V3 模式可用 */}
            <Tooltip title={tmiMode !== 'v3' ? 'TTS 仅在 V3 模式下可用' : '开启语音播放'}>
              <Space>
                <SoundOutlined style={{ color: ttsEnabled ? '#52c41a' : '#999' }} />
                <Text style={{ color: tmiMode !== 'v3' ? '#999' : undefined }}>语音</Text>
                <Switch
                  checked={ttsEnabled}
                  onChange={setTtsEnabled}
                  disabled={tmiMode !== 'v3' || simulatorMode}
                  size="small"
                />
              </Space>
            </Tooltip>
            {/* 学员能力评估按钮（支持模式选择） */}
            <Dropdown.Button
              icon={<BarChartOutlined />}
              disabled={messages.length < 6 || simulatorRunning}
              onClick={() => handleOpenEvaluation()}
              menu={{
                items: [
                  {
                    key: 'view',
                    label: '📋 查看已有评估',
                    onClick: () => handleOpenEvaluation()
                  },
                  { type: 'divider' },
                  {
                    key: 'independent',
                    label: '🌿 重新评估（独立/精细）',
                    onClick: () => handleOpenEvaluation('independent')
                  },
                  {
                    key: 'unified',
                    label: '🔗 重新评估（整体/快速）',
                    onClick: () => handleOpenEvaluation('unified')
                  }
                ]
              }}
            >
              能力评估
            </Dropdown.Button>
            {/* AI 下属行为评估按钮 */}
            <Tooltip title="评估 AI 下属在对话中的表现">
              <Button
                icon={<ExperimentOutlined />}
                onClick={() => setScenarioEvalVisible(true)}
                disabled={messages.length < 2 || simulatorRunning}
              >
                行为 Eval
              </Button>
            </Tooltip>
          </Space>
        </div>
      </Card>

      {/* 主体区域 */}
      <div style={{ flex: 1, display: 'flex', gap: 16, overflow: 'hidden' }}>
        {/* 左侧：聊天区域 */}
        <Card 
          style={{ flex: 2, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}
          bodyStyle={{ flex: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden', padding: 16 }}
        >
          {/* 消息列表 */}
          <div style={{ flex: 1, overflowY: 'auto', paddingRight: 8 }}>
            {messages.map((msg, index) => (
              <div key={msg.id}>{renderMessage(msg, index)}</div>
            ))}
            <div ref={messagesEndRef} />
          </div>

          {/* 输入区域 */}
          <div style={{ marginTop: 16 }}>
            {simulatorMode ? (
              // Simulator 模式：显示状态和停止按钮
              <div style={{ 
                padding: 16, 
                background: '#f9f0ff', 
                borderRadius: 8, 
                textAlign: 'center' 
              }}>
                {simulatorRunning ? (
                  <>
                    <Space direction="vertical" size={8}>
                      <Space>
                        <Spin size="small" />
                        <Text strong style={{ color: '#722ed1' }}>
                          Simulator 对话中...
                        </Text>
                      </Space>
                      {simulatorContent && (
                        <div style={{ 
                          background: '#fff', 
                          padding: 8, 
                          borderRadius: 4,
                          maxHeight: 60,
                          overflow: 'auto',
                          fontSize: 12,
                          textAlign: 'left'
                        }}>
                          <Text type="secondary">[Simulator 生成中] </Text>
                          <Text>{simulatorContent}</Text>
                        </div>
                      )}
                      <Button 
                        danger 
                        icon={<PauseCircleOutlined />}
                        onClick={handleStopSimulator}
                      >
                        停止对话
                      </Button>
                    </Space>
                  </>
                ) : (
                  <Space direction="vertical" size={8}>
                    <Text type="secondary">Simulator 模式已开启</Text>
                    <Button 
                      type="primary"
                      icon={<PlayCircleOutlined />}
                      onClick={runSimulatorLoop}
                      style={{ backgroundColor: '#722ed1', borderColor: '#722ed1' }}
                    >
                      开始对话
                    </Button>
                  </Space>
                )}
              </div>
            ) : isConversationEnded ? (
              // 🛑 对话结束状态：禁止继续输入
              <div style={{ 
                padding: 16, 
                background: '#fff1f0', 
                borderRadius: 8, 
                textAlign: 'center',
                border: '1px solid #ffccc7'
              }}>
                <Space direction="vertical" size={8}>
                  <Text strong style={{ color: '#cf1322', fontSize: 16 }}>
                    🛑 对话已结束
                  </Text>
                  {lastIntentResult && (
                    <Text type="secondary">
                      {lastIntentResult.reason}
                    </Text>
                  )}
                  <Button 
                    type="primary"
                    onClick={onBack}
                    style={{ marginTop: 8 }}
                  >
                    返回对话列表
                  </Button>
                </Space>
              </div>
            ) : (
              // 正常模式：显示输入框
              <>
                {/* 异常发言警告提示 */}
                {lastIntentResult?.classification === 'abnormal' && (
                  <div style={{ 
                    marginBottom: 8, 
                    padding: '8px 12px', 
                    background: '#fffbe6', 
                    borderRadius: 6,
                    border: '1px solid #ffe58f'
                  }}>
                    <Text type="warning" style={{ fontSize: 12 }}>
                      ⚠️ 上一条发言被判定为异常：{lastIntentResult.reason}
                    </Text>
                  </div>
                )}
                <Space.Compact style={{ width: '100%' }}>
                  <TextArea
                    value={inputValue}
                    onChange={(e) => setInputValue(e.target.value)}
                    placeholder="输入你的话..."
                    autoSize={{ minRows: 1, maxRows: 4 }}
                    onPressEnter={(e) => {
                      if (!e.shiftKey) {
                        e.preventDefault();
                        handleSendMessage();
                      }
                    }}
                    disabled={sending}
                    style={{ flex: 1 }}
                  />
                  <Button
                    type="primary"
                    icon={<SendOutlined />}
                    onClick={handleSendMessage}
                    loading={sending}
                    style={{ backgroundColor: '#722ed1', borderColor: '#722ed1' }}
                  >
                    发送
                  </Button>
                </Space.Compact>
                <Text type="secondary" style={{ fontSize: 12 }}>
                  按 Enter 发送，Shift + Enter 换行
                </Text>
              </>
            )}
          </div>
        </Card>

        {/* 右侧：状态面板 */}
        <div style={{ width: 320, overflowY: 'auto' }}>
          {/* 根据模式显示不同的状态面板 */}
          {tmiMode === 'v3' ? (
            <>
              {/* 根据场景 TMI 模式选择面板 */}
              {scenarioTmiMode === 'numeric' ? (
                numericTmiState ? (
                  <ManasimNumericTMIPanel tmiState={numericTmiState} reasons={numericTmiReasons} />
                ) : (
                  <Card size="small" title="♡ TMI 状态" style={{ marginBottom: 16 }}>
                    <Text type="secondary">发送消息后将显示 TMI 状态</Text>
                  </Card>
                )
              ) : (
                tmiState ? (
                  <ManasimTMIPanel tmiState={tmiState} tmipDefinition={scenarioTMIP} />
                ) : (
                  <Card size="small" title="♡ TMI 状态" style={{ marginBottom: 16 }}>
                    <Text type="secondary">发送消息后将显示 TMI 状态</Text>
                  </Card>
                )
              )}
              {renderV3InfoExtractorPanel()}
              {renderNudgerPanel()}
            </>
          ) : tmiMode === 'v2' ? (
            <>
              {tmiState ? (
                <ManasimTMIPanel tmiState={tmiState} tmipDefinition={scenarioTMIP} />
              ) : (
                <Card size="small" title="♡ TMI 状态" style={{ marginBottom: 16 }}>
                  <Text type="secondary">发送消息后将显示 TMI 状态</Text>
                </Card>
              )}
              {renderFacilitatorV2Panel()}
            </>
          ) : (
            <>
              {renderCognitiveStatePanel()}
              {renderFacilitatorPanel()}
              {renderKBHistoryPanel()}
            </>
          )}
        </div>
      </div>

      {/* 评估弹窗 */}
      <ManasimEvaluationModal
        visible={evaluationVisible}
        evaluation={evaluation}
        loading={evaluationLoading}
        error={evaluationError}
        onClose={handleCloseEvaluation}
        onRetry={handleRetry}
        onRegenerate={() => handleRegenerateEvaluation()}
      />

      {/* Scenario Eval 弹窗 */}
      {scenarioInfo && (
        <ManasimEvalModal
          visible={scenarioEvalVisible}
          conversationId={conversationId}
          scenarioId={scenarioInfo.id}
          onClose={() => setScenarioEvalVisible(false)}
        />
      )}

      {/* Simulator 设置弹窗 */}
      <ManasimSimulatorModal
        visible={simulatorModalVisible}
        selectedId={selectedSimulator?.id || null}
        onSelect={handleSelectSimulator}
        onCancel={() => setSimulatorModalVisible(false)}
      />
    </div>
  );
};

export default ManasimChatInterface;



