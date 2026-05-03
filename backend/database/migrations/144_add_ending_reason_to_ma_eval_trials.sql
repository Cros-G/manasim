-- 为 ma_eval_trials 添加 ending_reason 列
-- 记录对话结束原因（turns / natural:commitment / natural:rejection 等）

ALTER TABLE ma_eval_trials ADD COLUMN ending_reason TEXT DEFAULT NULL;
