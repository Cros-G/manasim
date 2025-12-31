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
  StarOutlined,
  BulbOutlined
} from '@ant-design/icons';
import type {
  GeneralEvaluation,
  SectionEvaluationResult
} from '../types/evaluation';

const { Title, Text, Paragraph } = Typography;
const { Panel } = Collapse;

interface GeneralEvaluationViewProps {
  evaluation: GeneralEvaluation;
}

// 环节类型中文映射
const SECTION_TYPE_LABELS: Record<string, string> = {
  // 经典版
  opening: '开场',
  probing: '探询',
  info_delivery: '信息传递',
  objection_handling: '异议处理',
  closing: '收尾',
  other: '其他',
  // H版
  emotional_containment: '情绪承接',
  issue_framing: '事实对齐',
  option_offering: '选项呈现',
  boundary_escalation: '边界管理',
  closure_documentation: '结束记录'
};

const GeneralEvaluationView: React.FC<GeneralEvaluationViewProps> = ({
  evaluation
}) => {
  return (
    <Space direction="vertical" style={{ width: '100%' }} size="large">
      {/* 总体得分 */}
      <Card size="small" style={{ background: '#f6ffed' }}>
        <Space direction="vertical" style={{ width: '100%' }}>
          <Text strong>其他环节总得分</Text>
          <Progress
            percent={evaluation.weighted_score * 100}
            strokeColor="#52c41a"
            format={(percent) => `${percent?.toFixed(1)}分`}
          />
          <Text type="secondary">
            权重：{(evaluation.total_weight * 100).toFixed(0)}%
          </Text>
        </Space>
      </Card>

      {/* 各环节评估 */}
      {evaluation.sections.map((section, sectionIndex) => {
        const metCount = section.scoring_points_met?.filter((p) => p.is_met).length || 0;
        const totalCount = section.scoring_points_met?.length || 0;
        const compliance = totalCount > 0 ? (metCount / totalCount) * 100 : 0;

        return (
          <Card
            key={section.section_id}
            title={
              <Space>
                <Tag color="green">
                  {SECTION_TYPE_LABELS[section.section_type] || section.section_type}
                </Tag>
                <Text strong>{section.section_name}</Text>
              </Space>
            }
            size="small"
          >
            <Space direction="vertical" style={{ width: '100%' }} size="middle">
              {/* 环节得分 */}
              <Space>
                <Text>环节得分：</Text>
                <Tag color="green">
                  {(section.section_score * 100).toFixed(1)}分
                </Tag>
                <Text type="secondary">
                  (权重: {(section.section_weight * 100).toFixed(0)}%)
                </Text>
              </Space>

              <Divider style={{ margin: '8px 0' }} />

              {/* 评分要点详情（档位评分系统） */}
              {section.scoring_points_met && section.scoring_points_met.length > 0 && (
                <div>
                  <Text strong>评分要点：</Text>
                  <List
                    size="small"
                    dataSource={section.scoring_points_met}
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
              )}

              {/* 得分进度条 */}
              <div>
                <Text strong>要点达成率：</Text>
                <Progress
                  percent={compliance}
                  strokeColor={compliance >= 70 ? '#52c41a' : '#faad14'}
                  format={() => `${metCount}/${totalCount}`}
                  style={{ marginTop: 8 }}
                />
              </div>

              {/* 综合评价 */}
              {section.comprehensive_review && (
                <Alert
                  message="综合评价"
                  description={section.comprehensive_review}
                  type="info"
                  showIcon
                  icon={<StarOutlined />}
                />
              )}

              {/* 优势表现 */}
              {section.strengths && section.strengths.length > 0 && (
                <div>
                  <Text strong style={{ color: '#52c41a' }}>
                    <CheckCircleOutlined /> 优势表现：
                  </Text>
                  <List
                    size="small"
                    dataSource={section.strengths}
                    renderItem={(strength) => (
                      <List.Item>
                        <Text style={{ color: '#52c41a' }}>• {strength}</Text>
                      </List.Item>
                    )}
                    style={{ marginTop: 8, paddingLeft: 16 }}
                  />
                </div>
              )}

              {/* 改进建议 */}
              {section.improvements && section.improvements.length > 0 && (
                <div>
                  <Text strong style={{ color: '#faad14' }}>
                    <BulbOutlined /> 改进建议：
                  </Text>
                  <List
                    size="small"
                    dataSource={section.improvements}
                    renderItem={(improvement) => (
                      <List.Item>
                        <Text style={{ color: '#faad14' }}>• {improvement}</Text>
                      </List.Item>
                    )}
                    style={{ marginTop: 8, paddingLeft: 16 }}
                  />
                </div>
              )}
            </Space>
          </Card>
        );
      })}
    </Space>
  );
};

export default GeneralEvaluationView;







