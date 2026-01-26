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
  Popconfirm, Space, Tag, Typography, Spin, Empty, Row, Col, Tooltip, Tabs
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
        await manasimEvalApi.graders.update(editingGrader.id, values);
        message.success('更新成功');
      } else {
        await manasimEvalApi.graders.create(values);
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
  
  // 再按预置/自定义分离
  const presetConversationGraders = conversationGraders.filter(g => g.is_preset);
  const customConversationGraders = conversationGraders.filter(g => !g.is_preset);
  const presetNodeGraders = nodeGraders.filter(g => g.is_preset);
  const customNodeGraders = nodeGraders.filter(g => !g.is_preset);
  const presetEvaluationGraders = evaluationGraders.filter(g => g.is_preset);
  const customEvaluationGraders = evaluationGraders.filter(g => !g.is_preset);

  const columns = [
    {
      title: '名称',
      dataIndex: 'name',
      key: 'name',
      render: (text: string, record: ManasimEvalGrader) => (
        <Space direction="vertical" size={0}>
          <Space>
            <Text strong>{text}</Text>
            {record.is_preset && <Tag color="blue">预置</Tag>}
          </Space>
          {record.description && (
            <Text type="secondary" style={{ fontSize: '12px' }}>
              {record.description}
            </Text>
          )}
        </Space>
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
      width: 250,
      render: (_: any, record: ManasimEvalGrader) => (
        <Space>
          <Button 
            icon={<EyeOutlined />}
            onClick={() => handleView(record)}
          >
            查看
          </Button>
          <Button 
            icon={<CopyOutlined />}
            onClick={() => handleCopy(record)}
          >
            复制
          </Button>
          <Button
            icon={<DownloadOutlined />}
            onClick={() => handleExportSingle(record)}
          />
          {!record.is_preset && (
            <>
              <Button 
                icon={<EditOutlined />}
                onClick={() => handleEdit(record)}
              />
              <Popconfirm
                title="确定要删除这个 Grader 吗？"
                onConfirm={() => handleDelete(record.id)}
                okText="确定"
                cancelText="取消"
              >
                <Button danger icon={<DeleteOutlined />} />
              </Popconfirm>
            </>
          )}
        </Space>
      )
    }
  ];

  // 渲染 Grader 卡片列表
  const renderGraderCards = (graderList: ManasimEvalGrader[]) => (
            <Row gutter={[16, 16]}>
      {graderList.map(grader => (
                <Col key={grader.id} xs={24} sm={12} md={6}>
                  <Card 
                    size="small"
                    hoverable
                    onClick={() => handleView(grader)}
                  >
                    <Space direction="vertical" size={4} style={{ width: '100%' }}>
                      <Text strong>{grader.name}</Text>
                      <Text type="secondary" style={{ fontSize: '12px' }}>
                        {grader.description}
                      </Text>
                      <Space style={{ marginTop: '8px' }}>
                        <Button size="small" onClick={(e) => { e.stopPropagation(); handleView(grader); }}>
                          查看
                        </Button>
                        <Button size="small" onClick={(e) => { e.stopPropagation(); handleCopy(grader); }}>
                          复制
                        </Button>
                      </Space>
                    </Space>
                  </Card>
                </Col>
              ))}
            </Row>
  );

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
              <>
                {/* 导入导出工具栏 */}
                <div style={{ marginBottom: 16, display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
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
                </div>

                {/* 对话级 - 预置 */}
                <Card 
                  title="预置 Grader"
                  style={{ marginBottom: '16px' }}
                  extra={
                    presetConversationGraders.length === 0 && (
                      <Button 
                        type="primary"
                        icon={<ThunderboltOutlined />}
                        onClick={handleAddPresets}
                      >
                        添加预置模板
                      </Button>
                    )
                  }
                >
                  <Spin spinning={loading}>
                    {presetConversationGraders.length === 0 ? (
                      <Empty description="暂无预置 Grader，点击上方按钮添加" />
                    ) : renderGraderCards(presetConversationGraders)}
        </Spin>
      </Card>

                {/* 对话级 - 自定义 */}
      <Card 
        title="自定义 Grader"
        extra={
          <Button 
            type="primary" 
            icon={<PlusOutlined />}
            onClick={() => {
              setEditingGrader(null);
              form.resetFields();
              setModalVisible(true);
            }}
          >
            新建 Grader
          </Button>
        }
      >
        <Spin spinning={loading}>
                    {customConversationGraders.length === 0 ? (
            <Empty description="暂无自定义 Grader" />
          ) : (
            <Table 
                        dataSource={customConversationGraders}
                        columns={columns}
                        rowKey="id"
                        pagination={false}
                      />
                    )}
                  </Spin>
                </Card>
              </>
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
              <>
                {/* 导入导出工具栏 */}
                <div style={{ marginBottom: 16, display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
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
                </div>

                {/* 节点级 - 预置 */}
                <Card 
                  title={
                    <Space>
                      <span>预置 Grader</span>
                      <Tooltip title="节点级 Grader 用于评估单个 LLM 调用的输入输出质量">
                        <Tag color="orange">节点级</Tag>
                      </Tooltip>
                    </Space>
                  }
                  style={{ marginBottom: '16px' }}
                >
                  <Spin spinning={loading}>
                    {presetNodeGraders.length === 0 ? (
                      <Empty description="暂无节点级预置 Grader" />
                    ) : renderGraderCards(presetNodeGraders)}
                  </Spin>
                </Card>

                {/* 节点级 - 自定义 */}
                <Card 
                  title="自定义 Grader"
                  extra={
                    <Button 
                      type="primary" 
                      icon={<PlusOutlined />}
                      onClick={() => {
                        setEditingGrader(null);
                        form.resetFields();
                        setModalVisible(true);
                      }}
                    >
                      新建节点级 Grader
                    </Button>
                  }
                >
                  <Spin spinning={loading}>
                    {customNodeGraders.length === 0 ? (
                      <Empty description="暂无自定义节点级 Grader" />
                    ) : (
                      <Table 
                        dataSource={customNodeGraders}
              columns={columns}
              rowKey="id"
              pagination={false}
            />
          )}
        </Spin>
      </Card>
              </>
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
              <>
                {/* 导入导出工具栏 */}
                <div style={{ marginBottom: 16, display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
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
                </div>

                {/* 评估级 - 预置 */}
                <Card 
                  title={
                    <Space>
                      <span>预置 Grader</span>
                      <Tooltip title="评估级 Grader 用于评估 ManaSim「评估-能力分析」和「评估-可能结果」的输出质量">
                        <Tag color="purple">评估级</Tag>
                      </Tooltip>
                    </Space>
                  }
                  style={{ marginBottom: '16px' }}
                >
                  <Spin spinning={loading}>
                    {presetEvaluationGraders.length === 0 ? (
                      <Empty description="暂无评估级预置 Grader" />
                    ) : renderGraderCards(presetEvaluationGraders)}
                  </Spin>
                </Card>

                {/* 评估级 - 自定义 */}
                <Card 
                  title="自定义 Grader"
                  extra={
                    <Button 
                      type="primary" 
                      icon={<PlusOutlined />}
                      onClick={() => {
                        setEditingGrader(null);
                        form.resetFields();
                        setModalVisible(true);
                      }}
                    >
                      新建评估级 Grader
                    </Button>
                  }
                >
                  <Spin spinning={loading}>
                    {customEvaluationGraders.length === 0 ? (
                      <Empty description="暂无自定义评估级 Grader" />
                    ) : (
                      <Table 
                        dataSource={customEvaluationGraders}
                        columns={columns}
                        rowKey="id"
                        pagination={false}
                      />
                    )}
                  </Spin>
                </Card>
              </>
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



