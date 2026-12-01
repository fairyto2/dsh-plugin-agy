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

async function assertAgyModeOnly({ page, mode }) {
  await mode.click({ trial: true })
  assert.equal(await page.getByRole('button', { name: /^Access mode/ }).count(), 0)
  assert.ok(await mode.evaluate(button => {
    const box = button.getBoundingClientRect()
    return [0.1, 0.5, 0.9].every(y => button.contains(document.elementFromPoint(box.x + box.width / 2, box.y + box.height * y)))
  }), '模式按钮被遮挡')
}

test('标准会话使用 DSH 权限选择器，AGY 会话只显示 AGY 模式，支持窄屏和刷新', async t => {
  const workspace = await openWorkspace(t)
  const { page, composer } = workspace
  const access = page.getByRole('button', { name: /^Access mode/ })
  await access.waitFor()
  await composer.pressSequentially('/')
  const suggestions = page.getByRole('listbox', { name: 'Trigger suggestions' })
  await suggestions.getByRole('option', { name: /^Model\b/i }).waitFor()
  assert.equal(await suggestions.getByText('AGY CLI', { exact: true }).count(), 0)
  assert.equal(await page.locator('.agy-mode-trigger:visible,.agy-model-trigger:visible').count(), 0)
  await composer.press('Escape')
  await composer.press('Backspace')
  const session = await selectAgy(workspace)
  await assertAgyModeOnly(session)
  await session.mode.click()
  await page.getByRole('menu').getByText('Plan', { exact: true }).click({ timeout: 45_000 })
  await page.getByRole('button', { name: /AGY mode.*Plan/i }).waitFor()
  await page.reload()
  await page.getByRole('button', { name: /AGY mode.*Plan/i }).waitFor()
  await assertAgyModeOnly(session)
  await narrow(page)
  await assertAgyModeOnly(session)
  await session.mode.click()
  await page.getByRole('menu').getByText('Default', { exact: true }).click()
  await page.getByRole('button', { name: /AGY mode.*Default/i }).waitFor()
  await page.getByRole('button', { name: 'Antigravity CLI', exact: true }).click()
  await page.getByRole('menuitem', { name: /^Standard mode\b/ }).click()
  await access.waitFor()
  assert.equal(await session.mode.count(), 0)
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

test('AGY 单项提问接替输入框，提交选项后恢复输入框并显示 ACP 回复', async t => {
  const session = await selectAgy(await openWorkspace(t))
  await send(session, 'form')
  const form = session.page.locator('[data-question-key]')
  await form.getByRole('radio', { name: 'green', exact: true }).click()
  assert.equal(await session.composer.count(), 0)
  assert.equal(await form.getByRole('radio', { name: 'green', exact: true }).getAttribute('aria-checked'), 'true')
  await form.getByRole('button', { name: 'Submit', exact: true }).click()
  await form.waitFor({ state: 'detached' })
  await session.composer.waitFor()
  assert.equal(await finish(session), 'form: green')
})

for (const [button, action] of [['Decline', 'decline'], ['Dismiss all questions', 'cancel']]) {
  test('AGY 提问通过 ' + button + ' 结束并恢复输入框', async t => {
    const session = await selectAgy(await openWorkspace(t))
    await send(session, 'form')
    const form = session.page.locator('[data-question-key]')
    await form.getByRole('button', { name: button, exact: true }).click()
    await form.waitFor({ state: 'detached' })
    await session.composer.waitFor()
    assert.equal(await finish(session), 'form: ' + action)
    assert.deepEqual((await stateOf(session)).pending, [])
  })
}

test('AGY 三道问题分别显示选项和对应的 Other 输入，返回前一题或折叠卡片会保留回答', async t => {
  const session = await selectAgy(await openWorkspace(t))
  const { page, composer } = session
  await narrow(page)
  await send(session, 'report-questions')
  const form = page.locator('[data-question-key]')
  const next = form.getByRole('button', { name: 'Next', exact: true })
  const previous = form.getByRole('button', { name: 'Previous question', exact: true })
  const other = form.getByRole('textbox', { name: 'Other', exact: true })
  const audience = form.getByRole('radio', { name: 'Reviewers', exact: true })
  await audience.waitFor()
  assert.equal(await composer.count(), 0)
  assert.ok(await form.getByText('1 / 3', { exact: true }).isVisible())
  assert.equal(await form.getByRole('radio').count(), 3)
  await other.fill('Include the regional editors')
  await next.click()
  await form.getByRole('alert').waitFor()
  assert.ok(await audience.isVisible(), '必填单选题还需要选择一个声明的选项')
  await audience.focus()
  await audience.press('Enter')
  await form.getByRole('radio', { name: 'Detailed findings', exact: true }).waitFor()
  assert.equal(await form.getByRole('radio').count(), 2)
  assert.equal(await other.inputValue(), '')
  await other.fill('Review the appendix first')
  const requestId = await form.getAttribute('data-question-key')
  await page.reload()
  await form.getByRole('radio', { name: 'Detailed findings', exact: true }).waitFor()
  assert.equal(await form.getAttribute('data-question-key'), requestId)
  assert.ok(await form.getByText('2 / 3', { exact: true }).isVisible())
  assert.equal(await other.inputValue(), 'Review the appendix first')
  await previous.click()
  assert.equal(await audience.getAttribute('aria-checked'), 'true')
  assert.equal(await other.inputValue(), 'Include the regional editors')
  await next.click()
  assert.equal(await other.inputValue(), 'Review the appendix first')
  await next.click()
  await form.getByRole('radio', { name: 'Shared folder', exact: true }).click()
  assert.equal(await form.getByRole('radio').count(), 2)
  assert.equal(await other.count(), 0)
  assert.ok(await form.getByText('3 / 3', { exact: true }).isVisible())
  const styles = await form.evaluate(card => {
    // 在卡片的主题作用域内解析 DSH 变量，得到当前主题使用的实际 CSS 值。
    const probe = document.createElement('span')
    probe.style.cssText = 'display:none;border-radius:var(--dsw-radius-xl);background:var(--dsw-specific-input-major);box-shadow:var(--dsw-elevation-panel)'
    card.append(probe)
    const properties = ['borderRadius', 'backgroundColor', 'boxShadow']
    const expected = properties.map(key => getComputedStyle(probe)[key])
    probe.remove()
    return { expected, actual: properties.map(key => getComputedStyle(card)[key]) }
  })
  assert.notEqual(styles.expected[0], '0px')
  assert.notEqual(styles.expected[1], 'rgba(0, 0, 0, 0)')
  assert.notEqual(styles.expected[2], 'none')
  assert.deepEqual(styles.actual, styles.expected, '问题卡片应使用宿主圆角、背景和面板阴影')
  const fits = await form.evaluate(card => {
    const visible = [card, ...card.querySelectorAll('h2,[data-question-scroll],[role=radio]')]
      .filter(node => node.getClientRects().length)
    return visible.every(node => node.scrollWidth <= node.clientWidth + 1 &&
      node.getBoundingClientRect().left >= 0 && node.getBoundingClientRect().right <= document.documentElement.clientWidth + 1)
  })
  assert.ok(fits, '390px 视口内题干和选项应自动换行')
  for (const text of [form.getByRole('heading'), form.getByText(/^Email a review copy/)]) {
    const lines = await text.evaluate(element => {
      const range = document.createRange()
      range.selectNodeContents(element)
      return range.getClientRects().length
    })
    assert.ok(lines > 1, '长题干和长选项应在窄屏显示为多行')
  }
  const submit = form.getByRole('button', { name: 'Submit', exact: true })
  const rect = await submit.boundingBox()
  assert.ok(rect && rect.y >= 0 && rect.y + rect.height <= page.viewportSize().height,
    '窄屏题干和选项换行时，底部提交按钮应保持可见')
  await form.getByRole('button', { name: 'Collapse the question card', exact: true }).click()
  await form.getByRole('button', { name: 'Expand the question card', exact: true }).click()
  assert.equal(await form.getByRole('radio', { name: 'Shared folder', exact: true }).getAttribute('aria-checked'), 'true')
  await submit.click()
  await form.waitFor({ state: 'detached' })
  await composer.waitFor()
  assert.deepEqual(JSON.parse(await finish(session)), {
    action: 'accept', content: { audience: 'Reviewers', audience_notes: 'Include the regional editors',
      scope_notes: 'Review the appendix first', delivery: 'folder' },
  })
})

test('AGY 提问按字段约束验证必填、数值及多选数量，提交原有 ACP 类型', async t => {
  const session = await selectAgy(await openWorkspace(t))
  await send(session, 'typed-form')
  const form = session.page.locator('[data-question-key]')
  const next = form.getByRole('button', { name: 'Next', exact: true })
  const copies = form.getByRole('spinbutton', { name: 'Copies', exact: true })
  await copies.waitFor()
  async function cannotAdvance(field) {
    if (await next.isEnabled()) await next.click()
    await form.getByRole('alert').waitFor()
    assert.ok(await field.isVisible(), '无效回答应保留在当前问题')
  }
  await cannotAdvance(copies)
  await copies.fill('6')
  await cannotAdvance(copies)
  await copies.fill('3')
  await next.click()
  await form.getByRole('spinbutton', { name: 'Scale', exact: true }).fill('0.25')
  await next.click()
  await form.getByRole('radio', { name: 'false', exact: true }).click()
  const csv = form.getByRole('checkbox', { name: 'CSV', exact: true })
  await csv.click()
  await cannotAdvance(csv)
  await form.getByRole('checkbox', { name: 'JSON', exact: true }).click()
  await next.click()
  const email = form.getByRole('textbox', { name: 'Contact email', exact: true })
  await email.fill('invalid')
  const submit = form.getByRole('button', { name: 'Submit', exact: true })
  if (await submit.isEnabled()) await submit.click()
  assert.ok(await email.isVisible())
  await email.fill('')
  await submit.click()
  await form.waitFor({ state: 'detached' })
  assert.deepEqual(JSON.parse(await finish(session)), {
    action: 'accept', content: { quantity: 3, ratio: 0.25, active: false, formats: ['CSV', 'JSON'] },
  })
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

test('侧栏在其他会话打开时显示待审批和待回答，刷新后保留并按请求逐项清除', async t => {
  const active = await selectAgy(await openWorkspace(t))
  const { page, workspaceId } = active
  await send(active, 'echo foreground')
  assert.equal(await finish(active), 'foreground')
  const row = id => page.locator('[role="treeitem"][data-row-key="session:' + id + '"]')
  async function startBackground(text) {
    return page.evaluate(async ({ workspaceId, text }) => {
      async function rpc(method, request) {
        const response = await fetch('/api/' + method, { method: 'POST', headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ type: 'client-request', method, rpcId: crypto.randomUUID(), payload: { args: { request } } }) })
        const { result } = await response.json()
        if (!result.ok) throw Error(method + ' ' + JSON.stringify(result.error))
        return result.value
      }
      const { sessionId } = await rpc('session/create', { workspaceId, agentPreset: 'agy' })
      await rpc('session/prompt', { sessionId, requestId: crypto.randomUUID(), mode: 'queue', content: [{ type: 'text', text }] })
      return sessionId
    }, { workspaceId, text })
  }
  async function expectWaiting(id, compact, accessible) {
    const entry = row(id)
    await entry.waitFor()
    await entry.locator('[data-state=warning]').waitFor()
    await entry.getByText(compact, { exact: true }).waitFor()
    await entry.getByText(accessible, { exact: true }).waitFor({ state: 'attached' })
  }
  async function expectCleared(id) {
    await row(id).waitFor()
    await row(id).locator('[data-state=warning]').waitFor({ state: 'detached' })
    assert.equal(await row(id).getByText(/^Waiting for (approval|answer)$/).count(), 0)
  }
  const approvalId = await startBackground('shell pwd')
  const questionId = await startBackground('overlapping-requests')
  assert.equal(new Set([active.sessionId, approvalId, questionId]).size, 3)
  async function expectBackgroundBadges() {
    assert.equal(await row(active.sessionId).getAttribute('aria-selected'), 'true')
    await expectWaiting(approvalId, 'Approval', 'Waiting for approval')
    await expectWaiting(questionId, 'Answer', 'Waiting for answer')
    assert.equal(await row(approvalId).getAttribute('aria-selected'), 'false')
    assert.equal(await row(questionId).getAttribute('aria-selected'), 'false')
    assert.equal(await page.locator('.agy-approval-root,[data-question-key]').count(), 0)
  }
  await expectBackgroundBadges()
  await page.reload()
  await row(active.sessionId).waitFor()
  await expectBackgroundBadges()
  const pending = (await stateOf({ page, sessionId: questionId })).pending
  assert.deepEqual(pending.map(item => item.kind), ['permission', 'elicitation'])

  await row(questionId).click()
  const question = page.locator('[data-question-key]')
  await question.getByRole('radio', { name: 'green', exact: true }).click()
  await question.getByRole('button', { name: 'Submit', exact: true }).click()
  await question.waitFor({ state: 'detached' })
  const approval = page.locator('.agy-approval-root')
  await approval.waitFor()
  await expectWaiting(questionId, 'Approval', 'Waiting for approval')
  await row(approvalId).click()
  await approval.getByText('pwd', { exact: true }).first().waitFor()
  await approval.getByRole('button', { name: 'Allow once', exact: true }).click()
  await approval.waitFor({ state: 'detached' })
  assert.equal(await finish({ page, sessionId: approvalId }), 'Exit code 0')
  await expectCleared(approvalId)
  await expectWaiting(questionId, 'Approval', 'Waiting for approval')

  const other = await openWorkspace(t)
  const group = other.page.locator('[data-row-key="workspace:' + workspaceId + '"]')
  if (await group.getAttribute('aria-expanded') === 'false') await group.click()
  await other.page.locator('[data-row-key="session:' + questionId + '"]').click()
  const otherApproval = other.page.locator('.agy-approval-root')
  await otherApproval.getByRole('button', { name: 'Reject once', exact: true }).click()
  await otherApproval.waitFor({ state: 'detached' })
  assert.deepEqual(JSON.parse(await finish({ page, sessionId: questionId })), {
    approval: { outcome: 'selected', optionId: 'reject' }, answer: 'form: green',
  })
  assert.equal(await row(approvalId).getAttribute('aria-selected'), 'true')
  await expectCleared(questionId)
  await expectCleared(approvalId)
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
  ['allow_once', '允许本次'], ['allow_always', '始终允许'], ['reject_once', '拒绝本次'],
  ['reject_always', '始终拒绝'], ['cancelled', '取消'],
]) {
  test(`窄屏 Write 审批：${label}后恢复输入框，文件状态符合审批结果`, async t => {
    const session = await selectAgy(await openWorkspace(t))
    const { page, workspace, composer } = session
    await narrow(page)
    const file = 'style-check.txt'
    await send(session, 'edit')
    await answerFileApproval(session, file, responseKind)
    await finish(session)
    if (responseKind.startsWith('reject_') || responseKind === 'cancelled') {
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

for (const [screen, choice] of [['宽屏', 'Allow once'], ['窄屏', 'Reject once']]) {
  test(`${screen}长工具列表处理审批后，输入框仍贴近会话底部`, async t => {
    const session = await selectAgy(await openWorkspace(t))
    const { page, composer } = session
    if (screen === '窄屏') await narrow(page)
    else await page.setViewportSize({ width: 1070, height: 893 })
    await send(session, 'approval-layout')
    const approval = page.locator('.agy-approval-root')
    await approval.getByText('Details', { exact: true }).click()
    const action = approval.getByRole('button', { name: choice, exact: true })
    const button = await action.boundingBox()
    assert.ok(button && button.y >= 0 && button.y + button.height <= page.viewportSize().height,
      '展开审批详情后，审批按钮应在窗口内')
    await action.click()
    await approval.waitFor({ state: 'detached' })
    await composer.waitFor()
    const live = page.locator('.agy-live')
    await live.getByText('Wait for follow-up', { exact: true }).waitFor({ state: 'attached' })
    const bounds = await live.evaluate(async list => {
      const scroller = list.closest('[data-conversation-scroll]')
      const seat = list.closest('[data-composer-seat]')
      const card = seat.querySelector('[data-composer-card]')
      scroller.scrollTop = scroller.scrollHeight
      list.scrollTop = list.scrollHeight
      await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))
      const bottom = scroller.getBoundingClientRect().bottom
      return {
        listScroll: list.scrollTop,
        seatOverflow: seat.scrollHeight - seat.clientHeight,
        seatGap: bottom - seat.getBoundingClientRect().bottom,
        cardGap: bottom - card.getBoundingClientRect().bottom,
      }
    })
    assert.ok(bounds.listScroll > 0, '长工具列表应能独立滚动')
    assert.ok(bounds.seatOverflow <= 1, `工具记录溢出输入区 ${bounds.seatOverflow}px`)
    assert.ok(Math.abs(bounds.seatGap) <= 1, `输入区底边偏移 ${bounds.seatGap}px`)
    assert.ok(bounds.cardGap >= 0 && bounds.cardGap < 48, `输入框下方留白 ${bounds.cardGap}px`)
    await composer.press('Escape')
    await live.waitFor({ state: 'hidden' })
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
  await edit.last().locator('.agy-tool-title').click()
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
    if (command === 'pwd') {
      await approval.waitFor()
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

test('原生轨迹在第二轮展示任务步骤和命令的运行状态、输出与退出码，刷新后保留', async t => {
  const session = await selectAgy(await openWorkspace(t))
  const { page, workspace } = session
  await send(session, 'echo First turn marker')
  assert.equal(await finish(session), 'First turn marker')
  await send(session, 'trace-commands')
  const approval = page.locator('.agy-approval-root')
  await approval.waitFor()
  const trajectory = page.getByRole('tab', { name: 'Trajectory', exact: true })
  const viewTabs = page.getByRole('tablist').filter({ has: trajectory })
  const conversationName = await viewTabs.getByRole('tab', { selected: true }).innerText()
  const table = page.locator('[data-trajectory-scroll]')
  const tools = table.locator('tr[data-kind=tool]')
  const plan = table.locator('tr[data-kind=context]').filter({ hasText: /Inspect the working directory/ })
  const liveOutput = table.locator('tr[data-kind=context]').filter({ hasText: /Output · run_command/ })
  const details = page.getByRole('complementary', { name: 'Event details' })
  const panel = details.getByRole('tabpanel')
  async function openTrajectory() {
    await trajectory.click()
    await table.locator('table[data-scroll-ready]').waitFor()
    for (const name of ['Expand turns', 'Expand calls']) {
      const expand = page.getByRole('button', { name, exact: true })
      if (await expand.isVisible() && await expand.isEnabled()) await expand.click()
    }
  }
  async function inspect(row, tab, expected) {
    await row.click()
    await details.getByText(/^Turn 2 ·/).waitFor()
    await details.getByRole('tab', { name: tab, exact: true }).click()
    const content = await panel.innerText()
    for (const value of expected) assert.match(content, value)
  }
  const pwd = tools.filter({ hasText: /\bpwd\b/ })
  const failure = tools.filter({ hasText: /exit 7/ })
  const firstApproval = await approval.getAttribute('data-approval-key')
  async function approve() {
    await viewTabs.getByRole('tab', { name: conversationName, exact: true }).click()
    await approval.getByRole('button', { name: 'Allow once', exact: true }).click()
  }
  await openTrajectory()
  await pwd.and(table.locator('[data-running]')).waitFor()
  await inspect(plan, 'Raw', [/Inspect the working directory/, /in.progress/i])
  await inspect(pwd, 'Payload', [/\bpwd\b/])
  await inspect(liveOutput, 'Raw', [/Inspecting directory/])
  assert.doesNotMatch(await panel.innerText(), /Reading current directory/)
  await approve()
  await approval.and(page.locator('[data-approval-key]:not([data-approval-key="' + firstApproval + '"])')).waitFor()
  await openTrajectory()
  await pwd.and(table.locator('[data-running]')).waitFor()
  await inspect(liveOutput, 'Raw', [/Inspecting directory/, /Reading current directory/])
  assert.equal(await liveOutput.count(), 1)
  await approve()
  await page.getByText('Trajectory checks finished', { exact: true }).last().waitFor()

  async function checkHistory() {
    await openTrajectory()
    const successful = pwd.and(table.locator('tr:not([data-running]):not([data-error])'))
    await successful.waitFor()
    await failure.and(table.locator('tr[data-error]')).waitFor()
    assert.equal(await pwd.count(), 1)
    assert.equal(await failure.count(), 1)
    assert.equal(await liveOutput.count(), 0)
    await inspect(successful, 'Result', [/\b0\b/])
    assert.ok((await panel.innerText()).includes(workspace))
    await inspect(failure, 'Payload', [/exit 7/])
    await inspect(failure, 'Result', [/Report check failed/, /\b7\b/])
    await inspect(plan, 'Raw', [/Inspect the working directory/, /completed/i])
    assert.equal(await plan.count(), 1)
    const reply = table.locator('tr[data-kind=message]').filter({ hasText: 'Trajectory checks finished' })
    await inspect(reply, 'Raw', [/Trajectory checks finished/])
  }
  await checkHistory()
  await page.reload()
  await checkHistory()
})
