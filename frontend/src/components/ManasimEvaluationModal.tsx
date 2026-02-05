/**
 * ManaSim 评估报告弹窗
 */

import React from 'react';
import { Modal, Card, Space, Typography, Tag, Button, Spin, Alert } from 'antd';
import { 
  TrophyOutlined, 
  CheckCircleOutlined, 
  ExclamationCircleOutlined,
  ReloadOutlined,
  StarFilled
} from '@ant-design/icons';
import {
  RadarChart, PolarGrid, PolarAngleAxis, PolarRadiusAxis, Radar, 
  ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip as RechartsTooltip, Cell
} from 'recharts';
import type { ManasimEvaluation } from '../types/manasim';

// React 19 类型兼容性修复
const PolarAngleAxisAny = PolarAngleAxis as any;
const PolarRadiusAxisAny = PolarRadiusAxis as any;
const RadarAny = Radar as any;
const XAxisAny = XAxis as any;
const YAxisAny = YAxis as any;
const BarAny = Bar as any;

const { Title, Text, Paragraph } = Typography;

interface ManasimEvaluationModalProps {
  visible: boolean;
  evaluation: ManasimEvaluation | null;
  loading: boolean;
  error: string | null;
  onClose: () => void;
  onRetry: () => void;
  onRegenerate?: () => void;  // 重新评估（使用当前模式）
}

