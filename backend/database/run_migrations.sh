#!/bin/bash
# 数据库迁移脚本
# 使用方法: cd backend/database && bash run_migrations.sh
# 
# 此脚本会按顺序执行所有迁移，已存在的数据会被保留

echo "🔄 开始执行数据库迁移..."
echo ""

# 检查 chatbot.db 是否存在
if [ ! -f "chatbot.db" ]; then
    echo "❌ 错误: 找不到 chatbot.db"
    echo "   请确保在 backend/database 目录下执行此脚本"
    echo "   或者先启动一次后端让它自动创建数据库"
    exit 1
fi

# 创建备份
echo "📦 创建数据库备份..."
cp chatbot.db "chatbot.db.backup_$(date +%Y%m%d_%H%M%S)"
echo "   ✅ 备份完成"
echo ""

# 执行关键迁移：更新 manasim_prompts 表的 CHECK 约束
echo "📦 执行迁移: 更新 manasim_prompts 的 prompt_type 约束..."

# 检查是否需要执行（看 prompt_type 约束是否包含 scenario_to_tmip）
needs_migration=$(sqlite3 chatbot.db ".schema manasim_prompts" 2>/dev/null | grep -c "scenario_to_tmip")
if [ "$needs_migration" -eq 0 ]; then
    sqlite3 chatbot.db <<'EOF'
-- 1. 创建新表（包含完整的 prompt_type）
CREATE TABLE IF NOT EXISTS manasim_prompts_new (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    prompt_type TEXT NOT NULL CHECK (prompt_type IN (
        'info_extractor', 'behavior_driver', 'trust_tracker', 'manager',
        'script_converter', 'tmi_updater', 'behavior_driver_v2', 'manager_v2',
        'tmi_behavior_driver', 'manager_v3', 'scenario_generator', 'scenario_to_tmip'
    )),
    template TEXT NOT NULL,
    variables TEXT NOT NULL,
    is_active INTEGER DEFAULT 1,
    version INTEGER DEFAULT 1,
    created_at TEXT DEFAULT (datetime('now')),
    updated_at TEXT DEFAULT (datetime('now'))
);

-- 2. 迁移现有数据（保留所有数据）
INSERT OR IGNORE INTO manasim_prompts_new SELECT * FROM manasim_prompts;

-- 3. 删除旧表
DROP TABLE IF EXISTS manasim_prompts;

-- 4. 重命名新表
ALTER TABLE manasim_prompts_new RENAME TO manasim_prompts;

-- 5. 重建索引
CREATE INDEX IF NOT EXISTS idx_manasim_prompts_type ON manasim_prompts(prompt_type);
CREATE INDEX IF NOT EXISTS idx_manasim_prompts_active ON manasim_prompts(prompt_type, is_active);
EOF
    echo "   ✅ prompt_type 约束更新完成"
else
    echo "   ⏭️ 已是最新，跳过"
fi

# 执行迁移 050: 重命名 leader_role 为 hidden_info
echo "📦 执行迁移 050: leader_role -> hidden_info..."
has_hidden_info=$(sqlite3 chatbot.db "PRAGMA table_info(manasim_partners);" 2>/dev/null | grep -c "hidden_info")
if [ "$has_hidden_info" -eq 0 ]; then
    sqlite3 chatbot.db < migrations/050_rename_leader_role_to_hidden_info.sql 2>&1
    echo "   ✅ 完成"
else
    echo "   ⏭️ 已执行过，跳过"
fi

# 执行迁移 051: 更新提示词中的变量
echo "📦 执行迁移 051: 更新提示词变量..."
sqlite3 chatbot.db < migrations/051_update_prompts_leader_role_to_hidden_info.sql 2>&1
echo "   ✅ 完成"

# 执行迁移 052: 能力框架表
echo "📦 执行迁移 052: 能力框架表..."
has_capabilities=$(sqlite3 chatbot.db "SELECT COUNT(*) FROM sqlite_master WHERE type='table' AND name='manasim_capabilities';" 2>/dev/null || echo "0")
has_capabilities=${has_capabilities:-0}
if [ "$has_capabilities" -eq 0 ]; then
    sqlite3 chatbot.db < migrations/052_capability_framework.sql 2>&1 || true
    echo "   ✅ 完成"
else
    # 检查 manasim_scenarios 是否有 capability_id 字段
    has_cap_id=$(sqlite3 chatbot.db "PRAGMA table_info(manasim_scenarios);" 2>/dev/null | grep -c "capability_id")
    if [ "$has_cap_id" -eq 0 ]; then
        sqlite3 chatbot.db "ALTER TABLE manasim_scenarios ADD COLUMN capability_id TEXT REFERENCES manasim_capabilities(id) ON DELETE SET NULL;" 2>&1 || true
        echo "   ✅ 添加 capability_id 字段"
    else
        echo "   ⏭️ 已执行过，跳过"
    fi
fi

# 执行迁移 053: 评估报告表
echo "📦 执行迁移 053: 评估报告表..."
has_evaluations=$(sqlite3 chatbot.db "SELECT COUNT(*) FROM sqlite_master WHERE type='table' AND name='manasim_evaluations';" 2>/dev/null || echo "0")
has_evaluations=${has_evaluations:-0}
if [ "$has_evaluations" -eq 0 ]; then
    sqlite3 chatbot.db < migrations/053_evaluation_table.sql 2>&1 || true
    echo "   ✅ 完成"
else
    echo "   ⏭️ 已执行过，跳过"
fi

# 执行迁移 054: 更新提示词 CHECK 约束并添加评估提示词
echo "📦 执行迁移 054: 评估提示词..."
has_eval_prompts=$(sqlite3 chatbot.db "SELECT COUNT(*) FROM manasim_prompts WHERE prompt_type='evaluation_outcome';" 2>/dev/null || echo "0")
has_eval_prompts=${has_eval_prompts:-0}
if [ "$has_eval_prompts" -eq 0 ]; then
    # 先更新 CHECK 约束
    sqlite3 chatbot.db < migrations/054_update_prompts_check.sql 2>&1 || true
    # 再插入提示词
    sqlite3 chatbot.db < migrations/054_evaluation_prompts.sql 2>&1 || true
    echo "   ✅ 完成"
else
    echo "   ⏭️ 已执行过，跳过"
fi

# 执行迁移 055: 能力框架种子数据
# ⚠️ 此迁移会覆盖用户自定义的能力数据，默认跳过
# 如需执行，请手动运行: sqlite3 chatbot.db < migrations/055_capability_seed_data.sql
echo "📦 执行迁移 055: 能力框架种子数据..."
echo "   ⏭️ 跳过（避免覆盖用户自定义能力）"

# 执行迁移 056: 子能力添加权重字段
echo "📦 执行迁移 056: 子能力权重字段..."
has_weight=$(sqlite3 chatbot.db "PRAGMA table_info(manasim_sub_capabilities);" 2>/dev/null | grep -c "weight")
if [ "$has_weight" -eq 0 ]; then
    sqlite3 chatbot.db < migrations/056_sub_capability_weight.sql 2>&1 || true
    echo "   ✅ 完成"
else
    echo "   ⏭️ 已执行过，跳过"
fi

# 执行迁移 057: 重置能力框架（新的4大能力体系）
# ⚠️ 此迁移会清空并重置所有能力数据，默认跳过
# 如需执行，请手动运行: sqlite3 chatbot.db < migrations/057_reset_capability_framework.sql
echo "📦 执行迁移 057: 重置能力框架..."
echo "   ⏭️ 跳过（避免清空用户自定义能力）"

# 执行迁移 058: 场景添加考点字段
echo "📦 执行迁移 058: 场景考点字段..."
has_key_points=$(sqlite3 chatbot.db "PRAGMA table_info(manasim_scenarios);" 2>/dev/null | grep -c "key_points")
if [ "$has_key_points" -eq 0 ]; then
    sqlite3 chatbot.db < migrations/058_scenario_key_points.sql 2>&1 || true
    echo "   ✅ 完成"
else
    echo "   ⏭️ 已执行过，跳过"
fi

# 执行迁移 059: 场景添加数值式 TMI 模式支持
echo "📦 执行迁移 059: 数值式 TMI 模式..."
has_tmi_mode=$(sqlite3 chatbot.db "PRAGMA table_info(manasim_scenarios);" 2>/dev/null | grep -c "tmi_mode")
if [ "$has_tmi_mode" -eq 0 ]; then
    sqlite3 chatbot.db < migrations/059_scenario_tmi_mode.sql 2>&1 || true
    echo "   ✅ 完成"
else
    echo "   ⏭️ 已执行过，跳过"
fi

