import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify'

import { sendSuccess, sendError } from '../../../../common/response.ts'
import { getSession } from '../../../../core/auth.ts'
import { ServiceException } from '../../../../core/exceptions.ts'
import { HttpStatus } from '../../../../common/enums.ts'
import { PostService, type PostCreateParam, type PostQueryParam, type PostUpdateParam } from './service.ts'
import { ExcelUtil } from '../../../../utils/excel.ts'

/** 注册岗位路由。 */
export function registerPostRoutes(app: FastifyInstance, envName: string): void {
  /** GET /system/post/list 获取岗位列表。 */
  app.get('/system/post/list', async (request: FastifyRequest<{ Querystring: PostQueryParam }>, reply: FastifyReply) => {
    const session = await getSession(request, envName)
    const service = new PostService(envName)
    const result = await service.pageList(request.query)
    return sendSuccess(reply, result)
  })

  /** GET /system/post/:post_id 根据ID获取岗位。 */
  app.get('/system/post/:post_id', async (request: FastifyRequest<{ Params: { post_id: string } }>, reply: FastifyReply) => {
    const session = await getSession(request, envName)
    const service = new PostService(envName)
    const id = parseInt(request.params.post_id, 10)
    if (isNaN(id)) {
      throw new ServiceException('岗位ID格式有误', HttpStatus.BAD_REQUEST)
    }
    const post = await service.getById(id)
    if (!post) {
      throw new ServiceException('岗位不存在', HttpStatus.NOT_FOUND)
    }
    return sendSuccess(reply, post)
  })

  /** POST /system/post 新增岗位。 */
  app.post('/system/post', async (request: FastifyRequest<{ Body: PostCreateParam }>, reply: FastifyReply) => {
    const session = await getSession(request, envName)
    const service = new PostService(envName)
    const params = request.body

    // 校验必填字段
    if (!params.postCode || !params.postCode.trim()) {
      throw new ServiceException('岗位编码不能为空', HttpStatus.BAD_REQUEST)
    }
    if (!params.postName || !params.postName.trim()) {
      throw new ServiceException('岗位名称不能为空', HttpStatus.BAD_REQUEST)
    }
    if (params.postSort === undefined || params.postSort === null) {
      throw new ServiceException('显示顺序不能为空', HttpStatus.BAD_REQUEST)
    }
    if (!params.deptId) {
      throw new ServiceException('部门id不能为空', HttpStatus.BAD_REQUEST)
    }

    // 检查唯一性
    if (!(await service.checkPostNameUnique(params.postName, params.deptId))) {
      throw new ServiceException(`新增岗位'${params.postName}'失败，岗位名称已存在`)
    }
    if (!(await service.checkPostCodeUnique(params.postCode, params.deptId))) {
      throw new ServiceException(`新增岗位'${params.postName}'失败，岗位编码已存在`)
    }

    const success = await service.addPost(params, Number(session.user_id))
    return success ? sendSuccess(reply) : sendError(reply)
  })

  /** PUT /system/post 更新岗位。 */
  app.put('/system/post', async (request: FastifyRequest<{ Body: PostUpdateParam }>, reply: FastifyReply) => {
    const session = await getSession(request, envName)
    const service = new PostService(envName)
    const params = request.body

    if (!params.id) {
      throw new ServiceException('岗位ID不能为空', HttpStatus.BAD_REQUEST)
    }

    // 检查唯一性
    if (!(await service.checkPostNameUnique(params.postName, params.deptId, params.id))) {
      throw new ServiceException(`修改岗位'${params.postName}'失败，岗位名称已存在`)
    }
    if (!(await service.checkPostCodeUnique(params.postCode, params.deptId, params.id))) {
      throw new ServiceException(`修改岗位'${params.postName}'失败，岗位编码已存在`)
    }

    // 检查是否有用户关联
    if (params.status === '1') {
      const userCount = await service.countUserPost(params.id)
      if (userCount > 0) {
        throw new ServiceException('该岗位下存在已分配用户，不能禁用!')
      }
    }

    const success = await service.updatePost(params, Number(session.user_id))
    return success ? sendSuccess(reply) : sendError(reply)
  })

  /** GET /system/post/optionselect 获取岗位选择列表。 */
  app.get('/system/post/optionselect', async (request: FastifyRequest<{ Querystring: { postIds?: string; deptId?: number } }>, reply: FastifyReply) => {
    const session = await getSession(request, envName)
    const service = new PostService(envName)
    const result = await service.pageList({ ...request.query, pageNum: 1, pageSize: 1000 })
    return sendSuccess(reply, result.rows)
  })

  /** GET /system/post/deptTree 获取岗位部门树。 */
  app.get('/system/post/deptTree', async (request: FastifyRequest<{ Querystring: { deptId?: number } }>, reply: FastifyReply) => {
    const session = await getSession(request, envName)
    // TODO: 实现部门树查询
    return sendSuccess(reply, [])
  })

  /** POST /system/post/export 导出岗位列表。 */
  app.post('/system/post/export', async (request: FastifyRequest<{ Body: PostQueryParam }>, reply: FastifyReply) => {
    const session = await getSession(request, envName)
    const service = new PostService(envName)
    const result = await service.pageList({ ...request.body, pageNum: 1, pageSize: 10000 })

    const headers = {
      id: '岗位序号',
      deptId: '部门ID',
      postCode: '岗位编码',
      postName: '岗位名称',
      postCategory: '类别编码',
      postSort: '岗位排序',
      status: '状态',
      remark: '备注',
      createTime: '创建时间',
    }

    await ExcelUtil.exportExcel(reply, result.rows, headers, '岗位数据')
  })

  /** DELETE /system/post/:post_ids 删除岗位。 */
  app.delete('/system/post/:post_ids', async (request: FastifyRequest<{ Params: { post_ids: string } }>, reply: FastifyReply) => {
    const session = await getSession(request, envName)
    const service = new PostService(envName)

    const ids = request.params.post_ids.split(',').map((id) => parseInt(id.trim(), 10)).filter((id) => !isNaN(id))
    if (ids.length === 0) {
      throw new ServiceException('岗位ID不能为空', HttpStatus.BAD_REQUEST)
    }

    const success = await service.deletePosts(ids)
    return success ? sendSuccess(reply) : sendError(reply)
  })
}
