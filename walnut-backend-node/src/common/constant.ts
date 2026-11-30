import { randomUUID } from 'node:crypto'

import type { FastifyRequest } from 'fastify'

import { MessageUtils, resolveLocale } from '../core/i18n.ts'

export const Constants = {
  UTF8: 'UTF-8',
  WWW: 'www.',
  HTTP: 'http://',
  SUCCESS: '0',
  FAIL: '1',
  LOGIN_SUCCESS: 'Success',
  LOGIN_FAIL: 'Error',
  LOGOUT: 'Logout',
  REGISTER: 'Register',
  CAPTCHA_EXPIRATION: 2,
  TOP_PARENT_ID: 0,
} as const

export const SystemConstants = {
  NORMAL: '0',
  DISABLE: '1',
  YES: 'Y',
  NO: 'N',
  YES_FRAME: '0',
  NO_FRAME: '1',
  TYPE_DIR: 'M',
  TYPE_MENU: 'C',
  TYPE_BUTTON: 'F',
  LAYOUT: 'Layout',
  PARENT_VIEW: 'ParentView',
  INNER_LINK: 'InnerLink',
  SUPER_ADMIN_ROLE_KEY: 'superadmin',
  ADMIN_ROLE_KEY: 'admin',
  SUPER_ADMIN_ID: 1,
  ROOT_DEPT_ANCESTORS: '0',
  DEFAULT_DEPT_ID: 100,
  /** 日志脱敏需剔除的字段 */
  EXCLUDE_PROPERTIES: new Set(['password', 'oldPassword', 'newPassword', 'confirmPassword']),
} as const

export const RegexConstants = {
  DICTIONARY_TYPE: '^[a-z][a-z0-9_]*$',
  PERMISSION_STRING: '^$|^[a-zA-Z0-9_]+:[a-zA-Z0-9_*]+:[a-zA-Z0-9_*]+$',
  QQ_NUMBER: '^[1-9][0-9]\\d{4,9}$',
  POSTAL_CODE: '^[1-9]\\d{5}$',
  ACCOUNT: '^[a-zA-Z][a-zA-Z0-9_]{4,15}$',
  PASSWORD: '^(?=.*[a-z])(?=.*[A-Z])(?=.*\\d)(?=.*[@$!%*?&])[A-Za-z\\d@$!%*?&]{8,}$',
  STATUS: '^[01]$',
  MOBILE: '^1(3\\d|4[4-9]|5[0-35-9]|6[67]|7[013-8]|8[0-9]|9[0-9])\\d{8}$',
  EMAIL: '^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\\.[a-zA-Z]{2,}$',
} as const

/** 请求上下文（locale / correlation id 挂载在 request 上，等价 Python 的 ContextVar 传递）。 */
export interface RequestContext {
  locale: string
  correlationId: string
}

export function requestContext(request: FastifyRequest): RequestContext {
  const holder = request as FastifyRequest & { __context?: RequestContext }
  if (!holder.__context) {
    holder.__context = { locale: 'zh_CN', correlationId: randomUUID() }
  }
  return holder.__context
}

export function localeOf(request: FastifyRequest): string {
  const acceptLanguage = header1(request.headers['accept-language'])
  const contentLanguage = header1(request.headers['content-language'])
  return resolveLocale(acceptLanguage, contentLanguage)
}

export function messageFor(request: FastifyRequest, code: string, ...args: unknown[]): string {
  return MessageUtils.message(requestContext(request).locale, code, ...args)
}

function header1(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value
}
