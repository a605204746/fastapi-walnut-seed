import { and, eq, like, inArray, sql, type SQL } from 'drizzle-orm'
import type { MySql2Database } from 'drizzle-orm/mysql2'

import { getDatabase } from '../../../../core/database.ts'
import { ServiceException } from '../../../../core/exceptions.ts'
import { HttpStatus } from '../../../../common/enums.ts'
import { SystemConstants } from '../../../../common/constant.ts'
import { IdGeneratorUtil } from '../../../../core/snowflake.ts'
import { sysDictType, sysDictData } from './model.ts'

/** 字典类型查询参数。 */
export interface DictTypeQueryParam {
  dictName?: string
  dictType?: string
  beginTime?: string
  endTime?: string
  pageNum?: number
  pageSize?: number
}

/** 字典类型创建参数。 */
export interface DictTypeCreateParam {
  dictName: string
  dictType: string
  remark?: string
}

/** 字典类型更新参数。 */
export interface DictTypeUpdateParam extends DictTypeCreateParam {
  id: number
}

/** 字典类型输出。 */
export interface DictTypeOut {
  id: number
  dictName: string
  dictType: string
  remark: string | null
  createTime: string | null
}

/** 字典数据查询参数。 */
export interface DictDataQueryParam {
  dictType?: string
  dictLabel?: string
  pageNum?: number
  pageSize?: number
}

/** 字典数据创建参数。 */
export interface DictDataCreateParam {
  dictType: string
  dictLabel: string
  dictValue: string
  dictSort?: number
  cssClass?: string
  listClass?: string
  isDefault?: string
  remark?: string
}

/** 字典数据更新参数。 */
export interface DictDataUpdateParam extends DictDataCreateParam {
  id: number
}

/** 字典数据输出。 */
export interface DictDataOut {
  id: number
  dictType: string
  dictLabel: string
  dictValue: string
  dictSort: number | null
  cssClass: string | null
  listClass: string | null
  isDefault: string
  remark: string | null
  createTime: string | null
}

export class DictService {
  private db: MySql2Database<Record<string, never>>

  constructor(private envName: string) {
    this.db = getDatabase(envName).db
  }

  // ==================== 字典类型 ====================

  /** 构建字典类型查询条件。 */
  private buildDictTypeConditions(params: DictTypeQueryParam): SQL[] {
    const conditions: SQL[] = []
    if (params.dictName) {
      conditions.push(like(sysDictType.dict_name, `%${params.dictName}%`))
    }
    if (params.dictType) {
      conditions.push(like(sysDictType.dict_type, `%${params.dictType}%`))
    }
    if (params.beginTime && params.endTime) {
      conditions.push(sql`${sysDictType.create_time} BETWEEN ${params.beginTime} AND ${params.endTime}`)
    }
    return conditions
  }

  /** 分页查询字典类型列表。 */
  async pageDictTypes(params: DictTypeQueryParam): Promise<{ rows: DictTypeOut[]; total: number }> {
    const conditions = this.buildDictTypeConditions(params)
    const whereClause = conditions.length > 0 ? and(...conditions) : undefined

    // 查询总数
    const countResult = await this.db
      .select({ count: sql<number>`count(*)` })
      .from(sysDictType)
      .where(whereClause)
    const total = Number(countResult[0]?.count ?? 0)

    // 分页查询
    const pageNum = params.pageNum ?? 1
    const pageSize = params.pageSize ?? 10
    const offset = (pageNum - 1) * pageSize

    const result = await this.db
      .select()
      .from(sysDictType)
      .where(whereClause)
      .orderBy(sysDictType.id)
      .limit(pageSize)
      .offset(offset)

    const rows: DictTypeOut[] = result.map((item) => ({
      id: Number(item.id),
      dictName: item.dict_name,
      dictType: item.dict_type,
      remark: item.remark,
      createTime: item.create_time?.toISOString().replace('T', ' ').substring(0, 19) ?? null,
    }))

    return { rows, total }
  }

  /** 根据ID获取字典类型。 */
  async getDictTypeById(id: number): Promise<DictTypeOut | null> {
    const result = await this.db
      .select()
      .from(sysDictType)
      .where(eq(sysDictType.id, BigInt(id)))
      .limit(1)

    if (result.length === 0) return null

    const item = result[0]!
    return {
      id: Number(item.id),
      dictName: item.dict_name,
      dictType: item.dict_type,
      remark: item.remark,
      createTime: item.create_time?.toISOString().replace('T', ' ').substring(0, 19) ?? null,
    }
  }

