window.__ModuleLoader__.load({
  id: 'dsh-plugin-agy',
  factory(require) {
    const React = require('react')
    const {
      Button, DiffBlock, DisclosureRow, IconApiOutlineRegular, IconBrowseOutlineRegular, IconChevronDownOutlineRegular,
      IconEditOutlineRegular, IconGlobeOutlineRegular, IconSearchOutlineRegular, IconSlidersTwoOutlineRegular, IconSparkleRegular,
      MarkdownText, Menu, StateDot, Tag, TerminalBlock, TextShimmer, diffTotals,
    } = require('@deepseek-ai/dsh-client-ui-primitives')
    const h = React.createElement
    const NS = 'agyCli'
    const copy = {
      zh: {
        connecting: '正在读取 AGY 会话…', retry: '重新连接', mode: 'AGY 模式', plan: '任务计划',
        noModes: '当前 AGY 会话没有提供可选模式。',
        allow: '权限请求', waitingApproval: '等待审批', approvalDetails: '审批详情',
        answer: '提交回答', decline: '拒绝回答', cancel: '取消', select: '请选择',
        copy: '复制', copied: '已复制', wrap: '自动换行', unwrap: '关闭换行', code: '代码',
        expand: '展开其余行', collapse: '收起', footnotes: '脚注', detail: '详细信息',
        pending: '待处理', in_progress: '执行中', completed: '已完成', failed: '失败',
        input: '输入参数', output: '执行输出', terminal: '终端', files: '文件位置',
        image: '图片', resource: '资源', field: '字段', unreadable: '此字段类型需要 AGY 客户端支持',
        required: '请选择所需数量的项目', quota: '上下文用量', tools: '展开或收起 AGY 工具详情',
        model: 'AGY 模型', effort: '思考级别', noModels: '当前 AGY 会话没有提供可选模型。', compaction: '上下文压缩', cancelled: '已取消',
        imagePrompt: '使用 AGY 分析附加的图片', imageHint: '添加图片并输入问题', imageRequired: '请添加至少一张图片',
      },
      en: {
        connecting: 'Loading AGY session…', retry: 'Reconnect', mode: 'AGY mode', plan: 'Plan',
        noModes: 'This AGY session offers no mode choices.',
        allow: 'Permission request', waitingApproval: 'Waiting for approval', approvalDetails: 'Approval details',
        answer: 'Submit', decline: 'Decline', cancel: 'Cancel', select: 'Select',
        copy: 'Copy', copied: 'Copied', wrap: 'Wrap lines', unwrap: 'Disable wrapping', code: 'Code',
        expand: 'Show remaining lines', collapse: 'Collapse', footnotes: 'Footnotes', detail: 'Details',
        pending: 'Pending', in_progress: 'In progress', completed: 'Completed', failed: 'Failed',
        input: 'Input', output: 'Output', terminal: 'Terminal', files: 'File locations',
        image: 'Image', resource: 'Resource', field: 'Field', unreadable: 'AGY client support is required for this field type',
        required: 'Select the required number of items', quota: 'Context usage', tools: 'Toggle AGY tool details',
        model: 'AGY model', effort: 'Thinking level', noModels: 'This AGY session offers no model choices.', compaction: 'Context compaction', cancelled: 'Cancelled',
        imagePrompt: 'Ask AGY about an attached image', imageHint: 'Attach an image and enter your question', imageRequired: 'Attach at least one image',
      },
    }

    const style = `
      .agy-panel,.agy-card{font:inherit;color:inherit;min-width:0;overflow-wrap:anywhere}
      .agy-live{box-sizing:border-box;width:min(calc(100% - 32px),var(--dsh-chat-content-width));margin-inline:auto;max-height:min(42vh,360px);overflow:auto}
      .agy-tool{position:relative;display:flex;flex-direction:column;min-width:0}
      .agy-tool-title{font-weight:400}
      .agy-tool-separator{background:var(--dsw-alias-label-caption);border-radius:1px;flex:none;width:2px;height:2px;margin:0 8px}
      .agy-tool-summary{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;min-width:0;font:inherit;font-size:var(--dsh-content-font-size-secondary,13px)}
      .agy-tool button.agy-tool-summary,.agy-location{border:0;background:transparent;color:inherit;cursor:pointer;text-decoration:underline dotted;text-underline-offset:3px;padding:0;text-align:start}
      .agy-tool-failure{color:var(--dsw-alias-state-error-primary);white-space:nowrap;font-size:var(--dsh-content-font-size-secondary,13px);margin-inline-start:8px}
      .agy-exit-code{flex:none;gap:5px;margin-inline-start:8px}.agy-exit-dot{background:var(--dsw-alias-state-error-primary);border-radius:50%;width:4px;height:4px}
      .agy-diff-count{flex:none;white-space:nowrap;margin-inline-start:10px;font:var(--dsw-font-markdown-code-block-small)}
      .agy-tool:has([aria-expanded=true]) .agy-added,.agy-tool:hover .agy-added{color:var(--dsw-alias-state-success-primary)}
      .agy-tool:has([aria-expanded=true]) .agy-removed,.agy-tool:hover .agy-removed{color:var(--dsw-alias-state-error-primary)}
      .agy-tool-body{margin:4px 0 4px 4px;min-width:0;overflow-wrap:anywhere;color:var(--dsw-alias-label-secondary)}
      .agy-tool-body img,.agy-tool-body audio{max-width:100%}.agy-tool-body img{max-height:48vh;object-fit:contain}
      .agy-tool-body>details pre,.agy-io pre{white-space:pre-wrap;overflow:auto;max-height:260px;tab-size:4}
      .agy-tool-body .agy-terminal{--dsl-terminal-command-whitespace:pre-wrap;--dsl-terminal-output-max-height:224px;--dsl-terminal-font:var(--dsw-font-markdown-code-block-small);border:.5px solid var(--dsw-alias-border-l1)}
      .agy-io{border:.5px solid var(--dsw-alias-border-l1);border-radius:var(--dsw-radius-lg);background:var(--dsw-alias-markdown-code-block);font:var(--dsw-font-markdown-code-block-small)}
      .agy-io-section{display:grid;grid-template-columns:max-content minmax(0,1fr);align-items:baseline;gap:14px;padding:12px 16px;max-height:150px;overflow:auto}
      .agy-io-section+.agy-io-section{border-top:.5px solid var(--dsw-alias-border-l2)}
      .agy-io-section>span{color:var(--dsw-alias-label-caption)}.agy-io-section>pre{margin:0;font:inherit;max-height:none}
      .agy-tool-locations{display:flex;flex-wrap:wrap;gap:8px;margin:4px 0;font:var(--dsw-font-xs-13)}
      .agy-sr-only{position:absolute;width:1px;height:1px;clip-path:inset(50%);overflow:hidden;white-space:nowrap}
      [data-composer-card]:has(.agy-mode-trigger) [data-slot="conversation.input.permission"]{display:none!important}
      .agy-mode-trigger{display:inline-flex;align-items:center;gap:4px;height:28px;min-width:0;max-width:min(220px,38cqw);padding:0 4px 0 8px;border:0;border-radius:var(--dsw-radius-sm);outline:none;background:transparent;color:var(--dsw-alias-label-secondary);font:inherit;font-size:13px;font-weight:500;line-height:20px;cursor:pointer}
      .agy-mode-trigger:hover:not(:disabled){background:var(--dsw-alias-interactive-bg-hover)}
      .agy-mode-trigger:focus-visible{box-shadow:0 0 0 2px var(--dsw-focus-ring-color,var(--dsw-alias-state-business-primary))}
      .agy-mode-trigger:disabled{color:var(--dsw-alias-label-dimmed);cursor:default}
      .agy-mode-trigger svg{flex:none}
      .agy-mode-label{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
      .agy-mode-chevron{display:inline-flex;flex:none;color:var(--dsw-alias-label-caption);transition:transform .12s}
      .agy-mode-trigger[aria-expanded="true"] .agy-mode-chevron{transform:rotate(180deg)}
      .agy-panel summary,.agy-card>summary{cursor:pointer;font-weight:550}
      .agy-panel label{display:grid;gap:4px;margin:7px 0}
      .agy-panel select,.agy-panel input{font:inherit;color:inherit;background:var(--color-background,Canvas);border:1px solid color-mix(in srgb,currentColor 28%,transparent);border-radius:5px;max-width:100%;padding:4px 7px}
      .agy-request button,.agy-panel>[role=alert] button,.agy-card button{font:inherit;color:inherit;border:1px solid color-mix(in srgb,currentColor 28%,transparent);border-radius:6px;padding:3px 9px;background:transparent;cursor:pointer}
      .agy-panel button:disabled{opacity:.55;cursor:default}.agy-actions{display:flex;flex-wrap:wrap;gap:6px;align-items:center}
      .agy-card,.agy-request{border-inline-start:2px solid color-mix(in srgb,currentColor 28%,transparent);margin:8px 0;padding:4px 0 4px 12px}
      .agy-card pre{overflow:auto;max-height:300px;white-space:pre-wrap;tab-size:4}.agy-card img{max-width:100%;max-height:48vh;object-fit:contain}
      .agy-status{opacity:.76;font-size:.9em}.agy-request fieldset{border:0;margin:0;padding:0}.agy-request legend{font-weight:600}
      .agy-panel [role=alert]{color:var(--color-danger,#bc5349);white-space:pre-wrap}.agy-card audio{max-width:100%}
    `

    async function request(endpoint, options) {
      const response = await fetch(new URL('api/agy/' + endpoint, document.baseURI), {
        credentials: 'same-origin', cache: 'no-store', ...options,
      })
      if (!response.ok) {
        const message = response.headers.get('content-type')?.includes('json')
          ? (await response.json()).error
          : response.statusText
        throw new Error(message || String(response.status))
      }
      return response.json()
    }

    // 一个 DSH 会话的多个轮次共用长轮询，最后一个视图卸载时终止请求。
    function sessionFeed(id, publishPermission) {
      const listeners = new Set()
      let snapshot = { data: null, error: null, expanded: false, ready: false, connecting: false }
      let opening
      let controller
      let generation = 0
      let permissionId
      let removePermission
      const query = '?' + new URLSearchParams({ sessionId: id })
      function publish(value) {
        snapshot = { ...snapshot, ...value }
        const permission = snapshot.data?.pending.find(item => item.kind === 'permission')
        if (permission?.id !== permissionId) {
          removePermission?.()
          permissionId = permission?.id
          removePermission = permission && publishPermission({
            sessionId: id, key: 'agy-permission:' + id + ':' + permission.id,
            kind: 'approval', source: NS, requestId: permission.id,
          }, async () => {})
        }
        for (const notify of listeners) notify()
      }
      async function refresh() {
        controller?.abort()
        if (!listeners.size) return
        const current = new AbortController()
        controller = current
        let revision
        try {
          while (!current.signal.aborted) {
            const query = new URLSearchParams({ sessionId: id })
            if (revision !== undefined) query.set('since', revision)
            const data = await request('state?' + query, { signal: current.signal })
            if (current.signal.aborted) return
            if (!snapshot.data || data.revision > snapshot.data.revision) publish({ data })
            revision = data.revision
          }
        } catch (error) {
          if (!current.signal.aborted) publish({ data: snapshot.data, error: error.message })
        } finally {
          if (controller === current) controller = null
        }
      }
      const feed = {
        getSnapshot: () => snapshot,
        subscribe(notify) {
          listeners.add(notify)
          if (listeners.size === 1) refresh()
          return () => {
            listeners.delete(notify)
            if (!listeners.size) controller?.abort()
          }
        },
        refresh,
        toggleTools: () => publish({ expanded: !snapshot.expanded }),
        reportError: error => publish({ error: error.message }),
        ensureOpen() {
          if (opening) return opening
          if (listeners.size && (!controller || controller.signal.aborted)) refresh()
          if (snapshot.ready && !snapshot.error && !snapshot.data?.error) return Promise.resolve(snapshot.data)
          const current = generation
          publish({ connecting: true, error: null })
          opening = (async () => {
            try {
              await feed.control({ type: 'open' })
              const fetched = await request('state' + query)
              if (current !== generation) return fetched
              const data = (snapshot.data?.revision ?? -1) > fetched.revision ? snapshot.data : fetched
              publish({ data, error: null, ready: true, connecting: false })
              return data
            } catch (error) {
              if (current === generation) publish({ error: error.message, ready: false, connecting: false })
              throw error
            } finally {
              if (current === generation) opening = undefined
            }
          })()
          return opening
        },
        reconnect() {
          generation++
          opening = undefined
          publish({ data: null, error: null, ready: false, connecting: false })
          refresh()
          if (listeners.size) feed.ensureOpen().catch(feed.reportError)
        },
        async commands(signal) {
          const data = await feed.ensureOpen()
          signal?.throwIfAborted()
          return data.commands
        },
        dispose() {
          generation++
          controller?.abort()
          removePermission?.()
        },
        control(action) {
          return request('control', {
            method: 'POST', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ sessionId: id, action }),
          })
        },
      }
      return feed
    }

    function pre(value) {
      return h('pre', null, typeof value === 'string' ? value : JSON.stringify(value, null, 2))
    }

    function details(title, value) {
      if (value === undefined || value === null) return null
      return h('details', null, h('summary', null, title), pre(value))
    }

    function textLabels(t) {
      return { codeLabel: t('code'), wrapLabel: t('wrap'), unwrapLabel: t('unwrap') }
    }

    function Content({ block, t }) {
      if (block.type === 'text') return h(MarkdownText, {
        text: block.text, labels: {
          code: { copyLabel: t('copy'), copiedLabel: t('copied'), toolbarLabels: textLabels(t) },
          footnotes: t('footnotes'),
        },
      })
      if (block.type === 'image' && /^image\/(png|jpeg|gif|webp|avif)$/i.test(block.mimeType)) {
        return h('img', { src: 'data:' + block.mimeType + ';base64,' + block.data, alt: block.name || t('image'), loading: 'lazy' })
      }
      if (block.type === 'audio' && /^audio\/[\w.+-]+$/i.test(block.mimeType)) {
        return h('audio', { controls: true, src: 'data:' + block.mimeType + ';base64,' + block.data })
      }
      if (block.type === 'resource_link' || block.type === 'resource') {
        const resource = block.resource || block
        const name = resource.name || resource.uri || t('resource')
        return h('div', null, /^https?:\/\//i.test(resource.uri)
          ? h('a', { href: resource.uri, target: '_blank', rel: 'noreferrer' }, name)
          : h('code', null, name), resource.text !== undefined && pre(resource.text),
          resource.blob && h('span', { className: 'agy-status' }, ' · ' + (resource.mimeType || 'binary')))
      }
      return details(block.type, { ...block, ...(block.data ? { data: '(' + block.data.length + ')' } : {}) })
    }

    const toolViews = new Map([
      ['read', ['read', IconBrowseOutlineRegular]], ['edit', ['edit', IconEditOutlineRegular]],
      ['execute', ['bash', IconApiOutlineRegular]], ['search', ['search', IconSearchOutlineRegular]],
      ['write_file', ['write', IconEditOutlineRegular]], ['search_web', ['webSearch', IconGlobeOutlineRegular]],
      ['fetch', ['webFetch', IconBrowseOutlineRegular]],
    ])

    function fileDiff(item) {
      return { path: item.path, oldText: item.oldText ?? null, newText: item.newText }
    }

    function terminalLabels(t) {
      return {
        commandLine: n => t('terminal.commandLine', { n }), signal: signal => t('terminal.signal', { signal }),
        exitCode: code => t('terminal.exitCode', { code }), noExitCode: t('terminal.noExitCode'),
        running: t('terminal.running'), failed: t('terminal.failed'), done: t('terminal.done'),
        copy: t('copy'), copied: t('copied'), noOutput: t('terminal.noOutput'), collapse: t('collapse'),
        collapseAria: t('terminal.collapseAria'), expandAria: n => t('terminal.expandAria', { n }),
        expand: n => t('terminal.expandRest', { n }),
      }
    }

    function ioSection(label, value) {
      return value != null && h('div', { className: 'agy-io-section' }, h('span', null, label), pre(value))
    }

    function ToolBody({ tool, t, conversationT, openFile }) {
      const { rawInput, rawOutput } = tool
      const command = rawInput?.CommandLine
      const running = tool.status === 'in_progress'
      const hasExit = typeof rawOutput?.output === 'string' && Number.isInteger(rawOutput.exit_code)
      const terminal = tool.kind === 'execute' && typeof command === 'string' &&
        ((running && rawOutput == null) || (hasExit && (tool.status !== 'failed' || rawOutput.exit_code !== 0)))
      const output = terminal ? rawOutput?.output : rawOutput
      const content = (tool.content || []).filter(item =>
        !(item.type === 'content' && item.content.type === 'text' && item.content.text === output))
      const specialized = terminal || content.some(item => item.type === 'diff')
      return h('div', { className: 'agy-tool-body' },
        terminal && h(TerminalBlock, { command, output, exitCode: rawOutput?.exit_code, running,
          className: 'agy-terminal', maxLines: Infinity, labels: terminalLabels(conversationT) }),
        tool.locations?.length > 0 && h('div', { className: 'agy-tool-locations' },
          tool.locations.map(({ path, line }, index) => {
            const label = path + (line != null ? ':' + line : '')
            return openFile ? h('button', { key: index, type: 'button', className: 'agy-location',
              onClick: () => openFile(path, line == null ? undefined : { line }) }, label)
              : h('code', { key: index }, label)
          })),
        content.map((item, index) => {
          if (item.type === 'diff') return h(DiffBlock, {
            key: index, diffs: [fileDiff(item)], maxLines: 9,
            labels: { ...textLabels(t), copy: t('copy'), copied: t('copied'), collapse: t('collapse'),
              collapseAria: t('collapse'), expand: () => t('expand'), expandAria: () => t('expand') },
          })
          if (item.type === 'content') return h(Content, { key: index, block: item.content, t })
          if (item.type === 'terminal') return h('div', { key: index }, t('terminal'), ' ', h('code', null, item.terminalId))
          return h(React.Fragment, { key: index }, details(item.type, item))
        }),
        specialized ? h(React.Fragment, null, details(t('input'), rawInput), details(t('output'), rawOutput))
          : (rawInput != null || rawOutput != null) && h('div', { className: 'agy-io' },
            ioSection(conversationT('row.input'), rawInput), ioSection(conversationT('row.output'), rawOutput)))
    }

    function Tool({ tool, t, conversationT, openFile, cwd, expanded = false }) {
      const [open, setOpen] = React.useState(expanded)
      React.useEffect(() => setOpen(expanded), [expanded])
      const { kind, rawInput, rawOutput, locations } = tool
      const [titleKey, Icon] = toolViews.get(tool.name) ?? toolViews.get(kind) ?? ['generic', IconSparkleRegular]
      const path = locations?.[0]?.path || rawInput?.Path
      const isFile = typeof path === 'string' && path.length > 0 && (kind === 'read' || kind === 'edit')
      const prefix = cwd && cwd.replace(/[/\\]$/, '') + (cwd.includes('\\') ? '\\' : '/')
      const fileLabel = isFile && prefix && path.startsWith(prefix) ? path.slice(prefix.length) : path
      const description = typeof rawInput?.toolSummary === 'string' ? rawInput.toolSummary : ''
      const summary = (isFile ? fileLabel : description) || tool.title || tool.name || kind || tool.toolCallId
      const status = tool.status || 'pending'
      const exitCode = kind === 'execute' && Number.isInteger(rawOutput?.exit_code) ? rawOutput.exit_code : 0
      const failed = status === 'failed' || exitCode !== 0
      const counts = React.useMemo(() => {
        const diffs = tool.content?.filter(item => item.type === 'diff').map(fileDiff)
        return diffs?.length ? diffTotals(diffs) : null
      }, [tool.content])
      const running = status === 'pending' || status === 'in_progress'
      const expandable = tool.rawInput != null || tool.rawOutput != null || !!locations?.length || !!tool.content?.length
      const line = locations?.[0]?.line
      const fileLink = isFile && openFile && !failed
      function openSummary(event) {
        event.stopPropagation()
        openFile(path, line == null ? undefined : { line })
      }
      return h('div', { className: 'agy-tool', 'data-call-id': tool.toolCallId, 'data-status': status },
        h('span', { className: 'agy-sr-only' }, copy.en[status] ? t(status) : status),
        h(DisclosureRow, { icon: h(Icon, { size: 14 }), title: conversationT('tool.title.' + titleKey),
          titleClassName: 'agy-tool-title', running, open: open && expandable, expandable, expandOnRowClick: true,
          keepContentWhenOpen: true, onToggle: () => setOpen(value => !value),
          collapsedContent: h(React.Fragment, null,
            h('span', { className: 'agy-tool-separator', 'aria-hidden': true, 'data-shimmer-decoration': true }),
            h(fileLink ? 'button' : 'span', { className: 'agy-tool-summary', title: isFile ? path : summary,
              ...(fileLink && { type: 'button', onClick: openSummary, onKeyDown: event => {
                if (event.key === 'Enter' || event.key === ' ') event.stopPropagation()
              } }) },
              h(TextShimmer, null, summary)),
            exitCode !== 0 ? h(Tag, { tone: 'neutral', className: 'agy-exit-code' },
              h('span', { className: 'agy-exit-dot', 'aria-hidden': true }), conversationT('terminal.exitCode', { code: exitCode }))
              : failed && h('span', { className: 'agy-tool-failure' }, t('failed')),
            !failed && counts && h('span', { className: 'agy-diff-count' },
              h('span', { className: 'agy-added' }, '+' + counts.added), ' ', h('span', { className: 'agy-removed' }, '-' + counts.removed))),
        }, open && expandable && h(ToolBody, { tool, t, conversationT, openFile })))
    }

    function turnItems(history, turnNumber) {
      const items = new Map()
      for (const { turn, update } of history) {
        if (turn !== turnNumber) continue
        const type = update.sessionUpdate
        if (type === 'tool_call' || type === 'tool_call_update') {
          const key = 'tool:' + update.toolCallId
          const fields = Object.fromEntries(Object.entries(update).filter(([, value]) => value != null))
          items.set(key, { ...items.get(key), ...fields, sessionUpdate: 'tool_call' })
        } else if (type === 'plan' || type === 'usage_update') {
          items.set(type, update)
        } else if (type === 'compaction_update' || type === 'compaction_summary_chunk') {
          const key = 'compaction:' + update.compactionId
          const previous = items.get(key) || { sessionUpdate: 'compaction_update', summary: [] }
          if (type === 'compaction_update') items.set(key, { ...previous, ...update,
            summary: update.summary === undefined ? previous.summary : update.summary ?? [] })
          else {
            const summary = [...previous.summary]
            const last = summary.at(-1)
            if (last?.type === 'text' && update.content.type === 'text') {
              summary[summary.length - 1] = { ...last, text: last.text + update.content.text }
            } else summary.push(update.content)
            items.set(key, { ...previous, summary })
          }
        } else if (type === 'session_info_update') {
          if (update.title) items.set(type, update)
        } else if (type.endsWith('_message_chunk') || type === 'agent_thought_chunk') {
          if (update.content.type !== 'text') items.set('content:' + items.size, update)
        } else {
          items.set(type + ':' + items.size, update)
        }
      }
      return [...items.entries()]
    }

    function TurnCards({ feed, turn, openFile, t, conversationT }) {
      const { data, expanded } = React.useSyncExternalStore(feed.subscribe, feed.getSnapshot)
      const items = React.useMemo(() => turnItems(data?.history || [], turn.turn), [data, turn.turn])
      return items.map(([key, update]) => {
        switch (update.sessionUpdate) {
          case 'tool_call': return h(Tool, { key, tool: update, t, conversationT, cwd: data.cwd, openFile, expanded })
          case 'plan': return h('section', { className: 'agy-card', key }, h('strong', null, t('plan')),
            h('ol', null, update.entries.map((entry, i) => h('li', { key: i }, entry.content, ' · ',
              h('span', { className: 'agy-status' }, copy.en[entry.status] ? t(entry.status) : entry.status)))))
          case 'usage_update': return h('p', { className: 'agy-status', key }, t('quota'), ' ', update.used, ' / ', update.size)
          case 'notice': return h('section', { key, className: 'agy-card', role: update.severity === 'error' ? 'alert' : 'status' },
            h('strong', null, update.title), update.description && h(Content, { block: { type: 'text', text: update.description }, t }))
          case 'session_info_update': return h('p', { key, className: 'agy-status' }, update.title)
          case 'compaction_update': return h('details', { key, className: 'agy-card' },
            h('summary', null, t('compaction'), update.status && ' · ' + (copy.en[update.status] ? t(update.status) : update.status)),
            update.error && h('p', { role: 'alert' }, update.error), update.summary.map((block, i) => h(Content, { key: i, block, t })))
          default: return h('div', { className: 'agy-card', key }, update.content
            ? h(Content, { block: update.content, t }) : details(update.sessionUpdate, update))
        }
      })
    }

    function optionsOf(schema) {
      return schema.oneOf || schema.anyOf || schema.enum?.map((value, i) => ({
        const: value, title: schema.enumNames?.[i] || value,
      }))
    }

    function Field({ name, schema, required, t }) {
      const base = { name, required, defaultValue: schema.default ?? '' }
      const choices = optionsOf(schema.items || schema)
      let input
      if (choices) {
        const multiple = schema.type === 'array'
        input = h('select', { ...base, multiple, defaultValue: schema.default ?? (multiple ? [] : '') },
          !multiple && h('option', { value: '' }, t('select')),
          choices.map(option => h('option', { key: option.const, value: option.const }, option.title)))
      } else if (schema.type === 'boolean') {
        input = h('select', { ...base, defaultValue: schema.default == null ? '' : String(schema.default) },
          h('option', { value: '' }, t('select')), h('option', { value: 'true' }, 'true'), h('option', { value: 'false' }, 'false'))
      } else if (schema.type === 'string') {
        input = h('input', { ...base, type: ({ email: 'email', uri: 'url', date: 'date' })[schema.format] || 'text',
          minLength: schema.minLength, maxLength: schema.maxLength, pattern: schema.pattern,
          placeholder: schema.format === 'date-time' ? 'YYYY-MM-DDTHH:mm:ssZ' : undefined })
      } else if (schema.type === 'number' || schema.type === 'integer') {
        input = h('input', { ...base, type: 'number', min: schema.minimum, max: schema.maximum,
          step: schema.type === 'integer' ? 1 : 'any' })
      } else {
        input = h('span', null, t('unreadable'), ' (', schema.type, ')')
      }
      return h('label', null, h('span', null, schema.title || name, required ? ' *' : ''), input,
        schema.description && h('small', null, schema.description))
    }

    const approvalStyle = `
      .agy-approval-root{display:flex;flex-direction:column;align-items:center;padding:8px calc(var(--dsh-composer-side-clearance) + 16px) 12px}
      .agy-approval{box-sizing:border-box;width:100%;max-width:var(--dsh-chat-content-width);overflow:hidden;border:1px solid var(--dsw-alias-state-warn-secondary);border-radius:var(--dsw-radius-xl);background:var(--dsw-specific-input-major);box-shadow:var(--dsw-shadow-lv2);--dsh-scrollbar-thumb:var(--dsw-alias-scrollbar-bg-l2);--dsh-scrollbar-thumb-hover:var(--dsw-alias-scrollbar-hover-l2)}
      .agy-approval-strip{display:flex;align-items:center;gap:8px;padding:10px 16px;background:var(--dsw-alias-state-warn-tertiary);color:var(--dsw-alias-state-warn-primary);font-size:13px;line-height:18px}
      .agy-approval-body{display:flex;flex-direction:column;gap:6px;box-sizing:border-box;max-height:var(--dsh-composer-text-max-height);padding:12px 16px 0;overflow-y:auto;overflow-wrap:anywhere}
      .agy-approval-title{color:var(--dsw-alias-label-primary);font-size:15px;font-weight:500;line-height:24px}
      .agy-approval-command{color:var(--dsw-alias-label-tertiary);font:13px/20px var(--ds-font-family-code);white-space:pre-wrap;overflow-wrap:anywhere}
      .agy-approval-details>summary{cursor:pointer;color:var(--dsw-alias-label-secondary);font-size:13px;line-height:20px}
      .agy-approval-actions{display:flex;justify-content:flex-end;flex-wrap:wrap;gap:8px;padding:14px 16px}
      .agy-approval-actions button{max-width:100%;height:auto;min-height:32px;white-space:normal;overflow-wrap:anywhere}
      @media (hover:hover){.agy-approval-reject:hover:not(:disabled){background:var(--dsw-alias-interactive-bg-hover-danger);color:var(--dsw-alias-state-error-primary);border-color:transparent;--dsh-button-outline-color:transparent}}
    `

    function PermissionRequest({ pending, busy, respond, expanded, t, conversationT, openFile }) {
      const [answered, setAnswered] = React.useState(false)
      const { toolCall, options } = pending.params
      const primary = options.find(option => option.kind === 'allow_once')
      const command = toolCall.rawInput?.CommandLine
      const paths = toolCall.locations?.map(({ path, line }) => path + (line != null ? ':' + line : ''))
      const subject = command || (paths?.length ? paths.join('\n') : toolCall.rawInput?.Path)
      const title = toolCall.title || toolCall.kind || toolCall.toolCallId
      const hasDetails = toolCall.content?.length || toolCall.rawInput != null || toolCall.rawOutput != null
      const disabled = busy || answered
      async function answer(outcome) {
        if (disabled) return
        setAnswered(true)
        if (!await respond({ outcome })) setAnswered(false)
      }
      function renderOption(option) {
        return h(Button, {
          key: option.optionId, type: 'button', variant: option === primary ? 'primary' : 'outline',
          className: option.kind.startsWith('reject_') ? 'agy-approval-reject' : undefined, disabled,
          onClick: () => answer({ outcome: 'selected', optionId: option.optionId }),
        }, option.name)
      }
      return h('div', { className: 'agy-approval-root', 'data-approval-key': pending.id, 'aria-busy': disabled },
        h('section', { className: 'agy-approval', 'aria-label': t('allow') },
          h('div', { className: 'agy-approval-strip' }, h(StateDot, { state: disabled ? 'ongoing' : 'warning' }), t('waitingApproval')),
          h('div', { className: 'agy-approval-body', 'data-approval-scroll': '', tabIndex: 0, role: 'group', 'aria-label': t('approvalDetails') },
            h('div', { className: 'agy-approval-title' }, title === subject ? t('allow') : title),
            typeof subject === 'string' && h('div', { className: 'agy-approval-command' }, subject),
            Boolean(hasDetails) && h('details', { className: 'agy-approval-details', open: expanded },
              h('summary', null, t('detail')), h(ToolBody, { tool: toolCall, t, openFile, conversationT }))),
          h('div', { className: 'agy-approval-actions' },
            h(Button, { type: 'button', variant: 'outline', disabled, onClick: () => answer({ outcome: 'cancelled' }) }, t('cancel')),
            options.filter(option => option !== primary).map(renderOption), primary && renderOption(primary))))
    }

    function InputRequest({ pending, busy, act, expanded, t, conversationT, openFile }) {
      const { params, kind, id } = pending
      const respond = result => act({ type: 'respond', id, result })
      if (kind === 'permission') return h(PermissionRequest, { key: id, pending, busy, respond, expanded, t, conversationT, openFile })
      const schema = params.requestedSchema
      if (!schema) return h('section', { className: 'agy-request' }, params.message,
        h('button', { type: 'button', disabled: busy, onClick: () => respond({ action: 'decline' }) }, t('decline')))
      function submit(event) {
        event.preventDefault()
        const form = event.currentTarget
        const fields = new FormData(form)
        const content = Object.create(null)
        for (const [name, field] of Object.entries(schema.properties || {})) {
          if (field.type === 'array') {
            const values = fields.getAll(name)
            if (values.length < (field.minItems || 0) || values.length > (field.maxItems ?? Infinity)) {
              const input = form.elements.namedItem(name)
              input.setCustomValidity(t('required'))
              input.reportValidity()
              return
            }
            if (values.length || schema.required?.includes(name)) content[name] = values
          } else {
            const value = fields.get(name)
            if (value == null || value === '') continue
            content[name] = field.type === 'boolean' ? value === 'true'
              : field.type === 'integer' || field.type === 'number' ? Number(value) : value
          }
        }
        respond({ action: 'accept', content })
      }
      return h('form', { className: 'agy-request', onSubmit: submit,
        onInput: event => event.target.setCustomValidity?.('') },
        h('fieldset', { disabled: busy }, h('legend', null, params.message),
          Object.entries(schema.properties || {}).map(([name, field]) => h(Field, {
            key: name, name, schema: field, required: schema.required?.includes(name), t,
          })),
          h('div', { className: 'agy-actions' }, h('button', { type: 'submit' }, t('answer')),
            h('button', { type: 'button', onClick: () => respond({ action: 'decline' }) }, t('decline')),
            h('button', { type: 'button', onClick: () => respond({ action: 'cancel' }) }, t('cancel')))))
    }

    function useOperation() {
      const [busy, setBusy] = React.useState(false)
      const [failure, setFailure] = React.useState(null)
      const submitting = React.useRef(false)
      async function perform(operation) {
        if (submitting.current) return false
        submitting.current = true
        setBusy(true)
        setFailure(null)
        try { await operation(); return true }
        catch (cause) { setFailure(cause.message); return false }
        finally { submitting.current = false; setBusy(false) }
      }
      return { busy, failure, perform }
    }

    function ApprovalComposer({ feed, matched, t, conversationT }) {
      const { data, expanded, error } = React.useSyncExternalStore(feed.subscribe, feed.getSnapshot)
      const { busy, failure, perform } = useOperation()
      const item = data?.pending.find(request => request.id === matched.requestId)
      if (!item) return null
      const call = item.params.toolCall
      const recorded = data.history.findLast(({ update }) => update.toolCallId === call.toolCallId)?.update
      const toolCall = { ...recorded, ...Object.fromEntries(Object.entries(call).filter(([, value]) => value != null)) }
      const pending = { ...item, params: { ...item.params, toolCall } }
      return h(React.Fragment, null,
        h(InputRequest, { pending, t, conversationT, busy, expanded, act: action => perform(() => feed.control(action)) }),
        (failure || error || data.error) && h('div', { role: 'alert' }, failure || error || data.error))
    }

    function LiveActivity({ feed, useSession, useProjection, t, conversationT }) {
      const { data, expanded, error, connecting } = React.useSyncExternalStore(feed.subscribe, feed.getSnapshot)
      const running = useSession(state => state.running)
      const currentTurn = useProjection('turnOutline')?.at(-1)
      const { busy, failure, perform } = useOperation()
      const problem = error || data?.error
      if (!(running && currentTurn) && !data?.pending?.length && !failure && !problem) return null
      return h('div', { className: 'agy-panel agy-live' },
        running && currentTurn && h(TurnCards, { feed, turn: currentTurn, t, conversationT }),
        data?.pending?.filter(item => item.kind !== 'permission').map(item => h(InputRequest, { key: item.id, pending: item, busy, expanded, t,
          act: action => perform(() => feed.control(action)) })),
        failure && h('div', { role: 'alert' }, failure),
        problem && h('div', { role: 'alert' }, problem, ' ',
          h('button', { type: 'button', disabled: connecting, onClick: () => feed.ensureOpen().catch(feed.reportError) }, t('retry'))))
    }

    function ModePicker({ feed, t }) {
      const { data, ready, connecting } = React.useSyncExternalStore(feed.subscribe, feed.getSnapshot)
      const [open, setOpen] = React.useState(false)
      const [saving, setSaving] = React.useState(false)
      React.useEffect(() => { feed.ensureOpen().catch(feed.reportError) }, [feed])
      const option = data?.configOptions.find(item => item.type === 'select' && item.category === 'mode')
      const currentId = option ? option.currentValue : data?.modes?.currentModeId
      const modes = option
        ? pickerChoices(option).map(item => ({ id: item.value, name: item.name, description: item.description }))
        : data?.modes?.availableModes || []
      const current = modes.find(mode => mode.id === currentId)
      const caption = current?.name || currentId || t('mode')
      const label = currentId ? t('mode') + ' · ' + caption : caption
      const disabled = !ready || !modes.length || saving
      function choose(id) {
        setOpen(false)
        if (id === currentId || disabled) return
        setSaving(true)
        const action = option ? { type: 'configure', id: option.id, value: id } : { type: 'mode', id }
        feed.control(action).catch(feed.reportError).finally(() => setSaving(false))
      }
      return h(Menu, {
        open: open && !disabled, side: 'top', portal: true, selectedId: currentId,
        items: modes.map(mode => ({ id: mode.id, label: h('span', { title: mode.description }, mode.name) })),
        onSelect: choose, onClose: () => setOpen(false),
        anchor: h('button', { type: 'button', className: 'agy-mode-trigger', disabled,
          'aria-label': label, 'aria-haspopup': 'menu', 'aria-expanded': open && !disabled, 'aria-busy': connecting || saving,
          title: connecting ? t('connecting') : ready && !modes.length ? t('noModes') : label,
          onClick: () => setOpen(!open) },
          h(IconSlidersTwoOutlineRegular, { size: 14, 'aria-hidden': true }),
          h('span', { className: 'agy-mode-label' }, caption),
          h('span', { className: 'agy-mode-chevron', 'aria-hidden': true }, h(IconChevronDownOutlineRegular))),
      })
    }

    const pickerStyle = `
      [data-slot="conversation.input.right"]:has(.agy-model-trigger) + [data-slot="conversation.input.model"]{display:none!important}
      .agy-model-trigger{display:inline-flex;align-items:center;gap:.32rem;max-width:min(38vw,17rem);padding:4px 7px;border:0;border-radius:6px;background:transparent;color:inherit;font:inherit;cursor:pointer}
      .agy-model-trigger:hover{background:var(--dsw-alias-bg-hover,color-mix(in srgb,currentColor 8%,transparent))}
      .agy-model-trigger>span:first-child{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
      .agy-model-popup{position:fixed;inset:auto;box-sizing:border-box;margin:0;padding:12px;width:min(300px,calc(100vw - 16px));overflow:auto;overscroll-behavior:contain;background:var(--dsw-specific-menu,Canvas);color:var(--dsw-alias-label-primary,CanvasText);border:1px solid var(--dsw-alias-border-l1,GrayText);border-radius:10px;box-shadow:0 8px 30px #0003;font:inherit}
      .agy-model-popup fieldset{border:0;padding:0;margin:0;min-width:0}
      .agy-model-popup fieldset+fieldset{border-top:1px solid var(--dsw-alias-border-l1,GrayText);margin-top:8px;padding-top:8px}
      .agy-model-popup legend{font-size:.86em;font-weight:600;margin-bottom:4px;padding:0;opacity:.8}
      .agy-model-popup label{display:flex;align-items:center;gap:8px;padding:5px 6px;border-radius:5px;cursor:pointer;overflow-wrap:anywhere}
      .agy-model-popup label:hover,.agy-model-popup label:focus-within{background:var(--dsw-alias-bg-hover,color-mix(in srgb,currentColor 8%,transparent))}
      .agy-model-popup input{margin:0;accent-color:var(--dsw-alias-brand,#337acc)}
      .agy-model-popup p{margin:4px 0}
    `

    function pickerChoices(option) {
      return option?.options.flatMap(group => group.options || [group]) || []
    }

    function ModelPicker({ feed, t: translate }) {
      const { data, error } = React.useSyncExternalStore(feed.subscribe, feed.getSnapshot)
      const [visible, setVisible] = React.useState(false)
      const [busy, setBusy] = React.useState(false)
      const [failure, setFailure] = React.useState(null)
      const trigger = React.useRef(null)
      const popup = React.useRef(null)
      const changing = React.useRef(false)
      const id = React.useId()
      const configurable = data?.configOptions.filter(option => option.type === 'select' &&
        (option.category === 'model' || option.category === 'thought_level')) || []
      const model = configurable.find(option => option.category === 'model')
      const caption = pickerChoices(model).find(option => option.value === model.currentValue)?.name || translate('model')

      React.useEffect(() => {
        const panel = popup.current
        function toggle(event) {
          const open = event.newState === 'open'
          setVisible(open)
          if (open) load()
        }
        panel.addEventListener('toggle', toggle)
        return () => panel.removeEventListener('toggle', toggle)
      }, [])

      React.useLayoutEffect(() => {
        if (!visible) return
        const panel = popup.current
        function place() {
          const margin = 8
          const rect = trigger.current.getBoundingClientRect()
          const above = rect.top - margin * 2
          const below = window.innerHeight - rect.bottom - margin * 2
          const placeAbove = above >= below
          panel.style.maxHeight = Math.max(0, Math.min(470, placeAbove ? above : below)) + 'px'
          panel.style.left = Math.max(margin, Math.min(window.innerWidth - margin - panel.offsetWidth,
            rect.right - panel.offsetWidth)) + 'px'
          panel.style.top = (placeAbove ? Math.max(margin, rect.top - margin - panel.offsetHeight) : rect.bottom + margin) + 'px'
        }
        place()
        const observer = new ResizeObserver(place)
        observer.observe(panel)
        observer.observe(trigger.current)
        window.addEventListener('scroll', place, true)
        window.addEventListener('resize', place)
        panel.focus({ preventScroll: true })
        return () => {
          observer.disconnect()
          window.removeEventListener('scroll', place, true)
          window.removeEventListener('resize', place)
        }
      }, [visible])

      async function perform(operation) {
        if (changing.current) return
        changing.current = true
        setBusy(true)
        setFailure(null)
        try { await operation() }
        catch (cause) { setFailure(cause.message) }
        finally { changing.current = false; setBusy(false) }
      }
      function load() {
        return perform(() => feed.ensureOpen())
      }
      return h(React.Fragment, null,
        h('style', null, pickerStyle),
        h('button', { type: 'button', className: 'agy-model-trigger', ref: trigger, popovertarget: id,
          title: translate('model'), 'aria-label': model ? translate('model') + ' · ' + caption : caption,
          'aria-haspopup': 'dialog', 'aria-expanded': visible, 'aria-controls': id },
          h('span', null, caption), h('span', { 'aria-hidden': true }, '▾')),
        h('div', { id, popover: 'auto', role: 'dialog', 'aria-label': translate('model'), ref: popup,
          tabIndex: -1, className: 'agy-model-popup', onKeyDown: event => {
            if (event.key === 'Escape') {
              event.preventDefault()
              event.stopPropagation()
              popup.current.hidePopover()
              trigger.current.focus()
            }
          } },
          (busy && !configurable.length) && h('p', { role: 'status' }, translate('connecting')),
          (failure || error || data?.error) && h('div', { role: 'alert' },
            h('p', null, failure || error || data.error),
            h('button', { type: 'button', onClick: load, disabled: busy }, translate('retry'))),
          (!busy && !failure && !error && !data?.error && !configurable.length) && h('p', null, translate('noModels')),
          configurable.map(option => h('fieldset', { key: option.id, disabled: busy },
            h('legend', null, option.category === 'model' ? translate('model') : translate('effort')),
            pickerChoices(option).map(choice => h('label', { key: choice.value, title: choice.description },
              h('input', { type: 'radio', name: id + '-' + option.id, value: choice.value, checked: option.currentValue === choice.value,
                onChange: () => perform(() => feed.control({ type: 'configure', id: option.id, value: choice.value })) }),
              choice.name))))))
    }

    function apply(ctx) {
      ctx.effect(() => ctx.locale.register(NS, copy), 'AGY dictionaries')
      ctx.effect(() => {
        const sheet = document.createElement('style')
        sheet.textContent = style + approvalStyle
        document.head.append(sheet)
        return () => sheet.remove()
      }, 'AGY activity styles')
      const conversationT = ctx.locale.bind('conversation')
      const publishPermission = ctx.uiSession.registerPendingInteraction(() => 0)
      const feeds = new WeakMap()
      const owned = new Set()
      function feedFor(binding) {
        let result = feeds.get(binding)
        if (!result) {
          result = sessionFeed(binding.sessionId, publishPermission)
          feeds.set(binding, result)
          owned.add(result)
          binding.ctx.on('dispose', () => { owned.delete(result); result.dispose() })
        }
        return result
      }
      ctx.on('dispose', () => { for (const feed of owned) feed.dispose(); owned.clear() })
      ctx.on('connection/reset', () => { for (const feed of owned) feed.reconnect() })
      function agyBinding(id) {
        const binding = ctx.sessions.binding(id)
        return binding?.session.projections.faceOf('agentPreset').getSnapshot() === 'agy' ? binding : null
      }
      async function send(binding, line, attachments = []) {
        const result = await binding.session.prompt([{ type: 'text', text: line }, ...attachments], 'queue')
        if (!result.ok) throw result.error
      }
      const t = ctx.locale.bind(NS)
      function imageCommand() {
        return { name: 'agy-image', description: t('imagePrompt'), input: { hint: t('imageHint') } }
      }
      function commandClaim(binding, command) {
        if (!command) return
        let imageAttempt
        return { claim: {
          name: command.name, token: '/' + command.name + ' ', hint: command.input?.hint, attachments: true,
          async submit(args, _ctx, attachments) {
            try {
              if (command.name === 'agy-image') {
                if (!attachments.some(item => item.type === 'image')) return { kind: 'error', text: t('imageRequired') }
                const sameInput = imageAttempt?.text === args && attachments.length === imageAttempt.attachments.length &&
                  attachments.every((item, index) => {
                    const last = imageAttempt.attachments[index]
                    return item.type === last.type && item.receiptId === last.receiptId && item.data === last.data &&
                      item.mediaType === last.mediaType && item.name === last.name
                  })
                if (!sameInput) imageAttempt = { text: args, attachments, requestId: 'agy-image-' + crypto.randomUUID() }
                await feedFor(binding).control({ type: 'image-prompt', ...imageAttempt })
                imageAttempt = undefined
              } else {
                await send(binding, '/' + command.name + (args.trim() ? ' ' + args : ''), attachments)
              }
              return { kind: 'success' }
            } catch (error) {
              return { kind: 'error', text: error.message }
            }
          },
        } }
      }
      ctx.inject(['inputTriggers'], scope => {
        async function claimFor(session, token, signal) {
          const binding = agyBinding(session.sessionId)
          if (!binding) return
          if (token === '/agy-image') return commandClaim(binding, imageCommand())
          const commands = await feedFor(binding).commands(signal)
          return commandClaim(binding, commands.find(item => '/' + item.name === token))
        }
        scope.effect(() => scope.inputTriggers.registerSource({
          trigger: '/', name: 'AGY CLI', order: -10,
          async candidates(session, { query, position, signal }) {
            const binding = agyBinding(session.sessionId)
            if (!binding || position !== 'leading') return []
            const commands = query === 'agy-image' ? [imageCommand()] :
              [imageCommand(), ...(await feedFor(binding).commands(signal)).filter(cmd => cmd.name !== 'agy-image')]
            return commands.filter(cmd => cmd.name.toLowerCase().includes(query.toLowerCase()))
              .map(cmd => ({ name: cmd.name, section: 'AGY CLI', description: cmd.description, hint: cmd.input?.hint }))
          },
          onPick({ session, candidate }) {
            const binding = agyBinding(session.sessionId)
            if (binding) return commandClaim(binding, { name: candidate.name, input: { hint: candidate.hint } })
          },
          matchSpace(session, token) {
            const binding = agyBinding(session.sessionId)
            if (!binding) return
            if (token === '/agy-image') return commandClaim(binding, imageCommand())
            const command = feedFor(binding).getSnapshot().data?.commands.find(cmd => '/' + cmd.name === token)
            return commandClaim(binding, command)
          },
          matchClaim: async (session, token, signal) => (await claimFor(session, token, signal))?.claim,
          matchEnter: (session, line, signal) => claimFor(session, line.trim().split(/\s+/, 1)[0], signal),
        }))
      })
      ctx.inject(['shortcuts', 'inputTriggers'], scope => {
        const t = ctx.locale.bind(NS)
        scope.effect(() => scope.shortcuts.registerFixed({
          id: 'agy.toolDetails', label: () => t('tools'), keys: ['Ctrl', 'O'],
          bindings: [{ code: 'KeyO', modifiers: ['control'] }], group: 'input',
        }))
        // macOS 的编辑器会把 Ctrl+O 解释为插入换行，在编辑器消费按键之前处理 AGY 操作。
        scope.effect(() => {
          function toggleTools(event) {
            if (!event.ctrlKey || event.code !== 'KeyO' || event.repeat || event.isComposing ||
                event.keyCode === 229 || event.altKey || event.shiftKey || event.metaKey || event.defaultPrevented) return
            const target = event.target
            if (!(target instanceof Element) || target.closest('[role=dialog], [aria-modal=true], [inert], .xterm, [data-composer-composing]')) return
            const id = target.closest('[data-conversation-session]')?.dataset.conversationSession
            const binding = id && agyBinding(id)
            if (!binding) return
            event.preventDefault()
            event.stopPropagation()
            feedFor(binding).toggleTools()
          }
          window.addEventListener('keydown', toggleTools, true)
          return () => window.removeEventListener('keydown', toggleTools, true)
        })
        scope.effect(() => scope.shortcuts.observeFixedInput(input => {
          if (input.type !== 'keydown') return
          const { gesture, context } = input
          if (context.modal || context.region === 'terminal' || gesture.defaultPrevented || gesture.composing ||
              gesture.repeat || gesture.alt || gesture.shift || gesture.meta || gesture.secondCode) return
          const region = context.target?.closest('[data-conversation-session]')
          if (!region) return
          const binding = agyBinding(region.dataset.conversationSession)
          if (!binding) return
          const feed = feedFor(binding)
          if (gesture.code === 'Escape' && !gesture.control && binding.session.getSnapshot().running &&
              !scope.inputTriggers.sessionOf(binding.ctx).menu.getSnapshot().open && !feed.getSnapshot().data?.pending.length &&
              !context.target.closest('.agy-panel, [role=menu], [role=listbox], [role=dialog]')) {
            input.consume()
            binding.session.cancel().then(result => { if (!result.ok) feed.reportError(result.error) }, feed.reportError)
          }
        }))
      })
      function inject(sessionId) {
        const binding = ctx.sessions.binding(sessionId)
        return { feed: feedFor(binding), conversationT }
      }
      function agyOnly(Component) {
        return function AgySeat(props) {
          const preset = props.useProjection('agentPreset')
          return preset === 'agy' ? h(Component, { ...props, key: props.sessionId }) : null
        }
      }
      ctx.slots.inject('conversation.input.right', () => ctx.slots.register({
        name: 'conversation.input.right', id: 'agy-model', order: 100, locale: NS, inject,
      }, agyOnly(ModelPicker)))
      ctx.slots.inject('conversation.chat.turnTail', () => ctx.slots.register({
        name: 'conversation.chat.turnTail', id: 'agy-activity', locale: NS, inject,
      }, agyOnly(TurnCards)))
      ctx.slots.inject('conversation.input.dock', () => ctx.slots.register({
        name: 'conversation.input.dock', id: 'agy-live', locale: NS, inject,
      }, agyOnly(LiveActivity)))
      ctx.slots.inject('conversation.composer', () => ctx.slots.register({
        name: 'conversation.composer', priority: 1, locale: NS, inject,
        select: ({ pendingInteraction }) => pendingInteraction?.source === NS ? pendingInteraction : null,
      }, props => h(ApprovalComposer, { ...props, key: props.matched.key })))
      ctx.slots.inject('conversation.input.left', () => ctx.slots.register({
        name: 'conversation.input.left', id: 'agy-mode', order: -100, locale: NS, inject,
      }, agyOnly(ModePicker)))
    }
    return { inject: ['slots', 'sessions', 'locale', 'uiSession'], apply }
  },
})
