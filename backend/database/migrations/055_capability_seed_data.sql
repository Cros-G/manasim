-- 能力框架种子数据

-- ============================================================================
-- 能力1：布置任务
-- ============================================================================
INSERT OR REPLACE INTO manasim_capabilities (id, name, description, sort_order, created_at, updated_at)
VALUES ('cap-task-assignment', '布置任务', '有效地向下属分配工作任务，确保任务被理解和接受', 1, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP);

-- 子能力1.1：阐明背景
INSERT OR REPLACE INTO manasim_sub_capabilities (id, capability_id, name, definition, level_1_criteria, level_2_criteria, level_3_criteria, level_4_criteria, level_5_criteria, sort_order, created_at, updated_at)
VALUES (
  'sub-task-background', 'cap-task-assignment', '阐明背景',
  '清晰说明任务的来源、目的和重要性，让下属理解"为什么要做"',
  '未说明任何背景，直接下达命令',
  '简单提及任务来源，但未解释重要性',
  '说明了任务来源和基本目的',
  '清晰解释任务背景、目的和对团队/公司的意义',
  '充分阐明背景，并与下属的个人发展或关注点建立连接',
  1, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
);

-- 子能力1.2：明确标准
INSERT OR REPLACE INTO manasim_sub_capabilities (id, capability_id, name, definition, level_1_criteria, level_2_criteria, level_3_criteria, level_4_criteria, level_5_criteria, sort_order, created_at, updated_at)
VALUES (
  'sub-task-standard', 'cap-task-assignment', '明确标准',
  '清楚说明任务的完成标准、时间要求和质量期望',
  '未提及任何标准或要求',
  '只提到截止时间，未说明质量标准',
  '说明了基本的时间和质量要求',
  '明确了具体的交付物、时间节点和验收标准',
  '标准具体可衡量，并预留了合理的弹性空间',
  2, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
);

-- 子能力1.3：确认理解
INSERT OR REPLACE INTO manasim_sub_capabilities (id, capability_id, name, definition, level_1_criteria, level_2_criteria, level_3_criteria, level_4_criteria, level_5_criteria, sort_order, created_at, updated_at)
VALUES (
  'sub-task-confirm', 'cap-task-assignment', '确认理解',
  '通过提问或复述确保下属真正理解了任务要求',
  '未做任何确认，假设对方已理解',
  '简单问"明白了吗"，未深入确认',
  '请下属复述任务要点',
  '通过开放式提问确认理解，并澄清疑问',
  '引导下属思考可能的挑战，确认理解深度',
  3, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
);

-- 子能力1.4：提供支持
INSERT OR REPLACE INTO manasim_sub_capabilities (id, capability_id, name, definition, level_1_criteria, level_2_criteria, level_3_criteria, level_4_criteria, level_5_criteria, sort_order, created_at, updated_at)
VALUES (
  'sub-task-support', 'cap-task-assignment', '提供支持',
  '主动询问下属需要的资源和帮助，表达支持意愿',
  '未提及任何支持，让下属自己解决',
  '被动回应"有问题找我"',
  '主动询问是否需要帮助',
  '具体询问资源需求，并承诺提供支持',
  '预判潜在困难，主动提供资源和授权',
  4, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
);

-- ============================================================================
-- 能力2：开展辅导
-- ============================================================================
INSERT OR REPLACE INTO manasim_capabilities (id, name, description, sort_order, created_at, updated_at)
VALUES ('cap-coaching', '开展辅导', '通过引导式对话帮助下属自主找到解决方案', 2, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP);

-- 子能力2.1：探询现状
INSERT OR REPLACE INTO manasim_sub_capabilities (id, capability_id, name, definition, level_1_criteria, level_2_criteria, level_3_criteria, level_4_criteria, level_5_criteria, sort_order, created_at, updated_at)
VALUES (
  'sub-coach-explore', 'cap-coaching', '探询现状',
  '通过提问了解下属面临的具体情况和已尝试的方法',
  '未询问现状，直接给出建议',
  '简单问"怎么了"，未深入了解',
  '询问了基本情况和问题表现',
  '深入了解问题背景、已尝试的方法和结果',
  '全面探询现状，帮助下属梳理问题全貌',
  1, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
);

