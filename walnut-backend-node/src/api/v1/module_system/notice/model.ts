import { bigint, datetime, mysqlTable, varchar } from 'drizzle-orm/mysql-core'

/** sys_notice 通知公告表。 */
export const sysNotice = mysqlTable('sys_notice', {
  id: bigint('id', { mode: 'bigint', unsigned: true }).primaryKey(),
  notice_title: varchar('notice_title', { length: 50 }).notNull(),
  notice_type: varchar('notice_type', { length: 1 }).notNull(),
  notice_content: varchar('notice_content', { length: 2000 }),
  status: varchar('status', { length: 1 }).default('0'),
  remark: varchar('remark', { length: 500 }),
  create_dept: bigint('create_dept', { mode: 'bigint' }),
  create_by: bigint('create_by', { mode: 'bigint' }),
  update_by: bigint('update_by', { mode: 'bigint' }),
  create_time: datetime('create_time'),
  update_time: datetime('update_time'),
})
