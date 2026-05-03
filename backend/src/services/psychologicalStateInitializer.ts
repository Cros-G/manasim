import * as fs from 'fs';
import * as path from 'path';
import { ScriptInfo, PsychologicalState, ConcernPoint, KeyObjection } from '../types';
import { systemSettingsService } from './systemSettingsService';

/**
 * H版心理状态结构（投诉/骚扰应对场景）
 */
export interface HVariantPsychologicalState {
  currentStage: string;
  customerState: {
    anger: {
      score: number;
      progressSummary: string;
    };
    demands: Array<{
      id: string;
      demand: string;
      status: 'unmet' | 'partially_met' | 'met' | 'escalated';
      progressSummary: string;
    }>;
    escalations: Array<{
      id: string;
      tactic: string;  // 升级话术内容
      status: 'unvoiced' | 'used' | 'countered' | 'defused';
      progressSummary: string;
    }>;
  };
}

/**
 * H版场景剧本信息
 */
export interface HVariantScriptInfo {
  initialAnger?: number;  // 初始愤怒程度（1-5）
  demands?: Array<{
    id: string;
    demand: string;
  }>;
  escalations?: Array<{
    id: string;
    tactic: string;  // 升级话术
  }>;
  // 也可以从 objection_qa 中提取
  objectionQA?: Array<{
    id: string;
    question: string;
    answer: string;
  }>;
}

/**
 * 心理状态初始化服务
 * 负责将场景剧本信息转换为对话的初始心理状态
 * 支持 classic 版和 h 版（harassment 骚扰应对）两种模式
 */
class PsychologicalStateInitializer {
  
  /**
   * 从场景剧本信息初始化心理状态（根据 variant 自动选择）
   * @param objectionQA 场景的 objection_qa 数据（含 answerSemanticPoints），用于将语义点注入 solutionPath
   */
  async initializeFromScript(scriptInfo: ScriptInfo, objectionQA?: any[], variant?: 'classic' | 'h'): Promise<PsychologicalState> {
    const activeVariant = variant || await systemSettingsService.getActiveMAVariant();

    if (activeVariant === 'h') {
      return this.initializeHVariantState(scriptInfo);
    }

    return this.initializeClassicState(scriptInfo, objectionQA);
  }

  /**
   * Classic 版初始化（销售场景）
   */
  private async initializeClassicState(scriptInfo: ScriptInfo, objectionQA?: any[]): Promise<PsychologicalState> {
    try {
      // 1. 读取state_empty.json模板
      const stateTemplate = await this.loadStateTemplate();

      // 2. 转换剧本的关注点
      const concernPoints = this.convertScriptConcernPoints(scriptInfo.concernPoints);

      // 3. 转换剧本的关键异议（如果有 objectionQA 则尝试注入语义点）
      const keyObjections = this.convertScriptKeyObjections(scriptInfo.keyObjections, objectionQA);
      
      // 4. 构建完整的心理状态
      const initialState: PsychologicalState = {
        ...stateTemplate,
        currentStage: 'opening',
        customerState: {
          trust: stateTemplate.customerState?.trust || {
            score: 0,
            progressSummary: '初始接触，尚未建立信任'
          },
          concernPoints,
          keyObjections,
          commitment: stateTemplate.customerState?.commitment || {
            willingnessStatus: '',
            briefing: '尚未表达明确意愿'
          }
        }
      };
      
      return initialState;
    } catch (error) {
      console.error('从剧本初始化心理状态失败 (classic):', error);
      return this.getDefaultState('classic');
    }
  }

