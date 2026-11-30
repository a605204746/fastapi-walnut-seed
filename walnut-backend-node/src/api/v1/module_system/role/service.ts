import { eq, and, like, inArray, sql, type SQL } from 'drizzle-orm'
import type { MySql2Database } from 'drizzle-orm/mysql2'

import { getDatabase } from '../../../../core/database.ts'
import { IdGeneratorUtil } from '../../../../core/snowflake.ts'
import { sysRole, sysRoleMenu, sysRoleDept } from './model.ts'
import { sysUserRole } from '../user/model.ts'

/** 角色查询参数。 */
export interface RoleQueryParam {
  roleName?: string
  roleKey?: string
  status?: string
  beginTime?: string
  endTime?: string
  pageNum?: number
  pageSize?: number
}

/** 角色创建参数。 */
export interface RoleCreateParam {
  roleName: string
  roleKey: string
  roleSort: number
  dataScope?: string
  menuCheckStrictly?: number
  deptCheckStrictly?: number
  status?: string
  remark?: string
  menuIds?: number[]
  deptIds?: number[]
}

/** 角色更新参数。 */
export interface RoleUpdateParam extends RoleCreateParam {
  id: number
}

/** 角色输出。 */
export interface RoleOut {
  id: number
  roleName: string
  roleKey: string
  roleSort: number
  dataScope: string
  menuCheckStrictly: number
  deptCheckStrictly: number
  status: string
  remark: string | null
  createTime: string | null
  menuIds?: number[]
  deptIds?: number[]
}

export class RoleService {
  private db: MySql2Database<Record<string, never>>

  constructor(private envName: string) {
    this.db = getDatabase(envName).db
  }

  /** 构建查询条件。 */
  private buildConditions(params: RoleQueryParam): SQL[] {
    const conditions: SQL[] = [eq(sysRole.del_flag, '0')]
    if (params.roleName) {
      conditions.push(like(sysRole.role_name, `%${params.roleName}%`))
    }
    if (params.roleKey) {
      conditions.push(like(sysRole.role_key, `%${params.roleKey}%`))
    }
    if (params.status) {
      conditions.push(eq(sysRole.status, params.status))
    }
    if (params.beginTime && params.endTime) {
      conditions.push(sql`${sysRole.create_time} BETWEEN ${params.beginTime} AND ${params.endTime}`)
    }
    return conditions
  }

  /** 分页查询角色列表。 */
  async pageRoles(params: RoleQueryParam): Promise<{ rows: RoleOut[]; total: number }> {
    const conditions = this.buildConditions(params)
    const whereClause = conditions.length > 0 ? and(...conditions) : undefined

    const countResult = await this.db
      .select({ count: sql<number>`count(*)` })
      .from(sysRole)
      .where(whereClause)
    const total = Number(countResult[0]?.count ?? 0)

    const pageNum = params.pageNum ?? 1
    const pageSize = params.pageSize ?? 10
    const offset = (pageNum - 1) * pageSize

    const result = await this.db
      .select()
      .from(sysRole)
      .where(whereClause)
      .orderBy(sysRole.role_sort)
      .limit(pageSize)
      .offset(offset)

    const rows: RoleOut[] = result.map((item) => ({
      id: Number(item.id),
      roleName: item.role_name,
      roleKey: item.role_key,
      roleSort: item.role_sort,
      dataScope: item.data_scope ?? '1',
      menuCheckStrictly: item.menu_check_strictly ?? 1,
      deptCheckStrictly: item.dept_check_strictly ?? 1,
      status: item.status ?? '0',
      remark: item.remark,
      createTime: item.create_time?.toISOString().replace('T', ' ').substring(0, 19) ?? null,
    }))

    return { rows, total }
  }

