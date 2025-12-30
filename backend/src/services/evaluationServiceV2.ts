/**
 * 评估服务 V2 - 批量评估版本
 * 
 * 核心改进：
 * 1. 信息传递：每个环节一次AI调用（而非逐条）
 * 2. 异议处理：每个环节一次AI调用（而非逐条）
 * 3. 其他环节：所有环节一次AI调用
 * 4. 总体简报：基于环节小结生成
 * 
 * 性能提升：AI调用次数从12次降至4-6次
 */

import { v4 as uuidv4 } from 'uuid';
import { db } from '../models/database';
import { sceneService } from './sceneService';
import { evaluationStandardService } from './evaluationStandardService';
import { auditService } from './auditService';
import { openaiService } from './openaiService';
import { evaluationProgressManager } from './evaluationProgressManager';
import {
  Scene,
  KeyMessage,
  ObjectionQA,
  EvaluationSection,
  ScoringPointConfig,
  ConversationEvaluation,
  EvaluationStandard
} from '../types';

// ============================================================================
// 类型定义
// ============================================================================

interface EvaluationSectionWithPoints extends EvaluationSection {
  scoring_points: ScoringPointConfig[];
}

// 信息传递 Individual 模式的评估结果
interface InfoDeliveryIndividualResult {
  message_evaluations: Array<{
    message_id: string;
    delivery_status: '完整传达' | '部分传达' | '未传达';
    score: number;
    evidence: string;
    suggestions: string;
  }>;
  section_summary: string;
  overall_score: number;
}

// 信息传递 Overall 模式的评估结果
interface InfoDeliveryOverallResult {
  overall_evaluation: {
    delivery_quality: string;
    score: number;
    evidence: string;
    suggestions: string;
  };
  section_summary: string;
}

// 异议处理评估结果
interface ObjectionHandlingResult {
  objection_evaluations: Array<{
    objection_id: string;
    handling_status: '有效处理' | '部分处理' | '未处理';
    score: number;
    evidence: string;
    suggestions: string;
  }>;
  section_summary: string;
  overall_score: number;
}

// 其他环节批量评估结果
interface OtherSectionsResult {
  section_evaluations: Array<{
    section_id: string;
    section_name: string;
    score: number;
    review: string;
    suggestions: string;
  }>;
  overall_summary: string;
}

// 总体简报结果
interface OverallBriefingResult {
  overall_summary: string;
  key_strengths: string[];
  key_improvements: string[];
  final_score: number;
}

// 环节小结
interface SectionSummary {
  section_id: string;
  section_name: string;
  section_type: string;
  summary: string;
  score?: number;
}

// ============================================================================
// Prompt 模板
// ============================================================================

class PromptTemplates {
  /**
   * 信息传递 Individual 模式 Prompt
   */
  static buildInfoDeliveryIndividualPrompt(
    conversationHistory: string,
    messages: Array<{ id: string; content: string; semanticPoints: string[] }>,
    scoringPoints: ScoringPointConfig[]
  ): string {
    // 格式化待传递信息
    const messagesText = messages.map((msg, index) => {
      let text = `【信息${index + 1}】(ID: ${msg.id})\n内容：${msg.content}`;
      if (msg.semanticPoints && msg.semanticPoints.length > 0) {
        text += `\n语义点（评估时需确认这些要点是否都传达）：\n${msg.semanticPoints.map(sp => `  - ${sp}`).join('\n')}`;
      }
      return text;
    }).join('\n\n');

    // 格式化评分标准
    const scoringPointsText = scoringPoints.map((sp, index) => 
      `${index + 1}. ${sp.point_name}（权重：${sp.point_weight}）`
    ).join('\n');

    return `你是一位专业的医药代表培训评估专家。请根据以下对话历史，评估练习者对每条待传递信息的传达情况。

## 对话历史
${conversationHistory}

## 待传递的关键信息
${messagesText}

## 评分标准
${scoringPointsText}

## 评估要求
1. **逐条评估**：对每条信息分别评估，判断是否传达、传达的完整性
2. **语义点检查**：如果信息有语义点，需要逐一确认每个语义点是否都体现在对话中
3. **证据引用**：引用对话中的具体内容作为评估依据
4. **建设性建议**：针对每条信息的传达情况，给出改进建议
5. **环节小结**：在评估完所有信息后，给出本环节的整体小结

## 输出格式（严格JSON）
请严格按照以下JSON格式输出，不要添加任何其他文字：

{
  "message_evaluations": [
    {
      "message_id": "信息ID",
      "delivery_status": "完整传达 | 部分传达 | 未传达",
      "score": 0.0-1.0之间的分数,
      "evidence": "对话中的具体证据",
      "suggestions": "改进建议"
    }
  ],
  "section_summary": "本环节的整体评估小结，包括总体表现、亮点、不足",
  "overall_score": 0.0-1.0之间的总分
}`;
  }

