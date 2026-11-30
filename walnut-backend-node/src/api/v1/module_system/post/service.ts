import { and, eq, inArray, like, sql, type SQL } from 'drizzle-orm'
import type { MySql2Database } from 'drizzle-orm/mysql2'

import { getDatabase } from '../../../../core/database.ts'
import { ServiceException } from '../../../../core/exceptions.ts'
import { HttpStatus } from '../../../../common/enums.ts'
import { SystemConstants } from '../../../../common/constant.ts'
import { IdGeneratorUtil } from '../../../../core/snowflake.ts'
import { sysPost } from './model.ts'
import { sysDept } from '../dept/model.ts'
import { sysUserPost } from '../user/model.ts'

/** 岗位查询参数。 */
export interface PostQueryParam {
  deptId?: number
  belongDeptId?: number
  postCode?: string
  postCategory?: string
  postName?: string
  status?: string
  beginTime?: string
  endTime?: string
  pageNum?: number
  pageSize?: number
}

/** 岗位创建参数。 */
export interface PostCreateParam {
  deptId: number
  postCode: string
  postName: string
  postCategory?: string
  postSort: number
  status?: string
  remark?: string
}

/** 岗位更新参数。 */
export interface PostUpdateParam extends PostCreateParam {
  id: number
}

/** 岗位输出。 */
export interface PostOut {
  id: number
  deptId: number | null
  postCode: string | null
  postName: string | null
  postCategory: string | null
  postSort: number | null
  status: string | null
  remark: string | null
  createTime: string | null
  deptName?: string | null
}

export class PostService {
  private db: MySql2Database<Record<string, never>>

  constructor(private envName: string) {
    this.db = getDatabase(envName).db
  }

  /** 查询部门及其所有子部门ID。 */
  private async deptAndChildIds(deptId: number): Promise<number[]> {
    const result = await this.db
      .select({ id: sysDept.id })
      .from(sysDept)
      .where(
        and(
          eq(sysDept.del_flag, SystemConstants.NORMAL),
          sql`FIND_IN_SET(${deptId}, ${sysDept.ancestors})`
        )
      )
    return [deptId, ...result.map((r) => Number(r.id))]
  }

  /** 批量查询部门名。 */
  private async deptNameMap(deptIds: number[]): Promise<Map<number, string>> {
    if (deptIds.length === 0) return new Map()
    const result = await this.db
      .select({ id: sysDept.id, deptName: sysDept.dept_name })
      .from(sysDept)
      .where(and(inArray(sysDept.id, deptIds.map(BigInt)), eq(sysDept.del_flag, SystemConstants.NORMAL)))
    const map = new Map<number, string>()
    for (const row of result) {
      map.set(Number(row.id), row.deptName ?? '')
    }
    return map
  }

  /** 构建查询条件。 */
  private buildConditions(params: PostQueryParam): SQL[] {
    const conditions: SQL[] = []
    if (params.postCode) {
      conditions.push(like(sysPost.post_code, `%${params.postCode}%`))
    }
    if (params.postCategory) {
      conditions.push(like(sysPost.post_category, `%${params.postCategory}%`))
    }
    if (params.postName) {
      conditions.push(like(sysPost.post_name, `%${params.postName}%`))
    }
    if (params.status) {
      conditions.push(eq(sysPost.status, params.status))
    }
    if (params.beginTime && params.endTime) {
      conditions.push(sql`${sysPost.create_time} BETWEEN ${params.beginTime} AND ${params.endTime}`)
    }
    return conditions
  }

  /** 分页查询岗位列表。 */
  async pageList(params: PostQueryParam): Promise<{ rows: PostOut[]; total: number }> {
    const conditions = this.buildConditions(params)

    // 处理部门过滤
    if (params.deptId) {
      conditions.push(eq(sysPost.dept_id, BigInt(params.deptId)))
    } else if (params.belongDeptId) {
      const deptIds = await this.deptAndChildIds(params.belongDeptId)
      conditions.push(inArray(sysPost.dept_id, deptIds.map(BigInt)))
    }

    const whereClause = conditions.length > 0 ? and(...conditions) : undefined

    // 查询总数
    const countResult = await this.db
      .select({ count: sql<number>`count(*)` })
      .from(sysPost)
      .where(whereClause)
    const total = Number(countResult[0]?.count ?? 0)

    // 分页查询
    const pageNum = params.pageNum ?? 1
    const pageSize = params.pageSize ?? 10
    const offset = (pageNum - 1) * pageSize

    const result = await this.db
      .select()
      .from(sysPost)
      .where(whereClause)
      .orderBy(sysPost.post_sort)
      .limit(pageSize)
      .offset(offset)

    // 回填部门名
    const deptIds = [...new Set(result.map((r) => Number(r.dept_id)).filter((id) => id > 0))]
    const deptNames = await this.deptNameMap(deptIds)

    const rows: PostOut[] = result.map((post) => ({
      id: Number(post.id),
      deptId: post.dept_id ? Number(post.dept_id) : null,
      postCode: post.post_code,
      postName: post.post_name,
      postCategory: post.post_category,
      postSort: post.post_sort,
      status: post.status,
      remark: post.remark,
      createTime: post.create_time?.toISOString().replace('T', ' ').substring(0, 19) ?? null,
      deptName: post.dept_id ? deptNames.get(Number(post.dept_id)) ?? null : null,
    }))

    return { rows, total }
  }

