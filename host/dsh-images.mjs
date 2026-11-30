import { createUserMessage } from '@deepseek-ai/dsh-llm'
import { z } from 'zod'

const imageId = /^agy-image-[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
const actionSchema = z.object({
  type: z.literal('image-prompt'),
  requestId: z.string().regex(imageId),
  text: z.string(),
  attachments: z.array(z.discriminatedUnion('type', [
    z.object({
      type: z.literal('image'), mediaType: z.enum(['image/png', 'image/jpeg', 'image/webp', 'image/gif']),
      data: z.string().min(1), name: z.string().optional(),
    }),
    z.object({ type: z.literal('file'), receiptId: z.string().min(1) }),
  ])).min(1),
})

export const imageAdmissions = {
  key: 'agyImageAdmissions',
  stateVersion: 1,
  stateSchema: z.array(z.string()),
  init: () => [],
  apply(ids, event) {
    if (event.type !== 'agent/inbox/spliced') return ids
    const added = event.data.inserted.map(message => message.source?.rpcId)
      .filter(id => typeof id === 'string' && imageId.test(id) && !ids.includes(id))
    return added.length ? [...ids, ...added] : ids
  },
}

export function submitImages(ctx, entry, action, signal) {
  const validated = actionSchema.parse(action)
  const { requestId, attachments, text } = validated
  if (!attachments.some(part => part.type === 'image')) throw new Error('请在输入框添加至少一张图片')
  const { agent } = entry
  if (ctx.sessionProjections.stateOf(agent.session, imageAdmissions.key).includes(requestId)) return
  entry.imageRequests ??= new Map()
  if (entry.imageRequests.has(requestId)) return entry.imageRequests.get(requestId)
  const admit = async () => {
    const receiptIds = new Set()
    const parts = attachments.map(part => {
      if (part.type === 'image') return part
      const attachment = ctx.fileUploads.resolve(agent, part.receiptId)
      if (!attachment) throw new Error('该文件的上传凭据不属于当前会话，或已经失效')
      receiptIds.add(part.receiptId)
      return { type: 'file', attachment }
    })
    if (text.length) parts.push({ type: 'text', text })
    const content = await ctx.attachments.admitPromptContent(parts)
    signal.throwIfAborted()
    if (ctx.agents.get(agent.id) !== agent || ctx.sessionProjections.stateOf(agent.session, 'agentPreset') !== 'agy') {
      throw new Error('DSH 会话已变更，请重新提交')
    }
    const binding = ctx.fileUploads.bindPrompt(agent, [...receiptIds], requestId)
    try {
      agent.followup(createUserMessage({ content, source: { kind: 'user', rpcId: requestId } }))
      binding.commit()
    } finally {
      binding[Symbol.dispose]()
    }
  }
  const result = admit().finally(() => entry.imageRequests.delete(requestId))
  entry.imageRequests.set(requestId, result)
  return result
}
