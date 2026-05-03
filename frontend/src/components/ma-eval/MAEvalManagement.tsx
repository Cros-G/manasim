/**
 * MA Eval 管理组件
 *
 * Eval Definition 列表 + 创建/编辑/删除/执行
 */

import React, { useState, useEffect } from 'react';
import {
  Card, Button, Table, Modal, Form, Input, message,
  Popconfirm, Space, Tag, Typography, Spin, Tooltip
} from 'antd';
import {
  PlusOutlined, EditOutlined, DeleteOutlined,
  PlayCircleOutlined, SettingOutlined
} from '@ant-design/icons';
import { maEvalApi } from '../../services/maEvalApi';
import type { MAEvalDefinition } from '../../types/maEval';
import MAEvalEditor from './MAEvalEditor';

const { Text } = Typography;

const MAEvalManagement: React.FC = () => {
  const [definitions, setDefinitions] = useState<MAEvalDefinition[]>([]);
  const [loading, setLoading] = useState(false);
  const [createModalVisible, setCreateModalVisible] = useState(false);
  const [editingEvalId, setEditingEvalId] = useState<string | null>(null);
  const [form] = Form.useForm();

  const loadDefinitions = async () => {
    setLoading(true);
    try {
      const res = await maEvalApi.definitions.getAll();
      if (res.data.success) {
        setDefinitions(res.data.data);
      }
    } catch {
      message.error('加载 Eval 列表失败');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { loadDefinitions(); }, []);

  const handleCreate = async () => {
    try {
      const values = await form.validateFields();
      await maEvalApi.definitions.create(values);
      message.success('创建成功');
      setCreateModalVisible(false);
      form.resetFields();
      loadDefinitions();
    } catch (err: any) {
      if (err.response?.data?.error) message.error(err.response.data.error);
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await maEvalApi.definitions.delete(id);
      message.success('删除成功');
      loadDefinitions();
    } catch (err: any) {
      message.error(err.response?.data?.error || '删除失败');
    }
  };

  const columns = [
    {
      title: '名称',
      dataIndex: 'name',
      render: (name: string) => <Text strong>{name}</Text>,
    },
    {
      title: '描述',
      dataIndex: 'description',
      ellipsis: true,
      render: (desc: string | null) => desc || <Text type="secondary">无</Text>,
    },
    {
      title: '状态',
      dataIndex: 'is_active',
      width: 80,
      render: (active: boolean) => (
        <Tag color={active ? 'green' : 'default'}>{active ? '启用' : '禁用'}</Tag>
      ),
    },
    {
      title: '创建时间',
      dataIndex: 'created_at',
      width: 180,
      render: (t: string) => new Date(t).toLocaleString('zh-CN'),
    },
    {
      title: '操作',
      width: 220,
      render: (_: any, record: MAEvalDefinition) => (
        <Space size="small">
          <Tooltip title="配置">
            <Button
              type="text" size="small" icon={<SettingOutlined />}
              onClick={() => setEditingEvalId(record.id)}
            />
          </Tooltip>
          <Tooltip title="执行">
            <Button
              type="text" size="small" icon={<PlayCircleOutlined />}
              style={{ color: '#52c41a' }}
              onClick={async () => {
                try {
                  const res = await maEvalApi.runs.execute(record.id);
                  if (res.data.success) {
                    message.success(`执行已启动 (Run: ${res.data.data.run_id.slice(0, 8)}...)`);
                  }
                } catch (err: any) {
                  message.error(err.response?.data?.error || '执行失败');
                }
              }}
            />
          </Tooltip>
          <Popconfirm
            title="确认删除？关联的 Task 也会一并删除。"
            onConfirm={() => handleDelete(record.id)}
          >
            <Tooltip title="删除">
              <Button type="text" size="small" danger icon={<DeleteOutlined />} />
            </Tooltip>
          </Popconfirm>
        </Space>
      ),
    },
  ];

  return (
    <>
      <Card
        title="Eval 管理"
        extra={
          <Button type="primary" icon={<PlusOutlined />}
            onClick={() => { form.resetFields(); setCreateModalVisible(true); }}>
            新建 Eval
          </Button>
        }
      >
        <Spin spinning={loading}>
          <Table
            columns={columns as any}
            dataSource={definitions}
            rowKey="id"
            size="small"
            pagination={false}
          />
        </Spin>
      </Card>

      {/* 创建 Modal */}
      <Modal
        title="新建 Eval"
        open={createModalVisible}
        onOk={handleCreate}
        onCancel={() => setCreateModalVisible(false)}
        okText="创建"
      >
        <Form form={form} layout="vertical">
          <Form.Item name="name" label="名称" rules={[{ required: true }]}>
            <Input placeholder="如：销售对话质量评估 v1" />
          </Form.Item>
          <Form.Item name="description" label="描述">
            <Input.TextArea rows={3} placeholder="评估目标和范围" />
          </Form.Item>
        </Form>
      </Modal>

      {/* 编辑 Drawer */}
      {editingEvalId && (
        <MAEvalEditor
          evalId={editingEvalId}
          visible={!!editingEvalId}
          onClose={() => { setEditingEvalId(null); loadDefinitions(); }}
        />
      )}
    </>
  );
};

export default MAEvalManagement;
