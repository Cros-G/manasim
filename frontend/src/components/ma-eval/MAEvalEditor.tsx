/**
 * MA Eval 编辑器（Drawer）
 *
 * 配置 Eval 的基本信息、Eval 级 Grader、Task 列表（场景/Simulator/参数/Grader）
 */

import React, { useState, useEffect } from 'react';
import {
  Drawer, Card, Button, Form, Input, Select, InputNumber,
  message, Space, Tag, Typography, Spin, Divider, Popconfirm,
  Row, Col, Collapse, Checkbox, Modal, Dropdown,
} from 'antd';
import { PlusOutlined, DeleteOutlined, CopyOutlined, ThunderboltOutlined } from '@ant-design/icons';
import { maEvalApi } from '../../services/maEvalApi';
import { maApi } from '../../services/maApi';
import { sceneApi } from '../../services/api';
import type { MAEvalGrader, MAEvalDefinition, MALLMNodeType } from '../../types/maEval';
import { mergeNodeGraderConfigs, setGraderNodeTypes } from '../../utils/nodeGraderConfig';

// Bug #15 修复：节点级 Grader UI 中可选的节点类型与中文显示名
const NODE_TYPE_OPTIONS: Array<{ value: MALLMNodeType; label: string }> = [
  { value: 'ma_simulator',                 label: 'Simulator（销售）' },
  { value: 'ma_facilitator_trust',         label: 'Facilitator·信任' },
  { value: 'ma_facilitator_stage',         label: 'Facilitator·环节' },
  { value: 'ma_facilitator_state',         label: 'Facilitator·状态' },
  { value: 'ma_facilitator_info_extractor',label: 'Facilitator·信息提取' },
  { value: 'ma_facilitator_divergence',    label: 'Facilitator·发散检测' },
  { value: 'ma_customer',                  label: 'Customer（客户）' },
  { value: 'ma_intent_detector',           label: '意图检测' },
];

const { Text, Title } = Typography;
const { Panel } = Collapse;

interface Scene { id: string; name: string; variant?: string; }
interface Simulator { id: string; name: string; }
interface TaskWithDetails {
  id: string;
  scene_id: string;
  simulator_id: string;
  max_turns: number;
  trial_count: number;
  model: string;
  facilitator_mode: string;
  ending_mode: string;
  scene_name: string;
  simulator_name: string;
  grader_ids: string[];
  node_grader_configs: { grader_id: string; node_type: string }[];
}

interface Props {
  evalId: string;
  visible: boolean;
  onClose: () => void;
}

