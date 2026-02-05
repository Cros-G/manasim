/**
 * ManaSim 管理页面
 * 
 * 功能：
 * - 场景管理（创建、编辑、删除）
 * - 陪练角色管理
 * - 提示词管理
 */

import React, { useState, useEffect, useRef } from 'react';
import { 
  Tabs, Card, Button, Table, Modal, Form, Input, InputNumber, 
  message, Popconfirm, Space, Tag, Typography, Switch, Collapse, Spin, Row, Col, Select, Tooltip, Alert, Upload
} from 'antd';
import { 
  PlusOutlined, EditOutlined, DeleteOutlined, 
  UserOutlined, FileTextOutlined, SettingOutlined,
  RobotOutlined, ThunderboltOutlined, EyeOutlined, MinusCircleOutlined,
  CodeOutlined, CopyOutlined, CheckCircleOutlined, HolderOutlined, BarChartOutlined,
  DownloadOutlined, UploadOutlined, UpOutlined, DownOutlined
} from '@ant-design/icons';
import {
  DndContext,
  closestCenter,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  DragEndEvent
} from '@dnd-kit/core';
import {
  arrayMove,
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { manasimApi, capabilityApi, scenarioApi, promptApi, scenarioEvalApi } from '../services/manasimApi';
import ReactMarkdown from 'react-markdown';
import type { 
  ManasimScenario, 
  ManasimPartner, 
  ManasimCapabilityWithSubs, 
  ManasimSubCapability,
  NumericTMIDefinition,
  TMIMode,
  ManasimScenarioEval
} from '../types/manasim';

const { TextArea } = Input;
const { Title, Text } = Typography;
const { TabPane } = Tabs;

// ============================================================================
// 场景管理 Tab
// ============================================================================
const ScenarioManagement: React.FC = () => {
  const [scenarios, setScenarios] = useState<ManasimScenario[]>([]);
  const [loading, setLoading] = useState(false);
  const [modalVisible, setModalVisible] = useState(false);
  const [editingScenario, setEditingScenario] = useState<ManasimScenario | null>(null);
  const [partnerModalVisible, setPartnerModalVisible] = useState(false);
  const [editingPartner, setEditingPartner] = useState<ManasimPartner | null>(null);
  const [currentScenarioId, setCurrentScenarioId] = useState<string | null>(null);
  const [form] = Form.useForm();
  const [partnerForm] = Form.useForm();
  
  // 智能创建相关状态
  const [aiModalVisible, setAiModalVisible] = useState(false);
  const [aiInput, setAiInput] = useState('');
  const [aiGenerating, setAiGenerating] = useState(false);
  const [generatedPartner, setGeneratedPartner] = useState<Partial<ManasimPartner> | null>(null);
  // 🆕 智能创建生成的 TMI 数值式和子能力关联
  const [generatedNumericTmi, setGeneratedNumericTmi] = useState<NumericTMIDefinition | null>(null);
  const [generatedSubCapabilities, setGeneratedSubCapabilities] = useState<{ id: string; name: string; weight: number }[]>([]);
  // 🆕 子能力列表（用于选择器）
  const [allSubCapabilities, setAllSubCapabilities] = useState<ManasimSubCapability[]>([]);
  
  // 🔥 批量智能创建状态
  interface BatchTask {
    id: string;
    input: string;
    status: 'pending' | 'processing' | 'success' | 'failed';
    error?: string;
    scenarioTitle?: string;
  }
  const [batchModalVisible, setBatchModalVisible] = useState(false);
  const [batchTasks, setBatchTasks] = useState<BatchTask[]>([]);
  const [batchProcessing, setBatchProcessing] = useState(false);
  const [batchNewInput, setBatchNewInput] = useState('');

  // 场景详情弹窗状态
  const [detailModalVisible, setDetailModalVisible] = useState(false);
  const [detailScenario, setDetailScenario] = useState<ManasimScenario | null>(null);
  const [detailPartner, setDetailPartner] = useState<ManasimPartner | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [tmipGenerating, setTmipGenerating] = useState(false);
  const [numericTmiGenerating, setNumericTmiGenerating] = useState(false);
  const [tmipSaving, setTmipSaving] = useState(false);
  const [editingTmip, setEditingTmip] = useState<any>(null);
  
  // 数值式 TMI 相关状态
  const [tmiMode, setTmiMode] = useState<'semantic' | 'numeric'>('semantic');
  const [editingNumericTmi, setEditingNumericTmi] = useState<NumericTMIDefinition | null>(null);
  
  // 场景栏编辑状态
  const [scenarioEditMode, setScenarioEditMode] = useState(false);
  const [scenarioEditData, setScenarioEditData] = useState<Partial<ManasimScenario> | null>(null);
  const [scenarioSaving, setScenarioSaving] = useState(false);
  
  // 角色栏编辑状态
  const [partnerEditMode, setPartnerEditMode] = useState(false);
  const [partnerEditData, setPartnerEditData] = useState<Partial<ManasimPartner> | null>(null);
  const [partnerSaving, setPartnerSaving] = useState(false);
  
  // TMIP 编辑模式状态
  const [tmipEditMode, setTmipEditMode] = useState(false);
  
  // 手动创建模式（用三栏布局创建新场景）
  const [isCreateMode, setIsCreateMode] = useState(false);
  const [createSaving, setCreateSaving] = useState(false);
  
  // 能力列表（用于场景关联）@deprecated
  const [capabilitiesForSelector, setCapabilitiesForSelector] = useState<{ id: string; name: string }[]>([]);

  // 🆕 子能力列表（新架构：场景直接关联子能力）
  const [subCapabilitiesForSelector, setSubCapabilitiesForSelector] = useState<{ id: string; name: string; definition: string }[]>([]);
  // 🆕 场景关联的子能力（含权重）
  const [scenarioSubCapLinks, setScenarioSubCapLinks] = useState<{ sub_capability_id: string; weight: number }[]>([]);
  const [subCapSaving, setSubCapSaving] = useState(false);

  // Eval 配置相关状态
  const [scenarioEvals, setScenarioEvals] = useState<ManasimScenarioEval[]>([]);
  const [evalsLoading, setEvalsLoading] = useState(false);
  const [evalEditMode, setEvalEditMode] = useState(false);
  const [editingEval, setEditingEval] = useState<ManasimScenarioEval | null>(null);
  const [evalSaving, setEvalSaving] = useState(false);

  // 加载能力列表（用于选择器）@deprecated
  const loadCapabilitiesForSelector = async () => {
    try {
      const response = await capabilityApi.getForSelector();
      setCapabilitiesForSelector(response.data?.data || []);
    } catch (error) {
      console.error('加载能力列表失败:', error);
    }
  };

  // 🆕 加载子能力列表（用于选择器）
  const loadSubCapabilitiesForSelector = async () => {
    try {
      const response = await capabilityApi.getSubCapabilitiesForSelector();
      setSubCapabilitiesForSelector(response.data?.data || []);
    } catch (error) {
      console.error('加载子能力列表失败:', error);
    }
  };

  // 🆕 加载场景关联的子能力
  const loadScenarioSubCapabilities = async (scenarioId: string) => {
    try {
      const response = await capabilityApi.getScenarioSubCapabilities(scenarioId);
      const links = (response.data?.data || []).map(sub => ({
        sub_capability_id: sub.id,
        weight: sub.link_weight
      }));
      setScenarioSubCapLinks(links);
    } catch (error) {
      console.error('加载场景关联子能力失败:', error);
      setScenarioSubCapLinks([]);
    }
  };

  // 🆕 保存场景关联的子能力
  const handleSaveScenarioSubCapabilities = async () => {
    if (!detailScenario) return;
    
    // 检查权重和
    const totalWeight = scenarioSubCapLinks.reduce((sum, l) => sum + l.weight, 0);
    if (totalWeight !== 100) {
      message.error(`权重和必须为 100，当前为 ${totalWeight}`);
      return;
    }
    
    try {
      setSubCapSaving(true);
      const response = await capabilityApi.updateScenarioSubCapabilities(detailScenario.id, scenarioSubCapLinks);
      if (response.data?.success) {
        message.success('子能力关联已保存');
        if (response.data.warnings?.length) {
          response.data.warnings.forEach(w => message.warning(w));
        }
      }
    } catch (error: any) {
      message.error(error.response?.data?.error || '保存失败');
    } finally {
      setSubCapSaving(false);
    }
  };

  // 加载场景的 Eval 配置
  const loadScenarioEvals = async (scenarioId: string) => {
    try {
      setEvalsLoading(true);
      const response = await scenarioEvalApi.getByScenario(scenarioId);
      setScenarioEvals(response.data?.data || []);
    } catch (error) {
      console.error('加载 Eval 配置失败:', error);
    } finally {
      setEvalsLoading(false);
    }
  };

  // 添加预置 Eval 模板
  const handleAddPresetEvals = async () => {
    if (!detailScenario) return;
    try {
      setEvalsLoading(true);
      const response = await scenarioEvalApi.addPresets(detailScenario.id);
      const addedCount = response.data?.data?.added_count || 0;
      if (addedCount > 0) {
        message.success(`已添加 ${addedCount} 个预置 Eval 模板`);
        loadScenarioEvals(detailScenario.id);
      } else {
        message.info('预置模板已全部存在');
      }
    } catch (error) {
      message.error('添加预置模板失败');
    } finally {
      setEvalsLoading(false);
    }
  };

  // 创建/更新 Eval
  const handleSaveEval = async () => {
    if (!detailScenario || !editingEval) return;
    try {
      setEvalSaving(true);
      if (editingEval.id) {
        // 更新
        await scenarioEvalApi.update(editingEval.id, {
          name: editingEval.name,
          description: editingEval.description,
          prompt_template: editingEval.prompt_template,
          is_active: editingEval.is_active
        });
        message.success('Eval 已更新');
      } else {
        // 创建
        await scenarioEvalApi.create(detailScenario.id, {
          name: editingEval.name,
          description: editingEval.description || undefined,
          prompt_template: editingEval.prompt_template
        });
        message.success('Eval 已创建');
      }
      setEditingEval(null);
      setEvalEditMode(false);
      loadScenarioEvals(detailScenario.id);
    } catch (error) {
      message.error('保存 Eval 失败');
    } finally {
      setEvalSaving(false);
    }
  };

  // 删除 Eval
  const handleDeleteEval = async (evalId: string) => {
    try {
      await scenarioEvalApi.delete(evalId);
      message.success('Eval 已删除');
      if (detailScenario) {
        loadScenarioEvals(detailScenario.id);
      }
    } catch (error) {
      message.error('删除 Eval 失败');
    }
  };

  // 切换 Eval 状态
  const handleToggleEvalActive = async (eval_: ManasimScenarioEval) => {
    try {
      await scenarioEvalApi.update(eval_.id, { is_active: !eval_.is_active });
      if (detailScenario) {
        loadScenarioEvals(detailScenario.id);
      }
    } catch (error) {
      message.error('更新 Eval 状态失败');
    }
  };

  const loadScenarios = async () => {
    try {
      setLoading(true);
      console.log('[ManaSim] 开始加载场景列表...');
      const response = await manasimApi.scenarios.getAll();
      console.log('[ManaSim] API 响应:', response);
      console.log('[ManaSim] response.data:', response.data);
      console.log('[ManaSim] response.data?.data:', response.data?.data);
      const scenariosData = response.data?.data || [];
      console.log('[ManaSim] 设置场景列表，数量:', scenariosData.length);
      setScenarios(scenariosData);
    } catch (error) {
      console.error('[ManaSim] 加载场景失败:', error);
      message.error('加载场景列表失败');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadScenarios();
    loadCapabilitiesForSelector();
    loadSubCapabilitiesForSelector();  // 🆕 加载子能力列表（用于智能创建）
  }, []);

  // 导出所有场景
  const handleExportScenarios = async () => {
    try {
      const res = await scenarioApi.export();
      if (res.data.success) {
        const blob = new Blob([JSON.stringify(res.data.data, null, 2)], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `manasim_scenarios_${new Date().toISOString().split('T')[0]}.json`;
        a.click();
        URL.revokeObjectURL(url);
        message.success(`已导出 ${res.data.data.length} 个场景`);
      }
    } catch (error) {
      message.error('导出失败');
    }
  };

  // 导入场景
  const handleImportScenarios = (file: File) => {
    console.log('[ManaSim 导入] 开始处理文件:', file.name, file.size, 'bytes');
    
    const reader = new FileReader();
    
    reader.onerror = (error) => {
      console.error('[ManaSim 导入] FileReader 错误:', error);
      message.error('文件读取失败');
    };
    
    reader.onload = async (e) => {
      console.log('[ManaSim 导入] FileReader onload 触发');
      try {
        const rawContent = e.target?.result as string;
        console.log('[ManaSim 导入] 文件内容长度:', rawContent?.length);
        
        const data = JSON.parse(rawContent);
        console.log('[ManaSim 导入] 解析后类型:', typeof data, Array.isArray(data) ? `数组长度: ${data.length}` : '非数组');
        
        if (!Array.isArray(data)) {
          message.error('无效的导入文件格式：需要是数组');
          console.error('[ManaSim 导入] 格式错误，期望数组，实际:', data);
          return;
        }
        
        if (data.length === 0) {
          message.warning('导入文件为空');
          return;
        }
        
        console.log('[ManaSim 导入] 准备导入', data.length, '个场景');
        const res = await scenarioApi.import(data);
        console.log('[ManaSim 导入] API 响应:', res.data);
        
        if (res.data.success) {
          message.success(`导入完成：新增 ${res.data.imported} 个，更新 ${res.data.updated} 个`);
          loadScenarios();
        } else {
          message.error(`导入失败：${(res.data as any).error || '未知错误'}`);
        }
      } catch (error: any) {
        console.error('[ManaSim 导入] 错误:', error);
        message.error(`导入失败：${error.message || '请检查文件格式'}`);
      }
    };
    reader.readAsText(file);
    return false; // 阻止默认上传行为
  };

  // 手动创建 - 打开空白三栏布局
  const handleCreateScenario = () => {
    // 初始化空白场景数据
    const emptyScenario: Partial<ManasimScenario> = {
      task_title: '',
      background: '',
      background_thirdperson: '',
      learner_goal: '',
      key_strategies: '',
      ai_partner_intro: '',
      is_active: true
    };
    // 初始化空白角色数据
    const emptyPartner: Partial<ManasimPartner> = {
      name: '',
      age: 30,
      position: '',
      career_length: '',
      tenure: '',
      bio: '',
      hidden_info: '',
      verbal_language_styles: '',
      non_verbal_language_styles: '',
      first_line: ''
    };
    
    // 🔥 先关闭弹窗，清除所有状态
    setDetailModalVisible(false);
    
    // 重置所有状态
    setDetailScenario(null);
    setDetailPartner(null);
    setEditingTmip(null);
    setScenarioEditMode(false);
    setScenarioEditData(null);
    setPartnerEditMode(false);
    setPartnerEditData(null);
    setTmipEditMode(false);
    
    // 使用 setTimeout 确保状态更新后再打开弹窗
    setTimeout(() => {
      // 设置为创建模式
      setIsCreateMode(true);
      
      // 直接进入编辑模式
      setScenarioEditMode(true);
      setScenarioEditData(emptyScenario);
      setPartnerEditMode(true);
      setPartnerEditData(emptyPartner);
      
      // 打开三栏弹窗
      setDetailModalVisible(true);
    }, 0);
  };

  const handleDeleteScenario = async (id: string) => {
    try {
      await manasimApi.scenarios.delete(id);
      message.success('场景删除成功');
      loadScenarios();
    } catch (error: any) {
      message.error(error.response?.data?.message || '删除失败');
    }
  };

  // 智能生成场景
  const handleAiGenerate = async () => {
    if (!aiInput.trim() || aiInput.trim().length < 10) {
      message.warning('请输入至少10个字符的场景描述');
      return;
    }

    try {
      setAiGenerating(true);
      const response = await manasimApi.scenarios.generate(aiInput);
      const { scenario, partner, numeric_tmi_definition, sub_capabilities } = response.data?.data || {};

      if (scenario) {
        // 关闭 AI 弹窗
        setAiModalVisible(false);
        setAiInput('');

        // 保存生成的 partner 数据
        setGeneratedPartner(partner || null);

        // 🆕 保存生成的 TMI 数值式和子能力关联
        setGeneratedNumericTmi(numeric_tmi_definition || null);
        setGeneratedSubCapabilities(sub_capabilities || []);

        // 填充场景表单并打开
        setEditingScenario(null);
        form.setFieldsValue({
          ...scenario,
          // 🆕 如果有 TMI 数值式，设置 tmi_mode
          tmi_mode: numeric_tmi_definition ? 'numeric' : 'semantic'
        });
        setModalVisible(true);

        // 🆕 根据生成结果给出不同的提示
        const hasAdvanced = numeric_tmi_definition || (sub_capabilities && sub_capabilities.length > 0);
        if (hasAdvanced) {
          message.success('场景生成成功（含 TMI 配置和子能力），请检查并保存');
        } else {
          message.success('场景生成成功，请检查并保存');
        }
      }
    } catch (error: any) {
      message.error(error.response?.data?.message || 'AI 生成失败，请重试');
    } finally {
      setAiGenerating(false);
    }
  };

  // 🔥 批量智能创建：添加任务
  const handleBatchAddTask = () => {
    if (!batchNewInput.trim() || batchNewInput.trim().length < 10) {
      message.warning('请输入至少10个字符的场景描述');
      return;
    }
    const newTask: BatchTask = {
      id: `task-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
      input: batchNewInput.trim(),
      status: 'pending'
    };
    setBatchTasks(prev => [...prev, newTask]);
    setBatchNewInput('');
  };

  // 🔥 批量智能创建：删除任务
  const handleBatchRemoveTask = (taskId: string) => {
    setBatchTasks(prev => prev.filter(t => t.id !== taskId));
  };

  // 🔥 批量智能创建：执行单个任务
  const executeSingleBatchTask = async (task: BatchTask): Promise<void> => {
    // 更新状态为 processing
    setBatchTasks(prev => prev.map(t => 
      t.id === task.id ? { ...t, status: 'processing' as const } : t
    ));

    try {
      // 1. 调用 AI 生成场景配置
      const response = await manasimApi.scenarios.generate(task.input);
      const { scenario, partner, numeric_tmi_definition, sub_capabilities } = response.data?.data || {};

      if (!scenario) {
        throw new Error('生成失败：未返回场景数据');
      }

      // 2. 直接保存到数据库
      const createData: {
        scenario: any;
        partner?: any;
        sub_capabilities?: { sub_capability_id: string; weight: number }[];
      } = { scenario };

      if (partner) {
        createData.partner = partner;
      }

      if (numeric_tmi_definition) {
        createData.scenario.numeric_tmi_definition = numeric_tmi_definition;
        createData.scenario.tmi_mode = 'numeric';
      }

      if (sub_capabilities && sub_capabilities.length > 0) {
        createData.sub_capabilities = sub_capabilities.map((sc: any) => ({
          sub_capability_id: sc.id,
          weight: sc.weight
        }));
      }

      await manasimApi.scenarios.create(createData);

      // 更新状态为 success
      setBatchTasks(prev => prev.map(t => 
        t.id === task.id ? { ...t, status: 'success' as const, scenarioTitle: scenario.task_title } : t
      ));
    } catch (error: any) {
      // 更新状态为 failed
      setBatchTasks(prev => prev.map(t => 
        t.id === task.id ? { 
          ...t, 
          status: 'failed' as const, 
          error: error.response?.data?.message || error.message || '未知错误' 
        } : t
      ));
    }
  };

  // 🔥 批量智能创建：执行所有任务（并发控制）
  const handleBatchExecute = async () => {
    const pendingTasks = batchTasks.filter(t => t.status === 'pending');
    if (pendingTasks.length === 0) {
      message.warning('没有待处理的任务');
      return;
    }

    setBatchProcessing(true);
    const CONCURRENCY = 20; // 并发数

    // 使用并发控制
    const runWithConcurrency = async (tasks: BatchTask[], limit: number) => {
      const executing: Promise<void>[] = [];
      
      for (const task of tasks) {
        const p = executeSingleBatchTask(task);
        executing.push(p);
        
        if (executing.length >= limit) {
          await Promise.race(executing);
          // 移除已完成的 Promise
          const completed = executing.filter(e => {
            // @ts-ignore
            return e._settled;
          });
          // 简化处理：等待所有完成后继续
        }
      }
      
      await Promise.allSettled(executing);
    };

    // 简化版并发控制
    const chunks: BatchTask[][] = [];
    for (let i = 0; i < pendingTasks.length; i += CONCURRENCY) {
      chunks.push(pendingTasks.slice(i, i + CONCURRENCY));
    }

    for (const chunk of chunks) {
      await Promise.allSettled(chunk.map(task => executeSingleBatchTask(task)));
    }

    setBatchProcessing(false);
    loadScenarios(); // 刷新场景列表
    
    // 统计结果
    const results = batchTasks.filter(t => pendingTasks.some(p => p.id === t.id));
    const successCount = results.filter(t => t.status === 'success').length;
    const failCount = results.filter(t => t.status === 'failed').length;
    
    if (failCount === 0) {
      message.success(`批量创建完成！成功 ${successCount} 个`);
    } else {
      message.warning(`批量创建完成：成功 ${successCount} 个，失败 ${failCount} 个`);
    }
  };

  // 保存场景（支持同时创建陪练角色和子能力关联）
  const handleSaveScenarioWithPartner = async (values: any) => {
    try {
      if (editingScenario) {
        await manasimApi.scenarios.update(editingScenario.id, values);
        message.success('场景更新成功');
      } else {
        // 创建新场景，如果有生成的 partner 则一起创建
        const createData: { 
          scenario: any; 
          partner?: any;
          sub_capabilities?: { sub_capability_id: string; weight: number }[];
        } = { scenario: values };
        
        if (generatedPartner) {
          createData.partner = generatedPartner;
        }
        
        // 🆕 如果有生成的 TMI 数值式，加入场景数据
        if (generatedNumericTmi) {
          createData.scenario.numeric_tmi_definition = generatedNumericTmi;
          createData.scenario.tmi_mode = 'numeric';
        }
        
        // 🆕 如果有生成的子能力关联，转换格式
        if (generatedSubCapabilities && generatedSubCapabilities.length > 0) {
          createData.sub_capabilities = generatedSubCapabilities.map(sc => ({
            sub_capability_id: sc.id,
            weight: sc.weight
          }));
        }
        
        await manasimApi.scenarios.create(createData);
        
        // 🆕 根据创建内容给出详细提示
        const parts = ['场景'];
        if (generatedPartner) parts.push('陪练角色');
        if (generatedNumericTmi) parts.push('TMI配置');
        if (generatedSubCapabilities.length > 0) parts.push('子能力关联');
        message.success(`${parts.join('、')}创建成功`);
        
        // 清理状态
        setGeneratedPartner(null);
        setGeneratedNumericTmi(null);
        setGeneratedSubCapabilities([]);
      }
      setModalVisible(false);
      loadScenarios();
    } catch (error: any) {
      message.error(error.response?.data?.message || '操作失败');
    }
  };

  // 查看场景详情（三栏布局）
  const handleViewDetail = async (scenarioId: string) => {
    try {
      // 🔥 关键：重置所有编辑状态，确保显示查看模式
      setIsCreateMode(false);
      setScenarioEditMode(false);
      setScenarioEditData(null);
      setPartnerEditMode(false);
      setPartnerEditData(null);
      setTmipEditMode(false);
      
      setDetailLoading(true);
      setDetailModalVisible(true);
      const response = await manasimApi.scenarios.getById(scenarioId);
      const { scenario, partner } = response.data?.data || {};
      setDetailScenario(scenario);
      setDetailPartner(partner);
      setEditingTmip(scenario?.tmip_definition || null);
      // 设置 TMI 模式和数值式定义
      setTmiMode(scenario?.tmi_mode || 'semantic');
      setEditingNumericTmi(scenario?.numeric_tmi_definition || null);
      // 加载 Eval 配置
      if (scenario?.id) {
        loadScenarioEvals(scenario.id);
        // 🆕 加载关联的子能力
        loadScenarioSubCapabilities(scenario.id);
      }
      // 🆕 加载子能力选择器数据
      loadSubCapabilitiesForSelector();
    } catch (error) {
      message.error('加载场景详情失败');
    } finally {
      setDetailLoading(false);
    }
  };

  // AI 生成 TMIP（语义式）
  const handleGenerateTMIP = async () => {
    if (!detailScenario) return;
    try {
      setTmipGenerating(true);
      const response = await manasimApi.scenarios.generateTMIP(detailScenario.id);
      const { tmip } = response.data?.data || {};
      if (tmip) {
        setEditingTmip(tmip);
        message.success('TMIP 生成成功，请检查并保存');
      }
    } catch (error: any) {
      message.error(error.response?.data?.message || 'TMIP 生成失败');
    } finally {
      setTmipGenerating(false);
    }
  };

  // AI 生成数值式 TMI
  const handleGenerateNumericTMI = async () => {
    if (!detailScenario) return;
    try {
      setNumericTmiGenerating(true);
      const response = await manasimApi.scenarios.generateNumericTMI(detailScenario.id);
      console.log('[DEBUG] generateNumericTMI response:', response);
      console.log('[DEBUG] response.data:', response.data);
      console.log('[DEBUG] response.data.data:', response.data?.data);
      const { numericTMI } = response.data?.data || {};
      console.log('[DEBUG] numericTMI:', numericTMI);
      if (numericTMI) {
        console.log('[DEBUG] Setting editingNumericTmi to:', numericTMI);
        setEditingNumericTmi(numericTMI);
        message.success('数值式 TMI 生成成功，请检查并保存');
      } else {
        console.error('[DEBUG] numericTMI is null/undefined!');
        message.warning('生成结果为空，请重试');
      }
    } catch (error: any) {
      console.error('[DEBUG] Error:', error);
      message.error(error.response?.data?.message || '数值式 TMI 生成失败');
    } finally {
      setNumericTmiGenerating(false);
    }
  };

  // 保存 TMIP
  const handleSaveTMIP = async () => {
    if (!detailScenario || !editingTmip) return;
    try {
      setTmipSaving(true);
      await manasimApi.scenarios.saveTMIP(detailScenario.id, editingTmip);
      message.success('TMIP 保存成功');
      // 刷新详情并同步 editingTmip
      const response = await manasimApi.scenarios.getById(detailScenario.id);
      const updatedScenario = response.data?.data?.scenario;
      setDetailScenario(updatedScenario);
      // 关键：同步更新 editingTmip（从保存后的数据）
      if (updatedScenario?.tmip_definition) {
        setEditingTmip(updatedScenario.tmip_definition);
      }
      loadScenarios();
    } catch (error: any) {
      message.error(error.response?.data?.message || 'TMIP 保存失败');
    } finally {
      setTmipSaving(false);
    }
  };

  // 场景编辑 - 进入编辑模式
  const handleScenarioEdit = () => {
    if (detailScenario) {
      setScenarioEditData({ ...detailScenario });
      setScenarioEditMode(true);
    }
  };

  // 场景编辑 - 取消
  const handleScenarioCancelEdit = () => {
    setScenarioEditMode(false);
    setScenarioEditData(null);
  };

  // 场景编辑 - 保存
  const handleScenarioSave = async () => {
    if (!detailScenario || !scenarioEditData) return;
    try {
      setScenarioSaving(true);
      await manasimApi.scenarios.update(detailScenario.id, scenarioEditData);
      message.success('场景保存成功');
      // 刷新数据
      const response = await manasimApi.scenarios.getById(detailScenario.id);
      const { scenario, partner } = response.data?.data || {};
      setDetailScenario(scenario);
      setDetailPartner(partner);
      setScenarioEditMode(false);
      setScenarioEditData(null);
      loadScenarios();
    } catch (error: any) {
      message.error(error.response?.data?.message || '保存失败');
    } finally {
      setScenarioSaving(false);
    }
  };

  // 角色编辑 - 进入编辑模式
  const handlePartnerEdit = () => {
    if (detailPartner) {
      setPartnerEditData({ ...detailPartner });
      setPartnerEditMode(true);
    }
  };

  // 角色编辑 - 取消
  const handlePartnerCancelEdit = () => {
    setPartnerEditMode(false);
    setPartnerEditData(null);
  };

  // 角色编辑 - 保存
  const handlePartnerSave = async () => {
    if (!detailPartner || !partnerEditData) return;
    try {
      setPartnerSaving(true);
      await manasimApi.scenarios.updatePartner(detailPartner.id, partnerEditData);
      message.success('角色保存成功');
      // 刷新数据
      if (detailScenario) {
        const response = await manasimApi.scenarios.getById(detailScenario.id);
        const { scenario, partner } = response.data?.data || {};
        setDetailScenario(scenario);
        setDetailPartner(partner);
      }
      setPartnerEditMode(false);
      setPartnerEditData(null);
    } catch (error: any) {
      message.error(error.response?.data?.message || '保存失败');
    } finally {
      setPartnerSaving(false);
    }
  };

  // TMIP 编辑 - 进入编辑模式
  const handleTmipEdit = () => {
    setTmipEditMode(true);
  };

  // TMIP 编辑 - 取消
  const handleTmipCancelEdit = () => {
    // 恢复原始数据
    if (detailScenario?.tmip_definition) {
      setEditingTmip(JSON.parse(JSON.stringify(detailScenario.tmip_definition)));
    }
    setTmipEditMode(false);
  };

  // TMIP 编辑 - 更新维度定义
  const updateTmipDimDefinition = (dimKey: string, newDefinition: string) => {
    if (!editingTmip) return;
    setEditingTmip({
      ...editingTmip,
      [dimKey]: { ...editingTmip[dimKey], definition: newDefinition }
    });
  };

  // TMIP 编辑 - 更新级别
  const updateTmipLevel = (dimKey: string, levelIndex: number, field: string, value: any) => {
    if (!editingTmip) return;
    const newLevels = [...(editingTmip[dimKey]?.levels || [])];
    newLevels[levelIndex] = { ...newLevels[levelIndex], [field]: value };
    setEditingTmip({
      ...editingTmip,
      [dimKey]: { ...editingTmip[dimKey], levels: newLevels }
    });
  };

  // TMIP 编辑 - 添加级别
  const addTmipLevel = (dimKey: string) => {
    if (!editingTmip) return;
    const newLevels = [...(editingTmip[dimKey]?.levels || []), { label: '', description: '', typical_triggers: [] }];
    setEditingTmip({
      ...editingTmip,
      [dimKey]: { ...editingTmip[dimKey], levels: newLevels }
    });
  };

  // TMIP 编辑 - 删除级别
  const removeTmipLevel = (dimKey: string, levelIndex: number) => {
    if (!editingTmip) return;
    const newLevels = editingTmip[dimKey]?.levels?.filter((_: any, i: number) => i !== levelIndex) || [];
    setEditingTmip({
      ...editingTmip,
      [dimKey]: { ...editingTmip[dimKey], levels: newLevels }
    });
  };

  // TMIP 编辑 - 更新姿态模式
  const updateTmipPosture = (postureIndex: number, field: string, value: string) => {
    if (!editingTmip?.posture_patterns?.patterns) return;
    const newPatterns = [...editingTmip.posture_patterns.patterns];
    newPatterns[postureIndex] = { ...newPatterns[postureIndex], [field]: value };
    setEditingTmip({
      ...editingTmip,
      posture_patterns: { ...editingTmip.posture_patterns, patterns: newPatterns }
    });
  };

  // TMIP 编辑 - 添加姿态模式
  const addTmipPosture = () => {
    if (!editingTmip) return;
    const newPatterns = [...(editingTmip.posture_patterns?.patterns || []), { name: '', tmi_context: '', behavior_guide: '' }];
    setEditingTmip({
      ...editingTmip,
      posture_patterns: { ...editingTmip.posture_patterns, patterns: newPatterns }
    });
  };

  // TMIP 编辑 - 删除姿态模式
  const removeTmipPosture = (postureIndex: number) => {
    if (!editingTmip?.posture_patterns?.patterns) return;
    const newPatterns = editingTmip.posture_patterns.patterns.filter((_: any, i: number) => i !== postureIndex);
    setEditingTmip({
      ...editingTmip,
      posture_patterns: { ...editingTmip.posture_patterns, patterns: newPatterns }
    });
  };

  // TMIP 编辑 - 更新初始状态
  const updateTmipInitialState = (dimKey: string, value: string) => {
    if (!editingTmip) return;
    setEditingTmip({
      ...editingTmip,
      initial_state: { ...editingTmip.initial_state, [dimKey]: value }
    });
  };

  // TMIP 编辑 - 获取维度的级别选项（用于初始状态下拉框）
  const getDimensionLevelOptions = (dimKey: string) => {
    if (!editingTmip?.[dimKey]?.levels) return [];
    return editingTmip[dimKey].levels.map((lv: any) => ({ label: `${lv.label} - ${lv.description}`, value: lv.label }));
  };

  // 创建模式 - 保存所有数据
  const handleCreateSave = async () => {
    if (!scenarioEditData?.task_title) {
      message.warning('请填写场景标题');
      return;
    }
    if (!scenarioEditData?.background) {
      message.warning('请填写背景描述');
      return;
    }
    if (!scenarioEditData?.learner_goal) {
      message.warning('请填写学员目标');
      return;
    }
    
    try {
      setCreateSaving(true);
      
      // 构建创建数据
      const createData: { scenario: any; partner?: any } = {
        scenario: {
          ...scenarioEditData,
          tmip_definition: editingTmip || null
        }
      };
      
      // 如果角色数据有填写，也一起创建
      if (partnerEditData?.name) {
        createData.partner = partnerEditData;
      }
      
      await manasimApi.scenarios.create(createData);
      message.success('场景创建成功');
      
      // 关闭弹窗并重置状态
      setDetailModalVisible(false);
      setIsCreateMode(false);
      setScenarioEditMode(false);
      setScenarioEditData(null);
      setPartnerEditMode(false);
      setPartnerEditData(null);
      setTmipEditMode(false);
      setEditingTmip(null);
      
      // 刷新列表
      loadScenarios();
    } catch (error: any) {
      message.error(error.response?.data?.message || '创建失败');
    } finally {
      setCreateSaving(false);
    }
  };

  const columns = [
    {
      title: '场景标题',
      dataIndex: 'task_title',
      key: 'task_title',
      width: 200
    },
    {
      title: '学员目标',
      dataIndex: 'learner_goal',
      key: 'learner_goal',
      ellipsis: true
    },
    {
      title: 'TMIP',
      key: 'tmip',
      width: 80,
      render: (_: any, record: ManasimScenario) => (
        record.tmip_definition ? 
          <Tag color="green">已配置</Tag> : 
          <Tag color="default">未配置</Tag>
      )
    },
    {
      title: '关联子能力',
      key: 'sub_capabilities',
      width: 120,
      render: (_: any, record: ManasimScenario) => (
        <Button 
          type="link" 
          size="small"
          onClick={() => handleViewDetail(record.id)}
        >
          点击详情配置
        </Button>
      )
    },
    {
      title: '操作',
      key: 'action',
      width: 160,
      render: (_: any, record: ManasimScenario) => (
        <Space>
          <Button 
            icon={<EyeOutlined />} 
            size="small"
            type="primary"
            onClick={() => handleViewDetail(record.id)}
          >
            详情
          </Button>
          <Popconfirm
            title="确定要删除这个场景吗？"
            onConfirm={() => handleDeleteScenario(record.id)}
          >
            <Button icon={<DeleteOutlined />} size="small" danger>
              删除
            </Button>
          </Popconfirm>
        </Space>
      )
    }
  ];

  return (
    <>
      <Card
        title="场景管理"
        extra={
          <Space>
            <Button icon={<DownloadOutlined />} onClick={handleExportScenarios}>
              导出
            </Button>
            <Upload 
              accept=".json" 
              showUploadList={false} 
              beforeUpload={handleImportScenarios}
            >
              <Button icon={<UploadOutlined />}>导入</Button>
            </Upload>
            <Button 
              type="primary" 
              icon={<ThunderboltOutlined />} 
              onClick={() => setAiModalVisible(true)}
              style={{ background: '#722ed1', borderColor: '#722ed1' }}
            >
              智能创建
            </Button>
            <Button 
              icon={<ThunderboltOutlined />} 
              onClick={() => setBatchModalVisible(true)}
              style={{ background: '#eb2f96', borderColor: '#eb2f96', color: 'white' }}
            >
              批量智能创建
            </Button>
            <Button type="primary" icon={<PlusOutlined />} onClick={handleCreateScenario}>
              手动创建
            </Button>
          </Space>
        }
      >
        <Table
          dataSource={scenarios}
          columns={columns}
          rowKey="id"
          loading={loading}
          pagination={{ pageSize: 10 }}
        />
      </Card>

      {/* 场景编辑弹窗 */}
      <Modal
        title={editingScenario ? '编辑场景' : '创建场景'}
        open={modalVisible}
        onCancel={() => setModalVisible(false)}
        footer={null}
        width={700}
      >
        <Form form={form} layout="vertical" onFinish={handleSaveScenarioWithPartner}>
          <Form.Item
            name="task_title"
            label="场景标题"
            rules={[{ required: true, message: '请输入场景标题' }]}
          >
            <Input placeholder="如：分配额外任务" />
          </Form.Item>

          <Form.Item
            name="background"
            label="背景描述（展示给学员）"
            rules={[{ required: true, message: '请输入背景描述' }]}
          >
            <TextArea rows={4} placeholder="描述场景背景..." />
          </Form.Item>

          <Form.Item
            name="background_thirdperson"
            label="背景描述（第三人称，给 Facilitator）"
            rules={[{ required: true, message: '请输入第三人称背景' }]}
          >
            <TextArea rows={4} placeholder="第三人称描述..." />
          </Form.Item>

          <Form.Item
            name="learner_goal"
            label="学员目标"
            rules={[{ required: true, message: '请输入学员目标' }]}
          >
            <TextArea rows={2} placeholder="学员需要达成的目标..." />
          </Form.Item>

          <Form.Item name="key_strategies" label="关键策略（展示给学员）">
            <TextArea rows={3} placeholder="1. 先听后说&#10;2. 表达理解..." />
          </Form.Item>

          <Form.Item name="key_points" label="考点">
            <TextArea rows={3} placeholder="本场景需要考察的关键能力点..." />
          </Form.Item>

          <Form.Item name="ai_partner_intro" label="对话角色介绍">
            <TextArea rows={2} placeholder="你的下属小李..." />
          </Form.Item>

          {/* 🆕 智能创建生成的高级配置预览 */}
          {(generatedNumericTmi || generatedSubCapabilities.length > 0) && !editingScenario && (
            <Collapse 
              style={{ marginBottom: 16 }}
              items={[
                {
                  key: 'advanced',
                  label: (
                    <span style={{ color: '#52c41a' }}>
                      ✨ AI 生成的高级配置（将一并保存）
                    </span>
                  ),
                  children: (
                    <div>
                      {/* TMI 数值式配置 */}
                      {generatedNumericTmi && (
                        <div style={{ marginBottom: 16 }}>
                          <Text strong>📊 TMI 数值式配置</Text>
                          <div style={{ marginTop: 8, fontSize: 12 }}>
                            <Row gutter={16}>
                              <Col span={8}>
                                <div style={{ background: '#f0f5ff', padding: 8, borderRadius: 4 }}>
                                  <Text type="secondary">Trust (初始: {generatedNumericTmi.trust.initial_score})</Text>
                                  <div>{generatedNumericTmi.trust.definition || '信任程度'}</div>
                                </div>
                              </Col>
                              <Col span={8}>
                                <div style={{ background: '#fff7e6', padding: 8, borderRadius: 4 }}>
                                  <Text type="secondary">Mindset (初始: {generatedNumericTmi.mindset.initial_score})</Text>
                                  <div>{generatedNumericTmi.mindset.definition || '心态开放程度'}</div>
                                </div>
                              </Col>
                              <Col span={8}>
                                <div style={{ background: '#f6ffed', padding: 8, borderRadius: 4 }}>
                                  <Text type="secondary">Interest (初始: {generatedNumericTmi.interest.initial_score})</Text>
                                  <div>{generatedNumericTmi.interest.definition || '参与度'}</div>
                                </div>
                              </Col>
                            </Row>
                          </div>
                        </div>
                      )}
                      
                      {/* 子能力关联 */}
                      {generatedSubCapabilities.length > 0 && (
                        <div>
                          <Text strong>🎯 关联子能力（{generatedSubCapabilities.length} 个）</Text>
                          <div style={{ marginTop: 8 }}>
                            {generatedSubCapabilities.map((sc, index) => (
                              <Tag key={sc.id} color="blue" style={{ marginBottom: 4 }}>
                                {sc.name} ({sc.weight}%)
                              </Tag>
                            ))}
                          </div>
                          <div style={{ marginTop: 4 }}>
                            <Text type="secondary" style={{ fontSize: 12 }}>
                              权重合计: {generatedSubCapabilities.reduce((sum, sc) => sum + sc.weight, 0)}%
                            </Text>
                          </div>
                        </div>
                      )}
                    </div>
                  )
                }
              ]}
              defaultActiveKey={['advanced']}
            />
          )}

          <Form.Item style={{ marginBottom: 0, textAlign: 'right' }}>
            <Space>
              <Button onClick={() => setModalVisible(false)}>取消</Button>
              <Button type="primary" htmlType="submit">保存</Button>
            </Space>
          </Form.Item>
        </Form>
      </Modal>

      {/* 陪练角色编辑弹窗 */}
      <Modal
        title="编辑陪练角色"
        open={partnerModalVisible}
        onCancel={() => setPartnerModalVisible(false)}
        footer={null}
        width={800}
      >
        <Form 
          form={partnerForm} 
          layout="vertical" 
          onFinish={async (values) => {
            try {
              // 解析 JSON 字段
              const partnerData = {
                ...values,
                key_behaviours: JSON.parse(values.key_behaviours || '[]'),
                negative_behaviours: JSON.parse(values.negative_behaviours || '[]'),
                initial_status: JSON.parse(values.initial_status || '{}')
              };
              
              if (editingPartner) {
                // 更新现有陪练角色
                await manasimApi.scenarios.updatePartner(editingPartner.id, partnerData);
                message.success('陪练角色更新成功');
              } else if (currentScenarioId) {
                // 创建新陪练角色
                await manasimApi.scenarios.create({
                  scenario: { id: currentScenarioId },
                  partner: partnerData
                });
                message.success('陪练角色创建成功');
              }
              setPartnerModalVisible(false);
            } catch (error: any) {
              if (error instanceof SyntaxError) {
                message.error('JSON 格式错误，请检查');
              } else {
                message.error(error.response?.data?.message || '操作失败');
              }
            }
          }}
        >
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 }}>
            <Form.Item name="name" label="姓名" rules={[{ required: true }]}>
              <Input placeholder="小李" />
            </Form.Item>
            <Form.Item name="age" label="年龄">
              <InputNumber min={18} max={65} style={{ width: '100%' }} />
            </Form.Item>
            <Form.Item name="position" label="职位">
              <Input placeholder="高级工程师" />
            </Form.Item>
            <Form.Item name="career_length" label="工龄">
              <Input placeholder="5年" />
            </Form.Item>
            <Form.Item name="tenure" label="司龄">
              <Input placeholder="3年" />
            </Form.Item>
            <Form.Item name="first_line" label="开场白">
              <Input placeholder="领导，您找我？" />
            </Form.Item>
          </div>

          <Form.Item name="bio" label="角色说明" rules={[{ required: true }]}>
            <TextArea rows={3} placeholder="描述角色的性格、特点..." />
          </Form.Item>

          <Form.Item name="hidden_info" label="隐藏信息">
            <TextArea rows={2} placeholder="玩家不可见的角色背景信息..." />
          </Form.Item>

          <Form.Item name="verbal_language_styles" label="语言风格">
            <TextArea rows={2} placeholder="简洁直接，偶尔会有些较真..." />
          </Form.Item>

          <Form.Item name="non_verbal_language_styles" label="非语言表达风格">
            <TextArea rows={2} placeholder="表情变化细微，通过肢体语言表达情绪..." />
          </Form.Item>

          <Form.Item 
            name="key_behaviours" 
            label="正向关键行为 (JSON)"
            extra="参考 KBs_example.md 格式"
          >
            <TextArea rows={8} placeholder='[{"id": "PKB1", "name": "释义确认", "levels": [...]}]' />
          </Form.Item>

          <Form.Item 
            name="negative_behaviours" 
            label="负向关键行为 (JSON)"
          >
            <TextArea rows={4} placeholder='[{"id": "NKB_强压命令", "name": "强压命令", ...}]' />
          </Form.Item>

          <Form.Item 
            name="initial_status" 
            label="初始状态 (JSON)"
          >
            <TextArea rows={3} placeholder='{"trust_level": 3, "emotional_state": "中立", "concerns": []}' />
          </Form.Item>

          <Form.Item style={{ marginBottom: 0, textAlign: 'right' }}>
            <Space>
              <Button onClick={() => setPartnerModalVisible(false)}>取消</Button>
              <Button type="primary" htmlType="submit">保存</Button>
            </Space>
          </Form.Item>
        </Form>
      </Modal>

      {/* 智能创建弹窗 */}
      <Modal
        title={
          <Space>
            <RobotOutlined style={{ color: '#722ed1' }} />
            <span>智能创建场景</span>
          </Space>
        }
        open={aiModalVisible}
        onCancel={() => {
          setAiModalVisible(false);
          setAiInput('');
        }}
        footer={null}
        width={700}
      >
        <div style={{ marginBottom: 16 }}>
          <Text type="secondary">
            请输入场景描述文本，AI 会自动生成场景配置和陪练角色信息。
          </Text>
        </div>
        
        <TextArea
          value={aiInput}
          onChange={(e) => setAiInput(e.target.value)}
          placeholder={`示例输入：

你是一个刚上任半年的部门经理，手下有一个叫小王的资深员工。小王今年35岁，在公司工作了8年，技术能力很强，但最近公司要推行一个新的项目管理系统，需要他带头学习和推广。小王对此有些抵触，觉得现有的流程已经很顺了，没必要折腾。

你需要说服他接受这个任务...`}
          rows={12}
          style={{ marginBottom: 16 }}
          disabled={aiGenerating}
        />

        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <Text type="secondary" style={{ fontSize: 12 }}>
            💡 提示：描述越详细，生成效果越好
          </Text>
          <Space>
            <Button onClick={() => setAiModalVisible(false)} disabled={aiGenerating}>
              取消
            </Button>
            <Button 
              type="primary" 
              icon={<ThunderboltOutlined />}
              onClick={handleAiGenerate}
              loading={aiGenerating}
              style={{ background: '#722ed1', borderColor: '#722ed1' }}
            >
              {aiGenerating ? '生成中...' : '生成场景'}
            </Button>
          </Space>
        </div>
      </Modal>

      {/* 🔥 批量智能创建弹窗 */}
      <Modal
        title={
          <Space>
            <ThunderboltOutlined style={{ color: '#eb2f96' }} />
            <span>批量智能创建场景</span>
            <Tag color="magenta">{batchTasks.length} 个任务</Tag>
          </Space>
        }
        open={batchModalVisible}
        onCancel={() => {
          if (!batchProcessing) {
            setBatchModalVisible(false);
          }
        }}
        footer={null}
        width={900}
        maskClosable={!batchProcessing}
      >
        <div style={{ marginBottom: 16 }}>
          <Text type="secondary">
            添加多个场景描述，一键批量生成并直接入库。最多同时处理 20 个任务。
          </Text>
        </div>

        {/* 添加新任务 */}
        <div style={{ marginBottom: 16 }}>
          <TextArea
            value={batchNewInput}
            onChange={(e) => setBatchNewInput(e.target.value)}
            placeholder="输入场景描述（至少10个字符），然后点击「添加到队列」"
            rows={4}
            disabled={batchProcessing}
          />
          <div style={{ marginTop: 8, textAlign: 'right' }}>
            <Button 
              type="dashed" 
              icon={<PlusOutlined />}
              onClick={handleBatchAddTask}
              disabled={batchProcessing || batchNewInput.trim().length < 10}
            >
              添加到队列
            </Button>
          </div>
        </div>

        {/* 任务列表 */}
        {batchTasks.length > 0 && (
          <div style={{ 
            maxHeight: 300, 
            overflowY: 'auto', 
            border: '1px solid #f0f0f0', 
            borderRadius: 8,
            marginBottom: 16 
          }}>
            {batchTasks.map((task, index) => (
              <div 
                key={task.id}
                style={{ 
                  padding: '12px 16px',
                  borderBottom: index < batchTasks.length - 1 ? '1px solid #f0f0f0' : 'none',
                  background: task.status === 'success' ? '#f6ffed' : 
                              task.status === 'failed' ? '#fff2f0' : 
                              task.status === 'processing' ? '#e6f7ff' : 'white'
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                  <div style={{ flex: 1, marginRight: 16 }}>
                    <div style={{ marginBottom: 4 }}>
                      <Tag color={
                        task.status === 'pending' ? 'default' :
                        task.status === 'processing' ? 'processing' :
                        task.status === 'success' ? 'success' : 'error'
                      }>
                        {task.status === 'pending' ? '待处理' :
                         task.status === 'processing' ? '处理中...' :
                         task.status === 'success' ? '成功' : '失败'}
                      </Tag>
                      {task.scenarioTitle && (
                        <Text strong style={{ marginLeft: 8, color: '#52c41a' }}>
                          {task.scenarioTitle}
                        </Text>
                      )}
                    </div>
                    <Text 
                      type="secondary" 
                      style={{ 
                        fontSize: 12, 
                        display: 'block',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        whiteSpace: 'nowrap',
                        maxWidth: 600
                      }}
                    >
                      {task.input}
                    </Text>
                    {task.error && (
                      <Text type="danger" style={{ fontSize: 12, display: 'block', marginTop: 4 }}>
                        错误：{task.error}
                      </Text>
                    )}
                  </div>
                  {task.status === 'pending' && !batchProcessing && (
                    <Button 
                      type="text" 
                      danger 
                      size="small"
                      onClick={() => handleBatchRemoveTask(task.id)}
                    >
                      删除
                    </Button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}

        {/* 底部操作 */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div>
            {batchProcessing && (
              <Text type="secondary">
                处理中... {batchTasks.filter(t => t.status === 'success' || t.status === 'failed').length} / {batchTasks.filter(t => t.status !== 'pending' || batchProcessing).length}
              </Text>
            )}
            {!batchProcessing && batchTasks.some(t => t.status === 'success' || t.status === 'failed') && (
              <Space>
                <Text type="success">
                  成功: {batchTasks.filter(t => t.status === 'success').length}
                </Text>
                {batchTasks.filter(t => t.status === 'failed').length > 0 && (
                  <Text type="danger">
                    失败: {batchTasks.filter(t => t.status === 'failed').length}
                  </Text>
                )}
              </Space>
            )}
          </div>
          <Space>
            <Button 
              onClick={() => {
                setBatchTasks([]);
                setBatchNewInput('');
              }}
              disabled={batchProcessing}
            >
              清空队列
            </Button>
            <Button onClick={() => setBatchModalVisible(false)} disabled={batchProcessing}>
              关闭
            </Button>
            <Button 
              type="primary"
              icon={<ThunderboltOutlined />}
              onClick={handleBatchExecute}
              loading={batchProcessing}
              disabled={batchTasks.filter(t => t.status === 'pending').length === 0}
              style={{ background: '#eb2f96', borderColor: '#eb2f96' }}
            >
              {batchProcessing ? '批量处理中...' : `开始批量创建 (${batchTasks.filter(t => t.status === 'pending').length})`}
            </Button>
          </Space>
        </div>
      </Modal>

      {/* 场景详情弹窗（三栏布局） */}
      <Modal
        title={
          <Space>
            <FileTextOutlined style={{ color: isCreateMode ? '#52c41a' : '#1890ff' }} />
            <span>{isCreateMode ? '手动创建场景' : '场景详情'}</span>
            {!isCreateMode && detailScenario && <Tag color="blue">{detailScenario.task_title}</Tag>}
          </Space>
        }
        open={detailModalVisible}
        onCancel={() => {
          setDetailModalVisible(false);
          setDetailScenario(null);
          setDetailPartner(null);
          setEditingTmip(null);
          // 重置编辑状态
          setScenarioEditMode(false);
          setScenarioEditData(null);
          setPartnerEditMode(false);
          setPartnerEditData(null);
          setTmipEditMode(false);
          // 重置创建模式
          setIsCreateMode(false);
          // 重置 Eval 状态
          setScenarioEvals([]);
          setEditingEval(null);
          setEvalEditMode(false);
        }}
        footer={isCreateMode ? (
          <div style={{ textAlign: 'right' }}>
            <Space>
              <Button onClick={() => setDetailModalVisible(false)}>取消</Button>
              <Button type="primary" onClick={handleCreateSave} loading={createSaving}>
                创建场景
              </Button>
            </Space>
          </div>
        ) : null}
        width={1200}
        style={{ top: 20 }}
      >
        {detailLoading && !isCreateMode ? (
          <div style={{ textAlign: 'center', padding: 50 }}>
            <Spin size="large" />
          </div>
        ) : (
          <Row gutter={16}>
            {/* 场景信息栏 */}
            <Col span={8}>
              <Card 
                title={<><FileTextOutlined /> 场景信息</>} 
                size="small"
                style={{ height: '100%' }}
                extra={
                  isCreateMode ? null : (
                    scenarioEditMode ? (
                      <Space size="small">
                        <Button size="small" onClick={handleScenarioCancelEdit}>取消</Button>
                        <Button size="small" type="primary" onClick={handleScenarioSave} loading={scenarioSaving}>保存</Button>
                      </Space>
                    ) : (
                      <Button size="small" icon={<EditOutlined />} onClick={handleScenarioEdit}>编辑</Button>
                    )
                  )
                }
              >
                {(detailScenario || isCreateMode) && (
                  <div style={{ maxHeight: 650, overflow: 'auto' }}>
                    {scenarioEditMode && scenarioEditData ? (
                      /* 编辑模式 */
                      <Space direction="vertical" style={{ width: '100%' }} size="small">
                        <div>
                          <Text type="secondary" style={{ fontSize: 12 }}>标题</Text>
                          <Input 
                            size="small"
                            value={scenarioEditData.task_title || ''} 
                            onChange={(e) => setScenarioEditData({ ...scenarioEditData, task_title: e.target.value })}
                          />
                        </div>
                        <div>
                          <Text type="secondary" style={{ fontSize: 12 }}>状态</Text>
                          <div>
                            <Switch 
                              checked={scenarioEditData.is_active} 
                              onChange={(checked) => setScenarioEditData({ ...scenarioEditData, is_active: checked })}
                              checkedChildren="激活" 
                              unCheckedChildren="停用"
                            />
                          </div>
                        </div>
                        <div>
                          <Text type="secondary" style={{ fontSize: 12 }}>背景描述（给学员）</Text>
                          <TextArea 
                            rows={3}
                            value={scenarioEditData.background || ''} 
                            onChange={(e) => setScenarioEditData({ ...scenarioEditData, background: e.target.value })}
                            style={{ fontSize: 12 }}
                          />
                        </div>
                        <div>
                          <Text type="secondary" style={{ fontSize: 12 }}>背景描述（第三人称，给Facilitator）</Text>
                          <TextArea 
                            rows={3}
                            value={scenarioEditData.background_thirdperson || ''} 
                            onChange={(e) => setScenarioEditData({ ...scenarioEditData, background_thirdperson: e.target.value })}
                            style={{ fontSize: 12 }}
                          />
                        </div>
                        <div>
                          <Text type="secondary" style={{ fontSize: 12 }}>学员目标</Text>
                          <TextArea 
                            rows={2}
                            value={scenarioEditData.learner_goal || ''} 
                            onChange={(e) => setScenarioEditData({ ...scenarioEditData, learner_goal: e.target.value })}
                            style={{ fontSize: 12 }}
                          />
                        </div>
                        <div>
                          <Text type="secondary" style={{ fontSize: 12 }}>关键策略</Text>
                          <TextArea 
                            rows={2}
                            value={scenarioEditData.key_strategies || ''} 
                            onChange={(e) => setScenarioEditData({ ...scenarioEditData, key_strategies: e.target.value })}
                            style={{ fontSize: 12 }}
                          />
                        </div>
                        <div>
                          <Text type="secondary" style={{ fontSize: 12 }}>考点</Text>
                          <TextArea 
                            rows={2}
                            value={scenarioEditData.key_points || ''} 
                            onChange={(e) => setScenarioEditData({ ...scenarioEditData, key_points: e.target.value })}
                            style={{ fontSize: 12 }}
                          />
                        </div>
                        <div>
                          <Text type="secondary" style={{ fontSize: 12 }}>AI角色介绍</Text>
                          <TextArea 
                            rows={2}
                            value={scenarioEditData.ai_partner_intro || ''} 
                            onChange={(e) => setScenarioEditData({ ...scenarioEditData, ai_partner_intro: e.target.value })}
                            style={{ fontSize: 12 }}
                          />
                        </div>
                        {/* 🆕 关联子能力配置 */}
                        <div style={{ marginTop: 8, borderTop: '1px dashed #d9d9d9', paddingTop: 8 }}>
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                            <Text type="secondary" style={{ fontSize: 12 }}>关联子能力（需选择 3-5 个，权重和 = 100）</Text>
                            <Button
                              type="primary"
                              size="small"
                              loading={subCapSaving}
                              onClick={handleSaveScenarioSubCapabilities}
                              disabled={scenarioSubCapLinks.length === 0}
                            >
                              保存关联
                            </Button>
                          </div>
                          <Select
                            mode="multiple"
                            size="small"
                            style={{ width: '100%', marginBottom: 8 }}
                            placeholder="选择关联的子能力"
                            value={scenarioSubCapLinks.map(l => l.sub_capability_id)}
                            onChange={(selectedIds: string[]) => {
                              // 保留已有权重，新增的默认 20
                              const newLinks = selectedIds.map(id => {
                                const existing = scenarioSubCapLinks.find(l => l.sub_capability_id === id);
                                return existing || { sub_capability_id: id, weight: 20 };
                              });
                              setScenarioSubCapLinks(newLinks);
                            }}
                            maxTagCount={3}
                          >
                            {subCapabilitiesForSelector.map(sub => (
                              <Select.Option key={sub.id} value={sub.id}>
                                {sub.name}
                              </Select.Option>
                            ))}
                          </Select>
                          {scenarioSubCapLinks.length > 0 && (
                            <div style={{ background: '#fafafa', padding: 8, borderRadius: 4 }}>
                              {scenarioSubCapLinks.map((link, idx) => {
                                const sub = subCapabilitiesForSelector.find(s => s.id === link.sub_capability_id);
                                return (
                                  <div key={link.sub_capability_id} style={{ display: 'flex', alignItems: 'center', marginBottom: 4 }}>
                                    <Tag color="blue" style={{ margin: 0, marginRight: 8 }}>{idx + 1}</Tag>
                                    <Text style={{ flex: 1, fontSize: 12 }}>{sub?.name || link.sub_capability_id}</Text>
                                    <InputNumber
                                      size="small"
                                      min={1}
                                      max={100}
                                      value={link.weight}
                                      onChange={(val) => {
                                        const newLinks = [...scenarioSubCapLinks];
                                        const targetLink = newLinks.find(l => l.sub_capability_id === link.sub_capability_id);
                                        if (targetLink) targetLink.weight = val || 20;
                                        setScenarioSubCapLinks(newLinks);
                                      }}
                                      style={{ width: 60 }}
                                    />
                                    <Text type="secondary" style={{ fontSize: 11, marginLeft: 4 }}>%</Text>
                                  </div>
                                );
                              })}
                              <div style={{ marginTop: 8, borderTop: '1px solid #e8e8e8', paddingTop: 4 }}>
                                {(() => {
                                  const total = scenarioSubCapLinks.reduce((s, l) => s + l.weight, 0);
                                  const isValid = total === 100;
                                  const countOk = scenarioSubCapLinks.length >= 3 && scenarioSubCapLinks.length <= 5;
                                  return (
                                    <Space>
                                      <Tag color={isValid ? 'green' : 'red'}>权重和: {total}/100</Tag>
                                      <Tag color={countOk ? 'green' : 'orange'}>已选: {scenarioSubCapLinks.length} 个（需 3-5）</Tag>
                                    </Space>
                                  );
                                })()}
                              </div>
                            </div>
                          )}
                        </div>
                      </Space>
                    ) : detailScenario ? (
                      /* 查看模式 */
                      <Space direction="vertical" style={{ width: '100%' }} size="small">
                        <div>
                          <Text type="secondary" style={{ fontSize: 12 }}>标题</Text>
                          <div style={{ fontSize: 14, fontWeight: 500 }}>{detailScenario.task_title}</div>
                        </div>
                        <div>
                          <Text type="secondary" style={{ fontSize: 12 }}>状态</Text>
                          <div>
                            <Tag color={detailScenario.is_active ? 'green' : 'default'}>
                              {detailScenario.is_active ? '激活' : '停用'}
                            </Tag>
                          </div>
                        </div>
                        <div>
                          <Text type="secondary" style={{ fontSize: 12 }}>背景描述（给学员）</Text>
                          <div style={{ 
                            background: '#f5f5f5', 
                            padding: 8, 
                            borderRadius: 4,
                            maxHeight: 150,
                            overflow: 'auto',
                            fontSize: 12,
                            lineHeight: 1.6
                          }} className="markdown-content">
                            <ReactMarkdown>{detailScenario.background || ''}</ReactMarkdown>
                          </div>
                        </div>
                        <div>
                          <Text type="secondary" style={{ fontSize: 12 }}>背景描述（第三人称，给Facilitator）</Text>
                          <div style={{ 
                            background: '#fff7e6', 
                            padding: 8, 
                            borderRadius: 4,
                            maxHeight: 150,
                            overflow: 'auto',
                            fontSize: 12,
                            lineHeight: 1.6
                          }} className="markdown-content">
                            {detailScenario.background_thirdperson ? (
                              <ReactMarkdown>{detailScenario.background_thirdperson}</ReactMarkdown>
                            ) : <Text type="secondary">未设置</Text>}
                          </div>
                        </div>
                        <div>
                          <Text type="secondary" style={{ fontSize: 12 }}>学员目标</Text>
                          <div style={{ 
                            background: '#e6f7ff', 
                            padding: 8, 
                            borderRadius: 4,
                            fontSize: 12,
                            lineHeight: 1.6
                          }} className="markdown-content">
                            <ReactMarkdown>{detailScenario.learner_goal || ''}</ReactMarkdown>
                          </div>
                        </div>
                        <div>
                          <Text type="secondary" style={{ fontSize: 12 }}>关键策略</Text>
                          <div style={{ 
                            fontSize: 12, 
                            lineHeight: 1.6,
                            background: '#f9f0ff',
                            padding: 8,
                            borderRadius: 4
                          }} className="markdown-content">
                            {detailScenario.key_strategies ? (
                              <ReactMarkdown>{detailScenario.key_strategies}</ReactMarkdown>
                            ) : <Text type="secondary">未设置</Text>}
                          </div>
                        </div>
                        <div>
                          <Text type="secondary" style={{ fontSize: 12 }}>考点</Text>
                          <div style={{ 
                            fontSize: 12, 
                            lineHeight: 1.6,
                            background: '#fff0f6',
                            padding: 8,
                            borderRadius: 4
                          }} className="markdown-content">
                            {detailScenario.key_points ? (
                              <ReactMarkdown>{detailScenario.key_points}</ReactMarkdown>
                            ) : <Text type="secondary">未设置</Text>}
                          </div>
                        </div>
                        <div>
                          <Text type="secondary" style={{ fontSize: 12 }}>AI角色介绍</Text>
                          <div style={{ fontSize: 12, color: '#666', fontStyle: 'italic', lineHeight: 1.6 }} className="markdown-content">
                            {detailScenario.ai_partner_intro ? (
                              <ReactMarkdown>{detailScenario.ai_partner_intro}</ReactMarkdown>
                            ) : <Text type="secondary">未设置</Text>}
                          </div>
                        </div>
                        {/* 🆕 关联子能力显示 */}
                        <div style={{ marginTop: 8, borderTop: '1px dashed #d9d9d9', paddingTop: 8 }}>
                          <Text type="secondary" style={{ fontSize: 12 }}>关联子能力</Text>
                          <div style={{ marginTop: 4 }}>
                            {scenarioSubCapLinks.length > 0 ? (
                              <Space direction="vertical" size={2} style={{ width: '100%' }}>
                                {scenarioSubCapLinks.map((link, idx) => {
                                  const sub = subCapabilitiesForSelector.find(s => s.id === link.sub_capability_id);
                                  return (
                                    <div key={link.sub_capability_id} style={{ display: 'flex', alignItems: 'center' }}>
                                      <Tag color="blue" style={{ margin: 0, marginRight: 4 }}>{idx + 1}</Tag>
                                      <Text style={{ flex: 1, fontSize: 12 }}>{sub?.name || '未知'}</Text>
                                      <Tag color="geekblue">{link.weight}%</Tag>
                                    </div>
                                  );
                                })}
                                <div style={{ marginTop: 4 }}>
                                  {(() => {
                                    const count = scenarioSubCapLinks.length;
                                    const countOk = count >= 3 && count <= 5;
                                    return countOk ? (
                                      <Tag color="green">✓ 已关联 {count} 个子能力</Tag>
                                    ) : (
                                      <Tag color="orange">⚠ 已关联 {count} 个子能力（需 3-5 个）</Tag>
                                    );
                                  })()}
                                </div>
                              </Space>
                            ) : (
                              <Text type="secondary" style={{ fontSize: 12 }}>未设置（点击编辑配置）</Text>
                            )}
                          </div>
                        </div>
                        <div style={{ borderTop: '1px solid #f0f0f0', paddingTop: 8, marginTop: 4 }}>
                          <Text type="secondary" style={{ fontSize: 11 }}>
                            创建: {new Date(detailScenario.created_at).toLocaleString()}
                          </Text>
                          <br />
                          <Text type="secondary" style={{ fontSize: 11 }}>
                            更新: {new Date(detailScenario.updated_at).toLocaleString()}
                          </Text>
                        </div>
                      </Space>
                    ) : null}
                  </div>
                )}
              </Card>
            </Col>

            {/* 角色信息栏 */}
            <Col span={8}>
              <Card 
                title={<><UserOutlined /> 角色信息</>} 
                size="small"
                style={{ height: '100%' }}
                extra={
                  isCreateMode ? null : (
                    detailPartner ? (
                      partnerEditMode ? (
                        <Space size="small">
                          <Button size="small" onClick={handlePartnerCancelEdit}>取消</Button>
                          <Button size="small" type="primary" onClick={handlePartnerSave} loading={partnerSaving}>保存</Button>
                        </Space>
                      ) : (
                        <Button size="small" icon={<EditOutlined />} onClick={handlePartnerEdit}>编辑</Button>
                      )
                    ) : null
                  )
                }
              >
                {(detailPartner || isCreateMode) ? (
                  <div style={{ maxHeight: 650, overflow: 'auto' }}>
                    {(partnerEditMode && partnerEditData) ? (
                      /* 编辑模式 */
                      <Space direction="vertical" style={{ width: '100%' }} size="small">
                        <Row gutter={8}>
                          <Col span={8}>
                            <Text type="secondary" style={{ fontSize: 12 }}>姓名</Text>
                            <Input 
                              size="small"
                              value={partnerEditData.name || ''} 
                              onChange={(e) => setPartnerEditData({ ...partnerEditData, name: e.target.value })}
                            />
                          </Col>
                          <Col span={8}>
                            <Text type="secondary" style={{ fontSize: 12 }}>年龄</Text>
                            <InputNumber 
                              size="small"
                              style={{ width: '100%' }}
                              value={partnerEditData.age} 
                              onChange={(val) => setPartnerEditData({ ...partnerEditData, age: val || 0 })}
                            />
                          </Col>
                          <Col span={8}>
                            <Text type="secondary" style={{ fontSize: 12 }}>职位</Text>
                            <Input 
                              size="small"
                              value={partnerEditData.position || ''} 
                              onChange={(e) => setPartnerEditData({ ...partnerEditData, position: e.target.value })}
                            />
                          </Col>
                        </Row>
                        <Row gutter={8}>
                          <Col span={12}>
                            <Text type="secondary" style={{ fontSize: 12 }}>工龄</Text>
                            <Input 
                              size="small"
                              value={partnerEditData.career_length || ''} 
                              onChange={(e) => setPartnerEditData({ ...partnerEditData, career_length: e.target.value })}
                            />
                          </Col>
                          <Col span={12}>
                            <Text type="secondary" style={{ fontSize: 12 }}>司龄</Text>
                            <Input 
                              size="small"
                              value={partnerEditData.tenure || ''} 
                              onChange={(e) => setPartnerEditData({ ...partnerEditData, tenure: e.target.value })}
                            />
                          </Col>
                        </Row>
                        <div>
                          <Text type="secondary" style={{ fontSize: 12 }}>角色说明</Text>
                          <TextArea 
                            rows={2}
                            value={partnerEditData.bio || ''} 
                            onChange={(e) => setPartnerEditData({ ...partnerEditData, bio: e.target.value })}
                            style={{ fontSize: 12 }}
                          />
                        </div>
                        <div>
                          <Text type="secondary" style={{ fontSize: 12 }}>隐藏信息</Text>
                          <TextArea 
                            rows={2}
                            value={partnerEditData.hidden_info || ''} 
                            onChange={(e) => setPartnerEditData({ ...partnerEditData, hidden_info: e.target.value })}
                            style={{ fontSize: 12 }}
                          />
                        </div>
                        <div>
                          <Text type="secondary" style={{ fontSize: 12 }}>语言风格</Text>
                          <TextArea 
                            rows={2}
                            value={partnerEditData.verbal_language_styles || ''} 
                            onChange={(e) => setPartnerEditData({ ...partnerEditData, verbal_language_styles: e.target.value })}
                            style={{ fontSize: 12 }}
                          />
                        </div>
                        <div>
                          <Text type="secondary" style={{ fontSize: 12 }}>非语言表达风格</Text>
                          <TextArea 
                            rows={2}
                            value={partnerEditData.non_verbal_language_styles || ''} 
                            onChange={(e) => setPartnerEditData({ ...partnerEditData, non_verbal_language_styles: e.target.value })}
                            style={{ fontSize: 12 }}
                          />
                        </div>
                        <div>
                          <Text type="secondary" style={{ fontSize: 12 }}>开场白</Text>
                          <TextArea 
                            rows={2}
                            value={partnerEditData.first_line || ''} 
                            onChange={(e) => setPartnerEditData({ ...partnerEditData, first_line: e.target.value })}
                            style={{ fontSize: 12 }}
                          />
                        </div>
                      </Space>
                    ) : detailPartner ? (
                      /* 查看模式 */
                      <Space direction="vertical" style={{ width: '100%' }} size="small">
                        <div>
                          <Text type="secondary" style={{ fontSize: 12 }}>基本信息</Text>
                          <div style={{ fontSize: 13 }}>
                            <Text strong>{detailPartner.name}</Text>
                            <Text type="secondary" style={{ marginLeft: 8 }}>
                              {detailPartner.age}岁 · {detailPartner.position}
                            </Text>
                          </div>
                          <div style={{ fontSize: 12, color: '#666' }}>
                            工龄: {detailPartner.career_length} · 司龄: {detailPartner.tenure}
                          </div>
                        </div>
                        <div>
                          <Text type="secondary" style={{ fontSize: 12 }}>角色说明</Text>
                          <div style={{ 
                            background: '#f5f5f5', 
                            padding: 8, 
                            borderRadius: 4,
                            maxHeight: 120,
                            overflow: 'auto',
                            fontSize: 12,
                            lineHeight: 1.6,
                            whiteSpace: 'pre-wrap'
                          }}>
                            {detailPartner.bio}
                          </div>
                        </div>
                        <div>
                          <Text type="secondary" style={{ fontSize: 12 }}>隐藏信息</Text>
                          <div style={{ 
                            background: '#fff7e6', 
                            padding: 8, 
                            borderRadius: 4,
                            maxHeight: 120,
                            overflow: 'auto',
                            fontSize: 12,
                            lineHeight: 1.6,
                            whiteSpace: 'pre-wrap'
                          }}>
                            {detailPartner.hidden_info || <Text type="secondary">未设置</Text>}
                          </div>
                        </div>
                        <div>
                          <Text type="secondary" style={{ fontSize: 12 }}>语言风格</Text>
                          <div style={{ fontSize: 12, whiteSpace: 'pre-wrap', lineHeight: 1.6 }}>{detailPartner.verbal_language_styles || <Text type="secondary">未设置</Text>}</div>
                        </div>
                        <div>
                          <Text type="secondary" style={{ fontSize: 12 }}>非语言表达风格</Text>
                          <div style={{ fontSize: 12, whiteSpace: 'pre-wrap', lineHeight: 1.6 }}>{detailPartner.non_verbal_language_styles || <Text type="secondary">未设置</Text>}</div>
                        </div>
                        <div>
                          <Text type="secondary" style={{ fontSize: 12 }}>开场白</Text>
                          <div style={{ 
                            fontStyle: 'italic', 
                            fontSize: 12,
                            color: '#555',
                            background: '#f6ffed',
                            padding: 8,
                            borderRadius: 4,
                            whiteSpace: 'pre-wrap',
                            lineHeight: 1.6
                          }}>
                            "{detailPartner.first_line}"
                          </div>
                        </div>
                        {detailPartner.key_behaviours && detailPartner.key_behaviours.length > 0 && (
                          <div>
                            <Text type="secondary" style={{ fontSize: 12 }}>正向关键行为 ({detailPartner.key_behaviours.length})</Text>
                            <div style={{ fontSize: 11, color: '#666' }}>
                              {detailPartner.key_behaviours.map((kb: any) => kb.name).join('、')}
                            </div>
                          </div>
                        )}
                        {detailPartner.negative_behaviours && detailPartner.negative_behaviours.length > 0 && (
                          <div>
                            <Text type="secondary" style={{ fontSize: 12 }}>负向关键行为 ({detailPartner.negative_behaviours.length})</Text>
                            <div style={{ fontSize: 11, color: '#ff4d4f' }}>
                              {detailPartner.negative_behaviours.map((nb: any) => nb.name).join('、')}
                            </div>
                          </div>
                        )}
                      </Space>
                    ) : null}
                  </div>
                ) : (
                  <Text type="secondary">暂无角色信息</Text>
                )}
              </Card>
            </Col>

            {/* TMIP 模型栏 */}
            <Col span={8}>
              <Card 
                title={
                  <Space>
                    <RobotOutlined style={{ color: '#722ed1' }} />
                    <span>TMIP 模型</span>
                  </Space>
                }
                size="small"
                extra={
                  isCreateMode ? (
                    // 创建模式下不显示AI生成和保存按钮（TMIP会随场景一起创建）
                    <Text type="secondary" style={{ fontSize: 11 }}>创建场景后可配置</Text>
                  ) : (
                    <Space size="small">
                      <Button 
                        size="small" 
                        icon={<ThunderboltOutlined />}
                        onClick={tmiMode === 'numeric' ? handleGenerateNumericTMI : handleGenerateTMIP}
                        loading={tmiMode === 'numeric' ? numericTmiGenerating : tmipGenerating}
                        style={{ color: '#722ed1', borderColor: '#722ed1' }}
                      >
                        AI生成
                      </Button>
                      {tmiMode === 'semantic' && editingTmip && (
                        tmipEditMode ? (
                          <>
                            <Button size="small" onClick={handleTmipCancelEdit}>取消</Button>
                            <Button size="small" type="primary" onClick={handleSaveTMIP} loading={tmipSaving}>保存</Button>
                          </>
                        ) : (
                          <>
                            <Button size="small" icon={<EditOutlined />} onClick={handleTmipEdit}>编辑</Button>
                            <Button size="small" type="primary" onClick={handleSaveTMIP} loading={tmipSaving}>保存</Button>
                          </>
                        )
                      )}
                    </Space>
                  )
                }
              >
                <div style={{ maxHeight: 600, overflow: 'auto' }}>
                  {/* TMI 模式切换器 */}
                  <div style={{ marginBottom: 12, padding: '8px 12px', background: '#fafafa', borderRadius: 4 }}>
                    <Space>
                      <Text style={{ fontSize: 12 }}>模式：</Text>
                      <Select
                        size="small"
                        value={tmiMode}
                        onChange={(value: TMIMode) => {
                          setTmiMode(value);
                          // 切换模式时，初始化对应的配置
                          if (value === 'numeric' && !editingNumericTmi) {
                            setEditingNumericTmi({
                              trust: { definition: '', initial_score: 3, increase_direction: '', decrease_direction: '', score_5_criteria: '', score_1_criteria: '' },
                              mindset: { definition: '', initial_score: 3, increase_direction: '', decrease_direction: '', score_5_criteria: '', score_1_criteria: '' },
                              interest: { definition: '', initial_score: 3, increase_direction: '', decrease_direction: '', score_5_criteria: '', score_1_criteria: '' }
                            });
                          }
                        }}
                        style={{ width: 120 }}
                        options={[
                          { value: 'semantic', label: '语义标签式' },
                          { value: 'numeric', label: '数值式' }
                        ]}
                        disabled={isCreateMode}
                      />
                    </Space>
                  </div>
                  
                  {/* 数值式 TMI 配置界面 */}
                  {tmiMode === 'numeric' ? (
                    <div>
                      {(['trust', 'mindset', 'interest'] as const).map((dim) => (
                        <Card 
                          key={dim} 
                          size="small" 
                          title={<Tag color="purple">{dim.toUpperCase()}</Tag>}
                          style={{ marginBottom: 12 }}
                        >
                          <Space direction="vertical" style={{ width: '100%' }} size="small">
                            <div>
                              <Text style={{ fontSize: 11, fontWeight: 500, color: '#722ed1' }}>定义（该维度在本场景的含义）：</Text>
                              <Input.TextArea
                                size="small"
                                rows={2}
                                placeholder={`描述 ${dim.toUpperCase()} 在本场景中代表什么`}
                                value={editingNumericTmi?.[dim]?.definition || ''}
                                onChange={(e) => {
                                  setEditingNumericTmi(prev => prev ? {
                                    ...prev,
                                    [dim]: { ...prev[dim], definition: e.target.value }
                                  } : null);
                                }}
                                style={{ marginTop: 4 }}
                              />
                            </div>
                            <div>
                              <Text style={{ fontSize: 11 }}>初始分值 (1-5)：</Text>
                              <Select
                                size="small"
                                value={editingNumericTmi?.[dim]?.initial_score || 3}
                                onChange={(value) => {
                                  setEditingNumericTmi(prev => prev ? {
                                    ...prev,
                                    [dim]: { ...prev[dim], initial_score: value }
                                  } : null);
                                }}
                                style={{ width: 60, marginLeft: 8 }}
                                options={[1, 2, 3, 4, 5].map(n => ({ value: n, label: n }))}
                              />
                            </div>
                            <div>
                              <Text style={{ fontSize: 11 }}>加分方向：</Text>
                              <Input
                                size="small"
                                placeholder="描述什么情况下加分"
                                value={editingNumericTmi?.[dim]?.increase_direction || ''}
                                onChange={(e) => {
                                  setEditingNumericTmi(prev => prev ? {
                                    ...prev,
                                    [dim]: { ...prev[dim], increase_direction: e.target.value }
                                  } : null);
                                }}
                                style={{ marginTop: 4 }}
                              />
                            </div>
                            <div>
                              <Text style={{ fontSize: 11 }}>减分方向：</Text>
                              <Input
                                size="small"
                                placeholder="描述什么情况下减分"
                                value={editingNumericTmi?.[dim]?.decrease_direction || ''}
                                onChange={(e) => {
                                  setEditingNumericTmi(prev => prev ? {
                                    ...prev,
                                    [dim]: { ...prev[dim], decrease_direction: e.target.value }
                                  } : null);
                                }}
                                style={{ marginTop: 4 }}
                              />
                            </div>
                            <div>
                              <Text style={{ fontSize: 11 }}>满分标准 (5分)：</Text>
                              <Input
                                size="small"
                                placeholder="达到什么状态算5分"
                                value={editingNumericTmi?.[dim]?.score_5_criteria || ''}
                                onChange={(e) => {
                                  setEditingNumericTmi(prev => prev ? {
                                    ...prev,
                                    [dim]: { ...prev[dim], score_5_criteria: e.target.value }
                                  } : null);
                                }}
                                style={{ marginTop: 4 }}
                              />
                            </div>
                            <div>
                              <Text style={{ fontSize: 11 }}>1分标准：</Text>
                              <Input
                                size="small"
                                placeholder="达到什么状态算1分"
                                value={editingNumericTmi?.[dim]?.score_1_criteria || ''}
                                onChange={(e) => {
                                  setEditingNumericTmi(prev => prev ? {
                                    ...prev,
                                    [dim]: { ...prev[dim], score_1_criteria: e.target.value }
                                  } : null);
                                }}
                                style={{ marginTop: 4 }}
                              />
                            </div>
                          </Space>
                        </Card>
                      ))}
                      {!isCreateMode && (
                        <Space style={{ marginTop: 8 }}>
                          <Button 
                            size="small" 
                            icon={<ThunderboltOutlined />}
                            onClick={handleGenerateNumericTMI}
                            loading={numericTmiGenerating}
                            style={{ color: '#722ed1', borderColor: '#722ed1' }}
                          >
                            AI 生成
                          </Button>
                          <Button 
                            type="primary" 
                            size="small" 
                            onClick={async () => {
                              if (!detailScenario || !editingNumericTmi) return;
                              try {
                                setTmipSaving(true);
                                await manasimApi.scenarios.update(detailScenario.id, {
                                  tmi_mode: 'numeric',
                                  numeric_tmi_definition: editingNumericTmi
                                });
                                message.success('数值式 TMI 配置保存成功');
                                // 刷新场景详情
                                const response = await manasimApi.scenarios.getById(detailScenario.id);
                                const { scenario } = response.data?.data || {};
                                setDetailScenario(scenario);
                                setTmiMode(scenario?.tmi_mode || 'semantic');
                                setEditingNumericTmi(scenario?.numeric_tmi_definition || null);
                              } catch (error) {
                                message.error('保存失败');
                              } finally {
                                setTmipSaving(false);
                              }
                            }}
                            loading={tmipSaving}
                          >
                            保存配置
                          </Button>
                        </Space>
                      )}
                    </div>
                  ) : (
                    /* 语义标签式 TMI 配置界面（原有逻辑） */
                    editingTmip ? (
                    <Space direction="vertical" style={{ width: '100%' }} size="small">
                      <Collapse defaultActiveKey={['dimensions', 'postures', 'initial_state']} size="small">
                        {/* 心理维度 */}
                        <Collapse.Panel 
                          header={<span style={{ fontWeight: 500 }}>心理维度 ({Object.keys(editingTmip).filter(k => !['posture_patterns', 'initial_state'].includes(k)).length})</span>} 
                          key="dimensions"
                        >
                          {Object.entries(editingTmip)
                            .filter(([key]) => !['posture_patterns', 'initial_state'].includes(key))
                            .map(([dimKey, dim]: [string, any]) => (
                              <div key={dimKey} style={{ marginBottom: 12, borderBottom: '1px solid #e8e8e8', paddingBottom: 8 }}>
                                <div style={{ marginBottom: 6 }}>
                                  <Tag color="purple" style={{ fontSize: 12 }}>{dimKey.toUpperCase()}</Tag>
                                  {tmipEditMode ? (
                                    <Input 
                                      size="small"
                                      value={dim.definition || ''} 
                                      onChange={(e) => updateTmipDimDefinition(dimKey, e.target.value)}
                                      placeholder="维度定义"
                                      style={{ marginTop: 4 }}
                                    />
                                  ) : (
                                    <Text type="secondary" style={{ fontSize: 12 }}>{dim.definition}</Text>
                                  )}
                                </div>
                                <div style={{ paddingLeft: 8 }}>
                                  {dim.levels?.map((lv: any, i: number) => (
                                    <div key={i} style={{ marginBottom: 6, fontSize: 12 }}>
                                      {tmipEditMode ? (
                                        <div style={{ display: 'flex', gap: 4, alignItems: 'flex-start', marginBottom: 4 }}>
                                          <Input 
                                            size="small"
                                            value={lv.label || ''} 
                                            onChange={(e) => updateTmipLevel(dimKey, i, 'label', e.target.value)}
                                            placeholder="标签"
                                            style={{ width: 80 }}
                                          />
                                          <Input 
                                            size="small"
                                            value={lv.description || ''} 
                                            onChange={(e) => updateTmipLevel(dimKey, i, 'description', e.target.value)}
                                            placeholder="描述"
                                            style={{ flex: 1 }}
                                          />
                                          <Button 
                                            size="small" 
                                            type="text" 
                                            danger 
                                            icon={<MinusCircleOutlined />}
                                            onClick={() => removeTmipLevel(dimKey, i)}
                                          />
                                        </div>
                                      ) : (
                                        <>
                                          <Text code style={{ fontSize: 11, marginRight: 6 }}>{lv.label}</Text>
                                          <Text style={{ fontSize: 12 }}>{lv.description}</Text>
                                        </>
                                      )}
                                      {tmipEditMode ? (
                                        <Input 
                                          size="small"
                                          value={(lv.typical_triggers || []).join('；')} 
                                          onChange={(e) => updateTmipLevel(dimKey, i, 'typical_triggers', e.target.value.split('；').filter(Boolean))}
                                          placeholder="触发条件（用 ； 分隔）"
                                          style={{ marginLeft: tmipEditMode ? 0 : 84, marginTop: 2 }}
                                        />
                                      ) : lv.typical_triggers?.length > 0 && (
                                        <div style={{ paddingLeft: 12, color: '#666', fontSize: 11, marginTop: 2 }}>
                                          <Text type="secondary">触发:</Text> {lv.typical_triggers.join('；')}
                                        </div>
                                      )}
                                    </div>
                                  ))}
                                  {tmipEditMode && (
                                    <Button 
                                      type="dashed" 
                                      size="small" 
                                      icon={<PlusOutlined />}
                                      onClick={() => addTmipLevel(dimKey)}
                                      style={{ width: '100%', marginTop: 4 }}
                                    >
                                      添加级别
                                    </Button>
                                  )}
                                </div>
                              </div>
                            ))}
                        </Collapse.Panel>
                        
                        {/* 姿态模式 */}
                        <Collapse.Panel 
                          header={<span style={{ fontWeight: 500 }}>姿态模式 ({editingTmip.posture_patterns?.patterns?.length || 0})</span>} 
                          key="postures"
                        >
                          {editingTmip.posture_patterns?.patterns?.map((p: any, idx: number) => (
                            <div key={idx} style={{ marginBottom: 8, borderBottom: '1px solid #e8e8e8', paddingBottom: 6 }}>
                              {tmipEditMode ? (
                                <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                                  <div style={{ display: 'flex', gap: 4 }}>
                                    <Input 
                                      size="small"
                                      value={p.name || ''} 
                                      onChange={(e) => updateTmipPosture(idx, 'name', e.target.value)}
                                      placeholder="姿态名称"
                                      style={{ width: 120 }}
                                    />
                                    <Button 
                                      size="small" 
                                      type="text" 
                                      danger 
                                      icon={<MinusCircleOutlined />}
                                      onClick={() => removeTmipPosture(idx)}
                                    />
                                  </div>
                                  <Input 
                                    size="small"
                                    value={p.tmi_context || ''} 
                                    onChange={(e) => updateTmipPosture(idx, 'tmi_context', e.target.value)}
                                    placeholder="TMI状态条件"
                                  />
                                  <TextArea 
                                    rows={2}
                                    value={p.behavior_guide || ''} 
                                    onChange={(e) => updateTmipPosture(idx, 'behavior_guide', e.target.value)}
                                    placeholder="行为表现"
                                    style={{ fontSize: 12 }}
                                  />
                                </div>
                              ) : (
                                <>
                                  <Tag color="blue" style={{ fontSize: 12, marginBottom: 4 }}>{p.name}</Tag>
                                  <div style={{ paddingLeft: 8, fontSize: 12 }}>
                                    <div style={{ marginBottom: 2 }}><Text type="secondary">TMI状态:</Text> {p.tmi_context}</div>
                                    <div><Text type="secondary">行为表现:</Text> {p.behavior_guide}</div>
                                  </div>
                                </>
                              )}
                            </div>
                          ))}
                          {tmipEditMode && (
                            <Button 
                              type="dashed" 
                              size="small" 
                              icon={<PlusOutlined />}
                              onClick={addTmipPosture}
                              style={{ width: '100%', marginTop: 4 }}
                            >
                              添加姿态
                            </Button>
                          )}
                        </Collapse.Panel>
                        
                        {/* 初始状态 */}
                        {editingTmip.initial_state && (
                          <Collapse.Panel 
                            header={<span style={{ fontWeight: 500, color: '#fa541c' }}>初始状态</span>} 
                            key="initial_state"
                          >
                            <div style={{ fontSize: 12 }}>
                              {Object.entries(editingTmip)
                                .filter(([key]) => !['posture_patterns', 'initial_state'].includes(key))
                                .map(([dimKey]) => (
                                  <div key={dimKey} style={{ marginBottom: 6, display: 'flex', alignItems: 'center', gap: 8 }}>
                                    <Tag color="purple" style={{ margin: 0 }}>{dimKey.charAt(0).toUpperCase() + dimKey.slice(1)}</Tag>
                                    {tmipEditMode ? (
                                      <Select
                                        size="small"
                                        style={{ width: 180 }}
                                        value={editingTmip.initial_state?.[dimKey] || ''}
                                        onChange={(val) => updateTmipInitialState(dimKey, val)}
                                        options={getDimensionLevelOptions(dimKey)}
                                        placeholder="选择初始级别"
                                      />
                                    ) : (
                                      <Text code>{editingTmip.initial_state?.[dimKey]}</Text>
                                    )}
                                  </div>
                                ))}
                            </div>
                          </Collapse.Panel>
                        )}
                      </Collapse>
                    </Space>
                  ) : (
                    <div style={{ textAlign: 'center', padding: 20 }}>
                      {isCreateMode ? (
                        <>
                          <Text type="secondary">TMIP 模型可在场景创建后配置</Text>
                          <br />
                          <Text type="secondary" style={{ fontSize: 11 }}>
                            先填写场景和角色信息，创建场景后再使用 AI 生成 TMIP
                          </Text>
                        </>
                      ) : (
                        <>
                          <Text type="secondary">暂未配置 TMIP 模型</Text>
                          <br />
                          <Button type="link" onClick={handleGenerateTMIP} loading={tmipGenerating}>
                            点击 AI 生成
                          </Button>
                        </>
                      )}
                    </div>
                  )
                  )}
                </div>
              </Card>
            </Col>
          </Row>
        )}

        {/* Eval 配置区域 - 仅在非创建模式下显示 */}
        {!isCreateMode && detailScenario && (
            <Card 
              title={<><BarChartOutlined /> Eval 配置（AI 下属行为评估）</>}
              size="small"
              style={{ marginTop: 16 }}
              extra={
                <Space>
                  <Button 
                    size="small" 
                    onClick={handleAddPresetEvals}
                    loading={evalsLoading}
                  >
                    添加预置模板
                  </Button>
                  <Button 
                    size="small" 
                    type="primary"
                    icon={<PlusOutlined />}
                    onClick={() => {
                      setEditingEval({
                        id: '',
                        scenario_id: detailScenario.id,
                        name: '',
                        description: null,
                        prompt_template: '',
                        sort_order: scenarioEvals.length,
                        is_active: true,
                        created_at: '',
                        updated_at: ''
                      });
                      setEvalEditMode(true);
                    }}
                  >
                    新建 Eval
                  </Button>
                </Space>
              }
            >
              {evalsLoading ? (
                <div style={{ textAlign: 'center', padding: 20 }}>
                  <Spin />
                </div>
              ) : (
                <>
                  {/* Eval 编辑表单 */}
                  {evalEditMode && editingEval && (
                    <Card 
                      size="small" 
                      style={{ marginBottom: 16, background: '#fafafa' }}
                      title={editingEval.id ? '编辑 Eval' : '新建 Eval'}
                    >
                      <Space direction="vertical" style={{ width: '100%' }} size="small">
                        <div>
                          <Text type="secondary" style={{ fontSize: 12 }}>名称 *</Text>
                          <Input
                            size="small"
                            value={editingEval.name}
                            onChange={(e) => setEditingEval({ ...editingEval, name: e.target.value })}
                            placeholder="例如：对话自然度"
                          />
                        </div>
                        <div>
                          <Text type="secondary" style={{ fontSize: 12 }}>描述</Text>
                          <Input
                            size="small"
                            value={editingEval.description || ''}
                            onChange={(e) => setEditingEval({ ...editingEval, description: e.target.value })}
                            placeholder="简短描述这个 Eval 的目的"
                          />
                        </div>
                        <div>
                          <Text type="secondary" style={{ fontSize: 12 }}>
                            提示词模板 *{' '}
                            <Tooltip title="可用变量：{{dialog_history}}, {{background}}, {{learner_goal}}, {{key_points}}, {{final_tmi_state}}, {{first_line}}">
                              <Tag color="blue" style={{ cursor: 'help' }}>查看可用变量</Tag>
                            </Tooltip>
                          </Text>
                          <TextArea
                            rows={8}
                            value={editingEval.prompt_template}
                            onChange={(e) => setEditingEval({ ...editingEval, prompt_template: e.target.value })}
                            placeholder="输入提示词模板..."
                            style={{ fontSize: 12, fontFamily: 'monospace' }}
                          />
                        </div>
                        <div style={{ textAlign: 'right' }}>
                          <Space>
                            <Button size="small" onClick={() => {
                              setEditingEval(null);
                              setEvalEditMode(false);
                            }}>
                              取消
                            </Button>
                            <Button 
                              size="small" 
                              type="primary" 
                              onClick={handleSaveEval}
                              loading={evalSaving}
                              disabled={!editingEval.name || !editingEval.prompt_template}
                            >
                              保存
                            </Button>
                          </Space>
                        </div>
                      </Space>
                    </Card>
                  )}

                  {/* Eval 列表 */}
                  {scenarioEvals.length === 0 && !evalEditMode ? (
                    <div style={{ textAlign: 'center', padding: 20, color: '#999' }}>
                      暂无 Eval 配置，点击「添加预置模板」快速添加，或「新建 Eval」自定义
                    </div>
                  ) : (
                    <div style={{ maxHeight: 300, overflow: 'auto' }}>
                      {scenarioEvals.map((eval_) => (
                        <Card 
                          key={eval_.id} 
                          size="small" 
                          style={{ marginBottom: 8 }}
                          bodyStyle={{ padding: '8px 12px' }}
                        >
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                            <div style={{ flex: 1 }}>
                              <Space>
                                <Text strong>{eval_.name}</Text>
                                <Switch 
                                  size="small"
                                  checked={eval_.is_active}
                                  onChange={() => handleToggleEvalActive(eval_)}
                                  checkedChildren="启用"
                                  unCheckedChildren="禁用"
                                />
                              </Space>
                              {eval_.description && (
                                <div style={{ fontSize: 12, color: '#666', marginTop: 4 }}>
                                  {eval_.description}
                                </div>
                              )}
                            </div>
                            <Space size="small">
                              <Button 
                                size="small" 
                                icon={<EditOutlined />}
                                onClick={() => {
                                  setEditingEval(eval_);
                                  setEvalEditMode(true);
                                }}
                              />
                              <Popconfirm
                                title="确定删除这个 Eval？"
                                onConfirm={() => handleDeleteEval(eval_.id)}
                              >
                                <Button size="small" icon={<DeleteOutlined />} danger />
                              </Popconfirm>
                            </Space>
                          </div>
                        </Card>
                      ))}
                    </div>
                  )}
                </>
              )}
            </Card>
          )}
      </Modal>
    </>
  );
};

// ============================================================================
// 提示词管理 Tab
// ============================================================================

// 变量列表（包含中文描述）
const EDITOR_VARIABLES: { category: string; variables: { name: string; label: string }[] }[] = [
  {
    category: '角色信息',
    variables: [
      { name: 'name', label: '姓名' },
      { name: 'age', label: '年龄' },
      { name: 'position', label: '职位' },
      { name: 'bio', label: '角色说明' },
      { name: 'hidden_info', label: '隐藏信息' },
      { name: 'career_length', label: '工龄' },
      { name: 'tenure', label: '司龄' },
      { name: 'first_line', label: '开场白' },
      { name: 'verbal_language_styles', label: '语言风格' },
      { name: 'non_verbal_language_styles', label: '非语言风格' },
    ]
  },
  {
    category: '场景信息',
    variables: [
      { name: 'task_title', label: '场景标题' },
      { name: 'scenario_background', label: '背景(给学员)' },
      { name: 'background', label: '背景(别名)' },
      { name: 'background_thirdperson', label: '背景(给AI)' },
      { name: 'learner_goal', label: '学员目标' },
      { name: 'key_strategies', label: '关键策略' },
      { name: 'key_points', label: '考点' },
      { name: 'ai_partner_intro', label: '角色简介' },
    ]
  },
  {
    category: 'TMI 状态（语义式）',
    variables: [
      { name: 'current_tmi_state', label: 'TMI状态JSON' },
      { name: 'current_posture', label: '当前姿态' },
      { name: 'behavior_guide', label: '行为指导' },
      { name: 'history_info', label: '提取的信息' },
      { name: 'available_postures', label: '可用姿态列表' },
      { name: 'posture_patterns', label: '姿态定义' },
      { name: 'tmi_definition', label: 'TMI模型定义' },
    ]
  },
  {
    category: '数值式 TMI - 分值',
    variables: [
      { name: 'trust_score', label: 'Trust分值' },
      { name: 'mindset_score', label: 'Mindset分值' },
      { name: 'interest_score', label: 'Interest分值' },
    ]
  },
  {
    category: '数值式 TMI - 本轮变化原因（Manager用）',
    variables: [
      { name: 'trust_reason', label: 'Trust本轮变化原因' },
      { name: 'mindset_reason', label: 'Mindset本轮变化原因' },
      { name: 'interest_reason', label: 'Interest本轮变化原因' },
    ]
  },
  {
    category: '数值式 TMI - 上轮变化原因（Facilitator用）',
    variables: [
      { name: 'last_trust_reason', label: 'Trust上轮变化原因' },
      { name: 'last_mindset_reason', label: 'Mindset上轮变化原因' },
      { name: 'last_interest_reason', label: 'Interest上轮变化原因' },
    ]
  },
  {
    category: '数值式 TMI - Trust',
    variables: [
      { name: 'trust_definition', label: 'Trust定义' },
      { name: 'trust_increase_direction', label: 'Trust加分方向' },
      { name: 'trust_decrease_direction', label: 'Trust减分方向' },
      { name: 'trust_score_5_criteria', label: 'Trust满分标准' },
      { name: 'trust_score_1_criteria', label: 'Trust1分标准' },
    ]
  },
  {
    category: '数值式 TMI - Mindset',
    variables: [
      { name: 'mindset_definition', label: 'Mindset定义' },
      { name: 'mindset_increase_direction', label: 'Mindset加分方向' },
      { name: 'mindset_decrease_direction', label: 'Mindset减分方向' },
      { name: 'mindset_score_5_criteria', label: 'Mindset满分标准' },
      { name: 'mindset_score_1_criteria', label: 'Mindset1分标准' },
    ]
  },
  {
    category: '数值式 TMI - Interest',
    variables: [
      { name: 'interest_definition', label: 'Interest定义' },
      { name: 'interest_increase_direction', label: 'Interest加分方向' },
      { name: 'interest_decrease_direction', label: 'Interest减分方向' },
      { name: 'interest_score_5_criteria', label: 'Interest满分标准' },
      { name: 'interest_score_1_criteria', label: 'Interest1分标准' },
    ]
  },
  {
    category: '对话信息',
    variables: [
      { name: 'dialog_history', label: '对话历史' },
      { name: 'learner_last_message', label: '学员最后发言' },
    ]
  },
  {
    category: '初始/行为',
    variables: [
      { name: 'initial_status', label: '初始状态JSON' },
      { name: 'initial_emotional_state', label: '初始情绪' },
      { name: 'key_behaviours', label: '正向行为' },
      { name: 'negative_behaviours', label: '负向行为' },
    ]
  },
  {
    category: '评估报告',
    variables: [
      { name: 'sub_capabilities_list', label: '子能力列表' },
      { name: 'sub_capabilities_with_criteria', label: '子能力评分标准' },
      { name: 'analysis_summaries', label: '能力分析结果(系统生成)' },
    ]
  },
  {
    category: '其他',
    variables: [
      { name: 'cognitive_state', label: '认知状态(V1)' },
      { name: 'triggered_reaction', label: '触发反应(V1)' },
      { name: 'user_input', label: '用户输入' },
    ]
  }
];

const PromptManagement: React.FC = () => {
  const [prompts, setPrompts] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [editModalVisible, setEditModalVisible] = useState(false);
  const [editingPrompt, setEditingPrompt] = useState<any>(null);
  const [templateContent, setTemplateContent] = useState('');  // 实时跟踪模板内容
  const [form] = Form.useForm();
  const textAreaRef = useRef<any>(null);
  const cursorPosRef = useRef<{ start: number; end: number }>({ start: 0, end: 0 });  // 记住光标位置
  const scrollPosRef = useRef<number>(0);  // 记住滚动位置

  // 语言切换相关状态
  const [activeLanguage, setActiveLanguage] = useState<'zh' | 'en'>('zh');
  const [languageLoading, setLanguageLoading] = useState(false);

  // 从模板内容中提取已使用的变量
  const getUsedVariables = (template: string): Set<string> => {
    const regex = /\{\{(\w+)\}\}/g;
    const used = new Set<string>();
    let match;
    while ((match = regex.exec(template)) !== null) {
      used.add(match[1]);
    }
    return used;
  };

  // 当前模板中已使用的变量
  const usedVariables = getUsedVariables(templateContent);

  // 加载系统设置（获取当前语言）
  const loadSettings = async () => {
    try {
      const hostname = window.location.hostname;
      const response = await fetch(`http://${hostname}:3001/api/settings`);
      const result = await response.json();
      if (result.data?.active_manasim_language) {
        setActiveLanguage(result.data.active_manasim_language);
      }
    } catch (error) {
      console.error('加载语言设置失败:', error);
    }
  };

  const loadPrompts = async () => {
    try {
      setLoading(true);
      const response = await manasimApi.prompts.getAll();
      const allPrompts = response.data?.data || [];
      // 根据当前语言过滤提示词
      const filteredPrompts = allPrompts.filter((p: any) => 
        (p.language || 'zh') === activeLanguage
      );
      setPrompts(filteredPrompts);
    } catch (error) {
      message.error('加载提示词列表失败');
    } finally {
      setLoading(false);
    }
  };

  // 切换语言
  const handleLanguageChange = async (checked: boolean) => {
    const newLanguage = checked ? 'en' : 'zh';
    setLanguageLoading(true);
    try {
      const hostname = window.location.hostname;
      await fetch(`http://${hostname}:3001/api/settings`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ active_manasim_language: newLanguage })
      });
      setActiveLanguage(newLanguage);
      message.success(`已切换到${newLanguage === 'zh' ? '中文' : 'English'}提示词`);
    } catch (error) {
      message.error('切换语言失败');
    } finally {
      setLanguageLoading(false);
    }
  };

  useEffect(() => {
    loadSettings();
  }, []);

  useEffect(() => {
    loadPrompts();
  }, [activeLanguage]);

  // 导出所有提示词
  const handleExportPrompts = async () => {
    try {
      const res = await promptApi.export();
      if (res.data.success) {
        const blob = new Blob([JSON.stringify(res.data.data, null, 2)], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `manasim_prompts_${new Date().toISOString().split('T')[0]}.json`;
        a.click();
        URL.revokeObjectURL(url);
        message.success(`已导出 ${res.data.data.length} 个提示词`);
      }
    } catch (error) {
      message.error('导出失败');
    }
  };

  // 导入提示词
  const handleImportPrompts = (file: File) => {
    const reader = new FileReader();
    reader.onload = async (e) => {
      try {
        const data = JSON.parse(e.target?.result as string);
        if (!Array.isArray(data)) {
          message.error('无效的导入文件格式');
          return;
        }
        const res = await promptApi.import(data);
        if (res.data.success) {
          message.success(`导入完成：新增 ${res.data.imported} 个，更新 ${res.data.updated} 个`);
          loadPrompts();
        }
      } catch (error) {
        message.error('导入失败，请检查文件格式');
      }
    };
    reader.readAsText(file);
    return false;
  };

  const handleEditPrompt = (prompt: any) => {
    setEditingPrompt(prompt);
    const template = prompt.template || '';
    setTemplateContent(template);  // 初始化模板内容
    // 初始化光标位置到末尾
    cursorPosRef.current = { start: template.length, end: template.length };
    form.setFieldsValue({
      template: prompt.template,
      user_message_template: prompt.user_message_template || '',  // 🆕 加载 User Message 模板
      variables: prompt.variables?.join(', ')
    });
    setEditModalVisible(true);
  };

  const handleSavePrompt = async (values: any) => {
    try {
      const variables = values.variables
        ? values.variables.split(',').map((v: string) => v.trim()).filter(Boolean)
        : editingPrompt.variables;

      // 🆕 构建更新数据，包含 user_message_template
      const updateData: any = {
        template: values.template,
        variables
      };
      
      // 仅对 diagnosis 类型保存 user_message_template
      if (editingPrompt.prompt_type === 'diagnosis' && values.user_message_template !== undefined) {
        updateData.user_message_template = values.user_message_template || null;
      }

      await manasimApi.prompts.update(editingPrompt.id, updateData);
      message.success('提示词更新成功');
      setEditModalVisible(false);
      loadPrompts();
    } catch (error: any) {
      message.error(error.response?.data?.message || '更新失败');
    }
  };

  const handleDeletePrompt = async (id: string) => {
    try {
      await manasimApi.prompts.delete(id);
      message.success('提示词删除成功');
      loadPrompts();
    } catch (error: any) {
      message.error(error.response?.data?.message || '删除失败');
    }
  };

  // 移动排序
  const handleMovePrompt = async (index: number, direction: 'up' | 'down') => {
    const newIndex = direction === 'up' ? index - 1 : index + 1;
    if (newIndex < 0 || newIndex >= prompts.length) return;

    const newPrompts = [...prompts];
    [newPrompts[index], newPrompts[newIndex]] = [newPrompts[newIndex], newPrompts[index]];
    
    // 更新排序
    const items = newPrompts.map((p, i) => ({ id: p.id, sort_order: i + 1 }));
    try {
      await manasimApi.prompts.updateSort(items);
      setPrompts(newPrompts);
    } catch (error: any) {
      message.error('排序更新失败');
    }
  };

  // 在光标位置插入变量
  const insertVariable = (varName: string, label: string) => {
    const textArea = textAreaRef.current?.resizableTextArea?.textArea;
    if (!textArea) {
      message.warning('无法获取编辑器引用');
      return;
    }

    const currentValue = form.getFieldValue('template') || '';
    // 使用记住的光标位置（因为点击右侧时编辑器已经失去焦点）
    const start = cursorPosRef.current.start;
    const end = cursorPosRef.current.end;
    const insertText = `{{${varName}}}`;
    
    // 在光标位置插入变量
    const newValue = currentValue.substring(0, start) + insertText + currentValue.substring(end);
    form.setFieldsValue({ template: newValue });
    setTemplateContent(newValue);  // 更新状态以刷新已使用标记
    
    // 更新记住的光标位置
    const newCursorPos = start + insertText.length;
    cursorPosRef.current = { start: newCursorPos, end: newCursorPos };
    
    // 使用记住的滚动位置
    const savedScrollTop = scrollPosRef.current;
    
    // 恢复焦点、光标位置和滚动位置
    setTimeout(() => {
      textArea.focus({ preventScroll: true });  // 阻止自动滚动
      textArea.setSelectionRange(newCursorPos, newCursorPos);
      textArea.scrollTop = savedScrollTop;  // 恢复滚动位置
    }, 50);
    
    message.success(`已插入「${label}」`);
  };

  const getPromptTypeLabel = (type: string) => {
    const labels: Record<string, { text: string; color: string }> = {
      info_extractor: { text: '信息提取器', color: 'blue' },
      behavior_driver: { text: '行为驱动器', color: 'green' },
      trust_tracker: { text: '信任度追踪器', color: 'orange' },
      manager: { text: 'Manager（下属）', color: 'purple' },
      manager_v3: { text: 'Manager V3', color: 'purple' },
      scenario_to_tmip: { text: '场景→TMIP', color: 'magenta' }
    };
    return labels[type] || { text: type, color: 'default' };
  };

  const columns = [
    {
      title: '排序',
      key: 'sort',
      width: 80,
      render: (_: any, record: any, index: number) => (
        <Space size={4}>
          <Button
            type="text"
            size="small"
            icon={<UpOutlined />}
            disabled={index === 0}
            onClick={() => handleMovePrompt(index, 'up')}
          />
          <Button
            type="text"
            size="small"
            icon={<DownOutlined />}
            disabled={index === prompts.length - 1}
            onClick={() => handleMovePrompt(index, 'down')}
          />
        </Space>
      )
    },
    {
      title: '名称',
      dataIndex: 'name',
      key: 'name',
      width: 150
    },
    {
      title: '类型',
      dataIndex: 'prompt_type',
      key: 'prompt_type',
      width: 150,
      render: (type: string) => {
        const { text, color } = getPromptTypeLabel(type);
        return <Tag color={color}>{text}</Tag>;
      }
    },
    {
      title: '变量',
      dataIndex: 'variables',
      key: 'variables',
      render: (vars: string[]) => (
        <Space wrap>
          {vars?.slice(0, 3).map((v: string) => (
            <Tag key={v} color="cyan">{`{{${v}}}`}</Tag>
          ))}
          {vars?.length > 3 && <Tag>+{vars.length - 3}</Tag>}
        </Space>
      )
    },
    {
      title: '状态',
      dataIndex: 'is_active',
      key: 'is_active',
      width: 80,
      render: (active: boolean) => (
        <Tag color={active ? 'green' : 'default'}>{active ? '激活' : '停用'}</Tag>
      )
    },
    {
      title: '操作',
      key: 'action',
      width: 150,
      render: (_: any, record: any) => (
        <Space>
          <Button 
            icon={<EditOutlined />} 
            size="small"
            onClick={() => handleEditPrompt(record)}
          >
            编辑
          </Button>
          <Popconfirm
            title="确定要删除这个提示词吗？"
            description="删除后无法恢复，请谨慎操作"
            onConfirm={() => handleDeletePrompt(record.id)}
            okText="确定删除"
            cancelText="取消"
            okButtonProps={{ danger: true }}
          >
            <Button 
              icon={<DeleteOutlined />} 
              size="small"
              danger
            >
              删除
            </Button>
          </Popconfirm>
        </Space>
      )
    }
  ];

  return (
    <>
      <Card 
        title={
          <Space>
            <span>提示词管理</span>
            <Tag color={activeLanguage === 'zh' ? 'blue' : 'green'}>
              {activeLanguage === 'zh' ? '中文' : 'English'}
            </Tag>
          </Space>
        }
        extra={
          <Space size="middle">
            {/* 语言切换 Toggle */}
          <Space>
              <span style={{ color: activeLanguage === 'zh' ? '#1890ff' : '#999' }}>中文</span>
              <Switch
                checked={activeLanguage === 'en'}
                onChange={handleLanguageChange}
                loading={languageLoading}
                checkedChildren="EN"
                unCheckedChildren="中"
              />
              <span style={{ color: activeLanguage === 'en' ? '#52c41a' : '#999' }}>English</span>
            </Space>
            <div style={{ width: 1, height: 24, background: '#e8e8e8' }} />
            <Button icon={<DownloadOutlined />} onClick={handleExportPrompts}>
              导出
            </Button>
            <Upload 
              accept=".json" 
              showUploadList={false} 
              beforeUpload={handleImportPrompts}
            >
              <Button icon={<UploadOutlined />}>导入</Button>
            </Upload>
          </Space>
        }
      >
        {prompts.length === 0 && !loading && (
          <Alert 
            message={activeLanguage === 'en' 
              ? "No English prompts found. Please add English versions of the prompts." 
              : "暂无提示词数据"
            }
            type="info"
            showIcon
            style={{ marginBottom: 16 }}
          />
        )}
        <Table
          dataSource={prompts}
          columns={columns}
          rowKey="id"
          loading={loading}
          pagination={false}
        />
      </Card>

      {/* 提示词编辑弹窗 - 扩展版 */}
      <Modal
        title={`编辑提示词 - ${editingPrompt?.name}`}
        open={editModalVisible}
        onCancel={() => setEditModalVisible(false)}
        footer={null}
        width={1400}
        styles={{ body: { padding: '16px 24px' } }}
      >
        <div style={{ display: 'flex', gap: 20 }}>
          {/* 左侧：编辑区域 */}
          <div style={{ flex: 1, minWidth: 0 }}>
            <Form form={form} layout="vertical" onFinish={handleSavePrompt}>
              <Form.Item
                name="template"
                label="提示词模板"
                rules={[{ required: true, message: '请输入提示词模板' }]}
              >
                <TextArea 
                  ref={textAreaRef}
                  rows={24} 
                  style={{ 
                    fontFamily: '"SF Mono", "Monaco", "Inconsolata", monospace',
                    fontSize: 13,
                    lineHeight: 1.6,
                  }}
                  placeholder="输入提示词模板..."
                  onChange={(e) => setTemplateContent(e.target.value)}
                  onSelect={(e) => {
                    // 记住光标位置（在选择/点击时触发）
                    const target = e.target as HTMLTextAreaElement;
                    cursorPosRef.current = { 
                      start: target.selectionStart, 
                      end: target.selectionEnd 
                    };
                  }}
                  onKeyUp={(e) => {
                    // 键盘操作也更新光标位置
                    const target = e.target as HTMLTextAreaElement;
                    cursorPosRef.current = { 
                      start: target.selectionStart, 
                      end: target.selectionEnd 
                    };
                  }}
                  onClick={(e) => {
                    // 点击也更新光标位置
                    const target = e.target as HTMLTextAreaElement;
                    cursorPosRef.current = { 
                      start: target.selectionStart, 
                      end: target.selectionEnd 
                    };
                  }}
                  onScroll={(e) => {
                    // 记住滚动位置
                    scrollPosRef.current = (e.target as HTMLTextAreaElement).scrollTop;
                  }}
                />
              </Form.Item>

              {/* 🆕 仅对 diagnosis 类型显示 User Message 模板编辑器 */}
              {editingPrompt?.prompt_type === 'diagnosis' && (
                <Form.Item
                  name="user_message_template"
                  label={
                    <Space>
                      <span>User Message 模板</span>
                      <Tag color="blue">诊断专用</Tag>
                    </Space>
                  }
                  extra="用于构建诊断请求的用户消息。支持变量替换：{{scenario_title}}, {{dialog_history}} 等"
                >
                  <TextArea 
                    rows={16} 
                    style={{ 
                      fontFamily: '"SF Mono", "Monaco", "Inconsolata", monospace',
                      fontSize: 13,
                      lineHeight: 1.6,
                    }}
                    placeholder="输入 User Message 模板..."
                  />
                </Form.Item>
              )}

              <Form.Item
                name="variables"
                label="已使用的变量"
                extra="多个变量用英文逗号分隔"
              >
                <Input placeholder="dialog_history, history_info, ..." />
              </Form.Item>

              <Form.Item style={{ marginBottom: 0, textAlign: 'right' }}>
                <Space>
                  <Button onClick={() => setEditModalVisible(false)}>取消</Button>
                  <Button type="primary" htmlType="submit">保存</Button>
                </Space>
              </Form.Item>
            </Form>
          </div>

          {/* 右侧：变量列表 */}
          <div style={{ 
            width: 300, 
            flexShrink: 0,
            background: '#fafafa',
            borderRadius: 8,
            padding: 12,
            maxHeight: 600,
            overflowY: 'auto',
          }}>
            <div style={{ 
              fontSize: 13, 
              fontWeight: 600, 
              color: '#333',
              marginBottom: 8,
              paddingBottom: 8,
              borderBottom: '1px solid #e8e8e8',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
            }}>
              <span>📋 点击插入变量</span>
              <span style={{ 
                fontSize: 11, 
                fontWeight: 400, 
                color: '#52c41a',
              }}>
                已用 {usedVariables.size} 个
              </span>
            </div>
            
            {EDITOR_VARIABLES.map(group => {
              // 统计该分类中已使用的变量数
              const usedInGroup = group.variables.filter(v => usedVariables.has(v.name)).length;
              return (
                <div key={group.category} style={{ marginBottom: 14 }}>
                  <div style={{ 
                    fontSize: 12, 
                    color: '#666', 
                    marginBottom: 6,
                    fontWeight: 500,
                    display: 'flex',
                    justifyContent: 'space-between',
                  }}>
                    <span>{group.category}</span>
                    {usedInGroup > 0 && (
                      <span style={{ fontSize: 10, color: '#52c41a' }}>
                        {usedInGroup}/{group.variables.length}
                      </span>
                    )}
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                    {group.variables.map(v => {
                      const isUsed = usedVariables.has(v.name);
                      return (
                        <Tooltip key={v.name} title={`{{${v.name}}}`} placement="left">
                          <div
                            onClick={() => insertVariable(v.name, v.label)}
                            style={{ 
                              cursor: 'pointer',
                              fontSize: 12,
                              padding: '4px 8px',
                              borderRadius: 4,
                              display: 'flex',
                              justifyContent: 'space-between',
                              alignItems: 'center',
                              background: isUsed ? '#f6ffed' : '#fff',
                              border: isUsed ? '1px solid #b7eb8f' : '1px solid #e8e8e8',
                              transition: 'all 0.15s',
                            }}
                            onMouseEnter={(e) => {
                              e.currentTarget.style.background = isUsed ? '#d9f7be' : '#e6f4ff';
                              e.currentTarget.style.borderColor = isUsed ? '#95de64' : '#91caff';
                            }}
                            onMouseLeave={(e) => {
                              e.currentTarget.style.background = isUsed ? '#f6ffed' : '#fff';
                              e.currentTarget.style.borderColor = isUsed ? '#b7eb8f' : '#e8e8e8';
                            }}
                          >
                            <span style={{ color: '#333' }}>{v.label}</span>
                            {isUsed && (
                              <CheckCircleOutlined style={{ color: '#52c41a', fontSize: 12 }} />
                            )}
                          </div>
                        </Tooltip>
                      );
                    })}
                  </div>
                </div>
              );
            })}
            
            <div style={{ 
              fontSize: 11, 
              color: '#999', 
              marginTop: 12,
              padding: '8px',
              background: '#f0f0f0',
              borderRadius: 4,
            }}>
              💡 绿色标记表示该变量已在模板中使用
            </div>
          </div>
        </div>
      </Modal>
    </>
  );
};

