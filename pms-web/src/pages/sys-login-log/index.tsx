import React, { useState, useEffect, useRef } from 'react';
import { Form, Input, Select, Button, Space, Table, message, DatePicker, Popconfirm } from 'antd';
import { Search, RotateCcw, Trash2 } from 'lucide-react';
import type { TableColumnsType } from 'antd';
import { sysLoginLogApi } from '@/api/sysLoginLogApi';
import type { SysLoginLog, SysLoginLogQuery } from '@/types/sysLoginLog';
import { LOGIN_STATUS_OPTIONS } from '@/types/sysLoginLog';

const { RangePicker } = DatePicker;

const SysLoginLogManagement: React.FC = () => {
  const [queryForm] = Form.useForm();

  const [loading, setLoading] = useState(false);
  const [data, setData] = useState<SysLoginLog[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  const [selectedRowKeys, setSelectedRowKeys] = useState<number[]>([]);

  const clickRef = useRef(0);

  const loadData = async () => {
    setLoading(true);
    try {
      const values = queryForm.getFieldsValue();
      const params: SysLoginLogQuery = { page, pageSize, ...values };
      if (values.loginTimeRange) {
        params.loginTimeBegin = values.loginTimeRange[0]?.format('YYYY-MM-DD');
        params.loginTimeEnd = values.loginTimeRange[1]?.format('YYYY-MM-DD');
        delete (params as any).loginTimeRange;
      }
      const res = await sysLoginLogApi.list(params);
      setData(res.data.data?.items || []);
      setTotal(res.data.data?.total || 0);
    } catch {
      message.error('加载登录日志失败');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { loadData(); }, [page, pageSize]);

  const handleQuery = () => { setPage(1); loadData(); };
  const handleReset = () => { queryForm.resetFields(); setPage(1); loadData(); };

  const handleDelete = async (id: number) => {
    const now = Date.now();
    if (now - clickRef.current < 1000) return;
    clickRef.current = now;
    try {
      await sysLoginLogApi.delete(id);
      message.success('删除成功');
      loadData();
    } catch {
      message.error('删除失败');
    }
  };

  const handleBatchDelete = async () => {
    const now = Date.now();
    if (now - clickRef.current < 1000) return;
    clickRef.current = now;
    if (selectedRowKeys.length === 0) { message.warning('请选择要删除的日志'); return; }
    try {
      for (const id of selectedRowKeys) {
        await sysLoginLogApi.delete(id);
      }
      message.success('删除成功');
      setSelectedRowKeys([]);
      loadData();
    } catch {
      message.error('删除失败');
    }
  };

  const handleClear = async () => {
    const now = Date.now();
    if (now - clickRef.current < 1000) return;
    clickRef.current = now;
    try {
      await sysLoginLogApi.clear();
      message.success('清空成功');
      loadData();
    } catch {
      message.error('清空失败');
    }
  };

  // 获取状态显示
  const getStatusLabel = (status: string) => {
    const opt = LOGIN_STATUS_OPTIONS.find(o => o.value === status);
    return opt?.label || status;
  };

  const columns: TableColumnsType<SysLoginLog> = [
    { title: '访问ID', dataIndex: 'id', width: 80 },
    { title: '用户名称', dataIndex: 'username', width: 120 },
    { title: '登录IP', dataIndex: 'ipaddr', width: 140 },
    { title: '登录地点', dataIndex: 'loginLocation', width: 150 },
    { title: '浏览器', dataIndex: 'browser', width: 150 },
    { title: '操作系统', dataIndex: 'os', width: 150 },
    { title: '登录状态', dataIndex: 'status', width: 100, render: (v: string) => {
      const colorMap: Record<string, string> = { '1': 'text-green-600', '2': 'text-blue-600', '3': 'text-red-600' };
      return <span className={colorMap[v] || 'text-gray-600'}>{getStatusLabel(v)}</span>;
    }},
    { title: '提示消息', dataIndex: 'msg', width: 120 },
    { title: '登录时间', dataIndex: 'loginTime', width: 180, render: (v: string) => v?.replace('T', ' ').slice(0, 19) },
    { title: '操作', key: 'action', width: 100, fixed: 'right', render: (_, record) => (
      <Popconfirm title="确定要删除该日志吗？" onConfirm={() => handleDelete(record.id)} okText="确定" cancelText="取消">
        <Button type="link" size="small" danger icon={<Trash2 className="w-4 h-4" />}>删除</Button>
      </Popconfirm>
    )},
  ];

  return (
    <div className="p-4 bg-white rounded-lg">
      <Form form={queryForm} layout="inline" className="mb-4">
        <Form.Item label="用户名称" name="username">
          <Input placeholder="请输入用户名称" onPressEnter={handleQuery} className="w-[180px]" />
        </Form.Item>
        <Form.Item label="登录IP" name="ipaddr">
          <Input placeholder="请输入登录IP" onPressEnter={handleQuery} className="w-[180px]" />
        </Form.Item>
        <Form.Item label="登录状态" name="status">
          <Select placeholder="请选择状态" allowClear className="w-[120px]">
            {LOGIN_STATUS_OPTIONS.map(opt => (
              <Select.Option key={opt.value} value={opt.value}>{opt.label}</Select.Option>
            ))}
          </Select>
        </Form.Item>
        <Form.Item label="登录时间" name="loginTimeRange">
          <RangePicker className="w-[240px]" />
        </Form.Item>
        <Form.Item>
          <Space>
            <Button type="primary" icon={<Search className="w-4 h-4" />} onClick={handleQuery}>搜索</Button>
            <Button icon={<RotateCcw className="w-4 h-4" />} onClick={handleReset}>重置</Button>
          </Space>
        </Form.Item>
      </Form>

      <Space className="mb-4">
        <Popconfirm title="确定要删除选中的日志吗？" onConfirm={handleBatchDelete} okText="确定" cancelText="取消">
          <Button danger icon={<Trash2 className="w-4 h-4" />} disabled={selectedRowKeys.length === 0}>删除</Button>
        </Popconfirm>
        <Popconfirm title="确定要清空所有登录日志吗？" onConfirm={handleClear} okText="确定" cancelText="取消">
          <Button danger>清空</Button>
        </Popconfirm>
      </Space>

      <Table
        columns={columns}
        dataSource={data}
        rowKey="id"
        loading={loading}
        scroll={{ x: 'max-content' }}
        rowSelection={{ selectedRowKeys, onChange: (keys) => setSelectedRowKeys(keys as number[]) }}
        pagination={{
          current: page, pageSize, total,
          onChange: (p, ps) => { setPage(p); setPageSize(ps); },
          showSizeChanger: true, showQuickJumper: true, showTotal: (t) => `共 ${t} 条`,
        }}
      />
    </div>
  );
};

export default SysLoginLogManagement;