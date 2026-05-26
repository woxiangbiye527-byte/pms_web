/**
 * 创建首页菜单脚本
 * 通过API调用在后端创建首页菜单
 */

import { sysMenuApi } from '../src/api/sysMenuApi';
import type { SysMenuCreate } from '../src/types/sysMenu';

async function createHomeMenu() {
  // 首页菜单配置
  const homeMenu: SysMenuCreate = {
    menuName: 'Home',           // 菜单名称（对应前端视图映射）
    title: '工作台',            // 菜单标题
    parentId: 0,                // 父菜单ID，0表示顶级菜单
    sort: 0,                    // 排序，放在第一位
    path: '/home',              // 路由地址
    component: 'home',          // 组件路径
    icon: 'Home',               // 图标名称（Lucide图标）
    menuType: 'C',              // 菜单类型：C=菜单
    visible: '1',               // 显示状态：1=显示
    isFrame: '0',               // 是否外链：0=否
    noCache: false,
    permission: 'home:view',    // 权限标识
    remark: '系统首页/工作台',
  };

  try {
    console.log('正在创建首页菜单...');
    const response = await sysMenuApi.create(homeMenu);
    
    if (response.data.code === 0) {
      console.log('✅ 首页菜单创建成功！');
      console.log('菜单配置:', JSON.stringify(homeMenu, null, 2));
    } else {
      console.error('❌ 创建失败:', response.data.message);
    }
  } catch (error: any) {
    console.error('❌ API调用失败:', error.message || error);
    
    // 如果是认证错误，提示用户先登录
    if (error.response?.status === 401) {
      console.log('\n提示: 请确保已登录系统，Token有效');
    }
  }
}

// 执行创建
createHomeMenu();
