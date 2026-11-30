import { bigint, datetime, mysqlTable, varchar } from 'drizzle-orm/mysql-core'

/** sys_social 社交绑定表。 */
export const sysSocial = mysqlTable('sys_social', {
  id: bigint('id', { mode: 'bigint', unsigned: true }).primaryKey(),
  user_id: bigint('user_id', { mode: 'bigint', unsigned: true }).notNull(),
  source: varchar('source', { length: 20 }).notNull(),
  open_id: varchar('open_id', { length: 255 }).notNull(),
  user_name: varchar('user_name', { length: 30 }),
  nick_name: varchar('nick_name', { length: 30 }),
  email: varchar('email', { length: 50 }),
  avatar: varchar('avatar', { length: 500 }),
  access_token: varchar('access_token', { length: 1000 }).notNull(),
  expire_in: bigint('expire_in', { mode: 'number' }),
  refresh_token: varchar('refresh_token', { length: 1000 }),
  access_code: varchar('access_code', { length: 1000 }),
  union_id: varchar('union_id', { length: 255 }),
  scope: varchar('scope', { length: 255 }),
  token_type: varchar('token_type', { length: 20 }),
  id_token: varchar('id_token', { length: 1000 }),
  mac_key: varchar('mac_key', { length: 1000 }),
  mac_algorithm: varchar('mac_algorithm', { length: 20 }),
  create_dept: bigint('create_dept', { mode: 'bigint' }),
  create_by: bigint('create_by', { mode: 'bigint' }),
  update_by: bigint('update_by', { mode: 'bigint' }),
  create_time: datetime('create_time'),
  update_time: datetime('update_time'),
})