  /**
   * 信息传递 Overall 模式 Prompt
   */
  static buildInfoDeliveryOverallPrompt(
    conversationHistory: string,
    messages: Array<{ id: string; content: string; semanticPoints: string[] }>,
    scoringPoints: ScoringPointConfig[]
  ): string {
    // 格式化待传递信息
    const messagesText = messages.map((msg, index) => {
      let text = `${index + 1}. ${msg.content}`;
      if (msg.semanticPoints && msg.semanticPoints.length > 0) {
        text += `\n   语义点：${msg.semanticPoints.map(sp => `\n   - ${sp}`).join('')}`;
      }
      return text;
    }).join('\n\n');

    // 格式化评分标准
    const scoringPointsText = scoringPoints.map((sp, index) => 
      `${index + 1}. ${sp.point_name}（权重：${sp.point_weight}）`
    ).join('\n');

    return `你是一位专业的医药代表培训评估专家。请根据以下对话历史，对练习者的整体信息传递质量进行评估。

## 对话历史
${conversationHistory}

## 待传递的关键信息
${messagesText}

## 评分标准
${scoringPointsText}

## 评估要求
1. **整体评估**：不需要逐条评估每个信息，而是评估整体信息传递的质量
2. **综合考量**：考虑信息的完整性、准确性、表达方式、逻辑性等
3. **语义点参考**：参考语义点，但不需要逐一检查每个语义点
4. **证据引用**：引用对话中的具体内容作为评估依据
5. **建设性建议**：给出整体改进建议

## 输出格式（严格JSON）
请严格按照以下JSON格式输出，不要添加任何其他文字：

{
  "overall_evaluation": {
    "delivery_quality": "对整体信息传递质量的描述性评价",
    "score": 0.0-1.0之间的分数,
    "evidence": "对话中的具体证据",
    "suggestions": "整体改进建议"
  },
  "section_summary": "本环节的整体评估小结"
}`;
  }