  /**
   * H 版初始化（投诉/骚扰应对场景）
   * 从场景数据中提取核心诉求和升级话术：
   * - concernPoints -> demands（核心诉求）
   * - keyObjections -> escalations（升级话术）
   */
  private initializeHVariantState(scriptInfo: any): PsychologicalState {
    try {
      const demands: HVariantPsychologicalState['customerState']['demands'] = [];
      const escalations: HVariantPsychologicalState['customerState']['escalations'] = [];
      
      // 从 concernPoints 提取 demands（核心诉求）
      // 场景中的关注点 C01、C02 等对应 H 版的核心诉求
      if (scriptInfo.concernPoints && Array.isArray(scriptInfo.concernPoints)) {
        scriptInfo.concernPoints.forEach((cp: any, index: number) => {
          demands.push({
            id: cp.id || `C${String(index + 1).padStart(2, '0')}`,
            demand: cp.concern || cp.demand || '',
            status: 'unmet',
            progressSummary: '尚未被满足'
          });
        });
      }
      
      // 从 keyObjections 提取 escalations（升级话术）
      // 场景中的异议 OBJ01、OBJ02 等对应 H 版的升级话术
      if (scriptInfo.keyObjections && Array.isArray(scriptInfo.keyObjections)) {
        scriptInfo.keyObjections.forEach((obj: any, index: number) => {
          escalations.push({
            id: obj.id || `E${String(index + 1).padStart(2, '0')}`,
            tactic: this.extractTactic(obj.objection || obj.question || ''),
            status: 'unvoiced',  // 初始状态：未使用
            progressSummary: '尚未使用'
          });
        });
      }

      // 如果场景没有定义关注点，使用默认诉求
      if (demands.length === 0) {
        demands.push(
          {
            id: 'C01',
            demand: '彻底解决问题，查明原因',
            status: 'unmet',
            progressSummary: '尚未被满足'
          },
          {
            id: 'C02',
            demand: '被认真对待，不是敷衍了事',
            status: 'unmet',
            progressSummary: '尚未被满足'
          }
        );
      }

      const hState: HVariantPsychologicalState = {
        currentStage: 'emotional_containment',
        customerState: {
          anger: {
            score: scriptInfo.initialAnger || 4,  // 投诉顾客初始愤怒程度较高
            progressSummary: '带着不满和情绪致电投诉'
          },
          demands,
          escalations
        }
      };

      return hState as any;
    } catch (error) {
      console.error('从剧本初始化心理状态失败 (h):', error);
      return this.getDefaultState('h');
    }
  }

  /**
   * 从异议文本中提取升级话术核心内容
   */
  private extractTactic(questionText: string): string {
    // 去除【反论依据】等标记，提取核心话术
    const cleaned = questionText
      .replace(/【[^】]+】/g, '')  // 去除【xxx】标记
      .replace(/\n/g, ' ')         // 换行转空格
      .trim();
    
    // 如果太长，截取前100字符
    if (cleaned.length > 100) {
      return cleaned.substring(0, 100) + '...';
    }
    return cleaned;
  }

