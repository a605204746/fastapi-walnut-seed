import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify'

import { sendSuccess, sendError } from '../../../../common/response.ts'
import { getSession } from '../../../../core/auth.ts'
import { ServiceException } from '../../../../core/exceptions.ts'
import { HttpStatus } from '../../../../common/enums.ts'
import {
  DictService,
  type DictTypeCreateParam,
  type DictTypeQueryParam,
  type DictTypeUpdateParam,
  type DictDataCreateParam,
  type DictDataQueryParam,
  type DictDataUpdateParam,
} from './service.ts'
import { ExcelUtil } from '../../../../utils/excel.ts'

/** 注册字典路由。 */
export function registerDictRoutes(app: FastifyInstance, envName: string): void {
  // ==================== 字典类型 ====================

  /** GET /system/dict/type/list 分页查询字典类型列表。 */
  app.get('/system/dict/type/list', async (request: FastifyRequest<{ Querystring: DictTypeQueryParam }>, reply: FastifyReply) => {
    const session = await getSession(request, envName)
    const service = new DictService(envName)
    const result = await service.pageDictTypes(request.query)
    return sendSuccess(reply, result)
  })

  /** GET /system/dict/type/:dict_id 根据ID获取字典类型。 */
  app.get('/system/dict/type/:dict_id', async (request: FastifyRequest<{ Params: { dict_id: string } }>, reply: FastifyReply) => {
    const session = await getSession(request, envName)
    const service = new DictService(envName)
    const id = parseInt(request.params.dict_id, 10)
    if (isNaN(id)) {
      throw new ServiceException('字典类型ID格式有误', HttpStatus.BAD_REQUEST)
    }
    const dictType = await service.getDictTypeById(id)
    if (!dictType) {
      throw new ServiceException('字典类型不存在', HttpStatus.NOT_FOUND)
    }
    return sendSuccess(reply, dictType)
  })

  /** POST /system/dict/type 新增字典类型。 */
  app.post('/system/dict/type', async (request: FastifyRequest<{ Body: DictTypeCreateParam }>, reply: FastifyReply) => {
    const session = await getSession(request, envName)
    const service = new DictService(envName)
    const params = request.body

    // 校验必填字段
    if (!params.dictName || !params.dictName.trim()) {
      throw new ServiceException('字典名称不能为空', HttpStatus.BAD_REQUEST)
    }
    if (!params.dictType || !params.dictType.trim()) {
      throw new ServiceException('字典类型不能为空', HttpStatus.BAD_REQUEST)
    }

    // 检查唯一性
    if (!(await service.checkDictTypeNameUnique(params.dictName))) {
      throw new ServiceException(`新增字典类型'${params.dictName}'失败，字典名称已存在`)
    }
    if (!(await service.checkDictTypeUnique(params.dictType))) {
      throw new ServiceException(`新增字典类型'${params.dictName}'失败，字典类型已存在`)
    }

    const success = await service.addDictType(params, Number(session.user_id))
    return success ? sendSuccess(reply) : sendError(reply)
  })

  /** PUT /system/dict/type 更新字典类型。 */
  app.put('/system/dict/type', async (request: FastifyRequest<{ Body: DictTypeUpdateParam }>, reply: FastifyReply) => {
    const session = await getSession(request, envName)
    const service = new DictService(envName)
    const params = request.body

    if (!params.id) {
      throw new ServiceException('字典类型ID不能为空', HttpStatus.BAD_REQUEST)
    }

    // 检查唯一性
    if (!(await service.checkDictTypeNameUnique(params.dictName, params.id))) {
      throw new ServiceException(`修改字典类型'${params.dictName}'失败，字典名称已存在`)
    }
    if (!(await service.checkDictTypeUnique(params.dictType, params.id))) {
      throw new ServiceException(`修改字典类型'${params.dictName}'失败，字典类型已存在`)
    }

    const success = await service.updateDictType(params, Number(session.user_id))
    return success ? sendSuccess(reply) : sendError(reply)
  })

  /** DELETE /system/dict/type/:dict_ids 删除字典类型。 */
  app.delete('/system/dict/type/:dict_ids', async (request: FastifyRequest<{ Params: { dict_ids: string } }>, reply: FastifyReply) => {
    const session = await getSession(request, envName)
    const service = new DictService(envName)

    const ids = request.params.dict_ids.split(',').map((id) => parseInt(id.trim(), 10)).filter((id) => !isNaN(id))
    if (ids.length === 0) {
      throw new ServiceException('字典类型ID不能为空', HttpStatus.BAD_REQUEST)
    }

    // 删除字典类型前，先删除关联的字典数据
    for (const id of ids) {
      const dictType = await service.getDictTypeById(id)
      if (dictType) {
        await service.deleteDictDatasByType(dictType.dictType)
      }
    }

    const success = await service.deleteDictTypes(ids)
    return success ? sendSuccess(reply) : sendError(reply)
  })

  /** DELETE /system/dict/type/refreshCache 刷新字典缓存。 */
  app.delete('/system/dict/type/refreshCache', async (request: FastifyRequest, reply: FastifyReply) => {
    const session = await getSession(request, envName)
    // TODO: 实现缓存刷新逻辑
    return sendSuccess(reply)
  })

  /** GET /system/dict/type/optionselect 获取字典类型选择列表。 */
  app.get('/system/dict/type/optionselect', async (request: FastifyRequest<{ Querystring: { dictName?: string; dictType?: string } }>, reply: FastifyReply) => {
    const session = await getSession(request, envName)
    const service = new DictService(envName)
    const result = await service.pageDictTypes({ ...request.query, pageNum: 1, pageSize: 1000 })
    return sendSuccess(reply, result.rows)
  })

  /** POST /system/dict/type/export 导出字典类型。 */
  app.post('/system/dict/type/export', async (request: FastifyRequest<{ Body: DictTypeQueryParam }>, reply: FastifyReply) => {
    const session = await getSession(request, envName)
    const service = new DictService(envName)
    const result = await service.pageDictTypes({ ...request.body, pageNum: 1, pageSize: 10000 })

    const headers = {
      id: '字典编号',
      dictName: '字典名称',
      dictType: '字典类型',
      remark: '备注',
      createTime: '创建时间',
    }

    await ExcelUtil.exportExcel(reply, result.rows, headers, '字典类型')
  })

  // ==================== 字典数据 ====================

  /** GET /system/dict/data/list 分页查询字典数据列表。 */
  app.get('/system/dict/data/list', async (request: FastifyRequest<{ Querystring: DictDataQueryParam }>, reply: FastifyReply) => {
    const session = await getSession(request, envName)
    const service = new DictService(envName)
    const result = await service.pageDictDatas(request.query)
    return sendSuccess(reply, result)
  })

  /** GET /system/dict/data/type/:dict_type 根据字典类型查询字典数据。 */
  app.get('/system/dict/data/type/:dict_type', async (request: FastifyRequest<{ Params: { dict_type: string } }>, reply: FastifyReply) => {
    const session = await getSession(request, envName)
    const service = new DictService(envName)
    const dictType = request.params.dict_type
    const result = await service.getDictDatasByType(dictType)
    return sendSuccess(reply, result)
  })

  /** GET /system/dict/data/:dict_code 根据ID获取字典数据。 */
  app.get('/system/dict/data/:dict_code', async (request: FastifyRequest<{ Params: { dict_code: string } }>, reply: FastifyReply) => {
    const session = await getSession(request, envName)
    const service = new DictService(envName)
    const id = parseInt(request.params.dict_code, 10)
    if (isNaN(id)) {
      throw new ServiceException('字典数据ID格式有误', HttpStatus.BAD_REQUEST)
    }
    const dictData = await service.getDictDataById(id)
    if (!dictData) {
      throw new ServiceException('字典数据不存在', HttpStatus.NOT_FOUND)
    }
    return sendSuccess(reply, dictData)
  })

  /** POST /system/dict/data 新增字典数据。 */
  app.post('/system/dict/data', async (request: FastifyRequest<{ Body: DictDataCreateParam }>, reply: FastifyReply) => {
    const session = await getSession(request, envName)
    const service = new DictService(envName)
    const params = request.body

    // 校验必填字段
    if (!params.dictType || !params.dictType.trim()) {
      throw new ServiceException('字典类型不能为空', HttpStatus.BAD_REQUEST)
    }
    if (!params.dictLabel || !params.dictLabel.trim()) {
      throw new ServiceException('字典标签不能为空', HttpStatus.BAD_REQUEST)
    }
    if (!params.dictValue || !params.dictValue.trim()) {
      throw new ServiceException('字典键值不能为空', HttpStatus.BAD_REQUEST)
    }

    // 检查唯一性
    if (!(await service.checkDictLabelUnique(params.dictLabel, params.dictType))) {
      throw new ServiceException(`新增字典数据'${params.dictLabel}'失败，字典标签已存在`)
    }
    if (!(await service.checkDictValueUnique(params.dictValue, params.dictType))) {
      throw new ServiceException(`新增字典数据'${params.dictLabel}'失败，字典键值已存在`)
    }

    const success = await service.addDictData(params, Number(session.user_id))
    return success ? sendSuccess(reply) : sendError(reply)
  })

  /** PUT /system/dict/data 更新字典数据。 */
  app.put('/system/dict/data', async (request: FastifyRequest<{ Body: DictDataUpdateParam }>, reply: FastifyReply) => {
    const session = await getSession(request, envName)
    const service = new DictService(envName)
    const params = request.body

    if (!params.id) {
      throw new ServiceException('字典数据ID不能为空', HttpStatus.BAD_REQUEST)
    }

    // 检查唯一性
    if (!(await service.checkDictLabelUnique(params.dictLabel, params.dictType, params.id))) {
      throw new ServiceException(`修改字典数据'${params.dictLabel}'失败，字典标签已存在`)
    }
    if (!(await service.checkDictValueUnique(params.dictValue, params.dictType, params.id))) {
      throw new ServiceException(`修改字典数据'${params.dictLabel}'失败，字典键值已存在`)
    }

    const success = await service.updateDictData(params, Number(session.user_id))
    return success ? sendSuccess(reply) : sendError(reply)
  })

  /** DELETE /system/dict/data/:dict_codes 删除字典数据。 */
  app.delete('/system/dict/data/:dict_codes', async (request: FastifyRequest<{ Params: { dict_codes: string } }>, reply: FastifyReply) => {
    const session = await getSession(request, envName)
    const service = new DictService(envName)

    const ids = request.params.dict_codes.split(',').map((id) => parseInt(id.trim(), 10)).filter((id) => !isNaN(id))
    if (ids.length === 0) {
      throw new ServiceException('字典数据ID不能为空', HttpStatus.BAD_REQUEST)
    }

    const success = await service.deleteDictDatas(ids)
    return success ? sendSuccess(reply) : sendError(reply)
  })

  /** POST /system/dict/data/export 导出字典数据。 */
  app.post('/system/dict/data/export', async (request: FastifyRequest<{ Body: DictDataQueryParam }>, reply: FastifyReply) => {
    const session = await getSession(request, envName)
    const service = new DictService(envName)
    const result = await service.pageDictDatas({ ...request.body, pageNum: 1, pageSize: 10000 })

    const headers = {
      id: '字典编码',
      dictSort: '字典排序',
      dictLabel: '字典标签',
      dictValue: '字典键值',
      dictType: '字典类型',
      cssClass: '样式属性',
      listClass: '回显样式',
      isDefault: '是否默认',
      remark: '备注',
      createTime: '创建时间',
    }

    await ExcelUtil.exportExcel(reply, result.rows, headers, '字典数据')
  })
}
