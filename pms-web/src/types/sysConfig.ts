// 系统配置类型定义 - 匹配后端响应

export interface SysConfig {
  id: number;            // 后端返回 id，不是 configId
  configName: string;    // 参数名称
  configKey: string;     // 参数键名
  configValue: string;   // 参数键值
  configType: string;    // 系统内置（Y系统内置/N用户自定义）
  isFrontend: string;    // 是否前端配置（0否/1是）
  remark: string;        // 备注
  createBy: number;      // 创建人
  updateBy: number;      // 更新人
  createdAt: string;
  updatedAt: string;
  deletedAt: string | null;
}

export interface SysConfigCreate {
  configName: string;
  configKey: string;
  configValue: string;
  configType?: string;
  isFrontend?: string;
  remark?: string;
}

export interface SysConfigUpdate {
  id: number;            // 后端期望 id
  configName?: string;
  configKey?: string;
  configValue?: string;
  configType?: string;
  isFrontend?: string;
  remark?: string;
}

export interface SysConfigQuery {
  pageNum: number;
  pageSize: number;
  configName?: string;
  configKey?: string;
  configType?: string;
}