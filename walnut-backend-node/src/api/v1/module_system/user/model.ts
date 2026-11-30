import { bigint, datetime, int, mysqlTable, varchar } from 'drizzle-orm/mysql-core'

/** sys_user 用户表（对齐 Python UserModel）。 */
export const sysUser = mysqlTable('sys_user', {
  id: bigint('id', { mode: 'bigint', unsigned: true }).primaryKey(),
  dept_id: bigint('dept_id', { mode: 'bigint', unsigned: true }),
  user_name: varchar('user_name', { length: 30 }).notNull(),
  nick_name: varchar('nick_name', { length: 30 }).notNull(),
  user_type: varchar('user_type', { length: 10 }).notNull(),
  email: varchar('email', { length: 50 }),
  phonenumber: varchar('phonenumber', { length: 11 }),
  sex: varchar('sex', { length: 1 }),
  avatar: varchar('avatar', { length: 500 }),
  password: varchar('password', { length: 100 }),
  status: varchar('status', { length: 1 }).notNull(),
  del_flag: varchar('del_flag', { length: 1 }).notNull(),
  login_ip: varchar('login_ip', { length: 128 }),
  login_date: datetime('login_date'),
  remark: varchar('remark', { length: 500 }),
  create_dept: bigint('create_dept', { mode: 'bigint' }),
  create_by: bigint('create_by', { mode: 'bigint' }),
  update_by: bigint('update_by', { mode: 'bigint' }),
  create_time: datetime('create_time'),
  update_time: datetime('update_time'),
})

/** sys_user_role 用户角色关联表。 */
export const sysUserRole = mysqlTable('sys_user_role', {
  user_id: bigint('user_id', { mode: 'bigint', unsigned: true }).notNull(),
  role_id: bigint('role_id', { mode: 'bigint', unsigned: true }).notNull(),
})

/** sys_user_post 用户岗位关联表。 */
export const sysUserPost = mysqlTable('sys_user_post', {
  user_id: bigint('user_id', { mode: 'bigint', unsigned: true }).notNull(),
  post_id: bigint('post_id', { mode: 'bigint', unsigned: true }).notNull(),
})
