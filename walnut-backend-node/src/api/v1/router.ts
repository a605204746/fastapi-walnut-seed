import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

import type { FastifyInstance, FastifyReply } from 'fastify'

import { registerHealthRoutes } from './module_common/health/controller.ts'
import { registerFileRoutes } from './module_common/file/controller.ts'
import { registerAuthRoutes } from './module_web/auth/controller.ts'
import { registerPostRoutes } from './module_system/post/controller.ts'
import { registerDeptRoutes } from './module_system/dept/controller.ts'
import { registerDictRoutes } from './module_system/dict/controller.ts'
import { registerConfigRoutes } from './module_system/config/controller.ts'
import { registerNoticeRoutes } from './module_system/notice/controller.ts'
import { registerClientRoutes } from './module_system/client/controller.ts'
import { registerMenuRoutes } from './module_system/menu/controller.ts'
import { registerRoleRoutes } from './module_system/role/controller.ts'
import { registerUserRoutes } from './module_system/user/controller.ts'
import { registerProfileRoutes } from './module_system/user/profile-controller.ts'
import { registerSocialRoutes } from './module_system/social/controller.ts'
import { registerMonitorRoutes } from './module_system/log/controller.ts'
import { registerSSERoutes } from './module_resource/sse/controller.ts'

const GOLDEN_DIR = resolve(import.meta.dirname, '../../../../walnut-backend-go/api/golden')

function htmlShell(title: string): string {
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><title>${title}</title></head><body>${title}</body></html>`
}

/** /openapi.json 回放 golden 契约（由 Python 端导出的 OpenAPI 3.1，单一事实源）。 */
function openapiGolden(): string {
  try {
    return readFileSync(resolve(GOLDEN_DIR, 'contract.json'), 'utf-8')
  } catch {
    return '{}'
  }
}

function registerDocsRoutes(app: FastifyInstance): void {
  app.get('/docs', async (_request, reply: FastifyReply) =>
    reply.status(200).header('content-type', 'text/html; charset=utf-8').send(htmlShell('WalnutSeed 接口文档')))
  app.get('/docs/oauth2-redirect', async (_request, reply: FastifyReply) =>
    reply.status(200).header('content-type', 'text/html; charset=utf-8').send(htmlShell('oauth2-redirect')))
  app.get('/redoc', async (_request, reply: FastifyReply) =>
    reply.status(200).header('content-type', 'text/html; charset=utf-8').send(htmlShell('ReDoc')))
  app.get('/openapi.json', async (_request, reply: FastifyReply) =>
    reply.status(200).header('content-type', 'application/json; charset=utf-8').send(openapiGolden()))
}

/** API v1 路由装配（单一组合根，对齐 Python app/api/v1/router.py 的挂载顺序）。 */
export function registerApiRoutes(app: FastifyInstance, envName: string): void {
  // common（/common/health/*、/common/file/*）
  registerHealthRoutes(app, envName)
  registerFileRoutes(app, envName)

  // 接口文档（golden 契约回放）
  registerDocsRoutes(app)

  // web（认证）
  registerAuthRoutes(app, envName)

  // system（岗位管理）
  registerPostRoutes(app, envName)

  // system（部门管理）
  registerDeptRoutes(app, envName)

  // system（字典管理）
  registerDictRoutes(app, envName)

  // system（参数配置）
  registerConfigRoutes(app, envName)

  // system（公告管理）
  registerNoticeRoutes(app, envName)

  // system（客户端管理）
  registerClientRoutes(app, envName)

  // system（菜单管理）
  registerMenuRoutes(app, envName)

  // system（角色管理）
  registerRoleRoutes(app, envName)

  // system（个人中心）
  registerProfileRoutes(app, envName)

  // system（用户管理）
  registerUserRoutes(app, envName)

  // system（社交绑定）
  registerSocialRoutes(app, envName)

  // monitor（监控 - 操作日志/登录日志）
  registerMonitorRoutes(app, envName)

  // resource（SSE 推送）
  registerSSERoutes(app, envName)
}
