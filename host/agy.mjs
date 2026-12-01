import { spawn } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { realpathSync, statSync } from 'node:fs'
import { homedir } from 'node:os'
import { delimiter, isAbsolute, join } from 'node:path'
import { Readable, Writable } from 'node:stream'
import { ClientApp, PROTOCOL_VERSION, ndJsonStream } from '@agentclientprotocol/sdk'
import { fromJSONSchema } from 'zod'
import { configureSystemProxy } from './agy-proxy.mjs'

function agentEnvironment() {
  const keys = [
    'HOME', 'USER', 'LOGNAME', 'SHELL', 'LANG', 'LC_ALL', 'LC_CTYPE', 'TMPDIR',
    'SystemRoot', 'USERPROFILE', 'APPDATA', 'LOCALAPPDATA', 'TEMP', 'TMP', 'PATHEXT',
    'XDG_CONFIG_HOME', 'XDG_DATA_HOME', 'XDG_STATE_HOME', 'XDG_CACHE_HOME',
    'HTTP_PROXY', 'HTTPS_PROXY', 'ALL_PROXY', 'NO_PROXY',
    'http_proxy', 'https_proxy', 'all_proxy', 'no_proxy',
    'SSL_CERT_FILE', 'SSL_CERT_DIR', 'GEMINI_API_KEY',
    'GOOGLE_APPLICATION_CREDENTIALS', 'GOOGLE_CLOUD_PROJECT', 'GOOGLE_CLOUD_LOCATION',
  ]
  const env = Object.fromEntries(keys.filter(key => process.env[key] !== undefined)
    .map(key => [key, process.env[key]]))
  const paths = (process.env.PATH ?? '').split(delimiter).filter(isAbsolute)
  env.PATH = [...new Set([...paths, join(homedir(), '.local', 'bin')])].join(delimiter)
  return env
}

const cancelled = kind => kind === 'permission'
  ? { outcome: { outcome: 'cancelled' } }
  : { action: 'cancel' }

function validateAnswer({ kind, params }, result) {
  if (kind === 'permission') {
    if (result?.outcome?.outcome === 'cancelled') return
    if (result?.outcome?.outcome === 'selected'
      && params.options.some(option => option.optionId === result.outcome.optionId)) return
    throw new Error('请选择本次权限请求提供的选项')
  }
  if (result?.action === 'decline' || result?.action === 'cancel') return
  if (result?.action !== 'accept') throw new Error('无效的表单操作')
  fromJSONSchema({ type: 'object', ...params.requestedSchema }).parse(result.content ?? {})
}

// 短时限仅用于协议初始化和资源释放，会话执行时间由 AGY 管理。
const deadline = ms => ({ cancellationSignal: AbortSignal.timeout(ms), stopWaitingOnCancel: true })

export class AgyBridge {
  #child
  #connection
  #processClosed
  #handshake
  #opening
  #closing
  #pending = new Map()
  #ended = false

  constructor({ cwd, command = 'agy', onUpdate, onRequest, onRequestEnd, onExit }) {
    if (!isAbsolute(cwd)) throw new Error('AGY 工作目录须使用绝对路径')
    this.cwd = realpathSync(cwd)
    if (!statSync(this.cwd).isDirectory()) throw new Error('AGY 工作目录无效')
    if (command !== 'agy' && !isAbsolute(command)) throw new Error('AGY 可执行文件须使用绝对路径')
    this.command = command
    this.onUpdate = onUpdate
    this.onRequest = onRequest
    this.onRequestEnd = onRequestEnd
    this.onExit = onExit
  }

  #ask(kind, { params, signal }) {
    if (this.#ended || signal.aborted) return cancelled(kind)
    const id = randomUUID()
    return new Promise((resolve, reject) => {
      const abort = () => this.#finish(id, cancelled(kind))
      const dispose = () => signal.removeEventListener('abort', abort)
      this.#pending.set(id, { kind, params, resolve, dispose })
      signal.addEventListener('abort', abort, { once: true })
      try {
        this.onRequest({ id, kind, params })
      } catch (error) {
        this.#pending.delete(id)
        dispose()
        reject(error)
      }
    })
  }

