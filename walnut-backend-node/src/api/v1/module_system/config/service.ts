import { eq, and, like, inArray, sql, type SQL } from 'drizzle-orm'
import type { MySql2Database } from 'drizzle-orm/mysql2'

import { getDatabase } from '../../../../core/database.ts'
import { ServiceException } from '../../../../core/exceptions.ts'
import { HttpStatus } from '../../../../common/enums.ts'
import { SystemConstants } from '../../../../common/constant.ts'
import { IdGeneratorUtil } from '../../../../core/snowflake.ts'
import { sysConfig } from './model.ts'

/** 配置查询参数。 */
export interface ConfigQueryParam {
  configName?: string
  configKey?: string
  configType?: string
  beginTime?: string
  endTime?: string
  pageNum?: number
  pageSize?: number
}

/** 配置创建参数。 */
export interface ConfigCreateParam {
  configName: string
  configKey: string
  configValue: string
  configType?: string
  remark?: string
}

/** 配置更新参数。 */
export interface ConfigUpdateParam extends ConfigCreateParam {
  id: number
}

/** 配置输出。 */
export interface ConfigOut {
  id: number
  configName: string
  configKey: string
  configValue: string
  configType: string
  remark: string | null
  createTime: string | null
}

export class ConfigService {
  private db: MySql2Database<Record<string, never>>

  constructor(private envName: string) {
    this.db = getDatabase(envName).db
  }

  /** 构建查询条件。 */
  private buildConditions(params: ConfigQueryParam): SQL[] {
    const conditions: SQL[] = []
    if (params.configName) {
      conditions.push(like(sysConfig.config_name, `%${params.configName}%`))
    }
    if (params.configKey) {
      conditions.push(like(sysConfig.config_key, `%${params.configKey}%`))
    }
    if (params.configType) {
      conditions.push(eq(sysConfig.config_type, params.configType))
    }
    if (params.beginTime && params.endTime) {
      conditions.push(sql`${sysConfig.create_time} BETWEEN ${params.beginTime} AND ${params.endTime}`)
    }
    return conditions
  }

  /** 分页查询配置列表。 */
  async pageConfigs(params: ConfigQueryParam): Promise<{ rows: ConfigOut[]; total: number }> {
    const conditions = this.buildConditions(params)
    const whereClause = conditions.length > 0 ? and(...conditions) : undefined

    // 查询总数
    const countResult = await this.db
      .select({ count: sql<number>`count(*)` })
      .from(sysConfig)
      .where(whereClause)
    const total = Number(countResult[0]?.count ?? 0)

    // 分页查询
    const pageNum = params.pageNum ?? 1
    const pageSize = params.pageSize ?? 10
    const offset = (pageNum - 1) * pageSize

    const result = await this.db
      .select()
      .from(sysConfig)
      .where(whereClause)
      .orderBy(sysConfig.id)
      .limit(pageSize)
      .offset(offset)

    const rows: ConfigOut[] = result.map((item) => ({
      id: Number(item.id),
      configName: item.config_name,
      configKey: item.config_key,
      configValue: item.config_value,
      configType: item.config_type ?? 'N',
      remark: item.remark,
      createTime: item.create_time?.toISOString().replace('T', ' ').substring(0, 19) ?? null,
    }))

    return { rows, total }
  }

  /** 根据ID获取配置。 */
  async getConfigById(id: number): Promise<ConfigOut | null> {
    const result = await this.db
      .select()
      .from(sysConfig)
      .where(eq(sysConfig.id, BigInt(id)))
      .limit(1)

    if (result.length === 0) return null

    const item = result[0]!
    return {
      id: Number(item.id),
      configName: item.config_name,
      configKey: item.config_key,
      configValue: item.config_value,
      configType: item.config_type ?? 'N',
      remark: item.remark,
      createTime: item.create_time?.toISOString().replace('T', ' ').substring(0, 19) ?? null,
    }
  }

  /** 根据配置键查询配置值。 */
  async getConfigValueByKey(configKey: string): Promise<string | null> {
    const result = await this.db
      .select({ configValue: sysConfig.config_value })
      .from(sysConfig)
      .where(eq(sysConfig.config_key, configKey))
      .limit(1)

    if (result.length === 0) return null
    return result[0]!.configValue
  }

  /** 检查配置名称是否唯一。 */
  async checkConfigNameUnique(configName: string, id?: number): Promise<boolean> {
    const conditions: SQL[] = [eq(sysConfig.config_name, configName)]
    if (id) {
      conditions.push(sql`${sysConfig.id} != ${BigInt(id)}`)
    }
    const result = await this.db.select().from(sysConfig).where(and(...conditions)).limit(1)
    return result.length === 0
  }

  /** 检查配置键名是否唯一。 */
  async checkConfigKeyUnique(configKey: string, id?: number): Promise<boolean> {
    const conditions: SQL[] = [eq(sysConfig.config_key, configKey)]
    if (id) {
      conditions.push(sql`${sysConfig.id} != ${BigInt(id)}`)
    }
    const result = await this.db.select().from(sysConfig).where(and(...conditions)).limit(1)
    return result.length === 0
  }

  /** 新增配置。 */
  async addConfig(params: ConfigCreateParam, userId: number): Promise<boolean> {
    const now = new Date()
    const mysqlDate = now.toISOString().slice(0, 19).replace('T', ' ')
    const id = IdGeneratorUtil.nextLongId(this.envName)

    const result = await this.db.execute(sql`
      INSERT INTO sys_config (id, config_name, config_key, config_value, config_type, remark, create_by, create_time, update_by, update_time)
      VALUES (${id}, ${params.configName}, ${params.configKey}, ${params.configValue}, ${params.configType ?? 'N'}, ${params.remark ?? null}, ${BigInt(userId)}, ${mysqlDate}, ${BigInt(userId)}, ${mysqlDate})
    `)
    return result[0].affectedRows > 0
  }

  /** 更新配置。 */
  async updateConfig(params: ConfigUpdateParam, userId: number): Promise<boolean> {
    const now = new Date()
    const mysqlDate = now.toISOString().slice(0, 19).replace('T', ' ')

    const result = await this.db
      .update(sysConfig)
      .set({
        config_name: params.configName,
        config_key: params.configKey,
        config_value: params.configValue,
        config_type: params.configType ?? 'N',
        remark: params.remark ?? null,
        update_by: BigInt(userId),
        update_time: new Date(mysqlDate),
      })
      .where(eq(sysConfig.id, BigInt(params.id)))
    return result[0].affectedRows > 0
  }

  /** 删除配置。 */
  async deleteConfigs(ids: number[]): Promise<boolean> {
    if (ids.length === 0) return false
    const result = await this.db.delete(sysConfig).where(inArray(sysConfig.id, ids.map(BigInt)))
    return result[0].affectedRows > 0
  }

  /** 刷新缓存（预留接口，当前直接返回成功）。 */
  async refreshCache(): Promise<boolean> {
    // TODO: 实现 Redis 缓存刷新逻辑
    return true
  }

  /** 根据配置键更新配置值。 */
  async updateConfigByKey(configKey: string, configValue: string, userId: number): Promise<boolean> {
    const now = new Date()
    const mysqlDate = now.toISOString().slice(0, 19).replace('T', ' ')

    const result = await this.db
      .update(sysConfig)
      .set({
        config_value: configValue,
        update_by: BigInt(userId),
        update_time: new Date(mysqlDate),
      })
      .where(eq(sysConfig.config_key, configKey))
    return result[0].affectedRows > 0
  }
}
