import React, { useState, useEffect, useRef } from 'react';
import { Form, Input, InputNumber, Select, Button, Space, Table, Modal, message, Popconfirm } from 'antd';
import { Search, RotateCcw, Plus, Edit2, Trash2 } from 'lucide-react';
import type { TableColumnsType } from 'antd';
import { sysPostApi } from '@/api/sysPostApi';
import type { SysPost, SysPostCreate, SysPostUpdate } from '@/types/sysPost';

const SysPostManagement: React.FC = () => {
  const [queryForm] = Form.useForm();
  const [modalForm] = Form.useForm();

  // 列表状态
  const [loading, setLoading] = useState(false);
  const [data, setData] = useState<SysPost[]>([]);
  const [filteredData, setFilteredData] = useState<SysPost[]>([]);

  // 弹窗状态
  const [modalVisible, setModalVisible] = useState(false);
  const [modalLoading, setModalLoading] = useState(false);
  const [editingPost, setEditingPost] = useState<SysPost | null>(null);
  const [selectedRowKeys, setSelectedRowKeys] = useState<number[]>([]);

  // 防止重复点击
  const clickRef = useRef(0);

  // 加载列表数据 - 使用 all() 接口
  const loadData = async () => {
    setLoading(true);
    try {
      const res = await sysPostApi.all();
      const list = res.data.data || [];
      setData(list);
      // 前端过滤
      const values = queryForm.getFieldsValue();
      let filtered = list;
      if (values.postCode) {
        filtered = filtered.filter(item => item.postCode?.includes(values.postCode));
      }
      if (values.postName) {
        filtered = filtered.filter(item => item.postName?.includes(values.postName));
      }
      if (values.status !== undefined && values.status !== null) {
        filtered = filtered.filter(item => item.status === values.status);
      }
      setFilteredData(filtered);
    } catch {
      message.error('加载岗位列表失败');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  // 搜索 - 前端过滤
  const handleQuery = () => {
    const values = queryForm.getFieldsValue();
    let filtered = data;
    if (values.postCode) {
      filtered = filtered.filter(item => item.postCode?.includes(values.postCode));
    }
    if (values.postName) {
      filtered = filtered.filter(item => item.postName?.includes(values.postName));
    }
    if (values.status !== undefined && values.status !== null) {
      filtered = filtered.filter(item => item.status === values.status);
    }
    setFilteredData(filtered);
  };

  // 重置
  const handleReset = () => {
    queryForm.resetFields();
    setFilteredData(data);
  };

  // 新增
  const handleAdd = () => {
    setEditingPost(null);
    modalForm.resetFields();
    modalForm.setFieldsValue({ status: 2, sort: 0 });
    setModalVisible(true);
  };

  // 编辑
  const handleEdit = (record: SysPost) => {
    setEditingPost(record);
    modalForm.setFieldsValue(record);
    setModalVisible(true);
  };

  // 删除 - 单个删除
  const handleDelete = async (postId: number) => {
    const now = Date.now();
    if (now - clickRef.current < 1000) return;
    clickRef.current = now;

    try {
      await sysPostApi.delete(postId);
      message.success('删除成功');
      loadData();
    } catch {
      message.error('删除失败');
    }
  };

  // 批量删除 - 循环调用单个删除
  const handleBatchDelete = async () => {
    const now = Date.now();
    if (now - clickRef.current < 1000) return;
    clickRef.current = now;

    if (selectedRowKeys.length === 0) {
      message.warning('请选择要删除的岗位');
      return;
    }

    try {
      for (const id of selectedRowKeys) {
        await sysPostApi.delete(id);
      }
      message.success('删除成功');
      setSelectedRowKeys([]);
      loadData();
    } catch {
      message.error('删除失败');
    }
  };

  // 提交表单
  const handleSubmit = async () => {
    try {
      const values = await modalForm.validateFields();
      setModalLoading(true);

      if (editingPost) {
        await sysPostApi.update({ postId: editingPost.postId, ...values } as SysPostUpdate);
        message.success('修改成功');
      } else {
        await sysPostApi.create(values as SysPostCreate);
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

  // 表格列定义
  const columns: TableColumnsType<SysPost> = [
    {
      title: '岗位编号',
      dataIndex: 'postId',
      width: 80,
    },
    {
      title: '岗位编码',
      dataIndex: 'postCode',
      width: 120,
    },
    {
      title: '岗位名称',
      dataIndex: 'postName',
      width: 150,
    },
    {
      title: '显示顺序',
      dataIndex: 'sort',
      width: 80,
    },
    {
      title: '状态',
      dataIndex: 'status',
      width: 80,
      render: (status: number) => (
        <span className={status === 2 ? 'text-green-600' : 'text-red-600'}>
          {status === 2 ? '正常' : '停用'}
        </span>
      ),
    },
    {
      title: '创建时间',
      dataIndex: 'createdAt',
      width: 160,
      render: (v: string) => v?.replace('T', ' ').slice(0, 19),
    },
    {
      title: '操作',
      key: 'action',
      width: 150,
      fixed: 'right',
      render: (_, record) => (
        <Space size="small">
          <Button
            type="link"
            size="small"
            icon={<Edit2 className="w-4 h-4" />}
            onClick={() => handleEdit(record)}
          >
            编辑
          </Button>
          <Popconfirm
            title="确定要删除该岗位吗？"
            onConfirm={() => handleDelete(record.postId)}
            okText="确定"
            cancelText="取消"
          >
            <Button
              type="link"
              size="small"
              danger
              icon={<Trash2 className="w-4 h-4" />}
            >
              删除
            </Button>
          </Popconfirm>
        </Space>
      ),
    },
  ];

  return (
    <div className="p-4 bg-white rounded-lg">
      {/* 搜索表单 */}
      <Form form={queryForm} layout="inline" className="mb-4">
        <Form.Item label="岗位编码" name="postCode">
          <Input placeholder="请输入岗位编码" onPressEnter={handleQuery} className="w-[180px]" />
        </Form.Item>
        <Form.Item label="岗位名称" name="postName">
          <Input placeholder="请输入岗位名称" onPressEnter={handleQuery} className="w-[180px]" />
        </Form.Item>
        <Form.Item label="状态" name="status">
          <Select placeholder="请选择状态" allowClear className="w-[120px]">
            <Select.Option value={2}>正常</Select.Option>
            <Select.Option value={1}>停用</Select.Option>
          </Select>
        </Form.Item>
        <Form.Item>
          <Space>
            <Button type="primary" icon={<Search className="w-4 h-4" />} onClick={handleQuery}>
              搜索
            </Button>
            <Button icon={<RotateCcw className="w-4 h-4" />} onClick={handleReset}>
              重置
            </Button>
          </Space>
        </Form.Item>
      </Form>

      {/* 操作按钮 */}
      <Space className="mb-4">
        <Button type="primary" icon={<Plus className="w-4 h-4" />} onClick={handleAdd}>
          新增
        </Button>
        <Popconfirm
          title="确定要删除选中的岗位吗？"
          onConfirm={handleBatchDelete}
          okText="确定"
          cancelText="取消"
        >
          <Button
            danger
            icon={<Trash2 className="w-4 h-4" />}
            disabled={selectedRowKeys.length === 0}
          >
            删除
          </Button>
        </Popconfirm>
      </Space>

      {/* 数据表格 */}
      <Table
        columns={columns}
        dataSource={filteredData}
        rowKey="postId"
        loading={loading}
        scroll={{ x: 'max-content' }}
        rowSelection={{
          selectedRowKeys,
          onChange: (keys) => setSelectedRowKeys(keys as number[]),
        }}
        pagination={{
          showSizeChanger: true,
          showQuickJumper: true,
          showTotal: (t) => `共 ${t} 条`,
          pageSizeOptions: ['10', '20', '50', '100'],
        }}
      />

      {/* 新增/编辑弹窗 */}
      <Modal
        title={editingPost ? '编辑岗位' : '新增岗位'}
        open={modalVisible}
        onOk={handleSubmit}
        onCancel={() => setModalVisible(false)}
        confirmLoading={modalLoading}
        okText="确定"
        cancelText="取消"
        width={500}
      >
        <Form form={modalForm} layout="vertical" className="mt-4">
          <Form.Item
            label="岗位编码"
            name="postCode"
            rules={[{ required: true, message: '请输入岗位编码' }]}
          >
            <Input placeholder="请输入岗位编码" />
          </Form.Item>
          <Form.Item
            label="岗位名称"
            name="postName"
            rules={[{ required: true, message: '请输入岗位名称' }]}
          >
            <Input placeholder="请输入岗位名称" />
          </Form.Item>
          <Form.Item
            label="显示顺序"
            name="sort"
            rules={[{ required: true, message: '请输入显示顺序' }]}
          >
            <InputNumber placeholder="请输入显示顺序" min={0} className="w-full" />
          </Form.Item>
          <Form.Item
            label="状态"
            name="status"
            rules={[{ required: true, message: '请选择状态' }]}
          >
            <Select placeholder="请选择状态">
              <Select.Option value={2}>正常</Select.Option>
              <Select.Option value={1}>停用</Select.Option>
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

export default SysPostManagement;