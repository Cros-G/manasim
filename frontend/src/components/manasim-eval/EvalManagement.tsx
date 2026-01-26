/**
 * Eval 管理组件
 * 
 * 功能：
 * - Eval 列表展示
 * - 创建/编辑 Eval
 * - 执行 Eval
 */

import React, { useState, useEffect } from 'react';
import { 
  Card, Button, Table, Modal, Form, Input, message, 
  Popconfirm, Space, Tag, Typography, Spin, Empty
} from 'antd';
import { 
  PlusOutlined, EditOutlined, DeleteOutlined, 
  PlayCircleOutlined, EyeOutlined, DownloadOutlined, UploadOutlined
} from '@ant-design/icons';
import { manasimEvalApi } from '../../services/manasimApi';
import type { ManasimEvalDefinition, ManasimEvalDefinitionWithTasks } from '../../types/manasimEval';
import EvalEditor from './EvalEditor';

const { Text } = Typography;
const { TextArea } = Input;

const EvalManagement: React.FC = () => {
  const [evals, setEvals] = useState<ManasimEvalDefinition[]>([]);
  const [loading, setLoading] = useState(false);
  const [createModalVisible, setCreateModalVisible] = useState(false);
  const [editingEval, setEditingEval] = useState<ManasimEvalDefinitionWithTasks | null>(null);
  const [editorVisible, setEditorVisible] = useState(false);
  const [runningEvalIds, setRunningEvalIds] = useState<Set<string>>(new Set());
  const [form] = Form.useForm();

  // 加载 Eval 列表
  const loadEvals = async () => {
    setLoading(true);
    try {
      const response = await manasimEvalApi.definitions.getAll();
      if (response.data.success) {
        setEvals(response.data.data);
        
        // 清理已完成的 runningEvalIds
        setRunningEvalIds(prev => {
          const next = new Set(prev);
          for (const evalDef of response.data.data) {
            // 如果 API 返回的状态不再是 running，从 runningEvalIds 中移除
            if (evalDef.last_run_status !== 'running' && next.has(evalDef.id)) {
              next.delete(evalDef.id);
            }
          }
          return next;
        });
      }
    } catch (error) {
      message.error('加载 Eval 列表失败');
      console.error(error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadEvals();
  }, []);

  // 轮询：如果有执行中的 Eval，定期刷新列表
  useEffect(() => {
    const hasRunning = evals.some(e => e.last_run_status === 'running') || runningEvalIds.size > 0;
    if (!hasRunning) return;

    const interval = setInterval(() => {
      loadEvals();
    }, 3000); // 每 3 秒刷新

    return () => clearInterval(interval);
  }, [evals, runningEvalIds]);

  // 创建 Eval
  const handleCreate = async (values: { name: string; description?: string }) => {
    try {
      const response = await manasimEvalApi.definitions.create(values);
      if (response.data.success) {
        message.success('创建成功');
        setCreateModalVisible(false);
        form.resetFields();
        loadEvals();
        // 打开编辑器
        const detailResponse = await manasimEvalApi.definitions.getById(response.data.data.id);
        if (detailResponse.data.success) {
          setEditingEval(detailResponse.data.data);
          setEditorVisible(true);
        }
      }
    } catch (error) {
      message.error('创建失败');
      console.error(error);
    }
  };

  // 编辑 Eval
  const handleEdit = async (id: string) => {
    try {
      const response = await manasimEvalApi.definitions.getById(id);
      if (response.data.success) {
        setEditingEval(response.data.data);
        setEditorVisible(true);
      }
    } catch (error) {
      message.error('加载 Eval 详情失败');
      console.error(error);
    }
  };

  // 删除 Eval
  const handleDelete = async (id: string) => {
    try {
      const response = await manasimEvalApi.definitions.delete(id);
      if (response.data.success) {
        message.success('删除成功');
        loadEvals();
      }
    } catch (error) {
      message.error('删除失败');
      console.error(error);
    }
  };

  // 执行 Eval
  const handleRun = async (id: string) => {
    // 标记为执行中
    setRunningEvalIds(prev => new Set(prev).add(id));
    try {
      message.loading({ content: '正在启动 Eval...', key: 'run' });
      const response = await manasimEvalApi.definitions.run(id);
      if (response.data.success) {
        message.success({ content: 'Eval 已开始执行，请在"执行历史"中查看进度', key: 'run' });
        loadEvals();
      }
    } catch (error: any) {
      message.error({ 
        content: error.response?.data?.error?.message || '执行失败', 
        key: 'run' 
      });
      console.error(error);
      // 出错时移除执行中状态
      setRunningEvalIds(prev => {
        const next = new Set(prev);
        next.delete(id);
        return next;
      });
    }
  };

  // 导出 Eval 定义
  const handleExport = async (id: string, name: string) => {
    try {
      const response = await manasimEvalApi.definitions.export(id);
      const blob = new Blob([response.data], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `eval-${name}.json`;
      a.click();
      URL.revokeObjectURL(url);
      message.success('导出成功');
    } catch (error) {
      message.error('导出失败');
      console.error(error);
    }
  };

  // 导入 Eval 定义
  const handleImport = () => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.json';
    input.onchange = async (e) => {
      const file = (e.target as HTMLInputElement).files?.[0];
      if (!file) return;
      
      try {
        const text = await file.text();
        const data = JSON.parse(text);
        const response = await manasimEvalApi.definitions.import(data);
        if (response.data.success) {
          message.success(response.data.message);
          loadEvals();
        }
      } catch (error: any) {
        message.error(error.response?.data?.error?.message || '导入失败');
        console.error(error);
      }
    };
    input.click();
  };

  const columns = [
    {
      title: 'Eval 名称',
      dataIndex: 'name',
      key: 'name',
      render: (text: string, record: ManasimEvalDefinition) => (
        <Space direction="vertical" size={0}>
          <Text strong>{text}</Text>
          {record.description && (
            <Text type="secondary" style={{ fontSize: '12px' }}>
              {record.description}
            </Text>
          )}
        </Space>
      )
    },
    {
      title: 'Task 数',
      dataIndex: 'task_count',
      key: 'task_count',
      width: 100,
      render: (count: number) => count || 0
    },
    {
      title: 'Trial 总数',
      dataIndex: 'total_trials',
      key: 'total_trials',
      width: 100,
      render: (count: number) => count || 0
    },
    {
      title: '上次执行',
      dataIndex: 'last_run_at',
      key: 'last_run_at',
      width: 180,
      render: (date: string, record: ManasimEvalDefinition) => {
        // 检查是否正在执行
        if (record.last_run_status === 'running' || runningEvalIds.has(record.id)) {
          return <Tag color="processing">执行中...</Tag>;
        }
        if (!date) return <Text type="secondary">从未执行</Text>;
        return (
          <Space direction="vertical" size={0}>
            <Text>{new Date(date).toLocaleString()}</Text>
            {record.last_run_status === 'completed' && (
              <Tag color="success">已完成</Tag>
            )}
            {record.last_run_status === 'failed' && (
              <Tag color="error">失败</Tag>
            )}
          </Space>
        );
      }
    },
    {
      title: '状态',
      dataIndex: 'is_active',
      key: 'is_active',
      width: 80,
      render: (active: boolean) => (
        <Tag color={active ? 'green' : 'default'}>
          {active ? '启用' : '禁用'}
        </Tag>
      )
    },
    {
      title: '操作',
      key: 'actions',
      width: 280,
      render: (_: any, record: ManasimEvalDefinition) => {
        const isRunning = runningEvalIds.has(record.id) || record.last_run_status === 'running';
        return (
          <Space>
            <Button 
              type="primary"
              icon={<PlayCircleOutlined />}
              onClick={() => handleRun(record.id)}
              disabled={!record.task_count || isRunning}
              loading={isRunning}
            >
              {isRunning ? '执行中' : '执行'}
            </Button>
            <Button 
              icon={<EditOutlined />}
              onClick={() => handleEdit(record.id)}
            >
              编辑
            </Button>
            <Button
              icon={<DownloadOutlined />}
              onClick={() => handleExport(record.id, record.name)}
            >
              导出
            </Button>
            <Popconfirm
              title="确定要删除这个 Eval 吗？"
              onConfirm={() => handleDelete(record.id)}
              okText="确定"
              cancelText="取消"
            >
              <Button danger icon={<DeleteOutlined />} />
            </Popconfirm>
          </Space>
        );
      }
    }
  ];

  return (
    <div>
      <Card 
        title="Eval 列表"
        extra={
          <Space>
            <Button 
              icon={<UploadOutlined />}
              onClick={handleImport}
            >
              导入
            </Button>
            <Button 
              type="primary" 
              icon={<PlusOutlined />}
              onClick={() => setCreateModalVisible(true)}
            >
              新建 Eval
            </Button>
          </Space>
        }
      >
        <Spin spinning={loading}>
          {evals.length === 0 ? (
            <Empty description="暂无 Eval，点击上方按钮创建" />
          ) : (
            <Table 
              dataSource={evals}
              columns={columns}
              rowKey="id"
              pagination={false}
            />
          )}
        </Spin>
      </Card>

      {/* 创建 Eval 弹窗 */}
      <Modal
        title="新建 Eval"
        open={createModalVisible}
        onCancel={() => {
          setCreateModalVisible(false);
          form.resetFields();
        }}
        onOk={() => form.submit()}
        okText="创建"
        cancelText="取消"
      >
        <Form
          form={form}
          layout="vertical"
          onFinish={handleCreate}
        >
          <Form.Item
            name="name"
            label="Eval 名称"
            rules={[{ required: true, message: '请输入名称' }]}
          >
            <Input placeholder="例如：核心场景稳定性测试" />
          </Form.Item>
          <Form.Item
            name="description"
            label="描述"
          >
            <TextArea 
              rows={3} 
              placeholder="描述这个 Eval 的目的和范围"
            />
          </Form.Item>
        </Form>
      </Modal>

      {/* Eval 编辑器 */}
      {editingEval && (
        <EvalEditor
          eval_={editingEval}
          visible={editorVisible}
          onClose={() => {
            setEditorVisible(false);
            setEditingEval(null);
          }}
          onSaved={() => {
            // 保存成功后刷新列表
            loadEvals();
          }}
        />
      )}
    </div>
  );
};

export default EvalManagement;

