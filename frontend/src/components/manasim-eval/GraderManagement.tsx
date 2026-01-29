/**
 * Grader 管理组件
 * 
 * 功能：
 * - 预置 Grader 展示
 * - 自定义 Grader 创建/编辑/删除
 */

import React, { useState, useEffect } from 'react';
import { 
  Card, Button, Table, Modal, Form, Input, message, 
  Popconfirm, Space, Tag, Typography, Spin, Empty, Tooltip, Tabs
} from 'antd';
import { 
  PlusOutlined, EditOutlined, DeleteOutlined, 
  CopyOutlined, EyeOutlined, ThunderboltOutlined,
  DownloadOutlined, UploadOutlined
} from '@ant-design/icons';
import { manasimEvalApi } from '../../services/manasimApi';
import type { ManasimEvalGrader, CreateGraderRequest } from '../../types/manasimEval';

const { Text, Paragraph } = Typography;
const { TextArea } = Input;

// 可用变量列表
const AVAILABLE_VARIABLES = [
  { name: '{{scenario_title}}', desc: '场景标题' },
  { name: '{{scenario_background}}', desc: '场景背景' },
  { name: '{{learner_goal}}', desc: '学员目标' },
  { name: '{{key_points}}', desc: '考点' },
  { name: '{{partner_name}}', desc: 'AI 下属姓名' },
  { name: '{{partner_bio}}', desc: 'AI 下属人设' },
  { name: '{{first_line}}', desc: 'AI 下属开场白' },
  { name: '{{dialog_history}}', desc: '完整对话历史' },
  { name: '{{turn_count}}', desc: '实际对话轮数' },
  { name: '{{final_tmi_state}}', desc: '最终 TMI 状态' },
  { name: '{{simulator_name}}', desc: 'Simulator 名称' }
];

