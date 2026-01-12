/**
 * ManaSim 数值式 TMI 状态面板组件
 * 
 * 显示 T/M/I 三个维度的 1-5 分值
 */

import React from 'react';
import { Card, Space, Typography, Progress, Tag } from 'antd';
import {
  SafetyCertificateOutlined,  // Trust
  BulbOutlined,               // Mindset
  TrophyOutlined,             // Interest
} from '@ant-design/icons';
import type { NumericTMIState } from '../types/manasim';

const { Text } = Typography;

interface ManasimNumericTMIPanelProps {
  tmiState: NumericTMIState;
  reasons?: { trust: string; mindset: string; interest: string } | null;
  showDetails?: boolean;
}

// 根据分数返回颜色
const getScoreColor = (score: number): string => {
  if (score <= 1) return '#f5222d';
  if (score <= 2) return '#fa541c';
  if (score <= 3) return '#faad14';
  if (score <= 4) return '#52c41a';
  return '#13c2c2';
};

// 根据分数返回状态描述
const getScoreDescription = (dimension: string, score: number): string => {
  const descriptions: Record<string, Record<number, string>> = {
    trust: {
      1: '高度戒备',
      2: '持怀疑态度',
      3: '中立观望',
      4: '基本信任',
      5: '完全信任'
    },
    mindset: {
      1: '强烈抗拒',
      2: '视为负担',
      3: '勉强接受',
      4: '积极面对',
      5: '主动投入'
    },
    interest: {
      1: '完全无利益',
      2: '利益较低',
      3: '利益一般',
      4: '利益较高',
      5: '利益充分'
    }
  };
  return descriptions[dimension]?.[score] || '';
};

const ManasimNumericTMIPanel: React.FC<ManasimNumericTMIPanelProps> = ({
  tmiState,
  reasons,
  showDetails = true
}) => {
  const dimensions = [
    { key: 'trust' as const, label: 'Trust（信任）', icon: <SafetyCertificateOutlined />, score: tmiState.trust },
    { key: 'mindset' as const, label: 'Mindset（认知）', icon: <BulbOutlined />, score: tmiState.mindset },
    { key: 'interest' as const, label: 'Interest（利益）', icon: <TrophyOutlined />, score: tmiState.interest },
  ];

  return (
    <Card 
      size="small" 
      title={
        <Space>
          <Text strong style={{ fontSize: 13 }}>TMI 心理状态</Text>
          <Tag color="purple" style={{ fontSize: 10 }}>数值式</Tag>
        </Space>
      }
      styles={{ body: { padding: '12px 16px' } }}
    >
      <Space direction="vertical" style={{ width: '100%' }} size="middle">
        {dimensions.map(dim => (
          <div key={dim.key}>
            <div style={{ display: 'flex', alignItems: 'center', marginBottom: 4 }}>
              <span style={{ marginRight: 8, color: getScoreColor(dim.score) }}>
                {dim.icon}
              </span>
              <Text style={{ fontSize: 12, flex: 1 }}>{dim.label}</Text>
              <Tag color={getScoreColor(dim.score)} style={{ marginLeft: 8 }}>
                {dim.score} 分
              </Tag>
            </div>
            <Progress 
              percent={dim.score * 20} 
              strokeColor={getScoreColor(dim.score)}
              showInfo={false}
              size="small"
            />
            {showDetails && (
              <Text type="secondary" style={{ fontSize: 11 }}>
                {/* 🔥 优先显示动态 reason，没有则使用默认描述 */}
                {reasons?.[dim.key] || getScoreDescription(dim.key, dim.score)}
              </Text>
            )}
          </div>
        ))}
      </Space>
    </Card>
  );
};

export default ManasimNumericTMIPanel;

