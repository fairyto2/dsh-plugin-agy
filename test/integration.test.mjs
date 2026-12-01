import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { mkdir, mkdtemp, readFile } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'
import { before, test } from 'node:test'
import { setTimeout as delay } from 'node:timers/promises'
import { fileURLToPath } from 'node:url'

const workspaces = resolve('.work/integration-tests')
let origin
let headers

before(async () => {
  assert.ok(process.env.DSH_TEST_LAUNCH_LOG, '请指定独立 DSH 测试实例的启动日志')
  const log = await readFile(process.env.DSH_TEST_LAUNCH_LOG, 'utf8')
  const login = [...log.matchAll(/http:\/\/127\.0\.0\.1:\d+\/\?token=[\w.-]+/g)].at(-1)?.[0]
  assert.ok(login, '没有找到本机 DSH 实例的登录链接')
  origin = new URL(login).origin
  const response = await fetch(login, { redirect: 'manual', signal: AbortSignal.timeout(10000) })
  const cookies = response.headers.getSetCookie().map(line => line.split(';')[0])
  assert.ok(cookies.length, 'DSH 测试实例没有返回登录凭据')
  headers = { cookie: cookies.join('; '), origin, 'content-type': 'application/json' }
  await mkdir(workspaces, { recursive: true })
})

async function request(path, { body, status = 200 } = {}) {
  const response = await fetch(origin + '/api/' + path, {
    headers, signal: AbortSignal.timeout(15000),
    ...(body === undefined ? {} : { method: 'POST', body: JSON.stringify(body) }),
  })
  const json = await response.json()
  assert.equal(response.status, status, json.error || path)
  return json
}

async function rpc(method, payload) {
  const { result } = await request(method, { body: {
    type: 'client-request', rpcId: randomUUID(), method, payload: { args: { request: payload } },
  } })
  if (!result.ok) throw new Error(method + ' ' + JSON.stringify(result.error))
  return result.value
}

async function until(label, read, predicate) {
  const deadline = Date.now() + 30000
  do {
    const value = await read()
    if (predicate(value)) return value
    await delay(100)
  } while (Date.now() < deadline)
  assert.fail('等待超时：' + label)
}

async function session() {
  const cwd = await mkdtemp(resolve(workspaces, 'workspace-'))
  const { sessionId } = await rpc('session/create', { cwd, agentPreset: 'agy' })
  const state = () => request('agy/state?' + new URLSearchParams({ sessionId }))
  const control = (action, status = 200) => request('agy/control', { body: { sessionId, action }, status })
  await control({ type: 'open' })
  const { configOptions } = await state()
  assert.equal(configOptions.find(option => option.category === 'model')?.currentValue, 'mock-standard',
    '当前实例未使用测试模型')
  const prompt = (text, mode = 'queue', requestId = randomUUID()) => rpc('session/prompt', {
    sessionId, requestId, mode, content: [{ type: 'text', text }],
  })
  async function events() {
    const { asOfSeq } = await rpc('session/projections', { sessionId })
    if (asOfSeq < 0) return []
    const { records } = await rpc('session/page', {
      address: { kind: 'session', sessionId }, throughSeq: asOfSeq, maxMessages: 100,
    })
    return records.map(record => record.event ?? record)
  }
  async function finish(count = 1, kind = 'completed') {
    const history = await until('DSH 轮次结束', events, log => log.filter(e => e.type === 'turn/end').length >= count)
    const end = history.filter(e => e.type === 'turn/end')[count - 1]
    assert.equal(end.data.reason.kind, kind, JSON.stringify(end.data.reason))
    return history
  }
  return { id: sessionId, state, control, prompt, finish }
}

function replies(events) {
  return events.filter(e => e.type === 'assistant/message' && e.data.message.source.provider === 'agy-cli')
    .map(e => e.data.message.content.filter(part => part.type === 'text').map(part => part.text).join(''))
}

