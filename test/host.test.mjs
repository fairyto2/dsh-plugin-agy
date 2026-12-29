import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { mkdir, mkdtemp, readFile, rm } from 'node:fs/promises'
import { resolve } from 'node:path'
import { test } from 'node:test'
import { Context } from '@deepseek-ai/cordis'
import { Storage } from '@deepseek-ai/dsh-storage'
import { DomainFacility } from '@deepseek-ai/dsh-storage-domain'
import { JsonStorageBackend } from '@deepseek-ai/dsh-storage-json'
import { parse } from 'yaml'
import { AgyBridge } from '../host/agy.mjs'
import { configureSystemProxy } from '../host/agy-proxy.mjs'
import { activityType, historicalActivities } from '../host/dsh-activity.mjs'
import { ConversationState, RevisionSignal, domainSpec } from '../host/dsh-state.mjs'

test('安装清单中的预设、客户端和翻译资源可以从本包读取', async () => {
  const manifestPath = import.meta.resolve('dsh-plugin-agy/package.json')
  const manifest = JSON.parse(await readFile(new URL(manifestPath), 'utf8'))
  const patch = parse(await readFile(new URL(manifest.dsh.bundle.patch, manifestPath), 'utf8'))
  const plugins = patch.flatMap(change => change.insert)
  assert.ok(plugins.some(plugin => plugin.name === manifest.name))
  const preset = plugins.find(plugin => plugin.name === '@deepseek-ai/dsh-agent-preset')
  assert.equal(preset.config.id, 'agy')
  assert.equal(preset.config.name, 'Antigravity CLI')
  const host = await import('dsh-plugin-agy')
  assert.equal(typeof host.apply, 'function')
  assert.ok(host.inject.includes('storageDomain'))
  assert.equal(manifest.dsh.client.platform, 'web')
  const client = await readFile(new URL(import.meta.resolve('dsh-plugin-agy/client')), 'utf8')
  assert.match(client, /window\.__ModuleLoader__\.load\(/)
  for (const language of ['zh', 'en']) {
    const url = import.meta.resolve('dsh-plugin-agy/locale/' + language + '.json')
    assert.equal(JSON.parse(await readFile(new URL(url), 'utf8')).meta.title, preset.config.name)
  }
})

test('工具增量按轮次合并，配置、用量和已转发消息随会话写入磁盘', async t => {
  const parent = resolve('.work/host-tests')
  await mkdir(parent, { recursive: true })
  const directory = await mkdtemp(resolve(parent, 'storage-'))
  const ctx = new Context()
  const storage = new Storage(ctx)
  const backend = new JsonStorageBackend(directory)
  const unregister = storage.backend.register('json', backend)
  const facility = new DomainFacility(ctx, { backend: 'json' })
  t.after(async () => {
    await facility.closeAll()
    unregister()
    await backend.close()
    await rm(directory, { recursive: true, force: true })
  })
  const domain = await facility.open(domainSpec)
  const id = randomUUID()
  const state = new ConversationState(id, domain.table('conversations'))
  const messageId = randomUUID()
  const path = resolve('package.json')
  const callId = randomUUID()
  const call = { sessionUpdate: 'tool_call', toolCallId: callId, kind: 'read', title: 'File package.json',
    rawInput: { Path: path }, locations: [{ path }], status: 'in_progress' }
  const result = await readFile(path, 'utf8')
  state.store({ sessionId: id, cwd: process.cwd(), forwarded: [messageId] })
  const revision = state.revision
  const nextUpdate = state.wait(revision, AbortSignal.timeout(5000))
  state.update(1, call)
  await nextUpdate
  assert.equal(state.revision, revision + 1)
  assert.equal(state.waiters.size, 0)
  const completed = state.update(1, { sessionUpdate: 'tool_call_update', toolCallId: callId, title: null,
    status: 'completed', rawOutput: result })
  assert.deepEqual(completed, { ...call, status: 'completed', rawOutput: result })
  state.update(2, call)
  state.update(1, { sessionUpdate: 'usage_update', used: 8, size: 1024 })
  const usage = { sessionUpdate: 'usage_update', used: 33, size: 1024 }
  state.update(1, usage)
  const configOptions = [{ id: 'mode', name: 'Mode', type: 'select', currentValue: 'default',
    options: [{ value: 'default', name: 'Default' }] }]
  state.update(1, { sessionUpdate: 'config_option_update', configOptions })
  await state.flush()
  await domain.close()

  const reopened = await facility.open(domainSpec)
  const restored = new ConversationState(id, reopened.table('conversations'))
  assert.deepEqual(restored.record.forwarded, [messageId])
  assert.deepEqual(restored.record.configOptions, configOptions)
  assert.deepEqual(restored.record.history, [
    { turn: 1, update: { ...call, status: 'completed', rawOutput: result } },
    { turn: 2, update: call },
    { turn: 1, update: usage },
  ])
  assert.deepEqual(restored.snapshot().pending, [])
  const controller = new AbortController()
  const waiting = restored.wait(restored.revision, controller.signal)
  controller.abort()
  await waiting
  assert.equal(restored.waiters.size, 0)

  await reopened.close()
  restored.store({ cwd: directory })
  await assert.rejects(restored.flush(), { code: 'closed' })
  assert.equal(restored.snapshot().error, restored.storageError.message)
})

test('旧活动只恢复一次，保留可确定的轮次和步骤，历史时间为空', () => {
  const call = { sessionUpdate: 'tool_call_update', toolCallId: 'read-1', status: 'completed' }
  const plan = { sessionUpdate: 'plan', entries: [] }
  const history = [
    { turn: 0, update: call }, { turn: 1, update: call }, { turn: 1, update: plan },
    { turn: 1, update: { sessionUpdate: 'usage_update', used: 1, size: 512 } },
    { turn: 2, update: call }, { turn: 3, update: call },
  ]
  const events = [
    { type: 'turn/start', data: { turn: 1 } }, { type: 'step/start', data: { turn: 1, step: 1 } },
    { type: 'turn/start', data: { turn: 2 } }, { type: 'step/start', data: { turn: 2, step: 1 } },
    { type: 'step/start', data: { turn: 2, step: 2 } }, { type: 'turn/start', data: { turn: 3 } },
    { type: activityType, data: { turn: 1, step: 1, update: plan } },
  ].map((event, seq) => ({ ...event, seq }))
  const recovered = historicalActivities(history, events)
  assert.deepEqual(recovered, [1, 2].map(turn => ({
    turn, step: turn === 1 ? 1 : null, anchorSeq: turn === 1 ? 1 : 2,
    historical: true, time: null, update: { ...call, sessionUpdate: 'tool_call' },
  })))
  assert.deepEqual(historicalActivities(history, events.concat(recovered.map(data => ({ type: activityType, data })))), [])
})

test('空闲长轮询在 DSH Desktop 更新检查的 10 秒期限内结束', { timeout: 10_000 }, async t => {
  const signal = new RevisionSignal()
  const before = signal.revision
  const pending = signal.wait(before, t.signal)
  assert.equal(signal.waiters.size, 1)
  await pending
  assert.equal(signal.revision, before)
  assert.equal(signal.waiters.size, 0)
})

test('长轮询在客户端中止或服务关闭后释放监听器', async () => {
  const signal = new RevisionSignal()
  const connection = new AbortController()
  const interrupted = signal.wait(signal.revision, connection.signal)
  assert.equal(signal.waiters.size, 1)
  connection.abort()
  await interrupted
  assert.equal(signal.waiters.size, 0)

  const connected = new AbortController().signal
  const closing = signal.wait(signal.revision, connected)
  assert.equal(signal.waiters.size, 1)
  signal.close()
  await closing
  await signal.wait(signal.revision, connected)
  assert.equal(signal.waiters.size, 0)
})

test('代理配置保留调用方传入的环境与例外地址', async () => {
  const env = { HTTPS_PROXY: 'http://127.0.0.1:3128', NO_PROXY: 'localhost,127.0.0.1', no_proxy: 'localhost,::1' }
  const original = { ...env }
  assert.equal(await configureSystemProxy(env), env)
  if (process.platform === 'darwin') {
    assert.equal(env.NO_PROXY, env.no_proxy)
    const exceptions = env.NO_PROXY.split(',')
    assert.equal(exceptions.length, new Set(exceptions).size)
    for (const address of ['localhost', '127.0.0.1', '127.0.0.0/8', '::1']) assert.ok(exceptions.includes(address))
  } else {
    assert.deepEqual(env, original)
  }
})

test('桥接拒绝无效的工作目录、命令和已关闭的会话', async () => {
  assert.throws(() => new AgyBridge({ cwd: '.' }), /绝对路径/)
  assert.throws(() => new AgyBridge({ cwd: resolve('package.json') }), /工作目录无效/)
  assert.throws(() => new AgyBridge({ cwd: process.cwd(), command: './agy' }), /可执行文件/)
  const bridge = new AgyBridge({ cwd: process.cwd() })
  assert.throws(() => bridge.respond(randomUUID(), {}), /请求已结束/)
  assert.throws(() => bridge.prompt('test'), /尚未连接/)
  await bridge.close()
  assert.throws(() => bridge.initialize(), /连接已关闭/)
})
