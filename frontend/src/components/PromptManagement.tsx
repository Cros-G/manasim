import React, { useState, useEffect } from 'react';
import { 
  Table, 
  Button, 
  Space, 
  Modal, 
  Form, 
  Input, 
  Select, 
  message,
  Popconfirm,
  Tag,
  Card,
  Tabs,
  Typography,
  Collapse,
  Spin,
  Radio
} from 'antd';
import { 
  PlusOutlined, 
  EditOutlined, 
  DeleteOutlined,
  EyeOutlined,
  CheckOutlined,
  HistoryOutlined,
  RobotOutlined,
  SaveOutlined,
  DownloadOutlined
} from '@ant-design/icons';
import type { ColumnsType } from 'antd/es/table';
import { promptApi, settingsApi, SourceTable } from '../services/api';
import { maApi } from '../services/maApi';
import type { MAPrompt, MABehaviorPrinciple, MAStageType } from '../types/ma';
import VersionHistoryDrawer from './VersionHistoryDrawer';

const { TextArea } = Input;
const { Title, Paragraph, Text } = Typography;

interface Prompt {
  id: string;
  name: string;
  category: 'system' | 'persona' | 'evaluation' | 'process_overview';
  template: string;
  version: number;
  is_active: boolean;
  variables: string[];
  created_at: string;
  updated_at: string;
}

const PROMPT_CATEGORIES = [
  { 
    value: 'system', 
    label: '系统提示词', 
    color: 'blue',
    description: '定义AI的完整行为逻辑，包括身份设定、对话规则和反馈策略',
    usage: '🤖 AI对话 - 完整系统提示词'
  },
  { 
    value: 'persona', 
    label: '人设模拟提示词', 
    color: 'purple',
    description: '专门用于AI角色扮演和人设模拟，定义角色的具体行为表现和对话风格',
    usage: '🎭 角色扮演 - 人设模拟和角色对话'
  },
  { 
    value: 'evaluation', 
    label: '评估提示词', 
    color: 'orange',
    description: '用于评估用户表现的提示词',
    usage: '📊 评估模式 - 表现分析和评分'
  },
  { 
    value: 'process_overview', 
    label: '流程概述提示词', 
    color: 'green',
    description: '根据评估标准推断真实练习场景，生成流程概述文档',
    usage: '🎯 场景推断 - 流程概述生成'
  }
];

const AVAILABLE_VARIABLES = [
  'role.name', 'role.personality', 'role.speaking_style', 'role.background',
  'scene.name', 'scene.description', 'scene.content'
];

// MA 环节类型标签映射（统一两个版本）
const MA_STAGE_LABELS: Record<MAStageType, string> = {
  // Classic 版
  'opening': '开场 (Opening)',
  'probing': '探询 (Probing)',
  'value_demonstration': '信息传递 (Value Demo)',
  'objection_handling': '异议处理 (Objection)',
  'closing': '收尾 (Closing)',
  'ending': '结束 (Ending)',
  'other': '其他 (Other)',
  // H 版
  'emotional_containment': '情绪承接 (Containment)',
  'issue_framing': '事实对齐 (Framing)',
  'option_offering': '选项呈现 (Offering)',
  'boundary_escalation': '边界管理 (Escalation)',
  'closure_documentation': '结束记录 (Closure)'
};

const MA_STAGE_COLORS: Record<MAStageType, string> = {
  // Classic 版
  'opening': 'blue',
  'probing': 'green',
  'value_demonstration': 'orange',
  'objection_handling': 'red',
  'closing': 'purple',
  'ending': 'default',
  'other': 'cyan',
  // H 版
  'emotional_containment': 'magenta',
  'issue_framing': 'cyan',
  'option_offering': 'gold',
  'boundary_escalation': 'volcano',
  'closure_documentation': 'geekblue'
};

