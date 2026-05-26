import apiClient from './client'
import type { AxiosResponse } from 'axios'

// 后端统一响应格式
interface BackendResponse<T = any> {
  code: number
  message: string
  data: T
}

// 分页响应
interface PaginatedResponse<T> {
  total: number
  page: number
  size: number
  list: T[]
}

// 执行状态类型
export type ExecutionStatus = 'PENDING' | 'RUNNING' | 'COMPLETED' | 'PARTIAL' | 'FAILED'

// 提交计算任务请求
export interface SubmitCalculationRequest {
  template_id: number
  year: number
  month: number
  department?: string
}

// 提交计算任务响应
export interface SubmitCalculationResponse {
  execution_id: string
  total_count: number
}

// 执行状态响应
export interface ExecutionStatusResponse {
  execution_id: string
  template_id: number
  template_name: string
  period: string
  department: string
  status: ExecutionStatus
  total_count: number
  success_count: number
  failed_count: number
  started_at: string
  finished_at: string
}

// 执行记录列表项
export interface ExecutionLogItem {
  execution_id: string
  template_name: string
  period: string
  department: string
  status: ExecutionStatus
  total_count: number
  success_count: number
  failed_count: number
  started_at: string
  finished_at: string
}

/**
 * 提交计算任务
 */
export const submitCalculation = async (
  data: SubmitCalculationRequest
): Promise<AxiosResponse<BackendResponse<SubmitCalculationResponse>>> => {
  return apiClient.post('/score-calculation/submit', data)
}

/**
 * 查询执行状态
 */
export const getExecutionStatus = async (
  executionId: string
): Promise<AxiosResponse<BackendResponse<ExecutionStatusResponse>>> => {
  return apiClient.get('/score-calculation/status', {
    params: { execution_id: executionId }
  })
}

/**
 * 获取执行记录列表
 */
export const getExecutionLogs = async (params: {
  year?: number
  month?: number
  status?: ExecutionStatus
  page?: number
  size?: number
}): Promise<AxiosResponse<BackendResponse<PaginatedResponse<ExecutionLogItem>>>> => {
  return apiClient.get('/score-calculation/logs', { params })
}