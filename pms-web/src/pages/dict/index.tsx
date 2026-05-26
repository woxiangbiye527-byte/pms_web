import React, { useState, useEffect, useRef } from 'react';
import { Form, Input, Select, Button, Space, Table, Modal, message, Popconfirm, InputNumber, Tabs } from 'antd';
import { Search, RotateCcw, Plus, Edit2, Trash2 } from 'lucide-react';
import type { TableColumnsType } from 'antd';
import { dictApi } from '@/api/dictApi';
import type { SysDictType, SysDictData, SysDictTypeCreate, SysDictDataCreate } from '@/types/dict';

const DictManagement: React.FC = () => {
  const [queryForm] = Form.useForm();
  const [typeModalForm] = Form.useForm();
  const [dataModalForm] = Form.useForm();

  // 字典类型列表
  const [typeLoading, setTypeLoading] = useState(false);
  const [typeData, setTypeData] = useState<SysDictType[]>([]);
  const [filteredTypeData, setFilteredTypeData] = useState<SysDictType[]>([]);

  // 字典数据列表
  const [dataLoading, setDataLoading] = useState(false);
  const [dictData, setDictData] = useState<SysDictData[]>([]);
  const [currentDictType, setCurrentDictType] = useState<string>('');

  // 弹窗状态
  const [typeModalVisible, setTypeModalVisible] = useState(false);
  const [dataModalVisible, setDataModalVisible] = useState(false);
  const [modalLoading, setModalLoading] = useState(false);
  const [editingType, setEditingType] = useState<SysDictType | null>(null);
  const [editingData, setEditingData] = useState<SysDictData | null>(null);

  const [selectedTypeKeys, setSelectedTypeKeys] = useState<number[]>([]);
  const [selectedDataKeys, setSelectedDataKeys] = useState<number[]>([]);

  const clickRef = useRef(0);
  const [activeTab, setActiveTab] = useState('type');

  // 加载字典类型列表
  const loadTypeData = async () => {
    setTypeLoading(true);
    try {
      const res = await dictApi.typeAll();
      const list = res.data.data || [];
      setTypeData(list);
      // 前端过滤
      const values = queryForm.getFieldsValue();
      let filtered = list;
      if (values.dictName) {
        filtered = filtered.filter(item => item.dictName?.includes(values.dictName));
      }
      if (values.status !== undefined && values.status !== null) {
        filtered = filtered.filter(item => item.status === values.status);
      }
      setFilteredTypeData(filtered);
    } catch {
      message.error('加载字典类型失败');
    } finally {
      setTypeLoading(false);
    }
  };

  // 加载字典数据列表
  const loadDataData = async (dictType: string) => {
    if (!dictType) { setDictData([]); return; }
    setDataLoading(true);
    try {
      const res = await dictApi.dataByType(dictType);
      setDictData(res.data.data || []);
    } catch {
      message.error('加载字典数据失败');
    } finally {
      setDataLoading(false);
    }
  };

  useEffect(() => { loadTypeData(); }, []);
  useEffect(() => { if (currentDictType) loadDataData(currentDictType); }, [currentDictType]);

  // 字典类型操作
  const handleTypeQuery = () => {
    const values = queryForm.getFieldsValue();
    let filtered = typeData;
    if (values.dictName) {
      filtered = filtered.filter(item => item.dictName?.includes(values.dictName));
    }
    if (values.status !== undefined && values.status !== null) {
      filtered = filtered.filter(item => item.status === values.status);
    }
    setFilteredTypeData(filtered);
  };
  const handleTypeReset = () => { queryForm.resetFields(); setFilteredTypeData(typeData); };
  const handleTypeAdd = () => { setEditingType(null); typeModalForm.resetFields(); typeModalForm.setFieldsValue({ status: 2 }); setTypeModalVisible(true); };
  const handleTypeEdit = (record: SysDictType) => { setEditingType(record); typeModalForm.setFieldsValue(record); setTypeModalVisible(true); };
  const handleTypeDelete = async (id: number) => {
    const now = Date.now();
    if (now - clickRef.current < 1000) return;
    clickRef.current = now;
    try { await dictApi.typeDelete(id); message.success('删除成功'); loadTypeData(); } catch { message.error('删除失败'); }
  };
  const handleTypeBatchDelete = async () => {
    const now = Date.now();
    if (now - clickRef.current < 1000) return;
    clickRef.current = now;
    if (selectedTypeKeys.length === 0) { message.warning('请选择要删除的字典类型'); return; }
    try {
      for (const id of selectedTypeKeys) {
        await dictApi.typeDelete(id);
      }
      message.success('删除成功');
      setSelectedTypeKeys([]);
      loadTypeData();
    } catch { message.error('删除失败'); }
  };

  // 字典数据操作
  const handleDataQuery = () => { loadDataData(currentDictType); };
  const handleDataReset = () => { loadDataData(currentDictType); };
  const handleDataAdd = () => {
    if (!currentDictType) { message.warning('请先选择字典类型'); return; }
    setEditingData(null);
    dataModalForm.resetFields();
    dataModalForm.setFieldsValue({ dictType: currentDictType, status: 2, isDefault: 'N', dictSort: 0 });
    setDataModalVisible(true);
  };
  const handleDataEdit = (record: SysDictData) => { setEditingData(record); dataModalForm.setFieldsValue(record); setDataModalVisible(true); };
  const handleDataDelete = async (id: number) => {
    const now = Date.now();
    if (now - clickRef.current < 1000) return;
    clickRef.current = now;
    try { await dictApi.dataDelete(id); message.success('删除成功'); loadDataData(currentDictType); } catch { message.error('删除失败'); }
  };

  // 提交字典类型
  const handleTypeSubmit = async () => {
    try {
      const values = await typeModalForm.validateFields();
      setModalLoading(true);
      if (editingType) {
        await dictApi.typeUpdate({ id: editingType.dictId, ...values });
        message.success('修改成功');
      } else {
        await dictApi.typeCreate(values as SysDictTypeCreate);
        message.success('新增成功');
      }
      setTypeModalVisible(false);
      loadTypeData();
    } catch { message.error('操作失败'); }
    finally { setModalLoading(false); }
  };

  // 提交字典数据
  const handleDataSubmit = async () => {
    try {
      const values = await dataModalForm.validateFields();
      setModalLoading(true);
      if (editingData) {
        await dictApi.dataUpdate({ id: editingData.dictCode, ...values });
        message.success('修改成功');
      } else {
        await dictApi.dataCreate(values as SysDictDataCreate);
        message.success('新增成功');
      }
      setDataModalVisible(false);
      loadDataData(currentDictType);
    } catch { message.error('操作失败'); }
    finally { setModalLoading(false); }
  };

  // 点击字典类型行，切换到数据Tab并加载对应数据
  const handleTypeRowClick = (record: SysDictType) => {
    setCurrentDictType(record.dictType);
    setActiveTab('data');
  };

  // 字典类型表格列
  const typeColumns: TableColumnsType<SysDictType> = [
    { title: '字典主键', dataIndex: 'dictId', width: 80 },
    { title: '字典名称', dataIndex: 'dictName', width: 150 },
    { title: '字典类型', dataIndex: 'dictType', width: 150 },
    { title: '状态', dataIndex: 'status', width: 80, render: (v: number) => (
      <span className={v === 2 ? 'text-green-600' : 'text-red-600'}>{v === 2 ? '正常' : '停用'}</span>
    )},
    { title: '备注', dataIndex: 'remark', width: 150, ellipsis: true },
    { title: '创建时间', dataIndex: 'createdAt', width: 160, render: (v: string) => v?.replace('T', ' ').slice(0, 19) },
    { title: '操作', key: 'action', width: 180, fixed: 'right', render: (_, record) => (
      <Space size="small">
        <Button type="link" size="small" onClick={() => handleTypeRowClick(record)}>数据</Button>
        <Button type="link" size="small" icon={<Edit2 className="w-4 h-4" />} onClick={() => handleTypeEdit(record)}>编辑</Button>
        <Popconfirm title="确定要删除该字典类型吗？" onConfirm={() => handleTypeDelete(record.dictId)} okText="确定" cancelText="取消">
          <Button type="link" size="small" danger icon={<Trash2 className="w-4 h-4" />}>删除</Button>
        </Popconfirm>
      </Space>
    )},
  ];

  // 字典数据表格列
  const dataColumns: TableColumnsType<SysDictData> = [
    { title: '字典编码', dataIndex: 'dictCode', width: 80 },
    { title: '字典标签', dataIndex: 'dictLabel', width: 120 },
    { title: '字典键值', dataIndex: 'dictValue', width: 100 },
    { title: '字典排序', dataIndex: 'dictSort', width: 80 },
    { title: '样式属性', dataIndex: 'cssClass', width: 100 },
    { title: '表格回显', dataIndex: 'listClass', width: 100 },
    { title: '是否默认', dataIndex: 'isDefault', width: 80, render: (v: string) => (
      <span className={v === 'Y' ? 'text-blue-600' : 'text-gray-600'}>{v === 'Y' ? '是' : '否'}</span>
    )},
    { title: '状态', dataIndex: 'status', width: 80, render: (v: number) => (
      <span className={v === 2 ? 'text-green-600' : 'text-red-600'}>{v === 2 ? '正常' : '停用'}</span>
    )},
    { title: '备注', dataIndex: 'remark', width: 100, ellipsis: true },
    { title: '操作', key: 'action', width: 120, fixed: 'right', render: (_, record) => (
      <Space size="small">
        <Button type="link" size="small" icon={<Edit2 className="w-4 h-4" />} onClick={() => handleDataEdit(record)}>编辑</Button>
        <Popconfirm title="确定要删除该字典数据吗？" onConfirm={() => handleDataDelete(record.dictCode)} okText="确定" cancelText="取消">
          <Button type="link" size="small" danger icon={<Trash2 className="w-4 h-4" />}>删除</Button>
        </Popconfirm>
      </Space>
    )},
  ];

  return (
    <div className="p-4 bg-white rounded-lg">
      <Tabs activeKey={activeTab} onChange={setActiveTab} items={[
        {
          key: 'type',
          label: '字典类型',
          children: (
            <>
              <Form form={queryForm} layout="inline" className="mb-4">
                <Form.Item label="字典名称" name="dictName">
                  <Input placeholder="请输入字典名称" onPressEnter={handleTypeQuery} className="w-[180px]" />
                </Form.Item>
                <Form.Item label="状态" name="status">
                  <Select placeholder="请选择状态" allowClear className="w-[120px]">
                    <Select.Option value={2}>正常</Select.Option>
                    <Select.Option value={1}>停用</Select.Option>
                  </Select>
                </Form.Item>
                <Form.Item>
                  <Space>
                    <Button type="primary" icon={<Search className="w-4 h-4" />} onClick={handleTypeQuery}>搜索</Button>
                    <Button icon={<RotateCcw className="w-4 h-4" />} onClick={handleTypeReset}>重置</Button>
                  </Space>
                </Form.Item>
              </Form>
              <Space className="mb-4">
                <Button type="primary" icon={<Plus className="w-4 h-4" />} onClick={handleTypeAdd}>新增</Button>
                <Popconfirm title="确定要删除选中的字典类型吗？" onConfirm={handleTypeBatchDelete} okText="确定" cancelText="取消">
                  <Button danger icon={<Trash2 className="w-4 h-4" />} disabled={selectedTypeKeys.length === 0}>删除</Button>
                </Popconfirm>
              </Space>
              <Table
                columns={typeColumns}
                dataSource={filteredTypeData}
                rowKey="dictId"
                loading={typeLoading}
                scroll={{ x: 'max-content' }}
                rowSelection={{ selectedRowKeys: selectedTypeKeys, onChange: (keys) => setSelectedTypeKeys(keys as number[]) }}
                onRow={(record) => ({ onDoubleClick: () => handleTypeRowClick(record) })}
                pagination={{ showSizeChanger: true, showQuickJumper: true, showTotal: (t) => `共 ${t} 条` }}
              />
            </>
          ),
        },
        {
          key: 'data',
          label: `字典数据 ${currentDictType ? `(${currentDictType})` : ''}`,
          children: (
            <>
              {!currentDictType && <div className="mb-4 text-gray-500">请先在"字典类型"中选择一个字典类型</div>}
              <Space className="mb-4">
                <Button type="primary" icon={<Plus className="w-4 h-4" />} onClick={handleDataAdd} disabled={!currentDictType}>新增</Button>
              </Space>
              <Table
                columns={dataColumns}
                dataSource={dictData}
                rowKey="dictCode"
                loading={dataLoading}
                scroll={{ x: 'max-content' }}
                rowSelection={{ selectedRowKeys: selectedDataKeys, onChange: (keys) => setSelectedDataKeys(keys as number[]) }}
                pagination={{ showSizeChanger: true, showQuickJumper: true, showTotal: (t) => `共 ${t} 条` }}
              />
            </>
          ),
        },
      ]} />

      {/* 字典类型弹窗 */}
      <Modal title={editingType ? '编辑字典类型' : '新增字典类型'} open={typeModalVisible} onOk={handleTypeSubmit} onCancel={() => setTypeModalVisible(false)} confirmLoading={modalLoading} okText="确定" cancelText="取消" width={500}>
        <Form form={typeModalForm} layout="vertical" className="mt-4">
          <Form.Item label="字典名称" name="dictName" rules={[{ required: true, message: '请输入字典名称' }]}>
            <Input placeholder="请输入字典名称" />
          </Form.Item>
          <Form.Item label="字典类型" name="dictType" rules={[{ required: true, message: '请输入字典类型' }]}>
            <Input placeholder="请输入字典类型" disabled={!!editingType} />
          </Form.Item>
          <Form.Item label="状态" name="status" rules={[{ required: true }]}>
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

      {/* 字典数据弹窗 */}
      <Modal title={editingData ? '编辑字典数据' : '新增字典数据'} open={dataModalVisible} onOk={handleDataSubmit} onCancel={() => setDataModalVisible(false)} confirmLoading={modalLoading} okText="确定" cancelText="取消" width={700}>
        <Form form={dataModalForm} layout="vertical" className="mt-4">
          <div className="grid grid-cols-2 gap-x-4">
            <Form.Item label="字典类型" name="dictType">
              <Input disabled />
            </Form.Item>
            <Form.Item label="字典排序" name="dictSort" rules={[{ required: true }]}>
              <InputNumber placeholder="请输入排序" min={0} className="w-full" />
            </Form.Item>
            <Form.Item label="字典标签" name="dictLabel" rules={[{ required: true, message: '请输入字典标签' }]}>
              <Input placeholder="请输入字典标签" />
            </Form.Item>
            <Form.Item label="字典键值" name="dictValue" rules={[{ required: true, message: '请输入字典键值' }]}>
              <Input placeholder="请输入字典键值" />
            </Form.Item>
            <Form.Item label="样式属性" name="cssClass">
              <Input placeholder="请输入样式属性" />
            </Form.Item>
            <Form.Item label="表格回显样式" name="listClass">
              <Select placeholder="请选择" allowClear>
                <Select.Option value="default">默认</Select.Option>
                <Select.Option value="primary">主要</Select.Option>
                <Select.Option value="success">成功</Select.Option>
                <Select.Option value="info">信息</Select.Option>
                <Select.Option value="warning">警告</Select.Option>
                <Select.Option value="danger">危险</Select.Option>
              </Select>
            </Form.Item>
            <Form.Item label="是否默认" name="isDefault">
              <Select placeholder="请选择">
                <Select.Option value="Y">是</Select.Option>
                <Select.Option value="N">否</Select.Option>
              </Select>
            </Form.Item>
            <Form.Item label="状态" name="status" rules={[{ required: true }]}>
              <Select placeholder="请选择状态">
                <Select.Option value={2}>正常</Select.Option>
                <Select.Option value={1}>停用</Select.Option>
              </Select>
            </Form.Item>
          </div>
          <Form.Item label="备注" name="remark">
            <Input.TextArea rows={2} placeholder="请输入备注" />
          </Form.Item>
        </Form>
      </Modal>
    </div>
  );
};

export default DictManagement;