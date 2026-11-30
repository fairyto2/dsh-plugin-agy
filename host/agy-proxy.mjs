import { execFile } from 'node:child_process'
import { isIPv6 } from 'node:net'
import { promisify } from 'node:util'

const run = promisify(execFile)

// CFNetwork 返回当前生效的网络服务设置，同时保留系统例外列表。
const readSettings = `
ObjC.import('CFNetwork')
const dictionary = $.CFNetworkCopySystemProxySettings()
const settings = ObjC.deepUnwrap(ObjC.castRefToObject(dictionary))
const keys = ['HTTPEnable', 'HTTPProxy', 'HTTPPort', 'HTTPSEnable', 'HTTPSProxy', 'HTTPSPort',
  'SOCKSEnable', 'SOCKSProxy', 'SOCKSPort', 'ExceptionsList', 'ProxyAutoConfigEnable', 'ProxyAutoDiscoveryEnable']
JSON.stringify(Object.fromEntries(keys.filter(key => key in settings).map(key => [key, settings[key]])))
`

function endpoint(settings, key, scheme) {
  if (!settings[`${key}Enable`]) return
  const host = settings[`${key}Proxy`]
  const port = settings[`${key}Port`]
  if (!host || !Number.isInteger(port) || port < 1 || port > 65535) throw new Error(`macOS ${key} 代理配置无效`)
  const authority = isIPv6(host) ? `[${host}]` : host
  return `${scheme}://${authority}:${port}`
}

export async function configureSystemProxy(env) {
  if (process.platform !== 'darwin') return env
  const { stdout } = await run('/usr/bin/osascript', ['-l', 'JavaScript', '-e', readSettings], { timeout: 10_000 })
  const settings = JSON.parse(stdout)
  const socks = endpoint(settings, 'SOCKS', 'socks5')
  const http = endpoint(settings, 'HTTP', 'http')
  const https = endpoint(settings, 'HTTPS', 'http')
  for (const [key, active] of [['HTTP_PROXY', http ?? socks], ['HTTPS_PROXY', https ?? socks], ['ALL_PROXY', socks]]) {
    const value = active ?? env[key] ?? env[key.toLowerCase()]
    if (value) env[key] = env[key.toLowerCase()] = value
  }
  if ((settings.ProxyAutoConfigEnable || settings.ProxyAutoDiscoveryEnable) && !env.HTTPS_PROXY && !env.ALL_PROXY) {
    throw new Error('macOS 使用自动代理。请为启动 DSH 的进程设置 HTTPS_PROXY 以供 AGY 使用。')
  }
  const bypass = [env.NO_PROXY, env.no_proxy, 'localhost', '127.0.0.0/8', '::1', ...(settings.ExceptionsList ?? [])]
    .filter(Boolean).flatMap(value => value.split(',')).map(value => value.trim())
    .filter(value => value && value !== '<local>')
  env.NO_PROXY = env.no_proxy = [...new Set(bypass)].join(',')
  return env
}
