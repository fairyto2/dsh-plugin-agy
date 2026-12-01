import assert from 'node:assert/strict'
import { mkdir, mkdtemp, readFile, rm } from 'node:fs/promises'
import { basename, resolve } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import { chromium } from 'playwright-core'

// 只从独立 DSH 的启动日志读取登录链接，避免将凭据写入测试报告。
export async function openWorkspace(t) {
  assert.ok(process.env.DSH_TEST_LAUNCH_LOG, '请指定独立 DSH 测试实例的启动日志')
  const log = await readFile(process.env.DSH_TEST_LAUNCH_LOG, 'utf8')
  const login = log.match(/http:\/\/127\.0\.0\.1:\d+\/\?token=[\w.-]+/)?.[0]
  assert.ok(login, '缺少本机 DSH 测试实例的启动链接')
  const root = resolve('.work/browser-tests')
  await mkdir(root, { recursive: true })
  const workspace = await mkdtemp(resolve(root, 'workspace-'))
  const profile = await mkdtemp(resolve(root, 'chrome-'))
  const browser = await chromium.launchPersistentContext(profile, {
    channel: 'chrome', executablePath: process.env.CHROME_BIN, downloadsPath: resolve(root, 'downloads'),
    viewport: { width: 1115, height: 620 }, locale: 'en-US',
  })
  t.after(async () => {
    await browser.close()
    await rm(profile, { recursive: true, force: true })
  })
  const page = browser.pages()[0]
  page.setDefaultTimeout(30_000)
  const notice = page.getByRole('dialog', { name: 'Preview Notice' })
  await page.addLocatorHandler(notice, () => notice.getByRole('button', { name: 'Continue' }).click())
  try { await page.goto(login, { waitUntil: 'domcontentloaded' }) } catch (error) {
    const reason = error.message.match(/net::[A-Z_]+/)?.[0] ?? error.name
    throw new Error(`无法访问本机 DSH 测试实例（${reason}）`)
  }
  await page.getByRole('button', { name: 'New session', exact: true }).first().waitFor()
  const created = await page.evaluate(async path => {
    const method = 'workspace/create'
    const response = await fetch('/api/' + method, { method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ type: 'client-request', method, rpcId: crypto.randomUUID(), payload: { args: { request: { path } } } }) })
    return (await response.json()).result
  }, workspace)
  assert.ok(created.ok)
  const { workspaceId } = created.value.workspace
  assert.ok(workspaceId)
  await page.reload()
  const workspaceRow = page.locator('[data-row-key="workspace:' + workspaceId + '"]')
  await workspaceRow.hover()
  const [opening] = await Promise.all([
    page.waitForResponse(res => res.url().endsWith('/api/session/create') &&
      res.request().postDataJSON()?.payload.args.request.workspaceId === workspaceId),
    workspaceRow.getByRole('button', { name: 'New session in ' + basename(workspace), exact: true }).click(),
  ])
  const { result } = await opening.json()
  assert.ok(result.ok)
  const region = page.locator('[data-conversation-session="' + result.value.sessionId + '"]')
  await region.locator('[contenteditable=true]:visible').waitFor()
  await page.getByRole('button', { name: 'Choose workspace' }).filter({ hasText: basename(workspace) }).waitFor()
  return { page, workspace, composer: page.locator('[contenteditable=true]:visible').last() }
}

export async function selectAgy(context) {
  const { page } = context
  await page.getByRole('button', { name: 'Standard mode', exact: true }).click()
  await page.getByRole('menuitem', { name: /Antigravity CLI/ }).click()
  const mode = page.locator('.agy-mode-trigger:visible')
  await mode.waitFor()
  const sessionId = await mode.evaluate(button => button.closest('[data-conversation-session]').dataset.conversationSession)
  const session = { ...context, sessionId, mode }
  await page.locator('.agy-model-trigger').click()
  const popup = page.locator('.agy-model-popup:visible')
  await popup.getByRole('radio', { checked: true }).first().waitFor()
  const model = (await stateOf(session)).configOptions.find(option => option.category === 'model')
  assert.ok(model.options.flatMap(item => item.options ?? [item]).some(item => item.value === 'mock-standard'),
    'Web 测试需要使用 test/support/agy，检查 DSH 测试服务的 PATH')
  await page.keyboard.press('Escape')
  await popup.waitFor({ state: 'hidden' })
  return session
}

export async function stateOf({ page, sessionId }) {
  return page.evaluate(async id => {
    const response = await fetch('/api/agy/state?' + new URLSearchParams({ sessionId: id }))
    if (!response.ok) throw Error('AGY 状态请求失败：' + response.status)
    return response.json()
  }, sessionId)
}

export async function send({ composer }, text) {
  await composer.fill(text)
  await composer.press('Enter')
}

// 等待宿主持久化轮次终止事件，工具更新可能提前于该事件抵达页面。
export async function finish({ page, sessionId }) {
  const deadline = Date.now() + 60_000
  while (Date.now() < deadline) {
    const result = await page.evaluate(async id => {
      async function read(method, request) {
        const response = await fetch('/api/' + method, {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ type: 'client-request', method, rpcId: crypto.randomUUID(), payload: { args: { request } } }),
        })
        const { result } = await response.json()
        if (!result.ok) throw Error(method + ' 请求失败')
        return result.value
      }
      const { asOfSeq } = await read('session/projections', { sessionId: id })
      const { records } = await read('session/page', { address: { kind: 'session', sessionId: id }, throughSeq: asOfSeq })
      const events = records.map(record => record.event ?? record)
      const end = events.find(event => event.type === 'turn/end')
      if (!end) return null
      const reply = events.find(event => event.type === 'assistant/message' && event.data.message?.source?.provider === 'agy-cli')
      const finish = reply?.data.stream.findLast(record => record.chunk?.type === 'finish')
      const replyText = reply?.data.message.content.filter(part => part.type === 'text').map(part => part.text).join('') ?? ''
      return { reason: end.data.reason.kind, finish: finish?.chunk.reason.kind, replyText }
    }, sessionId)
    if (result) {
      assert.equal(result.reason, 'completed')
      assert.equal(result.finish, 'stop')
      return result.replyText
    }
    await delay(200)
  }
  assert.fail('DSH 未在期限内结束当前轮次')
}
