import apiClient from './client'
import type { AxiosResponse } from 'axios'
import type { ApiResponse } from './apiResponse'

export type SalesProductStatus = 'ALL' | 'PENDING' | 'CONFIRMED'

export interface SalesProductRow {
  id: number
  batch_id: string
  year: number
  month: number
  dept: string
  post: string
  name: string
  sku_id: string
  sku_name: string
  qty: number
  pieces_per_box: number
  min_price: number
  tax_price: number
  comm_point: number
  operation_point: number
  task_target: number
  actual_achievement: number
  achievement_rate: number
  is_participating: string
  overrall_gross_rate: number
  sale_date?: string | null
  start_date?: string | null
  end_date?: string | null
  status: SalesProductStatus
  status_text?: string
  remark: string
  created_at: string
  updated_at: string
}

export interface SalesProductListResponse {
  items: SalesProductRow[]
  total: number
  page: number
  pageSize: number
}

export interface ImportSalesProductRow {
  year: number
  month: number
  dept: string
  post: string
  staff_id?: string
  source_row?: number
  source_rows?: number[]
  name: string
  sku_id: string
  sku_name: string
  qty: number
  pieces_per_box: number
  min_price: number
  tax_price: number
  comm_point: number
  operation_point: number
  task_target: number
  actual_achievement: number
  achievement_rate?: number
  is_participating: string
  overrall_gross_rate: number
  sale_date?: string
  start_date?: string
  end_date?: string
  remark?: string
}

export const listSalesProducts = async (params: {
  department: string
  year?: number
  month?: number
  status?: SalesProductStatus
  page?: number
  page_size?: number
}): Promise<AxiosResponse<ApiResponse<SalesProductListResponse>>> => {
  return apiClient.get<ApiResponse<SalesProductListResponse>>('/sales-products', { params })
}

export const importSalesProducts = async (data: {
  department: string
  year: number
  month: number
  items: ImportSalesProductRow[]
}): Promise<AxiosResponse<ApiResponse<ImportSalesProductsResponse>>> => {
  return apiClient.post<ApiResponse<ImportSalesProductsResponse>>('/sales-products/import', data)
}

// 检测到旧数据时的响应类型
export interface ExistingDataResponse {
  old_count: number
  new_count: number
}

export interface ImportSalesProductsResponse {
  batch_id: string
  count: number
  requested_count: number
  imported_count: number
  filtered_count: number
  filtered_people?: string[]
  filtered_details?: Array<{ person_key: string; source_rows?: number[]; reason: string }>
  filtered_truncated: boolean
}

export const importSalesProductsOverride = async (data: {
  department: string
  year: number
  month: number
  items: ImportSalesProductRow[]
}): Promise<AxiosResponse<ApiResponse<{
  batch_id: string
  deleted_count: number
  inserted_count: number
  count: number
  requested_count: number
  imported_count: number
  filtered_count: number
  filtered_people?: string[]
  filtered_details?: Array<{ person_key: string; source_rows?: number[]; reason: string }>
  filtered_truncated: boolean
}>>> => {
  return apiClient.post<ApiResponse<{
    batch_id: string
    deleted_count: number
    inserted_count: number
    count: number
    requested_count: number
    imported_count: number
    filtered_count: number
    filtered_people?: string[]
    filtered_details?: Array<{ person_key: string; source_rows?: number[]; reason: string }>
    filtered_truncated: boolean
  }>>('/sales-products/import/override', data)
}

export const updateSalesProduct = async (
  id: number,
  data: Partial<ImportSalesProductRow>,
): Promise<AxiosResponse<ApiResponse<SalesProductRow>>> => {
  return apiClient.put<ApiResponse<SalesProductRow>>(`/sales-products/${id}`, data)
}

export const confirmSalesProducts = async (data: {
  department: string
  year: number
  month: number
}): Promise<AxiosResponse<ApiResponse<{ count: number }>>> => {
  return apiClient.post<ApiResponse<{ count: number }>>('/sales-products/confirm', data)
}

export const clearPendingSalesProducts = async (params: {
  department: string
  year: number
  month: number
}): Promise<AxiosResponse<ApiResponse<{ count: number }>>> => {
  return apiClient.delete<ApiResponse<{ count: number }>>('/sales-products/pending', { params })
}

export const deleteSalesProductsByPeriod = async (params: {
  department: string
  year: number
  month: number
}): Promise<AxiosResponse<ApiResponse<{ count: number }>>> => {
  return apiClient.delete<ApiResponse<{ count: number }>>('/sales-products/period', { params })
}

export const deleteSalesProduct = async (
  id: number,
): Promise<AxiosResponse<ApiResponse<{ id: number }>>> => {
  return apiClient.delete<ApiResponse<{ id: number }>>(`/sales-products/${id}`)
}

export const batchDeleteSalesProducts = async (data: {
  ids: number[]
}): Promise<AxiosResponse<ApiResponse<{ count: number }>>> => {
  return apiClient.post<ApiResponse<{ count: number }>>('/sales-products/batch-delete', data)
}
