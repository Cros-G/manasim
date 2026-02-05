-- 添加 current_turn 字段到 Trial 表，用于跟踪当前对话轮数
ALTER TABLE manasim_eval_trials ADD COLUMN current_turn INTEGER DEFAULT 0;

-- 添加 grading_status 字段，用于显示评分阶段状态
ALTER TABLE manasim_eval_trials ADD COLUMN grading_status TEXT DEFAULT NULL;








