import { bigint, datetime, int, mysqlTable, varchar } from 'drizzle-orm/mysql-core'

/** sys_logininfor 登录日志表。 */
export const sysLogininfor = mysqlTable('sys_logininfor', {
  id: bigint('id', { mode: 'bigint', unsigned: true }).primaryKey(),
  user_name: varchar('user_name', { length: 50 }),
  ipaddr: varchar('ipaddr', { length: 128 }),
  login_location: varchar('login_location', { length: 255 }),
  browser: varchar('browser', { length: 50 }),
  os: varchar('os', { length: 50 }),
  status: varchar('status', { length: 1 }).default('0'),
  msg: varchar('msg', { length: 255 }),
  login_time: datetime('login_time'),
})

/** sys_oper_log 操作日志表。 */
export const sysOperLog = mysqlTable('sys_oper_log', {
  id: bigint('id', { mode: 'bigint', unsigned: true }).primaryKey(),
  title: varchar('title', { length: 50 }),
  business_type: int('business_type').default(0),
  method: varchar('method', { length: 200 }),
  request_method: varchar('request_method', { length: 10 }),
  operator_type: int('operator_type').default(0),
  oper_name: varchar('oper_name', { length: 50 }),
  dept_name: varchar('dept_name', { length: 50 }),
  oper_url: varchar('oper_url', { length: 255 }),
  oper_ip: varchar('oper_ip', { length: 128 }),
  oper_location: varchar('oper_location', { length: 255 }),
  oper_param: varchar('oper_param', { length: 2000 }),
  json_result: varchar('json_result', { length: 2000 }),
  status: int('status').default(0),
  error_msg: varchar('error_msg', { length: 2000 }),
  oper_time: datetime('oper_time'),
  cost_time: bigint('cost_time', { mode: 'number' }).default(0),
})
