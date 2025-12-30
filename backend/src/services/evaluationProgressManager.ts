/**
 * 评估进度管理器
 * 用于跟踪评估任务的实时进度
 */

export interface EvaluationProgress {
  conversationId: string;
  step: string;           // 当前步骤标识
  message: string;        // 当前步骤描述
  percentage: number;     // 进度百分比 (0-100)
  status: 'running' | 'completed' | 'failed';
  error?: string;         // 错误信息（如果失败）
  startTime: number;      // 开始时间戳
  lastUpdateTime: number; // 最后更新时间戳
}

class EvaluationProgressManager {
  // 内存存储：conversationId -> EvaluationProgress
  private progressMap: Map<string, EvaluationProgress> = new Map();
  
  // 进度过期时间（5分钟）
  private readonly EXPIRY_TIME = 5 * 60 * 1000;

  /**
   * 初始化评估进度
   */
  initProgress(conversationId: string): void {
    const now = Date.now();
    this.progressMap.set(conversationId, {
      conversationId,
      step: 'init',
      message: '初始化评估...',
      percentage: 0,
      status: 'running',
      startTime: now,
      lastUpdateTime: now
    });
    console.log(`📊 [进度管理] 初始化评估进度: ${conversationId}`);
  }

  /**
   * 更新评估进度
   */
  updateProgress(
    conversationId: string,
    step: string,
    message: string,
    percentage: number
  ): void {
    const progress = this.progressMap.get(conversationId);
    if (!progress) {
      console.warn(`⚠️  [进度管理] 未找到评估进度: ${conversationId}`);
      return;
    }

    progress.step = step;
    progress.message = message;
    progress.percentage = Math.min(100, Math.max(0, percentage)); // 限制在0-100
    progress.lastUpdateTime = Date.now();
    
    console.log(`📊 [进度管理] ${conversationId}: ${percentage}% - ${message}`);
  }

  /**
   * 标记评估完成
   */
  completeProgress(conversationId: string): void {
    const progress = this.progressMap.get(conversationId);
    if (!progress) {
      console.warn(`⚠️  [进度管理] 未找到评估进度: ${conversationId}`);
      return;
    }

    progress.step = 'completed';
    progress.message = '评估完成';
    progress.percentage = 100;
    progress.status = 'completed';
    progress.lastUpdateTime = Date.now();
    
    console.log(`✅ [进度管理] 评估完成: ${conversationId}`);
    
    // 10秒后自动清理
    setTimeout(() => {
      this.clearProgress(conversationId);
    }, 10000);
  }

  /**
   * 标记评估失败
   */
  failProgress(conversationId: string, error: string): void {
    const progress = this.progressMap.get(conversationId);
    if (!progress) {
      console.warn(`⚠️  [进度管理] 未找到评估进度: ${conversationId}`);
      return;
    }

    progress.step = 'failed';
    progress.message = '评估失败';
    progress.status = 'failed';
    progress.error = error;
    progress.lastUpdateTime = Date.now();
    
    console.log(`❌ [进度管理] 评估失败: ${conversationId} - ${error}`);
    
    // 30秒后自动清理
    setTimeout(() => {
      this.clearProgress(conversationId);
    }, 30000);
  }

  /**
   * 获取评估进度
   */
  getProgress(conversationId: string): EvaluationProgress | null {
    const progress = this.progressMap.get(conversationId);
    if (!progress) {
      return null;
    }

    // 检查是否过期
    const now = Date.now();
    if (now - progress.lastUpdateTime > this.EXPIRY_TIME) {
      console.log(`⏰ [进度管理] 进度已过期，清理: ${conversationId}`);
      this.clearProgress(conversationId);
      return null;
    }

    return progress;
  }

  /**
   * 清理评估进度
   */
  clearProgress(conversationId: string): void {
    this.progressMap.delete(conversationId);
    console.log(`🗑️  [进度管理] 清理评估进度: ${conversationId}`);
  }

  /**
   * 获取所有进度（调试用）
   */
  getAllProgress(): EvaluationProgress[] {
    return Array.from(this.progressMap.values());
  }
}

// 导出单例
export const evaluationProgressManager = new EvaluationProgressManager();


