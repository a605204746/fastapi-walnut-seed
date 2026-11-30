import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify'

import { sendSuccess, sendError } from '../../../../common/response.ts'
import { getSession } from '../../../../core/auth.ts'
import { ServiceException } from '../../../../core/exceptions.ts'
import { HttpStatus } from '../../../../common/enums.ts'
import { NoticeService, type NoticeCreateParam, type NoticeQueryParam, type NoticeUpdateParam } from './service.ts'

/** 注册公告路由。 */
export function registerNoticeRoutes(app: FastifyInstance, envName: string): void {
  /** GET /system/notice/list 分页查询公告列表。 */
  app.get('/system/notice/list', async (request: FastifyRequest<{ Querystring: NoticeQueryParam }>, reply: FastifyReply) => {
    const session = await getSession(request, envName)
    const service = new NoticeService(envName)
    const result = await service.pageNotices(request.query)
    return sendSuccess(reply, result)
  })

  /** GET /system/notice/:notice_id 根据ID获取公告。 */
  app.get('/system/notice/:notice_id', async (request: FastifyRequest<{ Params: { notice_id: string } }>, reply: FastifyReply) => {
    const session = await getSession(request, envName)
    const service = new NoticeService(envName)
    const id = parseInt(request.params.notice_id, 10)
    if (isNaN(id)) {
      throw new ServiceException('公告ID格式有误', HttpStatus.BAD_REQUEST)
    }
    const notice = await service.getNoticeById(id)
    if (!notice) {
      throw new ServiceException('公告不存在', HttpStatus.NOT_FOUND)
    }
    return sendSuccess(reply, notice)
  })

  /** POST /system/notice 新增公告。 */
  app.post('/system/notice', async (request: FastifyRequest<{ Body: NoticeCreateParam }>, reply: FastifyReply) => {
    const session = await getSession(request, envName)
    const service = new NoticeService(envName)
    const params = request.body

    if (!params.noticeTitle || !params.noticeTitle.trim()) {
      throw new ServiceException('公告标题不能为空', HttpStatus.BAD_REQUEST)
    }
    if (!params.noticeType || !params.noticeType.trim()) {
      throw new ServiceException('公告类型不能为空', HttpStatus.BAD_REQUEST)
    }

    const success = await service.addNotice(params, Number(session.user_id))
    return success ? sendSuccess(reply) : sendError(reply)
  })

  /** PUT /system/notice 更新公告。 */
  app.put('/system/notice', async (request: FastifyRequest<{ Body: NoticeUpdateParam }>, reply: FastifyReply) => {
    const session = await getSession(request, envName)
    const service = new NoticeService(envName)
    const params = request.body

    if (!params.id) {
      throw new ServiceException('公告ID不能为空', HttpStatus.BAD_REQUEST)
    }

    const success = await service.updateNotice(params, Number(session.user_id))
    return success ? sendSuccess(reply) : sendError(reply)
  })

  /** DELETE /system/notice/:notice_ids 删除公告。 */
  app.delete('/system/notice/:notice_ids', async (request: FastifyRequest<{ Params: { notice_ids: string } }>, reply: FastifyReply) => {
    const session = await getSession(request, envName)
    const service = new NoticeService(envName)

    const ids = request.params.notice_ids.split(',').map((id) => parseInt(id.trim(), 10)).filter((id) => !isNaN(id))
    if (ids.length === 0) {
      throw new ServiceException('公告ID不能为空', HttpStatus.BAD_REQUEST)
    }

    const success = await service.deleteNotices(ids)
    return success ? sendSuccess(reply) : sendError(reply)
  })
}
