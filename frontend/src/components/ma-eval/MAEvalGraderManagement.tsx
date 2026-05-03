/**
 * MA Eval Grader 管理组件
 *
 * CRUD + 预置 Grader 展示 + prompt 模板编辑 + 可用变量面板
 */

import React, { useState, useEffect, useRef } from 'react';
import {
  Card, Button, Table, Modal, Form, Input, message,
  Popconfirm, Space, Tag, Typography, Spin, Select, Row, Col, Tooltip
} from 'antd';
import {
  PlusOutlined, EditOutlined, DeleteOutlined,
  EyeOutlined, CopyOutlined, HistoryOutlined
} from '@ant-design/icons';
import { maEvalApi } from '../../services/maEvalApi';
import type { MAEvalGrader, MAEvalGraderType, MALLMNodeType } from '../../types/maEval';
import VersionHistoryDrawer from '../VersionHistoryDrawer';

const { Text } = Typography;
const { TextArea } = Input;

const NODE_TYPE_LABELS: Record<MALLMNodeType, string> = {
  ma_simulator: 'Simulator',
  ma_facilitator_trust: 'Trust 分析',
  ma_facilitator_stage: 'Stage 判断',
  ma_facilitator_state: 'State 更新',
  ma_facilitator_info_extractor: '信息提取',
  ma_facilitator_divergence: '发散检测',
  ma_customer: 'Customer AI',
  ma_intent_detector: '结束检测',
};

const CONVERSATION_VARIABLES = [
  { name: 'scene_name', desc: '场景名称' },
  { name: 'role_name', desc: '客户角色名' },
  { name: 'role_info', desc: '角色详细信息' },
  { name: 'visit_goal', desc: '拜访目标' },
  { name: 'key_messages', desc: '关键信息列表' },
  { name: 'objection_qa', desc: '异议问答' },
  { name: 'variant', desc: '场景变体 (classic/h)' },
  { name: 'dialog_history', desc: '完整对话历史' },
  { name: 'turn_count', desc: '总轮数' },
  { name: 'psychological_state', desc: '最终心理状态 JSON' },
  { name: 'extracted_info', desc: '信息提取器累积结果' },
  { name: 'divergence_log', desc: '发散记录' },
  { name: 'concern_status', desc: '关注点状态' },
  { name: 'objection_status', desc: '异议状态' },
  { name: 'trust_level', desc: '信任度' },
  { name: 'final_stage', desc: '最终对话环节' },
  { name: 'commitment_status', desc: '承诺状态' },
  { name: 'simulator_name', desc: 'Simulator 名称' },
  { name: 'simulator_description', desc: 'Simulator 描述' },
  { name: 'ending_reason', desc: '对话结束原因' },
  { name: 'facilitator_mode', desc: 'single / multi' },
];

const NODE_VARIABLES = [
  { name: 'node_type', desc: '节点类型' },
  { name: 'system_prompt', desc: '节点系统 prompt' },
  { name: 'user_message', desc: '节点用户输入' },
  { name: 'llm_output', desc: '节点 LLM 输出' },
  { name: 'turn_number', desc: '所在轮次' },
];