test('会话日志按轮次记录 AGY 计划与命令，DSH 不重复调度已经执行的工具', async () => {
  const s = await session()
  await s.prompt('activity')
  await s.finish()
  await s.prompt('shell exit 7')
  const log = await s.finish(2)
  const records = log.filter(event => event.type === 'plugin:agy/activity')
  const plans = records.filter(event => event.data.turn === 1 && event.data.update.sessionUpdate === 'plan')
  assert.ok(plans.length >= 2)
  assert.equal(plans[0].data.update.entries[0].status, 'in_progress')
  assert.equal(plans.at(-1).data.update.entries[0].status, 'completed')
  const commands = records.filter(event => event.data.turn === 2 && event.data.update.kind === 'execute')
  assert.deepEqual(commands.map(event => event.data.update.status), ['in_progress', 'completed'])
  const command = commands.at(-1).data.update
  assert.equal(command.toolCallId, commands[0].data.update.toolCallId)
  assert.equal(command.rawInput.CommandLine, 'exit 7')
  assert.equal(command.rawOutput.exit_code, 7)
  assert.ok(records.every(event => event.ignorable === true && event.surfaceOp === undefined))
  assert.ok(!log.some(event => event.type === 'tool/call' || event.type === 'tool/result'))
  assert.deepEqual(replies(log), ['Index review finished', 'Exit code 7'])
})

async function imagePart() {
  const playwright = dirname(fileURLToPath(import.meta.resolve('playwright-core/package.json')))
  const data = await readFile(resolve(playwright, 'lib/server/chromium/appIcon.png'), 'base64')
  return { type: 'image', name: 'browser.png', mediaType: 'image/png', data }
}

test('延迟到达的命令输出保留在发起调用的轮次', async () => {
  const s = await session()
  await s.prompt('trace-deferred-start')
  const first = (await s.finish()).find(event => event.type === 'plugin:agy/activity' &&
    event.data.update.status === 'in_progress')
  assert.ok(first)
  await s.prompt('trace-deferred-end')
  const calls = (await s.finish(2)).filter(event => event.type === 'plugin:agy/activity' &&
    event.data.update.toolCallId === first.data.update.toolCallId)
  assert.deepEqual(calls.map(({ data }) => [data.turn, data.step, data.update.status]), [
    [1, first.data.step, 'in_progress'], [1, first.data.step, 'completed'],
  ])
  assert.equal(calls.at(-1).data.update.rawOutput.output, 'deferred output')
})

function checkImage(events, id) {
  const messages = events.filter(event => event.type === 'user/message' && event.data.source.rpcId === id)
  assert.equal(messages.length, 1)
  const ref = messages[0].data.content.find(part => part.type === 'image').attachment
  assert.equal(ref.name, 'browser.png')
  assert.match(ref.attachmentId, /^sha256:[0-9a-f]{64}$/)
  assert.ok(replies(events).includes('image: ' + ref.mediaType + ' ' + ref.attachmentId.slice(7)))
}

test('首条图片消息经过 DSH 附件存储后送达 ACP 模型', async () => {
  const s = await session()
  const attachment = await imagePart()
  const id = 'agy-image-' + randomUUID()
  const text = 'Identify the submitted image'
  try {
    await rpc('session/prompt', { sessionId: s.id, requestId: id, mode: 'queue',
      content: [{ type: 'text', text }, attachment] })
  } catch (error) {
    assert.match(error.message, /MODEL_DOES_NOT_SUPPORT_IMAGES/)
    await s.control({ type: 'image-prompt', requestId: id, text, attachments: [attachment] })
  }
  checkImage(await s.finish(), id)
})

test('并发与重复提交同一图片请求只投递一次', async () => {
  const s = await session()
  const id = 'agy-image-' + randomUUID()
  const action = { type: 'image-prompt', requestId: id, text: '', attachments: [await imagePart()] }
  await Promise.all([s.control(action), s.control(action)])
  checkImage(await s.finish(), id)
  await s.control(action)
  await s.prompt('echo after-retry')
  const events = await s.finish(2)
  checkImage(events, id)
  assert.equal(events.filter(e => e.type === 'turn/start').length, 2)
  assert.equal(replies(events).at(-1), 'after-retry')
})

async function startWait(s) {
  await s.prompt('wait')
  await until('ACP 等待追加指令', s.state, data => data.history.some(({ update }) =>
    update.title === 'Wait for follow-up' && update.status === 'in_progress'))
}

