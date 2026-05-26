import apiClient from './client';
import type { AxiosResponse } from 'axios';
import type { SysOperLog, SysOperLogQuery } from '@/types/sysOperLog';

interface BackendResponse<T = any> {
  code: number;
  message: string;
  data: T;
}

interface PageResponse<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
}

const BASE_PATH = '/sys-opera-log';

export const sysOperLogApi = {
  // 日志列表（分页）
  list: (query: SysOperLogQuery): Promise<AxiosResponse<BackendResponse<PageResponse<SysOperLog>>>> => {
    return apiClient.get(`${BASE_PATH}/list`, { params: query });
  },

  // 日志详情
  get: (id: number): Promise<AxiosResponse<BackendResponse<SysOperLog>>> => {
    return apiClient.get(`${BASE_PATH}/${id}`);
  },

  // 删除日志
  delete: (id: number): Promise<AxiosResponse<BackendResponse<null>>> => {
    return apiClient.delete(`${BASE_PATH}/${id}`);
  },

  // 清空日志
  clear: (): Promise<AxiosResponse<BackendResponse<null>>> => {
    return apiClient.delete(`${BASE_PATH}/clear`);
  },
};