  /** 根据ID获取岗位。 */
  async getById(id: number): Promise<PostOut | null> {
    const result = await this.db
      .select()
      .from(sysPost)
      .where(eq(sysPost.id, BigInt(id)))
      .limit(1)

    if (result.length === 0) return null

    const post = result[0]!
    let deptName: string | null = null
    if (post.dept_id) {
      const deptResult = await this.db
        .select({ deptName: sysDept.dept_name })
        .from(sysDept)
        .where(eq(sysDept.id, post.dept_id))
        .limit(1)
      deptName = deptResult[0]?.deptName ?? null
    }

    return {
      id: Number(post.id),
      deptId: post.dept_id ? Number(post.dept_id) : null,
      postCode: post.post_code,
      postName: post.post_name,
      postCategory: post.post_category,
      postSort: post.post_sort,
      status: post.status,
      remark: post.remark,
      createTime: post.create_time?.toISOString().replace('T', ' ').substring(0, 19) ?? null,
      deptName,
    }
  }

  /** 检查岗位名称是否唯一。 */
  async checkPostNameUnique(postName: string, deptId: number, id?: number): Promise<boolean> {
    const conditions = [eq(sysPost.post_name, postName), eq(sysPost.dept_id, BigInt(deptId))]
    if (id) {
      conditions.push(sql`${sysPost.id} != ${BigInt(id)}`)
    }
    const result = await this.db.select().from(sysPost).where(and(...conditions)).limit(1)
    return result.length === 0
  }

  /** 检查岗位编码是否唯一。 */
  async checkPostCodeUnique(postCode: string, deptId: number, id?: number): Promise<boolean> {
    const conditions = [eq(sysPost.post_code, postCode), eq(sysPost.dept_id, BigInt(deptId))]
    if (id) {
      conditions.push(sql`${sysPost.id} != ${BigInt(id)}`)
    }
    const result = await this.db.select().from(sysPost).where(and(...conditions)).limit(1)
    return result.length === 0
  }

  /** 新增岗位。 */
  async addPost(params: PostCreateParam, userId: number): Promise<boolean> {
    const now = new Date()
    const id = IdGeneratorUtil.nextLongId(this.envName)
    const result = await this.db.execute(sql`
      INSERT INTO sys_post (id, dept_id, post_code, post_name, post_sort, post_category, status, remark, create_by, create_time, update_by, update_time)
      VALUES (${id}, ${BigInt(params.deptId)}, ${params.postCode}, ${params.postName}, ${params.postSort}, ${params.postCategory ?? null}, ${params.status ?? '0'}, ${params.remark ?? null}, ${BigInt(userId)}, ${now}, ${BigInt(userId)}, ${now})
    `)
    return result[0].affectedRows > 0
  }

  /** 更新岗位。 */
  async updatePost(params: PostUpdateParam, userId: number): Promise<boolean> {
    const result = await this.db
      .update(sysPost)
      .set({
        post_code: params.postCode,
        post_name: params.postName,
        post_sort: params.postSort,
        dept_id: BigInt(params.deptId),
        post_category: params.postCategory ?? null,
        status: params.status ?? '0',
        remark: params.remark ?? null,
        update_by: BigInt(userId),
        update_time: new Date(),
      })
      .where(eq(sysPost.id, BigInt(params.id)))
    return result[0].affectedRows > 0
  }

  /** 删除岗位。 */
  async deletePosts(ids: number[]): Promise<boolean> {
    if (ids.length === 0) return false
    const result = await this.db.delete(sysPost).where(inArray(sysPost.id, ids.map(BigInt)))
    return result[0].affectedRows > 0
  }

  /** 检查岗位下是否有用户。 */
  async countUserPost(postId: number): Promise<number> {
    const result = await this.db
      .select({ count: sql<number>`count(*)` })
      .from(sysUserPost)
      .where(eq(sysUserPost.post_id, BigInt(postId)))
    return Number(result[0]?.count ?? 0)
  }
}
