// 岗位管理类型定义 - 匹配后端响应

export interface SysPost {
  postId: number;
  postCode: string;      // 岗位编码
  postName: string;      // 岗位名称
  sort: number;          // 显示顺序（后端字段名）
  status: number;        // 状态（数字类型：2=正常, 1=停用）
  remark: string;        // 备注
  createBy: number;
  updateBy: number;
  createdAt: string;
  updatedAt: string;
  deletedAt: string | null;
}

export interface SysPostCreate {
  postCode: string;
  postName: string;
  sort: number;          // 显示顺序
  status: number;        // 状态
  remark?: string;
}

export interface SysPostUpdate {
  postId: number;        // 更新时需要在body中包含postId
  postCode?: string;
  postName?: string;
  sort?: number;
  status?: number;
  remark?: string;
}

export interface SysPostQuery {
  postCode?: string;
  postName?: string;
  status?: number;
}