  /**
   * 异议处理 Prompt
   */
  static buildObjectionHandlingPrompt(
    conversationHistory: string,
    objections: Array<{ id: string; question: string; answer: string; answerSemanticPoints: string[] }>,
    scoringPoints: ScoringPointConfig[]
  ): string {
    // 格式化异议
    const objectionsText = objections.map((obj, index) => {
      let text = `【异议${index + 1}】(ID: ${obj.id})\n异议：${obj.question}\n建议回应策略：${obj.answer}`;
      if (obj.answerSemanticPoints && obj.answerSemanticPoints.length > 0) {
        text += `\n回应策略的语义点（评估时需确认这些要点是否都体现）：\n${obj.answerSemanticPoints.map(sp => `  - ${sp}`).join('\n')}`;
      }
      return text;
    }).join('\n\n');

    // 格式化评分标准
    const scoringPointsText = scoringPoints.map((sp, index) => 
      `${index + 1}. ${sp.point_name}（权重：${sp.point_weight}）`
    ).join('\n');

    return `你是一位专业的医药代表培训评估专家。请根据以下对话历史，评估练习者对每个异议的处理情况。

## 对话历史
${conversationHistory}

## 需要处理的异议
${objectionsText}

## 评分标准
${scoringPointsText}

## 评估要求
1. **逐条评估**：对每个异议分别评估，判断是否有效处理
2. **语义点检查**：如果回应策略有语义点，需要逐一确认每个语义点是否都体现在对话中
3. **处理质量**：评估异议处理的及时性、有效性、专业性
4. **证据引用**：引用对话中的具体内容作为评估依据
5. **建设性建议**：针对每个异议的处理情况，给出改进建议
6. **环节小结**：在评估完所有异议后，给出本环节的整体小结

## 输出格式（严格JSON）
请严格按照以下JSON格式输出，不要添加任何其他文字：

{
  "objection_evaluations": [
    {
      "objection_id": "异议ID",
      "handling_status": "有效处理 | 部分处理 | 未处理",
      "score": 0.0-1.0之间的分数,
      "evidence": "对话中的具体证据",
      "suggestions": "改进建议"
    }
  ],
  "section_summary": "本环节的整体评估小结，包括总体表现、亮点、不足",
  "overall_score": 0.0-1.0之间的总分
}`;
  }

  /**
   * 其他环节批量评估 Prompt
   */
  static buildOtherSectionsBatchPrompt(
    conversationHistory: string,
    sections: Array<{
      section_id: string;
      section_name: string;
      section_type: string;
      scoringPoints: ScoringPointConfig[];
    }>
  ): string {
    // 格式化环节
    const sectionsText = sections.map((section, idx) => {
      const scoringPointsText = section.scoringPoints.map((sp, spIndex) => 
        `   ${spIndex + 1}. ${sp.point_name}（权重：${sp.point_weight}）`
      ).join('\n');
      
      return `【环节${idx + 1}】${section.section_name} (ID: ${section.section_id})\n类型：${section.section_type}\n评分标准：\n${scoringPointsText}`;
    }).join('\n\n');

    return `你是一位专业的医药代表培训评估专家。请根据以下对话历史，对各个环节进行评估。

## 对话历史
${conversationHistory}

## 需要评估的环节
${sectionsText}

## 评估要求
1. **逐个评估**：对每个环节分别评估，根据其评分标准打分
2. **证据引用**：引用对话中的具体内容作为评估依据
3. **建设性建议**：针对每个环节给出改进建议
4. **整体小结**：在评估完所有环节后，给出整体小结

## 输出格式（严格JSON）
请严格按照以下JSON格式输出，不要添加任何其他文字：

{
  "section_evaluations": [
    {
      "section_id": "环节ID",
      "section_name": "环节名称",
      "score": 0.0-1.0之间的分数,
      "review": "对该环节的评价，引用具体证据",
      "suggestions": "改进建议"
    }
  ],
  "overall_summary": "所有环节的整体评估小结"
}`;
  }

  /**
   * 总体简报 Prompt
   */
  static buildOverallBriefingPrompt(
    sectionSummaries: SectionSummary[]
  ): string {
    const summariesText = sectionSummaries.map((summary) => 
      `【${summary.section_name}】(${summary.section_type})\n${summary.summary}${summary.score !== undefined ? `\n得分：${summary.score}` : ''}`
    ).join('\n\n');

    return `你是一位专业的医药代表培训评估专家。请根据以下各环节的评估小结，生成一份总体简报。

## 各环节评估小结
${summariesText}

## 要求
1. **总体概述**：总结练习者的整体表现
2. **关键优势**：列出3-5个主要优点
3. **改进方向**：列出3-5个需要改进的方面
4. **综合评分**：给出0.0-1.0之间的综合得分

## 输出格式（严格JSON）
请严格按照以下JSON格式输出，不要添加任何其他文字：

{
  "overall_summary": "总体评估概述，200-300字",
  "key_strengths": ["优势1", "优势2", "优势3"],
  "key_improvements": ["改进点1", "改进点2", "改进点3"],
  "final_score": 0.0-1.0之间的综合得分
}`;
  }
}

