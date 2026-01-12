/**
 * ManaSim TMI 状态面板组件
 * 
 * 可视化显示 TMI 三维度状态：
 * - Trust（信任）
 * - Mindset（认知）
 * - Interest（利益）
 * 以及当前 Posture Pattern（姿态模式）
 */

import React from 'react';
import { Card, Tag, Space, Typography, Progress, Tooltip, Divider } from 'antd';
import {
  SafetyCertificateOutlined,  // Trust
  BulbOutlined,               // Mindset
  TrophyOutlined,             // Interest
  UserSwitchOutlined          // Posture
} from '@ant-design/icons';
import type {
  ManasimTMIState,
  TrustLevel,
  MindsetLevel,
  InterestLevel,
  PosturePattern,
  TMIPDefinition
} from '../types/manasim';
import { TMI_LEVEL_LABELS, POSTURE_LABELS } from '../types/manasim';

const { Text } = Typography;

interface ManasimTMIPanelProps {
  tmiState: ManasimTMIState;
  showDetails?: boolean;
  tmipDefinition?: TMIPDefinition | null;  // 场景特化 TMIP 定义
}

// TMI 级别对应的颜色和进度
const TMI_LEVEL_CONFIG: Record<string, { color: string; percent: number; levels: string[] }> = {
  trust: {
    color: '#1890ff',
    percent: 0,
    levels: ['guarded', 'professional', 'safe']
  },
  mindset: {
    color: '#722ed1',
    percent: 0,
    levels: ['burden', 'rationalizing', 'identity_match']
  },
  interest: {
    color: '#52c41a',
    percent: 0,
    levels: ['loss', 'negotiable', 'mastery']
  }
};

// 姿态模式颜色
const POSTURE_COLORS: Record<PosturePattern, string> = {
  polite_wall: '#f5222d',
  the_trap: '#fa8c16',
  the_haggle: '#faad14',
  active_ownership: '#52c41a'
};

// 计算级别百分比
const getLevelPercent = (dimension: string, level: string): number => {
  const config = TMI_LEVEL_CONFIG[dimension];
  if (!config) return 0;
  const index = config.levels.indexOf(level);
  if (index === -1) return 0;
  return ((index + 1) / config.levels.length) * 100;
};

// 获取级别颜色
const getLevelColor = (dimension: string, level: string): string => {
  const config = TMI_LEVEL_CONFIG[dimension];
  if (!config) return '#d9d9d9';
  const index = config.levels.indexOf(level);
  if (index === 0) return '#f5222d';
  if (index === 1) return '#faad14';
  return '#52c41a';
};

