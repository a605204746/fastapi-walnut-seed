import { eq, and, like, inArray, sql, type SQL } from 'drizzle-orm'
import type { MySql2Database } from 'drizzle-orm/mysql2'

import { getDatabase } from '../../../../core/database.ts'
import { sysOperLog, sysLogininfor } from './model.ts'

/** 操作日志查询参数。 */
export interface OperLogQueryParam {
  title?: string
  operName?: string
  businessType?: number
  status?: number
  beginTime?: string
  endTime?: string
  pageNum?: number
  pageSize?: number
}

/** 操作日志输出。 */
export interface OperLogOut {
  id: number
  title: string
  businessType: number
  method: string
  requestMethod: string
  operatorType: number
  operName: string
  deptName: string | null
  operUrl: string
  operIp: string
  operLocation: string | null
  operParam: string | null
  jsonResult: string | null
  status: number
  errorMsg: string | null
  operTime: string | null
  costTime: number
}

/** 登录日志查询参数。 */
export interface LogininforQueryParam {
  userName?: string
  ipaddr?: string
  status?: string
  beginTime?: string
  endTime?: string
  pageNum?: number
  pageSize?: number
}

/** 登录日志输出。 */
export interface LogininforOut {
  id: number
  userName: string
  ipaddr: string | null
  loginLocation: string | null
  browser: string | null
  os: string | null
  status: string
  msg: string | null
  loginTime: string | null
}

export class MonitorService {
  private db: MySql2Database<Record<string, never>>

  constructor(private envName: string) {
    this.db = getDatabase(envName).db
  }

  // ==================== 操作日志 ====================

  /** 构建操作日志查询条件。 */
  private buildOperLogConditions(params: OperLogQueryParam): SQL[] {
    const conditions: SQL[] = []
    if (params.title) {
      conditions.push(like(sysOperLog.title, `%${params.title}%`))
    }
    if (params.operName) {
      conditions.push(like(sysOperLog.oper_name, `%${params.operName}%`))
    }
    if (params.businessType !== undefined) {
      conditions.push(eq(sysOperLog.business_type, params.businessType))
    }
    if (params.status !== undefined) {
      conditions.push(eq(sysOperLog.status, params.status))
    }
    if (params.beginTime && params.endTime) {
      conditions.push(sql`${sysOperLog.oper_time} BETWEEN ${params.beginTime} AND ${params.endTime}`)
    }
    return conditions
  }

  /** 分页查询操作日志列表。 */
  async pageOperLogs(params: OperLogQueryParam): Promise<{ rows: OperLogOut[]; total: number }> {
    const conditions = this.buildOperLogConditions(params)
    const whereClause = conditions.length > 0 ? and(...conditions) : undefined

    const countResult = await this.db
      .select({ count: sql<number>`count(*)` })
      .from(sysOperLog)
      .where(whereClause)
    const total = Number(countResult[0]?.count ?? 0)

    const pageNum = params.pageNum ?? 1
    const pageSize = params.pageSize ?? 10
    const offset = (pageNum - 1) * pageSize

    const result = await this.db
      .select()
      .from(sysOperLog)
      .where(whereClause)
      .orderBy(sysOperLog.id)
      .limit(pageSize)
      .offset(offset)

    const rows: OperLogOut[] = result.map((item) => ({
      id: Number(item.id),
      title: item.title ?? '',
      businessType: item.business_type ?? 0,
      method: item.method ?? '',
      requestMethod: item.request_method ?? '',
      operatorType: item.operator_type ?? 0,
      operName: item.oper_name ?? '',
      deptName: item.dept_name,
      operUrl: item.oper_url ?? '',
      operIp: item.oper_ip ?? '',
      operLocation: item.oper_location,
      operParam: item.oper_param,
      jsonResult: item.json_result,
      status: item.status ?? 0,
      errorMsg: item.error_msg,
      operTime: item.oper_time?.toISOString().replace('T', ' ').substring(0, 19) ?? null,
      costTime: Number(item.cost_time ?? 0),
    }))

    return { rows, total }
  }

  /** 清空操作日志。 */
  async cleanOperLog(): Promise<boolean> {
    const result = await this.db.delete(sysOperLog)
    return result[0].affectedRows >= 0
  }

  /** 删除操作日志。 */
  async deleteOperLogs(ids: number[]): Promise<boolean> {
    if (ids.length === 0) return false
    const result = await this.db.delete(sysOperLog).where(inArray(sysOperLog.id, ids.map(BigInt)))
    return result[0].affectedRows > 0
  }

  // ==================== 登录日志 ====================

  /** 构建登录日志查询条件。 */
  private buildLogininforConditions(params: LogininforQueryParam): SQL[] {
    const conditions: SQL[] = []
    if (params.userName) {
      conditions.push(like(sysLogininfor.user_name, `%${params.userName}%`))
    }
    if (params.ipaddr) {
      conditions.push(like(sysLogininfor.ipaddr, `%${params.ipaddr}%`))
    }
    if (params.status) {
      conditions.push(eq(sysLogininfor.status, params.status))
    }
    if (params.beginTime && params.endTime) {
      conditions.push(sql`${sysLogininfor.login_time} BETWEEN ${params.beginTime} AND ${params.endTime}`)
    }
    return conditions
  }

  /** 分页查询登录日志列表。 */
  async pageLogininfors(params: LogininforQueryParam): Promise<{ rows: LogininforOut[]; total: number }> {
    const conditions = this.buildLogininforConditions(params)
    const whereClause = conditions.length > 0 ? and(...conditions) : undefined

    const countResult = await this.db
      .select({ count: sql<number>`count(*)` })
      .from(sysLogininfor)
      .where(whereClause)
    const total = Number(countResult[0]?.count ?? 0)

    const pageNum = params.pageNum ?? 1
    const pageSize = params.pageSize ?? 10
    const offset = (pageNum - 1) * pageSize

    const result = await this.db
      .select()
      .from(sysLogininfor)
      .where(whereClause)
      .orderBy(sysLogininfor.id)
      .limit(pageSize)
      .offset(offset)

    const rows: LogininforOut[] = result.map((item) => ({
      id: Number(item.id),
      userName: item.user_name ?? '',
      ipaddr: item.ipaddr,
      loginLocation: item.login_location,
      browser: item.browser,
      os: item.os,
      status: item.status ?? '0',
      msg: item.msg,
      loginTime: item.login_time?.toISOString().replace('T', ' ').substring(0, 19) ?? null,
    }))

    return { rows, total }
  }

  /** 清空登录日志。 */
  async cleanLogininfor(): Promise<boolean> {
    const result = await this.db.delete(sysLogininfor)
    return result[0].affectedRows >= 0
  }

  /** 删除登录日志。 */
  async deleteLogininfors(ids: number[]): Promise<boolean> {
    if (ids.length === 0) return false
    const result = await this.db.delete(sysLogininfor).where(inArray(sysLogininfor.id, ids.map(BigInt)))
    return result[0].affectedRows > 0
  }

  /** 解锁用户。 */
  async unlockUser(userName: string): Promise<boolean> {
    // TODO: 实现解锁用户逻辑（清除 Redis 中的锁定记录）
    return true
  }
}
