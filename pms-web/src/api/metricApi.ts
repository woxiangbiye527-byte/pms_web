import apiClient from './client'
import type { AxiosResponse } from 'axios'
import type { ApiResponse } from './apiResponse'

// 使用统一的 apiClient（baseURL 已包含 /api）

// ==================== 类型定义 ====================

export type DatabaseType = 'MySQL' | 'PostgreSQL' | 'StarRocks'

// 不包含密码的数据库配置（用于列表展示）；新建表单无 id
export interface DatabaseConfigSummary {
  id?: number
  type: DatabaseType
  host: string
  port: number
  database: string
  schema?: string
  username: string
  description?: string
  created_at?: string
  updated_at?: string
  created_by?: string
}

// 详情接口中的 password 为服务端存储密文；新建/编辑保存与连接测试前可由前端加密为 v1:（与后端密钥一致）
export interface DatabaseConfig extends DatabaseConfigSummary {
  password: string
}

/** 已保存配置：仅传 config_id，由服务端解密后测试 */
export type DatabaseConnectionTestById = { config_id: number }

export type DatabaseConnectionTestPayload = DatabaseConnectionTestById | DatabaseConfig

export interface Metric {
  id: number
  name: string
  variable_name: string
  year: number
  month: number
  db_config_id?: number
  unit: string
  department?: string
  category?: string
  type: 'SOURCE_DATA' | 'CALCULATED' | 'RUNTIME'
  sql_query: string
  status: 'DRAFT' | 'ACTIVE' | 'ARCHIVED'
  created_at: string
  updated_at: string
  created_by: string
  updated_by: string
}

export interface CreateMetricRequest {
  name: string
  variable_name: string
  year: number
  month: number
  db_config_id?: number
  unit: string
  department?: string
  category?: string
  type: 'SOURCE_DATA' | 'CALCULATED' | 'RUNTIME'
  sql_query: string
  status?: string
  /** 运行时指标的目标用户ID列表 */
  target_users?: string[]
}

export interface CreateQualitativeMetricItem {
  name: string
  variable_name: string
  start_month: string
  end_month: string
  description?: string
  total_score: number
  unit?: string
  department?: string
  category?: string
  status?: string
}

export interface UpdateMetricRequest {
  name?: string
  variable_name?: string
  year?: number
  month?: number
  db_config_id?: number
  unit?: string
  department?: string
  category?: string
  type?: 'SOURCE_DATA' | 'CALCULATED' | 'RUNTIME'
  sql_query?: string
  status?: string
  /** 运行时指标的目标用户ID列表 */
  target_users?: string[]
}

export interface ExecuteSQLRequest {
  sql_query: string
  year: number
  month: number
  department?: string
  /** 服务端按 ID 加载连接并解密密码，勿传完整 db_config */
  db_config_id: number
}

export interface ExecuteSQLResponse {
  columns: string[]
  rows: Record<string, any>[]
  total: number
}

/** GET /metrics 分页列表 */
export interface MetricListResponse {
  items: Metric[]
  total: number
  page: number
  pageSize: number
}

// ==================== 数据库配置 API ====================

/**
 * 获取数据库连接列表（不含密码）
 */
export const getDatabaseConfigList = async (): Promise<AxiosResponse<ApiResponse<DatabaseConfigSummary[]>>> => {
  return apiClient.get<ApiResponse<DatabaseConfigSummary[]>>('/database-config/list')
}

/**
 * 根据 ID 获取数据库配置（password 为存储密文，用于编辑回传）
 */
export const getDatabaseConfigById = async (id: number): Promise<AxiosResponse<ApiResponse<DatabaseConfig>>> => {
  return apiClient.get<ApiResponse<DatabaseConfig>>(`/database-config/${id}`)
}

/**
 * 保存数据库配置（新增或更新）
 */
export const saveDatabaseConfig = async (config: DatabaseConfig): Promise<AxiosResponse<ApiResponse<{ message: string }>>> => {
  if (config.id) {
    return apiClient.put<ApiResponse<{ message: string }>>(`/database-config/${config.id}`, config)
  }
  return apiClient.post<ApiResponse<{ message: string }>>('/database-config', config)
}

/**
 * 测试数据库连接：未改动的已保存配置传 { config_id }；否则传完整 DatabaseConfig（password 可为 v1: 密文）
 */
export const testDatabaseConnection = async (
  payload: DatabaseConnectionTestPayload,
): Promise<AxiosResponse<ApiResponse<{ message: string }>>> => {
  return apiClient.post<ApiResponse<{ message: string }>>('/database-config/test', payload)
}

/**
 * 删除数据库配置
 */
export const deleteDatabaseConfig = async (id: number): Promise<AxiosResponse<ApiResponse<{ message: string }>>> => {
  return apiClient.delete<ApiResponse<{ message: string }>>(`/database-config/${id}`)
}

// ==================== 指标 API ====================

/**
 * 获取所有指标
 */
