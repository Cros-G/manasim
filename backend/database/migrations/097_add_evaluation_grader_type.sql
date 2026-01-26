-- ============================================================================
-- 新增评估级 Grader 类型（evaluation）
-- 
-- 用于评估 ManaSim 的「评估-能力分析」和「评估-可能结果」的输出质量
-- ============================================================================

-- 1. Trial 表增加评估结果字段
-- 存储 ManaSim 评估的原始输出（能力分析 JSON + 可能结果文本）
ALTER TABLE manasim_eval_trials ADD COLUMN evaluation_analysis_result TEXT DEFAULT NULL;
ALTER TABLE manasim_eval_trials ADD COLUMN evaluation_outcome_result TEXT DEFAULT NULL;
ALTER TABLE manasim_eval_trials ADD COLUMN evaluation_status TEXT DEFAULT NULL 
    CHECK (evaluation_status IS NULL OR evaluation_status IN ('pending', 'running', 'completed', 'failed', 'skipped'));
ALTER TABLE manasim_eval_trials ADD COLUMN evaluation_error TEXT DEFAULT NULL;

-- 2. Eval 定义表增加评估级 Grader 配置
-- 存储 Eval 全局的评估级 Grader 配置（JSON 数组）
ALTER TABLE manasim_eval_definitions ADD COLUMN evaluation_grader_ids TEXT DEFAULT NULL;

-- 3. 创建评估级 Grader 定义表（或使用现有 manasim_eval_graders 表）
-- 通过 grader_type = 'evaluation' 区分

-- 验证
SELECT '097: Evaluation grader type fields added' AS status;


