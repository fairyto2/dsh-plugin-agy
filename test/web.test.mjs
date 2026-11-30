import assert from 'node:assert/strict'
import { mkdir, mkdtemp, readFile } from 'node:fs/promises'
import { basename, resolve } from 'node:path'
import { test } from 'node:test'
import { setInterval } from 'node:timers/promises'
import { chromium } from 'playwright-core'

async function assertModePlacement(page) {
  const access = page.getByRole('button', { name: /^Access mode/ })
  const mode = page.locator('.agy-mode-trigger:visible')
  await mode.click({ trial: true })
  const [left, right] = await page.evaluate(([accessButton, modeButton]) => [accessButton, modeButton]
    .map(button => button.getBoundingClientRect().toJSON()), [await access.elementHandle(), await mode.elementHandle()])
  assert.ok(left && right, '访问权限与 AGY 模式应同时可见')
  const gap = right.x - left.x - left.width
  assert.ok(gap >= -1 && gap <= 24, `模式按钮未紧邻访问权限按钮，间距 ${gap}px`)
  assert.ok(Math.abs(right.y + right.height / 2 - left.y - left.height / 2) <= 3, '两个按钮没有在同一行居中')
  assert.ok(await mode.evaluate(button => {
    const box = button.getBoundingClientRect()
    return [0.1, 0.5, 0.9].every(y => button.contains(document.elementFromPoint(box.x + box.width / 2, box.y + box.height * y)))
  }), '模式按钮被遮挡')
}

