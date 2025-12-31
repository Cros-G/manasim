import React, { useState, useEffect } from 'react';
import { Row, Col, Card, Button, List, Avatar, Modal, Form, Input, Select, message, Empty, Popconfirm, Radio, Space, Tag, Divider } from 'antd';
import { PlusOutlined, MessageOutlined, EditOutlined, DeleteOutlined, UserOutlined, ProjectOutlined, ExperimentOutlined, CheckOutlined, CloseOutlined } from '@ant-design/icons';
import { conversationApi, sceneApi, testScenarioApi } from '../services/api';
import { TestScenario } from '../types/testScenario';
import ChatInterface from '../components/ChatInterface';

interface Conversation {
  id: string;
  name: string;
  task_id?: string;
  role_id?: string;
  template_id?: string;
  scene?: {
    id: string;
    name: string;
  };
  role?: {
    id: string;
    name: string;
  };
  template?: {
    id: string;
    name: string;
  };
  status: 'active' | 'completed';
  created_at: string;
  updated_at: string;
}

interface Scene {
  id: string;
  name: string;
}

const PracticePage: React.FC = () => {
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [selectedConversation, setSelectedConversation] = useState<Conversation | null>(null);
  const [scenes, setScenes] = useState<Scene[]>([]);
  const [loading, setLoading] = useState(false);
  const [modalVisible, setModalVisible] = useState(false);
  const [form] = Form.useForm();
  
  // 残局相关状态
  const [creationType, setCreationType] = useState<'normal' | 'from_scenario'>('normal');
  const [scenarios, setScenarios] = useState<TestScenario[]>([]);
  const [loadingScenarios, setLoadingScenarios] = useState(false);
  
  // 编辑对话名称相关状态
  const [editingConversationId, setEditingConversationId] = useState<string | null>(null);
  const [editingName, setEditingName] = useState<string>('');

  // 加载对话列表
  const loadConversations = async () => {
    try {
      setLoading(true);
      const response = await conversationApi.getAllConversations();
      setConversations(response.data?.data || []);
    } catch (error) {
      console.error('加载对话列表失败:', error);
      message.error('加载对话列表失败');
      setConversations([]); // 确保即使出错也设置为空数组
    } finally {
      setLoading(false);
    }
  };

  // 加载场景数据
  const loadScenes = async () => {
    try {
      const sceneResponse = await sceneApi.getAllScenes();
      setScenes(sceneResponse.data?.data || []);
    } catch (error) {
      console.error('加载场景失败:', error);
      message.error('加载场景失败');
      setScenes([]);
    }
  };

  // 加载残局列表
  const loadScenarios = async () => {
    try {
      setLoadingScenarios(true);
      const response = await testScenarioApi.getAllScenarios({
        sort_by: 'created_at',
        order: 'DESC'
      });
      setScenarios(response.data?.data || []);
    } catch (error) {
      console.error('加载残局列表失败:', error);
      message.error('加载残局列表失败');
      setScenarios([]);
    } finally {
      setLoadingScenarios(false);
    }
  };

  useEffect(() => {
    loadConversations();
    loadScenes();
  }, []);

  const handleCreateConversation = () => {
    form.resetFields();
    setCreationType('normal');
    setModalVisible(true);
    loadScenarios(); // 加载残局列表
  };

  const handleConversationSelect = (conversation: Conversation) => {
    setSelectedConversation(conversation);
  };

  const handleDeleteConversation = async (id: string) => {
    try {
      await conversationApi.deleteConversation(id);
      message.success('对话删除成功');
      loadConversations();
      if (selectedConversation?.id === id) {
        setSelectedConversation(null);
      }
    } catch (error) {
      console.error('删除对话失败:', error);
      message.error('删除失败');
    }
  };
  
  // 开始编辑对话名称
  const handleStartEdit = (conversation: Conversation, e: React.MouseEvent) => {
    e.stopPropagation(); // 阻止触发对话选择
    setEditingConversationId(conversation.id);
    setEditingName(conversation.name);
  };
  
  // 保存编辑后的名称
  const handleSaveEdit = async (id: string) => {
    if (!editingName.trim()) {
      message.warning('对话名称不能为空');
      return;
    }
    
    try {
      await conversationApi.updateConversation(id, { name: editingName.trim() });
      message.success('对话名称更新成功');
      setEditingConversationId(null);
      setEditingName('');
      loadConversations();
      
      // 如果正在编辑的是当前选中的对话，更新选中对话的名称
      if (selectedConversation?.id === id) {
        setSelectedConversation({
          ...selectedConversation,
          name: editingName.trim()
        });
      }
    } catch (error) {
      console.error('更新对话名称失败:', error);
      message.error('更新失败');
    }
  };
  
  // 取消编辑
  const handleCancelEdit = () => {
    setEditingConversationId(null);
    setEditingName('');
  };

  const handleSaveConversation = async (values: any) => {
    try {
      setLoading(true);
      
      let response;
      
      if (creationType === 'from_scenario') {
        // 从残局加载
        if (!values.scenario_id) {
          message.error('请选择残局');
          return;
        }
        
        response = await testScenarioApi.loadScenario(values.scenario_id);
        message.success('残局加载成功');
        setModalVisible(false);
        form.resetFields();
        loadConversations();
        
        // 获取新创建的对话详情并选中
        const newConversationId = response.data.data.new_conversation_id;
        const conversationDetail = await conversationApi.getConversationById(newConversationId);
        setSelectedConversation(conversationDetail.data.data);
      } else {
        // 正常创建
        const conversationData = {
          name: values.name,
          task_id: values.task_id  // 只需要场景ID
        };

        response = await conversationApi.createConversation(conversationData);
        message.success('对话创建成功');
        setModalVisible(false);
        form.resetFields();
        loadConversations();
        
        // 自动选中新创建的对话
        setSelectedConversation(response.data.data);
      }
    } catch (error) {
      console.error('创建对话失败:', error);
      message.error('创建失败');
    } finally {
      setLoading(false);
    }
  };

  return (
    <Row gutter={[16, 16]} style={{ height: 'calc(100vh - 120px)' }}>
      <Col span={6}>
        <Card 
          title="对话历史" 
          style={{ height: '100%' }}
          extra={
            <Button 
              type="primary" 
              icon={<PlusOutlined />} 
              onClick={handleCreateConversation}
              size="small"
            >
              新建
            </Button>
          }
        >
          <div style={{ 
            height: 'calc(100% - 60px)', 
            overflow: 'auto',
            maxHeight: '600px'
          }}>
            {conversations.length === 0 ? (
              <Empty 
                description="还没有对话记录"
                image={Empty.PRESENTED_IMAGE_SIMPLE}
                style={{ padding: '20px 0' }}
              />
            ) : (
              <List
                size="small"
                dataSource={conversations}
                renderItem={(conversation) => (
                  <List.Item
                    key={conversation.id}
                    className={selectedConversation?.id === conversation.id ? 'selected-conversation' : ''}
                    style={{ 
                      cursor: 'pointer',
                      backgroundColor: selectedConversation?.id === conversation.id ? '#e6f7ff' : 'transparent',
                      borderRadius: '4px',
                      margin: '4px 0',
                      padding: '8px'
                    }}
                    actions={
                      editingConversationId === conversation.id ? [
                        // 编辑模式：显示确认和取消按钮
                        <Button
                          key="confirm"
                          type="text"
                          icon={<CheckOutlined />}
                          size="small"
                          style={{ color: '#52c41a' }}
                          onClick={(e) => {
                            e.stopPropagation();
                            handleSaveEdit(conversation.id);
                          }}
                        />,
                        <Button
                          key="cancel"
                          type="text"
                          icon={<CloseOutlined />}
                          size="small"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleCancelEdit();
                          }}
                        />
                      ] : [
                        // 查看模式：显示编辑和删除按钮
                        <Button
                          key="edit"
                          type="text"
                          icon={<EditOutlined />}
                          size="small"
                          onClick={(e) => handleStartEdit(conversation, e)}
                        />,
                        <Popconfirm
                          key="delete"
                          title="确定要删除这个对话吗？"
                          onConfirm={() => handleDeleteConversation(conversation.id)}
                          okText="确定"
                          cancelText="取消"
                        >
                          <Button 
                            type="text" 
                            icon={<DeleteOutlined />} 
                            size="small"
                            danger
                          />
                        </Popconfirm>
                      ]
                    }
                    onClick={() => {
                      // 编辑模式下不允许选择对话
                      if (editingConversationId !== conversation.id) {
                        handleConversationSelect(conversation);
                      }
                    }}
                  >
                    <List.Item.Meta
                      title={
                        editingConversationId === conversation.id ? (
                          // 编辑模式：显示输入框
                          <Input
                            value={editingName}
                            onChange={(e) => setEditingName(e.target.value)}
                            onPressEnter={() => handleSaveEdit(conversation.id)}
                            onClick={(e) => e.stopPropagation()}
                            autoFocus
                            size="small"
                            style={{ fontSize: '14px' }}
                          />
                        ) : (
                          // 查看模式：显示名称
                          <div style={{ 
                            fontSize: '14px',
                            fontWeight: 'normal',
                            color: selectedConversation?.id === conversation.id ? '#1890ff' : '#333'
                          }}>
                            {conversation.name}
                          </div>
                        )
                      }
                    />
                  </List.Item>
                )}
              />
            )}
          </div>
        </Card>
      </Col>
      <Col span={18}>
        <Card 
          title={selectedConversation ? selectedConversation.name : 'AI陪练对话'}
          style={{ height: '100%' }}
        >
          {selectedConversation ? (
            <ChatInterface conversation={selectedConversation} />
          ) : (
            <div style={{ 
              display: 'flex', 
              alignItems: 'center', 
              justifyContent: 'center',
              height: 'calc(100% - 60px)',
              color: '#999',
              flexDirection: 'column'
            }}>
              <MessageOutlined style={{ fontSize: '48px', marginBottom: '16px' }} />
              <p>请从左侧选择一个对话开始练习</p>
              <p>或者创建一个新的对话</p>
            </div>
          )}
        </Card>
      </Col>

      <Modal
        title="创建新对话"
        open={modalVisible}
        onCancel={() => setModalVisible(false)}
        footer={null}
        width={700}
        destroyOnClose
      >
        <Form
          form={form}
          layout="vertical"
          onFinish={handleSaveConversation}
        >
          {/* 创建方式选择 */}
          <Form.Item label="创建方式">
            <Radio.Group 
              value={creationType} 
              onChange={(e) => {
                setCreationType(e.target.value);
                form.resetFields(['name', 'task_id', 'scenario_id']);
              }}
            >
              <Space direction="vertical">
                <Radio value="normal">
                  <Space>
                    <ProjectOutlined />
                    常规创建（选择场景）
                  </Space>
                </Radio>
                <Radio value="from_scenario">
                  <Space>
                    <ExperimentOutlined />
                    从残局加载（继续测试场景）
                  </Space>
                </Radio>
              </Space>
            </Radio.Group>
          </Form.Item>

          <Divider style={{ margin: '16px 0' }} />

          {/* 常规创建 */}
          {creationType === 'normal' && (
            <>
              <Form.Item
                name="name"
                label="对话名称"
                rules={[{ required: true, message: '请输入对话名称' }]}
              >
                <Input placeholder="请输入对话名称" />
              </Form.Item>

              <Form.Item
                name="task_id"
                label="选择场景"
                rules={[{ required: true, message: '请选择场景' }]}
              >
                <Select
                  placeholder="请选择场景"
                  showSearch
                  filterOption={(input, option) =>
                    (option?.label ?? '').toLowerCase().includes(input.toLowerCase())
                  }
                  options={scenes?.map(scene => ({
                    value: scene.id,
                    label: scene.name
                  })) || []}
                />
              </Form.Item>
            </>
          )}

          {/* 从残局加载 */}
          {creationType === 'from_scenario' && (
            <Form.Item
              name="scenario_id"
              label="选择残局"
              rules={[{ required: true, message: '请选择残局' }]}
            >
              <Select
                placeholder="请选择一个残局"
                showSearch
                loading={loadingScenarios}
                filterOption={(input, option) => {
                  const label = String(option?.label ?? '');
                  return label.toLowerCase().includes(input.toLowerCase());
                }}
                optionLabelProp="label"
              >
                {scenarios.map(scenario => (
                  <Select.Option 
                    key={scenario.id} 
                    value={scenario.id}
                    label={scenario.name}
                  >
                    <div>
                      <div style={{ fontWeight: 'bold' }}>{scenario.name}</div>
                      <div style={{ fontSize: 12, color: '#999' }}>
                        {scenario.scene_name} · {scenario.message_count}条消息 · 
                        {scenario.tags.slice(0, 2).map(tag => (
                          <Tag key={tag} color="blue" style={{ marginLeft: 4 }}>
                            {tag}
                          </Tag>
                        ))}
                      </div>
                    </div>
                  </Select.Option>
                ))}
              </Select>
            </Form.Item>
          )}

          <div style={{ marginTop: 24, textAlign: 'right' }}>
            <Button onClick={() => setModalVisible(false)} style={{ marginRight: 8 }}>
              取消
            </Button>
            <Button type="primary" htmlType="submit" loading={loading}>
              {creationType === 'from_scenario' ? '加载残局' : '创建'}
            </Button>
          </div>
        </Form>
      </Modal>
    </Row>
  );
};

export default PracticePage;
