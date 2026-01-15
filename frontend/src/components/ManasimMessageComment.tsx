/**
 * ManaSim 消息点评组件
 * 
 * 显示在学员消息下方，默认收起，可展开查看
 */

import React, { useState } from 'react';
import { Typography, Space, Button, Spin, Tooltip } from 'antd';
import { 
  CommentOutlined, 
  DownOutlined, 
  UpOutlined, 
  ReloadOutlined,
  CheckCircleOutlined,
  LoadingOutlined
} from '@ant-design/icons';
import type { ManasimMessageComment as MessageCommentType } from '../types/manasim';

const { Text } = Typography;

interface ManasimMessageCommentProps {
  comment: MessageCommentType | null;
  isGenerating?: boolean;
  isLastUserMessage?: boolean;  // 是否是最后一条学员消息（只有最后一条可重新生成）
  onRegenerate?: () => void;
}

const ManasimMessageComment: React.FC<ManasimMessageCommentProps> = ({
  comment,
  isGenerating = false,
  isLastUserMessage = false,
  onRegenerate,
}) => {
  const [expanded, setExpanded] = useState(false);

  // 没有点评且不在生成中，不显示
  if (!comment && !isGenerating) {
    return null;
  }

  return (
    <div 
      style={{ 
        marginTop: 8,
        padding: '8px 12px',
        background: expanded ? 'rgba(255,255,255,0.15)' : 'rgba(255,255,255,0.08)',
        borderRadius: 8,
        borderLeft: '3px solid rgba(255,255,255,0.6)',
        transition: 'all 0.2s ease',
      }}
    >
      {/* 收起状态：点击展开 */}
      <div 
        onClick={() => !isGenerating && comment && setExpanded(!expanded)}
        style={{ 
          cursor: isGenerating || !comment ? 'default' : 'pointer',
          display: 'flex',
          alignItems: 'center',
          gap: 8,
        }}
      >
        <CommentOutlined style={{ color: '#fff', fontSize: 14 }} />
        
        {isGenerating ? (
          <Space size={6}>
            <LoadingOutlined style={{ color: '#fff', fontSize: 12 }} spin />
            <Text style={{ fontSize: 12, color: 'rgba(255,255,255,0.9)' }}>
              AI 点评中...
            </Text>
          </Space>
        ) : comment ? (
          <>
            <Text style={{ fontSize: 12, color: '#fff', fontWeight: 500 }}>
              💡 AI 点评
            </Text>
            {expanded ? (
              <UpOutlined style={{ fontSize: 10, color: 'rgba(255,255,255,0.7)' }} />
            ) : (
              <DownOutlined style={{ fontSize: 10, color: 'rgba(255,255,255,0.7)' }} />
            )}
          </>
        ) : null}
      </div>

      {/* 展开状态：显示点评内容 */}
      {expanded && comment && (
        <div style={{ marginTop: 10, paddingTop: 8, borderTop: '1px solid rgba(255,255,255,0.2)' }}>
          <Text style={{ fontSize: 13, color: 'rgba(255,255,255,0.95)', lineHeight: 1.7 }}>
            {comment.comment}
          </Text>
          
          {/* 重新生成按钮（仅最后一条学员消息显示） */}
          {isLastUserMessage && onRegenerate && (
            <div style={{ marginTop: 8, textAlign: 'right' }}>
              <Tooltip title="重新生成点评">
                <Button 
                  type="text" 
                  size="small" 
                  icon={<ReloadOutlined />}
                  onClick={(e) => {
                    e.stopPropagation();
                    onRegenerate();
                  }}
                  style={{ fontSize: 11, color: 'rgba(255,255,255,0.7)' }}
                >
                  重新生成
                </Button>
              </Tooltip>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export default ManasimMessageComment;

