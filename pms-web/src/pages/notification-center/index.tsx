import React, { useEffect, useMemo, useState } from 'react';
import { Button, Card, Checkbox, Form, Input, Modal, Popconfirm, Select, Space, Table, Tabs, Tag, message } from 'antd';
import type { TableColumnsType } from 'antd';
import { BellRing, Edit2, ExternalLink, Plus, Send, Trash2, Users } from 'lucide-react';
import { getMetrics } from '@/api/metricApi';
import { getScoreBases } from '@/api/scoreBaseApi';
import { getTargets } from '@/api/targetApi';
import { getDepartments, getStaff, type BackendStaff } from '@/api/staffApi';
import {
  notificationApi,
  type NotificationConfig,
  type NotificationConfigPayload,
  type NotificationProjectConfig,
  type WecomMessage,
} from '@/api/notificationApi';
import { MonthDimensionPicker } from '@/components/month-dimension/MonthDimensionPicker';
import { currentMonthInShanghai, normalizeMonthValue } from '@/services/periodDimension';

type ProjectOption = {
  label: string;
  value: string;
  type: NotificationProjectConfig['projectType'];
  department?: string;
};

const sceneOptions = [
  { label: '目标填写', value: 'TARGET_FILL' },
  { label: '评分填写', value: 'SCORE_FILL' },
  { label: '结果确认', value: 'RESULT_CONFIRM' },
  { label: '流程审批', value: 'PROCESS_APPROVAL' },
];

const projectTypeOptions = [
  { label: '指标项目', value: 'METRIC' },
  { label: '目标项目', value: 'TARGET' },
  { label: '评分项目', value: 'SCORE' },
  { label: '结果确认', value: 'RESULT' },
];

const defaultProject = (): NotificationProjectConfig => ({
  id: `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
  projectType: 'TARGET',
  projectId: '',
  projectName: '',
  scenes: ['TARGET_FILL'],
  recipientIds: [],
  staffScope: 'DEPARTMENT',
});

const defaultConfig: NotificationConfigPayload = {
  name: '',
  department: '',
  effectiveStartMonth: currentMonthInShanghai(),
  effectiveEndMonth: currentMonthInShanghai(),
  pushAt: '',
  scheduleCycle: '',
  scheduleTime: '',
  scene: 'TARGET_FILL',
  scenes: ['TARGET_FILL'],
  title: '',
  content: '',
  channels: ['TODO', 'WECOM'],
  recipientIds: [],
  projects: [defaultProject()],
  enabled: true,
};

const sceneLabel = (scene: string) => sceneOptions.find(item => item.value === scene)?.label || scene;
const projectTypeLabel = (type?: string) => projectTypeOptions.find(item => item.value === type)?.label || type || '-';

const buildActionUrl = (project: NotificationProjectConfig, scene?: string, department?: string, month?: string) => {
  const params = new URLSearchParams();
  if (project.projectId) params.set('projectId', String(project.projectId));
  if (project.projectName) params.set('projectName', project.projectName);
  if (department) params.set('department', department);
  if (month) params.set('period', month);
  if (scene) params.set('scene', scene);

  if (project.projectType === 'TARGET') {
    params.set('tab', scene === 'TARGET_FILL' ? 'entry' : 'config');
    return `#layer2_config_target?${params.toString()}`;
  }
  if (project.projectType === 'SCORE') {
    params.set('tab', 'score');
    return `#layer2_config_score?${params.toString()}`;
  }
  if (project.projectType === 'METRIC') return `#layer3_indicator?${params.toString()}`;
  return `#layer5_result?${params.toString()}`;
};