const MAEvalGraderManagement: React.FC = () => {
  const [graders, setGraders] = useState<MAEvalGrader[]>([]);
  const [loading, setLoading] = useState(false);
  const [modalVisible, setModalVisible] = useState(false);
  const [editingGrader, setEditingGrader] = useState<MAEvalGrader | null>(null);
  const [viewGrader, setViewGrader] = useState<MAEvalGrader | null>(null);
  const [currentType, setCurrentType] = useState<MAEvalGraderType>('conversation');
  const [form] = Form.useForm();
  const textAreaRef = useRef<any>(null);
  const cursorRef = useRef({ start: 0, end: 0 });
  const [historyOpen, setHistoryOpen] = useState(false);
  const [historyGraderId, setHistoryGraderId] = useState('');

  const loadGraders = async () => {
    setLoading(true);
    try {
      const res = await maEvalApi.graders.getAll();
      if (res.data.success) {
        setGraders(res.data.data);
      }
    } catch {
      message.error('加载 Grader 列表失败');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { loadGraders(); }, []);

  const handleCreate = () => {
    setEditingGrader(null);
    setCurrentType('conversation');
    form.resetFields();
    setModalVisible(true);
  };

  const handleEdit = (grader: MAEvalGrader) => {
    setEditingGrader(grader);
    setCurrentType(grader.grader_type);
    form.setFieldsValue({
      name: grader.name,
      description: grader.description || '',
      prompt_template: grader.prompt_template,
      grader_type: grader.grader_type,
      applicable_node_types: grader.applicable_node_types || [],
    });
    setModalVisible(true);
  };

  const handleCopy = (grader: MAEvalGrader) => {
    setEditingGrader(null);
    setCurrentType(grader.grader_type);
    form.setFieldsValue({
      name: `${grader.name} (副本)`,
      description: grader.description || '',
      prompt_template: grader.prompt_template,
      grader_type: grader.grader_type,
      applicable_node_types: grader.applicable_node_types || [],
    });
    setModalVisible(true);
  };

  const handleSubmit = async () => {
    try {
      const values = await form.validateFields();
      if (editingGrader) {
        await maEvalApi.graders.update(editingGrader.id, values);
        message.success('更新成功');
      } else {
        await maEvalApi.graders.create(values);
        message.success('创建成功');
      }
      setModalVisible(false);
      loadGraders();
    } catch (err: any) {
      if (err.response?.data?.error) {
        message.error(err.response.data.error);
      }
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await maEvalApi.graders.delete(id);
      message.success('删除成功');
      loadGraders();
    } catch (err: any) {
      message.error(err.response?.data?.error || '删除失败');
    }
  };

  const insertVariable = (varName: string) => {
    const tpl = form.getFieldValue('prompt_template') || '';
    const { start, end } = cursorRef.current;
    const insertion = `{{${varName}}}`;
    const newTpl = tpl.slice(0, start) + insertion + tpl.slice(end);
    form.setFieldValue('prompt_template', newTpl);
    const newPos = start + insertion.length;
    cursorRef.current = { start: newPos, end: newPos };
  };

  const columns = [
    {
      title: '名称',
      dataIndex: 'name',
      width: 180,
      render: (name: string, record: MAEvalGrader) => (
        <Space>
          <Text strong>{name}</Text>
          {record.is_preset && <Tag color="blue">预置</Tag>}
        </Space>
      ),
    },
    {
      title: '类型',
      dataIndex: 'grader_type',
      width: 100,
      render: (type: MAEvalGraderType) => (
        <Tag color={type === 'conversation' ? 'green' : 'purple'}>
          {type === 'conversation' ? '对话级' : '节点级'}
        </Tag>
      ),
    },
    {
      title: '描述',
      dataIndex: 'description',
      ellipsis: true,
    },
    {
      title: '适用节点',
      dataIndex: 'applicable_node_types',
      width: 200,
      render: (types: MALLMNodeType[] | null) => {
        if (!types || types.length === 0) return <Text type="secondary">全部</Text>;
        return types.map(t => (
          <Tag key={t} style={{ fontSize: 11 }}>{NODE_TYPE_LABELS[t] || t}</Tag>
        ));
      },
    },
    {
      title: '操作',
      width: 200,
      render: (_: any, record: MAEvalGrader) => (
        <Space size="small">
          <Tooltip title="查看">
            <Button
              type="text" size="small" icon={<EyeOutlined />}
              onClick={() => setViewGrader(record)}
            />
          </Tooltip>
          <Tooltip title="复制">
            <Button
              type="text" size="small" icon={<CopyOutlined />}
              onClick={() => handleCopy(record)}
            />
          </Tooltip>
          <Tooltip title="编辑">
            <Button
              type="text" size="small" icon={<EditOutlined />}
              onClick={() => handleEdit(record)}
            />
          </Tooltip>
          <Tooltip title="版本历史">
            <Button
              type="text" size="small" icon={<HistoryOutlined />}
              onClick={() => { setHistoryGraderId(record.id); setHistoryOpen(true); }}
            />
          </Tooltip>
          {!record.is_preset && (
            <Popconfirm
              title="确认删除？"
              onConfirm={() => handleDelete(record.id)}
            >
              <Tooltip title="删除">
                <Button type="text" size="small" danger icon={<DeleteOutlined />} />
              </Tooltip>
            </Popconfirm>
          )}
        </Space>
      ),
    },
  ];

  const variables = currentType === 'llm_node'
    ? [...CONVERSATION_VARIABLES, ...NODE_VARIABLES]
    : CONVERSATION_VARIABLES;

  return (
    <>
      <Card
        title="MA Eval Grader 管理"
        extra={<Button type="primary" icon={<PlusOutlined />} onClick={handleCreate}>新建 Grader</Button>}
      >
        <Spin spinning={loading}>
          <Table
            columns={columns as any}
            dataSource={graders}
            rowKey="id"
            size="small"
            pagination={false}
          />
        </Spin>
      </Card>

      {/* 新建/编辑 Modal */}
      <Modal
        title={editingGrader ? '编辑 Grader' : '新建 Grader'}
        open={modalVisible}
        onOk={handleSubmit}
        onCancel={() => setModalVisible(false)}
        width={960}
        okText="保存"
      >
        <Row gutter={16}>
          <Col span={16}>
            <Form form={form} layout="vertical">
              <Form.Item name="name" label="名称" rules={[{ required: true }]}>
                <Input />
              </Form.Item>
              <Form.Item name="description" label="描述">
                <Input />
              </Form.Item>
              <Form.Item name="grader_type" label="类型" initialValue="conversation">
                <Select onChange={(v: MAEvalGraderType) => setCurrentType(v)}>
                  <Select.Option value="conversation">对话级</Select.Option>
                  <Select.Option value="llm_node">节点级</Select.Option>
                </Select>
              </Form.Item>
              {currentType === 'llm_node' && (
                <Form.Item name="applicable_node_types" label="适用节点类型">
                  <Select mode="multiple" placeholder="留空=适用所有节点">
                    {Object.entries(NODE_TYPE_LABELS).map(([k, v]) => (
                      <Select.Option key={k} value={k}>{v}</Select.Option>
                    ))}
                  </Select>
                </Form.Item>
              )}
              <Form.Item
                name="prompt_template"
                label="Prompt 模板"
                rules={[{ required: true, message: '请输入 prompt 模板' }]}
              >
                <TextArea
                  ref={textAreaRef}
                  rows={14}
                  placeholder="使用 {{变量名}} 引用变量，如 {{dialog_history}}"
                  onSelect={(e: any) => {
                    cursorRef.current = {
                      start: e.target.selectionStart,
                      end: e.target.selectionEnd,
                    };
                  }}
                />
              </Form.Item>
            </Form>
          </Col>
          <Col span={8}>
            <Card title="可用变量" size="small" style={{ maxHeight: 560, overflow: 'auto' }}>
              {currentType === 'llm_node' && (
                <>
                  <Text type="secondary" style={{ fontSize: 12 }}>节点级专用</Text>
                  {NODE_VARIABLES.map(v => (
                    <div
                      key={v.name}
                      style={{ cursor: 'pointer', padding: '2px 0', borderBottom: '1px solid #f0f0f0' }}
                      onClick={() => insertVariable(v.name)}
                    >
                      <Tag color="purple" style={{ cursor: 'pointer' }}>{`{{${v.name}}}`}</Tag>
                      <Text type="secondary" style={{ fontSize: 11 }}>{v.desc}</Text>
                    </div>
                  ))}
                  <div style={{ height: 8 }} />
                  <Text type="secondary" style={{ fontSize: 12 }}>对话级通用</Text>
                </>
              )}
              {CONVERSATION_VARIABLES.map(v => (
                <div
                  key={v.name}
                  style={{ cursor: 'pointer', padding: '2px 0', borderBottom: '1px solid #f0f0f0' }}
                  onClick={() => insertVariable(v.name)}
                >
                  <Tag color="green" style={{ cursor: 'pointer' }}>{`{{${v.name}}}`}</Tag>
                  <Text type="secondary" style={{ fontSize: 11 }}>{v.desc}</Text>
                </div>
              ))}
            </Card>
          </Col>
        </Row>
      </Modal>

      {/* 查看 Modal */}
      <Modal
        title={viewGrader ? `查看：${viewGrader.name}` : '查看 Grader'}
        open={!!viewGrader}
        onCancel={() => setViewGrader(null)}
        footer={null}
        width={720}
      >
        {viewGrader && (
          <div>
            <p><Text strong>类型：</Text>
              <Tag color={viewGrader.grader_type === 'conversation' ? 'green' : 'purple'}>
                {viewGrader.grader_type === 'conversation' ? '对话级' : '节点级'}
              </Tag>
            </p>
            <p><Text strong>描述：</Text> {viewGrader.description || '无'}</p>
            {viewGrader.applicable_node_types && viewGrader.applicable_node_types.length > 0 && (
              <p><Text strong>适用节点：</Text>
                {viewGrader.applicable_node_types.map(t => (
                  <Tag key={t}>{NODE_TYPE_LABELS[t] || t}</Tag>
                ))}
              </p>
            )}
            <p><Text strong>Prompt 模板：</Text></p>
            <pre style={{
              background: '#f5f5f5', padding: 12, borderRadius: 4,
              maxHeight: 400, overflow: 'auto', whiteSpace: 'pre-wrap', fontSize: 13
            }}>
              {viewGrader.prompt_template}
            </pre>
          </div>
        )}
      </Modal>

      <VersionHistoryDrawer
        open={historyOpen}
        onClose={() => setHistoryOpen(false)}
        sourceTable="ma_eval_graders"
        sourceId={historyGraderId}
        title="Grader 版本历史"
        onRollback={loadGraders}
      />
    </>
  );
};

export default MAEvalGraderManagement;
