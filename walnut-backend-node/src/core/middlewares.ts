import { createGzip } from 'node:zlib'
import { randomUUID } from 'node:crypto'
import { PassThrough, Readable } from 'node:stream'

import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify'

import { localeOf, requestContext, SystemConstants } from '../common/constant.ts'
import { sendError } from '../common/response.ts'
import { getSettings, type Settings } from '../config/setting.ts'
import { decryptByAes, decryptByBase64, decryptByRsa } from './encrypt.ts'
import { ServiceException } from './exceptions.ts'
import { logger } from './logger.ts'

/** 剥离全部 HTML 标签并去除首尾空白（对齐 Python xss_util.clean_html_tag）。 */
export function cleanHtmlTag(content: string | null | undefined): string {
  if (!content) return ''
  return content.replace(/<[^>]+>/gi, '').trim()
}

export function containsHtml(content: string | null | undefined): boolean {
  if (!content) return false
  return /(<[^<]*?>)|(<[<]*?[^<]*?>)/i.test(content)
}

function isJsonContentType(request: FastifyRequest): boolean {
  return (request.headers['content-type'] ?? '').startsWith('application/json')
}

async function readBodyStream(payload: unknown): Promise<Buffer> {
  if (payload == null) return Buffer.alloc(0)
  if (Buffer.isBuffer(payload)) return payload
  const chunks: Buffer[] = []
  for await (const chunk of payload as Readable) {
    chunks.push(chunk as Buffer)
  }
  return Buffer.concat(chunks)
}

function bufferToStream(buffer: Buffer): Readable {
  const stream = new PassThrough()
  stream.end(buffer)
  return stream
}

function scrubForLog(value: unknown, depth = 0): unknown {
  if (depth > 8) return value
  if (Array.isArray(value)) return value.map((item) => scrubForLog(item, depth + 1))
  if (value !== null && typeof value === 'object') {
    const out: Record<string, unknown> = {}
    for (const [key, val] of Object.entries(value as Record<string, unknown>)) {
      if (!SystemConstants.EXCLUDE_PROPERTIES.has(key)) out[key] = scrubForLog(val, depth + 1)
    }
    return out
  }
  if (typeof value === 'bigint') return value.toString()
  return value
}

function stringifyForLog(value: unknown): string {
  return JSON.stringify(value, (_key, v) => (typeof v === 'bigint' ? v.toString() : v)) ?? ''
}

/**
 * 注册全部中间件（对齐 Python 中间件链，外 → 内：
 * HTTPSRedirect → TrustedHost → CORS → Locale → ApiDecrypt → XSS → RequestLog → GZip → CorrelationId → 业务路由）。
 */
export function registerMiddlewares(app: FastifyInstance, envName: string): void {
  const settings = getSettings(envName)

  if (settings.ENVIRONMENT === 'prod') {
    registerHttpsRedirect(app, settings)
    registerTrustedHost(app, settings)
  }

  registerLocale(app)
  registerApiDecrypt(app, settings)
  registerXss(app, settings)
  registerRequestLog(app)
  registerGzip(app, settings)
  registerCorrelationId(app)
}

// ==================== HTTPSRedirect / TrustedHost（prod 专用） ====================

function registerHttpsRedirect(app: FastifyInstance, settings: Settings): void {
  if (!settings.HTTPS_REDIRECT) return
  app.addHook('onRequest', async (request: FastifyRequest, reply: FastifyReply) => {
    const forwardedProto = request.headers['x-forwarded-proto']
    if (request.protocol !== 'https' && forwardedProto !== 'https') {
      const httpsUrl = `https://${request.headers.host ?? request.hostname}${request.url}`
      return reply.redirect(httpsUrl, 301)
    }
    return undefined
  })
}

function registerTrustedHost(app: FastifyInstance, settings: Settings): void {
  if (settings.ALLOWED_HOSTS.includes('*')) return
  const allowed = new Set(settings.ALLOWED_HOSTS)
  app.addHook('onRequest', async (request: FastifyRequest, reply: FastifyReply) => {
    const host = request.headers.host ?? ''
    if (!allowed.has(host)) {
      return reply.status(400).send()
    }
    return undefined
  })
}

// ==================== Locale ====================

function registerLocale(app: FastifyInstance): void {
  app.addHook('onRequest', async (request: FastifyRequest) => {
    requestContext(request).locale = localeOf(request)
    return undefined
  })
}

// ==================== ApiDecrypt ====================

function registerApiDecrypt(app: FastifyInstance, settings: Settings): void {
  if (!settings.API_DECRYPT_ENABLED || !settings.API_DECRYPT_PRIVATE_KEY) return

  app.addHook('preParsing', async (request: FastifyRequest, reply: FastifyReply, payload: unknown) => {
    const encryptKeyHeader = request.headers[settings.API_DECRYPT_HEADER_FLAG]
    const encryptKey = Array.isArray(encryptKeyHeader) ? encryptKeyHeader[0] : encryptKeyHeader
    if (!encryptKey || (request.method !== 'POST' && request.method !== 'PUT')) {
      return payload
    }

    const raw = (await readBodyStream(payload)).toString('utf-8')
    try {
      const aesPassword = decryptByBase64(decryptByRsa(encryptKey, settings.API_DECRYPT_PRIVATE_KEY))
      const decrypted = decryptByAes(raw, aesPassword)
      const buf = Buffer.from(decrypted, 'utf-8')
      request.headers['content-type'] = 'application/json'
      // 解密后 body 变短，必须同步 content-length（对齐 Python _set_header）
      request.headers['content-length'] = String(buf.length)
      return bufferToStream(buf)
    } catch (err) {
      if (err instanceof ServiceException) {
        logger.error(`接口解密失败: ${err.message}`)
        sendError(reply, '没有访问权限，请联系管理员授权', 403)
        return reply
      }
      logger.error(`接口解密异常: ${err instanceof Error ? err.message : String(err)}`)
      sendError(reply, '请求解密失败', 400)
      return reply
    }
  })
}

