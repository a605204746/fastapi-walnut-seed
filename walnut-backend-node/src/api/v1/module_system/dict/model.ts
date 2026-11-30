import { bigint, datetime, int, mysqlTable, varchar } from 'drizzle-orm/mysql-core'

/** sys_dict_type 字典类型表。 */
export const sysDictType = mysqlTable('sys_dict_type', {
  id: bigint('id', { mode: 'bigint', unsigned: true }).primaryKey(),
  dict_name: varchar('dict_name', { length: 100 }).notNull(),
  dict_type: varchar('dict_type', { length: 100 }).notNull().unique(),
  remark: varchar('remark', { length: 500 }),
  create_dept: bigint('create_dept', { mode: 'bigint' }),
  create_by: bigint('create_by', { mode: 'bigint' }),
  update_by: bigint('update_by', { mode: 'bigint' }),
  create_time: datetime('create_time'),
  update_time: datetime('update_time'),
})

/** sys_dict_data 字典数据表。 */
export const sysDictData = mysqlTable('sys_dict_data', {
  id: bigint('id', { mode: 'bigint', unsigned: true }).primaryKey(),
  dict_sort: int('dict_sort'),
  dict_label: varchar('dict_label', { length: 100 }).notNull(),
  dict_value: varchar('dict_value', { length: 100 }).notNull(),
  dict_type: varchar('dict_type', { length: 100 }).notNull(),
  css_class: varchar('css_class', { length: 100 }),
  list_class: varchar('list_class', { length: 100 }),
  is_default: varchar('is_default', { length: 1 }).default('N'),
  remark: varchar('remark', { length: 500 }),
  create_dept: bigint('create_dept', { mode: 'bigint' }),
  create_by: bigint('create_by', { mode: 'bigint' }),
  update_by: bigint('update_by', { mode: 'bigint' }),
  create_time: datetime('create_time'),
  update_time: datetime('update_time'),
})
