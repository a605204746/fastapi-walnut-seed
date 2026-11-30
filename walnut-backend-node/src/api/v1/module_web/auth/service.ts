import { randomUUID } from 'node:crypto'
import type { FastifyRequest } from 'fastify'
import { and, count, eq, inArray } from 'drizzle-orm'

import { getDatabase } from '../../../../core/database.ts'
import { getRedis, redisKey } from '../../../../core/redis.ts'
import { getSettings } from '../../../../config/setting.ts'
import { signJwt, verifyJwt } from '../../../../core/jwt.ts'
import { verifyPassword, hashPassword } from '../../../../core/security.ts'
import { IdGeneratorUtil } from '../../../../core/snowflake.ts'
import { ServiceException } from '../../../../core/exceptions.ts'
import { HttpStatus } from '../../../../common/enums.ts'
import { Constants, SystemConstants } from '../../../../common/constant.ts'
import { MessageUtils } from '../../../../core/i18n.ts'
import { requestContext } from '../../../../common/constant.ts'
import { generateMath, generateChar } from './captcha.ts'
import { sysUser, sysUserRole } from '../../module_system/user/model.ts'
import { sysRole, sysRoleMenu } from '../../module_system/role/model.ts'
import { sysMenu } from '../../module_system/menu/model.ts'
import { sysDept } from '../../module_system/dept/model.ts'
import { sysClient } from '../../module_system/client/model.ts'
import { sysLogininfor } from '../../module_system/log/model.ts'

/** Redis 键前缀（对齐 Python CacheNames）。 */
const CacheNames = {
  CAPTCHA_CODE_KEY: 'global:captcha_codes:',
  PWD_ERR_CNT_KEY: 'pwd_err_cnt:',
  ONLINE_TOKEN_KEY: 'online_tokens:',
}

/** 登录请求体。 */
export interface LoginBody {
  clientId: string
  grantType: string
  tenantId?: string
  code?: string
  uuid?: string
  username: string
  password: string
}

/** 注册请求体。 */
export interface RegisterBody {
  clientId: string
  grantType: string
  tenantId?: string
  code?: string
  uuid?: string
  username: string
  password: string
  userType?: string
}

/** 会话信息（存储在 Redis）。 */
interface SessionInfo {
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

/** 客户端信息。 */
interface ClientInfo {
  client_id: string
  client_key: string
  device_type: string | null
  grant_type: string | null
  status: string | null
  timeout: number | null
  active_timeout: number | null
}

function getClientIp(request: FastifyRequest): string {
  const forwarded = request.headers['x-forwarded-for']
  if (forwarded) {
    const first = Array.isArray(forwarded) ? forwarded[0] : forwarded
    return (first ?? '').split(',')[0]?.trim() ?? request.ip
  }
  return request.ip
}

export class AuthService {
  private envName: string
  private request: FastifyRequest

  constructor(request: FastifyRequest, envName = 'dev') {
    this.envName = envName
    this.request = request
  }

  /** 加载客户端信息。 */
  private async loadClient(clientId: string): Promise<ClientInfo | null> {
    const { db } = getDatabase(this.envName)
    const result = await db
      .select()
      .from(sysClient)
      .where(and(eq(sysClient.client_id, clientId), eq(sysClient.del_flag, SystemConstants.NORMAL)))
      .limit(1)
    return result[0] ?? null
  }

  /** 加载用户（按用户名）。 */
  private async loadUserByUsername(username: string): Promise<typeof sysUser.$inferSelect | null> {
    const { db } = getDatabase(this.envName)
    const result = await db
      .select()
      .from(sysUser)
      .where(and(eq(sysUser.user_name, username), eq(sysUser.del_flag, SystemConstants.NORMAL)))
      .limit(1)
    return result[0] ?? null
  }

  /** 校验验证码。 */
  private async validateCaptcha(username: string, code: string | undefined, uuid: string | undefined): Promise<void> {
    const redis = getRedis(this.envName)
    const verifyKey = redisKey(this.envName, CacheNames.CAPTCHA_CODE_KEY + (uuid ?? ''))
    const captcha = await redis.get(verifyKey)
    await redis.del(verifyKey)

    const locale = requestContext(this.request).locale
    if (!captcha) {
      await this.recordLoginInfo(username, Constants.FAIL, MessageUtils.message(locale, 'user.jcaptcha.expire'))
      throw new ServiceException('验证码已失效', 10003)
    }
    if ((code ?? '').toLowerCase() !== captcha.toLowerCase()) {
      await this.recordLoginInfo(username, Constants.FAIL, MessageUtils.message(locale, 'user.jcaptcha.error'))
      throw new ServiceException('验证码错误', 10004)
    }
  }

