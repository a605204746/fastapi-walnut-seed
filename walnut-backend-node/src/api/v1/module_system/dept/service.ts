import { eq, and, like, inArray, sql, type SQL } from 'drizzle-orm'
import type { MySql2Database } from 'drizzle-orm/mysql2'

import { getDatabase } from '../../../../core/database.ts'
import { ServiceException } from '../../../../core/exceptions.ts'
import { HttpStatus } from '../../../../common/enums.ts'
import { SystemConstants } from '../../../../common/constant.ts'
import { IdGeneratorUtil } from '../../../../core/snowflake.ts'
import { sysDept } from './model.ts'
import { sysUser } from '../user/model.ts'

/** 部门查询参数。 */
export interface DeptQueryParam {
  deptName?: string
  status?: string
  beginTime?: string
  endTime?: string
}

/** 部门创建参数。 */
export interface DeptCreateParam {
  parentId: number
  deptName: string
  orderNum: number
  leader?: number
  phone?: string
  email?: string
  deptCategory?: string
  status?: string
}

/** 部门更新参数。 */
export interface DeptUpdateParam extends DeptCreateParam {
  id: number
}

/** 部门输出。 */
export interface DeptOut {
  id: number
  parentId: number
  ancestors: string | null
  deptName: string | null
  orderNum: number | null
  leader: number | null
  phone: string | null
  email: string | null
  deptCategory: string | null
  status: string | null
  createTime: string | null
  children?: DeptOut[]
}

export class DeptService {
  private db: MySql2Database<Record<string, never>>

  constructor(private envName: string) {
    this.db = getDatabase(envName).db
  }

  /** 构建查询条件。 */
  private buildConditions(params: DeptQueryParam): SQL[] {
    const conditions: SQL[] = [eq(sysDept.del_flag, SystemConstants.NORMAL)]
    if (params.deptName) {
      conditions.push(like(sysDept.dept_name, `%${params.deptName}%`))
    }
    if (params.status) {
      conditions.push(eq(sysDept.status, params.status))
    }
    if (params.beginTime && params.endTime) {
      conditions.push(sql`${sysDept.create_time} BETWEEN ${params.beginTime} AND ${params.endTime}`)
    }
    return conditions
  }

  /** 查询部门列表（树形结构）。 */
  async listDepts(params: DeptQueryParam): Promise<DeptOut[]> {
    const conditions = this.buildConditions(params)
    const whereClause = conditions.length > 0 ? and(...conditions) : undefined

    const result = await this.db
      .select()
      .from(sysDept)
      .where(whereClause)
      .orderBy(sysDept.parent_id, sysDept.order_num)

    const depts = result.map((dept) => ({
      id: Number(dept.id),
      parentId: dept.parent_id ? Number(dept.parent_id) : 0,
      ancestors: dept.ancestors ?? '',
      deptName: dept.dept_name ?? '',
      orderNum: dept.order_num ?? 0,
      leader: dept.leader ? Number(dept.leader) : null,
      phone: dept.phone,
      email: dept.email,
      deptCategory: dept.dept_category,
      status: dept.status ?? '0',
      createTime: dept.create_time?.toISOString().replace('T', ' ').substring(0, 19) ?? null,
    }))

    return this.buildDeptTree(depts, 0)
  }

  /** 构建树形结构。 */
  private buildDeptTree(depts: DeptOut[], parentId: number): DeptOut[] {
    return depts
      .filter((dept) => dept.parentId === parentId)
      .map((dept) => {
        const children = this.buildDeptTree(depts, dept.id)
        if (children.length > 0) {
          dept.children = children
        }
        return dept
      })
  }

  /** 根据ID获取部门。 */
  async getById(id: number): Promise<DeptOut | null> {
    const result = await this.db
      .select()
      .from(sysDept)
      .where(and(eq(sysDept.id, BigInt(id)), eq(sysDept.del_flag, SystemConstants.NORMAL)))
      .limit(1)

    if (result.length === 0) return null

    const dept = result[0]!
    return {
      id: Number(dept.id),
      parentId: dept.parent_id ? Number(dept.parent_id) : 0,
      ancestors: dept.ancestors ?? '',
      deptName: dept.dept_name,
      orderNum: dept.order_num,
      leader: dept.leader ? Number(dept.leader) : null,
      phone: dept.phone,
      email: dept.email,
      deptCategory: dept.dept_category,
      status: dept.status ?? '0',
      createTime: dept.create_time?.toISOString().replace('T', ' ').substring(0, 19) ?? null,
    }
  }

