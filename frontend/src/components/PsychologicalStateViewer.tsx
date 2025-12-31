import React from 'react';
import { Card, Tag, Progress, Spin, Empty, Collapse, Typography, Space } from 'antd';
import { 
  BulbOutlined, 
  LoadingOutlined, 
  TrophyOutlined, 
  ClockCircleOutlined,
  HeartOutlined,
  ExclamationCircleOutlined,
  CheckCircleOutlined,
  UserOutlined
} from '@ant-design/icons';
import { 
  PsychologicalStateViewerProps, 
  PsychologicalState,
  CustomerState,
  ConcernPoint,
  KeyObjection,
  ProgressStatus
} from '../types/psychological';

const { Panel } = Collapse;
const { Text } = Typography;

/**
 * 心理状态查看器组件 - 支持新的客户状态结构
 * Linus风格：简洁、功能明确、用户友好
 */
const PsychologicalStateViewer: React.FC<PsychologicalStateViewerProps> = ({
  currentState,
  progressStatus,
  isLoading = false,
  className = ''
}) => {

  // 检测是否为新格式的心理状态
  // 优先检查新的 stage 对象，兼容旧的 currentStage
  const isNewFormat = (currentState?.stage || currentState?.currentStage) && currentState?.customerState;

  // 获取阶段感的颜色和进度（支持 classic 和 h 两种版本）
  const getStageInfo = (stage: string) => {
    const stageMap: Record<string, { color: string; progress: number; name: string }> = {
      // Classic 版（销售场景）
      'opening': { color: '#1890ff', progress: 20, name: '开场阶段' },
      'probing': { color: '#52c41a', progress: 40, name: '探寻顾虑' },
      'demonstrating': { color: '#faad14', progress: 60, name: '呈现价值' },
      'value_demonstration': { color: '#faad14', progress: 60, name: '呈现价值' },
      'objection handling': { color: '#ff7875', progress: 80, name: '化解异议' },
      'objection_handling': { color: '#ff7875', progress: 80, name: '化解异议' },
      'closing': { color: '#722ed1', progress: 95, name: '收尾阶段' },
      'ending': { color: '#8c8c8c', progress: 100, name: '对话结束' },
      // H 版（投诉/骚扰应对）
      'emotional_containment': { color: '#ff4d4f', progress: 20, name: '情绪承接' },
      'issue_framing': { color: '#fa8c16', progress: 40, name: '事实对齐' },
      'option_offering': { color: '#52c41a', progress: 60, name: '选项呈现' },
      'boundary_escalation': { color: '#722ed1', progress: 80, name: '边界管理' },
      'closure_documentation': { color: '#8c8c8c', progress: 100, name: '结束记录' }
    };
    return stageMap[stage] || { color: '#d9d9d9', progress: 0, name: '未知阶段' };
  };

  // 检测是否为 H 版（投诉/骚扰应对场景）
  const isHVariant = (state: PsychologicalState): boolean => {
    const currentStage = state.stage?.currentStage || state.currentStage;
    const hStages = ['emotional_containment', 'issue_framing', 'option_offering', 'boundary_escalation', 'closure_documentation'];
    if (currentStage && hStages.includes(currentStage)) return true;
    // 也可以通过字段判断
    const customerState = state.customerState as any;
    return !!(customerState?.anger || customerState?.demands || customerState?.escalations);
  };

  // 获取关注点状态的中文和颜色
  const getConcernStatusInfo = (status: string): { label: string; color: string } => {
    const statusMap: Record<string, { label: string; color: string }> = {
      'dormant': { label: '休眠中', color: 'default' },
      'activated': { label: '已激活', color: 'blue' },
      'in-depth': { label: '深入中', color: 'green' },
      'stalled': { label: '已停滞', color: 'orange' },
      'concluded': { label: '已闭环', color: 'purple' }
    };
    return statusMap[status] || { label: '未知', color: 'default' };
  };

  // 获取异议状态的中文和颜色（Classic 版）
  const getObjectionStatusInfo = (status: string): { label: string; color: string } => {
    const statusMap: Record<string, { label: string; color: string }> = {
      'unvoiced': { label: '尚未提出', color: 'default' },
      'voiced': { label: '已提出', color: 'red' },
      'mitigated': { label: '已缓解', color: 'orange' },
      'resolved': { label: '已解决', color: 'green' },
      'reinforced': { label: '强化', color: 'volcano' }
    };
    return statusMap[status] || { label: '未知', color: 'default' };
  };

  // H 版：获取诉求状态的中文和颜色
  const getDemandStatusInfo = (status: string): { label: string; color: string } => {
    const statusMap: Record<string, { label: string; color: string }> = {
      'unmet': { label: '未满足', color: 'red' },
      'partially_met': { label: '部分满足', color: 'orange' },
      'met': { label: '已满足', color: 'green' },
      'escalated': { label: '升级处理', color: 'purple' }
    };
    return statusMap[status] || { label: '未知', color: 'default' };
  };

  // H 版：获取升级话术状态的中文和颜色
  const getEscalationStatusInfo = (status: string): { label: string; color: string } => {
    const statusMap: Record<string, { label: string; color: string }> = {
      'unvoiced': { label: '未使用', color: 'default' },  // 初始状态
      'used': { label: '已使用', color: 'red' },
      'countered': { label: '被反驳', color: 'orange' },
      'defused': { label: '已化解', color: 'green' }
    };
    return statusMap[status] || { label: '未知', color: 'default' };
  };

  // 获取承诺意愿的颜色
  const getWillingnessColor = (status: string): string => {
    const colorMap: Record<string, string> = {
      'resistant': '#ff4d4f',    // 抗拒的
      'passive': '#d9d9d9',      // 被动的
      'considering': '#faad14',  // 考虑的
      'intending': '#52c41a',    // 有意的
      '': '#f0f0f0'             // 空值
    };
    return colorMap[status] || '#d9d9d9';
  };

  // 渲染新格式的心理状态（自动区分 classic 和 h 版）
  const renderNewFormatState = (state: PsychologicalState) => {
    const customerState = state.customerState as any;  // 使用 any 来兼容两种版本
    // 优先使用新的 stage.currentStage，兼容旧的 currentStage
    const currentStage = state.stage?.currentStage || state.currentStage;
    const whyCurrentStage = state.stage?.why_current_stage;
    let principles = state.stage?.principles;
    
    // 确保principles是字符串（AI可能返回对象）
    if (principles && typeof principles !== 'string') {
      console.warn('⚠️  前端检测到principles不是字符串，转换中:', typeof principles);
      if (typeof principles === 'object') {
        const principlesObj = principles as any;
        const parts: string[] = [];
        
        if (principlesObj['对方行为']) parts.push(`对方行为: ${principlesObj['对方行为']}`);
        if (principlesObj['你的定位']) parts.push(`你的定位: ${principlesObj['你的定位']}`);
        if (principlesObj['你的典型反应']) parts.push(`你的典型反应: ${principlesObj['你的典型反应']}`);
        if (principlesObj['你的行为约束']) parts.push(`你的行为约束: ${principlesObj['你的行为约束']}`);
        
        principles = parts.join('; ') || JSON.stringify(principlesObj);
        console.log('✅ 前端转换后的principles:', principles);
      } else {
        principles = String(principles);
      }
    }
    
    // 安全性检查
    if (!customerState || !currentStage) {
      console.warn('新格式心理状态数据不完整:', { customerState: !!customerState, currentStage: !!currentStage });
      return <Empty description="心理状态数据不完整" image={Empty.PRESENTED_IMAGE_SIMPLE} />;
    }
    
    const stageInfo = getStageInfo(currentStage);
    const isH = isHVariant(state);

    return (
      <Collapse ghost size="small" defaultActiveKey={['stage', isH ? 'anger' : 'trust', isH ? 'demands' : 'concerns']}>
        {/* 当前阶段感 */}
        <Panel 
          header={
            <Space>
              <TrophyOutlined style={{ color: stageInfo.color }} />
              <Text strong>当前阶段感</Text>
              <Tag color={stageInfo.color}>{stageInfo.name}</Tag>
              {isH && <Tag color="volcano">H版</Tag>}
            </Space>
          }
          key="stage"
          style={{ backgroundColor: '#f0f9ff' }}
        >
          <Progress 
            percent={stageInfo.progress} 
            strokeColor={stageInfo.color}
            size="small"
            format={() => `${stageInfo.name} (${stageInfo.progress}%)`}
          />
          {whyCurrentStage && (
            <div style={{ marginTop: '12px', padding: '8px', backgroundColor: '#e6f7ff', borderRadius: '4px', borderLeft: '3px solid #1890ff' }}>
              <Text type="secondary" style={{ fontSize: '12px' }}>
                <strong>阶段判断：</strong>{whyCurrentStage}
              </Text>
            </div>
          )}
          {principles && (
            <div style={{ marginTop: '12px', padding: '8px', backgroundColor: '#fff7e6', borderRadius: '4px', borderLeft: '3px solid #faad14' }}>
              <Text type="secondary" style={{ fontSize: '12px' }}>
                <strong>行为原则：</strong>{principles}
              </Text>
            </div>
          )}
        </Panel>

        {/* ========== H 版：愤怒程度 ========== */}
        {isH && customerState.anger && (
          <Panel 
            header={
              <Space>
                <HeartOutlined style={{ color: '#ff4d4f' }} />
                <Text strong>愤怒程度</Text>
                <Tag color={(customerState.anger?.score || 0) > 3 ? 'red' : (customerState.anger?.score || 0) > 2 ? 'orange' : 'green'}>
                  {customerState.anger?.score || 0}/5
                </Tag>
              </Space>
            }
            key="anger"
          >
            <div style={{ marginBottom: '12px' }}>
              <Progress 
                percent={(customerState.anger?.score || 0) * 20} 
                strokeColor={{
                  '0%': '#52c41a',
                  '50%': '#faad14',
                  '100%': '#ff4d4f',
                }}
                size="small"
              />
            </div>
            {customerState.anger?.progressSummary && (
              <Text type="secondary">{customerState.anger.progressSummary}</Text>
            )}
          </Panel>
        )}

        {/* ========== H 版：核心诉求 ========== */}
        {isH && (customerState.demands?.length || 0) > 0 && (
          <Panel 
            header={
              <Space>
                <ExclamationCircleOutlined style={{ color: '#fa8c16' }} />
                <Text strong>核心诉求</Text>
                <Tag>{customerState.demands?.length || 0}个诉求</Tag>
              </Space>
            }
            key="demands"
          >
            {(customerState.demands || []).map((demand: any) => {
              const statusInfo = getDemandStatusInfo(demand.status);
              return (
                <div key={demand.id} style={{ marginBottom: '12px', padding: '8px', backgroundColor: '#fff7e6', borderRadius: '4px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', marginBottom: '8px' }}>
                    <Tag style={{ marginRight: '8px' }}>
                      {demand.id}
                    </Tag>
                    <Tag color={statusInfo.color} style={{ marginRight: '8px' }}>
                      {statusInfo.label}
                    </Tag>
                    <Text strong style={{ flex: 1 }}>{demand.demand}</Text>
                  </div>
                  {demand.progressSummary && (
                    <Text type="secondary" style={{ fontSize: '12px' }}>
                      {demand.progressSummary}
                    </Text>
                  )}
                </div>
              );
            })}
          </Panel>
        )}

        {/* ========== H 版：升级话术 ========== */}
        {isH && (customerState.escalations?.length || 0) > 0 && (
          <Panel 
            header={
              <Space>
                <ExclamationCircleOutlined style={{ color: '#ff4d4f' }} />
                <Text strong>升级话术</Text>
                <Tag>{customerState.escalations?.length || 0}个</Tag>
              </Space>
            }
            key="escalations"
          >
            {(customerState.escalations || []).map((escalation: any) => {
              const statusInfo = getEscalationStatusInfo(escalation.status);
              return (
                <div key={escalation.id} style={{ marginBottom: '12px', padding: '8px', backgroundColor: '#fff2f0', borderRadius: '4px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', marginBottom: '8px' }}>
                    <Tag style={{ marginRight: '8px' }}>
                      {escalation.id}
                    </Tag>
                    <Tag color={statusInfo.color} style={{ marginRight: '8px' }}>
                      {statusInfo.label}
                    </Tag>
                    <Text strong style={{ flex: 1 }}>{escalation.tactic}</Text>
                  </div>
                  {escalation.progressSummary && (
                    <Text type="secondary" style={{ fontSize: '12px' }}>
                      {escalation.progressSummary}
                    </Text>
                  )}
                </div>
              );
            })}
          </Panel>
        )}

        {/* ========== Classic 版：信任状态 ========== */}
        {!isH && (
          <Panel 
            header={
              <Space>
                <HeartOutlined style={{ color: '#ff7875' }} />
                <Text strong>信任状态</Text>
                <Tag color={(customerState.trust?.score || 0) > 5 ? 'green' : (customerState.trust?.score || 0) > 2 ? 'orange' : 'red'}>
                  {customerState.trust?.score || 0}/10
                </Tag>
              </Space>
            }
            key="trust"
          >
            <div style={{ marginBottom: '12px' }}>
              <Progress 
                percent={(customerState.trust?.score || 0) * 10} 
                strokeColor={{
                  '0%': '#ff4d4f',
                  '50%': '#faad14',
                  '100%': '#52c41a',
                }}
                size="small"
              />
            </div>
            {customerState.trust?.progressSummary && (
              <Text type="secondary">{customerState.trust.progressSummary}</Text>
            )}
          </Panel>
        )}

        {/* ========== Classic 版：关注点状态 ========== */}
        {!isH && (customerState.concernPoints?.length || 0) > 0 && (
          <Panel 
            header={
              <Space>
                <ExclamationCircleOutlined style={{ color: '#1890ff' }} />
                <Text strong>关注点状态</Text>
                <Tag>{customerState.concernPoints?.length || 0}个关注点</Tag>
              </Space>
            }
            key="concerns"
          >
            {(customerState.concernPoints || []).map((concern: any) => {
              const statusInfo = getConcernStatusInfo(concern.status);
              return (
                <div key={concern.id} style={{ marginBottom: '12px', padding: '8px', backgroundColor: '#fafafa', borderRadius: '4px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', marginBottom: '8px' }}>
                    <Tag style={{ marginRight: '8px' }}>
                      {concern.id}
                    </Tag>
                    <Tag color={statusInfo.color} style={{ marginRight: '8px' }}>
                      {statusInfo.label}
                    </Tag>
                    <Text strong style={{ flex: 1 }}>{concern.concern}</Text>
                  </div>
                  {concern.progressSummary && (
                    <Text type="secondary" style={{ fontSize: '12px' }}>
                      {concern.progressSummary}
                    </Text>
                  )}
                </div>
              );
            })}
          </Panel>
        )}

        {/* ========== Classic 版：异议状态 ========== */}
        {!isH && (customerState.keyObjections?.length || 0) > 0 && (
          <Panel 
            header={
              <Space>
                <ExclamationCircleOutlined style={{ color: '#ff7875' }} />
                <Text strong>异议状态</Text>
                <Tag>{customerState.keyObjections?.length || 0}个异议</Tag>
              </Space>
            }
            key="objections"
          >
            {(customerState.keyObjections || []).map((objection: any) => {
              const statusInfo = getObjectionStatusInfo(objection.status);
              return (
                <div key={objection.id} style={{ marginBottom: '12px', padding: '8px', backgroundColor: '#fff2f0', borderRadius: '4px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', marginBottom: '8px' }}>
                    <Tag style={{ marginRight: '8px' }}>
                      {objection.id}
                    </Tag>
                    <Tag color={statusInfo.color} style={{ marginRight: '8px' }}>
                      {statusInfo.label}
                    </Tag>
                    <Text strong style={{ flex: 1 }}>{objection.objection}</Text>
                  </div>
                  {objection.progressSummary && (
                    <Text type="secondary" style={{ fontSize: '12px' }}>
                      {objection.progressSummary}
                    </Text>
                  )}
                </div>
              );
            })}
          </Panel>
        )}

        {/* ========== Classic 版：承诺意愿 ========== */}
        {!isH && (
          <Panel 
            header={
              <Space>
                <UserOutlined style={{ color: '#722ed1' }} />
                <Text strong>承诺意愿</Text>
                <Tag color={getWillingnessColor(customerState.commitment?.willingnessStatus || '')}>
                  {customerState.commitment?.willingnessStatus || '未确定'}
                </Tag>
              </Space>
            }
            key="commitment"
          >
            {customerState.commitment?.briefing && (
              <Text type="secondary">{customerState.commitment.briefing}</Text>
            )}
            {!customerState.commitment?.briefing && (
              <Text type="secondary" style={{ fontStyle: 'italic' }}>暂无承诺意愿说明</Text>
            )}
          </Panel>
        )}
      </Collapse>
    );
  };

  // 渲染旧格式的心理状态（向后兼容）
  const renderLegacyFormatState = (state: PsychologicalState, progress?: ProgressStatus) => {
    // 获取进度状态的进度值
    const getProgressValue = (statusId: string): number => {
      const progressMap: Record<string, number> = {
        'S1': 25,
        'S2': 50, 
        'S3': 75,
        'S4': 100
      };
      return progressMap[statusId] || 0;
    };

    // 获取回应程度的颜色
    const getResponseLevelColor = (level: string): string => {
      const colorMap: Record<string, string> = {
        '非常好': '#52c41a',
        '好': '#1890ff', 
        '一般': '#faad14',
        '差': '#ff7875',
        '非常差': '#ff4d4f',
        '': '#d9d9d9'
      };
      return colorMap[level] || '#d9d9d9';
    };

    return (
      <Collapse ghost size="small">
        {/* 当前进度感（旧格式） */}
        {(progress || state.当前进度感) && (
          <Panel 
            header="当前进度感" 
            key="progress"
            style={{ backgroundColor: '#f0f9ff' }}
          >
            <div>
              <div style={{ display: 'flex', alignItems: 'center', marginBottom: '12px' }}>
                <TrophyOutlined style={{ color: '#1890ff', marginRight: '8px' }} />
                <Text strong>{(progress || state.当前进度感)?.当前状态名称}</Text>
                <Tag color="blue" style={{ marginLeft: '8px' }}>
                  {(progress || state.当前进度感)?.当前状态编号}
                </Tag>
              </div>
              <Progress 
                percent={getProgressValue((progress || state.当前进度感)?.当前状态编号 || '')} 
                strokeColor={{
                  '0%': '#108ee9',
                  '100%': '#87d068',
                }}
                size="small"
              />
            </div>
          </Panel>
        )}
        
        {/* 关注点列表（旧格式） */}
        {state && Object.keys(state).some(key => 
          !['当前进度感', '最后更新时间'].includes(key) && 
          state[key]?.关注点编号
        ) && (
          <Panel 
            header="关注点"
            key="keypoints"
          >
            {Object.entries(state)
              .filter(([key, value]) => 
                !['当前进度感', '最后更新时间'].includes(key) && 
                value && 
                typeof value === 'object' && 
                value.关注点编号
              )
              .map(([key, keyPoint]) => (
                <div key={key} style={{ marginBottom: '12px', padding: '8px', backgroundColor: '#fafafa', borderRadius: '4px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', marginBottom: '8px' }}>
                    <Tag color="blue" style={{ marginRight: '8px' }}>
                      {keyPoint.关注点编号}
                    </Tag>
                    <Text strong style={{ flex: 1 }}>{keyPoint.关注点描述}</Text>
                    {keyPoint.回应程度 && (
                      <Tag color={getResponseLevelColor(keyPoint.回应程度)}>
                        {keyPoint.回应程度}
                      </Tag>
                    )}
                  </div>
                  {keyPoint.回应情况总结 && (
                    <Text type="secondary" style={{ fontSize: '12px' }}>
                      {keyPoint.回应情况总结}
                    </Text>
                  )}
                </div>
              ))}
          </Panel>
        )}
      </Collapse>
    );
  };

  // 加载状态
  if (isLoading) {
    return (
      <Card 
        className={className}
        title={
          <span>
            <BulbOutlined style={{ marginRight: '8px' }} />
            心理状态
          </span>
        }
        size="small"
      >
        <div style={{ textAlign: 'center', padding: '20px' }}>
          <Spin 
            indicator={<LoadingOutlined style={{ fontSize: 24 }} spin />}
            tip="重新组织语言中..."
          />
        </div>
      </Card>
    );
  }

  // 无数据状态
  if (!currentState && !progressStatus) {
    return (
      <Card 
        className={className}
        title={
          <span>
            <BulbOutlined style={{ marginRight: '8px' }} />
            心理状态
          </span>
        }
        size="small"
      >
        <Empty 
          description="开始对话后将显示心理状态" 
          image={Empty.PRESENTED_IMAGE_SIMPLE}
          style={{ margin: '20px 0' }}
        />
      </Card>
    );
  }

  return (
    <Card 
      className={className}
      title={
        <span>
          <BulbOutlined style={{ marginRight: '8px' }} />
          心理状态 {isNewFormat && <Tag color="green">新版</Tag>}
        </span>
      }
      size="small"
      extra={
        currentState?.最后更新时间 && (
          <Text style={{ fontSize: '12px', color: '#999' }}>
            <ClockCircleOutlined style={{ marginRight: '4px' }} />
            {new Date(currentState.最后更新时间).toLocaleTimeString()}
          </Text>
        )
      }
    >
      {isNewFormat && currentState ? 
        renderNewFormatState(currentState) : 
        currentState ? renderLegacyFormatState(currentState, progressStatus) : 
        <Empty description="心理状态数据不完整" image={Empty.PRESENTED_IMAGE_SIMPLE} />
      }
    </Card>
  );
};

export default PsychologicalStateViewer;