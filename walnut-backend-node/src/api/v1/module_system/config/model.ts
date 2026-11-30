import { bigint, datetime, int, mysqlTable, varchar } from 'drizzle-orm/mysql-core'

/** sys_config 参数配置表。 */
export const sysConfig = mysqlTable('sys_config', {
  id: bigint('id', { mode: 'bigint', unsigned: true }).primaryKey(),
  config_name: varchar('config_name', { length: 100 }).notNull(),
  config_key: varchar('config_key', { length: 100 }).notNull().unique(),
  config_value: varchar('config_value', { length: 500 }).notNull(),
  config_type: varchar('config_type', { length: 1 }).default('N'),
  remark: varchar('remark', { length: 500 }),
  create_dept: bigint('create_dept', { mode: 'bigint' }),
  create_by: bigint('create_by', { mode: 'bigint' }),
  update_by: bigint('update_by', { mode: 'bigint' }),
  create_time: datetime('create_time'),
  update_time: datetime('update_time'),
})
