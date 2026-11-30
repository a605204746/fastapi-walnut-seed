import { eq, and, sql, type SQL } from 'drizzle-orm'
import type { MySql2Database } from 'drizzle-orm/mysql2'

import { getDatabase } from '../../../../core/database.ts'
import { sysSocial } from './model.ts'
import { sysUser } from '../user/model.ts'

/** 社交绑定查询参数。 */
export interface SocialQueryParam {
  userId?: number
  source?: string
  pageNum?: number
  pageSize?: number
}

/** 社交绑定输出。 */
export interface SocialOut {
  id: number
  userId: number
  source: string
  openId: string
  userName: string | null
  nickName: string | null
  email: string | null
  avatar: string | null
  createTime: string | null
}

export class SocialService {
  private db: MySql2Database<Record<string, never>>

  constructor(private envName: string) {
    this.db = getDatabase(envName).db
  }

  /** 分页查询社交绑定列表。 */
  async pageSocials(params: SocialQueryParam): Promise<{ rows: SocialOut[]; total: number }> {
    const conditions: SQL[] = []
    if (params.userId) {
      conditions.push(eq(sysSocial.user_id, BigInt(params.userId)))
    }
    if (params.source) {
      conditions.push(eq(sysSocial.source, params.source))
    }
    const whereClause = conditions.length > 0 ? and(...conditions) : undefined

    const countResult = await this.db
      .select({ count: sql<number>`count(*)` })
      .from(sysSocial)
      .where(whereClause)
    const total = Number(countResult[0]?.count ?? 0)

    const pageNum = params.pageNum ?? 1
    const pageSize = params.pageSize ?? 10
    const offset = (pageNum - 1) * pageSize

    const result = await this.db
      .select()
      .from(sysSocial)
      .where(whereClause)
      .orderBy(sysSocial.id)
      .limit(pageSize)
      .offset(offset)

    const rows: SocialOut[] = result.map((item) => ({
      id: Number(item.id),
      userId: Number(item.user_id),
      source: item.source,
      openId: item.open_id,
      userName: item.user_name,
      nickName: item.nick_name,
      email: item.email,
      avatar: item.avatar,
      createTime: item.create_time?.toISOString().replace('T', ' ').substring(0, 19) ?? null,
    }))

    return { rows, total }
  }

  /** 根据用户ID查询社交绑定。 */
  async getSocialsByUserId(userId: number): Promise<SocialOut[]> {
    const result = await this.db
      .select()
      .from(sysSocial)
      .where(eq(sysSocial.user_id, BigInt(userId)))
      .orderBy(sysSocial.id)

    return result.map((item) => ({
      id: Number(item.id),
      userId: Number(item.user_id),
      source: item.source,
      openId: item.open_id,
      userName: item.user_name,
      nickName: item.nick_name,
      email: item.email,
      avatar: item.avatar,
      createTime: item.create_time?.toISOString().replace('T', ' ').substring(0, 19) ?? null,
    }))
  }
}
