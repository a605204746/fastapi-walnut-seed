import { bigint, datetime, int, mysqlTable, varchar } from 'drizzle-orm/mysql-core'

/** sys_menu 菜单权限表。 */
export const sysMenu = mysqlTable('sys_menu', {
  id: bigint('id', { mode: 'bigint', unsigned: true }).primaryKey(),
  menu_name: varchar('menu_name', { length: 50 }).notNull(),
  parent_id: bigint('parent_id', { mode: 'bigint', unsigned: true }).default(0n),
  order_num: int('order_num'),
  path: varchar('path', { length: 200 }),
  component: varchar('component', { length: 255 }),
  query_param: varchar('query_param', { length: 255 }),
  is_frame: varchar('is_frame', { length: 1 }).default('1'),
  is_cache: varchar('is_cache', { length: 1 }).default('0'),
  menu_type: varchar('menu_type', { length: 1 }),
  visible: varchar('visible', { length: 1 }).default('0'),
  status: varchar('status', { length: 1 }).default('0'),
  perms: varchar('perms', { length: 100 }),
  icon: varchar('icon', { length: 100 }).default('#'),
  remark: varchar('remark', { length: 500 }),
  create_dept: bigint('create_dept', { mode: 'bigint' }),
  create_by: bigint('create_by', { mode: 'bigint' }),
  create_time: datetime('create_time'),
  update_by: bigint('update_by', { mode: 'bigint' }),
  update_time: datetime('update_time'),
})
