import { Readable } from 'node:stream'
import { LlmAdapter, resolveRetryPolicy } from '@deepseek-ai/dsh-llm'
import { AgyBridge } from './agy.mjs'
import { activityType, historicalActivities } from './dsh-activity.mjs'
import { ConversationState, RevisionSignal } from './dsh-state.mjs'
import { promptBlocks } from './input.mjs'

const retryPolicy = resolveRetryPolicy({ mode: 'normal', maxRetries: 0 }, 'agy')

function rememberToolStep(entry, { turn, step, anchorSeq, update }, seq) {
  if (update.sessionUpdate === 'tool_call') entry.toolSteps.set(update.toolCallId, { turn, step, anchorSeq: anchorSeq ?? seq })
}

export class AgyExecution extends LlmAdapter {
  constructor(ctx, table, command, appendPluginRecord) {
    super()
    this.ctx = ctx
    this.table = table
    this.command = command
    this.appendPluginRecord = appendPluginRecord
    this.sessions = new Map()
    this.pendingChanges = new RevisionSignal()
    this.messages = new WeakMap()
  }

  providerRetryPolicy() { return retryPolicy }

  pendingSnapshot() {
    const pending = []
    for (const [sessionId, { state }] of this.sessions) {
      for (const { id, kind } of state.pending.values()) pending.push({ sessionId, id, kind })
    }
    return { revision: this.pendingChanges.revision, pending }
  }

  async resolveModel(provider, model) {
    return { provider, id: model, name: 'AGY CLI', inputModalities: ['text', 'image'] }
  }

  isAgy(agent) {
    return this.ctx.sessionProjections.stateOf(agent.session, 'agentPreset') === 'agy'
  }

  async forAgent(agent) {
    if (!this.isAgy(agent)) throw new Error('当前会话未选择 AGY CLI')
    let entry = this.sessions.get(agent.id)
    if (!entry) {
      const state = new ConversationState(agent.id, this.table)
      entry = { agent, state, bridge: null, opening: null, output: null, turn: 0, step: null, toolSteps: new Map(), steer: null }
      this.sessions.set(agent.id, entry)
      entry.restore = this.restoreActivity(entry).catch(error => {
        if (this.sessions.get(agent.id) === entry) this.sessions.delete(agent.id)
        throw error
      })
    }
    if (entry.agent !== agent) throw new Error('旧会话连接正在关闭，请重新连接')
    await entry.restore
    if (this.sessions.get(agent.id) !== entry) throw new Error('DSH 会话已关闭')
    return entry
  }

  appendActivity(entry, data) {
    const seq = this.appendPluginRecord(entry.agent.session, activityType, data)
    rememberToolStep(entry, data, seq)
  }

  async restoreActivity(entry) {
    const { agent, state } = entry
    const migrate = state.record.activityVersion !== 1
    const history = state.record.history
    if (migrate ? history.length : history.some(({ update }) => update.sessionUpdate === 'tool_call')) {
      const observation = await this.ctx.sessionQuery.observeSession(agent.id, { projectionMode: 'none' })
      try {
        if (this.sessions.get(agent.id)?.agent !== agent) throw new Error('DSH 会话已关闭')
        for (const { type, data, seq } of observation.events) {
          if (type === activityType) rememberToolStep(entry, data, seq)
        }
        if (migrate) {
          for (const data of historicalActivities(history, observation.events)) this.appendActivity(entry, data)
        }
      } finally {
        observation[Symbol.dispose]()
      }
      if (migrate) await this.ctx.sessions.flush(agent.session)
    }
    if (migrate) {
      state.store({ activityVersion: 1 })
      await state.flush()
    }
  }

  async open(entry) {
    if (!entry.opening) {
      entry.state.error = null
      const opening = this.connect(entry).catch(error => {
        if (entry.opening === opening) {
          entry.state.error = error.message
          entry.state.changed()
          entry.opening = null
        }
        throw error
      })
      entry.opening = opening
    }
    return entry.opening
  }

