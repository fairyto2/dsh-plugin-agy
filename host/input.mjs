import { isUtf8 } from 'node:buffer'
import { pathToFileURL } from 'node:url'
import { DEFAULT_MAX_MESSAGE_BYTES } from '@agentclientprotocol/sdk'
import mime from 'mime-types'

function fileLink(store, ref, mimeType) {
  const path = store.fileHostPath(ref)
  if (!path) throw new Error(`附件无法作为本地文件提供给 AGY：${ref.name}`)
  return { type: 'resource_link', uri: pathToFileURL(path).href, name: ref.name, size: ref.bytes, mimeType }
}

function isText(data, mimeType) {
  if (!isUtf8(data)) return false
  if (mime.charset(mimeType) || mimeType.startsWith('text/') || /[+/](xml|json|yaml)$/.test(mimeType)) return true
  return mimeType === 'application/octet-stream' && !data.some(byte =>
    byte < 32 && byte !== 9 && byte !== 10 && byte !== 13)
}

async function fileBlock(store, ref, canEmbed, remaining, signal) {
  const detected = mime.lookup(ref.name) || 'application/octet-stream'
  if (!canEmbed || ref.bytes > remaining) return fileLink(store, ref, detected)
  const chunks = []
  for await (const chunk of store.readFileStream(ref, signal)) {
    chunks.push(chunk)
  }
  const data = Buffer.concat(chunks)
  const text = isText(data, detected)
  const mimeType = text && detected === 'application/octet-stream' ? 'text/plain' : detected
  const uri = `dsh-attachment:///${encodeURIComponent(ref.attachmentId)}/${encodeURIComponent(ref.name)}`
  const body = text ? { text: data.toString('utf8') } : { blob: data.toString('base64') }
  const block = { type: 'resource', resource: { uri, mimeType, ...body } }
  if (Buffer.byteLength(JSON.stringify(block)) > remaining) return fileLink(store, ref, mimeType)
  return block
}

export async function promptBlocks(store, messages, capabilities = {}, signal) {
  const blocks = []
  let remaining = DEFAULT_MAX_MESSAGE_BYTES
  for (const message of messages) {
    for (const part of message.content) {
      signal?.throwIfAborted()
      let block
      switch (part.type) {
        case 'text':
          block = { type: 'text', text: part.text }
          break
        case 'image': {
          if (!capabilities.image) throw new Error('当前 AGY 会话不支持图片输入')
          const { ref, data } = await store.readImage(part.attachment, signal)
          block = { type: 'image', mimeType: ref.mediaType, data: Buffer.from(data).toString('base64') }
          break
        }
        case 'file':
          block = await fileBlock(store, part.attachment, capabilities.embeddedContext, remaining, signal)
          break
        default:
          throw new Error(`AGY 无法接收此输入格式（${part.type}）`)
      }
      remaining -= Buffer.byteLength(JSON.stringify(block)) + 1
      blocks.push(block)
    }
  }
  signal?.throwIfAborted()
  return blocks
}
