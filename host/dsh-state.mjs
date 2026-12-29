import { defineDomain, domainTable } from '@deepseek-ai/dsh-storage-domain'
import { z } from 'zod'

const json = z.json()
const recordSchema = z.object({
  sessionId: z.string().nullable(),
  cwd: z.string().nullable(),
  capabilities: json,
  configOptions: z.array(json),
  modes: json,
  commands: z.array(json),
  forwarded: z.array(z.string()).default([]),
  activityVersion: z.literal(1).optional(),
  history: z.array(z.object({ turn: z.number().int(), update: json })),
})

export const domainSpec = defineDomain({
  name: 'agy_cli',
  version: 1,
  tables: { conversations: domainTable(recordSchema) },
})

function emptyRecord() {
  return { sessionId: null, cwd: null, capabilities: {}, configOptions: [], modes: null, commands: [], forwarded: [], history: [], activityVersion: 1 }
}

// DSH Desktop 更新时最多等待 10 秒，给待办和会话长轮询留出返回响应的时间。
const longPollTimeoutMs = 5_000

export class RevisionSignal {
  revision = 0
  waiters = new Set()
  closed = false

  changed() {
    this.revision++
    for (const finish of this.waiters) finish()
  }

  close() {
    this.closed = true
    this.changed()
  }

  async wait(since, signal) {
    if (since !== this.revision || signal.aborted || this.closed) return
    await new Promise(resolve => {
      const finish = () => {
        clearTimeout(timer)
        this.waiters.delete(finish)
        signal.removeEventListener('abort', finish)
        resolve()
      }
      const timer = setTimeout(finish, longPollTimeoutMs)
      this.waiters.add(finish)
      signal.addEventListener('abort', finish, { once: true })
    })
  }
}

export class ConversationState extends RevisionSignal {
  constructor(id, table) {
    super()
    this.id = id
    this.table = table
    this.record = table.get(id) ?? emptyRecord()
    this.pending = new Map()
    this.error = null
    this.saving = null
    this.storageError = null
  }

  store(fields) {
    this.record = { ...this.record, ...fields }
    this.changed()
    if (!this.saving && !this.storageError) this.saving = this.saveChanges()
  }

  async saveChanges() {
    // 工具连续更新时，当前保存结束后直接写入最新状态。
    try {
      let written
      do {
        written = this.record
        await this.table.put(this.id, written)
      } while (this.record !== written)
    } catch (error) {
      this.storageError = error
      this.error = error.message
      this.changed()
    } finally {
      this.saving = null
    }
  }

  async flush() {
    await this.saving
    if (this.storageError) throw this.storageError
  }

  update(turn, update) {
    switch (update.sessionUpdate) {
      case 'available_commands_update':
        this.store({ commands: update.availableCommands })
        return
      case 'config_option_update':
        this.store({ configOptions: update.configOptions })
        return
      case 'current_mode_update':
        this.store({ modes: { ...this.record.modes, currentModeId: update.currentModeId } })
        return
    }
    const history = this.record.history.slice()
    const type = update.sessionUpdate
    // 同一次工具调用的增量保留已有字段；计划和用量按轮次更新。
    if (type === 'tool_call' || type === 'tool_call_update') {
      const position = history.findIndex(item => item.turn === turn &&
        item.update.toolCallId === update.toolCallId &&
        ['tool_call', 'tool_call_update'].includes(item.update.sessionUpdate))
      const changes = Object.fromEntries(Object.entries(update).filter(([, value]) => value != null))
      update = { ...history[position]?.update, ...changes, sessionUpdate: 'tool_call' }
      if (position >= 0) history[position] = { turn, update }
      else history.push({ turn, update })
    } else if (type === 'plan' || type === 'usage_update') {
      const position = history.findLastIndex(item => item.turn === turn && item.update.sessionUpdate === type)
      if (position >= 0) history[position] = { turn, update }
      else history.push({ turn, update })
    } else {
      history.push({ turn, update })
    }
    this.store({ history })
    return update
  }

  snapshot() {
    return { ...this.record, revision: this.revision, pending: [...this.pending.values()], error: this.error }
  }
}
