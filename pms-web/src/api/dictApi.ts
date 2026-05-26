import apiClient from './client';
import type { AxiosResponse } from 'axios';
import type { SysDictType, SysDictData, SysDictTypeCreate, SysDictTypeUpdate, SysDictDataCreate, SysDictDataUpdate } from '@/types/dict';

interface BackendResponse<T = any> {
  code: number;
  message: string;
  data: T;
}

const TYPE_BASE_PATH = '/sys-dict-type';
const DATA_BASE_PATH = '/sys-dict-data';

export const dictApi = {
  // ========== 字典类型 ==========

  // 获取所有字典类型
  typeAll: (): Promise<AxiosResponse<BackendResponse<SysDictType[]>>> => {
    return apiClient.get(`${TYPE_BASE_PATH}/all`);
  },

  // 根据ID获取字典类型
  typeGet: (id: number): Promise<AxiosResponse<BackendResponse<SysDictType>>> => {
    return apiClient.get(`${TYPE_BASE_PATH}/${id}`);
  },

  // 创建字典类型
  typeCreate: (data: SysDictTypeCreate): Promise<AxiosResponse<BackendResponse<null>>> => {
    return apiClient.post(TYPE_BASE_PATH, data);
  },

  // 更新字典类型
  typeUpdate: (data: SysDictTypeUpdate): Promise<AxiosResponse<BackendResponse<null>>> => {
    return apiClient.put(TYPE_BASE_PATH, data);
  },

  // 删除字典类型
  typeDelete: (id: number): Promise<AxiosResponse<BackendResponse<null>>> => {
    return apiClient.delete(`${TYPE_BASE_PATH}/${id}`);
  },

  // ========== 字典数据 ==========

  // 根据字典类型获取数据
  dataByType: (dictType: string): Promise<AxiosResponse<BackendResponse<SysDictData[]>>> => {
    return apiClient.get(`${DATA_BASE_PATH}/by-type`, { params: { dictType } });
  },

  // 根据ID获取字典数据
  dataGet: (id: number): Promise<AxiosResponse<BackendResponse<SysDictData>>> => {
    return apiClient.get(`${DATA_BASE_PATH}/${id}`);
  },

  // 创建字典数据
  dataCreate: (data: SysDictDataCreate): Promise<AxiosResponse<BackendResponse<null>>> => {
    return apiClient.post(DATA_BASE_PATH, data);
  },

  // 更新字典数据
  dataUpdate: (data: SysDictDataUpdate): Promise<AxiosResponse<BackendResponse<null>>> => {
    return apiClient.put(DATA_BASE_PATH, data);
  },

  // 删除字典数据
  dataDelete: (id: number): Promise<AxiosResponse<BackendResponse<null>>> => {
    return apiClient.delete(`${DATA_BASE_PATH}/${id}`);
  },
};