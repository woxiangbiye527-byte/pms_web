/// <reference types="vite/client" />
import apiClient from './client'
import type { AxiosResponse } from 'axios'

export interface SimulateRequest {
  context: Record<string, any>
  content: {
    nodes: Array<{
      type: string
      content: Record<string, any>
      id: string
      name: string
      position: {
        x: number
        y: number
      }
    }>
    edges: Array<{
      id: string
      sourceId: string
      type?: string
      targetId: string
      sourceHandle?: string
    }>
  }
}

export interface TraceNodeData {
  input: Record<string, any> | null
  output: Record<string, any>
  name: string
  id: string
  performance: string
  traceData: Record<string, any> | null
  order: number
}

export interface BackendSimulateResponse {
  code: number
  message: string
  data: {
    performance: string
    result: Record<string, any>
    trace: Record<string, TraceNodeData>
  }
}

/**
 * 规则模拟执行 API
 */
export const simulateRule = async (data: SimulateRequest): Promise<AxiosResponse<BackendSimulateResponse>> => {
  return apiClient.post('/simulate/run', data)
}