  #finish(id, result) {
    const request = this.#pending.get(id)
    if (!request) return
    this.#pending.delete(id)
    request.dispose()
    request.resolve(result)
    this.onRequestEnd?.(id)
  }

  #cancelRequests() {
    for (const [id, { kind }] of this.#pending) this.#finish(id, cancelled(kind))
  }

  respond(id, result) {
    const request = this.#pending.get(id)
    if (!request) throw new Error('该 AGY 请求已结束')
    validateAnswer(request, result)
    this.#finish(id, result)
  }

  initialize() {
    if (this.#ended) throw new Error('AGY 连接已关闭')
    this.#handshake ??= this.#connect()
    return this.#handshake
  }

  async #connect() {
    const env = await configureSystemProxy(agentEnvironment())
    if (this.#ended) throw new Error('AGY 连接已关闭')
    const child = spawn(this.command, ['acp', '--dangerously-skip-permissions'], {
      cwd: this.cwd, env, stdio: ['pipe', 'pipe', 'ignore'], windowsHide: true,
    })
    this.#child = child
    this.#processClosed = new Promise(resolve => child.once('close', resolve))
    let spawnError
    const started = new Promise((resolve, reject) => {
      child.once('spawn', resolve)
      child.once('error', error => {
        spawnError = error
        reject(error)
      })
    })
    child.once('close', (code, signal) => {
      const expected = this.#ended
      this.#ended = true
      const error = spawnError ?? new Error(`AGY 进程已退出（${signal ?? code}）`)
      this.#connection?.close(error)
      this.#cancelRequests()
      if (!expected) this.onExit?.(error)
    })
    await started
    if (this.#ended) throw new Error('AGY 连接已关闭')
    const app = new ClientApp()
      .onNotification('session/update', ({ params }) => this.onUpdate?.(params))
      .onRequest('session/request_permission', context => this.#ask('permission', context))
      .onRequest('elicitation/create', context => this.#ask('elicitation', context))
    this.#connection = app.connect(ndJsonStream(Writable.toWeb(child.stdin), Readable.toWeb(child.stdout)))
    const info = await this.#connection.agent.request('initialize', {
      protocolVersion: PROTOCOL_VERSION,
      clientInfo: { name: 'dsh-plugin-agy', title: 'DeepSeek Harness', version: '0.1.3' },
      clientCapabilities: { elicitation: { form: {} }, session: { compaction: {}, notices: {} } },
    }, deadline(60_000))
    if (info.protocolVersion !== PROTOCOL_VERSION) throw new Error(`AGY ACP 协议版本不兼容（${info.protocolVersion}）`)
    this.agentCapabilities = info.agentCapabilities
    return info
  }

  start({ sessionId } = {}) {
    this.#opening ??= this.#start(sessionId)
    return this.#opening
  }

  async #start(sessionId) {
    try {
      await this.initialize()
      const params = { cwd: this.cwd, mcpServers: [] }
      if (sessionId && !this.agentCapabilities.sessionCapabilities?.resume) {
        throw new Error('当前 AGY 版本不支持恢复已有会话')
      }
      const result = sessionId
        ? await this.#connection.agent.request('session/resume', { ...params, sessionId })
        : await this.#connection.agent.request('session/new', params)
      this.sessionId = sessionId ?? result.sessionId
      return { ...result, sessionId: this.sessionId, agentCapabilities: this.agentCapabilities }
    } catch (error) {
      await this.close()
      if (error.code === -32000) {
        throw Object.assign(new Error('AGY 需要登录，请在运行 DSH 的账号下执行 agy acp --login。', { cause: error }), { code: error.code })
      }
      throw error
    }
  }

  #session() {
    if (!this.sessionId || this.#ended) throw new Error('AGY 会话尚未连接')
    return { sessionId: this.sessionId }
  }

  prompt(blocks) {
    const params = this.#session()
    const prompt = typeof blocks === 'string' ? [{ type: 'text', text: blocks }] : blocks
    if (!Array.isArray(prompt) || !prompt.length) throw new Error('AGY 提示内容为空')
    return this.#connection.agent.request('session/prompt', { ...params, prompt })
  }

  async cancel() {
    const params = this.#session()
    await this.#connection.agent.notify('session/cancel', params)
    this.#cancelRequests()
  }

  configure(configId, value) {
    const params = this.#session()
    if (typeof value === 'boolean') params.type = 'boolean'
    return this.#connection.agent.request('session/set_config_option', { ...params, configId, value })
  }

  setMode(modeId) {
    const params = this.#session()
    return this.#connection.agent.request('session/set_mode', { ...params, modeId })
  }

  close() {
    this.#closing ??= this.#shutdown()
    return this.#closing
  }

  async #shutdown() {
    const active = !this.#ended
    this.#ended = true
    this.#cancelRequests()
    try {
      if (active && this.sessionId && this.agentCapabilities?.sessionCapabilities?.close) {
        await this.#connection.agent.request('session/close', { sessionId: this.sessionId }, deadline(3_000))
      }
    } finally {
      this.#connection?.close()
      if (this.#child && this.#child.exitCode === null && this.#child.signalCode === null) {
        this.#child.kill('SIGTERM')
        const force = setTimeout(() => this.#child.kill('SIGKILL'), 2_000)
        try { await this.#processClosed } finally { clearTimeout(force) }
      }
    }
  }
}
