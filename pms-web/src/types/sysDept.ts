// Department type definitions

export interface SysDept {
  deptId: number;
  parentId: number;
  deptPath: string;
  deptName: string;
  aggregationLevel?: 1 | 2 | 3;
  sort: number;
  leader: string;
  phone: string;
  email: string;
  status: number;
  createBy: number;
  updateBy: number;
  createdAt: string;
  updatedAt: string;
  deletedAt: string | null;
  children?: SysDept[];
}

export interface SysDeptCreate {
  parentId: number;
  deptName: string;
  aggregationLevel?: 1 | 2 | 3;
  sort: number;
  leader?: string;
  phone?: string;
  email?: string;
  status: number;
}

export interface SysDeptUpdate {
  deptId: number;
  parentId?: number;
  deptName?: string;
  aggregationLevel?: 1 | 2 | 3;
  sort?: number;
  leader?: string;
  phone?: string;
  email?: string;
  status?: number;
}

export interface SysDeptQuery {
  deptName?: string;
  status?: number;
}

export interface DeptTreeNode {
  id: number;
  label: string;
  parentId: number;
  children?: DeptTreeNode[];
}
