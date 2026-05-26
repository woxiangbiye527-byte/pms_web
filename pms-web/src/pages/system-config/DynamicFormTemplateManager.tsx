import React, { useMemo, useState, useEffect } from 'react';
import { Plus, X, Trash2, GripVertical, Save, ArrowLeft, Edit2, Copy, FileText, Variable, ToggleLeft, ChevronDown, ChevronUp, Layers } from 'lucide-react';
import { useAppContext } from '@/store/appStore';

/* ── 数据模型 ── */
export interface FormFieldDef {
  id: string;
  name: string;
  key: string;
  type: 'number' | 'text' | 'select' | 'date';
  unit?: string;
  required: boolean;
  options?: string[];
  defaultValue?: string;
  sort: number;
}

export interface FormTemplate {
  id: string;
  name: string;
  description: string;
  department: string;
  linkedProcessId?: string;
  fields: FormFieldDef[];
  createdAt: string;
  updatedAt: string;
}

const STORAGE_KEY = 'pms_form_templates';

/** 固定的「姓名」首列，不可删除、不可改名 */
export const FIXED_NAME_FIELD: FormFieldDef = {
  id: '__name__',
  name: '姓名',
  key: 'name',
  type: 'text',
  required: true,
  sort: -1,
};

export const loadTemplates = (): FormTemplate[] => {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch { return []; }
};

const saveTemplates = (list: FormTemplate[]) => {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(list));
};