  /** 查询部门树选择列表（排除指定ID及其子部门）。 */
  async listDeptsExclude(id?: number): Promise<DeptOut[]> {
    const conditions: SQL[] = [eq(sysDept.del_flag, SystemConstants.NORMAL)]
    
    if (id) {
      // 排除指定ID及其所有子部门
      const dept = await this.getById(id)
      if (dept) {
        conditions.push(sql`${sysDept.id} NOT IN (
          SELECT id FROM sys_dept WHERE id = ${BigInt(id)} OR FIND_IN_SET(${BigInt(id)}, ancestors)
        )`)
      }
    }

    const whereClause = and(...conditions)
    const result = await this.db
      .select()
      .from(sysDept)
      .where(whereClause)
      .orderBy(sysDept.parent_id, sysDept.order_num)

    const depts = result.map((dept) => ({
      id: Number(dept.id),
      parentId: dept.parent_id ? Number(dept.parent_id) : 0,
      ancestors: dept.ancestors ?? '',
      deptName: dept.dept_name ?? '',
      orderNum: dept.order_num ?? 0,
      leader: dept.leader ? Number(dept.leader) : null,
      phone: dept.phone,
      email: dept.email,
      deptCategory: dept.dept_category,
      status: dept.status ?? '0',
      createTime: dept.create_time?.toISOString().replace('T', ' ').substring(0, 19) ?? null,
    }))

    return this.buildDeptTree(depts, 0)
  }

  /** 检查部门名称是否唯一。 */
  async checkDeptNameUnique(deptName: string, parentId: number, id?: number): Promise<boolean> {
    const conditions: SQL[] = [
      eq(sysDept.dept_name, deptName),
      eq(sysDept.parent_id, BigInt(parentId)),
      eq(sysDept.del_flag, SystemConstants.NORMAL),
    ]
    if (id) {
      conditions.push(sql`${sysDept.id} != ${BigInt(id)}`)
    }
    const result = await this.db.select().from(sysDept).where(and(...conditions)).limit(1)
    return result.length === 0
  }

  /** 检查部门下是否有用户。 */
  async countUserInDept(deptId: number): Promise<number> {
    const result = await this.db
      .select({ count: sql<number>`count(*)` })
      .from(sysUser)
      .where(and(eq(sysUser.dept_id, BigInt(deptId)), eq(sysUser.del_flag, SystemConstants.NORMAL)))
    return Number(result[0]?.count ?? 0)
  }

  /** 检查部门下是否有子部门。 */
  async hasChildDept(deptId: number): Promise<boolean> {
    const result = await this.db
      .select({ count: sql<number>`count(*)` })
      .from(sysDept)
      .where(and(eq(sysDept.parent_id, BigInt(deptId)), eq(sysDept.del_flag, SystemConstants.NORMAL)))
    return (Number(result[0]?.count ?? 0)) > 0
  }

  /** 新增部门。 */
  async addDept(params: DeptCreateParam, userId: number): Promise<boolean> {
    const now = new Date()
    const id = IdGeneratorUtil.nextLongId(this.envName)
    
    // 获取父部门的 ancestors
    let ancestors = '0'
    if (params.parentId > 0) {
      const parent = await this.getById(params.parentId)
      if (parent) {
        ancestors = `${parent.ancestors},${params.parentId}`
      }
    }

    // 格式化日期为 MySQL 能识别的格式
    const mysqlDate = now.toISOString().slice(0, 19).replace('T', ' ')

    const result = await this.db.execute(sql`
      INSERT INTO sys_dept (id, parent_id, ancestors, dept_name, order_num, leader, phone, email, dept_category, status, del_flag, create_by, create_time, update_by, update_time)
      VALUES (${id}, ${BigInt(params.parentId)}, ${ancestors}, ${params.deptName}, ${params.orderNum}, ${params.leader ? BigInt(params.leader) : null}, ${params.phone ?? null}, ${params.email ?? null}, ${params.deptCategory ?? null}, ${params.status ?? '0'}, '0', ${BigInt(userId)}, ${mysqlDate}, ${BigInt(userId)}, ${mysqlDate})
    `)
    return result[0].affectedRows > 0
  }

  /** 更新部门。 */
  async updateDept(params: DeptUpdateParam, userId: number): Promise<boolean> {
    const now = new Date()
    
    // 获取父部门的 ancestors
    let ancestors = '0'
    if (params.parentId > 0) {
      const parent = await this.getById(params.parentId)
      if (parent) {
        ancestors = `${parent.ancestors},${params.parentId}`
      }
    }

    // 格式化日期为 MySQL 能识别的格式
    const mysqlDate = now.toISOString().slice(0, 19).replace('T', ' ')

    const result = await this.db
      .update(sysDept)
      .set({
        parent_id: BigInt(params.parentId),
        ancestors,
        dept_name: params.deptName,
        order_num: params.orderNum,
        leader: params.leader ? BigInt(params.leader) : null,
        phone: params.phone ?? null,
        email: params.email ?? null,
        dept_category: params.deptCategory ?? null,
        status: params.status ?? '0',
        update_by: BigInt(userId),
        update_time: new Date(mysqlDate),
      })
      .where(eq(sysDept.id, BigInt(params.id)))
    return result[0].affectedRows > 0
  }

  /** 删除部门（逻辑删除）。 */
  async deleteDept(id: number): Promise<boolean> {
    const result = await this.db
      .update(sysDept)
      .set({
        del_flag: '2',
        update_time: new Date(),
      })
      .where(eq(sysDept.id, BigInt(id)))
    return result[0].affectedRows > 0
  }
}
