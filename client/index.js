window.__ModuleLoader__.load({
  id: 'dsh-plugin-agy',
  factory(require) {
    const React = require('react')
    const { defineStore } = require('@deepseek-ai/dsh-client-store')
    const {
      Button, DiffBlock, DisclosureRow, IconApiOutlineRegular, IconBrowseOutlineRegular, IconCheckOutlineRegular,
      IconChevronDownOutlineRegular, IconChevronLeftOutlineRegular, IconChevronRightOutlineRegular, IconChevronUpOutlineRegular, IconCloseOutlineRegular,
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
        answer: '提交回答', decline: '拒绝回答', cancel: '取消',
        copy: '复制', copied: '已复制', wrap: '自动换行', unwrap: '关闭换行', code: '代码',
        expand: '展开其余行', collapse: '收起', footnotes: '脚注', detail: '详细信息',
        pending: '待处理', in_progress: '执行中', completed: '已完成', failed: '失败', interrupted: '已中断',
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
        answer: 'Submit', decline: 'Decline', cancel: 'Cancel',
        copy: 'Copy', copied: 'Copied', wrap: 'Wrap lines', unwrap: 'Disable wrapping', code: 'Code',
        expand: 'Show remaining lines', collapse: 'Collapse', footnotes: 'Footnotes', detail: 'Details',
        pending: 'Pending', in_progress: 'In progress', completed: 'Completed', failed: 'Failed', interrupted: 'Interrupted',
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
      .agy-panel>[role=alert] button,.agy-card button{font:inherit;color:inherit;border:1px solid color-mix(in srgb,currentColor 28%,transparent);border-radius:6px;padding:3px 9px;background:transparent;cursor:pointer}
      .agy-panel button:disabled{opacity:.55;cursor:default}
      .agy-card{border-inline-start:2px solid color-mix(in srgb,currentColor 28%,transparent);margin:8px 0;padding:4px 0 4px 12px}
      .agy-card pre{overflow:auto;max-height:300px;white-space:pre-wrap;tab-size:4}.agy-card img{max-width:100%;max-height:48vh;object-fit:contain}
      .agy-status{opacity:.76;font-size:.9em}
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
        throw Object.assign(new Error(message || String(response.status)), { status: response.status })
      }
      return response.json()
    }

    function watchPendingInteractions(ctx) {
      const publish = ctx.uiSession.registerPendingInteraction(item => item.kind === 'question' ? 1 : 0)
      const published = new Map()
      let controller
      let retryTimer

      function reconcile(pending) {
        // 同类请求依次处理，审批和提问之间的显示优先级由 DSH 决定。
        const next = new Map()
        for (const item of pending) {
          const slot = item.sessionId + ':' + item.kind
          if (!next.has(slot)) next.set(slot, item)
        }
        for (const [slot, entry] of published) {
          if (next.get(slot)?.id === entry.id) continue
          entry.remove()
          published.delete(slot)
        }
        for (const [slot, { sessionId, id, kind }] of next) {
          if (published.has(slot)) continue
          const remove = publish({
            sessionId, requestId: id, source: NS, key: 'agy-' + kind + ':' + sessionId + ':' + id,
            kind: kind === 'permission' ? 'approval' : 'question',
          }, async () => {})
          published.set(slot, { id, remove })
        }
      }

      async function refresh() {
        clearTimeout(retryTimer)
        controller?.abort()
        const current = new AbortController()
        controller = current
        let revision
        while (!current.signal.aborted) {
          let snapshot
          try {
            const path = revision === undefined ? 'pending' : 'pending?since=' + revision
            snapshot = await request(path, { signal: current.signal })
          } catch (error) {
            if (current.signal.aborted) return
            if (error.status === 401 || error.status === 403) reconcile([])
            else retryTimer = setTimeout(refresh, 2000)
            return
          }
          if (current.signal.aborted) return
          reconcile(snapshot.pending)
          revision = snapshot.revision
        }
      }
      ctx.on('connection/reset', () => { void refresh() })
      refresh()
      return () => {
        controller.abort()
        clearTimeout(retryTimer)
        reconcile([])
      }
    }

    // 一个 DSH 会话的多个轮次共用长轮询，最后一个视图卸载时终止请求。
    function sessionFeed(id) {
      const listeners = new Set()
      let snapshot = { data: null, error: null, expanded: false, ready: false, connecting: false }
      let opening
      let controller
      let generation = 0
      const query = '?' + new URLSearchParams({ sessionId: id })
      function publish(value) {
        snapshot = { ...snapshot, ...value }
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

    const activityEvent = 'plugin:agy/activity'

    function trajectoryNode(context, data, anchor = context.start.event) {
      return {
        key: context.key, kind: context.kind, id: context.id, target: 'trajectory',
        anchorSeq: anchor.data.anchorSeq ?? anchor.seq, location: context.start.location, data,
      }
    }

    function activityTime(event) {
      return event.data.historical ? null : event.time
    }

    function trajectoryCallId(event) {
      return JSON.stringify([event.data.turn, event.data.update.toolCallId])
    }

    function callBlock(event) {
      const { update } = event.data
      return {
        kind: 'tool-call', callId: trajectoryCallId(event),
        name: update.name || update.title || update.kind || update.toolCallId,
        argsRaw: update.rawInput === undefined ? '' : JSON.stringify(update.rawInput),
      }
    }

    function outputBlocks(update) {
      const stdout = update.rawOutput?.output
      const content = (update.content ?? []).map(item => item.type === 'content' ? item.content : item)
        .filter(block => !(typeof stdout === 'string' && block.type === 'text' && block.text === stdout))
      if (update.rawOutput !== undefined) {
        const text = typeof update.rawOutput === 'string' ? update.rawOutput : JSON.stringify(update.rawOutput, null, 2)
        if (!content.some(block => block.type === 'text' && block.text === text)) content.unshift({ type: 'text', text })
      }
      return content
    }

    function commandProgress(update) {
      if (update.kind !== 'execute' || update.status !== 'in_progress') return ''
      const stdout = typeof update.rawOutput === 'string' ? update.rawOutput : update.rawOutput?.output
      const text = (update.content ?? []).filter(item => item.type === 'content' && item.content.type === 'text')
        .map(item => item.content.text).filter(value => value && value !== stdout)
      if (typeof stdout === 'string' && stdout) text.unshift(stdout)
      return text.join('\n\n')
    }

    function activityContext(context, text) {
      const event = context.start.event
      return trajectoryNode(context, { kind: 'node', node: {
        kind: 'context', seq: event.data.anchorSeq ?? event.seq, time: activityTime(event),
        content: [{ type: 'text', text }], source: { kind: 'plugin', plugin: 'agy' },
        producer: { role: 'inject', label: 'AGY' }, form: 'snapshot',
      } })
    }

    function interruptedTurn(context, turn) {
      const end = context.start.location.turn?.end
      if (end?.data.turn === turn && ['aborted', 'error', 'interrupted', 'forked'].includes(end.data.reason.kind)) return end
    }

    function registerTrajectory(ctx, t) {
      const forTools = identify => ({
        [activityEvent]: event => event.data.update.sessionUpdate === 'tool_call'
          ? { id: identify(event), role: 'start' } : null,
      })
      ctx.uiConversation.events.register({
        kind: 'agy-trajectory-tool', target: 'trajectory',
        match: forTools(trajectoryCallId),
        start: (_context, match) => match.event, update: (_context, match) => match.event,
        buildViewNode(context) {
          const event = context.state
          const { turn, step, update } = event.data
          const { callId, name, argsRaw } = callBlock(event)
          const start = context.start.event
          const final = update.status === 'failed' || update.status === 'completed'
          const interrupted = !final && interruptedTurn(context, turn)
          const failed = interrupted || update.status === 'failed' || (update.kind === 'execute' &&
            Number.isInteger(update.rawOutput?.exit_code) && update.rawOutput.exit_code !== 0)
          const root = { callId, name, subCalls: [] }
          if (!final && !interrupted) {
            const progress = commandProgress(update)
            if (progress) return activityContext(context, t('output') + ' · ' + name + '\n\n' + progress)
            return trajectoryNode(context, { kind: 'tool', root: {
              ...root, phase: 'start', argsRaw, turn, step: step ?? 0, time: activityTime(start),
            } })
          }
          const code = update.rawOutput?.exit_code
          return trajectoryNode(context, { kind: 'tool', root: {
            ...root, kind: 'tool-result', seq: event.data.anchorSeq ?? event.seq, time: interrupted?.time ?? activityTime(event),
            call: { name, argsRaw }, callTime: activityTime(start), isError: Boolean(failed),
            ...(interrupted ? { error: { name: t('interrupted'), code: interrupted.data.reason.kind } }
              : failed && Number.isInteger(code) && { error: { name, code: String(code) } }),
            content: outputBlocks(update),
          } })
        },
      })
      // 原生轨迹通过助手节点里的调用标识确定轮次。无编号组保留真实助手步骤的选择键和请求计数。
      function collectCalls(previous, { event }) {
        const blocks = previous?.blocks ?? new Map()
        const { update, anchorSeq } = event.data
        return {
          blocks: update.sessionUpdate === 'plan' ? blocks : new Map(blocks).set(update.toolCallId, callBlock(event)),
          seq: Math.max(previous?.seq ?? 0, anchorSeq ?? event.seq),
        }
      }
      ctx.uiConversation.events.register({
        kind: 'agy-trajectory-turn-calls', target: 'trajectory',
        match: { [activityEvent]: event => ({ id: String(event.data.turn), role: 'start' }) },
        start: (_context, match) => collectCalls(undefined, match),
        update: (context, match) => collectCalls(context.state, match),
        buildViewNode(context) {
          const event = context.start.event
          const { blocks, seq } = context.state
          if (!blocks.size) return null
          // Context 行跟随下一条助手节点确定所属轮次，因此调用组排在本轮观察之后。
          return { ...trajectoryNode(context, { kind: 'node', node: {
            kind: 'assistant', seq, time: activityTime(event), turn: event.data.turn, step: 0,
            blocks: [...blocks.values()],
          } }), anchorSeq: seq }
        },
      })
      ctx.uiConversation.events.register({
        kind: 'agy-trajectory-plan', target: 'trajectory',
        match: { [activityEvent]: event => event.data.update.sessionUpdate === 'plan'
          ? { id: String(event.data.turn), role: 'start' } : null },
        start: (_context, match) => match.event, update: (_context, match) => match.event,
        buildViewNode(context) {
          const { entries } = context.state.data.update
          const text = [t('plan'), ...entries.map(entry => entry.content + ' · ' + t(entry.status))].join('\n')
          return activityContext(context, text)
        },
      })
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

    const questionStyle = `
      .agy-question-frame{display:flex;justify-content:center;padding:6px calc(var(--dsh-composer-side-clearance) + 16px) 10px}
      .agy-question{box-sizing:border-box;display:flex;flex-direction:column;width:100%;max-width:var(--dsh-chat-content-width);max-height:min(60vh,520px);min-width:0;margin:0;padding:0 0 10px;color:var(--dsw-alias-label-primary);background:var(--dsw-specific-input-major);border-radius:var(--dsw-radius-xl);box-shadow:var(--dsw-elevation-panel);--dsw-elevation-stroke-color:var(--dsw-alias-border-l2-darkmode-thin);overflow:hidden}
      .agy-question-header,.agy-question-footer,.agy-question-nav,.agy-question-actions{display:flex;align-items:center;gap:6px}
      .agy-question-header,.agy-question-footer{flex:none;justify-content:space-between}
      .agy-question-header{align-items:flex-start;gap:16px;padding:20px 16px 0 24px}
      .agy-question-header .agy-question-nav{flex:none;gap:4px}
      .agy-question-heading{min-width:0;max-height:min(18vh,110px);overflow-y:auto;overscroll-behavior:contain;overflow-wrap:anywhere}.agy-question-heading h2{margin:0;font-size:16px;font-weight:500;line-height:22px}
      .agy-question-caption,.agy-question-description{color:var(--dsw-alias-label-secondary);font-size:13px;line-height:18px}
      .agy-question-heading .agy-question-caption{margin-bottom:5px;font-size:11px;line-height:16px;color:var(--dsw-alias-label-tertiary)}
      .agy-question-icon,.agy-question-choice{font:inherit;color:inherit;cursor:pointer;background:transparent;border:0}
      .agy-question-icon{display:inline-grid;place-items:center;width:24px;height:24px;padding:0;border-radius:50%;color:var(--dsw-alias-label-tertiary)}
      .agy-question :is(.agy-question-icon,.agy-question-choice):hover:not(:disabled){background:var(--dsw-alias-interactive-bg-hover)}
      .agy-question :is(.agy-question-icon,.agy-question-choice):focus-visible{outline:2px solid var(--dsw-alias-state-business-primary);outline-offset:-2px}
      .agy-question :is(.agy-question-icon,.agy-question-choice):disabled{cursor:default;opacity:.48}
      .agy-question-body{flex:1 1 auto;min-height:0;margin-top:8px;padding:4px 12px;overflow-y:auto;overscroll-behavior:contain;--dsh-scrollbar-thumb:var(--dsw-alias-scrollbar-bg-l2);--dsh-scrollbar-thumb-hover:var(--dsw-alias-scrollbar-hover-l2)}
      .agy-question-description{margin:4px 8px 8px;white-space:pre-wrap;overflow-wrap:anywhere}
      .agy-question-choice,.agy-question-other{display:flex;align-items:flex-start;box-sizing:border-box;gap:8px;width:100%;min-height:40px;padding:8px 12px 8px 8px;border:1px solid transparent;border-radius:var(--dsw-radius-md);text-align:start}
      .agy-question-choice[role=radio][aria-checked=true],.agy-question-other:focus-within,.agy-question-other:has(textarea:not(:placeholder-shown)){background:var(--dsw-alias-interactive-bg-hover);border-color:var(--dsw-alias-border-l2)}
      .agy-question-marker{box-sizing:border-box;display:inline-grid;place-items:center;flex:0 0 20px;height:20px;margin-top:2px;border-radius:var(--dsw-radius-xs);background:var(--dsw-alias-bg-overlay);color:var(--dsw-alias-label-secondary);font-size:12px;font-weight:500;line-height:18px}
      [role=checkbox]>.agy-question-marker{background:transparent}
      [role=checkbox]>.agy-question-marker:before{content:'';grid-area:1/1;width:14px;height:14px;border:.5px solid var(--dsw-alias-border-l4);border-radius:var(--dsw-radius-xs)}
      [role=checkbox][aria-checked=true]>.agy-question-marker:before{background:var(--dsw-alias-label-primary);border-color:var(--dsw-alias-label-primary)}
      .agy-question-marker>svg{grid-area:1/1}[role=checkbox]>.agy-question-marker>svg{color:var(--dsw-alias-label-primary-foreground)}
      .agy-question-choice-copy{min-width:0;display:flex;flex-wrap:wrap;align-items:baseline;gap:2px 6px;overflow-wrap:anywhere;font-size:14px;font-weight:500;line-height:24px}
      .agy-question-choice-copy small{color:var(--dsw-alias-label-tertiary);font:inherit;font-weight:400}
      .agy-question-answer{box-sizing:border-box;width:100%;min-width:0;padding:8px 12px;color:inherit;background:var(--dsw-alias-bg-module-platform);border:.5px solid var(--dsw-alias-border-l4);border-radius:var(--dsw-radius-lg);font:inherit;font-size:14px;line-height:24px}
      textarea.agy-question-answer{field-sizing:content;resize:none;min-height:64px;max-height:144px}
      .agy-question-other .agy-question-answer{flex:1;border:0;padding:0;outline:none;background:transparent;min-height:24px}
      .agy-question-footer{flex-wrap:wrap;column-gap:12px;row-gap:4px;margin-top:12px;padding:0 10px 0 18px}
      .agy-question-progress{white-space:nowrap;word-spacing:-2px;padding:0 4px;font-size:14px;font-weight:500;line-height:24px;color:var(--dsw-alias-label-secondary);font-variant-numeric:tabular-nums}
      .agy-question-actions{margin-inline-start:auto;flex-wrap:wrap;gap:12px;justify-content:flex-end}
      .agy-question-error{flex:1 1 100%;margin:2px 0;color:var(--dsw-alias-state-error-primary);font-size:13px}
      @media(max-width:720px){.agy-question-header{padding:10px 12px 0 18px}.agy-question-heading h2{font-size:15px;line-height:21px}.agy-question-body{padding:4px 8px}.agy-question-choice,.agy-question-other{padding:8px 6px}.agy-question-footer{align-items:flex-end;padding:0 10px}}
      @media(max-width:480px){.agy-question-frame{padding-inline:8px}.agy-question-actions{gap:6px}}
    `

    function optionsOf(field) {
      if (field.type === 'boolean') return [true, false].map(value => ({ const: value, title: String(value) }))
      const choices = field.items || field
      return choices.oneOf || choices.anyOf || choices.enum?.map((value, i) => ({
        const: value, title: choices.enumNames?.[i] ?? value,
      }))
    }

    function questionPages(schema) {
      const fields = Object.entries(schema?.properties || {}).map(([name, field]) => ({
        name, field, title: field.title || name, choices: optionsOf(field), required: schema.required?.includes(name) === true,
      }))
      const companions = new Map()
      const prefix = 'Optional free-form answer to: '
      for (const item of fields) {
        if (item.field.type !== 'string' || item.choices || item.field.title !== 'Other' || !item.field.description?.startsWith(prefix)) continue
        const prompt = item.field.description.slice(prefix.length)
        const matches = fields.filter(question => question.choices && (question.title === prompt || question.field.description === prompt))
        if (matches.length === 1) {
          const target = matches[0]
          const group = companions.get(target) || []
          group.push(item)
          companions.set(target, group)
        }
      }
      const merged = new Set()
      for (const [question, items] of companions) {
        if (items.length !== 1) continue
        question.other = items[0]
        merged.add(items[0])
      }
      return fields.filter(item => !merged.has(item))
    }

    function QuestionAnswer({ item, value, change, disabled, questionT, other }) {
      const { name, field, title, required } = item
      const attributes = { className: 'agy-question-answer', name, 'aria-label': title, required, disabled,
        value: value ?? '', onChange: event => change(event.currentTarget.value) }
      if (field.type === 'number' || field.type === 'integer') return h('input', {
        ...attributes, type: 'number', min: field.minimum, max: field.maximum, step: 'any',
      })
      const type = { email: 'email', uri: 'url', date: 'date', 'date-time': 'text' }[field.format]
      if (type) return h('input', { ...attributes, type, placeholder: field.format === 'date-time' ? 'YYYY-MM-DDTHH:mm:ssZ' : undefined })
      const area = h('textarea', { ...attributes, rows: 1, placeholder: questionT('custom.placeholder') })
      return other ? h('label', { className: 'agy-question-other' },
        h('span', { className: 'agy-question-marker', 'aria-hidden': true }, h(IconEditOutlineRegular, { size: 14 })), area) : area
    }

    function questionError(item, value, input, t, questionT) {
      const { field, required, choices } = item
      const incomplete = questionT('error.incomplete')
      if (value == null) return required ? incomplete : null
      if (input?.validity.badInput) return input.validationMessage
      if (value === '' && !choices) return required ? incomplete : null
      if (field.type === 'array') {
        if (!Array.isArray(value) || !choices) return t('unreadable')
        if (value.length < (field.minItems ?? 0) || value.length > (field.maxItems ?? Infinity)) return t('required')
        return value.some(entry => !choices.some(option => option.const === entry)) ? incomplete : null
      }
      if (choices && !choices.some(option => option.const === value)) return incomplete
      if (input && !input.validity.valid) return input.validationMessage
      if (field.type === 'number' || field.type === 'integer') {
        const number = Number(value)
        return !Number.isFinite(number) || (field.type === 'integer' && !Number.isInteger(number)) ||
          number < (field.minimum ?? -Infinity) || number > (field.maximum ?? Infinity) ? incomplete : null
      }
      if (field.type === 'string') {
        const length = [...value].length
        if (length < (field.minLength ?? 0) || length > (field.maxLength ?? Infinity) ||
          (field.pattern && !new RegExp(field.pattern, 'u').test(value))) return incomplete
        if (field.format === 'date-time') {
          const calendar = document.createElement('input')
          calendar.type = 'datetime-local'
          calendar.value = value.slice(0, 19).toUpperCase()
          if (!calendar.value || !/(?:[Zz]|[+-]\d\d:\d\d)$/.test(value) || !Number.isFinite(Date.parse(value))) return incomplete
        }
      }
      return null
    }

    function QuestionForm({ pending, disabled, respond, t, questionT, useStore, actions }) {
      const schema = pending.params.requestedSchema
      const pages = React.useMemo(() => questionPages(schema), [schema])
      const draft = useStore(state => state.draft?.requestId === pending.id ? state.draft : undefined)
      const defaults = React.useMemo(() => Object.fromEntries(Object.entries(schema?.properties || {})
        .filter(([, field]) => field.default != null).map(([name, field]) => [name, field.default])), [schema])
      const values = draft?.values ?? defaults
      const index = draft?.index ?? 0
      const [collapsed, setCollapsed] = React.useState(false)
      const [error, setError] = React.useState(null)
      const frame = React.useRef(null)
      const current = pages[index]
      const pageId = React.useId()
      const last = index === pages.length - 1
      const title = current?.title || pending.params.message
      const valueOf = (answers, name) => Object.hasOwn(answers, name) ? answers[name] : undefined
      function navigate(next, answers = values) {
        actions.save(pending.id, next, answers)
        setError(null)
      }
      function update(name, value) {
        navigate(index, { ...values, [name]: value })
      }
      function validate(page, answers) {
        for (const item of [page, page.other].filter(Boolean)) {
          const value = valueOf(answers, item.name)
          const input = frame.current.querySelector('[name="' + CSS.escape(item.name) + '"]')
          const message = questionError(item, value, input, t, questionT)
          if (message) {
            actions.save(pending.id, pages.indexOf(page), answers)
            setError(message)
            return false
          }
        }
        return true
      }
      function advance(answers, submit) {
        if (!submit) {
          if (validate(current, answers)) navigate(index + 1, answers)
          return
        }
        const content = Object.create(null)
        for (const page of pages) {
          if (!validate(page, answers)) return
          for (const item of [page, page.other].filter(Boolean)) {
            const value = valueOf(answers, item.name)
            if (value == null || (value === '' && !item.choices)) continue
            content[item.name] = ['number', 'integer'].includes(item.field.type) ? Number(value) : value
          }
        }
        respond({ action: 'accept', content })
      }
      function choose(item, option) {
        const answer = valueOf(values, item.name)
        const selected = Array.isArray(answer) ? answer : []
        const multiple = item.field.type === 'array'
        const choice = multiple ? (selected.includes(option.const) ? selected.filter(value => value !== option.const) : [...selected, option.const]) : option.const
        const answers = { ...values, [item.name]: choice }
        if (multiple && !item.required && choice.length === 0) delete answers[item.name]
        if (!multiple && !last) advance(answers, false)
        else navigate(index, answers)
      }
      function skip() {
        const next = { ...values }
        delete next[current.name]
        if (current.other) delete next[current.other.name]
        navigate(index, next)
        advance(next, last)
      }
      function icon(Icon, label, click, unavailable, props) {
        return h('button', { type: 'button', className: 'agy-question-icon', 'aria-label': label, title: label,
          disabled: disabled || unavailable, onClick: click, ...props }, h(Icon, { size: 16, 'aria-hidden': true }))
      }
      function renderField(item) {
        const value = valueOf(values, item.name)
        const multiple = item.field.type === 'array'
        if (!item.choices && item.field.type === 'array') return h('p', null, t('unreadable'))
        if (!item.choices && !['string', 'integer', 'number'].includes(item.field.type)) return h('p', null, t('unreadable'))
        if (!item.choices) return h(QuestionAnswer, { item, value, disabled, questionT, change: next => update(item.name, next) })
        return h('div', { role: multiple ? 'group' : 'radiogroup', 'aria-label': item.title },
          item.choices.map((option, i) => {
            const checked = multiple ? value?.includes(option.const) === true : value === option.const
            return h('button', { key: option.const, type: 'button', className: 'agy-question-choice', disabled,
              role: multiple ? 'checkbox' : 'radio', 'aria-checked': checked, 'aria-label': option.title,
              onClick: () => choose(item, option) },
              h('span', { className: 'agy-question-marker', 'aria-hidden': true }, multiple
                ? checked && h(IconCheckOutlineRegular, { size: 12 }) : i + 1),
              h('span', { className: 'agy-question-choice-copy' }, option.title, option.description && h('small', null, option.description)))
          }))
      }
      function keydown(event) {
        if (event.key !== 'Enter' || event.shiftKey || event.altKey || event.ctrlKey || event.metaKey ||
          event.nativeEvent.isComposing || event.keyCode === 229) return
        if (!event.target.matches('textarea, input')) return
        event.preventDefault()
        advance(values, last)
      }
      const caption = pending.params.message
      const showCaption = caption && caption !== title && !/^The agent has \d+ questions?\.?$/i.test(caption.trim())
      return h('div', { className: 'agy-question-frame', ref: frame }, h('form', { className: 'agy-question', noValidate: true,
        'data-question-key': pending.id, 'aria-labelledby': pageId, 'aria-busy': disabled,
        onKeyDown: keydown, onSubmit: event => { event.preventDefault(); if (!disabled) advance(values, last || !current) } },
      h('header', { className: 'agy-question-header' },
        h('div', { className: 'agy-question-heading' }, showCaption && h('div', { className: 'agy-question-caption' }, caption),
          h('h2', { id: pageId }, title)),
        h('div', { className: 'agy-question-nav' },
          icon(collapsed ? IconChevronUpOutlineRegular : IconChevronDownOutlineRegular, questionT(collapsed ? 'nav.maximize' : 'nav.minimize'),
            () => setCollapsed(!collapsed), false, { 'aria-expanded': !collapsed }),
          icon(IconCloseOutlineRegular, questionT('nav.cancel'), () => respond({ action: 'cancel' })))),
      h('div', { className: 'agy-question-body', 'data-question-scroll': '', hidden: collapsed },
        schema?.description && schema.description !== caption && h('p', { className: 'agy-question-description' }, schema.description),
        pages.map((page, i) => h('div', { key: page.name, hidden: index !== i },
          page.field.description && page.field.description !== page.title && h('p', { className: 'agy-question-description' }, page.field.description),
          renderField(page),
          page.other && h(QuestionAnswer, { item: page.other, other: true, disabled, questionT, value: valueOf(values, page.other.name),
            change: next => update(page.other.name, next) })))),
      !collapsed && h('footer', { className: 'agy-question-footer' },
        current && h('div', { className: 'agy-question-nav' },
          icon(IconChevronLeftOutlineRegular, questionT('nav.prev'), () => navigate(index - 1), index === 0),
          h('span', { className: 'agy-question-progress' }, (index + 1) + ' / ' + pages.length),
          icon(IconChevronRightOutlineRegular, questionT('nav.next'), () => navigate(index + 1), last)),
        h('div', { className: 'agy-question-actions' },
          h(Button, { type: 'button', variant: 'outline', disabled, onClick: () => respond({ action: 'decline' }) }, t('decline')),
          current && !current.required && !current.other?.required && h(Button, { type: 'button', variant: 'outline', disabled, onClick: skip }, questionT('action.skip')),
          schema && h(Button, { type: 'submit', variant: 'primary', disabled }, last || !current ? t('answer') : questionT('action.next'))),
        error && h('div', { className: 'agy-question-error', role: 'alert' }, error))))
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

    function PermissionRequest({ pending, history, disabled, respond, expanded, t, conversationT, openFile }) {
      const { toolCall: call, options } = pending.params
      const recorded = history.findLast(({ update }) => update.toolCallId === call.toolCallId)?.update
      const toolCall = { ...recorded, ...Object.fromEntries(Object.entries(call).filter(([, value]) => value != null)) }
      const primary = options.find(option => option.kind === 'allow_once')
      const command = toolCall.rawInput?.CommandLine
      const paths = toolCall.locations?.map(({ path, line }) => path + (line != null ? ':' + line : ''))
      const subject = command || (paths?.length ? paths.join('\n') : toolCall.rawInput?.Path)
      const title = toolCall.title || toolCall.kind || toolCall.toolCallId
      const hasDetails = toolCall.content?.length || toolCall.rawInput != null || toolCall.rawOutput != null
      function renderOption(option) {
        return h(Button, {
          key: option.optionId, type: 'button', variant: option === primary ? 'primary' : 'outline',
          className: option.kind.startsWith('reject_') ? 'agy-approval-reject' : undefined, disabled,
          onClick: () => respond({ outcome: { outcome: 'selected', optionId: option.optionId } }),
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
            h(Button, { type: 'button', variant: 'outline', disabled, onClick: () => respond({ outcome: { outcome: 'cancelled' } }) }, t('cancel')),
            options.filter(option => option !== primary).map(renderOption), primary && renderOption(primary))))
    }

    function InteractionComposer({ feed, matched, t, conversationT, questionT, useStore, actions }) {
      const { data, expanded, error } = React.useSyncExternalStore(feed.subscribe, feed.getSnapshot)
      const [busy, setBusy] = React.useState(false)
      const [failure, setFailure] = React.useState(null)
      const submitting = React.useRef(false)
      const pending = data?.pending.find(request => request.id === matched.requestId)
      React.useEffect(() => () => {
        const snapshot = feed.getSnapshot().data
        if (snapshot && !snapshot.pending.some(request => request.id === matched.requestId)) actions.clear(matched.requestId)
      }, [feed, matched.requestId, actions])
      if (!pending) return null
      async function respond(result) {
        if (submitting.current) return
        submitting.current = true
        setBusy(true)
        setFailure(null)
        try {
          await feed.control({ type: 'respond', id: pending.id, result })
          actions.clear(pending.id)
        } catch (cause) {
          submitting.current = false
          setBusy(false)
          setFailure(cause.message)
        }
      }
      return h(React.Fragment, null,
        pending.kind === 'permission'
          ? h(PermissionRequest, { pending, history: data.history, disabled: busy, respond, expanded, t, conversationT })
          : h(QuestionForm, { pending, disabled: busy, respond, t, questionT, useStore, actions }),
        (failure || error || data.error) && h('div', { role: 'alert' }, failure || error || data.error))
    }

    function LiveActivity({ feed, useSession, useProjection, t, conversationT }) {
      const { data, error, connecting } = React.useSyncExternalStore(feed.subscribe, feed.getSnapshot)
      const running = useSession(state => state.running)
      const currentTurn = useProjection('turnOutline')?.at(-1)
      const problem = error || data?.error
      if (!(running && currentTurn) && !problem) return null
      return h('div', { className: 'agy-panel agy-live' },
        running && currentTurn && h(TurnCards, { feed, turn: currentTurn, t, conversationT }),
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
        sheet.textContent = style + approvalStyle + questionStyle
        document.head.append(sheet)
        return () => sheet.remove()
      }, 'AGY activity styles')
      const conversationT = ctx.locale.bind('conversation')
      const questionT = ctx.locale.bind('question')
      ctx.inject(['uiConversation'], scope => registerTrajectory(scope, scope.locale.bind(NS)))
      const questionDrafts = defineStore({
        init: () => ({ draft: null }), persist: 'agy.questions.v1',
        actions: {
          save(state, requestId, index, values) { state.draft = { requestId, index, values } },
          clear(state, requestId) { if (state.draft?.requestId === requestId) state.draft = null },
        },
      })
      ctx.effect(() => watchPendingInteractions(ctx), 'AGY pending interactions')
      const feeds = new WeakMap()
      const owned = new Set()
      function feedFor(binding) {
        let result = feeds.get(binding)
        if (!result) {
          result = sessionFeed(binding.sessionId)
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
        name: 'conversation.composer', priority: 1, locale: NS, store: questionDrafts, inject,
        select: ({ pendingInteraction }) => pendingInteraction?.source === NS ? pendingInteraction : null,
      }, props => h(InteractionComposer, { ...props, questionT, key: props.matched.key })))
      ctx.slots.inject('conversation.input.left', () => ctx.slots.register({
        name: 'conversation.input.left', id: 'agy-mode', order: -100, locale: NS, inject,
      }, agyOnly(ModePicker)))
    }
    return { inject: ['slots', 'sessions', 'locale', 'uiSession'], apply }
  },
})
