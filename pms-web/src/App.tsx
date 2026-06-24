import React, { useEffect, useMemo, useState, Suspense, lazy } from 'react';
import { Result, message } from 'antd';
import { Layout, ViewState } from '@/layouts/BasicLayout';
import { AppProvider, useAppContext } from '@/store/appStore';
import { DataManagementPanel } from '@/components/data-panel/DataManagementPanel';
import { logout as logoutApi } from '@/api/authApi';
import { clear as clearIdb } from 'idb-keyval';
import { canAccessView, VIEW_PERMISSION_MAP } from '@/services/permissionService';

import { IndicatorView } from '@/pages/indicator';
import LoginPage from '@/pages/login';
import HomeView from '@/pages/home';

const SystemConfigView = lazy(() => import('@/pages/system-config').then(m => ({ default: m.SystemConfigView })));
const CalculationResultView = lazy(() => import('@/pages/result').then(m => ({ default: m.CalculationResultView })));
const TemplateManagementView = lazy(() => import('@/pages/template').then(m => ({ default: m.TemplateManagementView })));
const RuleEngine2View = lazy(() => import('@/pages/rule-engine').then(m => ({ default: m.RuleEngine2View })));
const OnlineTestView = lazy(() => import('@/pages/online-test').then(m => ({ default: m.OnlineTestView })));
const AssessmentItemView = lazy(() => import('@/pages/assessment').then(m => ({ default: m.default })));
const PerformanceBaseMaintainView = lazy(() => import('@/pages/assessment/PerformanceBaseMaintainView').then(m => ({ default: m.PerformanceBaseMaintainView })));
const VariableMappingView = lazy(() => import('@/pages/variable-mapping').then(m => ({ default: m.default })));
const SysPostManagement = lazy(() => import('@/pages/sys-post').then(m => ({ default: m.default })));
const SysUserManagement = lazy(() => import('@/pages/sys-user').then(m => ({ default: m.default })));
const SysRoleManagement = lazy(() => import('@/pages/sys-role').then(m => ({ default: m.default })));
const SysMenuManagement = lazy(() => import('@/pages/sys-menu').then(m => ({ default: m.default })));
const SysDeptManagement = lazy(() => import('@/pages/sys-dept').then(m => ({ default: m.default })));
const DictManagement = lazy(() => import('@/pages/dict').then(m => ({ default: m.default })));
const SysConfigManagement = lazy(() => import('@/pages/sys-config').then(m => ({ default: m.default })));
const SysOperLogManagement = lazy(() => import('@/pages/sys-oper-log').then(m => ({ default: m.default })));
const SysLoginLogManagement = lazy(() => import('@/pages/sys-login-log').then(m => ({ default: m.default })));
const StaffMaintenancePage = lazy(() => import('@/pages/staff-maintenance').then(m => ({ default: m.default })));
const NotificationCenterPage = lazy(() => import('@/pages/notification-center').then(m => ({ default: m.default })));

const VIEW_COMPONENT_MAP: Record<string, React.LazyExoticComponent<any> | React.FC<any>> = {
  home: HomeView,
  layer3_indicator: IndicatorView,
  layer2_config_data: SystemConfigView,
  layer2_config_target: SystemConfigView,
  layer2_config_score: AssessmentItemView,
  performance_base_maintenance: PerformanceBaseMaintainView,
  layer2_config_constant: SystemConfigView,
  variable_mapping_management: VariableMappingView,
  rule_engine2: RuleEngine2View,
  template_management: TemplateManagementView,
  layer5_result: CalculationResultView,
  online_test: OnlineTestView,
  sys_user_management: SysUserManagement,
  sys_role_management: SysRoleManagement,
  sys_menu_management: SysMenuManagement,
  sys_dept_management: SysDeptManagement,
  sys_post_management: SysPostManagement,
  dict_management: DictManagement,
  sys_config_management: SysConfigManagement,
  sys_oper_log_management: SysOperLogManagement,
  sys_login_log_management: SysLoginLogManagement,
  staff_maintenance: StaffMaintenancePage,
  notification_center: NotificationCenterPage,
};