  async connect(entry) {
    const { state, agent } = entry
    await state.flush()
    const cwd = await this.ctx.workingDirectory.ensure(agent)
    if (this.sessions.get(agent.id) !== entry) throw new Error('DSH 会话已关闭')
    if (state.record.cwd && state.record.cwd !== cwd) throw new Error('AGY 会话的工作目录与当前工作区不一致')
    const bridge = new AgyBridge({
      command: this.command, cwd,
      onUpdate: ({ sessionId, update }) => {
        if (entry.bridge !== bridge || (bridge.sessionId && bridge.sessionId !== sessionId)) return
        const type = update.sessionUpdate
        if ((type === 'agent_message_chunk' || type === 'agent_thought_chunk') && update.content?.type === 'text') {
          entry.output?.push({ type: type === 'agent_message_chunk' ? 'text' : 'reasoning', text: update.content.text })
        } else if (type === 'tool_call' || type === 'tool_call_update' || type === 'plan') {
          if (!bridge.sessionId) return
          const step = (type === 'tool_call_update' && entry.toolSteps.get(update.toolCallId)) || entry.step
          if (!step) return
          const snapshot = state.update(step.turn, update)
          this.appendActivity(entry, { ...step, update: snapshot })
        } else {
          state.update(entry.turn, update)
        }
      },
      onRequest: request => {
        if (entry.bridge !== bridge || this.sessions.get(agent.id) !== entry) throw new Error('DSH 会话已关闭')
        state.pending.set(request.id, request)
        state.changed()
        this.pendingChanges.changed()
      },
      onRequestEnd: id => {
        state.pending.delete(id)
        state.changed()
        if (this.sessions.get(agent.id) === entry) this.pendingChanges.changed()
      },
      onExit: error => {
        if (entry.bridge !== bridge) return
        state.error = error.message
        state.changed()
        entry.output?.destroy(error)
        entry.bridge = null
        entry.opening = null
      },
    })
    entry.bridge = bridge
    try {
      const info = await bridge.start({ sessionId: state.record.sessionId ?? undefined })
      if (this.sessions.get(agent.id) !== entry) throw new Error('DSH 会话已关闭')
      state.store({
        sessionId: info.sessionId, cwd, capabilities: info.agentCapabilities,
        configOptions: info.configOptions ?? state.record.configOptions,
        modes: info.modes ?? state.record.modes,
      })
      await state.flush()
      return bridge
    } catch (error) {
      if (entry.bridge === bridge) entry.bridge = null
      await bridge.close()
      throw error
    }
  }

  steer(agent, message) {
    const entry = this.sessions.get(agent.id)
    if (!entry?.steer || message.source.kind !== 'user' || message.source.principal) return
    if (!agent.inbox.nextStep.some(item => item.id === message.id)) return
    entry.steer(message)
  }

  async admit(agent, turn, step, decision) {
    const entry = await this.forAgent(agent)
    const forwarded = new Set(entry.state.record.forwarded)
    const remaining = decision.messages.filter(message => !forwarded.delete(message.id))
    const messages = remaining.filter(message => message.source?.kind === 'user')
    if (messages.some(message => message.source.principal)) throw new Error('只有 DSH 所有者可以运行本机 AGY CLI')
    if (remaining.length < decision.messages.length) {
      entry.state.store({ forwarded: [...forwarded] })
      await entry.state.flush()
      if (!messages.length) return { ...decision, messages: [] }
    }
    this.messages.set(agent, { turn, step, messages })
    return { ...decision, messages: remaining }
  }

