/**
 * MA Simulator 管理组件
 *
 * 管理 Multi-Agent 模块的 Simulator（扮演销售的 AI）
 */

import React, { useState, useEffect, useMemo } from 'react';
import {
  Card, Button, Input, Select, Space, Typography, Row, Col,
  Popconfirm, message, Empty, Spin, Form, Tag, Tooltip
} from 'antd';
import {
  PlusOutlined, DeleteOutlined, SaveOutlined, SearchOutlined,
  RobotOutlined
} from '@ant-design/icons';
import maApi from '../services/maApi';
import type { MASimulator } from '../types/ma';

const { TextArea } = Input;
const { Text } = Typography;

const MODEL_OPTIONS = [
  { value: 'qwen-plus', label: 'Qwen Plus（推荐）' },
  { value: 'qwen-turbo', label: 'Qwen Turbo（快速）' },
  { value: 'qwen-max', label: 'Qwen Max（高质量）' },
  { value: 'gpt-4o-mini', label: 'GPT-4o Mini' },
  { value: 'gpt-4o', label: 'GPT-4o' }
];

const PRESET_TAGS = [
  { label: '专业型', color: 'green' },
  { label: '激进型', color: 'volcano' },
  { label: '保守型', color: 'blue' },
  { label: '新手', color: 'orange' },
  { label: '通用', color: 'default' }
];

const getTagColor = (tag: string): string => {
  const preset = PRESET_TAGS.find(p => p.label === tag);
  return preset?.color || 'default';
};

const PROMPT_VARIABLES = [
  { name: '{{roleName}}', desc: '客户角色名' },
  { name: '{{detailedBackground}}', desc: '场景详细背景' },
  { name: '{{keyMessages}}', desc: '待传递的关键信息' },
  { name: '{{objectionInfo}}', desc: '异议信息' },
  { name: '{{dialog_history}}', desc: '对话历史' },
  { name: '{{visitGoal}}', desc: '拜访目标' },
];

