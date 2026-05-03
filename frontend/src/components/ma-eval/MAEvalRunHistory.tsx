/**
 * MA Eval 执行历史
 *
 * Run 列表 → Trial 列表（含 node_grades / llm_calls_summary）→ Trial 详情 Drawer
 *
 * Trial 详情对齐 ManaSim Eval 标准：
 * - 对话记录 + 每条消息的认知状态 / parsed_info
 * - 对话级评分 + Grader LLM 交互详情可展开
 * - 节点级评分 + Grader prompt/output 可展开
 * - LLM 调用按节点类型汇总 + 明细表 + Popover 查看 prompt/output
 * - LLM 调用行内关联对应 node_grades
 */

import React, { useState, useEffect, useCallback } from 'react';
import {
  Card, Table, Button, Tag, Space, Typography, Popover,
  Progress, Modal, Spin, Descriptions, message, Tooltip, Drawer, Collapse,
  Input, Select,
} from 'antd';
import {
  ReloadOutlined, DownloadOutlined, StopOutlined,
  EyeOutlined, InfoCircleOutlined, CodeOutlined,
  CaretRightOutlined, DeleteOutlined,
} from '@ant-design/icons';
import { maEvalApi } from '../../services/maEvalApi';
import { API_BASE_URL } from '../../services/api';
import { shouldPollRuns, POLLING_INTERVAL_MS } from '../../utils/runProgress';
import { filterRuns } from '../../utils/runFilter';

const { Text, Paragraph } = Typography;
const { Panel } = Collapse;

const STATUS_COLORS: Record<string, string> = {
  pending: 'default', running: 'processing', completed: 'success',
  failed: 'error', stopped: 'warning', done: 'success', grading: 'processing',
};

const scoreColor = (s: number | null) =>
  s == null ? 'default' : s >= 4 ? 'green' : s >= 3 ? 'orange' : 'red';

const SCROLLBOX: React.CSSProperties = {
  maxHeight: 260, overflow: 'auto', fontSize: 12,
  whiteSpace: 'pre-wrap', wordBreak: 'break-all',
  background: '#fafafa', padding: 8, borderRadius: 4,
};