  /** 根据ID获取角色。 */
  async getRoleById(id: number): Promise<RoleOut | null> {
    const result = await this.db
      .select()
      .from(sysRole)
      .where(and(eq(sysRole.id, BigInt(id)), eq(sysRole.del_flag, '0')))
      .limit(1)

    if (result.length === 0) return null

    const item = result[0]!
    const role: RoleOut = {
      id: Number(item.id),
      roleName: item.role_name,
      roleKey: item.role_key,
      roleSort: item.role_sort,
      dataScope: item.data_scope ?? '1',
      menuCheckStrictly: item.menu_check_strictly ?? 1,
      deptCheckStrictly: item.dept_check_strictly ?? 1,
      status: item.status ?? '0',
      remark: item.remark,
      createTime: item.create_time?.toISOString().replace('T', ' ').substring(0, 19) ?? null,
    }

    // 查询角色关联的菜单ID
    const menuResult = await this.db
      .select({ menuId: sysRoleMenu.menu_id })
      .from(sysRoleMenu)
      .where(eq(sysRoleMenu.role_id, BigInt(id)))
    role.menuIds = menuResult.map((r) => Number(r.menuId))

    // 查询角色关联的部门ID
    const deptResult = await this.db
      .select({ deptId: sysRoleDept.dept_id })
      .from(sysRoleDept)
      .where(eq(sysRoleDept.role_id, BigInt(id)))
    role.deptIds = deptResult.map((r) => Number(r.deptId))

    return role
  }

  /** 检查角色名称是否唯一。 */
  async checkRoleNameUnique(roleName: string, id?: number): Promise<boolean> {
    const conditions: SQL[] = [eq(sysRole.role_name, roleName), eq(sysRole.del_flag, '0')]
    if (id) {
      conditions.push(sql`${sysRole.id} != ${BigInt(id)}`)
    }
    const result = await this.db.select().from(sysRole).where(and(...conditions)).limit(1)
    return result.length === 0
  }

  /** 检查角色权限字符是否唯一。 */
  async checkRoleKeyUnique(roleKey: string, id?: number): Promise<boolean> {
    const conditions: SQL[] = [eq(sysRole.role_key, roleKey), eq(sysRole.del_flag, '0')]
    if (id) {
      conditions.push(sql`${sysRole.id} != ${BigInt(id)}`)
    }
    const result = await this.db.select().from(sysRole).where(and(...conditions)).limit(1)
    return result.length === 0
  }

  /** 新增角色。 */
  async addRole(params: RoleCreateParam, userId: number): Promise<boolean> {
    const now = new Date()
    const mysqlDate = now.toISOString().slice(0, 19).replace('T', ' ')
    const id = IdGeneratorUtil.nextLongId(this.envName)

    const result = await this.db.execute(sql`
      INSERT INTO sys_role (id, role_name, role_key, role_sort, data_scope, menu_check_strictly, dept_check_strictly, status, remark, create_by, create_time, update_by, update_time)
      VALUES (${id}, ${params.roleName}, ${params.roleKey}, ${params.roleSort}, ${params.dataScope ?? '1'}, ${params.menuCheckStrictly ?? 1}, ${params.deptCheckStrictly ?? 1}, ${params.status ?? '0'}, ${params.remark ?? null}, ${BigInt(userId)}, ${mysqlDate}, ${BigInt(userId)}, ${mysqlDate})
    `)

    if (result[0].affectedRows > 0) {
      // 插入角色菜单关联
      if (params.menuIds && params.menuIds.length > 0) {
        await this.insertRoleMenus(Number(id), params.menuIds)
      }
      // 插入角色部门关联
      if (params.deptIds && params.deptIds.length > 0) {
        await this.insertRoleDepts(Number(id), params.deptIds)
      }
      return true
    }
    return false
  }

  /** 更新角色。 */
  async updateRole(params: RoleUpdateParam, userId: number): Promise<boolean> {
    const now = new Date()
    const mysqlDate = now.toISOString().slice(0, 19).replace('T', ' ')

    const result = await this.db
      .update(sysRole)
      .set({
        role_name: params.roleName,
        role_key: params.roleKey,
        role_sort: params.roleSort,
        data_scope: params.dataScope ?? '1',
        menu_check_strictly: params.menuCheckStrictly ?? 1,
        dept_check_strictly: params.deptCheckStrictly ?? 1,
        status: params.status ?? '0',
        remark: params.remark ?? null,
        update_by: BigInt(userId),
        update_time: new Date(mysqlDate),
      })
      .where(eq(sysRole.id, BigInt(params.id)))

    if (result[0].affectedRows > 0) {
      // 删除旧的菜单关联，插入新的
      await this.db.delete(sysRoleMenu).where(eq(sysRoleMenu.role_id, BigInt(params.id)))
      if (params.menuIds && params.menuIds.length > 0) {
        await this.insertRoleMenus(params.id, params.menuIds)
      }
      // 删除旧的部门关联，插入新的
      await this.db.delete(sysRoleDept).where(eq(sysRoleDept.role_id, BigInt(params.id)))
      if (params.deptIds && params.deptIds.length > 0) {
        await this.insertRoleDepts(params.id, params.deptIds)
      }
      return true
    }
    return false
  }

