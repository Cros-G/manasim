import React from 'react';
import { 
  Card, 
  Spin, 
  Alert, 
  Button, 
  Tag, 
  Typography, 
  Space,
  Divider,
  Empty
} from 'antd';
import { 
  ReloadOutlined, 
  CheckCircleOutlined, 
  ExclamationCircleOutlined,
  LoadingOutlined
} from '@ant-design/icons';

const { Title, Text, Paragraph } = Typography;

// 剧本信息接口定义
interface ScriptConcernPoint {
  id: string;
  concern: string;
  reason: string;
  interestPoint: string;
}

interface ScriptKeyObjection {
  id: string;
  objection: string;
  solutionPath: string;
  linkedTo: string[];
}

interface ScriptInfo {
  concernPoints: ScriptConcernPoint[];
  keyObjections: ScriptKeyObjection[];
}

interface ScriptInfoPanelProps {
  scriptInfo?: ScriptInfo;
  scriptStatus?: 'pending' | 'generating' | 'completed' | 'failed';
  scriptGeneratedAt?: Date;
  onRegenerate?: () => void;
  loading?: boolean;
  variant?: 'classic' | 'h';  // 场景版本
}

const ScriptInfoPanel: React.FC<ScriptInfoPanelProps> = ({
  scriptInfo,
  scriptStatus = 'pending',
  scriptGeneratedAt,
  onRegenerate,
  loading = false,
  variant = 'classic'
}) => {
  // 根据版本显示不同的标签
  const isH = variant === 'h';
  const concernLabel = isH ? '核心诉求' : '客户关注点';
  const objectionLabel = isH ? '升级话术' : '关键异议';
  const concernIcon = isH ? '🎯' : '📋';
  const objectionIcon = isH ? '⚡' : '🚫';
  const concernFieldLabel = isH ? '诉求内容' : '关注点';
  const objectionFieldLabel = isH ? '话术内容' : '异议';
  const solutionLabel = isH ? '应对策略' : '解决方案';
  
  // 渲染状态指示器
  const renderStatusIndicator = () => {
    switch (scriptStatus) {
      case 'generating':
        return (
          <div style={{ textAlign: 'center', padding: '40px 20px' }}>
            <Spin 
              size="large" 
              indicator={<LoadingOutlined style={{ fontSize: 24 }} spin />}
            />
            <div style={{ marginTop: 16, fontSize: '16px', color: '#1890ff' }}>
              剧本生成中，请稍候...
            </div>
            <div style={{ marginTop: 8, fontSize: '12px', color: '#666' }}>
              AI正在分析场景信息并生成客户心理剧本
            </div>
          </div>
        );
      
      case 'failed':
        return (
          <Alert
            message="剧本生成失败"
            description="AI调用失败或返回格式错误，请检查网络连接和API配置后重试"
            type="error"
            showIcon
            action={
              <Button 
                size="small" 
                icon={<ReloadOutlined />}
                onClick={onRegenerate}
                loading={loading}
              >
                重新生成
              </Button>
            }
          />
        );
      
      case 'pending':
        return (
          <Empty
            image={Empty.PRESENTED_IMAGE_SIMPLE}
            description="暂无剧本信息"
          >
            <Button 
              type="primary" 
              icon={<ReloadOutlined />}
              onClick={onRegenerate}
              loading={loading}
            >
              生成剧本
            </Button>
          </Empty>
        );
      
      case 'completed':
        return null; // 显示实际内容
      
      default:
        return null;
    }
  };

  // 如果不是completed状态，显示状态指示器
  if (scriptStatus !== 'completed' || !scriptInfo) {
    return (
      <Card 
        title="剧本信息" 
        style={{ height: '100%', display: 'flex', flexDirection: 'column' }}
        bodyStyle={{ flex: 1, overflow: 'hidden' }}
        extra={
          scriptStatus === 'completed' && (
            <Button 
              size="small" 
              icon={<ReloadOutlined />}
              onClick={onRegenerate}
              loading={loading}
            >
              重新生成
            </Button>
          )
        }
      >
        <div style={{ height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          {renderStatusIndicator()}
        </div>
      </Card>
    );
  }

  // 渲染完整的剧本信息
  return (
    <Card 
      title={
        <Space>
          <CheckCircleOutlined style={{ color: '#52c41a' }} />
          剧本信息
        </Space>
      }
      style={{ height: '100%', display: 'flex', flexDirection: 'column' }}
      bodyStyle={{ flex: 1, overflow: 'hidden', padding: '16px' }}
      extra={
        <Space>
          {scriptGeneratedAt && (
            <Text type="secondary" style={{ fontSize: '12px' }}>
              {new Date(scriptGeneratedAt).toLocaleString()}
            </Text>
          )}
          <Button 
            size="small" 
            icon={<ReloadOutlined />}
            onClick={onRegenerate}
            loading={loading}
          >
            重新生成
          </Button>
        </Space>
      }
    >
      <div style={{ height: '100%', overflowY: 'auto' }}>
        {/* 客户关注点 / 核心诉求 */}
        <div style={{ marginBottom: 24 }}>
          <Title level={5} style={{ marginBottom: 12 }}>
            <span style={{ color: isH ? '#fa8c16' : '#1890ff' }}>{concernIcon}</span> {concernLabel}
            <Tag color={isH ? 'orange' : 'blue'} style={{ marginLeft: 8 }}>
              {scriptInfo.concernPoints?.length || 0}个
            </Tag>
            {isH && <Tag color="volcano" style={{ marginLeft: 4 }}>H版</Tag>}
          </Title>
          
          {scriptInfo.concernPoints && scriptInfo.concernPoints.length > 0 ? (
            <Space direction="vertical" style={{ width: '100%' }} size="middle">
              {scriptInfo.concernPoints.map((point, index) => (
                <Card 
                  key={point.id} 
                  size="small" 
                  style={{ backgroundColor: isH ? '#fff7e6' : '#f8f9ff' }}
                >
                  <div style={{ marginBottom: 8 }}>
                    <Tag color={isH ? 'orange' : 'blue'}>{point.id}</Tag>
                    <Text strong>{point.concern}</Text>
                  </div>
                  
                  <div style={{ marginBottom: 8 }}>
                    <Text type="secondary" style={{ fontSize: '12px' }}>{isH ? '诉求原因：' : '关注原因：'}</Text>
                    <Paragraph 
                      style={{ margin: 0, fontSize: '13px', color: '#666' }}
                    >
                      {point.reason}
                    </Paragraph>
                  </div>
                  
                  {point.interestPoint && (
                    <div>
                      <Text type="secondary" style={{ fontSize: '12px' }}>{isH ? '备注：' : '兴趣点：'}</Text>
                      <Paragraph 
                        style={{ margin: 0, fontSize: '13px', color: '#333' }}
                      >
                        {point.interestPoint}
                      </Paragraph>
                    </div>
                  )}
                </Card>
              ))}
            </Space>
          ) : (
            <Empty description={`暂无${concernLabel}信息`} />
          )}
        </div>

        <Divider />

        {/* 关键异议 / 升级话术 */}
        <div>
          <Title level={5} style={{ marginBottom: 12 }}>
            <span style={{ color: '#ff7875' }}>{objectionIcon}</span> {objectionLabel}
            <Tag color="red" style={{ marginLeft: 8 }}>
              {scriptInfo.keyObjections?.length || 0}个
            </Tag>
          </Title>
          
          {scriptInfo.keyObjections && scriptInfo.keyObjections.length > 0 ? (
            <Space direction="vertical" style={{ width: '100%' }} size="middle">
              {scriptInfo.keyObjections.map((objection, index) => (
                <Card 
                  key={objection.id} 
                  size="small" 
                  style={{ backgroundColor: isH ? '#fff1f0' : '#fff2f0' }}
                >
                  <div style={{ marginBottom: 8 }}>
                    <Tag color="red">{objection.id}</Tag>
                    <Text strong>{objection.objection}</Text>
                  </div>
                  
                  {objection.solutionPath && (
                    <div style={{ marginBottom: 8 }}>
                      <Text type="secondary" style={{ fontSize: '12px' }}>{solutionLabel}：</Text>
                      <Paragraph 
                        style={{ margin: 0, fontSize: '13px', color: '#52c41a' }}
                      >
                        {objection.solutionPath}
                      </Paragraph>
                    </div>
                  )}
                  
                  {!isH && objection.linkedTo && objection.linkedTo.length > 0 && (
                    <div>
                      <Text type="secondary" style={{ fontSize: '12px' }}>关联关注点：</Text>
                      <div style={{ marginTop: 4 }}>
                        {objection.linkedTo.map(linkId => (
                          <Tag key={linkId} color="blue" style={{ fontSize: '11px' }}>
                            {linkId}
                          </Tag>
                        ))}
                      </div>
                    </div>
                  )}
                </Card>
              ))}
            </Space>
          ) : (
            <Empty description={`暂无${objectionLabel}信息`} />
          )}
        </div>
      </div>
    </Card>
  );
};

export default ScriptInfoPanel;
