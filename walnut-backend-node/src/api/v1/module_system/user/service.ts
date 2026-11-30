import { eq, and, like, inArray, sql, type SQL } from 'drizzle-orm'
import type { MySql2Database } from 'drizzle-orm/mysql2'

import { getDatabase } from '../../../../core/database.ts'
import { IdGeneratorUtil } from '../../../../core/snowflake.ts'
import { hashPassword } from '../../../../core/security.ts'
import { sysUser, sysUserRole, sysUserPost } from './model.ts'
import { sysDept } from '../dept/model.ts'
import { sysPost } from '../post/model.ts'

/** 用户查询参数。 */
export interface UserQueryParam {
  userName?: string
  nickName?: string
  phonenumber?: string
  status?: string
  deptId?: number
  beginTime?: string
  endTime?: string
  pageNum?: number
  pageSize?: number
}

/** 用户创建参数。 */
export interface UserCreateParam {
  deptId?: number
  userName: string
  nickName: string
  password?: string
  phonenumber?: string
  email?: string
  sex?: string
  status?: string
  remark?: string
  postIds?: number[]
  roleIds?: number[]
}

/** 用户更新参数。 */
export interface UserUpdateParam extends Omit<UserCreateParam, 'password'> {
  id: number
}

/** 用户输出。 */
export interface UserOut {
  id: number
  deptId: number | null
  userName: string
  nickName: string
  phonenumber: string | null
  email: string | null
  sex: string | null
  avatar: string | null
  status: string
  loginIp: string | null
  loginDate: string | null
  createTime: string | null
  dept?: { id: number; deptName: string } | null
  posts?: { id: number; postName: string }[]
  roles?: { id: number; roleName: string; roleKey: string }[]
  postIds?: number[]
  roleIds?: number[]
}

export class UserService {
  private db: MySql2Database<Record<string, never>>

  constructor(private envName: string) {
    this.db = getDatabase(envName).db
  }

  /** 构建查询条件。 */
  private buildConditions(params: UserQueryParam): SQL[] {
    const conditions: SQL[] = [eq(sysUser.del_flag, '0')]
    if (params.userName) {
      conditions.push(like(sysUser.user_name, `%${params.userName}%`))
    }
    if (params.nickName) {
      conditions.push(like(sysUser.nick_name, `%${params.nickName}%`))
    }
    if (params.phonenumber) {
      conditions.push(like(sysUser.phonenumber, `%${params.phonenumber}%`))
    }
    if (params.status) {
      conditions.push(eq(sysUser.status, params.status))
    }
    if (params.deptId) {
      conditions.push(eq(sysUser.dept_id, BigInt(params.deptId)))
    }
    if (params.beginTime && params.endTime) {
      conditions.push(sql`${sysUser.create_time} BETWEEN ${params.beginTime} AND ${params.endTime}`)
    }
    return conditions
  }

  /** 分页查询用户列表。 */
  async pageUsers(params: UserQueryParam): Promise<{ rows: UserOut[]; total: number }> {
    const conditions = this.buildConditions(params)
    const whereClause = conditions.length > 0 ? and(...conditions) : undefined

    const countResult = await this.db
      .select({ count: sql<number>`count(*)` })
      .from(sysUser)
      .where(whereClause)
    const total = Number(countResult[0]?.count ?? 0)

    const pageNum = params.pageNum ?? 1
    const pageSize = params.pageSize ?? 10
    const offset = (pageNum - 1) * pageSize

    const result = await this.db
      .select()
      .from(sysUser)
      .where(whereClause)
      .orderBy(sysUser.id)
      .limit(pageSize)
      .offset(offset)

    const rows: UserOut[] = []
    for (const item of result) {
      const user: UserOut = {
        id: Number(item.id),
        deptId: item.dept_id ? Number(item.dept_id) : null,
        userName: item.user_name,
        nickName: item.nick_name,
        phonenumber: item.phonenumber,
        email: item.email,
        sex: item.sex,
        avatar: item.avatar,
        status: item.status ?? '0',
        loginIp: item.login_ip,
        loginDate: item.login_date?.toISOString().replace('T', ' ').substring(0, 19) ?? null,
        createTime: item.create_time?.toISOString().replace('T', ' ').substring(0, 19) ?? null,
      }

      // 查询部门信息
      if (item.dept_id) {
        const deptResult = await this.db
          .select({ id: sysDept.id, deptName: sysDept.dept_name })
          .from(sysDept)
          .where(eq(sysDept.id, item.dept_id))
          .limit(1)
        if (deptResult.length > 0) {
          user.dept = { id: Number(deptResult[0]!.id), deptName: deptResult[0]!.deptName ?? '' }
        }
      }

      // 查询岗位信息
      const postResult = await this.db
        .select({ postId: sysUserPost.post_id })
        .from(sysUserPost)
        .where(eq(sysUserPost.user_id, item.id))
      user.postIds = postResult.map((r) => Number(r.postId))

      // 查询角色信息
      const roleResult = await this.db
        .select({ roleId: sysUserRole.role_id })
        .from(sysUserRole)
        .where(eq(sysUserRole.user_id, item.id))
      user.roleIds = roleResult.map((r) => Number(r.roleId))

      rows.push(user)
    }

    return { rows, total }
  }

