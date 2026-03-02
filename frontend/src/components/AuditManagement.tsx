import React, { useState, useEffect } from 'react';
import { 
  Table, 
  Card, 
  Button, 
  Tag, 
  Modal, 
  Typography, 
  Space, 
  Tabs, 
  message,
  Tooltip,
  Input
} from 'antd';
import { 
  ReloadOutlined, 
  DeleteOutlined, 
  EyeOutlined, 
  CheckCircleOutlined,
  CloseCircleOutlined
} from '@ant-design/icons';
import { auditApi } from '../services/api';

const { Title, Text } = Typography;
const { TabPane } = Tabs;
const { TextArea } = Input;

interface AIAuditLog {
  id: string;
  conversation_id?: string;
  user_message_id?: string;
  ai_message_id?: string;
  system_prompt?: string;
  user_input?: string;
  ai_raw_output?: string;
  ai_parsed_output?: string;
  model_used: string;
  is_parsing_successful: boolean;
  parsing_error?: string;
  retry_count: number;
  created_at: string;
  api_request_full?: string;
  api_response_full?: string;
  prompt_tokens?: number;
  completion_tokens?: number;
  total_tokens?: number;
  response_time_ms?: number;
  call_type?: string;
  prompt_id?: string;
  prompt_name?: string;
}

interface TabPagination {
  page: number;
  pageSize: number;
  total: number;
}

const DEFAULT_PAGE_SIZE = 20;