const ManasimTMIPanel: React.FC<ManasimTMIPanelProps> = ({
  tmiState,
  showDetails = true,
  tmipDefinition
}) => {
  // 从 TMIP 定义获取维度的 levels
  const getDimensionLevels = (dimension: string): string[] => {
    if (tmipDefinition) {
      const dim = tmipDefinition[dimension as keyof TMIPDefinition];
      if (dim && typeof dim === 'object' && 'levels' in dim && Array.isArray(dim.levels)) {
        return dim.levels.map((l: any) => l.label);
      }
    }
    return TMI_LEVEL_CONFIG[dimension]?.levels || [];
  };

  // 从 TMIP 定义获取级别的简短标签（用于 Tag 显示）
  const getLevelLabelDynamic = (dimension: string, level: string): string => {
    // 1. 如果有 TMIP，优先从 TMIP 获取
    if (tmipDefinition) {
      const dim = tmipDefinition[dimension as keyof TMIPDefinition];
      if (dim && typeof dim === 'object' && 'levels' in dim && Array.isArray(dim.levels)) {
        const found = dim.levels.find((l: any) => l.label === level);
        if (found && found.description) {
          // 提取"——"前面的简短部分
          const shortPart = found.description.split('——')[0];
          if (shortPart && shortPart.length <= 15) {
            return shortPart;
          }
          // 如果太长，截取前 10 个字符
          return found.description.substring(0, 10) + '...';
        }
      }
    }
    
    // 2. Fallback: 使用默认的简短中文标签
    const defaultLabel = TMI_LEVEL_LABELS[dimension]?.[level];
    if (defaultLabel) return defaultLabel;
    
    // 3. 最后 fallback: 直接显示 level 值
    return level;
  };

  // 从 TMIP 定义获取级别的完整描述
  const getLevelDescriptionDynamic = (dimension: string, level: string): string => {
    if (tmipDefinition) {
      const dim = tmipDefinition[dimension as keyof TMIPDefinition];
      if (dim && typeof dim === 'object' && 'levels' in dim && Array.isArray(dim.levels)) {
        const found = dim.levels.find((l: any) => l.label === level);
        if (found && found.description) {
          return found.description;
        }
      }
    }
    return '';
  };

  // 动态计算级别百分比（基于 TMIP levels）
  const getDynamicLevelPercent = (dimension: string, level: string): number => {
    const levels = getDimensionLevels(dimension);
    if (levels.length === 0) return 50;
    const index = levels.indexOf(level);
    if (index === -1) return 50; // 未知级别显示中间
    return ((index + 1) / levels.length) * 100;
  };

  // 动态获取级别颜色（基于 TMIP levels 的位置）
  const getDynamicLevelColor = (dimension: string, level: string): string => {
    const levels = getDimensionLevels(dimension);
    if (levels.length === 0) return '#faad14'; // 默认黄色
    const index = levels.indexOf(level);
    if (index === -1) return '#faad14'; // 未知级别黄色
    
    // 根据在 levels 中的位置分配颜色
    const ratio = index / (levels.length - 1);
    if (ratio <= 0.33) return '#f5222d';  // 低：红色
    if (ratio <= 0.66) return '#faad14';  // 中：黄色
    return '#52c41a';  // 高：绿色
  };

  // 渲染单个 TMI 维度
  const renderDimension = (
    dimension: 'trust' | 'mindset' | 'interest',
    icon: React.ReactNode,
    label: string
  ) => {
    const state = tmiState[dimension];
    const shortLabel = getLevelLabelDynamic(dimension, state.level);  // 简短标签
    const fullDescription = getLevelDescriptionDynamic(dimension, state.level);  // 完整描述
    const percent = getDynamicLevelPercent(dimension, state.level);
    const color = getDynamicLevelColor(dimension, state.level);  // 使用动态颜色

    // 过滤掉调试信息，只显示有意义的 reason
    const isDebugReason = (reason: string) => {
      if (!reason) return true;
      return reason.startsWith('初始状态:') || 
             reason === '从历史状态推断' ||
             reason.startsWith('初始状态：');
    };
    const shouldShowReason = state.reason && !isDebugReason(state.reason);

    return (
      <div style={{ marginBottom: 16 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4, flexWrap: 'nowrap' }}>
          {icon}
          <Text strong style={{ whiteSpace: 'nowrap' }}>{label}</Text>
          <Tag color={color} style={{ margin: 0 }}>{shortLabel}</Tag>
        </div>
        <Progress
          percent={percent}
          size="small"
          strokeColor={color}
          showInfo={false}
        />
        {showDetails && fullDescription && (
          <Text type="secondary" style={{ fontSize: 12, display: 'block', marginTop: 4 }}>
            📖 {fullDescription}
          </Text>
        )}
        {showDetails && shouldShowReason && (
          <Text type="secondary" style={{ fontSize: 12, display: 'block', marginTop: 2 }}>
            💬 {state.reason}
          </Text>
        )}
      </div>
    );
  };

  // 渲染姿态模式
  const renderPosture = () => {
    const { pattern, behavior_guide } = tmiState.current_posture;
    
    // 动态获取姿态标签：优先从 TMIP 定义获取，否则使用默认标签
    const getPostureLabel = (): string => {
      if (tmipDefinition?.posture_patterns?.patterns) {
        const found = tmipDefinition.posture_patterns.patterns.find(
          (p: any) => p.name === pattern
        );
        if (found) {
          return found.name;  // 使用场景定义的姿态名
        }
      }
      return POSTURE_LABELS[pattern] || pattern;
    };
    
    // 动态获取姿态颜色：根据在 posture_patterns 中的位置
    const getPostureColor = (): string => {
      if (tmipDefinition?.posture_patterns?.patterns) {
        const patterns = tmipDefinition.posture_patterns.patterns;
        const index = patterns.findIndex((p: any) => p.name === pattern);
        if (index !== -1) {
          // 根据位置分配颜色（低→高：红→黄→绿）
          const ratio = index / (patterns.length - 1);
          if (ratio <= 0.33) return '#f5222d';
          if (ratio <= 0.66) return '#faad14';
          return '#52c41a';
        }
      }
      return POSTURE_COLORS[pattern] || '#d9d9d9';
    };
    
    const postureLabel = getPostureLabel();
    const postureColor = getPostureColor();

    return (
      <div>
        <Space style={{ marginBottom: 8 }}>
          <UserSwitchOutlined />
          <Text strong>当前姿态模式</Text>
        </Space>
        <div>
          <Tag color={postureColor} style={{ fontSize: 14, padding: '4px 12px' }}>
            {postureLabel}
          </Tag>
        </div>
        {showDetails && behavior_guide && (
          <Tooltip title={behavior_guide}>
            <Text
              type="secondary"
              style={{
                fontSize: 12,
                display: 'block',
                marginTop: 8,
                cursor: 'help'
              }}
              ellipsis
            >
              💡 {behavior_guide}
            </Text>
          </Tooltip>
        )}
      </div>
    );
  };

  return (
    <Card
      size="small"
      title={
        <Space>
          <span>TMI 认知状态</span>
          <Tooltip title="Trust-Mindset-Interest 三维度状态模型">
            <Tag color="purple" style={{ cursor: 'help' }}>TMI</Tag>
          </Tooltip>
        </Space>
      }
      style={{ marginBottom: 16 }}
    >
      {/* TMI 三维度 */}
      {renderDimension(
        'trust',
        <SafetyCertificateOutlined style={{ color: '#1890ff' }} />,
        'Trust 信任'
      )}
      {renderDimension(
        'mindset',
        <BulbOutlined style={{ color: '#722ed1' }} />,
        'Mindset 认知'
      )}
      {renderDimension(
        'interest',
        <TrophyOutlined style={{ color: '#52c41a' }} />,
        'Interest 利益'
      )}

      <Divider style={{ margin: '12px 0' }} />

      {/* 姿态模式 */}
      {renderPosture()}

      {/* 累积信息 */}
      {tmiState.history_info.length > 0 && (
        <>
          <Divider style={{ margin: '12px 0' }} />
          <div>
            <Text strong>对话中记录的信息 ({tmiState.history_info.length}):</Text>
            <ul style={{ margin: '4px 0', paddingLeft: 20, maxHeight: 100, overflowY: 'auto' }}>
              {tmiState.history_info.map((info, i) => (
                <li key={i}>
                  <Text type="secondary" style={{ fontSize: 12 }}>{info}</Text>
                </li>
              ))}
            </ul>
          </div>
        </>
      )}
    </Card>
  );
};

export default ManasimTMIPanel;