  /** 检查登录重试次数。 */
  private async checkLogin(username: string, ip: string, mismatch: boolean): Promise<void> {
    const settings = getSettings(this.envName)
    const redis = getRedis(this.envName)
    const errorKey = redisKey(this.envName, CacheNames.PWD_ERR_CNT_KEY + username + ':' + ip)
    const maxRetry = settings.PASSWORD_MAX_RETRY_COUNT
    const lockTime = settings.PASSWORD_LOCK_TIME

    const raw = await redis.get(errorKey)
    const errorNumber = raw ? parseInt(raw, 10) : 0

    if (errorNumber >= maxRetry) {
      const locale = requestContext(this.request).locale
      await this.recordLoginInfo(username, Constants.FAIL, MessageUtils.message(locale, 'user.password.retry.limit.exceed', maxRetry, lockTime))
      throw new ServiceException(`密码输入错误${maxRetry}次，帐户锁定${lockTime}分钟`, 10005)
    }

    if (mismatch) {
      const newCount = errorNumber + 1
      await redis.set(errorKey, String(newCount), 'EX', lockTime * 60)
      if (newCount >= maxRetry) {
        const locale = requestContext(this.request).locale
        await this.recordLoginInfo(username, Constants.FAIL, MessageUtils.message(locale, 'user.password.retry.limit.exceed', maxRetry, lockTime))
        throw new ServiceException(`密码输入错误${maxRetry}次，帐户锁定${lockTime}分钟`, 10005)
      }
      const locale = requestContext(this.request).locale
      await this.recordLoginInfo(username, Constants.FAIL, MessageUtils.message(locale, 'user.password.not.match'))
      throw new ServiceException('用户不存在/密码错误', 10005)
    }

    await redis.del(errorKey)
  }

  /** 构建会话信息。 */
  private async buildSessionInfo(user: typeof sysUser.$inferSelect): Promise<SessionInfo> {
    const { db } = getDatabase(this.envName)
    const userId = user.id
    const isSuper = userId === 1n

    let deptName = ''
    let deptCategory = ''
    if (user.dept_id) {
      const deptResult = await db.select().from(sysDept).where(eq(sysDept.id, user.dept_id)).limit(1)
      const dept = deptResult[0]
      if (dept) {
        deptName = dept.dept_name ?? ''
        deptCategory = dept.dept_category ?? ''
      }
    }

    let rolePermission: string[]
    let menuIds: number[]
    let menuPermission: string[]

    if (isSuper) {
      rolePermission = [SystemConstants.SUPER_ADMIN_ROLE_KEY]
      menuPermission = ['*:*:*']
      const menuResult = await db.select({ id: sysMenu.id }).from(sysMenu).where(eq(sysMenu.status, SystemConstants.NORMAL))
      menuIds = menuResult.map((m: { id: bigint }) => Number(m.id))
    } else {
      // 用户的有效角色
      const roleResult = await db
        .select({ role: sysRole })
        .from(sysRole)
        .innerJoin(sysUserRole, eq(sysUserRole.role_id, sysRole.id))
        .where(
          and(
            eq(sysUserRole.user_id, userId),
            eq(sysRole.status, SystemConstants.NORMAL),
            eq(sysRole.del_flag, SystemConstants.NORMAL),
          ),
        )
      const roles = roleResult.map((r: { role: typeof sysRole.$inferSelect }) => r.role)
      rolePermission = roles.map((r: typeof sysRole.$inferSelect) => r.role_key).filter(Boolean)
      const roleIds = roles.map((r: typeof sysRole.$inferSelect) => r.id)

      menuIds = []
      menuPermission = []
      if (roleIds.length > 0) {
        const menuResult = await db
          .select({ menu: sysMenu })
          .from(sysMenu)
          .innerJoin(sysRoleMenu, eq(sysRoleMenu.menu_id, sysMenu.id))
          .where(and(inArray(sysRoleMenu.role_id, roleIds), eq(sysMenu.status, SystemConstants.NORMAL)))
        const menus = menuResult.map((m: { menu: typeof sysMenu.$inferSelect }) => m.menu)
        const idSet = new Set<number>()
        for (const m of menus) idSet.add(Number(m.id))
        menuIds = [...idSet].sort((a, b) => a - b)
        const permSet = new Set<string>()
        for (const m of menus) {
          if (m.perms && m.perms.trim()) permSet.add(m.perms)
        }
        menuPermission = [...permSet].sort()
      }
    }

    return {
      user_id: Number(userId),
      user_name: user.user_name,
      nickname: user.nick_name,
      dept_id: user.dept_id ? Number(user.dept_id) : null,
      dept_name: deptName,
      dept_category: deptCategory,
      user_status: user.status ?? '0',
      menu_permission: menuPermission,
      role_permission: rolePermission,
      menu_ids: menuIds,
      _active_timeout: 0, // 后续填充
    }
  }