# 执行迁移 060: 数值式 TMI 提示词
echo "📦 执行迁移 060: 数值式 TMI 提示词..."
has_numeric_tmi_prompt=$(sqlite3 chatbot.db "SELECT COUNT(*) FROM manasim_prompts WHERE prompt_type='tmi_behavior_driver_numeric';" 2>/dev/null || echo "0")
has_numeric_tmi_prompt=${has_numeric_tmi_prompt:-0}
if [ "$has_numeric_tmi_prompt" -eq 0 ]; then
    sqlite3 chatbot.db < migrations/060_numeric_tmi_prompts.sql 2>&1 || true
    echo "   ✅ 完成"
else
    echo "   ⏭️ 已执行过，跳过"
fi

# 执行迁移 061: 提示词添加排序字段
echo "📦 执行迁移 061: 提示词排序字段..."
has_sort_order=$(sqlite3 chatbot.db "PRAGMA table_info(manasim_prompts);" 2>/dev/null | grep -c "sort_order")
if [ "$has_sort_order" -eq 0 ]; then
    sqlite3 chatbot.db < migrations/061_add_prompt_sort_order.sql 2>&1 || true
    echo "   ✅ 完成"
else
    echo "   ⏭️ 已执行过，跳过"
fi

# 执行迁移 062: 更新评估提示词（谈话结果引用能力分析）
# ⚠️ 此迁移会覆盖用户自定义的评估提示词
echo "📦 执行迁移 062: 更新评估提示词..."
# 检查提示词是否已包含 analysis_summaries（新功能需要）
has_new_var=$(sqlite3 chatbot.db "SELECT template FROM manasim_prompts WHERE prompt_type='evaluation_outcome';" 2>/dev/null | grep -c "analysis_summaries" || true)
if [ "$has_new_var" -eq 0 ]; then
    echo "   ⚠️ 提示词需要更新以支持新功能"
    echo "   如需更新，请手动运行: sqlite3 chatbot.db < migrations/062_update_outcome_prompt.sql"
    echo "   ⏭️ 跳过（避免覆盖用户自定义内容）"
else
    echo "   ⏭️ 已包含新变量，跳过"
fi

# 执行迁移 063: 场景添加角色名称字段
echo "📦 执行迁移 063: 场景角色名称字段..."
has_role_name=$(sqlite3 chatbot.db "PRAGMA table_info(manasim_scenarios);" 2>/dev/null | grep -c "learner_role_name")
if [ "$has_role_name" -eq 0 ]; then
    sqlite3 chatbot.db < migrations/063_add_role_name_to_scenes.sql 2>&1 || true
    echo "   ✅ 完成"
else
    echo "   ⏭️ 已执行过，跳过"
fi

# 执行迁移 064: Simulator 模式表和字段
echo "📦 执行迁移 064: Simulator 模式..."
has_simulators=$(sqlite3 chatbot.db "SELECT COUNT(*) FROM sqlite_master WHERE type='table' AND name='manasim_simulators';" 2>/dev/null || echo "0")
has_simulators=${has_simulators:-0}
if [ "$has_simulators" -eq 0 ]; then
    sqlite3 chatbot.db < migrations/064_create_simulators_table.sql 2>&1 || true
    echo "   ✅ 完成"
else
    # 检查 conversations 表是否有 simulator 字段
    has_sim_mode=$(sqlite3 chatbot.db "PRAGMA table_info(manasim_conversations);" 2>/dev/null | grep -c "is_simulator_mode")
    if [ "$has_sim_mode" -eq 0 ]; then
        sqlite3 chatbot.db "ALTER TABLE manasim_conversations ADD COLUMN is_simulator_mode INTEGER DEFAULT 0;" 2>&1 || true
        sqlite3 chatbot.db "ALTER TABLE manasim_conversations ADD COLUMN simulator_id TEXT REFERENCES manasim_simulators(id);" 2>&1 || true
        echo "   ✅ 添加 conversations 字段"
    else
        echo "   ⏭️ 已执行过，跳过"
    fi
fi

# 执行迁移 065: messages 表 role 约束添加 simulator
echo "📦 执行迁移 065: Messages role 约束更新..."

# 先检查表结构是否损坏（错误的迁移会产生 metadata 字段而没有 cognitive_state）
has_metadata=$(sqlite3 chatbot.db "PRAGMA table_info(manasim_messages);" 2>/dev/null | grep -c "metadata")
has_cognitive_state=$(sqlite3 chatbot.db "PRAGMA table_info(manasim_messages);" 2>/dev/null | grep -c "cognitive_state")

if [ "$has_metadata" -gt 0 ] && [ "$has_cognitive_state" -eq 0 ]; then
    echo "   ⚠️ 检测到表结构损坏，正在修复..."
    sqlite3 chatbot.db < fix_065_migration.sql 2>&1 || true
    echo "   ✅ 表结构已修复"
else
    has_simulator_role=$(sqlite3 chatbot.db ".schema manasim_messages" 2>/dev/null | grep -c "'simulator'")
    if [ "$has_simulator_role" -eq 0 ]; then
        sqlite3 chatbot.db < migrations/065_add_simulator_role_to_messages.sql 2>&1 || true
        echo "   ✅ 完成"
    else
        echo "   ⏭️ 已执行过，跳过"
    fi
fi

# 执行迁移 066: Scenario Eval 表（AI 下属行为评估）
echo "📦 执行迁移 066: Scenario Eval 表..."
has_scenario_evals=$(sqlite3 chatbot.db "SELECT COUNT(*) FROM sqlite_master WHERE type='table' AND name='manasim_scenario_evals';" 2>/dev/null || echo "0")
has_scenario_evals=${has_scenario_evals:-0}
if [ "$has_scenario_evals" -eq 0 ]; then
    sqlite3 chatbot.db < migrations/066_create_scenario_evals_table.sql 2>&1 || true
    echo "   ✅ 完成"
else
    echo "   ⏭️ 已执行过，跳过"
fi

# 添加 system_settings 的 manasim_eval_default_model 字段
has_eval_model=$(sqlite3 chatbot.db "PRAGMA table_info(system_settings);" 2>/dev/null | grep -c "manasim_eval_default_model")
if [ "$has_eval_model" -eq 0 ]; then
    sqlite3 chatbot.db "ALTER TABLE system_settings ADD COLUMN manasim_eval_default_model TEXT DEFAULT 'qwen-plus';" 2>&1 || true
    echo "   ✅ 添加 manasim_eval_default_model 字段"
fi

# 执行迁移 067: 数值式 TMI 生成器提示词
echo "📦 执行迁移 067: 数值式 TMI 生成器提示词..."
has_numeric_tmi_prompt=$(sqlite3 chatbot.db ".schema manasim_prompts" 2>/dev/null | grep -c "scenario_to_numeric_tmi")
if [ "$has_numeric_tmi_prompt" -eq 0 ]; then
    sqlite3 chatbot.db < migrations/067_add_numeric_tmi_generator_prompt.sql 2>&1 || true
    echo "   ✅ 完成"
else
    echo "   ⏭️ 已执行过，跳过"
fi

# 执行迁移 068: 消息点评表
echo "📦 执行迁移 068: 消息点评表..."
has_message_comments=$(sqlite3 chatbot.db "SELECT COUNT(*) FROM sqlite_master WHERE type='table' AND name='manasim_message_comments';" 2>/dev/null || echo "0")
has_message_comments=${has_message_comments:-0}
if [ "$has_message_comments" -eq 0 ]; then
    sqlite3 chatbot.db < migrations/068_create_message_comments_table.sql 2>&1 || true
    echo "   ✅ 完成"
else
    echo "   ⏭️ 已执行过，跳过"
fi

# 执行迁移 069: 消息点评提示词
echo "📦 执行迁移 069: 消息点评提示词..."
has_message_comment_prompt=$(sqlite3 chatbot.db "SELECT COUNT(*) FROM manasim_prompts WHERE prompt_type = 'message_comment';" 2>/dev/null || echo "0")
has_message_comment_prompt=${has_message_comment_prompt:-0}
if [ "$has_message_comment_prompt" -eq 0 ]; then
    sqlite3 chatbot.db < migrations/069_add_message_comment_prompt.sql 2>&1 || true
    echo "   ✅ 完成"
else
    echo "   ⏭️ 已执行过，跳过"
fi

# 执行迁移 070: 场景-子能力关联表
echo "📦 执行迁移 070: 场景-子能力关联表..."
has_scenario_sub_caps=$(sqlite3 chatbot.db "SELECT COUNT(*) FROM sqlite_master WHERE type='table' AND name='manasim_scenario_sub_capabilities';" 2>/dev/null || echo "0")
has_scenario_sub_caps=${has_scenario_sub_caps:-0}
if [ "$has_scenario_sub_caps" -eq 0 ]; then
    sqlite3 chatbot.db < migrations/070_create_scenario_sub_capabilities_table.sql 2>&1 || true
    echo "   ✅ 完成"
