import React, { useState, useEffect } from 'react';
import { 
  Table, 
  Button, 
  Space, 
  Modal, 
  Form, 
  Input, 
  Card, 
  Divider, 
  Tag,
  message,
  Popconfirm,
  Select,
  Row,
  Col,
  Typography,
  Tooltip,
  Alert,
  Spin
} from 'antd';
import { 
  PlusOutlined, 
  EditOutlined, 
  DeleteOutlined,
  MinusCircleOutlined,
  QuestionCircleOutlined,
  ThunderboltOutlined,
  CheckCircleOutlined
} from '@ant-design/icons';
import ReactMarkdown from 'react-markdown';
import ScriptInfoPanel from './ScriptInfoPanel';
import EvaluationStandardSetupModal from './EvaluationStandardSetupModal';
import type { ColumnsType } from 'antd/es/table';
import type { KeyMessage, ObjectionQA, EvaluationStandardConfig } from '../types/scene';
import { nanoid } from 'nanoid';
import { API_BASE_URL } from '../services/api';

const { TextArea } = Input;
const { Title } = Typography;

// 剧本信息接口定义
interface ScriptConcernPoint {
  id: string;
  concern: string;
  reason: string;
  interestPoint: string;
}

interface ScriptKeyObjection {
  id: string;
  objection: string;
  solutionPath: string;
  linkedTo: string[];
}

interface ScriptInfo {
  concernPoints: ScriptConcernPoint[];
  keyObjections: ScriptKeyObjection[];
}

// 场景接口定义
interface Scene {
  id: string;
  name: string;
  description: string;
  mode: 'phases' | 'goals' | 'freeform';
  variant?: 'classic' | 'h';  // 场景版本：classic=销售场景, h=投诉/骚扰场景
  created_at: string;
  updated_at: string;
  // 场景基础字段
  roleInfo?: string;
  roleName?: string;  // 角色名称（用于提示词中的 {{roleName}} 变量）
  keyMessages?: string[] | KeyMessage[];  // 经典版: 待传递的关键信息 / H版: 核心诉求
  objectionQA?: Array<{question: string; answer: string}> | ObjectionQA[];  // 经典版: 异议信息 / H版: 升级话术
  visitGoal?: string;
  time?: string;
  // 剧本相关字段
  scriptInfo?: ScriptInfo;
  scriptStatus?: 'pending' | 'generating' | 'completed' | 'failed';
  scriptGeneratedAt?: string;
  // 评估标准相关字段（场景评估标准重构）
  evaluation_standard_id?: string;
  evaluation_standard_is_scene_specific?: boolean;
  // 流程概述相关字段
  dialog_procedure?: string;
  stage_details?: string;  // JSON字符串
  ending_sign?: string;
  process_overview_generated?: boolean;
  process_overview_generated_at?: string;
  // 原有字段
  phases?: ScenePhase[];
  goals?: SceneGoal[];
  freeform?: SceneFreeform;
}

interface ScenePhase {
  id: string;
  name: string;
  order_index: number;
  key_speeches: SceneKeySpeech[];
  key_behaviors: SceneKeyBehavior[];
  key_qas: SceneKeyQA[];
}

interface SceneKeySpeech {
  id: string;
  speech: string;
  order_index: number;
}

interface SceneKeyBehavior {
  id: string;
  behavior: string;
  type: 'positive' | 'negative';
  order_index: number;
}

interface SceneKeyQA {
  id: string;
  question: string;
  answer: string;
  order_index: number;
}

interface SceneGoal {
  id: string;
  name: string;
  achievement_condition: string;
  order_index: number;
}

interface SceneFreeform {
  id: string;
  content: string;
}

// 表单数据接口
interface PhaseFormData {
  name: string;
  key_speeches: string[];
  key_behaviors: { behavior: string; type: 'positive' | 'negative' }[];
  key_qas: { question: string; answer: string }[];
}

interface GoalFormData {
  name: string;
  achievement_condition: string;
}

