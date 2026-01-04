#!/bin/bash

# ManaSim 一键更新脚本
# 使用方法: ./update.sh

set -e  # 遇到错误立即退出

echo "🔄 ManaSim 一键更新脚本"
echo "========================"

# 获取脚本所在目录
SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
cd "$SCRIPT_DIR"

# 1. 停止前后端服务
echo ""
echo "🛑 正在停止服务..."

# 查找并杀死后端进程 (端口 3001)
BACKEND_PID=$(lsof -ti:3001 2>/dev/null || true)
if [ -n "$BACKEND_PID" ]; then
    echo "   停止后端 (PID: $BACKEND_PID)..."
    kill -9 $BACKEND_PID 2>/dev/null || true
fi

# 查找并杀死前端进程 (端口 3000)
FRONTEND_PID=$(lsof -ti:3000 2>/dev/null || true)
if [ -n "$FRONTEND_PID" ]; then
    echo "   停止前端 (PID: $FRONTEND_PID)..."
    kill -9 $FRONTEND_PID 2>/dev/null || true
fi

# 额外：杀死可能残留的 node 进程
pkill -f "node.*chatbot-demo" 2>/dev/null || true

sleep 1
echo "✅ 服务已停止"

# 2. Git pull
echo ""
echo "📥 拉取最新代码..."
git pull --no-edit
echo "✅ 代码已更新"

# 3. 安装依赖（如果有更新）
echo ""
echo "📦 检查并安装依赖..."

cd "$SCRIPT_DIR/backend"
if [ package.json -nt node_modules/.package-lock.json ] 2>/dev/null || [ ! -d node_modules ]; then
    echo "   安装后端依赖..."
    npm install --legacy-peer-deps
else
    echo "   后端依赖无需更新"
fi

cd "$SCRIPT_DIR/frontend"
if [ package.json -nt node_modules/.package-lock.json ] 2>/dev/null || [ ! -d node_modules ]; then
    echo "   安装前端依赖..."
    npm install --legacy-peer-deps
else
    echo "   前端依赖无需更新"
fi

# 4. 运行数据库迁移
echo ""
echo "🗄️  运行数据库迁移..."
cd "$SCRIPT_DIR/backend/database"
if [ -f run_migrations.sh ]; then
    chmod +x run_migrations.sh
    ./run_migrations.sh || echo "   (迁移已是最新或跳过)"
fi

# 5. 启动服务
echo ""
echo "🚀 启动服务..."
cd "$SCRIPT_DIR"

# 使用 npm-run-all 或 concurrently 启动（如果有）
# 否则分别在后台启动
npm run dev &

echo ""
echo "========================"
echo "✅ 更新完成！"
echo ""
echo "📍 前端: http://localhost:3000"
echo "📍 后端: http://localhost:3001"
echo ""
echo "💡 提示: 按 Ctrl+C 可停止所有服务"

# 等待子进程
wait