else
    echo "   ⏭️ 已执行过，跳过"
fi

# 执行迁移 071: 迁移现有场景能力关联
echo "📦 执行迁移 071: 迁移现有场景能力关联..."
# 检查是否已有关联数据
has_migrated_caps=$(sqlite3 chatbot.db "SELECT COUNT(*) FROM manasim_scenario_sub_capabilities;" 2>/dev/null || echo "0")
if [ "$has_migrated_caps" -eq 0 ]; then
    sqlite3 chatbot.db < migrations/071_migrate_scenario_capabilities.sql 2>&1 || true
    echo "   ✅ 完成"
else
    echo "   ⏭️ 已有关联数据，跳过"
fi

# 执行迁移 074: ManaSim 提示词多语言支持
echo "📦 执行迁移 074: ManaSim 提示词多语言支持..."
has_language_column=$(sqlite3 chatbot.db "PRAGMA table_info(manasim_prompts);" 2>/dev/null | grep -c "language")
if [ "$has_language_column" -eq 0 ]; then
    sqlite3 chatbot.db < migrations/074_add_manasim_language_support.sql 2>&1 || true
    echo "   ✅ 完成"
else
    echo "   ⏭️ 已执行过，跳过"
fi

# 执行迁移 075: 插入 ManaSim 英文提示词
echo "📦 执行迁移 075: 插入 ManaSim 英文提示词..."
has_en_prompts=$(sqlite3 chatbot.db "SELECT COUNT(*) FROM manasim_prompts WHERE language = 'en';" 2>/dev/null || echo "0")
if [ "$has_en_prompts" -eq 0 ]; then
    sqlite3 chatbot.db < migrations/075_insert_manasim_english_prompts.sql 2>&1 || true
    echo "   ✅ 完成"
else
    echo "   ⏭️ 已有英文提示词，跳过"
fi

# 验证
echo ""
echo "🔍 验证迁移结果..."

# 检查 hidden_info 字段
result1=$(sqlite3 chatbot.db "PRAGMA table_info(manasim_partners);" 2>/dev/null | grep -c "hidden_info")
if [ "$result1" -gt 0 ]; then
    echo "   ✅ manasim_partners.hidden_info 字段存在"
else
    echo "   ❌ manasim_partners.hidden_info 字段不存在"
fi

# 检查 prompt_type 约束
result2=$(sqlite3 chatbot.db ".schema manasim_prompts" 2>/dev/null | grep -c "scenario_to_numeric_tmi")
if [ "$result2" -gt 0 ]; then
    echo "   ✅ manasim_prompts.prompt_type 约束已更新（含 scenario_to_numeric_tmi）"
else
    echo "   ❌ manasim_prompts.prompt_type 约束未更新"
fi

# 检查 sort_order 字段
result3=$(sqlite3 chatbot.db "PRAGMA table_info(manasim_prompts);" 2>/dev/null | grep -c "sort_order")
if [ "$result3" -gt 0 ]; then
    echo "   ✅ manasim_prompts.sort_order 字段存在"
else
    echo "   ❌ manasim_prompts.sort_order 字段不存在"
fi

# 检查 simulators 表
result4=$(sqlite3 chatbot.db "SELECT COUNT(*) FROM sqlite_master WHERE type='table' AND name='manasim_simulators';" 2>/dev/null)
if [ "$result4" -gt 0 ]; then
    echo "   ✅ manasim_simulators 表存在"
else
    echo "   ❌ manasim_simulators 表不存在"
fi

# 检查 messages role 约束
result5=$(sqlite3 chatbot.db ".schema manasim_messages" 2>/dev/null | grep -c "'simulator'")
if [ "$result5" -gt 0 ]; then
    echo "   ✅ manasim_messages.role 支持 simulator"
else
    echo "   ❌ manasim_messages.role 不支持 simulator"
fi

# 检查 scenario_evals 表
result6=$(sqlite3 chatbot.db "SELECT COUNT(*) FROM sqlite_master WHERE type='table' AND name='manasim_scenario_evals';" 2>/dev/null)
if [ "$result6" -gt 0 ]; then
    echo "   ✅ manasim_scenario_evals 表存在"
else
    echo "   ❌ manasim_scenario_evals 表不存在"
fi

# 检查 eval_results 表
result7=$(sqlite3 chatbot.db "SELECT COUNT(*) FROM sqlite_master WHERE type='table' AND name='manasim_eval_results';" 2>/dev/null)
if [ "$result7" -gt 0 ]; then
    echo "   ✅ manasim_eval_results 表存在"
else
    echo "   ❌ manasim_eval_results 表不存在"
fi

# 检查 message_comments 表
result8=$(sqlite3 chatbot.db "SELECT COUNT(*) FROM sqlite_master WHERE type='table' AND name='manasim_message_comments';" 2>/dev/null)
if [ "$result8" -gt 0 ]; then
    echo "   ✅ manasim_message_comments 表存在"
else
    echo "   ❌ manasim_message_comments 表不存在"
fi

# 检查 scenario_sub_capabilities 表
result9=$(sqlite3 chatbot.db "SELECT COUNT(*) FROM sqlite_master WHERE type='table' AND name='manasim_scenario_sub_capabilities';" 2>/dev/null)
if [ "$result9" -gt 0 ]; then
    echo "   ✅ manasim_scenario_sub_capabilities 表存在"
else
    echo "   ❌ manasim_scenario_sub_capabilities 表不存在"
fi

# 检查 manasim_prompts.language 字段
result10=$(sqlite3 chatbot.db "PRAGMA table_info(manasim_prompts);" 2>/dev/null | grep -c "language")
if [ "$result10" -gt 0 ]; then
    echo "   ✅ manasim_prompts.language 字段存在"
else
    echo "   ❌ manasim_prompts.language 字段不存在"
fi

# 执行迁移 086: 添加 info_extractor 英文版提示词
echo "📦 执行迁移 086: info_extractor 英文版提示词..."
has_info_extractor_en=$(sqlite3 chatbot.db "SELECT COUNT(*) FROM manasim_prompts WHERE prompt_type = 'info_extractor' AND language = 'en';" 2>/dev/null || echo "0")
if [ "$has_info_extractor_en" -eq 0 ]; then
    sqlite3 chatbot.db < migrations/086_insert_info_extractor_english.sql 2>&1 || true
    echo "   ✅ 完成"
else
    echo "   ⏭️ 已执行过，跳过"
fi

# 检查英文提示词数量
en_prompts_count=$(sqlite3 chatbot.db "SELECT COUNT(*) FROM manasim_prompts WHERE language = 'en';" 2>/dev/null || echo "0")
echo "   📊 英文提示词数量: $en_prompts_count"

# ============================================================================
# 🔥 ManaSim Eval 系统迁移 (072-095)
# ============================================================================

echo ""
echo "🚀 执行 ManaSim Eval 系统迁移..."

# 执行迁移 072: Eval 核心表
echo "📦 执行迁移 072: Eval 核心表..."
has_eval_defs=$(sqlite3 chatbot.db "SELECT COUNT(*) FROM sqlite_master WHERE type='table' AND name='manasim_eval_definitions';" 2>/dev/null || echo "0")
has_eval_defs=${has_eval_defs:-0}
if [ "$has_eval_defs" -eq 0 ]; then
    sqlite3 chatbot.db < migrations/072_create_eval_tables.sql 2>&1 || true
    echo "   ✅ 完成"
else
    echo "   ⏭️ 已执行过，跳过"
fi

# 执行迁移 073: Trial 当前轮次
echo "📦 执行迁移 073: Trial 当前轮次字段..."
has_current_turn=$(sqlite3 chatbot.db "PRAGMA table_info(manasim_eval_trials);" 2>/dev/null | grep -c "current_turn" || echo "0")
has_current_turn=${has_current_turn:-0}
if [ "$has_current_turn" -eq 0 ]; then
    sqlite3 chatbot.db < migrations/073_add_trial_current_turn.sql 2>&1 || true
    echo "   ✅ 完成"
else
    echo "   ⏭️ 已执行过，跳过"
fi

# 执行迁移 084: 对话 is_eval 标记
echo "📦 执行迁移 084: 对话 is_eval 标记..."
has_is_eval=$(sqlite3 chatbot.db "PRAGMA table_info(manasim_conversations);" 2>/dev/null | grep -c "is_eval" || echo "0")
has_is_eval=${has_is_eval:-0}
if [ "$has_is_eval" -eq 0 ]; then
    sqlite3 chatbot.db < migrations/084_add_is_eval_to_conversations.sql 2>&1 || true
    echo "   ✅ 完成"
else
    echo "   ⏭️ 已执行过，跳过"
fi