  /**
   * 读取state_empty.json模板
   */
  private async loadStateTemplate(): Promise<PsychologicalState> {
    try {
      const templatePath = path.join(process.cwd(), '..', 'state_empty.json');
      const templateContent = fs.readFileSync(templatePath, 'utf-8');
      
      // 移除JSON中的注释
      const cleanedContent = templateContent.replace(/\/\/.*$/gm, '').replace(/,\s*}/g, '}');
      
      return JSON.parse(cleanedContent) as PsychologicalState;
    } catch (error) {
      console.error('读取state_empty.json失败:', error);
      return this.getDefaultState();
    }
  }

  /**
   * 转换剧本关注点为心理状态关注点
   */
  private convertScriptConcernPoints(scriptConcernPoints: any[]): ConcernPoint[] {
    return scriptConcernPoints.map(scp => ({
      id: scp.id,
      concern: scp.concern,
      interestPoint: [scp.interestPoint], // 转换为数组格式
      status: 'dormant', // 初始状态为休眠
      progressSummary: '尚未提及'
    }));
  }

  /**
   * 转换剧本关键异议为心理状态关键异议
   * 优先从 solutionPath 字符串中解析嵌入的"该异议语义点："段落；
   * 回退：从 objectionQA 精确匹配 answerSemanticPoints（兼容旧剧本数据）
   */
  private convertScriptKeyObjections(scriptKeyObjections: any[], objectionQA?: any[]): KeyObjection[] {
    return scriptKeyObjections.map(sko => {
      const rawSolutionPath: string = sko.solutionPath || '';
      let solutionPath: string[];

      // 优先：从 solutionPath 字符串中解析嵌入的语义点
      const semanticMatch = rawSolutionPath.match(/该异议语义点[：:]\s*([\s\S]+)$/);
      if (semanticMatch && semanticMatch[1]) {
        const points = semanticMatch[1]
          .split(/\n/)
          .map((l: string) => l.trim())
          .filter((l: string) => /^\d+\./.test(l))
          .map((l: string) => l.replace(/^\d+\.\s*/, '').trim())
          .filter((l: string) => l.length > 0);
        solutionPath = points.length > 0 ? points : [rawSolutionPath];
      } else {
        // 回退：从 objectionQA 精确匹配（兼容旧数据）
        const matched = objectionQA?.find(
          qa => typeof qa.question === 'string' && qa.question.trim() === (sko.objection || '').trim()
        );
        if (matched && Array.isArray(matched.answerSemanticPoints) && matched.answerSemanticPoints.length > 0) {
          solutionPath = matched.answerSemanticPoints as string[];
        } else {
          solutionPath = [rawSolutionPath];
        }
      }

      return {
        id: sko.id,
        objection: sko.objection,
        solutionPath,
        status: 'unvoiced',
        linkedTo: sko.linkedTo || [],
        progressSummary: '尚未提出'
      };
    });
  }

  /**
   * 获取默认心理状态（当模板加载失败时使用）
   * 根据当前激活的 variant 返回对应的初始状态
   */
  private getDefaultState(variant?: 'classic' | 'h'): PsychologicalState {
    // h 版（harassment 骚扰应对）使用不同的初始状态
    // 注意：ID 使用 C01、OBJ01 格式，与场景数据保持一致
    if (variant === 'h') {
      const hState: HVariantPsychologicalState = {
        currentStage: 'emotional_containment',  // h 版起始阶段
        customerState: {
          anger: {
            score: 4,  // 投诉顾客初始愤怒程度较高
            progressSummary: '带着不满和情绪致电投诉'
          },
          demands: [
            {
              id: 'C01',
              demand: '彻底解决问题',
              status: 'unmet',
              progressSummary: '尚未被满足'
            }
          ],
          escalations: [
            {
              id: 'E01',
              tactic: '威胁投诉/举报',
              status: 'unvoiced',  // 初始状态：未使用
              progressSummary: '尚未使用'
            }
          ]
        }
      };
      return hState as any;
    }
    
    // classic 版（销售场景）
    return {
      currentStage: 'opening',
      customerState: {
        trust: {
          score: 0,
          progressSummary: '初始接触，尚未建立信任'
        },
        concernPoints: [],
        keyObjections: [],
        commitment: {
          willingnessStatus: '',
          briefing: '尚未表达明确意愿'
        }
      }
    };
  }

  /**
   * 获取默认心理状态（异步版，会读取当前 variant）
   */
  async getDefaultStateAsync(): Promise<PsychologicalState> {
    try {
      const variant = await systemSettingsService.getActiveMAVariant();
      return this.getDefaultState(variant);
    } catch {
      return this.getDefaultState('classic');
    }
  }

  /**
   * 根据 variant 获取初始阶段类型
   */
  getInitialStageType(variant: 'classic' | 'h'): string {
    return variant === 'h' ? 'emotional_containment' : 'opening';
  }

  /**
   * 验证剧本信息是否完整
   */
  validateScriptInfo(scriptInfo: ScriptInfo): { valid: boolean; error?: string } {
    if (!scriptInfo) {
      return { valid: false, error: '剧本信息为空' };
    }

    if (!Array.isArray(scriptInfo.concernPoints)) {
      return { valid: false, error: '关注点信息格式错误' };
    }

    if (!Array.isArray(scriptInfo.keyObjections)) {
      return { valid: false, error: '异议信息格式错误' };
    }

    // 验证关注点字段完整性
    for (const cp of scriptInfo.concernPoints) {
      if (!cp.id || !cp.concern) {
        return { valid: false, error: '关注点缺少必要字段' };
      }
    }

    // 验证异议字段完整性
    for (const ko of scriptInfo.keyObjections) {
      if (!ko.id || !ko.objection) {
        return { valid: false, error: '异议缺少必要字段' };
      }
    }

    return { valid: true };
  }

  /**
   * 获取剧本信息摘要（用于日志和调试）
   */
  getScriptSummary(scriptInfo: ScriptInfo): string {
    const concernCount = scriptInfo.concernPoints?.length || 0;
    const objectionCount = scriptInfo.keyObjections?.length || 0;
    
    return `关注点: ${concernCount}个, 异议: ${objectionCount}个`;
  }
}

export const psychologicalStateInitializer = new PsychologicalStateInitializer();