  async *stream(options) {
    const agent = this.ctx.agents.get(options.sessionId)
    if (!agent || options.purpose || !this.isAgy(agent)) throw new Error('AGY 需要独立的 AGY CLI 会话')
    const entry = await this.forAgent(agent)
    const input = this.messages.get(agent)
    this.messages.delete(agent)
    if (!input?.messages.length) throw new Error('AGY 没有收到当前轮次的用户消息')
    const state = entry.state
    entry.turn = input.turn
    const { signal } = options
    signal?.throwIfAborted()
    const output = new Readable({ objectMode: true, read() {} })
    let stopTimer
    const abort = () => {
      const bridge = entry.bridge
      if (bridge) {
        let cancel
        if (bridge.sessionId) {
          cancel = bridge.cancel()
        } else {
          entry.bridge = null
          entry.opening = null
          cancel = bridge.close()
        }
        cancel.catch(error => output.destroy(error))
        stopTimer = setTimeout(() => {
          if (entry.bridge !== bridge) return
          entry.bridge = null
          entry.opening = null
          bridge.close().catch(error => output.destroy(error))
        }, 3000)
      }
    }
    entry.output = output
    signal?.addEventListener('abort', abort, { once: true })
    let reason
    const run = async () => {
      const bridge = await this.open(entry)
      const cwd = await this.ctx.workingDirectory.ensure(agent, signal)
      if (cwd !== state.record.cwd) throw new Error('AGY 会话的工作目录已变更')
      signal?.throwIfAborted()
      const prepare = batch => promptBlocks(this.ctx.attachments, batch, bridge.agentCapabilities.promptCapabilities, signal)
      const blocks = await prepare(input.messages)
      signal?.throwIfAborted()
      const steering = []
      const started = new Set()
      let preparation = Promise.resolve()
      entry.step = { turn: input.turn, step: input.step }
      const primary = bridge.prompt(blocks)
      entry.steer = message => {
        if (started.has(message.id) || state.record.forwarded.includes(message.id)) return
        started.add(message.id)
        // 按输入顺序完成附件准备和发送，允许多个 ACP 请求并行等待答复。
        let delivery
        preparation = preparation.then(async () => {
          const extra = await prepare([message])
          signal?.throwIfAborted()
          if (!agent.inbox.nextStep.some(item => item.id === message.id)) return
          state.store({ forwarded: [...state.record.forwarded, message.id] })
          await state.flush()
          agent.session.append('user/message', message, { surfaceOp: 'append' })
          delivery = bridge.prompt(extra)
          delivery.catch(() => {})
        })
        const item = preparation.then(() => delivery)
        item.catch(() => {})
        steering.push(item)
      }
      for (const message of agent.inbox.nextStep) this.steer(agent, message)
      try {
        reason = (await primary).stopReason
        // 用户仍可在前一条追加指令执行期间继续输入。
        for (const item of steering) {
          const result = await item
          if (result) reason = result.stopReason
        }
      } finally {
        entry.steer = null
        entry.step = null
      }
      await state.flush()
      output.push(null)
    }
    const done = run().catch(error => output.destroy(error))
    let index = -1
    let block
    try {
      for await (const part of output) {
        if (!block || block.type !== part.type) {
          if (block) yield { type: 'block-end', index, block }
          index++
          block = { type: part.type, text: '' }
          yield { type: 'block-start', index, blockType: block.type }
        }
        block.text += part.text
        yield { type: part.type === 'text' ? 'text-delta' : 'reasoning-delta', index, text: part.text }
      }
      if (block) yield { type: 'block-end', index, block }
      if (reason === 'cancelled') {
        yield { type: 'finish', reason: { kind: 'aborted', failure: { code: 'ABORTED', message: 'AGY 已取消当前请求' } } }
      } else if (reason === 'max_tokens' || reason === 'max_turn_requests') {
        yield { type: 'finish', reason: { kind: 'max-tokens' } }
      } else if (reason === 'end_turn') {
        yield { type: 'finish', reason: { kind: 'stop' } }
      } else {
        throw new Error(`AGY 已结束本轮（${reason}）`)
      }
    } finally {
      signal?.removeEventListener('abort', abort)
      clearTimeout(stopTimer)
      entry.output = null
      await done
    }
  }

  async disposeAgent(agent) {
    const entry = this.sessions.get(agent.id)
    if (!entry || entry.agent !== agent) return
    this.sessions.delete(agent.id)
    if (entry.state.pending.size) this.pendingChanges.changed()
    entry.state.close()
    await entry.bridge?.close()
    await Promise.allSettled([entry.restore, entry.opening])
    await entry.state.flush()
  }
}
