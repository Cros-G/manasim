/**
 * Eval 编辑器组件
 * 
 * 功能：
 * - 编辑 Eval 基本信息
 * - 管理 Tasks
 * - 配置 Graders
 */

import React, { useState, useEffect } from 'react';
import { 
  Drawer, Button, Form, Input, Space, Card, Table, 
  Select, InputNumber, message, Popconfirm, Tag, Typography, Empty, Tooltip, Modal,
  Segmented, Collapse, Dropdown
} from 'antd';
import { 
  PlusOutlined, DeleteOutlined, SaveOutlined, ThunderboltOutlined, SettingOutlined,
  AppstoreAddOutlined, UnorderedListOutlined, AppstoreOutlined, SwapOutlined, DownOutlined, CopyOutlined
} from '@ant-design/icons';
import { manasimEvalApi, scenarioApi, simulatorApi, ManasimSimulator } from '../../services/manasimApi';
import type { 
  ManasimEvalDefinitionWithTasks, 
  ManasimEvalTask, 
  ManasimEvalGrader,
  CreateTaskRequest 
} from '../../types/manasimEval';
import type { ManasimScenario } from '../../types/manasim';

const { Text } = Typography;
const { TextArea } = Input;

// 可用模型列表（与 Multi-Agent 保持一致）
const MODEL_OPTIONS = [
  { label: 'GPT-5.1 (Roleplay) - 推荐', value: 'chatbot-roleplay-gpt-5-1' },
  { label: 'GPT-4o', value: 'gpt-4o' },
  { label: 'GPT-4o Mini', value: 'gpt-4o-mini' },
  { label: 'GPT-4 Turbo', value: 'gpt-4-turbo' },
  { label: 'Qwen Plus - 中文优化', value: 'qwen-plus' },
];

// 提示词语言选项
const PROMPT_LANGUAGE_OPTIONS = [
  { label: '中文', value: 'zh' },
  { label: 'English', value: 'en' },
];

// 🔥 节点类型到默认 Grader ID 的映射
const NODE_TYPE_TO_DEFAULT_GRADER: Record<string, string> = {
  // 中文版
  'prompt-intent-classifier-zh': 'node-grader-intent-classifier',
  'manasim-prompt-info-extractor': 'node-grader-info-extractor',
  'prompt-numeric-tmi-behavior': 'node-grader-tmi-behavior',
  'prompt-numeric-manager': 'node-grader-subordinate-response',
  // 英文版
  'prompt-intent-classifier-en': 'node-grader-intent-classifier',
  'manasim-prompt-info-extractor-en': 'node-grader-info-extractor',
  'prompt-numeric-tmi-behavior-en': 'node-grader-tmi-behavior',
  'prompt-numeric-manager-en': 'node-grader-subordinate-response',
};

// 🔥 根据 Task 配置动态生成节点选项
const getNodeTypeOptions = (promptLanguage: string, tmiMode?: string) => {
  const isNumeric = tmiMode === 'numeric';
  const isEnglish = promptLanguage === 'en';
  
  const options = [
    { label: 'Simulator', value: 'simulator' },
  ];
  
  if (isEnglish) {
    // 英文版提示词
    options.push({ label: 'Manager Intent Classifier', value: 'prompt-intent-classifier-en' });
    options.push({ label: 'Information Extractor', value: 'manasim-prompt-info-extractor-en' });
    if (isNumeric) {
      options.push({ label: 'Numeric TMI State Update and Behavior Driver', value: 'prompt-numeric-tmi-behavior-en' });
      options.push({ label: 'Numeric Mode Subordinate Response', value: 'prompt-numeric-manager-en' });
    } else {
      // 传统模式暂无英文版特定提示词，使用通用的
      options.push({ label: 'Manager V3', value: 'manasim-prompt-manager-v3' });
    }
  } else {
    // 中文版提示词
    options.push({ label: '经理意图分类器', value: 'prompt-intent-classifier-zh' });
    options.push({ label: '信息提取器', value: 'manasim-prompt-info-extractor' });
    if (isNumeric) {
      options.push({ label: '数值式TMI状态更新与行为驱动', value: 'prompt-numeric-tmi-behavior' });
      options.push({ label: '数值式模式下属回复', value: 'prompt-numeric-manager' });
    } else {
      options.push({ label: 'TMI状态更新与行为驱动', value: 'manasim-prompt-tmi-behavior-driver' });
      options.push({ label: 'Manager V3（直接回复）', value: 'manasim-prompt-manager-v3' });
    }
  }
  
  return options;
};

interface EvalEditorProps {
  eval_: ManasimEvalDefinitionWithTasks;
  visible: boolean;
  onClose: () => void;
  onSaved?: () => void;  // 保存成功后的回调，用于刷新列表
}