  /** 根据ID获取用户。 */
  async getUserById(id: number): Promise<UserOut | null> {
    const result = await this.db
      .select()
      .from(sysUser)
      .where(and(eq(sysUser.id, BigInt(id)), eq(sysUser.del_flag, '0')))
      .limit(1)

    if (result.length === 0) return null

    const item = result[0]!
    const user: UserOut = {
      id: Number(item.id),
      deptId: item.dept_id ? Number(item.dept_id) : null,
      userName: item.user_name,
      nickName: item.nick_name,
      phonenumber: item.phonenumber,
      email: item.email,
      sex: item.sex,
      avatar: item.avatar,
      status: item.status ?? '0',
      loginIp: item.login_ip,
      loginDate: item.login_date?.toISOString().replace('T', ' ').substring(0, 19) ?? null,
      createTime: item.create_time?.toISOString().replace('T', ' ').substring(0, 19) ?? null,
    }

    // 查询部门信息
    if (item.dept_id) {
      const deptResult = await this.db
        .select({ id: sysDept.id, deptName: sysDept.dept_name })
        .from(sysDept)
        .where(eq(sysDept.id, item.dept_id))
        .limit(1)
      if (deptResult.length > 0) {
        user.dept = { id: Number(deptResult[0]!.id), deptName: deptResult[0]!.deptName ?? '' }
      }
    }

    // 查询岗位信息
    const postResult = await this.db
      .select({ postId: sysUserPost.post_id, postName: sysPost.post_name })
      .from(sysUserPost)
      .innerJoin(sysPost, eq(sysPost.id, sysUserPost.post_id))
      .where(eq(sysUserPost.user_id, item.id))
    user.posts = postResult.map((r) => ({ id: Number(r.postId), postName: r.postName }))
    user.postIds = postResult.map((r) => Number(r.postId))

    // 查询角色信息
    const roleResult = await this.db
      .select({ roleId: sysUserRole.role_id })
      .from(sysUserRole)
      .where(eq(sysUserRole.user_id, item.id))
    user.roleIds = roleResult.map((r) => Number(r.roleId))

    return user
  }

  /** 检查用户名是否唯一。 */
  async checkUserNameUnique(userName: string, id?: number): Promise<boolean> {
    const conditions: SQL[] = [eq(sysUser.user_name, userName), eq(sysUser.del_flag, '0')]
    if (id) {
      conditions.push(sql`${sysUser.id} != ${BigInt(id)}`)
    }
    const result = await this.db.select().from(sysUser).where(and(...conditions)).limit(1)
    return result.length === 0
  }

  /** 检查手机号是否唯一。 */
  async checkPhoneUnique(phonenumber: string, id?: number): Promise<boolean> {
    const conditions: SQL[] = [eq(sysUser.phonenumber, phonenumber), eq(sysUser.del_flag, '0')]
    if (id) {
      conditions.push(sql`${sysUser.id} != ${BigInt(id)}`)
    }
    const result = await this.db.select().from(sysUser).where(and(...conditions)).limit(1)
    return result.length === 0
  }

  /** 检查邮箱是否唯一。 */
  async checkEmailUnique(email: string, id?: number): Promise<boolean> {
    const conditions: SQL[] = [eq(sysUser.email, email), eq(sysUser.del_flag, '0')]
    if (id) {
      conditions.push(sql`${sysUser.id} != ${BigInt(id)}`)
    }
    const result = await this.db.select().from(sysUser).where(and(...conditions)).limit(1)
    return result.length === 0
  }

  /** 新增用户。 */
  async addUser(params: UserCreateParam, userId: number): Promise<boolean> {
    const now = new Date()
    const mysqlDate = now.toISOString().slice(0, 19).replace('T', ' ')
    const id = IdGeneratorUtil.nextLongId(this.envName)
    const password = params.password ? hashPassword(params.password) : hashPassword('123456')

    const result = await this.db.execute(sql`
      INSERT INTO sys_user (id, dept_id, user_name, nick_name, user_type, password, phonenumber, email, sex, status, del_flag, create_by, create_time, update_by, update_time)
      VALUES (${id}, ${params.deptId ? BigInt(params.deptId) : null}, ${params.userName}, ${params.nickName}, '00', ${password}, ${params.phonenumber ?? null}, ${params.email ?? null}, ${params.sex ?? '0'}, ${params.status ?? '0'}, '0', ${BigInt(userId)}, ${mysqlDate}, ${BigInt(userId)}, ${mysqlDate})
    `)

    if (result[0].affectedRows > 0) {
      // 插入用户岗位关联
      if (params.postIds && params.postIds.length > 0) {
        await this.insertUserPosts(Number(id), params.postIds)
      }
      // 插入用户角色关联
      if (params.roleIds && params.roleIds.length > 0) {
        await this.insertUserRoles(Number(id), params.roleIds)
      }
      return true
    }
    return false
  }

