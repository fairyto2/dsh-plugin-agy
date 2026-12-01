import assert from 'node:assert/strict'
import { readFile, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { test } from 'node:test'
import { finish, openBrowser, openWorkspace, selectAgy, send } from './support/web.mjs'

const stage = process.env.DSH_TEST_UPGRADE_STAGE
assert.ok(['legacy', 'current'].includes(stage))
const runDirectory = process.env.DSH_TEST_RUN_DIR
const profileDirectory = resolve(runDirectory, 'chrome')
const sessionFile = resolve(runDirectory, 'session.json')

async function sessionEvents(page, sessionId) {
  return page.evaluate(async id => {
    async function rpc(method, request) {
      const response = await fetch('/api/' + method, { method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ type: 'client-request', method, rpcId: crypto.randomUUID(), payload: { args: { request } } }) })
      const { result } = await response.json()
      if (!result.ok) throw Error(method + ' ' + JSON.stringify(result.error))
      return result.value
    }
    const { asOfSeq } = await rpc('session/projections', { sessionId: id })
    const { records } = await rpc('session/page', { address: { kind: 'session', sessionId: id }, throughSeq: asOfSeq, maxMessages: 100 })
    return records.map(record => record.event ?? record)
  }, sessionId)
}

if (stage === 'legacy') {
  test('旧版保存两轮 ACP 工具、计划与助手回复，原生日志中没有 AGY 轨迹事件', async t => {
    const session = await selectAgy(await openWorkspace(t, { profileDirectory, keepProfile: true }))
    const { page, sessionId } = session
    await send(session, 'activity')
    assert.equal(await finish(session), 'Index review finished')
    await send(session, 'shell exit 7')
    await page.getByText('Exit code 7', { exact: true }).last().waitFor()
    await page.getByRole('tab', { name: 'Trajectory', exact: true }).click()
    const grid = page.locator('[data-trajectory-scroll]')
    await grid.locator('tr[data-kind=message]').filter({ hasText: 'Exit code 7' }).waitFor()
    assert.equal(await grid.locator('tr[data-kind=tool]').count(), 0)
    const events = await sessionEvents(page, sessionId)
    assert.equal(events.filter(event => event.type === 'turn/end').length, 2)
    assert.equal(events.filter(event => event.type === 'plugin:agy/activity').length, 0)
    await writeFile(sessionFile, JSON.stringify({ sessionId }))
  })
} else {
  test('升级后直接恢复原生轨迹，历史步骤与工具按原轮次展示，重新打开保持唯一', async t => {
    const { sessionId } = JSON.parse(await readFile(sessionFile, 'utf8'))
    const page = await openBrowser(t, { profileDirectory })
    async function checkTrajectory() {
      await page.locator('[data-conversation-session="' + sessionId + '"]').waitFor()
      await page.getByRole('tab', { name: 'Trajectory', selected: true, exact: true }).waitFor()
      const grid = page.locator('[data-trajectory-scroll]')
      const details = page.getByRole('complementary', { name: 'Event details' })
      for (const [kind, text, turn, tab, content] of [
        ['context', 'Inspect the index', 1, 'Raw', /completed/i],
        ['tool', 'Find index entries', 1, 'Payload', /index/],
        ['tool', 'exit 7', 2, 'Result', /exit_code["\s:]+7/],
      ]) {
        const row = grid.locator('tr[data-kind=' + kind + ']').filter({ hasText: text })
        await row.click()
        await details.getByText(new RegExp('^Turn ' + turn + ' ·')).waitFor()
        await details.getByRole('tab', { name: tab, exact: true }).click()
        assert.match(await details.getByRole('tabpanel').innerText(), content)
        assert.equal(await row.count(), 1)
      }
    }
    await checkTrajectory()
    await page.reload()
    await checkTrajectory()
    const events = await sessionEvents(page, sessionId)
    const backfill = events.filter(event => event.type === 'plugin:agy/activity').map(event => event.data)
    assert.ok(backfill.every(entry => entry.historical))
    assert.equal(backfill.length, 5)
    assert.equal(new Set(backfill.map(({ turn, update }) => turn + '/' + (update.toolCallId ?? 'plan'))).size, 5)
  })
}