  /** 检查字典类型名称是否唯一。 */
  async checkDictTypeNameUnique(dictName: string, id?: number): Promise<boolean> {
    const conditions: SQL[] = [eq(sysDictType.dict_name, dictName)]
    if (id) {
      conditions.push(sql`${sysDictType.id} != ${BigInt(id)}`)
    }
    const result = await this.db.select().from(sysDictType).where(and(...conditions)).limit(1)
    return result.length === 0
  }

  /** 检查字典类型是否唯一。 */
  async checkDictTypeUnique(dictType: string, id?: number): Promise<boolean> {
    const conditions: SQL[] = [eq(sysDictType.dict_type, dictType)]
    if (id) {
      conditions.push(sql`${sysDictType.id} != ${BigInt(id)}`)
    }
    const result = await this.db.select().from(sysDictType).where(and(...conditions)).limit(1)
    return result.length === 0
  }

  /** 新增字典类型。 */
  async addDictType(params: DictTypeCreateParam, userId: number): Promise<boolean> {
    const now = new Date()
    const mysqlDate = now.toISOString().slice(0, 19).replace('T', ' ')
    const id = IdGeneratorUtil.nextLongId(this.envName)

    const result = await this.db.execute(sql`
      INSERT INTO sys_dict_type (id, dict_name, dict_type, remark, create_by, create_time, update_by, update_time)
      VALUES (${id}, ${params.dictName}, ${params.dictType}, ${params.remark ?? null}, ${BigInt(userId)}, ${mysqlDate}, ${BigInt(userId)}, ${mysqlDate})
    `)
    return result[0].affectedRows > 0
  }

  /** 更新字典类型。 */
  async updateDictType(params: DictTypeUpdateParam, userId: number): Promise<boolean> {
    const now = new Date()
    const mysqlDate = now.toISOString().slice(0, 19).replace('T', ' ')

    const result = await this.db
      .update(sysDictType)
      .set({
        dict_name: params.dictName,
        dict_type: params.dictType,
        remark: params.remark ?? null,
        update_by: BigInt(userId),
        update_time: new Date(mysqlDate),
      })
      .where(eq(sysDictType.id, BigInt(params.id)))
    return result[0].affectedRows > 0
  }

  /** 删除字典类型。 */
  async deleteDictTypes(ids: number[]): Promise<boolean> {
    if (ids.length === 0) return false
    const result = await this.db.delete(sysDictType).where(inArray(sysDictType.id, ids.map(BigInt)))
    return result[0].affectedRows > 0
  }

  // ==================== 字典数据 ====================

  /** 构建字典数据查询条件。 */
  private buildDictDataConditions(params: DictDataQueryParam): SQL[] {
    const conditions: SQL[] = []
    if (params.dictType) {
      conditions.push(eq(sysDictData.dict_type, params.dictType))
    }
    if (params.dictLabel) {
      conditions.push(like(sysDictData.dict_label, `%${params.dictLabel}%`))
    }
    return conditions
  }

  /** 分页查询字典数据列表。 */
  async pageDictDatas(params: DictDataQueryParam): Promise<{ rows: DictDataOut[]; total: number }> {
    const conditions = this.buildDictDataConditions(params)
    const whereClause = conditions.length > 0 ? and(...conditions) : undefined

    // 查询总数
    const countResult = await this.db
      .select({ count: sql<number>`count(*)` })
      .from(sysDictData)
      .where(whereClause)
    const total = Number(countResult[0]?.count ?? 0)

    // 分页查询
    const pageNum = params.pageNum ?? 1
    const pageSize = params.pageSize ?? 10
    const offset = (pageNum - 1) * pageSize

    const result = await this.db
      .select()
      .from(sysDictData)
      .where(whereClause)
      .orderBy(sysDictData.dict_sort)
      .limit(pageSize)
      .offset(offset)

    const rows: DictDataOut[] = result.map((item) => ({
      id: Number(item.id),
      dictType: item.dict_type,
      dictLabel: item.dict_label,
      dictValue: item.dict_value,
      dictSort: item.dict_sort,
      cssClass: item.css_class,
      listClass: item.list_class,
      isDefault: item.is_default ?? 'N',
      remark: item.remark,
      createTime: item.create_time?.toISOString().replace('T', ' ').substring(0, 19) ?? null,
    }))

    return { rows, total }
  }

