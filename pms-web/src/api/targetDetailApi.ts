import apiClient from './client'
import type { AxiosResponse } from 'axios'
import type { ApiResponse } from './apiResponse'

export interface ImportTargetDetailItem {
  entryObjectId?: string
  entryObjectName: string
  sourceRow?: number
  sourceRows?: number[]
  year: number
  month: number
  departmentId?: string
  departmentName?: string
  positionId?: string
  positionName?: string
  targetValue: number
  remark?: string
}

export interface ImportTargetDetailsRequest {
  items: ImportTargetDetailItem[]
  mode?: string
}

export interface ImportTargetDetailsResponse {
  message: string
  count: number
  requested_count: number
  imported_count: number
  filtered_count: number
  filtered_people?: string[]
  filtered_details?: Array<{ person_key: string; source_rows?: number[]; reason: string }>
  filtered_truncated: boolean
}

export interface TargetSummary {
  id: number
  name: string
  unit: string
  period: string
  periodEnd: string
  distributionStatus: string
  description: string
}

export interface TargetDetailItem {
  id: number
  entryObjectId: string
  entryObjectName: string
  year: number
  month: number
  departmentId: string
  departmentName: string
  positionId: string
  positionName: string
  targetValue: number
  status: string
  remark: string
  createdAt: string
  updatedAt: string
}

export interface TargetDetailListResponse {
  target: TargetSummary
  items: TargetDetailItem[]
  total: number
  page: number
  pageSize: number
}

export interface ConfirmTargetsBulkByPeopleItem {
  entryObjectName: string
  metrics: Record<string, number>
  confirmTargetIds: number[]
}

export interface ConfirmTargetsBulkByPeopleRequest {
  year: number
  month: number
  items: ConfirmTargetsBulkByPeopleItem[]
}

export interface ConfirmTargetsBulkByPeopleResponse {
  target_details_updated_rows: number
  salesman_metrics_updated_rows: number
}

export const importTargetDetails = async (
  targetId: number,
  data: ImportTargetDetailsRequest
): Promise<AxiosResponse<ApiResponse<ImportTargetDetailsResponse>>> => {
  return apiClient.post<ApiResponse<ImportTargetDetailsResponse>>(`/targets/${targetId}/details/import`, data)
}

export const confirmTargetDetails = async (
  targetId: number,
  data: ImportTargetDetailsRequest
): Promise<AxiosResponse<ApiResponse<{ message: string; count: number }>>> => {
  return apiClient.post<ApiResponse<{ message: string; count: number }>>(`/targets/${targetId}/details/confirm`, data)
}

export const confirmTargetsBulkByPeople = async (
  data: ConfirmTargetsBulkByPeopleRequest
): Promise<AxiosResponse<ApiResponse<ConfirmTargetsBulkByPeopleResponse>>> => {
  return apiClient.post<ApiResponse<ConfirmTargetsBulkByPeopleResponse>>(`/targets/details/confirm-bulk`, data)
}

export const clearPendingTargetDetails = async (
  targetId: number
): Promise<AxiosResponse<ApiResponse<{ message: string; count: number }>>> => {
  return apiClient.delete<ApiResponse<{ message: string; count: number }>>(`/targets/${targetId}/details/pending`)
}

export const getTargetDetails = async (
  targetId: number,
  params?: { keyword?: string; page?: number; pageSize?: number; year?: number; month?: number }
): Promise<AxiosResponse<ApiResponse<TargetDetailListResponse>>> => {
  return apiClient.get<ApiResponse<TargetDetailListResponse>>(`/targets/${targetId}/details`, { params })
}

export const getPendingCount = async (
  targetId: number,
  year: number,
  month: number
): Promise<AxiosResponse<ApiResponse<{ count: number }>>> => {
  return apiClient.get<ApiResponse<{ count: number }>>(`/targets/${targetId}/details/pending-count`, {
    params: { year, month }
  })
}

export interface UpdateTargetDetailRequest {
  targetValue?: number
  status?: string
  remark?: string
}

export const updateTargetDetail = async (
  detailId: number,
  data: UpdateTargetDetailRequest
): Promise<AxiosResponse<ApiResponse<TargetDetailItem | null>>> => {
  return apiClient.put<ApiResponse<TargetDetailItem | null>>(`/targets/details/${detailId}`, data)
}