-- 子能力2.2：引导思考
INSERT OR REPLACE INTO manasim_sub_capabilities (id, capability_id, name, definition, level_1_criteria, level_2_criteria, level_3_criteria, level_4_criteria, level_5_criteria, sort_order, created_at, updated_at)
VALUES (
  'sub-coach-guide', 'cap-coaching', '引导思考',
  '通过启发式提问引导下属自主分析问题、发现答案',
  '直接告诉答案，未引导思考',
  '给出建议后问"你觉得呢"',
  '使用开放式问题引导下属思考',
  '层层递进提问，帮助下属深入分析',
  '通过有力提问激发下属新的洞察',
  2, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
);

-- 子能力2.3：移除障碍
INSERT OR REPLACE INTO manasim_sub_capabilities (id, capability_id, name, definition, level_1_criteria, level_2_criteria, level_3_criteria, level_4_criteria, level_5_criteria, sort_order, created_at, updated_at)
VALUES (
  'sub-coach-obstacle', 'cap-coaching', '移除障碍',
  '识别并帮助解决阻碍下属行动的内外部障碍',
  '忽视障碍，只强调结果',
  '承认障碍存在，但未提供帮助',
  '询问障碍是什么，并给出建议',
  '与下属一起分析障碍，提供具体支持',
  '主动承担职责范围内的障碍清除，赋能下属',
  3, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
);

-- 子能力2.4：共创行动
INSERT OR REPLACE INTO manasim_sub_capabilities (id, capability_id, name, definition, level_1_criteria, level_2_criteria, level_3_criteria, level_4_criteria, level_5_criteria, sort_order, created_at, updated_at)
VALUES (
  'sub-coach-action', 'cap-coaching', '共创行动',
  '与下属共同制定具体可行的下一步行动计划',
  '未讨论行动计划，对话无结论',
  '单方面指定下一步行动',
  '询问下属打算怎么做',
  '与下属共同讨论并确定行动计划',
  '共创具体行动计划，并约定跟进方式',
  4, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
);

-- ============================================================================
-- 能力3：认可激励
-- ============================================================================
INSERT OR REPLACE INTO manasim_capabilities (id, name, description, sort_order, created_at, updated_at)
VALUES ('cap-recognition', '认可激励', '通过真诚的认可和鼓励激发下属的积极性', 3, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP);

-- 子能力3.1：发现亮点
INSERT OR REPLACE INTO manasim_sub_capabilities (id, capability_id, name, definition, level_1_criteria, level_2_criteria, level_3_criteria, level_4_criteria, level_5_criteria, sort_order, created_at, updated_at)
VALUES (
  'sub-recog-discover', 'cap-recognition', '发现亮点',
  '主动观察和发现下属工作中值得认可的表现',
  '只关注问题，未注意到亮点',
  '只在明显成功时才注意到',
  '能发现下属的主要成就',
  '关注到下属的努力过程和细节亮点',
  '敏锐发现下属的进步和潜力',
  1, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
);

-- 子能力3.2：描述行为
INSERT OR REPLACE INTO manasim_sub_capabilities (id, capability_id, name, definition, level_1_criteria, level_2_criteria, level_3_criteria, level_4_criteria, level_5_criteria, sort_order, created_at, updated_at)
VALUES (
  'sub-recog-describe', 'cap-recognition', '描述行为',
  '具体描述值得认可的行为和表现，而非泛泛而谈',
  '只说"做得好"，无具体内容',
  '笼统描述"这个项目不错"',
  '指出了具体的行为或成果',
  '详细描述行为细节和付出的努力',
  '精准描述行为，并指出其独特价值',
  2, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
);

