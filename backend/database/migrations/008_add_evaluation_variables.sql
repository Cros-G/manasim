-- 添加评估系统使用的所有变量到变量配置表
-- 这样用户可以在后台页面看到和管理这些变量

-- 1. conversation_history - 对话历史
INSERT OR REPLACE INTO variables (id, name, description, category, is_system) VALUES
('var_eval_conversation_history', 'conversation_history', '对话历史记录，包含用户和AI的所有对话内容，用于评估分析', 'evaluation', true);

-- 2. key_messages_with_semantic_points - 关键信息及语义点
INSERT OR REPLACE INTO variables (id, name, description, category, is_system) VALUES
('var_eval_key_messages_semantic', 'key_messages_with_semantic_points', '场景中的关键信息列表，包含每条信息的语义点，用于信息传递评估', 'evaluation', true);

-- 3. objections_with_semantic_points - 异议及语义点
INSERT OR REPLACE INTO variables (id, name, description, category, is_system) VALUES
('var_eval_objections_semantic', 'objections_with_semantic_points', '场景中的异议列表，包含每个异议的问题、建议回答及语义点，用于异议处理评估', 'evaluation', true);

-- 4. scoring_points - 评分要点
INSERT OR REPLACE INTO variables (id, name, description, category, is_system) VALUES
('var_eval_scoring_points', 'scoring_points', '当前评估环节的评分要点列表，包含要点名称和权重', 'evaluation', true);

-- 5. message_id - 信息ID
INSERT OR REPLACE INTO variables (id, name, description, category, is_system) VALUES
('var_eval_message_id', 'message_id', '当前评估的关键信息ID（如msg_xxx）', 'evaluation', true);

-- 6. message_content - 信息内容
INSERT OR REPLACE INTO variables (id, name, description, category, is_system) VALUES
('var_eval_message_content', 'message_content', '当前评估的关键信息内容', 'evaluation', true);

-- 7. objection_question - 异议问题
INSERT OR REPLACE INTO variables (id, name, description, category, is_system) VALUES
('var_eval_objection_question', 'objection_question', '当前评估的异议问题内容', 'evaluation', true);

-- 8. objection_answer - 异议答案
INSERT OR REPLACE INTO variables (id, name, description, category, is_system) VALUES
('var_eval_objection_answer', 'objection_answer', '当前评估的异议建议回答内容', 'evaluation', true);

-- 9. section_name - 环节名称
INSERT OR REPLACE INTO variables (id, name, description, category, is_system) VALUES
('var_eval_section_name', 'section_name', '当前评估的环节名称（如开场、探询、收尾等）', 'evaluation', true);

-- 10. delivery_details - 信息传递详情
INSERT OR REPLACE INTO variables (id, name, description, category, is_system) VALUES
('var_eval_delivery_details', 'delivery_details', '信息传递评估的详细结果，用于生成小节简报', 'evaluation', true);

-- 11. objection_details - 异议处理详情
INSERT OR REPLACE INTO variables (id, name, description, category, is_system) VALUES
('var_eval_objection_details', 'objection_details', '异议处理评估的详细结果，用于生成小节简报', 'evaluation', true);

-- 12. general_details - 其他环节详情
INSERT OR REPLACE INTO variables (id, name, description, category, is_system) VALUES
('var_eval_general_details', 'general_details', '其他环节（开场、探询、收尾等）评估的详细结果', 'evaluation', true);

-- 13. info_delivery_details - 信息传递详情（用于总结）
INSERT OR REPLACE INTO variables (id, name, description, category, is_system) VALUES
('var_eval_info_delivery_summary', 'info_delivery_details', '信息传递环节的评估总结，包含得分和关键发现', 'evaluation', true);

-- 14. objection_handling_details - 异议处理详情（用于总结）
INSERT OR REPLACE INTO variables (id, name, description, category, is_system) VALUES
('var_eval_objection_handling_summary', 'objection_handling_details', '异议处理环节的评估总结，包含得分和关键发现', 'evaluation', true);

-- 15. total_score - 总分
INSERT OR REPLACE INTO variables (id, name, description, category, is_system) VALUES
('var_eval_total_score', 'total_score', '评估的总体得分（0-1之间的小数）', 'evaluation', true);

