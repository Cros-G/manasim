import React, { useState, useEffect } from 'react';
import {
  Card,
  Statistic,
  Tabs,
  Space,
  Typography,
  Tag,
  Spin,
  Empty,
  Button,
  message,
  Progress,
  Divider,
  Alert,
  Row,
  Col
} from 'antd';
import {
  CheckCircleOutlined,
  CloseCircleOutlined,
  TrophyOutlined,
  InfoCircleOutlined,
  RiseOutlined,
  BulbOutlined
} from '@ant-design/icons';
import type {
  FinalEvaluationReport,
  SectionType,
  SECTION_TYPE_LABELS
} from '../types/evaluation';
import InfoDeliveryEvaluationView from './InfoDeliveryEvaluationView';
import ObjectionHandlingEvaluationView from './ObjectionHandlingEvaluationView';
import GeneralEvaluationView from './GeneralEvaluationView';

const { Title, Text } = Typography;
const { TabPane } = Tabs;

interface EvaluationResultNewProps {
  evaluation: FinalEvaluationReport | null;
  loading?: boolean;
}

// 根据分数获取颜色
const getScoreColor = (score: number): string => {
  if (score >= 90) return '#52c41a'; // 绿色
  if (score >= 70) return '#faad14'; // 黄色
  return '#ff4d4f'; // 红色
};

// 根据分数获取等级
const getScoreLevel = (score: number): string => {
  if (score >= 90) return '优秀';
  if (score >= 80) return '良好';
  if (score >= 70) return '及格';
  if (score >= 60) return '待提高';
  return '不及格';
};

const EvaluationResultNew: React.FC<EvaluationResultNewProps> = ({
  evaluation,
  loading = false
}) => {
  if (loading) {
    return (
      <div style={{ textAlign: 'center', padding: 40 }}>
        <Spin size="large" tip="评估中，请稍候..." />
      </div>
    );
  }

  if (!evaluation) {
    return (
      <Empty
        description="暂无评估结果"
        style={{ padding: 40 }}
      />
    );
  }

  const totalScore = evaluation.total_score;
  const scoreColor = getScoreColor(totalScore);
  const scoreLevel = getScoreLevel(totalScore);

  return (
    <div>
      {/* 总分卡片 */}
      <Card style={{ marginBottom: 24, textAlign: 'center' }}>
        <Space direction="vertical" size="large" style={{ width: '100%' }}>
          <div>
            <Text type="secondary" style={{ fontSize: 16 }}>
              总分
            </Text>
          </div>
          <div>
            <Statistic
              value={totalScore.toFixed(1)}
              suffix="/ 100"
              valueStyle={{
                fontSize: 48,
                fontWeight: 'bold',
                color: scoreColor
              }}
              prefix={<TrophyOutlined />}
            />
            <Tag
              color={scoreColor}
              style={{
                fontSize: 16,
                padding: '4px 16px',
                marginTop: 8
              }}
            >
              {scoreLevel}
            </Tag>
          </div>
          <Progress
            percent={totalScore}
            strokeColor={scoreColor}
            showInfo={false}
            strokeWidth={12}
          />
        </Space>
      </Card>

      {/* 总体简要报告 */}
      {evaluation.overall_summary && (
        <Card style={{ marginTop: 16 }}>
          <Title level={4}>📊 总体简要报告</Title>
          <Row gutter={16}>
            <Col span={12}>
              <Card
                type="inner"
                title={
                  <Space>
                    <RiseOutlined style={{ color: '#52c41a' }} />
                    <span>优势表现</span>
                  </Space>
                }
                style={{ height: '100%' }}
              >
                {evaluation.overall_summary.strengths.length > 0 ? (
                  <ul style={{ paddingLeft: 20, margin: 0 }}>
                    {evaluation.overall_summary.strengths.map((strength, index) => (
                      <li key={index} style={{ marginBottom: 8 }}>
                        <Text>{strength}</Text>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <Text type="secondary">暂无优势表现</Text>
                )}
              </Card>
            </Col>
            <Col span={12}>
              <Card
                type="inner"
                title={
                  <Space>
                    <BulbOutlined style={{ color: '#faad14' }} />
                    <span>改进建议</span>
                  </Space>
                }
                style={{ height: '100%' }}
              >
                {evaluation.overall_summary.improvements.length > 0 ? (
                  <ul style={{ paddingLeft: 20, margin: 0 }}>
                    {evaluation.overall_summary.improvements.map((improvement, index) => (
                      <li key={index} style={{ marginBottom: 8 }}>
                        <Text>{improvement}</Text>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <Text type="secondary">暂无改进建议</Text>
                )}
              </Card>
            </Col>
          </Row>
        </Card>
      )}

      {/* 评估详情 */}
      <Card style={{ marginTop: 16 }}>
        <Space direction="vertical" style={{ width: '100%' }} size="middle">
          <div>
            <Title level={4}>评估详情</Title>
            <Text type="secondary">
              评估标准：{evaluation.standard_name}
            </Text>
            <br />
            <Text type="secondary">
              评估时间：{new Date(evaluation.evaluated_at).toLocaleString('zh-CN')}
            </Text>
            <br />
            <Text type="secondary">
              使用模型：{evaluation.model_used}
            </Text>
          </div>

          <Divider />

          {/* 分类评估结果 */}
          <Tabs defaultActiveKey="info_delivery" type="card">
            {/* 信息传递 */}
            {evaluation.info_delivery.sections.length > 0 && (
              <TabPane
                tab={
                  <Space>
                    <InfoCircleOutlined />
                    <span>信息传递</span>
                    <Tag color="blue">
                      {(evaluation.info_delivery.weighted_score * 100).toFixed(1)}分
                    </Tag>
                  </Space>
                }
                key="info_delivery"
              >
                <InfoDeliveryEvaluationView evaluation={evaluation.info_delivery} />
              </TabPane>
            )}

            {/* 异议处理 */}
            {evaluation.objection_handling.sections.length > 0 && (
              <TabPane
                tab={
                  <Space>
                    <InfoCircleOutlined />
                    <span>异议处理</span>
                    <Tag color="orange">
                      {(evaluation.objection_handling.weighted_score * 100).toFixed(1)}分
                    </Tag>
                  </Space>
                }
                key="objection_handling"
              >
                <ObjectionHandlingEvaluationView
                  evaluation={evaluation.objection_handling}
                />
              </TabPane>
            )}

            {/* 其他环节 */}
            {evaluation.general.sections.length > 0 && (
              <TabPane
                tab={
                  <Space>
                    <InfoCircleOutlined />
                    <span>其他环节</span>
                    <Tag color="green">
                      {(evaluation.general.weighted_score * 100).toFixed(1)}分
                    </Tag>
                  </Space>
                }
                key="general"
              >
                <GeneralEvaluationView evaluation={evaluation.general} />
              </TabPane>
            )}
          </Tabs>
        </Space>
      </Card>
    </div>
  );
};

export default EvaluationResultNew;

