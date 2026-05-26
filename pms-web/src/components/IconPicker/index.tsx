import React, { useState } from 'react';
import { Popover, Input } from 'antd';
import * as LucideIcons from 'lucide-react';

// 常用图标列表
const ICON_LIST = [
  // 系统管理
  'Settings', 'Users', 'Shield', 'Menu', 'Building2', 'Briefcase', 'BookOpen',
  'Activity', 'Key', 'Lock', 'Unlock', 'Eye', 'EyeOff', 'Bell', 'BellRing',
  // 数据操作
  'Database', 'Server', 'HardDrive', 'Cloud', 'CloudUpload', 'CloudDownload',
  'File', 'FileText', 'FilePlus', 'Folder', 'FolderOpen', 'FolderPlus',
  // 编辑操作
  'Edit', 'Edit2', 'Edit3', 'Copy', 'Clipboard', 'ClipboardList', 'Paste',
  'Plus', 'Minus', 'X', 'Check', 'CheckCircle', 'XCircle',
  // 视图
  'Layout', 'LayoutDashboard', 'Grid', 'List', 'Table', 'Columns', 'Rows',
  'BarChart', 'BarChart2', 'LineChart', 'PieChart', 'TrendingUp', 'TrendingDown',
  // 导航
  'Home', 'HomeIcon', 'Compass', 'Map', 'MapPin', 'Navigation', 'Navigation2',
  // 搜索过滤
  'Search', 'Filter', 'FilterIcon', 'Sliders', 'SlidersHorizontal',
  // 用户相关
  'User', 'UserPlus', 'UserMinus', 'UserCheck', 'UserX', 'Users', 'UserCircle',
  'Contact', 'Contacts', 'IdCard', 'Badge',
  // 通信
  'Mail', 'MailIcon', 'Send', 'MessageSquare', 'MessageCircle', 'Chat',
  'Phone', 'PhoneIcon', 'PhoneCall', 'Smartphone',
  // 媒体
  'Image', 'ImageIcon', 'Camera', 'Video', 'VideoIcon', 'Music', 'MusicIcon',
  // 状态
  'AlertCircle', 'AlertTriangle', 'Info', 'CheckCircle2', 'XCircleIcon', 'HelpCircle',
  'ThumbsUp', 'ThumbsDown', 'Heart', 'Star', 'StarIcon', 'Flag', 'FlagIcon',
  // 时间
  'Clock', 'ClockIcon', 'Calendar', 'CalendarIcon', 'Timer', 'History',
  // 购物金融
  'ShoppingCart', 'ShoppingBag', 'CreditCard', 'Wallet', 'DollarSign', 'Coins',
  'Package', 'Box', 'Gift', 'Tag', 'Tags',
  // 工具
  'Wrench', 'WrenchIcon', 'Hammer', 'Tool', 'Settings2', 'Cog', 'Cpu',
  'Terminal', 'Code', 'CodeIcon', 'GitBranch', 'GitCommit', 'GitMerge',
  // 箭头方向
  'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight',
  'ArrowUpCircle', 'ArrowDownCircle', 'ArrowLeftCircle', 'ArrowRightCircle',
  'ChevronUp', 'ChevronDown', 'ChevronLeft', 'ChevronRight',
  'Move', 'MoveIcon', 'ExternalLink', 'Link', 'LinkIcon',
  // 其他常用
  'Bookmark', 'BookmarkIcon', 'HeartIcon', 'Award', 'Trophy', 'Target',
  'Zap', 'ZapIcon', 'Flame', 'Sparkles', 'Sun', 'Moon', 'Globe', 'GlobeIcon',
  'Layers', 'LayersIcon', 'Sidebar', 'PanelLeft', 'PanelRight',
  'RefreshCw', 'RefreshCcw', 'RotateCcw', 'RotateCw',
  'Download', 'DownloadIcon', 'Upload', 'UploadIcon', 'Import', 'Export',
];

interface IconPickerProps {
  value?: string;
  onChange?: (value: string) => void;
  placeholder?: string;
}

const IconPicker: React.FC<IconPickerProps> = ({ value, onChange, placeholder }) => {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');

  // 动态获取图标组件
  const getIconComponent = (iconName: string) => {
    const IconComponent = (LucideIcons as any)[iconName];
    if (IconComponent) {
      return <IconComponent className="w-5 h-5" />;
    }
    return null;
  };

  // 过滤图标
  const filteredIcons = ICON_LIST.filter(name =>
    name.toLowerCase().includes(search.toLowerCase())
  );

  // 当前选中的图标
  const SelectedIcon = value ? getIconComponent(value) : null;

  const content = (
    <div className="w-[320px]">
      <Input
        placeholder="搜索图标..."
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        className="mb-2"
        allowClear
      />
      <div className="grid grid-cols-8 gap-1 max-h-[240px] overflow-y-auto">
        {filteredIcons.map((iconName) => {
          const IconComponent = (LucideIcons as any)[iconName];
          return (
            <div
              key={iconName}
              className={`flex items-center justify-center w-9 h-9 rounded cursor-pointer hover:bg-gray-100 transition-colors ${
                value === iconName ? 'bg-blue-100 ring-1 ring-blue-500' : ''
              }`}
              onClick={() => {
                onChange?.(iconName);
                setOpen(false);
              }}
              title={iconName}
            >
              {IconComponent && <IconComponent className="w-5 h-5" />}
            </div>
          );
        })}
      </div>
      {filteredIcons.length === 0 && (
        <div className="text-center text-gray-400 py-4">未找到匹配的图标</div>
      )}
    </div>
  );

  return (
    <Popover
      open={open}
      onOpenChange={setOpen}
      content={content}
      trigger="click"
      placement="bottomLeft"
    >
      <div className="flex items-center gap-2 h-[32px] px-3 border border-gray-300 rounded hover:border-blue-500 cursor-pointer transition-colors">
        {SelectedIcon ? (
          <>
            {SelectedIcon}
            <span className="text-gray-600 text-sm">{value}</span>
          </>
        ) : (
          <span className="text-gray-400 text-sm">{placeholder || '请选择图标'}</span>
        )}
      </div>
    </Popover>
  );
};

export default IconPicker;