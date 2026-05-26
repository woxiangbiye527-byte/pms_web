import React, { useState, useEffect, useRef } from 'react';
import { Form, Input, Select, Button, Space, Table, Modal, message, Popconfirm } from 'antd';
import { Search, RotateCcw, Plus, Edit2, Trash2 } from 'lucide-react';
import type { TableColumnsType } from 'antd';
import { sysConfigApi } from '@/api/sysConfigApi';
import type { SysConfig, SysConfigCreate, SysConfigUpdate } from '@/types/sysConfig';

const SysConfigManagement: React.FC = () => {
  const [queryForm] = Form.useForm();
  const [modalForm] = Form.useForm();

  const [loading, setLoading] = useState(false);
  const [data, setData] = useState<SysConfig[]>([]);
  const [filteredData, setFilteredData] = useState<SysConfig[]>([]);

  const [modalVisible, setModalVisible] = useState(false);
  const [modalLoading, setModalLoading] = useState(false);
  const [editingConfig, setEditingConfig] = useState<SysConfig | null>(null);
  const [selectedRowKeys, setSelectedRowKeys] = useState<number[]>([]);

  const clickRef = useRef(0);

  const loadData = async () => {
    setLoading(true);
    try {
      const res = await sysConfigApi.all();
      const list = res.data.data || [];
      setData(list);
      // 前端过滤
      const values = queryForm.getFieldsValue();
      let filtered = list;
      if (values.configName) {
        filtered = filtered.filter(item => item.configName?.includes(values.configName));
      }
      if (values.configKey) {
        filtered = filtered.filter(item => item.configKey?.includes(values.configKey));
      }
      if (values.configType) {
        filtered = filtered.filter(item => item.configType === values.configType);
      }
      setFilteredData(filtered);
    } catch {
      message.error('加载配置列表失败');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { loadData(); }, []);

  const handleQuery = () => {
    const values = queryForm.getFieldsValue();
    let filtered = data;
    if (values.configName) {
      filtered = filtered.filter(item => item.configName?.includes(values.configName));
    }
    if (values.configKey) {
      filtered = filtered.filter(item => item.configKey?.includes(values.configKey));
    }
    if (values.configType) {
      filtered = filtered.filter(item => item.configType === values.configType);
    }
    setFilteredData(filtered);
  };

  const handleReset = () => {
    queryForm.resetFields();
    setFilteredData(data);
  };

  const handleAdd = () => {
    setEditingConfig(null);
    modalForm.resetFields();
    modalForm.setFieldsValue({ configType: 'N' });
    setModalVisible(true);
  };

  const handleEdit = (record: SysConfig) => {
    setEditingConfig(record);
    modalForm.setFieldsValue(record);
    setModalVisible(true);
  };

  const handleDelete = async (id: number) => {
    const now = Date.now();
    if (now - clickRef.current < 1000) return;
    clickRef.current = now;
    try {
      await sysConfigApi.delete(id);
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
    if (selectedRowKeys.length === 0) { message.warning('请选择要删除的配置'); return; }
    try {
      for (const id of selectedRowKeys) {
        await sysConfigApi.delete(id);
      }
      message.success('删除成功');
      setSelectedRowKeys([]);
      loadData();
    } catch {
      message.error('删除失败');
    }
  };

  const handleSubmit = async () => {
    try {
      const values = await modalForm.validateFields();
      setModalLoading(true);
      if (editingConfig) {
        await sysConfigApi.update({ id: editingConfig.id, ...values } as SysConfigUpdate);
        message.success('修改成功');
      } else {
        await sysConfigApi.create(values as SysConfigCreate);
        message.success('新增成功');
      }
      setModalVisible(false);
      loadData();
    } catch {
      message.error('操作失败');
    } finally {
      setModalLoading(false);
    }
  };

  const columns: TableColumnsType<SysConfig> = [
    { title: '参数主键', dataIndex: 'id', width: 80 },
    { title: '参数名称', dataIndex: 'configName', width: 150 },
    { title: '参数键名', dataIndex: 'configKey', width: 150 },
    { title: '参数键值', dataIndex: 'configValue', width: 200 },
    { title: '系统内置', dataIndex: 'configType', width: 80, render: (v: string) => (
      <span className={v === 'Y' ? 'text-blue-600' : 'text-gray-600'}>{v === 'Y' ? '是' : '否'}</span>
    )},
    { title: '备注', dataIndex: 'remark', width: 150, ellipsis: true },
    { title: '创建时间', dataIndex: 'createdAt', width: 160, render: (v: string) => v?.replace('T', ' ').slice(0, 19) },
    { title: '操作', key: 'action', width: 150, fixed: 'right', render: (_, record) => (
      <Space size="small">
        <Button type="link" size="small" icon={<Edit2 className="w-4 h-4" />} onClick={() => handleEdit(record)}>编辑</Button>
        <Popconfirm title="确定要删除该参数吗？" onConfirm={() => handleDelete(record.id)} okText="确定" cancelText="取消">
          <Button type="link" size="small" danger icon={<Trash2 className="w-4 h-4" />}>删除</Button>
        </Popconfirm>
      </Space>
    )},
  ];

  return (
    <div className="p-4 bg-white rounded-lg">
      <Form form={queryForm} layout="inline" className="mb-4">
        <Form.Item label="参数名称" name="configName">
          <Input placeholder="请输入参数名称" onPressEnter={handleQuery} className="w-[180px]" />
        </Form.Item>
        <Form.Item label="参数键名" name="configKey">
          <Input placeholder="请输入参数键名" onPressEnter={handleQuery} className="w-[180px]" />
        </Form.Item>
        <Form.Item label="系统内置" name="configType">
          <Select placeholder="请选择" allowClear className="w-[120px]">
            <Select.Option value="Y">是</Select.Option>
            <Select.Option value="N">否</Select.Option>
          </Select>
        </Form.Item>
        <Form.Item>
          <Space>
            <Button type="primary" icon={<Search className="w-4 h-4" />} onClick={handleQuery}>搜索</Button>
            <Button icon={<RotateCcw className="w-4 h-4" />} onClick={handleReset}>重置</Button>
          </Space>
        </Form.Item>
      </Form>

      <Space className="mb-4">
        <Button type="primary" icon={<Plus className="w-4 h-4" />} onClick={handleAdd}>新增</Button>
        <Popconfirm title="确定要删除选中的参数吗？" onConfirm={handleBatchDelete} okText="确定" cancelText="取消">
          <Button danger icon={<Trash2 className="w-4 h-4" />} disabled={selectedRowKeys.length === 0}>删除</Button>
        </Popconfirm>
      </Space>

      <Table
        columns={columns}
        dataSource={filteredData}
        rowKey="id"
        loading={loading}
        scroll={{ x: 'max-content' }}
        rowSelection={{ selectedRowKeys, onChange: (keys) => setSelectedRowKeys(keys as number[]) }}
        pagination={{
          showSizeChanger: true, showQuickJumper: true, showTotal: (t) => `共 ${t} 条`,
        }}
      />

      <Modal
        title={editingConfig ? '编辑参数' : '新增参数'}
        open={modalVisible}
        onOk={handleSubmit}
        onCancel={() => setModalVisible(false)}
        confirmLoading={modalLoading}
        okText="确定"
        cancelText="取消"
        width={500}
      >
        <Form form={modalForm} layout="vertical" className="mt-4">
          <Form.Item label="参数名称" name="configName" rules={[{ required: true, message: '请输入参数名称' }]}>
            <Input placeholder="请输入参数名称" />
          </Form.Item>
          <Form.Item label="参数键名" name="configKey" rules={[{ required: true, message: '请输入参数键名' }]}>
            <Input placeholder="请输入参数键名" disabled={!!editingConfig} />
          </Form.Item>
          <Form.Item label="参数键值" name="configValue" rules={[{ required: true, message: '请输入参数键值' }]}>
            <Input placeholder="请输入参数键值" />
          </Form.Item>
          <Form.Item label="系统内置" name="configType" rules={[{ required: true, message: '请选择' }]}>
            <Select placeholder="请选择">
              <Select.Option value="Y">是</Select.Option>
              <Select.Option value="N">否</Select.Option>
            </Select>
          </Form.Item>
          <Form.Item label="备注" name="remark">
            <Input.TextArea rows={3} placeholder="请输入备注" />
          </Form.Item>
        </Form>
      </Modal>
    </div>
  );
};

export default SysConfigManagement;