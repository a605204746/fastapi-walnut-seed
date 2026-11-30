import { describe, expect, it } from 'vitest'

import { contractStringify, parseJsonLossless } from '../../src/core/contract-json.ts'

describe('contractStringify（JSInt 条件序列化，对齐 Python response.py:26-31 严格不等式）', () => {
  it('Go 计划 §9.1 规定用例：status/total 数字、雪花 ID 字符串', () => {
    expect(contractStringify({ status: 0, id: 904941282285273088n, total: 5 })).toBe(
      '{"status":0,"id":"904941282285273088","total":5}',
    )
  })

  it('边界值本身转字符串（严格不等式），边界内为数字', () => {
    expect(contractStringify(9007199254740991n)).toBe('"9007199254740991"')
    expect(contractStringify(-9007199254740991n)).toBe('"-9007199254740991"')
    expect(contractStringify(9007199254740990n)).toBe('9007199254740990')
    expect(contractStringify(-9007199254740990n)).toBe('-9007199254740990')
    expect(contractStringify(0n)).toBe('0')
  })

  it('null/bool/字符串/数组/对象与键序', () => {
    expect(contractStringify(null)).toBe('null')
    expect(contractStringify(true)).toBe('true')
    expect(contractStringify('a"b\\c')).toBe('"a\\"b\\\\c"')
    expect(contractStringify([1n, 'x', null])).toBe('[1,"x",null]')
    expect(contractStringify({ code: 200, msg: '操作成功', data: null })).toBe('{"code":200,"msg":"操作成功","data":null}')
  })

  it('小数保持数字输出', () => {
    expect(contractStringify({ latency_ms: 1.25 })).toBe('{"latency_ms":1.25}')
    expect(contractStringify(0.3333333333333333)).toBe('0.3333333333333333')
  })
})

describe('parseJsonLossless（请求体无损解析）', () => {
  it('雪花 ID 解析为 BigInt，安全整数仍为 number', () => {
    const value = parseJsonLossless('{"id":904941282285273089,"status":0,"total":5}') as Record<string, unknown>
    // 必须断言字符串形式：断言 === 904941282285273088 会因字面量同样被舍入而"假绿"
    expect(String(value['id'])).toBe('904941282285273089')
    expect(value['id']).toBeTypeOf('bigint')
    expect(value['status']).toBe(0)
    expect(value['total']).toBe(5)
  })

  it('相邻 ID 不塌缩（JSON.parse 会全部塌缩为 ...088）', () => {
    for (const id of ['904941282285273088', '904941282285273089', '904941282285273090', '904941282285273091']) {
      const value = parseJsonLossless(`{"id":${id}}`) as Record<string, unknown>
      expect(String(value['id'])).toBe(id)
    }
  })

  it('小数/科学计数法/负数保持 number', () => {
    const value = parseJsonLossless('{"a":1.5,"b":-3,"c":1e2,"d":-9007199254740990}') as Record<string, unknown>
    expect(value['a']).toBe(1.5)
    expect(value['b']).toBe(-3)
    expect(value['c']).toBe(100)
    expect(value['d']).toBe(-9007199254740990)
  })

  it('字符串转义与 surrogate pair', () => {
    const value = parseJsonLossless('{"s":"a\\"b\\\\c","u":"😀"}') as Record<string, unknown>
    expect(value['s']).toBe('a"b\\c')
    expect(value['u']).toBe('😀')
  })

  it('非法 JSON 抛 SyntaxError', () => {
    expect(() => parseJsonLossless('{"a":}')).toThrow(SyntaxError)
    expect(() => parseJsonLossless('not json')).toThrow(SyntaxError)
    expect(() => parseJsonLossless('{"a":1} trailing')).toThrow(SyntaxError)
  })

  it('round-trip：parse→stringify 还原为字符串形式的 ID', () => {
    const parsed = parseJsonLossless('{"id":904941282285273089}')
    expect(contractStringify(parsed)).toBe('{"id":"904941282285273089"}')
  })
})
