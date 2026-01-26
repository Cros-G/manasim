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

# 🔥 首先确保核心表存在（直接内联创建，不依赖外部文件）
table_exists=$(sqlite3 chatbot.db "SELECT COUNT(*) FROM sqlite_master WHERE type='table' AND name='manasim_eval_definitions';" 2>/dev/null || echo "0")
table_exists=${table_exists:-0}
if [ "$table_exists" -eq 0 ]; then
    echo "   ⚠️ manasim_eval_definitions 表不存在，直接创建..."
    sqlite3 chatbot.db "CREATE TABLE IF NOT EXISTS manasim_eval_definitions (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        description TEXT,
        is_active INTEGER DEFAULT 1,
        created_at TEXT DEFAULT (datetime('now')),
        updated_at TEXT DEFAULT (datetime('now')),
        evaluation_grader_ids TEXT DEFAULT NULL
    );"
    echo "   ✅ manasim_eval_definitions 表已创建"
fi

trials_exists=$(sqlite3 chatbot.db "SELECT COUNT(*) FROM sqlite_master WHERE type='table' AND name='manasim_eval_trials';" 2>/dev/null || echo "0")
trials_exists=${trials_exists:-0}
if [ "$trials_exists" -eq 0 ]; then
    echo "   ⚠️ manasim_eval_trials 表不存在，直接创建..."
    sqlite3 chatbot.db "CREATE TABLE IF NOT EXISTS manasim_eval_trials (
        id TEXT PRIMARY KEY,
        run_id TEXT NOT NULL,
        task_id TEXT NOT NULL,
        trial_number INTEGER NOT NULL,
        conversation_id TEXT,
        status TEXT DEFAULT 'pending',
        error_message TEXT,
        started_at TEXT,
        completed_at TEXT,
        current_turn INTEGER DEFAULT 0,
        evaluation_analysis_result TEXT DEFAULT NULL,
        evaluation_outcome_result TEXT DEFAULT NULL,
        evaluation_status TEXT DEFAULT NULL,
        evaluation_error TEXT DEFAULT NULL
    );"
    echo "   ✅ manasim_eval_trials 表已创建"
fi

# 确保其他核心表也存在
tasks_exists=$(sqlite3 chatbot.db "SELECT COUNT(*) FROM sqlite_master WHERE type='table' AND name='manasim_eval_tasks';" 2>/dev/null || echo "0")
tasks_exists=${tasks_exists:-0}
if [ "$tasks_exists" -eq 0 ]; then
    echo "   ⚠️ manasim_eval_tasks 表不存在，直接创建..."
    sqlite3 chatbot.db "CREATE TABLE IF NOT EXISTS manasim_eval_tasks (
        id TEXT PRIMARY KEY,
        eval_id TEXT NOT NULL,
        scenario_id TEXT NOT NULL,
        trials_count INTEGER DEFAULT 3,
        max_turns INTEGER DEFAULT 10,
        prompt_language TEXT DEFAULT 'zh',
        model TEXT DEFAULT 'qwen-plus',
        ending_mode TEXT DEFAULT 'turns_limit',
        created_at TEXT DEFAULT (datetime('now'))
    );"
    echo "   ✅ manasim_eval_tasks 表已创建"
fi

graders_exists=$(sqlite3 chatbot.db "SELECT COUNT(*) FROM sqlite_master WHERE type='table' AND name='manasim_eval_graders';" 2>/dev/null || echo "0")
graders_exists=${graders_exists:-0}
if [ "$graders_exists" -eq 0 ]; then
    echo "   ⚠️ manasim_eval_graders 表不存在，直接创建..."
    sqlite3 chatbot.db "CREATE TABLE IF NOT EXISTS manasim_eval_graders (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        description TEXT,
        prompt_template TEXT NOT NULL,
        is_preset INTEGER DEFAULT 0,
        is_active INTEGER DEFAULT 1,
        grader_type TEXT DEFAULT 'conversation',
        node_type TEXT,
        created_at TEXT DEFAULT (datetime('now')),
        updated_at TEXT DEFAULT (datetime('now'))
    );"
    echo "   ✅ manasim_eval_graders 表已创建"
fi

