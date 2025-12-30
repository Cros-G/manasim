#!/bin/bash

# 评估功能Backend测试脚本
# 测试新版评估标准的所有API端点

BASE_URL="http://localhost:3001/api"
echo "🧪 开始测试评估功能Backend..."
echo "================================"

# 颜色定义
GREEN='\033[0;32m'
RED='\033[0;31m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

# 测试计数器
PASS=0
FAIL=0

# 测试函数
test_api() {
    local name=$1
    local method=$2
    local url=$3
    local data=$4
    local expected_status=$5
    
    echo -e "\n${YELLOW}测试: $name${NC}"
    echo "请求: $method $url"
    
    if [ "$method" = "GET" ]; then
        response=$(curl -s -w "\n%{http_code}" "$url")
    else
        response=$(curl -s -w "\n%{http_code}" -X "$method" -H "Content-Type: application/json" -d "$data" "$url")
    fi
    
    status=$(echo "$response" | tail -n1)
    body=$(echo "$response" | sed '$d')
    
    if [ "$status" = "$expected_status" ]; then
        echo -e "${GREEN}✓ 通过${NC} (状态码: $status)"
        PASS=$((PASS + 1))
        echo "$body" | jq '.' 2>/dev/null || echo "$body"
    else
        echo -e "${RED}✗ 失败${NC} (期望: $expected_status, 实际: $status)"
        FAIL=$((FAIL + 1))
        echo "$body"
    fi
}

# ==================== 测试1：获取所有评估标准 ====================
test_api "获取所有评估标准" "GET" "$BASE_URL/evaluation-standards" "" "200"

# ==================== 测试2：获取激活的评估标准 ====================
test_api "获取激活的评估标准" "GET" "$BASE_URL/evaluation-standards/active" "" "200"

# ==================== 测试3：创建评估环节（需要先有标准ID） ====================
echo -e "\n${YELLOW}注意: 以下测试需要有效的标准ID，如果失败是正常的${NC}"

# 假设有一个标准ID（实际测试时需要替换）
STANDARD_ID="test-standard-id"

test_api "创建评估环节（开场）" "POST" "$BASE_URL/evaluation-standards/$STANDARD_ID/sections" '{
  "section_name": "开场",
  "section_type": "opening",
  "section_weight": 0.15,
  "order_index": 1
}' "201"

# ==================== 测试4：获取完整评估标准 ====================
test_api "获取完整评估标准" "GET" "$BASE_URL/evaluation-standards/$STANDARD_ID/complete" "" "200"

# ==================== 测试5：校验环节权重 ====================
test_api "校验环节权重" "GET" "$BASE_URL/evaluation-standards/$STANDARD_ID/validate-section-weights" "" "200"

# ==================== 测试总结 ====================
echo -e "\n================================"
echo -e "测试完成！"
echo -e "${GREEN}通过: $PASS${NC}"
echo -e "${RED}失败: $FAIL${NC}"
echo -e "总计: $((PASS + FAIL))"

if [ $FAIL -eq 0 ]; then
    echo -e "\n${GREEN}🎉 所有测试通过！${NC}"
    exit 0
else
    echo -e "\n${RED}⚠️  有测试失败，请检查${NC}"
    exit 1
fi