  /** 更新用户。 */
  async updateUser(params: UserUpdateParam, userId: number): Promise<boolean> {
    const now = new Date()
    const mysqlDate = now.toISOString().slice(0, 19).replace('T', ' ')

    const result = await this.db
      .update(sysUser)
      .set({
        dept_id: params.deptId ? BigInt(params.deptId) : null,
        user_name: params.userName,
        nick_name: params.nickName,
        phonenumber: params.phonenumber ?? null,
        email: params.email ?? null,
        sex: params.sex ?? '0',
        status: params.status ?? '0',
        remark: params.remark ?? null,
        update_by: BigInt(userId),
        update_time: new Date(mysqlDate),
      })
      .where(eq(sysUser.id, BigInt(params.id)))

    if (result[0].affectedRows > 0) {
      // 删除旧的岗位关联，插入新的
      await this.db.delete(sysUserPost).where(eq(sysUserPost.user_id, BigInt(params.id)))
      if (params.postIds && params.postIds.length > 0) {
        await this.insertUserPosts(params.id, params.postIds)
      }
      // 删除旧的角色关联，插入新的
      await this.db.delete(sysUserRole).where(eq(sysUserRole.user_id, BigInt(params.id)))
      if (params.roleIds && params.roleIds.length > 0) {
        await this.insertUserRoles(params.id, params.roleIds)
      }
      return true
    }
    return false
  }

  /** 插入用户岗位关联。 */
  private async insertUserPosts(userId: number, postIds: number[]): Promise<void> {
    for (const postId of postIds) {
      await this.db.execute(sql`
        INSERT INTO sys_user_post (user_id, post_id) VALUES (${BigInt(userId)}, ${BigInt(postId)})
      `)
    }
  }

  /** 插入用户角色关联。 */
  private async insertUserRoles(userId: number, roleIds: number[]): Promise<void> {
    for (const roleId of roleIds) {
      await this.db.execute(sql`
        INSERT INTO sys_user_role (user_id, role_id) VALUES (${BigInt(userId)}, ${BigInt(roleId)})
      `)
    }
  }

  /** 删除用户（逻辑删除）。 */
  async deleteUsers(ids: number[]): Promise<boolean> {
    if (ids.length === 0) return false
    const now = new Date()
    const mysqlDate = now.toISOString().slice(0, 19).replace('T', ' ')
    const result = await this.db
      .update(sysUser)
      .set({ del_flag: '2', update_time: new Date(mysqlDate) })
      .where(inArray(sysUser.id, ids.map(BigInt)))
    return result[0].affectedRows > 0
  }

  /** 更新用户状态。 */
  async updateUserStatus(id: number, status: string, userId: number): Promise<boolean> {
    const now = new Date()
    const mysqlDate = now.toISOString().slice(0, 19).replace('T', ' ')

    const result = await this.db
      .update(sysUser)
      .set({
        status,
        update_by: BigInt(userId),
        update_time: new Date(mysqlDate),
      })
      .where(eq(sysUser.id, BigInt(id)))
    return result[0].affectedRows > 0
  }

  /** 重置用户密码。 */
  async resetPassword(id: number, password: string, userId: number): Promise<boolean> {
    const now = new Date()
    const mysqlDate = now.toISOString().slice(0, 19).replace('T', ' ')
    const hashedPassword = hashPassword(password)

    const result = await this.db
      .update(sysUser)
      .set({
        password: hashedPassword,
        update_by: BigInt(userId),
        update_time: new Date(mysqlDate),
      })
      .where(eq(sysUser.id, BigInt(id)))
    return result[0].affectedRows > 0
  }

  /** 更新用户角色。 */
  async authRole(userId: number, roleIds: number[]): Promise<boolean> {
    // 删除旧的角色关联
    await this.db.delete(sysUserRole).where(eq(sysUserRole.user_id, BigInt(userId)))
    // 插入新的角色关联
    if (roleIds.length > 0) {
      await this.insertUserRoles(userId, roleIds)
    }
    return true
  }

  /** 获取部门树下的用户。 */
  async getUsersByDeptId(deptId: number): Promise<UserOut[]> {
    const result = await this.db
      .select()
      .from(sysUser)
      .where(and(eq(sysUser.dept_id, BigInt(deptId)), eq(sysUser.del_flag, '0')))
      .orderBy(sysUser.id)

    return result.map((item) => ({
      id: Number(item.id),
      deptId: item.dept_id ? Number(item.dept_id) : null,
      userName: item.user_name,
      nickName: item.nick_name,
      phonenumber: item.phonenumber,
      email: item.email,
      sex: item.sex,
      avatar: item.avatar,
      status: item.status,
      loginIp: item.login_ip,
      loginDate: item.login_date?.toISOString().replace('T', ' ').substring(0, 19) ?? null,
      createTime: item.create_time?.toISOString().replace('T', ' ').substring(0, 19) ?? null,
    }))
  }
}
