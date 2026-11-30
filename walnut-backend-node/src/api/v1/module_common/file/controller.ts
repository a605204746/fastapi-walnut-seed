import { createReadStream, createWriteStream, existsSync, mkdirSync, unlinkSync } from 'node:fs'
import { join, extname } from 'node:path'
import { pipeline } from 'node:stream/promises'
import { randomUUID } from 'node:crypto'

import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify'

import { sendSuccess } from '../../../../common/response.ts'
import { getSession } from '../../../../core/auth.ts'
import { ServiceException } from '../../../../core/exceptions.ts'
import { HttpStatus } from '../../../../common/enums.ts'
import { getSettings } from '../../../../config/setting.ts'

const UPLOAD_DIR = join(process.cwd(), 'data', 'upload')

// 确保上传目录存在
if (!existsSync(UPLOAD_DIR)) {
  mkdirSync(UPLOAD_DIR, { recursive: true })
}

/** 允许的文件扩展名。 */
const ALLOWED_EXTENSIONS = new Set([
  '.jpg', '.jpeg', '.png', '.gif', '.bmp', '.webp',
  '.doc', '.docx', '.xls', '.xlsx', '.ppt', '.pptx',
  '.pdf', '.txt', '.zip', '.rar', '.7z',
])

/** 注册文件路由。 */
export function registerFileRoutes(app: FastifyInstance, envName: string): void {
  const settings = getSettings(envName)

  /** POST /common/file/upload 上传文件。 */
  app.post('/common/file/upload', async (request: FastifyRequest, reply: FastifyReply) => {
    const session = await getSession(request, envName)
    const data = await request.file()

    if (!data) {
      throw new ServiceException('未选择文件', HttpStatus.BAD_REQUEST)
    }

    const ext = extname(data.filename).toLowerCase()
    if (!ALLOWED_EXTENSIONS.has(ext)) {
      throw new ServiceException('不允许的文件类型', HttpStatus.BAD_REQUEST)
    }

    // 生成唯一文件名
    const filename = `${randomUUID()}${ext}`
    const filepath = join(UPLOAD_DIR, filename)

    // 保存文件
    await pipeline(data.file, createWriteStream(filepath))

    // 返回文件信息
    const fileInfo = {
      fileName: filename,
      originalFilename: data.filename,
      url: `/upload/${filename}`,
    }

    return sendSuccess(reply, fileInfo, '上传成功')
  })

  /** GET /common/file/download 下载文件。 */
  app.get('/common/file/download', async (request: FastifyRequest<{ Querystring: { fileName: string } }>, reply: FastifyReply) => {
    const session = await getSession(request, envName)
    const { fileName } = request.query

    if (!fileName || !fileName.trim()) {
      throw new ServiceException('文件名不能为空', HttpStatus.BAD_REQUEST)
    }

    const filepath = join(UPLOAD_DIR, fileName)
    if (!existsSync(filepath)) {
      throw new ServiceException('文件不存在', HttpStatus.NOT_FOUND)
    }

    const stream = createReadStream(filepath)
    reply.header('Content-Disposition', `attachment; filename="${encodeURIComponent(fileName)}"`)
    reply.header('Content-Type', 'application/octet-stream')
    return reply.send(stream)
  })

  /** DELETE /common/file/delete 删除文件。 */
  app.delete('/common/file/delete', async (request: FastifyRequest<{ Querystring: { fileName: string } }>, reply: FastifyReply) => {
    const session = await getSession(request, envName)
    const { fileName } = request.query

    if (!fileName || !fileName.trim()) {
      throw new ServiceException('文件名不能为空', HttpStatus.BAD_REQUEST)
    }

    const filepath = join(UPLOAD_DIR, fileName)
    if (!existsSync(filepath)) {
      throw new ServiceException('文件不存在', HttpStatus.NOT_FOUND)
    }

    unlinkSync(filepath)
    return sendSuccess(reply, null, '删除成功')
  })

  /** GET /upload/* 访问上传文件。 */
  app.get('/upload/*', async (request: FastifyRequest<{ Params: { '*': string } }>, reply: FastifyReply) => {
    const file_path = request.params['*']
    const filepath = join(UPLOAD_DIR, file_path)

    if (!existsSync(filepath)) {
      throw new ServiceException('文件不存在', HttpStatus.NOT_FOUND)
    }

    const stream = createReadStream(filepath)
    reply.header('Content-Type', 'application/octet-stream')
    reply.header('X-Content-Type-Options', 'nosniff')
    return reply.send(stream)
  })
}