  /** 根据字典类型查询字典数据。 */
  async getDictDatasByType(dictType: string): Promise<DictDataOut[]> {
    const result = await this.db
      .select()
      .from(sysDictData)
      .where(eq(sysDictData.dict_type, dictType))
      .orderBy(sysDictData.dict_sort)

    return result.map((item) => ({
      id: Number(item.id),
      dictType: item.dict_type,
      dictLabel: item.dict_label,
      dictValue: item.dict_value,
      dictSort: item.dict_sort,
      cssClass: item.css_class,
      listClass: item.list_class,
      isDefault: item.is_default ?? 'N',
      remark: item.remark,
      createTime: item.create_time?.toISOString().replace('T', ' ').substring(0, 19) ?? null,
    }))
  }

  /** 根据ID获取字典数据。 */
  async getDictDataById(id: number): Promise<DictDataOut | null> {
    const result = await this.db
      .select()
      .from(sysDictData)
      .where(eq(sysDictData.id, BigInt(id)))
      .limit(1)

    if (result.length === 0) return null

    const item = result[0]!
    return {
      id: Number(item.id),
      dictType: item.dict_type,
      dictLabel: item.dict_label,
      dictValue: item.dict_value,
      dictSort: item.dict_sort,
      cssClass: item.css_class,
      listClass: item.list_class,
      isDefault: item.is_default ?? 'N',
      remark: item.remark,
      createTime: item.create_time?.toISOString().replace('T', ' ').substring(0, 19) ?? null,
    }
  }

  /** 检查字典标签是否唯一。 */
  async checkDictLabelUnique(dictLabel: string, dictType: string, id?: number): Promise<boolean> {
    const conditions: SQL[] = [
      eq(sysDictData.dict_label, dictLabel),
      eq(sysDictData.dict_type, dictType),
    ]
    if (id) {
      conditions.push(sql`${sysDictData.id} != ${BigInt(id)}`)
    }
    const result = await this.db.select().from(sysDictData).where(and(...conditions)).limit(1)
    return result.length === 0
  }

  /** 检查字典值是否唯一。 */
  async checkDictValueUnique(dictValue: string, dictType: string, id?: number): Promise<boolean> {
    const conditions: SQL[] = [
      eq(sysDictData.dict_value, dictValue),
      eq(sysDictData.dict_type, dictType),
    ]
    if (id) {
      conditions.push(sql`${sysDictData.id} != ${BigInt(id)}`)
    }
    const result = await this.db.select().from(sysDictData).where(and(...conditions)).limit(1)
    return result.length === 0
  }

  /** 新增字典数据。 */
  async addDictData(params: DictDataCreateParam, userId: number): Promise<boolean> {
    const now = new Date()
    const mysqlDate = now.toISOString().slice(0, 19).replace('T', ' ')
    const id = IdGeneratorUtil.nextLongId(this.envName)

    const result = await this.db.execute(sql`
      INSERT INTO sys_dict_data (id, dict_type, dict_label, dict_value, dict_sort, css_class, list_class, is_default, remark, create_by, create_time, update_by, update_time)
      VALUES (${id}, ${params.dictType}, ${params.dictLabel}, ${params.dictValue}, ${params.dictSort ?? 0}, ${params.cssClass ?? null}, ${params.listClass ?? null}, ${params.isDefault ?? 'N'}, ${params.remark ?? null}, ${BigInt(userId)}, ${mysqlDate}, ${BigInt(userId)}, ${mysqlDate})
    `)
    return result[0].affectedRows > 0
  }

  /** 更新字典数据。 */
  async updateDictData(params: DictDataUpdateParam, userId: number): Promise<boolean> {
    const now = new Date()
    const mysqlDate = now.toISOString().slice(0, 19).replace('T', ' ')

    const result = await this.db
      .update(sysDictData)
      .set({
        dict_type: params.dictType,
        dict_label: params.dictLabel,
        dict_value: params.dictValue,
        dict_sort: params.dictSort ?? 0,
        css_class: params.cssClass ?? null,
        list_class: params.listClass ?? null,
        is_default: params.isDefault ?? 'N',
        remark: params.remark ?? null,
        update_by: BigInt(userId),
        update_time: new Date(mysqlDate),
      })
      .where(eq(sysDictData.id, BigInt(params.id)))
    return result[0].affectedRows > 0
  }

  /** 删除字典数据。 */
  async deleteDictDatas(ids: number[]): Promise<boolean> {
    if (ids.length === 0) return false
    const result = await this.db.delete(sysDictData).where(inArray(sysDictData.id, ids.map(BigInt)))
    return result[0].affectedRows > 0
  }

  /** 根据字典类型删除字典数据。 */
  async deleteDictDatasByType(dictType: string): Promise<boolean> {
    const result = await this.db.delete(sysDictData).where(eq(sysDictData.dict_type, dictType))
    return result[0].affectedRows >= 0
  }
}