  /** 密码登录。 */
  async loginPassword(body: LoginBody): Promise<Record<string, unknown>> {
    const settings = getSettings(this.envName)
    const client = await this.loadClient(body.clientId)
    if (!client || !(client.grant_type ?? '').includes(body.grantType)) {
      const locale = requestContext(this.request).locale
      throw new ServiceException(MessageUtils.message(locale, 'auth.grant.type.error'), 500)
    }
    if (client.status !== SystemConstants.NORMAL) {
      const locale = requestContext(this.request).locale
      throw new ServiceException(MessageUtils.message(locale, 'auth.grant.type.blocked'), 500)
    }
    if (body.grantType !== 'password') {
      throw new ServiceException('授权类型不正确!', 500)
    }

    const username = body.username
    const password = body.password
    const ip = getClientIp(this.request)

    if (settings.CAPTCHA_ENABLE) {
      await this.validateCaptcha(username, body.code, body.uuid)
    }

    const user = await this.loadUserByUsername(username)
    if (user && user.status === SystemConstants.DISABLE) {
      const locale = requestContext(this.request).locale
      throw new ServiceException(MessageUtils.message(locale, 'user.blocked', username), 10002)
    }

    let mismatch = true
    if (user) {
      try {
        mismatch = !verifyPassword(password, user.password ?? '')
      } catch {
        mismatch = true
      }
    }
    await this.checkLogin(username, ip, mismatch)

    const sessionInfo = await this.buildSessionInfo(user!)
    const loginResp = await this.doLogin(user!, sessionInfo, client)

    await this.recordLoginInfo(username, Constants.SUCCESS, '登录成功')
    await this.recordLoginDate(user!.id, ip)
    return loginResp
  }

  /** 发放 JWT 并写入会话。 */
  private async doLogin(user: typeof sysUser.$inferSelect, sessionInfo: SessionInfo, client: ClientInfo): Promise<Record<string, unknown>> {
    const settings = getSettings(this.envName)
    const sessionId = randomUUID().replaceAll('-', '')
    const timeout = client.timeout ?? settings.ACCESS_TOKEN_EXPIRE_SECONDS
    const activeTimeout = Math.min(client.active_timeout ?? timeout, timeout)

    if (timeout <= 0 || activeTimeout <= 0) {
      throw new ServiceException('客户端 token 超时时间配置无效', 500)
    }

    const jwtExpire = timeout
    const payload = {
      sub: sessionId,
      user_id: Number(user.id),
      user_name: user.user_name,
      dept_id: sessionInfo.dept_id,
      dept_name: sessionInfo.dept_name,
      dept_category: sessionInfo.dept_category,
      clientid: client.client_id,
      is_refresh: false,
      exp: Math.floor(Date.now() / 1000) + jwtExpire,
    }
    const token = signJwt(payload, this.envName)

    sessionInfo._active_timeout = activeTimeout
    const sessionTtl = settings.TOKEN_SLIDING_EXPIRE ? activeTimeout : timeout

    const redis = getRedis(this.envName)
    await redis.set(redisKey(this.envName, 'user_session', sessionId), JSON.stringify(sessionInfo), 'EX', sessionTtl)
    await redis.set(redisKey(this.envName, 'access_token', sessionId), token, 'EX', sessionTtl)

    // 在线用户信息
    const onlineDto = {
      tokenId: token,
      userName: user.user_name,
      deptName: sessionInfo.dept_name || '',
      ipaddr: getClientIp(this.request),
      loginLocation: '',
      browser: '',
      os: '',
      loginTime: Date.now(),
      clientKey: client.client_key,
      deviceType: client.device_type,
    }
    await redis.set(redisKey(this.envName, CacheNames.ONLINE_TOKEN_KEY + token), JSON.stringify(onlineDto), 'EX', sessionTtl)

    return {
      access_token: token,
      refresh_token: null,
      expire_in: timeout,
      refresh_expire_in: null,
      client_id: client.client_id,
      scope: null,
      openid: null,
    }
  }