const SceneManagement: React.FC = () => {
  const [scenes, setScenes] = useState<Scene[]>([]);
  const [loading, setLoading] = useState(false);
  const [modalVisible, setModalVisible] = useState(false);
  const [editingScene, setEditingScene] = useState<Scene | null>(null);
  const [form] = Form.useForm();
  
  // 评估标准设置相关状态
  const [evalStandardModalVisible, setEvalStandardModalVisible] = useState(false);
  const [currentEvaluationStandard, setCurrentEvaluationStandard] = useState<any>(null);
  
  // 剧本相关状态
  const [scriptGenerating, setScriptGenerating] = useState(false);
  const [currentScriptInfo, setCurrentScriptInfo] = useState<ScriptInfo | undefined>();
  const [currentScriptStatus, setCurrentScriptStatus] = useState<'pending' | 'generating' | 'completed' | 'failed'>('pending');

  // 流程概述相关状态
  const [processOverviewGenerating, setProcessOverviewGenerating] = useState(false);
  const [processOverviewOutput, setProcessOverviewOutput] = useState('');
  const [processOverviewGenerated, setProcessOverviewGenerated] = useState(false);
  const [showProcessOverviewOutput, setShowProcessOverviewOutput] = useState(false);

  // 模式切换时的临时数据存储
  const [tempFormData, setTempFormData] = useState<{
    phases: PhaseFormData[];
    goals: GoalFormData[];
    freeform: string;
  }>({
    phases: [{ name: '', key_speeches: [''], key_behaviors: [], key_qas: [] }],
    goals: [{ name: '', achievement_condition: '' }],
    freeform: ''
  });

  useEffect(() => {
    loadScenes();
  }, []);

  const loadScenes = async () => {
    setLoading(true);
    try {
      const response = await fetch(`${API_BASE_URL}/scenes`);
      const data = await response.json();
      console.log('场景API响应:', data);
      
      // 处理包装格式的响应
      const scenesData = data.data || [];
      if (!Array.isArray(scenesData)) {
        console.error('场景数据不是数组:', scenesData);
        setScenes([]);
        return;
      }
      setScenes(scenesData);
    } catch (error) {
      message.error('加载场景列表失败');
      console.error('Load scenes error:', error);
      setScenes([]);
    } finally {
      setLoading(false);
    }
  };

  const handleCreate = () => {
    setEditingScene(null);
    setModalVisible(true);
    form.resetFields();
    // 重置临时数据
    setTempFormData({
      phases: [{ name: '', key_speeches: [''], key_behaviors: [], key_qas: [] }],
      goals: [{ name: '', achievement_condition: '' }],
      freeform: ''
    });
    // 重置评估标准
    setCurrentEvaluationStandard(null);
    setCurrentScriptInfo(undefined);
    setCurrentScriptStatus('pending');
    
    // 重置流程概述状态
    setProcessOverviewGenerated(false);
    setProcessOverviewOutput('');
    setShowProcessOverviewOutput(false);
  };

  const handleEdit = async (scene: Scene) => {
    setEditingScene(scene);
    setModalVisible(true);
    
    // 初始化剧本状态
    setCurrentScriptInfo(scene.scriptInfo);
    setCurrentScriptStatus(scene.scriptStatus || 'pending');
    
    // 初始化评估标准
    setCurrentEvaluationStandard((scene as any).evaluationStandard || null);
    
    // 初始化流程概述状态
    setProcessOverviewGenerated(scene.process_overview_generated || false);
    setProcessOverviewOutput('');
    setShowProcessOverviewOutput(false);
    
    // 转换旧格式数据为新格式（向后兼容）
    const convertKeyMessages = (messages: string[] | KeyMessage[] | undefined): KeyMessage[] => {
      if (!messages || messages.length === 0) return [];
      
      // 检查是否是新格式
      if (typeof messages[0] === 'object' && 'id' in messages[0]) {
        return messages as KeyMessage[];
      }
      
      // 旧格式转新格式
      return (messages as string[]).map(content => ({
        id: `msg_${nanoid(8)}`,
        content,
        semanticPoints: []
      }));
    };
    
    const convertObjectionQA = (objections: Array<{question: string; answer: string}> | ObjectionQA[] | undefined): ObjectionQA[] => {
      if (!objections || objections.length === 0) return [];
      
      // 检查是否是新格式
      if ('id' in objections[0] && 'answerSemanticPoints' in objections[0]) {
        return objections as ObjectionQA[];
      }
      
      // 旧格式转新格式
      return objections.map(qa => ({
        id: `obj_${nanoid(8)}`,
        question: qa.question,
        answer: qa.answer,
        answerSemanticPoints: []
      }));
    };
    
    // 设置表单初始值
    const initialValues: any = {
      name: scene.name,
      description: scene.description,
      mode: scene.mode,
      visitGoal: scene.visitGoal || '',
      time: scene.time || '',
      roleName: scene.roleName || '',
      roleInfo: scene.roleInfo || '',
      keyMessages: convertKeyMessages(scene.keyMessages),
      objectionQA: convertObjectionQA(scene.objectionQA)
    };

    // 根据模式设置相应的数据
    const tempData = { ...tempFormData };
    
    if (scene.mode === 'phases' && scene.phases) {
      tempData.phases = scene.phases.map(phase => ({
        name: phase.name,
        key_speeches: phase.key_speeches.map(s => s.speech),
        key_behaviors: phase.key_behaviors.map(b => ({ behavior: b.behavior, type: b.type })),
        key_qas: phase.key_qas.map(qa => ({ question: qa.question, answer: qa.answer }))
      }));
    } else if (scene.mode === 'goals' && scene.goals) {
      tempData.goals = scene.goals.map(goal => ({
        name: goal.name,
        achievement_condition: goal.achievement_condition
      }));
    } else if (scene.mode === 'freeform' && scene.freeform) {
      tempData.freeform = scene.freeform.content;
    }

    setTempFormData(tempData);
    form.setFieldsValue(initialValues);
  };

  const handleDelete = async (id: string) => {
    try {
      await fetch(`${API_BASE_URL}/scenes/${id}`, { method: 'DELETE' });
      message.success('删除成功');
      loadScenes();
    } catch (error) {
      message.error('删除失败');
      console.error('Delete scene error:', error);
    }
  };

  const handleSubmit = async () => {
    try {
      const values = await form.validateFields();
      
      // 验证：如果配置了评估标准但未生成流程概述，提示用户
      if (editingScene && currentEvaluationStandard && !processOverviewGenerated) {
        Modal.confirm({
          title: '流程概述未生成',
          content: '场景已配置评估标准但未生成流程概述。未生成流程概述的场景将无法正常进行AI对话。是否继续保存？',
          okText: '继续保存',
          cancelText: '返回生成',
          onOk: async () => {
            await performSubmit();
          }
        });
        return;
      }
      
      await performSubmit();
    } catch (error) {
      message.error('操作失败');
      console.error('Submit scene error:', error);
    }
  };
  
  // 执行实际的提交操作
  const performSubmit = async (closeModal: boolean = true) => {
    try {
      const values = form.getFieldsValue();
      
      console.log('💾 [保存场景] 开始保存...');
      console.log('   - 场景ID:', editingScene?.id);
      console.log('   - 场景名称:', values.name);
      console.log('   - currentEvaluationStandard:', currentEvaluationStandard);
      
      const formData: any = {
        name: values.name,
        description: values.description,
        mode: values.mode,
        visitGoal: values.visitGoal || '',
        time: values.time || '',
        roleInfo: values.roleInfo || '',
        keyMessages: values.keyMessages || [],
        objectionQA: values.objectionQA || [],
        // 场景评估标准：传递完整的配置（用户可以在Modal中编辑）
        evaluationStandard: currentEvaluationStandard || null
      };
      
      console.log('📤 [保存场景] 发送的formData.evaluationStandard:', formData.evaluationStandard);

      // 根据模式添加相应的数据
      if (values.mode === 'phases') {
        formData.phases = tempFormData.phases.map((phase, index) => ({
          ...phase,
          order_index: index
        }));
      } else if (values.mode === 'goals') {
        formData.goals = tempFormData.goals.map((goal, index) => ({
          ...goal,
          order_index: index
        }));
      } else if (values.mode === 'freeform') {
        formData.freeform = tempFormData.freeform;
      }

      const url = editingScene ? `${API_BASE_URL}/scenes/${editingScene.id}` : `${API_BASE_URL}/scenes`;
      const method = editingScene ? 'PUT' : 'POST';

      const response = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(formData)
      });

      if (!response.ok) {
        throw new Error(`保存失败: ${response.status}`);
      }

      const savedSceneData = await response.json();
      
      message.success(editingScene ? '更新成功' : '创建成功');
      
      // 重新加载场景信息（以获取后端创建的evaluation_standard_id等）
      const { sceneApi } = await import('../services/api');
      const sceneId = editingScene ? editingScene.id : savedSceneData.id;
      
      if (sceneId) {
        const updatedScene = await sceneApi.getSceneById(sceneId);
        setEditingScene(updatedScene.data);
        
        // 更新评估标准状态（从数据库加载的最新数据）
        if ((updatedScene.data as any).evaluationStandard) {
          setCurrentEvaluationStandard((updatedScene.data as any).evaluationStandard);
        }
        
        console.log('✅ 场景已保存，evaluation_standard_id:', updatedScene.data.evaluation_standard_id);
      }
      
      if (closeModal) {
        setModalVisible(false);
      }
      loadScenes();
    } catch (error) {
      message.error('操作失败');
      console.error('Submit scene error:', error);
      throw error; // 重新抛出错误，让调用者知道保存失败
    }
  };

  // 重新生成剧本
  const handleRegenerateScript = async () => {
    if (!editingScene) return;
    
    try {
      setScriptGenerating(true);
      setCurrentScriptStatus('generating');
      
      const { sceneApi } = await import('../services/api');
      await sceneApi.regenerateScript(editingScene.id);
      
      // 重新获取场景信息
      const updatedScene = await sceneApi.getSceneById(editingScene.id);
      const sceneData = updatedScene.data;
      
      setCurrentScriptInfo(sceneData.scriptInfo);
      setCurrentScriptStatus(sceneData.scriptStatus || 'completed');
      setEditingScene(sceneData);
      
      message.success('剧本重新生成成功');
    } catch (error) {
      console.error('重新生成剧本失败:', error);
      setCurrentScriptStatus('failed');
      message.error('剧本重新生成失败');
    } finally {
      setScriptGenerating(false);
    }
  };

  // 生成流程概述
  const handleGenerateProcessOverview = async () => {
    console.log('🚀 [流程概述] 点击生成按钮');
    console.log('   - editingScene:', editingScene?.id, editingScene?.name);
    console.log('   - currentEvaluationStandard:', currentEvaluationStandard?.standard_id);
    console.log('   - evaluation_standard_id:', editingScene?.evaluation_standard_id);
    
    // 检查是否配置了评估标准
    if (!currentEvaluationStandard) {
      message.error('请先设置评估标准');
      console.error('❌ 未配置评估标准');
      return;
    }
    
    try {
      setProcessOverviewGenerating(true);
      
      // 1. 为了确保使用最新的评估标准，总是先保存场景
      // 原因：用户可能在Modal里修改了评估标准的内容但ID没变，导致无法通过ID比较检测到变化
      let sceneId = editingScene?.id;
      
      console.log('📝 [生成流程概述] 先保存场景以确保使用最新的评估标准...');
      console.log('   - sceneId:', sceneId);
      console.log('   - currentEvaluationStandard:', currentEvaluationStandard?.standard_name);
      
      message.info('正在保存场景配置（包括评估标准）...', 2);
      
      // 调用保存逻辑
      await performSubmit(false); // false表示不关闭Modal
      
      // 等待一下让状态更新
      await new Promise(resolve => setTimeout(resolve, 1000));
      
      // 重新获取sceneId
      sceneId = editingScene?.id;
      
      if (!sceneId) {
        throw new Error('场景保存失败，无法生成流程概述');
      }
      
      console.log('✅ 场景保存成功，sceneId:', sceneId);
      console.log('   - 新的evaluation_standard_id:', editingScene?.evaluation_standard_id);
      
      console.log('✅ 开始生成流程概述，sceneId:', sceneId);
      message.info('正在连接AI服务，准备生成流程概述...', 2);
      
      setProcessOverviewOutput('');
      setShowProcessOverviewOutput(true);
      
      const { sceneApi } = await import('../services/api');
      
      console.log('📡 调用后端API:', sceneId);
      message.loading({ content: '正在生成流程概述...', key: 'generating', duration: 0 });
      
      // 自动使用场景配置的评估标准
      for await (const event of sceneApi.generateProcessOverview(sceneId!)) {
        console.log('📨 收到事件:', event.type, event);
        
        if (event.type === 'chunk' && event.content) {
          setProcessOverviewOutput(prev => prev + event.content);
        } else if (event.type === 'complete') {
          message.destroy('generating');
          console.log('✅ 生成完成，提取的数据:', event.data);
          
          if (event.data) {
            // 生成成功，更新场景状态
            setProcessOverviewGenerated(true);
            message.success({
              content: '流程概述生成并保存成功！已提取变量：对话流程概述、环节信息、结束标志',
              duration: 5
            });
            
            // 重新加载场景信息以获取最新数据
            const updatedScene = await sceneApi.getSceneById(sceneId!);
            setEditingScene(updatedScene.data);
            
            console.log('💾 已保存场景变量:');
            console.log('   - dialog_procedure:', event.data.dialog_procedure);
            console.log('   - stage_details:', event.data.stage_details);
            console.log('   - ending_sign:', event.data.ending_sign);
          }
        } else if (event.type === 'error') {
          message.destroy('generating');
          console.error('❌ 收到错误事件:', event);
          throw new Error(event.message || '生成失败');
        } else if (event.type === 'status') {
          console.log('📊 状态更新:', event.message);
          message.info(event.message, 2);
        }
      }
    } catch (error: any) {
      message.destroy('generating');
      console.error('❌ 生成流程概述失败:', error);
      console.error('错误堆栈:', error.stack);
      message.error({
        content: error.message || '生成流程概述失败',
        duration: 8
      });
      setProcessOverviewGenerated(false);
    } finally {
      setProcessOverviewGenerating(false);
      console.log('🏁 流程概述生成流程结束');
    }
  };

  // 添加环节/目标
  const addItem = (type: 'phases' | 'goals') => {
    const newItem = type === 'phases' 
      ? { name: '', key_speeches: [''], key_behaviors: [], key_qas: [] }
      : { name: '', achievement_condition: '' };

    setTempFormData({
      ...tempFormData,
      [type]: [...tempFormData[type], newItem]
    });
  };

  // 删除环节/目标
  const removeItem = (type: 'phases' | 'goals', index: number) => {
    const items = [...tempFormData[type]];
    items.splice(index, 1);
    setTempFormData({
      ...tempFormData,
      [type]: items
    });
  };

  // 更新环节/目标数据
  const updateItem = (type: 'phases' | 'goals', index: number, field: string, value: any) => {
    const items = [...tempFormData[type]];
    items[index] = { ...items[index], [field]: value };
    setTempFormData({
      ...tempFormData,
      [type]: items
    });
  };

  // 表格列定义
  const columns: ColumnsType<Scene> = [
    {
      title: '场景名称',
      dataIndex: 'name',
      key: 'name',
    },
    {
      title: '场景描述',
      dataIndex: 'description',
      key: 'description',
      ellipsis: true,
    },
    {
      title: '模式',
      dataIndex: 'mode',
      key: 'mode',
      render: (mode: string) => {
        const modeMap = {
          phases: { text: '分环节', color: 'blue' },
          goals: { text: '分目标', color: 'green' },
          freeform: { text: '自由填写', color: 'orange' }
        };
        const config = modeMap[mode as keyof typeof modeMap] || { text: '未知', color: 'default' };
        return <Tag color={config.color}>{config.text}</Tag>;
      }
    },
    {
      title: '创建时间',
      dataIndex: 'created_at',
      key: 'created_at',
      render: (date: string) => new Date(date).toLocaleString(),
    },
    {
      title: '操作',
      key: 'action',
      render: (_, record) => (
        <Space size="middle">
          <Button 
            type="link" 
            icon={<EditOutlined />} 
            onClick={() => handleEdit(record)}
          >
            编辑
          </Button>
          <Popconfirm
            title="确定要删除这个场景吗？"
            onConfirm={() => handleDelete(record.id)}
            okText="确定"
            cancelText="取消"
          >
            <Button type="link" danger icon={<DeleteOutlined />}>
              删除
            </Button>
          </Popconfirm>
        </Space>
      ),
    },
  ];

  // 渲染分环节模式表单
  const renderPhasesForm = () => (
    <div>
      {tempFormData.phases.map((phase, index) => (
        <Card
          key={index}
          size="small"
          style={{ marginBottom: 16 }}
          title={`环节 ${index + 1}`}
          extra={
            tempFormData.phases.length > 1 && (
              <Button 
                type="text" 
                danger 
                icon={<DeleteOutlined />}
                onClick={() => removeItem('phases', index)}
              />
            )
          }
        >
          <Row gutter={16}>
            <Col span={24}>
              <Form.Item label="环节名称" required>
                <Input
                  value={phase.name}
                  onChange={(e) => updateItem('phases', index, 'name', e.target.value)}
                  placeholder="请输入环节名称"
                />
              </Form.Item>
            </Col>
          </Row>
          
          <Divider orientation="left" plain>关键话术</Divider>
          {phase.key_speeches.map((speech, speechIndex) => (
            <Row key={speechIndex} gutter={16} style={{ marginBottom: 8 }}>
              <Col span={20}>
                <Input
                  value={speech}
                  onChange={(e) => {
                    const newSpeeches = [...phase.key_speeches];
                    newSpeeches[speechIndex] = e.target.value;
                    updateItem('phases', index, 'key_speeches', newSpeeches);
                  }}
                  placeholder="请输入关键话术"
                />
              </Col>
              <Col span={4}>
                {phase.key_speeches.length > 1 && (
                  <Button 
                    type="text" 
                    danger 
                    icon={<MinusCircleOutlined />}
                    onClick={() => {
                      const newSpeeches = [...phase.key_speeches];
                      newSpeeches.splice(speechIndex, 1);
                      updateItem('phases', index, 'key_speeches', newSpeeches);
                    }}
                  />
                )}
              </Col>
            </Row>
          ))}
          <Button 
            type="dashed" 
            icon={<PlusOutlined />}
            onClick={() => {
              const newSpeeches = [...phase.key_speeches, ''];
              updateItem('phases', index, 'key_speeches', newSpeeches);
            }}
            style={{ marginBottom: 16 }}
          >
            添加话术
          </Button>

          <Divider orientation="left" plain>关键行为</Divider>
          {phase.key_behaviors.map((behavior, behaviorIndex) => (
            <Row key={behaviorIndex} gutter={16} style={{ marginBottom: 8 }}>
              <Col span={8}>
                <Select
                  value={behavior.type}
                  onChange={(value) => {
                    const newBehaviors = [...phase.key_behaviors];
                    newBehaviors[behaviorIndex].type = value;
                    updateItem('phases', index, 'key_behaviors', newBehaviors);
                  }}
                  style={{ width: '100%' }}
                >
                  <Select.Option value="positive">正向行为</Select.Option>
                  <Select.Option value="negative">负向行为</Select.Option>
                </Select>
              </Col>
              <Col span={12}>
                <Input
                  value={behavior.behavior}
                  onChange={(e) => {
                    const newBehaviors = [...phase.key_behaviors];
                    newBehaviors[behaviorIndex].behavior = e.target.value;
                    updateItem('phases', index, 'key_behaviors', newBehaviors);
                  }}
                  placeholder="请输入行为描述"
                />
              </Col>
              <Col span={4}>
                <Button 
                  type="text" 
                  danger 
                  icon={<MinusCircleOutlined />}
                  onClick={() => {
                    const newBehaviors = [...phase.key_behaviors];
                    newBehaviors.splice(behaviorIndex, 1);
                    updateItem('phases', index, 'key_behaviors', newBehaviors);
                  }}
                />
              </Col>
            </Row>
          ))}
          <Button 
            type="dashed" 
            icon={<PlusOutlined />}
            onClick={() => {
              const newBehaviors = [...phase.key_behaviors, { behavior: '', type: 'positive' as const }];
              updateItem('phases', index, 'key_behaviors', newBehaviors);
            }}
            style={{ marginBottom: 16 }}
          >
            添加行为
          </Button>

          <Divider orientation="left" plain>关键问答</Divider>
          {phase.key_qas.map((qa, qaIndex) => (
            <Row key={qaIndex} gutter={16} style={{ marginBottom: 8 }}>
              <Col span={10}>
                <Input
                  value={qa.question}
                  onChange={(e) => {
                    const newQAs = [...phase.key_qas];
                    newQAs[qaIndex].question = e.target.value;
                    updateItem('phases', index, 'key_qas', newQAs);
                  }}
                  placeholder="请输入问题"
                />
              </Col>
              <Col span={10}>
                <Input
                  value={qa.answer}
                  onChange={(e) => {
                    const newQAs = [...phase.key_qas];
                    newQAs[qaIndex].answer = e.target.value;
                    updateItem('phases', index, 'key_qas', newQAs);
                  }}
                  placeholder="请输入答案"
                />
              </Col>
              <Col span={4}>
                <Button 
                  type="text" 
                  danger 
                  icon={<MinusCircleOutlined />}
                  onClick={() => {
                    const newQAs = [...phase.key_qas];
                    newQAs.splice(qaIndex, 1);
                    updateItem('phases', index, 'key_qas', newQAs);
                  }}
                />
              </Col>
            </Row>
          ))}
          <Button 
            type="dashed" 
            icon={<PlusOutlined />}
            onClick={() => {
              const newQAs = [...phase.key_qas, { question: '', answer: '' }];
              updateItem('phases', index, 'key_qas', newQAs);
            }}
          >
            添加问答
          </Button>
        </Card>
      ))}
    </div>
  );

  // 渲染分目标模式表单
  const renderGoalsForm = () => (
    <div>
      {tempFormData.goals.map((goal, index) => (
        <Card
          key={index}
          size="small"
          style={{ marginBottom: 16 }}
          title={`目标 ${index + 1}`}
          extra={
            tempFormData.goals.length > 1 && (
              <Button 
                type="text" 
                danger 
                icon={<DeleteOutlined />}
                onClick={() => removeItem('goals', index)}
              />
            )
          }
        >
          <Row gutter={16}>
            <Col span={12}>
              <Form.Item label="目标名称" required>
                <Input
                  value={goal.name}
                  onChange={(e) => updateItem('goals', index, 'name', e.target.value)}
                  placeholder="请输入目标名称"
                />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item label="达成条件" required>
                <Input
                  value={goal.achievement_condition}
                  onChange={(e) => updateItem('goals', index, 'achievement_condition', e.target.value)}
                  placeholder="请输入达成条件"
                />
              </Form.Item>
            </Col>
          </Row>
        </Card>
      ))}
    </div>
  );

  // 渲染自由填写模式表单
  const renderFreeformForm = () => (
    <Form.Item label="场景目标" required>
      <TextArea
        value={tempFormData.freeform}
        onChange={(e) => setTempFormData({ ...tempFormData, freeform: e.target.value })}
        placeholder="请输入场景目标描述"
        rows={6}
      />
    </Form.Item>
  );

  return (
    <div>
      <div style={{ marginBottom: 16, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <Title level={3}>场景管理</Title>
        <Button type="primary" icon={<PlusOutlined />} onClick={handleCreate}>
          新建场景
        </Button>
      </div>

      <Table
        columns={columns}
        dataSource={scenes}
        rowKey="id"
        loading={loading}
        pagination={{
          showSizeChanger: true,
          showQuickJumper: true,
          showTotal: (total) => `共 ${total} 条记录`,
        }}
      />

      <Modal
        title={editingScene ? '编辑场景' : '新建场景'}
        open={modalVisible}
        onOk={handleSubmit}
        onCancel={() => setModalVisible(false)}
        width={1200}
        destroyOnClose
        okButtonProps={{ 
          disabled: scriptGenerating || currentScriptStatus === 'generating',
          loading: loading || scriptGenerating
        }}
        cancelButtonProps={{ 
          disabled: scriptGenerating || currentScriptStatus === 'generating'
        }}
      >
        <Row gutter={24}>
          {/* 左侧：表单编辑区域 */}
          <Col span={14}>
            <div style={{ 
              maxHeight: '70vh', 
              overflowY: 'auto', 
              paddingRight: '12px',
              border: '1px solid #f0f0f0',
              borderRadius: '6px',
              padding: '16px'
            }}>
              <Form form={form} layout="vertical">
          <Row gutter={16}>
            <Col span={12}>
              <Form.Item
                name="name"
                label="场景名称"
                rules={[{ required: true, message: '请输入场景名称' }]}
              >
                <Input placeholder="请输入场景名称" />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item
                name="mode"
                label={
                  <span>
                    场景模式
                    <Tooltip title="选择不同的场景配置模式">
                      <QuestionCircleOutlined style={{ marginLeft: 4 }} />
                    </Tooltip>
                  </span>
                }
                rules={[{ required: true, message: '请选择场景模式' }]}
              >
                <Select placeholder="请选择场景模式">
                  <Select.Option value="phases">分环节</Select.Option>
                  <Select.Option value="goals">分目标</Select.Option>
                  <Select.Option value="freeform">自由填写</Select.Option>
                </Select>
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item
                name="variant"
                label={
                  <span>
                    场景版本
                    <Tooltip title="经典版用于销售场景（关键信息+异议），H版用于投诉/骚扰场景（核心诉求+升级话术）">
                      <QuestionCircleOutlined style={{ marginLeft: 4 }} />
                    </Tooltip>
                  </span>
                }
                initialValue="classic"
              >
                <Select>
                  <Select.Option value="classic">
                    <span>📊 经典版（销售场景）</span>
                  </Select.Option>
                  <Select.Option value="h">
                    <span>🔥 H版（投诉/骚扰场景）</span>
                  </Select.Option>
                </Select>
              </Form.Item>
            </Col>
          </Row>

          <Form.Item
            name="description"
            label="场景描述"
            rules={[{ required: true, message: '请输入场景描述' }]}
          >
            <TextArea placeholder="请输入场景描述" rows={3} />
          </Form.Item>

          <Divider orientation="left">新增字段</Divider>

          {/* 拜访目标字段 */}
          <Form.Item
            name="visitGoal"
            label={
              <span>
                拜访目标
                <Tooltip title="本次拜访希望达成的具体目标和期望结果">
                  <QuestionCircleOutlined style={{ marginLeft: 4 }} />
                </Tooltip>
              </span>
            }
          >
            <TextArea 
              placeholder="请输入本次拜访的具体目标，如：建立信任关系、了解客户需求、推介产品优势等"
              rows={3}
            />
          </Form.Item>

          {/* 对话时长字段 */}
          <Form.Item
            name="time"
            label={
              <span>
                对话时长
                <Tooltip title="设定本次对话的预期时长，可在系统提示词中通过 ${scene.time} 引用">
                  <QuestionCircleOutlined style={{ marginLeft: 4 }} />
                </Tooltip>
              </span>
            }
          >
            <Input 
              placeholder="例如：30分钟、1小时、45-60分钟"
              maxLength={50}
            />
          </Form.Item>

          {/* 角色名称字段 - 用于 Multi-Agent 提示词中的 {{roleName}} 变量 */}
          <Form.Item
            name="roleName"
            label={
              <span>
                角色名称
                <Tooltip title="AI 角色的称呼，将在提示词中渲染为 {{roleName}} 变量。例如：李主任、王医生、客户张先生">
                  <QuestionCircleOutlined style={{ marginLeft: 4 }} />
                </Tooltip>
              </span>
            }
          >
            <Input 
              placeholder="例如：李主任、王医生、客户张先生"
              maxLength={50}
            />
          </Form.Item>

          {/* 角色信息字段 */}
          <Form.Item
            name="roleInfo"
            label={
              <span>
                角色信息
                <Tooltip title="描述AI角色的基本信息、性格特点、专业背景等">
                  <QuestionCircleOutlined style={{ marginLeft: 4 }} />
                </Tooltip>
              </span>
            }
          >
            <TextArea 
              placeholder="请输入角色信息，如：你是一位经验丰富的肿瘤科医生，专注于ALK阳性肺癌治疗..." 
              rows={4} 
            />
          </Form.Item>

          {/* 关键信息/核心诉求字段 - 根据 variant 显示不同标签 */}
          <Form.Item noStyle shouldUpdate={(prevValues, currentValues) => prevValues.variant !== currentValues.variant}>
            {({ getFieldValue }) => {
              const variant = getFieldValue('variant') || 'classic';
              const isH = variant === 'h';
              return (
                <Form.Item
                  label={
                    <span>
                      {isH ? '核心诉求' : '待传递的关键信息'}
                      <Tooltip title={isH 
                        ? "投诉顾客希望达成的核心目标，如：问题被解决、获得赔偿、被认真对待等" 
                        : "需要在对话中传递给客户的关键信息点，可以为每条信息添加语义点"
                      }>
                        <QuestionCircleOutlined style={{ marginLeft: 4 }} />
                      </Tooltip>
                    </span>
                  }
                >
                  <Form.List name="keyMessages">
              {(fields, { add, remove }) => (
                <>
                  {fields.map(({ key, name, ...restField }) => {
                    // 获取当前信息的值（可能是string或KeyMessage）
                    const currentValue = form.getFieldValue(['keyMessages', name]);
                    const isNewFormat = currentValue && typeof currentValue === 'object' && 'id' in currentValue;
                    
                    return (
                      <Card 
                        key={key} 
                        size="small" 
                        style={{ marginBottom: 16 }}
                        extra={
                          <MinusCircleOutlined 
                            onClick={() => remove(name)} 
                            style={{ fontSize: 16, color: '#ff4d4f' }}
                          />
                        }
                      >
                        {/* 信息内容 / 诉求内容 */}
                        <Form.Item
                          {...restField}
                          label={isH ? '诉求内容' : '信息内容'}
                          name={[name, 'content']}
                          rules={[{ required: true, message: isH ? '核心诉求不能为空' : '关键信息不能为空' }]}
                        >
                          <TextArea 
                            placeholder={isH ? '投诉顾客的核心诉求，如：问题被彻底解决、获得合理赔偿、被认真对待...' : '输入关键信息（支持多行段落）'} 
                            autoSize={{ minRows: 3, maxRows: 8 }}
                            style={{ resize: 'vertical' }}
                          />
                        </Form.Item>
                        
                        {/* 语义点 */}
                        <Form.Item label="语义点（用于精确评估）">
                          <Form.List name={[name, 'semanticPoints']}>
                            {(semanticFields, { add: addSemantic, remove: removeSemantic }) => (
                              <>
                                <div style={{ marginBottom: 8 }}>
                                  {semanticFields.map((semanticField) => (
                                    <Space key={semanticField.key} style={{ display: 'flex', marginBottom: 8 }}>
                                      <Form.Item
                                        {...semanticField}
                                        name={[semanticField.name]}
                                        rules={[{ required: true, message: '语义点不能为空' }]}
                                        style={{ marginBottom: 0, flex: 1 }}
                                      >
                                        <Input placeholder="输入语义点" style={{ width: 300 }} />
                                      </Form.Item>
                                      <MinusCircleOutlined 
                                        onClick={() => removeSemantic(semanticField.name)}
                                        style={{ color: '#ff4d4f' }}
                                      />
                                    </Space>
                                  ))}
                                </div>
                                <Button 
                                  type="dashed" 
                                  onClick={() => addSemantic()} 
                                  size="small"
                                  icon={<PlusOutlined />}
                                >
                                  添加语义点
                                </Button>
                              </>
                            )}
                          </Form.List>
                        </Form.Item>
                        
                        {/* 隐藏的ID字段 */}
                        <Form.Item name={[name, 'id']} hidden>
                          <Input />
                        </Form.Item>
                      </Card>
                    );
                  })}
                  <Form.Item>
                    <Button 
                      type="dashed" 
                      onClick={() => {
                        // 添加新信息时生成ID
                        add({
                          id: `msg_${nanoid(8)}`,
                          content: '',
                          semanticPoints: []
                        });
                      }} 
                      block 
                      icon={<PlusOutlined />}
                    >
                      {isH ? '添加核心诉求' : '添加关键信息'}
                    </Button>
                  </Form.Item>
                </>
              )}
                  </Form.List>
                </Form.Item>
              );
            }}
          </Form.Item>

          {/* 异议信息/升级话术字段 - 根据 variant 显示不同标签 */}
          <Form.Item noStyle shouldUpdate={(prevValues, currentValues) => prevValues.variant !== currentValues.variant}>
            {({ getFieldValue }) => {
              const variant = getFieldValue('variant') || 'classic';
              const isH = variant === 'h';
              return (
                <Form.Item
                  label={
                    <span>
                      {isH ? '升级话术' : '异议信息 (Q&A)'}
                      <Tooltip title={isH 
                        ? "投诉顾客可能使用的施压手段，如：威胁投诉监管部门、要求见主管、威胁曝光等" 
                        : "预期的客户异议及对应的回应策略"
                      }>
                        <QuestionCircleOutlined style={{ marginLeft: 4 }} />
                      </Tooltip>
                    </span>
                  }
                >
                  <Form.List name="objectionQA">
              {(fields, { add, remove }) => (
                <>
                  {fields.map(({ key, name, ...restField }) => (
                    <Card 
                      key={key} 
                      size="small" 
                      style={{ marginBottom: 16 }}
                      extra={
                        <MinusCircleOutlined 
                          onClick={() => remove(name)} 
                          style={{ fontSize: 16, color: '#ff4d4f' }}
                        />
                      }
                    >
                      {/* 客户异议 / 升级话术内容 */}
                      <Form.Item
                        {...restField}
                        name={[name, 'question']}
                        label={isH ? '升级话术内容' : '客户异议'}
                        rules={[{ required: true, message: isH ? '升级话术不能为空' : '异议问题不能为空' }]}
                      >
                        <TextArea 
                          placeholder={isH ? '投诉顾客可能使用的施压手段，如：我要投诉到消协、让你们领导来...' : '客户可能提出的异议...'} 
                          autoSize={{ minRows: 3, maxRows: 8 }}
                          style={{ resize: 'vertical' }}
                        />
                      </Form.Item>
                      
                      {/* 回应策略 / 应对策略 */}
                      <Form.Item
                        {...restField}
                        name={[name, 'answer']}
                        label={isH ? '应对策略' : '回应策略'}
                        rules={[{ required: true, message: isH ? '应对策略不能为空' : '回应策略不能为空' }]}
                      >
                        <TextArea 
                          placeholder={isH ? '客服应如何应对这个升级话术，如：保持冷静、表示理解、提供替代方案...' : '针对该异议的回应策略...'} 
                          autoSize={{ minRows: 3, maxRows: 8 }}
                          style={{ resize: 'vertical' }}
                        />
                      </Form.Item>
                      
                      {/* 答案语义点 */}
                      <Form.Item label="答案语义点（用于精确评估）">
                        <Form.List name={[name, 'answerSemanticPoints']}>
                          {(semanticFields, { add: addSemantic, remove: removeSemantic }) => (
                            <>
                              <div style={{ marginBottom: 8 }}>
                                {semanticFields.map((semanticField) => (
                                  <Space key={semanticField.key} style={{ display: 'flex', marginBottom: 8 }}>
                                    <Form.Item
                                      {...semanticField}
                                      name={[semanticField.name]}
                                      rules={[{ required: true, message: '语义点不能为空' }]}
                                      style={{ marginBottom: 0, flex: 1 }}
                                    >
                                      <Input placeholder="输入答案的语义点" style={{ width: 300 }} />
                                    </Form.Item>
                                    <MinusCircleOutlined 
                                      onClick={() => removeSemantic(semanticField.name)}
                                      style={{ color: '#ff4d4f' }}
                                    />
                                  </Space>
                                ))}
                              </div>
                              <Button 
                                type="dashed" 
                                onClick={() => addSemantic()} 
                                size="small"
                                icon={<PlusOutlined />}
                              >
                                添加语义点
                              </Button>
                            </>
                          )}
                        </Form.List>
                      </Form.Item>
                      
                      {/* 隐藏的ID字段 */}
                      <Form.Item name={[name, 'id']} hidden>
                        <Input />
                      </Form.Item>
                    </Card>
                  ))}
                  <Form.Item>
                    <Button 
                      type="dashed" 
                      onClick={() => {
                        // 添加新异议时生成ID
                        add({
                          id: `obj_${nanoid(8)}`,
                          question: '',
                          answer: '',
                          answerSemanticPoints: []
                        });
                      }} 
                      block 
                      icon={<PlusOutlined />}
                    >
                      {isH ? '添加升级话术' : '添加异议Q&A'}
                    </Button>
                  </Form.Item>
                </>
              )}
                  </Form.List>
                </Form.Item>
              );
            }}
          </Form.Item>

          {/* 评估标准配置 */}
          <Divider orientation="left">评估标准</Divider>
          
          <Form.Item label="评估标准配置">
            <Space direction="vertical" style={{ width: '100%' }}>
              {currentEvaluationStandard ? (
                <Card size="small">
                  <Space direction="vertical" style={{ width: '100%' }}>
                    <div><strong>标准名称：</strong>{currentEvaluationStandard.standard_name}</div>
                    <div><strong>环节数量：</strong>{currentEvaluationStandard.sections?.length || 0} 个</div>
                    <Tag color="blue">场景专属</Tag>
                    <Button 
                      type="link" 
                      onClick={() => setEvalStandardModalVisible(true)}
                    >
                      修改评估标准
                    </Button>
                  </Space>
                </Card>
              ) : (
                <Alert
                  message="未设置评估标准"
                  description="点击下方按钮从模板导入并编辑评估标准"
                  type="info"
                  showIcon
                  action={
                    <Button 
                      size="small" 
                      type="primary"
                      onClick={() => setEvalStandardModalVisible(true)}
                    >
                      设置评估标准
                    </Button>
                  }
                />
              )}
            </Space>
          </Form.Item>

          {/* 流程概述生成 */}
          <Divider orientation="left">流程概述</Divider>
          
          <Form.Item label="流程概述生成">
            <Space direction="vertical" style={{ width: '100%' }}>
              <Alert
                message={
                  <Space>
                    {processOverviewGenerated ? (
                      <>
                        <CheckCircleOutlined style={{ color: '#52c41a' }} />
                        <span>流程概述已生成</span>
                      </>
                    ) : (
                      <>
                        <QuestionCircleOutlined />
                        <span>未生成流程概述</span>
                      </>
                    )}
                  </Space>
                }
                description={
                  processOverviewGenerated 
                    ? "流程概述已根据评估标准生成，并将注入到AI对话的系统提示词中" 
                    : "选择一个评估标准模板，点击下方按钮生成流程概述。生成后才能保存场景。"
                }
                type={processOverviewGenerated ? "success" : "warning"}
                showIcon={false}
              />
              
              {/* 当前评估标准显示 */}
              <div>
                <Typography.Text strong>评估标准：</Typography.Text>
                <Tooltip title="流程概述将自动使用场景配置的评估标准生成">
                  <QuestionCircleOutlined style={{ marginLeft: 4, color: '#999' }} />
                </Tooltip>
                
                {/* 显示当前场景配置的评估标准 */}
                {currentEvaluationStandard ? (
                  <Alert
                    message={
                      <span>
                        <strong>当前评估标准：</strong>
                        {currentEvaluationStandard.standard_name || '未命名'}
                      </span>
                    }
                    description="流程概述将自动使用此评估标准生成"
                    type="success"
                    showIcon
                    style={{ marginTop: 8 }}
                  />
                ) : (
                  <Alert
                    message="尚未配置评估标准"
                    description="请先在上方的「评估标准」区域设置评估标准，保存场景后即可生成流程概述"
                    type="warning"
                    showIcon
                    style={{ marginTop: 8 }}
                  />
                )}
              </div>
              
              <Button
                type="primary"
                icon={<ThunderboltOutlined />}
                onClick={handleGenerateProcessOverview}
                loading={processOverviewGenerating}
                disabled={!currentEvaluationStandard || processOverviewGenerating}
                block
              >
                {processOverviewGenerating ? '生成中...' : '生成流程概述'}
              </Button>

              {showProcessOverviewOutput && (
                <Card 
                  size="small" 
                  title={
                    <Space>
                      <Spin spinning={processOverviewGenerating} size="small" />
                      <span>流程概述生成输出</span>
                    </Space>
                  }
                  style={{ maxHeight: '400px', overflow: 'auto' }}
                >
                  {processOverviewOutput ? (
                    <ReactMarkdown>{processOverviewOutput}</ReactMarkdown>
                  ) : (
                    <Typography.Text type="secondary">等待生成...</Typography.Text>
                  )}
                </Card>
              )}
            </Space>
          </Form.Item>

          <Divider orientation="left">模式配置</Divider>

          <Form.Item noStyle shouldUpdate={(prevValues, currentValues) => prevValues.mode !== currentValues.mode}>
            {({ getFieldValue }) => {
              const mode = getFieldValue('mode');
              
              if (mode === 'phases') {
                return (
                  <div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
                      <Title level={5}>环节配置</Title>
                      <Button type="dashed" icon={<PlusOutlined />} onClick={() => addItem('phases')}>
                        添加环节
                      </Button>
                    </div>
                    {renderPhasesForm()}
                  </div>
                );
              } else if (mode === 'goals') {
                return (
                  <div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
                      <Title level={5}>目标配置</Title>
                      <Button type="dashed" icon={<PlusOutlined />} onClick={() => addItem('goals')}>
                        添加目标
                      </Button>
                    </div>
                    {renderGoalsForm()}
                  </div>
                );
              } else if (mode === 'freeform') {
                return (
                  <div>
                    <Title level={5}>自由填写</Title>
                    {renderFreeformForm()}
                  </div>
                );
              }
              
              return null;
            }}
          </Form.Item>
              </Form>
            </div>
          </Col>
          
          {/* 右侧：剧本信息显示区域 */}
          <Col span={10}>
            <div style={{ 
              height: '70vh',
              position: 'sticky',
              top: 0
            }}>
              <ScriptInfoPanel
                scriptInfo={currentScriptInfo}
                scriptStatus={currentScriptStatus}
                scriptGeneratedAt={editingScene?.scriptGeneratedAt ? new Date(editingScene.scriptGeneratedAt) : undefined}
                onRegenerate={handleRegenerateScript}
                loading={scriptGenerating}
                variant={form.getFieldValue('variant') || 'classic'}
              />
            </div>
          </Col>
        </Row>
      </Modal>

      {/* 评估标准设置Modal */}
      <EvaluationStandardSetupModal
        visible={evalStandardModalVisible}
        onCancel={() => setEvalStandardModalVisible(false)}
        onSave={(standard) => {
          setCurrentEvaluationStandard(standard);
          setEvalStandardModalVisible(false);
        }}
        currentStandard={currentEvaluationStandard}
        keyMessages={
          (form.getFieldValue('keyMessages') || []).filter((msg: any) => msg && msg.content)
        }
        objectionQA={
          (form.getFieldValue('objectionQA') || []).filter((qa: any) => qa && qa.question)
        }
      />
    </div>
  );
};

export default SceneManagement;