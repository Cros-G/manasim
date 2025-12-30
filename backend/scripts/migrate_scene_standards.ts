/**
 * 场景评估标准数据迁移脚本
 * 
 * 功能：
 * 1. 扫描所有场景的 evaluation_standard JSON字段
 * 2. 为每个有配置的场景创建数据库中的评估标准记录
 * 3. 复制sections和scoring_points到对应表
 * 4. 更新场景的 evaluation_standard_id 字段
 * 5. 标记为场景专属标准（is_scene_specific=1）
 * 
 * 特性：
 * - 幂等性：可重复执行，跳过已迁移的场景
 * - 完整日志：记录所有操作和错误
 * - 回滚安全：保留原JSON字段作为备份
 */

import { db } from '../src/models/database';
import { nanoid } from 'nanoid';

interface Scene {
  id: string;
  name: string;
  evaluation_standard: string | null;
  evaluation_standard_id: string | null;
}

interface EvaluationStandard {
  standard_id: string;
  standard_name: string;
  sections: EvaluationSection[];
}

interface EvaluationSection {
  section_id: string;
  section_name: string;
  section_type: string;
  section_weight: number;
  order_index: number;
  referenced_messages?: string[];
  evaluation_mode?: string;
  referenced_objections?: string[];
  scoring_points: ScoringPoint[];
}

interface ScoringPoint {
  point_id: string;
  point_name: string;
  point_description?: string;
  point_weight: number;
  order_index: number;
}

interface MigrationReport {
  totalScenes: number;
  scenesWithStandards: number;
  scenesAlreadyMigrated: number;
  scenesSuccessfullyMigrated: number;
  scenesFailed: number;
  errors: Array<{ sceneId: string; sceneName: string; error: string }>;
}

class SceneStandardMigration {
  private report: MigrationReport = {
    totalScenes: 0,
    scenesWithStandards: 0,
    scenesAlreadyMigrated: 0,
    scenesSuccessfullyMigrated: 0,
    scenesFailed: 0,
    errors: []
  };

  /**
   * 执行迁移
   */
  async migrate(): Promise<void> {
    console.log('\n🚀 [迁移] 开始场景评估标准数据迁移...\n');

    try {
      // 1. 加载所有场景
      const scenes = await this.loadScenes();
      this.report.totalScenes = scenes.length;
      console.log(`📊 [迁移] 找到 ${scenes.length} 个场景`);

      // 2. 过滤需要迁移的场景
      const scenesToMigrate = scenes.filter(scene => {
        // 已经有 evaluation_standard_id，说明已迁移
        if (scene.evaluation_standard_id) {
          this.report.scenesAlreadyMigrated++;
          return false;
        }
        // 没有 evaluation_standard JSON，无需迁移
        if (!scene.evaluation_standard) {
          return false;
        }
        this.report.scenesWithStandards++;
        return true;
      });

      console.log(`✅ [迁移] 已迁移场景: ${this.report.scenesAlreadyMigrated} 个`);
      console.log(`📋 [迁移] 需要迁移场景: ${scenesToMigrate.length} 个\n`);

      // 3. 逐个迁移场景
      for (const scene of scenesToMigrate) {
        try {
          await this.migrateScene(scene);
          this.report.scenesSuccessfullyMigrated++;
        } catch (error: any) {
          this.report.scenesFailed++;
          this.report.errors.push({
            sceneId: scene.id,
            sceneName: scene.name,
            error: error.message || String(error)
          });
          console.error(`❌ [迁移] 场景 "${scene.name}" (${scene.id}) 迁移失败:`, error.message);
        }
      }

      // 4. 输出报告
      this.printReport();

    } catch (error) {
      console.error('\n💥 [迁移] 迁移过程中发生致命错误:', error);
      throw error;
    }
  }

  /**
   * 加载所有场景
   */
  private async loadScenes(): Promise<Scene[]> {
    const scenes = await db.all<Scene>(
      'SELECT id, name, evaluation_standard, evaluation_standard_id FROM scenes'
    );
    return scenes;
  }

