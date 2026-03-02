/**
 * Multi-Agent 对话练习页面
 * 
 * 功能：
 * - 选择场景创建 MA 对话
 * - 查看历史 MA 对话
 * - MA 聊天界面
 */

import React, { useState, useEffect, useRef } from 'react';
import { 
  Row, Col, Card, Button, List, Modal, Form, Select, Input, Radio,
  message, Empty, Tag, Space, Spin, Typography, Popconfirm, Checkbox
} from 'antd';
import { 
  PlusOutlined, RobotOutlined, EditOutlined, DeleteOutlined,
  BranchesOutlined, UserSwitchOutlined, HistoryOutlined
} from '@ant-design/icons';
import { sceneApi } from '../services/api';
import { maApi, MATestScenario } from '../services/maApi';
import MultiAgentChatInterface from '../components/MultiAgentChatInterface';
import type { MAConversation } from '../types/ma';

const { Title, Text } = Typography;

interface Scene {
  id: string;
  name: string;
}

const MultiAgentPracticePage: React.FC = () => {
  // 对话列表状态
  const [conversations, setConversations] = useState<MAConversation[]>([]);
  const [selectedConversation, setSelectedConversation] = useState<MAConversation | null>(null);
  const [loading, setLoading] = useState(false);

  // 场景列表状态
  const [scenes, setScenes] = useState<Scene[]>([]);
  const [loadingScenes, setLoadingScenes] = useState(false);

  // 残局列表状态
  const [scenarios, setScenarios] = useState<MATestScenario[]>([]);
  const [loadingScenarios, setLoadingScenarios] = useState(false);

  // 创建对话模态框
  const [modalVisible, setModalVisible] = useState(false);
  const [creating, setCreating] = useState(false);
  const [creationType, setCreationType] = useState<'new' | 'from_scenario'>('new');
  const [form] = Form.useForm();

  // 批量选择
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());

  // 编辑名称
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingName, setEditingName] = useState('');
  const editInputRef = useRef<any>(null);

  // 加载 MA 对话列表
  const loadConversations = async () => {
    try {
      setLoading(true);
      const response = await maApi.conversations.getAll();
      setConversations(response.data?.data || []);
    } catch (error) {
      console.error('加载 MA 对话列表失败:', error);
      message.error('加载对话列表失败');
      setConversations([]);
    } finally {
      setLoading(false);
    }
  };

  // 加载场景列表
  const loadScenes = async () => {
    try {
      setLoadingScenes(true);
      const response = await sceneApi.getAllScenes();
      setScenes(response.data?.data || []);
    } catch (error) {
      console.error('加载场景列表失败:', error);
      message.error('加载场景列表失败');
      setScenes([]);
    } finally {
      setLoadingScenes(false);
    }
  };

  // 加载残局列表
  const loadScenarios = async () => {
    try {
      setLoadingScenarios(true);
      const response = await maApi.scenarios.getAll();
      setScenarios(response.data?.data || []);
    } catch (error) {
      console.error('加载残局列表失败:', error);
      setScenarios([]);
    } finally {
      setLoadingScenarios(false);
    }
  };

  useEffect(() => {
    loadConversations();
    loadScenes();
    loadScenarios();
  }, []);

  // 创建新对话
  const handleCreateConversation = async (values: { name?: string; sceneId?: string; scenarioId?: string }) => {
    try {
      setCreating(true);
      
      if (creationType === 'from_scenario') {
        // 从残局加载
        if (!values.scenarioId) {
          message.error('请选择残局');
          return;
        }
        
        const response = await maApi.scenarios.load(values.scenarioId);
        const result = response.data?.data;
        if (result) {
          message.success('残局加载成功');
          // 创建临时对话对象
          const newConversation: MAConversation = {
            id: result.new_conversation_id,
            name: `【残局】${result.scenario_name}`,
            task_id: result.snapshot?.scene?.id || '',
            mode: 'multi_agent',
            psychological_state: '',
            created_at: new Date().toISOString(),
            updated_at: new Date().toISOString()
          };
          setConversations(prev => [newConversation, ...prev]);
          setSelectedConversation(newConversation);
          setModalVisible(false);
          form.resetFields();
          setCreationType('new');
        }
      } else {
        // 新建对话
        if (!values.sceneId) {
          message.error('请选择场景');
          return;
        }
        
        const response = await maApi.conversations.create({
          sceneId: values.sceneId,
          name: values.name?.trim() || undefined
        });
        
        const newConversation = response.data?.data;
        if (newConversation) {
          message.success('创建 MA 对话成功');
          setConversations(prev => [newConversation, ...prev]);
          setSelectedConversation(newConversation);
          setModalVisible(false);
          form.resetFields();
        }
      }
    } catch (error: any) {
      console.error('创建 MA 对话失败:', error);
      message.error(error.response?.data?.message || '创建对话失败');
    } finally {
      setCreating(false);
    }
  };

  // 选择对话
  const handleSelectConversation = (conversation: MAConversation) => {
    setSelectedConversation(conversation);
  };

  // 返回对话列表
  const handleBackToList = () => {
    setSelectedConversation(null);
    loadConversations(); // 刷新列表
  };

  // 删除对话
  const handleDeleteConversation = async (id: string) => {
    try {
      await maApi.conversations.delete(id);
      message.success('对话删除成功');
      loadConversations();
      if (selectedConversation?.id === id) {
        setSelectedConversation(null);
      }
    } catch (error: any) {
      console.error('删除对话失败:', error);
      message.error(error.response?.data?.message || '删除对话失败');
    }
  };

  // 批量删除
  const handleBatchDelete = async () => {
    if (selectedIds.size === 0) return;
    try {
      await maApi.conversations.batchDelete(Array.from(selectedIds));
      message.success(`成功删除 ${selectedIds.size} 个对话`);
      setSelectedIds(new Set());
      if (selectedConversation && selectedIds.has(selectedConversation.id)) {
        setSelectedConversation(null);
      }
      loadConversations();
    } catch (error: any) {
      console.error('批量删除失败:', error);
      message.error(error.response?.data?.message || '批量删除失败');
    }
  };

  const toggleSelectId = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    setSelectedIds(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleSelectAll = () => {
    if (selectedIds.size === conversations.length) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(conversations.map(c => c.id)));
    }
  };

  // 打开创建对话模态框（同时刷新残局列表）
  const handleOpenCreateModal = () => {
    setModalVisible(true);
    loadScenarios(); // 每次打开时刷新残局列表
  };

  // 开始编辑名称
  const handleStartEdit = (conversation: MAConversation, e: React.MouseEvent) => {
    e.stopPropagation();
    setEditingId(conversation.id);
    setEditingName(conversation.name);
    setTimeout(() => editInputRef.current?.focus(), 100);
  };

  // 保存新名称
  const handleSaveEdit = async () => {
    if (!editingId || !editingName.trim()) {
      setEditingId(null);
      return;
    }
    
    try {
      await maApi.conversations.rename(editingId, editingName.trim());
      message.success('重命名成功');
      loadConversations();
    } catch (error: any) {
      console.error('重命名失败:', error);
      message.error(error.response?.data?.message || '重命名失败');
    } finally {
      setEditingId(null);
    }
  };

  // 取消编辑
  const handleCancelEdit = () => {
    setEditingId(null);
    setEditingName('');
  };

  // 渲染对话列表项
  const renderConversationItem = (conversation: MAConversation) => {
    const scene = scenes.find(s => s.id === conversation.task_id);
    const isEditing = editingId === conversation.id;
    
    return (
      <List.Item
        onClick={() => !isEditing && handleSelectConversation(conversation)}
        style={{ 
          cursor: isEditing ? 'default' : 'pointer',
          backgroundColor: selectedConversation?.id === conversation.id ? '#e6f7ff' : undefined
        }}
        actions={[
          <span key="edit" onClick={(e) => e.stopPropagation()}>
            <EditOutlined
              style={{ color: '#1890ff' }}
              onClick={(e) => handleStartEdit(conversation, e)}
            />
          </span>,
          <span key="delete" onClick={(e) => e.stopPropagation()}>
            <Popconfirm
              title="确定要删除这个对话吗？"
              onConfirm={() => handleDeleteConversation(conversation.id)}
              okText="确定"
              cancelText="取消"
            >
              <DeleteOutlined style={{ color: '#ff4d4f' }} />
            </Popconfirm>
          </span>
        ]}
      >
        <List.Item.Meta
          avatar={
            <Space>
              <Checkbox
                checked={selectedIds.has(conversation.id)}
                onClick={(e) => toggleSelectId(conversation.id, e as any)}
              />
              <BranchesOutlined style={{ fontSize: 24, color: '#1890ff' }} />
            </Space>
          }
          title={
            isEditing ? (
              <Input
                ref={editInputRef}
                value={editingName}
                onChange={(e) => setEditingName(e.target.value)}
                onPressEnter={handleSaveEdit}
                onBlur={handleSaveEdit}
                onKeyDown={(e) => e.key === 'Escape' && handleCancelEdit()}
                onClick={(e) => e.stopPropagation()}
                style={{ width: 200 }}
                size="small"
              />
            ) : (
              <Space>
                <span>{conversation.name}</span>
                <Tag color="blue">Multi-Agent</Tag>
              </Space>
            )
          }
          description={
            <Space direction="vertical" size={0}>
              {scene && <Text type="secondary">场景: {scene.name}</Text>}
              <Text type="secondary" style={{ fontSize: 12 }}>
                创建于: {new Date(conversation.created_at).toLocaleString()}
              </Text>
            </Space>
          }
        />
      </List.Item>
    );
  };

  // 如果选中了对话，显示聊天界面
  if (selectedConversation) {
    return (
      <MultiAgentChatInterface
        conversationId={selectedConversation.id}
        conversationName={selectedConversation.name}
        onBack={handleBackToList}
      />
    );
  }

  // 显示对话列表
  return (
    <div style={{ padding: 24 }}>
      <Row gutter={24}>
        {/* 左侧：对话列表 */}
        <Col xs={24} lg={16}>
          <Card
            title={
              <Space>
                <RobotOutlined />
                <span>Multi-Agent 对话</span>
              </Space>
            }
            extra={
              <Button
                type="primary"
                icon={<PlusOutlined />}
                onClick={handleOpenCreateModal}
              >
                新建对话
              </Button>
            }
          >
            {loading ? (
              <div style={{ textAlign: 'center', padding: 40 }}>
                <Spin size="large" />
              </div>
            ) : conversations.length === 0 ? (
              <Empty
                image={Empty.PRESENTED_IMAGE_SIMPLE}
                description="暂无 MA 对话"
              >
                <Button 
                  type="primary" 
                  onClick={handleOpenCreateModal}
                >
                  创建第一个 MA 对话
                </Button>
              </Empty>
            ) : (
              <>
                <div style={{ marginBottom: 12, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <Checkbox
                    indeterminate={selectedIds.size > 0 && selectedIds.size < conversations.length}
                    checked={selectedIds.size === conversations.length && conversations.length > 0}
                    onChange={toggleSelectAll}
                  >
                    全选 ({selectedIds.size}/{conversations.length})
                  </Checkbox>
                  {selectedIds.size > 0 && (
                    <Popconfirm
                      title={`确定要删除选中的 ${selectedIds.size} 个对话吗？`}
                      onConfirm={handleBatchDelete}
                      okText="确定"
                      cancelText="取消"
                      okButtonProps={{ danger: true }}
                    >
                      <Button danger size="small" icon={<DeleteOutlined />}>
                        批量删除 ({selectedIds.size})
                      </Button>
                    </Popconfirm>
                  )}
                </div>
                <List
                  dataSource={conversations}
                  renderItem={renderConversationItem}
                />
              </>
            )}
          </Card>
        </Col>

        {/* 右侧：说明信息 */}
        <Col xs={24} lg={8}>
          <Card
            title={
              <Space>
                <UserSwitchOutlined />
                <span>什么是 Multi-Agent？</span>
              </Space>
            }
          >
            <Space direction="vertical" size="middle">
              <div>
                <Title level={5}>🤖 Facilitator（协调者）</Title>
                <Text type="secondary">
                  负责判定当前对话所处环节，并更新客户的认知状态。
                </Text>
              </div>
              
              <div>
                <Title level={5}>💬 Customer（客户）</Title>
                <Text type="secondary">
                  根据环节类型和认知状态，生成符合角色设定的回复策略和内容。
                </Text>
              </div>

              <div>
                <Title level={5}>🔄 工作流程</Title>
                <Text type="secondary">
                  用户消息 → Facilitator 判定环节 → Customer 生成回复 → 用户看到回复
                </Text>
              </div>
            </Space>
          </Card>
        </Col>
      </Row>

      {/* 创建对话模态框 */}
      <Modal
        title="创建 Multi-Agent 对话"
        open={modalVisible}
        onCancel={() => {
          setModalVisible(false);
          form.resetFields();
          setCreationType('new');
        }}
        footer={null}
        width={500}
      >
        <Form
          form={form}
          layout="vertical"
          onFinish={handleCreateConversation}
        >
          {/* 创建类型选择 */}
          <Form.Item label="创建方式">
            <Radio.Group 
              value={creationType} 
              onChange={(e) => {
                setCreationType(e.target.value);
                form.resetFields(['sceneId', 'scenarioId']);
              }}
            >
              <Radio.Button value="new">
                <PlusOutlined /> 新建对话
              </Radio.Button>
              <Radio.Button value="from_scenario">
                <HistoryOutlined /> 从残局加载
              </Radio.Button>
            </Radio.Group>
          </Form.Item>

          {creationType === 'new' ? (
            <>
              <Form.Item
                name="name"
                label="对话名称"
                extra="留空将自动以场景名称命名"
              >
                <Input placeholder="请输入对话名称（可选）" maxLength={100} />
              </Form.Item>
              <Form.Item
                name="sceneId"
                label="选择场景"
                rules={[{ required: true, message: '请选择场景' }]}
              >
                <Select
                  placeholder="请选择场景"
                  loading={loadingScenes}
                  showSearch
                  optionFilterProp="children"
                >
                  {scenes.map(scene => (
                    <Select.Option key={scene.id} value={scene.id}>
                      {scene.name}
                    </Select.Option>
                  ))}
                </Select>
              </Form.Item>
            </>
          ) : (
            <Form.Item
              name="scenarioId"
              label="选择残局"
              rules={[{ required: true, message: '请选择残局' }]}
            >
              <Select
                placeholder="请选择一个残局"
                loading={loadingScenarios}
                showSearch
                optionFilterProp="children"
                notFoundContent={
                  loadingScenarios ? <Spin size="small" /> : 
                  scenarios.length === 0 ? '暂无残局，请先在对话中保存残局' : null
                }
              >
                {scenarios.map(scenario => (
                  <Select.Option key={scenario.id} value={scenario.id}>
                    <Space direction="vertical" size={0}>
                      <span>{scenario.name}</span>
                      <Text type="secondary" style={{ fontSize: 12 }}>
                        场景: {scenario.scene_name} | {scenario.message_count}条消息
                      </Text>
                    </Space>
                  </Select.Option>
                ))}
              </Select>
            </Form.Item>
          )}

          <Form.Item style={{ marginBottom: 0, textAlign: 'right' }}>
            <Space>
              <Button onClick={() => {
                setModalVisible(false);
                setCreationType('new');
              }}>
                取消
              </Button>
              <Button type="primary" htmlType="submit" loading={creating}>
                {creationType === 'from_scenario' ? '加载残局' : '创建'}
              </Button>
            </Space>
          </Form.Item>
        </Form>
      </Modal>
    </div>
  );
};

export default MultiAgentPracticePage;