const componentPreloadMap: Record<string, () => Promise<void>> = {
  home: () => Promise.resolve(),
  layer3_indicator: () => Promise.resolve(),
  layer2_config_data: () => import('@/pages/system-config').then(() => {}),
  layer2_config_target: () => import('@/pages/system-config').then(() => {}),
  layer2_config_score: () => import('@/pages/assessment').then(() => {}),
  performance_base_maintenance: () => import('@/pages/assessment/PerformanceBaseMaintainView').then(() => {}),
  layer2_config_constant: () => import('@/pages/system-config').then(() => {}),
  variable_mapping_management: () => import('@/pages/variable-mapping').then(() => {}),
  rule_engine2: () => import('@/pages/rule-engine').then(() => {}),
  template_management: () => import('@/pages/template').then(() => {}),
  layer5_result: () => import('@/pages/result').then(() => {}),
  online_test: () => import('@/pages/online-test').then(() => {}),
  sys_user_management: () => import('@/pages/sys-user').then(() => {}),
  sys_role_management: () => import('@/pages/sys-role').then(() => {}),
  sys_menu_management: () => import('@/pages/sys-menu').then(() => {}),
  sys_dept_management: () => import('@/pages/sys-dept').then(() => {}),
  sys_post_management: () => import('@/pages/sys-post').then(() => {}),
  dict_management: () => import('@/pages/dict').then(() => {}),
  sys_config_management: () => import('@/pages/sys-config').then(() => {}),
  sys_oper_log_management: () => import('@/pages/sys-oper-log').then(() => {}),
  sys_login_log_management: () => import('@/pages/sys-login-log').then(() => {}),
  staff_maintenance: () => import('@/pages/staff-maintenance').then(() => {}),
  notification_center: () => import('@/pages/notification-center').then(() => {}),
};

const PageLoader = () => (
  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100%', minHeight: 400 }}>
    <div style={{ textAlign: 'center' }}>
      <div className="ant-spin-dot ant-spin-dot-spin" style={{ fontSize: 32 }}>
        <span className="ant-spin-dot-item" style={{ backgroundColor: '#4E47DD' }} />
        <span className="ant-spin-dot-item" style={{ backgroundColor: '#4E47DD' }} />
        <span className="ant-spin-dot-item" style={{ backgroundColor: '#4E47DD' }} />
      </div>
    </div>
  </div>
);

const DEFAULT_VALID_VIEWS: string[] = Object.keys(VIEW_COMPONENT_MAP);

