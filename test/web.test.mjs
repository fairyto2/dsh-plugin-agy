import assert from 'node:assert/strict'
import { readFile, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { test } from 'node:test'
import { finish, openWorkspace, selectAgy, send, stateOf } from './support/web.mjs'

async function narrow(page) {
  const collapse = page.getByRole('button', { name: 'Collapse sidebar', exact: true })
  if (await collapse.isVisible()) await collapse.click()
  await page.setViewportSize({ width: 390, height: 600 })
}

async function assertModePlacement({ page, mode }) {
  const access = page.getByRole('button', { name: /^Access mode/ })
  await mode.click({ trial: true })
  const [left, right] = await Promise.all([access.boundingBox(), mode.boundingBox()])
  assert.ok(left && right)
  const gap = right.x - left.x - left.width
  assert.ok(gap >= -1 && gap <= 24, `模式与权限按钮间距 ${gap}px`)
  assert.ok(Math.abs(right.y + right.height / 2 - left.y - left.height / 2) <= 3)
  assert.ok(await mode.evaluate(button => {
    const box = button.getBoundingClientRect()
    return [0.1, 0.5, 0.9].every(y => button.contains(document.elementFromPoint(box.x + box.width / 2, box.y + box.height * y)))
  }), '模式按钮被遮挡')
}

test('AGY 与标准预设的控件隔离，模式在宽屏和窄屏可切换并在刷新后保留', async t => {
  const workspace = await openWorkspace(t)
  const { page, composer } = workspace
  await composer.pressSequentially('/')
  const suggestions = page.getByRole('listbox', { name: 'Trigger suggestions' })
  await suggestions.getByRole('option', { name: /^Model\b/i }).waitFor()
  assert.equal(await suggestions.getByText('AGY CLI', { exact: true }).count(), 0)
  assert.equal(await page.locator('.agy-mode-trigger:visible,.agy-model-trigger:visible').count(), 0)
  await composer.press('Escape')
  await composer.press('Backspace')
  const session = await selectAgy(workspace)
  await assertModePlacement(session)
  await session.mode.click()
  await page.getByRole('menu').getByText('Plan', { exact: true }).click({ timeout: 45_000 })
  await page.getByRole('button', { name: /AGY mode.*Plan/i }).waitFor()
  await page.reload()
  await page.getByRole('button', { name: /AGY mode.*Plan/i }).waitFor()
  await narrow(page)
  await assertModePlacement(session)
  await session.mode.click()
  await page.getByRole('menu').getByText('Default', { exact: true }).click()
  await page.getByRole('button', { name: /AGY mode.*Default/i }).waitFor()
})

for (const [category, label] of [['model', 'AGY model'], ['thought_level', 'Thinking level']]) {
  test(`AGY 选择并恢复 ${label}，刷新会话后保留选项`, async t => {
    const session = await selectAgy(await openWorkspace(t))
    const { page } = session
    await narrow(page)
    const trigger = page.locator('.agy-model-trigger')
    const popup = page.locator('.agy-model-popup:visible')
    await trigger.click()
    const group = popup.getByRole('group', { name: label, exact: true })
    await group.getByRole('radio', { checked: true }).waitFor({ timeout: 45_000 })
    const option = (await stateOf(session)).configOptions.find(option => option.category === category)
    const choices = option.options.flatMap(item => item.options ?? [item])
    const radios = group.getByRole('radio')
    assert.deepEqual(await radios.evaluateAll(nodes => nodes.map(node => node.value)), choices.map(choice => choice.value))
    assert.equal(await page.locator('[data-slot="conversation.input.model"] button:visible').count(), 0)
    const original = choices.find(choice => choice.value === option.currentValue)
    const alternate = choices.find(choice => choice.value !== original.value)
    assert.ok(alternate, '测试账户需要至少两个可选值')
    async function choose(choice) {
      const radio = group.getByRole('radio', { name: choice.name, exact: true })
      const [response] = await Promise.all([
        page.waitForResponse(res => {
          if (!res.url().endsWith('/api/agy/control')) return false
          const action = res.request().postDataJSON()?.action
          return action?.type === 'configure' && action.id === option.id && action.value === choice.value
        }), radio.click(),
      ])
      assert.ok(response.ok())
      await group.getByRole('radio', { name: choice.name, exact: true, checked: true }).waitFor()
      assert.equal((await stateOf(session)).configOptions.find(item => item.id === option.id).currentValue, choice.value)
    }
    await choose(alternate)
    await page.reload()
    await trigger.click()
    await group.getByRole('radio', { name: alternate.name, exact: true, checked: true }).waitFor()
    await choose(original)
    await page.keyboard.press('Escape')
    await popup.waitFor({ state: 'hidden' })
  })
}

test('Shift+Enter 输入换行，Enter 向 AGY 发送完整多行文本', async t => {
  const session = await selectAgy(await openWorkspace(t))
  const { page, composer } = session
  const first = 'Read the second line and reply with just that word.'
  await composer.fill(first)
  await composer.press('Shift+Enter')
  await page.keyboard.insertText('TANGERINE')
  const [res] = await Promise.all([
    page.waitForResponse(res => res.url().endsWith('/api/session/prompt')), composer.press('Enter'),
  ])
  const request = res.request().postDataJSON().payload.args.request
  assert.equal(request.sessionId, session.sessionId)
  assert.equal(request.content.find(part => part.type === 'text').text, first + '\nTANGERINE')
  assert.match(await finish(session), /TANGERINE/)
})

test('斜杠菜单同时提供 DSH 和 AGY 命令，选择并执行 /compact', async t => {
  const session = await selectAgy(await openWorkspace(t))
  const { page, composer } = session
  const suggestions = page.getByRole('listbox', { name: 'Trigger suggestions' })
  await composer.pressSequentially('/')
  await suggestions.getByRole('option', { name: /^compact\b/i }).waitFor({ timeout: 45_000 })
  await suggestions.getByRole('option', { name: /^Permission\b/i }).waitFor()
  await composer.pressSequentially('compa')
  await suggestions.getByRole('option', { name: /^compact\b/i, selected: true }).waitFor()
  await composer.press('Enter')
  await composer.locator('[data-composer-command="compact"]').waitFor()
  await suggestions.waitFor({ state: 'hidden' })
  const [admission] = await Promise.all([
    page.waitForResponse(res => res.url().endsWith('/api/session/prompt')), composer.press('Enter'),
  ])
  const request = admission.request().postDataJSON().payload.args.request
  assert.equal(request.sessionId, session.sessionId)
  assert.equal(request.content.find(part => part.type === 'text').text.trim(), '/compact')
  assert.ok((await admission.json()).result.ok)
  await finish(session)
})

test('AGY 交互表单将选中的值提交给 ACP 并显示回复', async t => {
  const session = await selectAgy(await openWorkspace(t))
  await send(session, 'form')
  const form = session.page.locator('form.agy-request')
  await form.getByRole('combobox', { name: /Color/ }).selectOption('green')
  await form.getByRole('button', { name: 'Submit', exact: true }).click()
  await form.waitFor({ state: 'detached' })
  assert.match(await finish(session), /form: green/)
})

test('会话运行期间在输入框按 Escape 取消当前请求', async t => {
  const session = await selectAgy(await openWorkspace(t))
  const { page, composer, sessionId } = session
  await send(session, 'wait')
  const row = page.locator('.agy-tool[data-status="in_progress"]').filter({ hasText: 'Wait for follow-up' })
  await row.first().waitFor()
  const [response] = await Promise.all([
    page.waitForResponse(res => res.url().endsWith('/api/session/cancel')), composer.press('Escape'),
  ])
  assert.equal(response.request().postDataJSON().payload.args.request.sessionId, sessionId)
  assert.ok((await response.json()).result.ok)
  await page.locator('.agy-live').waitFor({ state: 'hidden' })
  await composer.waitFor()
})

async function answerFileApproval(session, file, responseKind) {
  const { page, workspace, composer } = session
  const approval = page.locator('.agy-approval-root')
  await approval.waitFor({ timeout: 90_000 })
  assert.equal(await composer.count(), 0)
  const bounds = await approval.locator('.agy-approval').boundingBox()
  assert.ok(bounds && bounds.width > 150 && bounds.x >= 0 && bounds.x + bounds.width <= page.viewportSize().width)
  const id = await approval.getAttribute('data-approval-key')
  const pending = (await stateOf(session)).pending.find(item => item.id === id)
  assert.equal(pending.kind, 'permission')
  const { toolCall, options } = pending.params
  assert.equal(toolCall.kind, 'edit')
  const paths = [toolCall.rawInput?.Path, ...(toolCall.locations ?? []).map(location => location.path),
    ...(toolCall.content ?? []).filter(item => item.type === 'diff').map(item => item.path)].filter(Boolean)
  assert.ok(paths.length && paths.every(value => resolve(workspace, value) === resolve(workspace, file)))
  for (const option of options) assert.ok(await approval.getByRole('button', { name: option.name, exact: true }).isVisible())
  assert.ok(await approval.getByRole('button', { name: 'Cancel', exact: true }).isVisible())
  const details = approval.locator('.agy-approval-details')
  await details.locator(':scope > summary').click()
  assert.match(await details.innerText(), /Verified/)
  const option = options.find(option => option.kind === responseKind)
  assert.ok(responseKind === 'cancelled' || option)
  const [response] = await Promise.all([
    page.waitForResponse(res => res.url().endsWith('/api/agy/control') && res.request().postDataJSON()?.action?.id === id),
    approval.getByRole('button', { name: option?.name ?? 'Cancel', exact: true }).click(),
  ])
  assert.ok(response.ok())
  assert.deepEqual(response.request().postDataJSON().action.result.outcome,
    option ? { outcome: 'selected', optionId: option.optionId } : { outcome: 'cancelled' })
  await approval.waitFor({ state: 'detached' })
  await composer.waitFor()
}

for (const [responseKind, label] of [
  ['allow_once', '允许本次'], ['allow_always', '始终允许'], ['reject_once', '拒绝'], ['cancelled', '取消'],
]) {
  test(`窄屏 Write 审批：${label}后恢复输入框，文件状态符合审批结果`, async t => {
    const session = await selectAgy(await openWorkspace(t))
    const { page, workspace, composer } = session
    await narrow(page)
    const file = 'style-check.txt'
    await send(session, 'edit')
    await answerFileApproval(session, file, responseKind)
    await finish(session)
    if (responseKind === 'reject_once' || responseKind === 'cancelled') {
      await assert.rejects(readFile(resolve(workspace, file)), { code: 'ENOENT' })
      return
    }
    assert.equal((await readFile(resolve(workspace, file), 'utf8')).trim(), 'Verified')
    const row = page.locator('.agy-tool[data-status="completed"]').filter({ hasText: file }).last()
    assert.equal(await row.locator('.agy-tool-title').innerText(), 'Write')
    assert.match(await row.locator('.agy-diff-count').innerText(), /^\+[1-9]\d*\s+-0$/)
    const toggle = row.locator('[role=button][aria-expanded]').first()
    assert.equal(await toggle.getAttribute('aria-expanded'), 'false')
    await composer.focus()
    await page.keyboard.press('Control+o')
    await row.locator('.agy-tool-body').waitFor()
    assert.match(await row.locator('.agy-tool-body').innerText(), /Verified/)
    await page.keyboard.press('Control+o')
    await row.locator('.agy-tool-body').waitFor({ state: 'hidden' })
    await row.locator('.agy-tool-title').click()
    await row.locator('.agy-tool-body').waitFor()
    await page.reload()
    await row.waitFor()
  })
}

test('Read 和 Edit 分别展示读取内容与替换差异，文件链接可打开预览', async t => {
  const session = await selectAgy(await openWorkspace(t))
  const { page, workspace } = session
  const file = 'record.txt'
  await writeFile(resolve(workspace, file), 'Original\n')
  await send(session, 'read-edit')
  await answerFileApproval(session, file, 'allow_once')
  await finish(session)
  const rows = page.locator('.agy-tool[data-status="completed"]').filter({ hasText: file })
  const read = rows.filter({ has: page.locator('.agy-tool-title').filter({ hasText: /^Read$/ }) })
  const edit = rows.filter({ has: page.locator('.agy-tool-title').filter({ hasText: /^Edit$/ }) })
  const readToggle = read.first().locator('[role=button][aria-expanded]')
  await readToggle.press('Enter')
  assert.match(await read.first().locator('.agy-tool-body').innerText(), /Original/)
  await readToggle.press('Space')
  await read.first().locator('.agy-tool-body').waitFor({ state: 'hidden' })
  assert.match(await edit.last().locator('.agy-diff-count').innerText(), /^\+1\s+-1$/)
  await edit.last().locator('[role=button][aria-expanded]').click()
  assert.match(await edit.last().locator('.agy-tool-body').innerText(), /Original/)
  assert.match(await edit.last().locator('.agy-tool-body').innerText(), /Verified/)
  assert.equal((await readFile(resolve(workspace, file), 'utf8')).trim(), 'Verified')
  await edit.last().locator('button.agy-tool-summary').click()
  const preview = page.locator('[data-textpreview-state="text"]')
  await preview.locator('[data-textpreview-body]').getByText('Verified', { exact: true }).waitFor()
  assert.ok((await preview.getAttribute('data-textpreview-url')).includes(file))
})

for (const [command, exitCode] of [['pwd', 0], ['exit 7', 7]]) {
  test(`原生终端展示 ${command} 的命令及退出状态 ${exitCode}`, async t => {
    const session = await selectAgy(await openWorkspace(t))
    const { page, workspace } = session
    await send(session, 'shell ' + command)
    const approval = page.locator('.agy-approval-root')
    const row = page.locator('.agy-tool').filter({ has: page.locator('.agy-tool-title').filter({ hasText: /^Bash$/ }) }).first()
    const result = exitCode ? row.locator('.agy-exit-code') : page.locator('.agy-tool[data-status=completed]').first()
    await approval.or(result).first().waitFor({ timeout: 90_000 })
    if (await approval.isVisible()) {
      assert.equal((await approval.locator('.agy-approval-command').innerText()).trim(), command)
      const approvalId = await approval.getAttribute('data-approval-key')
      const pending = (await stateOf(session)).pending.find(item => item.id === approvalId)
      const allow = pending.params.options.find(option => option.kind === 'allow_once')
      await approval.getByRole('button', { name: allow.name, exact: true }).click()
    }
    await finish(session)
    if (exitCode) assert.match(await row.locator('.agy-exit-code').innerText(), /7/)
    else assert.equal(await row.locator('.agy-exit-code').count(), 0)
    await row.locator('[role=button][aria-expanded]').click()
    const terminal = row.locator('.agy-terminal')
    const output = await terminal.innerText()
    assert.ok(output.includes(command))
    assert.ok(exitCode ? output.includes('7') : output.includes(workspace))
  })
}
