import React, { useMemo, useState } from 'react';
import { Button, Empty, Input, Modal, Popconfirm, Select, Table, Tag, message } from 'antd';
import { Plus, Search } from 'lucide-react';
import { useAppContext } from '@/store/appStore';
import type { ConfigItem } from '@/types';

type VariableSource = 'manual' | 'metric' | 'target' | 'score' | 'oa' | 'rule_result' | 'system_config';
type VariableCategory = 'basic' | 'result';

const SOURCE_OPTIONS: Array<{ label: string; value: VariableSource }> = [
  { label: '手工维护', value: 'manual' },
  { label: '业务指标', value: 'metric' },
  { label: '目标配置', value: 'target' },
  { label: '评分配置', value: 'score' },
  { label: 'OA评分同步', value: 'oa' },
  { label: '规则计算结果', value: 'rule_result' },
  { label: '系统配置', value: 'system_config' },
];

const sourceLabel = (value?: string) => SOURCE_OPTIONS.find(item => item.value === value)?.label || '规则编辑器同步';

const VariableMappingView: React.FC = () => {
  const { systemConfigs, setSystemConfigs } = useAppContext();
  const [keyword, setKeyword] = useState('');
  const [open, setOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [key, setKey] = useState('');
  const [label, setLabel] = useState('');
  const [source, setSource] = useState<VariableSource>('manual');
  const [category, setCategory] = useState<VariableCategory>('basic');
  const [activeCategory, setActiveCategory] = useState<VariableCategory>('basic');

  const mappings = useMemo(
    () => systemConfigs.filter(item => item.type === 'variable_mapping'),
    [systemConfigs],
  );

  const rows = useMemo(() => {
    const normalized = keyword.trim().toLowerCase();
    if (!normalized) return mappings;
    return mappings.filter(item => {
      if ((item.extraParams?.category || 'result') !== activeCategory) return false;
      const name = String(item.extraParams?.configName || item.extraParams?.label || '');
      return item.metricId.toLowerCase().includes(normalized) || name.toLowerCase().includes(normalized);
    });
  }, [activeCategory, keyword, mappings]);

  const closeModal = () => {
    setOpen(false);
    setEditingId(null);
    setKey('');
    setLabel('');
    setSource('manual');
    setCategory('basic');
  };

  const openCreate = () => {
    closeModal();
    setOpen(true);
  };

  const openEdit = (item: ConfigItem) => {
    setEditingId(item.id);
    setKey(item.metricId);
    setLabel(String(item.extraParams?.configName || item.extraParams?.label || ''));
    setSource((item.extraParams?.source as VariableSource) || 'manual');
    setCategory((item.extraParams?.category as VariableCategory) || 'result');
    setOpen(true);
  };

  const saveMapping = () => {
    const normalizedKey = key.trim();
    const normalizedLabel = label.trim();
    if (!normalizedKey || !normalizedLabel) {
      message.warning('请填写变量名和中文名称');
      return;
    }
    if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(normalizedKey)) {
      message.warning('变量名只能使用英文、数字和下划线，且不能以数字开头');
      return;
    }
    const duplicate = mappings.some(item => item.metricId === normalizedKey && item.id !== editingId);
    if (duplicate) {
      message.warning('该变量名已存在，请编辑已有映射');
      return;
    }
    setSystemConfigs(prev => {
      const nextItem: ConfigItem = {
        id: editingId || `vm_${Date.now()}`,
        metricId: normalizedKey,
        type: 'variable_mapping',
        period: 'GLOBAL',
        value: 0,
        status: 'approved',
        extraParams: { configName: normalizedLabel, label: normalizedLabel, source, category },
      };
      return editingId
        ? prev.map(item => item.id === editingId ? { ...item, ...nextItem } : item)
        : [...prev, nextItem];
    });
    message.success(editingId ? '变量映射已更新' : '变量映射已新增');
    closeModal();
  };

  const removeMapping = (id: string) => {
    setSystemConfigs(prev => prev.filter(item => item.id !== id));
    message.success('变量映射已删除');
  };

  return (
    <div className="mx-auto max-w-7xl space-y-5 p-2">
      <section className="rounded-2xl border border-gray-200 bg-white p-6 shadow-sm">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="text-xl font-bold text-gray-900">变量映射表</h1>
            <p className="mt-2 text-sm text-gray-500">
              维护 GoRules 变量名与中文名称的对应关系。规则编辑器新增的结果指标会自动同步到这里。
            </p>
          </div>
          <Button type="primary" icon={<Plus className="h-4 w-4" />} onClick={openCreate}>新增映射</Button>
        </div>
        <Input
          className="mt-5 max-w-md"
          prefix={<Search className="h-4 w-4 text-gray-400" />}
          value={keyword}
          onChange={e => setKeyword(e.target.value)}
          placeholder="搜索变量名或中文名称"
        />
        <div className="mt-5 flex gap-2">
          {([
            ['basic', '基础数据'],
            ['result', '结果数据'],
          ] as const).map(([value, text]) => (
            <Button key={value} type={activeCategory === value ? 'primary' : 'default'} onClick={() => setActiveCategory(value)}>
              {text}
            </Button>
          ))}
        </div>
      </section>

      <section className="rounded-2xl border border-gray-200 bg-white p-6 shadow-sm">
        <Table
          rowKey="id"
          dataSource={rows}
          locale={{ emptyText: <Empty description="暂无变量映射，请新增一条记录" /> }}
          pagination={{ pageSize: 12, showSizeChanger: false }}
          columns={[
            { title: '变量名', dataIndex: 'metricId', render: value => <code className="text-indigo-700">{value}</code> },
            { title: '中文名称', render: (_, item) => item.extraParams?.configName || item.extraParams?.label || '-' },
            { title: '来源', render: (_, item) => <Tag color="blue">{sourceLabel(item.extraParams?.source)}</Tag> },
            {
              title: '操作',
              width: 170,
              render: (_, item) => (
                <div className="flex gap-2">
                  <Button size="small" onClick={() => openEdit(item)}>编辑</Button>
                  <Popconfirm title="确认删除该变量映射？" onConfirm={() => removeMapping(item.id)}>
                    <Button size="small" danger>删除</Button>
                  </Popconfirm>
                </div>
              ),
            },
          ]}
        />
      </section>

      <Modal
        title={editingId ? '编辑变量映射' : '新增变量映射'}
        open={open}
        onCancel={closeModal}
        onOk={saveMapping}
        okText="保存"
        cancelText="取消"
      >
        <div className="space-y-4 pt-3">
          <label className="block space-y-2">
            <span className="text-sm font-semibold text-gray-700">变量名</span>
            <Input value={key} onChange={e => setKey(e.target.value)} placeholder="例如：ab_product_achieve_rate" />
          </label>
          <label className="block space-y-2">
            <span className="text-sm font-semibold text-gray-700">中文名称</span>
            <Input value={label} onChange={e => setLabel(e.target.value)} placeholder="例如：AB品达成率" />
          </label>
          <label className="block space-y-2">
            <span className="text-sm font-semibold text-gray-700">数据分类</span>
            <Select
              className="w-full"
              value={category}
              options={[
                { label: '基础数据', value: 'basic' },
                { label: '结果数据', value: 'result' },
              ]}
              onChange={setCategory}
            />
          </label>
          <label className="block space-y-2">
            <span className="text-sm font-semibold text-gray-700">来源</span>
            <Select className="w-full" value={source} options={SOURCE_OPTIONS} onChange={setSource} />
          </label>
        </div>
      </Modal>
    </div>
  );
};

export default VariableMappingView;
