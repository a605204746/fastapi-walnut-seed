/** HTTP 状态码契约（对齐 Python app/common/enums.py 的 HttpStatus）。 */
export const HttpStatus = {
  OK: 200,
  CREATED: 201,
  BAD_REQUEST: 400,
  UNAUTHORIZED: 401,
  FORBIDDEN: 403,
  NOT_FOUND: 404,
  METHOD_NOT_ALLOWED: 405,
  CONFLICT: 409,
  ERROR: 500,
  SERVICE_UNAVAILABLE: 503,
} as const

export type Environment = 'dev' | 'test' | 'prod'

/** 行级数据范围（字符串 "1".."6"，对齐 Python enums.py DataScopeEnum）。 */
export const DataScope = {
  ALL: '1',
  CUSTOM: '2',
  DEPT: '3',
  DEPT_AND_CHILD: '4',
  SELF: '5',
  DEPT_OR_SELF: '6',
} as const
