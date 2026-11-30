import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify'

import { sendSuccess } from '../../../../common/response.ts'
import { getSession } from '../../../../core/auth.ts'
import { SocialService, type SocialQueryParam } from './service.ts'

/** 注册社交绑定路由。 */
export function registerSocialRoutes(app: FastifyInstance, envName: string): void {
  /** GET /system/social/list 分页查询社交绑定列表。 */
  app.get('/system/social/list', async (request: FastifyRequest<{ Querystring: SocialQueryParam }>, reply: FastifyReply) => {
    const session = await getSession(request, envName)
    const service = new SocialService(envName)
    const result = await service.pageSocials(request.query)
    return sendSuccess(reply, result)
  })
}
