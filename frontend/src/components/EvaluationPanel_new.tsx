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
  HistoryOutlined
} from '@ant-design/icons';
import { evaluationApi } from '../services/api';

const { Option } = Select;
const { Text, Title } = Typography;
const { Panel } = Collapse;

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

// 评估记录
interface EvaluationRecord {
  id: string;
  conversation_id: string;
  standard_id?: string;
  step1_result?: FactCheckItem[];
  step2_result?: SkillEvaluationItem[];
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
      setCurrentStep(1);

      const requestData: any = { conversation_id: conversationId };
      if (selectedModel) {
        requestData.model = selectedModel;
      }

      message.info('开始评估：关键信息检查...');
      
      // 调用评估API
      const response = await evaluationApi.createEvaluation(requestData);
      
      setCurrentStep(2);
      message.info('正在进行：整体销售技巧评估...');
      
      // 等待一小段时间让用户看到进度变化
      await new Promise(resolve => setTimeout(resolve, 500));
      
      setCurrentStep(3);
      message.success('评估完成！');
      
      // 刷新评估列表
      await loadEvaluations();
      
      // 重置状态
      setTimeout(() => {
        setCurrentStep(0);
      }, 2000);

    } catch (error: any) {
      console.error('创建评估失败:', error);
      message.error(error.response?.data?.message || '创建评估失败');
      setCurrentStep(0);
    } finally {
      setCreating(false);
    }
  };

  // 格式化日期
  const formatDate = (dateString: string) => {
    return new Date(dateString).toLocaleString('zh-CN');
  };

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
        ellipsis: true
      },
      {
        title: '问题说明',
        dataIndex: '问题说明',
        key: '问题说明',
        ellipsis: true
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
        ellipsis: true
      },
      {
        title: '优势表现',
        dataIndex: '优势表现',
        key: '优势表现',
        ellipsis: true
      },
      {
        title: '改进建议',
        dataIndex: '改进建议',
        key: '改进建议',
        ellipsis: true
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
            {evaluations.map((evaluation, index) => (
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
                    </Space>
                  </div>
                }
              >
                <Collapse 
                  defaultActiveKey={index === 0 ? ['1', '2'] : []}
                  size="small"
                  style={{ backgroundColor: '#fafafa' }}
                >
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
                </Collapse>
              </Card>
            ))}
          </div>
        )}
      </div>
    </Drawer>
  );
};

export default EvaluationPanel;







