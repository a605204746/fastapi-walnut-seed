import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

type Bool = boolean
type Int = number

export interface Settings {
  ENVIRONMENT: string
  SERVER_HOST: string
  SERVER_PORT: Int
  DEBUG: Bool
  TITLE: string
  VERSION: string
  ROOT_PATH: string
  LOGGER_LEVEL: string
  ALLOW_METHODS: string[]
  ALLOW_HEADERS: string[]
  ALLOW_CREDENTIALS: Bool
  CORS_MAX_AGE: Int
  CORS_EXPOSE_HEADERS: string[]
  PROD_CORS_ORIGINS: string
  ALLOW_ORIGINS: string[]
  HTTPS_REDIRECT: Bool
  SECRET_KEY: string
  ALGORITHM: string
  TOKEN_NAME: string
  TOKEN_PREFIX: string
  ACCESS_TOKEN_EXPIRE_SECONDS: Int
  TOKEN_SLIDING_EXPIRE: Bool
  CLIENT_ID_HEADER: string
  WHITE_API_LIST_PATH: string[]
  TRUSTED_PROXY_IPS: string[]
  PASSWORD_MAX_RETRY_COUNT: Int
  PASSWORD_LOCK_TIME: Int
  USER_IMPORT_INIT_PASSWORD: string
  SNOWFLAKE_WORKER_ID: Int | null
  CAPTCHA_ENABLE: Bool
  CAPTCHA_TYPE: string
  CAPTCHA_NUMBER_LENGTH: Int
  CAPTCHA_CHAR_LENGTH: Int
  CAPTCHA_EXPIRE_SECONDS: Int
  DATABASE_ECHO: Bool
  POOL_SIZE: Int
  MAX_OVERFLOW: Int
  POOL_RECYCLE: Int
  DATABASE_HOST: string
  DATABASE_PORT: Int
  DATABASE_USER: string
  DATABASE_PASSWORD: string
  DATABASE_NAME: string
  DATABASE_AUTO_MIGRATE: Bool
  REDIS_HOST: string
  REDIS_PORT: Int
  REDIS_DB_NAME: Int
  REDIS_USER: string
  REDIS_PASSWORD: string
  REDIS_KEY_PREFIX: string
  REDIS_DEFAULT_CACHE_TTL: Int
  XSS_ENABLED: Bool
  XSS_EXCLUDE_URLS: string[]
  API_DECRYPT_ENABLED: Bool
  API_DECRYPT_HEADER_FLAG: string
  API_DECRYPT_PUBLIC_KEY: string
  API_DECRYPT_PRIVATE_KEY: string
  SSE_ENABLED: Bool
  SSE_PATH: string
  WEBSOCKET_ENABLED: Bool
  WEBSOCKET_PATH: string
  WEBSOCKET_ALLOWED_ORIGINS: string
  OSS_TYPE: string
  OSS_S3_ENDPOINT: string
  OSS_S3_ACCESS_KEY: string
  OSS_S3_SECRET_KEY: string
  OSS_S3_BUCKET_NAME: string
  OSS_S3_SECURE: Bool
  OSS_S3_URL_PREFIX: string
  GZIP_MIN_SIZE: Int
  GZIP_COMPRESS_LEVEL: Int
  ALLOWED_HOSTS: string[]
  OPERATION_LOG_RETENTION_DAYS: Int
  STATIC_URL: string
  MAX_FILE_SIZE: Int
  MAX_REQUEST_SIZE: Int
  ALLOWED_EXTENSIONS: string[]
}

const BOOL_KEYS: ReadonlySet<string> = new Set([
  'DEBUG', 'ALLOW_CREDENTIALS', 'HTTPS_REDIRECT', 'TOKEN_SLIDING_EXPIRE', 'DATABASE_ECHO',
  'DATABASE_AUTO_MIGRATE', 'XSS_ENABLED', 'API_DECRYPT_ENABLED', 'SSE_ENABLED', 'WEBSOCKET_ENABLED',
  'OSS_S3_SECURE', 'CAPTCHA_ENABLE',
])

