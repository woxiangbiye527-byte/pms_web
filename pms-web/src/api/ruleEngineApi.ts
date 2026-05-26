/// <reference types="vite/client" />
import apiClient from './client'
import type { AxiosResponse } from 'axios'

export interface BackendResponse<T = any> {
  code: number
  message: string
  data: T
}

export interface GraphNode {
  type: string
  content: any
  id: string
  name: string
  position: {
    x: number
    y: number
  }
}

export interface GraphEdge {
  id: string
  sourceId: string
  targetId: string
  sourceHandle?: string
  type?: string
}

export interface GraphData {
  nodes: GraphNode[]
  edges: GraphEdge[]
}

export interface SaveRuleGraphRequest {
  name: string
  description?: string
  tags?: string[]
  department?: string
  graphData: GraphData
  requestParams?: Record<string, any>
}

export interface SaveRuleGraphResponse {
  id: string
  name: string
  createdAt: string
  updatedAt: string
}

export interface GetRuleGraphResponse {
  id: string
  name: string
  description?: string
  tags?: string[]
  department?: string
  status: number
  author: string
  createdAt: string
  updatedAt: string
  graphData: GraphData
  requestParams?: Record<string, any>
}

export interface RuleGraphListItem {
  id: string
  name: string
  description?: string
  tags?: string[]
  department?: string
  status: number
  author: string
  node_count: number
  edge_count: number
  created_at: string
  updated_at: string
}

export interface ListRuleGraphsResponse {
  total: number
  page: number
  size: number
  list: RuleGraphListItem[]
}

export const saveRuleGraph = async (
  data: SaveRuleGraphRequest,
  id?: string
): Promise<AxiosResponse<BackendResponse<SaveRuleGraphResponse>>> => {
  const url = id ? `/rule-engine/save?id=${id}` : '/rule-engine/save'
  return apiClient.post(url, data)
}

export const getRuleGraph = async (id: string): Promise<AxiosResponse<BackendResponse<GetRuleGraphResponse>>> => {
  return apiClient.get(`/rule-engine/${id}`)
}

export interface BoundTemplate {
  id: number
  name: string
  type: string
  department?: string
}

export interface DeleteRuleGraphResponse {
  bound_templates?: BoundTemplate[]
}

export const deleteRuleGraph = async (id: string): Promise<AxiosResponse<BackendResponse<DeleteRuleGraphResponse>>> => {
  return apiClient.delete(`/rule-engine/${id}`)
}

export const listRuleGraphs = async (params: {
  page?: number
  size?: number
  keyword?: string
  department?: string
  status?: number
}): Promise<AxiosResponse<BackendResponse<ListRuleGraphsResponse>>> => {
  return apiClient.get('/rule-engine/list', { params })
}