  /**
   * 迁移单个场景
   */
  private async migrateScene(scene: Scene): Promise<void> {
    console.log(`\n📦 [迁移] 开始迁移场景: "${scene.name}" (${scene.id})`);

    // 1. 解析 JSON
    let standard: EvaluationStandard;
    try {
      standard = JSON.parse(scene.evaluation_standard!);
    } catch (error) {
      throw new Error(`JSON解析失败: ${error}`);
    }

    if (!standard.sections || standard.sections.length === 0) {
      console.log(`⚠️  [迁移] 场景 "${scene.name}" 的评估标准无环节，跳过迁移`);
      return;
    }

    // 2. 创建评估标准记录
    const standardId = `std_scene_${nanoid(10)}`;
    const standardName = standard.standard_name || `${scene.name} - 专属评估标准`;
    
    await db.run(
      `INSERT INTO evaluation_standards (
        id, name, description, is_active, created_at, updated_at,
        is_scene_specific, scene_id
      ) VALUES (?, ?, ?, 0, datetime('now'), datetime('now'), 1, ?)`,
      [standardId, standardName, `场景「${scene.name}」的专属评估标准（自动迁移）`, scene.id]
    );

    console.log(`   ✅ 创建评估标准: ${standardName} (${standardId})`);

    // 3. 创建环节和评分点
    for (const section of standard.sections) {
      await this.migrateSection(standardId, section);
    }

    // 4. 更新场景的 evaluation_standard_id
    await db.run(
      'UPDATE scenes SET evaluation_standard_id = ?, evaluation_standard_is_scene_specific = 1 WHERE id = ?',
      [standardId, scene.id]
    );

    console.log(`   ✅ 更新场景 evaluation_standard_id: ${standardId}`);
    console.log(`✅ [迁移] 场景 "${scene.name}" 迁移完成`);
  }

  /**
   * 迁移环节和评分点
   */
  private async migrateSection(standardId: string, section: EvaluationSection): Promise<void> {
    const sectionId = `sec_scene_${nanoid(10)}`;

    // 处理可选字段
    const referencedMessages = section.referenced_messages ? JSON.stringify(section.referenced_messages) : null;
    const referencedObjections = section.referenced_objections ? JSON.stringify(section.referenced_objections) : null;

    await db.run(
      `INSERT INTO evaluation_sections (
        id, standard_id, section_name, section_type, section_weight, order_index,
        referenced_messages, evaluation_mode, referenced_objections, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))`,
      [
        sectionId,
        standardId,
        section.section_name,
        section.section_type,
        section.section_weight,
        section.order_index,
        referencedMessages,
        section.evaluation_mode || null,
        referencedObjections
      ]
    );

    console.log(`   ├─ 创建环节: ${section.section_name} (${section.section_type})`);

    // 创建评分点
    if (section.scoring_points && section.scoring_points.length > 0) {
      for (const point of section.scoring_points) {
        await this.migrateScoringPoint(sectionId, point);
      }
    }
  }

  /**
   * 迁移评分点
   */
  private async migrateScoringPoint(sectionId: string, point: ScoringPoint): Promise<void> {
    const pointId = `point_scene_${nanoid(10)}`;

    await db.run(
      `INSERT INTO evaluation_scoring_points (
        id, section_id, point_name, point_description, point_weight, order_index,
        created_at
      ) VALUES (?, ?, ?, ?, ?, ?, datetime('now'))`,
      [
        pointId,
        sectionId,
        point.point_name,
        point.point_description || '',
        point.point_weight,
        point.order_index
      ]
    );

    console.log(`   │  ├─ 创建评分点: ${point.point_name}`);
  }

  /**
   * 打印迁移报告
   */
  private printReport(): void {
    console.log('\n' + '='.repeat(80));
    console.log('📊 [迁移报告] 场景评估标准数据迁移完成');
    console.log('='.repeat(80));
    console.log(`总场景数:           ${this.report.totalScenes}`);
    console.log(`有评估标准的场景:   ${this.report.scenesWithStandards}`);
    console.log(`已迁移场景:         ${this.report.scenesAlreadyMigrated}`);
    console.log(`成功迁移场景:       ${this.report.scenesSuccessfullyMigrated}`);
    console.log(`失败场景:           ${this.report.scenesFailed}`);

    if (this.report.errors.length > 0) {
      console.log('\n❌ 迁移失败的场景:');
      this.report.errors.forEach((error, index) => {
        console.log(`  ${index + 1}. 场景: "${error.sceneName}" (${error.sceneId})`);
        console.log(`     错误: ${error.error}`);
      });
    }

    console.log('\n' + '='.repeat(80) + '\n');
  }
}

// 执行迁移
async function main() {
  const migration = new SceneStandardMigration();
  try {
    await migration.migrate();
    console.log('✅ 迁移脚本执行成功');
    process.exit(0);
  } catch (error) {
    console.error('❌ 迁移脚本执行失败:', error);
    process.exit(1);
  }
}

main();

