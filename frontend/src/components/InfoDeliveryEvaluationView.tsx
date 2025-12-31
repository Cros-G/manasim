import React from 'react';
import {
  Space,
  Typography,
  Tag,
  Card,
  Collapse,
  List,
  Progress,
  Divider,
  Alert
} from 'antd';
import {
  CheckCircleOutlined,
  CloseCircleOutlined,
  ExclamationCircleOutlined,
  InfoCircleOutlined
} from '@ant-design/icons';
import type {
  InfoDeliveryEvaluation,
  SectionEvaluationResult,
  MessageEvaluationDetail,
  DeliveryStatus
} from '../types/evaluation';

const { Title, Text, Paragraph } = Typography;
const { Panel } = Collapse;

interface InfoDeliveryEvaluationViewProps {
  evaluation: InfoDeliveryEvaluation;
}

// 传递状态颜色映射
const DELIVERY_STATUS_COLORS: Record<DeliveryStatus, string> = {
  '完整传达': 'success',
  '不完整传达': 'warning',
  '错误传达': 'error',
  '未传达': 'default'
};

// 传递状态图标映射
const DELIVERY_STATUS_ICONS: Record<DeliveryStatus, React.ReactNode> = {
  '完整传达': <CheckCircleOutlined />,
  '不完整传达': <ExclamationCircleOutlined />,
  '错误传达': <CloseCircleOutlined />,
  '未传达': <InfoCircleOutlined />
};

