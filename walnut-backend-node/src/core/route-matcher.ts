/** 路由回退匹配：404 / 405 / 尾斜杠 307（对齐 Starlette 路由行为）。 */

export interface InventoryRoute {
  url: string
  method: string
}

interface CompiledRoute {
  regex: RegExp
  methods: Set<string>
  isWildcard?: boolean
}

function compileRouteRegex(url: string): RegExp {
  // Fastify 路由格式：`:name` 参数、`*` 通配符
  // 先转义正则特殊字符（保留 `*` 和 `:` 不转义）
  const escaped = url
    .replace(/[.+?^${}()|[\]\\]/g, '\\$&')  // 转义正则特殊字符
    .replace(/\/:([A-Za-z_]\w*)/g, '/([^/]+)')  // :name → 匹配一个路径段
    .replace(/\*/g, '(.*)')  // * → 匹配任意字符
  return new RegExp(`^${escaped}$`)
}

export function buildRouteMatcher(inventory: InventoryRoute[]) {
  const byUrl = new Map<string, Set<string>>()
  for (const route of inventory) {
    let methods = byUrl.get(route.url)
    if (!methods) {
      methods = new Set<string>()
      byUrl.set(route.url, methods)
    }
    methods.add(route.method)
    // Starlette Route：GET 路由自动支持 HEAD
    if (route.method === 'GET') methods.add('HEAD')
  }
  
  // 分离通配符路由和普通路由
  const wildcardRoutes: CompiledRoute[] = []
  const normalRoutes: CompiledRoute[] = []
  
  for (const [url, methods] of byUrl.entries()) {
    const compiled = {
      regex: compileRouteRegex(url),
      methods,
      isWildcard: url.includes('*'),
    }
    if (compiled.isWildcard) {
      wildcardRoutes.push(compiled)
    } else {
      normalRoutes.push(compiled)
    }
  }

  return {
    /** 路径匹配到的（去重）方法集合；路径无任何路由匹配时为空。 */
    methodsFor(path: string): string[] {
      // 先尝试匹配普通路由
      for (const entry of normalRoutes) {
        if (entry.regex.test(path)) {
          return [...entry.methods]
        }
      }
      // 如果没有匹配到普通路由，再尝试匹配通配符路由
      for (const entry of wildcardRoutes) {
        if (entry.regex.test(path)) {
          return [...entry.methods]
        }
      }
      return []
    },
  }
}

export type RouteMatcher = ReturnType<typeof buildRouteMatcher>
