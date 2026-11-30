import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify'

import { sendSuccess, sendError } from '../../../../common/response.ts'
import { getSession } from '../../../../core/auth.ts'
import { ServiceException } from '../../../../core/exceptions.ts'
import { HttpStatus } from '../../../../common/enums.ts'
import { UserService } from '../user/service.ts'
import { verifyPassword, hashPassword } from '../../../../core/security.ts'
import { getDatabase } from '../../../../core/database.ts'
import { sysUser } from '../user/model.ts'
import { eq } from 'drizzle-orm'

/** 注册个人中心路由。 */
export function registerProfileRoutes(app: FastifyInstance, envName: string): void {
  /** GET /system/user/profile 获取个人信息。 */
  app.get('/system/user/profile', async (request: FastifyRequest, reply: FastifyReply) => {
    const session = await getSession(request, envName)
    const service = new UserService(envName)
    const user = await service.getUserById(Number(session.user_id))
    if (!user) {
      throw new ServiceException('用户不存在', HttpStatus.NOT_FOUND)
    }
    return sendSuccess(reply, { user, roleGroup: user.roleIds, postGroup: user.postIds })
  })

  /** PUT /system/user/profile 修改个人信息。 */
  app.put('/system/user/profile', async (request: FastifyRequest<{ Body: { nickName: string; phonenumber?: string; email?: string; sex?: string } }>, reply: FastifyReply) => {
    const session = await getSession(request, envName)
    const service = new UserService(envName)
    const { nickName, phonenumber, email, sex } = request.body

    if (!nickName || !nickName.trim()) {
      throw new ServiceException('用户昵称不能为空', HttpStatus.BAD_REQUEST)
    }

    const userId = Number(session.user_id)
    const user = await service.getUserById(userId)
    if (!user) {
      throw new ServiceException('用户不存在', HttpStatus.NOT_FOUND)
    }

    if (phonenumber && !(await service.checkPhoneUnique(phonenumber, userId))) {
      throw new ServiceException('修改用户失败，手机号码已存在')
    }
    if (email && !(await service.checkEmailUnique(email, userId))) {
      throw new ServiceException('修改用户失败，邮箱已存在')
    }

    const { db } = getDatabase(envName)
    const now = new Date()
    const mysqlDate = now.toISOString().slice(0, 19).replace('T', ' ')

    await db
      .update(sysUser)
      .set({
        nick_name: nickName,
        phonenumber: phonenumber ?? null,
        email: email ?? null,
        sex: sex ?? '0',
        update_by: BigInt(userId),
        update_time: new Date(mysqlDate),
      })
      .where(eq(sysUser.id, BigInt(userId)))

    return sendSuccess(reply)
  })

  /** PUT /system/user/profile/updatePwd 修改密码。 */
  app.put('/system/user/profile/updatePwd', async (request: FastifyRequest<{ Body: { oldPassword: string; newPassword: string } }>, reply: FastifyReply) => {
    const session = await getSession(request, envName)
    const { oldPassword, newPassword } = request.body

    if (!oldPassword || !oldPassword.trim()) {
      throw new ServiceException('旧密码不能为空', HttpStatus.BAD_REQUEST)
    }
    if (!newPassword || !newPassword.trim()) {
      throw new ServiceException('新密码不能为空', HttpStatus.BAD_REQUEST)
    }

    const userId = Number(session.user_id)
    const { db } = getDatabase(envName)

    // 查询用户
    const result = await db
      .select({ password: sysUser.password })
      .from(sysUser)
      .where(eq(sysUser.id, BigInt(userId)))
      .limit(1)

    if (result.length === 0) {
      throw new ServiceException('用户不存在', HttpStatus.NOT_FOUND)
    }

    const currentPassword = result[0]!.password
    if (!verifyPassword(oldPassword, currentPassword ?? '')) {
      throw new ServiceException('修改密码失败，旧密码错误', HttpStatus.BAD_REQUEST)
    }

    const now = new Date()
    const mysqlDate = now.toISOString().slice(0, 19).replace('T', ' ')
    const hashedPassword = hashPassword(newPassword)

    await db
      .update(sysUser)
      .set({
        password: hashedPassword,
        update_by: BigInt(userId),
        update_time: new Date(mysqlDate),
      })
      .where(eq(sysUser.id, BigInt(userId)))

    return sendSuccess(reply)
  })

  /** POST /system/user/profile/avatar 上传头像。 */
  app.post('/system/user/profile/avatar', async (request: FastifyRequest, reply: FastifyReply) => {
    const session = await getSession(request, envName)
    // TODO: 实现头像上传逻辑
    return sendSuccess(reply, { imgUrl: '/avatar.png' })
  })
}
