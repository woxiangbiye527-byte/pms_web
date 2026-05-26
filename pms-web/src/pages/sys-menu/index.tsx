import React, { useState, useEffect, useRef } from 'react';
import { Form, Input, Button, Space, Table, Modal, message, Popconfirm, InputNumber, TreeSelect, Radio } from 'antd';
import { Search, RotateCcw, Plus, Edit2, Trash2 } from 'lucide-react';
import * as LucideIcons from 'lucide-react';
import type { TableColumnsType } from 'antd';
import { sysMenuApi } from '@/api/sysMenuApi';
import type { SysMenu, SysMenuCreate, SysMenuUpdate } from '@/types/sysMenu';
import IconPicker from '@/components/IconPicker';

const SysMenuManagement: React.FC = () => {
  const [queryForm] = Form.useForm();
  const [modalForm] = Form.useForm();

  const [loading, setLoading] = useState(false);
  const [data, setData] = useState<SysMenu[]>([]);
  const [originalData, setOriginalData] = useState<SysMenu[]>([]);

  const [modalVisible, setModalVisible] = useState(false);
  const [modalLoading, setModalLoading] = useState(false);
  const [editingMenu, setEditingMenu] = useState<SysMenu | null>(null);

  const [menuTree, setMenuTree] = useState<SysMenu[]>([]);

  const clickRef = useRef(0);

  // 递归过滤树形数据
  const filterTreeData = (items: SysMenu[], title?: string): SysMenu[] => {
    return items.reduce((acc: SysMenu[], item) => {
      let match = true;
      if (title && !item.title?.includes(title)) {
        match = false;
      }

      const filteredChildren = item.children ? filterTreeData(item.children, title) : [];

      if (match || filteredChildren.length > 0) {
        acc.push({
          ...item,
          children: filteredChildren.length > 0 ? filteredChildren : undefined,
        });
      }

      return acc;
    }, []);
  };

  const loadData = async () => {
    setLoading(true);
    try {
      const res = await sysMenuApi.tree();
      const tree = res.data.data || [];
      setOriginalData(tree);
      const values = queryForm.getFieldsValue();
      const filtered = filterTreeData(tree, values.title);
      setData(filtered);
    } catch {
      message.error('加载菜单列表失败');
    } finally {
      setLoading(false);
    }
  };

  const loadMenuTree = async () => {
    try {
      const res = await sysMenuApi.tree();
      setMenuTree(res.data.data || []);
    } catch {
      console.error('加载菜单树失败');
    }
  };

  useEffect(() => {
    loadData();
    loadMenuTree();
  }, []);

  const handleQuery = () => {
    const values = queryForm.getFieldsValue();
    const filtered = filterTreeData(originalData, values.title);
    setData(filtered);
  };

  const handleReset = () => {
    queryForm.resetFields();
    setData(originalData);
  };

  const handleAdd = (parentId?: number) => {
    setEditingMenu(null);
    modalForm.resetFields();
    modalForm.setFieldsValue({
      parentId: parentId || 0,
      menuType: 'M',
      visible: '1',
      isFrame: '0',
      noCache: false,
      sort: 0
    });
    setModalVisible(true);
  };

  const handleEdit = (record: SysMenu) => {
    setEditingMenu(record);
    modalForm.setFieldsValue(record);
    setModalVisible(true);
  };

  const handleDelete = async (menuId: number) => {
    const now = Date.now();
    if (now - clickRef.current < 1000) return;
    clickRef.current = now;
    try {
      await sysMenuApi.delete(menuId);
      message.success('删除成功');
      loadData();
      loadMenuTree();
    } catch {
      message.error('删除失败');
    }
  };

  const handleSubmit = async () => {
    try {
      const values = await modalForm.validateFields();
      setModalLoading(true);
      if (editingMenu) {
        await sysMenuApi.update({ menuId: editingMenu.menuId, ...values } as SysMenuUpdate);
        message.success('修改成功');
      } else {
        await sysMenuApi.create(values as SysMenuCreate);
        message.success('新增成功');
      }
      setModalVisible(false);
      loadData();
      loadMenuTree();
    } catch {
      message.error('操作失败');
    } finally {
      setModalLoading(false);
    }
  };

  const handleMenuTypeChange = (menuType: string) => {
    if (menuType === 'F') {
      modalForm.setFieldsValue({ path: '', component: '' });
    }
  };

  const convertToTreeSelectData = (items: SysMenu[]): any[] => {
    return items.map(item => ({
      value: item.menuId,
      title: item.title,
      children: item.children ? convertToTreeSelectData(item.children) : undefined,
    }));
  };

  const columns: TableColumnsType<SysMenu> = [
    { title: '菜单名称', dataIndex: 'title', width: 200 },
    { title: '图标', dataIndex: 'icon', width: 80, render: (v: string) => {
      const IconComponent = (LucideIcons as any)[v || ''];
      return IconComponent ? <IconComponent className="w-5 h-5" /> : v || '-';
    }},
    { title: '排序', dataIndex: 'sort', width: 60 },
    { title: '权限标识', dataIndex: 'permission', width: 150 },
    { title: '组件路径', dataIndex: 'component', width: 150 },
    { title: '路由地址', dataIndex: 'path', width: 120 },
    { title: '类型', dataIndex: 'menuType', width: 80, render: (v: string) => {
      const typeMap: Record<string, string> = { M: '目录', C: '菜单', F: '按钮' };
      const colorMap: Record<string, string> = { M: 'text-blue-600', C: 'text-green-600', F: 'text-orange-600' };
      return <span className={colorMap[v] || ''}>{typeMap[v] || v}</span>;
    }},
    { title: '显示', dataIndex: 'visible', width: 60, render: (v: string) => (
      <span className={v === '1' ? 'text-green-600' : 'text-red-600'}>{v === '1' ? '是' : '否'}</span>
    )},
    { title: '创建时间', dataIndex: 'createdAt', width: 160, render: (v: string) => v?.replace('T', ' ').slice(0, 19) },
    { title: '操作', key: 'action', width: 180, fixed: 'right', render: (_, record) => (
      <Space size="small">
        {record.menuType !== 'F' && (
          <Button type="link" size="small" onClick={() => handleAdd(record.menuId)}>新增</Button>
        )}
        <Button type="link" size="small" icon={<Edit2 className="w-4 h-4" />} onClick={() => handleEdit(record)}>编辑</Button>
        {(!record.children || record.children.length === 0) && (
          <Popconfirm title="确定要删除该菜单吗？" onConfirm={() => handleDelete(record.menuId)} okText="确定" cancelText="取消">
            <Button type="link" size="small" danger icon={<Trash2 className="w-4 h-4" />}>删除</Button>
          </Popconfirm>
        )}
      </Space>
    )},
  ];

  return (
    <div className="p-4 bg-white rounded-lg">
      <Form form={queryForm} layout="inline" className="mb-4">
        <Form.Item label="菜单名称" name="title">
          <Input placeholder="请输入菜单名称" onPressEnter={handleQuery} className="w-[180px]" />
        </Form.Item>
        <Form.Item>
          <Space>
            <Button type="primary" icon={<Search className="w-4 h-4" />} onClick={handleQuery}>搜索</Button>
            <Button icon={<RotateCcw className="w-4 h-4" />} onClick={handleReset}>重置</Button>
          </Space>
        </Form.Item>
      </Form>

      <Space className="mb-4">
        <Button type="primary" icon={<Plus className="w-4 h-4" />} onClick={() => handleAdd(0)}>新增</Button>
      </Space>

      <Table
        columns={columns}
        dataSource={data}
        rowKey="menuId"
        loading={loading}
        scroll={{ x: 'max-content' }}
        pagination={false}
        defaultExpandAllRows={false}
        indentSize={20}
      />

      <Modal
        title={editingMenu ? '编辑菜单' : '新增菜单'}
        open={modalVisible}
        onOk={handleSubmit}
        onCancel={() => setModalVisible(false)}
        confirmLoading={modalLoading}
        okText="确定"
        cancelText="取消"
        width={700}
      >
        <Form form={modalForm} layout="vertical" className="mt-4">
          <div className="grid grid-cols-2 gap-x-4">
            <Form.Item label="上级菜单" name="parentId">
              <TreeSelect
                placeholder="请选择上级菜单"
                allowClear
                treeData={[{ value: 0, title: '顶级菜单', children: convertToTreeSelectData(menuTree) }]}
                treeDefaultExpandAll
              />
            </Form.Item>
            <Form.Item label="菜单类型" name="menuType" rules={[{ required: true }]}>
              <Radio.Group onChange={(e) => handleMenuTypeChange(e.target.value)}>
                <Radio value="M">目录</Radio>
                <Radio value="C">菜单</Radio>
                <Radio value="F">按钮</Radio>
              </Radio.Group>
            </Form.Item>
            <Form.Item label="菜单名称" name="title" rules={[{ required: true, message: '请输入菜单名称' }]}>
              <Input placeholder="请输入菜单标题" />
            </Form.Item>
            <Form.Item label="路由名称" name="menuName" rules={[{ required: true, message: '请输入路由名称' }]}>
              <Input placeholder="如: userManage" />
            </Form.Item>
            <Form.Item shouldUpdate={(prev, curr) => prev.menuType !== curr.menuType}>
              {({ getFieldValue }) => getFieldValue('menuType') !== 'F' ? (
                <Form.Item label="路由地址" name="path" rules={[{ required: true, message: '请输入路由地址' }]}>
                  <Input placeholder="如: /system/user" />
                </Form.Item>
              ) : <div />}
            </Form.Item>
            <Form.Item shouldUpdate={(prev, curr) => prev.menuType !== curr.menuType}>
              {({ getFieldValue }) => getFieldValue('menuType') !== 'F' ? (
                <Form.Item label="组件路径" name="component">
                  <Input placeholder="如: system/user/index" />
                </Form.Item>
              ) : <div />}
            </Form.Item>
            <Form.Item label="权限标识" name="permission">
              <Input placeholder="如: sys:user:list" />
            </Form.Item>
            <Form.Item shouldUpdate={(prev, curr) => prev.menuType !== curr.menuType}>
              {({ getFieldValue }) => getFieldValue('menuType') !== 'F' ? (
                <Form.Item label="菜单图标" name="icon">
                  <IconPicker placeholder="请选择图标" />
                </Form.Item>
              ) : <div />}
            </Form.Item>
            <Form.Item label="显示顺序" name="sort">
              <InputNumber placeholder="请输入" min={0} className="w-full" />
            </Form.Item>
            <Form.Item shouldUpdate={(prev, curr) => prev.menuType !== curr.menuType}>
              {({ getFieldValue }) => getFieldValue('menuType') !== 'F' ? (
                <Form.Item label="显示状态" name="visible">
                  <Radio.Group>
                    <Radio value="1">显示</Radio>
                    <Radio value="0">隐藏</Radio>
                  </Radio.Group>
                </Form.Item>
              ) : <div />}
            </Form.Item>
            <Form.Item shouldUpdate={(prev, curr) => prev.menuType !== curr.menuType}>
              {({ getFieldValue }) => getFieldValue('menuType') !== 'F' ? (
                <Form.Item label="是否外链" name="isFrame">
                  <Radio.Group>
                    <Radio value="0">否</Radio>
                    <Radio value="1">是</Radio>
                  </Radio.Group>
                </Form.Item>
              ) : <div />}
            </Form.Item>
          </div>
        </Form>
      </Modal>
    </div>
  );
};

export default SysMenuManagement;