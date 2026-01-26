-- 为 Task 添加结束模式字段
-- 支持两种结束模式：turns（轮次限制）和 natural（自然结束）

ALTER TABLE manasim_eval_tasks 
ADD COLUMN ending_mode TEXT DEFAULT 'turns' 
CHECK (ending_mode IN ('turns', 'natural'));

-- 说明：
-- turns: 达到 max_turns 后结束（现有行为）
-- natural: 意图分类器检测到结束信号时结束，max_turns 作为安全上限

