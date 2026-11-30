import { hashSync, compareSync } from '@node-rs/bcrypt'

/** bcrypt 密码哈希（对齐 Python bcrypt.hashpw/gensalt()，默认 12 轮 $2b$）。 */
export function hashPassword(password: string): string {
  return hashSync(password, 12)
}

/** 验证密码是否匹配。 */
export function verifyPassword(password: string, hash: string): boolean {
  return compareSync(password, hash)
}