const uid = () => `f_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;

const FIELD_TYPE_LABELS: Record<FormFieldDef['type'], string> = {
  number: '数值',
  text: '文本',
  select: '下拉选项',
  date: '日期',
};

const FIELD_TYPE_COLORS: Record<FormFieldDef['type'], string> = {
  number: 'bg-blue-100 text-blue-700',
  text: 'bg-emerald-100 text-emerald-700',
  select: 'bg-amber-100 text-amber-700',
  date: 'bg-purple-100 text-purple-700',
};

/* ── 字段编辑行 ── */
const FieldRow: React.FC<{
  field: FormFieldDef;
  onChange: (f: FormFieldDef) => void;
  onRemove: () => void;
  onMoveUp: () => void;
  onMoveDown: () => void;
  isFirst: boolean;
  isLast: boolean;
  locked?: boolean;
}> = ({ field, onChange, onRemove, onMoveUp, onMoveDown, isFirst, isLast, locked }) => {
  const [expanded, setExpanded] = useState(false);

  return (
    <div className={`group bg-white border rounded-xl p-4 transition-all ${locked ? 'border-indigo-200 bg-indigo-50/20' : 'border-gray-200 hover:border-indigo-200 hover:shadow-sm'}`}>
      {/* 主行 */}
      <div className="flex items-center gap-3">
        {locked ? (
          <div className="flex-shrink-0 w-6 flex items-center justify-center">
            <span className="text-[10px] font-bold text-indigo-400">固定</span>
          </div>
        ) : (
          <div className="flex flex-col gap-0.5 flex-shrink-0">
            <button onClick={onMoveUp} disabled={isFirst} className="p-0.5 text-gray-300 hover:text-gray-500 disabled:opacity-30 transition" title="上移">
              <ChevronUp className="w-3.5 h-3.5" />
            </button>
            <GripVertical className="w-3.5 h-3.5 text-gray-300" />
            <button onClick={onMoveDown} disabled={isLast} className="p-0.5 text-gray-300 hover:text-gray-500 disabled:opacity-30 transition" title="下移">
              <ChevronDown className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        <input
          value={field.name}
          onChange={e => onChange({ ...field, name: e.target.value })}
          placeholder="字段名称"
          disabled={locked}
          className={`flex-1 min-w-0 px-3 py-2 border border-gray-200 rounded-lg text-sm font-medium outline-none transition ${locked ? 'bg-gray-100 text-gray-500 cursor-not-allowed' : 'focus:ring-2 focus:ring-indigo-200 focus:border-indigo-400'}`}
        />
        <input
          value={field.key}
          onChange={e => onChange({ ...field, key: e.target.value })}
          placeholder="变量名 (英文)"
          disabled={locked}
          className={`w-36 px-3 py-2 border border-gray-200 rounded-lg text-sm font-mono text-gray-600 outline-none transition ${locked ? 'bg-gray-100 cursor-not-allowed' : 'focus:ring-2 focus:ring-indigo-200 focus:border-indigo-400'}`}
        />
        <select
          value={field.type}
          onChange={e => onChange({ ...field, type: e.target.value as FormFieldDef['type'] })}
          disabled={locked}
          className={`w-28 px-3 py-2 border border-gray-200 rounded-lg text-sm bg-white outline-none transition ${locked ? 'bg-gray-100 cursor-not-allowed' : 'focus:ring-2 focus:ring-indigo-200 focus:border-indigo-400'}`}
        >
          {Object.entries(FIELD_TYPE_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>

        <button
          onClick={() => !locked && onChange({ ...field, required: !field.required })}
          disabled={locked}
          className={`px-2.5 py-1.5 rounded-lg text-xs font-bold border transition ${field.required ? 'bg-red-50 text-red-600 border-red-200' : 'bg-gray-50 text-gray-400 border-gray-200'} ${locked ? 'opacity-60 cursor-not-allowed' : ''}`}
          title="是否必填"
        >
          {field.required ? '必填' : '选填'}
        </button>

        {!locked && (
          <button onClick={() => setExpanded(!expanded)} className="p-1.5 text-gray-400 hover:text-indigo-500 transition" title="展开高级设置">
            <ChevronDown className={`w-4 h-4 transition-transform ${expanded ? 'rotate-180' : ''}`} />
          </button>
        )}

        {!locked ? (
          <button onClick={onRemove} className="p-1.5 text-gray-300 hover:text-red-500 transition" title="删除字段">
            <Trash2 className="w-4 h-4" />
          </button>
        ) : (
          <div className="w-7" /> /* placeholder */
        )}
      </div>

      {/* 展开区 */}
      {expanded && (
        <div className="mt-3 pt-3 border-t border-gray-100 grid grid-cols-3 gap-3 animate-fade-in">
          <div>
            <label className="text-xs font-bold text-gray-500 mb-1 block">单位</label>
            <input
              value={field.unit || ''}
              onChange={e => onChange({ ...field, unit: e.target.value })}
              placeholder="如：元、%、件"
              className="w-full px-3 py-1.5 border border-gray-200 rounded-lg text-sm outline-none focus:border-indigo-400 transition"
            />
          </div>
          <div>
            <label className="text-xs font-bold text-gray-500 mb-1 block">默认值</label>
            <input
              value={field.defaultValue || ''}
              onChange={e => onChange({ ...field, defaultValue: e.target.value })}
              placeholder="默认值"
              className="w-full px-3 py-1.5 border border-gray-200 rounded-lg text-sm outline-none focus:border-indigo-400 transition"
            />
          </div>
          {field.type === 'select' && (
            <div>
              <label className="text-xs font-bold text-gray-500 mb-1 block">选项（逗号分隔）</label>
              <input
                value={(field.options || []).join(',')}
                onChange={e => onChange({ ...field, options: e.target.value.split(',').map(s => s.trim()).filter(Boolean) })}
                placeholder="选项A,选项B,选项C"
                className="w-full px-3 py-1.5 border border-gray-200 rounded-lg text-sm outline-none focus:border-indigo-400 transition"
              />
            </div>
          )}
        </div>
      )}
    </div>
  );
};

/* ── 模板编辑器 ── */
const TemplateEditor: React.FC<{
  template: FormTemplate | null;
  department: string;
  processOptions: Array<{ label: string; value: string }>;
  onSave: (t: FormTemplate) => void;
  onCancel: () => void;
}> = ({ template, department, processOptions, onSave, onCancel }) => {
  const isNew = !template;
  const [name, setName] = useState(template?.name || '');
  const [description, setDescription] = useState(template?.description || '');
  const [linkedProcessId, setLinkedProcessId] = useState(template?.linkedProcessId || '');
  // 自定义字段（不含固定的「姓名」列）
  const [fields, setFields] = useState<FormFieldDef[]>(
    (template?.fields || []).filter(f => f.id !== '__name__')
  );
  // 展示用：固定姓名列 + 自定义字段
  const allFields = [FIXED_NAME_FIELD, ...fields];

  const addField = () => {
    setFields(prev => [...prev, {
      id: uid(),
      name: '',
      key: '',
      type: 'number',
      required: false,
      sort: prev.length,
    }]);
  };

  const updateField = (index: number, f: FormFieldDef) => {
    setFields(prev => prev.map((item, i) => i === index ? f : item));
  };

  const removeField = (index: number) => {
    setFields(prev => prev.filter((_, i) => i !== index));
  };

  const moveField = (index: number, dir: -1 | 1) => {
    const next = [...fields];
    const target = index + dir;
    if (target < 0 || target >= next.length) return;
    [next[index], next[target]] = [next[target], next[index]];
    setFields(next.map((f, i) => ({ ...f, sort: i })));
  };

  const handleSave = () => {
    if (!name.trim()) { alert('请输入模板名称'); return; }
    const now = new Date().toISOString();
    // 保存时包含固定姓名列
    onSave({
      id: template?.id || uid(),
      name: name.trim(),
      description: description.trim(),
      department,
      linkedProcessId: linkedProcessId || undefined,
      fields: [FIXED_NAME_FIELD, ...fields.map((f, i) => ({ ...f, sort: i }))],
      createdAt: template?.createdAt || now,
      updatedAt: now,
    });
  };

  return (
    <div className="flex flex-col h-full">
      {/* 头部 */}
      <div className="flex items-center justify-between px-8 py-5 border-b border-gray-200 bg-gradient-to-r from-white to-indigo-50/30 flex-shrink-0">
        <div className="flex items-center gap-4">
          <button onClick={onCancel} className="p-2 hover:bg-gray-100 rounded-xl text-gray-400 hover:text-gray-600 transition">
            <ArrowLeft className="w-5 h-5" />
          </button>
          <div>
            <h2 className="text-lg font-black text-gray-900">{isNew ? '新增模板' : '编辑模板'}</h2>
            <p className="text-xs text-gray-400 mt-0.5">为当前部门定义数据采集表单结构</p>
          </div>
        </div>
        <button
          onClick={handleSave}
          className="inline-flex items-center gap-2 px-6 py-2.5 bg-indigo-600 text-white text-sm font-bold rounded-xl hover:bg-indigo-700 shadow-lg shadow-indigo-200 transition"
        >
          <Save className="w-4 h-4" /> 保存模板
        </button>
      </div>

      {/* 内容 */}
      <div className="flex-1 overflow-y-auto px-8 py-6 space-y-6">
        {/* 基本信息 */}
        <div className="bg-gray-50 rounded-2xl border border-gray-200 p-6">
          <h3 className="text-sm font-bold text-gray-700 mb-4 flex items-center gap-2">
            <FileText className="w-4 h-4 text-indigo-500" /> 基本信息
          </h3>
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
            <div>
              <label className="text-xs font-bold text-gray-500 mb-1.5 block">模板名称 <span className="text-red-400">*</span></label>
              <input
                value={name}
                onChange={e => setName(e.target.value)}
                placeholder="如：月度绩效考核数据"
                className="w-full px-4 py-2.5 border border-gray-200 rounded-xl text-sm font-medium bg-white focus:ring-2 focus:ring-indigo-200 focus:border-indigo-400 outline-none transition"
              />
            </div>
            <div>
              <label className="text-xs font-bold text-gray-500 mb-1.5 block">描述</label>
              <input
                value={description}
                onChange={e => setDescription(e.target.value)}
                placeholder="模板用途说明（可选）"
                className="w-full px-4 py-2.5 border border-gray-200 rounded-xl text-sm bg-white focus:ring-2 focus:ring-indigo-200 focus:border-indigo-400 outline-none transition"
              />
            </div>
          </div>
        </div>

        {/* 字段列表 */}
        <div>
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-sm font-bold text-gray-700 flex items-center gap-2">
              <Variable className="w-4 h-4 text-indigo-500" /> 字段定义
              <span className="text-xs font-normal text-gray-400 ml-1">({fields.length} 个字段)</span>
            </h3>
            <button
              onClick={addField}
              className="inline-flex items-center gap-1.5 px-4 py-2 bg-indigo-50 text-indigo-600 text-sm font-bold rounded-xl border border-indigo-100 hover:bg-indigo-100 transition"
            >
              <Plus className="w-4 h-4" /> 添加字段
            </button>
          </div>

          {/* 固定「姓名」行 */}
          <div className="space-y-2">
            <FieldRow
              field={FIXED_NAME_FIELD}
              onChange={() => {}}
              onRemove={() => {}}
              onMoveUp={() => {}}
              onMoveDown={() => {}}
              isFirst isLast={fields.length === 0}
              locked
            />
            {fields.map((f, i) => (
              <FieldRow
                key={f.id}
                field={f}
                onChange={updated => updateField(i, updated)}
                onRemove={() => removeField(i)}
                onMoveUp={() => moveField(i, -1)}
                onMoveDown={() => moveField(i, 1)}
                isFirst={i === 0}
                isLast={i === fields.length - 1}
              />
            ))}
          </div>
          {fields.length === 0 && (
            <div className="mt-3 border-2 border-dashed border-gray-200 rounded-2xl p-8 text-center">
              <p className="text-xs text-gray-300 mb-3">点击上方「添加字段」继续定义数据列</p>
              <button onClick={addField} className="inline-flex items-center gap-1.5 px-4 py-2 bg-indigo-600 text-white text-sm font-bold rounded-xl hover:bg-indigo-700 transition">
                <Plus className="w-4 h-4" /> 添加字段
              </button>
            </div>
          )}
        </div>

        {/* 预览区 */}
        <div className="bg-gradient-to-br from-indigo-50/50 to-violet-50/50 rounded-2xl border border-indigo-100 p-6">
          <h3 className="text-sm font-bold text-gray-700 mb-4">表单预览（下载 Excel 后的列结构）</h3>
          <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-gray-50 border-b border-gray-200">
                  {allFields.map(f => (
                    <th key={f.id} className="px-4 py-2.5 text-left text-xs font-bold text-gray-500">
                      {f.name || '(未命名)'}
                      {f.unit && <span className="text-gray-300 font-normal ml-1">({f.unit})</span>}
                      {f.required && <span className="text-red-400 ml-0.5">*</span>}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {['张三', '李四'].map((n, i) => (
                  <tr key={i} className="border-b border-gray-100 last:border-0">
                    {allFields.map((f, j) => (
                      <td key={f.id} className="px-4 py-2.5">
                        {j === 0 ? (
                          <span className="font-medium text-gray-700">{n}</span>
                        ) : (
                          <span className={`inline-block px-2 py-0.5 rounded text-xs font-medium ${FIELD_TYPE_COLORS[f.type]}`}>
                            {FIELD_TYPE_LABELS[f.type]}
                          </span>
                        )}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
};

/* ── 主组件：模板管理弹窗 ── */
export const DynamicFormTemplateManager: React.FC<{
  visible: boolean;
  department: string;
  onClose: () => void;
}> = ({ visible, department, onClose }) => {
  const { processes } = useAppContext();
  const [templates, setTemplates] = useState<FormTemplate[]>([]);
  const [editingTemplate, setEditingTemplate] = useState<FormTemplate | null | 'NEW'>(null);
  const processOptions = useMemo(() => processes.filter(process => process.department === department).map(process => ({ label: process.name, value: process.id })), [department, processes]);

  useEffect(() => {
    if (visible) setTemplates(loadTemplates().filter(t => t.department === department));
  }, [visible, department]);

  const handleSave = (t: FormTemplate) => {
    const all = loadTemplates();
    const idx = all.findIndex(x => x.id === t.id);
    if (idx >= 0) all[idx] = t;
    else all.push(t);
    saveTemplates(all);
    setTemplates(all.filter(x => x.department === department));
    setEditingTemplate(null);
  };

  const handleDelete = (id: string) => {
    if (!confirm('确认删除该模板？')) return;
    const all = loadTemplates().filter(x => x.id !== id);
    saveTemplates(all);
    setTemplates(all.filter(x => x.department === department));
  };

  const handleDuplicate = (t: FormTemplate) => {
    const copy: FormTemplate = {
      ...t,
      id: uid(),
      name: `${t.name} (副本)`,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    const all = loadTemplates();
    all.push(copy);
    saveTemplates(all);
    setTemplates(all.filter(x => x.department === department));
  };

  if (!visible) return null;

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center">
      {/* 遮罩 */}
      <div className="absolute inset-0 bg-black/30 backdrop-blur-sm" onClick={() => { if (!editingTemplate) onClose(); }} />

      {/* 主卡片 75% */}
      <div className="relative w-[75%] max-w-[1200px] h-[80vh] bg-white rounded-2xl shadow-2xl shadow-gray-400/20 border border-gray-200 flex flex-col overflow-hidden animate-fade-in">
        {editingTemplate ? (
          <TemplateEditor
            template={editingTemplate === 'NEW' ? null : editingTemplate}
            department={department}
            processOptions={processOptions}
            onSave={handleSave}
            onCancel={() => setEditingTemplate(null)}
          />
        ) : (
          <>
            {/* 头部 */}
            <div className="flex items-center justify-between px-8 py-5 border-b border-gray-200 bg-gradient-to-r from-white to-indigo-50/30 flex-shrink-0">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 bg-gradient-to-br from-indigo-500 to-violet-600 rounded-xl flex items-center justify-center shadow-md">
                  <Layers className="w-5 h-5 text-white" />
                </div>
                <div>
                  <h2 className="text-lg font-black text-gray-900">模板管理</h2>
                  <p className="text-xs text-gray-400">管理数据采集的表单模板，定义需要录入的字段结构</p>
                </div>
              </div>
              <div className="flex items-center gap-3">
                <button
                  onClick={() => setEditingTemplate('NEW')}
                  className="inline-flex items-center gap-2 px-5 py-2.5 bg-indigo-600 text-white text-sm font-bold rounded-xl hover:bg-indigo-700 shadow-lg shadow-indigo-200 transition"
                >
                  <Plus className="w-4 h-4" /> 新增模板
                </button>
                <button onClick={onClose} className="p-2.5 hover:bg-gray-100 rounded-xl text-gray-400 hover:text-gray-600 transition">
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {/* 模板卡片列表 */}
            <div className="flex-1 overflow-y-auto px-8 py-6">
              {templates.length === 0 ? (
                <div className="flex flex-col items-center justify-center h-full text-center">
                  <div className="w-20 h-20 bg-gray-100 rounded-2xl flex items-center justify-center mb-4">
                    <Layers className="w-10 h-10 text-gray-300" />
                  </div>
                  <h3 className="text-base font-bold text-gray-500 mb-1">暂无模板</h3>
                  <p className="text-sm text-gray-400 mb-6">当前部门还没有创建数据采集模板</p>
                  <button
                    onClick={() => setEditingTemplate('NEW')}
                    className="inline-flex items-center gap-2 px-6 py-3 bg-indigo-600 text-white text-sm font-bold rounded-xl hover:bg-indigo-700 shadow-lg shadow-indigo-200 transition"
                  >
                    <Plus className="w-4 h-4" /> 创建第一个模板
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                  {templates.map(t => (
                    <div
                      key={t.id}
                      className="group bg-white border border-gray-200 rounded-2xl p-5 hover:border-indigo-200 hover:shadow-lg hover:shadow-indigo-100/50 transition-all cursor-pointer"
                      onClick={() => setEditingTemplate(t)}
                    >
                      <div className="flex items-start justify-between mb-3">
                        <div className="w-10 h-10 bg-gradient-to-br from-indigo-100 to-violet-100 rounded-xl flex items-center justify-center flex-shrink-0">
                          <FileText className="w-5 h-5 text-indigo-600" />
                        </div>
                        <div className="flex gap-1 opacity-0 group-hover:opacity-100 transition" onClick={e => e.stopPropagation()}>
                          <button onClick={() => handleDuplicate(t)} className="p-1.5 hover:bg-indigo-50 rounded-lg text-gray-400 hover:text-indigo-600 transition" title="复制">
                            <Copy className="w-3.5 h-3.5" />
                          </button>
                          <button onClick={() => handleDelete(t.id)} className="p-1.5 hover:bg-red-50 rounded-lg text-gray-400 hover:text-red-500 transition" title="删除">
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                      <h4 className="font-bold text-gray-900 text-sm mb-1 group-hover:text-indigo-700 transition">{t.name}</h4>
                      {t.description && <p className="text-xs text-gray-400 mb-3 line-clamp-2">{t.description}</p>}
                      <div className="flex items-center gap-2 flex-wrap mt-auto">
                        <span className="text-xs font-bold text-indigo-600 bg-indigo-50 px-2 py-0.5 rounded-full">{t.fields.length} 个字段</span>
                        {t.fields.slice(0, 3).map(f => (
                          <span key={f.id} className={`text-[10px] font-medium px-1.5 py-0.5 rounded ${FIELD_TYPE_COLORS[f.type]}`}>
                            {f.name || f.key}
                          </span>
                        ))}
                        {t.fields.length > 3 && <span className="text-[10px] text-gray-400">+{t.fields.length - 3}</span>}
                      </div>
                      <div className="mt-3 pt-3 border-t border-gray-100 text-[10px] text-gray-400">
                        更新于 {new Date(t.updatedAt).toLocaleDateString('zh-CN')}
                      </div>
                    </div>
                  ))}

                  {/* 新增卡片 */}
                  <button
                    onClick={() => setEditingTemplate('NEW')}
                    className="border-2 border-dashed border-gray-200 rounded-2xl p-5 flex flex-col items-center justify-center gap-2 text-gray-400 hover:border-indigo-300 hover:text-indigo-500 hover:bg-indigo-50/30 transition-all min-h-[180px]"
                  >
                    <Plus className="w-8 h-8" />
                    <span className="text-sm font-bold">新增模板</span>
                  </button>
                </div>
              )}
            </div>
          </>
        )}
      </div>

      <style>{`
        .animate-fade-in { animation: fadeIn 0.2s ease-out; }
        @keyframes fadeIn { from { opacity: 0; transform: scale(0.97); } to { opacity: 1; transform: scale(1); } }
        .line-clamp-2 { display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
      `}</style>
    </div>
  );
};
