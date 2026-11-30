/**
 * 契约 JSON 序列化/反序列化 —— 与 Python 端 app/common/response.py 逐条对齐：
 * - int/bigint：严格 -9007199254740991 < v < 9007199254740991 输出数字，否则输出字符串（边界值本身也转字符串）；
 * - Decimal：恒字符串（运行期 DECIMAL 一律以 string 流转，mysql2 原生返回字符串）；
 * - datetime/date/time：显示格式（mysql2 dateStrings 直接返回字符串，此处仅兜底 Date 对象）；
 * - bool 优先于 int 规则（JS 类型系统天然区分，无 Python 的 bool<int 子类问题）。
 */

const JS_SAFE_MAX = 9007199254740991
const JS_SAFE_MIN = -9007199254740991

const pad = (n: number, width = 2): string => String(Math.abs(n)).padStart(width, '0')

export function formatDateTime(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`
}

export function formatDateOnly(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

export function formatTimeOnly(d: Date): string {
  return `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`
}

/** Python datetime.now().isoformat() 等价（naive 本地时间，T 分隔，非零微秒才带小数秒）。 */
export function formatLocalIso(d: Date): string {
  const base = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`
  const ms = d.getMilliseconds()
  return ms > 0 ? `${base}.${pad(ms, 3)}000` : base
}

function inSafeRange(v: number | bigint): boolean {
  return JS_SAFE_MIN < v && v < JS_SAFE_MAX
}

export function contractStringify(value: unknown): string {
  const out: string[] = []
  writeValue(out, value)
  return out.join('')
}

function writeValue(out: string[], v: unknown): void {
  if (v === null || v === undefined) {
    out.push('null')
    return
  }
  switch (typeof v) {
    case 'boolean':
      out.push(v ? 'true' : 'false')
      return
    case 'number':
      writeNumber(out, v)
      return
    case 'bigint':
      if (inSafeRange(v)) {
        out.push(v.toString())
      } else {
        out.push(JSON.stringify(v.toString()))
      }
      return
    case 'string':
      out.push(JSON.stringify(v))
      return
    case 'object': {
      if (v instanceof Date) {
        out.push(JSON.stringify(formatDateTime(v)))
        return
      }
      if (Array.isArray(v)) {
        out.push('[')
        for (let i = 0; i < v.length; i++) {
          if (i > 0) out.push(',')
          writeValue(out, v[i])
        }
        out.push(']')
        return
      }
      out.push('{')
      let first = true
      for (const [k, val] of Object.entries(v)) {
        if (val === undefined) continue
        if (!first) out.push(',')
        first = false
        out.push(JSON.stringify(k))
        out.push(':')
        writeValue(out, val)
      }
      out.push('}')
      return
    }
    default:
      out.push(JSON.stringify(String(v)))
  }
}

function writeNumber(out: string[], n: number): void {
  if (!Number.isFinite(n)) {
    out.push('null')
    return
  }
  // 整数值且超出 JS 安全范围的数字 → 字符串（对齐 Python int 规则；正常流程不应出现，出现即暴露上游精度损坏）
  if (Number.isInteger(n) && !inSafeRange(n)) {
    out.push(JSON.stringify(String(n)))
    return
  }
  out.push(String(n))
}

/**
 * 无损 JSON 解析：整数超出 JS 安全范围时解析为 BigInt，绝不以 number 承载雪花 ID。
 * Python/Go/Java 的 int64 解析天然无损，Node 必须在解析层拦截（JSON.parse 会静默舍入且不可恢复）。
 */
export function parseJsonLossless(src: string): unknown {
  const p = new JsonParser(src)
  const value = p.parseValue()
  p.skipWhitespace()
  if (p.pos !== src.length) {
    throw new SyntaxError(`Unexpected character in JSON at position ${p.pos}`)
  }
  return value
}

const WHITESPACE = new Set([' ', '\t', '\n', '\r'])

class JsonParser {
  pos = 0

  constructor(private readonly src: string) {}

  private peek(): string {
    return this.src[this.pos] ?? ''
  }

  skipWhitespace(): void {
    while (WHITESPACE.has(this.peek())) this.pos++
  }

  parseValue(): unknown {
    this.skipWhitespace()
    const c = this.peek()
    if (c === '{') return this.parseObject()
    if (c === '[') return this.parseArray()
    if (c === '"') return this.parseString()
    if (c === 't') return this.parseLiteral('true', true)
    if (c === 'f') return this.parseLiteral('false', false)
    if (c === 'n') return this.parseLiteral('null', null)
    if (c === '-' || (c >= '0' && c <= '9')) return this.parseNumber()
    throw new SyntaxError(`Unexpected character in JSON at position ${this.pos}`)
  }

