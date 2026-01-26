/**
 * ManaSim Simulator 设置弹窗
 * 
 * 功能：
 * - 查看/选择 Simulator
 * - 新增/编辑/删除 Simulator
 * - 编辑系统提示词和模型
 */

import React, { useState, useEffect } from 'react';
import {
  Modal, List, Button, Form, Input, Select, Space, Typography,
  Popconfirm, message, Empty, Spin, Card, Divider, Tag
} from 'antd';
import {
  PlusOutlined, DeleteOutlined, EditOutlined, CheckOutlined,
  RobotOutlined, DownloadOutlined, UploadOutlined
} from '@ant-design/icons';
import { simulatorApi, ManasimSimulator } from '../services/manasimApi';

const { TextArea } = Input;
const { Text, Title } = Typography;

// 可选模型列表
const MODEL_OPTIONS = [
  { value: 'qwen-plus', label: 'Qwen Plus（推荐）' },
  { value: 'qwen-turbo', label: 'Qwen Turbo（快速）' },
  { value: 'qwen-max', label: 'Qwen Max（高质量）' },
  { value: 'gpt-4o-mini', label: 'GPT-4o Mini' },
  { value: 'gpt-4o', label: 'GPT-4o' }
];

interface ManasimSimulatorModalProps {
  visible: boolean;
  selectedId: string | null;
  onSelect: (simulator: ManasimSimulator) => void;
  onCancel: () => void;
}

