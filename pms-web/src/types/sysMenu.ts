// 菜单类型定义 - 匹配后端响应

export interface SysMenu {
  menuId: number;
  menuName: string;      // 路由名称
  title: string;         // 菜单标题
  parentId: number;      // 父菜单ID
  sort: number;          // 显示顺序
  path: string;          // 路由地址
  paths: string;         // 路由路径
  component: string;     // 组件路径
  icon: string;          // 菜单图标
  menuType: string;      // 菜单类型（M=目录, C=菜单, F=按钮）
  action: string;        // 动作
  permission: string;    // 权限标识
  noCache: boolean;      // 是否缓存
  breadcrumb: string;    // 面包屑
  visible: string;       // 显示状态（0=隐藏, 1=显示）
  isFrame: string;       // 是否外链（0=否, 1=外链）
  createBy: number;
  updateBy: number;
  createdAt: string;
  updatedAt: string;
  deletedAt: string | null;
  children?: SysMenu[];  // 子菜单
}

export interface SysMenuCreate {
  menuName: string;
  title: string;
  parentId: number;
  sort?: number;
  path?: string;
  paths?: string;
  component?: string;
  icon?: string;
  menuType: string;      // M=目录, C=菜单, F=按钮
  action?: string;
  permission?: string;
  noCache?: boolean;
  breadcrumb?: string;
  visible?: string;      // 0=隐藏, 1=显示
  isFrame?: string;      // 0=否, 1=外链
  remark?: string;
}

export interface SysMenuUpdate {
  menuId: number;        // 更新时需要在body中包含menuId
  menuName?: string;
  title?: string;
  parentId?: number;
  sort?: number;
  path?: string;
  paths?: string;
  component?: string;
  icon?: string;
  menuType?: string;
  action?: string;
  permission?: string;
  noCache?: boolean;
  breadcrumb?: string;
  visible?: string;
  isFrame?: string;
  remark?: string;
}

export interface SysMenuQuery {
  menuName?: string;
  title?: string;
  visible?: string;
}

// 菜单类型选项
export const MENU_TYPE_OPTIONS = [
  { value: 'M', label: '目录' },
  { value: 'C', label: '菜单' },
  { value: 'F', label: '按钮' },
];

// 显示状态选项
export const VISIBLE_OPTIONS = [
  { value: '1', label: '显示' },
  { value: '0', label: '隐藏' },
];

// 是否外链选项
export const IS_FRAME_OPTIONS = [
  { value: '0', label: '否' },
  { value: '1', label: '是' },
];