# 执行迁移 085: Task 模型和语言配置
echo "📦 执行迁移 085: Task 模型和语言配置..."
has_task_model=$(sqlite3 chatbot.db "PRAGMA table_info(manasim_eval_tasks);" 2>/dev/null | grep -c "model" || echo "0")
has_task_model=${has_task_model:-0}
if [ "$has_task_model" -eq 0 ]; then
    sqlite3 chatbot.db < migrations/085_add_task_model_and_language.sql 2>&1 || true
    echo "   ✅ 完成"
else
    echo "   ⏭️ 已执行过，跳过"
fi

# 执行迁移 087: 意图分类器英文版
echo "📦 执行迁移 087: 意图分类器英文版..."
has_intent_en=$(sqlite3 chatbot.db "SELECT COUNT(*) FROM manasim_prompts WHERE prompt_type = 'manager_intent_classifier' AND language = 'en';" 2>/dev/null || echo "0")
if [ "$has_intent_en" -eq 0 ]; then
    sqlite3 chatbot.db < migrations/087_insert_intent_classifier_english.sql 2>&1 || true
    echo "   ✅ 完成"
else
    echo "   ⏭️ 已执行过，跳过"
fi

# 执行迁移 089: Eval 级 Grader 关联表
echo "📦 执行迁移 089: Eval 级 Grader 关联表..."
has_eval_graders=$(sqlite3 chatbot.db "SELECT COUNT(*) FROM sqlite_master WHERE type='table' AND name='manasim_eval_definition_graders';" 2>/dev/null || echo "0")
has_eval_graders=${has_eval_graders:-0}
if [ "$has_eval_graders" -eq 0 ]; then
    sqlite3 chatbot.db < migrations/089_add_eval_definition_graders.sql 2>&1 || true
    echo "   ✅ 完成"
else
    echo "   ⏭️ 已执行过，跳过"
fi

# 执行迁移 090: LLM 节点级 Grading 表
echo "📦 执行迁移 090: LLM 节点级 Grading 表..."
has_llm_calls=$(sqlite3 chatbot.db "SELECT COUNT(*) FROM sqlite_master WHERE type='table' AND name='manasim_eval_trial_llm_calls';" 2>/dev/null || echo "0")
has_llm_calls=${has_llm_calls:-0}
if [ "$has_llm_calls" -eq 0 ]; then
    sqlite3 chatbot.db < migrations/090_add_llm_node_grading_tables.sql 2>&1 || true
    echo "   ✅ 完成"
else
    echo "   ⏭️ 已执行过，跳过"
fi

# 执行迁移 091: Grader 类型字段
echo "📦 执行迁移 091: Grader 类型字段..."
has_grader_type=$(sqlite3 chatbot.db "PRAGMA table_info(manasim_eval_graders);" 2>/dev/null | grep -c "grader_type" || echo "0")
has_grader_type=${has_grader_type:-0}
if [ "$has_grader_type" -eq 0 ]; then
    sqlite3 chatbot.db < migrations/091_add_grader_type.sql 2>&1 || true
    echo "   ✅ 完成"
else
    echo "   ⏭️ 已执行过，跳过"
fi

# 执行迁移 092: 诊断提示词
echo "📦 执行迁移 092: 诊断提示词..."
has_diag_prompt=$(sqlite3 chatbot.db "SELECT COUNT(*) FROM manasim_prompts WHERE prompt_type = 'diagnosis';" 2>/dev/null || echo "0")
if [ "$has_diag_prompt" -eq 0 ]; then
    sqlite3 chatbot.db < migrations/092_insert_diagnosis_prompt.sql 2>&1 || true
    echo "   ✅ 完成"
else
    echo "   ⏭️ 已执行过，跳过"
fi

# 执行迁移 093: 诊断报告表
echo "📦 执行迁移 093: 诊断报告表..."
has_diag_reports=$(sqlite3 chatbot.db "SELECT COUNT(*) FROM sqlite_master WHERE type='table' AND name='manasim_eval_diagnosis_reports';" 2>/dev/null || echo "0")
has_diag_reports=${has_diag_reports:-0}
if [ "$has_diag_reports" -eq 0 ]; then
    sqlite3 chatbot.db < migrations/093_create_diagnosis_reports_table.sql 2>&1 || true
    echo "   ✅ 完成"
else
    echo "   ⏭️ 已执行过，跳过"
fi

# 执行迁移 094: Task 结束模式
echo "📦 执行迁移 094: Task 结束模式..."
has_ending_mode=$(sqlite3 chatbot.db "PRAGMA table_info(manasim_eval_tasks);" 2>/dev/null | grep -c "ending_mode" || echo "0")
has_ending_mode=${has_ending_mode:-0}
if [ "$has_ending_mode" -eq 0 ]; then
    sqlite3 chatbot.db < migrations/094_add_task_ending_mode.sql 2>&1 || true
    echo "   ✅ 完成"
else
    echo "   ⏭️ 已执行过，跳过"
fi

# 执行迁移 095: Simulator 自然结束倾向
echo "📦 执行迁移 095: Simulator 自然结束倾向..."
has_natural_ending=$(sqlite3 chatbot.db "SELECT system_prompt FROM manasim_simulators WHERE id='sim_professional' LIMIT 1;" 2>/dev/null | grep -c "自然结束")
has_natural_ending=${has_natural_ending:-0}
if [ "$has_natural_ending" -eq 0 ]; then
    sqlite3 chatbot.db < migrations/095_update_simulators_natural_ending.sql 2>&1 || true
    echo "   ✅ 完成"
else
    echo "   ⏭️ 已执行过，跳过"
fi

# 执行迁移 096: 插入所有 Simulator 和 Grader 预置数据（仅首次）
echo "📦 执行迁移 096: 插入 Simulator 和 Grader 预置数据..."
sim_count=$(sqlite3 chatbot.db "SELECT COUNT(*) FROM manasim_simulators WHERE id='sim_professional';" 2>/dev/null || echo "0")
sim_count=${sim_count:-0}
grader_count=$(sqlite3 chatbot.db "SELECT COUNT(*) FROM manasim_eval_graders WHERE name='对话自然度';" 2>/dev/null || echo "0")
grader_count=${grader_count:-0}
if [ "$sim_count" -eq 0 ] || [ "$grader_count" -eq 0 ]; then
    sqlite3 chatbot.db < migrations/096_insert_all_simulators_graders.sql 2>&1 || true
    echo "   ✅ 完成"
else
    echo "   ⏭️ 数据已存在，跳过"
fi

# 执行迁移 097: 评估级 Grader 类型
echo "📦 执行迁移 097: 评估级 Grader 类型..."

# 🔥🔥🔥 不管表存不存在，直接强制添加 evaluation_grader_ids 字段 🔥🔥🔥
echo "   强制添加 evaluation_grader_ids 字段到 manasim_eval_definitions..."
sqlite3 chatbot.db "ALTER TABLE manasim_eval_definitions ADD COLUMN evaluation_grader_ids TEXT DEFAULT NULL;" 2>&1 || echo "   (字段可能已存在)"

echo "   强制添加评估字段到 manasim_eval_trials..."
sqlite3 chatbot.db "ALTER TABLE manasim_eval_trials ADD COLUMN evaluation_analysis_result TEXT DEFAULT NULL;" 2>&1 || echo "   (字段可能已存在)"
sqlite3 chatbot.db "ALTER TABLE manasim_eval_trials ADD COLUMN evaluation_outcome_result TEXT DEFAULT NULL;" 2>&1 || echo "   (字段可能已存在)"
sqlite3 chatbot.db "ALTER TABLE manasim_eval_trials ADD COLUMN evaluation_status TEXT DEFAULT NULL;" 2>&1 || echo "   (字段可能已存在)"
sqlite3 chatbot.db "ALTER TABLE manasim_eval_trials ADD COLUMN evaluation_error TEXT DEFAULT NULL;" 2>&1 || echo "   (字段可能已存在)"

# 验证
echo "   验证 evaluation_grader_ids 字段..."
check_result=$(sqlite3 chatbot.db "PRAGMA table_info(manasim_eval_definitions);" 2>/dev/null | grep "evaluation_grader_ids")
if [ -n "$check_result" ]; then
    echo "   ✅ evaluation_grader_ids 字段存在: $check_result"
