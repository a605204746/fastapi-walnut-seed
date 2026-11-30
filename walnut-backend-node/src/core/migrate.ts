import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

import { getDatabase } from './database.ts'
import { logger } from './logger.ts'

const MIGRATIONS_DIR = resolve(import.meta.dirname, '../../migrations')

/** 执行数据库迁移（对齐 golang-migrate 的 up/down 语义）。 */
export async function runMigration(envName: string, direction: 'up' | 'down'): Promise<void> {
  const { pool } = getDatabase(envName)
  const conn = await pool.getConnection()
  try {
    await conn.beginTransaction()
    const sqlFile = direction === 'up'
      ? resolve(MIGRATIONS_DIR, '0001_init_schema.up.sql')
      : resolve(MIGRATIONS_DIR, '0001_init_schema.down.sql')
    const sql = readFileSync(sqlFile, 'utf-8')
    await conn.query(sql)
    await conn.commit()
    logger.info(`数据库迁移 ${direction} 完成: ${sqlFile}`)
  } catch (err) {
    await conn.rollback()
    logger.error(`数据库迁移失败: ${err instanceof Error ? err.message : String(err)}`)
    throw err
  } finally {
    conn.release()
  }
}

/** 执行种子数据（幂等 INSERT IGNORE）。 */
export async function runSeed(envName: string): Promise<void> {
  const { pool } = getDatabase(envName)
  const conn = await pool.getConnection()
  try {
    const sqlFile = resolve(MIGRATIONS_DIR, 'mysql_data.sql')
    const sql = readFileSync(sqlFile, 'utf-8')
    // 按分号分割语句，逐条执行（避免单语句过大）
    const statements = sql.split(/;\s*\n/).filter((s) => s.trim().length > 0)
    for (const statement of statements) {
      if (statement.trim()) {
        await conn.query(statement)
      }
    }
    logger.info(`种子数据执行完成: ${sqlFile}`)
  } catch (err) {
    logger.error(`种子数据执行失败: ${err instanceof Error ? err.message : String(err)}`)
    throw err
  } finally {
    conn.release()
  }
}