  /** 插入角色菜单关联。 */
  private async insertRoleMenus(roleId: number, menuIds: number[]): Promise<void> {
    for (const menuId of menuIds) {
      await this.db.execute(sql`
        INSERT INTO sys_role_menu (role_id, menu_id) VALUES (${BigInt(roleId)}, ${BigInt(menuId)})
      `)
    }
  }

  /** 插入角色部门关联。 */
  private async insertRoleDepts(roleId: number, deptIds: number[]): Promise<void> {
    for (const deptId of deptIds) {
      await this.db.execute(sql`
        INSERT INTO sys_role_dept (role_id, dept_id) VALUES (${BigInt(roleId)}, ${BigInt(deptId)})
      `)
    }
  }

  /** 删除角色。 */
  async deleteRoles(ids: number[]): Promise<boolean> {
    if (ids.length === 0) return false
    // 逻辑删除
    const now = new Date()
    const mysqlDate = now.toISOString().slice(0, 19).replace('T', ' ')
    const result = await this.db
      .update(sysRole)
      .set({ del_flag: '2', update_time: new Date(mysqlDate) })
      .where(inArray(sysRole.id, ids.map(BigInt)))
    return result[0].affectedRows > 0
  }

  /** 更新角色状态。 */
  async updateRoleStatus(id: number, status: string, userId: number): Promise<boolean> {
    const now = new Date()
    const mysqlDate = now.toISOString().slice(0, 19).replace('T', ' ')

    const result = await this.db
      .update(sysRole)
      .set({
        status,
        update_by: BigInt(userId),
        update_time: new Date(mysqlDate),
      })
      .where(eq(sysRole.id, BigInt(id)))
    return result[0].affectedRows > 0
  }

  /** 更新角色数据权限。 */
  async updateDataScope(params: { id: number; dataScope: string; deptIds?: number[] }, userId: number): Promise<boolean> {
    const now = new Date()
    const mysqlDate = now.toISOString().slice(0, 19).replace('T', ' ')

    const result = await this.db
      .update(sysRole)
      .set({
        data_scope: params.dataScope,
        update_by: BigInt(userId),
        update_time: new Date(mysqlDate),
      })
      .where(eq(sysRole.id, BigInt(params.id)))

    if (result[0].affectedRows > 0) {
      // 删除旧的部门关联，插入新的
      await this.db.delete(sysRoleDept).where(eq(sysRoleDept.role_id, BigInt(params.id)))
      if (params.deptIds && params.deptIds.length > 0) {
        await this.insertRoleDepts(params.id, params.deptIds)
      }
      return true
    }
    return false
  }

  /** 查询角色关联的用户（已分配用户）。 */
  async getAllocatedUsers(roleId: number, params: { userName?: string; phonenumber?: string; pageNum?: number; pageSize?: number }): Promise<{ rows: any[]; total: number }> {
    const conditions: SQL[] = [
      eq(sysUserRole.role_id, BigInt(roleId)),
      eq(sysUser.del_flag, '0'),
    ]
    if (params.userName) {
      conditions.push(like(sysUser.user_name, `%${params.userName}%`))
    }
    if (params.phonenumber) {
      conditions.push(like(sysUser.phonenumber, `%${params.phonenumber}%`))
    }

    const countResult = await this.db
      .select({ count: sql<number>`count(*)` })
      .from(sysUserRole)
      .innerJoin(sysUser, eq(sysUser.id, sysUserRole.user_id))
      .where(and(...conditions))
    const total = Number(countResult[0]?.count ?? 0)

    const pageNum = params.pageNum ?? 1
    const pageSize = params.pageSize ?? 10
    const offset = (pageNum - 1) * pageSize

    const result = await this.db
      .select({
        userId: sysUser.id,
        userName: sysUser.user_name,
        nickName: sysUser.nick_name,
        phonenumber: sysUser.phonenumber,
        createTime: sysUser.create_time,
      })
      .from(sysUserRole)
      .innerJoin(sysUser, eq(sysUser.id, sysUserRole.user_id))
      .where(and(...conditions))
      .limit(pageSize)
      .offset(offset)

    const rows = result.map((item) => ({
      userId: Number(item.userId),
      userName: item.userName,
      nickName: item.nickName,
      phonenumber: item.phonenumber,
      createTime: item.createTime?.toISOString().replace('T', ' ').substring(0, 19) ?? null,
    }))

    return { rows, total }
  }

