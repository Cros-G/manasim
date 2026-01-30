-- 为对话级/评估级 Grader 添加 LLM 调用记录字段
-- 让用户能够查看 Grader 调用 LLM 的原始输入输出

ALTER TABLE manasim_eval_trial_grades ADD COLUMN grader_llm_system_prompt TEXT;
ALTER TABLE manasim_eval_trial_grades ADD COLUMN grader_llm_user_message TEXT;
ALTER TABLE manasim_eval_trial_grades ADD COLUMN grader_llm_output TEXT;

