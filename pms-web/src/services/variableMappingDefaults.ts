import type { ConfigItem } from '@/types';

type VariableMappingSeed = {
  key: string;
  label: string;
  category: 'basic' | 'result';
  source: 'manual' | 'metric' | 'target' | 'score' | 'oa' | 'rule_result' | 'system_config';
};

const SEEDS: VariableMappingSeed[] = [
  { key: 'post', label: '岗位', category: 'basic', source: 'system_config' },
  { key: 'group', label: '组别', category: 'basic', source: 'system_config' },
  { key: 'actual_sales', label: '实际销售额', category: 'basic', source: 'metric' },
  { key: 'target_sales', label: '销售目标', category: 'basic', source: 'target' },
  { key: 'actual_margin', label: '实际毛利额', category: 'basic', source: 'metric' },
  { key: 'target_margin', label: '毛利额目标', category: 'basic', source: 'target' },
  { key: 'actual_ab_product_sales', label: 'AB品实际销售额', category: 'basic', source: 'metric' },
  { key: 'target_ab_product_sales', label: 'AB品销售目标', category: 'basic', source: 'target' },
  { key: 'actual_x_product_sales', label: '新工业X品实际销售额', category: 'basic', source: 'metric' },
  { key: 'target_x_product_sales', label: '新工业X品销售目标', category: 'basic', source: 'target' },
  { key: 'org_management_score', label: '组织管理评分', category: 'basic', source: 'score' },
  { key: 'supervisor_score', label: '上级主管评分', category: 'basic', source: 'score' },
  { key: 'functional_assessment_period', label: '职能考核年月', category: 'basic', source: 'oa' },
  { key: 'functional_employee_name', label: '职能被考核人', category: 'basic', source: 'oa' },
  { key: 'functional_employee_no', label: '职能工号', category: 'basic', source: 'oa' },
  { key: 'functional_oa_user_id', label: '职能OA用户ID', category: 'basic', source: 'oa' },
  { key: 'functional_department', label: '职能部门', category: 'basic', source: 'oa' },
  { key: 'functional_position', label: '职能岗位', category: 'basic', source: 'oa' },
  { key: 'functional_oa_process_no', label: '职能OA流程编号', category: 'basic', source: 'oa' },
  { key: 'functional_process_status', label: '职能流程状态', category: 'basic', source: 'oa' },
  { key: 'functional_approved_at', label: '职能审批完成时间', category: 'basic', source: 'oa' },
  { key: 'functional_performance_base', label: '职能绩效基数', category: 'basic', source: 'system_config' },
  { key: 'functional_final_score', label: '职能最终考核得分', category: 'basic', source: 'score' },
  { key: 'functional_subtotal_score', label: '职能考核得分小计', category: 'basic', source: 'oa' },
  { key: 'functional_dynamic_score', label: '职能动态指标得分', category: 'basic', source: 'oa' },
  { key: 'functional_manager_score', label: '职能主管评分', category: 'basic', source: 'oa' },
  { key: 'functional_bonus_score', label: '职能加分项', category: 'basic', source: 'oa' },
  { key: 'functional_deduction_score', label: '职能减分项', category: 'basic', source: 'oa' },
  { key: 'functional_peer_score', label: '职能互评分', category: 'basic', source: 'oa' },
  { key: 'functional_veto_result', label: '职能一票否决结果', category: 'basic', source: 'oa' },
  { key: 'functional_synced_at', label: '职能同步时间', category: 'basic', source: 'oa' },
  { key: 'functional_data_status', label: '职能数据状态', category: 'basic', source: 'oa' },
  { key: 'attendance_days', label: '出勤天数', category: 'basic', source: 'manual' },
  { key: 'late_penalty_amount', label: '迟到扣款', category: 'basic', source: 'manual' },
  { key: 'missed_punch_penalty_amount', label: '漏卡扣款', category: 'basic', source: 'manual' },
  { key: 'responsibility_margin_rate', label: '责任利润率', category: 'basic', source: 'system_config' },
  { key: 'all_commission', label: '全部提成金额', category: 'basic', source: 'metric' },
  { key: 'sales_weight', label: '销售额权重', category: 'result', source: 'rule_result' },
  { key: 'gross_profit_weight', label: '毛利权重', category: 'result', source: 'rule_result' },
  { key: 'ab_product_weight', label: 'AB品权重', category: 'result', source: 'rule_result' },
  { key: 'x_product_weight', label: '新工业X品权重', category: 'result', source: 'rule_result' },
  { key: 'org_management_weight', label: '组织管理权重', category: 'result', source: 'rule_result' },
  { key: 'supervisor_weight', label: '上级主管评分权重', category: 'result', source: 'rule_result' },
  { key: 'sales_achieve_rate', label: '销售额达成率', category: 'result', source: 'rule_result' },
  { key: 'margin_amount_rate', label: '毛利额达成率', category: 'result', source: 'rule_result' },
  { key: 'ab_product_achieve_rate', label: 'AB品达成率', category: 'result', source: 'rule_result' },
  { key: 'x_product_achieve_rate', label: '新工业X品达成率', category: 'result', source: 'rule_result' },
  { key: 'excess_margin', label: '超额毛利额', category: 'result', source: 'rule_result' },
  { key: 'excess_margin_commission', label: '超额毛利提成', category: 'result', source: 'rule_result' },
  { key: 'total_commission', label: '提成合计', category: 'result', source: 'rule_result' },
  { key: 'performance_score', label: '绩效总分', category: 'result', source: 'rule_result' },
  { key: 'functional_performance_amount', label: '职能绩效金额', category: 'result', source: 'rule_result' },
];

export const DEFAULT_VARIABLE_MAPPINGS: ConfigItem[] = SEEDS.map((seed, index) => ({
  id: `vm_seed_${index + 1}`,
  metricId: seed.key,
  type: 'variable_mapping',
  period: 'GLOBAL',
  value: 0,
  status: 'approved',
  extraParams: {
    configName: seed.label,
    label: seed.label,
    category: seed.category,
    source: seed.source,
    isPreset: true,
  },
}));

export const mergeDefaultVariableMappings = (configs: ConfigItem[]) => {
  const existingKeys = new Set(
    configs.filter(item => item.type === 'variable_mapping').map(item => item.metricId),
  );
  return [
    ...configs,
    ...DEFAULT_VARIABLE_MAPPINGS.filter(item => !existingKeys.has(item.metricId)),
  ];
};
