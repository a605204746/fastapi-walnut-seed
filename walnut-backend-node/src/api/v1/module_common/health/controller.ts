import { statfs } from 'node:fs/promises'

import type { FastifyInstance, FastifyReply } from 'fastify'

import { sendError, sendSuccess } from '../../../../common/response.ts'
import { getSettings } from '../../../../config/setting.ts'
import { checkDatabase } from '../../../../core/database.ts'
import { checkRedis } from '../../../../core/redis.ts'

const startTime = new Date()

interface DependencyStatus {
  status: number
  latency_ms: number | null
}

function basePayload(envName: string): Record<string, unknown> {
  return {
    timestamp: formatLocalIsoNow(),
    version: getSettings(envName).VERSION,
    uptime_seconds: (Date.now() - startTime.getTime()) / 1000,
  }
}

function formatLocalIsoNow(): string {
  const d = new Date()
  const pad = (n: number, w = 2): string => String(n).padStart(w, '0')
  const base = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`
  return d.getMilliseconds() > 0 ? `${base}.${pad(d.getMilliseconds(), 3)}000` : base
}

async function checkDiskUsage(): Promise<number> {
  try {
    const stats = await statfs('/')
    return Math.round((Number(stats.blocks - stats.bfree) / Number(stats.blocks)) * 1000) / 10
  } catch {
    return -1
  }
}

export function registerHealthRoutes(app: FastifyInstance, envName: string): void {
  app.get('/common/health/check', async (_request, reply: FastifyReply) => {
    return sendSuccess(reply, { status: 1, ...basePayload(envName) }, '系统健康')
  })

  app.get('/common/health/live', async (_request, reply: FastifyReply) => {
    return sendSuccess(reply, { status: 1, ...basePayload(envName) }, '进程存活')
  })

  app.get('/common/health/ready', async (_request, reply: FastifyReply) => {
    const [db, redis] = await Promise.all([checkDatabase(envName), checkRedis(envName)])
    const dependencies: Record<string, DependencyStatus> = {
      database: { status: db.ok ? 1 : 0, latency_ms: db.latencyMs },
      redis: { status: redis.ok ? 1 : 0, latency_ms: redis.latencyMs },
    }
    const allOk = db.ok && redis.ok
    const payload = {
      status: allOk ? 1 : 0,
      dependencies,
      disk_usage: await checkDiskUsage(),
      ...basePayload(envName),
    }
    if (allOk) {
      return sendSuccess(reply, payload, '依赖就绪')
    }
    return sendError(reply, '依赖未就绪', 503, payload, 503)
  })
}
