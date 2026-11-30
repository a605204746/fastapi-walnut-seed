import { eq, and, like, inArray, sql, type SQL } from 'drizzle-orm'
import type { MySql2Database } from 'drizzle-orm/mysql2'

import { getDatabase } from '../../../../core/database.ts'
import { IdGeneratorUtil } from '../../../../core/snowflake.ts'
import { sysClient } from './model.ts'

/** 客户端查询参数。 */
export interface ClientQueryParam {
  clientId?: string
  clientKey?: string
  status?: string
  pageNum?: number
  pageSize?: number
}

/** 客户端创建参数。 */
export interface ClientCreateParam {
  clientId: string
  clientKey: string
  clientSecret: string
  grantType: string
  deviceType: string
  activeTimeout?: number
  timeout?: number
  status?: string
}

/** 客户端更新参数。 */
export interface ClientUpdateParam extends ClientCreateParam {
  id: number
}

/** 客户端输出。 */
export interface ClientOut {
  id: number
  clientId: string
  clientKey: string
  clientSecret: string
  grantType: string
  deviceType: string
  activeTimeout: number | null
  timeout: number | null
  status: string
  createTime: string | null
}

export class ClientService {
  private db: MySql2Database<Record<string, never>>

  constructor(private envName: string) {
    this.db = getDatabase(envName).db
  }

  /** 构建查询条件。 */
  private buildConditions(params: ClientQueryParam): SQL[] {
    const conditions: SQL[] = []
    if (params.clientId) {
      conditions.push(like(sysClient.client_id, `%${params.clientId}%`))
    }
    if (params.clientKey) {
      conditions.push(like(sysClient.client_key, `%${params.clientKey}%`))
    }
    if (params.status) {
      conditions.push(eq(sysClient.status, params.status))
    }
    return conditions
  }

  /** 分页查询客户端列表。 */
  async pageClients(params: ClientQueryParam): Promise<{ rows: ClientOut[]; total: number }> {
    const conditions = this.buildConditions(params)
    const whereClause = conditions.length > 0 ? and(...conditions) : undefined

    const countResult = await this.db
      .select({ count: sql<number>`count(*)` })
      .from(sysClient)
      .where(whereClause)
    const total = Number(countResult[0]?.count ?? 0)

    const pageNum = params.pageNum ?? 1
    const pageSize = params.pageSize ?? 10
    const offset = (pageNum - 1) * pageSize

    const result = await this.db
      .select()
      .from(sysClient)
      .where(whereClause)
      .orderBy(sysClient.id)
      .limit(pageSize)
      .offset(offset)

    const rows: ClientOut[] = result.map((item) => ({
      id: Number(item.id),
      clientId: item.client_id,
      clientKey: item.client_key,
      clientSecret: item.client_secret,
      grantType: item.grant_type ?? '',
      deviceType: item.device_type ?? '',
      activeTimeout: item.active_timeout,
      timeout: item.timeout,
      status: item.status ?? '0',
      createTime: item.create_time?.toISOString().replace('T', ' ').substring(0, 19) ?? null,
    }))

    return { rows, total }
  }

  /** 根据ID获取客户端。 */
  async getClientById(id: number): Promise<ClientOut | null> {
    const result = await this.db
      .select()
      .from(sysClient)
      .where(eq(sysClient.id, BigInt(id)))
      .limit(1)

    if (result.length === 0) return null

    const item = result[0]!
    return {
      id: Number(item.id),
      clientId: item.client_id,
      clientKey: item.client_key,
      clientSecret: item.client_secret,
      grantType: item.grant_type ?? '',
      deviceType: item.device_type ?? '',
      activeTimeout: item.active_timeout,
      timeout: item.timeout,
      status: item.status ?? '0',
      createTime: item.create_time?.toISOString().replace('T', ' ').substring(0, 19) ?? null,
    }
  }

  /** 检查客户端ID是否唯一。 */
  async checkClientIdUnique(clientId: string, id?: number): Promise<boolean> {
    const conditions: SQL[] = [eq(sysClient.client_id, clientId)]
    if (id) {
      conditions.push(sql`${sysClient.id} != ${BigInt(id)}`)
    }
    const result = await this.db.select().from(sysClient).where(and(...conditions)).limit(1)
    return result.length === 0
  }

  /** 新增客户端。 */
  async addClient(params: ClientCreateParam, userId: number): Promise<boolean> {
    const now = new Date()
    const mysqlDate = now.toISOString().slice(0, 19).replace('T', ' ')
    const id = IdGeneratorUtil.nextLongId(this.envName)

    const result = await this.db.execute(sql`
      INSERT INTO sys_client (id, client_id, client_key, client_secret, grant_type, device_type, active_timeout, timeout, status, create_by, create_time, update_by, update_time)
      VALUES (${id}, ${params.clientId}, ${params.clientKey}, ${params.clientSecret}, ${params.grantType}, ${params.deviceType}, ${params.activeTimeout ?? null}, ${params.timeout ?? null}, ${params.status ?? '0'}, ${BigInt(userId)}, ${mysqlDate}, ${BigInt(userId)}, ${mysqlDate})
    `)
    return result[0].affectedRows > 0
  }

  /** 更新客户端。 */
  async updateClient(params: ClientUpdateParam, userId: number): Promise<boolean> {
    const now = new Date()
    const mysqlDate = now.toISOString().slice(0, 19).replace('T', ' ')

    const result = await this.db
      .update(sysClient)
      .set({
        client_id: params.clientId,
        client_key: params.clientKey,
        client_secret: params.clientSecret,
        grant_type: params.grantType,
        device_type: params.deviceType,
        active_timeout: params.activeTimeout ?? null,
        timeout: params.timeout ?? null,
        status: params.status ?? '0',
        update_by: BigInt(userId),
        update_time: new Date(mysqlDate),
      })
      .where(eq(sysClient.id, BigInt(params.id)))
    return result[0].affectedRows > 0
  }

  /** 删除客户端。 */
  async deleteClients(ids: number[]): Promise<boolean> {
    if (ids.length === 0) return false
    const result = await this.db.delete(sysClient).where(inArray(sysClient.id, ids.map(BigInt)))
    return result[0].affectedRows > 0
  }

  /** 更新客户端状态。 */
  async updateClientStatus(id: number, status: string, userId: number): Promise<boolean> {
    const now = new Date()
    const mysqlDate = now.toISOString().slice(0, 19).replace('T', ' ')

    const result = await this.db
      .update(sysClient)
      .set({
        status,
        update_by: BigInt(userId),
        update_time: new Date(mysqlDate),
      })
      .where(eq(sysClient.id, BigInt(id)))
    return result[0].affectedRows > 0
  }
}
