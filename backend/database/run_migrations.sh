#!/bin/bash
# 数据库迁移脚本
# 使用方法: cd backend/database && bash run_migrations.sh

echo "🔄 开始执行数据库迁移..."

# 检查 chatbot.db 是否存在
if [ ! -f "chatbot.db" ]; then
    echo "❌ 错误: 找不到 chatbot.db，请确保在 backend/database 目录下执行此脚本"
    exit 1
fi

# 执行迁移 050: 重命名 leader_role 为 hidden_info
echo "📦 执行迁移 050: 重命名 leader_role 为 hidden_info..."
sqlite3 chatbot.db < migrations/050_rename_leader_role_to_hidden_info.sql 2>&1
if [ $? -eq 0 ]; then
    echo "   ✅ 迁移 050 完成"
else
    echo "   ⚠️  迁移 050 可能已执行过或出现问题"
fi

# 执行迁移 051: 更新提示词中的变量
echo "📦 执行迁移 051: 更新提示词变量..."
sqlite3 chatbot.db < migrations/051_update_prompts_leader_role_to_hidden_info.sql 2>&1
if [ $? -eq 0 ]; then
    echo "   ✅ 迁移 051 完成"
else
    echo "   ⚠️  迁移 051 可能已执行过或出现问题"
fi

# 验证
echo ""
echo "🔍 验证迁移结果..."
result=$(sqlite3 chatbot.db ".schema manasim_partners" 2>/dev/null | grep -c "hidden_info")
if [ "$result" -gt 0 ]; then
    echo "✅ 迁移成功！manasim_partners 表已包含 hidden_info 字段"
else
    echo "❌ 迁移失败，请手动检查"
fi

echo ""
echo "🎉 迁移脚本执行完毕！"

