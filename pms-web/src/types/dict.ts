// 字典类型定义 - 匹配后端响应

// 字典类型
export interface SysDictType {
  dictId: number;
  dictName: string;      // 字典名称
  dictType: string;      // 字典类型
  status: number;        // 状态（数字类型：2正常，其他停用）
  remark: string;        // 备注
  createBy: number;      // 创建人
  updateBy: number;      // 更新人
  createdAt: string;
  updatedAt: string;
  deletedAt: string | null;
}

export interface SysDictTypeCreate {
  dictName: string;
  dictType: string;
  status?: number;
  remark?: string;
}

export interface SysDictTypeUpdate {
  dictId: number;
  dictName?: string;
  dictType?: string;
  status?: number;
  remark?: string;
}

// 字典数据
export interface SysDictData {
  dictCode: number;
  dictSort: number;      // 字典排序
  dictLabel: string;     // 字典标签
  dictValue: string;     // 字典键值
  dictType: string;      // 字典类型
  cssClass: string;      // 样式属性
  listClass: string;     // 表格回显样式
  isDefault: string;     // 是否默认（Y是 N否）
  status: number;        // 状态（数字类型）
  remark: string;        // 备注
  createBy: number;
  updateBy: number;
  createdAt: string;
  updatedAt: string;
  deletedAt: string | null;
}

export interface SysDictDataCreate {
  dictSort: number;
  dictLabel: string;
  dictValue: string;
  dictType: string;
  cssClass?: string;
  listClass?: string;
  isDefault?: string;
  status?: number;
  remark?: string;
}

export interface SysDictDataUpdate {
  dictCode: number;
  dictSort?: number;
  dictLabel?: string;
  dictValue?: string;
  cssClass?: string;
  listClass?: string;
  isDefault?: string;
  status?: number;
  remark?: string;
}

export interface SysDictQuery {
  pageNum: number;
  pageSize: number;
  dictName?: string;
  dictType?: string;
  status?: string;
}

export interface SysDictDataQuery {
  pageNum: number;
  pageSize: number;
  dictType: string;
  dictLabel?: string;
  status?: string;
}