import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify'
import { HttpStatus } from '../common/enums.ts'
import { sendError } from '../common/response.ts'
import { logger } from './logger.ts'

/** 业务异常（对齐 Python ServiceException：业务错误 HTTP 200，真实码在 body.code）。 */
export class ServiceException extends Error {
  code?: number
  detailMessage?: string
  messageCode?: string
  args: unknown[]

  constructor(message?: string, code?: number, opts?: { detailMessage?: string; messageCode?: string; args?: unknown[] }) {
    super(message ?? '')
    this.name = 'ServiceException'
    this.code = code
    this.detailMessage = opts?.detailMessage
    this.messageCode = opts?.messageCode
    this.args = opts?.args ?? []
  }
}

/** 认证失败（401，走信封体）。 */
export class NotLoginException extends ServiceException {
  constructor(message = '认证失败，无法访问系统资源', code: number = HttpStatus.UNAUTHORIZED) {
    super(message, code)
    this.name = 'NotLoginException'
  }
}

/** 权限码校验失败（403）。 */
export class NotPermissionException extends ServiceException {
  constructor(message = '没有访问权限，请联系管理员授权', code: number = HttpStatus.FORBIDDEN) {
    super(message, code)
    this.name = 'NotPermissionException'
  }
}

/** 角色权限校验失败（403）。 */
export class NotRoleException extends ServiceException {
  constructor(message = '没有访问权限，请联系管理员授权', code: number = HttpStatus.FORBIDDEN) {
    super(message, code)
    this.name = 'NotRoleException'
  }
}

/** 请求校验类错误（对齐 Python ValueError → code 400）。 */
export class ValidationError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'ValidationError'
  }
}

interface MysqlLikeError {
  code?: string
  message: string
}

export function registerErrorHandler(app: FastifyInstance, environment: string): void {
  app.setErrorHandler((err: Error & { code?: string | number }, request: FastifyRequest, reply: FastifyReply) => {
    const { method, url } = request

    if (err instanceof ServiceException) {
      logger.error(`[业务异常] ${method} ${url} | code=${err.code ?? HttpStatus.ERROR} | msg=${err.message}`)
      const data = err.detailMessage && environment !== 'prod' ? err.detailMessage : null
      return sendError(reply, err.message, err.code ?? HttpStatus.ERROR, data)
    }

    if (err instanceof ValidationError) {
      logger.error(`[值异常] ${method} ${url} | msg=${err.message}`)
      return sendError(reply, err.message, HttpStatus.BAD_REQUEST)
    }

    // JSON 体解析失败（对齐 Python json_invalid 分支）
    if (err instanceof SyntaxError && 'body' in err) {
      logger.error(`[参数验证异常] ${method} ${url} | JSON 解析失败`)
      return sendError(reply, '请求数据格式错误（JSON 解析失败）', HttpStatus.BAD_REQUEST)
    }

    // Fastify 内容类型解析错误（空 JSON 体等）→ 同走 JSON 解析失败文案
    if (typeof err.code === 'string' && (err.code === 'FST_ERR_CTP_EMPTY_JSON_BODY' || err.code === 'FST_ERR_CTP_INVALID_CONTENT_LENGTH')) {
      return sendError(reply, '请求数据格式错误（JSON 解析失败）', HttpStatus.BAD_REQUEST)
    }

    // MySQL 错误（对齐 Python SQLAlchemy 异常映射）
    const mysqlErr = err as MysqlLikeError
    if (typeof mysqlErr.code === 'string' && mysqlErr.code.startsWith('ER_')) {
      logger.error(`[数据库异常] ${method} ${url} | code=${mysqlErr.code} | detail=${mysqlErr.message}`)
      if (mysqlErr.code === 'ER_DUP_ENTRY') {
        return sendError(reply, '数据库中已存在该记录，请联系管理员确认', HttpStatus.CONFLICT)
      }
      if (mysqlErr.code === 'ER_ROW_IS_REFERENCED_2' || mysqlErr.code === 'ER_ROW_IS_REFERENCED' || mysqlErr.code === 'ER_NO_REFERENCED_ROW_2') {
        return sendError(reply, '存在关联数据，无法删除', HttpStatus.CONFLICT)
      }
      return sendError(reply, '数据库操作失败', HttpStatus.ERROR)
    }

    logger.error(`[未捕获异常] ${method} ${url} | type=${err.name} | detail=${err.message}`)
    return sendError(reply, '发生系统异常，请联系管理员', HttpStatus.ERROR)
  })
}
