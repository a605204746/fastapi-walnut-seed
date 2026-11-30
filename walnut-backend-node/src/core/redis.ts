import Redis from 'ioredis'

import { getSettings } from '../config/setting.ts'
import { logger } from './logger.ts'

const clientsByEnv = new Map<string, Redis>()

export function getRedis(envName = 'dev'): Redis {
  let client = clientsByEnv.get(envName)
  if (client && client.status !== 'end') return client
  const settings = getSettings(envName)
  client = new Redis({
    host: settings.REDIS_HOST,
    port: settings.REDIS_PORT,
    db: settings.REDIS_DB_NAME,
    username: settings.REDIS_USER || undefined,
    password: settings.REDIS_PASSWORD || undefined,
    lazyConnect: false,
    enableOfflineQueue: true,
    maxRetriesPerRequest: 3,
  })
  client.on('error', (err) => logger.warn(`Redis 连接异常: ${err.message}`))
  clientsByEnv.set(envName, client)
  return client
}

export async function closeRedis(): Promise<void> {
  for (const [env, client] of clientsByEnv) {
    clientsByEnv.delete(env)
    await client.quit().catch((err: unknown) => logger.warn(`关闭 Redis 连接失败: ${String(err)}`))
  }
}

/** 带根前缀的 Redis 键（对齐 Python redis_crud 的键拼接：prefix:xxx）。 */
export function redisKey(envName: string, ...parts: (string | number)[]): string {
  return [getSettings(envName).REDIS_KEY_PREFIX, ...parts].join(':')
}

export async function checkRedis(envName: string): Promise<{ ok: boolean; latencyMs: number | null }> {
  const start = performance.now()
  try {
    await getRedis(envName).ping()
    return { ok: true, latencyMs: Math.round((performance.now() - start) * 100) / 100 }
  } catch (err) {
    logger.warn(`Redis 健康检查失败: ${String(err instanceof Error ? err.message : err)}`)
    return { ok: false, latencyMs: null }
  }
}
