import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify'

import { getSession } from '../../../../core/auth.ts'
import { getRedis, redisKey } from '../../../../core/redis.ts'
import { logger } from '../../../../core/logger.ts'

/** SSE 连接管理。 */
const sseConnections = new Map<string, FastifyReply>()

/** 注册 SSE 路由。 */
export function registerSSERoutes(app: FastifyInstance, envName: string): void {
  /** GET /resource/sse SSE 连接。 */
  app.get('/resource/sse', async (request: FastifyRequest<{ Querystring: { token?: string } }>, reply: FastifyReply) => {
    // SSE 使用 token 参数认证（而非 Authorization 头）
    const { token } = request.query
    if (!token) {
      reply.status(401).send({ error: '未提供认证令牌' })
      return
    }

    try {
      // 验证 token
      const session = await getSession(request, envName)
      const connectionId = `${session.user_id}_${Date.now()}`

      // 设置 SSE 响应头
      reply.raw.writeHead(200, {
        'Content-Type': 'text/event-stream',
        'Cache-Control': 'no-cache',
        'Connection': 'keep-alive',
        'X-Accel-Buffering': 'no',
      })

      // 保存连接
      sseConnections.set(connectionId, reply)

      // 发送连接成功事件
      reply.raw.write(`event: connected\ndata: ${JSON.stringify({ connectionId })}\n\n`)

      // 心跳
      const heartbeatInterval = setInterval(() => {
        reply.raw.write(`event: heartbeat\ndata: ${JSON.stringify({ time: Date.now() })}\n\n`)
      }, 30000)

      // 监听客户端断开
      request.raw.on('close', () => {
        clearInterval(heartbeatInterval)
        sseConnections.delete(connectionId)
        logger.info(`SSE 连接关闭: ${connectionId}`)
      })

      // 订阅 Redis 频道（用于跨实例广播）
      const redis = getRedis(envName)
      const subscriber = redis.duplicate()
      await subscriber.subscribe('sse:global')
      subscriber.on('message', (_channel: string, message: string) => {
        reply.raw.write(`event: message\ndata: ${message}\n\n`)
      })

      logger.info(`SSE 连接建立: ${connectionId}`)
    } catch (err) {
      reply.status(401).send({ error: '认证失败' })
    }
  })

  /** GET /resource/sse/close 关闭 SSE 连接。 */
  app.get('/resource/sse/close', async (request: FastifyRequest, reply: FastifyReply) => {
    const session = await getSession(request, envName)
    // 关闭该用户的所有 SSE 连接
    for (const [connectionId, connReply] of sseConnections.entries()) {
      if (connectionId.startsWith(`${session.user_id}_`)) {
        connReply.raw.end()
        sseConnections.delete(connectionId)
      }
    }
    return { success: true }
  })
}

/** 向所有 SSE 连接广播消息。 */
export function broadcastSSE(message: unknown): void {
  const data = JSON.stringify(message)
  for (const reply of sseConnections.values()) {
    reply.raw.write(`event: message\ndata: ${data}\n\n`)
  }
}
