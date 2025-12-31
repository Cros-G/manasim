import React, { useState, useEffect } from 'react';
import { 
  Drawer, 
  Button, 
  Select, 
  Typography, 
  Spin, 
  Empty, 
  Card, 
  message, 
  Divider, 
  Space,
  Steps,
  Table,
  Tag,
  Collapse
} from 'antd';
import { 
  FileTextOutlined, 
  ReloadOutlined,
  RobotOutlined,
  CheckCircleOutlined,
  LoadingOutlined,
  HistoryOutlined,
  InfoCircleOutlined,
  WarningOutlined,
  FileSearchOutlined
} from '@ant-design/icons';
import { evaluationApi, API_BASE_URL } from '../services/api';

// 表格单元格滚动样式
const cellScrollStyle: React.CSSProperties = {
  maxHeight: '150px',
  overflowY: 'auto',
  padding: '8px 4px',
  lineHeight: '1.6',
  whiteSpace: 'pre-wrap',
  wordBreak: 'break-word',
  // 美化滚动条
  scrollbarWidth: 'thin' as const,
  scrollbarColor: '#bfbfbf #f0f0f0',
};

const { Option } = Select;
const { Text, Title } = Typography;
const { Panel } = Collapse;

// ==================== 新格式类型定义 ====================

// 信息传递评估结果
interface MessageValidation {
  message_id: string;
  is_complete: boolean;
  missing_points?: string[];
  evaluation: string;
}

interface InfoDeliveryEvaluation {
  section_name: string;
  section_score: number;
  messages: MessageValidation[];
  summary?: string;
}

// 异议处理评估结果
interface ObjectionValidation {
  objection_id: string;
  is_resolved: boolean;
  missing_points?: string[];
  evaluation: string;
}

interface ObjectionHandlingEvaluation {
  section_name: string;
  section_score: number;
  objections: ObjectionValidation[];
  summary?: string;
}

// 其他环节评估结果
interface GeneralSectionEvaluation {
  section_name: string;
  section_score: number;
  evaluation: string;
}

// 总体简要报告
interface OverallSummary {
  strengths: string[];
  improvements: string[];
  overall_evaluation: string;
}

// ==================== 旧格式类型定义（向后兼容）====================

// 关键信息检查项
interface FactCheckItem {
  信息类型: '关键信息' | '异议处理';
  信息ID: string;
  传达情况: '准确传达' | '部分传达' | '未传达' | '错误传达';
  原话?: string;
  问题说明?: string;
}

// 技巧评估项
interface SkillEvaluationItem {
  评估维度: string;
  得分: number;
  综合评价: string;
  优势表现: string;
  改进建议: string;
}

// ==================== 评估记录接口 ====================

interface EvaluationRecord {
  id: string;
  conversation_id: string;
  standard_id?: string;
  
  // 旧格式（两步评估）
  step1_result?: FactCheckItem[];
  step2_result?: SkillEvaluationItem[];
  
  // 新格式（三路评估）
  info_delivery?: InfoDeliveryEvaluation;
  objection_handling?: ObjectionHandlingEvaluation;
  general?: GeneralSectionEvaluation[];
  overall_summary?: OverallSummary;
  
  total_score?: number;
  step1_model?: string;
  step2_model?: string;
  conversation_history: string;
  created_at: string;
}

interface EvaluationPanelProps {
  visible: boolean;
  onClose: () => void;
  conversationId: string;
  canEvaluate: boolean;
}

