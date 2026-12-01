import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { finish, openWorkspace, selectAgy } from './support/web.mjs'

test('选择 /agy-image 并点击发送按钮，图片和文字一起交给 ACP', async t => {
  const session = await selectAgy(await openWorkspace(t))
  const { page, composer, sessionId } = session
  const card = page.locator('[data-composer-card]:visible').last()
  await composer.pressSequentially('/agy-image')
  const menu = page.getByRole('listbox', { name: 'Trigger suggestions' })
  await menu.getByRole('option', { name: /^agy-image\b/i }).click()
  await composer.locator('[data-composer-command="agy-image"]').waitFor()
  const text = 'Read this image'
  await composer.press('End')
  await page.keyboard.insertText(text)
  const playwright = dirname(fileURLToPath(import.meta.resolve('playwright-core/package.json')))
  const path = resolve(playwright, 'lib/server/chromium/appIcon.png')
  const png = await readFile(path)
  await card.locator('input[type=file]').setInputFiles(path)
  await card.getByRole('img', { name: 'appIcon.png' }).waitFor()
  const [response] = await Promise.all([
    page.waitForResponse(res => res.url().endsWith('/api/agy/control') &&
      res.request().postDataJSON()?.action?.type === 'image-prompt'),
    card.getByRole('button', { name: 'Send message', exact: true }).click(),
  ])
  assert.equal(response.status(), 200)
  const payload = response.request().postDataJSON()
  assert.equal(payload.sessionId, sessionId)
  assert.equal(payload.action.text, text)
  assert.match(payload.action.requestId, /^agy-image-/)
  assert.equal(payload.action.attachments.length, 1)
  const [attachment] = payload.action.attachments
  assert.equal(attachment.type, 'image')
  assert.equal(attachment.mediaType, 'image/png')
  assert.deepEqual(Buffer.from(attachment.data, 'base64'), png)
  assert.equal(await finish(session), 'image: image/png ' + createHash('sha256').update(png).digest('hex'))
})
