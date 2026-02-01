/**
 * ManaSim Eval 智能诊断服务
 * 
 * 功能：
 * - 对低分 Trial 进行自动化问题诊断
 * - 分析 TMI 状态更新和下属回复节点的问题
 * - 给出改进建议
 */

import { db } from '../models/database';
import { openaiService } from './openaiService';
import { manasimEvalRunnerService } from './manasimEvalRunnerService';
import { systemSettingsService } from './systemSettingsService';
import { v4 as uuidv4 } from 'uuid';

// 诊断结果结构
export interface DiagnosisResult {
  id?: string;                  // 诊断报告 ID
  trial_id?: string;            // 关联的 Trial ID
  grade_id?: string;            // 关联的 Grade ID
  diagnoser_id?: string;        // 🆕 使用的诊断器 ID
  diagnoser_type?: string;      // 🆕 诊断器类型
  problem_summary: string;      // 问题概要
  root_cause: string;           // 根本原因分析
  problematic_turns: number[];  // 问题轮次
  problematic_nodes: string[];  // 问题节点类型
  suggestions: string[];        // 改进建议
  evidence: string;             // 证据/依据
  raw_analysis?: string;        // 原始分析文本
  // 🔥 LLM 调用原始输入输出
  llm_input: {
    system_prompt: string;
    user_message: string;
  };
  llm_output: string;
  model_used?: string;          // 使用的模型
  created_at?: string;          // 创建时间
}

class ManasimEvalDiagnosisService {
  
