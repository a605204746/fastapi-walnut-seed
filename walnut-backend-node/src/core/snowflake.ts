import { hostname, networkInterfaces } from 'node:os'
import { crc32 } from 'node:zlib'
import { randomUUID } from 'node:crypto'

import { getSettings } from '../config/setting.ts'
import { logger } from './logger.ts'

// 起始时间戳（2020-01-01 00:00:00 UTC，毫秒）—— 与 Python utils/snowflake.py 完全一致
const EPOCH = 1577836800000n
const WORKER_ID_BITS = 10n
const SEQUENCE_BITS = 12n
const MAX_WORKER_ID = (1n << WORKER_ID_BITS) - 1n
const MAX_SEQUENCE = (1n << SEQUENCE_BITS) - 1n
const WORKER_ID_SHIFT = SEQUENCE_BITS
const TIMESTAMP_SHIFT = SEQUENCE_BITS + WORKER_ID_BITS

let fallbackWarned = false

function localIp(): string {
  try {
    const interfaces = networkInterfaces()
    for (const entries of Object.values(interfaces)) {
      for (const entry of entries ?? []) {
        if (entry.family === 'IPv4' && !entry.internal) return entry.address
      }
    }
  } catch {
    // fall through
  }
  return hostname()
}

function resolveWorkerId(envName: string): bigint {
  const configured = getSettings(envName).SNOWFLAKE_WORKER_ID
  if (configured !== null && configured !== undefined) {
    if (configured < 0 || configured > 1023) {
      throw new Error(`SNOWFLAKE_WORKER_ID 必须在 0-1023 范围内，当前值：${configured}`)
    }
    return BigInt(configured)
  }
  if (!fallbackWarned) {
    fallbackWarned = true
    logger.warn('⚠️ SNOWFLAKE_WORKER_ID 未配置，雪花机器位回退为「本机 IP + 进程号」派生；多 worker/多副本部署必须显式配置且各实例互不相同')
  }
  const ip = localIp()
  const crc = crc32(Buffer.from(ip, 'utf-8')) >>> 0
  return BigInt((crc + process.pid) & 1023)
}

export class SnowflakeGenerator {
  readonly workerId: bigint
  private sequence = 0n
  private lastTimestamp = -1n

  constructor(envName: string, workerId?: bigint) {
    if (workerId !== undefined) {
      if (workerId < 0n || workerId > MAX_WORKER_ID) {
        // 显式传入的机器位必须合法；静默掩码会让越界值回绕成另一个实例的机器位，制造 ID 冲突
        throw new Error(`worker_id 必须在 0-${MAX_WORKER_ID} 范围内，实际为 ${workerId}`)
      }
      this.workerId = workerId
    } else {
      this.workerId = resolveWorkerId(envName)
    }
  }

  private currentMillis(): bigint {
    return BigInt(Date.now())
  }

  nextId(): bigint {
    let timestamp = this.currentMillis()
    if (timestamp < this.lastTimestamp) {
      // 时钟回拨：顺延到上次时间戳，避免重复
      timestamp = this.lastTimestamp
    }
    if (timestamp === this.lastTimestamp) {
      this.sequence = (this.sequence + 1n) & MAX_SEQUENCE
      if (this.sequence === 0n) {
        while (timestamp <= this.lastTimestamp) {
          timestamp = this.currentMillis()
        }
      }
    } else {
      this.sequence = 0n
    }
    this.lastTimestamp = timestamp
    return ((timestamp - EPOCH) << TIMESTAMP_SHIFT) | (this.workerId << WORKER_ID_SHIFT) | this.sequence
  }
}

const generators = new Map<string, SnowflakeGenerator>()

function generatorFor(envName: string): SnowflakeGenerator {
  let generator = generators.get(envName)
  if (!generator) {
    generator = new SnowflakeGenerator(envName)
    generators.set(envName, generator)
  }
  return generator
}

export const IdGeneratorUtil = {
  nextLongId(envName = 'dev'): bigint {
    return generatorFor(envName).nextId()
  },

  nextId(envName = 'dev'): string {
    return String(generatorFor(envName).nextId())
  },

  nextUuid(): string {
    // 32 位无横线 UUID
    return randomUUID().replaceAll('-', '')
  },

  nextIdWithPrefix(prefix: string, envName = 'dev'): string {
    return `${prefix}${generatorFor(envName).nextId()}`
  },

  nextUuidWithPrefix(prefix: string): string {
    return `${prefix}${randomUUID().replaceAll('-', '')}`
  },
}

export function uuid4Str(): string {
  return randomUUID().replaceAll('-', '')
}