export const getMetrics = async (
  params?: {
    keyword?: string
    department?: string
    /** 年份，按 metrics.year 过滤（指标年份） */
    year?: number
    /** 月份，按 metrics.month 过滤（指标月份） */
    month?: number
    /** 兼容旧参数：YYYY-MM 格式 */
    created_month?: string
    page?: number
    page_size?: number
    pageSize?: number
  }
): Promise<AxiosResponse<ApiResponse<MetricListResponse>>> => {
  const pageSize = params?.page_size ?? params?.pageSize
  return apiClient.get<ApiResponse<MetricListResponse>>('/metrics', {
    params: {
      keyword: params?.keyword,
      department: params?.department,
      year: params?.year,
      month: params?.month,
      created_month: params?.created_month,
      page: params?.page,
      page_size: pageSize,
    },
  })
}

/**
 * 根据ID获取指标
 */
export const getMetricById = async (id: number): Promise<AxiosResponse<ApiResponse<Metric>>> => {
  return apiClient.get<ApiResponse<Metric>>(`/metrics/${id}`)
}

/**
 * 创建指标
 */
export const createMetric = async (data: CreateMetricRequest): Promise<AxiosResponse<ApiResponse<{
  metric: Metric
  sync_status: string
  message: string
}>>> => {
  return apiClient.post<ApiResponse<{
    metric: Metric
    sync_status: string
    message: string
  }>>('/metrics', data)
}

export const createQualitativeMetricsBatch = async (
  items: CreateQualitativeMetricItem[],
): Promise<Array<AxiosResponse<ApiResponse<{ metric: Metric; sync_status: string; message: string }>>>> => {
  return Promise.all(
    items.map(item => {
      const [startYear, startMonth] = item.start_month.split('-').map(Number)
      return createMetric({
        name: item.name,
        variable_name: item.variable_name,
        year: startYear,
        month: startMonth,
        unit: item.unit || '定性',
        department: item.department,
        category: item.category,
        type: 'SOURCE_DATA',
        sql_query: `QUALITATIVE:${JSON.stringify({
          totalScore: item.total_score,
          startMonth: item.start_month,
          endMonth: item.end_month,
          description: item.description || '',
        })}`,
        status: item.status || 'ACTIVE',
      })
    }),
  )
}

/**
 * 更新指标
 */
export const updateMetric = async (id: number, data: UpdateMetricRequest): Promise<AxiosResponse<ApiResponse<Metric>>> => {
  return apiClient.put<ApiResponse<Metric>>(`/metrics/${id}`, data)
}

/**
 * 删除指标
 */
export const deleteMetric = async (id: number): Promise<AxiosResponse<ApiResponse<{ message: string }>>> => {
  return apiClient.delete<ApiResponse<{ message: string }>>(`/metrics/${id}`)
}

/**
 * 执行 SQL 查询
 */
export const executeSQL = async (data: ExecuteSQLRequest): Promise<AxiosResponse<ApiResponse<ExecuteSQLResponse>>> => {
  return apiClient.post<ApiResponse<ExecuteSQLResponse>>('/metrics/execute-sql', data)
}

/** POST /metrics/sync-source-data-bulk — 按上一自然月批量同步 ACTIVE 源数据指标 */
export interface BulkSyncSourceDataResult {
  target_year: number
  target_month: number
  departments: number
  metrics_total: number
  merge_calls: number
  rows_from_warehouse: number
  skipped_empty_department: number
  message?: string
}

export const bulkSyncSourceData = async (): Promise<
  AxiosResponse<ApiResponse<BulkSyncSourceDataResult>>
> => {
  return apiClient.post<ApiResponse<BulkSyncSourceDataResult>>('/metrics/sync-source-data-bulk')
}

/** POST /metrics/trigger-timer-a — 手动触发定时器A（员工信息同步） */
export interface TriggerTimerAResult {
  target_year: number
  target_month: number
  success_count: number
  failed_count: number
  message: string
}

export const triggerTimerA = async (): Promise<
  AxiosResponse<ApiResponse<TriggerTimerAResult>>
> => {
  return apiClient.post<ApiResponse<TriggerTimerAResult>>('/metrics/trigger-timer-a')
}

/**
 * 手动触发指标同步
 */
export const syncMetric = async (id: number): Promise<AxiosResponse<ApiResponse<{
  success: boolean
  sync_result: any
}>>> => {
  return apiClient.post<ApiResponse<{
    success: boolean
    sync_result: any
  }>>(`/metrics/${id}/sync`)
}

// ==================== 指标：跨期复制并同步 ====================
export interface CopyMetricsToPeriodRequest {
  source_year: number;
  source_month: number;
  target_year: number;
  target_month: number;
  // 不传或 undefined 表示全部类型（ALL），由后端按三种类型依次复制
  type?: 'SOURCE_DATA' | 'CALCULATED' | 'RUNTIME';
  category: string; // 'ALL' 或具体分类
  source_department: string;
  target_departments: string[];
}

export interface CopyMetricsToPeriodFailureItem {
  name: string;
  variable_name: string;
  target_dept: string;
  reason: string;
}

export interface CopyMetricsToPeriodResponse {
  source_count: number;
  target_count: number;
  created: number;
  skipped: number;
  failed: CopyMetricsToPeriodFailureItem[];
}

export const copyMetricsToPeriod = async (
  data: CopyMetricsToPeriodRequest
): Promise<AxiosResponse<ApiResponse<CopyMetricsToPeriodResponse>>> => {
  return apiClient.post<ApiResponse<CopyMetricsToPeriodResponse>>('/metrics/copy-to-period', data);
};
