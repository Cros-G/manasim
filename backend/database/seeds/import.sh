#!/bin/bash
# 导入种子数据到数据库
# 用法: ./import.sh

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
DB_PATH="${SCRIPT_DIR}/../chatbot.db"

echo "📦 开始导入种子数据..."
echo "数据库路径: $DB_PATH"

# 检查数据库是否存在
if [ ! -f "$DB_PATH" ]; then
    echo "⚠️  数据库不存在，将在首次启动后端时自动创建"
    echo "请先运行: cd backend && npm run dev"
    exit 1
fi

# 导入场景
echo "📝 导入场景数据..."
sqlite3 "$DB_PATH" < "${SCRIPT_DIR}/01_manasim_scenarios.sql" 2>/dev/null || true

# 导入陪练角色
echo "👤 导入陪练角色数据..."
sqlite3 "$DB_PATH" < "${SCRIPT_DIR}/02_manasim_partners.sql" 2>/dev/null || true

# 导入提示词
echo "💬 导入提示词数据..."
sqlite3 "$DB_PATH" < "${SCRIPT_DIR}/03_manasim_prompts.sql" 2>/dev/null || true

echo "✅ 种子数据导入完成！"
