-- 添加 metadata 字段到 manasim_messages 表
-- 用于存储额外信息，如 Simulator 的策略内容

ALTER TABLE manasim_messages ADD COLUMN metadata TEXT;