// ============================================================================
// 变量参考 Tab
// ============================================================================

// 变量定义数据
interface VariableInfo {
  name: string;
  description: string;
  source: string;  // 精确的数据来源说明
  example: string;
}

interface VariableCategory {
  category: string;
  icon: React.ReactNode;
  color: string;
  variables: VariableInfo[];
}

/**
 * 变量定义 - 所有变量对所有提示词都可用
 * 
 * 来源说明：
 * - partner.xxx: 来自场景详情中的"角色信息"编辑
 * - scenario.xxx: 来自场景详情中的"场景信息"编辑
 * - 运行时生成: 系统在对话过程中自动计算和更新
 * - TMIP 定义: 来自场景的 TMIP 心理模型设置
 */
const VARIABLE_DEFINITIONS: VariableCategory[] = [
  {
    category: '角色基础信息（场景详情→角色信息）',
    icon: <UserOutlined />,
    color: '#1890ff',
    variables: [
      { name: 'name', description: '角色姓名', source: 'partner.name', example: 'Susan' },
      { name: 'age', description: '角色年龄（转为字符串）', source: 'String(partner.age)', example: '42' },
      { name: 'position', description: '职位', source: 'partner.position', example: '资深专员' },
      { name: 'bio', description: '角色说明/背景描述', source: 'partner.bio', example: '业务能力强，有明确的工作边界感...' },
      { name: 'hidden_info', description: '隐藏信息（学员不可见）', source: 'partner.hidden_info', example: '对新领导有戒备心，担心被边缘化...' },
      { name: 'career_length', description: '工龄', source: 'partner.career_length', example: '20年' },
      { name: 'tenure', description: '司龄', source: 'partner.tenure', example: '9年' },
      { name: 'first_line', description: '开场白', source: 'partner.first_line', example: '[淡淡地] 领导找我有事？' },
    ]
  },
  {
    category: '角色表达风格（场景详情→角色信息）',
    icon: <RobotOutlined />,
    color: '#52c41a',
    variables: [
      { name: 'verbal_language_styles', description: '语言风格', source: 'partner.verbal_language_styles', example: '语气平和但有保留，不会主动展开...' },
      { name: 'non_verbal_language_styles', description: '非语言表达风格', source: 'partner.non_verbal_language_styles', example: '表情平静，略有防备...' },
    ]
  },
  {
    category: '角色初始状态（场景详情→角色信息）',
    icon: <SettingOutlined />,
    color: '#fa541c',
    variables: [
      { name: 'initial_status', description: '初始状态（JSON 字符串）', source: 'JSON.stringify(partner.initial_status)', example: '{"trust_level": 2, "emotional_state": "警惕", "concerns": [...]}' },
      { name: 'initial_emotional_state', description: '初始情绪状态', source: 'partner.initial_status.emotional_state', example: '警惕/抵触' },
      { name: 'key_behaviours', description: '正向关键行为（JSON 字符串）', source: 'JSON.stringify(partner.key_behaviours)', example: '[{"id": "PKB1", "name": "尊重询问", ...}]' },
      { name: 'negative_behaviours', description: '负向关键行为（JSON 字符串）', source: 'JSON.stringify(partner.negative_behaviours)', example: '[{"id": "NKB1", "name": "强压命令", ...}]' },
    ]
  },
  {
    category: '场景信息（场景详情→场景信息）',
    icon: <SettingOutlined />,
    color: '#eb2f96',
    variables: [
      { name: 'task_title', description: '场景标题', source: 'scenario.task_title', example: '如何说服资深员工接受任务？' },
      { name: 'scenario_background', description: '场景背景（第二人称，给学员）', source: 'scenario.background', example: '你是XX部门的新任经理...' },
      { name: 'background', description: '同 scenario_background', source: 'scenario.background', example: '你是XX部门的新任经理...' },
      { name: 'background_thirdperson', description: '场景背景（第三人称，给 AI）', source: 'scenario.background_thirdperson', example: 'Susan是学员团队里资历最深的成员...' },
      { name: 'learner_goal', description: '学员目标', source: 'scenario.learner_goal', example: '说服 Susan 接受新项目' },
      { name: 'key_strategies', description: '关键策略提示', source: 'scenario.key_strategies', example: '1. 识别情绪 2. 挖掘真实想法 3. 提供支持' },
      { name: 'key_points', description: '考点（本场景考察的关键能力点）', source: 'scenario.key_points', example: '1. 阐明意图与价值 2. 明确交付标准 3. 对齐理解并获得承诺' },
      { name: 'ai_partner_intro', description: 'AI 陪练角色简介', source: 'scenario.ai_partner_intro', example: '团队资深成员，业务能力强，对新领导有戒备' },
    ]
  },
  {
    category: 'TMI 心理状态（运行时生成）',
    icon: <ThunderboltOutlined />,
    color: '#fa8c16',
    variables: [
      { name: 'current_tmi_state', description: '当前 TMI 状态', source: 'JSON.stringify({trust, mindset, interest})，每轮对话后由 Facilitator 更新', example: '{"trust": {"level": "guarded", ...}, "mindset": {...}, "interest": {...}}' },
      { name: 'current_posture', description: '当前姿态模式名称', source: 'tmiState.current_posture.pattern，由行为驱动器根据 TMI 状态计算', example: 'polite_wall' },
      { name: 'behavior_guide', description: '当前姿态的行为指导', source: 'tmiState.current_posture.behavior_guide，从 TMIP 姿态定义中提取', example: '语气客气但坚决，使用各种理由推脱' },
      { name: 'history_info', description: '对话中提取的关键信息', source: 'tmiState.history_info.join("\\n")，由信息提取器每轮累积', example: 'Susan担心工作量增加\\n领导表示会提供支持' },
    ]
  },
  {
    category: 'TMIP 定义-语义式（场景详情→TMIP 设置）',
    icon: <ThunderboltOutlined />,
    color: '#13c2c2',
    variables: [
      { name: 'available_postures', description: '场景可用的姿态模式列表', source: '从 scenario.tmip_definition.posture_patterns 格式化，或使用默认值', example: '## 可用姿态模式\\n1. polite_wall: 礼貌墙...' },
      { name: 'posture_patterns', description: '姿态模式详细定义', source: '从 scenario.tmip_definition.posture_patterns 格式化', example: '## polite_wall\\n触发条件: Trust=guarded...' },
      { name: 'tmi_definition', description: 'TMI 模型完整定义', source: '从 scenario.tmip_definition 格式化', example: '## Trust 维度\\n定义: 对领导意图的判断...' },
    ]
  },
  {
    category: 'TMI 数值式（场景详情→TMIP 设置）',
    icon: <BarChartOutlined />,
    color: '#722ed1',
    variables: [
      { name: 'trust_score', description: 'Trust 当前分值', source: '对话的数值式 TMI 状态', example: '3' },
      { name: 'trust_definition', description: 'Trust 在本场景的定义', source: 'scenario.numeric_tmi_definition.trust.definition', example: '下属对领导真实意图的信任程度' },
      { name: 'trust_increase_direction', description: 'Trust 加分方向', source: 'scenario.numeric_tmi_definition.trust.increase_direction', example: '领导表达理解和支持时' },
      { name: 'trust_decrease_direction', description: 'Trust 减分方向', source: 'scenario.numeric_tmi_definition.trust.decrease_direction', example: '领导施压或忽视感受时' },
      { name: 'trust_score_5_criteria', description: 'Trust 满分标准', source: 'scenario.numeric_tmi_definition.trust.score_5_criteria', example: '完全信任领导意图，愿意坦诚沟通' },
      { name: 'trust_score_1_criteria', description: 'Trust 1分标准', source: 'scenario.numeric_tmi_definition.trust.score_1_criteria', example: '高度戒备，拒绝真实表达' },
      { name: 'mindset_score', description: 'Mindset 当前分值', source: '对话的数值式 TMI 状态', example: '2' },
      { name: 'mindset_definition', description: 'Mindset 在本场景的定义', source: 'scenario.numeric_tmi_definition.mindset.definition', example: '下属对任务的认知态度' },
      { name: 'mindset_increase_direction', description: 'Mindset 加分方向', source: 'scenario.numeric_tmi_definition.mindset.increase_direction', example: '任务与个人价值挂钩时' },
      { name: 'mindset_decrease_direction', description: 'Mindset 减分方向', source: 'scenario.numeric_tmi_definition.mindset.decrease_direction', example: '任务被认为是负担时' },
      { name: 'mindset_score_5_criteria', description: 'Mindset 满分标准', source: 'scenario.numeric_tmi_definition.mindset.score_5_criteria', example: '认为任务是成长机会' },
      { name: 'mindset_score_1_criteria', description: 'Mindset 1分标准', source: 'scenario.numeric_tmi_definition.mindset.score_1_criteria', example: '视任务为纯粹负担' },
      { name: 'interest_score', description: 'Interest 当前分值', source: '对话的数值式 TMI 状态', example: '4' },
      { name: 'interest_definition', description: 'Interest 在本场景的定义', source: 'scenario.numeric_tmi_definition.interest.definition', example: '下属对任务的投入意愿' },
      { name: 'interest_increase_direction', description: 'Interest 加分方向', source: 'scenario.numeric_tmi_definition.interest.increase_direction', example: '看到个人收益或成长时' },
      { name: 'interest_decrease_direction', description: 'Interest 减分方向', source: 'scenario.numeric_tmi_definition.interest.decrease_direction', example: '只看到付出没有回报时' },
      { name: 'interest_score_5_criteria', description: 'Interest 满分标准', source: 'scenario.numeric_tmi_definition.interest.score_5_criteria', example: '充满热情，主动投入' },
      { name: 'interest_score_1_criteria', description: 'Interest 1分标准', source: 'scenario.numeric_tmi_definition.interest.score_1_criteria', example: '完全看不到利益，抗拒' },
      { name: 'trust_reason', description: 'Trust 累积变化原因', source: '每轮 tmi_behavior_driver_numeric 输出追加', example: '领导表达了理解和支持，下属感到被尊重' },
      { name: 'mindset_reason', description: 'Mindset 本轮变化原因', source: 'tmi_behavior_driver_numeric 输出，供 manager_numeric 使用', example: '任务与个人成长挂钩，下属开始积极看待' },
      { name: 'interest_reason', description: 'Interest 本轮变化原因', source: 'tmi_behavior_driver_numeric 输出，供 manager_numeric 使用', example: '看到了项目的价值，激发了参与热情' },
      { name: 'last_trust_reason', description: 'Trust 上轮变化原因', source: '从 cognitive_state 恢复，供 tmi_behavior_driver_numeric 参考', example: '领导表达了理解和支持，下属感到被尊重' },
      { name: 'last_mindset_reason', description: 'Mindset 上轮变化原因', source: '从 cognitive_state 恢复，供 tmi_behavior_driver_numeric 参考', example: '任务与个人成长挂钩，下属开始积极看待' },
      { name: 'last_interest_reason', description: 'Interest 上轮变化原因', source: '从 cognitive_state 恢复，供 tmi_behavior_driver_numeric 参考', example: '看到了项目的价值，激发了参与热情' },
    ]
  },
  {
    category: '对话信息（运行时生成）',
    icon: <FileTextOutlined />,
    color: '#722ed1',
    variables: [
      { name: 'dialog_history', description: '格式化的对话历史', source: '由 formatDialogHistory() 方法生成，格式为"领导: xxx\\n下属: xxx"', example: '领导: Susan，今天想聊聊项目的事\\n下属: 好的，什么事？' },
      { name: 'learner_last_message', description: '学员最后一条消息', source: '从对话历史中提取最新的用户消息', example: '我想请你帮忙带一下新项目' },
      { name: 'current_message', description: '学员当前这句话（点评专用）', source: '消息点评时，传入的学员当前发送的消息', example: '还好吗哥？' },
    ]
  },
  {
    category: 'V1 专用（旧版 Manager）',
    icon: <CodeOutlined />,
    color: '#595959',
    variables: [
      { name: 'cognitive_state', description: '认知状态 JSON', source: 'V1 版专用，包含 trust_level 和 emotional_state', example: '{"trust_level": 3, "emotional_state": "警惕"}' },
      { name: 'triggered_reaction', description: '触发的反应模式', source: 'V1 版专用，由 behavior_driver 输出', example: '表面配合但保持距离' },
    ]
  },
  {
    category: '场景生成器专用',
    icon: <CodeOutlined />,
    color: '#8c8c8c',
    variables: [
      { name: 'user_input', description: '用户输入的场景描述', source: '用户在"智能生成场景"时输入的文本', example: '我想练习如何说服一个资深员工接受新任务...' },
    ]
  },
  {
    category: '评估报告专用（运行时生成）',
    icon: <BarChartOutlined />,
    color: '#eb2f96',
    variables: [
      { name: 'sub_capabilities_list', description: '子能力列表（名称+定义）', source: '从场景关联的能力下的子能力生成，格式为"1. 名称：定义"', example: '1. 阐明背景：清晰说明任务的来源、目的和重要性\n2. 明确标准：清楚说明任务的完成标准...' },
      { name: 'sub_capabilities_with_criteria', description: '子能力+评分标准', source: '从能力框架生成，包含子能力定义和5级评分标准', example: '### 子能力1: 阐明背景（ID: xxx）\n**定义**：...\n**评分标准**：\n- 等级1（最低）：...' },
    ]
  }
];

