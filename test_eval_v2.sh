#!/bin/bash

# 测试评估V2 API

CONVERSATION_ID="358a1855-4347-422d-b5e9-753a46d6a368"

echo "========================================="
echo "测试评估V2 API"
echo "========================================="
echo ""
echo "对话ID: $CONVERSATION_ID"
echo ""

# 调用V2评估API
echo "正在调用评估V2 API..."
curl -X POST http://localhost:3001/api/evaluations/create-v2 \
  -H "Content-Type: application/json" \
  -d "{\"conversationId\": \"$CONVERSATION_ID\"}" \
  2>/dev/null | jq '.'

echo ""
echo "========================================="
echo "测试完成"
echo "========================================="


