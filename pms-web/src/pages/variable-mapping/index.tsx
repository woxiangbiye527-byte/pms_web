import React, { useMemo, useState } from 'react';
import { Button, Empty, Input, Modal, Popconfirm, Select, Table, Tag, message } from 'antd';
import { ClipboardList, Plus, Search } from 'lucide-react';
import { useAppContext } from '@/store/appStore';
import { loadFunctionalAssessmentSourceRows } from '@/api/functionalAssessmentApi';
import type { ConfigItem } from '@/types';

type VariableSource = 'manual' | 'metric' | 'target' | 'score' | 'oa' | 'attendance' | 'deduction' | 'rule_result' | 'system_config';
type VariableCategory = 'basic' | 'result';

const SOURCE_OPTIONS: Array<{ label: string; value: VariableSource }> = [
  { label: '手工维护', value: 'manual' },
  { label: '业务指标', value: 'metric' },
  { label: '目标配置', value: 'target' },
  { label: '评分配置', value: 'score' },
  { label: 'OA评分同步', value: 'oa' },
  { label: '考勤导入', value: 'attendance' },
  { label: '社保公积金个税导入', value: 'deduction' },
  { label: '规则计算结果', value: 'rule_result' },
  { label: '系统配置', value: 'system_config' },
];

const sourceLabel = (value?: string) => SOURCE_OPTIONS.find(item => item.value === value)?.label || '规则编辑器同步';
const VARIABLE_KEY_REG = /^[A-Za-z_][A-Za-z0-9_]*$/;
const FIELD_STORAGE = [
  { fieldsKey: 'pms_functional_attendance_custom_fields', rowsKey: 'pms_functional_attendance_rows', source: 'attendance' as VariableSource },
  { fieldsKey: 'pms_functional_deduction_custom_fields', rowsKey: 'pms_functional_deduction_rows', source: 'deduction' as VariableSource },
];

const readJson = <T,>(key: string, fallback: T): T => {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
};

