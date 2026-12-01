import assert from 'node:assert/strict'
import { randomInt } from 'node:crypto'
import { mkdir, mkdtemp } from 'node:fs/promises'
import { resolve } from 'node:path'
import { test } from 'node:test'
import { AgyBridge } from '../host/agy.mjs'

test('在新 ACP 进程中恢复原会话和上一轮内容', { timeout: 30_000 }, async t => {
  const parent = resolve('.work/live-tests')
  await mkdir(parent, { recursive: true })
  const cwd = await mkdtemp(resolve(parent, 'session-'))
  let answer = ''
  function connect() {
    const bridge = new AgyBridge({
      cwd, command: resolve('test/support/agy'),
      onUpdate({ update }) {
        if (update.sessionUpdate === 'agent_message_chunk' && update.content.type === 'text') {
          answer += update.content.text
        }
      },
      onRequest(request) {
        bridge.respond(request.id, request.kind === 'permission'
          ? { outcome: { outcome: 'cancelled' } } : { action: 'decline' })
      },
    })
    t.after(() => bridge.close())
    return bridge
  }
  const number = String(randomInt(100_000, 999_999))
  const first = connect()
  const { sessionId } = await first.start()
  assert.ok(sessionId)
  assert.equal((await first.prompt('remember ' + number)).stopReason, 'end_turn')
  assert.ok(answer.includes(number))
  await first.close()

  const second = connect()
  assert.equal((await second.start({ sessionId })).sessionId, sessionId)
  answer = ''
  assert.equal((await second.prompt('recall')).stopReason, 'end_turn')
  assert.ok(answer.includes(number))
})
