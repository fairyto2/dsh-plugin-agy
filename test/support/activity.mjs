import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'

const png = 'iVBORw0KGgoAAAANSUhEUgAAAEgAAABICAIAAADajyQQAAAACXBIWXMAAAABAAAAAQBPJcTWAAAAbUlEQVR4nO3PAQkAIADAMAX7RxZTiFy2BP8ce48frdcBtxirMVZjrMZYjbEaYzXGaozVGKsxVmOsxliNsRpjNcZqjNUYqzFWY6zGWI2xGmM1xmqM1RirMVZjrMZYjbEaYzXGaozVGKsxVmOs5gB0fwMamWjaugAAAABJRU5ErkJggg=='
const wav = 'UklGRv////9XQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgATElTVBoAAABJTkZPSVNGVA4AAABMYXZmNjIuMTIuMTAwAGRhdGH/////gICAgICAgIA='

export async function showActivity(send, capabilities) {
  assert.ok(capabilities.session?.notices, '客户端需要在握手时声明支持会话提示')
  assert.ok(capabilities.session?.compaction, '客户端需要在握手时声明支持压缩进度')
  const compactionId = randomUUID()
  const searchId = randomUUID()
  const parts = [
    { type: 'content', content: { type: 'text', text: '**Indexed document**' } },
    { type: 'content', content: { type: 'image', data: png, mimeType: 'image/png' } },
    { type: 'content', content: { type: 'audio', data: wav, mimeType: 'audio/wav' } },
    { type: 'content', content: { type: 'resource_link', uri: 'https://example.org/reference', name: 'Reference document' } },
    { type: 'content', content: { type: 'resource', resource: { uri: 'urn:test:note', text: 'Embedded note contents' } } },
    { type: 'terminal', terminalId: 'test-terminal' },
  ]
  for (const update of [
    { sessionUpdate: 'plan', entries: [{ content: 'Inspect the index', priority: 'medium', status: 'in_progress' }] },
    { sessionUpdate: 'plan', entries: [{ content: 'Inspect the index', priority: 'medium', status: 'completed' }] },
    { sessionUpdate: 'usage_update', used: 100, size: 4096 },
    { sessionUpdate: 'usage_update', used: 192, size: 4096 },
    { sessionUpdate: 'session_info_update', title: 'Index review' },
    { sessionUpdate: 'notice', severity: 'info', title: 'Index ready', description: 'Source documents loaded.' },
    { sessionUpdate: 'notice', severity: 'error', title: 'Missing attachment', description: 'Referenced document is unavailable.' },
    { sessionUpdate: 'compaction_update', compactionId, status: 'in_progress', summary: [{ type: 'text', text: 'Obsolete summary.' }] },
    { sessionUpdate: 'compaction_update', compactionId, status: 'in_progress', summary: null },
    { sessionUpdate: 'compaction_summary_chunk', compactionId, content: { type: 'text', text: 'Retained ' } },
    { sessionUpdate: 'compaction_summary_chunk', compactionId, content: { type: 'text', text: 'the index.' } },
    { sessionUpdate: 'compaction_update', compactionId, status: 'completed' },
    { sessionUpdate: 'tool_call', toolCallId: searchId, kind: 'search', title: 'Find index entries', status: 'in_progress',
      rawInput: { query: 'index' } },
    { sessionUpdate: 'tool_call_update', toolCallId: searchId, status: 'completed', content: parts, rawOutput: '1 match' },
    { sessionUpdate: 'tool_call', toolCallId: randomUUID(), kind: 'fetch', title: 'Retrieve the reference',
      status: 'completed', rawOutput: 'Reference received' },
    { sessionUpdate: 'tool_call', toolCallId: randomUUID(), kind: 'other', title: 'Custom index check',
      status: 'failed', rawOutput: 'Index is stale' },
    { sessionUpdate: 'agent_message_chunk', content: { type: 'resource', resource: { uri: 'urn:test:report', text: 'Index report contents' } } },
  ]) await send(update)
}