const ManasimSimulatorModal: React.FC<ManasimSimulatorModalProps> = ({
  visible,
  selectedId,
  onSelect,
  onCancel
}) => {
  const [simulators, setSimulators] = useState<ManasimSimulator[]>([]);
  const [loading, setLoading] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [isCreating, setIsCreating] = useState(false);
  const [form] = Form.useForm();

  // 加载 Simulator 列表
  const loadSimulators = async () => {
    try {
      setLoading(true);
      const res = await simulatorApi.getAll();
      if (res.data.success) {
        setSimulators(res.data.data);
      }
    } catch (error) {
      message.error('加载 Simulator 列表失败');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (visible) {
      loadSimulators();
      setEditingId(null);
      setIsCreating(false);
    }
  }, [visible]);

  // 开始编辑
  const handleEdit = (simulator: ManasimSimulator) => {
    setEditingId(simulator.id);
    setIsCreating(false);
    form.setFieldsValue({
      name: simulator.name,
      description: simulator.description,
      system_prompt: simulator.system_prompt,
      model: simulator.model
    });
  };

  // 开始创建
  const handleCreate = () => {
    setEditingId(null);
    setIsCreating(true);
    form.resetFields();
    form.setFieldsValue({
      model: 'qwen-plus'
    });
  };

  // 保存（创建或更新）
  const handleSave = async () => {
    try {
      const values = await form.validateFields();
      
      if (isCreating) {
        const res = await simulatorApi.create(values);
        if (res.data.success) {
          message.success('创建成功');
          loadSimulators();
          setIsCreating(false);
        }
      } else if (editingId) {
        const res = await simulatorApi.update(editingId, values);
        if (res.data.success) {
          message.success('更新成功');
          loadSimulators();
          setEditingId(null);
        }
      }
    } catch (error: any) {
      message.error(error.message || '保存失败');
    }
  };

  // 删除
  const handleDelete = async (id: string) => {
    try {
      const res = await simulatorApi.delete(id);
      if (res.data.success) {
        message.success('删除成功');
        loadSimulators();
        if (editingId === id) {
          setEditingId(null);
        }
      }
    } catch (error) {
      message.error('删除失败');
    }
  };

  // 选择并使用
  const handleSelect = (simulator: ManasimSimulator) => {
    onSelect(simulator);
  };

  // ========== 导出功能 ==========
  const handleExportAll = () => {
    const exportData = simulators.map(s => ({
      name: s.name,
      description: s.description,
      system_prompt: s.system_prompt,
      model: s.model
    }));
    const blob = new Blob([JSON.stringify(exportData, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'simulators.json';
    a.click();
    URL.revokeObjectURL(url);
    message.success(`已导出 ${exportData.length} 个 Simulator`);
  };

  const handleExportSingle = (simulator: ManasimSimulator) => {
    const exportData = {
      name: simulator.name,
      description: simulator.description,
      system_prompt: simulator.system_prompt,
      model: simulator.model
    };
    const blob = new Blob([JSON.stringify(exportData, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `simulator_${simulator.name}.json`;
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
        if (!item.name || !item.system_prompt) {
          failCount++;
          continue;
        }
        try {
          await simulatorApi.create({
            name: item.name,
            description: item.description || '',
            system_prompt: item.system_prompt,
            model: item.model || 'qwen-plus'
          });
          successCount++;
        } catch {
          failCount++;
        }
      }
      
      message.success(`导入完成：成功 ${successCount} 个，失败 ${failCount} 个`);
      loadSimulators();
    } catch (error) {
      message.error('导入失败：JSON 格式错误');
    }
    
    // 清空 input 以便再次选择同一文件
    event.target.value = '';
  };

  // 取消编辑
  const handleCancelEdit = () => {
    setEditingId(null);
    setIsCreating(false);
    form.resetFields();
  };

  // 获取当前编辑的 Simulator（或新建）
  const currentSimulator = editingId 
    ? simulators.find(s => s.id === editingId) 
    : null;

  return (
    <Modal
      title={
        <Space>
          <RobotOutlined />
          <span>Simulator 设置</span>
        </Space>
      }
      open={visible}
      onCancel={onCancel}
      footer={null}
      width={900}
      styles={{ body: { padding: 0 } }}
    >
      <div style={{ display: 'flex', height: 500 }}>
        {/* 左侧：列表 */}
        <div style={{ 
          width: 280, 
          borderRight: '1px solid #f0f0f0', 
          padding: 16,
          display: 'flex',
          flexDirection: 'column'
        }}>
          <div style={{ marginBottom: 12 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
              <Text strong>Simulator 列表</Text>
              <Button 
                type="primary" 
                size="small" 
                icon={<PlusOutlined />}
                onClick={handleCreate}
              >
                新建
              </Button>
            </div>
            <Space size={4}>
              <Button
                size="small"
                icon={<DownloadOutlined />}
                onClick={handleExportAll}
                disabled={simulators.length === 0}
              >
                导出
              </Button>
              <Button size="small" icon={<UploadOutlined />}>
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
            </Space>
          </div>
          
          <div style={{ flex: 1, overflow: 'auto' }}>
            {loading ? (
              <div style={{ textAlign: 'center', padding: 40 }}>
                <Spin />
              </div>
            ) : simulators.length === 0 ? (
              <Empty description="暂无 Simulator" />
            ) : (
              <List
                dataSource={simulators}
                renderItem={item => (
                  <Card
                    size="small"
                    hoverable
                    style={{ 
                      marginBottom: 8,
                      border: selectedId === item.id ? '2px solid #722ed1' : '1px solid #f0f0f0',
                      backgroundColor: editingId === item.id ? '#f9f0ff' : undefined
                    }}
                    onClick={() => handleEdit(item)}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                      <div style={{ flex: 1 }}>
                        <Text strong>{item.name}</Text>
                        {selectedId === item.id && (
                          <Tag color="purple" style={{ marginLeft: 8 }}>当前</Tag>
                        )}
                        <div>
                          <Text type="secondary" style={{ fontSize: 12 }}>
                            {item.description || '无描述'}
                          </Text>
                        </div>
                        <div>
                          <Tag color="blue" style={{ fontSize: 10 }}>{item.model}</Tag>
                        </div>
                      </div>
                      <Space size={4}>
                        <Button
                          type="link"
                          size="small"
                          icon={<CheckOutlined />}
                          onClick={(e) => {
                            e.stopPropagation();
                            handleSelect(item);
                          }}
                        />
                        <Button
                          type="link"
                          size="small"
                          icon={<DownloadOutlined />}
                          onClick={(e) => {
                            e.stopPropagation();
                            handleExportSingle(item);
                          }}
                        />
                        <Popconfirm
                          title="确定删除此 Simulator？"
                          onConfirm={() => handleDelete(item.id)}
                          onCancel={(e) => e?.stopPropagation()}
                        >
                          <Button
                            type="link"
                            size="small"
                            danger
                            icon={<DeleteOutlined />}
                            onClick={(e) => e.stopPropagation()}
                          />
                        </Popconfirm>
                      </Space>
                    </div>
                  </Card>
                )}
              />
            )}
          </div>
        </div>

        {/* 右侧：编辑面板 */}
        <div style={{ flex: 1, padding: 16, overflow: 'auto' }}>
          {!editingId && !isCreating ? (
            <div style={{ 
              height: '100%', 
              display: 'flex', 
              alignItems: 'center', 
              justifyContent: 'center' 
            }}>
              <Empty description="点击左侧 Simulator 进行编辑，或点击新建" />
            </div>
          ) : (
            <>
              <Title level={5} style={{ marginBottom: 16 }}>
                {isCreating ? '新建 Simulator' : `编辑: ${currentSimulator?.name}`}
              </Title>
              
              <Form
                form={form}
                layout="vertical"
              >
                <Form.Item
                  name="name"
                  label="名称"
                  rules={[{ required: true, message: '请输入名称' }]}
                >
                  <Input placeholder="如：专业学员、新手学员" />
                </Form.Item>

                <Form.Item
                  name="description"
                  label="描述"
                >
                  <Input placeholder="简要描述这个 Simulator 的特点" />
                </Form.Item>

                <Form.Item
                  name="model"
                  label="使用模型"
                  rules={[{ required: true, message: '请选择模型' }]}
                >
                  <Select options={MODEL_OPTIONS} />
                </Form.Item>

                <Form.Item
                  name="system_prompt"
                  label="系统提示词"
                  rules={[{ required: true, message: '请输入系统提示词' }]}
                  extra={
                    <Text type="secondary" style={{ fontSize: 12 }}>
                      可用变量: {'{{background}}'} - 场景背景, {'{{learner_goal}}'} - 学员目标, {'{{dialog_history}}'} - 对话历史
                    </Text>
                  }
                >
                  <TextArea
                    rows={12}
                    placeholder="输入 Simulator 的系统提示词..."
                    style={{ fontFamily: 'monospace', fontSize: 12 }}
                  />
                </Form.Item>

                <Divider />

                <Space>
                  <Button type="primary" onClick={handleSave}>
                    {isCreating ? '创建' : '保存'}
                  </Button>
                  <Button onClick={handleCancelEdit}>
                    取消
                  </Button>
                </Space>
              </Form>
            </>
          )}
        </div>
      </div>
    </Modal>
  );
};

export default ManasimSimulatorModal;