const EvalEditor: React.FC<EvalEditorProps> = ({ eval_, visible, onClose, onSaved }) => {
  const [form] = Form.useForm();
  const [tasks, setTasks] = useState<ManasimEvalTask[]>([]);
  const [scenarios, setScenarios] = useState<ManasimScenario[]>([]);
  const [simulators, setSimulators] = useState<ManasimSimulator[]>([]);
  const [graders, setGraders] = useState<ManasimEvalGrader[]>([]);
  const [evalGraders, setEvalGraders] = useState<ManasimEvalGrader[]>([]); // 🔥 Eval 级 Grader
  const [evaluationGraders, setEvaluationGraders] = useState<ManasimEvalGrader[]>([]); // 🆕 评估级 Grader
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);

  // 新增 Task 表单
  const [addTaskVisible, setAddTaskVisible] = useState(false);
  const [taskForm] = Form.useForm();

  // 🔥 批量创建 Task
  const [batchCreateVisible, setBatchCreateVisible] = useState(false);
  const [batchCreateLoading, setBatchCreateLoading] = useState(false);
  const [batchScenarioId, setBatchScenarioId] = useState<string | null>(null);
  const [batchSimulatorConfigs, setBatchSimulatorConfigs] = useState<Array<{
    simulatorId: string;
    graderIds: string[];
  }>>([]);

  // 🔥 节点级 Grader 配置（扩展 1）
  const [nodeGraderModalVisible, setNodeGraderModalVisible] = useState(false);
  const [currentTaskId, setCurrentTaskId] = useState<string | null>(null);
  const [currentNodeGraders, setCurrentNodeGraders] = useState<Array<{ grader_id: string; node_type: string }>>([]);
  const [currentTaskConfig, setCurrentTaskConfig] = useState<{ promptLanguage: string; tmiMode?: string }>({ promptLanguage: 'zh' });

  // 🆕 Task 视图模式：list（列表）| scenario（按场景分组）
  const [taskViewMode, setTaskViewMode] = useState<'list' | 'scenario'>('list');

  // 🆕 复制 Task 到其他场景
  const [copyTasksModalVisible, setCopyTasksModalVisible] = useState(false);
  const [copyTasksLoading, setCopyTasksLoading] = useState(false);
  const [sourceScenarioId, setSourceScenarioId] = useState<string | null>(null);
  const [targetScenarioIds, setTargetScenarioIds] = useState<string[]>([]);

  // 加载数据
  useEffect(() => {
    if (visible) {
      loadData();
    }
  }, [visible, eval_.id]);

  const loadData = async () => {
    setLoading(true);
    try {
      // 并行加载所有数据（包括 Eval 级 Grader 和评估级 Grader）
      const [evalRes, scenariosRes, simulatorsRes, gradersRes, evalGradersRes, evaluationGradersRes] = await Promise.all([
        manasimEvalApi.definitions.getById(eval_.id),
        scenarioApi.getAll(),
        simulatorApi.getActive(),
        manasimEvalApi.graders.getActive(),
        manasimEvalApi.definitions.getGraders(eval_.id),  // 🔥 加载 Eval 级 Grader
        manasimEvalApi.definitions.getEvaluationGraders(eval_.id)  // 🆕 加载评估级 Grader
      ]);

      if (evalRes.data.success) {
        setTasks(evalRes.data.data.tasks);
        form.setFieldsValue({
          name: evalRes.data.data.name,
          description: evalRes.data.data.description
        });
      }
      if (scenariosRes.data.success) {
        setScenarios(scenariosRes.data.data);
      }
      if (simulatorsRes.data.success) {
        setSimulators(simulatorsRes.data.data);
      }
      if (gradersRes.data.success) {
        setGraders(gradersRes.data.data);
      }
      if (evalGradersRes.data.success) {
        setEvalGraders(evalGradersRes.data.data);  // 🔥 设置 Eval 级 Grader
      }
      if (evaluationGradersRes.data.success) {
        setEvaluationGraders(evaluationGradersRes.data.data);  // 🆕 设置评估级 Grader
      }
    } catch (error) {
      message.error('加载数据失败');
      console.error(error);
    } finally {
      setLoading(false);
    }
  };

  // 保存 Eval 基本信息
  const handleSaveBasic = async () => {
    console.log('[EvalEditor] 开始保存...');
    try {
      const values = await form.validateFields();
      console.log('[EvalEditor] 表单验证通过:', values);
      setSaving(true);
      const response = await manasimEvalApi.definitions.update(eval_.id, values);
      console.log('[EvalEditor] API 响应:', response);
      if (response.data.success) {
        message.success('保存成功');
        // 🔥 保存成功后：关闭侧边栏 + 通知父组件刷新列表
        onClose();
        onSaved?.();
      } else {
        message.error('保存失败');
      }
    } catch (error: any) {
      console.error('[EvalEditor] 保存错误:', error);
      // 检查是否是表单验证错误
      if (error.errorFields) {
        message.error('请检查表单字段');
      } else {
        message.error('保存失败: ' + (error.response?.data?.error?.message || error.message || '未知错误'));
      }
    } finally {
      setSaving(false);
    }
  };

  // 添加 Task
  const handleAddTask = async (values: CreateTaskRequest) => {
    try {
      const response = await manasimEvalApi.tasks.create(eval_.id, values);
      if (response.data.success) {
        message.success('添加成功');
        setAddTaskVisible(false);
        taskForm.resetFields();
        loadData();
      }
    } catch (error) {
      message.error('添加失败');
      console.error(error);
    }
  };

  // 删除 Task
  const handleDeleteTask = async (taskId: string) => {
    try {
      await manasimEvalApi.tasks.delete(taskId);
      message.success('删除成功');
      loadData();
    } catch (error) {
      message.error('删除失败');
      console.error(error);
    }
  };

  // 更新 Task 的 Graders
  const handleUpdateTaskGraders = async (taskId: string, graderIds: string[]) => {
    try {
      await manasimEvalApi.tasks.setGraders(taskId, graderIds);
      message.success('更新成功');
      loadData();
    } catch (error) {
      message.error('更新失败');
      console.error(error);
    }
  };

  // 🔥 更新 Eval 级 Graders (Phase 2)
  const handleUpdateEvalGraders = async (graderIds: string[]) => {
    try {
      await manasimEvalApi.definitions.setGraders(eval_.id, graderIds);
      message.success('Eval 级 Grader 更新成功');
      loadData();
    } catch (error) {
      message.error('更新失败');
      console.error(error);
    }
  };

  // 🆕 更新评估级 Graders（用于 ManaSim 评估输出质量评分）
  const handleUpdateEvaluationGraders = async (graderIds: string[]) => {
    try {
      await manasimEvalApi.definitions.setEvaluationGraders(eval_.id, graderIds);
      message.success('评估级 Grader 更新成功');
      loadData();
    } catch (error) {
      message.error('更新失败');
      console.error(error);
    }
  };

  // ========== 批量创建 Task ==========
  const handleOpenBatchCreate = () => {
    setBatchScenarioId(null);
    setBatchSimulatorConfigs([]);
    setBatchCreateVisible(true);
  };

  const handleAddSimulatorConfig = (simulatorId: string) => {
    if (batchSimulatorConfigs.find(c => c.simulatorId === simulatorId)) {
      message.warning('该 Simulator 已添加');
      return;
    }
    setBatchSimulatorConfigs([...batchSimulatorConfigs, { simulatorId, graderIds: [] }]);
  };

  const handleRemoveSimulatorConfig = (simulatorId: string) => {
    setBatchSimulatorConfigs(batchSimulatorConfigs.filter(c => c.simulatorId !== simulatorId));
  };

  const handleUpdateSimulatorGraders = (simulatorId: string, graderIds: string[]) => {
    setBatchSimulatorConfigs(batchSimulatorConfigs.map(c => 
      c.simulatorId === simulatorId ? { ...c, graderIds } : c
    ));
  };

  const handleBatchCreate = async () => {
    if (!batchScenarioId) {
      message.error('请选择场景');
      return;
    }
    if (batchSimulatorConfigs.length === 0) {
      message.error('请至少添加一个 Simulator');
      return;
    }

    setBatchCreateLoading(true);
    let successCount = 0;
    let failCount = 0;

    for (const config of batchSimulatorConfigs) {
      try {
        const response = await manasimEvalApi.tasks.create(eval_.id, {
          scenario_id: batchScenarioId,
          simulator_id: config.simulatorId,
          max_turns: 10,
          trial_count: 1,
          model: 'qwen-plus',
          prompt_language: 'zh',
          ending_mode: 'turns',
          grader_ids: config.graderIds
        });
        if (response.data.success) {
          successCount++;
        } else {
          failCount++;
        }
      } catch {
        failCount++;
      }
    }

    setBatchCreateLoading(false);
    message.success(`批量创建完成：成功 ${successCount} 个，失败 ${failCount} 个`);
    setBatchCreateVisible(false);
    loadData();
  };

  // 更新 Task 配置（使用乐观更新）
  const handleUpdateTask = async (taskId: string, field: string, value: any) => {
    // 🔥 乐观更新：先在本地更新，UI 立即响应
    setTasks(prevTasks => 
      prevTasks.map(task => 
        task.id === taskId ? { ...task, [field]: value } : task
      )
    );
    
    try {
      await manasimEvalApi.tasks.update(taskId, { [field]: value });
      message.success('更新成功');
      // 成功后刷新以确保数据一致性
      loadData();
    } catch (error) {
      message.error('更新失败');
      console.error(error);
      // 失败时回滚：重新加载数据
      loadData();
    }
  };

  // 🔥 打开节点级 Grader 配置弹窗（扩展 1）
  const handleOpenNodeGraderModal = async (taskId: string) => {
    setCurrentTaskId(taskId);
    
    // 获取 Task 配置信息
    const task = tasks.find(t => t.id === taskId);
    const scenario = scenarios.find(s => s.id === task?.scenario_id);
    setCurrentTaskConfig({
      promptLanguage: task?.prompt_language || 'zh',
      tmiMode: (scenario as any)?.tmi_mode || (scenario as any)?.numeric_tmi_definition ? 'numeric' : 'traditional'
    });
    
    try {
      const response = await manasimEvalApi.tasks.getNodeGraders(taskId);
      if (response.data.success) {
        const nodeGraders = response.data.data.map((ng: any) => ({
          grader_id: ng.grader.id,
          node_type: ng.node_type
        }));
        setCurrentNodeGraders(nodeGraders);
      }
    } catch (error) {
      console.error('加载节点级 Grader 失败:', error);
      setCurrentNodeGraders([]);
    }
    setNodeGraderModalVisible(true);
  };

  // 🔥 保存节点级 Grader 配置（扩展 1）
  const handleSaveNodeGraders = async () => {
    if (!currentTaskId) return;
    
    // 🔥 过滤掉未完成的配置（grader_id 或 node_type 为空）
    const validNodeGraders = currentNodeGraders.filter(
      ng => ng.grader_id && ng.grader_id.trim() !== '' && ng.node_type && ng.node_type.trim() !== ''
    );
    
    // 检查是否有未完成的配置被过滤掉
    if (validNodeGraders.length < currentNodeGraders.length) {
      const filtered = currentNodeGraders.length - validNodeGraders.length;
      message.warning(`已过滤 ${filtered} 条未完成的配置（需要同时选择节点类型和 Grader）`);
    }
    
    try {
      await manasimEvalApi.tasks.setNodeGraders(currentTaskId, validNodeGraders);
      message.success('节点级 Grader 保存成功');
      setNodeGraderModalVisible(false);
      loadData();
    } catch (error) {
      message.error('保存失败');
      console.error(error);
    }
  };

  // 🔥 添加节点级 Grader 配置项（扩展 1）
  const handleAddNodeGrader = () => {
    setCurrentNodeGraders([...currentNodeGraders, { grader_id: '', node_type: 'simulator' }]);
  };

  // 🔥 更新节点级 Grader 配置项（扩展 1）
  const handleUpdateNodeGrader = (index: number, field: 'grader_id' | 'node_type', value: string) => {
    const newNodeGraders = [...currentNodeGraders];
    newNodeGraders[index] = { ...newNodeGraders[index], [field]: value };
    setCurrentNodeGraders(newNodeGraders);
  };

  // 🔥 删除节点级 Grader 配置项（扩展 1）
  const handleRemoveNodeGrader = (index: number) => {
    const newNodeGraders = currentNodeGraders.filter((_, i) => i !== index);
    setCurrentNodeGraders(newNodeGraders);
  };

  // 🆕 批量切换所有 Task 的结束方式
  const handleBatchChangeEndingMode = async (mode: 'turns' | 'natural') => {
    if (tasks.length === 0) {
      message.warning('没有 Task 可以切换');
      return;
    }

    const modeLabel = mode === 'turns' ? '轮次限制' : '自然结束';
    message.loading(`正在将所有 Task 切换为「${modeLabel}」...`, 0);

    let successCount = 0;
    let failCount = 0;

    for (const task of tasks) {
      try {
        await manasimEvalApi.tasks.update(task.id, { 
          ending_mode: mode,
          ...(mode === 'turns' ? { max_turns: 10 } : {})  // 轮次模式默认 10 轮
        });
        successCount++;
      } catch {
        failCount++;
      }
    }

    message.destroy();
    if (failCount === 0) {
      message.success(`成功将 ${successCount} 个 Task 切换为「${modeLabel}」`);
    } else {
      message.warning(`切换完成：成功 ${successCount} 个，失败 ${failCount} 个`);
    }
    loadData();
  };

  // 🆕 获取可用的目标场景（排除已被该 Eval 使用的场景）
  const getAvailableTargetScenarios = () => {
    const usedScenarioIds = new Set(tasks.map(t => t.scenario_id));
    return scenarios.filter(s => !usedScenarioIds.has(s.id));
  };

  // 🆕 打开复制 Task 弹窗
  const handleOpenCopyTasksModal = (scenarioId: string) => {
    setSourceScenarioId(scenarioId);
    setTargetScenarioIds([]);
    setCopyTasksModalVisible(true);
  };

  // 🆕 执行复制 Task 到其他场景
  const handleCopyTasksToScenarios = async () => {
    if (!sourceScenarioId || targetScenarioIds.length === 0) {
      message.warning('请选择至少一个目标场景');
      return;
    }

    // 获取源场景的所有 Task
    const sourceTasks = tasks.filter(t => t.scenario_id === sourceScenarioId);
    if (sourceTasks.length === 0) {
      message.warning('源场景没有可复制的 Task');
      return;
    }

    setCopyTasksLoading(true);
    message.loading(`正在复制 ${sourceTasks.length} 个 Task 到 ${targetScenarioIds.length} 个场景...`, 0);

    let successCount = 0;
    let failCount = 0;

    // 对每个目标场景，复制源场景的所有 Task
    for (const targetScenarioId of targetScenarioIds) {
      for (const sourceTask of sourceTasks) {
        try {
          // 复制 Task 配置（改变 scenario_id）
          const response = await manasimEvalApi.tasks.create(eval_.id, {
            scenario_id: targetScenarioId,
            simulator_id: sourceTask.simulator_id,
            max_turns: sourceTask.max_turns,
            trial_count: sourceTask.trial_count,
            model: sourceTask.model,
            prompt_language: sourceTask.prompt_language,
            ending_mode: sourceTask.ending_mode,
            grader_ids: sourceTask.graders?.map(g => g.id) || []
          });

          if (response.data.success) {
            // 🔥 如果源 Task 有节点级 Grader，也复制过去
            const newTaskId = response.data.data.id;
            if (sourceTask.id) {
              try {
                const nodeGradersRes = await manasimEvalApi.tasks.getNodeGraders(sourceTask.id);
                if (nodeGradersRes.data.success && nodeGradersRes.data.data.length > 0) {
                  const nodeGraderConfigs = nodeGradersRes.data.data.map((ng: any) => ({
                    grader_id: ng.grader.id,
                    node_type: ng.node_type
                  }));
                  await manasimEvalApi.tasks.setNodeGraders(newTaskId, nodeGraderConfigs);
                }
              } catch (e) {
                console.warn('复制节点级 Grader 失败:', e);
              }
            }
            successCount++;
          } else {
            failCount++;
          }
        } catch {
          failCount++;
        }
      }
    }

    setCopyTasksLoading(false);
    message.destroy();
    
    if (failCount === 0) {
      message.success(`成功复制 ${successCount} 个 Task`);
    } else {
      message.warning(`复制完成：成功 ${successCount} 个，失败 ${failCount} 个`);
    }
    
    setCopyTasksModalVisible(false);
    loadData();
  };

  // 🔥 应用默认节点级 Grader 配置
  const handleApplyDefaultNodeGraders = () => {
    const nodeOptions = getNodeTypeOptions(currentTaskConfig.promptLanguage, currentTaskConfig.tmiMode);
    const defaultConfigs: Array<{ grader_id: string; node_type: string }> = [];
    
    for (const option of nodeOptions) {
      const nodeType = option.value;
      const graderId = NODE_TYPE_TO_DEFAULT_GRADER[nodeType];
      
      // 只添加有对应 Grader 的节点（排除 simulator，它没有默认 Grader）
      if (graderId) {
        // 检查 Grader 是否存在
        const graderExists = graders.some(g => g.id === graderId);
        if (graderExists) {
          defaultConfigs.push({ grader_id: graderId, node_type: nodeType });
        }
      }
    }
    
    if (defaultConfigs.length === 0) {
      message.warning('没有找到适用的默认节点级 Grader');
      return;
    }
    
    setCurrentNodeGraders(defaultConfigs);
    message.success(`已添加 ${defaultConfigs.length} 个默认节点级 Grader`);
  };

  const taskColumns = [
    {
      title: '场景',
      key: 'scenario',
      width: 180,
      render: (_: any, record: ManasimEvalTask) => (
        <Text ellipsis style={{ maxWidth: 170 }}>{record.scenario_title || '未知场景'}</Text>
      )
    },
    {
      title: 'Simulator',
      key: 'simulator',
      width: 100,
      render: (_: any, record: ManasimEvalTask) => (
        <Tag color="blue">{record.simulator_name || '未知'}</Tag>
      )
    },
    {
      title: '模型',
      dataIndex: 'model',
      key: 'model',
      width: 140,
      render: (value: string, record: ManasimEvalTask) => (
        <Select
          value={value || 'qwen-plus'}
          onChange={(v) => handleUpdateTask(record.id, 'model', v)}
          options={MODEL_OPTIONS}
          size="small"
          style={{ width: '100%' }}
        />
      )
    },
    {
      title: '语言',
      dataIndex: 'prompt_language',
      key: 'prompt_language',
      width: 70,
      render: (value: string, record: ManasimEvalTask) => (
        <Select
          value={value || 'zh'}
          onChange={(v) => handleUpdateTask(record.id, 'prompt_language', v)}
          options={PROMPT_LANGUAGE_OPTIONS}
          size="small"
          style={{ width: '100%' }}
        />
      )
    },
    {
      title: '结束条件',
      key: 'ending_mode',
      width: 140,
      render: (_: any, record: ManasimEvalTask) => (
        <Space direction="vertical" size={2} style={{ width: '100%' }}>
          <Select
            value={record.ending_mode || 'turns'}
            onChange={(v) => handleUpdateTask(record.id, 'ending_mode', v)}
            size="small"
            style={{ width: '100%' }}
            options={[
              { label: '轮次限制', value: 'turns' },
              { label: '自然结束', value: 'natural' }
            ]}
          />
          {(record.ending_mode || 'turns') === 'turns' && (
            <InputNumber 
              min={1} 
              max={50} 
              value={record.max_turns}
              onChange={(v) => v && handleUpdateTask(record.id, 'max_turns', v)}
              size="small"
              style={{ width: '100%' }}
              addonAfter="轮"
            />
          )}
          {record.ending_mode === 'natural' && (
            <Text type="secondary" style={{ fontSize: '11px' }}>上限 50 轮</Text>
          )}
        </Space>
      )
    },
    {
      title: 'Trial 次数',
      dataIndex: 'trial_count',
      key: 'trial_count',
      width: 70,
      render: (value: number, record: ManasimEvalTask) => (
        <InputNumber 
          min={1} 
          max={20} 
          value={value}
          onChange={(v) => v && handleUpdateTask(record.id, 'trial_count', v)}
          size="small"
          style={{ width: '100%' }}
        />
      )
    },
    {
      title: (
        <Tooltip title="对话级 Grader：评估整个对话">
          <Space size={2}>
            Graders
            <Tag color="blue" style={{ margin: 0, fontSize: '10px', padding: '0 4px' }}>对话级</Tag>
          </Space>
        </Tooltip>
      ),
      key: 'graders',
      width: 180,
      render: (_: any, record: ManasimEvalTask) => (
        <Select
          mode="multiple"
          style={{ width: '100%' }}
          placeholder="选择"
          value={record.graders?.map(g => g.id) || []}
          onChange={(ids) => handleUpdateTaskGraders(record.id, ids)}
          options={graders.filter(g => g.grader_type === 'conversation' || !g.grader_type).map(g => ({ label: g.name, value: g.id }))}
          size="small"
          maxTagCount={1}
        />
      )
    },
    {
      title: (
        <Tooltip title="节点级 Grader：评估单个 LLM 调用">
          <Tag color="orange" style={{ margin: 0, fontSize: '10px' }}>节点级</Tag>
        </Tooltip>
      ),
      key: 'node_graders',
      width: 70,
      render: (_: any, record: ManasimEvalTask) => (
        <Button
          type="link"
          size="small"
          icon={<SettingOutlined />}
          onClick={() => handleOpenNodeGraderModal(record.id)}
          style={{ padding: 0 }}
        >
          配置
        </Button>
      )
    },
    {
      title: '操作',
      key: 'actions',
      width: 50,
      render: (_: any, record: ManasimEvalTask) => (
        <Popconfirm
          title="确定要删除这个 Task 吗？"
          onConfirm={() => handleDeleteTask(record.id)}
          okText="确定"
          cancelText="取消"
        >
          <Button danger icon={<DeleteOutlined />} size="small" type="text" />
        </Popconfirm>
      )
    }
  ];

  return (
    <Drawer
      title={`编辑 Eval: ${eval_.name}`}
      placement="right"
      width={1000}
      open={visible}
      onClose={onClose}
      extra={
        <Button 
          type="primary" 
          icon={<SaveOutlined />}
          onClick={handleSaveBasic}
          loading={saving}
        >
          保存
        </Button>
      }
    >
      {/* 基本信息 */}
      <Card title="基本信息" style={{ marginBottom: '16px' }}>
        <Form form={form} layout="vertical">
          <Form.Item
            name="name"
            label="Eval 名称"
            rules={[{ required: true, message: '请输入名称' }]}
          >
            <Input />
          </Form.Item>
          <Form.Item
            name="description"
            label="描述"
          >
            <TextArea rows={2} />
          </Form.Item>
        </Form>
      </Card>

      {/* 🔥 Eval 级 Grader 配置 (Phase 2) */}
      <Card 
        title={
          <Space>
            <span>Eval 级 Grader</span>
            <Tooltip title="Eval 级 Grader 会自动应用到此 Eval 下所有 Task">
              <Tag color="blue">全局</Tag>
            </Tooltip>
          </Space>
        }
        style={{ marginBottom: '16px' }}
        extra={
          <Text type="secondary" style={{ fontSize: 12 }}>
            已选 {evalGraders.length} 个
          </Text>
        }
      >
        <Select
          mode="multiple"
          placeholder="选择全局 Grader（对所有 Task 生效）"
          style={{ width: '100%' }}
          value={evalGraders.map(g => g.id)}
          onChange={handleUpdateEvalGraders}
          options={graders
            .filter(g => g.grader_type === 'conversation' || !g.grader_type)
            .map(g => ({ 
              label: g.name, 
              value: g.id,
              description: g.description 
            }))
          }
          optionRender={(option) => (
            <Space direction="vertical" size={0}>
              <Text>{option.data.label}</Text>
              {option.data.description && (
                <Text type="secondary" style={{ fontSize: 12 }}>{option.data.description}</Text>
              )}
            </Space>
          )}
        />
        {evalGraders.length > 0 && (
          <div style={{ marginTop: 8 }}>
            {evalGraders.map(g => (
              <Tag key={g.id} color="blue" style={{ marginBottom: 4 }}>{g.name}</Tag>
            ))}
          </div>
        )}
      </Card>

      {/* 🆕 评估级 Grader 配置（用于评估 ManaSim 评估输出质量） */}
      <Card 
        title={
          <Space>
            <span>评估级 Grader</span>
            <Tooltip title="评估级 Grader 用于评估 ManaSim「评估-能力分析」和「评估-可能结果」的输出质量。需要场景关联 3-5 个子能力才会执行。">
              <Tag color="purple">全局</Tag>
            </Tooltip>
          </Space>
        }
        style={{ marginBottom: '16px' }}
        extra={
          <Text type="secondary" style={{ fontSize: 12 }}>
            已选 {evaluationGraders.length} 个
          </Text>
        }
      >
        <Select
          mode="multiple"
          placeholder="选择评估级 Grader（对 ManaSim 评估输出进行质量评分）"
          style={{ width: '100%' }}
          value={evaluationGraders.map(g => g.id)}
          onChange={handleUpdateEvaluationGraders}
          options={graders
            .filter(g => g.grader_type === 'evaluation')
            .map(g => ({ 
              label: g.name, 
              value: g.id,
              description: g.description 
            }))
          }
          optionRender={(option) => (
            <Space direction="vertical" size={0}>
              <Text>{option.data.label}</Text>
              {option.data.description && (
                <Text type="secondary" style={{ fontSize: 12 }}>{option.data.description}</Text>
              )}
            </Space>
          )}
        />
        {evaluationGraders.length > 0 && (
          <div style={{ marginTop: 8 }}>
            {evaluationGraders.map(g => (
              <Tag key={g.id} color="purple" style={{ marginBottom: 4 }}>{g.name}</Tag>
            ))}
          </div>
        )}
        <Text type="secondary" style={{ fontSize: 12, display: 'block', marginTop: 8 }}>
          ⚠️ 注意：评估级 Grader 需要场景关联 3-5 个子能力才会执行。对话结束后会先执行「能力分析」和「可能结果」，再对输出进行评分。
        </Text>
      </Card>

      {/* Task 列表 */}
      <Card 
        title={
          <Space>
            <span>Tasks ({tasks.length})</span>
            <Segmented
              size="small"
              value={taskViewMode}
              onChange={(v) => setTaskViewMode(v as 'list' | 'scenario')}
              options={[
                { label: '列表', value: 'list', icon: <UnorderedListOutlined /> },
                { label: '按场景', value: 'scenario', icon: <AppstoreOutlined /> },
              ]}
            />
          </Space>
        }
        extra={
          <Space>
            {/* 🆕 快捷切换结束方式 */}
            <Dropdown
              menu={{
                items: [
                  {
                    key: 'turns',
                    label: '全部设为「轮次限制」(10轮)',
                    onClick: () => handleBatchChangeEndingMode('turns'),
                  },
                  {
                    key: 'natural',
                    label: '全部设为「自然结束」',
                    onClick: () => handleBatchChangeEndingMode('natural'),
                  },
                ],
              }}
              disabled={tasks.length === 0}
            >
              <Button icon={<SwapOutlined />}>
                切换结束方式 <DownOutlined />
              </Button>
            </Dropdown>
            <Button 
              icon={<AppstoreAddOutlined />}
              onClick={handleOpenBatchCreate}
            >
              批量创建
            </Button>
            <Button 
              type="primary" 
              icon={<PlusOutlined />}
              onClick={() => setAddTaskVisible(true)}
            >
              添加 Task
            </Button>
          </Space>
        }
      >
        {tasks.length === 0 ? (
          <Empty description="暂无 Task，点击上方按钮添加" />
        ) : taskViewMode === 'list' ? (
          <Table 
            dataSource={tasks}
            columns={taskColumns}
            rowKey="id"
            pagination={false}
            size="small"
            loading={loading}
            scroll={{ x: 900 }}
          />
        ) : (
          /* 按场景分组视图 */
          <Collapse defaultActiveKey={Array.from(new Set(tasks.map(t => t.scenario_id)))}>
            {Object.entries(
              tasks.reduce((groups, task) => {
                const key = task.scenario_id;
                if (!groups[key]) {
                  groups[key] = { title: task.scenario_title || '未知场景', tasks: [] };
                }
                groups[key].tasks.push(task);
                return groups;
              }, {} as Record<string, { title: string; tasks: ManasimEvalTask[] }>)
            ).map(([scenarioId, group]) => (
              <Collapse.Panel 
                key={scenarioId}
                header={
                  <Space>
                    <Text strong>{group.title}</Text>
                    <Tag color="blue">{group.tasks.length} 个 Task</Tag>
                  </Space>
                }
                extra={
                  <Tooltip title={getAvailableTargetScenarios().length === 0 ? '没有可用的目标场景' : `复制 ${group.tasks.length} 个 Task 到其他场景`}>
                    <Button
                      type="link"
                      size="small"
                      icon={<CopyOutlined />}
                      disabled={getAvailableTargetScenarios().length === 0}
                      onClick={(e) => {
                        e.stopPropagation(); // 防止触发 Panel 展开/收起
                        handleOpenCopyTasksModal(scenarioId);
                      }}
                    >
                      复制到其他场景
                    </Button>
                  </Tooltip>
                }
              >
                <Table 
                  dataSource={group.tasks}
                  columns={taskColumns.filter(col => col.key !== 'scenario')}
                  rowKey="id"
                  pagination={false}
                  size="small"
                  scroll={{ x: 720 }}
                />
              </Collapse.Panel>
            ))}
          </Collapse>
        )}
      </Card>

      {/* 添加 Task 弹窗 */}
      <Drawer
        title="添加 Task"
        placement="right"
        width={500}
        open={addTaskVisible}
        onClose={() => {
          setAddTaskVisible(false);
          taskForm.resetFields();
        }}
        extra={
          <Button type="primary" onClick={() => taskForm.submit()}>
            添加
          </Button>
        }
      >
        <Form
          form={taskForm}
          layout="vertical"
          onFinish={handleAddTask}
          initialValues={{ max_turns: 10, trial_count: 1, model: 'qwen-plus', prompt_language: 'zh', ending_mode: 'turns' }}
        >
          <Form.Item
            name="scenario_id"
            label="场景"
            rules={[{ required: true, message: '请选择场景' }]}
          >
            <Select
              placeholder="选择场景"
              showSearch
              optionFilterProp="children"
              options={scenarios.map(s => ({ 
                label: s.task_title, 
                value: s.id 
              }))}
            />
          </Form.Item>
          <Form.Item
            name="simulator_id"
            label="Simulator"
            rules={[{ required: true, message: '请选择 Simulator' }]}
          >
            <Select
              placeholder="选择 Simulator"
              options={simulators.map(s => ({ 
                label: s.name, 
                value: s.id 
              }))}
            />
          </Form.Item>
          <Form.Item
            name="ending_mode"
            label="结束条件"
            rules={[{ required: true, message: '请选择结束条件' }]}
            initialValue="turns"
            extra={
              <Text type="secondary" style={{ fontSize: '12px' }}>
                轮次限制：达到设定轮数后结束；自然结束：检测到领导发出结束信号后结束
              </Text>
            }
          >
            <Select
              options={[
                { label: '轮次限制', value: 'turns' },
                { label: '自然结束（最多 50 轮）', value: 'natural' }
              ]}
            />
          </Form.Item>
          <Form.Item
            noStyle
            shouldUpdate={(prevValues, curValues) => prevValues.ending_mode !== curValues.ending_mode}
          >
            {({ getFieldValue }) => 
              getFieldValue('ending_mode') !== 'natural' && (
          <Form.Item
            name="max_turns"
            label="最大对话轮数"
            rules={[{ required: true, message: '请输入最大轮数' }]}
          >
            <InputNumber min={1} max={50} style={{ width: '100%' }} />
                </Form.Item>
              )
            }
          </Form.Item>
          <Form.Item
            name="trial_count"
            label="Trial 次数"
            rules={[{ required: true, message: '请输入 Trial 次数' }]}
            extra="每个 Task 执行多少次 Trial（用于测试稳定性）"
          >
            <InputNumber min={1} max={20} style={{ width: '100%' }} />
          </Form.Item>
          <Form.Item
            name="model"
            label="模型"
            rules={[{ required: true, message: '请选择模型' }]}
          >
            <Select options={MODEL_OPTIONS} />
          </Form.Item>
          <Form.Item
            name="prompt_language"
            label="提示词语言"
            rules={[{ required: true, message: '请选择提示词语言' }]}
            extra="选择中文或英文版本的系统提示词"
          >
            <Select options={PROMPT_LANGUAGE_OPTIONS} />
          </Form.Item>
          <Form.Item
            name="grader_ids"
            label="Graders（对话级）"
            extra="选择用于评估整个对话的 Graders"
          >
            <Select
              mode="multiple"
              placeholder="选择对话级 Graders"
              options={graders
                .filter(g => g.grader_type === 'conversation' || !g.grader_type)
                .map(g => ({ 
                label: g.name, 
                value: g.id 
                }))
              }
            />
          </Form.Item>
        </Form>
      </Drawer>

      {/* 🔥 节点级 Grader 配置弹窗（扩展 1） */}
      <Modal
        title={
          <Space>
            <SettingOutlined />
            <span>配置节点级 Grader</span>
            <Tooltip title="节点级 Grader 用于评估单个 LLM 调用的质量">
              <Tag color="orange">高级</Tag>
            </Tooltip>
          </Space>
        }
        open={nodeGraderModalVisible}
        onCancel={() => setNodeGraderModalVisible(false)}
        onOk={handleSaveNodeGraders}
        width={700}
        okText="保存"
        cancelText="取消"
      >
        <div style={{ marginBottom: 16 }}>
          <Space style={{ marginBottom: 8 }}>
            <Tag color="blue">语言: {currentTaskConfig.promptLanguage === 'en' ? 'English' : '中文'}</Tag>
            <Tag color="purple">模式: {currentTaskConfig.tmiMode === 'numeric' ? '数值式' : '传统'}</Tag>
          </Space>
          <div>
            <Text type="secondary">
              节点级 Grader 评估每轮对话中各个 LLM 节点的输出质量。
              下方只显示该 Task 实际会调用的提示词节点。
            </Text>
          </div>
        </div>

        {currentNodeGraders.length === 0 ? (
          <Empty 
            description="暂无节点级 Grader 配置" 
            style={{ padding: '20px 0' }}
          />
        ) : (
          <div style={{ marginBottom: 16 }}>
            {currentNodeGraders.map((ng, index) => (
              <div 
                key={index} 
                style={{ 
                  display: 'flex', 
                  gap: 8, 
                  marginBottom: 8,
                  alignItems: 'center'
                }}
              >
                <Select
                  placeholder="选择节点类型"
                  value={ng.node_type}
                  onChange={(v) => handleUpdateNodeGrader(index, 'node_type', v)}
                  options={getNodeTypeOptions(currentTaskConfig.promptLanguage, currentTaskConfig.tmiMode)}
                  style={{ width: 280 }}
                />
                <Select
                  placeholder="选择节点级 Grader"
                  value={ng.grader_id || undefined}
                  onChange={(v) => handleUpdateNodeGrader(index, 'grader_id', v)}
                  options={graders
                    .filter(g => g.grader_type === 'llm_node')
                    .map(g => ({ 
                      label: g.name, 
                      value: g.id 
                    }))
                  }
                  style={{ flex: 1 }}
                />
                <Button 
                  danger 
                  icon={<DeleteOutlined />} 
                  onClick={() => handleRemoveNodeGrader(index)}
                />
              </div>
            ))}
          </div>
        )}

        <Space style={{ width: '100%', justifyContent: 'space-between' }}>
          <Button 
            type="primary" 
            ghost
            onClick={handleApplyDefaultNodeGraders} 
            icon={<ThunderboltOutlined />}
          >
            应用默认配置
          </Button>
          <Button 
            type="dashed" 
            onClick={handleAddNodeGrader} 
            icon={<PlusOutlined />}
          >
            手动添加
          </Button>
        </Space>
      </Modal>

      {/* 🔥 批量创建 Task 弹窗 */}
      <Modal
        title={<Space><AppstoreAddOutlined /> 批量创建 Task</Space>}
        open={batchCreateVisible}
        onCancel={() => setBatchCreateVisible(false)}
        width={700}
        footer={[
          <Button key="cancel" onClick={() => setBatchCreateVisible(false)}>
            取消
          </Button>,
          <Button 
            key="create" 
            type="primary" 
            loading={batchCreateLoading}
            onClick={handleBatchCreate}
            disabled={!batchScenarioId || batchSimulatorConfigs.length === 0}
          >
            创建 {batchSimulatorConfigs.length} 个 Task
          </Button>
        ]}
      >
        {/* 1. 选择场景 */}
        <div style={{ marginBottom: 24 }}>
          <Text strong>1. 选择场景</Text>
          <Select
            placeholder="选择场景"
            value={batchScenarioId}
            onChange={setBatchScenarioId}
            showSearch
            optionFilterProp="children"
            style={{ width: '100%', marginTop: 8 }}
            options={scenarios.map(s => ({ 
              label: s.task_title, 
              value: s.id 
            }))}
          />
        </div>

        {/* 2. 选择 Simulator 并配置 Grader */}
        <div style={{ marginBottom: 16 }}>
          <Text strong>2. 添加 Simulator 并配置 Grader</Text>
          <Select
            placeholder="点击添加 Simulator"
            style={{ width: '100%', marginTop: 8 }}
            value={undefined}
            onChange={(v) => v && handleAddSimulatorConfig(v)}
            options={simulators
              .filter(s => !batchSimulatorConfigs.find(c => c.simulatorId === s.id))
              .map(s => ({ 
                label: s.name, 
                value: s.id,
                disabled: batchSimulatorConfigs.some(c => c.simulatorId === s.id)
              }))
            }
          />
        </div>

        {/* 已选择的 Simulator 列表 */}
        {batchSimulatorConfigs.length > 0 && (
          <div style={{ 
            border: '1px solid #f0f0f0', 
            borderRadius: 8, 
            padding: 16,
            maxHeight: 300,
            overflow: 'auto'
          }}>
            {batchSimulatorConfigs.map((config, index) => {
              const simulator = simulators.find(s => s.id === config.simulatorId);
              return (
                <Card
                  key={config.simulatorId}
                  size="small"
                  style={{ marginBottom: index < batchSimulatorConfigs.length - 1 ? 12 : 0 }}
                  title={
                    <Space>
                      <Tag color="purple">{simulator?.name || '未知'}</Tag>
                      <Text type="secondary" style={{ fontSize: 12 }}>
                        {simulator?.description}
                      </Text>
                    </Space>
                  }
                  extra={
                    <Button 
                      danger 
                      size="small"
                      icon={<DeleteOutlined />}
                      onClick={() => handleRemoveSimulatorConfig(config.simulatorId)}
                    />
                  }
                >
                  <Select
                    mode="multiple"
                    placeholder="选择 Grader（可多选）"
                    value={config.graderIds}
                    onChange={(ids) => handleUpdateSimulatorGraders(config.simulatorId, ids)}
                    style={{ width: '100%' }}
                    options={graders
                      .filter(g => g.grader_type === 'conversation' || !g.grader_type)
                      .map(g => ({ 
                        label: g.name, 
                        value: g.id 
                      }))
                    }
                  />
                </Card>
              );
            })}
          </div>
        )}

        {batchSimulatorConfigs.length === 0 && (
          <Empty 
            description="请在上方选择 Simulator" 
            style={{ padding: 40 }}
          />
        )}
      </Modal>

      {/* 🆕 复制 Task 到其他场景弹窗 */}
      <Modal
        title={
          <Space>
            <CopyOutlined />
            <span>复制 Task 到其他场景</span>
          </Space>
        }
        open={copyTasksModalVisible}
        onCancel={() => setCopyTasksModalVisible(false)}
        width={600}
        footer={[
          <Button key="cancel" onClick={() => setCopyTasksModalVisible(false)}>
            取消
          </Button>,
          <Button 
            key="copy" 
            type="primary" 
            loading={copyTasksLoading}
            onClick={handleCopyTasksToScenarios}
            disabled={targetScenarioIds.length === 0}
          >
            复制到 {targetScenarioIds.length} 个场景
          </Button>
        ]}
      >
        {/* 源场景信息 */}
        {sourceScenarioId && (
          <div style={{ marginBottom: 16 }}>
            <Text type="secondary">源场景：</Text>
            <Tag color="blue" style={{ marginLeft: 8 }}>
              {tasks.find(t => t.scenario_id === sourceScenarioId)?.scenario_title || '未知场景'}
            </Tag>
            <Tag color="purple">
              {tasks.filter(t => t.scenario_id === sourceScenarioId).length} 个 Task
            </Tag>
          </div>
        )}

        {/* 将要复制的 Task 配置预览 */}
        {sourceScenarioId && (
          <div style={{ marginBottom: 16, padding: 12, background: '#fafafa', borderRadius: 8 }}>
            <Text strong style={{ marginBottom: 8, display: 'block' }}>将复制以下配置：</Text>
            {tasks.filter(t => t.scenario_id === sourceScenarioId).map((task, index) => (
              <div key={task.id} style={{ marginBottom: 4 }}>
                <Tag color="cyan">{index + 1}</Tag>
                <Text type="secondary">Simulator: </Text>
                <Text>{task.simulator_name}</Text>
                <Text type="secondary"> | 模型: </Text>
                <Text>{task.model}</Text>
                <Text type="secondary"> | </Text>
                <Text>{task.ending_mode === 'natural' ? '自然结束' : `${task.max_turns}轮`}</Text>
              </div>
            ))}
          </div>
        )}

        {/* 选择目标场景 */}
        <div>
          <Text strong>选择目标场景（可多选）：</Text>
          <Select
            mode="multiple"
            placeholder="选择要复制到的场景"
            value={targetScenarioIds}
            onChange={setTargetScenarioIds}
            style={{ width: '100%', marginTop: 8 }}
            showSearch
            optionFilterProp="children"
            options={getAvailableTargetScenarios().map(s => ({
              label: s.task_title,
              value: s.id
            }))}
            maxTagCount={5}
          />
          {getAvailableTargetScenarios().length === 0 && (
            <Text type="warning" style={{ display: 'block', marginTop: 8 }}>
              ⚠️ 所有场景都已在此 Eval 中使用，没有可选的目标场景
            </Text>
          )}
        </div>

        {/* 复制预估 */}
        {targetScenarioIds.length > 0 && sourceScenarioId && (
          <div style={{ marginTop: 16, padding: 12, background: '#e6f7ff', borderRadius: 8 }}>
            <Text>
              📋 将创建 <Text strong>{tasks.filter(t => t.scenario_id === sourceScenarioId).length * targetScenarioIds.length}</Text> 个新 Task
              （{tasks.filter(t => t.scenario_id === sourceScenarioId).length} 个 Task × {targetScenarioIds.length} 个场景）
            </Text>
          </div>
        )}
      </Modal>
    </Drawer>
  );
};

export default EvalEditor;

