import { startServer } from './app.ts'
import { logger } from './core/logger.ts'
import { runMigration, runSeed } from './core/migrate.ts'
import { closeDatabase } from './core/database.ts'
import { closeRedis } from './core/redis.ts'

function parseArgs(argv: string[]): { command: string; envName: string } {
  let command = 'run'
  let envName = process.env.ENVIRONMENT ?? 'dev'
  const rest = [...argv]
  const first = rest[0]
  if (first && !first.startsWith('--')) {
    command = first
    rest.shift()
  }
  for (let i = 0; i < rest.length; i++) {
    if (rest[i] === '--env' && rest[i + 1]) {
      envName = rest[i + 1]!
      i++
    }
  }
  return { command, envName }
}

const { command, envName } = parseArgs(process.argv.slice(2))

async function cleanup(): Promise<void> {
  await closeRedis()
  await closeDatabase()
}

try {
  switch (command) {
    case 'run':
      await startServer(envName)
      break
    case 'migrate':
      await runMigration(envName, 'up')
      await cleanup()
      break
    case 'migrate:down':
      await runMigration(envName, 'down')
      await cleanup()
      break
    case 'seed':
      await runSeed(envName)
      await cleanup()
      break
    default:
      logger.error(`未知命令: ${command}（可用: run | migrate | migrate:down | seed）`)
      process.exitCode = 1
  }
} catch (err) {
  logger.error(`执行失败: ${err instanceof Error ? err.message : String(err)}`)
  await cleanup()
  process.exitCode = 1
}
