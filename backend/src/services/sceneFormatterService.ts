import { Scene, ScenePhase, SceneGoal, SceneFreeform } from '../types';

/**
 * 场景YAML格式化服务
 * 将场景对象转换为YAML格式的文本，用于提示词变量
 */
class SceneFormatterService {
  /**
   * 将场景对象格式化为YAML文本
   */
  formatSceneToYAML(scene: Scene): string {
    const yaml: string[] = [];
    
    // 基础信息
    yaml.push(`场景名称: ${scene.name}`);
    yaml.push(`场景描述: ${scene.description}`);
    yaml.push(`场景模式: ${this.getModeDisplayName(scene.mode)}`);
    yaml.push('');
    
    // 根据模式生成不同的内容
    switch (scene.mode) {
      case 'phases':
        yaml.push(...this.formatPhasesMode(scene.phases || []));
        break;
      case 'goals':
        yaml.push(...this.formatGoalsMode(scene.goals || []));
        break;
      case 'freeform':
        yaml.push(...this.formatFreeformMode(scene.freeform));
        break;
    }
    
    return yaml.join('\n');
  }

  /**
   * 格式化分环节模式
   */
  private formatPhasesMode(phases: ScenePhase[]): string[] {
    const yaml: string[] = [];
    yaml.push('环节配置:');
    
    if (phases.length === 0) {
      yaml.push('  - 暂无环节配置');
      return yaml;
    }
    
    phases.forEach((phase, index) => {
      yaml.push(`  - 环节名称: ${phase.name}`);
      yaml.push(`    顺序: ${phase.order_index + 1}`);
      
      // 关键话术
      if (phase.key_speeches && phase.key_speeches.length > 0) {
        yaml.push('    关键话术:');
        phase.key_speeches.forEach(speech => {
          yaml.push(`      - "${speech.speech}"`);
        });
      }
      
      // 关键行为
      if (phase.key_behaviors && phase.key_behaviors.length > 0) {
        yaml.push('    关键行为:');
        
        const positiveBehaviors = phase.key_behaviors.filter(b => b.type === 'positive');
        const negativeBehaviors = phase.key_behaviors.filter(b => b.type === 'negative');
        
        if (positiveBehaviors.length > 0) {
          yaml.push('      正向行为:');
          positiveBehaviors.forEach(behavior => {
            yaml.push(`        - "${behavior.behavior}"`);
          });
        }
        
        if (negativeBehaviors.length > 0) {
          yaml.push('      负向行为:');
          negativeBehaviors.forEach(behavior => {
            yaml.push(`        - "${behavior.behavior}"`);
          });
        }
      }
      
      // 关键问答
      if (phase.key_qas && phase.key_qas.length > 0) {
        yaml.push('    关键问答:');
        phase.key_qas.forEach(qa => {
          yaml.push(`      - 问题: "${qa.question}"`);
          yaml.push(`        答案: "${qa.answer}"`);
        });
      }
      
      // 如果不是最后一个环节，添加空行
      if (index < phases.length - 1) {
        yaml.push('');
      }
    });
    
    return yaml;
  }

  /**
   * 格式化分目标模式
   */
  private formatGoalsMode(goals: SceneGoal[]): string[] {
    const yaml: string[] = [];
    yaml.push('目标配置:');
    
    if (goals.length === 0) {
      yaml.push('  - 暂无目标配置');
      return yaml;
    }
    
    goals.forEach(goal => {
      yaml.push(`  - 目标名称: ${goal.name}`);
      yaml.push(`    达成条件: ${goal.achievement_condition}`);
      yaml.push(`    优先级: ${goal.order_index + 1}`);
    });
    
    return yaml;
  }

  /**
   * 格式化自由填写模式
   */
  private formatFreeformMode(freeform?: SceneFreeform): string[] {
    const yaml: string[] = [];
    
    if (!freeform || !freeform.content) {
      yaml.push('场景目标: 暂无内容');
      return yaml;
    }
    
    // 处理多行内容
    const content = freeform.content.trim();
    if (content.includes('\n')) {
      yaml.push('场景目标: |');
      content.split('\n').forEach(line => {
        yaml.push(`  ${line}`);
      });
    } else {
      yaml.push(`场景目标: ${content}`);
    }
    
    return yaml;
  }

  /**
   * 获取模式显示名称
   */
  private getModeDisplayName(mode: string): string {
    const modeMap: { [key: string]: string } = {
      'phases': '分环节',
      'goals': '分目标',
      'freeform': '自由填写'
    };
    return modeMap[mode] || mode;
  }

  /**
   * 生成示例YAML（用于变量预览）
   */
  generateSampleYAML(): string {
    const sampleScene: Scene = {
      id: 'sample-scene',
      name: '销售沟通技巧训练',
      description: '提升销售人员与客户的沟通能力和成交技巧',
      mode: 'phases',
      created_at: new Date(),
      updated_at: new Date(),
      phases: [
        {
          id: 'phase-1',
          scene_id: 'sample-scene',
          name: '开场环节',
          order_index: 0,
          key_speeches: [
            { id: 'speech-1', phase_id: 'phase-1', speech: '您好，很高兴为您服务', order_index: 0, created_at: new Date() },
            { id: 'speech-2', phase_id: 'phase-1', speech: '请问有什么可以帮助您的吗', order_index: 1, created_at: new Date() }
          ],
          key_behaviors: [
            { id: 'behavior-1', phase_id: 'phase-1', behavior: '主动问候客户', type: 'positive', order_index: 0, created_at: new Date() },
            { id: 'behavior-2', phase_id: 'phase-1', behavior: '冷漠对待客户', type: 'negative', order_index: 1, created_at: new Date() }
          ],
          key_qas: [
            { id: 'qa-1', phase_id: 'phase-1', question: '您需要什么帮助？', answer: '我想了解产品', order_index: 0, created_at: new Date() }
          ],
          created_at: new Date()
        }
      ]
    };
    
    return this.formatSceneToYAML(sampleScene);
  }
}

export const sceneFormatterService = new SceneFormatterService();