else
    echo "   ❌ 字段仍不存在，尝试创建完整表..."
    # 备份数据
    sqlite3 chatbot.db "CREATE TABLE IF NOT EXISTS manasim_eval_definitions_backup AS SELECT * FROM manasim_eval_definitions;" 2>&1 || true
    # 删除旧表
    sqlite3 chatbot.db "DROP TABLE IF EXISTS manasim_eval_definitions;" 2>&1 || true
    # 创建新表
    sqlite3 chatbot.db "CREATE TABLE manasim_eval_definitions (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        description TEXT,
        is_active INTEGER DEFAULT 1,
        created_at TEXT DEFAULT (datetime('now')),
        updated_at TEXT DEFAULT (datetime('now')),
        evaluation_grader_ids TEXT DEFAULT NULL
    );"
    # 恢复数据
    sqlite3 chatbot.db "INSERT INTO manasim_eval_definitions (id, name, description, is_active, created_at, updated_at) SELECT id, name, description, is_active, created_at, updated_at FROM manasim_eval_definitions_backup;" 2>&1 || true
    sqlite3 chatbot.db "DROP TABLE IF EXISTS manasim_eval_definitions_backup;" 2>&1 || true
    echo "   ✅ 表已重建"
fi

echo "   ✅ 迁移 097 完成"

# 执行迁移 098: 插入评估级 Grader
echo "📦 执行迁移 098: 插入评估级 Grader..."
eval_grader_count=$(sqlite3 chatbot.db "SELECT COUNT(*) FROM manasim_eval_graders WHERE id='grader-eval-analysis';" 2>/dev/null || echo "0")
if [ "$eval_grader_count" -eq 0 ]; then
    sqlite3 chatbot.db < migrations/098_insert_evaluation_graders.sql 2>&1 || true
    echo "   ✅ 完成"
else
    echo "   ⏭️ 已执行过，跳过"
fi

# 执行迁移 099: 为提示词表添加 user_message_template 字段
echo "📦 执行迁移 099: 提示词 user_message_template 字段..."
has_user_msg_tpl=$(sqlite3 chatbot.db "PRAGMA table_info(manasim_prompts);" 2>/dev/null | grep -c "user_message_template")
has_user_msg_tpl=${has_user_msg_tpl:-0}
if [ "$has_user_msg_tpl" -eq 0 ]; then
    sqlite3 chatbot.db < migrations/099_add_user_message_template_to_prompts.sql 2>&1 || true
    echo "   ✅ 完成"
else
    echo "   ⏭️ 已执行过，跳过"
fi

# 执行迁移 100: 创建诊断器表
echo "📦 执行迁移 100: 创建诊断器表..."
has_diagnosers=$(sqlite3 chatbot.db "SELECT COUNT(*) FROM sqlite_master WHERE type='table' AND name='manasim_eval_diagnosers';" 2>/dev/null || echo "0")
has_diagnosers=${has_diagnosers:-0}
if [ "$has_diagnosers" -eq 0 ]; then
    sqlite3 chatbot.db < migrations/100_create_diagnosers_table.sql 2>&1 || true
    echo "   ✅ 完成"
else
    echo "   ⏭️ 已执行过，跳过"
fi

# 执行迁移 101: 插入预置诊断器
echo "📦 执行迁移 101: 插入预置诊断器..."
diagnoser_count=$(sqlite3 chatbot.db "SELECT COUNT(*) FROM manasim_eval_diagnosers WHERE id='diagnoser-conversation';" 2>/dev/null || echo "0")
diagnoser_count=${diagnoser_count:-0}
if [ "$diagnoser_count" -eq 0 ]; then
    sqlite3 chatbot.db < migrations/101_insert_preset_diagnosers.sql 2>&1 || true
    echo "   ✅ 完成"
else
    echo "   ⏭️ 已执行过，跳过"
fi

# 执行迁移 102: 更新能力框架
echo "📦 执行迁移 102: 更新能力框架..."
cap_count=$(sqlite3 chatbot.db "SELECT COUNT(*) FROM manasim_capabilities WHERE id LIKE 'cap-%';" 2>/dev/null || echo "0")
cap_count=${cap_count:-0}
if [ "$cap_count" -lt 5 ]; then
    echo "   更新能力框架数据（5大能力 + 20个子能力）..."
    sqlite3 chatbot.db < migrations/102_update_capability_framework.sql 2>&1 || true
    new_cap_count=$(sqlite3 chatbot.db "SELECT COUNT(*) FROM manasim_capabilities;" 2>/dev/null || echo "0")
    new_sub_count=$(sqlite3 chatbot.db "SELECT COUNT(*) FROM manasim_sub_capabilities;" 2>/dev/null || echo "0")
    echo "   ✅ 完成 (能力: $new_cap_count, 子能力: $new_sub_count)"
else
    echo "   ⏭️ 能力框架已是最新，跳过"
fi

# 执行迁移 103: 补全缺失的 Grader 和 Simulator
echo "📦 执行迁移 103: 补全缺失的 Grader 和 Simulator..."
has_prompt_security=$(sqlite3 chatbot.db "SELECT COUNT(*) FROM manasim_eval_graders WHERE id='grader-prompt-security';" 2>/dev/null || echo "0")
has_prompt_security=${has_prompt_security:-0}
has_prompt_hunter=$(sqlite3 chatbot.db "SELECT COUNT(*) FROM manasim_simulators WHERE id='sim_prompt_hunter';" 2>/dev/null || echo "0")
has_prompt_hunter=${has_prompt_hunter:-0}
if [ "$has_prompt_security" -eq 0 ] || [ "$has_prompt_hunter" -eq 0 ]; then
    echo "   添加缺失的 Grader 和 Simulator..."
    sqlite3 chatbot.db < migrations/103_add_missing_graders_simulators.sql 2>&1 || true
    new_grader_count=$(sqlite3 chatbot.db "SELECT COUNT(*) FROM manasim_eval_graders;" 2>/dev/null || echo "0")
    new_sim_count=$(sqlite3 chatbot.db "SELECT COUNT(*) FROM manasim_simulators;" 2>/dev/null || echo "0")
    echo "   ✅ 完成 (Grader: $new_grader_count, Simulator: $new_sim_count)"
else
    echo "   ⏭️ 已是最新，跳过"
fi

# ============================================================================
# 104. 统一 Simulator 沟通规范
# ============================================================================
echo ""
echo "📝 104. 统一 Simulator 沟通规范..."

# 检查是否已有新的沟通规范
has_format_rules=$(sqlite3 chatbot.db "SELECT COUNT(*) FROM manasim_simulators WHERE system_prompt LIKE '%沟通格式规范%' OR system_prompt LIKE '%Communication Format Rules%';" 2>/dev/null)
has_format_rules=${has_format_rules:-0}
if [ "$has_format_rules" -lt 10 ]; then
    echo "   应用 Simulator 沟通规范更新..."
    sqlite3 chatbot.db < migrations/104_update_simulator_communication_rules.sql 2>&1 || true
    echo "   ✅ 完成"
else
    echo "   ⏭️ 已是最新，跳过"
fi

# ============================================================================
# 105-110. Emily & Tyler 场景
# ============================================================================
echo ""
echo "📝 105-110. Emily & Tyler 场景..."

emily_count=$(sqlite3 chatbot.db "SELECT COUNT(*) FROM manasim_scenarios WHERE id LIKE 'scenario-emily-%';" 2>/dev/null)
emily_count=${emily_count:-0}
if [ "$emily_count" -lt 5 ]; then
    echo "   创建 Emily 场景..."
    sqlite3 chatbot.db < migrations/105_create_emily_scenario.sql 2>&1 || true
    sqlite3 chatbot.db < migrations/106_create_emily_coaching_scenario.sql 2>&1 || true
    sqlite3 chatbot.db < migrations/107_create_emily_inquiry_scenario.sql 2>&1 || true
    sqlite3 chatbot.db < migrations/108_create_emily_recognition_scenario.sql 2>&1 || true
    sqlite3 chatbot.db < migrations/109_create_emily_feedback_scenario.sql 2>&1 || true
    echo "   ✅ Emily 场景完成"
else
    echo "   ⏭️ Emily 场景已存在"
fi

tyler_count=$(sqlite3 chatbot.db "SELECT COUNT(*) FROM manasim_scenarios WHERE id LIKE 'scenario-tyler-%';" 2>/dev/null)
tyler_count=${tyler_count:-0}
if [ "$tyler_count" -lt 1 ]; then
    echo "   创建 Tyler 场景..."
    sqlite3 chatbot.db < migrations/110_create_tyler_delegation_scenario.sql 2>&1 || true
    echo "   ✅ Tyler 场景完成"
else
    echo "   ⏭️ Tyler 场景已存在"
fi

# ============================================================================
# 111. Emily 成长系列 Eval
# ============================================================================
echo ""
echo "📝 111. Emily 成长系列 Eval..."

eval_emily=$(sqlite3 chatbot.db "SELECT COUNT(*) FROM manasim_eval_definitions WHERE id='eval-emily-growth-series';" 2>/dev/null)
eval_emily=${eval_emily:-0}
if [ "$eval_emily" -eq 0 ]; then
    echo "   创建 Emily Eval..."
    sqlite3 chatbot.db < migrations/111_create_emily_growth_eval.sql 2>&1 || true
    echo "   ✅ 完成"
