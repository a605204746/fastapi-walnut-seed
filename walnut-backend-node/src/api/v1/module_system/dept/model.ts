import { bigint, datetime, int, mysqlTable, varchar } from 'drizzle-orm/mysql-core'

/** sys_dept 部门表。 */
export const sysDept = mysqlTable('sys_dept', {
  id: bigint('id', { mode: 'bigint', unsigned: true }).primaryKey(),
  parent_id: bigint('parent_id', { mode: 'bigint', unsigned: true }).default(0n),
  ancestors: varchar('ancestors', { length: 500 }),
  dept_name: varchar('dept_name', { length: 30 }),
  order_num: int('order_num'),
  leader: bigint('leader', { mode: 'bigint', unsigned: true }),
  phone: varchar('phone', { length: 11 }),
  email: varchar('email', { length: 50 }),
  status: varchar('status', { length: 1 }).default('0'),
  del_flag: varchar('del_flag', { length: 1 }).default('0'),
  dept_category: varchar('dept_category', { length: 100 }),
  create_dept: bigint('create_dept', { mode: 'bigint' }),
  create_by: bigint('create_by', { mode: 'bigint' }),
  update_by: bigint('update_by', { mode: 'bigint' }),
  create_time: datetime('create_time'),
  update_time: datetime('update_time'),
})