// AI模型选项
const AI_MODELS = [
  { value: 'gpt-4o', label: 'GPT-4o', provider: 'OpenAI' },
  { value: 'gpt-4o-mini', label: 'GPT-4o Mini', provider: 'OpenAI' },
  { value: 'gpt-4-turbo', label: 'GPT-4 Turbo', provider: 'OpenAI' },
  { value: 'gpt-4', label: 'GPT-4', provider: 'OpenAI' },
  { value: 'qwen-plus', label: 'Qwen-Plus', provider: '阿里云' }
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
  const [selectedModel, setSelectedModel] = useState<string>('');
  const [currentStep, setCurrentStep] = useState(0); // 0: 未开始, 1: Step1进行中, 2: Step2进行中, 3: 完成

  // 注入CSS样式来美化滚动条
  useEffect(() => {
    const style = document.createElement('style');
    style.textContent = `
      .eval-cell-scroll::-webkit-scrollbar {
        width: 6px;
        height: 6px;
      }
      .eval-cell-scroll::-webkit-scrollbar-track {
        background: #f0f0f0;
        border-radius: 3px;
      }
      .eval-cell-scroll::-webkit-scrollbar-thumb {
        background: #bfbfbf;
        border-radius: 3px;
      }
      .eval-cell-scroll::-webkit-scrollbar-thumb:hover {
        background: #999;
      }
    `;
    document.head.appendChild(style);
    return () => {
      document.head.removeChild(style);
    };
  }, []);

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

  // 创建评估
  const handleCreateEvaluation = async () => {
    if (!canEvaluate) {
      message.warning('对话消息数量不足，需要至少3条消息才能进行评估');
      return;
    }

    try {
      setCreating(true);
      setCurrentStep(0);

      const requestData: any = { conversation_id: conversationId };
      if (selectedModel) {
        requestData.model = selectedModel;
      }

      console.log('🎯 开始评估，对话ID:', conversationId);
      
      // 先启动后端评估（异步）
      const evaluationPromise = evaluationApi.createEvaluation(requestData);
      
      // 等待100ms确保后端已初始化进度
      await new Promise(resolve => setTimeout(resolve, 100));
      
      // 启动轮询进度
      const pollInterval = setInterval(async () => {
        try {
          const progressResponse = await fetch(`${API_BASE_URL}/evaluations/progress/${conversationId}`);
          if (progressResponse.ok) {
            const progressData = await progressResponse.json();
            const progress = progressData.data;
            
            console.log('📊 进度更新:', progress.percentage + '% - ' + progress.message);
            
            // 根据进度百分比更新步骤
            if (progress.percentage < 30) {
              setCurrentStep(1);
            } else if (progress.percentage < 80) {
              setCurrentStep(2);
            } else {
              setCurrentStep(3);
            }
            
            // 检查状态
            if (progress.status === 'completed') {
              clearInterval(pollInterval);
              setCurrentStep(3);
              message.success('评估完成！');
              
              // 刷新评估列表
              await loadEvaluations();
              
              // 重置状态
              setTimeout(() => {
                setCurrentStep(0);
                setCreating(false);
              }, 2000);
            } else if (progress.status === 'failed') {
              clearInterval(pollInterval);
              message.error(`评估失败: ${progress.error || '未知错误'}`);
              setCurrentStep(0);
              setCreating(false);
            }
          }
        } catch (pollError) {
          // 忽略轮询错误（可能是进度还未初始化）
        }
      }, 1000); // 每秒轮询一次
      
      // 等待评估完成
      try {
        await evaluationPromise;
        console.log('✅ 后端评估API返回');
      } catch (error: any) {
        clearInterval(pollInterval);
        console.error('❌ 创建评估失败:', error);
        const errorMessage = error.response?.data?.message || error.message || '创建评估失败';
        message.error(`评估失败: ${errorMessage}`);
        setCurrentStep(0);
        setCreating(false);
      }

    } catch (error: any) {
      console.error('❌ 初始化评估失败:', error);
      message.error('启动评估失败');
      setCurrentStep(0);
      setCreating(false);
    }
  };

  // 格式化日期
  const formatDate = (dateString: string) => {
    return new Date(dateString).toLocaleString('zh-CN');
  };

  // ==================== 新格式渲染函数 ====================

  // 渲染信息传递评估
  const renderInfoDeliveryResult = (data: InfoDeliveryEvaluation) => {
    const columns = [
      {
        title: '信息ID',
        dataIndex: 'message_id',
        key: 'message_id',
        width: 100
      },
      {
        title: '传达情况',
        dataIndex: 'is_complete',
        key: 'is_complete',
        width: 100,
        render: (isComplete: boolean) => (
          <Tag color={isComplete ? 'success' : 'warning'}>
            {isComplete ? '完整传达' : '不完整传达'}
          </Tag>
        )
      },
      {
        title: '缺失要点',
        dataIndex: 'missing_points',
        key: 'missing_points',
        width: 200,
        render: (points: string[] | undefined) => (
          <div style={cellScrollStyle} className="eval-cell-scroll">
            {points && points.length > 0 ? points.join('；') : '-'}
          </div>
        )
      },
      {
        title: '评估说明',
        dataIndex: 'evaluation',
        key: 'evaluation',
        width: 300,
        render: (text: string) => (
          <div style={cellScrollStyle} className="eval-cell-scroll">
            {text || '-'}
          </div>
        )
      }
    ];

    return (
      <div>
        <div style={{ marginBottom: 12, padding: '8px 12px', backgroundColor: '#f0f5ff', borderRadius: 4 }}>
          <Space>
            <Text strong>环节名称：</Text>
            <Text>{data.section_name}</Text>
            <Divider type="vertical" />
            <Text strong>得分：</Text>
            <Text style={{ color: '#1890ff', fontSize: '16px', fontWeight: 'bold' }}>
              {data.section_score?.toFixed(2) || 0}
            </Text>
          </Space>
        </div>
        <Table
          columns={columns}
          dataSource={data.messages?.map((item, idx) => ({ ...item, key: idx })) || []}
          pagination={false}
          size="small"
          scroll={{ x: 'max-content' }}
        />
        {data.summary && (
          <div style={{ marginTop: 12, padding: '8px 12px', backgroundColor: '#fafafa', borderRadius: 4 }}>
            <Text strong>小结：</Text>
            <div style={{ marginTop: 4 }}>{data.summary}</div>
          </div>
        )}
      </div>
    );
  };

  // 渲染异议处理评估
  const renderObjectionHandlingResult = (data: ObjectionHandlingEvaluation) => {
    const columns = [
      {
        title: '异议ID',
        dataIndex: 'objection_id',
        key: 'objection_id',
        width: 100
      },
      {
        title: '处理情况',
        dataIndex: 'is_resolved',
        key: 'is_resolved',
        width: 100,
        render: (isResolved: boolean) => (
          <Tag color={isResolved ? 'success' : 'error'}>
            {isResolved ? '有效化解' : '未有效化解'}
          </Tag>
        )
      },
      {
        title: '缺失要点',
        dataIndex: 'missing_points',
        key: 'missing_points',
        width: 200,
        render: (points: string[] | undefined) => (
          <div style={cellScrollStyle} className="eval-cell-scroll">
            {points && points.length > 0 ? points.join('；') : '-'}
          </div>
        )
      },
      {
        title: '评估说明',
        dataIndex: 'evaluation',
        key: 'evaluation',
        width: 300,
        render: (text: string) => (
          <div style={cellScrollStyle} className="eval-cell-scroll">
            {text || '-'}
          </div>
        )
      }
    ];

    return (
      <div>
        <div style={{ marginBottom: 12, padding: '8px 12px', backgroundColor: '#fff7e6', borderRadius: 4 }}>
          <Space>
            <Text strong>环节名称：</Text>
            <Text>{data.section_name}</Text>
            <Divider type="vertical" />
            <Text strong>得分：</Text>
            <Text style={{ color: '#fa8c16', fontSize: '16px', fontWeight: 'bold' }}>
              {data.section_score?.toFixed(2) || 0}
            </Text>
          </Space>
        </div>
        <Table
          columns={columns}
          dataSource={data.objections?.map((item, idx) => ({ ...item, key: idx })) || []}
          pagination={false}
          size="small"
          scroll={{ x: 'max-content' }}
        />
        {data.summary && (
          <div style={{ marginTop: 12, padding: '8px 12px', backgroundColor: '#fafafa', borderRadius: 4 }}>
            <Text strong>小结：</Text>
            <div style={{ marginTop: 4 }}>{data.summary}</div>
          </div>
        )}
      </div>
    );
  };

  // 渲染其他环节评估
  const renderGeneralSectionsResult = (sections: GeneralSectionEvaluation[]) => {
    const columns = [
      {
        title: '环节名称',
        dataIndex: 'section_name',
        key: 'section_name',
        width: 120,
        render: (text: string) => <Text strong>{text}</Text>
      },
      {
        title: '得分',
        dataIndex: 'section_score',
        key: 'section_score',
        width: 80,
        render: (score: number) => {
          const color = score >= 4 ? '#52c41a' : score >= 3 ? '#faad14' : '#ff4d4f';
          return (
            <Text strong style={{ color, fontSize: '16px' }}>
              {score?.toFixed(1) || 0}
            </Text>
          );
        }
      },
      {
        title: '评估说明',
        dataIndex: 'evaluation',
        key: 'evaluation',
        render: (text: string) => (
          <div style={cellScrollStyle} className="eval-cell-scroll">
            {text || '-'}
          </div>
        )
      }
    ];

    return (
      <Table
        columns={columns}
        dataSource={sections?.map((item, idx) => ({ ...item, key: idx })) || []}
        pagination={false}
        size="small"
        scroll={{ x: 'max-content' }}
      />
    );
  };

  // 渲染总体简报
  const renderOverallSummary = (summary: OverallSummary) => {
    return (
      <div>
        <div style={{ marginBottom: 16 }}>
          <div style={{ marginBottom: 8 }}>
            <Text strong style={{ fontSize: '14px', color: '#52c41a' }}>
              ✅ 优势表现
            </Text>
          </div>
          <ul style={{ paddingLeft: 20, margin: 0 }}>
            {summary.strengths?.map((item, idx) => (
              <li key={idx} style={{ marginBottom: 4 }}>{item}</li>
            )) || <li>无</li>}
          </ul>
        </div>

        <div style={{ marginBottom: 16 }}>
          <div style={{ marginBottom: 8 }}>
            <Text strong style={{ fontSize: '14px', color: '#fa8c16' }}>
              📌 改进建议
            </Text>
          </div>
          <ul style={{ paddingLeft: 20, margin: 0 }}>
            {summary.improvements?.map((item, idx) => (
              <li key={idx} style={{ marginBottom: 4 }}>{item}</li>
            )) || <li>无</li>}
          </ul>
        </div>

        <div style={{ padding: '12px', backgroundColor: '#f0f5ff', borderRadius: 4 }}>
          <Text strong style={{ fontSize: '14px' }}>总体评价</Text>
          <div style={{ marginTop: 8, lineHeight: '1.6' }}>
            {summary.overall_evaluation || '无'}
          </div>
        </div>
      </div>
    );
  };

  // ==================== 旧格式渲染函数（向后兼容）====================

  // 渲染关键信息检查结果
  const renderFactCheckResult = (items: FactCheckItem[]) => {
    const columns = [
      {
        title: '信息类型',
        dataIndex: '信息类型',
        key: '信息类型',
        width: 100,
        render: (type: string) => (
          <Tag color={type === '关键信息' ? 'blue' : 'orange'}>
            {type}
          </Tag>
        )
      },
      {
        title: '信息ID',
        dataIndex: '信息ID',
        key: '信息ID',
        width: 80
      },
      {
        title: '传达情况',
        dataIndex: '传达情况',
        key: '传达情况',
        width: 100,
        render: (status: string) => {
          const colorMap: Record<string, string> = {
            '准确传达': 'success',
            '部分传达': 'warning',
            '未传达': 'default',
            '错误传达': 'error'
          };
          return <Tag color={colorMap[status] || 'default'}>{status}</Tag>;
        }
      },
      {
        title: '原话',
        dataIndex: '原话',
        key: '原话',
        width: 280,
        render: (text: string) => (
          <div style={cellScrollStyle} className="eval-cell-scroll">
            {text || '-'}
          </div>
        )
      },
      {
        title: '问题说明',
        dataIndex: '问题说明',
        key: '问题说明',
        width: 280,
        render: (text: string) => (
          <div style={cellScrollStyle} className="eval-cell-scroll">
            {text || '-'}
          </div>
        )
      }
    ];

    return (
      <Table
        columns={columns}
        dataSource={items.map((item, idx) => ({ ...item, key: idx }))}
        pagination={false}
        size="small"
        scroll={{ x: 'max-content' }}
      />
    );
  };

  // 渲染技巧评估结果
  const renderSkillEvaluationResult = (items: SkillEvaluationItem[], totalScore?: number) => {
    const columns = [
      {
        title: '评估维度',
        dataIndex: '评估维度',
        key: '评估维度',
        width: 120,
        render: (text: string) => <Text strong>{text}</Text>
      },
      {
        title: '得分',
        dataIndex: '得分',
        key: '得分',
        width: 80,
        render: (score: number) => {
          const color = score >= 4 ? '#52c41a' : score >= 3 ? '#faad14' : '#ff4d4f';
          return (
            <Text strong style={{ color, fontSize: '16px' }}>
              {score.toFixed(1)}
            </Text>
          );
        }
      },
      {
        title: '综合评价',
        dataIndex: '综合评价',
        key: '综合评价',
        width: 300,
        render: (text: string) => (
          <div style={cellScrollStyle} className="eval-cell-scroll">
            {text || '-'}
          </div>
        )
      },
      {
        title: '优势表现',
        dataIndex: '优势表现',
        key: '优势表现',
        width: 300,
        render: (text: string | string[]) => {
          const content = Array.isArray(text) ? text.join('\n') : text;
          return (
            <div style={cellScrollStyle} className="eval-cell-scroll">
              {content || '-'}
            </div>
          );
        }
      },
      {
        title: '改进建议',
        dataIndex: '改进建议',
        key: '改进建议',
        width: 300,
        render: (text: string | string[]) => {
          const content = Array.isArray(text) ? text.join('\n') : text;
          return (
            <div style={cellScrollStyle} className="eval-cell-scroll">
              {content || '-'}
            </div>
          );
        }
      }
    ];

    return (
      <div>
        {totalScore !== undefined && (
          <div style={{ 
            marginBottom: 16, 
            padding: '12px 16px', 
            backgroundColor: '#f0f5ff',
            borderRadius: 8,
            textAlign: 'center'
          }}>
            <Text type="secondary" style={{ fontSize: '14px' }}>总分</Text>
            <div style={{ fontSize: '32px', fontWeight: 'bold', color: '#1890ff', marginTop: 4 }}>
              {totalScore.toFixed(2)}
            </div>
            <Text type="secondary" style={{ fontSize: '12px' }}>（满分5分）</Text>
          </div>
        )}
        <Table
          columns={columns}
          dataSource={items.map((item, idx) => ({ ...item, key: idx }))}
          pagination={false}
          size="small"
          scroll={{ x: 'max-content' }}
        />
      </div>
    );
  };

  // 当面板打开时加载数据
  useEffect(() => {
    if (visible && conversationId) {
      loadEvaluations();
      setCurrentStep(0);
    }
  }, [visible, conversationId]);

  return (
    <Drawer
      title={
        <div style={{ display: 'flex', alignItems: 'center' }}>
          <FileTextOutlined style={{ marginRight: 8 }} />
          对话评估
        </div>
      }
      placement="right"
      width={720}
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
      >
        <div style={{ marginBottom: 12 }}>
          <Text strong>评估模型：</Text>
        </div>
        <Select
          placeholder="选择评估模型（留空使用系统默认）"
          style={{ width: '100%', marginBottom: 16 }}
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

        {/* 评估进度 */}
        {currentStep > 0 && (
          <div style={{ marginBottom: 16 }}>
            <Steps
              current={currentStep - 1}
              size="small"
              items={[
                {
                  title: '信息核查',
                  icon: currentStep === 1 ? <LoadingOutlined /> : <CheckCircleOutlined />
                },
                {
                  title: '评估报告生成',
                  icon: currentStep === 2 ? <LoadingOutlined /> : currentStep > 2 ? <CheckCircleOutlined /> : undefined
                }
              ]}
            />
          </div>
        )}

        <Button
          type="primary"
          icon={<RobotOutlined />}
          onClick={handleCreateEvaluation}
          loading={creating}
          disabled={!canEvaluate}
          block
        >
          {creating ? '评估中...' : '开始评估'}
        </Button>
        
        {!canEvaluate && (
          <div style={{ marginTop: 12, color: '#ff4d4f', fontSize: '12px' }}>
            ⚠️ 对话消息数量不足，需要至少3条消息才能进行评估
          </div>
        )}
      </Card>

      <Divider orientation="left">
        <HistoryOutlined style={{ marginRight: 4 }} />
        评估历史
      </Divider>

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
          <div style={{ maxHeight: 'calc(100vh - 450px)', overflowY: 'auto' }}>
            {evaluations.map((evaluation, index) => {
              // 判断是新格式还是旧格式
              const isNewFormat = !!(evaluation.info_delivery || evaluation.objection_handling || evaluation.general || evaluation.overall_summary);
              
              return (
                <Card
                  key={evaluation.id}
                  size="small"
                  style={{ marginBottom: 12 }}
                  title={
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <span>评估 #{evaluations.length - index}</span>
                      <Space size="small">
                        <Text type="secondary" style={{ fontSize: '12px' }}>
                          {formatDate(evaluation.created_at)}
                        </Text>
                        {evaluation.step1_model && (
                          <Tag color="blue" style={{ fontSize: '11px' }}>
                            {evaluation.step1_model}
                          </Tag>
                        )}
                        {isNewFormat && (
                          <Tag color="green" style={{ fontSize: '11px' }}>
                            三路评估
                          </Tag>
                        )}
                      </Space>
                    </div>
                  }
                >
                  <Collapse 
                    defaultActiveKey={index === 0 ? ['1', '2', '3', '4'] : []}
                    size="small"
                    style={{ backgroundColor: '#fafafa' }}
                  >
                    {isNewFormat ? (
                      // 新格式：四个折叠面板
                      <>
                        {/* 信息传递评估 */}
                        {evaluation.info_delivery && (
                          <Panel 
                            header={
                              <span>
                                <InfoCircleOutlined style={{ color: '#1890ff', marginRight: 8 }} />
                                信息传递评估
                                <Tag color="blue" style={{ marginLeft: 8 }}>
                                  得分: {evaluation.info_delivery.section_score?.toFixed(2) || 0}
                                </Tag>
                              </span>
                            } 
                            key="1"
                          >
                            {renderInfoDeliveryResult(evaluation.info_delivery)}
                          </Panel>
                        )}

                        {/* 异议处理评估 */}
                        {evaluation.objection_handling && (
                          <Panel 
                            header={
                              <span>
                                <WarningOutlined style={{ color: '#fa8c16', marginRight: 8 }} />
                                异议处理评估
                                <Tag color="orange" style={{ marginLeft: 8 }}>
                                  得分: {evaluation.objection_handling.section_score?.toFixed(2) || 0}
                                </Tag>
                              </span>
                            } 
                            key="2"
                          >
                            {renderObjectionHandlingResult(evaluation.objection_handling)}
                          </Panel>
                        )}

                        {/* 其他环节评估 */}
                        {evaluation.general && evaluation.general.length > 0 && (
                          <Panel 
                            header={
                              <span>
                                <FileSearchOutlined style={{ color: '#52c41a', marginRight: 8 }} />
                                其他环节评估
                              </span>
                            } 
                            key="3"
                          >
                            {renderGeneralSectionsResult(evaluation.general)}
                          </Panel>
                        )}

                        {/* 总体简报 */}
                        {evaluation.overall_summary && (
                          <Panel 
                            header={
                              <span>
                                <CheckCircleOutlined style={{ color: '#722ed1', marginRight: 8 }} />
                                总体简报
                                {evaluation.total_score !== undefined && (
                                  <Tag color="purple" style={{ marginLeft: 8 }}>
                                    总分: {evaluation.total_score.toFixed(2)}
                                  </Tag>
                                )}
                              </span>
                            } 
                            key="4"
                          >
                            {renderOverallSummary(evaluation.overall_summary)}
                          </Panel>
                        )}
                      </>
                    ) : (
                      // 旧格式：两个折叠面板（向后兼容）
                      <>
                        {/* Step1: 关键信息检查 */}
                        {evaluation.step1_result && evaluation.step1_result.length > 0 && (
                          <Panel 
                            header={
                              <span>
                                <CheckCircleOutlined style={{ color: '#52c41a', marginRight: 8 }} />
                                关键信息检查
                              </span>
                            } 
                            key="1"
                          >
                            {renderFactCheckResult(evaluation.step1_result)}
                          </Panel>
                        )}

                        {/* Step2: 整体销售技巧评估 */}
                        {evaluation.step2_result && evaluation.step2_result.length > 0 && (
                          <Panel 
                            header={
                              <span>
                                <CheckCircleOutlined style={{ color: '#52c41a', marginRight: 8 }} />
                                整体销售技巧评估
                                {evaluation.total_score !== undefined && (
                                  <Tag color="blue" style={{ marginLeft: 8 }}>
                                    总分: {evaluation.total_score.toFixed(2)}
                                  </Tag>
                                )}
                              </span>
                            } 
                            key="2"
                          >
                            {renderSkillEvaluationResult(evaluation.step2_result, evaluation.total_score)}
                          </Panel>
                        )}
                      </>
                    )}
                  </Collapse>
                </Card>
              );
            })}
          </div>
        )}
      </div>
    </Drawer>
  );
};

export default EvaluationPanel;