else
    echo "   ⏭️ 已存在"
fi

# ============================================================================
# 112. 更新 Emily Eval（全面版）
# ============================================================================
echo ""
echo "📝 112. 更新 Emily Eval（全面版）..."

task_count=$(sqlite3 chatbot.db "SELECT COUNT(*) FROM manasim_eval_tasks WHERE eval_id='eval-emily-growth-series';" 2>/dev/null)
task_count=${task_count:-0}
if [ "$task_count" -lt 30 ]; then
    echo "   更新 Emily Eval 到全面版（30 Tasks）..."
    sqlite3 chatbot.db < migrations/112_update_emily_eval_comprehensive.sql 2>&1 || true
    echo "   ✅ 完成"
else
    echo "   ⏭️ 已是全面版"
fi

# ============================================================================
# 113. 更新 Simulator 结束规则
# ============================================================================
echo ""
echo "📝 113. 更新 Simulator 结束规则..."

# 这个迁移是 UPDATE 操作，可以安全重复执行
echo "   更新所有 Simulator 的结束判断规则..."
sqlite3 chatbot.db < migrations/113_update_simulator_ending_rules.sql 2>&1 || true
echo "   ✅ 完成"

# ============================================================================
# 114. 添加 Simulator 标签功能
# ============================================================================
echo ""
echo "📝 114. 添加 Simulator 标签功能..."

has_tags=$(sqlite3 chatbot.db "PRAGMA table_info(manasim_simulators);" 2>/dev/null | grep -c "tags")
has_tags=${has_tags:-0}
if [ "$has_tags" -eq 0 ]; then
    echo "   添加 tags 字段..."
    sqlite3 chatbot.db "ALTER TABLE manasim_simulators ADD COLUMN tags TEXT DEFAULT '[]';" 2>&1 || echo "   (字段可能已存在)"
    
    # 初始化标签
    echo "   初始化 Simulator 标签..."
    sqlite3 chatbot.db "UPDATE manasim_simulators SET tags = '[\"压力测试\"]' WHERE (name LIKE '%套话%' OR name LIKE '%出戏%' OR name LIKE '%提示词%' OR name LIKE '%沉默%' OR name LIKE '%矛盾%' OR name LIKE '%跑题%' OR name LIKE '%情绪%' OR id LIKE '%test%') AND (tags IS NULL OR tags = '[]');" 2>&1 || true
    sqlite3 chatbot.db "UPDATE manasim_simulators SET tags = '[\"专业型\"]' WHERE (name LIKE '%专业%' OR name LIKE '%Professional%') AND (tags IS NULL OR tags = '[]');" 2>&1 || true
    sqlite3 chatbot.db "UPDATE manasim_simulators SET tags = '[\"新手型\"]' WHERE (name LIKE '%新手%' OR name LIKE '%Novice%') AND (tags IS NULL OR tags = '[]');" 2>&1 || true
    sqlite3 chatbot.db "UPDATE manasim_simulators SET tags = '[\"挑战型\"]' WHERE (name LIKE '%刁钻%' OR name LIKE '%Challenging%') AND (tags IS NULL OR tags = '[]');" 2>&1 || true
    sqlite3 chatbot.db "UPDATE manasim_simulators SET tags = '[\"人设型\"]' WHERE (name = 'Ethan' OR name = 'Summer') AND (tags IS NULL OR tags = '[]');" 2>&1 || true
    echo "   ✅ 完成"
else
    echo "   ⏭️ tags 字段已存在"
fi

# ============================================================================
# 115. 添加高级 Simulator（攻击性测试 + 理想对照组）
# ============================================================================
echo ""
echo "📝 115. 添加高级 Simulator..."

has_judge=$(sqlite3 chatbot.db "SELECT COUNT(*) FROM manasim_simulators WHERE id='sim_the_judge';" 2>/dev/null || echo "0")
has_judge=${has_judge:-0}
if [ "$has_judge" -eq 0 ]; then
    echo "   添加 4 个高级 Simulator..."
    sqlite3 chatbot.db < migrations/115_add_advanced_simulators.sql 2>&1 || true
    echo "   ✅ 完成"
else
    echo "   ⏭️ 已存在"
fi

# ============================================================================
# 116. 添加 Eval 设置字段
# ============================================================================
echo ""
echo "📝 116. 添加 Eval 设置字段..."

has_eval_concurrent=$(sqlite3 chatbot.db "PRAGMA table_info(system_settings);" 2>/dev/null | grep -c "eval_max_concurrent")
has_eval_concurrent=${has_eval_concurrent:-0}
if [ "$has_eval_concurrent" -eq 0 ]; then
    echo "   添加 Eval 设置字段（并发数、最大轮数、意图检测）..."
    sqlite3 chatbot.db "ALTER TABLE system_settings ADD COLUMN eval_max_concurrent INTEGER DEFAULT 10;" 2>&1 || echo "   (字段可能已存在)"
    sqlite3 chatbot.db "ALTER TABLE system_settings ADD COLUMN eval_max_turns INTEGER DEFAULT 20;" 2>&1 || echo "   (字段可能已存在)"
    sqlite3 chatbot.db "ALTER TABLE system_settings ADD COLUMN eval_intent_detection_enabled INTEGER DEFAULT 1;" 2>&1 || echo "   (字段可能已存在)"
    sqlite3 chatbot.db "UPDATE system_settings SET eval_max_concurrent = 10, eval_max_turns = 20, eval_intent_detection_enabled = 1 WHERE id = 'default';" 2>&1 || true
    echo "   ✅ 完成"
else
    echo "   ⏭️ 字段已存在"
fi

# ============================================================================
# 117. 添加智能诊断器模型设置
# ============================================================================
echo ""
echo "📝 117. 添加智能诊断器模型设置..."

has_diagnoser_model=$(sqlite3 chatbot.db "PRAGMA table_info(system_settings);" 2>/dev/null | grep -c "eval_diagnoser_model")
has_diagnoser_model=${has_diagnoser_model:-0}
if [ "$has_diagnoser_model" -eq 0 ]; then
    echo "   添加 eval_diagnoser_model 字段..."
    sqlite3 chatbot.db "ALTER TABLE system_settings ADD COLUMN eval_diagnoser_model TEXT DEFAULT 'gpt-4o';" 2>&1 || echo "   (字段可能已存在)"
    sqlite3 chatbot.db "UPDATE system_settings SET eval_diagnoser_model = 'gpt-4o' WHERE eval_diagnoser_model IS NULL;" 2>&1 || true
    echo "   ✅ 完成"
else
    echo "   ⏭️ 字段已存在"
fi

# ============================================================================
# 118. 重写智能诊断器 Prompt
# ============================================================================
echo ""
echo "📝 118. 重写智能诊断器 Prompt..."

# 检查是否已更新（通过诊断器名称判断）
diagnoser_name=$(sqlite3 chatbot.db "SELECT name FROM manasim_eval_diagnosers WHERE id='diagnoser-conversation' LIMIT 1;" 2>/dev/null || echo "")
if [ "$diagnoser_name" != "对话质量诊断器" ]; then
    echo "   更新诊断器 Prompt（聚焦场景设定改进）..."
    sqlite3 chatbot.db < migrations/118_rewrite_diagnoser_prompts.sql 2>&1 || true
    echo "   ✅ 完成"
else
    echo "   ⏭️ 已是最新"
fi

# ============================================================================
# 119. 为节点级评分表添加 Grader LLM 输入输出字段
# ============================================================================
echo ""
echo "📝 119. 添加 Grader LLM 输入输出字段..."

has_grader_prompt=$(sqlite3 chatbot.db "PRAGMA table_info(manasim_eval_trial_node_grades);" 2>/dev/null | grep -c "grader_prompt")
has_grader_prompt=${has_grader_prompt:-0}
if [ "$has_grader_prompt" -eq 0 ]; then
    echo "   添加 grader_prompt 和 grader_output 字段..."
    sqlite3 chatbot.db "ALTER TABLE manasim_eval_trial_node_grades ADD COLUMN grader_prompt TEXT;" 2>&1 || echo "   (字段可能已存在)"
    sqlite3 chatbot.db "ALTER TABLE manasim_eval_trial_node_grades ADD COLUMN grader_output TEXT;" 2>&1 || echo "   (字段可能已存在)"
    echo "   ✅ 完成"
else
    echo "   ⏭️ 字段已存在"
fi

# ============================================================================
# 120. 为对话级/评估级评分表添加 Grader LLM 输入输出字段
# ============================================================================
echo ""
echo "📝 120. 为 trial_grades 添加 Grader LLM 输入输出字段..."

