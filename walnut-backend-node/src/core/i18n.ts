import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

const I18N_DIR = resolve(import.meta.dirname, '../i18n')

const messagesCache = new Map<string, Record<string, string>>()

function loadProperties(locale: string): Record<string, string> {
  const result: Record<string, string> = {}
  let content: string
  try {
    content = readFileSync(resolve(I18N_DIR, `messages_${locale}.properties`), 'utf-8')
  } catch {
    return result
  }
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim()
    if (!line || line.startsWith('#') || line.startsWith('!')) continue
    const eq = line.indexOf('=')
    if (eq <= 0) continue
    result[line.slice(0, eq).trim()] = line.slice(eq + 1).trim()
  }
  return result
}

function messagesFor(locale: string): Record<string, string> {
  if (!messagesCache.has(locale)) {
    // 精确匹配 -> 语言匹配 -> 默认 zh_CN（reversed 逐层覆盖：en_US 条目优先于 zh_CN 兜底）
    const candidates = [locale, locale.split('_')[0] ?? 'zh_CN', 'zh_CN']
    const merged: Record<string, string> = {}
    for (const candidate of [...candidates].reverse()) {
      Object.assign(merged, loadProperties(candidate))
    }
    messagesCache.set(locale, merged)
  }
  return messagesCache.get(locale)!
}

/**
 * 解析请求语言环境（对齐 Python LocaleMiddleware._resolve_locale）：
 * Accept-Language 优先、Content-Language 兜底；取首项剥 q → `-`→`_` → 前缀匹配（zh→zh_CN、en→en_US）→ 默认 zh_CN。
 */
export function resolveLocale(acceptLanguage: string | undefined, contentLanguage?: string): string {
  const raw = acceptLanguage || contentLanguage || ''
  const primary = ((raw.split(',')[0] ?? '').split(';')[0] ?? '').trim().replaceAll('-', '_')
  const prefix = primary.split('_')[0]?.toLowerCase() ?? ''
  if (prefix === 'zh') return 'zh_CN'
  if (prefix === 'en') return 'en_US'
  return 'zh_CN'
}
function renderTemplate(template: string, args: unknown[]): string {
  const placeholders = [...template.matchAll(/\{(\d+)\}/g)].map((match) => Number(match[1]))
  if (placeholders.length === 0) return template
  // 占位符越界 → 返回模板原文（对齐 Python template.format 的 IndexError 回退）
  if (placeholders.some((position) => position >= args.length)) return template
  return template.replace(/\{(\d+)\}/g, (_match, digits: string) => String(args[Number(digits)]))
}

export const MessageUtils = {
  /** 按语言环境解析消息键；未命中时返回键本身。占位符 {0}/{1} 用 args 填充。 */
  message(locale: string, code: string, ...args: unknown[]): string {
    if (!code) return ''
    const template = messagesFor(locale)[code]
    if (template === undefined) return code
    return args.length > 0 ? renderTemplate(template, args) : template
  },
}