runs_exists=$(sqlite3 chatbot.db "SELECT COUNT(*) FROM sqlite_master WHERE type='table' AND name='manasim_eval_runs';" 2>/dev/null || echo "0")
runs_exists=${runs_exists:-0}
if [ "$runs_exists" -eq 0 ]; then
    echo "   ⚠️ manasim_eval_runs 表不存在，直接创建..."
    sqlite3 chatbot.db "CREATE TABLE IF NOT EXISTS manasim_eval_runs (
        id TEXT PRIMARY KEY,
        eval_id TEXT NOT NULL,
        status TEXT DEFAULT 'pending',
        started_at TEXT,
        completed_at TEXT,
        total_trials INTEGER DEFAULT 0,
        completed_trials INTEGER DEFAULT 0,
        error_message TEXT
    );"
    echo "   ✅ manasim_eval_runs 表已创建"
fi

grades_exists=$(sqlite3 chatbot.db "SELECT COUNT(*) FROM sqlite_master WHERE type='table' AND name='manasim_eval_trial_grades';" 2>/dev/null || echo "0")
grades_exists=${grades_exists:-0}
if [ "$grades_exists" -eq 0 ]; then
    echo "   ⚠️ manasim_eval_trial_grades 表不存在，直接创建..."
    sqlite3 chatbot.db "CREATE TABLE IF NOT EXISTS manasim_eval_trial_grades (
        id TEXT PRIMARY KEY,
        trial_id TEXT NOT NULL,
        grader_id TEXT NOT NULL,
        grader_name_snapshot TEXT,
        score INTEGER,
        reason TEXT,
        raw_output TEXT,
        created_at TEXT DEFAULT (datetime('now'))
    );"
    echo "   ✅ manasim_eval_trial_grades 表已创建"
fi

# 现在检查并添加字段
has_eval_analysis_col=$(sqlite3 chatbot.db "PRAGMA table_info(manasim_eval_trials);" 2>/dev/null | grep -c "evaluation_analysis_result" || echo "0")
has_eval_analysis_col=${has_eval_analysis_col:-0}
has_eval_grader_ids=$(sqlite3 chatbot.db "PRAGMA table_info(manasim_eval_definitions);" 2>/dev/null | grep -c "evaluation_grader_ids" || echo "0")
has_eval_grader_ids=${has_eval_grader_ids:-0}

echo "   调试: has_eval_analysis_col=$has_eval_analysis_col, has_eval_grader_ids=$has_eval_grader_ids"

# 检查两个字段是否都存在
if [ "$has_eval_analysis_col" -eq 0 ] || [ "$has_eval_grader_ids" -eq 0 ]; then
    # 分别添加缺失的字段
    if [ "$has_eval_analysis_col" -eq 0 ]; then
        echo "   添加 evaluation_analysis_result 等字段..."
        sqlite3 chatbot.db "ALTER TABLE manasim_eval_trials ADD COLUMN evaluation_analysis_result TEXT DEFAULT NULL;" 2>&1 || true
        sqlite3 chatbot.db "ALTER TABLE manasim_eval_trials ADD COLUMN evaluation_outcome_result TEXT DEFAULT NULL;" 2>&1 || true
        sqlite3 chatbot.db "ALTER TABLE manasim_eval_trials ADD COLUMN evaluation_status TEXT DEFAULT NULL;" 2>&1 || true
        sqlite3 chatbot.db "ALTER TABLE manasim_eval_trials ADD COLUMN evaluation_error TEXT DEFAULT NULL;" 2>&1 || true
    fi
    if [ "$has_eval_grader_ids" -eq 0 ]; then
        echo "   添加 evaluation_grader_ids 字段..."
        sqlite3 chatbot.db "ALTER TABLE manasim_eval_definitions ADD COLUMN evaluation_grader_ids TEXT DEFAULT NULL;" 2>&1 || true
    fi
    echo "   ✅ 完成"
else
    echo "   ⏭️ 已执行过，跳过"
fi

# 🔥 最终验证
final_check=$(sqlite3 chatbot.db "PRAGMA table_info(manasim_eval_definitions);" 2>/dev/null | grep -c "evaluation_grader_ids" || echo "0")
if [ "$final_check" -eq 0 ]; then
    echo "   ❌ 警告: evaluation_grader_ids 字段仍然不存在！强制添加..."
    sqlite3 chatbot.db "ALTER TABLE manasim_eval_definitions ADD COLUMN evaluation_grader_ids TEXT DEFAULT NULL;" 2>&1
    echo "   结果: $(sqlite3 chatbot.db "PRAGMA table_info(manasim_eval_definitions);" 2>/dev/null | grep evaluation_grader_ids)"
fi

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

echo ""
echo "🎉 迁移脚本执行完毕！"
echo ""
echo "现在可以重启后端: cd .. && npm run dev"