  /** 查询未分配角色的用户。 */
  async getUnallocatedUsers(roleId: number, params: { userName?: string; phonenumber?: string; pageNum?: number; pageSize?: number }): Promise<{ rows: any[]; total: number }> {
    const conditions: SQL[] = [eq(sysUser.del_flag, '0')]
    if (params.userName) {
      conditions.push(like(sysUser.user_name, `%${params.userName}%`))
    }
    if (params.phonenumber) {
      conditions.push(like(sysUser.phonenumber, `%${params.phonenumber}%`))
    }

    // 查询已分配该角色的用户ID
    const allocatedResult = await this.db
      .select({ userId: sysUserRole.user_id })
      .from(sysUserRole)
      .where(eq(sysUserRole.role_id, BigInt(roleId)))
    const allocatedUserIds = allocatedResult.map((r) => r.userId)

    if (allocatedUserIds.length > 0) {
      conditions.push(sql`${sysUser.id} NOT IN (${sql.join(allocatedUserIds.map(id => sql`${id}`), sql`, `)})`)
    }

    const countResult = await this.db
      .select({ count: sql<number>`count(*)` })
      .from(sysUser)
      .where(and(...conditions))
    const total = Number(countResult[0]?.count ?? 0)

    const pageNum = params.pageNum ?? 1
    const pageSize = params.pageSize ?? 10
    const offset = (pageNum - 1) * pageSize

    const result = await this.db
      .select({
        userId: sysUser.id,
        userName: sysUser.user_name,
        nickName: sysUser.nick_name,
        phonenumber: sysUser.phonenumber,
        createTime: sysUser.create_time,
      })
      .from(sysUser)
      .where(and(...conditions))
      .limit(pageSize)
      .offset(offset)

    const rows = result.map((item) => ({
      userId: Number(item.userId),
      userName: item.userName,
      nickName: item.nickName,
      phonenumber: item.phonenumber,
      createTime: item.createTime?.toISOString().replace('T', ' ').substring(0, 19) ?? null,
    }))

    return { rows, total }
  }

  /** 批量授权用户角色。 */
  async authUserSelectAll(roleId: number, userIds: number[]): Promise<boolean> {
    if (userIds.length === 0) return true
    for (const userId of userIds) {
      await this.db.execute(sql`
        INSERT INTO sys_user_role (user_id, role_id) VALUES (${BigInt(userId)}, ${BigInt(roleId)})
      `)
    }
    return true
  }

  /** 取消授权用户角色。 */
  async authUserCancel(userId: number, roleId: number): Promise<boolean> {
    const result = await this.db
      .delete(sysUserRole)
      .where(and(eq(sysUserRole.user_id, BigInt(userId)), eq(sysUserRole.role_id, BigInt(roleId))))
    return result[0].affectedRows >= 0
  }

  /** 批量取消授权用户角色。 */
  async authUserCancelAll(roleId: number, userIds: number[]): Promise<boolean> {
    if (userIds.length === 0) return true
    const result = await this.db
      .delete(sysUserRole)
      .where(and(eq(sysUserRole.role_id, BigInt(roleId)), inArray(sysUserRole.user_id, userIds.map(BigInt))))
    return result[0].affectedRows >= 0
  }

  /** 获取角色的部门树（数据权限）。 */
  async getRoleDeptTree(roleId: number): Promise<number[]> {
    const result = await this.db
      .select({ deptId: sysRoleDept.dept_id })
      .from(sysRoleDept)
      .where(eq(sysRoleDept.role_id, BigInt(roleId)))
    return result.map((r) => Number(r.deptId))
  }
}

// 需要导入 sysUser
import { sysUser } from '../user/model.ts'
