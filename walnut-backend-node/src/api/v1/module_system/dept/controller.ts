import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify'

import { sendSuccess, sendError } from '../../../../common/response.ts'
import { getSession } from '../../../../core/auth.ts'
import { ServiceException } from '../../../../core/exceptions.ts'
import { HttpStatus } from '../../../../common/enums.ts'
import { DeptService, type DeptCreateParam, type DeptQueryParam, type DeptUpdateParam } from './service.ts'

/** 注册部门路由。 */
export function registerDeptRoutes(app: FastifyInstance, envName: string): void {
  /** GET /system/dept/list 获取部门列表（树形结构）。 */
  app.get('/system/dept/list', async (request: FastifyRequest<{ Querystring: DeptQueryParam }>, reply: FastifyReply) => {
    const session = await getSession(request, envName)
    const service = new DeptService(envName)
    const result = await service.listDepts(request.query)
    return sendSuccess(reply, result)
  })

  /** GET /system/dept/:dept_id 根据ID获取部门。 */
  app.get('/system/dept/:dept_id', async (request: FastifyRequest<{ Params: { dept_id: string } }>, reply: FastifyReply) => {
    const session = await getSession(request, envName)
    const service = new DeptService(envName)
    const id = parseInt(request.params.dept_id, 10)
    if (isNaN(id)) {
      throw new ServiceException('部门ID格式有误', HttpStatus.BAD_REQUEST)
    }
    const dept = await service.getById(id)
    if (!dept) {
      throw new ServiceException('部门不存在', HttpStatus.NOT_FOUND)
    }
    return sendSuccess(reply, dept)
  })

  /** GET /system/dept/list/exclude/:dept_id 查询部门列表（排除指定ID及其子部门）。 */
  app.get('/system/dept/list/exclude/:dept_id', async (request: FastifyRequest<{ Params: { dept_id: string } }>, reply: FastifyReply) => {
    const session = await getSession(request, envName)
    const service = new DeptService(envName)
    const id = parseInt(request.params.dept_id, 10)
    if (isNaN(id)) {
      throw new ServiceException('部门ID格式有误', HttpStatus.BAD_REQUEST)
    }
    const result = await service.listDeptsExclude(id)
    return sendSuccess(reply, result)
  })

  /** POST /system/dept 新增部门。 */
  app.post('/system/dept', async (request: FastifyRequest<{ Body: DeptCreateParam }>, reply: FastifyReply) => {
    const session = await getSession(request, envName)
    const service = new DeptService(envName)
    const params = request.body

    // 校验必填字段
    if (!params.deptName || !params.deptName.trim()) {
      throw new ServiceException('部门名称不能为空', HttpStatus.BAD_REQUEST)
    }
    if (params.orderNum === undefined || params.orderNum === null) {
      throw new ServiceException('显示顺序不能为空', HttpStatus.BAD_REQUEST)
    }
    if (params.parentId === undefined || params.parentId === null) {
      throw new ServiceException('父部门不能为空', HttpStatus.BAD_REQUEST)
    }
    if (params.leader !== undefined && params.leader !== null && typeof params.leader !== 'number') {
      throw new ServiceException('负责人必须是数字', HttpStatus.BAD_REQUEST)
    }

    // 检查唯一性
    if (!(await service.checkDeptNameUnique(params.deptName, params.parentId))) {
      throw new ServiceException(`新增部门'${params.deptName}'失败，部门名称已存在`)
    }

    const success = await service.addDept(params, Number(session.user_id))
    return success ? sendSuccess(reply) : sendError(reply)
  })

  /** PUT /system/dept 更新部门。 */
  app.put('/system/dept', async (request: FastifyRequest<{ Body: DeptUpdateParam }>, reply: FastifyReply) => {
    const session = await getSession(request, envName)
    const service = new DeptService(envName)
    const params = request.body

    if (!params.id) {
      throw new ServiceException('部门ID不能为空', HttpStatus.BAD_REQUEST)
    }

    // 检查唯一性
    if (!(await service.checkDeptNameUnique(params.deptName, params.parentId, params.id))) {
      throw new ServiceException(`修改部门'${params.deptName}'失败，部门名称已存在`)
    }

    // 不能设置自己为自己的父部门
    if (params.id === params.parentId) {
      throw new ServiceException('上级部门不能是自己')
    }

    const success = await service.updateDept(params, Number(session.user_id))
    return success ? sendSuccess(reply) : sendError(reply)
  })

  /** GET /system/dept/treeselect 获取部门树选择列表。 */
  app.get('/system/dept/treeselect', async (request: FastifyRequest<{ Querystring: { deptName?: string; status?: string } }>, reply: FastifyReply) => {
    const session = await getSession(request, envName)
    const service = new DeptService(envName)
    const result = await service.listDepts(request.query)
    return sendSuccess(reply, result)
  })

  /** GET /system/dept/optionselect 获取部门选择列表。 */
  app.get('/system/dept/optionselect', async (request: FastifyRequest<{ Querystring: { deptId?: number; deptName?: string; status?: string } }>, reply: FastifyReply) => {
    const session = await getSession(request, envName)
    const service = new DeptService(envName)
    const result = await service.listDepts(request.query)
    return sendSuccess(reply, result)
  })

  /** DELETE /system/dept/:dept_id 删除部门。 */
  app.delete('/system/dept/:dept_id', async (request: FastifyRequest<{ Params: { dept_id: string } }>, reply: FastifyReply) => {
    const session = await getSession(request, envName)
    const service = new DeptService(envName)

    const id = parseInt(request.params.dept_id, 10)
    if (isNaN(id)) {
      throw new ServiceException('部门ID格式有误', HttpStatus.BAD_REQUEST)
    }

    // 检查是否有子部门
    if (await service.hasChildDept(id)) {
      throw new ServiceException('存在下级部门，不允许删除')
    }

    // 检查是否有用户
    if (await service.countUserInDept(id) > 0) {
      throw new ServiceException('部门存在用户，不允许删除')
    }

    const success = await service.deleteDept(id)
    return success ? sendSuccess(reply) : sendError(reply)
  })
}