const getInitialView = (): ViewState => {
  const rawHash = window.location.hash;
  const hash = rawHash.replace(/^#+/, '');
  const hashWithoutSlash = hash.startsWith('/') ? hash.slice(1) : hash;
  const hashView = hashWithoutSlash.split('?')[0];
  return DEFAULT_VALID_VIEWS.includes(hashView) ? hashView : 'home';
};

const PARENT_VIEW_MAP: Partial<Record<ViewState, ViewState>> = {
  online_test: 'layer5_result',
};

const SUB_VIEW_STATE_KEY = 'pms_sub_view_state';

const UnauthorizedView: React.FC<{ view: string }> = ({ view }) => (
  <div className="rounded-2xl border border-amber-200 bg-white p-8 shadow-sm">
    <Result
      status="403"
      title="暂无访问权限"
      subTitle={`当前账号暂时不能访问“${VIEW_PERMISSION_MAP[view] ? view : '该页面'}”对应页面。菜单会保留显示，方便你了解系统能力。`}
    />
  </div>
);

const AppShell: React.FC = () => {
  const { permissionProfile } = useAppContext();
  const [isLoggedIn, setIsLoggedIn] = useState(Boolean(localStorage.getItem('token') || localStorage.getItem('userInfo')));
  const [currentView, setCurrentView] = useState<ViewState>(getInitialView);
  const [showDataPanel, setShowDataPanel] = useState(false);
  const [preloadedViews, setPreloadedViews] = useState<Set<ViewState>>(new Set(['layer3_indicator']));

  const normalizedCurrentView = useMemo(
    () => (canAccessView(permissionProfile, currentView) ? currentView : 'home'),
    [currentView, permissionProfile],
  );

  useEffect(() => {
    if (!isLoggedIn) return;

    const preloadTimer = setTimeout(() => {
      const viewsToPreload: ViewState[] = ['template_management', 'rule_engine2', 'layer5_result', 'layer2_config_data'];

      viewsToPreload.forEach((view, index) => {
        setTimeout(() => {
          if (!preloadedViews.has(view)) {
            componentPreloadMap[view]().then(() => {
              setPreloadedViews(prev => new Set([...prev, view]));
            }).catch(() => {});
          }
        }, index * 2000);
      });
    }, 3000);

    return () => clearTimeout(preloadTimer);
  }, [isLoggedIn, preloadedViews]);

  useEffect(() => {
    if (!isLoggedIn) return;
    const rawHash = window.location.hash;
    const hashWithoutPrefix = rawHash.replace(/^#+/, '');
    const hashWithoutSlash = hashWithoutPrefix.startsWith('/') ? hashWithoutPrefix.slice(1) : hashWithoutPrefix;
    const queryIndex = hashWithoutSlash.indexOf('?');
    const hashView = queryIndex >= 0 ? hashWithoutSlash.substring(0, queryIndex) : hashWithoutSlash;

    if (hashView !== normalizedCurrentView) {
      window.location.hash = `#${normalizedCurrentView}`;
    }
  }, [normalizedCurrentView, isLoggedIn]);

  useEffect(() => {
    if (!isLoggedIn) return;

    const handleHashChange = () => {
      const rawHash = window.location.hash;
      const hash = rawHash.replace(/^#+/, '');
      const hashWithoutSlash = hash.startsWith('/') ? hash.slice(1) : hash;
      const hashView = hashWithoutSlash.split('?')[0];
      const normalizedHashView = hashView?.replace(/-/g, '_');

      if (DEFAULT_VALID_VIEWS.includes(normalizedHashView)) {
        setCurrentView(normalizedHashView);
      }
    };

    window.addEventListener('hashchange', handleHashChange);
    handleHashChange();
    return () => window.removeEventListener('hashchange', handleHashChange);
  }, [isLoggedIn]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.ctrlKey && e.altKey && e.shiftKey && (e.key === 'D' || e.key === 'd')) {
        e.preventDefault();
        setShowDataPanel(prev => !prev);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  const handleLogout = async () => {
    try {
      await logoutApi();
    } catch (error) {
      console.error('退出登录接口调用失败:', error);
    } finally {
      const rememberedUsername = localStorage.getItem('remembered_username');
      const rememberedPassword = localStorage.getItem('remembered_password');

      localStorage.clear();
      if (rememberedUsername) localStorage.setItem('remembered_username', rememberedUsername);
      if (rememberedPassword) localStorage.setItem('remembered_password', rememberedPassword);

      sessionStorage.clear();

      try {
        await clearIdb();
      } catch (error) {
        console.error('清理 IndexedDB 失败:', error);
      }

      window.location.hash = '';
      window.location.reload();
    }
  };

  const handleViewChange = (view: ViewState) => {
    if (!canAccessView(permissionProfile, view)) {
      message.warning('当前账号暂无该页面访问权限');
      return;
    }

    const currentParent = PARENT_VIEW_MAP[currentView];
    if (currentParent) {
      sessionStorage.setItem(SUB_VIEW_STATE_KEY, JSON.stringify({
        parentView: currentParent,
        subView: currentView,
      }));
    }

    const savedSubViewState = sessionStorage.getItem(SUB_VIEW_STATE_KEY);
    if (savedSubViewState && view !== currentView) {
      try {
        const { parentView, subView } = JSON.parse(savedSubViewState);
        if (view === parentView && currentView !== subView) {
          if (!preloadedViews.has(subView)) {
            componentPreloadMap[subView]().then(() => {
              setPreloadedViews(prev => new Set([...prev, subView]));
            }).catch(() => {});
          }
          setCurrentView(subView);
          return;
        }
      } catch (error) {
        console.error('解析子页面状态失败:', error);
      }
    }

    const newParent = PARENT_VIEW_MAP[view];
    if (!newParent || newParent !== view) {
      const savedState = sessionStorage.getItem(SUB_VIEW_STATE_KEY);
      if (savedState) {
        try {
          const { parentView } = JSON.parse(savedState);
          if (view !== parentView && PARENT_VIEW_MAP[view] !== parentView) {
            sessionStorage.removeItem(SUB_VIEW_STATE_KEY);
          }
        } catch {
          sessionStorage.removeItem(SUB_VIEW_STATE_KEY);
        }
      }
    }

    if (!preloadedViews.has(view)) {
      componentPreloadMap[view]().then(() => {
        setPreloadedViews(prev => new Set([...prev, view]));
      }).catch(() => {});
    }

    setCurrentView(view);
  };

  const renderView = () => {
    if (!canAccessView(permissionProfile, currentView)) {
      return <UnauthorizedView view={currentView} />;
    }

    switch (currentView) {
      case 'layer2_config_data':
      case 'layer2_config_target':
        return <SystemConfigView subTab="target" />;
      case 'layer2_config_constant':
        return <SystemConfigView subTab="constant" />;
      case 'template_management':
        return <TemplateManagementView onNavigate={handleViewChange} />;
      case 'online_test':
        return <OnlineTestView onNavigate={handleViewChange} />;
      default:
        break;
    }

    const Component = VIEW_COMPONENT_MAP[currentView];
    return Component ? <Component /> : <IndicatorView />;
  };

  if (!isLoggedIn) {
    return <LoginPage onLoginSuccess={() => setIsLoggedIn(true)} />;
  }

  return (
    <>
      <Layout currentView={normalizedCurrentView} onChangeView={handleViewChange} onLogout={handleLogout}>
        <Suspense fallback={<PageLoader />}>
          {renderView()}
        </Suspense>
      </Layout>
      {showDataPanel && <DataManagementPanel onClose={() => setShowDataPanel(false)} />}
    </>
  );
};

const App: React.FC = () => (
  <AppProvider>
    <AppShell />
  </AppProvider>
);

export default App;
