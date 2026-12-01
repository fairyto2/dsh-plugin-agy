import assert from 'node:assert/strict'
import { test } from 'node:test'
import { finish, openWorkspace, selectAgy, send } from './support/web.mjs'

test('AGY 会话活动在浏览器中呈现并支持重新打开', { timeout: 120_000 }, async t => {
  const session = await selectAgy(await openWorkspace(t))
  const { page } = session
  await send(session, 'activity')
  assert.equal(await finish(session), 'Index review finished')
  await page.reload()
  const tail = page.locator('[data-turn-tail]').filter({ hasText: 'Inspect the index' })
  await tail.waitFor()

  await t.test('任务计划与用量按当前轮次更新', async () => {
    assert.equal(await tail.getByRole('listitem').filter({ hasText: 'Inspect the index' }).count(), 1)
    assert.match(await tail.getByRole('listitem').innerText(), /Inspect the index.*Completed/)
    assert.ok(await tail.getByText('Context usage 192 / 4096').isVisible())
    assert.equal(await tail.getByText('Context usage 100 / 4096').count(), 0)
    assert.ok(await tail.getByText('Index review', { exact: true }).isVisible())
  })

  await t.test('消息提示与错误分别显示标题和说明', async () => {
    const info = tail.getByRole('status').filter({ hasText: 'Index ready' })
    const error = tail.getByRole('alert').filter({ hasText: 'Missing attachment' })
    assert.match(await info.innerText(), /Source documents loaded/)
    assert.match(await error.innerText(), /Referenced document is unavailable/)
  })

  await t.test('同一次压缩的状态和摘要片段合并成一条记录', async () => {
    const compression = tail.locator('details').filter({ has: page.locator('summary').filter({ hasText: 'Context compaction' }) })
    assert.equal(await compression.count(), 1)
    assert.match(await compression.locator('summary').innerText(), /Completed/)
    await compression.locator('summary').click()
    assert.ok(await compression.getByText('Retained the index.').isVisible())
    assert.doesNotMatch(await compression.innerText(), /Obsolete summary/)
  })

  await t.test('搜索工具展开后展示文本、图片、音频、链接和终端引用', async () => {
    const search = tail.locator('.agy-tool').filter({ hasText: 'Find index entries' })
    assert.equal(await search.locator('.agy-tool-title').innerText(), 'Search')
    await search.locator('[role=button][aria-expanded]').click()
    const body = search.locator('.agy-tool-body')
    assert.equal(await body.locator('strong').innerText(), 'Indexed document')
    assert.match(await body.locator('img').getAttribute('src'), /^data:image\/png;base64,/)
    assert.match(await body.locator('audio[controls]').getAttribute('src'), /^data:audio\/wav;base64,/)
    assert.equal(await body.getByRole('link', { name: 'Reference document' }).getAttribute('href'), 'https://example.org/reference')
    assert.ok(await body.getByText('Embedded note contents').isVisible())
    assert.ok(await body.getByText('test-terminal').isVisible())
    assert.ok(await body.getByText('1 match').isVisible())
    assert.ok(await tail.getByText('Index report contents').isVisible())
  })

  await t.test('网页获取和未注册工具保留调用状态与输出', async () => {
    const fetch = tail.locator('.agy-tool').filter({ hasText: 'Retrieve the reference' })
    const unknown = tail.locator('.agy-tool').filter({ hasText: 'Custom index check' })
    assert.equal(await fetch.getAttribute('data-status'), 'completed')
    await fetch.locator('[role=button][aria-expanded]').click()
    assert.ok(await fetch.getByText('Reference received').isVisible())
    assert.equal(await unknown.getAttribute('data-status'), 'failed')
    assert.ok(await unknown.locator('.agy-tool-failure').isVisible())
    await unknown.locator('[role=button][aria-expanded]').click()
    assert.ok(await unknown.getByText('Index is stale').isVisible())
  })
})
