import React, { useState, useEffect } from 'react';
import {
  Card,
  Table,
  Button,
  Space,
  Tag,
  message,
  Modal,
  Typography,
  Input,
  Select,
  Tooltip,
  Popconfirm
} from 'antd';
import {
  PlusOutlined,
  EyeOutlined,
  EditOutlined,
  DeleteOutlined,
  PlayCircleOutlined,
  ExclamationCircleOutlined
} from '@ant-design/icons';
import type { ColumnsType } from 'antd/es/table';
import { testScenarioApi } from '../services/api';
import { TestScenario, PREDEFINED_TAGS } from '../types/testScenario';
import ScenarioDetailModal from './ScenarioDetailModal';
import dayjs from 'dayjs';

const { Title, Text } = Typography;
const { Search } = Input;
const { confirm } = Modal;

const TestScenarioManagement: React.FC = () => {
  const [loading, setLoading] = useState(false);
  const [scenarios, setScenarios] = useState<TestScenario[]>([]);
  const [filteredScenarios, setFilteredScenarios] = useState<TestScenario[]>([]);
  const [searchText, setSearchText] = useState('');
  const [selectedTags, setSelectedTags] = useState<string[]>([]);
  const [sortBy, setSortBy] = useState<'created_at' | 'use_count'>('created_at');
  const [sortOrder, setSortOrder] = useState<'ASC' | 'DESC'>('DESC');
  
  // 详情Modal状态
  const [detailModalVisible, setDetailModalVisible] = useState(false);
  const [selectedScenarioId, setSelectedScenarioId] = useState<string | null>(null);

  // 加载残局列表
  const loadScenarios = async () => {
    try {
      setLoading(true);
      const response = await testScenarioApi.getAllScenarios({
        tags: selectedTags.length > 0 ? selectedTags : undefined,
        sort_by: sortBy,
        order: sortOrder
      });
      setScenarios(response.data.data);
      setFilteredScenarios(response.data.data);
    } catch (error: any) {
      console.error('加载残局列表失败:', error);
      message.error('加载残局列表失败');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadScenarios();
  }, [selectedTags, sortBy, sortOrder]);

  // 搜索过滤
  useEffect(() => {
    if (!searchText) {
      setFilteredScenarios(scenarios);
      return;
    }
    
    const filtered = scenarios.filter(s => 
      s.name.toLowerCase().includes(searchText.toLowerCase()) ||
      s.description.toLowerCase().includes(searchText.toLowerCase()) ||
      s.scene_name.toLowerCase().includes(searchText.toLowerCase())
    );
    setFilteredScenarios(filtered);
  }, [searchText, scenarios]);

  // 删除残局
  const handleDelete = async (id: string) => {
    try {
      await testScenarioApi.deleteScenario(id);
      message.success('删除成功');
      loadScenarios();
    } catch (error: any) {
      console.error('删除残局失败:', error);
      message.error(`删除失败: ${error.response?.data?.message || error.message || '未知错误'}`);
    }
  };

  // 加载残局
  const handleLoad = async (id: string, name: string) => {
    confirm({
      title: '加载残局',
      icon: <PlayCircleOutlined />,
      content: `确定要加载残局「${name}」吗？将创建一个新对话并恢复所有状态。`,
      okText: '加载',
      cancelText: '取消',
      onOk: async () => {
        try {
          const response = await testScenarioApi.loadScenario(id);
          const newConversationId = response.data.data.new_conversation_id;
          message.success('残局加载成功');
          
          // 跳转到新对话
          window.location.href = `/?conversation=${newConversationId}`;
        } catch (error: any) {
          console.error('加载残局失败:', error);
          message.error('加载残局失败');
        }
      }
    });
  };

  // 表格列定义
  const columns: ColumnsType<TestScenario> = [
    {
      title: '残局名称',
      dataIndex: 'name',
      key: 'name',
      width: 200,
      render: (text: string) => <Text strong>{text}</Text>,
      fixed: 'left'
    },
    {
      title: '描述',
      dataIndex: 'description',
      key: 'description',
      width: 250,
      ellipsis: true
    },
    {
      title: '标签',
      dataIndex: 'tags',
      key: 'tags',
      width: 200,
      render: (tags: string[]) => (
        <>
          {tags.map(tag => (
            <Tag key={tag} color="blue" style={{ marginBottom: 4 }}>
              {tag}
            </Tag>
          ))}
        </>
      )
    },
    {
      title: '场景',
      dataIndex: 'scene_name',
      key: 'scene_name',
      width: 150
    },
    {
      title: '消息数',
      dataIndex: 'message_count',
      key: 'message_count',
      width: 100,
      align: 'center'
    },
    {
      title: '最后消息',
      key: 'last_message',
      width: 200,
      render: (_: any, record: TestScenario) => (
        <div>
          <Tag color={record.last_message_role === 'assistant' ? 'green' : 'blue'}>
            {record.last_message_role === 'assistant' ? 'AI' : '用户'}
          </Tag>
          <Text type="secondary" ellipsis style={{ maxWidth: 150, display: 'inline-block' }}>
            {record.last_message_preview}
          </Text>
        </div>
      )
    },
    {
      title: '使用次数',
      dataIndex: 'use_count',
      key: 'use_count',
      width: 100,
      align: 'center',
      sorter: (a, b) => a.use_count - b.use_count
    },
    {
      title: '创建时间',
      dataIndex: 'created_at',
      key: 'created_at',
      width: 180,
      render: (date: string) => dayjs(date).format('YYYY-MM-DD HH:mm'),
      sorter: (a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime()
    },
    {
      title: '操作',
      key: 'actions',
      width: 200,
      fixed: 'right',
      render: (_: any, record: TestScenario) => (
        <Space size="small">
          <Tooltip title="加载残局">
            <Button
              type="primary"
              size="small"
              icon={<PlayCircleOutlined />}
              onClick={() => handleLoad(record.id, record.name)}
            >
              加载
            </Button>
          </Tooltip>
          <Tooltip title="查看详情">
            <Button
              size="small"
              icon={<EyeOutlined />}
              onClick={() => {
                setSelectedScenarioId(record.id);
                setDetailModalVisible(true);
              }}
            />
          </Tooltip>
          <Tooltip title="编辑">
            <Button
              size="small"
              icon={<EditOutlined />}
              onClick={() => {
                setSelectedScenarioId(record.id);
                setDetailModalVisible(true);
              }}
            />
          </Tooltip>
          <Popconfirm
            title="确认删除"
            description={`确定要删除残局「${record.name}」吗？此操作不可恢复。`}
            onConfirm={() => handleDelete(record.id)}
            okText="确定"
            cancelText="取消"
            okButtonProps={{ danger: true }}
          >
            <Tooltip title="删除">
              <Button
                size="small"
                danger
                icon={<DeleteOutlined />}
              />
            </Tooltip>
          </Popconfirm>
        </Space>
      )
    }
  ];

  return (
    <div>
      <Card>
        <Space direction="vertical" style={{ width: '100%' }} size="large">
          {/* 标题 */}
          <Title level={3}>残局管理</Title>

          {/* 筛选和搜索 */}
          <Space wrap style={{ width: '100%', justifyContent: 'space-between' }}>
            <Space wrap>
              <Search
                placeholder="搜索名称、描述、场景"
                allowClear
                style={{ width: 300 }}
                onSearch={setSearchText}
                onChange={(e) => setSearchText(e.target.value)}
              />
              
              <Select
                mode="multiple"
                placeholder="按标签筛选"
                style={{ minWidth: 200 }}
                value={selectedTags}
                onChange={setSelectedTags}
                allowClear
              >
                {PREDEFINED_TAGS.map(tag => (
                  <Select.Option key={tag} value={tag}>
                    {tag}
                  </Select.Option>
                ))}
              </Select>

              <Select
                value={sortBy}
                onChange={setSortBy}
                style={{ width: 120 }}
              >
                <Select.Option value="created_at">创建时间</Select.Option>
                <Select.Option value="use_count">使用次数</Select.Option>
              </Select>

              <Select
                value={sortOrder}
                onChange={setSortOrder}
                style={{ width: 100 }}
              >
                <Select.Option value="DESC">降序</Select.Option>
                <Select.Option value="ASC">升序</Select.Option>
              </Select>
            </Space>

            <Button
              type="default"
              icon={<PlusOutlined />}
              onClick={() => message.info('请在对话界面中保存残局')}
            >
              如何创建残局？
            </Button>
          </Space>

          {/* 表格 */}
          <Table
            columns={columns}
            dataSource={filteredScenarios}
            rowKey="id"
            loading={loading}
            pagination={{
              total: filteredScenarios.length,
              pageSize: 10,
              showSizeChanger: true,
              showTotal: (total) => `共 ${total} 个残局`
            }}
            scroll={{ x: 1500 }}
          />
        </Space>
      </Card>

      {/* 详情Modal */}
      <ScenarioDetailModal
        visible={detailModalVisible}
        scenarioId={selectedScenarioId}
        onClose={() => {
          setDetailModalVisible(false);
          setSelectedScenarioId(null);
        }}
        onUpdate={loadScenarios}
      />
    </div>
  );
};

export default TestScenarioManagement;

