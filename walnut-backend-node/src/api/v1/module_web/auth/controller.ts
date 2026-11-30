import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify'
import { and, eq, inArray, sql } from 'drizzle-orm'

import { sendSuccess } from '../../../../common/response.ts'
import { getDatabase } from '../../../../core/database.ts'
import { authenticateRequest, getSession } from '../../../../core/auth.ts'
import { SystemConstants } from '../../../../common/constant.ts'
import { sysUser } from '../../module_system/user/model.ts'
import { sysMenu } from '../../module_system/menu/model.ts'
import { sysRole, sysRoleMenu } from '../../module_system/role/model.ts'
import { sysUserRole } from '../../module_system/user/model.ts'
import { AuthService, type LoginBody, type RegisterBody } from './service.ts'

/** 注册认证路由。 */
export function registerAuthRoutes(app: FastifyInstance, envName: string): void {
  /** POST /auth/login 登录。 */
  app.post('/auth/login', async (request: FastifyRequest<{ Body: LoginBody }>, reply: FastifyReply) => {
    const service = new AuthService(request, envName)
    const result = await service.loginPassword(request.body)
    return sendSuccess(reply, result)
  })

  /** POST /auth/logout 登出。 */
  app.post('/auth/logout', async (request: FastifyRequest, reply: FastifyReply) => {
    const service = new AuthService(request, envName)
    await service.logout()
    return sendSuccess(reply, null, '退出成功')
  })

  /** POST /auth/register 注册。 */
  app.post('/auth/register', async (request: FastifyRequest<{ Body: RegisterBody }>, reply: FastifyReply) => {
    const service = new AuthService(request, envName)
    await service.register(request.body)
    return sendSuccess(reply)
  })

  /** GET /auth/tenant/list 租户下拉（未启用多租户，固定返回关闭）。 */
  app.get('/auth/tenant/list', async (_request: FastifyRequest, reply: FastifyReply) => {
    return sendSuccess(reply, { tenantEnabled: false })
  })

  /** GET /auth/code 图形验证码。 */
  app.get('/auth/code', async (request: FastifyRequest, reply: FastifyReply) => {
    const service = new AuthService(request, envName)
    const result = await service.getCaptcha()
    return sendSuccess(reply, result)
  })

  /** GET /system/user/getInfo 当前用户信息。 */
  app.get('/system/user/getInfo', async (request: FastifyRequest, reply: FastifyReply) => {
    const session = await getSession(request, envName)
    const { db } = getDatabase(envName)

    // 查询用户详情
    const userResult = await db.select().from(sysUser).where(eq(sysUser.id, BigInt(session.user_id))).limit(1)
    const user = userResult[0]
    if (!user) {
      return sendSuccess(reply, { user: null, roles: [], permissions: [] })
    }

    return sendSuccess(reply, {
      user: {
        userId: Number(user.id),
        userName: user.user_name,
        nickName: user.nick_name,
        email: user.email,
        phonenumber: user.phonenumber,
        sex: user.sex,
        avatar: user.avatar,
        deptId: user.dept_id ? Number(user.dept_id) : null,
        dept: session.dept_name ? { deptName: session.dept_name, deptCategory: session.dept_category } : null,
      },
      roles: session.role_permission,
      permissions: session.menu_permission,
    })
  })

  /** GET /system/menu/getRouters 动态菜单树。 */
  app.get('/system/menu/getRouters', async (request: FastifyRequest, reply: FastifyReply) => {
    const session = await getSession(request, envName)
    const { db } = getDatabase(envName)
    const isSuper = session.user_id === 1

    let menus: typeof sysMenu.$inferSelect[]

    if (isSuper) {
      // 超级管理员查所有菜单
      const menuResult = await db
        .select()
        .from(sysMenu)
        .where(sql`${sysMenu.status} = '0'`)
      menus = menuResult
    } else {
      // 普通用户查角色关联的菜单
      const roleResult = await db
        .select({ roleId: sysUserRole.role_id })
        .from(sysUserRole)
        .where(eq(sysUserRole.user_id, BigInt(session.user_id)))
      const roleIds = roleResult.map((r: { roleId: bigint }) => r.roleId)

      if (roleIds.length === 0) {
        return sendSuccess(reply, [])
      }

      const menuResult = await db
        .select({ menu: sysMenu })
        .from(sysMenu)
        .innerJoin(sysRoleMenu, eq(sysRoleMenu.menu_id, sysMenu.id))
        .where(and(inArray(sysRoleMenu.role_id, roleIds), sql`${sysMenu.status} = '0'`))
      menus = menuResult.map((m: { menu: typeof sysMenu.$inferSelect }) => m.menu)
    }

    // 构建树形结构
    const routerTree = buildRouterTree(menus)
    return sendSuccess(reply, routerTree)
  })
}

/** 构建前端路由树（对齐 Python menu.service.build_menu_tree）。 */
function buildRouterTree(menus: typeof sysMenu.$inferSelect[]): unknown[] {
  // 只取目录（M）和菜单（C）
  const filtered = menus.filter((m) => m.menu_type === 'M' || m.menu_type === 'C')
  const sorted = [...filtered].sort((a, b) => (a.order_num ?? 0) - (b.order_num ?? 0))

  const buildNode = (menu: typeof sysMenu.$inferSelect, children: unknown[]): Record<string, unknown> => {
    const router: Record<string, unknown> = {
      name: getRouteName(menu),
      path: getRouterPath(menu),
      hidden: menu.visible === '1',
      component: getComponent(menu),
      query: menu.query_param,
      meta: getMenuMeta(menu),
    }
    if (children.length > 0) {
      router.children = children
      router.alwaysShow = false
      router.redirect = 'noRedirect'
    }
    return router
  }

  const recursionFn = (list: typeof sysMenu.$inferSelect[], parentId: bigint): unknown[] => {
    return list
      .filter((item) => item.parent_id != null && item.parent_id === parentId)
      .map((item) => {
        const children = recursionFn(list, item.id)
        return buildNode(item, children)
      })
  }

  return recursionFn(sorted, 0n)
}

function getRouteName(menu: typeof sysMenu.$inferSelect): string {
  return menu.path ? menu.path.charAt(0).toUpperCase() + menu.path.slice(1) : ''
}

function getRouterPath(menu: typeof sysMenu.$inferSelect): string {
  let path = menu.path ?? ''
  if (menu.parent_id && menu.parent_id !== 0n && menu.menu_type !== 'M') {
    // 子菜单路径拼接父级路径
    path = path.startsWith('/') ? path : `/${path}`
  }
  return path
}

function getComponent(menu: typeof sysMenu.$inferSelect): string | null {
  let component: string = SystemConstants.LAYOUT
  if (menu.component && menu.menu_type !== 'M') {
    component = menu.component
  } else if (!menu.component && menu.parent_id !== 0n && menu.menu_type !== 'M') {
    component = SystemConstants.INNER_LINK
  } else if (!menu.component && menu.parent_id === 0n && menu.menu_type !== 'M') {
    component = SystemConstants.PARENT_VIEW
  }
  return component
}

function getMenuMeta(menu: typeof sysMenu.$inferSelect): Record<string, unknown> {
  return {
    title: menu.menu_name,
    icon: menu.icon,
    noCache: menu.is_cache === '1',
    link: menu.is_frame === '0' && menu.path ? menu.path : null,
  }
}
