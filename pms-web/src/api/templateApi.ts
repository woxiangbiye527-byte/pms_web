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

// 考核项
export interface TemplateKpi {
  id: string
  name: string
  type: string
  weight: number
  entityId?: string
}

// 模板类型
export type TemplateType = 'DEPARTMENT' | 'PERSONAL'

// 模板状态
export type TemplateStatus = 'DRAFT' | 'ACTIVE' | 'ARCHIVED'

// 模板列表项
export interface TemplateListItem {
  id: number | string
  name: string
  templateType: TemplateType
  description?: string
  department?: string           // 部门模板专用
  userIds?: string[]            // 个人模板专用
  linkedRuleGraphId?: string
  linkedProcessId?: string
  schemeName?: string
  status: TemplateStatus
  period?: string               // 考核年月 (YYYY-MM)
  createdAt: string
  updatedAt: string
}

// 模板详情
export interface TemplateDetail extends TemplateListItem {
  kpis?: TemplateKpi[]
  baseTemplateId?: string
  createdBy?: string
  updatedBy?: string
}

// 创建模板请求
export interface CreateTemplateRequest {
  name: string
  templateType: TemplateType
  description?: string
  department?: string           // 部门模板必填
  userIds?: string[]            // 个人模板必填
  baseTemplateId?: string
  linkedRuleGraphId?: string
  linkedProcessId?: string
  schemeName?: string
  period?: string               // 考核年月 (YYYY-MM)
  status?: TemplateStatus
}

// 更新模板请求
export interface UpdateTemplateRequest {
  name?: string
  templateType?: TemplateType
  description?: string
  department?: string
  userIds?: string[]
  baseTemplateId?: string
  linkedRuleGraphId?: string
  linkedProcessId?: string
  schemeName?: string
  period?: string
  status?: TemplateStatus
}

/**
 * 获取模板列表
 */
export const getTemplateList = async (params: {
  page?: number
  size?: number
  keyword?: string
  templateType?: TemplateType
  status?: TemplateStatus
}): Promise<AxiosResponse<BackendResponse<PaginatedResponse<TemplateListItem>>>> => {
  return apiClient.get('/template/list', { params })
}

/**
 * 获取模板详情
 */
export const getTemplateDetail = async (id: string | number): Promise<AxiosResponse<BackendResponse<TemplateDetail>>> => {
  return apiClient.get(`/template/${id}`)
}

/**
 * 创建模板
 */
export const createTemplate = async (data: CreateTemplateRequest): Promise<AxiosResponse<BackendResponse<TemplateDetail>>> => {
  return apiClient.post('/template', data)
}

/**
 * 更新模板
 */
export const updateTemplate = async (id: string | number, data: UpdateTemplateRequest): Promise<AxiosResponse<BackendResponse<TemplateDetail>>> => {
  return apiClient.put(`/template/${id}`, data)
}

/**
 * 删除模板
 */
export const deleteTemplate = async (id: string | number): Promise<AxiosResponse<BackendResponse<null>>> => {
  return apiClient.delete(`/template/${id}`)
}