// ============================================================================
// 评估服务 V2
// ============================================================================

class EvaluationServiceV2 {
  // 不再创建独立的客户端，直接使用openaiService

  /**
   * 主评估流程
   */
  async executeEvaluation(
    conversationId: string,
    standardIdOrConfig?: string
  ): Promise<ConversationEvaluation> {
    console.log(`\n🚀 [评估V2] 开始评估 conversationId: ${conversationId}`);
    
    // 初始化进度
    evaluationProgressManager.initProgress(conversationId);
    
    try {
    
    // 1. 提取对话历史（从messages表）
    const conversationHistory = await this.extractConversationHistory(conversationId);
    
    // 2. 获取场景（通过conversation的task_id）
    const scene = await this.getSceneByConversationId(conversationId);
    if (!scene) {
      throw new Error('无法获取对话所属的场景信息');
    }

    console.log(`📋 场景: ${scene.name || '未命名'} (ID: ${scene.id})`);

    // 3. 获取评估标准
    let sections: EvaluationSectionWithPoints[];
    let standardName: string;
    
    if (scene.evaluationStandard) {
      // 使用场景自带的评估标准
      console.log('📋 使用场景自带的评估标准');
      standardName = scene.evaluationStandard.standard_name;
      sections = scene.evaluationStandard.sections.map(s => ({
        id: s.section_id,
        standard_id: 'scene_embedded',
        section_name: s.section_name,
        section_type: s.section_type,
        section_weight: s.section_weight,
        order_index: s.order_index,
        referenced_messages: s.referenced_messages,
        evaluation_mode: s.evaluation_mode,
        referenced_objections: s.referenced_objections,
        scoring_points: s.scoring_points || [],
        created_at: new Date()
      })) as EvaluationSectionWithPoints[];
    } else if (standardIdOrConfig) {
      // 使用指定的评估标准
      console.log(`📋 使用指定的评估标准: ${standardIdOrConfig}`);
      const standard = await evaluationStandardService.getStandardById(standardIdOrConfig) as EvaluationStandard & { sections: EvaluationSectionWithPoints[] };
      if (!standard) {
        throw new Error(`评估标准不存在: ${standardIdOrConfig}`);
      }
      standardName = standard.name;
      sections = standard.sections;
    } else {
      throw new Error('未指定评估标准');
    }

    console.log(`📊 评估标准: ${standardName}, 共${sections.length}个环节`);
    evaluationProgressManager.updateProgress(conversationId, 'prepare', `准备评估 ${sections.length} 个环节...`, 10);

    // 4. 分类环节
    const infoDeliverySections = sections.filter(s => s.section_type === 'info_delivery');
    const objectionHandlingSections = sections.filter(s => s.section_type === 'objection_handling');
    const otherSections = sections.filter(s => 
      s.section_type !== 'info_delivery' && s.section_type !== 'objection_handling'
    );

    console.log(`📦 环节分组: 信息传递(${infoDeliverySections.length}), 异议处理(${objectionHandlingSections.length}), 其他(${otherSections.length})`);
    
    const totalParallelTasks = infoDeliverySections.length + objectionHandlingSections.length + (otherSections.length > 0 ? 1 : 0);
    evaluationProgressManager.updateProgress(conversationId, 'parallel_start', `开始并行评估 ${totalParallelTasks} 个任务...`, 20);

    // 5. 并行执行评估
    const allSummaries: SectionSummary[] = [];
    
    // 用于存储三类评估结果
    let infoDeliveryResult: any = null;
    let objectionHandlingResult: any = null;
    const generalResults: any[] = [];
    
    let completedTasks = 0;

    const parallelTasks = [];

    // 5.1 信息传递环节（每个环节一个任务）
    for (const section of infoDeliverySections) {
      // 开始前更新进度
      evaluationProgressManager.updateProgress(conversationId, 'info_delivery_start', `开始信息传递评估: ${section.section_name}`, 25);
      
      parallelTasks.push(
        this.evaluateInfoDeliverySection(section, scene, conversationHistory, conversationId)
          .then(result => {
            completedTasks++;
            const progress = 20 + Math.floor((completedTasks / totalParallelTasks) * 50);
            evaluationProgressManager.updateProgress(conversationId, 'info_delivery', `完成信息传递评估: ${section.section_name}`, progress);
            // 只保留第一个信息传递结果（通常只有一个）
            if (!infoDeliveryResult) {
              infoDeliveryResult = {
                section_name: section.section_name,
                section_score: result.score,
                messages: result.details?.messages || [],
                summary: result.summary
              };
            }
            allSummaries.push({
              section_id: section.id || 'unknown',
              section_name: section.section_name,
              section_type: 'info_delivery',
              summary: result.summary,
              score: result.score
            });
          })
      );
    }

    // 5.2 异议处理环节（每个环节一个任务）
    for (const section of objectionHandlingSections) {
      // 开始前更新进度
      evaluationProgressManager.updateProgress(conversationId, 'objection_handling_start', `开始异议处理评估: ${section.section_name}`, 40);
      
      parallelTasks.push(
        this.evaluateObjectionHandlingSection(section, scene, conversationHistory, conversationId)
          .then(result => {
            completedTasks++;
            const progress = 20 + Math.floor((completedTasks / totalParallelTasks) * 50);
            evaluationProgressManager.updateProgress(conversationId, 'objection_handling', `完成异议处理评估: ${section.section_name}`, progress);
            // 只保留第一个异议处理结果（通常只有一个）
            if (!objectionHandlingResult) {
              objectionHandlingResult = {
                section_name: section.section_name,
                section_score: result.score,
                objections: result.details?.objections || [],
                summary: result.summary
              };
            }
            allSummaries.push({
              section_id: section.id || 'unknown',
              section_name: section.section_name,
              section_type: 'objection_handling',
              summary: result.summary,
              score: result.score
            });
          })
      );
    }

    // 5.3 其他环节（所有环节一个任务）
    if (otherSections.length > 0) {
      // 开始前更新进度
      evaluationProgressManager.updateProgress(conversationId, 'other_sections_start', `开始其他环节评估（${otherSections.length}个环节）`, 55);
      
      parallelTasks.push(
        this.evaluateOtherSections(otherSections, conversationHistory, conversationId)
          .then(result => {
            completedTasks++;
            const progress = 20 + Math.floor((completedTasks / totalParallelTasks) * 50);
            evaluationProgressManager.updateProgress(conversationId, 'other_sections', `完成其他环节评估`, progress);
            // 将其他环节的结果拆分成独立的环节
            if (result.details?.section_evaluations) {
              for (const sectionEval of result.details.section_evaluations) {
                generalResults.push({
                  section_name: sectionEval.section_name,
                  section_score: sectionEval.score,
                  evaluation: sectionEval.review
                });
              }
            }
            allSummaries.push({
              section_id: 'other_sections_batch',
              section_name: '其他环节',
              section_type: 'other',
              summary: result.summary
            });
          })
      );
    }

    // 等待所有并行任务完成
    console.log(`⏳ 等待${parallelTasks.length}个并行评估任务完成...`);
    await Promise.all(parallelTasks);
    console.log(`✅ 所有并行评估任务完成`);
    evaluationProgressManager.updateProgress(conversationId, 'parallel_done', '并行评估完成，生成总体简报...', 70);

    // 6. 生成总体简报
    console.log(`📝 生成总体简报...`);
    const briefing = await this.generateOverallBriefing(allSummaries, conversationId);
    evaluationProgressManager.updateProgress(conversationId, 'briefing_done', '总体简报生成完成，保存结果...', 90);

    // 7. 构建符合前端期望的数据结构
    const step1Data = {
      info_delivery: infoDeliveryResult,
      objection_handling: objectionHandlingResult,
      overall_summary: {
        strengths: briefing.key_strengths || [],
        improvements: briefing.key_improvements || [],
        overall_evaluation: briefing.overall_summary || ''
      }
    };

    const step2Data = generalResults;

    // 8. 保存评估记录
    const evaluationId = uuidv4();
    const now = new Date().toISOString();

    await db.run(
      `INSERT INTO conversation_evaluations (
        id, conversation_id, standard_id, step1_result, step2_result,
        total_score, step1_model, conversation_history, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        evaluationId,
        conversationId,
        standardIdOrConfig || 'scene_embedded',
        JSON.stringify(step1Data),
        JSON.stringify(step2Data),
        briefing.final_score,
        'chatbot-faq-azure-gpt-4o',
        conversationHistory,
        now
      ]
    );

    console.log(`✅ [评估V2] 评估完成, evaluationId: ${evaluationId}, 总分: ${briefing.final_score}`);
    
    // 标记评估完成
    evaluationProgressManager.completeProgress(conversationId);

    return {
      id: evaluationId,
      conversation_id: conversationId,
      standard_id: standardIdOrConfig || 'scene_embedded',
      info_delivery: infoDeliveryResult,
      objection_handling: objectionHandlingResult,
      general: step2Data,
      overall_summary: step1Data.overall_summary,
      total_score: briefing.final_score,
      step1_model: 'chatbot-faq-azure-gpt-4o',
      conversation_history: conversationHistory,
      created_at: new Date(now)
    } as any;
    } catch (error) {
      // 标记评估失败
      const errorMessage = error instanceof Error ? error.message : '未知错误';
      evaluationProgressManager.failProgress(conversationId, errorMessage);
      throw error;
    }
  }

  /**
   * 评估信息传递环节
   */
  private async evaluateInfoDeliverySection(
    section: EvaluationSectionWithPoints,
    scene: Scene,
    conversationHistory: string,
    conversationId: string
  ): Promise<{ summary: string; score: number; details: any }> {
    console.log(`\n📦 [信息传递] 评估环节: ${section.section_name}`);

    // 获取待评估的信息
    const allMessages = (scene.keyMessages || []) as KeyMessage[];
    const referencedIds = section.referenced_messages || [];
    
    let messagesToEvaluate: KeyMessage[];
    if (referencedIds.length > 0) {
      // 只评估引用的信息
      messagesToEvaluate = allMessages.filter(msg => 
        typeof msg === 'object' && referencedIds.includes(msg.id)
      );
      console.log(`  📌 引用了${referencedIds.length}条信息，实际找到${messagesToEvaluate.length}条`);
    } else {
      // 评估所有信息
      messagesToEvaluate = allMessages.filter(msg => typeof msg === 'object') as KeyMessage[];
      console.log(`  📌 评估所有${messagesToEvaluate.length}条信息`);
    }

    if (messagesToEvaluate.length === 0) {
      console.log(`  ⚠️  没有需要评估的信息`);
      return {
        summary: '本环节没有需要评估的信息',
        score: 0,
        details: null
      };
    }

    // 根据评估模式选择prompt
    const evaluationMode = section.evaluation_mode || 'individual';
    console.log(`  📊 评估模式: ${evaluationMode}`);

    let result: InfoDeliveryIndividualResult | InfoDeliveryOverallResult;
    let prompt: string;

    if (evaluationMode === 'individual') {
      // Individual模式：逐条评估
      prompt = PromptTemplates.buildInfoDeliveryIndividualPrompt(
        conversationHistory,
        messagesToEvaluate,
        section.scoring_points
      );
      result = await this.callAI<InfoDeliveryIndividualResult>(
        prompt,
        conversationId,
        'info_delivery_individual'
      );
      
      return {
        summary: result.section_summary,
        score: result.overall_score,
        details: result
      };
    } else {
      // Overall模式：整体评估
      prompt = PromptTemplates.buildInfoDeliveryOverallPrompt(
        conversationHistory,
        messagesToEvaluate,
        section.scoring_points
      );
      result = await this.callAI<InfoDeliveryOverallResult>(
        prompt,
        conversationId,
        'info_delivery_overall'
      );
      
      return {
        summary: result.section_summary,
        score: result.overall_evaluation.score,
        details: result
      };
    }
  }

  /**
   * 评估异议处理环节
   */
  private async evaluateObjectionHandlingSection(
    section: EvaluationSectionWithPoints,
    scene: Scene,
    conversationHistory: string,
    conversationId: string
  ): Promise<{ summary: string; score: number; details: any }> {
    console.log(`\n🛡️  [异议处理] 评估环节: ${section.section_name}`);

    // 获取待评估的异议
    const allObjections = (scene.objectionQA || []) as ObjectionQA[];
    const referencedIds = section.referenced_objections || [];
    
    let objectionsToEvaluate: ObjectionQA[];
    if (referencedIds.length > 0) {
      // 只评估引用的异议
      objectionsToEvaluate = allObjections.filter(obj => 
        typeof obj === 'object' && referencedIds.includes(obj.id)
      );
      console.log(`  📌 引用了${referencedIds.length}条异议，实际找到${objectionsToEvaluate.length}条`);
    } else {
      // 评估所有异议
      objectionsToEvaluate = allObjections.filter(obj => typeof obj === 'object') as ObjectionQA[];
      console.log(`  📌 评估所有${objectionsToEvaluate.length}条异议`);
    }

    if (objectionsToEvaluate.length === 0) {
      console.log(`  ⚠️  没有需要评估的异议`);
      return {
        summary: '本环节没有需要评估的异议',
        score: 0,
        details: null
      };
    }

    // 构建prompt并调用AI
    const prompt = PromptTemplates.buildObjectionHandlingPrompt(
      conversationHistory,
      objectionsToEvaluate,
      section.scoring_points
    );

    const result = await this.callAI<ObjectionHandlingResult>(
      prompt,
      conversationId,
      'objection_handling'
    );

    return {
      summary: result.section_summary,
      score: result.overall_score,
      details: result
    };
  }

  /**
   * 批量评估其他环节
   */
  private async evaluateOtherSections(
    sections: EvaluationSectionWithPoints[],
    conversationHistory: string,
    conversationId: string
  ): Promise<{ summary: string; details: any }> {
    console.log(`\n🎯 [其他环节] 批量评估${sections.length}个环节`);

    const sectionsData = sections.map(s => ({
      section_id: s.id || 'unknown',
      section_name: s.section_name,
      section_type: s.section_type,
      scoringPoints: s.scoring_points
    }));

    const prompt = PromptTemplates.buildOtherSectionsBatchPrompt(
      conversationHistory,
      sectionsData
    );

    const result = await this.callAI<OtherSectionsResult>(
      prompt,
      conversationId,
      'other_sections_batch'
    );

    return {
      summary: result.overall_summary,
      details: result
    };
  }

  /**
   * 生成总体简报
   */
  private async generateOverallBriefing(
    sectionSummaries: SectionSummary[],
    conversationId: string
  ): Promise<OverallBriefingResult> {
    console.log(`\n📝 [总体简报] 基于${sectionSummaries.length}个环节小结生成`);

    const prompt = PromptTemplates.buildOverallBriefingPrompt(sectionSummaries);

    const result = await this.callAI<OverallBriefingResult>(
      prompt,
      conversationId,
      'overall_briefing'
    );

    return result;
  }

  /**
   * 调用AI并解析JSON结果
   */
  private async callAI<T>(
    prompt: string,
    conversationId: string,
    evaluationType: string
  ): Promise<T> {
    const startTime = Date.now();
    
    // 构建完整的请求参数
    const requestParams = {
      model: 'chatbot-faq-azure-gpt-4o',
      messages: [
        { role: 'user' as const, content: prompt }
      ],
      temperature: 0.3,
    };
    
    try {
      // 根据模型选择正确的客户端
      const client = openaiService.getClient(requestParams.model);
      // 调用AI
      const completion = await client.chat.completions.create(requestParams);

      const response = completion.choices[0]?.message?.content;
      if (!response) {
        throw new Error('AI返回为空');
      }

      const responseTimeMs = Date.now() - startTime;
      console.log(`  ⏱️  AI调用耗时: ${responseTimeMs}ms`);

      // 解析JSON
      const jsonMatch = response.match(/\{[\s\S]*\}/);
      if (!jsonMatch) {
        throw new Error('AI返回内容不包含有效JSON');
      }

      const result = JSON.parse(jsonMatch[0]) as T;

      // 记录完整的审计日志
      await auditService.logAIInteraction({
        conversationId: conversationId,
        systemPrompt: `[评估V2-${evaluationType}]`,
        userInput: prompt.substring(0, 200) + (prompt.length > 200 ? '...' : ''),  // 简化版（前200字符）
        aiRawOutput: response,
        aiParsedOutput: JSON.stringify(result),
        modelUsed: 'chatbot-faq-azure-gpt-4o',
        isParsingSuccessful: true,
        // 新增：完整信息
        apiRequestFull: requestParams,
        apiResponseFull: completion,
        promptTokens: completion.usage?.prompt_tokens || 0,
        completionTokens: completion.usage?.completion_tokens || 0,
        totalTokens: completion.usage?.total_tokens || 0,
        responseTimeMs: responseTimeMs,
        callType: 'evaluation_v2',
        // 提示词追踪（硬编码提示词）
        promptId: 'hardcoded',
        promptName: `评估V2（硬编码）- ${evaluationType}`
      });

      return result;
    } catch (error) {
      const responseTimeMs = Date.now() - startTime;
      console.error(`  ❌ AI调用失败:`, error);
      
      // 记录失败的审计日志
      await auditService.logAIInteraction({
        conversationId: conversationId,
        systemPrompt: `[评估V2-${evaluationType}]`,
        userInput: prompt.substring(0, 200) + (prompt.length > 200 ? '...' : ''),
        aiRawOutput: '',
        modelUsed: 'chatbot-faq-azure-gpt-4o',
        isParsingSuccessful: false,
        parsingError: error instanceof Error ? error.message : '未知错误',
        // 新增：完整信息（失败情况）
        apiRequestFull: requestParams,
        apiResponseFull: null,
        responseTimeMs: responseTimeMs,
        callType: 'evaluation_v2',
        // 提示词追踪（硬编码提示词）
        promptId: 'hardcoded',
        promptName: `评估V2（硬编码）- ${evaluationType}`
      });
      
      throw error;
    }
  }

  /**
   * 提取对话历史（纯对话内容，从messages表）
   */
  private async extractConversationHistory(conversationId: string): Promise<string> {
    const messageRows = await db.all<any>(
      'SELECT role, content FROM messages WHERE conversation_id = ? ORDER BY timestamp ASC',
      [conversationId]
    );

    if (messageRows.length === 0) {
      return '暂无对话记录';
    }

    return messageRows.map(row => {
      const roleLabel = row.role === 'user' ? '学员' : '客户';
      return `${roleLabel}: ${row.content}`;
    }).join('\n');
  }

  /**
   * 通过conversationId获取场景（通过task_id关联）
   */
  private async getSceneByConversationId(conversationId: string): Promise<Scene | null> {
    try {
      // 从conversations表获取task_id
      const conversation = await db.get<{ task_id: string }>(
        'SELECT task_id FROM conversations WHERE id = ?',
        [conversationId]
      );

      if (!conversation?.task_id) {
        return null;
      }

      // 从scenes表获取场景信息
      const scene = await sceneService.getSceneById(conversation.task_id);
      return scene;
    } catch (error) {
      console.error('获取场景失败:', error);
      return null;
    }
  }
}

export const evaluationServiceV2 = new EvaluationServiceV2();

