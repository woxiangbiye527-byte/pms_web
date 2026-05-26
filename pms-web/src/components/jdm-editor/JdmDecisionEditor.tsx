import { JdmConfigProvider, DecisionGraph } from '@gorules/jdm-editor'
import type { DecisionGraphType, DecisionGraphRef } from '@gorules/jdm-editor'
import { useRef, useEffect } from 'react'
import { ConfigProvider } from 'antd'
import zhCN from 'antd/locale/zh_CN'

interface TraceNodeData {
  input: Record<string, any> | null
  output: Record<string, any>
  name: string
  id: string
  performance: string
  traceData: Record<string, any> | null
  order: number
}

interface JdmDecisionEditorProps {
  value?: DecisionGraphType
  onChange?: (value: DecisionGraphType) => void
  onSimulatorClick?: () => void
  highlightNodes?: string[]
  errorNodes?: string[]  // 错误节点ID列表
  traceData?: Record<string, TraceNodeData> | null  // 模拟执行结果
}

export default function JdmDecisionEditor({
  value,
  onChange,
  onSimulatorClick,
  highlightNodes,
  errorNodes,
  traceData,
}: JdmDecisionEditorProps) {
  const graphRef = useRef<DecisionGraphRef>(null)
  const onSimulatorClickRef = useRef<(() => void) | undefined>(undefined)
  const traceDataRef = useRef<Record<string, TraceNodeData> | null | undefined>(undefined)

  onSimulatorClickRef.current = onSimulatorClick
  traceDataRef.current = traceData

  // 注入 simulator 按钮
  useEffect(() => {
    const toolbar = document.querySelector('.grl-dg__aside__side-bar__top')
      || document.querySelector('.grl-dg__aside__side-bar')
    if (!toolbar || toolbar.querySelector('.simulator-btn-wrapper')) return

    const btnWrapper = document.createElement('div')
    btnWrapper.className = 'simulator-btn-wrapper'
    btnWrapper.style.cssText = `
      position: relative;
      display: inline-block;
      margin: 4px 0;
    `

    const btn = document.createElement('button')
    btn.className = 'simulator-btn'
    btn.innerHTML = `<svg width="16" height="16" viewBox="0 0 16 16" fill="none">
      <circle cx="8" cy="8" r="7" stroke="currentColor" stroke-width="1.5" fill="none"/>
      <path d="M6.5 5L10.5 8L6.5 11V5Z" fill="currentColor"/>
    </svg>`
    btn.style.cssText = `
      width: 32px; height: 32px; display: flex; align-items: center;
      justify-content: center; cursor: pointer; border: 1px solid #d9d9d9;
      border-radius: 4px; background: #fff; color: #666; padding: 0;
      transition: all 0.2s;
    `
    btn.dataset.active = 'false'

    btn.onclick = (e) => {
      e.stopPropagation()
      const isActive = btn.dataset.active === 'true'
      btn.dataset.active = isActive ? 'false' : 'true'
      if (!isActive) {
        btn.style.borderColor = '#4E47DD'
        btn.style.color = '#4E47DD'
        btn.style.background = '#F0EEFA'
      } else {
        btn.style.borderColor = '#d9d9d9'
        btn.style.color = '#666'
        btn.style.background = '#fff'
      }
      onSimulatorClickRef.current?.()
    }

    const tooltip = document.createElement('div')
    tooltip.className = 'simulator-tooltip'
    tooltip.textContent = '打开模拟器面板'
    tooltip.style.cssText = `
      position: absolute;
      left: 40px;
      top: 50%;
      transform: translateY(-50%);
      background: rgba(0, 0, 0, 0.85);
      color: #fff;
      padding: 4px 8px;
      border-radius: 4px;
      font-size: 12px;
      white-space: nowrap;
      opacity: 0;
      visibility: hidden;
      transition: opacity 0.2s;
      pointer-events: none;
      z-index: 1000;
    `

    btn.onmouseenter = () => {
      btn.style.borderColor = '#4E47DD'
      btn.style.color = '#4E47DD'
      btn.style.background = '#F0EEFA'
      tooltip.style.opacity = '1'
      tooltip.style.visibility = 'visible'
    }

    btn.onmouseleave = () => {
      const isActive = btn.dataset.active === 'true'
      if (isActive) {
        btn.style.borderColor = '#4E47DD'
        btn.style.color = '#4E47DD'
        btn.style.background = '#F0EEFA'
      } else {
        btn.style.borderColor = '#d9d9d9'
        btn.style.color = '#666'
        btn.style.background = '#fff'
      }
      tooltip.style.opacity = '0'
      tooltip.style.visibility = 'hidden'
    }

    btnWrapper.appendChild(btn)
    btnWrapper.appendChild(tooltip)
    toolbar.appendChild(btnWrapper)

    return () => {
      const existingBtn = toolbar.querySelector('.simulator-btn-wrapper')
      if (existingBtn) {
        existingBtn.remove()
      }
    }
  }, [])

  // 监听并替换 jdm-editor 界面英文文本为中文
  useEffect(() => {
    // 文本映射表
    const textMap: Record<string, string> = {
      // 节点名称
      'Request': '请求',
      'Input': '输入',
      'Output': '输出',
      'Decision table': '决策表',
      'Decision Table': '决策表',
      'Expression': '表达式',
      'Function': '函数',
      'Switch': '条件分支',
      'Response': '响应',
      // 节点端口标签
      'input': '输入',
      'output': '输出',
      'InferredInput': '推断输入',
      'InferredOutput': '推断输出',
      // 菜单/按钮文本
      'Configure': '配置',
      'Components': '组件',
      'Nodes': '节点',
      'Delete': '删除',
      'Duplicate': '复制',
      'Copy': '复制',
      'Copy to clipboard': '拷贝',
      'Paste': '粘贴',
      'Edit': '编辑',
      'Edit Table': '编辑表格',
      'Edit Expression': '编辑表达式',
      'Edit Function': '编辑函数',
      'Decision View': '决策视图',
      'Console': '控制台',
      'Documentation': '文档',
      'Close': '关闭',
      'Add Input': '添加输入',
      'Add Output': '添加输出',
      'Add row': '添加行',
      'Add Condition': '添加条件',
      'Inputs': '输入项',
      'Outputs': '输出项',
      'Input Field': '输入字段',
      'Output Field': '输出字段',
      'Data type': '数据类型',
      'Description': '描述',
      'Allow custom values': '允许自定义值',
      'Create': '创建',
      'Done': '完成',
      'Clear': '清除',
      // Settings 按钮及弹框
      'Settings': '设置',
      'settings': '设置',
      'Trace': '追踪',
      'Type check': '类型检查',
      'Output path': '输出路径',
      'Label': '标签',
      'Type': '类型',
      'Field label': '字段标签',
      'Enter field name': '输入字段名称',
      'New field': '新字段',
      'Reorder fields': '重新排序字段',
      'Wrap value in quotes': '值用引号包裹',
      'Wrap values in quotes': '值用引号包裹',
      'Select Excel column for description': '选择 Excel 列作为描述',
      'Hit Policy': '命中策略',
      'First': '顺序',
      'Collect': '匹配',
      'Passthrough': '透传',
      'Input field': '输入字段',
      'Execution mode': '执行模式',
      'Single': '单个',
      'Loop': '循环',
      // 弹框标题
      'Delete node': '删除节点',
      'Delete nodes': '删除节点',
      'Really delete?': '确定删除吗？',
      'Remove this column?': '确定删除此列吗？',
      'Remove row?': '确定删除此行吗？',
      'Remove condition?': '确定删除条件？',
      // 按钮
      'Remove': '删除',
      'OK': '确认',
      'Ok': '确认',
      'Cancel': '取消',
    }

    const translateText = (el: Element) => {
      // 只替换纯文本元素，不影响包含输入框、按钮等交互组件的容器
      const text = el.textContent?.trim()
      if (text && textMap[text]) {
        // 检查是否包含输入框等交互元素，如果有则跳过
        const hasInput = el.querySelector('input, textarea, .ant-input, .ant-select, .ant-checkbox')
        if (hasInput) return

        // 只替换没有子元素（或只有纯文本子元素）的情况
        if (el.children.length === 0 || (el.children.length === 1 && el.children[0].tagName === 'SPAN' && el.children[0].children.length === 0)) {
          el.textContent = textMap[text]
        }
      }
    }

    const translateAll = () => {
      // 替换节点名称（在节点标题区域）
      document.querySelectorAll('.grl-node__header__title, .grl-dg__node__header__title').forEach(translateText)

      // 替换侧边栏标题（Components 等）
      document.querySelectorAll('.grl-dg__aside__menu__heading__text, .grl-dg__aside__menu__heading .ant-typography').forEach(translateText)

      // 替换侧边栏组件名称
      document.querySelectorAll('.grl-dg__aside__components__item__content__title').forEach(translateText)

      // 替换节点端口标签（左下角和右下角）
      document.querySelectorAll('.react-flow__handle, .grl-port__label, [class*="port"]').forEach(translateText)

      // 替换菜单项
      document.querySelectorAll('.ant-dropdown-menu-item, .ant-dropdown-menu-title-content').forEach(translateText)

      // 替换 Tab 标签
      document.querySelectorAll('.ant-tabs-tab, .grl-dg__tabs__item').forEach(translateText)

      // 替换其他常见文本元素
      document.querySelectorAll('.grl-text, .grl-label, .ant-typography').forEach(translateText)

      // 替换节点内部的小文本标签
      document.querySelectorAll('.grl-node-content-side, .grl-node-content').forEach((el) => {
        el.querySelectorAll('span, div').forEach(translateText)
      })

      // 替换节点底部操作按钮（grl-dn__footer__actions）
      document.querySelectorAll('.grl-dn__footer__actions, .grl-node__footer__actions').forEach((el) => {
        el.querySelectorAll('button, span, div').forEach(translateText)
      })

      // 替换 Drawer/Modal 弹框内容（只替换标签文本，不替换包含输入框的容器）
      document.querySelectorAll('.ant-drawer-body .ant-form-item-label, .ant-modal-body .ant-form-item-label').forEach(translateText)
      document.querySelectorAll('.ant-drawer-body label, .ant-modal-body label').forEach(translateText)

      // 替换设置面板中的标签（只替换纯文本标签）
      document.querySelectorAll('.grl-settings-panel label, [class*="settings"] label').forEach(translateText)

      // 替换 Radio 按钮文本
      document.querySelectorAll('.ant-radio-wrapper, .ant-radio-button-wrapper').forEach((el) => {
        const text = el.textContent?.trim()
        if (text && textMap[text]) {
          // 找到文本节点并替换
          const textNodes = Array.from(el.childNodes).filter(node => node.nodeType === Node.TEXT_NODE)
          textNodes.forEach(node => {
            if (node.textContent?.trim() === text) {
              node.textContent = textMap[text]
            }
          })
          // 也处理 span 内的文本
          el.querySelectorAll('span:not(.ant-radio)').forEach(span => {
            if (span.textContent?.trim() === text) {
              span.textContent = textMap[text]
            }
          })
        }
      })

      // 替换下拉菜单按钮文本
      document.querySelectorAll('.ant-dropdown-trigger, .ant-btn').forEach((el) => {
        // 只处理没有子按钮的简单按钮
        if (el.querySelector('button')) return
        const text = el.textContent?.trim()
        if (text && textMap[text]) {
          // 查找直接文本子节点或简单 span
          el.childNodes.forEach(node => {
            if (node.nodeType === Node.TEXT_NODE && node.textContent?.trim() === text) {
              node.textContent = textMap[text]
            }
          })
          el.querySelectorAll(':scope > span').forEach(span => {
            if (span.textContent?.trim() === text && span.children.length === 0) {
              span.textContent = textMap[text]
            }
          })
        }
      })

      // 替换下拉菜单按钮中的所有纯文本 span（处理 First/Collect 等选项）
      document.querySelectorAll('.ant-dropdown-trigger .ant-typography, .ant-dropdown-trigger span').forEach((el) => {
        const text = el.textContent?.trim()
        if (text && textMap[text] && el.children.length === 0) {
          el.textContent = textMap[text]
        }
      })

      // 替换节点右下角的按钮文本（Switch 节点的 First/Collect 按钮）
      document.querySelectorAll('.grl-dn__footer, .grl-node__footer').forEach((footer) => {
        footer.querySelectorAll('button, .ant-btn, span').forEach((el) => {
          const text = el.textContent?.trim()
          if (text && textMap[text] && el.children.length === 0) {
            el.textContent = textMap[text]
          }
        })
      })

      // 替换下拉菜单项
      document.querySelectorAll('.ant-dropdown-menu-item').forEach((el) => {
        const text = el.textContent?.trim()
        if (text && textMap[text]) {
          el.textContent = textMap[text]
        }
      })

      // 弹框标题
      document.querySelectorAll('.ant-modal-confirm-title').forEach((el) => {
        if (el.textContent === 'Delete node') {
          el.textContent = '删除节点'
        }
        if (el.textContent === 'Delete nodes') {
          el.textContent = '删除节点'
        }
      })

      // 弹框内容
      document.querySelectorAll('.ant-modal-confirm-content').forEach((content) => {
        const fullText = content.textContent || ''
        const match = fullText.match(/Are you sure you want to delete (.+) node\.?/)
        if (match) {
          const nodeName = match[1]
          content.innerHTML = `<span class="ant-typography">确定要删除 <strong>${nodeName}</strong> 节点吗？</span>`
        }
        if (fullText.includes('Are you sure you want to delete') && fullText.includes('nodes')) {
          content.innerHTML = '<span class="ant-typography">确定要删除这些节点吗？</span>'
        }
      })

      // 弹框按钮
      document.querySelectorAll('.ant-modal-confirm .ant-btn').forEach((btn) => {
        if (btn.textContent === 'Cancel') btn.textContent = '取消'
        if (btn.textContent === 'OK' || btn.textContent === 'Ok') btn.textContent = '确认'
      })

      // Popconfirm
      document.querySelectorAll('.ant-popconfirm-title-text, .ant-popconfirm-title').forEach((el) => {
        if (el.textContent === 'Really delete?') el.textContent = '确定删除吗？'
        if (el.textContent === 'Remove condition?') el.textContent = '确定删除条件？'
        if (el.textContent === 'Remove this column?') el.textContent = '确定删除此列吗？'
        if (el.textContent === 'Remove row?') el.textContent = '确定删除此行吗？'
      })

      document.querySelectorAll('.ant-popconfirm .ant-btn').forEach((btn) => {
        if (btn.textContent === 'Remove') btn.textContent = '删除'
        if (btn.textContent === 'Cancel') btn.textContent = '取消'
        if (btn.textContent === 'OK' || btn.textContent === 'Ok') btn.textContent = '确认'
      })
    }

    // 延迟执行，确保 DOM 已渲染
    setTimeout(translateAll, 100)

    const observer = new MutationObserver(() => {
      translateAll()
    })

    observer.observe(document.body, {
      childList: true,
      subtree: true,
    })

    return () => observer.disconnect()
  }, [])

  // 在表达式节点详情页中显示计算结果
  useEffect(() => {
    const injectExpressionResults = () => {
      if (!traceDataRef.current) return

      // 查找所有 drawer 中的表达式表格
      const drawers = document.querySelectorAll('.ant-drawer-content-wrapper, [class*="drawer"]')

      drawers.forEach((drawer) => {
        // 查找表达式表格
        const tables = drawer.querySelectorAll('table')

        tables.forEach((table) => {
          // 检查是否已经添加了结果列
          if (table.dataset.resultInjected === 'true') return

          // 获取当前表格中的 key 列，尝试从 traceData 匹配节点
          const tbody = table.querySelector('tbody')
          if (!tbody) return

          const rows = tbody.querySelectorAll('tr')
          if (rows.length === 0) return

          // 尝试从 traceData 中找到匹配的节点
          // 遍历 traceData 中的每个节点，检查其输出是否包含表格中的 key
          let matchedNodeId: string | null = null
          let matchedOutput: Record<string, any> | null = null

          // 获取表格中所有的 key 值
          const tableKeys: string[] = []
          rows.forEach((row) => {
            const inputs = row.querySelectorAll('input')
            if (inputs.length >= 1) {
              const key = (inputs[0] as HTMLInputElement).value
              if (key) tableKeys.push(key)
            }
          })

          // 在 traceData 中查找匹配的节点
          if (traceDataRef.current && tableKeys.length > 0) {
            for (const [nodeId, nodeData] of Object.entries(traceDataRef.current)) {
              if (nodeData.output) {
                // 检查节点的输出是否包含表格中的 key
                const outputKeys = Object.keys(nodeData.output)
                const matchCount = tableKeys.filter(k => outputKeys.includes(k)).length
                if (matchCount > 0) {
                  matchedNodeId = nodeId
                  matchedOutput = nodeData.output
                  break
                }
              }
            }
          }

          // 获取表头行
          const thead = table.querySelector('thead tr')
          if (!thead) return

          // 添加结果列表头
          const resultHeader = document.createElement('th')
          resultHeader.className = 'result-column-header border border-gray-200 px-3 py-2 text-left font-semibold text-gray-600 bg-gray-50'
          resultHeader.textContent = '结果'
          resultHeader.style.cssText = 'width: 100px; min-width: 100px; background: #f0fdf4;'
          thead.appendChild(resultHeader)

          // 为每行添加结果单元格
          rows.forEach((row) => {
            const inputs = row.querySelectorAll('input')
            const key = inputs.length >= 1 ? (inputs[0] as HTMLInputElement).value : ''

            // 添加结果单元格
            const resultCell = document.createElement('td')
            resultCell.className = 'result-column-cell border border-gray-200 px-2 py-1 text-xs'

            if (matchedOutput && key && matchedOutput[key] !== undefined) {
              const value = matchedOutput[key]
              const displayValue = typeof value === 'object' ? JSON.stringify(value) : String(value)
              resultCell.innerHTML = `<span class="font-mono text-green-600 font-medium">${displayValue}</span>`
              resultCell.style.background = '#f0fdf4'
            } else {
              resultCell.innerHTML = '<span class="text-gray-300">-</span>'
            }

            row.appendChild(resultCell)
          })

          // 标记已注入
          table.dataset.resultInjected = 'true'
        })
      })
    }

    // 初始执行
    setTimeout(injectExpressionResults, 200)

    // 监听 DOM 变化
    const observer = new MutationObserver(() => {
      injectExpressionResults()
    })

    observer.observe(document.body, {
      childList: true,
      subtree: true,
    })

    return () => observer.disconnect()
  }, [traceData])

  // 节点高亮效果
  useEffect(() => {
    if (!highlightNodes || highlightNodes.length === 0) {
      const allTextElementsParents = Array.from(document.querySelectorAll('.grl-text-edit'))
      allTextElementsParents.forEach((textElement) => {
        const parent = textElement.parentElement as HTMLElement
        if (parent) {
          parent.style.background = ''
          parent.style.padding = ''
          parent.style.borderRadius = ''
        }
      })
      return
    }

    const timer = setTimeout(() => {
      const allTextElementsParents = Array.from(document.querySelectorAll('.grl-text-edit'))
      allTextElementsParents.forEach((textElement) => {
        const parent = textElement.parentElement as HTMLElement
        if (parent) {
          parent.style.background = ''
          parent.style.padding = ''
          parent.style.borderRadius = ''
        }
      })

      highlightNodes.forEach((nodeId) => {
        const nodeElement = document.querySelector(`[data-id="${nodeId}"]`)
          || Array.from(document.querySelectorAll('.react-flow__node')).find((el) => el.getAttribute('data-id') === nodeId)

        if (nodeElement) {
          const textElements = Array.from(nodeElement.querySelectorAll('.grl-text-edit'))
          textElements.forEach((textElement) => {
            const parent = textElement.parentElement as HTMLElement
            if (parent) {
              parent.style.background = '#d9f7be'
              parent.style.padding = '4px'
              parent.style.borderRadius = '6px'
            }
          })
        }
      })
    }, 100)

    return () => clearTimeout(timer)
  }, [highlightNodes])

  // 错误节点高亮效果
  useEffect(() => {
    if (!errorNodes || errorNodes.length === 0) {
      // 清除所有错误样式
      const allNodes = Array.from(document.querySelectorAll('.react-flow__node'))
      allNodes.forEach((nodeElement) => {
        nodeElement.classList.remove('node-error')
        ;(nodeElement as HTMLElement).style.boxShadow = ''
        ;(nodeElement as HTMLElement).style.borderColor = ''
      })
      return
    }

    const timer = setTimeout(() => {
      // 先清除所有错误样式
      const allNodes = Array.from(document.querySelectorAll('.react-flow__node'))
      allNodes.forEach((nodeElement) => {
        nodeElement.classList.remove('node-error')
        ;(nodeElement as HTMLElement).style.boxShadow = ''
        ;(nodeElement as HTMLElement).style.borderColor = ''
      })

      // 为错误节点添加红色样式
      errorNodes.forEach((nodeId) => {
        const nodeElement = document.querySelector(`[data-id="${nodeId}"]`)
          || Array.from(document.querySelectorAll('.react-flow__node')).find((el) => el.getAttribute('data-id') === nodeId)

        if (nodeElement) {
          nodeElement.classList.add('node-error')
          ;(nodeElement as HTMLElement).style.boxShadow = '0 0 0 2px #ef4444, 0 4px 12px rgba(239, 68, 68, 0.3)'
          ;(nodeElement as HTMLElement).style.borderColor = '#ef4444'
        }
      })
    }, 100)

    return () => clearTimeout(timer)
  }, [errorNodes])

  // Windows键盘快捷键修复：Ctrl+V/C/D
  // JDM编辑器默认只检测metaKey（Mac Command键），需要添加ctrlKey支持
  // 【暂时注释】该修复方案存在问题，暂时禁用
  // const handleWindowsKeyboard = useCallback((e: KeyboardEvent) => {
  //   // 只处理Windows/Linux平台（非Mac）
  //   if (navigator.platform.includes('Mac')) return
  //
  //   // 只处理Ctrl键组合
  //   if (!e.ctrlKey) return
  //
  //   // 检查焦点是否在编辑器画布内（避免在输入框中触发）
  //   const activeElement = document.activeElement
  //   const isInputFocused = activeElement && (
  //     activeElement.tagName === 'INPUT' ||
  //     activeElement.tagName === 'TEXTAREA' ||
  //     activeElement.classList.contains('ant-input') ||
  //     activeElement.closest('.ant-input') ||
  //     activeElement.closest('.monaco-editor')
  //   )
  //   if (isInputFocused) return
  //
  //   // 获取当前选中的节点
  //   const getSelectedNodeIds = () => {
  //     try {
  //       // 从ReactFlow DOM中获取选中节点
  //       const selectedNodes = Array.from(document.querySelectorAll('.react-flow__node.selected'))
  //       return selectedNodes.map(el => el.getAttribute('data-id') || '').filter(id => id)
  //     } catch {
  //       return []
  //     }
  //   }
  //
  //   const selectedIds = getSelectedNodeIds()
  //
  //   // Ctrl+D: 复制节点
  //   if (e.key === 'd' || e.key === 'D') {
  //     if (selectedIds.length > 0) {
  //       e.preventDefault()
  //       e.stopPropagation()
  //       graphRef.current?.duplicateNodes(selectedIds)
  //     }
  //     return
  //   }
  //
  //   // Ctrl+C: 复制到剪贴板
  //   if (e.key === 'c' || e.key === 'C') {
  //     if (selectedIds.length > 0) {
  //       e.preventDefault()
  //       e.stopPropagation()
  //       graphRef.current?.copyNodes(selectedIds)
  //     }
  //     return
  //   }
  //
  //   // Ctrl+V: 粘贴节点
  //   if (e.key === 'v' || e.key === 'V') {
  //     e.preventDefault()
  //     e.stopPropagation()
  //     graphRef.current?.pasteNodes()
  //     return
  //   }
  // }, [])
  //
  // useEffect(() => {
  //   // 只在非Mac平台添加键盘监听
  //   if (!navigator.platform.includes('Mac')) {
  //     // 使用 capture: true 在捕获阶段优先处理，避免被浏览器默认行为拦截
  //     window.addEventListener('keydown', handleWindowsKeyboard, { capture: true })
  //     return () => window.removeEventListener('keydown', handleWindowsKeyboard, { capture: true })
  //   }
  // }, [handleWindowsKeyboard])

  return (
    <ConfigProvider locale={zhCN}>
      <div style={{ width: '100%', height: '100%' }}>
        <JdmConfigProvider>
          <DecisionGraph
            ref={graphRef}
            value={value}
            onChange={onChange}
          />
        </JdmConfigProvider>
      </div>
    </ConfigProvider>
  )
}