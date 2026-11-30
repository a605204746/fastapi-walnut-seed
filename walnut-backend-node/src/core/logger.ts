type Level = 'DEBUG' | 'INFO' | 'WARN' | 'ERROR'

const LEVELS: Record<Level, number> = { DEBUG: 10, INFO: 20, WARN: 30, ERROR: 40 }

const configured = (): number => {
  const envLevel = (process.env.LOGGER_LEVEL ?? 'DEBUG').toUpperCase()
  return envLevel in LEVELS ? LEVELS[envLevel as Level] : LEVELS.DEBUG
}

function emit(level: Level, msg: string): void {
  if (LEVELS[level] < configured()) return
  const ts = new Date()
  const pad = (n: number): string => String(n).padStart(2, '0')
  const stamp = `${ts.getFullYear()}-${pad(ts.getMonth() + 1)}-${pad(ts.getDate())} ${pad(ts.getHours())}:${pad(ts.getMinutes())}:${pad(ts.getSeconds())}.${String(ts.getMilliseconds()).padStart(3, '0')}`
  const line = `${stamp} | ${level.padEnd(5)} | ${msg}`
  if (level === 'ERROR') console.error(line)
  else if (level === 'WARN') console.warn(line)
  else console.log(line)
}

export const logger = {
  debug: (msg: string): void => emit('DEBUG', msg),
  info: (msg: string): void => emit('INFO', msg),
  warn: (msg: string): void => emit('WARN', msg),
  error: (msg: string): void => emit('ERROR', msg),
}
