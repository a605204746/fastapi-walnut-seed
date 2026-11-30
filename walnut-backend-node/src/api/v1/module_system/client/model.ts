import { bigint, datetime, int, mysqlTable, varchar } from 'drizzle-orm/mysql-core'

/** sys_client 客户端表。 */
export const sysClient = mysqlTable('sys_client', {
  id: bigint('id', { mode: 'bigint', unsigned: true }).primaryKey(),
  client_id: varchar('client_id', { length: 64 }).notNull(),
  client_key: varchar('client_key', { length: 32 }).notNull(),
  client_secret: varchar('client_secret', { length: 255 }).notNull(),
  grant_type: varchar('grant_type', { length: 255 }),
  device_type: varchar('device_type', { length: 32 }),
  active_timeout: int('active_timeout'),
  timeout: int('timeout'),
  status: varchar('status', { length: 1 }).default('0'),
  del_flag: varchar('del_flag', { length: 1 }).default('0'),
  create_by: bigint('create_by', { mode: 'bigint' }),
  update_by: bigint('update_by', { mode: 'bigint' }),
  create_time: datetime('create_time'),
  update_time: datetime('update_time'),
})