const ManasimEvaluationModal: React.FC<ManasimEvaluationModalProps> = ({
  visible,
  evaluation,
  loading,
  error,
  onClose,
  onRetry,
  onRegenerate
}) => {
  if (!visible) return null;

  // 准备雷达图数据
  const radarData = evaluation?.sub_capabilities_snapshot.map(sub => ({
    name: sub.name,
    value: evaluation.radar_scores[sub.id] || 0,
    fullMark: 100,
    weight: sub.weight ?? 1
  })) || [];

  // 根据子能力数量决定图表类型
  const subCount = evaluation?.sub_capabilities_snapshot.length || 0;

  // 计算加权总分
  const calculateWeightedScore = (): number => {
    if (!evaluation || radarData.length === 0) return 0;
    const totalWeight = radarData.reduce((sum, d) => sum + d.weight, 0);
    if (totalWeight === 0) return 0;
    const weightedSum = radarData.reduce((sum, d) => sum + d.value * d.weight, 0);
    return Math.round(weightedSum / totalWeight);
  };
  const weightedScore = calculateWeightedScore();

  // 颜色配置
  const getScoreColor = (score: number) => {
    if (score >= 80) return '#52c41a';  // 绿色
    if (score >= 60) return '#1890ff';  // 蓝色
    if (score >= 40) return '#faad14';  // 黄色
    return '#f5222d';  // 红色
  };

  return (
    <Modal
      title={
        <Space>
          <TrophyOutlined style={{ color: '#faad14' }} />
          <span>评估报告</span>
          {evaluation && (
            <Tag color="blue">{evaluation.capability_name}</Tag>
          )}
        </Space>
      }
      open={visible}
      onCancel={onClose}
      width={800}
      footer={
        <Space>
          <Button onClick={onClose}>关闭</Button>
          {onRegenerate && evaluation && !loading && (
            <Button icon={<ReloadOutlined />} onClick={() => onRegenerate()}>
              重新评估
            </Button>
          )}
          <Button type="primary" onClick={onRetry}>
            再练一遍
          </Button>
        </Space>
      }
    >
      {loading && (
        <div style={{ textAlign: 'center', padding: 60 }}>
          <Spin size="large" />
          <div style={{ marginTop: 16 }}>
            <Text type="secondary">正在生成评估报告...</Text>
          </div>
        </div>
      )}

      {error && (
        <Alert 
          type="error" 
          message="评估生成失败" 
          description={typeof error === 'string' ? error : (error as any)?.message || JSON.stringify(error)} 
          showIcon 
        />
      )}

      {!loading && !error && evaluation && (
        <Space direction="vertical" style={{ width: '100%' }} size="large">
          {/* 1. 谈话可能结果 */}
          <Card size="small" title="📝 谈话可能结果" style={{ background: '#f6ffed' }}>
            <Paragraph style={{ margin: 0, lineHeight: 1.8 }}>
              {evaluation.possible_outcome}
            </Paragraph>
          </Card>

          {/* 2. 加权总分 + 能力雷达图 + 子能力表现 */}
          <Card 
            size="small" 
            style={{ 
              textAlign: 'center', 
              background: 'linear-gradient(135deg, #fff7e6 0%, #fff2e8 100%)'
            }}
          >
            <Space align="center">
              <TrophyOutlined style={{ fontSize: 28, color: '#faad14' }} />
              <div>
                <Text type="secondary" style={{ fontSize: 12 }}>综合得分</Text>
                <Title level={2} style={{ margin: 0, color: getScoreColor(weightedScore) }}>
                  {weightedScore}<Text type="secondary" style={{ fontSize: 14 }}> / 100</Text>
                </Title>
              </div>
            </Space>
          </Card>

          <div style={{ display: 'flex', gap: 16 }}>
            {/* 左侧：雷达图/条形图 */}
            <Card size="small" title="📊 能力雷达" style={{ flex: 1 }}>
              {subCount >= 3 ? (
                // 3个及以上子能力用雷达图
                <ResponsiveContainer width="100%" height={250}>
                  <RadarChart data={radarData}>
                    <PolarGrid />
                    <PolarAngleAxisAny dataKey="name" tick={{ fontSize: 12 }} />
                    <PolarRadiusAxisAny angle={30} domain={[0, 100]} tick={{ fontSize: 10 }} />
                    <RadarAny
                      name="得分"
                      dataKey="value"
                      stroke="#1890ff"
                      fill="#1890ff"
                      fillOpacity={0.5}
                    />
                    <RechartsTooltip 
                      formatter={(value: any) => [`${value ?? 0} 分`, '得分']}
                      labelFormatter={(label: any) => `📌 ${label}`}
                    />
                  </RadarChart>
                </ResponsiveContainer>
              ) : (
                // 1-2个子能力用条形图
                <ResponsiveContainer width="100%" height={200}>
                  <BarChart data={radarData} layout="vertical">
                    <XAxisAny type="number" domain={[0, 100]} />
                    <YAxisAny dataKey="name" type="category" width={80} tick={{ fontSize: 12 }} />
                    <RechartsTooltip />
                    <BarAny dataKey="value" radius={[0, 4, 4, 0]}>
                      {radarData.map((entry, index) => (
                        <Cell key={`cell-${index}`} fill={getScoreColor(entry.value)} />
                      ))}
                    </BarAny>
                  </BarChart>
                </ResponsiveContainer>
              )}
            </Card>

            {/* 右侧：子能力表现 */}
            <Card size="small" title="📋 表现详情" style={{ flex: 1, maxHeight: 350, overflowY: 'auto' }}>
              <Space direction="vertical" style={{ width: '100%' }} size="small">
                {evaluation.sub_capabilities_snapshot.map(sub => {
                  const score = evaluation.radar_scores[sub.id] || 0;
                  const summary = evaluation.sub_capability_summaries[sub.id] || { highlights: [], improvements: [] };
                  
                  return (
                    <div key={sub.id} style={{ 
                      padding: '8px 12px', 
                      background: '#fafafa', 
                      borderRadius: 6,
                      borderLeft: `3px solid ${getScoreColor(score)}`
                    }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
                        <Text strong>{sub.name}</Text>
                        <Tag color={getScoreColor(score)}>{score}分</Tag>
                      </div>
                      
                      {/* 亮点 */}
                      {summary.highlights.length > 0 && (
                        <div style={{ marginTop: 4 }}>
                          {summary.highlights.map((h, i) => (
                            <div key={i} style={{ fontSize: 12, color: '#52c41a' }}>
                              <CheckCircleOutlined style={{ marginRight: 4 }} />
                              {h}
                            </div>
                          ))}
                        </div>
                      )}
                      
                      {/* 待提升 */}
                      {summary.improvements.length > 0 && (
                        <div style={{ marginTop: 4 }}>
                          {summary.improvements.map((im, i) => (
                            <div key={i} style={{ fontSize: 12, color: '#faad14' }}>
                              <ExclamationCircleOutlined style={{ marginRight: 4 }} />
                              {im}
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
              </Space>
            </Card>
          </div>

          {/* 3. 鼓励语 */}
          <Card 
            size="small" 
            style={{ 
              background: 'linear-gradient(135deg, #f6ffed 0%, #e6f7ff 100%)',
              textAlign: 'center'
            }}
          >
            <Space direction="vertical" align="center">
              <StarFilled style={{ fontSize: 32, color: '#faad14' }} />
              <Text strong style={{ fontSize: 16 }}>{evaluation.encouragement}</Text>
            </Space>
          </Card>
        </Space>
      )}
    </Modal>
  );
};

export default ManasimEvaluationModal;