const openActionUrl = (url?: string) => {
  if (!url) return;
  window.location.hash = url.replace(/^#/, '');
};

const NotificationCenterPage: React.FC = () => {
  const [form] = Form.useForm<NotificationConfigPayload>();
  const [configs, setConfigs] = useState<NotificationConfig[]>([]);
  const [messages, setMessages] = useState<WecomMessage[]>([]);
  const [staff, setStaff] = useState<BackendStaff[]>([]);
  const [departments, setDepartments] = useState<string[]>([]);
  const [projectOptions, setProjectOptions] = useState<ProjectOption[]>([]);
  const [loading, setLoading] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<NotificationConfig | null>(null);

  const selectedDepartment = Form.useWatch('department', form);
  const effectiveStartMonth = Form.useWatch('effectiveStartMonth', form);
  const watchedProjects = Form.useWatch('projects', form) || [];

  const departmentOptions = useMemo(() => departments.map(item => ({ label: item, value: item })), [departments]);

  const loadData = async () => {
    setLoading(true);
    try {
      const [configRes, messageRes, staffRes, deptRes, metricRes, targetRes, scoreRes] = await Promise.all([
        notificationApi.listConfigs(),
        notificationApi.listWecomMessages(),
        getStaff(),
        getDepartments(),
        getMetrics({ page: 1, page_size: 500 }),
        getTargets({ page: 1, page_size: 500 }),
        getScoreBases({ page: 1, page_size: 500 }),
      ]);

      setConfigs(configRes.data.data || []);
      setMessages(messageRes.data.data || []);
      setStaff(staffRes.data.data || []);
      setDepartments(deptRes.data.data || []);

      const metrics = (metricRes.data.data?.items || []).map(item => ({
        label: item.name,
        value: String(item.id),
        type: 'METRIC' as const,
        department: item.department,
      }));
      const targets = (targetRes.data.data?.items || []).map(item => ({
        label: item.name,
        value: String(item.id),
        type: 'TARGET' as const,
        department: item.department,
      }));
      const scores = (scoreRes.data.data?.items || []).map(item => ({
        label: item.name,
        value: String(item.id),
        type: 'SCORE' as const,
        department: item.department,
      }));
      const resultByDept = (deptRes.data.data || []).map(dept => ({
        label: `${dept}绩效结果确认`,
        value: `RESULT_${dept}`,
        type: 'RESULT' as const,
        department: dept,
      }));
      setProjectOptions([...metrics, ...targets, ...scores, ...resultByDept]);
    } catch {
      message.error('加载通知数据失败');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadData();
  }, []);

  const openCreate = () => {
    setEditing(null);
    form.setFieldsValue({ ...defaultConfig, projects: [defaultProject()] });
    setModalOpen(true);
  };

  const openEdit = (record: NotificationConfig) => {
    setEditing(record);
    form.setFieldsValue({
      ...record,
      effectiveStartMonth: record.effectiveStartMonth || currentMonthInShanghai(),
      effectiveEndMonth: record.effectiveEndMonth || record.effectiveStartMonth || currentMonthInShanghai(),
      projects: record.projects?.length
        ? record.projects
        : [{ ...defaultProject(), scenes: record.scenes?.length ? record.scenes : [record.scene], recipientIds: record.recipientIds || [] }],
    });
    setModalOpen(true);
  };

  const staffOptionsForProject = (index: number) => {
    const scope = watchedProjects?.[index]?.staffScope || 'DEPARTMENT';
    const source =
      scope === 'DEPARTMENT' && selectedDepartment ? staff.filter(item => item.department === selectedDepartment) : staff;
    return source.map(item => ({ label: `${item.name} (${item.department || '-'})`, value: item.id }));
  };

  const selectDepartmentStaff = (index: number) => {
    const ids = selectedDepartment
      ? staff.filter(item => item.department === selectedDepartment).map(item => item.id)
      : staff.map(item => item.id);
    form.setFieldValue(['projects', index, 'recipientIds'], ids);
  };

  const handleProjectChange = (index: number, value: string) => {
    const type = form.getFieldValue(['projects', index, 'projectType']);
    const option = projectOptions.find(item => item.type === type && item.value === value);
    form.setFieldValue(['projects', index, 'projectName'], option?.label || '');
  };

  const enrichProjects = (values: NotificationConfigPayload) => {
    const month = normalizeMonthValue(values.effectiveStartMonth || '') || values.effectiveStartMonth;
    return (values.projects || []).map(project => ({
      ...project,
      actionUrl: buildActionUrl(project, project.scenes?.[0], values.department, month),
    }));
  };

  const saveConfig = async () => {
    try {
      const values = await form.validateFields();
      const projects = enrichProjects(values);
      const allRecipientIds = Array.from(new Set(projects.flatMap(item => item.recipientIds || [])));
      const allScenes = Array.from(new Set(projects.flatMap(item => item.scenes || [])));
      const payload = {
        ...values,
        effectiveStartMonth: normalizeMonthValue(values.effectiveStartMonth || '') || values.effectiveStartMonth,
        effectiveEndMonth: normalizeMonthValue(values.effectiveEndMonth || '') || values.effectiveEndMonth,
        scheduleCycle: `${values.effectiveStartMonth || ''}~${values.effectiveEndMonth || ''}`,
        scheduleTime: '',
        pushAt: '',
        projects,
        recipientIds: allRecipientIds,
        scenes: allScenes,
        scene: allScenes[0] || 'TARGET_FILL',
      };
      if (editing) {
        await notificationApi.updateConfig(editing.id, payload);
        message.success('通知配置已更新');
      } else {
        await notificationApi.createConfig(payload);
        message.success('通知配置已新增');
      }
      setModalOpen(false);
      await loadData();
    } catch (error) {
      if (error && typeof error === 'object' && 'errorFields' in error) return;
      message.error('保存通知配置失败');
    }
  };

  const deleteConfig = async (id: number) => {
    try {
      await notificationApi.deleteConfig(id);
      message.success('通知配置已删除');
      await loadData();
    } catch {
      message.error('删除通知配置失败');
    }
  };

  const pushByConfig = async (record: NotificationConfig) => {
    const month = normalizeMonthValue(record.effectiveStartMonth || '') || record.effectiveStartMonth;
    const projects = (record.projects || []).map(project => ({
      ...project,
      actionUrl: project.actionUrl || buildActionUrl(project, project.scenes?.[0], record.department, month),
    }));
    if (!record.enabled) return message.warning('该通知配置已停用');
    if (!projects.length) return message.warning('请先配置推送项目');
    try {
      const allRecipientIds = Array.from(new Set(projects.flatMap(item => item.recipientIds || [])));
      const allScenes = Array.from(new Set(projects.flatMap(item => item.scenes || [])));
      const res = await notificationApi.push({
        configId: record.id,
        title: record.title,
        content: record.content,
        scene: allScenes[0] || record.scene,
        scenes: allScenes,
        projects,
        channels: record.channels,
        recipientIds: allRecipientIds,
      });
      message.success(`已生成 ${res.data.data.todoCount} 条待办，发送 ${res.data.data.wecomCount} 条企微通知`);
      await loadData();
    } catch {
      message.error('推送失败');
    }
  };

  const configColumns: TableColumnsType<NotificationConfig> = [
    { title: '配置名称', dataIndex: 'name', width: 200, render: value => <span className="font-semibold text-gray-900">{value}</span> },
    { title: '部门', dataIndex: 'department', width: 130, render: value => (value ? <Tag color="blue">{value}</Tag> : '-') },
    { title: '项目数', dataIndex: 'projects', width: 90, render: value => `${value?.length || 0} 个` },
    { title: '生效周期', width: 190, render: (_, record) => `${record.effectiveStartMonth || '-'} 至 ${record.effectiveEndMonth || '-'}` },
    { title: '渠道', dataIndex: 'channels', width: 150, render: channels => <Space>{(channels || []).map((item: string) => <Tag key={item} color={item === 'TODO' ? 'blue' : 'green'}>{item === 'TODO' ? '待办' : '企微'}</Tag>)}</Space> },
    { title: '人数', dataIndex: 'recipientIds', width: 90, render: value => `${value?.length || 0} 人` },
    { title: '状态', dataIndex: 'enabled', width: 90, render: value => <Tag color={value ? 'success' : 'default'}>{value ? '启用' : '停用'}</Tag> },
    {
      title: '操作',
      width: 260,
      fixed: 'right',
      render: (_, record) => (
        <Space>
          <Button size="small" type="primary" icon={<Send className="h-3.5 w-3.5" />} onClick={() => pushByConfig(record)}>推送</Button>
          <Button size="small" icon={<Edit2 className="h-3.5 w-3.5" />} onClick={() => openEdit(record)}>编辑</Button>
          <Popconfirm title="确认删除该通知配置？" onConfirm={() => deleteConfig(record.id)}>
            <Button size="small" danger icon={<Trash2 className="h-3.5 w-3.5" />}>删除</Button>
          </Popconfirm>
        </Space>
      ),
    },
  ];

  const messageColumns: TableColumnsType<WecomMessage> = [
    { title: '消息标题', dataIndex: 'title', width: 240 },
    { title: '接收人', dataIndex: 'recipientName', width: 120 },
    { title: '场景', dataIndex: 'scene', width: 120, render: value => sceneLabel(value) },
    { title: '内容', dataIndex: 'content', ellipsis: true },
    { title: '状态', dataIndex: 'status', width: 100, render: value => <Tag color={value === 'SENT' ? 'success' : 'error'}>{value === 'SENT' ? '已发送' : '失败'}</Tag> },
    { title: '发送时间', dataIndex: 'createdAt', width: 170, render: value => String(value || '').slice(0, 19).replace('T', ' ') },
    { title: '链接', width: 100, render: (_, record) => (record.actionUrl ? <Button size="small" icon={<ExternalLink className="h-3.5 w-3.5" />} onClick={() => openActionUrl(record.actionUrl)}>打开</Button> : '-') },
  ];

  return (
    <div className="h-full overflow-auto bg-gray-50 p-6">
      <div className="mx-auto max-w-[1500px] space-y-5">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-gray-900">企微通知</h1>
            <p className="mt-1 text-sm text-gray-500">
              维护通知模板、渠道、接收范围和跳转入口。发送时间与提前提醒统一由流程设计控制，这里不再单独配置提醒时点。
            </p>
          </div>
          <Button type="primary" icon={<Plus className="h-4 w-4" />} onClick={openCreate}>新增通知配置</Button>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          <Card><div className="text-sm text-gray-500">通知配置</div><div className="mt-2 text-3xl font-bold text-gray-900">{configs.length}</div></Card>
          <Card><div className="text-sm text-gray-500">生效项目</div><div className="mt-2 text-3xl font-bold text-indigo-600">{configs.reduce((sum, item) => sum + (item.projects?.length || 0), 0)}</div></Card>
          <Card><div className="text-sm text-gray-500">企微发送记录</div><div className="mt-2 text-3xl font-bold text-green-600">{messages.length}</div></Card>
        </div>

        <Card bodyStyle={{ paddingTop: 12 }}>
          <Tabs
            items={[
              { key: 'configs', label: '通知配置', children: <Table rowKey="id" loading={loading} columns={configColumns} dataSource={configs} pagination={false} scroll={{ x: 1200 }} /> },
              { key: 'wecom', label: '企微通知记录', children: <Table rowKey="id" loading={loading} columns={messageColumns} dataSource={messages} pagination={{ pageSize: 8 }} scroll={{ x: 1100 }} /> },
            ]}
          />
        </Card>
      </div>

      <Modal
        title={editing ? '编辑通知配置' : '新增通知配置'}
        open={modalOpen}
        onCancel={() => setModalOpen(false)}
        onOk={saveConfig}
        okText="保存"
        destroyOnHidden
        width={1040}
      >
        <Form form={form} layout="vertical" initialValues={defaultConfig}>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <Form.Item name="name" label="配置名称" rules={[{ required: true, message: '请输入配置名称' }]}>
              <Input placeholder="例如：销售一部绩效消息模板" prefix={<BellRing className="h-4 w-4 text-gray-400" />} />
            </Form.Item>
            <Form.Item name="department" label="所属部门" rules={[{ required: true, message: '请选择所属部门' }]}>
              <Select allowClear showSearch options={departmentOptions} placeholder="选择部门后，项目和人员默认按该部门展示" />
            </Form.Item>
          </div>

          <div className="rounded-xl border border-indigo-100 bg-indigo-50/40 p-4">
            <div className="mb-3 text-sm font-semibold text-gray-900">生效范围</div>
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <Form.Item name="effectiveStartMonth" label="开始月份" rules={[{ required: true, message: '请选择开始月份' }]}>
                <MonthDimensionPicker
                  value={effectiveStartMonth}
                  onChange={value => form.setFieldValue('effectiveStartMonth', normalizeMonthValue(value) || value)}
                  className="w-full max-w-none"
                />
              </Form.Item>
              <Form.Item name="effectiveEndMonth" label="结束月份" rules={[{ required: true, message: '请选择结束月份' }]}>
                <MonthDimensionPicker
                  value={form.getFieldValue('effectiveEndMonth')}
                  onChange={value => form.setFieldValue('effectiveEndMonth', normalizeMonthValue(value) || value)}
                  className="w-full max-w-none"
                />
              </Form.Item>
            </div>
            <div className="rounded-xl border border-amber-100 bg-amber-50 px-4 py-3 text-sm text-amber-700">
              提醒时间、提前几小时通知、截止前催办统一由流程设计控制。通知中心只维护模板和接收范围。
            </div>
          </div>

          <Form.Item name="title" label="通知标题" rules={[{ required: true, message: '请输入通知标题' }]} className="mt-4">
            <Input placeholder="例如：本月绩效任务待处理" />
          </Form.Item>
          <Form.Item name="content" label="通知内容" rules={[{ required: true, message: '请输入通知内容' }]}>
            <Input.TextArea rows={3} placeholder="例如：你有本月绩效任务需要处理，请点击链接进入系统填写。" />
          </Form.Item>
          <Form.Item name="channels" label="通知渠道" rules={[{ required: true, message: '请选择通知渠道' }]}>
            <Checkbox.Group options={[{ label: '平台待办', value: 'TODO' }, { label: '企业微信', value: 'WECOM' }]} />
          </Form.Item>

          <Form.List name="projects">
            {(fields, { add, remove }) => (
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <div className="text-sm font-semibold text-gray-800">项目推送配置</div>
                  <Button icon={<Plus className="h-4 w-4" />} onClick={() => add(defaultProject())}>新增项目</Button>
                </div>
                {fields.map(field => {
                  const index = field.name;
                  const currentType = watchedProjects?.[index]?.projectType || 'TARGET';
                  const scopedProjects = projectOptions
                    .filter(item => item.type === currentType)
                    .filter(item => !selectedDepartment || item.department === selectedDepartment || item.type === 'RESULT')
                    .map(item => ({ label: item.label, value: item.value }));
                  const availableStaffCount = staffOptionsForProject(index).length;
                  const previewProject = watchedProjects?.[index] || defaultProject();
                  const previewUrl = previewProject.projectId
                    ? buildActionUrl(previewProject, previewProject.scenes?.[0], selectedDepartment, effectiveStartMonth)
                    : '';

                  return (
                    <Card key={field.key} size="small" className="border border-gray-200">
                      <div className="mb-3 flex items-center justify-between">
                        <div className="font-semibold text-gray-900">项目 {index + 1}</div>
                        {fields.length > 1 && (
                          <Button size="small" danger icon={<Trash2 className="h-3.5 w-3.5" />} onClick={() => remove(index)}>
                            删除项目
                          </Button>
                        )}
                      </div>

                      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                        <Form.Item name={[index, 'projectType']} label="项目类型" rules={[{ required: true, message: '请选择项目类型' }]}>
                          <Select
                            options={projectTypeOptions}
                            onChange={() => {
                              form.setFieldValue(['projects', index, 'projectId'], '');
                              form.setFieldValue(['projects', index, 'projectName'], '');
                            }}
                          />
                        </Form.Item>
                        <Form.Item name={[index, 'projectId']} label="业务项目" rules={[{ required: true, message: '请选择业务项目' }]}>
                          <Select
                            showSearch
                            optionFilterProp="label"
                            options={scopedProjects}
                            placeholder="选择该部门下的指标、目标、评分或结果项目"
                            onChange={value => handleProjectChange(index, value)}
                          />
                        </Form.Item>
                      </div>

                      <Form.Item name={[index, 'projectName']} hidden><Input /></Form.Item>
                      <Form.Item name={[index, 'scenes']} label="该项目推送场景" rules={[{ required: true, message: '请选择推送场景' }]}>
                        <Checkbox.Group options={sceneOptions} />
                      </Form.Item>

                      <div className="mb-3 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-gray-200 bg-gray-50 px-4 py-3">
                        <div className="flex items-center gap-2 text-sm text-gray-600">
                          <Users className="h-4 w-4 text-indigo-500" />
                          当前可选人员：{availableStaffCount} 人
                        </div>
                        <Space>
                          <Form.Item name={[index, 'staffScope']} className="mb-0">
                            <Select
                              className="w-36"
                              options={[
                                { label: '当前部门人员', value: 'DEPARTMENT' },
                                { label: '全部人员', value: 'ALL' },
                              ]}
                            />
                          </Form.Item>
                          <Button size="small" onClick={() => selectDepartmentStaff(index)} disabled={!selectedDepartment}>选择部门全部人员</Button>
                          <Button size="small" onClick={() => form.setFieldValue(['projects', index, 'recipientIds'], [])}>取消全部选择</Button>
                        </Space>
                      </div>

                      <Form.Item name={[index, 'recipientIds']} label="该项目推送人员" rules={[{ required: true, message: '请选择推送人员' }]}>
                        <Select
                          mode="multiple"
                          showSearch
                          optionFilterProp="label"
                          options={staffOptionsForProject(index)}
                          placeholder="默认展示当前部门人员，也可切换为全部人员进行跨部门选择"
                        />
                      </Form.Item>

                      <div className="rounded-lg bg-gray-50 px-3 py-2 text-xs text-gray-500">
                        处理链接：{previewUrl || '选择项目后自动生成'}
                      </div>
                    </Card>
                  );
                })}
              </div>
            )}
          </Form.List>

          <Form.Item name="enabled" label="状态" className="mt-4">
            <Select options={[{ label: '启用', value: true }, { label: '停用', value: false }]} />
          </Form.Item>
        </Form>
      </Modal>
    </div>
  );
};

export default NotificationCenterPage;
