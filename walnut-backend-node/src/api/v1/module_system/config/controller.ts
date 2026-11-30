import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify'

import { sendSuccess, sendError } from '../../../../common/response.ts'
import { getSession } from '../../../../core/auth.ts'
import { ServiceException } from '../../../../core/exceptions.ts'
import { HttpStatus } from '../../../../common/enums.ts'
import { ConfigService, type ConfigCreateParam, type ConfigQueryParam, type ConfigUpdateParam } from './service.ts'
import { ExcelUtil } from '../../../../utils/excel.ts'

/** 注册配置路由。 */
export function registerConfigRoutes(app: FastifyInstance, envName: string): void {
  /** GET /system/config/list 分页查询配置列表。 */
  app.get('/system/config/list', async (request: FastifyRequest<{ Querystring: ConfigQueryParam }>, reply: FastifyReply) => {
    const session = await getSession(request, envName)
    const service = new ConfigService(envName)
    const result = await service.pageConfigs(request.query)
    return sendSuccess(reply, result)
  })

  /** GET /system/config/:config_id 根据ID获取配置。 */
  app.get('/system/config/:config_id', async (request: FastifyRequest<{ Params: { config_id: string } }>, reply: FastifyReply) => {
    const session = await getSession(request, envName)
    const service = new ConfigService(envName)
    const id = parseInt(request.params.config_id, 10)
    if (isNaN(id)) {
      throw new ServiceException('配置ID格式有误', HttpStatus.BAD_REQUEST)
    }
    const config = await service.getConfigById(id)
    if (!config) {
      throw new ServiceException('配置不存在', HttpStatus.NOT_FOUND)
    }
    return sendSuccess(reply, config)
  })

  /** GET /system/config/configKey/:config_key 根据配置键查询配置值。 */
  app.get('/system/config/configKey/:config_key', async (request: FastifyRequest<{ Params: { config_key: string } }>, reply: FastifyReply) => {
    const session = await getSession(request, envName)
    const service = new ConfigService(envName)
    const configKey = request.params.config_key
    const configValue = await service.getConfigValueByKey(configKey)
    if (configValue === null) {
      throw new ServiceException('配置键不存在', HttpStatus.NOT_FOUND)
    }
    return sendSuccess(reply, configValue)
  })

  /** POST /system/config 新增配置。 */
  app.post('/system/config', async (request: FastifyRequest<{ Body: ConfigCreateParam }>, reply: FastifyReply) => {
    const session = await getSession(request, envName)
    const service = new ConfigService(envName)
    const params = request.body

    // 校验必填字段
    if (!params.configName || !params.configName.trim()) {
      throw new ServiceException('参数名称不能为空', HttpStatus.BAD_REQUEST)
    }
    if (!params.configKey || !params.configKey.trim()) {
      throw new ServiceException('参数键名不能为空', HttpStatus.BAD_REQUEST)
    }
    if (!params.configValue || !params.configValue.trim()) {
      throw new ServiceException('参数键值不能为空', HttpStatus.BAD_REQUEST)
    }

    // 检查唯一性
    if (!(await service.checkConfigNameUnique(params.configName))) {
      throw new ServiceException(`新增参数'${params.configName}'失败，参数名称已存在`)
    }
    if (!(await service.checkConfigKeyUnique(params.configKey))) {
      throw new ServiceException(`新增参数'${params.configName}'失败，参数键名已存在`)
    }

    const success = await service.addConfig(params, Number(session.user_id))
    return success ? sendSuccess(reply) : sendError(reply)
  })

  /** PUT /system/config 更新配置。 */
  app.put('/system/config', async (request: FastifyRequest<{ Body: ConfigUpdateParam }>, reply: FastifyReply) => {
    const session = await getSession(request, envName)
    const service = new ConfigService(envName)
    const params = request.body

    if (!params.id) {
      throw new ServiceException('配置ID不能为空', HttpStatus.BAD_REQUEST)
    }

    // 检查唯一性
    if (!(await service.checkConfigNameUnique(params.configName, params.id))) {
      throw new ServiceException(`修改参数'${params.configName}'失败，参数名称已存在`)
    }
    if (!(await service.checkConfigKeyUnique(params.configKey, params.id))) {
      throw new ServiceException(`修改参数'${params.configName}'失败，参数键名已存在`)
    }

    const success = await service.updateConfig(params, Number(session.user_id))
    return success ? sendSuccess(reply) : sendError(reply)
  })

  /** DELETE /system/config/:config_ids 删除配置。 */
  app.delete('/system/config/:config_ids', async (request: FastifyRequest<{ Params: { config_ids: string } }>, reply: FastifyReply) => {
    const session = await getSession(request, envName)
    const service = new ConfigService(envName)

    const ids = request.params.config_ids.split(',').map((id) => parseInt(id.trim(), 10)).filter((id) => !isNaN(id))
    if (ids.length === 0) {
      throw new ServiceException('配置ID不能为空', HttpStatus.BAD_REQUEST)
    }

    const success = await service.deleteConfigs(ids)
    return success ? sendSuccess(reply) : sendError(reply)
  })

  /** DELETE /system/config/refreshCache 刷新缓存。 */
  app.delete('/system/config/refreshCache', async (request: FastifyRequest, reply: FastifyReply) => {
    const session = await getSession(request, envName)
    const service = new ConfigService(envName)
    const success = await service.refreshCache()
    return success ? sendSuccess(reply) : sendError(reply)
  })

  /** PUT /system/config/updateByKey 根据配置键更新配置值。 */
  app.put('/system/config/updateByKey', async (request: FastifyRequest<{ Body: { configKey: string; configValue: string } }>, reply: FastifyReply) => {
    const session = await getSession(request, envName)
    const service = new ConfigService(envName)
    const { configKey, configValue } = request.body

    if (!configKey || !configKey.trim()) {
      throw new ServiceException('参数键名不能为空', HttpStatus.BAD_REQUEST)
    }
    if (configValue === undefined || configValue === null) {
      throw new ServiceException('参数键值不能为空', HttpStatus.BAD_REQUEST)
    }

    const success = await service.updateConfigByKey(configKey, configValue, Number(session.user_id))
    return success ? sendSuccess(reply) : sendError(reply)
  })

  /** POST /system/config/export 导出参数配置。 */
  app.post('/system/config/export', async (request: FastifyRequest<{ Body: ConfigQueryParam }>, reply: FastifyReply) => {
    const session = await getSession(request, envName)
    const service = new ConfigService(envName)
    const result = await service.pageConfigs({ ...request.body, pageNum: 1, pageSize: 10000 })

    const headers = {
      id: '参数主键',
      configName: '参数名称',
      configKey: '参数键名',
      configValue: '参数键值',
      configType: '系统内置',
      remark: '备注',
      createTime: '创建时间',
    }

    await ExcelUtil.exportExcel(reply, result.rows, headers, '参数配置')
  })
}
