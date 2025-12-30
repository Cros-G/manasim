#!/bin/bash

# 评估系统V2验证脚本

echo "=========================================="
echo "评估系统 V2 - 数据库验证"
echo "=========================================="
echo ""

DB_PATH="backend/database/chatbot.db"

echo "📊 检查评估标准..."
sqlite3 $DB_PATH "SELECT '✅ ' || name || ' (激活: ' || is_active || ')' FROM evaluation_standards WHERE id = 'eval_std_medical_sales_v2';"
echo ""

echo "📋 检查环节 (应该是5个)..."
sqlite3 $DB_PATH "SELECT '  ' || order_index || '. ' || section_name || ' (' || CAST(section_weight * 100 AS INT) || '%) - ' || section_type FROM evaluation_sections WHERE standard_id = 'eval_std_medical_sales_v2' ORDER BY order_index;"
echo ""

echo "🎯 检查评分要点数量..."
sqlite3 $DB_PATH "SELECT '  环节: ' || es.section_name || ' - 要点数: ' || COUNT(esp.id) || ' (权重和: ' || SUM(esp.point_weight) || ')' FROM evaluation_sections es LEFT JOIN evaluation_scoring_points esp ON es.id = esp.section_id WHERE es.standard_id = 'eval_std_medical_sales_v2' GROUP BY es.id ORDER BY es.order_index;"
echo ""

echo "💬 检查评估提示词 (应该是3个)..."
sqlite3 $DB_PATH "SELECT '✅ ' || name FROM prompts WHERE id LIKE '%_v2' AND category = 'evaluation';"
echo ""

echo "=========================================="
echo "📊 统计摘要"
echo "=========================================="
sqlite3 $DB_PATH "SELECT '标准数: ' || COUNT(*) FROM evaluation_standards WHERE id = 'eval_std_medical_sales_v2';"
sqlite3 $DB_PATH "SELECT '环节数: ' || COUNT(*) FROM evaluation_sections WHERE standard_id = 'eval_std_medical_sales_v2';"
sqlite3 $DB_PATH "SELECT '要点数: ' || COUNT(*) FROM evaluation_scoring_points WHERE section_id IN (SELECT id FROM evaluation_sections WHERE standard_id = 'eval_std_medical_sales_v2');"
sqlite3 $DB_PATH "SELECT '提示词数: ' || COUNT(*) FROM prompts WHERE id LIKE '%_v2' AND category = 'evaluation';"
echo ""

echo "=========================================="
echo "✅ 验证完成！"
echo "=========================================="
echo ""
echo "下一步："
echo "1. 重启Backend (如果还没重启)"
echo "2. 刷新Frontend页面"
echo "3. 进入'后台页 - 评估标准管理'"
echo "4. 应该能看到'医药销售评估标准V2'"
echo ""







