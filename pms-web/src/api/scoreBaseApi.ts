import apiClient from './client'
import type { AxiosResponse } from 'axios'
import type { ApiResponse } from './apiResponse'

export interface BackendScoreBase {
  id: number
  name: string
  variable_key: string
  description: string
  score_type: string
  max_score: number | null
  period_start: string
  period_end: string
  department: string
  status: string
  created_at: string
  updated_at: string
  created_by: string
  updated_by: string
}

/** PUT /score-base/:id 成功时可能携带制式切换标志 */
export interface BackendScoreBaseUpdate extends BackendScoreBase {
  score_type_changed?: boolean
  score_details_cleared?: boolean
}

export interface CreateScoreBaseRequest {
  name: string
  variable_key: string
  description?: string
  score_type?: string
  max_score?: number | null
  /** YYYY-MM 或 YYYY-MM-DD；与 period_end 皆空时后端默认当前自然月（上海） */
  period?: string
  period_end?: string
  department?: string
  status?: string
}

export interface UpdateScoreBaseRequest {
  name?: string
  variable_key?: string
  description?: string
  score_type?: string
  max_score?: number | null
  period?: string
  period_end?: string
  department?: string
  status?: string
}

export interface ScoreBaseListResponse {
  items: BackendScoreBase[]
  total: number
  page: number
  pageSize: number
}

export const getScoreBases = async (
  params?: {
    keyword?: string
    department?: string
    /** YYYY-MM，与评分区间重叠的项目 */
    period_month?: string
    page?: number
    page_size?: number
    pageSize?: number
  }
): Promise<AxiosResponse<ApiResponse<ScoreBaseListResponse>>> => {
  const pageSize = params?.page_size ?? params?.pageSize
  return apiClient.get<ApiResponse<ScoreBaseListResponse>>('/score-base', {
    params: {
      keyword: params?.keyword,
      department: params?.department,
      period_month: params?.period_month,
      page: params?.page,
      page_size: pageSize,
    },
  })
}

export const createScoreBase = async (data: CreateScoreBaseRequest): Promise<AxiosResponse<ApiResponse<BackendScoreBase>>> => {
  return apiClient.post<ApiResponse<BackendScoreBase>>('/score-base', data)
}

export const updateScoreBase = async (id: number, data: UpdateScoreBaseRequest): Promise<AxiosResponse<ApiResponse<BackendScoreBaseUpdate>>> => {
  return apiClient.put<ApiResponse<BackendScoreBaseUpdate>>(`/score-base/${id}`, data)
}

export const deleteScoreBase = async (id: number): Promise<AxiosResponse<ApiResponse<null>>> => {
  return apiClient.delete<ApiResponse<null>>(`/score-base/${id}`)
}

