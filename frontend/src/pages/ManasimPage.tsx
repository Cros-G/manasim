/**
 * ManaSim 模拟经理辅导页面
 * 
 * 功能：
 * - 选择场景创建对话
 * - 查看历史对话
 * - 进入聊天界面
 */

import React, { useState, useEffect } from 'react';
import { 
  Card, Button, List, Modal, Form, Select, Input,
  message, Empty, Tag, Space, Spin, Typography, Popconfirm
} from 'antd';
import { 
  PlusOutlined, TeamOutlined, DeleteOutlined, TrophyOutlined
} from '@ant-design/icons';
import { manasimApi } from '../services/manasimApi';
import ManasimChatInterface from '../components/ManasimChatInterface';
import type { ManasimScenario, ManasimConversation } from '../types/manasim';

const { Text } = Typography;

const ManasimPage: React.FC = () => {
  // 状态
  const [scenarios, setScenarios] = useState<ManasimScenario[]>([]);
  const [conversations, setConversations] = useState<ManasimConversation[]>([]);
  const [selectedConversation, setSelectedConversation] = useState<ManasimConversation | null>(null);
  const [loading, setLoading] = useState(false);
  const [loadingScenarios, setLoadingScenarios] = useState(false);
  
  // 场景筛选
  const [filterScenarioId, setFilterScenarioId] = useState<string | null>(null);

  // 创建对话弹窗
  const [modalVisible, setModalVisible] = useState(false);
  const [creating, setCreating] = useState(false);
  const [form] = Form.useForm();

  // 加载场景列表
  const loadScenarios = async () => {
    try {
      setLoadingScenarios(true);
      const response = await manasimApi.scenarios.getAll();
      setScenarios(response.data?.data || []);
    } catch (error) {
      console.error('加载场景列表失败:', error);
      message.error('加载场景列表失败');
      setScenarios([]);
    } finally {
      setLoadingScenarios(false);
    }
  };

  // 加载对话列表
  const loadConversations = async () => {
    try {
      setLoading(true);
      const response = await manasimApi.conversations.getAll();
      setConversations(response.data?.data || []);
    } catch (error) {
      console.error('加载对话列表失败:', error);
      message.error('加载对话列表失败');
      setConversations([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadScenarios();
    loadConversations();
  }, []);

  // 根据场景筛选对话列表
  const filteredConversations = filterScenarioId
    ? conversations.filter(c => c.scenario_id === filterScenarioId)
    : conversations;

  // 创建新对话
  const handleCreateConversation = async (values: { scenario_id: string; name?: string }) => {
    try {
      setCreating(true);
      const response = await manasimApi.conversations.create({
        scenario_id: values.scenario_id,
        name: values.name?.trim() || undefined
      });

      const result = response.data?.data;
      if (result) {
        message.success('对话创建成功');
        setModalVisible(false);
        form.resetFields();
        loadConversations();
        
        // 找到新创建的对话并进入
        const scenario = scenarios.find(s => s.id === values.scenario_id);
        if (scenario) {
          const newConv: ManasimConversation = {
            id: result.conversationId,
            name: values.name || scenario.task_title,
            scenario_id: values.scenario_id,
            cognitive_state: {
              trust: { level: 3, summary: '初始状态' },
              history_info: [],
              triggered_behavior: null,
              emotional_state: '中立'
            },
            created_at: new Date().toISOString(),
            updated_at: new Date().toISOString()
          };
          setSelectedConversation(newConv);
        }
      }
    } catch (error: any) {
      console.error('创建对话失败:', error);
      message.error(error.response?.data?.message || '创建对话失败');
    } finally {
      setCreating(false);
    }
  };

  // 删除对话
  const handleDeleteConversation = async (id: string) => {
    try {
      await manasimApi.conversations.delete(id);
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

  // 返回对话列表
  const handleBackToList = () => {
    setSelectedConversation(null);
    loadConversations();
  };

  // 渲染对话列表项
  const renderConversationItem = (conversation: ManasimConversation) => {
    const scenario = scenarios.find(s => s.id === conversation.scenario_id);
    
    return (
      <List.Item
        onClick={() => setSelectedConversation(conversation)}
        style={{ cursor: 'pointer' }}
        actions={[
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
          avatar={<TeamOutlined style={{ fontSize: 24, color: '#722ed1' }} />}
          title={
            <Space>
              <span>{conversation.name}</span>
              <Tag color="purple">ManaSim</Tag>
            </Space>
          }
          description={
            <Space direction="vertical" size={0}>
              {scenario && <Text type="secondary">场景: {scenario.task_title}</Text>}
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
      <ManasimChatInterface
        conversationId={selectedConversation.id}
        conversationName={selectedConversation.name}
        onBack={handleBackToList}
      />
    );
  }

  // 显示对话列表
  return (
    <div style={{ padding: 24, height: 'calc(100vh - 64px)', overflow: 'hidden' }}>
      <Card
        title={
          <Space>
            <TrophyOutlined />
            <span>ManaSim 经理辅导练习</span>
          </Space>
        }
        extra={
          <Space>
            <Select
              placeholder="筛选场景"
              allowClear
              style={{ width: 200 }}
              value={filterScenarioId}
              onChange={setFilterScenarioId}
              loading={loadingScenarios}
            >
              {scenarios.map(scenario => (
                <Select.Option key={scenario.id} value={scenario.id}>
                  {scenario.task_title}
                </Select.Option>
              ))}
            </Select>
            <Button
              type="primary"
              icon={<PlusOutlined />}
              onClick={() => setModalVisible(true)}
            >
              新建练习
            </Button>
          </Space>
        }
        style={{ height: '100%', display: 'flex', flexDirection: 'column' }}
        styles={{ body: { flex: 1, overflow: 'auto', padding: 0 } }}
      >
        {loading ? (
          <div style={{ textAlign: 'center', padding: 40 }}>
            <Spin size="large" />
          </div>
        ) : filteredConversations.length === 0 ? (
          <div style={{ padding: 24 }}>
            <Empty
              image={Empty.PRESENTED_IMAGE_SIMPLE}
              description={filterScenarioId ? "该场景暂无练习记录" : "暂无练习记录"}
            >
              <Button 
                type="primary" 
                onClick={() => setModalVisible(true)}
              >
                开始第一次练习
              </Button>
            </Empty>
          </div>
        ) : (
          <List
            style={{ padding: '0 24px' }}
            dataSource={filteredConversations}
            renderItem={renderConversationItem}
          />
        )}
      </Card>

      {/* 创建对话弹窗 */}
      <Modal
        title="开始新的练习"
        open={modalVisible}
        onCancel={() => {
          setModalVisible(false);
          form.resetFields();
        }}
        footer={null}
        width={500}
      >
        <Form
          form={form}
          layout="vertical"
          onFinish={handleCreateConversation}
        >
          <Form.Item
            name="scenario_id"
            label="选择场景"
            rules={[{ required: true, message: '请选择场景' }]}
          >
            <Select
              placeholder="请选择练习场景"
              loading={loadingScenarios}
              showSearch
              optionFilterProp="children"
            >
              {scenarios.map(scenario => (
                <Select.Option key={scenario.id} value={scenario.id}>
                  <Space direction="vertical" size={0}>
                    <span>{scenario.task_title}</span>
                    <Text type="secondary" style={{ fontSize: 12 }}>
                      {scenario.learner_goal}
                    </Text>
                  </Space>
                </Select.Option>
              ))}
            </Select>
          </Form.Item>

          <Form.Item
            name="name"
            label="练习名称"
            extra="留空将自动以场景名称命名"
          >
            <Input placeholder="请输入练习名称（可选）" maxLength={100} />
          </Form.Item>

          <Form.Item style={{ marginBottom: 0, textAlign: 'right' }}>
            <Space>
              <Button onClick={() => setModalVisible(false)}>
                取消
              </Button>
              <Button type="primary" htmlType="submit" loading={creating}>
                开始练习
              </Button>
            </Space>
          </Form.Item>
        </Form>
      </Modal>
    </div>
  );
};

export default ManasimPage;






