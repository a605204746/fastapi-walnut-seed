import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify'

import { sendSuccess, sendError } from '../../../../common/response.ts'
import { getSession } from '../../../../core/auth.ts'
import { ServiceException } from '../../../../core/exceptions.ts'
import { HttpStatus } from '../../../../common/enums.ts'
import { MenuService, type MenuCreateParam, type MenuQueryParam, type MenuUpdateParam } from './service.ts'

/** 注册菜单路由。 */
export function registerMenuRoutes(app: FastifyInstance, envName: string): void {
  /** GET /system/menu/list 查询菜单列表（树形结构）。 */
  app.get('/system/menu/list', async (request: FastifyRequest<{ Querystring: MenuQueryParam }>, reply: FastifyReply) => {
    const session = await getSession(request, envName)
    const service = new MenuService(envName)
    const result = await service.listMenus(request.query)
    return sendSuccess(reply, result)
  })

  /** GET /system/menu/:menu_id 根据ID获取菜单。 */
  app.get('/system/menu/:menu_id', async (request: FastifyRequest<{ Params: { menu_id: string } }>, reply: FastifyReply) => {
    const session = await getSession(request, envName)
    const service = new MenuService(envName)
    const id = parseInt(request.params.menu_id, 10)
    if (isNaN(id)) {
      throw new ServiceException('菜单ID格式有误', HttpStatus.BAD_REQUEST)
    }
    const menu = await service.getMenuById(id)
    if (!menu) {
      throw new ServiceException('菜单不存在', HttpStatus.NOT_FOUND)
    }
    return sendSuccess(reply, menu)
  })

  /** GET /system/menu/treeselect 获取菜单树选择列表。 */
  app.get('/system/menu/treeselect', async (request: FastifyRequest<{ Querystring: { menuName?: string; status?: string } }>, reply: FastifyReply) => {
    const session = await getSession(request, envName)
    const service = new MenuService(envName)
    const result = await service.listMenus(request.query)
    return sendSuccess(reply, result)
  })

  /** GET /system/menu/roleMenuTreeselect/:role_id 获取角色关联的菜单树。 */
  app.get('/system/menu/roleMenuTreeselect/:role_id', async (request: FastifyRequest<{ Params: { role_id: string } }>, reply: FastifyReply) => {
    const session = await getSession(request, envName)
    const service = new MenuService(envName)
    const roleId = parseInt(request.params.role_id, 10)

    if (isNaN(roleId)) {
      throw new ServiceException('角色ID格式有误', HttpStatus.BAD_REQUEST)
    }

    const menus = await service.listMenus({})
    const checkedKeys = await service.getRoleMenuIds(roleId)

    return sendSuccess(reply, { menus, checkedKeys })
  })

  /** POST /system/menu 新增菜单。 */
  app.post('/system/menu', async (request: FastifyRequest<{ Body: MenuCreateParam }>, reply: FastifyReply) => {
    const session = await getSession(request, envName)
    const service = new MenuService(envName)
    const params = request.body

    if (!params.menuName || !params.menuName.trim()) {
      throw new ServiceException('菜单名称不能为空', HttpStatus.BAD_REQUEST)
    }
    if (params.orderNum === undefined || params.orderNum === null) {
      throw new ServiceException('显示顺序不能为空', HttpStatus.BAD_REQUEST)
    }
    if (!params.menuType || !params.menuType.trim()) {
      throw new ServiceException('菜单类型不能为空', HttpStatus.BAD_REQUEST)
    }
    if (params.parentId === undefined || params.parentId === null) {
      throw new ServiceException('上级菜单不能为空', HttpStatus.BAD_REQUEST)
    }

    if (!(await service.checkMenuNameUnique(params.menuName, params.parentId))) {
      throw new ServiceException(`新增菜单'${params.menuName}'失败，菜单名称已存在`)
    }

    const success = await service.addMenu(params, Number(session.user_id))
    return success ? sendSuccess(reply) : sendError(reply)
  })

  /** PUT /system/menu 更新菜单。 */
  app.put('/system/menu', async (request: FastifyRequest<{ Body: MenuUpdateParam }>, reply: FastifyReply) => {
    const session = await getSession(request, envName)
    const service = new MenuService(envName)
    const params = request.body

    if (!params.id) {
      throw new ServiceException('菜单ID不能为空', HttpStatus.BAD_REQUEST)
    }

    if (!(await service.checkMenuNameUnique(params.menuName, params.parentId, params.id))) {
      throw new ServiceException(`修改菜单'${params.menuName}'失败，菜单名称已存在`)
    }

    // 不能设置自己为自己的父菜单
    if (params.id === params.parentId) {
      throw new ServiceException('上级菜单不能是自己')
    }

    const success = await service.updateMenu(params, Number(session.user_id))
    return success ? sendSuccess(reply) : sendError(reply)
  })

  /** DELETE /system/menu/:menu_id 删除菜单。 */
  app.delete('/system/menu/:menu_id', async (request: FastifyRequest<{ Params: { menu_id: string } }>, reply: FastifyReply) => {
    const session = await getSession(request, envName)
    const service = new MenuService(envName)

    const id = parseInt(request.params.menu_id, 10)
    if (isNaN(id)) {
      throw new ServiceException('菜单ID格式有误', HttpStatus.BAD_REQUEST)
    }

    // 检查是否有子菜单
    if (await service.hasChildMenu(id)) {
      throw new ServiceException('存在子菜单，不允许删除')
    }

    // 检查是否关联角色
    if (await service.checkMenuExistRole(id)) {
      throw new ServiceException('菜单已分配给角色，不允许删除')
    }

    const success = await service.deleteMenu(id)
    return success ? sendSuccess(reply) : sendError(reply)
  })

  /** DELETE /system/menu/cascade/:menu_ids 级联删除菜单。 */
  app.delete('/system/menu/cascade/:menu_ids', async (request: FastifyRequest<{ Params: { menu_ids: string } }>, reply: FastifyReply) => {
    const session = await getSession(request, envName)
    const service = new MenuService(envName)

    const ids = request.params.menu_ids.split(',').map((id) => parseInt(id.trim(), 10)).filter((id) => !isNaN(id))
    if (ids.length === 0) {
      throw new ServiceException('菜单ID不能为空', HttpStatus.BAD_REQUEST)
    }

    const success = await service.cascadeDeleteMenus(ids)
    return success ? sendSuccess(reply) : sendError(reply)
  })
}
