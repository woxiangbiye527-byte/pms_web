import {
    RENode, REEdge, RuleEngineGraph, RENodeType, REPort,
    DecisionTableConfig, DTColumn, DTRow,
    ExpressionConfig, ExpressionRow,
    SwitchConfig, SwitchCondition
} from '@/types';

const genId = () => `n_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;

// ── GoRules JSON 类型声明 ──────────────────────────────
interface GoRulesNode {
    id: string;
    type: 'inputNode' | 'decisionTableNode' | 'expressionNode' | 'switchNode' | 'functionNode';
    name: string;
    position: { x: number; y: number };
    content: any;
}

interface GoRulesEdge {
    id: string;
    sourceId: string;
    targetId: string;
    sourceHandle?: string;
    type: string;
}

interface GoRulesDocument {
    contentType: string;
    nodes: GoRulesNode[];
    edges: GoRulesEdge[];
}

// ── 类型映射 ──────────────────────────────────────────
const mapNodeType = (grType: string): RENodeType => {
    switch (grType) {
        case 'inputNode': return 'request';
        case 'decisionTableNode': return 'decisionTable';
        case 'expressionNode': return 'expression';
        case 'switchNode': return 'switch';
        case 'functionNode': return 'function';
        default: return 'expression';
    }
};

// ── 转换决策表 ────────────────────────────────────────
const convertDecisionTable = (content: any): DecisionTableConfig => {
    const columns: DTColumn[] = [];
    const inputDefs: { id: string; field: string; name: string }[] = Array.isArray(content?.inputs) ? content.inputs : [];
    const outputDefs: { id: string; field: string; name: string }[] = Array.isArray(content?.outputs) ? content.outputs : [];

    // 构建列映射 —— GoRules 的 input/output 每个都有 id, name, field
    inputDefs.forEach(inp => {
        columns.push({
            id: genId(),
            field: (inp.field || '').replace(/\n/g, '').trim(),
            fieldType: inp.name || 'Input',
            kind: 'input',
        });
    });
    outputDefs.forEach(out => {
        columns.push({
            id: genId(),
            field: (out.field || '').replace(/\n/g, '').trim(),
            fieldType: out.name || 'Output',
            kind: 'output',
        });
    });

    // 构建 ID → 列索引的映射
    const colIdMap = new Map<string, string>();
    inputDefs.forEach((inp, i) => colIdMap.set(inp.id, columns[i].id));
    outputDefs.forEach((out, i) => colIdMap.set(out.id, columns[inputDefs.length + i].id));

    // 转换行
    const rows: DTRow[] = (Array.isArray(content?.rules) ? content.rules : []).map((rule: any) => {
        const cells: Record<string, string> = {};
        for (const [key, value] of Object.entries(rule)) {
            if (key === '_id') continue;
            const mappedColId = colIdMap.get(key);
            if (mappedColId) {
                cells[mappedColId] = String(value || '');
            }
        }
        return { id: genId(), cells };
    });

    return { columns, rows };
};

// ── 转换表达式 ────────────────────────────────────────
const convertExpression = (content: any): ExpressionConfig => {
    const expressions: { id: string; key: string; value: string }[] = Array.isArray(content?.expressions) ? content.expressions : [];
    const rows: ExpressionRow[] = expressions.map(expr => ({
        id: genId(),
        key: expr.key || '',
        expression: expr.value || '',
    }));
    return { rows };
};

// ── 转换 Switch ──────────────────────────────────────
const convertSwitch = (content: any): { config: SwitchConfig; ports: REPort[] } => {
    const statements: { id: string; condition: string; isDefault?: boolean }[] = Array.isArray(content?.statements) ? content.statements : [];
    const conditions: SwitchCondition[] = statements.map(stmt => ({
        id: genId(),
        expression: stmt.condition || '',
    }));
    const ports: REPort[] = conditions.map((_, i) => ({
        id: `cond_${i}`,
        label: 'If',
    }));
    return {
        config: { conditions, hitPolicy: content.hitPolicy || 'first' },
        ports,
    };
};

// ── 主入口：解析 GoRules JSON 并返回 RuleEngineGraph ──
export function importGoRulesJson(jsonStr: string): RuleEngineGraph {
    const doc: GoRulesDocument = JSON.parse(jsonStr);
    const docNodes: GoRulesNode[] = Array.isArray(doc?.nodes) ? doc.nodes : [];
    const docEdges: GoRulesEdge[] = Array.isArray(doc?.edges) ? doc.edges : [];

    // 生成一个动态的图谱名称，如果原JSON有特定名称则使用它，否则使用通用名称
    let graphName = '导入的规则图';
    if (docNodes.length > 0) {
        // 尝试从节点名称推断图谱名称
        const firstNode = docNodes[0];
        if (firstNode && firstNode.name) {
            graphName = firstNode.name;
        }
    }

    // 1. GoRules nodeId → 本系统 nodeId 的映射
    const idMap = new Map<string, string>();
    // GoRules switchNode 的 statement.id → portIndex 映射
    const switchHandleMap = new Map<string, { nodeId: string; portId: string; portIdx: number }>();

    // 2. 转换节点
    const nodes: RENode[] = docNodes.map(grNode => {
        const sysId = genId();
        idMap.set(grNode.id, sysId);
        const type = mapNodeType(grNode.type);

        let config: any;
        let outputPorts: REPort[];

        switch (grNode.type) {
            case 'inputNode':
                config = { fields: [] };
                outputPorts = [{ id: 'out' }];
                break;
            case 'decisionTableNode':
                config = convertDecisionTable(grNode.content);
                outputPorts = [{ id: 'out' }];
                break;
            case 'expressionNode':
                config = convertExpression(grNode.content);
                outputPorts = [{ id: 'out' }];
                break;
            case 'switchNode': {
                const sw = convertSwitch(grNode.content);
                config = sw.config;
                outputPorts = sw.ports;
                // 建立 handle → port 映射
                const statements = Array.isArray(grNode.content?.statements) ? grNode.content.statements : [];
                statements.forEach((stmt: any, idx: number) => {
                    switchHandleMap.set(stmt.id, { nodeId: sysId, portId: `cond_${idx}`, portIdx: idx });
                });
                break;
            }
            default:
                config = {};
                outputPorts = [{ id: 'out' }];
        }

        return {
            id: sysId,
            type,
            label: grNode.name || type,
            x: grNode.position.x + 500, // 偏移使坐标正数
            y: grNode.position.y + 100,
            config,
            outputPorts,
        };
    });

    // 3. 转换连线
    // 去重：GoRules JSON 中同一对 (sourceId+sourceHandle → targetId) 可能有多条边
    const edgeSet = new Set<string>();
    const edges: REEdge[] = [];

    docEdges.forEach(grEdge => {
        const srcSysId = idMap.get(grEdge.sourceId);
        const tgtSysId = idMap.get(grEdge.targetId);
        if (!srcSysId || !tgtSysId) return;

        let sourcePortId = 'out';
        if (grEdge.sourceHandle) {
            const switchPort = switchHandleMap.get(grEdge.sourceHandle);
            if (switchPort && switchPort.nodeId === srcSysId) {
                sourcePortId = switchPort.portId;
            }
        }

        const key = `${srcSysId}|${sourcePortId}|${tgtSysId}`;
        if (edgeSet.has(key)) return;
        edgeSet.add(key);

        edges.push({
            id: genId(),
            sourceNodeId: srcSysId,
            sourcePortId,
            targetNodeId: tgtSysId,
        });
    });

    return {
        id: genId(),
        name: graphName,
        nodes,
        edges,
    };
}
