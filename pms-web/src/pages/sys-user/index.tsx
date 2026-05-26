import React, { useState, useEffect, useRef } from 'react';
import { Form, Input, Select, Button, Space, Table, Modal, message, Popconfirm, TreeSelect, Switch, Radio } from 'antd';
import { Search, RotateCcw, Plus, Edit2, Trash2, Key, Users } from 'lucide-react';
import type { TableColumnsType } from 'antd';
import { sysUserApi } from '@/api/sysUserApi';
import { sysDeptApi } from '@/api/sysDeptApi';
import { sysRoleApi } from '@/api/sysRoleApi';
import { sysPostApi } from '@/api/sysPostApi';
import { getQywxUsers } from '@/api/qywxApi';
import { encryptWithRSA } from '@/utils/rsaEncrypt';
import type { SysUser, SysUserCreate, SysUserUpdate } from '@/types/sysUser';
import type { SysDept } from '@/types/sysDept';
import type { SysRole } from '@/types/sysRole';
import type { SysPost } from '@/types/sysPost';
import type { QywxUser } from '@/api/qywxApi';

const SysUserManagement: React.FC = () => {
  const [queryForm] = Form.useForm();
  const [modalForm] = Form.useForm();

  const [loading, setLoading] = useState(false);
  const [data, setData] = useState<SysUser[]>([]);
  const [total, setTotal] = useState(0);
  const [pageNum, setPageNum] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  const [modalVisible, setModalVisible] = useState(false);
  const [modalLoading, setModalLoading] = useState(false);
  const [editingUser, setEditingUser] = useState<SysUser | null>(null);
  const [selectedRowKeys, setSelectedRowKeys] = useState<number[]>([]);

  // 重置密码弹窗
  const [resetPwdVisible, setResetPwdVisible] = useState(false);
  const [resetPwdUser, setResetPwdUser] = useState<SysUser | null>(null);
  const [newPassword, setNewPassword] = useState('');
  const [newPasswordError, setNewPasswordError] = useState('');

  // 下拉选项
  const [deptTree, setDeptTree] = useState<SysDept[]>([]);
  const [roleOptions, setRoleOptions] = useState<SysRole[]>([]);
  const [postOptions, setPostOptions] = useState<SysPost[]>([]);

  // 企微导入弹窗
  const [qywxModalVisible, setQywxModalVisible] = useState(false);
  const [qywxSearchName, setQywxSearchName] = useState('');
  const [qywxUsers, setQywxUsers] = useState<QywxUser[]>([]);
  const [qywxLoading, setQywxLoading] = useState(false);
  const [selectedQywxUser, setSelectedQywxUser] = useState<QywxUser | null>(null);
  const [qywxImported, setQywxImported] = useState(false); // 是否从企微导入

  const clickRef = useRef(0);

  const loadData = async () => {
    setLoading(true);
    try {
      const values = queryForm.getFieldsValue();
      const res = await sysUserApi.list({
        page: pageNum,
        page_size: pageSize,
        ...values,
      });
      setData(res.data.data?.items || []);
      setTotal(res.data.data?.total || 0);
    } catch {
      message.error('加载用户列表失败');
    } finally {
      setLoading(false);
    }
  };

  const loadOptions = async () => {
    try {
      const [deptRes, roleRes, postRes] = await Promise.all([
        sysDeptApi.tree(),
        sysRoleApi.all(),
        sysPostApi.all(),
      ]);
      setDeptTree(deptRes.data.data || []);
      setRoleOptions(roleRes.data.data || []);
      setPostOptions(postRes.data.data || []);
    } catch {
      console.error('加载选项失败');
    }
  };

  useEffect(() => {
    loadData();
    loadOptions();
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
    setEditingUser(null);
    modalForm.resetFields();
    modalForm.setFieldsValue({ sex: '0', status: '1' });
    setQywxImported(false);
    setModalVisible(true);
  };

  const handleEdit = (record: SysUser) => {
    setEditingUser(record);
    modalForm.setFieldsValue({
      ...record,
      roleIds: record.roleIds || [],
      postIds: record.postIds || [],
    });
    setModalVisible(true);
  };

  const handleDelete = async (userId: number) => {
    const now = Date.now();
    if (now - clickRef.current < 1000) return;
    clickRef.current = now;
    try {
      await sysUserApi.delete(userId);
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
      message.warning('请选择要删除的用户');
      return;
    }
    try {
      for (const id of selectedRowKeys) {
        await sysUserApi.delete(id);
      }
      message.success('删除成功');
      setSelectedRowKeys([]);
      loadData();
    } catch {
      message.error('删除失败');
    }
  };

  const handleStatusChange = async (userId: number, status: boolean) => {
    try {
      await sysUserApi.updateStatus(userId, status ? '1' : '2');
      message.success('状态修改成功');
      loadData();
    } catch {
      message.error('状态修改失败');
    }
  };

  const handleSubmit = async () => {
    try {
      const values = await modalForm.validateFields();
      setModalLoading(true);

      // 如果是新用户且设置了密码，需要加密
      if (!editingUser && values.password) {
        values.password = await encryptWithRSA(values.password);
      }

      if (editingUser) {
        await sysUserApi.update({ userId: editingUser.userId, ...values } as SysUserUpdate);
        message.success('修改成功');
      } else {
        await sysUserApi.create(values as SysUserCreate);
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

  // 重置密码
  const handleResetPwd = (record: SysUser) => {
    setResetPwdUser(record);
    setNewPassword('');
    setNewPasswordError('');
    setResetPwdVisible(true);
  };

  const handleResetPwdSubmit = async () => {
    if (!resetPwdUser || !newPassword) {
      message.warning('请输入新密码');
      return;
    }
    if (newPassword.length < 6) {
      message.warning('密码长度不能少于6位');
      return;
    }
    // 不允许纯数字密码
    if (/^\d+$/.test(newPassword)) {
      message.warning('密码不能为纯数字，请包含字母或特殊字符');
      return;
    }
    try {
      // RSA加密密码
      const encryptedPassword = await encryptWithRSA(newPassword);
      await sysUserApi.resetPassword(resetPwdUser.userId, encryptedPassword);
      message.success('密码重置成功');
      setResetPwdVisible(false);
    } catch {
      message.error('密码重置失败');
    }
  };

  // 搜索企微用户
  const handleSearchQywxUsers = async () => {
    if (!qywxSearchName.trim()) {
      message.warning('请输入姓名进行搜索');
      return;
    }
    setQywxLoading(true);
    try {
      const res = await getQywxUsers({ name: qywxSearchName, page: 1, pageSize: 50 });
      if (res.data.code === 0) {
        setQywxUsers(res.data.data?.items || []);
      }
    } catch {
      message.error('查询企微用户失败');
    } finally {
      setQywxLoading(false);
    }
  };

  // 打开企微导入弹窗
  const handleOpenQywxModal = () => {
    setQywxSearchName('');
    setQywxUsers([]);
    setSelectedQywxUser(null);
    setQywxModalVisible(true);
  };

  // 选择企微用户后填充表单
  const handleSelectQywxUser = () => {
    if (!selectedQywxUser) {
      message.warning('请选择一个人员');
      return;
    }
    // 性别转换
    const genderMap: Record<string, string> = { '男': '0', '女': '1' };
    // 密码默认为手机号后6位
    const defaultPassword = selectedQywxUser.mobile?.slice(-6) || '';
    // 填充表单
    modalForm.setFieldsValue({
      nickName: selectedQywxUser.name,
      username: selectedQywxUser.account,
      phone: selectedQywxUser.mobile,
      email: selectedQywxUser.corpEmail,
      deptId: selectedQywxUser.deptId,
      postId: selectedQywxUser.postId,
      sex: genderMap[selectedQywxUser.gender] || '2',
    });
    setQywxImported(true);
    setQywxModalVisible(false);
    // 延迟设置密码，确保字段已渲染
    setTimeout(() => {
      modalForm.setFieldsValue({ password: defaultPassword });
    }, 100);
    message.success('已填充企微用户信息，请确认并选择角色');
  };

  // 转换部门树数据
  const convertDeptTreeData = (items: SysDept[]): any[] => {
    return items.map(item => ({
      value: item.deptId,
      title: item.deptName,
      children: item.children ? convertDeptTreeData(item.children) : undefined,
    }));
  };

  const columns: TableColumnsType<SysUser> = [
    { title: '用户编号', dataIndex: 'userId', width: 80 },
    { title: '用户名称', dataIndex: 'username', width: 120 },
    { title: '用户昵称', dataIndex: 'nickName', width: 120 },
    { title: '手机号码', dataIndex: 'phone', width: 120 },
    { title: '邮箱', dataIndex: 'email', width: 180 },
    { title: '性别', dataIndex: 'sex', width: 60, render: (v: string) => {
      const sexMap: Record<string, string> = { '0': '男', '1': '女', '2': '未知' };
      return sexMap[v] || v;
    }},
    { title: '状态', dataIndex: 'status', width: 80, render: (v: string, record) => (
      <Switch checked={v === '1'} onChange={(checked) => handleStatusChange(record.userId, checked)} />
    )},
    { title: '创建时间', dataIndex: 'createdAt', width: 160, render: (v: string) => v?.replace('T', ' ').slice(0, 19) },
    { title: '操作', key: 'action', width: 200, fixed: 'right', render: (_, record) => (
      <Space size="small">
        <Button type="link" size="small" icon={<Edit2 className="w-4 h-4" />} onClick={() => handleEdit(record)}>编辑</Button>
        <Button type="link" size="small" icon={<Key className="w-4 h-4" />} onClick={() => handleResetPwd(record)}>重置</Button>
        <Popconfirm title="确定要删除该用户吗？" onConfirm={() => handleDelete(record.userId)} okText="确定" cancelText="取消">
          <Button type="link" size="small" danger icon={<Trash2 className="w-4 h-4" />}>删除</Button>
        </Popconfirm>
      </Space>
    )},
  ];

  return (
    <div className="p-4 bg-white rounded-lg">
      <Form form={queryForm} layout="inline" className="mb-4">
        <Form.Item label="用户名称" name="username">
          <Input placeholder="请输入用户名称" onPressEnter={handleQuery} className="w-[180px]" />
        </Form.Item>
        <Form.Item label="手机号码" name="phone">
          <Input placeholder="请输入手机号码" onPressEnter={handleQuery} className="w-[180px]" />
        </Form.Item>
        <Form.Item label="状态" name="status">
          <Select placeholder="请选择状态" allowClear className="w-[120px]">
            <Select.Option value="1">正常</Select.Option>
            <Select.Option value="2">禁用</Select.Option>
          </Select>
        </Form.Item>
        <Form.Item label="部门" name="deptId">
          <TreeSelect
            placeholder="请选择部门"
            allowClear
            treeData={convertDeptTreeData(deptTree)}
            className="w-[200px]"
            dropdownStyle={{ minWidth: 300 }}
            popupMatchSelectWidth={false}
          />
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
        <Popconfirm title="确定要删除选中的用户吗？" onConfirm={handleBatchDelete} okText="确定" cancelText="取消">
          <Button danger icon={<Trash2 className="w-4 h-4" />} disabled={selectedRowKeys.length === 0}>删除</Button>
        </Popconfirm>
      </Space>

      <Table
        columns={columns}
        dataSource={data}
        rowKey="userId"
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
        title={editingUser ? '编辑用户' : '新增用户'}
        open={modalVisible}
        onOk={handleSubmit}
        onCancel={() => setModalVisible(false)}
        confirmLoading={modalLoading}
        okText="确定"
        cancelText="取消"
        width={650}
      >
        <Form form={modalForm} layout="vertical" className="mt-4">
          {!editingUser && (
            <Form.Item>
              <Button type="link" icon={<Users className="w-4 h-4" />} onClick={handleOpenQywxModal}>从企微导入</Button>
            </Form.Item>
          )}
          <div className="grid grid-cols-2 gap-4">
            <Form.Item label="用户昵称" name="nickName" rules={[{ required: true, message: '请输入用户昵称' }]}>
              <Input placeholder="请输入用户昵称" />
            </Form.Item>
            <Form.Item label="用户名称" name="username" rules={[{ required: true, message: '请输入用户名称' }]}>
              <Input placeholder="请输入用户名称" disabled={!!editingUser} />
            </Form.Item>
            {!editingUser && (
              <Form.Item label="密码" name="password" rules={[{ required: true, message: '请输入密码' }]}>
                <Input.Password placeholder="请输入密码" disabled={qywxImported} />
                {qywxImported && <span className="text-red-500 text-xs">默认密码为手机号后6位，请及时修改</span>}
              </Form.Item>
            )}
            <Form.Item label="归属部门" name="deptId">
              <TreeSelect
                placeholder="请选择归属部门"
                treeData={convertDeptTreeData(deptTree)}
                dropdownStyle={{ minWidth: 300 }}
                popupMatchSelectWidth={false}
              />
            </Form.Item>
            <Form.Item label="手机号码" name="phone">
              <Input placeholder="请输入手机号码" />
            </Form.Item>
            <Form.Item label="邮箱" name="email">
              <Input placeholder="请输入邮箱" />
            </Form.Item>
            <Form.Item label="性别" name="sex">
              <Radio.Group>
                <Radio value="0">男</Radio>
                <Radio value="1">女</Radio>
                <Radio value="2">未知</Radio>
              </Radio.Group>
            </Form.Item>
            <Form.Item label="状态" name="status">
              <Radio.Group>
                <Radio value="1">正常</Radio>
                <Radio value="2">禁用</Radio>
              </Radio.Group>
            </Form.Item>
            <Form.Item label="岗位" name="postId">
              <Select
                placeholder="请选择岗位"
                allowClear
                showSearch
                filterOption={(input, option) =>
                  (option?.children as string)?.toLowerCase().includes(input.toLowerCase())
                }
                popupMatchSelectWidth={false}
              >
                {postOptions.map(post => (
                  <Select.Option key={post.postId} value={post.postId}>{post.postName}</Select.Option>
                ))}
              </Select>
            </Form.Item>
            <Form.Item label="角色" name="roleId">
              <Select placeholder="请选择角色" allowClear popupMatchSelectWidth={false}>
                {roleOptions.map(role => (
                  <Select.Option key={role.roleId} value={role.roleId}>{role.roleName}</Select.Option>
                ))}
              </Select>
            </Form.Item>
          </div>
          <Form.Item label="备注" name="remark">
            <Input.TextArea rows={2} placeholder="请输入备注" />
          </Form.Item>
        </Form>
      </Modal>

      {/* 重置密码弹窗 */}
      <Modal
        title="重置密码"
        open={resetPwdVisible}
        onOk={handleResetPwdSubmit}
        onCancel={() => setResetPwdVisible(false)}
        okText="确定"
        cancelText="取消"
        width={400}
      >
        <div className="mt-4">
          <div className="mb-4">
            <span className="text-gray-500">用户名称：</span>
            <span>{resetPwdUser?.username}</span>
          </div>
          <Form.Item label="新密码" help={newPasswordError} validateStatus={newPasswordError ? 'error' : undefined}>
            <Input.Password
              placeholder="请输入新密码"
              value={newPassword}
              onChange={e => {
                setNewPassword(e.target.value);
                setNewPasswordError('');
              }}
              onBlur={() => {
                if (newPassword && /^\d+$/.test(newPassword)) {
                  setNewPasswordError('密码不能为纯数字');
                }
              }}
            />
          </Form.Item>
        </div>
      </Modal>

      {/* 企微导入弹窗 */}
      <Modal
        title="从企微导入"
        open={qywxModalVisible}
        onOk={handleSelectQywxUser}
        onCancel={() => setQywxModalVisible(false)}
        okText="确定"
        cancelText="取消"
        width={800}
      >
        <div className="mt-4">
          <div className="flex gap-2 mb-4">
            <Input
              placeholder="请输入姓名搜索"
              value={qywxSearchName}
              onChange={e => setQywxSearchName(e.target.value)}
              onPressEnter={handleSearchQywxUsers}
              className="w-[200px]"
            />
            <Button type="primary" icon={<Search className="w-4 h-4" />} onClick={handleSearchQywxUsers} loading={qywxLoading}>搜索</Button>
          </div>
          <Table
            columns={[
              { title: '姓名', dataIndex: 'name', width: 100 },
              { title: '账号', dataIndex: 'account', width: 100 },
              { title: '手机号', dataIndex: 'mobile', width: 120 },
              { title: '邮箱', dataIndex: 'corpEmail', width: 180 },
              { title: '部门', dataIndex: 'deptName', width: 140 },
              { title: '岗位', dataIndex: 'postName', width: 100 },
            ]}
            dataSource={qywxUsers}
            rowKey="id"
            loading={qywxLoading}
            size="small"
            pagination={false}
            rowSelection={{
              type: 'radio',
              selectedRowKeys: selectedQywxUser ? [selectedQywxUser.id] : [],
              onChange: (_, selectedRows) => setSelectedQywxUser(selectedRows[0] as QywxUser),
            }}
            onRow={(record) => ({
              onClick: () => setSelectedQywxUser(record as QywxUser),
            })}
            scroll={{ y: 300 }}
          />
        </div>
      </Modal>
    </div>
  );
};

export default SysUserManagement;