const PromptManagement: React.FC = () => {
  const [prompts, setPrompts] = useState<Prompt[]>([]);
  const [loading, setLoading] = useState(false);
  const [modalVisible, setModalVisible] = useState(false);
  const [previewVisible, setPreviewVisible] = useState(false);
  const [versionVisible, setVersionVisible] = useState(false);
  const [editingPrompt, setEditingPrompt] = useState<Prompt | null>(null);
  const [previewData, setPreviewData] = useState<{ preview: string; variables?: Record<string, string> } | null>(null);
  const [versionHistory, setVersionHistory] = useState<Prompt[]>([]);
  const [currentPromptName, setCurrentPromptName] = useState<string>('');
  const [form] = Form.useForm();
  
  // Multi-Agent 相关状态
  const [maPrompts, setMaPrompts] = useState<MAPrompt[]>([]);
  const [maBehaviorPrinciples, setMaBehaviorPrinciples] = useState<MABehaviorPrinciple[]>([]);
  const [maLoading, setMaLoading] = useState(false);
  const [activeVariant, setActiveVariant] = useState<'classic' | 'h'>('classic');
  const [activeLanguage, setActiveLanguage] = useState<'zh' | 'en'>('zh');
  const [editingMaPrompt, setEditingMaPrompt] = useState<MAPrompt | null>(null);
  const [editingBehaviorPrinciple, setEditingBehaviorPrinciple] = useState<MABehaviorPrinciple | null>(null);
  const [maPromptModalVisible, setMaPromptModalVisible] = useState(false);
  const [behaviorPrincipleModalVisible, setBehaviorPrincipleModalVisible] = useState(false);
  const [createMaVersionModalVisible, setCreateMaVersionModalVisible] = useState(false);
  const [createVersionType, setCreateVersionType] = useState<'facilitator' | 'customer' | 'facilitator_trust' | 'facilitator_stage' | 'facilitator_state' | 'facilitator_info_extractor' | 'facilitator_divergence'>('facilitator');
  const [maPromptForm] = Form.useForm();
  const [behaviorPrincipleForm] = Form.useForm();
  const [createVersionForm] = Form.useForm();

  // 版本历史 Drawer
  const [historyDrawerOpen, setHistoryDrawerOpen] = useState(false);
  const [historySourceTable, setHistorySourceTable] = useState<SourceTable>('ma_prompts');
  const [historySourceId, setHistorySourceId] = useState('');
  const [historyTitle, setHistoryTitle] = useState('版本历史');

  const openVersionHistory = (sourceTable: SourceTable, sourceId: string, title?: string) => {
    setHistorySourceTable(sourceTable);
    setHistorySourceId(sourceId);
    setHistoryTitle(title || '版本历史');
    setHistoryDrawerOpen(true);
  };

  // 加载提示词列表
  const loadPrompts = async () => {
    try {
      setLoading(true);
      const response = await promptApi.getAllPrompts();
      const promptsData = response.data.data || [];
      if (!Array.isArray(promptsData)) {
        console.error('提示词数据不是数组:', promptsData);
        setPrompts([]);
        return;
      }
      setPrompts(promptsData);
    } catch (error) {
      console.error('加载提示词失败:', error);
      message.error('加载提示词失败');
      setPrompts([]);
    } finally {
      setLoading(false);
    }
  };

  // 加载 MA 提示词和行为准则
  const loadMAData = async () => {
    try {
      setMaLoading(true);
      const [promptsRes, principlesRes, settingsRes] = await Promise.all([
        maApi.prompts.getAll(),
        maApi.behaviorPrinciples.getAll(),
        settingsApi.getSettings()
      ]);

      setMaPrompts(promptsRes.data?.data || []);
      setMaBehaviorPrinciples(principlesRes.data?.data || []);
      
      // 获取当前激活的 variant 和 language
      const settings = settingsRes.data?.data;
      if (settings?.active_ma_variant) {
        setActiveVariant(settings.active_ma_variant as 'classic' | 'h');
      }
      if (settings?.active_ma_language) {
        setActiveLanguage(settings.active_ma_language as 'zh' | 'en');
      }
    } catch (error) {
      console.error('加载 MA 数据失败:', error);
      message.error('加载 Multi-Agent 数据失败');
    } finally {
      setMaLoading(false);
    }
  };

  // 切换 variant
  const handleVariantChange = async (variant: 'classic' | 'h') => {
    try {
      setMaLoading(true);
      await settingsApi.updateSettings({ active_ma_variant: variant });
      setActiveVariant(variant);
      message.success(`已切换到 ${variant === 'classic' ? '经典版' : 'h版'}`);
    } catch (error) {
      console.error('切换 variant 失败:', error);
      message.error('切换失败');
    } finally {
      setMaLoading(false);
    }
  };

  // 切换 language
  const handleLanguageChange = async (language: 'zh' | 'en') => {
    try {
      setMaLoading(true);
      await settingsApi.updateSettings({ active_ma_language: language });
      setActiveLanguage(language);
      message.success(`已切换到 ${language === 'zh' ? '中文' : '英文'}`);
    } catch (error) {
      console.error('切换 language 失败:', error);
      message.error('切换失败');
    } finally {
      setMaLoading(false);
    }
  };

  useEffect(() => {
    loadPrompts();
    loadMAData();
  }, []);

  const columns: ColumnsType<Prompt> = [
    {
      title: '名称',
      dataIndex: 'name',
      key: 'name',
    },
    {
      title: '分类',
      dataIndex: 'category',
      key: 'category',
      render: (category: string) => {
        const categoryInfo = PROMPT_CATEGORIES.find(c => c.value === category);
        return <Tag color={categoryInfo?.color}>{categoryInfo?.label}</Tag>;
      }
    },
    {
      title: '使用场景',
      dataIndex: 'category',
      key: 'usage',
      render: (category: string) => {
        const categoryInfo = PROMPT_CATEGORIES.find(c => c.value === category);
        return (
          <div style={{ fontSize: '12px', color: '#666' }}>
            {categoryInfo?.usage}
          </div>
        );
      }
    },
    {
      title: '版本',
      dataIndex: 'version',
      key: 'version',
      render: (version: number) => `v${version}`
    },
    {
      title: '状态',
      dataIndex: 'is_active',
      key: 'is_active',
      render: (isActive: boolean) => (
        <Tag color={isActive ? 'green' : 'default'}>
          {isActive ? '激活' : '未激活'}
        </Tag>
      )
    },
    {
      title: '变量',
      dataIndex: 'variables',
      key: 'variables',
      render: (variables: string[]) => (
        <div>
          {variables.slice(0, 3).map(variable => (
            <Tag key={variable} style={{ fontSize: '12px', padding: '2px 6px' }}>{variable}</Tag>
          ))}
          {variables.length > 3 && <Tag style={{ fontSize: '12px', padding: '2px 6px' }}>+{variables.length - 3}</Tag>}
        </div>
      )
    },
    {
      title: '更新时间',
      dataIndex: 'updated_at',
      key: 'updated_at',
      sorter: (a: Prompt, b: Prompt) => new Date(a.updated_at).getTime() - new Date(b.updated_at).getTime(),
      defaultSortOrder: 'descend' as const,
      render: (date: string) => new Date(date).toLocaleString()
    },
    {
      title: '操作',
      key: 'actions',
      render: (_, record) => (
        <Space size="small">
          <Button 
            type="text" 
            icon={<EyeOutlined />} 
            size="small"
            onClick={() => handlePreview(record)}
          >
            预览
          </Button>
          <Button 
            type="text" 
            icon={<EditOutlined />} 
            size="small"
            onClick={() => handleEdit(record)}
          >
            编辑
          </Button>
          <Button 
            type="text" 
            icon={<HistoryOutlined />} 
            size="small"
            onClick={() => handleVersionHistory(record.name)}
          >
            版本
          </Button>
          {!record.is_active && (
            <Button 
              type="text" 
              icon={<CheckOutlined />} 
              size="small"
              onClick={() => handleActivate(record.id)}
            >
              激活
            </Button>
          )}
          <Popconfirm
            title="确定要删除这个提示词吗？"
            onConfirm={() => handleDelete(record.id)}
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
        </Space>
      )
    }
  ];

  const handleCreate = () => {
    setEditingPrompt(null);
    form.resetFields();
    setModalVisible(true);
  };

  const handleEdit = (prompt: Prompt) => {
    setEditingPrompt(prompt);
    form.setFieldsValue(prompt);
    setModalVisible(true);
  };

  const handleDelete = async (id: string) => {
    try {
      await promptApi.deletePrompt(id);
      message.success('提示词删除成功');
      loadPrompts();
    } catch (error) {
      console.error('删除提示词失败:', error);
      message.error('删除失败');
    }
  };

  const handleActivate = async (id: string) => {
    try {
      await promptApi.activatePrompt(id);
      message.success('提示词激活成功');
      loadPrompts();
    } catch (error) {
      console.error('激活提示词失败:', error);
      message.error('激活失败');
    }
  };

  const handlePreview = async (prompt: Prompt) => {
    try {
      const response = await promptApi.previewPrompt(prompt.template);
      setPreviewData(response.data.data);
      setPreviewVisible(true);
    } catch (error) {
      console.error('预览失败:', error);
      message.error('预览失败');
    }
  };

  const handleVersionHistory = async (promptName: string) => {
    try {
      setLoading(true);
      // 临时解决方案：从所有提示词中筛选出同名的版本
      const allPromptsResponse = await promptApi.getAllPrompts();
      const allPrompts = allPromptsResponse.data.data;
      const versions = allPrompts.filter((prompt: Prompt) => prompt.name === promptName);
      
      setVersionHistory(versions);
      setCurrentPromptName(promptName);
      setVersionVisible(true);
    } catch (error) {
      console.error('获取版本历史失败:', error);
      message.error('获取版本历史失败');
    } finally {
      setLoading(false);
    }
  };

  const handleSave = async (values: any) => {
    try {
      setLoading(true);
      
      if (editingPrompt) {
        await promptApi.updatePrompt(editingPrompt.id, values);
        message.success('提示词更新成功');
      } else {
        await promptApi.createPrompt(values);
        message.success('提示词创建成功');
      }
      
      setModalVisible(false);
      form.resetFields();
      loadPrompts();
    } catch (error) {
      console.error('保存提示词失败:', error);
      message.error('保存失败');
    } finally {
      setLoading(false);
    }
  };

  // MA 提示词编辑
  const handleEditMaPrompt = (prompt: MAPrompt) => {
    setEditingMaPrompt(prompt);
    maPromptForm.setFieldsValue({
      name: prompt.name,
      template: prompt.template,
      userMessage: prompt.userMessage || ''
    });
    setMaPromptModalVisible(true);
  };

  // MA 提示词保存
  const handleSaveMaPrompt = async (values: any) => {
    if (!editingMaPrompt) return;
    
    try {
      setMaLoading(true);
      await maApi.prompts.update(editingMaPrompt.id, {
        name: values.name,
        template: values.template,
        userMessage: values.userMessage || null
      });
      message.success('MA 提示词更新成功');
      setMaPromptModalVisible(false);
      maPromptForm.resetFields();
      loadMAData();
    } catch (error) {
      console.error('保存 MA 提示词失败:', error);
      message.error('保存失败');
    } finally {
      setMaLoading(false);
    }
  };

  // 行为准则编辑
  const handleEditBehaviorPrinciple = (principle: MABehaviorPrinciple) => {
    setEditingBehaviorPrinciple(principle);
    behaviorPrincipleForm.setFieldsValue({
      principlesContent: principle.principlesContent
    });
    setBehaviorPrincipleModalVisible(true);
  };

  // 行为准则保存
  const handleSaveBehaviorPrinciple = async (values: any) => {
    if (!editingBehaviorPrinciple) return;
    
    try {
      setMaLoading(true);
      await maApi.behaviorPrinciples.update(editingBehaviorPrinciple.id, {
        principlesContent: values.principlesContent
      });
      message.success('行为准则更新成功');
      setBehaviorPrincipleModalVisible(false);
      behaviorPrincipleForm.resetFields();
      loadMAData();
    } catch (error) {
      console.error('保存行为准则失败:', error);
      message.error('保存失败');
    } finally {
      setMaLoading(false);
    }
  };

  // 打开创建新版本模态框
  const handleOpenCreateVersion = (promptType: 'facilitator' | 'customer' | 'facilitator_trust' | 'facilitator_stage' | 'facilitator_state' | 'facilitator_info_extractor' | 'facilitator_divergence') => {
    setCreateVersionType(promptType);
    createVersionForm.resetFields();
    setCreateMaVersionModalVisible(true);
  };

  // 创建新版本
  const handleCreateMaVersion = async (values: any) => {
    try {
      setMaLoading(true);
      await maApi.prompts.createVersion(createVersionType, {
        name: values.name,
        template: values.template,
        userMessage: values.userMessage || null
      });
      message.success('创建新版本成功');
      setCreateMaVersionModalVisible(false);
      createVersionForm.resetFields();
      loadMAData();
    } catch (error) {
      console.error('创建版本失败:', error);
      message.error('创建版本失败');
    } finally {
      setMaLoading(false);
    }
  };

  // 激活版本
  const handleActivateMaVersion = async (id: string) => {
    try {
      setMaLoading(true);
      await maApi.prompts.activate(id);
      message.success('激活版本成功');
      loadMAData();
    } catch (error) {
      console.error('激活版本失败:', error);
      message.error('激活版本失败');
    } finally {
      setMaLoading(false);
    }
  };

  // 复制版本
  const handleDuplicateMaVersion = async (id: string) => {
    try {
      setMaLoading(true);
      await maApi.prompts.duplicate(id);
      message.success('复制版本成功');
      loadMAData();
    } catch (error) {
      console.error('复制版本失败:', error);
      message.error('复制版本失败');
    } finally {
      setMaLoading(false);
    }
  };

  // 删除版本
  const handleDeleteMaVersion = async (id: string) => {
    try {
      setMaLoading(true);
      await maApi.prompts.delete(id);
      message.success('删除版本成功');
      loadMAData();
    } catch (error: any) {
      console.error('删除版本失败:', error);
      message.error(error.response?.data?.message || '删除版本失败');
    } finally {
      setMaLoading(false);
    }
  };

  // 统一变量格式为 {{xxx_xxx}}
  const normalizeVariableFormat = (content: string): string => {
    let result = content;
    
    // 1. 将 ${xxx} 格式转换为 {{xxx}}
    result = result.replace(/\$\{([^}]+)\}/g, '{{$1}}');
    
    // 2. 将 {{}} 内的驼峰命名转换为下划线命名，并转小写
    result = result.replace(/\{\{([^}]+)\}\}/g, (match, varName) => {
      // 驼峰转下划线：在大写字母前插入下划线，然后全部转小写
      const snakeCase = varName
        .replace(/([A-Z])/g, '_$1')
        .toLowerCase()
        .replace(/^_/, ''); // 移除开头可能多余的下划线
      return `{{${snakeCase}}}`;
    });
    
    return result;
  };

  // 转义HTML特殊字符
  const escapeHtmlForExport = (text: string) => {
    return text
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#039;')
      .replace(/\n/g, '<br/>');
  };

  // 导出 MA 提示词为 HTML 表格
  const handleExportMAPrompts = () => {
    const variantLabel = activeVariant === 'classic' ? '经典版 (Classic)' : 'H版 (Harassment)';
    
    // 获取当前 variant 的中文和英文提示词
    const zhPrompts = maPrompts.filter(
      p => p.variant === activeVariant && p.language === 'zh' && p.isActive
    );
    const enPrompts = maPrompts.filter(
      p => p.variant === activeVariant && p.language === 'en' && p.isActive
    );
    
    // 获取当前 variant 的中文和英文行为准则
    const zhPrinciples = maBehaviorPrinciples.filter(
      p => p.variant === activeVariant && p.language === 'zh'
    );
    const enPrinciples = maBehaviorPrinciples.filter(
      p => p.variant === activeVariant && p.language === 'en'
    );
    
    // 提示词类型映射
    const promptTypeLabels: Record<string, string> = {
      'facilitator': 'Facilitator (协调者)',
      'customer': 'Customer (客户)',
      'facilitator_trust': 'Multi-F: Trust (信任度判定)',
      'facilitator_stage': 'Multi-F: Stage (环节判定)',
      'facilitator_state': 'Multi-F: State (状态更新)',
      'facilitator_info_extractor': 'Multi-F: Info Extractor (信息提取)',
      'facilitator_divergence': 'Multi-F: Divergence (发散判定)'
    };
    
    // 根据 variant 确定环节类型顺序
    const stageTypes = activeVariant === 'classic' 
      ? ['opening', 'probing', 'value_demonstration', 'objection_handling', 'closing', 'ending', 'other']
      : ['emotional_containment', 'issue_framing', 'option_offering', 'boundary_escalation', 'closure_documentation', 'ending'];
    
    // 构建 HTML 内容
    let html = `<!DOCTYPE html>
<html>
<head>
  <meta charset="UTF-8">
  <title>Multi-Agent 提示词导出 - ${variantLabel}</title>
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; padding: 20px; max-width: 1400px; margin: 0 auto; }
    h1 { color: #333; border-bottom: 2px solid #1890ff; padding-bottom: 10px; }
    h2 { color: #1890ff; margin-top: 30px; border-bottom: 1px solid #ddd; padding-bottom: 8px; }
    .meta { color: #666; margin-bottom: 20px; }
    table { width: 100%; border-collapse: collapse; margin-top: 15px; margin-bottom: 30px; }
    th, td { border: 1px solid #ddd; padding: 12px; text-align: left; vertical-align: top; }
    th { background-color: #f5f5f5; font-weight: bold; }
    td { background-color: #fff; }
    .content { font-family: 'SF Mono', Monaco, 'Courier New', monospace; font-size: 13px; line-height: 1.6; white-space: pre-wrap; word-break: break-word; }
    .col-type { width: 150px; }
    .col-content { width: calc(50% - 75px); }
  </style>
</head>
<body>
  <h1>Multi-Agent 提示词导出</h1>
  <div class="meta">
    <p><strong>变体:</strong> ${variantLabel}</p>
    <p><strong>导出时间:</strong> ${new Date().toLocaleString('zh-CN')}</p>
  </div>

  <h2>📋 提示词模板</h2>
  <table>
    <thead>
      <tr>
        <th class="col-type">提示词类型</th>
        <th class="col-content">提示词（CN）</th>
        <th class="col-content">提示词（global）</th>
      </tr>
    </thead>
    <tbody>`;

    const promptTypes = ['facilitator', 'customer', 'facilitator_trust', 'facilitator_stage', 'facilitator_state', 'facilitator_info_extractor', 'facilitator_divergence'];
    for (const promptType of promptTypes) {
      const zhPrompt = zhPrompts.find(p => p.promptType === promptType);
      const enPrompt = enPrompts.find(p => p.promptType === promptType);
      
      const zhContent = zhPrompt ? normalizeVariableFormat(zhPrompt.template) : '（未配置）';
      const enContent = enPrompt ? normalizeVariableFormat(enPrompt.template) : '(Not configured)';
      
      html += `
      <tr>
        <td class="col-type">${promptTypeLabels[promptType] || promptType}</td>
        <td class="col-content"><div class="content">${escapeHtmlForExport(zhContent)}</div></td>
        <td class="col-content"><div class="content">${escapeHtmlForExport(enContent)}</div></td>
      </tr>`;
    }

    html += `
    </tbody>
  </table>

  <h2>📋 行为准则</h2>
  <table>
    <thead>
      <tr>
        <th class="col-type">环节类型</th>
        <th class="col-content">行为准则（CN）</th>
        <th class="col-content">行为准则（global）</th>
      </tr>
    </thead>
    <tbody>`;

    for (const stageType of stageTypes) {
      const zhPrinciple = zhPrinciples.find(p => p.stageType === stageType);
      const enPrinciple = enPrinciples.find(p => p.stageType === stageType);
      
      const stageLabel = MA_STAGE_LABELS[stageType as MAStageType] || stageType;
      const zhContent = zhPrinciple ? normalizeVariableFormat(zhPrinciple.principlesContent) : '（未配置）';
      const enContent = enPrinciple ? normalizeVariableFormat(enPrinciple.principlesContent) : '(Not configured)';
      
      // 环节类型显示：变量名 + 中文标签
      html += `
      <tr>
        <td class="col-type"><code>${stageType}</code><br/><span style="color:#666;font-size:12px">${stageLabel}</span></td>
        <td class="col-content"><div class="content">${escapeHtmlForExport(zhContent)}</div></td>
        <td class="col-content"><div class="content">${escapeHtmlForExport(enContent)}</div></td>
      </tr>`;
    }

    html += `
    </tbody>
  </table>
</body>
</html>`;
    
    // 创建并下载文件
    const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `ma-prompts-${activeVariant}-${new Date().toISOString().slice(0, 10)}.html`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    
    message.success(`已导出 ${variantLabel} 提示词（含中英文）`);
  };

  const handlePreviewTemplate = async () => {
    const template = form.getFieldValue('template');
    if (!template) {
      message.warning('请先输入模板内容');
      return;
    }

    try {
      const response = await promptApi.previewPrompt(template);
      setPreviewData(response.data.data);
      setPreviewVisible(true);
    } catch (error) {
      console.error('预览失败:', error);
      message.error('预览失败');
    }
  };

  // 按分类分组显示
  const groupedPrompts = PROMPT_CATEGORIES.map(category => ({
    ...category,
    prompts: prompts.filter(p => p.category === category.value)
  }));

  return (
    <div>
      <div style={{ marginBottom: 16, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <Title level={3}>提示词管理</Title>
        <Button 
          type="primary" 
          icon={<PlusOutlined />} 
          onClick={handleCreate}
        >
          新建提示词
        </Button>
      </div>

      {/* 使用说明卡片 */}
      <Card 
        title="💡 提示词使用说明" 
        size="small" 
        style={{ marginBottom: 24, backgroundColor: '#f6ffed', borderColor: '#b7eb8f' }}
      >
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: '16px' }}>
          {PROMPT_CATEGORIES.map(category => (
            <div key={category.value} style={{ display: 'flex', alignItems: 'flex-start', gap: '8px' }}>
              <Tag color={category.color} style={{ marginTop: '2px' }}>{category.label}</Tag>
              <div style={{ flex: 1 }}>
                <div style={{ fontSize: '13px', fontWeight: 'bold', color: '#333', marginBottom: '2px' }}>
                  {category.usage}
                </div>
                <div style={{ fontSize: '12px', color: '#666', lineHeight: '1.4' }}>
                  {category.description}
                </div>
              </div>
            </div>
          ))}
        </div>
        <div style={{ marginTop: '12px', padding: '8px', backgroundColor: '#fff', borderRadius: '4px', fontSize: '12px', color: '#666' }}>
          <div style={{ marginBottom: '8px' }}>
            <strong>🔄 生效规则：</strong>每个分类只能有一个激活的提示词，激活新提示词会自动停用同类别的其他提示词。修改提示词后，下次AI对话立即生效。
          </div>
          <div>
            <strong>📍 AI对话流程：</strong>
            <span style={{ color: '#1890ff' }}>系统提示词</span> → 定义AI完整行为逻辑 → 
            <span style={{ color: '#666' }}>用户消息</span> → 
            <span style={{ color: '#fa8c16' }}>AI回复</span>
          </div>
        </div>
      </Card>

      <Tabs
        defaultActiveKey="all"
        items={[
          {
            key: 'all',
            label: '全部',
            children: (
              <Table
                columns={columns}
                dataSource={prompts}
                rowKey="id"
                loading={loading}
                pagination={{ pageSize: 10 }}
              />
            )
          },
          ...groupedPrompts.map(group => ({
            key: group.value,
            label: (
              <span>
                <Tag color={group.color}>{group.label}</Tag>
                ({group.prompts.length})
              </span>
            ),
            children: (
              <div>
                {/* 分类说明卡片 */}
                <Card 
                  size="small" 
                  style={{ marginBottom: 16, backgroundColor: '#fafafa' }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                    <Tag color={group.color} style={{ margin: 0 }}>{group.label}</Tag>
                    <div style={{ flex: 1 }}>
                      <div style={{ fontSize: '14px', color: '#333', marginBottom: '4px' }}>
                        <strong>{group.usage}</strong>
                      </div>
                      <div style={{ fontSize: '12px', color: '#666' }}>
                        {group.description}
                      </div>
                    </div>
                  </div>
                </Card>
                
                <Table
                  columns={columns}
                  dataSource={group.prompts}
                  rowKey="id"
                  loading={loading}
                  pagination={{ pageSize: 10 }}
                />
              </div>
            )
          })),
          // Multi-Agent 页签
          {
            key: 'multi-agent',
            label: (
              <span>
                <RobotOutlined style={{ marginRight: 4 }} />
                Multi-Agent
              </span>
            ),
            children: (
              <Spin spinning={maLoading}>
                <div>
                  {/* 说明卡片 */}
                  <Card size="small" style={{ marginBottom: 16, backgroundColor: '#f6ffed', border: '1px solid #b7eb8f' }}>
                    <div style={{ fontSize: '14px', color: '#333' }}>
                      <strong>🤖 Multi-Agent 提示词配置</strong>
                      <div style={{ fontSize: '12px', color: '#666', marginTop: 4 }}>
                        Facilitator 负责环节判定和认知状态更新；Customer 根据环节类型行为准则生成回复。
                      </div>
                    </div>
                  </Card>

                  {/* Variant + Language 切换器 */}
                  <Card size="small" style={{ marginBottom: 16 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                      <Space align="center" wrap>
                        <span style={{ fontWeight: 500 }}>🔀 变体：</span>
                        <Radio.Group
                          value={activeVariant}
                          onChange={(e) => handleVariantChange(e.target.value)}
                          optionType="button"
                          buttonStyle="solid"
                        >
                          <Radio.Button value="classic">经典版</Radio.Button>
                          <Radio.Button value="h">H版</Radio.Button>
                        </Radio.Group>
                        <span style={{ fontWeight: 500, marginLeft: 16 }}>🌐 语言：</span>
                        <Radio.Group
                          value={activeLanguage}
                          onChange={(e) => handleLanguageChange(e.target.value)}
                          optionType="button"
                          buttonStyle="solid"
                        >
                          <Radio.Button value="zh">中文</Radio.Button>
                          <Radio.Button value="en">English</Radio.Button>
                        </Radio.Group>
                        <Tag color={activeVariant === 'classic' ? 'blue' : 'purple'}>
                          {activeVariant === 'classic' ? '经典版' : 'H版'} / {activeLanguage === 'zh' ? '中文' : '英文'}
                        </Tag>
                      </Space>
                      <Button 
                        icon={<DownloadOutlined />}
                        onClick={handleExportMAPrompts}
                      >
                        导出当前组
                      </Button>
                    </div>
                  </Card>

                  {/* Facilitator 提示词版本 */}
                  <Card 
                    title={
                      <Space>
                        <Tag color="blue">Facilitator</Tag>
                        <span>协调者提示词</span>
                      </Space>
                    }
                    extra={
                      <Button 
                        type="primary" 
                        size="small" 
                        icon={<PlusOutlined />}
                        onClick={() => handleOpenCreateVersion('facilitator')}
                      >
                        新建版本
                      </Button>
                    }
                    style={{ marginBottom: 16 }}
                  >
                    <Table
                      size="small"
                      dataSource={maPrompts.filter(p => p.promptType === 'facilitator' && p.variant === activeVariant && p.language === activeLanguage)}
                      rowKey="id"
                      pagination={false}
                      columns={[
                        {
                          title: '版本',
                          dataIndex: 'version',
                          width: 80,
                          render: (v: number) => <Tag>v{v}</Tag>
                        },
                        {
                          title: '名称',
                          dataIndex: 'name',
                          ellipsis: true
                        },
                        {
                          title: '状态',
                          dataIndex: 'isActive',
                          width: 80,
                          render: (active: boolean) => 
                            active ? <Tag color="green">激活</Tag> : <Tag>未激活</Tag>
                        },
                        {
                          title: '更新时间',
                          dataIndex: 'updatedAt',
                          width: 160,
                          sorter: (a: MAPrompt, b: MAPrompt) => new Date(a.updatedAt).getTime() - new Date(b.updatedAt).getTime(),
                          defaultSortOrder: 'descend' as const,
                          render: (date: Date) => new Date(date).toLocaleString()
                        },
                        {
                          title: '操作',
                          width: 200,
                          render: (_: any, record: MAPrompt) => (
                            <Space size="small">
                              <Button size="small" icon={<EditOutlined />} onClick={() => handleEditMaPrompt(record)}>
                                编辑
                              </Button>
                              <Button size="small" icon={<HistoryOutlined />} onClick={() => openVersionHistory('ma_prompts', record.id, `${record.name} 版本历史`)}>
                                历史
                              </Button>
                              {!record.isActive && (
                                <Button size="small" type="primary" icon={<CheckOutlined />} onClick={() => handleActivateMaVersion(record.id)}>
                                  激活
                                </Button>
                              )}
                              <Button size="small" onClick={() => handleDuplicateMaVersion(record.id)}>
                                复制
                              </Button>
                              {!record.isActive && (
                                <Popconfirm
                                  title="确定删除此版本？"
                                  onConfirm={() => handleDeleteMaVersion(record.id)}
                                >
                                  <Button size="small" danger icon={<DeleteOutlined />} />
                                </Popconfirm>
                              )}
                            </Space>
                          )
                        }
                      ]}
                    />
                  </Card>

                  {/* Customer 提示词版本 */}
                  <Card 
                    title={
                      <Space>
                        <Tag color="green">Customer</Tag>
                        <span>客户提示词</span>
                      </Space>
                    }
                    extra={
                      <Button 
                        type="primary" 
                        size="small" 
                        icon={<PlusOutlined />}
                        onClick={() => handleOpenCreateVersion('customer')}
                      >
                        新建版本
                      </Button>
                    }
                    style={{ marginBottom: 16 }}
                  >
                    <Table
                      size="small"
                      dataSource={maPrompts.filter(p => p.promptType === 'customer' && p.variant === activeVariant && p.language === activeLanguage)}
                      rowKey="id"
                      pagination={false}
                      columns={[
                        {
                          title: '版本',
                          dataIndex: 'version',
                          width: 80,
                          render: (v: number) => <Tag>v{v}</Tag>
                        },
                        {
                          title: '名称',
                          dataIndex: 'name',
                          ellipsis: true
                        },
                        {
                          title: '状态',
                          dataIndex: 'isActive',
                          width: 80,
                          render: (active: boolean) => 
                            active ? <Tag color="green">激活</Tag> : <Tag>未激活</Tag>
                        },
                        {
                          title: '更新时间',
                          dataIndex: 'updatedAt',
                          width: 160,
                          sorter: (a: MAPrompt, b: MAPrompt) => new Date(a.updatedAt).getTime() - new Date(b.updatedAt).getTime(),
                          defaultSortOrder: 'descend' as const,
                          render: (date: Date) => new Date(date).toLocaleString()
                        },
                        {
                          title: '操作',
                          width: 200,
                          render: (_: any, record: MAPrompt) => (
                            <Space size="small">
                              <Button size="small" icon={<EditOutlined />} onClick={() => handleEditMaPrompt(record)}>
                                编辑
                              </Button>
                              <Button size="small" icon={<HistoryOutlined />} onClick={() => openVersionHistory('ma_prompts', record.id, `${record.name} 版本历史`)}>
                                历史
                              </Button>
                              {!record.isActive && (
                                <Button size="small" type="primary" icon={<CheckOutlined />} onClick={() => handleActivateMaVersion(record.id)}>
                                  激活
                                </Button>
                              )}
                              <Button size="small" onClick={() => handleDuplicateMaVersion(record.id)}>
                                复制
                              </Button>
                              {!record.isActive && (
                                <Popconfirm
                                  title="确定删除此版本？"
                                  onConfirm={() => handleDeleteMaVersion(record.id)}
                                >
                                  <Button size="small" danger icon={<DeleteOutlined />} />
                                </Popconfirm>
                              )}
                            </Space>
                          )
                        }
                      ]}
                    />
                  </Card>

                  {/* Multi-F 并行模式提示词 */}
                  <Card size="small" style={{ marginBottom: 16, backgroundColor: '#f0f5ff', border: '1px solid #adc6ff' }}>
                    <div style={{ fontSize: '14px', color: '#333' }}>
                      <strong>🔀 Multi-Facilitator 并行模式提示词</strong>
                      <div style={{ fontSize: '12px', color: '#666', marginTop: 4 }}>
                        将 Facilitator 拆分为三个独立子任务并行调用：信任度判定、环节信息判定、认知状态更新。
                      </div>
                    </div>
                  </Card>

                  {/* Multi-F: Trust Evaluator */}
                  <Card 
                    title={
                      <Space>
                        <Tag color="purple">Multi-F: Trust</Tag>
                        <span>信任度判定</span>
                      </Space>
                    }
                    extra={
                      <Button 
                        type="primary" 
                        size="small" 
                        icon={<PlusOutlined />}
                        onClick={() => handleOpenCreateVersion('facilitator_trust')}
                      >
                        新建版本
                      </Button>
                    }
                    style={{ marginBottom: 16 }}
                  >
                    <Table
                      size="small"
                      dataSource={maPrompts.filter(p => p.promptType === 'facilitator_trust' && p.variant === activeVariant && p.language === activeLanguage)}
                      rowKey="id"
                      pagination={false}
                      columns={[
                        {
                          title: '版本',
                          dataIndex: 'version',
                          width: 80,
                          render: (v: number) => <Tag>v{v}</Tag>
                        },
                        {
                          title: '名称',
                          dataIndex: 'name',
                          ellipsis: true
                        },
                        {
                          title: '状态',
                          dataIndex: 'isActive',
                          width: 80,
                          render: (active: boolean) => 
                            active ? <Tag color="green">激活</Tag> : <Tag>未激活</Tag>
                        },
                        {
                          title: '更新时间',
                          dataIndex: 'updatedAt',
                          width: 160,
                          sorter: (a: MAPrompt, b: MAPrompt) => new Date(a.updatedAt).getTime() - new Date(b.updatedAt).getTime(),
                          defaultSortOrder: 'descend' as const,
                          render: (date: Date) => new Date(date).toLocaleString()
                        },
                        {
                          title: '操作',
                          width: 200,
                          render: (_: any, record: MAPrompt) => (
                            <Space size="small">
                              <Button size="small" icon={<EditOutlined />} onClick={() => handleEditMaPrompt(record)}>
                                编辑
                              </Button>
                              <Button size="small" icon={<HistoryOutlined />} onClick={() => openVersionHistory('ma_prompts', record.id, `${record.name} 版本历史`)}>
                                历史
                              </Button>
                              {!record.isActive && (
                                <Button size="small" type="primary" icon={<CheckOutlined />} onClick={() => handleActivateMaVersion(record.id)}>
                                  激活
                                </Button>
                              )}
                              <Button size="small" onClick={() => handleDuplicateMaVersion(record.id)}>
                                复制
                              </Button>
                              {!record.isActive && (
                                <Popconfirm
                                  title="确定删除此版本？"
                                  onConfirm={() => handleDeleteMaVersion(record.id)}
                                >
                                  <Button size="small" danger icon={<DeleteOutlined />} />
                                </Popconfirm>
                              )}
                            </Space>
                          )
                        }
                      ]}
                    />
                  </Card>

                  {/* Multi-F: Stage Evaluator */}
                  <Card 
                    title={
                      <Space>
                        <Tag color="orange">Multi-F: Stage</Tag>
                        <span>环节信息判定</span>
                      </Space>
                    }
                    extra={
                      <Button 
                        type="primary" 
                        size="small" 
                        icon={<PlusOutlined />}
                        onClick={() => handleOpenCreateVersion('facilitator_stage')}
                      >
                        新建版本
                      </Button>
                    }
                    style={{ marginBottom: 16 }}
                  >
                    <Table
                      size="small"
                      dataSource={maPrompts.filter(p => p.promptType === 'facilitator_stage' && p.variant === activeVariant && p.language === activeLanguage)}
                      rowKey="id"
                      pagination={false}
                      columns={[
                        {
                          title: '版本',
                          dataIndex: 'version',
                          width: 80,
                          render: (v: number) => <Tag>v{v}</Tag>
                        },
                        {
                          title: '名称',
                          dataIndex: 'name',
                          ellipsis: true
                        },
                        {
                          title: '状态',
                          dataIndex: 'isActive',
                          width: 80,
                          render: (active: boolean) => 
                            active ? <Tag color="green">激活</Tag> : <Tag>未激活</Tag>
                        },
                        {
                          title: '更新时间',
                          dataIndex: 'updatedAt',
                          width: 160,
                          sorter: (a: MAPrompt, b: MAPrompt) => new Date(a.updatedAt).getTime() - new Date(b.updatedAt).getTime(),
                          defaultSortOrder: 'descend' as const,
                          render: (date: Date) => new Date(date).toLocaleString()
                        },
                        {
                          title: '操作',
                          width: 200,
                          render: (_: any, record: MAPrompt) => (
                            <Space size="small">
                              <Button size="small" icon={<EditOutlined />} onClick={() => handleEditMaPrompt(record)}>
                                编辑
                              </Button>
                              <Button size="small" icon={<HistoryOutlined />} onClick={() => openVersionHistory('ma_prompts', record.id, `${record.name} 版本历史`)}>
                                历史
                              </Button>
                              {!record.isActive && (
                                <Button size="small" type="primary" icon={<CheckOutlined />} onClick={() => handleActivateMaVersion(record.id)}>
                                  激活
                                </Button>
                              )}
                              <Button size="small" onClick={() => handleDuplicateMaVersion(record.id)}>
                                复制
                              </Button>
                              {!record.isActive && (
                                <Popconfirm
                                  title="确定删除此版本？"
                                  onConfirm={() => handleDeleteMaVersion(record.id)}
                                >
                                  <Button size="small" danger icon={<DeleteOutlined />} />
                                </Popconfirm>
                              )}
                            </Space>
                          )
                        }
                      ]}
                    />
                  </Card>

                  {/* Multi-F: State Updater */}
                  <Card 
                    title={
                      <Space>
                        <Tag color="cyan">Multi-F: State</Tag>
                        <span>认知状态更新</span>
                      </Space>
                    }
                    extra={
                      <Button 
                        type="primary" 
                        size="small" 
                        icon={<PlusOutlined />}
                        onClick={() => handleOpenCreateVersion('facilitator_state')}
                      >
                        新建版本
                      </Button>
                    }
                    style={{ marginBottom: 16 }}
                  >
                    <Table
                      size="small"
                      dataSource={maPrompts.filter(p => p.promptType === 'facilitator_state' && p.variant === activeVariant && p.language === activeLanguage)}
                      rowKey="id"
                      pagination={false}
                      columns={[
                        {
                          title: '版本',
                          dataIndex: 'version',
                          width: 80,
                          render: (v: number) => <Tag>v{v}</Tag>
                        },
                        {
                          title: '名称',
                          dataIndex: 'name',
                          ellipsis: true
                        },
                        {
                          title: '状态',
                          dataIndex: 'isActive',
                          width: 80,
                          render: (active: boolean) => 
                            active ? <Tag color="green">激活</Tag> : <Tag>未激活</Tag>
                        },
                        {
                          title: '更新时间',
                          dataIndex: 'updatedAt',
                          width: 160,
                          sorter: (a: MAPrompt, b: MAPrompt) => new Date(a.updatedAt).getTime() - new Date(b.updatedAt).getTime(),
                          defaultSortOrder: 'descend' as const,
                          render: (date: Date) => new Date(date).toLocaleString()
                        },
                        {
                          title: '操作',
                          width: 200,
                          render: (_: any, record: MAPrompt) => (
                            <Space size="small">
                              <Button size="small" icon={<EditOutlined />} onClick={() => handleEditMaPrompt(record)}>
                                编辑
                              </Button>
                              <Button size="small" icon={<HistoryOutlined />} onClick={() => openVersionHistory('ma_prompts', record.id, `${record.name} 版本历史`)}>
                                历史
                              </Button>
                              {!record.isActive && (
                                <Button size="small" type="primary" icon={<CheckOutlined />} onClick={() => handleActivateMaVersion(record.id)}>
                                  激活
                                </Button>
                              )}
                              <Button size="small" onClick={() => handleDuplicateMaVersion(record.id)}>
                                复制
                              </Button>
                              {!record.isActive && (
                                <Popconfirm
                                  title="确定删除此版本？"
                                  onConfirm={() => handleDeleteMaVersion(record.id)}
                                >
                                  <Button size="small" danger icon={<DeleteOutlined />} />
                                </Popconfirm>
                              )}
                            </Space>
                          )
                        }
                      ]}
                    />
                  </Card>

                  {/* Multi-F: Info Extractor */}
                  <Card
                    title={
                      <Space>
                        <Tag color="lime">Multi-F: Info Extractor</Tag>
                        <span>信息提取器</span>
                      </Space>
                    }
                    extra={
                      <Button 
                        type="primary" 
                        size="small" 
                        icon={<PlusOutlined />}
                        onClick={() => handleOpenCreateVersion('facilitator_info_extractor')}
                      >
                        新建版本
                      </Button>
                    }
                    style={{ marginBottom: 16 }}
                  >
                    <Table
                      size="small"
                      dataSource={maPrompts.filter(p => p.promptType === 'facilitator_info_extractor' && p.variant === activeVariant && p.language === activeLanguage)}
                      rowKey="id"
                      pagination={false}
                      columns={[
                        {
                          title: '版本',
                          dataIndex: 'version',
                          width: 80,
                          render: (v: number) => <Tag>v{v}</Tag>
                        },
                        {
                          title: '名称',
                          dataIndex: 'name',
                          ellipsis: true
                        },
                        {
                          title: '状态',
                          dataIndex: 'isActive',
                          width: 80,
                          render: (active: boolean) => 
                            active ? <Tag color="green">激活</Tag> : <Tag>未激活</Tag>
                        },
                        {
                          title: '更新时间',
                          dataIndex: 'updatedAt',
                          width: 160,
                          sorter: (a: MAPrompt, b: MAPrompt) => new Date(a.updatedAt).getTime() - new Date(b.updatedAt).getTime(),
                          defaultSortOrder: 'descend' as const,
                          render: (date: Date) => new Date(date).toLocaleString()
                        },
                        {
                          title: '操作',
                          width: 200,
                          render: (_: any, record: MAPrompt) => (
                            <Space size="small">
                              <Button size="small" icon={<EditOutlined />} onClick={() => handleEditMaPrompt(record)}>
                                编辑
                              </Button>
                              <Button size="small" icon={<HistoryOutlined />} onClick={() => openVersionHistory('ma_prompts', record.id, `${record.name} 版本历史`)}>
                                历史
                              </Button>
                              {!record.isActive && (
                                <Button size="small" type="primary" icon={<CheckOutlined />} onClick={() => handleActivateMaVersion(record.id)}>
                                  激活
                                </Button>
                              )}
                              <Button size="small" onClick={() => handleDuplicateMaVersion(record.id)}>
                                复制
                              </Button>
                              {!record.isActive && (
                                <Popconfirm
                                  title="确定删除此版本？"
                                  onConfirm={() => handleDeleteMaVersion(record.id)}
                                >
                                  <Button size="small" danger icon={<DeleteOutlined />} />
                                </Popconfirm>
                              )}
                            </Space>
                          )
                        }
                      ]}
                    />
                  </Card>

                  {/* Multi-F: Divergence Detector */}
                  <Card
                    title={
                      <Space>
                        <Tag color="magenta">Multi-F: Divergence</Tag>
                        <span>发散判定器</span>
                      </Space>
                    }
                    extra={
                      <Button 
                        type="primary" 
                        size="small" 
                        icon={<PlusOutlined />}
                        onClick={() => handleOpenCreateVersion('facilitator_divergence')}
                      >
                        新建版本
                      </Button>
                    }
                    style={{ marginBottom: 16 }}
                  >
                    <Table
                      size="small"
                      dataSource={maPrompts.filter(p => p.promptType === 'facilitator_divergence' && p.variant === activeVariant && p.language === activeLanguage)}
                      rowKey="id"
                      pagination={false}
                      columns={[
                        {
                          title: '版本',
                          dataIndex: 'version',
                          width: 80,
                          render: (v: number) => <Tag>v{v}</Tag>
                        },
                        {
                          title: '名称',
                          dataIndex: 'name',
                          ellipsis: true
                        },
                        {
                          title: '状态',
                          dataIndex: 'isActive',
                          width: 80,
                          render: (active: boolean) => 
                            active ? <Tag color="green">激活</Tag> : <Tag>未激活</Tag>
                        },
                        {
                          title: '更新时间',
                          dataIndex: 'updatedAt',
                          width: 160,
                          sorter: (a: MAPrompt, b: MAPrompt) => new Date(a.updatedAt).getTime() - new Date(b.updatedAt).getTime(),
                          defaultSortOrder: 'descend' as const,
                          render: (date: Date) => new Date(date).toLocaleString()
                        },
                        {
                          title: '操作',
                          width: 200,
                          render: (_: any, record: MAPrompt) => (
                            <Space size="small">
                              <Button size="small" icon={<EditOutlined />} onClick={() => handleEditMaPrompt(record)}>
                                编辑
                              </Button>
                              <Button size="small" icon={<HistoryOutlined />} onClick={() => openVersionHistory('ma_prompts', record.id, `${record.name} 版本历史`)}>
                                历史
                              </Button>
                              {!record.isActive && (
                                <Button size="small" type="primary" icon={<CheckOutlined />} onClick={() => handleActivateMaVersion(record.id)}>
                                  激活
                                </Button>
                              )}
                              <Button size="small" onClick={() => handleDuplicateMaVersion(record.id)}>
                                复制
                              </Button>
                              {!record.isActive && (
                                <Popconfirm
                                  title="确定删除此版本？"
                                  onConfirm={() => handleDeleteMaVersion(record.id)}
                                >
                                  <Button size="small" danger icon={<DeleteOutlined />} />
                                </Popconfirm>
                              )}
                            </Space>
                          )
                        }
                      ]}
                    />
                  </Card>

                  {/* 行为准则 */}
                  <Card title="📋 环节类型行为准则">
                    {maBehaviorPrinciples.filter(p => p.variant === activeVariant && p.language === activeLanguage).length === 0 ? (
                      <div style={{ textAlign: 'center', color: '#999', padding: 20 }}>暂无行为准则（当前：{activeVariant === 'classic' ? '经典版' : 'H版'} / {activeLanguage === 'zh' ? '中文' : '英文'}）</div>
                    ) : (
                      <Collapse
                        accordion
                        items={maBehaviorPrinciples.filter(p => p.variant === activeVariant && p.language === activeLanguage).map(principle => ({
                          key: principle.id,
                          label: (
                            <Space>
                              <Tag color={MA_STAGE_COLORS[principle.stageType]}>
                                {MA_STAGE_LABELS[principle.stageType]}
                              </Tag>
                              <span style={{ fontSize: 12, color: '#999' }}>v{principle.version}</span>
                            </Space>
                          ),
                          extra: (
                            <Space size="small">
                              <Button 
                                type="link" 
                                size="small" 
                                icon={<EditOutlined />}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleEditBehaviorPrinciple(principle);
                                }}
                              >
                                编辑
                              </Button>
                              <Button
                                type="link"
                                size="small"
                                icon={<HistoryOutlined />}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  openVersionHistory('ma_behavior_principles', principle.id, `${MA_STAGE_LABELS[principle.stageType]} 版本历史`);
                                }}
                              >
                                历史
                              </Button>
                            </Space>
                          ),
                          children: (
                            <pre style={{ 
                              fontSize: 12,
                              backgroundColor: '#fafafa',
                              padding: 12,
                              borderRadius: 4,
                              whiteSpace: 'pre-wrap',
                              wordBreak: 'break-word',
                              margin: 0
                            }}>
                              {principle.principlesContent}
                            </pre>
                          )
                        }))}
                      />
                    )}
                  </Card>
                </div>
              </Spin>
            )
          }
        ]}
      />

      {/* 编辑/创建模态框 */}
      <Modal
        title={editingPrompt ? '编辑提示词' : '创建提示词'}
        open={modalVisible}
        onCancel={() => setModalVisible(false)}
        footer={null}
        width={800}
        destroyOnClose
      >
        <Form
          form={form}
          layout="vertical"
          onFinish={handleSave}
        >
          <Form.Item
            name="name"
            label="提示词名称"
            rules={[{ required: true, message: '请输入提示词名称' }]}
          >
            <Input placeholder="请输入提示词名称" />
          </Form.Item>

          <Form.Item
            name="category"
            label="分类"
            rules={[{ required: true, message: '请选择分类' }]}
          >
            <Select
              placeholder="请选择分类"
              options={PROMPT_CATEGORIES.map(cat => ({
                value: cat.value,
                label: cat.label
              }))}
            />
          </Form.Item>

          <Form.Item
            name="template"
            label="模板内容"
            rules={[{ required: true, message: '请输入模板内容' }]}
            extra={
              <div>
                <Text type="secondary">可用变量：</Text>
                {AVAILABLE_VARIABLES.map(variable => (
                  <Tag key={variable} style={{ margin: '2px', fontSize: '12px', padding: '2px 6px' }}>
                    ${'{' + variable + '}'}
                  </Tag>
                ))}
                <Button 
                  type="link" 
                  size="small" 
                  onClick={handlePreviewTemplate}
                >
                  预览效果
                </Button>
              </div>
            }
          >
            <TextArea 
              rows={10} 
              placeholder="请输入提示词模板，使用 ${variable} 格式引用变量"
            />
          </Form.Item>

          <Form.Item
            name="variables"
            label="使用的变量"
            extra="选择模板中使用的变量，用于验证和提示"
          >
            <Select
              mode="multiple"
              placeholder="选择使用的变量"
              options={AVAILABLE_VARIABLES.map(variable => ({
                value: variable,
                label: variable
              }))}
            />
          </Form.Item>

          <div style={{ marginTop: 24, textAlign: 'right' }}>
            <Button onClick={() => setModalVisible(false)} style={{ marginRight: 8 }}>
              取消
            </Button>
            <Button type="primary" htmlType="submit" loading={loading}>
              保存
            </Button>
          </div>
        </Form>
      </Modal>

      {/* 预览模态框 */}
      <Modal
        title="提示词预览"
        open={previewVisible}
        onCancel={() => setPreviewVisible(false)}
        footer={[
          <Button key="close" onClick={() => setPreviewVisible(false)}>
            关闭
          </Button>
        ]}
        width={800}
      >
        {previewData && (
          <div>
            <Card 
              size="small" 
              style={{ marginBottom: 16, backgroundColor: '#f0f9ff', borderColor: '#91d5ff' }}
            >
              <div style={{ fontSize: '13px', color: '#1890ff' }}>
                <strong>💡 这个提示词在AI对话中的作用：</strong>
                这是AI收到用户消息时首先看到的指令，决定了AI的回复风格和行为模式。
              </div>
            </Card>

            <Title level={5}>预览效果：</Title>
            <Card>
              <pre style={{ whiteSpace: 'pre-wrap', fontFamily: 'inherit' }}>
                {previewData.preview}
              </pre>
            </Card>
            
            <Title level={5} style={{ marginTop: 16 }}>使用的变量：</Title>
            <div>
              {previewData.variables && Object.keys(previewData.variables).length > 0 ? (
                Object.entries(previewData.variables).map(([key, value]) => (
                  <div key={key} style={{ marginBottom: 8 }}>
                    <Text strong>{key}:</Text> <Text>{value}</Text>
                  </div>
                ))
              ) : (
                <Text type="secondary">暂无变量数据</Text>
              )}
            </div>
          </div>
        )}
      </Modal>

      {/* 版本历史模态框 */}
      <Modal
        title={`版本历史: ${currentPromptName}`}
        open={versionVisible}
        onCancel={() => setVersionVisible(false)}
        footer={[
          <Button key="close" onClick={() => setVersionVisible(false)}>
            关闭
          </Button>
        ]}
        width={900}
      >
        <Table
          dataSource={versionHistory}
          rowKey="id"
          pagination={false}
          size="small"
          columns={[
            {
              title: '版本',
              dataIndex: 'version',
              key: 'version',
              width: 80,
              render: (version: number, record: Prompt) => (
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <span>v{version}</span>
                  {record.is_active && <Tag color="green" style={{ fontSize: '12px', padding: '2px 6px' }}>激活</Tag>}
                </div>
              )
            },
            {
              title: '模板内容',
              dataIndex: 'template',
              key: 'template',
              render: (template: string) => (
                <div style={{ maxWidth: '400px' }}>
                  <Text ellipsis={{ tooltip: template }}>{template}</Text>
                </div>
              )
            },
            {
              title: '更新时间',
              dataIndex: 'updated_at',
              key: 'updated_at',
              width: 160,
              render: (date: string) => new Date(date).toLocaleString()
            },
            {
              title: '操作',
              key: 'actions',
              width: 120,
              render: (_, record: Prompt) => (
                <Space size="small">
                  <Button 
                    type="text" 
                    size="small"
                    onClick={() => handlePreview(record)}
                  >
                    预览
                  </Button>
                  {!record.is_active && (
                    <Button 
                      type="text" 
                      size="small"
                      onClick={() => handleActivate(record.id)}
                    >
                      激活
                    </Button>
                  )}
                </Space>
              )
            }
          ]}
        />
      </Modal>

      {/* MA 提示词编辑模态框 */}
      <Modal
        title={
          <Space>
            <Tag color={
              editingMaPrompt?.promptType === 'facilitator' ? 'blue' :
              editingMaPrompt?.promptType === 'customer' ? 'green' :
              editingMaPrompt?.promptType === 'facilitator_trust' ? 'purple' :
              editingMaPrompt?.promptType === 'facilitator_stage' ? 'orange' :
              editingMaPrompt?.promptType === 'facilitator_state' ? 'cyan' :
              editingMaPrompt?.promptType === 'facilitator_info_extractor' ? 'lime' :
              editingMaPrompt?.promptType === 'facilitator_divergence' ? 'magenta' : 'default'
            }>
              {editingMaPrompt?.promptType === 'facilitator' ? 'Facilitator' :
               editingMaPrompt?.promptType === 'customer' ? 'Customer' :
               editingMaPrompt?.promptType === 'facilitator_trust' ? 'Multi-F: Trust' :
               editingMaPrompt?.promptType === 'facilitator_stage' ? 'Multi-F: Stage' :
               editingMaPrompt?.promptType === 'facilitator_state' ? 'Multi-F: State' :
               editingMaPrompt?.promptType === 'facilitator_info_extractor' ? 'Multi-F: Info Extractor' :
               editingMaPrompt?.promptType === 'facilitator_divergence' ? 'Multi-F: Divergence' : ''}
            </Tag>
            <span>编辑 MA 提示词 (v{editingMaPrompt?.version})</span>
          </Space>
        }
        open={maPromptModalVisible}
        onCancel={() => {
          setMaPromptModalVisible(false);
          maPromptForm.resetFields();
        }}
        footer={null}
        width={1000}
        destroyOnClose
      >
        <Form
          form={maPromptForm}
          layout="vertical"
          onFinish={handleSaveMaPrompt}
        >
          <Form.Item
            name="name"
            label="版本名称"
            rules={[{ required: true, message: '请输入版本名称' }]}
          >
            <Input placeholder="如：v1.0 - 基础版本" />
          </Form.Item>

          <Form.Item
            name="template"
            label="提示词模板"
            rules={[{ required: true, message: '请输入提示词模板' }]}
            extra={
              <div style={{ marginTop: 8 }}>
                <Text type="secondary">可用变量（使用 {'{{变量名}}'} 格式）：</Text>
                <div style={{ marginTop: 4 }}>
                  {editingMaPrompt?.promptType === 'facilitator' ? (
                    <>
                      <Tag>roleName</Tag>
                      <Tag>timeSet</Tag>
                      <Tag>detailedBackground</Tag>
                      <Tag>goal</Tag>
                      <Tag>dialogProcedure</Tag>
                      <Tag>endingSign</Tag>
                      <Tag>previousMentalState</Tag>
                    </>
                  ) : editingMaPrompt?.promptType === 'facilitator_trust' ? (
                    <>
                      <Tag>roleName</Tag>
                      <Tag>detailedBackground</Tag>
                      <Tag>previousTrust</Tag>
                    </>
                  ) : editingMaPrompt?.promptType === 'facilitator_stage' ? (
                    <>
                      <Tag>roleName</Tag>
                      <Tag>detailedBackground</Tag>
                      <Tag>dialogProcedure</Tag>
                      <Tag>endingSign</Tag>
                    </>
                  ) : editingMaPrompt?.promptType === 'facilitator_state' ? (
                    <>
                      <Tag>roleName</Tag>
                      <Tag>detailedBackground</Tag>
                      <Tag>previousMentalState</Tag>
                    </>
                  ) : editingMaPrompt?.promptType === 'facilitator_info_extractor' ? (
                    <>
                      <Tag>roleName</Tag>
                      <Tag>detailedBackground</Tag>
                      <Tag>previousMentalState</Tag>
                      <Tag>accumulatedExtractedInfo</Tag>
                      <Tag>dialogHistory</Tag>
                      <Tag>fullDialogHistoryText</Tag>
                      <Tag>recentFiveTurnsText</Tag>
                    </>
                  ) : editingMaPrompt?.promptType === 'facilitator_divergence' ? (
                    <>
                      <Tag>roleName</Tag>
                      <Tag>detailedBackground</Tag>
                      <Tag>previousMentalState</Tag>
                      <Tag>accumulatedDivergenceLog</Tag>
                      <Tag>dialogHistory</Tag>
                      <Tag>fullDialogHistoryText</Tag>
                      <Tag>recentFiveTurnsText</Tag>
                    </>
                  ) : (
                    <>
                      <Tag>roleName</Tag>
                      <Tag>timeSet</Tag>
                      <Tag>detailedBackground</Tag>
                      <Tag>stageType</Tag>
                      <Tag>behaviorPrinciples</Tag>
                      <Tag>currentMentalState</Tag>
                    </>
                  )}
                </div>
              </div>
            }
          >
            <TextArea 
              rows={20} 
              placeholder="请输入 MA 提示词模板"
              style={{ fontFamily: 'monospace', fontSize: 12 }}
            />
          </Form.Item>

          {editingMaPrompt?.promptType?.startsWith('facilitator') && (
            <Form.Item
              name="userMessage"
              label="User Message（Classic 变体下的触发消息）"
              extra={<Text type="secondary">Classic 模式下，对话历史嵌入 System Prompt 后，通过此消息触发 LLM 输出。留空则使用默认值。</Text>}
            >
              <Input placeholder="如：请输出信任度评估。" />
            </Form.Item>
          )}

          <div style={{ marginTop: 24, textAlign: 'right' }}>
            <Button onClick={() => setMaPromptModalVisible(false)} style={{ marginRight: 8 }}>
              取消
            </Button>
            <Button type="primary" htmlType="submit" loading={maLoading} icon={<SaveOutlined />}>
              保存
            </Button>
          </div>
        </Form>
      </Modal>

      {/* 行为准则编辑模态框 */}
      <Modal
        title={
          <Space>
            <Tag color={editingBehaviorPrinciple ? MA_STAGE_COLORS[editingBehaviorPrinciple.stageType] : 'default'}>
              {editingBehaviorPrinciple ? MA_STAGE_LABELS[editingBehaviorPrinciple.stageType] : ''}
            </Tag>
            <span>编辑行为准则</span>
          </Space>
        }
        open={behaviorPrincipleModalVisible}
        onCancel={() => {
          setBehaviorPrincipleModalVisible(false);
          behaviorPrincipleForm.resetFields();
        }}
        footer={null}
        width={800}
        destroyOnClose
      >
        <Form
          form={behaviorPrincipleForm}
          layout="vertical"
          onFinish={handleSaveBehaviorPrinciple}
        >
          <Form.Item
            name="principlesContent"
            label="行为准则内容"
            rules={[{ required: true, message: '请输入行为准则内容' }]}
            extra="定义该环节类型下 Customer Agent 的行为规则、典型反应和约束条件"
          >
            <TextArea 
              rows={15} 
              placeholder="请输入行为准则内容"
              style={{ fontFamily: 'monospace', fontSize: 12 }}
            />
          </Form.Item>

          <div style={{ marginTop: 24, textAlign: 'right' }}>
            <Button onClick={() => setBehaviorPrincipleModalVisible(false)} style={{ marginRight: 8 }}>
              取消
            </Button>
            <Button type="primary" htmlType="submit" loading={maLoading} icon={<SaveOutlined />}>
              保存
            </Button>
          </div>
        </Form>
      </Modal>

      {/* 创建 MA 提示词新版本模态框 */}
      <Modal
        title={
          <Space>
            <Tag color={
              createVersionType === 'facilitator' ? 'blue' : 
              createVersionType === 'customer' ? 'green' :
              createVersionType === 'facilitator_trust' ? 'purple' :
              createVersionType === 'facilitator_stage' ? 'orange' :
              createVersionType === 'facilitator_state' ? 'cyan' :
              createVersionType === 'facilitator_info_extractor' ? 'lime' :
              createVersionType === 'facilitator_divergence' ? 'magenta' : 'default'
            }>
              {createVersionType === 'facilitator' ? 'Facilitator' : 
               createVersionType === 'customer' ? 'Customer' :
               createVersionType === 'facilitator_trust' ? 'Multi-F: Trust' :
               createVersionType === 'facilitator_stage' ? 'Multi-F: Stage' :
               createVersionType === 'facilitator_state' ? 'Multi-F: State' :
               createVersionType === 'facilitator_info_extractor' ? 'Multi-F: Info Extractor' :
               createVersionType === 'facilitator_divergence' ? 'Multi-F: Divergence' : ''}
            </Tag>
            <span>创建新版本</span>
          </Space>
        }
        open={createMaVersionModalVisible}
        onCancel={() => {
          setCreateMaVersionModalVisible(false);
          createVersionForm.resetFields();
        }}
        footer={null}
        width={1000}
        destroyOnClose
      >
        <Form
          form={createVersionForm}
          layout="vertical"
          onFinish={handleCreateMaVersion}
        >
          <Form.Item
            name="name"
            label="版本名称"
            rules={[{ required: true, message: '请输入版本名称' }]}
          >
            <Input placeholder="如：v2.0 - 优化版本" />
          </Form.Item>

          <Form.Item
            name="template"
            label="提示词模板"
            rules={[{ required: true, message: '请输入提示词模板' }]}
            extra={
              <div style={{ marginTop: 8 }}>
                <Text type="secondary">可用变量（使用 {'{{变量名}}'} 格式）：</Text>
                <div style={{ marginTop: 4 }}>
                  {createVersionType === 'facilitator' ? (
                    <>
                      <Tag>roleName</Tag>
                      <Tag>timeSet</Tag>
                      <Tag>detailedBackground</Tag>
                      <Tag>goal</Tag>
                      <Tag>dialogProcedure</Tag>
                      <Tag>endingSign</Tag>
                      <Tag>previousMentalState</Tag>
                    </>
                  ) : createVersionType === 'facilitator_trust' ? (
                    <>
                      <Tag>roleName</Tag>
                      <Tag>detailedBackground</Tag>
                      <Tag>previousTrust</Tag>
                    </>
                  ) : createVersionType === 'facilitator_stage' ? (
                    <>
                      <Tag>roleName</Tag>
                      <Tag>detailedBackground</Tag>
                      <Tag>dialogProcedure</Tag>
                      <Tag>endingSign</Tag>
                    </>
                  ) : createVersionType === 'facilitator_state' ? (
                    <>
                      <Tag>roleName</Tag>
                      <Tag>detailedBackground</Tag>
                      <Tag>previousMentalState</Tag>
                    </>
                  ) : createVersionType === 'facilitator_info_extractor' ? (
                    <>
                      <Tag>roleName</Tag>
                      <Tag>detailedBackground</Tag>
                      <Tag>previousMentalState</Tag>
                      <Tag>accumulatedExtractedInfo</Tag>
                      <Tag>dialogHistory</Tag>
                      <Tag>fullDialogHistoryText</Tag>
                      <Tag>recentFiveTurnsText</Tag>
                    </>
                  ) : createVersionType === 'facilitator_divergence' ? (
                    <>
                      <Tag>roleName</Tag>
                      <Tag>detailedBackground</Tag>
                      <Tag>previousMentalState</Tag>
                      <Tag>accumulatedDivergenceLog</Tag>
                      <Tag>dialogHistory</Tag>
                      <Tag>fullDialogHistoryText</Tag>
                      <Tag>recentFiveTurnsText</Tag>
                    </>
                  ) : (
                    <>
                      <Tag>roleName</Tag>
                      <Tag>timeSet</Tag>
                      <Tag>detailedBackground</Tag>
                      <Tag>stageType</Tag>
                      <Tag>behaviorPrinciples</Tag>
                      <Tag>currentMentalState</Tag>
                    </>
                  )}
                </div>
              </div>
            }
          >
            <TextArea 
              rows={20} 
              placeholder="请输入 MA 提示词模板"
              style={{ fontFamily: 'monospace', fontSize: 12 }}
            />
          </Form.Item>

          {createVersionType.startsWith('facilitator') && (
            <Form.Item
              name="userMessage"
              label="User Message（Classic 变体下的触发消息）"
              extra={<Text type="secondary">Classic 模式下，对话历史嵌入 System Prompt 后，通过此消息触发 LLM 输出。留空则使用默认值。</Text>}
            >
              <Input placeholder="如：请输出信任度评估。" />
            </Form.Item>
          )}

          <div style={{ marginTop: 24, textAlign: 'right' }}>
            <Button onClick={() => setCreateMaVersionModalVisible(false)} style={{ marginRight: 8 }}>
              取消
            </Button>
            <Button type="primary" htmlType="submit" loading={maLoading} icon={<PlusOutlined />}>
              创建版本
            </Button>
          </div>
        </Form>
      </Modal>

      {/* 版本历史 Drawer */}
      <VersionHistoryDrawer
        open={historyDrawerOpen}
        onClose={() => setHistoryDrawerOpen(false)}
        sourceTable={historySourceTable}
        sourceId={historySourceId}
        title={historyTitle}
        onRollback={() => loadMAData()}
      />
    </div>
  );
};

export default PromptManagement;