  private parseLiteral(word: string, value: unknown): unknown {
    if (this.src.startsWith(word, this.pos)) {
      this.pos += word.length
      return value
    }
    throw new SyntaxError(`Invalid literal in JSON at position ${this.pos}`)
  }

  parseNumber(): number | bigint {
    const start = this.pos
    if (this.peek() === '-') this.pos++
    while (this.peek() >= '0' && this.peek() <= '9') this.pos++
    let isInteger = true
    if (this.peek() === '.') {
      isInteger = false
      this.pos++
      while (this.peek() >= '0' && this.peek() <= '9') this.pos++
    }
    if (this.peek() === 'e' || this.peek() === 'E') {
      isInteger = false
      this.pos++
      if (this.peek() === '+' || this.peek() === '-') this.pos++
      while (this.peek() >= '0' && this.peek() <= '9') this.pos++
    }
    const text = this.src.slice(start, this.pos)
    if (text === '' || text === '-') {
      throw new SyntaxError(`Invalid number in JSON at position ${start}`)
    }
    if (isInteger) {
      const n = Number(text)
      if (Number.isInteger(n) && inSafeRange(n)) return n
      return BigInt(text)
    }
    return Number(text)
  }

  parseString(): string {
    const start = this.pos
    if (this.peek() !== '"') throw new SyntaxError(`Expected string in JSON at position ${this.pos}`)
    this.pos++
    const parts: string[] = []
    while (this.pos < this.src.length) {
      const c = this.src[this.pos]!
      if (c === '"') {
        this.pos++
        return parts.join('')
      }
      if (c === '\\') {
        this.pos++
        parts.push(this.parseEscape(start))
        continue
      }
      if (c.charCodeAt(0) < 0x20) {
        throw new SyntaxError(`Control character in JSON at position ${this.pos}`)
      }
      parts.push(c)
      this.pos++
    }
    throw new SyntaxError(`Unterminated string in JSON at position ${start}`)
  }

  private parseEscape(start: number): string {
    const e = this.src[this.pos]!
    this.pos++
    switch (e) {
      case '"': return '"'
      case '\\': return '\\'
      case '/': return '/'
      case 'b': return '\b'
      case 'f': return '\f'
      case 'n': return '\n'
      case 'r': return '\r'
      case 't': return '\t'
      case 'u': return this.parseUnicodeEscape(start)
      default:
        throw new SyntaxError(`Invalid escape in JSON at position ${this.pos - 2}`)
    }
  }

  private parseUnicodeEscape(start: number): string {
    const hex1 = this.src.slice(this.pos, this.pos + 4)
    if (!/^[0-9a-fA-F]{4}$/.test(hex1)) {
      throw new SyntaxError(`Invalid unicode escape in JSON at position ${start}`)
    }
    this.pos += 4
    let code = parseInt(hex1, 16)
    if (code >= 0xd800 && code <= 0xdbff && this.src[this.pos] === '\\' && this.src[this.pos + 1] === 'u') {
      const hex2 = this.src.slice(this.pos + 2, this.pos + 6)
      if (/^[0-9a-fA-F]{4}$/.test(hex2)) {
        const low = parseInt(hex2, 16)
        if (low >= 0xdc00 && low <= 0xdfff) {
          this.pos += 6
          return String.fromCharCode(((code - 0xd800) << 10) + (low - 0xdc00) + 0x10000)
        }
      }
    }
    return String.fromCharCode(code)
  }

  private parseObject(): Record<string, unknown> {
    this.pos++ // consume '{'
    const obj: Record<string, unknown> = {}
    this.skipWhitespace()
    if (this.peek() === '}') {
      this.pos++
      return obj
    }
    for (;;) {
      this.skipWhitespace()
      const key = this.parseString()
      this.skipWhitespace()
      if (this.peek() !== ':') {
        throw new SyntaxError(`Expected ':' in JSON at position ${this.pos}`)
      }
      this.pos++
      obj[key] = this.parseValue()
      this.skipWhitespace()
      const c = this.peek()
      if (c === ',') {
        this.pos++
        continue
      }
      if (c === '}') {
        this.pos++
        return obj
      }
      throw new SyntaxError(`Expected ',' or '}' in JSON at position ${this.pos}`)
    }
  }

  private parseArray(): unknown[] {
    this.pos++ // consume '['
    const arr: unknown[] = []
    this.skipWhitespace()
    if (this.peek() === ']') {
      this.pos++
      return arr
    }
    for (;;) {
      arr.push(this.parseValue())
      this.skipWhitespace()
      const c = this.peek()
      if (c === ',') {
        this.pos++
        continue
      }
      if (c === ']') {
        this.pos++
        return arr
      }
      throw new SyntaxError(`Expected ',' or ']' in JSON at position ${this.pos}`)
    }
  }
}
