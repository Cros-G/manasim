import React from 'react';
import { Card, Tag, Progress, Button, Space, Tooltip } from 'antd';
import { 
  BulbOutlined, 
  HeartOutlined, 
  ExclamationCircleOutlined,
  EyeOutlined,
  TrophyOutlined
} from '@ant-design/icons';
import { PsychologicalState, CustomerState } from '../types/psychological';

interface PsychologicalStateSummaryProps {
  currentState?: PsychologicalState;
  isLoading?: boolean;
  onViewDetails?: () => void;
  className?: string;
}

/**
 * 心理状态摘要组件 - 紧凑显示关键信息
 */
const PsychologicalStateSummary: React.FC<PsychologicalStateSummaryProps> = ({
  currentState,
  isLoading = false,
  onViewDetails,
  className = ''
}) => {

  // 检测是否为新格式
  // 优先检查新的 stage 对象，兼容旧的 currentStage
  const isNewFormat = (currentState?.stage || currentState?.currentStage) && currentState?.customerState;

  // 获取阶段信息 - 支持 classic 和 h 两种版本
  const getStageInfo = (stage?: string | null) => {
    if (!stage || typeof stage !== 'string') {
      console.warn('getStageInfo: 无效的阶段值:', stage);
      return { color: '#d9d9d9', progress: 0, name: '未知' };
    }
    
    const stageMap: Record<string, { color: string; progress: number; name: string }> = {
      // Classic 版（销售场景）
      'opening': { color: '#1890ff', progress: 20, name: '开场' },
      'probing': { color: '#52c41a', progress: 40, name: '探寻' },
      'demonstrating': { color: '#faad14', progress: 60, name: '呈现' },
      'value_demonstration': { color: '#faad14', progress: 60, name: '呈现' },
      'objection handling': { color: '#ff7875', progress: 80, name: '化解' },
      'objection_handling': { color: '#ff7875', progress: 80, name: '化解' },
      'closing': { color: '#722ed1', progress: 95, name: '收尾' },
      'ending': { color: '#8c8c8c', progress: 100, name: '结束' },
      // H 版（投诉/骚扰应对）
      'emotional_containment': { color: '#ff4d4f', progress: 20, name: '情绪承接' },
      'issue_framing': { color: '#fa8c16', progress: 40, name: '事实对齐' },
      'option_offering': { color: '#52c41a', progress: 60, name: '选项呈现' },
      'boundary_escalation': { color: '#722ed1', progress: 80, name: '边界管理' },
      'closure_documentation': { color: '#8c8c8c', progress: 100, name: '结束记录' }
    };
    
    const result = stageMap[stage] || { color: '#d9d9d9', progress: 0, name: '未知' };
    console.log('getStageInfo result:', result);
    return result;
  };

  // 检测是否为 H 版（投诉/骚扰应对场景）
  const isHVariant = (state: PsychologicalState): boolean => {
    const currentStage = state.stage?.currentStage || state.currentStage;
    const hStages = ['emotional_containment', 'issue_framing', 'option_offering', 'boundary_escalation', 'closure_documentation'];
    if (currentStage && hStages.includes(currentStage)) return true;
    const customerState = state.customerState as any;
    return !!(customerState?.anger || customerState?.demands || customerState?.escalations);
  };

  // 获取状态颜色 - 支持 classic 和 h 两种版本
  const getStatusColor = (status?: string | null) => {
    if (!status || typeof status !== 'string') {
      console.warn('getStatusColor: 无效的状态值:', status);
      return 'default';
    }
    
    const colorMap: Record<string, string> = {
      // Classic 版
      'dormant': 'default',
      'activated': 'blue', 
      'in-depth': 'green',
      'stalled': 'orange',
      'concluded': 'purple',
      'unvoiced': 'default',
      'voiced': 'red',
      'mitigated': 'orange', 
      'resolved': 'green',
      'reinforced': 'volcano',
      // H 版：demands 状态
      'unmet': 'red',
      'partially_met': 'orange',
      'met': 'green',
      'escalated': 'purple',
      // H 版：escalations（升级话术）状态
      'used': 'red',
      'countered': 'orange',
      'defused': 'green'
    };
    
    return colorMap[status] || 'default';
  };

  // 渲染新格式摘要（自动区分 classic 和 h 版）
  const renderNewFormatSummary = (state: PsychologicalState) => {
    // 安全检查customerState
    if (!state.customerState) {
      console.error('renderNewFormatSummary: customerState为空');
      return <div style={{ padding: '12px', color: '#999' }}>心理状态数据异常</div>;
    }
    
    const customerState = state.customerState as any;  // 使用 any 兼容两种版本
    const isH = isHVariant(state);
    
    // 优先使用新的 stage.currentStage，兼容旧的 currentStage
    const currentStage = state.stage?.currentStage || state.currentStage;
    let principles = state.stage?.principles;
    
    // 确保principles是字符串（AI可能返回对象）
    if (principles && typeof principles !== 'string') {
      if (typeof principles === 'object') {
        const principlesObj = principles as any;
        const parts: string[] = [];
        
        if (principlesObj['对方行为']) parts.push(`对方行为: ${principlesObj['对方行为']}`);
        if (principlesObj['你的定位']) parts.push(`你的定位: ${principlesObj['你的定位']}`);
        if (principlesObj['你的典型反应']) parts.push(`你的典型反应: ${principlesObj['你的典型反应']}`);
        if (principlesObj['你的行为约束']) parts.push(`你的行为约束: ${principlesObj['你的行为约束']}`);
        
        principles = parts.join('; ') || JSON.stringify(principlesObj);
      } else {
        principles = String(principles);
      }
    }
    
    // 安全获取阶段信息，添加调试日志
    console.log('当前阶段值:', currentStage);
    const stageInfo = getStageInfo(currentStage);
    console.log('阶段信息:', stageInfo);

    return (
      <div style={{ padding: '12px' }}>
        {/* 当前阶段 */}
        <div style={{ marginBottom: '12px' }}>
          <div style={{ display: 'flex', alignItems: 'center', marginBottom: '6px' }}>
            <TrophyOutlined style={{ color: stageInfo.color, marginRight: '6px' }} />
            <span style={{ fontWeight: 'bold', fontSize: '14px' }}>
              {stageInfo.name}阶段
            </span>
            {isH && <Tag color="volcano" style={{ marginLeft: '6px' }}>H版</Tag>}
          </div>
          <Progress 
            percent={stageInfo.progress} 
            strokeColor={stageInfo.color}
            size="small"
            showInfo={false}
          />
          {principles && (
            <div style={{ marginTop: '6px', padding: '4px 8px', backgroundColor: '#fff7e6', borderRadius: '4px', fontSize: '11px', color: '#ad6800' }}>
              <strong>原则：</strong>{principles}
            </div>
          )}
        </div>

        {/* ========== H 版：愤怒程度 ========== */}
        {isH && (
          <div style={{ marginBottom: '12px' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <Space>
                <HeartOutlined style={{ color: '#ff4d4f' }} />
                <span style={{ fontSize: '13px' }}>愤怒程度</span>
              </Space>
              <Tag color={(customerState.anger?.score || 0) > 3 ? 'red' : (customerState.anger?.score || 0) > 2 ? 'orange' : 'green'}>
                {customerState.anger?.score || 0}/5
              </Tag>
            </div>
          </div>
        )}

        {/* ========== H 版：核心诉求 ========== */}
        {isH && (
          <div style={{ marginBottom: '12px' }}>
            <div style={{ display: 'flex', alignItems: 'center', marginBottom: '6px' }}>
              <ExclamationCircleOutlined style={{ color: '#fa8c16', marginRight: '6px' }} />
              <span style={{ fontSize: '13px' }}>核心诉求</span>
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px' }}>
              {(customerState.demands || []).map((d: any) => (
                <Tooltip key={d.id} title={d.demand}>
                  <Tag color={getStatusColor(d.status)}>
                    {d.id}
                  </Tag>
                </Tooltip>
              ))}
              {(!customerState.demands || customerState.demands.length === 0) && (
                <Tag color="default">暂无</Tag>
              )}
            </div>
          </div>
        )}

        {/* ========== H 版：不满点 ========== */}
        {isH && (
          <div style={{ marginBottom: '12px' }}>
            <div style={{ display: 'flex', alignItems: 'center', marginBottom: '6px' }}>
              <ExclamationCircleOutlined style={{ color: '#ff4d4f', marginRight: '6px' }} />
              <span style={{ fontSize: '13px' }}>升级话术</span>
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px' }}>
              {(customerState.escalations || []).map((e: any) => (
                <Tooltip key={e.id} title={e.tactic}>
                  <Tag color={getStatusColor(e.status)}>
                    {e.id}
                  </Tag>
                </Tooltip>
              ))}
              {(!customerState.escalations || customerState.escalations.length === 0) && (
                <Tag color="default">暂无</Tag>
              )}
            </div>
          </div>
        )}

        {/* ========== Classic 版：信任状态 ========== */}
        {!isH && (
          <div style={{ marginBottom: '12px' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <Space>
                <HeartOutlined style={{ color: '#ff7875' }} />
                <span style={{ fontSize: '13px' }}>信任状态</span>
              </Space>
              <Tag color={(customerState.trust?.score || 0) > 3 ? 'green' : (customerState.trust?.score || 0) > 1 ? 'orange' : 'red'}>
                {customerState.trust?.score || 0}/5
              </Tag>
            </div>
          </div>
        )}

        {/* ========== Classic 版：关注点状态 ========== */}
        {!isH && (
          <div style={{ marginBottom: '12px' }}>
            <div style={{ display: 'flex', alignItems: 'center', marginBottom: '6px' }}>
              <ExclamationCircleOutlined style={{ color: '#1890ff', marginRight: '6px' }} />
              <span style={{ fontSize: '13px' }}>关注点</span>
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px' }}>
              {(customerState.concernPoints || []).map((cp: any) => (
                <Tooltip key={cp.id} title={cp.concern}>
                  <Tag color={getStatusColor(cp.status)}>
                    {cp.id}
                  </Tag>
                </Tooltip>
              ))}
              {(!customerState.concernPoints || customerState.concernPoints.length === 0) && (
                <Tag color="default">暂无</Tag>
              )}
            </div>
          </div>
        )}

        {/* ========== Classic 版：异议状态 ========== */}
        {!isH && (
          <div style={{ marginBottom: '12px' }}>
            <div style={{ display: 'flex', alignItems: 'center', marginBottom: '6px' }}>
              <ExclamationCircleOutlined style={{ color: '#ff7875', marginRight: '6px' }} />
              <span style={{ fontSize: '13px' }}>异议</span>
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px' }}>
              {(customerState.keyObjections || []).map((ko: any) => (
                <Tooltip key={ko.id} title={ko.objection}>
                  <Tag color={getStatusColor(ko.status)}>
                    {ko.id}
                  </Tag>
                </Tooltip>
              ))}
              {(!customerState.keyObjections || customerState.keyObjections.length === 0) && (
                <Tag color="default">暂无</Tag>
              )}
            </div>
          </div>
        )}

        {/* 查看详情按钮 */}
        <div style={{ textAlign: 'center', marginTop: '16px' }}>
          <Button 
            type="link" 
            size="small"
            icon={<EyeOutlined />}
            onClick={onViewDetails}
          >
            查看详情
          </Button>
        </div>
      </div>
    );
  };

  // 渲染旧格式摘要（向后兼容）
  const renderLegacyFormatSummary = () => {
    return (
      <div style={{ padding: '12px', textAlign: 'center' }}>
        <Tag color="blue">旧格式</Tag>
        <div style={{ marginTop: '8px' }}>
          <Button 
            type="link" 
            size="small"
            icon={<EyeOutlined />}
            onClick={onViewDetails}
          >
            查看详情
          </Button>
        </div>
      </div>
    );
  };

  return (
    <Card 
      className={className}
      title={
        <span>
          <BulbOutlined style={{ marginRight: '8px' }} />
          心理状态
          {isNewFormat && <Tag color="green" style={{ marginLeft: '8px' }}>新版</Tag>}
        </span>
      }
      size="small"
      style={{ height: 'fit-content' }}
    >
      {isLoading ? (
        <div style={{ textAlign: 'center', padding: '20px' }}>
          <span>更新中...</span>
        </div>
      ) : !currentState ? (
        <div style={{ textAlign: 'center', padding: '20px', color: '#999' }}>
          开始对话后显示
        </div>
      ) : isNewFormat ? (
        renderNewFormatSummary(currentState)
      ) : (
        renderLegacyFormatSummary()
      )}
    </Card>
  );
};

export default PsychologicalStateSummary;
