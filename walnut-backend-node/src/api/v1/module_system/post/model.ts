import { bigint, datetime, int, mysqlTable, varchar } from 'drizzle-orm/mysql-core'

/** sys_post 岗位表。 */
export const sysPost = mysqlTable('sys_post', {
  id: bigint('id', { mode: 'bigint', unsigned: true }).primaryKey(),
  post_code: varchar('post_code', { length: 64 }).notNull(),
  post_name: varchar('post_name', { length: 50 }).notNull(),
  post_sort: int('post_sort').notNull(),
  dept_id: bigint('dept_id', { mode: 'bigint', unsigned: true }).notNull(),
  post_category: varchar('post_category', { length: 100 }),
  status: varchar('status', { length: 1 }).notNull(),
  remark: varchar('remark', { length: 500 }),
  create_by: bigint('create_by', { mode: 'bigint' }),
  update_by: bigint('update_by', { mode: 'bigint' }),
  create_time: datetime('create_time'),
  update_time: datetime('update_time'),
})