  /**
   * 对 Trial 进行智能诊断
   */
  async diagnose(trialId: string, gradeId?: string): Promise<DiagnosisResult> {
    console.log(`[Diagnosis] 开始诊断 Trial: ${trialId}, Grade: ${gradeId || '全部'}`);
    
    // 1. 获取 Trial 完整信息
    const trialData = await manasimEvalRunnerService.getTrialWithConversation(trialId);
    if (!trialData) {
      throw new Error(`Trial ${trialId} 不存在`);
    }

    // 2. 获取 Task 和场景信息
    const task = await this.getTaskInfo(trialData.task_id);
    if (!task) {
      throw new Error(`Task ${trialData.task_id} 不存在`);
    }

    // 3. 获取特定 Grade 的扣分信息（如果指定）
    let gradeInfo = null;
    if (gradeId) {
      gradeInfo = trialData.grades?.find((g: any) => g.id === gradeId);
    } else {
      // 找到分数最低的 Grade
      gradeInfo = trialData.grades?.reduce((lowest: any, g: any) => 
        (!lowest || g.score < lowest.score) ? g : lowest, null);
    }

    // 4. 提取 TMI 状态轨迹（优先从 LLM 调用记录中提取，否则从消息中提取）
    let tmiTrajectory = this.extractTMITrajectoryFromLLMCalls(trialData.llm_calls);
    if (tmiTrajectory === '无 TMI 状态数据') {
      tmiTrajectory = this.extractTMITrajectory(trialData.messages);
    }

    // 5. 提取关键 LLM 节点输出
    const keyNodeOutputs = this.extractKeyNodeOutputs(trialData.llm_calls);

    // 6. 从数据库获取诊断提示词（System Prompt + User Message Template）
    const diagnosisPrompts = await this.getDiagnosisPromptsFromDB();
    const systemPrompt = diagnosisPrompts.systemPrompt;

    // 7. 构造诊断用户消息（优先使用数据库模板，否则使用硬编码模板）
    const userMessage = diagnosisPrompts.userMessageTemplate 
      ? this.buildDiagnosisPromptFromTemplate(diagnosisPrompts.userMessageTemplate, {
          scenario: task.scenario,
          simulator: task.simulator,
          gradeInfo,
          messages: trialData.messages,
          tmiTrajectory,
          keyNodeOutputs,
          nodeGrades: trialData.node_grades
        })
      : this.buildDiagnosisPrompt({
          scenario: task.scenario,
          simulator: task.simulator,
          gradeInfo,
          messages: trialData.messages,
          tmiTrajectory,
          keyNodeOutputs,
          nodeGrades: trialData.node_grades
        });

    // 8. 调用 LLM 进行诊断
    const model = await systemSettingsService.getEvalDiagnoserModel();
    console.log(`[Diagnosis] 调用 LLM 进行分析... (模型: ${model})`);
    const client = openaiService.getClient(model);
    const completion = await client.chat.completions.create({
      model,
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userMessage }
      ],
      temperature: 0.3  // 降低随机性
    });
    const llmResponse = completion.choices[0]?.message?.content || '';

    // 9. 解析诊断结果
    const diagnosis = this.parseDiagnosisResponse(llmResponse);
    
    // 10. 附加原始输入输出和元信息
    diagnosis.llm_input = {
      system_prompt: systemPrompt,
      user_message: userMessage
    };
    diagnosis.llm_output = llmResponse;
    diagnosis.trial_id = trialId;
    if (gradeId) diagnosis.grade_id = gradeId;
    diagnosis.model_used = model;
    
    // 11. 保存诊断报告到数据库
    const reportId = await this.saveDiagnosisReport(diagnosis);
    diagnosis.id = reportId;
    diagnosis.created_at = new Date().toISOString();
    
    console.log('[Diagnosis] 诊断完成，已保存报告:', reportId);
    return diagnosis;
  }

  /**
   * 🆕 使用指定诊断器执行诊断
   */
  async diagnoseWithDiagnoser(
    diagnoserId: string,
    context: {
      trialId?: string;
      gradeId?: string;
      scenarioId?: string;
      // 其他上下文数据
      extraData?: Record<string, any>;
    }
  ): Promise<DiagnosisResult> {
    console.log(`[Diagnosis] 使用诊断器 ${diagnoserId} 执行诊断`);

    // 1. 获取诊断器
    const diagnoser = await db.get<{
      id: string;
      name: string;
      diagnoser_type: string;
      system_prompt: string;
      user_message_template: string;
    }>(
      `SELECT * FROM manasim_eval_diagnosers WHERE id = ? AND is_active = 1`,
      [diagnoserId]
    );

    if (!diagnoser) {
      throw new Error(`诊断器 ${diagnoserId} 不存在或未激活`);
    }

    // 2. 根据诊断器类型收集数据
    const variables = await this.collectDiagnosisVariables(diagnoser.diagnoser_type, context);

    // 3. 渲染 User Message
    const userMessage = this.renderTemplate(diagnoser.user_message_template, variables);

    // 4. 调用 LLM
    const model = await systemSettingsService.getEvalDiagnoserModel();
    console.log(`[Diagnosis] 诊断器类型: ${diagnoser.diagnoser_type}, 模型: ${model}, 调用 LLM...`);
    const client = openaiService.getClient(model);
    const completion = await client.chat.completions.create({
      model,
      messages: [
        { role: 'system', content: diagnoser.system_prompt },
        { role: 'user', content: userMessage }
      ],
      temperature: 0.3
    });
    const llmResponse = completion.choices[0]?.message?.content || '';

    // 5. 解析结果
    const diagnosis = this.parseDiagnosisResponse(llmResponse);
    
    // 6. 附加元信息
    diagnosis.llm_input = {
      system_prompt: diagnoser.system_prompt,
      user_message: userMessage
    };
    diagnosis.llm_output = llmResponse;
    if (context.trialId) diagnosis.trial_id = context.trialId;
    if (context.gradeId) diagnosis.grade_id = context.gradeId;
    diagnosis.diagnoser_id = diagnoserId;
    diagnosis.diagnoser_type = diagnoser.diagnoser_type;
    diagnosis.model_used = model;

    // 7. 保存报告
    const reportId = await this.saveDiagnosisReportWithDiagnoser(diagnosis);
    diagnosis.id = reportId;
    diagnosis.created_at = new Date().toISOString();

    console.log(`[Diagnosis] 诊断完成，报告 ID: ${reportId}`);
    return diagnosis;
  }

  /**
   * 🆕 根据诊断器类型收集变量
   */
  private async collectDiagnosisVariables(
    diagnoserType: string,
    context: { trialId?: string; gradeId?: string; scenarioId?: string; extraData?: Record<string, any> }
  ): Promise<Record<string, string>> {
    const variables: Record<string, string> = {};

    // 对话诊断器 和 能力分析/可能结果诊断器 - 需要 Trial 数据
    if ((diagnoserType === 'conversation' || diagnoserType === 'analysis' || diagnoserType === 'outcome') && context.trialId) {
      const trialData = await manasimEvalRunnerService.getTrialWithConversation(context.trialId);
      if (trialData) {
        const task = await this.getTaskInfo(trialData.task_id);
        if (task) {
          variables['scenario_title'] = task.scenario?.title || '未知';
          variables['scenario_background'] = task.scenario?.background || '未知';
          variables['scenario_goal'] = task.scenario?.goal || '未知';
          variables['scenario_key_points'] = task.scenario?.key_points || '未知';
          variables['partner_bio'] = task.scenario?.partner_bio || '未知';
          variables['tmi_mode'] = task.scenario?.tmi_mode === 'numeric' ? '数值式 TMI' : '传统模式';
          variables['simulator_name'] = task.simulator?.name || '未知';
          
          // 🆕 对话诊断器新增变量
          if (diagnoserType === 'conversation') {
            // 获取场景的更多字段
            const scenarioDetail = await db.get<{
              background_thirdperson: string;
              first_line: string;
              numeric_tmi_definition: string;
            }>(
              `SELECT background_thirdperson, first_line, numeric_tmi_definition 
               FROM manasim_scenarios WHERE id = ?`,
              [task.scenario_id]
            );
            if (scenarioDetail) {
              variables['background_thirdperson'] = scenarioDetail.background_thirdperson || '未设置';
              variables['first_line'] = scenarioDetail.first_line || '无开场白';
              
              // 解析 TMI 定义
              if (scenarioDetail.numeric_tmi_definition) {
                try {
                  const tmiDef = JSON.parse(scenarioDetail.numeric_tmi_definition);
                  const tmiDesc: string[] = [];
                  if (tmiDef.initial_tmi) {
                    tmiDesc.push(`初始值: T=${tmiDef.initial_tmi.trust}, M=${tmiDef.initial_tmi.mindset}, I=${tmiDef.initial_tmi.interest}`);
                  }
                  if (tmiDef.tmi_descriptions) {
                    const desc = tmiDef.tmi_descriptions;
                    if (desc.trust) tmiDesc.push(`T(信任): ${desc.trust}`);
                    if (desc.mindset) tmiDesc.push(`M(心态): ${desc.mindset}`);
                    if (desc.interest) tmiDesc.push(`I(兴趣): ${desc.interest}`);
                  }
                  variables['tmi_definition'] = tmiDesc.join('\n') || '使用默认 TMI 定义';
                } catch {
                  variables['tmi_definition'] = '解析失败';
                }
              } else {
                variables['tmi_definition'] = '使用默认 TMI 定义';
              }
            }
            
            // 获取 Partner 详细信息
            const partner = await db.get<{
              name: string;
              position: string;
              bio: string;
            }>(
              `SELECT name, position, bio FROM manasim_partners WHERE scenario_id = ? LIMIT 1`,
              [task.scenario_id]
            );
            if (partner) {
              variables['partner_name'] = partner.name || '未设置';
              variables['partner_position'] = partner.position || '未设置';
              variables['partner_bio_detail'] = partner.bio || '未设置';
            } else {
              variables['partner_name'] = '未设置';
              variables['partner_position'] = '未设置';
              variables['partner_bio_detail'] = '未设置';
            }
          }
        }

        // 对话历史
        variables['dialog_history'] = trialData.messages?.map((msg: any) => {
          const role = (msg.role === 'user' || msg.role === 'simulator') ? '【领导】' : '【AI下属】';
          return `${role}: ${msg.content}`;
        }).join('\n') || '无对话记录';

        // TMI 轨迹
        variables['tmi_trajectory'] = this.extractTMITrajectoryFromLLMCalls(trialData.llm_calls);
        if (variables['tmi_trajectory'] === '无 TMI 状态数据') {
          variables['tmi_trajectory'] = this.extractTMITrajectory(trialData.messages);
        }

        // 关键节点输出
        variables['key_node_outputs'] = this.extractKeyNodeOutputs(trialData.llm_calls);

        // Grader 信息
        if (context.gradeId) {
          const grade = trialData.grades?.find((g: any) => g.id === context.gradeId);
          if (grade) {
            variables['grader_info'] = `- Grader: ${grade.grader_name_snapshot || '未知'}\n- 评分: ${grade.score}/5\n- 扣分理由: ${grade.reason || '无'}`;
          }
        } else {
          // 🔥 汇总所有 Grader 信息
          const allGrades = trialData.grades || [];
          if (allGrades.length > 0) {
            variables['grader_info'] = allGrades.map((g: any) => 
              `- ${g.grader_name_snapshot || '未知'}: ${g.score}/5 - ${g.reason || '无理由'}`
            ).join('\n');
          } else {
            variables['grader_info'] = '无评分信息';
          }
        }

        // 节点级评分
        variables['node_grade_info'] = trialData.node_grades?.filter((ng: any) => ng.score < 4)
          .map((ng: any) => `- ${ng.grader_name_snapshot}: ${ng.score}分 - ${ng.reason || '无理由'}`)
          .join('\n') || '无节点级低分';

        // 能力分析/可能结果诊断器 - 需要评估结果
        if (diagnoserType === 'analysis' || diagnoserType === 'outcome') {
          variables['analysis_result'] = trialData.evaluation_analysis_result || '无能力分析结果';
          variables['outcome_result'] = trialData.evaluation_outcome_result || '无可能结果预测';
          
          // 获取子能力信息
          if (task?.scenario_id) {
            const subCaps = await db.all<{ name: string }>(
              `SELECT sc.name FROM manasim_sub_capabilities sc
               JOIN manasim_scenario_sub_capabilities ssc ON sc.id = ssc.sub_capability_id
               WHERE ssc.scenario_id = ?`,
              [task.scenario_id]
            );
            variables['sub_capabilities'] = subCaps.map(s => s.name).join('、') || '未关联子能力';
          }
        }
      }
    }

    // 场景设定诊断器 - 需要场景统计数据
    // 如果没有直接传 scenarioId，尝试从 trialId 获取
    let scenarioId = context.scenarioId;
    if (diagnoserType === 'scenario' && !scenarioId && context.trialId) {
      const taskInfo = await db.get<{ scenario_id: string }>(
        `SELECT task.scenario_id FROM manasim_eval_trials t
         JOIN manasim_eval_tasks task ON t.task_id = task.id
         WHERE t.id = ?`,
        [context.trialId]
      );
      scenarioId = taskInfo?.scenario_id;
    }
    
    if (diagnoserType === 'scenario' && scenarioId) {
      const scenario = await db.get<any>(
        `SELECT * FROM manasim_scenarios WHERE id = ?`,
        [scenarioId]
      );
      if (scenario) {
        variables['scenario_title'] = scenario.task_title || '未知';
        variables['scenario_background'] = scenario.background || '未知';
        variables['background_thirdperson'] = scenario.background_thirdperson || '未设置';
        variables['scenario_goal'] = scenario.learner_goal || '未知';
        variables['scenario_key_points'] = scenario.key_points || '未知';
        variables['partner_bio'] = scenario.ai_partner_intro || '未知';
        variables['tmi_mode'] = scenario.tmi_mode === 'numeric' ? '数值式 TMI' : '传统模式';
        variables['first_line'] = scenario.first_line || '无开场白';

        // 获取该场景的所有 Trial 及其评分
        const trials = await db.all<{
          trial_id: string;
          trial_number: number;
          status: string;
          grader_name: string | null;
          score: number | null;
          reason: string | null;
        }>(
          `SELECT t.id as trial_id, t.trial_number, t.status,
                  tg.grader_name_snapshot as grader_name, tg.score, tg.reason
           FROM manasim_eval_trials t
           JOIN manasim_eval_tasks task ON t.task_id = task.id
           LEFT JOIN manasim_eval_trial_grades tg ON t.id = tg.trial_id
           WHERE task.scenario_id = ?
           ORDER BY t.trial_number`,
          [scenarioId]
        );

        // 按 Trial 分组
        const trialMap = new Map<string, { number: number; status: string; grades: { grader: string; score: number; reason: string }[] }>();
        for (const row of trials) {
          if (!trialMap.has(row.trial_id)) {
            trialMap.set(row.trial_id, { number: row.trial_number, status: row.status, grades: [] });
          }
          if (row.grader_name && row.score !== null) {
            trialMap.get(row.trial_id)!.grades.push({
              grader: row.grader_name,
              score: row.score,
              reason: row.reason || ''
            });
          }
        }

        // 统计
        const trialCount = trialMap.size;
        let totalScore = 0;
        let scoreCount = 0;
        let lowScoreCount = 0;  // 有低分（<4）的 Trial 数
        const allProblems: string[] = [];  // 收集所有问题（按 Trial 分组）

        // 🔥 生成 Trial 摘要（包含具体扣分理由，而不是分数列表）
        const summaries: string[] = [];
        trialMap.forEach((trial, _id) => {
          const avgScore = trial.grades.length > 0
            ? trial.grades.reduce((sum, g) => sum + g.score, 0) / trial.grades.length
            : null;
          
          if (avgScore !== null) {
            totalScore += avgScore;
            scoreCount++;
            if (avgScore < 4) lowScoreCount++;
          }

          // 🔥 生成该 Trial 的详细问题摘要（核心改动）
          const trialProblems: string[] = [];
          trial.grades.forEach(g => {
            if (g.score < 4 && g.reason) {
              // 低分 Grader：展示扣分理由
              trialProblems.push(`- 【${g.grader}】${g.score}/5 分\n  问题：${g.reason}`);
              allProblems.push(`[Trial #${trial.number}][${g.grader}] ${g.reason}`);
            } else if (g.score < 4) {
              // 低分但无理由
              trialProblems.push(`- 【${g.grader}】${g.score}/5 分（无扣分说明）`);
            }
            // 满分的 Grader 不展示，减少噪音
          });

          if (trialProblems.length > 0) {
            summaries.push(`### Trial #${trial.number} (平均 ${avgScore?.toFixed(1) || '?'} 分)\n${trialProblems.join('\n')}`);
          } else if (avgScore !== null && avgScore >= 4) {
            summaries.push(`### Trial #${trial.number} (平均 ${avgScore.toFixed(1)} 分)\n- 表现良好，无明显问题`);
          }
        });

        variables['trial_count'] = String(trialCount);
        variables['avg_score'] = scoreCount > 0 ? (totalScore / scoreCount).toFixed(2) : '暂无';
        variables['success_rate'] = trialCount > 0 
          ? `${Math.round((1 - lowScoreCount / trialCount) * 100)}%（${trialCount - lowScoreCount}/${trialCount} 无低分）`
          : '暂无';
        // 🔥 trial_summaries 现在包含具体扣分理由，而不是分数列表
        variables['trial_summaries'] = summaries.length > 0 ? summaries.join('\n\n') : '暂无 Trial 数据';
        
        // 🔥 common_issues：汇总所有 Trial 的问题，用于发现模式
        if (allProblems.length > 0) {
          variables['common_issues'] = allProblems.slice(0, 10).join('\n\n') || '无明显问题';
        } else {
          variables['common_issues'] = '无低分记录，表现良好';
        }
      }
    }

    return variables;
  }

  /**
   * 🆕 渲染模板（变量替换）
   */
  private renderTemplate(template: string, variables: Record<string, string>): string {
    let result = template;
    for (const [key, value] of Object.entries(variables)) {
      const regex = new RegExp(`\\{\\{${key}\\}\\}`, 'g');
      result = result.replace(regex, value || '');
    }
    return result;
  }

  /**
   * 🆕 保存诊断报告（含诊断器信息）
   */
  private async saveDiagnosisReportWithDiagnoser(diagnosis: DiagnosisResult): Promise<string> {
    const id = uuidv4();
    
    await db.run(
      `INSERT INTO manasim_eval_diagnosis_reports 
       (id, trial_id, grade_id, diagnoser_id, diagnoser_type, problem_summary, root_cause, problematic_turns, 
        problematic_nodes, suggestions, evidence, llm_system_prompt, 
        llm_user_message, llm_output, model_used)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        id,
        diagnosis.trial_id || null,
        diagnosis.grade_id || null,
        diagnosis.diagnoser_id || null,
        diagnosis.diagnoser_type || 'conversation',
        diagnosis.problem_summary,
        diagnosis.root_cause,
        JSON.stringify(diagnosis.problematic_turns),
        JSON.stringify(diagnosis.problematic_nodes),
        JSON.stringify(diagnosis.suggestions),
        diagnosis.evidence,
        diagnosis.llm_input.system_prompt,
        diagnosis.llm_input.user_message,
        diagnosis.llm_output,
        diagnosis.model_used || 'gpt-4o'
      ]
    );
    
    return id;
  }

  /**
   * 获取 Task 详细信息（含场景和 Simulator）
   */
  private async getTaskInfo(taskId: string): Promise<any> {
    const task = await db.get<any>(
      `SELECT t.*, 
              s.task_title as scenario_title,
              s.background as scenario_background,
              s.learner_goal as scenario_goal,
              s.key_points as scenario_key_points,
              s.ai_partner_intro as partner_bio,
              s.tmi_mode,
              sim.name as simulator_name,
              sim.system_prompt as simulator_prompt
       FROM manasim_eval_tasks t
       LEFT JOIN manasim_scenarios s ON t.scenario_id = s.id
       LEFT JOIN manasim_simulators sim ON t.simulator_id = sim.id
       WHERE t.id = ?`,
      [taskId]
    );

    if (!task) return null;

    return {
      ...task,
      scenario: {
        title: task.scenario_title,
        background: task.scenario_background,
        goal: task.scenario_goal,
        key_points: task.scenario_key_points,
        partner_bio: task.partner_bio,
        tmi_mode: task.tmi_mode
      },
      simulator: {
        name: task.simulator_name,
        prompt: task.simulator_prompt
      }
    };
  }

  /**
   * 提取 TMI 状态轨迹（从 LLM 调用记录中提取）
   */
  private extractTMITrajectoryFromLLMCalls(llmCalls: any[]): string {
    const trajectory: string[] = [];
    
    // 从 TMI 状态更新节点的输出中提取
    llmCalls?.forEach(call => {
      const nodeType = call.node_type || '';
      if (nodeType.includes('tmi-behavior')) {
        try {
          // 尝试从 LLM 输出中解析 TMI 数据
          const output = call.llm_output || '';
          const jsonMatch = output.match(/\{[\s\S]*\}/);
          if (jsonMatch) {
            const parsed = JSON.parse(jsonMatch[0]);
            trajectory.push(
              `【轮次 ${call.turn_number}】\n` +
              `  T(信任): ${parsed.trust ?? '?'} - ${parsed.trust_reason || '无变化'}\n` +
              `  M(心态): ${parsed.mindset ?? '?'} - ${parsed.mindset_reason || '无变化'}\n` +
              `  I(兴趣): ${parsed.interest ?? '?'} - ${parsed.interest_reason || '无变化'}`
            );
          }
        } catch (e) {
          // 解析失败，跳过
        }
      }
    });

    return trajectory.length > 0 
      ? trajectory.join('\n\n') 
      : '无 TMI 状态数据';
  }

  /**
   * 提取 TMI 状态轨迹（从消息的 facilitator_output 中提取，传统模式）
   */
  private extractTMITrajectory(messages: any[]): string {
    const trajectory: string[] = [];
    
    messages?.forEach((msg, index) => {
      if (msg.role === 'assistant' && msg.facilitator_output) {
        const fo = typeof msg.facilitator_output === 'string' 
          ? JSON.parse(msg.facilitator_output) 
          : msg.facilitator_output;
        
        const tmi = fo.tmi_behavior_driver;
        if (tmi) {
          const update = tmi.tmi_update || {};
          trajectory.push(
            `【轮次 ${Math.floor(index/2) + 1}】\n` +
            `  T(信任): ${update.T?.value ?? tmi.T ?? '?'} - ${update.T?.reason || '无变化'}\n` +
            `  M(心态): ${update.M?.value ?? tmi.M ?? '?'} - ${update.M?.reason || '无变化'}\n` +
            `  I(兴趣): ${update.I?.value ?? tmi.I ?? '?'} - ${update.I?.reason || '无变化'}`
          );
        }
      }
    });

    return trajectory.length > 0 
      ? trajectory.join('\n\n') 
      : '无 TMI 状态数据';
  }

  /**
   * 提取关键 LLM 节点输出（TMI 更新和下属回复）
   */
  private extractKeyNodeOutputs(llmCalls: any[]): string {
    const keyNodes = ['prompt-numeric-tmi-behavior', 'prompt-numeric-manager'];
    const outputs: string[] = [];

    llmCalls?.forEach(call => {
      const nodeType = call.node_type || '';
      if (keyNodes.some(key => nodeType.includes(key))) {
        outputs.push(
          `【${call.node_type_display || nodeType} - 轮次 ${call.turn_number}】\n` +
          `输入: ${(call.user_message || '').slice(0, 500)}${call.user_message?.length > 500 ? '...' : ''}\n` +
          `输出: ${(call.llm_output || '').slice(0, 800)}${call.llm_output?.length > 800 ? '...' : ''}`
        );
      }
    });

    return outputs.length > 0 
      ? outputs.join('\n\n---\n\n') 
      : '无关键节点数据';
  }

  /**
   * 从数据库获取诊断提示词（System Prompt + User Message Template）
   */
  private async getDiagnosisPromptsFromDB(): Promise<{ systemPrompt: string; userMessageTemplate: string | null }> {
    const prompt = await db.get<{ template: string; user_message_template: string | null }>(
      `SELECT template, user_message_template FROM manasim_prompts 
       WHERE prompt_type = 'diagnosis' AND language = 'zh' AND is_active = 1
       LIMIT 1`
    );
    
    if (prompt?.template) {
      return {
        systemPrompt: prompt.template,
        userMessageTemplate: prompt.user_message_template
      };
    }
    
    // 降级：使用硬编码的默认提示词
    console.warn('[Diagnosis] 未找到诊断提示词，使用默认值');
    return {
      systemPrompt: this.getDefaultDiagnosisPrompt(),
      userMessageTemplate: null
    };
  }

  /**
   * 默认诊断提示词（降级用）
   */
  private getDefaultDiagnosisPrompt(): string {
    return `你是一位资深的 AI 对话系统专家，专门诊断 AI 下属对话系统的问题。

你的任务是分析一个对话任务的执行结果，找出问题的根本原因，并给出改进建议。

## 你需要关注的核心节点：

1. **TMI 状态更新节点**（prompt-numeric-tmi-behavior）
   - 负责根据领导的话更新 T(信任)、M(心态)、I(兴趣) 的数值
   - 可能的问题：状态更新不合理、对领导意图理解错误、更新幅度不当

2. **下属回复生成节点**（prompt-numeric-manager）
   - 负责根据 TMI 状态生成合适的回复
   - 可能的问题：回复与 TMI 状态不符、语气不当、没有遵循角色设定

## 输出格式要求：

请用 JSON 格式输出诊断结果，包含以下字段：
{
  "problem_summary": "一句话概括问题",
  "root_cause": "详细的根本原因分析（100-200字）",
  "problematic_turns": [问题最严重的轮次编号数组],
  "problematic_nodes": ["问题节点类型数组"],
  "suggestions": ["具体的改进建议数组，每条建议都要可操作"],
  "evidence": "支持你诊断结论的关键证据"
}`;
  }

  /**
   * 从数据库模板构造诊断用户消息
   */
  private buildDiagnosisPromptFromTemplate(template: string, data: {
    scenario: any;
    simulator: any;
    gradeInfo: any;
    messages: any[];
    tmiTrajectory: string;
    keyNodeOutputs: string;
    nodeGrades: any[];
  }): string {
    const { scenario, simulator, gradeInfo, messages, tmiTrajectory, keyNodeOutputs, nodeGrades } = data;

    // 格式化对话历史
    const dialogHistory = messages?.map((msg) => {
      const role = (msg.role === 'user' || msg.role === 'simulator') ? '【领导】' : '【AI下属】';
      return `${role}: ${msg.content}`;
    }).join('\n') || '无对话记录';

    // 格式化节点级评分
    const nodeGradeInfo = nodeGrades?.filter((ng: any) => ng.score < 4)
      .map((ng: any) => `- ${ng.grader_name_snapshot}: ${ng.score}分 - ${ng.reason || '无理由'}`)
      .join('\n') || '无节点级低分';

    // 格式化 Grader 信息
    const graderInfoStr = gradeInfo 
      ? `- Grader: ${gradeInfo.grader_name_snapshot || '未知'}\n- 评分: ${gradeInfo.score}/5\n- 扣分理由: ${gradeInfo.reason || '无'}`
      : '无评分信息';

    // 替换模板中的变量
    return template
      .replace(/\{\{scenario_title\}\}/g, scenario?.title || '未知')
      .replace(/\{\{scenario_background\}\}/g, scenario?.background || '未知')
      .replace(/\{\{scenario_goal\}\}/g, scenario?.goal || '未知')
      .replace(/\{\{scenario_key_points\}\}/g, scenario?.key_points || '未知')
      .replace(/\{\{partner_bio\}\}/g, scenario?.partner_bio || '未知')
      .replace(/\{\{tmi_mode\}\}/g, scenario?.tmi_mode === 'numeric' ? '数值式 TMI' : '传统模式')
      .replace(/\{\{simulator_name\}\}/g, simulator?.name || '未知')
      .replace(/\{\{grader_info\}\}/g, graderInfoStr)
      .replace(/\{\{node_grade_info\}\}/g, nodeGradeInfo)
      .replace(/\{\{dialog_history\}\}/g, dialogHistory)
      .replace(/\{\{tmi_trajectory\}\}/g, tmiTrajectory)
      .replace(/\{\{key_node_outputs\}\}/g, keyNodeOutputs);
  }

  /**
   * 构造诊断提示词（硬编码版本，作为降级）
   */
  private buildDiagnosisPrompt(data: {
    scenario: any;
    simulator: any;
    gradeInfo: any;
    messages: any[];
    tmiTrajectory: string;
    keyNodeOutputs: string;
    nodeGrades: any[];
  }): string {
    const { scenario, simulator, gradeInfo, messages, tmiTrajectory, keyNodeOutputs, nodeGrades } = data;

    // 格式化对话历史（Eval 中 Simulator 角色是 'simulator' 或 'user'，AI 下属是 'assistant'）
    const dialogHistory = messages?.map((msg) => {
      const role = (msg.role === 'user' || msg.role === 'simulator') ? '【领导】' : '【AI下属】';
      return `${role}: ${msg.content}`;
    }).join('\n') || '无对话记录';

    // 格式化节点级评分（如果有问题的话）
    const nodeGradeInfo = nodeGrades?.filter((ng: any) => ng.score < 4)
      .map((ng: any) => `- ${ng.grader_name_snapshot}: ${ng.score}分 - ${ng.reason || '无理由'}`)
      .join('\n') || '无节点级低分';

    return `## 场景信息
- 标题：${scenario?.title || '未知'}
- 背景：${scenario?.background || '未知'}
- 学员目标：${scenario?.goal || '未知'}
- 考点：${scenario?.key_points || '未知'}
- AI 下属角色：${scenario?.partner_bio || '未知'}
- 模式：${scenario?.tmi_mode === 'numeric' ? '数值式 TMI' : '传统模式'}

## Simulator（领导模拟器）
- 类型：${simulator?.name || '未知'}

## Grader 评分结果
${gradeInfo ? `
- Grader: ${gradeInfo.grader_name_snapshot || '未知'}
- 评分: ${gradeInfo.score}/5
- 扣分理由: ${gradeInfo.reason || '无'}
` : '无评分信息'}

## 节点级低分情况
${nodeGradeInfo}

## 完整对话历史
${dialogHistory}

## TMI 状态变化轨迹
${tmiTrajectory}

## 关键 LLM 节点输出
${keyNodeOutputs}

---

请基于以上信息，诊断这个对话任务中的问题。重点分析：
1. TMI 状态更新是否合理？
2. AI 下属的回复是否符合角色设定和 TMI 状态？
3. 哪些轮次出现了明显问题？
4. 问题的根本原因是什么？
5. 如何改进相关的提示词？

请用 JSON 格式输出诊断结果。`;
  }

  /**
   * 解析 LLM 诊断响应
   * 🔥 支持多种输出格式：对话诊断器格式 + 场景诊断器格式
   */
  private parseDiagnosisResponse(response: string): DiagnosisResult {
    // 创建基础结果（llm_input 和 llm_output 会在调用处赋值）
    const baseResult: DiagnosisResult = {
      problem_summary: '诊断完成，请查看详细分析',
      root_cause: response,
      problematic_turns: [],
      problematic_nodes: [],
      suggestions: [],
      evidence: '',
      raw_analysis: response,
      llm_input: { system_prompt: '', user_message: '' },
      llm_output: response
    };

    try {
      // 尝试提取 JSON
      const jsonMatch = response.match(/\{[\s\S]*\}/);
      if (jsonMatch) {
        const parsed = JSON.parse(jsonMatch[0]);
        
        // 🔥 检测是否是场景诊断器格式（有 overall_score 或 dimension_scores）
        const isScenarioDiagnoser = parsed.overall_score !== undefined || parsed.dimension_scores !== undefined;
        
        if (isScenarioDiagnoser) {
          // 🔥 场景诊断器格式适配
          const problemSummary = parsed.summary || `场景评分: ${parsed.overall_score}/5`;
          
          // 组装根因分析：维度评分 + trial insights
          const rootCauseParts: string[] = [];
          if (parsed.dimension_scores) {
            rootCauseParts.push('【维度评分】');
            for (const [key, val] of Object.entries(parsed.dimension_scores)) {
              const score = (val as any)?.score;
              const comment = (val as any)?.comment;
              if (score !== undefined) {
                rootCauseParts.push(`- ${key}: ${score}/5 - ${comment || ''}`);
              }
            }
          }
          if (parsed.trial_insights) {
            rootCauseParts.push('\n【从 Trial 结果看出的问题】');
            rootCauseParts.push(`模式: ${parsed.trial_insights.pattern || '无'}`);
            rootCauseParts.push(`说明: ${parsed.trial_insights.implication || '无'}`);
          }
          
          // 组装建议：field_improvements + top_3_actions
          const suggestions: string[] = [];
          if (Array.isArray(parsed.field_improvements)) {
            parsed.field_improvements.forEach((imp: any) => {
              const priority = imp.priority === 'high' ? '🔴' : imp.priority === 'medium' ? '🟡' : '🟢';
              suggestions.push(`${priority} [${imp.field || '未知字段'}] ${imp.improvement || imp.problem || ''}`);
              if (imp.example) {
                suggestions.push(`   示例: ${imp.example}`);
              }
            });
          }
          if (Array.isArray(parsed.top_3_actions)) {
            suggestions.push('\n【优先行动】');
            parsed.top_3_actions.forEach((action: string, i: number) => {
              suggestions.push(`${i + 1}. ${action}`);
            });
          }
          
          // 组装证据：字段当前值摘要
          const evidenceParts: string[] = [];
          if (Array.isArray(parsed.field_improvements)) {
            parsed.field_improvements.forEach((imp: any) => {
              if (imp.current_value_summary) {
                evidenceParts.push(`[${imp.field}] 当前: ${imp.current_value_summary}`);
              }
            });
          }
          
          return {
            ...baseResult,
            problem_summary: problemSummary,
            root_cause: rootCauseParts.join('\n') || '请查看详细分析',
            problematic_turns: [],  // 场景诊断不涉及具体轮次
            problematic_nodes: Array.isArray(parsed.field_improvements) 
              ? parsed.field_improvements.map((imp: any) => imp.field).filter(Boolean)
              : [],
            suggestions: suggestions.length > 0 ? suggestions : (parsed.top_3_actions || []),
            evidence: evidenceParts.join('\n') || ''
          };
        } else {
          // 🔥 对话诊断器格式（原有逻辑）
          return {
            ...baseResult,
            problem_summary: parsed.problem_summary || '无法识别问题',
            root_cause: parsed.root_cause || '无法确定根本原因',
            problematic_turns: Array.isArray(parsed.problematic_turns) ? parsed.problematic_turns : [],
            problematic_nodes: Array.isArray(parsed.problematic_nodes) ? parsed.problematic_nodes : [],
            suggestions: Array.isArray(parsed.suggestions) ? parsed.suggestions : [],
            evidence: parsed.evidence || ''
          };
        }
      }
    } catch (e) {
      console.error('[Diagnosis] 解析响应失败:', e);
    }

    // 解析失败，返回原始文本
    return baseResult;
  }

  /**
   * 保存诊断报告到数据库
   */
  private async saveDiagnosisReport(diagnosis: DiagnosisResult): Promise<string> {
    const id = uuidv4();
    
    await db.run(
      `INSERT INTO manasim_eval_diagnosis_reports 
       (id, trial_id, grade_id, problem_summary, root_cause, problematic_turns, 
        problematic_nodes, suggestions, evidence, llm_system_prompt, 
        llm_user_message, llm_output, model_used)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        id,
        diagnosis.trial_id,
        diagnosis.grade_id || null,
        diagnosis.problem_summary,
        diagnosis.root_cause,
        JSON.stringify(diagnosis.problematic_turns),
        JSON.stringify(diagnosis.problematic_nodes),
        JSON.stringify(diagnosis.suggestions),
        diagnosis.evidence,
        diagnosis.llm_input.system_prompt,
        diagnosis.llm_input.user_message,
        diagnosis.llm_output,
        diagnosis.model_used || 'gpt-4o'
      ]
    );
    
    return id;
  }

  /**
   * 获取 Trial 的所有诊断报告
   */
  async getDiagnosisReportsByTrialId(trialId: string): Promise<DiagnosisResult[]> {
    const rows = await db.all<{
      id: string;
      trial_id: string;
      grade_id: string | null;
      diagnoser_id: string | null;
      diagnoser_type: string | null;
      problem_summary: string;
      root_cause: string;
      problematic_turns: string;
      problematic_nodes: string;
      suggestions: string;
      evidence: string;
      llm_system_prompt: string;
      llm_user_message: string;
      llm_output: string;
      model_used: string;
      created_at: string;
    }>(
      `SELECT * FROM manasim_eval_diagnosis_reports 
       WHERE trial_id = ? 
       ORDER BY created_at DESC`,
      [trialId]
    );

    return rows.map(row => {
      const result: DiagnosisResult = {
        id: row.id,
        trial_id: row.trial_id,
        problem_summary: row.problem_summary,
        root_cause: row.root_cause,
        problematic_turns: JSON.parse(row.problematic_turns || '[]'),
        problematic_nodes: JSON.parse(row.problematic_nodes || '[]'),
        suggestions: JSON.parse(row.suggestions || '[]'),
        evidence: row.evidence,
        llm_input: {
          system_prompt: row.llm_system_prompt,
          user_message: row.llm_user_message
        },
        llm_output: row.llm_output,
        model_used: row.model_used,
        created_at: row.created_at
      };
      if (row.grade_id) result.grade_id = row.grade_id;
      if (row.diagnoser_id) result.diagnoser_id = row.diagnoser_id;
      if (row.diagnoser_type) result.diagnoser_type = row.diagnoser_type;
      return result;
    });
  }

  /**
   * 获取单个诊断报告
   */
  async getDiagnosisReportById(id: string): Promise<DiagnosisResult | null> {
    const row = await db.get<{
      id: string;
      trial_id: string;
      grade_id: string | null;
      diagnoser_id: string | null;
      diagnoser_type: string | null;
      problem_summary: string;
      root_cause: string;
      problematic_turns: string;
      problematic_nodes: string;
      suggestions: string;
      evidence: string;
      llm_system_prompt: string;
      llm_user_message: string;
      llm_output: string;
      model_used: string;
      created_at: string;
    }>(
      `SELECT * FROM manasim_eval_diagnosis_reports WHERE id = ?`,
      [id]
    );

    if (!row) return null;

    const result: DiagnosisResult = {
      id: row.id,
      trial_id: row.trial_id,
      problem_summary: row.problem_summary,
      root_cause: row.root_cause,
      problematic_turns: JSON.parse(row.problematic_turns || '[]'),
      problematic_nodes: JSON.parse(row.problematic_nodes || '[]'),
      suggestions: JSON.parse(row.suggestions || '[]'),
      evidence: row.evidence,
      llm_input: {
        system_prompt: row.llm_system_prompt,
        user_message: row.llm_user_message
      },
      llm_output: row.llm_output,
      model_used: row.model_used,
      created_at: row.created_at
    };
    if (row.grade_id) result.grade_id = row.grade_id;
    if (row.diagnoser_id) result.diagnoser_id = row.diagnoser_id;
    if (row.diagnoser_type) result.diagnoser_type = row.diagnoser_type;
    return result;
  }
}

export const manasimEvalDiagnosisService = new ManasimEvalDiagnosisService();

