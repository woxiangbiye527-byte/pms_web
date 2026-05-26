import apiClient from './client'
import type { AxiosResponse } from 'axios'
import type { ApiResponse } from './apiResponse'

export interface ImportScoreDetailItem {
  staff_id?: string
  staff_name: string
  source_row?: number
  source_rows?: number[]
  year: number
  month: number
  department?: string
  position?: string
  score_value?: number | null
  grade?: string
  remark?: string
}

export interface ImportScoreDetailsRequest {
  items: ImportScoreDetailItem[]
  mode?: string
}

export interface ImportScoreDetailsResponse {
  message: string
  count: number
  requested_count: number
  imported_count: number
  filtered_count: number
  filtered_people?: string[]
  filtered_details?: Array<{ person_key: string; source_rows?: number[]; reason: string }>
  filtered_truncated: boolean
}

export interface ScoreDetailItem {
  id: number
  staff_name: string
  year: number
  month: number
  department: string
  position: string
  score_status: string
  score_value: number | null
  grade: string
  remark: string
  created_at: string
  updated_at: string
}

export interface ScoreDetailsResponse {
  base: {
    id: number
    name: string
    variable_key: string
    score_type: string
    max_score: number | null
    department: string
    status: string
    description: string
  }
  items: ScoreDetailItem[]
  total: number
  page: number
  pageSize: number
}

export const getScoreDetails = async (
  baseId: number,
  params?: { keyword?: string; page?: number; pageSize?: number; page_size?: number; year?: number; month?: number }
): Promise<AxiosResponse<ApiResponse<ScoreDetailsResponse>>> => {
  return apiClient.get<ApiResponse<ScoreDetailsResponse>>(`/score-base/${baseId}/details`, { params })
}

export const importScoreDetails = async (
  baseId: number,
  data: ImportScoreDetailsRequest
): Promise<AxiosResponse<ApiResponse<ImportScoreDetailsResponse>>> => {
  return apiClient.post<ApiResponse<ImportScoreDetailsResponse>>(`/score-base/${baseId}/details/import`, data)
}

export const confirmPendingScoreDetails = async (
  baseId: number,
  params: { year: number; month: number }
): Promise<AxiosResponse<ApiResponse<{ message: string; count: number }>>> => {
  return apiClient.post<ApiResponse<{ message: string; count: number }>>(`/score-base/${baseId}/details/confirm`, null, { params })
}

export const clearPendingScoreDetails = async (
  baseId: number,
  params: { year: number; month: number }
): Promise<AxiosResponse<ApiResponse<{ message: string; count: number }>>> => {
  return apiClient.delete<ApiResponse<{ message: string; count: number }>>(`/score-base/${baseId}/details/pending`, { params })
}

export const clearPendingScoreDetailsByUsers = async (
  baseId: number,
  data: { year: number; month: number; staff_names: string[] }
): Promise<AxiosResponse<ApiResponse<{ message: string; count: number }>>> => {
  return apiClient.post<ApiResponse<{ message: string; count: number }>>(`/score-base/${baseId}/details/pending/clear-users`, data)
}

export interface UpdateScoreDetailRequest {
  score_value?: number | null
  grade?: string
  remark?: string
  score_status?: string
}

export const updateScoreDetail = async (
  detailId: number,
  data: UpdateScoreDetailRequest
): Promise<AxiosResponse<ApiResponse<{ message: string }>>> => {
  return apiClient.put<ApiResponse<{ message: string }>>(`/score-base/details/${detailId}`, data)
}