const VariableReference: React.FC = () => {
  const [searchText, setSearchText] = useState('');
  
  const copyToClipboard = (text: string) => {
    navigator.clipboard.writeText(`{{${text}}}`);
    message.success(`已复制 {{${text}}}`);
  };

  const filteredCategories = VARIABLE_DEFINITIONS.map(cat => ({
    ...cat,
    variables: cat.variables.filter(v => 
      v.name.toLowerCase().includes(searchText.toLowerCase()) ||
      v.description.includes(searchText)
    )
  })).filter(cat => cat.variables.length > 0);

  // 表格列定义
  const columns = [
    {
      title: '变量名',
      dataIndex: 'name',
      width: 240,
      render: (name: string) => (
        <div 
          onClick={() => copyToClipboard(name)}
          style={{ 
            cursor: 'pointer',
            display: 'inline-flex',
            alignItems: 'center',
            padding: '4px 10px',
            background: 'linear-gradient(135deg, #e6f4ff 0%, #f0f5ff 100%)',
            border: '1px solid #91caff',
            borderRadius: 4,
            transition: 'all 0.2s',
          }}
          onMouseEnter={(e) => {
            e.currentTarget.style.background = '#1890ff';
            e.currentTarget.style.color = '#fff';
          }}
          onMouseLeave={(e) => {
            e.currentTarget.style.background = 'linear-gradient(135deg, #e6f4ff 0%, #f0f5ff 100%)';
            e.currentTarget.style.color = '#1890ff';
          }}
        >
          <CopyOutlined style={{ marginRight: 6, fontSize: 12 }} />
          <code style={{ 
            fontFamily: '"SF Mono", "Monaco", "Inconsolata", "Fira Code", monospace',
            fontSize: 13,
            fontWeight: 500,
            letterSpacing: '-0.3px',
          }}>
            {`{{${name}}}`}
          </code>
        </div>
      )
    },
    {
      title: '说明',
      dataIndex: 'description',
      width: 200,
      render: (desc: string) => (
        <span style={{ fontSize: 13, color: '#333' }}>{desc}</span>
      )
    },
    {
      title: '数据来源',
      dataIndex: 'source',
      width: 200,
      render: (source: string) => (
        <code style={{ 
          fontSize: 12, 
          color: '#666',
          background: '#f5f5f5',
          padding: '2px 6px',
          borderRadius: 3,
          fontFamily: '"SF Mono", "Monaco", monospace',
        }}>
          {source}
        </code>
      )
    },
    {
      title: '示例值',
      dataIndex: 'example',
      width: 180,
      render: (example: string) => (
        <Tooltip title={example} placement="topLeft">
          <span style={{ 
            fontSize: 12, 
            color: '#8c8c8c',
            display: 'block',
            maxWidth: 160,
            overflow: 'hidden',
            textOverflow: 'ellipsis',
            whiteSpace: 'nowrap',
          }}>
            {example.length > 25 ? example.substring(0, 25) + '...' : example}
          </span>
        </Tooltip>
      )
    }
  ];

  return (
    <div style={{ maxWidth: 1400 }}>
      {/* 顶部说明 */}
      <Card 
        style={{ marginBottom: 20, background: '#fafafa' }}
        bodyStyle={{ padding: '12px 16px' }}
      >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12 }}>
          <Text style={{ fontSize: 13 }}>
            在提示词模板中使用 <code style={{ 
              background: '#e6f4ff', 
              padding: '2px 8px', 
              borderRadius: 4,
              border: '1px solid #91caff',
              fontFamily: 'monospace',
              fontSize: 13,
            }}>{`{{变量名}}`}</code> 格式引用变量。<strong>所有变量对所有提示词都可用</strong>，点击变量名可复制。
          </Text>
          <Input.Search
            placeholder="搜索变量名或说明..."
            allowClear
            style={{ width: 280 }}
            onChange={e => setSearchText(e.target.value)}
          />
        </div>
      </Card>

      {/* 分类卡片 */}
      {filteredCategories.map(category => (
        <Card 
          key={category.category}
          title={
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <span style={{ 
                color: category.color, 
                fontSize: 16 
              }}>
                {category.icon}
              </span>
              <span style={{ 
                fontSize: 14, 
                fontWeight: 500,
                color: '#333'
              }}>
                {category.category}
              </span>
              <Tag style={{ 
                marginLeft: 4, 
                fontSize: 11, 
                padding: '0 6px',
                lineHeight: '18px',
              }}>
                {category.variables.length} 个变量
              </Tag>
            </div>
          }
          style={{ marginBottom: 16 }}
          headStyle={{ 
            background: '#fafafa', 
            borderBottom: `2px solid ${category.color}20`,
            padding: '8px 16px',
            minHeight: 'auto',
          }}
          bodyStyle={{ padding: 0 }}
        >
          <Table
            dataSource={category.variables}
            rowKey="name"
            pagination={false}
            size="small"
            columns={columns}
            style={{ 
              fontSize: 13,
            }}
            rowClassName={() => 'variable-row'}
          />
        </Card>
      ))}

      {/* 使用说明 */}
      <Card 
        size="small"
        style={{ background: '#fffbe6', borderColor: '#ffe58f' }}
        bodyStyle={{ padding: '12px 16px' }}
      >
        <div style={{ display: 'flex', alignItems: 'flex-start', gap: 8 }}>
          <span style={{ fontSize: 16 }}>💡</span>
          <div style={{ fontSize: 13, color: '#666' }}>
            <div style={{ marginBottom: 4 }}>
              <strong>使用说明：</strong>
            </div>
            <ul style={{ margin: 0, paddingLeft: 16 }}>
              <li>运行时变量（如 <code>dialog_history</code>、<code>current_tmi_state</code>）由系统自动填充</li>
              <li>TMIP 相关变量需要场景配置了 TMIP 定义才能生效</li>
              <li>所有变量在 Manager V1/V2/V3 提示词中均可使用</li>
            </ul>
          </div>
        </div>
      </Card>

      {/* 添加样式 */}
      <style>{`
        .variable-row:hover {
          background: #f5f5f5 !important;
        }
        .variable-row td {
          padding: 10px 12px !important;
          vertical-align: middle;
        }
        .ant-table-thead > tr > th {
          background: #fafafa !important;
          font-weight: 500 !important;
          font-size: 12px !important;
          color: #666 !important;
          padding: 8px 12px !important;
        }
      `}</style>
    </div>
  );
};