const INT_KEYS: ReadonlySet<string> = new Set([
  'SERVER_PORT', 'CORS_MAX_AGE', 'ACCESS_TOKEN_EXPIRE_SECONDS', 'PASSWORD_MAX_RETRY_COUNT', 'PASSWORD_LOCK_TIME',
  'SNOWFLAKE_WORKER_ID', 'CAPTCHA_NUMBER_LENGTH', 'CAPTCHA_CHAR_LENGTH', 'CAPTCHA_EXPIRE_SECONDS', 'POOL_SIZE',
  'MAX_OVERFLOW', 'POOL_RECYCLE', 'DATABASE_PORT', 'REDIS_PORT', 'REDIS_DB_NAME', 'REDIS_DEFAULT_CACHE_TTL',
  'GZIP_MIN_SIZE', 'GZIP_COMPRESS_LEVEL', 'OPERATION_LOG_RETENTION_DAYS', 'MAX_FILE_SIZE', 'MAX_REQUEST_SIZE',
])

const LIST_KEYS: ReadonlySet<string> = new Set([
  'ALLOW_METHODS', 'ALLOW_HEADERS', 'CORS_EXPOSE_HEADERS', 'WHITE_API_LIST_PATH', 'TRUSTED_PROXY_IPS',
  'XSS_EXCLUDE_URLS', 'ALLOWED_EXTENSIONS',
])

const ENV_DIR = resolve(import.meta.dirname, '../../env')

function parseEnvFile(path: string): Record<string, string> {
  const values: Record<string, string> = {}
  let content: string
  try {
    content = readFileSync(path, 'utf-8')
  } catch {
    return values // 文件不存在时静默忽略（prod 镜像不含 env/，配置全走环境变量）
  }
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim()
    if (!line || line.startsWith('#')) continue
    const eq = line.indexOf('=')
    if (eq <= 0) continue
    const key = line.slice(0, eq).trim()
    let value = line.slice(eq + 1).trim()
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
      value = value.slice(1, -1)
    }
    if (value !== '') values[key] = value
  }
  return values
}

function coerce(key: string, raw: string): unknown {
  if (BOOL_KEYS.has(key)) return raw.toLowerCase() === 'true'
  if (INT_KEYS.has(key)) {
    const n = Number(raw)
    return Number.isInteger(n) ? n : raw
  }
  if (LIST_KEYS.has(key)) {
    const inner = raw.startsWith('[') && raw.endsWith(']') ? raw.slice(1, -1) : raw
    return inner.split(',').map((s) => s.trim()).filter((s) => s !== '')
  }
  return raw
}

