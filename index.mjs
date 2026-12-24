import { AgyExecution } from './host/dsh-execution.mjs'
import { domainSpec } from './host/dsh-state.mjs'
import { imageAdmissions, submitImages } from './host/dsh-images.mjs'

export const name = 'agy-cli'
export const inject = ['agents', 'llm', 'attachments', 'fileUploads', 'sessionProjections', 'sessionController', 'sessionQuery', 'sessions', 'loader', 'workingDirectory', 'connection', 'storageDomain']
const agyRoute = { provider: 'agy-cli', model: 'agy' }

function json(body, status = 200) {
  return Response.json(body, { status, headers: { 'cache-control': 'no-store' } })
}

function route(ctx, path, method, handle) {
  ctx.effect(() => ctx.connection.fetch.register({
    path, methods: [method], requestBody: 'buffered',
    async fetch(request) {
      try {
        return json(await handle(request))
      } catch (error) {
        return json({ error: error.message }, error instanceof SyntaxError || error instanceof TypeError ? 400 : 409)
      }
    },
  }))
}

export async function apply(ctx, config = {}) {
  const sessionModule = await ctx.loader.import('@deepseek-ai/dsh-session')
  // DSH 0.3 将会话记录的写入接口迁移到了 session-store。
  const { appendPluginRecord } = sessionModule.appendPluginRecord
    ? sessionModule
    : await ctx.loader.import('@deepseek-ai/dsh-session-store')
  const domain = await ctx.storageDomain.open(domainSpec)
  const execution = new AgyExecution(ctx, domain.table('conversations'), config.command ?? 'agy', appendPluginRecord)
  const closing = new Set()
  ctx.effect(() => async () => {
    try {
      await Promise.all([...execution.sessions.values()].map(entry => execution.disposeAgent(entry.agent)))
      await Promise.all([...closing])
    } finally {
      execution.pendingChanges.close()
      await domain.close()
    }
  })
  ctx.llm.registerAdapter(['agy-cli'], execution)
  await ctx.sessionProjections.register(imageAdmissions)
  // DSH 0.2.2 在第一步开始前固定模型。此时用户已发送消息，会话预设也已确定。
  ctx.on('agent/status', ({ agent, status }) => {
    if (status === 'running' && agent.model && execution.isAgy(agent)) agent.model.select(agyRoute)
  }, { prepend: true })
  ctx.on('agent/pre-step', async ({ agent, turn, step }, next) => {
    const decision = await next()
    return decision.kind === 'enter' && execution.isAgy(agent)
      ? execution.admit(agent, turn, step, decision)
      : decision
  }, { prepend: true })
  ctx.on('agent/request', ({ agent }, next) => !agent.model && execution.isAgy(agent)
    ? agyRoute
    : next(), { prepend: true })
  ctx.on('agent/inbox/inserted', ({ agent, message }) => execution.steer(agent, message))
  ctx.on('agent/disposed', ({ agent }) => {
    const operation = execution.disposeAgent(agent)
    closing.add(operation)
    operation.then(() => closing.delete(operation), error => {
      closing.delete(operation)
      ctx.logger.error(error)
    })
  })

  async function session(id) {
    if (typeof id !== 'string' || !id.length) throw new TypeError('缺少 DSH 会话标识')
    const result = await ctx.sessionController.resolveAgent(id)
    if (result.error) throw result.error
    return execution.forAgent(result.agent)
  }

  route(ctx, '/api/agy/state', 'GET', async request => {
    const params = new URL(request.url).searchParams
    const entry = await session(params.get('sessionId'))
    if (params.has('since')) await entry.state.wait(Number(params.get('since')), request.signal)
    return entry.state.snapshot()
  })
  route(ctx, '/api/agy/pending', 'GET', async request => {
    const since = new URL(request.url).searchParams.get('since')
    if (since !== null) {
      const revision = Number(since)
      if (!/^\d+$/.test(since) || !Number.isSafeInteger(revision)) throw new TypeError('待办版本必须是非负整数')
      await execution.pendingChanges.wait(revision, request.signal)
    }
    return execution.pendingSnapshot()
  })
  route(ctx, '/api/agy/control', 'POST', async request => {
    const { sessionId, action } = await request.json()
    const entry = await session(sessionId)
    const { state } = entry
    if (action?.type === 'image-prompt') {
      await submitImages(ctx, entry, action, request.signal)
    } else if (action?.type === 'respond') {
      if (!entry.bridge || !state.pending.has(action.id)) throw new Error('此交互请求已结束')
      entry.bridge.respond(action.id, action.result)
    } else {
      if (!['open', 'configure', 'mode'].includes(action?.type)) throw new TypeError('未知 AGY 操作')
      const bridge = await execution.open(entry)
      if (action.type === 'configure') {
        const result = await bridge.configure(action.id, action.value)
        if (result.configOptions) state.store({ configOptions: result.configOptions })
      } else if (action.type === 'mode') {
        await bridge.setMode(action.id)
        state.store({ modes: { ...state.record.modes, currentModeId: action.id } })
      }
      await state.flush()
    }
    return { ok: true }
  })
}
