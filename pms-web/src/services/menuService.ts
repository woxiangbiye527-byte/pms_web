import { sysMenuApi } from '@/api/sysMenuApi';
import type { SysMenu } from '@/types/sysMenu';

/**
 * 菜单服务
 * 处理菜单加载和权限获取
 */
export const menuService = {
  /**
   * 获取当前用户的菜单树
   */
  async loadUserMenus(): Promise<SysMenu[]> {
    try {
      const res = await sysMenuApi.userMenus();
      if (res.data.code === 0) {
        return res.data.data || [];
      }
      console.error('加载菜单失败:', res.data.message);
      return [];
    } catch (error) {
      console.error('加载菜单失败:', error);
      return [];
    }
  },

  /**
   * 获取当前用户的权限列表
   */
  async loadUserPermissions(): Promise<string[]> {
    try {
      const res = await sysMenuApi.userPermissions();
      if (res.data.code === 0) {
        return res.data.data || [];
      }
      return [];
    } catch (error) {
      console.warn('加载权限失败:', error);
      return [];
    }
  },

  /**
   * 从菜单树中提取所有可跳转的菜单项（menuType === 'C'）
   */
  extractMenuNames(menus: SysMenu[]): string[] {
    const names: string[] = [];
    const traverse = (items: SysMenu[]) => {
      items.forEach(item => {
        if (item.menuType === 'C' && item.menuName) {
          names.push(item.menuName);
        }
        if (item.children && item.children.length > 0) {
          traverse(item.children);
        }
      });
    };
    traverse(menus);
    return names;
  },

  /**
   * 过滤隐藏菜单（visible !== '1'）
   */
  filterVisibleMenus(menus: SysMenu[]): SysMenu[] {
    return menus
      .filter(menu => menu.visible === '1')
      .map(menu => ({
        ...menu,
        children: menu.children ? menuService.filterVisibleMenus(menu.children) : undefined
      }));
  },

  /**
   * 按 sort 字段排序菜单
   */
  sortMenus(menus: SysMenu[]): SysMenu[] {
    return [...menus]
      .sort((a, b) => (a.sort || 0) - (b.sort || 0))
      .map(menu => ({
        ...menu,
        children: menu.children ? menuService.sortMenus(menu.children) : undefined
      }));
  }
};

export default menuService;