// ============================================================================
// 能力框架管理 Tab（新架构：扁平子能力列表）
// ============================================================================

const CapabilityFramework: React.FC = () => {
  const [subCapabilities, setSubCapabilities] = useState<ManasimSubCapability[]>([]);
  const [loading, setLoading] = useState(false);
  
  // 子能力编辑弹窗
  const [subModalVisible, setSubModalVisible] = useState(false);
  const [editingSub, setEditingSub] = useState<ManasimSubCapability | null>(null);
  const [subForm] = Form.useForm();

  // 加载所有子能力（扁平列表）
  const loadSubCapabilities = async () => {
    try {
      setLoading(true);
      const response = await capabilityApi.getAllSubCapabilities();
      setSubCapabilities(response.data?.data || []);
    } catch (error) {
      message.error('加载子能力列表失败');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadSubCapabilities();
  }, []);

  // ========== 导出/导入 ==========
  const handleExportSubCapabilities = async () => {
    try {
      // 导出当前子能力列表
      const data = subCapabilities.map(sub => ({
        name: sub.name,
        definition: sub.definition,
        level_1_criteria: sub.level_1_criteria,
        level_2_criteria: sub.level_2_criteria,
        level_3_criteria: sub.level_3_criteria,
        level_4_criteria: sub.level_4_criteria,
        level_5_criteria: sub.level_5_criteria,
        sort_order: sub.sort_order
      }));
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `manasim_sub_capabilities_${new Date().toISOString().split('T')[0]}.json`;
      a.click();
      URL.revokeObjectURL(url);
      message.success(`已导出 ${data.length} 个子能力`);
    } catch (error) {
      message.error('导出失败');
    }
  };

  const handleImportSubCapabilities = (file: File) => {
    const reader = new FileReader();
    reader.onerror = () => message.error('文件读取失败');
    reader.onload = async (e) => {
      try {
        const data = JSON.parse(e.target?.result as string);
        if (!Array.isArray(data)) {
          message.error('无效的导入文件格式：需要是数组');
          return;
        }
        let successCount = 0;
        for (const item of data) {
          if (!item.name || !item.definition) continue;
          try {
            await capabilityApi.createSubCapabilityIndependent({
              name: item.name,
              definition: item.definition,
              level_1_criteria: item.level_1_criteria || '',
              level_2_criteria: item.level_2_criteria || '',
              level_3_criteria: item.level_3_criteria || '',
              level_4_criteria: item.level_4_criteria || '',
              level_5_criteria: item.level_5_criteria || ''
            });
            successCount++;
          } catch (err) {
            console.error('导入子能力失败:', item.name, err);
          }
        }
        message.success(`导入完成：成功 ${successCount} 个`);
        loadSubCapabilities();
      } catch (error: any) {
        message.error(`导入失败：${error.message || '请检查文件格式'}`);
      }
    };
    reader.readAsText(file);
    return false;
  };

  // ========== 子能力 CRUD ==========
  const handleAddSubCapability = () => {
    setEditingSub(null);
    subForm.resetFields();
    setSubModalVisible(true);
  };

  const handleEditSubCapability = (sub: ManasimSubCapability) => {
    setEditingSub(sub);
    subForm.setFieldsValue({
      name: sub.name,
      definition: sub.definition,
      level_1_criteria: sub.level_1_criteria,
      level_2_criteria: sub.level_2_criteria,
      level_3_criteria: sub.level_3_criteria,
      level_4_criteria: sub.level_4_criteria,
      level_5_criteria: sub.level_5_criteria
    });
    setSubModalVisible(true);
  };

  const handleSaveSubCapability = async () => {
    try {
      const values = await subForm.validateFields();
      if (editingSub) {
        await capabilityApi.updateSub(editingSub.id, values);
        message.success('子能力更新成功');
      } else {
        await capabilityApi.createSubCapabilityIndependent(values);
        message.success('子能力创建成功');
      }
      setSubModalVisible(false);
      loadSubCapabilities();
    } catch (error) {
      message.error('保存失败');
    }
  };

  const handleDeleteSubCapability = async (id: string) => {
    try {
      await capabilityApi.deleteSub(id);
      message.success('子能力删除成功');
      loadSubCapabilities();
    } catch (error) {
      message.error('删除失败');
    }
  };

  // 表格列定义
  const columns = [
    {
      title: '序号',
      width: 60,
      render: (_: any, __: any, index: number) => index + 1
    },
    {
      title: '子能力名称',
      dataIndex: 'name',
      key: 'name',
      width: 150,
      render: (name: string) => <Text strong>{name}</Text>
    },
    {
      title: '定义',
      dataIndex: 'definition',
      key: 'definition',
      ellipsis: true,
      render: (def: string) => (
        <Tooltip title={def}>
          <Text type="secondary">{def.length > 50 ? def.slice(0, 50) + '...' : def}</Text>
        </Tooltip>
      )
    },
    {
      title: '等级标准',
      key: 'levels',
      width: 200,
      render: (record: ManasimSubCapability) => (
        <Space size={4}>
          <Tooltip title={`L1: ${record.level_1_criteria}`}>
            <Tag color="red">L1</Tag>
          </Tooltip>
          <Tooltip title={`L3: ${record.level_3_criteria}`}>
            <Tag color="orange">L3</Tag>
          </Tooltip>
          <Tooltip title={`L5: ${record.level_5_criteria}`}>
            <Tag color="green">L5</Tag>
          </Tooltip>
        </Space>
      )
    },
    {
      title: '操作',
      key: 'actions',
      width: 120,
      render: (record: ManasimSubCapability) => (
        <Space>
          <Button
            type="link"
            size="small"
            icon={<EditOutlined />}
            onClick={() => handleEditSubCapability(record)}
          />
          <Popconfirm
            title="确认删除？"
            description="删除后，关联该子能力的场景将失去此关联"
            onConfirm={() => handleDeleteSubCapability(record.id)}
          >
            <Button type="link" size="small" danger icon={<DeleteOutlined />} />
          </Popconfirm>
        </Space>
      )
    }
  ];

  return (
    <Card>
      <Alert
        type="info"
        message="新架构说明"
        description="子能力独立管理，不再依附于能力标签。每个场景可直接关联 3-5 个子能力进行评估。"
        style={{ marginBottom: 16 }}
        showIcon
      />

      <div style={{ marginBottom: 16, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <Text type="secondary">共 {subCapabilities.length} 个子能力</Text>
        <Space>
          <Button icon={<DownloadOutlined />} onClick={handleExportSubCapabilities}>
            导出
          </Button>
          <Upload
            accept=".json"
            showUploadList={false}
            beforeUpload={handleImportSubCapabilities}
          >
            <Button icon={<UploadOutlined />}>导入</Button>
          </Upload>
          <Button type="primary" icon={<PlusOutlined />} onClick={handleAddSubCapability}>
            新增子能力
          </Button>
        </Space>
      </div>

      <Table
        columns={columns}
        dataSource={subCapabilities}
        rowKey="id"
        loading={loading}
        pagination={{
          defaultPageSize: 10,
          showSizeChanger: true,
          pageSizeOptions: ['10', '20', '50', '100'],
          showTotal: (total, range) => `第 ${range[0]}-${range[1]} 条，共 ${total} 条`
        }}
        size="small"
      />

      {/* 子能力编辑弹窗 */}
      <Modal
        title={editingSub ? '编辑子能力' : '新增子能力'}
        open={subModalVisible}
        onOk={handleSaveSubCapability}
        onCancel={() => setSubModalVisible(false)}
        width={700}
      >
        <Form form={subForm} layout="vertical">
          <Form.Item 
            name="name" 
            label="子能力名称" 
            rules={[{ required: true, message: '请输入子能力名称' }]}
          >
            <Input placeholder="如：倾听能力、反馈技巧、共情表达" />
          </Form.Item>
          
          <Form.Item 
            name="definition" 
            label="子能力定义"
            rules={[{ required: true, message: '请输入定义' }]}
          >
            <TextArea rows={2} placeholder="对该子能力的详细定义" />
          </Form.Item>
          
          <div style={{ background: '#f5f5f5', padding: 12, borderRadius: 6, marginBottom: 16 }}>
            <Text strong style={{ display: 'block', marginBottom: 8 }}>等级标准（1最低，5最高）</Text>
            <Text type="secondary" style={{ fontSize: 12 }}>
              描述每个等级的具体表现标准，用于评估时对照打分
            </Text>
          </div>
          
          <Row gutter={16}>
            <Col span={12}>
              <Form.Item 
                name="level_1_criteria" 
                label="等级 1（最低）"
                rules={[{ required: true, message: '请输入' }]}
              >
                <TextArea rows={2} placeholder="该等级的表现标准" />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item 
                name="level_2_criteria" 
                label="等级 2"
                rules={[{ required: true, message: '请输入' }]}
              >
                <TextArea rows={2} placeholder="该等级的表现标准" />
              </Form.Item>
            </Col>
          </Row>
          <Row gutter={16}>
            <Col span={8}>
              <Form.Item 
                name="level_3_criteria" 
                label="等级 3（中等）"
                rules={[{ required: true, message: '请输入' }]}
              >
                <TextArea rows={2} placeholder="该等级的表现标准" />
              </Form.Item>
            </Col>
            <Col span={8}>
              <Form.Item 
                name="level_4_criteria" 
                label="等级 4"
                rules={[{ required: true, message: '请输入' }]}
              >
                <TextArea rows={2} placeholder="该等级的表现标准" />
              </Form.Item>
            </Col>
            <Col span={8}>
              <Form.Item 
                name="level_5_criteria" 
                label="等级 5（最高）"
                rules={[{ required: true, message: '请输入' }]}
              >
                <TextArea rows={2} placeholder="该等级的表现标准" />
              </Form.Item>
            </Col>
          </Row>
        </Form>
      </Modal>
    </Card>
  );
};

// ============================================================================
// 主页面
// ============================================================================
const ManasimAdminPage: React.FC = () => {
  return (
    <div style={{ padding: 24 }}>
      <Title level={3}>
        <SettingOutlined /> ManaSim 管理
      </Title>
      
      <Tabs defaultActiveKey="scenarios">
        <TabPane 
          tab={<span><FileTextOutlined /> 场景管理</span>} 
          key="scenarios"
        >
          <ScenarioManagement />
        </TabPane>
        <TabPane 
          tab={<span><EditOutlined /> 提示词管理</span>} 
          key="prompts"
        >
          <PromptManagement />
        </TabPane>
        <TabPane 
          tab={<span><CodeOutlined /> 变量参考</span>} 
          key="variables"
        >
          <VariableReference />
        </TabPane>
        <TabPane 
          tab={<span><ThunderboltOutlined /> 能力框架</span>} 
          key="capabilities"
        >
          <CapabilityFramework />
        </TabPane>
      </Tabs>
    </div>
  );
};

export default ManasimAdminPage;