-- 子能力3.3：表达欣赏
INSERT OR REPLACE INTO manasim_sub_capabilities (id, capability_id, name, definition, level_1_criteria, level_2_criteria, level_3_criteria, level_4_criteria, level_5_criteria, sort_order, created_at, updated_at)
VALUES (
  'sub-recog-appreciate', 'cap-recognition', '表达欣赏',
  '真诚表达对下属的欣赏和感谢',
  '语气敷衍，缺乏真诚',
  '表达认可但显得公式化',
  '真诚表达了认可和感谢',
  '用个性化语言表达真诚欣赏',
  '表达深度欣赏，让下属感受到被重视',
  3, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
);

-- 子能力3.4：正向预期
INSERT OR REPLACE INTO manasim_sub_capabilities (id, capability_id, name, definition, level_1_criteria, level_2_criteria, level_3_criteria, level_4_criteria, level_5_criteria, sort_order, created_at, updated_at)
VALUES (
  'sub-recog-expect', 'cap-recognition', '正向预期',
  '表达对下属未来表现的信心和期待',
  '认可后无后续，对话戛然而止',
  '简单说"继续保持"',
  '表达了对未来的一般性期待',
  '具体说明期待下属在哪些方面继续发挥',
  '结合下属发展，表达真诚的正向预期',
  4, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
);

-- ============================================================================
-- 能力4：给予反馈
-- ============================================================================
INSERT OR REPLACE INTO manasim_capabilities (id, name, description, sort_order, created_at, updated_at)
VALUES ('cap-feedback', '给予反馈', '建设性地指出问题，帮助下属改进', 4, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP);

-- 子能力4.1：说明事实
INSERT OR REPLACE INTO manasim_sub_capabilities (id, capability_id, name, definition, level_1_criteria, level_2_criteria, level_3_criteria, level_4_criteria, level_5_criteria, sort_order, created_at, updated_at)
VALUES (
  'sub-fb-fact', 'cap-feedback', '说明事实',
  '客观描述观察到的具体行为和事实，避免主观评判',
  '直接批评人，带有主观评判',
  '描述中夹杂个人情绪和评价',
  '能区分事实和评判，基本客观',
  '客观描述具体行为和影响',
  '用中立语言精准描述事实，无评判色彩',
  1, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
);

-- 子能力4.2：阐述影响
INSERT OR REPLACE INTO manasim_sub_capabilities (id, capability_id, name, definition, level_1_criteria, level_2_criteria, level_3_criteria, level_4_criteria, level_5_criteria, sort_order, created_at, updated_at)
VALUES (
  'sub-fb-impact', 'cap-feedback', '阐述影响',
  '说明行为造成的具体影响和后果',
  '未说明影响，只表达不满',
  '笼统说"这样不好"',
  '说明了基本的负面影响',
  '具体阐述对工作、团队或他人的影响',
  '多角度分析影响，帮助下属深刻理解',
  2, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
);

-- 子能力4.3：应对情绪
INSERT OR REPLACE INTO manasim_sub_capabilities (id, capability_id, name, definition, level_1_criteria, level_2_criteria, level_3_criteria, level_4_criteria, level_5_criteria, sort_order, created_at, updated_at)
VALUES (
  'sub-fb-emotion', 'cap-feedback', '应对情绪',
  '关注并妥善处理反馈过程中下属的情绪反应',
  '忽视情绪，强行推进',
  '注意到情绪但不知如何处理',
  '暂停反馈，询问下属感受',
  '共情回应情绪，给予空间消化',
  '熟练处理情绪，将其转化为改进动力',
  3, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
);

-- 子能力4.4：达成共识
INSERT OR REPLACE INTO manasim_sub_capabilities (id, capability_id, name, definition, level_1_criteria, level_2_criteria, level_3_criteria, level_4_criteria, level_5_criteria, sort_order, created_at, updated_at)
VALUES (
  'sub-fb-consensus', 'cap-feedback', '达成共识',
  '与下属就改进方向和具体行动达成一致',
  '单方面要求改正，未达成共识',
  '要求下属承诺改正',
  '询问下属的想法和计划',
  '共同讨论改进方案并达成一致',
  '达成共识并约定跟进支持方式',
  4, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
);

