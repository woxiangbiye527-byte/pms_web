import { RuleEngineGraph, RENode } from '../types';

/**
 * 创建演示用的规则引擎图
 */
export const createDemoRuleGraph = (): RuleEngineGraph => {
  const nodes: RENode[] = [
    {
      id: 'node1',
      type: 'request',
      position: { x: 100, y: 100 },
      width: 200,
      height: 100,
      label: '输入数据',
      config: {},
    },
    {
      id: 'node2',
      type: 'expression',
      position: { x: 400, y: 100 },
      width: 200,
      height: 150,
      label: '业绩达成率计算',
      config: {
        rows: [
          { key: 'salesAmount', label: '销售额', expression: '100000' },
          { key: 'target', label: '目标额', expression: '80000' },
          { key: 'achievementRate', label: '达成率', expression: 'salesAmount / target' },
        ]
      },
    },
    {
      id: 'node3',
      type: 'expression',
      position: { x: 400, y: 280 },
      width: 200,
      height: 150,
      label: '奖金计算',
      config: {
        rows: [
          { key: 'bonusRate', label: '奖金比例', expression: '0.05' },
          { key: 'bonus', label: '奖金', expression: 'achievementRate > 1.2 ? salesAmount * bonusRate * 1.2 : salesAmount * bonusRate' },
          { key: 'finalBonus', label: '最终奖金', expression: 'Math.min(bonus, 10000)' },
        ]
      },
    },
    {
      id: 'node4',
      type: 'expression',
      position: { x: 400, y: 460 },
      width: 200,
      height: 150,
      label: '绩效评分',
      config: {
        rows: [
          { key: 'baseScore', label: '基础分数', expression: '80' },
          { key: 'achievementBonus', label: '达成奖励', expression: 'achievementRate > 1 ? 10 : 0' },
          { key: 'finalScore', label: '最终得分', expression: 'baseScore + achievementBonus' },
          { key: 'finalCommission', label: '最终提成', expression: 'finalBonus' },
        ]
      },
    }
  ];

  const edges = [
    { id: 'edge1', sourceNodeId: 'node1', targetNodeId: 'node2' },
    { id: 'edge2', sourceNodeId: 'node2', targetNodeId: 'node3' },
    { id: 'edge3', sourceNodeId: 'node3', targetNodeId: 'node4' },
  ];

  return {
    id: 'demo-perf-graph',
    name: '绩效计算演示规则',
    description: '演示用的绩效计算规则图',
    nodes,
    edges,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
};