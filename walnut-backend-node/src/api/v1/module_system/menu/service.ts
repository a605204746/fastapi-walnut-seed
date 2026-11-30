import { eq, and, like, inArray, sql, type SQL } from 'drizzle-orm'
import type { MySql2Database } from 'drizzle-orm/mysql2'

import { getDatabase } from '../../../../core/database.ts'
import { IdGeneratorUtil } from '../../../../core/snowflake.ts'
import { sysMenu } from './model.ts'
import { sysRoleMenu } from '../role/model.ts'

/** 菜单查询参数。 */
export interface MenuQueryParam {
  menuName?: string
  status?: string
}

/** 菜单创建参数。 */
export interface MenuCreateParam {
  parentId: number
  menuName: string
  orderNum: number
  path?: string
  component?: string
  queryParam?: string
  isFrame?: string
  isCache?: string
  menuType: string
  visible?: string
  status?: string
  perms?: string
  icon?: string
  remark?: string
}

/** 菜单更新参数。 */
export interface MenuUpdateParam extends MenuCreateParam {
  id: number
}

/** 菜单输出。 */
export interface MenuOut {
  id: number
  parentId: number
  menuName: string
  orderNum: number
  path: string | null
  component: string | null
  queryParam: string | null
  isFrame: string
  isCache: string
  menuType: string
  visible: string
  status: string
  perms: string | null
  icon: string
  remark: string | null
  createTime: string | null
  children?: MenuOut[]
}

export class MenuService {
  private db: MySql2Database<Record<string, never>>

  constructor(private envName: string) {
    this.db = getDatabase(envName).db
  }

  /** 构建查询条件。 */
  private buildConditions(params: MenuQueryParam): SQL[] {
    const conditions: SQL[] = [eq(sysMenu.status, '0')]
    if (params.menuName) {
      conditions.push(like(sysMenu.menu_name, `%${params.menuName}%`))
    }
    if (params.status) {
      conditions.push(eq(sysMenu.status, params.status))
    }
    return conditions
  }

  /** 查询菜单列表（树形结构）。 */
  async listMenus(params: MenuQueryParam): Promise<MenuOut[]> {
    const conditions = this.buildConditions(params)
    const whereClause = conditions.length > 0 ? and(...conditions) : undefined

    const result = await this.db
      .select()
      .from(sysMenu)
      .where(whereClause)
      .orderBy(sysMenu.parent_id, sysMenu.order_num)

    const menus = result.map((item) => ({
      id: Number(item.id),
      parentId: item.parent_id ? Number(item.parent_id) : 0,
      menuName: item.menu_name,
      orderNum: item.order_num ?? 0,
      path: item.path,
      component: item.component,
      queryParam: item.query_param,
      isFrame: item.is_frame ?? '1',
      isCache: item.is_cache ?? '0',
      menuType: item.menu_type ?? 'M',
      visible: item.visible ?? '0',
      status: item.status ?? '0',
      perms: item.perms,
      icon: item.icon ?? '#',
      remark: item.remark,
      createTime: item.create_time?.toISOString().replace('T', ' ').substring(0, 19) ?? null,
    }))

    return this.buildMenuTree(menus, 0)
  }

  /** 构建菜单树。 */
  private buildMenuTree(menus: MenuOut[], parentId: number): MenuOut[] {
    return menus
      .filter((menu) => menu.parentId === parentId)
      .map((menu) => {
        const children = this.buildMenuTree(menus, menu.id)
        if (children.length > 0) {
          menu.children = children
        }
        return menu
      })
  }

  /** 根据ID获取菜单。 */
  async getMenuById(id: number): Promise<MenuOut | null> {
    const result = await this.db
      .select()
      .from(sysMenu)
      .where(eq(sysMenu.id, BigInt(id)))
      .limit(1)

    if (result.length === 0) return null

    const item = result[0]!
    return {
      id: Number(item.id),
      parentId: item.parent_id ? Number(item.parent_id) : 0,
      menuName: item.menu_name,
      orderNum: item.order_num ?? 0,
      path: item.path,
      component: item.component,
      queryParam: item.query_param,
      isFrame: item.is_frame ?? '1',
      isCache: item.is_cache ?? '0',
      menuType: item.menu_type ?? 'M',
      visible: item.visible ?? '0',
      status: item.status ?? '0',
      perms: item.perms,
      icon: item.icon ?? '#',
      remark: item.remark,
      createTime: item.create_time?.toISOString().replace('T', ' ').substring(0, 19) ?? null,
    }
  }