const AuditManagement: React.FC = () => {
  const [allLogs, setAllLogs] = useState<AIAuditLog[]>([]);
  const [failedLogs, setFailedLogs] = useState<AIAuditLog[]>([]);
  const [simulatorLogs, setSimulatorLogs] = useState<AIAuditLog[]>([]);
  const [graderLogs, setGraderLogs] = useState<AIAuditLog[]>([]);

  const [allPag, setAllPag] = useState<TabPagination>({ page: 1, pageSize: DEFAULT_PAGE_SIZE, total: 0 });
  const [failedPag, setFailedPag] = useState<TabPagination>({ page: 1, pageSize: DEFAULT_PAGE_SIZE, total: 0 });
  const [simPag, setSimPag] = useState<TabPagination>({ page: 1, pageSize: DEFAULT_PAGE_SIZE, total: 0 });
  const [graderPag, setGraderPag] = useState<TabPagination>({ page: 1, pageSize: DEFAULT_PAGE_SIZE, total: 0 });

  const [loading, setLoading] = useState(false);
  const [detailLoading, setDetailLoading] = useState(false);
  const [selectedLog, setSelectedLog] = useState<AIAuditLog | null>(null);
  const [detailModalVisible, setDetailModalVisible] = useState(false);

  const loadTab = async (
    callType: string | undefined,
    page: number,
    pageSize: number,
    setData: React.Dispatch<React.SetStateAction<AIAuditLog[]>>,
    setPag: React.Dispatch<React.SetStateAction<TabPagination>>
  ) => {
    try {
      setLoading(true);
      const response = await auditApi.getAllAuditLogs({ page, pageSize, callType });
      const resp = response.data;
      setData(Array.isArray(resp.data) ? resp.data : []);
      setPag({ page: resp.page || page, pageSize: resp.pageSize || pageSize, total: resp.total || 0 });
    } catch (error) {
      console.error('加载审计日志失败:', error);
      message.error('加载审计日志失败');
      setData([]);
    } finally {
      setLoading(false);
    }
  };

  const loadAllLogs = (page = 1, pageSize = DEFAULT_PAGE_SIZE) =>
    loadTab(undefined, page, pageSize, setAllLogs, setAllPag);

  const loadSimulatorLogs = (page = 1, pageSize = DEFAULT_PAGE_SIZE) =>
    loadTab('eval_simulator', page, pageSize, setSimulatorLogs, setSimPag);

  const loadGraderLogs = (page = 1, pageSize = DEFAULT_PAGE_SIZE) =>
    loadTab('eval_grader', page, pageSize, setGraderLogs, setGraderPag);

  const loadFailedLogs = async (page = 1, pageSize = DEFAULT_PAGE_SIZE) => {
    try {
      setLoading(true);
      const response = await auditApi.getFailedParsingLogs({ page, pageSize });
      const resp = response.data;
      setFailedLogs(Array.isArray(resp.data) ? resp.data : []);
      setFailedPag({ page: resp.page || page, pageSize: resp.pageSize || pageSize, total: resp.total || 0 });
    } catch (error) {
      console.error('加载失败日志失败:', error);
      message.error('加载失败日志失败');
      setFailedLogs([]);
    } finally {
      setLoading(false);
    }
  };

  const handleCleanupLogs = async () => {
    try {
      await auditApi.cleanupOldLogs();
      message.success('清理旧日志成功');
      loadAllLogs();
    } catch (error) {
      console.error('清理日志失败:', error);
      message.error('清理日志失败');
    }
  };

  const handleViewDetail = async (log: AIAuditLog) => {
    setDetailModalVisible(true);
    setSelectedLog(null);
    try {
      setDetailLoading(true);
      const response = await auditApi.getAuditLogById(log.id);
      setSelectedLog(response.data.data || null);
    } catch (error) {
      console.error('加载审计详情失败:', error);
      message.error('加载审计详情失败');
    } finally {
      setDetailLoading(false);
    }
  };

  // 表格列定义
  const columns = [
    {
      title: '时间',
      dataIndex: 'created_at',
      key: 'created_at',
      width: 160,
      render: (text: string) => new Date(text).toLocaleString(),
      sorter: (a: AIAuditLog, b: AIAuditLog) => 
        new Date(a.created_at).getTime() - new Date(b.created_at).getTime(),
    },
    {
      title: '模型',
      dataIndex: 'model_used',
      key: 'model_used',
      width: 120,
      render: (text: string) => <Tag color="blue">{text}</Tag>,
    },
    {
      title: '提示词名称',
      dataIndex: 'prompt_name',
      key: 'prompt_name',
      width: 200,
      render: (text: string, record: AIAuditLog) => {
        if (!text) {
          return <Text type="secondary">-</Text>;
        }
        return (
          <Tooltip title={`ID: ${record.prompt_id || 'N/A'}`}>
            <Tag color="purple">{text}</Tag>
          </Tooltip>
        );
      },
    },
    {
      title: '交互类型',
      key: 'interaction_type',
      width: 180,
      render: (_: any, record: AIAuditLog) => {
        // 优先使用call_type
        if (record.call_type) {
          const typeMap: { [key: string]: { text: string; color: string } } = {
            'conversation': { text: '对话', color: 'blue' },
            'evaluation_v2': { text: '评估V2', color: 'green' },
            'evaluation_v1': { text: '评估V1', color: 'cyan' },
            'script_generation': { text: '剧本生成', color: 'purple' },
            'psychological_state': { text: '心理状态', color: 'orange' },
            // ManaSim 相关类型
            'manasim_info_extractor': { text: 'MS-信息提取', color: 'magenta' },
            'manasim_behavior_driver': { text: 'MS-行为驱动', color: 'volcano' },
            'manasim_trust_tracker': { text: 'MS-信任追踪', color: 'gold' },
            'manasim_manager': { text: 'MS-角色扮演', color: 'geekblue' },
            // 🔥 Eval 相关类型
            'eval_simulator': { text: 'Eval-Simulator', color: 'cyan' },
            'eval_grader': { text: 'Eval-Grader', color: 'lime' },
          };
          const typeInfo = typeMap[record.call_type] || { text: record.call_type, color: 'default' };
          return <Tag color={typeInfo.color}>{typeInfo.text}</Tag>;
        }
        
        // 兼容旧数据：判断任务类型
        const userInput = record.user_input || '';
        
        if (userInput.includes('关键信息检查')) {
          return <Tag color="orange">关键信息检查</Tag>;
        }
        
        if (userInput.includes('整体销售技巧评估') || userInput.includes('销售技巧评估')) {
          return <Tag color="cyan">整体销售技巧评估</Tag>;
        }
        
        if (userInput.includes('生成心理状态') || record.conversation_id === null) {
          return <Tag color="purple">心理状态生成</Tag>;
        }
        
        return <Tag color="blue">对话交互</Tag>;
      },
      filters: [
        { text: '对话', value: 'conversation' },
        { text: '评估V2', value: 'evaluation_v2' },
        { text: '评估V1', value: 'evaluation_v1' },
        { text: '剧本生成', value: 'script_generation' },
        { text: '心理状态', value: 'psychological_state' },
        // ManaSim 相关过滤器
        { text: 'MS-信息提取', value: 'manasim_info_extractor' },
        { text: 'MS-行为驱动', value: 'manasim_behavior_driver' },
        { text: 'MS-信任追踪', value: 'manasim_trust_tracker' },
        { text: 'MS-角色扮演', value: 'manasim_manager' },
        // 🔥 Eval 相关过滤器
        { text: 'Eval-Simulator', value: 'eval_simulator' },
        { text: 'Eval-Grader', value: 'eval_grader' },
      ],
      onFilter: (value: any, record: AIAuditLog) => {
        if (record.call_type) {
          return record.call_type === value;
        }
        
        // 兼容旧数据的过滤逻辑
        const userInput = record.user_input || '';
        
        if (value === 'fact_check') {
          return userInput.includes('关键信息检查');
        }
        
        if (value === 'skill_evaluation') {
          return userInput.includes('整体销售技巧评估') || userInput.includes('销售技巧评估');
        }
        
        if (value === 'psychological_state') {
          return userInput.includes('生成心理状态') || record.conversation_id === null;
        }
        
        if (value === 'conversation') {
          return !userInput.includes('关键信息检查') && 
                 !userInput.includes('整体销售技巧评估') && 
                 !userInput.includes('销售技巧评估') &&
                 !userInput.includes('生成心理状态') && 
                 record.conversation_id !== null;
        }
        
        return false;
      },
    },
    {
      title: 'Token统计',
      key: 'tokens',
      width: 150,
      render: (_: any, record: AIAuditLog) => {
        if (!record.total_tokens) {
          return <Text type="secondary">-</Text>;
        }
        return (
          <Tooltip title={`Prompt: ${record.prompt_tokens || 0} | Completion: ${record.completion_tokens || 0}`}>
            <Tag color="purple">{record.total_tokens} tokens</Tag>
          </Tooltip>
        );
      },
    },
    {
      title: '响应时间',
      dataIndex: 'response_time_ms',
      key: 'response_time_ms',
      width: 120,
      render: (time: number | undefined) => {
        if (!time) {
          return <Text type="secondary">-</Text>;
        }
        const color = time < 2000 ? 'green' : time < 5000 ? 'orange' : 'red';
        return <Tag color={color}>{time}ms</Tag>;
      },
      sorter: (a: AIAuditLog, b: AIAuditLog) => 
        (a.response_time_ms || 0) - (b.response_time_ms || 0),
    },
    {
      title: '用户输入',
      dataIndex: 'user_input',
      key: 'user_input',
      width: 200,
      render: (text: string | undefined) => (
        text ? (
          <Tooltip title={text}>
            <Text ellipsis style={{ maxWidth: 180 }}>{text}</Text>
          </Tooltip>
        ) : <Text type="secondary">-</Text>
      ),
    },
    {
      title: '解析状态',
      dataIndex: 'is_parsing_successful',
      key: 'is_parsing_successful',
      width: 100,
      render: (success: boolean) => (
        success ? (
          <Tag icon={<CheckCircleOutlined />} color="success">成功</Tag>
        ) : (
          <Tag icon={<CloseCircleOutlined />} color="error">失败</Tag>
        )
      ),
      filters: [
        { text: '成功', value: true },
        { text: '失败', value: false },
      ],
      onFilter: (value: any, record: AIAuditLog) => record.is_parsing_successful === value,
    },
    {
      title: '重试次数',
      dataIndex: 'retry_count',
      key: 'retry_count',
      width: 80,
      render: (count: number) => (
        <Tag color={count > 0 ? 'orange' : 'green'}>{count}</Tag>
      ),
    },
    {
      title: '操作',
      key: 'actions',
      width: 100,
      render: (_: any, record: AIAuditLog) => (
        <Button
          type="link"
          icon={<EyeOutlined />}
          onClick={() => handleViewDetail(record)}
        >
          详情
        </Button>
      ),
    },
  ];

  const activeTabRef = React.useRef('all');

  const handleTabChange = (key: string) => {
    activeTabRef.current = key;
    if (key === 'all' && allLogs.length === 0) loadAllLogs();
    if (key === 'simulator' && simulatorLogs.length === 0) loadSimulatorLogs();
    if (key === 'grader' && graderLogs.length === 0) loadGraderLogs();
    if (key === 'failed' && failedLogs.length === 0) loadFailedLogs();
  };

  const refreshCurrentTab = () => {
    const t = activeTabRef.current;
    if (t === 'all') loadAllLogs(allPag.page, allPag.pageSize);
    else if (t === 'simulator') loadSimulatorLogs(simPag.page, simPag.pageSize);
    else if (t === 'grader') loadGraderLogs(graderPag.page, graderPag.pageSize);
    else if (t === 'failed') loadFailedLogs(failedPag.page, failedPag.pageSize);
  };

  useEffect(() => {
    loadAllLogs();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const makePagination = (
    pag: TabPagination,
    loader: (page: number, pageSize: number) => void,
    label = '条记录'
  ) => ({
    current: pag.page,
    pageSize: pag.pageSize,
    total: pag.total,
    showSizeChanger: true,
    showQuickJumper: true,
    showTotal: (total: number) => `共 ${total} ${label}`,
    onChange: (page: number, pageSize: number) => loader(page, pageSize),
  });

  return (
    <div>
      <Card>
        <div style={{ marginBottom: 16, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <Title level={3} style={{ margin: 0 }}>AI交互审计</Title>
          <Space>
            <Button
              icon={<ReloadOutlined />}
              onClick={refreshCurrentTab}
              loading={loading}
            >
              刷新
            </Button>
            <Button
              icon={<DeleteOutlined />}
              onClick={handleCleanupLogs}
              danger
            >
              清理旧日志
            </Button>
          </Space>
        </div>

        <Tabs defaultActiveKey="all" onChange={handleTabChange}>
          <TabPane tab={`所有日志 (${allPag.total})`} key="all">
            <Table
              columns={columns}
              dataSource={allLogs}
              rowKey="id"
              loading={loading}
              pagination={makePagination(allPag, loadAllLogs)}
              scroll={{ x: 1000 }}
            />
          </TabPane>

          <TabPane tab={<span style={{ color: '#13c2c2' }}>Simulator ({simPag.total})</span>} key="simulator">
            <Table
              columns={columns}
              dataSource={simulatorLogs}
              rowKey="id"
              loading={loading}
              pagination={makePagination(simPag, loadSimulatorLogs, '条 Simulator 记录')}
              scroll={{ x: 1000 }}
            />
          </TabPane>

          <TabPane tab={<span style={{ color: '#a0d911' }}>Grader ({graderPag.total})</span>} key="grader">
            <Table
              columns={columns}
              dataSource={graderLogs}
              rowKey="id"
              loading={loading}
              pagination={makePagination(graderPag, loadGraderLogs, '条 Grader 记录')}
              scroll={{ x: 1000 }}
            />
          </TabPane>

          <TabPane tab={`解析失败 (${failedPag.total})`} key="failed">
            <Table
              columns={columns}
              dataSource={failedLogs}
              rowKey="id"
              loading={loading}
              pagination={makePagination(failedPag, loadFailedLogs)}
              scroll={{ x: 1000 }}
            />
          </TabPane>
        </Tabs>
      </Card>

      {/* 详情弹窗 */}
      <Modal
        title="AI交互详情"
        open={detailModalVisible}
        onCancel={() => { setDetailModalVisible(false); setSelectedLog(null); }}
        footer={null}
        width={1000}
        style={{ top: 20 }}
        destroyOnClose
      >
        {detailLoading && <div style={{ textAlign: 'center', padding: 40 }}>加载中...</div>}
        {!detailLoading && selectedLog && (
          <div>
            <Space direction="vertical" style={{ width: '100%' }} size="large">
              {/* API原始请求 */}
              {selectedLog.api_request_full && (
                <Card size="small" title="🔵 API原始请求">
                  <TextArea
                    value={JSON.stringify(JSON.parse(selectedLog.api_request_full), null, 2)}
                    readOnly
                    autoSize={{ minRows: 6, maxRows: 20 }}
                    style={{ fontSize: '12px', fontFamily: 'monospace', backgroundColor: '#f5f5f5' }}
                  />
                </Card>
              )}

              {/* API原始响应 */}
              {selectedLog.api_response_full && (
                <Card size="small" title="🟢 API原始响应">
                  <TextArea
                    value={JSON.stringify(JSON.parse(selectedLog.api_response_full), null, 2)}
                    readOnly
                    autoSize={{ minRows: 6, maxRows: 20 }}
                    style={{ fontSize: '12px', fontFamily: 'monospace', backgroundColor: '#f5f5f5' }}
                  />
                </Card>
              )}

              {/* 基本信息 */}
              <Card size="small" title="基本信息">
                <Space direction="vertical" style={{ width: '100%' }}>
                  <Text><strong>时间:</strong> {new Date(selectedLog.created_at).toLocaleString()}</Text>
                  <Text><strong>模型:</strong> <Tag color="blue">{selectedLog.model_used}</Tag></Text>
                  {selectedLog.prompt_name && (
                    <Text><strong>提示词:</strong> <Tag color="purple">{selectedLog.prompt_name}</Tag>
                      {selectedLog.prompt_id && <Text type="secondary" style={{ marginLeft: 8 }}>ID: {selectedLog.prompt_id}</Text>}
                    </Text>
                  )}
                  {selectedLog.call_type && (
                    <Text><strong>调用类型:</strong> <Tag color="green">{selectedLog.call_type}</Tag></Text>
                  )}
                  <Text><strong>重试次数:</strong> <Tag color={selectedLog.retry_count > 0 ? 'orange' : 'green'}>{selectedLog.retry_count}</Tag></Text>
                  <Text><strong>解析状态:</strong> {
                    selectedLog.is_parsing_successful ? (
                      <Tag icon={<CheckCircleOutlined />} color="success">成功</Tag>
                    ) : (
                      <Tag icon={<CloseCircleOutlined />} color="error">失败</Tag>
                    )
                  }</Text>
                  {selectedLog.total_tokens && (
                    <Text><strong>Token统计:</strong> 
                      <Tag color="purple">总计: {selectedLog.total_tokens}</Tag>
                      <Tag color="blue">Prompt: {selectedLog.prompt_tokens || 0}</Tag>
                      <Tag color="cyan">Completion: {selectedLog.completion_tokens || 0}</Tag>
                    </Text>
                  )}
                  {selectedLog.response_time_ms && (
                    <Text><strong>响应时间:</strong> 
                      <Tag color={selectedLog.response_time_ms < 2000 ? 'green' : selectedLog.response_time_ms < 5000 ? 'orange' : 'red'}>
                        {selectedLog.response_time_ms}ms
                      </Tag>
                    </Text>
                  )}
                  {selectedLog.parsing_error && (
                    <Text><strong>解析错误:</strong> <Text type="danger">{selectedLog.parsing_error}</Text></Text>
                  )}
                </Space>
              </Card>

              {/* 用户输入 */}
              <Card size="small" title="用户输入">
                <TextArea
                  value={selectedLog.user_input}
                  readOnly
                  rows={4}
                  style={{ resize: 'vertical' }}
                />
              </Card>

              {/* 系统提示词 */}
              <Card size="small" title="系统提示词">
                <TextArea
                  value={selectedLog.system_prompt}
                  readOnly
                  rows={15}
                  style={{ fontSize: '12px', resize: 'vertical' }}
                />
              </Card>

              {/* AI原始输出 */}
              <Card size="small" title="AI原始输出">
                <TextArea
                  value={selectedLog.ai_raw_output}
                  readOnly
                  rows={10}
                  style={{ resize: 'vertical' }}
                />
              </Card>

              {/* AI解析输出 */}
              {selectedLog.ai_parsed_output && (
                <Card size="small" title="AI解析输出">
                  <TextArea
                    value={selectedLog.ai_parsed_output}
                    readOnly
                    rows={8}
                    style={{ resize: 'vertical' }}
                  />
                </Card>
              )}
            </Space>
          </div>
        )}
      </Modal>
    </div>
  );
};

export default AuditManagement;