const InfoDeliveryEvaluationView: React.FC<InfoDeliveryEvaluationViewProps> = ({
  evaluation
}) => {
  return (
    <Space direction="vertical" style={{ width: '100%' }} size="large">
      {/* 小节简报 */}
      {evaluation.overall_summary && (
        <Alert
          message="📦 信息传递小节简报"
          description={evaluation.overall_summary}
          type="info"
          showIcon
          style={{ marginBottom: 8 }}
        />
      )}

      {/* 总体得分 */}
      <Card size="small" style={{ background: '#f0f5ff' }}>
        <Space direction="vertical" style={{ width: '100%' }}>
          <Text strong>信息传递总得分</Text>
          <Progress
            percent={evaluation.weighted_score * 100}
            strokeColor="#1890ff"
            format={(percent) => `${percent?.toFixed(1)}分`}
          />
          <Text type="secondary">
            权重：{(evaluation.total_weight * 100).toFixed(0)}%
          </Text>
        </Space>
      </Card>

      {/* 各环节评估 */}
      {evaluation.sections.map((section, sectionIndex) => (
        <Card key={section.section_id} title={`${section.section_name}`} size="small">
          <Space direction="vertical" style={{ width: '100%' }} size="middle">
            {/* 环节得分 */}
            <Space>
              <Text>环节得分：</Text>
              <Tag color="blue">
                {(section.section_score * 100).toFixed(1)}分
              </Tag>
              <Text type="secondary">
                (权重: {(section.section_weight * 100).toFixed(0)}%)
              </Text>
            </Space>

            <Divider style={{ margin: '8px 0' }} />

            {/* 每条信息的评估 */}
            {section.message_details && section.message_details.length > 0 ? (
              <Collapse accordion>
                {section.message_details.map((msgDetail, msgIndex) => {
                  const metCount = msgDetail.scoring_points_met.filter(
                    (p) => p.is_met
                  ).length;
                  const totalCount = msgDetail.scoring_points_met.length;
                  const compliance = totalCount > 0 ? (metCount / totalCount) * 100 : 0;

                  return (
                    <Panel
                      key={msgDetail.message_id}
                      header={
                        <Space>
                          <Text strong>信息 {msgIndex + 1}</Text>
                          <Tag
                            color={DELIVERY_STATUS_COLORS[msgDetail.delivery_status]}
                            icon={DELIVERY_STATUS_ICONS[msgDetail.delivery_status]}
                          >
                            {msgDetail.delivery_status}
                          </Tag>
                          <Tag color="cyan">
                            {metCount}/{totalCount} 要点达成
                          </Tag>
                          <Text type="secondary">
                            得分: {(msgDetail.message_score * 100).toFixed(1)}
                          </Text>
                        </Space>
                      }
                    >
                      <Space direction="vertical" style={{ width: '100%' }} size="middle">
                        {/* 信息内容 */}
                        <div>
                          <Text strong>目标信息：</Text>
                          <Paragraph
                            style={{
                              background: '#fafafa',
                              padding: 8,
                              marginTop: 8,
                              borderLeft: '3px solid #1890ff'
                            }}
                          >
                            {msgDetail.message_content}
                          </Paragraph>
                        </div>

                        {/* 实际传达内容 */}
                        {msgDetail.actual_content && (
                          <div>
                            <Text strong>实际传达：</Text>
                            <Paragraph
                              style={{
                                background: '#f6ffed',
                                padding: 8,
                                marginTop: 8,
                                borderLeft: '3px solid #52c41a'
                              }}
                            >
                              {msgDetail.actual_content}
                            </Paragraph>
                          </div>
                        )}

                        {/* 问题说明 */}
                        {msgDetail.issue_description && (
                          <div>
                            <Text strong>问题说明：</Text>
                            <Paragraph
                              style={{
                                background: '#fff1f0',
                                padding: 8,
                                marginTop: 8,
                                borderLeft: '3px solid #ff4d4f'
                              }}
                            >
                              {msgDetail.issue_description}
                            </Paragraph>
                          </div>
                        )}

                        {/* 评分要点详情（档位评分系统） */}
                        <div>
                          <Text strong>评分要点：</Text>
                          <List
                            size="small"
                            dataSource={msgDetail.scoring_points_met}
                            renderItem={(point) => {
                              // 档位颜色映射
                              const getGradeColor = (grade: string) => {
                                switch (grade) {
                                  case '极好': return 'green';
                                  case '较好': return 'blue';
                                  case '一般': return 'orange';
                                  case '较差': return 'red';
                                  case '极差': return 'volcano';
                                  default: return 'default';
                                }
                              };

                              return (
                                <List.Item>
                                  <Space direction="vertical" style={{ width: '100%' }}>
                                    <Space>
                                      <Text strong>{point.point_name}</Text>
                                      {/* 显示档位和分数 */}
                                      {point.score !== undefined && point.grade ? (
                                        <>
                                          <Tag color={getGradeColor(point.grade)} style={{ fontSize: 14 }}>
                                            {point.score}分 ({point.grade})
                                          </Tag>
                                          <Text type="secondary">
                                            权重: {(point.point_weight * 100).toFixed(0)}%
                                          </Text>
                                        </>
                                      ) : (
                                        // 向后兼容：显示旧格式
                                        <>
                                          {point.is_met ? (
                                            <Tag color="success" icon={<CheckCircleOutlined />}>
                                              符合
                                            </Tag>
                                          ) : (
                                            <Tag color="error" icon={<CloseCircleOutlined />}>
                                              不符合
                                            </Tag>
                                          )}
                                          <Text type="secondary">
                                            权重: {(point.point_weight * 100).toFixed(0)}%
                                          </Text>
                                        </>
                                      )}
                                    </Space>
                                    {/* 显示评分说明 */}
                                    {point.comment && (
                                      <Text type="secondary" style={{ fontSize: 12, marginLeft: 24 }}>
                                        {point.comment}
                                      </Text>
                                    )}
                                  </Space>
                                </List.Item>
                              );
                            }}
                            style={{ marginTop: 8 }}
                          />
                        </div>

                        {/* 得分进度条 */}
                        <div>
                          <Text strong>该信息得分：</Text>
                          <Progress
                            percent={compliance}
                            strokeColor={compliance >= 70 ? '#52c41a' : '#faad14'}
                            format={() => `${(msgDetail.message_score * 100).toFixed(1)}分`}
                            style={{ marginTop: 8 }}
                          />
                        </div>
                      </Space>
                    </Panel>
                  );
                })}
              </Collapse>
            ) : (
              <Text type="secondary">暂无信息评估</Text>
            )}
          </Space>
        </Card>
      ))}
    </Space>
  );
};

export default InfoDeliveryEvaluationView;

