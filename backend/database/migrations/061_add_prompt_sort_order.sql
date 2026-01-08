-- 为 manasim_prompts 表添加 sort_order 列
ALTER TABLE manasim_prompts ADD COLUMN sort_order INTEGER DEFAULT 0;

-- 根据创建时间初始化排序值
UPDATE manasim_prompts SET sort_order = (
  SELECT COUNT(*) FROM manasim_prompts p2 WHERE p2.created_at <= manasim_prompts.created_at
);

