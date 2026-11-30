import { bigint, datetime, int, mysqlTable, varchar } from 'drizzle-orm/mysql-core'

/** sys_role 角色表。 */
export const sysRole = mysqlTable('sys_role', {
  id: bigint('id', { mode: 'bigint', unsigned: true }).primaryKey(),
  role_name: varchar('role_name', { length: 30 }).notNull(),
  role_key: varchar('role_key', { length: 100 }).notNull(),
  role_sort: int('role_sort').notNull(),
  data_scope: varchar('data_scope', { length: 1 }).default('1'),
  menu_check_strictly: int('menu_check_strictly').default(1),
  dept_check_strictly: int('dept_check_strictly').default(1),
  status: varchar('status', { length: 1 }).default('0'),
  del_flag: varchar('del_flag', { length: 1 }).default('0'),
  create_by: bigint('create_by', { mode: 'bigint' }),
  update_by: bigint('update_by', { mode: 'bigint' }),
  create_time: datetime('create_time'),
  update_time: datetime('update_time'),
  remark: varchar('remark', { length: 500 }),
})

/** sys_role_menu 角色菜单关联表。 */
export const sysRoleMenu = mysqlTable('sys_role_menu', {
  role_id: bigint('role_id', { mode: 'bigint', unsigned: true }).notNull(),
  menu_id: bigint('menu_id', { mode: 'bigint', unsigned: true }).notNull(),
})

/** sys_role_dept 角色部门关联表。 */
export const sysRoleDept = mysqlTable('sys_role_dept', {
  role_id: bigint('role_id', { mode: 'bigint', unsigned: true }).notNull(),
  dept_id: bigint('dept_id', { mode: 'bigint', unsigned: true }).notNull(),
})
