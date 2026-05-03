#!/bin/bash

# 获取本机局域网 IP
get_local_ip() {
    # macOS
    if [[ "$OSTYPE" == "darwin"* ]]; then
        ipconfig getifaddr en0 2>/dev/null || ipconfig getifaddr en1 2>/dev/null
    # Linux
    else
        hostname -I | awk '{print $1}'
    fi
}

LOCAL_IP=$(get_local_ip)

if [ -z "$LOCAL_IP" ]; then
    echo "❌ 无法获取本机 IP，请手动检查网络连接"
    exit 1
fi

echo ""
echo "============================================"
echo "🌐 局域网分享模式启动"
echo "============================================"
echo ""
echo "📱 同事访问地址: http://${LOCAL_IP}:4000"
echo ""
echo "============================================"
echo ""

# 启动后端（后台运行）
cd backend
npm run dev &
BACKEND_PID=$!
cd ..

# 等后端启动
sleep 3

# 启动前端（监听所有接口，API 指向本机 IP）
cd frontend
HOST=0.0.0.0 PORT=4000 REACT_APP_API_URL=http://${LOCAL_IP}:4001 REACT_APP_API_BASE_URL=http://${LOCAL_IP}:4001/api npm start &
FRONTEND_PID=$!
cd ..

echo ""
echo "🚀 服务已启动！"
echo ""
echo "   前端: http://${LOCAL_IP}:4000"
echo "   后端: http://${LOCAL_IP}:4001"
echo ""
echo "按 Ctrl+C 停止所有服务"
echo ""

# 捕获 Ctrl+C，停止所有服务
trap "kill $BACKEND_PID $FRONTEND_PID 2>/dev/null; echo '👋 已停止所有服务'; exit 0" SIGINT SIGTERM

# 等待
wait

