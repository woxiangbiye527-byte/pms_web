import apiClient from './client'
import type { AxiosResponse } from 'axios'
import type { ApiResponse } from './apiResponse'

export interface BackendTarget {
  id: number
  name: string
  unit: string
  variable_key: string
  department?: string
  period_start: string
  period_end: string
  status: 'DRAFT' | 'ACTIVE' | 'CONFIRMED' | 'ARCHIVED'
  description: string
  created_at: string
  updated_at: string
  created_by: string
  updated_by: string
  detail_total?: number
  pending_count?: number
}

export interface CreateTargetRequest {
  name: string
  unit: string
  variableKey?: string
  period: string
  periodEnd: string
  /** 与部门首页所选部门一致，写入 PMS.targets.department */
  department?: string
  description?: string
}

export interface UpdateTargetRequest {
  name?: string
  unit?: string
  variableKey?: string
  period?: string
  periodEnd?: string
  department?: string
  description?: string
  status?: string
}

export interface TargetListResponse {
  items: BackendTarget[]
  total: number
  page: number
  pageSize: number
}

export const getTargets = async (
  params?: {
    keyword?: string
    department?: string
    /** YYYY-MM，与考核区间有交集的目标（需后端支持 period_month） */
    period_month?: string
    /** 考核月份区间起（YYYY-MM），与目标周期重叠的目标 */
    period_month_start?: string
    /** 考核月份区间止（YYYY-MM），与目标周期重叠的目标 */
    period_month_end?: string
    /** 统计用年份，用于返回 detail_total/pending_count */
    progress_year?: number
    /** 统计用月份，用于返回 detail_total/pending_count */
    progress_month?: number
    page?: number
    page_size?: number
    pageSize?: number
  }
): Promise<AxiosResponse<ApiResponse<TargetListResponse>>> => {
  const pageSize = params?.page_size ?? params?.pageSize
  return apiClient.get<ApiResponse<TargetListResponse>>('/targets', {
    params: {
      keyword: params?.keyword,
      department: params?.department,
      period_month: params?.period_month,
      period_month_start: params?.period_month_start,
      period_month_end: params?.period_month_end,
      progress_year: params?.progress_year,
      progress_month: params?.progress_month,
      page: params?.page,
      page_size: pageSize,
    },
  })
}

export const createTarget = async (data: CreateTargetRequest): Promise<AxiosResponse<ApiResponse<BackendTarget>>> => {
  return apiClient.post<ApiResponse<BackendTarget>>('/targets', data)
}

export const updateTarget = async (id: number, data: UpdateTargetRequest): Promise<AxiosResponse<ApiResponse<BackendTarget>>> => {
  return apiClient.put<ApiResponse<BackendTarget>>(`/targets/${id}`, data)
}

export const deleteTarget = async (id: number): Promise<AxiosResponse<ApiResponse<null>>> => {
  return apiClient.delete<ApiResponse<null>>(`/targets/${id}`)
}

