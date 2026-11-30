import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify'

import { sendSuccess, sendError } from '../../../../common/response.ts'
import { getSession } from '../../../../core/auth.ts'
import { ServiceException } from '../../../../core/exceptions.ts'
import { HttpStatus } from '../../../../common/enums.ts'
import { MonitorService, type OperLogQueryParam, type LogininforQueryParam } from './service.ts'
import { ExcelUtil } from '../../../../utils/excel.ts'

/** 注册监控路由。 */
export function registerMonitorRoutes(app: FastifyInstance, envName: string): void {
  // ==================== 操作日志 ====================

  /** GET /monitor/operlog/list 分页查询操作日志列表。 */
  app.get('/monitor/operlog/list', async (request: FastifyRequest<{ Querystring: OperLogQueryParam }>, reply: FastifyReply) => {
    const session = await getSession(request, envName)
    const service = new MonitorService(envName)
    const result = await service.pageOperLogs(request.query)
    return sendSuccess(reply, result)
  })

  /** DELETE /monitor/operlog/clean 清空操作日志。 */
  app.delete('/monitor/operlog/clean', async (request: FastifyRequest, reply: FastifyReply) => {
    const session = await getSession(request, envName)
    const service = new MonitorService(envName)
    const success = await service.cleanOperLog()
    return success ? sendSuccess(reply) : sendError(reply)
  })

  /** DELETE /monitor/operlog/:oper_ids 删除操作日志。 */
  app.delete('/monitor/operlog/:oper_ids', async (request: FastifyRequest<{ Params: { oper_ids: string } }>, reply: FastifyReply) => {
    const session = await getSession(request, envName)
    const service = new MonitorService(envName)

    const ids = request.params.oper_ids.split(',').map((id) => parseInt(id.trim(), 10)).filter((id) => !isNaN(id))
    if (ids.length === 0) {
      throw new ServiceException('日志ID不能为空', HttpStatus.BAD_REQUEST)
    }

    const success = await service.deleteOperLogs(ids)
    return success ? sendSuccess(reply) : sendError(reply)
  })

  /** POST /monitor/operlog/export 导出操作日志。 */
  app.post('/monitor/operlog/export', async (request: FastifyRequest<{ Body: OperLogQueryParam }>, reply: FastifyReply) => {
    const session = await getSession(request, envName)
    const service = new MonitorService(envName)
    const result = await service.pageOperLogs({ ...request.body, pageNum: 1, pageSize: 10000 })

    const headers = {
      id: '日志编号',
      title: '系统模块',
      businessType: '操作类型',
      requestMethod: '请求方式',
      operatorType: '操作类别',
      operName: '操作人员',
      deptName: '部门名称',
      operUrl: '请求URL',
      operIp: '主机地址',
      operLocation: '操作地点',
      operParam: '请求参数',
      jsonResult: '返回参数',
      status: '操作状态',
      operTime: '操作时间',
      costTime: '消耗时间',
    }

    await ExcelUtil.exportExcel(reply, result.rows, headers, '操作日志')
  })

  // ==================== 登录日志 ====================

  /** GET /monitor/logininfor/list 分页查询登录日志列表。 */
  app.get('/monitor/logininfor/list', async (request: FastifyRequest<{ Querystring: LogininforQueryParam }>, reply: FastifyReply) => {
    const session = await getSession(request, envName)
    const service = new MonitorService(envName)
    const result = await service.pageLogininfors(request.query)
    return sendSuccess(reply, result)
  })

  /** DELETE /monitor/logininfor/clean 清空登录日志。 */
  app.delete('/monitor/logininfor/clean', async (request: FastifyRequest, reply: FastifyReply) => {
    const session = await getSession(request, envName)
    const service = new MonitorService(envName)
    const success = await service.cleanLogininfor()
    return success ? sendSuccess(reply) : sendError(reply)
  })

  /** DELETE /monitor/logininfor/:info_ids 删除登录日志。 */
  app.delete('/monitor/logininfor/:info_ids', async (request: FastifyRequest<{ Params: { info_ids: string } }>, reply: FastifyReply) => {
    const session = await getSession(request, envName)
    const service = new MonitorService(envName)

    const ids = request.params.info_ids.split(',').map((id) => parseInt(id.trim(), 10)).filter((id) => !isNaN(id))
    if (ids.length === 0) {
      throw new ServiceException('日志ID不能为空', HttpStatus.BAD_REQUEST)
    }

    const success = await service.deleteLogininfors(ids)
    return success ? sendSuccess(reply) : sendError(reply)
  })

  /** GET /monitor/logininfor/unlock/:user_name 解锁用户。 */
  app.get('/monitor/logininfor/unlock/:user_name', async (request: FastifyRequest<{ Params: { user_name: string } }>, reply: FastifyReply) => {
    const session = await getSession(request, envName)
    const service = new MonitorService(envName)
    const userName = request.params.user_name

    if (!userName || !userName.trim()) {
      throw new ServiceException('用户名不能为空', HttpStatus.BAD_REQUEST)
    }

    const success = await service.unlockUser(userName)
    return success ? sendSuccess(reply) : sendError(reply)
  })

  /** POST /monitor/logininfor/export 导出登录日志。 */
  app.post('/monitor/logininfor/export', async (request: FastifyRequest<{ Body: LogininforQueryParam }>, reply: FastifyReply) => {
    const session = await getSession(request, envName)
    const service = new MonitorService(envName)
    const result = await service.pageLogininfors({ ...request.body, pageNum: 1, pageSize: 10000 })

    const headers = {
      id: '访问编号',
      userName: '用户账号',
      ipaddr: '登录IP地址',
      loginLocation: '登录地点',
      browser: '浏览器类型',
      os: '操作系统',
      status: '登录状态',
      msg: '操作信息',
      loginTime: '登录时间',
    }

    await ExcelUtil.exportExcel(reply, result.rows, headers, '登录日志')
  })
}