const MASimulatorManagement: React.FC = () => {
  const [simulators, setSimulators] = useState<MASimulator[]>([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [isCreating, setIsCreating] = useState(false);
  const [searchText, setSearchText] = useState('');
  const [form] = Form.useForm();

  const loadSimulators = async () => {
    try {
      setLoading(true);
      const res = await maApi.simulators.getAll();
      if (res.data.data) {
        setSimulators(res.data.data);
      }
    } catch {
      message.error('加载 Simulator 列表失败');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { loadSimulators(); }, []);

  const filteredSimulators = useMemo(() =>
    simulators.filter(s =>
      s.name.toLowerCase().includes(searchText.toLowerCase()) ||
      (s.description || '').toLowerCase().includes(searchText.toLowerCase())
    ), [simulators, searchText]);

  const handleSelect = (sim: MASimulator) => {
    setSelectedId(sim.id);
    setIsCreating(false);
    form.setFieldsValue({
      name: sim.name,
      description: sim.description || '',
      system_prompt: sim.system_prompt,
      model: sim.model,
      tags: sim.tags || [],
      variant: sim.variant || null
    });
  };

  const handleCreate = () => {
    setSelectedId(null);
    setIsCreating(true);
    form.resetFields();
    form.setFieldsValue({ model: 'qwen-plus', tags: [], variant: null });
  };

  const handleSave = async () => {
    try {
      const values = await form.validateFields();
      setSaving(true);

      if (isCreating) {
        const res = await maApi.simulators.create({
          name: values.name,
          description: values.description || undefined,
          system_prompt: values.system_prompt,
          model: values.model,
          tags: values.tags || [],
          variant: values.variant || null
        });
        message.success('创建成功');
        setIsCreating(false);
        setSelectedId(res.data.data.id);
      } else if (selectedId) {
        await maApi.simulators.update(selectedId, {
          name: values.name,
          description: values.description || null,
          system_prompt: values.system_prompt,
          model: values.model,
          tags: values.tags || [],
          variant: values.variant || null
        });
        message.success('保存成功');
      }
      await loadSimulators();
    } catch {
      message.error('保存失败');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await maApi.simulators.delete(id);
      message.success('删除成功');
      if (selectedId === id) {
        setSelectedId(null);
        form.resetFields();
      }
      await loadSimulators();
    } catch {
      message.error('删除失败');
    }
  };

  return (
    <Row gutter={16} style={{ height: '100%' }}>
      {/* 左侧列表 */}
      <Col span={8}>
        <Card
          title="Simulator 列表"
          size="small"
          extra={
            <Button type="primary" size="small" icon={<PlusOutlined />} onClick={handleCreate}>
              新建
            </Button>
          }
        >
          <Input
            placeholder="搜索..."
            prefix={<SearchOutlined />}
            value={searchText}
            onChange={e => setSearchText(e.target.value)}
            style={{ marginBottom: 12 }}
            allowClear
          />

          {loading ? (
            <div style={{ textAlign: 'center', padding: 40 }}><Spin /></div>
          ) : filteredSimulators.length === 0 ? (
            <Empty description="暂无 Simulator" />
          ) : (
            <div style={{ maxHeight: 500, overflow: 'auto' }}>
              {filteredSimulators.map(sim => (
                <Card
                  key={sim.id}
                  size="small"
                  hoverable
                  onClick={() => handleSelect(sim)}
                  style={{
                    marginBottom: 8,
                    cursor: 'pointer',
                    borderColor: selectedId === sim.id ? '#1890ff' : undefined,
                    backgroundColor: selectedId === sim.id ? '#e6f7ff' : undefined
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <Space>
                      <RobotOutlined />
                      <Text strong>{sim.name}</Text>
                      {!sim.is_active && <Tag color="red">禁用</Tag>}
                      {sim.variant && <Tag color="purple">{sim.variant}</Tag>}
                    </Space>
                    <Popconfirm title="确定删除？" onConfirm={(e) => { e?.stopPropagation(); handleDelete(sim.id); }}>
                      <Button
                        type="text" danger size="small" icon={<DeleteOutlined />}
                        onClick={e => e.stopPropagation()}
                      />
                    </Popconfirm>
                  </div>
                  {sim.description && (
                    <Text type="secondary" style={{ fontSize: 12, display: 'block', marginTop: 4 }}>
                      {sim.description}
                    </Text>
                  )}
                  {sim.tags?.length > 0 && (
                    <div style={{ marginTop: 4 }}>
                      {sim.tags.map((tag: string) => (
                        <Tag key={tag} color={getTagColor(tag)} style={{ fontSize: 11 }}>{tag}</Tag>
                      ))}
                    </div>
                  )}
                </Card>
              ))}
            </div>
          )}
        </Card>
      </Col>

      {/* 右侧编辑区 */}
      <Col span={16}>
        {!selectedId && !isCreating ? (
          <Card style={{ height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <Empty description="选择一个 Simulator 或新建" />
          </Card>
        ) : (
          <Card
            title={isCreating ? '新建 Simulator' : '编辑 Simulator'}
            size="small"
            extra={
              <Button type="primary" icon={<SaveOutlined />} onClick={handleSave} loading={saving}>
                保存
              </Button>
            }
          >
            <Form form={form} layout="vertical" size="small">
              <Row gutter={12}>
                <Col span={12}>
                  <Form.Item name="name" label="名称" rules={[{ required: true, message: '必填' }]}>
                    <Input placeholder="如：专业销售代表" />
                  </Form.Item>
                </Col>
                <Col span={6}>
                  <Form.Item name="model" label="模型">
                    <Select options={MODEL_OPTIONS} />
                  </Form.Item>
                </Col>
                <Col span={6}>
                  <Form.Item name="variant" label="变体">
                    <Select
                      allowClear
                      placeholder="不限"
                      options={[
                        { value: 'classic', label: 'Classic' },
                        { value: 'h', label: 'H 版' }
                      ]}
                    />
                  </Form.Item>
                </Col>
              </Row>

              <Form.Item name="description" label="描述">
                <Input placeholder="简短描述该 Simulator 的特点" />
              </Form.Item>

              <Form.Item name="tags" label="标签">
                <Select
                  mode="tags"
                  placeholder="输入或选择标签"
                  options={PRESET_TAGS.map(t => ({ value: t.label, label: t.label }))}
                />
              </Form.Item>

              <Form.Item
                name="system_prompt"
                label="系统提示词"
                rules={[{ required: true, message: '必填' }]}
              >
                <TextArea rows={16} placeholder="Simulator 的系统提示词..." style={{ fontFamily: 'monospace', fontSize: 12 }} />
              </Form.Item>

              <Card size="small" title="可用变量" style={{ marginTop: 8 }}>
                <Space wrap>
                  {PROMPT_VARIABLES.map(v => (
                    <Tooltip key={v.name} title={v.desc}>
                      <Tag color="blue" style={{ cursor: 'help' }}>{v.name}</Tag>
                    </Tooltip>
                  ))}
                </Space>
              </Card>
            </Form>
          </Card>
        )}
      </Col>
    </Row>
  );
};

export default MASimulatorManagement;