const GraderManagement: React.FC = () => {
  const [graders, setGraders] = useState<ManasimEvalGrader[]>([]);
  const [loading, setLoading] = useState(false);
  const [modalVisible, setModalVisible] = useState(false);
  const [editingGrader, setEditingGrader] = useState<ManasimEvalGrader | null>(null);
  const [viewModalVisible, setViewModalVisible] = useState(false);
  const [viewingGrader, setViewingGrader] = useState<ManasimEvalGrader | null>(null);
  const [form] = Form.useForm();
  // 🔥 记录当前创建的 Grader 类型
  const [currentGraderType, setCurrentGraderType] = useState<'conversation' | 'llm_node' | 'evaluation'>('conversation');

  // 加载 Grader 列表
  const loadGraders = async () => {
    setLoading(true);
    try {
      const response = await manasimEvalApi.graders.getAll();
      if (response.data.success) {
        setGraders(response.data.data);
      }
    } catch (error) {
      message.error('加载 Grader 列表失败');
      console.error(error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadGraders();
  }, []);

  // 添加预置 Grader
  const handleAddPresets = async () => {
    try {
      const response = await manasimEvalApi.graders.addPresets();
      if (response.data.success) {
        message.success(response.data.message);
        loadGraders();
      }
    } catch (error) {
      message.error('添加预置 Grader 失败');
      console.error(error);
    }
  };

  // 创建/更新 Grader
  const handleSubmit = async (values: CreateGraderRequest) => {
    try {
      if (editingGrader) {
        // 更新时保持原有的 grader_type
        await manasimEvalApi.graders.update(editingGrader.id, {
          ...values,
          grader_type: editingGrader.grader_type  // 保持原类型
        });
        message.success('更新成功');
      } else {
        // 🔥 创建时使用当前选择的类型
        await manasimEvalApi.graders.create({
          ...values,
          grader_type: currentGraderType
        });
        message.success('创建成功');
      }
      setModalVisible(false);
      setEditingGrader(null);
      form.resetFields();
      loadGraders();
    } catch (error) {
      message.error(editingGrader ? '更新失败' : '创建失败');
      console.error(error);
    }
  };

  // 删除 Grader
  const handleDelete = async (id: string) => {
    try {
      await manasimEvalApi.graders.delete(id);
      message.success('删除成功');
      loadGraders();
    } catch (error: any) {
      message.error(error.response?.data?.error?.message || '删除失败');
      console.error(error);
    }
  };

  // 复制 Grader
  const handleCopy = (grader: ManasimEvalGrader) => {
    setEditingGrader(null);
    // 🔥 复制时保留原 Grader 的类型
    setCurrentGraderType(grader.grader_type || 'conversation');
    form.setFieldsValue({
      name: `${grader.name} (副本)`,
      description: grader.description,
      prompt_template: grader.prompt_template
    });
    setModalVisible(true);
  };

  // 查看 Grader
  const handleView = (grader: ManasimEvalGrader) => {
    setViewingGrader(grader);
    setViewModalVisible(true);
  };

  // 编辑 Grader
  const handleEdit = (grader: ManasimEvalGrader) => {
    setEditingGrader(grader);
    form.setFieldsValue({
      name: grader.name,
      description: grader.description,
      prompt_template: grader.prompt_template
    });
    setModalVisible(true);
  };

  // 插入变量
  const insertVariable = (variable: string) => {
    const currentValue = form.getFieldValue('prompt_template') || '';
    form.setFieldsValue({
      prompt_template: currentValue + variable
    });
  };

  // ========== 导出功能 ==========
  const handleExportAll = (graderList: ManasimEvalGrader[], filename: string) => {
    const exportData = graderList.map(g => ({
      name: g.name,
      description: g.description,
      prompt_template: g.prompt_template,
      grader_type: g.grader_type || 'conversation'
    }));
    const blob = new Blob([JSON.stringify(exportData, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
    message.success(`已导出 ${exportData.length} 个 Grader`);
  };

  const handleExportSingle = (grader: ManasimEvalGrader) => {
    const exportData = {
      name: grader.name,
      description: grader.description,
      prompt_template: grader.prompt_template,
      grader_type: grader.grader_type || 'conversation'
    };
    const blob = new Blob([JSON.stringify(exportData, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `grader_${grader.name}.json`;
    a.click();
    URL.revokeObjectURL(url);
    message.success('导出成功');
  };

  // ========== 导入功能 ==========
  const handleImport = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    try {
      const text = await file.text();
      const data = JSON.parse(text);
      
      // 支持单个或数组
      const items = Array.isArray(data) ? data : [data];
      
      let successCount = 0;
      let failCount = 0;
      
      for (const item of items) {
        if (!item.name || !item.prompt_template) {
          failCount++;
          continue;
        }
        try {
          await manasimEvalApi.graders.create({
            name: item.name,
            description: item.description || '',
            prompt_template: item.prompt_template,
            grader_type: item.grader_type || 'conversation'
          });
          successCount++;
        } catch {
          failCount++;
        }
      }
      
      message.success(`导入完成：成功 ${successCount} 个，失败 ${failCount} 个`);
      loadGraders();
    } catch (error) {
      message.error('导入失败：JSON 格式错误');
    }
    
    // 清空 input 以便再次选择同一文件
    event.target.value = '';
  };

  // 🔥 按类型分离 Grader：对话级 vs 节点级 vs 评估级
  const conversationGraders = graders.filter(g => g.grader_type === 'conversation' || !g.grader_type);
  const nodeGraders = graders.filter(g => g.grader_type === 'llm_node');
  const evaluationGraders = graders.filter(g => g.grader_type === 'evaluation');
  
  // 检查是否有预置对话级 Grader（用于显示"添加预置模板"按钮）
  const hasPresetConversationGraders = conversationGraders.some(g => g.is_preset);

  // 表格列定义 - 统一样式
  const tableColumns = [
    {
      title: '名称',
      dataIndex: 'name',
      key: 'name',
      width: 200,
      render: (text: string, record: ManasimEvalGrader) => (
        <Space>
          <Text strong>{text}</Text>
          {record.is_preset && <Tag color="blue">预置</Tag>}
        </Space>
      )
    },
    {
      title: '描述',
      dataIndex: 'description',
      key: 'description',
      ellipsis: true,
      render: (text: string) => (
        <Text type="secondary">{text || '-'}</Text>
      )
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
      render: (_: any, record: ManasimEvalGrader) => (
        <Space size="small">
          <Button 
            size="small"
            icon={<EyeOutlined />}
            onClick={() => handleView(record)}
          >
            查看
          </Button>
          <Button 
            size="small"
            icon={<CopyOutlined />}
            onClick={() => handleCopy(record)}
          >
            复制
          </Button>
          <Button
            size="small"
            icon={<DownloadOutlined />}
            onClick={() => handleExportSingle(record)}
          />
          <Button 
            size="small"
            icon={<EditOutlined />}
            onClick={() => handleEdit(record)}
          />
          <Popconfirm
            title={record.is_preset 
              ? "这是预置 Grader，确定要删除吗？删除后需要重新添加预置模板才能恢复。" 
              : "确定要删除这个 Grader 吗？"}
            onConfirm={() => handleDelete(record.id)}
            okText="确定删除"
            cancelText="取消"
            okButtonProps={{ danger: true }}
          >
            <Button size="small" danger icon={<DeleteOutlined />} />
          </Popconfirm>
        </Space>
      )
    }
  ];

  return (
    <div>
      <Tabs
        defaultActiveKey="conversation"
        items={[
          {
            key: 'conversation',
            label: (
              <Space>
                对话级 Grader
                <Tag color="blue">{conversationGraders.length}</Tag>
              </Space>
            ),
            children: (
              <Card
                title="对话级 Grader"
                extra={
                  <Space>
                    {!hasPresetConversationGraders && (
                      <Button 
                        icon={<ThunderboltOutlined />}
                        onClick={handleAddPresets}
                      >
                        添加预置模板
                      </Button>
                    )}
                    <Button
                      icon={<DownloadOutlined />}
                      onClick={() => handleExportAll(conversationGraders, 'graders_conversation.json')}
                      disabled={conversationGraders.length === 0}
                    >
                      导出全部
                    </Button>
                    <Button icon={<UploadOutlined />}>
                      <label style={{ cursor: 'pointer' }}>
                        导入
                        <input
                          type="file"
                          accept=".json"
                          style={{ display: 'none' }}
                          onChange={handleImport}
                        />
                      </label>
                    </Button>
                    <Button 
                      type="primary" 
                      icon={<PlusOutlined />}
                      onClick={() => {
                        setEditingGrader(null);
                        setCurrentGraderType('conversation');  // 🔥 对话级
                        form.resetFields();
                        setModalVisible(true);
                      }}
                    >
                      新建 Grader
                    </Button>
                  </Space>
                }
              >
                <Spin spinning={loading}>
                  <Table 
                    dataSource={conversationGraders}
                    columns={tableColumns}
                    rowKey="id"
                    pagination={false}
                    size="middle"
                    locale={{ emptyText: <Empty description="暂无对话级 Grader" /> }}
                  />
                </Spin>
              </Card>
            )
          },
          {
            key: 'llm_node',
            label: (
              <Space>
                节点级 Grader
                <Tag color="orange">{nodeGraders.length}</Tag>
              </Space>
            ),
            children: (
              <Card
                title={
                  <Space>
                    <span>节点级 Grader</span>
                    <Tooltip title="节点级 Grader 用于评估单个 LLM 调用的输入输出质量">
                      <Tag color="orange">节点级</Tag>
                    </Tooltip>
                  </Space>
                }
                extra={
                  <Space>
                    <Button
                      icon={<DownloadOutlined />}
                      onClick={() => handleExportAll(nodeGraders, 'graders_node.json')}
                      disabled={nodeGraders.length === 0}
                    >
                      导出全部
                    </Button>
                    <Button icon={<UploadOutlined />}>
                      <label style={{ cursor: 'pointer' }}>
                        导入
                        <input
                          type="file"
                          accept=".json"
                          style={{ display: 'none' }}
                          onChange={handleImport}
                        />
                      </label>
                    </Button>
                    <Button 
                      type="primary" 
                      icon={<PlusOutlined />}
                      onClick={() => {
                        setEditingGrader(null);
                        setCurrentGraderType('llm_node');  // 🔥 节点级
                        form.resetFields();
                        setModalVisible(true);
                      }}
                    >
                      新建节点级 Grader
                    </Button>
                  </Space>
                }
              >
                <Spin spinning={loading}>
                  <Table 
                    dataSource={nodeGraders}
                    columns={tableColumns}
                    rowKey="id"
                    pagination={false}
                    size="middle"
                    locale={{ emptyText: <Empty description="暂无节点级 Grader" /> }}
                  />
                </Spin>
              </Card>
            )
          },
          {
            key: 'evaluation',
            label: (
              <Space>
                评估级 Grader
                <Tag color="purple">{evaluationGraders.length}</Tag>
              </Space>
            ),
            children: (
              <Card
                title={
                  <Space>
                    <span>评估级 Grader</span>
                    <Tooltip title="评估级 Grader 用于评估 ManaSim「评估-能力分析」和「评估-可能结果」的输出质量">
                      <Tag color="purple">评估级</Tag>
                    </Tooltip>
                  </Space>
                }
                extra={
                  <Space>
                    <Button
                      icon={<DownloadOutlined />}
                      onClick={() => handleExportAll(evaluationGraders, 'graders_evaluation.json')}
                      disabled={evaluationGraders.length === 0}
                    >
                      导出全部
                    </Button>
                    <Button icon={<UploadOutlined />}>
                      <label style={{ cursor: 'pointer' }}>
                        导入
                        <input
                          type="file"
                          accept=".json"
                          style={{ display: 'none' }}
                          onChange={handleImport}
                        />
                      </label>
                    </Button>
                    <Button 
                      type="primary" 
                      icon={<PlusOutlined />}
                      onClick={() => {
                        setEditingGrader(null);
                        setCurrentGraderType('evaluation');  // 🔥 评估级
                        form.resetFields();
                        setModalVisible(true);
                      }}
                    >
                      新建评估级 Grader
                    </Button>
                  </Space>
                }
              >
                <Spin spinning={loading}>
                  <Table 
                    dataSource={evaluationGraders}
                    columns={tableColumns}
                    rowKey="id"
                    pagination={false}
                    size="middle"
                    locale={{ emptyText: <Empty description="暂无评估级 Grader" /> }}
                  />
                </Spin>
              </Card>
            )
          }
        ]}
      />

      {/* 创建/编辑 Grader 弹窗 */}
      <Modal
        title={editingGrader ? '编辑 Grader' : '新建 Grader'}
        open={modalVisible}
        onCancel={() => {
          setModalVisible(false);
          setEditingGrader(null);
          form.resetFields();
        }}
        onOk={() => form.submit()}
        okText={editingGrader ? '保存' : '创建'}
        cancelText="取消"
        width={800}
      >
        <Form
          form={form}
          layout="vertical"
          onFinish={handleSubmit}
        >
          <Form.Item
            name="name"
            label="Grader 名称"
            rules={[{ required: true, message: '请输入名称' }]}
          >
            <Input placeholder="例如：对话自然度" />
          </Form.Item>
          <Form.Item
            name="description"
            label="描述"
          >
            <Input placeholder="简要描述这个 Grader 的评估目的" />
          </Form.Item>
          <Form.Item
            name="prompt_template"
            label="提示词模板"
            rules={[{ required: true, message: '请输入提示词模板' }]}
            extra={
              <div style={{ marginTop: '8px' }}>
                <Text type="secondary">可用变量（点击插入）：</Text>
                <div style={{ marginTop: '4px' }}>
                  {AVAILABLE_VARIABLES.map(v => (
                    <Tooltip key={v.name} title={v.desc}>
                      <Tag 
                        style={{ cursor: 'pointer', marginBottom: '4px' }}
                        onClick={() => insertVariable(v.name)}
                      >
                        {v.name}
                      </Tag>
                    </Tooltip>
                  ))}
                </div>
              </div>
            }
          >
            <TextArea 
              rows={12} 
              placeholder="输入评分提示词，使用 {{变量名}} 引用变量"
            />
          </Form.Item>
        </Form>
      </Modal>

      {/* 查看 Grader 弹窗 */}
      <Modal
        title={viewingGrader?.name}
        open={viewModalVisible}
        onCancel={() => {
          setViewModalVisible(false);
          setViewingGrader(null);
        }}
        footer={[
          <Button key="copy" onClick={() => viewingGrader && handleCopy(viewingGrader)}>
            复制为新 Grader
          </Button>,
          <Button key="close" type="primary" onClick={() => setViewModalVisible(false)}>
            关闭
          </Button>
        ]}
        width={800}
      >
        {viewingGrader && (
          <div>
            <Paragraph>
              <Text type="secondary">描述：</Text>
              <Text>{viewingGrader.description || '无'}</Text>
            </Paragraph>
            <Paragraph>
              <Text type="secondary">提示词模板：</Text>
            </Paragraph>
            <pre style={{ 
              background: '#f5f5f5', 
              padding: '16px', 
              borderRadius: '4px',
              whiteSpace: 'pre-wrap',
              maxHeight: '400px',
              overflow: 'auto'
            }}>
              {viewingGrader.prompt_template}
            </pre>
          </div>
        )}
      </Modal>
    </div>
  );
};

export default GraderManagement;