const normalizeName = (value: string) => value.trim().toLowerCase();
const normalizeLabel = (value: string) => value.replace(/\s+/g, '').trim().toLowerCase();
const compact = (values: string[]) => Array.from(new Set(values.map(value => value.trim()).filter(Boolean)));
const parseBatchLine = (line: string) => {
  const tabCells = line.split(/\t|,|，/).map(cell => cell.trim()).filter(Boolean);
  if (tabCells.length >= 2) return { name: tabCells[0], variable: tabCells[1] };
  const match = line.trim().match(/^(.*?)\s+([A-Za-z_][A-Za-z0-9_]*)$/);
  return match ? { name: match[1].trim(), variable: match[2].trim() } : null;
};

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
  const [batchOpen, setBatchOpen] = useState(false);
  const [batchText, setBatchText] = useState('');

  const mappings = useMemo(
    () => systemConfigs.filter(item => item.type === 'variable_mapping'),
    [systemConfigs],
  );

  const rows = useMemo(() => {
    const normalized = keyword.trim().toLowerCase();
    return mappings.filter(item => {
      if ((item.extraParams?.category || 'result') !== activeCategory) return false;
      if (!normalized) return true;
      const name = String(item.extraParams?.configName || item.extraParams?.label || '');
      return item.metricId.toLowerCase().includes(normalized) || name.toLowerCase().includes(normalized);
    }).sort((a, b) => {
      const aPreset = a.extraParams?.isPreset ? 1 : 0;
      const bPreset = b.extraParams?.isPreset ? 1 : 0;
      return aPreset - bPreset;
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
    if (!VARIABLE_KEY_REG.test(normalizedKey)) {
      message.warning('变量名只能使用英文、数字和下划线，且不能以数字开头');
      return;
    }
    const duplicate = mappings.some(item => item.metricId.trim() && item.metricId === normalizedKey && item.id !== editingId);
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

  const applyBatchVariables = () => {
    const pairs = batchText
      .split(/\r?\n/)
      .map(line => line.trim())
      .filter(Boolean)
      .map(parseBatchLine)
      .filter((item): item is { name: string; variable: string } => Boolean(item?.name && item.variable));

    if (!pairs.length) {
      message.warning('请粘贴两列内容：中文名称和变量名');
      return;
    }

    const variables = new Map<string, string>();
    for (const { name, variable } of pairs) {
      if (!VARIABLE_KEY_REG.test(variable)) {
        message.warning(`变量名格式不正确：${variable}`);
        return;
      }
      variables.set(normalizeLabel(name), variable);
    }

    let updated = 0;
    const duplicated: string[] = [];
    const unmatched = new Set(variables.keys());
    setSystemConfigs(prev => {
      const nextKeys = new Set(
        prev
          .filter(item => item.type === 'variable_mapping')
          .map(item => item.metricId.trim())
          .filter(Boolean),
      );
      return prev.map(item => {
        if (item.type !== 'variable_mapping') return item;
        const name = String(item.extraParams?.configName || item.extraParams?.label || '');
        const nextKey = variables.get(normalizeLabel(name));
        if (!nextKey || nextKey === item.metricId) return item;
        unmatched.delete(normalizeLabel(name));
        if (item.metricId.trim()) nextKeys.delete(item.metricId);
        if (nextKeys.has(nextKey)) {
          duplicated.push(`${name} -> ${nextKey}`);
          nextKeys.add(item.metricId);
          return item;
        }
        nextKeys.add(nextKey);
        updated += 1;
        return { ...item, metricId: nextKey };
      });
    });

    if (!updated) {
      if (duplicated.length) {
        message.warning(`未更新：${duplicated.slice(0, 3).join('、')} 已存在`);
        return;
      }
      message.warning(`未匹配到中文名称：${Array.from(unmatched).slice(0, 3).join('、')}`);
      return;
    }
    message.success(`已更新 ${updated} 条变量名${duplicated.length ? `，跳过 ${duplicated.length} 条重复` : ''}`);
    setBatchOpen(false);
    setBatchText('');
  };

  const importUploadedFields = () => {
    const existingNames = new Set(mappings.map(item => normalizeName(String(item.extraParams?.configName || item.extraParams?.label || ''))));
    const nextItems: ConfigItem[] = [];

    FIELD_STORAGE.forEach(({ fieldsKey, rowsKey, source }) => {
      const configuredFields = readJson<string[]>(fieldsKey, []);
      const rowsData = readJson<Record<string, string>[]>(rowsKey, []);
      const rowFields = rowsData.flatMap(row => Object.keys(row));
      compact([...configuredFields, ...rowFields])
        .filter(name => normalizeName(name) !== normalizeName('序号'))
        .forEach(name => {
          const normalized = normalizeName(name);
          if (existingNames.has(normalized)) return;
          existingNames.add(normalized);
          nextItems.push({
            id: `vm_field_${source}_${Date.now()}_${nextItems.length}`,
            metricId: '',
            type: 'variable_mapping',
            period: 'GLOBAL',
            value: 0,
            status: 'approved',
            extraParams: { configName: name, label: name, source, category: 'basic' },
          });
        });
    });

    const scoreFields = compact([
      '姓名',
      '一级部门',
      '二级部门',
      '岗位',
      '绩效得分',
      '绩效加分',
      '合计',
      ...loadFunctionalAssessmentSourceRows().flatMap(row => Object.keys(row.customFields || {})),
    ]);
    scoreFields
      .filter(name => normalizeName(name) !== normalizeName('序号'))
      .forEach(name => {
        const normalized = normalizeName(name);
        if (existingNames.has(normalized)) return;
        existingNames.add(normalized);
        nextItems.push({
          id: `vm_field_oa_${Date.now()}_${nextItems.length}`,
          metricId: '',
          type: 'variable_mapping',
          period: 'GLOBAL',
          value: 0,
          status: 'approved',
          extraParams: { configName: name, label: name, source: 'oa', category: 'basic' },
        });
      });

    if (!nextItems.length) {
      message.info('没有发现新的导入字段');
      return;
    }

    setSystemConfigs(prev => [...prev, ...nextItems]);
    setActiveCategory('basic');
    message.success(`已读取 ${nextItems.length} 个字段，请继续维护变量名`);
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
          <div className="flex flex-wrap gap-2">
            <Button onClick={importUploadedFields}>读取导入字段</Button>
            <Button icon={<ClipboardList className="h-4 w-4" />} onClick={() => setBatchOpen(true)}>批量维护变量名</Button>
            <Button type="primary" icon={<Plus className="h-4 w-4" />} onClick={openCreate}>新增映射</Button>
          </div>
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

      <section className="overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm">
        <div className="flex items-center justify-between border-b border-gray-100 bg-slate-50/70 px-4 py-3">
          <div>
            <div className="text-base font-semibold text-gray-900">变量映射数据</div>
            <div className="text-xs text-gray-500">中文字段用于匹配导入数据，变量名用于 GoRules 输入配置。</div>
          </div>
          <div className="text-sm text-gray-500">{rows.length} 条</div>
        </div>
        <Table
          rowKey={(item, index) => `${item.id}-${index}`}
          size="small"
          dataSource={rows}
          locale={{ emptyText: <Empty description="暂无变量映射，请新增一条记录" /> }}
          pagination={{ pageSize: 12, showSizeChanger: false }}
          scroll={{ x: 900 }}
          bordered
          className="[&_.ant-table-cell]:!align-middle [&_.ant-table-cell]:!border-gray-100 [&_.ant-table-cell]:!py-2 [&_.ant-table-tbody>tr:hover>td]:!bg-sky-50/60 [&_.ant-table-thead>tr>th]:!bg-slate-50 [&_.ant-table-thead>tr>th]:!font-semibold [&_.ant-table-thead>tr>th]:!text-slate-700"
          rowClassName={(_, index) => (index % 2 === 0 ? 'bg-white' : 'bg-slate-50/50')}
          columns={[
            { title: '中文名称', align: 'center', width: 220, render: (_, item) => item.extraParams?.configName || item.extraParams?.label || '-' },
            { title: '变量名', dataIndex: 'metricId', align: 'center', width: 240, render: value => value ? <code className="rounded bg-indigo-50 px-2 py-1 text-indigo-700">{value}</code> : <Tag color="orange">待维护</Tag> },
            { title: '来源', align: 'center', width: 180, render: (_, item) => <Tag color="blue">{sourceLabel(item.extraParams?.source)}</Tag> },
            {
              title: '操作',
              width: 170,
              align: 'center',
              render: (_, item) => (
                <div className="flex justify-center gap-2">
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

      <Modal
        title="批量维护变量名"
        open={batchOpen}
        onCancel={() => setBatchOpen(false)}
        onOk={applyBatchVariables}
        okText="识别并回填"
        cancelText="取消"
        width={680}
      >
        <div className="space-y-3 pt-3">
          <p className="text-sm text-gray-500">从 Excel 粘贴两列内容：第一列中文名称，第二列变量名。系统会按中文名称匹配已有映射并回填变量名。</p>
          <Input.TextArea
            value={batchText}
            onChange={e => setBatchText(e.target.value)}
            rows={10}
            placeholder={'实际出勤\tactual_attendance_days\n绩效得分\tperformance_score'}
          />
        </div>
      </Modal>
    </div>
  );
};

export default VariableMappingView;
