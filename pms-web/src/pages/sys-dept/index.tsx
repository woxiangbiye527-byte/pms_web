import React, { useEffect, useRef, useState } from 'react';
import {
  Form,
  Input,
  Select,
  Button,
  Space,
  Table,
  Modal,
  message,
  Popconfirm,
  InputNumber,
  TreeSelect,
} from 'antd';
import { Search, RotateCcw, Plus, Edit2, Trash2 } from 'lucide-react';
import type { TableColumnsType } from 'antd';
import { sysDeptApi } from '@/api/sysDeptApi';
import type { SysDept, SysDeptCreate, SysDeptUpdate } from '@/types/sysDept';

const SysDeptManagement: React.FC = () => {
  const [queryForm] = Form.useForm();
  const [modalForm] = Form.useForm();

  const [loading, setLoading] = useState(false);
  const [data, setData] = useState<SysDept[]>([]);
  const [originalData, setOriginalData] = useState<SysDept[]>([]);
  const [modalVisible, setModalVisible] = useState(false);
  const [modalLoading, setModalLoading] = useState(false);
  const [editingDept, setEditingDept] = useState<SysDept | null>(null);
  const [deptTree, setDeptTree] = useState<SysDept[]>([]);

  const clickRef = useRef(0);

  const filterTreeData = (items: SysDept[], deptName?: string, status?: number): SysDept[] =>
    items.reduce((acc: SysDept[], item) => {
      let match = true;
      if (deptName && !item.deptName?.includes(deptName)) {
        match = false;
      }
      if (status !== undefined && status !== null && item.status !== status) {
        match = false;
      }

      const filteredChildren = item.children ? filterTreeData(item.children, deptName, status) : [];
      if (match || filteredChildren.length > 0) {
        acc.push({
          ...item,
          children: filteredChildren.length > 0 ? filteredChildren : undefined,
        });
      }
      return acc;
    }, []);

  const loadData = async () => {
    setLoading(true);
    try {
      const res = await sysDeptApi.tree();
      const tree = res.data.data || [];
      setOriginalData(tree);
      const values = queryForm.getFieldsValue();
      setData(filterTreeData(tree, values.deptName, values.status));
    } catch {
      message.error('加载部门列表失败');
    } finally {
      setLoading(false);
    }
  };

  const loadDeptTree = async () => {
    try {
      const res = await sysDeptApi.tree();
      setDeptTree(res.data.data || []);
    } catch {
      console.error('加载部门树失败');
    }
  };

  useEffect(() => {
    void loadData();
    void loadDeptTree();
  }, []);

  const handleQuery = () => {
    const values = queryForm.getFieldsValue();
    setData(filterTreeData(originalData, values.deptName, values.status));
  };

  const handleReset = () => {
    queryForm.resetFields();
    setData(originalData);
  };

  const handleAdd = (parentId?: number) => {
    setEditingDept(null);
    modalForm.resetFields();
    modalForm.setFieldsValue({ parentId: parentId || 0, status: 2, sort: 0 });
    setModalVisible(true);
  };

  const handleEdit = (record: SysDept) => {
    setEditingDept(record);
    modalForm.setFieldsValue(record);
    setModalVisible(true);
  };

  const handleDelete = async (deptId: number) => {
    const now = Date.now();
    if (now - clickRef.current < 1000) return;
    clickRef.current = now;

    try {
      await sysDeptApi.delete(deptId);
      message.success('删除成功');
      await loadData();
      await loadDeptTree();
    } catch {
      message.error('删除失败');
    }
  };

  const handleSubmit = async () => {
    try {
      const values = await modalForm.validateFields();
      setModalLoading(true);

      if (editingDept) {
        await sysDeptApi.update({ deptId: editingDept.deptId, ...values } as SysDeptUpdate);
        message.success('修改成功');
      } else {
        await sysDeptApi.create(values as SysDeptCreate);
        message.success('新增成功');
      }

      setModalVisible(false);
      await loadData();
      await loadDeptTree();
    } catch {
      message.error('操作失败');
    } finally {
      setModalLoading(false);
    }
  };

  const convertToTreeSelectData = (items: SysDept[]): any[] =>
    items.map(item => ({
      value: item.deptId,
      title: item.deptName,
      children: item.children ? convertToTreeSelectData(item.children) : undefined,
    }));

  const columns: TableColumnsType<SysDept> = [
    { title: '部门名称', dataIndex: 'deptName', width: 220 },
    { title: '排序', dataIndex: 'sort', width: 80 },
    {
      title: '状态',
      dataIndex: 'status',
      width: 80,
      render: (value: number) => (
        <span className={value === 2 ? 'text-green-600' : 'text-red-600'}>
          {value === 2 ? '正常' : '停用'}
        </span>
      ),
    },
    {
      title: '创建时间',
      dataIndex: 'createdAt',
      width: 180,
      render: (value: string) => value?.replace('T', ' ').slice(0, 19),
    },
    {
      title: '操作',
      key: 'action',
      width: 200,
      fixed: 'right',
      render: (_, record) => (
        <Space size="small">
          <Button type="link" size="small" onClick={() => handleAdd(record.deptId)}>
            新增
          </Button>
          <Button type="link" size="small" icon={<Edit2 className="w-4 h-4" />} onClick={() => handleEdit(record)}>
            编辑
          </Button>
          {(record.parentId !== 0 || !record.children || record.children.length === 0) && (
            <Popconfirm
              title="确定要删除该部门吗？"
              onConfirm={() => handleDelete(record.deptId)}
              okText="确定"
              cancelText="取消"
            >
              <Button type="link" size="small" danger icon={<Trash2 className="w-4 h-4" />}>
                删除
              </Button>
            </Popconfirm>
          )}
        </Space>
      ),
    },
  ];

  return (
    <div className="rounded-lg bg-white p-4">
      <Form form={queryForm} layout="inline" className="mb-4">
        <Form.Item label="部门名称" name="deptName">
          <Input placeholder="请输入部门名称" onPressEnter={handleQuery} className="w-[180px]" />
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

      <Space className="mb-4">
        <Button type="primary" icon={<Plus className="w-4 h-4" />} onClick={() => handleAdd(0)}>
          新增
        </Button>
      </Space>

      <Table
        columns={columns}
        dataSource={data}
        rowKey="deptId"
        loading={loading}
        scroll={{ x: 'max-content' }}
        pagination={false}
        defaultExpandAllRows={false}
        indentSize={20}
      />

      <Modal
        title={editingDept ? '编辑部门' : '新增部门'}
        open={modalVisible}
        onOk={handleSubmit}
        onCancel={() => setModalVisible(false)}
        confirmLoading={modalLoading}
        okText="确定"
        cancelText="取消"
        width={560}
      >
        <Form form={modalForm} layout="vertical" className="mt-4">
          <Form.Item label="上级部门" name="parentId">
            <TreeSelect
              placeholder="请选择上级部门"
              allowClear
              treeData={[{ value: 0, title: '顶级部门', children: convertToTreeSelectData(deptTree) }]}
              treeDefaultExpandAll
            />
          </Form.Item>
          <Form.Item label="部门名称" name="deptName" rules={[{ required: true, message: '请输入部门名称' }]}>
            <Input placeholder="请输入部门名称" />
          </Form.Item>
          <Form.Item label="显示顺序" name="sort">
            <InputNumber placeholder="请输入显示顺序" min={0} className="w-full" />
          </Form.Item>
          <Form.Item label="负责人" name="leader">
            <Input placeholder="请输入负责人" />
          </Form.Item>
          <Form.Item label="联系电话" name="phone">
            <Input placeholder="请输入联系电话" />
          </Form.Item>
          <Form.Item label="邮箱" name="email">
            <Input placeholder="请输入邮箱" />
          </Form.Item>
          <Form.Item label="状态" name="status" rules={[{ required: true }]}>
            <Select placeholder="请选择状态">
              <Select.Option value={2}>正常</Select.Option>
              <Select.Option value={1}>停用</Select.Option>
            </Select>
          </Form.Item>
        </Form>
      </Modal>
    </div>
  );
};

export default SysDeptManagement;

