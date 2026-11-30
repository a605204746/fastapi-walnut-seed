import type { FastifyRequest } from 'fastify'

import { HttpStatus } from '../common/enums.ts'
import { getSettings } from '../config/setting.ts'
import { getRedis, redisKey } from './redis.ts'
import { verifyJwt, type JwtPayload } from './jwt.ts'
import { ServiceException } from './exceptions.ts'
import { requestContext } from '../common/constant.ts'

/** 会话信息（存储在 Redis user_session:<session_id>）。 */
export interface SessionInfo {
  user_id: number | bigint
  user_name: string
  nickname: string
  dept_id: number | null
  dept_name: string
  dept_category: string
  user_status: string
  menu_permission: string[]
  role_permission: string[]
  menu_ids: number[]
  _active_timeout: number
}

/** 从请求头解析并验证 JWT，返回载荷；失败抛 NotLoginException。 */
export async function authenticateRequest(request: FastifyRequest, envName: string): Promise<JwtPayload> {
  const settings = getSettings(envName)
  const authorization = request.headers[settings.TOKEN_NAME.toLowerCase()]
  const token = Array.isArray(authorization) ? authorization[0] : authorization

  if (!token) {
    throw new ServiceException('认证失败，无法访问系统资源', HttpStatus.UNAUTHORIZED)
  }

  const tokenValue = token.startsWith('Bearer ') ? token.slice(7) : token
  const payload = verifyJwt(tokenValue, envName)

  // 校验 Redis 会话是否存在（滑动过期）
  const redis = getRedis(envName)
  const sessionKey = redisKey(envName, 'user_session', payload.sub)
  const sessionRaw = await redis.get(sessionKey)
  if (!sessionRaw) {
    throw new ServiceException('认证已过期，请重新登录', HttpStatus.UNAUTHORIZED)
  }

  // 校验 clientid 头（如配置）
  const clientidHeader = request.headers[settings.CLIENT_ID_HEADER.toLowerCase()]
  const clientid = Array.isArray(clientidHeader) ? clientidHeader[0] : clientidHeader
  if (clientid && clientid !== payload.clientid) {
    throw new ServiceException('客户端标识不匹配', HttpStatus.UNAUTHORIZED)
  }

  // 滑动续期：TTL < active_timeout/2 时续期
  if (settings.TOKEN_SLIDING_EXPIRE) {
    const session: SessionInfo = JSON.parse(sessionRaw)
    const ttl = await redis.ttl(sessionKey)
    if (ttl > 0 && ttl < session._active_timeout / 2) {
      await redis.expire(sessionKey, session._active_timeout)
      const accessTokenKey = redisKey(envName, 'access_token', payload.sub)
      await redis.expire(accessTokenKey, session._active_timeout)
      const onlineKey = redisKey(envName, 'online_tokens', tokenValue)
      await redis.expire(onlineKey, session._active_timeout)
    }
  }

  return payload
}

/** 获取当前请求的会话信息。 */
export async function getSession(request: FastifyRequest, envName: string): Promise<SessionInfo> {
  const payload = await authenticateRequest(request, envName)
  const redis = getRedis(envName)
  const sessionKey = redisKey(envName, 'user_session', payload.sub)
  const sessionRaw = await redis.get(sessionKey)
  if (!sessionRaw) {
    throw new ServiceException('会话不存在', HttpStatus.UNAUTHORIZED)
  }
  return JSON.parse(sessionRaw) as SessionInfo
}

/** 检查是否有指定权限码。 */
export function hasPermission(session: SessionInfo, permission: string): boolean {
  if (session.user_id === 1) return true  // 超级管理员
  return session.menu_permission.includes('*:*:*') || session.menu_permission.includes(permission)
}

/** 检查是否有指定角色。 */
export function hasRole(session: SessionInfo, roleKey: string): boolean {
  if (session.user_id === 1) return true  // 超级管理员
  return session.role_permission.includes('superadmin') || session.role_permission.includes(roleKey)
}