// 使用独立 DSH 实例的启动日志登录，测试过程中不打印登录链接。
test('AGY 在输入框提供斜杠命令，在权限右侧切换模式并保留会话模型', { timeout: 150_000 }, async t => {
  const log = await readFile(process.env.DSH_TEST_LAUNCH_LOG ?? '.work/run/dsh.log', 'utf8')
  const login = log.match(/http:\/\/127\.0\.0\.1:\d+\/\?token=[\w.-]+/)?.[0]
  assert.ok(login, '缺少本机 DSH 测试实例的启动链接')
  const root = resolve('.work/browser-tests')
  await mkdir(root, { recursive: true })
  const workspace = await mkdtemp(resolve(root, 'workspace-'))
  const browser = await chromium.launchPersistentContext(await mkdtemp(resolve(root, 'chrome-')), {
    channel: 'chrome', executablePath: process.env.CHROME_BIN, downloadsPath: resolve(root, 'downloads'),
    viewport: { width: 1115, height: 419 }, locale: 'en-US',
  })
  t.after(() => browser.close())
  const page = browser.pages()[0]
  const previewNotice = page.getByRole('dialog', { name: 'Preview Notice' })
  await page.addLocatorHandler(previewNotice, notice => notice.getByRole('button', { name: 'Continue' }).click())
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
  await page.reload()
  await page.getByRole('button', { name: 'New session', exact: true }).last().click()
  const workspacePicker = page.getByRole('button', { name: 'Choose workspace' })
  await workspacePicker.click()
  await page.getByRole('menuitem', { name: basename(workspace), exact: true }).click()
  await workspacePicker.filter({ hasText: basename(workspace) }).waitFor()
  const composer = page.locator('[contenteditable=true]:visible').last()
  const suggestions = page.getByRole('listbox', { name: 'Trigger suggestions' })
  await composer.pressSequentially('/')
  await suggestions.getByRole('option', { name: /^Model\b/i }).waitFor()
  assert.equal(await suggestions.getByText('AGY CLI', { exact: true }).count(), 0)
  assert.equal(await page.locator('.agy-mode-trigger:visible,.agy-model-trigger:visible').count(), 0)
  await composer.press('Escape')
  await composer.press('Backspace')
  await page.getByRole('button', { name: 'Standard mode', exact: true }).click()
  await page.getByRole('menuitem', { name: /Antigravity CLI/ }).click()

  const mode = page.locator('.agy-mode-trigger:visible')
  await mode.waitFor()
  const agyId = await mode.evaluate(button => button.closest('[data-conversation-session]').dataset.conversationSession)
  await assertModePlacement(page)
  await mode.click()
  const plan = page.getByRole('menu').getByText('Plan', { exact: true })
  await plan.waitFor({ timeout: 45_000 })
  await plan.click()
  await page.getByRole('button', { name: /AGY mode.*Plan/i }).waitFor()
  await page.reload()
  await page.getByRole('button', { name: /AGY mode.*Plan/i }).waitFor()
  await page.setViewportSize({ width: 390, height: 600 })
  await assertModePlacement(page)
  await mode.click()
  await page.getByRole('menu').getByText('Default', { exact: true }).click()
  await page.getByRole('button', { name: /AGY mode.*Default/i }).waitFor()

  await page.locator('.agy-model-trigger').click()
  const popup = page.locator('.agy-model-popup:visible')
  await popup.getByRole('radio', { checked: true }).first().waitFor()
  const expected = await page.evaluate(async sessionId => {
    const response = await fetch('/api/agy/state?' + new URLSearchParams({ sessionId }))
    const state = await response.json()
    const model = state.configOptions.find(option => option.category === 'model')
    return model.options.flatMap(item => item.options ?? [item]).map(item => item.value)
  }, agyId)
  const rendered = await popup.getByRole('radio').evaluateAll(inputs => inputs.map(input => input.value))
  assert.ok(expected.length && expected.every(value => rendered.includes(value)))
  assert.equal(await page.locator('[data-slot="conversation.input.model"] button:visible').count(), 0)
  if (expected.length > 1) {
    const models = popup.getByRole('group', { name: 'AGY model', exact: true })
    const original = await models.getByRole('radio', { checked: true }).evaluate(input => input.labels[0].textContent.trim())
    const alternative = models.getByRole('radio', { checked: false }).first()
    const label = await alternative.evaluate(input => input.labels[0].textContent.trim())
    await alternative.click()
    const chosen = page.getByRole('button', { name: 'AGY model · ' + label, exact: true })
    await chosen.waitFor()
    await page.reload()
    await chosen.click()
    assert.ok(await popup.getByRole('radio', { name: label, exact: true }).isChecked())
    await models.getByRole('radio', { name: original, exact: true }).click()
    await page.getByRole('button', { name: 'AGY model · ' + original, exact: true }).waitFor()
  }
  await page.keyboard.press('Escape')

  await composer.pressSequentially('/')
  await suggestions.getByRole('option', { name: /^compact\b/i }).waitFor({ timeout: 45_000 })
  await suggestions.getByRole('option', { name: /^Permission\b/i }).waitFor()
  await composer.pressSequentially('compa')
  await suggestions.getByRole('option', { name: /^compact\b/i, selected: true }).waitFor()
  await composer.press('Enter')
  await composer.locator('[data-composer-command="compact"]').waitFor()
  await suggestions.waitFor({ state: 'hidden' })
  const [admission] = await Promise.all([
    page.waitForResponse(response => {
      if (new URL(response.url()).pathname !== '/api/session/prompt') return false
      const request = response.request().postDataJSON()?.payload?.args?.request
      return request?.sessionId === agyId && request.content.some(part => part.type === 'text' && part.text.trim() === '/compact')
    }),
    composer.press('Enter'),
  ])
  assert.ok((await admission.json()).result.ok, 'DSH 未接收 AGY 斜杠命令')
  await page.getByRole('tab', { name: 'Chat', exact: true }).waitFor()
  await assertModePlacement(page)
  async function finishedTurn(sessionId) {
    async function read(method, request) {
      const response = await fetch('/api/' + method, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ type: 'client-request', method, rpcId: crypto.randomUUID(), payload: { args: { request } } }),
      })
      const { result } = await response.json()
      if (!result.ok) throw new Error(method + ' failed')
      return result.value
    }
    const { asOfSeq } = await read('session/projections', { sessionId })
    const { records } = await read('session/page', { address: { kind: 'session', sessionId }, throughSeq: asOfSeq })
    const events = records.map(record => record.event ?? record)
    const end = events.find(event => event.type === 'turn/end')
    if (!end) return false
    const reply = events.find(event => event.type === 'assistant/message' && event.data.message?.source?.provider === 'agy-cli')
    const finish = reply?.data.stream.findLast(record => record.chunk?.type === 'finish')
    const replyText = reply?.data.message.content.filter(part => part.type === 'text').map(part => part.text).join('') ?? ''
    return { reason: end.data.reason.kind, agentFinish: finish?.chunk.reason.kind, networkError: /network issue connecting to the server/i.test(replyText) }
  }
  const deadline = Date.now() + 60_000
  let result
  for await (const _ of setInterval(600)) {
    result = await page.evaluate(finishedTurn, agyId)
    if (result || Date.now() >= deadline) break
  }
  assert.deepEqual(result, { reason: 'completed', agentFinish: 'stop', networkError: false }, 'AGY 应正常完成 /compact')
})
