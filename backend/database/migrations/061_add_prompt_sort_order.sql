-- 为 manasim_prompts 表添加 sort_order 列（如果不存在）
-- 注意：此迁移是为了兼容已运行 060 但没有 sort_order 的旧数据库
-- 新数据库在 060 中已经包含 sort_order 列，此迁移会因为列已存在而跳过

-- SQLite 不支持 IF NOT EXISTS 语法添加列，使用 PRAGMA 检查
-- 直接尝试添加，如果已存在会报错但不影响程序

ALTER TABLE manasim_prompts ADD COLUMN sort_order INTEGER DEFAULT 0;











