import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify'

import { sendSuccess, sendError } from '../../../../common/response.ts'
import { getSession } from '../../../../core/auth.ts'
import { ServiceException } from '../../../../core/exceptions.ts'
import { HttpStatus } from '../../../../common/enums.ts'
import { ClientService, type ClientCreateParam, type ClientQueryParam, type ClientUpdateParam } from './service.ts'
import { ExcelUtil } from '../../../../utils/excel.ts'

/** 注册客户端路由。 */
export function registerClientRoutes(app: FastifyInstance, envName: string): void {
  /** GET /system/client/list 分页查询客户端列表。 */
  app.get('/system/client/list', async (request: FastifyRequest<{ Querystring: ClientQueryParam }>, reply: FastifyReply) => {
    const session = await getSession(request, envName)
    const service = new ClientService(envName)
    const result = await service.pageClients(request.query)
    return sendSuccess(reply, result)
  })

  /** GET /system/client/:client_id 根据ID获取客户端。 */
  app.get('/system/client/:client_id', async (request: FastifyRequest<{ Params: { client_id: string } }>, reply: FastifyReply) => {
    const session = await getSession(request, envName)
    const service = new ClientService(envName)
    const id = parseInt(request.params.client_id, 10)
    if (isNaN(id)) {
      throw new ServiceException('客户端ID格式有误', HttpStatus.BAD_REQUEST)
    }
    const client = await service.getClientById(id)
    if (!client) {
      throw new ServiceException('客户端不存在', HttpStatus.NOT_FOUND)
    }
    return sendSuccess(reply, client)
  })

  /** POST /system/client 新增客户端。 */
  app.post('/system/client', async (request: FastifyRequest<{ Body: ClientCreateParam }>, reply: FastifyReply) => {
    const session = await getSession(request, envName)
    const service = new ClientService(envName)
    const params = request.body

    if (!params.clientId || !params.clientId.trim()) {
      throw new ServiceException('客户端ID不能为空', HttpStatus.BAD_REQUEST)
    }
    if (!params.clientKey || !params.clientKey.trim()) {
      throw new ServiceException('客户端Key不能为空', HttpStatus.BAD_REQUEST)
    }
    if (!params.clientSecret || !params.clientSecret.trim()) {
      throw new ServiceException('客户端密钥不能为空', HttpStatus.BAD_REQUEST)
    }
    if (!params.grantType || !params.grantType.trim()) {
      throw new ServiceException('授权类型不能为空', HttpStatus.BAD_REQUEST)
    }
    if (!params.deviceType || !params.deviceType.trim()) {
      throw new ServiceException('设备类型不能为空', HttpStatus.BAD_REQUEST)
    }

    if (!(await service.checkClientIdUnique(params.clientId))) {
      throw new ServiceException(`新增客户端'${params.clientId}'失败，客户端ID已存在`)
    }

    const success = await service.addClient(params, Number(session.user_id))
    return success ? sendSuccess(reply) : sendError(reply)
  })

  /** PUT /system/client 更新客户端。 */
  app.put('/system/client', async (request: FastifyRequest<{ Body: ClientUpdateParam }>, reply: FastifyReply) => {
    const session = await getSession(request, envName)
    const service = new ClientService(envName)
    const params = request.body

    if (!params.id) {
      throw new ServiceException('客户端ID不能为空', HttpStatus.BAD_REQUEST)
    }

    if (!(await service.checkClientIdUnique(params.clientId, params.id))) {
      throw new ServiceException(`修改客户端'${params.clientId}'失败，客户端ID已存在`)
    }

    const success = await service.updateClient(params, Number(session.user_id))
    return success ? sendSuccess(reply) : sendError(reply)
  })

  /** PUT /system/client/changeStatus 更新客户端状态。 */
  app.put('/system/client/changeStatus', async (request: FastifyRequest<{ Body: { id: number; status: string } }>, reply: FastifyReply) => {
    const session = await getSession(request, envName)
    const service = new ClientService(envName)
    const { id, status } = request.body

    if (!id) {
      throw new ServiceException('客户端ID不能为空', HttpStatus.BAD_REQUEST)
    }
    if (!status) {
      throw new ServiceException('状态不能为空', HttpStatus.BAD_REQUEST)
    }

    const success = await service.updateClientStatus(id, status, Number(session.user_id))
    return success ? sendSuccess(reply) : sendError(reply)
  })

  /** DELETE /system/client/:ids 删除客户端。 */
  app.delete('/system/client/:ids', async (request: FastifyRequest<{ Params: { ids: string } }>, reply: FastifyReply) => {
    const session = await getSession(request, envName)
    const service = new ClientService(envName)

    const ids = request.params.ids.split(',').map((id) => parseInt(id.trim(), 10)).filter((id) => !isNaN(id))
    if (ids.length === 0) {
      throw new ServiceException('客户端ID不能为空', HttpStatus.BAD_REQUEST)
    }

    const success = await service.deleteClients(ids)
    return success ? sendSuccess(reply) : sendError(reply)
  })

  /** POST /system/client/export 导出客户端。 */
  app.post('/system/client/export', async (request: FastifyRequest<{ Body: ClientQueryParam }>, reply: FastifyReply) => {
    const session = await getSession(request, envName)
    const service = new ClientService(envName)
    const result = await service.pageClients({ ...request.body, pageNum: 1, pageSize: 10000 })

    const headers = {
      id: '客户端ID',
      clientId: '客户端编号',
      clientKey: '客户端Key',
      clientSecret: '客户端密钥',
      grantType: '授权类型',
      deviceType: '设备类型',
      activeTimeout: '活跃超时',
      timeout: '固定超时',
      status: '状态',
      createTime: '创建时间',
    }

    await ExcelUtil.exportExcel(reply, result.rows, headers, '客户端数据')
  })
}