test('运行中的追加消息进入当前轮次并由 ACP 返回', async () => {
  const s = await session()
  await startWait(s)
  const marker = randomUUID()
  const requestId = randomUUID()
  await s.prompt('steer ' + marker, 'steer', requestId)
  const events = await s.finish()
  assert.ok(replies(events).some(text => text.includes(marker)))
  assert.equal(events.filter(e => e.type === 'user/message' && e.data.source.rpcId === requestId).length, 1)
  assert.equal(events.filter(e => e.type === 'turn/start').length, 1)
})

test('取消执行后，同一会话仍能接收下一条消息', async () => {
  const s = await session()
  await startWait(s)
  await rpc('session/cancel', { sessionId: s.id })
  await s.finish(1, 'aborted')
  await s.prompt('echo after-cancel')
  assert.equal(replies(await s.finish(2)).at(-1), 'after-cancel')
})

for (const action of ['accept', 'decline', 'cancel']) {
  test('表单应答经 HTTP 返回给 ACP：' + action, async () => {
    const s = await session()
    await s.prompt('form')
    const { pending } = await until('ACP 表单', s.state, data => data.pending.some(item => item.kind === 'elicitation'))
    const item = pending.find(item => item.kind === 'elicitation')
    const respond = (result, status) => s.control({ type: 'respond', id: item.id, result }, status)
    if (action === 'accept') {
      await respond({ action: 'accept', content: { choice: 'invalid' } }, 409)
      assert.ok((await s.state()).pending.some(request => request.id === item.id))
    }
    await respond(action === 'accept' ? { action, content: { choice: 'green' } } : { action })
    assert.equal(replies(await s.finish()).at(-1), 'form: ' + (action === 'accept' ? 'green' : action))
    assert.deepEqual((await s.state()).pending, [])
    assert.match((await respond({ action: 'cancel' }, 409)).error, /请求已结束/)
  })
}

test('状态和控制接口返回缺少会话、未知操作和无效请求的错误', async () => {
  const s = await session()
  assert.match((await request('agy/state', { status: 400 })).error, /会话标识/)
  assert.match((await s.control({ type: 'unknown' }, 400)).error, /未知 AGY 操作/)
  assert.match((await s.control({ type: 'respond', id: randomUUID(), result: { action: 'cancel' } }, 409)).error, /请求已结束/)
})

test('全局待办随后台审批、提问、应答和取消更新', async () => {
  const approval = await session()
  const question = await session()
  const baseline = await request('agy/pending')
  assert.deepEqual(baseline.pending, [])
  assert.ok(Number.isSafeInteger(baseline.revision))
  const following = revision => request('agy/pending?since=' + revision)
  const [first] = await Promise.all([following(baseline.revision), approval.prompt('edit')])
  const [permission] = (await approval.state()).pending
  const firstItem = { sessionId: approval.id, id: permission.id, kind: 'permission' }
  assert.deepEqual(first.pending, [firstItem])
  assert.ok(first.revision > baseline.revision)
  const [second] = await Promise.all([following(first.revision), question.prompt('form')])
  const [elicitation] = (await question.state()).pending
  const secondItem = { sessionId: question.id, id: elicitation.id, kind: 'elicitation' }
  assert.deepEqual(second.pending, [firstItem, secondItem])
  assert.deepEqual(await request('agy/pending'), second)

  const [answered] = await Promise.all([following(second.revision), approval.control({
    type: 'respond', id: permission.id, result: { outcome: { outcome: 'cancelled' } },
  })])
  assert.deepEqual(answered.pending, [secondItem])
  const [cancelled] = await Promise.all([following(answered.revision), rpc('session/cancel', { sessionId: question.id })])
  assert.deepEqual(cancelled.pending, [])
  assert.ok(cancelled.revision > answered.revision)
  assert.deepEqual(await following(first.revision), cancelled)
  assert.match((await request('agy/pending?since=invalid', { status: 400 })).error, /版本/)
  await Promise.all([approval.finish(), question.finish(1, 'aborted')])
})