const DEFAULTS: Record<string, unknown> = {
  ENVIRONMENT: 'dev',
  SERVER_HOST: '0.0.0.0',
  SERVER_PORT: 8011,
  DEBUG: true,
  TITLE: 'WalnutSeed 接口文档',
  VERSION: '1.0.0',
  ROOT_PATH: '',
  LOGGER_LEVEL: 'DEBUG',
  PROD_CORS_ORIGINS: '',
  ALLOW_METHODS: ['*'],
  ALLOW_HEADERS: ['*'],
  ALLOW_CREDENTIALS: true,
  CORS_MAX_AGE: 1800,
  CORS_EXPOSE_HEADERS: ['X-Request-ID', 'encrypt-key', 'Content-Disposition', 'download-filename'],
  HTTPS_REDIRECT: false,
  SECRET_KEY: '',
  ALGORITHM: 'HS256',
  TOKEN_NAME: 'Authorization',
  TOKEN_PREFIX: 'Bearer',
  ACCESS_TOKEN_EXPIRE_SECONDS: 60 * 60 * 24 * 30,
  TOKEN_SLIDING_EXPIRE: true,
  CLIENT_ID_HEADER: 'clientid',
  WHITE_API_LIST_PATH: ['/', '/auth/login', '/auth/logout', '/auth/register', '/auth/code', '/auth/tenant/list',
    '/resource/sse/close', '/resource/websocket', '/common/health', '/common/health/*', '/upload/*', '/static*',
    '/web*', '/docs*', '/redoc', '/openapi.json', '/favicon.ico'],
  TRUSTED_PROXY_IPS: [],
  PASSWORD_MAX_RETRY_COUNT: 5,
  PASSWORD_LOCK_TIME: 10,
  USER_IMPORT_INIT_PASSWORD: 'Walnut@123',
  SNOWFLAKE_WORKER_ID: null,
  CAPTCHA_ENABLE: true,
  CAPTCHA_TYPE: 'math',
  CAPTCHA_NUMBER_LENGTH: 1,
  CAPTCHA_CHAR_LENGTH: 4,
  CAPTCHA_EXPIRE_SECONDS: 120,
  DATABASE_ECHO: false,
  POOL_SIZE: 10,
  MAX_OVERFLOW: 20,
  POOL_RECYCLE: 1800,
  DATABASE_HOST: 'localhost',
  DATABASE_PORT: 3306,
  DATABASE_USER: 'root',
  DATABASE_PASSWORD: '',
  DATABASE_NAME: 'walnut_seed_node',
  DATABASE_AUTO_MIGRATE: false,
  REDIS_HOST: 'localhost',
  REDIS_PORT: 6379,
  REDIS_DB_NAME: 0,
  REDIS_USER: '',
  REDIS_PASSWORD: '',
  REDIS_KEY_PREFIX: 'walnut-seed-node',
  REDIS_DEFAULT_CACHE_TTL: 86400,
  XSS_ENABLED: true,
  XSS_EXCLUDE_URLS: ['/system/notice'],
  API_DECRYPT_ENABLED: true,
  API_DECRYPT_HEADER_FLAG: 'encrypt-key',
  API_DECRYPT_PUBLIC_KEY: '',
  API_DECRYPT_PRIVATE_KEY: '',
  SSE_ENABLED: true,
  SSE_PATH: '/resource/sse',
  WEBSOCKET_ENABLED: false,
  WEBSOCKET_PATH: '/resource/websocket',
  WEBSOCKET_ALLOWED_ORIGINS: '*',
  OSS_TYPE: 's3',
  OSS_S3_ENDPOINT: 'localhost:8333',
  OSS_S3_ACCESS_KEY: 'walnut',
  OSS_S3_SECRET_KEY: 'walnut123',
  OSS_S3_BUCKET_NAME: 'walnut-seed',
  OSS_S3_SECURE: false,
  OSS_S3_URL_PREFIX: '/upload',
  GZIP_MIN_SIZE: 1000,
  GZIP_COMPRESS_LEVEL: 9,
  ALLOWED_HOSTS: ['*'],
  OPERATION_LOG_RETENTION_DAYS: 90,
  STATIC_URL: '/static',
  MAX_FILE_SIZE: 10 * 1024 * 1024,
  MAX_REQUEST_SIZE: 20 * 1024 * 1024,
  ALLOWED_EXTENSIONS: ['jpg', 'jpeg', 'png', 'gif', 'bmp', 'webp', 'doc', 'docx', 'xls', 'xlsx', 'ppt', 'pptx', 'pdf', 'txt', 'zip', 'rar', '7z'],
}

export function loadSettings(envName: string): Settings {
  const fileValues = parseEnvFile(resolve(ENV_DIR, `.env.${envName}`))
  const merged: Record<string, unknown> = { ...DEFAULTS }
  const envSources: Record<string, string> = {}
  for (const [key, raw] of Object.entries(fileValues)) envSources[key] = raw
  for (const [key, value] of Object.entries(process.env)) {
    if (value !== undefined && key in DEFAULTS) envSources[key] = value
  }
  for (const [key, raw] of Object.entries(envSources)) {
    if (key in DEFAULTS) merged[key] = coerce(key, raw)
  }
  merged.ENVIRONMENT = envName
  // 动态配置：prod 且配置了域名列表时启用白名单，否则通配
  const prodOrigins = String(merged.PROD_CORS_ORIGINS ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter((s) => s !== '')
  merged.ALLOW_ORIGINS = envName === 'prod' && prodOrigins.length > 0 ? prodOrigins : ['*']
  return merged as unknown as Settings
}

let current: Settings | undefined

export function getSettings(envName?: string): Settings {
  if (!current || (envName && envName !== current.ENVIRONMENT)) {
    current = loadSettings(envName ?? process.env.ENVIRONMENT ?? 'dev')
  }
  return current
}

export function reloadSettings(envName: string): Settings {
  current = undefined
  return getSettings(envName)
}
