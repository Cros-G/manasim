/**
 * 执行详情组件 - 精准定位问题看板（v2）
 * 
 * 结构：
 * 1. 关键指标 - 平均分、Task通过率、Trial通过率
 * 2. 重灾区 - 场景×Sim排行、对话级Grader排行、节点级Grader排行
 * 3. 全景 - 全部 Task/Trial 详情
 */

import React, { useState, useMemo, useEffect, useRef, useCallback } from 'react';
import { 
  Card, Row, Col, Statistic, Table, Tag, Typography, 
  Space, Collapse, Modal, Descriptions, Spin, message, Divider, Tooltip, Popover, Badge,
  Progress, Tabs, Button, Alert, List, Empty, Dropdown, Select
} from 'antd';
import { 
  CheckCircleOutlined, 
  TrophyOutlined, PercentageOutlined,
  UserOutlined, RobotOutlined, InfoCircleOutlined,
  WarningOutlined, FireOutlined, ExclamationCircleOutlined,
  EyeOutlined, ClockCircleOutlined, ThunderboltOutlined,
  BulbOutlined, LoadingOutlined
} from '@ant-design/icons';
import { SettingOutlined } from '@ant-design/icons';
import { manasimEvalApi } from '../../services/manasimApi';
import type { 
  ManasimEvalRunWithTrials, 
  ManasimEvalTrialWithGrades,
  ManasimEvalTrialDetail,
  ManasimEvalTrialGrade,
  TrialMessage,
  DiagnosisResult
} from '../../types/manasimEval';

const { Text, Paragraph } = Typography;

interface RunDetailProps {
  run: ManasimEvalRunWithTrials;
}

// ============================================================================
// 🎯 关键指标计算
// ============================================================================

/**
 * 计算关键指标
 * - 平均分：所有评分的平均值
 * - Task通过率：Task下所有Trial的平均分都≥4 才算通过
 * - Trial通过率：Trial的平均分≥4 才算通过
 */
const calculateKeyMetrics = (trials: ManasimEvalTrialWithGrades[]) => {
  // 收集所有分数
  const allScores: number[] = [];
  for (const trial of trials) {
    for (const grade of trial.grades) {
      if (grade.score !== null) {
        allScores.push(grade.score);
      }
    }
  }

  // 总体平均分
  const overallAverage = allScores.length > 0 
    ? Math.round((allScores.reduce((a, b) => a + b, 0) / allScores.length) * 10) / 10 
    : 0;

  // Trial 通过率：Trial 平均分 ≥ 4
  const trialResults = trials.map(trial => {
    const scores = trial.grades.filter(g => g.score !== null).map(g => g.score as number);
    if (scores.length === 0) return { passed: false, avg: 0 };
    const avg = scores.reduce((a, b) => a + b, 0) / scores.length;
    return { passed: avg >= 4, avg };
  });
  const passedTrials = trialResults.filter(t => t.passed).length;
  const trialPassRate = trials.length > 0 
    ? Math.round((passedTrials / trials.length) * 100) 
    : 0;

  // Task 通过率：Task 下所有 Trial 的平均分都 ≥ 4
  const taskMap = new Map<string, number[]>();
  trials.forEach((trial, idx) => {
    const taskId = trial.task_id || 'unknown';
    if (!taskMap.has(taskId)) taskMap.set(taskId, []);
    taskMap.get(taskId)!.push(trialResults[idx].avg);
  });
  
  let passedTasks = 0;
  let totalTasks = 0;
  taskMap.forEach((avgScores) => {
    totalTasks++;
    // Task 通过：所有 Trial 的平均分都 ≥ 4
    if (avgScores.length > 0 && avgScores.every(avg => avg >= 4)) {
      passedTasks++;
    }
  });
  const taskPassRate = totalTasks > 0 
    ? Math.round((passedTasks / totalTasks) * 100) 
    : 0;

  return { 
    overallAverage, 
    taskPassRate, 
    trialPassRate,
    passedTasks,
    totalTasks,
    passedTrials,
    totalTrials: trials.length
  };
};

/**
 * 计算业务过程 LLM 成本指标
 * - 基于对话节点（Simulator、AI 下属、Intent Classifier 等）的调用
 * - 不包括 Grader 评估调用
 */
const calculateBusinessLLMCostMetrics = (trials: ManasimEvalTrialWithGrades[]) => {
  let totalCalls = 0;
  let totalPromptTokens = 0;
  let totalCompletionTokens = 0;
  let totalDurationMs = 0;

  for (const trial of trials) {
    // 使用后端返回的业务过程 LLM 调用汇总
    if (trial.llm_calls_summary) {
      totalCalls += trial.llm_calls_summary.totalCalls;
      totalPromptTokens += trial.llm_calls_summary.totalPromptTokens;
      totalCompletionTokens += trial.llm_calls_summary.totalCompletionTokens;
      totalDurationMs += trial.llm_calls_summary.totalDurationMs;
    }
  }

  const totalTokens = totalPromptTokens + totalCompletionTokens;
  const avgDurationMs = totalCalls > 0 ? Math.round(totalDurationMs / totalCalls) : 0;

  return {
    totalCalls,
    totalPromptTokens,
    totalCompletionTokens,
    totalTokens,
    totalDurationMs,
    avgDurationMs,
    totalDurationSec: Math.round(totalDurationMs / 1000 * 10) / 10
  };
};

// ============================================================================
// 🔥 重灾区数据计算
// ============================================================================

/**
 * 场景 × Simulator 均分排行（包含问题统计）
 */
const calculateScenarioSimRanking = (trials: ManasimEvalTrialWithGrades[]) => {
  const dataMap = new Map<string, { 
    scenario: string; 
    simulator: string; 
    scores: number[];
    taskId: string;
  }>();

  for (const trial of trials) {
    const key = `${trial.scenario_title || '未知场景'}|||${trial.simulator_name || '未知Simulator'}`;
    if (!dataMap.has(key)) {
      dataMap.set(key, {
        scenario: trial.scenario_title || '未知场景',
        simulator: trial.simulator_name || '未知Simulator',
        scores: [],
        taskId: trial.task_id || ''
      });
    }
    for (const grade of trial.grades) {
      if (grade.score !== null) {
        dataMap.get(key)!.scores.push(grade.score);
      }
    }
  }

  const ranking = Array.from(dataMap.values())
    .filter(d => d.scores.length > 0)
    .map(d => {
      const problemCount = d.scores.filter(s => s < 4).length;
      return {
        scenario: d.scenario,
        simulator: d.simulator,
        taskId: d.taskId,
        average: Math.round((d.scores.reduce((a, b) => a + b, 0) / d.scores.length) * 10) / 10,
        totalCount: d.scores.length,
        problemCount,
        problemRate: Math.round((problemCount / d.scores.length) * 100)
      };
    })
    .sort((a, b) => a.average - b.average);

  return ranking;
};

/**
 * 对话级/评估 Grader 均分排行（包含问题统计）
 * 返回每个 Grader 的均分，以及该 Grader 下的场景×Sim 详情
 */
const calculateDialogueGraderRanking = (trials: ManasimEvalTrialWithGrades[]) => {
  // Grader -> { 总分数[], 场景×Sim详情 }
  const graderMap = new Map<string, {
    scores: number[];
    scenarioSimDetails: Map<string, { scenario: string; simulator: string; scores: number[]; taskId: string }>;
  }>();

  for (const trial of trials) {
    for (const grade of trial.grades) {
      if (grade.score === null) continue;
      const graderName = grade.grader_name_snapshot;
      
      if (!graderMap.has(graderName)) {
        graderMap.set(graderName, { scores: [], scenarioSimDetails: new Map() });
      }
      
      const graderData = graderMap.get(graderName)!;
      graderData.scores.push(grade.score);
      
      // 场景×Sim 详情
      const ssKey = `${trial.scenario_title || '未知场景'}|||${trial.simulator_name || '未知Simulator'}`;
      if (!graderData.scenarioSimDetails.has(ssKey)) {
        graderData.scenarioSimDetails.set(ssKey, {
          scenario: trial.scenario_title || '未知场景',
          simulator: trial.simulator_name || '未知Simulator',
          scores: [],
          taskId: trial.task_id || ''
        });
      }
      graderData.scenarioSimDetails.get(ssKey)!.scores.push(grade.score);
    }
  }

  const ranking = Array.from(graderMap.entries())
    .filter(([, data]) => data.scores.length > 0)
    .map(([name, data]) => {
      const problemCount = data.scores.filter(s => s < 4).length;
      return {
        name,
        average: Math.round((data.scores.reduce((a, b) => a + b, 0) / data.scores.length) * 10) / 10,
        totalCount: data.scores.length,
        problemCount,
        problemRate: Math.round((problemCount / data.scores.length) * 100),
        details: Array.from(data.scenarioSimDetails.values())
          .filter(d => d.scores.length > 0)
          .map(d => {
            const detailProblemCount = d.scores.filter(s => s < 4).length;
            return {
              scenario: d.scenario,
              simulator: d.simulator,
              taskId: d.taskId,
              average: Math.round((d.scores.reduce((a, b) => a + b, 0) / d.scores.length) * 10) / 10,
              totalCount: d.scores.length,
              problemCount: detailProblemCount,
              problemRate: Math.round((detailProblemCount / d.scores.length) * 100)
            };
          })
          .sort((a, b) => a.average - b.average)
      };
    })
    .sort((a, b) => a.average - b.average);

  return ranking;
};

/**
 * 节点级 Grader 均分排行（仅显示有低分的 Grader，但均分按全部分数计算）
 */
const calculateNodeGraderRanking = (trials: ManasimEvalTrialWithGrades[]) => {
  // Grader -> { 所有分数[], 低分详情 }
  const graderMap = new Map<string, {
    allScores: number[];
    trialDetails: Array<{
      trialId: string;
      trialNumber: number;
      scenario: string;
      simulator: string;
      taskId: string;
      turnNumber: number;
      nodeType: string;
      score: number;
      reason: string;
    }>;
  }>();

  for (const trial of trials) {
    if (!trial.node_grades) continue;
    for (const ng of trial.node_grades) {
      if (ng.score === null) continue;
      const name = ng.grader_name_snapshot || '未知Grader';
      
      if (!graderMap.has(name)) {
        graderMap.set(name, { allScores: [], trialDetails: [] });
      }
      
      const graderData = graderMap.get(name)!;
      graderData.allScores.push(ng.score);
      
      // 🔥 只保存低分（< 4）的问题节点详情
      if (ng.score < 4) {
        graderData.trialDetails.push({
          trialId: trial.id,
          trialNumber: trial.trial_number,
          scenario: trial.scenario_title || '未知场景',
          simulator: trial.simulator_name || '未知Simulator',
          taskId: trial.task_id || '',
          turnNumber: ng.turn_number || 0,
          nodeType: ng.node_type || '',
          score: ng.score,
          reason: ng.reason || ''
        });
      }
    }
  }

  const ranking = Array.from(graderMap.entries())
    .filter(([, data]) => data.trialDetails.length > 0)  // 只保留有低分的 Grader
    .map(([name, data]) => {
      const problemCount = data.trialDetails.length;
      return {
        name,
        // 🔥 总体均分（所有分数）
        average: Math.round((data.allScores.reduce((a, b) => a + b, 0) / data.allScores.length) * 10) / 10,
        problemCount,
        totalCount: data.allScores.length,
        problemRate: Math.round((problemCount / data.allScores.length) * 100),
        // 详情按分数升序排列（低分优先）
        details: data.trialDetails.sort((a, b) => a.score - b.score)
      };
    })
    .sort((a, b) => a.average - b.average);  // 按总体均分升序

  return ranking;
};

// ============================================================================
// 旧版兼容：保留原有计算函数供其他地方使用
// ============================================================================

const calculateStats = (trials: ManasimEvalTrialWithGrades[]) => {
  const graderScores: Record<string, number[]> = {};
  const allScores: number[] = [];

  for (const trial of trials) {
    for (const grade of trial.grades) {
      if (grade.score !== null) {
        const graderName = grade.grader_name_snapshot;
        if (!graderScores[graderName]) {
          graderScores[graderName] = [];
        }
        graderScores[graderName].push(grade.score);
        allScores.push(grade.score);
      }
    }
  }

  const graderStats: Record<string, { average: number; min: number; max: number; count: number }> = {};
  for (const [name, scores] of Object.entries(graderScores)) {
    const sum = scores.reduce((a, b) => a + b, 0);
    graderStats[name] = {
      average: Math.round((sum / scores.length) * 10) / 10,
      min: Math.min(...scores),
      max: Math.max(...scores),
      count: scores.length
    };
  }

  const overallSum = allScores.reduce((a, b) => a + b, 0);
  const overallAverage = allScores.length > 0 
    ? Math.round((overallSum / allScores.length) * 10) / 10 
    : 0;
  const passCount = allScores.filter(s => s >= 4).length;
  const passRate = allScores.length > 0 
    ? Math.round((passCount / allScores.length) * 100) 
    : 0;

  const problemTrials = trials.filter(trial => {
    const scores = trial.grades.filter(g => g.score !== null).map(g => g.score as number);
    if (scores.length === 0) return false;
    const avg = scores.reduce((a, b) => a + b, 0) / scores.length;
    return avg < 4;
  });

  return { graderStats, overallAverage, passRate, problemTrialCount: problemTrials.length };
};

// 计算问题分析数据
const calculateProblemAnalysis = (trials: ManasimEvalTrialWithGrades[]) => {
  // 按 Grader 聚合分数
  const graderAverages: Array<{ name: string; average: number; count: number }> = [];
  const graderScores: Record<string, number[]> = {};
  
  for (const trial of trials) {
    for (const grade of trial.grades) {
      if (grade.score !== null) {
        const name = grade.grader_name_snapshot;
        if (!graderScores[name]) graderScores[name] = [];
        graderScores[name].push(grade.score);
      }
    }
  }
  
  for (const [name, scores] of Object.entries(graderScores)) {
    const avg = scores.reduce((a, b) => a + b, 0) / scores.length;
    graderAverages.push({ name, average: Math.round(avg * 10) / 10, count: scores.length });
  }
  graderAverages.sort((a, b) => a.average - b.average);

  // 按场景+Simulator 聚合分数
  const taskAverages: Array<{ scenario: string; simulator: string; average: number; count: number }> = [];
  const taskScores: Record<string, { scores: number[]; scenario: string; simulator: string }> = {};
  
  for (const trial of trials) {
    const key = `${trial.scenario_title || '未知场景'}-${trial.simulator_name || '未知Simulator'}`;
    if (!taskScores[key]) {
      taskScores[key] = { 
        scores: [], 
        scenario: trial.scenario_title || '未知场景',
        simulator: trial.simulator_name || '未知Simulator'
      };
    }
    for (const grade of trial.grades) {
      if (grade.score !== null) {
        taskScores[key].scores.push(grade.score);
      }
    }
  }
  
  for (const [, data] of Object.entries(taskScores)) {
    if (data.scores.length > 0) {
      const avg = data.scores.reduce((a, b) => a + b, 0) / data.scores.length;
      taskAverages.push({ 
        scenario: data.scenario, 
        simulator: data.simulator, 
        average: Math.round(avg * 10) / 10,
        count: data.scores.length
      });
    }
  }
  taskAverages.sort((a, b) => a.average - b.average);

  return { graderAverages, taskAverages };
};

// 获取问题 Trial 列表（按严重程度排序）
const getProblemTrials = (trials: ManasimEvalTrialWithGrades[]) => {
  const trialsWithAvg = trials.map(trial => {
    const scores = trial.grades.filter(g => g.score !== null).map(g => g.score as number);
    const avg = scores.length > 0 ? scores.reduce((a, b) => a + b, 0) / scores.length : 0;
    // 获取低分评分（< 4分）
    const lowScoreGrades = trial.grades.filter(g => g.score !== null && g.score < 4);
    return { trial, avg, lowScoreGrades };
  });
  
  // 只返回有问题的 Trial（平均分 < 4）
  return trialsWithAvg
    .filter(t => t.avg < 4 && t.avg > 0)
    .sort((a, b) => a.avg - b.avg);
};

