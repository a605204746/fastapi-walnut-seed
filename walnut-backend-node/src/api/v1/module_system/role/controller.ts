import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify'

import { sendSuccess, sendError } from '../../../../common/response.ts'
import { getSession } from '../../../../core/auth.ts'
import { ServiceException } from '../../../../core/exceptions.ts'
import { HttpStatus } from '../../../../common/enums.ts'
import { RoleService, type RoleCreateParam, type RoleQueryParam, type RoleUpdateParam } from './service.ts'
import { ExcelUtil } from '../../../../utils/excel.ts'

/** 注册角色路由。 */
export function registerRoleRoutes(app: FastifyInstance, envName: string): void {
  /** GET /system/role/list 分页查询角色列表。 */
  app.get('/system/role/list', async (request: FastifyRequest<{ Querystring: RoleQueryParam }>, reply: FastifyReply) => {
    const session = await getSession(request, envName)
    const service = new RoleService(envName)
    const result = await service.pageRoles(request.query)
    return sendSuccess(reply, result)
  })

  /** GET /system/role/:role_id 根据ID获取角色。 */
  app.get('/system/role/:role_id', async (request: FastifyRequest<{ Params: { role_id: string } }>, reply: FastifyReply) => {
    const session = await getSession(request, envName)
    const service = new RoleService(envName)
    const id = parseInt(request.params.role_id, 10)
    if (isNaN(id)) {
      throw new ServiceException('角色ID格式有误', HttpStatus.BAD_REQUEST)
    }
    const role = await service.getRoleById(id)
    if (!role) {
      throw new ServiceException('角色不存在', HttpStatus.NOT_FOUND)
    }
    return sendSuccess(reply, role)
  })

  /** POST /system/role 新增角色。 */
  app.post('/system/role', async (request: FastifyRequest<{ Body: RoleCreateParam }>, reply: FastifyReply) => {
    const session = await getSession(request, envName)
    const service = new RoleService(envName)
    const params = request.body

    if (!params.roleName || !params.roleName.trim()) {
      throw new ServiceException('角色名称不能为空', HttpStatus.BAD_REQUEST)
    }
    if (!params.roleKey || !params.roleKey.trim()) {
      throw new ServiceException('角色权限不能为空', HttpStatus.BAD_REQUEST)
    }
    if (params.roleSort === undefined || params.roleSort === null) {
      throw new ServiceException('显示顺序不能为空', HttpStatus.BAD_REQUEST)
    }

    if (!(await service.checkRoleNameUnique(params.roleName))) {
      throw new ServiceException(`新增角色'${params.roleName}'失败，角色名称已存在`)
    }
    if (!(await service.checkRoleKeyUnique(params.roleKey))) {
      throw new ServiceException(`新增角色'${params.roleName}'失败，角色权限已存在`)
    }

    const success = await service.addRole(params, Number(session.user_id))
    return success ? sendSuccess(reply) : sendError(reply)
  })

  /** PUT /system/role 更新角色。 */
  app.put('/system/role', async (request: FastifyRequest<{ Body: RoleUpdateParam }>, reply: FastifyReply) => {
    const session = await getSession(request, envName)
    const service = new RoleService(envName)
    const params = request.body

    if (!params.id) {
      throw new ServiceException('角色ID不能为空', HttpStatus.BAD_REQUEST)
    }

    if (!(await service.checkRoleNameUnique(params.roleName, params.id))) {
      throw new ServiceException(`修改角色'${params.roleName}'失败，角色名称已存在`)
    }
    if (!(await service.checkRoleKeyUnique(params.roleKey, params.id))) {
      throw new ServiceException(`修改角色'${params.roleName}'失败，角色权限已存在`)
    }

    const success = await service.updateRole(params, Number(session.user_id))
    return success ? sendSuccess(reply) : sendError(reply)
  })

  /** PUT /system/role/changeStatus 更新角色状态。 */
  app.put('/system/role/changeStatus', async (request: FastifyRequest<{ Body: { id: number; status: string } }>, reply: FastifyReply) => {
    const session = await getSession(request, envName)
    const service = new RoleService(envName)
    const { id, status } = request.body

    if (!id) {
      throw new ServiceException('角色ID不能为空', HttpStatus.BAD_REQUEST)
    }
    if (!status) {
      throw new ServiceException('状态不能为空', HttpStatus.BAD_REQUEST)
    }

    const success = await service.updateRoleStatus(id, status, Number(session.user_id))
    return success ? sendSuccess(reply) : sendError(reply)
  })

  /** PUT /system/role/dataScope 更新角色数据权限。 */
  app.put('/system/role/dataScope', async (request: FastifyRequest<{ Body: { id: number; dataScope: string; deptIds?: number[] } }>, reply: FastifyReply) => {
    const session = await getSession(request, envName)
    const service = new RoleService(envName)
    const { id, dataScope, deptIds } = request.body

    if (!id) {
      throw new ServiceException('角色ID不能为空', HttpStatus.BAD_REQUEST)
    }
    if (!dataScope) {
      throw new ServiceException('数据范围不能为空', HttpStatus.BAD_REQUEST)
    }

    const success = await service.updateDataScope({ id, dataScope, deptIds }, Number(session.user_id))
    return success ? sendSuccess(reply) : sendError(reply)
  })

  /** DELETE /system/role/:role_ids 删除角色。 */
  app.delete('/system/role/:role_ids', async (request: FastifyRequest<{ Params: { role_ids: string } }>, reply: FastifyReply) => {
    const session = await getSession(request, envName)
    const service = new RoleService(envName)

    const ids = request.params.role_ids.split(',').map((id) => parseInt(id.trim(), 10)).filter((id) => !isNaN(id))
    if (ids.length === 0) {
      throw new ServiceException('角色ID不能为空', HttpStatus.BAD_REQUEST)
    }

    const success = await service.deleteRoles(ids)
    return success ? sendSuccess(reply) : sendError(reply)
  })

  /** GET /system/role/optionselect 查询角色选择列表。 */
  app.get('/system/role/optionselect', async (request: FastifyRequest, reply: FastifyReply) => {
    const session = await getSession(request, envName)
    const service = new RoleService(envName)
    const result = await service.pageRoles({ pageNum: 1, pageSize: 1000 })
    return sendSuccess(reply, result.rows)
  })

  /** GET /system/role/authUser/allocatedList 查询角色已分配用户。 */
  app.get('/system/role/authUser/allocatedList', async (request: FastifyRequest<{ Querystring: { roleId: string; userName?: string; phonenumber?: string; pageNum?: number; pageSize?: number } }>, reply: FastifyReply) => {
    const session = await getSession(request, envName)
    const service = new RoleService(envName)
    const { roleId, userName, phonenumber, pageNum, pageSize } = request.query

    if (!roleId) {
      throw new ServiceException('角色ID不能为空', HttpStatus.BAD_REQUEST)
    }

    const result = await service.getAllocatedUsers(parseInt(roleId, 10), { userName, phonenumber, pageNum, pageSize })
    return sendSuccess(reply, result)
  })

  /** GET /system/role/authUser/unallocatedList 查询角色未分配用户。 */
  app.get('/system/role/authUser/unallocatedList', async (request: FastifyRequest<{ Querystring: { roleId: string; userName?: string; phonenumber?: string; pageNum?: number; pageSize?: number } }>, reply: FastifyReply) => {
    const session = await getSession(request, envName)
    const service = new RoleService(envName)
    const { roleId, userName, phonenumber, pageNum, pageSize } = request.query

    if (!roleId) {
      throw new ServiceException('角色ID不能为空', HttpStatus.BAD_REQUEST)
    }

    const result = await service.getUnallocatedUsers(parseInt(roleId, 10), { userName, phonenumber, pageNum, pageSize })
    return sendSuccess(reply, result)
  })

  /** PUT /system/role/authUser/selectAll 批量授权用户角色。 */
  app.put('/system/role/authUser/selectAll', async (request: FastifyRequest<{ Body: { roleId: number; userIds: number[] } }>, reply: FastifyReply) => {
    const session = await getSession(request, envName)
    const service = new RoleService(envName)
    const { roleId, userIds } = request.body

    if (!roleId) {
      throw new ServiceException('角色ID不能为空', HttpStatus.BAD_REQUEST)
    }
    if (!userIds || userIds.length === 0) {
      throw new ServiceException('用户ID不能为空', HttpStatus.BAD_REQUEST)
    }

    const success = await service.authUserSelectAll(roleId, userIds)
    return success ? sendSuccess(reply) : sendError(reply)
  })

  /** PUT /system/role/authUser/cancel 取消授权用户角色。 */
  app.put('/system/role/authUser/cancel', async (request: FastifyRequest<{ Body: { userId: number; roleId: number } }>, reply: FastifyReply) => {
    const session = await getSession(request, envName)
    const service = new RoleService(envName)
    const { userId, roleId } = request.body

    if (!userId) {
      throw new ServiceException('用户ID不能为空', HttpStatus.BAD_REQUEST)
    }
    if (!roleId) {
      throw new ServiceException('角色ID不能为空', HttpStatus.BAD_REQUEST)
    }

    const success = await service.authUserCancel(userId, roleId)
    return success ? sendSuccess(reply) : sendError(reply)
  })

  /** PUT /system/role/authUser/cancelAll 批量取消授权用户角色。 */
  app.put('/system/role/authUser/cancelAll', async (request: FastifyRequest<{ Body: { roleId: number; userIds: number[] } }>, reply: FastifyReply) => {
    const session = await getSession(request, envName)
    const service = new RoleService(envName)
    const { roleId, userIds } = request.body

    if (!roleId) {
      throw new ServiceException('角色ID不能为空', HttpStatus.BAD_REQUEST)
    }
    if (!userIds || userIds.length === 0) {
      throw new ServiceException('用户ID不能为空', HttpStatus.BAD_REQUEST)
    }

    const success = await service.authUserCancelAll(roleId, userIds)
    return success ? sendSuccess(reply) : sendError(reply)
  })

  /** GET /system/role/deptTree/:role_id 获取角色的部门树（数据权限）。 */
  app.get('/system/role/deptTree/:role_id', async (request: FastifyRequest<{ Params: { role_id: string } }>, reply: FastifyReply) => {
    const session = await getSession(request, envName)
    const service = new RoleService(envName)
    const roleId = parseInt(request.params.role_id, 10)

    if (isNaN(roleId)) {
      throw new ServiceException('角色ID格式有误', HttpStatus.BAD_REQUEST)
    }

    const deptIds = await service.getRoleDeptTree(roleId)
    return sendSuccess(reply, { checkedKeys: deptIds })
  })

  /** POST /system/role/export 导出角色。 */
  app.post('/system/role/export', async (request: FastifyRequest<{ Body: RoleQueryParam }>, reply: FastifyReply) => {
    const session = await getSession(request, envName)
    const service = new RoleService(envName)
    const result = await service.pageRoles({ ...request.body, pageNum: 1, pageSize: 10000 })

    const headers = {
      id: '角色编号',
      roleName: '角色名称',
      roleKey: '权限字符',
      roleSort: '显示顺序',
      dataScope: '数据范围',
      status: '状态',
      remark: '备注',
      createTime: '创建时间',
    }

    await ExcelUtil.exportExcel(reply, result.rows, headers, '角色数据')
  })
}
