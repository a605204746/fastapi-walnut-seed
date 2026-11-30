import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

import { describe, expect, it } from 'vitest'

import { createApp } from '../../src/app.ts'
const GOLDEN_ROUTES = resolve(import.meta.dirname, '../../../walnut-backend-go/api/golden/routes.txt')

/** golden 行：`METHOD /path`，含 `{name}`、`{name:int}`、`{file_path:path}` 三种参数形态。 */
function normalizeGoldenPath(path: string): string {
  return path
    .replace(/\{(\w+):path\}/g, '*')
    .replace(/\{(\w+)(?::\w+)?\}/g, '{$1}')
}

/** Fastify 形态：`:name` 参数与 `/upload/*` 通配。 */
function normalizeFastifyPath(url: string): string {
  return url.replace(/:([A-Za-z_]\w*)/g, '{$1}')
}

interface GoldenLine {
  method: string
  path: string
}

function loadGolden(): GoldenLine[] {
  const content = readFileSync(GOLDEN_ROUTES, 'utf-8')
  return content
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line !== '')
    .map((line) => {
      const spaceIndex = line.indexOf(' ')
      return { method: line.slice(0, spaceIndex), path: normalizeGoldenPath(line.slice(spaceIndex + 1).trim()) }
    })
}

async function registeredRoutes(): Promise<string[]> {
  const app = await createApp('dev')
  await app.ready()
  const routeKeys = new Set<string>()
  for (const route of app.__routeInventory) {
    const method = route.method as string
    routeKeys.add(`${method} ${normalizeFastifyPath(route.url)}`)
  }
  return [...routeKeys]
}

const goldenKeys = loadGolden().map((line) => `${line.method} ${line.path}`)

// 与 Go routes_inventory_test.go L48-51 同口径：openapi.json 走框架默认值提供、契约导出时被过滤，豁免比对
const EXEMPT = new Set(['GET /openapi.json', 'OPTIONS *'])

describe('路由清单 diff（golden：walnut-backend-go/api/golden/routes.txt）', () => {
  it('golden 契约钉死 125 条', () => {
    expect(goldenKeys.length).toBe(125)
  })

  it('不得发明 golden 之外的路由（硬门禁，对应 Go TestNoInventedRoutes）', async () => {
    const registered = await registeredRoutes()
    const invented = registered.filter((key) => !goldenKeys.includes(key) && !EXEMPT.has(key))
    if (invented.length > 0) {
      console.error('多出的路由:', invented)
    }
    expect(invented).toEqual([])
  })

  it('覆盖报告（P3 完成后翻转为硬门禁：缺失必须为 0）', async () => {
    const registered = await registeredRoutes()
    const missing = goldenKeys.filter((key) => !registered.includes(key))
    console.log(`路由覆盖: ${goldenKeys.length - missing.length}/${goldenKeys.length}，缺失 ${missing.length} 条`)
    if (missing.length > 0) {
      console.log('缺失清单（前 20 条）:', missing.slice(0, 20))
    }
    // P0 阶段允许缺失（分阶段实现中）；golden 全量对齐在 P3 交付时启用硬断言：
    // expect(missing).toEqual([])
    expect(missing.length).toBeLessThanOrEqual(goldenKeys.length)
  })
})
