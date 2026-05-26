import React, { useState, useEffect, useRef } from 'react';
import { Form, Input, Select, Button, Space, Table, Modal, message, DatePicker, Popconfirm } from 'antd';
import { Search, RotateCcw, Trash2 } from 'lucide-react';
import type { TableColumnsType } from 'antd';
import { sysOperLogApi } from '@/api/sysOperLogApi';
import type { SysOperLog, SysOperLogQuery } from '@/types/sysOperLog';
import { BUSINESS_TYPE_OPTIONS } from '@/types/sysOperLog';

// 解析latencyTime字符串，提取毫秒数
const parseLatencyTime = (latencyTime: string): string => {
  if (!latencyTime) return '-';
  // 格式如 "44.368709ms"，提取数字部分
  const match = latencyTime.match(/^([\d.]+)ms$/);
  if (match) {
    return `${parseFloat(match[1]).toFixed(2)}ms`;
  }
  return latencyTime;
};

const { RangePicker } = DatePicker;

const SysOperLogManagement: React.FC = () => {
  const [queryForm] = Form.useForm();

  const [loading, setLoading] = useState(false);
  const [data, setData] = useState<SysOperLog[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  const [selectedRowKeys, setSelectedRowKeys] = useState<number[]>([]);
  const [detailVisible, setDetailVisible] = useState(false);
  const [currentLog, setCurrentLog] = useState<SysOperLog | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);

  const clickRef = useRef(0);

  const loadData = async () => {
    setLoading(true);
    try {
      const values = queryForm.getFieldsValue();
      const params: SysOperLogQuery = { page, page_size: pageSize, ...values };
      if (values.operTimeRange) {
        params.operTimeBegin = values.operTimeRange[0]?.format('YYYY-MM-DD');
        params.operTimeEnd = values.operTimeRange[1]?.format('YYYY-MM-DD');
        delete (params as any).operTimeRange;
      }
      const res = await sysOperLogApi.list(params);
      setData(res.data.data?.items || []);
      setTotal(res.data.data?.total || 0);
    } catch {
      message.error('加载操作日志失败');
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
      await sysOperLogApi.delete(id);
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
        await sysOperLogApi.delete(id);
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
      await sysOperLogApi.clear();
      message.success('清空成功');
      loadData();
    } catch {
      message.error('清空失败');
    }
  };

  const handleViewDetail = async (id: number) => {
    setDetailLoading(true);
    setDetailVisible(true);
    try {
      const res = await sysOperLogApi.get(id);
      setCurrentLog(res.data.data);
    } catch {
      message.error('获取详情失败');
      setDetailVisible(false);
    } finally {
      setDetailLoading(false);
    }
  };

  const columns: TableColumnsType<SysOperLog> = [
    { title: '日志ID', dataIndex: 'id', width: 80 },
    { title: '系统模块', dataIndex: 'title', width: 120, render: (v: string) => v || '-' },
    { title: '操作类型', dataIndex: 'businessType', width: 100, render: (v: string) => {
      if (!v) return '-';
      // 如果已经是中文文本，直接显示
      if (['其他', '新增', '修改', '删除'].includes(v)) return v;
      // 否则尝试映射
      const num = parseInt(v, 10);
      const opt = BUSINESS_TYPE_OPTIONS.find(o => o.value === num);
      return opt?.label || v;
    }},
    { title: '请求方式', dataIndex: 'requestMethod', width: 80, render: (v: string) => v || '-' },
    { title: '操作人员', dataIndex: 'operName', width: 100, render: (v: string) => v || '-' },
    { title: '部门名称', dataIndex: 'deptName', width: 120, render: (v: string) => v || '-' },
    { title: '操作IP', dataIndex: 'operIp', width: 120, render: (v: string) => v || '-' },
    { title: '操作地点', dataIndex: 'operLocation', width: 120, render: (v: string) => v || '-' },
    { title: '操作状态', dataIndex: 'status', width: 80, render: (v: string | number) => {
      const isSuccess = String(v) === '2';
      return <span className={isSuccess ? 'text-green-600' : 'text-red-600'}>{isSuccess ? '成功' : '失败'}</span>;
    }},
    { title: '消耗时间', dataIndex: 'latencyTime', width: 100, render: parseLatencyTime },
    { title: '操作时间', dataIndex: 'operTime', width: 180, render: (v: string) => v?.replace('T', ' ').slice(0, 19) || '-' },
    { title: '操作', key: 'action', width: 150, fixed: 'right', render: (_, record) => (
      <Space size="small">
        <Button type="link" size="small" onClick={() => handleViewDetail(record.id)}>详情</Button>
        <Popconfirm title="确定要删除该日志吗？" onConfirm={() => handleDelete(record.id)} okText="确定" cancelText="取消">
          <Button type="link" size="small" danger icon={<Trash2 className="w-4 h-4" />}>删除</Button>
        </Popconfirm>
      </Space>
    )},
  ];

  return (
    <div className="p-4 bg-white rounded-lg">
      <Form form={queryForm} layout="inline" className="mb-4">
        <Form.Item label="系统模块" name="title">
          <Input placeholder="请输入系统模块" onPressEnter={handleQuery} className="w-[180px]" />
        </Form.Item>
        <Form.Item label="操作人员" name="operName">
          <Input placeholder="请输入操作人员" onPressEnter={handleQuery} className="w-[180px]" />
        </Form.Item>
        <Form.Item label="操作类型" name="businessType">
          <Select placeholder="请选择操作类型" allowClear className="w-[150px]">
            {BUSINESS_TYPE_OPTIONS.map(opt => (
              <Select.Option key={opt.value} value={opt.value}>{opt.label}</Select.Option>
            ))}
          </Select>
        </Form.Item>
        <Form.Item label="操作状态" name="status">
          <Select placeholder="请选择状态" allowClear className="w-[120px]">
            <Select.Option value="2">成功</Select.Option>
            <Select.Option value="1">失败</Select.Option>
          </Select>
        </Form.Item>
        <Form.Item label="操作时间" name="operTimeRange">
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
        <Popconfirm title="确定要清空所有操作日志吗？" onConfirm={handleClear} okText="确定" cancelText="取消">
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

      {/* 详情弹窗 */}
      <Modal
        title="操作日志详情"
        open={detailVisible}
        onCancel={() => setDetailVisible(false)}
        footer={null}
        width={700}
        loading={detailLoading}
      >
        {currentLog && (
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-4">
              <div><span className="text-gray-500">日志ID：</span>{currentLog.id}</div>
              <div><span className="text-gray-500">系统模块：</span>{currentLog.title || '-'}</div>
              <div><span className="text-gray-500">操作类型：</span>{
                currentLog.businessType
                  ? (['其他', '新增', '修改', '删除'].includes(currentLog.businessType)
                      ? currentLog.businessType
                      : BUSINESS_TYPE_OPTIONS.find(o => o.value === parseInt(currentLog.businessType, 10))?.label || currentLog.businessType)
                  : '-'
              }</div>
              <div><span className="text-gray-500">请求方式：</span>{currentLog.requestMethod || '-'}</div>
              <div><span className="text-gray-500">操作人员：</span>{currentLog.operName || '-'}</div>
              <div><span className="text-gray-500">部门名称：</span>{currentLog.deptName || '-'}</div>
              <div><span className="text-gray-500">操作IP：</span>{currentLog.operIp || '-'}</div>
              <div><span className="text-gray-500">操作地点：</span>{currentLog.operLocation || '-'}</div>
              <div><span className="text-gray-500">操作状态：</span>{String(currentLog.status) === '2' ? '成功' : '失败'}</div>
              <div><span className="text-gray-500">消耗时间：</span>{parseLatencyTime(currentLog.latencyTime)}</div>
              <div><span className="text-gray-500">操作时间：</span>{currentLog.operTime?.replace('T', ' ').slice(0, 19) || '-'}</div>
            </div>
            <div className="border-t pt-3">
              <div className="text-gray-500 mb-1">请求URL：</div>
              <div className="bg-gray-50 p-2 rounded text-sm break-all">{currentLog.operUrl || '-'}</div>
            </div>
            <div>
              <div className="text-gray-500 mb-1">请求参数：</div>
              <div className="bg-gray-50 p-2 rounded text-sm max-h-[200px] overflow-auto">{currentLog.operParam || '-'}</div>
            </div>
            <div>
              <div className="text-gray-500 mb-1">返回参数：</div>
              <div className="bg-gray-50 p-2 rounded text-sm max-h-[200px] overflow-auto">{currentLog.jsonResult || '-'}</div>
            </div>
            {currentLog.status === 1 && currentLog.errorMsg && (
              <div>
                <div className="text-gray-500 mb-1">错误消息：</div>
                <div className="bg-red-50 p-2 rounded text-sm text-red-600">{currentLog.errorMsg}</div>
              </div>
            )}
          </div>
        )}
      </Modal>
    </div>
  );
};

export default SysOperLogManagement;