const sqlite3 = require('sqlite3').verbose();
const fs = require('fs');
const path = require('path');

// 导入数据库初始化
const { db } = require('../dist/models/database');

async function runMigration() {
  console.log('🚀 开始执行 V3 评估标准迁移...');
  
  try {
    // 读取迁移文件
    const migrationPath = path.join(__dirname, '../database/migrations/014_insert_evaluation_standard_v3.sql');
    const sql = fs.readFileSync(migrationPath, 'utf8');
    
    // 分割SQL语句（按分号分割，忽略注释）
    const statements = sql
      .split('\n')
      .filter(line => !line.trim().startsWith('--') && line.trim() !== '')
      .join('\n')
      .split(';')
      .map(stmt => stmt.trim())
      .filter(stmt => stmt.length > 0);
    
    console.log(`📝 找到 ${statements.length} 条SQL语句`);
    
    // 执行每条语句
    for (const statement of statements) {
      if (statement.trim()) {
        await db.run(statement);
      }
    }
    
    console.log('✅ V3 评估标准迁移执行成功！');
    
    // 验证插入结果
    const standard = await db.get(
      "SELECT * FROM evaluation_standards WHERE id = 'std_v3_graded_scoring'"
    );
    console.log('\n📊 评估标准信息：');
    console.log(`  - ID: ${standard.id}`);
    console.log(`  - 名称: ${standard.name}`);
    console.log(`  - 描述: ${standard.description}`);
    console.log(`  - 激活状态: ${standard.is_active ? '是' : '否'}`);
    
    const sections = await db.all(
      "SELECT * FROM evaluation_sections WHERE standard_id = 'std_v3_graded_scoring' ORDER BY order_index"
    );
    console.log(`\n📋 创建了 ${sections.length} 个评估环节：`);
    sections.forEach(sec => {
      console.log(`  ${sec.order_index}. ${sec.section_name} (权重: ${(sec.section_weight * 100).toFixed(0)}%)`);
    });
    
    const points = await db.all(
      `SELECT sp.*, es.section_name 
       FROM evaluation_scoring_points sp
       JOIN evaluation_sections es ON sp.section_id = es.id
       WHERE es.standard_id = 'std_v3_graded_scoring'
       ORDER BY es.order_index, sp.order_index`
    );
    console.log(`\n⭐ 创建了 ${points.length} 个评分要点：`);
    points.forEach(point => {
      console.log(`  - ${point.section_name}: ${point.point_name}`);
    });
    
    console.log('\n🎉 迁移完成！');
    process.exit(0);
    
  } catch (error) {
    console.error('❌ 迁移失败：', error);
    process.exit(1);
  }
}

// 等待数据库初始化完成后执行
setTimeout(runMigration, 1000);