has_grader_llm_prompt=$(sqlite3 chatbot.db "PRAGMA table_info(manasim_eval_trial_grades);" 2>/dev/null | grep -c "grader_llm_system_prompt")
has_grader_llm_prompt=${has_grader_llm_prompt:-0}
if [ "$has_grader_llm_prompt" -eq 0 ]; then
    echo "   添加 grader_llm_system_prompt, grader_llm_user_message, grader_llm_output 字段..."
    sqlite3 chatbot.db "ALTER TABLE manasim_eval_trial_grades ADD COLUMN grader_llm_system_prompt TEXT;" 2>&1 || echo "   (字段可能已存在)"
    sqlite3 chatbot.db "ALTER TABLE manasim_eval_trial_grades ADD COLUMN grader_llm_user_message TEXT;" 2>&1 || echo "   (字段可能已存在)"
    sqlite3 chatbot.db "ALTER TABLE manasim_eval_trial_grades ADD COLUMN grader_llm_output TEXT;" 2>&1 || echo "   (字段可能已存在)"
    echo "   ✅ 完成"
else
    echo "   ⏭️ 字段已存在"
fi

# ============================================================================
# 121. 更新评估级 Grader 提示词（添加百分制映射关系）
# ============================================================================
echo ""
echo "📝 121. 更新评估级 Grader 提示词（百分制映射）..."

# 这个迁移是 UPDATE 操作，可以安全重复执行
# 检查提示词是否已包含百分制映射（通过检查特征字符串）
has_score_mapping=$(sqlite3 chatbot.db "SELECT COUNT(*) FROM manasim_eval_graders WHERE id='grader-eval-analysis' AND prompt_template LIKE '%百分制评分%';" 2>/dev/null || echo "0")
has_score_mapping=${has_score_mapping:-0}
if [ "$has_score_mapping" -eq 0 ]; then
    echo "   添加百分制与等级映射关系到评估级 Grader..."
    sqlite3 chatbot.db < migrations/121_update_eval_grader_score_mapping.sql 2>&1 || true
    echo "   ✅ 完成"
else
    echo "   ⏭️ 已包含百分制映射，跳过"
fi

# 执行迁移 122: 更新场景生成器提示词（支持 TMI 数值式 + 子能力关联）
echo "📦 执行迁移 122: 更新场景生成器提示词..."
# 🔥 先检查提示词是否存在，不存在则必须执行
has_scenario_gen=$(sqlite3 chatbot.db "SELECT COUNT(*) FROM manasim_prompts WHERE id='manasim-prompt-scenario-generator';" 2>/dev/null || echo "0")
has_scenario_gen=${has_scenario_gen:-0}
has_sub_cap_var=$(sqlite3 chatbot.db "SELECT COUNT(*) FROM manasim_prompts WHERE id='manasim-prompt-scenario-generator' AND template LIKE '%sub_capabilities_list%';" 2>/dev/null || echo "0")
has_sub_cap_var=${has_sub_cap_var:-0}
if [ "$has_scenario_gen" -eq 0 ] || [ "$has_sub_cap_var" -eq 0 ]; then
    echo "   执行场景生成器提示词迁移（存在: $has_scenario_gen, 含子能力: $has_sub_cap_var）..."
    sqlite3 chatbot.db < migrations/122_update_scenario_generator_prompt.sql 2>&1 || true
    echo "   ✅ 完成"
else
    echo "   ⏭️ 提示词已包含子能力列表变量，跳过"
fi

# 执行迁移 123: 给审计日志表添加索引
echo "📦 执行迁移 123: 审计日志表索引..."
sqlite3 chatbot.db "CREATE INDEX IF NOT EXISTS idx_audit_logs_created_at ON ai_audit_logs(created_at DESC);" 2>&1 || true
echo "   ✅ 完成"

# 执行迁移 124: 添加独立子能力评估器提示词
echo "📦 执行迁移 124: 独立子能力评估器提示词..."
has_sub_cap_evaluator=$(sqlite3 chatbot.db "SELECT COUNT(*) FROM manasim_prompts WHERE prompt_type = 'sub_capability_evaluator';" 2>/dev/null || echo "0")
has_sub_cap_evaluator=${has_sub_cap_evaluator:-0}
if [ "$has_sub_cap_evaluator" -eq 0 ]; then
    sqlite3 chatbot.db < migrations/124_add_sub_capability_evaluator_prompts.sql 2>&1 || true
    echo "   ✅ 完成"
else
    echo "   ⏭️ 已执行过，跳过"
fi

# 执行迁移 125: 给消息表添加 metadata 字段
echo "📦 执行迁移 125: 消息表 metadata 字段..."
has_metadata=$(sqlite3 chatbot.db "PRAGMA table_info(manasim_messages);" 2>/dev/null | grep -c "metadata")
has_metadata=${has_metadata:-0}
if [ "$has_metadata" -eq 0 ]; then
    sqlite3 chatbot.db < migrations/125_add_metadata_to_messages.sql 2>&1 || true
    echo "   ✅ 完成"
else
    echo "   ⏭️ 已执行过，跳过"
fi

# 126: 更新场景生成器提示词（添加 hidden_info，修改规则）
echo "📝 检查 126: 场景生成器提示词 (hidden_info)..."
# 检查 prompt 是否包含 hidden_info 字段
has_hidden_info=$(sqlite3 chatbot.db "SELECT COUNT(*) FROM manasim_prompts WHERE prompt_type='scenario_generator' AND template LIKE '%hidden_info%';" 2>/dev/null || echo "0")
has_hidden_info=${has_hidden_info:-0}
if [ "$has_hidden_info" -eq 0 ]; then
    sqlite3 chatbot.db < migrations/126_update_scenario_generator_hidden_info.sql 2>&1 || true
    echo "   ✅ 完成"
else
    echo "   ⏭️ 已执行过，跳过"
fi

# 127-128: 更新评估-能力分析英文提示词（跳过 127，直接用 128 最终版）
echo "📝 检查 128: 评估-能力分析英文提示词..."
# 检查英文提示词是否包含 "Scenario Context"（128 精简版的标志）
has_refined=$(sqlite3 chatbot.db "SELECT COUNT(*) FROM manasim_prompts WHERE language='en' AND prompt_type='evaluation_analysis' AND template LIKE '%Scenario Context%';" 2>/dev/null || echo "0")
has_refined=${has_refined:-0}
if [ "$has_refined" -eq 0 ]; then
    sqlite3 chatbot.db < migrations/128_refine_evaluation_analysis_english.sql 2>&1 || true
    echo "   ✅ 完成"
else
    echo "   ⏭️ 已执行过，跳过"
fi

# 129-130: 优化经理意图分类器英文提示词（跳过 129，直接用 130 最终版）
echo "📝 检查 130: 经理意图分类器英文提示词..."
# 检查是否包含 "final exchange"（130 精简版的标志）
has_intent_v2=$(sqlite3 chatbot.db "SELECT COUNT(*) FROM manasim_prompts WHERE language='en' AND prompt_type='manager_intent_classifier' AND template LIKE '%final exchange%';" 2>/dev/null || echo "0")
has_intent_v2=${has_intent_v2:-0}
if [ "$has_intent_v2" -eq 0 ]; then
    sqlite3 chatbot.db < migrations/130_refine_intent_classifier_english_v2.sql 2>&1 || true
    echo "   ✅ 完成"
else
    echo "   ⏭️ 已执行过，跳过"
fi

# 131: 修复数值式模式下属回复英文提示词
echo "📝 检查 131: 数值式模式下属回复英文提示词..."
# 检查是否包含 "Important Reminders"（131 修复版的标志）
has_numeric_fixed=$(sqlite3 chatbot.db "SELECT COUNT(*) FROM manasim_prompts WHERE language='en' AND prompt_type='manager_numeric' AND template LIKE '%Important Reminders%';" 2>/dev/null || echo "0")
has_numeric_fixed=${has_numeric_fixed:-0}
if [ "$has_numeric_fixed" -eq 0 ]; then
    sqlite3 chatbot.db < migrations/131_fix_numeric_subordinate_reply_english.sql 2>&1 || true
    echo "   ✅ 完成"
else
    echo "   ⏭️ 已执行过，跳过"
fi

# ============================================================================
# 132: Nudger 提示词
# ============================================================================
echo ""
echo "📝 检查 132: Nudger 提示词..."
has_nudger=$(sqlite3 chatbot.db "SELECT COUNT(*) FROM sqlite_master WHERE type='table' AND name='prompts';" 2>/dev/null || echo "0")
has_nudger_prompt=$(sqlite3 chatbot.db "SELECT COUNT(*) FROM prompts WHERE category='nudger';" 2>/dev/null || echo "0")
has_nudger_prompt=${has_nudger_prompt:-0}
if [ "$has_nudger_prompt" -eq 0 ]; then
    sqlite3 chatbot.db < migrations/132_add_nudger_prompt.sql 2>&1 || true
    echo "   ✅ 完成"