// 🔥 生成按 Task 分组的热力图数据（只包含对话级评分）
const generateHeatmapDataByTask = (trials: ManasimEvalTrialWithGrades[]) => {
  // 按 task_id 分组
  const taskMap = new Map<string, {
    taskId: string;
    taskName: string;
    scenario: string;
    simulator: string;
    trials: ManasimEvalTrialWithGrades[];
  }>();

  for (const trial of trials) {
    const taskId = trial.task_id || 'unknown';
    if (!taskMap.has(taskId)) {
      taskMap.set(taskId, {
        taskId,
        taskName: `${trial.scenario_title || '未知场景'} × ${trial.simulator_name || '未知Simulator'}`,
        scenario: trial.scenario_title || '未知场景',
        simulator: trial.simulator_name || '未知Simulator',
        trials: []
      });
    }
    taskMap.get(taskId)!.trials.push(trial);
  }

  // 为每个 Task 生成热力图数据
  const taskGroups = Array.from(taskMap.values()).map(taskData => {
    // 获取该 Task 的所有对话级 Grader 名称（排除 evaluation 和 llm_node）
    const taskGraders = new Set<string>();
    taskData.trials.forEach(t => t.grades.forEach(g => {
      // 🔥 只包含对话级评分（grader_type === 'conversation' 或为空/undefined）
      if (g.grader_name_snapshot && (!g.grader_type || g.grader_type === 'conversation')) {
        taskGraders.add(g.grader_name_snapshot);
      }
    }));
    const graderList = Array.from(taskGraders);

    // 构建热力图行数据
    const rows = taskData.trials.map(trial => {
      const scores: Record<string, number | null> = {};
      graderList.forEach(g => { scores[g] = null; });
      
      // 🔥 只统计对话级评分
      trial.grades.filter(g => !g.grader_type || g.grader_type === 'conversation').forEach(grade => {
        if (grade.grader_name_snapshot) {
          scores[grade.grader_name_snapshot] = grade.score;
        }
      });
      
      // 计算该 Trial 的平均分（只计算对话级）
      const validScores = Object.values(scores).filter(s => s !== null) as number[];
      const avg = validScores.length > 0 
        ? Math.round((validScores.reduce((a, b) => a + b, 0) / validScores.length) * 10) / 10 
        : null;
      
      // 🔥 使用业务过程 LLM 调用汇总（来自后端）
      const llmSummary = trial.llm_calls_summary;
      
      return {
        key: trial.id,
        trialId: trial.id,
        trialLabel: `Trial #${trial.trial_number}`,
        status: trial.status,
        currentTurn: trial.current_turn,
        maxTurns: trial.max_turns,
        // 🔥 业务过程 LLM 成本
        promptTokens: llmSummary?.totalPromptTokens || 0,
        completionTokens: llmSummary?.totalCompletionTokens || 0,
        totalTokens: (llmSummary?.totalPromptTokens || 0) + (llmSummary?.totalCompletionTokens || 0),
        durationMs: llmSummary?.totalDurationMs || 0,
        llmCalls: llmSummary?.totalCalls || 0,
        ...scores,
        average: avg
      };
    });

    return {
      ...taskData,
      graderList,
      rows
    };
  });

  return { taskGroups };
};

// 🆕 生成评估级评分热力图数据
const generateEvaluationHeatmapData = (trials: ManasimEvalTrialWithGrades[]) => {
  // 获取所有评估级 Grader 名称
  const allEvalGraders = new Set<string>();
  trials.forEach(t => {
    t.grades.forEach(g => {
      if (g.grader_type === 'evaluation' && g.grader_name_snapshot) {
        allEvalGraders.add(g.grader_name_snapshot);
      }
    });
  });
  const graderList = Array.from(allEvalGraders);

  if (graderList.length === 0) {
    return { graderList: [], rows: [], hasData: false, totalTrials: 0 };
  }

  // 按 Task 分组（评估级评分是每个 Trial 一份）
  const taskMap = new Map<string, {
    taskId: string;
    scenario: string;
    simulator: string;
    trials: ManasimEvalTrialWithGrades[];
  }>();

  for (const trial of trials) {
    const taskId = trial.task_id || 'unknown';
    if (!taskMap.has(taskId)) {
      taskMap.set(taskId, {
        taskId,
        scenario: trial.scenario_title || '未知场景',
        simulator: trial.simulator_name || '未知Simulator',
        trials: []
      });
    }
    taskMap.get(taskId)!.trials.push(trial);
  }

  // 构建行数据
  const rows: Array<{
    key: string;
    trialId: string;
    trialLabel: string;
    taskLabel: string;
    scenario: string;
    simulator: string;
    evaluationStatus: string | null;
    evaluationError: string | null;
    average: number | null;
    [graderName: string]: string | number | null;
  }> = [];

  for (const taskData of Array.from(taskMap.values())) {
    for (const trial of taskData.trials) {
      const scores: Record<string, number | null> = {};
      graderList.forEach(g => { scores[g] = null; });
      
      // 只统计评估级评分
      trial.grades.filter(g => g.grader_type === 'evaluation').forEach(grade => {
        if (grade.grader_name_snapshot) {
          scores[grade.grader_name_snapshot] = grade.score;
        }
      });
      
      // 计算平均分
      const validScores = Object.values(scores).filter(s => s !== null) as number[];
      const avg = validScores.length > 0 
        ? Math.round((validScores.reduce((a, b) => a + b, 0) / validScores.length) * 10) / 10 
        : null;

      rows.push({
        key: trial.id,
        trialId: trial.id,
        trialLabel: `Trial #${trial.trial_number}`,
        taskLabel: `${taskData.scenario} × ${taskData.simulator}`,
        scenario: taskData.scenario,
        simulator: taskData.simulator,
        evaluationStatus: trial.evaluation_status || null,
        evaluationError: trial.evaluation_error || null,
        average: avg,
        ...scores
      });
    }
  }

  return { 
    graderList, 
    rows, 
    hasData: rows.length > 0 && graderList.length > 0,
    totalTrials: rows.length
  };
};

// 🔥 生成节点级问题热力图数据（只展示有问题的：分数 < 4）
const generateNodeHeatmapData = (trials: ManasimEvalTrialWithGrades[]) => {
  // 获取所有节点级 Grader 名称
  const allNodeGraders = new Set<string>();
  trials.forEach(t => {
    t.node_grades?.forEach(ng => {
      if (ng.grader_name_snapshot) allNodeGraders.add(ng.grader_name_snapshot);
    });
  });
  const graderList = Array.from(allNodeGraders);

  if (graderList.length === 0) {
    return { graderList: [], rows: [], hasData: false, problemCount: 0 };
  }

  // 构建节点级热力图行数据（只保留有问题的：任意评分 < 4）
  const rows: Array<{
    key: string;
    trialId: string;
    trialLabel: string;
    turnNumber: number;
    nodeType: string;
    minScore: number;
    reason: string;
    [graderName: string]: string | number | null;
  }> = [];

  let problemCount = 0;

  for (const trial of trials) {
    if (!trial.node_grades || trial.node_grades.length === 0) continue;

    // 按轮次和节点类型分组
    const nodeGradeMap: Record<string, Record<string, { score: number | null; reason: string | null }>> = {};
    
    for (const ng of trial.node_grades) {
      const key = `${ng.turn_number}-${ng.node_type}`;
      if (!nodeGradeMap[key]) {
        nodeGradeMap[key] = {};
      }
      if (ng.grader_name_snapshot) {
        nodeGradeMap[key][ng.grader_name_snapshot] = { score: ng.score, reason: ng.reason };
      }
    }

    for (const [key, grades] of Object.entries(nodeGradeMap)) {
      const [turnStr, ...nodeTypeParts] = key.split('-');
      const turnNumber = parseInt(turnStr, 10);
      const nodeType = nodeTypeParts.join('-');
      
      const scores: Record<string, number | null> = {};
      graderList.forEach(g => { scores[g] = null; });
      
      let minScore = 5;
      let problemReason = '';
      
      for (const [graderName, data] of Object.entries(grades)) {
        scores[graderName] = data.score;
        if (data.score !== null && data.score < minScore) {
          minScore = data.score;
          problemReason = data.reason || '';
        }
      }
      
      // 🔥 只保留有问题的行（最低分 < 4）
      if (minScore < 4) {
        problemCount++;
        rows.push({
          key: `${trial.id}-${key}`,
          trialId: trial.id,
          trialLabel: `${trial.scenario_title?.slice(0, 6) || 'Task'}-T${trial.trial_number}`,
          turnNumber,
          nodeType: nodeType.replace(/-en$|-zh$/, '').replace(/^prompt-|^manasim-prompt-/, ''),
          minScore,
          reason: problemReason,
          ...scores
        });
      }
    }
  }

  // 按严重程度排序（分数低的排前面）
  rows.sort((a, b) => {
    if (a.minScore !== b.minScore) return a.minScore - b.minScore;
    if (a.trialId !== b.trialId) return a.trialId.localeCompare(b.trialId);
    return a.turnNumber - b.turnNumber;
  });

  return { graderList, rows, hasData: rows.length > 0, problemCount };
};

// 按 Task 分组 Trials
const groupTrialsByTask = (trials: ManasimEvalTrialWithGrades[]) => {
  const groups: Record<string, ManasimEvalTrialWithGrades[]> = {};
  for (const trial of trials) {
    const key = trial.task_id;
    if (!groups[key]) {
      groups[key] = [];
    }
    groups[key].push(trial);
  }
  return groups;
};

