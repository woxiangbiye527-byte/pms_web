import { MonthlyReport, PayslipItem, CalculationTrace, CalculationTraceStep } from '../types';

/**
 * 创建演示用的计算追踪数据
 */
const createDemoTrace = (): CalculationTrace => {
  return {
    steps: [
      {
        nodeId: 'step1',
        nodeName: '输入数据准备',
        logicDescription: '初始化基本参数',
        inputValue: { salesAmount: 100000, target: 80000 },
        outputValue: { salesAmount: 100000, target: 80000, achievementRate: 1.25 },
      },
      {
        nodeId: 'step2',
        nodeName: '业绩达成率计算',
        logicDescription: '计算销售额达成率',
        inputValue: { salesAmount: 100000, target: 80000 },
        outputValue: { achievementRate: 1.25, bonusRate: 0.05 },
      },
      {
        nodeId: 'step3',
        nodeName: '奖金计算',
        logicDescription: '根据达成率计算奖金',
        inputValue: { achievementRate: 1.25, bonusRate: 0.05 },
        outputValue: { bonus: 6250 },
      },
      {
        nodeId: 'step4',
        nodeName: '绩效评分',
        logicDescription: '综合评分计算',
        inputValue: { bonus: 6250 },
        outputValue: { score: 95.5, level: 'A' },
      },
    ],
  };
};

/**
 * 创建演示用的薪资项数据
 */
const createDemoPayslipItems = (): PayslipItem[] => {
  return [
    {
      label: '基本工资',
      category: '基础薪酬',
      value: 8000,
      isDeduction: false,
      trace: createDemoTrace(),
    },
    {
      label: '销售提成',
      category: '业绩奖励',
      value: 5000,
      isDeduction: false,
      trace: createDemoTrace(),
    },
    {
      label: '绩效奖金',
      category: '绩效奖励',
      value: 3000,
      isDeduction: false,
      trace: createDemoTrace(),
    },
    {
      label: '社保扣除',
      category: '法定扣除',
      value: 1200,
      isDeduction: true,
      trace: createDemoTrace(),
    },
    {
      label: '个人所得税',
      category: '法定扣除',
      value: 800,
      isDeduction: true,
      trace: createDemoTrace(),
    },
  ];
};

/**
 * 生成演示用的月度报告数据
 */
export const generateDemoReports = (): MonthlyReport[] => {
  const demoUsers = [
    { id: 'user1', name: '张三', department: '销售部', role: '销售经理' },
    { id: 'user2', name: '李四', department: '销售部', role: '销售专员' },
    { id: 'user3', name: '王五', department: '市场部', role: '市场经理' },
    { id: 'user4', name: '赵六', department: '技术部', role: '高级工程师' },
  ];

  const periods = ['2024-12', '2025-01', '2025-02'];

  const reports: MonthlyReport[] = [];

  for (const period of periods) {
    for (const user of demoUsers) {
      reports.push({
        period,
        userId: user.id,
        userName: user.name,
        department: user.department,
        role: user.role,
        totalCommission: Math.floor(Math.random() * 10000) + 5000, // 5000-15000
        salesAchievementRate: parseFloat((Math.random() * 0.5 + 0.8).toFixed(2)), // 0.8-1.3
        items: createDemoPayslipItems(),
        status: 'FINAL',
        createdAt: new Date().toISOString(),
      });
    }
  }

  return reports;
};