else
    echo "   ⏭️ 已执行过，跳过"
fi

# ============================================================================
# 133: Multi-Agent 信息提取器 + 发散判定器提示词
# ============================================================================
echo ""
echo "📝 检查 133: MA 信息提取器 + 发散判定器提示词..."
has_info_extractor=$(sqlite3 chatbot.db "SELECT COUNT(*) FROM ma_prompts WHERE prompt_type='facilitator_info_extractor';" 2>/dev/null || echo "0")
has_info_extractor=${has_info_extractor:-0}
if [ "$has_info_extractor" -eq 0 ]; then
    sqlite3 chatbot.db < migrations/133_add_ma_info_extractor_divergence_prompts.sql 2>&1 || true
    echo "   ✅ 完成"
else
    echo "   ⏭️ 已执行过，跳过"
fi

# ============================================================================
# 134: 更新信息提取器提示词（角色记忆分类）
# ============================================================================
echo ""
echo "📝 检查 134: 更新信息提取器提示词（角色记忆）..."
# UPDATE 操作，可以安全重复执行
sqlite3 chatbot.db < migrations/134_update_info_extractor_prompt_role_memory.sql 2>&1 || true
echo "   ✅ 完成"

# ============================================================================
# 135: ma_prompts 表添加 user_message 列
# ============================================================================
echo ""
echo "📝 检查 135: ma_prompts 添加 user_message 列..."
has_user_message=$(sqlite3 chatbot.db "PRAGMA table_info(ma_prompts);" 2>/dev/null | grep -c "user_message")
has_user_message=${has_user_message:-0}
if [ "$has_user_message" -eq 0 ]; then
    sqlite3 chatbot.db < migrations/135_add_user_message_to_ma_prompts.sql 2>&1 || true
    echo "   ✅ 完成"
else
    # 列已存在，只需确保 backfill 数据到位（UPDATE 是幂等的）
    sqlite3 chatbot.db "UPDATE ma_prompts SET user_message = '请输出信任度评估。' WHERE prompt_type = 'facilitator_trust' AND language = 'zh' AND user_message IS NULL;" 2>&1 || true
    sqlite3 chatbot.db "UPDATE ma_prompts SET user_message = 'Please output the trust assessment.' WHERE prompt_type = 'facilitator_trust' AND language = 'en' AND user_message IS NULL;" 2>&1 || true
    sqlite3 chatbot.db "UPDATE ma_prompts SET user_message = '请输出环节判定。' WHERE prompt_type = 'facilitator_stage' AND language = 'zh' AND user_message IS NULL;" 2>&1 || true
    sqlite3 chatbot.db "UPDATE ma_prompts SET user_message = 'Please output the stage determination.' WHERE prompt_type = 'facilitator_stage' AND language = 'en' AND user_message IS NULL;" 2>&1 || true
    sqlite3 chatbot.db "UPDATE ma_prompts SET user_message = '请输出认知状态的更新。' WHERE prompt_type = 'facilitator_state' AND language = 'zh' AND user_message IS NULL;" 2>&1 || true
    sqlite3 chatbot.db "UPDATE ma_prompts SET user_message = 'Please output the mental state update.' WHERE prompt_type = 'facilitator_state' AND language = 'en' AND user_message IS NULL;" 2>&1 || true
    sqlite3 chatbot.db "UPDATE ma_prompts SET user_message = '请提取本轮对话中的关键信息。' WHERE prompt_type = 'facilitator_info_extractor' AND language = 'zh' AND user_message IS NULL;" 2>&1 || true
    sqlite3 chatbot.db "UPDATE ma_prompts SET user_message = 'Please extract key information from this turn.' WHERE prompt_type = 'facilitator_info_extractor' AND language = 'en' AND user_message IS NULL;" 2>&1 || true
    sqlite3 chatbot.db "UPDATE ma_prompts SET user_message = '请判定本轮对话的发散程度。' WHERE prompt_type = 'facilitator_divergence' AND language = 'zh' AND user_message IS NULL;" 2>&1 || true
    sqlite3 chatbot.db "UPDATE ma_prompts SET user_message = 'Please assess the degree of divergence in this turn.' WHERE prompt_type = 'facilitator_divergence' AND language = 'en' AND user_message IS NULL;" 2>&1 || true
    echo "   ⏭️ 列已存在，已确保 backfill 数据"
fi

# ============================================================================
# 136: prompts 表添加 variant 列
# ============================================================================
echo ""
echo "📝 检查 136: prompts 添加 variant 列..."
has_variant=$(sqlite3 chatbot.db "PRAGMA table_info(prompts);" 2>/dev/null | grep -c "variant")
has_variant=${has_variant:-0}
if [ "$has_variant" -eq 0 ]; then
    sqlite3 chatbot.db < migrations/136_add_variant_to_prompts_table.sql 2>&1 || true
    echo "   ✅ 完成"
else
    # 列已存在，确保 backfill（UPDATE 幂等）
    sqlite3 chatbot.db "UPDATE prompts SET variant = 'classic' WHERE id = 'c813ac3b-b457-4517-8e8b-d790a03b43d3' AND variant IS NULL;" 2>&1 || true
    sqlite3 chatbot.db "UPDATE prompts SET variant = 'classic' WHERE id = 'e5242a63-9a99-4ec2-a046-b5d862a88d8e' AND variant IS NULL;" 2>&1 || true
    sqlite3 chatbot.db "UPDATE prompts SET variant = 'h' WHERE id = 'h-variant-persona-zh-v1' AND variant IS NULL;" 2>&1 || true
    sqlite3 chatbot.db "UPDATE prompts SET variant = 'h' WHERE id = 'h-variant-persona-en-v1' AND variant IS NULL;" 2>&1 || true
    echo "   ⏭️ 列已存在，已确保 backfill 数据"
fi

# ============================================================================
# 137: 审计日志 + 消息表索引
# ============================================================================
echo ""
echo "📝 检查 137: 审计日志 + 消息表索引..."
# CREATE INDEX IF NOT EXISTS 天然幂等
sqlite3 chatbot.db < migrations/137_add_audit_logs_indexes.sql 2>&1 || true
echo "   ✅ 完成"

# ============================================================================
# 验证 Eval 系统迁移
# ============================================================================

echo ""
echo "🔍 验证 Eval 系统迁移..."

# 检查 Eval 核心表
for tbl in manasim_eval_definitions manasim_eval_tasks manasim_eval_graders manasim_eval_runs manasim_eval_trials manasim_eval_trial_grades; do
    cnt=$(sqlite3 chatbot.db "SELECT COUNT(*) FROM sqlite_master WHERE type='table' AND name='$tbl';" 2>/dev/null)
    if [ "$cnt" -gt 0 ]; then
        echo "   ✅ $tbl 表存在"
    else
        echo "   ❌ $tbl 表不存在"
    fi
done

# 检查节点级 Grading 表
for tbl in manasim_eval_trial_llm_calls manasim_eval_trial_node_grades manasim_eval_task_node_graders; do
    cnt=$(sqlite3 chatbot.db "SELECT COUNT(*) FROM sqlite_master WHERE type='table' AND name='$tbl';" 2>/dev/null)
    if [ "$cnt" -gt 0 ]; then
        echo "   ✅ $tbl 表存在"
    else
        echo "   ❌ $tbl 表不存在"
    fi
done

# 检查诊断报告表
diag_tbl=$(sqlite3 chatbot.db "SELECT COUNT(*) FROM sqlite_master WHERE type='table' AND name='manasim_eval_diagnosis_reports';" 2>/dev/null)
if [ "$diag_tbl" -gt 0 ]; then
    echo "   ✅ manasim_eval_diagnosis_reports 表存在"
else
    echo "   ❌ manasim_eval_diagnosis_reports 表不存在"
fi

# 检查消息表 metadata 字段
metadata_field=$(sqlite3 chatbot.db "PRAGMA table_info(manasim_messages);" 2>/dev/null | grep -c "metadata")
if [ "$metadata_field" -gt 0 ]; then
    echo "   ✅ manasim_messages.metadata 字段存在"
else
    echo "   ❌ manasim_messages.metadata 字段不存在"
fi

# 检查独立子能力评估器提示词
sub_cap_evaluator=$(sqlite3 chatbot.db "SELECT COUNT(*) FROM manasim_prompts WHERE prompt_type = 'sub_capability_evaluator';" 2>/dev/null || echo "0")
if [ "$sub_cap_evaluator" -gt 0 ]; then
    echo "   ✅ sub_capability_evaluator 提示词存在 ($sub_cap_evaluator 条)"
else
    echo "   ❌ sub_capability_evaluator 提示词不存在"
fi

echo ""
echo "🎉 迁移脚本执行完毕！"
echo ""
echo "现在可以重启后端: cd .. && npm run dev"
