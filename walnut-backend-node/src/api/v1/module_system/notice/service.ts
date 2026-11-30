import { eq, and, like, inArray, sql, type SQL } from 'drizzle-orm'
import type { MySql2Database } from 'drizzle-orm/mysql2'

import { getDatabase } from '../../../../core/database.ts'
import { IdGeneratorUtil } from '../../../../core/snowflake.ts'
import { sysNotice } from './model.ts'

/** 公告查询参数。 */
export interface NoticeQueryParam {
  noticeTitle?: string
  noticeType?: string
  createBy?: string
  pageNum?: number
  pageSize?: number
}

/** 公告创建参数。 */
export interface NoticeCreateParam {
  noticeTitle: string
  noticeType: string
  noticeContent?: string
  status?: string
  remark?: string
}

/** 公告更新参数。 */
export interface NoticeUpdateParam extends NoticeCreateParam {
  id: number
}

/** 公告输出。 */
export interface NoticeOut {
  id: number
  noticeTitle: string
  noticeType: string
  noticeContent: string | null
  status: string
  remark: string | null
  createBy: number | null
  createTime: string | null
}

export class NoticeService {
  private db: MySql2Database<Record<string, never>>

  constructor(private envName: string) {
    this.db = getDatabase(envName).db
  }

  /** 构建查询条件。 */
  private buildConditions(params: NoticeQueryParam): SQL[] {
    const conditions: SQL[] = []
    if (params.noticeTitle) {
      conditions.push(like(sysNotice.notice_title, `%${params.noticeTitle}%`))
    }
    if (params.noticeType) {
      conditions.push(eq(sysNotice.notice_type, params.noticeType))
    }
    if (params.createBy) {
      conditions.push(like(sql`CAST(${sysNotice.create_by} AS CHAR)`, `%${params.createBy}%`))
    }
    return conditions
  }

  /** 分页查询公告列表。 */
  async pageNotices(params: NoticeQueryParam): Promise<{ rows: NoticeOut[]; total: number }> {
    const conditions = this.buildConditions(params)
    const whereClause = conditions.length > 0 ? and(...conditions) : undefined

    const countResult = await this.db
      .select({ count: sql<number>`count(*)` })
      .from(sysNotice)
      .where(whereClause)
    const total = Number(countResult[0]?.count ?? 0)

    const pageNum = params.pageNum ?? 1
    const pageSize = params.pageSize ?? 10
    const offset = (pageNum - 1) * pageSize

    const result = await this.db
      .select()
      .from(sysNotice)
      .where(whereClause)
      .orderBy(sysNotice.id)
      .limit(pageSize)
      .offset(offset)

    const rows: NoticeOut[] = result.map((item) => ({
      id: Number(item.id),
      noticeTitle: item.notice_title,
      noticeType: item.notice_type,
      noticeContent: item.notice_content,
      status: item.status ?? '0',
      remark: item.remark,
      createBy: item.create_by ? Number(item.create_by) : null,
      createTime: item.create_time?.toISOString().replace('T', ' ').substring(0, 19) ?? null,
    }))

    return { rows, total }
  }

  /** 根据ID获取公告。 */
  async getNoticeById(id: number): Promise<NoticeOut | null> {
    const result = await this.db
      .select()
      .from(sysNotice)
      .where(eq(sysNotice.id, BigInt(id)))
      .limit(1)

    if (result.length === 0) return null

    const item = result[0]!
    return {
      id: Number(item.id),
      noticeTitle: item.notice_title,
      noticeType: item.notice_type,
      noticeContent: item.notice_content,
      status: item.status ?? '0',
      remark: item.remark,
      createBy: item.create_by ? Number(item.create_by) : null,
      createTime: item.create_time?.toISOString().replace('T', ' ').substring(0, 19) ?? null,
    }
  }

  /** 新增公告。 */
  async addNotice(params: NoticeCreateParam, userId: number): Promise<boolean> {
    const now = new Date()
    const mysqlDate = now.toISOString().slice(0, 19).replace('T', ' ')
    const id = IdGeneratorUtil.nextLongId(this.envName)

    const result = await this.db.execute(sql`
      INSERT INTO sys_notice (id, notice_title, notice_type, notice_content, status, remark, create_by, create_time, update_by, update_time)
      VALUES (${id}, ${params.noticeTitle}, ${params.noticeType}, ${params.noticeContent ?? null}, ${params.status ?? '0'}, ${params.remark ?? null}, ${BigInt(userId)}, ${mysqlDate}, ${BigInt(userId)}, ${mysqlDate})
    `)
    return result[0].affectedRows > 0
  }

  /** 更新公告。 */
  async updateNotice(params: NoticeUpdateParam, userId: number): Promise<boolean> {
    const now = new Date()
    const mysqlDate = now.toISOString().slice(0, 19).replace('T', ' ')

    const result = await this.db
      .update(sysNotice)
      .set({
        notice_title: params.noticeTitle,
        notice_type: params.noticeType,
        notice_content: params.noticeContent ?? null,
        status: params.status ?? '0',
        remark: params.remark ?? null,
        update_by: BigInt(userId),
        update_time: new Date(mysqlDate),
      })
      .where(eq(sysNotice.id, BigInt(params.id)))
    return result[0].affectedRows > 0
  }

  /** 删除公告。 */
  async deleteNotices(ids: number[]): Promise<boolean> {
    if (ids.length === 0) return false
    const result = await this.db.delete(sysNotice).where(inArray(sysNotice.id, ids.map(BigInt)))
    return result[0].affectedRows > 0
  }
}
