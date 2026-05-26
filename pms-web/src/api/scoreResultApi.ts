import apiClient from './client'
import type { AxiosResponse } from 'axios'

// 后端统一响应格式
interface BackendResponse<T = any> {
  code: number
  message: string
  data: T
}

// 绩效状态类型
export type ScoreStatus = 'PENDING' | 'COMPLETED' | 'APPROVED' | 'REJECTED'

// 绩效等级类型
export type ScoreGrade = 'A' | 'B' | 'C' | 'D' | 'E'

// 绩效结果列表项
export interface ScoreResultItem {
  id: number
  year: number
  month: number
  name: string
  salesman_id: string
  dept: string
  group: string
  post: string
  score: number
  performance_amount: number  // 绩效金额
  grade: ScoreGrade
  status: ScoreStatus
  created_at: string
  updated_at: string
}

// 绩效结果列表响应
export interface ScoreResultListResponse {
  items: ScoreResultItem[]
  total: number
  page: number
  page_size: number
}

// 员工信息
export interface EmployeeInfo {
  dept: string
  group: string
  name: string
  post: string
  salesman_id: string
}

// 计算结果项
export interface SummaryResultItem {
  field_key: string
  field_name: string
  field_value: number
}

// 绩效结果详情
export interface ScoreResultDetail extends ScoreResultItem {
  employee_info: EmployeeInfo
  source_metrics: Record<string, number>
  calculated_metrics: Record<string, number>
  calculation_result: {
    score: number
    grade: ScoreGrade
    final_performance_score: number
    total_commission: number
  }
  summary_results_cn: SummaryResultItem[]
  input_data?: Record<string, any>  // 模拟器测试数据
  execution_id?: string  // 执行ID，用于验证接口
}

// 期间
export interface Period {
  year: number
  month: number
}

// 绩效统计
export interface ScoreStats {
  total_count: number
  completed_count: number
  pending_count: number
  avg_score: number
  max_score: number
  min_score: number
  grade_distribution: Record<ScoreGrade, number>
}

// 获取绩效结果列表参数
export interface GetScoreResultListParams {
  page?: number
  page_size?: number
  year?: number
  month?: number
  name?: string
  dept?: string
  group?: string
  post?: string
  status?: ScoreStatus
  score_min?: number
  score_max?: number
}

/**
 * 获取绩效结果列表
 */
export const getScoreResultList = async (
  params: GetScoreResultListParams
): Promise<AxiosResponse<BackendResponse<ScoreResultListResponse>>> => {
  return apiClient.get('/score-result/list', { params })
}

/**
 * 获取绩效结果详情
 */
export const getScoreResultDetail = async (
  id: number
): Promise<AxiosResponse<BackendResponse<ScoreResultDetail>>> => {
  return apiClient.get(`/score-result/${id}`)
}

/**
 * 获取可用期间列表
 */
export const getScoreResultPeriods = async (): Promise<AxiosResponse<BackendResponse<Period[]>>> => {
  return apiClient.get('/score-result/periods')
}

/**
 * 获取绩效统计
 */
export const getScoreStats = async (
  year: number,
  month: number
): Promise<AxiosResponse<BackendResponse<ScoreStats>>> => {
  return apiClient.get('/score-result/stats', { params: { year, month } })
}

// 验证结果响应
export interface ValidateResultResponse {
  result: Record<string, any>           // 规则计算结果
  trace: Record<string, any>            // 节点执行追踪
  performance: string                    // 性能指标
  graph_info: {
    graph_id: string
    graph_name: string
    template_id: number
    template_name: string
  }
}

/**
 * 结果验证 - 通过 execution_id 获取规则图，使用前端参数重新计算
 */
export const validateScoreResult = async (
  data: Record<string, any>
): Promise<AxiosResponse<BackendResponse<ValidateResultResponse>>> => {
  return apiClient.post('/score-result/validate', data)
}

/**
 * 导出绩效结果参数
 */
export interface ExportScoreResultParams {
  ids: number[]      // 记录ID列表
  year?: number      // 年份（用于标题）
  month?: number     // 月份（用于标题）
}

/**
 * 导出绩效结果
 * POST请求，返回文件流
 */
export const exportScoreResult = async (
  params: ExportScoreResultParams
): Promise<void> => {
  const response = await apiClient.post('/score-result/export', params, {
    responseType: 'blob',
  })

  // 创建下载链接
  const blob = new Blob([response.data], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
  })
  const url = window.URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url

  // 从响应头获取文件名，或使用默认文件名
  const contentDisposition = response.headers['content-disposition']
  let filename = `绩效结果_${params.year || ''}年${params.month || ''}月.xlsx`
  if (contentDisposition) {
    const filenameMatch = contentDisposition.match(/filename[^;=\n]*=((['"]).*?\2|[^;\n]*)/)
    if (filenameMatch && filenameMatch[1]) {
      filename = decodeURIComponent(filenameMatch[1].replace(/['"]/g, ''))
    }
  }

  link.setAttribute('download', filename)
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  window.URL.revokeObjectURL(url)
}