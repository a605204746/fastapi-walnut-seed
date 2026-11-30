import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify'

import { sendSuccess, sendError } from '../../../../common/response.ts'
import { getSession } from '../../../../core/auth.ts'
import { ServiceException } from '../../../../core/exceptions.ts'
import { HttpStatus } from '../../../../common/enums.ts'
import { UserService, type UserCreateParam, type UserQueryParam, type UserUpdateParam } from './service.ts'
import { ExcelUtil } from '../../../../utils/excel.ts'

/** 注册用户路由。 */
export function registerUserRoutes(app: FastifyInstance, envName: string): void {
  /** GET /system/user/list 分页查询用户列表。 */
  app.get('/system/user/list', async (request: FastifyRequest<{ Querystring: UserQueryParam }>, reply: FastifyReply) => {
    const session = await getSession(request, envName)
    const service = new UserService(envName)
    const result = await service.pageUsers(request.query)
    return sendSuccess(reply, result)
  })

  /** GET /system/user/:user_id 根据ID获取用户。 */
  app.get('/system/user/:user_id', async (request: FastifyRequest<{ Params: { user_id: string } }>, reply: FastifyReply) => {
    const session = await getSession(request, envName)
    const service = new UserService(envName)
    const id = parseInt(request.params.user_id, 10)
    if (isNaN(id)) {
      throw new ServiceException('用户ID格式有误', HttpStatus.BAD_REQUEST)
    }
    const user = await service.getUserById(id)
    if (!user) {
      throw new ServiceException('用户不存在', HttpStatus.NOT_FOUND)
    }
    return sendSuccess(reply, user)
  })

  /** GET /system/user/ 根据ID获取用户（兼容路由）。 */
  app.get('/system/user/', async (request: FastifyRequest<{ Querystring: { userId: string } }>, reply: FastifyReply) => {
    const session = await getSession(request, envName)
    const service = new UserService(envName)
    const id = parseInt(request.query.userId, 10)
    if (isNaN(id)) {
      throw new ServiceException('用户ID格式有误', HttpStatus.BAD_REQUEST)
    }
    const user = await service.getUserById(id)
    if (!user) {
      throw new ServiceException('用户不存在', HttpStatus.NOT_FOUND)
    }
    return sendSuccess(reply, user)
  })

  /** POST /system/user 新增用户。 */
  app.post('/system/user', async (request: FastifyRequest<{ Body: UserCreateParam }>, reply: FastifyReply) => {
    const session = await getSession(request, envName)
    const service = new UserService(envName)
    const params = request.body

    if (!params.userName || !params.userName.trim()) {
      throw new ServiceException('用户账号不能为空', HttpStatus.BAD_REQUEST)
    }
    if (!params.nickName || !params.nickName.trim()) {
      throw new ServiceException('用户昵称不能为空', HttpStatus.BAD_REQUEST)
    }

    if (!(await service.checkUserNameUnique(params.userName))) {
      throw new ServiceException(`新增用户'${params.userName}'失败，登录账号已存在`)
    }
    if (params.phonenumber && !(await service.checkPhoneUnique(params.phonenumber))) {
      throw new ServiceException(`新增用户'${params.userName}'失败，手机号码已存在`)
    }
    if (params.email && !(await service.checkEmailUnique(params.email))) {
      throw new ServiceException(`新增用户'${params.userName}'失败，邮箱已存在`)
    }

    const success = await service.addUser(params, Number(session.user_id))
    return success ? sendSuccess(reply) : sendError(reply)
  })

  /** PUT /system/user 更新用户。 */
  app.put('/system/user', async (request: FastifyRequest<{ Body: UserUpdateParam }>, reply: FastifyReply) => {
    const session = await getSession(request, envName)
    const service = new UserService(envName)
    const params = request.body

    if (!params.id) {
      throw new ServiceException('用户ID不能为空', HttpStatus.BAD_REQUEST)
    }

    if (!(await service.checkUserNameUnique(params.userName, params.id))) {
      throw new ServiceException(`修改用户'${params.userName}'失败，登录账号已存在`)
    }
    if (params.phonenumber && !(await service.checkPhoneUnique(params.phonenumber, params.id))) {
      throw new ServiceException(`修改用户'${params.userName}'失败，手机号码已存在`)
    }
    if (params.email && !(await service.checkEmailUnique(params.email, params.id))) {
      throw new ServiceException(`修改用户'${params.userName}'失败，邮箱已存在`)
    }

    const success = await service.updateUser(params, Number(session.user_id))
    return success ? sendSuccess(reply) : sendError(reply)
  })

  /** DELETE /system/user/:user_ids 删除用户。 */
  app.delete('/system/user/:user_ids', async (request: FastifyRequest<{ Params: { user_ids: string } }>, reply: FastifyReply) => {
    const session = await getSession(request, envName)
    const service = new UserService(envName)

    const ids = request.params.user_ids.split(',').map((id) => parseInt(id.trim(), 10)).filter((id) => !isNaN(id))
    if (ids.length === 0) {
      throw new ServiceException('用户ID不能为空', HttpStatus.BAD_REQUEST)
    }

    const success = await service.deleteUsers(ids)
    return success ? sendSuccess(reply) : sendError(reply)
  })

  /** PUT /system/user/changeStatus 更新用户状态。 */
  app.put('/system/user/changeStatus', async (request: FastifyRequest<{ Body: { id: number; status: string } }>, reply: FastifyReply) => {
    const session = await getSession(request, envName)
    const service = new UserService(envName)
    const { id, status } = request.body

    if (!id) {
      throw new ServiceException('用户ID不能为空', HttpStatus.BAD_REQUEST)
    }
    if (!status) {
      throw new ServiceException('状态不能为空', HttpStatus.BAD_REQUEST)
    }

    const success = await service.updateUserStatus(id, status, Number(session.user_id))
    return success ? sendSuccess(reply) : sendError(reply)
  })

  /** PUT /system/user/resetPwd 重置用户密码。 */
  app.put('/system/user/resetPwd', async (request: FastifyRequest<{ Body: { id: number; password: string } }>, reply: FastifyReply) => {
    const session = await getSession(request, envName)
    const service = new UserService(envName)
    const { id, password } = request.body

    if (!id) {
      throw new ServiceException('用户ID不能为空', HttpStatus.BAD_REQUEST)
    }
    if (!password || !password.trim()) {
      throw new ServiceException('密码不能为空', HttpStatus.BAD_REQUEST)
    }

    const success = await service.resetPassword(id, password, Number(session.user_id))
    return success ? sendSuccess(reply) : sendError(reply)
  })

  /** PUT /system/user/authRole 更新用户角色。 */
  app.put('/system/user/authRole', async (request: FastifyRequest<{ Body: { userId: number; roleIds: number[] } }>, reply: FastifyReply) => {
    const session = await getSession(request, envName)
    const service = new UserService(envName)
    const { userId, roleIds } = request.body

    if (!userId) {
      throw new ServiceException('用户ID不能为空', HttpStatus.BAD_REQUEST)
    }

    const success = await service.authRole(userId, roleIds)
    return success ? sendSuccess(reply) : sendError(reply)
  })

  /** GET /system/user/authRole/:user_id 获取用户授权角色。 */
  app.get('/system/user/authRole/:user_id', async (request: FastifyRequest<{ Params: { user_id: string } }>, reply: FastifyReply) => {
    const session = await getSession(request, envName)
    const service = new UserService(envName)
    const userId = parseInt(request.params.user_id, 10)

    if (isNaN(userId)) {
      throw new ServiceException('用户ID格式有误', HttpStatus.BAD_REQUEST)
    }

    const user = await service.getUserById(userId)
    if (!user) {
      throw new ServiceException('用户不存在', HttpStatus.NOT_FOUND)
    }

    return sendSuccess(reply, { user, roleGroup: user.roleIds, postGroup: user.postIds })
  })

  /** GET /system/user/list/dept/:dept_id 获取部门下的用户。 */
  app.get('/system/user/list/dept/:dept_id', async (request: FastifyRequest<{ Params: { dept_id: string } }>, reply: FastifyReply) => {
    const session = await getSession(request, envName)
    const service = new UserService(envName)
    const deptId = parseInt(request.params.dept_id, 10)

    if (isNaN(deptId)) {
      throw new ServiceException('部门ID格式有误', HttpStatus.BAD_REQUEST)
    }

    const users = await service.getUsersByDeptId(deptId)
    return sendSuccess(reply, users)
  })

  /** GET /system/user/deptTree 获取部门树。 */
  app.get('/system/user/deptTree', async (request: FastifyRequest, reply: FastifyReply) => {
    const session = await getSession(request, envName)
    // 这里应该返回部门树，暂时返回空数组
    return sendSuccess(reply, [])
  })

  /** GET /system/user/optionselect 查询用户选择列表。 */
  app.get('/system/user/optionselect', async (request: FastifyRequest, reply: FastifyReply) => {
    const session = await getSession(request, envName)
    const service = new UserService(envName)
    const result = await service.pageUsers({ pageNum: 1, pageSize: 1000 })
    return sendSuccess(reply, result.rows)
  })

  /** POST /system/user/export 导出用户。 */
  app.post('/system/user/export', async (request: FastifyRequest<{ Body: UserQueryParam }>, reply: FastifyReply) => {
    const session = await getSession(request, envName)
    const service = new UserService(envName)
    const result = await service.pageUsers({ ...request.body, pageNum: 1, pageSize: 10000 })

    const headers = {
      id: '用户编号',
      userName: '用户账号',
      nickName: '用户昵称',
      deptId: '部门ID',
      phonenumber: '手机号码',
      email: '邮箱',
      sex: '性别',
      status: '状态',
      createTime: '创建时间',
    }

    await ExcelUtil.exportExcel(reply, result.rows, headers, '用户数据')
  })

  /** POST /system/user/importTemplate 下载用户导入模板。 */
  app.post('/system/user/importTemplate', async (request: FastifyRequest, reply: FastifyReply) => {
    const session = await getSession(request, envName)

    const headers = {
      userName: '用户账号',
      nickName: '用户昵称',
      deptId: '部门ID',
      phonenumber: '手机号码',
      email: '邮箱',
      sex: '性别（0男 1女 2未知）',
      password: '登录密码',
    }

    // 生成空模板
    await ExcelUtil.exportExcel(reply, [], headers, '用户导入模板')
  })

  /** POST /system/user/importData 导入用户数据。 */
  app.post('/system/user/importData', async (request: FastifyRequest, reply: FastifyReply) => {
    const session = await getSession(request, envName)
    // TODO: 实现 Excel 文件解析和导入逻辑
    // 简化实现：返回成功消息
    return sendSuccess(reply, null, '导入成功（简化实现）')
  })
}