  /** 登出。 */
  async logout(): Promise<void> {
    const settings = getSettings(this.envName)
    const authorization = this.request.headers[settings.TOKEN_NAME.toLowerCase()] ?? ''
    const tokenValue = Array.isArray(authorization) ? authorization[0] : authorization
    const token = (tokenValue ?? '').startsWith('Bearer ') ? (tokenValue ?? '').slice(7) : tokenValue

    let username: string | null = null
    if (token) {
      try {
        const payload = verifyJwt(token, this.envName)
        const sessionId = payload.sub
        username = payload.user_name

        const redis = getRedis(this.envName)
        const sessionRaw = await redis.get(redisKey(this.envName, 'user_session', sessionId))
        if (sessionRaw) {
          const session: SessionInfo = JSON.parse(sessionRaw)
          username = session.user_name
        }
        await redis.del(redisKey(this.envName, 'user_session', sessionId))
        await redis.del(redisKey(this.envName, 'access_token', sessionId))
        await redis.del(redisKey(this.envName, CacheNames.ONLINE_TOKEN_KEY + token))
      } catch {
        // 忽略无效 token
      }
    }
    if (username) {
      await this.recordLoginInfo(username, Constants.LOGOUT, '退出成功')
    }
  }

  /** 注册。 */
  async register(body: RegisterBody): Promise<void> {
    const settings = getSettings(this.envName)
    const username = body.username
    const password = body.password

    if (settings.CAPTCHA_ENABLE) {
      await this.validateCaptcha(username, body.code, body.uuid)
    }

    const { db } = getDatabase(this.envName)
    const countResult = await db
      .select({ count: count() })
      .from(sysUser)
      .where(and(eq(sysUser.user_name, username), eq(sysUser.del_flag, SystemConstants.NORMAL)))
    if ((countResult[0]?.count ?? 0) > 0) {
      const locale = requestContext(this.request).locale
      throw new ServiceException(MessageUtils.message(locale, 'user.register.exists', username), 10006)
    }

    const newUser = {
      id: IdGeneratorUtil.nextLongId(this.envName),
      user_name: username,
      nick_name: username,
      password: hashPassword(password),
      user_type: body.userType ?? '00',
      status: '0',
      del_flag: '0',
      create_by: -1n,
      update_by: -1n,
      create_time: new Date(),
      update_time: new Date(),
    }
    await db.insert(sysUser).values(newUser)
    await this.recordLoginInfo(username, Constants.REGISTER, '注册成功')
  }

  /** 生成验证码。 */
  async getCaptcha(): Promise<Record<string, unknown>> {
    const settings = getSettings(this.envName)
    if (!settings.CAPTCHA_ENABLE) {
      return { captchaEnabled: false }
    }

    const uuid = randomUUID().replaceAll('-', '')
    let text: string
    let answer: string
    let img: string

    if (settings.CAPTCHA_TYPE === 'math') {
      ;[text, answer, img] = generateMath(settings.CAPTCHA_NUMBER_LENGTH)
    } else {
      ;[text, answer, img] = generateChar(settings.CAPTCHA_CHAR_LENGTH)
    }

    const redis = getRedis(this.envName)
    await redis.set(redisKey(this.envName, CacheNames.CAPTCHA_CODE_KEY + uuid), answer, 'EX', settings.CAPTCHA_EXPIRE_SECONDS)

    return {
      captchaEnabled: true,
      uuid,
      img,
    }
  }

  /** 记录登录日志。 */
  private async recordLoginInfo(username: string, status: string, message: string): Promise<void> {
    try {
      const { db } = getDatabase(this.envName)
      await db.insert(sysLogininfor).values({
        id: IdGeneratorUtil.nextLongId(this.envName),
        user_name: username,
        ipaddr: getClientIp(this.request),
        login_location: '',
        browser: '',
        os: '',
        status,
        msg: message,
        login_time: new Date(),
      })
    } catch {
      // 登录日志模块未就绪，忽略
    }
  }

  /** 更新最后登录时间。 */
  private async recordLoginDate(userId: bigint, ip: string): Promise<void> {
    try {
      const { db } = getDatabase(this.envName)
      await db.update(sysUser).set({ login_ip: ip, login_date: new Date(), update_by: userId }).where(eq(sysUser.id, userId))
    } catch {
      // 忽略
    }
  }
}
