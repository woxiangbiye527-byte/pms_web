import React, { useState, useEffect, useRef } from 'react';
import { Form, Input, Select, Button, Space, Table, Modal, message, Popconfirm, InputNumber, Tree, Tabs } from 'antd';
import { Search, RotateCcw, Plus, Edit2, Trash2 } from 'lucide-react';
import type { TableColumnsType, TreeProps } from 'antd';
import { sysRoleApi } from '@/api/sysRoleApi';
import type { SysRole, SysRoleCreate, SysRoleUpdate } from '@/types/sysRole';
import type { SysMenu } from '@/types/sysMenu';
import type { SysDept } from '@/types/sysDept';
import { DATA_SCOPE_OPTIONS, ROLE_STATUS_OPTIONS } from '@/types/sysRole';

const SysRoleManagement: React.FC = () => {
  const [queryForm] = Form.useForm();
  const [modalForm] = Form.useForm();

  const [loading, setLoading] = useState(false);
  const [data, setData] = useState<SysRole[]>([]);
  const [total, setTotal] = useState(0);
  const [pageNum, setPageNum] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  const [modalVisible, setModalVisible] = useState(false);
  const [modalLoading, setModalLoading] = useState(false);
  const [editingRole, setEditingRole] = useState<SysRole | null>(null);
  const [selectedRowKeys, setSelectedRowKeys] = useState<number[]>([]);

  // 菜单权限树
  const [menuTree, setMenuTree] = useState<SysMenu[]>([]);
  const [checkedMenuKeys, setCheckedMenuKeys] = useState<number[]>([]);
  const [expandedMenuKeys, setExpandedMenuKeys] = useState<number[]>([]);

  // 部门权限树
  const [deptTree, setDeptTree] = useState<SysDept[]>([]);
  const [checkedDeptKeys, setCheckedDeptKeys] = useState<number[]>([]);
  const [expandedDeptKeys, setExpandedDeptKeys] = useState<number[]>([]);

  // 数据权限弹窗
  const [dataScopeVisible, setDataScopeVisible] = useState(false);
  const [dataScopeRole, setDataScopeRole] = useState<SysRole | null>(null);
  const [dataScopeValue, setDataScopeValue] = useState<string>('1');

  const clickRef = useRef(0);

  const loadData = async () => {
    setLoading(true);
    try {
      const values = queryForm.getFieldsValue();
      const res = await sysRoleApi.list({
        page: pageNum,
        page_size: pageSize,
        ...values,
      });
      setData(res.data.data?.items || []);
      setTotal(res.data.data?.total || 0);
    } catch {
      message.error('加载角色列表失败');
    } finally {
      setLoading(false);
    }
  };

  const loadMenuTree = async () => {
    try {
      const res = await sysRoleApi.menuTree();
      const menus = res.data.data || [];
      setMenuTree(menus);
      // 默认展开第一层
      setExpandedMenuKeys(menus.map(m => m.menuId));
    } catch {
      console.error('加载菜单树失败');
    }
  };

  const loadDeptTree = async () => {
    try {
      const res = await sysRoleApi.deptTree();
      const depts = res.data.data || [];
      setDeptTree(depts);
      setExpandedDeptKeys(depts.map(d => d.deptId));
    } catch {
      console.error('加载部门树失败');
    }
  };

  useEffect(() => {
    loadData();
    loadMenuTree();
    loadDeptTree();
  }, [pageNum, pageSize]);

  const handleQuery = () => {
    setPageNum(1);
    loadData();
  };

  const handleReset = () => {
    queryForm.resetFields();
    setPageNum(1);
    loadData();
  };

  const handleAdd = () => {
    setEditingRole(null);
    modalForm.resetFields();
    modalForm.setFieldsValue({ status: '2', roleSort: 0, dataScope: '1' });
    setCheckedMenuKeys([]);
    setModalVisible(true);
  };

  const handleEdit = async (record: SysRole) => {
    setEditingRole(record);
    modalForm.setFieldsValue(record);
    // 从角色详情获取 menuIds
    try {
      const res = await sysRoleApi.get(record.roleId);
      setCheckedMenuKeys(res.data.data?.menuIds || []);
    } catch {
      setCheckedMenuKeys(record.menuIds || []);
    }
    setModalVisible(true);
  };

  const handleDelete = async (roleId: number) => {
    const now = Date.now();
    if (now - clickRef.current < 1000) return;
    clickRef.current = now;
    try {
      await sysRoleApi.delete(roleId);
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
    if (selectedRowKeys.length === 0) {
      message.warning('请选择要删除的角色');
      return;
    }
    try {
      for (const id of selectedRowKeys) {
        await sysRoleApi.delete(id);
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
      if (editingRole) {
        await sysRoleApi.update({ roleId: editingRole.roleId, ...values } as SysRoleUpdate);
        // 分配菜单权限
        if (checkedMenuKeys.length > 0) {
          await sysRoleApi.assignMenus(editingRole.roleId, checkedMenuKeys);
        }
        message.success('修改成功');
      } else {
        await sysRoleApi.create(values as SysRoleCreate);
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

  // 数据权限
  const handleDataScope = async (record: SysRole) => {
    setDataScopeRole(record);
    setDataScopeValue(record.dataScope || '1');
    // 获取角色详情中的 deptIds
    try {
      const res = await sysRoleApi.get(record.roleId);
      setCheckedDeptKeys(res.data.data?.deptIds || []);
    } catch {
      setCheckedDeptKeys(record.deptIds || []);
    }
    setDataScopeVisible(true);
  };

  const handleDataScopeSubmit = async () => {
    if (!dataScopeRole) return;
    try {
      await sysRoleApi.assignDepts(dataScopeRole.roleId, checkedDeptKeys);
      message.success('数据权限设置成功');
      setDataScopeVisible(false);
      loadData();
    } catch {
      message.error('设置失败');
    }
  };

  // 转换菜单树数据
  const convertMenuTreeData = (items: SysMenu[]): any[] => {
    return items.map(item => ({
      key: item.menuId,
      title: item.title,
      children: item.children ? convertMenuTreeData(item.children) : undefined,
    }));
  };

  // 转换部门树数据
  const convertDeptTreeData = (items: SysDept[]): any[] => {
    return items.map(item => ({
      key: item.deptId,
      title: item.deptName,
      children: item.children ? convertDeptTreeData(item.children) : undefined,
    }));
  };

  const onMenuCheck: TreeProps['onCheck'] = (checkedKeys) => {
    setCheckedMenuKeys(checkedKeys as number[]);
  };

  const onDeptCheck: TreeProps['onCheck'] = (checkedKeys) => {
    setCheckedDeptKeys(checkedKeys as number[]);
  };

  const columns: TableColumnsType<SysRole> = [
    { title: '角色编号', dataIndex: 'roleId', width: 80 },
    { title: '角色名称', dataIndex: 'roleName', width: 150 },
    { title: '权限字符', dataIndex: 'roleKey', width: 150 },
    { title: '显示顺序', dataIndex: 'roleSort', width: 80 },
    { title: '状态', dataIndex: 'status', width: 80, render: (v: string) => (
      <span className={v === '2' ? 'text-green-600' : 'text-red-600'}>{v === '2' ? '正常' : '禁用'}</span>
    )},
    { title: '创建时间', dataIndex: 'createdAt', width: 160, render: (v: string) => v?.replace('T', ' ').slice(0, 19) },
    { title: '操作', key: 'action', width: 220, fixed: 'right', render: (_, record) => (
      <Space size="small">
        <Button type="link" size="small" icon={<Edit2 className="w-4 h-4" />} onClick={() => handleEdit(record)}>编辑</Button>
        <Button type="link" size="small" onClick={() => handleDataScope(record)}>数据权限</Button>
        <Popconfirm title="确定要删除该角色吗？" onConfirm={() => handleDelete(record.roleId)} okText="确定" cancelText="取消">
          <Button type="link" size="small" danger icon={<Trash2 className="w-4 h-4" />}>删除</Button>
        </Popconfirm>
      </Space>
    )},
  ];

  return (
    <div className="p-4 bg-white rounded-lg">
      <Form form={queryForm} layout="inline" className="mb-4">
        <Form.Item label="角色名称" name="roleName">
          <Input placeholder="请输入角色名称" onPressEnter={handleQuery} className="w-[180px]" />
        </Form.Item>
        <Form.Item label="权限字符" name="roleKey">
          <Input placeholder="请输入权限字符" onPressEnter={handleQuery} className="w-[180px]" />
        </Form.Item>
        <Form.Item label="状态" name="status">
          <Select placeholder="请选择状态" allowClear className="w-[120px]">
            <Select.Option value="2">正常</Select.Option>
            <Select.Option value="1">禁用</Select.Option>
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
        <Popconfirm title="确定要删除选中的角色吗？" onConfirm={handleBatchDelete} okText="确定" cancelText="取消">
          <Button danger icon={<Trash2 className="w-4 h-4" />} disabled={selectedRowKeys.length === 0}>删除</Button>
        </Popconfirm>
      </Space>

      <Table
        columns={columns}
        dataSource={data}
        rowKey="roleId"
        loading={loading}
        scroll={{ x: 'max-content' }}
        rowSelection={{ selectedRowKeys, onChange: (keys) => setSelectedRowKeys(keys as number[]) }}
        pagination={{
          current: pageNum,
          pageSize,
          total,
          onChange: (page, size) => {
            setPageNum(page);
            setPageSize(size);
          },
          showSizeChanger: true,
          showQuickJumper: true,
          showTotal: (t) => `共 ${t} 条`,
        }}
      />

      {/* 新增/编辑弹窗 */}
      <Modal
        title={editingRole ? '编辑角色' : '新增角色'}
        open={modalVisible}
        onOk={handleSubmit}
        onCancel={() => setModalVisible(false)}
        confirmLoading={modalLoading}
        okText="确定"
        cancelText="取消"
        width={700}
      >
        <Tabs items={[
          {
            key: 'basic',
            label: '基本信息',
            children: (
              <Form form={modalForm} layout="vertical" className="mt-4">
                <Form.Item label="角色名称" name="roleName" rules={[{ required: true, message: '请输入角色名称' }]}>
                  <Input placeholder="请输入角色名称" />
                </Form.Item>
                <Form.Item label="权限字符" name="roleKey" rules={[{ required: true, message: '请输入权限字符' }]}>
                  <Input placeholder="请输入权限字符" />
                </Form.Item>
                <Form.Item label="显示顺序" name="roleSort">
                  <InputNumber placeholder="请输入显示顺序" min={0} className="w-full" />
                </Form.Item>
                <Form.Item label="状态" name="status" rules={[{ required: true }]}>
                  <Select placeholder="请选择状态">
                    <Select.Option value="2">正常</Select.Option>
                    <Select.Option value="1">禁用</Select.Option>
                  </Select>
                </Form.Item>
                <Form.Item label="备注" name="remark">
                  <Input.TextArea rows={3} placeholder="请输入备注" />
                </Form.Item>
              </Form>
            ),
          },
          {
            key: 'menu',
            label: '菜单权限',
            children: (
              <div className="mt-4">
                <div className="mb-2 text-gray-500">请选择菜单权限：</div>
                <div className="border rounded p-2 max-h-[400px] overflow-auto">
                  <Tree
                    checkable
                    checkedKeys={checkedMenuKeys}
                    expandedKeys={expandedMenuKeys}
                    onExpand={setExpandedMenuKeys as any}
                    onCheck={onMenuCheck}
                    treeData={convertMenuTreeData(menuTree)}
                  />
                </div>
              </div>
            ),
          },
        ]} />
      </Modal>

      {/* 数据权限弹窗 */}
      <Modal
        title="数据权限设置"
        open={dataScopeVisible}
        onOk={handleDataScopeSubmit}
        onCancel={() => setDataScopeVisible(false)}
        okText="确定"
        cancelText="取消"
        width={550}
      >
        <div className="mt-4 space-y-4">
          <div>
            <div className="text-gray-500 mb-2">数据范围：</div>
            <Select value={dataScopeValue} onChange={setDataScopeValue} className="w-full">
              {DATA_SCOPE_OPTIONS.map(opt => (
                <Select.Option key={opt.value} value={opt.value}>{opt.label}</Select.Option>
              ))}
            </Select>
          </div>
          {dataScopeValue === '2' && (
            <div>
              <div className="text-gray-500 mb-2">数据权限（选择部门）：</div>
              <div className="border rounded p-2 max-h-[300px] overflow-auto">
                <Tree
                  checkable
                  checkedKeys={checkedDeptKeys}
                  expandedKeys={expandedDeptKeys}
                  onExpand={setExpandedDeptKeys as any}
                  onCheck={onDeptCheck}
                  treeData={convertDeptTreeData(deptTree)}
                />
              </div>
            </div>
          )}
        </div>
      </Modal>
    </div>
  );
};

export default SysRoleManagement;