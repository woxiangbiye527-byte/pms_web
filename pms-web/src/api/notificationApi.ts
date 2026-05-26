import apiClient from './client'
import type { AxiosResponse } from 'axios'

interface BackendResponse<T = any> {
  code: number
  message: string
  data: T
}

export interface NotificationConfig {
  id: number
  name: string
  department?: string
  scheduleCycle?: string
  scheduleTime?: string
  effectiveStartMonth?: string
  effectiveEndMonth?: string
  monthlyPushDay?: number
  monthlyPushTime?: string
  pushAt?: string
  projects?: NotificationProjectConfig[]
  scene: string
  scenes?: string[]
  title: string
  content: string
  channels: Array<'TODO' | 'WECOM'>
  recipientIds: number[]
  enabled: boolean
  createdAt?: string
  updatedAt?: string
}

export interface NotificationProjectConfig {
  id?: string
  projectType: 'METRIC' | 'TARGET' | 'SCORE' | 'RESULT'
  projectId: string
  projectName: string
  scenes: string[]
  recipientIds: number[]
  staffScope?: 'DEPARTMENT' | 'ALL'
  actionUrl?: string
}

export type NotificationConfigPayload = Omit<NotificationConfig, 'id' | 'createdAt' | 'updatedAt'> & { id?: number }

export interface TodoItem {
  id: number
  title: string
  content: string
  recipientId: number
  recipientName: string
  scene: string
  status: 'PENDING' | 'DONE'
  sourceConfigId?: number
  actionUrl?: string
  createdAt: string
  updatedAt: string
}

export interface WecomMessage {
  id: number
  title: string
  content: string
  recipientId: number
  recipientName: string
  scene: string
  status: 'SENT' | 'FAILED'
  sourceConfigId?: number
  actionUrl?: string
  createdAt: string
}

export interface PushNotificationPayload {
  configId?: number
  title: string
  content: string
  scene: string
  scenes?: string[]
  projects?: NotificationProjectConfig[]
  channels: Array<'TODO' | 'WECOM'>
  recipientIds: number[]
}

export const notificationApi = {
  listConfigs(): Promise<AxiosResponse<BackendResponse<NotificationConfig[]>>> {
    return apiClient.get('/notifications/configs')
  },

  createConfig(data: NotificationConfigPayload): Promise<AxiosResponse<BackendResponse<NotificationConfig>>> {
    return apiClient.post('/notifications/configs', data)
  },

  updateConfig(id: number, data: NotificationConfigPayload): Promise<AxiosResponse<BackendResponse<NotificationConfig | null>>> {
    return apiClient.put(`/notifications/configs/${id}`, data)
  },

  deleteConfig(id: number): Promise<AxiosResponse<BackendResponse<null>>> {
    return apiClient.delete(`/notifications/configs/${id}`)
  },

  listTodos(): Promise<AxiosResponse<BackendResponse<TodoItem[]>>> {
    return apiClient.get('/notifications/todos')
  },

  completeTodo(id: number): Promise<AxiosResponse<BackendResponse<TodoItem | null>>> {
    return apiClient.put(`/notifications/todos/${id}/done`)
  },

  listWecomMessages(): Promise<AxiosResponse<BackendResponse<WecomMessage[]>>> {
    return apiClient.get('/notifications/wecom-messages')
  },

  push(data: PushNotificationPayload): Promise<AxiosResponse<BackendResponse<{ todoCount: number; wecomCount: number }>>> {
    return apiClient.post('/notifications/push', data)
  },
}
