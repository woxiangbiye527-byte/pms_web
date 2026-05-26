import apiClient from './client';
import type { AxiosResponse } from 'axios';
import type { SysLoginLog, SysLoginLogQuery } from '@/types/sysLoginLog';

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

const BASE_PATH = '/sys-login-log';

export const sysLoginLogApi = {
  // 日志列表（分页）
  list: (query: SysLoginLogQuery): Promise<AxiosResponse<BackendResponse<PageResponse<SysLoginLog>>>> => {
    return apiClient.get(`${BASE_PATH}/list`, { params: query });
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