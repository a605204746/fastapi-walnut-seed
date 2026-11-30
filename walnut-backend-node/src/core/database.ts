import mysql from 'mysql2/promise'
import { drizzle, type MySql2Database, type MySql2Transaction } from 'drizzle-orm/mysql2'

import { getSettings } from '../config/setting.ts'
import { logger } from './logger.ts'

export type Database = MySql2Database<Record<string, never>>
export type DatabaseTx = MySql2Transaction<Record<string, never>, Record<string, never>>

const poolByEnv = new Map<string, { pool: mysql.Pool; db: Database }>()

/**
 * 连接参数固定三条硬规则（契约一致性优先）：
 * - dateStrings: true —— DATETIME/DATE 以 naive 本地时间字符串返回，杜绝 Date 对象的时区漂移；
 * - supportBigNumbers + bigNumberStrings —— BIGINT 恒以字符串返回，绝不经 JS number（静默精度损坏）；
 * - 查询层把字符串转 BigInt（never number）。
 */
function createPool(envName: string): { pool: mysql.Pool; db: Database } {
  const settings = getSettings(envName)
  const pool = mysql.createPool({
    host: settings.DATABASE_HOST,
    port: settings.DATABASE_PORT,
    user: settings.DATABASE_USER,
    password: settings.DATABASE_PASSWORD,
    database: settings.DATABASE_NAME,
    connectionLimit: settings.POOL_SIZE,
    queueLimit: 0,
    waitForConnections: true,
    charset: 'UTF8MB4_UNICODE_CI',
    dateStrings: true,
    supportBigNumbers: true,
    bigNumberStrings: true,
    multipleStatements: true,  // 迁移脚本包含多语句
  })
  const db = drizzle(pool)
  return { pool, db }
}

export function getDatabase(envName = 'dev'): { pool: mysql.Pool; db: Database } {
  let entry = poolByEnv.get(envName)
  if (!entry) {
    entry = createPool(envName)
    poolByEnv.set(envName, entry)
  }
  return entry
}

export async function closeDatabase(): Promise<void> {
  for (const [env, { pool }] of poolByEnv) {
    poolByEnv.delete(env)
    await pool.end().catch((err: unknown) => logger.warn(`关闭数据库连接池失败: ${String(err)}`))
  }
}

export async function checkDatabase(envName: string): Promise<{ ok: boolean; latencyMs: number | null }> {
  const start = performance.now()
  try {
    const { pool } = getDatabase(envName)
    const conn = await pool.getConnection()
    try {
      await conn.query('SELECT 1')
    } finally {
      conn.release()
    }
    return { ok: true, latencyMs: Math.round((performance.now() - start) * 100) / 100 }
  } catch (err) {
    logger.warn(`数据库健康检查失败: ${String(err instanceof Error ? err.message : err)}`)
    return { ok: false, latencyMs: null }
  }
}
