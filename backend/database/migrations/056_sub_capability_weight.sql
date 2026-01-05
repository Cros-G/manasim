-- 056: 给子能力添加权重字段
-- 权重是 1-100 的正整数，每个能力下的子能力权重之和应为 100

ALTER TABLE manasim_sub_capabilities ADD COLUMN weight INTEGER DEFAULT 1 NOT NULL;