  /** 检查菜单名称是否唯一。 */
  async checkMenuNameUnique(menuName: string, parentId: number, id?: number): Promise<boolean> {
    const conditions: SQL[] = [eq(sysMenu.menu_name, menuName), eq(sysMenu.parent_id, BigInt(parentId))]
    if (id) {
      conditions.push(sql`${sysMenu.id} != ${BigInt(id)}`)
    }
    const result = await this.db.select().from(sysMenu).where(and(...conditions)).limit(1)
    return result.length === 0
  }

  /** 新增菜单。 */
  async addMenu(params: MenuCreateParam, userId: number): Promise<boolean> {
    const now = new Date()
    const mysqlDate = now.toISOString().slice(0, 19).replace('T', ' ')
    const id = IdGeneratorUtil.nextLongId(this.envName)

    const result = await this.db.execute(sql`
      INSERT INTO sys_menu (id, parent_id, menu_name, order_num, path, component, query_param, is_frame, is_cache, menu_type, visible, status, perms, icon, remark, create_by, create_time, update_by, update_time)
      VALUES (${id}, ${BigInt(params.parentId)}, ${params.menuName}, ${params.orderNum}, ${params.path ?? null}, ${params.component ?? null}, ${params.queryParam ?? null}, ${params.isFrame ?? '1'}, ${params.isCache ?? '0'}, ${params.menuType}, ${params.visible ?? '0'}, ${params.status ?? '0'}, ${params.perms ?? null}, ${params.icon ?? '#'}, ${params.remark ?? null}, ${BigInt(userId)}, ${mysqlDate}, ${BigInt(userId)}, ${mysqlDate})
    `)
    return result[0].affectedRows > 0
  }

  /** 更新菜单。 */
  async updateMenu(params: MenuUpdateParam, userId: number): Promise<boolean> {
    const now = new Date()
    const mysqlDate = now.toISOString().slice(0, 19).replace('T', ' ')

    const result = await this.db
      .update(sysMenu)
      .set({
        parent_id: BigInt(params.parentId),
        menu_name: params.menuName,
        order_num: params.orderNum,
        path: params.path ?? null,
        component: params.component ?? null,
        query_param: params.queryParam ?? null,
        is_frame: params.isFrame ?? '1',
        is_cache: params.isCache ?? '0',
        menu_type: params.menuType,
        visible: params.visible ?? '0',
        status: params.status ?? '0',
        perms: params.perms ?? null,
        icon: params.icon ?? '#',
        remark: params.remark ?? null,
        update_by: BigInt(userId),
        update_time: new Date(mysqlDate),
      })
      .where(eq(sysMenu.id, BigInt(params.id)))
    return result[0].affectedRows > 0
  }

  /** 删除菜单。 */
  async deleteMenu(id: number): Promise<boolean> {
    const result = await this.db.delete(sysMenu).where(eq(sysMenu.id, BigInt(id)))
    return result[0].affectedRows > 0
  }

  /** 级联删除菜单。 */
  async cascadeDeleteMenus(ids: number[]): Promise<boolean> {
    if (ids.length === 0) return false
    const result = await this.db.delete(sysMenu).where(inArray(sysMenu.id, ids.map(BigInt)))
    return result[0].affectedRows > 0
  }

  /** 检查菜单是否有子菜单。 */
  async hasChildMenu(menuId: number): Promise<boolean> {
    const result = await this.db
      .select({ count: sql<number>`count(*)` })
      .from(sysMenu)
      .where(eq(sysMenu.parent_id, BigInt(menuId)))
    return (Number(result[0]?.count ?? 0)) > 0
  }

  /** 检查菜单是否关联角色。 */
  async checkMenuExistRole(menuId: number): Promise<boolean> {
    const result = await this.db
      .select({ count: sql<number>`count(*)` })
      .from(sysRoleMenu)
      .where(eq(sysRoleMenu.menu_id, BigInt(menuId)))
    return (Number(result[0]?.count ?? 0)) > 0
  }

  /** 获取菜单树选择列表（排除指定ID）。 */
  async getMenuTreeExclude(id?: number): Promise<MenuOut[]> {
    const menus = await this.listMenus({})
    if (id) {
      return this.filterMenuTree(menus, id)
    }
    return menus
  }

  /** 过滤菜单树（排除指定ID及其子菜单）。 */
  private filterMenuTree(menus: MenuOut[], excludeId: number): MenuOut[] {
    return menus
      .filter((menu) => menu.id !== excludeId)
      .map((menu) => {
        if (menu.children) {
          menu.children = this.filterMenuTree(menu.children, excludeId)
        }
        return menu
      })
  }

  /** 获取角色关联的菜单ID。 */
  async getRoleMenuIds(roleId: number): Promise<number[]> {
    const result = await this.db
      .select({ menuId: sysRoleMenu.menu_id })
      .from(sysRoleMenu)
      .where(eq(sysRoleMenu.role_id, BigInt(roleId)))
    return result.map((r) => Number(r.menuId))
  }
}
