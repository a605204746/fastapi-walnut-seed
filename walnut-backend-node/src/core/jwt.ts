import jwt, { type SignOptions } from 'jsonwebtoken'

import { getSettings } from '../config/setting.ts'
import { ServiceException } from './exceptions.ts'
import { HttpStatus } from '../common/enums.ts'

/** JWT 载荷（对齐 Python base_schema.py 的 claims 字段）。 */
export interface JwtPayload {
  sub: string  // uuid4hex 会话号
  user_id: number | bigint
  user_name: string
  dept_id: number | null
  dept_name: string | null
  dept_category: string | null
  clientid: string
  is_refresh: boolean
  exp: number  // 过期时间戳（秒）
}

/** 签发 JWT（HS256）。 */
export function signJwt(payload: JwtPayload, envName = 'dev'): string {
  const settings = getSettings(envName)
  const options: SignOptions = {
    algorithm: 'HS256',
  }
  return jwt.sign(payload, settings.SECRET_KEY, options)
}

/** 验证 JWT，返回载荷；失败抛 ServiceException。 */
export function verifyJwt(token: string, envName = 'dev'): JwtPayload {
  const settings = getSettings(envName)
  try {
    return jwt.verify(token, settings.SECRET_KEY, { algorithms: ['HS256'] }) as JwtPayload
  } catch (err) {
    throw new ServiceException('认证失败，无法访问系统资源', HttpStatus.UNAUTHORIZED)
  }
}