// ==================== XSS ====================

function registerXss(app: FastifyInstance, settings: Settings): void {
  if (!settings.XSS_ENABLED) return

  const excluded = (path: string): boolean => {
    for (const item of settings.XSS_EXCLUDE_URLS) {
      if (item && path.startsWith(item.replace(/\*+$/, ''))) return true
    }
    return false
  }

  // XSS 过滤在 preValidation 阶段处理（此时 body 已被解析为 JSON 对象）
  app.addHook('preValidation', async (request: FastifyRequest) => {
    if (request.method === 'GET' || request.method === 'DELETE' || excluded(request.url.split('?')[0] ?? request.url)) {
      return undefined
    }
    if (!isJsonContentType(request) || request.body == null) return undefined

    try {
      // 递归清理 JSON 对象中的字符串值
      request.body = scrubXss(request.body)
    } catch (err) {
      logger.warn(`XSS 清理请求体失败: ${err instanceof Error ? err.message : String(err)}`)
    }
    return undefined
  })
}

/** 递归清理对象中的 XSS 内容。 */
function scrubXss(value: unknown): unknown {
  if (typeof value === 'string') {
    return cleanHtmlTag(value)
  }
  if (Array.isArray(value)) {
    return value.map(scrubXss)
  }
  if (value !== null && typeof value === 'object') {
    const out: Record<string, unknown> = {}
    for (const [key, val] of Object.entries(value as Record<string, unknown>)) {
      out[key] = scrubXss(val)
    }
    return out
  }
  return value
}

// ==================== RequestLog ====================

function registerRequestLog(app: FastifyInstance): void {
  app.addHook('preValidation', async (request: FastifyRequest) => {
    const holder = request as FastifyRequest & { __logStart?: number }
    holder.__logStart = performance.now()
    if (isJsonContentType(request) && request.body != null) {
      const params = scrubForLog(request.body)
      logger.info(`[PLUS]开始请求 => URL[${request.method} ${request.url.split('?')[0]}],参数类型[json],参数:[${stringifyForLog(params)}]`)
    } else {
      const queryIndex = request.url.indexOf('?')
      logger.info(`[PLUS]开始请求 => URL[${request.method} ${request.url.split('?')[0]}],参数类型[param],参数:[${queryIndex >= 0 ? request.url.slice(queryIndex + 1) : ''}]`)
    }
    return undefined
  })

  app.addHook('onResponse', async (request: FastifyRequest, reply: FastifyReply) => {
    const holder = request as FastifyRequest & { __logStart?: number }
    const elapsed = holder.__logStart ? performance.now() - holder.__logStart : 0
    logger.info(`[PLUS]结束请求 => URL[${request.method} ${request.url.split('?')[0]}],耗时:[${Math.round(elapsed)}]毫秒,状态:[${reply.statusCode}]`)
    return undefined
  })
}

// ==================== GZip ====================

function registerGzip(app: FastifyInstance, settings: Settings): void {
  app.addHook('onSend', async (request: FastifyRequest, reply: FastifyReply, payload: unknown) => {
    const acceptEncoding = String(request.headers['accept-encoding'] ?? '')
    if (!acceptEncoding.includes('gzip')) return payload
    if (payload == null) return payload
    const body = typeof payload === 'string' ? Buffer.from(payload, 'utf-8') : (payload as Buffer)
    if (!Buffer.isBuffer(body) || body.length < settings.GZIP_MIN_SIZE) return payload
    return await new Promise<Buffer>((resolve, reject) => {
      const gzip = createGzip({ level: settings.GZIP_COMPRESS_LEVEL })
      const chunks: Buffer[] = []
      gzip.on('data', (chunk: Buffer) => chunks.push(chunk))
      gzip.on('end', () => {
        reply.header('content-encoding', 'gzip')
        reply.header('content-length', String(Buffer.concat(chunks).length))
        resolve(Buffer.concat(chunks))
      })
      gzip.on('error', reject)
      gzip.end(body)
    })
  })
}

// ==================== CorrelationId ====================

function registerCorrelationId(app: FastifyInstance): void {
  app.addHook('onRequest', async (request: FastifyRequest) => {
    const cidHeader = request.headers['x-correlation-id']
    const incoming = Array.isArray(cidHeader) ? cidHeader[0] : cidHeader
    requestContext(request).correlationId = incoming || randomUUID()
    return undefined
  })

  app.addHook('onSend', async (request: FastifyRequest, reply: FastifyReply, payload: unknown) => {
    reply.header('X-Correlation-ID', requestContext(request).correlationId)
    return payload
  })
}