const RunDetail: React.FC<RunDetailProps> = ({ run }) => {
  const [selectedTrial, setSelectedTrial] = useState<ManasimEvalTrialDetail | null>(null);
  const [trialModalVisible, setTrialModalVisible] = useState(false);
  const [loadingTrial, setLoadingTrial] = useState(false);

  // 🔥 智能诊断相关状态
  const [diagnosisResult, setDiagnosisResult] = useState<DiagnosisResult | null>(null);
  const [diagnosisModalVisible, setDiagnosisModalVisible] = useState(false);
  const [diagnosingGradeId, setDiagnosingGradeId] = useState<string | null>(null);
  const [diagnosisHistory, setDiagnosisHistory] = useState<DiagnosisResult[]>([]);
  const [loadingHistory, setLoadingHistory] = useState(false);
  // 🆕 诊断器相关状态
  const [diagnosers, setDiagnosers] = useState<{ id: string; name: string; diagnoser_type: string }[]>([]);
  const [diagnosingKey, setDiagnosingKey] = useState<string | null>(null);
  
  // 🆕 场景筛选状态
  const [selectedScenario, setSelectedScenario] = useState<string | null>(null);

  // 🆕 加载诊断器列表
  useEffect(() => {
    const loadDiagnosers = async () => {
      try {
        const response = await manasimEvalApi.diagnosers.getActive();
        if (response.data.success) {
          setDiagnosers(response.data.data);
        }
      } catch (error) {
        console.error('加载诊断器失败:', error);
      }
    };
    loadDiagnosers();
  }, []);

  // 🔥 加载历史诊断报告
  const loadDiagnosisHistory = async (trialId: string) => {
    setLoadingHistory(true);
    try {
      const response = await manasimEvalApi.diagnosis.getByTrialId(trialId);
      if (response.data.success) {
        setDiagnosisHistory(response.data.data);
      }
    } catch (error) {
      console.error('加载历史诊断失败:', error);
    } finally {
      setLoadingHistory(false);
    }
  };

  // 🔥 智能诊断处理函数（旧版兼容）
  const handleDiagnose = async (trialId: string, gradeId: string) => {
    setDiagnosingGradeId(gradeId);
    try {
      message.loading({ content: '正在进行智能诊断...', key: 'diagnosis', duration: 0 });
      const response = await manasimEvalApi.diagnosis.diagnose(trialId, gradeId);
      if (response.data.success) {
        setDiagnosisResult(response.data.data);
        setDiagnosisModalVisible(true);
        message.success({ content: '诊断完成！', key: 'diagnosis' });
        // 刷新历史列表
        loadDiagnosisHistory(trialId);
      } else {
        message.error({ content: '诊断失败', key: 'diagnosis' });
      }
    } catch (error) {
      console.error('诊断失败:', error);
      message.error({ content: '诊断请求失败', key: 'diagnosis' });
    } finally {
      setDiagnosingGradeId(null);
    }
  };

  // 🆕 使用指定诊断器执行诊断
  const handleDiagnoseWithDiagnoser = async (diagnoserId: string, trialId: string, gradeId?: string) => {
    const key = `${diagnoserId}-${trialId}-${gradeId || ''}`;
    setDiagnosingKey(key);
    try {
      const diagnoser = diagnosers.find(d => d.id === diagnoserId);
      message.loading({ content: `正在使用「${diagnoser?.name || '诊断器'}」诊断...`, key: 'diagnosis', duration: 0 });
      
      const response = await manasimEvalApi.diagnosis.diagnoseWithDiagnoser(diagnoserId, {
        trialId,
        gradeId
      });
      
      if (response.data.success) {
        setDiagnosisResult(response.data.data);
        setDiagnosisModalVisible(true);
        message.success({ content: '诊断完成！', key: 'diagnosis' });
        loadDiagnosisHistory(trialId);
      } else {
        message.error({ content: '诊断失败', key: 'diagnosis' });
      }
    } catch (error) {
      console.error('诊断失败:', error);
      message.error({ content: '诊断请求失败', key: 'diagnosis' });
    } finally {
      setDiagnosingKey(null);
    }
  };

  // 🆕 获取适用于当前上下文的诊断器
  const getApplicableDiagnosers = (hasAnalysis: boolean, hasOutcome: boolean) => {
    return diagnosers.filter(d => {
      // 对话诊断器始终可用
      if (d.diagnoser_type === 'conversation') return true;
      // 能力分析诊断器需要有分析结果
      if (d.diagnoser_type === 'analysis') return hasAnalysis;
      // 可能结果诊断器需要有结果
      if (d.diagnoser_type === 'outcome') return hasOutcome;
      // 场景诊断器也可用（会自动从 Trial 获取 scenarioId）
      if (d.diagnoser_type === 'scenario') return true;
      return false;
    });
  };

  // 🔥 查看历史诊断报告
  const handleViewDiagnosis = (report: DiagnosisResult) => {
    setDiagnosisResult(report);
    setDiagnosisModalVisible(true);
  };

  // 使用 useMemo 缓存计算结果
  const stats = useMemo(() => calculateStats(run.trials), [run.trials]);
  const taskGroups = useMemo(() => groupTrialsByTask(run.trials), [run.trials]);
  const problemAnalysis = useMemo(() => calculateProblemAnalysis(run.trials), [run.trials]);
  const problemTrials = useMemo(() => getProblemTrials(run.trials), [run.trials]);
  const heatmapDataByTask = useMemo(() => generateHeatmapDataByTask(run.trials), [run.trials]);
  const nodeHeatmapData = useMemo(() => generateNodeHeatmapData(run.trials), [run.trials]);
  const evaluationHeatmapData = useMemo(() => generateEvaluationHeatmapData(run.trials), [run.trials]);
  
  // 🎯 新版关键指标和重灾区数据
  const keyMetrics = useMemo(() => calculateKeyMetrics(run.trials), [run.trials]);
  const llmCostMetrics = useMemo(() => calculateBusinessLLMCostMetrics(run.trials), [run.trials]);
  const scenarioSimRanking = useMemo(() => calculateScenarioSimRanking(run.trials), [run.trials]);
  const dialogueGraderRanking = useMemo(() => calculateDialogueGraderRanking(run.trials), [run.trials]);
  const nodeGraderRanking = useMemo(() => calculateNodeGraderRanking(run.trials), [run.trials]);
  
  // 🎯 对话级 Grader 详情弹窗状态
  const [graderDetailModal, setGraderDetailModal] = useState<{
    visible: boolean;
    graderName: string;
    details: Array<{ 
      scenario: string; 
      simulator: string; 
      taskId: string; 
      average: number; 
      totalCount: number;
      problemCount: number;
      problemRate: number;
    }>;
  }>({ visible: false, graderName: '', details: [] });
  
  // 🎯 节点级 Grader 详情弹窗状态
  const [nodeGraderDetailModal, setNodeGraderDetailModal] = useState<{
    visible: boolean;
    graderName: string;
    details: Array<{
      trialId: string;
      trialNumber: number;
      scenario: string;
      simulator: string;
      taskId: string;
      turnNumber: number;
      nodeType: string;
      score: number;
      reason: string;
    }>;
  }>({ visible: false, graderName: '', details: [] });
  
  // 🎯 全景区域的 ref（用于跳转）
  const panoramaRef = useRef<HTMLDivElement>(null);
  // 🆕 高亮的 Task ID（用于跳转后视觉提示）
  const [highlightedTaskId, setHighlightedTaskId] = useState<string | null>(null);
  // 🆕 Task Card refs（用于精确滚动定位）
  const taskCardRefs = useRef<Map<string, HTMLDivElement>>(new Map());
  
  // 🆕 获取所有场景列表（去重）
  const scenarioList = useMemo(() => {
    const scenarios = new Set<string>();
    run.trials.forEach(t => {
      if (t.scenario_title) scenarios.add(t.scenario_title);
    });
    return Array.from(scenarios);
  }, [run.trials]);
  
  // 🆕 按场景筛选后的 Task 分组
  const filteredTaskGroups = useMemo(() => {
    if (!selectedScenario) return heatmapDataByTask.taskGroups;
    return heatmapDataByTask.taskGroups.filter(tg => tg.scenario === selectedScenario);
  }, [heatmapDataByTask.taskGroups, selectedScenario]);

  // 获取分数颜色
  const getScoreColor = (score: number | null) => {
    if (score === null) return 'default';
    if (score >= 4) return 'success';
    if (score >= 3) return 'warning';
    return 'error';
  };

  // 获取分数背景色（用于热力图单元格）
  const getScoreBgColor = (score: number | null) => {
    if (score === null) return '#f5f5f5';
    if (score >= 5) return '#52c41a';
    if (score >= 4) return '#95de64';
    if (score >= 3) return '#ffc53d';
    if (score >= 2) return '#ff7a45';
    return '#ff4d4f';
  };

  // 渲染分数
  const renderScore = (score: number | null) => {
    if (score === null) return <Tag>-</Tag>;
    return (
      <Tag color={getScoreColor(score)}>
        {score}
      </Tag>
    );
  };

  // 🆕 渲染单个评分项（复用于对话级和评估级评分）
  const renderGradeItem = (grade: ManasimEvalTrialGrade, trial: ManasimEvalTrialDetail) => (
    <div key={grade.id} style={{ 
      padding: '12px', 
      borderBottom: '1px solid #f0f0f0',
      marginBottom: '8px',
      background: grade.score !== null && grade.score < 4 ? '#fff7e6' : 'transparent'
    }}>
      <Space direction="vertical" style={{ width: '100%' }}>
        <Space style={{ width: '100%', justifyContent: 'space-between' }}>
          <Space>
            <Text strong>{grade.grader_name_snapshot}</Text>
            {/* 🆕 评估级标签 */}
            {grade.grader_type === 'evaluation' && (
              <Tag color="purple" style={{ fontSize: '10px' }}>评估级</Tag>
            )}
            {renderScore(grade.score)}
          </Space>
          {/* 🔥 低分时显示诊断/查看报告按钮 */}
          {grade.score !== null && grade.score < 4 && (() => {
            const existingReport = diagnosisHistory.find(r => r.grade_id === grade.id);
            const isLoading = diagnosingGradeId === grade.id || diagnosingKey?.includes(grade.id);
            
            if (existingReport && !isLoading) {
              return (
                <Button
                  type="default"
                  size="small"
                  icon={<EyeOutlined />}
                  onClick={() => handleViewDiagnosis(existingReport)}
                  style={{ borderColor: '#722ed1', color: '#722ed1' }}
                >
                  查看报告
                </Button>
              );
            } else {
              return (
                <Dropdown
                  menu={{
                    items: [
                      {
                        key: 'quick-conversation',
                        label: '🔍 对话诊断（默认）',
                        onClick: () => handleDiagnose(trial.id, grade.id)
                      },
                      { type: 'divider' },
                      ...getApplicableDiagnosers(
                        !!trial.evaluation_analysis_result,
                        !!trial.evaluation_outcome_result
                      ).map(d => ({
                        key: d.id,
                        label: `${d.diagnoser_type === 'conversation' ? '💬' : d.diagnoser_type === 'analysis' ? '📊' : d.diagnoser_type === 'outcome' ? '🎯' : '⚙️'} ${d.name}`,
                        onClick: () => handleDiagnoseWithDiagnoser(d.id, trial.id, grade.id)
                      }))
                    ]
                  }}
                  trigger={['click']}
                >
                  <Button
                    type="primary"
                    size="small"
                    icon={isLoading ? <LoadingOutlined /> : <BulbOutlined />}
                    loading={isLoading}
                    style={{ background: '#722ed1', borderColor: '#722ed1' }}
                  >
                    智能诊断 ▾
                  </Button>
                </Dropdown>
              );
            }
          })()}
        </Space>
        {grade.reason && (
          <Paragraph type="secondary" style={{ margin: 0 }}>
            {grade.reason}
          </Paragraph>
        )}
        <Text type="secondary" style={{ fontSize: '12px' }}>
          模型: {grade.model_used} | 耗时: {grade.duration_ms}ms
        </Text>
        
        {/* 🔥 LLM 调用详情（可折叠） */}
        {(grade.grader_llm_system_prompt || grade.grader_llm_output) && (
          <Collapse 
            size="small" 
            style={{ marginTop: '8px' }}
            items={[{
              key: 'llm-details',
              label: <span style={{ fontSize: '12px' }}>📋 查看 Grader LLM 调用详情</span>,
              children: (
                <div style={{ fontSize: '12px' }}>
                  <div style={{ marginBottom: '8px' }}>
                    <Text strong style={{ fontSize: '11px' }}>System Prompt:</Text>
                    <pre style={{ 
                      background: '#f6f8fa', 
                      padding: '8px', 
                      borderRadius: '4px',
                      whiteSpace: 'pre-wrap',
                      wordBreak: 'break-word',
                      fontSize: '11px',
                      maxHeight: '200px',
                      overflow: 'auto',
                      margin: '4px 0'
                    }}>
                      {grade.grader_llm_system_prompt || '(无)'}
                    </pre>
                  </div>
                  <div style={{ marginBottom: '8px' }}>
                    <Text strong style={{ fontSize: '11px' }}>User Message:</Text>
                    <pre style={{ 
                      background: '#f6f8fa', 
                      padding: '8px', 
                      borderRadius: '4px',
                      whiteSpace: 'pre-wrap',
                      wordBreak: 'break-word',
                      fontSize: '11px',
                      margin: '4px 0'
                    }}>
                      {grade.grader_llm_user_message || '(无)'}
                    </pre>
                  </div>
                  <div>
                    <Text strong style={{ fontSize: '11px' }}>LLM Output:</Text>
                    <pre style={{ 
                      background: '#f6f8fa', 
                      padding: '8px', 
                      borderRadius: '4px',
                      whiteSpace: 'pre-wrap',
                      wordBreak: 'break-word',
                      fontSize: '11px',
                      maxHeight: '200px',
                      overflow: 'auto',
                      margin: '4px 0'
                    }}>
                      {grade.grader_llm_output || '(无)'}
                    </pre>
                  </div>
                </div>
              )
            }]}
          />
        )}
      </Space>
    </div>
  );

  // 渲染热力图单元格
  const renderHeatmapCell = (score: number | null) => {
    if (score === null) return <div style={{ background: '#f5f5f5', padding: '4px 8px', textAlign: 'center' }}>-</div>;
    return (
      <div style={{ 
        background: getScoreBgColor(score), 
        padding: '4px 8px', 
        textAlign: 'center',
        color: score >= 4 ? '#fff' : score <= 2 ? '#fff' : '#000',
        fontWeight: 'bold',
        borderRadius: '4px'
      }}>
        {score}
      </div>
    );
  };

  // 加载 Trial 详情（包含对话历史）
  const loadTrialDetail = async (trialId: string) => {
    setLoadingTrial(true);
    setTrialModalVisible(true);
    setDiagnosisHistory([]); // 清空历史
    try {
      const response = await manasimEvalApi.trials.getById(trialId);
      if (response.data.success) {
        setSelectedTrial(response.data.data);
        // 同时加载历史诊断报告
        loadDiagnosisHistory(trialId);
      }
    } catch (error) {
      message.error('加载 Trial 详情失败');
      console.error(error);
    } finally {
      setLoadingTrial(false);
    }
  };

  // Grader 汇总表格列
  const graderColumns = [
    { title: 'Grader', dataIndex: 'name', key: 'name' },
    { 
      title: '平均分', 
      dataIndex: 'average', 
      key: 'average',
      render: (v: number) => <Text strong>{v.toFixed(1)}</Text>
    },
    { title: '最高分', dataIndex: 'max', key: 'max' },
    { title: '最低分', dataIndex: 'min', key: 'min' },
    { title: '评分次数', dataIndex: 'count', key: 'count' }
  ];

  const graderData = Object.entries(stats.graderStats).map(([name, s]) => ({
    key: name,
    name,
    ...s
  }));

  // 根据该 Task 的 trials 生成动态 Grader 列
  const getTrialColumns = (trials: ManasimEvalTrialWithGrades[]) => {
    // 从该 Task 的 trials 中提取所有 Grader 名称
    const graderNames = new Set<string>();
    trials.forEach(trial => {
      trial.grades.forEach(grade => {
        if (grade.grader_name_snapshot) {
          graderNames.add(grade.grader_name_snapshot);
        }
      });
    });

    return [
    { 
      title: 'Trial #', 
      dataIndex: 'trial_number', 
      key: 'trial_number',
      width: 80
    },
    { 
      title: '状态', 
      dataIndex: 'status', 
      key: 'status',
        width: 100,
      render: (status: string, record: ManasimEvalTrialWithGrades) => {
        if (status === 'running') {
          // 显示详细的执行进度
          const maxTurns = record.max_turns || 10;
          const currentTurn = record.current_turn || 0;
          
          if (record.grading_status === 'grading') {
            return (
              <Space direction="vertical" size={0}>
                <Tag color="processing">评分中...</Tag>
                <Text type="secondary" style={{ fontSize: '11px' }}>
                  对话已完成 {currentTurn}/{maxTurns} 轮
                </Text>
              </Space>
            );
          }
          
          return (
            <Space direction="vertical" size={0}>
              <Tag color="processing">对话中...</Tag>
              <Text type="secondary" style={{ fontSize: '11px' }}>
                第 {currentTurn}/{maxTurns} 轮
              </Text>
            </Space>
          );
        }
        
        const maxTurns = record.max_turns || 10;
        const currentTurn = record.current_turn || 0;
        
        if (status === 'completed') {
          return (
            <Space direction="vertical" size={0}>
              <Tag color="success">完成</Tag>
              <Text type="secondary" style={{ fontSize: '11px' }}>
                共 {currentTurn}/{maxTurns} 轮
              </Text>
            </Space>
          );
        }
        
        if (status === 'failed') {
          return (
            <Space direction="vertical" size={0}>
              <Tag color="error">失败</Tag>
              {currentTurn > 0 && (
                <Text type="secondary" style={{ fontSize: '11px' }}>
                  第 {currentTurn}/{maxTurns} 轮
                </Text>
              )}
            </Space>
          );
        }
        
        // pending 或其他状态
        return <Tag color="default">{status === 'pending' ? '等待' : status}</Tag>;
      }
    },
      // 只显示该 Task 对应的 Grader 列
      ...Array.from(graderNames).map(graderName => ({
      title: graderName,
      key: graderName,
      render: (_: any, record: ManasimEvalTrialWithGrades) => {
        const grade = record.grades.find(g => g.grader_name_snapshot === graderName);
        return renderScore(grade?.score ?? null);
      }
    })),
    {
      title: '操作',
      key: 'actions',
      width: 80,
      render: (_: any, record: ManasimEvalTrialWithGrades) => (
        <a onClick={() => loadTrialDetail(record.id)}>
          详情
          </a>
        )
      }
    ];
  };

  // 🔥 生成热力图表格列（根据 Task 的 graderList 动态生成）
  const getHeatmapColumns = (graderList: string[]) => [
    { 
      title: 'Trial', 
      dataIndex: 'trialLabel', 
      key: 'trialLabel',
      width: 90,
      fixed: 'left' as const
    },
    {
      title: '轮数',
      key: 'turns',
      width: 70,
      render: (_: any, record: any) => {
        const { currentTurn, maxTurns, status } = record;
        
        // 待执行：显示 -/maxTurns
        if (status === 'pending') {
          return (
            <Text style={{ fontSize: 11 }}>
              <Text type="secondary">-</Text>
              <Text type="secondary">/{maxTurns || 20}</Text>
            </Text>
          );
        }
        
        // 执行中：动态显示 currentTurn/maxTurns
        if (status === 'running') {
          return (
            <Tooltip title="执行中...">
              <Text style={{ fontSize: 11 }}>
                <Text strong style={{ color: '#1890ff' }}>{currentTurn || 0}</Text>
                <Text type="secondary">/{maxTurns || 20}</Text>
              </Text>
            </Tooltip>
          );
        }
        
        if (currentTurn === undefined || maxTurns === undefined) return <Text type="secondary" style={{ fontSize: 11 }}>-</Text>;
        
        // 完成/失败：显示最终轮数，绿色表示自然结束
        const isNaturalEnd = currentTurn < maxTurns;
        return (
          <Tooltip title={isNaturalEnd ? '自然结束' : '达到上限'}>
            <Text style={{ fontSize: 11 }}>
              <Text strong style={{ color: isNaturalEnd ? '#52c41a' : '#666' }}>{currentTurn}</Text>
              <Text type="secondary">/{maxTurns}</Text>
            </Text>
          </Tooltip>
        );
      }
    },
    ...graderList.map(graderName => ({
      title: <Tooltip title={graderName}><span style={{ fontSize: '11px' }}>{graderName.slice(0, 8)}{graderName.length > 8 ? '...' : ''}</span></Tooltip>,
      dataIndex: graderName,
      key: graderName,
      width: 70,
      render: (score: number | null) => renderHeatmapCell(score)
    })),
    { 
      title: '均分', 
      dataIndex: 'average', 
      key: 'average',
      width: 60,
      render: (avg: number | null) => (
        <Text strong style={{ color: avg !== null && avg >= 4 ? '#52c41a' : avg !== null && avg < 3 ? '#ff4d4f' : '#faad14' }}>
          {avg?.toFixed(1) || '-'}
        </Text>
      )
    },
    // 🔥 业务过程 LLM 成本列
    {
      title: <Tooltip title="业务节点调用 Tokens（Simulator、AI下属等）">Tokens</Tooltip>,
      key: 'tokens',
      width: 90,
      render: (_: any, record: any) => {
        const { totalTokens, promptTokens, completionTokens, llmCalls, status } = record;
        if (status === 'pending' || status === 'running') return <Text type="secondary" style={{ fontSize: 10 }}>-</Text>;
        if (!totalTokens) return <Text type="secondary" style={{ fontSize: 10 }}>-</Text>;
        return (
          <Tooltip title={`${llmCalls || '-'}次调用 | 输入: ${promptTokens?.toLocaleString() || 0} / 输出: ${completionTokens?.toLocaleString() || 0}`}>
            <Text type="secondary" style={{ fontSize: 10 }}>
              {totalTokens > 1000 ? `${(totalTokens / 1000).toFixed(1)}k` : totalTokens}
            </Text>
          </Tooltip>
        );
      }
    },
    {
      title: <Tooltip title="业务节点调用总耗时">耗时</Tooltip>,
      key: 'duration',
      width: 70,
      render: (_: any, record: any) => {
        const { durationMs, status } = record;
        if (status === 'pending' || status === 'running') return <Text type="secondary" style={{ fontSize: 10 }}>-</Text>;
        if (!durationMs) return <Text type="secondary" style={{ fontSize: 10 }}>-</Text>;
        const sec = durationMs / 1000;
        const color = sec > 60 ? '#ff4d4f' : sec > 30 ? '#faad14' : '#666';
        return (
          <Text style={{ fontSize: 10, color }}>
            {sec.toFixed(1)}s
          </Text>
        );
      }
    },
    { 
      title: '状态', 
      dataIndex: 'status', 
      key: 'status',
      width: 60,
      render: (status: string, record: any) => {
        const avg = record.average;
        if (status !== 'completed') return <Tag color="default">{status}</Tag>;
        if (avg !== null && avg >= 4) return <Tag color="success">✅</Tag>;
        if (avg !== null && avg < 3) return <Tag color="error">🔴</Tag>;
        return <Tag color="warning">⚠️</Tag>;
      }
    },
    {
      title: '',
      key: 'action',
      width: 50,
      render: (_: any, record: any) => (
        <a onClick={() => loadTrialDetail(record.trialId)}>
          <EyeOutlined />
        </a>
      )
    }
  ];

  // 🎯 跳转到全景中的指定 Task（带高亮动画）
  const scrollToTask = useCallback((taskId: string) => {
    // 1. 先清除之前的高亮
    setHighlightedTaskId(null);
    
    // 2. 确保场景筛选不会隐藏目标 Task
    const targetTask = heatmapDataByTask.taskGroups.find(t => t.taskId === taskId);
    if (targetTask && selectedScenario && targetTask.scenario !== selectedScenario) {
      // 如果当前有场景筛选且目标 Task 不在筛选结果中，清除筛选
      setSelectedScenario(null);
    }
    
    // 3. 延迟执行滚动和高亮（等待可能的场景筛选更新）
    setTimeout(() => {
      const targetElement = taskCardRefs.current.get(taskId);
      if (targetElement) {
        // 滚动到目标元素（居中显示）
        targetElement.scrollIntoView({ 
          behavior: 'smooth', 
          block: 'center' 
        });
        
        // 设置高亮
        setHighlightedTaskId(taskId);
        
        // 3秒后清除高亮
        setTimeout(() => {
          setHighlightedTaskId(null);
        }, 3000);
      } else {
        // 如果找不到目标元素，至少滚动到全景区域
        panoramaRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        message.warning('未找到目标 Task，请检查场景筛选');
      }
    }, 150);
  }, [heatmapDataByTask.taskGroups, selectedScenario]);

  return (
    <div>
      {/* 🆕 高亮动画 CSS */}
      <style>{`
        @keyframes highlight-pulse {
          0%, 100% { box-shadow: 0 0 0 3px #1890ff, 0 6px 16px rgba(24, 144, 255, 0.5); }
          50% { box-shadow: 0 0 0 6px #1890ff, 0 8px 24px rgba(24, 144, 255, 0.7); }
        }
        .task-card-highlighted {
          animation: highlight-pulse 0.8s ease-in-out 3;
        }
      `}</style>
      
      {/* ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━ */}
      {/* 🎯 第一区：关键指标 */}
      {/* ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━ */}
      <Card style={{ marginBottom: '24px' }}>
        <Row gutter={24}>
          <Col span={8}>
            <Statistic
              title={<Text strong style={{ fontSize: 16 }}>📊 平均分</Text>}
              value={keyMetrics.overallAverage}
              precision={1}
              prefix={<TrophyOutlined />}
              valueStyle={{ 
                color: keyMetrics.overallAverage >= 4 ? '#3f8600' : '#cf1322',
                fontSize: 32
              }}
              suffix="/ 5"
            />
          </Col>
          <Col span={8}>
            <Statistic
              title={
                <Tooltip title="Task 通过 = 该 Task 下所有 Trial 的平均分都 ≥ 4">
                  <Text strong style={{ fontSize: 16 }}>📦 Task 通过率 <InfoCircleOutlined style={{ color: '#999', fontSize: 12 }} /></Text>
                </Tooltip>
              }
              value={keyMetrics.taskPassRate}
              suffix={<span style={{ fontSize: 14 }}>% <Text type="secondary" style={{ fontSize: 12 }}>({keyMetrics.passedTasks}/{keyMetrics.totalTasks})</Text></span>}
              valueStyle={{ 
                color: keyMetrics.taskPassRate >= 80 ? '#3f8600' : keyMetrics.taskPassRate >= 60 ? '#faad14' : '#cf1322',
                fontSize: 32
              }}
            />
          </Col>
          <Col span={8}>
            <Statistic
              title={
                <Tooltip title="Trial 通过 = 该 Trial 的所有评分平均值 ≥ 4">
                  <Text strong style={{ fontSize: 16 }}>🧪 Trial 通过率 <InfoCircleOutlined style={{ color: '#999', fontSize: 12 }} /></Text>
                </Tooltip>
              }
              value={keyMetrics.trialPassRate}
              suffix={<span style={{ fontSize: 14 }}>% <Text type="secondary" style={{ fontSize: 12 }}>({keyMetrics.passedTrials}/{keyMetrics.totalTrials})</Text></span>}
              valueStyle={{ 
                color: keyMetrics.trialPassRate >= 80 ? '#3f8600' : keyMetrics.trialPassRate >= 60 ? '#faad14' : '#cf1322',
                fontSize: 32
              }}
            />
          </Col>
        </Row>
        
        {/* 🔥 业务过程 LLM 成本指标（对话节点调用） */}
        <Divider style={{ margin: '16px 0' }} />
        <div style={{ marginBottom: 8 }}>
          <Text type="secondary" style={{ fontSize: 12 }}>
            💡 业务过程成本（Simulator、AI下属、意图分类器等对话节点的 LLM 调用，不含 Grader 评估）
          </Text>
        </div>
        <Row gutter={24}>
          <Col span={6}>
            <Statistic
              title={<Text strong style={{ fontSize: 14 }}>⚡ 节点调用次数</Text>}
              value={llmCostMetrics.totalCalls}
              suffix="次"
              valueStyle={{ fontSize: 24 }}
            />
          </Col>
          <Col span={6}>
            <Tooltip 
              title={
                <div>
                  <div>输入 Tokens: {llmCostMetrics.totalPromptTokens.toLocaleString()}</div>
                  <div>输出 Tokens: {llmCostMetrics.totalCompletionTokens.toLocaleString()}</div>
                </div>
              }
            >
              <Statistic
                title={<Text strong style={{ fontSize: 14 }}>📊 总 Tokens <InfoCircleOutlined style={{ color: '#999', fontSize: 10 }} /></Text>}
                value={llmCostMetrics.totalTokens}
                valueStyle={{ fontSize: 24 }}
                formatter={(value) => (
                  <span>
                    {Number(value).toLocaleString()}
                    <Text type="secondary" style={{ fontSize: 12, marginLeft: 4 }}>
                      ({Math.round(llmCostMetrics.totalPromptTokens / 1000)}k / {Math.round(llmCostMetrics.totalCompletionTokens / 1000)}k)
                    </Text>
                  </span>
                )}
              />
            </Tooltip>
          </Col>
          <Col span={6}>
            <Statistic
              title={<Text strong style={{ fontSize: 14 }}>⏱️ 总耗时</Text>}
              value={llmCostMetrics.totalDurationSec}
              suffix="秒"
              valueStyle={{ fontSize: 24 }}
            />
          </Col>
          <Col span={6}>
            <Statistic
              title={<Text strong style={{ fontSize: 14 }}>⚡ 平均耗时/节点</Text>}
              value={llmCostMetrics.avgDurationMs}
              suffix="ms"
              valueStyle={{ 
                fontSize: 24,
                color: llmCostMetrics.avgDurationMs > 5000 ? '#cf1322' : llmCostMetrics.avgDurationMs > 2000 ? '#faad14' : '#3f8600'
              }}
            />
          </Col>
        </Row>
      </Card>

      {/* ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━ */}
      {/* 🔥 第二区：重灾区 */}
      {/* ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━ */}
      <Card 
        title={<span><FireOutlined style={{ color: '#ff4d4f' }} /> 重灾区 - 低分排行（点击可跳转）</span>}
        style={{ marginBottom: '24px' }}
      >
        <Row gutter={16}>
          {/* 场景 × Simulator 排行 */}
          <Col span={8}>
            <Card 
              type="inner" 
              title={<span>📍 场景 × Simulator</span>}
              size="small"
              bodyStyle={{ maxHeight: 300, overflow: 'auto' }}
            >
              {scenarioSimRanking.slice(0, 10).map((item, idx) => (
                <div 
                  key={`${item.scenario}-${item.simulator}`}
                  onClick={() => scrollToTask(item.taskId)}
                  style={{ 
                    display: 'flex', 
                    justifyContent: 'space-between', 
                    alignItems: 'center',
                    padding: '8px 12px',
                    borderBottom: '1px solid #f0f0f0',
                    cursor: 'pointer',
                    borderRadius: 4,
                    transition: 'background 0.2s'
                  }}
                  onMouseEnter={e => e.currentTarget.style.background = '#f5f5f5'}
                  onMouseLeave={e => e.currentTarget.style.background = 'transparent'}
                >
                  <Space direction="vertical" size={0} style={{ flex: 1 }}>
                    <Text style={{ fontSize: 12 }}>
                      <Text type={item.average < 3 ? 'danger' : item.average < 4 ? 'warning' : 'secondary'} strong>
                        #{idx + 1}
                      </Text>{' '}
                      {item.scenario.length > 10 ? item.scenario.slice(0, 10) + '...' : item.scenario}
                    </Text>
                    <Text type="secondary" style={{ fontSize: 10 }}>
                      {item.simulator} · {item.problemCount}问题/{item.totalCount}总 ({item.problemRate}%)
                    </Text>
                  </Space>
                  <Tag color={item.average < 3 ? 'error' : item.average < 4 ? 'warning' : 'success'} style={{ marginLeft: 8 }}>
                    {item.average.toFixed(1)}
                  </Tag>
                </div>
              ))}
              {scenarioSimRanking.length === 0 && <Empty description="暂无数据" image={Empty.PRESENTED_IMAGE_SIMPLE} />}
            </Card>
          </Col>

          {/* 对话级 Grader 排行 */}
          <Col span={8}>
            <Card 
              type="inner" 
              title={<span>💬 对话级 Grader</span>}
              size="small"
              bodyStyle={{ maxHeight: 300, overflow: 'auto' }}
            >
              {dialogueGraderRanking.slice(0, 10).map((item, idx) => (
                <div 
                  key={item.name}
                  onClick={() => setGraderDetailModal({ visible: true, graderName: item.name, details: item.details })}
                  style={{ 
                    display: 'flex', 
                    justifyContent: 'space-between', 
                    alignItems: 'center',
                    padding: '8px 12px',
                    borderBottom: '1px solid #f0f0f0',
                    cursor: 'pointer',
                    borderRadius: 4,
                    transition: 'background 0.2s'
                  }}
                  onMouseEnter={e => e.currentTarget.style.background = '#f5f5f5'}
                  onMouseLeave={e => e.currentTarget.style.background = 'transparent'}
                >
                  <Space direction="vertical" size={0} style={{ flex: 1 }}>
                    <Text style={{ fontSize: 12 }}>
                      <Text type={item.average < 3 ? 'danger' : item.average < 4 ? 'warning' : 'secondary'} strong>
                        #{idx + 1}
                      </Text>{' '}
                      {item.name.length > 10 ? item.name.slice(0, 10) + '...' : item.name}
                    </Text>
                    <Text type="secondary" style={{ fontSize: 10 }}>
                      {item.problemCount}问题/{item.totalCount}总 ({item.problemRate}%)
                    </Text>
                  </Space>
                  <Tag color={item.average < 3 ? 'error' : item.average < 4 ? 'warning' : 'success'}>
                    {item.average.toFixed(1)}
                  </Tag>
                </div>
              ))}
              {dialogueGraderRanking.length === 0 && <Empty description="暂无数据" image={Empty.PRESENTED_IMAGE_SIMPLE} />}
            </Card>
          </Col>

          {/* 节点级 Grader 排行（仅低分问题节点） */}
          <Col span={8}>
            <Card 
              type="inner" 
              title={<span>⚙️ 节点级问题</span>}
              size="small"
              bodyStyle={{ maxHeight: 300, overflow: 'auto' }}
            >
              {nodeGraderRanking.slice(0, 10).map((item, idx) => (
                <div 
                  key={item.name}
                  onClick={() => setNodeGraderDetailModal({ visible: true, graderName: item.name, details: item.details })}
                  style={{ 
                    display: 'flex', 
                    justifyContent: 'space-between', 
                    alignItems: 'center',
                    padding: '8px 12px',
                    borderBottom: '1px solid #f0f0f0',
                    cursor: 'pointer',
                    borderRadius: 4,
                    transition: 'background 0.2s'
                  }}
                  onMouseEnter={e => e.currentTarget.style.background = '#f5f5f5'}
                  onMouseLeave={e => e.currentTarget.style.background = 'transparent'}
                >
                  <Space direction="vertical" size={0} style={{ flex: 1 }}>
                    <Text style={{ fontSize: 12 }}>
                      <Text type={item.average < 3 ? 'danger' : 'warning'} strong>
                        #{idx + 1}
                      </Text>{' '}
                      {item.name.length > 12 ? item.name.slice(0, 12) + '...' : item.name}
                    </Text>
                    <Text type="secondary" style={{ fontSize: 10 }}>
                      {item.problemCount}问题/{item.totalCount}总 ({item.problemRate}%)
                    </Text>
                  </Space>
                  <Tag color={item.average < 3 ? 'error' : 'warning'}>
                    {item.average.toFixed(1)}
                  </Tag>
                </div>
              ))}
              {nodeGraderRanking.length === 0 && (
                <div style={{ textAlign: 'center', padding: 20, color: '#52c41a' }}>
                  <CheckCircleOutlined style={{ fontSize: 20, marginBottom: 4 }} />
                  <div style={{ fontSize: 12 }}>无低分节点 🎉</div>
                </div>
              )}
            </Card>
          </Col>
        </Row>
      </Card>

      {/* Grader 详情弹窗 */}
      <Modal
        title={`📊 ${graderDetailModal.graderName} - 场景×Simulator 详情`}
        open={graderDetailModal.visible}
        onCancel={() => setGraderDetailModal({ visible: false, graderName: '', details: [] })}
        footer={null}
        width={600}
      >
        <div style={{ maxHeight: 400, overflow: 'auto' }}>
          {graderDetailModal.details.map((item, idx) => (
            <div 
              key={`${item.scenario}-${item.simulator}`}
              onClick={() => {
                setGraderDetailModal({ visible: false, graderName: '', details: [] });
                scrollToTask(item.taskId);
              }}
              style={{ 
                display: 'flex', 
                justifyContent: 'space-between', 
                alignItems: 'center',
                padding: '12px 16px',
                borderBottom: '1px solid #f0f0f0',
                cursor: 'pointer',
                borderRadius: 4,
                transition: 'background 0.2s'
              }}
              onMouseEnter={e => e.currentTarget.style.background = '#f5f5f5'}
              onMouseLeave={e => e.currentTarget.style.background = 'transparent'}
            >
              <Space direction="vertical" size={0}>
                <Text>
                  <Text type={item.average < 3 ? 'danger' : item.average < 4 ? 'warning' : 'secondary'} strong>
                    #{idx + 1}
                  </Text>{' '}
                  {item.scenario}
                </Text>
                <Text type="secondary" style={{ fontSize: 12 }}>
                  {item.simulator} · {item.problemCount}问题/{item.totalCount}总 ({item.problemRate}%)
                </Text>
              </Space>
              <Space>
                <Tag color={item.average < 3 ? 'error' : item.average < 4 ? 'warning' : 'success'}>
                  均分 {item.average.toFixed(1)}
                </Tag>
                <Text type="secondary" style={{ fontSize: 12 }}>点击跳转 →</Text>
              </Space>
            </div>
          ))}
          {graderDetailModal.details.length === 0 && <Empty description="暂无数据" />}
        </div>
      </Modal>

      {/* 节点级 Grader 详情弹窗（仅显示低分问题节点） */}
      <Modal
        title={`⚙️ ${nodeGraderDetailModal.graderName} - 问题节点详情`}
        open={nodeGraderDetailModal.visible}
        onCancel={() => setNodeGraderDetailModal({ visible: false, graderName: '', details: [] })}
        footer={null}
        width={800}
      >
        <div style={{ marginBottom: 12 }}>
          <Alert 
            type="warning" 
            message={`共 ${nodeGraderDetailModal.details.length} 个低分（<4）问题节点，按分数升序排列（点击可查看 Trial 详情）`}
            showIcon
          />
        </div>
        <div style={{ maxHeight: 500, overflow: 'auto' }}>
          {/* 按场景×Simulator 分组展示 */}
          {(() => {
            // 按场景×Simulator 分组
            const grouped = new Map<string, typeof nodeGraderDetailModal.details>();
            nodeGraderDetailModal.details.forEach(item => {
              const key = `${item.scenario}|||${item.simulator}`;
              if (!grouped.has(key)) grouped.set(key, []);
              grouped.get(key)!.push(item);
            });

            return Array.from(grouped.entries()).map(([key, items]) => {
              const [scenario, simulator] = key.split('|||');
              const avgScore = items.reduce((sum, i) => sum + i.score, 0) / items.length;
              
              return (
                <Card
                  key={key}
                  size="small"
                  style={{ marginBottom: 12 }}
                  title={
                    <Space>
                      <Tag color="purple">{scenario}</Tag>
                      <Tag color="blue">{simulator}</Tag>
                      <Tag color={avgScore < 3 ? 'error' : avgScore < 4 ? 'warning' : 'success'}>
                        均分 {avgScore.toFixed(1)}
                      </Tag>
                      <Text type="secondary" style={{ fontSize: 11 }}>{items.length} 条记录</Text>
                    </Space>
                  }
                >
                  {items.map((item, idx) => (
                    <div
                      key={`${item.trialId}-${item.turnNumber}-${idx}`}
                      onClick={() => {
                        setNodeGraderDetailModal({ visible: false, graderName: '', details: [] });
                        loadTrialDetail(item.trialId);
                      }}
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        padding: '8px 12px',
                        borderBottom: idx < items.length - 1 ? '1px solid #f0f0f0' : 'none',
                        cursor: 'pointer',
                        borderRadius: 4,
                        transition: 'background 0.2s'
                      }}
                      onMouseEnter={e => e.currentTarget.style.background = '#fafafa'}
                      onMouseLeave={e => e.currentTarget.style.background = 'transparent'}
                    >
                      <Space direction="vertical" size={0} style={{ flex: 1 }}>
                        <Space>
                          <Tag color="cyan" style={{ fontSize: 10 }}>Trial #{item.trialNumber}</Tag>
                          <Tag color="geekblue" style={{ fontSize: 10 }}>第{item.turnNumber}轮</Tag>
                          <Tag 
                            color={item.score < 3 ? 'error' : item.score < 4 ? 'warning' : 'success'}
                            style={{ fontWeight: 'bold' }}
                          >
                            ⭐{item.score}
                          </Tag>
                        </Space>
                        {item.reason && (
                          <Text 
                            type="secondary" 
                            style={{ fontSize: 11, marginTop: 4 }}
                            ellipsis={{ tooltip: item.reason }}
                          >
                            {item.reason.length > 60 ? item.reason.slice(0, 60) + '...' : item.reason}
                          </Text>
                        )}
                      </Space>
                      <Text type="secondary" style={{ fontSize: 11 }}>
                        查看详情 →
                      </Text>
                    </div>
                  ))}
                </Card>
              );
            });
          })()}
          {nodeGraderDetailModal.details.length === 0 && <Empty description="暂无数据" />}
        </div>
      </Modal>

      {/* ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━ */}
      {/* 📋 第三区：全景 */}
      {/* ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━ */}
      <div ref={panoramaRef}>
        <Card 
          title={<span>📋 全景 - 全部 Task/Trial 详情</span>}
          extra={
            <Space>
              <Badge color="#52c41a" text="≥4 通过" />
              <Badge color="#ffc53d" text="3 警告" />
              <Badge color="#ff4d4f" text="≤2 问题" />
            </Space>
          }
        >
          {/* 原有的热力图 Tabs，保留对话级和节点级视图 */}
          <Tabs
          defaultActiveKey="conversation"
          items={[
            {
              key: 'conversation',
              label: (
                <span>
                  📊 对话级评分
                  <Tag color="blue" style={{ marginLeft: 8 }}>{run.trials.length} Trials / {heatmapDataByTask.taskGroups.length} Tasks</Tag>
                </span>
              ),
              children: (
                <div>
                  {/* 🆕 场景筛选器 */}
                  <div style={{ marginBottom: 16 }}>
                    <Space>
                      <Text type="secondary">按场景筛选：</Text>
                      <Select
                        style={{ minWidth: 200 }}
                        placeholder="全部场景"
                        allowClear
                        value={selectedScenario}
                        onChange={setSelectedScenario}
                        options={scenarioList.map(s => ({ label: s, value: s }))}
                      />
                      {selectedScenario && (
                        <Text type="secondary" style={{ fontSize: 12 }}>
                          已筛选 {filteredTaskGroups.length} 个 Task
                        </Text>
                      )}
                    </Space>
                  </div>
                  
                  {filteredTaskGroups.map((taskGroup, index) => (
                    <div
                      key={taskGroup.taskId}
                      ref={(el) => {
                        if (el) taskCardRefs.current.set(taskGroup.taskId, el);
                      }}
                      style={{ marginBottom: index < filteredTaskGroups.length - 1 ? 12 : 0 }}
                    >
                    <Card
                      size="small"
                      className={highlightedTaskId === taskGroup.taskId ? 'task-card-highlighted' : ''}
                      style={{ 
                        // 🆕 高亮动画
                        transition: 'box-shadow 0.3s ease-in-out, border-color 0.3s ease-in-out, background-color 0.3s ease-in-out',
                        ...(highlightedTaskId === taskGroup.taskId ? {
                          boxShadow: '0 0 0 3px #1890ff, 0 6px 16px rgba(24, 144, 255, 0.5)',
                          borderColor: '#1890ff',
                          backgroundColor: '#e6f7ff'
                        } : {})
                      }}
                      title={
                        <Space>
                          <Tag color="purple">{taskGroup.scenario}</Tag>
                          <Tag color="blue">{taskGroup.simulator}</Tag>
                          <Text type="secondary" style={{ fontSize: 12 }}>
                            {taskGroup.trials.length} Trials × {taskGroup.graderList.length} Graders
                          </Text>
                        </Space>
                      }
                      extra={
                        <Tooltip title="诊断该场景的设定问题（汇总所有 Trial 结果）">
                          <Button
                            type="text"
                            size="small"
                            icon={diagnosingKey?.startsWith('diagnoser-scenario') && diagnosingKey?.includes(taskGroup.trials[0]?.id || '') ? <LoadingOutlined /> : <SettingOutlined />}
                            loading={diagnosingKey?.startsWith('diagnoser-scenario') && diagnosingKey?.includes(taskGroup.trials[0]?.id || '')}
                            onClick={async () => {
                              const scenarioDiagnoser = diagnosers.find(d => d.diagnoser_type === 'scenario');
                              if (!scenarioDiagnoser) {
                                message.warning('场景诊断器未配置');
                                return;
                              }
                              // 使用该 Task 下任意一个 Trial 的 ID 来触发诊断（后端会自动获取 scenarioId）
                              const firstTrialId = taskGroup.trials[0]?.id;
                              if (firstTrialId) {
                                message.loading({ content: '正在进行场景诊断...', key: 'scenario-diagnosis', duration: 0 });
                                await handleDiagnoseWithDiagnoser(scenarioDiagnoser.id, firstTrialId);
                                message.destroy('scenario-diagnosis');
                              }
                            }}
                            style={{ color: '#722ed1' }}
                          >
                            场景诊断
                          </Button>
                        </Tooltip>
                      }
                    >
                      <Table
                        dataSource={taskGroup.rows}
                        columns={getHeatmapColumns(taskGroup.graderList)}
                        pagination={false}
                        size="small"
                        scroll={{ x: 'max-content' }}
                        style={{ fontSize: '12px' }}
                      />
                    </Card>
                    </div>
                  ))}
                  {filteredTaskGroups.length === 0 && (
                    <Empty description="暂无评分数据" />
                  )}
                </div>
              )
            },
            {
              key: 'node',
              label: (
                <span>
                  ⚠️ 节点级问题
                  {nodeHeatmapData.problemCount > 0 ? (
                    <Tag color="error" style={{ marginLeft: 8 }}>{nodeHeatmapData.problemCount} 个问题</Tag>
                  ) : (
                    <Tag color="success" style={{ marginLeft: 8 }}>无问题</Tag>
                  )}
                </span>
              ),
              children: nodeHeatmapData.hasData ? (
                <>
                  <div style={{ marginBottom: '12px', padding: '8px 12px', background: '#fff1f0', borderRadius: '4px' }}>
                    <Text type="secondary" style={{ fontSize: '12px' }}>
                      ⚠️ 以下为节点级评分中<Text strong style={{ color: '#ff4d4f' }}>低于 4 分</Text>的问题节点，按严重程度排序
                    </Text>
                  </div>
                  <Table
                    dataSource={nodeHeatmapData.rows}
                    columns={[
                      {
                        title: '问题节点',
                        dataIndex: 'nodeType',
                        key: 'nodeType',
                        width: 140,
                        fixed: 'left',
                        render: (text: string) => (
                          <Tooltip title={text}>
                            <Tag color="error" style={{ fontSize: '11px' }}>
                              {text.length > 15 ? text.slice(0, 15) + '...' : text}
                            </Tag>
                          </Tooltip>
                        )
                      },
                      {
                        title: '评分',
                        dataIndex: 'minScore',
                        key: 'minScore',
                        width: 70,
                        render: (score: number) => (
                          <Tag color={score <= 2 ? 'error' : 'warning'} style={{ fontWeight: 'bold' }}>
                            ⭐{score}
                          </Tag>
                        )
                      },
                      {
                        title: '所属 Trial',
                        dataIndex: 'trialLabel',
                        key: 'trialLabel',
                        width: 120,
                        render: (text: string) => <Text type="secondary" style={{ fontSize: '11px' }}>{text}</Text>
                      },
                      {
                        title: '轮次',
                        dataIndex: 'turnNumber',
                        key: 'turnNumber',
                        width: 60,
                        render: (n: number) => <Tag color="blue" style={{ fontSize: '10px' }}>第{n}轮</Tag>
                      },
                      {
                        title: '问题原因',
                        dataIndex: 'reason',
                        key: 'reason',
                        render: (reason: string) => (
                          <Tooltip title={reason || '无'}>
                            <Text type="secondary" ellipsis style={{ maxWidth: 400, fontSize: '11px' }}>
                              {reason || '-'}
                            </Text>
                          </Tooltip>
                        )
                      }
                    ]}
                    pagination={false}
                    size="small"
                    scroll={{ x: 'max-content' }}
                    style={{ fontSize: '12px' }}
                  />
                </>
              ) : (
                <div style={{ padding: '40px', textAlign: 'center', color: '#52c41a' }}>
                  <CheckCircleOutlined style={{ fontSize: '32px', marginBottom: '8px' }} />
                  <div>🎉 所有节点级评分均达标（≥4分），无问题！</div>
                </div>
              )
            },
            // 🆕 评估级评分 Tab
            {
              key: 'evaluation',
              label: (
                <span>
                  🎯 评估级评分
                  {evaluationHeatmapData.hasData ? (
                    <Tag color="purple" style={{ marginLeft: 8 }}>{evaluationHeatmapData.totalTrials} Trials</Tag>
                  ) : (
                    <Tag color="default" style={{ marginLeft: 8 }}>未配置</Tag>
                  )}
                </span>
              ),
              children: evaluationHeatmapData.hasData ? (
                <>
                  <div style={{ marginBottom: '12px', padding: '8px 12px', background: '#f9f0ff', borderRadius: '4px' }}>
                    <Text type="secondary" style={{ fontSize: '12px' }}>
                      🎯 评估级 Grader 评分：针对 ManaSim 生成的「能力分析」和「可能结果」进行质量评估
                    </Text>
                  </div>
                  <Table
                    dataSource={evaluationHeatmapData.rows}
                    columns={[
                      {
                        title: 'Trial',
                        dataIndex: 'trialLabel',
                        key: 'trialLabel',
                        width: 100,
                        fixed: 'left'
                      },
                      {
                        title: '场景 × Simulator',
                        dataIndex: 'taskLabel',
                        key: 'taskLabel',
                        width: 200,
                        render: (text: string, record: any) => (
                          <Space direction="vertical" size={0}>
                            <Tag color="purple" style={{ fontSize: '11px' }}>{record.scenario}</Tag>
                            <Tag color="blue" style={{ fontSize: '11px' }}>{record.simulator}</Tag>
                          </Space>
                        )
                      },
                      {
                        title: '评估状态',
                        dataIndex: 'evaluationStatus',
                        key: 'evaluationStatus',
                        width: 100,
                        render: (status: string | null) => {
                          if (!status) return <Tag>未执行</Tag>;
                          if (status === 'completed') return <Tag color="success">已完成</Tag>;
                          if (status === 'failed') return <Tag color="error">失败</Tag>;
                          if (status === 'skipped') return <Tag color="warning">已跳过</Tag>;
                          return <Tag>{status}</Tag>;
                        }
                      },
                      ...evaluationHeatmapData.graderList.map(graderName => ({
                        title: (
                          <Tooltip title={graderName}>
                            <span style={{ fontSize: '11px' }}>
                              {graderName.slice(0, 8)}{graderName.length > 8 ? '...' : ''}
                            </span>
                          </Tooltip>
                        ),
                        dataIndex: graderName,
                        key: graderName,
                        width: 80,
                        render: (score: number | null) => {
                          if (score === null) return <div style={{ background: '#f5f5f5', padding: '4px 8px', textAlign: 'center' }}>-</div>;
                          const bgColor = score >= 5 ? '#52c41a' : score >= 4 ? '#95de64' : score >= 3 ? '#ffc53d' : score >= 2 ? '#ff7a45' : '#ff4d4f';
                          return (
                            <div style={{ 
                              background: bgColor, 
                              padding: '4px 8px', 
                              textAlign: 'center',
                              color: score >= 4 ? '#fff' : score <= 2 ? '#fff' : '#000',
                              fontWeight: 'bold',
                              borderRadius: '4px'
                            }}>
                              {score}
                            </div>
                          );
                        }
                      })),
                      {
                        title: '均分',
                        dataIndex: 'average',
                        key: 'average',
                        width: 60,
                        render: (avg: number | null) => (
                          <Text strong style={{ color: avg !== null && avg >= 4 ? '#52c41a' : avg !== null && avg < 3 ? '#ff4d4f' : '#faad14' }}>
                            {avg?.toFixed(1) || '-'}
                          </Text>
                        )
                      },
                      {
                        title: '操作',
                        key: 'actions',
                        width: 80,
                        render: (_: any, record: any) => (
                          <Button
                            type="link"
                            size="small"
                            onClick={() => loadTrialDetail(record.trialId)}
                          >
                            查看
                          </Button>
                        )
                      }
                    ]}
                    pagination={false}
                    size="small"
                    scroll={{ x: 'max-content' }}
                    style={{ fontSize: '12px' }}
                  />
                </>
              ) : (
                <div style={{ padding: '40px', textAlign: 'center', color: '#999' }}>
                  <InfoCircleOutlined style={{ fontSize: '32px', marginBottom: '8px' }} />
                  <div>未配置评估级 Grader 或 ManaSim 评估未执行</div>
                  <Text type="secondary" style={{ fontSize: '12px' }}>
                    请在 Eval 编辑器中配置「评估级 Grader」以评估能力分析和可能结果的质量
                  </Text>
                </div>
              )
            }
          ]}
        />
        </Card>
      </div>

      {/* Trial 详情弹窗 */}
      <Modal
        title={`Trial #${selectedTrial?.trial_number} 详情`}
        open={trialModalVisible}
        onCancel={() => {
          setTrialModalVisible(false);
          setSelectedTrial(null);
        }}
        footer={null}
        width={900}
      >
        <Spin spinning={loadingTrial}>
          {selectedTrial && (
            <div>
              <Descriptions bordered size="small" column={2} style={{ marginBottom: '16px' }}>
                <Descriptions.Item label="场景">{selectedTrial.scenario_title}</Descriptions.Item>
                <Descriptions.Item label="Simulator">{selectedTrial.simulator_name}</Descriptions.Item>
                <Descriptions.Item label="状态">
                  <Tag color={selectedTrial.status === 'completed' ? 'success' : 'error'}>
                    {selectedTrial.status}
                  </Tag>
                </Descriptions.Item>
                <Descriptions.Item label="对话轮数">
                  {selectedTrial.messages ? Math.floor(selectedTrial.messages.length / 2) : 0} / {selectedTrial.max_turns || '-'}
                </Descriptions.Item>
              </Descriptions>

              {/* 评分详情 */}
              {/* 🆕 ManaSim 评估结果（如果有） */}
              {(selectedTrial.evaluation_analysis_result || selectedTrial.evaluation_outcome_result) && (
                <Card 
                  title={
                    <Space>
                      <span>🎯 ManaSim 评估结果</span>
                      {selectedTrial.evaluation_status === 'completed' && <Tag color="green">已完成</Tag>}
                      {selectedTrial.evaluation_status === 'failed' && <Tag color="red">失败</Tag>}
                      {selectedTrial.evaluation_status === 'skipped' && <Tag color="orange">已跳过</Tag>}
                    </Space>
                  }
                  size="small" 
                  style={{ marginBottom: '16px' }}
                >
                  <Collapse size="small" ghost defaultActiveKey={[]}>
                    <Collapse.Panel 
                      header={<Text strong>📈 能力分析结果</Text>} 
                      key="analysis"
                    >
                      {selectedTrial.evaluation_analysis_result ? (
                        <pre style={{ 
                          fontSize: '12px', 
                          background: '#f5f5f5', 
                          padding: '12px', 
                          borderRadius: '4px',
                          maxHeight: '300px',
                          overflow: 'auto',
                          whiteSpace: 'pre-wrap',
                          margin: 0
                        }}>
                          {selectedTrial.evaluation_analysis_result}
                        </pre>
                      ) : (
                        <Text type="secondary">无能力分析结果</Text>
                      )}
                    </Collapse.Panel>
                    <Collapse.Panel 
                      header={<Text strong>💼 可能业务结果</Text>} 
                      key="outcome"
                    >
                      {selectedTrial.evaluation_outcome_result ? (
                        <Paragraph style={{ 
                          background: '#f5f5f5', 
                          padding: '12px', 
                          borderRadius: '4px',
                          margin: 0
                        }}>
                          {selectedTrial.evaluation_outcome_result}
                        </Paragraph>
                      ) : (
                        <Text type="secondary">无可能业务结果</Text>
                      )}
                    </Collapse.Panel>
                  </Collapse>
                  {selectedTrial.evaluation_error && (
                    <Alert 
                      message="评估错误" 
                      description={selectedTrial.evaluation_error}
                      type="error"
                      showIcon
                      style={{ marginTop: '8px' }}
                    />
                  )}
                </Card>
              )}

              <Card title="📊 评分详情" size="small" style={{ marginBottom: '16px' }}>
                {/* 🆕 分类展示：先对话级，后评估级 */}
                {(() => {
                  const conversationGrades = selectedTrial.grades.filter(g => !g.grader_type || g.grader_type === 'conversation');
                  const evaluationGrades = selectedTrial.grades.filter(g => g.grader_type === 'evaluation');
                  return (
                    <>
                      {conversationGrades.length > 0 && (
                        <div style={{ marginBottom: evaluationGrades.length > 0 ? 16 : 0 }}>
                          <Text type="secondary" style={{ fontSize: 12, marginBottom: 8, display: 'block' }}>
                            💬 对话级评分（{conversationGrades.length}个）
                          </Text>
                          {conversationGrades.map(grade => renderGradeItem(grade, selectedTrial))}
                        </div>
                      )}
                      {evaluationGrades.length > 0 && (
                        <div>
                          <Text type="secondary" style={{ fontSize: 12, marginBottom: 8, display: 'block', color: '#722ed1' }}>
                            🎯 评估级评分（{evaluationGrades.length}个） - 评估 ManaSim 输出质量
                          </Text>
                          {evaluationGrades.map(grade => renderGradeItem(grade, selectedTrial))}
                        </div>
                      )}
                      {conversationGrades.length === 0 && evaluationGrades.length === 0 && (
                        <Empty description="暂无评分数据" />
                      )}
                    </>
                  );
                })()}
              </Card>

              {/* 🔥 历史诊断报告 */}
              {diagnosisHistory.length > 0 && (
                <Card 
                  title={
                    <Space>
                      <BulbOutlined style={{ color: '#722ed1' }} />
                      <span>历史诊断报告</span>
                      <Tag color="purple">{diagnosisHistory.length}</Tag>
                    </Space>
                  } 
                  size="small" 
                  style={{ marginBottom: '16px' }}
                  loading={loadingHistory}
                >
                  {diagnosisHistory.map((report, index) => (
                    <div 
                      key={report.id} 
                      style={{ 
                        padding: '12px', 
                        borderBottom: index < diagnosisHistory.length - 1 ? '1px solid #f0f0f0' : 'none',
                        cursor: 'pointer',
                        transition: 'background 0.2s'
                      }}
                      onClick={() => handleViewDiagnosis(report)}
                      onMouseEnter={(e) => e.currentTarget.style.background = '#fafafa'}
                      onMouseLeave={(e) => e.currentTarget.style.background = 'transparent'}
                    >
                      <Space direction="vertical" style={{ width: '100%' }} size={4}>
                        <Space style={{ width: '100%', justifyContent: 'space-between' }}>
                          <Space>
                            {/* 诊断器类型标签 */}
                            <Tag color={
                              report.diagnoser_type === 'conversation' ? 'blue' :
                              report.diagnoser_type === 'analysis' ? 'green' :
                              report.diagnoser_type === 'outcome' ? 'orange' :
                              report.diagnoser_type === 'scenario' ? 'purple' : 'default'
                            } style={{ fontSize: '10px' }}>
                              {report.diagnoser_type === 'conversation' ? '💬 对话' :
                               report.diagnoser_type === 'analysis' ? '📊 能力分析' :
                               report.diagnoser_type === 'outcome' ? '🎯 可能结果' :
                               report.diagnoser_type === 'scenario' ? '⚙️ 场景' : '诊断'}
                            </Tag>
                            <Text strong style={{ color: '#722ed1' }}>
                              {report.problem_summary}
                            </Text>
                          </Space>
                          <Text type="secondary" style={{ fontSize: '11px' }}>
                            {new Date(report.created_at || '').toLocaleString()}
                          </Text>
                        </Space>
                        <Space size={4} wrap>
                          {report.problematic_turns?.slice(0, 3).map(turn => (
                            <Tag key={turn} color="red" style={{ fontSize: '10px' }}>轮次 {turn}</Tag>
                          ))}
                          {report.suggestions?.length > 0 && (
                            <Tag color="blue" style={{ fontSize: '10px' }}>{report.suggestions.length} 条建议</Tag>
                          )}
                          <Tag style={{ fontSize: '10px' }}>{report.model_used}</Tag>
                        </Space>
                      </Space>
                    </div>
                  ))}
                </Card>
              )}

              {/* 🔥 LLM 调用记录 + 节点级评分（合并为一张表） */}
              {selectedTrial.llm_calls && selectedTrial.llm_calls.length > 0 && (() => {
                // 计算 LLM 调用统计
                const llmStats = {
                  totalCalls: selectedTrial.llm_calls.length,
                  totalPromptTokens: selectedTrial.llm_calls.reduce((sum, c) => sum + (c.prompt_tokens || 0), 0),
                  totalCompletionTokens: selectedTrial.llm_calls.reduce((sum, c) => sum + (c.completion_tokens || 0), 0),
                  totalDurationMs: selectedTrial.llm_calls.reduce((sum, c) => sum + (c.duration_ms || 0), 0),
                  byNodeType: new Map<string, { calls: number; promptTokens: number; completionTokens: number; durationMs: number }>()
                };
                llmStats.totalCalls = selectedTrial.llm_calls.length;
                
                // 按节点类型汇总
                selectedTrial.llm_calls.forEach(call => {
                  const nodeType = call.node_type_display || call.node_type || '未知';
                  if (!llmStats.byNodeType.has(nodeType)) {
                    llmStats.byNodeType.set(nodeType, { calls: 0, promptTokens: 0, completionTokens: 0, durationMs: 0 });
                  }
                  const stats = llmStats.byNodeType.get(nodeType)!;
                  stats.calls++;
                  stats.promptTokens += call.prompt_tokens || 0;
                  stats.completionTokens += call.completion_tokens || 0;
                  stats.durationMs += call.duration_ms || 0;
                });

                const nodeTypeBreakdown = Array.from(llmStats.byNodeType.entries()).map(([name, stats]) => ({
                  name,
                  ...stats,
                  totalTokens: stats.promptTokens + stats.completionTokens,
                  avgTokens: stats.calls > 0 ? Math.round((stats.promptTokens + stats.completionTokens) / stats.calls) : 0,
                  avgDurationMs: stats.calls > 0 ? Math.round(stats.durationMs / stats.calls) : 0
                })).sort((a, b) => b.avgDurationMs - a.avgDurationMs);

                return (
                <Collapse style={{ marginBottom: '16px' }}>
                  <Collapse.Panel 
                    key="llm-calls" 
                    header={
                      <Space wrap>
                        <ThunderboltOutlined style={{ color: '#1890ff' }} />
                        <Text strong>LLM 调用记录</Text>
                        <Tag color="blue">{llmStats.totalCalls} 次</Tag>
                        <Tooltip title={`输入: ${llmStats.totalPromptTokens.toLocaleString()} / 输出: ${llmStats.totalCompletionTokens.toLocaleString()}`}>
                          <Tag color="cyan">
                            📊 {((llmStats.totalPromptTokens + llmStats.totalCompletionTokens) / 1000).toFixed(1)}k tokens
                          </Tag>
                        </Tooltip>
                        <Tag color="purple">
                          ⏱️ {(llmStats.totalDurationMs / 1000).toFixed(1)}s
                        </Tag>
                        {selectedTrial.node_grades && selectedTrial.node_grades.length > 0 && (
                          <Tag color="orange">{selectedTrial.node_grades.length} 个节点级评分</Tag>
                        )}
                      </Space>
                    }
                  >
                    {/* 按节点类型汇总统计（列表形式，展示平均值） */}
                    <Table
                      dataSource={nodeTypeBreakdown}
                      rowKey="name"
                      size="small"
                      pagination={false}
                      style={{ marginBottom: 16 }}
                      title={() => <Text strong style={{ fontSize: 12 }}>📈 按节点类型汇总（平均值）</Text>}
                      columns={[
                        {
                          title: '节点类型',
                          dataIndex: 'name',
                          key: 'name',
                          render: (name: string) => <Text strong style={{ fontSize: 12 }}>{name}</Text>
                        },
                        {
                          title: '调用次数',
                          dataIndex: 'calls',
                          key: 'calls',
                          width: 80,
                          align: 'center' as const,
                          render: (v: number) => <Tag color="blue">{v}次</Tag>
                        },
                        {
                          title: '平均 Tokens',
                          dataIndex: 'avgTokens',
                          key: 'avgTokens',
                          width: 120,
                          align: 'right' as const,
                          sorter: (a: any, b: any) => a.avgTokens - b.avgTokens,
                          render: (v: number, record: any) => (
                            <Tooltip title={`总计: ${record.totalTokens.toLocaleString()} (输入: ${record.promptTokens.toLocaleString()} / 输出: ${record.completionTokens.toLocaleString()})`}>
                              <Text style={{ fontSize: 12 }}>{v.toLocaleString()}</Text>
                            </Tooltip>
                          )
                        },
                        {
                          title: '平均耗时',
                          dataIndex: 'avgDurationMs',
                          key: 'avgDurationMs',
                          width: 100,
                          align: 'right' as const,
                          defaultSortOrder: 'descend' as const,
                          sorter: (a: any, b: any) => a.avgDurationMs - b.avgDurationMs,
                          render: (v: number, record: any) => {
                            const sec = v / 1000;
                            const color = sec > 5 ? '#ff4d4f' : sec > 2 ? '#faad14' : '#52c41a';
                            return (
                              <Tooltip title={`总计: ${(record.durationMs / 1000).toFixed(1)}s`}>
                                <Text style={{ fontSize: 12, color, fontWeight: 500 }}>
                                  {sec < 1 ? `${v}ms` : `${sec.toFixed(2)}s`}
                                </Text>
                              </Tooltip>
                            );
                          }
                        }
                      ]}
                    />
                    
                    <Table
                      dataSource={selectedTrial.llm_calls}
                      rowKey="id"
                      size="small"
                      pagination={false}
                      columns={[
                        {
                          title: '轮次',
                          dataIndex: 'turn_number',
                          key: 'turn_number',
                          width: 60,
                          render: (n: number) => <Tag color="blue">#{n}</Tag>
                        },
                        {
                          title: '节点类型',
                          dataIndex: 'node_type_display',
                          key: 'node_type_display',
                          width: 140,
                          render: (text: string) => <Tag>{text}</Tag>
                        },
                        {
                          title: '模型',
                          dataIndex: 'model_used',
                          key: 'model_used',
                          width: 100,
                          render: (text: string) => <Text type="secondary" style={{ fontSize: '11px' }}>{text?.split('/').pop() || text}</Text>
                        },
                        {
                          title: <Tooltip title="输入 / 输出 Tokens">Tokens</Tooltip>,
                          key: 'tokens',
                          width: 100,
                          render: (_: any, record: any) => {
                            const { prompt_tokens, completion_tokens, total_tokens } = record;
                            if (!total_tokens) return <Text type="secondary" style={{ fontSize: 10 }}>-</Text>;
                            return (
                              <Space direction="vertical" size={0}>
                                <Text style={{ fontSize: 11 }}>
                                  <Text type="secondary">{prompt_tokens?.toLocaleString() || 0}</Text>
                                  <Text type="secondary" style={{ margin: '0 2px' }}>/</Text>
                                  <Text style={{ color: '#1890ff' }}>{completion_tokens?.toLocaleString() || 0}</Text>
                                </Text>
                                <Text type="secondary" style={{ fontSize: 9 }}>
                                  总: {total_tokens > 1000 ? `${(total_tokens / 1000).toFixed(1)}k` : total_tokens}
                                </Text>
                              </Space>
                            );
                          }
                        },
                        {
                          title: '耗时',
                          dataIndex: 'duration_ms',
                          key: 'duration_ms',
                          width: 70,
                          render: (ms: number) => {
                            if (!ms) return <Text type="secondary" style={{ fontSize: 10 }}>-</Text>;
                            const sec = ms / 1000;
                            const color = sec > 10 ? '#ff4d4f' : sec > 5 ? '#faad14' : '#52c41a';
                            return (
                              <Text style={{ fontSize: 11, color }}>
                                {sec < 1 ? `${ms}ms` : `${sec.toFixed(1)}s`}
                              </Text>
                            );
                          }
                        },
                        {
                          title: '节点级评分',
                          key: 'node_grade',
                          width: 200,
                          render: (_: any, record: any) => {
                            // 检查是否配置了节点级 Grader
                            const hasNodeGraders = selectedTrial.node_grades && selectedTrial.node_grades.length > 0;
                            
                            // 通过 llm_call_id 查找对应的节点级评分
                            const grades = selectedTrial.node_grades?.filter(
                              (ng: any) => ng.llm_call_id === record.id
                            ) || [];
                            
                            if (grades.length === 0) {
                              // 如果整个 Trial 都没有节点级评分，说明没配置节点级 Grader
                              if (!hasNodeGraders) {
                                return <Text type="secondary" style={{ fontSize: '10px', color: '#999' }}>未配置</Text>;
                              }
                              return <Text type="secondary" style={{ fontSize: '11px' }}>-</Text>;
                            }
                            
                            return (
                              <Space direction="vertical" size={2} style={{ width: '100%' }}>
                                {grades.map((grade: any) => (
                                  <Tooltip 
                                    key={grade.id}
                                    title={
                                      <div>
                                        <div><b>{grade.grader_name_snapshot}</b></div>
                                        <div style={{ marginTop: '4px' }}>{grade.reason || '无评分理由'}</div>
                                      </div>
                                    }
                                  >
                                    <Tag 
                                      color={getScoreColor(grade.score)} 
                                      style={{ 
                                        margin: 0, 
                                        fontSize: '10px',
                                        maxWidth: '180px',
                                        overflow: 'hidden',
                                        textOverflow: 'ellipsis',
                                        whiteSpace: 'nowrap'
                                      }}
                                    >
                                      ⭐{grade.score} {grade.grader_name_snapshot?.replace('节点评估-', '')}
                                    </Tag>
                                  </Tooltip>
                                ))}
                              </Space>
                            );
                          }
                        },
                        {
                          title: '详情',
                          key: 'action',
                          width: 50,
                          render: (_: any, record: any) => (
                            <Popover
                              title={record.node_type_display}
                              trigger="click"
                              placement="left"
                              content={
                                <div style={{ maxWidth: '500px', maxHeight: '400px', overflow: 'auto' }}>
                                  <Divider orientation="left" style={{ margin: '8px 0', fontSize: '12px' }}>System Prompt</Divider>
                                  <pre style={{ 
                                    fontSize: '11px', 
                                    background: '#f5f5f5', 
                                    padding: '8px', 
                                    borderRadius: '4px',
                                    maxHeight: '300px',
                                    overflow: 'auto',
                                    whiteSpace: 'pre-wrap',
                                    wordBreak: 'break-word'
                                  }}>
                                    {record.system_prompt || '-'}
                                  </pre>
                                  <Divider orientation="left" style={{ margin: '8px 0', fontSize: '12px' }}>User Message</Divider>
                                  <pre style={{ 
                                    fontSize: '11px', 
                                    background: '#e6f7ff', 
                                    padding: '8px', 
                                    borderRadius: '4px',
                                    maxHeight: '200px',
                                    overflow: 'auto',
                                    whiteSpace: 'pre-wrap',
                                    wordBreak: 'break-word'
                                  }}>
                                    {record.user_message || '-'}
                                  </pre>
                                  <Divider orientation="left" style={{ margin: '8px 0', fontSize: '12px' }}>LLM Output</Divider>
                                  <pre style={{ 
                                    fontSize: '11px', 
                                    background: '#f6ffed', 
                                    padding: '8px', 
                                    borderRadius: '4px',
                                    maxHeight: '200px',
                                    overflow: 'auto',
                                    whiteSpace: 'pre-wrap',
                                    wordBreak: 'break-word'
                                  }}>
                                    {record.llm_output || '-'}
                                  </pre>
                                  {/* 🔥 显示该调用的节点级评分详情 */}
                                  {(() => {
                                    const grades = selectedTrial.node_grades?.filter(
                                      (ng: any) => ng.llm_call_id === record.id
                                    ) || [];
                                    if (grades.length === 0) return null;
                                    return (
                                      <>
                                        <Divider orientation="left" style={{ margin: '8px 0', fontSize: '12px' }}>节点级评分</Divider>
                                        {grades.map((grade: any) => (
                                          <div key={grade.id} style={{ 
                                            padding: '8px', 
                                            background: '#fffbe6', 
                                            borderRadius: '4px',
                                            marginBottom: '8px'
                                          }}>
                                            <Space>
                                              <Text strong style={{ fontSize: '12px' }}>{grade.grader_name_snapshot}</Text>
                                              <Tag color={getScoreColor(grade.score)}>⭐{grade.score}</Tag>
                                            </Space>
                                            <div style={{ fontSize: '11px', color: '#666', marginTop: '4px' }}>
                                              {grade.reason || '无评分理由'}
                                            </div>
                                            {/* 🔥 显示 Grader 调用 LLM 的原始输入输出 */}
                                            {(grade.grader_prompt || grade.grader_output) && (
                                              <Collapse 
                                                size="small" 
                                                style={{ marginTop: '8px' }}
                                                items={[
                                                  {
                                                    key: 'grader_io',
                                                    label: <span style={{ fontSize: '11px' }}>📋 Grader LLM 调用详情</span>,
                                                    children: (
                                                      <div style={{ fontSize: '11px' }}>
                                                        {grade.grader_prompt && (
                                                          <>
                                                            <div style={{ fontWeight: 'bold', marginBottom: '4px', color: '#1890ff' }}>Grader Prompt:</div>
                                                            <pre style={{ 
                                                              background: '#f5f5f5', 
                                                              padding: '6px', 
                                                              borderRadius: '4px',
                                                              maxHeight: '150px',
                                                              overflow: 'auto',
                                                              whiteSpace: 'pre-wrap',
                                                              wordBreak: 'break-word',
                                                              fontSize: '10px',
                                                              margin: '0 0 8px 0'
                                                            }}>
                                                              {grade.grader_prompt}
                                                            </pre>
                                                          </>
                                                        )}
                                                        {grade.grader_output && (
                                                          <>
                                                            <div style={{ fontWeight: 'bold', marginBottom: '4px', color: '#52c41a' }}>Grader Output:</div>
                                                            <pre style={{ 
                                                              background: '#f6ffed', 
                                                              padding: '6px', 
                                                              borderRadius: '4px',
                                                              maxHeight: '100px',
                                                              overflow: 'auto',
                                                              whiteSpace: 'pre-wrap',
                                                              wordBreak: 'break-word',
                                                              fontSize: '10px',
                                                              margin: 0
                                                            }}>
                                                              {grade.grader_output}
                                                            </pre>
                                                          </>
                                                        )}
                                                      </div>
                                                    )
                                                  }
                                                ]}
                                              />
                                            )}
                                          </div>
                                        ))}
                                      </>
                                    );
                                  })()}
                                </div>
                              }
                            >
                              <a><EyeOutlined /></a>
                            </Popover>
                          )
                        }
                      ]}
                    />
                  </Collapse.Panel>
                </Collapse>
                );
              })()}

              {/* 对话历史 */}
              <Card 
                title={
                  <Space>
                    <span>💬 对话历史</span>
                    {selectedTrial.messages && selectedTrial.messages.length > 0 && (
                      <Text type="secondary" style={{ fontSize: 12 }}>
                        ({selectedTrial.messages.length} 条消息)
                      </Text>
                    )}
                  </Space>
                }
                size="small"
              >
                {selectedTrial.messages && selectedTrial.messages.length > 0 ? (
                  <div style={{ maxHeight: '500px', overflow: 'auto' }}>
                    {selectedTrial.messages.map((msg: TrialMessage, idx: number) => {
                      const isAssistant = msg.role === 'assistant';
                      const tmi = msg.cognitive_state;
                      const facilitator = msg.facilitator_output;
                      
                      // 🔥 计算当前消息对应的 turn_number 和节点类型
                      // 对话顺序：turn 1: user(0) -> assistant(1), turn 2: user(2) -> assistant(3), ...
                      const turnNumber = Math.floor(idx / 2) + 1;
                      const nodeType = isAssistant ? 'subordinate_response' : 'simulator';
                      
                      // 🔥 从 llm_calls 中匹配对应的 LLM 调用记录
                      const matchedCall = selectedTrial.llm_calls?.find(
                        (call: any) => call.turn_number === turnNumber && call.node_type === nodeType
                      );
                      
                      // 格式化时间戳
                      const formatTime = (timestamp: string) => {
                        if (!timestamp) return '-';
                        try {
                          const date = new Date(timestamp);
                          return date.toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
                        } catch {
                          return '-';
                        }
                      };
                      
                      // 提取 TMI 分数
                      const trustScore = tmi?.trust?.score ?? tmi?.trust?.level;
                      const mindsetScore = tmi?.mindset?.score ?? tmi?.mindset?.level;
                      const interestScore = tmi?.interest?.score ?? tmi?.interest?.level;
                      
                      // 从 facilitator_output 提取当轮的 TMI 更新原因（不是历史累积的）
                      const tmiUpdate = facilitator?.tmi_behavior_driver?.tmi_update;
                      const trustReason = tmiUpdate?.trust?.reason || '本轮无变化';
                      const mindsetReason = tmiUpdate?.mindset?.reason || '本轮无变化';
                      const interestReason = tmiUpdate?.interest?.reason || '本轮无变化';
                      
                      // 信息提取结果
                      const newInfo = facilitator?.info_extractor?.new_info || [];
                      
                      // TMI 详情内容
                      const tmiDetailContent = isAssistant && tmi ? (
                        <div style={{ maxWidth: '350px', fontSize: '12px' }}>
                          <div style={{ marginBottom: '8px' }}>
                            <b>🔒 Trust（信任度）: {trustScore ?? '-'}/5</b>
                            <div style={{ color: '#666', marginTop: '4px' }}>
                              {trustReason}
                            </div>
                          </div>
                          <Divider style={{ margin: '8px 0' }} />
                          <div style={{ marginBottom: '8px' }}>
                            <b>💭 Mindset（心态）: {mindsetScore ?? '-'}/5</b>
                            <div style={{ color: '#666', marginTop: '4px' }}>
                              {mindsetReason}
                            </div>
                          </div>
                          <Divider style={{ margin: '8px 0' }} />
                          <div style={{ marginBottom: '8px' }}>
                            <b>⭐ Interest（意愿）: {interestScore ?? '-'}/5</b>
                            <div style={{ color: '#666', marginTop: '4px' }}>
                              {interestReason}
                            </div>
                          </div>
                          {newInfo.length > 0 && (
                            <>
                              <Divider style={{ margin: '8px 0' }} />
                              <div>
                                <b>📝 本轮提取的新信息:</b>
                                <ul style={{ margin: '4px 0 0 16px', padding: 0 }}>
                                  {newInfo.map((info: string, i: number) => (
                                    <li key={i} style={{ color: '#666' }}>{info}</li>
                                  ))}
                                </ul>
                              </div>
                            </>
                          )}
                        </div>
                      ) : null;

                      return (
                      <div 
                        key={msg.id || idx} 
                        style={{ 
                          marginBottom: '16px',
                          padding: '12px',
                            background: isAssistant ? '#f6f8fa' : '#fff',
                          borderRadius: '8px',
                            border: '1px solid #e8e8e8',
                            display: 'flex',
                            gap: '12px'
                        }}
                      >
                          {/* 消息主体 */}
                          <div style={{ flex: 1 }}>
                        <Space style={{ marginBottom: '8px' }} wrap>
                              {isAssistant ? (
                            <Tag icon={<RobotOutlined />} color="blue">AI 下属</Tag>
                              ) : msg.role === 'user' || msg.role === 'simulator' ? (
                                <Tag icon={<UserOutlined />} color="green">领导 (Simulator)</Tag>
                          ) : (
                            <Tag color="default">{msg.role}</Tag>
                          )}
                              {/* 🔥 时间戳 */}
                              <Text type="secondary" style={{ fontSize: 11 }}>
                                <ClockCircleOutlined style={{ marginRight: 4 }} />
                                {formatTime(msg.timestamp)}
                              </Text>
                              {/* 🔥 LLM 成本（如果有匹配的调用记录） */}
                              {matchedCall && (
                                <Tooltip title={`输入: ${matchedCall.prompt_tokens?.toLocaleString() || 0} / 输出: ${matchedCall.completion_tokens?.toLocaleString() || 0}`}>
                                  <Tag style={{ fontSize: 10, padding: '0 4px' }}>
                                    📊 {matchedCall.total_tokens ? (matchedCall.total_tokens > 1000 ? `${(matchedCall.total_tokens / 1000).toFixed(1)}k` : matchedCall.total_tokens) : '-'} tok
                                  </Tag>
                                </Tooltip>
                              )}
                              {matchedCall?.duration_ms && (
                                <Tag 
                                  style={{ fontSize: 10, padding: '0 4px' }}
                                  color={matchedCall.duration_ms > 10000 ? 'error' : matchedCall.duration_ms > 5000 ? 'warning' : 'default'}
                                >
                                  ⏱️ {matchedCall.duration_ms > 1000 ? `${(matchedCall.duration_ms / 1000).toFixed(1)}s` : `${matchedCall.duration_ms}ms`}
                                </Tag>
                              )}
                        </Space>
                        <Paragraph style={{ margin: 0, whiteSpace: 'pre-wrap' }}>
                          {msg.content}
                        </Paragraph>
                      </div>
                          
                          {/* TMI 状态侧边栏（仅 AI 下属消息） */}
                          {isAssistant && tmi && (trustScore || mindsetScore || interestScore) && (
                            <div style={{ 
                              minWidth: '90px',
                              borderLeft: '1px solid #e8e8e8',
                              paddingLeft: '12px',
                              display: 'flex',
                              flexDirection: 'column',
                              gap: '4px'
                            }}>
                              <Popover 
                                content={tmiDetailContent} 
                                title="📊 TMI 状态详情"
                                trigger="click"
                                placement="left"
                              >
                                <div style={{ cursor: 'pointer' }}>
                                  <Tooltip title="Trust（信任度）">
                                    <Tag 
                                      color={trustScore && trustScore >= 4 ? 'success' : trustScore && trustScore <= 2 ? 'error' : 'default'}
                                      style={{ marginBottom: '2px', fontSize: '11px' }}
                                    >
                                      🔒 T: {trustScore ?? '-'}
                                    </Tag>
                                  </Tooltip>
                                  <Tooltip title="Mindset（心态）">
                                    <Tag 
                                      color={mindsetScore && mindsetScore >= 4 ? 'success' : mindsetScore && mindsetScore <= 2 ? 'error' : 'default'}
                                      style={{ marginBottom: '2px', fontSize: '11px' }}
                                    >
                                      💭 M: {mindsetScore ?? '-'}
                                    </Tag>
                                  </Tooltip>
                                  <Tooltip title="Interest（意愿）">
                                    <Tag 
                                      color={interestScore && interestScore >= 4 ? 'success' : interestScore && interestScore <= 2 ? 'error' : 'default'}
                                      style={{ fontSize: '11px' }}
                                    >
                                      ⭐ I: {interestScore ?? '-'}
                                    </Tag>
                                  </Tooltip>
                                  <div style={{ 
                                    fontSize: '10px', 
                                    color: '#1890ff', 
                                    marginTop: '4px',
                                    textAlign: 'center'
                                  }}>
                                    <InfoCircleOutlined /> 点击详情
                                  </div>
                                </div>
                              </Popover>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <Text type="secondary">暂无对话记录</Text>
                )}
              </Card>
            </div>
          )}
        </Spin>
      </Modal>

      {/* 🔥 智能诊断结果弹窗 */}
      <Modal
        title={
          <Space>
            <BulbOutlined style={{ color: '#722ed1' }} />
            <span>智能诊断报告</span>
            <Tag color="purple">AI 分析</Tag>
          </Space>
        }
        open={diagnosisModalVisible}
        onCancel={() => {
          setDiagnosisModalVisible(false);
          setDiagnosisResult(null);
        }}
        footer={[
          // 重新诊断按钮（下拉菜单）
          diagnosisResult?.trial_id && (
            <Dropdown
              key="rediagnose"
              menu={{
                items: [
                  {
                    key: 'quick-conversation',
                    label: '🔍 对话诊断（默认）',
                    onClick: () => {
                      setDiagnosisModalVisible(false);
                      if (diagnosisResult.grade_id) {
                        handleDiagnose(diagnosisResult.trial_id!, diagnosisResult.grade_id);
                      }
                    }
                  },
                  { type: 'divider' },
                  ...diagnosers.map(d => ({
                    key: d.id,
                    label: `${d.diagnoser_type === 'conversation' ? '💬' : d.diagnoser_type === 'analysis' ? '📊' : d.diagnoser_type === 'outcome' ? '🎯' : '⚙️'} ${d.name}`,
                    onClick: () => {
                      setDiagnosisModalVisible(false);
                      handleDiagnoseWithDiagnoser(d.id, diagnosisResult.trial_id!, diagnosisResult.grade_id);
                    }
                  }))
                ]
              }}
              trigger={['click']}
            >
              <Button icon={<BulbOutlined />}>
                重新诊断 ▾
              </Button>
            </Dropdown>
          ),
          <Button key="close" onClick={() => setDiagnosisModalVisible(false)}>
            关闭
          </Button>
        ]}
        width={700}
      >
        {diagnosisResult && (
          <div>
            {/* 问题概要 */}
            <Alert
              message="问题概要"
              description={diagnosisResult.problem_summary}
              type="error"
              showIcon
              style={{ marginBottom: '16px' }}
            />

            {/* 🆕 根据诊断器类型展示不同内容 */}
            {(() => {
              // 尝试从 llm_output 解析完整的诊断数据
              let parsedOutput: any = null;
              try {
                const jsonMatch = diagnosisResult.llm_output?.match(/```json\n([\s\S]*?)\n```/);
                if (jsonMatch) {
                  parsedOutput = JSON.parse(jsonMatch[1]);
                } else {
                  parsedOutput = JSON.parse(diagnosisResult.llm_output || '{}');
                }
              } catch (e) {
                console.warn('解析诊断输出失败:', e);
              }

              const diagnoserType = diagnosisResult.diagnoser_type || 'conversation';

              // 能力分析诊断器 或 可能结果诊断器
              if ((diagnoserType === 'analysis' || diagnoserType === 'outcome') && parsedOutput) {
                return (
                  <>
                    {/* 整体评分 */}
                    {parsedOutput.overall_score && (
                      <Card size="small" style={{ marginBottom: 16 }}>
                        <Space>
                          <Text strong>整体质量评分：</Text>
                          <Tag color={Number(parsedOutput.overall_score) >= 4 ? 'green' : Number(parsedOutput.overall_score) >= 3 ? 'orange' : 'red'} style={{ fontSize: 14 }}>
                            {parsedOutput.overall_score}/5
                          </Tag>
                          {parsedOutput.improvement_priority && (
                            <Text type="secondary">优先改进：{parsedOutput.improvement_priority}</Text>
                          )}
                        </Space>
                      </Card>
                    )}

                    {/* 质量问题 */}
                    {parsedOutput.quality_issues?.length > 0 && (
                      <Card title="📊 质量问题" size="small" style={{ marginBottom: 16 }}>
                        <List
                          size="small"
                          dataSource={parsedOutput.quality_issues}
                          renderItem={(issue: any, index: number) => (
                            <List.Item>
                              <div style={{ width: '100%' }}>
                                <Space style={{ marginBottom: 4 }}>
                                  <Tag color="red">{index + 1}</Tag>
                                  <Text strong>{issue.dimension}</Text>
                                </Space>
                                <Paragraph style={{ margin: '4px 0', paddingLeft: 24 }}>
                                  {issue.issue}
                                </Paragraph>
                                {issue.evidence && (
                                  <Paragraph type="secondary" style={{ margin: 0, paddingLeft: 24, fontSize: 12 }}>
                                    证据：{issue.evidence}
                                  </Paragraph>
                                )}
                              </div>
                            </List.Item>
                          )}
                        />
                      </Card>
                    )}

                    {/* 一致性检查（可能结果诊断器特有） */}
                    {parsedOutput.consistency_check && (
                      <Card title="🔗 一致性检查" size="small" style={{ marginBottom: 16 }}>
                        <Space direction="vertical" style={{ width: '100%' }}>
                          <Space>
                            <Text strong>是否一致：</Text>
                            <Tag color={parsedOutput.consistency_check.is_consistent ? 'green' : 'red'}>
                              {parsedOutput.consistency_check.is_consistent ? '✓ 一致' : '✗ 不一致'}
                            </Tag>
                          </Space>
                          {parsedOutput.consistency_check.inconsistencies?.length > 0 && (
                            <div>
                              <Text type="secondary">不一致之处：</Text>
                              <ul style={{ margin: '4px 0', paddingLeft: 20 }}>
                                {parsedOutput.consistency_check.inconsistencies.map((item: string, i: number) => (
                                  <li key={i}><Text>{item}</Text></li>
                                ))}
                              </ul>
                            </div>
                          )}
                        </Space>
                      </Card>
                    )}

                    {/* 提示词问题与建议 */}
                    {parsedOutput.prompt_issues?.length > 0 && (
                      <Card title="💡 提示词问题与改进建议" size="small" style={{ marginBottom: 16 }}>
                        <List
                          size="small"
                          dataSource={parsedOutput.prompt_issues}
                          renderItem={(issue: any, index: number) => (
                            <List.Item>
                              <div style={{ width: '100%' }}>
                                <Space style={{ marginBottom: 4 }}>
                                  <Tag color="blue">{index + 1}</Tag>
                                  <Text strong>问题：</Text>
                                  <Text>{issue.issue}</Text>
                                </Space>
                                {issue.suggested_fix && (
                                  <Paragraph style={{ margin: '4px 0 0 24px', background: '#f6ffed', padding: '8px 12px', borderRadius: 4 }}>
                                    <Text type="success">建议修改：</Text> {issue.suggested_fix}
                                  </Paragraph>
                                )}
                              </div>
                            </List.Item>
                          )}
                        />
                      </Card>
                    )}
                  </>
                );
              }

              // 场景设定诊断器
              if (diagnoserType === 'scenario' && parsedOutput) {
                return (
                  <>
                    {/* 🔥 整体评分 + 一句话总评 */}
                    {(parsedOutput.overall_score || parsedOutput.summary) && (
                      <Card size="small" style={{ marginBottom: 16 }}>
                        <Space direction="vertical" style={{ width: '100%' }}>
                          {parsedOutput.overall_score && (
                            <Space>
                              <Text strong>场景设计评分：</Text>
                              <Tag color={Number(parsedOutput.overall_score) >= 4 ? 'green' : Number(parsedOutput.overall_score) >= 3 ? 'orange' : 'red'} style={{ fontSize: 16, padding: '4px 12px' }}>
                                {parsedOutput.overall_score}/5
                              </Tag>
                            </Space>
                          )}
                          {parsedOutput.summary && (
                            <Text>{parsedOutput.summary}</Text>
                          )}
                        </Space>
                      </Card>
                    )}

                    {/* 🔥 维度评分 */}
                    {parsedOutput.dimension_scores && (
                      <Card title="📊 各维度评分" size="small" style={{ marginBottom: 16 }}>
                        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 8 }}>
                          {Object.entries(parsedOutput.dimension_scores).map(([key, val]: [string, any]) => {
                            const labels: Record<string, string> = {
                              goal_clarity: '目标清晰度',
                              role_authenticity: '角色真实度',
                              difficulty_balance: '难度合理性',
                              scenario_completeness: '场景完整度',
                              assessment_focus: '考核聚焦度'
                            };
                            return (
                              <div key={key} style={{ padding: '8px 12px', background: '#fafafa', borderRadius: 6 }}>
                                <Space direction="vertical" size={2} style={{ width: '100%' }}>
                                  <Space>
                                    <Text strong>{labels[key] || key}</Text>
                                    <Tag color={val?.score >= 4 ? 'green' : val?.score >= 3 ? 'orange' : 'red'}>
                                      {val?.score}/5
                                    </Tag>
                                  </Space>
                                  {val?.comment && (
                                    <Text type="secondary" style={{ fontSize: 12 }}>{val.comment}</Text>
                                  )}
                                </Space>
                              </div>
                            );
                          })}
                        </div>
                      </Card>
                    )}

                    {/* 🔥 Trial 洞察 */}
                    {parsedOutput.trial_insights && (
                      <Card title="📈 从 Trial 结果看出的问题" size="small" style={{ marginBottom: 16 }}>
                        <Space direction="vertical" style={{ width: '100%' }}>
                          {parsedOutput.trial_insights.pattern && (
                            <div>
                              <Text strong>问题模式：</Text>
                              <Paragraph style={{ margin: '4px 0 0 0' }}>{parsedOutput.trial_insights.pattern}</Paragraph>
                            </div>
                          )}
                          {parsedOutput.trial_insights.implication && (
                            <div>
                              <Text strong>说明场景的问题：</Text>
                              <Paragraph style={{ margin: '4px 0 0 0' }}>{parsedOutput.trial_insights.implication}</Paragraph>
                            </div>
                          )}
                        </Space>
                      </Card>
                    )}

                    {/* 🔥 字段改进建议 */}
                    {parsedOutput.field_improvements?.length > 0 && (
                      <Card title="🔧 字段改进建议" size="small" style={{ marginBottom: 16 }}>
                        <List
                          size="small"
                          dataSource={parsedOutput.field_improvements}
                          renderItem={(imp: any) => (
                            <List.Item style={{ display: 'block', padding: '12px 0' }}>
                              <div>
                                <Space style={{ marginBottom: 8 }}>
                                  <Tag color={imp.priority === 'high' ? 'red' : imp.priority === 'medium' ? 'orange' : 'blue'}>
                                    {imp.priority === 'high' ? '高优先' : imp.priority === 'medium' ? '中优先' : '低优先'}
                                  </Tag>
                                  <Tag color="purple">{imp.field}</Tag>
                                </Space>
                                {imp.current_value_summary && (
                                  <Paragraph type="secondary" style={{ margin: '0 0 4px 0', fontSize: 12 }}>
                                    当前值：{imp.current_value_summary}
                                  </Paragraph>
                                )}
                                {imp.problem && (
                                  <Paragraph style={{ margin: '0 0 4px 0' }}>
                                    <Text type="danger">问题：</Text>{imp.problem}
                                  </Paragraph>
                                )}
                                {imp.improvement && (
                                  <Paragraph style={{ margin: '0 0 4px 0' }}>
                                    <Text type="success">改进：</Text>{imp.improvement}
                                  </Paragraph>
                                )}
                                {imp.example && (
                                  <div style={{ background: '#f6ffed', padding: '8px 12px', borderRadius: 4, marginTop: 4 }}>
                                    <Text style={{ fontSize: 12 }}>💡 示例：{imp.example}</Text>
                                  </div>
                                )}
                              </div>
                            </List.Item>
                          )}
                        />
                      </Card>
                    )}

                    {/* 🔥 优先行动 Top 3 */}
                    {parsedOutput.top_3_actions?.length > 0 && (
                      <Card title="🎯 优先行动 Top 3" size="small" style={{ marginBottom: 16 }}>
                        <List
                          size="small"
                          dataSource={parsedOutput.top_3_actions}
                          renderItem={(action: string, index: number) => (
                            <List.Item>
                              <Space>
                                <Tag color="red" style={{ fontWeight: 'bold' }}>{index + 1}</Tag>
                                <Text>{action}</Text>
                              </Space>
                            </List.Item>
                          )}
                        />
                      </Card>
                    )}
                  </>
                );
              }

              // 默认：对话诊断器
              return (
                <>
                  {/* 根本原因 */}
                  <Card 
                    title="🔍 根本原因分析" 
                    size="small" 
                    style={{ marginBottom: '16px' }}
                  >
                    <Paragraph style={{ margin: 0 }}>
                      {diagnosisResult.root_cause || parsedOutput?.root_cause || '无法确定根本原因'}
                    </Paragraph>
                  </Card>

                  {/* 问题定位 */}
                  <Row gutter={16} style={{ marginBottom: '16px' }}>
                    <Col span={12}>
                      <Card title="📍 问题轮次" size="small">
                        {(diagnosisResult.problematic_turns?.length > 0 || parsedOutput?.problematic_turns?.length > 0) ? (
                          <Space wrap>
                            {(diagnosisResult.problematic_turns || parsedOutput?.problematic_turns || []).map((turn: number) => (
                              <Tag key={turn} color="red">第 {turn} 轮</Tag>
                            ))}
                          </Space>
                        ) : (
                          <Text type="secondary">无法确定具体轮次</Text>
                        )}
                      </Card>
                    </Col>
                    <Col span={12}>
                      <Card title="🔧 问题节点" size="small">
                        {(diagnosisResult.problematic_nodes?.length > 0 || parsedOutput?.problematic_nodes?.length > 0 || parsedOutput?.problematic_prompts?.length > 0) ? (
                          <Space wrap>
                            {(diagnosisResult.problematic_nodes || parsedOutput?.problematic_nodes || parsedOutput?.problematic_prompts || []).map((node: string) => (
                              <Tag key={node} color="orange">{node}</Tag>
                            ))}
                          </Space>
                        ) : (
                          <Text type="secondary">无法确定具体节点</Text>
                        )}
                      </Card>
                    </Col>
                  </Row>

                  {/* 改进建议 */}
                  <Card 
                    title="💡 改进建议" 
                    size="small" 
                    style={{ marginBottom: '16px' }}
                  >
                    {(diagnosisResult.suggestions?.length > 0 || parsedOutput?.suggestions?.length > 0) ? (
                      <List
                        size="small"
                        dataSource={diagnosisResult.suggestions?.length > 0 ? diagnosisResult.suggestions : parsedOutput?.suggestions || []}
                        renderItem={(item: string, index: number) => (
                          <List.Item>
                            <Space>
                              <Tag color="blue">{index + 1}</Tag>
                              <Text>{item}</Text>
                            </Space>
                          </List.Item>
                        )}
                      />
                    ) : (
                      <Text type="secondary">暂无具体建议</Text>
                    )}
                  </Card>

                  {/* 提示词问题（如果有） */}
                  {parsedOutput?.prompt_issues?.length > 0 && (
                    <Card title="📝 提示词问题" size="small" style={{ marginBottom: 16 }}>
                      <List
                        size="small"
                        dataSource={parsedOutput.prompt_issues}
                        renderItem={(issue: any, index: number) => (
                          <List.Item>
                            <div style={{ width: '100%' }}>
                              <Space style={{ marginBottom: 4 }}>
                                <Tag color="purple">{index + 1}</Tag>
                                <Text>{issue.issue}</Text>
                              </Space>
                              {issue.suggested_fix && (
                                <Paragraph style={{ margin: '4px 0 0 24px', background: '#f6ffed', padding: '8px 12px', borderRadius: 4 }}>
                                  <Text type="success">建议：</Text> {issue.suggested_fix}
                                </Paragraph>
                              )}
                            </div>
                          </List.Item>
                        )}
                      />
                    </Card>
                  )}
                </>
              );
            })()}

            {/* 证据依据 */}
            {diagnosisResult.evidence && (
              <Card title="📋 证据依据" size="small" style={{ marginBottom: '16px' }}>
                <Paragraph 
                  type="secondary" 
                  style={{ margin: 0, fontSize: '12px' }}
                  ellipsis={{ rows: 5, expandable: true, symbol: '展开' }}
                >
                  {diagnosisResult.evidence}
                </Paragraph>
              </Card>
            )}

            {/* 🔥 LLM 原始输入输出 */}
            <Collapse ghost>
              <Collapse.Panel 
                header={
                  <Space>
                    <ThunderboltOutlined />
                    <Text type="secondary">查看 LLM 原始调用</Text>
                  </Space>
                } 
                key="llm-raw"
              >
                <Card title="System Prompt" size="small" style={{ marginBottom: '8px' }}>
                  <pre style={{ 
                    fontSize: '11px', 
                    background: '#f5f5f5', 
                    padding: '8px', 
                    borderRadius: '4px',
                    maxHeight: '200px',
                    overflow: 'auto',
                    whiteSpace: 'pre-wrap',
                    wordBreak: 'break-word',
                    margin: 0
                  }}>
                    {diagnosisResult.llm_input?.system_prompt || '-'}
                  </pre>
                </Card>
                <Card title="User Message（诊断输入）" size="small" style={{ marginBottom: '8px' }}>
                  <pre style={{ 
                    fontSize: '11px', 
                    background: '#e6f7ff', 
                    padding: '8px', 
                    borderRadius: '4px',
                    maxHeight: '300px',
                    overflow: 'auto',
                    whiteSpace: 'pre-wrap',
                    wordBreak: 'break-word',
                    margin: 0
                  }}>
                    {diagnosisResult.llm_input?.user_message || '-'}
                  </pre>
                </Card>
                <Card title="LLM Output（原始输出）" size="small">
                  <pre style={{ 
                    fontSize: '11px', 
                    background: '#f6ffed', 
                    padding: '8px', 
                    borderRadius: '4px',
                    maxHeight: '300px',
                    overflow: 'auto',
                    whiteSpace: 'pre-wrap',
                    wordBreak: 'break-word',
                    margin: 0
                  }}>
                    {diagnosisResult.llm_output || '-'}
                  </pre>
                </Card>
              </Collapse.Panel>
            </Collapse>
          </div>
        )}
      </Modal>
    </div>
  );
};

export default RunDetail;