const MAEvalEditor: React.FC<Props> = ({ evalId, visible, onClose }) => {
  const [loading, setLoading] = useState(true);
  const [evalDef, setEvalDef] = useState<MAEvalDefinition | null>(null);
  const [tasks, setTasks] = useState<TaskWithDetails[]>([]);
  const [evalGraderIds, setEvalGraderIds] = useState<string[]>([]);
  const [graders, setGraders] = useState<MAEvalGrader[]>([]);
  const [scenes, setScenes] = useState<Scene[]>([]);
  const [simulators, setSimulators] = useState<Simulator[]>([]);

  const [addTaskVisible, setAddTaskVisible] = useState(false);
  const [taskForm] = Form.useForm();
  const [batchVisible, setBatchVisible] = useState(false);
  const [batchForm] = Form.useForm();
  const [batchCreating, setBatchCreating] = useState(false);
  const [copyVisible, setCopyVisible] = useState(false);
  const [copySourceSceneId, setCopySourceSceneId] = useState<string>('');
  const [copyTargetSceneIds, setCopyTargetSceneIds] = useState<string[]>([]);
  const [copyCreating, setCopyCreating] = useState(false);

  const loadData = async () => {
    setLoading(true);
    try {
      const [evalRes, graderRes, sceneRes, simRes] = await Promise.all([
        maEvalApi.definitions.getById(evalId),
        maEvalApi.graders.getAll(),
        sceneApi.getAllScenes(),
        maApi.simulators.getAll(),
      ]);

      if (evalRes.data.success) {
        const d = evalRes.data.data;
        setEvalDef(d);
        setTasks(d.tasks || []);
        setEvalGraderIds(d.grader_ids || []);
      }
      if (graderRes.data.success) setGraders(graderRes.data.data);

      const sceneData = (sceneRes.data as any).data || sceneRes.data;
      setScenes(Array.isArray(sceneData) ? sceneData : []);

      const simData = (simRes.data as any).data || simRes.data;
      setSimulators(Array.isArray(simData) ? simData : []);
    } catch (err: any) {
      message.error('加载数据失败');
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (visible) loadData();
  }, [visible, evalId]);

  const handleSaveEvalGraders = async (ids: string[]) => {
    try {
      await maEvalApi.definitions.setGraders(evalId, ids);
      setEvalGraderIds(ids);
      message.success('Eval 级 Grader 已更新');
    } catch {
      message.error('更新失败');
    }
  };

  const handleAddTask = async () => {
    try {
      const values = await taskForm.validateFields();
      await maEvalApi.tasks.create(evalId, values);
      message.success('Task 已添加');
      setAddTaskVisible(false);
      taskForm.resetFields();
      loadData();
    } catch (err: any) {
      if (err.response?.data?.error) message.error(err.response.data.error);
    }
  };

  const handleDeleteTask = async (taskId: string) => {
    try {
      await maEvalApi.tasks.delete(taskId);
      message.success('Task 已删除');
      loadData();
    } catch {
      message.error('删除失败');
    }
  };

  const handleTaskGradersChange = async (taskId: string, graderIds: string[]) => {
    try {
      await maEvalApi.tasks.setGraders(taskId, graderIds);
      message.success('Task Grader 已更新');
      loadData();
    } catch {
      message.error('更新失败');
    }
  };

  // Bug #15 修复：节点级 Grader 的勾选/取消勾选 → 调用 setNodeGraders
  const handleTaskNodeGraderToggle = async (
    task: TaskWithDetails,
    graderId: string,
    nodeType: string,
    checked: boolean,
  ) => {
    const next = mergeNodeGraderConfigs(task.node_grader_configs || [], graderId, nodeType, checked);
    try {
      await maEvalApi.tasks.setNodeGraders(task.id, next);
      // 乐观更新本地状态，避免每次切换都 reload
      setTasks(prev => prev.map(t => t.id === task.id ? { ...t, node_grader_configs: next } : t));
    } catch {
      message.error('节点级 Grader 更新失败');
    }
  };

  // 批量操作：把某 grader 的节点类型一次性设置为指定列表
  const handleTaskNodeGraderBatch = async (
    task: TaskWithDetails,
    graderId: string,
    nodeTypes: string[],
  ) => {
    const next = setGraderNodeTypes(task.node_grader_configs || [], graderId, nodeTypes);
    try {
      await maEvalApi.tasks.setNodeGraders(task.id, next);
      setTasks(prev => prev.map(t => t.id === task.id ? { ...t, node_grader_configs: next } : t));
    } catch {
      message.error('批量更新失败');
    }
  };

  const handleBatchCreate = async () => {
    try {
      const values = await batchForm.validateFields();
      const { scene_id, simulator_ids, max_turns, trial_count, model, facilitator_mode, ending_mode } = values;
      if (!simulator_ids || simulator_ids.length === 0) {
        message.warning('请选择至少一个 Simulator'); return;
      }
      setBatchCreating(true);
      let created = 0;
      for (const simId of simulator_ids) {
        try {
          await maEvalApi.tasks.create(evalId, {
            scene_id, simulator_id: simId, max_turns, trial_count, model, facilitator_mode, ending_mode,
          });
          created++;
        } catch (err: any) {
          message.error(`创建失败 (${simId}): ${err.response?.data?.error || err.message}`);
        }
      }
      message.success(`已创建 ${created} 个 Task`);
      setBatchVisible(false);
      batchForm.resetFields();
      loadData();
    } catch { /* validation error */ }
    finally { setBatchCreating(false); }
  };

  const handleBatchChangeEndingMode = async (endingMode: string) => {
    if (tasks.length === 0) return;
    const maxTurns = endingMode === 'turns' ? 10 : 20;
    try {
      await Promise.all(tasks.map(t =>
        maEvalApi.tasks.update(t.id, { ending_mode: endingMode, max_turns: maxTurns })
      ));
      message.success(`已将全部 ${tasks.length} 个 Task 切换为「${endingMode === 'natural' ? '自然结束' : '固定轮数'}」`);
      loadData();
    } catch { message.error('批量切换失败'); }
  };

  const handleCopyTasks = async () => {
    if (copyTargetSceneIds.length === 0) { message.warning('请选择目标场景'); return; }
    const sourceTasks = tasks.filter(t => t.scene_id === copySourceSceneId);
    if (sourceTasks.length === 0) { message.warning('源场景下无 Task'); return; }
    setCopyCreating(true);
    let created = 0;
    for (const targetSceneId of copyTargetSceneIds) {
      for (const t of sourceTasks) {
        try {
          await maEvalApi.tasks.create(evalId, {
            scene_id: targetSceneId,
            simulator_id: t.simulator_id,
            max_turns: t.max_turns,
            trial_count: t.trial_count,
            model: t.model,
            facilitator_mode: t.facilitator_mode,
            ending_mode: t.ending_mode,
          });
          created++;
        } catch { /* skip */ }
      }
    }
    message.success(`已复制 ${created} 个 Task 到 ${copyTargetSceneIds.length} 个场景`);
    setCopyVisible(false);
    setCopyTargetSceneIds([]);
    loadData();
    setCopyCreating(false);
  };

  const tasksByScene = tasks.reduce<Record<string, TaskWithDetails[]>>((acc, t) => {
    const key = t.scene_id;
    if (!acc[key]) acc[key] = [];
    acc[key].push(t);
    return acc;
  }, {});

  const conversationGraders = graders.filter(g => g.grader_type === 'conversation');
  const nodeGraders = graders.filter(g => g.grader_type === 'llm_node');

  const renderTaskPanel = (task: TaskWithDetails, idx: number) => (
    <Panel
      key={task.id}
      header={
        <Space>
          <Text strong>Task {idx + 1}:</Text>
          <Text>{task.scene_name}</Text>
          <Tag>{task.simulator_name}</Tag>
          <Tag color="blue">{task.max_turns}轮 × {task.trial_count}次</Tag>
          <Tag color={task.ending_mode === 'natural' ? 'green' : 'default'}>{task.ending_mode}</Tag>
        </Space>
      }
      extra={
        <Popconfirm title="确认删除此 Task？" onConfirm={(e) => { e?.stopPropagation(); handleDeleteTask(task.id); }}>
          <Button type="text" size="small" danger icon={<DeleteOutlined />}
            onClick={e => e.stopPropagation()} />
        </Popconfirm>
      }
    >
      <Row gutter={[16, 8]}>
        <Col span={8}><Text type="secondary">模型：</Text>{task.model}</Col>
        <Col span={8}><Text type="secondary">Facilitator：</Text>{task.facilitator_mode}</Col>
        <Col span={8}><Text type="secondary">结束模式：</Text>{task.ending_mode}</Col>
      </Row>
      <Divider style={{ margin: '8px 0' }} />
      <Text strong>Task 级 Grader（对话级）：</Text>
      <Checkbox.Group
        value={task.grader_ids}
        onChange={(values) => handleTaskGradersChange(task.id, values as string[])}
        style={{ marginTop: 4 }}
      >
        <Row>
          {conversationGraders.map(g => (
            <Col span={12} key={g.id} style={{ marginBottom: 4 }}>
              <Checkbox value={g.id}>{g.name}</Checkbox>
            </Col>
          ))}
        </Row>
      </Checkbox.Group>

      {/* Bug #15 修复：节点级 Grader 配置（grader × node_type 矩阵） */}
      {nodeGraders.length > 0 && (
        <>
          <Divider style={{ margin: '12px 0 8px' }} />
          <Text strong>节点级 Grader（按 LLM 调用类型）：</Text>
          <div style={{ marginTop: 6 }}>
            {nodeGraders.map(g => {
              const applicableTypes = (g.applicable_node_types && g.applicable_node_types.length > 0)
                ? new Set<string>(g.applicable_node_types)
                : null;  // null 意为「适用于所有节点」
              const visibleOptions = NODE_TYPE_OPTIONS.filter(
                opt => !applicableTypes || applicableTypes.has(opt.value)
              );
              if (visibleOptions.length === 0) return null;
              const selectedNodeTypes = new Set(
                (task.node_grader_configs || [])
                  .filter(c => c.grader_id === g.id)
                  .map(c => c.node_type)
              );
              const allSelected = visibleOptions.length > 0
                && visibleOptions.every(opt => selectedNodeTypes.has(opt.value));
              const noneSelected = selectedNodeTypes.size === 0;
              return (
                <div key={g.id} style={{ marginBottom: 8, paddingLeft: 4 }}>
                  <div style={{ marginBottom: 4, display: 'flex', alignItems: 'center', gap: 8 }}>
                    <Text>{g.name}</Text>
                    {g.is_preset && <Tag color="blue" style={{ fontSize: 10 }}>预置</Tag>}
                    {/* 批量操作：全选 / 清空 */}
                    <Button
                      type="link"
                      size="small"
                      style={{ padding: 0, fontSize: 12 }}
                      disabled={allSelected}
                      onClick={() => handleTaskNodeGraderBatch(task, g.id, visibleOptions.map(o => o.value))}
                    >
                      全选
                    </Button>
                    <Button
                      type="link"
                      size="small"
                      style={{ padding: 0, fontSize: 12 }}
                      disabled={noneSelected}
                      onClick={() => handleTaskNodeGraderBatch(task, g.id, [])}
                    >
                      清空
                    </Button>
                  </div>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px 12px', paddingLeft: 8 }}>
                    {visibleOptions.map(opt => (
                      <Checkbox
                        key={opt.value}
                        checked={selectedNodeTypes.has(opt.value)}
                        onChange={e => handleTaskNodeGraderToggle(task, g.id, opt.value, e.target.checked)}
                        style={{ fontSize: 12 }}
                      >
                        {opt.label}
                      </Checkbox>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        </>
      )}
    </Panel>
  );

  const renderTaskList = (taskList: TaskWithDetails[]) => (
    <Collapse accordion size="small">
      {taskList.map((task, idx) => renderTaskPanel(task, idx))}
    </Collapse>
  );

  return (
    <Drawer
      title={evalDef ? `编辑: ${evalDef.name}` : '加载中...'}
      open={visible}
      onClose={onClose}
      width={720}
      destroyOnClose
    >
      <Spin spinning={loading}>
        {evalDef && (
          <>
            {/* Eval 基本信息 */}
            <Card size="small" title="基本信息" style={{ marginBottom: 16 }}>
              <p><Text strong>名称：</Text>{evalDef.name}</p>
              <p><Text strong>描述：</Text>{evalDef.description || '无'}</p>
            </Card>

            {/* Eval 级 Grader */}
            <Card size="small" title="Eval 级 Grader（适用于所有 Task）" style={{ marginBottom: 16 }}>
              <Checkbox.Group
                value={evalGraderIds}
                onChange={(values) => handleSaveEvalGraders(values as string[])}
              >
                <Row>
                  {conversationGraders.map(g => (
                    <Col span={12} key={g.id} style={{ marginBottom: 4 }}>
                      <Checkbox value={g.id}>
                        {g.name}
                        {g.is_preset && <Tag color="blue" style={{ marginLeft: 4, fontSize: 10 }}>预置</Tag>}
                      </Checkbox>
                    </Col>
                  ))}
                </Row>
              </Checkbox.Group>
              {conversationGraders.length === 0 && (
                <Text type="secondary">暂无对话级 Grader，请先到 Grader 管理中创建</Text>
              )}
            </Card>

            <Divider />

            {/* Task 列表 */}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
              <Title level={5} style={{ margin: 0 }}>Task 列表 ({tasks.length})</Title>
              <Space>
                {tasks.length > 0 && (
                  <Dropdown menu={{ items: [
                    { key: 'natural', label: '全部设为「自然结束」(20轮)', onClick: () => handleBatchChangeEndingMode('natural') },
                    { key: 'turns', label: '全部设为「固定轮数」(10轮)', onClick: () => handleBatchChangeEndingMode('turns') },
                  ]}} trigger={['click']}>
                    <Button size="small" icon={<ThunderboltOutlined />}>切换结束方式</Button>
                  </Dropdown>
                )}
                <Button icon={<PlusOutlined />} onClick={() => { batchForm.resetFields(); setBatchVisible(true); }}>
                  批量创建
                </Button>
                <Button onClick={() => { taskForm.resetFields(); setAddTaskVisible(true); }}>
                  添加 Task
                </Button>
              </Space>
            </div>

            {tasks.length === 0 ? (
              <Card size="small" style={{ textAlign: 'center', color: '#999' }}>
                暂无 Task，请添加
              </Card>
            ) : Object.keys(tasksByScene).length > 1 ? (
              /* 多场景 → 按场景分组展示 */
              <Collapse defaultActiveKey={Object.keys(tasksByScene)}>
                {Object.entries(tasksByScene).map(([sceneId, sceneTasks]) => {
                  const sceneName = sceneTasks[0]?.scene_name || sceneId;
                  return (
                    <Panel
                      key={sceneId}
                      header={<Space><Text strong>{sceneName}</Text><Tag>{sceneTasks.length} 个 Task</Tag></Space>}
                      extra={
                        <Button type="text" size="small" icon={<CopyOutlined />}
                          onClick={e => { e.stopPropagation(); setCopySourceSceneId(sceneId); setCopyTargetSceneIds([]); setCopyVisible(true); }}>
                          复制到其他场景
                        </Button>
                      }
                    >
                      {renderTaskList(sceneTasks)}
                    </Panel>
                  );
                })}
              </Collapse>
            ) : (
              /* 单场景 → 平铺 */
              <Collapse accordion>
                {tasks.map((task, idx) => renderTaskPanel(task, idx))}
              </Collapse>
            )}
          </>
        )}
      </Spin>

      {/* 添加单个 Task */}
      <Drawer
        title="添加 Task"
        open={addTaskVisible}
        onClose={() => setAddTaskVisible(false)}
        width={480}
        extra={<Button type="primary" onClick={handleAddTask}>添加</Button>}
      >
        <Form form={taskForm} layout="vertical" initialValues={{
          max_turns: 20, trial_count: 3, model: 'qwen-plus',
          facilitator_mode: 'multi', ending_mode: 'natural',
        }}>
          <Form.Item name="scene_id" label="场景" rules={[{ required: true, message: '请选择场景' }]}>
            <Select placeholder="选择场景" showSearch optionFilterProp="label"
              options={scenes.map(s => ({ value: s.id, label: `${s.name}${s.variant ? ` (${s.variant})` : ''}` }))}
            />
          </Form.Item>
          <Form.Item name="simulator_id" label="Simulator" rules={[{ required: true, message: '请选择 Simulator' }]}>
            <Select placeholder="选择 Simulator" showSearch optionFilterProp="label"
              options={simulators.map(s => ({ value: s.id, label: s.name }))}
            />
          </Form.Item>
          <Row gutter={16}>
            <Col span={12}>
              <Form.Item name="max_turns" label="最大轮数">
                <InputNumber min={1} max={100} style={{ width: '100%' }} />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item name="trial_count" label="Trial 次数">
                <InputNumber min={1} max={50} style={{ width: '100%' }} />
              </Form.Item>
            </Col>
          </Row>
          <Form.Item name="model" label="模型">
            <Select options={[
              { value: 'qwen-plus', label: 'qwen-plus' },
              { value: 'qwen-turbo', label: 'qwen-turbo' },
              { value: 'qwen-max', label: 'qwen-max' },
            ]} />
          </Form.Item>
          <Row gutter={16}>
            <Col span={12}>
              <Form.Item name="facilitator_mode" label="Facilitator 模式">
                <Select options={[
                  { value: 'multi', label: 'Multi-F（5节点）' },
                  { value: 'single', label: 'Single-F' },
                ]} />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item name="ending_mode" label="结束模式">
                <Select options={[
                  { value: 'natural', label: '自然结束（意图检测+轮数）' },
                  { value: 'turns', label: '固定轮数' },
                ]} />
              </Form.Item>
            </Col>
          </Row>
        </Form>
      </Drawer>

      {/* 批量创建 Task */}
      <Modal
        title="批量创建 Task"
        open={batchVisible}
        onCancel={() => setBatchVisible(false)}
        width={560}
        okText={`创建 ${(batchForm.getFieldValue('simulator_ids') || []).length || 'N'} 个 Task`}
        onOk={handleBatchCreate}
        confirmLoading={batchCreating}
      >
        <Form form={batchForm} layout="vertical" initialValues={{
          max_turns: 20, trial_count: 3, model: 'qwen-plus',
          facilitator_mode: 'multi', ending_mode: 'natural',
        }}
          onValuesChange={() => setBatchCreating(false)}
        >
          <Form.Item name="scene_id" label="场景（所有 Task 使用同一场景）" rules={[{ required: true, message: '请选择场景' }]}>
            <Select placeholder="选择场景" showSearch optionFilterProp="label"
              options={scenes.map(s => ({ value: s.id, label: `${s.name}${s.variant ? ` (${s.variant})` : ''}` }))}
            />
          </Form.Item>
          <Form.Item name="simulator_ids" label="Simulator（多选 → 每个生成一个 Task）"
            rules={[{ required: true, message: '请选择至少一个 Simulator' }]}>
            <Select mode="multiple" placeholder="选择一个或多个 Simulator" showSearch optionFilterProp="label"
              options={simulators.map(s => ({ value: s.id, label: s.name }))}
            />
          </Form.Item>
          <Row gutter={16}>
            <Col span={8}>
              <Form.Item name="max_turns" label="最大轮数">
                <InputNumber min={1} max={100} style={{ width: '100%' }} />
              </Form.Item>
            </Col>
            <Col span={8}>
              <Form.Item name="trial_count" label="Trial 次数">
                <InputNumber min={1} max={50} style={{ width: '100%' }} />
              </Form.Item>
            </Col>
            <Col span={8}>
              <Form.Item name="model" label="模型">
                <Select options={[
                  { value: 'qwen-plus', label: 'qwen-plus' },
                  { value: 'qwen-turbo', label: 'qwen-turbo' },
                  { value: 'qwen-max', label: 'qwen-max' },
                ]} />
              </Form.Item>
            </Col>
          </Row>
          <Row gutter={16}>
            <Col span={12}>
              <Form.Item name="facilitator_mode" label="Facilitator 模式">
                <Select options={[
                  { value: 'multi', label: 'Multi-F（5节点）' },
                  { value: 'single', label: 'Single-F' },
                ]} />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item name="ending_mode" label="结束模式">
                <Select options={[
                  { value: 'natural', label: '自然结束' },
                  { value: 'turns', label: '固定轮数' },
                ]} />
              </Form.Item>
            </Col>
          </Row>
        </Form>
      </Modal>

      {/* 复制 Task 到其他场景 */}
      <Modal
        title={`复制 Task 到其他场景`}
        open={copyVisible}
        onCancel={() => setCopyVisible(false)}
        okText={`复制到 ${copyTargetSceneIds.length} 个场景`}
        onOk={handleCopyTasks}
        confirmLoading={copyCreating}
      >
        <div style={{ marginBottom: 12 }}>
          <Text type="secondary">
            将「{scenes.find(s => s.id === copySourceSceneId)?.name}」下的
            {' '}{tasksByScene[copySourceSceneId]?.length || 0} 个 Task 复制到以下场景：
          </Text>
        </div>
        <Select
          mode="multiple"
          style={{ width: '100%' }}
          placeholder="选择目标场景"
          value={copyTargetSceneIds}
          onChange={setCopyTargetSceneIds}
          showSearch
          optionFilterProp="label"
          options={scenes
            .filter(s => s.id !== copySourceSceneId)
            .map(s => ({ value: s.id, label: `${s.name}${s.variant ? ` (${s.variant})` : ''}` }))
          }
        />
      </Modal>
    </Drawer>
  );
};

export default MAEvalEditor;