const MAEvalRunHistory: React.FC = () => {
  const [runs, setRuns] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [detailRun, setDetailRun] = useState<any>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [trialDetail, setTrialDetail] = useState<any>(null);
  const [trialDetailLoading, setTrialDetailLoading] = useState(false);
  const [selectedRowKeys, setSelectedRowKeys] = useState<React.Key[]>([]);
  // 列表筛选
  const [searchKeyword, setSearchKeyword] = useState('');
  const [statusFilter, setStatusFilter] = useState<string[]>([]);

  const loadRuns = useCallback(async () => {
    setLoading(true);
    try {
      const res = await maEvalApi.runs.getAll();
      if (res.data.success) setRuns(res.data.data);
    } catch { message.error('加载执行历史失败'); }
    finally { setLoading(false); }
  }, []);

  // Bug #18 修复：静默版（不动 loading state，避免轮询时表格闪烁）
  const loadRunsSilent = useCallback(async () => {
    try {
      const res = await maEvalApi.runs.getAll();
      if (res.data.success) setRuns(res.data.data);
    } catch { /* 静默忽略，下一次轮询会重试 */ }
  }, []);

  useEffect(() => { loadRuns(); }, [loadRuns]);

  // Bug #18 修复：仅当有 pending/running 的 Run 时启用轮询，避免无意义请求。
  // 后端 SSE 端点 /runs/:id/progress 是单 run 的，多 run 场景下用列表轮询更稳。
  useEffect(() => {
    if (!shouldPollRuns(runs)) return;
    const timer = setInterval(loadRunsSilent, POLLING_INTERVAL_MS);
    return () => clearInterval(timer);
  }, [runs, loadRunsSilent]);

  const loadRunDetail = async (runId: string) => {
    setDetailLoading(true);
    try {
      const res = await maEvalApi.runs.getById(runId);
      if (res.data.success) setDetailRun(res.data.data);
    } catch { message.error('加载详情失败'); }
    finally { setDetailLoading(false); }
  };

  const loadTrialDetail = async (trialId: string) => {
    setTrialDetailLoading(true);
    try {
      const res = await maEvalApi.trials.getById(trialId);
      if (res.data.success) setTrialDetail(res.data.data);
    } catch { message.error('加载 Trial 详情失败'); }
    finally { setTrialDetailLoading(false); }
  };

  const handleStop = async (runId: string) => {
    try {
      await maEvalApi.runs.stop(runId);
      message.success('已发送停止信号');
      setTimeout(loadRuns, 2000);
    } catch { message.error('停止失败'); }
  };

  const handleDeleteRun = async (runId: string) => {
    try {
      await maEvalApi.runs.delete(runId);
      message.success('已删除');
      setSelectedRowKeys(prev => prev.filter(k => k !== runId));
      loadRuns();
    } catch (err: any) {
      message.error(err.response?.data?.error || '删除失败');
    }
  };

  const handleBatchDelete = () => {
    if (selectedRowKeys.length === 0) return;
    Modal.confirm({
      title: `确认删除 ${selectedRowKeys.length} 条执行记录？`,
      content: '删除后不可恢复，关联的 Trial、评分和 LLM 调用记录将一并删除。正在执行中的 Run 会被后端拒绝。',
      okText: '确认删除',
      okButtonProps: { danger: true },
      onOk: async () => {
        try {
          await maEvalApi.runs.batchDelete(selectedRowKeys as string[]);
          message.success(`已删除 ${selectedRowKeys.length} 条记录`);
          setSelectedRowKeys([]);
          loadRuns();
        } catch (err: any) {
          message.error(err.response?.data?.error || '批量删除失败');
        }
      },
    });
  };

  // =========================================================================
  // Run 列表列
  // =========================================================================

  const columns = [
    {
      title: 'Eval', dataIndex: 'eval_name_snapshot', ellipsis: true,
      render: (name: string) => <Text strong>{name}</Text>,
    },
    {
      title: '状态', dataIndex: 'status', width: 100,
      render: (s: string) => <Tag color={STATUS_COLORS[s] || 'default'}>{s}</Tag>,
    },
    {
      title: '进度', width: 200,
      render: (_: any, r: any) => {
        const pct = r.total_trials > 0 ? Math.round((r.completed_trials / r.total_trials) * 100) : 0;
        return (
          <Space>
            <Progress percent={pct} size="small" style={{ width: 120 }} />
            <Text type="secondary">{r.completed_trials}/{r.total_trials}</Text>
          </Space>
        );
      },
    },
    {
      title: '开始时间', dataIndex: 'started_at', width: 170,
      render: (t: string | null) => t ? new Date(t).toLocaleString('zh-CN') : '-',
    },
    {
      title: '操作', width: 220,
      render: (_: any, r: any) => (
        <Space size="small">
          <Tooltip title="查看详情">
            <Button type="text" size="small" icon={<EyeOutlined />} onClick={() => loadRunDetail(r.id)} />
          </Tooltip>
          {r.status === 'running' && (
            <Tooltip title="停止">
              <Button type="text" size="small" danger icon={<StopOutlined />} onClick={() => handleStop(r.id)} />
            </Tooltip>
          )}
          {r.status === 'completed' && (
            <>
              <Tooltip title="导出 JSON">
                <Button type="text" size="small" icon={<DownloadOutlined />}
                  onClick={() => window.open(`${API_BASE_URL}/ma/eval/runs/${r.id}/export/json`)} />
              </Tooltip>
              <Tooltip title="导出 CSV">
                <Button type="text" size="small"
                  onClick={() => window.open(`${API_BASE_URL}/ma/eval/runs/${r.id}/export/csv`)}>CSV</Button>
              </Tooltip>
            </>
          )}
          <Tooltip title="删除">
            <Button type="text" size="small" danger icon={<DeleteOutlined />}
              onClick={() => Modal.confirm({
                title: '确认删除此执行记录？',
                content: '关联的 Trial、评分和 LLM 调用记录将一并删除。',
                okText: '删除', okButtonProps: { danger: true },
                onOk: () => handleDeleteRun(r.id),
              })}
            />
          </Tooltip>
        </Space>
      ),
    },
  ];

  // =========================================================================
  // Trial 列表列（Run Detail Modal）
  // =========================================================================

  const trialColumns = [
    { title: '#', dataIndex: 'trial_number', width: 45 },
    { title: '场景', dataIndex: 'scene_name', ellipsis: true, width: 120 },
    { title: 'Sim', dataIndex: 'simulator_name', ellipsis: true, width: 90 },
    {
      title: '状态', dataIndex: 'status', width: 80,
      render: (s: string) => <Tag color={STATUS_COLORS[s] || 'default'}>{s}</Tag>,
    },
    { title: '轮', width: 55, render: (_: any, r: any) => `${r.current_turn || 0}/${r.max_turns || '?'}` },
    {
      title: '结束', dataIndex: 'ending_reason', width: 80,
      render: (r: string) => r ? <Tag>{r}</Tag> : <Text type="secondary">-</Text>,
    },
    {
      title: '对话级评分', dataIndex: 'grades', width: 200,
      render: (grades: any[]) => {
        if (!grades?.length) return <Text type="secondary">-</Text>;
        return (
          <Space size={2} wrap>
            {grades.filter((g: any) => g.status === 'completed').map((g: any) => (
              <Tooltip key={g.id} title={g.reason || '无理由'}>
                <Tag color={scoreColor(g.score)} style={{ fontSize: 11, margin: 1 }}>
                  {g.grader_name_snapshot}: {g.score ?? '?'}
                </Tag>
              </Tooltip>
            ))}
          </Space>
        );
      },
    },
    {
      title: '节点评分', dataIndex: 'node_grades', width: 90,
      render: (ng: any[]) => {
        if (!ng?.length) return <Text type="secondary">-</Text>;
        const done = ng.filter((g: any) => g.status === 'completed' && g.score != null);
        if (!done.length) return <Tag>评分中</Tag>;
        const avg = done.reduce((s: number, g: any) => s + g.score, 0) / done.length;
        return <Tooltip title={`${done.length} 条`}><Tag color={scoreColor(avg)}>均{avg.toFixed(1)}</Tag></Tooltip>;
      },
    },
    {
      title: 'LLM', dataIndex: 'llm_calls_summary', width: 100,
      render: (s: any) => s
        ? <Tooltip title={`${s.totalPromptTokens}+${s.totalCompletionTokens} tokens, ${(s.totalDurationMs/1000).toFixed(1)}s`}>
            <Text type="secondary" style={{ fontSize: 11 }}>
              {s.totalCalls}次/{((s.totalPromptTokens+s.totalCompletionTokens)/1000).toFixed(1)}k
            </Text>
          </Tooltip>
        : '-',
    },
    {
      title: '', width: 40,
      render: (_: any, r: any) => (
        <Button type="link" size="small" icon={<InfoCircleOutlined />} onClick={() => loadTrialDetail(r.id)} />
      ),
    },
  ];

  // =========================================================================
  // Trial 详情 Drawer
  // =========================================================================

  const renderTrialDetail = () => {
    if (!trialDetail) return null;
    const { messages, grades, node_grades, llm_calls, llm_by_node_type } = trialDetail;

    const nodeGradesByCallId: Record<string, any[]> = {};
    (node_grades || []).forEach((ng: any) => {
      const key = ng.llm_call_id || '';
      if (!nodeGradesByCallId[key]) nodeGradesByCallId[key] = [];
      nodeGradesByCallId[key].push(ng);
    });

    // 按 turn_number 分组 facilitator LLM calls（排除 simulator 和 customer）
    const facilitatorCallsByTurn: Record<number, any[]> = {};
    (llm_calls || []).forEach((c: any) => {
      if (c.node_type?.startsWith('ma_facilitator_')) {
        const t = c.turn_number;
        if (!facilitatorCallsByTurn[t]) facilitatorCallsByTurn[t] = [];
        facilitatorCallsByTurn[t].push(c);
      }
    });

    return (
      <>
        {/* 元信息 */}
        <Descriptions size="small" bordered column={3} style={{ marginBottom: 16 }}>
          <Descriptions.Item label="场景">{trialDetail.scene_name}</Descriptions.Item>
          <Descriptions.Item label="Simulator">{trialDetail.simulator_name}</Descriptions.Item>
          <Descriptions.Item label="状态"><Tag color={STATUS_COLORS[trialDetail.status]}>{trialDetail.status}</Tag></Descriptions.Item>
          <Descriptions.Item label="轮数">{trialDetail.current_turn}/{trialDetail.max_turns}</Descriptions.Item>
          <Descriptions.Item label="结束原因">{trialDetail.ending_reason || '-'}</Descriptions.Item>
          <Descriptions.Item label="Facilitator">{trialDetail.facilitator_mode}</Descriptions.Item>
        </Descriptions>

        <Collapse
          defaultActiveKey={['messages', 'grades']}
          expandIcon={({ isActive }) => <CaretRightOutlined rotate={isActive ? 90 : 0} />}
          style={{ marginBottom: 16 }}
        >
          {/* ============ 对话记录 + 认知状态 ============ */}
          <Panel header={`对话记录 (${messages?.length || 0} 条)`} key="messages">
            <div style={{ maxHeight: 600, overflow: 'auto' }}>
              {messages?.map((m: any, i: number) => {
                const isUser = m.role === 'user';
                const psych = m.psychological_state;
                // 计算 turn number：每对 user+assistant = 1 turn
                const turnNum = Math.floor(i / 2) + 1;
                // facilitator 输出挂到 assistant 消息上
                const facCalls = !isUser ? (facilitatorCallsByTurn[turnNum] || []) : [];

                return (
                  <div key={i} style={{ marginBottom: 10, padding: '8px 12px', borderRadius: 8,
                    background: isUser ? '#e6f4ff' : '#f6ffed', border: '1px solid ' + (isUser ? '#91caff' : '#b7eb8f') }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
                      <Text strong style={{ fontSize: 12, color: isUser ? '#1677ff' : '#52c41a' }}>
                        {isUser ? '🧑 销售' : '🤖 客户'}
                      </Text>
                      {m.timestamp && <Text type="secondary" style={{ fontSize: 11 }}>{m.timestamp}</Text>}
                    </div>
                    <div style={{ whiteSpace: 'pre-wrap', fontSize: 13, lineHeight: 1.6 }}>{m.content}</div>

                    {/* 认知状态 — 只在 assistant 消息上展示 */}
                    {psych && (
                      <Collapse size="small" style={{ marginTop: 6, background: 'rgba(255,255,255,0.7)' }}>
                        <Panel header={<Text type="secondary" style={{ fontSize: 11 }}>🧠 认知状态</Text>} key="psych">
                          {renderPsychState(psych)}
                        </Panel>
                      </Collapse>
                    )}

                    {/* 各 Facilitator 独立分析 — 逐个展开 */}
                    {facCalls.length > 0 && (
                      <Collapse size="small" style={{ marginTop: 4, background: 'rgba(255,255,255,0.7)' }}>
                        {facCalls.map((fc: any) => (
                          <Panel
                            key={fc.id}
                            header={
                              <Space size={4}>
                                <Text type="secondary" style={{ fontSize: 11 }}>
                                  {fc.node_type_display || fc.node_type}
                                </Text>
                                <Text type="secondary" style={{ fontSize: 10 }}>
                                  ({fc.total_tokens}tok / {fc.duration_ms ? `${(fc.duration_ms/1000).toFixed(1)}s` : '-'})
                                </Text>
                              </Space>
                            }
                          >
                            <pre style={{ ...SCROLLBOX, maxHeight: 200 }}>{fc.llm_output || '(空)'}</pre>
                          </Panel>
                        ))}
                      </Collapse>
                    )}
                  </div>
                );
              })}
              {(!messages || messages.length === 0) && <Text type="secondary">无对话记录</Text>}
            </div>
          </Panel>

          {/* ============ 对话级评分 + Grader LLM 详情 ============ */}
          <Panel header={`对话级评分 (${grades?.filter((g: any) => g.status === 'completed').length || 0})`} key="grades">
            {grades?.filter((g: any) => g.status === 'completed').map((g: any) => (
              <Card key={g.id} size="small" style={{ marginBottom: 8 }} title={
                <Space>
                  <Text>{g.grader_name_snapshot}</Text>
                  {g.grader_type && <Tag style={{ fontSize: 10 }}>{g.grader_type}</Tag>}
                  <Tag color={scoreColor(g.score)}>{g.score}/5</Tag>
                </Space>
              }>
                <Paragraph style={{ margin: 0, fontSize: 13 }}>{g.reason || '无理由'}</Paragraph>
                {/* Grader LLM 交互详情 */}
                {(g.grader_llm_system_prompt || g.grader_llm_output) && (
                  <Collapse size="small" style={{ marginTop: 8 }}>
                    <Panel header={<Text type="secondary" style={{ fontSize: 11 }}><CodeOutlined /> Grader LLM 详情</Text>} key="llm">
                      {g.grader_llm_system_prompt && (
                        <>
                          <Text strong style={{ fontSize: 11 }}>System Prompt:</Text>
                          <pre style={SCROLLBOX}>{g.grader_llm_system_prompt}</pre>
                        </>
                      )}
                      {g.grader_llm_user_message && (
                        <>
                          <Text strong style={{ fontSize: 11 }}>User Message:</Text>
                          <pre style={{ ...SCROLLBOX, maxHeight: 80 }}>{g.grader_llm_user_message}</pre>
                        </>
                      )}
                      {g.grader_llm_output && (
                        <>
                          <Text strong style={{ fontSize: 11 }}>LLM Output:</Text>
                          <pre style={SCROLLBOX}>{g.grader_llm_output}</pre>
                        </>
                      )}
                      {(g.model_used || g.prompt_tokens) && (
                        <div style={{ marginTop: 4 }}>
                          <Text type="secondary" style={{ fontSize: 11 }}>
                            模型: {g.model_used} | Tokens: {g.prompt_tokens}+{g.completion_tokens} | 耗时: {g.duration_ms}ms
                          </Text>
                        </div>
                      )}
                    </Panel>
                  </Collapse>
                )}
              </Card>
            ))}
            {grades?.filter((g: any) => g.status === 'failed').map((g: any) => (
              <Card key={g.id} size="small" style={{ marginBottom: 8, borderColor: '#ff4d4f' }}
                title={<Text type="danger">{g.grader_name_snapshot} — 失败</Text>}>
                <Text type="danger">{g.error_message}</Text>
              </Card>
            ))}
          </Panel>

          {/* ============ LLM 按节点类型汇总 ============ */}
          {llm_by_node_type?.length > 0 && (
            <Panel header="LLM 调用按节点类型汇总" key="llm_summary">
              <Table size="small" pagination={false} dataSource={llm_by_node_type} rowKey="node_type"
                columns={[
                  { title: '节点', dataIndex: 'node_type', render: (t: string, r: any) => r.node_type_display || t },
                  { title: '次数', dataIndex: 'call_count', width: 60 },
                  { title: '总 Tokens', width: 100, render: (_: any, r: any) => (r.total_prompt_tokens || 0) + (r.total_completion_tokens || 0) },
                  { title: '均 Tokens', dataIndex: 'avg_tokens', width: 90, render: (v: number) => Math.round(v) },
                  { title: '均耗时', dataIndex: 'avg_duration_ms', width: 80, render: (v: number) => `${(v/1000).toFixed(2)}s` },
                ] as any}
              />
            </Panel>
          )}

          {/* ============ LLM 调用明细 + Popover + 行内 node_grades ============ */}
          {llm_calls?.length > 0 && (
            <Panel header={`LLM 调用明细 (${llm_calls.length})`} key="llm_calls">
              <Table size="small" pagination={false} dataSource={llm_calls} rowKey="id"
                columns={[
                  { title: '轮', dataIndex: 'turn_number', width: 35 },
                  {
                    title: '节点', dataIndex: 'node_type_display', width: 120,
                    render: (d: string, r: any) => <Tag style={{ fontSize: 11 }}>{d || r.node_type}</Tag>,
                  },
                  { title: '模型', dataIndex: 'model_used', width: 80, ellipsis: true },
                  {
                    title: 'Tokens', dataIndex: 'total_tokens', width: 70,
                    render: (t: number, r: any) => (
                      <Tooltip title={`prompt: ${r.prompt_tokens}, completion: ${r.completion_tokens}`}>{t}</Tooltip>
                    ),
                  },
                  {
                    title: '耗时', dataIndex: 'duration_ms', width: 60,
                    render: (ms: number) => ms ? `${(ms/1000).toFixed(1)}s` : '-',
                  },
                  {
                    title: '节点评分', width: 70,
                    render: (_: any, r: any) => {
                      const ngs = nodeGradesByCallId[r.id];
                      if (!ngs?.length) return <Text type="secondary">-</Text>;
                      return (
                        <Space size={2}>
                          {ngs.map((ng: any) => (
                            <Tooltip key={ng.id} title={`${ng.grader_name_snapshot}: ${ng.reason || ''}`}>
                              <Tag color={scoreColor(ng.score)} style={{ fontSize: 10 }}>{ng.score}</Tag>
                            </Tooltip>
                          ))}
                        </Space>
                      );
                    },
                  },
                  {
                    title: '详情', width: 50,
                    render: (_: any, r: any) => (
                      <Popover
                        trigger="click"
                        title={`${r.node_type_display || r.node_type} (Turn ${r.turn_number})`}
                        overlayStyle={{ maxWidth: 600 }}
                        content={
                          <div style={{ maxWidth: 560 }}>
                            <Text strong style={{ fontSize: 11 }}>System Prompt:</Text>
                            <pre style={SCROLLBOX}>{r.system_prompt || '(空)'}</pre>
                            <Text strong style={{ fontSize: 11 }}>User Message:</Text>
                            <pre style={{ ...SCROLLBOX, maxHeight: 150 }}>{r.user_message || '(空)'}</pre>
                            <Text strong style={{ fontSize: 11 }}>LLM Output:</Text>
                            <pre style={SCROLLBOX}>{r.llm_output || '(空)'}</pre>
                            {/* 该 LLM call 的 node grades */}
                            {nodeGradesByCallId[r.id]?.length > 0 && (
                              <>
                                <Text strong style={{ fontSize: 11, display: 'block', marginTop: 8 }}>节点评分:</Text>
                                {nodeGradesByCallId[r.id].map((ng: any) => (
                                  <div key={ng.id} style={{ marginTop: 4, padding: 6, background: '#f5f5f5', borderRadius: 4 }}>
                                    <Space>
                                      <Text style={{ fontSize: 12 }}>{ng.grader_name_snapshot}</Text>
                                      <Tag color={scoreColor(ng.score)}>{ng.score}/5</Tag>
                                    </Space>
                                    <div style={{ fontSize: 12, marginTop: 2 }}>{ng.reason}</div>
                                    {ng.grader_prompt && (
                                      <Collapse size="small" style={{ marginTop: 4 }}>
                                        <Panel header={<Text type="secondary" style={{ fontSize: 10 }}>Grader Prompt/Output</Text>} key="gd">
                                          <pre style={{ ...SCROLLBOX, maxHeight: 150 }}>{ng.grader_prompt}</pre>
                                          <pre style={{ ...SCROLLBOX, maxHeight: 150 }}>{ng.grader_output}</pre>
                                        </Panel>
                                      </Collapse>
                                    )}
                                  </div>
                                ))}
                              </>
                            )}
                          </div>
                        }
                      >
                        <Button type="link" size="small" icon={<CodeOutlined />} />
                      </Popover>
                    ),
                  },
                ] as any}
              />
            </Panel>
          )}

          {/* ============ 独立节点级评分汇总 ============ */}
          {node_grades?.length > 0 && (
            <Panel header={`节点级评分汇总 (${node_grades.length})`} key="node_grades">
              <Table size="small" pagination={false} dataSource={node_grades} rowKey="id"
                columns={[
                  { title: '轮', dataIndex: 'turn_number', width: 35 },
                  { title: '节点', dataIndex: 'node_type', width: 110, render: (t: string) => <Tag style={{ fontSize: 11 }}>{t}</Tag> },
                  { title: 'Grader', dataIndex: 'grader_name_snapshot', ellipsis: true, width: 130 },
                  { title: '分', dataIndex: 'score', width: 45, render: (s: number) => <Tag color={scoreColor(s)}>{s}</Tag> },
                  { title: '理由', dataIndex: 'reason', ellipsis: true,
                    render: (r: string) => <Tooltip title={r}><Text style={{ fontSize: 12 }}>{r || '-'}</Text></Tooltip> },
                  {
                    title: '', width: 40,
                    render: (_: any, r: any) => r.grader_prompt ? (
                      <Popover trigger="click" title="Grader Prompt/Output" overlayStyle={{ maxWidth: 500 }}
                        content={<div style={{ maxWidth: 480 }}>
                          <pre style={SCROLLBOX}>{r.grader_prompt}</pre>
                          <pre style={SCROLLBOX}>{r.grader_output}</pre>
                        </div>}>
                        <Button type="link" size="small" icon={<CodeOutlined />} />
                      </Popover>
                    ) : null,
                  },
                ] as any}
              />
            </Panel>
          )}
        </Collapse>
      </>
    );
  };

  return (
    <>
      <Card title="执行历史" extra={
        <Space>
          {selectedRowKeys.length > 0 && (
            <Button danger icon={<DeleteOutlined />} onClick={handleBatchDelete}>
              删除选中 ({selectedRowKeys.length})
            </Button>
          )}
          <Button icon={<ReloadOutlined />} onClick={loadRuns} loading={loading}>刷新</Button>
        </Space>
      }>
        {/* 搜索 + 状态过滤 */}
        <Space style={{ marginBottom: 12, width: '100%' }} wrap>
          <Input.Search
            placeholder="搜索 Eval 名"
            allowClear
            value={searchKeyword}
            onChange={(e) => setSearchKeyword(e.target.value)}
            style={{ width: 240 }}
          />
          <Select
            mode="multiple"
            placeholder="按状态过滤"
            allowClear
            value={statusFilter}
            onChange={setStatusFilter}
            style={{ minWidth: 220 }}
            options={[
              { value: 'pending',   label: '等待中' },
              { value: 'running',   label: '运行中' },
              { value: 'completed', label: '已完成' },
              { value: 'failed',    label: '失败' },
              { value: 'stopped',   label: '已停止' },
            ]}
          />
          {(searchKeyword || statusFilter.length > 0) && (
            <Text type="secondary" style={{ fontSize: 12 }}>
              共匹配 {filterRuns(runs, { search: searchKeyword, statuses: statusFilter }).length} / {runs.length} 条
            </Text>
          )}
        </Space>

        <Table columns={columns as any}
          dataSource={filterRuns(runs, { search: searchKeyword, statuses: statusFilter })}
          rowKey="id" size="small"
          pagination={{ pageSize: 20 }} loading={loading}
          rowSelection={{
            selectedRowKeys,
            onChange: setSelectedRowKeys,
          }}
        />
      </Card>

      {/* Run Detail Modal */}
      <Modal
        title={detailRun ? `Run: ${detailRun.eval_name_snapshot}` : '执行详情'}
        open={!!detailRun} onCancel={() => setDetailRun(null)} footer={null} width={1200}
      >
        <Spin spinning={detailLoading}>
          {detailRun && (
            <>
              <Descriptions size="small" bordered column={4} style={{ marginBottom: 16 }}>
                <Descriptions.Item label="状态"><Tag color={STATUS_COLORS[detailRun.status]}>{detailRun.status}</Tag></Descriptions.Item>
                <Descriptions.Item label="进度">{detailRun.completed_trials}/{detailRun.total_trials}</Descriptions.Item>
                <Descriptions.Item label="开始">{detailRun.started_at ? new Date(detailRun.started_at).toLocaleString('zh-CN') : '-'}</Descriptions.Item>
                <Descriptions.Item label="结束">{detailRun.completed_at ? new Date(detailRun.completed_at).toLocaleString('zh-CN') : '-'}</Descriptions.Item>
              </Descriptions>
              <Table columns={trialColumns as any} dataSource={detailRun.trials || []} rowKey="id"
                size="small" pagination={false} scroll={{ x: 1100 }} />
            </>
          )}
        </Spin>
      </Modal>

      {/* Trial Detail Drawer */}
      <Drawer
        title={trialDetail ? `Trial #${trialDetail.trial_number} 详情` : 'Trial 详情'}
        open={!!trialDetail} onClose={() => setTrialDetail(null)} width={900} destroyOnClose
      >
        <Spin spinning={trialDetailLoading}>{renderTrialDetail()}</Spin>
      </Drawer>
    </>
  );
};

// ============================================================================
// 认知状态渲染 — 安全处理复杂嵌套对象
// （export 仅为单元测试使用）
// ============================================================================

export function renderPsychState(psych: any) {
  if (!psych || typeof psych !== 'object') return <Text type="secondary">-</Text>;
  const cs = psych.customerState;
  if (!cs) return <pre style={{ ...SCROLLBOX_STATIC, maxHeight: 200 }}>{JSON.stringify(psych, null, 2)}</pre>;

  return (
    <div style={{ fontSize: 12 }}>
      {cs.trust && (
        <div style={{ marginBottom: 4 }}>
          <Text strong>Trust:</Text> {cs.trust.score ?? cs.trust}
          {cs.trust.progressSummary && <Text type="secondary"> — {cs.trust.progressSummary}</Text>}
        </div>
      )}
      {cs.concernPoints?.length > 0 && (
        <div style={{ marginBottom: 4 }}>
          <Text strong>Concerns:</Text>
          {cs.concernPoints.map((c: any, i: number) => (
            <Tag key={i} color={c.status === 'resolved' ? 'green' : c.status === 'in-depth' ? 'orange' : 'default'}
              style={{ fontSize: 10, margin: 2 }}>
              {c.concern?.slice(0, 30) || c.id}: {c.status}
            </Tag>
          ))}
        </div>
      )}
      {cs.keyObjections?.length > 0 && (
        <div style={{ marginBottom: 4 }}>
          <Text strong>Objections:</Text>
          {cs.keyObjections.map((o: any, i: number) => (
            <Tag key={i} color={o.status === 'resolved' ? 'green' : o.status === 'voiced' ? 'red' : 'default'}
              style={{ fontSize: 10, margin: 2 }}>
              {(o.objection || o.id || '').slice(0, 30)}: {o.status}
            </Tag>
          ))}
        </div>
      )}
      {/* Bug #10 修复：旧代码用 cs.commitmentState（字段名错），实际数据结构是 cs.commitment.{willingnessStatus, briefing} */}
      {cs.commitment && (cs.commitment.willingnessStatus || cs.commitment.briefing) && (
        <div>
          <Text strong>Commitment:</Text>
          {cs.commitment.willingnessStatus && (
            <Tag color={cs.commitment.willingnessStatus === 'intending' ? 'green' : 'default'}
              style={{ fontSize: 10, marginLeft: 4 }}>
              {cs.commitment.willingnessStatus}
            </Tag>
          )}
          {cs.commitment.briefing && (
            <Text type="secondary"> — {cs.commitment.briefing}</Text>
          )}
        </div>
      )}
    </div>
  );
}

const SCROLLBOX_STATIC: React.CSSProperties = {
  maxHeight: 260, overflow: 'auto', fontSize: 12,
  whiteSpace: 'pre-wrap', wordBreak: 'break-all',
  background: '#fafafa', padding: 8, borderRadius: 4,
};

export default MAEvalRunHistory;
