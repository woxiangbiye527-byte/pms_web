import apiClient from './client'
import type { AxiosResponse } from 'axios'

// 后端统一响应格式
interface BackendResponse<T = any> {
  code: number
  message: string
  data: T
}

export interface BackendStaff {
  id: number
  name: string
  department: string
  group: string
  position: string
  remark: string
  zhiyid: string
  zhiybh: string
}

export type StaffPayload = Omit<BackendStaff, 'id'> & { id?: number }

export interface PositionRelation {
  position: string
  managerType: 'LOCAL_POSITION' | 'GLOBAL_POSITION' | 'SPECIFIC_STAFF'
  managerPosition?: string
  managerStaffId?: string
  managerStaffName?: string
  aggregationLevel?: 1 | 2 | 3
}

export interface DepartmentProfilePayload {
  originalName?: string
  department: string
  positions: string[]
  positionRelations?: PositionRelation[]
  staffs: StaffPayload[]
}

export interface DepartmentProfileDetail {
  department: string
  positions: string[]
  positionRelations: PositionRelation[]
}

export const getStaff = async (params?: {
  keyword?: string
  department?: string
  group?: string
  position?: string
}): Promise<AxiosResponse<BackendResponse<BackendStaff[]>>> => {
  return apiClient.get<BackendResponse<BackendStaff[]>>('/staff', { params })
}

export const getDepartments = async (): Promise<AxiosResponse<BackendResponse<string[]>>> => {
  return apiClient.get<BackendResponse<string[]>>('/staff/get_department')
}

export const createStaff = async (
  data: StaffPayload
): Promise<AxiosResponse<BackendResponse<BackendStaff>>> => {
  return apiClient.post<BackendResponse<BackendStaff>>('/staff', data)
}

export const updateStaff = async (
  id: number,
  data: StaffPayload
): Promise<AxiosResponse<BackendResponse<BackendStaff | null>>> => {
  return apiClient.put<BackendResponse<BackendStaff | null>>(`/staff/${id}`, data)
}

export const deleteStaff = async (
  id: number
): Promise<AxiosResponse<BackendResponse<null>>> => {
  return apiClient.delete<BackendResponse<null>>(`/staff/${id}`)
}

export const saveDepartmentProfile = async (
  data: DepartmentProfilePayload
): Promise<AxiosResponse<BackendResponse<{ department: string; positions: string[]; staffCount: number }>>> => {
  return apiClient.post<BackendResponse<{ department: string; positions: string[]; staffCount: number }>>('/staff/department-profile/save', data)
}

export const getDepartmentProfile = async (
  department: string
): Promise<AxiosResponse<BackendResponse<DepartmentProfileDetail | null>>> => {
  return apiClient.get<BackendResponse<DepartmentProfileDetail | null>>('/staff/department-profile/detail', {
    params: { department },
  })
}
