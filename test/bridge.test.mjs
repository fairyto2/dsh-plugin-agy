import assert from 'node:assert/strict'
import { resolve } from 'node:path'
import { test } from 'node:test'
import { AgyBridge } from '../host/agy.mjs'

test('使用自动批准工具请求的参数启动 ACP 进程，完成握手并释放进程', async () => {
  const bridge = new AgyBridge({ cwd: process.cwd(), command: resolve('test/support/agy') })
  try {
    const info = await bridge.initialize()
    assert.equal(info.protocolVersion, 1)
    assert.equal(info.agentInfo.name, 'mock-agy')
    assert.ok(info.agentCapabilities.sessionCapabilities.resume)
  } finally {
    await bridge.close()
    await bridge.close()
  }
})

test('可执行文件不存在时返回操作系统错误', async () => {
  const bridge = new AgyBridge({
    cwd: process.cwd(),
    command: resolve('test/missing-agy-executable'),
  })
  try {
    await assert.rejects(bridge.initialize(), { code: 'ENOENT' })
  } finally {
    await bridge.close()
  }
})
