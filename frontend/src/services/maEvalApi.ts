/**
 * MA Eval API 客户端
 */

import axios from 'axios';
import { API_BASE_URL } from './api';
import type {
  MAEvalGrader,
  CreateMAEvalGraderRequest,
  UpdateMAEvalGraderRequest,
  MAEvalDefinition,
  MAEvalTask,
} from '../types/maEval';

const client = axios.create({
  baseURL: API_BASE_URL,
  timeout: 60000,
  headers: { 'Content-Type': 'application/json' },
});

interface ApiResponse<T> {
  success: boolean;
  data: T;
  error?: string;
  message?: string;
}

export const maEvalApi = {
  graders: {
    getAll: () =>
      client.get<ApiResponse<MAEvalGrader[]>>('/ma/eval/graders'),

    getById: (id: string) =>
      client.get<ApiResponse<MAEvalGrader>>(`/ma/eval/graders/${id}`),

    create: (data: CreateMAEvalGraderRequest) =>
      client.post<ApiResponse<MAEvalGrader>>('/ma/eval/graders', data),

    update: (id: string, data: UpdateMAEvalGraderRequest) =>
      client.put<ApiResponse<MAEvalGrader>>(`/ma/eval/graders/${id}`, data),

    delete: (id: string) =>
      client.delete<ApiResponse<void>>(`/ma/eval/graders/${id}`),
  },

  definitions: {
    getAll: () =>
      client.get<ApiResponse<MAEvalDefinition[]>>('/ma/eval/definitions'),

    getById: (id: string) =>
      client.get<ApiResponse<any>>(`/ma/eval/definitions/${id}`),

    create: (data: { name: string; description?: string }) =>
      client.post<ApiResponse<MAEvalDefinition>>('/ma/eval/definitions', data),

    update: (id: string, data: { name?: string; description?: string; is_active?: boolean }) =>
      client.put<ApiResponse<MAEvalDefinition>>(`/ma/eval/definitions/${id}`, data),

    delete: (id: string) =>
      client.delete<ApiResponse<void>>(`/ma/eval/definitions/${id}`),

    setGraders: (id: string, graderIds: string[]) =>
      client.put<ApiResponse<void>>(`/ma/eval/definitions/${id}/graders`, { grader_ids: graderIds }),
  },

  runs: {
    getAll: () =>
      client.get<ApiResponse<any[]>>('/ma/eval/runs'),

    getById: (id: string) =>
      client.get<ApiResponse<any>>(`/ma/eval/runs/${id}`),

    execute: (evalId: string) =>
      client.post<ApiResponse<{ run_id: string }>>(`/ma/eval/definitions/${evalId}/run`),

    stop: (id: string) =>
      client.post<ApiResponse<void>>(`/ma/eval/runs/${id}/stop`),

    delete: (id: string) =>
      client.delete<ApiResponse<void>>(`/ma/eval/runs/${id}`),

    batchDelete: (runIds: string[]) =>
      client.post<ApiResponse<void>>('/ma/eval/runs/batch-delete', { run_ids: runIds }),

    progressUrl: (id: string) =>
      `${API_BASE_URL}/ma/eval/runs/${id}/progress`,

    exportJsonUrl: (id: string) =>
      `${API_BASE_URL}/ma/eval/runs/${id}/export/json`,

    exportCsvUrl: (id: string) =>
      `${API_BASE_URL}/ma/eval/runs/${id}/export/csv`,
  },

  trials: {
    getById: (id: string) =>
      client.get<ApiResponse<any>>(`/ma/eval/trials/${id}`),
  },

  tasks: {
    create: (evalId: string, data: any) =>
      client.post<ApiResponse<MAEvalTask>>(`/ma/eval/definitions/${evalId}/tasks`, data),

    update: (id: string, data: any) =>
      client.put<ApiResponse<MAEvalTask>>(`/ma/eval/tasks/${id}`, data),

    delete: (id: string) =>
      client.delete<ApiResponse<void>>(`/ma/eval/tasks/${id}`),

    setGraders: (id: string, graderIds: string[]) =>
      client.put<ApiResponse<void>>(`/ma/eval/tasks/${id}/graders`, { grader_ids: graderIds }),

    setNodeGraders: (id: string, configs: { grader_id: string; node_type: string }[]) =>
      client.put<ApiResponse<void>>(`/ma/eval/tasks/${id}/node-graders`, { configs }),
  },
};
