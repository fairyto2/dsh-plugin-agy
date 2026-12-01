import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { mkdir, mkdtemp, readFile, rm } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { Context } from '@deepseek-ai/cordis'
import { LocalAttachmentStore } from '@deepseek-ai/dsh-attachment-local'
import { createUserMessage } from '@deepseek-ai/dsh-llm'
import { imageAdmissions, submitImages } from '../host/dsh-images.mjs'
import { promptBlocks } from '../host/input.mjs'

test('DSH 已保存的文本、二进制文件和图片可转换为 ACP 输入', async t => {
  const parent = resolve('.work/host-tests')
  await mkdir(parent, { recursive: true })
  const directory = await mkdtemp(resolve(parent, 'attachments-'))
  t.after(() => rm(directory, { recursive: true, force: true }))
  const store = new LocalAttachmentStore(new Context(), { dshHome: directory })
  const json = await readFile('package.json')
  const playwright = dirname(fileURLToPath(import.meta.resolve('playwright-core/package.json')))
  const png = await readFile(resolve(playwright, 'lib/server/chromium/appIcon.png'))

  const textFile = await store.saveFile({ name: '项目 配置.json', data: json })
  const binaryFile = await store.saveFile({ name: 'browser.png', data: png })
  const extensionless = await store.saveFile({ name: '说明', data: await readFile('README.md') })
  const image = await store.saveImage({ name: 'browser.png', mediaType: 'image/png', data: png })
  const message = createUserMessage({ source: { kind: 'user' }, content: [
    { type: 'text', text: '读取附件' }, { type: 'file', attachment: textFile },
    { type: 'file', attachment: binaryFile }, { type: 'file', attachment: extensionless },
    { type: 'image', attachment: image },
  ] })
  const blocks = await promptBlocks(store, [message], { embeddedContext: true, image: true })
  assert.deepEqual(blocks.map(part => part.type), ['text', 'resource', 'resource', 'resource', 'image'])
  assert.equal(blocks[0].text, message.content[0].text)
  assert.equal(blocks[1].resource.text, json.toString())
  assert.equal(blocks[1].resource.mimeType, 'application/json')
  assert.equal(decodeURIComponent(new URL(blocks[1].resource.uri).pathname.split('/').pop()), textFile.name)
  assert.equal(blocks[2].resource.mimeType, 'image/png')
  assert.deepEqual(Buffer.from(blocks[2].resource.blob, 'base64'), png)
  assert.equal(blocks[3].resource.mimeType, 'text/plain')
  assert.equal(blocks[3].resource.text, await readFile('README.md', 'utf8'))
  const storedImage = await store.readImage(image)
  assert.equal(blocks[4].mimeType, storedImage.ref.mediaType)
  assert.deepEqual(Buffer.from(blocks[4].data, 'base64'), Buffer.from(storedImage.data))

  const fileMessage = createUserMessage({ source: message.source, content: [message.content[1]] })
  const [link] = await promptBlocks(store, [fileMessage])
  assert.equal(link.type, 'resource_link')
  assert.equal(link.name, textFile.name)
  assert.equal(link.size, json.byteLength)
  assert.deepEqual(await readFile(new URL(link.uri)), json)
  await assert.rejects(promptBlocks(store, [message], { embeddedContext: true }), /不支持图片输入/)
  await assert.rejects(promptBlocks(store, [message], {}, AbortSignal.abort()), { name: 'AbortError' })
})

test('图片请求在接收文件前校验请求编号、媒体格式和必填图片', async () => {
  const ctx = new Context()
  const id = 'agy-image-' + randomUUID()
  const base = { type: 'image-prompt', requestId: id, text: '', attachments: [] }
  const signal = new AbortController().signal
  assert.throws(() => submitImages(ctx, undefined, base, signal), { name: 'ZodError' })
  const file = { type: 'file', receiptId: randomUUID() }
  assert.throws(() => submitImages(ctx, undefined, { ...base, requestId: randomUUID(), attachments: [file] }, signal),
    { name: 'ZodError' })
  assert.throws(() => submitImages(ctx, undefined, { ...base, attachments: [file] }, signal), /至少一张图片/)
  const svg = { type: 'image', mediaType: 'image/svg+xml', data: await readFile('icon.svg', 'base64'), name: 'icon.svg' }
  assert.throws(() => submitImages(ctx, undefined, { ...base, attachments: [svg] }, signal), { name: 'ZodError' })
})

test('已进入收件箱的图片请求编号在事件重放时保持唯一', () => {
  const id = 'agy-image-' + randomUUID()
  const message = createUserMessage({ content: [{ type: 'text', text: '查看附件' }], source: { kind: 'user', rpcId: id } })
  const other = createUserMessage({ content: [{ type: 'text', text: '继续' }], source: { kind: 'user', rpcId: randomUUID() } })
  const event = { type: 'agent/inbox/spliced', data: { inserted: [message, other] } }
  const admitted = imageAdmissions.apply(imageAdmissions.init(), event)
  assert.deepEqual(admitted, [id])
  assert.equal(imageAdmissions.apply(admitted, event), admitted)
})
