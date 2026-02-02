/**
 * 执行历史组件
 * 
 * 功能：
 * - 执行历史列表
 * - 执行详情查看
 * - 导出报告
 */

import React, { useState, useEffect } from 'react';
import { 
  Card, Table, Button, Space, Tag, Typography, Spin, Empty, 
  Modal, Progress, Descriptions, Statistic, Row, Col, message, Popconfirm
} from 'antd';
import { 
  EyeOutlined, DownloadOutlined, ReloadOutlined, DeleteOutlined, StopOutlined,
  CheckCircleOutlined, CloseCircleOutlined, LoadingOutlined, ClockCircleOutlined
} from '@ant-design/icons';
import { manasimEvalApi } from '../../services/manasimApi';
import type { ManasimEvalRun, ManasimEvalRunWithTrials, RunProgress } from '../../types/manasimEval';
import RunDetail from './RunDetail';

const { Text } = Typography;

const RunHistory: React.FC = () => {
  const [runs, setRuns] = useState<ManasimEvalRun[]>([]);
  const [loading, setLoading] = useState(false);
  const [selectedRun, setSelectedRun] = useState<ManasimEvalRunWithTrials | null>(null);
  const [detailVisible, setDetailVisible] = useState(false);
  const [detailLoading, setDetailLoading] = useState(false);

  // 正在执行的 Run 的进度轮询
  const [pollingRunId, setPollingRunId] = useState<string | null>(null);
  const [pollingProgress, setPollingProgress] = useState<RunProgress | null>(null);

  // 加载执行历史
  const loadRuns = async () => {
    setLoading(true);
    try {
      const response = await manasimEvalApi.runs.getAll();
      if (response.data.success) {
        setRuns(response.data.data);
        
        // 检查是否有正在执行的 Run
        const runningRun = response.data.data.find(r => r.status === 'running');
        if (runningRun) {
          setPollingRunId(runningRun.id);
        }
      }
    } catch (error) {
      message.error('加载执行历史失败');
      console.error(error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadRuns();
  }, []);

  // 轮询进度
  useEffect(() => {
    if (!pollingRunId) return;

    const pollProgress = async () => {
      try {
        const response = await manasimEvalApi.runs.getProgress(pollingRunId);
        if (response.data.success) {
          setPollingProgress(response.data.data);
          
          // 如果执行完成，停止轮询并刷新列表
          if (response.data.data.status === 'completed' || response.data.data.status === 'failed') {
            setPollingRunId(null);
            setPollingProgress(null);
            loadRuns();
          }
        }
      } catch (error) {
        console.error('轮询进度失败:', error);
      }
    };

    // 立即执行一次
    pollProgress();

    // 每 2 秒轮询一次
    const interval = setInterval(pollProgress, 2000);

    return () => clearInterval(interval);
  }, [pollingRunId]);

  // 查看详情
  const handleViewDetail = async (id: string) => {
    setDetailLoading(true);
    setDetailVisible(true);
    try {
      const response = await manasimEvalApi.runs.getById(id);
      if (response.data.success) {
        setSelectedRun(response.data.data);
      }
    } catch (error) {
      message.error('加载详情失败');
      console.error(error);
    } finally {
      setDetailLoading(false);
    }
  };

  // 轮询刷新详情（当查看正在执行的 Run 时）
  useEffect(() => {
    if (!selectedRun || !detailVisible) return;
    if (selectedRun.status !== 'running') return;

    const refreshDetail = async () => {
      try {
        const response = await manasimEvalApi.runs.getById(selectedRun.id);
        if (response.data.success) {
          setSelectedRun(response.data.data);
        }
      } catch (error) {
        console.error('刷新详情失败:', error);
      }
    };

    // 立即执行一次
    refreshDetail();
    const interval = setInterval(refreshDetail, 1000); // 每 1 秒刷新
    return () => clearInterval(interval);
  }, [selectedRun?.id, selectedRun?.status, detailVisible]);

  // 导出 JSON
  const handleExportJSON = async (id: string, name: string) => {
    try {
      const response = await manasimEvalApi.runs.exportJSON(id);
      const blob = new Blob([response.data], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `eval-run-${name}-${id.slice(0, 8)}.json`;
      a.click();
      URL.revokeObjectURL(url);
      message.success('导出成功');
    } catch (error) {
      message.error('导出失败');
      console.error(error);
    }
  };

  // 导出 CSV
  const handleExportCSV = async (id: string, name: string) => {
    try {
      const response = await manasimEvalApi.runs.exportCSV(id);
      const blob = new Blob([response.data], { type: 'text/csv;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `eval-run-${name}-${id.slice(0, 8)}.csv`;
      a.click();
      URL.revokeObjectURL(url);
      message.success('导出成功');
    } catch (error) {
      message.error('导出失败');
      console.error(error);
    }
  };

  // 🔥 删除执行记录
  const handleDelete = async (id: string) => {
    try {
      await manasimEvalApi.runs.delete(id);
      message.success('删除成功');
      loadRuns();
    } catch (error: any) {
      message.error(error.response?.data?.error?.message || '删除失败');
      console.error(error);
    }
  };

  // 🔥 停止执行
  const handleStop = async (id: string) => {
    try {
      await manasimEvalApi.runs.stop(id);
      message.success('已停止执行');
      setPollingRunId(null);
      setPollingProgress(null);
      loadRuns();
    } catch (error: any) {
      message.error(error.response?.data?.error?.message || '停止失败');
      console.error(error);
    }
  };

  // 状态图标
  const getStatusIcon = (status: string) => {
    switch (status) {
      case 'completed':
        return <CheckCircleOutlined style={{ color: '#52c41a' }} />;
      case 'failed':
        return <CloseCircleOutlined style={{ color: '#ff4d4f' }} />;
      case 'running':
        return <LoadingOutlined style={{ color: '#1890ff' }} />;
      default:
        return <ClockCircleOutlined style={{ color: '#faad14' }} />;
    }
  };

  // 状态标签
  const getStatusTag = (status: string) => {
    const config: Record<string, { color: string; text: string }> = {
      pending: { color: 'default', text: '等待中' },
      running: { color: 'processing', text: '执行中' },
      completed: { color: 'success', text: '已完成' },
      failed: { color: 'error', text: '失败' }
    };
    const { color, text } = config[status] || { color: 'default', text: status };
    return <Tag color={color}>{text}</Tag>;
  };

  const columns = [
    {
      title: '状态',
      dataIndex: 'status',
      key: 'status',
      width: 100,
      render: (status: string) => (
        <Space>
          {getStatusIcon(status)}
          {getStatusTag(status)}
        </Space>
      )
    },
    {
      title: 'Eval 名称',
      dataIndex: 'eval_name_snapshot',
      key: 'eval_name_snapshot',
      width: 200,
      ellipsis: true,
      render: (text: string, record: ManasimEvalRun) => (
        <Space direction="vertical" size={0}>
          <Text strong style={{ whiteSpace: 'nowrap' }}>{text}</Text>
          <Text type="secondary" style={{ fontSize: '12px' }}>
            ID: {record.id.slice(0, 8)}...
          </Text>
        </Space>
      )
    },
    {
      title: '进度',
      key: 'progress',
      width: 200,
      render: (_: any, record: ManasimEvalRun) => {
        const progress = pollingRunId === record.id && pollingProgress 
          ? pollingProgress 
          : record;
        const percent = progress.total_trials > 0 
          ? Math.round((progress.completed_trials / progress.total_trials) * 100)
          : 0;
        return (
          <Space direction="vertical" size={0} style={{ width: '100%' }}>
            <Progress 
              percent={percent} 
              size="small"
              status={record.status === 'failed' ? 'exception' : undefined}
            />
            <Text type="secondary" style={{ fontSize: '12px' }}>
              {progress.completed_trials}/{progress.total_trials} Trials
            </Text>
          </Space>
        );
      }
    },
    {
      title: '开始时间',
      dataIndex: 'started_at',
      key: 'started_at',
      width: 180,
      render: (date: string) => date ? new Date(date).toLocaleString() : '-'
    },
    {
      title: '完成时间',
      dataIndex: 'completed_at',
      key: 'completed_at',
      width: 180,
      render: (date: string) => date ? new Date(date).toLocaleString() : '-'
    },
    {
      title: '操作',
      key: 'actions',
      width: 380,
      render: (_: any, record: ManasimEvalRun) => (
        <Space>
          {/* 🔥 停止按钮：仅执行中显示 */}
          {record.status === 'running' && (
            <Popconfirm
              title="确定要停止执行吗？"
              description="停止后未完成的 Trial 将标记为失败"
              onConfirm={() => handleStop(record.id)}
              okText="确定"
              cancelText="取消"
            >
              <Button 
                danger 
                type="primary"
                icon={<StopOutlined />}
              >
                停止
              </Button>
            </Popconfirm>
          )}
          <Button 
            icon={<EyeOutlined />}
            onClick={() => handleViewDetail(record.id)}
            disabled={record.status === 'pending'}
          >
            详情
          </Button>
          <Button 
            icon={<DownloadOutlined />}
            onClick={() => handleExportJSON(record.id, record.eval_name_snapshot)}
            disabled={record.status !== 'completed'}
          >
            JSON
          </Button>
          <Button 
            icon={<DownloadOutlined />}
            onClick={() => handleExportCSV(record.id, record.eval_name_snapshot)}
            disabled={record.status !== 'completed'}
          >
            CSV
          </Button>
          <Popconfirm
            title="确定要删除这条执行记录吗？"
            description="删除后无法恢复，包括所有 Trial 和评分数据"
            onConfirm={() => handleDelete(record.id)}
            okText="确定"
            cancelText="取消"
            disabled={record.status === 'running'}
          >
            <Button 
              danger 
              icon={<DeleteOutlined />}
              disabled={record.status === 'running'}
            />
          </Popconfirm>
        </Space>
      )
    }
  ];

  return (
    <div>
      <Card 
        title="执行历史"
        extra={
          <Button 
            icon={<ReloadOutlined />}
            onClick={loadRuns}
            loading={loading}
          >
            刷新
          </Button>
        }
      >
        <Spin spinning={loading}>
          {runs.length === 0 ? (
            <Empty description="暂无执行记录" />
          ) : (
            <Table 
              dataSource={runs}
              columns={columns}
              rowKey="id"
              pagination={{ pageSize: 10 }}
              scroll={{ x: 1200 }}
            />
          )}
        </Spin>
      </Card>

      {/* 执行详情弹窗 */}
      <Modal
        title={`执行详情: ${selectedRun?.eval_name_snapshot || ''}`}
        open={detailVisible}
        onCancel={() => {
          setDetailVisible(false);
          setSelectedRun(null);
        }}
        footer={null}
        width={1200}
      >
        <Spin spinning={detailLoading}>
          {selectedRun && <RunDetail run={selectedRun} />}
        </Spin>
      </Modal>
    </div>
  );
};

export default RunHistory;

