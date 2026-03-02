/**
 * ManaSim Eval 弹窗组件
 * 
 * 用于执行和显示 AI 下属行为评估结果
 */

import React, { useState, useEffect, useCallback, useRef } from 'react';
import { Modal, Card, Button, Checkbox, Spin, Tag, Typography, Space, message, Empty } from 'antd';
import { CheckCircleOutlined, CloseCircleOutlined, LoadingOutlined, ReloadOutlined } from '@ant-design/icons';
import ReactMarkdown from 'react-markdown';
import { scenarioEvalApi } from '../services/manasimApi';
import type { ManasimScenarioEval, EvalExecutionStatus } from '../types/manasim';

const { Text, Title } = Typography;

interface ManasimEvalModalProps {
  visible: boolean;
  conversationId: string;
  scenarioId: string;
  onClose: () => void;
}

const ManasimEvalModal: React.FC<ManasimEvalModalProps> = ({
  visible,
  conversationId,
  scenarioId,
  onClose
}) => {
  // 状态
  const [evals, setEvals] = useState<ManasimScenarioEval[]>([]);
  const [selectedEvalIds, setSelectedEvalIds] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);
  const [running, setRunning] = useState(false);
  const [results, setResults] = useState<EvalExecutionStatus[]>([]);
  const [selectedResult, setSelectedResult] = useState<EvalExecutionStatus | null>(null);
  
  // 轮询相关
  const pollIntervalRef = useRef<NodeJS.Timeout | null>(null);
  const pendingResultIdsRef = useRef<string[]>([]);

  // 加载场景的 Eval 列表
  const loadEvals = useCallback(async () => {
    if (!scenarioId) return;
    try {
      setLoading(true);
      const response = await scenarioEvalApi.getByScenario(scenarioId);
      const evalList = response.data?.data || [];
      setEvals(evalList);
      // 默认全选启用的 Eval
      setSelectedEvalIds(evalList.filter(e => e.is_active).map(e => e.id));
    } catch (error) {
      console.error('加载 Eval 列表失败:', error);
    } finally {
      setLoading(false);
    }
  }, [scenarioId]);

  // 加载历史结果
  const loadHistoryResults = useCallback(async () => {
    if (!conversationId) return;
    try {
      const response = await scenarioEvalApi.getResults(conversationId);
      const historyResults = response.data?.data || [];
      // 转换为 EvalExecutionStatus 格式
      const statusResults: EvalExecutionStatus[] = historyResults.map(r => ({
        eval_id: r.eval_id || '',
        eval_name: r.eval_name,
        result_id: r.id,
        status: r.status,
        result: r.result || undefined,
        error_message: r.error_message || undefined,
        duration_ms: r.duration_ms || undefined
      }));
      setResults(statusResults);
      // 选择第一个有结果的
      const firstCompleted = statusResults.find(r => r.status === 'completed');
      if (firstCompleted) {
        setSelectedResult(firstCompleted);
      }
    } catch (error) {
      console.error('加载历史结果失败:', error);
    }
  }, [conversationId]);

  // 初始化
  useEffect(() => {
    if (visible) {
      loadEvals();
      loadHistoryResults();
    }
    return () => {
      // 清理轮询
      if (pollIntervalRef.current) {
        clearInterval(pollIntervalRef.current);
        pollIntervalRef.current = null;
      }
    };
  }, [visible, loadEvals, loadHistoryResults]);

  // 轮询结果
  const pollResults = useCallback(async () => {
    if (pendingResultIdsRef.current.length === 0) {
      if (pollIntervalRef.current) {
        clearInterval(pollIntervalRef.current);
        pollIntervalRef.current = null;
      }
      setRunning(false);
      return;
    }

    try {
      const response = await scenarioEvalApi.poll(pendingResultIdsRef.current);
      const latestResults = response.data?.data || [];
      
      // 更新结果状态
      setResults(prev => {
        const updated = [...prev];
        for (const result of latestResults) {
          const idx = updated.findIndex(r => r.result_id === result.result_id);
          if (idx >= 0) {
            updated[idx] = result;
          }
        }
        return updated;
      });

      // 检查是否全部完成
      const stillPending = latestResults.filter(
        r => r.status === 'pending' || r.status === 'running'
      );
      pendingResultIdsRef.current = stillPending.map(r => r.result_id);

      // 如果全部完成，停止轮询
      if (stillPending.length === 0) {
        if (pollIntervalRef.current) {
          clearInterval(pollIntervalRef.current);
          pollIntervalRef.current = null;
        }
        setRunning(false);
        message.success('所有 Eval 执行完成');
        
        // 选择第一个完成的结果
        const firstCompleted = latestResults.find(r => r.status === 'completed');
        if (firstCompleted) {
          setSelectedResult(firstCompleted);
        }
      }
    } catch (error) {
      console.error('轮询失败:', error);
    }
  }, []);

  // 运行 Eval
  const handleRunEvals = async () => {
    if (selectedEvalIds.length === 0) {
      message.warning('请至少选择一个 Eval');
      return;
    }

    try {
      setRunning(true);
      setSelectedResult(null);
      
      const response = await scenarioEvalApi.run(conversationId, selectedEvalIds);
      const resultIds = response.data?.data?.result_ids || [];

      if (resultIds.length === 0) {
        message.error('执行失败');
        setRunning(false);
        return;
      }

      // 初始化结果状态
      const initialResults: EvalExecutionStatus[] = selectedEvalIds.map((evalId, idx) => {
        const eval_ = evals.find(e => e.id === evalId);
        return {
          eval_id: evalId,
          eval_name: eval_?.name || '',
          result_id: resultIds[idx] || '',
          status: 'pending' as const
        };
      });
      setResults(initialResults);
      pendingResultIdsRef.current = resultIds;

      // 开始轮询
      pollIntervalRef.current = setInterval(pollResults, 1500);
    } catch (error) {
      console.error('执行 Eval 失败:', error);
      message.error('执行 Eval 失败');
      setRunning(false);
    }
  };

  // 切换选中
  const handleToggleEval = (evalId: string) => {
    setSelectedEvalIds(prev => {
      if (prev.includes(evalId)) {
        return prev.filter(id => id !== evalId);
      } else {
        return [...prev, evalId];
      }
    });
  };

  // 全选/取消全选
  const handleSelectAll = () => {
    const activeEvalIds = evals.filter(e => e.is_active).map(e => e.id);
    if (selectedEvalIds.length === activeEvalIds.length) {
      setSelectedEvalIds([]);
    } else {
      setSelectedEvalIds(activeEvalIds);
    }
  };

  // 状态图标
  const renderStatusIcon = (status: EvalExecutionStatus['status']) => {
    switch (status) {
      case 'pending':
        return <Tag color="default">等待中</Tag>;
      case 'running':
        return <Tag color="processing" icon={<LoadingOutlined />}>执行中</Tag>;
      case 'completed':
        return <Tag color="success" icon={<CheckCircleOutlined />}>已完成</Tag>;
      case 'failed':
        return <Tag color="error" icon={<CloseCircleOutlined />}>失败</Tag>;
      default:
        return null;
    }
  };

  const activeEvals = evals.filter(e => e.is_active);

  return (
    <Modal
      title={
        <Space>
          <span>AI 下属行为评估</span>
          <Tag color="blue">Scenario Eval</Tag>
        </Space>
      }
      open={visible}
      onCancel={onClose}
      width={900}
      footer={null}
      style={{ top: 20 }}
    >
      <div style={{ display: 'flex', gap: 16, minHeight: 500 }}>
        {/* 左侧：Eval 列表 */}
        <div style={{ width: 280, borderRight: '1px solid #f0f0f0', paddingRight: 16 }}>
          <div style={{ marginBottom: 12, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <Text strong>选择 Eval</Text>
            <Button 
              size="small" 
              type="link"
              onClick={handleSelectAll}
              disabled={running}
            >
              {selectedEvalIds.length === activeEvals.length ? '取消全选' : '全选'}
            </Button>
          </div>

          {loading ? (
            <div style={{ textAlign: 'center', padding: 20 }}>
              <Spin />
            </div>
          ) : activeEvals.length === 0 ? (
            <Empty 
              description="该场景暂无 Eval 配置" 
              image={Empty.PRESENTED_IMAGE_SIMPLE}
            />
          ) : (
            <div style={{ maxHeight: 350, overflow: 'auto' }}>
              {activeEvals.map(eval_ => {
                const result = results.find(r => r.eval_id === eval_.id);
                return (
                  <Card 
                    key={eval_.id}
                    size="small"
                    style={{ 
                      marginBottom: 8, 
                      cursor: 'pointer',
                      border: selectedResult?.eval_id === eval_.id ? '2px solid #1890ff' : undefined
                    }}
                    onClick={() => {
                      if (result) setSelectedResult(result);
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'flex-start', gap: 8 }}>
                      <Checkbox
                        checked={selectedEvalIds.includes(eval_.id)}
                        onChange={() => handleToggleEval(eval_.id)}
                        disabled={running}
                      />
                      <div style={{ flex: 1 }}>
                        <div style={{ fontWeight: 500 }}>{eval_.name}</div>
                        {eval_.description && (
                          <div style={{ fontSize: 12, color: '#666', marginTop: 4 }}>
                            {eval_.description}
                          </div>
                        )}
                        {result && (
                          <div style={{ marginTop: 4 }}>
                            {renderStatusIcon(result.status)}
                          </div>
                        )}
                      </div>
                    </div>
                  </Card>
                );
              })}
            </div>
          )}

          <div style={{ marginTop: 16 }}>
            <Button
              type="primary"
              block
              onClick={handleRunEvals}
              loading={running}
              disabled={selectedEvalIds.length === 0 || loading}
              icon={<ReloadOutlined />}
            >
              {running ? '执行中...' : `运行选中的 Eval (${selectedEvalIds.length})`}
            </Button>
          </div>
        </div>

        {/* 右侧：结果详情 */}
        <div style={{ flex: 1, overflow: 'auto' }}>
          {selectedResult ? (
            <>
              <Title level={5} style={{ marginTop: 0, marginBottom: 16 }}>
                {selectedResult.eval_name}
                <span style={{ marginLeft: 8 }}>
                  {renderStatusIcon(selectedResult.status)}
                </span>
              </Title>

              {selectedResult.status === 'pending' || selectedResult.status === 'running' ? (
                <div style={{ textAlign: 'center', padding: 40 }}>
                  <Spin size="large" />
                  <div style={{ marginTop: 16, color: '#666' }}>
                    正在执行评估...
                  </div>
                </div>
              ) : selectedResult.status === 'failed' ? (
                <div style={{ color: '#ff4d4f', padding: 20 }}>
                  <Text type="danger">执行失败：{selectedResult.error_message || '未知错误'}</Text>
                </div>
              ) : (
                <div 
                  className="markdown-content"
                  style={{ 
                    background: '#fafafa', 
                    padding: 16, 
                    borderRadius: 8,
                    maxHeight: 450,
                    overflow: 'auto'
                  }}
                >
                  <ReactMarkdown>{selectedResult.result || '无内容'}</ReactMarkdown>
                </div>
              )}

              {selectedResult.duration_ms && (
                <div style={{ marginTop: 12, color: '#999', fontSize: 12 }}>
                  耗时：{(selectedResult.duration_ms / 1000).toFixed(2)} 秒
                </div>
              )}
            </>
          ) : (
            <div style={{ 
              display: 'flex', 
              alignItems: 'center', 
              justifyContent: 'center', 
              height: '100%',
              color: '#999'
            }}>
              {results.length > 0 
                ? '选择左侧的 Eval 查看详情' 
                : '选择要运行的 Eval，然后点击运行按钮'}
            </div>
          )}
        </div>
      </div>
    </Modal>
  );
};

export default ManasimEvalModal;









