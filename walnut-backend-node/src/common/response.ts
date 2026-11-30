import type { FastifyReply } from 'fastify'
import { contractStringify } from '../core/contract-json.ts'

/** 统一信封常量（对齐 Python ApiResponse）。 */
export const ResponseCode = {
  SUCCESS: 200,
  FAIL: 500,
  WARN: 601,
} as const

export interface Envelope {
  code: number
  msg: string
  data: unknown
}

export interface PageResult {
  rows: unknown[]
  total: number
}

function sendEnvelope(reply: FastifyReply, code: number, msg: string, data: unknown, statusCode: number): FastifyReply {
  const body = contractStringify({ code, msg, data: data === undefined ? null : data })
  return reply
    .status(statusCode)
    .type('application/json; charset=utf-8')
    .send(body)
}

export function sendSuccess(reply: FastifyReply, data: unknown = null, msg = '操作成功', code: number = ResponseCode.SUCCESS, statusCode = 200): FastifyReply {
  return sendEnvelope(reply, code, msg, data, statusCode)
}

export function sendError(reply: FastifyReply, msg = '操作失败', code: number = ResponseCode.FAIL, data: unknown = null, statusCode = 200): FastifyReply {
  return sendEnvelope(reply, code, msg, data, statusCode)
}

export function sendWarn(reply: FastifyReply, msg = '操作警告', data: unknown = null, statusCode = 200): FastifyReply {
  return sendEnvelope(reply, ResponseCode.WARN, msg, data, statusCode)
}

export function pageResult(rows: unknown[], total: number | bigint): PageResult {
  return { rows, total: Number(total) }
}

/** 纯文本响应（GET / 首页提示等非信封端点）。 */
export function sendPlainText(reply: FastifyReply, content: string, statusCode = 200): FastifyReply {
  return reply.status(statusCode).header('content-type', 'text/plain; charset=utf-8').send(content)
}
